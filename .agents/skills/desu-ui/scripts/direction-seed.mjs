#!/usr/bin/env node
/**
 * Zero-hardcode External Entropy + Boltzmann Cross-Generation Memory +
 * Parametric Layout Grammar + Contrast-Verified OKLCH Synthesizer for desu-ui.
 */

import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { evaluateContrast, parseColor } from '../../desu-color/scripts/contrast.mjs';
import {
  DEFAULT_FONT_CACHE_PATH,
  DEFAULT_SLOP_FAMILIES,
  buildGoogleFontsLink,
  loadOrFetchFontCatalog,
  pickDynamicFontTriplet,
} from './font-catalog.mjs';

export const SEED_VERSION = '1.1.2';
export const DEFAULT_HISTORY_PATH = path.join(os.homedir(), '.desu-ui', 'history.json');
export const DEFAULT_LAMBDA = 1.6;
export const DEFAULT_DECAY_HALFLIFE_DAYS = 45;
export const VALID_PRODUCT_TYPES = Object.freeze(['app-utility', 'community-hybrid', 'brand-editorial']);

const HUE_BUCKET_COUNT = 12; // 30deg sectors across continuous 0..360 circle

// Orthogonal parametric grammar dimensions (combinatorial -> hundreds of valid layouts)
const GRAMMAR_AXES = Object.freeze({
  navPlacement: {
    'app-utility': ['left-fixed-sidebar', 'slim-topbar-switcher', 'split-rail-command'],
    'community-hybrid': ['slim-topbar-plus-bottom-tabs', 'compact-side-rail-plus-tabs', 'inline-filter-topbar-plus-tabs'],
    'brand-editorial': ['minimal-top-rule-no-tabs', 'split-top-with-cart-drawer', 'floating-slim-header-no-tabs'],
  },
  heroGeometry: {
    'app-utility': ['compact-toolbar-first', 'split-summary-header', 'inline-breadcrumb-bar'],
    'community-hybrid': ['compact-action-strip', 'spotlight-split-lead', 'minimal-masthead-above-fold'],
    'brand-editorial': ['asymmetric-split-bleed', 'full-bleed-poster-stack', 'offset-editorial-specimen', 'alternating-band-hook'],
  },
  contentStructure: {
    'app-utility': ['borderless-tabular-rows', 'master-detail-split', 'auto-fit-tool-cards', 'ruled-ledger-index'],
    'community-hybrid': ['single-stream-62ch', 'asymmetric-span-grid-start', 'ruled-ledger-index', 'snap-shelf-over-grid'],
    'brand-editorial': ['asymmetric-8-track-grid', 'alternating-color-bands', 'lead-7fr-spec-5fr', 'editorial-magazine-flow'],
  },
  dividerStyle: ['hairline-1px-weak', 'tonal-shift-borderless', 'sharp-ink-rule-1.5px', 'whitespace-only'],
  surfaceDepth: ['flat-architectural', 'subtle-bevel-raised', 'frosted-spatial-glass'],
  bandPolarity: {
    'app-utility': ['light-mineral', 'dark-obsidian'],
    'community-hybrid': ['light-mineral', 'dark-obsidian'],
    'brand-editorial': ['light-mineral', 'color-block-60-30-10', 'dark-obsidian'],
  },
});

export const HELP_TEXT = `desu-ui direction-seed v${SEED_VERSION} (zero-hardcode external entropy engine)

Usage:
  node .agents/skills/desu-ui/scripts/direction-seed.mjs [options]

Options:
  --product-type <type>   app-utility | community-hybrid | brand-editorial (default: community-hybrid)
  --subset <name>         Font subset filter: cyrillic | latin | any (default: cyrillic)
  --candidates <n>        Emit N mutually repelled directions (1-5, default: 1)
  --seed <string>         Deterministic seed for reproducible runs
  --select <n>            Select candidate 1..N (required to lock a multi-candidate batch)
  --project <name>        Optional project label stored in history
  --history <path>        History JSON path (default: ~/.desu-ui/history.json)
  --no-history            Ignore & skip writing history
  --dry-run               Read history for repulsion, do NOT write new pick
  --fonts-cache <path>    Font catalog cache JSON (default: ~/.desu-ui/fonts-cache.json)
  --refresh-fonts         Force re-fetch full Google Fonts catalog (exits 0 if used alone with --refresh-only)
  --refresh-only          Only refresh local font cache and exit
  --allow-system-fonts    Fallback to OS system fonts if offline with no cache
  --allow-slop            Do NOT exclude default overexposed fonts
  --allow-handwriting     Allow handwriting display fonts
  --ban-fonts <csv>       Extra comma-separated font families to exclude
  --lambda <num>          Boltzmann penalty strength (default: ${DEFAULT_LAMBDA})
  --format <fmt>          md | json | css (default: md)
  --write-lock <path>     Save locked direction JSON for check-seed.mjs
  --help, -h              Show this help and exit 0
`;

// --- RNG & Geometry ---

