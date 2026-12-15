import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { createPlayer } from '../src/sim/player.js';
import { serialize,deserialize } from '../src/sim/save.js';
import { ambitions,ambitionsDay,backWish } from '../src/sim/ambitions.js';
import { buildSettlementArrays } from '../src/render/settlementMeshes.js';

function town(){
  const g=new Game(89);
  g.ensureRealmsAround(0,0);
  const s=Object.values(g.settlements).find(x=>x.kind==='town');
  createPlayer(g,{name:'Şule',culture:'steppe',x:s.x,y:s.y,gold:2400});
  g.day=1;ambitionsDay(g);
  return {g,s};
}
test('an unassisted local lord spends treasury to gain trust, a sponsored merchant wins office',()=>{
  const {g,s}=town();
  const l=ambitions(g).find(r=>r.s===s&&r.a.kind==='mend');
  const m=ambitions(g).find(r=>r.s===s&&r.a.kind==='hall');
  g.clans[l.h.clan].gold=1000;
  assert.ok(backWish(g,m.h.id));assert.ok(!backWish(g,m.h.id));
  assert.equal(g.player.gold,2320);
  const fresh=deserialize(serialize(g));
  for(const h of [g,fresh]){
    for(h.day=2;h.day<=16;h.day++){
      ambitionsDay(h);ambitionsDay(h);
    }
    assert.equal(h.clans[l.h.clan].gold,910);
    assert.equal(h.settlements[s.id].guildHead,m.h.id);
    assert.ok(h.player.motives.length<=32);
  }
  assert.deepEqual(fresh.player.annals,g.player.annals);
});
test('a lost town leaves a claim with the previous lord until restored',()=>{
  const {g,s}=town(),c=g.clans[s.owner],h=g.heroes[c.leader];
  g.setOwner(s,Object.values(g.clans).find(o=>o.kingdom!==c.kingdom));
  assert.equal(h.wish.kind,'return');
  g.setOwner(s,c);g.day+=3;ambitionsDay(g);assert.equal(h.wish.success,true);
});
test('new yurt adds a real camp, water excludes it',()=>{
  const d={id:'v',kind:'village',culture:'steppe',size:.6,x:0,y:0};
  const count=(yurt,h)=>buildSettlementArrays({...d,yurt},()=>h).triCount;
  assert.ok(count(true,1)>count(false,1));
  assert.equal(count(true,0),count(false,0));
});
