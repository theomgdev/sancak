import { test } from 'node:test';
import assert from 'node:assert/strict';
import { campState, isPitched, campEventDue, pickCampEvent, markCampEvent, CAMP_EVENTS, CAMP_HOURS } from '../src/sim/camp.js';
import { RNG } from '../src/core/rng.js';

test('the camp goes up after a few hours of waiting outside a town, and comes down when you move', () => {
  const g = { day: 3, hour: 10, player: { waiting: true } }, p = {};
  assert.equal(campState(g, p), 'pitching');
  g.hour += CAMP_HOURS; assert.equal(campState(g, p), 'pitched'); assert.ok(isPitched(g));
  g.player.waiting = false; assert.equal(campState(g, p), null); assert.ok(!isPitched(g));
});
test('fireside events come at night, at most every third day, and do not repeat back to back', () => {
  const g = { day: 3, hour: 21, isNight: true, player: { waiting: true, campSince: 3 * 24 } };
  const rng = new RNG(5); let n = 0;
  for (let i = 0; i < 50; i++) if (campEventDue(g, rng)) n++;
  assert.ok(n > 0);
  const e = pickCampEvent(g, rng, { comps: 0, vets: 0 }); markCampEvent(g, e);
  assert.ok(!e.needsComps && !e.needsVet);
  assert.ok(!campEventDue(g, rng));
  g.day += 3; g.player.campSince = g.day * 24;
  const e2 = pickCampEvent(g, new RNG(1), { comps: 3, vets: 1 });
  assert.notEqual(e2.id, e.id);
  for (const ev of CAMP_EVENTS) assert.ok(ev.choices.length >= 2 && ev.choices.length <= 3);
});

import { rivalPair, companionsReact } from '../src/sim/standing.js';
test('two companions who see the world differently are found, and the camp can stage their row', () => {
  const a = { id: 'a', traits: { mercy: 2 } }, b = { id: 'b', traits: { mercy: -1 } }, c = { id: 'c', traits: {} };
  const r = rivalPair([c, a, b]); assert.equal(r.a, a); assert.equal(r.b, b); assert.equal(r.t, 'mercy');
  assert.equal(rivalPair([a, c]), null);
  const g = { day: 9, hour: 21, player: { campSeen: [] } };
  for (let i = 0; i < 30; i++) assert.notEqual(pickCampEvent(g, new RNG(i), { comps: 3 }).id, 'rivals');
});
test('a companion warns once before walking away', () => {
  const c = { id: 'c1', alive: true, wanderer: true, traits: { honor: 2 }, relation: -20 };
  const g = { day: 3, heroes: { c1: c }, player: { companions: ['c1'] } };
  let o = companionsReact(g, 'theft')[0]; assert.ok(o.warn && !o.leaves);
  o = companionsReact(g, 'theft')[0]; assert.ok(!o.warn && !o.leaves);
  o = companionsReact(g, 'robbery')[0]; o = companionsReact(g, 'robbery')[0]; assert.ok(o.leaves);
});
