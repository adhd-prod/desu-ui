/**
 * Dynamic Google Fonts / Fontsource live catalog loader & structural pairing synthesizer.
 * ZERO hardcoded production font lists: pulls the full live catalog (2,100+ Google Fonts)
 * from api.fontsource.org/v1/fonts?type=google (fallback: fonts.google.com/metadata/fonts),
 * caches locally, and synthesizes cross-category pairings with independent Boltzmann decay.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const DEFAULT_FONT_CACHE_PATH = path.join(os.homedir(), '.desu-ui', 'fonts-cache.json');
export const DEFAULT_CACHE_TTL_MS = 7 * 86400 * 1000;
export const FONTSOURCE_API_URL = 'https://api.fontsource.org/v1/fonts?type=google';
export const GOOGLE_METADATA_URL = 'https://fonts.google.com/metadata/fonts';

// Functional noise filter (icon/emoji/barcode/placeholder families, not stylistic tastes).
const NOISE_FAMILY_RE = /\b(?:icons?|symbols?|emoji|barcode|linefont|wavefont|flow|redact(?:ed)?|yarndings|color|matrix|braille|music|adobe)\b|noto\s+sans\s+(?:jp|kr|sc|tc|hk|arabic|hebrew|devanagari|thai|khmer|myanmar|bengali|tamil|telugu|kannada|malayalam|gujarati|gurmukhi|sinhala|ethiopic|cherokee|tibetan|armenian|georgian)/i;

// Editable default overexposure blocklist (pass --allow-slop or --ban-fonts to override).
export const DEFAULT_SLOP_FAMILIES = Object.freeze([
  'inter',
  'roboto',
  'rubik',
  'comfortaa',
  'golos text',
  'open sans',
  'impact',
  'montserrat',
  'poppins',
  'space grotesk',
  'playfair display',
  'jetbrains mono',
]);

export const SYSTEM_FALLBACK_FONTS = Object.freeze([
  { family: 'system-ui', category: 'sans-serif', weights: [400, 500, 600, 700], styles: ['normal', 'italic'], subsets: ['cyrillic', 'latin'], variable: false, isSystem: true },
  { family: 'Georgia', category: 'serif', weights: [400, 700], styles: ['normal', 'italic'], subsets: ['cyrillic', 'latin'], variable: false, isSystem: true },
  { family: 'ui-serif', category: 'serif', weights: [400, 700], styles: ['normal', 'italic'], subsets: ['cyrillic', 'latin'], variable: false, isSystem: true },
  { family: 'ui-sans-serif', category: 'sans-serif', weights: [400, 500, 600, 700], styles: ['normal', 'italic'], subsets: ['cyrillic', 'latin'], variable: false, isSystem: true },
  { family: 'ui-monospace', category: 'monospace', weights: [400, 700], styles: ['normal'], subsets: ['cyrillic', 'latin'], variable: false, isSystem: true },
  { family: 'SFMono-Regular', category: 'monospace', weights: [400, 700], styles: ['normal'], subsets: ['cyrillic', 'latin'], variable: false, isSystem: true },
]);

function normalizeCategory(raw) {
  const s = String(raw || '').toLowerCase().trim();
  if (s === 'sans serif' || s === 'sans-serif') return 'sans-serif';
  if (s === 'serif') return 'serif';
  if (s === 'display') return 'display';
  if (s === 'monospace' || s === 'mono') return 'monospace';
  if (s === 'handwriting') return 'handwriting';
  return 'sans-serif';
}

function normalizeWeights(list) {
  const set = new Set();
  for (const w of list || []) {
    const n = parseInt(String(w), 10);
    if (Number.isFinite(n) && n >= 100 && n <= 900) {
      set.add(Math.round(n / 100) * 100);
    }
  }
  return [...set].sort((a, b) => a - b);
}

/**
 * Normalize response array from https://api.fontsource.org/v1/fonts?type=google
 */
export function normalizeFontsource(items) {
  if (!Array.isArray(items)) throw new Error('Fontsource payload must be a JSON array.');
  const out = [];
  for (const x of items) {
    if (!x || typeof x.family !== 'string' || !x.family.trim()) continue;
    if (x.type && x.type !== 'google') continue;
    const weights = normalizeWeights(x.weights);
    if (!weights.length) continue;
    const styles = Array.isArray(x.styles) && x.styles.length
      ? [...new Set(x.styles.map((s) => String(s).toLowerCase()).filter((s) => s === 'normal' || s === 'italic'))]
      : ['normal'];
    out.push({
      family: x.family.trim(),
      category: normalizeCategory(x.category),
      subsets: Array.isArray(x.subsets) ? x.subsets.map((s) => String(s).toLowerCase()) : [],
      weights,
      styles: styles.length ? styles : ['normal'],
      variable: Boolean(x.variable),
    });
  }
  return out;
}

/**
 * Normalize raw text from https://fonts.google.com/metadata/fonts (strips XSSI prefix `)]}'`).
 */
