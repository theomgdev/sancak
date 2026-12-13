import { proper } from '../i18n/index.js';
// Seven original culture archetypes. Kingdoms in the infinite world draw one of these.
// Names, words and looks are Sancak's own.
export const CULTURES = {
  steppe: {
    id: 'steppe', name: 'Bozkır', people: 'Bozkırlılar', realmWord: 'Hanlığı', rulerTitle: 'Han', lordTitle: 'Bey', ladyTitle: 'Hatun',
    colors: ['#c49a3a', '#1f5f63', '#e9dfc8', '#8a2f22'],
    skin: [0.55, 0.75], hair: ['#1b1410', '#2b1d14', '#3a2a1c'], beard: 0.6,
    biome: ['steppe', 'plains'], music: 'hijaz',
    roofs: 'felt', stone: '#b49a74', wood: '#7a5636',
    syll: ['ar','tu','bay','ka','ra','ul','ga','ta','sen','kut','al','tay','do','ğan','er','mur','yıl','bu','ğa','çin','tek','in','öz','ay','kan','şa','man','ba','tur','göz']
  },
  north: {
    id: 'north', name: 'Kuzey', people: 'Kuzeyliler', realmWord: 'Yarlığı', rulerTitle: 'Kral', lordTitle: 'Yarl', ladyTitle: 'Leydi',
    colors: ['#2e4a6b', '#d8d2c4', '#6b2a2a', '#9aa7a8'],
    skin: [0.9, 0.98], hair: ['#c8a46a', '#8b5a2b', '#d9c08a', '#5a3a22'], beard: 0.85,
    biome: ['taiga', 'snow', 'coast'], music: 'dorian',
    roofs: 'turf', stone: '#8d8f8a', wood: '#5b4330',
    syll: ['sig','ulf','hal','dor','rik','bjor','ka','tor','vald','ein','gar','ste','run','hild','as','mund','ol','frey','brand','ing','vid','sven','ar','ny','grim']
  },
  west: {
    id: 'west', name: 'Batı', people: 'Batılılar', realmWord: 'Krallığı', rulerTitle: 'Kral', lordTitle: 'Kont', ladyTitle: 'Kontes',
    colors: ['#7a1f1f', '#d9b44a', '#2c2c34', '#e7e1d4'],
    skin: [0.82, 0.95], hair: ['#4a2f1d', '#2a1a12', '#8a6a3a', '#b07a3a'], beard: 0.5,
    biome: ['plains', 'forest', 'hills'], music: 'mixolydian',
    roofs: 'slate', stone: '#a59a88', wood: '#6a4a30',
    syll: ['al','ber','ric','mon','tes','va','len','ge','rau','mer','ot','fre','de','lan','cel','gil','ard','mar','bel','ro','her','vin','aud','sel']
  },
  desert: {
    id: 'desert', name: 'Çöl', people: 'Çöllüler', realmWord: 'Emirliği', rulerTitle: 'Sultan', lordTitle: 'Emir', ladyTitle: 'Hanım',
    colors: ['#d8c39a', '#2f6e5a', '#a8452a', '#3b2a4a'],
    skin: [0.45, 0.7], hair: ['#120d0a', '#1d1510', '#2a1d12'], beard: 0.75,
    biome: ['desert', 'oasis'], music: 'hijaz',
    roofs: 'flat', stone: '#d2b98a', wood: '#7a5a3a',
    syll: ['ha','sim','na','zir','fa','rid','ka','mil','sa','lih','ja','mal','ra','shid','ta','riq','am','ir','yu','suf','nur','an','ba','dir','qa']
  },
  empire: {
    id: 'empire', name: 'İmparatorluk', people: 'Eski Soylular', realmWord: 'Despotluğu', rulerTitle: 'Despot', lordTitle: 'Arkhon', ladyTitle: 'Arkhontissa',
    colors: ['#5a2a5e', '#c9a14a', '#efe6d2', '#2b3b5c'],
    skin: [0.75, 0.9], hair: ['#1e1510', '#3a2516', '#5a3b22'], beard: 0.55,
    biome: ['plains', 'hills', 'coast'], music: 'phrygian',
    roofs: 'tile', stone: '#cbbfa6', wood: '#6e4e34',
    syll: ['the','o','do','ra','ni','ko','las','ma','ri','os','ka','ly','pho','ros','me','ne','sto','is','ia','ze','no','vas','an','dra','kles']
  },
  forest: {
    id: 'forest', name: 'Orman', people: 'Ormanlılar', realmWord: 'Knezliği', rulerTitle: 'Veliki Knez', lordTitle: 'Knez', ladyTitle: 'Knegina',
    colors: ['#3f5a2e', '#b8442c', '#e3d6b4', '#2a2218'],
    skin: [0.85, 0.96], hair: ['#6a4a2a', '#c09a5a', '#3a2818', '#8a6a42'], beard: 0.8,
    biome: ['forest', 'taiga', 'marsh'], music: 'aeolian',
    roofs: 'thatch', stone: '#8a8270', wood: '#5a3e26',
    syll: ['vla','di','mir','sva','to','bor','ya','ro','sla','ve','dan','mi','la','go','ra','zd','bog','ni','ko','lyu','dmi','ost','ra','ve','sna']
  },
  highland: {
    id: 'highland', name: 'Yayla', people: 'Yaylalılar', realmWord: 'Birliği', rulerTitle: 'Yüce Reis', lordTitle: 'Reis', ladyTitle: 'Bayan',
    colors: ['#2f5e3a', '#c8b27a', '#3a3a5a', '#9c3b2e'],
    skin: [0.88, 0.97], hair: ['#a0522d', '#c46a2a', '#4a2f1d', '#d9a066'], beard: 0.7,
    biome: ['hills', 'mountain', 'forest'], music: 'pentatonic',
    roofs: 'thatch', stone: '#7d7a70', wood: '#4e3a28',
    syll: ['cae','dan','bri','fer','gus','mor','eth','lan','cor','mac','fi','onn','dru','ail','in','eva','rhy','brac','con','gal','tal','ys','mel','dw']
  },
};
export const CULTURE_IDS = Object.keys(CULTURES);

