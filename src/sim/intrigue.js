// Intrigue: lies that need more lies, tales you pay to spread, and secrets someone had to go and fetch.
import { t as Tt } from '../i18n/index.js';
import { remember } from './memory.js';
// Nothing here is free and nothing is certain. A lie buys goodwill now and a debt later; a secret costs a
// companion's days and a little of your soul when you use it.
import { clamp, RNG, hash, hashStr } from '../core/rng.js';
import { troopCount } from './game.js';

const hero = g => g.heroes[g.player.heroId];
const roll = (g, key, salt = 0) => new RNG(hash(g.day, hashStr(key), salt));
const rel = (h, d) => { h.relation = clamp((h.relation || 0) + d, -100, 100); };

// ---- lies ----------------------------------------------------------------------------------------
export const LIES = {
  lineage: { label: 'Dedelerimin eski bir beylik soyundan geldiğini söyle', rel: 8, risk: 1.2,
    say: 'Dedemin dedesi, bu topraklar daha kimsenin değilken sancak taşıyanlardandı. Soyumuz yoksulluğa düştü ama kanımız aynı.' },
  deeds: { label: 'Hiç kazanmadığın bir zaferden söz et', rel: 4, risk: 0.8,
    say: 'Geçen bahar kırk adamla iki yüz haydudu boğazda kıstırdık. Duymadın mı? Türküsü bile yakıldı.' },
  friend: { label: 'Hükümdarla yakın dost olduğunu ima et', rel: 6, risk: 1,
    say: 'Hükümdarla aynı sofrada az ekmek bölmedik. Selamını getirdim.' },
};
const liesOf = g => (g.player.lies ||= []);
export function canLie(g, lord, kind) {
  if (!LIES[kind]) return false;
  if (liesOf(g).some(l => l.lord === lord.id && l.kind === kind)) return false;
  if (kind === 'lineage' && (g.clans[g.player.clan]?.tier || 0) > 2) return false; // a known house cannot invent a past
  return true;
}
export function tellLie(g, lord, kind) {
  if (!canLie(g, lord, kind)) return null;
  const L = LIES[kind];
  const calc = hero(g).traits?.calculating || 0;
  const r = roll(g, lord.id + kind).next();
  const believed = r < clamp(0.55 + calc * 0.1 + (hero(g).skills?.charm || 0) / 600 - liesOf(g).length * 0.04, 0.2, 0.92);
  if (!believed) { rel(lord, -4); return { believed: false }; }
  rel(lord, L.rel);
  liesOf(g).push({ lord: lord.id, kind, day: g.day, chain: 1, doubt: false });
  return { believed: true, rel: L.rel };
}
// How likely a lie is to be questioned today. More lies, longer chains and a louder name draw the eye.
export function lieRisk(g, lie) {
  const n = liesOf(g).length, calc = hero(g).traits?.calculating || 0;
  const loud = (g.player.loudUntil || 0) > g.day ? 1.6 : 1;
  return 0.006 * LIES[lie.kind].risk * (1 + 0.4 * (n - 1)) * (1 + 0.6 * (lie.chain - 1)) * loud * (1 - 0.15 * calc);
}
export const DOUBT_DAYS = 12;
// once a day: some lies are questioned; a doubt left unanswered becomes the truth coming out
export function liesDaily(g) {
  const out = [];
  for (const lie of [...liesOf(g)]) {
    const lord = g.heroes[lie.lord];
    if (!lord?.alive) { g.player.lies = liesOf(g).filter(l => l !== lie); continue; }
    if (!lie.doubt) {
      if (roll(g, lie.lord + lie.kind, lie.chain).next() < lieRisk(g, lie)) { lie.doubt = true; lie.doubtDay = g.day; out.push({ type: 'doubt', lord, lie }); }
    } else if (g.day - lie.doubtDay > DOUBT_DAYS) out.push({ type: 'exposed', lord, ...expose(g, lie) });
  }
  return out;
}
export function doubtFor(g, lord) { return liesOf(g).find(l => l.lord === lord.id && l.doubt); }
// face the question: tell a bigger lie, or own up
export function answerDoubt(g, lie, how) {
  const lord = g.heroes[lie.lord];
  if (how === 'confess') {
    rel(lord, -6); g.player.lies = liesOf(g).filter(l => l !== lie);
    return { confessed: true };
  }
  const r = roll(g, lie.lord, 99 + lie.chain).next();
  const holds = r < clamp(0.7 - lie.chain * 0.12 + (hero(g).skills?.charm || 0) / 800, 0.15, 0.85);
  if (!holds) return { holds: false, ...expose(g, lie) };
  lie.chain++; lie.doubt = false; lie.day = g.day;
  return { holds: true, chain: lie.chain };
}
export function expose(g, lie) {
  const lord = g.heroes[lie.lord];
  const hit = Math.min(45, 15 * lie.chain);
  if (lord) { rel(lord, -hit); remember(g, lord, 'lied'); }
  g.player.lies = liesOf(g).filter(l => l !== lie);
  // word travels within his realm: everyone else you lied to there starts asking too
  const k = lord && g.kingdomOfClan?.(lord.clan);
  for (const l of liesOf(g)) { const o = g.heroes[l.lord]; if (o && k && g.kingdomOfClan(o.clan)?.id === k.id && !l.doubt) { l.doubt = true; l.doubtDay = g.day; } }
  const renown = -Math.min(40, 8 * lie.chain);
  const c = g.clans[g.player.clan]; if (c) c.renown = Math.max(0, (c.renown || 0) + renown);
  return { hit, renown, chain: lie.chain };
}

