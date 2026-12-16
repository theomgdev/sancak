// Ordered caravans own a physical cargo and settle every unit at the current
// market price. Automatic caravans instead remit a commission on abstract capital.
// The hand-off between those two economies must never cash out unpaid stock.
import { GOOD_IDS, GOODS } from '../data/goods.js';
import { logIncome, caravanProfitMul, playerCaravans, depositCargo } from './economy.js';
import { playerParty } from './player.js';
import { plagued } from './plague.js';
import { recordDeed, freeParty } from './annals.js';

export const HOUSES = [
  { name: 'Buğdaycılar', categories: ['food', 'animal'], charge: 'horse', field: 'vert' },
  { name: 'Dokumacılar', categories: ['raw', 'processed'], charge: 'tamga1', field: 'azure' },
  { name: 'Sarrafân', categories: ['luxury'], charge: 'sun', field: 'purpure' },
];
export const STORE = { price: 480, cap: 100 };
export const BOND = { days: 16, deposit: 75, reward: 180, amount: 12, partnership: 28 };
const mine = (g, p) => p?.kind === 'caravan' && p.owner === 'player' && g.parties[p.id] === p;
const ledger = g => g.player.merchant ||= { warehouses: {}, families: HOUSES.map(() => ({ sold: 0, wins: 0 })), sold: 0 };
const int = (n, cap) => Number.isInteger(n) && n > 0 && n <= cap;
const near = (p, s) => Math.hypot(p.x - s.x, p.y - s.y) <= 2;
const halt = p => { p.path = null; p.target = null; p.mode = 'idle'; };
export const loadLimit = p => p.caravanKind === 'large' ? 32 : 16;
export const houseFor = good => HOUSES.findIndex(h => h.categories.includes(GOODS[good]?.category));
export const openTown = (g, s) => {
  if (s?.kind !== 'town' || s.siege || (plagued(s) && s.plague.quarantine)) return false;
  const kid = g.kingdomOfSettlement(s)?.id;
  return !kid || !(g.player.hostileKingdoms?.includes(kid) || g.player.rebelFrom === kid || g.atWar(g.playerKingdomId(), kid));
};
export function localTown(g) {
  const p = playerParty(g);
  if (!freeParty(g) || p.besieging) return null;
  return Object.values(g.settlements).find(s => s.kind === 'town' && (p.inSettlement === s.id || near(p, s)) && openTown(g, s));
}
export function openWarehouse(g, town) {
  if (!town || localTown(g)?.id !== town || g.player.gold < STORE.price || g.player.merchant?.warehouses[town]) return false;
  g.player.gold -= STORE.price;
  ledger(g).warehouses[town] = {};
  return true;
}
export const storageUsed = store => Object.values(store).reduce((sum, n) => sum + n, 0);
export function storeGoods(g, town, good, amount) {
  const store = g.player.merchant?.warehouses[town], inv = g.player.inventory.goods;
  if (!store || !GOOD_IDS.includes(good) || !Number.isInteger(amount) || !int(Math.abs(amount), STORE.cap) || localTown(g)?.id !== town) return false;
  if (amount > (inv[good] || 0) || -amount > (store[good] || 0) || storageUsed(store) + amount > STORE.cap) return false;
  // Keep lot costs apart from quantities so the warehouse can never alter
  // the basis of an unrelated purchase still carried by the player.
  const costs = (g.player.merchant.warehouseCosts ||= {})[town] ||= {};
  const log = g.player.buyLog ||= {};
  const carried = log[good]?.price, stored = costs[good];
  if (carried != null || stored != null) {
    const held = (amount > 0 ? store[good] : inv[good]) || 0;
    const n = Math.abs(amount), incoming = amount > 0 ? carried : stored, prior = amount > 0 ? stored : carried;
    const price = ((prior ?? GOODS[good].basePrice) * held + (incoming ?? GOODS[good].basePrice) * n) / (held + n);
    if (amount > 0) costs[good] = price;
    else log[good] = {price, town, day:g.day};
  }
  store[good] = (store[good] || 0) + amount;
  inv[good] = (inv[good] || 0) - amount;
  if (!store[good]) { delete store[good]; delete costs[good]; }
  if (!inv[good]) { delete inv[good]; delete log[good]; }
  return true;
}

export function setRoute(g, p, { from, to, good, qty, buy, sell, warehouse = false }) {
  const a = g.settlements[from], b = g.settlements[to], loaded = !!p?.route?.loaded;
  if (!mine(g, p) || !GOOD_IDS.includes(good) || (!loaded && !openTown(g, a)) || !openTown(g, b) || a === b ||
      !int(qty, loadLimit(p)) || !int(buy, 9999) || !int(sell, 9999) || (warehouse && !g.player.merchant?.warehouses[from])) return false;
  if (loaded && (good !== p.route.good || from !== p.route.from)) return false;
  ledger(g);
  p.route = { from, to, good, qty, buy, sell, warehouse: !!warehouse, loaded };
  halt(p);
  return true;
}
export function cancelRoute(g, p) {
  if (!mine(g, p) || !p.route || p.route.loaded) return false;
  delete p.route;
  halt(p);
  return true;
}

// Called after danger avoidance. An unfilled order stays at the gate and
// retries tomorrow. This also handles an empty path when already at the stop.
export function routeCaravan(g, sim, p) {
  const r = p.route;
  if (!r || !mine(g, p)) return false;
  const s = g.settlements[r.loaded ? r.to : r.from];
  if (!openTown(g, s) || (!r.loaded && !openTown(g, g.settlements[r.to]))) {
    halt(p); r.status = 'blocked'; return true;
  }
  if (r.retry > g.day) { halt(p); return true; }
  if (near(p, s)) return tradeStop(g, sim, p, s);
  if (p.path?.length && p.target?.type === 'settlement' && p.target.id === s.id) return true;
  sim.setDestination(p, s.x, s.y, { type: 'settlement', id: s.id });
  p.mode = 'trade';
  if (!p.path?.length) { r.status = 'blocked'; r.retry = g.day + 1; }
  else r.status = 'road';
  return true;
}

