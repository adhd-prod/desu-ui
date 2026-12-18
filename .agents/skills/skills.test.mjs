import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const skillsDir = dirname(fileURLToPath(import.meta.url));
const skillFolders = readdirSync(skillsDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);

function verifyLinks(content, currentFolder, sourceLabel) {
  const refs = [...content.matchAll(/(?:(desu-[\w-]+)\/)?\b((?:references|scripts)\/[\w./-]+\.(?:md|css|mjs))\b/g)];
  for (const [, targetSkill, relPath] of refs) {
    const baseDir = targetSkill ? join(skillsDir, targetSkill) : join(skillsDir, currentFolder);
    assert.ok(
      existsSync(join(baseDir, relPath)),
      `Broken link ${targetSkill ? `${targetSkill}/` : ''}${relPath} in ${sourceLabel}`
    );
  }
}

test('All skills & references have valid frontmatter, version 1.0.0, valid links, Input Gates, and no stale tokens', () => {
  assert.ok(skillFolders.length >= 5, `Expected at least 5 skill folders, got ${skillFolders.length}`);

  for (const folder of skillFolders) {
    const skillPath = join(skillsDir, folder, 'SKILL.md');
    assert.ok(existsSync(skillPath), `Missing SKILL.md in ${folder}`);
    const content = readFileSync(skillPath, 'utf8');

    const fm = content.match(/^---\n([\s\S]*?)\n---/);
    assert.ok(fm, `Missing YAML frontmatter in ${folder}/SKILL.md`);
    assert.match(fm[1], new RegExp(`^name:\\s*${folder}$`, 'm'));
    assert.match(fm[1], /^description:\s*\S+/m);
    assert.match(fm[1], /^\s*version:\s*"1\.0\.0"$/m, `${folder} version must be "1.0.0"`);

    verifyLinks(content, folder, `${folder}/SKILL.md`);
    assert.ok(!content.includes('--interactive-accent'), `Stale --interactive-accent found in ${folder}/SKILL.md`);

    // Every child skill must carry the side-door Input Gate back to desu-ui
    if (folder !== 'desu-ui') {
      assert.ok(content.includes('Input Gate:'), `Missing side-door Input Gate in ${folder}/SKILL.md`);
    }

    // Scan all references/*.md files for broken links too
    const refsDir = join(skillsDir, folder, 'references');
    if (existsSync(refsDir)) {
      for (const file of readdirSync(refsDir)) {
        if (file.endsWith('.md')) {
          const refContent = readFileSync(join(refsDir, file), 'utf8');
          verifyLinks(refContent, folder, `${folder}/references/${file}`);
        }
      }
    }
  }
});
