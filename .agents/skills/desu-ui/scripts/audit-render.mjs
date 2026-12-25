#!/usr/bin/env node
/**
 * Zero-dependency headless browser render gate for desu-ui v1.2.0.
 *
 * Dual-driver auto-detection:
 *  1. Optional Playwright (dynamic import('playwright') if installed)
 *  2. Local Chromium / Chrome via raw CDP over --remote-debugging-pipe (fd 3/4, NUL-framed JSON, 0 deps)
 *  3. Graceful exit 2 ("unmeasured") with setup instructions if no browser is available.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { composite, evaluateContrastRgba, parseColor } from '../../desu-color/scripts/contrast.mjs';
import { loadDesignExceptions, applyDesignExceptions } from './design-memory.mjs';

export const AUDIT_VERSION = '1.2.0';

export const VALID_COLOR_SCHEMES = Object.freeze(['light', 'dark', 'both']);

export const VIEWPORTS = Object.freeze([
  { name: 'desktop', width: 1440, height: 900, mobile: false },
  { name: 'mobile', width: 390, height: 844, mobile: true },
]);

export const HELP_TEXT = `desu-ui audit-render v${AUDIT_VERSION} (zero-dep headless browser gate)

Usage:
  node .agents/skills/desu-ui/scripts/audit-render.mjs <url-or-html-file> [options]

Options:
  --out <dir>                    Save compressed JPEG screenshots (desktop-1440.jpg, mobile-390.jpg;
                                 or *-light.jpg / *-dark.jpg when --color-scheme both)
  --color-scheme <light|dark|both>
                                 Emulate prefers-color-scheme (default: light)
  --theme-attr <attr=value>      Optional explicit attribute set on <html> (e.g. data-theme=dark)
  --design-md <path>             Path to DESIGN.md for exception suppression (P1/P2 only; never P0)
  --no-cta-check                 Skip primary CTA presence/fold check (for pure passive reader pages)
  --json                         Emit machine-readable JSON to stdout
  --strict                       Treat P1 findings as failing exit status (exit 1)
  --reduced-motion               Emulate prefers-reduced-motion: reduce
  --timeout <ms>                 Navigation timeout in ms (positive integer, default: 15000)
  --help, -h                     Show this help and exit 0

Exit codes:
  0  Clean (0 P0 findings; and 0 P1 findings when --strict)
  1  Rendered gate failures found
  2  Unmeasured (no Playwright or Chromium/Chrome binary found) or invalid CLI args
`;

export function detectChromiumBinary(env = process.env) {
  const candidates = [
    env.CHROME_PATH,
    env.CHROMIUM_PATH,
    '/usr/bin/chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ].filter(Boolean);

  for (const bin of candidates) {
    try {
      if (fs.existsSync(bin) && fs.statSync(bin).isFile()) return bin;
    } catch {
      // ignore
    }
  }
  return null;
}

async function defaultLoadPlaywright(env = process.env) {
  if (env.DESU_SKIP_PLAYWRIGHT) return null;
  try {
    return await import('playwright');
  } catch {
    return null;
  }
}

/**
 * Pure parser for NUL-delimited CDP --remote-debugging-pipe framing.
 * Exported for deterministic unit testing.
 */
export function createNulFrameDecoder(onMessage) {
  let buffer = Buffer.alloc(0);
  return function push(chunk) {
    buffer = Buffer.concat([buffer, Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)]);
    let idx;
    while ((idx = buffer.indexOf(0)) !== -1) {
      const slice = buffer.subarray(0, idx).toString('utf8');
      buffer = buffer.subarray(idx + 1);
      if (slice.trim()) {
        onMessage(JSON.parse(slice));
      }
    }
  };
}

/**
 * Parse --theme-attr <attr=value> into { name, value } or null if invalid.
 */
export function parseThemeAttr(raw) {
  if (typeof raw !== 'string') return null;
  const eq = raw.indexOf('=');
  if (eq <= 0) return null;
  const name = raw.slice(0, eq).trim();
  const value = raw.slice(eq + 1);
  if (!name || !/^[a-zA-Z_:][a-zA-Z0-9_.:-]*$/.test(name)) return null;
  return { name, value };
}

/**
 * Browser-side DOM measurement probe (executed via Runtime.evaluate or page.evaluate).
 * Purely reads rendered geometry and computed styles; contrast math runs in Node via contrast.mjs.
 */