// ---- gossip for hire ------------------------------------------------------------------------------
export const GOSSIP = {
  praise: { label: 'Adını yaydır', cost: 90, tip: 'Hancı ve müdavimleri senin yiğitliklerini abartarak anlatır. Ünün artar, ama adın ne kadar çok anılırsa yalanların da o kadar çok sorgulanır.' },
  slander: { label: 'Bir bey hakkında kara çaldır', cost: 160, tip: 'Seçtiğin beyin hanedanı nüfuz kaybeder. İz sürülürse bey sana ağır düşman olur.' },
};
export function gossipCost(g, kind) { return Math.round(GOSSIP[kind].cost * (1 + (g.clans[g.player.clan]?.tier || 0) * 0.15)); }
export function gossipWait(g, s) {
  const last = g.player.gossipAt?.[s.id];
  return last == null ? 0 : Math.max(0, 7 - (g.day - last));
}
export function spreadGossip(g, s, kind, target) {
  if (kind === 'slander' && !target) return null;
  const cost = gossipCost(g, kind);
  if (g.player.gold < cost) return null;
  const soon = gossipWait(g, s);
  if (soon) return { soon };
  (g.player.gossipAt ||= {})[s.id] = g.day; g.player.gold -= cost;
  const rng = roll(g, s.id + kind, 3);
  if (kind === 'praise') {
    const renown = rng.int(3, 7);
    const c = g.clans[g.player.clan]; if (c) c.renown = (c.renown || 0) + renown;
    g.player.loudUntil = g.day + 20;
    return { cost, renown };
  }
  const tc = g.clans[target.clan];
  const loss = Math.min(tc?.influence || 0, rng.int(15, 35));
  if (tc) tc.influence = (tc.influence || 0) - loss;
  const traced = rng.next() < clamp(0.3 - (hero(g).skills?.roguery || 0) / 700, 0.05, 0.3);
  if (traced) { rel(target, -20); remember(g, target, 'slandered'); }
  return { cost, loss, traced, target };
}

