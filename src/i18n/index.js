// Sancak — languages. The game is written in Turkish; every other language is a dictionary keyed by the
// Turkish text itself, so a string that has no translation yet simply shows in Turkish. Translating is
// adding lines to a dictionary file: no code changes, no keys to invent. `node tools/i18n-missing.mjs en`
// lists the strings the code wraps that a language still lacks.
import EN from './en.js';

export const LANGS = { tr: 'Türkçe', en: 'English (beta)' };
const DICTS = { en: EN };
const KEY = 'sancak.lang';

// Turkish until the player picks another language: the English dictionary is still young, and a
// half-translated game should be something one chooses, not something one lands in.
function detect() {
  try { const s = globalThis.localStorage?.getItem(KEY); if (s && LANGS[s]) return s; } catch { /* private mode */ }
  return 'tr';
}
export let LANG = typeof document === 'undefined' ? 'tr' : detect();
let dict = DICTS[LANG] || null;
if (typeof document !== 'undefined') { document.documentElement.lang = LANG; if (dict?.[document.title]) document.title = dict[document.title]; }

/** The number format for the current language: thousands and decimals the way its readers write them. */
export const locale = () => (LANG === 'en' ? 'en-GB' : 'tr-TR');
/** A decimal written with the current language's separator: 5,5 in Turkish, 5.5 in English. */
export const dsep = s => (LANG === 'en' ? String(s) : String(s).replace('.', ','));

/** Translate a Turkish source string; {name} placeholders are filled from vars. */
export function t(src, vars) {
  let s = src;
  if (dict && typeof src === 'string') { const v = dict[src]; if (v != null) s = v; }
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
  return s;
}
/** Only for exact matches of whole texts, used by the DOM helpers; quiet and cheap when Turkish. */
export const tx = s => (dict && typeof s === 'string' && dict[s] != null ? dict[s] : s);
/** HTML text: the whole string if the dictionary has it, else each tag-free paragraph or list item on its own. */
export const txHtml = s => {
  if (!dict || typeof s !== 'string') return s;
  if (dict[s] != null) return dict[s];
  return s.replace(/(<(p|li|b|i|small)>)([^<]+)(<\/\2>)/g, (m, a, tag, inner, b) => (dict[inner] != null ? a + dict[inner] + b : m));
};
export function setLang(l) {
  if (!LANGS[l]) return;
  try { globalThis.localStorage?.setItem(KEY, l); } catch { /* ignore */ }
  LANG = l; dict = DICTS[l] || null;
}
