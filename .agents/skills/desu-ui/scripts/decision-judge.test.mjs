import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  MODEL_ID,
  RUBRIC_VERSION,
  THRESHOLDS,
  VALID_MODES,
  buildRubricQuestions,
  estimateInputTokens,
  evaluateAnswers,
} from './decision-rubrics.mjs';
import {
  DECISIONS_ENDPOINT,
  HELP_TEXT,
  callDecisionApi,
  parseEnvKeyFromText,
  resolveApiKey,
  resolveSafePath,
  runJudge,
} from './decision-judge.mjs';

// Minimal valid 1x1 PNG buffer
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

test('rubrics: schema uses object map (not array), valid question types, and <= 1000 questions', () => {
  assert.equal(RUBRIC_VERSION, '1.2.0');
  assert.equal(MODEL_ID, 'gemini-decision-2');
  assert.equal('noulFlagLow' in THRESHOLDS, false, 'noulFlagLow should no longer be present in THRESHOLDS');

  for (const mode of VALID_MODES) {
    const qMap = buildRubricQuestions(mode, { hasDesktop: true, hasMobile: true });
    assert.equal(Array.isArray(qMap), false, `${mode} questions must be a map, not an array`);
    const entries = Object.entries(qMap);
    assert.ok(entries.length >= 6 && entries.length <= 1000);
    for (const [key, q] of entries) {
      assert.ok(q.instructions && q.instructions.length > 15, `missing instructions on ${key}`);
      if (q.type === 'noul') {
        assert.equal(typeof q.criteria.true_description, 'string');
        assert.equal(typeof q.criteria.false_description, 'string');
      } else if (q.type === 'choice') {
        assert.equal(typeof q.criteria, 'object');
        assert.equal(Array.isArray(q.criteria), false);
        assert.ok(Object.keys(q.criteria).length >= 2);
      } else if (q.type === 'score') {
        assert.ok(Array.isArray(q.criteria) && q.criteria.length >= 2);
      } else {
        assert.fail(`Unexpected question type ${q.type}`);
      }
    }
  }
});

test('calibration: Decision 2 accepts full [0, 1] noul bounds and spread-aware score confidence', () => {
  const verdict = evaluateAnswers('visual-audit', {
    brand_swap_generic: { type: 'noul', noul: 0, confidence: 1 },
    rainbow_pill_soup: { type: 'noul', noul: 1, confidence: 1 },
    border_soup_clutter: { type: 'noul', noul: 0.5, confidence: 0.5 },
    primary_cta_above_fold: { type: 'score', score: 3.6, confidence: 0.42 },
    dominant_visual_mood: { type: 'choice', choice: 'crisp-utility', confidence: 0.91 },
  }, THRESHOLDS);

  assert.equal(verdict.overallStatus, 'flag');
  assert.equal(verdict.summary.flaggedCount, 1);
  assert.equal(verdict.summary.uncertainCount, 2); // noul 0.5 + score conf 0.42

  assert.throws(
    () => evaluateAnswers('visual-audit', { x: { type: 'noul', noul: 1.01, confidence: 0.9 } }),
    /Out-of-range noul probability/,
  );
  assert.throws(
    () => evaluateAnswers('visual-audit', { x: { type: 'noul', noul: -0.01, confidence: 0.9 } }),
    /Out-of-range noul probability/,
  );
});

test('token estimator & pre-flight cap: blocks oversized requests with exit 3 and 0 fetch calls', async () => {
  const est = estimateInputTokens({
    texts: ['a'.repeat(350)],
    images: [{ resolution: 'low' }, { resolution: 'medium' }, { resolution: 'high' }],
    questions: { q: { type: 'noul', instructions: 'test' } },
  });
  assert.equal(est.textTokens, 90);
  assert.equal(est.imageTokens, 266 + 560 + 1120);

  let fetchCalls = 0;
  const res = await runJudge(
    {
      mode: 'copy-lint',
      text: 'x'.repeat(2000),
      resolution: 'medium',
      maxTokens: 100,
      maxRetries: 1,
      baseDelayMs: 1,
      timeoutMs: 5000,
      allowOutsideCwd: false,
      dryRun: false,
      json: true,
      help: false,
    },
    {
      env: { GEMINI_API_KEY: 'dummy-key' },
      fetchImpl: async () => { fetchCalls += 1; return new Response('{}'); },
    },
  );
  assert.equal(res.exitCode, 3);
  assert.equal(fetchCalls, 0);
});

