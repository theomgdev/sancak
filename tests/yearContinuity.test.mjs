import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { daylightAt, solarHour } from '../src/sim/calendar.js';
import { nightLevel, createBattle, timeName } from '../src/sim/combat.js';
import { createPlayer } from '../src/sim/player.js';
import { enlist } from '../src/sim/enlist.js';
import { veteranFace } from '../src/sim/rise.js';
import { serialize, deserialize } from '../src/sim/save.js';

test('the campaign, illustrations and battle sight agree at every sunrise and sunset', () => {
  const g = new Game(89);
  for (g.day=0;g.day<365;g.day++) {
    const sun = g.daylight;
    assert.equal(solarHour(0,sun),0);
    assert.equal(solarHour(sun.rise,sun),6);
    assert.equal(solarHour(sun.set,sun),18);
    for (const h of [sun.rise-.01,sun.rise+.01,sun.set-.01,sun.set+.01]) {
      g.hour=h;
      assert.equal(nightLevel(h,sun)>.5,g.isNight);
    }
  }
  assert.equal(nightLevel(18.75,daylightAt(295)),1);
  assert.equal(nightLevel(18.75,daylightAt(112)),0);
  assert.equal(nightLevel(18.75),0); // pre-calendar encounter
  const battle = createBattle({timeOfDay:18.75,daylight:daylightAt(295)});
  const saved = JSON.parse(JSON.stringify(battle));
  assert.equal(saved.timeOfDay,18.75);
  assert.equal(timeName(saved.timeOfDay,saved.daylight),timeName(22));
});

test('a named veteran retains years before an old calendar cutover and continues ageing',()=>{
  const g=new Game(12);
  createPlayer(g,{name:'Alp',culture:'steppe',x:2,y:2,gold:500});
  const vet = {id:'v1',name:'Çelik',since:10,culture:'steppe'};
  g.day=10;
  const young=veteranFace(g,vet).age;
  const old=JSON.parse(serialize(g));
  old.day=10+84*4;
  delete old.calendarOffset;
  const migrated=deserialize(old);
  assert.equal(veteranFace(migrated,vet).age,young+4);
  migrated.day+=365;
  assert.equal(veteranFace(deserialize(serialize(migrated)),vet).age,young+5);
});

test('service pays for the enemy faced, not survivors after capture or men already wounded',()=>{
  for(const defend of [false,true]){
    const g=new Game(42);
    createPlayer(g,{name:'Alp',culture:'steppe',x:2,y:2,gold:500});
    const lord=g.makeHero(g.simRng,{culture:'steppe',age:35});
    const host=g.makeParty('lord',2,2,{leader:lord.id});
    lord.party=host.id;
    assert.ok(enlist(g,lord).ok);
    const foe=g.makeParty('bandit',2,2);
    const troop=g.parties[g.player.partyId].troops[0].id;
    host.troops=[{id:troop,count:300,wounded:0}];
    foe.troops=[{id:troop,count:30,wounded:10}];
    const sim=new Sim(g);
    sim.afterVictory=(winner,loser)=>{
      assert.equal(winner.id,host.id);
      loser.troops=[];
    };
    const before=g.player.gold;
    sim.aiBattle(...(defend?[foe,host]:[host,foe]));
    assert.equal(g.player.gold-before,26);
    assert.equal(g.player.enlisted.xp,97);
  }
});
