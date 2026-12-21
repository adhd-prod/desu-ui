#!/usr/bin/env node
/**
 * Zero-dependency static UI linter for desu-ui v1.1.1 (Node >= 18).
 * Scans HTML, CSS, SCSS, JSX, TSX, Vue, and Svelte files for high-signal,
 * low-false-positive accessibility, layout, color, motion, and EN/RU microcopy defects.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { applyDesignExceptions, loadDesignExceptions } from './design-memory.mjs';

export const LINT_VERSION = '1.1.2';
export const MAX_LINT_FILE_BYTES = 2 * 1024 * 1024;
const SUPPORTED_EXTS = new Set(['.html', '.htm', '.css', '.scss', '.jsx', '.tsx', '.vue', '.svelte']);
const IGNORED_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.next', '.nuxt']);
const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link',
  'meta', 'param', 'source', 'track', 'wbr',
]);

export const HELP_TEXT = `desu-ui lint-ui v${LINT_VERSION} (zero-dep static UI scanner)

Usage:
  node .agents/skills/desu-ui/scripts/lint-ui.mjs <path...> [--json] [--strict] [--design-md <path>] [--help]

Options:
  --json              Emit machine-readable JSON to stdout
  --strict            Treat P1 warnings as failing exit status (exit 1)
  --design-md <path>  Apply ratified P1/P2 exceptions from DESIGN.md (never suppresses P0)
  --help              Show this help and exit 0

Exit codes:
  0  Clean (0 P0 findings; and 0 P1 findings when --strict)
  1  Lint failures found
  2  CLI usage, missing path, or unreadable DESIGN.md error

Inline suppression:
  Add "desu-allow" or "desu-allow: <rule-id>" inside a comment on the same or preceding line.
`;

function lineColFromIndex(text, index) {
  const slice = text.slice(0, index);
  const lines = slice.split('\n');
  return { line: lines.length, col: lines[lines.length - 1].length + 1 };
}

/**
 * Extract comment tokens (with 1-based startLine..endLine) so desu-allow only works inside comments.
 */
function extractComments(content, ext) {
  const comments = [];
  const lineOf = (idx) => {
    let n = 1;
    for (let i = 0; i < idx && i < content.length; i += 1) {
      if (content.charCodeAt(i) === 10) n += 1;
    }
    return n;
  };
  const push = (start, end, text) => {
    comments.push({ startLine: lineOf(start), endLine: lineOf(end), text });
  };

  const isCssOnly = ext === '.css' || ext === '.scss';
  let i = 0;
  const len = content.length;
  let inQuote = '';

  while (i < len) {
    const ch = content[i];
    const next = content[i + 1];

    if (inQuote) {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === inQuote) inQuote = '';
      i += 1;
      continue;
    }

    // HTML comment <!-- ... -->
    if (!isCssOnly && ch === '<' && content.startsWith('<!--', i)) {
      const end = content.indexOf('-->', i + 4);
      const stop = end === -1 ? len : end + 3;
      push(i, stop - 1, content.slice(i + 4, end === -1 ? len : end));
      i = stop;
      continue;
    }

    // JSX comment {/* ... */}
    if (!isCssOnly && ch === '{' && content.startsWith('{/*', i)) {
      const end = content.indexOf('*/}', i + 3);
      const stop = end === -1 ? len : end + 3;
      push(i, stop - 1, content.slice(i + 3, end === -1 ? len : end));
      i = stop;
      continue;
    }

    // Block comment /* ... */
    if (ch === '/' && next === '*') {
      const end = content.indexOf('*/', i + 2);
      const stop = end === -1 ? len : end + 2;
      push(i, stop - 1, content.slice(i + 2, end === -1 ? len : end));
      i = stop;
      continue;
    }

    // Line comment // ... (safe for JS/CSS/SCSS; ignore http:// or https://)
    if (ch === '/' && next === '/' && content[i - 1] !== ':') {
      const end = content.indexOf('\n', i + 2);
      const stop = end === -1 ? len : end;
      push(i, stop, content.slice(i + 2, stop));
      i = stop;
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      inQuote = ch;
    }
    i += 1;
  }

  return comments;
}

function isSuppressed(comments, lineNum, ruleId) {
  for (const c of comments) {
    if (!(lineNum >= c.startLine && lineNum <= c.endLine) && !(lineNum - 1 >= c.startLine && lineNum - 1 <= c.endLine)) {
      continue;
    }
    if (!c.text.includes('desu-allow')) continue;
    const specific = c.text.match(/desu-allow\s*:\s*([\w/-]+)/);
    if (!specific) return true;
    if (specific[1] === ruleId) return true;
  }
  return false;
}

/**
 * Quote- and brace-aware markup tag tokenizer supporting HTML, Vue, Svelte, JSX, and TSX.
 * Handles arrow functions (onClick={() => fn()}), template strings, comments, and generic tags.
 */
