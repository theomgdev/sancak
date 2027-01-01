// Sancak — battle simulation. Pure, deterministic, JSON-safe state, Node-testable.
// A battle is a series of phases. Before each phase both sides choose a tactic; the phase is then
// resolved into casualties, morale shifts and an event timeline (t in 0..1) for the animated map.
//
// Stack convention: `count` is the total number of men in a stack INCLUDING its `wounded`.
// Only `count - wounded` men fight. Survivors keep the same convention.
import { t as Tt, tx as TXc, locale as Tloc } from '../i18n/index.js';
import { RNG, hash, hashStr, clamp } from '../core/rng.js';
import { solarHour } from './calendar.js';
import { BATTLE_MOMENTS } from '../data/battleMoments.js';

const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v)) ? v : d;
const SIDES = ['attacker', 'defender'];
const other = k => (k === 'attacker' ? 'defender' : 'attacker');

// ---------------------------------------------------------------------------------------------
// Troop classes
// cat: matchup category. melee/ranged: per-man weight. guard: toughness weight.
// arrowTaken: multiplier on missile damage received.
export const CLASSES = {
  inf:    { name: 'Piyade',          cat: 'inf',    melee: 1.08, ranged: 0,    guard: 1.05, arrowTaken: 1.00, mounted: false },
  spear:  { name: 'Mızrakçı',        cat: 'spear',  melee: 1.12, ranged: 0,    guard: 1.22, arrowTaken: 0.90, mounted: false },
  shield: { name: 'Kalkanlı',        cat: 'shield', melee: 0.98, ranged: 0.45, guard: 1.26, arrowTaken: 0.50, mounted: false },
  arc:    { name: 'Okçu',            cat: 'ranged', melee: 0.55, ranged: 1.16, guard: 0.82, arrowTaken: 1.10, mounted: false },
  xbow:   { name: 'Tatarcı',         cat: 'ranged', melee: 0.55, ranged: 1.12, guard: 0.86, arrowTaken: 0.95, mounted: false, pierce: 1.35 },
  cav:    { name: 'Süvari',          cat: 'cav',    melee: 1.26, ranged: 0,    guard: 0.98, arrowTaken: 0.90, mounted: true },
  hcav:   { name: 'Ağır Süvari',     cat: 'cav',    melee: 1.36, ranged: 0,    guard: 1.15, arrowTaken: 0.70, mounted: true },
  harc:   { name: 'Atlı Okçu',       cat: 'harc',   melee: 0.72, ranged: 1.00, guard: 0.88, arrowTaken: 0.78, mounted: true },
  skirm:  { name: 'Akıncı Yayası',   cat: 'ranged', melee: 0.92, ranged: 1.00, guard: 0.96, arrowTaken: 0.92, mounted: false },
};
const CLS_IDS = Object.keys(CLASSES);
const RANGED_CLS = new Set(['arc', 'xbow', 'harc', 'skirm']);
const FOOT_LINE = new Set(['inf', 'spear', 'shield']);

// Melee effectiveness of attacker class vs target category.
const MATCH = {
  inf:    { inf: 1.00, spear: 1.05, shield: 0.95, ranged: 1.30, cav: 0.95, harc: 0.45 },
  spear:  { inf: 0.95, spear: 1.00, shield: 0.90, ranged: 1.20, cav: 1.75, harc: 0.55 },
  shield: { inf: 1.05, spear: 1.05, shield: 1.00, ranged: 1.20, cav: 1.08, harc: 0.45 },
  arc:    { inf: 0.80, spear: 0.80, shield: 0.70, ranged: 1.00, cav: 0.60, harc: 0.60 },
  xbow:   { inf: 0.85, spear: 0.85, shield: 0.75, ranged: 1.00, cav: 0.70, harc: 0.60 },
  cav:    { inf: 1.10, spear: 0.60, shield: 0.88, ranged: 1.85, cav: 1.00, harc: 0.80 },
  hcav:   { inf: 1.15, spear: 0.60, shield: 0.92, ranged: 1.90, cav: 1.08, harc: 0.75 },
  harc:   { inf: 0.80, spear: 0.60, shield: 0.70, ranged: 1.30, cav: 0.70, harc: 1.00 },
  skirm:  { inf: 0.92, spear: 0.92, shield: 0.85, ranged: 1.20, cav: 0.85, harc: 0.70 },
};
// Melee target preference (who a class tends to end up fighting).
const PREF_FOOT = { inf: 1.6, spear: 1.6, shield: 1.7, ranged: 0.55, cav: 0.8, harc: 0.25 };
const PREF_CAV = { inf: 0.9, spear: 0.5, shield: 0.7, ranged: 2.6, cav: 1.2, harc: 0.9 };
const PREF_RANGED = { inf: 1.3, spear: 1.3, shield: 1.3, ranged: 0.9, cav: 1.1, harc: 0.5 };

// ---------------------------------------------------------------------------------------------
// Terrain, weather, time
export const TERRAIN = {
  plains: { name: 'Ova',          gen: 'açık ovada',       mounted: 1.10, ranged: 1.00, tempo: 1.00, frontage: 1.00, defBonus: 1.00, defRanged: 1.00, open: true,  harc: 1.10 },
  forest: { name: 'Orman',        gen: 'sık ormanda',      mounted: 0.58, ranged: 0.75, tempo: 0.90, frontage: 0.75, defBonus: 1.10, defRanged: 1.05, open: false, harc: 0.65 },
  hills:  { name: 'Tepeler',      gen: 'engebeli tepelerde', mounted: 0.76, ranged: 1.05, tempo: 0.90, frontage: 0.90, defBonus: 1.18, defRanged: 1.18, open: false, harc: 0.82 },
  snow:   { name: 'Karlı Düzlük', gen: 'karlı düzlükte',   mounted: 0.76, ranged: 0.92, tempo: 0.80, frontage: 1.00, defBonus: 1.05, defRanged: 1.00, open: true,  harc: 0.85 },
  desert: { name: 'Çöl',          gen: 'kızgın çölde',     mounted: 1.05, ranged: 1.00, tempo: 0.95, frontage: 1.05, defBonus: 1.00, defRanged: 1.00, open: true,  harc: 1.15, heavy: 0.90 },
  steppe: { name: 'Bozkır',       gen: 'uçsuz bozkırda',   mounted: 1.15, ranged: 1.00, tempo: 1.05, frontage: 1.15, defBonus: 0.95, defRanged: 1.00, open: true,  harc: 1.25 },
  marsh:  { name: 'Bataklık',     gen: 'çamurlu bataklıkta', mounted: 0.55, ranged: 0.95, tempo: 0.75, frontage: 0.80, defBonus: 1.10, defRanged: 1.00, open: false, harc: 0.60 },
  taiga:  { name: 'Tayga',        gen: 'karanlık taygada', mounted: 0.68, ranged: 0.85, tempo: 0.85, frontage: 0.80, defBonus: 1.08, defRanged: 1.05, open: false, harc: 0.70 },
};
export const WEATHER = {
  clear: { name: 'Açık',   bow: 1.00, xbow: 1.00, tempo: 1.00, mounted: 1.00, vis: 1.0 },
  rain:  { name: 'Yağmur', bow: 0.60, xbow: 0.78, tempo: 0.90, mounted: 0.92, vis: 0.85 },
  snow:  { name: 'Kar',    bow: 0.80, xbow: 0.85, tempo: 0.85, mounted: 0.90, vis: 0.8 },
  fog:   { name: 'Sis',    bow: 0.65, xbow: 0.70, tempo: 0.95, mounted: 0.95, vis: 0.55 },
};
// map weather → battle weather (storms fight like rain, clouds like a clear day)
export function battleWeather(w) { return w === 'storm' ? 'rain' : WEATHER[w] ? w : 'clear'; }
export function nightLevel(h, daylight) {
  if (daylight) {
    const light = solarHour(h, daylight);
    // Civil twilight softens the change in bow accuracy and concealment.
    const u = clamp((Math.abs(light - 12) - 5.25) / 1.5, 0, 1);
    return u*u*(3 - 2*u);
  }
  h = ((num(h, 12) % 24) + 24) % 24;
  if (h < 5 || h >= 21) return 1;
  if (h < 6.5 || h >= 19.5) return 0.5;
  return 0;
}

