import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { createPlayer } from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { TROOPS } from '../src/data/troops.js';
import { foundYurt, HOME_COST, manageYurt, yurtDay } from '../src/sim/yurt.js';

function setup() {
  const g = new Game(4242);
  g.ensureRealmsAround(0, 0);
  const s = Object.values(g.settlements).find(t => t.kind === 'village');
  createPlayer(g, { name: 'Usta', culture: s.culture, x: s.x, y: s.y, gold: 10000 });
  return { g, s, p: g.parties[g.player.partyId] };
}
function run(g, days) {
  for (let i = 0; i < days; i++) { g.day++; yurtDay(g); }
}

test('one private site, founded in person without a title, retained through a save', () => {
  const { g, s, p } = setup();
  const owner = s.owner, before = g.player.gold;
  p.x += 25;
  assert.equal(foundYurt(g, s), false);
  p.x = s.x;
  assert.ok(foundYurt(g, s));
  assert.equal(foundYurt(g, s), false);
  assert.equal(g.player.gold, before - HOME_COST);
  assert.equal(s.owner, owner);
  assert.ok(manageYurt(g, 'hire', 'weaver'));
  run(g, 3);
  const copy = deserialize(serialize(g));
  assert.ok(copy.settlements[s.id].yurt);
  yurtDay(copy);
  assert.deepEqual(copy.player.yurt, g.player.yurt);
  run(copy, 7); run(g, 7);
  assert.deepEqual(copy.player.yurt, g.player.yurt);
});

test('retirement removes exactly one healthy veteran with a fair XP share and keeps name and scars', () => {
  const { g, s, p } = setup();
  foundYurt(g, s);
  const troop = Object.keys(TROOPS).find(id => TROOPS[id].tier === 3);
  g.player.veterans = [{ id: 'v', nick: 'Kara', name: 'Ulu', battles: 10, scar: 'eye', troop }];
  p.troops = [{ id: troop, count: 3, wounded: 3, xp: 120 }];
  assert.equal(manageYurt(g, 'retire', 'v'), false);
  p.troops[0].wounded--;
  assert.ok(manageYurt(g, 'retire', 'v'));
  assert.equal(manageYurt(g, 'retire', 'v'), false);
  assert.deepEqual(p.troops, [{ id: troop, count: 2, wounded: 2, xp: 80 }]);
  assert.equal(g.player.veterans.length, 0);
  assert.equal(g.player.yurt.veterans[0].scar, 'eye');
  assert.equal(g.player.yurt.veterans[0].name, 'Ulu');
});

test('craft stores, material limits and collection are local, bounded and paused during raids', () => {
  const { g, s, p } = setup();
  foundYurt(g, s);
  const y = g.player.yurt, goods = g.player.inventory.goods;
  assert.ok(manageYurt(g, 'hire', 'potter'));
  assert.equal(manageYurt(g, 'hire', 'potter'), false);
  goods.clay = 10;
  assert.ok(manageYurt(g, 'deliver', 'potter'));
  assert.equal(goods.clay, 3);
  s.raidedUntil = g.day + 6;
  run(g, 5);
  assert.equal(y.age, 0);
  run(g, 100);
  assert.equal(y.stock.pottery, 6);
  assert.equal(y.stock.grain, 12);
  p.x += 40;
  assert.equal(manageYurt(g, 'collect'), false);
  p.x = s.x;
  assert.ok(manageYurt(g, 'collect'));
  assert.equal(manageYurt(g, 'collect'), false);
  assert.equal(goods.pottery, 6);
});

test('families need room, improve trust slowly and do not duplicate or remove a companion', () => {
  const { g, s, p } = setup();
  foundYurt(g, s);
  const h = g.heroes.test = { id: 'test', alive: true, name: 'Ay', wanderer: 'w', companionOf: g.player.clan, party: p.id, relation: 33 };
  g.player.companions.push(h.id);
  for (const id of ['potter', 'weaver', 'dresser']) assert.ok(manageYurt(g, 'hire', id));
  assert.equal(manageYurt(g, 'invite', h.id), false);
  assert.ok(manageYurt(g, 'expand'));
  assert.ok(manageYurt(g, 'invite', h.id));
  assert.equal(manageYurt(g, 'invite', h.id), false);
  run(g, 13);
  assert.equal(h.relation, 33);
  run(g, 80);
  assert.equal(h.relation, 35);
  assert.equal(h.party, p.id);
});
