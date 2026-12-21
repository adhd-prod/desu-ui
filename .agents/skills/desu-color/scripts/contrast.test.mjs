import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { evaluateContrast, evaluateContrastRgba, parseColor } from './contrast.mjs';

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

test('oklch-tokens-template.css: Light & Dark tokens pass WCAG 2.2 AA, 1.4.11 boundaries, APCA, color-scheme, elevation & colorblind checks', () => {
  const cssPath = join(__dirname, '../references/oklch-tokens-template.css');
  const css = readFileSync(cssPath, 'utf8');
  assert.ok(!css.includes('oklch(1.0 0 0)') && !css.includes('#000000') && !css.includes('#ffffff'));
  assert.match(css, /:root\s*\{[\s\S]*?color-scheme:\s*light;/, 'Missing color-scheme: light in :root');
  assert.match(css, /\[data-theme="dark"\]\s*\{[\s\S]*?color-scheme:\s*dark;/, 'Missing color-scheme: dark in [data-theme="dark"]');

  const light = parseCssVars(css, ':root');
  const dark = { ...light, ...parseCssVars(css, '[data-theme="dark"]') };
  const resolve = (vars, name) => resolveVars(vars[name], vars);
  const extractL = (val) => {
    const m = val.match(/oklch\(\s*([0-9.]+)/);
    assert.ok(m, `Expected oklch() in ${val}`);
    return parseFloat(m[1]);
  };

  // Distinct light elevation step (--bg-overlay vs --bg-raised >= 0.010) and dark sunken/base separation (>= 0.04)
  assert.ok(extractL(light['--bg-overlay']) - extractL(light['--bg-raised']) >= 0.01 - 1e-9, 'Light overlay/raised step too small');
  assert.ok(extractL(dark['--bg-base']) - extractL(dark['--bg-sunken']) >= 0.04 - 1e-9, 'Dark base/sunken step too small');

  // Status lightness separation >= 0.06 for colorblind distinction
  for (const [mode, vars] of [['Light', light], ['Dark', dark]]) {
    const ls = [
      extractL(vars['--status-error-text']),
      extractL(vars['--status-warning-text']),
      extractL(vars['--status-success-text'])
    ].sort((a, b) => a - b);
    assert.ok(ls[1] - ls[0] >= 0.06 - 1e-9 && ls[2] - ls[1] >= 0.06 - 1e-9, `${mode} status L values too close: ${ls.join(', ')}`);
  }

  const lightSurfaces = ['--bg-sunken', '--bg-base', '--bg-raised', '--bg-overlay'];
  for (const surf of lightSurfaces) {
    for (const [fg, bg, canvas] of [
      ['--text-strong', surf],
      ['--text-weak', surf],
      ['--accent-text', surf],
      ['--accent-text', '--accent-surface', surf],
      ['--status-error-text', '--status-error-fill', surf],
      ['--status-warning-text', '--status-warning-fill', surf],
      ['--status-success-text', '--status-success-fill', surf]
    ]) {
      const r = evaluateContrast(resolve(light, fg), resolve(light, bg), canvas ? resolve(light, canvas) : undefined);
      assert.ok(r.wcagAA.normalText, `Light ${fg} on ${bg}/${canvas || ''} failed WCAG AA: ${r.wcagRatio}`);
      assert.ok(r.apcaTargets.uiLabel60, `Light ${fg} on ${bg}/${canvas || ''} failed APCA uiLabel60: ${r.apcaLc}`);
      assert.deepEqual(r.warnings, [], `Light ${fg} on ${bg}/${canvas || ''} warnings: ${r.warnings}`);
    }
    for (const fg of ['--stroke-strong', '--accent-fill']) {
      const r = evaluateContrast(resolve(light, fg), resolve(light, surf));
      assert.ok(r.wcagAA.largeOrUI, `Light ${fg} vs ${surf} failed WCAG 1.4.11 (3:1): ${r.wcagRatio}`);
      assert.ok(r.apcaTargets.displayOrControl45, `Light ${fg} vs ${surf} failed APCA 45: ${r.apcaLc}`);
      assert.deepEqual(r.warnings, [], `Light ${fg} vs ${surf} warnings: ${r.warnings}`);
    }
  }
  const lightOnAccent = evaluateContrast(resolve(light, '--on-accent'), resolve(light, '--accent-fill'));
  assert.ok(lightOnAccent.wcagAA.normalText && lightOnAccent.apcaTargets.uiLabel60 && lightOnAccent.warnings.length === 0);

  // Dark tokens verified across ALL dark surfaces (sunken, base, raised, overlay)
  const darkSurfaces = ['--bg-sunken', '--bg-base', '--bg-raised', '--bg-overlay'];
  for (const surf of darkSurfaces) {
    for (const [fg, bg, canvas] of [
      ['--text-strong', surf],
      ['--text-weak', surf],
      ['--accent-text', surf],
      ['--accent-text', '--accent-surface', surf],
      ['--status-error-text', '--status-error-fill', surf],
      ['--status-warning-text', '--status-warning-fill', surf],
      ['--status-success-text', '--status-success-fill', surf]
    ]) {
      const r = evaluateContrast(resolve(dark, fg), resolve(dark, bg), canvas ? resolve(dark, canvas) : undefined);
      assert.ok(r.wcagAA.normalText, `Dark ${fg} on ${bg}/${canvas || ''} failed WCAG AA: ${r.wcagRatio}`);
      assert.ok(r.apcaTargets.uiLabel60, `Dark ${fg} on ${bg}/${canvas || ''} failed APCA uiLabel60: ${r.apcaLc}`);
      assert.deepEqual(r.warnings, [], `Dark ${fg} on ${bg}/${canvas || ''} warnings: ${r.warnings}`);
    }
    for (const fg of ['--stroke-strong', '--accent-fill']) {
      const r = evaluateContrast(resolve(dark, fg), resolve(dark, surf));
      assert.ok(r.wcagAA.largeOrUI, `Dark ${fg} vs ${surf} failed WCAG 1.4.11 (3:1): ${r.wcagRatio}`);
      assert.ok(r.apcaTargets.displayOrControl45, `Dark ${fg} vs ${surf} failed APCA 45: ${r.apcaLc}`);
      assert.deepEqual(r.warnings, [], `Dark ${fg} vs ${surf} warnings: ${r.warnings}`);
    }
  }
  const darkOnAccent = evaluateContrast(resolve(dark, '--on-accent'), resolve(dark, '--accent-fill'));
  assert.ok(darkOnAccent.wcagAA.normalText && darkOnAccent.apcaTargets.uiLabel60 && darkOnAccent.warnings.length === 0);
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

test('contrast.mjs: supports color(srgb ...), angle units, short/alpha hex, legacy rgba(), and evaluateContrastRgba', () => {
  const srgb = parseColor('color(srgb 0.1 0.2 0.3 / 0.5)');
  assert.equal(srgb.r, 0.1);
  assert.equal(srgb.g, 0.2);
  assert.equal(srgb.b, 0.3);
  assert.equal(srgb.a, 0.5);

  const srgbPct = parseColor('color(srgb 100% 50% none / 80%)');
  assert.equal(srgbPct.r, 1);
  assert.equal(srgbPct.g, 0.5);
  assert.equal(srgbPct.b, 0);
  assert.equal(srgbPct.a, 0.8);

  const c1 = parseColor('oklch(0.6 0.12 0.5turn)');
  const c2 = parseColor('oklch(0.6 0.12 180deg)');
  assert.ok(Math.abs(c1.r - c2.r) < 0.002 && Math.abs(c1.g - c2.g) < 0.002);

  const hex4 = parseColor('#0f08');
  assert.ok(hex4.g === 1 && Math.abs(hex4.a - (0x88 / 255)) < 0.002);

  const rgba = parseColor('rgba(16, 24, 40, 0.75)');
  assert.equal(rgba.a, 0.75);

  const direct = evaluateContrastRgba({ r: 0.08, g: 0.09, b: 0.12, a: 1 }, { r: 0.96, g: 0.97, b: 0.98, a: 1 });
  assert.ok(direct.wcagAA.normalText, `Expected AA pass, got ${direct.wcagRatio}`);
});
