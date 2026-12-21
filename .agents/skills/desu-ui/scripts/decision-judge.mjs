#!/usr/bin/env node
/**
 * Optional BYOK perceptual, routing, and microcopy judge backed by
 * Google's gemini-decision-2 API (POST /v1beta/decisions).
 *
 * Zero runtime dependencies (Node >= 18 native fetch).
 * Strict single-key BYOK — NEVER implements key rotation or ToS bypasses.
 * Strict scope boundary — NEVER evaluates contrast math, pixel sizes, or overflow.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import {
  MODEL_ID,
  RUBRIC_VERSION,
  VALID_MODES,
  buildRubricQuestions,
  estimateInputTokens,
  evaluateAnswers,
} from './decision-rubrics.mjs';

export const DECISIONS_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/decisions';
export const DEFAULT_MAX_TOKENS = 45000; // Safe buffer under Free Tier 50,000 TPM
export const API_MAX_INPUT_TOKENS = 262144;
export const API_MAX_QUESTIONS = 1000;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MiB
export const MAX_TEXT_FILE_BYTES = 512 * 1024;   // 512 KiB

const ALLOWED_IMAGE_MIMES = Object.freeze({
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
});

const VALID_RESOLUTIONS = new Set(['low', 'medium', 'high']);

export const HELP_TEXT = `desu-ui decision-judge v${RUBRIC_VERSION} (optional BYOK gemini-decision-2 judge)

Usage:
  node .agents/skills/desu-ui/scripts/decision-judge.mjs --mode <mode> [options]

Modes:
  visual-audit     Perceptual & art-direction audit from 1440px/390px screenshots
  brief-router     Classify product type, material direction, and required skills
  copy-lint        Read-only EN/RU UI microcopy & anti-slop flags (no fact mutation)

Input options:
  --desktop <path>       Desktop screenshot (.jpg/.png/.webp) for visual-audit
  --mobile <path>        Mobile screenshot (.jpg/.png/.webp) for visual-audit
  --resolution <res>     low | medium | high (default: medium; ultra_high omitted to protect 50k TPM Free Tier budget)
  --text <string>        Inline brief or UI copy (optional context for visual-audit)
  --file <path>          UTF-8 text/JSON file for brief-router or copy-lint

Auth & guardrails:
  --env-file <path>      Optional opt-in .env path (loads GEMINI_API_KEY if unset in env)
  --max-tokens <int>     Pre-flight input token cap (default: ${DEFAULT_MAX_TOKENS}; Free Tier TPM: 50,000)
  --max-retries <int>    Bounded retries on HTTP 429/503 (default: 3)
  --base-delay-ms <int>  Base exponential backoff delay in ms (default: 1000)
  --timeout-ms <int>     Per-request timeout in ms (default: 30000)
  --allow-outside-cwd    Allow reading input files outside current working directory
  --dry-run              Build payload & token estimate with ZERO network calls (no key required)
  --json                 Emit structured JSON report to stdout
  --help, -h             Show this help and privacy notice

Exit codes:
  0  Success (or --dry-run valid)
  1  API / network error after retries
  2  Invalid CLI args, missing GEMINI_API_KEY, or unsafe/invalid file path
  3  Pre-flight token budget exceeded (> --max-tokens)

PRIVACY & FREE TIER NOTICE:
  gemini-decision-2 Free Tier traffic is used to improve Google products (NOT Zero Data Retention),
  and context caching is unsupported. Do NOT send confidential client screens, PII, credentials,
  or production secrets on a Free Tier key. Use --dry-run to inspect what would be transmitted.
  Strict single-key BYOK only (no multi-key rotation).
`;

export function parseEnvKeyFromText(content) {
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^(?:export\s+)?GEMINI_API_KEY\s*=\s*(.*)$/);
    if (!match) continue;
    let val = match[1].trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    } else {
      const hashIdx = val.indexOf(' #');
      if (hashIdx !== -1) val = val.slice(0, hashIdx).trim();
    }
    return val;
  }
  return '';
}

/**
 * Single-key BYOK resolution.
 * - Prefers process.env.GEMINI_API_KEY.
 * - Falls back to explicit --env-file (or local ./.env only when present and opt-in).
 * - Never supports comma-separated key lists or key rotation.
 */
