// Kingdom council (Divan): laws with real effects, proposals by clans, influence-weighted votes,
// the ruler's right to overrule. The player votes as a vassal and decides as a ruler.
import { t as Tt, tx as TXc, locale } from '../i18n/index.js';
import { clamp, hashStr, dist } from '../core/rng.js';

// Each law: who tends to like it (ruler / lords / commons, -1..1) and what it changes.
export const LAWS = {
  feudal:    { name: 'Tımar Hakkı',          desc: 'Toprak sahibi hanedanlar kendi tımarlarında daha çok söz sahibidir.', ruler: -0.6, lords: 0.9, commons: -0.2, mods: { clanInfluence: 0.3, loyalty: -0.2 } },
  crownGuard:{ name: 'Taht Muhafızları',     desc: 'Hükümdarın hazinesi kendi muhafız alayını besler.', ruler: 0.9, lords: -0.5, commons: 0, mods: { rulerInfluence: 1, clanInfluence: -0.1 } },
  marketFree:{ name: 'Pazar Muafiyeti',      desc: 'Şehir pazarlarına giren mallar gümrükten muaf.', ruler: -0.3, lords: -0.2, commons: 0.9, mods: { prosperity: 0.6, tax: -0.08 } },
  guildCharter:{ name: 'Lonca Beratları',    desc: 'Loncalar fiyatı ve çırağı kendileri belirler.', ruler: 0.1, lords: 0.3, commons: -0.4, mods: { tax: 0.1, loyalty: -0.25 } },
  borderForts:{ name: 'Uç Kaleleri Kanunu',  desc: 'Sınır kalelerine kireç, taş ve usta önceliği.', ruler: 0.4, lords: 0.4, commons: -0.2, mods: { build: 0.2, militia: 0.3 } },
  levy:      { name: 'Seferberlik Defteri',  desc: 'Her ocak savaşta bir delikanlı verir.', ruler: 0.6, lords: 0.3, commons: -0.8, mods: { militia: 0.8, loyalty: -0.4, prosperity: -0.3 } },
  almshouse: { name: 'İmaret ve Aşevleri',   desc: 'Hazineden yoksula çorba, yolcuya yatak.', ruler: -0.3, lords: -0.5, commons: 1, mods: { loyalty: 0.6, tax: -0.06 } },
  roadWardens:{ name: 'Yol Muhafızları',     desc: 'Kervan yollarında karakol ve derbentçiler.', ruler: 0.3, lords: 0, commons: 0.5, mods: { security: 0.5, tax: -0.03 } },
  heavyTithe:{ name: 'Ağır Öşür',            desc: 'Hasadın onda biri değil, beşte biri.', ruler: 0.7, lords: 0.5, commons: -1, mods: { tax: 0.18, loyalty: -0.7, prosperity: -0.4 } },
  council:   { name: 'Danışma Meclisi',      desc: 'Hükümdar her kararı hanedan reisleriyle tartışır.', ruler: -0.9, lords: 0.8, commons: 0.2, mods: { clanInfluence: 0.2, overruleCost: 1 } },
  absolute:  { name: 'Mutlak Taht',          desc: 'Hükümdarın sözü kanundur.', ruler: 1, lords: -0.9, commons: -0.2, mods: { rulerInfluence: 1.5, overruleCost: -0.5, loyalty: -0.15 } },
  ransomLaw: { name: 'Fidye Kanunu',         desc: 'Esir soylular adil bedelle ve hızla salıverilir.', ruler: 0.2, lords: 0.6, commons: 0, mods: { clanInfluence: 0.05 } },
};
export const LAW_IDS = Object.keys(LAWS);
const CONFLICTS = [['feudal', 'absolute'], ['council', 'absolute'], ['marketFree', 'heavyTithe'], ['almshouse', 'heavyTithe']];
export const conflictsWith = id => CONFLICTS.flatMap(([a, b]) => a === id ? [b] : b === id ? [a] : []);