function tokenizeMarkup(markup, { isJsx = false } = {}) {
  const tokens = [];
  const len = markup.length;
  let i = 0;

  while (i < len) {
    const ch = markup[i];

    // Skip HTML comments
    if (ch === '<' && markup.startsWith('<!--', i)) {
      const end = markup.indexOf('-->', i + 4);
      i = end === -1 ? len : end + 3;
      continue;
    }

    // Skip JSX comments {/* ... */}
    if (isJsx && ch === '{' && markup.startsWith('{/*', i)) {
      const end = markup.indexOf('*/}', i + 3);
      i = end === -1 ? len : end + 3;
      continue;
    }

    if (ch === '<') {
      // Closing tag </name...>
      if (markup[i + 1] === '/') {
        const nameMatch = markup.slice(i + 2).match(/^([A-Za-z][A-Za-z0-9_.:-]*)/);
        if (nameMatch) {
          const end = markup.indexOf('>', i + 2 + nameMatch[1].length);
          if (end !== -1) {
            tokens.push({
              kind: 'tag',
              name: nameMatch[1],
              lower: nameMatch[1].toLowerCase(),
              isClose: true,
              isSelfClose: false,
              attrs: '',
              start: i,
              end: end + 1,
              innerStart: end + 1,
            });
            i = end + 1;
            continue;
          }
        }
        i += 1;
        continue;
      }

      // Opening tag <name ...>
      const nameMatch = markup.slice(i + 1).match(/^([A-Za-z][A-Za-z0-9_.:-]*)/);
      if (nameMatch) {
        const name = nameMatch[1];
        let j = i + 1 + name.length;

        // Skip TypeScript generic args on JSX components: <List<Item> ...>
        if (isJsx && markup[j] === '<') {
          let gDepth = 0;
          while (j < len) {
            if (markup[j] === '<') gDepth += 1;
            else if (markup[j] === '>') {
              gDepth -= 1;
              if (gDepth === 0) {
                j += 1;
                break;
              }
            }
            j += 1;
          }
        }

        // Next character after tag name must be whitespace, '/', or '>'
        const afterName = markup[j];
        if (afterName === ' ' || afterName === '\t' || afterName === '\n' || afterName === '\r' || afterName === '/' || afterName === '>') {
          const attrsStart = j;
          let quote = '';
          let braceDepth = 0;
          let closed = false;

          while (j < len) {
            const c = markup[j];
            if (quote) {
              if (c === '\\') {
                j += 2;
                continue;
              }
              if (c === quote) quote = '';
              j += 1;
              continue;
            }
            if (c === '/' && markup[j + 1] === '*') {
              const endC = markup.indexOf('*/', j + 2);
              j = endC === -1 ? len : endC + 2;
              continue;
            }
            if (c === '"' || c === "'" || c === '`') {
              quote = c;
              j += 1;
              continue;
            }
            if (c === '{') {
              braceDepth += 1;
              j += 1;
              continue;
            }
            if (c === '}' && braceDepth > 0) {
              braceDepth -= 1;
              j += 1;
              continue;
            }
            if (c === '>' && braceDepth === 0) {
              closed = true;
              break;
            }
            j += 1;
          }

          if (closed) {
            const rawAttrs = markup.slice(attrsStart, j);
            const trimmedAttrs = rawAttrs.trimEnd();
            const isSelfClose = trimmedAttrs.endsWith('/') || VOID_TAGS.has(name.toLowerCase());
            const attrs = trimmedAttrs.endsWith('/') ? trimmedAttrs.slice(0, -1) : rawAttrs;
            tokens.push({
              kind: 'tag',
              name,
              lower: name.toLowerCase(),
              isClose: false,
              isSelfClose,
              attrs,
              start: i,
              end: j + 1,
              innerStart: j + 1,
            });
            i = j + 1;
            continue;
          }
        }
      }
    }

    i += 1;
  }

  return tokens;
}

/**
 * Pair opening tokens with matching balanced closing tokens using a stack.
 */
function buildElementPairs(tokens) {
  const stack = [];
  const pairs = [];
  for (let idx = 0; idx < tokens.length; idx += 1) {
    const t = tokens[idx];
    if (t.isClose) {
      for (let s = stack.length - 1; s >= 0; s -= 1) {
        if (stack[s].token.lower === t.lower) {
          const open = stack.splice(s, 1)[0];
          pairs.push({ open: open.token, close: t, openIdx: open.idx, closeIdx: idx });
          // Abandon any unclosed tags nested inside
          stack.length = s;
          break;
        }
      }
    } else if (!t.isSelfClose) {
      stack.push({ token: t, idx });
    }
  }
  return pairs;
}