const DOM_PROBE_EXPRESSION = `(() => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const isTransparent = (c) => !c || c === 'rgba(0, 0, 0, 0)' || c === 'transparent';
  const parseAlpha = (c) => {
    if (isTransparent(c)) return 0;
    const m = c.match(/rgba?\\([^)]+?[,/]\\s*([0-9.]+)\\s*\\)/);
    if (m) return parseFloat(m[1]);
    return 1;
  };
  const isVisible = (el) => {
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };
  const shortSel = (el) => {
    const tag = el.tagName.toLowerCase();
    const id = el.id ? '#' + el.id : '';
    const cls = typeof el.className === 'string' && el.className.trim()
      ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.')
      : '';
    return tag + id + cls;
  };
  const rgbToChroma = (c) => {
    if (isTransparent(c)) return 0;
    const nums = c.match(/[0-9.]+/g);
    if (!nums || nums.length < 3) return 0;
    const r = parseFloat(nums[0]) / 255;
    const g = parseFloat(nums[1]) / 255;
    const b = parseFloat(nums[2]) / 255;
    return Math.max(r, g, b) - Math.min(r, g, b);
  };

  // Root canvas / color-scheme detection (B8)
  const htmlStyle = getComputedStyle(document.documentElement);
  const bodyStyle = getComputedStyle(document.body);
  const rootColorScheme = htmlStyle.colorScheme || bodyStyle.colorScheme || 'normal';
  const rootCanvasUnset = isTransparent(htmlStyle.backgroundColor) && isTransparent(bodyStyle.backgroundColor);

  // 1. Horizontal overflow (including hidden/clip cheat detection)
  const docOverflow = document.documentElement.scrollWidth - vw;
  const clippedX = ['hidden', 'clip'].includes(htmlStyle.overflowX) || ['hidden', 'clip'].includes(bodyStyle.overflowX);
  let maxRight = vw;
  let overflowOffender = null;
  for (const el of document.querySelectorAll('body *')) {
    if (!isVisible(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.right > maxRight + 2) {
      maxRight = r.right;
      overflowOffender = shortSel(el);
    }
  }

  // 2. Visible text nodes for WCAG/APCA contrast (B6 dedup + 400 cap, B7 opacity + gradient)
  const textSamples = [];
  const seenTextSigs = new Set();
  const MAX_TEXT_SAMPLES = 400;
  let contrastTotalUnique = 0;
  let contrastTruncated = false;

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (!node.nodeValue || !node.nodeValue.trim()) continue;
    const el = node.parentElement;
    if (!el || !isVisible(el)) continue;
    const style = getComputedStyle(el);
    const bgStack = [];
    let effectiveOpacity = 1;
    let unverifiedGradient = false;
    let hitOpaqueBg = false;
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const cs = getComputedStyle(cur);
      const op = parseFloat(cs.opacity);
      if (Number.isFinite(op)) effectiveOpacity *= op;
      if (!hitOpaqueBg) {
        const bgImg = cs.backgroundImage || '';
        if (bgImg.includes('gradient(')) {
          unverifiedGradient = true;
        }
        const bg = cs.backgroundColor;
        if (!isTransparent(bg)) {
          bgStack.push(bg);
          if (parseAlpha(bg) >= 1) hitOpaqueBg = true;
        }
      }
      cur = cur.parentElement;
    }
    if (effectiveOpacity === 0) continue;

    const sel = shortSel(el);
    const fontSize = parseFloat(style.fontSize) || 16;
    const fontWeight = parseInt(style.fontWeight, 10) || 400;
    const opKey = effectiveOpacity.toFixed(3);
    const sig = sel + '|' + style.color + '|' + bgStack.join('>') + '|' + fontSize + '|' + fontWeight + '|' + opKey + '|' + (unverifiedGradient ? '1' : '0');
    if (seenTextSigs.has(sig)) continue;
    seenTextSigs.add(sig);
    contrastTotalUnique += 1;
    if (textSamples.length >= MAX_TEXT_SAMPLES) {
      contrastTruncated = true;
      continue;
    }
    textSamples.push({
      selector: sel,
      fg: style.color,
      bgStack,
      fontSize,
      fontWeight,
      effectiveOpacity: Number(opKey),
      unverifiedGradient,
      sample: node.nodeValue.trim().slice(0, 40),
    });
  }

  // 3. Hit targets (WCAG 2.5.8)
  const hitTargets = [];
  const interactive = [...document.querySelectorAll('button, a[href], input:not([type="hidden"]), select, textarea, [role="button"]')].filter(isVisible);
  const hasInteractive = interactive.length > 0 || document.querySelectorAll('form').length > 0;
  for (const el of interactive) {
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const isInlineLink = el.tagName === 'A' && style.display === 'inline';
    hitTargets.push({
      selector: shortSel(el),
      width: Math.round(r.width * 10) / 10,
      height: Math.round(r.height * 10) / 10,
      cx: r.left + r.width / 2,
      cy: r.top + r.height / 2,
      isInlineLink,
    });
  }

  // 4. Broken images & missing aspect-ratio/dimensions
  const images = [];
  for (const img of document.querySelectorAll('img')) {
    const style = getComputedStyle(img);
    if (style.display === 'none') continue;
    images.push({
      selector: shortSel(img),
      src: img.getAttribute('src') || '',
      broken: img.complete && img.naturalWidth === 0,
      hasDims: (img.hasAttribute('width') && img.hasAttribute('height')) || style.aspectRatio !== 'auto',
    });
  }

  // 5. Primary CTA above the fold (B3)
  let primaryCta = null;
  const explicitCta = [...document.querySelectorAll('[data-primary-cta], .btn-primary, button[type="submit"], a.primary')].find(isVisible);
  if (explicitCta) {
    const r = explicitCta.getBoundingClientRect();
    primaryCta = {
      selector: shortSel(explicitCta),
      top: Math.round(r.top),
      bottom: Math.round(r.bottom),
      aboveFold: r.top < vh && r.bottom > 0,
      inferred: false,
    };
  } else {
    // Visually prominent filled accent button/link above the fold
    for (const el of document.querySelectorAll('button, a[href], [role="button"]')) {
      if (!isVisible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.height < 32 || r.width < 64 || r.top >= vh || r.bottom <= 0) continue;
      const cs = getComputedStyle(el);
      const bg = cs.backgroundColor;
      if (isTransparent(bg) || parseAlpha(bg) < 0.85) continue;
      let parentBg = null;
      let p = el.parentElement;
      while (p && p.nodeType === 1) {
        const pbg = getComputedStyle(p).backgroundColor;
        if (!isTransparent(pbg)) { parentBg = pbg; break; }
        p = p.parentElement;
      }
      const sameAsParent = parentBg && bg === parentBg;
      if (sameAsParent) continue;
      const chroma = rgbToChroma(bg);
      // Prominent if saturated fill OR high-contrast filled button distinct from parent surface
      if (chroma >= 0.12 || (parentBg && bg !== parentBg)) {
        primaryCta = {
          selector: shortSel(el),
          top: Math.round(r.top),
          bottom: Math.round(r.bottom),
          aboveFold: true,
          inferred: true,
        };
        break;
      }
    }
  }

  // 6. Nested bordered-container depth (>= 3)
  const hasVisibleBorder = (el) => {
    const s = getComputedStyle(el);
    const bw = Math.min(parseFloat(s.borderTopWidth), parseFloat(s.borderRightWidth), parseFloat(s.borderBottomWidth), parseFloat(s.borderLeftWidth));
    if (bw < 1) return false;
    if (s.borderTopStyle === 'none') return false;
    return !isTransparent(s.borderTopColor);
  };
  let maxBorderDepth = 0;
  let deepestBorderSel = null;
  for (const el of document.querySelectorAll('body *')) {
    if (!isVisible(el) || ['TABLE', 'TR', 'TD', 'TH', 'FIELDSET'].includes(el.tagName)) continue;
    let depth = 0;
    let cur = el;
    while (cur && cur !== document.body) {
      if (hasVisibleBorder(cur)) depth += 1;
      cur = cur.parentElement;
    }
    if (depth > maxBorderDepth) {
      maxBorderDepth = depth;
      deepestBorderSel = shortSel(el);
    }
  }

  // 7. Mixed radius among sibling interactive controls (B4: 4-24px)
  const mixedRadius = [];
  const checkedParents = new Set();
  for (const el of interactive) {
    const p = el.parentElement;
    if (!p || checkedParents.has(p)) continue;
    checkedParents.add(p);
    const sibs = [...p.children].filter((c) => isVisible(c) && c.matches('button, a, input, select'));
    if (sibs.length < 2) continue;
    let hasPill = false;
    let hasRect = false;
    for (const s of sibs) {
      const r = s.getBoundingClientRect();
      const rad = parseFloat(getComputedStyle(s).borderTopLeftRadius) || 0;
      if (rad >= 999 || (r.height > 0 && rad >= r.height / 2 - 1 && r.height <= 60)) hasPill = true;
      else if (rad >= 4 && rad <= 24) hasRect = true;
    }
    if (hasPill && hasRect) mixedRadius.push(shortSel(p));
  }

  // 8. Nested/Tailwind/scattered chromatic pill/tag background colors per subtree (B5)
  const badgeGroups = [];
  const tagCandidates = [];
  for (const el of document.querySelectorAll('span, a, li, div, label, button')) {
    if (!isVisible(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.height <= 0 || r.height > 36 || r.width <= 0 || r.width > 260) continue;
    // Skip elements containing other block elements
    const txt = (el.textContent || '').trim();
    if (txt.length < 1 || txt.length > 32) continue;
    const bg = getComputedStyle(el).backgroundColor;
    if (isTransparent(bg)) continue;
    if (rgbToChroma(bg) < 0.08) continue;
    // Prefer leaf-most chip element if parent also matched with identical text
    tagCandidates.push({ el, bg });
  }
  const tagSet = new Set(tagCandidates.map((t) => t.el));
  const leafTags = tagCandidates.filter((t) => {
    for (const child of t.el.querySelectorAll('*')) {
      if (tagSet.has(child)) return false;
    }
    return true;
  });

  // Group leaf chromatic tags into containers (deepest first; skip outer wrapper if inner container already has >=4)
  const allContainers = [...document.querySelectorAll('div, ul, ol, section, article, aside, header, nav, footer')];
  const containerTagMap = new Map();
  for (const tag of leafTags) {
    let p = tag.el.parentElement;
    while (p && p !== document.body) {
      if (p.matches('div, ul, ol, section, article, aside, header, nav, footer')) {
        if (!containerTagMap.has(p)) containerTagMap.set(p, []);
        containerTagMap.get(p).push(tag.bg);
      }
      p = p.parentElement;
    }
  }
  const flaggedContainers = new Set();
  for (let i = allContainers.length - 1; i >= 0; i -= 1) {
    const c = allContainers[i];
    const colors = containerTagMap.get(c);
    if (!colors || colors.length < 4) continue;
    let hasFlaggedChild = false;
    for (const fc of flaggedContainers) {
      if (c.contains(fc)) { hasFlaggedChild = true; break; }
    }
    if (hasFlaggedChild) continue;
    flaggedContainers.add(c);
    badgeGroups.push({
      selector: shortSel(c),
      colors,
    });
  }

  // 9. Stretched grid/flex card dead-void ratio per row (B2)
  const deadVoids = [];
  for (const grid of document.querySelectorAll('main, section, div, ul')) {
    const gs = getComputedStyle(grid);
    if (gs.display !== 'grid' && gs.display !== 'flex') continue;
    const cards = [...grid.children].filter((c) => isVisible(c) && c.getBoundingClientRect().height >= 140);
    if (cards.length < 2) continue;

    // Group cards into rows by vertical top position (<= 8px tolerance)
    const rows = [];
    for (const card of cards) {
      const cr = card.getBoundingClientRect();
      let row = rows.find((rw) => Math.abs(rw.top - cr.top) <= 8);
      if (!row) {
        row = { top: cr.top, items: [] };
        rows.push(row);
      }
      const padBottom = parseFloat(getComputedStyle(card).paddingBottom) || 0;
      const kids = [...card.children].filter(isVisible);
      const lastBottom = kids.length > 0 ? Math.max(...kids.map((k) => k.getBoundingClientRect().bottom)) : cr.top;
      const voidPx = kids.length > 0 ? (cr.bottom - padBottom) - lastBottom : 0;
      const ratio = cr.height > 0 ? voidPx / cr.height : 0;
      row.items.push({ card, height: cr.height, voidPx, ratio, hasKids: kids.length > 0 });
    }

    for (const row of rows) {
      if (row.items.length < 2) continue;
      const maxH = Math.max(...row.items.map((it) => it.height));
      for (const it of row.items) {
        if (!it.hasKids) continue;
        // Stretched to row height with large bottom dead void while sibling is fuller
        const stretched = Math.abs(it.height - maxH) <= 6;
        const siblingFuller = row.items.some((other) => other !== it && other.ratio < it.ratio - 0.12);
        if (stretched && siblingFuller && it.voidPx >= 80 && it.ratio >= 0.35) {
          deadVoids.push({
            selector: shortSel(it.card),
            voidPx: Math.round(it.voidPx),
            ratio: Number(it.ratio.toFixed(2)),
          });
        }
      }
    }
  }

  return {
    vw,
    vh,
    scrollWidth: Math.round(document.documentElement.scrollWidth),
    rootColorScheme,
    rootCanvasUnset,
    docOverflow,
    clippedX,
    maxRight: Math.round(maxRight),
    overflowOffender,
    textSamples,
    contrastSampled: textSamples.length,
    contrastTotalUnique,
    contrastTruncated,
    hitTargets,
    hasInteractive,
    images,
    primaryCta,
    maxBorderDepth,
    deepestBorderSel,
    mixedRadius,
    badgeGroups,
    deadVoids,
    failedFonts: (() => {
      const out = [];
      if (document.fonts) {
        for (const f of document.fonts) {
          if (f.status === 'error' && f.family) {
            const clean = f.family.replace(/["']/g, '').trim();
            if (clean && !out.includes(clean)) out.push(clean);
          }
        }
      }
      return out;
    })(),
  };
})()`;