export const PROPOSE_COST = 100;
// Peace instruments record the last protected day, including older saves
// and pacts signed until (exclusive) the day after it.
export function truceDays(g, k, o) {
  if (!k || !o || k === o) return 0;
  const until = Math.max(k.truces?.[o.id] || 0, o.truces?.[k.id] || 0);
  return until > 0 ? Math.max(0, until + 1 - g.day) : 0;
}
export function activeTruces(g, k) {
  return Object.values(g.kingdoms).filter(o => o.alive).map(o => [o, truceDays(g, k, o)]).filter(([, days]) => days);
}

// Autonomous rulers avoid a third front, including piling onto a weakened
// neighbour. An explicit player campaign or a defensive oath is a choice.
export function canCampaign(g, k, o) {
  return k !== o && o.alive && k.wars.length < 2 && o.wars.length < 2 &&
    !k.wars.includes(o.id) && !truceDays(g, k, o);
}

function validTreatyVote(g, k, d) {
  if (d.type !== 'war' && d.type !== 'peace') return true;
  const o = g.kingdoms[d.target];
  if (!k.alive || !o?.alive || o === k) return false;
  if (d.type === 'peace') return k.wars.includes(o.id);
  return d.proposer === g.player?.clan
    ? !k.wars.includes(o.id) && !truceDays(g, k, o)
    : canCampaign(g, k, o);
}
export const OVERRULE_BASE = 150;
export const VOTE_LEVELS = [{ id: 0, name: 'Sözlü destek', cost: 0, w: 1 }, { id: 1, name: 'Güçlü destek', cost: 30, w: 2.5 }, { id: 2, name: 'Tüm ağırlığımla', cost: 80, w: 5 }];

export function lawsOf(k) { return (k?.policies || []).map(x => typeof x === 'string' ? x : x?.id).filter(id => LAWS[id]); }
// Sum of a modifier over the laws of the kingdom that owns settlement/clan.
export function lawMod(g, k, key) { if (!k) return 0; let v = 0; for (const id of lawsOf(k)) v += LAWS[id].mods[key] || 0; return v; }
export function lawRows(g, k, key, scale = 1) { const rows = []; if (!k) return rows; for (const id of lawsOf(k)) { const m = LAWS[id].mods[key]; if (m) rows.push([Tt('Kanun: {p1}', { p1: TXc(LAWS[id].name) }), m * scale]); } return rows; }

function personality(c) { const h = hashStr(c.id); return ((h % 1000) / 1000 - 0.5); } // -0.5..0.5
function isRuler(k, c) { return k.ruler === c.id; }

// How much a clan wants the "yes" option of a decision (-100..100).
export function stance(g, sim, k, c, d) {
  const per = personality(c) * 40;
  const proposer = g.clans[d.proposer];
  const relP = proposer && proposer.id !== c.id ? leaderRelation(g, c, proposer) * 0.3 : (proposer?.id === c.id ? 60 : 0);
  if (d.type === 'enact' || d.type === 'repeal') {
    const L = LAWS[d.law]; if (!L) return 0;
    let s = (isRuler(k, c) ? L.ruler : L.lords) * 55 + L.commons * 10 * ((c.fiefs || []).length ? 1 : 0);
    if (d.type === 'repeal') s = -s;
    return clamp(s + per + relP, -100, 100);
  }
  const o = g.kingdoms[d.target]; if (!o) return 0;
  const ratio = sim.kingdomPower(k) / Math.max(1, sim.kingdomPower(o));
  const near = (c.fiefs || []).some(id => { const s = g.settlements[id]; return s && dist(s.x, s.y, o.x, o.y) < 1600; });
  if (d.type === 'war') return clamp((ratio - 1.1) * 60 - k.wars.length * 25 + (near ? 15 : -5) + per + relP, -100, 100);
  if (d.type === 'peace') return clamp((k.exhaustion[o.id] || 0) * 2 - (ratio - 1) * 40 + (near ? 10 : 0) + per + relP - 20, -100, 100);
  return 0;
}
function leaderRelation(g, a, b) { const ha = g.heroes[a.leader], hb = g.heroes[b.leader]; if (!ha || !hb) return 0; return (ha.relations?.[hb.id] ?? 0) || (b.id === g.player?.clan ? (ha.relation || 0) : 0); }