export function createRng(seedStr = null) {
  let state;
  if (seedStr !== null && seedStr !== undefined && String(seedStr).length > 0) {
    const hash = createHash('sha256').update(String(seedStr)).digest();
    state = hash.readUInt32LE(0) || 0x9e3779b9;
  } else {
    state = randomBytes(4).readUInt32LE(0) || 0x85ebca6b;
  }
  return function nextFloat() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const randRange = (rng, min, max) => min + rng() * (max - min);
const randInt = (rng, min, max) => Math.floor(randRange(rng, min, max + 1));
const randEven = (rng, min, max) => Math.round(randRange(rng, min, max) / 2) * 2;
const fmt = (n, d = 3) => Number(n.toFixed(d));

export function circularHueDistance(h1, h2) {
  const d = Math.abs((((h1 - h2) % 360) + 360) % 360);
  return Math.min(d, 360 - d);
}

export function hueBucketOf(hue) {
  const norm = ((hue % 360) + 360) % 360;
  return Math.floor(norm / (360 / HUE_BUCKET_COUNT)) % HUE_BUCKET_COUNT;
}

// --- Boltzmann Cross-Generation Memory ---

export function loadHistory(historyPath) {
  if (!historyPath || !fs.existsSync(historyPath)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(historyPath, 'utf8'));
    return Array.isArray(raw?.entries) ? raw.entries : Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function saveHistory(historyPath, entries) {
  fs.mkdirSync(path.dirname(historyPath), { recursive: true });
  fs.writeFileSync(historyPath, JSON.stringify({ version: 2, entries: entries.slice(-300) }, null, 2) + '\n', 'utf8');
}

export function decayedCount(history, key, value, nowMs = Date.now(), halfLifeDays = DEFAULT_DECAY_HALFLIFE_DAYS) {
  const tau = (halfLifeDays * 86400 * 1000) / Math.LN2;
  let score = 0;
  for (const entry of history) {
    if (!entry || entry[key] !== value) continue;
    const ts = Date.parse(entry.timestamp || '') || nowMs;
    score += Math.exp(-Math.max(0, nowMs - ts) / tau);
  }
  return score;
}

export function boltzmannWeight(score, lambda = DEFAULT_LAMBDA) {
  return Math.exp(-lambda * Math.max(0, score));
}

export function weightedPick(items, weights, rng) {
  if (!items.length) throw new Error('weightedPick received empty item pool.');
  let total = 0;
  for (const w of weights) total += w > 0 ? w : 0;
  if (total <= 0) return items[Math.floor(rng() * items.length)];
  let r = rng() * total;
  for (let i = 0; i < items.length; i += 1) {
    r -= weights[i] > 0 ? weights[i] : 0;
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

function makeMemoryPicker(history, lambda, rng) {
  return function pick(pool, historyKey, excludeSet = new Set(), cooldownLast = 2) {
    const keyOf = (item) => (typeof item === 'string' ? item : item.family || item.id);
    const notExcluded = pool.filter((item) => !excludeSet.has(keyOf(item)));
    const basePool = notExcluded.length ? notExcluded : pool;

    const recent = new Set(history.slice(-cooldownLast).map((e) => e?.[historyKey]).filter(Boolean));
    const cooled = basePool.filter((item) => !recent.has(keyOf(item)));
    const active = cooled.length ? cooled : basePool;

    const weights = active.map((item) => boltzmannWeight(decayedCount(history, historyKey, keyOf(item)), lambda));
    return weightedPick(active, weights, rng);
  };
}

function pickContinuousHue(history, { lambda = DEFAULT_LAMBDA, excludeHues = [], minBatchDist = 52, rng }) {
  const recentHues = history.slice(-5).map((e) => Number(e?.hue)).filter((h) => Number.isFinite(h));
  const buckets = Array.from({ length: HUE_BUCKET_COUNT }, (_, i) => i);

  const bucketWeights = buckets.map((b) => {
    const center = b * 30 + 15;
    if (excludeHues.some((eh) => circularHueDistance(center, eh) < minBatchDist - 12)) return 0;
    let score = decayedCount(history, 'hueBucket', b);
    for (const rh of recentHues) {
      const dist = circularHueDistance(center, rh);
      if (dist < 42) score += 2.2 * (1 - dist / 42);
    }
    return boltzmannWeight(score, lambda);
  });

  const bucket = weightedPick(buckets, bucketWeights, rng);
  const start = bucket * 30;
  let hue = Math.round(randRange(rng, start, start + 30)) % 360;
  for (let tries = 0; tries < 24; tries += 1) {
    const cand = Math.round(randRange(rng, start, start + 30)) % 360;
    if (excludeHues.every((eh) => circularHueDistance(cand, eh) >= minBatchDist - 4)) {
      hue = cand;
      break;
    }
  }
  return { hue, hueBucket: hueBucketOf(hue) };
}

// --- Mathematical sRGB-safe + WCAG/APCA-verified OKLCH Palette Synthesizer ---

function oklchStr(L, C, H, alpha = null) {
  const hNorm = Math.round(((H % 360) + 360) % 360);
  const base = `oklch(${fmt(L, 3)} ${fmt(Math.max(0, C), 3)} ${hNorm}`;
  return alpha === null ? `${base})` : `${base} / ${fmt(alpha, 2)})`;
}

function fitInGamut(L, targetC, H) {
  let c = Math.max(0, targetC);
  const step = c <= 0.025 ? 0.001 : 0.005;
  while (c > 0) {
    const candidate = oklchStr(L, c, H);
    if (!parseColor(candidate).outOfGamut) return { str: candidate, L, C: fmt(c, 3), H: Math.round(((H % 360) + 360) % 360) };
    c = Math.max(0, c - step);
  }
  return { str: oklchStr(L, 0, H), L, C: 0, H: Math.round(((H % 360) + 360) % 360) };
}

const passesText = (fg, bg, canvas = null) => {
  const r = evaluateContrast(fg, bg, canvas);
  return r.wcagRatio >= 4.6 && Math.abs(r.apcaLc) >= 61 && r.warnings.length === 0;
};

const passesUI = (fg, bg, canvas = null) => {
  const r = evaluateContrast(fg, bg, canvas);
  return r.wcagRatio >= 3.1 && Math.abs(r.apcaLc) >= 46 && r.warnings.length === 0;
};

function solveAlphaPct(inkStr, surfaces, startPct, checkFn) {
  for (let pct = startPct; pct <= 98; pct += 2) {
    const expr = `color-mix(in oklch, ${inkStr} ${pct}%, transparent)`;
    if (surfaces.every((surf) => checkFn(expr, surf))) return expr;
  }
  return `color-mix(in oklch, ${inkStr} 98%, transparent)`;
}

function solveLightAccent(hue, inkDarkStr, surfaces) {
  for (const L of [0.54, 0.50, 0.47, 0.44, 0.41, 0.38, 0.35, 0.32]) {
    for (const targetC of [0.155, 0.14, 0.125, 0.11, 0.095, 0.08, 0.065, 0.05]) {
      const cand = fitInGamut(L, targetC, hue);
      if (cand.C >= 0.04 && passesText(inkDarkStr, cand.str) && surfaces.every((s) => passesUI(cand.str, s))) {
        return cand.str;
      }
    }
  }
  return fitInGamut(0.36, 0.06, hue).str;
}

function solveLightAccentText(hue, accentFillStr, surfaces) {
  const accentSurface = `color-mix(in oklch, ${accentFillStr} 10%, transparent)`;
  for (const L of [0.47, 0.45, 0.43, 0.40, 0.37, 0.34, 0.31, 0.28]) {
    for (const targetC of [0.155, 0.14, 0.125, 0.11, 0.09, 0.075, 0.06]) {
      const cand = fitInGamut(L, targetC, hue);
      if (surfaces.every((s) => passesText(cand.str, s)) && surfaces.every((s) => passesText(cand.str, accentSurface, s))) {
        return cand.str;
      }
    }
  }
  return fitInGamut(0.32, 0.06, hue).str;
}

function solveDarkAccent(hue, inkLightStr, surfaces) {
  const isHighLum = hue >= 65 && hue <= 125;
  const ls = isHighLum ? [0.87, 0.84, 0.80, 0.77, 0.74] : [0.78, 0.76, 0.74, 0.71, 0.82];
  for (const L of ls) {
    for (const targetC of [0.15, 0.13, 0.115, 0.10, 0.085, 0.07]) {
      const cand = fitInGamut(L, targetC, hue);
      if (cand.C >= 0.05 && passesText(inkLightStr, cand.str) && surfaces.every((s) => passesUI(cand.str, s))) {
        return cand.str;
      }
    }
  }
  return fitInGamut(0.78, 0.08, hue).str;
}

function solveDarkAccentText(hue, accentFillStr, surfaces) {
  const accentSurface = `color-mix(in oklch, ${accentFillStr} 12%, transparent)`;
  for (const L of [0.78, 0.80, 0.82, 0.84, 0.87, 0.90]) {
    for (const targetC of [0.11, 0.095, 0.08, 0.065]) {
      const cand = fitInGamut(L, targetC, hue);
      if (surfaces.every((s) => passesText(cand.str, s)) && surfaces.every((s) => passesText(cand.str, accentSurface, s))) {
        return cand.str;
      }
    }
  }
  return fitInGamut(0.86, 0.05, hue).str;
}

function solveStatusTriple(mode, surfaces) {
  if (mode === 'light') {
    for (const [sL, wL, eL] of [[0.34, 0.40, 0.46], [0.32, 0.38, 0.44], [0.30, 0.36, 0.42], [0.27, 0.33, 0.39]]) {
      const sFill = oklchStr(0.60, 0.10, 170, 0.10);
      const wFill = oklchStr(0.75, 0.12, 75, 0.14);
      const eFill = oklchStr(0.55, 0.15, 24, 0.10);
      const sText = fitInGamut(sL, 0.075, 170).str;
      const wText = fitInGamut(wL, 0.085, 72).str;
      const eText = fitInGamut(eL, 0.165, 24).str;
      if (
        surfaces.every((s) => passesText(sText, sFill, s)) &&
        surfaces.every((s) => passesText(wText, wFill, s)) &&
        surfaces.every((s) => passesText(eText, eFill, s))
      ) {
        return { errorText: eText, errorFill: eFill, warningText: wText, warningFill: wFill, successText: sText, successFill: sFill };
      }
    }
  }
  for (const [eL, sL, wL] of [[0.81, 0.87, 0.93], [0.80, 0.86, 0.92], [0.82, 0.88, 0.94], [0.78, 0.85, 0.92]]) {
    const eFill = oklchStr(0.60, 0.15, 24, 0.16);
    const wFill = oklchStr(0.75, 0.12, 75, 0.15);
    const sFill = oklchStr(0.65, 0.10, 170, 0.15);
    const eText = fitInGamut(eL, 0.105, 22).str;
    const sText = fitInGamut(sL, 0.095, 170).str;
    const wText = fitInGamut(wL, 0.070, 86).str;
    if (
      surfaces.every((s) => passesText(eText, eFill, s)) &&
      surfaces.every((s) => passesText(sText, sFill, s)) &&
      surfaces.every((s) => passesText(wText, wFill, s))
    ) {
      return { errorText: eText, errorFill: eFill, warningText: wText, warningFill: wFill, successText: sText, successFill: sFill };
    }
  }
  throw new Error(`Failed to synthesize verified ${mode} status tokens.`);
}

export function synthesizeOklchPalette(hue, surfaceParams = { lightChroma: 0.006, darkChroma: 0.014, hueOffset: 0 }) {
  const surfHue = Math.round((((hue + surfaceParams.hueOffset) % 360) + 360) % 360);
  const lc = Math.min(0.010, Math.max(0.003, surfaceParams.lightChroma));
  const dc = Math.min(0.022, Math.max(0.008, surfaceParams.darkChroma));

  const inkLight = fitInGamut(0.18, 0.015, hue).str;
  const inkDark = fitInGamut(0.96, 0.006, hue).str;

  const lightSurfaces = {
    sunken: fitInGamut(0.935, lc, surfHue).str,
    base: fitInGamut(0.962, lc * 0.72, surfHue).str,
    raised: fitInGamut(0.985, lc * 0.45, surfHue).str,
    overlay: fitInGamut(0.996, lc * 0.25, surfHue).str,
  };
  const lArr = Object.values(lightSurfaces);

  const darkSurfaces = {
    sunken: fitInGamut(0.125, dc, surfHue).str,
    base: fitInGamut(0.175, dc * 1.1, surfHue).str,
    raised: fitInGamut(0.220, dc * 0.9, surfHue).str,
    overlay: fitInGamut(0.265, dc * 0.75, surfHue).str,
  };
  const dArr = Object.values(darkSurfaces);

  const lightAccentFill = solveLightAccent(hue, inkDark, lArr);
  const darkAccentFill = solveDarkAccent(hue, inkLight, dArr);

  return {
    hue: Math.round(((hue % 360) + 360) % 360),
    surfaceHue: surfHue,
    surfaceParams: { lightChroma: fmt(lc, 3), darkChroma: fmt(dc, 3), hueOffset: Math.round(surfaceParams.hueOffset) },
    primitives: { inkLight, inkDark },
    light: {
      surfaces: lightSurfaces,
      textStrong: `color-mix(in oklch, ${inkLight} 90%, transparent)`,
      textWeak: solveAlphaPct(inkLight, lArr, 66, passesText),
      strokeStrong: solveAlphaPct(inkLight, lArr, 52, passesUI),
      strokeWeak: `color-mix(in oklch, ${inkLight} 12%, transparent)`,
      fillSubtle: `color-mix(in oklch, ${inkLight} 4%, transparent)`,
      stateHover: `color-mix(in oklch, ${inkLight} 5%, transparent)`,
      statePress: `color-mix(in oklch, ${inkLight} 10%, transparent)`,
      accentFill: lightAccentFill,
      onAccent: inkDark,
      accentText: solveLightAccentText(hue, lightAccentFill, lArr),
      accentSurface: `color-mix(in oklch, ${lightAccentFill} 10%, transparent)`,
      status: solveStatusTriple('light', lArr),
    },
    dark: {
      surfaces: darkSurfaces,
      textStrong: `color-mix(in oklch, ${inkDark} 92%, transparent)`,
      textWeak: solveAlphaPct(inkDark, dArr, 74, passesText),
      strokeStrong: solveAlphaPct(inkDark, dArr, 66, passesUI),
      strokeWeak: `color-mix(in oklch, ${inkDark} 12%, transparent)`,
      fillSubtle: `color-mix(in oklch, ${inkDark} 6%, transparent)`,
      stateHover: `color-mix(in oklch, ${inkDark} 6%, transparent)`,
      statePress: `color-mix(in oklch, ${inkDark} 12%, transparent)`,
      accentFill: darkAccentFill,
      onAccent: inkLight,
      accentText: solveDarkAccentText(hue, darkAccentFill, dArr),
      accentSurface: `color-mix(in oklch, ${darkAccentFill} 12%, transparent)`,
      status: solveStatusTriple('dark', dArr),
    },
  };
}

function synthesizeLayoutParams(productType, pick, rng, excludeContent = new Set(), excludeNav = new Set()) {
  const navPlacement = pick(GRAMMAR_AXES.navPlacement[productType], 'navPlacement', excludeNav, 1);
  const heroGeometry = pick(GRAMMAR_AXES.heroGeometry[productType], 'heroGeometry', new Set(), 1);
  const contentStructure = pick(GRAMMAR_AXES.contentStructure[productType], 'contentStructure', excludeContent, 2);
  const dividerStyle = pick(GRAMMAR_AXES.dividerStyle, 'dividerStyle', new Set(), 1);
  const surfaceDepth = pick(GRAMMAR_AXES.surfaceDepth, 'surfaceDepth', new Set(), 1);
  const bandPolarity = pick(GRAMMAR_AXES.bandPolarity[productType], 'bandPolarity', new Set(), 1);

  const isSharp = rng() < (productType === 'brand-editorial' ? 0.34 : 0.18);
  const padPx = randEven(rng, productType === 'app-utility' ? 12 : 16, productType === 'brand-editorial' ? 24 : 20);
  const cardPx = isSharp ? 0 : randEven(rng, 8, productType === 'brand-editorial' ? 26 : 20);
  const controlPx = isSharp ? 0 : Math.max(4, cardPx - Math.round(padPx * 0.45));
  const innerPx = isSharp ? 0 : Math.max(4, cardPx - padPx);

  const splitChoices = ['5fr 7fr', '7fr 5fr', '4fr 8fr', '8fr 4fr', '1fr 1.61fr', '1.61fr 1fr'];
  const splitRatio = splitChoices[randInt(rng, 0, splitChoices.length - 1)];

  const containerMaxPx = contentStructure === 'single-stream-62ch'
    ? randEven(rng, 680, 760)
    : randEven(rng, 1080, 1420);

  const bodyPx = productType === 'app-utility'
    ? randInt(rng, 14, 15)
    : productType === 'community-hybrid'
      ? randInt(rng, 15, 16)
      : randInt(rng, 16, 18);

  const scaleRatio = fmt(
    productType === 'app-utility'
      ? randRange(rng, 1.125, 1.20)
      : productType === 'community-hybrid'
        ? randRange(rng, 1.18, 1.28)
        : randRange(rng, 1.28, 1.46),
    3,
  );

  return {
    id: `${navPlacement}__${contentStructure}`,
    navPlacement,
    heroGeometry,
    contentStructure,
    dividerStyle,
    surfaceDepth,
    bandPolarity,
    splitRatio,
    breathingTrackIndex: contentStructure === 'asymmetric-8-track-grid' ? randInt(rng, 1, 6) : null,
    sidebarPx: navPlacement.includes('sidebar') ? randEven(rng, 232, 272) : null,
    containerMaxPx,
    cardPadPx: padPx,
    gridGapPx: randEven(rng, productType === 'app-utility' ? 12 : 16, productType === 'brand-editorial' ? 36 : 24),
    sectionPadPx: randEven(rng, productType === 'brand-editorial' ? 56 : 24, productType === 'brand-editorial' ? 104 : 40),
    radius: {
      regime: isSharp ? 'sharp' : 'rounded',
      cardPx,
      controlPx,
      innerPx,
    },
    typeScale: {
      bodyPx,
      scaleRatio,
      displayTrackingEm: fmt(-randRange(rng, 0.01, 0.032), 3),
    },
    motion: {
      microMs: randInt(rng, 110, 210),
      panelMs: randInt(rng, 180, 280),
      drawerMs: randInt(rng, 360, 480),
      easeOut: `cubic-bezier(${fmt(randRange(rng, 0.16, 0.27), 2)}, 1, ${fmt(randRange(rng, 0.22, 0.38), 2)}, 1)`,
    },
  };
}

export function renderLayoutSkeletonCss(layout) {
  const navCss = layout.navPlacement.includes('sidebar')
    ? `.shell { display: grid; grid-template-columns: ${layout.sidebarPx || 248}px minmax(0, 1fr); min-height: 100dvh; }\n@media (max-width: 767px) { .shell { grid-template-columns: minmax(0, 1fr); } }`
    : `.shell { max-width: ${layout.containerMaxPx}px; margin-inline: auto; padding-inline: clamp(16px, 3vw, 32px); }`;

  const gridMap = {
    'borderless-tabular-rows': `.content-grid { display: grid; gap: 0; }\n.content-row { display: grid; grid-template-columns: minmax(0, 2fr) 1fr auto; gap: ${layout.gridGapPx}px; padding-block: ${Math.max(10, Math.round(layout.cardPadPx * 0.75))}px; border-bottom: 1px solid var(--stroke-weak); }`,
    'master-detail-split': `.content-grid { display: grid; grid-template-columns: minmax(260px, 320px) minmax(0, 1fr); gap: ${layout.gridGapPx}px; align-items: start; }\n@media (max-width: 767px) { .content-grid { grid-template-columns: minmax(0, 1fr); } }`,
    'auto-fit-tool-cards': `.content-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); gap: ${layout.gridGapPx}px; align-items: start; }`,
    'ruled-ledger-index': `.content-grid { display: grid; gap: 0; border-top: 1.5px solid var(--stroke-strong); }\n.content-row { display: grid; grid-template-columns: 56px minmax(0, 2fr) auto; gap: ${layout.gridGapPx}px; padding-block: 14px; border-bottom: 1px solid var(--stroke-weak); }`,
    'single-stream-62ch': `.content-grid { max-width: min(100%, 62ch); display: grid; gap: ${layout.gridGapPx}px; }`,
    'asymmetric-span-grid-start': `.content-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: ${layout.gridGapPx}px; align-items: start; }\n.content-grid > :first-child { grid-column: span 2; }\n@media (max-width: 767px) { .content-grid { grid-template-columns: minmax(0, 1fr); } .content-grid > :first-child { grid-column: auto; } }`,
    'snap-shelf-over-grid': `.shelf { display: flex; gap: ${layout.gridGapPx}px; overflow-x: auto; scroll-snap-type: x mandatory; }\n.content-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); gap: ${layout.gridGapPx}px; align-items: start; }`,
    'asymmetric-8-track-grid': `.content-grid { display: grid; grid-template-columns: 1fr 2fr 2fr 1fr 2fr; gap: ${layout.gridGapPx}px; align-items: start; }\n/* Keep track #${layout.breathingTrackIndex ?? 4} intentionally open as breathing corridor */\n@media (max-width: 767px) { .content-grid { grid-template-columns: minmax(0, 1fr); } }`,
    'alternating-color-bands': `.band-deep { background: var(--ink-light); color: var(--ink-dark); padding-block: ${layout.sectionPadPx}px; }\n.band-light { background: var(--bg-base); color: var(--text-strong); padding-block: ${layout.sectionPadPx}px; }`,
    'lead-7fr-spec-5fr': `.content-grid { display: grid; grid-template-columns: ${layout.splitRatio}; gap: ${layout.gridGapPx}px; align-items: start; }\n@media (max-width: 767px) { .content-grid { grid-template-columns: minmax(0, 1fr); } }`,
    'editorial-magazine-flow': `.content-grid { display: grid; grid-template-columns: ${layout.splitRatio}; gap: ${layout.gridGapPx}px; align-items: end; }\n@media (max-width: 767px) { .content-grid { grid-template-columns: minmax(0, 1fr); } }`,
  };
  const bodyCss = gridMap[layout.contentStructure] || gridMap['auto-fit-tool-cards'];
  return `/* Structural Skeleton: ${layout.navPlacement} + ${layout.contentStructure} */\n${navCss}\n${bodyCss}`;
}

export function renderTokensCss(dir) {
  const { palette, fontPairing, layout, fontsUrl } = dir;
  const { light, dark, primitives } = palette;
  const pRef = (expr, mode) => expr
    .replace(primitives.inkLight, 'var(--ink-light)')
    .replace(primitives.inkDark, 'var(--ink-dark)')
    .replace(mode === 'light' ? light.accentFill : dark.accentFill, 'var(--accent-fill)');

  const q = (f) => (f.includes(' ') ? `"${f}"` : f);
  const urlNote = fontsUrl ? `/* Google Fonts: ${fontsUrl} */\n` : '/* System fonts mode (offline) */\n';
  const sidebarVar = layout.sidebarPx ? `\n  --layout-sidebar-w: ${layout.sidebarPx}px;` : '';

  return `${urlNote}/* desu-ui direction-seed v${SEED_VERSION} | seed=${dir.seedId} | hue=${palette.hue} | source=${dir.fontSource} */
:root {
  color-scheme: light;

  --font-display: ${q(fontPairing.display.family)}, ${fontPairing.display.category};
  --font-body: ${q(fontPairing.body.family)}, ${fontPairing.body.category};
  --font-mono: ${q(fontPairing.mono.family)}, ${fontPairing.mono.category};
  --type-body-px: ${layout.typeScale.bodyPx}px;
  --type-scale-ratio: ${layout.typeScale.scaleRatio};
  --tracking-display: ${layout.typeScale.displayTrackingEm}em;

  --layout-container-max: ${layout.containerMaxPx}px;
  --layout-card-pad: ${layout.cardPadPx}px;
  --layout-grid-gap: ${layout.gridGapPx}px;
  --layout-section-pad: ${layout.sectionPadPx}px;
  --layout-split-ratio: ${layout.splitRatio};${sidebarVar}

  --radius-card: ${layout.radius.cardPx}px;
  --radius-control: ${layout.radius.controlPx}px;
  --radius-inner: ${layout.radius.innerPx}px;

  --ease-out: ${layout.motion.easeOut};
  --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
  --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
  --dur-micro: ${layout.motion.microMs}ms;
  --dur-panel: ${layout.motion.panelMs}ms;
  --dur-drawer: ${layout.motion.drawerMs}ms;

  --ink-light: ${primitives.inkLight};
  --ink-dark: ${primitives.inkDark};

  --bg-sunken: ${light.surfaces.sunken};
  --bg-base: ${light.surfaces.base};
  --bg-raised: ${light.surfaces.raised};
  --bg-overlay: ${light.surfaces.overlay};

  --text-strong: ${pRef(light.textStrong, 'light')};
  --text-weak: ${pRef(light.textWeak, 'light')};
  --stroke-strong: ${pRef(light.strokeStrong, 'light')};
  --stroke-weak: ${pRef(light.strokeWeak, 'light')};
  --fill-subtle: ${pRef(light.fillSubtle, 'light')};
  --state-hover: ${pRef(light.stateHover, 'light')};
  --state-press: ${pRef(light.statePress, 'light')};

  --accent-fill: ${light.accentFill};
  --on-accent: var(--ink-dark);
  --accent-text: ${light.accentText};
  --accent-surface: ${pRef(light.accentSurface, 'light')};

  --status-error-text: ${light.status.errorText};
  --status-error-fill: ${light.status.errorFill};
  --status-warning-text: ${light.status.warningText};
  --status-warning-fill: ${light.status.warningFill};
  --status-success-text: ${light.status.successText};
  --status-success-fill: ${light.status.successFill};
}

[data-theme="dark"] {
  color-scheme: dark;

  --bg-sunken: ${dark.surfaces.sunken};
  --bg-base: ${dark.surfaces.base};
  --bg-raised: ${dark.surfaces.raised};
  --bg-overlay: ${dark.surfaces.overlay};

  --text-strong: ${pRef(dark.textStrong, 'dark')};
  --text-weak: ${pRef(dark.textWeak, 'dark')};
  --stroke-strong: ${pRef(dark.strokeStrong, 'dark')};
  --stroke-weak: ${pRef(dark.strokeWeak, 'dark')};
  --fill-subtle: ${pRef(dark.fillSubtle, 'dark')};
  --state-hover: ${pRef(dark.stateHover, 'dark')};
  --state-press: ${pRef(dark.statePress, 'dark')};

  --accent-fill: ${dark.accentFill};
  --on-accent: var(--ink-light);
  --accent-text: ${dark.accentText};
  --accent-surface: ${pRef(dark.accentSurface, 'dark')};

  --status-error-text: ${dark.status.errorText};
  --status-error-fill: ${dark.status.errorFill};
  --status-warning-text: ${dark.status.warningText};
  --status-warning-fill: ${dark.status.warningFill};
  --status-success-text: ${dark.status.successText};
  --status-success-fill: ${dark.status.successFill};
}

${renderLayoutSkeletonCss(layout)}`;
}

export function generateDirections({
  fonts,
  fontSource = 'live-catalog',
  productType = 'community-hybrid',
  subset = 'cyrillic',
  candidates = 1,
  seed = null,
  project = null,
  history = [],
  lambda = DEFAULT_LAMBDA,
  allowSlop = false,
  allowHandwriting = false,
  extraBans = [],
} = {}) {
  if (!VALID_PRODUCT_TYPES.includes(productType)) {
    throw new Error(`Invalid productType "${productType}". Expected: ${VALID_PRODUCT_TYPES.join(', ')}`);
  }
  const count = Math.min(5, Math.max(1, Number(candidates) || 1));
  const rng = createRng(seed);
  const pick = makeMemoryPicker(history, lambda, rng);

  const bannedFamilies = new Set([
    ...(allowSlop ? [] : DEFAULT_SLOP_FAMILIES),
    ...extraBans.map((b) => b.trim().toLowerCase()).filter(Boolean),
  ]);

  const excludeDisplay = new Set();
  const excludeBody = new Set();
  const excludeContent = new Set();
  const excludeNav = new Set();
  const excludeHues = [];
  const results = [];

  for (let i = 0; i < count; i += 1) {
    const fontPairing = pickDynamicFontTriplet({
      fonts,
      productType,
      subset,
      bannedFamilies,
      allowHandwriting,
      excludeDisplay,
      excludeBody,
      pickFn: pick,
    });
    const layout = synthesizeLayoutParams(productType, pick, rng, excludeContent, excludeNav);
    const { hue, hueBucket } = pickContinuousHue(history, {
      lambda,
      excludeHues,
      minBatchDist: count > 1 ? 52 : 0,
      rng,
    });
    const surfaceParams = {
      lightChroma: fmt(randRange(rng, 0.003, 0.010), 3),
      darkChroma: fmt(randRange(rng, 0.008, 0.022), 3),
      hueOffset: Math.round(randRange(rng, -24, 24)),
    };
    const palette = synthesizeOklchPalette(hue, surfaceParams);
    const fontsUrl = buildGoogleFontsLink(fontPairing);
    const seedId = `h${hue}-${fontPairing.id}-${layout.radius.cardPx}px`;

    excludeDisplay.add(fontPairing.display.family);
    excludeBody.add(fontPairing.body.family);
    excludeContent.add(layout.contentStructure);
    excludeNav.add(layout.navPlacement);
    excludeHues.push(hue);

    results.push({
      version: SEED_VERSION,
      seedId,
      timestamp: new Date().toISOString(),
      project: project || null,
      productType,
      subset,
      fontSource,
      hue,
      hueBucket,
      fontPairing,
      fontsUrl,
      layout,
      palette,
      bannedFonts: [...bannedFamilies],
    });
  }

  return results;
}

export function formatMarkdown(directions) {
  const blocks = directions.map((d, idx) => {
    const title = directions.length > 1
      ? `## Candidate ${idx + 1}: \`${d.seedId}\``
      : `## Locked Direction Seed: \`${d.seedId}\``;
    const linkLine = d.fontsUrl
      ? `- **Google Fonts URL:** \`<link rel="stylesheet" href="${d.fontsUrl}">\``
      : '- **Fonts:** OS system stack (offline mode)';
    const breathLine = d.layout.breathingTrackIndex !== null
      ? ` (empty breathing track #${d.layout.breathingTrackIndex})`
      : '';
    return [
      title,
      `- **Source:** \`${d.fontSource}\` · **Product Type:** \`${d.productType}\` · **Hue:** \`${d.hue}deg\` (bucket ${d.hueBucket})`,
      `- **Fonts (${d.subset}):** Display \`${d.fontPairing.display.family}\` [${d.fontPairing.display.weights.join(',')}${d.fontPairing.display.styles?.includes('italic') ? ',italic' : ''}] · Body \`${d.fontPairing.body.family}\` [${d.fontPairing.body.weights.join(',')}] · Mono \`${d.fontPairing.mono.family}\``,
      linkLine,
      `- **Type Guard:** ${d.fontPairing.note}`,
      `- **Layout Grammar:** nav=\`${d.layout.navPlacement}\` · hero=\`${d.layout.heroGeometry}\` · content=\`${d.layout.contentStructure}\`${breathLine} · divider=\`${d.layout.dividerStyle}\` · depth=\`${d.layout.surfaceDepth}\` · polarity=\`${d.layout.bandPolarity}\``,
      `- **Dimensions:** max=\`${d.layout.containerMaxPx}px\` · split=\`${d.layout.splitRatio}\` · pad=\`${d.layout.cardPadPx}px\` · gap=\`${d.layout.gridGapPx}px\` · radius=\`${d.layout.radius.cardPx}/${d.layout.radius.controlPx}/${d.layout.radius.innerPx}px\``,
      `- **Motion:** \`${d.layout.motion.microMs}ms / ${d.layout.motion.panelMs}ms / ${d.layout.motion.drawerMs}ms\` · \`${d.layout.motion.easeOut}\``,
      '',
      '```css',
      renderTokensCss(d),
      '```',
    ].join('\n');
  });

  if (directions.length > 1) {
    blocks.unshift(
      '# External-Entropy Candidates (Zero-Hardcode Live Catalog + Repelled Axes)',
      'Inspect font legibility (live Google Fonts catalogs include occasional experimental faces), pick ONE coherent candidate, and lock it with `--write-lock ./direction-lock.json`.',
      '',
    );
  }
  return blocks.join('\n\n');
}

function toHistoryEntry(d) {
  return {
    timestamp: d.timestamp,
    project: d.project,
    productType: d.productType,
    seedId: d.seedId,
    hue: d.hue,
    hueBucket: d.hueBucket,
    displayFont: d.fontPairing.display.family,
    bodyFont: d.fontPairing.body.family,
    monoFont: d.fontPairing.mono.family,
    navPlacement: d.layout.navPlacement,
    heroGeometry: d.layout.heroGeometry,
    contentStructure: d.layout.contentStructure,
    dividerStyle: d.layout.dividerStyle,
    surfaceDepth: d.layout.surfaceDepth,
    bandPolarity: d.layout.bandPolarity,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let values;
  try {
    ({ values } = parseArgs({
      args: process.argv.slice(2),
      options: {
        'product-type': { type: 'string', default: 'community-hybrid' },
        subset: { type: 'string', default: 'cyrillic' },
        candidates: { type: 'string', default: '1' },
        seed: { type: 'string' },
        select: { type: 'string' },
        project: { type: 'string' },
        history: { type: 'string', default: DEFAULT_HISTORY_PATH },
        'no-history': { type: 'boolean', default: false },
        'dry-run': { type: 'boolean', default: false },
        'fonts-cache': { type: 'string', default: DEFAULT_FONT_CACHE_PATH },
        'refresh-fonts': { type: 'boolean', default: false },
        'refresh-only': { type: 'boolean', default: false },
        'allow-system-fonts': { type: 'boolean', default: false },
        'allow-slop': { type: 'boolean', default: false },
        'allow-handwriting': { type: 'boolean', default: false },
        'ban-fonts': { type: 'string', default: '' },
        lambda: { type: 'string', default: String(DEFAULT_LAMBDA) },
        format: { type: 'string', default: 'md' },
        'write-lock': { type: 'string' },
        help: { type: 'boolean', short: 'h', default: false },
      },
      strict: true,
      allowPositionals: false,
    }));
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(2);
  }

  if (values.help) {
    console.log(HELP_TEXT);
    process.exit(0);
  }

  const lambda = Number(values.lambda);
  const candidates = Number(values.candidates);
  if (!Number.isFinite(lambda) || lambda < 0) {
    console.error('Error: --lambda must be a non-negative number.');
    process.exit(2);
  }
  if (!Number.isInteger(candidates) || candidates < 1 || candidates > 5) {
    console.error('Error: --candidates must be an integer 1..5.');
    process.exit(2);
  }
  const selected = values.select === undefined ? null : Number(values.select);
  if (selected !== null && (!Number.isInteger(selected) || selected < 1 || selected > candidates)) {
    console.error(`Error: --select must be an integer 1..${candidates}.`);
    process.exit(2);
  }
  if (values['write-lock'] && candidates > 1 && selected === null) {
    console.error('Error: --write-lock with multiple candidates requires --select <n>. Reuse --seed to select from the same batch.');
    process.exit(2);
  }
  if (values['write-lock'] && candidates > 1 && !values.seed?.trim()) {
    console.error('Error: --write-lock with multiple candidates requires --seed so the selected batch can be reproduced.');
    process.exit(2);
  }
  if (!['md', 'json', 'css'].includes(values.format)) {
    console.error('Error: --format must be md, json, or css.');
    process.exit(2);
  }

  try {
    const catalog = await loadOrFetchFontCatalog({
      cachePath: values['fonts-cache'],
      refresh: values['refresh-fonts'] || values['refresh-only'],
      allowSystemFonts: values['allow-system-fonts'],
    });
    if (values['refresh-only']) {
      const cyrCount = catalog.fonts.filter((f) => f.subsets?.includes('cyrillic')).length;
      console.log(`Font cache updated: ${catalog.count} total (${cyrCount} cyrillic) from ${catalog.source} -> ${values['fonts-cache']}`);
      process.exit(0);
    }

    const history = values['no-history'] ? [] : loadHistory(values.history);
    const directions = generateDirections({
      fonts: catalog.fonts,
      fontSource: `${catalog.source}${catalog.fromCache ? ' (cached)' : ' (live)'}`,
      productType: values['product-type'],
      subset: values.subset,
      candidates,
      seed: values.seed ?? null,
      project: values.project ?? null,
      history,
      lambda,
      allowSlop: values['allow-slop'],
      allowHandwriting: values['allow-handwriting'],
      extraBans: values['ban-fonts'] ? values['ban-fonts'].split(',') : [],
    });
    const chosen = directions[(selected ?? 1) - 1];
    const outputDirections = selected === null ? directions : [chosen];

    if (values['write-lock']) {
      fs.writeFileSync(values['write-lock'], JSON.stringify(chosen, null, 2) + '\n', 'utf8');
    }
    if (!values['no-history'] && !values['dry-run'] && (candidates === 1 || selected !== null)) {
      saveHistory(values.history, [...history, toHistoryEntry(chosen)]);
    }

    if (values.format === 'json') {
      console.log(JSON.stringify(outputDirections.length === 1 ? outputDirections[0] : outputDirections, null, 2));
    } else if (values.format === 'css') {
      console.log(outputDirections.map(renderTokensCss).join('\n\n'));
    } else {
      console.log(formatMarkdown(outputDirections));
    }
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(2);
  }
}
