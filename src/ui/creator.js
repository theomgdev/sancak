import { brush, fir } from '../gfx/folio.js';
// Sancak — character creation. A full-viewport, cinematic sequence of five chapters:
// Kültür → Köken → Yüz → Arma → İsim & Özet. Pure helpers are exported for tests;
// everything touching the DOM runs only inside openCreator().
import { t as Tt, tx as TXk, cultTx as CXk, LANG as LANGk } from '../i18n/index.js';
import { RNG, hash, hashStr, clamp, lerp } from '../core/rng.js';
import { Noise2 } from '../core/noise.js';
import { CULTURES, CULTURE_IDS, makeName } from '../data/cultures.js';
import { BACKGROUNDS } from '../data/flavor.js';
import { ATTRIBUTES, ATTRIBUTE_INDEX, SKILLS, SKILL_INDEX } from '../data/skills.js';
import { ITEMS } from '../data/items.js';
import { GOODS } from '../data/goods.js';
import { randomFaceForCreator, renderPortrait, PORTRAIT_INFO } from '../gfx/portrait.js';
import { makeBanner, renderShield, renderBanner, renderCharge, BANNER_OPTIONS, mutateBanner, bannerColors, tinctureRuleOK } from '../gfx/heraldry.js';
import { clanName } from '../sim/game.js';

// ui.js registers a window listener at import time, so it is only loaded where a DOM exists.
const HAS_DOM = typeof window !== 'undefined' && typeof document !== 'undefined';
const UI = HAS_DOM ? await import('./ui.js') : null;

// =============================================================================================
// DATA & PURE HELPERS (node-safe)
// =============================================================================================
export const CULTURE_LORE = {
  steppe: {
    tagline: 'Rüzgârın ve atın halkı',
    text: 'Keçe otağlar, ufka dek uzanan otlaklar, kartal tüyünden oklar. Bozkırlı savaşı at sırtında, barışı kımız tasının başında bilir; bir obanın sınırı ancak atının yorulduğu yerdir.',
    strengths: ['Atlı okçular', 'Hızlı akınlar', 'Uzun yollara dayanıklılık'],
  },
  north: {
    tagline: 'Fiyortların ve kürek sesinin halkı',
    text: 'Çimen damlı uzun salonlar, tuzla kararmış tekneler, ocak başında söylenen bitmez destanlar. Kuzeyli kışa direnmeyi, kalkan duvarında ölmeyi ve öldükten sonra şarkılarda yaşamayı öğrenir.',
    strengths: ['Ağır piyade', 'Baltacılar', 'Kalkan duvarı'],
  },
  west: {
    tagline: 'Yeminin ve tımarın halkı',
    text: 'Arduvaz çatılı şatolar, çan kuleleri, ekili tarlalar arasında uzanan taş yollar. Batılı için dünya bir merdivendir; her basamağın bir yemini, her yeminin bir kılıcı vardır.',
    strengths: ['Zırhlı süvari', 'Arbaletçiler', 'Sağlam kaleler'],
  },
  desert: {
    tagline: 'Vahaların ve kervan yollarının halkı',
    text: 'Serin avlular, düz damlar, yıldızlarla yön bulan kervanlar. Çöllü kum fırtınasının ardında ne olduğunu sabırla bekler; pazarlığı da, kılıcı da aynı inceliktedir.',
    strengths: ['Hafif süvari', 'Ciritçiler', 'Ticaret'],
  },
  empire: {
    tagline: 'Eski yasaların yorgun bekçileri',
    text: 'Mozaik döşeli meydanlar, kiremit çatılar, yarısı yıkık su kemerleri. Bir zamanlar dünyayı yöneten bir düzenin mirasçıları, hâlâ disiplinle yürür ve hâlâ eski haritalara bakar.',
    strengths: ['Mızrak safları', 'Kuşatma bilgisi', 'Düzenli ordular'],
  },
  forest: {
    tagline: 'Kayın ormanlarının ve ayı postunun halkı',
    text: 'Saz damlı ahşap kasabalar, uçsuz bucaksız ormanlar, kurt ulumasıyla gelen kış. Ormanlı ağacın dilini bilir; okunu dalların arasından, düşmanını gölgesinden tanır.',
    strengths: ['Okçular', 'Mızraklı piyade', 'Pusu'],
  },
  highland: {
    tagline: 'Sisli tepelerin ve klan yeminlerinin halkı',
    text: 'Taş ve saz evler, gece yarısı sığır baskınları, babadan oğula geçen kan davaları. Yaylalı dağı sırtında taşır; inatçı, gururlu ve öfkesi dinene dek yorulmaz.',
    strengths: ['Hafif piyade', 'Çift el silahlar', 'Sarp arazi'],
  },
};

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
export const STEPS = [
  { id: 'culture', label: 'Kültür', title: 'Hangi halktansın?', lead: 'Doğduğun toprak dilini, yüzünü ve ilk kılıcını belirler.' },
  { id: 'background', label: 'Köken', title: 'Hayatın nasıl geçti?', lead: 'Çocukluğundan bugüne seni sen yapan yollar.' },
  { id: 'face', label: 'Yüz', title: 'Aynaya bak', lead: 'Rüzgârın, güneşin ve yılların yüzüne çizdiği çizgiler.' },
  { id: 'arms', label: 'Arma', title: 'Sancağını diz', lead: 'Bir gün ordular bu renklerin ardından yürüyecek.' },
  { id: 'summary', label: 'İsim', title: 'Adın ne olacak?', lead: 'Vakanüvis kalemini mürekkebe batırdı.' },
];

const STAGE_META = {
  origin: { label: 'Doğum', title: 'Nerede doğdun?' },
  childhood: { label: 'Çocukluk', title: 'Çocukluğun nasıl geçti?' },
  youth: { label: 'Gençlik', title: 'Gençliğinde hangi yola saptın?' },
  adulthood: { label: 'Yetişkinlik', title: 'Geçimini nasıl sağladın?' },
  calling: { label: 'Yola Çıkış', title: 'Seni yollara düşüren neydi?' },
};
// The same engraved charges as the banner editor. A seal identifies a
// story by its stable id, independently of culture, language and order.
const STORY_SEAL = {
  herder:'stag', smith:'axes', merchant_child:'wheel', noble_child:'tower', street:'key',
  foundling:'star8', fisher:'fish', farmhand:'tree', stable:'horseshoe', miner:'tamga3',
  caravan:'wheel', guard:'tower', hunter:'bow', scholar:'lily', gang:'wolf',
  squire:'sword', sailor:'ship', wrestler:'bear', performer:'star8', pilgrim:'sun',
  mercenary:'sword', trader:'wheel', scout:'horse', courtier:'tower', smuggler:'crescent',
  healer:'lily', homeless:'hand', heir:'crown', farmer:'tree', hermit:'star8',
  outlaw:'wolf', pitfighter:'axes',
  revenge:'sword', wanderlust:'sun', exile:'ship', ambition:'crown', oath:'knot',
  lostlove:'rose', prophecy:'crescent', debt:'key', captivity:'eagle',
};
export const STAGE_IDS = ['origin', 'childhood', 'youth', 'adulthood', 'calling'];

export function resolveOption(opt, culture) {
  if (!opt) return null;
  const text = (opt.cultureText && opt.cultureText[culture]) || opt.text;
  const out = { ...opt, text };
  delete out.cultureText;
  return out;
}
// Every stage with its options already resolved for the culture.
export function backgroundStages(culture) {
  const cid = CULTURES[culture] ? culture : 'west';
  return STAGE_IDS.map(id => {
    const raw = id === 'origin' ? [{ id: 'origin_' + cid, ...BACKGROUNDS.origin[cid] }] : (BACKGROUNDS[id] || []);
    return { id, ...STAGE_META[id], options: raw.map(o => ({ ...resolveOption(o, cid), stage: id })) };
  });
}
// picks: {childhood: id, youth: id, ...} → ordered list of resolved stage objects
export function chosenBackground(culture, picks = {}) {
  const out = [];
  for (const st of backgroundStages(culture)) {
    const o = st.id === 'origin' ? st.options[0] : st.options.find(x => x.id === picks[st.id]);
    if (o) out.push(o);
  }
  return out;
}
export const BASE_ATTR = 2, BASE_SKILL = 5, BASE_GOLD = 1000, BASE_TROOPS = 6;
export const BASE_GOODS = { grain: 8, meat: 3, horses: 1 };
export function backgroundTotals(list = []) {
  const attrs = Object.fromEntries(ATTRIBUTES.map(a => [a.id, BASE_ATTR]));
  const skills = Object.fromEntries(SKILLS.map(s => [s.id, BASE_SKILL]));
  const focus = Object.fromEntries(SKILLS.map(s => [s.id, 0]));
  let gold = BASE_GOLD, renown = 0, troops = BASE_TROOPS, kit = null, kitTier = 1;
  const goods = { ...BASE_GOODS };
  for (const b of list) {
    if (!b) continue;
    for (const [k, v] of Object.entries(b.attrs || {})) attrs[k] = (attrs[k] || 0) + v;
    for (const [k, v] of Object.entries(b.skills || {})) { skills[k] = (skills[k] || 0) + v; focus[k] = Math.min(5, (focus[k] || 0) + 1); }
    for (const [k, v] of Object.entries(b.goods || {})) goods[k] = (goods[k] || 0) + v;
    gold += b.gold || 0; renown += b.renown || 0; troops += b.troops || 0;
    if (b.kit) kit = b.kit;
    if (b.kitTier) kitTier = Math.max(kitTier, b.kitTier);
  }
  for (const k of Object.keys(goods)) if (goods[k] <= 0) delete goods[k];
  return { attrs, skills, focus, gold: Math.max(0, gold), renown, troops: Math.max(0, troops), goods, kit, kitTier };
}

function bestOf(type, culture, fallback, maxTier = 1) {
  const pool = Object.values(ITEMS).filter(i => i.type === type && i.tier <= maxTier);
  const own = pool.filter(i => i.culture === culture).sort((a, b) => b.tier - a.tier || b.price - a.price)[0];
  if (own) return own.id;
  if (fallback && ITEMS[fallback]) return fallback;
  const gen = pool.filter(i => !i.culture).sort((a, b) => b.tier - a.tier || b.price - a.price)[0];
  return gen ? gen.id : null;
}
// 3–5 humble starting items: a weapon (by the strongest weapon skill), body armour and a head piece,
// plus a shield/spear/bow and boots when they fit.
export function pickStartingKit(culture, background = []) {
  const tot = backgroundTotals(background), sk = tot.skills, mt = tot.kitTier;
  if (tot.kit) return tot.kit.filter(id => ITEMS[id]);
  const weapons = ['oneHanded', 'twoHanded', 'polearm', 'bow', 'throwing', 'crossbow'];
  const best = weapons.reduce((a, b) => (sk[b] > sk[a] ? b : a), 'oneHanded');
  const melee = bestOf('1h', culture, 'short_sword', mt);
  const body = bestOf('body', culture, 'gambeson', mt);
  const head = bestOf('head', culture, 'leather_cap', mt);
  const legs = bestOf('legs', culture, 'leather_boots', mt);
  let kit;
  if (best === 'bow') kit = ['hunting_bow', 'arrows', melee, body, head];
  else if (best === 'polearm') kit = ['spear', melee, body, head, legs];
  else if (best === 'twoHanded') kit = [bestOf('2h', culture, 'wood_axe'), melee, body, head, legs];
  else kit = [melee, bestOf('shield', culture, 'wood_shield'), body, head, legs];
  return [...new Set(kit.filter(id => id && ITEMS[id]))].slice(0, 5);
}

