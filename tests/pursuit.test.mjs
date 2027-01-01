import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, addTroops, troopCount, healthyCount } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer, playerParty } from '../src/sim/player.js';
import { deserialize, serialize } from '../src/sim/save.js';
import { withdrawalPlan, withdraw } from '../src/sim/withdrawal.js';

function field(distance = 16, count = 12) {
  const g = new Game(42);
  createPlayer(g, { name:'Ülkü', culture:'steppe', x:2, y:2, gold:500 });
  const p = playerParty(g), q = g.makeParty('bandit', p.x - distance, p.y);
  addTroops(q, 'looter', count);
  const sim = new Sim(g);
  g.weatherAt = () => 'clear';
  sim.pf = { biomeAt: () => 'plains', speedAt: () => 1, clearLine: () => true, landLine: () => true, gradeAt: () => 0,
    find: (x, y, a, b) => [[a, b]] };
  return { g, sim, p, q };
}

test('a roaming band notices a weaker group before it passes through in one decision interval', () => {
  const { g, sim, p, q } = field();
  q.mode = 'roam';
  sim.hourly();
  assert.equal(q.target?.id, p.id);
  g.hour = 0;
  sim.thinkBandit(q);
  assert.equal(q.target, null, 'darkness breaks a distant pursuit');
  g.hour = 10;
  g.weatherAt = () => 'fog';
  sim.thinkBandit(q);
  assert.equal(q.target, null);
  g.weatherAt = () => 'clear';
  sim.thinkBandit(q);
  assert.equal(q.target?.id, p.id);
  p.inSettlement = 'town';
  sim.thinkBandit(q);
  assert.equal(q.target, null);
});

test('difficulty applies before committing to a pursuit and at contact', () => {
  const { g, sim, p, q } = field(5, 12);
  for (const [difficulty, eager] of [[0,false], [1,true], [2,true], [0,false]]) {
    g.player.difficulty = difficulty;
    sim.thinkBandit(q);
    assert.equal(q.target?.id === p.id, eager);
    assert.equal(sim.wantsAttack(q, p), eager);
  }
});

test('a pitched camp or a summoned army can deter a marginal attacker even at close range', () => {
  const { g, sim, p, q } = field(5, 12);
  assert.equal(sim.wantsAttack(q,p), true);
  g.day = 1; g.hour = 1; g.player.waiting = true; g.player.campSince = 15;
  sim.thinkBandit(q);
  assert.equal(q.target, null);
  assert.equal(sim.wantsAttack(q,p), false);
  g.player.waiting = false;
  const h = g.makeHero(g.rng, { culture:'steppe', age:25 });
  const ally = g.makeParty('lord',p.x,p.y,{ leader:h.id });
  addTroops(ally,'steppe_harc4',5);
  g.player.army = [ally.id];
  ally.army = p.id;
  assert.equal(sim.wantsAttack(q,p), false);
  g.removeParty(ally);
  assert.equal(sim.wantsAttack(q,p), true);
});

test('a night fire still attracts raiders beyond ordinary sight', () => {
  const { g, sim, p, q } = field(16,20);
  g.day = 1; g.hour = 1;
  sim.thinkBandit(q);
  assert.equal(q.target,null);
  g.player.waiting = true; g.player.campSince = 25;
  sim.thinkBandit(q);
  assert.equal(q.target?.id,p.id);
});

test('a moving quarry just four units past a spent waypoint does not stall its pursuer', () => {
  const { sim, p, q } = field(4);
  q.mode = 'chase';
  q.target = { type:'party', id:p.id };
  q.path = [];
  const x = q.x;
  sim.moveAll(0.1);
  assert.ok(q.x > x);
});

test('mounted raiders close an eight-unit gap at the measured relative pace across frame sizes', () => {
  for (const dt of [0.25,0.1,0.03,0.01]) {
    const { sim, p, q, g } = field(8);
    q.troops = []; addTroops(q,'steppe_harc4',12);
    p.path = [[200,p.y]];
    sim.thinkBandit(q);
    const due = g.hour + (8 - 1.6) / (sim.partySpeed(q) - sim.partySpeed(p));
    let hit;
    while (!hit && g.hour < due + 1) {
      const prev = q.x;
      hit = sim.advance(dt);
      assert.ok(q.x > prev);
    }
    assert.equal(hit?.type, 'encounter');
    assert.ok(Math.abs(g.hour - due) <= dt + 1e-8);
  }
});

test('crossing between two hourly checks forces exactly one encounter even at high frame rate', () => {
  for (const dt of [0.25, 0.02]) {
    const { sim, p, q } = field(3);
    p.path = [[p.x-50,p.y]];
    q.path = [[q.x+50,q.y]];
    let hit;
    for (let i=0; i*dt<0.9 && !hit; i++) hit = sim.advance(dt);
    assert.deepEqual(hit, { type:'encounter', party:q.id, forced:true });
    assert.equal(sim.interrupt, null);
  }
});