function rgbToHueChroma(c) {
  const max = Math.max(c.r, c.g, c.b);
  const min = Math.min(c.r, c.g, c.b);
  const delta = max - min;
  if (delta < 0.08) return { saturated: false, hue: 0 };
  let h = 0;
  if (max === c.r) h = ((c.g - c.b) / delta) % 6;
  else if (max === c.g) h = (c.b - c.r) / delta + 2;
  else h = (c.r - c.g) / delta + 4;
  h = Math.round(h * 60);
  if (h < 0) h += 360;
  return { saturated: true, hue: h };
}

function scoreProbeResult(viewport, probe, consoleErrors, { colorScheme = 'light', ctaCheck = true } = {}) {
  const findings = [];
  const vp = viewport.name;

  // Console errors (P0)
  for (const msg of consoleErrors) {
    findings.push({ viewport: vp, colorScheme, severity: 'P0', gate: 'render/console-error', selector: 'window', message: msg });
  }

  // Horizontal overflow (P0) — compare against requested viewport.width as well as innerWidth (handles mobile layout-viewport expansion)
  const targetVw = Math.min(probe.vw, viewport.width);
  const actualScrollWidth = typeof probe.scrollWidth === 'number' ? probe.scrollWidth : probe.vw + probe.docOverflow;
  const effectiveExcess = Math.max(probe.docOverflow, actualScrollWidth - viewport.width);
  if (effectiveExcess > 1 || probe.maxRight > targetVw + 2) {
    findings.push({
      viewport: vp,
      colorScheme,
      severity: 'P0',
      gate: 'render/overflow-x',
      selector: probe.overflowOffender || 'html',
      message: `Horizontal overflow detected (scrollWidth excess=${effectiveExcess}px, maxRight=${probe.maxRight}px > ${targetVw}px).`,
    });
  }

  // Root canvas background unset notice (B8)
  const isDarkEffective =
    colorScheme === 'dark' ||
    (typeof probe.rootColorScheme === 'string' && /\bdark\b/i.test(probe.rootColorScheme) && !/\blight\b/i.test(probe.rootColorScheme));

  if (probe.rootCanvasUnset) {
    findings.push({
      viewport: vp,
      colorScheme,
      severity: 'P2',
      gate: 'render/root-canvas-unset',
      selector: 'html, body',
      message: `Root canvas background is transparent; compositing text against ${isDarkEffective ? '#121212 (dark fallback)' : '#FFFFFF (light fallback)'}.`,
    });
  }

  // Contrast truncation warning (B6)
  if (probe.contrastTruncated) {
    findings.push({
      viewport: vp,
      colorScheme,
      severity: 'P2',
      gate: 'render/contrast-truncated',
      selector: 'document',
      message: `Sampled ${probe.contrastSampled} of ${probe.contrastTotalUnique} unique text style signatures (cap: 400).`,
    });
  }

  // Web font load failures (P2)
  for (const fam of probe.failedFonts || []) {
    findings.push({
      viewport: vp,
      colorScheme,
      severity: 'P2',
      gate: 'render/font-not-loaded',
      selector: 'document.fonts',
      message: `Web font "${fam}" failed to load (browser silently fell back to system font).`,
    });
  }

  // Contrast (P0) via contrast.mjs with cumulative opacity (B7) and dark root fallback (B8)
  const baseCanvas = isDarkEffective
    ? { r: 18 / 255, g: 18 / 255, b: 18 / 255, a: 1 }
    : { r: 1, g: 1, b: 1, a: 1 };

  const seenContrast = new Set();
  const seenGradient = new Set();
  for (const sample of probe.textSamples) {
    if (sample.unverifiedGradient) {
      if (!seenGradient.has(sample.selector)) {
        seenGradient.add(sample.selector);
        findings.push({
          viewport: vp,
          colorScheme,
          severity: 'P2',
          gate: 'render/gradient-contrast-unverified',
          selector: sample.selector,
          message: `Text sits over a CSS gradient background; flat contrast cannot verify legibility on "${sample.sample}".`,
        });
      }
      continue;
    }

    try {
      const rawFg = parseColor(sample.fg);
      const effOp = Number.isFinite(sample.effectiveOpacity) ? sample.effectiveOpacity : 1;
      const fg = { r: rawFg.r, g: rawFg.g, b: rawFg.b, a: rawFg.a * effOp };
      let bg = { ...baseCanvas };
      for (let i = sample.bgStack.length - 1; i >= 0; i -= 1) {
        const layer = parseColor(sample.bgStack[i]);
        bg = layer.a < 1 ? composite(layer, bg) : layer;
      }
      const res = evaluateContrastRgba(fg, bg);
      const isLarge = sample.fontSize >= 24 || (sample.fontSize >= 18.67 && sample.fontWeight >= 700);
      const req = isLarge ? 3.0 : 4.5;
      if (res.wcagRatio < req) {
        const key = `${sample.selector}:${res.wcagRatio}`;
        if (!seenContrast.has(key)) {
          seenContrast.add(key);
          findings.push({
            viewport: vp,
            colorScheme,
            severity: 'P0',
            gate: 'render/contrast',
            selector: sample.selector,
            message: `Contrast ${res.wcagRatio}:1 < ${req}:1 (APCA Lc ${res.apcaLc}) on "${sample.sample}".`,
            value: { wcagRatio: res.wcagRatio, apcaLc: res.apcaLc, fg: sample.fg, effectiveOpacity: effOp },
          });
        }
      }
    } catch {
      // skip unparseable exotic color
    }
  }

  // Hit target size (P0 mobile < 44x44, P1 desktop < 24x24)
  for (const t of probe.hitTargets) {
    if (t.isInlineLink) continue;
    if (viewport.mobile && (t.width < 44 || t.height < 44)) {
      findings.push({
        viewport: vp,
        colorScheme,
        severity: 'P0',
        gate: 'render/hit-target',
        selector: t.selector,
        message: `Mobile touch target ${t.width}x${t.height}px < 44x44px minimum.`,
      });
    } else if (!viewport.mobile && (t.width < 24 || t.height < 24)) {
      findings.push({
        viewport: vp,
        colorScheme,
        severity: 'P1',
        gate: 'render/hit-target',
        selector: t.selector,
        message: `Desktop target ${t.width}x${t.height}px < 24x24px WCAG 2.5.8 minimum.`,
      });
    }
  }

  // Broken images (P0) & missing dimensions (P1)
  for (const img of probe.images) {
    if (img.broken) {
      findings.push({ viewport: vp, colorScheme, severity: 'P0', gate: 'render/broken-image', selector: img.selector, message: `Broken image (naturalWidth === 0): ${img.src}` });
    } else if (!img.hasDims) {
      findings.push({ viewport: vp, colorScheme, severity: 'P1', gate: 'render/broken-image', selector: img.selector, message: 'Image lacks explicit width/height attributes or CSS aspect-ratio.' });
    }
  }

  // Primary CTA presence & fold (B3)
  if (ctaCheck) {
    if (probe.hasInteractive && !probe.primaryCta) {
      findings.push({
        viewport: vp,
        colorScheme,
        severity: 'P1',
        gate: 'render/primary-cta-missing',
        selector: 'document',
        message: 'No primary CTA detected despite interactive elements (add [data-primary-cta], .btn-primary, button[type="submit"], a.primary, or pass --no-cta-check).',
      });
    } else if (probe.primaryCta && !probe.primaryCta.aboveFold) {
      findings.push({
        viewport: vp,
        colorScheme,
        severity: 'P1',
        gate: 'render/primary-cta-fold',
        selector: probe.primaryCta.selector,
        message: `Primary CTA starts at y=${probe.primaryCta.top}px, below the ${probe.vh}px fold.`,
      });
    }
  }

  // Nested borders (P1; B10 harmonized wording)
  if (probe.maxBorderDepth >= 3) {
    findings.push({
      viewport: vp,
      colorScheme,
      severity: 'P1',
      gate: 'render/nested-borders',
      selector: probe.deepestBorderSel,
      message: `Nested visible border depth is ${probe.maxBorderDepth} (max 1 nested bordered box inside a card = 2 total visible bordered layers).`,
    });
  }

  // Mixed radius (P1; B4: 4-24px)
  for (const sel of probe.mixedRadius) {
    findings.push({
      viewport: vp,
      colorScheme,
      severity: 'P1',
      gate: 'render/mixed-radius',
      selector: sel,
      message: 'Sibling interactive controls mix full-pill and 4-24px border radii.',
    });
  }

  // Hue count per tag/pill container (P1; B5)
  for (const group of probe.badgeGroups) {
    const hues = [];
    for (const cStr of group.colors) {
      try {
        const { saturated, hue } = rgbToHueChroma(parseColor(cStr));
        if (!saturated) continue;
        if (!hues.some((h) => Math.min(Math.abs(h - hue), 360 - Math.abs(h - hue)) < 20)) {
          hues.push(hue);
        }
      } catch {
        // ignore
      }
    }
    if (hues.length >= 4) {
      findings.push({
        viewport: vp,
        colorScheme,
        severity: 'P1',
        gate: 'render/hue-count',
        selector: group.selector,
        message: `Container renders ${hues.length} distinct saturated tag/pill hues (max recommended: <= 3).`,
      });
    }
  }

  // Card dead-voids (P1; B2)
  for (const dv of probe.deadVoids) {
    findings.push({
      viewport: vp,
      colorScheme,
      severity: 'P1',
      gate: 'render/card-dead-void',
      selector: dv.selector,
      message: `Stretched card has ${dv.voidPx}px (${Math.round(dv.ratio * 100)}%) empty dead void at bottom.`,
    });
  }

  return findings;
}