const validName = s => !!String(s || '').trim() && !/[<>]/.test(s);
const cleanName = s => String(s || '').replace(/[<>]/g, '').trim();
const language = (tr, en) => LANGk === 'en' ? en : tr;

export function buildCreatorResult(st) {
  const background = chosenBackground(st.culture, st.picks);
  const totals = backgroundTotals(background);
  return {
    culture: st.culture, female: !!st.female, age: Math.round(clamp(st.age ?? 22, 18, 40)),
    name: cleanName(st.name) || 'Adsız', clanName: cleanName(st.clanName) || 'Adsız Hanedan',
    genes: { ...st.genes }, banner: { ...st.banner }, bannerColor: bannerColors(st.banner).primary,
    background, kit: pickStartingKit(st.culture, background), gold: totals.gold, renown: totals.renown,
    startTroops: totals.troops, startGoods: totals.goods,
  };
}

// ---- face editor metadata ----
export const GENE_GROUPS = [
  { id: 'face', label: 'Yüz', genes: [['faceW', 'Yüz genişliği'], ['faceL', 'Yüz uzunluğu'], ['jaw', 'Çene kemiği'], ['chin', 'Çene ucu'], ['cheek', 'Elmacık kemiği'], ['cheekFull', 'Yanak dolgunluğu'], ['brow', 'Alın çıkıntısı'], ['earSize', 'Kulak boyu'], ['earOut', 'Kulak açıklığı'], ['neckW', 'Boyun kalınlığı'], ['yaw', 'Baş yönü', -0.35, 0.35], ['tilt', 'Baş eğimi', -0.08, 0.08]] },
  { id: 'eyes', label: 'Gözler', genes: [['eyeSize', 'Göz büyüklüğü'], ['eyeGap', 'Göz arası'], ['eyeTilt', 'Göz eğimi'], ['eyeShape', 'Göz biçimi'], ['lid', 'Göz kapağı'], ['browThick', 'Kaş kalınlığı'], ['browArch', 'Kaş kavisi']], picks: ['eyeColor'] },
  { id: 'nose', label: 'Burun', genes: [['noseLen', 'Burun uzunluğu'], ['noseW', 'Burun genişliği'], ['noseBridge', 'Burun kemeri'], ['noseTip', 'Burun ucu'], ['noseUp', 'Kalkık burun']] },
  { id: 'mouth', label: 'Ağız', genes: [['mouthW', 'Ağız genişliği'], ['lipU', 'Üst dudak'], ['lipL', 'Alt dudak'], ['mouthCurve', 'Ağız kıvrımı']] },
  { id: 'hair', label: 'Saç', genes: [['hairCurl', 'Kıvırcıklık'], ['hairLine', 'Saç çizgisi'], ['bald', 'Kellik', 0, 1, 'm'], ['greyAge', 'Ağarma yaşı', 30, 68, null, 1]], picks: ['hairStyle', 'hairColor'] },
  { id: 'beard', label: 'Sakal', genes: [['beardDensity', 'Sakal sıklığı', 0, 1, 'm']], picks: ['beard'] },
  { id: 'skin', label: 'Ten', genes: [['skin', 'Ten açıklığı', 0.4, 1], ['skinHue', 'Ten alt tonu', -1, 1], ['blush', 'Al yanak'], ['freckles', 'Çil']], picks: ['scar', 'mole'] },
].map(gr => ({ ...gr, genes: gr.genes.map(([k, label, min = 0, max = 1, sex = null, step = 0.01]) => ({ k, label, min, max, sex, step })) }));

export const HAIR_NAMES = { shaved: 'Kazınmış', braids: 'Örgülü', short: 'Kısa', long: 'Uzun', queue: 'Perçem', cropped: 'Kırpık', swept: 'Geriye taranmış', shaggy: 'Dağınık', bowl: 'Kâse kesim', curly: 'Kıvırcık', twinbraids: 'Çift örgü', braid: 'Tek örgü', bun: 'Topuz', crownbraid: 'Taç örgü', wavy: 'Dalgalı', curlyF: 'Bukleli' };
export const BEARD_NAMES = { none: 'Yok', moustache: 'Bıyık', droopy: 'Pala bıyık', goatee: 'Keçi sakal', short: 'Kısa', full: 'Gür', long: 'Uzun', braided: 'Örgülü', forked: 'Çatal', stubble: 'Kirli sakal', chinstrap: 'Çene sakalı' };
export const EYE_NAMES = { darkBrown: 'Kara', brown: 'Kahve', hazel: 'Ela', amber: 'Kehribar', green: 'Yeşil', grey: 'Gri', blue: 'Mavi', pale: 'Buz mavisi' };
const SCAR_NAMES = { cheek: 'Yanak', brow: 'Kaş', lip: 'Dudak', chin: 'Çene', forehead: 'Alın', eye: 'Göz' };
const HAIR_COLORS = ['#120d0a', '#1b1410', '#2b1d14', '#3a2a1c', '#4a2f1d', '#5a3a22', '#6a4a2a', '#8b5a2b', '#8a3e1c', '#a0522d', '#b0602a', '#c46a2a', '#c09a5a', '#c8a46a', '#d9a066', '#d8b878', '#d9c08a', '#8a8278'];
const MOODS = [['neutral', 'Sakin'], ['happy', 'Güler'], ['angry', 'Öfkeli'], ['sad', 'Hüzünlü']];

// The creator allows ages 18–40. Keep the first future portrait at least a decade away.
export function previewAges(age) {
  const next = Math.max(38, age + 10);
  return [age, next, next + 14, next + 28];
}

export function hairStylesFor(culture, female) {
  const tbl = female ? PORTRAIT_INFO.hairStylesFemale : PORTRAIT_INFO.hairStylesMale;
  const own = tbl[culture] || [];
  const all = new Set(own); for (const l of Object.values(tbl)) for (const s of l) all.add(s);
  return [...all];
}
export function beardsFor(culture) {
  const own = PORTRAIT_INFO.beards[culture] || [];
  const all = new Set(['none', ...own]); for (const l of Object.values(PORTRAIT_INFO.beards)) for (const s of l) all.add(s);
  return [...all];
}

