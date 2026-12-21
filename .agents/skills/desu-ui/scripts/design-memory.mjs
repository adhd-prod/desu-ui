/**
 * Cross-session DESIGN.md ratified exception parser & filter (Node >= 18, zero deps).
 */

import fs from 'node:fs';

const PLACEHOLDER_RE = /^(?:\[[^\]]*\]|<[^>]*>|none|n\/a|tbd|example|—|-)\s*$/i;

function isPlaceholder(text) {
  const cleaned = text.trim().replace(/^`|`$/g, '').trim();
  if (!cleaned) return true;
  if (PLACEHOLDER_RE.test(cleaned)) return true;
  if (/^\[(?:rule|exception)\b/i.test(cleaned)) return true;
  if (/^<(?:rule|exception)\b/i.test(cleaned)) return true;
  return false;
}

/**
 * Parse `## Ratified Exceptions` bullets from DESIGN.md markdown text.
 * @param {string} markdownText
 * @returns {Array<{ ruleId: string, rationale: string, raw: string }>}
 */
export function parseDesignExceptions(markdownText) {
  if (typeof markdownText !== 'string' || !markdownText.trim()) return [];
  const normalized = markdownText.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');

  let inSection = false;
  const sectionLines = [];
  for (const line of lines) {
    if (/^##\s+/.test(line)) {
      if (inSection) break;
      if (/^##\s+Ratified\s+Exceptions\b/i.test(line.trim())) {
        inSection = true;
      }
      continue;
    }
    if (inSection) sectionLines.push(line);
  }

  const exceptions = [];
  for (const line of sectionLines) {
    const bulletMatch = line.match(/^\s*[-*]\s+(.+?)\s*$/);
    if (!bulletMatch) continue;
    const raw = bulletMatch[1].trim();
    if (isPlaceholder(raw)) continue;

    let ruleId = '';
    let rationale = '';

    // Form 1: Backticked rule id anywhere near the start: `- `render/mixed-radius`: reason` or `- `mixed-radius` — reason`
    const backtickMatch = raw.match(/^`([^`\s]+)`(?:\s*(?::|—|–|-)\s*(.*))?$/);
    if (backtickMatch) {
      ruleId = backtickMatch[1].trim();
      rationale = (backtickMatch[2] || '').trim();
    } else {
      // Form 2: Leading identifier before `:`, `—`, `–`, or ` - ` (or `-` separator)
      const leadMatch = raw.match(/^([A-Za-z0-9_./-]+)\s*(?::|—|–|\s+-\s+)\s*(.*)$/);
      if (leadMatch) {
        ruleId = leadMatch[1].trim();
        rationale = (leadMatch[2] || '').trim();
      } else {
        // Fallback: bare rule identifier
        const bareMatch = raw.match(/^([A-Za-z0-9_./-]+)$/);
        if (!bareMatch) continue;
        ruleId = bareMatch[1].trim();
      }
    }

    if (!ruleId || isPlaceholder(ruleId)) continue;
    exceptions.push({ ruleId, rationale, raw });
  }

  return exceptions;
}

/**
 * Load and parse `## Ratified Exceptions` from a DESIGN.md file path.
 * @param {string} designMdPath
 * @returns {Array<{ ruleId: string, rationale: string, raw: string }>}
 */
export function loadDesignExceptions(designMdPath) {
  if (!designMdPath || typeof designMdPath !== 'string') {
    throw new Error('DESIGN.md path must be a non-empty string.');
  }
  let text;
  try {
    text = fs.readFileSync(designMdPath, 'utf8');
  } catch (err) {
    throw new Error(`Unable to read DESIGN.md at "${designMdPath}": ${err.message}`);
  }
  return parseDesignExceptions(text);
}

/**
 * Apply ratified DESIGN.md exceptions to findings.
 * P0 findings are NEVER suppressed.
 * @param {Array<object>} findings
 * @param {Array<{ ruleId: string, rationale: string, raw: string }>} exceptions
 * @returns {{ active: Array<object>, suppressed: Array<object> }}
 */
export function applyDesignExceptions(findings, exceptions) {
  const list = Array.isArray(findings) ? findings : [];
  const exList = Array.isArray(exceptions) ? exceptions : [];
  if (exList.length === 0) return { active: [...list], suppressed: [] };

  const active = [];
  const suppressed = [];

  for (const finding of list) {
    if (!finding || finding.severity === 'P0') {
      active.push(finding);
      continue;
    }

    const fid = String(finding.id ?? finding.rule ?? finding.gate ?? '').toLowerCase();
    const slashIdx = fid.lastIndexOf('/');
    const shortId = slashIdx >= 0 ? fid.slice(slashIdx + 1) : fid;

    const match = exList.find((ex) => {
      const rid = String(ex?.ruleId ?? '').toLowerCase();
      if (!rid) return false;
      return rid === fid || (shortId && rid === shortId);
    });

    if (match && (finding.severity === 'P1' || finding.severity === 'P2')) {
      suppressed.push({
        ...finding,
        suppressedByDesignMd: true,
        designMdRationale: match.rationale,
      });
    } else {
      active.push(finding);
    }
  }

  return { active, suppressed };
}
