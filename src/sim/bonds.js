// Only ids and shared days are saved. A caravan journey pauses a quarrel as
// well as a courtship. No global random stream is consumed by these stories.
import { clamp, hashStr } from '../core/rng.js';
import { locale } from '../i18n/index.js';
import { addItem, recomputePower } from './player.js';
import { companionLeaves, rivalPair } from './standing.js';
import { isPitched } from './camp.js';
import { recordDeed } from './annals.js';

const say = (tr, en) => locale().startsWith('en') ? en : tr;
const party = g => g.parties?.[g.player.partyId];
const free = g => !!party(g) && !party(g).prisonerHold && !g.player.enlisted && !g.heroes[g.player.heroId]?.prisonerOf;
const hired = (g, h) => h?.alive && (h.wanderer || h.rise) && !h.isPlayer && h.id !== g.player.heroId && h.companionOf === g.player.clan;
const present = (g, h) => hired(g, h) && !h.prisonerOf && !h.governorOf && !h.caravan &&
  (!h.party || h.party === g.player.partyId) && g.player.companions?.includes(h.id);
const fresh = (a, b) => ({ a, b, days: 0, score: 0 });
const friend = r => r.score >= 22;
const rivals = r => r.score <= -18;
const morale = r => r.love ? 2 : friend(r) ? 1 : rivals(r) ? -1 : 0;
const travelling = (g, r) => present(g, g.heroes[r.a]) && present(g, g.heroes[r.b]);
const hungry = g => g.player.unpaid || party(g)?.starving;
const mismatch = (a, b) => rivalPair([a, b])?.t;

// Project newly hired pairs without writing to the save just for reading a page.
export function bondRows(g) {
  const ids = [...new Set(g.player.companions || [])].filter(id => present(g, g.heroes[id])).sort();
  const rows = [], saved = new Map((g.player.bonds || []).map(r => [r.a + '|' + r.b, r]));
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const r = saved.get(ids[i] + '|' + ids[j]) || fresh(ids[i], ids[j]);
    const a = g.heroes[r.a], b = g.heroes[r.b];
    rows.push({ r, a, b, kind: r.love ? 'love' : friend(r) ? 'friends' : rivals(r) ? 'rivals' : 'fellows',
      rift: mismatch(a, b), morale: morale(r) });
  }
  return rows.sort((x, y) => (x.r.warning?.left ?? 99) - (y.r.warning?.left ?? 99) || x.r.score - y.r.score);
}

// One capped entry, refreshed in place of yesterday's. Use the same three-day
// weight as a fresh camp memory so a +1 friendship actually counts as +1.
export function bondMorale(g) {
  if (!free(g) || !g.player.bonds?.length) return 0;
  return clamp(g.player.bonds.reduce((n, r) => n + (travelling(g, r) ? morale(r) : 0), 0), -3, 3);
}
function updateMorale(g) {
  const p = g.player;
  const v = bondMorale(g);
  if (!v && !p.cheer?.some(c => c.bonds)) return;
  p.cheer = (p.cheer || []).filter(c => !c.bonds);
  if (v) p.cheer.push({ bonds: true, label: say('Yoldaş bağları', 'Companion bonds'), v, until: g.day + 3 });
}

function kin(g, h) {
  const ids = new Set([h.id]);
  for (const id of [h.father, h.mother]) if (id) {
    ids.add(id);
    for (const gp of [g.heroes[id]?.father, g.heroes[id]?.mother]) if (gp) ids.add(gp);
  }
  return ids;
}
function canLove(g, a, b) {
  if (a.spouse || b.spouse || !!a.female === !!b.female || g.age(a) < 18 || g.age(b) < 18 || Math.abs(g.age(a) - g.age(b)) > 18) return false;
  const family = kin(g, a);
  return ![...kin(g, b)].some(id => family.has(id));
}

function settle(g, r) {
  const a = g.heroes[r.a], b = g.heroes[r.b];
  r.score = Math.max(0, r.score + 12);
  r.truce = 21;
  delete r.warning;
  recordDeed(g, a.name + ' ile ' + b.name + ' ateş başında helalleşti.',
    a.name + ' and ' + b.name + ' made peace by the fire.', a.id);
}

export function talkStatus(g, r) {
  if (!free(g) || !travelling(g, r)) return 'away';
  if (!isPitched(g) && !party(g).inSettlement) return 'road';
  if (g.player.bondTalkDay === g.day) return 'today';
  if (!r.warning && r.days < (r.nextTalk || 0)) return 'rest';
  return r.score >= 100 ? 'full' : 'ready';
}

export function talkTogether(g, id, other) {
  const row = bondRows(g).find(({ r }) => r.a === id && r.b === other);
  if (!row || talkStatus(g, row.r) !== 'ready') return false;
  const { r } = row;
  const records = g.player.bonds ||= [];
  if (!records.includes(r)) records.push(r);
  if (rivals(r)) settle(g, r);
  else r.score = Math.min(100, r.score + 10);
  r.nextTalk = r.days + 7;
  g.player.bondTalkDay = g.day;
  updateMorale(g);
  return true;
}