// ---------------------------------------------------------------------------------------------
// Tactics
// mods.melee / mods.ranged / mods.taken keyed by class id or '*' (default). tempo scales bloodshed.
const P = {
  charge: 'M3 12h11M10 6l6 6-6 6M15 6l6 6-6 6',
  hold: 'M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z M12 6v12M7 10h10',
  flank: 'M4 20C4 10 8 5 15 5M12 2l3 3-3 3M20 20c0-4-1.5-7-5-8M17 9l-2 3 3 2',
  volley: 'M3 20Q12 -1 21 20M17 14l4 6-7-1M3 20Q9 6 14 12',
  cavalry: 'M7 21V11a5 5 0 0 1 10 0v10M5 21h4M15 21h4M9 13h0M15 13h0',
  feint: 'M20 17H10a5 5 0 0 1 0-10h10M17 4l3 3-3 3',
  assault: 'M8 2v20M16 2v20M8 6h8M8 11h8M8 16h8M4 22h16',
  bombard: 'M3 21h10M8 21L15 6M15 6l5-2M15 6l1 5M19 15a2 2 0 1 0 0.1 0',
  gate: 'M4 22V10a8 8 0 0 1 16 0v12M2 22h20M12 2v20M4 15h16',
  man_walls: 'M2 22V8h4v3h4V8h4v3h4V8h4v14zM9 22v-5h6v5',
  sally: 'M3 22V10a6 6 0 0 1 12 0v12M8 16h13M17 12l4 4-4 4',
};
const T = (o) => Object.freeze(o);
export const TACTICS = {
  charge: T({ id: 'charge', name: 'Hücum', icon: P.charge, siege: null,
    desc: 'Bütün saflar ileri atılır. Savaş çabuk ve kanlı olur; kalkan duvarına çarparsa dağılır.',
    mods: { melee: { '*': 1.25 }, ranged: { '*': 0.6 }, taken: { '*': 1.12 } }, tempo: 1.3, req: null }),
  hold: T({ id: 'hold', name: 'Kalkan Duvarı', icon: P.hold, siege: null,
    desc: 'Saflar sıklaşır, kalkanlar kenetlenir. Hücumu ve atlıları karşılar; kuşatılmaya açıktır.',
    mods: { melee: { '*': 0.85, cav: 0.7, hcav: 0.7 }, ranged: { '*': 1.0 }, taken: { '*': 0.78, shield: 0.62, spear: 0.72, arc: 0.9, xbow: 0.9 } }, tempo: 0.8, req: null }),
  flank: T({ id: 'flank', name: 'Kanat Sarma', icon: P.flank, siege: null,
    desc: 'Kanatlar açılır, düşman yandan kuşatılır. Yerinde sayan safları ezer; atlılara karşı zayıftır.',
    mods: { melee: { '*': 1.05, cav: 1.3, hcav: 1.3, harc: 1.15 }, ranged: { '*': 0.85 }, taken: { '*': 1.02 } }, tempo: 1.1, req: { minMen: 24 } }),
  volley: T({ id: 'volley', name: 'Ok Yağmuru', icon: P.volley, siege: 'both',
    desc: 'Okçular gökyüzünü karartır, piyade yerinde bekler. Hücuma ve süvari baskınına açıktır.',
    mods: { melee: { '*': 0.62, cav: 0.75, hcav: 0.75 }, ranged: { '*': 1.78 }, taken: { '*': 0.92, arc: 1.08, xbow: 1.04 } }, tempo: 0.85, req: { ranged: 0.1 } }),
  cavalry: T({ id: 'cavalry', name: 'Süvari Baskını', icon: P.cavalry, siege: null,
    desc: 'Atlılar düşmanın okçularına ve gevşek saflarına dalar. Mızrak duvarına çarparsa kırılır.',
    mods: { melee: { '*': 0.75, cav: 1.42, hcav: 1.42, harc: 1.25 }, ranged: { '*': 0.85 }, taken: { '*': 1.0, cav: 1.14, hcav: 1.12 } }, tempo: 1.1, req: { mounted: 0.1 } }),
  feint: T({ id: 'feint', name: 'Sahte Ricat', icon: P.feint, siege: null,
    desc: 'Geri çekilir gibi yapıp kovalayanı tuzağa düşürmek. Hücumu cezalandırır; atlılar yakalarsa felaket olur.',
    mods: { melee: { '*': 0.95, cav: 1.20, hcav: 1.20, harc: 1.25 }, ranged: { '*': 1.00, harc: 1.25 }, taken: { '*': 0.86 } }, tempo: 0.9, req: { feint: true } }),
  assault: T({ id: 'assault', name: 'Duvarlara Hücum', icon: P.assault, siege: 'attacker',
    desc: 'Merdivenler ve kuleler surlara dayanır. Burçları tutan savunucuya karşı ağır bedel ödenir.',
    mods: { melee: { '*': 1.3 }, ranged: { '*': 0.8 }, taken: { '*': 1.15 } }, tempo: 1.2, req: null }),
  bombard: T({ id: 'bombard', name: 'Mancınık Atışı', icon: P.bombard, siege: 'attacker',
    desc: 'Mancınıklar surları ve burçları döver; askerler menzil dışında bekler. Huruca açıktır.',
    mods: { melee: { '*': 0.15 }, ranged: { '*': 0.6 }, taken: { '*': 0.45 } }, tempo: 0.6, req: { trebuchets: true } }),
  gate: T({ id: 'gate', name: 'Kapıya Koç', icon: P.gate, siege: 'attacker',
    desc: 'Koç, kalkanlı bir çatı altında kapıya sürülür. Kapı yıkılırsa yol açılır; huruç koçu yakabilir.',
    mods: { melee: { '*': 0.8 }, ranged: { '*': 0.9 }, taken: { '*': 0.95 } }, tempo: 0.9, req: { ram: true } }),
  man_walls: T({ id: 'man_walls', name: 'Burçları Tut', icon: P.man_walls, siege: 'defender',
    desc: 'Askerler surlara dizilir, merdivenleri iter, kızgın yağ döker. Mancınık taşlarına açıktır.',
    mods: { melee: { '*': 1.1 }, ranged: { '*': 1.25 }, taken: { '*': 0.85 } }, tempo: 0.9, req: null }),
  sally: T({ id: 'sally', name: 'Huruç', icon: P.sally, siege: 'defender',
    desc: 'Kapılar açılır, kuşatanların aletleri yakılır. Sur korumasından vazgeçilir.',
    mods: { melee: { '*': 1.3, cav: 1.5, hcav: 1.5 }, ranged: { '*': 0.7 }, taken: { '*': 1.1 } }, tempo: 1.15, req: { minMen: 10 } }),
};
export const FIELD_TACTICS = ['charge', 'hold', 'flank', 'volley', 'cavalry', 'feint'];
// One phase of momentum. Regroup after a rush, shoot from cover, sweep
// around the pinned line, ride through the gap, lure out a pursuit and turn.
const FOLLOW_UP = { charge: 'hold', hold: 'volley', volley: 'flank', flank: 'cavalry', cavalry: 'feint', feint: 'charge' };
export const PREPARED_ATTACK = 0.08;
const COUNTER = 0.12;
export const SIEGE_ATTACK_TACTICS = ['assault', 'gate', 'bombard', 'volley'];
export const SIEGE_DEFEND_TACTICS = ['man_walls', 'sally', 'volley'];
const TACTIC_IDS = Object.keys(TACTICS);

// Antisymmetric field edges: FIELD_EDGE[a][b] = advantage of a over b.
const FIELD_EDGE = {};
{
  const pairs = [
    ['charge', 'hold', -0.30], ['charge', 'flank', 0.15], ['charge', 'volley', 0.22], ['charge', 'cavalry', -0.08], ['charge', 'feint', -0.35],
    ['hold', 'flank', -0.30], ['hold', 'volley', -0.25], ['hold', 'cavalry', 0.32], ['hold', 'feint', 0.15],
    ['flank', 'volley', 0.18], ['flank', 'cavalry', -0.22], ['flank', 'feint', -0.10],
    ['volley', 'cavalry', -0.35], ['volley', 'feint', 0.20],
    ['cavalry', 'feint', 0.25],
  ];
  for (const a of FIELD_TACTICS) { FIELD_EDGE[a] = {}; for (const b of FIELD_TACTICS) FIELD_EDGE[a][b] = 0; }
  for (const [a, b, v] of pairs) { FIELD_EDGE[a][b] = v; FIELD_EDGE[b][a] = -v; }
}
// Siege edges: SIEGE_EDGE[attackerTactic][defenderTactic], positive favours the attacker.
const SIEGE_EDGE = {
  assault: { man_walls: -0.20, sally: 0.22, volley: -0.05 },
  gate:    { man_walls: 0.12, sally: -0.30, volley: -0.12 },
  bombard: { man_walls: 0.22, sally: -0.35, volley: 0.10 },
  volley:  { man_walls: -0.10, sally: 0.18, volley: 0.0 },
};

/** Raw edge of `myTactic` against `theirTactic` from the perspective of `sideKey`. */
export function tacticEdge(myTactic, theirTactic, sideKey = 'attacker', siege = false) {
  if (siege) {
    const a = sideKey === 'attacker' ? myTactic : theirTactic, d = sideKey === 'attacker' ? theirTactic : myTactic;
    const v = (SIEGE_EDGE[a] && SIEGE_EDGE[a][d]) || 0;
    return sideKey === 'attacker' ? v : -v;
  }
  return (FIELD_EDGE[myTactic] && FIELD_EDGE[myTactic][theirTactic]) || 0;
}

/** For UI hints: which enemy tactics this tactic beats / loses to. */
export function tacticMatchups(tacticId, sideKey = 'attacker', siege = false) {
  const pool = siege ? (sideKey === 'attacker' ? SIEGE_DEFEND_TACTICS : SIEGE_ATTACK_TACTICS) : FIELD_TACTICS;
  const beats = [], losesTo = [];
  for (const o of pool) {
    const e = tacticEdge(tacticId, o, sideKey, siege);
    if (e >= COUNTER) beats.push(o); else if (e <= -COUNTER) losesTo.push(o);
  }
  return { beats, losesTo };
}

// ---------------------------------------------------------------------------------------------
// Normalisation
function normStack(t, i, key, seen) {
  t = t || {};
  const cls = CLASSES[t.cls] ? t.cls : (t.mounted ? 'cav' : 'inf');
  let id = String(t.id ?? `${key}_${i}`);
  while (seen.has(id)) id += '_';
  seen.add(id);
  const count = Math.max(0, Math.floor(num(t.count, 0)));
  const wounded = clamp(Math.floor(num(t.wounded, 0)), 0, count);
  const tier = clamp(Math.round(num(t.tier, 1)), 1, 6);
  return {
    id, srcId: t.id ?? id, name: String(t.name ?? CLASSES[cls].name), tier, cls,
    mounted: typeof t.mounted === 'boolean' ? t.mounted : CLASSES[cls].mounted,
    hp: Math.max(1, num(t.hp, 30 + tier * 12)), atk: Math.max(0, num(t.atk, 4 + tier * 4)), def: Math.max(0, num(t.def, 3 + tier * 4)),
    rng: Math.max(0, num(t.rng, 0)), spd: Math.max(0, num(t.spd, CLASSES[cls].mounted ? 8 : 4)),
    culture: t.culture ?? null,
    count0: count, wounded0: wounded, fit0: count - wounded, fit: count - wounded,
    killed: 0, wounded: 0, captured: 0, dealt: 0, phases: 0,
  };
}
function normSide(s, key) {
  s = s || {};
  const L = s.leader || {};
  const seen = new Set();
  const troops = (Array.isArray(s.troops) ? s.troops : []).filter(Boolean).map((t, i) => normStack(t, i, key, seen));
  const fit0 = troops.reduce((a, t) => a + t.fit, 0);
  return {
    key, name: String(s.name ?? (key === 'attacker' ? 'Saldıranlar' : 'Savunanlar')),
    color: typeof s.color === 'string' ? s.color : (key === 'attacker' ? '#7a1f1f' : '#2e4a6b'),
    isPlayer: !!s.isPlayer,
    taken: clamp(num(s.taken, 1), 0.3, 3),
    powerMul: clamp(num(s.powerMul, 1), 0.5, 2.5),
    clsPower: s.clsPower && typeof s.clsPower === 'object' ? { ...s.clsPower } : {},
    woundRateBonus: clamp(num(s.woundRateBonus, 0), 0, 0.25),
    leader: { name: String(L.name ?? 'Kumandan'), tactics: clamp(num(L.tactics, 0), 0, 300), leadership: clamp(num(L.leadership, 0), 0, 300) },
    heroes: (Array.isArray(s.heroes) ? s.heroes : []).filter(Boolean).map((h, i) => ({
      id: String(h.id ?? `${key}_hero_${i}`), name: String(h.name ?? 'Yiğit'), power: Math.max(0, num(h.power, 20)),
      hp0: clamp(num(h.hp, 100), 0, 100), hp: clamp(num(h.hp, 100), 0, 100),
    })),
    troops, fit0, men0: troops.reduce((a, t) => a + t.count0, 0),
    morale0: clamp(num(s.morale, 70), 0, 100), morale: clamp(num(s.morale, 70), 0, 100),
    lastTactic: null,
  };
}

