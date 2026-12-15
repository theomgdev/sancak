// Sancak — languages. The game is written in Turkish; every other language is a dictionary keyed by the
// Turkish text itself, so a string that has no translation yet simply shows in Turkish. Translating is
// adding lines to a dictionary file: no code changes, no keys to invent. `node tools/i18n-missing.mjs en`
// lists the strings the code wraps that a language still lacks.
import EN, { PATTERNS as EN_PATTERNS } from './en.js';

export const LANGS = { tr: 'Türkçe', en: 'English (beta)' };
const DICTS = { en: EN };
const PATTERNS = { en: EN_PATTERNS };
const KEY = 'sancak.lang';

// Turkish until the player picks another language: the English dictionary is still young, and a
// half-translated game should be something one chooses, not something one lands in.
function detect() {
  try { const s = globalThis.localStorage?.getItem(KEY); if (s && LANGS[s]) return s; } catch { /* private mode */ }
  return 'tr';
}
export let LANG = typeof document === 'undefined' ? 'tr' : detect();
let dict = DICTS[LANG] || null, pats = PATTERNS[LANG] || [];
const BASE_TITLE = typeof document !== 'undefined' ? document.title : '';
if (typeof document !== 'undefined') { document.documentElement.lang = LANG; if (dict?.[BASE_TITLE]) document.title = dict[BASE_TITLE]; }

/** The number format for the current language: thousands and decimals the way its readers write them. */
export const locale = () => (LANG === 'en' ? 'en-GB' : 'tr-TR');
/** A decimal written with the current language's separator: 5,5 in Turkish, 5.5 in English. */
export const dsep = s => (LANG === 'en' ? String(s) : String(s).replace('.', ','));

/** Translate a Turkish source string; {name} placeholders are filled from vars. */
export function t(src, vars) {
  let s = src;
  if (dict && typeof src === 'string') {
    const v = dict[src];
    if (v != null) s = v;
    // composed HTML with no whole-string entry: each text run between tags is looked up on its own, placeholders intact
    else if (src.includes('<')) s = src.replace(/>([^<>]*[^\s<>][^<>]*)</g, (m, inner) => { const r = runTx(inner); return r === inner ? m : '>' + r + '<'; });
  }
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
  return s;
}
/** Whole texts, used by the DOM helpers; quiet and cheap when Turkish. An exact dictionary match first, then
 *  a number-and-unit pattern (12 altın), then a ' · '-joined line part by part (Silah I · 22 hasar). */
/** Generated proper names (people, places, rivers). A name that happens to spell a Turkish word (Kara, Kama) is never translated. */
export const PROPER = new Set();
export const proper = s => {
  if (s) {
    PROPER.add(s);
    if (PROPER.size > 8000) {
      let drop = 1000;
      for (const k of PROPER) { PROPER.delete(k); if (--drop <= 0) break; }
    }
  }
  return s;
};
export const tx = s => {
  if (!dict || typeof s !== 'string') return s;
  if (PROPER.has(s)) return s;
  const d = dict[s];
  if (d != null) return d;
  const w = s.trim();
  if (!w || w.length > 160 || PROPER.has(w)) return s;
  if (w !== s && dict[w] != null) return s.replace(w, dict[w]);
  for (const [re, rep] of pats) if (re.test(w)) return s.replace(w, w.replace(re, rep));
  const n = /^(.*\S) ([−+\-]?[\d.,]+(?: ?\/ ?[\d.,]+)?%?)$/.exec(w);
  if (n && dict[n[1]] != null) return s.replace(w, `${dict[n[1]]} ${n[2]}`);
  const c = /^(.*\S) \((\d+)\)$/.exec(w);
  if (c && dict[c[1]] != null) return s.replace(w, `${dict[c[1]]} (${c[2]})`);
  const lead = /^(·|—|,) (.+)$/.exec(w);
  if (lead) { const r = tx(lead[2]); if (r !== lead[2]) return s.replace(w, `${lead[1]} ${r}`); }
  if (w.includes(' · ')) { const parts = w.split(' · '), out = parts.map(tx); if (out.some((x, i) => x !== parts[i])) return s.replace(w, out.join(' · ')); }
  const comp = composeTx(w);
  if (comp) return s.replace(w, comp);
  return s;
};
// Crafted names are built from parts: "Usta İşi Çelik Pul Gövde Zırhı". When every capitalised piece is a
// dictionary word, the English name reads in the same order (Masterwork Steel Scale Body Armour).
function composeTx(w, depth = 0) {
  if (depth > 5 || w.length > 80) return null;
  const words = w.split(' ');
  if (words.length < 2 || words.length > 7 || !words.every(x => /^[A-ZÇĞİÖŞÜ]/.test(x))) return null;
  for (let i = 1; i < words.length; i++) {
    const left = words.slice(0, i).join(' '), right = words.slice(i).join(' ');
    const L = dict[left] ?? composeTx(left, depth + 1);
    if (L == null) continue;
    const R = dict[right] ?? composeTx(right, depth + 1);
    if (R != null) return `${L} ${R}`;
  }
  return null;
}
/** A whole sentence that was stored already filled in (an old save's chronicle line, written in Turkish): find the
 *  dictionary template it was built from, then rebuild the English one with the same names. Plain text only. */
