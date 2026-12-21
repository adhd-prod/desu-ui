import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const skillsDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(skillsDir, '..', '..');

const skillFolders = readdirSync(skillsDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

const SKILL_CEILINGS = {
  'desu-ui': { maxLines: 135, maxBytes: 13500 },
  'desu-color': { maxLines: 85, maxBytes: 9000 },
  'desu-components': { maxLines: 75, maxBytes: 8500 },
  'desu-layout': { maxLines: 80, maxBytes: 7600 },
  'desu-typography': { maxLines: 75, maxBytes: 6200 },
  'desu-copy': { maxLines: 120, maxBytes: 4800 },
};

const TOTAL_DOCS_MAX_BYTES = 69000;

const SECRET_RE = /(?:sk-[a-zA-Z0-9]{20,}|AIza[0-9A-Za-z_-]{35}|ghp_[A-Za-z0-9]{36}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}|-----BEGIN (?:RSA |EC )?PRIVATE KEY-----)/;

function normalize(text) {
  return text.replace(/\r\n/g, '\n');
}

function verifyLinks(content, currentFolder, sourceLabel) {
  const refs = [...content.matchAll(/(?:\.agents\/skills\/)?(?:(desu-[\w-]+)\/)?\b((?:references|scripts)\/[\w./-]+\.(?:md|css|mjs|html))\b/g)];
  for (const [, targetSkill, relPath] of refs) {
    const baseDir = targetSkill ? join(skillsDir, targetSkill) : join(skillsDir, currentFolder);
    assert.ok(
      existsSync(join(baseDir, relPath)),
      `Broken link ${targetSkill ? `${targetSkill}/` : ''}${relPath} in ${sourceLabel}`
    );
  }
  const skillRefs = [...content.matchAll(/\b(desu-[\w-]+)\/SKILL\.md\b/g)];
  for (const [, targetSkill] of skillRefs) {
    assert.ok(
      existsSync(join(skillsDir, targetSkill, 'SKILL.md')),
      `Broken skill link ${targetSkill}/SKILL.md in ${sourceLabel}`
    );
  }
}