export function normalizeGoogleMetadata(rawText) {
  const cleaned = String(rawText || '').replace(/^\)\]\}'\s*/, '');
  const parsed = JSON.parse(cleaned);
  const list = parsed?.familyMetadataList;
  if (!Array.isArray(list)) throw new Error('Google Fonts metadata missing familyMetadataList.');
  const out = [];
  for (const x of list) {
    if (!x || typeof x.family !== 'string' || !x.family.trim()) continue;
    const fontKeys = Object.keys(x.fonts || {});
    const weightNums = [];
    const styleSet = new Set();
    for (const k of fontKeys) {
      const m = k.match(/^(\d+)(i?)$/);
      if (!m) continue;
      weightNums.push(Number(m[1]));
      styleSet.add(m[2] === 'i' ? 'italic' : 'normal');
    }
    const weights = normalizeWeights(weightNums);
    if (!weights.length) continue;
    out.push({
      family: x.family.trim(),
      category: normalizeCategory(x.category),
      subsets: Array.isArray(x.subsets) ? x.subsets.map((s) => String(s).toLowerCase()) : [],
      weights,
      styles: styleSet.size ? [...styleSet] : ['normal'],
      variable: Array.isArray(x.axes) && x.axes.length > 0,
    });
  }
  return out;
}

