// The rules of the sand: who enters, how a bout is fought exchange by exchange, what the crowd wants, how the
// bookmaker prices a bout and what the winner takes home. No DOM here: the arena scene draws what this decides.
//
// A bout is up to six exchanges. Before each one you read your opponent's tell and choose a stance, or spend your
// one discipline trick. Stances beat each other in a ring (heavy blows break the waiting guard, the steady guard
// tires the heavy blows, the waiting guard traps the steady one). Every move costs breath; a winded fighter hits
// softer and cannot throw heavy blows. The crowd loves boldness and boos the turtle; its favour tips a close bout
// on the judges' word, and a crowd on your feet lends you a little strength.
import { t as Tt } from '../i18n/index.js';
import { RNG, hash, hashStr, clamp } from '../core/rng.js';
import { makeName, CULTURES } from '../data/cultures.js';
import { ITEMS, ITEM_IDS } from '../data/items.js';
import { perkEffects } from './player.js';

export const MAX_EXCHANGES = 6;
export const PERIOD_DAYS = 21;
export const tourneyPeriod = (g, s) => Math.floor((g.day + (s.tournamentDay || 0)) / PERIOD_DAYS);

export const STANCES = {
  aggr: { id: 'aggr', name: 'Saldırgan', beats: 'cau', cost: 22, desc: 'Ağır darbeler. Kalkanının ardında bekleyeni ezer; dengeli rakibe açık verir. Çok nefes ister.' },
  bal: { id: 'bal', name: 'Dengeli', beats: 'aggr', cost: 12, desc: 'Ölçülü adım, kalkan göğüste. Saldırganı yorar; bekleyen rakibin tuzağına düşer.' },
  cau: { id: 'cau', name: 'Dikkatli', beats: 'bal', cost: -12, desc: 'Geri çekil, bekle, karşıla. Dengeli rakibi tuzağa çeker, nefesin yerine gelir; saldırgan karşısında ezilirsin. Kalabalık sevmez.' },
};
export const STANCE_IDS = ['aggr', 'bal', 'cau'];
export const SPECIAL_COST = 35;
export const STUDY_COST = 16;
export const EXHAUSTED = 15;   // below this much breath no heavy blows

