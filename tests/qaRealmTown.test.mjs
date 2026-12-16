import test from 'node:test';
import assert from 'node:assert/strict';
import { commission, workshop, loseRelic, reclaim, succession, relicMorale } from '../src/sim/annals.js';
import { ambitionsDay, backWish, claimLost, ambitions } from '../src/sim/ambitions.js';
import { crisesDay, intervene } from '../src/sim/crises.js';

function realm(){
  const p={id:'p',x:0,y:0};
  const h={id:'h',alive:true,name:'Alp',clan:'a'};
  const m={id:'m',type:'merchant',name:'Gül',power:90};
  const s={id:'s',kind:'town',name:'Yurt',x:0,y:0,owner:'a',villages:['v'],notables:[m],market:{},loyalty:55,prosperity:2000};
  const v={id:'v',kind:'village',owner:'a',store:{grain:4},hearth:330};
  const k={id:'k',alive:true,ruler:'a'};
  const c={id:'a',leader:'h',kingdom:'k',fiefs:['s'],gold:800};
  const g={day:1,seed:10,season:'summer',heroes:{h,me:{id:'me',alive:true,name:'Me'}},parties:{p},clans:{a:c},kingdoms:{k},
    player:{partyId:'p',heroId:'me',clan:'b',gold:800,inventory:{goods:{grain:24}}},
    settlements:{s,v},settlementsNear:()=>[s],kingdomOfSettlement:s=>s.owner==='a'?k:null,
    weatherAt:()=>'clear',notify(){},chronicle(){},notifyFrom(){}};
  const wish=(kind,actor=m,progress=0)=>{
    g.player.motives=[{id:actor.id,site:'s'}];
    return actor.wish={site:'s',kind,start:1,last:1,progress};
  };
  const crisis=kind=>k.crisis={kind,realm:'k',start:1,end:16,next:4,towns:['s'],pulses:0};
  return {g,p,s,v,m,h,c,k,wish,crisis};
}