// ---------------------------------------------------------------------------------------------
// Per-man numbers
const tierMul = t => 0.75 + 0.25 * t;
function offPerMan(s) { return (1 + s.atk / 10) * tierMul(s.tier); }
function rangedPerMan(s) {
  if (!RANGED_CLS.has(s.cls) && !(s.cls === 'shield' && s.rng > 0)) return 0;
  const r = s.rng > 0 ? s.rng : s.atk * 0.8;
  return (1 + r / 10) * tierMul(s.tier);
}
function toughPerMan(s) { return (1 + s.def / 10) * (0.6 + s.hp / 100) * (0.85 + 0.15 * s.tier) * CLASSES[s.cls].guard; }
function stackValue(s) {
  const o = offPerMan(s) * CLASSES[s.cls].melee + rangedPerMan(s) * CLASSES[s.cls].ranged * 0.9;
  return Math.sqrt(Math.max(0.01, o) * toughPerMan(s));
}

/** Current fighting strength of a side (heroes included). */
export function sideStrength(battle, sideKey) {
  const S = battle.sides[sideKey];
  let v = 0;
  for (const s of S.troops) v += s.fit * stackValue(s);
  for (const h of S.heroes) if (h.hp > 15) v += h.power * 0.12 * (h.hp / 100);
  return v;
}
function startStrength(S) {
  let v = 0;
  for (const s of S.troops) v += s.fit0 * stackValue(s);
  for (const h of S.heroes) v += h.power * 0.12 * (h.hp0 / 100);
  return v;
}
function fitTotal(S) { let n = 0; for (const s of S.troops) n += s.fit; return n; }
function fitHeroes(S) { let n = 0; for (const h of S.heroes) if (h.hp > 15) n++; return n; }
function fitFighters(S) { return fitTotal(S) + fitHeroes(S); }
function composition(S) {
  const c = { inf: 0, spear: 0, shield: 0, ranged: 0, cav: 0, harc: 0, mounted: 0, rangedAll: 0, total: 0 };
  for (const s of S.troops) {
    if (s.fit <= 0) continue;
    c[CLASSES[s.cls].cat] += s.fit; c.total += s.fit;
    if (s.mounted) c.mounted += s.fit;
    if (RANGED_CLS.has(s.cls)) c.rangedAll += s.fit;
  }
  return c;
}

// ---------------------------------------------------------------------------------------------
export function createBattle(setup) {
  setup = setup || {};
  const seed = (num(setup.seed, 1) >>> 0) || 1;
  const terrain = TERRAIN[setup.terrain] ? setup.terrain : 'plains';
  const weather = WEATHER[setup.weather] ? setup.weather : 'clear';
  const timeOfDay = solarHour(setup.timeOfDay);
  let siege = null;
  if (setup.siege) {
    const sg = setup.siege, en = sg.engines || {};
    siege = {
      wallLevel: clamp(Math.round(num(sg.wallLevel, 1)), 1, 3),
      wallHp: clamp(num(sg.wallHp, 1), 0, 1), wallHp0: clamp(num(sg.wallHp, 1), 0, 1),
      gateHp: 1, gateBroken: false,
      engines: {
        ladders: Math.max(0, Math.floor(num(en.ladders, 0))), ram: !!en.ram,
        towers: Math.max(0, Math.floor(num(en.towers, 0))), trebuchets: Math.max(0, Math.floor(num(en.trebuchets, 0))),
      },
      engines0: null, towerProgress: [], defenderAdvantage: Math.max(0, num(sg.defenderAdvantage, 0)),
    };
    siege.engines0 = { ...siege.engines };
    siege.towerProgress = Array.from({ length: siege.engines.towers }, () => 0);
  }
  const b = {
    v: 1, seed, terrain, weather, timeOfDay, siege,
    ...(setup.daylight ? {daylight:{rise:setup.daylight.rise,set:setup.daylight.set}} : {}),
    phase: 0, maxPhases: siege ? 9 : 6, over: false, winner: null, endReason: null, decisive: false,
    sides: { attacker: normSide(setup.attacker, 'attacker'), defender: normSide(setup.defender, 'defender') },
    log: [], history: [],
  };
  b.sides.attacker.str0 = startStrength(b.sides.attacker);
  b.sides.defender.str0 = startStrength(b.sides.defender);
  b.log.push(openingLine(b));
  // An empty side cannot fight (solo fit heroes can still fight).
  for (const k of SIDES) {
    if (fitFighters(b.sides[k]) <= 0) {
      b.over = true; b.winner = fitFighters(b.sides[other(k)]) > 0 ? other(k) : null; b.endReason = 'empty';
      b.log.push(Tt('{p1} savaşacak asker bulamadı.', { p1: b.sides[k].name }));
      break;
    }
  }
  return b;
}

// ---------------------------------------------------------------------------------------------
// Tactic availability
function tacticPool(battle, sideKey) {
  if (!battle.siege) return FIELD_TACTICS;
  return sideKey === 'attacker' ? SIEGE_ATTACK_TACTICS : SIEGE_DEFEND_TACTICS;
}
function checkReq(battle, sideKey, id) {
  const S = battle.sides[sideKey], t = TACTICS[id], r = t.req;
  const c = composition(S);
  if (c.total + fitHeroes(S) <= 0) return Tt('Savaşacak asker kalmadı');
  if (!r) return null;
  // Two small bands need an answer to Shield Wall before either can field
  // archers. Eight can split into two wings against at most sixteen foes.
  if (r.minMen) {
    const need = id === 'flank' ? clamp(Math.ceil(fitTotal(battle.sides[other(sideKey)]) / 2), 8, r.minMen) : r.minMen;
    if (c.total < need) return Tt('En az {p1} savaşçı gerekir', { p1: need });
  }
  if (r.ranged && c.rangedAll < Math.max(5, c.total * r.ranged)) return Tt('Yeterli okçu yok');
  if (r.mounted && c.mounted < Math.max(5, c.total * r.mounted)) return Tt('Yeterli atlı yok');
  if (r.feint && !(c.mounted + c.ranged * 0.5 >= Math.max(5, c.total * 0.15) || S.leader.tactics >= 75)) return Tt('Atlı birlik ya da usta bir kumandan gerekir');
  const sg = battle.siege;
  if (r.trebuchets && !(sg && sg.engines.trebuchets > 0)) return Tt('Mancınık yok');
  if (r.trebuchets && sg.wallHp <= 0.02) return Tt('Surlar zaten yıkık');
  if (r.ram && !(sg && sg.engines.ram)) return Tt('Koç yok');
  if (r.ram && sg.gateBroken) return Tt('Kapı zaten kırıldı');
  return null;
}
// Derive readiness from the last resolved order, never a highlighted card.
// Recheck numbers after casualties. Small companies can still counterattack.
export function preparedTactic(battle, sideKey, from = battle.sides[sideKey].lastTactic) {
  if (battle.siege || battle.over || !FIELD_TACTICS.includes(from)) return null;
  const next = FOLLOW_UP[from];
  if (!checkReq(battle, sideKey, next)) return next;
  return !checkReq(battle, sideKey, 'charge') ? 'charge' : null;
}
/** List legal and unavailable cards with their current and next-phase opportunities. */
export function availableTactics(battle, sideKey) {
  const siege = !!battle.siege;
  const ready = preparedTactic(battle, sideKey);
  return tacticPool(battle, sideKey).map(id => {
    const reason = checkReq(battle, sideKey, id);
    const m = tacticMatchups(id, sideKey, siege);
    const t = TACTICS[id];
    const prepares = reason || battle.phase + 1 >= battle.maxPhases ? null : preparedTactic(battle, sideKey, id);
    return { id, name: t.name, desc: t.desc, icon: t.icon, available: !reason, reason, beats: m.beats, losesTo: m.losesTo,
      prepared: id === ready, prepares };
  });
}
function fallbackTactic(battle, sideKey) {
  if (!battle.siege) return 'charge';
  return sideKey === 'attacker' ? 'assault' : 'man_walls';
}
function validTactic(battle, sideKey, id) {
  if (TACTICS[id] && tacticPool(battle, sideKey).includes(id) && !checkReq(battle, sideKey, id)) return id;
  return aiChooseTactic(battle, sideKey);
}

// ---------------------------------------------------------------------------------------------
// AI
function prefScore(battle, sideKey, id) {
  const S = battle.sides[sideKey], E = battle.sides[other(sideKey)];
  const c = composition(S), ce = composition(E);
  const tot = Math.max(1, c.total), etot = Math.max(1, ce.total);
  const ratio = (sideStrength(battle, sideKey) + 0.01) / (sideStrength(battle, other(sideKey)) + 0.01);
  const lr = clamp(Math.log(ratio), -1.5, 1.5);
  const terr = TERRAIN[battle.terrain], w = WEATHER[battle.weather], night = nightLevel(battle.timeOfDay, battle.daylight);
  const rf = c.rangedAll / tot, mf = c.mounted / tot, shf = (c.shield + c.spear) / tot;
  const eRanged = ce.rangedAll / etot, eMounted = ce.mounted / etot;
  const skill = S.leader.tactics / 300;
  const sg = battle.siege;
  switch (id) {
    case 'charge': return 0.1 + lr * 0.35 + (c.inf + c.shield) / tot * 0.15 + eRanged * 0.2;
    case 'hold': return 0.05 - lr * 0.25 + shf * 0.45 + (sideKey === 'defender' ? (terr.defBonus - 1) * 2 : 0) + eMounted * 0.2;
    case 'flank': return 0.05 + lr * 0.25 + mf * 0.15 + night * 0.08 + (1 - w.vis) * 0.2;
    case 'volley': return -0.15 + rf * 1.3 * (w.bow * 0.7 + 0.3) * (1 - night * 0.4) * terr.ranged - eMounted * 0.25;
    case 'cavalry': return -0.15 + mf * 1.2 * terr.mounted + eRanged * 0.35 - (ce.spear / etot) * 0.4;
    case 'feint': return -0.1 + skill * 0.35 + mf * 0.2 + night * 0.08;
    case 'assault': {
      const ready = sg.gateBroken ? 0.5 : 0, towers = sg.towerProgress.filter(p => p >= 1).length * 0.12;
      return 0.05 + lr * 0.25 + ready + towers + (1 - sg.wallHp) * 0.5 + Math.min(0.2, sg.engines.ladders * 0.02) + battle.phase * 0.05;
    }
    case 'bombard': return 0.1 + sg.wallHp * 0.3 + Math.min(0.3, sg.engines.trebuchets * 0.08) - battle.phase * 0.08;
    case 'gate': return 0.3 + (1 - sg.gateHp) * 0.5 - battle.phase * 0.01;
    case 'man_walls': return 0.35 - lr * 0.1;
    case 'sally': {
      const eng = (sg.engines.ram ? 0.12 : 0) + sg.engines.towers * 0.06 + sg.engines.trebuchets * 0.05;
      return -0.25 + lr * 0.45 + eng;
    }
  }
  return 0;
}
// A scout report is available only to the player's adviser. Autonomous
// commanders see past orders and formation opportunities on both sides.
export function aiChooseTactic(battle, sideKey, report = null) {
  sideKey = sideKey === 'defender' ? 'defender' : 'attacker';
  const siege = !!battle.siege;
  const mine = tacticPool(battle, sideKey).filter(id => !checkReq(battle, sideKey, id));
  if (!mine.length) return fallbackTactic(battle, sideKey);
  const foeKey = other(sideKey);
  const theirs = tacticPool(battle, foeKey).filter(id => !checkReq(battle, foeKey, id));
  const ready = preparedTactic(battle, sideKey), foeReady = preparedTactic(battle, foeKey);
  const skill = battle.sides[sideKey].leader.tactics / 300;
  const seen = battle.sides[foeKey].lastTactic;
  const repeated = seen && battle.history.at(-2)?.tactics[foeKey] === seen;
  const scouted = !siege && battle.sides[sideKey].isPlayer && theirs.includes(report);
  // The opponent may exploit readiness or repeat a favourite play. Neither
  // overrides the conditions on the field, and both can be used as bait.
  let tot = 0;
  const pred = theirs.map(id => {
    let score = prefScore(battle, foeKey, id);
    if (id === foeReady) score += 0.12 + 0.08 * skill;
    if (!siege && repeated && id === seen) score += 0.3 + 0.2 * skill;
    const w = scouted ? Number(id === report) : Math.exp(score * 4);
    tot += w;
    return [id, w];
  });
  const r = new RNG(hash(battle.seed, battle.phase + 1, sideKey === 'attacker' ? 11 : 23, 0xA1));
  let best = mine[0], bestV = -Infinity;
  for (const id of mine) {
    let v = prefScore(battle, sideKey, id);
    for (const [o, w] of pred) {
      const edge = tacticEdge(id, o, sideKey, siege);
      let utility = edge * (0.8 + skill * 1.2);
      if (id === ready && edge > -COUNTER) utility += PREPARED_ATTACK * 1.75;
      if (o === foeReady && edge >= COUNTER) utility += PREPARED_ATTACK;
      v += (w / (tot || 1)) * utility;
    }
    v += (r.next() - 0.5) * (0.35 - 0.25 * skill);
    if (battle.sides[sideKey].lastTactic === id) v -= 0.04; // a little variety
    if (v > bestV) { bestV = v; best = id; }
  }
  return best;
}

