// Sancak — a companion's own wish ("dilek"). After some weeks on the road, a wanderer with a past asks you to
// go with them to one place: the castle of an old debt, the village they were driven from, the lair where their
// pelt was taken. You promise or you don't; there, you choose how it ends, and the choice stays on them: a new
// epithet, a better or a colder friend, sometimes a farewell. One wish at a time, never two in a week, so it
// stays an event and not a chore. The text lives in data/companions.js; the screens in ui/tales.js.
import { t as Tt } from '../i18n/index.js';
import { TALES } from '../data/companions.js';
import { addRenown, addTrait, changeRelation, giveSkillXp, playerParty } from './player.js';
import { addTroops } from './game.js';
import { recruitsFor, TROOPS } from '../data/troops.js';
import { xpForLevel } from '../data/skills.js';
import { hash, hashStr } from '../core/rng.js';
import { companionLeaves } from './standing.js';

const ASK_DAYS = 12;     // an unanswered wish fades after this
const GO_DAYS = 30;      // a promise kept within a month; after that they stop hoping
const GAP_DAYS = 8;      // at least a week between two wishes
const NEAR = 700;        // the place is somewhere you can reach, not across the world

export const taleOf = h => h?.wanderer ? TALES[h.wanderer] : null;
export const hasTale = h => !!taleOf(h);

// companions walking with you (not governing, not leading their own party)
export function companionsWithYou(g) {
  const pid = g.player?.partyId;
  return (g.player?.companions || []).map(id => g.heroes[id]).filter(h => h && h.alive !== false && (!h.party || h.party === pid));
}
const withYou = (g, h) => companionsWithYou(g).includes(h);

// the companion whose wish is live (asked or promised), if any
export function liveTale(g) {
  for (const id of g.player?.companions || []) { const h = g.heroes[id]; if (h?.tale && (h.tale.stage === 'ask' || h.tale.stage === 'go')) return h; }
  return null;
}

// days a companion waits before the wish comes up: their own number between 12 and 26
const waitOf = h => 12 + (hash(hashStr(String(h.id)), 77) % 15);

export function pickPlace(g, h, kind) {
  const p = playerParty(g); if (!p) return null;
  const all = g.settlementsNear(p.x, p.y, NEAR, [kind]).filter(s => kind !== 'hideout' || !s.cleared);
  if (!all.length) return null;
  const own = all.filter(s => s.culture === h.culture);
  const pool = (own.length ? own : all).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
  // not the very nearest every time: one of the closest few, by the hero's own number
  return pool[hash(hashStr(String(h.id)), g.day) % Math.min(4, pool.length)];
}

export function taleDay(g) {
  if (!g.player) return;
  const comps = companionsWithYou(g);
  for (const h of comps) if (h.joinedDay == null) h.joinedDay = g.day;
  // a live wish ages
  for (const id of g.player.companions || []) {
    const h = g.heroes[id], t = h?.tale; if (!t) continue;
    if (t.stage === 'ask' && g.day > t.day + ASK_DAYS) {
      t.stage = 'faded'; changeRelation(g, h, -3);
      g.notify(Tt('{p1} dileğinden bir daha söz etmedi.', { p1: h.name }), 'info', { type: 'hero', id: h.id });
    } else if (t.stage === 'go' && g.settlements[t.place]?.kind === 'hideout' && g.settlements[t.place].cleared) {
      // the lair fell without them: nothing to go back to
      t.stage = 'missed'; changeRelation(g, h, -2);
      g.notify(Tt('{p1} yuvanın kendisi olmadan dağıtıldığını duydu. Biraz hayal kırıklığına uğradı.', { p1: h.name }), 'info', { type: 'hero', id: h.id });
    } else if (t.stage === 'go' && g.day > t.until) {
      t.stage = 'broken'; changeRelation(g, h, -10);
      g.notify(Tt('{p1} verdiğin sözün tutulmadığını biliyor. Aranıza bir soğukluk girdi.', { p1: h.name }), 'war', { type: 'hero', id: h.id });
    }
  }
  if (liveTale(g) || (g.player.taleNext || 0) > g.day) return;
  const ready = comps.filter(h => hasTale(h) && !h.tale && g.day - h.joinedDay >= waitOf(h));
  if (!ready.length) return;
  const h = ready[hash(g.day, 91) % ready.length], T = taleOf(h);
  const s = pickPlace(g, h, T.place); if (!s) return;
  h.tale = { stage: 'ask', place: s.id, day: g.day };
  g.player.taleNext = g.day + GAP_DAYS;
  g.notify(Tt('{p1} seninle baş başa konuşmak istiyor: {p2}.', { p1: h.name, p2: Tt(T.short) }), 'good', { type: 'tale', id: h.id }, true);
}

