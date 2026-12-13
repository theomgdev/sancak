import { test } from 'node:test';
import assert from 'node:assert/strict';
import { standingHere, greetingHere, titleFor } from '../src/sim/address.js';

const mk = (renown, extra = {}) => ({ day: 20, hour: 10, clans: { pc: { id: 'pc', renown, tier: 1, ...extra } }, heroes: { me: { id: 'me', equipment: { body: 'x' } } },
  player: { clan: 'pc', heroId: 'me' }, kingdoms: {}, kingdomOfSettlement: () => null });
const town = { id: 't1', kind: 'town' };

test('strangers know you by your renown, a lord by his lands, and a disguise hides it all', () => {
  assert.equal(standingHere(mk(10), town), 0);
  assert.equal(standingHere(mk(200), town), 1);
  assert.equal(standingHere(mk(600), town), 2);
  assert.equal(standingHere(mk(10), { ...town, owner: 'pc' }), 3);
  const g = mk(600); g.player.disguisedUntil = g.day * 24 + 20; assert.equal(standingHere(g, town), 0);
  assert.equal(titleFor(mk(0), 3), 'beyim');
});
test('a greeting comes at most once a week per place, and never for a nobody', () => {
  assert.equal(greetingHere(mk(10), town), null);
  const g = mk(600);
  assert.ok(greetingHere(g, town));
  assert.equal(greetingHere(g, town), null);
  g.day += 7; assert.ok(greetingHere(g, town));
});

import { dedicationOptions, dedicate } from '../src/sim/dedicate.js';
test('a tournament win can be dedicated: courting moves on with a brave one, the town remembers', () => {
  const lady = { id: 'l', name: 'Ayla', alive: true, female: true, traits: { valor: 1 }, relation: 0 };
  const lord = { id: 'b', name: 'Bars', alive: true, traits: {}, relation: 10 };
  const g = { day: 5, hour: 12, heroes: { me: { id: 'me', traits: {} }, l: lady, b: lord }, clans: { pc: { renown: 0, tier: 0 } },
    player: { heroId: 'me', clan: 'pc', courting: { l: 1 } }, notify() {}, chronicle() {} };
  const s = { name: 'Kent', notables: [{ relation: 0 }] };
  const opts = dedicationOptions(g, s, [lord]);
  assert.deepEqual(opts.map(o => o.kind), ['court', 'lord', 'town', 'self']);
  dedicate(g, s, opts[0], [lord]); assert.equal(g.player.courting.l, 2);
  dedicate(g, s, opts[2], [lord]); assert.equal(s.notables[0].relation, 4);
});
