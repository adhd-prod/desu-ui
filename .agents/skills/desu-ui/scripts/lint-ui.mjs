#!/usr/bin/env node
/**
 * Zero-dependency static UI linter for desu-ui v1.1.0 (Node >= 18).
 * Scans HTML, CSS, SCSS, JSX, TSX, Vue, and Svelte files for high-signal,
 * low-false-positive accessibility, layout, color, motion, and EN/RU microcopy defects.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const LINT_VERSION = '1.1.0';
export const MAX_LINT_FILE_BYTES = 2 * 1024 * 1024;
const SUPPORTED_EXTS = new Set(['.html', '.htm', '.css', '.scss', '.jsx', '.tsx', '.vue', '.svelte']);
const IGNORED_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.next', '.nuxt']);

export const HELP_TEXT = `desu-ui lint-ui v${LINT_VERSION} (zero-dep static UI scanner)

Usage:
  node .agents/skills/desu-ui/scripts/lint-ui.mjs <path...> [--json] [--strict] [--help]

Options:
  --json     Emit machine-readable JSON to stdout
  --strict   Treat P1 warnings as failing exit status (exit 1)
  --help     Show this help and exit 0

Exit codes:
  0  Clean (0 P0 findings; and 0 P1 findings when --strict)
  1  Lint failures found
  2  CLI usage or missing path error

Inline suppression:
  Add "desu-allow" or "desu-allow: <rule-id>" in a comment on the same or preceding line.
`;

function lineColFromIndex(text, index) {
  const slice = text.slice(0, index);
  const lines = slice.split('\n');
  return { line: lines.length, col: lines[lines.length - 1].length + 1 };
}

function isSuppressed(lines, lineNum, ruleId) {
  const check = (idx) => {
    if (idx < 0 || idx >= lines.length) return false;
    const raw = lines[idx];
    if (!raw.includes('desu-allow')) return false;
    const specific = raw.match(/desu-allow\s*:\s*([\w/-]+)/);
    if (!specific) return true;
    return specific[1] === ruleId;
  };
  return check(lineNum - 1) || check(lineNum - 2);
}

function splitRegions(content, ext) {
  const regions = [];
  if (ext === '.css' || ext === '.scss') {
    regions.push({ kind: 'css', text: content, offset: 0 });
    return regions;
  }
  if (ext === '.jsx' || ext === '.tsx') {
    regions.push({ kind: 'markup', text: content, offset: 0 });
    regions.push({ kind: 'js', text: content, offset: 0 });
    return regions;
  }

  // .html, .htm, .vue, .svelte
  const styleRe = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  const scriptRe = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let markup = content;

  let m;
  while ((m = styleRe.exec(content)) !== null) {
    const innerStart = m.index + m[0].indexOf('>') + 1;
    regions.push({ kind: 'css', text: m[1], offset: innerStart });
    markup = markup.slice(0, m.index) + m[0].replace(/[^\n]/g, ' ') + markup.slice(m.index + m[0].length);
  }
  while ((m = scriptRe.exec(content)) !== null) {
    const innerStart = m.index + m[0].indexOf('>') + 1;
    regions.push({ kind: 'js', text: m[1], offset: innerStart });
    markup = markup.slice(0, m.index) + m[0].replace(/[^\n]/g, ' ') + markup.slice(m.index + m[0].length);
  }

  regions.push({ kind: 'markup', text: markup, offset: 0 });
  return regions;
}

function stripCssCommentsPreserveNewlines(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '));
}

function lintCssRegion(rawCss, fullText, fullLines, baseOffset, file, pushFinding) {
  const cleanCss = stripCssCommentsPreserveNewlines(rawCss);
  const hasFocusVisible = /:focus-visible\b/.test(cleanCss);
  const hasReducedMotion = /@media\s*\([^)]*prefers-reduced-motion/i.test(cleanCss);
  const hasDarkSelector = /(?:data-theme\s*=\s*["']dark["']|\.dark\b|prefers-color-scheme\s*:\s*dark)/i.test(cleanCss);
  const hasDarkColorScheme = /color-scheme\s*:[^;]*\bdark\b/i.test(cleanCss);

  // Rule block scan
  const blockRe = /([^{}@][^{}]*)\{([^{}]*)\}/g;
  let bm;
  let motionDeclCount = 0;

  while ((bm = blockRe.exec(cleanCss)) !== null) {
    const selector = bm[1].trim();
    const body = bm[2];
    const bodyStart = bm.index + bm[0].indexOf('{') + 1;

    // P0: a11y/outline-none
    const outlineMatch = body.match(/\boutline\s*:\s*(?:none|0(?:px)?)\b/i);
    if (outlineMatch && !/:focus-visible\b/.test(selector)) {
      const hasReplacement = /(?:box-shadow|border-color|ring)\s*:/i.test(body);
      if (!hasReplacement && !hasFocusVisible) {
        const idx = baseOffset + bodyStart + outlineMatch.index;
        pushFinding('P0', 'a11y/outline-none', idx, 'Removes focus outline without a :focus-visible replacement.');
      }
    }

    // P1: motion/transition-all
    const transAll = body.match(/\btransition(?:-property)?\s*:[^;]*\ball\b/i);
    if (transAll) {
      pushFinding('P1', 'motion/transition-all', baseOffset + bodyStart + transAll.index, 'Avoid "transition: all"; animate explicit properties (opacity, transform, color).');
    }

    // P1: motion/ease-in (excluding ease-in-out and exit classes)
    const easeIn = body.match(/\b(?:transition|animation)(?:-timing-function)?\s*:[^;]*\bease-in\b(?!-out)/i);
    if (easeIn && !/\.(?:exit|leave|closing)\b/i.test(selector)) {
      pushFinding('P1', 'motion/ease-in', baseOffset + bodyStart + easeIn.index, 'Avoid ease-in on UI transitions; use ease-out or spring deceleration.');
    }

    if (/\b(?:transition|animation)\s*:\s*(?!none\b|0s\b)/i.test(body)) {
      motionDeclCount += 1;
    }

    // P1: layout/vh-without-svh
    const vhMatch = body.match(/\b(?:min-|max-)?height\s*:\s*[^;]*\b100vh\b/i);
    if (vhMatch && !/\b100(?:svh|dvh)\b/i.test(body)) {
      pushFinding('P1', 'layout/vh-without-svh', baseOffset + bodyStart + vhMatch.index, 'Use 100svh/100dvh alongside or instead of 100vh for mobile viewport safety.');
    }

    // P1: color/pure-black-white
    const pureRe = /(?:color|background(?:-color)?|border(?:-color)?)\s*:\s*[^;]*(#000000(?![0-9a-fA-F])|#000(?![0-9a-fA-F])|#ffffff(?![0-9a-fA-F])|#fff(?![0-9a-fA-F])|rgb\(\s*0\s*,\s*0\s*,\s*0\s*\)|rgb\(\s*255\s*,\s*255\s*,\s*255\s*\))/gi;
    let pm;
    while ((pm = pureRe.exec(body)) !== null) {
      const idx = baseOffset + bodyStart + pm.index;
      const { line } = lineColFromIndex(fullText, idx);
      const lineText = (fullLines[line - 1] || '') + ' ' + (fullLines[line - 2] || '');
      if (/\b(?:OLED|cutout)\b/i.test(lineText)) continue;
      pushFinding('P1', 'color/pure-black-white', idx, `Avoid pure ${pm[1]}; prefer tinted OKLCH neutral tokens (or mark OLED/cutout).`);
    }
  }

  // P1: color/dark-missing-color-scheme
  if (hasDarkSelector && !hasDarkColorScheme) {
    const dm = cleanCss.match(/(?:data-theme\s*=\s*["']dark["']|\.dark\b|prefers-color-scheme\s*:\s*dark)/i);
    pushFinding('P1', 'color/dark-missing-color-scheme', baseOffset + (dm ? dm.index : 0), 'Dark theme rules detected without "color-scheme: dark".');
  }

  // P1: motion/missing-reduced-motion
  if ((motionDeclCount >= 2 || /@keyframes\b/i.test(cleanCss)) && !hasReducedMotion) {
    const mm = cleanCss.match(/@keyframes\b|\b(?:transition|animation)\s*:/i);
    pushFinding('P1', 'motion/missing-reduced-motion', baseOffset + (mm ? mm.index : 0), 'Animations/transitions declared without @media (prefers-reduced-motion: reduce).');
  }
}

function lintMarkupRegion(markup, fullText, baseOffset, rawCssAll, pushFinding) {
  // P0: a11y/viewport-lock
  const metaRe = /<meta\b[^>]*name\s*=\s*["']viewport["'][^>]*>/gi;
  let m;
  while ((m = metaRe.exec(markup)) !== null) {
    if (/user-scalable\s*=\s*(?:no|0)|maximum-scale\s*=\s*1(?:\.0+)?\b/i.test(m[0])) {
      pushFinding('P0', 'a11y/viewport-lock', baseOffset + m.index, 'Viewport meta disables pinch zoom (user-scalable=no or maximum-scale=1).');
    }
  }

  // P0: a11y/clickable-non-interactive
  const clickRe = /<(div|span|li|p|section|article)\b([^>]*\b(?:onclick|onClick|@click|v-on:click|on:click)\s*=[^>]*)>/gi;
  while ((m = clickRe.exec(markup)) !== null) {
    const attrs = m[2];
    const hasRole = /\brole\s*=\s*["'](?:button|link|tab|menuitem|checkbox|radio|switch)["']/i.test(attrs);
    const hasTab = /\btabindex\s*=|\btabIndex\s*=/i.test(attrs);
    if (!hasRole || !hasTab) {
      pushFinding('P0', 'a11y/clickable-non-interactive', baseOffset + m.index, `Clickable <${m[1]}> lacks accessible role and tabindex; use <button> or <a>.`);
    }
  }

  // P0: a11y/img-alt
  const imgRe = /<img\b([^>]*)>/gi;
  while ((m = imgRe.exec(markup)) !== null) {
    const attrs = m[1];
    if (!/\balt\s*=/i.test(attrs) && !/\baria-hidden\s*=\s*["']true["']/i.test(attrs) && !/\brole\s*=\s*["'](?:presentation|none)["']/i.test(attrs)) {
      pushFinding('P0', 'a11y/img-alt', baseOffset + m.index, '<img> element is missing an alt attribute.');
    }
  }

  // P0: a11y/icon-button-label & P1: copy/microcopy-en (trailing period on short button)
  const btnRe = /<button\b([^>]*)>([\s\S]*?)<\/button>/gi;
  while ((m = btnRe.exec(markup)) !== null) {
    const attrs = m[1];
    const inner = m[2];
    const textOnly = inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const hasIcon = /<(?:svg|i|img)\b/i.test(inner) || /^[×✕✖☰⋮⋯→←↑↓+-]$/.test(textOnly);
    const hasLabel = /\b(?:aria-label|aria-labelledby|title)\s*=/i.test(attrs);

    if ((!textOnly || /^[×✕✖☰⋮⋯→←↑↓+-]$/.test(textOnly)) && hasIcon && !hasLabel) {
      pushFinding('P0', 'a11y/icon-button-label', baseOffset + m.index, 'Icon-only <button> requires aria-label or aria-labelledby.');
    }

    if (/\bdisabled\b/i.test(attrs) && !/\b(?:title|aria-describedby|data-disabled-reason)\s*=/i.test(attrs)) {
      pushFinding('P1', 'a11y/button-type-or-disabled', baseOffset + m.index, 'Disabled <button> lacks explanation (title, aria-describedby, or data-disabled-reason).');
    }

    if (textOnly && textOnly.length <= 32 && textOnly.split(/\s+/).length <= 4 && /\.$/.test(textOnly) && !/\.\.\.$/.test(textOnly)) {
      pushFinding('P1', 'copy/microcopy-en', baseOffset + m.index, `Short button label "${textOnly}" should not end with a trailing period.`);
    }
  }

  // P1: <button> inside <form> missing type=
  const formRe = /<form\b[^>]*>([\s\S]*?)<\/form>/gi;
  while ((m = formRe.exec(markup)) !== null) {
    const formInner = m[1];
    const innerOffset = m.index + m[0].indexOf('>') + 1;
    const fBtnRe = /<button\b([^>]*)>/gi;
    let bm;
    while ((bm = fBtnRe.exec(formInner)) !== null) {
      if (!/\btype\s*=/i.test(bm[1])) {
        pushFinding('P1', 'a11y/button-type-or-disabled', baseOffset + innerOffset + bm.index, '<button> inside <form> should explicitly specify type="button" or type="submit".');
      }
    }
  }

  // P1: layout/nested-bordered-cards (stack depth >= 3 for card/panel/box/tile/bordered classes)
  const tagRe = /<(\/?)(div|section|article|aside|main)\b([^>]*)>/gi;
  const stack = [];
  let maxCardReported = false;
  while ((m = tagRe.exec(markup)) !== null) {
    const isClose = m[1] === '/';
    const tag = m[2].toLowerCase();
    const attrs = m[3] || '';
    if (isClose) {
      for (let i = stack.length - 1; i >= 0; i -= 1) {
        if (stack[i].tag === tag) {
          stack.splice(i);
          break;
        }
      }
    } else if (!attrs.trim().endsWith('/')) {
      const isCardLike = /\bclass(?:Name)?\s*=\s*["'][^"']*\b(?:card|panel|box|tile|bordered)\b/i.test(attrs) || /\bstyle\s*=\s*["'][^"']*\bborder\s*:/i.test(attrs);
      stack.push({ tag, isCardLike });
      const depth = stack.filter((s) => s.isCardLike).length;
      if (depth >= 3 && !maxCardReported) {
        maxCardReported = true;
        pushFinding('P1', 'layout/nested-bordered-cards', baseOffset + m.index, `Nested bordered card/panel depth is ${depth} (max allowed: 2 surface layers).`);
      }
    }
  }

  // P1: color/rainbow-pills (>= 4 distinct hue pill/tag/badge classes in one container)
  const containerRe = /<(?:div|ul|section)\b([^>]*)>([\s\S]*?)<\/(?:div|ul|section)>/gi;
  while ((m = containerRe.exec(markup)) !== null) {
    const inner = m[2];
    const hueMatches = [...inner.matchAll(/\b(?:pill|badge|tag|chip)-(red|rose|pink|orange|amber|yellow|green|emerald|teal|cyan|blue|indigo|violet|purple)\b/gi)];
    const uniqueHues = new Set(hueMatches.map((h) => h[1].toLowerCase()));
    if (uniqueHues.size >= 4) {
      pushFinding('P1', 'color/rainbow-pills', baseOffset + m.index, `Container has ${uniqueHues.size} distinct chromatic pill/tag hues (max recommended: <= 3).`);
    }
  }

  // P1: radius/mixed-controls (pill class/style alongside rect class/style in same toolbar/actions group)
  const toolbarRe = /<(?:div|nav|section)\b[^>]*class(?:Name)?\s*=\s*["'][^"']*\b(?:toolbar|actions|btn-group|filters|controls)\b[^"']*["'][^>]*>([\s\S]*?)<\/(?:div|nav|section)>/gi;
  while ((m = toolbarRe.exec(markup)) !== null) {
    const inner = m[1];
    const classes = [...inner.matchAll(/class(?:Name)?\s*=\s*["']([^"']+)["']/gi)].flatMap((c) => c[1].split(/\s+/));
    let hasPill = false;
    let hasRect = false;
    for (const cls of classes) {
      if (/(?:rounded-full|pill)/i.test(cls)) hasPill = true;
      if (/(?:rounded-sm|rounded-md|rect)/i.test(cls)) hasRect = true;
      const cssRule = rawCssAll.match(new RegExp(`\\.${cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b[^{]*\\{([^}]*)\\}`, 'i'));
      if (cssRule) {
        const r = cssRule[1].match(/border-radius\s*:\s*(\d+)px/i);
        if (r) {
          const px = Number(r[1]);
          if (px >= 999) hasPill = true;
          else if (px >= 4 && px <= 10) hasRect = true;
        }
      }
    }
    if (hasPill && hasRect) {
      pushFinding('P1', 'radius/mixed-controls', baseOffset + m.index, 'Mixed border-radius personalities (full pill alongside 4-10px rect) inside one control bar.');
    }
  }

  // Visible text checks (strip tags, ignore comments)
  const textRunsRe = />([^<]+)</g;
  while ((m = textRunsRe.exec(markup)) !== null) {
    const txt = m[1];
    if (!txt.trim()) continue;
    const runOffset = baseOffset + m.index + 1;

    // P0: i18n/ru-pluralization (mismatched static RU counts)
    const badRuPlural = txt.match(/(?:(?:\b(?:1|21|31)\s+(?:лайков|комментариев|ответов|постов|файлов|дней))|(?:\b(?:2|3|4|22|23|24)\s+(?:лайков|комментариев|ответов|постов|файлов|дней)))(?![А-Яа-яЁё])/iu);
    if (badRuPlural) {
      pushFinding('P0', 'i18n/ru-pluralization', runOffset + badRuPlural.index, `Broken Russian pluralization "${badRuPlural[0]}"; use Intl.PluralRules('ru').`);
    }

    // P1: copy/microcopy-en
    const badEn = txt.match(/\b(?:Oops|Whoops|Sorry!|Uh-oh|Click here)\b/i);
    if (badEn) {
      pushFinding('P1', 'copy/microcopy-en', runOffset + badEn.index, `Avoid generic/blaming UI microcopy "${badEn[0]}".`);
    }

    // P1: copy/microcopy-ru (канцелярит)
    const badRu = txt.match(/(?<![А-Яа-яЁё])(?:осуществить|осуществляет|осуществляется|данный|данная|данное|данного|данные|является|являются|в целях|произвести|функционал)(?![А-Яа-яЁё])/iu);
    if (badRu) {
      pushFinding('P1', 'copy/microcopy-ru', runOffset + badRu.index, `Avoid Russian bureaucratic phrasing (канцелярит) "${badRu[0]}".`);
    }
  }
}

function lintJsRegion(jsText, fullText, baseOffset, pushFinding) {
  const hasIntlPlural = /Intl\.PluralRules|pluralRu|declOfNum/.test(fullText);
  if (!hasIntlPlural) {
    const naiveRu = jsText.match(/\b(?:n|count)\s*===?\s*1\s*\?[^\n]*(?:лайк|комментар|ответ|пост|файл|дн)/i);
    if (naiveRu) {
      pushFinding('P0', 'i18n/ru-pluralization', baseOffset + naiveRu.index, 'Binary ternary pluralization breaks Russian 3-form grammar; use Intl.PluralRules("ru").');
    }
  }
}

export function lintText(content, filePath = 'input.html') {
  const normalized = content.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const ext = path.extname(filePath).toLowerCase() || '.html';
  const regions = splitRegions(normalized, ext);
  const rawCssAll = regions.filter((r) => r.kind === 'css').map((r) => r.text).join('\n');

  const findings = [];
  const seen = new Set();

  const pushFinding = (severity, rule, index, message) => {
    const { line, col } = lineColFromIndex(normalized, index);
    if (isSuppressed(lines, line, rule)) return;
    const dedupeKey = `${rule}:${line}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    findings.push({
      file: filePath,
      line,
      col,
      severity,
      rule,
      message,
      excerpt: (lines[line - 1] || '').trim().slice(0, 120),
    });
  };

  for (const r of regions) {
    if (r.kind === 'css') {
      lintCssRegion(r.text, normalized, lines, r.offset, filePath, pushFinding);
    } else if (r.kind === 'markup') {
      lintMarkupRegion(r.text, normalized, r.offset, rawCssAll, pushFinding);
    } else if (r.kind === 'js') {
      lintJsRegion(r.text, normalized, r.offset, pushFinding);
    }
  }

  findings.sort((a, b) => (a.severity === b.severity ? a.line - b.line : a.severity === 'P0' ? -1 : 1));
  return findings;
}

function collectFiles(inputs) {
  const files = [];
  for (const rawInput of inputs) {
    if (!fs.existsSync(rawInput)) {
      throw new Error(`Path not found: ${rawInput}`);
    }
    const stat = fs.statSync(rawInput);
    if (stat.isFile()) {
      files.push(rawInput);
    } else if (stat.isDirectory()) {
      const walk = (dir) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          if (IGNORED_DIRS.has(entry.name)) continue;
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) walk(full);
          else if (SUPPORTED_EXTS.has(path.extname(entry.name).toLowerCase())) files.push(full);
        }
      };
      walk(rawInput);
    }
  }
  return files;
}

export function lintFiles(inputs, { strict = false } = {}) {
  const files = collectFiles(inputs);
  const findings = [];
  for (const f of files) {
    const st = fs.statSync(f);
    if (st.size > MAX_LINT_FILE_BYTES) throw new Error(`File exceeds ${MAX_LINT_FILE_BYTES} bytes limit: ${f}`);
    const content = fs.readFileSync(f, 'utf8');
    findings.push(...lintText(content, f));
  }
  const p0 = findings.filter((f) => f.severity === 'P0').length;
  const p1 = findings.filter((f) => f.severity === 'P1').length;
  const exitCode = p0 > 0 || (strict && p1 > 0) ? 1 : 0;
  return {
    tool: 'lint-ui',
    version: LINT_VERSION,
    strict,
    filesScanned: files.length,
    summary: { p0, p1 },
    findings,
    exitCode,
  };
}

function formatHuman(report) {
  if (report.findings.length === 0) {
    return `lint-ui v${report.version}: pass (0 P0, 0 P1 across ${report.filesScanned} file${report.filesScanned === 1 ? '' : 's'})`;
  }
  const byFile = new Map();
  for (const f of report.findings) {
    if (!byFile.has(f.file)) byFile.set(f.file, []);
    byFile.get(f.file).push(f);
  }
  const out = [];
  for (const [file, items] of byFile.entries()) {
    out.push(file);
    for (const item of items) {
      out.push(`  ${item.severity} ${item.line}:${item.col}  ${item.rule}  ${item.message}`);
    }
  }
  out.push('');
  out.push(`Summary: ${report.summary.p0} P0, ${report.summary.p1} P1 across ${report.filesScanned} file${report.filesScanned === 1 ? '' : 's'} (exit ${report.exitCode})`);
  return out.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2);
  let json = false;
  let strict = false;
  let help = false;
  const paths = [];

  for (const arg of argv) {
    if (arg === '--json') json = true;
    else if (arg === '--strict') strict = true;
    else if (arg === '--help' || arg === '-h') help = true;
    else if (arg.startsWith('-')) {
      console.error(`Unknown flag: ${arg}`);
      process.exit(2);
    } else {
      paths.push(arg);
    }
  }

  if (help) {
    console.log(HELP_TEXT);
    process.exit(0);
  }
  if (paths.length === 0) {
    console.error('Usage: node lint-ui.mjs <path...> [--json] [--strict] [--help]');
    process.exit(2);
  }

  try {
    const report = lintFiles(paths, { strict });
    if (json) {
      const { exitCode, ...jsonBody } = report;
      console.log(JSON.stringify(jsonBody, null, 2));
      process.exit(exitCode);
    } else {
      console.log(formatHuman(report));
      process.exit(report.exitCode);
    }
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(2);
  }
}
