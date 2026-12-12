import { test } from 'node:test';
import assert from 'node:assert';
import { Game, HOUR_REAL_SEC } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer } from '../src/sim/player.js';

// The game loop only advances time while the player has a path. Arriving at a settlement mid-hour
// must therefore surface the arrival on that same frame, or the player stands at the gate until
// some other order makes time move again.
test('arriving at a settlement opens it on the frame of arrival, mid-hour too', () => {
  const g = new Game(4242); g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Yolcu', culture: town.culture, x: town.x + 5, y: town.y + 2, gold: 100 });
  const sim = new Sim(g); const p = g.parties[g.player.partyId];
  for (let trial = 0; trial < 12; trial++) {
    p.x = town.x + 3 + trial * 0.6; p.y = town.y + 2;
    sim.setDestination(p, town.x, town.y, { type: 'settlement', id: town.id });
    let got = null;
    for (let f = 0; f < 20000 && p.path && p.path.length && !got; f++) got = sim.advance(1 / 60 / HOUR_REAL_SEC);
    assert.ok(got, `trial ${trial}: arrival surfaced`);
    assert.strictEqual(got.type, 'arrive');
    assert.strictEqual(got.settlement, town.id);
    assert.strictEqual(sim.interrupt, null, 'nothing stale left behind');
  }
});

test('a new order drops a stale arrival', () => {
  const g = new Game(4242); g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Yolcu', culture: town.culture, x: town.x + 5, y: town.y, gold: 100 });
  const sim = new Sim(g); const p = g.parties[g.player.partyId];
  sim.interrupt = { type: 'arrive', settlement: town.id };
  sim.setDestination(p, town.x + 20, town.y, { type: 'point' });
  assert.strictEqual(sim.interrupt, null);
});
