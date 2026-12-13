import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeChief, chiefsDaily, chiefsOf, bounty, chiefRumors, direction, chiefFalls, chiefOfParty, MAX_CHIEFS } from '../src/sim/chiefs.js';
import { RNG } from '../src/core/rng.js';

function world() {
  const lairs = Array.from({ length: 8 }, (_, i) => ({ id: 'HD' + i, kind: 'hideout', x: 200 + i * 60, y: 0, culture: 'steppe', cleared: false }));
  const village = { id: 'V1', kind: 'village', x: 300, y: 10, hearth: 300, security: 50, name: 'Akköy' };
  const g = { day: 1, player: { partyId: 'P' }, parties: { P: { x: 0, y: 0 } }, settlements: Object.fromEntries([...lairs, village].map(s => [s.id, s])), chiefs: {} };
  g.settlementsNear = (x, y, r, kinds) => Object.values(g.settlements).filter(s => kinds.includes(s.kind) && Math.hypot(s.x - x, s.y - y) <= r).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
  return g;
}
test('chiefs rise near the player, never more than the cap', () => {
  const g = world(), rng = new RNG(4);
  for (let d = 0; d < 2000; d++) { g.day++; chiefsDaily(g, rng); }
  assert.ok(chiefsOf(g).length >= 1 && chiefsOf(g).length <= MAX_CHIEFS);
});
test('a chief with a band frightens villages and grows famous; the bounty follows', () => {
  const g = world(), rng = new RNG(9), c = makeChief(g, rng, g.settlements.HD1);
  g.parties.B = { x: 290, y: 0, chief: c.id };
  const b0 = bounty(c);
  for (let d = 0; d < 60; d++) { g.day++; chiefsDaily(g, rng); }
  assert.ok(c.villages > 0 && bounty(c) > b0);
  assert.equal(chiefOfParty(g, g.parties.B), c);
  chiefFalls(g, c);
  assert.equal(chiefOfParty(g, g.parties.B), null);
});
test('a chief without lair or band disappears', () => {
  const g = world(), rng = new RNG(2), c = makeChief(g, rng, g.settlements.HD2);
  g.settlements.HD2.cleared = true; chiefsDaily(g, rng);
  assert.ok(c.dead);
});
test('innkeeper rumours give a direction and days of travel', () => {
  const g = world(), c = makeChief(g, new RNG(1), g.settlements.HD3);
  const r = chiefRumors(g, 0, 0);
  assert.equal(r[0].c, c); assert.equal(r[0].dir, 'doğuda'); assert.ok(r[0].days >= 1);
  assert.equal(direction(0, -10), 'kuzeyde');
});