export function orderPrice(g, sim, p, s, good, buying) {
  const h = g.player.merchant?.families[houseFor(good)];
  const fee = Math.max(.03, .10 / caravanProfitMul(g, p) - (h?.until > g.day ? .04 : 0));
  const town = buying ? s : { ...s, market: { ...s.market, [good]: (s.market[good] || 0) + 1 } };
  const price = sim.price(town, good);
  return Math.max(1, buying ? Math.ceil(price * (1 + fee) - 1e-9) : Math.floor(price * (1 - fee)));
}

export function tradeStop(g, sim, p, s) {
  const r = p.route;
  if (!r || !mine(g, p)) return false;
  if (!s || g.settlements[s.id] !== s || s.id !== (r.loaded ? r.to : r.from) || !near(p, s) || r.retry > g.day) return true;
  halt(p);
  if (!openTown(g, s) || (!r.loaded && !openTown(g, g.settlements[r.to]))) { r.status = 'blocked'; return true; }
  const m = ledger(g), id = r.good, market = s.market;
  let net = 0, units = 0;
  if (!r.loaded) {
    // Return the old carrier's stock to the bazaar at its usual commission.
    const value = depositCargo(sim, s, p.cargo);
    net = Math.round(value * .9 * .12 * caravanProfitMul(g, p));
    p.cargo = {};
    const store = r.warehouse && m.warehouses[r.from];
    if (store?.[id]) {
      units = Math.min(r.qty, store[id]);
      store[id] -= units;
      if (!store[id]) { delete store[id]; delete m.warehouseCosts?.[r.from]?.[id]; }
    }
    while (units < r.qty && market[id] >= 1) {
      const price = orderPrice(g, sim, p, s, id, true);
      if (price > r.buy || price > g.player.gold + net) break;
      market[id]--; net -= price; units++;
    }
    if (units) { p.cargo[id] = units; r.loaded = true; }
    r.status = units ? 'bought' : 'waitingBuy';
  } else {
    while (p.cargo[id] >= 1) {
      const price = orderPrice(g, sim, p, s, id, false);
      if (price < r.sell) break;
      market[id] = (market[id] || 0) + 1;
      p.cargo[id]--; net += price; units++;
    }
    if (!p.cargo[id]) { delete p.cargo[id]; r.loaded = false; }
    m.sold += units;
    r.status = r.loaded ? 'waitingSell' : 'sold';
    const c = m.contract;
    if (units && c && c.due >= g.day && c.to === s.id && c.good === id && c.from === r.from) {
      c.done += units;
      if (c.done >= BOND.amount) {
        m.families[c.house].wins++;
        m.families[c.house].until = g.day + BOND.partnership;
        g.player.gold += BOND.deposit + BOND.reward;
        m.last = { day: g.day, won: true, house: c.house };
        delete m.contract;
        recordDeed(g, s.name + ' pazarında ticaret ortaklığı kuruldu.', 'A trade partnership was sealed in ' + s.name + '.');
      }
    }
  }
  if (!units || r.status === 'waitingSell') r.retry = g.day + 1;
  p.lastTown = s.id;
  p.lastStop = { town: s.id, day: g.day, n: net, units };
  g.player.gold += net;
  p.earned = (p.earned || 0) + net;
  g.player.caravanIncome = (g.player.caravanIncome || 0) + net;
  if (net) logIncome(g, 'cvLog', net);
  return true;
}

export function signContract(g, p) {
  const r = p?.route, m = g.player.merchant;
  if (!mine(g, p) || !r || !m || m.contract || g.player.gold < BOND.deposit || m.last?.day === g.day) return false;
  const house = houseFor(r.good);
  if (house < 0 || m.families[house].until > g.day || !openTown(g,g.settlements[r.from]) || !openTown(g,g.settlements[r.to])) return false;
  g.player.gold -= BOND.deposit;
  m.contract = { from: r.from, to: r.to, good: r.good, house, due: g.day + BOND.days, done: 0 };
  return true;
}

export function merchantDay(g, sim) {
  const m = g.player?.merchant;
  if (!m || m.day === g.day) return;
  m.day = g.day;
  if (m.contract && m.contract.due < g.day) {
    m.last = { day: g.day, won: false, house: m.contract.house };
    delete m.contract;
  }
  // A rival moves a small lot along one profitable active route in its sector
  // every fourth day. No stock is created and partnered houses stand aside.
  if (g.day % 4) return;
  const served = new Set();
  for (const { route: r } of playerCaravans(g)) {
    if (!r) continue;
    const h = m.families[houseFor(r.good)], a = g.settlements[r.from], b = g.settlements[r.to];
    if (!h || h.until > g.day || served.has(h) || !openTown(g, a) || !openTown(g, b)) continue;
    for (let n = 0; n < 3 && a.market[r.good] >= 2; n++) {
      const cost = sim.price(a, r.good);
      const sale = sim.price({ ...b, market:{ ...b.market, [r.good]:(b.market[r.good] || 0) + 1 } }, r.good);
      if (sale <= cost * 1.2) break;
      a.market[r.good]--;
      b.market[r.good] = (b.market[r.good] || 0) + 1;
      h.sold++; served.add(h);
    }
  }
}