// colour helpers (backdrop)
function rgbOf(c) { let h = String(c || '#000').replace('#', ''); if (h.length === 3) h = h.split('').map(x => x + x).join(''); const n = parseInt(h.slice(0, 6), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function mix(a, b, t) { const A = rgbOf(a), B = rgbOf(b); const f = i => Math.round(A[i] + (B[i] - A[i]) * clamp(t, 0, 1)).toString(16).padStart(2, '0'); return '#' + f(0) + f(1) + f(2); }
function rgba(c, a) { const v = rgbOf(c); return `rgba(${v[0]},${v[1]},${v[2]},${clamp(a, 0, 1).toFixed(3)})`; }

// terrain character per culture: amplitude, roughness, frequency
const TERRAIN = {
  steppe: { amp: 0.35, rough: 0.55, freq: 0.6 }, north: { amp: 1.35, rough: 1.15, freq: 1.2 }, west: { amp: 0.7, rough: 0.8, freq: 0.9 },
  desert: { amp: 0.55, rough: 0.35, freq: 0.7 }, empire: { amp: 0.8, rough: 0.8, freq: 0.9 }, forest: { amp: 0.6, rough: 0.9, freq: 1 },
  highland: { amp: 1.15, rough: 1.05, freq: 1.1 },
};

// =============================================================================================
// BACKDROP — layered hand-drawn landscape with a campfire, parallax and embers
// =============================================================================================
function makeBackdrop(canvas, seed) {
  const ctx = canvas.getContext('2d');
  const motion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = !!motion?.matches;
  let W = 1, H = 1, dpr = 1, rs = 1, set = null, prev = null, fade = 1, culture = 'steppe', bannerCv = null;
  let mx = 0.5, my = 0.5, smx = 0.5, smy = 0.5, pan = 0, panT = 0, raf = 0, last = 0, t = 0, alive = true;
  const embers = []; let stars = []; const er = new RNG(hash(seed, 5));
  const MARGIN = 0.16;

  function off(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }

  function build(cid) {
    const C = CULTURES[cid] || CULTURES.west, col = C.colors, T = TERRAIN[cid] || TERRAIN.west;
    const noise = new Noise2(hash(seed, hashStr(cid), 11));
    const r = new RNG(hash(seed, hashStr(cid), 12));
    // layers are painted at ≤1× (soft landscape) and cropped to their crest to keep memory low
    const LW = Math.round(W * (1 + MARGIN * 2) * rs), LH = Math.round(H * rs);
    const s = rs, SK = 0.5;
    const horizon = mix(mix('#4a2e1c', col[0], 0.42), '#1a1410', 0.15);
    const pal = {
      top: mix('#07080a', col[1], 0.16), mid: mix('#191510', col[0], 0.2), hor: horizon,
      far: mix(horizon, '#1f1b16', 0.52), mid2: mix(mix(col[1], '#15120e', 0.7), horizon, 0.18), near: mix(col[3], '#100e0b', 0.8), fore: '#0a0907',
      ink: '#0b0907', fire: '#e8a454',
    };
    // sky
    const sky = off(LW * SK, LH * SK); const k = sky.getContext('2d'); k.scale(SK, SK);
    const gr = k.createLinearGradient(0, 0, 0, LH);
    gr.addColorStop(0, pal.top); gr.addColorStop(0.42, pal.mid); gr.addColorStop(0.62, pal.hor); gr.addColorStop(1, mix(pal.hor, '#000', 0.5));
    k.fillStyle = gr; k.fillRect(0, 0, LW, LH);
    // moon / low sun
    const mxp = LW * (0.24 + r.float(0, 0.12)), myp = LH * (0.2 + r.float(0, 0.08)), mr = Math.min(LW, LH) * 0.045;
    const mg = k.createRadialGradient(mxp, myp, mr * 0.5, mxp, myp, mr * 7);
    mg.addColorStop(0, rgba('#f3e6c4', 0.22)); mg.addColorStop(1, rgba('#f3e6c4', 0));
    k.fillStyle = mg; k.fillRect(0, 0, LW, LH);
    const moon = k.createRadialGradient(mxp-mr*.42,myp-mr*.48,0,mxp,myp,mr);
    moon.addColorStop(0,'#fff0c5');moon.addColorStop(.78,mix('#efe3c2',col[0],.15));moon.addColorStop(1,'#ffe1a5');
    k.fillStyle=moon; k.beginPath();k.arc(mxp,myp,mr,0,Math.PI*2);k.fill();
    k.save();k.clip();
    // Tonal washes on the moon rather than hard crater silhouettes.
    for(let y=-mr;y<=mr;y+=2)for(let x=-mr;x<=mr;x+=2){
      const v=noise.fbm(x/mr*2.2,y/mr*2.2,4);
      k.fillStyle=rgba('#675037',Math.max(0,.085+.38*v));k.fillRect(mxp+x,myp+y,2,2);
    }
    k.restore();
    // Wind-swept veils. Noise and fringe use the backdrop seed alone.
    for(let i=0;i<10;i++){
      const cy=LH*r.float(.08,.46),cx=LW*r.float(0,1),cw=LW*r.float(.15,.35),ch=LH*r.float(.012,.036);
      const shadow=k.createLinearGradient(cx,cy-ch,cx,cy+ch);
      shadow.addColorStop(0,rgba(mix(pal.hor,'#fff',.18),.16));
      shadow.addColorStop(.45,rgba(mix(pal.mid,'#000',.42),.41));
      shadow.addColorStop(1,rgba(pal.mid,0));
      k.beginPath();
      for(let j=-60;j<=60;j++){
        const u=j/60,thickness=(1-u*u)*(.7+noise.fbm(u*4,i+25,4));
        k.lineTo(cx+cw*u,cy-ch*thickness);
      }
      for(let j=60;j>=-60;j--){
        const u=j/60; k.lineTo(cx+cw*u,cy+ch*(1-u*u)*(.55+noise.n(u*5,i+50)*.31));
      }
      k.fillStyle=shadow; k.fill();
    }
    // ridges
    const defs = [
      { base: 0.6, amp: 0.16, depth: 0.15, color: pal.far, hatch: 0.05, sil: 0 },
      { base: 0.69, amp: 0.12, depth: 0.32, color: pal.mid2, hatch: 0.09, sil: 1 },
      { base: 0.8, amp: 0.08, depth: 0.55, color: pal.near, hatch: 0.12, sil: 2 },
      { base: 0.93, amp: 0.05, depth: 0.9, color: pal.fore, hatch: 0.1, sil: 3 },
    ];
    const ridges = defs.map((d, li) => {
      const step = 3 * s; const pts = [];
      for (let x = -step; x <= LW + step; x += step) {
        const nx = x / (LW) * (2.2 + li * 1.3) * T.freq;
        let v = 0.5 + 0.5 * noise.fbm(nx, li * 7.3, 5, 2, 0.48 * T.rough + 0.1);
        if (cid === 'north' && li === 0) v = Math.pow(v, 0.7) * 1.15;
        if (cid === 'desert') v = 0.5 + 0.5 * Math.sin(nx * 3 + noise.n(nx, li) * 2) * 0.6 + noise.n(nx * 2, li) * 0.2;
        const shoulder=.4*(noise.ridged(x/210,li+7,4)-.42)+.9*noise.fbm(x/438,li+13,5);
        const y = LH * (d.base - d.amp * T.amp * (0.4 + v * 0.9) -
          shoulder*(cid==='desert' ? .004 : li===0 ? .048 : li===1 ? .021 : .005));
        pts.push([x, y]);
      }
      const y0 = Math.max(0, Math.floor(Math.min(...pts.map(q => q[1])) - 90 * s));
      const cv = off(LW, LH - y0); const c = cv.getContext('2d'); c.translate(0, -y0);
      const g2 = c.createLinearGradient(0, LH * (d.base - d.amp), 0, LH);
      g2.addColorStop(0, mix(d.color, pal.hor, 0.08)); g2.addColorStop(1, mix(d.color, '#000', 0.45));
      c.fillStyle = g2; c.beginPath(); c.moveTo(pts[0][0], LH);
      for (const [x, y] of pts) c.lineTo(x, y);
      c.lineTo(LW + step, LH); c.closePath(); c.fill();
      if(li<=1) {
        c.save(); c.clip();
        // Broken patches of reflected sky pick out folds on distant slopes.
        for(let i=0;i<pts.length-12;i+=4) {
          const [x,y]=pts[i], len=LH*(.008+.079*noise.ridged(x/64,li+15,3));
          const lean=len*(.4+noise.n(x/130,li+17));
          c.beginPath(); c.moveTo(x,y); c.lineTo(x+14,pts[i+5][1]);
          c.lineTo(x-lean*.4+4,y+len*.45); c.lineTo(x-lean*.3+4,y+len*.39);
          c.lineTo(x-lean,y+len); c.lineTo(x-lean*.38,y+len*.35);
          c.fillStyle=pts[i+4][1]<y?'#ffe3b710':'#120e1512';c.fill();
        }
        c.restore();
      }
      if(li>=2) {
        c.beginPath();
        for(let i=0;i<pts.length;i++){
          const [x,y]=pts[i],h=noise.n(x/23,li+42)*(li===3?14:8);
          if(h<1)continue;
          c.moveTo(x,y+2);c.lineTo(x+h*.63,y-h);c.lineTo(x+1,y+2);
          c.moveTo(x+1,y+1);c.lineTo(x-h*.34,y-h*.6);c.lineTo(x+3,y+1);
        }
        c.fillStyle=d.color;c.fill();
      }
      // ink edge, doubled & jittered for a pen feel
      c.lineJoin = 'round'; c.lineCap = 'round';
      for (let pass = 0; pass < 2; pass++) {
        c.strokeStyle = rgba(pal.ink, pass ? 0.25 : 0.55); c.lineWidth = (pass ? 0.6 : 1.3) * s * (0.8 + li * 0.25);
        c.beginPath(); pts.forEach(([x, y], i) => { const jy = y + (pass ? r.float(-0.8, 0.8) * s : 0); i ? c.lineTo(x, jy) : c.moveTo(x, jy); }); c.stroke();
      }
      // hatching under the crest
      c.strokeStyle = rgba(pal.ink, d.hatch * 2.2); c.lineWidth = 0.7 * s;
      c.beginPath();
      for (let i = 0; i < pts.length; i += 2) {
        if (r.next() > 0.55) continue;
        const [x, y] = pts[i]; const len = r.float(5, 16) * s * (1 + li * 0.4);
        c.moveTo(x, y + 2 * s); c.lineTo(x - len * 0.45, y + len);
      }
      c.stroke();
      // rim light catching the crest on the moon side
      c.strokeStyle = rgba(mix(pal.hor, '#fff3d6', 0.4), 0.12 - li * 0.02); c.lineWidth = 1 * s;
      c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y - 1.2 * s) : c.moveTo(x, y - 1.2 * s))); c.stroke();
      // Paint the foundations over the crest, so its ink never crosses a house.
      if (d.sil === 1 || d.sil === 2) drawSilhouettes(c, cid, pts, d, s, LW, li);
      return { cv, depth: d.depth, pts, y0 };
    });
    return { sky, ridges, pal, LW, LH, mxp, myp, mr };
  }

  function drawSilhouettes(c, cid, pts, d, s, LW, li) {
    const r=new RNG(hash(seed,hashStr(cid),li,357));
    const ySample=x=>pts[clamp(Math.round(x/(3*s))+1,0,pts.length-1)][1];
    const col=mix(d.color,'#000',.3), shade=mix(col,'#08090b',.55), rim='#d5b58456', lit='#e9a455ad';
    const b=brush(c), {fill,at,line,box,dot,poly}=b;
    const sc=s*(li===1 ? .8 : 1.25), n=li===1?3:2;
    for(let i=0;i<n;i++){
      const x=LW*(.12+(i+r.float(.1,.9))/n*.78), y=ySample(x)+2*s;
      // Foundation follows the ridge. The clusters are baked into its layer.
      const ground=dx=>(ySample(x+dx*sc)-y)/sc+2;
      at(x,y,sc,()=>{
        const pine=(dx,h)=>fir(b,dx,ground(dx),h,col);
        const wisp=(dx,dy)=>at(dx,dy,1,()=>fill('#d9b59621','M0 1Q-6 -5 3 -12T0 -25Q12 -24 8 -14T2 1Z'));
        const windows=(left,top,w,count)=>{
          for(let q=0;q<count;q++){
            const a=left+q*w;
            box(shade,a-1,top-1,4,7);
            if(q%3===i) box(lit,a,top,1.6,4);
          }
        };
        const base=(w,h)=>{box(col,-w,-h,w*2,h+4);box(shade,0,-h,w,h+4);};
        switch(cid){
          case 'steppe':
            for(const [dx,w] of [[-25,12],[24,14],[0,18]]) at(dx,ground(dx),w/18,()=>{
              const baseDepth=Math.max(0,ground(dx+w),ground(dx-w))-ground(dx);
              if(baseDepth>0)box(col,-18,1,36,baseDepth*18/w+1);
              fill(col,'M-18 3V-10L-4 -18H4L18 -10V3Z',shade,1);
              fill(shade,'M0 -18L8 -10V2H18V-10L4 -18Z');
              line(rim,.85,-18,-10,-4,-18,4,-18);line(rim,.65,-18,-9,18,-9);
              box(shade,-4,-8,8,9);box(lit,-3,-7,1.7,6);
              box(col,-3,-20,6,3);
            });
            wisp(0,ground(0)-20);
            line(col,1.6,46,ground(46),46,-44);dot(rim,46,-45,1.6);
            fill(col,'M46 -44Q55 -42 66 -38L51 -36L55 -25L46 -35Z');
            break;
          case 'north': case 'forest':
            for(const [dx,h] of [[-46,27],[-38,40],[40,38],[53,30],[61,16]]) pine(dx,cid==='forest'?h*1.16:h);
            base(27,12);
            fill(col,'M-33 -10L-16 -26L17 -26L33 -10Z',shade);
            fill(shade,'M8 -10L17 -26L33 -10Z');
            line(rim,.9,-32,-11,-16,-26,17,-26);line(shade,1,-32,-11,33,-11);
            for(let q=-14;q<14;q+=5)line(shade,.6,q,-25,q-12,-11);
            windows(-18,-8,7,5);box(col,-10,-30,4,8);wisp(-8,-30);
            break;
          case 'west':
            base(26,22);
            for(const [dx,h] of [[-24,48],[2,35],[24,30]])at(dx,0,1,()=>{
              base(10,h);box(shade,-12,-h,24,3);line(rim,.7,-12,-h,11,-h);
              for(let q=-12;q<11;q+=5)box(col,q,-h-4,3.5,4);
              windows(-6,-h+7,8,2);windows(-6,-h+19,8,2);
            });
            line(col,1,-24,-50,-24,-68);
            poly(col,-24,-67,-10,-63,-24,-60);
            break;
          case 'desert':
            base(21,17);fill(col,'M-17 -17Q-15 -30 0 -34Q15 -30 17 -17Z',shade);
            fill(null,'M-16 -17Q-14 -29 0 -34V-39M-21 -17H21',rim,.9);
            windows(-16,-12,7,5);box(col,27,-49,6,53);
            poly(col,25,-49,30,-60,35,-49);box(shade,24,-44,12,3);line(rim,.9,25,-44,35,-44);
            at(-39,ground(-39),1,()=>{
              fill(null,'M0 0Q-5 -18 0 -33',col,3);
              for(let a=-3;a<=3;a++)at(0,-32,1,()=>{
                fill(col,'M0 0Q-4 -12 3 -17Q1 -14 1 -10L3 -11L1 -3Z');
              },a*.56);
            });
            break;
          case 'empire':
            base(35,5);
            for(let q=-30;q<=30;q+=12){
              const h=q===18?17:34;
              box(col,q-3,-h,6,h-4);box(col,q-4,-h,8,3);
              line(rim,.8,q-2,-h+3,q-2,-6);box(shade,q-4,-8,8,3);
            }
            fill(col,'M-37 -34L-6 -48L12 -40V-32H-37Z',shade);
            line(rim,.9,-37,-34,-6,-48,12,-40);line(shade,1,-35,-35,10,-35);break;
          case 'highland':
            fill(col,'M-17 4L-12 -34Q0 -40 12 -34L17 4Z',shade);
            fill(shade,'M0 -36L12 -34L17 4H6Z');
            line(rim,1,-12,-34,0,-37,12,-34); windows(-7,-28,6,3);
            for(let q=0;q<5;q++)line(shade,1,-12,-18+q*4,10,-19+q*4);
            for(const [dx,h] of [[26,14],[34,18],[42,12],[-30,15]]) at(dx,ground(dx),1,()=>{
              poly(col,-4,1,-3,-h+3,1,-h,4,1);line(rim,.65,-3,-h+3,1,-h);
            });
            break;
        }
        // Close any light leaks under the foundation on steeper hillsides.
        if(cid!=='steppe'){
          const w=({highland:17,empire:35,west:34,desert:21})[cid]||27;
          for(let q=-w;q<w;q+=2){
            const h=ground(q);if(h>3)box(col,q,3,2,h);
          }
        }
      });
    }
  }

  function resize() {
    dpr = Math.min(2, (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1);
    W = Math.max(1, innerWidth); H = Math.max(1, innerHeight);
    rs = Math.min(1, dpr);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const r = new RNG(hash(seed, 99));
    stars = []; const N = reduced ? 70 : 150;
    for (let i = 0; i < N; i++) stars.push({ x: r.next(), y: Math.pow(r.next(), 1.6) * 0.55, a: r.float(0.15, 0.8), tw: r.float(0.5, 3), ph: r.float(0, 6.28), s: r.chance(0.08) ? 1.6 : 1 });
    set = build(culture); prev = null; fade = 1;
    repaint();
  }
  function setCulture(cid) { if (cid === culture && set) return; culture = cid; if (!set) return; prev = reduced ? null : set; set = build(cid); fade = reduced ? 1 : 0; repaint(); }
  function setStep(i) { panT = i; }
  function setBanner(spec) {
    bannerCv=null;
    if(spec) try {
      // Tint only the fabric. A swallowtail must still show the sky through
      // the notch and the cached heraldry source must stay pristine.
      bannerCv=off(64,96);
      const f=bannerCv.getContext('2d');
      f.drawImage(renderBanner(spec,64,96),0,0);
      f.globalCompositeOperation='source-atop';
      const light=f.createLinearGradient(0,0,64,0);
      light.addColorStop(0,'#100b09aa'); light.addColorStop(.6,'#39241474');light.addColorStop(1,'#e89c4e4d');
      f.fillStyle=light; f.fillRect(0,0,64,96);
    } catch { bannerCv=null; }
    repaint();
  }
  function onMove(e) { mx = e.clientX / W; my = e.clientY / H; }

  // horizontal offset of a layer: margin, pointer parallax and a slow pan as chapters advance
  function layerX(depth, px) { return -W * MARGIN - px * 60 * depth - (pan / 4) * W * MARGIN * 0.7 * depth; }
  function drawSet(S, alpha) {
    ctx.globalAlpha = alpha;
    const px = (smx - 0.5), py = (smy - 0.5);
    ctx.drawImage(S.sky, (-W * MARGIN - px * 8), -py * 4, S.LW / rs, S.LH / rs);
    if (alpha >= 1 || S === set) drawStars(alpha,S);
    for (let li = 0; li < S.ridges.length; li++) {
      const R = S.ridges[li];
      const ox = layerX(R.depth, px);
      const oy = -py * 14 * R.depth;
      ctx.drawImage(R.cv, ox, oy + R.y0 / rs, S.LW / rs, (S.LH - R.y0) / rs);
      if (li === 1 || li === 2) { // drifting mist between ridges
        const my0 = H * (0.66 + li * 0.08) + oy;
        const mg = ctx.createLinearGradient(0, my0 - 30, 0, my0 + 30);
        const a = 0.07 + 0.03 * Math.sin(t * 0.2 + li);
        mg.addColorStop(0, rgba(S.pal.hor, 0)); mg.addColorStop(0.5, rgba(mix(S.pal.hor, '#e9dfc6', 0.3), a)); mg.addColorStop(1, rgba(S.pal.hor, 0));
        ctx.fillStyle = mg; ctx.fillRect(0, my0 - 30, W, 60);
      }
      if (li === 2) drawFire(S, px, py, alpha);
    }
    ctx.globalAlpha = 1;
  }
  function drawStars(alpha,S) {
    for (const s of stars) {
      if(((s.x+MARGIN)*W*rs-S.mxp)**2+(s.y*H*rs-S.myp)**2<S.mr**2)continue;
      const a = s.a * (reduced ? 1 : 0.65 + 0.35 * Math.sin(t * s.tw + s.ph)) * alpha;
      ctx.fillStyle = `rgba(240,228,200,${a.toFixed(3)})`;
      ctx.fillRect(s.x * W - (smx - 0.5) * 8, s.y * H - (smy - 0.5) * 4, s.s, s.s);
    }
  }
  function drawFire(S, px, py, alpha) {
    const R = S.ridges[3];
    const lx = W * (MARGIN + 0.8);                       // fixed spot in the fore layer
    const fx = lx + layerX(R.depth, px);
    const heightAt=offset=>R.pts[clamp(Math.round((lx+offset)/3)+1,0,R.pts.length-1)][1]/rs-py*14*R.depth;
    const fy = heightAt(0)+1;
    S._fire = [fx,fy,heightAt(-46)];
    const fl = reduced ? 1 : 0.82 + 0.1 * Math.sin(t * 7.3) + 0.08 * Math.sin(t * 13.1 + 1.3);
    const rad = Math.min(W, H) * 0.34 * fl;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(fx, fy - 6, 2, fx, fy - 6, rad);
    g.addColorStop(0, rgba(S.pal.fire, 0.3 * alpha)); g.addColorStop(0.25, rgba('#b8642a', 0.12 * alpha)); g.addColorStop(1, rgba('#6a2a10', 0));
    ctx.fillStyle = g; ctx.fillRect(fx - rad, fy - rad, rad * 2, rad * 2);
    ctx.restore();
    // keep the fore ridge on top of the glow, fire itself drawn after (in frame())
  }
  function drawFlames(S) {
    if (!S._fire) return;
    const [fx,fy,ground] = S._fire;
    // planted banner beside the fire
    if (bannerCv) {
      const bx = fx - 46, by = fy - 104;
      ctx.fillStyle = '#0c0a08'; ctx.fillRect(bx - 2, by - 6, 2.4, ground-by+9);
      ctx.fillStyle='#b99862';ctx.fillRect(bx-.6,by-5,.6,ground-by+3);
      ctx.beginPath();ctx.moveTo(bx-4,by-4);ctx.lineTo(bx-1,by-13);ctx.lineTo(bx+2,by-4);ctx.fill();
      ctx.save(); ctx.translate(bx, by);
      const sway = reduced ? 0 : Math.sin(t * 1.4) * 0.05;
      ctx.transform(1, sway, 0, 1, 0, 0);
      ctx.globalAlpha = 0.9; ctx.drawImage(bannerCv, 0, 0, 32, 48);
      ctx.restore(); ctx.globalAlpha = 1;
    }
    // Low firelight grazes the ground and the broken ends of the logs.
    ctx.save();ctx.translate(fx,fy);ctx.scale(1,.15);
    const coals=ctx.createRadialGradient(0,0,2,0,0,39);
    coals.addColorStop(0,'#fa8c39a1');coals.addColorStop(1,'#bc451100');
    ctx.fillStyle=coals;ctx.fillRect(-39,-39,78,78);
    ctx.restore();
    ctx.strokeStyle = '#120d09'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(fx - 10, fy + 1); ctx.lineTo(fx + 9, fy - 3); ctx.moveTo(fx + 10, fy + 1); ctx.lineTo(fx - 8, fy - 3); ctx.stroke();
    ctx.strokeStyle='#cd632d';ctx.lineWidth=.7;
    ctx.beginPath();ctx.moveTo(fx-11,fy);ctx.lineTo(fx,fy-2);ctx.lineTo(fx+10,fy);ctx.stroke();
    // flames: three flickering tongues
    for (let i = 0; i < 3; i++) {
      const ph = t * (8 + i * 2.3) + i * 2;
      const hgt = (20 - i * 4.1) * (reduced ? 1 : 0.8 + 0.25 * Math.sin(ph) + 0.1 * Math.sin(ph * 2.7));
      const w = 5 - i * 1.1, dx = (i - 1) * 3.2 + (reduced ? 0 : Math.sin(ph * 0.7) * 1.2);
      ctx.fillStyle = ['#c4561f', '#e8933a', '#f6d48a'][i];
      ctx.beginPath(); ctx.moveTo(fx + dx - w, fy - 1); ctx.quadraticCurveTo(fx + dx - w * 0.9, fy - hgt * 0.55, fx + dx + (reduced ? 0 : Math.sin(ph) * 2), fy - hgt);
      ctx.quadraticCurveTo(fx + dx + w * 0.9, fy - hgt * 0.5, fx + dx + w, fy - 1); ctx.closePath(); ctx.fill();
    }
  }
  function stepEmbers(dt, S) {
    if (!S._fire) return;
    const [fx, fy] = S._fire;
    const rate = 14;
    if (er.next() < rate * dt) embers.push({ x: fx + (er.next() - 0.5) * 8, y: fy - 6, vx: (er.next() - 0.5) * 14, vy: -22 - er.next() * 30, life: 0, max: 1.6 + er.next() * 2.4 });
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i]; e.life += dt; if (e.life > e.max) { embers.splice(i, 1); continue; }
      e.vx += Math.sin(t * 2 + i) * 6 * dt; e.x += e.vx * dt; e.y += e.vy * dt; e.vy *= 0.995;
      const a = (1 - e.life / e.max) * 0.85;
      ctx.fillStyle = `rgba(246,${Math.round(160 + 60 * (1 - e.life / e.max))},90,${a.toFixed(3)})`;
      ctx.fillRect(e.x, e.y, 1.6, 1.6);
    }
    ctx.restore();
    if (embers.length > 80) embers.splice(0, embers.length - 80);
  }

  function repaint() {
    if (alive && !raf) raf = requestAnimationFrame(frame);
  }
  function changeMotion() {
    reduced = motion.matches;
    last = 0;
    if (reduced) { prev = null; embers.length = 0; smx = smy = 0.5; pan = t = 0; }
    repaint();
  }
  function frame(now) {
    raf = 0;
    if (!alive) return;
    if (!reduced) repaint();
    const dt = reduced ? 0 : Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now; t += dt;
    const ease = 1 - Math.pow(0.001, dt);
    smx = lerp(smx, mx, ease * 0.6); smy = lerp(smy, my, ease * 0.6); pan = lerp(pan, panT, ease * 0.5);
    if (fade < 1) fade = Math.min(1, fade + dt / 0.9);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    if (!set) return;
    drawSet(set, 1);
    drawFlames(set);
    if (prev && fade < 1) { drawSet(prev, 1 - fade); }
    else prev = null;
    if (!reduced) stepEmbers(dt, set);
    // vignette
    const vg = ctx.createRadialGradient(W * 0.5, H * 0.45, Math.min(W, H) * 0.3, W * 0.5, H * 0.5, Math.max(W, H) * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(6,5,4,0.72)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }
  resize();
  addEventListener('resize', resize); addEventListener('pointermove', onMove);
  motion?.addEventListener?.('change', changeMotion);
  return {
    setCulture, setStep, setBanner,
    destroy() { alive = false; cancelAnimationFrame(raf); motion?.removeEventListener?.('change', changeMotion); removeEventListener('resize', resize); removeEventListener('pointermove', onMove); },
  };
}

