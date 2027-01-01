import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';

test('release tool rejects CRLF from a Windows editor and stamps exact LF bytes', t => {
  const dir = mkdtempSync(join(tmpdir(), 'sancak-stamp-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const sub of ['tools','src','icons','fonts','css']) mkdirSync(join(dir, sub));
  copyFileSync(new URL('../tools/stamp.mjs', import.meta.url), join(dir,'tools/stamp.mjs'));
  const run = () => spawnSync(process.execPath, ['tools/stamp.mjs'], {cwd:dir, encoding:'utf8'});
  const page = '<script type="module"></script>\n';
  for (const path of ['index.html','tools/studio.html']) writeFileSync(join(dir,path), page);
  for (const path of ['sw.js','manifest.webmanifest']) writeFileSync(join(dir,path), '{}\n');
  const source = join(dir,'src/main.js');
  writeFileSync(source, 'export {};\r\n');
  const bad = run();
  assert.notEqual(bad.status,0);
  assert.match(bad.stderr,/main\.js: save with LF/);
  assert.equal(readFileSync(join(dir,'index.html'),'utf8'),page);
  writeFileSync(source, 'export {};\n');
  const good = run();
  assert.equal(good.status,0,good.stderr);
  const digest = createHash('sha1').update(readFileSync(source)).digest('hex');
  assert.ok(readFileSync(join(dir,'offline.js'),'utf8').includes(digest));
});