export function resolveApiKey({ env = process.env, envFile = null, cwd = process.cwd(), allowOutsideCwd = false } = {}) {
  const fromEnv = (env.GEMINI_API_KEY || '').trim();
  if (fromEnv) {
    if (fromEnv.includes(',')) {
      throw new Error('GEMINI_API_KEY must be a single API key (multi-key rotation is not supported).');
    }
    return { key: fromEnv, source: 'env' };
  }

  if (envFile) {
    const safePath = resolveSafePath(envFile, { cwd, allowOutsideCwd });
    const raw = fs.readFileSync(safePath, 'utf8');
    const parsed = parseEnvKeyFromText(raw);
    if (parsed.includes(',')) {
      throw new Error('GEMINI_API_KEY must be a single API key (multi-key rotation is not supported).');
    }
    return { key: parsed, source: 'env-file' };
  }

  return { key: '', source: 'none' };
}

export function resolveSafePath(inputPath, { cwd = process.cwd(), allowOutsideCwd = false } = {}) {
  if (!inputPath || typeof inputPath !== 'string') {
    throw new Error('File path is required.');
  }
  const abs = path.resolve(cwd, inputPath);
  let real;
  try {
    real = fs.realpathSync(abs);
  } catch {
    throw new Error(`File not found or unreadable: ${inputPath}`);
  }

  if (!allowOutsideCwd) {
    const realCwd = fs.realpathSync(cwd);
    const rel = path.relative(realCwd, real);
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
      throw new Error(`Path "${inputPath}" resolves outside current working directory (pass --allow-outside-cwd to override).`);
    }
  }
  return real;
}

export function loadImageBlock(filePath, resolution, opts = {}) {
  if (!VALID_RESOLUTIONS.has(resolution)) {
    throw new Error(`Invalid resolution "${resolution}". Expected low, medium, or high.`);
  }
  const real = resolveSafePath(filePath, opts);
  const ext = path.extname(real).toLowerCase();
  const mime = ALLOWED_IMAGE_MIMES[ext];
  if (!mime) {
    throw new Error(`Unsupported image type "${ext}" for ${filePath}. Allowed: .jpg, .jpeg, .png, .webp`);
  }
  const stat = fs.statSync(real);
  if (!stat.isFile()) {
    throw new Error(`Image path is not a regular file: ${filePath}`);
  }
  if (stat.size === 0 || stat.size > MAX_IMAGE_BYTES) {
    throw new Error(`Image "${filePath}" size (${stat.size} bytes) must be between 1 byte and ${MAX_IMAGE_BYTES} bytes.`);
  }
  const buf = fs.readFileSync(real);
  return {
    block: {
      type: 'image',
      data: buf.toString('base64'),
      mime_type: mime,
      resolution,
    },
    meta: {
      path: filePath,
      mime_type: mime,
      bytes: stat.size,
      resolution,
    },
  };
}

export function loadTextFile(filePath, opts = {}) {
  const real = resolveSafePath(filePath, opts);
  const stat = fs.statSync(real);
  if (!stat.isFile()) {
    throw new Error(`Text path is not a regular file: ${filePath}`);
  }
  if (stat.size > MAX_TEXT_FILE_BYTES) {
    throw new Error(`Text file "${filePath}" exceeds ${MAX_TEXT_FILE_BYTES} bytes limit.`);
  }
  return fs.readFileSync(real, 'utf8');
}

