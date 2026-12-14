import { test } from 'node:test';
import assert from 'node:assert';
import { Game, troopCount } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer } from '../src/sim/player.js';
import { RNG } from '../src/core/rng.js';
import * as W from '../src/sim/wayfarers.js';
import { partyComposition, buildPartyArrays } from '../src/render/parties.js';
import { skyState, WEATHERS } from '../src/render/sky.js';

const setup = () => {
  const g = new Game(5151); g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Yolcu', culture: town.culture, x: town.x + 4, y: town.y + 4, gold: 500 });
  const pp = g.parties[g.player.partyId]; pp.inSettlement = null;
  return { g, sim: new Sim(g), pp };
};

test('every sort of wayfarer can be put on the road near you, on dry land, with a story and choices', () => {
  const { g, pp } = setup();
  for (const sort of [...W.WAYFARER_SORTS, 'wolves']) {
    let q = null;
    for (let s = 1; s < 30 && !q; s++) q = W.spawnWayfarer(g, new RNG(s * 77), pp, sort);
    assert.ok(q, sort + ' spawned');
    assert.ok(Math.hypot(q.x - pp.x, q.y - pp.y) < 50);
    assert.ok(g.world.height(q.x, q.y) > 0.3);
    assert.ok(W.isWayfarer(q));
    const opts = W.wayfarerOptions(g, q, pp, { food: 10, room: 5, medicine: 40 });
    assert.ok(opts.text && opts.text.length > 40, sort + ' has a story');
    assert.ok(opts.length >= 3, sort + ' has choices');
    for (const o of opts) assert.ok(o.label && o.after && o.fx, sort + ' option complete');
    if (sort === 'wolves') assert.ok(q.pack >= 3 && troopCount(q) === 0);
    g.removeParty(q);
  }
});

test('wayfarers quarrel with no one; wolves only want you, and only small bands at night or in winter', () => {
  const { g, sim, pp } = setup();
  const q = W.spawnWayfarer(g, new RNG(3), pp, 'pilgrims') || W.spawnWayfarer(g, new RNG(4), pp, 'pilgrims');
  const lord = Object.values(g.parties).find(x => x.kind === 'lord');
  const b = g.makeParty('bandit', q.x, q.y, {});
  assert.equal(g.hostile(q, pp), false); assert.equal(g.hostile(q, lord), false); assert.equal(g.hostile(q, b), false);
  const w = g.makeParty('wolves', pp.x + 1, pp.y, {}); w.pack = 5; w.sort = 'wolves';
  assert.equal(g.hostile(w, lord), false); assert.equal(g.hostile(w, b), false); assert.equal(g.hostile(w, pp), true);
  g.hour = 12; if (g.season === 'winter') g.day += 40;
  assert.equal(W.wolvesWant(g, w, pp), false, 'not by day out of winter');
  g.hour = 23; assert.equal(W.wolvesWant(g, w, pp), true);
  assert.equal(sim.wantsAttack(pp, w), false, 'you do not stumble into a pack');
  assert.equal(sim.wantsAttack(w, pp), true);
  for (let i = 0; i < 40; i++) pp.troops.push({ id: pp.troops[0]?.id || 'peasant', count: 1, wounded: 0, xp: 0 });
  assert.equal(W.wolvesWant(g, w, pp), false, 'a big band is left alone');
});

test('the road lives only near you and forgets what you leave behind', () => {
  const { g, sim, pp } = setup();
  let made = 0;
  for (let h = 0; h < 24 * 30; h++) { g.hour = h % 24; g.day = Math.floor(h / 24) + 1; if (W.wayfarerHour(sim)) made++; }
  assert.ok(made > 3, 'something came down the road in a month: ' + made);
  assert.ok(W.wayfarersNear(g, pp.x, pp.y).length <= W.MAX_NEAR + 1);
  const q = Object.values(g.parties).find(W.isWayfarer) || W.spawnWayfarer(g, new RNG(9), pp, 'wounded');
  q.x = pp.x + W.FORGET + 10; W.wayfarerHour(sim);
  assert.ok(!g.parties[q.id], 'left behind and gone');
  // seasons: no weddings in winter, wolves only where wolves live
  g.day = 0; while (g.season !== 'winter') g.day++;
  assert.equal(W.sortWeights(g, 'plains', 12).wedding, 0);
  assert.equal(W.sortWeights(g, 'desert', 23).wolves, 0);
  assert.ok(W.sortWeights(g, 'forest', 23).wolves > W.sortWeights(g, 'plains', 12).wolves);
});

test('each wayfarer has its own figures on the 3D map', () => {
  assert.ok(partyComposition('pilgrims', 10).robed);
  assert.equal(partyComposition('wolves', 6).wolves, 6);
  for (const k of ['pilgrims', 'wedding', 'wounded', 'fugitive', 'wolves']) {
    const r = buildPartyArrays(k, 8, W.COLOR[k], 'x');
    assert.ok(r.arrays.position.length > 300, k + ' has geometry');
    assert.ok(r.arrays.position.every(Number.isFinite), k + ' finite');
  }
});

test('a storm and an overcast day each have their own sky', () => {
  for (const w of ['storm', 'cloudy']) assert.ok(WEATHERS.includes(w));
  const clear = skyState(13, 'summer', 'clear'), cloudy = skyState(13, 'summer', 'cloudy'), storm = skyState(13, 'summer', 'storm'), rain = skyState(13, 'summer', 'rain');
  assert.ok(cloudy.cloudCover > clear.cloudCover && storm.cloudCover > rain.cloudCover);
  assert.ok(storm.keyColor[0] < rain.keyColor[0], 'darker than rain');
  assert.ok(storm.windK > rain.windK);
});