export function describeDecision(g, d) {
  const o = g.kingdoms[d.target];
  if (d.type === 'enact') return Tt('{p1} yürürlüğe girsin mi?', { p1: TXc(LAWS[d.law]?.name || '') });
  if (d.type === 'repeal') return Tt('{p1} kaldırılsın mı?', { p1: TXc(LAWS[d.law]?.name || '') });
  if (d.type === 'war') return Tt('{p1} üzerine savaş ilan edilsin mi?', { p1: o?.name || '?' });
  if (d.type === 'peace') return Tt('{p1} ile barış yapılsın mı?', { p1: o?.name || '?' });
  return '?';
}

// ---- proposing -------------------------------------------------------------------------------
export function propose(g, sim, k, clan, d, { free = false } = {}) {
  if (k.pending || !validTreatyVote(g, k, { ...d, proposer: clan.id })) return null;
  if (!free) { if ((clan.influence || 0) < PROPOSE_COST) return null; clan.influence -= PROPOSE_COST; }
  const dec = { ...d, id: `d${g.day}_${(k.decisionSeq = (k.decisionSeq || 0) + 1)}`, proposer: clan.id, day: g.day, until: g.day + 2, votes: {}, cost: free ? 0 : PROPOSE_COST };
  k.pending = dec;
  // AI clans make up their minds at once
  for (const cid of k.clans) {
    const c = g.clans[cid]; if (!c || cid === g.player?.clan) continue;
    const st = stance(g, sim, k, c, dec);
    const spend = Math.abs(st) > 55 && (c.influence || 0) > 120 ? 1 : 0;
    if (spend) c.influence -= VOTE_LEVELS[1].cost;
    dec.votes[cid] = { yes: st >= 0, w: (Math.abs(st) < 8 ? 0.5 : 1) * VOTE_LEVELS[spend].w * (1 + Math.log10(1 + (c.tier || 1))), stance: Math.round(st), spent: VOTE_LEVELS[spend].cost };
  }
  const youIn = g.player && k.clans.includes(g.player.clan);
  if (youIn) g.notify(Tt('Divan toplandı: {p1} Oyunu iki gün içinde ver.', { p1: describeDecision(g, dec) }), 'info', { type: 'council', id: k.id });
  return dec;
}
export function playerVote(g, k, yes, level = 0) {
  const d = k.pending; if (!d) return false;
  if (!validTreatyVote(g, k, d)) return false;
  const c = g.clans[g.player.clan]; const L = VOTE_LEVELS[level];
  if (!c || c.kingdom !== k.id || !k.clans.includes(c.id) || g.player.mercenaryOf ||
      g.day >= d.until || !L || typeof yes !== 'boolean') return false;
  const available = (c.influence || 0) + (d.votes[c.id]?.spent || 0);
  if (available < L.cost) return false;
  c.influence = available - L.cost;
  d.votes[c.id] = { yes, w: L.w * (1 + Math.log10(1 + (c.tier || 1))), spent: L.cost, player: true };
  return true;
}
export function tally(d) { let y = 0, n = 0; for (const v of Object.values(d.votes)) { if (v.yes) y += v.w; else n += v.w; } return { yes: y, no: n, passes: y > n }; }
export function overruleCost(g, k) { return Math.round(OVERRULE_BASE * (1 + lawMod(g, k, 'overruleCost')) + (k.clans.length * 8)); }

