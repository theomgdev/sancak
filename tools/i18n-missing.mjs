// Lists strings a language still lacks. Usage: node tools/i18n-missing.mjs en
// It looks at every t('…') call, and at every plain quoted string in src/ that holds Turkish letters or
// reads like a sentence, so translators see the texts players meet most. Strings with ${…} are skipped:
// wrap those in t('… {name} …', { name }) first so they can be translated.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const lang = process.argv[2] || 'en';
const dict = (await import(`../src/i18n/${lang}.js`)).default;
const files = [];
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) { if (!p.includes('i18n') && !p.includes('vendor')) walk(p); } else if (p.endsWith('.js')) files.push(p); } })('src');

const seen = new Map();
const TR = /[çğıöşüÇĞİÖŞÜâî]/;
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/\b(?:t|T|Tt|tx|TX[a-z]?)\('((?:[^'\\]|\\.)*)'/g)) seen.set(m[1], f);
  for (const m of src.matchAll(/'((?:[^'\\\n]|\\.){3,})'/g)) {
    const s = m[1];
    if (s.includes('${') || /^[a-z0-9_.\-/#:]+$/i.test(s)) continue;
    if (TR.test(s) || / /.test(s)) seen.set(s, seen.get(s) || f);
  }
}
const missing = [...seen].filter(([s]) => dict[s] == null);
const byFile = {};
for (const [s, f] of missing) (byFile[f] ||= []).push(s);
for (const [f, list] of Object.entries(byFile)) { console.log(`\n# ${f} (${list.length})`); for (const s of list.slice(0, 400)) console.log('  ' + JSON.stringify(s)); }
console.log(`\n${lang}: ${seen.size - missing.length} of ${seen.size} texts translated (${Math.round(100 * (seen.size - missing.length) / seen.size)}%).`);
