import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { createPlayer, playerParty } from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { Sim } from '../src/sim/sim.js';
import {
  BOND, STORE, openWarehouse, storeGoods, signContract, setRoute, cancelRoute, routeCaravan,
  tradeStop, orderPrice, merchantDay,
} from '../src/sim/merchant.js';

const order = { from: 'a', to: 'b', good: 'grain', qty: 12, buy: 11, sell: 18 };
const sim = {
  price: s => s.id === 'a' ? 10 : 20,
  setDestination(p, x, y, target) { p.target = target; p.path = [[x, y]]; },
  dangerCheck: () => false,
};
function fixture() {
  const g = new Game(42);
  createPlayer(g, { name: 'Ece', culture: 'steppe', startTroops: 0, gold: 4000, x: 10, y: 8, startGoods: { grain: 110 } });
  const town = (id, x) => g.settlements[id] = { id, kind: 'town', name: id, x, y: 8, market: { grain: 20 } };
  const a = town('a', 10), b = town('b', 80);
  const p = g.makeParty('caravan', 10, 8, { home: 'a' });
  p.owner = 'player';
  return { g, p, a, b };
}

test('manual orders replace commission trading, settle physical stock and survive transit through a save', () => {
  const { g, p, a, b } = fixture();
  p.cargo = { grain: 10 };
  assert.ok(setRoute(g, p, order));
  Sim.prototype.thinkCaravan.call({ ...sim, g }, p);
  assert.equal(a.market.grain, 18);
  assert.equal(p.cargo.grain, 12);
  assert.equal(g.player.gold, 4000 + 11 - 12 * 11);
  assert.equal(cancelRoute(g, p), false);
  assert.equal(setRoute(g, p, { ...order, good: 'wool' }), false);
  const saved = deserialize(serialize(g)), q = saved.parties[p.id];
  Sim.prototype.thinkCaravan.call({ ...sim, g: saved }, q);
  assert.equal(q.target.id, 'b');
  // No phantom arrival from an interrupted path.
  tradeStop(saved, sim, q, saved.settlements.b);
  assert.equal(q.cargo.grain, 12);
  q.x = b.x;
  Sim.prototype.aiArriveSettlement.call({ ...sim, g: saved }, q, saved.settlements.b);
  assert.equal(saved.settlements.b.market.grain, 32);
  assert.equal(saved.player.gold, g.player.gold + 216);
  assert.deepEqual(q.cargo, {});
  assert.ok(cancelRoute(saved, q));
});

test('limit orders respect funds, partial sales, quarantine and daily retries', () => {
  const { g, p, a, b } = fixture();
  for (const bad of [{ from: 'b' }, { qty: 17 }, { qty: 0.1 }, { sell: -1 }, { good: 'bad' }, { buy: NaN }]) {
    assert.equal(setRoute(g, p, { ...order, ...bad }), false);
  }
  a.plague = { quarantine: true };
  assert.equal(setRoute(g, p, order), false);
  delete a.plague;
  assert.ok(setRoute(g, p, order));
  g.player.gold = 33;
  routeCaravan(g, sim, p);
  assert.equal(g.player.gold, 0);
  assert.equal(p.cargo.grain, 3);
  p.x = b.x;
  b.siege = {};
  routeCaravan(g, sim, p);
  assert.equal(p.cargo.grain, 3);
  delete b.siege;
  routeCaravan(g, { ...sim, price: s => s.market.grain > 21 ? 19 : 20 }, p);
  assert.equal(p.cargo.grain, 2);
  routeCaravan(g, sim, p);
  assert.equal(p.cargo.grain, 2);
  g.day++;
  routeCaravan(g, sim, p);
  assert.equal(g.player.gold, 54);
});

test('equal markets cannot mint gold and a sealed origin cannot trap a loaded caravan', () => {
  const { g, p, a, b } = fixture();
  b.market.grain = a.market.grain;
  const market = { ...sim, g, price: Sim.prototype.price };
  const flexible = { ...order, qty: 1, buy: 500, sell: 1 };
  setRoute(g, p, flexible);
  routeCaravan(g, market, p);
  assert.equal(p.cargo.grain, 1);
  a.siege = {};
  assert.ok(setRoute(g, p, flexible));
  p.x = b.x;
  routeCaravan(g, market, p);
  assert.ok(g.player.gold < 4000);
  assert.deepEqual(p.cargo, {});
});

test('warehouses are local, bounded and supply caravan orders before spending', () => {
  const { g, p, a } = fixture();
  assert.equal(openWarehouse(g, 'b'), false);
  assert.ok(openWarehouse(g, 'a'));
  assert.equal(openWarehouse(g, 'a'), false);
  assert.equal(storeGoods(g, 'a', 'grain', 101), false);
  assert.ok(storeGoods(g, 'a', 'grain', 15));
  assert.ok(storeGoods(g, 'a', 'grain', -5));
  playerParty(g).x += 20;
  assert.equal(storeGoods(g, 'a', 'grain', -1), false);
  assert.ok(setRoute(g, p, { ...order, warehouse: true }));
  routeCaravan(g, sim, p);
  assert.equal(g.player.gold, 4000 - STORE.price - 22);
  assert.equal(a.market.grain, 18);
  assert.equal(p.cargo.grain, 12);
  assert.deepEqual(g.player.merchant.warehouses.a, {});
});

test('rivals conserve stock and contracts pay once, reducing fees while a partnership lasts', () => {
  const { g, p, a, b } = fixture();
  assert.ok(setRoute(g, p, order));
  g.day = 4;
  merchantDay(g, sim);
  merchantDay(g, sim);
  assert.equal(a.market.grain, 17);
  assert.equal(b.market.grain, 23);
  assert.ok(signContract(g, p));
  assert.equal(signContract(g, p), false);
  routeCaravan(g, sim, p);
  p.x = b.x;
  routeCaravan(g, sim, p);
  assert.equal(g.player.gold, 4000 + 84 + BOND.reward);
  assert.equal(signContract(g, p), false);
  assert.equal(orderPrice(g, { price: () => 100 }, p, a, 'grain', true), 106);
  g.day += 4;
  merchantDay(g, sim);
  assert.equal(a.market.grain, 5);
  g.day += BOND.partnership;
  assert.ok(signContract(g, p));
  g.day += BOND.days + 1;
  merchantDay(g, sim);
  assert.equal(g.player.merchant.last.won, false);
  assert.equal(g.player.gold, 4000 + 84 + BOND.reward - BOND.deposit);
});
