import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { lintFiles, lintText } from './lint-ui.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(__dirname, 'lint-ui.mjs');
const BAD_FIXTURE = path.join(__dirname, 'fixtures', 'bad-community-feed.html');
const GOOD_FIXTURE = path.join(__dirname, 'fixtures', 'good-community-feed.html');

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

test('lint-ui CLI: --help exits 0 and missing path exits 2', () => {
  const helpOut = execFileSync(process.execPath, [SCRIPT, '--help'], { encoding: 'utf8' });
  assert.ok(helpOut.includes('lint-ui v1.1.0'));

  let code = 0;
  try {
    execFileSync(process.execPath, [SCRIPT, '/nonexistent/file.html'], { stdio: 'pipe' });
  } catch (err) {
    code = err.status;
  }
  assert.equal(code, 2);
});
