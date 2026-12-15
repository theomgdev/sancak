import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { createPlayer, playerParty, playerHero, playerClan } from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { commission, witness, succession, loseRelic, relicMorale, recovery, reclaim, recordDeed } from '../src/sim/annals.js';
function start(){
  const g = new Game(99);
  g.ensureRealmsAround(0,0);
  createPlayer(g,{name:'Ay',culture:'steppe',x:0,y:0,gold:800});
  return deserialize(serialize(g));
}
test('legacy campaign, unique heirloom, named victories, recovery costs and inheritance',()=>{
  const g=start(), s=Object.values(g.settlements).find(s=>s.kind==='town');
  Object.assign(playerParty(g),{x:s.x,y:s.y});
  assert.ok(!commission(g,'unknown'));
  assert.ok(commission(g,'seal'));
  assert.ok(!commission(g,'ring'));
  assert.equal(g.player.gold,620);
  for(let i=0;i<3;i++)witness(g,s.name,'Turan');
  assert.equal(relicMorale(g),2);
  succession(g,playerHero(g),{name:'Ada',id:'next'});
  assert.equal(relicMorale(g),3);
  loseRelic(g,{clan:s.owner});
  const h=deserialize(serialize(g));
  assert.equal(relicMorale(h),0);
  const a=recovery(h);
  Object.assign(playerParty(h),{x:a.s.x+10,y:a.s.y});
  assert.ok(!reclaim(h));
  h.day+=14;
  assert.ok(reclaim(h));
  assert.equal(h.player.gold,620-a.price-180);
  assert.ok(!reclaim(h));
  assert.equal(relicMorale(h),3);
});
test('defter only records actual transfers affecting us and bounds save size',()=>{
  const g=start(),s=Object.values(g.settlements).find(s=>s.kind==='castle');
  const c=playerClan(g);
  g.setOwner(s,c);g.setOwner(s,c);
  assert.equal(g.player.annals.filter(x=>x.site?.id===s.id).length,1);
  for(let i=0;i<200;i++)recordDeed(g,'olsun','test');
  assert.equal(g.player.annals.length,180);
});