test('the last step to a town and protected time take priority over a road encounter', () => {
  const { g, sim, p, q } = field(0.5);
  g.player.safeUntil = g.day * 24 + g.hour + 0.1;
  assert.equal(sim.advance(0.05), null);
  g.settlements.a = { id:'a', kind:'town', x:p.x + 0.1, y:p.y };
  sim.setDestination(p, p.x + 0.1, p.y, { type:'settlement', id:'a' });
  assert.equal(sim.advance(0.1)?.type,'arrive');
  const stale = Object.values(g.parties);
  g.removeParty(q);
  sim.roadContact(stale);
  assert.equal(sim.interrupt, null);
});

test('a failed course correction around water releases a player chase, no phantom destination', () => {
  const { sim, p, q } = field(6);
  p.target = { type:'party', id:q.id };
  p.path = [[p.x,p.y]];
  sim.pf.landLine = () => false;
  sim.pf.find = (...args) => { assert.equal(args[5],true); return []; };
  assert.equal(sim.advance(0.05)?.type,'blocked');
  assert.equal(p.target, null);
});

test('a five-person party just slower than its pursuer still needs a fit rearguard', () => {
  const { g, sim, p, q } = field(1,5);
  p.troops[0].count = 5;
  q.morale = 80;
  q.moving = false;
  p.moving = true; p.slope = 0.6;
  const plan = withdrawalPlan(sim,p,q);
  assert.ok(plan.ours < plan.theirs && plan.ours > plan.theirs * 0.9);
  assert.equal(plan.cost, 1);
  assert.equal(withdraw(sim,p,q,0),false, 'never charge more than quoted');
  assert.equal(troopCount(p),5);
  p.troops[0].wounded = 5;
  assert.equal(withdrawalPlan(sim,p,q).reason, 'short');
  assert.equal(withdraw(sim,p,q,1),false);
  assert.equal(g.player.safeUntil,0);
  assert.equal(troopCount(p),5);
  p.troops = [];
  q.troops = [];
  addTroops(q,'steppe_harc4',2);
  assert.equal(withdrawalPlan(sim,p,q).reason, 'short');
});

test('the displayed paces match movement on a slope and at a flooded ford', () => {
  const { g, sim, p, q } = field(1);
  Object.defineProperty(g,'season',{ value:'spring' });
  g.world.crossing = () => 'ford';
  sim.pf.biomeAt = x => x >= 2 ? 'river' : 'plains';
  sim.pf.speedAt = x => x >= 2 ? 0.55 : 1;
  sim.pf.gradeAt = () => 0.5;
  const plan = withdrawalPlan(sim,p,q);
  assert.equal(plan.cost, 1);
  p.path = q.path = [[20,p.y]];
  sim.moveAll(0.05);
  assert.ok(Math.abs(plan.ours - (p.x - p._px) / 0.05) < 0.005);
  assert.ok(Math.abs(plan.theirs - (q.x - q._px) / 0.05) < 0.005);
});

test('a faster party escapes along a dry flank, never backwards or through sea', () => {
  const { sim, p, q } = field(1);
  sim.pf.landLine = () => false;
  assert.equal(withdrawalPlan(sim,p,q).reason,'blocked');
  assert.equal(withdraw(sim,p,q,0),false);
  sim.pf.landLine = (x,y,a,b) => b > y + 2;
  const plan = withdrawalPlan(sim,p,q);
  assert.ok(plan.ours > plan.theirs);
  assert.equal(plan.cost,0);
  assert.equal(withdraw(sim,p,q,0),true);
  assert.ok(p.tx >= p.x && p.ty > p.y);
  assert.equal(troopCount(p),6);
});

test('rearguard, camp departure and limited grace survive a save, midnight and return to danger', () => {
  const { g, sim, p, q } = field(1);
  g.day = 2; g.hour = 23.9;
  g.player.waiting = true; g.player.campSince = 64; g.player.waitUntil = 75;
  p.troops[0].wounded = 6;
  addTroops(p,'looter',4,0,120);
  q.troops = []; addTroops(q,'steppe_harc4',12);
  q.target = { type:'party', id:p.id };
  assert.equal(withdraw(sim,p,q,2),true);
  assert.equal(healthyCount(p),2);
  assert.equal(troopCount(p),8);
  assert.equal(p.troops[1].xp,60);
  assert.equal(q.target,null);
  const restored = deserialize(serialize(g));
  const live = new Sim(restored);
  live.pf = sim.pf;
  const pp = playerParty(restored), enemy = restored.parties[q.id];
  assert.equal(restored.player.waiting,false);
  assert.equal(restored.player.waitUntil,0);
  assert.equal(live.advance(0.2),null);
  assert.equal(restored.day,3);
  assert.ok(pp.x > p.x);
  assert.equal(troopCount(pp),8);
  assert.equal(live.advance(2.75),null);
  assert.equal(live.advance(0.2),null);
  enemy.x = pp.x; enemy.y = pp.y;
  assert.equal(live.advance(0.05)?.type,'encounter');
});
