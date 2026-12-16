import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, healthyCount, addTroops, removeTroops } from '../src/sim/game.js';
import { Sim, shareCasualties } from '../src/sim/sim.js';
import { sendSpy, missionsDaily } from '../src/sim/intrigue.js';
import { createPlayer, playerParty, playerHero, playerClan, hireCompanion, succeed, foodDays, playerDaily, dismiss, removeItem } from '../src/sim/player.js';

function setup(){
  const g=new Game(42);
  createPlayer(g,{name:'Ülkü',culture:'steppe',x:2,y:2,gold:10000});
  const sim=new Sim(g),p=playerParty(g),pl=g.player;
  const h=g.makeHero(g.rng,{culture:'steppe',age:25,clan:null,female:true});
  Object.assign(h,{hireCost:25,wanderer:'test',location:'town'});
  return {g,pl,p,sim,h};
}
function household(){
  const a=setup(),{g,h,pl}=a;
  hireCompanion(g,h);
  h.father=pl.heroId;
  playerHero(g).alive=false;
  pl.companions=[];
  return a;
}
test('C01 an heir leaves the caravan command on promotion',()=>{
  const {g,sim,h}=household(), q=g.makeParty('caravan',10,10);
  h.caravan=q.id;q.captain=h.id;
  assert.ok(succeed(g,sim,h));assert.ok(!h.caravan && !q.captain);
});
test('C02 an inherited spy mission never returns the player as their own companion',()=>{
  const {g,sim,h,pl}=household();
  h.mission=true;pl.missions=[{comp:h.id,lord:'absent',until:1}];
  assert.ok(succeed(g,sim,h));g.day=2;missionsDaily(g);
  assert.ok(!pl.companions.includes(h.id) && !h.mission);
});
test('C03 death vacates the governorship and field roles',()=>{
  const {g,h,pl,sim}=setup();hireCompanion(g,h);
  g.settlements.a={governor:h.id};h.governorOf='a';pl.roles={scout:h.id};
  sim.killHero(h,'test');
  assert.ok(!g.settlements.a.governor && !pl.roles.scout && !pl.companions.includes(h.id));
});
test('C04 no companion can be hired twice or charged twice',()=>{
  const {g,h,pl}=setup();assert.ok(hireCompanion(g,h));const purse=pl.gold;
  assert.equal(hireCompanion(g,h),false);assert.equal(pl.gold,purse);
});
test('C05 an enlisted companion no longer appears at their old inn',()=>{
  const {g,h}=setup();hireCompanion(g,h);assert.ok(!h.location);
});
test('C06 a companion sent to one court cannot be sent to a second',()=>{
  const {g,h}=setup();hireCompanion(g,h);
  assert.ok(sendSpy(g,h,{id:'one'}));assert.ok(!sendSpy(g,h,{id:'two'}));
});
test('C07 dead informants cannot collect secrets or be wounded on return',()=>{
  const {g,pl,h}=setup();
  g.heroes.l={id:'l',alive:true,traits:{}};
  pl.missions=[{comp:h.id,lord:'l',until:0}];h.alive=false;
  assert.equal(missionsDaily(g).length,0);
});
test('C08 a defeated caravan cannot return a captive captain to the active party',()=>{
  const {g,h,pl}=setup(),q=g.makeParty('caravan',2,2);
  q.owner='player';q.captain=h.id;h.caravan=q.id;h.prisonerOf='enemy';
  g.removeParty(q);assert.ok(!pl.companions.includes(h.id));assert.ok(!h.caravan);
});
test('C09 disband merges wounds and training as well as headcount',()=>{
  const {g,sim}=setup();const q=g.makeParty('lord',2,2);
  q.home='a';const s=g.settlements.a={garrison:[{id:'looter',count:2,wounded:1,xp:10}]};
  addTroops(q,'looter',5,3,15);sim.disband(q);
  assert.deepEqual(s.garrison,[{id:'looter',count:7,wounded:4,xp:25}]);
});
test('C10 taking prisoners cannot create more wounded soldiers than survivors',()=>{
  const {p,sim}=setup();p.troops=[];addTroops(p,'looter',10,6);
  sim.applyResult(p,{casualties:{attacker:{looter:{captured:7}}}},'attacker');
  assert.ok(healthyCount(p)>=0);
});
test('C11 allied pre-existing wounded do not absorb the losses of active allies',()=>{
  const parties=[{troops:[]},{troops:[]}];
  addTroops(parties[0],'looter',10,10);addTroops(parties[1],'looter',10);
  shareCasualties(parties,{casualties:{attacker:{looter:{killed:6}}}},'attacker');
  assert.equal(parties[0].troops[0].count,10);assert.equal(parties[1].troops[0].count,4);
});
test('C12 a lost prisoner transport releases the heroes attached to it',()=>{
  const {g,h}=setup(),q=g.makeParty('lord',2,2);h.prisonerOf=q.id;q.heroPrisoners=[h.id];
  g.removeParty(q);assert.ok(!h.prisonerOf);
});
test('C13 a vanished host releases all followers immediately',()=>{
  const {g}=setup(),a=g.makeParty('lord',1,2),b=g.makeParty('lord',2,2);
  a.besieging='a';b.besieging='a';b.army=a.id;b.follow=a.id;
  g.settlements.a={siege:{by:a.id}};
  g.removeParty(a);assert.ok(!b.army && !b.follow && !b.besieging && !g.settlements.a.siege);
});
test('C14 a paid retinue survives ending a player siege',()=>{
  const {g,p,pl,sim}=setup(),q=g.makeParty('lord',2,2);
  pl.army=[q.id];q.army=p.id;q.besieging='s';p.besieging='s';
  sim.endSiege({id:'s',siege:{by:p.id,byPlayer:true}});
  assert.equal(q.army,p.id);assert.ok(!q.besieging);
});
test('C15 an incomplete route cannot open a distant town',()=>{
  const {g,p,sim}=setup();
  g.settlements.a={id:'a',kind:'town',x:100,y:100};
  p.target={type:'settlement',id:'a'};p.path=[[p.x,p.y]];
  assert.equal(sim.advance(.1)?.type,'blocked');assert.ok(!p.target);
});
test('C16 a moving quarry that changed course by four units remains reachable',()=>{
  const {g,p,sim}=setup();const q=g.makeParty('lord',6,2);
  p.tx=p.x;p.ty=p.y;p.target={type:'party',id:q.id};p.path=[[p.x,p.y]];
  sim.pf.find=()=>[[6,2]];sim.moveAll(.1);
  assert.ok(p.path?.length);
});
test('C17 no food-free solo march',()=>{
  const {p,sim}=setup();p.troops=[];sim.eat(p,1);assert.ok(p.foodAcc>0);
});
test('C18 the food estimate accounts for passengers and consumption already accrued',()=>{
  const {p,g,pl,sim}=setup();pl.settlers={n:12};p.foodAcc=.65;pl.inventory.goods={grain:10};
  const before=foodDays(g);sim.eat(p,1);assert.ok(Math.abs(before-foodDays(g)-1)<1e-6);
});
test('C19 desertions use the seeded game stream',()=>{
  const {g,sim,p}=setup();p.morale=1;p.troops=[];addTroops(p,'looter',10);
  const original=Math.random;
  try {Math.random=()=>{throw Error('unseeded')};playerDaily(g,sim);}
  finally {Math.random=original;}
  assert.equal(p.troops[0].count,9);
});
test('C20 an oversized inventory withdrawal must not consume a partial stack',()=>{
  const {g,pl}=setup();pl.inventory.items=[{id:'item',count:2}];
  assert.equal(removeItem(g,'item',3),false);assert.equal(pl.inventory.items[0].count,2);
});
test('C21 malformed removal quantities cannot spawn troops or prisoners',()=>{
  const {g,p}=setup();p.troops=[];addTroops(p,'looter',10);p.prisoners=[{id:'looter',count:2}];
  removeTroops(p,'looter',-2);dismiss(g,'looter',-1,true);
  assert.equal(p.troops[0].count,10);assert.equal(p.prisoners[0].count,2);
});
