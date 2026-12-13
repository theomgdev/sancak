import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canHunt, huntOdds, hunt, gameLeft, adoptDog, hasDog, dogAfterBattle, DOG_PRICE } from '../src/sim/hunt.js';
import { RNG } from '../src/core/rng.js';

const mk = () => ({ day: 10, hour: 9, isNight: false, season: 'autumn', player: { gold: 100, inventory: { goods: {} } } });
const party = () => ({ x: 100, y: 100, troops: [{ id: 'x', count: 20, wounded: 0 }] });

test('hunting: once a day, not at night, not in a town', () => {
  const g = mk(), p = party();
  assert.ok(canHunt(g, p, 'forest').ok);
  g.isNight = true; assert.ok(!canHunt(g, p, 'forest').ok); g.isNight = false;
  assert.ok(!canHunt(g, { ...p, inSettlement: 's1' }, 'forest').ok);
  hunt(g, p, 'forest', 30, new RNG(1));
  assert.ok(!canHunt(g, p, 'forest').ok);
});
test('the same ground empties and grows back; winter and desert are lean', () => {
  const g = mk(), p = party();
  const fresh = huntOdds(g, p, 'forest', 0).p;
  hunt(g, p, 'forest', 0, new RNG(2));
  assert.ok(gameLeft(g, p.x, p.y) < 1);
  assert.ok(huntOdds(g, p, 'forest', 0).p < fresh);
  g.day += 10; assert.equal(gameLeft(g, p.x, p.y), 1);
  assert.ok(huntOdds(g, p, 'desert', 0).p < huntOdds(g, p, 'forest', 0).p);
  const w = mk(); w.season = 'winter'; assert.ok(huntOdds(w, p, 'forest', 0).p < fresh);
});
test('a hunt brings at most two days of food, never a fortune', () => {
  let got = 0, tries = 0;
  for (let i = 0; i < 200; i++) {
    const g = mk(), p = party(); const r = hunt(g, p, 'forest', 60, new RNG(i));
    if (r.ok) { tries++; const n = g.player.inventory.goods.meat; assert.ok(n >= 1 && n <= 8); got += n; }
  }
  assert.ok(tries > 60);
  assert.ok(got / tries <= 21 * 0.05 * 2.3 + 1);
});
test('a dog costs gold, helps the hunt, and may be lost after a defeat', () => {
  const g = mk(), p = party();
  const before = huntOdds(g, p, 'forest', 0).p;
  const d = adoptDog(g, { id: 'v1', name: 'Köy' });
  assert.ok(d && hasDog(g)); assert.equal(g.player.gold, 100 - DOG_PRICE);
  assert.equal(adoptDog(g, { id: 'v1', name: 'Köy' }), null);
  assert.ok(huntOdds(g, p, 'forest', 0).p > before);
  assert.equal(dogAfterBattle(g, true, () => 0), null);
  dogAfterBattle(g, false, () => 0); assert.ok(!hasDog(g));
});
