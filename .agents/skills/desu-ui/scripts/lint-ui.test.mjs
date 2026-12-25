import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { lintFiles, lintText } from './lint-ui.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(__dirname, 'lint-ui.mjs');
const BAD_FIXTURE = path.join(__dirname, 'fixtures', 'bad-community-feed.html');
const GOOD_FIXTURE = path.join(__dirname, 'fixtures', 'good-community-feed.html');
const TORTURE_TSX = path.join(__dirname, 'fixtures', 'torture-tsx-tailwind.tsx');

test('lint-ui: catches all planted P0 and P1 defects in bad-community-feed.html', () => {
  const report = lintFiles([BAD_FIXTURE], { strict: true });
  assert.equal(report.exitCode, 1);
  assert.ok(report.summary.p0 >= 6, `expected >= 6 P0 findings, got ${report.summary.p0}`);
  assert.ok(report.summary.p1 >= 9, `expected >= 9 P1 findings, got ${report.summary.p1}`);

  const rules = new Set(report.findings.map((f) => f.rule));
  for (const expected of [
    'a11y/viewport-lock',
    'a11y/outline-none',
    'a11y/clickable-non-interactive',
    'a11y/img-alt',
    'a11y/icon-button-label',
    'i18n/ru-pluralization',
    'color/pure-black-white',
    'motion/transition-all',
    'motion/ease-in',
    'layout/vh-without-svh',
    'color/dark-missing-color-scheme',
    'motion/missing-reduced-motion',
    'layout/nested-bordered-cards',
    'color/rainbow-pills',
    'radius/mixed-controls',
    'copy/microcopy-en',
    'copy/microcopy-ru',
  ]) {
    assert.ok(rules.has(expected), `expected rule ${expected} to trigger; got: ${[...rules].join(', ')}`);
  }
});

test('lint-ui: catches all planted A1-A8 defects in torture-tsx-tailwind.tsx with zero false positives', () => {
  const report = lintFiles([TORTURE_TSX], { strict: true });
  assert.equal(report.exitCode, 1);

  const rules = new Set(report.findings.map((f) => f.rule));
  for (const expected of [
    'a11y/outline-none',
    'a11y/img-alt',
    'a11y/clickable-non-interactive',
    'a11y/icon-button-label',
    'i18n/ru-pluralization',
    'color/pure-black-white',
    'motion/transition-all',
    'motion/ease-in',
    'radius/mixed-controls',
    'copy/microcopy-ru',
    'layout/nested-bordered-cards',
  ]) {
    assert.ok(rules.has(expected), `expected rule ${expected} to fire on torture-tsx-tailwind.tsx; got: ${[...rules].join(', ')}`);
  }

  // >= 2 nested bordered card findings
  const nestedCount = report.findings.filter((f) => f.rule === 'layout/nested-bordered-cards').length;
  assert.ok(nestedCount >= 2, `expected >= 2 layout/nested-bordered-cards findings, got ${nestedCount}`);

  // Specific planted Russian pluralization hits
  const ruPluralMsgs = report.findings
    .filter((f) => f.rule === 'i18n/ru-pluralization')
    .map((f) => `${f.snippet || ''} ${f.message || ''}`);
  assert.ok(ruPluralMsgs.some((m) => m.includes('3 лайков')), `expected '3 лайков' finding, got: ${ruPluralMsgs.join(' | ')}`);
  assert.ok(ruPluralMsgs.some((m) => m.includes('21 голосов')), `expected '21 голосов' finding, got: ${ruPluralMsgs.join(' | ')}`);

  // No false positives on valid Russian plurals/decimals
  assert.ok(!ruPluralMsgs.some((m) => m.includes('3.4 файлов')), 'decimal 3.4 файлов must not trigger ru-pluralization');
  assert.ok(!ruPluralMsgs.some((m) => m.includes('12 файлов')), 'teen 12 файлов must not trigger ru-pluralization');

  // CSS Color 4 pure black/white hits
  const colorFindings = report.findings
    .filter((f) => f.rule === 'color/pure-black-white')
    .map((f) => `${f.snippet || ''} ${f.message || ''}`);
  assert.ok(colorFindings.some((m) => m.includes('rgb(0 0 0)')), `expected rgb(0 0 0) finding, got: ${colorFindings.join(' | ')}`);
  assert.ok(colorFindings.some((m) => m.includes('rgb(255 255 255)')), `expected rgb(255 255 255) finding, got: ${colorFindings.join(' | ')}`);
  assert.ok(colorFindings.some((m) => m.includes('rgb(0 0 0 / 0.9)')), `expected rgb(0 0 0 / 0.9) finding, got: ${colorFindings.join(' | ')}`);

  // Microcopy RU catches Данный/Данная and does NOT falsely flag данные/данных
  const ruCopyFindings = report.findings
    .filter((f) => f.rule === 'copy/microcopy-ru')
    .map((f) => `${f.snippet || ''} ${f.message || ''}`);
  assert.ok(ruCopyFindings.some((m) => /Данный|Данная/.test(m)), `expected Данный/Данная finding, got: ${ruCopyFindings.join(' | ')}`);
  assert.ok(!ruCopyFindings.some((m) => /\bданн(?:ые|ых)\b/i.test(m)), `false positive on данные/данных: ${ruCopyFindings.join(' | ')}`);

  // Visible text "desu-allow" must NOT suppress motion/transition-all
  const motionAll = report.findings.filter((f) => f.rule === 'motion/transition-all');
  assert.ok(motionAll.length >= 1, 'visible text desu-allow must not suppress motion/transition-all');
});

