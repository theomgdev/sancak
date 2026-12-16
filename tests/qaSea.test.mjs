import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { createPlayer, playerParty } from '../src/sim/player.js';
import { routes, sail, vessel, quote } from '../src/sim/maritime.js';
import { shore } from '../src/sim/coast.js';

function start(){
  const g=new Game(89);g.ensureRealmsAround(0,0);
  const town=Object.values(g.settlements).find(s=>shore(g.world,s));
  createPlayer(g,{name:'Deniz',culture:'steppe',x:town.x+2,y:town.y,gold:3000});
  assert.ok(vessel(g,'skiff'));
  const [island,lane]=routes(g,town);
  return {g,town,island,lane,dest:g.settlements[lane.id],p:playerParty(g),fleet:g.player.fleet};
}
test('M01 a prisoner cannot take a sea passage even when party hold has expired',async()=>{
  const {g,island}=start();
  g.heroes[g.player.heroId].prisonerOf='lord';
  assert.ok(!await sail(g,{advance(){}},island.id));
});
test('M02 old dissolved armies do not strand the party at a port',async()=>{
  const {g,island}=start();g.player.army=['missing'];
  assert.ok(await sail(g,{advance(){}},island.id));
});
test('M03 passenger fares include travelling settlers',()=>{
  const {g,town,island}=start();
  const fee=quote(g,town,island,true).fee;
  g.player.settlers={n:41};
  assert.ok(quote(g,town,island,true).fee>=fee+36);
});
test('M04 vanished landing site is rejected before charging or advancing',async()=>{
  const {g,dest,lane}=start(),gold=g.player.gold;let hours=0;
  g.findDrySpot=()=>({x:dest.x+20,y:dest.y});
  assert.equal(await sail(g,{advance(){hours++;}},lane.id),false);
  assert.equal(g.player.gold,gold);assert.equal(hours,0);
});
test('M05 a port closed mid-passage does not count as a completed crossing',async()=>{
  const {g,dest,lane,fleet}=start();
  assert.ok(!await sail(g,{advance(){dest.siege={};}},lane.id));
  assert.equal(fleet.miles,0);assert.equal(fleet.last,undefined);
});
test('M06 a closed home port cannot land on the island',async()=>{
  const {g,island,town,fleet}=start();
  assert.ok(!await sail(g,{advance(){town.plague={quarantine:true};}},island.id));
  assert.equal(fleet.island,null);
});
test('M07 moving to another harbour does not leave the old chase target under the ship',async()=>{
  const {g,p,lane}=start();p.tx=p.x;p.ty=p.y;
  assert.ok(await sail(g,{advance(){}},lane.id));
  assert.deepEqual([p.tx,p.ty],[p.x,p.y]);
});
test('M08 opening the same harbour does not repeatedly rescan the sea floor',()=>{
  const {g,town,dest}=start();
  const raw=g.world.rawHeight.bind(g.world);let probes=0;
  g.world.rawHeight=(...args)=>{probes++;return raw(...args);};
  const list=routes(g,town);
  assert.ok(list.length>1);
  dest.siege={};
  assert.ok(!routes(g,town).some(r=>r.id===dest.id));
  assert.equal(probes,0);
});