function splitRegions(content, ext) {
  const regions = [];
  if (ext === '.css' || ext === '.scss') {
    regions.push({ kind: 'css', text: content, offset: 0 });
    return regions;
  }
  if (ext === '.jsx' || ext === '.tsx' || ext === '.js' || ext === '.ts') {
    if (ext === '.jsx' || ext === '.tsx') {
      regions.push({ kind: 'markup', text: content, offset: 0, isJsx: true });
    }
    regions.push({ kind: 'js', text: content, offset: 0 });
    // Extract CSS-like backtick template literals (e.g., const STYLES = `...`, css`...`, styled.*`...`)
    const cssPropRe = /\b(?:outline|transition|animation|color|background|border|height|min-height|color-scheme)\s*:/i;
    let i = 0;
    const len = content.length;
    while (i < len) {
      const ch = content[i];
      if (ch === "'" || ch === '"') {
        const q = ch;
        i += 1;
        while (i < len) {
          if (content[i] === '\\') i += 2;
          else if (content[i] === q) {
            i += 1;
            break;
          } else i += 1;
        }
        continue;
      }
      if (ch === '/' && content[i + 1] === '*') {
        const endC = content.indexOf('*/', i + 2);
        i = endC === -1 ? len : endC + 2;
        continue;
      }
      if (ch === '/' && content[i + 1] === '/' && content[i - 1] !== ':') {
        const endL = content.indexOf('\n', i + 2);
        i = endL === -1 ? len : endL + 1;
        continue;
      }
      if (ch === '`') {
        const innerStart = i + 1;
        let j = innerStart;
        while (j < len) {
          if (content[j] === '\\') {
            j += 2;
            continue;
          }
          if (content[j] === '`') break;
          j += 1;
        }
        if (j < len) {
          const inner = content.slice(innerStart, j);
          if (inner.includes('{') && inner.includes('}') && cssPropRe.test(inner)) {
            regions.push({ kind: 'css', text: inner, offset: innerStart });
          }
        }
        i = j + 1;
        continue;
      }
      i += 1;
    }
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

  regions.push({ kind: 'markup', text: markup, offset: 0, isJsx: false });
  return regions;
}

function stripCssCommentsPreserveNewlines(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '));
}

/**
 * Parse CSS rule blocks respecting nested braces (@media, @supports, @layer).
 */
function parseCssRules(cleanCss) {
  const rules = [];

  const walk = (start, end) => {
    let i = start;
    let headerStart = start;

    while (i < end) {
      const ch = cleanCss[i];
      if (ch === '"' || ch === "'") {
        const q = ch;
        i += 1;
        while (i < end) {
          if (cleanCss[i] === '\\') i += 2;
          else if (cleanCss[i] === q) {
            i += 1;
            break;
          } else i += 1;
        }
        continue;
      }

      if (ch === ';') {
        headerStart = i + 1;
        i += 1;
        continue;
      }

      if (ch === '{') {
        const header = cleanCss.slice(headerStart, i).trim();
        let depth = 1;
        let j = i + 1;
        while (j < end && depth > 0) {
          if (cleanCss[j] === '"' || cleanCss[j] === "'") {
            const q = cleanCss[j];
            j += 1;
            while (j < end) {
              if (cleanCss[j] === '\\') j += 2;
              else if (cleanCss[j] === q) {
                j += 1;
                break;
              } else j += 1;
            }
            continue;
          }
          if (cleanCss[j] === '{') depth += 1;
          else if (cleanCss[j] === '}') depth -= 1;
          j += 1;
        }
        const bodyStart = i + 1;
        const bodyEnd = j - 1;
        if (header.startsWith('@')) {
          if (/^@(?:media|supports|layer|container|scope)\b/i.test(header)) {
            walk(bodyStart, bodyEnd);
          }
        } else if (header) {
          rules.push({
            selector: header,
            selectors: splitSelectors(header),
            body: cleanCss.slice(bodyStart, bodyEnd),
            bodyStart,
          });
        }
        i = j;
        headerStart = j;
        continue;
      }

      i += 1;
    }
  };

  walk(0, cleanCss.length);
  return rules;
}

function splitSelectors(selectorList) {
  const parts = [];
  let cur = '';
  let paren = 0;
  let bracket = 0;
  for (let i = 0; i < selectorList.length; i += 1) {
    const ch = selectorList[i];
    if (ch === '(') paren += 1;
    else if (ch === ')' && paren > 0) paren -= 1;
    else if (ch === '[') bracket += 1;
    else if (ch === ']' && bracket > 0) bracket -= 1;
    else if (ch === ',' && paren === 0 && bracket === 0) {
      if (cur.trim()) parts.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function baseSelectorForFocus(sel) {
  return sel
    .replace(/:(?:focus-visible|focus-within|focus|hover|active|visited)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim() || '*';
}

function lintCssRegion(rawCss, fullText, fullLines, baseOffset, pushFinding) {
  const cleanCss = stripCssCommentsPreserveNewlines(rawCss);
  const rules = parseCssRules(cleanCss);

  // Collect normalized base selectors that explicitly provide :focus-visible
  const focusVisibleBases = new Set();
  for (const r of rules) {
    for (const s of r.selectors) {
      if (/:focus-visible\b/i.test(s)) {
        focusVisibleBases.add(baseSelectorForFocus(s));
      }
    }
  }

  const hasReducedMotion = /@media\s*\([^)]*prefers-reduced-motion/i.test(cleanCss);
  const hasDarkSelector = /(?:data-theme\s*=\s*["']dark["']|\.dark\b|prefers-color-scheme\s*:\s*dark)/i.test(cleanCss);
  const hasDarkColorScheme = /color-scheme\s*:[^;]*\bdark\b/i.test(cleanCss);
  let motionDeclCount = 0;

  // CSS Color 4 space syntax + legacy comma syntax for pure black / pure white
  const pureRe = /(?:color|background(?:-color)?|border(?:-color)?)\s*:\s*[^;]*(#000000(?![0-9a-fA-F])|#000(?![0-9a-fA-F])|#ffffff(?![0-9a-fA-F])|#fff(?![0-9a-fA-F])|rgba?\(\s*0\s*(?:,\s*|\s+)0\s*(?:,\s*|\s+)0(?:\s*(?:,|\/)\s*[0-9.]+%?)?\s*\)|rgba?\(\s*255\s*(?:,\s*|\s+)255\s*(?:,\s*|\s+)255(?:\s*(?:,|\/)\s*[0-9.]+%?)?\s*\))/gi;

  for (const rule of rules) {
    const { selector, selectors, body, bodyStart } = rule;

    // P0: a11y/outline-none (scoped per base selector — unrelated :focus-visible never blinds this!)
    const outlineMatch = body.match(/\boutline\s*:\s*(?:none|0(?:px)?)\b/i);
    if (outlineMatch && !/:focus-visible\b/i.test(selector)) {
      const hasReplacement = /(?:box-shadow|border-color|ring)\s*:/i.test(body);
      if (!hasReplacement) {
        const covered = selectors.every((s) => focusVisibleBases.has(baseSelectorForFocus(s)));
        if (!covered) {
          const idx = baseOffset + bodyStart + outlineMatch.index;
          pushFinding('P0', 'a11y/outline-none', idx, 'Removes focus outline without a matching :focus-visible replacement.');
        }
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

    // P1: color/pure-black-white (skip low-alpha translucent scrims < 0.85)
    pureRe.lastIndex = 0;
    let pm;
    while ((pm = pureRe.exec(body)) !== null) {
      const token = pm[1];
      const alphaMatch = token.match(/(?:,|\/)\s*([0-9.]+)(%?)\s*\)$/);
      if (alphaMatch) {
        const aVal = alphaMatch[2] === '%' ? Number(alphaMatch[1]) / 100 : Number(alphaMatch[1]);
        if (Number.isFinite(aVal) && aVal < 0.85) continue;
      }
      const idx = baseOffset + bodyStart + pm.index;
      const { line } = lineColFromIndex(fullText, idx);
      const lineText = (fullLines[line - 1] || '') + ' ' + (fullLines[line - 2] || '');
      if (/\b(?:OLED|cutout)\b/i.test(lineText)) continue;
      pushFinding('P1', 'color/pure-black-white', idx, `Avoid pure ${token}; prefer tinted OKLCH neutral tokens (or mark OLED/cutout).`);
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

// 25+ common Russian UI nouns: [nomSingForms, genSingForms, genPlurForms]
const RU_NOUNS = [
  [['лайк'], ['лайка'], ['лайков']],
  [['комментарий'], ['комментария'], ['комментариев']],
  [['ответ'], ['ответа'], ['ответов']],
  [['пост'], ['поста'], ['постов']],
  [['файл'], ['файла'], ['файлов']],
  [['день'], ['дня'], ['дней']],
  [['уведомление'], ['уведомления'], ['уведомлений']],
  [['участник'], ['участника'], ['участников']],
  [['пользователь'], ['пользователя'], ['пользователей']],
  [['заказ'], ['заказа'], ['заказов']],
  [['товар'], ['товара'], ['товаров']],
  [['час'], ['часа'], ['часов']],
  [['минута', 'минуту'], ['минуты'], ['минут']],
  [['секунда', 'секунду'], ['секунды'], ['секунд']],
  [['проект'], ['проекта'], ['проектов']],
  [['задача', 'задачу'], ['задачи'], ['задач']],
  [['строка', 'строку'], ['строки'], ['строк']],
  [['запись'], ['записи'], ['записей']],
  [['голос'], ['голоса'], ['голосов']],
  [['ошибка', 'ошибку'], ['ошибки'], ['ошибок']],
  [['балл'], ['балла'], ['баллов']],
  [['символ'], ['символа'], ['символов']],
  [['элемент'], ['элемента'], ['элементов']],
  [['просмотр'], ['просмотра'], ['просмотров']],
  [['шаг'], ['шага'], ['шагов']],
];

const RU_WORD_TO_ENTRY = new Map();
for (const [nom, genS, genP] of RU_NOUNS) {
  for (const w of nom) RU_WORD_TO_ENTRY.set(w, { category: 'nom', nom, genS, genP });
  for (const w of genS) RU_WORD_TO_ENTRY.set(w, { category: 'genS', nom, genS, genP });
  for (const w of genP) RU_WORD_TO_ENTRY.set(w, { category: 'genP', nom, genS, genP });
}

const ALL_RU_WORDS = [...RU_WORD_TO_ENTRY.keys()].sort((a, b) => b.length - a.length);
const RU_PLURAL_RE = new RegExp(`(?<![\\d.,])(\\d+)\\s+(${ALL_RU_WORDS.join('|')})(?![А-Яа-яЁё])`, 'giu');

function expectedRuPluralCategory(n) {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 14) return 'genP';
  const mod10 = n % 10;
  if (mod10 === 1) return 'nom';
  if (mod10 >= 2 && mod10 <= 4) return 'genS';
  return 'genP';
}

function lintMarkupRegion(markup, isJsx, baseOffset, rawCssAll, pushFinding) {
  const tokens = tokenizeMarkup(markup, { isJsx });
  const pairs = buildElementPairs(tokens);
  const pairByOpenIdx = new Map(pairs.map((p) => [p.openIdx, p]));

  // P0: a11y/viewport-lock, a11y/clickable-non-interactive, a11y/img-alt
  for (const t of tokens) {
    if (t.isClose) continue;
    const { lower, attrs, start } = t;

    if (lower === 'meta' && /\bname\s*=\s*["']viewport["']/i.test(attrs)) {
      if (/user-scalable\s*=\s*(?:no|0)|maximum-scale\s*=\s*1(?:\.0+)?\b/i.test(attrs)) {
        pushFinding('P0', 'a11y/viewport-lock', baseOffset + start, 'Viewport meta disables pinch zoom (user-scalable=no or maximum-scale=1).');
      }
    }

    if (
      (lower === 'div' || lower === 'span' || lower === 'li' || lower === 'p' || lower === 'section' || lower === 'article') &&
      /\b(?:onclick|onClick|@click|v-on:click|on:click)\s*=/.test(attrs)
    ) {
      const hasRole = /\brole\s*=\s*["'](?:button|link|tab|menuitem|checkbox|radio|switch)["']/i.test(attrs);
      const hasTab = /\btabindex\s*=|\btabIndex\s*=/i.test(attrs);
      if (!hasRole || !hasTab) {
        pushFinding('P0', 'a11y/clickable-non-interactive', baseOffset + start, `Clickable <${lower}> lacks accessible role and tabindex; use <button> or <a>.`);
      }
    }

    if (lower === 'img') {
      if (!/\balt\s*=/i.test(attrs) && !/\baria-hidden\s*=\s*["']true["']/i.test(attrs) && !/\brole\s*=\s*["'](?:presentation|none)["']/i.test(attrs)) {
        pushFinding('P0', 'a11y/img-alt', baseOffset + start, '<img> element is missing an alt attribute.');
      }
    }
  }

  // P0/P1: <button> checks (balanced via tokenizer)
  for (const p of pairs) {
    if (p.open.lower !== 'button') continue;
    const attrs = p.open.attrs;
    const inner = markup.slice(p.open.innerStart, p.close.start);
    const textOnly = inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const hasIcon = /<(?:svg|i|img)\b/i.test(inner) || /^[×✕✖☰⋮⋯→←↑↓+-]$/.test(textOnly);
    const hasLabel = /\b(?:aria-label|aria-labelledby|title)\s*=/i.test(attrs);

    if ((!textOnly || /^[×✕✖☰⋮⋯→←↑↓+-]$/.test(textOnly)) && hasIcon && !hasLabel) {
      pushFinding('P0', 'a11y/icon-button-label', baseOffset + p.open.start, 'Icon-only <button> requires aria-label or aria-labelledby.');
    }

    if (/\bdisabled\b/i.test(attrs) && !/\b(?:title|aria-describedby|data-disabled-reason)\s*=/i.test(attrs)) {
      pushFinding('P1', 'a11y/button-type-or-disabled', baseOffset + p.open.start, 'Disabled <button> lacks explanation (title, aria-describedby, or data-disabled-reason).');
    }

    if (textOnly && textOnly.length <= 32 && textOnly.split(/\s+/).length <= 4 && /\.$/.test(textOnly) && !/\.\.\.$/.test(textOnly)) {
      pushFinding('P1', 'copy/microcopy-en', baseOffset + p.open.start, `Short button label "${textOnly}" should not end with a trailing period.`);
    }
  }

  // P1: <button> inside <form> missing type=
  for (const p of pairs) {
    if (p.open.lower !== 'form') continue;
    for (let idx = p.openIdx + 1; idx < p.closeIdx; idx += 1) {
      const t = tokens[idx];
      if (!t.isClose && t.lower === 'button' && !/\btype\s*=/i.test(t.attrs)) {
        pushFinding('P1', 'a11y/button-type-or-disabled', baseOffset + t.start, '<button> inside <form> should explicitly specify type="button" or type="submit".');
      }
    }
  }

  // P1: layout/nested-bordered-cards (reports ALL distinct offending roots, no descendant spam)
  const cardStack = [];
  for (const t of tokens) {
    if (!(t.lower === 'div' || t.lower === 'section' || t.lower === 'article' || t.lower === 'aside' || t.lower === 'main')) {
      continue;
    }
    if (t.isClose) {
      for (let i = cardStack.length - 1; i >= 0; i -= 1) {
        if (cardStack[i].tag === t.lower) {
          cardStack.splice(i);
          break;
        }
      }
    } else if (!t.isSelfClose) {
      const classMatch = t.attrs.match(/\bclass(?:Name)?\s*=\s*["']([^"']+)["']/i);
      const clsTokens = classMatch ? classMatch[1].split(/\s+/).filter(Boolean) : [];
      const hasSemanticCard = clsTokens.some((c) => /(?:^|-)(?:card|panel|box|tile|bordered)(?:-|$)/i.test(c));
      const hasDisabledBorder = clsTokens.some((c) => /^border-(?:0|none|transparent)$/i.test(c));
      const hasTwBorder = !hasDisabledBorder && clsTokens.some((c) => /^(?:border|border-(?:[1-9]|solid))$/i.test(c));
      const isCardLike = hasSemanticCard || hasTwBorder || /\bstyle\s*=\s*["'][^"']*\bborder\s*:/i.test(t.attrs);
      const alreadyInFlaggedBranch = cardStack.some((s) => s.flagged);
      const entry = { tag: t.lower, isCardLike, flagged: false };
      cardStack.push(entry);
      const depth = cardStack.filter((s) => s.isCardLike).length;
      if (isCardLike && depth >= 3 && !alreadyInFlaggedBranch) {
        entry.flagged = true;
        pushFinding('P1', 'layout/nested-bordered-cards', baseOffset + t.start, `Nested bordered card/panel depth is ${depth} (max 1 nested bordered box inside a card = 2 total visible bordered layers).`);
      }
    }
  }

  // P1: color/rainbow-pills (balanced containers, innermost flagged first to avoid outer spam)
  const flaggedRainbowRanges = [];
  const rainbowPairs = pairs
    .filter((p) => p.open.lower === 'div' || p.open.lower === 'ul' || p.open.lower === 'section' || p.open.lower === 'nav' || p.open.lower === 'article')
    .sort((a, b) => (a.close.start - a.open.start) - (b.close.start - b.open.start));

  for (const p of rainbowPairs) {
    const containsFlaggedChild = flaggedRainbowRanges.some((r) => r.start >= p.open.start && r.end <= p.close.end);
    if (containsFlaggedChild) continue;
    const inner = markup.slice(p.open.innerStart, p.close.start);
    const hueMatches = [...inner.matchAll(/\b(?:pill|badge|tag|chip)-(red|rose|pink|orange|amber|yellow|green|emerald|teal|cyan|blue|indigo|violet|purple)\b/gi)];
    const uniqueHues = new Set(hueMatches.map((h) => h[1].toLowerCase()));
    if (uniqueHues.size >= 4) {
      flaggedRainbowRanges.push({ start: p.open.start, end: p.close.end });
      pushFinding('P1', 'color/rainbow-pills', baseOffset + p.open.start, `Container has ${uniqueHues.size} distinct chromatic pill/tag hues (max recommended: <= 3).`);
    }
  }

  // P1: radius/mixed-controls (balanced toolbar walker supporting nested wrappers)
  for (let idx = 0; idx < tokens.length; idx += 1) {
    const t = tokens[idx];
    if (t.isClose || !(t.lower === 'div' || t.lower === 'nav' || t.lower === 'section')) continue;
    if (!/\bclass(?:Name)?\s*=\s*["'][^"']*\b(?:toolbar|actions|btn-group|filters|controls)\b/i.test(t.attrs)) continue;
    const pair = pairByOpenIdx.get(idx);
    if (!pair) continue;

    const inner = markup.slice(pair.open.innerStart, pair.close.start);
    const classes = [...inner.matchAll(/class(?:Name)?\s*=\s*["']([^"']+)["']/gi)].flatMap((c) => c[1].split(/\s+/));
    let hasPill = false;
    let hasRect = false;
    for (const cls of classes) {
      if (!cls) continue;
      if (/(?:rounded-full|\bpill\b)/i.test(cls)) hasPill = true;
      if (/(?:rounded-(?:sm|md|lg|xl|2xl)|\brect\b)/i.test(cls)) hasRect = true;
      const cssRule = rawCssAll.match(new RegExp(`\\.${cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b[^{]*\\{([^}]*)\\}`, 'i'));
      if (cssRule) {
        const r = cssRule[1].match(/border-radius\s*:\s*(\d+)px/i);
        if (r) {
          const px = Number(r[1]);
          if (px >= 999) hasPill = true;
          else if (px >= 4 && px <= 24) hasRect = true;
        }
      }
    }
    if (hasPill && hasRect) {
      pushFinding('P1', 'radius/mixed-controls', baseOffset + pair.open.start, 'Mixed border-radius personalities (full pill alongside 4-24px rect) inside one control bar.');
    }
  }

  // Visible text checks (strip comments & tags cleanly)
  const textRunsRe = />([^<]+)</g;
  let m;
  while ((m = textRunsRe.exec(markup)) !== null) {
    const txt = m[1];
    if (!txt.trim()) continue;
    const runOffset = baseOffset + m.index + 1;

    // P0: i18n/ru-pluralization (ignores decimals like 3.4 файлов / 3,4 файлов; 25+ UI nouns)
    RU_PLURAL_RE.lastIndex = 0;
    let rm;
    while ((rm = RU_PLURAL_RE.exec(txt)) !== null) {
      const n = Number(rm[1]);
      const word = rm[2].toLowerCase();
      const entry = RU_WORD_TO_ENTRY.get(word);
      if (!entry) continue;
      const expected = expectedRuPluralCategory(n);
      if (entry.category !== expected) {
        pushFinding('P0', 'i18n/ru-pluralization', runOffset + rm.index, `Broken Russian pluralization "${rm[0]}"; use Intl.PluralRules('ru').`);
      }
    }

    // P1: copy/microcopy-en
    const badEn = txt.match(/\b(?:Oops|Whoops|Sorry!|Uh-oh|Click here)\b/i);
    if (badEn) {
      pushFinding('P1', 'copy/microcopy-en', runOffset + badEn.index, `Avoid generic/blaming UI microcopy "${badEn[0]}".`);
    }

    // P1: copy/microcopy-ru (канцелярит — excludes normal noun «данные» / «данных» / dative-plural «данным»)
    const badRu = findRussianKancelyarit(txt);
    if (badRu) {
      pushFinding('P1', 'copy/microcopy-ru', runOffset + badRu.index, `Avoid Russian bureaucratic phrasing (канцелярит) "${badRu.text}".`);
    }
  }
}

const RU_DATIVE_PREPOSITIONS = new Set(['по', 'к', 'ко', 'согласно', 'благодаря', 'вопреки']);
const RU_DATIVE_DATA_MODIFIERS = new Set([
  'этим', 'исходным', 'полученным', 'вашим', 'нашим', 'собранным', 'текущим',
  'последним', 'новым', 'персональным', 'личным', 'пользовательским',
  'открытым', 'указанным', 'всем', 'другим', 'имеющимся', 'представленным',
]);
const RU_KANCELYARIT_RE = /(?<![А-Яа-яЁё])(?:осуществить|осуществляет|осуществляется|является|являются|в целях|произвести|функционал|(?:данный|данная|данное|данного|данной|данному|данном)(?=\s+[А-Яа-яЁё]))(?![А-Яа-яЁё])/iu;
const RU_DANNYM_RE = /(?<![А-Яа-яЁё])(данным)(?=\s+([А-Яа-яЁё]+))(?![А-Яа-яЁё])/giu;

function findRussianKancelyarit(txt) {
  const direct = txt.match(RU_KANCELYARIT_RE);
  let best = direct ? { text: direct[0], index: direct.index } : null;

  RU_DANNYM_RE.lastIndex = 0;
  let dm;
  while ((dm = RU_DANNYM_RE.exec(txt)) !== null) {
    const idx = dm.index;
    const beforeSlice = txt.slice(0, idx);
    const prevWordMatch = beforeSlice.match(/([А-Яа-яЁё]+)\s+$/u);
    const prevWord = prevWordMatch ? prevWordMatch[1].toLowerCase() : '';
    const nextWord = dm[2].toLowerCase();

    // Dative plural of noun «данные» ("data"): «по данным», «к данным», «по исходным данным», etc.
    if (RU_DATIVE_PREPOSITIONS.has(prevWord) || RU_DATIVE_DATA_MODIFIERS.has(prevWord)) {
      continue;
    }

    // Bureaucratic instrumental singular adjective («данным методом/способом/полем/...»)
    if (/(?:ом|ем|ём|ой|ей|ью)$/i.test(nextWord)) {
      if (!best || idx < best.index) {
        best = { text: dm[1], index: idx };
      }
      break;
    }
  }

  return best;
}

function lintJsRegion(jsText, fullText, baseOffset, pushFinding) {
  const hasIntlPlural = /Intl\.PluralRules|pluralRu|declOfNum/.test(fullText);
  if (!hasIntlPlural) {
    const naiveRu = jsText.match(/\b(?:n|count)\s*===?\s*1\s*\?[^\n]*(?:лайк|комментар|ответ|пост|файл|дн|голос|заказ|товар|час|минут|секунд|проект|задач|строк|запис|ошибк|балл|символ|элемент|просмотр|шаг|уведомлен|участник|пользовател)/i);
    if (naiveRu) {
      pushFinding('P0', 'i18n/ru-pluralization', baseOffset + naiveRu.index, 'Binary ternary pluralization breaks Russian 3-form grammar; use Intl.PluralRules("ru").');
    }
  }
}

export function lintText(content, filePath = 'input.html') {
  const normalized = content.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const ext = path.extname(filePath).toLowerCase() || '.html';
  const comments = extractComments(normalized, ext);
  const regions = splitRegions(normalized, ext);
  // Also extract CSS /* ... */ comments inside JS/TSX CSS template-literal regions
  if (ext === '.js' || ext === '.jsx' || ext === '.ts' || ext === '.tsx') {
    for (const r of regions) {
      if (r.kind !== 'css') continue;
      for (const cm of r.text.matchAll(/\/\*[\s\S]*?\*\//g)) {
        const startLine = lineColFromIndex(normalized, r.offset + cm.index).line;
        const endLine = lineColFromIndex(normalized, r.offset + cm.index + cm[0].length).line;
        comments.push({ startLine, endLine, text: cm[0] });
      }
    }
  }
  const rawCssAll = regions.filter((r) => r.kind === 'css').map((r) => r.text).join('\n');

  const findings = [];
  const seen = new Set();

  const pushFinding = (severity, rule, index, message) => {
    const { line, col } = lineColFromIndex(normalized, index);
    if (isSuppressed(comments, line, rule)) return;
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
      lintCssRegion(r.text, normalized, lines, r.offset, pushFinding);
    } else if (r.kind === 'markup') {
      lintMarkupRegion(r.text, Boolean(r.isJsx), r.offset, rawCssAll, pushFinding);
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

export function lintFiles(inputs, { strict = false, designMd = null } = {}) {
  const exceptions = designMd ? loadDesignExceptions(designMd) : [];
  const files = collectFiles(inputs);
  let findings = [];
  for (const f of files) {
    const st = fs.statSync(f);
    if (st.size > MAX_LINT_FILE_BYTES) throw new Error(`File exceeds ${MAX_LINT_FILE_BYTES} bytes limit: ${f}`);
    const content = fs.readFileSync(f, 'utf8');
    findings.push(...lintText(content, f));
  }

  let suppressedByDesignMd = 0;
  if (exceptions.length > 0) {
    const filtered = applyDesignExceptions(findings, exceptions);
    findings = filtered.active;
    suppressedByDesignMd = filtered.suppressed.length;
  }

  const p0 = findings.filter((f) => f.severity === 'P0').length;
  const p1 = findings.filter((f) => f.severity === 'P1').length;
  const exitCode = p0 > 0 || (strict && p1 > 0) ? 1 : 0;
  return {
    tool: 'lint-ui',
    version: LINT_VERSION,
    strict,
    filesScanned: files.length,
    summary: { p0, p1, suppressedByDesignMd },
    findings,
    exitCode,
  };
}

function formatHuman(report) {
  const supText = report.summary.suppressedByDesignMd
    ? `, ${report.summary.suppressedByDesignMd} suppressed by DESIGN.md`
    : '';
  if (report.findings.length === 0) {
    return `lint-ui v${report.version}: pass (0 P0, 0 P1${supText} across ${report.filesScanned} file${report.filesScanned === 1 ? '' : 's'})`;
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
  out.push(`Summary: ${report.summary.p0} P0, ${report.summary.p1} P1${supText} across ${report.filesScanned} file${report.filesScanned === 1 ? '' : 's'} (exit ${report.exitCode})`);
  return out.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2);
  let json = false;
  let strict = false;
  let help = false;
  let designMd = null;
  const paths = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') json = true;
    else if (arg === '--strict') strict = true;
    else if (arg === '--help' || arg === '-h') help = true;
    else if (arg === '--design-md') {
      const val = argv[i + 1];
      if (!val || val.startsWith('-')) {
        console.error('Error: --design-md requires a file path.');
        process.exit(2);
      }
      designMd = val;
      i += 1;
    } else if (arg.startsWith('--design-md=')) {
      const val = arg.slice('--design-md='.length);
      if (!val) {
        console.error('Error: --design-md requires a file path.');
        process.exit(2);
      }
      designMd = val;
    } else if (arg.startsWith('-')) {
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
    console.error('Usage: node lint-ui.mjs <path...> [--json] [--strict] [--design-md <path>] [--help]');
    process.exit(2);
  }

  try {
    const report = lintFiles(paths, { strict, designMd });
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