// ---------------------------------------------------------------------------------------------
// Phase resolution
const KM = 0.085, KR = 0.06;
const ORD = ['Birinci', 'İkinci', 'Üçüncü', 'Dördüncü', 'Beşinci', 'Altıncı', 'Yedinci', 'Sekizinci', 'Dokuzuncu', 'Onuncu', 'On birinci', 'On ikinci'];

function modOf(table, cls) { return table && (table[cls] ?? table['*'] ?? 1) || 1; }

function siegeAccess(sg, tA) {
  if (!sg) return 1;
  let a = 0.08;
  if (tA === 'assault') {
    a += Math.min(0.64, sg.engines.ladders * 0.10);
    a += sg.towerProgress.filter(p => p >= 1).length * 0.18;
  } else if (tA === 'gate') a += 0.04;
  else if (tA === 'bombard') a = 0.02;
  else if (tA === 'volley') a = 0.04;
  if (sg.gateBroken) a += tA === 'bombard' ? 0.1 : 0.45;
  if (sg.wallHp < 0.35) a += (0.35 - sg.wallHp) * 1.2 * (tA === 'assault' ? 1 : 0.4);
  return clamp(a, 0.02, 1);
}

export function runPhase(battle, attackerTactic, defenderTactic) {
  const empty = { events: [], casualties: { attacker: {}, defender: {} }, moraleDelta: { attacker: 0, defender: 0 }, log: [], over: true, winner: battle.winner };
  if (!battle || battle.over) return empty;
  const A = battle.sides.attacker, D = battle.sides.defender;
  const tac = { attacker: validTactic(battle, 'attacker', attackerTactic), defender: validTactic(battle, 'defender', defenderTactic) };
  const ph = battle.phase + 1;
  const rng = new RNG(hash(battle.seed, ph, TACTIC_IDS.indexOf(tac.attacker) + 1, TACTIC_IDS.indexOf(tac.defender) + 1));
  const sg = battle.siege;
  const terr = TERRAIN[battle.terrain], wx = WEATHER[battle.weather], night = nightLevel(battle.timeOfDay, battle.daylight);
  const events = [], log = [];
  const ev = (t, type, o = {}) => { events.push({ t: clamp(t, 0, 1), type, ...o }); };

  // ---- tactical edge
  let e = tacticEdge(tac.attacker, tac.defender, 'attacker', !!sg);
  const sk = { attacker: A.leader.tactics / 300, defender: D.leader.tactics / 300 };
  const stealthy = id => id === 'flank' || id === 'feint';
  const conceal = Math.max(night, 1 - wx.vis);
  if (stealthy(tac.attacker)) e += 0.08 * conceal;
  if (stealthy(tac.defender)) e -= 0.08 * conceal;
  let adv = e > 0 ? e * (0.6 + 0.8 * sk.attacker) : e * (0.6 + 0.8 * sk.defender);
  adv += (sk.attacker - sk.defender) * 0.12;
  adv = clamp(adv, -0.6, 0.6);
  const outMul = { attacker: 1 + Math.max(0, adv) - Math.max(0, -adv) * 0.35, defender: 1 + Math.max(0, -adv) - Math.max(0, adv) * 0.35 };
  // A strong counter on the card breaks preparation before terrain and
  // command modifiers. Opposing prepared orders can both succeed.
  const preparations = {};
  for (const k of SIDES) {
    if (preparedTactic(battle, k) !== tac[k]) continue;
    const broken = tacticEdge(tac[k], tac[other(k)]) <= -COUNTER;
    preparations[k] = broken ? 'broken' : 'used';
    if (!broken) outMul[k] *= 1 + PREPARED_ATTACK;
  }
  const luck = {};
  for (const k of SIDES) luck[k] = clamp(rng.gauss(1, 0.1 - 0.05 * sk[k]), 0.75, 1.25);
  const intensity = ((TACTICS[tac.attacker].tempo + TACTICS[tac.defender].tempo) / 2) * terr.tempo * wx.tempo;

  // ---- siege precomputation
  const access = siegeAccess(sg, tac.attacker);
  const W = sg ? sg.wallLevel * sg.wallHp : 0;
  const wallCover = sg ? (tac.defender === 'sally' ? 0.25 : 1) : 0;

  // ---- per side setup
  const comp = { attacker: composition(A), defender: composition(D) };
  const fitStart = { attacker: comp.attacker.total, defender: comp.defender.total };
  const scale = {};
  for (const k of SIDES) {
    const N = fitStart[k], Ne = fitStart[other(k)];
    let front = Math.max(30, Ne * 1.25 * terr.frontage * (tac[k] === 'flank' ? 1.35 : 1) * (tac[other(k)] === 'hold' ? 0.9 : 1));
    if (sg && k === 'attacker' && tac.defender !== 'sally') front = Math.max(20, front * (0.5 + access));
    const eff = N <= front ? N : front + (N - front) * 0.3;
    scale[k] = N > 0 ? eff / N : 0;
  }

  // losses[side][stackId] = {r, m, p}  (ranged / melee / pursuit floats)
  const loss = { attacker: {}, defender: {} };
  const contrib = { attacker: {}, defender: {} }; // dealer -> raw casualties inflicted (tier-weighted)
  const mainTarget = { attacker: {}, defender: {} }; // stackId -> {id, v, kind}
  for (const k of SIDES) for (const s of battle.sides[k].troops) { loss[k][s.id] = { r: 0, m: 0, p: 0 }; contrib[k][s.id] = 0; }

  const tough = {};
  for (const k of SIDES) for (const s of battle.sides[k].troops) {
    let tg = toughPerMan(s);
    if (k === 'defender') tg *= terr.defBonus;
    if (terr.heavy && (s.cls === 'hcav' || s.cls === 'shield')) tg *= terr.heavy;
    tough[k + ':' + s.id] = tg;
  }

  function deliver(fromKey, dealer, power, kind, prefTable, matchFn) {
    const toKey = other(fromKey), Tgt = battle.sides[toKey];
    let tw = 0;
    const ws = [];
    for (const s of Tgt.troops) {
      if (s.fit <= 0) { ws.push(0); continue; }
      const cat = CLASSES[s.cls].cat;
      let w = s.fit * (prefTable[cat] ?? 1);
      if (kind === 'melee' && tac[fromKey] === 'flank' && cat === 'ranged') w *= 2.2;
      ws.push(w); tw += w;
    }
    if (tw <= 0) return;
    let best = null;
    Tgt.troops.forEach((s, j) => {
      if (!ws[j]) return;
      let dmg = power * (ws[j] / tw) * matchFn(s);
      // receiving-side modifiers
      dmg *= modOf(TACTICS[tac[toKey]].mods.taken, s.cls);
      dmg *= Tgt.taken ?? 1; // difficulty: how hard the blows land on the player's men
      if (sg && toKey === 'defender') {
        const cover = kind === 'ranged' ? (1 + 0.55 * W * wallCover) : (1 + 0.22 * W * wallCover * (1 - access * 0.6));
        dmg /= cover * (1 + sg.defenderAdvantage * wallCover);
      }
      const cas = dmg / tough[toKey + ':' + s.id];
      if (!(cas > 0)) return;
      loss[toKey][s.id][kind === 'ranged' ? 'r' : 'm'] += cas;
      if (dealer) {
        contrib[fromKey][dealer.id] += cas * (0.5 + s.tier * 0.5);
        if (!best || cas > best.v) best = { id: s.id, v: cas, kind };
      }
    });
    if (dealer && best) {
      const prev = mainTarget[fromKey][dealer.id];
      if (!prev || best.v > prev.v || (kind === 'melee' && prev.kind === 'ranged' && best.v > prev.v * 0.5)) mainTarget[fromKey][dealer.id] = best;
    }
  }

  const soloHeroDmg = { attacker: 0, defender: 0 };
  for (const k of SIDES) {
    const S = battle.sides[k], Ek = other(k), Tm = TACTICS[tac[k]].mods;
    const morMul = 0.65 + 0.35 * S.morale / 100;
    const common = outMul[k] * luck[k] * morMul * intensity * (S.powerMul || 1);
    const foeHasTroops = fitStart[Ek] > 0;
    for (const s of S.troops) {
      if (s.fit <= 0) continue;
      s.phases++;
      const c = CLASSES[s.cls];
      const clsMul = 1 + (S.clsPower?.[s.cls] || 0);
      const n = s.fit * scale[k];
      // missile fire (shield units with thrown weapons like pila/throwing axes hurl in opening phases)
      const rp = (s.cls === 'shield' && ph > 2) ? 0 : rangedPerMan(s);
      if (rp > 0) {
        let rm = c.ranged * modOf(Tm.ranged, s.cls) * terr.ranged * (1 - 0.4 * night);
        rm *= s.cls === 'xbow' ? wx.xbow : wx.bow;
        if (k === 'defender') rm *= terr.defRanged;
        if (sg && k === 'defender') rm *= 1 + 0.15 * W * wallCover;
        if (s.cls === 'harc') rm *= terr.harc * (sg ? 0.6 : 1);
        const power = n * rp * rm * common * clsMul * KR;
        const pierce = c.pierce || 1;
        const harcOpen = s.cls === 'harc' ? (terr.open ? 1.35 : 0.85) : 1;
        if (foeHasTroops) {
          deliver(k, s, power, 'ranged', PREF_RANGED, t => {
            let at = CLASSES[t.cls].arrowTaken;
            if (pierce > 1 && at < 1) at = Math.min(1, at * pierce);
            if (s.cls === 'harc' && FOOT_LINE.has(t.cls)) at *= harcOpen;
            return at;
          });
        } else soloHeroDmg[Ek] += power;
      }
      // melee
      let mm = c.melee * modOf(Tm.melee, s.cls);
      if (s.mounted) mm *= terr.mounted * wx.mounted * (sg ? 0.55 : 1);
      if (sg && k === 'attacker' && tac.defender !== 'sally') mm *= access <= 0.15 ? (0.2 + 0.8 * access) : (0.35 + 0.85 * access);
      if (sg && k === 'defender' && tac.defender !== 'sally') mm *= Math.max(access, 0.25) * 1.1;
      if (k === 'attacker' && battle.terrain === 'hills' && tac.attacker === 'charge') mm *= 0.9;
      const power = n * offPerMan(s) * mm * common * clsMul * KM;
      if (power > 0) {
        const pref = s.mounted && s.cls !== 'harc' ? PREF_CAV : PREF_FOOT;
        if (foeHasTroops) deliver(k, s, power, 'melee', pref, t => MATCH[s.cls][CLASSES[t.cls].cat]);
        else soloHeroDmg[Ek] += power;
      }
    }
    // heroes fight at the front
    let hp = 0;
    for (const h of S.heroes) if (h.hp > 15) hp += h.power * (h.hp / 100);
    if (hp > 0) {
      let hm = modOf(Tm.melee, 'inf');
      if (sg && k === 'attacker' && tac.defender !== 'sally') hm *= Math.max(access, 0.3);
      const hPow = hp * 0.09 * hm * common;
      if (foeHasTroops) deliver(k, null, hPow, 'melee', PREF_FOOT, () => 1);
      else soloHeroDmg[Ek] += hPow;
    }
  }

  // ---- siege machinery
  const siegeNotes = [];
  if (sg) {
    const aPow = sideStrength(battle, 'attacker'), dPow = sideStrength(battle, 'defender');
    if (tac.attacker === 'bombard' && sg.engines.trebuchets > 0) {
      const shots = Math.min(6, sg.engines.trebuchets * 2);
      let dmgWall = 0;
      for (let i = 0; i < shots; i++) {
        const hit = rng.chance(0.65);
        const d = hit ? (0.11 / Math.sqrt(sg.wallLevel)) * rng.float(0.6, 1.3) * (tac.defender === 'sally' ? 0.6 : 1) : 0;
        dmgWall += d;
        ev(0.08 + i * (0.6 / shots) + rng.float(0, 0.05), 'bombard', { side: 'attacker', target: hit ? 'wall' : 'miss', index: i % Math.max(1, sg.engines.trebuchets) });
      }
      sg.wallHp = clamp(sg.wallHp - dmgWall, 0, 1);
      // stones crush men on the walls
      const crush = sg.engines.trebuchets * 2.2 * (tac.defender === 'man_walls' ? 1.6 : tac.defender === 'sally' ? 0.3 : 1) * luck.attacker;
      for (const s of D.troops) if (s.fit > 0) loss.defender[s.id].r += crush * (s.fit / Math.max(1, fitStart.defender));
      siegeNotes.push(Tt('Mancınık taşları burçları sarstı; surların {p1} hissesi ayakta kaldı.', { p1: Math.round(sg.wallHp * 100) }));
      if (sg.wallHp < 0.35 && sg.wallHp + dmgWall >= 0.35) { ev(0.75, 'breach', { side: 'attacker', kind: 'wall' }); siegeNotes.push(Tt('Surda bir gedik açıldı!')); }
    }
    if (tac.attacker === 'gate' && sg.engines.ram && !sg.gateBroken) {
      const blows = 5;
      let d = 0.42 * luck.attacker * (tac.defender === 'man_walls' ? 0.8 : 1) * (tac.defender === 'sally' ? 0.35 : 1) / (0.6 + sg.wallLevel * 0.4);
      for (let i = 0; i < blows; i++) {
        const g = clamp(sg.gateHp - d * (i + 1) / blows, 0, 1);
        ev(0.3 + i * 0.1, 'ram', { side: 'attacker', gateHp: g });
      }
      sg.gateHp = clamp(sg.gateHp - d, 0, 1);
      if (sg.gateHp <= 0.001) { sg.gateBroken = true; sg.gateHp = 0; ev(0.82, 'breach', { side: 'attacker', kind: 'gate' }); siegeNotes.push(Tt('Koçun son darbesiyle kapı kanatları parçalandı!')); }
      else siegeNotes.push(Tt('Koç kapıyı dövdü; kapı {p1} hisse dayanıyor.', { p1: Math.round(sg.gateHp * 100) }));
      // fire arrows from the walls can set the ram alight
      if (tac.defender === 'volley' || tac.defender === 'man_walls') {
        const p = (tac.defender === 'volley' ? 0.22 : 0.1) * (battle.weather === 'rain' ? 0.4 : 1);
        if (!sg.gateBroken && rng.chance(p)) { sg.engines.ram = false; ev(0.7, 'engine_burned', { side: 'attacker', engine: 'ram' }); siegeNotes.push(Tt('Burçlardan atılan ateşli oklar koçu tutuşturdu.')); }
      }
    }
    if (tac.attacker === 'assault') {
      if (sg.engines.ladders > 0) ev(0.22, 'ladders', { side: 'attacker', count: sg.engines.ladders });
      sg.towerProgress = sg.towerProgress.map((p, i) => {
        const np = Math.min(1, p + 0.55 * terr.tempo);
        ev(0.15 + i * 0.05, 'tower', { side: 'attacker', index: i, from: p, progress: np });
        return np;
      });
      if (tac.defender === 'man_walls' && sg.engines.ladders > 0) {
        const lost = Math.min(Math.max(0, sg.engines.ladders - 2), Math.floor(sg.engines.ladders * rng.float(0.05, 0.18)));
        if (lost > 0) { sg.engines.ladders -= lost; ev(0.6, 'engine_burned', { side: 'attacker', engine: 'ladder', count: lost }); siegeNotes.push(Tt('Savunucular {p1} merdiveni surlardan itip devirdi.', { p1: lost })); }
      }
    }
    if (tac.defender === 'sally') {
      ev(0.12, 'sally', { side: 'defender' });
      const p = clamp(0.2 + 0.45 * dPow / (aPow + dPow + 0.01), 0.1, 0.7) * (tac.attacker === 'bombard' ? 1.3 : 1);
      if (sg.engines.ram && rng.chance(p)) { sg.engines.ram = false; ev(0.55, 'engine_burned', { side: 'attacker', engine: 'ram' }); siegeNotes.push(Tt('Huruç edenler koçu ateşe verdi.')); }
      if (sg.engines.towers > 0 && rng.chance(p * 0.7)) {
        sg.engines.towers--; sg.towerProgress.pop(); ev(0.62, 'engine_burned', { side: 'attacker', engine: 'tower' }); siegeNotes.push(Tt('Bir kuşatma kulesi alevler içinde çöktü.'));
      }
      if (sg.engines.trebuchets > 0 && rng.chance(p * 0.5)) {
        sg.engines.trebuchets--; ev(0.68, 'engine_burned', { side: 'attacker', engine: 'trebuchet' }); siegeNotes.push(Tt('Bir mancınığın halatları kesildi, kolu kırıldı.'));
      }
      if (sg.engines.ladders > 0) sg.engines.ladders = Math.floor(sg.engines.ladders * 0.75);
    }
  }

  // ---- hero duel
  let duel = null;
  {
    const ha = A.heroes.filter(h => h.hp > 25), hd = D.heroes.filter(h => h.hp > 25);
    const meleeHeavy = t => t === 'charge' || t === 'flank' || t === 'assault' || t === 'sally' || t === 'cavalry';
    const pDuel = (meleeHeavy(tac.attacker) || meleeHeavy(tac.defender)) ? 0.45 : 0.2;
    if (ha.length && hd.length && (!sg || access > 0.2 || tac.defender === 'sally') && rng.chance(pDuel)) {
      const pick = arr => arr.reduce((a, h) => (h.power * h.hp > a.power * a.hp ? h : a), arr[0]);
      const x = pick(ha), y = pick(hd);
      const px = x.power * x.hp + 1, py = y.power * y.hp + 1;
      const win = rng.chance(px / (px + py)) ? 'attacker' : 'defender';
      duel = { a: x, d: y, winner: win };
      const loser = win === 'attacker' ? y : x, winner = win === 'attacker' ? x : y;
      const lossL = Math.round(rng.float(25, 50)), lossW = Math.round(rng.float(0, 12));
      loser.hp = Math.max(0, loser.hp - lossL); winner.hp = Math.max(0, winner.hp - lossW);
      ev(0.55, 'duel', { attackerHero: { id: x.id, name: x.name }, defenderHero: { id: y.id, name: y.name }, winner: win });
    }
  }

  // ---- integer casualties (deterministic stochastic rounding)
  const cas = { attacker: {}, defender: {} };
  const woundBase = k => clamp((battle.sides[k].isPlayer ? 0.6 : 0.45) + (battle.sides[k].woundRateBonus || 0), 0.2, 0.8);
  const intLoss = {};
  for (const k of SIDES) {
    for (const s of battle.sides[k].troops) {
      const L = loss[k][s.id];
      let f = L.r + L.m;
      if (!(f > 0) || s.fit <= 0) { intLoss[k + ':' + s.id] = { r: 0, m: 0 }; continue; }
      f = Math.min(f, s.fit * 0.65);
      let n = Math.floor(f); if (rng.chance(f - n)) n++;
      n = Math.min(n, s.fit);
      const rShare = (L.r + L.m) > 0 ? L.r / (L.r + L.m) : 0;
      const nr = Math.round(n * rShare);
      intLoss[k + ':' + s.id] = { r: nr, m: n - nr };
    }
  }
  function apply(k, s, n, heavy) {
    n = Math.min(n, s.fit);
    if (n <= 0) return { killed: 0, wounded: 0 };
    let wr = woundBase(k);
    if (heavy || n > s.fit * 0.4) wr = Math.min(wr, 0.35);
    const wf = n * wr;
    let w = Math.floor(wf); if (rng.chance(wf - w)) w++;
    const kld = n - w;
    s.fit -= n; s.killed += kld; s.wounded += w;
    const c = cas[k][s.id] || (cas[k][s.id] = { killed: 0, wounded: 0 });
    c.killed += kld; c.wounded += w;
    return { killed: kld, wounded: w };
  }

  // timeline helpers
  const volleyTimes = { attacker: {}, defender: {} };
  // deployment / horns
  ev(0, 'phase_start', { phase: ph, tactics: { ...tac } });
  ev(0.01, 'horn', { side: 'attacker' }); ev(0.04, 'horn', { side: 'defender' });
  for (const k of SIDES) ev(0.02, 'deploy', { side: k, tactic: tac[k] });

  // movement events
  for (const k of SIDES) {
    const S = battle.sides[k], tk = tac[k];
    for (const s of S.troops) {
      if (s.fit <= 0) continue;
      const tgt = mainTarget[k][s.id] ? mainTarget[k][s.id].id : null;
      const ranged = RANGED_CLS.has(s.cls) && s.cls !== 'harc';
      let mode = 'hold', t0 = 0.1;
      const cavLike = s.mounted && s.cls !== 'harc';
      if (sg) {
        if (k === 'attacker') {
          if (tk === 'assault') mode = ranged ? 'screen' : 'engage';
          else if (tk === 'gate') mode = (s.cls === 'shield' || s.cls === 'inf') ? 'ram' : 'screen';
          else mode = 'hold';
        } else {
          mode = tk === 'sally' && !ranged ? 'engage' : 'walls';
        }
        t0 = 0.12;
      } else if (tk === 'charge') { mode = cavLike ? 'charge' : (ranged ? 'screen' : 'engage'); t0 = cavLike ? 0.18 : 0.1; }
      else if (tk === 'hold') { mode = cavLike ? 'reserve' : 'hold'; }
      else if (tk === 'flank') { mode = cavLike || s.cls === 'harc' ? 'wheel' : (ranged ? 'screen' : 'engage'); t0 = cavLike ? 0.12 : 0.22; }
      else if (tk === 'volley') { mode = ranged ? 'screen' : 'hold'; }
      else if (tk === 'cavalry') { mode = cavLike ? 'charge' : s.cls === 'harc' ? 'wheel' : 'hold'; t0 = 0.12; }
      else if (tk === 'feint') { mode = 'fallback'; t0 = 0.1; }
      if (s.cls === 'harc' && !sg && mode !== 'charge') mode = 'wheel';
      const wing = cavLike || s.cls === 'harc' ? (hashStr(s.id) & 1 ? 'left' : 'right') : 'center';
      ev(t0 + rng.float(0, 0.04), mode === 'charge' ? 'charge' : 'advance', { side: k, stackId: s.id, targetStackId: tgt, mode, wing });
      if (rangedPerMan(s) > 0) {
        const nV = tk === 'volley' ? 4 : tk === 'charge' || tk === 'assault' ? 1 : 2;
        const times = [];
        for (let i = 0; i < nV; i++) {
          const t = (tk === 'charge' ? 0.08 : 0.1) + i * (tk === 'volley' ? 0.15 : 0.18) + rng.float(0, 0.04);
          times.push(t);
          ev(t, 'volley', { side: k, stackId: s.id, targetStackId: tgt, arrows: clamp(Math.round(s.fit / 3), 3, 40), fire: !!sg && (k === 'defender' || tk === 'assault') && rng.chance(0.5) });
        }
        volleyTimes[k][s.id] = times;
      }
    }
    if (tk === 'feint') ev(0.42, 'feint_turn', { side: k });
  }

  // clashes
  const clashBase = (tac.attacker === 'charge' || tac.defender === 'charge') ? 0.38 : (tac.attacker === 'hold' && tac.defender === 'hold') ? 0.6 : 0.46;
  let maxM = 0;
  for (const k of SIDES) for (const s of battle.sides[k].troops) maxM = Math.max(maxM, loss[k][s.id].m);
  for (const k of SIDES) {
    for (const s of battle.sides[k].troops) {
      const mt = mainTarget[k][s.id];
      if (!mt || mt.kind !== 'melee') continue;
      const tgt = battle.sides[other(k)].troops.find(x => x.id === mt.id);
      const inten = clamp((loss[other(k)][mt.id].m + 0.01) / (maxM + 0.01), 0.1, 1);
      if (!tgt) continue;
      ev(clashBase + rng.float(0, 0.08) + (s.mounted ? -0.04 : 0.02), 'clash', { side: k, stackId: s.id, targetStackId: mt.id, intensity: Math.round(inten * 100) / 100 });
    }
  }

  // apply casualties and emit death events
  for (const k of SIDES) {
    for (const s of battle.sides[k].troops) {
      const il = intLoss[k + ':' + s.id];
      if (!il || (il.r + il.m) <= 0) continue;
      const vt = (volleyTimes[other(k)] && Object.values(volleyTimes[other(k)]).flat()) || [];
      // ranged deaths land just after enemy volleys
      if (il.r > 0) {
        const chunks = Math.max(1, Math.min(4, vt.length || 2));
        let left = il.r;
        for (let i = 0; i < chunks; i++) {
          const n = i === chunks - 1 ? left : Math.round(il.r / chunks);
          left -= n;
          if (n <= 0) continue;
          const tBase = vt.length ? vt[Math.min(vt.length - 1, Math.floor(i * vt.length / chunks))] + 0.09 : 0.2 + i * 0.1;
          const r = apply(k, s, n, false);
          if (r.killed + r.wounded) ev(tBase + rng.float(0, 0.04), 'death', { side: k, stackId: s.id, cause: 'ranged', ...r });
        }
      }
      if (il.m > 0) {
        const chunks = 4;
        let left = il.m;
        for (let i = 0; i < chunks; i++) {
          const n = i === chunks - 1 ? left : Math.round(il.m / chunks);
          left -= n;
          if (n <= 0) continue;
          const r = apply(k, s, n, false);
          if (r.killed + r.wounded) ev(clashBase + 0.06 + i * 0.1 + rng.float(0, 0.04), 'death', { side: k, stackId: s.id, cause: 'melee', ...r });
        }
      }
    }
  }
  // stacks credited for what they dealt
  for (const k of SIDES) for (const s of battle.sides[k].troops) s.dealt += contrib[k][s.id];

  // hero wounds from the general melee (or direct fire when fighting solo without troops)
  const lostNow = {};
  for (const k of SIDES) {
    let n = 0; for (const id in cas[k]) n += cas[k][id].killed + cas[k][id].wounded;
    lostNow[k] = n;
    const frac = fitStart[k] > 0 ? n / fitStart[k] : 0;
    const activeHeroes = battle.sides[k].heroes.filter(h => h.hp > 0);
    const directPerHero = (!fitStart[k] && activeHeroes.length && soloHeroDmg[k] > 0) ? soloHeroDmg[k] / activeHeroes.length : 0;
    for (const h of activeHeroes) {
      const l = fitStart[k] > 0
        ? Math.round(frac * 55 * rng.float(0.4, 1.4))
        : Math.max(1, Math.round(directPerHero * 3.5 * rng.float(0.7, 1.3) * (battle.sides[k].taken ?? 1)));
      h.hp = Math.max(0, h.hp - l);
    }
  }

  // ---- morale
  const moraleDelta = {};
  const strNow = { attacker: sideStrength(battle, 'attacker'), defender: sideStrength(battle, 'defender') };
  for (const k of SIDES) {
    const S = battle.sides[k], E = other(k);
    const lead = 1.25 - 0.55 * S.leader.leadership / 300;
    const lf = fitStart[k] > 0 ? lostNow[k] / fitStart[k] : 1;
    const inf = fitStart[E] > 0 ? lostNow[E] / fitStart[E] : 0;
    const myAdv = k === 'attacker' ? adv : -adv;
    let d = -lf * 100 * lead + inf * 32;
    const advW = sg ? 2.5 : 5;
    if (myAdv > 0.1) d += advW; else if (myAdv < -0.1) d -= advW * lead;
    if (night) d -= 2 * night * lead;
    const ratio = (strNow[k] + 0.01) / (strNow[E] + 0.01);
    if (ratio < 0.5) d -= (sg && k === 'defender' ? (ratio < 0.25 ? 5 : 2.5) : 5) * lead; else if (ratio > 2) d += 3;
    if (S.heroes.some(h => h.hp > 15)) d += 1;
    if (duel) d += duel.winner === k ? 7 : -8 * lead;
    if (sg && k === 'defender') {
      d *= d < 0 ? 0.6 : 1;
      if (events.some(x => x.type === 'breach')) d -= 10 * lead;
    }
    if (sg && k === 'attacker' && events.some(x => x.type === 'breach')) d += 8;
    if (sg && k === 'attacker' && events.some(x => x.type === 'engine_burned')) d -= 3 * lead;
    if (sg && k === 'attacker' && ph > 5) d -= 1.5 * lead;
    if (sg && k === 'defender' && tac.attacker === 'assault' && sg.towerProgress.some(p => p >= 1)) d -= 3 * lead; // enemy on the battlements
    if (sg && k === 'defender' && tac.attacker === 'assault' && sg.engines.ladders >= 4) d -= 4.5 * lead; // ladders swarming the wall
    d = Math.round(d * 10) / 10;
    const before = S.morale;
    S.morale = clamp(S.morale + d, 0, 100);
    moraleDelta[k] = Math.round((S.morale - before) * 10) / 10;
  }

  // ---- break check
  const broken = {};
  for (const k of SIDES) {
    const S = battle.sides[k];
    const ff = S.fit0 > 0 ? fitTotal(S) / S.fit0 : (fitHeroes(S) > 0 ? 1 : 0);
    const ratio = (strNow[k] + 0.01) / (strNow[other(k)] + 0.01);
    broken[k] = fitFighters(S) <= 0 || S.morale <= 12 || (S.fit0 > 0 && ff <= 0.12) || ratio < 0.1;
    // Behind intact walls a garrison does not simply run: the enemy must be inside first.
    if (sg && k === 'defender' && broken[k] && fitFighters(S) > 0) {
      const inside = sg.gateBroken || sg.wallHp < 0.35 || sg.towerProgress.some(p => p >= 1) || access >= 0.25 || sg.engines.ladders >= 4;
      if (!inside && ff > 0.12) { broken[k] = false; S.morale = Math.max(S.morale, 13); }
    }
    S.ff = ff;
  }
  let loser = null;
  if (broken.attacker && broken.defender) {
    const sc = k => battle.sides[k].morale / 100 + battle.sides[k].ff;
    loser = sc('attacker') < sc('defender') ? 'attacker' : 'defender';
  } else if (broken.attacker) loser = 'attacker';
  else if (broken.defender) loser = 'defender';

  battle.phase = ph;
  A.lastTactic = tac.attacker; D.lastTactic = tac.defender;

  // ---- chronicle
  const Sa = A.name, Sd = D.name;
  log.push(Tt('{p1} safhada {p2} {p3}; {p4} ise {p5}.', { p1: TXc(ORD[ph - 1] || ph + '.'), p2: Sa, p3: TXc(VERB[tac.attacker]), p4: Sd, p5: TXc(VERB[tac.defender]) }));
  for (const k of SIDES) if (preparations[k]) {
    const name = battle.sides[k].name, order = TXc(TACTICS[tac[k]].name);
    const answer = TXc(TACTICS[tac[other(k)]].name);
    const bonus = Math.round(PREPARED_ATTACK * 100);
    if (Tloc() === 'en-GB') log.push(preparations[k] === 'broken'
      ? `${name} — ${answer} disrupted the prepared order (${order}).`
      : `${name} — ${order} struck from a prepared position (+${bonus}% attack).`);
    else log.push(preparations[k] === 'broken'
      ? `${name} — ${answer}, hazırlanan hamleyi (${order}) bozdu.`
      : `${name} — ${order} hazırlığı sonuç verdi (saldırı +%${bonus}).`);
  }
  if (Math.abs(adv) >= 0.12) {
    const wk = adv > 0 ? 'attacker' : 'defender';
    const key = adv > 0 ? `${tac.attacker}>${tac.defender}` : `${tac.defender}>${tac.attacker}`;
    const fl = FLAVOR[key] || 'Tedbir onların lehine işledi.';
    log.push(Tt('{p1} düşmanın niyetini sezmişti. {p2}', { p1: battle.sides[wk].leader.name, p2: TXc(fl) }));
  }
  for (const n of siegeNotes) log.push(n);
  { const m = moment(battle, ph, tac, adv, cas, moraleDelta, night); if (m) log.push(m); }
  if (duel) {
    const w = duel.winner === 'attacker' ? duel.a : duel.d, l = duel.winner === 'attacker' ? duel.d : duel.a;
    log.push(Tt('{p1} ile {p2} safların önünde kılıç kılıca geldi; {p3} galip çıktı, {p4} kanlar içinde geri çekildi.', { p1: duel.a.name, p2: duel.d.name, p3: w.name, p4: l.name }));
  }
  const sum = k => { let kd = 0, wd = 0; for (const id in cas[k]) { kd += cas[k][id].killed; wd += cas[k][id].wounded; } return [kd, wd]; };
  {
    const [ka, wa] = sum('attacker'), [kd, wd] = sum('defender');
    if (ka + wa + kd + wd > 0) log.push(Tt('Bu çarpışmada {p1} {p2} ölü, {p3} yaralı; {p4} {p5} ölü, {p6} yaralı verdi.', { p1: Sa, p2: ka, p3: wa, p4: Sd, p5: kd, p6: wd }));
    else log.push(Tt('Saflar birbirini kolladı; kan dökülmedi.'));
  }
  for (const k of SIDES) if (moraleDelta[k] <= -12 && !(loser === k)) log.push(Tt('{p1} saflarında yüreklere korku düştü.', { p1: battle.sides[k].name }));

  // ---- endings
  if (loser) {
    const winner = other(loser), Lz = battle.sides[loser], Wn = battle.sides[winner];
    const wc = composition(Wn), lc = composition(Lz);
    const mf = wc.total ? wc.mounted / wc.total : 0, lmf = lc.total ? lc.mounted / lc.total : 0;
    let pfrac = clamp(0.05 + 0.28 * mf * (terr.mounted) - 0.12 * lmf, 0.03, 0.32);
    if (sg && loser === 'defender') pfrac = Math.max(pfrac, 0.25); // a fallen castle is a slaughter
    if (sg && loser === 'attacker') pfrac *= 0.5;
    let t = 0.86;
    for (const s of Lz.troops) {
      if (s.fit <= 0) continue;
      ev(t + rng.float(0, 0.04), 'rout', { side: loser, stackId: s.id });
      let n = s.fit * pfrac * (s.mounted ? 0.5 : 1);
      let ni = Math.floor(n); if (rng.chance(n - ni)) ni++;
      if (ni > 0) {
        const r = apply(loser, s, ni, true);
        if (r.killed + r.wounded) ev(0.9 + rng.float(0, 0.08), 'death', { side: loser, stackId: s.id, cause: 'pursuit', ...r });
      }
    }
    ev(0.95, 'cheer', { side: winner });
    battle.over = true; battle.winner = winner;
    battle.endReason = fitTotal(Lz) <= 0 ? 'annihilated' : 'rout';
    if (sg && winner === 'attacker') log.push(Tt('{p1} surları terk etti; kale {p2} eline geçti.', { p1: Lz.name, p2: Wn.name }));
    else if (sg) log.push(Tt('{p1} kuşatmayı kaldırıp perişan halde geri çekildi.', { p1: Lz.name }));
    else log.push(Tt('{p1} safları çözüldü; askerler canını kurtarmak için kaçışmaya başladı.', { p1: Lz.name }));
    log.push(Tt('Gün {p1} tarafının oldu.', { p1: Wn.name }));
  } else if (ph >= battle.maxPhases) {
    let winKey = 'defender';
    if (!sg) {
      const aRatio = strNow.attacker / Math.max(0.01, A.str0);
      const dRatio = strNow.defender / Math.max(0.01, D.str0);
      const aScore = aRatio * 0.65 + (A.morale / 100) * 0.35;
      const dScore = dRatio * 0.65 + (D.morale / 100) * 0.35;
      if (strNow.attacker > strNow.defender * 1.05 || aScore > dScore + 0.02) winKey = 'attacker';
    }
    const loseKey = other(winKey);
    ev(0.9, 'withdraw', { side: loseKey });
    ev(0.95, 'cheer', { side: winKey });
    battle.over = true; battle.winner = winKey; battle.endReason = 'timeout';
    log.push(sg ? Tt('Günler süren kuşatmadan sonra {p1} yorgun düştü ve çekildi; {p2} kaleyi korudu.', { p1: Sa, p2: Sd })
      : winKey === 'attacker'
        ? Tt('Akşam çökerken {p1} ağır kayıplarla meydandan çekildi; {p2} üstünlüğü elinde tuttu.', { p1: Sd, p2: Sa })
        : Tt('Akşam çökerken {p1} saldırıdan vazgeçti; {p2} mevzisini korudu.', { p1: Sa, p2: Sd }));
  }
  if (battle.over) battle.decisive = computeDecisive(battle);

  events.sort((a, b) => a.t - b.t);
  for (const l of log) battle.log.push(l);
  battle.history.push({ phase: ph, tactics: { ...tac }, edge: Math.round(adv * 100) / 100, casualties: cas, moraleDelta, preparations });
  return { phase: ph, tactics: tac, edge: Math.round(adv * 100) / 100, events, casualties: cas, moraleDelta, preparations, log, over: battle.over, winner: battle.winner };
}

