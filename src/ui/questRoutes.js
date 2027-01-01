// A clerk's estimate. Never reserve goods, issue movement orders, or advance
// time while the player is reading an offer. Recheck shelves in the journal.
import { GOODS } from '../data/goods.js';
import { playerParty, wageBreakdown } from '../sim/player.js';
import { plagued } from '../sim/plague.js';
import { availableUnits, tradeVenue, quoteGoods } from './marketQuote.js';

const distance = (a,b) => Math.hypot(a.x - b.x, a.y - b.y);
const thereAndBack = new Set(['retrieve_debt','find_person','relic_retrieval']);

// Require peaceful entry for recommended markets. A player may still elect
// to disguise themselves, join a siege or use another supplier.
export function openMarket(g, s) {
  if (!s || (s.kind !== 'town' && s.kind !== 'village')) return false;
  if (s.owner && s.owner === g.player.clan) return true;
  if (s.siege || (plagued(s) && s.plague.quarantine)) return false;
  const k = g.kingdomOfSettlement(s), pk = g.playerKingdomId();
  const crime = g.player.crimes?.[k?.id] || 0;
  const war = k && pk && g.atWar(pk, k.id);
  return s.kind === 'village' ? crime <= (war ? 30 : 50) : !war && crime <= 40;
}

// Keep the detour search local. Compare actual whole-stack quotes, including
// the rising price of the last few loads. A price is not a purchase limit.
function suppliers(g, sim, origin, to, gid, count) {
  const towns = g.settlementsNear(origin.x, origin.y, 500, ['town','village']);
  const options = [];
  for (const s of towns) {
    const stock = Math.floor((s.kind === 'town' ? s.market : s.store)?.[gid] || 0);
    if (!stock || !openMarket(g,s)) continue;
    const n = Math.min(count, stock);
    const via = distance(origin,s) + distance(s,to);
    options.push({ s, n, stock, via });
  }
  options.sort((a,b) => b.n - a.n || a.via - b.via);
  // Village pricing consults a town. Old towns can be missing newer goods;
  // Sim.price backfills these, so only give it a copy in that case.
  const preview = { price: (s,id) => sim.price(s.kind === 'town' && s.market?.[id] == null
    ? { ...s, market: { ...s.market } } : s, id) };
  const nearby = options.slice(0, 6);
  for (const o of nearby) {
    const v = tradeVenue(g, preview, o.s);
    o.cost = quoteGoods(g,v,gid,o.n,Infinity).total;
    o.score = o.via + o.cost * 0.25 + distance(origin,o.s) * 0.35;
  }
  return nearby.sort((a,b) => b.n - a.n || a.score - b.score);
}

// Preview speedRows on a private clock. The second leg starts at the first
// leg's arrival, so a dusk crossing, spring thaw or midnight can change it.
// The real party, inventory, calendar, and random streams are untouched.
function travelView(ctx, cargo, escort) {
  const g = Object.create(ctx.g);
  g.player = { ...ctx.g.player };
  if (escort) g.player.escort = true;
  if (cargo) {
    const inv = g.player.inventory, goods = { ...inv.goods };
    goods[cargo.good] = (goods[cargo.good] || 0) + cargo.count;
    g.player.inventory = { ...inv, goods };
  }
  return Object.assign(Object.create(ctx.sim), { g });
}

function leg(ctx, view, from, to, elapsed = 0) {
  if (distance(from,to) < 0.01) return 0;
  const { pf, g } = view, party = { ...playerParty(g) };
  const path = pf.find(from.x,from.y,to.x,to.y,20000,true);
  const last = path.at(-1);
  if (!last || Math.hypot(last[0]-to.x,last[1]-to.y) > 1) return Infinity;
  let hours = 0, { x, y } = from;
  for (const [u,v] of path) {
    const dx = u-x, dy = v-y, d = Math.hypot(dx,dy), heading = Math.atan2(dy,dx);
    const n = Math.ceil(d/8);
    for (let i = 0; i < n; i++) {
      party.x = x + dx*i/n; party.y = y + dy*i/n;
      const grade = pf.gradeAt(party.x,party.y,heading);
      let remaining = d/n;
      while (remaining > 1e-6) {
        const clock = ctx.g.hour + elapsed + hours;
        g.day = ctx.g.day + Math.floor(clock/24);
        g.hour = clock % 24;
        const { rise, set } = g.daylight;
        const next = g.hour < rise ? rise : g.hour < set ? set : 24;
        const rate = view.speedRows(party,true,grade).total;
        if (!(rate > 0)) return Infinity;
        // Avoid stalling one floating-point ulp before sunrise or midnight.
        const step = Math.min(remaining/rate, Math.max(1e-6, next-g.hour));
        remaining -= step*rate;
        hours += step;
      }
    }
    x = u; y = v;
  }
  return hours;
}

export function forecast(ctx, q, offer = false) {
  const { g, sim } = ctx, p = playerParty(g), to = g.settlements[q.to];
  if (!p || !to || !sim?.pf || q.from === q.to) return null;
  const cargo = q.kind === 'deliver_goods';
  const supplied = offer && q.giveGoods;
  const missing = cargo && !supplied ? Math.max(0, q.count - availableUnits(g,q.good)) : 0;
  const extra = supplied ? q.count : missing;
  const laden = travelView(ctx, extra && {good:q.good,count:extra}, offer && q.kind === 'caravan_guard');
  let source = null, hours = Infinity;
  if (missing && !supplied) {
    const light = travelView(ctx);
    const options = suppliers(g,sim,p,to,q.good,missing);
    for (const candidate of options.slice(0,3)) {
      if (offer && candidate.n < missing) break;
      const first = leg(ctx,light,p,candidate.s);
      if (!Number.isFinite(first)) continue;
      const second = leg(ctx,laden,candidate.s,to,first);
      if (!Number.isFinite(second)) continue;
      source = candidate;
      hours = first + second;
      break;
    }
  } else {
    hours = leg(ctx,laden,p,to);
    if (Number.isFinite(hours) && offer && thereAndBack.has(q.kind)) hours += leg(ctx,laden,to,g.settlements[q.from],hours);
  }
  const payroll = -wageBreakdown(g).reduce((sum, [,n]) => sum+n,0);
  const wages = Number.isFinite(hours) ? Math.floor((g.hour + hours)/24) * payroll : 0;
  return { source, missing, hours, wages, roundTrip: offer && thereAndBack.has(q.kind) };
}

// Terms are set exactly once, before the offer is printed. Existing contracts
// retain both their original deadlines and their original rewards.
export function settleTerms(ctx,q) {
  let plan = forecast(ctx,q,true);
  if (!plan) return null;
  if (q.kind === 'deliver_goods' && !q.giveGoods) {
    const base = GOODS[q.good].basePrice;
    if (plan.missing && (!plan.source || plan.source.cost > plan.missing * base * 1.75)) {
      // Scarcity: the merchant puts up the bales instead of offering a loss.
      q.giveGoods = true;
      plan = forecast(ctx,q,true);
    } else {
      const stockValue = (plan.source?.cost || 0) + (q.count - plan.missing) * base;
      q.fee = Math.round(q.gold - q.count * base * 0.35);
      q.gold = stockValue + q.fee;
    }
  }
  if (!Number.isFinite(plan.hours)) return plan;
  // Failure is checked on the morning *after* the due date. Budget a
  // weather margin, plus a second market day if the first shelf empties.
  const spare = plan.source ? 36 : 12;
  const days = Math.floor((ctx.g.hour + plan.hours * 1.2 + spare) / 24);
  q.deadline = Math.max(q.deadline, ctx.g.day + days);
  return plan;
}
