import './helpers/fake-dom.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { createPlayer } from '../src/sim/player.js';
import { serialize,deserialize } from '../src/sim/save.js';
import { setLang } from '../src/i18n/index.js';
import { crisesDay, intervene, reliefTerms, CRISES, REST, DURATION } from '../src/sim/crises.js';
import { crisesPage } from '../src/ui/crises.js';

function setup(player=true) {
  const g=new Game(66);
  if(player) createPlayer(g,{culture:'steppe',x:0,y:0,gold:1000,name:'Orhan'});
  const k=g.kingdoms.r={id:'r',alive:true,name:'R',ruler:'a',clans:['a','b'],wars:[]};
  const a=g.clans.a={id:'a',leader:'h',kingdom:'r',gold:3000};
  const h=g.heroes.h={id:'h',alive:true,name:'Deniz',clan:'a',relation:0,birthDay:-2100};
  const s=g.settlements.s={kind:'town',id:'s',owner:'a',x:0,y:0,foodStock:0,loyalty:50,security:50,
    name:'Yurt',prosperity:4000,workshops:[],villages:['v','w']};
  const v=g.settlements.v={kind:'village',id:'v',owner:'a',hearth:260};
  g.settlements.w={...v,id:'w'};
  g.settlements.t={...s,x:25,id:'t',name:'T',villages:[]};
  return {g,k,s,a,h,v};
}
function through(g,day) {
  while(g.day<day) { g.day++; crisesDay(g); }
}
test('a true shortage must persist across saves. A healthy market never triggers famine',()=>{
  const {g,s}=setup();
  through(g,5);
  s.foodShortFrac=.9;
  through(g,8);
  assert.ok(!g.kingdoms.r.crisis);
  const saved=deserialize(serialize(g));
  crisesDay(saved);
  assert.ok(!saved.kingdoms.r.crisis);
  through(saved,9);
  assert.equal(saved.kingdoms.r.crisis.kind,'famine');
  assert.equal(saved.kingdoms.r.crisis.source.days,4);
  const e=saved.kingdoms.r.crisis;
  const p=saved.parties[saved.player.partyId];
  saved.player.inventory.goods.grain=24;
  p.x=200;
  assert.equal(intervene(saved,e,'deliver'),false);
  p.x=0;
  assert.ok(intervene(saved,e,'deliver'));
  assert.equal(saved.player.inventory.goods.grain,0);
  assert.equal(saved.settlements.s.foodStock,18);
  assert.equal(saved.settlements.t.foodStock,9);
  assert.equal(intervene(saved,e,'fund'),false);
  assert.equal(saved.player.gold,1000);
  assert.equal(saved.heroes.h.relation,5);
  through(saved,8+REST);
  assert.ok(!saved.kingdoms.r.crisis);
});

test('another realm cannot start a new emergency immediately after relief',()=>{
  const {g,k,s}=setup();
  const b=g.kingdoms.b={...k,id:'b',ruler:'b'};
  g.clans.b={id:'b',kingdom:'b'};
  const t=g.settlements.t;
  t.owner='b';
  t.workshops=[{idle:true},{idle:true}];
  s.foodShortFrac=.8;
  through(g,4);
  assert.ok(intervene(g,k.crisis,'fund'));
  through(g,38);
  assert.ok(!b.crisis);
  through(g,39);
  assert.equal(b.crisis.kind,'crash');
});
test('a disputed succession needs an actual changing throne under pressure',()=>{
  const {g,s,a,k,h}=setup();
  through(g,3);
  h.alive=false;h.deathDay=3;
  g.heroes.heir={...h,id:'heir',name:'Gül',alive:true,birthDay:-1100};
  a.leader='heir';
  through(g,4);
  assert.equal(k.crisis.kind,'succession');
  const mine=g.clans[g.player.clan];
  assert.equal(intervene(g,k.crisis,'deliver'),false);
  mine.influence=20;
  assert.ok(intervene(g,k.crisis,'deliver'));
  assert.equal(mine.influence,0);
  assert.equal(s.security,55);
});

test('without a player a failed regional market costs prosperity, then the court helps once and it ends',()=>{
  const {g,k,s,a}=setup(false);
  const seed=g.simRng.s;
  s.workshops=[{idle:true},{lastProfit:-20}];
  through(g,5);
  assert.equal(k.crisis.kind,'crash');
  through(g,5+DURATION);
  assert.equal(k.lastCrisis.local,true);
  assert.equal(k.lastCrisis.pulses,5);
  assert.equal(a.gold,2760);
  assert.equal(s.prosperity,4000-18*3.5);
  assert.equal(g.settlements.t.prosperity,4000-9*3.5);
  assert.equal(g.simRng.s,seed);
});
test('drought follows the actual summer weather. Rain brings recovery',()=>{
  const {g,k,s,v}=setup();
  g.day=91; // eve of summer
  g.weatherAt=()=>g.day===93?'rain':'clear';
  through(g,102);
  assert.ok(!k.crisis);
  through(g,103);
  assert.equal(k.crisis.kind,'drought');
  s.foodStock=12;
  through(g,106);
  assert.equal(v.hearth,258);
  assert.equal(s.foodStock,8);
  g.weatherAt=()=>'rain';
  through(g,109);
  assert.ok(!k.crisis);
});
test('raids drive migration, moving families to town, without double charging or granting free supplies',()=>{
  const {g,s,k,v}=setup();
  v.raidedUntil=12;
  through(g,1);
  assert.ok(!k.crisis);
  g.settlements.w.raidedUntil=12;
  through(g,5);
  assert.equal(k.crisis.kind,'migration');
  assert.equal(v.hearth,256);
  assert.equal(s.prosperity,4002);
  g.player.gold=0;
  assert.equal(reliefTerms(g,k.crisis).canFund,false);
  assert.equal(intervene(g,k.crisis,'fund'),false);
  assert.equal(intervene(g,k.crisis,'unknown'),false);
  g.player.gold=CRISES.migration.cost;
  assert.ok(intervene(g,k.crisis,'fund'));
  assert.equal(g.player.gold,0);
});
test('regional warnings and a current appeal render in both languages',()=>{
  const {g,s}=setup();
  s.foodShortFrac=.9;
  const root=document.createElement('div');
  try {
    for (const d of [2,5]) {
      through(g,d);
      for(const lang of ['tr','en']) {
        setLang(lang);
        root.textContent='';
        crisesPage({g},root,()=>{});
        assert.match(root.textContent,/Yurt/);
        if(d===5) assert.match(root.textContent,lang==='tr'?/Kıtlık/:/Famine/);
      }
    }
  } finally {setLang('tr');}
});