test('All skills & references pass frontmatter (CRLF-safe), SemVer sync, link integrity, Input Gates, ceilings, and secret scan', () => {
  const pkg = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8'));
  const expectedVersion = pkg.version;
  assert.match(expectedVersion, /^\d+\.\d+\.\d+$/, `Invalid package.json version: ${expectedVersion}`);
  assert.equal(Object.keys(pkg.dependencies || {}).length, 0, 'desu-ui must remain zero runtime dependencies');

  assert.equal(skillFolders.length, 6, `Expected 6 skill folders, got ${skillFolders.length}: ${skillFolders.join(', ')}`);
  const seenVersions = new Set();
  let totalDocBytes = 0;

  for (const folder of skillFolders) {
    const skillPath = join(skillsDir, folder, 'SKILL.md');
    assert.ok(existsSync(skillPath), `Missing SKILL.md in ${folder}`);
    const rawBuf = readFileSync(skillPath);
    const content = normalize(rawBuf.toString('utf8'));
    totalDocBytes += rawBuf.byteLength;

    // Enforce per-skill byte & line ceilings
    const ceiling = SKILL_CEILINGS[folder];
    assert.ok(ceiling, `Missing ceiling config for skill ${folder}`);
    const lineCount = content.split('\n').length;
    assert.ok(rawBuf.byteLength <= ceiling.maxBytes, `${folder}/SKILL.md bytes ${rawBuf.byteLength} > ceiling ${ceiling.maxBytes}`);
    assert.ok(lineCount <= ceiling.maxLines, `${folder}/SKILL.md lines ${lineCount} > ceiling ${ceiling.maxLines}`);

    // CRLF-safe YAML frontmatter validation
    const fm = content.match(/^---\n([\s\S]*?)\n---/);
    assert.ok(fm, `Missing YAML frontmatter in ${folder}/SKILL.md`);
    assert.match(fm[1], new RegExp(`^name:\\s*${folder}$`, 'm'));
    const descMatch = fm[1].match(/^description:\s*(.+)$/m);
    assert.ok(descMatch, `Missing description in ${folder}/SKILL.md`);
    const descVal = descMatch[1].trim();
    assert.ok(
      (descVal.startsWith('"') && descVal.endsWith('"')) || !descVal.includes(': '),
      `Unquoted description containing ": " in ${folder}/SKILL.md breaks strict YAML parsers`
    );
    const verMatch = fm[1].match(/^\s*version:\s*"(\d+\.\d+\.\d+)"$/m);
    assert.ok(verMatch, `${folder} version must be valid SemVer ("X.Y.Z")`);
    seenVersions.add(verMatch[1]);

    verifyLinks(content, folder, `${folder}/SKILL.md`);
    assert.ok(!content.includes('--interactive-accent'), `Stale --interactive-accent found in ${folder}/SKILL.md`);
    assert.ok(!SECRET_RE.test(content), `Potential hardcoded secret found in ${folder}/SKILL.md`);

    if (folder !== 'desu-ui') {
      assert.ok(content.includes('Input Gate:'), `Missing side-door Input Gate in ${folder}/SKILL.md`);
    }

    const refsDir = join(skillsDir, folder, 'references');
    if (existsSync(refsDir)) {
      for (const file of readdirSync(refsDir)) {
        const refPath = join(refsDir, file);
        if (!statSync(refPath).isFile()) continue;
        const refBuf = readFileSync(refPath);
        const refContent = normalize(refBuf.toString('utf8'));
        if (file.endsWith('.md') || file.endsWith('.css')) {
          totalDocBytes += refBuf.byteLength;
        }
        assert.ok(!refContent.includes('--interactive-accent'), `Stale --interactive-accent found in ${folder}/references/${file}`);
        assert.ok(!SECRET_RE.test(refContent), `Potential hardcoded secret found in ${folder}/references/${file}`);
        if (file.endsWith('.md')) {
          verifyLinks(refContent, folder, `${folder}/references/${file}`);
        }
      }
    }
  }

  assert.equal(seenVersions.size, 1, `All skills must share one version, found: ${[...seenVersions].join(', ')}`);
  assert.equal([...seenVersions][0], expectedVersion, `Skill version must match package.json (${expectedVersion})`);
  assert.ok(totalDocBytes <= TOTAL_DOCS_MAX_BYTES, `Total skill docs/CSS bytes (${totalDocBytes}) exceeds ceiling (${TOTAL_DOCS_MAX_BYTES})`);

  // Verify README.md badge, CHANGELOG.md top entry, and secret hygiene
  const readme = normalize(readFileSync(join(repoRoot, 'README.md'), 'utf8'));
  assert.ok(readme.includes(`version-${expectedVersion}-`), `README.md version badge must match ${expectedVersion}`);
  verifyLinks(readme, 'desu-ui', 'README.md');
  assert.ok(!SECRET_RE.test(readme), 'Potential hardcoded secret in README.md');

  const changelogPath = join(repoRoot, 'CHANGELOG.md');
  assert.ok(existsSync(changelogPath), 'Missing CHANGELOG.md');
  const changelog = normalize(readFileSync(changelogPath, 'utf8'));
  assert.ok(changelog.includes(`## [${expectedVersion}]`), `CHANGELOG.md must include ## [${expectedVersion}]`);
  assert.ok(!SECRET_RE.test(changelog), 'Potential hardcoded secret in CHANGELOG.md');

  const envExample = normalize(readFileSync(join(repoRoot, '.env.example'), 'utf8'));
  assert.ok(!SECRET_RE.test(envExample), 'Real key detected in .env.example');
  assert.match(envExample, /^GEMINI_API_KEY=\s*$/m, '.env.example must keep GEMINI_API_KEY empty');
});
