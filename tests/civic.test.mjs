import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { createPlayer } from '../src/sim/player.js';
import { serialize,deserialize } from '../src/sim/save.js';
import { deliver, enterGuild, exam, prove, stand, guildRate } from '../src/sim/guild.js';
import { endow, endowmentDay, fund } from '../src/sim/endowment.js';
import { holdingsDaily, holdingsIncome, holdingYield } from '../src/sim/homestead.js';
import { buildSettlementArrays } from '../src/render/settlementMeshes.js';
function start(){
  const g=new Game(112);
  g.ensureRealmsAround(0,0);
  const s=Object.values(g.settlements).find(x=>x.kind==='town');
  createPlayer(g,{name:'Ali',culture:'steppe',x:s.x+3,y:s.y+3,gold:4500});
  return {g,s};
}
test('goods leave the bag and reach the market, mastery and elections cannot be repeated',()=>{
  const {g,s}=start(),p=g.player;
  assert.ok(enterGuild(g,'wool_weaver'));
  assert.ok(!enterGuild(g,'tannery'));
  p.inventory.goods.wool=9;
  const old=s.market.cloth||0;
  for(let i=0;i<6;i++){assert.ok(deliver(g,true));assert.ok(!deliver(g));g.day+=2;}
  assert.equal(p.inventory.goods.wool,0);assert.equal(s.market.cloth,old+9);
  const a=exam(g);
  assert.ok(!prove(g,a.choices.find(id=>id!==a.answer)));
  assert.ok(!prove(g,exam(g).answer));g.day+=2;
  assert.ok(prove(g,exam(g).answer));assert.ok(stand(g));assert.ok(!stand(g));
  assert.equal(guildRate(g,s),.68);
  g.day+=42;assert.equal(guildRate(g,s),.86);
});
test('half-yield trusts conserve income at the reserve cap, work once and survive succession saves',()=>{
  const {g,s}=start();
  const h={village:Object.values(g.settlements).find(x=>x.kind==='village').id,kind:'farm'};
  g.player.holdings=[h];const total=holdingYield(g,h).n;
  assert.ok(endow(g,'water'));assert.ok(!endow(g,'water'));
  assert.ok(fund(g,s.id,h));
  s.waqf.reserve=599;
  holdingsDaily(g,g.rng);assert.equal(holdingsIncome(g)+s.waqf.reserve,599+total);
  const fresh=deserialize(serialize(g));fresh.day+=7;endowmentDay(fresh);endowmentDay(fresh);
  assert.equal(fresh.settlements[s.id].waqf.reserve,570);
});
test('civic meshes add geometry only on suitable land with modest triangle cost',()=>{
  const desc={id:'v',kind:'town',x:0,y:0,culture:'steppe',size:.6};
  const count=(d,h)=>buildSettlementArrays(d,()=>h).triCount;
  for(const waqf of ['school','clinic','water','kitchen','bridge','library']){
    const full={...desc,waqf,saray:true};
    assert.equal(count(full,0),count(desc,0));
    const delta=count(full,1)-count(desc,1);assert.ok(delta>120 && delta<800);
  }
});
