import { test } from 'node:test';
import assert from 'node:assert';
import { Game } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer } from '../src/sim/player.js';

function setup(seed) {
  const g = new Game(seed); g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Gezgin', culture: town.culture, x: town.x, y: town.y, gold: 100 });
  return { g, town, sim: new Sim(g), p: g.parties[g.player.partyId] };
}

test('the world has bandit lairs in fair numbers, and bandit bands roam near the player', () => {
  for (const seed of [4242, 777]) {
    const { g, sim, p } = setup(seed);
    const S = Object.values(g.settlements);
    const towns = S.filter(s => s.kind === 'town').length, lairs = S.filter(s => s.kind === 'hideout').length;
    assert.ok(lairs >= towns / 3, `seed ${seed}: ${lairs} hideouts for ${towns} towns`);
    sim.advance(24 * 10);
    const near = Object.values(g.parties).filter(q => q.kind === 'bandit' && Math.hypot(q.x - p.x, q.y - p.y) < 450);
    assert.ok(near.length >= 4, `seed ${seed}: ${near.length} bands within 450 after 10 days`);
    assert.ok(near.some(q => !q.home), 'roaming looters exist besides lair bands');
  }
});

test('walking near a hidden lair reveals it', () => {
  const { g, sim, p } = setup(4242);
  const lair = Object.values(g.settlements).find(s => s.kind === 'hideout');
  assert.ok(!g.player.known[lair.id]);
  p.x = lair.x + 8; p.y = lair.y;
  sim.scoutHideouts();
  assert.ok(g.player.known[lair.id]);
});
