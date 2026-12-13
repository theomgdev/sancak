import { test } from 'node:test';
import assert from 'node:assert';
import { Game, troopCount } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer } from '../src/sim/player.js';
import { GOODS, FOOD_IDS } from '../src/data/goods.js';
import * as R from '../src/sim/refugees.js';

const setup = () => {
  const g = new Game(5151); g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Göç', culture: town.culture, x: town.x, y: town.y, gold: 500 });
  const v = Object.values(g.settlements).find(s => s.kind === 'village' && g.kingdomOfSettlement(s));
  return { g, v, sim: new Sim(g) };
};

test('a burnt village sends a column to a town of its own realm, and only a few at once', () => {
  const { g, v } = setup();
  const p = R.spawnColumn(g, v);
  assert.ok(p && p.kind === 'refugee' && troopCount(p) >= 6);
  const to = g.settlements[p.dest];
  assert.equal(to.kind, 'town');
  assert.equal(g.kingdomOfSettlement(to).id, g.kingdomOfSettlement(v).id);
  for (let i = 0; i < 10; i++) R.spawnColumn(g, v);
  assert.equal(R.columnsOut(g), R.MAX_COLUMNS);
});

test('columns are hostile only to bandits, and they walk to the town and join it', () => {
  const { g, v, sim } = setup();
  const p = R.spawnColumn(g, v), pp = g.parties[g.player.partyId];
  assert.equal(g.hostile(p, pp), false);
  const lord = Object.values(g.parties).find(q => q.kind === 'lord');
  assert.equal(g.hostile(p, lord), false);
  const b = g.makeParty('bandit', 0, 0, {}); assert.equal(g.hostile(p, b), true); g.removeParty(b);
  const to = g.settlements[p.dest], before = to.prosperity || 0;
  p.x = to.x + 0.5; p.y = to.y + 0.5;
  sim.thinkRefugee(p); for (let i = 0; i < 6 && g.parties[p.id]; i++) sim.advance(1);
  assert.ok(!g.parties[p.id], 'arrived and gone');
  assert.ok((to.prosperity || 0) > before);
});

test('feeding, volunteering and robbing do what they say', () => {
  const { g, v } = setup();
  const p = R.spawnColumn(g, v), pp = g.parties[g.player.partyId];
  g.player.inventory.goods = { grain: 10 };
  const need = R.feedNeed(p);
  assert.ok(R.foodCarried(g, FOOD_IDS, GOODS) >= need);
  assert.ok(R.giveFood(g, need, FOOD_IDS, GOODS));
  assert.equal(g.player.inventory.goods.grain, 10 - need);
  const n0 = troopCount(p), mine0 = troopCount(pp);
  const k = R.takeVolunteers(g, p, pp, 100);
  assert.equal(troopCount(pp), mine0 + k); assert.equal(troopCount(p), n0 - k);
  const gold0 = g.player.gold, take = R.robColumn(g, p);
  assert.equal(g.player.gold, gold0 + take);
  const kid = g.kingdomOfSettlement(v).id; assert.ok(g.player.crimes[kid] >= 10);
});