let sentRes = null;
const reEsc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const sentTx = s => {
  if (!dict || typeof s !== 'string' || !s || dict[s] != null) return tx(s);
  if (!sentRes) {
    sentRes = [];
    for (const k in dict) {
      if (k.length < 12 || !k.includes('{p1}') || k.includes('<') || typeof dict[k] !== 'string') continue;
      const names = [...k.matchAll(/\{(p\d+)\}/g)].map(m => m[1]);
      const lit = k.split(/\{p\d+\}/);
      if (lit.some((x, i) => i > 0 && i < lit.length - 1 && !x)) continue; // two names side by side cannot be told apart
      sentRes.push([new RegExp('^' + lit.map(reEsc).join('(.+?)') + '$'), names, dict[k]]);
    }
  }
  for (const [re, names, en] of sentRes) {
    const m = re.exec(s); if (!m) continue;
    const v = {}; names.forEach((n, i) => { v[n] = cultTx(m[i + 1]); });
    return en.replace(/\{(p\d+)\}/g, (x, n) => v[n] ?? x);
  }
  return tx(s);
};
/** Culture words (peoples, realm nouns, titles) whose bare form clashes with an ordinary word: Han is a ruler here, not an inn; Birlik is a union, not a troop. */
const CULT_EN = { Han: 'Khan', Birlik: 'Union', Hanlık: 'Khanate', Yarlık: 'Jarldom', Krallık: 'Kingdom', Emirlik: 'Emirate', Despotluk: 'Despotate', Knezlik: 'Principality' };
export const cultTx = s => (dict && typeof s === 'string' && CULT_EN[s] ? CULT_EN[s] : tx(s));
/** HTML text: the whole string if the dictionary has it, else each tag-free paragraph or list item on its own. */
function runTx(inner) {
  const v = dict[inner]; if (v != null) return v;
  const tr = inner.trim(); const w = tr !== inner && dict[tr];
  if (w != null && w !== false) return inner.replace(tr, w);
  return tx(inner);
}
export const txHtml = s => {
  if (!dict || typeof s !== 'string') return s;
  if (dict[s] != null) return dict[s];
  // each plain text run between tags (a <p class="muted">, an <i>, a <span>) on its own, so a composed paragraph still
  // translates the parts the dictionary knows
  return s.replace(/>([^<>]*[^\s<>][^<>]*)</g, (m, inner) => { const r = tx(inner); return r === inner ? m : '>' + r + '<'; });
};
export function setLang(l) {
  if (!LANGS[l]) return;
  try { globalThis.localStorage?.setItem(KEY, l); } catch { /* ignore */ }
  LANG = l; dict = DICTS[l] || null; pats = PATTERNS[l] || [];
  if (typeof document !== 'undefined') {
    document.documentElement.lang = l;
    if (BASE_TITLE) document.title = dict?.[BASE_TITLE] || BASE_TITLE;
  }
}