export function buildDecisionPayload({
  mode,
  desktopPath = null,
  mobilePath = null,
  resolution = 'medium',
  text = '',
  filePath = null,
  cwd = process.cwd(),
  allowOutsideCwd = false,
}) {
  if (!VALID_MODES.includes(mode)) {
    throw new Error(`Invalid --mode "${mode}". Expected one of: ${VALID_MODES.join(', ')}`);
  }

  const pathOpts = { cwd, allowOutsideCwd };
  const input = [];
  const texts = [];
  const imageMetas = [];

  let combinedText = text ? String(text) : '';
  if (filePath) {
    const fileText = loadTextFile(filePath, pathOpts);
    combinedText = combinedText ? `${combinedText}\n\n${fileText}` : fileText;
  }

  if (mode === 'visual-audit') {
    if (!desktopPath && !mobilePath) {
      throw new Error('visual-audit requires at least --desktop <path> or --mobile <path>.');
    }
    if (combinedText) {
      input.push({ type: 'text', text: `Context / brief:\n${combinedText}\n` });
      texts.push(combinedText);
    }
    if (desktopPath) {
      input.push({ type: 'text', text: '1440px desktop screenshot:\n' });
      texts.push('1440px desktop screenshot:\n');
      const loaded = loadImageBlock(desktopPath, resolution, pathOpts);
      input.push(loaded.block);
      imageMetas.push({ slot: 'desktop', ...loaded.meta });
    }
    if (mobilePath) {
      input.push({ type: 'text', text: '390px mobile screenshot:\n' });
      texts.push('390px mobile screenshot:\n');
      const loaded = loadImageBlock(mobilePath, resolution, pathOpts);
      input.push(loaded.block);
      imageMetas.push({ slot: 'mobile', ...loaded.meta });
    }
  } else {
    if (!combinedText.trim()) {
      throw new Error(`${mode} requires --text <string> or --file <path>.`);
    }
    input.push({ type: 'text', text: combinedText });
    texts.push(combinedText);
  }

  const questions = buildRubricQuestions(mode, {
    hasDesktop: Boolean(desktopPath),
    hasMobile: Boolean(mobilePath),
  });

  const questionCount = Object.keys(questions).length;
  if (questionCount > API_MAX_QUESTIONS) {
    throw new Error(`Question count ${questionCount} exceeds API maximum of ${API_MAX_QUESTIONS}.`);
  }

  const estimate = estimateInputTokens({ texts, images: imageMetas, questions });

  return {
    payload: {
      model: MODEL_ID,
      input,
      questions,
    },
    meta: {
      rubricVersion: RUBRIC_VERSION,
      endpoint: DECISIONS_ENDPOINT,
      mode,
      resolution: mode === 'visual-audit' ? resolution : null,
      images: imageMetas,
      questionKeys: Object.keys(questions),
      estimate,
    },
  };
}

export function parseRetryAfterMs(headerVal, nowMs = Date.now()) {
  if (!headerVal) return null;
  const trimmed = String(headerVal).trim();
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    return Math.min(60000, Math.max(0, Math.round(Number(trimmed) * 1000)));
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    return Math.min(60000, Math.max(0, dateMs - nowMs));
  }
  return null;
}