function summarizeCounts(findings) {
  return {
    p0: findings.filter((f) => f.severity === 'P0').length,
    p1: findings.filter((f) => f.severity === 'P1').length,
    p2: findings.filter((f) => f.severity === 'P2').length,
  };
}

function screenshotFilename(vp, scheme, multiScheme) {
  return multiScheme ? `${vp.name}-${vp.width}-${scheme}.jpg` : `${vp.name}-${vp.width}.jpg`;
}

function viewportMetaKey(vp, scheme, multiScheme) {
  return multiScheme ? `${vp.name}-${scheme}` : vp.name;
}

async function runWithCdpPipe(chromeBin, targetUrl, { outDir, reducedMotion, timeoutMs, schemes, themeAttr, ctaCheck }) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'desu-cdp-'));
  const args = [
    '--headless=new',
    '--remote-debugging-pipe',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--disable-extensions',
    '--no-first-run',
    '--proxy-bypass-list=127.0.0.1,localhost,[::1]',
    ...(targetUrl.startsWith('http://127.0.0.1') || targetUrl.startsWith('http://localhost') ? ['--no-proxy-server'] : []),
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ];

  const child = spawn(chromeBin, args, {
    stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'],
  });

  // B9: Drain stderr into bounded 4 KiB tail buffer to prevent pipe deadlock
  const STDERR_TAIL_MAX = 4096;
  let stderrTail = '';
  if (child.stderr) {
    child.stderr.on('data', (chunk) => {
      stderrTail += chunk.toString('utf8');
      if (stderrTail.length > STDERR_TAIL_MAX) {
        stderrTail = stderrTail.slice(stderrTail.length - STDERR_TAIL_MAX);
      }
    });
  }

  const writePipe = child.stdio[3];
  const readPipe = child.stdio[4];
  let nextId = 1;
  const pending = new Map();
  const listeners = new Set();

  const decoder = createNulFrameDecoder((msg) => {
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      clearTimeout(p.timer);
      if (msg.error) p.reject(new Error(`CDP ${msg.error.code}: ${msg.error.message}`));
      else p.resolve(msg.result);
    } else if (msg.method) {
      for (const fn of [...listeners]) fn(msg);
    }
  });

  readPipe.on('data', decoder);

  const rejectAllPending = (reason) => {
    for (const p of pending.values()) {
      clearTimeout(p.timer);
      p.reject(new Error(reason));
    }
    pending.clear();
  };

  child.once('exit', (code, signal) => {
    if (pending.size > 0) {
      const tail = stderrTail.trim() ? ` | stderr: ${stderrTail.trim()}` : '';
      rejectAllPending(`Chromium exited unexpectedly (code=${code}, signal=${signal})${tail}`);
    }
  });

  const send = (method, params = {}, sessionId = undefined) => new Promise((resolve, reject) => {
    const id = nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`CDP timeout on ${method}`));
    }, timeoutMs);
    pending.set(id, { resolve, reject, timer });
    writePipe.write(JSON.stringify(payload) + '\0');
  });

  const multiScheme = schemes.length > 1;

  try {
    const version = await send('Browser.getVersion');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });

    await send('Page.enable', {}, sessionId);
    await send('Runtime.enable', {}, sessionId);

    const allFindings = [];
    const viewportMeta = {};

    for (const vp of VIEWPORTS) {
      for (const scheme of schemes) {
        const consoleErrors = [];
        const onEvent = (ev) => {
          if (ev.sessionId !== sessionId) return;
          if (ev.method === 'Runtime.exceptionThrown') {
            consoleErrors.push(ev.params?.exceptionDetails?.text || 'Uncaught exception');
          } else if (ev.method === 'Runtime.consoleAPICalled' && ev.params?.type === 'error') {
            const text = (ev.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ').trim();
            consoleErrors.push(text || 'console.error');
          }
        };
        listeners.add(onEvent);

        let waitLoad = null;
        let loadTimer = null;
        try {
          await send('Emulation.setDeviceMetricsOverride', {
            width: vp.width,
            height: vp.height,
            deviceScaleFactor: 1,
            mobile: vp.mobile,
          }, sessionId);

          const mediaFeatures = [{ name: 'prefers-color-scheme', value: scheme }];
          if (reducedMotion) mediaFeatures.push({ name: 'prefers-reduced-motion', value: 'reduce' });
          await send('Emulation.setEmulatedMedia', { features: mediaFeatures }, sessionId);

          const loadDone = new Promise((resolve) => {
            waitLoad = (ev) => {
              if (ev.sessionId === sessionId && ev.method === 'Page.loadEventFired') {
                listeners.delete(waitLoad);
                waitLoad = null;
                resolve();
              }
            };
            listeners.add(waitLoad);
          });

          await send('Page.navigate', { url: targetUrl }, sessionId);
          await Promise.race([
            loadDone,
            new Promise((_, rej) => {
              loadTimer = setTimeout(() => rej(new Error(`Page load timeout (${timeoutMs}ms)`)), timeoutMs);
            }),
          ]);

          if (themeAttr) {
            await send('Runtime.evaluate', {
              expression: `(() => {
                const s = document.createElement('style');
                s.id = '__desu_no_trans';
                s.textContent = '*,*::before,*::after{transition-duration:0s!important;animation-duration:0s!important;}';
                document.head.appendChild(s);
                document.documentElement.setAttribute(${JSON.stringify(themeAttr.name)}, ${JSON.stringify(themeAttr.value)});
                void document.documentElement.offsetHeight;
                s.remove();
              })()`,
            }, sessionId);
          }

          // Settle fonts + 2 animation frames
          await send('Runtime.evaluate', {
            expression: 'Promise.resolve(document.fonts && document.fonts.ready).then(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))',
            awaitPromise: true,
          }, sessionId);

          const evalRes = await send('Runtime.evaluate', {
            expression: DOM_PROBE_EXPRESSION,
            returnByValue: true,
          }, sessionId);

          const probe = evalRes?.result?.value;
          const vpFindings = scoreProbeResult(vp, probe, consoleErrors, { colorScheme: scheme, ctaCheck });
          allFindings.push(...vpFindings);

          let screenshotPath = null;
          if (outDir) {
            fs.mkdirSync(outDir, { recursive: true });
            const shot = await send('Page.captureScreenshot', {
              format: 'jpeg',
              quality: 65,
              captureBeyondViewport: false,
            }, sessionId);
            screenshotPath = path.join(outDir, screenshotFilename(vp, scheme, multiScheme));
            fs.writeFileSync(screenshotPath, Buffer.from(shot.data, 'base64'));
          }

          const metaKey = viewportMetaKey(vp, scheme, multiScheme);
          viewportMeta[metaKey] = {
            width: vp.width,
            height: vp.height,
            colorScheme: scheme,
            contrastSampled: probe.contrastSampled,
            contrastTotalUnique: probe.contrastTotalUnique,
            contrastTruncated: probe.contrastTruncated,
            screenshot: screenshotPath,
            summary: summarizeCounts(vpFindings),
          };
        } finally {
          if (loadTimer) clearTimeout(loadTimer);
          if (waitLoad) listeners.delete(waitLoad);
          listeners.delete(onEvent);
        }
      }
    }

    await send('Browser.close').catch(() => {});
    return {
      driver: 'cdp-pipe',
      browser: version?.product || path.basename(chromeBin),
      viewports: viewportMeta,
      findings: allFindings,
    };
  } finally {
    listeners.clear();
    for (const p of pending.values()) clearTimeout(p.timer);
    pending.clear();
    try { writePipe.destroy(); } catch { /* ignore */ }
    try { readPipe.destroy(); } catch { /* ignore */ }
    try { child.kill('SIGKILL'); } catch { /* ignore */ }
    await new Promise((r) => {
      if (child.exitCode !== null || child.killed) {
        setTimeout(r, 80);
      } else {
        child.once('exit', () => setTimeout(r, 40));
        setTimeout(r, 250);
      }
    });
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    } catch { /* ignore temp cleanup race */ }
  }
}

