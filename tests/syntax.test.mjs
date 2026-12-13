// Every module parses as an ES module. `node --check x.js` is lenient outside a "type": "module" package,
// so each file is checked under an .mjs name; a broken module would otherwise only show as a black page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync, copyFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : []; });

test('every source module parses as an ES module', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sancak-syntax-')), bad = [];
  for (const f of walk('src')) {
    const copy = join(dir, 'm.mjs'); copyFileSync(f, copy);
    const r = spawnSync(process.execPath, ['--check', copy], { encoding: 'utf8' });
    if (r.status !== 0) bad.push(`${f}: ${(r.stderr.split('\n').find(l => /Error/.test(l)) || '').trim()}`);
  }
  assert.deepEqual(bad, []);
});