const VERB = {
  charge: 'hücum borusunu çaldırdı', hold: 'kalkanları kenetleyip yerinde durdu', flank: 'kanatlarını açıp kuşatmaya yöneldi',
  volley: 'okçularına yayları germelerini buyurdu', cavalry: 'atlılarını düşmanın böğrüne saldı', feint: 'sahte bir ricatla düşmanı tuzağa çekmeye çalıştı',
  assault: 'merdivenleri surlara dayadı', bombard: 'mancınıklarla surları dövdü', gate: 'koçu kapıya sürdü',
  man_walls: 'burçlara dizildi', sally: 'kapıları açıp huruca çıktı',
};
const FLAVOR = {
  'hold>charge': 'Hücum eden saflar kalkan duvarına çarpıp dağıldı.',
  'flank>hold': 'Yerinde sayan saflar yandan sarıldı, kalkanlar boşuna kenetlendi.',
  'charge>volley': 'Okçular ikinci oku yaya takamadan üzerlerine çullanıldı.',
  'charge>flank': 'Kanatlar açılırken merkez yarıldı.',
  'cavalry>volley': 'Atlılar okçuların arasına daldı; yaylar kırıldı, sadaklar saçıldı.',
  'hold>cavalry': 'Atlılar mızrak duvarına çarptı; nice at sahibini yere serdi.',
  'volley>hold': 'Kıpırdamayan saflar ok yağmurunun altında eridi.',
  'feint>charge': 'Kovalayanlar pusuya düştü; kaçar görünenler birden döndü.',
  'cavalry>feint': 'Geri çekilenler atlılara yakalandı.',
  'volley>feint': 'Geri çekilenler sırtlarından okla vuruldu.',
  'flank>volley': 'Okçuların yanı açık kaldı, kanatlar üzerlerine kapandı.',
  'cavalry>flank': 'Açılan kanatları atlılar biçti.',
  'hold>feint': 'Kimse tuzağa düşmedi; ricat boşa gitti.',
  'man_walls>assault': 'Merdivenler itildi, kızgın yağ tırmananların üzerine döküldü.',
  'assault>sally': 'Huruç edenler dönemeden surlara tırmanıldı.',
  'sally>gate': 'Kapıdan fırlayanlar koçun çatısını ateşe verdi.',
  'sally>bombard': 'Mancınıkların başındakiler gafil avlandı.',
  'bombard>man_walls': 'Taşlar burçlarda sıkışan askerlerin üzerine yağdı.',
  'gate>man_walls': 'Burçlar tutulurken kapının dibinde koç gümbürdedi.',
  'volley>sally': 'Huruç edenler açıkta ok yağmuruna tutuldu.',
  'man_walls>volley': 'Mazgalların ardındakilere ok işlemedi.',
  'volley>gate': 'Koçu iten kollar birer birer düştü.',
};

