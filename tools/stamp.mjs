// Writes an import map into index.html that pins every module under src/ to a hash of its contents.
// The page only stamps main.js itself; without this, a browser that cached an older ui/realm.js could
// mix it with a newer encyclopedia.js for up to ten minutes after a deploy and fail on a missing export.
// Unchanged files keep their hash, so they stay cached between deploys.
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const files = [];
(function walk(d) { for (const n of readdirSync(d).sort()) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (n.endsWith('.js')) files.push(p); } })(join(root, 'src'));
const imports = {};
for (const f of files) { const rel = './' + relative(root, f).split('\\').join('/'); imports[rel] = rel + '?v=' + createHash('sha1').update(readFileSync(f)).digest('hex').slice(0, 10); }
const tag = '<script type="importmap">' + JSON.stringify({ imports }) + '</script>';
const html = readFileSync(join(root, 'index.html'), 'utf8');
const re = /<script type="importmap">[\s\S]*?<\/script>/;
const out = re.test(html) ? html.replace(re, tag) : html.replace(/(<script type="module")/, tag + '\n$1');
const stamped = out.replace(/((?:css\/[\w-]+\.css|src\/main\.js))\?v=[\da-f]+/g, (_, path) =>
  path + '?v=' + parseInt(createHash('sha1').update(readFileSync(join(root, path))).digest('hex').slice(0, 10), 16));
writeFileSync(join(root, 'index.html'), stamped);
console.log('import map: ' + files.length + ' modules');
