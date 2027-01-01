import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, DAYS_PER_YEAR } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer } from '../src/sim/player.js';
import { deserialize, serialize } from '../src/sim/save.js';
import { activeTruces, truceDays, propose, playerVote, proposalOptions, resolve } from '../src/sim/council.js';
import { warCheck } from '../src/sim/sovereign.js';

function campaign() {
  const g = new Game(89);
  g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Ilgın', culture: town.culture, x: town.x, y: town.y, gold: 5000 });
  const a = g.kingdomOfSettlement(town);
  const b = Object.values(g.kingdoms).find(o => o !== a && Math.hypot(a.x-o.x, a.y-o.y) < 1700);
  const pc = g.clans[g.player.clan];
  pc.influence = 500;
  return { g, sim: new Sim(g), a, b, pc };
}

test('an old, bloodless war accrues fatigue on both sides after reload and reaches peace', () => {
  const { g, sim, a, b } = campaign();
  sim.declareWar(a, b);
  delete a.exhaustion[b.id];
  delete b.exhaustion[a.id];
  const restored = deserialize(serialize(g)), again = new Sim(restored);
  const left = restored.kingdoms[a.id], right = restored.kingdoms[b.id];
  restored.day++;
  again.politics();
  assert.equal(left.exhaustion[b.id], 0.3);
  assert.equal(right.exhaustion[a.id], 0.3);
  while (restored.day < DAYS_PER_YEAR && restored.atWar(left, right)) {
    restored.day++;
    again.politics();
  }
  assert.ok(!restored.atWar(left, right));
  assert.equal(left.exhaustion[b.id], 0);
  assert.equal(truceDays(restored, left, right), 30);
});

test('autonomous campaigns keep moving without piling seven armies on one realm', () => {
  const { g, sim } = campaign();
  let wars = 0, peace = 0, violations = 0;
  g.on('war', ({a,b}) => { wars++; if (truceDays(g, g.kingdoms[a], g.kingdoms[b])) violations++; });
  g.on('peace', () => { peace++; });
  for (let i = 0; i < DAYS_PER_YEAR; i++) {
    g.day++;
    sim.politics();
    for (const k of Object.values(g.kingdoms)) {
      assert.ok(k.wars.length <= 2);
      for (const id of k.wars) {
        assert.ok(g.kingdoms[id].wars.includes(k.id));
        assert.equal(truceDays(g,k,g.kingdoms[id]), 0);
      }
    }
  }
  assert.equal(violations, 0);
  assert.ok(wars > 5 && peace > 5);
});

test('the final protected day agrees across the ledger, the council and the war check', () => {
  const { g, sim, a, b } = campaign();
  a.truces[b.id] = 0;
  assert.equal(truceDays(g, a, b), 0);
  sim.declareWar(a, b);
  sim.makePeace(a, b);
  assert.equal(truceDays(g, b, a), 30);
  g.day += 29;
  sim.makePeace(a,b); // duplicate arrival of a peace event cannot extend the truce
  assert.equal(truceDays(g, a, b), 1);
  const war = () => proposalOptions(g, sim, a).some(d => d.type === 'war' && d.target === b.id);
  assert.equal(war(), false);
  assert.equal(warCheck(g,a,b).ok, false);
  assert.deepEqual(activeTruces(g,a), [[b,1]]);
  g.day++;
  assert.equal(war(), true);
  assert.equal(warCheck(g,a,b).ok, true);
  assert.deepEqual(activeTruces(g,a), []);
});

test('a truce signed during a council vote refunds proposal and votes only once', () => {
  const { g, sim, a, b, pc } = campaign();
  pc.kingdom = a.id;
  a.clans.push(pc.id);
  a.ruler = pc.id;
  const funds = () => a.clans.map(id => g.clans[id].influence);
  const initial = funds();
  assert.ok(propose(g, sim, a, pc, {type: 'war', target: b.id}));
  assert.ok(playerVote(g, a, true, 2));
  assert.equal(pc.influence, 320);
  b.truces[a.id] = g.day + 10;
  assert.ok(resolve(g, sim, a, true).expired);
  assert.equal(resolve(g, sim, a, true), null);
  assert.deepEqual(funds(), initial);
  assert.ok(!g.atWar(a,b));
});

test('peace calls off pending raids, frees the marshal’s army and prevents stale pillage', () => {
  const { g, sim, a, b } = campaign();
  const village = Object.values(g.settlements).find(s => s.kind === 'village' && g.kingdomOfSettlement(s) === b);
  const [lord, follower] = Object.values(g.parties).filter(p => p.kind === 'lord' && p.kingdom === a.id);
  sim.declareWar(a, b);
  lord.armyFormed = 1;
  follower.army = lord.id;
  const raid = () => Object.assign(lord, {mode:'raid',target:{type:'raid',id:village.id},raidHours:7,x:village.x,y:village.y});
  raid();
  sim.makePeace(a,b);
  assert.equal(lord.target, null);
  assert.equal(lord.raidHours, 0);
  assert.equal(follower.army, null);
  const before = village.hearth;
  raid();
  sim.raids();
  assert.equal(village.hearth, before);
  assert.equal(lord.target, null);
});
