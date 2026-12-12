import { test } from 'node:test';
import assert from 'node:assert';
import { Game } from '../src/sim/game.js';
import { createPlayer, addItem } from '../src/sim/player.js';
import { inventorySummary, knownPrice, dropGood } from '../src/sim/inventory.js';
import { ITEMS } from '../src/data/items.js';
import { GOODS } from '../src/data/goods.js';

function setup() {
  const g = new Game(4242); g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Gezgin', culture: town.culture, x: town.x, y: town.y, gold: 100 });
  return { g, town };
}

test('the inventory sums goods with weight and worth, and lists the bag', () => {
  const { g } = setup();
  g.player.inventory.goods = { grain: 10, salt: 4 };
  const id = Object.keys(ITEMS)[0]; addItem(g, id, 2);
  const s = inventorySummary(g);
  assert.deepStrictEqual(s.goods.map(r => r.id), ['grain', 'salt'], 'provisions first');
  const grain = s.goods[0];
  assert.strictEqual(grain.weight, GOODS.grain.weight * 10);
  assert.strictEqual(grain.value, GOODS.grain.basePrice * 10, 'with no market seen, the usual price');
  assert.strictEqual(s.items.length, 1); assert.strictEqual(s.items[0].count, 2);
  assert.ok(s.weight > 0 && s.capacity > 0 && s.foodDays > 0);
});

test('remembered market prices set the estimate, and the best market is named', () => {
  const { g } = setup();
  g.player.priceMemory = { a: { day: g.day, name: 'Aşağıkent', prices: { salt: 20 } }, b: { day: g.day, name: 'Yukarıkent', prices: { salt: 40 } } };
  const kp = knownPrice(g, 'salt');
  assert.strictEqual(kp.price, 30); assert.strictEqual(kp.best.name, 'Yukarıkent');
});

test('dropping goods takes no more than you have', () => {
  const { g } = setup();
  g.player.inventory.goods = { grain: 5 };
  assert.strictEqual(dropGood(g, 'grain', 9), 5);
  assert.ok(!('grain' in g.player.inventory.goods));
});