async function runWithPlaywright(playwright, targetUrl, { outDir, reducedMotion, timeoutMs, schemes, themeAttr, ctaCheck }) {
  const browser = await playwright.chromium.launch({ headless: true });
  const multiScheme = schemes.length > 1;
  try {
    const allFindings = [];
    const viewportMeta = {};
    for (const vp of VIEWPORTS) {
      for (const scheme of schemes) {
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          isMobile: vp.mobile,
          colorScheme: scheme,
          reducedMotion: reducedMotion ? 'reduce' : 'no-preference',
        });
        try {
          const page = await context.newPage();
          const consoleErrors = [];
          page.on('pageerror', (err) => consoleErrors.push(err.message));
          page.on('console', (msg) => {
            if (msg.type() === 'error') consoleErrors.push(msg.text());
          });

          await page.goto(targetUrl, { waitUntil: 'load', timeout: timeoutMs });
          if (themeAttr) {
            await page.evaluate(({ name, value }) => {
              const s = document.createElement('style');
              s.id = '__desu_no_trans';
              s.textContent = '*,*::before,*::after{transition-duration:0s!important;animation-duration:0s!important;}';
              document.head.appendChild(s);
              document.documentElement.setAttribute(name, value);
              void document.documentElement.offsetHeight;
              s.remove();
            }, themeAttr);
          }
          await page.evaluate(() => Promise.resolve(document.fonts?.ready).then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));
          const probe = await page.evaluate(DOM_PROBE_EXPRESSION);
          const vpFindings = scoreProbeResult(vp, probe, consoleErrors, { colorScheme: scheme, ctaCheck });
          allFindings.push(...vpFindings);

          let screenshotPath = null;
          if (outDir) {
            fs.mkdirSync(outDir, { recursive: true });
            screenshotPath = path.join(outDir, screenshotFilename(vp, scheme, multiScheme));
            await page.screenshot({ path: screenshotPath, type: 'jpeg', quality: 65, fullPage: false });
          }

          const metaKey = viewportMetaKey(vp, scheme, multiScheme);
          viewportMeta[metaKey] = {
            width: vp.width,
            height: vp.height,
            colorScheme: scheme,
            contrastSampled: probe.contrastSampled,
            contrastTotalUnique: probe.contrastTotalUnique,
            contrastTruncated: probe.contrastTruncated,
            screenshot: screenshotPath,
            summary: summarizeCounts(vpFindings),
          };
        } finally {
          await context.close();
        }
      }
    }
    return {
      driver: 'playwright',
      browser: `Playwright Chromium ${browser.version()}`,
      viewports: viewportMeta,
      findings: allFindings,
    };
  } finally {
    await browser.close();
  }
}