test('lint-ui: --design-md suppresses ratified P1 rules but NEVER suppresses P0 rules', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'desu-lint-md-'));
  try {
    const designMdPath = path.join(tmpDir, 'DESIGN.md');
    fs.writeFileSync(
      designMdPath,
      [
        '# Design Memory',
        '',
        '## Ratified Exceptions',
        '- `radius/mixed-controls`: intentional pill filter next to square button',
        '- `a11y/outline-none`: attempting to suppress a P0 rule (must be ignored)',
        '',
      ].join('\n'),
      'utf8',
    );

    const report = lintFiles([TORTURE_TSX], { strict: true, designMd: designMdPath });
    const activeRules = new Set(report.findings.map((f) => f.rule));

    assert.equal(activeRules.has('radius/mixed-controls'), false, 'P1 radius/mixed-controls should be suppressed by DESIGN.md');
    assert.equal(activeRules.has('a11y/outline-none'), true, 'P0 a11y/outline-none must NEVER be suppressed by DESIGN.md');

    assert.ok(
      report.summary.suppressedByDesignMd >= 1,
      `expected summary.suppressedByDesignMd >= 1, got ${report.summary.suppressedByDesignMd}`,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('lint-ui: edge cases — multiline JSX generic, rgba(0 0 0 / 1), and Russian teens', () => {
  const jsxGeneric = `
    export function Demo() {
      return (
        <List<Item>
          onClick={() => x()}
        >
          row
        </List>
      );
    }
  `;
  const genericFindings = lintText(jsxGeneric, 'List.tsx');
  assert.equal(
    genericFindings.filter((f) => f.rule === 'a11y/clickable-non-interactive').length,
    0,
    `custom generic JSX component must not be flagged as clickable non-interactive: ${JSON.stringify(genericFindings)}`,
  );

  const css4Alpha = `.ink { color: rgba(0 0 0 / 1); }`;
  const cssFindings = lintText(css4Alpha, 'ink.css');
  assert.ok(
    cssFindings.some((f) => f.rule === 'color/pure-black-white'),
    `expected rgba(0 0 0 / 1) to trigger color/pure-black-white; got: ${JSON.stringify(cssFindings)}`,
  );

  const ruTeens = `<p>11 файлов, 12 лайков, 14 ответов</p>`;
  const teenFindings = lintText(ruTeens, 'teens.html');
  assert.equal(
    teenFindings.filter((f) => f.rule === 'i18n/ru-pluralization').length,
    0,
    `Russian teens must not trigger pluralization warning: ${JSON.stringify(teenFindings)}`,
  );
});

test('lint-ui: passes good-community-feed.html cleanly even with --strict', () => {
  const report = lintFiles([GOOD_FIXTURE], { strict: true });
  assert.equal(report.exitCode, 0, `unexpected findings: ${JSON.stringify(report.findings, null, 2)}`);
  assert.equal(report.summary.p0, 0);
  assert.equal(report.summary.p1, 0);
});

test('lint-ui: respects desu-allow and OLED/cutout exemptions', () => {
  const css = `
    .oled-player { background: #000000; /* OLED media player */ }
    .legacy { transition: all 0.2s; /* desu-allow: motion/transition-all */ }
    .hero { min-height: 100vh; min-height: 100dvh; }
  `;
  const findings = lintText(css, 'sample.css');
  assert.equal(findings.length, 0, `expected 0 findings, got ${JSON.stringify(findings)}`);
});

test('lint-ui CLI: --help shows v1.2.0, missing path and bad --design-md exit 2', () => {
  const helpOut = execFileSync(process.execPath, [SCRIPT, '--help'], { encoding: 'utf8' });
  assert.ok(helpOut.includes('lint-ui v1.2.0'), `expected lint-ui v1.2.0 in help output, got: ${helpOut.slice(0, 80)}`);

  let missingCode = 0;
  try {
    execFileSync(process.execPath, [SCRIPT, '/nonexistent/file.html'], { stdio: 'pipe' });
  } catch (err) {
    missingCode = err.status;
  }
  assert.equal(missingCode, 2);

  let badDesignMdCode = 0;
  try {
    execFileSync(process.execPath, [SCRIPT, GOOD_FIXTURE, '--design-md', '/nonexistent/DESIGN.md'], { stdio: 'pipe' });
  } catch (err) {
    badDesignMdCode = err.status;
  }
  assert.equal(badDesignMdCode, 2);
});

test('lint-ui: Wave 4 regressions — TSX <style> desu-allow comment and low-alpha scrim exemption', () => {
  const tsx = `
    export function Modal() {
      return (
        <div>
          <style>{\`
            .no-comment:focus { outline: none; }
            /* desu-allow: a11y/outline-none */
            .with-comment:focus { outline: none; }
            .scrim { background: rgb(0 0 0 / 0.2); }
            .opaque { background: rgb(0 0 0 / 0.9); }
          \`}</style>
        </div>
      );
    }
  `;
  const findings = lintText(tsx, 'modal.tsx');
  const outlineFindings = findings.filter((f) => f.rule === 'a11y/outline-none');
  assert.equal(outlineFindings.length, 1, 'only uncommented outline:none should fire in TSX <style> template');
  const pureFindings = findings.filter((f) => f.rule === 'color/pure-black-white');
  assert.equal(pureFindings.length, 1, 'low-alpha scrim rgb(0 0 0 / 0.2) must not trigger; opaque 0.9 must trigger');
  assert.match(pureFindings[0].message, /0\.9/);
});

test('lint-ui: copy/microcopy-ru distinguishes dative-plural noun «данным» from bureaucratic «данный/*»', () => {
  const mustPass = [
    'по данным опроса',
    'согласно данным статистики',
    'доступ к данным профиля',
    'по исходным данным',
    'по этим данным',
    'по полученным данным',
    'по вашим данным',
    'по нашим данным',
    'к данным пользователя',
    'Загружаем данные',
    'Персональные данные',
    'База данных',
  ];
  for (const phrase of mustPass) {
    const hits = lintText(`<p>${phrase}</p>`, 'ru-ok.html').filter((f) => f.rule === 'copy/microcopy-ru');
    assert.equal(hits.length, 0, `expected NO copy/microcopy-ru on "${phrase}", got: ${JSON.stringify(hits)}`);
  }

  const mustFlag = [
    'Данный функционал',
    'Данная форма',
    'Данное решение',
    'в данном разделе',
    'осуществлять данным методом',
    'удалить данного пользователя',
    'для данной задачи',
    'к данному разделу',
  ];
  for (const phrase of mustFlag) {
    const hits = lintText(`<p>${phrase}</p>`, 'ru-bad.html').filter((f) => f.rule === 'copy/microcopy-ru');
    assert.ok(hits.length >= 1, `expected copy/microcopy-ru to flag "${phrase}"`);
  }
});

