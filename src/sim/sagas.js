// Sancak — culture sagas ("destanlar"). Every culture keeps one old story that was never finished: the khagan's
// broken bow, the sunken ship's missing verse, the lost knight's shield, the buried wells, the despot's seal, the
// felled oak's root, the clans' forgotten oath. An old voice in one of their towns tells it to a captain with a
// name; you follow it across three places, and each choice you make on the way is remembered: the next place has
// heard of it, the lord you honoured or shamed keeps it, and the ending is yours. One saga at a time and no clock
// on it: it waits for you, so it stays a story and not a chore. Text in data/sagas.js, screens in ui/sagas.js.
import { t as Tt } from '../i18n/index.js';
import { SAGAS } from '../data/sagas.js';
import { addRenown, addTrait, changeRelation, giveSkillXp, playerParty, playerClan, playerHero } from './player.js';
import { addTroops } from './game.js';
import { recruitsFor, TROOPS } from '../data/troops.js';
import { xpForLevel } from '../data/skills.js';
import { hash, hashStr } from '../core/rng.js';
import { remember } from './memory.js';
import { companionsWithYou } from './tales.js';

const NEAR = 650;          // each step is a ride away from the last, not across the world
export const SAGA_RENOWN = 50;   // a name the old ones have heard of

export const sagaOf = id => SAGAS[id] || null;
export const sagaState = g => g.player?.sagas || (g.player ? (g.player.sagas = {}) : {});
export function liveSaga(g) {
  const st = sagaState(g);
  for (const [id, s] of Object.entries(st)) if (s && s.stage === 'go') return { id, s, S: SAGAS[id] };
  return null;
}
export const sagaDone = (g, id) => sagaState(g)[id]?.stage === 'done';

// can this town's old ones tell you their saga?
export function sagaOffer(g, town) {
  if (!g.player || !town || town.kind !== 'town' || !SAGAS[town.culture]) return null;
  if (liveSaga(g) || sagaState(g)[town.culture]) return null;
  const c = playerClan(g);
  if ((c?.renown || 0) < SAGA_RENOWN && (c?.tier || 0) < 1) return null;
  return SAGAS[town.culture];
}

// the next place of the story: near the last, of the saga's culture where possible, never the same place twice
export function pickSagaPlace(g, id, kind, from, used = []) {
  const all = g.settlementsNear(from.x, from.y, NEAR, [kind]).filter(s => !used.includes(s.id) && (kind !== 'hideout' || !s.cleared));
  let pool = all.filter(s => s.culture === id);
  if (!pool.length) pool = all;
  if (!pool.length) {  // nothing near: widen once
    pool = Object.values(g.settlements).filter(s => s.kind === kind && !used.includes(s.id) && (kind !== 'hideout' || !s.cleared))
      .sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y)).slice(0, 4);
  }
  if (!pool.length) return null;
  pool.sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y));
  return pool[hash(hashStr(id), g.day + used.length) % Math.min(3, pool.length)];
}

function placeStep(g, id, st, from) {
  const S = SAGAS[id], step = S.steps[st.step];
  const s = pickSagaPlace(g, id, step.place, from, st.used);
  if (!s) return false;
  st.place = s.id; st.used.push(s.id);
  if (s.kind === 'hideout') { g.player.known ||= {}; g.player.known[s.id] = true; s.hidden = false; }
  return true;
}

export function startSaga(g, town) {
  const S = sagaOffer(g, town); if (!S) return null;
  const id = town.culture;
  const st = { stage: 'go', step: 0, branch: [], used: [town.id], from: town.id, kid: g.kingdomOfSettlement?.(town)?.id || null, day: g.day };
  if (!placeStep(g, id, st, town)) return null;
  sagaState(g)[id] = st;
  g.chronicle(Tt('{p1}, {p2} şehrinde “{p3}” destanını dinledi ve yola koyuldu.', { p1: playerHero(g)?.name || '', p2: town.name, p3: Tt(S.title) }));
  return st;
}
export function giveUpSaga(g, id) { const st = sagaState(g)[id]; if (st && st.stage === 'go') st.stage = 'left'; }

// a lair on the trail fell to someone else: the piece was carried off to another den
export function sagaDay(g) {
  const L = liveSaga(g); if (!L) return;
  const { id, s: st, S } = L;
  if (!st.place) { const p = playerParty(g); if (p) placeStep(g, id, st, p); return; }
  const here = g.settlements[st.place];
  if (here?.kind === 'hideout' && here.cleared) {
    if (placeStep(g, id, st, here)) g.notify(Tt('“{p1}”: iz başka bir yuvaya taşındı: {p2}.', { p1: Tt(S.title), p2: g.settlements[st.place].name }), 'info', { type: 'saga', id });
  }
}

