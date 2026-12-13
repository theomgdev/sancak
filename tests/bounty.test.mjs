import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bountyOf, bounties, hunterBand, hunterDue, payBounty, BOUNTY_AT } from '../src/sim/bounty.js';
import { RNG } from '../src/core/rng.js';

const mk = crime => ({ day: 5, parties: {}, kingdoms: { k1: { id: 'k1', name: 'Diyar' } }, player: { gold: 1000, crimes: { k1: crime } }, removeParty(p) { delete this.parties[p.id]; } });

test('a price goes on your head only past the line', () => {
  assert.equal(bountyOf(mk(BOUNTY_AT - 1), 'k1'), 0);
  assert.ok(bountyOf(mk(40), 'k1') > 0);
  assert.equal(bounties(mk(10)).length, 0);
});
test('hunters come for a wanted man near the realm, never more than one band per realm', () => {
  const g = mk(60); let b = null;
  for (let i = 0; i < 40 && !b; i++) b = hunterDue(g, new RNG(i), () => true);
  assert.ok(b && b.kid === 'k1');
  assert.equal(hunterDue(g, new RNG(1), () => false), null);
  g.parties.h = { id: 'h', kind: 'hunter', kingdom: 'k1' };
  for (let i = 0; i < 40; i++) assert.equal(hunterDue(g, new RNG(i), () => true), null);
});
test('a band is sized to you but never an army, mostly riders', () => {
  const n = band => band.reduce((a, [, k]) => a + k, 0);
  assert.ok(n(hunterBand(2, new RNG(1))) >= 6);
  assert.ok(n(hunterBand(400, new RNG(1))) <= 45);
  const b = hunterBand(20, new RNG(3)); assert.equal(b[0][0], 'merc_rider'); assert.ok(b[0][1] >= n(b) / 2);
});
test('paying the price wipes the tally and calls the riders home', () => {
  const g = mk(50); g.parties.h = { id: 'h', kind: 'hunter', kingdom: 'k1' };
  const paid = payBounty(g, 'k1');
  assert.ok(paid > 0); assert.equal(g.player.gold, 1000 - paid); assert.ok(!g.player.crimes.k1); assert.ok(!g.parties.h);
});
