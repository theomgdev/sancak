// Deterministic campaign smoke bot. No save slots, network services or runtime dependencies.
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { RNG } from '../src/core/rng.js';
import { Game } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { playerDaily, playerParty, createPlayer, buyGood, sellGood, foodDays } from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { packageCampaign, previewCampaign } from '../src/sim/archive.js';
import { commission } from '../src/sim/annals.js';
import { enterGuild, crafts } from '../src/sim/guild.js';
import { buildSaray } from '../src/sim/saray.js';
import { shore } from '../src/sim/coast.js';
import { vessel, routes, sail } from '../src/sim/maritime.js';
import { castNet, buySalt } from '../src/sim/fishery.js';
import { GOOD_IDS } from '../src/data/goods.js';

const seeds = (process.env.QA_SEEDS || '89,202,99').split(',').map(Number);
const days = Number(process.env.QA_DAYS || 8);
assert.ok(Number.isSafeInteger(days) && days>0 && seeds.every(Number.isSafeInteger));
const timings = [], summary=[];
const checkStacks = (rows, owner) => {
  for (const t of rows || []) {
    if (!Number.isInteger(t.count) || t.count < 0 || !(t.wounded >= 0 && t.wounded <= t.count) ||
        (t.xp != null && (!Number.isFinite(t.xp) || t.xp < 0))) {
      throw Error(owner+' '+JSON.stringify(t));
    }
  }
};
function verify(g) {
  const pl=g.player, hero=g.heroes[pl.heroId];
  assert.equal(playerParty(g).leader,hero.id);
  assert.ok(Number.isFinite(pl.gold) && pl.gold>=0 && Number.isFinite(foodDays(g)));
  assert.equal(new Set(pl.companions).size,pl.companions.length);
  assert.ok(!pl.companions.includes(hero.id));
  assert.ok(Object.values(pl.inventory.goods).every(n=>Number.isFinite(n)&&n>=0));
  for(const p of Object.values(g.parties)){
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
    checkStacks(p.troops,p.id);
    checkStacks(p.prisoners,p.id);
  }
  for(const s of Object.values(g.settlements)){
    checkStacks(s.garrison,s.id);
    if(s.siege)assert.ok(g.parties[s.siege.by],s.id+' has a missing besieger');
  }
}
async function run(seed){
  const t=performance.now(), rng=new RNG(seed);
  let g=new Game(seed);
  g.ensureRealmsAround(0,0);
  const towns=Object.values(g.settlements).filter(s=>s.kind==='town');
  const first=towns.find(s=>shore(g.world,s)) || towns[0], id=first.id;
  createPlayer(g,{name:'Yolcu',culture:first.culture,x:first.x+1,y:first.y,gold:20000});
  let sim=new Sim(g), dayFailure;
  // Game.emit logs listener failures instead of throwing. Surface them to CI too.
  const attach = () => g.on('day',()=>{
    try { playerDaily(g,sim); } catch (error) { dayFailure=error; }
  });
  attach();
  const setupMs=performance.now()-t;
  commission(g,'ring');enterGuild(g,rng.pick(crafts));buildSaray(g,first);
  if(first.harbour)vessel(g,'skiff');
  let trades=0, visits=0, reloads=0;
  for(let i=0;i<days;i++){
    try {
      const town=g.settlements[id];
      for(let j=0;j<16;j++){
        const good=rng.pick(GOOD_IDS), before=g.player.gold, stock=town.market[good]||0;
        const {got}=buyGood(g,sim,town,good,rng.int(1,6));
        if(!got)continue;
        sellGood(g,sim,town,good,got);trades++;
        assert.ok(g.player.gold<=before,good+' round trip yielded gold');
        assert.ok(Math.abs(town.market[good]-stock)<1e-6);
      }
      if(g.player.fleet && i%4===0 && shore(g.world,town)){
        // Full clock on crossings. Between visits, exercise the daily tick directly.
        const island=routes(g,town)[0];
        if(await sail(g,sim,island.id,true)){
          visits++;
          if(castNet(g,town,'light')) assert.equal(castNet(g,town,'haul'),false);
          buySalt(g,town,1);
          g.player.fleet.island=null;
        }
      }
      g.day++;
      const start=performance.now();
      sim.daily();
      if(dayFailure)throw dayFailure;
      timings.push(performance.now()-start);
      verify(g);
      if(i%3===0){
        const next=deserialize(serialize(g));
        assert.equal(next.player.gold,g.player.gold);
        assert.deepEqual(playerParty(next).troops,playerParty(g).troops);
        assert.equal(next.simRng.s,g.simRng.s);
        g=next;sim=new Sim(g);attach();reloads++;
        verify(g);
      }
    } catch (error) {
      console.error('QA_SEEDS='+seed+' QA_DAYS='+(i+1), {day:g.day, step:i});
      throw error;
    }
  }
  assert.ok(trades>0 && reloads>0);
  const file = await packageCampaign(serialize(g));
  const preview = await previewCampaign(file.blob);
  assert.deepEqual([preview.seed,preview.day,preview.name],[g.seed,g.day,g.heroes[g.player.heroId].name]);
  return {seed,days,trades,visits,reloads,setupMs:Math.round(setupMs),bytes:Buffer.byteLength(serialize(g))};
}
for(const seed of seeds)summary.push(await run(seed));
timings.sort((a,b)=>a-b);
const quantile=q=>+timings[Math.ceil(timings.length*q)-1].toFixed(2);
console.log(JSON.stringify({summary,dailyMs:{median:quantile(.5),p95:quantile(.95)}},null,2));