export function acceptTale(g, h) {
  const t = h.tale; if (!t || t.stage !== 'ask') return false;
  t.stage = 'go'; t.until = g.day + GO_DAYS; changeRelation(g, h, 3);
  const s = g.settlements[t.place];
  if (s?.kind === 'hideout') { g.player.known ||= {}; g.player.known[s.id] = true; s.hidden = false; }
  return true;
}
export function declineTale(g, h) {
  const t = h.tale; if (!t) return;
  t.stage = 'declined'; changeRelation(g, h, -6);
}

// is this the place, and is the companion here with you?
export function taleHere(g, s) {
  const out = [];
  for (const id of g.player?.companions || []) {
    const h = g.heroes[id];
    if (h?.tale?.stage === 'go' && h.tale.place === s.id) out.push({ h, T: taleOf(h), present: withYou(g, h) });
  }
  return out;
}

export function optionOpen(g, o) { return !(o.fx.needGold && g.player.gold < o.fx.needGold); }

// apply the chosen ending. Returns { hours, leave } for the screen, which runs the hours and the farewell.
export function resolveTale(g, h, idx) {
  const T = taleOf(h), t = h.tale; if (!T || !t) return null;
  const o = T.choices[idx]; if (!o || !optionOpen(g, o)) return null;
  const fx = o.fx, s = g.settlements[t.place];
  if (fx.gold) g.player.gold = Math.max(0, g.player.gold + fx.gold);
  for (const k of ['honor', 'mercy', 'valor', 'generosity', 'calculating']) if (fx[k]) addTrait(g, k, fx[k] * 5);
  if (fx.renown) addRenown(g, fx.renown);
  if (fx.rel) changeRelation(g, h, fx.rel);
  for (const [sk, n] of Object.entries(fx.cskill || {})) raiseSkill(h, sk, Math.round(n / 10));
  for (const [sk, n] of Object.entries(fx.pskill || {})) {
    const me = g.heroes[g.player.heroId], cur = me?.skills?.[sk] || 0;
    giveSkillXp(g, sk, xpForLevel(cur + Math.round(n / 10)) - xpForLevel(cur));
  }
  if (fx.title) { h.title = fx.title; h.titleEarned = true; }
  if (fx.troops) {
    const root = recruitsFor(h.culture)[0], id = TROOPS[root]?.upgrades?.[0] || root;
    if (id) addTroops(playerParty(g), id, fx.troops);
  }
  if (fx.lord && s) { const lord = g.heroes[g.clans[s.owner]?.leader]; if (lord && !lord.isPlayer) changeRelation(g, lord, fx.lord); }
  if (fx.notables && s) for (const n of s.notables || []) changeRelation(g, n, fx.notables);
  if (fx.morale) (g.player.cheer ||= []).push({ label: Tt('{p1} için', { p1: h.name }), v: fx.morale, until: g.day + 5 });
  if (fx.crime && s) {
    const kid = g.kingdomOfSettlement(s)?.id;
    if (kid) { g.player.crimes ||= {}; g.player.crimes[kid] = (g.player.crimes[kid] || 0) + fx.crime; }
  }
  giveSkillXp(g, 'leadership', 40);
  t.stage = 'done'; t.choice = idx; t.doneDay = g.day;
  g.chronicle(Tt('{p1}, {p2} yolunda {p3} ile birlikte yürüdü: {p4}.', { p1: g.heroes[g.player.heroId]?.name || '', p2: s?.name || '', p3: h.name, p4: Tt(T.short) }));
  if (fx.leave) {
    for (const r of Object.keys(g.player.roles || {})) if (g.player.roles[r] === h.id) g.player.roles[r] = null;
    companionLeaves(g, h);
  }
  return { hours: fx.hours || 0, leave: !!fx.leave, after: o.after, title: fx.title || null };
}

function raiseSkill(h, sk, levels) {
  if (!h.skills || !levels) return;
  const to = Math.min(300, (h.skills[sk] || 0) + levels);
  h.skills[sk] = to;
  if (h.skillXp) h.skillXp[sk] = Math.max(h.skillXp[sk] || 0, xpForLevel(to));
}