export function sagaHere(g, s) {
  const L = liveSaga(g); if (!L || L.s.place !== s.id) return null;
  return { id: L.id, st: L.s, S: L.S, step: L.S.steps[L.s.step] };
}

// best of you and the companions riding with you
export function bestSkill(g, sk) {
  let v = playerHero(g)?.skills?.[sk] || 0;
  for (const h of companionsWithYou(g)) v = Math.max(v, h.skills?.[sk] || 0);
  return v;
}
export function choiceOpen(g, c) {
  if (c.fx.needGold && g.player.gold < c.fx.needGold) return false;
  if (c.need && bestSkill(g, c.need.skill) < c.need.at) return false;
  return true;
}

// the line the place has heard about your last choice
export function echoLine(g, id) {
  const st = sagaState(g)[id], step = SAGAS[id]?.steps[st?.step];
  if (!step?.echo || !st.branch.length) return null;
  return step.echo[st.branch[st.branch.length - 1]] || null;
}

export function resolveSagaStep(g, id, idx) {
  const st = sagaState(g)[id], S = SAGAS[id]; if (!st || st.stage !== 'go' || !S) return null;
  const step = S.steps[st.step], c = step?.choices[idx]; if (!c || !choiceOpen(g, c)) return null;
  const fx = c.fx, s = g.settlements[st.place];
  if (fx.gold) g.player.gold = Math.max(0, g.player.gold + fx.gold);
  for (const k of ['honor', 'mercy', 'valor', 'generosity', 'calculating']) if (fx[k]) addTrait(g, k, fx[k] * 5);
  if (fx.renown) addRenown(g, fx.renown);
  const lord = s ? g.heroes[g.clans[s.owner]?.leader] : null;
  if (lord && !lord.isPlayer) {
    if (fx.lord) changeRelation(g, lord, fx.lord);
    if (fx.mem) remember(g, lord, fx.mem, s.name);
  }
  if (fx.ruler) {
    const K = (st.kid && g.kingdoms?.[st.kid]) || (s && g.kingdomOfSettlement?.(s));
    const r = K ? g.heroes[g.clans[K.ruler]?.leader] : null;
    if (r && !r.isPlayer) changeRelation(g, r, fx.ruler);
  }
  if (fx.notables && s) for (const n of s.notables || []) changeRelation(g, n, fx.notables);
  for (const [sk, n] of Object.entries(fx.pskill || {})) {
    const cur = playerHero(g)?.skills?.[sk] || 0;
    giveSkillXp(g, sk, xpForLevel(cur + Math.round(n / 10)) - xpForLevel(cur));
  }
  if (fx.troops) {
    const root = recruitsFor(id)[0], tid = TROOPS[root]?.upgrades?.[0] || root;
    if (tid) addTroops(playerParty(g), tid, fx.troops);
  }
  if (fx.morale) (g.player.cheer ||= []).push({ label: Tt(S.title), v: fx.morale, until: g.day + 7 });
  if (fx.crime && s) {
    const kid = g.kingdomOfSettlement?.(s)?.id;
    if (kid) { g.player.crimes ||= {}; g.player.crimes[kid] = (g.player.crimes[kid] || 0) + fx.crime; }
  }
  giveSkillXp(g, 'leadership', 30);
  st.branch.push(idx);
  const last = st.step >= S.steps.length - 1;
  if (last) {
    st.stage = 'done'; st.doneDay = g.day; st.ending = idx;
    addRenown(g, 10);
    g.chronicle(Tt('“{p1}” destanı {p2} eliyle bitti: {p3}.', { p1: Tt(S.title), p2: playerHero(g)?.name || '', p3: Tt(c.label) }));
    g.notify(Tt('“{p1}” destanı bitti. Ozanlar artık senin adınla söylüyor.', { p1: Tt(S.title) }), 'good', { type: 'saga', id }, true);
  } else {
    st.step++;
    if (!placeStep(g, id, st, s || g.settlements[st.from])) st.place = null;  // sagaDay tries again
  }
  return { hours: fx.hours || 0, after: c.after, last, place: s };
}

// what the saga gives you to carry: sagas finished, and how you ended each
export function sagaLedger(g) {
  return Object.entries(sagaState(g)).filter(([, s]) => s).map(([id, s]) => ({ id, S: SAGAS[id], ...s }));
}
