import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  auditRender,
  createNulFrameDecoder,
  detectChromiumBinary,
} from './audit-render.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(__dirname, 'audit-render.mjs');
const BAD_FIXTURE = path.join(__dirname, 'fixtures', 'bad-community-feed.html');
const GOOD_FIXTURE = path.join(__dirname, 'fixtures', 'good-community-feed.html');
const TORTURE_HTML = path.join(__dirname, 'fixtures', 'torture-ugc-multirow-dark.html');

test('audit-render: NUL-delimited CDP frame decoder handles split and multi-message chunks', () => {
  const received = [];
  const push = createNulFrameDecoder((msg) => received.push(msg));
  push('{"id":1,"res');
  assert.equal(received.length, 0);
  push('ult":{"ok":true}}\0{"method":"Page.loadEventFired"}\0');
  assert.equal(received.length, 2);
  assert.equal(received[0].id, 1);
  assert.equal(received[1].method, 'Page.loadEventFired');
});

test('audit-render: returns deterministic exit 2 (unmeasured) when no browser or Playwright is available', async () => {
  const res = await auditRender(GOOD_FIXTURE, {
    detectChromiumFn: () => null,
    loadPlaywrightFn: async () => null,
  });
  assert.equal(res.status, 'unmeasured');
  assert.equal(res.exitCode, 2);

  const bin = detectChromiumBinary({ CHROME_PATH: '/nonexistent/bin' });
  assert.ok(bin === null || fs.existsSync(bin));
});

test('audit-render CLI: invalid --timeout, missing --out value, and invalid --color-scheme exit 2', () => {
  const cases = [
    [GOOD_FIXTURE, '--timeout', 'abc'],
    [GOOD_FIXTURE, '--out'],
    [GOOD_FIXTURE, '--color-scheme', 'neon'],
  ];
  for (const args of cases) {
    let code = 0;
    try {
      execFileSync(process.execPath, [SCRIPT, ...args], { stdio: 'pipe' });
    } catch (err) {
      code = err.status;
    }
    assert.equal(code, 2, `expected exit 2 for args ${args.join(' ')}, got ${code}`);
  }
});

test('audit-render: live browser check on bad vs good fixtures (runs when Chromium/Playwright is present)', async (t) => {
  const hasChrome = Boolean(detectChromiumBinary());
  if (!hasChrome) {
    t.skip('No local Chromium/Chrome binary available in this environment');
    return;
  }

  const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'desu-shots-'));
  try {
    const bad = await auditRender(BAD_FIXTURE, { strict: true });
    assert.equal(bad.status, 'measured');
    assert.equal(bad.exitCode, 1);
    const badGates = new Set(bad.findings.map((f) => f.gate));
    for (const g of [
      'render/console-error',
      'render/overflow-x',
      'render/contrast',
      'render/hit-target',
      'render/broken-image',
      'render/primary-cta-fold',
      'render/nested-borders',
      'render/mixed-radius',
      'render/hue-count',
      'render/card-dead-void',
    ]) {
      assert.ok(badGates.has(g), `expected gate ${g} to fire on bad fixture; got: ${[...badGates].join(', ')}`);
    }

    const good = await auditRender(GOOD_FIXTURE, {
      outDir: tmpOut,
      strict: true,
      colorScheme: 'both',
    });
    assert.equal(good.status, 'measured');
    assert.equal(good.exitCode, 0, `unexpected findings on good fixture: ${JSON.stringify(good.findings, null, 2)}`);
    assert.equal(good.summary.p0, 0);
    assert.equal(good.summary.p1, 0);

    for (const file of [
      'desktop-1440-light.jpg',
      'desktop-1440-dark.jpg',
      'mobile-390-light.jpg',
      'mobile-390-dark.jpg',
    ]) {
      const fullPath = path.join(tmpOut, file);
      assert.ok(fs.existsSync(fullPath), `expected screenshot ${file} to be created`);
      const size = fs.statSync(fullPath).size;
      assert.ok(size > 5 * 1024, `expected ${file} > 5 KB, got ${size} bytes`);
    }
    const dl = fs.readFileSync(path.join(tmpOut, 'desktop-1440-light.jpg'));
    const dd = fs.readFileSync(path.join(tmpOut, 'desktop-1440-dark.jpg'));
    assert.notEqual(Buffer.compare(dl, dd), 0, 'light and dark desktop screenshots must actually differ');
  } finally {
    fs.rmSync(tmpOut, { recursive: true, force: true });
  }
});

test('audit-render: torture-ugc-multirow-dark.html dark-mode gates, --no-cta-check, and --design-md', async (t) => {
  const hasChrome = Boolean(detectChromiumBinary());
  if (!hasChrome) {
    t.skip('No local Chromium/Chrome binary available in this environment');
    return;
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'desu-torture-'));
  try {
    const torture = await auditRender(TORTURE_HTML, {
      strict: true,
      colorScheme: 'dark',
    });
    assert.equal(torture.status, 'measured');
    assert.equal(torture.exitCode, 1);

    const gates = new Set(torture.findings.map((f) => f.gate));
    for (const g of [
      'render/card-dead-void',
      'render/primary-cta-missing',
      'render/mixed-radius',
      'render/hue-count',
      'render/contrast',
      'render/gradient-contrast-unverified',
      'render/overflow-x',
    ]) {
      assert.ok(gates.has(g), `expected gate ${g} on torture fixture; got: ${[...gates].join(', ')}`);
    }

    const contrastSelectors = torture.findings
      .filter((f) => f.gate === 'render/contrast')
      .map((f) => String(f.selector || ''));
    assert.ok(
      contrastSelectors.some((s) => s.includes('footer-low-contrast')),
      `expected render/contrast on a.footer-low-contrast (past node #120); got: ${contrastSelectors.join(', ')}`,
    );
    assert.ok(
      contrastSelectors.some((s) => s.includes('faded-meta')),
      `expected render/contrast on div.faded-meta (parent opacity 0.35); got: ${contrastSelectors.join(', ')}`,
    );

    // --no-cta-check (ctaCheck: false) suppresses render/primary-cta-missing
    const noCta = await auditRender(TORTURE_HTML, {
      strict: true,
      colorScheme: 'dark',
      ctaCheck: false,
    });
    assert.equal(
      noCta.findings.some((f) => f.gate === 'render/primary-cta-missing'),
      false,
      'ctaCheck: false must suppress render/primary-cta-missing',
    );

    // --design-md suppresses P1 render/mixed-radius but NEVER P0 render/contrast
    const designMdPath = path.join(tmpDir, 'DESIGN.md');
    fs.writeFileSync(
      designMdPath,
      [
        '# Design Memory',
        '',
        '## Ratified Exceptions',
        '- `render/mixed-radius`: ratified exception for torture test',
        '- `render/contrast`: attempting to suppress a P0 rule (must be ignored)',
        '',
      ].join('\n'),
      'utf8',
    );
    const withMd = await auditRender(TORTURE_HTML, {
      strict: true,
      colorScheme: 'dark',
      designMdPath,
    });
    assert.equal(
      withMd.findings.some((f) => f.gate === 'render/mixed-radius'),
      false,
      'P1 render/mixed-radius should be suppressed by DESIGN.md',
    );
    assert.equal(
      withMd.findings.some((f) => f.gate === 'render/contrast'),
      true,
      'P0 render/contrast must NEVER be suppressed by DESIGN.md',
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