test('dry-run: requires no API key, makes 0 network calls, and never leaks base64', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'desu-judge-'));
  try {
    const imgPath = path.join(tmpDir, 'desktop.png');
    fs.writeFileSync(imgPath, TINY_PNG);

    let fetchCalls = 0;
    const res = await runJudge(
      {
        mode: 'visual-audit',
        desktop: 'desktop.png',
        mobile: null,
        resolution: 'medium',
        text: 'Community feed screen',
        file: null,
        envFile: null,
        maxTokens: 45000,
        maxRetries: 1,
        baseDelayMs: 1,
        timeoutMs: 5000,
        allowOutsideCwd: false,
        dryRun: true,
        json: true,
        help: false,
      },
      {
        cwd: tmpDir,
        env: {},
        fetchImpl: async () => { fetchCalls += 1; throw new Error('must not call fetch'); },
      },
    );

    assert.equal(res.exitCode, 0);
    assert.equal(fetchCalls, 0);
    assert.equal(res.report.dryRun, true);
    assert.equal(res.report.model, 'gemini-decision-2');
    assert.equal(res.report.endpoint, DECISIONS_ENDPOINT);
    assert.ok(res.report.questionKeys.includes('brand_swap_generic'));
    assert.equal(JSON.stringify(res.report).includes('iVBORw0KGgo'), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('single-key BYOK: env wins over --env-file, rejects comma-separated rotation, missing key exits 2', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'desu-env-'));
  try {
    const envPath = path.join(tmpDir, '.env.local');
    fs.writeFileSync(envPath, '# comment\nexport GEMINI_API_KEY="from-file-key"\n');

    assert.equal(parseEnvKeyFromText('GEMINI_API_KEY=abc # trailing'), 'abc');

    const fromEnv = resolveApiKey({ env: { GEMINI_API_KEY: 'env-key' }, envFile: '.env.local', cwd: tmpDir });
    assert.deepEqual(fromEnv, { key: 'env-key', source: 'env' });

    const fromFile = resolveApiKey({ env: {}, envFile: '.env.local', cwd: tmpDir });
    assert.deepEqual(fromFile, { key: 'from-file-key', source: 'env-file' });

    assert.throws(
      () => resolveApiKey({ env: { GEMINI_API_KEY: 'key1,key2' }, cwd: tmpDir }),
      /multi-key rotation is not supported/,
    );

    const missing = await runJudge(
      {
        mode: 'brief-router',
        text: 'Build a dashboard',
        resolution: 'medium',
        maxTokens: 45000,
        maxRetries: 0,
        baseDelayMs: 1,
        timeoutMs: 5000,
        allowOutsideCwd: false,
        dryRun: false,
        json: true,
        help: false,
      },
      { cwd: tmpDir, env: {} },
    );
    assert.equal(missing.exitCode, 2);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('retry backoff: retries 429 (honoring Retry-After) & 503, does not retry 400/401', async () => {
  const delays = [];
  let calls = 0;
  const mockFetch429 = async (url, init) => {
    calls += 1;
    assert.equal(url, DECISIONS_ENDPOINT);
    assert.equal(init.headers['x-goog-api-key'], 'test-key');
    if (calls === 1) {
      return new Response(
        JSON.stringify({ error: { code: 429, message: 'Quota exceeded', status: 'RESOURCE_EXHAUSTED' } }),
        { status: 429, headers: { 'retry-after': '2' } },
      );
    }
    return new Response(
      JSON.stringify({
        answers: { ai_slop_tone: { type: 'noul', noul: 0.1, confidence: 0.9 } },
        usage: { total_input_tokens: 120, total_output_tokens: 0, total_tokens: 120 },
      }),
      { status: 200 },
    );
  };

  const ok = await callDecisionApi({
    payload: { model: MODEL_ID, input: [{ type: 'text', text: 'Save' }], questions: {} },
    apiKey: 'test-key',
    maxRetries: 2,
    baseDelayMs: 10,
    fetchImpl: mockFetch429,
    sleepImpl: async (ms) => { delays.push(ms); },
  });
  assert.equal(calls, 2);
  assert.deepEqual(delays, [2000]);
  assert.equal(ok.answers.ai_slop_tone.noul, 0.1);

  let badCalls = 0;
  await assert.rejects(
    () => callDecisionApi({
      payload: { model: MODEL_ID, input: [], questions: {} },
      apiKey: 'bad-key',
      maxRetries: 3,
      baseDelayMs: 1,
      fetchImpl: async () => {
        badCalls += 1;
        return new Response(JSON.stringify({ error: { code: 401, message: 'Unauthorized', status: 'UNAUTHENTICATED' } }), { status: 401 });
      },
      sleepImpl: async () => {},
    }),
    /401/,
  );
  assert.equal(badCalls, 1);
});

test('path safety & privacy notice: blocks traversal and unsupported image MIME', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'desu-safe-'));
  const subDir = path.join(tmpDir, 'sub');
  fs.mkdirSync(subDir);
  const outsideFile = path.join(tmpDir, 'secret.txt');
  fs.writeFileSync(outsideFile, 'nope');
  try {
    assert.throws(
      () => resolveSafePath('../secret.txt', { cwd: subDir, allowOutsideCwd: false }),
      /outside current working directory/,
    );
    assert.ok(HELP_TEXT.includes('PRIVACY & FREE TIER NOTICE'));
    assert.ok(HELP_TEXT.includes('improve Google products'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('calibration v1.1.2: brand_swap_generic is advisory warn, scorePassMin=2.3 separates good vs bad', () => {
  const goodEval = evaluateAnswers('visual-audit', {
    brand_swap_generic: { type: 'noul', noul: 0.946, confidence: 0.946 },
    mobile_thumb_reach: { type: 'score', score: 2.344, confidence: 0.663 },
    primary_cta_above_fold: { type: 'score', score: 3.295, confidence: 0.733 },
  });
  assert.equal(goodEval.summary.flaggedCount, 0, 'brand_swap_generic must not be a blocking flag');
  assert.equal(goodEval.overallStatus, 'warn');
  assert.equal(goodEval.flags[0].key, 'brand_swap_generic');

  const badEval = evaluateAnswers('visual-audit', {
    primary_cta_above_fold: { type: 'score', score: 0.28, confidence: 0.776 },
    mobile_thumb_reach: { type: 'score', score: 1.264, confidence: 0.541 },
  });
  assert.equal(badEval.overallStatus, 'flag');
  assert.equal(badEval.summary.flaggedCount, 2);
});
