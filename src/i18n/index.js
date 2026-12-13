// Sancak — languages. The game is written in Turkish; every other language is a dictionary keyed by the
// Turkish text itself, so a string that has no translation yet simply shows in Turkish. Translating is
// adding lines to a dictionary file: no code changes, no keys to invent. `node tools/i18n-missing.mjs en`
// lists the strings the code wraps that a language still lacks.
import EN from './en.js';

export const LANGS = { tr: 'Türkçe', en: 'English' };
const DICTS = { en: EN };
const KEY = 'sancak.lang';

function detect() {
  try { const s = globalThis.localStorage?.getItem(KEY); if (s && LANGS[s]) return s; } catch { /* private mode */ }
  const nav = (globalThis.navigator?.language || 'tr').toLowerCase();
  return nav.startsWith('tr') ? 'tr' : (DICTS[nav.slice(0, 2)] ? nav.slice(0, 2) : 'en');
}
export let LANG = typeof document === 'undefined' ? 'tr' : detect();
let dict = DICTS[LANG] || null;
if (typeof document !== 'undefined') document.documentElement.lang = LANG;

/** Translate a Turkish source string; {name} placeholders are filled from vars. */
export function t(src, vars) {
  let s = src;
  if (dict && typeof src === 'string') { const v = dict[src]; if (v != null) s = v; }
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
  return s;
}
/** Only for exact matches of whole texts, used by the DOM helpers; quiet and cheap when Turkish. */
export const tx = s => (dict && typeof s === 'string' && dict[s] != null ? dict[s] : s);
export function setLang(l) {
  if (!LANGS[l]) return;
  try { globalThis.localStorage?.setItem(KEY, l); } catch { /* ignore */ }
  LANG = l; dict = DICTS[l] || null;
}
