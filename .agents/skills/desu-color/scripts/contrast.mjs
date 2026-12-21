#!/usr/bin/env node
// Zero-dependency WCAG 2.2 + APCA W3 (0.0.98G-4g) contrast checker
// Supports #hex, rgb()/rgba(), hsl()/hsla(), oklab(), oklch(L C H [/ alpha]) (including `none`),
// basic named colors (white, black, transparent), and color-mix(in srgb|oklab|oklch, ...).
// Usage: node contrast.mjs "<fg>" "<bg>" ["<canvas>"]

import { pathToFileURL } from 'node:url';

const clamp01 = (v) => Math.min(1, Math.max(0, v));

const NAMED_COLORS = {
  white: { r: 1, g: 1, b: 1, a: 1, outOfGamut: false },
  black: { r: 0, g: 0, b: 0, a: 1, outOfGamut: false },
  transparent: { r: 0, g: 0, b: 0, a: 0, outOfGamut: false },
  red: { r: 1, g: 0, b: 0, a: 1, outOfGamut: false },
  green: { r: 0, g: 128 / 255, b: 0, a: 1, outOfGamut: false },
  blue: { r: 0, g: 0, b: 1, a: 1, outOfGamut: false },
  yellow: { r: 1, g: 1, b: 0, a: 1, outOfGamut: false },
  orange: { r: 1, g: 165 / 255, b: 0, a: 1, outOfGamut: false },
  purple: { r: 128 / 255, g: 0, b: 128 / 255, a: 1, outOfGamut: false },
  rebeccapurple: { r: 102 / 255, g: 51 / 255, b: 153 / 255, a: 1, outOfGamut: false },
  cyan: { r: 0, g: 1, b: 1, a: 1, outOfGamut: false },
  magenta: { r: 1, g: 0, b: 1, a: 1, outOfGamut: false },
  gray: { r: 128 / 255, g: 128 / 255, b: 128 / 255, a: 1, outOfGamut: false },
  grey: { r: 128 / 255, g: 128 / 255, b: 128 / 255, a: 1, outOfGamut: false },
  silver: { r: 192 / 255, g: 192 / 255, b: 192 / 255, a: 1, outOfGamut: false },
  navy: { r: 0, g: 0, b: 128 / 255, a: 1, outOfGamut: false },
  teal: { r: 0, g: 128 / 255, b: 128 / 255, a: 1, outOfGamut: false }
};

function parseNum(tok, fallback = 0) {
  if (!tok || tok === 'none') return fallback;
  const v = parseFloat(tok);
  if (Number.isNaN(v)) throw new Error(`Invalid numeric token: ${tok}`);
  return v;
}

function parseAlpha(tok) {
  if (!tok) return 1;
  if (tok === 'none') return 0;
  return tok.endsWith('%') ? clamp01(parseNum(tok) / 100) : clamp01(parseNum(tok));
}

function parseAngleDeg(tok) {
  if (!tok || tok === 'none') return 0;
  const v = parseNum(tok);
  if (tok.endsWith('rad')) return (v * 180) / Math.PI;
  if (tok.endsWith('turn')) return v * 360;
  if (tok.endsWith('grad')) return v * 0.9;
  return v;
}

