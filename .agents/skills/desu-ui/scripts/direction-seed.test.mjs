import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { evaluateContrast } from '../../desu-color/scripts/contrast.mjs';
import {
  buildGoogleFontsLink,
  normalizeFontsource,
  normalizeGoogleMetadata,
} from './font-catalog.mjs';
import {
  boltzmannWeight,
  circularHueDistance,
  decayedCount,
  generateDirections,
  loadHistory,
  renderTokensCss,
  saveHistory,
  synthesizeOklchPalette,
} from './direction-seed.mjs';
import { checkSeedCompliance } from './check-seed.mjs';

// Minimal synthetic catalog purely for offline unit tests (production pulls live Google Fonts API!)
const MOCK_FONTS = [
  { family: 'Alpha Display', category: 'display', subsets: ['cyrillic', 'latin'], weights: [400], styles: ['normal'], variable: false },
  { family: 'Beta Serif', category: 'serif', subsets: ['cyrillic', 'latin'], weights: [400, 600, 700], styles: ['normal', 'italic'], variable: true },
  { family: 'Gamma Serif', category: 'serif', subsets: ['cyrillic', 'latin'], weights: [400, 700], styles: ['normal'], variable: false },
  { family: 'Delta Display', category: 'display', subsets: ['cyrillic', 'latin'], weights: [500, 700, 800], styles: ['normal'], variable: true },
  { family: 'Epsilon Sans', category: 'sans-serif', subsets: ['cyrillic', 'latin'], weights: [400, 500, 600, 700], styles: ['normal', 'italic'], variable: true },
  { family: 'Zeta Sans', category: 'sans-serif', subsets: ['cyrillic', 'latin'], weights: [400, 600, 700], styles: ['normal'], variable: false },
  { family: 'Eta Sans', category: 'sans-serif', subsets: ['cyrillic', 'latin'], weights: [400, 500, 700], styles: ['normal', 'italic'], variable: false },
  { family: 'Theta Mono', category: 'monospace', subsets: ['cyrillic', 'latin'], weights: [400, 700], styles: ['normal'], variable: false },
  { family: 'Iota Mono', category: 'monospace', subsets: ['cyrillic', 'latin'], weights: [400, 600], styles: ['normal'], variable: false },
  { family: 'Latin Only Sans', category: 'sans-serif', subsets: ['latin'], weights: [400, 700], styles: ['normal'], variable: false },
  { family: 'Material Symbols Outlined', category: 'sans-serif', subsets: ['cyrillic', 'latin'], weights: [400, 700], styles: ['normal'], variable: false },
  { family: 'Inter', category: 'sans-serif', subsets: ['cyrillic', 'latin'], weights: [400, 500, 600, 700], styles: ['normal'], variable: true },
];

