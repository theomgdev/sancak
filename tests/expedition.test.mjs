import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { createPlayer, playerParty, playerClan } from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { support, campaignWin, expeditionDay, writsDay, agents, appoint, merit } from '../src/sim/expedition.js';

function front(){
  const g=new Game(202);
  g.ensureRealmsAround(0,0);
  createPlayer(g,{name:'Ay',culture:'steppe',x:0,y:0,gold:6000});
  const [k,e]=Object.values(g.kingdoms);
  k.wars=[e.id];e.wars=[k.id];
  playerClan(g).kingdom=k.id;k.clans.push(playerClan(g).id);
  expeditionDay(g);
  return g;
}
test('service requires actual deliveries, is counted once, survives loading and ends at peace',()=>{
  const g=front(),a=g.player.expedition,s=g.settlements[a.base];
  assert.ok(support(g,'join'));assert.ok(!support(g,'join'));
  g.player.inventory.goods.grain=32;
  s.foodStock=0;
  const p=playerParty(g);p.x=s.x+10;p.y=s.y;
  assert.ok(!support(g,'supply'));
  p.x=s.x;
  for(let i=0;i<3;i++)assert.ok(support(g,'supply'));
  assert.ok(!support(g,'supply'));assert.equal(s.foodStock,24);
  campaignWin(g,{x:s.x,y:s.y,kind:'lord',kingdom:a.enemy});
  assert.equal(merit(a),5);
  const h=deserialize(serialize(g));
  h.kingdoms[a.realm].wars=[];
  expeditionDay(h);
  assert.equal(h.player.lastExpedition.points,5);
  const inf=playerClan(h).influence;
  expeditionDay(h);assert.equal(playerClan(h).influence,inf);
});
test('deputies respect the reserve, retain weekly cycle and lose authority on transfer',()=>{
  const g=front(),s=g.settlements[g.player.expedition.base],old=g.clans[s.owner];
  g.setOwner(s,playerClan(g));
  const h=agents(g)[0];
  assert.ok(h);
  assert.ok(!appoint(g,s.id,'vizier',h.id,1e9));
  assert.ok(appoint(g,s.id,'purse',h.id,900));
  s.loyalty=22;g.player.gold=501;
  g.day++;writsDay(g);
  assert.equal(s.tax,'low');assert.equal(s.daily,'festival');assert.equal(g.player.gold,501);
  assert.ok(appoint(g,s.id,'captain',h.id,0));g.day++;writsDay(g);
  assert.equal(s.writ.log.length,0);
  g.setOwner(s,old);assert.ok(!s.writ);
});