function computeDecisive(b) {
  if (!b.winner) return false;
  const W = b.sides[b.winner], L = b.sides[other(b.winner)];
  const lost = S => { let n = 0; for (const s of S.troops) n += s.killed + s.wounded + s.captured; return S.fit0 > 0 ? n / S.fit0 : 0; };
  if (b.endReason === 'timeout' || b.endReason === 'retreat') return false;
  return lost(L) > 0.5 || lost(W) < 0.2 || b.endReason === 'annihilated';
}

// ---------------------------------------------------------------------------------------------
/** Retreat: the retreating side leaves a rearguard behind (lost as killed/captured). */
export function retreat(battle, sideKey) {
  if (!battle) return null;
  sideKey = sideKey === 'defender' ? 'defender' : 'attacker';
  if (battle.over) return battleResult(battle);
  const S = battle.sides[sideKey], E = battle.sides[other(sideKey)];
  const rng = new RNG(hash(battle.seed, battle.phase + 1, 0xBEEF, sideKey === 'attacker' ? 1 : 2));
  const ce = composition(E), cs = composition(S);
  const emf = ce.total ? ce.mounted / ce.total : 0, smf = cs.total ? cs.mounted / cs.total : 0;
  const terr = TERRAIN[battle.terrain];
  let frac = clamp(0.06 + 0.22 * emf * terr.mounted - 0.1 * smf + (battle.phase === 0 ? -0.03 : 0.02 * Math.min(3, battle.phase)), 0.03, 0.3);
  if (battle.siege && sideKey === 'defender') frac = Math.max(frac, 0.2);
  if (ce.total < cs.total * 0.3) frac *= 0.5; // a weak enemy cannot pursue far
  // the slowest stacks form the rearguard
  const order = [...S.troops].filter(s => s.fit > 0).sort((a, b) => (a.mounted - b.mounted) || (a.spd - b.spd));
  let need = Math.round(cs.total * frac);
  if (need === 0 && cs.total >= 2 && ce.total >= 1 && frac >= 0.04) need = 1;
  for (const s of order) {
    if (need <= 0) break;
    const n = Math.min(s.fit, Math.max(1, Math.round(need * (0.6 + rng.next() * 0.4))));
    const cap = Math.round(n * 0.5);
    s.fit -= n; s.killed += n - cap; s.captured += cap; need -= n;
  }
  battle.over = true; battle.winner = other(sideKey); battle.endReason = 'retreat'; battle.decisive = false;
  battle.retreated = sideKey;
  battle.log.push(Tt('{p1} geri çekilme emri verdi. Artçılar {p2} önünde kalkan oldu; geri kalanlar kurtuldu.', { p1: S.name, p2: E.name }));
  battle.log.push(Tt('Meydan {p1} tarafına kaldı.', { p1: E.name }));
  return battleResult(battle);
}

