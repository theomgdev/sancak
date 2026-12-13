// A lord's troubles: short of bread, behind on pay, thin in the ranks, low in spirit. Lords live by the
// same rules as you (they eat, their clan pays them, they buy bread and men with gold), so these troubles
// are real. You only see them up close with a good scout, or when a hancı sells you what his guests said.
// A lord whose men have gone unpaid can lose some of them to you, for a price and a stain on your name.
import { clamp, RNG, hash, hashStr } from '../core/rng.js';
import { TROOPS } from '../data/troops.js';
import { troopCount, healthyCount, addTroops, removeTroops } from './game.js';

export const STRAINS = {
  hungry: { label: 'Erzağı azalmış', tip: 'Birkaç günlük ekmeği kalmış. Çevresindeki köyler yanarsa ikmale dönmek zorunda kalır.' },
  unpaid: { label: 'Askerleri maaş alamadı', tip: 'Hanedanının kesesi boşalmış. Maaşsız asker ya kaçar ya da daha iyi teklife kulak verir.' },
  thin: { label: 'Safları seyrek', tip: 'Bölüğü olması gerekenin yarısı bile değil.' },
  weary: { label: 'Askerinin morali bozuk', tip: 'Morali bozuk asker ilk sarsıntıda dağılır.' },
};
export const SCOUT_SEE = 40;      // scouting skill that lets your outriders read a lord's camp
export const INTEL_DAYS = 5;      // what a hancı tells you stays good this long
export const FOOD_PRICE = 9;      // a lord pays the town for each unit of bread, like you do

export function strainsOf(g, p, limit) {
  if (!p || p.kind !== 'lord') return [];
  const out = [], n = troopCount(p);
  if (p.starving || p.food < n * 0.05 * 1.5) out.push('hungry');
  if ((p.unpaid || 0) > 0) out.push('unpaid');
  if (limit && healthyCount(p) < limit * 0.45) out.push('thin');
  if ((p.morale ?? 50) < 30) out.push('weary');
  return out;
}
// can you see them? a close look by a skilled scout, or a fresh word bought in a tavern
export function strainSeen(g, p, pp, sight) {
  if (!p?.leader || !pp) return false;
  if ((g.player.intelOn?.[p.leader] ?? -1) >= g.day) return true;
  const sc = g.heroes[g.player.heroId]?.skills?.scouting || 0;
  return sc >= SCOUT_SEE && Math.hypot(p.x - pp.x, p.y - pp.y) <= (sight || 10) * 0.8;
}
export function noteIntel(g, lordId) { (g.player.intelOn ||= {})[lordId] = g.day + INTEL_DAYS; }
export function strainLine(ids) { return ids.map(i => STRAINS[i].label).join(', '); }

// a lord buys bread in town with his clan's gold; what the clan cannot pay for, he goes without
export function lordBuysFood(g, p, days = 12) {
  const c = g.clans[p.clan];
  const want = Math.max(0, troopCount(p) * 0.05 * days - (p.food || 0));
  if (!want) return 0;
  const afford = c ? Math.min(want, Math.max(0, c.gold) / FOOD_PRICE) : want;
  p.food = (p.food || 0) + afford;
  if (c) c.gold -= Math.round(afford * FOOD_PRICE);
  return afford;
}
// daily pay: an unpaid day is counted; long arrears bleed men away on their own
export function lordPayday(g, p, rng) {
  const c = g.clans[p.clan];
  const wage = p.troops.reduce((a, t) => a + t.count * (TROOPS[t.id]?.wage || 1), 0);
  if (!c) return true;
  if (c.gold >= wage) { c.gold -= wage; p.unpaid = 0; return true; }
  c.gold = 0; p.unpaid = (p.unpaid || 0) + 1;
  if (p.unpaid >= 3 && rng.next() < 0.5) {
    const t = rng.pick(p.troops.filter(t => t.count > 0));
    if (t) removeTroops(p, t.id, Math.max(1, Math.ceil(t.count * 0.04)));
  }
  return false;
}

// luring unpaid men: only the lower ranks listen, a quarter of them at most, for a month's pay up front
export function lureOffer(g, p, room) {
  if ((p.unpaid || 0) < 2 || room <= 0) return null;
  const stacks = []; let men = 0, cost = 0;
  for (const t of p.troops) {
    const tr = TROOPS[t.id]; if (!tr || tr.tier > 3) continue;
    const k = Math.min(Math.floor((t.count - (t.wounded || 0)) * 0.25), room - men);
    if (k <= 0) continue;
    stacks.push([t.id, k]); men += k; cost += k * Math.max(1, tr.wage) * 10;
    if (men >= room) break;
  }
  if (!men) return null;
  return { men, cost: Math.round(cost), stacks };
}
export function lureOdds(g) {
  const rog = g.heroes[g.player.heroId]?.skills?.roguery || 0;
  return clamp(0.55 + rog / 400, 0.55, 0.85);
}
// returns { ok, men, cost, caught }: caught means the lord heard of it; the men still come if ok
export function lure(g, p, pp, room) {
  const o = lureOffer(g, p, room); if (!o || g.player.gold < o.cost) return null;
  const rng = new RNG(hash(g.day, hashStr(p.id), 77));
  const ok = rng.next() < lureOdds(g);
  const caught = !ok || rng.next() < 0.35;
  if (ok) {
    g.player.gold -= o.cost;
    for (const [id, k] of o.stacks) { removeTroops(p, id, k); addTroops(pp, id, k); }
  }
  return { ok, men: ok ? o.men : 0, cost: ok ? o.cost : 0, caught };
}