export async function auditRender(
  target,
  {
    outDir = null,
    strict = false,
    reducedMotion = false,
    timeoutMs = 15000,
    colorScheme = 'light',
    themeAttr = null,
    ctaCheck = true,
    designMdPath = null,
    env = process.env,
    detectChromiumFn = detectChromiumBinary,
    loadPlaywrightFn = defaultLoadPlaywright,
  } = {},
) {
  if (!VALID_COLOR_SCHEMES.includes(colorScheme)) {
    return {
      tool: 'audit-render',
      version: AUDIT_VERSION,
      status: 'error',
      reason: `Invalid colorScheme "${colorScheme}". Expected one of: ${VALID_COLOR_SCHEMES.join(', ')}.`,
      exitCode: 2,
    };
  }

  let parsedThemeAttr = null;
  if (themeAttr != null) {
    parsedThemeAttr = typeof themeAttr === 'string' ? parseThemeAttr(themeAttr) : themeAttr;
    if (!parsedThemeAttr || !parsedThemeAttr.name) {
      return {
        tool: 'audit-render',
        version: AUDIT_VERSION,
        status: 'error',
        reason: `Invalid themeAttr "${themeAttr}". Expected format: attr=value.`,
        exitCode: 2,
      };
    }
  }

  const playwright = await loadPlaywrightFn(env);
  const chromeBin = playwright ? null : detectChromiumFn(env);
  if (!playwright && !chromeBin) {
    return {
      tool: 'audit-render',
      version: AUDIT_VERSION,
      status: 'unmeasured',
      reason: 'No Playwright package or local Chromium/Chrome binary found. Install Chromium or set CHROME_PATH, or install playwright.',
      exitCode: 2,
    };
  }

  const isUrl = /^https?:\/\//i.test(target);
  let resolvedUrl = target;
  if (isUrl) {
    const parsed = new URL(target);
    const host = parsed.hostname.toLowerCase();
    if (host === '169.254.169.254' || host === 'metadata.google.internal' || host === '169.254.170.2') {
      return { tool: 'audit-render', version: AUDIT_VERSION, status: 'error', reason: `Blocked metadata host: ${host}`, exitCode: 2 };
    }
  } else {
    if (!fs.existsSync(target)) {
      return { tool: 'audit-render', version: AUDIT_VERSION, status: 'error', reason: `File not found: ${target}`, exitCode: 2 };
    }
    resolvedUrl = pathToFileURL(path.resolve(target)).href;
  }

  const schemes = colorScheme === 'both' ? ['light', 'dark'] : [colorScheme];

  const run = playwright
    ? await runWithPlaywright(playwright, resolvedUrl, { outDir, reducedMotion, timeoutMs, schemes, themeAttr: parsedThemeAttr, ctaCheck })
    : await runWithCdpPipe(chromeBin, resolvedUrl, { outDir, reducedMotion, timeoutMs, schemes, themeAttr: parsedThemeAttr, ctaCheck });

  let activeFindings = run.findings;
  let suppressedFindings = [];
  if (designMdPath) {
    const exceptions = loadDesignExceptions(designMdPath);
    const applied = applyDesignExceptions(run.findings, exceptions);
    activeFindings = applied.active;
    suppressedFindings = applied.suppressed;
  }

  const counts = summarizeCounts(activeFindings);
  const exitCode = counts.p0 > 0 || (strict && counts.p1 > 0) ? 1 : 0;

  return {
    tool: 'audit-render',
    version: AUDIT_VERSION,
    status: 'measured',
    driver: run.driver,
    browser: run.browser,
    colorScheme,
    target: isUrl ? target : path.resolve(target),
    viewports: run.viewports,
    summary: { ...counts, suppressed: suppressedFindings.length },
    findings: activeFindings,
    suppressed: suppressedFindings,
    exitCode,
  };
}

