import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer, playerParty } from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';

function field() {
  const g = new Game(556126989);
  createPlayer(g, { name:'Ülkü', culture:'steppe', x:2, y:2, gold:500 });
  return g;
}

test('distant idle parties get one planning slot per watch, including midnight and reloads', () => {
  const g = field(), p = playerParty(g);
  const nearby = g.makeParty('lord', p.x + 8, p.y);
  for (let i = 0; i < 150; i++) g.makeParty('lord', p.x + 200 + i, p.y);
  function watch(game) {
    const sim = new Sim(game), calls = [];
    // A traveller may spawn midway through a watch. Only the original
    // cohort of lords was present for the whole three-hour interval.
    sim.think = q => { if (q.kind === 'lord') calls.push([q.id, game.hour]); };
    sim.encounters = () => {};
    for (const hour of [23, 0, 1]) {
      game.hour = hour;
      if (hour === 0) game.day++;
      sim.hourly();
    }
    const far = calls.filter(([id]) => id !== nearby.id);
    assert.equal(calls.length - far.length, 3, 'visible idle parties still react at once');
    assert.equal(far.length, 150);
    assert.equal(new Set(far.map(([id]) => id)).size, 150);
    for (const hour of [23, 0, 1]) assert.ok(far.filter(([,h]) => h === hour).length < 80);
    return calls;
  }
  const restored = deserialize(serialize(g));
  assert.deepEqual(watch(restored), watch(g));
});

test('midnight snapshots preserve player march and never include transient nested caches', () => {
  const g = field(), p = playerParty(g);
  p.path = [[12, 9], [22, 11]];
  const npc = g.makeParty('lord', 52, 52);
  npc.path = [[30, 21]];
  const clean = serialize(g);
  const loaded = deserialize(clean);
  assert.deepEqual(playerParty(loaded).path, p.path);
  assert.equal(loaded.parties[npc.id].path, null);
  g.player.inventory._temporary = { huge: [1,2,3] };
  assert.equal(serialize(g), clean);
  g.player.inventory._temporary.owner = g.player;
  assert.equal(serialize(g), clean);
  delete g.player.inventory._temporary;
  g.player.test = { path: [[4,5]], note: 'Üsküdar' };
  assert.deepEqual(JSON.parse(serialize(g)).player.test, { path:null, note:'Üsküdar' });
  assert.deepEqual(g.player.test.path, [[4,5]]);
});

test('distant midnight cargo survives the wait for a watch and a save, nearby haulers depart immediately', () => {
  const g = field(), sim = new Sim(g), p = playerParty(g);
  g.hour = 0;
  g.settlements.town = { id:'town', kind:'town', x:p.x+230, y:p.y, market:{} };
  for (const [id, dx] of [['local', 18], ['distant', 200]]) {
    g.settlements[id] = { id, name:id, x:p.x+dx, y:p.y, kind:'village', boundTo:'town',
      store:{grain:100}, raidedUntil:-1 };
  }
  sim.rng.chance = chance => chance === .5;
  sim.pf.find = (_, __, x, y) => [[x, y]];
  sim.spawnTraffic();
  function hauler(game, home) {
    return Object.values(game.parties).find(q => q.home === home);
  }
  assert.equal(hauler(g, 'local').target.id, 'town');
  assert.equal(hauler(g, 'distant').target, null);
  assert.deepEqual(g.settlements.distant.store, {});
  const loaded = deserialize(serialize(g)), replay = new Sim(loaded);
  replay.pf.find = sim.pf.find;
  for (const hour of [0, 1, 2]) {
    loaded.hour = hour;
    replay.hourly();
  }
  const q = hauler(loaded, 'distant');
  assert.equal(q.target.id, 'town');
  assert.equal(q.cargo.grain, 100);
  assert.deepEqual(loaded.settlements.distant.store, {});
});