// =============================================================================================
// THE CREATOR
// =============================================================================================
function ensureCss() {
  if (!HAS_DOM || document.querySelector('link[data-sk="panels-character"]')) return;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/panels-character.css'; l.dataset.sk = 'panels-character';
  document.head.append(l);
}

export function openCreator({ seed = 1, onDone = null, onCancel = null, auto = false } = {}) {
  if (!HAS_DOM || !UI) throw new Error('openCreator needs a DOM');
  ensureCss();
  const { el, clear, fmt, canvasCopy, hideTip, anyPanel, choice } = UI;
  seed = (seed >>> 0) || 1;
  let rc = 0; const rr = (tag) => new RNG(hash(seed, ++rc, hashStr(tag)));

  const st = {
    step: 0, culture: CULTURE_IDS.includes('steppe') ? 'steppe' : CULTURE_IDS[0], female: false, age: 22,
    genes: null, banner: null, name: '', clanName: '', picks: {}, stage: 0, group: 'face', mood: 'neutral',
    nameTouched: false, clanTouched: false, done: false,
  };
  let originalHair;
  function rollFace() {
    st.genes = randomFaceForCreator(hash(seed, ++rc), st.culture, st.female);
    originalHair = st.genes.hairColor;
  }
  function rollBanner() { st.banner = makeBanner(rr('banner'), { culture: st.culture }); bd && bd.setBanner(st.banner); }
  function rollName(force) { if (force || !st.nameTouched) st.name = makeName(rr('name'), st.culture, st.female); }
  function rollClan(force) { if (force || !st.clanTouched) st.clanName = clanName(rr('clan'), st.culture); }
  rollFace(); rollName(true); rollClan(true);

  // ---------- skeleton ----------
  const bgCanvas = el('canvas.skc-bg');
  const rail = el('ol.skc-steps');
  const head = el('header.skc-head');
  const stage = el('div.skc-stage');
  // Pointer choices leave Enter available for Next. Keyboard activation keeps
  // the selected button focused across the editor's synchronous redraw.
  stage.addEventListener('click', e => {
    if (e.detail > 0) e.target.closest('button')?.blur();
  }, true);
  // Some engines stop scrolling once the card title is visible, leaving
  // its bonuses behind the footer on a landscape phone.
  stage.addEventListener('focusin', e => {
    if (e.target.matches('.skc-bgcard:focus-visible, .skc-ccard:focus-visible')) {
      e.target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  });
  const backBtn = el('button.sk-btn.skc-back', { onclick: () => back() }, el('span.sk-key', {}, '⌫'), 'Geri');
  const nextBtn = el('button.sk-btn.primary.skc-next', { onclick: () => next() });
  const footInfo = el('div.skc-footinfo');
  const root = el('div.sk-creator', { role: 'dialog', 'aria-label': 'Karakter yaratma' },
    bgCanvas, el('div.skc-grain'),
    el('div.skc-frame', {},
      el('aside.skc-rail', {},
        el('div.skc-brand', {}, el('div.skc-brand__mark', {}, '❦'), el('h1', {}, 'Sancak'), el('p', {}, 'Bir vakayinamenin ilk sayfası')),
        rail,
        el('div.skc-railfoot', {}, el('span', {}, el('span.sk-key', {}, '↵'), ' ileri'), el('span', {}, el('span.sk-key', {}, '⌫'), ' geri'))),
      el('main.skc-main', {}, head, stage, el('footer.skc-foot', {}, backBtn, footInfo, nextBtn))));
  document.body.append(root);
  const bd = makeBackdrop(bgCanvas, seed);
  rollBanner(); bd.setCulture(st.culture);

  // ---------- portrait helpers ----------
  const attire = () => ({ tier: 1, colors: CULTURES[st.culture].colors });
  function drawPortraitInto(cv, size, extra = {}) {
    try {
      const src = renderPortrait(st.genes, { age: st.age, female: st.female, culture: st.culture, size, attire: attire(), bareHead: stylingHair(), mood: st.mood, ...extra });
      const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height); c.drawImage(src, 0, 0, cv.width, cv.height);
    } catch (e) { console.warn(e); }
  }
  function portraitCanvas(size, cls = '', extra = {}) { const cv = el('canvas' + (cls ? '.' + cls : ''), { width: size, height: size }); drawPortraitInto(cv, size, extra); return cv; }
  function shieldCanvas(spec, size, cls = '') { try { return canvasCopy(renderShield(spec, size), undefined, undefined, cls); } catch (e) { return el('canvas', { width: size, height: Math.round(size * 1.18) }); } }

  // ---------- chips ----------
  function bonusChips(o) {
    const out = [];
    for (const [k, v] of Object.entries(o.attrs || {})) out.push(el('span.sk-chip.green.skc-chip--attr', { tip: ATTRIBUTE_INDEX[k]?.desc }, `+${v} ${TXk(ATTRIBUTE_INDEX[k]?.name || k)}`));
    for (const [k, v] of Object.entries(o.skills || {})) out.push(el('span.sk-chip', { tip: SKILL_INDEX[k]?.desc }, `+${v} ${TXk(SKILL_INDEX[k]?.name || k)}`));
    if (o.gold > 0) out.push(el('span.sk-chip.skc-chip--gold', {}, Tt('+{p1} altın', { p1: fmt(o.gold) })));
    if (o.gold < 0) out.push(el('span.sk-chip.red', {}, Tt('−{p1} altın', { p1: fmt(-o.gold) })));
    if (o.renown) out.push(el('span.sk-chip.skc-chip--gold', {}, Tt('+{p1} şöhret', { p1: o.renown })));
    if (o.troops > 0) out.push(el('span.sk-chip.green', {}, Tt('+{p1} asker', { p1: o.troops })));
    if (o.troops < 0) out.push(el('span.sk-chip.red', {}, Tt('−{p1} asker', { p1: -o.troops })));
    for (const [k, v] of Object.entries(o.goods || {})) if (v) out.push(el('span.sk-chip' + (v < 0 ? '.red' : ''), {},
      (v < 0 ? '−' : '+') + Math.abs(v) + ' ' + TXk(GOODS[k]?.name || k)));
    if (o.kitTier > 1) out.push(el('span.sk-chip.skc-chip--gold', {}, 'İyi teçhizat'));
    if (o.kit) out.push(el('span.sk-chip.red', {}, 'Paçavra ve sopa'));
    const box = el('div.skc-chips', {}, out);
    return o.note ? el('div', {}, box, el('p.skc-bgnote', {}, o.note)) : box;
  }

  // =========================================================================================
  // STEP 1 — culture
  function markChoice(group, chosen) {
    for (const button of group.children) {
      button.classList.toggle('on', button === chosen);
      button.setAttribute('aria-pressed', String(button === chosen));
    }
  }
  function cultureShield(cid, size, cls) {
    const spec = makeBanner(new RNG(hash(seed, hashStr(cid), 3)), { culture: cid });
    return shieldCanvas(spec, size, cls);
  }
  function renderCulture() {
    const grid = el('div.skc-cultures');
    for (const cid of CULTURE_IDS) {
      const C = CULTURES[cid], L = CULTURE_LORE[cid] || {};
      const faceGenes = randomFaceForCreator(hash(seed, 7), cid, st.female);
      let face;
      try { face = canvasCopy(renderPortrait(faceGenes, { age: 27, female: st.female, culture: cid, size: 168, attire: { tier: 1, colors: C.colors } }), 168, 168, 'skc-ccard__face'); } catch (e) { face = el('canvas', { width: 168, height: 168 }); }
      const sh = cultureShield(cid, 46, 'skc-ccard__shield');
      const card = el('button.skc-ccard' + (cid === st.culture ? '.on' : ''), {
        style: { '--c0': C.colors[0], '--c1': C.colors[1], '--c2': C.colors[2], '--c3': C.colors[3] },
        'aria-pressed': String(cid === st.culture),
        onclick: () => {
          if (st.culture === cid) return;
          st.culture = cid; rollFace(); rollBanner(); rollName(); rollClan(); bd.setCulture(cid);
          markChoice(grid, card);
          section.querySelector('.skc-cdetail').replaceWith(cultureDetail());
          renderRail(); // the name and arms shown on the rail can change too
        },
      },
        el('div.skc-ccard__band', {}, C.colors.map(c => el('i', { style: { background: c } }))),
        el('div.skc-ccard__art', {}, face, sh),
        el('div.skc-ccard__name', {}, C.name),
        el('div.skc-ccard__people', {}, CXk(C.people)),
        el('div.skc-ccard__tag', {}, L.tagline || ''));
      grid.append(card);
    }
    const section = el('div.skc-pane-culture', {}, grid, cultureDetail());
    return section;
  }
  function cultureDetail() {
    const C = CULTURES[st.culture], L = CULTURE_LORE[st.culture] || {}, O = BACKGROUNDS.origin[st.culture] || {};
    return el('div.skc-cdetail', { style: { '--c0': C.colors[0], '--c1': C.colors[1] } },
      el('div.skc-cdetail__main', {},
        el('h3', {}, CXk(C.people), el('small', {}, LANGk === 'en' ? ` — ${TXk(C.name)} · ${CXk(C.realmWord).toLowerCase()}` : ` — ${C.name} ${C.realmWord.toLocaleLowerCase('tr')}`)),
        el('p.skc-lore', {}, L.text || ''),
        el('div.skc-cdetail__row', {},
          el('div', {}, el('div.skc-mini', {}, 'Güçlü yanları'), el('div.skc-chips', {}, (L.strengths || []).map(s => el('span.sk-chip', {}, s)))),
          el('div', {}, el('div.skc-mini', {}, 'Unvanlar'), el('div.skc-chips', {}, [C.rulerTitle, C.lordTitle, C.ladyTitle].map(s => el('span.sk-chip', {}, CXk(s))))))),
      el('div.skc-cdetail__origin.sk-card', {}, el('div.skc-mini', {}, 'Doğduğun yer'), el('b', {}, O.title || ''), el('p', {}, O.text || ''), bonusChips(O)));
  }

  // =========================================================================================
  // STEP 2 — background
  function renderBackground() {
    const stages = backgroundStages(st.culture);
    const cur = stages[st.stage] || stages[0];
    const thread = el('div.skc-thread', {}, stages.map((s, i) => {
      const picked = s.id === 'origin' ? s.options[0] : s.options.find(o => o.id === st.picks[s.id]);
      const reachable = i === 0 || stages.slice(1, i).every(x => st.picks[x.id]);
      return el('button.skc-thread__node' + (i === st.stage ? '.on' : '') + (picked ? '.done' : ''), {
        'aria-current': i === st.stage ? 'step' : null,
        disabled: reachable ? null : true, onclick: () => { if (st.stage !== i) { st.stage = i; refresh(); } },
      }, el('span.skc-thread__num', {}, ROMAN[i]), el('span.skc-thread__lab', {}, s.label), el('span.skc-thread__pick', {}, picked ? picked.title : '—'));
    }));
    // The closing chronicle keeps the full story. Here the longest entries
    // fold their warning into the lead so every cost stays in plain sight.
    const leads = {
      foundling: language('Tapınak taşlarında büyüdün. Rahipler karnını doyurdu, dilenciler masal anlattı. Aileni hiç tanımadın.',
        'You grew up on temple steps. Priests fed you, beggars told you stories. You never knew your family.'),
      homeless: language('İki dilenci yoldaşın var, kesen boş sayılır. Sokakta kimin yalan söylediğini, hangi kapının açık kaldığını öğrendin.',
        'Two beggars at your side, a near-empty purse. You know who lies and which doors stay open.'),
      heir: language('Babandan bir servet kaldı. Eşkıyanın gözü kesende, senin elin kılıca hâlâ yabancı.',
        'You inherited a fortune. Bandits have their eyes on your purse, and your sword still feels strange in your hand.'),
      hermit: language('Dağda şifalı otlarla ve eski yazmalarla yıllar geçirdin. Öğrendiklerini paylaşmak için döndün.',
        'You spent years in the mountains with herbs and old manuscripts. You returned to share what you learned.'),
    };
    const opts = el('div.skc-bgopts' + (cur.options.length === 1 ? '.single' : ''),
      { 'data-count': cur.options.length }, cur.options.map((o, i) => {
      const origin = cur.id === 'origin';
      const on = origin || st.picks[cur.id] === o.id;
      return el('button.skc-bgcard' + (on ? '.on' : ''), {
        'aria-pressed': String(on),
        'aria-keyshortcuts': cur.options.length > 1 && i < 10 ? String((i + 1) % 10) : null,
        onclick: e => {
          if (cur.id === 'origin') { next(); return; }
          clearTimeout(advanceTimer);
          st.picks[cur.id] = o.id;
          // Keep the actual cards, focus and scroll during the confirmation beat.
          // Rebuilding here used to restart their entry animation before next().
          markChoice(opts, e.currentTarget);
          const node = thread.children[st.stage];
          node.classList.add('done');
          node.querySelector('.skc-thread__pick').textContent = TXk(o.title);
          if (node.nextElementSibling) node.nextElementSibling.disabled = false;
          section.querySelector('.skc-tally').replaceWith(backgroundTally());
          renderRail(); updateFoot();
          if (st.stage < stages.length - 1) advanceTimer = setTimeout(next, 320);
        },
      },
        el('div.skc-bgcard__head', {},
          origin ? cultureShield(st.culture, 192, 'skc-birthshield') : el('span.skc-seal', { 'aria-hidden':'true' },
            canvasCopy(renderCharge(STORY_SEAL[o.id] || 'star8', 96))),
          el('h4', {}, o.title),
          cur.options.length > 1 ? el('span.skc-bgcard__num', { 'aria-hidden':'true' }, String(i + 1).padStart(2, '0')) : null),
        el('p.skc-bgcard__story', {},
          o.id === 'homeless' ? el('strong.skc-hard', {}, language('Zor başlangıç. ', 'Hard start. ')) : null,
          leads[o.id] || o.text),
        el('div.skc-bgcard__effects', {}, bonusChips(leads[o.id] ? { ...o, note: null } : o),
          origin ? el('span.skc-birthnext', {}, language('Çocukluğuna geç', 'Continue to childhood'), ' →') : null));
    }));
    const section = el('div.skc-pane-bg', {}, el('div.skc-bgmain', {}, thread, el('h3.skc-stagetitle', { tabindex: -1 }, cur.title), opts), backgroundTally());
    return section;
  }
  function backgroundTally() {
    const tot = backgroundTotals(chosenBackground(st.culture, st.picks));
    return el('aside.skc-tally', {},
      el('div.skc-mini', {}, 'Nitelikler'),
      ATTRIBUTES.map(a => el('div.skc-tally__attr', { tip: a.desc }, el('span', {}, a.name), el('span.skc-pips', {}, pips(tot.attrs[a.id], 10)), el('b', {}, tot.attrs[a.id]))),
      el('div.skc-mini', { style: { marginTop: '.8rem' } }, 'Öne çıkan beceriler'),
      Object.entries(tot.skills).filter(([, v]) => v > BASE_SKILL).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) =>
        el('div.skc-tally__skill', { tip: SKILL_INDEX[k]?.desc }, el('span', {}, SKILL_INDEX[k]?.name), el('i.skc-tally__bar', {}, el('i', { style: { width: Math.min(100, v / 60 * 100) + '%' } })), el('b', {}, v))),
      el('div.skc-tally__gold', {}, el('span', {}, 'Kese'), el('b', {}, Tt('{p1} altın', { p1: fmt(tot.gold) }))),
      el('div.skc-tally__gold', {}, el('span', {}, 'Yanındakiler'), el('b', {}, Tt('{p1} kişi', { p1: tot.troops }))),
      tot.renown ? el('div.skc-tally__gold', {}, el('span', {}, 'Şöhret'), el('b', {}, String(tot.renown))) : null);
  }
  function pips(n, max) { return Array.from({ length: max }, (_, i) => el('i' + (i < n ? '.on' : ''))); }

  // =========================================================================================
  // STEP 3 — face
  // Show the hair itself while editing it, even under a scarf or hat.
  const stylingHair = () => st.step === 2 && st.group === 'hair';
  let faceCv = null, faceQueued = false, agesStrip = null;
  function queueFace() {
    if (faceQueued) return; faceQueued = true;
    requestAnimationFrame(() => { faceQueued = false; if (faceCv && faceCv.isConnected) drawPortraitInto(faceCv, 440); });
  }
  let agesTimer = 0;
  function queueAges() { clearTimeout(agesTimer); agesTimer = setTimeout(renderAges, 220); }
  function renderAges() {
    if (!agesStrip || !agesStrip.isConnected) return;
    clear(agesStrip);
    for (const a of previewAges(st.age)) agesStrip.append(el('figure', {}, portraitCanvas(116, '', { age: a, mood: 'neutral' }), el('figcaption', {}, a === st.age ? 'Bugün' : Tt('{p1} yaşında', { p1: a }))));
  }
  function renderFace() {
    faceCv = el('canvas.skc-face__cv', { width: 440, height: 440 });
    drawPortraitInto(faceCv, 440);
    // Reuse the previous previews during the short delay for a fresh portrait.
    if (!agesStrip || !pane?.contains(agesStrip)) agesStrip = el('div.skc-ages');
    clearTimeout(agesTimer); agesTimer = setTimeout(renderAges, 60);
    const ageVal = el('b', {}, String(st.age));
    const ageSl = el('input.skc-range', { type: 'range', min: 18, max: 40, step: 1, value: st.age });
    ageSl.oninput = () => { st.age = +ageSl.value; ageVal.textContent = st.age; syncSub(ageSubtitle()); queueFace(); queueAges(); };
    const sexBtns = el('div.skc-seg', {}, [[false, LANGk === 'en' ? 'Male' : 'Erkek'], [true, LANGk === 'en' ? 'Female' : 'Kadın']].map(([f, lab]) => el('button' + (st.female === f ? '.on' : ''), {
      onclick: () => {
        if (st.female === f) return;
        const keep = { skin: st.genes.skin, skinHue: st.genes.skinHue, eyeColor: st.genes.eyeColor, hairColor: st.genes.hairColor, freckles: st.genes.freckles };
        st.female = f; rollFace(); Object.assign(st.genes, keep); originalHair = keep.hairColor; rollName(); refresh();
      },
    }, lab)));
    const moodBtns = el('div.skc-seg.small', {}, MOODS.map(([m, lab]) => el('button' + (st.mood === m ? '.on' : ''), { onclick: () => { st.mood = m; refresh(); } }, lab)));
    const left = el('div.skc-face__left', {},
      el('div.skc-face__frame', {}, faceCv, el('div.skc-face__plate', {}, el('span', { text: st.name || '…' }), el('small', {}, CULTURES[st.culture].people))),
      el('div.skc-face__row', {}, sexBtns, moodBtns),
      el('label.skc-face__age', {}, el('span', {}, 'Yaş'), ageSl, ageVal),
      el('div.skc-mini', {}, 'Yıllar geçtikçe'), agesStrip);
    // controls
    const groups = el('div.skc-groups', {}, GENE_GROUPS.map(gr => el('button' + (st.group === gr.id ? '.on' : ''), { onclick: () => { st.group = gr.id; refresh(); } }, gr.label)));
    const gr = GENE_GROUPS.find(x => x.id === st.group) || GENE_GROUPS[0];
    const ctrl = el('div.skc-sliders');
    for (const p of gr.picks || []) ctrl.append(pickControl(p));
    for (const gdef of gr.genes) {
      const disabled = gdef.sex === 'm' && st.female;
      const v = +st.genes[gdef.k];
      const val = el('b', {}, fmtGene(gdef, v));
      const sl = el('input.skc-range', { type: 'range', min: gdef.min, max: gdef.max, step: gdef.step, value: isFinite(v) ? v : (gdef.min + gdef.max) / 2, disabled: disabled ? true : null });
      sl.oninput = () => { st.genes[gdef.k] = gdef.step >= 1 ? Math.round(+sl.value) : +(+sl.value).toFixed(3); val.textContent = fmtGene(gdef, st.genes[gdef.k]); queueFace(); };
      sl.onchange = queueAges;
      ctrl.append(el('label.skc-slider' + (disabled ? '.off' : ''), {}, el('span', {}, gdef.label), sl, val));
    }
    if (gr.id === 'beard' && st.female) ctrl.append(el('p.muted.skc-note', {}, 'Kadın karakterlerde sakal çizilmez.'));
    const tools = el('div.skc-facetools', {},
      el('button.sk-btn', { onclick: () => { rollFace(); refresh(); } }, '⚄ Rastgele yüz'),
      el('button.sk-btn', { onclick: () => { jitterFace(0.07); refresh(); }, tip: 'Yüzü biraz oynatır; ana hatlar kalır.' }, '≈ Benzer yüz'),
      el('button.sk-btn', { onclick: () => { st.genes.yaw = -st.genes.yaw; refresh(); }, tip: 'Başı öbür yana çevir.' }, '⇋ Ayna'));
    return el('div.skc-pane-face', {}, left, el('div.skc-face__right', {}, groups, ctrl, tools));
  }
  function fmtGene(g, v) { if (g.step >= 1) return String(Math.round(v)); if (g.min < 0) return (v >= 0 ? '+' : '−') + Math.round(Math.abs(v) / g.max * 100); return String(Math.round((v - g.min) / (g.max - g.min) * 100)); }
  function jitterFace(k) {
    const r = rr('jit');
    for (const gr of GENE_GROUPS) for (const gd of gr.genes) {
      if (gd.step >= 1 || (gd.sex === 'm' && st.female)) continue;
      st.genes[gd.k] = +clamp(+st.genes[gd.k] + r.gauss(0, k) * (gd.max - gd.min), gd.min, gd.max).toFixed(3);
    }
  }
  function pickControl(kind) {
    const wrap = el('div.skc-pick');
    const setG = (k, v) => { st.genes[k] = v; refresh(); };
    if (kind === 'eyeColor') {
      wrap.append(el('span.skc-pick__lab', {}, 'Göz rengi'), el('div.skc-swatches', {}, Object.entries(PORTRAIT_INFO.eyeColors).map(([id, hex]) =>
        el('button.skc-sw' + (st.genes.eyeColor === hex ? '.on' : ''), { style: { background: hex }, 'aria-label': EYE_NAMES[id] || id, 'aria-pressed': String(st.genes.eyeColor === hex), tip: EYE_NAMES[id] || id, onclick: () => setG('eyeColor', hex) }))));
    } else if (kind === 'hairColor') {
      wrap.append(el('span.skc-pick__lab', {}, 'Saç rengi'), el('div.skc-swatches', {}, [...new Set([originalHair, ...HAIR_COLORS])].map(hex =>
        el('button.skc-sw' + (String(st.genes.hairColor).toLowerCase() === hex ? '.on' : ''), { style: { background: hex }, 'aria-label': TXk('Saç rengi') + ' ' + hex, 'aria-pressed': String(st.genes.hairColor === hex), onclick: () => setG('hairColor', hex) }))));
    } else if (kind === 'hairStyle') {
      const own = new Set((st.female ? PORTRAIT_INFO.hairStylesFemale : PORTRAIT_INFO.hairStylesMale)[st.culture] || []);
      wrap.append(el('span.skc-pick__lab', {}, 'Saç biçimi'), el('div.skc-tags', {}, hairStylesFor(st.culture, st.female).map(id =>
        el('button' + (st.genes.hairStyle === id ? '.on' : '') + (own.has(id) ? '.own' : ''), { onclick: () => setG('hairStyle', id), tip: own.has(id) ? 'Halkının geleneksel biçimi' : null }, HAIR_NAMES[id] || id))));
    } else if (kind === 'beard') {
      if (st.female) return el('div');
      const own = new Set(PORTRAIT_INFO.beards[st.culture] || []);
      wrap.append(el('span.skc-pick__lab', {}, 'Sakal'), el('div.skc-tags', {}, beardsFor(st.culture).map(id =>
        el('button' + (st.genes.beard === id ? '.on' : '') + (own.has(id) ? '.own' : ''), { onclick: () => setG('beard', id) }, BEARD_NAMES[id] || id))));
    } else if (kind === 'scar') {
      const cur = st.genes.scar?.k || 'none';
      wrap.append(el('span.skc-pick__lab', {}, 'Yara izi'), el('div.skc-tags', {}, [['none', 'Yok'], ...Object.entries(SCAR_NAMES)].map(([id, lab]) =>
        el('button' + (cur === id ? '.on' : ''), { onclick: () => { st.genes.scar = id === 'none' ? null : { k: id, s: st.genes.scar?.s || 1, a: st.genes.scar?.a ?? 0.3, l: st.genes.scar?.l ?? 0.8 }; refresh(); } }, lab))));
    } else if (kind === 'mole') {
      wrap.append(el('span.skc-pick__lab', {}, 'Ben'), el('div.skc-tags', {}, [['no', 'Yok'], ['yes', 'Var']].map(([id, lab]) =>
        el('button' + ((!!st.genes.mole) === (id === 'yes') ? '.on' : ''), { onclick: () => { const r = rr('mole'); st.genes.mole = id === 'yes' ? { x: +r.float(-0.8, 0.8).toFixed(3), y: +r.float(0.1, 0.95).toFixed(3) } : null; refresh(); } }, lab))));
    }
    return wrap;
  }

  // =========================================================================================
  // STEP 4 — arms
  function renderArms() {
    const spec = st.banner;
    const set = (field, value) => { st.banner = mutateBanner(st.banner, field, value); bd.setBanner(st.banner); refresh(); };
    const option = (field, value, label) => ({
      'aria-label': label, 'aria-pressed': String(spec[field] === value),
      dataset: { edit: field + ':' + value }, onclick: () => set(field, value),
    });
    const big = shieldCanvas(spec, 240, 'skc-arms__shield');
    let flag; try { flag = canvasCopy(renderBanner(spec, 200, 300), 200, 300, 'skc-arms__flag'); } catch (e) { flag = el('canvas', { width: 200, height: 300 }); }
    const ok = tinctureRuleOK(spec);
    const left = el('div.skc-arms__left', {},
      el('div.skc-arms__display', {}, el('div.skc-arms__pole', {}, flag), big),
      el('div.skc-arms__rule' + (ok ? '.ok' : '.bad'), {}, ok ? '✓ Maden ve renk kuralına uygun' : '✗ Renk üstüne renk: uzaktan seçilmesi zor olabilir'),
      el('div.skc-arms__tools', {},
        el('button.sk-btn', { onclick: () => { rollBanner(); refresh(); } }, '⚄ Rastgele'),
        el('button.sk-btn', { onclick: () => { mutateOnce(); refresh(); }, tip: 'Armanın tek bir öğesini rastgele değiştirir.' }, '✦ Değiştir'),
        el('button.sk-btn', { onclick: () => { st.banner = mutateBanner(st.banner, 'swallow', !st.banner.swallow); bd.setBanner(st.banner); refresh(); } }, st.banner.swallow ? '▭ Düz uç' : '⋎ Kırlangıç uç')));
    const right = el('div.skc-arms__right');
    // divisions with live thumbnails
    right.append(el('div.skc-mini', {}, 'Bölünme'), el('div.skc-divs', {}, BANNER_OPTIONS.divisions.map(d =>
      el('button' + (spec.division === d.id ? '.on' : ''), { tip: d.name, ...option('division', d.id, d.name) }, shieldCanvas(mutateBanner(spec, 'division', d.id), 34)))));
    const tRow = (label, field, show = true) => !show ? null : el('div.skc-trow', {}, el('span', {}, label), el('div.skc-swatches', {}, BANNER_OPTIONS.tinctures.map(t =>
      el('button.skc-sw.skc-sw--' + t.type + (spec[field] === t.id ? '.on' : ''), { style: { background: t.id === 'ermine' ? undefined : t.hex }, tip: `${t.name} (${t.type === 'metal' ? 'maden' : t.type === 'fur' ? 'kürk' : 'renk'})`, ...option(field, t.id, TXk(label) + ' · ' + TXk(t.name)) }))));
    right.append(...[el('div.skc-mini', {}, 'Renkler'),
      tRow('Zemin', 'field'), tRow('İkinci zemin', 'field2', spec.division !== 'plain'), tRow('Figür', 'chargeT', spec.charge !== 'none'), tRow('Kuşak', 'ordinaryT', spec.ordinary !== 'none')].filter(Boolean));
    right.append(el('div.skc-mini', {}, 'Figür'), el('div.skc-charges', {}, BANNER_OPTIONS.charges.map(c => {
      let ic; if (c.id === 'none') ic = el('span.skc-none', {}, '∅');
      else { try { ic = canvasCopy(renderCharge(c.id, 40, spec.chargeT || 'or'), 40, 40); } catch (e) { ic = el('span', {}, c.name[0]); } }
      return el('button' + (spec.charge === c.id ? '.on' : ''), { tip: c.name, ...option('charge', c.id, c.name) }, ic);
    })));
    if (spec.charge !== 'none') right.append(el('div.skc-mini', {}, 'Diziliş'), el('div.skc-tags', {}, BANNER_OPTIONS.arrangements.map(a =>
      el('button' + (spec.arrange === a.id ? '.on' : ''), option('arrange', a.id, a.name), a.name))));
    right.append(el('div.skc-mini', {}, 'Kuşak'), el('div.skc-tags', {}, BANNER_OPTIONS.ordinaries.map(o =>
      el('button' + (spec.ordinary === o.id ? '.on' : ''), option('ordinary', o.id, o.name), o.name)),
      ['per pale', 'per fess', 'per bend', 'quarterly'].includes(spec.division) && spec.charge !== 'none'
        ? el('button' + (spec.counter ? '.on' : ''), { 'aria-pressed': String(!!spec.counter), onclick: () => set('counter', !spec.counter), tip: 'Figür, bölünmenin iki yanında renk değiştirir.' }, 'Karşıt renk') : null));
    return el('div.skc-pane-arms', {}, left, right);
  }
  function mutateOnce() {
    const r = rr('mut'); const O = BANNER_OPTIONS;
    const choices = [
      () => ['field', r.pick(O.tinctures).id], () => ['field2', r.pick(O.tinctures).id], () => ['chargeT', r.pick(O.tinctures).id],
      () => ['charge', r.pick(O.charges.slice(1)).id], () => ['division', r.pick(O.divisions).id], () => ['arrange', r.pick(O.arrangements).id],
    ];
    for (let i = 0; i < 6; i++) {
      const [f, v] = r.pick(choices)(); const out = mutateBanner(st.banner, f, v);
      if (JSON.stringify(out) !== JSON.stringify(st.banner)) { st.banner = out; break; }
    }
    bd.setBanner(st.banner);
  }

  // =========================================================================================
  // STEP 5 — name & summary
  function renderSummary() {
    const list = chosenBackground(st.culture, st.picks);
    const tot = backgroundTotals(list);
    const kit = pickStartingKit(st.culture, list);
    const C = CULTURES[st.culture];
    const nameIn = el('input.skc-input', { type: 'text', value: st.name, maxlength: 24, spellcheck: 'false', 'aria-label': 'İsim' });
    nameIn.oninput = () => { st.name = nameIn.value; st.nameTouched = true; plate.textContent = st.name || '…'; syncSub(plate.textContent); updateFoot(); };
    const clanIn = el('input.skc-input', { type: 'text', value: st.clanTouched ? st.clanName : TXk(st.clanName), maxlength: 32, spellcheck: 'false', 'aria-label': 'Hanedan adı' });
    clanIn.oninput = () => { st.clanName = clanIn.value; st.clanTouched = true; clanPlate.textContent = st.clanName || '…'; updateFoot(); };
    const plate = el('span', { text: st.name || '…' }), clanPlate = el('small', { text: clanIn.value });
    const story = list.map(b => TXk(b.text)).join(' ');
    const page = el('div.skc-page', {},
      el('div.skc-page__art', {}, portraitCanvas(200, 'skc-page__face'), shieldCanvas(st.banner, 86, 'skc-page__shield')),
      el('div.skc-page__title', {}, plate, clanPlate),
      el('p.skc-page__story', {}, el('span.skc-drop', {}, story.charAt(0)), story.slice(1)),
      el('div.skc-page__seal', {}, el('span', {}, Tt('{p1} yaşında · {p2}', { p1: st.age, p2: CXk(C.people) }))));
    const fields = el('div.skc-fields', {},
      el('label.skc-field', {}, el('span', {}, 'Adın'), el('div.skc-field__row', {}, nameIn, el('button.sk-btn.small', { 'aria-label':language('Rastgele ad','Random name'), onclick: () => { rollName(true); st.nameTouched = false; nameIn.value = st.name; plate.textContent = st.name; syncSub(plate.textContent); updateFoot(); } }, '⚄'))),
      el('label.skc-field', {}, el('span', {}, 'Hanedanın'), el('div.skc-field__row', {}, clanIn, el('button.sk-btn.small', { 'aria-label':language('Rastgele hanedan adı','Random clan name'), onclick: () => { rollClan(true); st.clanTouched = false; clanIn.value = TXk(st.clanName); clanPlate.textContent = TXk(st.clanName); updateFoot(); } }, '⚄'))));
    const attrs = el('div.skc-sumattrs', {}, ATTRIBUTES.map(a => el('div', { tip: a.desc }, el('b', {}, tot.attrs[a.id]), el('span', {}, a.name))));
    const skills = el('div.skc-sumskills', {}, SKILLS.map(s => {
      const v = tot.skills[s.id], f = tot.focus[s.id];
      return el('div' + (v > BASE_SKILL ? '.up' : ''), { tip: s.desc }, el('span', {}, s.name), el('span.skc-focus', {}, '◆'.repeat(f)), el('b', {}, v));
    }));
    const kitEl = el('div.skc-kit', {}, kit.map(id => { const it = ITEMS[id]; return el('div.skc-kit__it', { tip: it.desc }, el('span', {}, it.name), el('small', {}, typeLabel(it.type))); }),
      el('div.skc-kit__gold', {}, el('span', {}, 'Kese'), el('b', {}, fmt(tot.gold) + ' altın')));
    const provisions = el('div.skc-chips', {},
      el('span.sk-chip', {}, TXk('Asker') + ' ' + tot.troops),
      el('span.sk-chip', {}, TXk('Ün') + ' ' + tot.renown),
      Object.entries(tot.goods).map(([k,v]) => el('span.sk-chip', {}, TXk(GOODS[k]?.name || k) + ' × ' + v)));
    return el('div.skc-pane-sum', {}, page, el('div.skc-sumright', {},
      el('div.skc-warning', { role:'status' }), fields,
      el('div.skc-mini', {}, 'Nitelikler'), attrs, el('div.skc-mini', {}, 'Beceriler'), skills, el('div.skc-mini', {}, 'Heybende'), kitEl, provisions));
  }
  function typeLabel(t) { return { '1h': 'Tek el', '2h': 'Çift el', polearm: 'Mızrak', bow: 'Yay', xbow: 'Arbalet', throw: 'Fırlatma', ammo: 'Mühimmat', shield: 'Kalkan', head: 'Baş', body: 'Gövde', hands: 'Eller', legs: 'Bacaklar', cape: 'Omuz', horse: 'At', harness: 'Koşum' }[t] || t; }

  // =========================================================================================
  // navigation
  const RENDER = [renderCulture, renderBackground, renderFace, renderArms, renderSummary];
  let pane = null, advanceTimer;
  function stepValid(i) {
    if (i === 1) return STAGE_IDS.slice(1).every(id => st.picks[id]);
    if (i === 4) return validName(st.name) && validName(st.clanName);
    return true;
  }
  function ageSubtitle() {
    return (LANGk === 'en' ? (st.female ? 'Female' : 'Male') : (st.female ? 'Kadın' : 'Erkek')) + ', ' + st.age;
  }
  function syncSub(text) {
    const sub = rail.querySelector('li.on .skc-steps__sub');
    if (sub) sub.textContent = text;
  }
  function renderRail() {
    const left = rail.scrollLeft;
    clear(rail);
    STEPS.forEach((s, i) => {
      const reachable = i <= st.step || STEPS.slice(0, i).every((_, j) => stepValid(j));
      const sub = i === 0 ? CULTURES[st.culture].name : i === 1 ? Tt('{p1}/4 seçim', { p1: STAGE_IDS.slice(1).filter(id => st.picks[id]).length }) : i === 2 ? ageSubtitle() : i === 3 ? TXk(BANNER_OPTIONS.charges.find(c => c.id === st.banner.charge)?.name || '') : (st.name || '');
      rail.append(el('li' + (i === st.step ? '.on' : '') + (i < st.step ? '.done' : ''), {},
        el('button', { disabled: reachable ? null : true, onclick: () => go(i) }, el('span.skc-steps__num', {}, el('span', {}, ROMAN[i])), el('span.skc-steps__lab', {}, s.label), el('span.skc-steps__sub', { text: i === 4 ? sub : TXk(sub) }))));
    });
    rail.scrollLeft = left;
  }
  function updateFoot() {
    const last = st.step === STEPS.length - 1;
    clear(nextBtn); nextBtn.append(TXk(last ? 'Yolculuğa başla' : 'İleri'), el('span.sk-key', {}, '↵'));
    nextBtn.classList.toggle('skc-go', last);
    nextBtn.disabled = st.step === 1 ? !(st.stage === 0 || st.picks[STAGE_IDS[st.stage]]) : !stepValid(st.step);
    backBtn.disabled = !onCancel && st.step === 0;
    if (st.step === 0 && onCancel) backBtn.textContent = language('Ana menü','Main menu');
    else backBtn.replaceChildren(el('span.sk-key', {}, '⌫'), TXk('Geri'));
    if (last) {
      for (const field of pane.querySelectorAll('.skc-input')) field.setAttribute('aria-invalid', String(!validName(field.value)));
      pane.querySelector('.skc-warning').textContent = nextBtn.disabled
        ? language('İki adı da gir. < ve > işaretlerini kaldır.', 'Fill in both names. Remove < and >.') : '';
    }
    clear(footInfo);
    footInfo.append(el('div.skc-dots', {}, STEPS.map((_, i) => el('i' + (i === st.step ? '.on' : i < st.step ? '.done' : '')))));
    if (st.step === 1 && !st.picks[STAGE_IDS[st.stage]] && st.stage > 0) footInfo.append(el('span.muted', {}, 'Bir yol seç'));
  }
  function refresh(animate = false) {
    clearTimeout(advanceTimer);
    hideTip();
    const s = STEPS[st.step];
    clear(head); head.append(el('div.skc-head__num', {}, ROMAN[st.step]), el('div', {}, el('h2', {}, s.title), el('p', {}, s.lead)));
    const stepId = st.step + ':' + st.stage;
    const sameStep = pane?.dataset.step === stepId;
    const keepScroll = sameStep ? pane.scrollTop : 0;
    const active = document.activeElement;
    const buttonIndex = sameStep ? [...pane.querySelectorAll('button')].indexOf(active) : -1;
    const fresh = el('div.skc-pane' + (animate ? '.enter' : ''), {}, RENDER[st.step]());
    fresh.dataset.step = stepId;
    if (pane) {
      const old = pane;
      if (animate) { old.inert = true; old.classList.add('leave'); setTimeout(() => old.remove(), 380); } else old.remove();
    }
    pane = fresh; stage.append(fresh); fresh.scrollTop = keepScroll;
    if (animate) requestAnimationFrame(() => requestAnimationFrame(() => fresh.classList.remove('enter')));
    renderRail(); updateFoot();
    if (buttonIndex >= 0) {
      const controls = [...fresh.querySelectorAll('button')];
      const target = active.dataset.edit ? controls.find(b => b.dataset.edit === active.dataset.edit) : controls[buttonIndex];
      target?.focus({ preventScroll:true });
    } else if (st.step === 1 && active?.matches('.skc-bgcard, .skc-thread__node')) {
      fresh.querySelector('.skc-stagetitle').focus({ preventScroll:true });
    } else if (st.step === 4 && !st.nameTouched) {
      const field = fresh.querySelector('.skc-input');
      field.focus(); field.select();
    }
    if (rail.scrollWidth > rail.clientWidth) {
      rail.querySelector('li.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    bd.setStep(st.step + (st.step === 1 ? st.stage * 0.15 : 0));
  }
  function go(i) { if (i === st.step) return; const dir = i > st.step; st.step = clamp(i, 0, STEPS.length - 1); if (st.step === 1 && dir) st.stage = Math.min(st.stage, firstOpenStage()); refresh(true); }
  function firstOpenStage() { const i = STAGE_IDS.findIndex((id, k) => k > 0 && !st.picks[id]); return i < 0 ? STAGE_IDS.length - 1 : i; }
  function next() {
    if (nextBtn.disabled) { nextBtn.classList.remove('shake'); void nextBtn.offsetWidth; nextBtn.classList.add('shake'); return; }
    if (st.step === 1 && st.stage < STAGE_IDS.length - 1) { st.stage++; refresh(); return; }
    if (st.step === STEPS.length - 1) { finish(); return; }
    go(st.step + 1);
  }
  async function back() {
    if (st.step === 0 && onCancel) {
      if (root.inert) return;
      root.inert = true;
      const exit = await choice(language('Ana menüye dön','Return to main menu'),
        language('Bu karakter için yaptığın seçimler silinecek.', 'Your choices for this character will be lost.'),
        [{ label: language('Düzenlemeye dön','Keep editing'), value:false, primary:true },
          { label: language('Ana menüye dön','Return to main menu'), value:true, danger:true }], { cls:'skc-exit' });
      if (st.done) return;
      if (!exit) { root.inert = false; backBtn.focus(); return; }
      st.done = true; cleanup(); root.remove(); await onCancel();
      return;
    }
    if (st.step === 1 && st.stage > 0) { st.stage--; refresh(); return; }
    if (st.step > 0) go(st.step - 1);
  }
  function finish() {
    if (st.done) return; st.done = true;
    const result = buildCreatorResult(st);
    root.classList.add('leaving');
    cleanup();
    setTimeout(() => { root.remove(); try { onDone && onDone(result); } catch (e) { console.error(e); } }, 700);
  }
  function onKey(e) {
    if (!root.isConnected || st.done || (anyPanel && anyPanel())) return;
    const tg = e.target, isText = tg && (tg.tagName === 'TEXTAREA' || (tg.tagName === 'INPUT' && tg.type === 'text'));
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    if (e.repeat) {
      if (e.key === 'Enter' || (!isText && e.key === 'Backspace')) e.preventDefault();
      return;
    }
    if (e.key === 'Enter') {
      if (tg?.tagName === 'BUTTON' && root.contains(tg)) return;
      e.preventDefault();
      if (isText && st.step === STEPS.length - 1 && pane) {
        const inputs = [...pane.querySelectorAll('.skc-input')];
        const idx = inputs.indexOf(tg);
        if (idx === 0 && inputs[1]) { inputs[1].focus(); inputs[1].select(); return; }
      }
      if (tg && tg.blur && tg !== document.body) tg.blur();
      next();
    }
    else if (e.key === 'Backspace' && !isText) { e.preventDefault(); back(); }
    else if (!isText && st.step === 1 && /^\d$/.test(e.key)) {
      const card = pane.querySelector('.skc-bgcard[aria-keyshortcuts="' + e.key + '"]');
      if (card) { e.preventDefault(); card.click(); }
    }
  }
  function cleanup() { clearTimeout(agesTimer); clearTimeout(advanceTimer); removeEventListener('keydown', onKey); bd.destroy(); hideTip(); }
  addEventListener('keydown', onKey);
  refresh(false);
  root.classList.add('on');
  if (auto) { // test shortcut: first option of every stage, straight into the world
    for (const stg of backgroundStages(st.culture)) if (stg.id !== 'origin') st.picks[stg.id] = stg.options[0].id;
    setTimeout(finish, 50);
  }

  return {
    root,
    get state() { return st; },
    result: () => buildCreatorResult(st),
    close() { if (st.done) return; st.done = true; cleanup(); root.remove(); },
  };
}