function extractL(oklchStr) {
  const m = oklchStr.match(/oklch\(\s*([0-9.]+)/);
  assert.ok(m, `Expected oklch() value, got ${oklchStr}`);
  return parseFloat(m[1]);
}

test('font-catalog: parses Fontsource & Google Metadata (XSSI prefix) and builds strict CSS2 URLs', () => {
  const fsNorm = normalizeFontsource([
    { family: 'Mock Sans', category: 'sans-serif', subsets: ['cyrillic', 'latin'], weights: [400, 700, 400], styles: ['normal', 'italic'], variable: true, type: 'google' },
    { family: 'Ignored', category: 'sans-serif', subsets: ['latin'], weights: [400], type: 'other' },
  ]);
  assert.equal(fsNorm.length, 1);
  assert.deepEqual(fsNorm[0].weights, [400, 700]);

  const gRaw = ")]}'\n" + JSON.stringify({
    familyMetadataList: [
      { family: 'Mock Serif', category: 'Serif', subsets: ['cyrillic', 'latin'], fonts: { '400': {}, '400i': {}, '700': {}, '700i': {} }, axes: [{ tag: 'wght' }] },
    ],
  });
  const gNorm = normalizeGoogleMetadata(gRaw);
  assert.equal(gNorm.length, 1);
  assert.equal(gNorm[0].category, 'serif');
  assert.equal(gNorm[0].variable, true);
  assert.deepEqual(gNorm[0].styles.sort(), ['italic', 'normal']);

  const url = buildGoogleFontsLink({
    display: MOCK_FONTS[0],
    body: MOCK_FONTS[1],
    mono: MOCK_FONTS[7],
  });
  assert.ok(url.includes('family=Alpha+Display&'));
  assert.ok(url.includes('family=Beta+Serif:ital,wght@0,400;0,600;0,700;1,400;1,600;1,700&'));
  assert.ok(url.includes('family=Theta+Mono:wght@400;700&'));
});

test('synthesizeOklchPalette: ALL 12 hue sectors pass WCAG 2.2 AA, 1.4.11, APCA, sRGB gamut & steps', () => {
  for (const hue of [15, 45, 75, 105, 135, 165, 195, 225, 255, 285, 315, 345]) {
    const pal = synthesizeOklchPalette(hue, { lightChroma: 0.006, darkChroma: 0.015, hueOffset: (hue % 17) - 8 });
    for (const mode of ['light', 'dark']) {
      const m = pal[mode];
      const surfs = Object.values(m.surfaces);
      if (mode === 'light') {
        assert.ok(extractL(m.surfaces.overlay) - extractL(m.surfaces.raised) >= 0.01 - 1e-9);
      } else {
        assert.ok(extractL(m.surfaces.base) - extractL(m.surfaces.sunken) >= 0.04 - 1e-9);
      }
      const sLs = [extractL(m.status.errorText), extractL(m.status.warningText), extractL(m.status.successText)].sort((a, b) => a - b);
      assert.ok(sLs[1] - sLs[0] >= 0.06 - 1e-9 && sLs[2] - sLs[1] >= 0.06 - 1e-9);
      for (const surf of surfs) {
        for (const [fg, bg, canvas] of [
          [m.textStrong, surf],
          [m.textWeak, surf],
          [m.accentText, surf],
          [m.accentText, m.accentSurface, surf],
          [m.status.errorText, m.status.errorFill, surf],
          [m.status.warningText, m.status.warningFill, surf],
          [m.status.successText, m.status.successFill, surf],
        ]) {
          const r = evaluateContrast(fg, bg, canvas);
          assert.ok(r.wcagAA.normalText, `hue ${hue} ${mode} WCAG ${r.wcagRatio}`);
          assert.ok(r.apcaTargets.uiLabel60, `hue ${hue} ${mode} APCA ${r.apcaLc}`);
          assert.deepEqual(r.warnings, []);
        }
        for (const fg of [m.strokeStrong, m.accentFill]) {
          const r = evaluateContrast(fg, surf);
          assert.ok(r.wcagAA.largeOrUI && r.apcaTargets.displayOrControl45);
          assert.deepEqual(r.warnings, []);
        }
      }
      const onAcc = evaluateContrast(m.onAccent, m.accentFill);
      assert.ok(onAcc.wcagAA.normalText && onAcc.apcaTargets.uiLabel60);
      assert.deepEqual(onAcc.warnings, []);
    }
  }
});

test('Boltzmann memory + dynamic sampling excludes noise/slop/wrong-subset and repels candidates', () => {
  const now = Date.now();
  const score = decayedCount(
    [
      { timestamp: new Date(now).toISOString(), displayFont: 'Alpha Display' },
      { timestamp: new Date(now - 90 * 86400 * 1000).toISOString(), displayFont: 'Alpha Display' },
    ],
    'displayFont',
    'Alpha Display',
    now,
    45,
  );
  assert.ok(score > 1.2 && score < 1.3);
  assert.ok(boltzmannWeight(score, 1.6) < boltzmannWeight(0, 1.6));

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'desu-v12-'));
  try {
    const histPath = path.join(tmpDir, 'history.json');
    const hist = [];
    for (let i = 0; i < 6; i += 1) {
      const [d] = generateDirections({ fonts: MOCK_FONTS, productType: 'community-hybrid', seed: `s-${i}`, history: hist });
      assert.notEqual(d.fontPairing.body.family, 'Latin Only Sans');
      assert.notEqual(d.fontPairing.display.family, 'Material Symbols Outlined');
      assert.notEqual(d.fontPairing.body.family, 'Inter');
      if (i > 0) assert.notEqual(d.fontPairing.display.family, hist[hist.length - 1].displayFont);
      hist.push({
        timestamp: d.timestamp,
        displayFont: d.fontPairing.display.family,
        bodyFont: d.fontPairing.body.family,
        monoFont: d.fontPairing.mono.family,
        hue: d.hue,
        hueBucket: d.hueBucket,
        contentStructure: d.layout.contentStructure,
        navPlacement: d.layout.navPlacement,
      });
    }
    saveHistory(histPath, hist);
    assert.equal(loadHistory(histPath).length, 6);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const cands = generateDirections({ fonts: MOCK_FONTS, productType: 'brand-editorial', candidates: 3, seed: 'repel-3' });
  assert.equal(cands.length, 3);
  for (let i = 0; i < 3; i += 1) {
    for (let j = i + 1; j < 3; j += 1) {
      assert.notEqual(cands[i].fontPairing.display.family, cands[j].fontPairing.display.family);
      assert.ok(circularHueDistance(cands[i].hue, cands[j].hue) >= 48);
    }
  }
});