// ---- informants and spies ---------------------------------------------------------------------------
// A hancı will sell what his guests let slip about a lord's whereabouts. A companion sent to a lord's
// household may come back with something worth more, or not come back whole.
export const INTEL_COST = 45;
export function buyIntel(g, lord) {
  if (g.player.gold < INTEL_COST) return null;
  g.player.gold -= INTEL_COST;
  const p = lord.party ? g.parties[lord.party] : null;
  const near = p ? (g.settlementsNear(p.x, p.y, 160) || []).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0] : null;
  const where = lord.prisonerOf ? 'zindanda' : p ? (near ? Tt('{p1} yakınlarında', { p1: near.name }) : 'yollarda') : (g.settlements[lord.location]?.name || 'sarayında');
  return { where, men: p ? troopCount(p) : 0, army: !!p?.army };
}
export const SECRETS = {
  debt: { name: 'ağır borçları', blurb: 'Tefecilere hanedanının adını rehin vermiş.' },
  letter: { name: 'düşmanla yazışması', blurb: 'Düşman sarayına mühürsüz mektuplar gidip geliyor.' },
  affair: { name: 'gizli ilişkisi', blurb: 'Saray içinde, eşinin bilmediği bir yakınlık.' },
  coward: { name: 'savaştan kaçışı', blurb: 'Bir savaşta adamlarını bırakıp kaçmış; tanıklar susturulmuş.' },
};
export const SPY_DAYS = [5, 10];
export function canSpy(g, c, lord) {
  if (!c?.alive || !c.wanderer || c.mission || c.prisonerOf || c.governorOf || c.caravan || !g.player.companions.includes(c.id)) return { ok: false, why: 'Bu iş için güvendiğin bir yoldaş gerek.' };
  if ((g.player.missions || []).some(m => m.lord === lord.id)) return { ok: false, why: 'Birini zaten onun sarayına gönderdin.' };
  return { ok: true };
}
export function sendSpy(g, c, lord) {
  if (!canSpy(g, c, lord).ok) return null;
  const rng = roll(g, c.id + lord.id);
  const m = { comp: c.id, lord: lord.id, until: g.day + rng.int(SPY_DAYS[0], SPY_DAYS[1]), female: !!c.female };
  (g.player.missions ||= []).push(m);
  g.player.companions = g.player.companions.filter(id => id !== c.id);
  c.party = null; c.mission = true;
  return m;
}
export function spyOdds(g, c, lord) {
  const sk = ((c.skills?.roguery || 0) + (c.skills?.charm || 0)) / 500;
  return clamp(0.3 + sk + (c.female ? 0.12 : 0) - (lord.traits?.calculating || 0) * 0.08, 0.1, 0.85);
}
export function missionsDaily(g) {
  const out = [];
  for (const m of [...(g.player.missions || [])]) {
    if (g.day < m.until) continue;
    g.player.missions = g.player.missions.filter(x => x !== m);
    const c = g.heroes[m.comp], lord = g.heroes[m.lord];
    if (!c) continue;
    c.mission = false;
    if (!c.alive || c.isPlayer || c.prisonerOf || c.caravan || c.governorOf) continue;
    if (!g.player.companions.includes(c.id)) g.player.companions.push(c.id);
    c.party = g.player.partyId;
    if (!lord?.alive) { out.push({ c, lord, none: true }); continue; }
    const rng = roll(g, m.comp + m.lord, 5);
    if (rng.next() < spyOdds(g, c, lord)) {
      const kind = rng.pick(Object.keys(SECRETS));
      (g.player.secrets ||= []).push({ lord: lord.id, kind, day: g.day });
      out.push({ c, lord, kind });
    } else {
      rel(lord, -10); c.hp = Math.max(10, (c.hp ?? 100) - rng.int(10, 30));
      out.push({ c, lord, caught: true });
    }
  }
  return out;
}
export const secretsOn = (g, lord) => (g.player.secrets || []).filter(s => s.lord === lord.id);
export function useSecret(g, secret, how) {
  const lord = g.heroes[secret.lord]; if (!lord) return null;
  g.player.secrets = g.player.secrets.filter(s => s !== secret);
  const clan = g.clans[lord.clan];
  if (how === 'blackmail') {
    const gold = Math.round(clamp((clan?.gold || 0) * 0.12, 200, 2500));
    if (clan) clan.gold = Math.max(0, clan.gold - gold);
    g.player.gold += gold; rel(lord, -35); remember(g, lord, 'blackmail');
    return { gold };
  }
  if (how === 'protect') { // tell him you know, and that it stays with you
    rel(lord, 12); remember(g, lord, 'kept');
    return { rel: 12 };
  }
  if (how === 'reveal') { // to his ruler
    if (clan) clan.influence = Math.max(0, (clan.influence || 0) - 40);
    const k = g.kingdomOfClan?.(lord.clan); const ruler = k && g.heroes[g.clans[k.ruler]?.leader];
    if (ruler && ruler !== lord) rel(ruler, 10);
    const traced = roll(g, secret.lord, 77).next() < 0.5; if (traced) rel(lord, -40);
    return { traced, ruler };
  }
  return null;
}