// Resolve a decision. overrule: null (none) | true (force yes) | false (force no).
export function resolve(g, sim, k, overrule = null) {
  const d = k.pending; if (!d) return null;
  // Two days can change the map. Never ratify a war after a truce was
  // signed, charge an override, or penalise the clans for a lapsed vote.
  if (!validTreatyVote(g, k, d)) {
    const refund = (id, amount) => {
      const c = g.clans[id];
      if (c && amount > 0) c.influence = (c.influence || 0) + amount;
    };
    refund(d.proposer, d.cost);
    for (const [cid, v] of Object.entries(d.votes)) refund(cid, v.spent);
    k.pending = null;
    if (k.clans.includes(g.player?.clan)) g.notify(locale().startsWith('en')
      ? 'The diplomatic situation changed. The council withdrew its motion and returned pledged influence.'
      : 'Şartlar değişti. Divan öneriyi geri çekti ve harcanan nüfuzu iade etti.', 'info', { type: 'council', id: k.id });
    return { passes: false, expired: true };
  }
  const t = tally(d);
  let passes = t.passes;
  const ruler = g.clans[k.ruler];
  if (overrule != null) {
    const cost = overruleCost(g, k);
    if (!ruler || ruler.id !== g.player?.clan || ruler.influence < cost) return null;
    passes = overrule; ruler.influence -= cost;
  }
  else if (ruler && ruler.id !== g.player?.clan) {
    // an AI ruler may overrule a council that goes against strong conviction
    const st = stance(g, sim, k, ruler, d);
    if (((st > 60 && !passes) || (st < -60 && passes)) && (ruler.influence || 0) > overruleCost(g, k) + 100 && sim.rng.chance(0.5)) {
      passes = st > 0; ruler.influence -= overruleCost(g, k); d.overruled = true;
    }
  }
  if (passes) apply(g, sim, k, d);
  // relations: clans on the losing side resent the proposer a little
  for (const [cid, v] of Object.entries(d.votes)) { if (v.yes !== passes && cid !== d.proposer) bump(g, cid, d.proposer, -2); else if (cid !== d.proposer) bump(g, cid, d.proposer, 1); }
  const rec = { day: g.day, text: describeDecision(g, d), passes, yes: Math.round(t.yes * 10) / 10, no: Math.round(t.no * 10) / 10, overruled: overrule != null || !!d.overruled, proposer: d.proposer };
  (k.councilLog ||= []).unshift(rec); if (k.councilLog.length > 30) k.councilLog.pop();
  k.pending = null;
  if (g.player && k.clans.includes(g.player.clan)) {
    const mine = d.votes[g.player.clan];
    g.notify(Tt('Divan kararı: {p1} — {p2}{p3}.{p4}', { p1: rec.text.replace(/ mi\?$| mı\?$/, ''), p2: TXc(passes ? 'KABUL' : 'RED'), p3: rec.overruled ? ' ' + TXc('(hükümdar iradesiyle)') : '', p4: mine ? ' ' + TXc(mine.yes === passes ? 'Senin dediğin oldu.' : 'Sesin bu kez duyulmadı.') : '' }), passes ? 'good' : 'info', { type: 'council', id: k.id });
  }
  return rec;
}
function bump(g, aClan, bClan, v) {
  const a = g.clans[aClan], b = g.clans[bClan]; if (!a || !b) return;
  const ha = g.heroes[a.leader], hb = g.heroes[b.leader]; if (!ha || !hb) return;
  if (b.id === g.player?.clan) ha.relation = clamp((ha.relation || 0) + v, -100, 100);
  else { ha.relations ||= {}; ha.relations[hb.id] = clamp((ha.relations[hb.id] || 0) + v, -100, 100); }
}
function apply(g, sim, k, d) {
  if (d.type === 'enact') {
    k.policies = lawsOf(k).filter(id => !conflictsWith(d.law).includes(id));
    if (!k.policies.includes(d.law)) k.policies.push(d.law);
    g.chronicle(Tt('{p1} divanı {p2} kanununu kabul etti.', { p1: k.name, p2: LAWS[d.law].name }));
  } else if (d.type === 'repeal') {
    k.policies = lawsOf(k).filter(id => id !== d.law);
    g.chronicle(Tt('{p1} divanı {p2} kanununu kaldırdı.', { p1: k.name, p2: LAWS[d.law].name }));
  } else if (d.type === 'war') { const o = g.kingdoms[d.target]; if (o && !k.wars.includes(o.id)) sim.declareWar(k, o); }
  else if (d.type === 'peace') { const o = g.kingdoms[d.target]; if (o && k.wars.includes(o.id)) sim.makePeace(k, o); }
}