test('check-seed: reads dynamic font metadata from lock, catches Slop A/B, hue drift, faux bold/italic, history repeat', () => {
  const [lock] = generateDirections({ fonts: MOCK_FONTS, productType: 'brand-editorial', seed: 'lock-1' });
  const forcedLock = {
    ...lock,
    hue: 145,
    palette: synthesizeOklchPalette(145),
    fontPairing: {
      ...lock.fontPairing,
      display: MOCK_FONTS[0], // weights: [400], styles: ['normal']
      body: MOCK_FONTS[4],    // Epsilon Sans
    },
  };

  const bad = `
    <style>
      body { font-family: 'Inter', sans-serif; background: #f4f1ea; }
      h1 { font-family: 'Playfair Display', serif; font-weight: 700; }
      :root { --accent-fill: #4f46e5; }
    </style>
    <div class="bg-indigo-500"><span>01</span><span>02</span><span>03</span></div>
  `;
  const badRules = new Set(checkSeedCompliance([{ file: 'bad.html', text: bad }], forcedLock).map((f) => f.rule));
  assert.ok(badRules.has('convergence/missing-locked-font'));
  assert.ok(badRules.has('convergence/slop-font'));
  assert.ok(badRules.has('convergence/slop-hex'));
  assert.ok(badRules.has('convergence/hue-drift'));
  assert.ok(badRules.has('convergence/cliche-markers'));

  const faux = `
    <style>
      ${renderTokensCss(forcedLock)}
      body { font-family: var(--font-body); }
      h1 { font-family: var(--font-display); font-weight: 700; font-style: italic; }
    </style>
  `;
  assert.equal(
    checkSeedCompliance([{ file: 'faux.html', text: faux }], forcedLock).filter((f) => f.rule === 'convergence/faux-font-style').length,
    2,
  );

  const histHits = checkSeedCompliance(
    [{ file: 'rep.css', text: `body { font-family: 'Alpha Display', sans-serif; }` }],
    null,
    { history: [{ displayFont: 'Alpha Display' }] },
  );
  assert.ok(histHits.some((f) => f.rule === 'convergence/history-repeat'));

  const good = `
    <link rel="stylesheet" href="${buildGoogleFontsLink(forcedLock.fontPairing)}">
    <style>
      ${renderTokensCss(forcedLock)}
      body { font-family: var(--font-body); }
      h1 { font-family: var(--font-display); font-weight: 400; }
    </style>
  `;
  assert.deepEqual(checkSeedCompliance([{ file: 'good.html', text: good }], forcedLock), []);
});

test('v1.1.2: OKLCH slop clusters catch near-miss Slop B, non-variable faux weights, hsl hue-drift, and emit real CSS skeleton', () => {
  const [lock] = generateDirections({ fonts: MOCK_FONTS, productType: 'brand-editorial', seed: 'v121-check' });
  const forcedLock = {
    ...lock,
    hue: 165,
    palette: synthesizeOklchPalette(165),
    fontPairing: {
      ...lock.fontPairing,
      display: { family: 'Gamma Serif', category: 'serif', subsets: ['cyrillic', 'latin'], weights: [400, 700], styles: ['normal'], variable: false },
      body: MOCK_FONTS[4],
    },
  };

  // Near-miss Slop B (#f2ece1 warm cream, #b94922 rust — neither in old 11-hex list!) + non-var weight 500 + hsl drift
  const nearMiss = `
    <style>
      body { font-family: 'Epsilon Sans', sans-serif; background: #f2ece1; }
      h1 { font-family: 'Gamma Serif', serif; font-weight: 500; }
      .cta { background: #b94922; }
      :root { --accent-fill: hsl(275 80% 55%); }
    </style>
  `;
  const hits = checkSeedCompliance([{ file: 'near.html', text: nearMiss }], forcedLock);
  const rules = new Set(hits.map((f) => f.rule));
  assert.ok(rules.has('convergence/slop-hex'), `Expected OKLCH cluster slop-hex, got: ${JSON.stringify(hits)}`);
  assert.ok(hits.filter((f) => f.rule === 'convergence/slop-hex').length >= 2, 'Expected both warm-cream AND terracotta hits');
  assert.ok(rules.has('convergence/faux-font-style'), 'Expected non-variable missing weight 500 to fail');
  assert.ok(rules.has('convergence/hue-drift'), 'Expected hsl(275 ...) accent drift to fail');

  // Ensure emitted CSS contains concrete layout skeleton rules
  const css = renderTokensCss(forcedLock);
  assert.ok(css.includes('.shell {') && css.includes('grid-template-columns'), 'Expected concrete CSS Grid skeleton in output');
});
