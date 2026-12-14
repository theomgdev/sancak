import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { createPlayer } from '../src/sim/player.js';
import { Sim } from '../src/sim/sim.js';
import { gatherRumors, pickRumor, heardRumor } from '../src/sim/rumors.js';
import { RUMOR_TEXT } from '../src/data/rumorText.js';
import { fill } from '../src/data/flavor.js';
import { RNG } from '../src/core/rng.js';
import en from '../src/i18n/en.js';

function setup() {
  const g = new Game(777); g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Gezgin', culture: town.culture, x: town.x, y: town.y, gold: 500 });
  const sim = new Sim(g); for (let d = 0; d < 12; d++) sim.advance(24);
  return { g, town };
}
test('rumour templates are all translated', () => {
  for (const [k, pool] of Object.entries(RUMOR_TEXT)) for (const t of pool) assert.ok(en[t], k + ': ' + t.slice(0, 40));
});
test('rumours are read off the world, fill cleanly and are not sold twice', () => {
  const { g, town } = setup(), rng = new RNG(5);
  const all = gatherRumors(g, town, rng);
  assert.ok(all.length >= 3, 'some news to sell: ' + all.map(r => r.kind));
  for (const r of all) assert.ok(!/\{\w+/.test(fill(r.text, r.vars)), r.kind + ': ' + fill(r.text, r.vars));
  const seen = new Set();
  for (let i = 0; i < all.length + 2; i++) { const r = pickRumor(g, town, rng); if (!r) break; assert.ok(!seen.has(r.key)); seen.add(r.key); heardRumor(g, r); }
});
test('a lair rumour marks the lair on the map', () => {
  const { g, town } = setup(), rng = new RNG(1);
  const lair = Object.values(g.settlements).find(s => s.kind === 'hideout');
  lair.x = town.x + 60; lair.y = town.y; lair.cleared = false; g.player.known[lair.id] = false;
  const r = gatherRumors(g, town, rng).find(x => x.kind === 'hideout');
  assert.ok(r); r.apply(g, {});
  assert.ok(g.player.known[lair.id]);
});