test('R01 town services require a free party and an open gate, including the dated disguise',()=>{
  const {g,p,s}=realm();
  p.prisonerHold=true;
  assert.equal(commission(g,'seal'),false);
  p.prisonerHold=false;
  g.player.enlisted='a';
  assert.ok(!workshop(g));
  delete g.player.enlisted;
  g.playerKingdomId=()=>'enemy';g.atWar=()=>true;
  assert.ok(!workshop(g));
  g.player.gateTry={s:{day:g.day,ok:true}};
  assert.equal(workshop(g),s);
  s.plague={quarantine:true};assert.ok(!workshop(g));
  delete s.plague;g.day++;assert.ok(!workshop(g));
  g.atWar=()=>false;s.siege={};assert.ok(!workshop(g));
  delete s.siege;assert.ok(commission(g,'seal'));
  assert.equal(g.player.gold,620);
});
test('R02 closed treasury does not waive courier time or price',()=>{
  const {g}=realm();
  commission(g,'seal');loseRelic(g,{clan:'a'});
  g.player.crimes={k:41};
  assert.equal(reclaim(g),false);
  g.day+=14;assert.ok(reclaim(g));
  assert.equal(g.player.gold,240);
});
test('R03 the successor who recovers a lost heirloom becomes a bearer exactly once',()=>{
  const {g,h}=realm();
  commission(g,'seal');loseRelic(g,{clan:'a'});
  g.player.heroId=h.id;succession(g,g.heroes.me,h);
  assert.ok(reclaim(g));assert.equal(relicMorale(g),2);
  loseRelic(g,{clan:'a'});reclaim(g);assert.equal(g.player.relic.bearers,2);
});
test('R04 funded wishes remain active when new people fill the tracker',()=>{
  const {g,m,wish}=realm();
  wish('bread');assert.ok(backWish(g,m.id));
  for(let i=0;i<36;i++){
    const id='b'+i;
    g.heroes[id]={id,alive:true,clan:id};
    const c=g.clans[id]={id,kingdom:id,leader:id};
    claimLost(g,g.settlements.s,c,g.clans.a);
  }
  assert.equal(g.player.motives.length,32);
  assert.ok(ambitions(g).some(r=>r.h===m));
});
test('R05 reconnect a still active local wish after its person returns to view',()=>{
  const {g,h,wish}=realm();
  const a=wish('mend',h,2);g.player.motives=[];
  g.day=4;ambitionsDay(g);
  assert.ok(ambitions(g).some(r=>r.a===a));
  g.day=7;ambitionsDay(g);assert.equal(a.progress,3);
});
test('R06 support that completes a wish takes effect without another automatic payment',()=>{
  const {g,h,s,c,wish}=realm();
  const a=wish('mend',h,3);s.security=50;
  assert.ok(backWish(g,h.id));assert.equal(a.success,true);
  g.day=4;ambitionsDay(g);
  assert.equal(c.gold,800);assert.equal(s.security,54);assert.equal(h.relation,5);
  const legacy=wish('mend',h,5);legacy.backed=true;g.day=7;ambitionsDay(g);
  assert.equal(c.gold,800);assert.equal(legacy.success,true);
});
test('R07 expired wishes cannot take money or score late reconquests',()=>{
  const {g,h,m,wish}=realm();
  wish('bread');g.day=42;
  assert.equal(backWish(g,m.id),false);
  g.day=43;
  assert.equal(backWish(g,m.id),false);
  const a=wish('return',h);ambitionsDay(g);
  assert.equal(a.success,false);assert.equal(g.player.gold,800);
});
test('R08 a guild chair holder cannot solicit support for the occupied chair',()=>{
  const {g,s,m,wish}=realm();s.guildHead=m.id;wish('hall');
  assert.equal(backWish(g,m.id),false);
  delete m.wish;g.day=4;ambitionsDay(g);assert.equal(m.wish.kind,'bread');
});
test('R09 merchants skip raided granaries and draw from the first intact one',()=>{
  const {g,s,v,wish}=realm();wish('bread');
  v.raidedUntil=10;s.villages.push('w');
  g.settlements.w={...v,id:'w',raidedUntil:0,store:{grain:2}};
  g.day=4;ambitionsDay(g);
  assert.equal(v.store.grain,4);assert.equal(g.settlements.w.store.grain,0);
});
test('R10 a departed tavern guest no longer accepts backing from the old roster',()=>{
  const {g,h,wish}=realm();h.location='s';h.clan=null;h.hireCost=600;
  g.player.wanderers={'s:0':['h']};wish('kin',h);
  g.day=21;assert.equal(backWish(g,h.id),false);
});
test('R11 a displaced lord closes the sponsored wish before claiming the town',()=>{
  const {g,s,h,c,wish}=realm();
  const old=wish('mend',h);backWish(g,h.id);
  claimLost(g,s,c,{kingdom:'other'});
  assert.equal(old.success,false);assert.equal(h.wish.kind,'return');
  assert.match(g.player.annals[0].en,/Unfinished/);
});
test('R12 rain between drought pulses ends the drought without later damage',()=>{
  const {g,k,v,crisis}=realm();crisis('drought');g.weatherAt=()=>g.day===2?'rain':'clear';
  for(g.day=2;g.day<=4;g.day++)crisesDay(g);
  assert.equal(v.hearth,330);assert.ok(!k.crisis);
});
test('R13 a transferred crisis centre no longer determines harm or the relief announcement',()=>{
  const {g,s,crisis}=realm();const e=crisis('succession');
  const t=g.settlements.t={...s,id:'t',name:'Kaya',security:50};
  s.owner='b';e.towns.push('t');g.day=4;crisesDay(g);
  assert.equal(t.security,48);
  let msg;g.chronicle=x=>{msg=x;};assert.ok(intervene(g,e,'fund'));assert.match(msg,/Kaya/);
});
test('R14 resuming after expiry cannot apply an extra crisis pulse',()=>{
  const {g,s,crisis,k}=realm();crisis('succession');
  g.day=17;crisesDay(g);assert.equal(s.loyalty,55);assert.ok(!k.crisis);
});
test('R15 relief respects captivity and closed gates while remote funding remains possible',()=>{
  const {g,p,s,crisis}=realm();const e=crisis('famine');
  p.prisonerHold=true;assert.equal(intervene(g,e,'fund'),false);
  p.prisonerHold=false;s.plague={quarantine:true};assert.equal(intervene(g,e,'deliver'),false);
  assert.equal(g.player.inventory.goods.grain,24);assert.ok(intervene(g,e,'fund'));
});
test('R16 relief cannot destroy refugee households or gains above the usual caps',()=>{
  const {g,s,v,crisis}=realm();
  v.hearth=930;assert.ok(intervene(g,crisis('drought'),'fund'));assert.equal(v.hearth,930);
  s.prosperity=14010;assert.ok(intervene(g,crisis('crash'),'fund'));assert.equal(s.prosperity,14010);
});
test('R17 a crisis never raises prosperity already below the nominal floor',()=>{
  const {g,s,crisis}=realm();s.prosperity=460;
  crisis('famine');g.day=4;crisesDay(g);assert.equal(s.prosperity,460);
});
