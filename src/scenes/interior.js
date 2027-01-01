// Sancak — "Yaşayan diorama" interiors.
// A 2.5D layered parallax scene painted procedurally on Canvas 2D: taverns, halls, keeps,
// markets, arenas, smithies, villages, courts, dungeons and camps. Opens instantly inside
// the settlement screen, animated and interactive, with an accessible DOM side strip.
//
// Structure
//   * pure layer (Node-safe): normalizeOpts, lightingAt, layoutScene, depth helpers, hitTest
//   * painter layer: DRAW[type] prop painters, walls, floors, skies, figures (Canvas 2D only)
//   * renderer: createRenderer(layout, {makeCanvas}) — DOM-free, bakes layers, draws frames
//   * openInterior(container, opts) — wires the renderer to the DOM
//
// Everything is deterministic from opts.seed. Nothing touches document/window at import time.

import { RNG, hash, hashStr, hash01, clamp, lerp, smooth } from '../core/rng.js';
import { braid, pennant, ramp, rosette, skyline } from './atelier.js';
import { drawKaftan, drawCloak, drawNeck } from './garments.js';
import { figurePose, hammerPhase, IMPACT, HAMMER, BELLOWS, LUTE_ANGLE } from './figurePose.js';
export { figurePose, hammerPhase };
import { Noise2 } from '../core/noise.js';
import { CULTURES } from '../data/cultures.js';
import { tx } from '../i18n/index.js';
import { roomExpression } from './roomMood.js';
import { solarHour } from '../sim/calendar.js';
import { paintProfile, profilePainter } from './miniature.js';
import { skinColor } from '../gfx/portrait.js';

export const SCENE_W = 1600, SCENE_H = 900, PAD_X = 260, PAD_Y = 70;
const W = SCENE_W, H = SCENE_H, TAU = Math.PI * 2;

export const KINDS = ['tavern', 'hall', 'keep', 'market', 'arena', 'smithy', 'village', 'court', 'dungeon', 'camp', 'loft', 'temple', 'bath'];
export const OUTDOOR_KINDS = new Set(['market', 'arena', 'village', 'camp']);
// the highland stone ring and the forest grove stand under the sky
export const OPEN_TEMPLES = new Set(['highland', 'forest']);
export const isOutdoor = (kind, culture) => OUTDOOR_KINDS.has(kind) || (kind === 'temple' && OPEN_TEMPLES.has(culture));
export const HOTSPOT_KINDS = ['trade', 'recruit', 'rest', 'gamble', 'listen', 'exit', 'forge', 'notice', 'arena', 'prison', 'throne', 'storage'];
export const ROLES = ['notable', 'wanderer', 'lord', 'lady', 'merchant', 'bard', 'innkeeper', 'smith', 'guard', 'prisoner', 'commoner', 'gambler', 'ruler', 'priest'];

export const KIND_LABELS = {
  tavern: 'Meyhane', hall: 'Konak Salonu', keep: 'Kale Burcu', market: 'Çarşı', arena: 'Er Meydanı',
  smithy: 'Demirci Ocağı', village: 'Köy Meydanı', court: 'Saray Divanı', dungeon: 'Zindan', camp: 'Ordugâh', loft: 'Han Odaları', temple: 'Tapınak', bath: 'Hamam',
};
export const HOTSPOT_LABELS = {
  trade: 'Alışveriş', recruit: 'Adam Topla', rest: 'Dinlen', gamble: 'Zar Masası', listen: 'Kulak Ver',
  exit: 'Çıkış', forge: 'Örs ve Ocak', notice: 'İlan Tahtası', arena: 'Meydana Çık', prison: 'Zindan Kapısı',
  throne: 'Taht', storage: 'Ambar',
};
export const ROLE_LABELS = {
  notable: 'İleri gelen', wanderer: 'Gezgin', lord: 'Bey', lady: 'Hanım', merchant: 'Tüccar', bard: 'Ozan',
  innkeeper: 'Meyhaneci', smith: 'Demirci', guard: 'Muhafız', prisoner: 'Tutsak', commoner: 'Halktan biri',
  gambler: 'Zarcı', ruler: 'Hükümdar', priest: 'Rahip',
};
const MOODS = {
  happy: 'Keyifli', neşeli: 'Keyifli', keyifli: 'Keyifli', content: 'Hoşnut', neutral: '', calm: 'Sakin',
  angry: 'Öfkeli', öfkeli: 'Öfkeli', sad: 'Kederli', kederli: 'Kederli', drunk: 'Çakırkeyf', sarhoş: 'Çakırkeyf',
  afraid: 'Tedirgin', scared: 'Tedirgin', korkmuş: 'Tedirgin', proud: 'Mağrur', suspicious: 'Kuşkulu', tired: 'Yorgun',
};

const NZ = new Noise2(0x5a9c);
const nz = (x, y = 0) => NZ.n(x, y);
const frac = x => x - Math.floor(x);

// ---------------------------------------------------------------------------------------------
// colour helpers (arrays [r,g,b] 0..255; hex strings accepted everywhere)
const _cc = new Map();
function C(hex) {
  if (Array.isArray(hex)) return hex;
  let v = _cc.get(hex);
  if (v) return v;
  let h = String(hex || '#888888').trim().replace('#', '');
  if (h.length === 3) h = h.split('').map(ch => ch + ch).join('');
  const n = parseInt(h.slice(0, 6), 16);
  v = Number.isFinite(n) && h.length >= 6 ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [136, 136, 136];
  if (_cc.size > 4000) _cc.clear();
  _cc.set(hex, v);
  return v;
}
const mixc = (a, b, t) => { a = C(a); b = C(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
const mulc = (a, k) => { a = C(a); return [a[0] * k, a[1] * k, a[2] * k]; };
const cl8 = v => (v < 0 ? 0 : v > 255 ? 255 : v) | 0;
function css(c, al = 1) {
  c = C(c);
  return al >= 1 ? `rgb(${cl8(c[0])},${cl8(c[1])},${cl8(c[2])})` : `rgba(${cl8(c[0])},${cl8(c[1])},${cl8(c[2])},${Math.max(0, al).toFixed(3)})`;
}
const isHex = s => typeof s === 'string' && /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s.trim());

// ---------------------------------------------------------------------------------------------
// options
const SEASONS = {
  spring: 'spring', ilkbahar: 'spring', bahar: 'spring', summer: 'summer', yaz: 'summer',
  autumn: 'autumn', fall: 'autumn', sonbahar: 'autumn', 'güz': 'autumn', guz: 'autumn', winter: 'winter', 'kış': 'winter', kis: 'winter',
};
const WEATHERS = {
  clear: 'clear', sunny: 'clear', fair: 'clear', 'açık': 'clear', acik: 'clear', cloudy: 'cloudy', overcast: 'cloudy', bulutlu: 'cloudy',
  rain: 'rain', rainy: 'rain', 'yağmur': 'rain', yagmur: 'rain', 'yağmurlu': 'rain', storm: 'storm', thunder: 'storm', 'fırtına': 'storm', firtina: 'storm',
  snow: 'snow', snowy: 'snow', kar: 'snow', 'karlı': 'snow', blizzard: 'snow', fog: 'fog', mist: 'fog', foggy: 'fog', sis: 'fog', sisli: 'fog',
};
const lowerTr = s => String(s == null ? '' : s).trim().toLocaleLowerCase('tr');
// Avoid adding 24 to an already normalized hour. The resulting rounding
// error can move an exact sunrise or sunset across the day/night boundary.
const localHour = value => {
  const h = Number.isFinite(+value) ? +value % 24 : 0;
  return h < 0 ? h + 24 : h;
};

function normPerson(p, culture, i) {
  const c = CULTURES[culture];
  const id = String(p.id);
  const hh = hashStr(id);
  const role = ROLES.includes(p.role) ? p.role : 'commoner';
  let colors = Array.isArray(p.colors) ? p.colors.filter(isHex).map(s => (s[0] === '#' ? s : '#' + s)) : [];
  if (colors.length < 1) colors.push(c.colors[hh % 4]);
  if (colors.length < 2) colors.push(c.colors[(hh >>> 3) % 4] === colors[0] ? c.colors[((hh >>> 3) + 1) % 4] : c.colors[(hh >>> 3) % 4]);
  const portrait = p.portrait && typeof p.portrait === 'object' && (p.portrait.width > 0 || p.portrait.getContext) ? p.portrait : null;
  return {
    id, name: p.name != null ? String(p.name) : '', title: p.title != null ? String(p.title) : '', role, colors,
    portrait, highlight: !!p.highlight, mood: p.mood, female: p.female === true || role === 'lady' ? true : p.female === false ? false : null,
    genes: p.genes && typeof p.genes === 'object' ? p.genes : null,
    age: Number.isFinite(p.age) ? p.age : null,
    relation: Number.isFinite(p.relation) ? p.relation : 0,
    identity: p.identity == null ? id : String(p.identity),
    _i: i,
  };
}

export function normalizeOpts(o) {
  o = o && typeof o === 'object' ? o : {};
  if (o._norm) return o;
  const kind = KINDS.includes(o.kind) ? o.kind : 'tavern';
  const culture = CULTURES[o.culture] ? o.culture : 'west';
  const wealth = clamp(Number.isFinite(+o.wealth) && o.wealth !== null && o.wealth !== '' ? +o.wealth : 0.5, 0, 1);
  let tod = Number.isFinite(+o.timeOfDay) && o.timeOfDay !== null && o.timeOfDay !== '' ? +o.timeOfDay : 19;
  tod = localHour(tod);
  const season = SEASONS[lowerTr(o.season)] || 'summer';
  const weather = WEATHERS[lowerTr(o.weather)] || 'clear';
  const seed = typeof o.seed === 'number' && Number.isFinite(o.seed) ? (Math.floor(Math.abs(o.seed)) >>> 0)
    : hashStr(String(o.seed != null ? o.seed : (o.settlementName || 'sancak')));
  const seen = new Set();
  const people = [];
  (Array.isArray(o.people) ? o.people : []).forEach((p, i) => {
    if (!p || p.id == null || seen.has(String(p.id))) return;
    seen.add(String(p.id)); people.push(normPerson(p, culture, i));
  });
  const hs = new Set();
  const hotspots = [];
  (Array.isArray(o.hotspots) ? o.hotspots : []).forEach(h => {
    if (!h || h.id == null || hs.has(String(h.id))) return;
    hs.add(String(h.id));
    const k = HOTSPOT_KINDS.includes(h.kind) ? h.kind : 'notice';
    hotspots.push({ id: String(h.id), kind: k, label: h.label != null && String(h.label).trim() ? String(h.label) : HOTSPOT_LABELS[k] });
  });
  return {
    _norm: true, kind, culture, wealth, timeOfDay: tod, daylight: o.daylight, season, weather, seed,
    spirit: Number.isFinite(o.spirit) ? clamp(o.spirit,-1,1) : (wealth-.5)*.42,
    settlementName: o.settlementName != null ? String(o.settlementName) : '',
    kindLabel: o.kindLabel != null && String(o.kindLabel).trim() ? String(o.kindLabel) : '',
    people, hotspots,
    onPerson: typeof o.onPerson === 'function' ? o.onPerson : null,
    onHotspot: typeof o.onHotspot === 'function' ? o.onHotspot : null,
    audio: o.audio || null,
  };
}

// ---------------------------------------------------------------------------------------------
// lighting
const CLOUD = { clear: 0, cloudy: 0.6, rain: 0.78, storm: 0.92, snow: 0.66, fog: 0.72 };

export function lightingAt(hours, weather = 'clear', outdoor = false, light) {
  const h = localHour(hours);
  const rise=light?.rise ?? 6.3, set=light?.set ?? 18.8;
  const day = smooth(rise-1.3, rise+1.3, h) * (1 - smooth(set-1.4, set+1.4, h));
  const warm = clamp(Math.exp(-(((h - rise - .4) / 1.15) ** 2)) + Math.exp(-(((h - set + .1) / 1.15) ** 2)), 0, 1);
  const cloud = CLOUD[weather] != null ? CLOUD[weather] : 0;
  let skyTop = mixc('#070b13', '#5d7d94', day), skyBot = mixc('#151d2b', '#c6cbbd', day);
  skyTop = mixc(skyTop, '#3b3d45', warm * 0.55); skyBot = mixc(skyBot, '#c2844c', warm * 0.72);
  const gray = mixc('#181b20', '#8c9092', day);
  skyTop = mixc(skyTop, mulc(gray, weather === 'storm' ? 0.55 : 0.82), cloud);
  skyBot = mixc(skyBot, weather === 'storm' ? mulc(gray, 0.7) : gray, cloud * 0.85);
  const a = clamp((h - rise) / (set-rise), -0.1, 1.1) * Math.PI;
  const sunX = 0.5 - Math.cos(a) * 0.46, sunY = 0.95 - Math.sin(a) * 0.8;
  const solar = solarHour(h, light);
  const ma = frac((solar - 18 + 24) / 24) * 2 * Math.PI;
  const moonX = 0.5 - Math.cos(ma) * 0.42, moonY = 0.9 - Math.sin(ma) * 0.7;
  const lum = outdoor ? lerp(0.3, 1, day) * (1 - cloud * 0.28) : lerp(0.27, 0.84, day) * (1 - cloud * 0.22);
  const darkTint = outdoor ? mixc('#0a1222', '#2a1a12', warm * 0.5) : mixc('#120b07', '#0d0d14', 0.2);
  return {
    h, day, warm, cloud, weather, outdoor, skyTop, skyBot, sunX, sunY, sunUp: h >= rise && h < set, moonX, moonY,
    moonUp: day < 0.6 && Math.sin(ma) > 0.05, stars: clamp(1 - day * 1.7, 0, 1) * (1 - cloud * 0.9),
    dark: clamp(1 - lum, 0, 0.92), darkTint, warmTint: [255, 150, 70],
    shaft: day * (1 - cloud * 0.85) * (1 - warm * 0.25), sunDir: clamp((solar - 12) / 6, -1, 1),
    lampsOn: day < 0.55,
  };
}

function lightMult(g, lit) {
  switch (g.on) {
    case 'night': return clamp(1 - lit.day * 1.4, 0, 1);
    case 'lamp': return lerp(0.3, 1, 1 - lit.day);
    case 'day': return lit.day * (1 - lit.cloud * 0.55);
    default: return 1;
  }
}

// Darkness (0..1) and warm firelight (0..1) at a world point. Pure.
export function lightField(L, lit, x, y) {
  let base = lit.dark;
  if (!L.outdoor) base = clamp(base + smooth(L.floorY * 0.55, -PAD_Y, y) * 0.26 + smooth(L.floorY + 60, H + 40, y) * 0.06, 0, 0.95);
  else if (L.kind === 'camp') base = clamp(base + 0.04, 0, 0.95);
  if (L.kind === 'dungeon') base = clamp(base * 0.6 + 0.4, 0, 0.95);
  let sum = 0, warm = 0;
  for (const g of L.lights) {
    const m = lightMult(g, lit);
    if (m <= 0.001) continue;
    const dx = x - g.x, dy = (y - g.y) * 1.15;
    const q = (dx * dx + dy * dy) / (g.r * g.r);
    if (q >= 1) continue;
    const fall = (1 - q) * (1 - q) * g.i * m;
    sum += fall;
    if (g.warm) warm += fall * g.warm;
  }
  return { d: base * (1 - clamp(sum, 0, 1) * 0.9), warm: clamp(warm * (0.35 + base), 0, 1) };
}

// ---------------------------------------------------------------------------------------------
// culture style & palette
const CULTURE_STYLE = {
  steppe: { wall: 'felt', floor: 'carpet', win: 'crown', decor: 'kilim', roof: 'yurt', helm: 'spike', hat: 'bork', column: 'pole', tent: 'yurt' },
  north: { wall: 'longhouse', floor: 'planks', win: 'shutter', decor: 'shields', roof: 'turf', helm: 'nasal', hat: 'hood', column: 'carved', tent: 'aframe' },
  west: { wall: 'timber', floor: 'flagstone', win: 'pointed', decor: 'tapestry', roof: 'slate', helm: 'kettle', hat: 'chaperon', column: 'stone', tent: 'pavilion' },
  desert: { wall: 'arches', floor: 'tiles', win: 'lattice', decor: 'mosaic', roof: 'flat', helm: 'spike', hat: 'turban', column: 'slender', tent: 'bedouin' },
  empire: { wall: 'marble', floor: 'mosaic', win: 'round', decor: 'mosaic', roof: 'tile', helm: 'crest', hat: 'none', column: 'marble', tent: 'pavilion' },
  forest: { wall: 'logs', floor: 'planks', win: 'carved', decor: 'carving', roof: 'thatch', helm: 'spike', hat: 'fur', column: 'carved', tent: 'aframe' },
  highland: { wall: 'rubble', floor: 'flagstone', win: 'slit', decor: 'tartan', roof: 'stone', helm: 'cap', hat: 'bonnet', column: 'stone', tent: 'aframe' },
};

export function styleFor(culture, kind, wealth = 0.5, season = 'summer') {
  const s = { ...(CULTURE_STYLE[culture] || CULTURE_STYLE.west) };
  if (kind === 'dungeon') { s.wall = 'dungeon'; s.floor = 'flagstone'; s.win = 'grate'; }
  if (kind === 'keep') {
    if (['felt', 'timber', 'logs', 'longhouse'].includes(s.wall)) s.wall = 'rubble';
    if (s.win !== 'lattice') s.win = 'slit';
    if (s.column === 'pole' || s.column === 'carved') s.column = 'stone';
    if (s.floor === 'carpet' || s.floor === 'planks') s.floor = 'flagstone';
  }
  if (kind === 'smithy') { if (s.wall === 'marble' || s.wall === 'felt') s.wall = 'rubble'; s.floor = 'earth'; if (s.win === 'crown') s.win = 'shutter'; }
  if ((kind === 'tavern') && wealth < 0.3 && s.floor !== 'carpet') s.floor = 'earth';
  if (kind === 'loft' && s.floor !== 'carpet') s.floor = 'planks'; // an upper floor is boarded, whatever the street is paved with
  if (kind === 'temple' && ['timber', 'longhouse'].includes(s.wall) && culture === 'west') { s.wall = 'rubble'; s.column = 'stone'; }
  if (kind === 'bath') {
    if (['steppe', 'desert', 'empire'].includes(culture)) { s.wall = culture === 'empire' ? 'marble' : 'arches'; s.floor = culture === 'empire' ? 'mosaic' : 'tiles'; }
    else if (culture === 'north' || culture === 'forest') { s.wall = culture === 'north' ? 'longhouse' : 'logs'; s.floor = 'planks'; }
    else { s.floor = 'planks'; }
  }
  if (kind === 'market') s.floor = culture === 'steppe' ? 'earth' : culture === 'desert' ? 'sandstone' : 'cobbles';
  if (kind === 'arena') s.floor = 'sand';
  if (kind === 'village' || kind === 'camp' || (kind === 'temple' && OPEN_TEMPLES.has(culture))) s.floor = culture === 'desert' ? 'sandground' : 'grass';
  if ((kind === 'village' || kind === 'camp' || kind === 'market' || (kind === 'temple' && OPEN_TEMPLES.has(culture))) && season === 'winter' && culture !== 'desert') s.snowGround = true;
  return s;
}

function paletteFor(culture, kind, wealth) {
  const c = CULTURES[culture] || CULTURES.west;
  const wood = C(c.wood), stone = C(c.stone);
  const plaster = { steppe: '#d6c49c', north: '#6b5640', west: '#d8cba9', desert: '#d9c49a', empire: '#e2d9c4', forest: '#8a6a48', highland: '#a39c8c' }[culture] || '#d8cba9';
  return {
    wood, woodD: mulc(wood, 0.55), woodDD: mulc(wood, 0.34), woodL: mixc(wood, '#d9b98a', 0.32),
    stone, stoneD: mulc(stone, 0.6), stoneL: mixc(stone, '#f2ead8', 0.28), plaster: C(plaster),
    cloth: c.colors.map(C), gold: C('#b8903e'), goldHi: C('#e0bd6a'), iron: C('#34353a'), steel: C('#7d8a8f'),
    ink: C('#15130f'), vellum: C('#e9dfc6'), vellum2: C('#d8cba9'), oxblood: C('#7a1f1f'), verdigris: C('#3f6f63'),
    azure: C('#2e4a6b'), leather: C('#6a4428'), straw: C('#c9a85a'), rich: wealth, skin: c.skin, hair: c.hair.map(C), beard: c.beard,
  };
}

// ---------------------------------------------------------------------------------------------
// depth model: a single vanishing point; scale and parallax both follow 1/z
export function depthRatio(L, y) { return (Math.max(y, L.floorY) - L.vpY) / (L.floorY - L.vpY); }
export function depthScale(L, y) { return 0.66 * depthRatio(L, y); }
export function depthFactor(L, y) { return 0.7 * depthRatio(L, y); }
const floorX = (L, X, y) => L.vpX + (X - L.vpX) * (y - L.vpY) / (L.floorY - L.vpY);

// ---------------------------------------------------------------------------------------------
// layout
function addProp(L, type, x, y, w, h, extra = {}) {
  const wall = !!extra.wall;
  const p = {
    type, x, y, w, h, id: 'p' + L.props.length, lift: 0,
    f: wall ? L.wallF : depthFactor(L, y), sc: wall ? 1 : depthScale(L, y), z: y, ...extra,
  };
  if (extra.z == null) p.z = wall ? y - 2000 + L.props.length * 0.01 : y;
  p.seed = hash(L.seed, L.props.length, hashStr(type));
  L.props.push(p);
  return p;
}
// floor prop sized in "human units" (a standing person is 250 tall at scale 1)
function fprop(L, type, x, y, bw, bh, extra) { const s = depthScale(L, y); return addProp(L, type, x, y, bw * s, bh * s, extra); }
function wprop(L, type, x, yb, w, h, extra) { return addProp(L, type, x, yb, w, h, { wall: true, ...extra }); }
function anchor(L, kind, p) { (L.anchors[kind] = L.anchors[kind] || []).push(p); return p; }
function slot(L, o) {
  const s = {
    pose: 'stand', facing: 1, action: 'idle', lift: 0, prio: 5, tags: ['*'], seat: null, ...o,
    used: false, key: 'sl' + L.slots.length,
  };
  if (s.z == null) s.z = s.y;
  L.slots.push(s);
  return s;
}
function addAnim(L, type, x, y, extra = {}) {
  const a = { type, x, y, z: y, f: extra.wall ? L.wallF : depthFactor(L, y), sc: extra.wall ? 1 : depthScale(L, y), seed: hash(L.seed, L.anims.length, 77), ...extra };
  if (extra.z == null) a.z = extra.wall ? y - 1000 + L.anims.length * 0.01 : y + 0.6;
  L.anims.push(a);
  return a;
}
function addLight(L, x, y, r, i, on = 'always', warm = 1, flick = 0) { L.lights.push({ x, y, r, i, on, warm, flick }); }
function addEmitter(L, type, x, y, rate, extra = {}) { L.emitters.push({ type, x, y, rate, f: extra.f != null ? extra.f : depthFactor(L, Math.max(y, L.floorY)), acc: 0, ...extra }); }
function addWindow(L, x, y, w, h, shape) {
  const win = { x, y, w, h, shape: shape || (L.style.win === 'slit' && w >= 70 ? 'round' : L.style.win) };
  L.windows.push(win);
  if (!L.outdoor) addLight(L, x, L.floorY + 40, Math.max(260, w * 2.6), 0.55, 'day', 0);
  return win;
}
// seats behind a table (drawn before the table so it occludes their legs)
function tableSeats(L, t, n, tags, prio = 3, action = 'drink') {
  const out = [];
  for (let i = 0; i < n; i++) {
    const x = t.x + (i - (n - 1) / 2) * (t.w / Math.max(n, 1.6)) * 0.95;
    out.push(slot(L, { x, y: t.y - 6, z: t.z - 0.5, pose: 'sit', seat: 'bench', facing: x < t.x ? 1 : -1, tags, prio, action }));
  }
  return out;
}

// --- kind builders ----------------------------------------------------------------------------
function decorFor(L) { return L.style.decor; }

function buildTavern(L, r) {
  const m = r.chance(0.5), X = x => (m ? W - x : x), fy = L.floorY, st = L.style, cc = L.pal.cloth;
  L.mirror = m;
  addWindow(L, X(580), 175, 120, 210);
  if (L.wealth > 0.22) addWindow(L, X(1080), 175, 120, 210);
  // hearth (steppe & poor: an open fire pit; others a chimney hearth)
  const pit = st.wall === 'felt';
  const hx = X(250);
  const hearth = pit ? fprop(L, 'firepit', X(330), fy + 120, 230, 70) : wprop(L, 'hearth', hx, fy + 6, 300, fy + 6 + PAD_Y, { z: fy + 1 });
  const fireX = pit ? hearth.x : hx, fireY = pit ? hearth.y - hearth.h * 0.35 : fy - 14;
  const fs = pit ? hearth.sc : 0.9;
  addAnim(L, 'fire', fireX, pit ? hearth.y + 0.5 : fy + 2, { wy: fireY, w: 120 * fs, h: 120 * fs, wall: !pit, z: pit ? hearth.z + 0.5 : fy + 2, f: pit ? hearth.f : L.wallF });
  addLight(L, fireX, fireY - 30, 560, 0.95, 'always', 1, 1);
  addEmitter(L, 'ember', fireX, fireY - 40 * fs, 7, { w: 70 * fs, f: pit ? hearth.f : L.wallF, top: pit ? -40 : 200 });
  addEmitter(L, 'smoke', fireX, fireY - 70 * fs, pit ? 1.6 : 0.7, { w: 50 * fs, f: pit ? hearth.f : L.wallF });
  if (pit) L.wallDecor.push({ type: 'kilim', x: X(300), y: 250, w: 230, h: 190 });
  // back-wall furniture
  const door = anchor(L, 'exit', wprop(L, 'door', X(770), fy, 125, 215));
  anchor(L, 'notice', wprop(L, 'board', X(905), 470, 105, 118));
  const shelves = wprop(L, 'shelves', X(1300), fy - 6, 300, 300, { flip: m });
  void shelves; void door;
  if (!pit && L.wealth > 0.35) L.wallDecor.push({ type: decorFor(L), x: X(1080), y: 410, w: 120, h: 110, small: true });
  const counter = anchor(L, 'trade', fprop(L, 'counter', X(1300), 700, 360, 105, { flip: m }));
  anchor(L, 'rest', fprop(L, 'stairs', X(1530), 612, 230, 330, { flip: m }));
  const t1 = fprop(L, 'table', X(560), 718, 250, 100, { items: 'tankards', bench: true });
  const t2 = anchor(L, 'recruit', fprop(L, 'table', X(965), 690, 230, 100, { items: 'sword', bench: true }));
  const t3 = fprop(L, 'table', X(790), 858, 320, 100, { items: 'tankards', cloth: L.wealth > 0.65 ? cc[0] : null });
  const dice = anchor(L, 'gamble', fprop(L, 'roundTable', X(320), 805, 175, 95, { items: 'dice' }));
  const stool = anchor(L, 'listen', fprop(L, 'stool', X(455), 642, 48, 64, { lute: true }));
  anchor(L, 'storage', fprop(L, 'barrels', X(1495), 815, 210, 175, { flip: m }));
  L.decals.push({ type: 'rug', X0: X(380), X1: X(530), z0: 1.0, z1: 0.86, colors: [cc[3], cc[0], cc[2]] });
  if (L.wealth > 0.55) L.decals.push({ type: 'rug', X0: X(820) - 130, X1: X(820) + 130, z0: 0.84, z1: 0.72, colors: [cc[0], cc[1], cc[2]] });
  // lanterns & candles
  for (const [lx, d] of [[X(560), 690], [X(965), 670], [X(1290), 700]]) {
    const len = 120 + r.int(0, 40);
    addAnim(L, 'lantern', lx, d, { wy: 40, len });
    addLight(L, lx, 40 + len * depthScale(L, d) / 0.66 + 30, 280, 0.42, 'lamp', 1, 1);
  }
  for (const t of [t1, t3, dice]) addCandles(L, t, t === t3 ? 2 : 1, r);
  // haze
  L.haze = { y: 90, amount: 0.55 + (1 - L.wealth) * 0.3 };
  // slots
  const facIn = x => (x < W / 2 ? 1 : -1);
  slot(L, { x: counter.x, y: counter.y, worktop: -counter.h/counter.sc, z: counter.z - 0.5, tags: ['innkeeper', 'merchant'], prio: 0, action: 'wipe', facing: facIn(counter.x) });
  slot(L, { x: stool.x, y: stool.y + 1, z: stool.z + 0.5, pose: 'sit', tags: ['bard'], prio: 0, action: 'play', facing: facIn(stool.x) });
  for (const s of tableSeats(L, dice, 2, ['gambler', 'wanderer', 'commoner', '*'], 2, 'dice')) s.prio = s.tags[0] === 'gambler' ? 1 : 2;
  tableSeats(L, t3, 3, ['lord', 'lady', 'notable', 'merchant', 'ruler', '*'], 2);
  tableSeats(L, t1, 2, ['notable', 'merchant', 'commoner', 'gambler', '*'], 3);
  tableSeats(L, t2, 2, ['wanderer', 'guard', 'notable', '*'], 2);
  slot(L, { x: t1.x - t1.w / 2 - 22 * t1.sc, y: t1.y + 4, z: t1.z + 0.5, pose: 'sit', seat: 'stool', tags: ['*', 'commoner', 'wanderer'], prio: 6, facing: 1, action: 'drink' });
  slot(L, { x: counter.x - (m ? -1 : 1) * 120 * counter.sc, y: 772, tags: ['wanderer', 'commoner', 'merchant', 'guard', '*'], prio: 4, action: 'lean', facing: m ? 1 : -1 });
  slot(L, { x: counter.x + (m ? -1 : 1) * 40 * counter.sc, y: 786, tags: ['wanderer', 'commoner', 'notable', '*'], prio: 4, action: 'drink', facing: m ? 1 : -1 });
  slot(L, { x: X(770) + (m ? -1 : 1) * 95, y: fy + 34, tags: ['guard', 'wanderer', '*'], prio: 5, action: 'wait', facing: facIn(X(770)) });
  slot(L, { x: X(175), y: 690, tags: ['notable', 'commoner', 'smith', '*'], prio: 4, action: 'gesture', facing: facIn(X(175)) });
  slot(L, { x: X(640), y: fy + 46, tags: ['*', 'commoner', 'merchant'], prio: 6, action: 'idle', facing: m ? 1 : -1 });
  L.fbFloor.push({ x: X(1130), y: 840 }, { x: X(140), y: 880 }, { x: X(660), y: 640 }, { x: X(1180), y: 640 });
}

function addCandles(L, t, n, r) {
  if (n <= 0) return;
  const topY = t.y - (t.lift || 0) - t.h;
  // Use alternating gaps in the actual feast layout. Randomly placing a
  // candle here could put a lit wick inside a loaf or a goblet.
  const places=t.items==='feast'?feastPlaces(L.rich):null;
  for (let i = 0; i < n; i++) {
    const u=n===1?(r.next()-.5)*.3:(i/(n-1)-.5)*.6;
    const offset = places ? places.candles[i] : t.items === 'goblets' ? .238 :
      t.items === 'dice' ? (i ? .198 : -.342) : t.items === 'tankards' ? (u<0 ? -.116 : .116) : u;
    const x=t.x+t.w*offset;
    addAnim(L, 'candle', x, t.y, { wy: topY + t.h * 0.08, z: t.z + 0.2, f: t.f, sc: t.sc });
    addLight(L, x, topY - 12, 190 + 40 * t.sc, 0.38, 'night', 1, 1);
  }
}

function buildHall(L, r, variant) {
  const fy = L.floorY, court = variant === 'court', keep = variant === 'keep', cc = L.pal.cloth, st = L.style;
  const rich = clamp(L.wealth + (court ? 0.25 : 0) - (keep ? 0.15 : 0), 0, 1);
  L.rich = rich;
  if (keep) {
    for (const x of [520, 800, 1080]) addWindow(L, x, 150, 34, 165, st.win === 'lattice' ? 'lattice' : 'slit');
    L.wallDecor.push({ type: 'banner', x: 655, y: 60, w: 78, h: 250, emblem: r.int(0, 7), c1: cc[0], c2: cc[1] });
    L.wallDecor.push({ type: 'banner', x: 945, y: 60, w: 78, h: 250, emblem: r.int(0, 7), c1: cc[1], c2: cc[0] });
    L.wallDecor.push({ type: st.decor === 'tartan' ? 'tartan' : st.decor === 'shields' ? 'shields' : 'shields', x: 800, y: 330, w: 260, h: 90 });
  } else {
    const winShape = st.win === 'crown' ? 'crown' : st.win === 'shutter' || st.win === 'carved' ? st.win : st.win;
    if (winShape === 'crown') addWindow(L, W / 2, -30, 150, 150, 'crown');
    else { addWindow(L, 395, 95, 112, 230); addWindow(L, 1205, 95, 112, 230); }
    L.wallDecor.push({ type: decorFor(L) === 'shields' ? 'shields' : decorFor(L) === 'kilim' ? 'kilim' : decorFor(L) === 'tartan' ? 'tartan' : decorFor(L) === 'carving' ? 'carving' : 'tapestry', x: 395, y: 350, w: 175, h: 170 });
    L.wallDecor.push({ type: decorFor(L) === 'shields' ? 'shields' : decorFor(L) === 'kilim' ? 'kilim' : decorFor(L) === 'tartan' ? 'tartan' : decorFor(L) === 'carving' ? 'carving' : 'tapestry', x: 1205, y: 350, w: 175, h: 170 });
    L.wallDecor.push({ type: 'banner', x: 680, y: 40, w: 92, h: 310, emblem: r.int(0, 7), c1: cc[0], c2: cc[1] });
    L.wallDecor.push({ type: 'banner', x: 950, y: 40, w: 92, h: 310, emblem: r.int(0, 7), c1: cc[0], c2: cc[1] });
    if (court || rich > 0.6) L.wallDecor.push({ type: 'canopy', x: 800, y: 150, w: 210, h: 360, c1: cc[0], c2: cc[1] });
  }
  const cols = keep ? [290, 1310] : [255, 560, 1040, 1345];
  for (const x of cols) addProp(L, 'column', x, fy + 22, (keep ? 98 : 78) * depthScale(L, fy + 22), fy + 22 + PAD_Y, { style: st.column });
  const dais = fprop(L, 'dais', 800, fy + 50, keep ? 300 : 480, keep ? 34 : 48);
  const lift = dais.h * 0.92;
  const throne = anchor(L, 'throne', addProp(L, 'throne', 800, fy + 32, 132 * depthScale(L, fy + 32), 215 * depthScale(L, fy + 32), { z: dais.z + 1, lift, small: keep }));
  const chair = keep ? null : addProp(L, 'chair', 925, fy + 32, 74 * depthScale(L, fy + 32), 140 * depthScale(L, fy + 32), { z: dais.z + 1, lift });
  const bx = keep ? [610, 990] : [640, 960];
  for (const x of bx) {
    const b = fprop(L, 'brazier', x, fy + 78, 74, 118);
    const top = b.y - b.h * 0.88;
    addAnim(L, 'fire', b.x, b.y + 0.5, { wy: top, w: 60 * b.sc, h: 80 * b.sc, z: b.z + 0.5, f: b.f, sc: b.sc });
    addLight(L, b.x, top - 20, 430, 0.85, 'always', 1, 1);
    addEmitter(L, 'ember', b.x, top - 20, 4, { w: 30 * b.sc, f: b.f, top: 60 });
    addEmitter(L, 'smoke', b.x, top - 50, 0.5, { w: 25, f: b.f });
  }
  anchor(L, 'exit', wprop(L, 'door', 1470, fy, keep ? 130 : 150, keep ? 215 : 248, { big: true }));
  let table = null;
  if (keep) {
    table = anchor(L, 'notice', fprop(L, 'table', 800, 785, 320, 100, { items: 'map' }));
    addCandles(L, table, 2, r);
    anchor(L, 'recruit', wprop(L, 'weaponRack', 470, fy - 8, 210, 175));
    anchor(L, 'storage', fprop(L, 'chest', 1240, 700, 120, 72));
    anchor(L, 'prison', wprop(L, 'cellDoor', 135, fy, 110, 190, { dark: true }));
    L.decals.push({ type: 'straw', X0: 300, X1: 1300, z0: 0.98, z1: 0.62, n: 30 });
  } else if (!court) {
    table = fprop(L, 'table', 800, 778, 780, 105, { items: 'feast', bench: true, cloth: rich > 0.45 ? cc[0] : null });
    addCandles(L, table, rich > 0.5 ? 4 : 2, r);
    anchor(L, 'notice', fprop(L, 'lectern', 1215, fy + 100, 72, 135));
    anchor(L, 'storage', fprop(L, 'chest', 385, fy + 100, 112, 72));
  } else {
    L.decals.push({ type: 'runner', X0: 730, X1: 870, z0: 0.97, z1: 0.58, colors: [cc[0], cc[1], cc[3]] });
    anchor(L, 'notice', fprop(L, 'lectern', 1215, fy + 100, 72, 135));
    anchor(L, 'storage', fprop(L, 'chest', 385, fy + 100, 112, 72));
    for (const x of [430, 1170]) addCandles(L, fprop(L, 'table', x, 800, 230, 95, { items: 'goblets', cloth: cc[1] }), 1, r);
  }
  if (rich > 0.55 && !keep) L.decals.push({ type: 'rug', X0: 560, X1: 1040, z0: 0.95, z1: 0.86, colors: [cc[3], cc[0], cc[1]] });
  L.haze = { y: 80, amount: keep ? 0.4 : 0.3 };
  // slots
  slot(L, { x: 800, y: throne.y + 1, z: throne.z + 0.5, pose: 'sit', lift, tags: ['ruler', 'lord'], prio: 0, action: 'idle', facing: 1, throne: true });
  if (chair) slot(L, { x: chair.x, y: chair.y + 1, z: chair.z + 0.5, pose: 'sit', lift, tags: ['lady', 'lord'], prio: 1, facing: -1 });
  else slot(L, { x: 900, y: fy + 60, tags: ['lady', 'notable'], prio: 1, facing: -1 });
  slot(L, { x: bx[0] - 60, y: fy + 64, tags: ['guard'], prio: 0, action: 'guard', facing: 1 });
  slot(L, { x: bx[1] + 60, y: fy + 64, tags: ['guard'], prio: 0, action: 'guard', facing: -1 });
  slot(L, { x: 1390, y: fy + 26, tags: ['guard', '*'], prio: 3, action: 'guard', facing: -1 });
  slot(L, { x: 800, y: fy + 140, pose: 'kneel', tags: ['prisoner'], prio: 0, facing: 1, action: 'slump' });
  slot(L, { x: 1180, y: fy + 160, tags: ['bard'], prio: 0, action: 'play', facing: -1 });
  if (table && !keep) tableSeats(L, table, 6, ['notable', 'lord', 'lady', 'merchant', 'wanderer', '*'], 2);
  if (keep) tableSeats(L, table, 2, ['notable', 'lord', 'guard', '*'], 2, 'gesture');
  const stand = court
    ? [[650, 650], [950, 660], [640, 745], [960, 760], [420, 690], [1180, 700], [300, 820], [1300, 830]]
    : [[420, 840], [1180, 845], [300, 700], [1300, 715], [560, 655]];
  stand.forEach(([x, y], i) => slot(L, { x, y, tags: ['merchant', 'wanderer', 'commoner', 'notable', '*'], prio: 4 + i * 0.1, action: i % 3 === 0 ? 'gesture' : i % 3 === 1 ? 'wait' : 'idle', facing: x < 800 ? 1 : -1 }));
  L.fbFloor.push({ x: 180, y: 860 }, { x: 1420, y: 860 }, { x: 620, y: 880 }, { x: 980, y: 880 });
  L.fbWall.push(155, 1205);
}

function buildMarket(L, r) {
  const fy = L.floorY, cc = L.pal.cloth;
  L.skyline = true;
  anchor(L, 'exit', wprop(L, 'gate', 1430, fy + 4, 250, 255));
  const goods = ['fruit', 'cloth', 'pottery', 'spice', 'arms', 'fish', 'bread', 'rugs'];
  r.shuffle(goods);
  const stallDefs = [[438, 600, 300, 230], [800, 585, 320, 230], [1162, 600, 300, 230], [185, 805, 340, 245], [1415, 795, 340, 245]];
  const stalls = stallDefs.map(([x, y, w, h], i) => fprop(L, 'stall', x, y, w, h, { goods: goods[i], c1: cc[i % 4], c2: i % 2 ? cc[2] : '#e9dfc6', flip: x > 800 }));
  for (const s of [stalls[1], stalls[0], stalls[2], stalls[3], stalls[4]]) anchor(L, 'trade', s);
  anchor(L, 'listen', fprop(L, 'well', 800, 742, 175, 165, { fountain: L.culture === 'desert' || L.culture === 'empire' }));
  anchor(L, 'storage', fprop(L, 'crates', 1065, 695, 175, 110));
  anchor(L, 'notice', fprop(L, 'noticePost', 560, 690, 70, 215));
  anchor(L, 'gamble', fprop(L, 'diceMat', 1000, 850, 190, 26));
  addAnim(L, 'bunting', 0, 640, { wy: 110, x0: -PAD_X, x1: W + PAD_X, sag: 70, c: [cc[0], cc[1], cc[3], '#e9dfc6'] });
  addAnim(L, 'bunting', 0, 590, { wy: 70, x0: -PAD_X, x1: W + PAD_X, sag: 50, c: [cc[1], cc[2], cc[0]] });
  for (const s of stalls) {
    // Keep the seller between the rear rack and the counter. Both layers share
    // the same parallax, so the canopy cannot slide away from its supports.
    const back = addProp(L, 'stallBack', s.x, s.y, s.w, s.sc * 348, {
      z: s.z - 1, goods: s.goods, c1: s.c1, c2: s.c2, counterH: s.h,
    });
    s.hit = { x0: s.x - s.w * .5, x1: s.x + s.w * .5, y0: s.y - back.h, y1: s.y + 4 };
    addAnim(L, 'lantern', s.x + s.w * 0.36 * (s.flip ? -1 : 1), s.y + 0.4, { wy: s.y - back.h * 0.82, len: 30, f: s.f, small: true, z: s.z + 0.4 });
    addLight(L, s.x, s.y - s.h * 0.75, 260, 0.6, 'night', 1, 1);
  }
  for (const x of [700, 900]) {
    addAnim(L, 'torchPost', x, 760, { wy: 760 - 220 * depthScale(L, 760) });
    addLight(L, x, 760 - 220 * depthScale(L, 760), 300, 0.55, 'night', 1, 1);
  }
  stalls.forEach(s => slot(L, { x: s.x + (s.flip ? -1 : 1) * s.w * (s.x === 800 ? 0 : s.y <= 600 ? .21 : .16), y: s.y - 12, z: s.z - 0.5, tags: ['merchant', 'innkeeper', 'smith'], prio: 0, action: 'gesture', facing: s.x < 800 ? 1 : -1 }));
  [[573, 655], [663, 625], [954, 640], [1140, 820], [640, 835], [880, 860], [420, 846], [1059, 871], [544, 770], [1000, 739]]
    .forEach(([x, y], i) => slot(L, { x, y, tags: ['*', 'notable', 'wanderer', 'commoner', 'guard', 'bard', 'gambler', 'lord', 'lady'], prio: 4 + i * 0.05, action: ['idle', 'gesture', 'wait', 'idle', 'cross'][i % 5], facing: x < 800 ? 1 : -1 }));
  slot(L, { x: 1000, y: 838, pose: 'ground', tags: ['gambler'], prio: 0, action: 'dice', facing: -1 });
  slot(L, { x: 760, y: 742 - 2, tags: ['bard'], prio: 0, action: 'play', facing: -1, z: 744 });
  L.crowdZone = { x0: 80, x1: 1520, y0: fy + 8, y1: fy + 70, n: 12 };
  L.fbFloor.push({ x: 620, y: 880 }, { x: 1150, y: 880 }, { x: 980, y: 690 }, { x: 420, y: 880 });
}

function buildArena(L, r) {
  const fy = L.floorY, cc = L.pal.cloth;
  L.stands = true;
  anchor(L, 'arena', wprop(L, 'arenaGate', 800, fy, 190, 170));
  const loge = wprop(L, 'loge', 800, fy - 185, 320, 150, { c1: cc[0], c2: cc[1] });
  anchor(L, 'throne', loge);
  anchor(L, 'recruit', fprop(L, 'weaponRack', 245, 655, 210, 175));
  anchor(L, 'storage', fprop(L, 'weaponRack', 1355, 655, 210, 175, { flip: true }));
  anchor(L, 'exit', wprop(L, 'door', 1430, fy, 105, 150));
  anchor(L, 'gamble', fprop(L, 'roundTable', 1160, 845, 170, 92, { items: 'dice' }));
  anchor(L, 'notice', wprop(L, 'board', 170, fy - 30, 100, 100));
  for (const x of [520, 1080]) addAnim(L, 'flag', x, fy - 2, { wy: fy - 60, pole: 260, c1: cc[0], c2: cc[1], wall: true });
  fprop(L, 'dummy', 450, 760, 80, 200);
  L.decals.push({ type: 'stain', X0: 600, X1: 1000, z0: 0.85, z1: 0.7, n: 6 });
  // crowd heads in the stands
  const crowd = [];
  const cr = r.fork('crowd');
  for (let row = 0; row < 7; row++) {
    const y = 140 + row * 52;
    const n = 34 + row * 2;
    for (let i = 0; i < n; i++) {
      if (cr.chance(0.18 + (1 - L.wealth) * 0.15)) continue;
      // Keep neighbouring shoulders apart even when both lean in.
      const x = -PAD_X + 40 + (i + cr.float(-.085,.085)) * (W + 2 * PAD_X - 80) / n;
      if (Math.abs(x - 800) < 190 && y > 220) continue; // loge
      const dye = cr.int(0,3);
      crowd.push({x, y, dye, ph:cr.next()*TAU, s:.85 + row*.03});
    }
  }
  L.crowd = crowd;
  addLight(L, 800, fy - 120, 500, 0.5, 'night', 1, 0);
  for (const x of [380, 1220]) { addAnim(L, 'torch', x, fy - 100, { wy: fy - 100, wall: true }); addLight(L, x, fy - 120, 320, 0.7, 'night', 1, 1); }
  slot(L, { x: 800, y: fy, z: loge.z + 0.5, lift: 200, seat: 'stool', pose: 'sit', tags: ['ruler', 'lord'], prio: 0, facing: 1 });
  slot(L, { x: 880, y: fy, z: loge.z + 0.6, lift: 200, seat: 'stool', pose: 'sit', tags: ['lady', 'lord', 'notable'], prio: 1, facing: -1 });
  slot(L, { x: 650, y: 735, tags: ['guard', 'wanderer', '*'], prio: 2, action: 'guard', facing: 1 });
  slot(L, { x: 950, y: 740, tags: ['wanderer', 'guard', '*'], prio: 2, action: 'guard', facing: -1 });
  [[330, 600], [1270, 600], [520, 620], [1090, 625], [1160, 800], [400, 850], [760, 850]]
    .forEach(([x, y], i) => slot(L, { x, y, tags: ['*', 'notable', 'merchant', 'commoner', 'bard', 'gambler', 'smith'], prio: 4 + i * 0.1, action: ['cross', 'gesture', 'idle', 'wait'][i % 4], facing: x < 800 ? 1 : -1 }));
  slot(L, { x: 1160, y: 832, z: 830, pose: 'sit', seat: 'stool', tags: ['gambler'], prio: 0, action: 'dice', facing: -1 });
  L.fbFloor.push({ x: 600, y: 880 }, { x: 1000, y: 880 }, { x: 250, y: 860 }, { x: 1350, y: 860 });
  L.fbWall.push(560, 1040);
}

function buildSmithy(L, r) {
  const fy = L.floorY;
  addWindow(L, 1035, 205, 100, 125);
  addWindow(L, 1330, 225, 250, fy - 225, 'doorway');
  anchor(L, 'exit', wprop(L, 'doorwayFrame', 1330, fy, 290, fy - 200));
  const forge = anchor(L, 'forge', wprop(L, 'forge', 470, fy + 18, 330, fy + 18 + PAD_Y, { z: fy + 1 }));
  addAnim(L, 'coals', 470, fy + 2, { wy: fy - 68, w: 190, wall: true, z: fy + 2 });
  addLight(L, 470, fy - 70, 620, 1, 'always', 1, 1);
  addEmitter(L, 'ember', 470, fy - 80, 9, { w: 150, f: L.wallF, top: 150 });
  addEmitter(L, 'smoke', 470, fy - 120, 1.1, { w: 90, f: L.wallF });
  const anvil = anchor(L, 'forge', fprop(L, 'anvil', 800, 768, 150, 105));
  fprop(L, 'quench', 960, 725, 90, 95);
  fprop(L, 'grindstone', 1185, 845, 125, 120);
  L.wallDecor.push({ type: 'tools', x: 820, y: 250, w: 270, h: 150 });
  anchor(L, 'trade', fprop(L, 'weaponRack', 1110, 652, 215, 178));
  anchor(L, 'storage', fprop(L, 'chest', 225, 805, 125, 78));
  anchor(L, 'notice', wprop(L, 'board', 1035, 455, 90, 95));
  L.haze = { y: 100, amount: 0.75 };
  const sc = anvil.sc;
  slot(L, { x: anvil.x - 92 * sc, y: anvil.y, z: anvil.z - 0.5, tags: ['smith'], prio: 0, action: 'hammer', facing: 1, strike: { x: anvil.x - 10 * sc, y: anvil.y - anvil.h * 0.86 - HAMMER.stock * sc } });
  slot(L, { x: 222, y: fy + 28, tags: ['commoner', 'smith'], prio: 3, action: 'pump', facing: 1 });
  [[1000, 835], [1215, 745], [585, 850], [690, 650]].forEach(([x, y], i) =>
    slot(L, { x, y, tags: ['*', 'merchant', 'wanderer', 'guard', 'notable', 'lord'], prio: 4 + i * 0.1, action: ['cross', 'gesture', 'idle', 'wait'][i % 4], facing: x > 800 ? -1 : 1 }));
  L.fbFloor.push({ x: 1420, y: 860 }, { x: 600, y: 700 }, { x: 380, y: 880 });
}

// The same local anchor draws the chimney pot and places its smoke, including
// the lower turf gables, mirror-image houses and the smoke hole of a yurt.
function hutVent(p) {
  if (p.roof === 'yurt') return [0, -.92 * p.h];
  const rise = p.roof === 'flat' ? .7 : p.roof === 'turf' ? .8 : .98;
  return [p.w * (p.flip ? -.22 : .22), -p.h * rise];
}

function buildVillage(L, r) {
  const fy = L.floorY, st = L.style;
  L.skyline = true;
  const huts = [
    fprop(L, 'hut', 275, 595, 360, 300, { roof: st.roof, door: true }),
    fprop(L, 'hut', 1320, 588, 380, 310, { roof: st.roof, door: true, flip: true }),
    fprop(L, 'hut', 790, 548, 255, 215, { roof: st.roof, door: true }),
  ];
  anchor(L, 'rest', huts[1]);
  for (const hh of huts) {
    addLight(L, hh.x, hh.y - hh.h * 0.35, 180, 0.5, 'night', 1, 1);
    const [x, y] = hutVent(hh);
    addEmitter(L, 'smoke', hh.x + x, hh.y + y, st.roof === 'yurt' || st.roof === 'flat' ? .6 : .8, { w: hh.w * .04, f: hh.f, big: true });
  }
  anchor(L, 'listen', fprop(L, 'well', 820, 738, 165, 180, { fountain: false }));
  anchor(L, 'storage', fprop(L, 'haystack', 1085, 652, 175, 125));
  anchor(L, 'trade', fprop(L, 'cart', 520, 775, 235, 140));
  anchor(L, 'notice', fprop(L, 'noticePost', 640, 640, 62, 200));
  anchor(L, 'exit', fprop(L, 'roadSign', 1505, 735, 115, 195));
  const bench = anchor(L, 'recruit', fprop(L, 'bench', 430, 655, 150, 59));
  fprop(L, 'fence', 1080, 828, 330, 72);
  fprop(L, 'fence', 120, 690, 260, 68);
  fprop(L, 'tree', 60, 650, 270, 430);
  fprop(L, 'tree', 1590, 660, 290, 450);
  const hens = 3 + r.int(0, 3);
  for (let i = 0; i < hens; i++) addAnim(L, 'chicken', 620 + r.next() * 470, 790 + r.next() * 70, { ph: r.next() * TAU });
  slot(L, { x: bench.x, y: bench.y + 1, z: bench.z + 0.5, pose: 'sit', tags: ['notable', 'lord', 'lady', 'ruler'], prio: 0, action: 'gesture', facing: 1 });
  slot(L, { x: 470, y: 762, z: 774, tags: ['merchant'], prio: 0, action: 'gesture', facing: 1 });
  [[745, 775], [905, 780], [1185, 730], [985, 865], [345, 845], [1250, 860], [640, 700], [1010, 690]]
    .forEach(([x, y], i) => slot(L, { x, y, tags: ['*', 'commoner', 'wanderer', 'guard', 'bard', 'smith', 'gambler', 'innkeeper'], prio: 4 + i * 0.1, action: ['gesture', 'idle', 'wait', 'cross'][i % 4], facing: x < 820 ? 1 : -1 }));
  L.fbFloor.push({ x: 1250, y: 760 }, { x: 640, y: 880 }, { x: 260, y: 760 });
}

function buildDungeon(L, r) {
  const fy = L.floorY;
  addWindow(L, 800, 40, 130, 46, 'grate');
  const bars = fprop(L, 'cellBars', 590, fy + 28, 860, 300);
  for (const side of [-1, 1]) anchor(L, 'prison', addProp(L, 'cellDoor', bars.x + side * bars.w / 3, bars.y, bars.w / 3 - 40, 288 * bars.sc, { z: bars.z + 0.2 }));
  for (const x of [120, 1080, 1480]) { addAnim(L, 'torch', x, 300, { wy: 300, wall: true }); addLight(L, x, 280, 330, 0.85, 'always', 1, 1); addEmitter(L, 'smoke', x, 250, 0.5, { w: 8, f: L.wallF, small: true }); }
  anchor(L, 'exit', wprop(L, 'dungeonStairs', 1320, fy + 4, 270, 340));
  const table = anchor(L, 'notice', fprop(L, 'table', 1140, 795, 230, 95, { items: 'ledger' }));
  addCandles(L, table, 1, r);
  anchor(L, 'storage', fprop(L, 'chest', 1450, 825, 120, 75));
  L.wallDecor.push({ type: 'chains', x: 1210, y: 250, w: 90, h: 200 });
  L.decals.push({ type: 'straw', X0: 180, X1: 1000, z0: 1.0, z1: 0.93, n: 26 }, { type: 'puddle', X0: 640, X1: 860, z0: 0.82, z1: 0.75 }, { type: 'puddle', X0: 300, X1: 420, z0: 0.7, z1: 0.66 });
  for (const x of [420, 930, 1250]) addEmitter(L, 'drip', x, 70, 0.35, { f: L.wallF, floor: 640 + (x % 7) * 25 });
  L.haze = { y: 140, amount: 0.5 };
  for (const x of [bars.x - bars.w / 3, bars.x, bars.x + bars.w / 3]) slot(L, { x, y: fy + 14, z: bars.z - 0.5, pose: 'ground', tags: ['prisoner'], prio: 0, action: 'slump', facing: x < 600 ? 1 : -1 });
  slot(L, { x: 1035, y: 770, tags: ['guard'], prio: 0, action: 'guard', facing: -1 });
  tableSeats(L, table, 1, ['guard', 'notable', '*'], 2, 'gesture');
  [[700, 790], [500, 860], [1320, 860], [900, 870]].forEach(([x, y], i) =>
    slot(L, { x, y, tags: ['*', 'lord', 'notable', 'wanderer', 'commoner', 'merchant'], prio: 4 + i * 0.1, action: ['cross', 'wait', 'idle', 'gesture'][i % 4], facing: x < 800 ? 1 : -1 }));
  L.fbFloor.push({ x: 1300, y: 720 }, { x: 260, y: 860 }, { x: 760, y: 880 });
}

// The rooms above the inn: a boarded floor under the eaves, beds behind a half-wall, the quiet table where
// the money is, a curtained corner where the house's mistress keeps her ledger, and a wall thin enough to hear through.
function buildLoft(L, r) {
  const m = r.chance(0.5), X = x => (m ? W - x : x), fy = L.floorY, cc = L.pal.cloth;
  L.mirror = m;
  addWindow(L, X(800), 150, 150, 200);
  L.wallDecor.push({ type: L.culture === 'highland' ? 'tartan' : L.culture === 'steppe' ? 'kilim' : 'tapestry',
    x: X(350), y: 182, w: 176, h: 204 });
  L.wallDecor.push({ type: 'niche', x: X(1204), y: 220, w: 204, h: 83 });
  anchor(L, 'exit', wprop(L, 'stairs', X(1440), fy + 40, 230, 330, { flip: !m }));
  const bed = anchor(L, 'rest', fprop(L, 'bed', X(330), 700, 340, 120, { flip: m }));
  wprop(L, 'door', X(560), fy, 110, 200);
  const wall = anchor(L, 'listen', wprop(L, 'door', X(1080), fy, 110, 200));
  void wall;
  const high = anchor(L, 'gamble', fprop(L, 'roundTable', X(870), 800, 220, 105, { items: 'dice' }));
  fprop(L, 'screen', X(1250), 650, 220, 210);
  const nook = fprop(L, 'table', X(1225), 720, 170, 90, { items: 'ledger', cloth: cc[0] });
  fprop(L, 'chest', X(150), 835, 120, 72);
  L.decals.push({ type: 'rug', X0: X(760) - 150, X1: X(760) + 150, z0: 0.95, z1: 0.78, colors: [cc[0], cc[3], cc[2]] });
  for (const t of [high, nook]) addCandles(L, t, t === high ? 2 : 1, r);
  const stand = fprop(L, 'nightstand', bed.x + (m ? -1 : 1) * bed.w * 0.6, bed.y, 56, 86);
  const top = stand.y - stand.h;
  addAnim(L, 'candle', stand.x, stand.y, { wy: top, z: stand.z + 0.2, f: stand.f, sc: stand.sc });
  addLight(L, stand.x, top - 18 * stand.sc, 220, 0.4, 'night', 1, 1);
  addLight(L, X(800), 260, 520, 0.35, 'day', 0, 0);
  L.haze = { y: 110, amount: 0.35 };
  const facIn = x => (x < W / 2 ? 1 : -1);
  slot(L, { x: nook.x + (m ? 1 : -1) * 20, y: nook.y - 12, z: nook.z - 0.4, tags: ['lady'], prio: 0, action: 'gesture', facing: facIn(nook.x) });
  for (const s of tableSeats(L, high, 2, ['merchant', 'gambler', 'lord', 'notable', '*'], 1, 'dice')) s.prio = s.tags[0] === 'merchant' ? 0 : 2;
  slot(L, { x: X(560) + (m ? -1 : 1) * 90, y: fy + 40, tags: ['commoner', 'wanderer', '*'], prio: 5, action: 'lean', facing: facIn(X(560)) });
  slot(L, { x: X(1080) - (m ? -1 : 1) * 80, y: fy + 46, tags: ['*', 'guard', 'commoner'], prio: 6, action: 'wait', facing: facIn(X(1080)) });
  slot(L, { x: X(620), y: 860, tags: ['*', 'notable', 'wanderer'], prio: 6, action: 'idle', facing: m ? 1 : -1 });
  L.fbFloor.push({ x: X(1000), y: 870 }, { x: X(500), y: 640 }, { x: X(1300), y: 860 });
}

function buildCamp(L, r) {
  const fy = L.floorY, st = L.style, cc = L.pal.cloth;
  L.skyline = true;
  const t1 = fprop(L, 'tent', 330, 592, 380, 265, { tent: st.tent, lordly: true, c1: cc[0], c2: cc[2] });
  fprop(L, 'tent', 1265, 582, 330, 235, { tent: st.tent === 'pavilion' ? 'aframe' : st.tent, c1: cc[1], c2: cc[2], flip: true });
  fprop(L, 'tent', 800, 542, 240, 170, { tent: st.tent === 'pavilion' ? 'aframe' : st.tent, c1: cc[3], c2: cc[2] });
  anchor(L, 'rest', t1);
  anchor(L, 'throne', t1);
  const fire = anchor(L, 'listen', fprop(L, 'campfire', 800, 768, 170, 46));
  addAnim(L, 'fire', 800, 768.5, { wy: 768 - 22 * fire.sc, w: 115 * fire.sc, h: 150 * fire.sc, z: fire.z + 0.5, f: fire.f, sc: fire.sc });
  addLight(L, 800, 690, 680, 1, 'always', 1, 1);
  addEmitter(L, 'ember', 800, 700, 10, { w: 60 * fire.sc, f: fire.f, top: 250 });
  addEmitter(L, 'smoke', 800, 660, 1.4, { w: 40, f: fire.f, big: true });
  const logs = [fprop(L, 'logSeat', 625, 772, 170, 60), fprop(L, 'logSeat', 985, 774, 170, 60, { flip: true }), fprop(L, 'logSeat', 800, 684, 185, 60)];
  anchor(L, 'recruit', fprop(L, 'weaponRack', 1095, 642, 185, 155, { flip: true }));
  anchor(L, 'storage', fprop(L, 'crates', 190, 785, 175, 110));
  anchor(L, 'exit', fprop(L, 'horse', 1430, 712, 270, 205, { flip: true }));
  anchor(L, 'trade', fprop(L, 'cart', 1400, 860, 230, 140, { flip: true }));
  addAnim(L, 'flag', 577, 640, { wy: 640 - 300 * depthScale(L, 640), pole: 300 * depthScale(L, 640), c1: cc[0], c2: cc[1] });
  fprop(L, 'tree', 40, 610, 250, 420, { conifer: true });
  const lg = (lgp, dx, face) => slot(L, { x: lgp.x + dx * lgp.sc, y: lgp.y + 1, z: lgp.z + 0.5, pose: 'sit', tags: ['*', 'commoner', 'wanderer', 'bard', 'notable', 'gambler', 'guard', 'merchant', 'smith'], prio: 3, action: ['drink', 'gesture', 'idle'][(dx > 0 ? 1 : 0) + (face > 0 ? 1 : 0)], facing: face });
  lg(logs[0], -40, 1); lg(logs[0], 42, 1); lg(logs[1], -42, -1); lg(logs[1], 40, -1); lg(logs[2], -50, 1); lg(logs[2], 50, -1);
  slot(L, { x: t1.x + 88 * t1.sc, y: t1.y + 8, tags: ['lord', 'ruler', 'lady'], prio: 0, action: 'cross', facing: 1 });
  slot(L, { x: t1.x + 200 * t1.sc, y: t1.y + 30, tags: ['guard'], prio: 0, action: 'guard', facing: 1 });
  slot(L, { x: 1150, y: 618, tags: ['guard'], prio: 1, action: 'guard', facing: -1 });
  [[1240, 770], [400, 845], [1190, 868], [560, 690]].forEach(([x, y], i) =>
    slot(L, { x, y, tags: ['*', 'merchant', 'notable', 'wanderer', 'commoner', 'prisoner'], prio: 4 + i * 0.1, action: ['wait', 'idle', 'gesture', 'cross'][i % 4], facing: x < 800 ? 1 : -1 }));
  L.fbFloor.push({ x: 620, y: 880 }, { x: 1000, y: 880 }, { x: 900, y: 620 });
}

// The house of prayer: a dais with the altar (a fire on it among the steppe and northern peoples), candle
// stands, rows of benches, the library corner with its book press and reading desk, cots where the priests
// tend the wounded, and the alms box by the door. Each people's walls, columns and hangings as everywhere else.
function buildTemple(L, r) {
  if (L.outdoor) return buildSacredGround(L, r);
  const fy = L.floorY, cc = L.pal.cloth, st = L.style, cul = L.culture;
  if (st.win === 'crown') addWindow(L, W / 2, -30, 150, 150, 'crown');
  else { addWindow(L, 520, 80, 90, 230); addWindow(L, 1080, 80, 90, 230); }
  const deco = { kilim: 'kilim', tartan: 'tartan', carving: 'carving', shields: 'carving', mosaic: 'mosaic', tapestry: 'tapestry' }[st.decor] || 'tapestry';
  L.wallDecor.push({ type: deco, x: 800, y: 300, w: 230, h: 150 });
  L.wallDecor.push({ type: 'banner', x: 655, y: 40, w: 74, h: 260, emblem: (hashStr(cul) % 8), c1: cc[2], c2: cc[0] });
  L.wallDecor.push({ type: 'banner', x: 945, y: 40, w: 74, h: 260, emblem: (hashStr(cul) % 8), c1: cc[2], c2: cc[0] });
  for (const x of [235, 1365]) addProp(L, 'column', x, fy + 22, 78 * depthScale(L, fy + 22), fy + 22 + PAD_Y, { style: st.column });
  const dais = fprop(L, 'dais', 800, fy + 50, 440, 46);
  const lift = dais.h * 0.92;
  const fire = cul === 'steppe' || cul === 'north';
  if (cul === 'desert') fprop(L, 'well', 1100, fy + 92, 120, 150, { fountain: false }); // the old well the faith is named for
  const altar = anchor(L, 'throne', addProp(L, 'altar', 800, fy + 34, 210 * depthScale(L, fy + 34), 118 * depthScale(L, fy + 34), { z: dais.z + 1, lift, fire }));
  const top = altar.y - lift - altar.h;
  if (fire) {
    addAnim(L, 'fire', altar.x, altar.y + 0.5, { wy: top + 6, w: 70 * altar.sc, h: 95 * altar.sc, z: altar.z + 0.5, f: altar.f, sc: altar.sc });
    addLight(L, altar.x, top - 30, 520, 0.95, 'always', 1, 1);
    addEmitter(L, 'ember', altar.x, top - 20, 5, { w: 40 * altar.sc, f: altar.f, top: 90 });
  } else {
    for (const dx of [-0.32, 0, 0.32]) addAnim(L, 'candle', altar.x + dx * altar.w, altar.y, { wy: top + 4, z: altar.z + 0.3, f: altar.f, sc: altar.sc });
    addLight(L, altar.x, top - 20, 360, 0.7, 'always', 1, 1);
  }
  addEmitter(L, 'smoke', altar.x + altar.w * 0.42, top - 10, 0.45, { w: 6, f: altar.f, small: true }); // incense
  for (const x of [600, 1000]) {
    const cs = fprop(L, 'candleStand', x, fy + 86, 64, 170);
    const ct = cs.y - cs.h;
    for (const dx of [-0.32, 0, 0.32]) addAnim(L, 'candle', cs.x + dx * cs.w, cs.y, { wy: ct + cs.h * 0.06 + Math.abs(dx) * cs.h * 0.1, z: cs.z + 0.2, f: cs.f, sc: cs.sc });
    addLight(L, cs.x, ct - 10, 280, 0.55, 'always', 1, 1);
  }
  anchor(L, 'exit', wprop(L, 'door', 120, fy, 130, 225, { big: true }));
  wprop(L, 'bookcase', 335, fy, 210, 300);
  anchor(L, 'notice', fprop(L, 'lectern', 470, fy + 118, 72, 135));
  const cot = anchor(L, 'rest', fprop(L, 'bed', 1250, 700, 330, 110, { flip: true }));
  fprop(L, 'bed', 1340, 846, 330, 110, { flip: true });
  anchor(L, 'storage', fprop(L, 'almsBox', 250, 830, 70, 92));
  const pews = [fprop(L, 'bench', 700, 790, 200, 59), fprop(L, 'bench', 900, 790, 200, 59), fprop(L, 'bench', 690, 880, 220, 59), fprop(L, 'bench', 910, 880, 220, 59)];
  L.decals.push({ type: 'runner', X0: 760, X1: 840, z0: 0.99, z1: 0.6, colors: [cc[0], cc[2], cc[3]] });
  L.haze = { y: 70, amount: 0.45 };
  // the priest by the altar; the faithful on the benches; a sick man on the cot; a beggar by the alms box
  slot(L, { x: 905, y: fy + 40, z: dais.z + 2, lift, tags: ['priest'], prio: 0, action: 'gesture', facing: -1 });
  slot(L, { x: 690, y: fy + 40, z: dais.z + 2, lift, tags: ['priest', 'commoner'], prio: 3, action: 'idle', facing: 1 });
  pews.forEach((b, i) => slot(L, { x: b.x + (i % 2 ? 1 : -1) * (i < 2 ? -22 : 53) * b.sc, y: b.y + 1, z: b.z + 0.5, pose: 'sit', tags: ['*', 'notable', 'commoner', 'merchant', 'lady', 'lord'], prio: 3 + i * 0.1, action: 'idle', facing: -1 }));
  slot(L, { x: cot.x - 40, y: cot.y + 30, tags: ['wanderer', 'commoner', '*'], prio: 4, action: 'wait', facing: 1 });
  slot(L, { x: 330, y: 880, tags: ['commoner', 'wanderer', '*'], prio: 5, action: 'wait', facing: 1 });
  slot(L, { x: 560, y: fy + 150, tags: ['notable', 'merchant', '*'], prio: 4, action: 'cross', facing: 1 });
  L.fbFloor.push({ x: 1120, y: 880 }, { x: 480, y: 880 });
  L.fbWall.push(1450);
}

// Open-air houses of prayer. The highlanders gather inside a ring of old standing stones with a fire on the
// altar stone; the forest folk inside a wattle fence round a vast oak hung with rags, bread and honey at its feet.
function buildSacredGround(L, r) {
  const cul = L.culture, cc = L.pal.cloth, ring = cul === 'highland';
  L.skyline = true;
  let altar;
  if (ring) {
    const n = 11;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i / n) * TAU;
      if (Math.abs(Math.sin(a) - 1) < 0.12) continue; // a gap facing us: the way in
      if (Math.abs(a + Math.PI / 2) < 0.01) continue; // the great trilithon stands there
      const x = 800 + Math.cos(a) * 520, y = 690 + Math.sin(a) * 150;
      fprop(L, 'standingStone', x, y, 92 + r.next() * 30, 250 + r.next() * 70, { lean: (r.next() - 0.5) * 0.12, moss: r.next() });
    }
    fprop(L, 'standingStone', 800, 548, 300, 330, { lintel: true, moss: 0.6 });
    altar = fprop(L, 'altar', 800, 718, 230, 110, { fire: true });
    const top = altar.y - altar.h;
    addAnim(L, 'fire', altar.x, altar.y + 0.5, { wy: top + 6, w: 74 * altar.sc, h: 105 * altar.sc, z: altar.z + 0.5, f: altar.f, sc: altar.sc });
    addLight(L, altar.x, top - 30, 640, 1, 'always', 1, 1);
    addEmitter(L, 'ember', altar.x, top - 20, 6, { w: 44 * altar.sc, f: altar.f, top: 160 });
    addEmitter(L, 'smoke', altar.x, top - 60, 1, { w: 30, f: altar.f, big: true });
    fprop(L, 'tree', 60, 600, 230, 400, { conifer: true });
    fprop(L, 'tree', 1560, 610, 250, 430, { conifer: true });
  } else {
    const oak = fprop(L, 'sacredOak', 800, 600, 640, 560, { c: [cc[0], cc[1], cc[2], cc[3]] });
    addLight(L, 800, 560, 520, 0.45, 'night', 1, 1);
    altar = fprop(L, 'altar', 800, 735, 210, 100, { fire: false, z: oak.z + 30 });
    const top = altar.y - altar.h;
    for (const dx of [-0.32, 0, 0.32]) addAnim(L, 'candle', altar.x + dx * altar.w, altar.y, { wy: top + 4, z: altar.z + 0.3, f: altar.f, sc: altar.sc });
    addLight(L, altar.x, top - 20, 380, 0.8, 'always', 1, 1);
    const fire = fprop(L, 'campfire', 1080, 805, 140, 40);
    addAnim(L, 'fire', fire.x, fire.y + 0.5, { wy: fire.y - 18 * fire.sc, w: 90 * fire.sc, h: 120 * fire.sc, z: fire.z + 0.5, f: fire.f, sc: fire.sc });
    addLight(L, fire.x, fire.y - 70, 520, 0.9, 'always', 1, 1);
    addEmitter(L, 'ember', fire.x, fire.y - 40, 6, { w: 40 * fire.sc, f: fire.f, top: 200 });
    for (const [x, y, w] of [[250, 620, 330], [1350, 620, 330], [190, 855, 300], [1410, 855, 300]]) fprop(L, 'fence', x, y, w, 80);
    for (const [x, y, w, h] of [[40, 590, 260, 430], [1570, 600, 280, 450], [1440, 560, 200, 340]]) fprop(L, 'tree', x, y, w, h);
  }
  anchor(L, 'throne', altar);
  addEmitter(L, 'smoke', altar.x + altar.w * 0.4, altar.y - altar.h - 8, 0.4, { w: 6, f: altar.f, small: true }); // incense
  anchor(L, 'notice', fprop(L, 'runeStone', 470, 660, ring ? 130 : 80, ring ? 190 : 230, { wood: !ring }));
  anchor(L, 'rest', fprop(L, 'tent', 1250, 640, 300, 210, { tent: 'aframe', c1: cc[3], c2: cc[2], flip: true }));
  anchor(L, 'storage', fprop(L, 'almsBox', 260, 790, 72, 96));
  anchor(L, 'exit', fprop(L, 'roadSign', 1500, 770, 115, 195));
  for (const x of [640, 960]) { const y = 875; addAnim(L, 'torchPost', x, y, { wy: y - 210 * depthScale(L, y) }); addLight(L, x, y - 220 * depthScale(L, y), 300, 0.7, 'night', 1, 1); }
  slot(L, { x: altar.x + 115 * altar.sc, y: altar.y + 14, z: altar.z + 1, tags: ['priest'], prio: 0, action: 'gesture', facing: -1 });
  slot(L, { x: altar.x - 125 * altar.sc, y: altar.y + 14, z: altar.z + 1, tags: ['priest', 'commoner'], prio: 3, action: 'idle', facing: 1 });
  [[620, 800], [990, 800], [700, 880], [900, 885], [560, 720], [1060, 720]].forEach(([x, y], i) =>
    slot(L, { x, y, tags: ['*', 'notable', 'commoner', 'merchant', 'lady', 'lord', 'wanderer'], prio: 3 + i * 0.1, action: ['idle', 'wait', 'idle', 'gesture'][i % 4], facing: x < 800 ? 1 : -1 }));
  slot(L, { x: 1180, y: 720, tags: ['wanderer', 'commoner', '*'], prio: 4, action: 'wait', facing: -1 });
  slot(L, { x: 330, y: 840, tags: ['commoner', 'wanderer', '*'], prio: 5, action: 'wait', facing: 1 });
  L.fbFloor.push({ x: 640, y: 860 }, { x: 980, y: 860 }, { x: 420, y: 760 });
}

// The bathhouse, in three manners: a hamam (dome, marble navel stone, basins), a steam house (hot stones, tiered
// benches), a tub house (oak tubs, the copper on the fire). Steam rolls through all three.
function buildBath(L, r) {
  const fy = L.floorY, cc = L.pal.cloth, kind = { steppe: 'hamam', desert: 'hamam', empire: 'hamam', north: 'steam', forest: 'steam' }[L.culture] || 'tubs';
  L.bathKind = kind;
  L.wallDecor.push({ type: kind === 'hamam' ? 'tileRose' : 'niche', x: 800, y: 194, w: 214, h: kind === 'hamam' ? 214 : 102 });
  let soak;
  if (kind === 'hamam') {
    addWindow(L, W / 2, -30, 150, 150, 'crown');
    for (const x of [380, 1220]) addWindow(L, x, 70, 60, 60, 'round');
    for (const x of [235, 1365]) addProp(L, 'column', x, fy + 22, 78 * depthScale(L, fy + 22), fy + 22 + PAD_Y, { style: L.culture === 'steppe' ? 'slender' : L.style.column === 'pole' ? 'slender' : L.style.column });
    soak = anchor(L, 'rest', fprop(L, 'navelStone', 800, 760, 560, 74));
    for (const x of [420, 1180]) wprop(L, 'basin', x, fy, 120, 130);
    addEmitter(L, 'steam', 800, 700, 2.2, { w: 420, f: soak.f, big: true });
    for (const x of [420, 1180]) addEmitter(L, 'steam', x, fy - 60, 0.8, { w: 40, f: L.wallF });
  } else if (kind === 'steam') {
    addWindow(L, 1180, 180, 70, 60, 'shutter');
    soak = anchor(L, 'rest', fprop(L, 'stoneStove', 800, fy + 96, 250, 150));
    wprop(L, 'tiers', 800, fy, 1180, 170);
    addEmitter(L, 'steam', 800, fy - 40, 2.6, { w: 200, f: soak.f, big: true });
    addLight(L, 800, fy - 20, 420, 0.8, 'always', 1, 1);
    addEmitter(L, 'ember', 800, fy - 10, 1.4, { w: 80 * soak.sc, f: soak.f, top: 40 });
    fprop(L, 'barrels', 1330, 820, 150, 120, { flip: true });
  } else {
    addWindow(L, 520, 100, 100, 180); addWindow(L, 1080, 100, 100, 180);
    soak = anchor(L, 'rest', fprop(L, 'tubs', 800, 770, 560, 120));
    const cop = fprop(L, 'brazier', 1290, fy + 90, 110, 120);
    addAnim(L, 'fire', cop.x, cop.y + 0.5, { wy: cop.y - cop.h * 0.88, w: 70 * cop.sc, h: 70 * cop.sc, z: cop.z + 0.5, f: cop.f, sc: cop.sc });
    addLight(L, cop.x, cop.y - cop.h - 20, 360, 0.8, 'always', 1, 1);
    addEmitter(L, 'steam', 800, 700, 1.6, { w: 420, f: soak.f, big: true });
    addEmitter(L, 'steam', cop.x, cop.y - cop.h - 30, 0.8, { w: 30, f: cop.f });
  }
  // hanging lamps: a bath is busiest after dark, when the day's dust wants washing off
  for (const [lx, d] of [[560, 690], [1040, 680]]) {
    const len = 110 + r.int(0, 30);
    addAnim(L, 'lantern', lx, d, { wy: 40, len });
    addLight(L, lx, 40 + len * depthScale(L, d) / 0.66 + 30, 300, 0.45, 'lamp', 1, 1);
  }
  anchor(L, 'exit', wprop(L, 'door', 120, fy, 120, 215));
  const bench = anchor(L, 'listen', fprop(L, 'bench', 430, 880, 300, 59));
  const chair = anchor(L, 'trade', fprop(L, 'stool', 1240, 848, 60, 74));
  fprop(L, 'towels', 1390, fy + 60, 110, 150);
  L.decals.push({ type: 'wet', X0: 420, X1: 1180, z0: 0.98, z1: 0.7, n: 18 });
  L.haze = { y: 60, amount: kind === 'steam' ? 0.75 : 0.6, steam: true };
  // the attendant by the water, the barber by his stool, the bathers on the bench and round the stone
  slot(L, { x: soak.x + soak.w * 0.55, y: soak.y + 10, tags: ['attendant', 'commoner'], prio: 0, action: 'towel', facing: -1 });
  slot(L, { x: chair.x + 50 * chair.sc, y: chair.y + 6, tags: ['barber', 'commoner'], prio: 0, action: 'gesture', facing: -1 });
  for (const dx of [-60, 60]) slot(L, { x: bench.x + dx * bench.sc, y: bench.y + 1, z: bench.z + 0.5, pose: 'sit', tags: ['notable', 'merchant', '*'], prio: 1, action: 'gesture', facing: dx < 0 ? 1 : -1 });
  [[soak.x - soak.w * 0.3, soak.y - 30], [soak.x + soak.w * 0.1, soak.y - 34], [soak.x - soak.w * 0.05, soak.y + 40]].forEach(([x, y], i) =>
    slot(L, { x, y, pose: 'sit', seat: i === 2 ? 'stool' : null, tags: ['*', 'commoner', 'notable', 'merchant', 'lord'], prio: 3 + i * 0.1, action: 'idle', facing: i % 2 ? -1 : 1 }));
  L.fbFloor.push({ x: 640, y: 880 }, { x: 980, y: 880 });
  L.fbWall.push(1450);
}

const BUILDERS = {
  tavern: buildTavern, hall: (L, r) => buildHall(L, r, 'hall'), court: (L, r) => buildHall(L, r, 'court'),
  keep: (L, r) => buildHall(L, r, 'keep'), market: buildMarket, arena: buildArena, smithy: buildSmithy,
  village: buildVillage, dungeon: buildDungeon, camp: buildCamp, loft: buildLoft, temple: buildTemple, bath: buildBath,
};

// --- hotspots, people, extras -----------------------------------------------------------------
const FALLBACK = {
  trade: { floor: 'tradeTable', w: 200, h: 95 }, recruit: { floor: 'weaponRack', w: 190, h: 165 },
  rest: { floor: 'bench', w: 170, h: 50 }, gamble: { floor: 'roundTable', w: 170, h: 95, items: 'dice' },
  listen: { floor: 'stool', w: 46, h: 62, lute: true }, exit: { wall: 'door', floor: 'roadSign', w: 110, h: 190 },
  forge: { floor: 'anvil', w: 150, h: 105 }, notice: { wall: 'board', floor: 'noticePost', w: 66, h: 205 },
  arena: { floor: 'roadSign', w: 110, h: 190, variant: 'arena' }, prison: { wall: 'cellDoor', floor: 'cage', w: 150, h: 160 },
  throne: { floor: 'throne', w: 130, h: 210 }, storage: { floor: 'chest', w: 120, h: 75 },
};

function makeFallback(L, kind, r) {
  const fb = FALLBACK[kind] || FALLBACK.storage;
  if (fb.wall && L.fbWall.length && !L.outdoor) {
    const x = L.fbWall.shift();
    const big = fb.wall === 'door' || fb.wall === 'cellDoor';
    return wprop(L, fb.wall, x, big ? L.floorY : 470, big ? 120 : 100, big ? 205 : 110);
  }
  let spot = L.fbFloor.shift();
  if (!spot) spot = freeSpot(L, r, true);
  let type = fb.floor;
  if (kind === 'notice' && !L.outdoor) type = 'lectern';
  if (kind === 'exit' && !L.outdoor) type = 'door';
  if (type === 'door') return addProp(L, 'door', spot.x, spot.y, 110 * depthScale(L, spot.y), 200 * depthScale(L, spot.y), { freestanding: true });
  const w = type === 'lectern' ? 72 : fb.w, h = type === 'lectern' ? 135 : fb.h;
  return fprop(L, type, spot.x, spot.y, w, h, { items: fb.items, lute: fb.lute, variant: fb.variant });
}

function freeSpot(L, r, forProp = false) {
  let best = null, bestScore = -1e9;
  for (let i = 0; i < 36; i++) {
    const x = 140 + r.next() * (W - 280), y = L.floorY + 70 + r.next() * (H - L.floorY - 100);
    let score = 0, mind = 1e9;
    for (const p of L.people) mind = Math.min(mind, Math.hypot((p.x - x) * 0.8, (p.y - y) * 1.6));
    for (const s of L.slots) if (s.used) mind = Math.min(mind, Math.hypot((s.x - x) * 0.8, (s.y - y) * 1.6));
    for (const p of L.props) {
      if (p.wall || p.type === 'column') continue;
      const dx = Math.abs(p.x - x) - p.w / 2, dy = Math.abs(p.y - y) - 26;
      if (dx < 30 && dy < 30) score -= 400 + (30 - Math.max(dx, dy)) * 4;
    }
    score += Math.min(mind, 260) - Math.abs(x - W / 2) * 0.05 * (forProp ? -1 : 1);
    if (score > bestScore) { bestScore = score; best = { x, y }; }
  }
  return best;
}

function propBox(p) {
  const lift = p.lift || 0;
  if (p.hit) return p.hit;
  return { x0: p.x - p.w / 2, y0: p.y - lift - p.h, x1: p.x + p.w / 2, y1: p.y - lift + (p.type === 'table' && p.bench ? p.h * 0.2 : 4) };
}

function placeHotspots(L, hotspots, r) {
  const used = new Set();
  for (const h of hotspots) {
    let prop = (L.anchors[h.kind] || []).find(p => !used.has(p) && !p.hs);
    if (!prop) prop = makeFallback(L, h.kind, r);
    used.add(prop);
    prop.hs = h.id;
    const b = propBox(prop);
    if (prop.type === 'column' || b.y0 < -PAD_Y) b.y0 = Math.max(b.y0, L.floorY - 360);
    L.hotspots.push({ id: h.id, kind: h.kind, label: h.label, propId: prop.id, ...b, f: prop.f, z: prop.z, cx: (b.x0 + b.x1) / 2 });
  }
}

const ROLE_ORDER = ['ruler', 'priest', 'lord', 'lady', 'innkeeper', 'smith', 'bard', 'merchant', 'guard', 'prisoner', 'gambler', 'notable', 'wanderer', 'commoner'];
const POSE_H = { stand: 262, sit: 196, ground: 128, kneel: 205 };

function personPlacement(L, p, s, r, extra = false) {
  const hh = hashStr(p.id);
  let action = s.action, pose = s.pose;
  if (p.role === 'bard' && (s.tags[0] === 'bard' || action === 'idle' || action === 'gesture')) action = 'play';
  if (p.role === 'guard' && pose === 'stand' && action !== 'guard') action = r.chance(0.6) ? 'guard' : action;
  if (p.role === 'prisoner') action = 'slump';
  if (p.role === 'smith' && s.action === 'hammer') action = 'hammer';
  if (p.role === 'wanderer' && pose === 'stand' && action === 'idle') action = 'staff';
  const mood = typeof p.mood === 'number' ? p.mood : lowerTr(p.mood);
  if ((mood === 'angry' || mood === 'öfkeli' || (typeof mood === 'number' && mood < -0.5)) && pose === 'stand' && ['idle', 'wait', 'gesture'].includes(action)) action = 'cross';
  if (pose === 'kneel' && p.role !== 'prisoner') pose = 'stand';
  if (pose === 'ground' && p.role !== 'prisoner' && p.role !== 'gambler' && !extra) pose = 'sit';
  const y = s.y;
  return {
    id: p.id, person: p, kind: extra ? 'extra' : 'person', x: s.x, y, z: s.z, lift: s.lift || 0,
    f: s.lift && y <= L.floorY ? L.wallF : depthFactor(L, y), sc: depthScale(L, y),
    pose, action, facing: s.facing || 1, seat: pose === 'sit' ? (s.seat || null) : null, slot: s.key,
    phase: hash01(hh, 3), speed: 0.85 + hash01(hh, 5) * 0.3, strike: s.strike || null, worktop: s.worktop, dim: extra,
    expression: roomExpression(p, action, mood, L.spirit),
    sad: mood === 'sad' || mood === 'kederli' || (typeof mood === 'number' && mood < -0.2 && mood >= -0.5),
    merry: mood === 'happy' || mood === 'drunk' || mood === 'keyifli' || mood === 'sarhoş' || (typeof mood === 'number' && mood > 0.5),
    h: POSE_H[pose] || 262,
  };
}

function populate(L, people, r) {
  L.people = []; L.extras = [];
  for (const s of L.slots) s.used = false;
  const sorted = people.slice().sort((a, b) => (ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role)) || (a._i - b._i));
  for (const p of sorted) {
    let c = L.slots.filter(s => !s.used && s.tags.includes(p.role));
    if (L.kind === 'bath' && (p.id === 'x:attendant' || p.id === 'x:barber')) {
      const post = c.find(s => s.tags[0] === p.id.slice(2));
      if (post) c = [post];
    }
    if (!c.length) c = L.slots.filter(s => !s.used && s.tags.includes('*') && s.pose !== 'ground' && s.pose !== 'kneel');
    let s;
    if (c.length) {
      const minP = Math.min(...c.map(q => q.prio));
      const best = c.filter(q => q.prio <= minP + 0.5);
      s = best[Math.floor(r.next() * best.length)];
    } else {
      const sp = freeSpot(L, r);
      s = slot(L, { x: sp.x, y: sp.y, tags: [], prio: 9, action: r.pick(['idle', 'wait', 'gesture']), facing: sp.x < W / 2 ? 1 : -1, generated: true });
    }
    s.used = true;
    L.people.push(personPlacement(L, p, s, r));
  }
  // ambient extras: anonymous silhouettes that make the place feel alive
  const want = { tavern: 2 + Math.round(L.wealth * 3), hall: 2, court: 4, keep: 1, market: 3, arena: 2, smithy: 0, village: 2, dungeon: 1, camp: 2, temple: 3, bath: 2 }[L.kind] || 0;
  const free = L.slots.filter(s => !s.used && s.tags.includes('*') && !s.generated && s.pose !== 'kneel');
  r.shuffle(free);
  const cul = CULTURES[L.culture];
  // A visiting lord must never take the bellows. Keep the apprentice in
  // the background when there is no named worker on the second lever.
  const pump = L.slots.find(s => !s.used && s.action === 'pump');
  if (pump) {
    pump.used = true;
    const apprentice = normPerson({id:'~bellows',identity:L.seed+'/bellows',role:'smith'},L.culture,999);
    L.extras.push(personPlacement(L,apprentice,pump,r,true));
  }
  let n = 0;
  for (const s of free) {
    if (n >= want) break;
    if (s.pose === 'ground' && L.kind !== 'dungeon') continue;
    const id = '~x' + n;
    const ep = { id, name: '', title: '', role: L.kind === 'keep' || L.kind === 'dungeon' ? 'guard' : 'commoner', colors: [cul.colors[r.int(0, 3)], cul.colors[r.int(0, 3)]], _i: 1000 + n };
    s.used = true;
    ep.identity = L.seed + '/' + id;
    L.extras.push(personPlacement(L, ep, s, r, true));
    n++;
  }
  if (L.crowdZone) {
    const z = L.crowdZone;
    // Staff empty stalls first. A generic passer-by behind a high awning would
    // otherwise be reduced to a stray cap or two feet on the cobbles.
    const vacant = L.slots.filter(s => !s.used && s.tags[0] === 'merchant');
    const racks = L.props.filter(p => p.type === 'stallBack');
    for (let i = 0; i < z.n; i++) {
      const x = z.x0 + (i + r.float(0.1, 0.9)) * (z.x1 - z.x0) / z.n, y = z.y0 + r.next() * (z.y1 - z.y0);
      const ep = { id: '~c' + i, name: '', title: '', role: 'commoner', colors: [cul.colors[r.int(0, 3)], cul.colors[r.int(0, 3)]], _i: 2000 + i };
      const post = vacant.pop();
      if (post) post.used = true;
      else if (racks.some(p => x > p.x - p.w * .6 && x < p.x + p.w * .6 && y < p.y)
        || L.people.concat(L.extras).some(q => Math.abs(q.x - x) < 60 && Math.abs(q.y - y) < 170)) continue;
      L.extras.push(personPlacement(L, ep, post || { x, y, z: y, pose: 'stand', action: r.pick(['idle', 'wait', 'gesture']), facing: r.chance(0.5) ? 1 : -1, tags: [], key: 'crowd' + i }, r, true));
    }
  }
  buildDrawList(L);
}

function buildDrawList(L) {
  const list = [];
  for (const p of L.props) list.push({ k: 'prop', z: p.z, o: p });
  for (const a of L.anims) list.push({ k: 'anim', z: a.z, o: a });
  for (const p of L.people) list.push({ k: 'person', z: p.z + 0.001, o: p });
  for (const p of L.extras) list.push({ k: 'person', z: p.z + 0.0005, o: p });
  list.sort((a, b) => (a.z - b.z) || ((a.o?.y || 0) - (b.o?.y || 0)) || ((a.o?.x || 0) - (b.o?.x || 0)));
  L.drawList = list;
}

// Build the whole scene description. Pure & deterministic.
export function layoutScene(opts) {
  const o = normalizeOpts(opts);
  const outdoor = isOutdoor(o.kind, o.culture);
  const floorY = outdoor ? 520 : 560;
  const L = {
    kind: o.kind, culture: o.culture, wealth: o.wealth, spirit: o.spirit, seed: o.seed, season: o.season, weather: o.weather,
    timeOfDay: o.timeOfDay, daylight:o.daylight, settlementName: o.settlementName, outdoor, W, H, floorY,
    vpX: W / 2, vpY: floorY - (outdoor ? 320 : 340),
    wallF: outdoor && o.kind !== 'arena' ? 0.4 : 0.7,
    style: styleFor(o.culture, o.kind, o.wealth, o.season), pal: paletteFor(o.culture, o.kind, o.wealth),
    mirror: false, windows: [], props: [], anims: [], lights: [], emitters: [], slots: [], anchors: {},
    fbWall: [], fbFloor: [], people: [], extras: [], hotspots: [], decals: [], wallDecor: [], haze: null,
    skyline: false, stands: false, crowd: null, crowdZone: null, rich: o.wealth, drawList: [],
  };
  const rng = new RNG(hash(o.seed, hashStr(o.kind), hashStr(o.culture)));
  BUILDERS[o.kind](L, rng.fork('kind'));
  placeHotspots(L, o.hotspots, rng.fork('hs'));
  L._peopleSeed = hash(o.seed, 991);
  populate(L, o.people, new RNG(L._peopleSeed));
  return L;
}

// Re-place people on an existing layout (keeps architecture & hotspots). Pure.
export function relayoutPeople(L, people, spirit) {
  const o = normalizeOpts({ culture: L.culture, people });
  if (Number.isFinite(spirit)) L.spirit = clamp(spirit,-1,1);
  L.slots = L.slots.filter(s => !s.generated);
  populate(L, o.people, new RNG(L._peopleSeed));
  return L;
}

// ---------------------------------------------------------------------------------------------
// camera & picking (pure)
export function makeView(cw, ch) {
  const s0 = Math.max(cw / W, ch / H) * 1.04;
  const cropX = Math.max(0, W / 2 - cw / (2 * s0)), cropY = Math.max(0, H / 2 - ch / (2 * s0));
  // scroll: uniform camera truck for screens narrower/taller than the scene; pan: parallax sway
  return { cw, ch, s0, s: s0, panX: 0, panY: 0, bx: 0, scroll: 0, scrollY: 0, maxScroll: cropX, maxScrollY: cropY, maxPanX: 40, maxPanY: 14 };
}
export const viewOX = (v, f) => v.cw / 2 - (W / 2 + (v.scroll || 0) + (v.panX + v.bx) * f) * v.s;
export const viewOY = (v, f) => v.ch / 2 - (H / 2 + (v.scrollY || 0) + v.panY * f) * v.s;
export function toScreen(v, f, wx, wy) { return { x: viewOX(v, f) + wx * v.s, y: viewOY(v, f) + wy * v.s }; }

export function personBox(P) {
  const w = (P.pose === 'ground' ? 46 : 36) * P.sc;
  return { x0: P.x - w, x1: P.x + w, y0: P.y - P.lift - (P.h + 18) * P.sc, y1: P.y - P.lift + 6 };
}

export function hitTest(L, v, sx, sy) {
  const ppl = L.people.slice().sort((a, b) => b.z - a.z);
  for (const P of ppl) {
    const b = personBox(P), ox = viewOX(v, P.f), oy = viewOY(v, P.f);
    if (sx >= ox + b.x0 * v.s && sx <= ox + b.x1 * v.s && sy >= oy + b.y0 * v.s && sy <= oy + b.y1 * v.s) return { type: 'person', id: P.id };
  }
  const hs = L.hotspots.slice().sort((a, b) => b.z - a.z);
  for (const h of hs) {
    const ox = viewOX(v, h.f), oy = viewOY(v, h.f);
    if (sx >= ox + h.x0 * v.s && sx <= ox + h.x1 * v.s && sy >= oy + h.y0 * v.s && sy <= oy + h.y1 * v.s) return { type: 'hotspot', id: h.id };
  }
  return null;
}

// =============================================================================================
// painters (Canvas 2D). All take a context already transformed to world units.
// =============================================================================================
function ell(c, x, y, rx, ry, rot = 0) { c.beginPath(); c.ellipse(x, y, Math.max(0.1, Math.abs(rx)), Math.max(0.1, Math.abs(ry)), rot, 0, TAU); }
function poly(c, pts) { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.closePath(); }
function lg(c, x0, y0, x1, y1, stops) { const g = c.createLinearGradient(x0, y0, x1, y1); for (const s of stops) g.addColorStop(s[0], s[1]); return g; }
function rg(c, x, y, r0, r1, stops) { const g = c.createRadialGradient(x, y, Math.max(0, r0), x, y, Math.max(0.1, r1)); for (const s of stops) g.addColorStop(s[0], s[1]); return g; }
function rrect(c, x, y, w, h, r) {
  r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r); c.lineTo(x + w, y + h - r);
  c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
}
function fillR(c, x, y, w, h, col) { c.fillStyle = Array.isArray(col) ? css(col) : col; c.fillRect(x, y, w, h); }
function line(c, x0, y0, x1, y1, col, lw) { c.strokeStyle = typeof col === 'string' ? col : css(col); c.lineWidth = lw; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
function shadow(c, x, y, rx, ry, a = 0.35) {
  c.save(); c.translate(x, y); c.scale(1, Math.max(0.05, ry / Math.max(rx, 0.1)));
  c.fillStyle = rg(c, 0, 0, 0, rx, [[0, `rgba(8,6,4,${a})`], [0.6, `rgba(8,6,4,${a * 0.5})`], [1, 'rgba(8,6,4,0)']]);
  c.beginPath(); c.arc(0, 0, rx, 0, TAU); c.fill(); c.restore();
}
// plank with grain
function plank(c, x, y, w, h, col, r, vertical = false) {
  fillR(c, x, y, w, h, col);
  c.strokeStyle = css(mulc(col, 0.72), 0.55); c.lineWidth = Math.max(0.5, Math.min(w, h) * 0.04);
  const n = 2 + Math.floor(r.next() * 3);
  for (let i = 0; i < n; i++) {
    c.beginPath();
    if (vertical) { const gx = x + w * (0.15 + 0.7 * r.next()); c.moveTo(gx, y); c.bezierCurveTo(gx + w * 0.12, y + h * 0.3, gx - w * 0.12, y + h * 0.7, gx + w * 0.05, y + h); }
    else { const gy = y + h * (0.15 + 0.7 * r.next()); c.moveTo(x, gy); c.bezierCurveTo(x + w * 0.3, gy + h * 0.15, x + w * 0.7, gy - h * 0.15, x + w, gy + h * 0.05); }
    c.stroke();
  }
  c.fillStyle = css(mixc(col, '#f0d8a8', 0.18), 0.5);
  if (vertical) c.fillRect(x, y, Math.max(0.6, w * 0.08), h); else c.fillRect(x, y, w, Math.max(0.6, h * 0.08));
}
function cylinderGrad(c, x0, x1, col, hi = 0.25, lo = 0.5) {
  return lg(c, x0, 0, x1, 0, [[0, css(mulc(col, lo))], [0.35, css(mixc(col, '#fff4dc', hi))], [0.6, css(col)], [1, css(mulc(col, lo * 0.8))]]);
}
// A thrown vessel shares its contact plane with the shelf. All decoration
// uses local coordinates, so scaling or mirroring the stall preserves the lip.
function vessel(c,x,y,w,h,col,glazed) {
  c.save(); c.translate(x,y); c.scale(w/20,h/40);
  ell(c,0,-.4,11,1.65); c.fillStyle='#150d10a0'; c.fill();
  c.beginPath();c.moveTo(-6,0);c.bezierCurveTo(-10,-4,-11,-17,-8,-23);
  c.bezierCurveTo(-6,-28,-3,-26,-3,-35);c.lineTo(3,-35);
  c.bezierCurveTo(3,-26,6,-28,8,-23);c.bezierCurveTo(11,-17,10,-4,6,0);c.closePath();
  c.fillStyle=cylinderGrad(c,-10,10,col,.32,.48);c.fill();
  c.save();c.clip();
  fillR(c,-10,-18,20,17,'#1e090f39');
  if(glazed) braid(c,-10,-17,20,5,'#ffda98ac');
  for(const z of [-22,-8,-4])line(c,-9,z,9,z,'#ffdc9370',.82);
  line(c,-6,-21,-6.4,-10,'#fff7ce7a',1.45);
  line(c,-4.5,-23,-3,-25,'#ffffdad4',1.9);
  c.restore();
  fillR(c,-2.5,-40,5,6,'#9c6742');
  fillR(c,-4,-36,8,3,css(mulc(col,.68)));
  line(c,-4,-36,3,-36,'#fcddacb0',1.3);
  c.restore();
}
// geometric heraldic emblem, original shapes
function emblem(c, cx, cy, r, k, c1) {
  c.fillStyle = css(c1); c.strokeStyle = css(c1); c.lineWidth = r * 0.16;
  switch (k % 8) {
    case 0: ell(c, cx, cy, r * 0.42, r * 0.42); c.fill(); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; line(c, cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55, cx + Math.cos(a) * r * 0.85, cy + Math.sin(a) * r * 0.85, c1, r * 0.1); } break;
    case 1: poly(c, [cx - r * 0.8, cy + r * 0.35, cx, cy - r * 0.45, cx + r * 0.8, cy + r * 0.35, cx + r * 0.8, cy + r * 0.7, cx, cy - r * 0.1, cx - r * 0.8, cy + r * 0.7]); c.fill(); break;
    case 2: c.fillRect(cx - r * 0.14, cy - r * 0.8, r * 0.28, r * 1.6); c.fillRect(cx - r * 0.7, cy - r * 0.14, r * 1.4, r * 0.28); break;
    case 3: c.beginPath(); c.moveTo(cx - r * 0.85, cy - r * 0.2); c.quadraticCurveTo(cx - r * 0.4, cy - r * 0.6, cx, cy); c.quadraticCurveTo(cx + r * 0.4, cy - r * 0.6, cx + r * 0.85, cy - r * 0.2); c.quadraticCurveTo(cx + r * 0.4, cy - r * 0.1, cx, cy + r * 0.5); c.quadraticCurveTo(cx - r * 0.4, cy - r * 0.1, cx - r * 0.85, cy - r * 0.2); c.fill(); break;
    case 4: c.fillRect(cx - r * 0.08, cy - r * 0.2, r * 0.16, r * 0.9); for (let i = 0; i < 3; i++) { poly(c, [cx - r * (0.7 - i * 0.15), cy + r * (0.15 - i * 0.32), cx, cy - r * (0.35 + i * 0.32), cx + r * (0.7 - i * 0.15), cy + r * (0.15 - i * 0.32)]); c.fill(); } break;
    case 5: for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, a2 = a + TAU / 16; poly(c, [cx, cy, cx + Math.cos(a) * r * 0.85, cy + Math.sin(a) * r * 0.85, cx + Math.cos(a2) * r * 0.35, cy + Math.sin(a2) * r * 0.35]); c.fill(); } break;
    case 6: line(c, cx - r * 0.7, cy + r * 0.7, cx + r * 0.6, cy - r * 0.6, c1, r * 0.12); line(c, cx + r * 0.7, cy + r * 0.7, cx - r * 0.6, cy - r * 0.6, c1, r * 0.12); poly(c, [cx + r * 0.6, cy - r * 0.6, cx + r * 0.85, cy - r * 0.85, cx + r * 0.45, cy - r * 0.78]); c.fill(); poly(c, [cx - r * 0.6, cy - r * 0.6, cx - r * 0.85, cy - r * 0.85, cx - r * 0.45, cy - r * 0.78]); c.fill(); break;
    default: c.fillRect(cx - r * 0.45, cy - r * 0.3, r * 0.9, r * 1.0); for (let i = 0; i < 3; i++) c.fillRect(cx - r * 0.45 + i * r * 0.36, cy - r * 0.6, r * 0.2, r * 0.32); 
  }
}
// kilim/carpet motif cell
function kilimCell(c, x, y, w, h, i, j, cols) {
  const ci = ((i + j) % 3 + 3) % 3;
  fillR(c, x, y, w + 0.4, h + 0.4, cols[ci]);
  if ((i + j) % 2 === 0) { c.fillStyle = css(cols[(ci + 1) % 3]); poly(c, [x + w / 2, y + h * 0.1, x + w * 0.9, y + h / 2, x + w / 2, y + h * 0.9, x + w * 0.1, y + h / 2]); c.fill(); c.fillStyle = css(cols[(ci + 2) % 3]); poly(c, [x + w / 2, y + h * 0.35, x + w * 0.65, y + h / 2, x + w / 2, y + h * 0.65, x + w * 0.35, y + h / 2]); c.fill(); }
  else { c.fillStyle = css(mulc(cols[ci], 0.7)); c.fillRect(x + w * 0.45, y + h * 0.1, w * 0.1, h * 0.8); c.fillRect(x + w * 0.1, y + h * 0.45, w * 0.8, h * 0.1); }
}
function woven(c, x, y, w, h, cols, r, motif = 'kilim') {
  fillR(c, x, y, w, h, cols[0]);
  const b = Math.min(w, h) * 0.09;
  fillR(c, x + b * 0.4, y + b * 0.4, w - b * 0.8, h - b * 0.8, cols[1]);
  fillR(c, x + b, y + b, w - 2 * b, h - 2 * b, cols[2]);
  const nx = Math.max(2, Math.round((w - 2 * b) / (h * 0.22))), ny = Math.max(2, Math.round((h - 2 * b) / (h * 0.22)));
  const cw = (w - 2.4 * b) / nx, chh = (h - 2.4 * b) / ny;
  if (motif === 'tartan') {
    const tc = [cols[0], cols[1], cols[2], cols[3] || cols[0]];
    fillR(c, x, y, w, h, tc[0]);
    for (let i = 0; i < w; i += h * 0.16) { fillR(c, x + i, y, h * 0.05, h, css(tc[1], 0.6)); fillR(c, x + i + h * 0.08, y, h * 0.015, h, css(tc[2], 0.8)); }
    for (let j = 0; j < h; j += h * 0.16) { fillR(c, x, y + j, w, h * 0.05, css(tc[1], 0.55)); fillR(c, x, y + j + h * 0.08, w, h * 0.015, css(tc[3], 0.8)); }
    return;
  }
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) kilimCell(c, x + 1.2 * b + i * cw, y + 1.2 * b + j * chh, cw, chh, i, j, [cols[2], cols[3] || cols[0], cols[0]]);
  // fringe
  const frc = css(mixc(cols[0], '#e9dfc6', 0.5)), frw = Math.max(0.6, w * 0.006);
  for (let i = 0; i <= 24; i++) { const fx = x + i * w / 24; line(c, fx, y + h, fx + (r.next() - 0.5) * 2, y + h + h * 0.05, frc, frw); }
}

// Warm reflected light under the crust, cool shadow at the contact edge.
function loaf(c,x,y,r) {
  ell(c,x,y-r*.25,r*.86,r*.33,-.04);
  c.fillStyle=ramp(c,x,y-r*.6,x,y,'#ffe2a1','#bd7038','#62341f');c.fill();
  for(const j of [-1,0,1]){
    const u=x+j*r*.34;
    line(c,u-r*.1,y-r*.27,u+r*.05,y-r*.48,'#8b4928',r*.1);
    line(c,u-r*.075,y-r*.21,u+r*.09,y-r*.46,'#f5c378',r*.062);
  }
}
function orchardFruit(c,x,y,r,col) {
  ell(c,x,y,r,r*.94);
  c.fillStyle=rg(c,x-r*.34,y-r*.41,0,r*1.34,[[0,'#ffeab5'],[.26,css(mixc(col,'#ffbb5b',.26))],[.52,css(col)],[1,css(mulc(col,.42))]]);
  c.fill();
  if(r>4){
    line(c,x,y-r*.79,x+1,y-r*1.23,'#57402a',1.2);
    ell(c,x+r*.35,y-r*1.1,r*.37,r*.16,-.47);c.fillStyle='#788343';c.fill();
  }
}
function feastPlaces(rich) {
  const n=Math.round(4+rich*5), plates=[], cups=[], candles=[];
  const count=rich>.5?4:2;
  for(let i=0;i<n;i++) {
    plates.push((i/(n-1)-.5)*.86);
    if(i===n-1) break;
    const gap=((i+.5)/(n-1)-.5)*.86;
    if(Math.round((i+1)*count/(n-1))>Math.round(i*count/(n-1))) candles.push(gap);
    else cups.push(gap);
  }
  return {plates,cups,candles};
}

// Held and standing cups share a lip at (-5,-14), the contact used by figurePose.
function tankard(c,col,metal,standing) {
  const dark=css(mulc(col,.44));
  const band=ramp(c,-5,0,5,0,'#442922','#b57738','#f2c37c','#956135','#3b2624');
  if(standing){
    ell(c,1,.1,6.8,1.7);c.fillStyle='#1a10107a';c.fill();
  }
  c.beginPath();c.moveTo(4,-11);c.bezierCurveTo(11,-13,10,-4,4,-3);
  c.lineWidth=2.15;c.strokeStyle=dark;c.stroke();
  c.lineWidth=.96;c.strokeStyle=cylinderGrad(c,4,9,col,.55);c.stroke();
  ell(c,0,-.65,5,1.2);c.fillStyle=dark;c.fill();
  c.fillStyle=cylinderGrad(c,-5,5,col,metal?.61:.29,.38);c.fillRect(-5,-14,10,13.5);
  if(!metal){
    for(let i=-3;i<=3;i+=2)line(c,i,-13,i,-1,'#3e190d75',.43);
  }else{
    line(c,-1.8,-12,-1.8,-4,'#fff7cb54',.56);
    rosette(c,0,-7.7,2.6,'#e8c082','#6c422d');
  }
  for(const y of [-12,-3]){
    c.beginPath();c.moveTo(-5,y-.5);c.quadraticCurveTo(0,y+1,5,y-.5);
    c.strokeStyle=dark;c.lineWidth=1.6;c.stroke();
    c.strokeStyle=band;c.lineWidth=1.08;c.stroke();
    ell(c,2.6,y-.1,.28,.28);c.fillStyle='#fff0be';c.fill();
  }
  ell(c,0,-14,5,1.55);c.fillStyle='#e6c38b';c.fill();
  ell(c,0,-14,4.35,1.14);c.fillStyle=standing?'#915130':'#552b1d';c.fill();
  for(const [x,y,r] of [[-2.8,-14,.95],[-.98,-13.76,1.1],[.34,-13.53,.68],[1.37,-13.4,.45]]){
    ell(c,x,y,r,r*.8);c.fillStyle='#f5e0b9';c.fill();
  }
}

// table top items
function tableItems(c, p, E, topY, w, th) {
  const h = p.h, r = new RNG(p.seed ^ 0xabc), pal = E.pal, it = p.items, rich = E.rich;
  const tank = (x, s = 1) => {
    const tw = Math.min(w * 0.035, h * 0.12) * s, tht = Math.min(th * 1.1, h * 0.3) * s, y = topY + th * 0.55;
    const metal = rich > 0.6 && r.chance(0.5);
    c.save(); c.translate(x,y); c.scale(tw/5,tht/14);
    tankard(c,metal ? pal.steel : pal.woodL,metal,true);
    c.restore();
  };
  const plate = (x, s = 1, food = 'bread') => {
    const y = topY + th * 0.5, rx = Math.min(w * 0.06, h * 0.34) * s;
    ell(c, x, y, rx, rx * 0.28); c.fillStyle = css(rich > 0.55 ? pal.gold : mixc(pal.steel, pal.woodL, 0.4)); c.fill();
    ell(c, x, y - rx * 0.05, rx * 0.8, rx * 0.2); c.fillStyle = css(rich > 0.55 ? pal.goldHi : pal.steel, 0.6); c.fill();
    if (food === 'bread') loaf(c,x,y,rx*.82);
    else if(food==='roast') {
      c.save(); c.translate(x,y); c.scale(rx,rx);
      line(c,.28,-.2,.78,-.58,'#e8dcc0',.11);
      for(const h of [-.54,-.65]) { ell(c,.78,h,.072,.07); c.fillStyle='#eee1c1'; c.fill(); }
      c.beginPath(); c.moveTo(-.63,-.31); c.bezierCurveTo(-.52,-.91,.24,-.62,.52,-.44);
      c.bezierCurveTo(.8,-.12,-.57,.25,-.63,-.31);
      c.fillStyle=ramp(c,0,-.68,0,0,'#ecb165','#ae5121','#59231a'); c.fill();
      for(let i=-3;i<2;i++) line(c,i*.135,-.48,i*.135+.13,-.34,'#613019cc',.052);
      c.restore();
    }
    else for (let i=0;i<6;i++) orchardFruit(c,x+(r.next()-.5)*rx,y-rx*.2-r.next()*rx*.2,rx*.18,r.pick(['#8a2a1a','#a8862a','#5a6a2a','#6a2a4a']));
  };
  const goblet = x => {
    const y=topY+th*.5,s=Math.min(w*.018,h*.05),col=rich>.45?pal.gold:pal.steel;
    c.save();c.translate(x,y);c.scale(s,s);
    ell(c,.1,0,1.55,.36);c.fillStyle='#27161180';c.fill();
    c.beginPath();c.moveTo(-1.4,-6);
    c.quadraticCurveTo(-1.4,-3.9,-.36,-3.66);
    c.lineTo(-.22,-.8);c.lineTo(-1.25,-.19);c.lineTo(1.25,-.19);c.lineTo(.22,-.8);c.lineTo(.36,-3.66);
    c.quadraticCurveTo(1.4,-3.9,1.4,-6);c.closePath();
    c.fillStyle=cylinderGrad(c,-1.4,1.4,col,.54,.4);c.fill();
    ell(c,0,-6,1.4,.37);c.fillStyle='#571d27';c.fill();c.strokeStyle='#ffdf99';c.lineWidth=.18;c.stroke();
    ell(c,-.48,-6.08,.46,.1);c.fillStyle='#f2c5999f';c.fill();
    for(const [v,w] of [[-4.98,1.24],[-3.21,.49],[-.19,1.25]]){
      ell(c,0,v,w,.21);c.fillStyle=cylinderGrad(c,-w,w,col,.75,.46);c.fill();
    }
    c.restore();
  };
  if (it === 'tankards') {
    // Leave a central place for the food and a hand's width around each cup.
    const slots = [-.36,-.20,.20,.36];
    r.shuffle(slots);
    const n = 2 + r.int(0,2);
    for (let i=0; i<n; i++) tank((slots[i]+r.float(-.018,.018))*w);
    plate(w*r.float(-.03,.03),.9,r.pick(['bread','fruit']));
  }
  else if (it === 'feast') {
    const {plates,cups}=feastPlaces(rich);
    plates.forEach((u,i)=>plate(u*w,i%2 ? .74 : .85,['roast','fruit','bread'][i%3]));
    for(const u of cups) goblet(u*w);
    if(rich>.5) vessel(c,-w*.483,topY+th*.46,Math.min(w*.027,h*.15),h*.46,pal.gold,true);
  } else if (it === 'goblets') { for (let i = 0; i < 4; i++) goblet((i / 3 - 0.5) * w * 0.7); plate(0, 1, 'fruit'); }
  else if (it === 'sword') {
    tank(-w * 0.32); tank(w * 0.34, 0.9);
    const y = topY + th * .65;
    c.save(); c.translate(-w*.14,y); c.rotate(-1.61);
    blade(c,0,0,.81,w*.0037); c.restore();
    c.fillStyle = cylinderGrad(c, w * 0.02, w * 0.16, pal.steel); c.beginPath(); c.arc(w * 0.09, y - th * 0.2, w * 0.07, Math.PI, 0); c.fill();
  } else if (it === 'dice') {
    ell(c, 0, topY + th * 0.5, w * 0.3, th * 0.32); c.fillStyle = css(pal.verdigris); c.fill();
    wagers(c,topY+th*.59,w*.0047,p.seed);
    tank(w * 0.36, 0.85);
  } else if (it === 'map') {
    poly(c, [-w * 0.35, topY + th * 0.1, w * 0.32, topY + th * 0.05, w * 0.36, topY + th * 0.85, -w * 0.38, topY + th * 0.9]); c.fillStyle = css(pal.vellum2); c.fill();
    c.strokeStyle = css('#6a5030', 0.7); c.lineWidth = th * 0.04; c.beginPath(); c.moveTo(-w * 0.3, topY + th * 0.6); c.bezierCurveTo(-w * 0.1, topY + th * 0.2, w * 0.05, topY + th * 0.8, w * 0.28, topY + th * 0.3); c.stroke();
    for (let i = 0; i < 4; i++) { const mx = (r.next() - 0.5) * w * 0.5; fillR(c, mx, topY + th * (0.3 + r.next() * 0.4), w * 0.012, th * 0.12, i % 2 ? pal.oxblood : pal.azure); }
    line(c, w * 0.05, topY + th * 0.5, w * 0.2, topY + th * 0.45, '#c8ccd0', th * 0.06);
  } else if (it === 'ledger') {
    poly(c, [-w * 0.25, topY + th * 0.2, w * 0.05, topY + th * 0.15, w * 0.08, topY + th * 0.75, -w * 0.27, topY + th * 0.8]); c.fillStyle = css(pal.vellum2); c.fill();
    line(c, -w * 0.1, topY + th * 0.18, -w * 0.1, topY + th * 0.78, '#6a5030', th * 0.03);
    c.strokeStyle = css(pal.steel); c.lineWidth = th * 0.06; c.beginPath(); c.arc(w * 0.25, topY + th * 0.45, w * 0.04, 0, TAU); c.stroke();
    line(c, w * 0.29, topY + th * 0.45, w * 0.36, topY + th * 0.42, pal.steel, th * 0.08);
    tank(-w * 0.38, 0.9);
  } else if (it === 'goods') {
    for (let i = 0; i < 4; i++) { const x = (i / 3 - 0.5) * w * 0.7; ell(c, x, topY + th * 0.3, w * 0.07, th * 0.5); c.fillStyle = css(r.pick([pal.cloth[0], pal.cloth[1], '#a87a3a', '#7a8a4a'])); c.fill(); }
    line(c, w * 0.32, topY - th * 1.8, w * 0.32, topY + th * 0.3, pal.woodD, w * 0.012); line(c, w * 0.2, topY - th * 1.7, w * 0.44, topY - th * 1.7, pal.gold, w * 0.01);
    ell(c, w * 0.2, topY - th * 1.1, w * 0.04, th * 0.12); c.fillStyle = css(pal.gold); c.fill(); ell(c, w * 0.44, topY - th * 1.1, w * 0.04, th * 0.12); c.fill();
  }
}

// Room still lifes are painted once in world units. Keep light on worn
// edges; dark linework goes inside the silhouette, at joins and recesses.
function stud(c,x,y,r) {
  ell(c,x,y+.3,r,r); c.fillStyle='#35251c'; c.fill();
  ell(c,x-r*.16,y-r*.14,r*.72,r*.7); c.fillStyle='#c99b55'; c.fill();
  ell(c,x-r*.32,y-r*.37,r*.28,r*.2); c.fillStyle='#f5d494'; c.fill();
}

function shieldIron(c,x,y,rx,ry) {
  c.save(); c.translate(x,y); c.scale(rx/30,ry/30);
  ell(c,0,0,30,30); c.clip();
  for(let i=-24;i<=24;i+=8) {
    line(c,i,-30,i,30,'#2214103a',.8); line(c,i+1,-30,i+1,30,'#ebcc9133',.7);
  }
  ell(c,0,0,30,30); c.fillStyle=ramp(c,-15,-25,12,23,'#ffdb9733','#521b0d00','#180d106e'); c.fill();
  ell(c,0,0,26,26); c.strokeStyle='#35221b'; c.lineWidth=7; c.stroke();
  ell(c,0,0,26,26); c.strokeStyle=ramp(c,-18,-20,15,22,'#c29763','#735342','#bd8751','#38251d'); c.lineWidth=4; c.stroke();
  for(let i=0;i<12;i++) stud(c,26*Math.sin(TAU*i/12),26*Math.cos(TAU*i/12),1.38);
  // A round boss sits proud of the board even on a long shield.
  c.scale(1,rx/ry);
  ell(c,1,2,9,9); c.fillStyle='#211318a1'; c.fill();
  ell(c,0,0,8,8); c.fillStyle=rg(c,-3,-4,0,11,[[0,'#fff1b9'],[.24,'#a5abb1'],[.54,'#555762'],[.88,'#252126'],[1,'#a48555']]); c.fill();
  c.restore();
}

function marketHelm(c,x,y,w,h,pointed) {
  c.save(); c.translate(x,y); c.scale(w/60,h/36);
  const rim=ramp(c,-32,0,32,0,'#45271b','#c29448','#ffec9e','#a87138','#462718');
  c.beginPath(); c.moveTo(-29,-5);
  if(pointed){
    c.bezierCurveTo(-26,-23,-8,-28,0,-39);
    c.bezierCurveTo(8,-28,26,-23,29,-5);
  }else c.ellipse(0,-5,29,26,0,Math.PI,TAU);
  c.closePath();
  c.fillStyle=ramp(c,-29,-14,29,-8,'#303342','#889195','#e3dabb','#858889','#434653','#21222d');c.fill();
  c.save();c.clip();
  for(let i=-2;i<=2;i++){
    c.beginPath(); c.moveTo(0,pointed?-39:-31); c.quadraticCurveTo(i*10,-27,i*11,-3);
    c.strokeStyle='#27233299';c.lineWidth=3;c.stroke();
    c.strokeStyle=rim;c.lineWidth=1.6;c.stroke();
  }
  for(let i=0;i<17;i++)line(c,(i*13%40)-20,-8-i%11,(i*13%40)-16,-10-i%11,'#ffffda60',.68);
  c.restore();
  c.fillStyle=rim;c.fillRect(-31,-8,62,7);
  line(c,-31,-8,31,-8,'#ffe9ab',.86);
  for(let j=-2;j<=2;j++)stud(c,j*12,-4.5,1.55);
  if(pointed)stud(c,0,-39,2.7);
  else rosette(c,0,-15,5);
  c.restore();
}

function catchOfDay(c,x,y,length,angle) {
  c.save();c.translate(x,y);c.rotate(angle);c.scale(length/60,length/60);
  poly(c,[-16,1,-30,-7,-27,0,-30,7]);c.fillStyle='#96654a';c.fill();
  poly(c,[-8,-4,-2,-10,5,-5]);c.fillStyle='#494a55';c.fill();
  c.beginPath();c.moveTo(-21,0);c.bezierCurveTo(-4,-10,19,-10,27,0);
  c.bezierCurveTo(16,8,-3,10,-21,0);c.fillStyle=ramp(c,0,-7,0,7,'#283441','#6d968e','#d8cfa7','#915e3f');c.fill();
  for(let j=-2;j<=2;j++)for(let i=0;i<2;i++){
    c.beginPath();c.arc(j*5+2*i,i*3-3,2.2,0,Math.PI);c.strokeStyle='#f4e4ad77';c.lineWidth=.8;c.stroke();
  }
  line(c,14,-5,13,4,'#493430',1.4);ell(c,20,-1,2,2);c.fillStyle='#181821';c.fill();
  ell(c,20.4,-1.5,.75,.75);c.fillStyle='#fff4be';c.fill();
  c.restore();
}

function blade(c,x,y,sx,sy) {
  c.save(); c.translate(x,y); c.scale(sx,sy);
  poly(c,[-4,0,-2.7,93,0,103,2.7,93,4,0]);
  c.fillStyle=ramp(c,-4,0,4,0,'#fff6db','#aabbc1','#637080','#ccd4d6'); c.fill();
  line(c,-.6,4,0,84,'#3f414b',1.2); line(c,-1.5,7,-1,82,'#fff7dbab',.6);
  line(c,0,-22,0,0,'#442719',5.3);
  for(let j=0;j<6;j++) line(c,-2.5,-5-2.5*j,2.5,-4-2.5*j,'#b07546',1);
  poly(c,[-14,3,-11,-2,0,-4,11,-2,14,3,0,0]);
  c.fillStyle=ramp(c,0,-4,0,3,'#7c4822','#edcb7d','#69472c'); c.fill();
  stud(c,0,-1,3.2); stud(c,0,-23,4.8); c.restore();
}

function polearm(c,x,y,scale,axe) {
  c.save(); c.translate(x,y); c.scale(scale,scale);
  const top=axe?-153:-177;
  c.fillStyle=cylinderGrad(c,-2.9,2.9,'#775033',.25,.5); c.fillRect(-2.9,top,5.8,-top);
  for(const at of [-10,top+12]) {
    c.fillStyle=cylinderGrad(c,-3.5,3.5,'#636362'); c.fillRect(-3.5,at,7,10);
    for(let j=1;j<10;j+=3) line(c,-3.5,at+j,3.5,at+j-1,'#c39156',1.3);
  }
  c.translate(0,top);
  if(axe) {
    c.beginPath(); c.moveTo(-6,-5); c.quadraticCurveTo(7,-3,18,-11);
    c.quadraticCurveTo(25,1,19,18); c.quadraticCurveTo(11,7,-6,8); c.closePath();
    c.fillStyle=ramp(c,0,-10,6,13,'#ede3ce','#626b73','#35343c','#a9b8ba'); c.fill();
    c.beginPath(); c.moveTo(18,-11); c.quadraticCurveTo(25,1,19,18);
    c.quadraticCurveTo(18,3,14,-8); c.fillStyle='#d8d6c9'; c.fill();
    line(c,5,1,12,-1,'#c6a973',1.4);
  } else {
    poly(c,[-3,7,-7,-3,0,-39,7,-3,3,7]);
    c.fillStyle=ramp(c,-6,0,6,0,'#e7e4d6','#a9b7ba','#696e79','#34323a'); c.fill();
    line(c,0,-34,0,3,'#f9e7c2',1);
  }
  c.fillStyle=cylinderGrad(c,-4,4,'#74716c'); c.fillRect(-4,axe?-7:4,8,axe?18:9);
  stud(c,0,7,1.9); c.restore();
}

function wagers(c,y,size,seed) {
  // Separate the three dice and two piles even on a narrow tabletop.
  c.save(); c.translate(0,y); c.scale(size,size);
  for (const d of [-1,1]) for(let i=0;i<4;i++) {
    const x=d*(41+i*6), v=(i%2)*5-1;
    ell(c,x,v+1.4,4.6,2); c.fillStyle='#674125'; c.fill();
    ell(c,x,v,4.6,2); c.fillStyle=ramp(c,x-4,v,x+5,v,'#eec983','#a97035','#ffe594'); c.fill();
    line(c,x-2,v,x+1,v,'#86542c',1);
  }
  for (let i=-1;i<=1;i++) {
    const v=hash(seed,1+i);
    c.save(); c.translate(i*21, i===0?2:-2); c.rotate(((v%7)-3)*.075);
    shadow(c,2,4,13,4,.65);
    rrect(c,-7,-8,14,13,1.3); c.fillStyle=ramp(c,-7,0,7,0,'#d8bc8a','#fff4d5','#ad8f66'); c.fill();
    poly(c,[-7,-8,-3,-12,10,-12,7,-8]); c.fillStyle='#fff6d9'; c.fill();
    poly(c,[7,-8,10,-12,10,1,7,5]); c.fillStyle='#987957'; c.fill();
    const n=1+v%5;
    for (const [x,t] of [[0,0],[-1,-1],[1,1],[1,-1],[-1,1]]) {
      if (x===0 ? !(n%2) : n<(x===t?2:4)) continue;
      ell(c,x*3.6,t*3.3-1.5,1.15,1.15); c.fillStyle='#392521'; c.fill();
    }
    for(let j=0;j<(n===1?2:1);j++) {
      ell(c,j*6-(n===1?1:0),-10,1,.64); c.fillStyle='#664531'; c.fill();
    }
    c.restore();
  }
  c.restore();
}

const DRAW = {
  table(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal, wd = pal.wood, r = new RNG(p.seed);
    shadow(c, 0, 0, w * 0.56, h * 0.16, 0.4);
    const topY = -h, th = h * 0.2, edge = h * 0.1;
    if (p.bench) { // back bench (behind diners)
      fillR(c, -w * 0.46, -h * 0.62, w * 0.92, h * 0.08, css(mulc(wd, 0.45)));
    }
    c.fillStyle = css(mulc(wd, 0.42));
    for (const lx of [-w * 0.43, w * 0.43]) { c.fillRect(lx - w * 0.024, topY + th, w * 0.048, h - th); c.fillRect(lx - w * 0.03, -h * 0.35, w * 0.06, h * 0.05); }
    fillR(c, -w * 0.43, -h * 0.36, w * 0.86, h * 0.04, css(mulc(wd, 0.38)));
    poly(c, [-w * 0.47, topY, w * 0.47, topY, w * 0.5, topY + th, -w * 0.5, topY + th]);
    c.fillStyle = lg(c, 0, topY, 0, topY + th, [[0, css(mulc(wd, 0.78))], [1, css(mixc(wd, '#e0c090', 0.2))]]); c.fill();
    c.strokeStyle = css(mulc(wd, 0.5), 0.5); c.lineWidth = Math.max(0.6, h * 0.012);
    for (let k = 1; k < 3; k++) { const y = topY + th * k / 3; c.beginPath(); c.moveTo(-w * (0.47 + 0.03 * k / 3), y); c.lineTo(w * (0.47 + 0.03 * k / 3), y); c.stroke(); }
    if (p.cloth) {
      poly(c, [-w * 0.5, topY + th * 0.2, w * 0.5, topY + th * 0.2, w * 0.51, topY + th + h * 0.32, -w * 0.51, topY + th + h * 0.32]);
      c.fillStyle = lg(c, 0, topY, 0, topY + th + h * 0.32, [[0, css(mixc(p.cloth, '#ffffff', 0.12))], [1, css(mulc(p.cloth, 0.7))]]); c.fill();
      c.save(); c.beginPath();
      c.rect(-w*.5,topY+th,w,h*.32); c.clip();
      for(let i=0;i<10;i++) {
        const x=w*(i/10-.5), dx=w*.097;
        poly(c,[x+dx*.6,topY+th,x+dx,topY+th+h*.32,x,topY+th+h*.32]);
        c.fillStyle=ramp(c,x,0,x+dx,0,'#28100b00','#29110c43','#fff0be13'); c.fill();
      }
      braid(c,-w*.5,topY+th+h*.2,w,h*.082,'#e9c68fbe');
      c.restore();
      for (let i = 0; i < 9; i++) { const x = -w * 0.5 + i * w / 8; c.beginPath(); c.moveTo(x, topY + th + h * 0.2); c.lineTo(x, topY + th + h * 0.32); c.strokeStyle = css(mulc(p.cloth, 0.55), 0.5); c.stroke(); }
    } else { fillR(c, -w * 0.5, topY + th, w, edge, css(mulc(wd, 0.55))); line(c, -w * 0.5, topY + th, w * 0.5, topY + th, css(mixc(wd, '#f0d8a8', 0.3)), Math.max(0.6, h * 0.01)); }
    tableItems(c, p, E, topY, w, th);
    if (p.bench) { // front bench, nearer the viewer
      const by = h * 0.16;
      shadow(c, 0, by, w * 0.46, h * 0.06, 0.3);
      fillR(c, -w * 0.44, by - h * 0.42, w * 0.88, h * 0.09, css(mulc(wd, 0.62)));
      fillR(c, -w * 0.44, by - h * 0.33, w * 0.88, h * 0.04, css(mulc(wd, 0.4)));
      c.fillStyle = css(mulc(wd, 0.36)); for (const lx of [-w * 0.38, w * 0.38]) c.fillRect(lx - w * 0.015, by - h * 0.33, w * 0.03, h * 0.33);
      void r;
    }
  },
  roundTable(c, p, E) {
    const w = p.w, h = p.h, wd = E.pal.wood;
    shadow(c, 0, 0, w * 0.5, h * 0.15, 0.4);
    c.fillStyle=cylinderGrad(c,-w*.05,w*.05,wd,.13); c.fillRect(-w*.05,-h*.82,w*.1,h*.82);
    for(const level of [.17,.62,.68]) {
      c.fillStyle=cylinderGrad(c,-w*.068,w*.068,wd,.18); c.fillRect(-w*.068,-h*level,w*.136,h*.046);
    }
    poly(c,[-w*.24,0,w*.24,0,w*.06,-h*.15,-w*.06,-h*.15]); c.fillStyle=css(E.pal.woodD); c.fill();
    for(let i=0;i<2;i++) {
      ell(c,0,-h*(.81+.05*i),w*.5,h*.18); c.fillStyle=cylinderGrad(c,-w*.5,w*.5,mulc(wd,.63+i*.12),.09); c.fill();
    }
    for(let j=-3;j<=3;j++) stud(c,w*.14*j,-h*(.635+.08*j*j/9),1.55);
    ell(c, 0, -h * 0.9, w * 0.5, h * 0.17); c.fillStyle = lg(c, 0, -h, 0, -h * 0.75, [[0, css(mulc(wd, 0.8))], [1, css(mixc(wd, '#e0c090', 0.2))]]); c.fill();
    tableItems(c, { ...p, items: p.items || 'dice' }, E, -h * 1.0, w, h * 0.2);
  },
  tradeTable(c, p, E) { DRAW.table(c, { ...p, items: 'goods', bench: false, cloth: E.pal.cloth[1] }, E); },
  counter(c, p, E) {
    const w = p.w, h = p.h, wd = E.pal.wood, r = new RNG(p.seed);
    shadow(c, 0, 0, w * 0.55, h * 0.12, 0.45);
    const n = Math.round(w / (h * 0.28));
    for (let i = 0; i < n; i++) plank(c, -w / 2 + i * w / n, -h * 0.86, w / n + 0.5, h * 0.86, mulc(wd, 0.5 + r.next() * 0.12), r, true);
    fillR(c, -w / 2, -h * 0.86, w, h * 0.06, css(mulc(wd, 0.35)));
    fillR(c, -w / 2, -h * 0.12, w, h * 0.12, css(mulc(wd, 0.32)));
    poly(c, [-w * 0.52, -h, w * 0.52, -h, w * 0.53, -h * 0.86, -w * 0.53, -h * 0.86]);
    c.fillStyle = lg(c, 0, -h, 0, -h * 0.86, [[0, css(mulc(wd, 0.85))], [1, css(mixc(wd, '#e8c898', 0.25))]]); c.fill();
    // keg on counter end
    const kx = (p.flip ? -1 : 1) * w * 0.36;
    c.fillStyle = cylinderGrad(c, kx - h * 0.22, kx + h * 0.22, wd); rrect(c, kx - h * 0.22, -h * 1.45, h * 0.44, h * 0.46, h * 0.08); c.fill();
    for (const yy of [-1.38, -1.08]) line(c, kx - h * 0.22, h * yy, kx + h * 0.22, h * yy, '#3a3a3c', h * 0.035);
    line(c, kx, -h * 1.1, kx - (p.flip ? -1 : 1) * h * 0.18, -h * 1.05, '#8a8a8a', h * 0.04);
    for (let i = 0; i < 3; i++) { const x = (p.flip ? -1 : 1) * w * [-.36,-.26,.14][i]; const tw = h * 0.07; c.fillStyle = cylinderGrad(c, x - tw, x + tw, E.pal.woodL); c.fillRect(x - tw, -h * 1.18, tw * 2, h * 0.18); ell(c, x, -h * 1.18, tw, tw * 0.35); c.fillStyle = '#e8dcc0'; c.fill(); }
    rrect(c, -w * 0.05, -h * 1.03, w * 0.08, h * 0.05, 2); c.fillStyle = css(E.pal.vellum2, 0.8); c.fill();
  },
  shelves(c, p, E) {
    const w = p.w, h = p.h, wd = E.pal.wood, r = new RNG(p.seed), pal = E.pal;
    // racked casks below
    const ky = -h * 0.02;
    for (let i = 0; i < 3; i++) {
      const cx = (i - 1) * w * 0.3, rr = w * 0.13;
      ell(c, cx, ky - rr, rr, rr); c.fillStyle = css(mulc(wd, 0.6)); c.fill();
      ell(c, cx, ky - rr, rr * 0.82, rr * 0.82); c.fillStyle = rg(c, cx - rr * 0.2, ky - rr * 1.2, 0, rr, [[0, css(mixc(wd, '#e0c090', 0.25))], [1, css(mulc(wd, 0.55))]]); c.fill();
      c.strokeStyle = '#2e2e30'; c.lineWidth = rr * 0.08; ell(c, cx, ky - rr, rr * 0.95, rr * 0.95); c.stroke(); ell(c, cx, ky - rr, rr * 0.6, rr * 0.6); c.stroke();
      fillR(c, cx - rr * 0.08, ky - rr * 0.85, rr * 0.16, rr * 0.3, '#6a6a6a');
    }
    for (let s = 0; s < 3; s++) {
      const y = -h * (0.45 + s * 0.2);
      plank(c,-w/2,y,w,h*.025,mulc(wd,.75),new RNG(p.seed+s+51));
      for(const d of [-1,1])rosette(c,d*(w/2-10),y+4,2.7);
      fillR(c, -w / 2, y + h * 0.025, w, h * 0.012, css(mulc(wd, 0.35)));
      let x = -w / 2 + 6;
      while (x < w / 2 - 14) {
        const kind = r.int(0, 5), bw = w * (0.035 + r.next() * 0.03);
        if (kind <= 2) { // bottle/jug
          const bh = h * (0.08 + r.next() * 0.06), col = r.pick([pal.verdigris, '#5a3a2a', '#3a4a2a', pal.oxblood, '#7a6a5a']);
          vessel(c,x+bw/2,y,bw,bh+h*.03,col,kind===2);
        } else if (kind === 3) { // cheese wheel
          ell(c, x + bw, y - h * 0.035, bw * 1.1, h * 0.035); c.fillStyle = css('#c8a048'); c.fill(); fillR(c, x - bw * 0.1, y - h * 0.035, bw * 2.2, h * 0.035, css('#b08838')); x += bw;
        } else if (kind === 4) { // stacked bowls
          for (let k = 0; k < 3; k++) { ell(c, x + bw, y - k * h * 0.012 - 2, bw, h * 0.01); c.fillStyle = css(mixc(pal.stone, '#a87a5a', 0.5)); c.fill(); } x += bw;
        }
        x += bw + w * 0.012;
      }
    }
    // hanging sausages/herbs from the top shelf
    for (let i = 0; i < 6; i++) { const x = -w * 0.45 + i * w * 0.18; line(c, x, -h * 0.85, x, -h * 0.78, '#6a5a3a', 1); ell(c, x, -h * 0.74, w * 0.012, h * 0.04); c.fillStyle = css(i % 2 ? '#7a3a22' : '#6a7a3a'); c.fill(); }
    fillR(c, -w / 2 - 4, -h * 0.9, 8, h * 0.9, css(mulc(wd, 0.45))); fillR(c, w / 2 - 4, -h * 0.9, 8, h * 0.9, css(mulc(wd, 0.45)));
  },
  hearth(c, p, E) {
    const w = p.w, fy = 0, pal = E.pal, r = new RNG(p.seed), st = E.st;
    const stoneC = st.wall === 'arches' ? mixc(pal.plaster, '#a07a52', 0.25) : st.wall === 'marble' ? mixc(pal.stone, '#e0d8c8', 0.4) : pal.stone;
    shadow(c, 0, 0, w * 0.6, 14, 0.4);
    // chimney breast up to the ceiling
    const top = -p.h, mouthW = w * 0.56, mouthH = 150;
    poly(c, [-w * 0.32, top, w * 0.32, top, w * 0.36, -235, w * 0.5, -205, w * 0.5, fy, -w * 0.5, fy, -w * 0.5, -205, -w * 0.36, -235]);
    c.fillStyle = css(mulc(stoneC, 0.8)); c.fill();
    // stones
    c.save(); c.clip();
    let y = fy;
    while (y > top) {
      const rh = 26 + r.next() * 18; let x = -w * 0.5 - r.next() * 30;
      while (x < w * 0.5) { const bw = 40 + r.next() * 45; fillR(c, x + 1.5, y - rh + 1.5, bw - 3, rh - 3, css(mulc(stoneC, 0.7 + r.next() * 0.35))); fillR(c, x + 1.5, y - rh + 1.5, bw - 3, 2, css(mixc(stoneC, '#fff', 0.25), 0.6)); x += bw; }
      y -= rh;
    }
    c.restore();
    c.fillStyle = ramp(c, -w/2, 0, w/2, 0, '#20101c99', '#ffdb9c13', '#190c20b0');
    c.fillRect(-w/2, -200, w, 200);
    // mantle beam
    fillR(c, -w * 0.52, -mouthH - 34, w * 1.04, 26, css(mulc(pal.wood, 0.5)));
    fillR(c, -w * 0.52, -mouthH - 34, w * 1.04, 4, css(mixc(pal.wood, '#f0d8a8', 0.2)));
    braid(c, -w * .5, -mouthH - 27, w, 14, '#cc8d4e');
    for (const side of [-1,1]) {
      const bx = side * w * .395;
      c.fillStyle = ramp(c, bx - 19, 0, bx + 19, 0, '#28181399','#ffbd691c','#20141ab0');
      c.fillRect(bx - 19, -mouthH - 8, 38, mouthH);
      for (let i = 1; i <= 3; i++) rosette(c, bx, -i * 40, 12, '#cb894b');
    }
    // mouth
    c.beginPath(); c.moveTo(-mouthW / 2, fy); c.lineTo(-mouthW / 2, -mouthH + 30); c.quadraticCurveTo(0, -mouthH - 18, mouthW / 2, -mouthH + 30); c.lineTo(mouthW / 2, fy); c.closePath();
    c.fillStyle = lg(c, 0, -mouthH, 0, fy, [[0, '#050302'], [0.7, '#1a0d06'], [1, '#2a1408']]); c.fill();
    c.strokeStyle = css(mulc(stoneC, 0.5)); c.lineWidth = 6; c.stroke();
    // firedogs & logs
    for (const lx of [-mouthW * 0.28, mouthW * 0.28]) fillR(c, lx - 3, -28, 6, 28, '#2a2a2c');
    for (let i = 0; i < 3; i++) { c.save(); c.translate((i - 1) * 22, -14 - (i % 2) * 8); c.rotate((i - 1) * 0.18); rrect(c, -mouthW * 0.3, -7, mouthW * 0.6, 14, 6); c.fillStyle = css(mulc(pal.wood, 0.45)); c.fill(); c.restore(); }
    // cauldron on a chain
    line(c, mouthW * 0.18, -mouthH + 10, mouthW * 0.18, -78, '#3a3a3c', 2.2);
    ell(c, mouthW * 0.18, -62, 24, 20); c.fillStyle = css('#1e1e20'); c.fill(); fillR(c, mouthW * 0.18 - 26, -80, 52, 6, '#2a2a2c');
    // things on the mantle
    for (let i = 0; i < 4; i++) { const x = -w * 0.4 + i * w * 0.26 + r.next() * 10; const col = r.pick([pal.verdigris, '#7a5a3a', pal.oxblood, pal.steel]); c.fillStyle = cylinderGrad(c, x - 7, x + 7, col); rrect(c, x - 7, -mouthH - 34 - 22, 14, 22, 4); c.fill(); }
    // culture emblem on the breast
    const ey = -mouthH - 110;
    if (st.decor === 'shields') { ell(c, 0, ey, 40, 40); c.fillStyle = css(pal.cloth[0]); c.fill(); c.strokeStyle = css(pal.woodD); c.lineWidth = 4; c.stroke(); ell(c, 0, ey, 9, 9); c.fillStyle = css(pal.steel); c.fill(); }
    else if (st.decor === 'tartan' || st.decor === 'carving') { c.strokeStyle = css('#d8ccb0'); c.lineWidth = 4; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, ey + 10); c.quadraticCurveTo(s * 30, ey - 10, s * 46, ey - 46); c.stroke(); c.beginPath(); c.moveTo(s * 22, ey - 6); c.lineTo(s * 36, ey - 24); c.stroke(); } ell(c, 0, ey + 14, 14, 12); c.fillStyle = css(pal.woodD); c.fill(); }
    else { ell(c, 0, ey, 34, 34); c.fillStyle = css(mixc(pal.steel, pal.gold, E.rich)); c.fill(); ell(c, 0, ey, 26, 26); c.strokeStyle = css(mulc(pal.steel, 0.6)); c.lineWidth = 2; c.stroke(); emblem(c, 0, ey, 20, p.seed % 8, pal.cloth[0]); }
    c.fillStyle = rg(c, 0, -50, 5, 185, [[0, '#ffae42ae'], [.54, '#ec5b2048'], [1, '#ff992300']]);
    c.fillRect(-w/2, -210, w, 210);
    // soot
    c.fillStyle = rg(c, 0, -mouthH, 0, mouthW * 0.6, [[0, 'rgba(10,6,3,0.55)'], [1, 'rgba(10,6,3,0)']]); c.fillRect(-w / 2, -mouthH - 120, w, 140);
  },
  firepit(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal, r = new RNG(p.seed);
    shadow(c, 0, 0, w * 0.6, h * 0.25, 0.4);
    ell(c, 0, -h * 0.25, w * 0.42, h * 0.22); c.fillStyle = '#140a05'; c.fill();
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; const x = Math.cos(a) * w * 0.44, y = -h * 0.25 + Math.sin(a) * h * 0.24; ell(c, x, y, w * 0.06, h * 0.09); c.fillStyle = css(mulc(pal.stone, 0.6 + r.next() * 0.4)); c.fill(); }
    // tripod & cauldron
    c.strokeStyle = '#2a2a2c'; c.lineWidth = w * 0.015;
    c.beginPath(); c.moveTo(-w * 0.38, 0); c.lineTo(0, -h * 3.2); c.lineTo(w * 0.38, 0); c.moveTo(0, -h * 3.2); c.lineTo(w * 0.05, -h * 0.1); c.stroke();
    line(c, 0, -h * 3.2, 0, -h * 2.1, '#3a3a3c', w * 0.008);
    ell(c, 0, -h * 1.75, w * 0.14, h * 0.4); c.fillStyle = '#1c1c1e'; c.fill(); fillR(c, -w * 0.16, -h * 2.15, w * 0.32, h * 0.12, '#2a2a2c');
  },
  door(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal, st = E.st, r = new RNG(p.seed);
    if (p.freestanding) shadow(c, 0, 0, w * 0.6, 10, 0.4);
    const arch = ['arches', 'marble', 'rubble', 'dungeon'].includes(st.wall) || p.big;
    const pointed = st.wall === 'arches' || st.wall === 'timber' && p.big;
    const path = (inset) => {
      const x0 = -w / 2 + inset, x1 = w / 2 - inset, y1 = -h + inset;
      c.beginPath(); c.moveTo(x0, 0); c.lineTo(x0, y1 + (arch ? w * 0.45 : 0));
      if (arch && pointed) { c.quadraticCurveTo(x0, y1, 0, y1 - w * 0.1); c.quadraticCurveTo(x1, y1, x1, y1 + w * 0.45); }
      else if (arch) c.arc(0, y1 + w * 0.45, (x1 - x0) / 2, Math.PI, 0);
      else c.lineTo(x1, y1);
      c.lineTo(x1, 0); c.closePath();
    };
    if (st.wall === 'felt' && !p.freestanding) { // rolled felt door flap
      path(0); c.fillStyle = css(mulc(pal.plaster, 0.55)); c.fill();
      woven(c, -w * 0.42, -h * 0.92, w * 0.84, h * 0.9, [pal.cloth[3], pal.cloth[0], mulc(pal.cloth[2], 0.8), pal.cloth[1]], r);
      ell(c, 0, -h * 0.95, w * 0.5, h * 0.06); c.fillStyle = css(mulc(pal.plaster, 0.8)); c.fill(); return;
    }
    path(-10); c.fillStyle = css(arch ? mulc(pal.stone, 0.7) : mulc(pal.wood, 0.45)); c.fill();
    path(0); c.save(); c.clip();
    const n = 5;
    for (let i = 0; i < n; i++) plank(c, -w / 2 + i * w / n, -h - 20, w / n + 0.5, h + 20, mulc(pal.wood, 0.55 + r.next() * 0.15), r, true);
    for (const yy of [0.22, 0.62]) { fillR(c, -w / 2, -h * yy - 5, w, 10, '#2c2c2e'); for (let i = 0; i < 5; i++) { ell(c, -w * 0.4 + i * w * 0.2, -h * yy, 2.2, 2.2); c.fillStyle = '#5a5a5c'; c.fill(); } }
    c.restore();
    c.strokeStyle = '#3a3a3c'; c.lineWidth = 3; c.beginPath(); c.arc(w * 0.28, -h * 0.45, 8, 0, TAU); c.stroke();
    path(0); c.strokeStyle = css(mulc(pal.wood, 0.3)); c.lineWidth = 3; c.stroke();
    c.fillStyle = lg(c, -w / 2, 0, w / 2, 0, [[0, 'rgba(0,0,0,0.35)'], [0.5, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.2)']]); path(0); c.fill();
  },
  board(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal, r = new RNG(p.seed);
    fillR(c, -w / 2 - 4, -h - 4, w + 8, h + 8, css(mulc(pal.wood, 0.4)));
    for (let i = 0; i < 4; i++) plank(c, -w / 2, -h + i * h / 4, w, h / 4 + 0.5, mulc(pal.wood, 0.6 + r.next() * 0.15), r);
    for (let i = 0; i < 6; i++) {
      const nw = w * (0.24 + r.next() * 0.14), nh = h * (0.22 + r.next() * 0.16), x = -w / 2 + 6 + r.next() * (w - nw - 12), y = -h + 6 + r.next() * (h - nh - 12);
      c.save(); c.translate(x + nw / 2, y + nh / 2); c.rotate((r.next() - 0.5) * 0.18);
      fillR(c, -nw / 2 + 1.5, -nh / 2 + 1.5, nw, nh, 'rgba(0,0,0,0.3)');
      fillR(c, -nw / 2, -nh / 2, nw, nh, css(mixc(pal.vellum, pal.vellum2, r.next())));
      c.strokeStyle = css('#4a3a28', 0.55); c.lineWidth = 0.8;
      for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(-nw * 0.38, -nh * 0.3 + k * nh * 0.18); c.lineTo(nw * (0.1 + r.next() * 0.28), -nh * 0.3 + k * nh * 0.18); c.stroke(); }
      if (r.chance(0.45)) { ell(c, nw * 0.25, nh * 0.28, nw * 0.12, nw * 0.12); c.fillStyle = css(pal.oxblood); c.fill(); }
      ell(c, 0, -nh * 0.42, 1.8, 1.8); c.fillStyle = '#2a2a2a'; c.fill();
      c.restore();
    }
    poly(c, [-w / 2 - 12, -h - 2, 0, -h - 22, w / 2 + 12, -h - 2]); c.fillStyle = css(mulc(pal.wood, 0.42)); c.fill();
  },
  noticePost(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal;
    shadow(c, 0, 0, w * 0.7, h * 0.04, 0.4);
    fillR(c, -w * 0.1, -h, w * 0.2, h, css(mulc(pal.wood, 0.5)));
    c.save(); c.translate(0, -h * 0.42); DRAW.board(c, { ...p, w: w * 1.4, h: h * 0.4 }, E); c.restore();
  },
  lectern(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal;
    shadow(c, 0, 0, w * 0.6, h * 0.05, 0.4);
    poly(c, [-w * 0.35, 0, w * 0.35, 0, w * 0.1, -h * 0.12, -w * 0.1, -h * 0.12]); c.fillStyle = css(mulc(pal.wood, 0.45)); c.fill();
    fillR(c, -w * 0.08, -h * 0.75, w * 0.16, h * 0.65, css(mulc(pal.wood, 0.55)));
    poly(c, [-w * 0.55, -h * 0.72, w * 0.55, -h * 0.84, w * 0.55, -h * 0.94, -w * 0.55, -h * 0.82]); c.fillStyle = css(mulc(pal.wood, 0.65)); c.fill();
    poly(c, [-w * 0.48, -h * 0.82, 0, -h * 0.9, 0, -h * 1.0, -w * 0.48, -h * 0.9]); c.fillStyle = css(pal.vellum); c.fill();
    poly(c, [0, -h * 0.9, w * 0.48, -h * 0.94, w * 0.48, -h * 1.03, 0, -h * 1.0]); c.fillStyle = css(pal.vellum2); c.fill();
    line(c, w * 0.2, -h * 0.95, w * 0.22, -h * 0.8, pal.oxblood, w * 0.05);
    for(let j=1;j<4;j++) line(c,-w*.43,-h*(.82+j*.02),0,-h*(.9+j*.02),'#977152',.6);
    for(const v of [.18,.25,.67]) {
      c.fillStyle=cylinderGrad(c,-w*.11,w*.11,pal.woodL,.24); c.fillRect(-w*.11,-h*v,w*.22,4);
    }
    rosette(c,0,-h*.46,w*.085);
  },
  stool(c, p, E) {
    const w = p.w, h = p.h, wd = E.pal.wood;
    shadow(c, 0, 0, w * 0.9, h * 0.08, 0.35);
    c.strokeStyle = css(mulc(wd, 0.45)); c.lineWidth = w * 0.1;
    c.beginPath(); c.moveTo(-w * 0.4, 0); c.lineTo(-w * 0.28, -h * 0.9); c.moveTo(w * 0.4, 0); c.lineTo(w * 0.28, -h * 0.9); c.stroke();
    ell(c, 0, -h * 0.95, w * 0.55, h * 0.1); c.fillStyle = css(mulc(wd, 0.7)); c.fill();
    if (p.lute) { // instrument leaning beside the stool
      c.save(); c.translate(w * 0.8, 0); c.rotate(-0.35);
      ell(c, 0, -h * 0.4, w * 0.42, h * 0.38); c.fillStyle = cylinderGrad(c, -w * 0.4, w * 0.4, E.pal.woodL); c.fill();
      ell(c, 0, -h * 0.45, w * 0.1, w * 0.1); c.fillStyle = '#1a120a'; c.fill();
      fillR(c, -w * 0.06, -h * 1.35, w * 0.12, h * 0.6, css(mulc(wd, 0.5))); c.restore();
    }
  },
  bench(c, p, E) {
    const w = p.w, h = p.h, wd = E.pal.wood;
    shadow(c, 0, 0, w * 0.55, h * 0.3, 0.35);
    const r=new RNG(p.seed), leg=Math.min(w*.06,h*.22);
    for (const s of [-1,1]) {
      const lx=s*w*.38;
      plank(c,lx-leg/2,-h,leg,h,mulc(wd,.57),r,true);
      line(c,lx,-h*.21,lx-s*h*.55,-h*.78,mulc(wd,.51),leg*.75);
      shadow(c,lx,0,leg*1.4,h*.072,.6);
    }
    plank(c,-w/2,-h*1.05,w,h*.32,mulc(wd,.84),r);
    line(c,-w/2,-h*1.05,w/2,-h*1.05,'#f2ca8559',1.7);
    fillR(c,-w/2,-h*.73,w,h*.1,mulc(wd,.4));
    for(const s of [-1,1])stud(c,w*s*.38,-h*.88,h*.063);
  },
  barrels(c, p, E) {
    const w = p.w, h = p.h, wd = E.pal.wood;
    shadow(c, 0, 0, w * 0.55, h * 0.1, 0.45);
    const bw = w * 0.3, bh = h * 0.48;
    const barrel = (x, y) => {
      c.fillStyle = cylinderGrad(c, x - bw / 2, x + bw / 2, wd);
      c.beginPath(); c.moveTo(x - bw * 0.42, y); c.quadraticCurveTo(x - bw * 0.56, y - bh / 2, x - bw * 0.42, y - bh); c.lineTo(x + bw * 0.42, y - bh); c.quadraticCurveTo(x + bw * 0.56, y - bh / 2, x + bw * 0.42, y); c.closePath(); c.fill();
      for (const t of [0.15, 0.4, 0.62, 0.86]) line(c, x - bw * (0.5 - Math.abs(t - 0.5) * 0.16), y - bh * t, x + bw * (0.5 - Math.abs(t - 0.5) * 0.16), y - bh * t, '#2e2e30', bh * 0.035);
      ell(c, x, y - bh, bw * 0.42, bh * 0.07); c.fillStyle = css(mulc(wd, 0.6)); c.fill();
    };
    barrel(-bw * 0.95, 0); barrel(0, 0); barrel(bw * 0.95, 0); barrel(-bw * 0.48, -bh); barrel(bw * 0.48, -bh);
    // sacks
    ell(c, (p.flip ? -1 : 1) * w * 0.48, -h * 0.12, w * 0.12, h * 0.13); c.fillStyle = css('#a8936a'); c.fill();
  },
  stairs(c, p, E) {
    const w = p.w, h = p.h, wd = E.pal.wood, r = new RNG(p.seed), dir = p.flip ? -1 : 1;
    const n = 9, rise = h / n, run = w / n;
    // Build both flights from the same stringer: post tops follow the rail exactly.
    c.save(); c.scale(dir, 1); c.translate(-w / 2, 0);
    fillR(c, w * .54, -h * 1.16, w * .5, h * .47, 'rgba(10,6,4,0.82)');
    line(c, 0, 0, w, -h, mulc(wd, .38), run * .94);
    for (let i = 0; i < n; i++) {
      const sx = i * run, sy = -(i + 1) * rise;
      fillR(c, sx, sy, run + 1, rise + 1, mulc(wd, .53));
      plank(c, sx - 3, sy, run + 6, rise * .26, wd, r);
      line(c, sx - 2, sy, sx + run + 2, sy, mulc(wd, 1.4), 2);
      if (i % 2 === 0) {
        const x = sx + run / 2;
        line(c, x, sy + 6, x, -x / w * h - h * .22, mulc(wd, .52), 6);
      }
    }
    line(c, 0, -h * .22, w, -h * 1.22, mulc(wd, .65), 9);
    line(c, 0, -h * .22 - 4, w, -h * 1.22 - 4, mulc(wd, 1.5), 2);
    fillR(c, -6, -h * .25, 12, h * .25, mulc(wd, .55));
    ell(c, 0, -h * .25, 7, 7); c.fillStyle = css(E.pal.gold); c.fill();
    c.restore();
  },
  column(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal, st = p.style, r = new RNG(p.seed);
    shadow(c, 0, 0, w * 0.9, w * 0.2, 0.45);
    if (st === 'pole') {
      c.fillStyle = cylinderGrad(c, -w * 0.18, w * 0.18, pal.oxblood); c.fillRect(-w * 0.18, -h, w * 0.36, h);
      for (let y = -60; y > -h; y -= 90) { fillR(c, -w * 0.2, y, w * 0.4, 8, css(pal.gold)); }
      return;
    }
    const col = st === 'marble' ? mixc(pal.stone, '#efe8da', 0.55) : st === 'carved' ? pal.wood : st === 'slender' ? mixc(pal.plaster, '#ffffff', 0.15) : pal.stone;
    const sw = st === 'slender' ? w * 0.32 : w * 0.42;
    // base
    fillR(c, -w * 0.55, -w * 0.32, w * 1.1, w * 0.32, css(mulc(col, 0.8)));
    fillR(c, -w * 0.48, -w * 0.48, w * 0.96, w * 0.18, css(mulc(col, 0.9)));
    c.fillStyle = cylinderGrad(c, -sw, sw, col, 0.3, 0.45); c.fillRect(-sw, -h, sw * 2, h - w * 0.45);
    if (st === 'marble') { c.strokeStyle = css(mulc(col, 0.7), 0.35); c.lineWidth = 1.2; for (let i = 0; i < 5; i++) { c.beginPath(); const x = -sw + r.next() * sw * 2; c.moveTo(x, -w * 0.5); c.bezierCurveTo(x + 10, -h * 0.3, x - 12, -h * 0.5, x + 4, -h * 0.9); c.stroke(); } for (let i = -2; i <= 2; i++) line(c, i * sw * 0.38, -w * 0.5, i * sw * 0.38, -h, css(mulc(col, 0.75), 0.45), 1.5); }
    if (st === 'carved') { c.strokeStyle = css(mulc(col, 0.45)); c.lineWidth = 2.4; for (let y = -w * 0.6; y > -h; y -= 34) { c.beginPath(); c.moveTo(-sw, y); c.bezierCurveTo(-sw * 0.3, y - 22, sw * 0.3, y + 4, sw, y - 18); c.stroke(); } }
    if (st === 'stone') { for (let y = -w * 0.5; y > -h; y -= 46 + r.next() * 12) line(c, -sw, y, sw, y, css(mulc(col, 0.55), 0.7), 1.6); }
    if (st === 'slender') { for (let y = -w * 0.6; y > -h; y -= 60) { c.strokeStyle = css(pal.cloth[1], 0.7); c.lineWidth = 2; c.beginPath(); c.moveTo(-sw, y); c.lineTo(sw, y - 20); c.stroke(); } }
    // capital near the top of view
    const cy = -p.h + 120;
    fillR(c, -w * 0.55, cy, w * 1.1, 22, css(mulc(col, 0.85)));
    fillR(c, -w * 0.46, cy + 22, w * 0.92, 14, css(mulc(col, 0.7)));
    if (E.rich > 0.55 && st !== 'carved') fillR(c, -w * 0.55, cy + 18, w * 1.1, 4, css(pal.gold));
  },
  dais(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal, st = E.st;
    const col = st.wall === 'marble' ? mixc(pal.stone, '#efe8da', 0.4) : st.wall === 'felt' ? pal.wood : pal.stone;
    shadow(c, 0, 0, w * 0.55, h * 0.3, 0.4);
    for (let i = 0; i < 2; i++) {
      const sw = w * (1 - i * 0.14), sh = h / 2, y = -i * sh;
      poly(c, [-sw / 2, y, sw / 2, y, sw / 2 - h * 0.3, y - sh * 0.35, -sw / 2 + h * 0.3, y - sh * 0.35]); c.fillStyle = css(mulc(col, 1.05)); c.fill();
      fillR(c, -sw / 2, y - sh, sw, sh * 0.65, css(mulc(col, 0.72 - i * 0.05)));
      poly(c, [-sw / 2, y - sh, sw / 2, y - sh, sw / 2 - h * 0.3, y - sh * 1.35, -sw / 2 + h * 0.3, y - sh * 1.35]); c.fillStyle = css(mixc(col, '#fff6e0', 0.12)); c.fill();
    }
    // carpet over the steps
    poly(c, [-w * 0.18, 0, w * 0.18, 0, w * 0.16, -h * 1.1, -w * 0.16, -h * 1.1]); c.fillStyle = css(pal.cloth[0]); c.fill();
    line(c, -w * 0.16, 0, -w * 0.15, -h * 1.1, pal.gold, 2); line(c, w * 0.16, 0, w * 0.15, -h * 1.1, pal.gold, 2);
    braid(c,-w*.148,-h*.52,w*.296,h*.17,'#efcf94a1');
    for(const k of [-1,1]) rosette(c,k*w*.125,-h*.78,h*.13,css(pal.gold),css(pal.oxblood));
  },
  throne(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal, st = E.st, rich = E.rich, cul = E.L.culture;
    const g = mixc(pal.woodD, pal.gold, clamp(rich * 1.2 - 0.2, 0, 1));
    const body = cul === 'empire' ? mixc(pal.stone, '#efe8da', 0.4) : cul === 'highland' ? pal.stone : pal.wood;
    shadow(c, 0, 0, w * 0.6, h * 0.05, 0.45);
    if (cul === 'steppe') { // low, wide cushioned seat with carpet back
      woven(c, -w * 0.62, -h * 0.98, w * 1.24, h * 0.62, [pal.cloth[3], pal.cloth[0], mulc(pal.cloth[1], 0.8), pal.cloth[2]], new RNG(p.seed));
      fillR(c, -w * 0.7, -h * 0.38, w * 1.4, h * 0.38, css(mulc(pal.wood, 0.6)));
      rrect(c, -w * 0.62, -h * 0.5, w * 1.24, h * 0.16, h * 0.05); c.fillStyle = css(pal.cloth[0]); c.fill();
      for (const s of [-1, 1]) { ell(c, s * w * 0.6, -h * 0.5, w * 0.12, h * 0.1); c.fillStyle = css(pal.cloth[1]); c.fill(); }
      return;
    }
    // back
    c.beginPath();
    const bt = -h;
    if (cul === 'west' || cul === 'north') { c.moveTo(-w * 0.42, -h * 0.4); c.lineTo(-w * 0.42, bt * 0.85); c.lineTo(0, bt * 1.08); c.lineTo(w * 0.42, bt * 0.85); c.lineTo(w * 0.42, -h * 0.4); }
    else if (cul === 'desert') { c.moveTo(-w * 0.45, -h * 0.4); c.lineTo(-w * 0.45, bt * 0.75); c.quadraticCurveTo(-w * 0.45, bt * 1.02, 0, bt * 1.08); c.quadraticCurveTo(w * 0.45, bt * 1.02, w * 0.45, bt * 0.75); c.lineTo(w * 0.45, -h * 0.4); }
    else { c.moveTo(-w * 0.42, -h * 0.4); c.lineTo(-w * 0.42, bt * 0.78); c.arc(0, bt * 0.78, w * 0.42, Math.PI, 0); c.lineTo(w * 0.42, -h * 0.4); }
    c.closePath(); c.fillStyle = css(mulc(body, 0.62)); c.fill(); c.strokeStyle = css(g); c.lineWidth = w * 0.05; c.stroke();
    // inset panel / cloth of the back
    rrect(c, -w * 0.3, bt * 0.82, w * 0.6, h * 0.36, w * 0.06); c.fillStyle = css(pal.cloth[0]); c.fill();
    emblem(c, 0, bt * 0.66, w * 0.22, (p.seed >>> 3) % 8, mixc(pal.gold, pal.vellum, 0.4));
    if (cul === 'north' || cul === 'forest') for (const s of [-1, 1]) { c.strokeStyle = css(mulc(pal.wood, 0.45)); c.lineWidth = w * 0.04; c.beginPath(); c.moveTo(s * w * 0.42, -h * 0.5); c.lineTo(s * w * 0.42, bt * 1.12); c.stroke(); ell(c, s * w * 0.42, bt * 1.16, w * 0.07, w * 0.09); c.fillStyle = css(g); c.fill(); }
    // seat & arms
    fillR(c, -w * 0.48, -h * 0.42, w * 0.96, h * 0.42, css(mulc(body, 0.5)));
    fillR(c, -w * 0.46, -h * 0.47, w * 0.92, h * 0.09, css(mixc(pal.cloth[0], '#fff', 0.1)));
    for (const s of [-1, 1]) { fillR(c, s * w * 0.5 - w * 0.07, -h * 0.62, w * 0.14, h * 0.62, css(mulc(body, 0.7))); ell(c, s * w * 0.5, -h * 0.63, w * 0.09, w * 0.05); c.fillStyle = css(g); c.fill(); }
    line(c, -w * 0.48, -h * 0.05, w * 0.48, -h * 0.05, css(g), w * 0.03);
    void st;
  },
  chair(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal;
    shadow(c, 0, 0, w * 0.6, h * 0.05, 0.4);
    rrect(c, -w * 0.38, -h, w * 0.76, h * 0.6, w * 0.1); c.fillStyle = css(mulc(pal.wood, 0.55)); c.fill(); c.strokeStyle = css(mixc(pal.woodD, pal.gold, E.rich)); c.lineWidth = w * 0.05; c.stroke();
    fillR(c, -w * 0.45, -h * 0.45, w * 0.9, h * 0.45, css(mulc(pal.wood, 0.45)));
    fillR(c, -w * 0.43, -h * 0.5, w * 0.86, h * 0.08, css(pal.cloth[1]));
  },
  brazier(c, p, E) {
    const w = p.w, h = p.h;
    shadow(c, 0, 0, w * 0.6, h * 0.06, 0.4);
    c.strokeStyle = '#26262a'; c.lineWidth = w * 0.06;
    c.beginPath(); c.moveTo(-w * 0.42, 0); c.lineTo(-w * 0.12, -h * 0.75); c.moveTo(w * 0.42, 0); c.lineTo(w * 0.12, -h * 0.75); c.moveTo(0, 0); c.lineTo(0, -h * 0.75); c.stroke();
    c.beginPath(); c.moveTo(-w * 0.5, -h * 0.9); c.quadraticCurveTo(0, -h * 0.62, w * 0.5, -h * 0.9); c.closePath();
    c.fillStyle = lg(c, 0, -h * 0.9, 0, -h * 0.7, [[0, '#4a4a4e'], [1, '#18181a']]); c.fill();
    ell(c, 0, -h * 0.9, w * 0.5, h * 0.05); c.fillStyle = '#3a1408'; c.fill();
    ell(c, 0, -h * 0.9, w * 0.4, h * 0.035); c.fillStyle = '#c8501a'; c.fill();
  },
  weaponRack(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal, r = new RNG(p.seed);
    if (!p.wall) shadow(c, 0, 0, w * 0.55, h * 0.06, 0.4);
    const wd=mulc(pal.wood,.73), scale=h/175;
    for(const side of [-1,1]) {
      const x=w*.45*side;
      plank(c,x-6,-h,12,h,wd,r,true);
      for(const y of [-h,-15]) {
        c.fillStyle=cylinderGrad(c,x-7,x+7,pal.iron); c.fillRect(x-7,y,14,15);
        stud(c,x,y+8,2);
      }
    }
    for(const y of [-h*.8,-h*.28,-h*.11]) {
      plank(c,-w*.5,y,w,13,wd,r);
      line(c,-w*.5,y+13,w*.5,y+13,'#261813',2);
      for(const side of [-1,1]) stud(c,w*.45*side,y+6,2.7);
    }
    // One of each plus two spare slots. Park the haft on the low
    // rail. Centre the shield between rails on a leather suspension.
    const kit=[0,1,2,3,r.int(0,2),r.int(0,3)];
    for(let i=5;i>0;i--) {
      const j=r.int(0,i);
      [kit[i],kit[j]]=[kit[j],kit[i]];
    }
    for(const [i,t] of kit.entries()) {
      const x=(i-2.5)*w*.15;
      if(t===3) {
        line(c,x,-h*.78,x,-h*.5,'#633824',5); stud(c,x,-h*.77,2.6);
        const ry=h*.216, rx=w*.074, cy=-h*.48;
        ell(c,x+2,cy+3,rx,ry); c.fillStyle='#190e106e'; c.fill();
        ell(c,x,cy,rx,ry); c.fillStyle=css(pal.cloth[i%4]); c.fill();
        rosette(c,x,cy,rx*.76,css(pal.goldHi,.85),css(pal.ink));
        for(const d of [-1,1]) rosette(c,x,cy+ry*.52,rx*.3,'#eed797ae','#413021');
        shieldIron(c,x,cy,rx,ry);
      } else {
        if(t===1) blade(c,x,-h*.8,scale,h*.00675);
        else polearm(c,x,-h*.092,scale,t===2);
        for(const y of [-h*.75,-h*.24]) {
          line(c,x-6,y+2,x+6,y+2,'#36211a',5);
          line(c,x-5,y,x+5,y,'#b78b54',1.5);
        }
      }
    }
  },
  bed(c, p, E) { // a rope bed with a straw tick, a wool blanket and a bolster; richer rooms get a canopy
    const w = p.w, h = p.h, pal = E.pal, wd = pal.wood, cc = pal.cloth, dir = p.flip ? -1 : 1;
    shadow(c, 0, 0, w * 0.55, h * 0.12, 0.45);
    if (E.rich > 0.45 && E.L.kind !== 'temple') { // posts and a canopy cloth in private rooms
      c.fillStyle = css(mulc(wd, 0.45)); for (const x of [-w * 0.47, w * 0.47]) c.fillRect(x - w * 0.015, -h * 1.9, w * 0.03, h * 1.9);
      poly(c, [-w * 0.5, -h * 1.92, w * 0.5, -h * 1.92, w * 0.46, -h * 1.7, -w * 0.46, -h * 1.7]); c.fillStyle = css(mulc(cc[0], 0.8)); c.fill();
      braid(c,-w*.46,-h*1.82,w*.92,h*.103,css(pal.goldHi));
      for(let i=-5;i<=5;i++) {
        const u=i*w*.082;
        c.beginPath(); c.moveTo(u-w*.041,-h*1.72); c.quadraticCurveTo(u,-h*1.51,u+w*.041,-h*1.72);
        c.fillStyle=cylinderGrad(c,u-w*.041,u+w*.041,cc[0],.14,.52); c.fill();
        stud(c,u,-h*1.63,2.5);
      }
      for (const sd of [-1, 1]) { c.beginPath(); c.moveTo(sd * w * 0.47, -h * 1.72); c.quadraticCurveTo(sd * w * 0.36, -h * 1.2, sd * w * 0.45, -h * 0.75); c.lineTo(sd * w * 0.49, -h * 0.75); c.lineTo(sd * w * 0.49, -h * 1.72); c.closePath(); c.fillStyle = css(mulc(cc[0], 0.65)); c.fill(); }
    }
    fillR(c, -w * 0.5, -h * 0.45, w, h * 0.45, css(mulc(wd, 0.42)));                         // frame
    const grain = new RNG(p.seed);
    plank(c,-w*.48,-h*.35,w*.96,h*.22,pal.woodD,grain);
    for(const s of [-1,1]) {
      const u=w*.456*s;
      if(E.rich>.45 && E.L.kind!=='temple') {
        line(c,u,-h*1.68,u,-h*.85,'#28130f33',w*.021);
        line(c,u-w*.034,-h*1.2,u+w*.03,-h*1.2,pal.gold,3);
        rosette(c,u,-h*1.18,h*.061);
      }
      stud(c,u,-h*.27,3);
    }
    for (const x of [-w * 0.48, w * 0.44]) fillR(c, x, -h * 0.5, w * 0.04, h * 0.5, css(mulc(wd, 0.35)));
    fillR(c, dir > 0 ? -w * 0.5 : w * 0.42, -h * 1.05, w * 0.08, h * 1.05, css(mulc(wd, 0.5))); // headboard
    rrect(c, -w * 0.46, -h * 0.72, w * 0.92, h * 0.3, h * 0.08); c.fillStyle = css(mixc('#d8c8a0', wd, 0.25)); c.fill();  // straw tick
    const bx = dir > 0 ? -w * 0.42 : w * 0.18;
    rrect(c, bx, -h * 0.86, w * 0.24, h * 0.2, h * 0.08); c.fillStyle = css('#e8dcc0'); c.fill();               // bolster
    c.fillStyle=ramp(c,0,-h*.86,0,-h*.66,'#ffecd4','#e2d4bf','#94765d'); c.fill();
    for(const t of [.035,.19]) line(c,bx+w*t,-h*.86,bx+w*t+2,-h*.67,'#93674e80',2);
    c.beginPath(); c.moveTo(-w * 0.2 * dir, -h * 0.74); c.quadraticCurveTo(0, -h * 0.84, w * 0.47 * dir, -h * 0.72); c.lineTo(w * 0.47 * dir, -h * 0.38); c.lineTo(-w * 0.2 * dir, -h * 0.38); c.closePath();
    c.fillStyle = lg(c, 0, -h * 0.8, 0, -h * 0.38, [[0, css(mixc(cc[1], '#ffffff', 0.1))], [1, css(mulc(cc[1], 0.7))]]); c.fill(); // blanket
    c.save(); c.clip();
    for(let i=0;i<8;i++) {
      const x=w*(.084*i-.2)*dir;
      c.fillStyle=ramp(c,x,0,x+w*.084*dir,0,'#2f171935','#fcdca416','#15090c4e');
      c.fillRect(x,-h*.84,w*.084*dir,h*.48);
    }
    braid(c,-w*.5,-h*.54,w,h*.105,css(pal.goldHi,.78));
    c.restore();
  },
  nightstand(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal;
    shadow(c, 0, 0, w * .66, h * .09, .5);
    for (const side of [-1, 1]) fillR(c, w * (side * .37 - .055), -h, w * .11, h, mulc(pal.wood, .65));
    fillR(c, -w * .4, -h, w * .8, h * .32, pal.wood);
    fillR(c, -w * .5, -h, w, h * .08, mulc(pal.wood, 1.4));
    rosette(c, 0, -h * .8, w * .13, css(pal.gold));
    fillR(c, -w * .4, -h * .25, w * .8, h * .05, pal.wood);
  },
  screen(c, p, E) { // a folding screen of three leaves: someone may be behind it
    const w = p.w, h = p.h, pal = E.pal, cc = pal.cloth, wd = pal.wood;
    shadow(c, 0, 0, w * 0.5, h * 0.05, 0.35);
    for (let i = 0; i < 3; i++) {
      const x0 = -w / 2 + i * w / 3, x1 = x0 + w / 3, k = i === 1 ? 0 : h * 0.04;
      poly(c, [x0, -h + k, x1, -h + (i === 1 ? h * 0.04 : 0), x1, 0, x0, -k * 0.5]);
      c.fillStyle = css(mulc(cc[i % 2 ? 2 : 3] || cc[0], i === 1 ? 0.95 : 0.72)); c.fill();
      c.strokeStyle = css(mulc(wd, 0.5)); c.lineWidth = Math.max(2, w * 0.02); c.stroke();
      c.strokeStyle = css(pal.gold, 0.45); c.lineWidth = 1.2;
      ell(c, (x0 + x1) / 2, -h * 0.6, w * 0.07, h * 0.12); c.stroke();
      rosette(c,(x0+x1)/2,-h*.6,w*.063,'#e6c58bbc','#653b24');
      for(const t of [.1,.9]) braid(c,x0+3,-h*t,w/3-6,8,'#dcbe87a8');
    }
  },
  chest(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal, r = new RNG(p.seed);
    shadow(c, 0, 0, w * 0.6, h * 0.12, 0.45);
    for (let i = 0; i < 3; i++) plank(c, -w / 2, -h * 0.7 + i * h * 0.233, w, h * 0.235, mulc(pal.wood, 0.55 + r.next() * 0.1), r);
    c.beginPath(); c.moveTo(-w / 2, -h * 0.7); c.quadraticCurveTo(0, -h * 1.12, w / 2, -h * 0.7); c.closePath(); c.fillStyle = css(mulc(pal.wood, 0.62)); c.fill();
    for(const x of [-w*.34,w*.34]) {
      c.fillStyle=cylinderGrad(c,x-w*.04,x+w*.04,pal.iron,.23);
      c.fillRect(x-w*.04,-h*.804,w*.08,h*.804);
      for(const t of [.13,.4,.74]) stud(c,x,-h*t,2.2);
    }
    fillR(c,-w/2,-h*.72,w,h*.05,'#2e2e30');
    rrect(c,-w*.065,-h*.75,w*.13,h*.24,2);
    c.fillStyle=ramp(c,0,-h*.75,0,-h*.51,'#ffe4a1','#956028','#b6914c'); c.fill();
    ell(c,0,-h*.66,w*.021,w*.021); c.fillStyle='#24100b'; c.fill();
    line(c,0,-h*.65,0,-h*.55,'#24100b',1.7);
  },
  crates(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal, r = new RNG(p.seed);
    shadow(c, 0, 0, w * 0.6, h * 0.12, 0.45);
    const crate = (x, y, s) => {
      const cw = w * 0.34 * s, chh = h * 0.5 * s;
      for(let k=0;k<4;k++) plank(c,x-cw/2,y-chh+k*chh/4,cw,chh/4,pal.wood,r);
      c.strokeStyle=css(pal.woodD); c.lineWidth=cw*.08; c.strokeRect(x-cw/2,y-chh,cw,chh);
      line(c,x-cw/2,y,x+cw/2,y-chh,pal.woodL,cw*.08);
      for(const d of [-1,1]) stud(c,x+d*cw*.45,y-chh*(.5+d*.45),2);
    };
    crate(-w*.25,0,1); crate(w*.12,0,1); crate(-w*.08,-h*.5,.9);
    for(let i=0;i<2;i++) {
      const x=w*(.32+i*.12);
      c.beginPath(); c.moveTo(x-w*.086,-1); c.bezierCurveTo(x-w*.14,-h*.21,x-w*.035,-h*.38,x-w*.04,-h*.42);
      c.lineTo(x+w*.04,-h*.42); c.quadraticCurveTo(x+w*.13,-h*.18,x+w*.084,-1); c.closePath();
      c.fillStyle=cylinderGrad(c,x-w*.09,x+w*.09,i?'#8a7a58':'#b8a078'); c.fill();
      line(c,x-w*.051,-h*.39,x+w*.05,-h*.39,'#5a4a30',2.5);
      line(c,x-w*.05,-h*.12,x-w*.02,-h*.34,'#66412761',1.7);
    }
    for(let i=0;i<5;i++) orchardFruit(c,w*(i*.053-.185),-h*.982,w*.027,r.pick(['#8a2a1a','#b8862a','#6a7a2a']));
  },
  stall(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal, r = new RNG(p.seed), c1 = C(p.c1), c2 = C(p.c2);
    const ct = -h * 0.42, g = p.goods;
    // counter
    fillR(c, -w * 0.5, ct, w, h * 0.42, css(mulc(pal.wood, 0.5)));
    for (let i = 0; i < 6; i++) line(c, -w * 0.5 + i * w / 6, ct, -w * 0.5 + i * w / 6, 0, css(mulc(pal.wood, 0.32)), 1.2);
    poly(c, [-w * 0.52, ct - h * 0.06, w * 0.52, ct - h * 0.06, w * 0.54, ct, -w * 0.54, ct]); c.fillStyle = css(mulc(pal.wood, 0.75)); c.fill();
    for (let i = 0; i < 6; i++) plank(c, -w / 2 + w * i / 6, ct, w / 6, -ct, mulc(pal.wood, .66 + .16 * r.next()), r, true);
    for (const y of [ct, -13]) plank(c, -w * .51, y, w * 1.02, 12, pal.wood, r);
    // A short woven runner drapes over the front boards.
    const left = -w * .32, band = w * .34;
    fillR(c, left + 5, ct + 4, band, -ct * .84, '#180e0da6');
    fillR(c, left, ct, band, -ct * .82, css(mixc(c1, '#7c201c', .64)));
    for (const y of [ct + 4, ct * .32]) braid(c, left, y, band, 8);
    for (let i = 0; i < 3; i++) rosette(c, left + (i + .5) * band / 3, ct * .60, 14, css(c2));
    for (let i = 0; i < band; i += 4) line(c, left + i, ct * .18, left + i + 1, ct * .18 + r.float(5, 12), '#d2ad74', 1.9);
    // Stock on the counter belongs to the same trade as the rack behind it.
    for(let i=0;i<4;i++) {
      const x=(i-1.5)*w*.232,y=ct-h*.018;
      shadow(c,x,y,w*.115,h*.04,.58);
      if(g==='pottery') {
        vessel(c,x,y,w*.13,h*(.21+r.next()*.14),i%2?pal.verdigris:'#a65f39',true);
      } else if(g==='rugs'||g==='cloth') {
        for(let j=0;j<2+i%2;j++) {
          const t=y-h*.061*(j+1), dye=pal.cloth[(i+j)%4];
          rrect(c,x-w*.108,t,w*.216,h*.064,4);
          c.fillStyle=ramp(c,x,t,x,t+h*.064,css(mixc(dye,pal.vellum,.34)),css(dye),css(mulc(dye,.45))); c.fill();
          braid(c,x-w*.087,t+2,w*.174,h*.029,'#ffeba3ad');
        }
      } else if(g==='arms') {
        if(i%2===0) {
          marketHelm(c,x,y,w*.19,h*.158,!i);
        } else {
          c.save(); c.translate(x-w*.06,y-3); c.rotate(-1.69);
          blade(c,0,0,w*.0021,w*.00148); c.restore();
        }
      } else {
        const hue=['#ac3923','#dc9232','#829241','#733a4e'][i];
        ell(c,x,y,w*.115,h*.038); c.fillStyle='#341b12'; c.fill();
        if(g==='fish') {
          for(let j=0;j<3;j++) {
            const fy=y-5-j*6;
            catchOfDay(c,x,fy,w*.203,(j-1)*.1);
          }
        } else if(g==='bread') {
          for(let j=-1;j<=1;j++) loaf(c,x+j*w*.051,y-(j?0:8),w*.066);
        } else if(g==='spice') {
          c.beginPath(); c.moveTo(x-w*.098,y); c.quadraticCurveTo(x,y-h*.24,x+w*.098,y);
          c.fillStyle=ramp(c,x-w*.08,y,x+w*.08,y,css(mixc(hue,'#ffe9a4',.28)),hue,css(mulc(hue,.48))); c.fill();
          c.save(); c.clip();
          for(let j=0;j<74;j++) fillR(c,x+w*r.float(-.09,.09),y-r.next()*h*.12,1.7,1.5,j%2?'#ffda9661':'#3512056a');
          c.restore();
        } else {
          for(let j=0;j<4;j++) for(let k=0;k<=j;k++)
            orchardFruit(c,x+(k-j*.5)*w*.049+r.float(-1,1),y-(3-j)*w*.037-2,w*.026,hue);
        }
        c.fillStyle=cylinderGrad(c,x-w*.11,x+w*.11,'#ab6530');
        c.beginPath(); c.moveTo(x-w*.115,y); c.quadraticCurveTo(x,y+h*.18,x+w*.115,y); c.fill();
        braid(c,x-w*.11,y,w*.22,5);
      }
    }
  },
  stallBack(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal, r = new RNG(p.seed), c1 = C(p.c1), c2 = C(p.c2);
    shadow(c, 0, 0, w * 0.56, h * 0.06, 0.45);
    const ct = -p.counterH * 0.42;
    // back wares rack
    fillR(c, -w * 0.44, -h * 0.82, w * 0.88, h * 0.82 + ct, css(mulc(pal.wood, 0.3)));
    // posts
    for (const x of [-w * 0.47, w * 0.47]) fillR(c, x - w * 0.015, -h * 0.98, w * 0.03, h * 0.98, css(mulc(pal.wood, 0.45)));
    // Each row has a wooden shelf. Keep the pottery at rest on its lower edge.
    for (const level of [.52, .785]) plank(c, -w * .455, -h * level, w * .91, 6, pal.wood, r);
    const g = p.goods;
    for (let i = 0; i < 7; i++) {
      const x = -w * 0.38 + i * w * 0.126, y = -h * 0.52;
      if (g === 'cloth' || g === 'rugs') {
        c.fillStyle=cylinderGrad(c,x-w*.05,x+w*.04,pal.cloth[i%4],.2,.62);
        c.fillRect(x-w*.05,-h*.8,w*.09,h*.34);
        for(const top of [.79,.51])braid(c,x-w*.05,-h*top,w*.09,h*.035,css(pal.goldHi,.83));
        for(let j=0;j<7;j++)line(c,x-w*.04+j*w*.012,-h*.46,x-w*.04+j*w*.012,-h*.44,css(pal.goldHi,.61),1);
      }
      else if (g === 'pottery') vessel(c,x,y,w*.09,h*(.18+.02*(i%3)),mixc('#a85a32','#c8a070',r.next()),true);
      else if (g === 'arms') {
        c.save(); c.translate(x,-h*.52); c.scale(1,-1);
        line(c,-10,0,-10,9,'#744324',4);line(c,10,0,10,9,'#744324',4);
        blade(c,0,0,w*.0029,h*.0028); c.restore();
      }
      else if (g === 'fish') {
        const fy = -h * .7 + (i % 2) * h * .1;
        line(c, x, -h * .785, x, fy, '#b99261', 1.1);
        catchOfDay(c,x+w*.012,fy+w*.034,w*.113,1.19);
      }
      else {
        const col=r.pick(['#8a2a1a','#b8862a','#6a7a2a','#a8642a','#5a2a3a']);
        if (g==='bread') loaf(c,x,y,w*.065);
        else if (g==='spice') vessel(c,x,y,w*.078,h*(.16+.04*(i%2)),col,true);
        else {
          const radius=w*.025;
          for(const d of [-1,1])orchardFruit(c,x+d*radius,y-radius,radius,col);
          orchardFruit(c,x,y-radius*2.66,radius,col);
        }
      }
    }
    c.fillStyle = ramp(c, 0, -h * .8, 0, ct, '#100b0cd9', '#25191700'); c.fillRect(-w * .47, -h * .8, w * .94, h * .8 + ct);
    // Alternating lengths of canvas: the middle of each panel sags between
    // seams under its own weight. Tie cords and tassels follow the seam.
    const at = -h, ab = -h * 0.8, n = 8;
    for (let i = 0; i < n; i++) {
      const x0 = -w * 0.56 + i * (w * 1.12 / n), x1 = x0 + w * 1.12 / n;
      const mid=(x0+x1)*.5, dx=w*.03;
      const dye=i%2?c2:c1;
      c.beginPath(); c.moveTo(x0+dx,at); c.quadraticCurveTo(mid+dx,at+h*.025,x1+dx,at);
      c.lineTo(x1,ab); c.lineTo(x0,ab); c.closePath();
      c.fillStyle=css(dye); c.fill();
      c.save(); c.clip();
      for(let j=0;j<5;j++) {
        const u=x0+(x1-x0)*j*.2;
        poly(c,[u+dx,at,u+4+dx,at,u+w*.016,ab,u,ab]);
        c.fillStyle=j%2?'#190b1020':'#ffeda11c'; c.fill();
      }
      c.fillStyle=ramp(c,x0,ab,x1,ab,'#29162060','#ffebad22','#29162050');
      c.fillRect(x0,at,w*.21,ab-at);
      c.restore();
      line(c,x0+dx,at,x0,ab,'#3d23217f',2.1);
      for(let v=0;v<6;v++) {
        const u=x0+dx*(1-v/6),y=at+(ab-at)*v/6;
        line(c,u-1,y+2,u+2,y+3,'#ffdc9b8b',1.5);
      }
      c.fillStyle=css(mulc(dye,.81));
      c.beginPath(); c.moveTo(x0, ab); c.quadraticCurveTo((x0 + x1) / 2, ab + h * 0.07, x1, ab); c.closePath(); c.fill();
      c.strokeStyle = '#e8bb72'; c.lineWidth = 1.8; c.stroke();
      rosette(c, (x0 + x1) / 2, ab - 9, 6, i % 2 ? '#8e452b' : '#efbf68');
      line(c, x1, ab, x1, ab + 12, '#7c421f', 1.6);
      ell(c, x1, ab + 12, 2.5, 4); c.fillStyle = '#ce8d35'; c.fill();
      for(let j=-2;j<=2;j++)line(c,x1,ab+14,x1+j*2,ab+22-Math.abs(j),'#d69b55',1.65);
    }
    line(c, -w * 0.56, ab, w * 0.56, ab, css(mulc(c1, 0.5), 0.5), 1);
    c.fillStyle = ramp(c,0,at,0,ab,'#2f162236','#ffebba3a','#2113224a');
    poly(c, [-w * 0.53, at, w * 0.59, at, w * 0.56, ab, -w * 0.56, ab]); c.fill();
    line(c,-w*.53,at,w*.59,at,pal.woodD,4);
  },
  well(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal, r = new RNG(p.seed);
    shadow(c, 0, 0, w * 0.6, h * 0.08, 0.45);
    if (p.fountain) {
      const sc = mixc(pal.stone, '#efe8da', 0.35);
      ell(c, 0, -h * 0.12, w * 0.5, h * 0.1); c.fillStyle = css(mulc(sc, 0.7)); c.fill();
      fillR(c, -w * 0.5, -h * 0.32, w, h * 0.2, css(mulc(sc, 0.8)));
      ell(c, 0, -h * 0.32, w * 0.5, h * 0.1); c.fillStyle = css(sc); c.fill();
      ell(c, 0, -h * 0.32, w * 0.44, h * 0.075); c.fillStyle = css(mixc(pal.azure, '#9ab8c0', 0.5)); c.fill();
      fillR(c, -w * 0.06, -h * 0.8, w * 0.12, h * 0.5, css(mulc(sc, 0.85)));
      ell(c, 0, -h * 0.8, w * 0.22, h * 0.05); c.fillStyle = css(sc); c.fill();
      if (E.L.culture === 'desert') { for (let i = 0; i < 8; i++) fillR(c, -w * 0.5 + i * w / 8, -h * 0.3, w / 16, h * 0.16, css(i % 2 ? pal.verdigris : pal.cloth[0], 0.8)); }
      return;
    }
    const sc = pal.stone;
    fillR(c, -w * 0.42, -h * 0.38, w * 0.84, h * 0.38, css(mulc(sc, 0.75)));
    for(let j=0;j<4;j++) {
      const y=-h*.095*(j+1);
      let x=-w*.42;
      while(x<w*.42-2) {
        const bw=Math.min(w*.42-x,14+r.next()*16);
        fillR(c,x+1,y,bw-1,h*.095-1,mulc(sc,.72+r.next()*.31));
        line(c,x+1,y+1,x+bw,y+1,'#f3e9d255',1.5);
        x+=bw;
      }
    }
    c.fillStyle=ramp(c,-w*.42,0,w*.42,0,'#44241c6a','#f6d59513','#37231f94'); c.fillRect(-w*.42,-h*.38,w*.84,h*.38);
    ell(c,0,-h*.38,w*.43,h*.07); c.fillStyle=css(pal.stoneL); c.fill();
    ell(c,0,-h*.38,w*.33,h*.05); c.fillStyle=ramp(c,0,-h*.43,0,-h*.33,'#130f0b','#31403c','#17191e'); c.fill();
    line(c,-w*.21,-h*.36,-w*.08,-h*.36,'#ccdecf5e',1);
    for(const d of [-1,1]) {
      const x=w*.36*d;
      plank(c,x-w*.03,-h*.98,w*.06,h*.62,pal.wood,r,true);
      line(c,x,-h*.8,x*.65,-h*.92,pal.woodD,6);
      stud(c,x,-h*.82,2);
    }
    c.save(); c.scale(w/160,h/200);
    poly(c,[-84,-180,0,-224,84,-180]); c.fillStyle=ramp(c,0,-224,0,-180,'#ad6b39','#673c27','#39231a'); c.fill();
    c.save(); c.clip();
    for(let j=0;j<5;j++) {
      const y=-224+j*9;
      for(let x=-88+(j%2)*6;x<84;x+=13) {
        fillR(c,x,y,12,8,css(mixc(pal.woodL,pal.woodD,r.next()),.66));
        line(c,x,y+7,x+11,y+7,'#e6af7447',1);
      }
    }
    c.restore();
    for(const d of [-1,1]) {
      line(c,0,-224,d*84,-180,pal.woodD,6); line(c,0,-226,d*84,-182,pal.woodL,2);
    }
    plank(c,-83,-183,166,7,pal.woodD,r);
    plank(c,-69,-154,138,8,pal.wood,r);
    line(c,-68,-150,-68,-126,pal.iron,4); line(c,-69,-126,-80,-126,pal.woodD,6);
    for(let j=-5;j<=5;j++) line(c,j*2,-156,j*2+2,-144,j%2?'#8c5f32':'#d0a663',2);
    line(c,8,-150,8,-119,'#b98555',2);
    c.beginPath(); c.arc(8,-110,10,Math.PI,TAU); c.strokeStyle='#393330'; c.lineWidth=2; c.stroke();
    poly(c,[-3,-110,19,-110,17,-92,-1,-92]); c.fillStyle=cylinderGrad(c,-3,19,pal.wood); c.fill();
    for(const j of [-109,-95]) line(c,-2,j,18,j,'#312622',2);
    c.restore();
  },
  gate(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal, st = E.st;
    const col = st.wall === 'marble' ? mixc(pal.stone, '#efe8da', 0.3) : st.wall === 'arches' ? pal.plaster : pal.stone;
    for (const s of [-1, 1]) { fillR(c, s * w * 0.36 - w * 0.16, -h * 1.15, w * 0.32, h * 1.15, css(mulc(col, 0.78))); for (let i = 0; i < 3; i++) fillR(c, s * w * 0.36 - w * 0.16 + i * w * 0.12, -h * 1.24, w * 0.08, h * 0.09, css(mulc(col, 0.78))); }
    fillR(c, -w * 0.25, -h * 0.95, w * 0.5, h * 0.95, css(mulc(col, 0.85)));
    c.fillStyle=ramp(c,-w*.2,0,w*.2,0,'#100e185e','#fff0cd14','#100e186d');
    c.fillRect(-w*.2,-h*.95,w*.4,h*.95);
    for(let j=0;j<6;j++) {
      const y=h*(-.95+j/15);
      line(c,-w*.2,y,w*.2,y,'#3d30264d',1.3);
      for(let k=1;k<5;k++) {
        const x=w*(-.2+.08*k+(j%2)*.04);
        line(c,x,y,x,y+h/15,'#37292147',1.15);
      }
    }
    fillR(c,-w*.2,-h*.96,w*.4,8,'#47332299');
    line(c,-w*.2,-h*.96,w*.2,-h*.96,'#f8ddacbb',2.4);
    for (const s of [-1, 1]) {
      const x = w * s * .36;
      for(let i=-1;i<=1;i++) {
        const u=x+w*(i*.12-.04);
        c.fillStyle = ramp(c,u,0,u+w*.08,0,'#ffe7c653','#17141d25','#21141383');
        c.fillRect(u,-h*1.24,w*.08,h*.09);
        line(c,u,-h*1.24,u+w*.08,-h*1.24,'#efd3abac',1.8);
      }
      c.fillStyle = ramp(c, x - w * .16, 0, x + w * .16, 0, '#ffe4af37', '#20121a22', '#150e1b98');
      c.fillRect(x - w * .16, -1.15 * h, w * .32, 1.15 * h);
      for (let j = 1; j <= 17; j++) {
        line(c, x - w * .16, -h * j / 15, x + w * .16, -h * j / 15, '#38251955', 1);
        for (let k = -1; k < 2; k++) {
          const u = x + (k + .48 * (j % 2)) * w * .092;
          line(c, u, -h * j / 15, u, -h * (j-1) / 15, '#36211d66', .9);
        }
      }
      for (const v of [.81, 1.12]) {
        fillR(c, x - w * .17, -v*h, w * .34, 8, '#332018ac');
        fillR(c, x - w * .17, -v*h, w * .34, 2, '#f7d9a8b0');
      }
      for (let j = -1; j <= 1; j++) fillR(c, x + j*w*.087 - 3, -h*1.03, 6, h*.12, '#1c1919');
      fillR(c, x - w * .068, -h * .78, w * .136, h * .28, css(pal.cloth[0]));
      braid(c, x - w * .068, -h * .55, w * .136, 7);
      rosette(c, x, -h * .68, w * .055);
    }
    c.lineWidth = 14; c.strokeStyle = '#c6b590';
    c.beginPath(); c.arc(0, -h * .5, w * .2, Math.PI, TAU); c.stroke();
    c.beginPath(); c.moveTo(-w * 0.18, 0); c.lineTo(-w * 0.18, -h * 0.5); c.arc(0, -h * 0.5, w * 0.18, Math.PI, 0); c.lineTo(w * 0.18, 0); c.closePath();
    c.fillStyle = '#1a140e'; c.fill();
    c.save(); c.clip(); c.strokeStyle = '#3a3a3c'; c.lineWidth = 2.4; for (let x = -w * 0.18; x < w * 0.2; x += w * 0.06) line(c, x, -h, x, -h * 0.35, '#3a3a3c', 2.4); for (let y = -h * 0.7; y < -h * 0.35; y += h * 0.1) line(c, -w * 0.2, y, w * 0.2, y, '#3a3a3c', 2); c.restore();
    line(c,0,-h*.92,0,-h*1.104,pal.woodD,3);
    line(c,-w*.078,-h*1.08,w*.078,-h*1.08,pal.woodD,3.4);
    stud(c,0,-h*1.104,3);
    poly(c,[-w*.06,-h*1.08,w*.06,-h*1.08,w*.06,-h*.91,0,-h*.874,-w*.06,-h*.91]);
    c.fillStyle=cylinderGrad(c,-w*.06,w*.06,pal.cloth[2],.14,.68); c.fill();
    rosette(c,0,-h*.998,w*.047);
    braid(c,-w*.06,-h*.935,w*.12,h*.023);
  },
  arenaGate(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal, r = new RNG(p.seed);
    fillR(c, -w * 0.58, -h * 1.05, w * 1.16, h * 1.05, css(mulc(pal.stone, 0.7)));
    c.beginPath(); c.moveTo(-w * 0.42, 0); c.lineTo(-w * 0.42, -h * 0.6); c.arc(0, -h * 0.6, w * 0.42, Math.PI, 0); c.lineTo(w * 0.42, 0); c.closePath(); c.save(); c.clip();
    for (let i = 0; i < 6; i++) plank(c, -w * 0.42 + i * w * 0.14, -h * 1.05, w * 0.14 + 0.5, h * 1.05, mulc(pal.wood, 0.5 + r.next() * 0.1), r, true);
    for(const yy of [.25,.6]) {
      fillR(c,-w*.42,-h*yy-4,w*.84,8,'#2c2c2e');
      for(let j=-4;j<=4;j++) if(j) stud(c,j*w*.09,-h*yy,2);
    }
    line(c, 0, 0, 0, -h * 1.05, 'rgba(0,0,0,0.5)', 3); c.restore();
    emblem(c, 0, -h * 0.92, w * 0.09, 6, pal.gold);
  },
  loge(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal, c1 = C(p.c1), c2 = C(p.c2);
    fillR(c, -w * 0.5, -h * 0.28, w, h * 0.28 + 30, css(mulc(pal.stone, 0.72)));
    for(let i=0;i<8;i++) {
      const x=(i-3.5)*w/8;
      c.fillStyle=cylinderGrad(c,x-w*.053,x+w*.053,i%2?c2:c1,.18,.56);
      c.fillRect(x-w*.053,-h*.28,w*.106,h*.28);
      rosette(c,x,-h*.1,8,'#ecd097b0','#46281e');
    }
    braid(c,-w*.5,-h*.3,w,10);
    for(const s of [-1,1]) {
      const x=s*w*.46;
      c.fillStyle=cylinderGrad(c,x-5,x+5,pal.wood);
      c.fillRect(x-5,-h,10,h*.72);
      line(c,x,-h*.66,x*.8,-h*.9,pal.woodD,6);
    }
    for(let i=0;i<7;i++) {
      const dx=w*1.1/7, x=-w*.55+i*dx;
      poly(c,[x,-h*1.05,x+dx,-h*1.05,x+dx,-h*.88,x+dx*.5,-h*.82,x,-h*.88]);
      c.fillStyle=cylinderGrad(c,x,x+dx,i%2?c1:c2,.21,.66); c.fill();
      c.strokeStyle=css(pal.gold); c.lineWidth=1.3; c.stroke();
      rosette(c,x+dx*.5,-h*.93,dx*.12,css(pal.goldHi),'#663b26');
    }
    braid(c,-w*.55,-h*1.06,w*1.1,9);
  },
  dummy(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal;
    shadow(c, 0, 0, w * 0.6, h * 0.04, 0.4);
    const r=new RNG(p.seed);
    plank(c,-w*.06,-h,w*.12,h,pal.wood,r,true);
    plank(c,-w*.5,-h*.75,w,w*.12,pal.wood,r);
    for(const [y,rx,ry] of [[-.615,w*.31,h*.218],[-.897,w*.2,w*.224]]) {
      ell(c,0,y*h,rx,ry); c.fillStyle=cylinderGrad(c,-rx,rx,pal.straw,.29,.54); c.fill();
      c.save(); c.clip();
      for(let j=0;j<170;j++) {
        const x=rx*r.float(-1,1), ty=h*y+ry*r.float(-1,1);
        line(c,x,ty,x+r.float(-2,2),ty+10,j%2?'#68411d65':'#ffefae68',.86);
      }
      for(let j=-1;j<=1;j++) line(c,-rx,h*y+j*ry*.5,rx,h*y+j*ry*.5+3,'#674223',1.7);
      c.restore();
    }
    for(const [radius,colour] of [[.205,'#802a1e'],[.13,'#d7af74'],[.063,'#6f281a']]) {
      ell(c,0,-h*.65,w*radius,w*radius); c.fillStyle=colour; c.fill();
    }
  },
  forge(c, p, E) {
    const w = p.w, pal = E.pal, r = new RNG(p.seed);
    const col = mixc(pal.stone, '#8a5a42', 0.35);
    shadow(c, 0, 0, w * 0.65, 14, 0.45);
    // Blackened fireback and the side cheeks carrying the iron hood.
    c.fillStyle = ramp(c,0,-175,0,-110,'#191414','#3d211c','#b25025');
    c.fillRect(-w*.46,-175,w*.92,65);
    for(const s of [-1,1]){
      const u=s*w*.415;
      for(let j=0;j<4;j++) {
        const v=-175+16*j;
        c.fillStyle=cylinderGrad(c,u-17,u+17,mulc(col,.69),.13,.62);
        c.fillRect(u-17,v,34,15);
        line(c,u-17*s,v,u-17*s,v+14,'#f8894880',2);
      }
    }
    // hood & chimney
    poly(c, [-w * 0.18, -p.h, w * 0.18, -p.h, w * 0.2, -300, w * 0.52, -175, -w * 0.52, -175, -w * 0.2, -300]);
    c.fillStyle = lg(c, 0, -p.h, 0, -175, [[0, css(mulc(col, 0.4))], [1, css(mulc(col, 0.75))]]); c.fill();
    c.save(); c.clip();
    for(let y=-190,j=0;y>-p.h;y-=22,j++) {
      line(c,-w*.5,y,w*.5,y,css(mulc(col,.28),.6),1.4);
      for(let x=-w*.58+j%2*21;x<w*.5;x+=42) {
        fillR(c,x,y-21,41,20,css(j%2?'#130e0c':'#e5bd8b',r.next()*.09));
        line(c,x,y-22,x,y,'#130e0c63',1.2);
      }
    }
    c.fillStyle=ramp(c,-w*.44,0,w*.44,0,'#150a0870','#ffdda02d','#100b0875');
    c.fillRect(-w*.54,-p.h,w*1.08,p.h);
    c.restore();
    for (const [v,span] of [[-310,.215],[-182,.54]]) {
      c.fillStyle=ramp(c,0,v,0,v+15,'#8b8373','#3c3937','#1e1717','#746050');
      c.fillRect(-w*span,v,w*span*2,15);
      for(let i=-3;i<=3;i++) stud(c,w*span*i*.29,v+7.5,3);
    }
    for(const s of [-1,1]) {
      line(c,s*w*.167,-296,s*w*.451,-182,'#292224',10);
      line(c,s*w*.167,-296,s*w*.451,-182,'#9d886866',4);
      for(const t of [.1,.5,.9]) stud(c,s*w*(.167+t*.284),-296+t*114,3);
    }
    // Crossed hammers in a cast bronze seal.
    ell(c,0,-235,40,40); c.fillStyle=ramp(c,-26,-268,27,-200,'#dba964','#694329','#b57844'); c.fill();
    ell(c,0,-235,35,35); c.fillStyle=ramp(c,-20,-265,24,-210,'#251821','#412d29','#5f3727'); c.fill();
    ell(c,0,-235,31,31); c.strokeStyle='#fbc17568'; c.lineWidth=1; c.stroke();
    for(let j=0;j<8;j++) stud(c,37*Math.cos(j*TAU/8),-235+37*Math.sin(j*TAU/8),1.8);
    for(const s of [-1,1]) {
      c.save(); c.translate(0,-235); c.rotate(s*.76);
      line(c,0,-18,0,26,'#26181b',6);
      fillR(c,-2,-18,4,44,ramp(c,-2,0,2,0,'#8d5535','#ffd080','#93603a'));
      for(let j=0;j<3;j++) line(c,-2.7,18+j*3,2.7,17+j*3,'#9d6541',1.5);
      poly(c,[-13,-25,-6,-23,3,-24,12,-21,13,-17,4,-15,-4,-16,-13,-14]);
      c.fillStyle=ramp(c,0,-25,0,-14,'#ffe6ad','#ab7145','#efb765','#855533'); c.fill();
      line(c,-12,-25,-12,-14,'#ffe0a1',1.7);
      stud(c,0,-19.5,2);
      c.restore();
    }
    // hearth block
    fillR(c, -w * 0.48, -108, w * 0.96, 108, css(mulc(col, 0.75)));
    for (let y = 0; y > -108; y -= 18) { let x = -w * 0.48 + ((y / 18) % 2 ? 0 : 14); while (x < w * 0.48) { const bw = 26 + r.next() * 6; fillR(c, x + 1, y - 17, Math.min(bw, w * 0.48 - x) - 2, 16, css(mulc(col, 0.6 + r.next() * 0.3))); x += bw; } }
    fillR(c, -w * 0.5, -114, w, 12, css(mulc(col, 0.95)));
    rrect(c, -w * 0.34, -104, w * 0.68, 50, 8); c.fillStyle = '#120806'; c.fill();
    for (let i=0;i<130;i++) {
      const u=(r.next()-.5)*w*.66,v=-61-r.next()*16;
      ell(c,u,v,r.float(2,9),r.float(1,5),r.next());
      c.fillStyle=i%5?'#3d211a':'#cc4b18'; c.fill();
    }
    for(const s of [-1,1]) {
      c.beginPath(); c.arc(s*w*.34,-149,10,-.45,Math.PI+.45);
      c.strokeStyle='#9b8374'; c.lineWidth=4; c.stroke();
      for (const a of [-1,1]) stud(c,s*w*.34+a*10,-154,3);
    }
  },
  anvil(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal;
    shadow(c, 0, 0, w * 0.6, h * 0.12, 0.5);
    for(let j=-2;j<=2;j++)plank(c,(j-.5)*w*.1,-h*.55,w*.098,h*.55,mulc(pal.wood,.64-.08*Math.abs(j)),new RNG(77+j),true);
    fillR(c,-w*.25,-h*.55,w*.5,h*.55,ramp(c,-w*.25,0,w*.25,0,'#180d0c7c','#fbae512a','#160e1175'));
    for(const level of [.42,.1]){
      fillR(c,-w*.255,-h*level,w*.51,6,ramp(c,-w*.25,0,w*.25,0,'#342426','#8d6d53','#4d4140','#201a1c'));
      line(c,-w*.25,1-h*level,w*.25,1-h*level,'#ffcc985e',1);
      for(const j of [-1,0,1]) stud(c,j*w*.19,3-h*level,1.75);
    }
    ell(c, 0, -h * 0.55, w * 0.25, h * 0.05); c.fillStyle = css(mulc(pal.wood, 0.83)); c.fill();
    ell(c, 0, -h * 0.545, w * 0.2, h * 0.032); c.fillStyle = '#211519a6'; c.fill();
    // Flared waist and a broad foot seated on the stump. The hot billet
    // and the strike solver share the unchanged top plane at -.86 h.
    c.beginPath(); c.moveTo(-w*.18,-h*.54);
    c.bezierCurveTo(-w*.18,-h*.61,-w*.046,-h*.61,-w*.126,-h*.75);
    c.lineTo(w*.126,-h*.75);
    c.bezierCurveTo(w*.046,-h*.61,w*.18,-h*.61,w*.18,-h*.54);
    c.closePath(); c.fillStyle=ramp(c,-w*.14,0,w*.15,0,'#694740','#424045','#222128','#5d5956'); c.fill();
    fillR(c,-w*.18,-h*.57,w*.36,h*.04,ramp(c,0,-h*.57,0,-h*.53,'#7c7469','#252227','#131116'));
    for(const d of [-1,1]) {
      line(c,d*w*.15,-h*.58,d*w*.17,-h*.4,'#443939',4);
      line(c,d*w*.15,-h*.58,d*w*.17,-h*.4,'#a68a6a',1.2);
      stud(c,d*w*.17,3-h*.42,2.15);
    }
    c.beginPath(); c.moveTo(-w * 0.3, -h * 0.86); c.lineTo(w * 0.3, -h * 0.86); c.quadraticCurveTo(w * 0.44, -h * 0.86, w * 0.52, -h * 0.82); c.quadraticCurveTo(w * 0.4, -h * 0.74, w * 0.22, -h * 0.72); c.lineTo(-w * 0.26, -h * 0.72); c.closePath();
    c.fillStyle = lg(c, 0, -h * 0.86, 0, -h * 0.72, [[0, '#6a6e72'], [0.3, '#3a3c40'], [1, '#1e1e22']]); c.fill();
    c.save(); c.clip();
    line(c, -w * 0.28, -h * 0.86, w * 0.3, -h * 0.86, '#9aa0a4', h * 0.03);
    fillR(c,-w*.3,-h*.86,w*.8,h*.14,ramp(c,-w*.3,0,w*.5,0,'#662e1700','#ff8e3861','#ffad5800','#d8d3ca25'));
    line(c,w*.26,-h*.85,w*.5,-h*.806,'#e1e0d382',1.4);
    for(let j=0;j<20;j++){
      const u=w*(hash01(p.seed,j)*.54-.27), v=-h*(.765+.086*hash01(p.seed,30+j));
      line(c,u,v,u+2,v-1.4,j%3 ? '#19151f59' : '#ffedcc5a',.65);
    }
    c.restore();
  },
  quench(c, p, E) {
    const w = p.w, h = p.h, wd = E.pal.wood;
    shadow(c, 0, 0, w * 0.6, h * 0.1, 0.45);
    c.fillStyle = cylinderGrad(c, -w / 2, w / 2, wd); c.fillRect(-w * 0.45, -h * 0.85, w * 0.9, h * 0.85);
    for(let i=-3;i<=3;i++)line(c,w*i*.12,-h*.83,w*i*.12,0,'#25150c61',1.3);
    for (const t of [0.15, 0.7]) line(c, -w * 0.45, -h * t, w * 0.45, -h * t, '#2e2e30', h * 0.04);
    ell(c, 0, -h * 0.85, w * 0.45, h * 0.1); c.fillStyle = css(mulc(wd, 0.4)); c.fill();
    ell(c, 0, -h * 0.84, w * 0.38, h * 0.07); c.fillStyle = '#1e2a2c'; c.fill();
    ell(c,0,-h*.83,w*.28,h*.034); c.strokeStyle='#89b8c2b0'; c.lineWidth=1; c.stroke();
    for(const i of [-2,-1,1,2]) for(const t of [.15,.7])stud(c,w*i*.18,-h*t,1.5);
    line(c, w * 0.1, -h * 0.84, w * 0.35, -h * 1.3, '#2a2a2c', w * 0.04); line(c, w * 0.16, -h * 0.84, w * 0.38, -h * 1.28, '#2a2a2c', w * 0.04);
  },
  grindstone(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal;
    shadow(c, 0, 0, w * 0.55, h * 0.08, 0.4);
    fillR(c, -w * 0.4, -h * 0.4, w * 0.08, h * 0.4, css(mulc(pal.wood, 0.45))); fillR(c, w * 0.32, -h * 0.4, w * 0.08, h * 0.4, css(mulc(pal.wood, 0.45)));
    fillR(c, -w * 0.45, -h * 0.46, w * 0.9, h * 0.08, css(mulc(pal.wood, 0.55)));
    const cx=w*.3,cy=-h*.66;
    for(const s of [-1,1]){
      line(c,0,cy,s*.38*w,-h*.39,pal.woodD,w*.062);
      stud(c,s*.36*w,-h*.42,3.3);
    }
    ell(c,4,cy+1,cx,h*.3); c.fillStyle=css(pal.stoneD); c.fill();
    ell(c,0,cy,cx,h*.3); c.fillStyle=ramp(c,-cx,cy-cx,cx,cy+cx,'#dacdb3','#a09889','#54514e'); c.fill();
    for(let k=1;k<=7;k++) {
      ell(c,0,cy,cx*k/7,h*.3*k/7); c.strokeStyle='#3c37314c'; c.lineWidth=1; c.stroke();
    }
    line(c,0,cy,cx,-h*.9,'#3a3a3c',w*.039); stud(c,0,cy,w*.06); stud(c,cx,-h*.9,w*.039);
  },
  doorwayFrame(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal;
    const wd = mulc(pal.wood, 0.5);
    fillR(c, -w / 2, -h, w * 0.08, h, css(wd)); fillR(c, w / 2 - w * 0.08, -h, w * 0.08, h, css(wd));
    fillR(c, -w / 2 - 10, -h - 10, w + 20, 34, css(mulc(wd, 0.9)));
    line(c, -w / 2, -h, -w / 2 + w * 0.2, -h + 24 + w * 0.2, css(wd), 10); line(c, w / 2, -h, w / 2 - w * 0.2, -h + 24 + w * 0.2, css(wd), 10);
    fillR(c, -w / 2, -6, w, 6, css(mulc(wd, 0.7)));
  },
  hut(c, p, E) { drawHut(c, p, E); },
  haystack(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal, r = new RNG(p.seed);
    shadow(c, 0, 0, w * 0.6, h * 0.1, 0.45);
    c.beginPath(); c.moveTo(-w * 0.5, 0); c.quadraticCurveTo(-w * 0.55, -h * 0.9, 0, -h); c.quadraticCurveTo(w * 0.55, -h * 0.9, w * 0.5, 0); c.closePath();
    c.fillStyle = lg(c, 0, -h, 0, 0, [[0, css(mixc(pal.straw, '#fff0c0', 0.2))], [1, css(mulc(pal.straw, 0.6))]]); c.fill();
    c.save(); c.clip();
    c.fillStyle=ramp(c,-w*.5,0,w*.5,0,'#6844284f','#ffd9941a','#50220f8f'); c.fillRect(-w*.5,-h,w,h);
    for(let i=0;i<560;i++) {
      const x=r.float(-.5,.5)*w,y=-r.next()*h;
      line(c,x,y,x+x*.18+r.float(-4,4),y+10+r.next()*14,i%2?'#fce4a65e':'#5a341c5e',r.float(.7,1.9));
    }
    c.restore();
    if (E.L.season === 'winter') { c.beginPath(); c.moveTo(-w * 0.36, -h * 0.65); c.quadraticCurveTo(0, -h * 1.12, w * 0.36, -h * 0.65); c.quadraticCurveTo(0, -h * 0.78, -w * 0.36, -h * 0.65); c.fillStyle = 'rgba(236,240,244,0.92)'; c.fill(); }
  },
  cart(c, p, E) {
    const {w,h}=p, pal=E.pal, r=new RNG(p.seed);
    c.save(); c.scale(p.flip?-1:1,1);
    // Mirror the body with the shaft. Both tread and iron shoe meet y=0.
    shadow(c,0,0,w*.56,h*.097,.48);
    shadow(c,w*.59,0,w*.13,h*.034,.66);
    line(c,w*.22,-h*.39,w*.615,-h*.027,pal.woodD,h*.055);
    line(c,w*.22,-h*.41,w*.615,-h*.047,pal.woodL,h*.011);
    poly(c,[w*.566,-h*.046,w*.583,-h*.083,w*.63,-h*.043,w*.63,0,w*.599,0]);
    c.fillStyle=ramp(c,0,-h*.079,0,0,'#8e8a76','#584539','#332827'); c.fill();
    stud(c,w*.607,-h*.031,h*.012);
    const dyes=['#943324','#b67d29','#6d7824','#bb9844','#792c21'];
    for (let row=2;row>=0;row--) for(let i=0;i<11-row;i++) {
      const x=w*((i+row*.5-5)*.065-.03),y=-h*(.663+row*.071+r.next()*.01);
      c.save(); c.translate(x,y); c.rotate(r.float(-.86,.86));
      orchardFruit(c,0,0,w*r.float(.032,.037),r.pick(dyes)); c.restore();
    }
    for(let i=0;i<4;i++) plank(c,-w*.419,-h*(.65-.08*i),w*.78,h*.075,mulc(pal.wood,.6+i*.045),r);
    plank(c,-w*.43,-h*.65,w*.8,h*.055,pal.wood,r);
    for(const x of [-w*.39,w*.31]) {
      plank(c,x,-h*.66,w*.04,h*.36,pal.wood,r,true);
      for(const y of [-.63,-.36])stud(c,x+w*.02,h*y,h*.017);
    }
    const axle=-w*.1,cy=-h*.25;
    for(const d of [-1,1]) line(c,axle+d*w*.08,-h*.345,axle,cy,pal.woodD,h*.056);
    shadow(c,axle,0,h*.24,h*.037,.68);
    for(let i=0;i<12;i++) {
      const a=i/12*TAU,u=Math.cos(a)*h*.22,v=Math.sin(a)*h*.22;
      line(c,axle,cy,axle+u,cy+v,pal.woodDD,h*.033);
      line(c,axle,cy-1,axle+u,cy+v-1,'#d2a76392',1.1);
    }
    for(const [radius,thickness,colour] of [[.222,.056,'#2b211e'],[.22,.04,pal.wood],[.232,.006,pal.woodL]]) {
      ell(c,axle,cy,h*radius,h*radius);
      c.strokeStyle=css(colour); c.lineWidth=thickness*h; c.stroke();
    }
    for(let j=0;j<6;j++)stud(c,axle+h*.22*Math.cos(j*TAU/6),cy+h*.22*Math.sin(j*TAU/6),h*.011);
    stud(c,axle,cy,h*.061); stud(c,axle,cy,h*.03); c.restore();
  },
  fence(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal, r = new RNG(p.seed);
    const n = Math.max(3, Math.round(w / (h * 0.9)));
    shadow(c,0,0,w*.58,h*.14,.35);
    for(let i=0;i<n;i++){
      const x0=w*(i/n-.5), x1=x0+w/n;
      const y0=-h*(i%2?.71:.34),y1=-h*(i%2?.34:.71);
      line(c,x0,y0,x1,y1,pal.woodD,h*.079);
      line(c,x0,y0-1.8,x1,y1-1.8,'#c3935d69',1.4);
    }
    for(let i=0;i<=n;i++) {
      const x=w*(i/n-.5),dy=h*(1+r.next()*.12);
      plank(c,x-h*.05,-dy,h*.1,dy,mulc(pal.wood,.73),r,true);
      ell(c,x,-dy,h*.05,h*.02);c.fillStyle=css(pal.woodL);c.fill();
      shadow(c,x,0,h*.19,h*.045,.68);
      for(let j=-4;j<=4;j++){
        const a=x+j*1.3;
        line(c,a,0,a+j*1.5,-r.float(2,11),j%2?'#867142bb':'#3a3821bb',1.3);
      }
    }
    for(const t of [.35,.7]) {
      plank(c,-w*.5,-h*(t+.04),w,h*.08,pal.wood,r);
      for(let i=0;i<=n;i++){
        const x=w*(i/n-.5);
        if(i%2===0) for(const s of [-1,1]) line(c,x-5*s,-h*t-5,x+5*s,-h*t+5,'#c7a574',1.6);
        else stud(c,x,-h*t,2.2);
      }
    }
  },
  tree(c, p, E) { drawTree(c, p, E); },
  tent(c, p, E) { drawTent(c, p, E); },
  logSeat(c, p, E) {
    const {w,h}=p, r=new RNG(p.seed), end=w*.42;
    c.save(); c.scale(p.flip?1:-1,1);
    shadow(c,0,0,w*.59,h*.21,.63);
    c.beginPath(); c.moveTo(-w*.41,-h*.98);
    c.bezierCurveTo(-w*.53,-h*.92,-w*.56,-h*.04,-w*.42,0);
    c.lineTo(end,0); c.lineTo(end,-h); c.closePath();
    c.fillStyle=ramp(c,0,-h,0,0,'#734a2f','#ae7c4a','#75432b','#53301e','#241714'); c.fill();
    c.save(); c.clip();
    for(let j=0;j<90;j++){
      const x=r.float(-.56,.42)*w,y=r.float(-1,0)*h,dx=r.float(.045,.29)*w;
      c.beginPath(); c.moveTo(x,y); c.lineTo(x+dx*.55,y+1); c.lineTo(x+dx*.71,y-1.5);
      c.lineTo(x+dx,y+r.float(-2,2));
      c.lineWidth=r.float(.7,3.1); c.strokeStyle=j%3?'#25141664':'#ffd69d64'; c.stroke();
    }
    for(const u of [-.28,.15]) {
      const v=r.float(-.75,-.3)*h;
      for(let i=3;i>0;i--){
        ell(c,w*u,v,5*i,2*i,-.14);
        c.lineWidth=1.3; c.strokeStyle=i%2?'#3c211ca8':'#eead6b8f'; c.stroke();
      }
    }
    c.restore();
    c.translate(end,-h*.5); c.scale(.61,1);
    ell(c,0,0,h*.5,h*.5); c.fillStyle='#44251a'; c.fill();
    ell(c,0,0,h*.444,h*.452);
    c.fillStyle=ramp(c,-h*.41,0,h*.4,h*.16,'#a87146','#e0b473','#a57646'); c.fill();
    for(let j=1;j<=5;j++) {
      c.beginPath();
      for(let i=0;i<=44;i++) {
        const a=i*TAU/44, radius=h*j*(.081+.004*Math.sin(a*5+j));
        c.lineTo(Math.cos(a)*radius-h*.025,Math.sin(a)*radius+h*.02);
      }
      c.lineWidth=j%2?1.1:1.6;c.strokeStyle='#693b2392'; c.stroke();
    }
    for(const a of [.62,2.6,4.9]) {
      const dx=Math.cos(a)*h,dy=Math.sin(a)*h;
      poly(c,[dx*.16,dy*.16,dx*.45,dy*.45,dx*.41+dy*.03,dy*.41-dx*.03]);
      c.fillStyle='#482819'; c.fill();
    }
    c.restore();
  },
  campfire(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal, r = new RNG(p.seed);
    ell(c, 0, -h * 0.3, w * 0.42, h * 0.32); c.fillStyle = '#120806'; c.fill();
    for(let i=0;i<12;i++) {
      const a=i/12*TAU,x=Math.cos(a)*w*.44,y=-h*.3+Math.sin(a)*h*.34;
      ell(c,x,y,w*.07,h*.18,r.float(-.32,.32));
      c.fillStyle=ramp(c,x-w*.08,y-4,x+w*.06,y+6,css(pal.stone),css(pal.stoneD),'#271a15'); c.fill();
    }
    for(let i=0;i<3;i++) {
      c.save(); c.translate(0,-h*.4); c.rotate(-.48+i*.48);
      plank(c,-w*.32,-h*.12,w*.64,h*.24,mulc(pal.wood,.42),r);
      for(const side of [-1,1]) {
        ell(c,side*w*.31,0,h*.066,h*.118); c.fillStyle=css(pal.woodL); c.fill();
      }
      c.restore();
    }
  },
  horse(c, p, E) { drawHorse(c, p, E); },
  cellBars(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal;
    for(const x of [-w/2,-w/6,w/6,w/2]) {
      for(let j=0;j<8;j++) {
        const y=-h*1.02*(j+1)/8;
        c.fillStyle=ramp(c,x-22,y,x+22,y,css(pal.stoneD),css(mulc(pal.stone,.7)),css(mulc(pal.stone,.36)));
        c.fillRect(x-22,y,44,h*1.02/8);
        line(c,x-22,y,x+22,y,'#1b110e',1.3); line(c,x-22,y+1,x+22,y+1,'#d6bb9959',1);
      }
    }
    fillR(c, -w / 2, -h * 1.02, w, 18, css(mulc(pal.stone, 0.45)));
    const bars = (x0, x1) => { for (let x = x0 + 14; x < x1 - 8; x += 17) { c.fillStyle = cylinderGrad(c, x - 3, x + 3, '#4a4a4e'); c.fillRect(x - 3, -h * 0.98, 6, h * 0.98); } for (const t of [0.18, 0.6]) fillR(c, x0 + 10, -h * t - 4, x1 - x0 - 20, 8, '#2e2e32'); };
    // Outer bays have separate door sprites. Avoid a second, misaligned grille.
    bars(-w / 6 + 22, w / 6 - 22);
  },
  cellDoor(c, p, E) {
    const w = p.w, h = p.h;
    if (p.wall) { fillR(c, -w / 2 - 12, -h - 12, w + 24, h + 12, css(mulc(E.pal.stone, 0.5))); fillR(c, -w / 2, -h, w, h, '#0a0806'); }
    fillR(c, -w / 2, -h * 0.98, 7, h * 0.98, '#2e2e32'); fillR(c, w / 2 - 7, -h * 0.98, 7, h * 0.98, '#2e2e32');
    for (let x = -w / 2 + 16; x < w / 2 - 10; x += 16) { c.fillStyle = cylinderGrad(c, x - 3, x + 3, '#55555a'); c.fillRect(x - 3, -h * 0.97, 6, h * 0.97); }
    for (const t of [0.1, 0.5, 0.92]) fillR(c, -w / 2, -h * t - 5, w, 10, '#2a2a2e');
    rrect(c, w * 0.18, -h * 0.56, w * 0.2, h * 0.12, 3); c.fillStyle = '#3a3a30'; c.fill();
    ell(c, w * 0.28, -h * 0.5, 2.5, 2.5); c.fillStyle = '#0a0a0a'; c.fill();
  },
  cage(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal;
    shadow(c, 0, 0, w * 0.55, h * 0.06, 0.4);
    fillR(c, -w / 2, -h * 0.08, w, h * 0.08, css(mulc(pal.wood, 0.5))); fillR(c, -w / 2, -h, w, h * 0.08, css(mulc(pal.wood, 0.5)));
    for (let x = -w / 2 + 4; x <= w / 2 - 4; x += w / 8) fillR(c, x - 3, -h, 6, h, css(mulc(pal.wood, 0.4)));
  },
  dungeonStairs(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal;
    c.beginPath(); c.moveTo(-w * 0.45, 0); c.lineTo(-w * 0.45, -h * 0.6); c.arc(0, -h * 0.6, w * 0.45, Math.PI, 0); c.lineTo(w * 0.45, 0); c.closePath();
    c.fillStyle = lg(c, 0, -h, 0, 0, [[0, '#020202'], [1, '#1a1610']]); c.fill();
    c.strokeStyle = css(mulc(pal.stone, 0.6)); c.lineWidth = 14; c.stroke();
    for (let i = 0; i < 8; i++) { const t = i / 8, sw = w * 0.8 * (1 - t * 0.6), y = -t * h * 0.55; fillR(c, -sw / 2, y - h * 0.07, sw, h * 0.07, css(mulc(pal.stone, 0.75 - t * 0.6))); fillR(c, -sw / 2, y - h * 0.07, sw, 3, css(mulc(pal.stone, 0.95 - t * 0.6))); }
  },
  altar(c, p, E) { // a block of stone (or carved wood among the forest and northern folk) under a cloth; fire bowl or candles on top
    const w = p.w, h = p.h, pal = E.pal, cul = E.L.culture, cc = pal.cloth;
    const wood = cul === 'forest' || cul === 'north';
    const body = wood ? mulc(pal.wood, 0.7) : cul === 'empire' ? mixc(pal.stone, '#efe8da', 0.5) : cul === 'desert' ? mixc(pal.stone, '#e6d2a6', 0.3) : pal.stone;
    shadow(c, 0, 0, w * 0.6, h * 0.08, 0.45);
    fillR(c, -w * 0.5, -h * 0.16, w, h * 0.16, css(mulc(body, 0.62)));
    c.fillStyle = cylinderGrad(c, -w * 0.44, w * 0.44, body, 0.2, 0.4); c.fillRect(-w * 0.44, -h * 0.86, w * 0.88, h * 0.72);
    fillR(c, -w * 0.5, -h, w, h * 0.14, css(mixc(body, '#fff6e0', 0.1)));
    if (wood) { c.strokeStyle = css(mulc(body, 0.5)); c.lineWidth = Math.max(1.5, w * 0.012); for (let y = -h * 0.75; y < -h * 0.2; y += h * 0.13) { c.beginPath(); c.moveTo(-w * 0.44, y); c.bezierCurveTo(-w * 0.15, y - h * 0.08, w * 0.15, y + h * 0.06, w * 0.44, y - h * 0.04); c.stroke(); } }
    // altar cloth hanging over the front, with the faith's sign
    poly(c, [-w * 0.3, -h * 0.98, w * 0.3, -h * 0.98, w * 0.26, -h * 0.3, 0, -h * 0.22, -w * 0.26, -h * 0.3]); c.fillStyle = css(cc[0]); c.fill();
    c.strokeStyle = css(pal.gold); c.lineWidth = Math.max(1.2, w * 0.01); c.stroke();
    emblem(c, 0, -h * 0.62, w * 0.11, hashStr(cul) % 8, mixc(pal.gold, pal.vellum, 0.3));
    if (p.fire) { // a bronze fire bowl
      c.beginPath(); c.moveTo(-w * 0.2, -h); c.quadraticCurveTo(0, -h * 0.82, w * 0.2, -h); c.closePath(); c.fillStyle = css(mixc(pal.gold, '#5a3a1a', 0.45)); c.fill();
      ell(c, 0, -h, w * 0.2, h * 0.05); c.fillStyle = '#3a1408'; c.fill();
    } else { // an offering bowl and a book
      ell(c, -w * 0.18, -h * 1.0, w * 0.08, h * 0.035); c.fillStyle = css(mixc(pal.gold, '#5a3a1a', 0.3)); c.fill();
      poly(c, [w * 0.06, -h * 1.0, w * 0.22, -h * 1.0, w * 0.2, -h * 1.06, w * 0.08, -h * 1.06]); c.fillStyle = css(pal.oxblood); c.fill();
    }
  },
  standingStone(c, p, E) { // a weathered menhir with moss and a spiral cut; with lintel: two uprights and a capstone
    const w = p.w, h = p.h, pal = E.pal, r = new RNG(p.seed);
    const stone = mixc(pal.stone, '#8a8a84', 0.35), moss = p.moss || 0;
    const slab = (cx, bw, bh, lean) => {
      const pts = [];
      const k = 7;
      for (let i = 0; i <= k; i++) pts.push(cx - bw / 2 + (r.next() - 0.5) * bw * 0.08 + lean * bh * (i / k), -bh * (i / k));
      const top = [cx + lean * bh - bw * 0.3, -bh * (1.02 + r.next() * 0.04), cx + lean * bh + bw * 0.25, -bh * (0.98 + r.next() * 0.05)];
      const right = [];
      for (let i = k; i >= 0; i--) right.push(cx + bw / 2 + (r.next() - 0.5) * bw * 0.08 + lean * bh * (i / k), -bh * (i / k));
      const all = [...pts, ...top, ...right];
      poly(c, all);
      c.fillStyle = lg(c, cx - bw / 2, 0, cx + bw / 2, 0, [[0, css(mulc(stone, 0.55))], [0.4, css(mixc(stone, '#d8d4c4', 0.15))], [1, css(mulc(stone, 0.42))]]); c.fill();
      c.save(); c.clip();
      for (let i = 0; i < 6; i++) { // lichen and moss
        const mx = cx + (r.next() - 0.5) * bw, my = -bh * (0.05 + r.next() * (0.4 + moss * 0.5));
        ell(c, mx, my, bw * (0.1 + r.next() * 0.2), bh * (0.03 + r.next() * 0.05)); c.fillStyle = css(mixc('#4a5a2a', '#8a9a5a', r.next()), 0.25 + moss * 0.35); c.fill();
      }
      ell(c, cx, -bh * 0.02, bw * 0.7, bh * 0.08); c.fillStyle = css('#2a3a1a', 0.35); c.fill();
      c.restore();
      if (r.next() < 0.6) { // a carved spiral
        const sx = cx + lean * bh * 0.55, sy = -bh * 0.58, sr = bw * 0.18;
        c.strokeStyle = css(mulc(stone, 0.35), 0.7); c.lineWidth = Math.max(1, bw * 0.025); c.beginPath();
        for (let t = 0; t < 14; t++) { const a = t * 0.55, rr = sr * t / 14; c.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr); }
        c.stroke();
      }
    };
    if (p.lintel) {
      shadow(c, 0, 0, w * 0.6, h * 0.05, 0.45);
      slab(-w * 0.32, w * 0.26, h * 0.86, 0.01);
      slab(w * 0.32, w * 0.26, h * 0.86, -0.01);
      poly(c, [-w * 0.5, -h * 0.84, w * 0.5, -h * 0.86, w * 0.48, -h, -w * 0.47, -h * 0.98]);
      c.fillStyle = lg(c, 0, -h, 0, -h * 0.84, [[0, css(mixc(stone, '#d8d4c4', 0.2))], [1, css(mulc(stone, 0.45))]]); c.fill();
      ell(c, -w * 0.1, -h * 0.97, w * 0.14, h * 0.02); c.fillStyle = css('#5a6a3a', 0.4); c.fill();
      return;
    }
    shadow(c, 0, 0, w * 0.7, h * 0.05, 0.45);
    slab(0, w, h, p.lean || 0);
  },
  runeStone(c, p, E) { // a carved slab of old signs, or among the forest folk a carved post with a face
    const w = p.w, h = p.h, pal = E.pal, r = new RNG(p.seed);
    shadow(c, 0, 0, w * 0.6, h * 0.05, 0.4);
    if (p.wood) {
      const wd = mulc(pal.wood, 0.75);
      c.fillStyle = cylinderGrad(c, -w * 0.3, w * 0.3, wd, 0.25, 0.5); c.fillRect(-w * 0.3, -h, w * 0.6, h);
      poly(c, [-w * 0.34, -h, 0, -h * 1.1, w * 0.34, -h]); c.fillStyle = css(mulc(wd, 0.8)); c.fill();
      // the face of an ancestor, and notched tallies below
      ell(c, -w * 0.1, -h * 0.8, w * 0.06, h * 0.02); ell(c, w * 0.1, -h * 0.8, w * 0.06, h * 0.02); c.fillStyle = '#1a0e06'; c.fill();
      line(c, 0, -h * 0.78, 0, -h * 0.7, css(mulc(wd, 0.4)), Math.max(1, w * 0.04));
      line(c, -w * 0.12, -h * 0.64, w * 0.12, -h * 0.64, css(mulc(wd, 0.35)), Math.max(1, w * 0.04));
      for (let y = -h * 0.52; y < -h * 0.1; y += h * 0.06) line(c, -w * 0.22, y, -w * 0.22 + w * (0.15 + r.next() * 0.3), y, css(mulc(wd, 0.4)), Math.max(1, w * 0.03));
      for (let i = 0; i < 3; i++) { const y = -h * (0.92 - i * 0.03); fillR(c, -w * 0.32, y, w * 0.64, h * 0.012, css(i % 2 ? pal.cloth[0] : pal.cloth[2], 0.85)); }
      return;
    }
    const stone = mixc(pal.stone, '#9a968a', 0.3);
    poly(c, [-w * 0.45, 0, -w * 0.48, -h * 0.75, -w * 0.3, -h, w * 0.35, -h * 0.96, w * 0.47, -h * 0.7, w * 0.44, 0]);
    c.fillStyle = lg(c, -w / 2, 0, w / 2, 0, [[0, css(mulc(stone, 0.5))], [0.45, css(mixc(stone, '#e0dccc', 0.15))], [1, css(mulc(stone, 0.4))]]); c.fill();
    c.strokeStyle = css(mulc(stone, 0.3), 0.75); c.lineWidth = Math.max(1, w * 0.02);
    for (let row = 0; row < 6; row++) { // rows of carved signs
      const y = -h * (0.82 - row * 0.12);
      for (let x = -w * 0.32; x < w * 0.3; x += w * 0.13) {
        c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + h * 0.07);
        const k = r.int(0, 3);
        if (k === 0) { c.moveTo(x, y); c.lineTo(x + w * 0.06, y + h * 0.03); }
        else if (k === 1) { c.moveTo(x, y + h * 0.035); c.lineTo(x + w * 0.06, y); }
        else if (k === 2) { c.moveTo(x - w * 0.03, y + h * 0.02); c.lineTo(x + w * 0.04, y + h * 0.05); }
        else { c.moveTo(x, y + h * 0.07); c.lineTo(x + w * 0.05, y + h * 0.05); }
        c.stroke();
      }
    }
    ell(c, 0, -h * 0.04, w * 0.5, h * 0.05); c.fillStyle = css('#3a4a22', 0.4); c.fill();
  },
  sacredOak(c, p, E) { // an ancient oak, its boughs hung with rags and ribbons; bread, honey and little bowls at the roots
    const w = p.w, h = p.h, pal = E.pal, r = new RNG(p.seed), s = E.L.season;
    const bark = mulc(pal.wood, 0.5);
    shadow(c, 0, 0, w * 0.5, h * 0.05, 0.5);
    // roots and trunk
    poly(c, [-w * 0.22, 0, -w * 0.12, -h * 0.06, -w * 0.09, -h * 0.45, w * 0.08, -h * 0.47, w * 0.11, -h * 0.06, w * 0.24, 0, w * 0.06, -h * 0.02, -w * 0.05, -h * 0.02]);
    c.fillStyle = lg(c, -w * 0.15, 0, w * 0.15, 0, [[0, css(mulc(bark, 0.6))], [0.45, css(mixc(bark, '#9a8a6a', 0.25))], [1, css(mulc(bark, 0.5))]]); c.fill();
    c.strokeStyle = css(mulc(bark, 0.4), 0.7); c.lineWidth = Math.max(1, w * 0.005);
    for (let i = 0; i < 7; i++) { const x = -w * 0.08 + i * w * 0.027; c.beginPath(); c.moveTo(x, -h * 0.03); c.bezierCurveTo(x + w * 0.01, -h * 0.18, x - w * 0.01, -h * 0.3, x + w * 0.005, -h * 0.44); c.stroke(); }
    ell(c, w * 0.01, -h * 0.2, w * 0.03, h * 0.04); c.fillStyle = '#140c06'; c.fill(); // a hollow
    // boughs
    const boughs = [];
    c.strokeStyle = css(bark); c.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const side = i % 2 ? 1 : -1, len = w * (0.22 + r.next() * 0.22), y0 = -h * (0.4 + r.next() * 0.08);
      const ex = side * len, ey = y0 - h * (0.08 + r.next() * 0.22);
      c.lineWidth = w * (0.035 - i * 0.003);
      c.beginPath(); c.moveTo(0, y0); c.quadraticCurveTo(side * len * 0.4, y0 - h * 0.12, ex, ey); c.stroke();
      boughs.push([side * len * 0.55, y0 - h * 0.08 + (ey - y0) * 0.35], [ex * 0.85, ey + h * 0.02]);
    }
    c.lineCap = 'butt';
    // crown
    if (s !== 'winter') {
      const leaf = s === 'autumn' ? [C('#9a5a24'), C('#7a3a18'), C('#b8822a')] : s === 'spring' ? [C('#5a7a32'), C('#7a9a4a'), C('#4a6a2a')] : [C('#2e4a22'), C('#3e5a2a'), C('#24401c')];
      for (let i = 0; i < 34; i++) {
        const a = r.next() * Math.PI, rr = r.next();
        const x = Math.cos(a) * w * 0.48 * (0.25 + rr * 0.75), y = -h * 0.68 - Math.sin(a) * h * 0.3 * (0.3 + rr * 0.7);
        const sz = w * (0.07 + r.next() * 0.07);
        ell(c, x, y, sz, sz * 0.8); c.fillStyle = css(mulc(r.pick(leaf), 0.7 + r.next() * 0.35)); c.fill();
      }
    } else {
      c.strokeStyle = css(mulc(bark, 0.8)); c.lineWidth = Math.max(1, w * 0.006);
      for (let i = 0; i < 26; i++) { const a = Math.PI * (0.05 + r.next() * 0.9), x0 = Math.cos(a) * w * 0.2, y0 = -h * 0.62; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + Math.cos(a) * w * 0.25, y0 - Math.sin(a) * h * 0.3); c.stroke(); }
    }
    // rags and ribbons, tied on for the dead and the hoped-for
    const cols = p.c || pal.cloth;
    for (const [bx, by] of boughs) {
      for (let k = 0; k < 3; k++) {
        const x = bx + (r.next() - 0.5) * w * 0.06, len = h * (0.05 + r.next() * 0.07), sway = (r.next() - 0.5) * w * 0.02;
        c.strokeStyle = css(mixc(r.pick(cols), '#f0e6d0', r.next() * 0.4), 0.9); c.lineWidth = Math.max(1.5, w * 0.008);
        c.beginPath(); c.moveTo(x, by); c.quadraticCurveTo(x + sway, by + len * 0.5, x - sway, by + len); c.stroke();
      }
    }
    // offerings among the roots
    for (const [x, kind] of [[-w * 0.17, 0], [-w * 0.13, 1], [w * 0.14, 2], [w * 0.18, 0]]) {
      if (kind === 0) { ell(c, x, -h * 0.012, w * 0.022, h * 0.01); c.fillStyle = css(mixc(pal.gold, '#5a3a1a', 0.5)); c.fill(); }
      else if (kind === 1) { ell(c, x, -h * 0.02, w * 0.028, h * 0.018); c.fillStyle = '#b0803a'; c.fill(); }
      else { rrect(c, x - w * 0.012, -h * 0.05, w * 0.024, h * 0.05, 2); c.fillStyle = css('#c8902a', 0.9); c.fill(); }
    }
  },
  candleStand(c, p, E) { // a wrought iron stand, three arms; the flames are animated
    const w = p.w, h = p.h;
    shadow(c, 0, 0, w * 0.6, h * 0.04, 0.4);
    c.strokeStyle = '#26262a'; c.lineWidth = Math.max(2, w * 0.06);
    c.beginPath(); c.moveTo(-w * 0.35, 0); c.lineTo(0, -h * 0.12); c.lineTo(w * 0.35, 0); c.moveTo(0, -h * 0.12); c.lineTo(0, -h * 0.94); c.stroke();
    c.lineWidth = Math.max(1.5, w * 0.045);
    c.beginPath(); c.moveTo(-w * 0.32, -h * 0.84); c.quadraticCurveTo(-w * 0.3, -h * 0.94, 0, -h * 0.94); c.quadraticCurveTo(w * 0.3, -h * 0.94, w * 0.32, -h * 0.84); c.stroke();
    for (const dx of [-0.32, 0, 0.32]) { ell(c, dx * w, -h * (0.94 - Math.abs(dx) * 0.3) + 2, w * 0.1, w * 0.03); c.fillStyle = '#3a3a3e'; c.fill(); }
  },
  bookcase(c, p, E) { // a press of books and scrolls against the wall
    const w = p.w, h = p.h, pal = E.pal, r = new RNG(p.seed), wd = pal.wood;
    fillR(c, -w / 2, -h, w, h, css(mulc(wd, 0.32)));
    for (let s = 0; s < 5; s++) {
      const y = -h * (0.08 + s * 0.19);
      plank(c,-w/2,y,w,h*.022,mulc(wd,.78),r);
      let x = -w / 2 + 6;
      while (x < w / 2 - 10) {
        if (r.next()<.21 && x+w*.105<w/2-5) {
          for(let k=0;k<3;k++) {
            const d=w*.041, cy=y-h*(.019+k*.038);
            const dye=mixc(pal.vellum,'#b58e64',r.next()*.62);
            // Rolls lie across the shelf, tied at the waist. Expose
            // the curled edge of the parchment at the right end.
            c.fillStyle=ramp(c,x,cy-h*.019,x,cy+h*.019,css(dye),'#f1ddb7','#7f5938');
            c.fillRect(x,cy-h*.019,d*1.85,h*.038);
            ell(c,x+d*1.85,cy,d*.34,h*.019); c.fillStyle='#c59460'; c.fill();
            ell(c,x+d*1.85,cy,d*.2,h*.012); c.fillStyle='#67432b'; c.fill();
            line(c,x+d,cy-h*.019,x+d,cy+h*.019,'#763b2c',2);
          }
          x += w*.1; continue;
        }
        const bw=Math.min(w*(.025+r.next()*.025),w/2-x-5), bh=h*(.11+r.next()*.042);
        const col=r.pick([pal.oxblood,'#4a3020','#2e3a52','#3a4a2a','#5a2a4a',mulc(pal.cloth[0],.7)]);
        const lean=x+bw+bh*.12 < w/2-5 && r.chance(.14);
        c.save(); c.translate(x,y); if(lean) c.rotate(.115);
        c.fillStyle=cylinderGrad(c,0,bw,col,.17,.62); c.fillRect(0,-bh,bw,bh);
        for(const v of [.92,.76,.16,.1]) fillR(c,0,-bh*v,bw,1,'#d5a561af');
        if(bw>7) rosette(c,bw/2,-bh*.53,bw*.37,'#dfb96fad','#49241e');
        c.restore();
        x += bw+1+(lean?bh*.115:0);
      }
    }
    fillR(c, -w / 2 - 5, -h, 10, h, css(mulc(wd, 0.5))); fillR(c, w / 2 - 5, -h, 10, h, css(mulc(wd, 0.5))); fillR(c, -w / 2 - 8, -h - 10, w + 16, 14, css(mulc(wd, 0.55)));
  },
  almsBox(c, p, E) { // an iron-bound box on a post with a slot in the lid
    const w = p.w, h = p.h, pal = E.pal;
    shadow(c, 0, 0, w * 0.5, h * 0.05, 0.4);
    fillR(c, -w * 0.12, -h * 0.6, w * 0.24, h * 0.6, css(mulc(pal.wood, 0.45)));
    fillR(c, -w * 0.45, -h, w * 0.9, h * 0.42, css(mulc(pal.wood, 0.6)));
    for (const x of [-w * 0.3, w * 0.24]) fillR(c, x, -h, w * 0.06, h * 0.42, '#2e2e30');
    fillR(c, -w * 0.2, -h * 0.99, w * 0.4, h * 0.03, '#0e0c0a');
    rrect(c, -w * 0.07, -h * 0.84, w * 0.14, h * 0.14, 2); c.fillStyle = css(pal.gold); c.fill();
  },
  navelStone(c, p, E) { // the warm marble platform in the middle of a hamam, with a basin at its rim
    const w = p.w, h = p.h, pal = E.pal;
    const m = mixc(pal.stone, '#efe8da', 0.6);
    shadow(c, 0, 0, w * 0.55, h * 0.3, 0.35);
    c.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; const x = Math.cos(a) * w * 0.5, y = -h * 0.55 + Math.sin(a) * h * 0.42; i ? c.lineTo(x, y) : c.moveTo(x, y); } c.closePath();
    c.fillStyle = lg(c, 0, -h, 0, 0, [[0, css(mixc(m, '#ffffff', 0.25))], [1, css(mulc(m, 0.7))]]); c.fill();
    c.strokeStyle = css(mulc(m, 0.6)); c.lineWidth = 2; c.stroke();
    fillR(c, -w * 0.48, -h * 0.4, w * 0.96, h * 0.4, css(mulc(m, 0.62)));
    braid(c,-w*.48,-h*.4,w*.96,h*.18,'#e8d5bcab');
    for(let i=-3;i<=3;i++) line(c,w*i*.13,-h*.2,w*i*.13,0,'#694e3c66',1.3);
    // veins and a sheen of water
    c.strokeStyle = css(mulc(m, 0.75), 0.6); c.lineWidth = 1;
    for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-w * 0.4 + i * w * 0.22, -h * 0.85); c.bezierCurveTo(-w * 0.3 + i * w * 0.2, -h * 0.6, -w * 0.35 + i * w * 0.24, -h * 0.5, -w * 0.28 + i * w * 0.22, -h * 0.4); c.stroke(); }
    ell(c, -w * 0.05, -h * 0.62, w * 0.22, h * 0.12); c.fillStyle = 'rgba(220,235,240,0.2)'; c.fill();
  },
  basin(c, p, E) { // a carved basin under a tap on the wall
    const w = p.w, h = p.h, pal = E.pal, m = mixc(pal.stone, '#efe8da', 0.5);
    const sr=w*.42;
    shadow(c,0,0,sr,h*.07,.47);
    c.beginPath(); c.moveTo(-sr,-h*.5); c.quadraticCurveTo(-sr,-h*.16,-sr*.45,-h*.11);
    c.lineTo(sr*.45,-h*.11); c.quadraticCurveTo(sr,-h*.16,sr,-h*.5);
    c.fillStyle=cylinderGrad(c,-sr,sr,m,.31,.57); c.fill();
    c.save(); c.clip();
    for(let i=-4;i<=4;i++) line(c,i*sr*.21,-h*.45,i*sr*.095,-h*.11,'#78634d63',1.45);
    c.restore();
    c.fillStyle=cylinderGrad(c,-sr*.56,sr*.56,m); c.fillRect(-sr*.56,-h*.12,sr*1.12,h*.12);
    ell(c,0,-h*.5,sr,h*.07); c.fillStyle=css(m); c.fill();
    ell(c,0,-h*.5,sr*.9,h*.05); c.fillStyle=ramp(c,0,-h*.55,0,-h*.45,'#335758','#82a7a3','#d1e3cb'); c.fill();
    rosette(c,0,-h*.92,sr*.45,css(pal.gold),css(pal.woodD));
    c.fillStyle=cylinderGrad(c,-w*.045,w*.045,pal.gold); c.fillRect(-w*.045,-h*.93,w*.09,h*.24);
    line(c,-w*.11,-h*.72,0,-h*.72,'#956322',6); stud(c,0,-h*.72,4);
    line(c,-w*.1,-h*.7,-w*.1,-h*.5,'#ebfcff99',2);
    ell(c,-w*.1,-h*.5,w*.12,1.6); c.strokeStyle='#eefeff9b'; c.lineWidth=1; c.stroke();
  },
  stoneStove(c, p, E) { // a hearth heaped with fist-sized stones, glowing from below; a bucket and ladle beside
    const w = p.w, h = p.h, pal = E.pal, r = new RNG(p.seed);
    shadow(c, 0, 0, w * 0.6, h * 0.08, 0.45);
    fillR(c, -w * 0.42, -h * 0.5, w * 0.84, h * 0.5, css(mulc(pal.stone, 0.55)));
    fillR(c, -w * 0.14, -h * 0.3, w * 0.28, h * 0.22, '#1a0a04');
    ell(c, 0, -h * 0.18, w * 0.12, h * 0.06); c.fillStyle = '#c8501a'; c.fill();
    for (let i = 0; i < 22; i++) { const x = (r.next() - 0.5) * w * 0.8, y = -h * 0.5 - r.next() * h * 0.38 * (1 - Math.abs(x) / (w * 0.45)); ell(c, x, y, w * 0.05, h * 0.05); c.fillStyle = css(mixc(mulc(pal.stone, 0.5), '#8a3a1a', r.next() * 0.35)); c.fill(); }
    // bucket and ladle
    fillR(c, w * 0.45, -h * 0.28, w * 0.14, h * 0.28, css(mulc(pal.wood, 0.6))); line(c, w * 0.44, -h * 0.24, w * 0.6, -h * 0.24, '#2e2e30', 2);
    line(c, w * 0.52, -h * 0.28, w * 0.4, -h * 0.55, css(mulc(pal.wood, 0.5)), 3);
  },
  tiers(c, p, E) { // the tiered benches of a steam house, along the back wall
    const w = p.w, h = p.h, pal = E.pal, r = new RNG(p.seed);
    for (let i = 0; i < 3; i++) {
      const y = -h * (0.15 + i * 0.32), ww = w * (1 - i * 0.08);
      plank(c, -ww / 2, y - h * 0.1, ww, h * 0.1, mulc(pal.wood, 0.85 - i * 0.08), r);
      fillR(c, -ww / 2, y, ww, h * 0.2, css(mulc(pal.wood, 0.4 - i * 0.04)));
    }
    // birch switches hung to dry
    for (const x of [-w * 0.4, w * 0.38]) { line(c, x, -h * 1.15, x, -h * 0.98, '#3a2a1a', 2); for (let k = 0; k < 6; k++) line(c, x, -h * 0.98, x + (k - 2.5) * 3, -h * 0.78, k % 2 ? '#4a6a2a' : '#6a7a3a', 2); }
  },
  tubs(c, p, E) { // oak tubs bound with iron, steaming water
    const w = p.w, h = p.h, wd = E.pal.wood;
    shadow(c, 0, 0, w * 0.55, h * 0.12, 0.4);
    for (const [dx, s] of [[-0.3, 1], [0.3, 0.92]]) {
      const x = dx * w, tw = w * 0.36 * s, th = h * 0.78 * s;
      c.fillStyle = cylinderGrad(c, x - tw / 2, x + tw / 2, wd);
      c.beginPath(); c.moveTo(x - tw * 0.46, 0); c.lineTo(x - tw * 0.5, -th); c.lineTo(x + tw * 0.5, -th); c.lineTo(x + tw * 0.46, 0); c.closePath(); c.fill();
      for (const t of [0.18, 0.55, 0.88]) line(c, x - tw * 0.5, -th * t, x + tw * 0.5, -th * t, '#2e2e30', Math.max(1.5, th * 0.04));
      ell(c, x, -th, tw * 0.5, th * 0.12); c.fillStyle = css(mulc(wd, 0.5)); c.fill();
      ell(c, x, -th, tw * 0.44, th * 0.09); c.fillStyle = 'rgba(130,160,165,0.8)'; c.fill();
      // a plank step
      fillR(c, x - tw * 0.3, -th * 0.22, tw * 0.6, th * 0.06, css(mulc(wd, 0.75)));
    }
  },
  towels(c, p, E) { // a rack of linen towels and wooden clogs
    const w = p.w, h = p.h, pal = E.pal, cc = pal.cloth;
    shadow(c, 0, 0, w * 0.5, h * 0.05, 0.35);
    for (const x of [-w * 0.4, w * 0.4]) fillR(c, x - 3, -h, 6, h, css(mulc(pal.wood, 0.45)));
    for(let i=0;i<3;i++) {
      const y=-h*(.92-i*.28);
      fillR(c,-w*.42,y,w*.84,4,css(pal.woodD));
      for(let k=0;k<2;k++) {
        const x=-w*.34+k*w*.36, dye=mixc('#e8e0cc',cc[i],k ? .08 : .38);
        c.fillStyle=cylinderGrad(c,x,x+w*.3,dye,.17,.72); c.fillRect(x,y,w*.3,h*.2);
        braid(c,x,y+h*.136,w*.3,h*.046,css(cc[(i+2)%4],.95));
        for(let j=1;j<8;j++) line(c,x+w*j*.036,y+h*.2,x+w*j*.036,y+h*.22,'#ebd4a2',1);
      }
    }
    for (const x of [-w * 0.22, w * 0.06]) { ell(c, x, -h * 0.02, w * 0.1, h * 0.025); c.fillStyle = css(mulc(pal.wood, 0.6)); c.fill(); }
  },
  bardCorner(c, p, E) { DRAW.stool(c, p, E); },
  diceMat(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal, r = new RNG(p.seed);
    poly(c,[-w*.45,-h,w*.45,-h,w*.5,0,-w*.5,0]);
    c.fillStyle=ramp(c,0,-h,0,0,css(mulc(pal.cloth[1],.49)),css(mulc(pal.cloth[1],.82)),css(mulc(pal.cloth[1],.54))); c.fill();
    c.strokeStyle=css(pal.gold); c.lineWidth=1.5; c.stroke();
    braid(c,-w*.48,-5,w*.96,5,'#eed388b0');
    for(const d of [-1,1]) rosette(c,d*w*.405,-h*.57,7,css(pal.goldHi),css(pal.oxblood));
    wagers(c,-h*.47,w*.0053,p.seed);
  },
  roadSign(c, p, E) {
    const w = p.w, h = p.h, pal = E.pal;
    shadow(c, 0, 0, w * 0.5, h * 0.04, 0.4);
    const r=new RNG(p.seed);
    plank(c,-w*.055,-h,w*.11,h,pal.wood,r,true);
    if(p.variant==='arena') {
      ell(c,0,-h*.75,w*.4,w*.45); c.fillStyle=css(pal.cloth[0]); c.fill();
      emblem(c,0,-h*.75,w*.3,6,pal.vellum);
      shieldIron(c,0,-h*.75,w*.4,w*.45); return;
    }
    for(const [y,d] of [[-.86,1],[-.68,-1]]) {
      c.save(); c.translate(0,y*h); c.scale(d*w/110,h/190);
      poly(c,[-50,-12,40,-12,58,0,40,12,-50,12]); c.save(); c.clip();
      plank(c,-50,-12,110,24,pal.wood,r); c.restore();
      c.strokeStyle='#3d241d'; c.lineWidth=1.7; c.stroke();
      emblem(c,-29,0,11,d===1?7:4,pal.vellum2);
      line(c,16,0,42,0,'#ddb579',2); line(c,34,-6,43,0,'#ddb579',2); line(c,34,6,43,0,'#ddb579',2);
      for(const j of [-6,6]) stud(c,0,j,2.5);
      c.restore();
    }
  },
  flagPole(c, p, E) { fillR(c, -p.w * 0.15, -p.h, p.w * 0.3, p.h, css(mulc(E.pal.wood, 0.5))); },
};

function drawHut(c, p, E) {
  const w = p.w, h = p.h, pal = E.pal, roof = p.roof, r = new RNG(p.seed), winter = E.L.season === 'winter', d = p.flip ? -1 : 1;
  shadow(c, 0, 0, w * 0.6, h * 0.07, 0.45);
  const wallH = h * 0.48, wallCol = roof === 'flat' ? pal.plaster : roof === 'tile' ? mixc(pal.plaster, '#ffffff', 0.1) : roof === 'stone' ? pal.stone : roof === 'yurt' ? mixc(pal.plaster, '#ffffff', 0.15) : roof === 'turf' ? pal.wood : mixc(pal.plaster, pal.wood, 0.25);
  if (roof === 'yurt') {
    // Stretched felt roof over a timber smoke wheel. Tension straps run
    // from the rim to the eaves and continue down to pegs in the ground.
    const cloth=mixc(wallCol,'#fff2d7',.24), band=mixc(pal.cloth[0],'#9e482c',.51);
    const gold=css(pal.vellum2,.84);
    poly(c,[-w*.45,0,-w*.443,-h*.56,w*.443,-h*.56,w*.45,0]);
    c.fillStyle=cylinderGrad(c,-w*.46,w*.46,cloth,.03,.56); c.fill();
    for(let i=-6;i<6;i++) {
      const u=w*.075*i;
      c.fillStyle=ramp(c,u,0,u+w*.075,0,'#331c1529','#f8dca314','#180a0c13');
      c.fillRect(u,-h*.52,w*.075,h*.52);
      for(const d of [-1,1]) line(c,u,-h*.12,u+w*.075,-h*(d<0?.35:.27),'#4c271b43',1.3);
    }
    c.fillStyle=ramp(c,0,-h*.55,0,0,'#261511bc','#3b1e1300','#2b141451');
    c.fillRect(-w*.45,-h*.55,w*.9,h*.55);
    for(const y of [.084,.33]) {
      fillR(c,-w*.45,-h*y,w*.9,h*.058,band);
      braid(c,-w*.45,-h*y,w*.9,h*.058,gold);
    }
    for(const u of [-.39,-.23,.23,.39]) {
      line(c,w*u,-h*.46,w*u,0,'#60402b',2.4);
      line(c,w*u,-h*.46,w*u-2,0,'#e1bd7d',.94);
    }
    c.beginPath(); c.moveTo(-w*.49,-h*.52);
    c.quadraticCurveTo(-w*.45,-h*.72,-w*.105,-h*.922);
    c.lineTo(w*.105,-h*.922);
    c.quadraticCurveTo(w*.45,-h*.72,w*.49,-h*.52);
    c.quadraticCurveTo(0,-h*.458,-w*.49,-h*.52); c.closePath();
    c.fillStyle=ramp(c,-w*.45,-h*.88,w*.46,-h*.6,css(mulc(cloth,.73)),css(cloth),css(mulc(cloth,.69))); c.fill();
    c.save(); c.clip();
    for(let i=-5;i<=5;i++){
      const u=w*i*.088;
      poly(c,[u*.22,-h*.94,u-w*.079,-h*.47,u,-h*.49]);
      c.fillStyle=ramp(c,u-w*.075,0,u,0,'#fbe5b71b','#55331f11','#391d152c'); c.fill();
      c.beginPath(); c.moveTo(u*.22,-h*.92); c.quadraticCurveTo(u*.81,-h*.72,u,-h*.49);
      c.strokeStyle=i%2?'#4831284f':'#44332789'; c.lineWidth=i%2?1.1:2.4; c.stroke();
    }
    c.restore();
    for(const y of [.51,.475]) {
      c.beginPath(); c.moveTo(-w*.49,-h*y);
      c.quadraticCurveTo(0,-h*(y-.06),w*.49,-h*y);
      c.strokeStyle=css(y>.5?band:pal.woodD); c.lineWidth=h*.038; c.stroke();
    }
    for(let i=-10;i<=10;i++) {
      const y=h*(-.441-.03*i*i/100);
      line(c,w*i*.047,y,w*i*.047,y+h*.035,band,2.45);
      stud(c,w*i*.047,y,h*.009);
    }
    for(const d of [-1,1]) {
      line(c,w*.47*d,-h*.53,w*.57*d,0,'#523521',2);
      line(c,w*.47*d,-h*.53,w*.57*d-1,0,'#f0d8a7',.92);
      line(c,w*.57*d,0,w*.582*d,-h*.059,pal.woodD,4);
    }
    if(winter) {
      c.beginPath(); c.moveTo(-w*.394,-h*.65);
      c.quadraticCurveTo(0,-h*1.18,w*.394,-h*.65);
      c.quadraticCurveTo(w*.34,-h*.62,w*.11,-h*.824);
      c.quadraticCurveTo(-w*.12,-h*.86,-w*.394,-h*.65); c.fillStyle='#e6ebeedc'; c.fill();
    }
    const [,vent]=hutVent(p);
    for(const [v,rx,ry,col] of [[.021,.12,.04,pal.woodD],[0,.116,.036,pal.woodL],[0,.092,.023,pal.ink]]) {
      ell(c,0,vent+v*h,rx*w,ry*h); c.fillStyle=css(col); c.fill();
    }
    for(let j=-2;j<=2;j++)line(c,w*.037*j,vent-h*.015,w*.037*j,vent+h*.016,pal.wood,1.35);
    // Recessed entrance under a slightly raised woven flap.
    fillR(c,-w*.111,-h*.39,w*.222,h*.39,pal.woodDD);
    fillR(c,-w*.093,-h*.371,w*.186,h*.371,pal.ink);
    const drop=h*(p.lordly?.225:.288);
    woven(c,-w*.088,-h*.355,w*.176,drop,[pal.cloth[3],pal.cloth[0],pal.cloth[2],pal.cloth[1]],r);
    c.fillStyle=ramp(c,-w*.088,0,w*.088,0,'#26191687','#4c291425','#31161675','#4625141e','#23141b86');
    c.fillRect(-w*.088,-h*.355,w*.176,drop);
    plank(c,-w*.125,-h*.4,w*.25,h*.038,pal.wood,r);
    for(const d of [-1,1])stud(c,w*.1*d,-h*.382,h*.012);
    shadow(c,0,0,w*.196,h*.038,.7);
    return;
  }
  // walls
  fillR(c, -w * 0.42, -wallH, w * 0.84, wallH, css(wallCol));
  if (roof === 'stone') { for (let y = 0; y > -wallH; y -= 16) { let x = -w * 0.42 + r.next() * 8; while (x < w * 0.42) { const bw = 18 + r.next() * 20; fillR(c, x + 1, y - 15, Math.min(bw, w * 0.42 - x) - 2, 14, css(mulc(wallCol, 0.65 + r.next() * 0.35))); x += bw; } } }
  else if (roof === 'slate' || roof === 'thatch') { c.strokeStyle = css(mulc(pal.wood, 0.4)); c.lineWidth = w * 0.02; c.strokeRect(-w * 0.42, -wallH, w * 0.84, wallH); c.beginPath(); c.moveTo(-w * 0.42, -wallH * 0.5); c.lineTo(w * 0.42, -wallH * 0.5); c.moveTo(-w * 0.42, 0); c.lineTo(-w * 0.2, -wallH * 0.5); c.moveTo(w * 0.42, 0); c.lineTo(w * 0.2, -wallH * 0.5); c.stroke(); }
  else if (roof === 'turf') { for (let x = -w * 0.42; x < w * 0.42; x += w * 0.07) plank(c, x, -wallH, w * 0.07 + 0.5, wallH, mulc(pal.wood, 0.55 + r.next() * 0.15), r, true); }
  // side wall (depth)
  poly(c, [d * w * 0.42, 0, d * w * 0.5, -h * 0.03, d * w * 0.5, -wallH - h * 0.04, d * w * 0.42, -wallH]); c.fillStyle = css(mulc(wallCol, 0.62)); c.fill();
  // roof
  const ry = -wallH;
  // The shaft rises behind the roof plane. The carved lintel and corner
  // stones catch the light, the masonry directly under the eaves stays cool.
  const [cx,cy]=hutVent(p), shaft=w*.04;
  c.fillStyle=ramp(c,cx-shaft,0,cx+shaft,0,css(pal.stoneD),css(pal.stone),css(pal.stoneD));
  c.fillRect(cx-shaft,cy,shaft*2,ry-cy);
  for(let v=cy+7;v<ry;v+=10) line(c,cx-shaft,v,cx+shaft,v,'#20130c5e',1.3);
  fillR(c,cx-shaft*1.27,cy,shaft*2.54,6,pal.stoneD);
  line(c,cx-shaft,cy,cx+shaft,cy,'#1c1110',2.5);
  if (roof === 'flat') {
    c.fillStyle=ramp(c,0,ry-h*.08,0,ry,css(pal.vellum),css(wallCol),css(mulc(wallCol,.67)));
    c.fillRect(-w*.45,ry-h*.08,w*.9,h*.08);
    braid(c,-w*.45,ry-h*.058,w*.9,h*.032,'#f0c38a');
    for (let i=0;i<6;i++) {
      const x=w*(i*.16-.4);
      fillR(c,x-w*.013,ry-h*.03,w*.026,h*.05,pal.woodD);
      line(c,x-w*.012,ry-h*.029,x+w*.012,ry-h*.029,pal.woodL,1.5);
    }
    for(const s of [-1,1]) for(let j=0;j<7;j++) {
      const bw=w*(j%2?.039:.065);
      fillR(c,s*w*.42,-wallH*(j+1)/7,-bw*s,wallH/7-1,css(mulc(wallCol,.74),.6));
    }
    for(let j=0;j<64;j++) {
      const x=(r.next()-.5)*w*.8,y=-r.next()*wallH;
      line(c,x,y,x+r.float(1,6),y,j%2?'#542f2150':'#fff1d17a',1.6);
    }
  } else {
    const rc = roof === 'thatch' ? pal.straw : roof === 'turf' ? mixc('#4a5a2a', '#6a6a3a', 0.3) : roof === 'slate' ? C('#4a4c52') : roof === 'tile' ? C('#9a4a2a') : mulc(pal.straw, 0.85);
    const peak = ry - h * (roof === 'turf' ? 0.3 : 0.5);
    poly(c, [-w * 0.52, ry + h * 0.03, 0, peak, w * 0.52, ry + h * 0.03]);
    c.fillStyle = lg(c, 0, peak, 0, ry, [[0, css(mixc(rc, '#fff4d0', 0.12))], [1, css(mulc(rc, 0.6))]]); c.fill();
    c.save(); poly(c, [-w * 0.52, ry + h * 0.03, 0, peak, w * 0.52, ry + h * 0.03]); c.clip();
    c.strokeStyle = css(mulc(rc, 0.55), 0.7); c.lineWidth = roof === 'thatch' ? 1.2 : 1.6;
    if (roof === 'thatch' || roof === 'turf') {
      for(let i=0;i<540;i++) {
        const x=(r.next()-.5)*w,y=peak+r.next()*(ry-peak);
        line(c,x,y,x*1.14,y+r.float(9,22),i%2?'#ffe5a048':'#42321e66',r.float(.7,2));
      }
    } else {
      const tile=w/(roof==='tile'?22:16), step=tile*.62;
      for(let j=0;j*step<ry-peak+step;j++) {
        const y=ry+h*.03-j*step;
        for(let x=-w*.58+j%2*tile/2;x<w*.53;x+=tile) {
          rrect(c,x,y-step*1.5,tile-.7,step*1.44,roof==='tile'?tile*.29:1);
          c.fillStyle=ramp(c,x,y,x+tile,y,css(mulc(rc,.56)),css(mulc(rc,r.float(.86,1.23))),css(mulc(rc,.7))); c.fill();
          line(c,x+tile*.15,y-1,x+tile*.84,y-1,'#180d154d',1.3);
        }
      }
    }
    c.fillStyle=ramp(c,-w*.44,0,w*.41,0,'#ffefca4d','#63291b15','#18091977'); c.fillRect(-w/2,peak,w,h);
    c.restore();
    for (const s of [-1,1]) {
      line(c,0,peak,s*w*.52,ry+h*.03,pal.woodD,5);
      line(c,0,peak-2,s*w*.52,ry+h*.03-2,pal.woodL,1.8);
    }
    plank(c,-w*.52,ry+h*.012,w*1.04,h*.035,pal.woodD,r);
    if (winter) { poly(c, [-w * 0.46, ry - h * 0.02, 0, peak - 2, w * 0.46, ry - h * 0.02, w * 0.3, ry - h * 0.08, 0, peak + h * 0.06, -w * 0.3, ry - h * 0.08]); c.fillStyle = 'rgba(234,240,246,0.95)'; c.fill(); }
  }
  c.fillStyle=ramp(c,0,-wallH,0,0,'#4e2d1b87','#f9dfae00','#46251860');
  c.fillRect(-w*.42,-wallH,w*.84,wallH);
  const dx = -d*w*.15;
  plank(c,dx-w*.11,-h*.382,w*.22,h*.042,pal.woodD,r);
  for(const s of [-1,1]) stud(c,dx+w*s*.088,-h*.362,2);
  rrect(c,dx-w*.08,-h*.34,w*.16,h*.34,w*.03);
  c.save(); c.clip();
  for(let i=-2;i<2;i++) plank(c,dx+w*.04*i,-h*.34,w*.04,h*.34,mulc(pal.wood,.63+r.next()*.2),r,true);
  c.restore(); c.lineWidth=3; c.strokeStyle=css(pal.woodDD); c.stroke();
  for(const v of [.09,.26]) {
    line(c,dx-w*.08,-v*h,dx+w*.08,-v*h,'#302624',4);
    for(const sign of [-1,1]) stud(c,dx+w*.056*sign,-v*h,1.45);
  }
  stud(c,dx+w*.05,-h*.16,2.7);
  const wx = d * w * 0.2;
  for(const s of [-1,1]) {
    const x=wx+s*w*.1;
    plank(c,x-w*.032,-wallH*.72,w*.064,wallH*.3,pal.wood,r,true);
    for(const v of [.69,.45]) line(c,x-w*.03,-wallH*v,x+w*.03,-wallH*v,pal.woodDD,2.6);
  }
  plank(c,wx-w*.09,-wallH*.42,w*.18,wallH*.047,pal.woodD,r);
  fillR(c, wx - w * 0.06, -wallH * 0.72, w * 0.12, wallH * 0.3, '#160c06');
  fillR(c, wx - w * 0.07, -wallH * 0.74, w * 0.14, wallH * 0.04, css(mulc(pal.wood, 0.4)));
  line(c, wx, -wallH * 0.72, wx, -wallH * 0.42, css(mulc(pal.wood, 0.4)), 2);
  line(c,wx-w*.06,-wallH*.57,wx+w*.06,-wallH*.57,pal.woodD,2);
  p._win = { x: p.x + wx, y: p.y - wallH * 0.57, w: w * 0.12, h: wallH * 0.3 };
}

// Broken, seeded leaf edges. Distant crowns only need their silhouette.
function bough(c,x,y,w,h,r,tint,near) {
  const n=near?44:17;
  c.beginPath();
  for(let i=0;i<n;i++){
    const a=i*TAU/n, radius=r.float(.72,1.06)+.08*Math.sin(a*5);
    c.lineTo(x+w*radius*Math.cos(a),y+h*radius*Math.sin(a));
  }
  c.closePath();
  c.fillStyle=near?ramp(c,x-w*.4,y-h,x+w*.3,y+h,css(mixc(tint,'#cfca68',.31)),css(tint),css(mulc(tint,.55))):css(tint);
  c.fill();
  if(!near)return;
  for(let j=0;j<4;j++){
    c.fillStyle=j%2?'#e7d97642':'#14221557'; c.beginPath();
    for(let k=0;k<22;k++){
      const a=r.next()*TAU, radius=Math.sqrt(r.next());
      const u=x+Math.cos(a)*w*radius,v=y+Math.sin(a)*h*radius;
      c.moveTo(u-3,v);c.quadraticCurveTo(u,v-7,u+6,v-4);c.quadraticCurveTo(u+2,v+1,u-3,v);
    }
    c.fill();
  }
}

function drawTree(c, p, E) {
  const w = p.w, h = p.h, pal = E.pal, r = new RNG(p.seed), s = E.L.season, cul = E.L.culture;
  const conifer = p.conifer || cul === 'north' || cul === 'forest' || cul === 'highland';
  const palm = cul === 'desert';
  shadow(c, 0, 0, w * 0.45, h * 0.03, 0.4);
  const trunk = mulc(pal.wood, 0.45);
  if (palm) {
    c.strokeStyle = css(mixc(trunk, '#8a7050', 0.4)); c.lineWidth = w * 0.06; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(w * 0.1, -h * 0.5, -w * 0.05, -h * 0.9); c.stroke();
    // Let individual date leaflets fall away from the central rib.
    for(let i=0;i<10;i++) {
      const d=i%2?1:-1, len=w*(.48-i*.032), rise=w*(.08+i*.032);
      const dye=mixc('#324b29','#849041',r.next());
      for(let j=1;j<=19;j++) {
        const t=j/19, x=-w*.05+d*len*t, y=-h*.9-rise*t*(2-1.65*t)+w*.18*t*t;
        const tip=y+w*(.06+.08*r.next())*(1-t*.68);
        poly(c,[x,y,x+d*len*.07,y+1,x+d*len*.1,tip]);
        c.fillStyle=css(mulc(dye,.78+.42*r.next())); c.fill();
        const q=t-1/19;
        line(c,x-d*len/19,-h*.9-rise*q*(2-1.65*q)+w*.18*q*q,x,y,dye,2);
      }
    }
    return;
  }
  poly(c,[-w*.096,0,-w*.05,-h*.042,-w*.033,-h*.36,w*.033,-h*.36,w*.043,-h*.05,w*.08,0]);
  c.fillStyle=cylinderGrad(c,-w*.05,w*.05,trunk,.13); c.fill();
  for(let j=-2;j<3;j++)line(c,w*j*.012,-h*.33,w*j*.022,-h*.013,'#2f181774',2);
  if (conifer) {
    const col = s === 'winter' ? C('#2a3a32') : C('#2a3e2a');
    for (let i = 0; i < 4; i++) {
      const y0 = -h * (0.18 + i * 0.2), y1 = y0 - h * 0.34, hw = w * (0.5 - i * 0.1);
      for(let j=6;j>=0;j--) {
        const v=(j+1)/7,span=hw*v,y=lerp(y1,y0,v);
        for(const d of [-1,1]) {
          c.beginPath(); c.moveTo(0,y1);
          c.quadraticCurveTo(d*span*.36,y-h*.056,d*span*1.17,y+h*.031);
          const needles=6+3*j;
          for(let k=needles;k>=0;k--) {
            const x=span*k/needles;
            const tip=y+h*(k%2 ? .054 : .029)+h*r.float(-.019,.018);
            c.lineTo(d*x,tip);
          }
          c.closePath();
          c.fillStyle=ramp(c,0,y-h*.08,0,y+h*.05,css(mulc(col,.64)),css(mixc(col,'#a2b27f',d<0 ? .31 : .15)),css(mulc(col,.77))); c.fill();
          if(s==='winter') {
            c.beginPath(); c.moveTo(0,y-h*.014);
            c.quadraticCurveTo(d*span*.43,y-h*.032,d*span*1.13,y+h*.03);
            c.strokeStyle='#eaf0efc9'; c.lineWidth=3; c.stroke();
          }
        }
      }
    }
    return;
  }
  const leaf = s === 'autumn' ? [C('#a8642a'), C('#8a3a1a'), C('#c8902a')] : s === 'spring' ? [C('#6a8a3a'), C('#8aa05a'), C('#5a7a32')] : [C('#3e5a2a'), C('#4e6a32'), C('#2e4a22')];
  for(const i of [-2,2,0,-1,1]) {
    const x=i*w*.158, y=-h*(.82-Math.abs(i)*.114+r.float(-.04,.04));
    const j=x*.42+w*r.float(-.05,.05);
    line(c,0,-h*.316,j,-h*.472,trunk,w*.035);
    line(c,j,-h*.472,x,y,trunk,w*.022);
    for(let k=-2;k<=2;k++) {
      const u=x+k*w*.065,v=y-h*r.float(.04,.15);
      line(c,x,y,u,v,trunk,w*.011);
      for(const d of [-1,1]) line(c,u,v,u+w*d*.05,v-h*.057,trunk,1.8);
      if(s!=='winter')bough(c,u,v,w*r.float(.11,.19),w*r.float(.096,.18),r,r.pick(leaf),true);
    }
  }
}

function drawTent(c, p, E) {
  const w = p.w, h = p.h, pal = E.pal, r = new RNG(p.seed), t = p.tent, c1 = C(p.c1), c2 = C(p.c2), winter = E.L.season === 'winter';
  shadow(c, 0, 0, w * 0.58, h * 0.07, 0.45);
  if (t === 'yurt') { drawHut(c, { ...p, roof: 'yurt', h: h * 1.05 }, E); return; }
  if (t === 'bedouin') {
    c.beginPath(); c.moveTo(-w * 0.52, 0); c.lineTo(-w * 0.5, -h * 0.55); c.quadraticCurveTo(-w * 0.25, -h * 0.75, 0, -h * 0.62); c.quadraticCurveTo(w * 0.25, -h * 0.75, w * 0.5, -h * 0.55); c.lineTo(w * 0.52, 0); c.closePath();
    const tent=mixc('#36241b',c1,.19);
    c.fillStyle=cylinderGrad(c,-w*.52,w*.52,tent,.13,.62); c.fill();
    for(const side of [-1,1]) {
      line(c,side*w*.49,-h*.54,side*w*.68,0,'#ba946b',1.8);
      line(c,side*w*.68,-h*.05,side*w*.68,0,pal.woodD,4);
    }
    braid(c,-w*.49,-h*.52,w*.98,h*.054,'#cead75');
    for (let i = 0; i < 6; i++) line(c, -w * 0.5 + i * w * 0.2, -h * 0.6, -w * 0.5 + i * w * 0.2, -h * 0.05, css('#120c08', 0.5), 1.4);
    fillR(c, -w * 0.4, -h * 0.42, w * 0.8, h * 0.42, css('#0e0806', 0.8));
    woven(c, -w * 0.3, -h * 0.25, w * 0.6, h * 0.16, [pal.cloth[3], pal.cloth[0], pal.cloth[2], pal.cloth[1]], r);
    return;
  }
  if (t === 'pavilion' || p.lordly) {
    const wallH = h * 0.5;
    for (let i = 0; i < 10; i++) { const x0 = -w * 0.45 + i * w * 0.09; fillR(c, x0, -wallH, w * 0.09 + 0.5, wallH, css(i % 2 ? c2 : c1)); }
    c.fillStyle = lg(c, -w / 2, 0, w / 2, 0, [[0, 'rgba(0,0,0,0.35)'], [0.4, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.4)']]); c.fillRect(-w * 0.45, -wallH, w * 0.9, wallH);
    c.beginPath(); c.moveTo(-w * 0.5, -wallH); c.quadraticCurveTo(-w * 0.15, -h * 0.75, 0, -h); c.quadraticCurveTo(w * 0.15, -h * 0.75, w * 0.5, -wallH); c.closePath(); c.fillStyle = css(c1); c.fill();
    c.save(); c.clip();
    for(let j=-5;j<5;j++) {
      poly(c,[0,-h,w*j*.1,-wallH,w*(j+1)*.1,-wallH]);
      c.fillStyle=cylinderGrad(c,w*j*.1,w*(j+1)*.1,j%2?c1:c2,.07,.75); c.fill();
    }
    c.restore(); braid(c,-w*.45,-wallH,w*.9,h*.044);
    for (let i = 0; i < 10; i++) { const x0 = -w * 0.5 + i * w * 0.1; c.beginPath(); c.moveTo(x0, -wallH); c.quadraticCurveTo(x0 + w * 0.05, -wallH + h * 0.06, x0 + w * 0.1, -wallH); c.fillStyle = css(i % 2 ? c1 : c2); c.fill(); }
    line(c, 0, -h, 0, -h * 1.18, mulc(pal.wood, 0.5), 3);
    poly(c, [0, -h * 1.18, w * 0.12, -h * 1.13, 0, -h * 1.08]); c.fillStyle = css(c2); c.fill();
    poly(c, [-w * 0.09, 0, 0, -wallH * 0.95, w * 0.09, 0]); c.fillStyle = '#140c08'; c.fill();
    if (winter) { c.beginPath(); c.moveTo(-w * 0.4, -wallH - h * 0.05); c.quadraticCurveTo(0, -h * 0.98, w * 0.4, -wallH - h * 0.05); c.quadraticCurveTo(0, -h * 0.8, -w * 0.4, -wallH - h * 0.05); c.fillStyle = 'rgba(234,240,246,0.9)'; c.fill(); }
    for (const s of [-1, 1]) line(c, s * w * 0.5, -wallH, s * w * 0.68, 0, 'rgba(200,190,160,0.6)', 1);
    return;
  }
  // A-frame
  poly(c, [-w * 0.5, 0, 0, -h, w * 0.5, 0]); c.fillStyle = lg(c, -w / 2, 0, w / 2, 0, [[0, css(mulc(c2, 0.55))], [0.5, css(mixc(c2, '#fff4dc', 0.1))], [1, css(mulc(c2, 0.5))]]); c.fill();
  for (let i = 1; i < 4; i++) line(c, -w * 0.5 * (1 - i / 4), -h * i / 4, w * 0.5 * (1 - i / 4), -h * i / 4, css(mulc(c2, 0.6), 0.5), 1);
  for(const side of [-1,1]) {
    line(c,0,-h,side*w*.34,0,'#452d2347',2);
    braid(c,side>0?w*.17:-w*.44,-h*.105,w*.27,h*.05);
  }
  poly(c, [-w * 0.13, 0, 0, -h * 0.7, w * 0.13, 0]); c.fillStyle = '#120a06'; c.fill();
  poly(c, [0, -h * 0.7, w * 0.16, 0, w * 0.06, 0]); c.fillStyle = css(mulc(c2, 0.75)); c.fill();
  line(c, 0, -h, 0, -h * 1.1, mulc(pal.wood, 0.5), 3);
  if (winter) { poly(c, [-w * 0.28, -h * 0.44, 0, -h - 1, w * 0.28, -h * 0.44, 0, -h * 0.62]); c.fillStyle = 'rgba(234,240,246,0.9)'; c.fill(); }
  for (const s of [-1, 1]) line(c, s * w * 0.35, -h * 0.3, s * w * 0.62, 0, 'rgba(200,190,160,0.6)', 1);
}

function drawHorse(c, p, E) {
  const w = p.w, h = p.h, d = p.flip ? -1 : 1, pal = E.pal;
  const col = C(['#4a3022', '#2a2018', '#7a5a3a', '#8a8078'][p.seed % 4]);
  // Horses face their tether regardless of the mirrored camp layout.
  shadow(c, 0, 0, w * 0.5, h * 0.05, 0.45);
  c.save(); c.scale(d, 1);
  // Work in horse-local coordinates. The hind legs bend at the hock, the
  // forelegs at the knee, and all four hoof soles share the ground plane.
  c.save(); c.scale(w / 270, h / 205);
  const dark = mulc(col, .48), hair = mulc(col, .36);
  c.lineJoin = c.lineCap = 'round';
  for (const [x, knee, foot, shade] of [[-64, -67, -63, .6], [57, 57, 48, .6], [-73, -87, -84, .9], [75, 79, 80, .95]]) {
    const coat = mulc(col, shade);
    const hip=x+(x<0?8:-1), radius=x<0?13:9;
    shadow(c,foot,0,15,3,.74);
    c.beginPath(); c.moveTo(x-radius,-109);
    c.quadraticCurveTo(hip-radius,-86,knee-6,-53);
    c.quadraticCurveTo(knee-7,-47,knee-4,-44);
    c.lineTo(foot-4,-20); c.quadraticCurveTo(foot-7,-15,foot-2,-8);
    c.lineTo(foot+5,-8); c.quadraticCurveTo(foot+2,-17,foot+4,-21);
    c.lineTo(knee+4,-44); c.quadraticCurveTo(knee+7,-48,knee+5,-54);
    c.quadraticCurveTo(hip+radius,-81,x+radius,-109); c.closePath();
    c.fillStyle=ramp(c,x,-98,knee,-11,css(coat),css(mixc(coat,'#f1b679',.15)),css(coat),css(dark)); c.fill();
    line(c,knee+3,-47,foot+2,-22,'#f4bc6e40',1.3);
    poly(c,[foot-4,-10,foot+5,-10,foot+10,-2,foot+9,0,foot-5,0]);
    c.fillStyle=ramp(c,foot-5,0,foot+8,0,'#211916','#4f3b2e','#211916'); c.fill();
    line(c,foot-4,-2,foot+8,-2,'#a3846555',1);
  }
  c.beginPath(); c.moveTo(-77, -146); c.bezierCurveTo(-111, -141, -92, -67, -121, -42);
  c.bezierCurveTo(-88, -52, -107, -109, -67, -128);
  c.fillStyle = css(hair); c.fill();
  c.beginPath(); c.moveTo(-94, -110);
  c.bezierCurveTo(-94, -181, -37, -134, 22, -147); c.lineTo(70, -154);
  c.bezierCurveTo(117, -110, 66, -83, 5, -83);
  c.bezierCurveTo(-28, -84, -68, -111, -82, -94); c.closePath();
  c.fillStyle = ramp(c, 0, -155, 0, -83, css(mixc(col, '#f9d092', .23)), css(col), css(dark)); c.fill();
  c.beginPath(); c.moveTo(39, -146);
  c.quadraticCurveTo(65, -198, 98, -198); c.lineTo(109, -195);
  c.lineTo(137, -158); c.quadraticCurveTo(139, -143, 126, -145);
  c.lineTo(101, -162); c.quadraticCurveTo(89, -120, 66, -102); c.lineTo(39, -112);
  c.fillStyle = ramp(c, 69, -194, 87, -108, css(col), css(mixc(col, '#ffc680', .12)), css(col)); c.fill();
  // Shoulder and haunch follow the legs. Broken highlights suggest the
  // direction of the coat without tracing an outline around the animal.
  c.beginPath(); c.moveTo(-81,-96); c.bezierCurveTo(-112,-148,-60,-173,-51,-116);
  c.quadraticCurveTo(-54,-99,-64,-84); c.lineTo(-72,-81); c.closePath();
  c.fillStyle=ramp(c,-88,-138,-58,-90,css(mixc(col,'#ffe3bb',.23)),css(col),css(mulc(col,.72))); c.fill();
  c.beginPath(); c.moveTo(42,-124); c.quadraticCurveTo(43,-158,91,-175);
  c.quadraticCurveTo(70,-144,79,-111); c.quadraticCurveTo(44,-77,42,-124);
  c.fillStyle=ramp(c,47,-119,79,-142,'#ffe0ae10','#ffc88530','#36222609'); c.fill();
  for(let i=0;i<6;i++){
    c.beginPath(); c.moveTo(-81-i,-140); c.bezierCurveTo(-113-i,-108,-92-i,-66,-120+i,-45+i);
    c.strokeStyle=i%2?'#d4a77440':'#120d16aa'; c.lineWidth=1.4; c.stroke();
  }
  c.beginPath(); c.moveTo(32, -143); c.quadraticCurveTo(67, -210, 103, -196);
  c.quadraticCurveTo(76, -192, 50, -146); c.fillStyle = css(hair); c.fill();
  for(let i=0;i<10;i++) {
    const u=38+i*5.5,v=-152-i*8+i*i*.36;
    c.beginPath(); c.moveTo(u,v); c.quadraticCurveTo(u+4,v+5,u-12,v+20-i*.8);
    c.strokeStyle=i%2?css(hair):css(col); c.lineWidth=3.4; c.stroke();
  }
  poly(c, [88, -194, 87, -211, 99, -194, 103, -210, 109, -192]);
  c.fillStyle = css(col); c.fill();
  ell(c, 109, -180, 3.2, 2.3); c.fillStyle = '#100e0b'; c.fill();
  ell(c, 110, -181, .9, .9); c.fillStyle = '#fff4cd'; c.fill();
  ell(c, 132, -155, 2.8, 2); c.fillStyle = css(hair); c.fill();
  line(c,125,-148,135,-151,hair,1.4);
  line(c,113,-186,133,-162,'#ffe2b24d',2.4);
  line(c, 95, -194, 103, -165, pal.leather, 3);
  line(c, 103, -165, 121, -155, pal.leather, 3);
  line(c, 121, -155, 131, -165, pal.leather, 3);
  ell(c, 121, -155, 3, 3); c.fillStyle = css(pal.gold); c.fill();
  stud(c,103,-165,3.1); stud(c,95,-193,2.4);
  rrect(c,-40,-150,79,42,7); c.fillStyle='#160f1277'; c.fill();
  rrect(c,-38,-149,76,39,6); c.fillStyle=cylinderGrad(c,-38,38,pal.cloth[0],.17,.47); c.fill();
  braid(c, -37, -120, 75, 8, css(pal.goldHi));
  for(const s of [-1,1]){
    rosette(c,s*21,-130,8,css(pal.goldHi),css(pal.oxblood));
    line(c,s*34,-144,s*34,-120,pal.gold,1.7);
    for(let j=0;j<3;j++)line(c,s*31,-112,s*(28+j*3),-103,pal.oxblood,1.5);
  }
  fillR(c, -5, -144, 8, 61, mulc(pal.leather, .8));
  line(c,-3,-137,-3,-85,'#bf885c',1.2);
  line(c,15,-145,10,-106,pal.leather,4);
  c.beginPath(); c.moveTo(3,-93); c.quadraticCurveTo(10,-118,17,-93); c.closePath();
  c.strokeStyle='#d3b786'; c.lineWidth=2; c.stroke();
  c.beginPath(); c.moveTo(-32,-143); c.lineTo(-35,-162); c.lineTo(-28,-164);
  c.bezierCurveTo(-24,-148,21,-148,24,-164); c.lineTo(31,-161); c.lineTo(28,-143); c.closePath();
  c.fillStyle=ramp(c,0,-163,0,-143,'#ae7b4c','#643b29','#3b2119'); c.fill();
  for(const u of [-26,-19,-4,12,20]) stud(c,u,-146,1.5);
  c.restore();
  // picket post & rope
  plank(c,w*.62,-h*.55,w*.03,h*.55,pal.woodD,new RNG(p.seed),true);
  for(let i=0;i<3;i++)line(c,w*.617,-h*.5+i*3,w*.655,-h*.5+i*3-1,'#b89d65',2);
  c.beginPath(); c.moveTo(w * 121 / 270, -h * 155 / 205);
  c.quadraticCurveTo(w * .54, -h * .35, w * .63, -h * .5);
  c.strokeStyle = '#b89d65'; c.lineWidth = 1.8; c.stroke();
  c.restore();
}

// =============================================================================================
// architecture: walls, windows, wall decor
// =============================================================================================
const X0 = -PAD_X, X1 = W + PAD_X, Y0 = -PAD_Y;

function blotches(c, r, col, n, x0, y0, x1, y1, a = 0.07, size = 70) {
  for (let i = 0; i < n; i++) {
    const x = x0 + r.next() * (x1 - x0), y = y0 + r.next() * (y1 - y0), rr = size * (0.4 + r.next());
    c.fillStyle = rg(c, x, y, 0, rr, [[0, css(r.chance(0.5) ? mulc(col, 0.7) : mixc(col, '#fff8e8', 0.3), a)], [1, css(col, 0)]]);
    c.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
}
function beamH(c, y, h, col, r) { plank(c, X0, y, X1 - X0, h, col, r); fillR(c, X0, y + h - 2, X1 - X0, 2, css(mulc(col, 0.4))); }
function ceiling(c, L, E, r, bottom, col) {
  c.fillStyle = lg(c, 0, Y0, 0, bottom, [[0, css(mulc(col, 0.3))], [1, css(mulc(col, 0.6))]]); c.fillRect(X0, Y0, X1 - X0, bottom - Y0);
  for (let x = X0; x < X1; x += 34) line(c, x, Y0, x + 6, bottom, css(mulc(col, 0.25), 0.6), 1.2);
  for (let x = X0 + 30; x < X1; x += 150) { fillR(c, x, bottom - 24, 30, 24, css(mulc(col, 0.5))); fillR(c, x, bottom - 24, 30, 3, css(mixc(col, '#f0d8a8', 0.2))); }
}

function wallTimber(c, L, E, r) {
  const pal = E.pal, fy = L.floorY;
  c.fillStyle = lg(c, 0, Y0, 0, fy, [[0, css(mulc(pal.plaster, 0.72))], [0.55, css(pal.plaster)], [1, css(mulc(pal.plaster, 0.8))]]); c.fillRect(X0, Y0, X1 - X0, fy - Y0);
  blotches(c, r, pal.plaster, 110, X0, 120, X1, fy);
  const beam = mulc(pal.wood, 0.42);
  const posts = [];
  for (let x = X0 + 30; x < X1; x += 220 + r.next() * 50) posts.push(x);
  c.lineCap = 'butt';
  for (let i = 0; i < posts.length - 1; i++) {
    const a = posts[i] + 13, b = posts[i + 1] - 13;
    if (i % 3 === 0) { c.strokeStyle = css(mulc(beam, 0.95)); c.lineWidth = 17; c.beginPath(); c.moveTo(a, fy - 34); c.lineTo(b, 320); c.stroke(); }
    else if (i % 3 === 1) { c.strokeStyle = css(mulc(beam, 0.95)); c.lineWidth = 15; c.beginPath(); c.moveTo(a, 330); c.lineTo((a + b) / 2, 140); c.lineTo(b, 330); c.stroke(); }
  }
  beamH(c, 318, 22, beam, r);
  for (const x of posts) plank(c, x - 13, 120, 26, fy - 120, mulc(beam, 0.9 + r.next() * 0.15), r, true);
  beamH(c, fy - 34, 34, mulc(beam, 0.85), r);
  ceiling(c, L, E, r, 124, pal.wood);
  beamH(c, 104, 26, beam, r);
  if (L.wealth > 0.55) { for (let x = X0; x < X1; x += 36) plank(c, x, fy - 120, 36, 86, mulc(pal.wood, 0.5 + r.next() * 0.1), r, true); fillR(c, X0, fy - 124, X1 - X0, 6, css(mulc(pal.wood, 0.4))); }
}
function wallLonghouse(c, L, E, r) {
  const pal = E.pal, fy = L.floorY;
  let x = X0;
  while (x < X1) { const w = 36 + r.next() * 20; plank(c, x, Y0, w + 0.5, fy - Y0, mulc(pal.wood, 0.42 + r.next() * 0.2), r, true); line(c, x, Y0, x, fy, css(mulc(pal.wood, 0.2)), 2); x += w; }
  // carved band of interlace
  fillR(c, X0, 296, X1 - X0, 40, css(mulc(pal.wood, 0.3)));
  c.strokeStyle = css(mixc(pal.woodL, pal.cloth[0], 0.2), 0.75); c.lineWidth = 3.2;
  for (let x2 = X0; x2 < X1; x2 += 46) { c.beginPath(); c.moveTo(x2, 316); c.bezierCurveTo(x2 + 12, 296, x2 + 23, 336, x2 + 35, 316); c.bezierCurveTo(x2 + 40, 306, x2 + 46, 310, x2 + 46, 316); c.stroke(); c.beginPath(); c.arc(x2 + 23, 316, 5, 0, TAU); c.stroke(); }
  line(c, X0, 298, X1, 298, css(mulc(pal.wood, 0.7)), 2); line(c, X0, 334, X1, 334, css(mulc(pal.wood, 0.7)), 2);
  // roof structure
  c.fillStyle = lg(c, 0, Y0, 0, 150, [[0, '#0a0806'], [1, css(mulc(pal.wood, 0.3))]]); c.fillRect(X0, Y0, X1 - X0, 150 - Y0);
  c.strokeStyle = css(mulc(pal.wood, 0.4)); c.lineWidth = 22;
  for (const s of [-1, 1]) { c.beginPath(); c.moveTo(W / 2 + s * (W / 2 + PAD_X), 150); c.lineTo(W / 2, Y0 - 260); c.stroke(); }
  c.lineWidth = 10; for (let i = 1; i < 7; i++) { const t = i / 7; c.beginPath(); c.moveTo(X0, 150 - t * 260); c.lineTo(X1, 150 - t * 260); c.strokeStyle = css(mulc(pal.wood, 0.22 + t * 0.05)); c.stroke(); }
  beamH(c, 132, 30, mulc(pal.wood, 0.45), r);
  for (let x2 = X0 + 60; x2 < X1; x2 += 300) { fillR(c, x2 - 9, Y0, 18, 140 - Y0, css(mulc(pal.wood, 0.38))); }
}
function wallLogs(c, L, E, r) {
  const pal = E.pal, fy = L.floorY;
  for (let y = fy; y > 100; y -= 44) {
    const col = mulc(pal.wood, 0.5 + r.next() * 0.15);
    c.fillStyle = lg(c, 0, y - 44, 0, y, [[0, css(mixc(col, '#e0c090', 0.15))], [0.4, css(col)], [1, css(mulc(col, 0.45))]]); c.fillRect(X0, y - 44, X1 - X0, 44);
    c.strokeStyle = css(mulc(col, 0.55), 0.5); c.lineWidth = 1;
    for (let i = 0; i < 40; i++) { const x = X0 + r.next() * (X1 - X0), yy = y - 36 + r.next() * 28; c.beginPath(); c.moveTo(x, yy); c.lineTo(x + 18 + r.next() * 30, yy + (r.next() - 0.5) * 3); c.stroke(); }
    fillR(c, X0, y - 3, X1 - X0, 3, css(mixc('#6a6a4a', '#8a7a5a', r.next()), 0.8));
  }
  ceiling(c, L, E, r, 110, pal.wood);
  beamH(c, 92, 26, mulc(pal.wood, 0.45), r);
}
function wallRubble(c, L, E, r, dark = false) {
  const pal = E.pal, fy = L.floorY;
  const base = dark ? mulc(pal.stone, 0.62) : pal.stone;
  fillR(c, X0, Y0, X1 - X0, fy - Y0, css(mulc(base, 0.35)));
  let y = fy;
  while (y > Y0) {
    const rh = 34 + r.next() * 26;
    let x = X0 - r.next() * 60;
    while (x < X1) {
      const bw = 50 + r.next() * 80, col = mulc(base, 0.62 + r.next() * 0.38);
      rrect(c, x + 2, y - rh + 2, bw - 4, rh - 4, 5); c.fillStyle = lg(c, 0, y - rh, 0, y, [[0, css(mixc(col, '#fff8e8', 0.12))], [1, css(mulc(col, 0.78))]]); c.fill();
      if (dark && r.chance(0.2)) { c.fillStyle = css('#3a4a2a', 0.35); c.fillRect(x + 4, y - rh * 0.4, bw * 0.6, rh * 0.35); }
      x += bw;
    }
    y -= rh;
  }
  if (dark) { // damp streaks & moss line
    for (let i = 0; i < 26; i++) { const x = X0 + r.next() * (X1 - X0); c.fillStyle = lg(c, 0, 0, 0, fy, [[0, 'rgba(10,14,10,0)'], [0.6, 'rgba(10,14,10,0.22)'], [1, 'rgba(30,40,20,0.35)']]); c.fillRect(x, 60 + r.next() * 200, 6 + r.next() * 18, fy); }
    // vaults
    for (const [a, b] of [[X0, 180], [180, 1000], [1000, 1600], [1600, X1]]) {
      c.beginPath(); c.moveTo(a, Y0); c.lineTo(a, 150); c.quadraticCurveTo((a + b) / 2, -40, b, 150); c.lineTo(b, Y0); c.closePath(); c.fillStyle = 'rgba(6,5,4,0.72)'; c.fill();
      c.beginPath(); c.moveTo(a, 150); c.quadraticCurveTo((a + b) / 2, -40, b, 150); c.strokeStyle = css(mulc(base, 0.55)); c.lineWidth = 18; c.stroke();
    }
    // darker cell recesses
    c.fillStyle = 'rgba(4,3,2,0.5)'; c.fillRect(180, 170, 820, fy - 170);
  } else if (L.kind !== 'keep') ceiling(c, L, E, r, 96, pal.wood);
  else { c.fillStyle = lg(c, 0, Y0, 0, 120, [[0, '#080604'], [1, 'rgba(8,6,4,0)']]); c.fillRect(X0, Y0, X1 - X0, 120 - Y0); for (let x = X0; x < X1; x += 160) fillR(c, x, Y0, 28, 110, css(mulc(pal.wood, 0.3))); beamH(c, 86, 24, mulc(pal.wood, 0.38), r); }
}
function wallArches(c, L, E, r) {
  const pal = E.pal, fy = L.floorY, cc = pal.cloth;
  c.fillStyle = lg(c, 0, Y0, 0, fy, [[0, css(mulc(pal.plaster, 0.78))], [0.6, css(pal.plaster)], [1, css(mulc(pal.plaster, 0.85))]]); c.fillRect(X0, Y0, X1 - X0, fy - Y0);
  blotches(c, r, pal.plaster, 70, X0, 140, X1, fy, 0.06);
  // arcade recesses
  for (let x = X0 + 40; x < X1; x += 270) {
    const w = 190, top = 170, bot = fy - 86;
    c.beginPath(); c.moveTo(x, bot); c.lineTo(x, top + 90); c.quadraticCurveTo(x - 14, top + 10, x + w / 2, top - 20); c.quadraticCurveTo(x + w + 14, top + 10, x + w, top + 90); c.lineTo(x + w, bot); c.closePath();
    c.fillStyle = lg(c, x, 0, x + w, 0, [[0, css(mulc(pal.plaster, 0.62))], [0.5, css(mulc(pal.plaster, 0.78))], [1, css(mulc(pal.plaster, 0.66))]]); c.fill();
    c.strokeStyle = css(mixc(pal.plaster, '#fff8e8', 0.3)); c.lineWidth = 6; c.stroke();
    c.strokeStyle = css(cc[1], 0.6); c.lineWidth = 2; c.stroke();
  }
  // tile dado with 8-point stars
  const ty = fy - 86, th = 66;
  fillR(c, X0, ty, X1 - X0, th, css(mixc(pal.plaster, '#ffffff', 0.15)));
  for (let x = X0; x < X1; x += 33) {
    const cx = x + 16.5, cy = ty + th / 2;
    for (let k = 0; k < 2; k++) { c.save(); c.translate(cx, cy); c.rotate(k * Math.PI / 4); fillR(c, -10, -10, 20, 20, css(k ? cc[1] : mixc(cc[1], '#2e4a6b', 0.5))); c.restore(); }
    ell(c, cx, cy, 5, 5); c.fillStyle = css(cc[0]); c.fill();
    fillR(c, x, ty, 33, 3, css(cc[2], 0.8)); fillR(c, x, ty + th - 3, 33, 3, css(cc[2], 0.8));
  }
  fillR(c, X0, ty - 6, X1 - X0, 6, css(mulc(pal.plaster, 0.7)));
  // carved frieze
  fillR(c, X0, 100, X1 - X0, 34, css(mulc(pal.plaster, 0.85)));
  c.strokeStyle = css(mulc(pal.plaster, 0.55)); c.lineWidth = 1.6;
  for (let x = X0; x < X1; x += 24) { c.beginPath(); c.moveTo(x, 130); c.quadraticCurveTo(x + 12, 100, x + 24, 130); c.stroke(); ell(c, x + 12, 120, 3, 3); c.stroke(); }
  // painted ceiling beams
  c.fillStyle = lg(c, 0, Y0, 0, 100, [[0, css(mulc(pal.wood, 0.3))], [1, css(mulc(pal.wood, 0.55))]]); c.fillRect(X0, Y0, X1 - X0, 100 - Y0);
  for (let x = X0; x < X1; x += 90) { fillR(c, x, Y0, 30, 100 - Y0, css(mulc(pal.wood, 0.42))); fillR(c, x + 10, 40, 10, 50, css(cc[0], 0.7)); fillR(c, x + 12, 50, 6, 30, css(cc[1], 0.8)); }
}
function wallMarble(c, L, E, r) {
  const pal = E.pal, fy = L.floorY, cc = pal.cloth, m = mixc(pal.stone, '#efe8da', 0.5);
  c.fillStyle = lg(c, 0, Y0, 0, fy, [[0, css(mulc(m, 0.75))], [0.6, css(m)], [1, css(mulc(m, 0.85))]]); c.fillRect(X0, Y0, X1 - X0, fy - Y0);
  // veined panels
  for (let x = X0; x < X1; x += 160) {
    c.strokeStyle = css(mulc(m, 0.6), 0.3); c.lineWidth = 1;
    for (let i = 0; i < 4; i++) { c.beginPath(); const sx = x + r.next() * 160; c.moveTo(sx, 160); c.bezierCurveTo(sx + 40, 260, sx - 50, 360, sx + 20, fy - 110); c.stroke(); }
    c.strokeStyle = css(mulc(m, 0.7), 0.6); c.lineWidth = 2; c.strokeRect(x + 10, 170, 140, fy - 300);
  }
  // pilasters
  for (let x = X0 + 80; x < X1; x += 320) { c.fillStyle = cylinderGrad(c, x - 20, x + 20, m, 0.2, 0.7); c.fillRect(x - 20, 150, 40, fy - 150); fillR(c, x - 28, 150, 56, 16, css(mulc(m, 0.85))); }
  // porphyry dado
  for (let x = X0; x < X1; x += 120) { fillR(c, x + 4, fy - 112, 112, 80, css(mulc(x % 240 ? cc[0] : pal.verdigris, 0.75))); c.strokeStyle = css(pal.gold, 0.7); c.lineWidth = 2; c.strokeRect(x + 10, fy - 106, 100, 68); }
  fillR(c, X0, fy - 32, X1 - X0, 32, css(mulc(m, 0.7)));
  // gold mosaic frieze with a meander
  const fy0 = 92, fh = 56;
  fillR(c, X0, fy0, X1 - X0, fh, css(mixc(pal.gold, '#6a5020', 0.2)));
  for (let x = X0; x < X1; x += 8) for (let y = fy0; y < fy0 + fh; y += 8) { if (r.chance(0.35)) fillR(c, x + 1, y + 1, 6, 6, css(r.chance(0.5) ? pal.goldHi : mulc(pal.gold, 0.8), 0.5)); }
  c.strokeStyle = css(cc[3] || pal.azure); c.lineWidth = 5;
  c.beginPath(); for (let x = X0; x < X1; x += 48) { c.moveTo(x, fy0 + 44); c.lineTo(x, fy0 + 12); c.lineTo(x + 32, fy0 + 12); c.lineTo(x + 32, fy0 + 32); c.lineTo(x + 16, fy0 + 32); c.lineTo(x + 16, fy0 + 24); } c.stroke();
  fillR(c, X0, fy0 - 6, X1 - X0, 6, css(mulc(m, 0.6))); fillR(c, X0, fy0 + fh, X1 - X0, 6, css(mulc(m, 0.6)));
  c.fillStyle = lg(c, 0, Y0, 0, fy0 - 6, [[0, '#0c0a08'], [1, css(mulc(pal.wood, 0.4))]]); c.fillRect(X0, Y0, X1 - X0, fy0 - 6 - Y0);
  for (let x = X0; x < X1; x += 120) { fillR(c, x, Y0, 120, 4, css(pal.gold, 0.6)); c.strokeStyle = css(pal.gold, 0.5); c.lineWidth = 2; c.strokeRect(x + 10, Y0 + 10, 100, fy0 - 30 - Y0); }
}
function wallFelt(c, L, E, r) {
  const pal = E.pal, fy = L.floorY, cc = pal.cloth, felt = mixc(pal.plaster, '#e8dcc0', 0.3);
  fillR(c, X0, Y0, X1 - X0, fy - Y0, css(felt));
  blotches(c, r, felt, 120, X0, Y0, X1, fy, 0.08, 90);
  // lattice wall (kerege)
  const top = 215, wood = mixc(cc[3] || pal.oxblood, pal.wood, 0.4);
  c.save(); c.beginPath(); c.rect(X0, top, X1 - X0, fy - top); c.clip();
  c.strokeStyle = css(wood); c.lineWidth = 5;
  for (let x = X0 - 400; x < X1 + 400; x += 46) { c.beginPath(); c.moveTo(x, top); c.lineTo(x + (fy - top), fy); c.stroke(); c.beginPath(); c.moveTo(x, top); c.lineTo(x - (fy - top), fy); c.stroke(); }
  for (let x = X0 - 400; x < X1 + 400; x += 46) for (let y = top; y < fy; y += 46) { ell(c, x + ((y - top) / 46 % 2 ? 23 : 0), y + 23, 3, 3); c.fillStyle = css(pal.vellum2); c.fill(); }
  c.restore();
  // roof poles radiating from the crown
  const cx = W / 2, cy = -30;
  for (let i = -26; i <= 26; i++) {
    const tx = cx + i * 52;
    c.strokeStyle = css(mixc(cc[3] || pal.oxblood, '#c8501a', 0.3)); c.lineWidth = 6;
    c.beginPath(); c.moveTo(cx + i * 4, cy + 70); c.quadraticCurveTo(cx + i * 30, top - 120 + Math.abs(i) * 2, tx, top); c.stroke();
  }
  // crown ring
  c.strokeStyle = css(mulc(pal.wood, 0.5)); c.lineWidth = 16; ell(c, cx, cy, 82, 82); c.stroke();
  c.strokeStyle = css(cc[0]); c.lineWidth = 4; ell(c, cx, cy, 92, 92); c.stroke();
  // woven band at the top of the lattice
  fillR(c, X0, top - 28, X1 - X0, 34, css(cc[3] || pal.oxblood));
  for (let x = X0; x < X1; x += 40) { c.strokeStyle = css(cc[0]); c.lineWidth = 3; c.beginPath(); c.moveTo(x + 4, top - 2); c.bezierCurveTo(x + 4, top - 26, x + 20, top - 26, x + 20, top - 12); c.bezierCurveTo(x + 20, top - 26, x + 36, top - 26, x + 36, top - 2); c.stroke(); }
  fillR(c, X0, top - 30, X1 - X0, 3, css(pal.vellum)); fillR(c, X0, top + 4, X1 - X0, 3, css(pal.vellum));
  // lower felt skirt
  fillR(c, X0, fy - 60, X1 - X0, 60, css(mulc(felt, 0.8)));
  for (let x = X0; x < X1; x += 60) { poly(c, [x, fy - 60, x + 30, fy - 40, x + 60, fy - 60]); c.fillStyle = css(cc[0], 0.6); c.fill(); }
}

const WALLS = { timber: wallTimber, longhouse: wallLonghouse, logs: wallLogs, rubble: (c, L, E, r) => wallRubble(c, L, E, r, false), dungeon: (c, L, E, r) => wallRubble(c, L, E, r, true), arches: wallArches, marble: wallMarble, felt: wallFelt };

function winPath(c, win) {
  const { x, y, w, h, shape } = win, x0 = x - w / 2, x1 = x + w / 2;
  c.beginPath();
  if (shape === 'crown') { c.arc(x, y + h / 2, w / 2, 0, TAU); return; }
  if (shape === 'pointed' || shape === 'lattice') { c.moveTo(x0, y + h); c.lineTo(x0, y + w * 0.55); c.quadraticCurveTo(x0, y + w * 0.05, x, y); c.quadraticCurveTo(x1, y + w * 0.05, x1, y + w * 0.55); c.lineTo(x1, y + h); c.closePath(); return; }
  if (shape === 'round') { c.moveTo(x0, y + h); c.lineTo(x0, y + w / 2); c.arc(x, y + w / 2, w / 2, Math.PI, 0); c.lineTo(x1, y + h); c.closePath(); return; }
  if (shape === 'slit') { c.rect(x0, y, w, h); c.rect(x - w * 1.6, y + h * 0.3, w * 3.2, w * 0.7); return; }
  c.rect(x0, y, w, h);
}
function drawWindowFrame(c, L, E, win, r) {
  const { x, y, w, h, shape } = win, pal = E.pal, st = E.st;
  const frame = ['marble', 'arches', 'rubble', 'dungeon'].includes(st.wall) ? mulc(st.wall === 'marble' ? mixc(pal.stone, '#efe8da', 0.4) : pal.stone, 0.8) : mulc(pal.wood, 0.45);
  if (shape === 'doorway') return;
  c.save(); winPath(c, win); c.clip();
  if (w >= 80 && shape !== 'crown' && shape !== 'lattice') {
    for (let a = -w/2 - h; a <= w/2 + h; a += 26) {
      for (const s of [-1,1]) line(c, x + a, y, x + a + h * s * .48, y + h, '#372a21a3', 2.4);
    }
    c.fillStyle = ramp(c, x-w/2, y, x+w/2, y+h, '#f7c86e55','#fff1d122','#6389a341');
    c.fillRect(x-w/2, y, w, h);
  }
  if (shape === 'lattice') { const lc = css(mulc(pal.wood, 0.5)); for (let k = -h; k < w + h; k += 15) { line(c, x - w / 2 + k, y, x - w / 2 + k - h, y + h, lc, 4.5); line(c, x - w / 2 + k - h, y, x - w / 2 + k, y + h, lc, 4.5); } }
  else if (shape === 'grate' || shape === 'slit' && L.kind === 'dungeon') { for (let k = x - w / 2 + 10; k < x + w / 2; k += 16) fillR(c, k - 2.5, y, 5, h, '#2a2a2e'); }
  else if (shape === 'crown') { c.strokeStyle = css(mulc(pal.wood, 0.5)); c.lineWidth = 7; for (const a of [0, Math.PI / 2]) { c.beginPath(); c.moveTo(x + Math.cos(a) * w, y + h / 2 + Math.sin(a) * w); c.lineTo(x - Math.cos(a) * w, y + h / 2 - Math.sin(a) * w); c.stroke(); } c.lineWidth = 4; for (const a of [Math.PI / 4, -Math.PI / 4]) { c.beginPath(); c.moveTo(x + Math.cos(a) * w, y + h / 2 + Math.sin(a) * w); c.lineTo(x - Math.cos(a) * w, y + h / 2 - Math.sin(a) * w); c.stroke(); } }
  else if ((shape === 'pointed' || shape === 'round') && L.wealth > 0.5) { fillR(c, x - w / 2, y, w, h, 'rgba(170,196,190,0.14)'); const lc = 'rgba(40,40,44,0.75)'; for (let k = -h; k < w + h; k += 16) { line(c, x - w / 2 + k, y, x - w / 2 + k - h * 0.5, y + h, lc, 1.3); line(c, x - w / 2 + k - h * 0.5, y, x - w / 2 + k, y + h, lc, 1.3); } }
  if ((shape === 'pointed' || shape === 'round') && w > 90) { fillR(c, x - 4, y, 8, h, css(frame)); fillR(c, x - w / 2, y + h * 0.55, w, 7, css(frame)); }
  if (shape === 'shutter' || shape === 'carved') { fillR(c, x - 3, y, 6, h, css(frame)); fillR(c, x - w / 2, y + h * 0.5 - 3, w, 6, css(frame)); }
  if (L.season === 'winter' && !L.outdoor) for (const [fx, fy2] of [[x - w / 2, y + h], [x + w / 2, y + h]]) { c.fillStyle = rg(c, fx, fy2, 0, w * 0.5, [[0, 'rgba(230,238,244,0.6)'], [1, 'rgba(230,238,244,0)']]); c.fillRect(x - w, y, w * 2, h); }
  c.restore();
  // frame stroke
  winPath(c, win); c.strokeStyle = css(frame); c.lineWidth = shape === 'slit' ? 6 : 12; c.stroke();
  winPath(c, win); c.strokeStyle = css(mixc(frame, '#fff8e8', 0.25), 0.6); c.lineWidth = 2; c.stroke();
  if (shape !== 'crown' && shape !== 'grate') { fillR(c, x - w / 2 - 14, y + h, w + 28, 12, css(mulc(frame, 0.9))); fillR(c, x - w / 2 - 14, y + h, w + 28, 3, css(mixc(frame, '#fff8e8', 0.3))); }
  if (shape === 'shutter') for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) plank(c, x + s * (w / 2 + 6) + (s < 0 ? -w * 0.5 : 0) + i * w / 6, y - 4, w / 6 + 0.5, h + 8, mulc(pal.wood, 0.5 + r.next() * 0.12), r, true); }
  if (shape === 'carved') {
    const col = pal.cloth[1];
    poly(c, [x - w / 2 - 18, y - 4, x, y - 46, x + w / 2 + 18, y - 4]); c.fillStyle = css(mulc(pal.wood, 0.55)); c.fill();
    for (let i = 0; i < 7; i++) { const tx = x - w / 2 - 10 + i * (w + 20) / 6; poly(c, [tx - 6, y - 4, tx, y + 8, tx + 6, y - 4]); c.fillStyle = css(col); c.fill(); }
    ell(c, x, y - 24, 9, 9); c.fillStyle = css(col); c.fill();
    fillR(c, x - w / 2 - 14, y + h + 12, w + 28, 22, css(mulc(pal.wood, 0.5)));
    for (let i = 0; i < 6; i++) { const tx = x - w / 2 + i * w / 5; poly(c, [tx - 7, y + h + 34, tx, y + h + 46, tx + 7, y + h + 34]); c.fillStyle = css(mulc(pal.wood, 0.5)); c.fill(); }
  }
}

function drawWallDecor(c, L, E, d, r) {
  const pal = E.pal, cc = pal.cloth, { x, y, w, h } = d, rich = L.rich;
  const rod = () => { line(c, x - w / 2 - 12, y - 4, x + w / 2 + 12, y - 4, mulc(pal.wood, 0.4), 6); for (const s of [-1, 1]) { ell(c, x + s * (w / 2 + 14), y - 4, 6, 6); c.fillStyle = css(rich > 0.5 ? pal.gold : pal.woodD); c.fill(); } };
  const drop = () => { c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(x - w / 2 + 6, y + 6, w, h); };
  switch (d.type) {
    case 'niche': {
      // Bracketed shelf with a folded towel, oils and a bundle of dried mint.
      const top = y + h * .82;
      fillR(c, x-w/2+7, top+6, w, 17, '#120a0c5e');
      for (const s of [-1,1]) {
        const x0 = x+s*w*.4;
        poly(c,[x0-11,top,x0+11,top,x0+4,top+37,x0-4,top+37]); c.fillStyle=css(pal.woodD); c.fill();
        stud(c,x0,top+23,3);
      }
      plank(c,x-w/2,top,w,14,pal.wood,r);
      braid(c,x-w/2,top+2,w,8,'#d5ac72a8');
      for(let i=0;i<3;i++) {
        const z=top-(i+1)*12;
        rrect(c,x-w*.44+i*2,z,62-i*2,12,5); c.fillStyle=cylinderGrad(c,x-w*.44,x-w*.44+62,pal.vellum2); c.fill();
        for(const u of [11,15]) line(c,x-w*.44+u+i*2,z,x-w*.44+u+i*2,z+12,cc[0],2);
      }
      for (const [u,size,colour] of [[-.045, .61,pal.verdigris],[.10,.47,pal.oxblood],[.29,.42,pal.azure]]) {
        vessel(c,x+u*w,top,26,h*size,colour,true);
      }
      for (let i=-4;i<=4;i++) {
        const z=top-h*.37, u=x+w*.29;
        line(c,u,z,u+i*7,z-61+Math.abs(i)*7,'#514730',1.3);
        for(let j=1;j<=4;j++) {
          ell(c,u+i*j*1.65,z-j*(14-Math.abs(i)*1.6),3.1,8,i*.14);
          c.fillStyle=i%2?'#566335':'#81894a'; c.fill();
        }
      }
      break;
    }
    case 'tileRose': {
      // Glazed ceramic medallion with a double wreath of tulips and leaves.
      c.save(); c.translate(x,y+h/2); c.scale(w/212,h/212);
      for(const [radius,col] of [[105,'#4f342764'],[103,'#ddbf8d'],[100,'#235761'],[87,'#e7ca90'],[85,'#dddbb9'],[59,'#257575'],[56,'#23435c']]) {
        ell(c,0,0,radius,radius); c.fillStyle=col; c.fill();
      }
      for(let i=0;i<24;i++) {
        c.rotate(Math.PI/12);
        rosette(c,0,-94,5.3,'#f7deaf','#164d59');
        c.fillStyle=i%2?'#21576a':'#a14631';
        c.beginPath(); c.moveTo(0,-59); c.quadraticCurveTo(-8,-65,-8,-78);
        c.lineTo(-3,-72); c.lineTo(0,-82); c.lineTo(3,-72); c.lineTo(8,-78);
        c.quadraticCurveTo(8,-65,0,-59); c.fill();
        if(i%3===0) {
          poly(c,[0,-54,16,-23,0,-13,-16,-23]); c.fillStyle='#dbbf88'; c.fill();
          poly(c,[0,-49,12,-24,0,-18,-12,-24]); c.fillStyle='#439491'; c.fill();
        }
      }
      rosette(c,0,0,28,'#f4d198','#98351f');
      ell(c,0,0,102,102); c.fillStyle=ramp(c,-58,-85,58,85,'#fff5ce59','#ffffe109','#0b192745'); c.fill();
      c.restore(); break;
    }
    case 'kilim': drop(); woven(c, x - w / 2, y, w, h, [cc[3] || pal.oxblood, cc[0], mulc(cc[2], 0.85), cc[1]], r); rod(); break;
    case 'tartan': drop(); woven(c, x - w / 2, y, w, h, [cc[0], cc[2], cc[1], cc[3]], r, 'tartan'); c.strokeStyle = css(pal.ink, 0.3); c.lineWidth = 2; c.strokeRect(x - w / 2, y, w, h); rod(); break;
    case 'tapestry': {
      drop();
      fillR(c, x - w / 2, y, w, h, css(mulc(cc[0], 0.8)));
      fillR(c, x - w / 2 + 8, y + 8, w - 16, h - 16, css(mixc(cc[2], cc[0], 0.25)));
      c.strokeStyle = css(rich > 0.4 ? pal.gold : cc[1]); c.lineWidth = 3; c.strokeRect(x - w / 2 + 5, y + 5, w - 10, h - 10);
      // Symmetric Seljuk tree of life. Each branch ends in a tulip,
      // each pair of antlers grows back into the palmettes.
      const silk=css(rich>.4?pal.goldHi:pal.vellum), stem=css(mixc(cc[0],pal.gold,.4));
      const wool=css(mixc(cc[1],pal.ink,.22));
      c.save(); c.translate(x,y); c.scale(w/180,h/180);
      for(const edge of [10,162]) braid(c,-81,edge,162,8,silk);
      for(const d of [-1,1]) {
        c.save(); c.scale(d,1);
        for(let j=0;j<8;j++) rosette(c,75,28+j*18,4.5,silk,wool);
        poly(c,[0,37,5,139,18,155,0,155]); c.fillStyle=stem; c.fill();
        for(let i=0;i<4;i++) {
          const tx=51-i*5, ty=41+i*17;
          c.strokeStyle=stem; c.lineWidth=3;
          c.beginPath(); c.moveTo(0,ty+24); c.quadraticCurveTo(tx*.8,ty+10,tx,ty); c.stroke();
          for(const a of [-1,1]) {
            const u=tx*.55;
            c.beginPath(); c.moveTo(u-8,ty+14); c.quadraticCurveTo(u,ty+13+a*11,u+9,ty+9+a*7);
            c.quadraticCurveTo(u+6,ty+11,u-8,ty+14); c.fillStyle=wool; c.fill();
          }
          poly(c,[tx-5,ty+3,tx-11,ty-8,tx-3,ty-6,tx+6,ty-15,tx+6,ty-7,tx+12,ty-7,tx+6,ty+2]);
          c.fillStyle=wool; c.fill(); rosette(c,tx+1,ty-3,4.6,silk,wool);
        }
        poly(c,[18,119,27,111,33,111,38,125,57,124,66,115,62,128,59,141,62,155,57,155,52,139,
          46,139,51,153,47,153,39,139,33,154,28,154,33,135,28,119,20,123]);
        c.fillStyle=wool; c.fill();
        for(let j=0;j<3;j++) {
          line(c,31+j*4,113-j*2,37+j*5,106-j*3,wool,2);
          line(c,37+j*5,106-j*3,36+j*5,102-j*3,wool,2);
        }
        line(c,31,114,50,103,wool,2); line(c,33,123,26,130,silk,1.5);
        rosette(c,47,131,5,silk,wool);
        ell(c,27,116,1.4,1.4); c.fillStyle=silk; c.fill();
        c.restore();
      }
      rosette(c,0,40,18,silk,wool);
      rosette(c,0,140,10,silk,wool);
      c.fillStyle=ramp(c,-82,0,82,0,'#21070958','#f4c38811','#1a0c134d','#ffe8c011','#2812124e'); c.fillRect(-82,8,164,164);
      for(let j=-85;j<=85;j+=5) line(c,j,180,j+1,187,silk,1.5);
      c.restore();
      rod(); break;
    }
    case 'shields': {
      const n = Math.max(2, Math.round(w / 72)), rr = Math.min(h * 0.46, w / n * 0.42);
      for (let i = 0; i < n; i++) {
        const sx = x - w / 2 + (i + 0.5) * w / n, sy = y + h / 2;
        ell(c, sx + 4, sy + 5, rr, rr); c.fillStyle = 'rgba(0,0,0,0.35)'; c.fill();
        ell(c, sx, sy, rr, rr); c.fillStyle = css(cc[i % 4]); c.fill();
        const t = (i + (r.next() * 3 | 0)) % 3;
        c.save(); ell(c, sx, sy, rr, rr); c.clip();
        if (t === 0) { fillR(c, sx - rr, sy - rr, rr, rr, css(cc[(i + 1) % 4])); fillR(c, sx, sy, rr, rr, css(cc[(i + 1) % 4])); }
        else if (t === 1) { c.strokeStyle = css(cc[(i + 2) % 4]); c.lineWidth = rr * 0.22; c.beginPath(); for (let a = 0; a < 6; a += 0.2) { const rad = rr * a / 6; c.lineTo(sx + Math.cos(a * 2.2) * rad, sy + Math.sin(a * 2.2) * rad); } c.stroke(); }
        else for (let k = 0; k < 4; k++) { c.save(); c.translate(sx, sy); c.rotate(k * Math.PI / 2); poly(c, [0, 0, rr, -rr * 0.2, rr, rr * 0.2]); c.fillStyle = css(cc[(i + 3) % 4]); c.fill(); c.restore(); }
        c.restore();
        shieldIron(c,sx,sy,rr,rr);
      }
      break;
    }
    case 'carving': {
      fillR(c, x - w / 2, y, w, h, css(mulc(pal.wood, 0.42)));
      c.strokeStyle = css(mixc(pal.woodL, '#e8d0a0', 0.3), 0.7); c.lineWidth = 2.4; c.strokeRect(x - w / 2 + 6, y + 6, w - 12, h - 12);
      for (const [cx, cy, rr] of [[x, y + h * 0.45, h * 0.28], [x - w * 0.3, y + h * 0.5, h * 0.15], [x + w * 0.3, y + h * 0.5, h * 0.15]]) {
        ell(c, cx, cy, rr, rr); c.stroke();
        for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; c.beginPath(); c.moveTo(cx, cy); c.quadraticCurveTo(cx + Math.cos(a + 0.3) * rr * 0.6, cy + Math.sin(a + 0.3) * rr * 0.6, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); c.stroke(); }
      }
      break;
    }
    case 'mosaic': {
      fillR(c, x - w / 2 - 6, y - 6, w + 12, h + 12, css(mulc(pal.stone, 0.6)));
      // Eightfold glazed tile medallion, with joints and a warm speckle.
      const nx=Math.ceil(w/6), ny=Math.ceil(h/6), sx=w/nx, sy=h/ny;
      for(let i=0;i<nx;i++) for(let j=0;j<ny;j++) {
        const u=(i+.5)/nx-.5, v=(j+.5)/ny-.5;
        const rad=Math.hypot(u,v), phase=rad/(1+.18*Math.cos(8*Math.atan2(u,v)));
        const dye=phase<.08?cc[2]:phase<.16?pal.goldHi:phase<.22?cc[1]:phase<.31?pal.gold:phase<.35?cc[1]:
          (i+j)%2?cc[0]:mixc(cc[0],cc[2],.24);
        fillR(c,x-w/2+i*sx,y+j*sy,sx-.4,sy-.4,mulc(dye,.86+hash01(i,j,L.seed)*.23));
      }
      for(const ty of [y,y+h-8]) braid(c,x-w/2,ty,w,8);
      break;
    }
    case 'banner': {
      const c1 = C(d.c1), c2 = C(d.c2);
      line(c, x - w / 2 - 14, y, x + w / 2 + 14, y, mulc(pal.wood, 0.45), 7);
      for (const s of [-1, 1]) { ell(c, x + s * (w / 2 + 16), y, 7, 7); c.fillStyle = css(rich > 0.4 ? pal.gold : pal.woodD); c.fill(); }
      c.beginPath(); c.moveTo(x - w / 2, y); c.lineTo(x + w / 2, y); c.lineTo(x + w / 2, y + h); c.lineTo(x, y + h - w * 0.4); c.lineTo(x - w / 2, y + h); c.closePath();
      c.fillStyle = lg(c, x - w / 2, 0, x + w / 2, 0, [[0, css(mulc(c1, 0.7))], [0.3, css(c1)], [0.55, css(mulc(c1, 0.85))], [0.8, css(c1)], [1, css(mulc(c1, 0.65))]]); c.fill();
      c.strokeStyle = css(rich > 0.35 ? pal.gold : c2); c.lineWidth = 3; c.stroke();
      fillR(c, x - w / 2, y + 8, w, 10, css(c2, 0.9));
      emblem(c, x, y + h * 0.42, w * 0.32, d.emblem || 0, c2);
      for(const ny of [.07,.77]) braid(c,x-w*.46,y+h*ny,w*.92,w*.095,'#dec184a8');
      break;
    }
    case 'canopy': {
      const c1 = C(d.c1), c2 = C(d.c2);
      c.fillStyle = lg(c, x - w / 2, 0, x + w / 2, 0, [[0, css(mulc(c1, 0.55))], [0.2, css(c1)], [0.5, css(mulc(c1, 0.8))], [0.8, css(c1)], [1, css(mulc(c1, 0.55))]]);
      c.fillRect(x - w / 2, y, w, h);
      rosette(c,x,y+h*.35,w*.3,css(c2,.66),css(c1));
      rosette(c,x,y+h*.35,w*.13,css(pal.goldHi),css(pal.oxblood));
      for(const d of [-1,1]) {
        line(c,x+d*w*.45,y,x+d*w*.45,y+h,css(pal.gold),3);
        for(let i=0;i<9;i++) rosette(c,x+d*w*.4,y+52+i*h*.09,6,css(c2,.6),css(c1));
      }
      for (let i = 0; i < 7; i++) { const x0 = x - w / 2 - 20 + i * (w + 40) / 7; c.beginPath(); c.moveTo(x0, y - 10); c.lineTo(x0 + (w + 40) / 7, y - 10); c.lineTo(x0 + (w + 40) / 7, y + 30); c.quadraticCurveTo(x0 + (w + 40) / 14, y + 52, x0, y + 30); c.closePath(); c.fillStyle = css(i % 2 ? c2 : c1); c.fill(); c.strokeStyle = css(pal.gold); c.lineWidth = 2; c.stroke(); }
      break;
    }
    case 'tools': {
      plank(c,x-w/2,y,w,16,pal.woodD,r);
      for (let i = 0; i < 9; i++) {
        const tx = x - w / 2 + 16 + i * (w - 32) / 8, t = i % 4;
        line(c, tx, y + 14, tx, y + 26, '#2a2a2c', 2);
        stud(c,tx,y+10,3.6);
        if(t===0) {
          c.fillStyle=cylinderGrad(c,tx-3,tx+3,pal.wood); c.fillRect(tx-3,y+26,6,h*.7);
          for(let j=0;j<4;j++) line(c,tx-3,y+h*.72+3*j,tx+3,y+h*.72+3*j+2,'#c9a267',1.5);
          c.fillStyle=ramp(c,tx,y+20,tx,y+34,'#dbd8c6','#555761','#2c2828','#a89a8a');
          poly(c,[tx-12,y+21,tx,y+22,tx+10,y+20,tx+10,y+33,tx,y+31,tx-12,y+30]); c.fill();
          stud(c,tx,y+26,2.4);
        } else if(t===1) {
          for(const d of [-1,1]) {
            line(c,tx,y+26,tx+5*d,y+37,'#37373a',4);
            line(c,tx+5*d,y+37,tx-7*d,y+h*.85,'#2f2d32',4);
            line(c,tx+5*d-1,y+37,tx-7*d-1,y+h*.85,'#ac9982',1);
          }
          stud(c,tx,y+37+(h*.85-37)*5/12,3.7);
        }
        else if (t === 2) {
          // A pinned horseshoe, with punched holes and square heels.
          line(c,tx,y+24,tx,y+37,'#39251f',3);
          c.beginPath(); c.moveTo(tx-9,y+56);
          c.bezierCurveTo(tx-23,y+20,tx+23,y+20,tx+9,y+56);
          c.strokeStyle=ramp(c,tx-12,0,tx+12,0,'#292528','#958a76','#48464b','#27272c'); c.lineWidth=5; c.stroke();
          for(const d of [-1,1]){
            fillR(c,tx+d*9-3,y+54,6,3,'#393234');
            for(const j of [0,1,2]) {
              ell(c,tx+d*(11-j*.6),y+42+j*4,1,1.3); c.fillStyle='#16151a'; c.fill();
            }
          }
          stud(c,tx,y+33,2.8);
        } else {
          const tip = y + h*.9;
          line(c,tx,y+25,tx,tip-16,'#383237',4);
          line(c,tx-1,y+25,tx-1,tip-12,'#948776',1);
          fillR(c,tx-4,y+26,8,32,cylinderGrad(c,tx-4,tx+4,pal.wood));
          for(const j of [26,53,57]) fillR(c,tx-4,y+j,8,2,'#b08750');
          poly(c,[tx-3,tip-26,tx+3,tip-26,tx+7,tip-6,tx+7,tip,tx-7,tip,tx-7,tip-6]);
          c.fillStyle=ramp(c,tx-7,0,tx+7,0,'#282429','#968c7e','#49494e','#2c292d'); c.fill();
          fillR(c,tx-7,tip-4,14,4,ramp(c,0,tip-4,0,tip,'#5f5d5e','#dad1bb'));
        }
      }
      break;
    }
    case 'chains': {
      for (const ox of [-w * 0.3, w * 0.3]) {
        fillR(c, x + ox - 7, y - 6, 14, 12, '#2a2a2e');
        for (let k = 0; k < 9; k++) { ell(c, x + ox + Math.sin(k * 0.6) * 3, y + 10 + k * h * 0.09, 4, 6); c.strokeStyle = '#3e3e44'; c.lineWidth = 2.4; c.stroke(); }
        ell(c, x + ox, y + h * 0.95, 11, 9); c.strokeStyle = '#3a3a40'; c.lineWidth = 4; c.stroke();
      }
      break;
    }
    default: break;
  }
}

// =============================================================================================
// sky, skyline & distant country
// =============================================================================================
function drawSky(c, L, E, lit, r) {
  const top = Y0, bot = L.floorY + 10;
  c.fillStyle = lg(c, 0, top, 0, bot, [[0, css(lit.skyTop)], [1, css(lit.skyBot)]]); c.fillRect(X0, top, X1 - X0, bot - top);
  if (lit.stars > 0.02) for (let i = 0; i < 260; i++) { const x = X0 + r.next() * (X1 - X0), y = top + r.next() * (bot - top) * 0.75; c.fillStyle = `rgba(236,232,214,${(lit.stars * (0.25 + r.next() * 0.7)).toFixed(3)})`; c.fillRect(x, y, r.chance(0.08) ? 2.2 : 1.3, r.chance(0.08) ? 2.2 : 1.3); }
  const skyH = bot - top;
  if (lit.sunUp && lit.cloud < 0.85) {
    const sx = X0 + lit.sunX * (X1 - X0), sy = top + lit.sunY * skyH * 0.9;
    c.fillStyle = rg(c, sx, sy, 0, 160, [[0, `rgba(255,236,190,${0.55 * (1 - lit.cloud)})`], [1, 'rgba(255,236,190,0)']]); c.fillRect(sx - 160, sy - 160, 320, 320);
    ell(c, sx, sy, 24, 24); c.fillStyle = css(mixc('#fff4d8', '#e8a060', lit.warm), 1 - lit.cloud * 0.8); c.fill();
  }
  if (lit.moonUp && lit.cloud < 0.9) {
    const mx = X0 + lit.moonX * (X1 - X0), my = top + lit.moonY * skyH * 0.85;
    c.fillStyle = rg(c, mx, my, 0, 90, [[0, 'rgba(220,226,230,0.22)'], [1, 'rgba(220,226,230,0)']]); c.fillRect(mx - 90, my - 90, 180, 180);
    ell(c, mx, my, 15, 15); c.fillStyle = 'rgba(232,230,214,0.92)'; c.fill();
    ell(c, mx + 6, my - 3, 13, 13); c.fillStyle = css(lit.skyTop, 0.85); c.fill();
  }
  // clouds
  const nCl = Math.round(4 + lit.cloud * 18);
  for (let i = 0; i < nCl; i++) {
    const cx = X0 + r.next() * (X1 - X0), cy = top + 30 + r.next() * skyH * 0.5, cw = 120 + r.next() * 260;
    const col = mixc(mixc(lit.skyBot, '#ffffff', lit.day * 0.35), mulc(lit.skyTop, 0.8), lit.cloud * 0.6 + (1 - lit.day) * 0.4);
    for (let k = 0; k < 6; k++) { const bx = cx + (k - 2.5) * cw * 0.16, by = cy + Math.sin(k * 1.7) * 8, br = cw * (0.12 + r.next() * 0.08); c.fillStyle = rg(c, bx, by, 0, br, [[0, css(col, 0.5 + lit.cloud * 0.3)], [1, css(col, 0)]]); c.fillRect(bx - br, by - br, br * 2, br * 2); }
  }
  // distant country
  const hillY = L.outdoor ? L.floorY - 80 : 330;
  const far = mixc(lit.skyBot, mulc(lit.skyTop, 0.6), 0.45), near = mixc(far, '#1a1c18', 0.4);
  const snowCap = L.season === 'winter' || L.culture === 'north' || L.culture === 'highland';
  for (const [col, amp, base, sc] of [[far, 110, hillY - 40, 0.002], [near, 60, hillY + 10, 0.004]]) {
    const ridge=x=>base-amp*(.5+.46*nz(x*sc,sc*999+L.seed%97)+
      .16*nz(x*sc*4,L.seed%31)+.073*nz(x*sc*19,54))+(L.culture==='desert'?30:0);
    c.beginPath(); c.moveTo(X0,bot);
    for(let x=X0;x<=X1;x+=4) c.lineTo(x,ridge(x));
    c.lineTo(X1,bot); c.closePath();
    c.fillStyle=ramp(c,0,base-amp,0,bot,css(col),css(mixc(col,lit.skyBot,.25))); c.fill();
    c.save(); c.clip();
    for(let x=X0;x<X1;x+=5) {
      const y=ridge(x), snow=snowCap&&amp>100;
      const depth=amp*.47*(.5+.43*nz(x*.042,7)+.24*hash01(x,amp,L.seed));
      const slope=nz(x*.017,5);
      poly(c,[x,y-5,x+7,ridge(x+7)-4,x+3+depth*slope,y+depth,x+depth*slope,y+depth*.78]);
      c.fillStyle=css(near,.08); c.fill();
      if(snow) {
        const lineY=base-amp*(.57+.065*nz(x*.041,6));
        const dy=Math.max(0,lineY-y)*(.68+.45*hash01(x,66));
        poly(c,[x,y-5,x+7,ridge(x+7)-5,x+6+dy*slope,y+dy*.72,x+dy*slope,y+dy]);
        c.fillStyle=css(mixc(col,'#edf7f9',.67),Math.min(.6,dy*.08)); c.fill();
      }
    }
    c.restore();
  }
  if (!L.outdoor) { // a few far roofs/trees seen through windows
    const roofCol = mixc(near, '#000', 0.3);
    for (let i = 0; i < 30; i++) { const x = X0 + r.next() * (X1 - X0), y = hillY + 22 + r.next() * 30, s = 8 + r.next() * 14; if (L.culture === 'desert') fillR(c, x, y - s, s * 1.6, s, css(roofCol)); else { poly(c, [x - s, y, x, y - s * 1.2, x + s, y]); c.fillStyle = css(roofCol); c.fill(); } }
    fillR(c, X0, hillY + 40, X1 - X0, bot - hillY, css(mixc(near, '#000', 0.25)));
  }
}

function drawSkyline(c, L, E, lit, r) {
  const fy = L.floorY, pal = E.pal, cul = L.culture, st = E.st;
  const base = mixc(mixc(lit.skyBot, '#2a2622', 0.55), pal.stone, 0.25);
  if (L.kind === 'market') {
    if (!['flat', 'felt', 'yurt'].includes(st.roof)) {
      skyline(c, L.seed, X0, X1, fy + 5, .97, st.roof, lit.day);
      c.fillStyle = ramp(c, 0, fy - 270, 0, fy, css(lit.skyBot, .08), css(lit.skyBot, .32), '#211e293d');
      c.fillRect(X0, fy - 270, X1 - X0, 270);
      return;
    }
    for (let layer = 0; layer < 2; layer++) {
      const col = mulc(base, layer ? 0.75 : 0.92), yb = fy + 4;
      let x = X0;
      while (x < X1) {
        const bw = 70 + r.next() * 110, bh = (layer ? 110 : 160) + r.next() * 90;
        const y = yb - bh + layer * 40;
        fillR(c, x, y, bw + 1, yb - y, css(mulc(col, 0.9 + r.next() * 0.15)));
        c.fillStyle=ramp(c,x,y,x+bw,y,'#f7ebc80e','#150e0e15','#150e0e44'); c.fillRect(x,y,bw,yb-y);
        if(st.roof==='flat') {
          const trim=mulc(col,.68), cx=x+bw*.5, drum=bw*.31, rim=y-15;
          fillR(c,x-3,y-8,bw+6,8,mulc(col,.83));
          line(c,x-2,y-8,x+bw+2,y-8,css(mixc(col,'#f1dfbc',.22)),2);
          for(let j=0;j<7;j++) {
            const u=x+(j+.5)*bw/7;
            fillR(c,u-2,y,4,6,trim);
            fillR(c,u-4,y-14,8,6,mulc(col,.9));
            fillR(c,u-4,y-14,2,6,trim);
          }
          if(r.chance(.22)){
            const top=rim-bw*.35;
            c.fillStyle=cylinderGrad(c,cx-drum,cx+drum,mixc(col,'#476669',.31),.11,.61);
            c.beginPath(); c.moveTo(cx-drum,rim);
            c.bezierCurveTo(cx-drum,top+4,cx-drum*.37,top+6,cx,top);
            c.bezierCurveTo(cx+drum*.37,top+6,cx+drum,top+4,cx+drum,rim); c.fill();
            c.save(); c.clip();
            for(let j=-4;j<=4;j++) {
              c.beginPath(); c.moveTo(cx,top);
              c.quadraticCurveTo(cx+j*drum*.205,top+9,cx+j*drum*.235,rim);
              c.strokeStyle='#241e2232'; c.lineWidth=1.35; c.stroke();
            }
            c.restore();
            c.fillStyle=cylinderGrad(c,cx-drum,cx+drum,col,.09,.67); c.fillRect(cx-drum,rim,drum*2,8);
            line(c,cx-drum-2,rim,cx+drum+2,rim,trim,2);
            line(c,cx,top,cx,top-14,trim,1.6);
            ell(c,cx,top-6,2.8,3.4); c.fillStyle=css(col); c.fill();
          }
          if(r.chance(.08)) {
            const mx=x+bw*.4,mw=Math.max(9,bw*.12),mt=y-bh*.9;
            c.fillStyle=cylinderGrad(c,mx,mx+mw,col,.13,.61); c.fillRect(mx,mt,mw,y-mt);
            for(const v of [0,17,22,75]){
              fillR(c,mx-3,mt+v,mw+6,3,trim);
              line(c,mx-3,mt+v,mx+mw+3,mt+v,'#ffe3b344',1.3);
            }
            for(const t of [.16,.45,.74])fillR(c,mx+mw*t,mt+4,mw*.12,11,trim);
            poly(c,[mx-2,mt,mx+mw/2,mt-mw*1.6,mx+mw+2,mt]);
            c.fillStyle=cylinderGrad(c,mx,mx+mw,trim,.13,.6); c.fill();
            line(c,mx+mw/2,mt-mw*1.48,mx+mw/2,mt-mw*1.6-7,trim,1.7);
          }
        } else {
          // Distant felt roofs echo the smoke wheel of the camp.
          const v=y-bh*.19;
          poly(c,[x-4,y,x+bw*.4,v,x+bw*.6,v,x+bw+4,y]);
          c.fillStyle=cylinderGrad(c,x,x+bw,col,.18,.75); c.fill();
          ell(c,x+bw*.5,v,bw*.095,bh*.017); c.fillStyle=css(mulc(col,.46)); c.fill();
          for(let j=-2;j<=2;j++)line(c,x+bw*(.5+j*.04),v,x+bw*(.5+j*.16),y,'#382a1d4d',1.3);
          braid(c,x-4,y,bw+8,7,'#eeddaa70');
        }
        for(let k=0;k<3;k++)if(r.chance(.5)){
          const wx=x+10+r.next()*(bw-20), wy=y+20+r.next()*(bh*.5);
          rrect(c,wx,wy,8,14,4); c.fillStyle=lit.day<.4&&r.chance(.6)?'#ffbe6eaa':css(mulc(col,.55)); c.fill();
          line(c,wx-2,wy+13,wx+10,wy+13,mulc(col,.71),2);
        }
        x += bw + (layer ? 0 : 4);
      }
    }
  } else if (L.kind === 'village' || L.kind === 'camp' || (L.kind === 'temple' && L.outdoor)) {
    // fields and tree lines
    const g = L.style.snowGround ? C('#c8ccd0') : cul === 'desert' ? C('#b89a68') : mixc('#4a5a2a', '#6a6a3a', L.season === 'autumn' ? 0.7 : 0.2);
    fillR(c, X0, fy - 30, X1 - X0, 40, css(mulc(g, 0.7)));
    for (let i = 0; i < 6; i++) { const x = X0 + i * (X1 - X0) / 6; poly(c, [x, fy - 30, x + (X1 - X0) / 6, fy - 30, x + (X1 - X0) / 6 + 40, fy + 6, x + 40, fy + 6]); c.fillStyle = css(mulc(g, 0.6 + (i % 2) * 0.15)); c.fill(); }
    const tc = cul === 'desert' ? mixc(base, '#3a4a2a', 0.4) : mixc(base, '#1e2a1a', 0.55);
    for (let x = X0; x < X1; x += 18 + r.next() * 20) {
      const th = 40 + r.next() * 50, y = fy - 28;
      if(cul==='north'||cul==='forest'||cul==='highland') {
        const foliage=mulc(tc,.8+r.next()*.3);
        line(c,x,y,x,y-th*.9,foliage,3);
        for(let j=0;j<7;j++) {
          const dx=th*(.225-j*.029), ty=y-th*j*.13;
          c.fillStyle=css(mulc(foliage,.93+.023*j));
          c.beginPath(); c.moveTo(x,ty-th*.29);
          for(const s of [-1,1]) {
            for(let k=1;k<=4;k++){
              const px=x+s*dx*k*.25, py=ty+th*(k*.048-.195);
              c.lineTo(px,py);
              c.lineTo(px+s*1.8,py+th*.038);
              c.lineTo(px-s*1.4,py+th*.036);
            }
            c.lineTo(x,ty-th*.042); c.lineTo(x,ty-th*.29);
          }
          c.fill();
        }
      } else if(cul==='desert') {
        if(r.chance(.25)) {
          line(c,x,y,x+4,y-th,tc,3);
          for(let j=-3;j<=3;j++) {
            c.beginPath(); c.moveTo(x+4,y-th); c.quadraticCurveTo(x+j*4,y-th-13,x+j*7,y-th+10);
            c.quadraticCurveTo(x+j*4,y-th-4,x+4,y-th+3); c.fillStyle=css(tc); c.fill();
          }
        }
      } else {
        const colour=mulc(tc,.78+r.next()*.33), span=th*r.float(.14,.37);
        const crown=y-th*r.float(.57,1.05),lean=span*r.float(-.49,.49);
        line(c,x,y+3,x+lean,crown,colour,3);
        for(let j=0;j<5;j++) {
          const u=x+lean+(j-2)*span*.43,v=crown+th*(Math.abs(j-2)*.117+r.float(-.06,.06));
          line(c,x,y-th*.22,u,v,colour,2);
          if(L.season!=='winter')bough(c,u,v,span*.81,th*r.float(.15,.27),r,mulc(colour,.92+j*.035),false);
        }
      }
    }
    for(let x=X0;x<X1;x+=r.float(9,29)){
      const h=r.float(2,14), y=fy-28+r.float(0,4);
      bough(c,x,y,r.float(8,27),h,r,mixc(tc,g,r.float(.1,.54)),false);
    }
    if (L.kind === 'camp') for (let i = 0; i < 7; i++) {
      const x = X0 + 120 + r.next() * (X1 - X0 - 240), y = fy - 20 - r.next() * 8, s = 10 + r.next() * 8;
      line(c,x,y-s*.9,x,y-s*1.37,tc,1.1);
      poly(c,[x-s,y,x,y-s*1.1,x+s,y]);
      c.fillStyle=ramp(c,x-s,y,x+s,y,css(mulc(base,.71)),css(base),css(mulc(base,.52))); c.fill();
      poly(c,[x-s*.18,y,x,y-s*.56,x+s*.24,y]); c.fillStyle=css(mulc(base,.4)); c.fill();
      if (lit.day < 0.5) {
        c.fillStyle=rg(c,x+s*1.4,y,0,14,[[0,'rgba(255,170,80,0.7)'],[1,'rgba(255,170,80,0)']]);
        c.fillRect(x+s*1.4-14,y-14,28,28);
      }
    }
  }
}

function drawStands(c, L, E, lit, r) {
  const fy = L.floorY, pal = E.pal, cc = pal.cloth;
  const sc = mixc(pal.stone, '#5a4a3a', 0.2);
  // tiers
  for (let row = 0; row < 8; row++) {
    const y = 110 + row * 52;
    fillR(c, X0, y, X1 - X0, 52, css(mulc(sc, 0.45 + row * 0.05)));
    fillR(c, X0, y + 38, X1 - X0, 14, css(mulc(sc, 0.75 + row * 0.03)));
    fillR(c, X0, y + 38, X1 - X0, 2, css(mixc(sc, '#fff8e8', 0.3)));
    c.fillStyle=ramp(c,0,y,0,y+38,'#1d130e67','#34201200','#26130d44'); c.fillRect(X0,y,X1-X0,38);
    for(let x=X0+row%2*48;x<X1;x+=96) {
      line(c,x,y,x,y+37,'#3624177a',1.5); line(c,x+30,y+40,x+30,y+52,'#3120185a',2);
    }
  }
  // arches along the top & awning strips
  for (let x = X0; x < X1; x += 120) { fillR(c, x, 40, 18, 72, css(mulc(sc, 0.7))); }
  fillR(c, X0, 100, X1 - X0, 14, css(mulc(sc, 0.8)));
  for(let i=0;X0+i*60<X1;i++) {
    const x=X0+i*60, dye=cc[i%2?0:2];
    poly(c,[x,30,x+60,30,x+60,54,x+30,66,x,54]);
    c.fillStyle=cylinderGrad(c,x,x+60,dye,.12,.8); c.fill();
    line(c,x+1,52,x+30,63,'#e6c883',1); line(c,x+30,63,x+59,52,'#e6c883',1);
    rosette(c,x+30,46,8,'#eed99b9d','#49291293');
  }
  // barrier wall
  fillR(c, X0, fy - 66, X1 - X0, 66, css(mulc(sc, 0.8)));
  for (let x = X0; x < X1; x += 54) { fillR(c, x, fy - 66, 52, 66, css(mulc(sc, 0.7 + r.next() * 0.2))); }
  fillR(c, X0, fy - 72, X1 - X0, 8, css(mulc(sc, 1.0)));
  for (let x = X0 + 40; x < X1; x += 240) { poly(c, [x, fy - 64, x + 60, fy - 64, x + 60, fy - 14, x + 30, fy - 2, x, fy - 14]); c.fillStyle = css(cc[(x / 240 | 0) % 2 ? 1 : 0]); c.fill(); emblem(c, x + 30, fy - 40, 14, 5, pal.vellum); }
}

// =============================================================================================
// floors (perspective)
// =============================================================================================
function floorQuad(c, L, Xa, Xb, ya, yb) { poly(c, [floorX(L, Xa, ya), ya, floorX(L, Xb, ya), ya, floorX(L, Xb, yb), yb, floorX(L, Xa, yb), yb]); }
function rowsY(L, n, yEnd) {
  const zb = 1, zf = (L.floorY - L.vpY) / (yEnd - L.vpY), out = [];
  for (let i = 0; i <= n; i++) { const z = lerp(zb, zf, i / n); out.push(L.vpY + (L.floorY - L.vpY) / z); }
  return out;
}
const zToY = (L, z) => L.vpY + (L.floorY - L.vpY) / z;

function drawRug(c, L, d, r, pal) {
  const cols = (d.colors || pal.cloth).map(C);
  const nu = 12, nv = 7, ya = zToY(L, d.z0), yb = zToY(L, d.z1);
  // backdrop shadow
  floorQuad(c, L, d.X0 - 4, d.X1 + 4, ya - 2, yb + 3); c.fillStyle = 'rgba(0,0,0,0.25)'; c.fill();
  // Project the ornament through the same vanishing point as the floor.
  const point=(u,v)=>{
    const y=lerp(ya,yb,v);
    return [floorX(L,lerp(d.X0,d.X1,u),y),y];
  };
  const field=(du,dv,colour)=>{
    poly(c,[...point(du,dv),...point(1-du,dv),...point(1-du,1-dv),...point(du,1-dv)]);
    c.fillStyle=css(colour); c.fill();
  };
  const silk=mixc(cols[1],pal.goldHi,.62), dye=mulc(cols[0],.77);
  field(0,0,dye); field(.009,.016,silk); field(.014,.028,cols[2]);
  field(.057,.13,silk); field(.065,.15,dye);
  function star(u,v,rx,ry,col) {
    c.beginPath();
    for(let k=0;k<16;k++) {
      const a=TAU*k/16, s=k%2 ? .64 : 1;
      c.lineTo(...point(u+rx*Math.cos(a)*s,v+ry*Math.sin(a)*s));
    }
    c.closePath(); c.fillStyle=css(col); c.fill();
  }
  for(const sign of [-1,1]) {
    for(let i=0;i<nu;i++) star((i+.5)/nu,.5+.42*sign,.025,.044,silk);
    for(let i=1;i<nv-1;i++) star(.5+.465*sign,(i+.5)/nv,.016,.054,silk);
    for(const v of [.25,.75]) for(let i=0;i<3;i++) star(.5+sign*(.23+i*.074),v,.03,.054,cols[2]);
  }
  for(const i of [-1,0,1]) {
    const x=.5+i*.286, s=i===0?1:.76;
    star(x,.5,.16*s,.33*s,silk); star(x,.5,.142*s,.296*s,cols[2]);
    star(x,.5,.09*s,.18*s,cols[1]); star(x,.5,.052*s,.11*s,dye);
    star(x,.5,.018*s,.043*s,silk);
  }
  for(let j=0;j<60;j++) {
    const u=(j+.5)/60;
    for(const v of [0,1]) line(c,...point(u,v),...point(u,v+(v ? .035 : -.035)),css(silk,.67),1.25);
  }
  floorQuad(c,L,d.X0,d.X1,ya,yb);
  c.fillStyle=ramp(c,0,ya,0,yb,'#2c0a0e65','#ebc88510','#37111342'); c.fill();
}

function drawFloor(c, L, E, lit, r) {
  const pal = E.pal, fy = L.floorY, yEnd = H + PAD_Y, st = E.st, kind = st.floor;
  const fill = col => { c.fillStyle = css(col); c.fillRect(X0, fy - 2, X1 - X0, yEnd - fy + 2); };
  const Xspan = [X0 - 200, X1 + 200];
  switch (kind) {
    case 'planks': {
      fill(mulc(pal.wood, 0.45));
      const pw = 46;
      for (let X = Xspan[0]; X < Xspan[1]; X += pw) {
        let y = fy; const col = mulc(pal.wood, 0.5 + r.next() * 0.18);
        const ys = rowsY(L, 9, yEnd);
        let k = r.int(0, 3);
        while (k < ys.length - 1) { const k2 = Math.min(ys.length - 1, k + r.int(2, 4)); floorQuad(c, L, X + 1, X + pw - 1, ys[k], ys[k2]); c.fillStyle = css(mulc(col, 0.88 + r.next() * 0.2)); c.fill(); line(c, floorX(L, X, ys[k2]), ys[k2], floorX(L, X + pw, ys[k2]), ys[k2], css(mulc(pal.wood, 0.25), 0.7), 1.2); k = k2; }
        if (ys[0] > y) floorQuad(c, L, X + 1, X + pw - 1, fy, ys[0]);
        c.strokeStyle = css(mulc(pal.wood, 0.28), 0.8); c.lineWidth = 1.4; c.beginPath(); c.moveTo(floorX(L, X, fy), fy); c.lineTo(floorX(L, X, yEnd), yEnd); c.stroke();
        y = 0;
      }
      break;
    }
    case 'flagstone': case 'sandstone': {
      const base = kind === 'sandstone' ? mixc(pal.plaster, '#b89a70', 0.4) : pal.stone;
      fill(mulc(base, 0.35));
      const ys = rowsY(L, 9, yEnd);
      for (let j = 0; j < ys.length - 1; j++) {
        let X = Xspan[0] + r.next() * 60;
        while (X < Xspan[1]) {
          const bw = 70 + r.next() * 90, a=X+1.4, b=X+bw-1.4, ya=ys[j]+1, yb=ys[j+1]-1;
          floorQuad(c,L,a,b,ya,yb);
          c.fillStyle = css(mulc(base,.59+r.next()*.27)); c.fill();
          // Bevels, chips and a few hairline fractures on the laid stone.
          const ax=floorX(L,a,ya), bx=floorX(L,b,ya), ay=floorX(L,a,yb), by=floorX(L,b,yb);
          line(c,ax+1,ya,bx-2,ya,'#ffecbf47',1.4);
          line(c,ax,ya,ay,yb,'#ffdd9528',1.9);
          line(c,bx,ya,by,yb,'#22141241',2.2);
          line(c,ay,yb,by,yb,'#21151255',2.8);
          poly(c,[ax,ya,ax+r.float(2,14),ya,ax+.13*(ay-ax),ya+.13*(yb-ya)]);
          c.fillStyle='#30231d59'; c.fill();
          if(r.chance(.24)) {
            let u=r.float(a+16,b-16);
            c.beginPath(); c.moveTo(floorX(L,u,ya),ya);
            for(let k=1;k<=6;k++){
              const v=lerp(ya,yb,k*.116);
              u+=r.float(-2.5,2.5); c.lineTo(floorX(L,u,v),v);
            }
            c.strokeStyle='#30221c45';c.lineWidth=1.15;c.stroke();
          }
          X += bw;
        }
      }
      break;
    }
    case 'tiles': case 'mosaic': {
      const a = kind === 'tiles' ? C('#9a5a3a') : mixc(pal.stone, '#efe8da', 0.4), b = kind === 'tiles' ? C('#d8c8a0') : mixc(pal.stone, '#8a7a68', 0.3);
      fill(mulc(a, 0.6));
      const ys = rowsY(L, 12, yEnd), tw = 64;
      for (let j = 0; j < ys.length - 1; j++) for (let X = Xspan[0], i = 0; X < Xspan[1]; X += tw, i++) {
        floorQuad(c, L, X + 1, X + tw - 1, ys[j] + 0.6, ys[j + 1] - 0.6); c.fillStyle = css(mulc((i + j) % 2 ? a : b, 0.85 + r.next() * 0.2)); c.fill();
        if (kind === 'tiles' && L.culture === 'desert' && (i + j) % 2 === 0) { const cx = floorX(L, X + tw / 2, (ys[j] + ys[j + 1]) / 2), cy = (ys[j] + ys[j + 1]) / 2, s = (ys[j + 1] - ys[j]) * 0.3; poly(c, [cx, cy - s, cx + s * 1.6, cy, cx, cy + s, cx - s * 1.6, cy]); c.fillStyle = css(pal.cloth[1], 0.8); c.fill(); }
      }
      if (kind === 'mosaic') { // border band & medallion
        const cx = W / 2, y0 = zToY(L, 0.9), y1 = zToY(L, 0.7);
        floorQuad(c, L, cx - 360, cx + 360, y0, y1); c.fillStyle = css(mulc(pal.cloth[3] || pal.azure, 0.8)); c.fill();
        floorQuad(c, L, cx - 340, cx + 340, lerp(y0, y1, 0.08), lerp(y0, y1, 0.92)); c.fillStyle = css(mixc(pal.stone, '#efe8da', 0.4)); c.fill();
        const my = (y0 + y1) / 2, mx = floorX(L, cx, my), sx = (floorX(L, cx + 100, my) - mx) / 100;
        for (let k = 5; k > 0; k--) { ell(c, mx, my, 280 * sx * k / 5, (y1 - y0) * 0.42 * k / 5); c.fillStyle = css(k % 2 ? pal.cloth[0] : pal.gold); c.fill(); }
        for (let i = 0; i < 16; i++) { const an = i / 16 * TAU; poly(c, [mx, my, mx + Math.cos(an) * 250 * sx, my + Math.sin(an) * (y1 - y0) * 0.38, mx + Math.cos(an + 0.2) * 120 * sx, my + Math.sin(an + 0.2) * (y1 - y0) * 0.18]); c.fillStyle = css(i % 2 ? pal.cloth[1] : pal.vellum, 0.85); c.fill(); }
        for (let i = 0; i < 1200; i++) { const X = Xspan[0] + r.next() * (Xspan[1] - Xspan[0]), y = fy + r.next() * (yEnd - fy); fillR(c, floorX(L, X, y), y, 2, 1.4, css(r.chance(0.5) ? '#ffffff' : '#000000', 0.06)); }
      }
      break;
    }
    case 'carpet': case 'earth': {
      fill(mixc('#3a2a1c', pal.wood, 0.25));
      blotches(c, r, mixc('#3a2a1c', pal.wood, 0.25), 80, X0, fy, X1, yEnd, 0.18, 90);
      const straw = (1 - L.wealth) * 260 + 40;
      c.lineWidth = 1.1;
      for (let i = 0; i < straw; i++) { const x = X0 + r.next() * (X1 - X0), y = fy + r.next() * (yEnd - fy), l = 6 + r.next() * 10 * depthScale(L, y); c.strokeStyle = css(mulc(pal.straw, 0.5 + r.next() * 0.5), 0.7); c.beginPath(); c.moveTo(x, y); c.lineTo(x + l * (r.next() - 0.5) * 2, y + (r.next() - 0.5) * 3); c.stroke(); }
      if (kind === 'carpet') { const cc = pal.cloth; drawRug(c, L, { X0: 360, X1: 1240, z0: 0.98, z1: 0.66, colors: [cc[3], cc[0], cc[2]] }, r, pal); drawRug(c, L, { X0: 120, X1: 520, z0: 0.84, z1: 0.68, colors: [cc[0], cc[3], cc[1]] }, r, pal); drawRug(c, L, { X0: 1080, X1: 1500, z0: 0.95, z1: 0.8, colors: [cc[1], cc[3], cc[2]] }, r, pal); }
      break;
    }
    case 'sand': {
      fill(C('#b89a6a'));
      blotches(c, r, C('#b89a6a'), 70, X0, fy, X1, yEnd, 0.16, 100);
      c.strokeStyle = 'rgba(90,70,40,0.25)'; c.lineWidth = 1.2;
      for (let i = 0; i < 28; i++) { const y = lerp(fy + 8, yEnd, (i / 28) ** 1.4); c.beginPath(); c.moveTo(X0, y); for (let x = X0; x < X1; x += 40) c.lineTo(x, y + Math.sin(x * 0.01 + i) * 3); c.stroke(); }
      break;
    }
    case 'cobbles': {
      fill(mulc(pal.stone, .58));
      const ys = rowsY(L, 28, yEnd);
      for (let j = 0; j < ys.length - 1; j++) {
        const y = (ys[j] + ys[j + 1]) / 2, ry = (ys[j + 1] - ys[j]) * 0.42;
        let X = Xspan[0] + (j % 2) * 14;
        while (X < Xspan[1]) {
          const bw = 18 + r.next() * 19, x = floorX(L, X, y);
          const w = floorX(L, X + bw, y) - x - 1, h = ry * 2.2;
          rrect(c, x, y - ry, w, h, Math.min(w, h) * .24);
          c.fillStyle = css(mulc(pal.stone, .67 + r.next() * .36)); c.fill();
          line(c, x + 3, y - ry, x + w - 2, y - ry, '#ffe2b945', 1.2);
          line(c, x + 2, y - ry + h, x + w - 2, y - ry + h, '#2716235c', 1.4);
          X += bw;
        }
      }
      break;
    }
    case 'grass': case 'sandground': {
      const g = kind === 'sandground' ? C('#b8a070') : L.style.snowGround ? C('#c8ced4') : L.season === 'autumn' ? C('#6a6a34') : L.season === 'spring' ? C('#5a7a32') : C('#5a6a2e');
      c.fillStyle = lg(c, 0, fy, 0, yEnd, [[0, css(mulc(g, 0.8))], [1, css(mulc(g, 1.05))]]); c.fillRect(X0, fy - 2, X1 - X0, yEnd - fy + 2);
      blotches(c, r, g, 80, X0, fy, X1, yEnd, 0.18, 90);
      // Tread, loose gravel and paired wheel ruts all follow the same
      // vanishing point. End each band at the floor edge, even on resize.
      const path=(u,y)=>floorX(L,800+60*Math.sin(y*.012)+u,y);
      const snow=L.style.snowGround, sand=kind==='sandground';
      const dirt=snow?'#a39d8f':sand?'#987644':'#a07d52';
      for (const [u,width,alpha] of [[0,122,.12],[0,104,.22],[0,83,.28],[-49,9,.18],[49,9,.18],[-49,3,.16],[49,3,.16]]) {
        c.beginPath();
        for(const d of [-1,1]) for(let i=0;i<=128;i++) {
          const y=lerp(fy,yEnd,d<0?i/128:1-i/128);
          c.lineTo(path(u+d*width+r.float(-1,1)*Math.sqrt(width),y),y);
        }
        c.closePath(); c.fillStyle=css(width<10?'#573b2a':dirt,alpha); c.fill();
      }
      for(let i=0;i<6;i++){
        c.beginPath(); c.fillStyle=i%2?'#ffe5ab45':'#261d1850';
        for(let j=0;j<420;j++){
          const y=r.float(fy,yEnd), s=depthScale(L,y);
          const x=i<2 ? path((j%2?1:-1)*r.float(72,124),y) : r.float(X0,X1);
          const w=s*r.float(.85,6),dy=r.float(1,3)*s;
          c.moveTo(x,y);c.lineTo(x+w*.32,y-dy);c.lineTo(x+w,y-.42*dy);c.lineTo(x+w*.65,y+.34*dy);
        }
        c.fill();
      }
      if(!snow&&!sand) for(let i=0;i<520;i++){
        const y=r.float(fy,yEnd), s=depthScale(L,y), x=i%3?r.float(X0,X1):path((i%2?1:-1)*r.float(94,125),y);
        if(Math.abs(path(0,y)-x)<s*125)continue;
        c.beginPath(); c.fillStyle=i%2?'#e6c56a75':'#2935198f';
        for(let j=-2;j<=2;j++){
          const u=x+j*2.5*s;
          c.moveTo(u,y);c.lineTo(u+s*j*2.2,y-r.float(2,13)*s);c.lineTo(u+2*s,y);
        }
        c.fill();
      }
      break;
    }
    default: fill(mulc(pal.stone, 0.5));
  }
  if (L.kind==='market'||kind==='flagstone') {
    for(let i=0;i<2;i++) {
      c.fillStyle=i?'#2c1d1445':'#ffe6ac42'; c.beginPath();
      for(let k=0;k<1150;k++){
        const x=r.float(X0,X1), y=r.float(fy,yEnd), s=depthScale(L,y);
        c.rect(x,y,r.float(1,5)*s,r.float(.5,1.8)*s);
      }
      c.fill();
    }
  }
  c.fillStyle = ramp(c, 0, fy, 0, yEnd, L.outdoor?'#140c1d35':'#140c1dbd', '#3d1e151d', '#ecab6315', '#100b1c8c');
  c.fillRect(X0, fy, X1-X0, yEnd-fy);
  if (!L.outdoor) {
    for (const win of L.windows) {
      const sx = win.x - lit.sunDir * 240;
      c.save(); c.translate(sx, fy + 162); c.scale(1,.35);
      c.fillStyle = rg(c, 0, 0, 0, 190, [[0, css('#ffe2a1', .34 * lit.shaft)], [1, '#ffd79600']]);
      c.fillRect(-190, -190, 380, 380); c.restore();
    }
  }
  if (L.outdoor && (L.weather === 'rain' || L.weather === 'storm')) {
    const wet = new RNG(hash(L.seed, 0xd64));
    c.fillStyle = ramp(c, 0, fy, 0, yEnd, '#2e3b514d', '#1c26394d');
    c.fillRect(X0, fy, X1-X0, yEnd-fy);
    for (let i=0; i<120; i++) {
      const x = wet.float(X0,X1), y = wet.float(fy,yEnd);
      for (let j=0; j<8; j++) {
        const sy = y + wet.float(-12,12);
        line(c,x-wet.float(6,43),sy,x+wet.float(7,43),sy, '#c5d7df33', wet.float(.5,2));
      }
    }
  }
  // decals
  for (const d of L.decals) {
    if (d.type === 'rug') drawRug(c, L, d, r, pal);
    else if (d.type === 'runner') {
      const ya = zToY(L, d.z0), yb = zToY(L, d.z1), cols = d.colors.map(C);
      floorQuad(c, L, d.X0, d.X1, yb, ya + 10); c.fillStyle = css(cols[0]); c.fill();
      floorQuad(c, L, d.X0 + 12, d.X1 - 12, yb, ya + 10); c.fillStyle = css(mulc(cols[0], 0.82)); c.fill();
      for (const Xb of [d.X0 + 6, d.X1 - 6]) { c.strokeStyle = css(pal.gold); c.lineWidth = 2; c.beginPath(); c.moveTo(floorX(L, Xb, yb), yb); c.lineTo(floorX(L, Xb, ya + 10), ya + 10); c.stroke(); }
    } else if (d.type === 'straw') {
      for (let i = 0; i < d.n * 14; i++) { const X = lerp(d.X0, d.X1, r.next()), y = lerp(zToY(L, d.z0), zToY(L, d.z1), r.next()), x = floorX(L, X, y); c.strokeStyle = css(mulc(pal.straw, 0.5 + r.next() * 0.5), 0.8); c.lineWidth = 1.2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r.next() - 0.5) * 18, y + (r.next() - 0.5) * 4); c.stroke(); }
    } else if (d.type === 'puddle') {
      const ya = zToY(L, d.z0), yb = zToY(L, d.z1), xa = floorX(L, d.X0, (ya + yb) / 2), xb = floorX(L, d.X1, (ya + yb) / 2);
      ell(c, (xa + xb) / 2, (ya + yb) / 2, (xb - xa) / 2, (yb - ya) / 2); c.fillStyle = 'rgba(14,18,22,0.75)'; c.fill();
      ell(c, (xa + xb) / 2 - (xb - xa) * 0.1, (ya + yb) / 2 - (yb - ya) * 0.15, (xb - xa) * 0.25, (yb - ya) * 0.12); c.fillStyle = 'rgba(160,170,170,0.18)'; c.fill();
    } else if (d.type === 'wet') {
      for (let i = 0; i < d.n; i++) { const X = lerp(d.X0, d.X1, r.next()), y = lerp(zToY(L, d.z0), zToY(L, d.z1), r.next()), x = floorX(L, X, y), rx = 30 + r.next() * 60; ell(c, x, y, rx, rx * 0.16); c.fillStyle = 'rgba(10,14,18,0.22)'; c.fill(); ell(c, x - rx * 0.2, y - 1, rx * 0.4, rx * 0.04); c.fillStyle = 'rgba(210,225,230,0.12)'; c.fill(); }
    } else if (d.type === 'stain') {
      for (let i = 0; i < d.n; i++) { const X = lerp(d.X0, d.X1, r.next()), y = lerp(zToY(L, d.z0), zToY(L, d.z1), r.next()), x = floorX(L, X, y); ell(c, x, y, 20 + r.next() * 30, 6 + r.next() * 8); c.fillStyle = 'rgba(70,30,20,0.18)'; c.fill(); }
    }
  }
  // occlusion near the wall line
  c.fillStyle = lg(c, 0, fy - 2, 0, fy + 70, [[0, 'rgba(6,4,2,0.55)'], [1, 'rgba(6,4,2,0)']]); c.fillRect(X0, fy - 2, X1 - X0, 72);
  if (L.style.snowGround) { c.fillStyle = 'rgba(236,240,246,0.12)'; c.fillRect(X0, fy, X1 - X0, yEnd - fy); }
}

// =============================================================================================
// foreground frame (screen anchored) + vignette
// =============================================================================================
function drawFore(c, L, E, lit, cw, ch, r) {
  const pal = E.pal, cc = pal.cloth, dk = clamp(0.55 + lit.dark * 0.4, 0, 0.95);
  const shade = col => css(mixc(col, '#0a0806', dk));
  if (!L.outdoor) {
    if (L.style.wall === 'felt') {
      for (const s of [-1, 1]) {
        const x0 = s < 0 ? 0 : cw, wv = cw * 0.075;
        c.beginPath(); c.moveTo(x0, -10); c.lineTo(x0 - s * wv * 1.2, -10); c.quadraticCurveTo(x0 - s * wv * 0.6, ch * 0.5, x0 - s * wv, ch + 10); c.lineTo(x0, ch + 10); c.closePath();
        c.fillStyle = shade(pal.plaster); c.fill();
        c.strokeStyle = css(mixc(cc[0], '#0a0806', dk * 0.8)); c.lineWidth = Math.max(2, cw * 0.004); c.stroke();
      }
    } else {
      const bh = ch * 0.075;
      c.fillStyle = lg(c, 0, 0, 0, bh, [[0, shade(mulc(pal.wood, 0.5))], [0.7, shade(mulc(pal.wood, 0.7))], [1, shade(mulc(pal.wood, 0.3))]]);
      if (L.kind === 'dungeon') { c.beginPath(); c.moveTo(-10, -10); c.lineTo(cw + 10, -10); c.lineTo(cw + 10, ch * 0.32); c.quadraticCurveTo(cw * 0.5, -ch * 0.12, -10, ch * 0.32); c.closePath(); c.fillStyle = shade(mulc(pal.stone, 0.5)); c.fill(); }
      else c.fillRect(-10, -10, cw + 20, bh + 10);
      const pw = cw * 0.035;
      for (const s of [0, 1]) {
        const x = s ? cw - pw : 0;
        c.fillStyle = lg(c, x, 0, x + pw, 0, [[0, shade(mulc(pal.wood, s ? 0.6 : 0.35))], [1, shade(mulc(pal.wood, s ? 0.35 : 0.6))]]);
        if (L.style.wall === 'marble' || L.style.wall === 'arches' || L.kind === 'dungeon') c.fillStyle = lg(c, x, 0, x + pw, 0, [[0, shade(mulc(pal.stone, s ? 0.7 : 0.4))], [1, shade(mulc(pal.stone, s ? 0.4 : 0.7))]]);
        c.fillRect(x - 6, -10, pw + 12, ch + 20);
        // knee brace
        if (L.kind !== 'dungeon') { c.strokeStyle = shade(mulc(pal.wood, 0.45)); c.lineWidth = pw * 0.55; c.beginPath(); c.moveTo(s ? cw - pw : pw, bh + pw * 2.2); c.lineTo(s ? cw - pw * 3.2 : pw * 3.2, bh * 0.85); c.stroke(); }
      }
      if (L.kind === 'loft') { // under the roof: the eaves slope in from both sides, rafters showing
        for (const sd of [0, 1]) {
          const x0 = sd ? cw : 0, x1 = sd ? cw * 0.7 : cw * 0.3, y1 = ch * 0.46;
          c.beginPath(); c.moveTo(x0, bh); c.lineTo(x1, bh); c.lineTo(x0, y1); c.closePath();
          c.fillStyle = lg(c, x0, bh, x1, bh, [[0, shade(mulc(pal.wood, 0.28))], [1, shade(mulc(pal.wood, 0.5))]]); c.fill();
          for (let k = 1; k < 6; k++) { const t = k / 6; line(c, x0, bh + (y1 - bh) * t, lerp(x1, x0, t), bh, shade(mulc(pal.wood, 0.22)), Math.max(2, cw * 0.003)); }
          line(c, x1, bh, x0, y1, shade(mulc(pal.wood, 0.6)), Math.max(4, cw * 0.006));
        }
      }
      if (L.kind === 'tavern') for (let i = 0; i < 5; i++) { const x = cw * (0.18 + i * 0.16) + r.next() * 20, l = ch * (0.05 + r.next() * 0.05); line(c, x, bh * 0.9, x, bh + l * 0.3, shade('#4a3a2a'), 1.5); for (let k = 0; k < 6; k++) { ell(c, x + (r.next() - 0.5) * 12, bh + l * (0.3 + k * 0.13), 4 + r.next() * 4, 7); c.fillStyle = shade(r.pick([C('#5a6a3a'), C('#7a6a3a'), C('#8a7a5a'), C('#6a3a22')])); c.fill(); } }
      if (L.kind === 'hall' || L.kind === 'court') for (const s of [0.24, 0.76]) { const x = cw * s, bw = cw * 0.05; c.beginPath(); c.moveTo(x - bw, bh); c.lineTo(x + bw, bh); c.lineTo(x + bw, bh + ch * 0.12); c.lineTo(x, bh + ch * 0.09); c.lineTo(x - bw, bh + ch * 0.12); c.closePath(); c.fillStyle = shade(cc[0]); c.fill(); c.strokeStyle = shade(pal.gold); c.lineWidth = 2; c.stroke(); }
      if (L.kind === 'dungeon') for (const s of [0.12, 0.88]) { for (let k = 0; k < 8; k++) { ell(c, cw * s + Math.sin(k) * 2, ch * 0.05 + k * ch * 0.028, 4, 7); c.strokeStyle = shade(C('#5a5a60')); c.lineWidth = 2.5; c.stroke(); } }
    }
  } else if (L.kind === 'village' || L.kind === 'camp') {
    const leaf = L.season === 'autumn' ? [C('#8a4a1a'), C('#a8642a')] : L.season === 'winter' ? [C('#3a3a34'), C('#4a4a44')] : [C('#2e4a22'), C('#3e5a2a')];
    c.strokeStyle = shade(mulc(pal.wood, 0.4)); c.lineWidth = Math.max(4, cw * 0.008);
    c.beginPath(); c.moveTo(-10, ch * 0.02); c.quadraticCurveTo(cw * 0.12, ch * 0.05, cw * 0.26, ch * 0.02); c.stroke();
    if(L.season!=='winter') for(let i=0;i<26;i++) {
      const u=r.next(),x=u*cw*.26,y=ch*(.02+.06*u*(1-u)),len=r.float(.023,.079)*ch;
      c.save(); c.translate(x,y); c.rotate(r.float(-1.1,1.1));
      line(c,0,0,0,len,shade(pal.wood),1.8);
      for(const d of [-1,1]) {
        c.beginPath(); c.moveTo(0,len*.37);
        c.quadraticCurveTo(d*len*.71,len*.38,d*len*.84,len);
        c.quadraticCurveTo(d*len*.26,len*.96,0,len*.37);
        c.fillStyle=shade(r.pick(leaf)); c.fill();
        line(c,0,len*.4,d*len*.64,len*.85,'#bbbf7e33',1);
      }
      c.restore();
    }
    for (let i = 0; i < 80; i++) { const x = r.next() * cw, h2 = ch * (0.02 + r.next() * 0.05); c.strokeStyle = shade(L.style.snowGround ? C('#8a9490') : r.pick(leaf)); c.lineWidth = 2; c.beginPath(); c.moveTo(x, ch + 4); c.quadraticCurveTo(x + (r.next() - 0.5) * 12, ch - h2 * 0.6, x + (r.next() - 0.5) * 18, ch - h2); c.stroke(); }
  } else if (L.kind === 'market') {
    const n = 7, aw = cw * 0.32;
    for (let i = 0; i < n; i++) { const x0 = -10 + i * aw / n; poly(c, [x0, -10, x0 + aw / n, -10, x0 + aw / n - 8, ch * 0.06, x0 - 8, ch * 0.06]); c.fillStyle = shade(i % 2 ? cc[2] : cc[0]); c.fill(); c.beginPath(); c.moveTo(x0 - 8, ch * 0.06); c.quadraticCurveTo(x0 + aw / n / 2 - 8, ch * 0.08, x0 + aw / n - 8, ch * 0.06); c.fill(); }
  } else if (L.kind === 'arena') {
    c.fillStyle = shade(mulc(pal.wood, 0.5)); c.fillRect(-10, ch * 0.94, cw + 20, ch * 0.08);
    for (let x = cw * 0.04; x < cw; x += cw * 0.16) c.fillRect(x, ch * 0.86, cw * 0.018, ch * 0.16);
    c.fillRect(-10, ch * 0.88, cw + 20, ch * 0.02);
  }
  // vignette
  const g = c.createRadialGradient(cw / 2, ch * 0.48, Math.min(cw, ch) * 0.3, cw / 2, ch * 0.5, Math.hypot(cw, ch) * 0.62);
  g.addColorStop(0, 'rgba(12,9,6,0)'); g.addColorStop(0.7, 'rgba(12,9,6,0.18)'); g.addColorStop(1, `rgba(10,7,5,${(0.62 + lit.dark * 0.2).toFixed(3)})`);
  c.fillStyle = g; c.fillRect(-10, -10, cw + 20, ch + 20);
}

// =============================================================================================
// figures
// =============================================================================================
const HAT_BY_CULTURE = { steppe: 'bork', north: 'hood', west: 'chaperon', desert: 'turban', empire: 'none', forest: 'fur', highland: 'bonnet' };

function figureLook(P, L) {
  const p = P.person, hh = hashStr(p.identity ?? p.id), role = p.role, cul = L.culture, pal = L.pal;
  const genes = p.genes;
  const age = p.age ?? 20 + Math.floor(hash01(hh, 53)*38);
  let female = p.female;
  if (female == null) female = role === 'lady' || (['commoner', 'merchant', 'innkeeper', 'notable', 'wanderer', 'bard', 'gambler'].includes(role) && hash01(hh, 11) < 0.28);
  const beard = !female && role !== 'lady' && (genes?.beard ? genes.beard !== 'none' : hash01(hh, 13) < pal.beard);
  const longBeard = beard && (genes?.beard ? ['long','braided','forked'].includes(genes.beard) : hash01(hh, 37) < .35);
  const longHair = genes?.hairStyle ? /long|braid|queue|wavy|shaggy/i.test(genes.hairStyle)
    : female || (['north', 'highland', 'forest'].includes(cul) && hash01(hh, 17) < .5);
  let hat = 'none';
  const ch = HAT_BY_CULTURE[cul] || 'none';
  if (role === 'ruler') hat = 'crown';
  else if (role === 'lord') hat = hash01(hh, 19) < 0.5 ? 'circlet' : ch === 'none' ? 'circlet' : ch;
  else if (role === 'lady') hat = 'veil';
  else if (role === 'guard') hat = 'helm';
  else if (role === 'smith') hat = 'band';
  else if (role === 'prisoner') hat = 'none';
  else if (role === 'wanderer') hat = 'hood';
  else if (role === 'priest') hat = female ? 'veil' : 'hood';
  else if (female) hat = hash01(hh, 23) < 0.7 ? 'kerchief' : 'none';
  else hat = hash01(hh, 23) < 0.65 ? ch : 'none';
  const robe = female || ['ruler', 'lord', 'lady', 'priest'].includes(role) || (role === 'merchant' && ['desert', 'steppe', 'empire'].includes(cul)) || (role === 'notable' && hash01(hh, 29) < 0.6);
  const cloak = ['ruler', 'lord', 'wanderer'].includes(role) || (role === 'notable' && hash01(hh, 31) < 0.3);
  const skin = Number.isFinite(genes?.skin) ? genes.skin : lerp(pal.skin[0], pal.skin[1], hash01(hh, 7));
  const hue = Number.isFinite(genes?.skinHue) ? clamp(genes.skinHue, -1, 1) : 0;
  const grey = Number.isFinite(genes?.greyAge) ? genes.greyAge : 46;
  const hair = isHex(genes?.hairColor) ? C(genes.hairColor) : pal.hair[hh % pal.hair.length] || C('#3a2a1c');
  return {
    seed: hh, genes, age, female, beard, longBeard, longHair, hat, robe, cloak,
    skin: C(skinColor(clamp(skin,0,1), hue)), hair: mixc(hair, '#cbc3b6', smooth(grey-6,grey+22,age)*.82),
    helm: L.style.helm, fur: cul === 'steppe' || cul === 'north' || cul === 'forest',
  };
}

// Sample the light at the upper body, once per palette. The artist's space
// faces right, so mirror the light as well as the pose.
export function figureLight(P, L, lit) {
  const y = P.y - P.lift - (P.h - 68) * P.sc;
  let best = 0, side = L.outdoor && lit.sunDir < 0 ? -1 : 1;
  let warmth = lit.warm;
  for (const g of L.lights) {
    const falloff = 1 - Math.hypot(g.x-P.x, g.y-y)/g.r;
    const amount = lightMult(g,lit) * g.i * falloff;
    if (amount <= best) continue;
    best = amount;
    side = g.x >= P.x ? 1 : -1;
    warmth = g.warm;
  }
  const strength = clamp(best + (L.outdoor ? .34*lit.shaft : 0),0,1);
  const opacity = (.08 + .055*lit.day + .095*strength) * (P.dim ? .58 : 1);
  const tone = mixc('#e4e3ce','#ffd18a',warmth);
  return {
    side:side*P.facing, rim:best*(.4+clamp(warmth,0,1)*.46),
    glint:css(tone,opacity), ink:css('#25121a',(P.dim ? .22 : .33) * (1-.3*lit.dark)),
  };
}

function figureColors(P, L, lit) {
  const p = P.person, pal = L.pal;
  P.look = P.look || figureLook(P, L);
  const lk = P.look;
  const lf = lightField(L, lit, P.x, P.y - P.lift - 140 * P.sc);
  const d = clamp(lf.d * (P.dim ? 1.18 : 1) + (P.dim ? 0.08 : 0), 0, 0.95), w = lf.warm;
  const sh = col => mixc(mixc(col, lit.darkTint, d * 0.9), lit.warmTint, w * 0.2);
  let main = C(p.colors[0]), trim = C(p.colors[1]);
  if (p.role === 'prisoner') { main = mixc(main, '#6a6050', 0.7); trim = mixc(trim, '#5a5244', 0.7); }
  if (P.dim) { main = mixc(main, '#5a5044', 0.35); trim = mixc(trim, '#5a5044', 0.35); }
  const k = {};
  const set = (key, col) => { k[key] = css(sh(col)); };
  set('main', main); set('mainD', mulc(main, 0.66)); set('mainL', mixc(main, '#fff4dc', 0.2));
  set('trim', trim); set('trimD', mulc(trim, 0.68)); set('skin', lk.skin); set('skinD', mulc(lk.skin, 0.78));
  set('hair', lk.hair); set('dark', C('#241a12')); set('boot', C('#2e2016')); set('metal', C('#8e969a')); set('metalD', C('#4a5054'));
  set('leather', pal.leather); set('apron', mixc(pal.vellum2, '#8a7a5a', 0.25)); set('gold', pal.goldHi); set('wood', pal.wood);
  set('cloth', pal.vellum); set('fur', lk.fur ? C('#5a4430') : C('#d8cbb0')); set('veil', mixc(pal.vellum, trim, 0.15));
  set('veilD', mixc(pal.vellum, trim, .48));
  set('kerchief', mixc(trim, main, .36 * hash01(lk.seed, 55)));
  set('hairShadow', mixc(lk.hair, '#1b100f', .48));
  set('hairLight', mixc(lk.hair, '#ffdda2', .19));
  set('skinShadow', mixc(lk.skin, '#4d2020', .47));
  set('skinLit', mixc(lk.skin, '#ffe3c2', .18));
  set('brow', mixc(lk.hair, '#291911', .65));
  set('lip', mixc(lk.skin, '#9b3730', lk.female ? .63 : .44));
  set('white', mixc(lk.skin, '#fff7de', .68));
  set('iris', isHex(lk.genes?.eyeColor) ? lk.genes.eyeColor : hash01(lk.seed, 72) < .35 ? '#486158' : '#58381c');
  P.k = Object.assign(k, figureLight(P,L,lit));
}

// Paint in joint-local space. The upper sleeve overlaps the elbow, and
// the forearm ends inside the palm even when the pose is mirrored.
function sleeveFold(c, x, y, dx, dy) {
  // Taper the shadow into the cloth rather than outlining each pleat.
  c.fillStyle = '#170f2342'; c.beginPath();
  c.moveTo(x,y); c.quadraticCurveTo(x+dx*.25+2,y+dy*.65,x+dx,y+dy);
  c.quadraticCurveTo(x+dx*.25-2,y+dy*.55,x,y); c.fill();
  c.strokeStyle = '#ffeac323'; c.lineWidth = .9; c.stroke();
}
function upperSleeve(c, [sx, sy], [ex, ey], k, front) {
  c.save(); c.translate(sx, sy); c.rotate(Math.atan2(ey - sy, ex - sx));
  const len = Math.hypot(ex - sx, ey - sy);
  c.beginPath(); c.moveTo(-8, 3);
  c.bezierCurveTo(-12, -8, 0, -14, 10, -11);
  c.quadraticCurveTo(21,-8,len-11,-10);
  c.quadraticCurveTo(len-6,-11,len-6,-8);
  c.quadraticCurveTo(len+8,-10,len+8,0);
  c.quadraticCurveTo(len+10,12,len-5,10);
  c.quadraticCurveTo(len-12,15,len-18,10);
  c.bezierCurveTo(15,12,-4,16,-8,3); c.closePath();
  c.fillStyle = ramp(c,4,-15,15,12,front ? k.mainL : k.main,k.main,k.main,k.mainD); c.fill();
  c.strokeStyle = '#190f1e44'; c.lineWidth = .75; c.stroke();
  if (front) {
    // Turn the light into the sleeve's frame so the glint stays on the
    // same side of the shoulder as the elbow rises.
    const u = (k.side*(ex-sx)-(ey-sy))/len, v = (sx-ex-k.side*(ey-sy))/len;
    c.strokeStyle = ramp(c,11*u,11*v,0,0,k.glint,'#ffebc300');
    c.lineWidth = 1.2; c.stroke();
  }
  sleeveFold(c,5,11,8,-14);
  sleeveFold(c,len-16,11,6,-12);
  sleeveFold(c,len-6,-8,-15,3);
  c.restore();
}
function lowerSleeve(c, [ex, ey, x, y], k, front, bare) {
  const len = Math.hypot(x - ex, y - ey);
  c.save(); c.translate(ex, ey); c.rotate(Math.atan2(y - ey, x - ex));
  c.beginPath(); c.moveTo(-3,-6);
  c.quadraticCurveTo(5,-10,16,-8);
  c.quadraticCurveTo(len-9, bare ? -4 : -6,len-2, bare ? -4 : -6);
  c.lineTo(len-2,bare ? 4 : 7);
  if (!bare) {
    c.quadraticCurveTo(len-9,7,len-14,9);
    c.quadraticCurveTo(len-17,11,len-20,9);
  }
  c.quadraticCurveTo(13,bare ? 7 : 11,6,9);
  c.quadraticCurveTo(-11,10,-3,-6); c.closePath();
  c.fillStyle = bare ? ramp(c,0,-9,0,9,k.skinD,k.skin,k.skin,k.skinD)
    : ramp(c,0,-11,5,9,front ? k.mainL : k.main,k.main,k.main,k.mainD);
  c.fill(); c.strokeStyle = '#1d132324'; c.lineWidth = .75; c.stroke();
  // A rolled sleeve on artisans leaves the lower arm uncovered.
  const edge = bare ? 5 : len - 10, half = bare ? 10 : 8;
  c.fillStyle = ramp(c,0,-half,0,half, k.trimD, k.trim, k.trimD);
  c.beginPath(); c.moveTo(edge,-half); c.quadraticCurveTo(edge+3,-half-1,edge+6,-half);
  c.quadraticCurveTo(edge+9,0,edge+6,half); c.lineTo(edge,half); c.quadraticCurveTo(edge+2,1,edge,-half); c.fill();
  c.strokeStyle = '#ffebc25e'; c.lineWidth = 1;
  c.beginPath(); c.moveTo(edge+4,-half+1); c.quadraticCurveTo(edge+6,0,edge+4,half-1); c.stroke();
  if (!bare) {
    sleeveFold(c,edge-1,-6,-10,6);
    sleeveFold(c,edge-4,7,-14,-3);
    sleeveFold(c,2,8,9,-13);
  }
  c.restore();
}
function figureHand(c, [ex, ey, x, y], k, front, grip) {
  c.save(); c.translate(x, y); c.rotate(Math.atan2(y-ey,x-ex));
  const tip = grip ? 6 : 9;
  c.beginPath(); c.moveTo(-5,-4); c.quadraticCurveTo(-1,-6,3,-5);
  c.quadraticCurveTo(tip+1,-5,tip,0); c.quadraticCurveTo(tip,5,tip-4,5.5);
  c.quadraticCurveTo(-1,7,-5,4); c.closePath();
  c.fillStyle = ramp(c,0,-6,0,6,k.skinD,k.skin,k.skinD); c.fill();
  c.strokeStyle = '#46231777'; c.lineWidth = .75; c.stroke();
  c.beginPath(); c.moveTo(tip,-1); c.lineTo(tip-4,-1.4); c.moveTo(tip,1.8); c.lineTo(tip-4,1.4); c.stroke();
  c.fillStyle = front ? k.skin : k.skinD;
  c.beginPath(); c.moveTo(-5,-3); c.quadraticCurveTo(-3,-8,3,-6);
  c.quadraticCurveTo(6,-4,2,-3); c.quadraticCurveTo(-1,-3,-3,-1); c.fill(); c.stroke();
  c.restore();
}
// Leather folds, handles and fingers share the same moving board.
function drawBellows(c, k, at) {
  const { hingeX:x, hingeY:y } = BELLOWS;
  const [gx,gy] = at.n, start = 56;
  const top = lerp(gy,y,(start-gx)/(x-gx)), bottom = y+14;
  for (const foot of [start+4,x-9]) {
    line(c,foot,bottom,foot-4,0,k.wood,7);
    line(c,foot-2,bottom,foot-6,0,'#ffe8c128',1.5);
  }
  line(c,start+2,bottom+9,x-9,bottom+27,k.wood,5);
  line(c,x,y,x+83,y-14,k.metalD,7);
  line(c,x,y-2,x+83,y-16,k.metal,1.5);
  for (let i=0;i<4;i++) {
    const y0=lerp(top,bottom,i/4), y1=lerp(top,bottom,(i+1)/4);
    const end = y+i*1.2;
    poly(c,[start,y0,x,end,x,end+2,start,y1,start-3,(y0+y1)/2]);
    c.fillStyle = ramp(c,0,y0,0,y1,k.dark,k.leather,k.wood); c.fill();
  }
  line(c,start-3,bottom,x,y+5,k.wood,7);
  const end = gy-8*(y-gy)/(x-gx);
  line(c,gx-8,end,x,y,k.wood,6);
  line(c,gx-8,end-2,x,y-2,'#ffdf974a',1.4);
  ell(c,x,y,4,4); c.fillStyle=k.metal; c.fill();
}

function drawHeldItem(c, item, x, y, k, P, at) {
  if (item === 'tankard') {
    c.save(); c.translate(x,y); c.rotate(-(at.tilt || 0));
    tankard(c,'#986239',false,false);
    c.restore();
  }
  else if (item === 'rag') {
    rrect(c,x-10,y+1,22,6,2); c.fillStyle=k.apron; c.fill();
    line(c,x-9,y+4,x+9,y+4,'#62361c69',1.2);
  } else if (item === 'towel') {
    for (let i=0;i<3;i++) {
      const top = y-6*(i+1), edge = x-9+i;
      rrect(c,edge,top,at.f[0]-edge+7-i,6,2.4);
      c.fillStyle = ramp(c,0,top,0,top+6,k.cloth,k.cloth,k.apron); c.fill();
      line(c,edge+6,top+1,edge+6,top+5,k.trim,2);
    }
  }
  else if (item === 'hammer') {
    const {reach,halfHeight:h,halfWidth:w} = HAMMER;
    c.save(); c.translate(x,y); c.rotate(at.angle);
    line(c,-2,0,reach,0,k.wood,4.8);
    line(c,6,-1,reach,-1,'#efbc785e',1);
    c.fillStyle = ramp(c,0,-h,0,h,k.metalD,k.metal,k.metalD);
    poly(c,[reach-w,-h,reach+w,-h,reach+w*.74,-h*.34,reach+w,h*.68,reach+w,h,reach-w,h,reach-w,h*.68,reach-w*.74,-h*.34]);
    c.fill();
    line(c,reach-w*.74,-h*.38,reach-w,h*.62,'#f9d7a8a2',1.4);
    line(c,reach-w*.6,h*.55,reach+w*.7,h*.55,'#241725b0',1.3);
    for(let i=0;i<3;i++)line(c,reach-w-3-i*3,-2,reach-w-4-i*3,2,'#c19760',1.25);
    fillR(c,reach-w,-h,2*w,1.5,'#dfdfd5');
    fillR(c,reach-w,h-2,2*w,2,k.metal);
    ell(c,reach,0,1.9,2.5); c.fillStyle = k.wood; c.fill();
    c.restore();
  } else if (item === 'tongs') {
    const [tx,ty] = at.target;
    c.fillStyle = ramp(c,tx-11,0,tx+14,0,'#933516','#ffc358','#ff8c28','#b5380b');
    c.fillRect(tx-11,ty,25,HAMMER.stock);
    for (const s of [-1, 1]) {
      line(c,x+s*3,y-s*3,tx-18,ty-7,k.metalD,2.6);
      line(c,tx-18,ty-7,tx-10-s*1.5,ty+1+s*2,k.metal,2.4);
    }
    ell(c,tx-18,ty-7,2.1,2.1); c.fillStyle=k.metal; c.fill();
  }
}

function trouserLeg(c, k, hx, hy, kx, ky, ax, ay) {
  // The baggy cloth rounds the knee, then gathers above the leather.
  const cloth = (x, y, a, b) => ramp(c,x,y,a,b,k.dark,k.boot,k.boot,k.leather);
  c.save(); c.translate(hx,hy); c.rotate(Math.atan2(ky-hy,kx-hx));
  const n = Math.hypot(kx-hx,ky-hy);
  c.fillStyle = cloth(0,11,0,-14);
  c.beginPath(); c.moveTo(0,-11);
  c.quadraticCurveTo(n*.68,-12,n,-9); c.quadraticCurveTo(n+10,-8,n+9,1);
  c.quadraticCurveTo(n+8,11,n-4,10); c.quadraticCurveTo(n*.38,14,0,11);
  c.closePath(); c.fill(); c.restore();
  c.save(); c.translate(kx,ky); c.rotate(Math.atan2(ay-ky,ax-kx));
  const d = Math.hypot(ax-kx,ay-ky);
  c.fillStyle = cloth(0,11,0,-13); c.beginPath(); c.moveTo(-3,-9);
  c.bezierCurveTo(7,-11,14,-8,d,-6); c.lineTo(d,6);
  c.quadraticCurveTo(14,13,7,9); c.quadraticCurveTo(-7,11,-8,2);
  c.quadraticCurveTo(-9,-6,-3,-9); c.fill();
  c.strokeStyle = '#150f215a'; c.lineWidth = 1.5;
  c.beginPath(); c.moveTo(3,8); c.quadraticCurveTo(9,5,9,-4);
  c.moveTo(9,9); c.quadraticCurveTo(13,7,14,4); c.stroke();
  c.strokeStyle = '#fdd5a02a'; c.lineWidth = 1.2;
  c.beginPath(); c.moveTo(-4,-6); c.quadraticCurveTo(1,-9,6,-7); c.stroke();
  c.restore();
}

function boot(c, x, k, knee = x, low = false) {
  c.save(); c.translate(x,0);
  if (!low) {
    c.save(); c.translate(0,-8);
    c.rotate(Math.atan2(knee-x, 48));
    c.fillStyle = ramp(c,-8,0,8,0,k.dark,k.boot,k.leather,k.boot);
    c.beginPath(); c.moveTo(-8,-22); c.lineTo(8,-22);
    c.quadraticCurveTo(6,-13,6,1); c.lineTo(-6,1);
    c.quadraticCurveTo(-10,-14,-8,-22); c.fill();
    c.fillStyle = k.leather;
    c.beginPath(); c.moveTo(-9,-23); c.quadraticCurveTo(2,-21,9,-24);
    c.lineTo(9,-19); c.quadraticCurveTo(0,-17,-9,-19); c.fill();
    c.strokeStyle = '#f9d09968'; c.lineWidth = .95;
    c.beginPath(); c.moveTo(-8,-22); c.quadraticCurveTo(0,-20,8,-23); c.stroke();
    line(c,-7,-10,6,-7,k.dark,1.8);
    fillR(c,3,-9,2.5,2,k.leather);
    c.restore();
  }
  // The foot stays flat even when the ankle is flexed on a stool.
  c.beginPath(); c.moveTo(-7,-2); c.quadraticCurveTo(-8,-6,-6,-12);
  c.lineTo(6,-12); c.quadraticCurveTo(8,-7,14,-7);
  c.quadraticCurveTo(19,-7,18,-2); c.closePath();
  c.fillStyle = ramp(c,0,-13,1,-2,k.boot,k.leather,k.boot,k.dark); c.fill();
  c.beginPath(); c.moveTo(-7,-3); c.quadraticCurveTo(9,-2,18,-3);
  c.lineTo(18,0); c.lineTo(-7,0); c.closePath(); c.fillStyle = k.dark; c.fill();
  c.strokeStyle = '#efbf804f'; c.lineWidth = .8;
  c.beginPath(); c.moveTo(2,-11); c.quadraticCurveTo(7,-5,14,-6); c.stroke();
  c.restore();
}

function plantedLeg(c, k, hx, hy, kx, ky, ax) {
  trouserLeg(c, k, hx, hy, kx, ky, ax, -9);
  boot(c, ax, k, kx);
}

function drawSeat(c, P, k, hipY) {
  if (P.seat === 'stool') { c.strokeStyle = k.wood; c.lineWidth = 5; c.beginPath(); c.moveTo(-14, 0); c.lineTo(-8, hipY + 6); c.moveTo(18, 0); c.lineTo(12, hipY + 6); c.stroke(); ell(c, 2, hipY + 6, 22, 5); c.fillStyle = k.wood; c.fill(); }
  else if (P.seat === 'bench') { fillR(c, -40, hipY + 4, 84, 8, k.wood); fillR(c, -34, hipY + 12, 6, -hipY - 12, k.dark); fillR(c, 30, hipY + 12, 6, -hipY - 12, k.dark); }
}

export function drawFigure(c, P, t, reduced = false, profile = paintProfile) {
  const k = P.k, lk = P.look, role = P.person.role;
  if (!k || !lk) return;
  const joints = figurePose(P, t, reduced);
  const { tt, ph, pose, hipY, lean, Sy, hx, hy, nod, at, sF, sN, far, near } = joints;
  c.save();
  c.translate(P.x, P.y - P.lift);
  c.scale(P.sc * P.facing, P.sc);
  // contact shadow
  if (!P.lift || pose !== 'sit') shadow(c, 4, 0, pose === 'ground' ? 46 : 40, 8, 0.35);
  if (lk.cloak) drawCloak(c, P, Sy, hipY, lean);
  // guard's shield on the far arm
  if (at.item === 'spear') {
    const x=at.n[0], y=Sy-148;
    line(c,x,y,x+2,0,k.wood,4.6);
    line(c,x-1,y,x+1,-4,'#edbe8170',1.1);
    poly(c,[x-6,y-4,x,y-30,x+6,y-4,x,y+4]);
    c.fillStyle=ramp(c,x-6,y,x+6,y,k.metalD,'#f6e5ca',k.metal,'#434552');c.fill();
    line(c,x,y-28,x,y+3,'#ffefcec7',1);
    for(let i=0;i<4;i++)fillR(c,x-3,y+2+i*3,6,2,i%2?k.gold:k.dark);
    poly(c,[x+2,y+5,x+13,y+17,x+10,y+14,x+14,y+27,x+6,y+21]);
    c.fillStyle=k.cloth;c.fill();
    fillR(c,x-1,-9,6,8,k.metalD); fillR(c,x-1,-9,6,2,k.gold);
  }
  if (P.action === 'pump') drawBellows(c,k,at);
  // far arm (behind the body)
  const bare = role === 'smith' || role === 'innkeeper';
  if (!at.cross) {
    upperSleeve(c, sF, far, k, false);
    lowerSleeve(c, far, k, false, bare);
    if (P.action === 'hammer') drawHeldItem(c, 'tongs', far[2], far[3], k, P, at);
    if (at.item !== 'lute' && at.item !== 'towel') figureHand(c, far, k, false, at.item);
  }
  if (at.behind) lowerSleeve(c, near, k, false, bare);
  // seat
  if (pose === 'sit') drawSeat(c, P, k, hipY);
  // legs
  c.lineCap = c.lineJoin = 'round';
  if (pose === 'stand') {
    const wsh = Math.sin(tt * 0.4 + ph) * 1.5;
    // Transfer the weight through the knees while both soles stay planted.
    if (lk.robe) {
      boot(c,-14,k,-14,true); boot(c,15,k,15,true);
    } else {
      plantedLeg(c,k,9,hipY,17+wsh,-56,15);
      plantedLeg(c,k,-9,hipY,-9+wsh,-54,-14);
    }
  } else if (pose === 'sit') {
    // Offset the far leg so the bench leg never substitutes for a missing calf.
    plantedLeg(c,k,-7,hipY+2,12,hipY+3,-2);
    plantedLeg(c,k,-4,hipY+2,32,hipY+2,29);
  } else if (pose === 'kneel') {
    trouserLeg(c,k,-2,hipY,-6,-10,-34,-10);
    c.save(); c.scale(-1,1); boot(c,34,k,34,true); c.restore();
    plantedLeg(c,k,6,hipY,30,hipY-2,34);
  } else { // ground
    trouserLeg(c,k,6,hipY,36,-15,59,-10);
    boot(c,61,k,61,true);
    plantedLeg(c,k,0,hipY,27,-54,34);
  }
  drawKaftan(c, P, Sy, hipY, lean);
  drawNeck(c, P, joints);
  // The profile follows the same breathing offset as the shoulders and cup.
  const closed = !reduced && frac(tt * .228 + P.phase) < .027;
  c.save(); c.translate(hx, hy); c.rotate(nod);
  profile(c, P, closed);
  if (P.pipe) { line(c, 14, 9.4, 26, 13, k.wood, 2); fillR(c, 24, 7, 5, 7, k.wood); }
  c.restore();
  // held items that sit behind the near hand
  if (at.item === 'lute') {
    c.save(); c.translate(12, Sy + 62); c.rotate(LUTE_ANGLE);
    ell(c, 0, 0, 20, 15); c.fillStyle = lg(c, -20, 0, 20, 0, [[0, k.wood], [1, k.leather]]); c.fill();
    c.lineWidth = 1.5; c.strokeStyle = k.gold; c.stroke();
    ell(c, 2, -1, 4, 4); c.fillStyle = k.dark; c.fill();
    fillR(c, 14, -3, 38, 6, k.wood); fillR(c, 50, -5, 8, 10, k.dark);
    for (const y of [-1, 1]) line(c, -11, y, 52, y, k.cloth, .65);
    for (const x of [52, 56]) line(c, x, -7, x, 7, k.gold, 1.5);
    c.restore();
    figureHand(c, far, k, false, true);
  }
  if (at.item === 'spear') { line(c, at.n[0], Sy - 150, at.n[0] + 2, 0, k.wood, 4); poly(c, [at.n[0] - 5, Sy - 148, at.n[0], Sy - 178, at.n[0] + 5, Sy - 148]); c.fillStyle = k.metal; c.fill(); }
  if (at.item === 'staff') { line(c, at.n[0] + 1, Sy - 70, at.n[0] + 5, 0, k.wood, 5); }
  if (at.cross) {
    // The folded forearm belongs in front of the kaftan.
    upperSleeve(c, sF, far, k, false);
    lowerSleeve(c, far, k, false, bare);
    figureHand(c, far, k, false, true);
  }
  // near arm
  upperSleeve(c, sN, near, k, true);
  if (!at.behind) {
    lowerSleeve(c, near, k, true, bare);
    if (at.item) drawHeldItem(c, at.item, near[2], near[3], k, P, at);
    if (at.item === 'towel') figureHand(c,far,k,false,true);
    if (at.chains) line(c, near[2], near[3], far[2], far[3], k.metalD, 2);
    figureHand(c, near, k, true, at.item || at.cross || at.chains || P.action === 'dice');
  }
  c.restore();
}

// =============================================================================================
// animated props & particles
// =============================================================================================
function drawFlame(c,x,y,w,h,t,seed,inten=1) {
  // The core and transparent outer sheets share a bend. One broad glow,
  // not many additive overlaps which used to burn the whole centre white.
  c.save(); c.translate(x,y); c.scale(w,h*inten);
  const wind=nz(t*1.9,seed*.01)*.13;
  const layers=[
    ramp(c,0,0,0,-1,'#bb391960','#f87522bd','#d839140e'),
    ramp(c,0,0,0,-.82,'#ff962bf2','#ffb02bd4','#ffad3033'),
    ramp(c,0,0,0,-.62,'#fff4c1','#ffda65df','#fff4a743')
  ];
  for(let l=0;l<3;l++) {
    const k=1-l*.23;
    c.beginPath();
    for(let i=-3;i<=3;i++){
      const p=t*3.45+i*2.17+seed;
      const u=i*.109*k, v=k*(1-Math.abs(i)*.16)*(.81+.112*Math.sin(p)+.076*Math.sin(p*1.58));
      const width=k*(.112+.03*Math.cos(p));
      const lean=wind+.076*Math.cos(p*.82), bend=.096*Math.sin(p+.3);
      c.moveTo(u-width,0);
      c.bezierCurveTo(u-width*1.32,-v*.29,u+bend-width*.39,-v*.39,u+bend-width*.46,-v*.58);
      c.quadraticCurveTo(u+bend-width*.45,-v*.76,u+lean,-v);
      c.bezierCurveTo(u+lean*.56,-v*.77,u+bend+width*.23,-v*.71,u+bend+width*.39,-v*.5);
      c.bezierCurveTo(u+width*.55,-v*.29,u+width*1.33,-v*.16,u+width,0);
      c.quadraticCurveTo(u,.05,u-width,0);
    }
    c.fillStyle=layers[l]; c.fill();
  }
  c.restore();
}


function drawAnim(c, a, R, t) {
  const L = R.L, pal = L.pal, lit = R.lit, tt = R.reduced ? t * 0.35 : t;
  switch (a.type) {
    case 'fire': {
      c.save(); c.translate(a.x,a.wy); c.scale(1,.32);
      c.fillStyle=rg(c,0,0,0,a.w*.56,[[0,'#ffce70d0'],[.55,'#f06927a9'],[1,'#ea380100']]);
      c.fillRect(-a.w*.56,-a.w*.56,a.w*1.12,a.w*1.12); c.restore();
      drawFlame(c, a.x, a.wy, a.w, a.h, tt, a.seed % 997, 1);
      break;
    }
    case 'candle': {
      const on = lightMult({on:'night'},lit) > .05 || L.kind === 'dungeon';
      const wax=mixc(pal.vellum,lit.darkTint,lit.dark*.6);
      const metal=mixc(pal.gold,lit.darkTint,lit.dark*.4);
      c.save();c.translate(a.x,a.wy);c.scale(a.sc,a.sc);
      ell(c,0,.4,7.3,2.5);c.fillStyle='#160e1485';c.fill();
      ell(c,0,0,6.7,1.9);c.fillStyle=cylinderGrad(c,-7,7,metal,.4);c.fill();
      ell(c,0,-.7,4.9,1.2);c.fillStyle=css(mulc(metal,.42));c.fill();
      fillR(c,-2.2,-14,4.4,12,cylinderGrad(c,-2.2,2.2,wax,.35,.68));
      line(c,-1.4,-13,-1.4,-8,css(mixc(wax,'#fff5d1',.46)),.92);
      ell(c,0,-14,2.2,.71);c.fillStyle=css(mulc(wax,.8));c.fill();
      line(c,0,-14,.34,-16,'#44251c',.76);
      fillR(c,-3,-3.6,6,3,cylinderGrad(c,-3,3,metal,.57));
      if(on){
        const bend=nz(tt*4,a.seed*.01);
        c.translate(.3,-15);c.rotate(.15*bend);
        c.fillStyle=rg(c,0,-3,0,12,[[0,'#ffce59a0'],[1,'#ff782100']]);
        c.fillRect(-12,-15,24,24);
        c.beginPath();c.moveTo(0,0);c.bezierCurveTo(-4,-1,-1,-6,.35,-9+bend);
        c.bezierCurveTo(.4,-6,4,-2,0,0);c.fillStyle='#ffc55c';c.fill();
        ell(c,0,-2.2,1.35,2.7);c.fillStyle='#fff4bf';c.fill();
      }
      c.restore();
      break;
    }
    case 'lantern': {
      const s = a.small ? a.sc * 0.8 : a.sc, sw = Math.sin(tt * 0.6 + a.seed % 7) * 0.05 * (R.reduced ? 0.3 : 1);
      const len = (a.len || 120) * (a.small ? 1 : s / 0.66) * 0.66;
      c.save(); c.translate(a.x, a.wy); c.rotate(sw);
      line(c, 0, 0, 0, len, '#2a2a2c', 1.6 * s);
      c.translate(0, len);
      const on = lit.lampsOn || L.kind === 'dungeon' || !L.outdoor;
      const glow = on ? (0.75 + 0.25 * nz(tt * 4, a.seed * 0.01)) * (L.outdoor ? 1 - lit.day : lerp(0.45, 1, 1 - lit.day)) : 0;
      c.scale(s,s);
      const brass=ramp(c,-10,0,10,0,'#26191d','#955b30','#dba65a','#60391f','#1d1920');
      ell(c,0,-3,2.7,3.6);c.strokeStyle='#402725';c.lineWidth=1.35;c.stroke();
      poly(c,[-11,5,-3,-3,3,-3,11,5,8,24,4,29,-4,29,-8,24]);
      c.fillStyle=brass;c.fill();c.strokeStyle='#231821';c.lineWidth=1;c.stroke();
      poly(c,[-8,6,8,6,6,23,-6,23]);
      c.fillStyle=glow>0?ramp(c,0,6,0,23,'#713820','#ffc965','#ae5821'):'#625037';c.fill();
      if(glow>0){
        c.fillStyle=rg(c,0,15,0,9,[[0,'#fff59c'],[1,'#ff922300']]);
        c.fillRect(-8,6,16,18);
      }
      for(const side of [-1,1]){
        line(c,side*4.5,6,side*3,23,'#572c1b',1.4);
        line(c,side*4,7,side*7,15,'#472616',.68);
        line(c,side*7,15,side*3,22,'#472616',.68);
        ell(c,side*3,2,1,1.3);c.fillStyle='#38251e';c.fill();
      }
      for(const dy of [4,23]){
        fillR(c,-10,dy,20,2.6,'#40241a');
        fillR(c,-10,dy,20,1,brass);
      }
      ell(c,0,29,1.9,2.6);c.fillStyle='#9b6636';c.fill();
      c.restore();
      const centre = len+14*s;
      a._glow = glow; a._gx = a.x - Math.sin(sw)*centre; a._gy = a.wy + Math.cos(sw)*centre;
      break;
    }
    case 'torch': case 'torchPost': {
      const s = a.wall ? 1 : a.sc;
      if (a.type === 'torchPost') { fillR(c, a.x - 4 * s, a.wy, 8 * s, a.y - a.wy, css(mixc(pal.woodD, lit.darkTint, lit.dark * 0.7))); }
      else { fillR(c, a.x - 10, a.wy + 26, 20, 6, '#26262a'); line(c, a.x, a.wy + 30, a.x + 4, a.wy - 2, '#3a2a1a', 6); }
      const lit2 = a.type === 'torch' || lit.lampsOn;
      if (lit2) drawFlame(c, a.x + (a.type === 'torch' ? 3 : 0), a.wy - 2 * s, 26 * s, 44 * s, tt, a.seed % 991, 1);
      break;
    }
    case 'coals': {
      const pul = 0.75 + 0.25 * Math.sin(tt * 1.3) + 0.1 * nz(tt * 2, 3);
      c.save(); c.globalCompositeOperation = 'lighter';
      ell(c, a.x, a.wy, a.w * 0.36, 16); c.fillStyle = rg(c, a.x, a.wy, 0, a.w * 0.36, [[0, `rgba(255,170,60,${(0.85 * pul).toFixed(3)})`], [0.6, `rgba(220,70,20,${(0.6 * pul).toFixed(3)})`], [1, 'rgba(120,20,5,0)']]); c.fill();
      c.restore();
      drawFlame(c, a.x, a.wy + 4, a.w * 0.6, 46, tt, a.seed % 977, 0.7);
      break;
    }
    case 'chicken': {
      const s = a.sc, ph = a.ph, cyc = frac(tt * 0.05 + ph / TAU);
      const x = a.x + Math.sin(cyc * TAU) * 60, y = a.y;
      const dir = Math.cos(cyc * TAU) >= 0 ? 1 : -1;
      const peck = Math.max(0, Math.sin(tt * 2.2 + ph * 3)) ** 8;
      c.save(); c.translate(x,y); c.scale(s*dir,s);
      shadow(c,0,0,18,3,.47);
      const body=mixc(['#e1d5b9','#98532e','#49342a'][a.seed%3],lit.darkTint,lit.dark*.8);
      const hi=css(mixc(body,'#ffdfa9',.3-lit.dark*.23)), lo=css(mulc(body,.48));
      const claw=css(mixc('#bd7931',lit.darkTint,lit.dark*.76));
      const stride=(x-a.x)*Math.PI/6;
      for(const d of [-1,1]) {
        const dx=d*3+d*Math.sin(stride)*2.3, dy=-Math.max(0,d*Math.cos(stride))*2;
        line(c,d*3,-9,dx,dy,claw,1.45);
        line(c,dx-1,dy,dx+3.5,dy,claw,1.2);
      }
      for(let i=0;i<3;i++) {
        ell(c,-14,-17-i*2,8,2.7,.29+i*.24); c.fillStyle=i===1?css(body):lo; c.fill();
      }
      const nx=10+peck*4, ny=-24+peck*17;
      c.beginPath(); c.moveTo(-14,-17); c.quadraticCurveTo(-12,-23,1,-20);
      c.quadraticCurveTo(5,-19,nx-4,ny-2); c.lineTo(nx+3,ny+1);
      c.quadraticCurveTo(11,-3,-2,-5); c.quadraticCurveTo(-14,-7,-14,-17);
      c.fillStyle=ramp(c,0,-21,0,-5,hi,css(body),lo); c.fill();
      for(let j=0;j<4;j++) {
        ell(c,-6+j,-17+j*1.8,7-j*.52,2.5,-.26);
        c.fillStyle=ramp(c,0,-20+j*2,0,-14+j*2,hi,css(body),lo); c.fill();
      }
      c.translate(nx,ny); c.rotate(peck*.86);
      ell(c,0,0,5,5); c.fillStyle=ramp(c,0,-5,0,6,hi,css(body),lo); c.fill();
      for(let j=-1;j<=1;j++) {
        ell(c,j*2,-4.8,1.6,j===0?2.8:2); c.fillStyle='#9c241a'; c.fill();
      }
      ell(c,3,3,1.5,2); c.fill();
      poly(c,[4,-1,9,1,4,2]); c.fillStyle=claw; c.fill();
      ell(c,2,-1.2,1,1); c.fillStyle='#20171a'; c.fill();
      c.restore();
      break;
    }
    case 'bunting': {
      const cols = a.c.map(q => css(mixc(q, lit.darkTint, lit.dark * 0.85)));
      const n = 28, x0 = a.x0, x1 = a.x1;
      c.strokeStyle = 'rgba(40,32,24,0.8)'; c.lineWidth = 1.4; c.beginPath();
      const py = i => a.wy + Math.sin(i / n * Math.PI) * a.sag;
      for (let i = 0; i <= n; i++) c.lineTo(lerp(x0, x1, i / n), py(i));
      c.stroke();
      for (let i = 0; i < n; i++) {
        const x = lerp(x0, x1, (i + 0.5) / n), y = (py(i) + py(i + 1)) / 2, sw = Math.sin(tt * 2 + i * 0.7) * 4 * (R.reduced ? 0.3 : 1);
        // The two top corners sit on the sloping cord. Only the loose end sways.
        const slope = (py(i+1)-py(i))*n/(x1-x0);
        const a0=y-15*slope, a1=y+15*slope, tip=x+sw;
        c.beginPath(); c.moveTo(x-15,a0);c.quadraticCurveTo(x,y+4,x+15,a1);
        c.quadraticCurveTo(x+11+sw,y+13,tip,y+32);
        c.quadraticCurveTo(x-10+sw,y+16,x-15,a0);
        c.fillStyle=cols[i%cols.length];c.fill();
        c.strokeStyle='#1c111042';c.lineWidth=.8;c.stroke();
        poly(c,[x-15,a0,x-4,y+2,tip,y+32]);c.fillStyle='#2e142349';c.fill();
        line(c,x-12,a0+4,x+12,a1+4,'#f5c57fa6',1.6);
        line(c,x+10,a1+5,tip,y+28,'#f9cb754d',1);
        if(i%2===0)rosette(c,x+sw*.41,y+12,4.6,'#ffe6a099','#511d2366');
      }
      break;
    }
    case 'flag': {
      const s = a.wall ? 1 : a.sc, top = a.wy - (a.wall ? a.pole : 0), base = a.wall ? a.y : a.y;
      fillR(c, a.x - 3 * s, top, 6 * s, base - top, css(mixc(pal.woodD, lit.darkTint, lit.dark * 0.7)));
      const fw = 90 * s, fh = 54 * s, c1 = css(mixc(a.c1, lit.darkTint, lit.dark * 0.8)), c2 = css(mixc(a.c2, lit.darkTint, lit.dark * 0.8));
      pennant(c, a.x, top + 4 * s, fw, fh, R.reduced ? a.seed : tt * 3 + a.seed, c1, c2);
      break;
    }
    default: break;
  }
}

const MAX_PARTS = 700;
function spawn(R, e, rnd) {
  const p = { t: e.type, x: e.x + (rnd() - 0.5) * (e.w || 0), y: e.y, vx: 0, vy: 0, life: 0, max: 1, s: 1, f: e.f, a: 1 };
  switch (e.type) {
    case 'ember': p.vx = (rnd() - 0.5) * 16; p.vy = -(40 + rnd() * 80); p.max = 1.1 + rnd() * 1.8; p.s = 1.2 + rnd() * 1.6; p.top = (e.top < 0 ? e.top : e.y - (e.top || 120)) - rnd() * 60; break;
    case 'smoke': p.vx = 5 + rnd() * 8; p.vy = -(12 + rnd() * 14); p.max = 5 + rnd() * 4; p.s = e.big ? 16 : e.small ? 5 : 11; p.a = e.big ? 0.2 : 0.13; break;
    case 'drip': p.x = e.x; p.vy = 0; p.max = 3; p.floor = e.floor; p.s = 1.4; break;
    case 'steam': p.vx = (rnd() - 0.5) * 10; p.vy = -(6 + rnd() * 10); p.max = 6 + rnd() * 4; p.s = e.big ? 26 : 14; p.a = e.big ? 0.15 : 0.12; break;
    default: break;
  }
  R.parts.push(p);
}

function updateParticles(R, dt) {
  const L = R.L, rnd = R.rnd, mul = R.reduced ? 0.3 : 1;
  if (R.parts.length < MAX_PARTS) for (const e of L.emitters) {
    e.acc += e.rate * dt * mul;
    while (e.acc >= 1) { e.acc -= 1; if (R.parts.length < MAX_PARTS) spawn(R, e, rnd); }
  }
  // pipe puffs
  for (const P of L.people) if (P.pipe && rnd() < dt * 0.35 * mul) {
    const {hx,hy,nod} = figurePose(P,R.t,R.reduced);
    const sx = P.x + P.facing * (hx+26.5*Math.cos(nod)-7*Math.sin(nod)) * P.sc;
    const sy = P.y - P.lift + (hy+26.5*Math.sin(nod)+7*Math.cos(nod)) * P.sc;
    R.parts.push({ t: 'smoke', x: sx, y: sy, vx: 4 + rnd() * 4, vy: -(8 + rnd() * 6), life: 0, max: 3 + rnd() * 2, s: 3 * P.sc, a: 0.16, f: P.f });
  }
  // dust motes in light shafts
  if (!L.outdoor && R.lit.shaft > 0.05 && R.shafts && R.shafts.length && R.parts.length < MAX_PARTS && rnd() < dt * 9 * mul) {
    const sh = R.shafts[Math.floor(rnd() * R.shafts.length)], u = rnd(), v = rnd();
    const xa = lerp(sh[0], sh[6], u), xb = lerp(sh[2], sh[4], u), y = lerp(sh[1], sh[5], u);
    R.parts.push({ t: 'mote', x: lerp(xa, xb, v), y, vx: (rnd() - 0.5) * 6, vy: (rnd() - 0.5) * 4, life: 0, max: 6 + rnd() * 5, s: 0.8 + rnd() * 1.1, f: L.wallF * 1.1, a: 1, ph: rnd() * TAU });
  }
  const out = [];
  for (const p of R.parts) {
    p.life += dt;
    if (p.life >= p.max) continue;
    if (p.t === 'ember') { p.vx += (rnd() - 0.5) * 60 * dt; p.vy *= (1 - 0.3 * dt); if (p.y < p.top) continue; }
    else if (p.t === 'spark') { p.vy += 620 * dt; if (p.y > p.ground) { if (rnd() < 0.5) continue; p.vy *= -0.3; p.vx *= 0.5; p.y = p.ground; } }
    else if (p.t === 'smoke' || p.t === 'steam') { p.vx += (rnd() - 0.45) * 4 * dt; }
    else if (p.t === 'drip') { p.vy += 900 * dt; if (p.y >= p.floor) { out.push({ t: 'ripple', x: p.x, y: p.floor, life: 0, max: 0.9, s: 1, f: depthFactor(L, p.floor), vx: 0, vy: 0 }); continue; } }
    p.x += p.vx * dt; p.y += p.vy * dt;
    out.push(p);
  }
  R.parts = out;
}

function drawParticles(R, ctx, setT) {
  let curF = -1;
  for (const p of R.parts) {
    if (p.f !== curF) { setT(p.f); curF = p.f; }
    const u = p.life / p.max;
    if (p.t === 'ember' || p.t === 'spark') {
      ctx.globalCompositeOperation = 'lighter';
      const a = (1 - u) * (p.t === 'spark' ? 1 : 0.9);
      ctx.fillStyle = p.t === 'spark' ? `rgba(255,${200 - u * 80 | 0},${120 - u * 100 | 0},${a.toFixed(3)})` : `rgba(255,${150 - u * 90 | 0},40,${a.toFixed(3)})`;
      if (p.t === 'spark') { ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = p.s; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.02, p.y - p.vy * 0.02); ctx.stroke(); }
      else ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
      ctx.globalCompositeOperation = 'source-over';
    } else if (p.t === 'smoke') {
      const r = p.s * (1 + u * 2.6), a = p.a * Math.sin(Math.PI * Math.min(1, u * 1.4 + 0.05)) * (1 - u);
      ctx.globalAlpha = Math.max(0, a); ctx.drawImage(R.smokeSprite, p.x - r, p.y - r, r * 2, r * 2); ctx.globalAlpha = 1;
    } else if (p.t === 'steam') {
      const r = p.s * (1 + u * 2.2), a = p.a * Math.sin(Math.PI * Math.min(1, u * 1.2 + 0.05)) * (1 - u * 0.8);
      ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = Math.max(0, a * 1.6); ctx.drawImage(R.smokeSprite, p.x - r, p.y - r, r * 2, r * 2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    } else if (p.t === 'mote') {
      const a = Math.sin(Math.PI * u) * (0.5 + 0.5 * Math.sin(R.t * 2 + p.ph)) * R.lit.shaft;
      ctx.fillStyle = `rgba(255,244,214,${(a * 0.8).toFixed(3)})`; ctx.fillRect(p.x, p.y, p.s, p.s);
    } else if (p.t === 'drip') { ctx.fillStyle = 'rgba(170,190,200,0.7)'; ctx.fillRect(p.x - 0.8, p.y - 4, 1.6, 5); }
    else if (p.t === 'ripple') { const r = 4 + u * 26; ell(ctx, p.x, p.y, r, r * 0.25); ctx.strokeStyle = `rgba(170,190,200,${(0.45 * (1 - u)).toFixed(3)})`; ctx.lineWidth = 1; ctx.stroke(); }
  }
}

function spawnSparks(R, x, y, f, ground) {
  const n = R.reduced ? 5 : 16;
  for (let i = 0; i < n; i++) R.parts.push({ t: 'spark', x, y, vx: (R.rnd() - 0.3) * 260, vy: -(80 + R.rnd() * 240), life: 0, max: 0.35 + R.rnd() * 0.45, s: 1.4 + R.rnd(), f, ground });
}

// weather particles (separate pool)
function updateWeather(R, dt) {
  const L = R.L, w = L.weather, rnd = R.rnd, mul = R.reduced ? 0.35 : 1;
  const out = [];
  let rate = 0, type = null;
  if (w === 'rain') { rate = 90; type = 'rain'; } else if (w === 'storm') { rate = 160; type = 'rain'; }
  else if (w === 'snow') { rate = 45; type = 'snow'; }
  else if (L.outdoor && L.season === 'autumn' && w !== 'fog') { rate = 1.6; type = 'leaf'; }
  if (!L.outdoor) { if (!L.windows.length) rate = 0; else rate *= 0.35; }
  R.wAcc = (R.wAcc || 0) + rate * dt * mul;
  while (R.wAcc >= 1 && R.wx.length < 520) {
    R.wAcc -= 1;
    let x, y, f, s, gy;
    if (L.outdoor) { gy = L.floorY + rnd() * (H - L.floorY + 40); f = depthFactor(L, gy); s = depthScale(L, gy); x = X0 + rnd() * (X1 - X0); y = -PAD_Y - rnd() * 40; }
    else { const win = L.windows[Math.floor(rnd() * L.windows.length)]; f = L.wallF * 0.86; s = 0.7; x = win.x + (rnd() - 0.5) * (win.w + 120); y = win.y - 30; gy = win.y + win.h + 20; }
    const p = { t: type, x, y, gy, f, s, life: 0 };
    if (type === 'rain') { p.vx = -60 - (w === 'storm' ? 80 : 0); p.vy = 700 + rnd() * 200; }
    else if (type === 'snow') { p.vx = (rnd() - 0.5) * 20; p.vy = 40 + rnd() * 30; p.ph = rnd() * TAU; }
    else { p.vx = 20 + rnd() * 30; p.vy = 30 + rnd() * 20; p.ph = rnd() * TAU; p.c = rnd() < 0.5 ? '168,100,42' : '140,58,26'; }
    R.wx.push(p);
  }
  for (const p of R.wx) {
    p.life += dt;
    if (p.t === 'snow' || p.t === 'leaf') p.x += Math.sin(R.t * 1.3 + p.ph) * 18 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.y < p.gy) out.push(p);
  }
  R.wx = out;
  if (w === 'storm' && !R.reduced) { R.nextBolt -= dt; if (R.nextBolt <= 0) { R.lightning = 1; R.nextBolt = 5 + rnd() * 9; } }
  R.lightning = Math.max(0, R.lightning - dt * 3.2);
}
function drawWeather(R, ctx, setT) {
  let curF = -1;
  for (const p of R.wx) {
    if (p.f !== curF) { setT(p.f); curF = p.f; }
    if (p.t === 'rain') { ctx.strokeStyle = 'rgba(190,200,210,0.35)'; ctx.lineWidth = 1.1 * p.s; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + p.vx * 0.022 * p.s, p.y + 18 * p.s); ctx.stroke(); }
    else if (p.t === 'snow') { ctx.fillStyle = 'rgba(240,244,248,0.85)'; ell(ctx, p.x, p.y, 1.8 * p.s + 0.6, 1.8 * p.s + 0.6); ctx.fill(); }
    else { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(R.t * 2 + p.ph); ctx.fillStyle = `rgba(${p.c},0.85)`; ell(ctx, 0, 0, 5 * p.s, 2.5 * p.s); ctx.fill(); ctx.restore(); }
  }
}

// =============================================================================================
// seal, rings, crowd
// =============================================================================================
function drawSeal(c, x, y, r, t) {
  c.save(); c.translate(x, y);
  // ribbon tails
  c.fillStyle = '#4e1414';
  poly(c, [-r * 0.45, r * 0.3, -r * 0.8, r * 1.55, -r * 0.5, r * 1.3, -r * 0.25, r * 1.6, -r * 0.05, r * 0.4]); c.fill();
  poly(c, [r * 0.1, r * 0.4, r * 0.35, r * 1.6, r * 0.55, r * 1.3, r * 0.85, r * 1.55, r * 0.5, r * 0.3]); c.fill();
  // wavy wax disc
  c.beginPath();
  for (let i = 0; i <= 28; i++) { const a = i / 28 * TAU, rr = r * (1 + 0.08 * Math.sin(i * 2.7) + 0.05 * Math.sin(i * 5.3)); c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  c.closePath();
  c.fillStyle = rg(c, -r * 0.3, -r * 0.35, r * 0.1, r * 1.2, [[0, '#b8402e'], [0.55, '#7a1f1f'], [1, '#4a1010']]); c.fill();
  c.strokeStyle = 'rgba(30,6,6,0.6)'; c.lineWidth = Math.max(1, r * 0.07); c.stroke();
  ell(c, 0, 0, r * 0.66, r * 0.66); c.strokeStyle = 'rgba(40,8,8,0.55)'; c.lineWidth = Math.max(1, r * 0.08); c.stroke();
  ell(c, 0, 0, r * 0.66, r * 0.66, 0); c.strokeStyle = 'rgba(230,140,110,0.25)'; c.lineWidth = Math.max(0.6, r * 0.03); c.stroke();
  // embossed gold exclamation mark for instant readability
  c.fillStyle = '#f2d488';
  c.fillRect(-r * 0.1, -r * 0.44, r * 0.2, r * 0.52);
  ell(c, 0, r * 0.28, r * 0.12, r * 0.12); c.fill();
  // gold rim & specular glint
  ell(c, 0, 0, r * 0.94, r * 0.94); c.strokeStyle = 'rgba(224,189,106,0.55)'; c.lineWidth = Math.max(1, r * 0.06); c.stroke();
  const g = 0.35 + 0.25 * Math.sin(t * 2.1);
  ell(c, -r * 0.42, -r * 0.48, r * 0.22, r * 0.11, -0.6); c.fillStyle = `rgba(255,210,180,${g.toFixed(3)})`; c.fill();
  // small parchment ribbon label above the seal
  const lbl = tx('Vazife');
  c.font = `600 ${Math.max(10, Math.round(r * 0.68))}px "EB Garamond", Georgia, serif`;
  const tw = c.measureText(lbl).width;
  const pw = tw + r * 0.7, ph = r * 0.95, py = -r * 1.95;
  c.fillStyle = 'rgba(21,19,15,0.88)';
  c.fillRect(-pw / 2, py, pw, ph);
  c.strokeStyle = 'rgba(224,189,106,0.75)';
  c.lineWidth = Math.max(0.8, r * 0.06);
  c.strokeRect(-pw / 2, py, pw, ph);
  c.fillStyle = '#f0deb0';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(lbl, 0, py + ph * 0.54);
  c.restore();
}

function drawRing(c, x, y, rx, t, strong) {
  const ry = rx * 0.26, a = strong ? 0.95 : 0.55;
  c.save();
  c.globalCompositeOperation = 'lighter';
  ell(c, x, y, rx * 1.05, ry * 1.2); c.fillStyle = rg(c, x, y, 0, rx * 1.05, [[0, 'rgba(224,189,106,0)'], [0.75, `rgba(224,189,106,${(0.10 * a).toFixed(3)})`], [1, 'rgba(224,189,106,0)']]); c.fill();
  c.restore();
  ell(c, x, y, rx, ry); c.strokeStyle = `rgba(224,189,106,${a.toFixed(3)})`; c.lineWidth = Math.max(1.2, rx * 0.04); c.stroke();
  ell(c, x, y, rx * 0.84, ry * 0.8); c.strokeStyle = `rgba(184,144,62,${(a * 0.6).toFixed(3)})`; c.lineWidth = Math.max(0.8, rx * 0.018); c.stroke();
  // four engraved ticks rotating slowly
  for (let i = 0; i < 4; i++) {
    const an = t * 0.4 + i * Math.PI / 2, cx = x + Math.cos(an) * rx * 0.92, cy = y + Math.sin(an) * ry * 0.9;
    poly(c, [cx - rx * 0.05, cy, cx, cy - ry * 0.28, cx + rx * 0.05, cy, cx, cy + ry * 0.28]); c.fillStyle = `rgba(224,189,106,${a.toFixed(3)})`; c.fill();
  }
}

// Eight onlookers per dye. Bake the head, shoulders and sleeves together
// so even a full stand takes one blit per person, no paths per frame.
function crowdAtlas(mk,L,lit) {
  const atlas=mk(8*80,4*120), c=atlas.cx;
  if(!c) return null;
  const tint = col=>css(mixc(col,lit.darkTint,lit.dark*.84));
  const desert=L.culture==='desert';
  for(let row=0;row<4;row++) for(let i=0;i<8;i++) {
    c.save(); c.translate(i*80+40,row*120+116); c.scale((i+row)%2?-2:2,2);
    const fabric=mixc(L.pal.cloth[row],'#45322c',.32), dark=tint(mulc(fabric,.57));
    const skin=mixc(desert?'#b47950':'#daab81','#805238',i*.06);
    const hair=tint(L.pal.hair[i%L.pal.hair.length]);
    const trim=tint(i%3?L.pal.woodL:'#decaa6');
    c.lineJoin='round'; c.lineCap='round';
    c.beginPath(); c.moveTo(-15,0); c.quadraticCurveTo(-17,-25,-11,-27);
    c.quadraticCurveTo(0,-33,12,-27); c.quadraticCurveTo(17,-24,15,0); c.closePath();
    c.fillStyle=ramp(c,-15,-14,14,-8,dark,tint(fabric),dark); c.fill();
    line(c,-7,-27,3,-16,trim,2); line(c,8,-28,0,-11,dark,3);
    line(c,0,-31,0,-26,tint(mulc(skin,.75)),8);
    const hood=i===2 || (i===5 && row%2);
    const lightSkin=tint(mixc(skin,'#fff2b9',.32)), blush=tint(mulc(skin,.71));
    for(let j=0;j<3;j++) {
      line(c,1,-14+j*4,4,-15+j*4,trim,.81);
      ell(c,4,-15+j*4,.85,.85);c.fillStyle=trim;c.fill();
    }
    if(hood){
      c.beginPath();c.moveTo(-12,-22);c.bezierCurveTo(-9,-28,-15,-51,0,-51);
      c.bezierCurveTo(12,-51,8,-34,12,-25);c.lineTo(7,-21);c.lineTo(0,-26);c.closePath();
      c.fillStyle=ramp(c,-12,0,12,0,dark,trim,tint(fabric),dark);c.fill();
    }
    ell(c,0,-37,8.3,11.5); c.fillStyle=hair; c.fill();
    c.beginPath(); c.moveTo(-6,-38);
    c.bezierCurveTo(-6,-47,7,-48,8,-38);
    c.quadraticCurveTo(8,-32,5,-29); c.quadraticCurveTo(2,-26,-2,-30);
    c.quadraticCurveTo(-5,-32,-6,-38);
    c.fillStyle=ramp(c,-6,-37,8,-37,blush,tint(skin),lightSkin,tint(skin)); c.fill();
    ell(c,-5.7,-35,1.9,2.6);c.fillStyle=blush;c.fill();
    if(hood) stud(c,-6,-31,1.1);
    for(const x of [-2.4,4.4]){
      line(c,x-1,-38.5,x+1.3,-38.8,hair,.85);
      line(c,x-.4,-36.9,x+1.5,-36.95,'#281e1d',1.15);
      line(c,x,-36.15,x+1,-36.15,lightSkin,.65);
    }
    line(c,2,-36,1,-33,blush,.9);line(c,1,-33,3,-33,blush,.85);
    if(!hood && i%3!==2) {
      c.beginPath(); c.moveTo(-6,-36); c.quadraticCurveTo(-1,-31,1,-33); c.quadraticCurveTo(6,-34,8,-35);
      c.quadraticCurveTo(7,-23,1,-24-i*.4); c.quadraticCurveTo(-6,-26,-6,-36); c.fillStyle=hair; c.fill();
    }
    line(c,0,-31,3,-31,tint(hood?'#814233':'#b9815b'),1);
    if(!hood) {
      const cap=desert||i%2===0?trim:tint(fabric);
      c.beginPath(); c.moveTo(-9,-39); c.quadraticCurveTo(-9,-51-i,0,-49-i*.4);
      c.quadraticCurveTo(10,-49,9,-40); c.closePath();
      c.fillStyle=ramp(c,-8,-45,8,-44,dark,cap,cap); c.fill();
      line(c,-8,-40,8,-42,cap,3.5); line(c,-8,-39,8,-41,'#3921138c',1.2);
      if(desert) line(c,-7,-44,8,-41,'#f9d89a81',1.3);
      else line(c,-5,-46,-2,-49,trim,1.15);
      stud(c,4,-42,1.4);
    }else {
      c.beginPath();c.moveTo(-8,-34);c.quadraticCurveTo(-8,-47,0,-46);
      c.quadraticCurveTo(7,-47,8,-39);c.quadraticCurveTo(2,-43,-3,-40);c.closePath();
      c.fillStyle=hair;c.fill();
      line(c,-8,-33,-11,-24,trim,1.1);
      line(c,8,-31,9,-26,trim,.8);
      rosette(c,0,-24,2.3,trim,dark);
    }
    for(const d of [-1,1]) {
      const cheer=i===1 && d===1, wrist=cheer?16:d*(i===4?2:5);
      line(c,d*12,-22,d*14,cheer?-14:-7,dark,6);
      line(c,d*14,cheer?-14:-7,wrist,cheer?-32:i===4?-15:-4,tint(fabric),5.7);
      const elbow=cheer?-14:-7, vy=cheer?-36:i===4?-17:-4;
      c.save(); c.translate(wrist,vy); c.rotate(Math.atan2(vy-elbow,wrist-d*14));
      line(c,-6,0,-4,0,trim,5.2);
      c.beginPath();c.moveTo(-4,-1.9);c.lineTo(-1,-2.3);c.quadraticCurveTo(2,-3.3,3,-.4);
      c.quadraticCurveTo(4,2,0,2.4);c.lineTo(-4,1.8);c.closePath();
      c.fillStyle=ramp(c,-1,-2,0,2,lightSkin,tint(skin),blush);c.fill();
      line(c,-1,-2,1,-.4,blush,.72);line(c,.3,.5,2,.6,blush,.53);
      c.restore();
    }
    c.restore();
  }
  return atlas.cv;
}

function drawCrowd(R,c,t) {
  if(!R.spectators) return;
  for(const h of R.L.crowd) {
    const cheer=Math.max(0,Math.sin(t*.9-h.x*.004))**6;
    const bob=R.reduced?0:Math.sin(t*1.7+h.ph)*1.3+cheer*5;
    // Reveal a little more of the coat over the rail. A fixed source to
    // destination ratio keeps heads from stretching when the crowd rises.
    const s=h.s, height=54*s+bob*.76;
    c.drawImage(R.spectators,Math.floor(h.ph*8/TAU)*80,h.dye*120,80,2*height/s,
      h.x-20*s,h.y+9-height,40*s,height);
  }
}

// =============================================================================================
// renderer (DOM-free: give it a canvas factory; it draws into any 2D context)
// =============================================================================================
const TOD_LABELS = [[5, 'Gece'], [7, 'Şafak'], [11, 'Sabah'], [14, 'Öğle'], [17, 'İkindi'], [20, 'Akşam'], [24, 'Gece']];
export function timeLabel(h, light) {
  h = localHour(h);
  const name = !light ? TOD_LABELS.find(e => h < e[0])[1]
    : h < light.rise || h >= light.set ? 'Gece'
    : h < light.rise + 1 ? 'Şafak' : h < 11 ? 'Sabah' : h < 14 ? 'Öğle'
    : h < Math.min(17, light.set - 1.5) ? 'İkindi' : 'Akşam';
  const minutes = Math.floor(h * 60 + 1e-7);
  const hh = Math.floor(minutes / 60) % 24, mm = minutes % 60;
  return `${tx(name)} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
export const WEATHER_LABELS = { clear: 'Hava açık', cloudy: 'Bulutlu', rain: 'Yağmurlu', storm: 'Fırtınalı', snow: 'Karlı', fog: 'Sisli' };
export const SEASON_LABELS = { spring: 'İlkbahar', summer: 'Yaz', autumn: 'Sonbahar', winter: 'Kış' };

function propBounds(p) {
  const hx = p.w * 0.78 + 50, top = p.type === 'firepit' ? p.h * 3.2 + 12 : p.h * 1.5 + 80, bot = Math.max(34, p.h * 0.28 + 24);
  const by = p.y - (p.lift || 0);
  return { x0: p.x - hx, y0: by - top, w: hx * 2, h: top + bot };
}

export function createRenderer(L, env = {}) {
  const makeCanvas = env.makeCanvas;
  if (typeof makeCanvas !== 'function') throw new Error('createRenderer: makeCanvas gerekli');
  const R = {
    L, reduced: !!env.reducedMotion, t: 0, dpr: 1, cw: 0, ch: 0, v: null, k: 1,
    lit: lightingAt(L.timeOfDay, L.weather, L.outdoor, L.daylight), dirty: true, peopleDirty: true,
    spr: {}, parts: [], wx: [], wAcc: 0, nextBolt: 4, lightning: 0, shafts: [],
    hover: null, select: null, pointer: { x: 0, y: 0, active: false },
    rnd: null, E: null, layers: null, spectators: null, strikes: 0,
  };
  let rr = new RNG(hash(L.seed, 4242));
  R.rnd = () => rr.next();
  R.E = { pal: L.pal, st: L.style, L, rich: L.rich };

  const mk = (w, h) => {
    const cv = makeCanvas(Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h)));
    const cx = cv && cv.getContext ? cv.getContext('2d') : null;
    return { cv, cx };
  };

  // --- tint maps (darkness & firelight) ------------------------------------------------------
  function shade(target, wx0, wy0, ww, wh, step, depthY) {
    const { cv, cx } = target;
    if (!cx) return;
    const lit = R.lit;
    const gw = clamp(Math.ceil(ww / step), 2, 120), gh = clamp(Math.ceil(wh / step), 2, 80);
    const dm = mk(gw, gh), wm = mk(gw, gh);
    if (!dm.cx || !wm.cx) return;
    const dt = lit.darkTint;
    // Fold distance into the existing low-resolution shadow map. Props stay
    // at their footprint's depth. Only the floor recedes from row to row.
    const air = mixc(dt, L.outdoor ? '#948d7c' : '#604c41', .4+.6*lit.day);
    const veil = y => (.048 + .044*lit.day) * (1-smooth(L.floorY,H,y));
    const fixed = depthY == null ? null : veil(depthY);
    let idD = null, idW = null;
    try { idD = dm.cx.createImageData(gw, gh); idW = wm.cx.createImageData(gw, gh); } catch (e) { idD = idW = null; }
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const wx = wx0 + (i + 0.5) * ww / gw, wy = wy0 + (j + 0.5) * wh / gh;
      const lf = lightField(L, lit, wx, wy), q = (j * gw + i) * 4;
      const fog = fixed ?? veil(wy);
      const da = fog + (1-fog)*lf.d*.94, wa = clamp(lf.warm*.3,0,.4);
      const mix = da > 0 ? fog/da : 0;
      const red = lerp(dt[0],air[0],mix), green = lerp(dt[1],air[1],mix), blue = lerp(dt[2],air[2],mix);
      if (idD && idD.data) {
        idD.data[q] = red; idD.data[q + 1] = green; idD.data[q + 2] = blue; idD.data[q + 3] = da * 255;
        idW.data[q] = 255; idW.data[q + 1] = 146; idW.data[q + 2] = 64; idW.data[q + 3] = wa * 255;
      } else {
        dm.cx.fillStyle = css([red,green,blue],da); dm.cx.fillRect(i, j, 1, 1);
        wm.cx.fillStyle = `rgba(255,146,64,${wa.toFixed(3)})`; wm.cx.fillRect(i, j, 1, 1);
      }
    }
    if (idD && idD.data) { dm.cx.putImageData(idD, 0, 0); wm.cx.putImageData(idW, 0, 0); }
    cx.save(); cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalCompositeOperation = 'source-atop'; cx.imageSmoothingEnabled = true;
    cx.drawImage(dm.cv, 0, 0, cv.width, cv.height);
    cx.drawImage(wm.cv, 0, 0, cv.width, cv.height);
    cx.restore();
  }

  function layerScale(ww, wh, maxPx = 5e6) { return Math.max(0.15, Math.min(R.k, Math.sqrt(maxPx / (ww * wh)))); }

  function bakeWorld(ww, wh, wx0, wy0, k, fn) {
    const t = mk(ww * k, wh * k);
    if (!t.cx) return null;
    t.cx.setTransform(k, 0, 0, k, -wx0 * k, -wy0 * k);
    try { fn(t.cx); } catch (e) { if (env.onError) env.onError(e); }
    t.cx.setTransform(1, 0, 0, 1, 0, 0);
    return { ...t, x0: wx0, y0: wy0, w: ww, h: wh };
  }

  // painted bounds of a prop: probe at low resolution, then trim (keeps sprite memory small)
  function tightBounds(p, b, paint) {
    const kp = Math.min(0.25, 400 / Math.max(b.w, b.h));
    const pr = bakeWorld(b.w, b.h, b.x0, b.y0, kp, paint);
    if (!pr || typeof pr.cx.getImageData !== 'function') return b;
    let id = null;
    try { id = pr.cx.getImageData(0, 0, pr.cv.width, pr.cv.height); } catch (e) { return b; }
    if (!id || !id.data) return b;
    const w = pr.cv.width, h = pr.cv.height, d = id.data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 4) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return b;
    const m = 8 / kp > 30 ? 30 : 8;
    const nx0 = Math.max(b.x0, b.x0 + x0 / kp - m), ny0 = Math.max(b.y0, b.y0 + y0 / kp - m);
    const nx1 = Math.min(b.x0 + b.w, b.x0 + (x1 + 1) / kp + m), ny1 = Math.min(b.y0 + b.h, b.y0 + (y1 + 1) / kp + m);
    return { x0: nx0, y0: ny0, w: Math.max(4, nx1 - nx0), h: Math.max(4, ny1 - ny0) };
  }
  function bakeProp(p) {
    const paint = c => {
      c.translate(p.x, p.y - (p.lift || 0));
      const fn = DRAW[p.type];
      if (fn) fn(c, p, R.E);
    };
    const b = tightBounds(p, propBounds(p), paint);
    const k = Math.min(R.k, 2, 2400 / Math.max(b.w, b.h));
    const s = bakeWorld(b.w, b.h, b.x0, b.y0, k, paint);
    if (!s) return null;
    shade(s, b.x0, b.y0, b.w, b.h, 18, p.wall ? L.floorY : p.y);
    if (p.hs) {
      const o = mk(s.cv.width, s.cv.height);
      if (o.cx) {
        const d = Math.max(1.5, 2.2 * R.dpr);
        for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; o.cx.drawImage(s.cv, Math.cos(a) * d, Math.sin(a) * d); }
        o.cx.globalCompositeOperation = 'source-in'; o.cx.fillStyle = '#e0bd6a'; o.cx.fillRect(0, 0, o.cv.width, o.cv.height);
        o.cx.globalCompositeOperation = 'destination-out'; o.cx.drawImage(s.cv, 0, 0);
        o.cx.globalCompositeOperation = 'source-over';
        s.out = o.cv;
      }
    }
    return s;
  }

  function bake() {
    R.dirty = false;
    R.lit = lightingAt(L.timeOfDay, L.weather, L.outdoor, L.daylight);
    const lit = R.lit, E = R.E, fy = L.floorY;
    const seedR = tag => new RNG(hash(L.seed, hashStr(tag)));
    // sky
    const sw = X1 - X0, sh = fy + 10 - Y0;
    R.layers = {};
    R.layers.sky = bakeWorld(sw, sh, X0, Y0, layerScale(sw, sh, 2.5e6) * 0.6, c => drawSky(c, L, E, lit, seedR('sky')));
    // wall / backdrop
    R.layers.wall = bakeWorld(sw, sh, X0, Y0, layerScale(sw, sh), c => {
      if (!L.outdoor) {
        (WALLS[L.style.wall] || wallTimber)(c, L, E, seedR('wall'));
        c.save(); c.globalCompositeOperation = 'destination-out';
        for (const win of L.windows) { if (win.shape === 'doorway') { c.beginPath(); c.rect(win.x - win.w / 2, win.y, win.w, win.h); } else winPath(c, win); c.fillStyle = '#000'; c.fill(); }
        c.restore();
        // Cool falloff at the ceiling and warm pools around the hearth.
        c.save(); c.globalCompositeOperation = 'source-atop';
        c.fillStyle = ramp(c, 0, Y0, 0, fy, '#0a0713b8', '#21142c2c', '#38160f15', '#100a13ab');
        c.fillRect(X0, Y0, sw, sh);
        const age = seedR('age');
        for (let i = 0; i < 4700; i++) {
          c.fillStyle = i % 2 ? '#26121c24' : '#ffdda823';
          c.fillRect(age.float(X0,X1), age.float(Y0,fy), age.float(1,6), age.float(.5,2));
        }
        c.restore();
        const r = seedR('win');
        for (const win of L.windows) drawWindowFrame(c, L, E, win, r);
        const rd = seedR('decor');
        for (const d of L.wallDecor) drawWallDecor(c, L, E, d, rd);
      } else {
        if (L.stands) drawStands(c, L, E, lit, seedR('stands'));
        if (L.skyline) drawSkyline(c, L, E, lit, seedR('skyline'));
        const rd = seedR('decor');
        for (const d of L.wallDecor) drawWallDecor(c, L, E, d, rd);
      }
    });
    if (R.layers.wall) shade(R.layers.wall, X0, Y0, sw, sh, 16, fy);
    // floor
    const fx0 = X0 - 220, fw = X1 - X0 + 440, fy0 = fy - 2, fh = H + PAD_Y - fy0;
    R.layers.floor = bakeWorld(fw, fh, fx0, fy0, layerScale(fw, fh), c => drawFloor(c, L, E, lit, seedR('floor')));
    if (R.layers.floor) shade(R.layers.floor, fx0, fy0, fw, fh, 16);
    // props
    R.spr = {};
    for (const p of L.props) { const s = bakeProp(p); if (s) R.spr[p.id] = s; }
    // fore (screen space, oversized for parallax)
    const m = R.foreM = Math.round(Math.max(40, R.cw * 0.06));
    const fs = Math.min(R.dpr, 1.25); // soft shapes: no need for full retina resolution
    const fc = mk((R.cw + 2 * m) * fs, (R.ch + 2 * m) * fs);
    if (fc.cx) { fc.cx.setTransform(fs, 0, 0, fs, 0, 0); try { drawFore(fc.cx, L, E, lit, R.cw + 2 * m, R.ch + 2 * m, seedR('fore')); } catch (e) { if (env.onError) env.onError(e); } R.layers.fore = fc.cv; }
    // shafts
    R.shafts = [];
    if (!L.outdoor) for (const win of L.windows) {
      if (win.shape === 'doorway' && L.kind !== 'smithy') continue;
      const d = -lit.sunDir * 240;
      if (win.shape === 'crown') { R.shafts.push([win.x - win.w * 0.4, win.y + win.h * 0.5, win.x + win.w * 0.4, win.y + win.h * 0.5, win.x + d * 0.3 + win.w * 0.7, fy + 230, win.x + d * 0.3 - win.w * 0.7, fy + 230, win]); continue; }
      const yT = win.y + win.h * 0.12, yB = fy + 140 + win.h * 0.35;
      R.shafts.push([win.x - win.w / 2, yT, win.x + win.w / 2, yT, win.x + d + win.w * 0.66, yB, win.x + d - win.w * 0.66, yB, win]);
    }
    R.spectators = L.crowd ? crowdAtlas(mk,L,lit) : null;
    R.peopleDirty = true;
  }

  let drawProfile;
  function prepPeople() {
    drawProfile = profilePainter(makeCanvas, R.k);
    R.peopleDirty = false;
    for (const P of L.people.concat(L.extras)) {
      P.look = figureLook(P, L);
      const rl = P.person.role;
      const pipeChance = L.kind === 'camp' ? .3 : L.outdoor ? 0 : .45;
      P.pipe = ['commoner','notable','wanderer','gambler','merchant'].includes(rl) && P.pose === 'sit'
        && !['drink','play','dice'].includes(P.action) && hash01(hashStr(P.id),41) < pipeChance;
      figureColors(P, L, R.lit);
      P._hp = 0;
    }
  }

  R.resize = (cw, ch, dpr = 1) => {
    cw = Math.max(1, Math.round(cw)); ch = Math.max(1, Math.round(ch)); dpr = clamp(+dpr || 1, 1, 2.5);
    if (cw === R.cw && ch === R.ch && dpr === R.dpr && R.v) return;
    const old = R.v;
    R.cw = cw; R.ch = ch; R.dpr = dpr;
    R.v = makeView(cw, ch);
    if (old) { R.v.scroll = clamp(old.scroll, -R.v.maxScroll, R.v.maxScroll); R.v.scrollY = clamp(old.scrollY, -R.v.maxScrollY, R.v.maxScrollY); }
    else {
      // start framed on the most important thing when the screen is narrow
      const focus = L.people.find(p => p.person.highlight) || L.people[0];
      if (focus && R.v.maxScroll > 0) R.v.scroll = clamp(focus.x - W / 2, -R.v.maxScroll, R.v.maxScroll);
    }
    R.k = clamp(R.v.s0 * dpr * 1.02, 0.3, 2.6);
    R.dirty = true;
  };
  R.setTime = (hours, weather, daylight=L.daylight) => {
    L.daylight=daylight;
    const sky = WEATHERS[lowerTr(weather)] || L.weather;
    if (sky !== L.weather) {
      L.weather = sky; R.wx.length = 0; R.wAcc = 0; R.lightning = 0; R.nextBolt = 4;
    }
    L.timeOfDay = localHour(hours);
    R.dirty = true;
  };
  R.setPeople = (people, spirit) => { relayoutPeople(L, people, spirit); R.peopleDirty = true; R.hover = null; };
  R.setPointer = (nx, ny, active = true) => { R.pointer.x = clamp(nx, -1, 1); R.pointer.y = clamp(ny, -1, 1); R.pointer.active = active; };
  R.drag = (dx, dy) => { if (!R.v) return; R.v.scroll = clamp(R.v.scroll - dx / R.v.s, -R.v.maxScroll, R.v.maxScroll); R.v.scrollY = clamp(R.v.scrollY - dy / R.v.s, -R.v.maxScrollY, R.v.maxScrollY); };
  R.hit = (sx, sy) => (R.v ? hitTest(L, R.v, sx, sy) : null);
  R.anchor = (type, id) => {
    if (!R.v) return null;
    if (type === 'person') {
      const P = L.people.find(p => p.id === id);
      if (!P) return null;
      const top = toScreen(R.v, P.f, P.x, P.y - P.lift - (P.h + 26) * P.sc), foot = toScreen(R.v, P.f, P.x, P.y);
      return { x: top.x, y: top.y, bottom: foot.y };
    }
    const h = L.hotspots.find(q => q.id === id);
    if (!h) return null;
    const top = toScreen(R.v, h.f, h.cx, h.y0), bot = toScreen(R.v, h.f, h.cx, h.y1);
    return { x: top.x, y: top.y, bottom: bot.y };
  };
  // bring an off-screen target into view (keyboard focus on narrow screens)
  R.reveal = (type, id) => {
    const a = R.anchor(type, id);
    if (!a || !R.v || R.v.maxScroll <= 0) return;
    const m = R.cw * 0.18;
    if (a.x < m || a.x > R.cw - m) R.v._scrollTo = clamp(R.v.scroll + (a.x - R.cw / 2) / R.v.s, -R.v.maxScroll, R.v.maxScroll);
  };

  // sprites for particles and glows
  const smoke = mk(64, 64), glow = mk(128, 128), grain = mk(160, 160);
  if (smoke.cx) { smoke.cx.fillStyle = rg(smoke.cx, 32, 32, 0, 32, [[0, 'rgba(170,160,148,0.9)'], [0.5, 'rgba(150,140,130,0.45)'], [1, 'rgba(140,130,120,0)']]); smoke.cx.fillRect(0, 0, 64, 64); }
  if (glow.cx) { glow.cx.fillStyle = rg(glow.cx, 64, 64, 0, 64, [[0, 'rgba(255,190,110,1)'], [0.25, 'rgba(255,150,70,0.5)'], [0.6, 'rgba(220,100,40,0.14)'], [1, 'rgba(200,80,30,0)']]); glow.cx.fillRect(0, 0, 128, 128); }
  if (grain.cx) {
    const gr = new RNG(L.seed ^ 0x9e37);
    for (let i = 0; i < 2600; i++) { const v = gr.next() < 0.5 ? 0 : 255; grain.cx.fillStyle = `rgba(${v},${v},${v},${(0.05 + gr.next() * 0.1).toFixed(3)})`; grain.cx.fillRect(gr.int(0, 159), gr.int(0, 159), 1, 1); }
  }
  R.smokeSprite = smoke.cv;
  R.glowSprite = glow.cv;
  let grainPat = null;

  function updateCamera(dt) {
    const v = R.v, red = R.reduced;
    const tx = R.pointer.active ? R.pointer.x * v.maxPanX * (red ? 0.25 : 1) : 0;
    const ty = R.pointer.active ? R.pointer.y * v.maxPanY * (red ? 0.25 : 1) : 0;
    const q = 1 - Math.exp(-dt * (red ? 1.4 : 2.6));
    v.panX += (tx - v.panX) * q; v.panY += (ty - v.panY) * q;
    if (v._scrollTo != null) { v.scroll += (v._scrollTo - v.scroll) * (1 - Math.exp(-dt * 5)); if (Math.abs(v._scrollTo - v.scroll) < 0.5) v._scrollTo = null; }
    if (red) { v.bx = 0; v.s = v.s0; }
    else {
      v.bx = Math.sin(R.t * 0.21) * 5 + Math.sin(R.t * 0.077 + 1) * 3;
      v.s = v.s0 * (1 + 0.005 * Math.sin(R.t * 0.13));
    }
  }

  function drawLayer(ctx, layer, f) {
    if (!layer) return;
    const v = R.v, d = R.dpr;
    ctx.setTransform(d * v.s, 0, 0, d * v.s, d * viewOX(v, f), d * viewOY(v, f));
    ctx.drawImage(layer.cv, layer.x0, layer.y0, layer.w, layer.h);
  }
  function drawFloorLayer(ctx) {
    const lay = R.layers.floor;
    if (!lay) return;
    const v = R.v, d = R.dpr, s = v.s, fy = L.floorY;
    const al = 0.7 / (fy - L.vpY), be = -0.7 * L.vpY / (fy - L.vpY);
    const px = v.panX + v.bx, py = v.panY;
    const a = s, c = -px * s * al, e = v.cw / 2 - (W / 2 + (v.scroll || 0)) * s - px * s * be;
    const dd = s * (1 - py * al), f = v.ch / 2 - (H / 2 + (v.scrollY || 0)) * s - py * s * be;
    ctx.setTransform(d * a, 0, d * c, d * dd, d * e, d * f);
    ctx.drawImage(lay.cv, lay.x0, lay.y0, lay.w, lay.h);
  }

  function hammerStep(o, t, audible) {
    const ph = hammerPhase(o, R.reduced ? t * .3 : t);
    if (o._hp < IMPACT && ph >= IMPACT) {
      spawnSparks(R, o.strike.x, o.strike.y, o.f, o.y + 6);
      R.strikes++;
      if (audible) env.onStrike?.(o.id);
    }
    o._hp = ph;
  }

  // The drawing studio can scrub the first five seconds both ways. Advance
  // particles only, without painting hundreds of intermediate frames or playing audio.
  R.preview = (ctx, frame) => {
    if (!ctx || !R.v) return;
    if (R.dirty) bake();
    if (R.peopleDirty) prepPeople();
    rr = new RNG(hash(L.seed, 4242));
    R.t = R.wAcc = R.lightning = R.strikes = 0;
    R.parts.length = R.wx.length = 0;
    R.nextBolt = 4;
    for (const e of L.emitters) e.acc = 0;
    const smiths = L.drawList.filter(d => d.k === 'person' && d.o.action === 'hammer' && d.o.strike);
    for (const {o} of smiths) o._hp = hammerPhase(o, 0);
    const end = clamp(Math.floor(frame), 0, 300);
    for (let i = 1; i <= end; i++) {
      R.t = i / 60;
      updateParticles(R, 1/60);
      updateWeather(R, 1/60);
      for (const {o} of smiths) hammerStep(o, R.t, false);
    }
    R.frame(ctx, 0);
  };
  R.frame = (ctx, dt = 1 / 60) => {
    if (!ctx || !R.v) return;
    dt = clamp(+dt || 0, 0, 0.05);
    if (R.dirty) bake();
    if (R.peopleDirty) prepPeople();
    R.t += dt;
    const t = R.t, v = R.v, d = R.dpr, lit = R.lit, fy = L.floorY;
    updateCamera(dt);
    updateParticles(R, dt);
    updateWeather(R, dt);
    const setT = f => ctx.setTransform(d * v.s, 0, 0, d * v.s, d * viewOX(v, f), d * viewOY(v, f));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#15130f'; ctx.fillRect(0, 0, R.cw * d, R.ch * d);
    // 1. sky
    drawLayer(ctx, R.layers.sky, 0.12);
    if (L.outdoor && lit.stars > 0.15 && !R.reduced) {
      setT(0.12);
      for (let i = 0; i < 36; i++) {
        const x = X0 + hash01(L.seed, i, 1) * (X1 - X0), y = Y0 + hash01(L.seed, i, 2) * 260, tw = 0.5 + 0.5 * Math.sin(t * (1.3 + hash01(i, 3) * 2) + i);
        ctx.fillStyle = `rgba(240,236,220,${(lit.stars * tw * 0.8).toFixed(3)})`; ctx.fillRect(x, y, 1.8, 1.8);
      }
    }
    if (R.lightning > 0) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = `rgba(220,228,240,${(R.lightning * 0.5).toFixed(3)})`; ctx.fillRect(0, 0, R.cw * d, R.ch * d); }
    // 2. weather beyond the windows
    if (!L.outdoor) drawWeather(R, ctx, setT);
    // 3. wall / backdrop
    drawLayer(ctx, R.layers.wall, L.wallF);
    if (L.crowd) { setT(L.wallF); drawCrowd(R, ctx, t); }
    // 4. floor
    drawFloorLayer(ctx);
    if (L.outdoor && (L.weather === 'rain' || L.weather === 'storm')) {
      for (const p of L.props) {
        const sprite = R.spr[p.id];
        if (p.wall || !sprite || p.h < 100 || p.y <= L.floorY) continue;
        setT(p.f);
        ctx.save();
        ctx.translate(0,p.y); ctx.scale(1,-.34); ctx.translate(0,-p.y);
        ctx.globalAlpha = .17;
        ctx.drawImage(sprite.cv,sprite.x0,sprite.y0,sprite.w,sprite.h);
        ctx.restore();
      }
      if (!R.reduced) {
        for (let i=0; i<45; i++) {
          const wave = t * 1.65 + i*.617, k = frac(wave);
          const x = hash01(L.seed, i, Math.floor(wave)) * W;
          const y = lerp(L.floorY,H,hash01(L.seed+1,i,Math.floor(wave)));
          setT(depthFactor(L,y)); ctx.globalAlpha = .51 * (1-k);
          ell(ctx,x,y,3+16*k,1+4*k); ctx.lineWidth = 1.5; ctx.strokeStyle = '#b6d1df'; ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
    }
    // 5. sunlight pools on the floor
    if (lit.shaft > 0.03 && R.shafts.length) {
      setT(L.wallF);
      ctx.globalCompositeOperation = 'lighter';
      for (const sh of R.shafts) {
        const yB = sh[5], cx = (sh[4] + sh[6]) / 2, hw = (sh[4] - sh[6]) / 2;
        ctx.save();
        ctx.translate(cx, yB); ctx.scale(1, 0.28);
        ctx.fillStyle = rg(ctx, 0, 0, 0, hw * 1.1, [[0, `rgba(255,232,180,${(0.2 * lit.shaft).toFixed(3)})`], [1, 'rgba(255,232,180,0)']]);
        ctx.beginPath(); ctx.arc(0, 0, hw * 1.1, 0, TAU); ctx.fill();
        if (sh[8] && sh[8].shape === 'lattice') {
          ctx.globalCompositeOperation = 'source-over';
          ctx.strokeStyle = `rgba(20,12,6,${(0.18 * lit.shaft).toFixed(3)})`; ctx.lineWidth = 6;
          ctx.beginPath(); ctx.arc(0, 0, hw * 0.9, 0, TAU); ctx.clip();
          for (let k = -hw * 2; k < hw * 2; k += 26) { ctx.beginPath(); ctx.moveTo(k, -hw); ctx.lineTo(k + hw, hw); ctx.moveTo(k + hw, -hw); ctx.lineTo(k, hw); ctx.stroke(); }
        }
        ctx.restore();
        ctx.globalCompositeOperation = 'lighter';
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    // 6. depth-sorted props, animated bits and people
    const seals = [];
    let hsI = 0;
    for (const it of L.drawList) {
      const o = it.o;
      if (it.k === 'prop') {
        const s = R.spr[o.id];
        if (!s) continue;
        setT(o.f);
        ctx.drawImage(s.cv, s.x0, s.y0, s.w, s.h);
        if (s.out) {
          const on = (R.hover && R.hover.type === 'hotspot' && R.hover.id === o.hs) || (R.select && R.select.type === 'hotspot' && R.select.id === o.hs);
          const a = on ? 0.95 : (R.reduced ? 0.14 : 0.09 + 0.09 * (0.5 + 0.5 * Math.sin(t * 1.5 + hsI * 1.3)));
          ctx.globalAlpha = a; ctx.drawImage(s.out, s.x0, s.y0, s.w, s.h); ctx.globalAlpha = 1;
          if (on) {
            const hh = L.hotspots.find(q => q.id === o.hs);
            if (hh) {
              const gx = lerp(hh.x0, hh.x1, 0.5 + 0.4 * Math.sin(t * 0.9)), gy = hh.y0 + (hh.y1 - hh.y0) * 0.1;
              ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 + 0.4 * Math.sin(t * 3.3);
              ctx.drawImage(R.glowSprite, gx - 16, gy - 16, 32, 32); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
            }
          }
          hsI++;
        }
      } else if (it.k === 'anim') {
        setT(o.f);
        try { drawAnim(ctx, o, R, t); } catch (e) { if (env.onError) env.onError(e); }
      } else {
        setT(o.f);
        const sel = (R.hover && R.hover.type === 'person' && R.hover.id === o.id) || (R.select && R.select.type === 'person' && R.select.id === o.id);
        if (sel && o.kind === 'person') drawRing(ctx, o.x, o.y - o.lift + 2, 46 * o.sc, t, true);
        try { drawFigure(ctx, o, t, R.reduced, drawProfile); } catch (e) { if (env.onError) env.onError(e); }
        if (o.action === 'hammer' && o.strike) hammerStep(o, t, true);
        if (o.kind === 'person' && o.person.highlight) seals.push(o);
      }
    }
    // 7. hut windows at night
    if (lit.lampsOn) for (const p of L.props) if (p._win) {
      setT(p.f);
      const w = p._win, fl = 0.75 + 0.25 * nz(t * 3, p.seed % 97);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255,170,80,${(0.55 * fl * (1 - lit.day)).toFixed(3)})`; ctx.fillRect(w.x - w.w / 2, w.y - w.h / 2, w.w, w.h);
      ctx.globalAlpha = 0.35 * (1 - lit.day); ctx.drawImage(R.glowSprite, w.x - w.w * 2, w.y - w.w * 2, w.w * 4, w.w * 4); ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    // 8. particles
    drawParticles(R, ctx, setT);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    // 9. firelight bloom
    ctx.globalCompositeOperation = 'lighter';
    let li = 0;
    for (const g of L.lights) {
      li++;
      if (g.on === 'day') continue;
      const m = lightMult(g, lit) * g.i;
      if (m < 0.02) continue;
      const fl = g.flick ? 0.82 + 0.18 * nz(t * (R.reduced ? 1.2 : 5.5), li * 3.1) : 1;
      const rad = g.r * 0.55 * (0.96 + 0.04 * fl);
      setT(depthFactor(L, g.y));
      ctx.globalAlpha = clamp(0.22 * m * fl * (0.46 + lit.dark), 0, 0.5);
      ctx.drawImage(R.glowSprite, g.x - rad, g.y - rad, rad * 2, rad * 2);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    // 10. light shafts through the windows
    if (lit.shaft > 0.03 && R.shafts.length) {
      setT(L.wallF);
      ctx.globalCompositeOperation = 'screen';
      for (const sh of R.shafts) {
        const flick = R.reduced ? 1 : 0.9 + 0.1 * Math.sin(t * 0.3 + sh[0] * 0.01);
        ctx.fillStyle = lg(ctx, 0, sh[1], 0, sh[5], [[0, 'rgba(255,238,200,0)'], [0.22, `rgba(255,238,200,${(0.24 * lit.shaft * flick).toFixed(3)})`], [0.7, `rgba(255,232,190,${(0.13 * lit.shaft).toFixed(3)})`], [1, 'rgba(255,232,190,0)']]);
        poly(ctx, sh.slice(0, 8)); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    // 11. haze & smoke under the roof
    if (L.haze) {
      setT(L.wallF * 1.05);
      const hz = L.haze, a = hz.amount * (0.1 + 0.12 * (1 - lit.day * 0.6));
      ctx.fillStyle = lg(ctx, 0, hz.y - 200, 0, hz.y + 260, [[0, 'rgba(120,104,88,0)'], [0.45, `rgba(130,112,94,${a.toFixed(3)})`], [1, 'rgba(120,104,88,0)']]);
      ctx.fillRect(X0, hz.y - 200, X1 - X0, 460);
      for (let i = 0; i < 6; i++) {
        const x = X0 - 300 + frac((R.reduced ? 0 : t) * 0.004 + i * 0.173) * (X1 - X0 + 600), y = hz.y + Math.sin(t * 0.05 + i) * 40, r = 240 + i * 30;
        ctx.globalAlpha = hz.amount * 0.12; ctx.drawImage(R.smokeSprite, x - r, y - r * 0.5, r * 2, r);
      }
      ctx.globalAlpha = 1;
    }
    // 12. outdoor weather & fog
    if (L.outdoor) drawWeather(R, ctx, setT);
    if (L.weather === 'fog') {
      setT(1);
      for (let i = 0; i < 4; i++) {
        const y = fy - 60 + i * 90, x = X0 - 400 + frac(t * 0.006 * (1 + i * 0.3) + i * 0.27) * (X1 - X0 + 800);
        ctx.globalAlpha = L.outdoor ? 0.3 : 0.1; ctx.drawImage(R.smokeSprite, x - 700, y - 90, 1400, 180);
        ctx.drawImage(R.smokeSprite, x - 1500, y - 70, 1100, 140);
      }
      ctx.globalAlpha = 1;
    }
    // 13. quest seals
    for (const P of seals) {
      setT(P.f);
      const bob = R.reduced ? 0 : Math.sin(t * 2 + P.phase * TAU) * 4;
      const y = P.y - P.lift - (P.h + 46) * P.sc + bob;
      drawSeal(ctx, P.x, y, 15 * Math.max(0.75, P.sc), t);
    }
    // 14. foreground frame (screen space, strongest parallax)
    if (R.layers.fore) {
      const m = R.foreM, px = v.panX + v.bx;
      const sx = clamp(-px * 1.9 * v.s, -m, m), sy = clamp(-v.panY * 1.9 * v.s, -m, m);
      ctx.setTransform(d, 0, 0, d, 0, 0);
      ctx.drawImage(R.layers.fore, -m + sx, -m + sy, R.cw + 2 * m, R.ch + 2 * m);
    }
    // 15. film grain
    if (grain.cx && !R.reduced) {
      if (!grainPat) { try { grainPat = ctx.createPattern(grain.cv, 'repeat'); } catch (e) { grainPat = null; } }
      if (grainPat) {
        // Grain should never change subsequent particle or weather samples.
        const frame = Math.floor(t * 24);
        ctx.setTransform(d, 0, 0, d, hash(L.seed,frame,41)%160, hash(L.seed,frame,42)%160);
        ctx.globalAlpha = 0.5; ctx.fillStyle = grainPat; ctx.fillRect(-160, -160, R.cw + 320, R.ch + 320); ctx.globalAlpha = 1;
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  };
  R.destroy = () => { drawProfile = null; R.spr = {}; R.layers = R.spectators = null; R.parts = []; R.wx = []; };
  return R;
}

// =============================================================================================
// DOM: openInterior
// =============================================================================================
const ICONS = {
  trade: '<path d="M10 3v14M5 17h10M4 6h12M4 6l-2.5 5h5zM16 6l-2.5 5h5z"/>',
  recruit: '<path d="M5 18V2M5 3h10l-3 3.5L15 10H5"/>',
  rest: '<path d="M14.5 13.5A6.5 6.5 0 0 1 7 3.2a6.5 6.5 0 1 0 7.5 10.3z"/>',
  gamble: '<rect x="3.5" y="3.5" width="13" height="13"/><circle cx="7" cy="7" r=".9"/><circle cx="13" cy="13" r=".9"/><circle cx="10" cy="10" r=".9"/>',
  listen: '<path d="M6 4c0 6 0 9 4 12 4-3 4-6 4-12M8 6v6M10 5v8M12 6v6M5 4h10"/>',
  exit: '<path d="M4 18V8a6 6 0 0 1 12 0v10M2 18h16M12 12h.5"/>',
  forge: '<path d="M3 7h11c0 2.5-2 4-4.5 4H8l1 3H6l1-3H3zM14 7l4-1.5M6 17h8"/>',
  notice: '<path d="M5 3h10v14H5zM7.5 7h5M7.5 10h5M7.5 13h3"/>',
  arena: '<path d="M3 3l12 12M17 3L5 15M2.5 15.5l3 3M17.5 15.5l-3 3"/>',
  prison: '<path d="M4 2v16M8 2v16M12 2v16M16 2v16M2 6h16M2 14h16"/>',
  throne: '<path d="M3 15l1-9 3.5 4L10 4l2.5 6L16 6l1 9zM3 17.5h14"/>',
  storage: '<path d="M5 3h10c1.5 4 1.5 10 0 14H5c-1.5-4-1.5-10 0-14zM4 7.5h12M4 12.5h12"/>',
};
function iconSvg(kind) {
  return `<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="square">${ICONS[kind] || ICONS.notice}</svg>`;
}

// interior kind -> ambience bed of src/audio/audio.js
export const AMBIENCE_FOR = { tavern: 'tavern', loft: 'tavern', hall: 'hall', keep: 'hall', court: 'hall', dungeon: 'hall', market: 'market', arena: 'town', smithy: 'town', village: 'village', camp: 'forest', temple: 'hall', bath: 'town' };

function noopApi() { return { close() {}, setPeople() {}, setTime() {}, flash() {} }; }

export function openInterior(container, opts = {}) {
  if (typeof document === 'undefined' || typeof window === 'undefined' || !container || typeof container.appendChild !== 'function') return noopApi();
  const o = normalizeOpts(opts);
  const L = layoutScene(opts);
  const audio = o.audio;
  const sfx = (name, so) => { try { if (audio && typeof audio.sfx === 'function') audio.sfx(name, { culture: o.culture, ...(so || {}) }); } catch (e) { /* audio is optional */ } };
  try {
    if (audio && typeof audio.setTimeOfDay === 'function') audio.setTimeOfDay(o.timeOfDay, o.daylight);
    if (audio && typeof audio.setWeather === 'function') audio.setWeather(o.weather);
    if (audio && typeof audio.ambience === 'function') audio.ambience(AMBIENCE_FOR[o.kind] || 'town');
  } catch (e) { /* optional */ }

  const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = tx(text); return e; };
  const makeCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  // --- DOM skeleton ---------------------------------------------------------------------------
  const root = el('div', 'sk-int');
  root.dataset.kind = L.kind; root.dataset.culture = L.culture;
  root.setAttribute('role', 'region');
  const kindName = o.kindLabel || KIND_LABELS[L.kind];
  root.setAttribute('aria-label', [o.settlementName, tx(kindName)].filter(Boolean).join(' — '));
  root.tabIndex = -1;
  const stage = el('div', 'sk-int__stage');
  const canvas = el('canvas', 'sk-int__canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const title = el('div', 'sk-int__title');
  const tPlace = el('span', 'sk-int__place', o.settlementName || kindName);
  const tKind = el('span', 'sk-int__kind', o.settlementName ? kindName : '');
  const tMeta = el('span', 'sk-int__meta');
  title.append(tPlace, tKind, tMeta);
  const card = el('div', 'sk-int__card'); card.hidden = true; card.setAttribute('aria-hidden', 'true');
  const tag = el('div', 'sk-int__tag'); tag.hidden = true; tag.setAttribute('aria-hidden', 'true');
  const flashEl = el('div', 'sk-int__flash'); flashEl.setAttribute('role', 'status'); flashEl.setAttribute('aria-live', 'polite');
  stage.append(canvas, title, card, tag, flashEl);
  const strip = el('aside', 'sk-int__strip');
  const hPeople = el('h3', 'sk-int__head', 'Huzurdakiler');
  const listPeople = el('ul', 'sk-int__list sk-int__list--people');
  const hSpots = el('h3', 'sk-int__head', 'Yapılabilecekler');
  const listSpots = el('ul', 'sk-int__list sk-int__list--spots');
  strip.append(hPeople, listPeople, hSpots, listSpots);
  const frameEl = el('div', 'sk-int__frame');
  frameEl.append(stage, strip);
  root.appendChild(frameEl);
  container.appendChild(root);

  const ctx = canvas.getContext('2d');
  if (!ctx) { root.remove(); return noopApi(); }
  const R = createRenderer(L, {
    makeCanvas, reducedMotion: !!(mq && mq.matches),
    onStrike: () => sfx('hammer', { volume: 0.35, pitch: 0.9 }),
    onError: e => { if (typeof console !== 'undefined') console.warn('[interior]', e); },
  });

  const setMeta = () => { tMeta.textContent = [timeLabel(L.timeOfDay, L.daylight), WEATHER_LABELS[L.weather], SEASON_LABELS[L.season]].filter(Boolean).map(tx).join(' · '); };
  setMeta();

  // --- portraits --------------------------------------------------------------------------------
  // Local shopkeepers have no campaign portrait. Reuse their face, collar
  // and clothes in the roster and hover card, under steady daylight. Cache
  // per placement so refreshing relationships also refreshes the likeness.
  const studies = new WeakMap();
  function study(P) {
    if (studies.has(P)) return studies.get(P);
    const tile = makeCanvas(128,128), g = tile.getContext('2d');
    if (!g) return null;
    const bust = {...P, sc:1, lift:0, pose:'stand', facing:1, phase:0,
      action:'idle', pipe:false, merry:false, sad:false};
    figureColors(bust,L,lightingAt(12,'clear',true));
    fillR(g,0,0,128,128,ramp(g,16,12,106,124,'#bda47d','#e3d4ad','#81694d'));
    const tall = ['helm','bork'].includes(bust.look.hat);
    const scale = tall ? 1.5 : 1.8;
    const {hx,hy} = figurePose(bust,0,true);
    g.translate(66,tall ? 75 : 65); g.scale(scale,scale);
    g.translate(-bust.x-hx,-bust.y-hy);
    drawFigure(g,bust,0,true);
    studies.set(P,tile);
    return tile;
  }
  function thumb(P, size) {
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    const c = makeCanvas(size * dpr, size * dpr);
    c.className = 'sk-int__portrait';
    c.style.width = c.style.height = size + 'px';
    c.setAttribute('aria-hidden', 'true');
    const x = c.getContext('2d');
    if (!x) return c;
    x.scale(dpr, dpr);
    const portrait = P.person.portrait;
    const src = portrait?.width > 0 && portrait.height > 0 ? portrait : study(P);
    if (src) {
      const s = Math.max(size / src.width, size / src.height);
      try { x.drawImage(src, (size - src.width * s) / 2, (size - src.height * s) / 2, src.width * s, src.height * s); } catch (e) { /* tainted or detached */ }
    }
    return c;
  }
  const sealMark = () => { const s = el('span', 'sk-int__seal'); s.setAttribute('aria-hidden', 'true'); return s; };

  // --- selection state --------------------------------------------------------------------------
  let hover = null, select = null, focusSel = null, touchMode = false;
  const same = (a, b) => !!a && !!b && a.type === b.type && a.id === b.id;
  const personById = id => L.people.find(p => p.id === id);
  const hotspotById = id => L.hotspots.find(h => h.id === id);

  function fillCard(P) {
    const p = P.person;
    card.textContent = '';
    const frame = el('div', 'sk-int__card-frame');
    frame.appendChild(thumb(P, 64));
    const txt = el('div', 'sk-int__card-text');
    txt.appendChild(el('div', 'sk-int__card-name', p.name || ROLE_LABELS[p.role] || ''));
    if (p.title) txt.appendChild(el('div', 'sk-int__card-title', p.title));
    const moodKey = typeof p.mood === 'string' ? lowerTr(p.mood) : null;
    const moodTxt = moodKey && MOODS[moodKey] != null ? MOODS[moodKey] : (typeof p.mood === 'string' && !MOODS[moodKey] && moodKey !== 'neutral' ? p.mood : '');
    const line2 = [ROLE_LABELS[p.role], moodTxt].filter(Boolean).join(' · ');
    if (line2) txt.appendChild(el('div', 'sk-int__card-role', line2));
    if (p.highlight) { const q = el('div', 'sk-int__card-quest'); q.append(sealMark(), el('span', null, 'Sana bir işi var')); txt.appendChild(q); }
    if (touchMode) txt.appendChild(el('div', 'sk-int__card-hint', 'Konuşmak için yeniden dokun'));
    card.append(frame, txt);
  }
  let shown = null;
  function showFor(sel) {
    if (same(sel, shown)) { if (sel && sel.type === 'person' && touchMode !== card._touch) { fillCard(personById(sel.id)); card._touch = touchMode; } return; }
    shown = sel ? { ...sel } : null;
    card.hidden = true; tag.hidden = true;
    if (!sel) return;
    if (sel.type === 'person') { const P = personById(sel.id); if (!P) { shown = null; return; } fillCard(P); card._touch = touchMode; card.hidden = false; }
    else {
      const h = hotspotById(sel.id); if (!h) { shown = null; return; }
      tag.textContent = '';
      const ic = el('span', 'sk-int__tag-icon'); ic.innerHTML = iconSvg(h.kind);
      tag.append(ic, el('span', 'sk-int__tag-label', h.label));
      if (touchMode) tag.appendChild(el('span', 'sk-int__tag-hint', 'yeniden dokun'));
      tag.hidden = false;
    }
    positionOverlay();
  }
  function current() { return focusSel || select || hover; }
  function sync() {
    const c = current();
    R.hover = hover || focusSel; R.select = select;
    showFor(c);
    for (const b of strip.querySelectorAll('[data-sel]')) b.classList.toggle('is-active', !!c && b.dataset.sel === c.type + ':' + c.id);
    canvas.style.cursor = hover ? 'pointer' : '';
  }
  function positionOverlay() {
    const c = shown;
    if (!c) return;
    const a = R.anchor(c.type, c.id);
    if (!a) return;
    const box = c.type === 'person' ? card : tag;
    const bw = box.offsetWidth || 200, bh = box.offsetHeight || 60, cw = R.cw, ch = R.ch;
    let x = clamp(a.x - bw / 2, 6, Math.max(6, cw - bw - 6));
    let y = a.y - bh - 8;
    if (y < 6) y = Math.min(ch - bh - 6, (a.bottom != null ? Math.min(a.bottom, a.y + 120) : a.y) + 10);
    box.style.transform = `translate(${Math.round(x)}px, ${Math.round(Math.max(6, y))}px)`;
  }
  function activate(sel) {
    if (!sel) return;
    sfx('click');
    try {
      if (sel.type === 'person' && o.onPerson) o.onPerson(sel.id);
      else if (sel.type === 'hotspot' && o.onHotspot) o.onHotspot(sel.id);
    } catch (e) { if (typeof console !== 'undefined') console.error(e); }
  }

  // --- side strip -------------------------------------------------------------------------------
  function buildPeople() {
    listPeople.textContent = '';
    if (!L.people.length) { listPeople.appendChild(el('li', 'sk-int__empty', 'Kimsecikler yok.')); return; }
    for (const P of L.people) {
      const p = P.person;
      const li = el('li');
      const b = el('button', 'sk-int__item sk-int__item--person');
      b.type = 'button'; b.dataset.sel = 'person:' + p.id;
      b.setAttribute('aria-label', [tx(p.name), tx(p.title), tx(ROLE_LABELS[p.role]), p.highlight ? tx('görev var') : ''].filter(Boolean).join(', '));
      b.appendChild(thumb(P, 38));
      const t = el('span', 'sk-int__item-text');
      t.append(el('span', 'sk-int__item-name', p.name || ROLE_LABELS[p.role]), el('span', 'sk-int__item-sub', p.title || ROLE_LABELS[p.role] || ''));
      b.appendChild(t);
      if (p.highlight) b.appendChild(sealMark());
      wireItem(b, { type: 'person', id: p.id });
      li.appendChild(b); listPeople.appendChild(li);
    }
  }
  function buildSpots() {
    listSpots.textContent = '';
    hSpots.hidden = !L.hotspots.length;
    for (const h of L.hotspots) {
      const li = el('li');
      const b = el('button', 'sk-int__item sk-int__item--spot');
      b.type = 'button'; b.dataset.sel = 'hotspot:' + h.id; b.dataset.kind = h.kind;
      const ic = el('span', 'sk-int__item-icon'); ic.innerHTML = iconSvg(h.kind);
      b.append(ic, el('span', 'sk-int__item-name', h.label));
      wireItem(b, { type: 'hotspot', id: h.id });
      li.appendChild(b); listSpots.appendChild(li);
    }
  }
  function wireItem(b, sel) {
    b.addEventListener('mouseenter', () => { focusSel = sel; R.reveal(sel.type, sel.id); sync(); });
    b.addEventListener('mouseleave', () => { if (same(focusSel, sel) && document.activeElement !== b) { focusSel = null; sync(); } });
    b.addEventListener('focus', () => { focusSel = sel; R.reveal(sel.type, sel.id); sfx('hover'); sync(); });
    b.addEventListener('blur', () => { if (same(focusSel, sel)) { focusSel = null; sync(); } });
    b.addEventListener('click', () => activate(sel));
  }
  buildPeople(); buildSpots();

  // --- pointer ---------------------------------------------------------------------------------
  let down = null, tap = null;
  const local = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  function onMove(e) {
    const q = local(e);
    if (e.pointerType === 'mouse') { touchMode = false; R.setPointer(q.x / Math.max(1, R.cw) * 2 - 1, q.y / Math.max(1, R.ch) * 2 - 1, true); }
    if (down && down.id === e.pointerId) {
      const dx = q.x - down.lx, dy = q.y - down.ly;
      if (!down.drag && Math.hypot(q.x - down.x, q.y - down.y) > 8) down.drag = true;
      if (down.drag) { R.drag(dx, dy); down.lx = q.x; down.ly = q.y; return; }
    }
    if (e.pointerType === 'mouse') {
      const h = R.hit(q.x, q.y);
      if (!same(h, hover)) { hover = h; if (h) sfx('hover'); sync(); }
    }
  }
  function onDown(e) {
    tap = null;
    if (e.button || e.isPrimary === false) { down = null; return; }
    const q = local(e);
    down = { id: e.pointerId, x: q.x, y: q.y, lx: q.x, ly: q.y, drag: false, type: e.pointerType };
    if (e.pointerType !== 'mouse') touchMode = true;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  }
  function onUp(e) {
    if (!down || down.id !== e.pointerId) return;
    const q = local(e), wasDrag = down.drag || Math.hypot(q.x - down.x, q.y - down.y) > 8;
    if (!wasDrag) tap = { ...q, type: down.type };
    down = null;
    try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  }
  // A touch can generate mouse events *after* pointerup. Open the dialog on
  // the canvas click so that same tap cannot also press a newly shown option.
  function onClick() {
    if (!tap) return;
    const q = tap;
    tap = null;
    const h = R.hit(q.x, q.y);
    if (q.type === 'mouse') { if (h) activate(h); return; }
    if (h && same(h, select)) { activate(h); return; }
    select = h; if (h) sfx('hover');
    sync();
  }
  function onLeave(e) { if (e.pointerType === 'mouse') { R.setPointer(0, 0, false); if (hover) { hover = null; sync(); } } }
  function onCancel() { down = tap = null; }
  function onKey(e) { if (e.key === 'Escape' && (select || focusSel)) { select = null; focusSel = null; sync(); } }
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('click', onClick);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('pointercancel', onCancel);
  root.addEventListener('keydown', onKey);
  const onMq = () => { R.reduced = !!(mq && mq.matches); };
  if (mq) { if (mq.addEventListener) mq.addEventListener('change', onMq); else if (mq.addListener) mq.addListener(onMq); }

  // --- sizing ----------------------------------------------------------------------------------
  let rsTimer = 0, sizedOnce = false;
  function measure() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (w < 2 || h < 2) return;
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    R.resize(w, h, dpr);
    sizedOnce = true;
  }
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { if (!sizedOnce) { measure(); return; } clearTimeout(rsTimer); rsTimer = setTimeout(measure, 90); }) : null;
  if (ro) ro.observe(stage); else window.addEventListener('resize', measure);
  measure();

  // --- loop ------------------------------------------------------------------------------------
  let raf = 0, last = 0, alive = true, skip = 0;
  function tick(ts) {
    if (!alive) return;
    raf = requestAnimationFrame(tick);
    if (!sizedOnce) { measure(); if (!sizedOnce) return; }
    if (document.hidden || document.querySelector('.tourney-root,.battle-root')) { last = ts; return; }
    if (R.reduced && (skip++ & 1)) return;
    const dt = last ? (ts - last) / 1000 : 1 / 60;
    last = ts;
    R.frame(ctx, dt);
    if (shown) positionOverlay();
  }
  raf = requestAnimationFrame(tick);

  // --- flash ribbon ----------------------------------------------------------------------------
  let flashTimer = 0;
  function flash(text) {
    if (!alive) return;
    flashEl.textContent = text == null ? '' : String(text);
    flashEl.classList.remove('is-on');
    void flashEl.offsetWidth;
    flashEl.classList.add('is-on');
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => flashEl.classList.remove('is-on'), 2900);
  }

  return {
    close() {
      if (!alive) return;
      alive = false;
      cancelAnimationFrame(raf); clearTimeout(rsTimer); clearTimeout(flashTimer);
      if (ro) ro.disconnect(); else window.removeEventListener('resize', measure);
      canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('click', onClick);
      canvas.removeEventListener('pointerleave', onLeave); canvas.removeEventListener('pointercancel', onCancel);
      root.removeEventListener('keydown', onKey);
      if (mq) { if (mq.removeEventListener) mq.removeEventListener('change', onMq); else if (mq.removeListener) mq.removeListener(onMq); }
      try { if (audio && typeof audio.ambience === 'function') audio.ambience(null); } catch (e) { /* optional */ }
      R.destroy();
      root.remove();
    },
    setPeople(people, spirit) {
      if (!alive) return;
      R.setPeople(people, spirit);
      down = tap = null;
      hover = select = focusSel = null; shown = null;
      buildPeople(); sync();
    },
    setTime(hours, weather, daylight) {
      if (!alive) return;
      R.setTime(hours, weather, daylight); setMeta();
      try { audio?.setTimeOfDay?.(L.timeOfDay, L.daylight); audio?.setWeather?.(L.weather); } catch (e) { /* optional */ }
    },
    flash,
  };
}