export async function fetchLiveFontCatalog({ timeoutMs = 15000, fetchImpl = globalThis.fetch } = {}) {
  if (typeof fetchImpl !== 'function') throw new Error('Global fetch unavailable (Node >= 18.20 required).');
  const errors = [];

  try {
    const res = await fetchImpl(FONTSOURCE_API_URL, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const fonts = normalizeFontsource(data);
    if (fonts.length > 50) {
      return { version: 1, fetchedAt: new Date().toISOString(), source: FONTSOURCE_API_URL, count: fonts.length, fonts };
    }
    throw new Error(`Unexpectedly small catalog (${fonts.length})`);
  } catch (err) {
    errors.push(`fontsource: ${err.message}`);
  }

  try {
    const res = await fetchImpl(GOOGLE_METADATA_URL, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const fonts = normalizeGoogleMetadata(text);
    if (fonts.length > 50) {
      return { version: 1, fetchedAt: new Date().toISOString(), source: GOOGLE_METADATA_URL, count: fonts.length, fonts };
    }
    throw new Error(`Unexpectedly small catalog (${fonts.length})`);
  } catch (err) {
    errors.push(`google-metadata: ${err.message}`);
  }

  throw new Error(`Failed to fetch live Google Fonts catalog (${errors.join(' | ')}).`);
}

export function readFontCache(cachePath) {
  if (!cachePath || !fs.existsSync(cachePath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    if (parsed && Array.isArray(parsed.fonts) && parsed.fonts.length > 0) return parsed;
    return null;
  } catch {
    return null;
  }
}

export function writeFontCache(cachePath, catalog) {
  fs.mkdirSync(path.dirname(cachePath), { recursive: true });
  const tmp = `${cachePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(catalog) + '\n', 'utf8');
  fs.renameSync(tmp, cachePath);
}

export async function loadOrFetchFontCatalog({
  cachePath = DEFAULT_FONT_CACHE_PATH,
  refresh = false,
  ttlMs = DEFAULT_CACHE_TTL_MS,
  allowSystemFonts = false,
  fetchImpl = globalThis.fetch,
} = {}) {
  const cached = readFontCache(cachePath);
  const ageMs = cached?.fetchedAt ? Math.max(0, Date.now() - Date.parse(cached.fetchedAt)) : Infinity;

  if (!refresh && cached && ageMs < ttlMs) {
    return { ...cached, fromCache: true };
  }

  try {
    const fresh = await fetchLiveFontCatalog({ fetchImpl });
    writeFontCache(cachePath, fresh);
    return { ...fresh, fromCache: false };
  } catch (err) {
    if (cached) {
      console.error(`[desu-ui] Warning: live font refresh failed (${err.message}); using stale cache at ${cachePath}.`);
      return { ...cached, fromCache: true, stale: true };
    }
    if (allowSystemFonts) {
      return {
        version: 1,
        fetchedAt: new Date().toISOString(),
        source: 'system-fallback',
        count: SYSTEM_FALLBACK_FONTS.length,
        fonts: [...SYSTEM_FALLBACK_FONTS],
        fromCache: false,
      };
    }
    throw new Error(
      `No font cache found at ${cachePath} and live fetch failed: ${err.message}\n` +
      `Run online: npm run seed:fonts   OR pass --fonts-cache <json>   OR pass --allow-system-fonts`,
    );
  }
}

export function filterFontsBySubset(fonts, subset = 'cyrillic') {
  const s = String(subset || 'cyrillic').toLowerCase();
  if (s === 'any' || s === 'all') return [...fonts];
  return fonts.filter((f) => Array.isArray(f.subsets) && f.subsets.includes(s));
}

export function isNoiseFont(family) {
  return NOISE_FAMILY_RE.test(String(family || ''));
}

export function buildGoogleFontsLink(triplet) {
  const list = [triplet.display, triplet.body, triplet.mono].filter((f) => f && !f.isSystem);
  if (!list.length) return null;
  const seen = new Set();
  const families = [];
  for (const font of list) {
    const key = font.family.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const enc = font.family.trim().replace(/ /g, '+');
    const ws = normalizeWeights(font.weights);
    if (!ws.length) continue;
    const hasNormal = !font.styles || font.styles.includes('normal');
    const hasItalic = Array.isArray(font.styles) && font.styles.includes('italic');

    if (hasNormal && !hasItalic && ws.length === 1 && ws[0] === 400) {
      families.push(`family=${enc}`);
    } else if (hasItalic && hasNormal) {
      const tuples = [...ws.map((w) => `0,${w}`), ...ws.map((w) => `1,${w}`)].join(';');
      families.push(`family=${enc}:ital,wght@${tuples}`);
    } else if (hasItalic && !hasNormal) {
      const tuples = ws.map((w) => `1,${w}`).join(';');
      families.push(`family=${enc}:ital,wght@${tuples}`);
    } else {
      families.push(`family=${enc}:wght@${ws.join(';')}`);
    }
  }
  if (!families.length) return null;
  return `https://fonts.googleapis.com/css2?${families.join('&')}&display=swap`;
}

/**
 * Sample a structurally valid font triplet (display + body + mono) from ANY catalog
 * using independent Boltzmann reweighting per role (no hardcoded pairing list!).
 */
export function pickDynamicFontTriplet({
  fonts,
  productType = 'community-hybrid',
  subset = 'cyrillic',
  bannedFamilies = new Set(DEFAULT_SLOP_FAMILIES),
  allowHandwriting = false,
  excludeDisplay = new Set(),
  excludeBody = new Set(),
  pickFn,
}) {
  const inSubset = filterFontsBySubset(fonts, subset).filter(
    (f) => !isNoiseFont(f.family) && !bannedFamilies.has(f.family.toLowerCase()),
  );
  if (!inSubset.length) {
    throw new Error(`No fonts available for subset="${subset}" after filtering.`);
  }

  const usableNormal = (f) => !f.styles || f.styles.includes('normal');

  // Body: readable sans/serif with regular 400 + bold >= 600
  let bodyPool = inSubset.filter((f) => {
    const catOk = productType === 'app-utility'
      ? f.category === 'sans-serif'
      : f.category === 'sans-serif' || f.category === 'serif';
    return catOk && usableNormal(f) && f.weights.includes(400) && f.weights.some((w) => w >= 600);
  });
  if (!bodyPool.length) {
    bodyPool = inSubset.filter((f) => (f.category === 'sans-serif' || f.category === 'serif') && usableNormal(f));
  }
  if (!bodyPool.length) bodyPool = inSubset;
  const body = pickFn(bodyPool, 'bodyFont', excludeBody, 3);

  // Display: encourage cross-classification contrast on brand/community, crisp distinction on app
  let displayPool = inSubset.filter((f) => {
    if (!usableNormal(f)) return false;
    if (!allowHandwriting && f.category === 'handwriting') return false;
    if (f.family.toLowerCase() === body.family.toLowerCase()) return false;
    if (productType === 'brand-editorial') {
      return f.category !== body.category && ['serif', 'display', 'sans-serif'].includes(f.category);
    }
    if (productType === 'community-hybrid') {
      return ['display', 'serif', 'sans-serif'].includes(f.category);
    }
    return ['sans-serif', 'serif', 'monospace'].includes(f.category);
  });
  if (!displayPool.length) {
    displayPool = inSubset.filter((f) => usableNormal(f) && f.family.toLowerCase() !== body.family.toLowerCase());
  }
  if (!displayPool.length) displayPool = [body];
  const display = pickFn(displayPool, 'displayFont', excludeDisplay, 4);

  // Mono: real monospace with 400
  let monoPool = inSubset.filter((f) => f.category === 'monospace' && usableNormal(f) && f.weights.includes(400));
  if (!monoPool.length) monoPool = inSubset.filter((f) => f.category === 'monospace');
  const mono = monoPool.length
    ? pickFn(monoPool, 'monoFont', new Set(), 2)
    : { family: 'ui-monospace', category: 'monospace', weights: [400, 700], styles: ['normal'], subsets: [subset], variable: false, isSystem: true };

  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return {
    id: `${slug(display.family)}--${slug(body.family)}`,
    display,
    body,
    mono,
    note: display.weights.length === 1 || !display.styles?.includes('italic')
      ? `${display.family} has weights=[${display.weights.join(', ')}], styles=[${(display.styles || ['normal']).join(', ')}] — avoid faux bold/italic.`
      : `Live-sampled cross-role pairing (${display.category} / ${body.category} / ${mono.category}).`,
  };
}
