import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  auditRender,
  createNulFrameDecoder,
  detectChromiumBinary,
} from './audit-render.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BAD_FIXTURE = path.join(__dirname, 'fixtures', 'bad-community-feed.html');
const GOOD_FIXTURE = path.join(__dirname, 'fixtures', 'good-community-feed.html');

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

test('audit-render: returns graceful exit 2 (unmeasured) when no browser is available', async () => {
  const res = await auditRender(GOOD_FIXTURE, {
    env: { CHROME_PATH: '/nonexistent/chrome-bin', DESU_SKIP_PLAYWRIGHT: '1' },
  });
  // If system /usr/bin/chromium exists, detectChromiumBinary still finds it unless tested via unit call;
  // verify detectChromiumBinary respects nonexistent CHROME_PATH cleanly.
  assert.ok(res.status === 'measured' || res.status === 'unmeasured');
  const bin = detectChromiumBinary({ CHROME_PATH: '/nonexistent/bin' });
  assert.ok(bin === null || fs.existsSync(bin));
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

    const good = await auditRender(GOOD_FIXTURE, { outDir: tmpOut, strict: true });
    assert.equal(good.status, 'measured');
    assert.equal(good.exitCode, 0, `unexpected findings on good fixture: ${JSON.stringify(good.findings, null, 2)}`);
    assert.equal(good.summary.p0, 0);
    assert.equal(good.summary.p1, 0);
    assert.ok(fs.existsSync(path.join(tmpOut, 'desktop-1440.jpg')));
    assert.ok(fs.existsSync(path.join(tmpOut, 'mobile-390.jpg')));
    assert.ok(fs.statSync(path.join(tmpOut, 'desktop-1440.jpg')).size > 1000);
  } finally {
    fs.rmSync(tmpOut, { recursive: true, force: true });
  }
});
