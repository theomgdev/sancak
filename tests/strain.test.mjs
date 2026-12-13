import { test } from 'node:test';
import assert from 'node:assert';
import { strainsOf, strainSeen, noteIntel, lordBuysFood, lordPayday, lureOffer, lure, SCOUT_SEE, FOOD_PRICE } from '../src/sim/strain.js';
import { RNG } from '../src/core/rng.js';

const mk = () => {
  const g = { day: 10, player: { heroId: 'me', gold: 5000 }, heroes: { me: { skills: { scouting: 0, roguery: 0 } } }, clans: { c: { gold: 1000 } } };
  const p = { id: 'L1', kind: 'lord', leader: 'lord1', clan: 'c', x: 0, y: 0, food: 50, morale: 60, troops: [{ id: 'empire_recruit', count: 40, wounded: 0 }, { id: 'empire_legionary', count: 10, wounded: 0 }] };
  return { g, p };
};

test('strains read from the lord party as it is', () => {
  const { g, p } = mk();
  assert.deepEqual(strainsOf(g, p, 60), []);
  p.food = 1; p.unpaid = 2; p.morale = 20;
  assert.deepEqual(strainsOf(g, p, 200), ['hungry', 'unpaid', 'thin', 'weary']);
});

test('only a good scout up close, or fresh tavern word, sees them', () => {
  const { g, p } = mk(); const pp = { x: 3, y: 0 };
  assert.equal(strainSeen(g, p, pp, 10), false);
  g.heroes.me.skills.scouting = SCOUT_SEE;
  assert.equal(strainSeen(g, p, pp, 10), true);
  assert.equal(strainSeen(g, p, { x: 30, y: 0 }, 10), false);
  noteIntel(g, 'lord1'); assert.equal(strainSeen(g, p, { x: 300, y: 0 }, 10), true);
  g.day += 6; assert.equal(strainSeen(g, p, { x: 300, y: 0 }, 10), false);
});

test('lords pay for bread and fall into arrears like anyone', () => {
  const { g, p } = mk(); p.food = 0;
  const got = lordBuysFood(g, p, 12);
  assert.ok(Math.abs(got - 50 * 0.05 * 12) < 1e-9);
  assert.equal(g.clans.c.gold, 1000 - Math.round(got * FOOD_PRICE));
  g.clans.c.gold = 5; p.food = 0; lordBuysFood(g, p, 12);
  assert.ok(p.food < 1, 'a broke clan buys almost nothing');
  g.clans.c.gold = 0; const rng = new RNG(1);
  assert.equal(lordPayday(g, p, rng), false); assert.equal(p.unpaid, 1);
  g.clans.c.gold = 100000; assert.equal(lordPayday(g, p, rng), true); assert.equal(p.unpaid, 0);
});

test('unpaid low ranks can be lured, a quarter at most, never more than room', () => {
  const { g, p } = mk();
  assert.equal(lureOffer(g, p, 50), null, 'paid men do not listen');
  p.unpaid = 3;
  const o = lureOffer(g, p, 50);
  assert.ok(o && o.men <= 40 * 0.25 + 10 * 0.25 && o.men > 0);
  assert.equal(lureOffer(g, p, 0), null);
  const small = lureOffer(g, p, 3); assert.equal(small.men, 3);
  const pp = { troops: [] }; const before = 50;
  const r = lure(g, p, pp, 50);
  const after = p.troops.reduce((a, t) => a + t.count, 0), mine = pp.troops.reduce((a, t) => a + t.count, 0);
  assert.equal(after + mine, before);
  if (r.ok) assert.equal(g.player.gold, 5000 - r.cost); else assert.equal(mine, 0);
});
