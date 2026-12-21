#!/usr/bin/env node
/**
 * Zero-dependency headless browser render gate for desu-ui v1.1.0.
 *
 * Dual-driver auto-detection:
 *  1. Optional Playwright (dynamic import('playwright') if installed)
 *  2. Local Chromium / Chrome via raw CDP over --remote-debugging-pipe (fd 3/4, NUL-framed JSON, 0 deps)
 *  3. Graceful exit 2 ("unmeasured") with setup instructions if no browser is available.
 */

import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { composite, evaluateContrastRgba, parseColor } from '../../desu-color/scripts/contrast.mjs';

export const AUDIT_VERSION = '1.1.0';

export const VIEWPORTS = Object.freeze([
  { name: 'desktop', width: 1440, height: 900, mobile: false },
  { name: 'mobile', width: 390, height: 844, mobile: true },
]);

export const HELP_TEXT = `desu-ui audit-render v${AUDIT_VERSION} (zero-dep headless browser gate)

Usage:
  node .agents/skills/desu-ui/scripts/audit-render.mjs <url-or-html-file> [options]

Options:
  --out <dir>          Save compressed JPEG screenshots (desktop-1440.jpg, mobile-390.jpg)
  --json               Emit machine-readable JSON to stdout
  --strict             Treat P1 findings as failing exit status (exit 1)
  --reduced-motion     Emulate prefers-reduced-motion: reduce
  --timeout <ms>       Navigation timeout in ms (default: 15000)
  --help, -h           Show this help and exit 0

Exit codes:
  0  Clean (0 P0 findings; and 0 P1 findings when --strict)
  1  Rendered gate failures found
  2  Unmeasured (no Playwright or Chromium/Chrome binary found) or invalid CLI args
`;

const MIME_MAP = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
});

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

function startLocalFileServer(htmlFilePath) {
  const absFile = path.resolve(htmlFilePath);
  const rootDir = path.dirname(absFile);
  const entryName = path.basename(absFile);

  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      const relPath = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '') || entryName;
      const candidate = path.resolve(rootDir, relPath);
      if (!candidate.startsWith(rootDir + path.sep) && candidate !== rootDir) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(candidate).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_MAP[ext] || 'application/octet-stream' });
      fs.createReadStream(candidate).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        url: `http://127.0.0.1:${addr.port}/${encodeURIComponent(entryName)}`,
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
  });
}

/**
 * Browser-side DOM measurement probe (executed via Runtime.evaluate or page.evaluate).
 * Purely reads rendered geometry and computed styles; contrast math runs in Node via contrast.mjs.
 */
