// A real, uninterrupted campaign clock. Unlike the economy soak this runs
// every quarter-hour of movement, AI decision, meal and daily listener.
import assert from 'node:assert/strict';
import { Game, DAYS_PER_YEAR } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer, playerParty, playerHero, playerDaily } from '../src/sim/player.js';
import { questsDaily } from '../src/ui/quests.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { spendTime, now, HOURS } from '../src/sim/time.js';

const fullYear=process.argv.includes('--year');
const seeds=(process.env.QA_SEEDS || (fullYear ? '89' : '89,99,202')).split(',').map(Number);
const days=fullYear ? DAYS_PER_YEAR : Number(process.env.QA_DAYS || 3);
assert.ok(Number.isSafeInteger(days) && days>0 && seeds.every(Number.isSafeInteger));
for (const seed of seeds) {
  let g=new Game(seed);
  g.ensureRealmsAround(0,0);
  const town=Object.values(g.settlements).find(s=>s.kind==='town');
  createPlayer(g,{name:'Zaman',culture:town.culture,x:town.x,y:town.y,gold:30000});
  const start=now(g), age=g.age(playerHero(g));
  let hours=0, midnights=0, stays=0, reloads=0, error;
  const seasons={spring:0,summer:0,autumn:0,winter:0};
  let lastYear=g.year, yearTurns=0, conquests=0;
  const camps=new Set();
  const durations=Object.values(HOURS).filter(x=>x<=12);
  function connect(g){
    const sim=new Sim(g);
    g.on('hour',()=>{
      hours++;
      // A siege spans many watches and can outlive several reloads.
      for(const s of Object.values(g.settlements)) if(s.siege)
        camps.add(s.id+'@'+s.siege.start);
    });
    g.on('owner',s=>{if(s?.siege)conquests++;});
    g.on('day',()=>{
      midnights++;
      try {
        const prev=g.player.ledger.at(-1);
        playerDaily(g,sim);
        questsDaily({g,sim});
        const entry=g.player.ledger.at(-1);
        assert.equal(entry.day,g.day);
        if(prev) assert.equal(entry.gold-prev.gold,entry.income-entry.wages);
        seasons[g.season]++;
        if(g.year!==lastYear){
          assert.equal(g.day % DAYS_PER_YEAR,306); // 1 January
          assert.equal(g.year,++lastYear);
          yearTurns++;
        }
      } catch(e){error ||= e;}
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
      assert.equal(other.dateText(),g.dateText());
      assert.deepEqual(other.daylight,g.daylight);
      assert.deepEqual(other.player.ledger,g.player.ledger);
      assert.equal(g.player.gold,other.player.gold);
      assert.equal(g.simRng.s,other.simRng.s);
      g=other;sim=connect(g);reloads++;
    }
  }
  if(days===DAYS_PER_YEAR){
    assert.equal(yearTurns,1);
    assert.deepEqual(seasons,{spring:92,summer:92,autumn:91,winter:90});
  }
  console.log({seed,midnights,hours,stays,reloads,seasons,yearTurns,sieges:camps.size,conquests});
}
