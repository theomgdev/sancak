import * as M from '../src/sim/merchant.js';
import { buildSaray, manageSaray, sarayDay } from '../src/sim/saray.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer } from '../src/sim/player.js';

function world() {
  const g = new Game(44);
  createPlayer(g, {culture:'steppe',name:'Ay',gold:80000,x:0,y:0,startGoods:{}});
  const town = (id,x) => g.settlements[id] = {id,name:id,x,y:0,kind:'town',culture:'steppe',market:{grain:50},
    workshops:[],garrison:[],prosperity:6800,loyalty:62,security:62};
  const p = g.parties[g.player.partyId];
  p.x=p.y=0;
  return { g, p, a:town('a',0), b:town('b',60) };
}

function inn() {
  const w=world();
  assert.ok(buildSaray(w.g,w.a));
  w.h=w.g.player.inns[0];
  return w;
}
function tick(g,price=()=>10) { g.day++; sarayDay(g,{price}); }
function route() {
  const w=world(), {g}=w, q=w.q=g.makeParty('caravan',0,0);
  q.owner='player'; q.cargo={};
  assert.ok(M.setRoute(g,q,{from:'a',to:'b',good:'grain',qty:12,buy:11,sell:18}));
  return w;
}

test('T14 quarantined inns cannot buy provisions or take visitors',()=>{
  const {g,a,h}=inn();
  a.plague={quarantine:true};
  tick(g);
  assert.ok(!h.last);
  assert.equal(a.market.grain,50);
  a.plague={immuneUntil:g.day+4};
  tick(g);
  assert.ok(h.last.guests>0);
});
test('T15 a parked caravan is one arrival until it leaves and comes back',()=>{
  const {g,h}=inn(), q=g.makeParty('caravan',0,0);
  tick(g); assert.equal(h.last.caravans,1);
  tick(g); assert.equal(h.last.caravans,0);
  q.x=60; tick(g); q.x=1; tick(g);
  assert.equal(h.last.caravans,1);
});
test('T16 a three-sack inn purchase pays each marginal grain price',()=>{
  const {g,a,h}=inn();
  h.rooms=true; h.keeper=true; h.reputation=100;
  a.prosperity=14000; a.market.grain=4;
  tick(g,s=>20-s.market.grain);
  assert.equal(h.last.bought,3);
  assert.equal(h.last.cost,13+5+16+17+18);
  assert.equal(a.market.grain,1);
});
test('T17 a guest transaction enters the player’s weighted purchase basis',()=>{
  const {g,a,h}=inn();
  h.guest={tale:0,until:g.day+1};
  g.player.inventory.goods.wool=2;
  g.player.buyLog={wool:{price:12}};
  assert.ok(manageSaray(g,a,'trade'));
  assert.equal(g.player.buyLog.wool.price,(24+57)/5);
});
test('T18 a warehouse lot survives a second purchase with a different cost',()=>{
  const {g}=world();
  assert.ok(M.openWarehouse(g,'a'));
  g.player.inventory.goods.wool=2;
  g.player.buyLog={wool:{price:15}};
  assert.ok(M.storeGoods(g,'a','wool',2));
  g.player.inventory.goods.wool=1;
  g.player.buyLog.wool={price:30};
  assert.ok(M.storeGoods(g,'a','wool',-2));
  assert.equal(g.player.buyLog.wool.price,20);
  assert.equal(g.player.inventory.goods.wool,3);
});
test('T19 rivals refrain from selling a lot that destroys its own margin',()=>{
  const {g,a,b}=route(); g.day=4;
  b.market.grain=0;
  M.merchantDay(g,{price:s=>s.id==='a'?10:s.market.grain?7:22});
  assert.equal(a.market.grain,50);
  assert.equal(b.market.grain,0);
});
test('T20 a siege between setting a route and signing blocks the deposit',()=>{
  const {g,q,b}=route(), gold=g.player.gold;
  b.siege={};
  assert.equal(M.signContract(g,q),false);
  assert.equal(g.player.gold,gold);
});
test('T21 an obsolete arrival cannot cancel travel toward the new stop',()=>{
  const {g,q,b}=route();
  q.target={type:'settlement',id:'a'}; q.path=[[0,0]];
  M.tradeStop(g,new Sim(g),q,b);
  assert.equal(q.target?.id,'a');
  assert.deepEqual(q.path,[[0,0]]);
});
test('T22 no mainland inventory transfers while docked on an island',()=>{
  const {g}=world();
  g.player.inventory.goods.wool=2;
  assert.ok(M.openWarehouse(g,'a'));
  g.player.fleet={island:'i'};
  assert.equal(M.storeGoods(g,'a','wool',2),false);
  assert.equal(g.player.inventory.goods.wool,2);
});
test('T23 switching from automatic trading values commission on actual deposits',()=>{
  const {g,q,a}=route();
  q.cargo={wool:3}; a.market.wool=0;
  M.tradeStop(g,{price:(s,id)=>id==='wool'?100-20*s.market.wool:50},q,a);
  assert.equal(q.earned,Math.round((80+60+40)*.9*.12));
  assert.equal(a.market.wool,3);
});