// Reuse the two actual speakers of the event, even when their ids are reversed.
export function campBond(g, pair, event, fx) {
  if (pair.length !== 2 || !['rivals', 'brawl'].includes(event)) return;
  const [a, b] = pair.map(h => h.id).sort();
  const row = bondRows(g).find(({ r }) => r.a === a && r.b === b);
  if (!row) return;
  const { r } = row;
  const records = g.player.bonds ||= [];
  if (!records.includes(r)) records.push(r);
  if (fx.sideA || fx.sideB) {
    r.score = Math.max(-100, r.score - 12);
    if (r.score < 12) delete r.love;
    r.truce = 0;
  } else if (rivals(r)) settle(g, r);
  else r.score = Math.min(100, r.score + (fx.relComp > 0 ? 10 : 5));
  updateMorale(g);
}

function mayQuit(g, h) {
  return !h.rise && h.id !== g.player.successor && h.id !== g.clans[g.player.clan]?.leader && !h.spouse && !h.children?.length &&
    !['ask', 'go'].includes(h.tale?.stage) && (h.hp ?? 100) > 25 &&
    (h.relation < 0 || (h.relation <= 10 && hungry(g)));
}
function leave(g, h, rival) {
  for (const id of Object.values(h.equip || {})) if (id) addItem(g, id);
  h.equip = {};
  h.warned = null;
  recomputePower(g, h);
  for (const [role, id] of Object.entries(g.player.roles || {})) if (id === h.id) g.player.roles[role] = null;
  companionLeaves(g, h);
  g.player.bonds = g.player.bonds.filter(r => r.a !== h.id && r.b !== h.id);
  g.player.lastBondExit = g.day;
  const tr = h.name + ', ' + rival.name + ' ile geçinemeyince bölükten ayrıldı. Eşyalarını sana bıraktı.';
  const en = h.name + ' left the company after a feud with ' + rival.name + ', leaving their gear with you.';
  g.notify(say(tr, en), 'war', { type: 'hero', id: h.id }, true);
  recordDeed(g, tr, en, h.id);
}

export function bondsDay(g) {
  const p = g.player;
  if (!p || p.bondDay === g.day) return;
  p.bondDay = g.day;
  if (!p.bonds?.length && !(p.companions?.length >= 2)) return updateMorale(g);
  const retained = (p.bonds || []).filter(r => hired(g, g.heroes[r.a]) && hired(g, g.heroes[r.b]));
  const rows = bondRows(g);
  p.bonds = [...retained.filter(r => !travelling(g, r)), ...rows.map(row => row.r)];
  const taken = new Set();
  for (const r of p.bonds) if (r.love) {
    if (r.score < 12 || !canLove(g, g.heroes[r.a], g.heroes[r.b])) delete r.love;
    else { taken.add(r.a); taken.add(r.b); }
  }
  if (!free(g)) return updateMorale(g);
  const wins = (p.recentWins || 0) > (p.recentLosses || 0);
  const hardship = hungry(g) || (party(g).morale ?? 60) < 35;
  let departed;
  for (const { r, a, b, rift } of rows) {
    if (departed === a || departed === b) continue;
    r.days++;
    let delta = rift && !r.truce ? -1 : 1;
    if (hardship) delta -= 2;
    else if (wins || isPitched(g)) delta++;
    if (r.truce) r.truce--;
    r.score = clamp(r.score + delta, -100, 100);
    if (r.love && r.score < 12) delete r.love;
    if (r.score >= 45 && r.days >= 28 && !taken.has(a.id) && !taken.has(b.id) && canLove(g, a, b) &&
        hashStr(g.seed + '|' + r.a + '|' + r.b + '|' + Math.floor(r.days / 28)) % 3 === 0) {
      r.love = true;
      taken.add(a.id); taken.add(b.id);
      const tr = a.name + ' ile ' + b.name + ' birbirine gönül verdi.';
      const en = a.name + ' and ' + b.name + ' have fallen in love.';
      g.notify(say(tr, en), 'good', { type: 'hero', id: a.id });
      recordDeed(g, tr, en, a.id);
    }
    if (r.warning && (!rivals(r) || !mayQuit(g, g.heroes[r.warning.id]) || taken.has(a.id) || taken.has(b.id))) delete r.warning;
    if (r.warning && --r.warning.left <= 0) {
      const h = g.heroes[r.warning.id];
      leave(g, h, h === a ? b : a);
      departed = h;
    }
  }
  // Only one ultimatum at a time. A loyal, paid and fed company can disagree
  // for years without anyone walking out.
  if (g.day - (p.lastBondExit ?? -60) >= 60 && !p.bonds.some(r => r.warning)) {
    for (const { r, a, b } of rows) {
      if (r.score > -42 || r.days < 21 || taken.has(a.id) || taken.has(b.id)) continue;
      const h = [a, b].filter(c => mayQuit(g, c)).sort((x, y) => x.relation - y.relation)[0];
      if (!h) continue;
      r.warning = { id: h.id, left: 7 };
      const other = h === a ? b : a;
      g.notify(say(h.name + ' ayrılmayı düşünüyor. Yedi gün içinde ' + other.name + ' ile arasını düzelt.',
        h.name + ' may leave. You have seven days to make peace with ' + other.name + '.'),
      'war', { type: 'hero', id: h.id }, true);
      break;
    }
  }
  updateMorale(g);
}