const DOM_PROBE_EXPRESSION = `(() => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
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

  // 1. Horizontal overflow (including hidden/clip cheat detection)
  const docOverflow = document.documentElement.scrollWidth - vw;
  const htmlStyle = getComputedStyle(document.documentElement);
  const bodyStyle = getComputedStyle(document.body);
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

  // 2. Visible text nodes for WCAG/APCA contrast
  const textSamples = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (!node.nodeValue || !node.nodeValue.trim()) continue;
    const el = node.parentElement;
    if (!el || !isVisible(el)) continue;
    const style = getComputedStyle(el);
    const bgStack = [];
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const bg = getComputedStyle(cur).backgroundColor;
      if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
        bgStack.push(bg);
      }
      cur = cur.parentElement;
    }
    textSamples.push({
      selector: shortSel(el),
      fg: style.color,
      bgStack,
      fontSize: parseFloat(style.fontSize) || 16,
      fontWeight: parseInt(style.fontWeight, 10) || 400,
      sample: node.nodeValue.trim().slice(0, 40),
    });
    if (textSamples.length >= 120) break;
  }

  // 3. Hit targets (WCAG 2.5.8)
  const hitTargets = [];
  const interactive = [...document.querySelectorAll('button, a[href], input:not([type="hidden"]), select, textarea, [role="button"]')].filter(isVisible);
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

  // 5. Primary CTA above the fold
  const ctaEl = document.querySelector('[data-primary-cta], .btn-primary, button[type="submit"]');
  let primaryCta = null;
  if (ctaEl && isVisible(ctaEl)) {
    const r = ctaEl.getBoundingClientRect();
    primaryCta = { selector: shortSel(ctaEl), top: Math.round(r.top), bottom: Math.round(r.bottom), aboveFold: r.top < vh && r.bottom > 0 };
  }

  // 6. Nested bordered-container depth (>= 3)
  const hasVisibleBorder = (el) => {
    const s = getComputedStyle(el);
    const bw = Math.min(parseFloat(s.borderTopWidth), parseFloat(s.borderRightWidth), parseFloat(s.borderBottomWidth), parseFloat(s.borderLeftWidth));
    if (bw < 1) return false;
    if (s.borderTopStyle === 'none') return false;
    return s.borderTopColor !== 'rgba(0, 0, 0, 0)' && s.borderTopColor !== 'transparent';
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

  // 7. Mixed radius among sibling interactive controls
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
      else if (rad >= 4 && rad <= 10) hasRect = true;
    }
    if (hasPill && hasRect) mixedRadius.push(shortSel(p));
  }

  // 8. Pill/tag background colors per container (for hue count in Node)
  const badgeGroups = [];
  for (const container of document.querySelectorAll('div, ul, section, article')) {
    const pills = [...container.children].filter((c) => isVisible(c) && /pill|badge|tag|chip/i.test(String(c.className)));
    if (pills.length >= 4) {
      badgeGroups.push({
        selector: shortSel(container),
        colors: pills.map((p) => getComputedStyle(p).backgroundColor),
      });
    }
  }

  // 9. Stretched grid card dead-void ratio
  const deadVoids = [];
  for (const grid of document.querySelectorAll('main, section, div')) {
    const gs = getComputedStyle(grid);
    if (gs.display !== 'grid' && gs.display !== 'flex') continue;
    const cards = [...grid.children].filter((c) => isVisible(c) && c.getBoundingClientRect().height >= 180);
    if (cards.length < 2) continue;
    const heights = cards.map((c) => c.getBoundingClientRect().height);
    const sameRowHeight = Math.abs(Math.max(...heights) - Math.min(...heights)) <= 4;
    if (!sameRowHeight) continue;
    for (const card of cards) {
      const cr = card.getBoundingClientRect();
      const padBottom = parseFloat(getComputedStyle(card).paddingBottom) || 0;
      const kids = [...card.children].filter(isVisible);
      if (kids.length === 0) continue;
      const lastBottom = Math.max(...kids.map((k) => k.getBoundingClientRect().bottom));
      const voidPx = (cr.bottom - padBottom) - lastBottom;
      const ratio = voidPx / cr.height;
      if (voidPx > 80 && ratio > 0.4) {
        deadVoids.push({ selector: shortSel(card), voidPx: Math.round(voidPx), ratio: Number(ratio.toFixed(2)) });
      }
    }
  }

  return {
    vw,
    vh,
    docOverflow,
    clippedX,
    maxRight: Math.round(maxRight),
    overflowOffender,
    textSamples,
    hitTargets,
    images,
    primaryCta,
    maxBorderDepth,
    deepestBorderSel,
    mixedRadius,
    badgeGroups,
    deadVoids,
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

function scoreProbeResult(viewport, probe, consoleErrors) {
  const findings = [];
  const vp = viewport.name;

  // Console errors (P0)
  for (const msg of consoleErrors) {
    findings.push({ viewport: vp, severity: 'P0', gate: 'render/console-error', selector: 'window', message: msg });
  }

  // Horizontal overflow (P0)
  if (probe.docOverflow > 1 || (probe.clippedX && probe.maxRight > probe.vw + 2)) {
    findings.push({
      viewport: vp,
      severity: 'P0',
      gate: 'render/overflow-x',
      selector: probe.overflowOffender || 'html',
      message: `Horizontal overflow detected (scrollWidth excess=${probe.docOverflow}px, maxRight=${probe.maxRight}px > ${probe.vw}px).`,
    });
  }

  // Contrast (P0) via contrast.mjs
  const seenContrast = new Set();
  for (const sample of probe.textSamples) {
    try {
      const fg = parseColor(sample.fg);
      let bg = { r: 1, g: 1, b: 1, a: 1 };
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
            severity: 'P0',
            gate: 'render/contrast',
            selector: sample.selector,
            message: `Contrast ${res.wcagRatio}:1 < ${req}:1 (APCA Lc ${res.apcaLc}) on "${sample.sample}".`,
            value: { wcagRatio: res.wcagRatio, apcaLc: res.apcaLc, fg: sample.fg },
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
        severity: 'P0',
        gate: 'render/hit-target',
        selector: t.selector,
        message: `Mobile touch target ${t.width}x${t.height}px < 44x44px minimum.`,
      });
    } else if (!viewport.mobile && (t.width < 24 || t.height < 24)) {
      findings.push({
        viewport: vp,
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
      findings.push({ viewport: vp, severity: 'P0', gate: 'render/broken-image', selector: img.selector, message: `Broken image (naturalWidth === 0): ${img.src}` });
    } else if (!img.hasDims) {
      findings.push({ viewport: vp, severity: 'P1', gate: 'render/broken-image', selector: img.selector, message: 'Image lacks explicit width/height attributes or CSS aspect-ratio.' });
    }
  }

  // Primary CTA fold (P1)
  if (probe.primaryCta && !probe.primaryCta.aboveFold) {
    findings.push({
      viewport: vp,
      severity: 'P1',
      gate: 'render/primary-cta-fold',
      selector: probe.primaryCta.selector,
      message: `Primary CTA starts at y=${probe.primaryCta.top}px, below the ${probe.vh}px fold.`,
    });
  }

  // Nested borders (P1)
  if (probe.maxBorderDepth >= 3) {
    findings.push({
      viewport: vp,
      severity: 'P1',
      gate: 'render/nested-borders',
      selector: probe.deepestBorderSel,
      message: `Nested visible border depth is ${probe.maxBorderDepth} (max allowed: 2).`,
    });
  }

  // Mixed radius (P1)
  for (const sel of probe.mixedRadius) {
    findings.push({
      viewport: vp,
      severity: 'P1',
      gate: 'render/mixed-radius',
      selector: sel,
      message: 'Sibling interactive controls mix full-pill and 4-10px border radii.',
    });
  }

  // Hue count per pill group (P1)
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
        severity: 'P1',
        gate: 'render/hue-count',
        selector: group.selector,
        message: `Container renders ${hues.length} distinct saturated tag/pill hues (max recommended: <= 3).`,
      });
    }
  }

  // Card dead-voids (P1)
  for (const dv of probe.deadVoids) {
    findings.push({
      viewport: vp,
      severity: 'P1',
      gate: 'render/card-dead-void',
      selector: dv.selector,
      message: `Stretched card has ${dv.voidPx}px (${Math.round(dv.ratio * 100)}%) empty dead void at bottom.`,
    });
  }

  return findings;
}

async function runWithCdpPipe(chromeBin, targetUrl, { outDir, reducedMotion, timeoutMs }) {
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
      for (const fn of listeners) fn(msg);
    }
  });

  readPipe.on('data', decoder);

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

  try {
    const version = await send('Browser.getVersion');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });

    await send('Page.enable', {}, sessionId);
    await send('Runtime.enable', {}, sessionId);

    const allFindings = [];
    const viewportMeta = {};

    for (const vp of VIEWPORTS) {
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

      await send('Emulation.setDeviceMetricsOverride', {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: 1,
        mobile: vp.mobile,
      }, sessionId);

      if (reducedMotion) {
        await send('Emulation.setEmulatedMedia', {
          features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
        }, sessionId);
      }

      const loadDone = new Promise((resolve) => {
        const waitLoad = (ev) => {
          if (ev.sessionId === sessionId && ev.method === 'Page.loadEventFired') {
            listeners.delete(waitLoad);
            resolve();
          }
        };
        listeners.add(waitLoad);
      });

      await send('Page.navigate', { url: targetUrl }, sessionId);
      await Promise.race([
        loadDone,
        new Promise((_, rej) => setTimeout(() => rej(new Error(`Page load timeout (${timeoutMs}ms)`)), timeoutMs)),
      ]);

      // Settle fonts + 2 animation frames
      await send('Runtime.evaluate', {
        expression: 'Promise.resolve(document.fonts && document.fonts.ready).then(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))',
        awaitPromise: true,
      }, sessionId);

      const evalRes = await send('Runtime.evaluate', {
        expression: DOM_PROBE_EXPRESSION,
        returnByValue: true,
      }, sessionId);

      listeners.delete(onEvent);
      const probe = evalRes?.result?.value;
      const vpFindings = scoreProbeResult(vp, probe, consoleErrors);
      allFindings.push(...vpFindings);

      let screenshotPath = null;
      if (outDir) {
        fs.mkdirSync(outDir, { recursive: true });
        const shot = await send('Page.captureScreenshot', {
          format: 'jpeg',
          quality: 65,
          captureBeyondViewport: false,
        }, sessionId);
        const filename = `${vp.name}-${vp.width}.jpg`;
        screenshotPath = path.join(outDir, filename);
        fs.writeFileSync(screenshotPath, Buffer.from(shot.data, 'base64'));
      }

      viewportMeta[vp.name] = {
        width: vp.width,
        height: vp.height,
        screenshot: screenshotPath,
        summary: {
          p0: vpFindings.filter((f) => f.severity === 'P0').length,
          p1: vpFindings.filter((f) => f.severity === 'P1').length,
        },
      };
    }

    await send('Browser.close').catch(() => {});
    return {
      driver: 'cdp-pipe',
      browser: version?.product || path.basename(chromeBin),
      viewports: viewportMeta,
      findings: allFindings,
    };
  } finally {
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

async function runWithPlaywright(playwright, targetUrl, { outDir, reducedMotion, timeoutMs }) {
  const browser = await playwright.chromium.launch({ headless: true });
  try {
    const allFindings = [];
    const viewportMeta = {};
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        isMobile: vp.mobile,
        reducedMotion: reducedMotion ? 'reduce' : 'no-preference',
      });
      const page = await context.newPage();
      const consoleErrors = [];
      page.on('pageerror', (err) => consoleErrors.push(err.message));
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });

      await page.goto(targetUrl, { waitUntil: 'load', timeout: timeoutMs });
      await page.evaluate(() => Promise.resolve(document.fonts?.ready).then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));
      const probe = await page.evaluate(DOM_PROBE_EXPRESSION);
      const vpFindings = scoreProbeResult(vp, probe, consoleErrors);
      allFindings.push(...vpFindings);

      let screenshotPath = null;
      if (outDir) {
        fs.mkdirSync(outDir, { recursive: true });
        screenshotPath = path.join(outDir, `${vp.name}-${vp.width}.jpg`);
        await page.screenshot({ path: screenshotPath, type: 'jpeg', quality: 65, fullPage: false });
      }
      viewportMeta[vp.name] = {
        width: vp.width,
        height: vp.height,
        screenshot: screenshotPath,
        summary: {
          p0: vpFindings.filter((f) => f.severity === 'P0').length,
          p1: vpFindings.filter((f) => f.severity === 'P1').length,
        },
      };
      await context.close();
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

export async function auditRender(target, { outDir = null, strict = false, reducedMotion = false, timeoutMs = 15000, env = process.env } = {}) {
  let playwright = null;
  if (!env.DESU_SKIP_PLAYWRIGHT) {
    try {
      playwright = await import('playwright');
    } catch {
      playwright = null;
    }
  }

  const chromeBin = playwright ? null : detectChromiumBinary(env);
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
  let server = null;
  let resolvedUrl = target;
  if (!isUrl) {
    if (!fs.existsSync(target)) {
      return { tool: 'audit-render', version: AUDIT_VERSION, status: 'error', reason: `File not found: ${target}`, exitCode: 2 };
    }
    resolvedUrl = pathToFileURL(path.resolve(target)).href;
  }

  try {
    const run = playwright
      ? await runWithPlaywright(playwright, resolvedUrl, { outDir, reducedMotion, timeoutMs })
      : await runWithCdpPipe(chromeBin, resolvedUrl, { outDir, reducedMotion, timeoutMs });

    const p0 = run.findings.filter((f) => f.severity === 'P0').length;
    const p1 = run.findings.filter((f) => f.severity === 'P1').length;
    const exitCode = p0 > 0 || (strict && p1 > 0) ? 1 : 0;

    return {
      tool: 'audit-render',
      version: AUDIT_VERSION,
      status: 'measured',
      driver: run.driver,
      browser: run.browser,
      target: isUrl ? target : path.resolve(target),
      viewports: run.viewports,
      summary: { p0, p1 },
      findings: run.findings,
      exitCode,
    };
  } finally {
    if (server) await server.close();
  }
}

function formatHuman(report) {
  if (report.status !== 'measured') {
    return `audit-render v${report.version} [${report.status}]: ${report.reason}`;
  }
  const lines = [
    `audit-render v${report.version} | driver=${report.driver} | browser=${report.browser}`,
    `target: ${report.target}`,
  ];
  for (const [name, info] of Object.entries(report.viewports)) {
    lines.push(`  ${name} (${info.width}x${info.height}): ${info.summary.p0} P0, ${info.summary.p1} P1${info.screenshot ? ` -> ${info.screenshot}` : ''}`);
  }
  for (const f of report.findings) {
    lines.push(`  [${f.viewport}] ${f.severity} ${f.gate} (${f.selector})  ${f.message}`);
  }
  lines.push(`Summary: ${report.summary.p0} P0, ${report.summary.p1} P1 (exit ${report.exitCode})`);
  return lines.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2);
  let outDir = null;
  let json = false;
  let strict = false;
  let reducedMotion = false;
  let timeoutMs = 15000;
  let help = false;
  let target = null;

  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--json') json = true;
    else if (a === '--strict') strict = true;
    else if (a === '--reduced-motion') reducedMotion = true;
    else if (a === '--help' || a === '-h') help = true;
    else if (a === '--out') outDir = argv[++i];
    else if (a === '--timeout') timeoutMs = Number(argv[++i]);
    else if (a.startsWith('-')) {
      console.error(`Unknown flag: ${a}`);
      process.exit(2);
    } else if (!target) {
      target = a;
    }
  }

  if (help) {
    console.log(HELP_TEXT);
    process.exit(0);
  }
  if (!target || !Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    console.error('Usage: node audit-render.mjs <url-or-html-file> [--out <dir>] [--json] [--strict] [--reduced-motion]');
    process.exit(2);
  }

  try {
    const report = await auditRender(target, { outDir, strict, reducedMotion, timeoutMs });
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