// Options a clan could bring to the council right now.
export function proposalOptions(g, sim, k) {
  const out = [];
  const have = lawsOf(k);
  for (const id of LAW_IDS) out.push(have.includes(id) ? { type: 'repeal', law: id } : { type: 'enact', law: id });
  for (const oid of k.wars) out.push({ type: 'peace', target: oid });
  for (const o of Object.values(g.kingdoms)) if (o.alive && o !== k && !k.wars.includes(o.id) && !truceDays(g,k,o) && dist(o.x, o.y, k.x, k.y) < 2200) out.push({ type: 'war', target: o.id });
  return out;
}

// Daily: AI clans bring proposals, decisions come due.
export function councilDay(g, sim, k) {
  if (!k.alive) return;
  if (typeof k.policies?.[0] !== 'string' && k.policies?.length) k.policies = lawsOf(k);
  if (!k.policies) k.policies = [];
  if (!k.policies.length && !k.seededLaws && !k.councilLog?.length) { const h = hashStr(k.id); const a = LAW_IDS[h % LAW_IDS.length], b = LAW_IDS[(h >>> 5) % LAW_IDS.length]; k.policies = [a]; if (b !== a && !conflictsWith(a).includes(b)) k.policies.push(b); }
  k.seededLaws = true;
  // influence trickle from laws
  const ri = lawMod(g, k, 'rulerInfluence'), ci = lawMod(g, k, 'clanInfluence');
  for (const cid of k.clans) { const c = g.clans[cid]; if (!c) continue; c.influence = (c.influence || 0) + (cid === k.ruler ? ri : ci * Math.min(3, (c.fiefs || []).length)); }
  if (k.pending) {
    if (!validTreatyVote(g, k, k.pending)) { resolve(g, sim, k); return; }
    if (g.day >= k.pending.until) {
      const playerRuler = k.ruler === g.player?.clan;
      if (playerRuler && !k.pending.awaitingRuler) { k.pending.awaitingRuler = true; g.notify(Tt('Divan oyunu verdi: {p1} Son söz senin.', { p1: describeDecision(g, k.pending) }), 'info', { type: 'council', id: k.id }); }
      else if (!playerRuler || g.day >= k.pending.until + 3) resolve(g, sim, k);
    }
    return;
  }
  if (!sim.rng.chance(0.035)) return;
  const cands = k.clans.map(id => g.clans[id]).filter(c => c && c.id !== g.player?.clan && (c.influence || 0) >= PROPOSE_COST + 20);
  if (!cands.length) return;
  const c = sim.rng.pick(cands);
  const opts = proposalOptions(g, sim, k)
    .filter(d => d.type !== 'war' || canCampaign(g, k, g.kingdoms[d.target]))
    .map(d => [d, stance(g, sim, k, c, { ...d, proposer: c.id })]).filter(([, s]) => s > 35);
  if (!opts.length) return;
  opts.sort((a, b) => b[1] - a[1]);
  const pick = opts[Math.min(opts.length - 1, Math.floor(sim.rng.next() * Math.min(3, opts.length)))][0];
  propose(g, sim, k, c, pick);
}