// Phonotactic clean-up: no word-initial ğ, no ğ after a consonant, no triple letters,
// and no clumsy vowel pile-ups at syllable joins.
function polish(s) {
  s = s.replace(/(.)\1\1+/g, '$1$1');
  s = s.replace(/^ğ/, 'g').replace(/([bcçdfghjklmnprsştvyz])ğ/g, '$1g');
  s = s.replace(/([aeıioöuü])([aeıioöuü])([aeıioöuü])/g, '$1$3');
  return s;
}
// Syllables meet by chance, and now and then they spell a word nobody wants on a map, in Turkish or in
// English ("Slave", "Göt"). Such a name gets one vowel shifted instead of a reroll: a reroll would draw
// from the RNG and move every name generated after it, which would change worlds that are already saved.
const UNLUCKY_IN = /slave|rape|shit|dick|porn|fuck|cunt|whore|göt|piç|orospu|sikiş|yarrak/;
const UNLUCKY_IS = /^(nazi|hair|ass|anal|cum|sex|fart|poop|butt|kaka|bok|sik|am|meme|kıç|tit|piss|nigga|negro)$/;
const SHIFT = { a: 'o', e: 'a', i: 'e', o: 'a', u: 'o', ı: 'a', ö: 'e', ü: 'u' };
function tame(s) {
  for (let k = 0; k < 4; k++) {
    const m = UNLUCKY_IN.exec(s) || (UNLUCKY_IS.test(s) ? { index: 0, 0: s } : null);
    if (!m) break;
    const seg = m[0], j = seg.search(/[aeıioöuü]/);
    if (j < 0) { s = s.slice(0, m.index + 1) + 'a' + s.slice(m.index + 1); continue; }
    const at = m.index + j;
    s = s.slice(0, at) + SHIFT[s[at]] + s.slice(at + 1);
  }
  return s;
}
// Turkish casing only for steppe names: a northern 'ing' must never become 'İng'
const cap = (s, culture) => { const L = culture === 'steppe' ? 'tr' : 'en'; s = tame(s.toLocaleLowerCase(L)); return proper(s.charAt(0).toLocaleUpperCase(L) + s.slice(1)); };
export function makeName(rng, culture, female = false) {
  const c = CULTURES[culture];
  const n = rng.int(2, 3);
  let s = '';
  // never the same syllable twice in a row ("Kutkutöz")
  const stutters = t => /(.{2,})\1/i.test(t);
  for (let i = 0; i < n; i++) {
    let y = rng.pick(c.syll); for (let k = 0; k < 6 && stutters(s + y); k++) y = rng.pick(c.syll);
    if (stutters(s + y) || ((s + y).length > 9 && i >= 2)) break;
    s += y;
  }
  if (female) {
    const ends = { steppe: ['ay', 'gül', 'han', 'su'], north: ['a', 'hild', 'ny', 'dis'], west: ['ine', 'a', 'elle', 'is'], desert: ['a', 'iye', 'ra', 'na'], empire: ['ia', 'a', 'ene', 'ina'], forest: ['a', 'ka', 'ya', 'na'], highland: ['ann', 'wen', 'a', 'ith'] }[culture];
    let e = rng.pick(ends); for (let k = 0; k < 4 && stutters(s + e); k++) e = rng.pick(ends);
    s += e;
  }
  return cap(polish(s), culture);
}
// a bare name for a river, a range or a forest: two or three syllables, no town ending
export function makeFeatureName(rng, culture) {
  const c = CULTURES[culture];
  const a = rng.pick(c.syll); let b = rng.pick(c.syll); for (let i = 0; i < 6 && b === a; i++) b = rng.pick(c.syll);
  let s = a + b; if (s.length < 5) { const e = rng.pick(c.syll); if (e !== b) s += e; }
  return cap(polish(s), culture);
}
export function makePlaceName(rng, culture) {
  const c = CULTURES[culture];
  const suffix = { steppe: ['kent', 'balık', 'yurt', 'ordu', ''], north: ['heim', 'vik', 'stad', 'fjord', ''], west: ['mont', 'burg', 'val', 'court', ''], desert: ['abad', 'iye', 'qasr', 'ra', ''], empire: ['polis', 'ion', 'eia', 'kastro', ''], forest: ['grad', 'sk', 'ov', 'mir', ''], highland: ['dun', 'ach', 'more', 'glen', ''] }[culture];
  // never the same syllable twice in a row ("Kaka", "Ultektek")
  const a = rng.pick(c.syll); let b = rng.pick(c.syll); for (let i = 0; i < 6 && b === a; i++) b = rng.pick(c.syll);
  let s = a + b;
  let extra = rng.chance(0.5) ? rng.pick(c.syll) : '';
  if (extra === b || extra === a) extra = '';
  const suf = rng.pick(suffix);
  if ((s + extra + suf).length <= 12) s += extra;
  return cap(polish(s + suf), culture);
}