function formatHuman(report) {
  if (report.status !== 'measured') {
    return `audit-render v${report.version} [${report.status}]: ${report.reason}`;
  }
  const lines = [
    `audit-render v${report.version} | driver=${report.driver} | browser=${report.browser} | scheme=${report.colorScheme}`,
    `target: ${report.target}`,
  ];
  for (const [name, info] of Object.entries(report.viewports)) {
    const trunc = info.contrastTruncated ? ` [contrast truncated ${info.contrastSampled}/${info.contrastTotalUnique}]` : '';
    lines.push(`  ${name} (${info.width}x${info.height}, ${info.colorScheme}): ${info.summary.p0} P0, ${info.summary.p1} P1, ${info.summary.p2} P2${trunc}${info.screenshot ? ` -> ${info.screenshot}` : ''}`);
  }
  for (const f of report.findings) {
    lines.push(`  [${f.viewport}/${f.colorScheme}] ${f.severity} ${f.gate} (${f.selector})  ${f.message}`);
  }
  if (report.suppressed && report.suppressed.length > 0) {
    lines.push(`  Suppressed by DESIGN.md: ${report.suppressed.length} (P0 is never suppressed)`);
  }
  lines.push(`Summary: ${report.summary.p0} P0, ${report.summary.p1} P1, ${report.summary.p2} P2, ${report.summary.suppressed} suppressed (exit ${report.exitCode})`);
  return lines.join('\n');
}

