import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer, playerClan } from '../src/sim/player.js';
import { intervene, revoltDay } from '../src/sim/unrest.js';
import { playerVote, councilDay, resolve } from '../src/sim/council.js';
import { freeCaptive } from '../src/sim/captives.js';
import { peaceTerms, playerMakePeace } from '../src/sim/sovereign.js';
import { serialize, deserialize } from '../src/sim/save.js';

function setup() {
  const g = new Game(31337);
  g.ensureRealmsAround(0,0);
  const s = Object.values(g.settlements).find(x => x.kind === 'town');
  createPlayer(g, { name: 'Ay', culture: s.culture, x:s.x, y:s.y, gold:5000 });
  const sim = new Sim(g), k = g.kingdomOfSettlement(s), pc = playerClan(g);
  return { g, sim, s, k, pc };
}
test('a revolt persists, transfers attached villages and can be put down at a cost', () => {
  const {g,s,sim,pc} = setup();
  s.loyalty = 31;
  assert.ok(intervene(g,s,'incite'));
  assert.equal(intervene(g,s,'incite'),false);
  const next = deserialize(serialize(g)), town = next.settlements[s.id], cid = town.revolt.claimant;
  next.day += 5;
  revoltDay(new Sim(next),town);
  assert.equal(town.owner,cid);
  for (const id of town.villages) assert.equal(next.settlements[id].owner,cid);
  g.setOwner(s,pc);
  revoltDay(sim,s);
  assert.ok(!s.revolt);
  g.day += 43;
  s.loyalty = 10;
  revoltDay(sim,s);
  assert.ok(s.revolt);
  assert.ok(intervene(g,s,'suppress'));
  assert.equal(g.player.gold,3990);
  assert.equal(s.owner,pc.id);
  assert.ok(!s.revolt);
});
test('a vote can spend its previous stake but nobody can vote after the close or on another council', () => {
  const {g,k,pc,sim} = setup();
  k.pending = { until: g.day + 2, votes: {} };
  pc.influence = 80;
  assert.ok(!playerVote(g,k,true,2));
  pc.kingdom = k.id; k.clans.push(pc.id);
  assert.ok(playerVote(g,k,true,2));
  assert.ok(playerVote(g,k,false,2));
  assert.equal(pc.influence,0);
  assert.equal(resolve(g,sim,k,true),null);
  g.day += 2;
  assert.ok(!playerVote(g,k,true));
  k.pending = null; k.policies = []; k.seededLaws = true;
  const ng = deserialize(serialize(g)), nk = ng.kingdoms[k.id];
  councilDay(ng,new Sim(ng),nk);
  assert.deepEqual(nk.policies,[]);
});
test('tribute is bounded by a real treasury, transferred once, and only by the ruler', () => {
  for (const winning of [false,true]) {
    const {g,k,pc,sim} = setup(), o = Object.values(g.kingdoms).find(x => x!==k), enemy = g.clans[o.ruler];
    pc.kingdom = k.id; k.clans.push(pc.id); pc.influence = 100;
    sim.declareWar(k,o);
    o.exhaustion[k.id] = 12;
    sim.kingdomPower = x => x===k && winning ? 300 : 100;
    const t = peaceTerms(g,sim,k,o), amount = winning ? -t.demand : t.tribute;
    assert.ok(winning ? amount < 0 : amount > 0);
    const gold = enemy.gold;
    assert.equal(playerMakePeace(g,sim,k,o,amount),false);
    k.ruler = pc.id;
    assert.ok(!playerMakePeace(g,sim,k,o,-999999));
    assert.ok(playerMakePeace(g,sim,k,o,amount));
    assert.equal(enemy.gold,gold+amount);
    assert.equal(g.player.gold,5000-amount);
    assert.ok(!playerMakePeace(g,sim,k,o,amount));
  }
});
test('noble exchanges release both sides and cannot be followed by ransom', () => {
  const {g,k,pc} = setup(), p = Object.values(g.parties).find(x=>x.kingdom===k.id && x.leader);
  const h = g.heroes[g.clans[k.ruler].members.find(id=>id!==p.leader)], other=g.heroes[pc.members.at(-1)];
  h.prisonerOf='player'; g.player.prisonerHeroes.push(h.id);
  p.heroPrisoners = [other.id]; other.prisonerOf = p.id;
  assert.ok(freeCaptive(g,h,'exchange',other));
  assert.equal(other.prisonerOf,null);
  assert.deepEqual(p.heroPrisoners,[]);
  assert.ok(!freeCaptive(g,h,'ransom'));
  for (const action of ['release','ransom']) {
    h.prisonerOf='player'; g.player.prisonerHeroes.push(h.id);
    assert.ok(freeCaptive(g,h,action));
    assert.ok(!freeCaptive(g,h,action));
  }
  assert.ok(g.player.gold > 5000 && h.relation >= 20);
});
