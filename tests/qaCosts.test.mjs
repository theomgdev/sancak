import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer } from '../src/sim/player.js';
import { warPressure } from '../src/sim/warzone.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { recruitsFor, troopTree } from '../src/data/troops.js';
import { CULTURE_IDS } from '../src/data/cultures.js';

test('market lord index and full party scan have identical campaign outcomes',()=>{
  const seed=new Game(776);
  seed.ensureRealmsAround(0,0);
  createPlayer(seed,{name:'Seher',culture:'steppe',x:5,y:4,gold:850});
  const data=serialize(seed);
  function run(reference){
    const g=deserialize(data),sim=new Sim(g);
    if(reference){
      const step=sim.economy.bind(sim);
      sim.economy=()=>{delete g._marketLords;step();};
    }
    for(let i=0;i<5;i++){
      g.day++;
      sim.daily();
      assert.ok(!g._marketLords);
    }
    return serialize(g);
  }
  assert.ok(run(true)===run(false),'daily market optimisation changed the saved world');
});
test('a siege or a change of allegiance revises local prices within the same day',()=>{
  const blue={wars:['enemy']},red={wars:['distant']};
  const s={x:0,y:0,owner:blue};
  const g={day:0,parties:{p:{kind:'lord',x:4,y:1,kingdom:'enemy'}},
    kingdomOfSettlement:t=>t.owner,partyKingdomId:p=>p.kingdom};
  const open=warPressure(g,s);
  s.siege={};
  assert.ok(warPressure(g,s)>open);
  s.siege=null;s.owner=red;
  assert.ok(warPressure(g,s)<open);
  red.wars.push('enemy');
  assert.ok(warPressure(g,s)>open);
});
test('changing a recruit picker never changes another village’s candidates',()=>{
  for(const culture of CULTURE_IDS) {
    const t=troopTree(culture);
    for(const noble of [false,true]){
      recruitsFor(culture,noble).pop();
      assert.deepEqual(recruitsFor(culture,noble),[noble?t.nobleRoot:t.root].filter(Boolean));
    }
  }
});