// Each realm fights its own game in the sand. The two skills weigh the fighter; the trick is used once a bout and
// pays off against one stance, a little against another, and fails against the third.
export const DISCIPLINES = {
  steppe: { id: 'steppe', name: 'Kuşak güreşi', weapon: 'wrestle', skills: ['athletics'],
    special: { id: 'throw', name: 'Kündeye al', vs: { aggr: 1.9, bal: 1.15, cau: 0.55 }, tell: 'Dizlerini kırıyor, gözü kuşağında.',
      desc: 'Rakibi kuşağından kavrayıp kalçandan aşırırsın. Üstüne atılanın hızını ona karşı kullanır; geri çekilene tutmaz.' } },
  west: { id: 'west', name: 'Teber dövüşü', weapon: 'poleaxe', skills: ['polearm', 'athletics'],
    special: { id: 'hook', name: 'Çengelle', vs: { aggr: 0.6, bal: 1.9, cau: 1.15 }, tell: 'Teberini aşağı indirip sapından kavrıyor.',
      desc: 'Teberin çengeliyle bileği ya da dizi çekersin. Yerinde sağlam duranı devirir; saldırganın baltası senden önce iner.' } },
  north: { id: 'north', name: 'Balta ve kalkan', weapon: 'axe', skills: ['oneHanded', 'athletics'],
    special: { id: 'beard', name: 'Kalkanı çek', vs: { aggr: 0.6, bal: 1.15, cau: 1.9 }, tell: 'Baltayı ters çevirip ağzını kalkanına doğrultuyor.',
      desc: 'Baltanın sakalını kalkanın kenarına takıp çekersin. Kalkanının ardına gömüleni açığa çıkarır; saldırgana yavaş kalır.' } },
  desert: { id: 'desert', name: 'Çift pala', weapon: 'twinsabre', skills: ['oneHanded', 'athletics'],
    special: { id: 'feint', name: 'Çalım', vs: { aggr: 0.55, bal: 1.2, cau: 1.9 }, tell: 'Palalarından biri gevşek, öteki sırtının ardında saklı.',
      desc: 'Bir palayla yoklayıp ötekiyle vurursun. Bekleyeni kandırır; saldırgan rakip çalıma bakmaz, üstüne yürür.' } },
  empire: { id: 'empire', name: 'Kılıç ve kalkan', weapon: 'sword', skills: ['oneHanded', 'tactics'],
    special: { id: 'bash', name: 'Kalkanla yüklen', vs: { aggr: 1.9, bal: 1.15, cau: 0.6 }, tell: 'Kalkanını omzuna dayıyor, ağırlığı ön ayağında.',
      desc: 'Kalkanınla göğsüne yüklenirsin. Saldırganı hamlesinin ortasında yakalar; yerinde bekleyen kıpırdamaz.' } },
  forest: { id: 'forest', name: 'Mızrak ve kalkan', weapon: 'spear', skills: ['polearm', 'athletics'],
    special: { id: 'keep', name: 'Uzakta tut', vs: { aggr: 1.85, bal: 1.2, cau: 0.6 }, tell: 'Mızrağını uzatmış, ucu yüzünde dans ediyor.',
      desc: 'Mızrağın ucuyla rakibi menzil dışında tutar, girdiği an dürtersin. Üstüne atılanı karşılar; bekleyene boşa gider.' } },
  highland: { id: 'highland', name: 'İki elli kılıç', weapon: 'greatsword', skills: ['twoHanded', 'athletics'],
    special: { id: 'sweep', name: 'Savurma', vs: { aggr: 1.15, bal: 1.9, cau: 0.6 }, tell: 'Kılıcını omzuna yatırmış, gövdesini büküyor.',
      desc: 'Kılıcı bütün gövdenle yatay savurursun. Yerinde sağlam duranın kalkanını kenara atar; geri çekilen boşa düşürür.' } },
};
// two fighters in the sand must be told apart at a glance: when their colours are near, the right-hand one takes
// the palette colour that stands farthest from the left-hand one's, for that bout only
const rgbOf = h => { const n = parseInt(String(h || '#777777').slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const colourGap = (x, y) => { const a = rgbOf(x), b = rgbOf(y), r = (a[0] + b[0]) / 2; return Math.sqrt((2 + r / 256) * (a[0] - b[0]) ** 2 + 4 * (a[1] - b[1]) ** 2 + (2 + (255 - r) / 256) * (a[2] - b[2]) ** 2); };
export function sideColours(ca, cb) {
  if (colourGap(ca, cb) >= 110) return [ca, cb];
  return [ca, PALETTE.reduce((best, c) => colourGap(ca, c) > colourGap(ca, best) ? c : best, PALETTE[0])];
}
export const disciplineFor = s => DISCIPLINES[s?.culture] || DISCIPLINES.empire;

// what a fighter does before he moves: an honest tell most of the time, a feint now and then. What can be read
// depends on what he holds: a wrestler has no blade to raise and only three of the seven games carry a shield.
const SHIELDED = new Set(['north', 'empire', 'forest']);
export const TELLS = {
  aggr: ['Omuzlarını kasıyor, ağırlığını öne veriyor.', 'Dişlerini sıkmış, adımları sıklaşıyor.'],
  bal: ['Seninle aynı hızda dönüyor, açık vermiyor.', 'Nefesini düzenliyor, adımları ölçülü.'],
  cau: ['Geri geri çekiliyor, seni gözlüyor.', 'Topuklarına basıyor, hamleni bekliyor.'],
};
const TELLS_ARMED = {
  aggr: ['Silahını yukarıda tutuyor, sabırsız.'],
  bal: ['Ucu ortada, gözü senin elinde.'],
  cau: ['Silahını gövdesine çekmiş, araya mesafe koyuyor.'],
};
const TELLS_SHIELD = {
  aggr: ['Kalkanını indirmiş, açığını umursamıyor.'],
  bal: ['Kalkanı göğüs hizasında, ağırlığı iki ayağında.'],
  cau: ['Kalkanının ardına gömülmüş, bekliyor.'],
};
const TELLS_WRESTLE = {
  aggr: ['Kollarını açmış, kapışmaya can atıyor.'],
  bal: ['Ellerini öne uzatmış, tutuş arıyor.'],
  cau: ['Belini geride tutuyor, ellerini savuşturuyor.'],
};
export function tellsFor(disc, stance) {
  const extra = disc?.weapon === 'wrestle' ? TELLS_WRESTLE : SHIELDED.has(disc?.id) ? TELLS_SHIELD : null;
  return [...TELLS[stance], ...(disc?.weapon === 'wrestle' ? [] : TELLS_ARMED[stance]), ...(extra ? extra[stance] : [])];
}

// ---- entrants -----------------------------------------------------------------------------------------
const PALETTE = ['#7a1f1f', '#2e4a6b', '#3f5a2e', '#b8903e', '#5a2a5e', '#a8452a', '#1f5f63', '#6b2a2a', '#2f6e5a', '#8a2f22', '#c49a3a', '#3b2a4a'];
function skillPower(g, h, disc) {
  if (!h) return null;
  const sk = disc.skills.reduce((a, k) => a + (h.skills?.[k] || 0), 0) / disc.skills.length;
  const perk = h.id === g.player?.heroId ? 1 + Math.max(0, perkEffects(g).tournamentPower || 0) : 1;
  return Math.round((h.power || 80) * (0.75 + sk / 400) * perk);
}
function temperament(e, rng) {
  const t = e.hero?.traits || {};
  const w = { aggr: 1 + Math.max(0, t.valor || 0) * 0.8, bal: 1, cau: 1 + Math.max(0, t.calculating || 0) * 0.8 + Math.max(0, -(t.valor || 0)) * 0.5 };
  if (!e.hero) w[rng.pick(STANCE_IDS)] += 1.2;
  return w;
}

// Everything about one tournament: the field, the bracket and the prize. `seed` fixes the field per town and
// period; the bouts take their luck from `luck`, so a reload does not replay the same blows.
export function createTourney(g, s, { luck = (Date.now() ^ (Math.random() * 1e9)) >>> 0 } = {}) {
  const period = tourneyPeriod(g, s), me = g.heroes[g.player.heroId], disc = disciplineFor(s);
  const rng = new RNG(hash(hashStr(s.id), period, 5));
  const lords = Object.values(g.parties).filter(p => p.inSettlement === s.id && p.leader).map(p => g.heroes[p.leader])
    .filter(h => h && h.id !== me.id && h.alive !== false).slice(0, 6);
  const clanColor = h => g.clans[h?.clan]?.color || null;
  const entrants = [{ id: 'me', name: me.name, hero: me, isMe: true, culture: me.culture, color: clanColor(me) || '#7a1f1f', power: skillPower(g, me, disc) }];
  for (const h of lords) entrants.push({ id: h.id, name: h.name, hero: h, culture: h.culture, color: clanColor(h) || rng.pick(PALETTE), power: skillPower(g, h, disc) });
  while (entrants.length < 16) {
    const tier = rng.int(1, 5), culture = rng.chance(0.7) ? s.culture : rng.pick(Object.keys(CULTURES));
    entrants.push({ id: 'x' + entrants.length, name: makeName(rng, culture, rng.chance(0.15)), culture, tier, color: rng.pick(PALETTE), power: 40 + tier * 22 + rng.int(-10, 15) });
  }
  for (const e of entrants) {
    e.w = temperament(e, rng); e.look = rng.int(0, 1e6);
    e.guile = e.hero ? clamp(0.03 + (e.hero.skills?.tactics || 0) / 2500 + Math.max(0, e.hero.traits?.calculating || 0) * 0.05, 0, 0.2) : clamp(0.01 + (e.tier || 1) * 0.02 + rng.float(0, 0.04), 0, 0.15);
  }
  rng.shuffle(entrants);
  const prizeGold = Math.round(200 + (s.prosperity || 3000) * 0.06);
  const pool = ITEM_IDS.filter(id => ['1h', '2h', 'polearm', 'body', 'head', 'horse', 'shield'].includes(ITEMS[id].type) && ITEMS[id].tier >= 4 && (!ITEMS[id].culture || ITEMS[id].culture === s.culture));
  const prizeItem = rng.pick(pool.length ? pool : ITEM_IDS);
  const fame = g.clans[g.player.clan]?.renown || 0;
  return {
    s, disc, period, entrants, alive: entrants.slice(), rounds: [entrants.map(e => e.id)], round: 0,
    prizeGold, prizeItem, rng: new RNG(hash(luck, period)), favour: clamp(40 + Math.round(fame / 60), 40, 60),
    purse: 0, done: false, champion: null, lords, read: readChance(g),
  };
}
export const meOf = T => T.entrants.find(e => e.isMe);
export const ROUND_NAMES = ['Son 16', 'Çeyrek final', 'Yarı final', 'Final', 'Şampiyon'];

// the pairs of this round, in bracket order
export function pairs(T) { const out = []; for (let i = 0; i + 1 < T.alive.length; i += 2) out.push([T.alive[i], T.alive[i + 1]]); return out; }
export function playerPair(T) { return pairs(T).find(([a, b]) => a.isMe || b.isMe) || null; }

// ---- a bout ------------------------------------------------------------------------------------------
export function newBout(T, a, b) {
  return { a, b, hp: [100, 100], st: [100, 100], used: [false, false], ex: 0, w: [{ ...a.w }, { ...b.w }], lastCau: [0, 0], log: [], over: false, winner: null };
}
const isSpecial = m => m === 'special';
// how a move fares against the other one, from the mover's side
export function edgeOf(T, mine, theirs) {
  const sp = T.disc.special;
  if (isSpecial(mine) && isSpecial(theirs)) return 1;
  if (isSpecial(mine)) return sp.vs[theirs];
  if (isSpecial(theirs)) return 1 / sp.vs[mine];
  return STANCES[mine].beats === theirs ? 1.45 : STANCES[theirs].beats === mine ? 0.65 : 1;
}
const cost = m => isSpecial(m) ? SPECIAL_COST : STANCES[m].cost;
// may this side make this move now?
export function canMove(bout, side, m) {
  if (isSpecial(m)) return !bout.used[side] && bout.st[side] >= SPECIAL_COST;
  if (m === 'aggr') return bout.st[side] >= EXHAUSTED;
  return m === 'bal' || m === 'cau';
}
// A fighter may spend breath on footwork once, after the opponent commits but before answering.
// A discipline trick, if shown, is unmistakable. Never charge the player to confirm it.
export function canStudy(bout) {
  return !bout.over && bout.studiedAt == null && bout.st[0] >= STUDY_COST &&
    !!bout.pending && !isSpecial(bout.pending.shown);
}
export function study(bout) {
  if (!canStudy(bout)) return false;
  bout.st[0] -= STUDY_COST;
  bout.studiedAt = bout.ex;
  return true;
}
// Only completed exchanges are public. Repeating a stance invites a counter, or can bait one.
export function repeatedStance(bout, side) {
  if (bout.ex < 2) return null;
  const key = side === 0 ? 'moveA' : 'moveB', last = bout.log[bout.ex - 1][key];
  return !isSpecial(last) && last === bout.log[bout.ex - 2][key] ? last : null;
}
const counterOf = stance => STANCE_IDS.find(k => STANCES[k].beats === stance);
// the AI's choice for one side, and the tell it shows. Read skill decides how often the tell is honest.
export function intent(T, bout, side, read = 0.6) {
  const rng = T.rng, w = { ...bout.w[side] }, st = bout.st[side];
  const repeat = repeatedStance(bout, 1 - side);
  if (repeat) w[counterOf(repeat)] *= 2.4;
  if (st < 30) { w.cau *= 3; w.aggr *= 0.25; }
  if (st < EXHAUSTED) w.aggr = 0;
  // a fighter down on points late in the bout gambles
  const behind = bout.hp[side] < bout.hp[1 - side] - 15 && bout.ex >= 3;
  if (behind) w.aggr *= 1.8;
  let move;
  const trick = repeat && T.disc.special.vs[repeat] >= 1.8;
  if (canMove(bout, side, 'special') && rng.chance(trick ? 0.4 : behind ? 0.35 : 0.18)) move = 'special';
  else { const tot = w.aggr + w.bal + w.cau; let r = rng.next() * tot; move = 'bal'; for (const k of STANCE_IDS) { r -= w[k]; if (r < 0) { move = k; break; } } }
  const honest = rng.chance(read);
  const shown = honest ? move : rng.pick(STANCE_IDS.filter(k => k !== move && canMove(bout, side, k)));
  const tell = isSpecial(shown) ? T.disc.special.tell : rng.pick(tellsFor(T.disc, shown));
  return { move, shown, tell, honest };
}
export const DMG = { lo: 11, hi: 21, pow: 0.45, win: 0.25, lose: 0.35 };
const fatigue = st => 0.65 + 0.35 * clamp(st / 50, 0, 1);
const favourMul = f => f >= 75 ? 1.08 : f <= 20 ? 0.95 : 1;
// Card hints describe the match-up only. Power, crowd, breath and luck still decide the damage.
const advantage = (a, b) => a > b * 1.3 ? 'a' : b > a * 1.3 ? 'b' : 'clash';
export const matchup = (T, a, b) => advantage(edgeOf(T, a, b), edgeOf(T, b, a));

// One exchange. moveA/moveB are what each side does. For the player's bout, side 0 is the player.
// Returns what happened so the scene can play it and the log can tell it.
export function exchange(T, bout, moveA, moveB, { playerSide = -1 } = {}) {
  const rng = T.rng, [A, B] = [bout.a, bout.b];
  if (!canMove(bout, 0, moveA)) moveA = 'bal';
  if (!canMove(bout, 1, moveB)) moveB = 'bal';
  const eA = edgeOf(T, moveA, moveB), eB = edgeOf(T, moveB, moveA);
  const ratio = (A.power || 60) / Math.max(20, B.power || 60);
  const fav = i => playerSide === i ? favourMul(T.favour) : 1;
  const heavy = m => m === 'aggr' ? 1.12 : m === 'cau' ? 0.85 : isSpecial(m) ? 1.15 : 1;
  // k: how clearly A won the exchange, from -1.2 (caught badly) through 0 (a clash) to 1.2
  const k = clamp(Math.log(eA / eB) / Math.log(1.45 / 0.65), -1.2, 1.2);
  const mA = k >= 0 ? 1 + DMG.win * k : 1 + DMG.lose * k, mB = k <= 0 ? 1 - DMG.win * k : 1 - DMG.lose * k;
  let dA = rng.float(DMG.lo, DMG.hi) * Math.pow(ratio, DMG.pow) * mA * heavy(moveA) * fatigue(bout.st[0]) * fav(0);
  let dB = rng.float(DMG.lo, DMG.hi) * Math.pow(1 / ratio, DMG.pow) * mB * heavy(moveB) * fatigue(bout.st[1]) * fav(1);
  dA = Math.max(1, Math.round(dA)); dB = Math.max(1, Math.round(dB));
  bout.hp[1] = Math.max(0, bout.hp[1] - dA); bout.hp[0] = Math.max(0, bout.hp[0] - dB);
  // breath: moves cost it, blows taken knock it out of you, waiting gives it back
  bout.st[0] = clamp(bout.st[0] - cost(moveA) - dB * 0.25, 0, 100);
  bout.st[1] = clamp(bout.st[1] - cost(moveB) - dA * 0.25, 0, 100);
  if (isSpecial(moveA)) bout.used[0] = true;
  if (isSpecial(moveB)) bout.used[1] = true;
  bout.ex++;
  const outcome = advantage(eA, eB);
  // an opponent who keeps getting caught changes his habits
  if (outcome === 'a' && !isSpecial(moveB)) bout.w[1][moveB] *= 0.7;
  if (outcome === 'b' && !isSpecial(moveA)) bout.w[0][moveA] *= 0.7;
  // the crowd watches the player
  let fd = 0;
  if (playerSide >= 0) {
    const mine = playerSide === 0 ? moveA : moveB, won = outcome === (playerSide === 0 ? 'a' : 'b'), lost = outcome === (playerSide === 0 ? 'b' : 'a');
    if (won) fd += isSpecial(mine) ? 12 : mine === 'aggr' ? 7 : mine === 'bal' ? 4 : 1;
    if (lost) fd -= isSpecial(mine) ? 4 : 2;
    if (mine === 'cau') { bout.lastCau[playerSide]++; if (bout.lastCau[playerSide] >= 2) fd -= 6; } else bout.lastCau[playerSide] = 0;
    T.favour = clamp(T.favour + fd, 0, 100);
  }
  // down, or the judges' word after the last exchange
  if (bout.hp[0] <= 0 || bout.hp[1] <= 0) { bout.over = true; bout.winner = bout.hp[0] > bout.hp[1] ? 0 : bout.hp[1] > bout.hp[0] ? 1 : (rng.chance(0.5) ? 0 : 1); bout.how = 'down'; }
  else if (bout.ex >= MAX_EXCHANGES) {
    const score = i => bout.hp[i] + (playerSide === i ? (T.favour - 50) / 5 : 0);
    bout.over = true; bout.how = 'judges';
    bout.winner = score(0) > score(1) ? 0 : score(1) > score(0) ? 1 : bout.hp[0] >= bout.hp[1] ? 0 : 1;
  }
  const r = { moveA, moveB, eA, eB, dA, dB, outcome, favourDelta: fd, over: bout.over, winner: bout.winner, how: bout.how };
  bout.log.push(r);
  return r;
}

// the choice a sharp fighter makes from what he sees: counter the tell, throw the trick where it pays, rest when winded
export function smartMove(T, bout, side, shown) {
  const sp = T.disc.special, st = bout.st[side];
  if (canMove(bout, side, 'special') && !isSpecial(shown) && sp.vs[shown] >= 1.8) return 'special';
  if (isSpecial(shown)) { const best = STANCE_IDS.filter(k => canMove(bout, side, k)).sort((x, y) => sp.vs[x] - sp.vs[y])[0]; return best; }
  const counter = counterOf(shown);
  if (counter === 'aggr' && st < EXHAUSTED) return 'bal';
  return counter;
}
// a bout between two others, fought out at once. `smart` makes side 0 play like a sharp reader of tells.
export function autoBout(T, a, b, { smart = 0 } = {}) {
  const bout = newBout(T, a, b);
  while (!bout.over) {
    const ib = intent(T, bout, 1, smart ? honesty({ read: smart }, b) : 0.6);
    // The bookmaker models a reader who saves the look for a late exchange.
    if (smart && bout.ex >= 3) { bout.pending = ib; study(bout); bout.pending = null; }
    const ma = smart ? smartMove(T, bout, 0, bout.studiedAt === bout.ex ? ib.move : ib.shown) : intent(T, bout, 0).move;
    exchange(T, bout, ma, ib.move);
  }
  return bout;
}
// how well the player reads a tell: the tactics skill sharpens it
export function readChance(g) { return Math.min(0.8, 0.45 + (g.heroes[g.player.heroId]?.skills?.tactics || 0) / 800); }
// how honest a fighter's tells are to the player: a cunning or seasoned fighter feints more
export const honesty = (T, e) => clamp((T.read || 0.5) - (e.guile || 0), 0.34, 0.85);

// ---- the bracket ---------------------------------------------------------------------------------------
// close the round: bouts already fought (the player's, one watched from the stands) keep their winners,
// every other pair is fought out at once
export function advance(T, decided = []) {
  const next = [], results = [];
  for (const [a, b] of pairs(T)) {
    const fixed = decided.find(w => w === a || w === b);
    if (fixed) { next.push(fixed); results.push({ a, b, w: fixed }); continue; }
    const bt = autoBout(T, a, b); const w = bt.winner === 0 ? a : b; next.push(w); results.push({ a, b, w, bout: bt });
  }
  T.alive = next; T.rounds.push(next.map(e => e.id)); T.round++;
  if (T.alive.length === 1) { T.done = true; T.champion = T.alive[0]; }
  return results;
}
export const playerIn = T => T.alive.some(e => e.isMe);
// Once the bracket advances, the whole surviving field counts, including off-screen pairs.
export function wagerPayout(T, wager) {
  return wager && T.alive.includes(wager.who) ? Math.round(wager.amt * wager.odds) : 0;
}

// ---- the bookmaker ---------------------------------------------------------------------------------------
// He prices a bout from the field, not from your cleverness: many quiet bouts fought in his head, a margin
// for the house, and a cap on what he takes from one purse.
export function winChance(T, a, b, n = 160) {
  if (b.isMe && !a.isMe) return 1 - winChance(T, b, a, n);
  // your own bout is priced as if you read every tell as well as you can: the bookmaker has watched you fight
  const smart = a.isMe ? (T.read || 0.6) : 0;
  const rng = new RNG(hash(hashStr(a.id + '|' + b.id), T.period, T.round));
  const shadow = { ...T, rng, favour: 50 };
  let wins = 0;
  for (let i = 0; i < n; i++) if (autoBout(shadow, a, b, { smart }).winner === 0) wins++;
  return clamp(wins / n, 0.03, 0.97);
}
export const HOUSE = 0.88;
// rounded down, so the shown price never beats the house's reckoning; a side so sure that the house could pay no
// more than 1.1 for it gets no price at all, for at the floor the edge would turn into the bettor's
export const MIN_PRICE = 1.1;
const price = p => { const x = HOUSE / Math.max(p, 1e-6); return x < MIN_PRICE ? 0 : Math.floor(Math.min(x, 8) * 10 + 1e-9) / 10; };
export function odds(T, a, b) { return price(winChance(T, a, b)); }
// both sides of a bout from one reckoning, so the two prices agree with each other
export function oddsPair(T, a, b) { const p = winChance(T, a, b); return [price(p), price(1 - p)]; }
export function maxStake(T) { return Math.round(Math.min(1500, 80 + (T.s.prosperity || 3000) * 0.02) * (1 + T.round * 0.5) / 10) * 10; }
export function stakeSteps(T, gold) { const m = Math.min(maxStake(T), gold); return [0, Math.round(m / 4 / 10) * 10, Math.round(m / 2 / 10) * 10, Math.floor(m / 10) * 10].filter((v, i, a) => v >= 0 && a.indexOf(v) === i && (v > 0 || i === 0)); }

// ---- the purse at the end -------------------------------------------------------------------------------
export function renownFor(T, won) { return won ? 25 + Math.round(T.favour / 10) : Math.max(0, T.round - 1) + (T.favour >= 70 ? 2 : 0); }
export function favourWord(f) { return f >= 80 ? 'Kalabalık ayakta, adını haykırıyor' : f >= 60 ? 'Kalabalık seni seviyor' : f >= 40 ? 'Kalabalık izliyor' : f >= 20 ? 'Kalabalık sıkılıyor' : 'Kalabalık yuhalıyor'; }
export const moveName = (T, m) => isSpecial(m) ? T.disc.special.name : STANCES[m].name;
export { isSpecial };
