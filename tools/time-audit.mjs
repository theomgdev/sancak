// A real, uninterrupted campaign clock. Unlike the economy soak this runs
// every quarter-hour of movement, AI decision, meal and daily listener.
import assert from 'node:assert/strict';
import { Game, DAYS_PER_YEAR } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer, playerParty, playerHero, playerDaily } from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { spendTime, now, HOURS } from '../src/sim/time.js';

const seeds=(process.env.QA_SEEDS || '89,99,202').split(',').map(Number);
const days=Number(process.env.QA_DAYS || 3);
for (const seed of seeds) {
  let g=new Game(seed);
  g.ensureRealmsAround(0,0);
  const town=Object.values(g.settlements).find(s=>s.kind==='town');
  createPlayer(g,{name:'Zaman',culture:town.culture,x:town.x,y:town.y,gold:30000});
  const start=now(g), age=g.age(playerHero(g));
  let hours=0, midnights=0, stays=0, reloads=0, error;
  const durations=Object.values(HOURS).filter(x=>x<=12);
  function connect(g){
    const sim=new Sim(g);
    g.on('hour',()=>hours++);
    g.on('day',()=>{
      midnights++;
      try{playerDaily(g,sim);}catch(e){error=e;}
    });
    return sim;
  }
  let sim=connect(g);
  for(let d=0; d<days; d++){
    const p=playerParty(g);
    p.inSettlement=town.id;
    let remaining=24;
    while(remaining>0){
      const step=Math.min(remaining,durations[(seed+stays*13)%durations.length]);
      const result=spendTime({g,sim},step);
      assert.equal(result.interrupt,null);
      assert.equal(result.hours,step);
      assert.ok(!g._staying && !g.player.waiting);
      if(error)throw error;
      assert.ok(Number.isFinite(g.player.gold));
      assert.ok(!p.troops.some(t=>t.wounded>t.count || !Number.isFinite(t.xp)));
      remaining-=step;
      stays++;
    }
    assert.equal(now(g),start+(d+1)*24);
    assert.equal(hours,(d+1)*24);
    assert.equal(midnights,d+1);
    assert.ok(Math.abs(g.age(playerHero(g))-age-(d+1)/DAYS_PER_YEAR)<1e-8);
    if(d%3===2){
      const other=deserialize(serialize(g));
      assert.equal(now(other),now(g));
      assert.equal(g.player.gold,other.player.gold);
      assert.equal(g.simRng.s,other.simRng.s);
      g=other;sim=connect(g);reloads++;
    }
  }
  console.log({seed,midnights,hours,stays,reloads});
}
