import { seasonOf } from '../src/sim/calendar.js';
import './helpers/fake-dom.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game,DAYS_PER_YEAR } from '../src/sim/game.js';
import { createPlayer } from '../src/sim/player.js';
import { setLang } from '../src/i18n/index.js';
import { serialize,deserialize } from '../src/sim/save.js';
import { createTourney, playerPair, advance, meOf } from '../src/sim/tourney.js';
import { circuit, circuitDay, entered, register, circuitTourney, circuitBout, settleCircuit,
  standings, qualified, fanBonus, FINAL_GOLD } from '../src/sim/circuit.js';
import { circuitPage } from '../src/ui/circuit.js';

function game() {
  const g = new Game(205);
  createPlayer(g,{culture:'steppe',x:0,y:0,gold:2500,name:'Alp'});
  for (let i=0;i<5;i++) {
    const id='town'+i;
    g.settlements[id]={id,kind:'town',name:id,culture:'steppe',x:100+i*50,y:50,tournamentDay:i*5};
  }
  return g;
}
function start(g,index) {
  const stop=circuit(g).stops[index], s=g.settlements[stop.town];
  g.day=stop.start;
  circuitDay(g);
  const T=circuitTourney(g,s,createTourney(g,s,{luck:1}));
  assert.ok(register(g,T));
  return T;
}
function win(g,T) {
  while(!T.done) {
    const opp=playerPair(T).find(e=>!e.isMe);
    circuitBout(g,T,opp,true);
    advance(T,[meOf(T)]);
  }
  assert.ok(settleCircuit(g,T));
}

test('the route uses real local dates, seasonal gaps and distinct towns, no campaign RNG draws',()=>{
  const g=game(), seed=g.simRng.s;
  circuitDay(g);
  assert.equal(g.player.circuit,undefined);
  const c=circuit(g);
  assert.equal(new Set(c.stops.map(s=>s.town)).size,4);
  c.stops.forEach((s,i)=>{
    assert.equal((s.start+g.settlements[s.town].tournamentDay)%21,0);
    assert.equal(seasonOf(s.start),i);
    assert.ok(s.end<=DAYS_PER_YEAR);
    if (i) assert.ok(c.stops[i-1].end<s.start);
  });
  assert.equal(g.simRng.s,seed);
});

test('four seeds play two championship rounds, awards once, named rivals and supporters persist across seasons',()=>{
  let g=game();
  const first=start(g,0), rival=playerPair(first).find(e=>e.rival);
  assert.equal(new Set(first.entrants.map(e=>e.id)).size,16);
  win(g,first);
  const fans=g.player.circuit.fans;
  assert.ok(fans>0);
  assert.equal(settleCircuit(g,first),false);
  g=deserialize(serialize(g));
  const c=circuit(g), next=start(g,1);
  assert.equal(next.entrants.find(e=>e.id===rival.id).look,rival.look);
  assert.equal(next.favour,40+fanBonus(c));
  win(g,next);
  win(g,start(g,2));
  assert.equal(standings(g)[0].points,45);
  assert.ok(qualified(g));
  const T=start(g,3);
  assert.equal(T.entrants.length,4);
  assert.equal(T.prizeGold,createTourney(g,T.s).prizeGold+FINAL_GOLD);
  win(g,T);
  assert.equal(T.round,2);
  assert.equal(c.titles,1);
  assert.equal(settleCircuit(g,T),false);
  g.day=DAYS_PER_YEAR;
  circuitDay(g);
  const later=circuit(g);
  assert.equal(later.titles,1);
  assert.equal(later.last,'Alp');
  assert.ok(later.rivals.find(r=>r.id===rival.id).won>=1);
  assert.equal(later.fans,Math.floor(c.fans*.8));
});

test('withdrawal and missing the rest of the tour cannot win the title or replay the same purse',()=>{
  const g=game(),T=start(g,0),rival=playerPair(T).find(e=>e.rival);
  circuitBout(g,T,rival,false);
  circuitBout(g,T,rival,false);
  assert.ok(settleCircuit(g,T,true));
  const c=circuit(g);
  assert.equal(c.rivals.find(r=>r.id===rival.id).lost,1);
  assert.equal(c.stops[0].points.me,undefined);
  const other=Object.values(g.settlements).find(s=>s!==T.s);
  assert.ok(register(g,createTourney(g,other)));
  assert.ok(entered(g,T.s));
  assert.equal(register(g,T),false);
  g.day=c.stops[3].start;
  circuitDay(g);
  assert.equal(qualified(g),false);
  const town=g.settlements[c.stops[3].town];
  assert.equal(circuitTourney(g,town,createTourney(g,town)).stop,undefined);
  g.day=c.stops[3].end;
  circuitDay(g);
  assert.ok(c.stops[3].champ);
  assert.equal(c.titles,0);
  assert.equal(entered(g,T.s),false);
});

test('both ledger languages show the dates and riding to the next host uses normal map travel',()=>{
  const g=game(),root=document.createElement('section');
  let target;
  try {
    for (const lang of ['en','tr']) {
      setLang(lang);
      root.textContent='';
      circuitPage({g,goTo:s=>{target=s;}},root,()=>{});
      assert.match(root.textContent,lang==='tr'?/Büyük final/:/Championship/);
      root.querySelector('button').click();
      assert.equal(target.id,circuit(g).stops[0].town);
    }
  } finally {setLang('tr');}
});
