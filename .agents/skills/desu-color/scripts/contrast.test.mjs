import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { evaluateContrast, parseColor } from './contrast.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));

function parseCssVars(css, blockSelector) {
  const escaped = blockSelector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`));
  assert.ok(match, `Selector ${blockSelector} not found`);
  const vars = {};
  for (const line of match[1].split('\n')) {
    const m = line.match(/^\s*(--[\w-]+)\s*:\s*(.+?)\s*;/);
    if (m) vars[m[1]] = m[2];
  }
  return vars;
}

function resolveVars(val, map, depth = 0) {
  assert.ok(depth < 10, `Circular var() in ${val}`);
  return val.replace(/var\((--[\w-]+)\)/g, (_, name) => {
    assert.ok(name in map, `Missing CSS var ${name}`);
    return resolveVars(map[name], map, depth + 1);
  });
}

test('contrast.mjs: handles oklab, oklch none, named colors, 2-color color-mix, 3rd canvas arg, and negative inputs', () => {
  const noneRes = evaluateContrast('oklch(0.18 0 none)', 'oklch(0.97 0 none)');
  assert.ok(Number.isFinite(noneRes.wcagRatio) && noneRes.wcagRatio > 15);
  assert.equal(noneRes.warnings.length, 0);

  const oklabRes = evaluateContrast('oklab(0.18 0 0)', 'oklab(0.97 0 0)');
  assert.equal(oklabRes.wcagRatio, noneRes.wcagRatio);

  const namedRes = evaluateContrast('black', 'white');
  assert.equal(namedRes.wcagRatio, 21);

  const mixTwo = parseColor('color-mix(in oklch, oklch(0.2 0.02 255) 50%, oklch(0.8 0.02 255))');
  assert.ok(mixTwo.r > 0.3 && mixTwo.r < 0.7 && mixTwo.a === 1);

  // Dark glass compositing over dark canvas (no false white-composite warning)
  const glassDark = evaluateContrast(
    'oklch(0.96 0.006 245)',
    'oklch(0.22 0.015 255 / 0.80)',
    'oklch(0.14 0.02 255)'
  );
  assert.ok(glassDark.wcagAA.normalText);
  assert.ok(glassDark.apcaTargets.body75);
  assert.equal(glassDark.warnings.length, 0);

  // Omitting canvas on translucent bg emits warning
  const glassNoCanvas = evaluateContrast('oklch(0.96 0.006 245)', 'oklch(0.22 0.015 255 / 0.80)');
  assert.ok(glassNoCanvas.warnings.some((w) => w.includes('canvas')));

  // Negative parser cases throw clear errors
  assert.throws(() => parseColor('var(--text-strong)'), /Unresolved CSS var\(\)/);
  assert.throws(() => parseColor('light-dark(#111, #eee)'), /Dynamic light-dark\(\)/);
  assert.throws(() => parseColor('oklch(from #3366ff l c h)'), /Relative Color syntax/);
  assert.throws(() => parseColor('#zzzzzz'), /Invalid hex color/);
});

test('oklch-tokens-template.css: Light & Dark tokens pass WCAG 2.2 AA, 1.4.11 button boundaries, APCA, and sRGB gamut', () => {
  const cssPath = join(__dirname, '../references/oklch-tokens-template.css');
  const css = readFileSync(cssPath, 'utf8');
  assert.ok(!css.includes('oklch(1.0 0 0)') && !css.includes('#000000') && !css.includes('#ffffff'));

  const light = parseCssVars(css, ':root');
  const dark = { ...light, ...parseCssVars(css, '[data-theme="dark"]') };
  const resolve = (vars, name) => resolveVars(vars[name], vars);

  const lightTextPairs = [
    ['--text-strong', '--bg-base'],
    ['--text-weak', '--bg-base'],
    ['--on-accent', '--accent-fill'],
    ['--accent-text', '--bg-base'],
    ['--accent-text', '--bg-raised'],
    ['--accent-text', '--accent-surface', '--bg-base'],
    ['--status-error-text', '--status-error-fill', '--bg-base'],
    ['--status-warning-text', '--status-warning-fill', '--bg-base'],
    ['--status-success-text', '--status-success-fill', '--bg-base']
  ];

  for (const [fg, bg, canvas] of lightTextPairs) {
    const r = evaluateContrast(resolve(light, fg), resolve(light, bg), canvas ? resolve(light, canvas) : undefined);
    assert.ok(r.wcagAA.normalText, `Light ${fg} on ${bg} failed WCAG AA: ${r.wcagRatio}`);
    assert.ok(r.apcaTargets.uiLabel60, `Light ${fg} on ${bg} failed APCA uiLabel60: ${r.apcaLc}`);
    assert.deepEqual(r.warnings, [], `Light ${fg} on ${bg} warnings: ${r.warnings}`);
  }

  for (const [fg, bg] of [
    ['--stroke-strong', '--bg-base'],
    ['--accent-fill', '--bg-base']
  ]) {
    const r = evaluateContrast(resolve(light, fg), resolve(light, bg));
    assert.ok(r.wcagAA.largeOrUI, `Light ${fg} vs ${bg} failed WCAG 1.4.11 (3:1): ${r.wcagRatio}`);
    assert.ok(r.apcaTargets.displayOrControl45, `Light ${fg} vs ${bg} failed APCA 45: ${r.apcaLc}`);
    assert.deepEqual(r.warnings, [], `Light ${fg} vs ${bg} warnings: ${r.warnings}`);
  }

  const darkTextPairs = [
    ['--text-strong', '--bg-overlay'],
    ['--text-weak', '--bg-overlay'],
    ['--on-accent', '--accent-fill'],
    ['--accent-text', '--bg-overlay'],
    ['--accent-text', '--accent-surface', '--bg-overlay'],
    ['--status-error-text', '--status-error-fill', '--bg-overlay'],
    ['--status-warning-text', '--status-warning-fill', '--bg-overlay'],
    ['--status-success-text', '--status-success-fill', '--bg-overlay']
  ];

  for (const [fg, bg, canvas] of darkTextPairs) {
    const r = evaluateContrast(resolve(dark, fg), resolve(dark, bg), canvas ? resolve(dark, canvas) : undefined);
    assert.ok(r.wcagAA.normalText, `Dark ${fg} on ${bg} failed WCAG AA: ${r.wcagRatio}`);
    assert.ok(r.apcaTargets.uiLabel60, `Dark ${fg} on ${bg} failed APCA uiLabel60: ${r.apcaLc}`);
    assert.deepEqual(r.warnings, [], `Dark ${fg} on ${bg} warnings: ${r.warnings}`);
  }

  for (const [fg, bg] of [
    ['--stroke-strong', '--bg-overlay'],
    ['--accent-fill', '--bg-overlay']
  ]) {
    const r = evaluateContrast(resolve(dark, fg), resolve(dark, bg));
    assert.ok(r.wcagAA.largeOrUI, `Dark ${fg} vs ${bg} failed WCAG 1.4.11 (3:1): ${r.wcagRatio}`);
    assert.ok(r.apcaTargets.displayOrControl45, `Dark ${fg} vs ${bg} failed APCA 45: ${r.apcaLc}`);
    assert.deepEqual(r.warnings, [], `Dark ${fg} vs ${bg} warnings: ${r.warnings}`);
  }
});

test('2-Axis Material Direction palettes (Brand 60/30/10, High-Luminance Yellow, Spatial Glass, Mineral & Obsidian) pass WCAG & APCA', () => {
  // Brand 60/30/10 Color Blocking (Deep Plum + Warm Oat-Milk + High-Luminance Yellow w/ dark ink)
  for (const [label, fg, bg] of [
    ['Brand Plum: cream ink on deep plum', 'oklch(0.98 0.008 300)', 'oklch(0.24 0.115 300)'],
    ['Brand Plum: weak ink on deep plum', 'oklch(0.86 0.025 300)', 'oklch(0.24 0.115 300)'],
    ['Brand Plum: plum ink on milk canvas', 'oklch(0.20 0.038 300)', 'oklch(0.976 0.007 298)'],
    ['Brand Plum: berry accent boundary vs milk', 'oklch(0.43 0.19 302)', 'oklch(0.976 0.007 298)'],
    ['Brand High-Luminance Yellow: dark ink on pure yellow CTA', 'oklch(0.18 0.02 90)', 'oklch(0.88 0.165 95)'],
    ['Brand High-Luminance Yellow: yellow CTA boundary vs deep charcoal', 'oklch(0.88 0.165 95)', 'oklch(0.20 0.015 90)'],
    ['Mineral Utility: on-accent on cobalt', 'oklch(0.96 0.006 245)', 'oklch(0.47 0.145 256)'],
    ['Mineral Utility: cobalt boundary on warm off-white', 'oklch(0.47 0.145 256)', 'oklch(0.968 0.006 85)']
  ]) {
    const r = evaluateContrast(fg, bg);
    assert.ok(r.wcagAA.normalText, `${label} failed WCAG: ${r.wcagRatio}`);
    assert.ok(r.apcaTargets.uiLabel60, `${label} failed APCA: ${r.apcaLc}`);
    assert.deepEqual(r.warnings, [], `${label} warnings: ${r.warnings}`);
  }

  // Obsidian / Dark Spatial Glass
  const darkGlass = evaluateContrast(
    'oklch(0.96 0.006 245)',
    'oklch(0.22 0.015 255 / 0.80)',
    'oklch(0.16 0.020 255)'
  );
  assert.ok(darkGlass.wcagAA.normalText && darkGlass.apcaTargets.body75);
  assert.deepEqual(darkGlass.warnings, []);

  // Light Frosted Spatial Glass (3-arg translucent glass over ambient wash)
  const bgCanvas = 'oklch(0.965 0.008 298)';
  const worstWash = 'oklch(0.88 0.055 298)';
  const glass = 'oklch(0.988 0.004 298 / 0.82)';
  const ink = 'oklch(0.20 0.038 300)';
  const accentFill = 'oklch(0.43 0.19 302)';
  const onAccent = 'oklch(0.98 0.006 300)';
  const accentText = 'oklch(0.41 0.185 302)';

  for (const [label, fg, bg, canvas] of [
    ['ink on light glass/canvas', ink, glass, bgCanvas],
    ['ink on light glass/wash', ink, glass, worstWash],
    ['weak ink on light glass/wash', `color-mix(in oklch, ${ink} 66%, transparent)`, glass, worstWash],
    ['on-accent on accent-fill', onAccent, accentFill, undefined],
    ['accent-text on light glass/wash', accentText, glass, worstWash]
  ]) {
    const r = evaluateContrast(fg, bg, canvas);
    assert.ok(r.wcagAA.normalText, `${label} failed WCAG: ${r.wcagRatio}`);
    assert.ok(r.apcaTargets.uiLabel60, `${label} failed APCA: ${r.apcaLc}`);
    assert.deepEqual(r.warnings, [], `${label} warnings: ${r.warnings}`);
  }

  const glassBtnBoundary = evaluateContrast(accentFill, glass, worstWash);
  assert.ok(glassBtnBoundary.wcagAA.largeOrUI, `Glass btn boundary failed WCAG 1.4.11: ${glassBtnBoundary.wcagRatio}`);
});

test('contrast.mjs: handles multiline color-mix() and common CSS named colors', () => {
  const r = evaluateContrast('black', 'color-mix(\n  in oklch,\n  red 20%,\n  white\n)');
  assert.ok(r.wcagAA.normalText, `Expected AA pass, got ${r.wcagRatio}`);
  const r2 = evaluateContrast('white', 'rebeccapurple');
  assert.ok(r2.wcagAA.normalText, `Expected AA pass on rebeccapurple, got ${r2.wcagRatio}`);
});

test('contrast.mjs: fixes oklch hue interpolation, transparent >100% normalization, hue modifiers, and multiline parsers', () => {
  // Transparent > 100% sum normalizes proportionally: 80% / (80% + 80%) = 0.5
  const over100A = parseColor('color-mix(in oklch, red 80%, transparent 80%)');
  assert.ok(Math.abs(over100A.a - 0.5) < 1e-6, `Expected alpha 0.5, got ${over100A.a}`);
  const over100B = parseColor('color-mix(in oklch, transparent 80%, red 80%)');
  assert.ok(Math.abs(over100B.a - 0.5) < 1e-6, `Expected alpha 0.5, got ${over100B.a}`);

  // Hue in oklch color-mix interpolates by un-premultiplied p2 (50% = halfway hue ~60deg, not pulled toward alpha=1 color)
  const mixed = parseColor('color-mix(in oklch, oklch(0.65 0.12 20 / 0.2) 50%, oklch(0.65 0.12 100 / 1) 50%)');
  const midHueRef = parseColor('oklch(0.65 0.12 60)');
  assert.ok(Math.abs(mixed.r - midHueRef.r) < 0.02 && Math.abs(mixed.g - midHueRef.g) < 0.02, 'Hue must interpolate by p2, not alpha-premultiplied k2');

  // Multiline rgb/hsl/oklab/oklch
  assert.ok(parseColor('oklch(\n  0.47\n  0.145\n  255\n)').b > 0.5);
  assert.ok(parseColor('oklab(\n  0.5\n  0\n  0\n)').r > 0.3);
  assert.equal(parseColor('rgb(\n  255\n  0\n  0\n)').r, 1);
  assert.equal(parseColor('hsl(\n  0\n  100%\n  50%\n)').r, 1);

  // Explicit error for unsupported hue interpolation modifiers; shorter hue accepted
  assert.ok(parseColor('color-mix(in oklch shorter hue, red, blue)').a === 1);
  assert.throws(() => parseColor('color-mix(in oklch longer hue, red, blue)'), /Unsupported color-mix\(\) hue interpolation modifier/);
  assert.throws(() => parseColor('color-mix(in oklch increasing hue, red, blue)'), /Unsupported color-mix\(\) hue interpolation modifier/);
});
