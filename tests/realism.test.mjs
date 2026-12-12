import { test } from 'node:test';
import assert from 'node:assert';
import { Game } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer } from '../src/sim/player.js';
import { foodFactor, spoilRate, spoilFood, sightFactor, mountedLoss } from '../src/sim/realism.js';

function setup() {
  const g = new Game(4242); g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Gezgin', culture: town.culture, x: town.x, y: town.y, gold: 100 });
  return { g, p: g.parties[g.player.partyId] };
}

test('the land changes what the company eats, mildly, and not inside walls', () => {
  const { g, p } = setup();
  p.inSettlement = null;
  assert.ok(foodFactor(g, p, 'desert') > 1 && foodFactor(g, p, 'desert') < 1.25);
  assert.ok(foodFactor(g, p, 'forest') < 1 && foodFactor(g, p, 'forest') > 0.85);
  p.inSettlement = 'x';
  assert.strictEqual(foodFactor(g, p, 'desert'), 1);
});

test('fresh food spoils in heat, salt keeps fish, nothing rots in winter', () => {
  const { g, p } = setup();
  p.inSettlement = null;
  while (g.season !== 'summer') g.day++;
  assert.ok(spoilRate(g, 'fish', 'desert', false) > spoilRate(g, 'fish', 'plains', false));
  assert.ok(spoilRate(g, 'fish', 'plains', true) < spoilRate(g, 'fish', 'plains', false));
  assert.strictEqual(spoilRate(g, 'grain', 'desert', false), 0, 'grain keeps');
  g.player.inventory.goods = { fish: 20, grain: 20 };
  let lost = 0; for (let d = 0; d < 7; d++) lost += spoilFood(g, 'plains').reduce((a, l) => a + l[1], 0);
  assert.ok(lost >= 2 && lost <= 6, `a week of summer took ${lost} of 20 fish`);
  assert.strictEqual(g.player.inventory.goods.grain, 20);
  while (g.season !== 'winter') g.day++;
  assert.strictEqual(spoilRate(g, 'fish', 'plains', false), 0);
});

test('woods hide, heights reveal; horses are led through thick ground', () => {
  const { g } = setup();
  assert.ok(sightFactor(g, 'forest', 'clear') < 1);
  assert.ok(sightFactor(g, 'mountain', 'clear') > 1);
  assert.ok(sightFactor(g, 'plains', 'fog') < 1);
  assert.ok(mountedLoss('forest') > 0 && mountedLoss('plains') === 0);
  const sim = new Sim(g);
  const rows = sim.speedRows(g.parties[g.player.partyId], true).rows.map(r => r[0]);
  assert.ok(rows.every(l => typeof l === 'string'));
});
