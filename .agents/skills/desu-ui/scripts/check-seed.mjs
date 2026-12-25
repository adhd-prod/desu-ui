#!/usr/bin/env node
/**
 * Zero-hardcode Anti-Convergence Drift Gate for desu-ui v1.2.0.
 * - Perceptual OKLCH cluster detection for Slop A (indigo/purple) & Slop B (warm cream / terracotta)
 * - Dynamic font weight/style checks directly from direction-lock.json (catches non-variable missing weights)
 * - Accent hue-drift check across oklch(), #hex, rgb(), and hsl()
 * - History repeat checks for fonts, layoutSignature, and hueBucket
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseColor } from '../../desu-color/scripts/contrast.mjs';
import { DEFAULT_SLOP_FAMILIES } from './font-catalog.mjs';
import { DEFAULT_HISTORY_PATH, circularHueDistance, hueBucketOf, loadHistory } from './direction-seed.mjs';

export const CHECK_SEED_VERSION = '1.2.0';
const SUPPORTED_EXTS = new Set(['.html', '.htm', '.css', '.scss', '.jsx', '.tsx', '.vue', '.svelte']);
const IGNORED_DIRS = new Set(['node_modules', '.git', '.qartez', 'dist', 'build', 'coverage', '.next', '.nuxt']);

export const HELP_TEXT = `desu-ui check-seed v${CHECK_SEED_VERSION} (anti-convergence drift gate)

Usage:
  node .agents/skills/desu-ui/scripts/check-seed.mjs <path...> [--lock <direction-lock.json>] [--history <path>] [--allow-slop] [--json] [--strict]

Exit codes:
  0  Compliant
  1  Convergence drift detected
  2  CLI usage or missing file error
`;

function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function rgbToOklch({ r, g, b }) {
  const rL = srgbToLinear(r), gL = srgbToLinear(g), bL = srgbToLinear(b);
  const l = Math.cbrt(0.4122214708 * rL + 0.5363325363 * gL + 0.0514459929 * bL);
  const m = Math.cbrt(0.2119034982 * rL + 0.6806995451 * gL + 0.1073969566 * bL);
  const s = Math.cbrt(0.0883024619 * rL + 0.2817188376 * gL + 0.6299787005 * bL);
  const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
  const bLab = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
  return { L, C: Math.hypot(a, bLab), H: ((Math.atan2(bLab, a) * 180) / Math.PI + 360) % 360 };
}

function detectSlopCluster(oklch, lockedHue, isStatusLine) {
  if (isStatusLine) return null;
  const { L, C, H } = oklch;

  // Slop B #1: Warm cream background (e.g. #f4f1ea, #f5f0e8, #f2ece1) — strictly above desu-color C <= 0.010 neutrals
  if (L >= 0.90 && L <= 0.975 && C >= 0.011 && C <= 0.055 && H >= 55 && H <= 108) {
    if (lockedHue !== null && circularHueDistance(H, lockedHue) <= 26) return null;
    return {
      group: 'slop-b-warm-cream',
      reason: `Warm-cream cluster (L=${L.toFixed(2)}, C=${C.toFixed(3)}, H=${Math.round(H)}deg) matches Anthropic anti-slop cliché.`,
    };
  }

  // Slop B #2: Terracotta / rust editorial accent (e.g. #d97757, #c2410c, #b94922)
  if (L >= 0.45 && L <= 0.72 && C >= 0.09 && H >= 24 && H <= 55) {
    if (lockedHue !== null && circularHueDistance(H, lockedHue) <= 26) return null;
    return {
      group: 'slop-b-terracotta',
      reason: `Terracotta/rust cluster (L=${L.toFixed(2)}, C=${C.toFixed(3)}, H=${Math.round(H)}deg) matches Slop B cliché.`,
    };
  }

  // Slop A: Tailwind indigo / AI violet / cobalt-purple default
  if (L >= 0.42 && L <= 0.68 && C >= 0.14 && H >= 248 && H <= 305) {
    if (lockedHue !== null && circularHueDistance(H, lockedHue) <= 26) return null;
    return {
      group: 'slop-a-indigo-purple',
      reason: `Indigo/violet cluster (L=${L.toFixed(2)}, C=${C.toFixed(3)}, H=${Math.round(H)}deg) matches Slop A AI-SaaS default.`,
    };
  }

  return null;
}

function stripCommentsPreserveNewlines(text) {
  return text
    .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
}

function lineFromIndex(text, idx) {
  let n = 1;
  for (let i = 0; i < idx && i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) n += 1;
  }
  return n;
}

function collectFiles(inputs) {
  const out = [];
  for (const p of inputs) {
    if (!fs.existsSync(p)) throw new Error(`Path not found: ${p}`);
    const st = fs.statSync(p);
    if (st.isFile()) out.push(p);
    else if (st.isDirectory()) {
      const walk = (dir) => {
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
          if (IGNORED_DIRS.has(e.name)) continue;
          const full = path.join(dir, e.name);
          if (e.isDirectory()) walk(full);
          else if (SUPPORTED_EXTS.has(path.extname(e.name).toLowerCase())) out.push(full);
        }
      };
      walk(p);
    }
  }
  return out;
}

export function checkSeedCompliance(filesWithText, lock = null, { history = [], allowSlop = false } = {}) {
  const findings = [];
  const allCombined = filesWithText.map((f) => stripCommentsPreserveNewlines(f.text)).join('\n');
  const lowerAll = allCombined.toLowerCase();

  const allowedFamilies = new Set();
  const dynamicFontMeta = new Map();
  let lockedHue = null;

  if (lock) {
    const h = Number(lock.hue ?? lock.palette?.hue);
    lockedHue = Number.isFinite(h) ? h : null;
    for (const role of ['display', 'body', 'mono']) {
      const f = lock.fontPairing?.[role];
      if (!f?.family) continue;
      allowedFamilies.add(f.family.toLowerCase());
      dynamicFontMeta.set(f.family.toLowerCase(), f);
    }
  }

  const slopFamilies = allowSlop
    ? []
    : (Array.isArray(lock?.bannedFonts) && lock.bannedFonts.length ? lock.bannedFonts : [...DEFAULT_SLOP_FAMILIES]);

  // 1. Missing locked display/body font
  if (lock?.fontPairing) {
    for (const role of ['display', 'body']) {
      const fam = lock.fontPairing[role]?.family;
      if (!fam) continue;
      const lower = fam.toLowerCase();
      if (!lowerAll.includes(lower) && !lowerAll.includes(lower.replace(/ /g, '+'))) {
        findings.push({
          file: '(project)',
          line: 1,
          severity: 'P0',
          rule: 'convergence/missing-locked-font',
          message: `Locked ${role} font "${fam}" is missing from generated code (model dropped the seed).`,
        });
      }
    }
  }

  const recentEntries = history.slice(-3);
  const recentHistoryFonts = new Set(
    recentEntries.flatMap((e) => [e?.displayFont, e?.bodyFont]).filter(Boolean).map((s) => s.toLowerCase()),
  );
  const recentBuckets = new Set(recentEntries.map((e) => e?.hueBucket).filter((b) => Number.isInteger(b)));

  for (const { file, text } of filesWithText) {
    const clean = stripCommentsPreserveNewlines(text);
    const lines = clean.split('\n');

    // 2. Overused font drift + recent history repeat
    const fontDeclRe = /font-family\s*:\s*([^;}\n]+)|fonts\.googleapis\.com\/css2\?[^"'\s>]+/gi;
    let fm;
    while ((fm = fontDeclRe.exec(clean)) !== null) {
      const seg = fm[0].toLowerCase().replace(/\+/g, ' ');
      const line = lineFromIndex(clean, fm.index);
      for (const slop of slopFamilies) {
        if (allowedFamilies.has(slop)) continue;
        const esc = slop.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp(`(?:^|["',=\\s])${esc}(?:["',&:\\s]|$)`, 'i').test(seg)) {
          findings.push({
            file, line, severity: 'P1', rule: 'convergence/slop-font',
            message: `Unseeded overused font "${slop}" detected in CSS/link.`,
          });
        }
      }
      if (!lock) {
        for (const used of recentHistoryFonts) {
          const esc = used.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          if (new RegExp(`(?:^|["',=\\s])${esc}(?:["',&:\\s]|$)`, 'i').test(seg)) {
            findings.push({
              file, line, severity: 'P1', rule: 'convergence/history-repeat',
              message: `Font "${used}" already appeared in the last 3 projects in history.`,
            });
          }
        }
      }
    }

    // 3. Dynamic faux bold/italic check straight from lock metadata (works for variable & non-variable fonts)
    if (dynamicFontMeta.size > 0) {
      const ruleRe = /([^{};]+)\{([^{}]+)\}/g;
      let rm;
      while ((rm = ruleRe.exec(clean)) !== null) {
        const selector = rm[1].trim();
        const body = rm[2];
        const line = lineFromIndex(clean, rm.index);

        let meta = null;
        const bf = body.match(/font-family\s*:\s*([^;]+)/i);
        if (bf) {
          const lv = bf[1].toLowerCase();
          if (lv.includes('--font-display')) meta = lock.fontPairing?.display || null;
          else if (lv.includes('--font-body')) meta = lock.fontPairing?.body || null;
          else if (lv.includes('--font-mono')) meta = lock.fontPairing?.mono || null;
          else {
            for (const [k, m] of dynamicFontMeta.entries()) {
              if (lv.includes(k)) { meta = m; break; }
            }
          }
        } else if (lock.fontPairing?.display && /(?:^|[\s,])(?:h1|h2|\.display|\.wordmark)(?:[\s,.:]|$)/i.test(selector)) {
          meta = lock.fontPairing.display;
        }
        if (!meta || !Array.isArray(meta.weights)) continue;

        const fw = body.match(/font-weight\s*:\s*(\d+|bold|bolder)/i);
        if (fw) {
          const w = /bold/i.test(fw[1]) ? 700 : Number(fw[1]);
          const minW = Math.min(...meta.weights);
          const maxW = Math.max(...meta.weights);
          const missingStatic = !meta.variable && !meta.weights.includes(w);
          const outOfVarRange = meta.variable && (w < minW || w > maxW);
          if (missingStatic || outOfVarRange) {
            findings.push({
              file, line, severity: 'P1', rule: 'convergence/faux-font-style',
              message: `Font "${meta.family}" (${meta.variable ? 'var ' + minW + '..' + maxW : 'static [' + meta.weights.join(', ') + ']'}) lacks weight ${w} on "${selector}".`,
            });
          }
        }
        const hasItalic = Array.isArray(meta.styles) ? meta.styles.includes('italic') : false;
        if (/font-style\s*:\s*italic/i.test(body) && !hasItalic) {
          findings.push({
            file, line, severity: 'P1', rule: 'convergence/faux-font-style',
            message: `Locked font "${meta.family}" has no native italic style; remove font-style: italic on "${selector}".`,
          });
        }
      }
    }

    // 4. Perceptual OKLCH slop clusters across #hex, oklch(), hsl(), rgb()
    if (!allowSlop) {
      const colorRe = /#[0-9a-fA-F]{6}\b|oklch\([^)]+\)|hsla?\([^)]+\)|rgba?\([^)]+\)/gi;
      let cm;
      while ((cm = colorRe.exec(clean)) !== null) {
        const token = cm[0];
        const line = lineFromIndex(clean, cm.index);
        const lineText = lines[line - 1] || '';
        const isStatusLine = /--status-|\bstatus-|error|warning|success|danger/i.test(lineText);
        if (isStatusLine) continue;
        try {
          const parsed = parseColor(token);
          if (parsed.a < 0.8) continue;
          const oklch = rgbToOklch(parsed);
          const hit = detectSlopCluster(oklch, lockedHue, isStatusLine);
          if (hit) {
            findings.push({
              file, line, severity: 'P1', rule: 'convergence/slop-hex',
              message: `Color ${token} (${hit.group}): ${hit.reason}`,
            });
          }
        } catch {
          // ignore unresolved/relative colors
        }
      }
    }

    // 5. Tailwind indigo/violet/purple utility drift
    const twRe = /\b(?:bg|text|from|via|to|border|ring)-(indigo|violet|purple)-([4-7]00)\b/g;
    let tm;
    while ((tm = twRe.exec(clean)) !== null) {
      const approxHue = tm[1] === 'indigo' ? 268 : 292;
      if (lockedHue !== null && circularHueDistance(approxHue, lockedHue) <= 28) continue;
      findings.push({
        file, line: lineFromIndex(clean, tm.index), severity: 'P1', rule: 'convergence/slop-hex',
        message: `Unseeded Tailwind cliché "${tm[0]}". Use var(--accent-fill) / var(--accent-text).`,
      });
    }

    // 6. Accent hue drift (and history hue-bucket repeat without lock)
    const accentRe = /--accent-(?:fill|text)\s*:\s*(oklch\([^)]+\)|#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)|hsla?\([^)]+\))/gi;
    let am;
    while ((am = accentRe.exec(clean)) !== null) {
      try {
        const { C, H } = rgbToOklch(parseColor(am[1]));
        if (C < 0.05) continue;
        if (lockedHue !== null && circularHueDistance(H, lockedHue) > 28) {
          findings.push({
            file, line: lineFromIndex(clean, am.index), severity: 'P0', rule: 'convergence/hue-drift',
            message: `Accent token ${am[1]} drifted to hue ${Math.round(H)}deg (locked: ${lockedHue}deg, ±28deg max).`,
          });
        } else if (!lock && recentBuckets.has(hueBucketOf(H))) {
          findings.push({
            file, line: lineFromIndex(clean, am.index), severity: 'P1', rule: 'convergence/history-repeat',
            message: `Accent hue ${Math.round(H)}deg lands in a bucket already used in the last 3 projects.`,
          });
        }
      } catch {
        // ignore unresolved var()
      }
    }

    // 7. Decorative 01/02/03 boilerplate (Slop B)
    const zeroOneCount = (clean.match(/>\s*0[1-4]\s*(?:\/|·|—|\.)?\s*</g) || []).length;
    if (zeroOneCount >= 3 && lock?.layout?.contentStructure !== 'ruled-ledger-index') {
      findings.push({
        file, line: 1, severity: 'P1', rule: 'convergence/cliche-markers',
        message: `Found ${zeroOneCount} decorative 01/02/03 markers (common Slop B cliché).`,
      });
    }
  }

  const seen = new Set();
  return findings.filter((f) => {
    const k = `${f.file}:${f.line}:${f.rule}:${f.message}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2);
  let lockPath = null;
  let historyPath = DEFAULT_HISTORY_PATH;
  let allowSlop = false;
  let json = false;
  let strict = false;
  let help = false;
  const targets = [];

  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--json') json = true;
    else if (a === '--strict') strict = true;
    else if (a === '--allow-slop') allowSlop = true;
    else if (a === '--help' || a === '-h') help = true;
    else if (a === '--lock') {
      const v = argv[++i];
      if (!v || v.startsWith('-')) { console.error('Error: --lock requires a path.'); process.exit(2); }
      lockPath = v;
    } else if (a === '--history') {
      const v = argv[++i];
      if (!v || v.startsWith('-')) { console.error('Error: --history requires a path.'); process.exit(2); }
      historyPath = v;
    } else if (a.startsWith('-')) {
      console.error(`Unknown flag: ${a}`);
      process.exit(2);
    } else {
      targets.push(a);
    }
  }

  if (help) { console.log(HELP_TEXT); process.exit(0); }
  if (!targets.length) {
    console.error('Usage: node check-seed.mjs <path...> [--lock <direction-lock.json>] [--json] [--strict]');
    process.exit(2);
  }

  try {
    const lock = lockPath ? JSON.parse(fs.readFileSync(lockPath, 'utf8')) : null;
    const history = loadHistory(historyPath);
    const files = collectFiles(targets).map((file) => ({ file, text: fs.readFileSync(file, 'utf8') }));
    const findings = checkSeedCompliance(files, lock, { history, allowSlop });
    const p0 = findings.filter((f) => f.severity === 'P0').length;
    const p1 = findings.filter((f) => f.severity === 'P1').length;
    const exitCode = p0 > 0 || (strict && p1 > 0) ? 1 : 0;

    if (json) {
      console.log(JSON.stringify({ tool: 'check-seed', version: CHECK_SEED_VERSION, summary: { p0, p1 }, findings }, null, 2));
    } else if (!findings.length) {
      console.log(`check-seed v${CHECK_SEED_VERSION}: pass (0 P0, 0 P1 across ${files.length} file${files.length === 1 ? '' : 's'})`);
    } else {
      for (const f of findings) console.log(`${f.file}:${f.line}  ${f.severity}  ${f.rule}  ${f.message}`);
      console.log(`\nSummary: ${p0} P0, ${p1} P1 (exit ${exitCode})`);
    }
    process.exit(exitCode);
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(2);
  }
}