// ---------------------------------------------------------------------------------------------
export function battleResult(battle) {
  const res = {
    winner: battle.over ? battle.winner : null, phases: battle.phase, over: !!battle.over, endReason: battle.endReason,
    casualties: { attacker: {}, defender: {} }, survivors: { attacker: [], defender: [] },
    heroWounds: {}, xp: { attacker: {}, defender: {} }, renown: 0, log: battle.log.slice(),
    decisive: !!battle.decisive, prisoners: { attacker: 0, defender: 0 }, loot: 0,
    totals: { attacker: { killed: 0, wounded: 0, captured: 0, men: 0 }, defender: { killed: 0, wounded: 0, captured: 0, men: 0 } },
  };
  const loserKey = res.winner ? other(res.winner) : null;
  const capFrac = loserKey ? (res.decisive ? 0.25 : 0.12) : 0;
  for (const k of SIDES) {
    const S = battle.sides[k], Et = battle.sides[other(k)];
    let eTierSum = 0, eN = 0;
    for (const s of Et.troops) { eTierSum += s.tier * (s.killed + s.wounded + s.captured); eN += s.killed + s.wounded + s.captured; }
    let dealtTot = 0; for (const s of S.troops) dealtTot += s.dealt;
    for (const s of S.troops) {
      const capW = (k === loserKey && capFrac > 0) ? Math.min(s.wounded, Math.round(s.wounded * capFrac)) : 0;
      const woundedLeft = s.wounded - capW;
      const capturedTot = s.captured + capW;
      const c = { killed: s.killed, wounded: woundedLeft };
      if (capturedTot) c.captured = capturedTot;
      // allied parties can field the same troop type: one line per type, summed
      const sum = res.casualties[k][s.srcId] ||= { killed: 0, wounded: 0 };
      for (const key of Object.keys(c)) sum[key] = (sum[key] || 0) + c[key];
      const total = s.count0 - s.killed - capturedTot;
      const tot = res.totals[k];
      tot.killed += s.killed; tot.wounded += woundedLeft; tot.captured += capturedTot; tot.men += s.count0;
      if (total > 0) {
        res.survivors[k].push({
          id: s.srcId, name: s.name, tier: s.tier, cls: s.cls, mounted: s.mounted, hp: s.hp, atk: s.atk, def: s.def, rng: s.rng, spd: s.spd,
          culture: s.culture, count: total, wounded: clamp(s.wounded0 + woundedLeft, 0, total),
        });
      }
      const share = dealtTot > 0 ? s.dealt / dealtTot : 0;
      const alive = s.fit + woundedLeft;
      const xp = alive > 0 ? Math.round(eN * (eTierSum / Math.max(1, eN)) * 6 * share + s.phases * 2 + (res.winner === k ? 10 : 0)) : 0;
      res.xp[k][s.srcId] = Math.max(res.xp[k][s.srcId] || 0, xp); // per stack, not summed: every party fielding it earns this
    }
    for (const h of S.heroes) res.heroWounds[h.id] = Math.max(0, Math.round(h.hp0 - h.hp));
  }
  if (res.winner) {
    const W = battle.sides[res.winner], L = battle.sides[loserKey];
    const ratio = (L.str0 + 1) / (W.str0 + 1);
    let r = Math.pow(Math.max(1, L.men0), 0.6) * clamp(0.4 + ratio, 0.3, 3) * (res.decisive ? 1.3 : 1) * (battle.siege ? 1.5 : 1);
    if (battle.endReason === 'retreat' || battle.endReason === 'timeout') r *= 0.5;
    res.renown = Math.round(clamp(r, 1, 250));
    const lt = res.totals[loserKey];
    res.prisoners[res.winner] = lt.captured;
    res.loot = Math.round((lt.killed + lt.wounded) * 6 + res.prisoners[res.winner] * 4);
  }
  return res;
}