export async function callDecisionApi({
  payload,
  apiKey,
  maxRetries = 3,
  baseDelayMs = 1000,
  timeoutMs = 30000,
  fetchImpl = globalThis.fetch,
  sleepImpl = (ms) => new Promise((r) => setTimeout(r, ms)),
}) {
  if (!apiKey) {
    throw new Error('Missing GEMINI_API_KEY.');
  }
  if (typeof fetchImpl !== 'function') {
    throw new Error('Global fetch is unavailable (Node >= 18 required).');
  }

  let lastError = null;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(DECISIONS_ENDPOINT, {
        method: 'POST',
        headers: {
          'x-goog-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timer);

      const rawText = await res.text();
      let parsed = null;
      try {
        parsed = rawText ? JSON.parse(rawText) : null;
      } catch {
        parsed = null;
      }

      if (res.ok) {
        if (!parsed || typeof parsed !== 'object' || !parsed.answers) {
          throw new Error('Invalid JSON response from Decision API (missing answers object).');
        }
        return parsed;
      }

      const apiMsg = parsed?.error?.message || rawText.slice(0, 200) || `HTTP ${res.status}`;
      const apiStatus = parsed?.error?.status || `HTTP_${res.status}`;
      const retryable = res.status === 429 || res.status === 503;

      if (!retryable || attempt === maxRetries) {
        const err = new Error(`Decision API error (${res.status} ${apiStatus}): ${apiMsg}`);
        err.statusCode = res.status;
        err.apiStatus = apiStatus;
        throw err;
      }

      const retryAfter = parseRetryAfterMs(res.headers?.get?.('retry-after'));
      const jitter = Math.floor(Math.random() * 250);
      const delayMs = retryAfter !== null ? retryAfter : Math.min(60000, baseDelayMs * (2 ** attempt) + jitter);
      await sleepImpl(delayMs);
    } catch (err) {
      clearTimeout(timer);
      if (err && typeof err.statusCode === 'number') {
        throw err;
      }
      lastError = err;
      if (attempt === maxRetries) {
        throw new Error(`Network/request failure calling Decision API: ${err?.message || String(err)}`);
      }
      const delayMs = Math.min(60000, baseDelayMs * (2 ** attempt));
      await sleepImpl(delayMs);
    }
  }
  throw lastError || new Error('Decision API call failed.');
}

export async function runJudge(args, deps = {}) {
  const {
    env = process.env,
    cwd = process.cwd(),
    fetchImpl = globalThis.fetch,
    sleepImpl,
  } = deps;

  if (args.help) {
    return { exitCode: 0, output: HELP_TEXT, isHelp: true };
  }

  let built;
  try {
    built = buildDecisionPayload({
      mode: args.mode,
      desktopPath: args.desktop,
      mobilePath: args.mobile,
      resolution: args.resolution,
      text: args.text,
      filePath: args.file,
      cwd,
      allowOutsideCwd: args.allowOutsideCwd,
    });
  } catch (err) {
    return { exitCode: 2, error: err.message };
  }

  const maxTokens = args.maxTokens;
  if (built.meta.estimate.totalTokens > maxTokens || built.meta.estimate.totalTokens > API_MAX_INPUT_TOKENS) {
    return {
      exitCode: 3,
      error: `Estimated input tokens (${built.meta.estimate.totalTokens}) exceed limit (${Math.min(maxTokens, API_MAX_INPUT_TOKENS)}). Reduce image resolution or text size.`,
      report: { dryRun: args.dryRun, ...built.meta },
    };
  }

  if (args.dryRun) {
    return {
      exitCode: 0,
      report: {
        dryRun: true,
        model: MODEL_ID,
        ...built.meta,
        note: 'Dry-run only: zero network calls made, no API key required.',
      },
    };
  }

  let keyInfo;
  try {
    keyInfo = resolveApiKey({
      env,
      envFile: args.envFile,
      cwd,
      allowOutsideCwd: args.allowOutsideCwd,
    });
  } catch (err) {
    return { exitCode: 2, error: err.message };
  }

  if (!keyInfo.key) {
    return {
      exitCode: 2,
      error: 'Missing GEMINI_API_KEY. Set GEMINI_API_KEY in environment, pass --env-file <path>, or use --dry-run.',
    };
  }

  try {
    const t0 = Date.now();
    const response = await callDecisionApi({
      payload: built.payload,
      apiKey: keyInfo.key,
      maxRetries: args.maxRetries,
      baseDelayMs: args.baseDelayMs,
      timeoutMs: args.timeoutMs,
      fetchImpl,
      sleepImpl,
    });
    const latencyMs = Date.now() - t0;
    const verdict = evaluateAnswers(args.mode, response.answers);
    return {
      exitCode: 0,
      report: {
        dryRun: false,
        ...built.meta,
        latencyMs,
        usage: response.usage || null,
        verdict,
      },
    };
  } catch (err) {
    return { exitCode: 1, error: err.message };
  }
}

export function parseCliArgs(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      mode: { type: 'string' },
      desktop: { type: 'string' },
      mobile: { type: 'string' },
      resolution: { type: 'string', default: 'medium' },
      text: { type: 'string', default: '' },
      file: { type: 'string' },
      'env-file': { type: 'string' },
      'max-tokens': { type: 'string', default: String(DEFAULT_MAX_TOKENS) },
      'max-retries': { type: 'string', default: '3' },
      'base-delay-ms': { type: 'string', default: '1000' },
      'timeout-ms': { type: 'string', default: '30000' },
      'allow-outside-cwd': { type: 'boolean', default: false },
      'dry-run': { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
    strict: true,
    allowPositionals: false,
  });

  const maxTokens = Number(values['max-tokens']);
  const maxRetries = Number(values['max-retries']);
  const baseDelayMs = Number(values['base-delay-ms']);
  const timeoutMs = Number(values['timeout-ms']);

  if (!Number.isInteger(maxTokens) || maxTokens <= 0) throw new Error('--max-tokens must be a positive integer.');
  if (!Number.isInteger(maxRetries) || maxRetries < 0) throw new Error('--max-retries must be a non-negative integer.');
  if (!Number.isInteger(baseDelayMs) || baseDelayMs < 0) throw new Error('--base-delay-ms must be a non-negative integer.');
  if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) throw new Error('--timeout-ms must be a positive integer.');

  return {
    mode: values.mode || '',
    desktop: values.desktop || null,
    mobile: values.mobile || null,
    resolution: values.resolution,
    text: values.text,
    file: values.file || null,
    envFile: values['env-file'] || null,
    maxTokens,
    maxRetries,
    baseDelayMs,
    timeoutMs,
    allowOutsideCwd: values['allow-outside-cwd'],
    dryRun: values['dry-run'],
    json: values.json,
    help: values.help,
  };
}

