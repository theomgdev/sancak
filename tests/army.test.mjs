import { test } from 'node:test';
import assert from 'node:assert';
import { Game } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer } from '../src/sim/player.js';
import { demandOutcome } from '../src/sim/demand.js';
import * as A from '../src/sim/army.js';
import { serialize, deserialize } from '../src/sim/save.js';

test('distant banners count on the roster but cannot win a surrender or join a siege from afar', () => {
  const g = new Game(89);
  createPlayer(g,{name:'Alp',culture:'steppe',x:20,y:20,gold:500});
  const sim = new Sim(g), p = g.parties[g.player.partyId], id = p.troops[0].id;
  const foe = g.makeParty('bandit',20,20);
  foe.troops=[{id,count:30,wounded:0}];
  const alone = demandOutcome(g,p,foe,0);
  const base = sim.armyPower(p);
  const h = g.makeHero(g.simRng,{culture:'steppe',age:28});
  const q = g.makeParty('lord',61,20,{leader:h.id});
  q.troops=[{id,count:240,wounded:0}];
  g.player.army=[q.id];
  q.army=p.id;
  assert.equal(A.armyTotals(g).parties,2);
  assert.equal(sim.armyPower(p),base);
  assert.deepEqual(demandOutcome(g,p,foe,0),alone);
  q.x=60;
  assert.equal(sim.armyPower(p),A.armyTotals(g).power);
  assert.equal(demandOutcome(g,p,foe,0).kind,'yield');
  q.inSettlement='v';
  assert.equal(sim.armyPower(p),base);
  q.inSettlement=null;
  p.besieging='t';
  q.x=24;
  assert.equal(sim.armyPower(p),base);
  q.besieging='t';
  assert.deepEqual(A.fieldArmy(g),[q]);
  q.x=120;
  assert.equal(sim.armyPower(p),base);
  const s={id:'t',siege:{by:p.id,byPlayer:true}};
  sim.endSiege(s);
  assert.equal(q.besieging,null);
  assert.equal(q.army,p.id);
  assert.equal(A.fieldArmy(deserialize(serialize(g))).length,0);
});

test('a rejected route preserves camp, a real march lifts the blockade, an orphaned save recovers',()=>{
  const g = new Game(89);
  createPlayer(g,{name:'Alp',culture:'steppe',x:20,y:20,gold:500});
  const sim=new Sim(g), p=g.parties[g.player.partyId];
  const s=g.settlements.t={id:'t',x:p.x+1,y:p.y,kind:'castle',siege:{by:p.id,byPlayer:true}};
  p.besieging=s.id;
  sim.pf.find=()=>[];
  assert.equal(sim.setDestination(p,120,20),false);
  assert.ok(s.siege && p.besieging==='t');
  sim.pf.find=()=>[[30,20]];
  assert.equal(sim.setDestination(p,30,20),true);
  assert.equal(s.siege,null);
  s.siege={by:p.id,byPlayer:true};
  new Sim(g).sieges();
  assert.equal(s.siege,null);
  p.besieging=s.id;
  s.siege={by:'lord'};
  sim.setDestination(p,30,20);
  assert.equal(s.siege.by,'lord');
  assert.equal(p.besieging,null);
});

test('player summons lords, they follow, cohesion frays and the host disbands', () => {
  const g = new Game(4242);
  g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Ordu', culture: town.culture, x: town.x, y: town.y, gold: 5000 });
  const sim = new Sim(g);
  const k = g.kingdomOfSettlement(town);
  const pc = g.clans[g.player.clan]; pc.kingdom = k.id; k.clans.push(pc.id); pc.influence = 400;
  const p = g.parties[g.player.partyId]; p.kingdom = k.id;
  // independent of AI wandering, pull two of the realm's lords next to us
  const lords = Object.values(g.parties).filter(q => q.kind === 'lord' && g.partyKingdomId(q) === k.id && !q.army).slice(0, 2);
  assert.ok(lords.length === 2, 'realm has lords');
  for (const q of lords) { q.x = p.x + 30; q.y = p.y + 10; while (q.troops.reduce((a, t) => a + t.count, 0) < 30) q.troops.push({ id: q.troops[0].id, count: 10, wounded: 0, xp: 0 }); }
  const info = A.summonInfo(g, lords[0]);
  console.log('summon', info.ok, info.reason, info.cost, info.rows);
  assert.ok(info.ok);
  for (const q of lords) assert.ok(A.summon(g, q).ok);
  assert.strictEqual(A.armyMembers(g).length, 2);
  assert.ok(pc.influence < 400);
  const tot = A.armyTotals(g); assert.ok(tot.parties === 3 && tot.men > 40);
  assert.ok(A.boost(g) || A.armyState(g).cohesion >= 100);
  // march: followers close the gap
  for (let i = 0; i < 6; i++) sim.advance(4);
  const gap = Math.max(...A.armyMembers(g).map(q => Math.hypot(q.x - p.x, q.y - p.y)));
  console.log('gap after a day', gap.toFixed(1), 'cohesion', A.armyState(g).cohesion, A.cohesionRows(g));
  assert.ok(gap < 30);
  // save/load keeps the host
  const g2 = deserialize(serialize(g));
  assert.strictEqual(A.armyMembers(g2).length, A.armyMembers(g).length);
  // left alone, the army frays and breaks up
  for (let i = 0; i < 80 && A.armyMembers(g).length; i++) sim.advance(24);
  assert.strictEqual(A.armyMembers(g).length, 0);
  assert.ok(lords.every(q => !q.army || q.army !== p.id));
});
