import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlayer, playerParty } from '../src/sim/player.js';
import { Game } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { shore, seaLane, ports } from '../src/sim/coast.js';
import { pier, vessel, routes, quote, sail } from '../src/sim/maritime.js';

function coast(){
  const g=new Game(89);
  g.ensureRealmsAround(0,0);
  const s=Object.values(g.settlements).find(s=>shore(g.world,s));
  createPlayer(g,{name:'Ali',culture:'steppe',x:s.x+2,y:s.y,gold:5000});
  return {g,s,sim:new Sim(g)};
}
test('coastal generation checks actual water and regenerates after roundtrip without a saved map',()=>{
  const {g,s}=coast(), fresh=deserialize(serialize(g));
  const found=ports(g);
  assert.ok(found.length>1);
  assert.equal(Object.hasOwn(fresh.settlements[s.id],'harbour'),false);
  assert.deepEqual(pier(fresh).harbour,s.harbour);
  for(const t of found){
    const h=t.harbour;
    assert.equal(g.world.biome(h.island.x,h.island.y),'sea');
    assert.ok(Math.hypot(h.dx,h.dy)>.99);
  }
  const world={rawHeight:x=>Math.abs(x-100)<15?4:-1};
  assert.equal(seaLane(world,{x:0,y:5,dx:1,dy:0},{x:200,y:0,dx:-1,dy:0}),null);
});
test('island roundtrip charges once, rejects overlapping commands, carries weather and hull costs',async()=>{
  const {g,s,sim}=coast();
  assert.ok(vessel(g,'skiff'));assert.ok(!vessel(g,'skiff'));
  const r=routes(g,s)[0];
  const before=g.day*24+g.hour;
  g.weatherAt=()=> 'storm';
  const safe=quote(g,s,r,true),fast=quote(g,s,r,false);
  assert.equal(safe.hours-fast.hours,8);assert.equal(fast.wear-safe.wear,16);
  const voyage=sail(g,sim,r.id,true,async()=>{});
  assert.ok(!await sail(g,sim,r.id,true));
  assert.ok(await voyage);
  assert.equal(g.day*24+g.hour,before+safe.hours);
  assert.equal(g.player.fleet.island,r.id);
  assert.equal(g.player.gold,4250-safe.fee);
  assert.ok(!vessel(g,'repair'));
  g.player.fleet.island=null;
  assert.ok(vessel(g,'repair'));
  assert.ok(!vessel(g,'repair'));
});
test('personal hostility and rebellion close the harbour even in peacetime',()=>{
  const {g,s}=coast(),id=g.kingdomOfSettlement(s).id;
  const gold=g.player.gold;
  g.player.hostileKingdoms=[id];
  assert.equal(vessel(g,'skiff'),false);
  g.player.hostileKingdoms=[];
  g.player.rebelFrom=id;
  assert.equal(vessel(g,'cog'),false);
  assert.equal(g.player.gold,gold);
});
test('port transfer reaches dry ground by a checked sea lane. Blockade and heavy cargo prevent boarding',async()=>{
  const {g,s,sim}=coast();
  assert.ok(vessel(g,'cog'));
  const r=routes(g,s).find(r=>!r.round);
  assert.ok(r);
  const to=g.settlements[r.id];
  to.siege={};assert.ok(!await sail(g,sim,r.id));to.siege=null;
  const bag=g.player.inventory.goods, old=bag.grain;
  bag.grain=50000;assert.ok(!await sail(g,sim,r.id));bag.grain=old||0;
  assert.ok(await sail(g,sim,r.id));
  const q=playerParty(g);
  assert.equal(pier(g).id,r.id);
  assert.equal(g.player.fleet.port,r.id);
  assert.ok(g.world.height(q.x,q.y)>0);
  assert.equal(q.inSettlement,null);
  assert.equal(!!g._sailing,false);
});