// ---------------------------------------------------------------------------------------------
export function autoResolve(setup) {
  const b = createBattle(setup);
  let guard = 0;
  while (!b.over && guard++ < 20) runPhase(b, aiChooseTactic(b, 'attacker'), aiChooseTactic(b, 'defender'));
  return battleResult(b);
}

// ---------------------------------------------------------------------------------------------
function timeText(h) { return TXc(timeTextTr(h)); }
function timeTextTr(h) {
  if (h < 5) return 'gece yarısının karanlığında';
  if (h < 7) return 'şafak sökerken';
  if (h < 11) return 'sabahın ilk saatlerinde';
  if (h < 14) return 'güneş tepedeyken';
  if (h < 17) return 'ikindi vakti';
  if (h < 19.5) return 'akşam güneşi kızarırken';
  if (h < 21) return 'alacakaranlıkta';
  return 'gecenin karanlığında';
}
const WEATHER_LINE = {
  clear: '', rain: ' Yağmur durmaksızın yağıyor, yay kirişleri gevşiyordu.',
  snow: ' Kar taneleri sancakların üstüne savruluyordu.', fog: ' Sis öyle koyuydu ki saflar birbirini ancak seçebiliyordu.',
};
// A line from the thick of it, about one phase in two: picked by what is happening, on its own seed so the
// battle itself plays out exactly as before.
function moment(battle, ph, tac, adv, cas, moraleDelta, night) {
  const r = new RNG(hash(battle.seed, ph, 4242));
  if (!r.chance(0.55)) return null;
  const kills = k => { let n = 0; for (const id in cas[k]) n += cas[k][id].killed; return n; };
  const lead = adv > 0 ? 'attacker' : 'defender', S = battle.sides[lead];
  const keys = [];
  if (Math.abs(adv) >= 0.15) keys.push('edge');
  for (const k of SIDES) if (moraleDelta[k] <= -10) keys.push('fear');
  if (kills('attacker') + kills('defender') >= 25) keys.push('losses');
  if (night > 0.5) keys.push('night');
  if (battle.weather !== 'clear') keys.push(battle.weather);
  if (!battle.siege && battle.terrain !== 'plains') keys.push(battle.terrain);
  keys.push(tac.attacker, tac.defender);
  const pool = keys.filter(k => BATTLE_MOMENTS[k]?.length);
  if (!pool.length) return null;
  const key = r.pick(pool), side = key === 'edge' ? S : battle.sides[tac.attacker === key ? 'attacker' : tac.defender === key ? 'defender' : lead];
  return Tt(r.pick(BATTLE_MOMENTS[key]), { a: side.name, l: side.leader?.name || side.name });
}
function openingLine(b) {
  const A = b.sides.attacker, D = b.sides.defender;
  const tA = A.troops.reduce((a, s) => a + s.fit, 0), tD = D.troops.reduce((a, s) => a + s.fit, 0);
  const where = b.siege ? Tt('{p1} kalesinin surları önünde', { p1: D.name }) : TXc(TERRAIN[b.terrain].gen);
  return Tt('{p1}{p2}, {p3}, {p4} komutasındaki {p5} kişilik {p6} ordusu ile {p7} komutasındaki {p8} kişilik {p9} karşı karşıya geldi.{p10}', { p1: where[0].toLocaleUpperCase(Tloc()), p2: where.slice(1), p3: timeName(b.timeOfDay, b.daylight), p4: A.leader.name, p5: tA, p6: A.name, p7: D.leader.name, p8: tD, p9: D.name, p10: Tt(WEATHER_LINE[b.weather] || '') });
}
// What the ground and sky do to each arm, in plain words, for the player to plan around.
export function terrainEffects(terrain, weather = 'clear') {
  const t = TERRAIN[terrain] || TERRAIN.plains, w = WEATHER[weather] || WEATHER.clear, out = [];
  const pct = (x, a, b) => { const d = Math.round((x - 1) * 100); if (Math.abs(d) >= 5) out.push(d > 0 ? Tt('{p1} %{p2} güçlü', { p1: a, p2: d }) : Tt('{p1} %{p2} zayıf', { p1: b, p2: -d })); };
  pct(t.mounted * w.mounted, TXc('Atlılar'), TXc('Atlılar')); pct(t.ranged * w.bow, TXc('Okçular'), TXc('Okçular')); pct(t.defBonus, TXc('Savunan taraf'), TXc('Savunan taraf'));
  if (t.frontage < 0.9) out.push(Tt('Dar cephe: kalabalık ordu üstünlüğünü tam kullanamaz'));
  if (t.heavy) out.push(Tt('Ağır zırhlılar sıcakta çabuk yorulur'));
  return out;
}
export function terrainName(id) { return TXc((TERRAIN[id] || TERRAIN.plains).name); }
export function timeName(h, daylight) {
  if (!daylight) return timeText(solarHour(h));
  const light = solarHour(h, daylight);
  if (light >= 19) return timeText(22);
  if (light >= 18) return timeText(20);
  return timeText(light);
}