function formatHumanReport(report) {
  const lines = [
    `decision-judge v${report.rubricVersion} | model=${MODEL_ID} | mode=${report.mode}${report.dryRun ? ' [DRY-RUN]' : ''}`,
    `endpoint: ${report.endpoint}`,
    `estimated input tokens: ${report.estimate.totalTokens} (text=${report.estimate.textTokens}, images=${report.estimate.imageTokens}, questions=${report.estimate.questionTokens})`,
    `questions (${report.questionKeys.length}): ${report.questionKeys.join(', ')}`,
  ];
  if (report.images && report.images.length > 0) {
    for (const img of report.images) {
      lines.push(`image [${img.slot}]: ${img.path} (${img.mime_type}, ${img.bytes} B, resolution=${img.resolution})`);
    }
  }
  if (report.verdict) {
    lines.push(`status: ${report.verdict.overallStatus} (flagged=${report.verdict.summary.flaggedCount}, warn=${report.verdict.summary.warnCount}, uncertain=${report.verdict.summary.uncertainCount})`);
    for (const f of report.verdict.flags) {
      lines.push(`  - [${f.status}] ${f.key}: ${JSON.stringify(f)}`);
    }
  }
  return lines.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let args;
  try {
    args = parseCliArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(2);
  }

  const result = await runJudge(args);
  if (result.isHelp) {
    console.log(result.output);
    process.exit(0);
  }
  if (result.error) {
    if (args.json) {
      console.log(JSON.stringify({ error: result.error, report: result.report || null }, null, 2));
    } else {
      console.error(`Error: ${result.error}`);
    }
    process.exit(result.exitCode);
  }
  if (args.json) {
    console.log(JSON.stringify(result.report, null, 2));
  } else {
    console.log(formatHumanReport(result.report));
  }
  process.exit(result.exitCode);
}