function requireFlagValue(argv, idx, flagName) {
  const val = argv[idx + 1];
  if (val === undefined || val === '' || val.startsWith('-')) {
    console.error(`Flag ${flagName} requires a non-flag value.`);
    process.exit(2);
  }
  return val;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2);
  let outDir = null;
  let json = false;
  let strict = false;
  let reducedMotion = false;
  let timeoutMs = 15000;
  let colorScheme = 'light';
  let themeAttr = null;
  let ctaCheck = true;
  let designMdPath = null;
  let help = false;
  let target = null;

  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--json') json = true;
    else if (a === '--strict') strict = true;
    else if (a === '--reduced-motion') reducedMotion = true;
    else if (a === '--no-cta-check') ctaCheck = false;
    else if (a === '--help' || a === '-h') help = true;
    else if (a === '--out') {
      outDir = requireFlagValue(argv, i, '--out');
      i += 1;
    } else if (a === '--timeout') {
      const raw = requireFlagValue(argv, i, '--timeout');
      i += 1;
      if (!/^\d+$/.test(raw)) {
        console.error(`Invalid --timeout value "${raw}": must be a positive integer (ms).`);
        process.exit(2);
      }
      timeoutMs = Number(raw);
      if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
        console.error(`Invalid --timeout value "${raw}": must be a positive integer (ms).`);
        process.exit(2);
      }
    } else if (a === '--color-scheme') {
      const raw = requireFlagValue(argv, i, '--color-scheme');
      i += 1;
      if (!VALID_COLOR_SCHEMES.includes(raw)) {
        console.error(`Invalid --color-scheme value "${raw}": expected light, dark, or both.`);
        process.exit(2);
      }
      colorScheme = raw;
    } else if (a === '--theme-attr') {
      const raw = requireFlagValue(argv, i, '--theme-attr');
      i += 1;
      if (!parseThemeAttr(raw)) {
        console.error(`Invalid --theme-attr value "${raw}": expected attr=value.`);
        process.exit(2);
      }
      themeAttr = raw;
    } else if (a === '--design-md') {
      const raw = requireFlagValue(argv, i, '--design-md');
      i += 1;
      try {
        fs.accessSync(raw, fs.constants.R_OK);
      } catch {
        console.error(`Unreadable or missing --design-md file: ${raw}`);
        process.exit(2);
      }
      designMdPath = raw;
    } else if (a.startsWith('-')) {
      console.error(`Unknown flag: ${a}`);
      process.exit(2);
    } else if (!target) {
      target = a;
    } else {
      console.error(`Unexpected extra argument: ${a}`);
      process.exit(2);
    }
  }

  if (help) {
    console.log(HELP_TEXT);
    process.exit(0);
  }
  if (!target) {
    console.error('Usage: node audit-render.mjs <url-or-html-file> [--out <dir>] [--color-scheme light|dark|both] [--theme-attr attr=value] [--design-md path] [--no-cta-check] [--json] [--strict] [--reduced-motion] [--timeout <ms>]');
    process.exit(2);
  }

  try {
    const report = await auditRender(target, {
      outDir,
      strict,
      reducedMotion,
      timeoutMs,
      colorScheme,
      themeAttr,
      ctaCheck,
      designMdPath,
    });
    if (json) {
      const { exitCode, ...body } = report;
      console.log(JSON.stringify(body, null, 2));
      process.exit(exitCode);
    } else {
      const text = formatHuman(report);
      if (report.status === 'measured') console.log(text);
      else console.error(text);
      process.exit(report.exitCode);
    }
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(2);
  }
}
