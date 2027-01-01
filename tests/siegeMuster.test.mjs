import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, partyPower } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer } from '../src/sim/player.js';
import { deserialize, serialize } from '../src/sim/save.js';

function siege() {
  const g = new Game(89);
  g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Alp', culture: town.culture, x: town.x, y: town.y, gold: 5000 });
  const sim = new Sim(g), home = g.kingdomOfSettlement(town);
  const enemy = Object.values(g.kingdoms).find(k => k !== home);
  const [p, q] = Object.values(g.parties).filter(t => t.kind === 'lord' && t.kingdom === enemy.id);
  sim.declareWar(enemy, home);
  Object.assign(p, { x: town.x, y: town.y, inSettlement: null, target: null, path: null });
  Object.assign(q, { x: town.x + 119, y: town.y, inSettlement: null, army: p.id, mode: 'army', food: 200, target: null, path: null });
  sim.startSiege(p, town);
  assert.equal(town.siege?.by, p.id);
  return { g, sim, p, q, town, home, enemy };
}

test('a remote banner walks to camp after reload, even if a legacy save already marked it present', () => {
  const { g, p, q, town } = siege();
  q.besieging = town.id;
  const world = deserialize(serialize(g)), sim = new Sim(world);
  const leader = world.parties[p.id], ally = world.parties[q.id];
  const before = ally.x;
  sim.thinkLord(ally);
  assert.equal(ally.x, before);
  assert.equal(ally.besieging, null);
  assert.equal(sim.armyPower(leader), partyPower(leader, world));
  assert.ok(sim.armyPower(leader, true) > sim.armyPower(leader));
  for (let hour = 0; hour < 36 && !ally.besieging; hour++) {
    for (let i = 0; i < 4; i++) {
      const {x, y} = ally;
      sim.moveAll(0.25);
      assert.ok(Math.hypot(x-ally.x, y-ally.y) < 4);
    }
    sim.thinkLord(ally);
  }
  assert.equal(ally.besieging, town.id);
  assert.equal(sim.armyPower(leader), partyPower(leader, world) + partyPower(ally, world));
});

test('peace cancels the march as well as the attack and frees the volunteers', () => {
  const { g, sim, p, q, town, home, enemy } = siege();
  const player = g.parties[g.player.partyId];
  player.besieging = town.id;
  sim.makePeace(home, enemy);
  assert.equal(town.siege, null);
  assert.equal(q.army, null);
  assert.equal(q.path, null);
  assert.equal(q.target, null);
  assert.equal(player.besieging, null);
  sim.assault(p, town);
  assert.notEqual(p.lastBattle, g.day);
});

test('a volunteer at the gate earns expedition credit while absent banners take no losses', () => {
  const { g, sim, p, q, town } = siege();
  const player = g.parties[g.player.partyId], before = structuredClone(q.troops);
  Object.assign(player, { x: town.x, y: town.y, besieging: town.id, inSettlement: null });
  g.player.expedition = { target: town.id, joined: true };
  town.garrison = []; town.militia = 0;
  sim.assault(p, town);
  assert.equal(player.lastBattle, g.day);
  assert.equal(g.player.expedition.taken, true);
  assert.notEqual(q.lastBattle, g.day);
  assert.deepEqual(q.troops, before);
  assert.equal(q.army, null);
});

test('reinforcement, stationed defender and enlisted soldier participate only once on assault day', () => {
  const { g, sim, p, q, town, home } = siege();
  const defender = Object.values(g.parties).find(t => t.kind === 'lord' && t.kingdom === home.id);
  Object.assign(defender, { x: town.x, y: town.y, inSettlement: town.id });
  q.x = p.x;
  g.player.enlisted = { lord: q.leader, rank: 0, xp: 0, battles: 0, paid: 0, since: g.day };
  g.parties[g.player.partyId].hidden = true;
  g.day += 4;
  sim.sieges();
  sim.sieges();
  assert.equal(q.lastBattle, g.day);
  assert.equal(defender.lastBattle, g.day);
  assert.equal(g.player.enlisted.battles, 1);
  assert.ok(g.player.enlisted.xp > 0);
});
