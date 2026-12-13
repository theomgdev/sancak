import { test } from 'node:test';
import assert from 'node:assert/strict';
import { veteransAfterBattle, syncVeterans, veteranMorale, veteransOf, MAX_VETERANS } from '../src/sim/veterans.js';
import { TROOPS } from '../src/data/troops.js';
import { RNG } from '../src/core/rng.js';

const t2 = Object.values(TROOPS).find(t => t.tier === 2 && t.upgrades.length);
test('veterans get named only after a few battles, never past the cap', () => {
  const g = { day: 1, player: {} }, rng = new RNG(3);
  veteransAfterBattle(g, rng, { pre: { [t2.id]: 40 }, cas: {}, won: true, battles: 2 });
  assert.equal(veteransOf(g).length, 0);
  for (let i = 0; i < 200; i++) veteransAfterBattle(g, rng, { pre: { [t2.id]: 40 }, cas: {}, won: true, battles: 10 });
  assert.ok(veteransOf(g).length > 0 && veteransOf(g).length <= MAX_VETERANS);
  assert.ok(veteranMorale(g) > 0 && veteranMorale(g) <= 6);
});
test('a veteran follows his stack through a promotion and leaves with it', () => {
  const g = { day: 1, player: { veterans: [{ id: 'v', name: 'A', nick: 'Kara', home: 'X', troop: t2.id, battles: 5 }] } };
  syncVeterans(g, { troops: [{ id: t2.upgrades[0], count: 3 }] });
  assert.equal(veteransOf(g)[0].troop, t2.upgrades[0]);
  syncVeterans(g, { troops: [] });
  assert.equal(veteransOf(g).length, 0);
});
test('heavy losses can kill a veteran and grief lowers morale', () => {
  const g = { day: 1, player: { veterans: [{ id: 'v', name: 'A', nick: 'Kara', home: 'X', troop: t2.id, battles: 5 }] } };
  let fell = false; const rng = new RNG(1);
  for (let i = 0; i < 30 && !fell; i++) fell = veteransAfterBattle(g, rng, { pre: { [t2.id]: 10 }, cas: { [t2.id]: { killed: 9 } }, won: false, battles: 1 }).some(e => e.kind === 'fell');
  assert.ok(fell);
  g.player.vetGriefUntil = 5; assert.ok(veteranMorale(g) < 0);
});