function linearToSrgb(c) {
  return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function oklabToSrgb(L, a, b) {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;

  const rLin = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s3;
  const gLin = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s3;
  const bLin = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s3;

  const outOfGamut = [rLin, gLin, bLin].some((c) => c < -0.0005 || c > 1.0005);
  return {
    r: linearToSrgb(clamp01(rLin)),
    g: linearToSrgb(clamp01(gLin)),
    b: linearToSrgb(clamp01(bLin)),
    outOfGamut
  };
}

function srgbToOklab({ r, g, b }) {
  const rLin = srgbToLinear(r);
  const gLin = srgbToLinear(g);
  const bLin = srgbToLinear(b);
  const l = Math.cbrt(0.4122214708 * rLin + 0.5363325363 * gLin + 0.0514459929 * bLin);
  const m = Math.cbrt(0.2119034982 * rLin + 0.6806995451 * gLin + 0.1073969566 * bLin);
  const s = Math.cbrt(0.0883024619 * rLin + 0.2817188376 * gLin + 0.6299787005 * bLin);
  return {
    L: 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
  };
}

function hslToSrgb(hDeg, s, l) {
  const h = ((hDeg % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return { r: clamp01(r + m), g: clamp01(g + m), b: clamp01(b + m) };
}

function splitTopLevelCommas(str) {
  const out = [];
  let depth = 0, start = 0;
  for (let i = 0; i < str.length; i++) {
    if (str[i] === '(') depth++;
    else if (str[i] === ')') depth--;
    else if (str[i] === ',' && depth === 0) {
      out.push(str.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(str.slice(start).trim());
  return out;
}

function mixColors(space, c1, w1, c2, w2) {
  let p1 = w1;
  let p2 = w2;
  if (p1 === null && p2 === null) {
    p1 = 0.5;
    p2 = 0.5;
  } else if (p1 === null) {
    p1 = 1 - p2;
  } else if (p2 === null) {
    p2 = 1 - p1;
  }
  const sum = p1 + p2;
  if (sum <= 0) return { r: 0, g: 0, b: 0, a: 0, outOfGamut: false };
  const alphaMultiplier = sum < 1 ? sum : 1;
  p1 /= sum;
  p2 /= sum;

  const outAlpha = clamp01((c1.a * p1 + c2.a * p2) * alphaMultiplier);
  if (outAlpha === 0) return { r: 0, g: 0, b: 0, a: 0, outOfGamut: false };

  const denom = c1.a * p1 + c2.a * p2;
  const k1 = (c1.a * p1) / denom;
  const k2 = (c2.a * p2) / denom;

  if (space === 'srgb') {
    return {
      r: clamp01(c1.r * k1 + c2.r * k2),
      g: clamp01(c1.g * k1 + c2.g * k2),
      b: clamp01(c1.b * k1 + c2.b * k2),
      a: outAlpha,
      outOfGamut: Boolean(c1.outOfGamut || c2.outOfGamut)
    };
  }

  const lab1 = srgbToOklab(c1);
  const lab2 = srgbToOklab(c2);
  const L = lab1.L * k1 + lab2.L * k2;
  let a, b;

  if (space === 'oklch') {
    const C1 = Math.hypot(lab1.a, lab1.b);
    const C2 = Math.hypot(lab2.a, lab2.b);
    const h1 = Math.atan2(lab1.b, lab1.a);
    const h2 = Math.atan2(lab2.b, lab2.a);
    const C = C1 * k1 + C2 * k2;
    let H;
    if (C1 < 1e-5) H = h2;
    else if (C2 < 1e-5) H = h1;
    else {
      let dH = h2 - h1;
      if (dH > Math.PI) dH -= 2 * Math.PI;
      if (dH < -Math.PI) dH += 2 * Math.PI;
      H = h1 + dH * p2;
    }
    a = C * Math.cos(H);
    b = C * Math.sin(H);
  } else {
    a = lab1.a * k1 + lab2.a * k2;
    b = lab1.b * k1 + lab2.b * k2;
  }

  const rgb = oklabToSrgb(L, a, b);
  return {
    r: rgb.r,
    g: rgb.g,
    b: rgb.b,
    a: outAlpha,
    outOfGamut: Boolean(c1.outOfGamut || c2.outOfGamut || rgb.outOfGamut)
  };
}

export function parseColor(input) {
  const s = input.trim().toLowerCase();

  if (s.includes('var(')) {
    throw new Error(`Unresolved CSS var() in "${input}" — resolve custom properties to concrete color values first`);
  }
  if (s.startsWith('light-dark(')) {
    throw new Error(`Dynamic light-dark() in "${input}" — evaluate the light and dark color branches separately`);
  }
  if (/\(\s*from\s+/.test(s)) {
    throw new Error(`CSS Relative Color syntax in "${input}" — pass the resolved oklch()/oklab() values directly`);
  }

  if (NAMED_COLORS[s]) {
    return { ...NAMED_COLORS[s] };
  }

  const mixMatch = s.match(/^color-mix\((.+)\)$/s);
  if (mixMatch) {
    const args = splitTopLevelCommas(mixMatch[1]);
    if (args.length !== 3 || !args[0].startsWith('in ')) {
      throw new Error(`Invalid color-mix(): ${input}`);
    }
    const spaceParts = args[0].slice(3).trim().split(/\s+/);
    const spaceToken = spaceParts[0];
    if (!['srgb', 'oklab', 'oklch'].includes(spaceToken)) {
      throw new Error(`Unsupported color-mix() color space "${spaceToken}": ${input}`);
    }
    if (spaceParts.length > 1) {
      const hueMod = spaceParts.slice(1).join(' ');
      if (hueMod !== 'shorter hue') {
        throw new Error(`Unsupported color-mix() hue interpolation modifier "${hueMod}": ${input}`);
      }
    }
    const extractPct = (part) => {
      const m = part.match(/^(.*?)\s+([0-9.]+)%$/);
      if (m) return { colorStr: m[1].trim(), pct: parseFloat(m[2]) / 100 };
      const mLead = part.match(/^([0-9.]+)%\s+(.*)$/);
      if (mLead) return { colorStr: mLead[2].trim(), pct: parseFloat(mLead[1]) / 100 };
      return { colorStr: part.trim(), pct: null };
    };
    const p1 = extractPct(args[1]);
    const p2 = extractPct(args[2]);

    const resolveTransparentWeight = (colorPct, transPct) => {
      if (colorPct !== null && transPct !== null) {
        const sum = colorPct + transPct;
        if (sum <= 0) return 0;
        return sum > 1 ? colorPct / sum : colorPct;
      }
      if (colorPct !== null) return colorPct;
      if (transPct !== null) return 1 - transPct;
      return 0.5;
    };

    if (p2.colorStr === 'transparent') {
      const weight = resolveTransparentWeight(p1.pct, p2.pct);
      const base = parseColor(p1.colorStr);
      return { ...base, a: clamp01(base.a * clamp01(weight)) };
    }
    if (p1.colorStr === 'transparent') {
      const weight = resolveTransparentWeight(p2.pct, p1.pct);
      const base = parseColor(p2.colorStr);
      return { ...base, a: clamp01(base.a * clamp01(weight)) };
    }
    return mixColors(spaceToken, parseColor(p1.colorStr), p1.pct, parseColor(p2.colorStr), p2.pct);
  }

  if (s.startsWith('#')) {
    const h = s.slice(1);
    const expand = (x) => parseInt(x + x, 16) / 255;
    const byte = (x) => parseInt(x, 16) / 255;
    if ((h.length === 3 || h.length === 4) && /^[0-9a-f]+$/.test(h)) {
      return {
        r: expand(h[0]), g: expand(h[1]), b: expand(h[2]),
        a: h.length === 4 ? expand(h[3]) : 1, outOfGamut: false
      };
    }
    if ((h.length === 6 || h.length === 8) && /^[0-9a-f]+$/.test(h)) {
      return {
        r: byte(h.slice(0, 2)), g: byte(h.slice(2, 4)), b: byte(h.slice(4, 6)),
        a: h.length === 8 ? byte(h.slice(6, 8)) : 1, outOfGamut: false
      };
    }
    throw new Error(`Invalid hex color: ${input}`);
  }

  const rgbMatch = s.match(/^rgba?\((.+)\)$/s);
  if (rgbMatch) {
    const [channels, alphaPart] = rgbMatch[1].split('/').map((x) => x.trim());
    const parts = channels.split(/[\s,]+/).filter(Boolean);
    if (parts.length < 3) throw new Error(`Invalid rgb() color: ${input}`);
    const ch = (t) => (t.endsWith('%') ? clamp01(parseNum(t) / 100) : clamp01(parseNum(t) / 255));
    const a = alphaPart ? parseAlpha(alphaPart) : (parts[3] ? parseAlpha(parts[3]) : 1);
    return { r: ch(parts[0]), g: ch(parts[1]), b: ch(parts[2]), a, outOfGamut: false };
  }

  const hslMatch = s.match(/^hsla?\((.+)\)$/s);
  if (hslMatch) {
    const [channels, alphaPart] = hslMatch[1].split('/').map((x) => x.trim());
    const parts = channels.split(/[\s,]+/).filter(Boolean);
    if (parts.length < 3) throw new Error(`Invalid hsl() color: ${input}`);
    const H = parseAngleDeg(parts[0]);
    const S = clamp01(parseNum(parts[1]) / 100);
    const L = clamp01(parseNum(parts[2]) / 100);
    const a = alphaPart ? parseAlpha(alphaPart) : (parts[3] ? parseAlpha(parts[3]) : 1);
    const { r, g, b } = hslToSrgb(H, S, L);
    return { r, g, b, a, outOfGamut: false };
  }

  const oklabMatch = s.match(/^oklab\((.+)\)$/s);
  if (oklabMatch) {
    const [labPart, alphaPart] = oklabMatch[1].split('/').map((x) => x.trim());
    const parts = labPart.split(/[\s,]+/).filter(Boolean);
    if (parts.length < 3) throw new Error(`Invalid oklab() color: ${input}`);
    const L = parts[0].endsWith('%') ? parseNum(parts[0]) / 100 : parseNum(parts[0]);
    const a = parts[1].endsWith('%') ? (parseNum(parts[1]) / 100) * 0.4 : parseNum(parts[1]);
    const b = parts[2].endsWith('%') ? (parseNum(parts[2]) / 100) * 0.4 : parseNum(parts[2]);
    const rgb = oklabToSrgb(L, a, b);
    return { r: rgb.r, g: rgb.g, b: rgb.b, a: parseAlpha(alphaPart), outOfGamut: rgb.outOfGamut };
  }

  const oklchMatch = s.match(/^oklch\((.+)\)$/s);
  if (oklchMatch) {
    const [lchPart, alphaPart] = oklchMatch[1].split('/').map((x) => x.trim());
    const parts = lchPart.split(/[\s,]+/).filter(Boolean);
    if (parts.length < 3) throw new Error(`Invalid oklch() color: ${input}`);
    const L = parts[0].endsWith('%') ? parseNum(parts[0]) / 100 : parseNum(parts[0]);
    const C = parts[1].endsWith('%') ? (parseNum(parts[1]) / 100) * 0.4 : parseNum(parts[1]);
    const H = (parseAngleDeg(parts[2]) * Math.PI) / 180;
    const a = C * Math.cos(H);
    const b = C * Math.sin(H);
    const rgb = oklabToSrgb(L, a, b);
    return { r: rgb.r, g: rgb.g, b: rgb.b, a: parseAlpha(alphaPart), outOfGamut: rgb.outOfGamut };
  }

  const colorSrgbMatch = s.match(/^color\(\s*srgb\s+(.+)\)$/s);
  if (colorSrgbMatch) {
    const [channels, alphaPart] = colorSrgbMatch[1].split('/').map((x) => x.trim());
    const parts = channels.split(/\s+/).filter(Boolean);
    if (parts.length < 3) throw new Error(`Invalid color(srgb ...) color: ${input}`);
    const ch = (v) => {
      if (v === 'none') return 0;
      return clamp01(v.endsWith('%') ? parseNum(v) / 100 : parseNum(v));
    };
    const a = alphaPart ? parseAlpha(alphaPart) : 1;
    return { r: ch(parts[0]), g: ch(parts[1]), b: ch(parts[2]), a, outOfGamut: false };
  }

  throw new Error(
    `Unsupported format (use #hex, rgb(), hsl(), oklab(), oklch(), color(srgb ...), white/black/transparent, or color-mix()): ${input}`
  );
}

export function composite(fg, bg) {
  return {
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1
  };
}

function wcagLuminance({ r, g, b }) {
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

function apcaLuminance({ r, g, b }) {
  return Math.pow(r, 2.4) * 0.2126729 + Math.pow(g, 2.4) * 0.7151522 + Math.pow(b, 2.4) * 0.0721750;
}

function apcaLc(fg, bg) {
  const blkThrs = 0.022, blkClmp = 1.414, loClip = 0.001, deltaYmin = 0.0005;
  const loThresh = 0.035991, loFactor = 27.7847239587675, loOffset = 0.027;
  let txtY = apcaLuminance(fg);
  let bgY = apcaLuminance(bg);
  txtY = txtY > blkThrs ? txtY : txtY + Math.pow(blkThrs - txtY, blkClmp);
  bgY = bgY > blkThrs ? bgY : bgY + Math.pow(blkThrs - bgY, blkClmp);
  if (Math.abs(bgY - txtY) < deltaYmin) return 0;

  let out = 0;
  if (bgY > txtY) {
    const sapc = (Math.pow(bgY, 0.56) - Math.pow(txtY, 0.57)) * 1.14;
    out = sapc < loClip ? 0 : sapc < loThresh ? sapc - sapc * loFactor * loOffset : sapc - loOffset;
  } else {
    const sapc = (Math.pow(bgY, 0.65) - Math.pow(txtY, 0.62)) * 1.14;
    out = sapc > -loClip ? 0 : sapc > -loThresh ? sapc - sapc * loFactor * loOffset : sapc + loOffset;
  }
  return out * 100;
}

export function evaluateContrastRgba(rawFg, rawBg, parsedCanvas = null) {
  const warnings = [];
  let baseCanvas = { r: 1, g: 1, b: 1, a: 1, outOfGamut: false };
  let explicitCanvas = false;
  if (parsedCanvas) {
    baseCanvas = parsedCanvas.a < 1 ? composite(parsedCanvas, baseCanvas) : parsedCanvas;
    explicitCanvas = true;
    if (parsedCanvas.outOfGamut) warnings.push('Canvas clamped outside sRGB gamut');
  }

  let opaqueBg = rawBg;
  if (rawBg.a < 1) {
    opaqueBg = composite(rawBg, baseCanvas);
    if (!explicitCanvas) {
      warnings.push('Background had alpha < 1; composited against white (pass 3rd <canvas> arg for dark/glass)');
    }
  }

  const effFg = rawFg.a < 1 ? composite(rawFg, opaqueBg) : rawFg;
  if (rawFg.outOfGamut || rawBg.outOfGamut) {
    warnings.push('Clamped outside sRGB gamut');
  }

  const l1 = wcagLuminance(effFg);
  const l2 = wcagLuminance(opaqueBg);
  const wcagRatio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  const lc = apcaLc(effFg, opaqueBg);
  const absLc = Math.abs(lc);

  return {
    wcagRatio: Number(wcagRatio.toFixed(2)),
    wcagAA: { normalText: wcagRatio >= 4.5, largeOrUI: wcagRatio >= 3.0 },
    apcaLc: Number(lc.toFixed(1)),
    apcaTargets: { body75: absLc >= 75, uiLabel60: absLc >= 60, displayOrControl45: absLc >= 45 },
    warnings
  };
}

export function evaluateContrast(fgInput, bgInput, canvasInput) {
  const rawFg = parseColor(fgInput);
  const rawBg = parseColor(bgInput);
  const parsedCanvas = canvasInput ? parseColor(canvasInput) : null;
  return evaluateContrastRgba(rawFg, rawBg, parsedCanvas);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , fgArg, bgArg, canvasArg] = process.argv;
  if (!fgArg || !bgArg) {
    console.error('Usage: node contrast.mjs "<fg>" "<bg>" ["<canvas>"]');
    process.exit(1);
  }
  try {
    console.log(JSON.stringify(evaluateContrast(fgArg, bgArg, canvasArg), null, 2));
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}
