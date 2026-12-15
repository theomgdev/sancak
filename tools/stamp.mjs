// Pin the game and studio to the same versions of their shared drawing code.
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
function stamp(dir, page, map) {
  const tag = '<script type="importmap">' + JSON.stringify({ imports: map }) + '</script>';
  const html = readFileSync(join(dir, page), 'utf8');
  const re = /<script type="importmap">[\s\S]*?<\/script>/;
  const out = re.test(html) ? html.replace(re, tag) : html.replace(/(<script type="module")/, tag + '\n$1');
  const stamped = out.replace(/((?:src|href)=")(css\/[\w-]+\.css|src\/main\.js|\.\/studio\.js)(?:\?v=[\da-f]+)?(?=")/g,
    (_, prefix, path) => {
      const digest = createHash('sha1').update(readFileSync(join(dir, path))).digest('hex');
      return prefix + path + '?v=' + parseInt(digest.slice(0,10),16);
    });
  if (html !== stamped) writeFileSync(join(dir, page), stamped);
}
stamp(root, 'index.html', imports);
stamp(join(root,'tools'), 'studio.html', Object.fromEntries(Object.entries(imports).map(([key,url]) => ['.'+key, '.'+url])));
console.log('import map: ' + files.length + ' modules');
