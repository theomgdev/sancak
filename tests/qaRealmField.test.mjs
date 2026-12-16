import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, DAYS_PER_YEAR, addTroops } from '../src/sim/game.js';
import { createPlayer, playerParty, playerClan } from '../src/sim/player.js';
import { elevateVeteran, giveCommand, grantInfo, riseDaily } from '../src/sim/rise.js';
import { foundCorps, canCommand } from '../src/sim/corps.js';
import { foundYurt, manageYurt, yurtDay } from '../src/sim/yurt.js';
import { shadowAct, shadowInfo, shadowTown, shadowsDay } from '../src/sim/shadows.js';
import { circuit, circuitTourney, circuitBout, qualified, register, standings } from '../src/sim/circuit.js';
import { createTourney, playerPair } from '../src/sim/tourney.js';
import { succession } from '../src/sim/annals.js';

function game(){
  const g=new Game(155);
  createPlayer(g,{name:'Ay',culture:'steppe',gold:15000,startTroops:0,x:0,y:0});
  const p=playerParty(g),c=playerClan(g);
  c.tier=3;
  g.kingdoms.k={id:'k',alive:true,clans:[c.id],wars:[],ruler:c.id};
  const town=g.settlements.t={id:'t',name:'Ova',kind:'town',culture:'steppe',x:0,y:0,owner:'c',security:50,
    notables:['artisan','gang','merchant'].map(type=>({id:type,type,name:type,relation:0}))};
  g.clans.c={id:'c',leader:'lord',kingdom:'k'};
  g.heroes.lord={id:'lord',name:'Ala',clan:'c',birthDay:-30*DAYS_PER_YEAR,alive:true};
  const v=g.settlements.v={id:'v',name:'Yurt',kind:'village',culture:'steppe',owner:'c',x:0,y:0};
  function command(){
    addTroops(p,'steppe_archer2',24);
    g.player.veterans=[{id:'v1',name:'Bora',nick:'Al',battles:8,troop:'steppe_archer2'}];
    Object.assign(c,{kingdom:'k',influence:100,fiefs:['keep','home']});
    for(const id of c.fiefs)g.settlements[id]={id,kind:'castle',owner:c.id};
    const {h}=elevateVeteran(g,'v1');g.day+=7;
    const {party:q}=giveCommand(g,h.id);h.rise.service=14;
    assert.ok(grantInfo(g,h.id,'keep').ok);
    return {h,q};
  }
  function council(){
    g.player.shadows={named:{},towns:{t:{sway:32,chest:250,day:0,next:0,lastVisit:0,seated:true}}};
    return g.player.shadows.towns.t;
  }
  return {g,p,c,town,v,command,council};
}
test('R28 a permanent corps charter requires two genuine name characters',()=>{
  const {g}=game();
  assert.equal(foundCorps(g,{name:'A---'}),false);assert.equal(g.player.gold,15000);
  assert.ok(foundCorps(g,{name:'Go\u0308k Alp'}));assert.equal(g.player.corps.name,'Gök Alp');
});
test('R29 party custody cannot be bypassed from roster or circle pages',()=>{
  const {g,p,town,v}=game();p.prisonerHold=10;
  assert.equal(canCommand(g),false);assert.equal(shadowAct(g,town,'bread'),false);
  assert.equal(foundYurt(g,v),false);assert.equal(g.player.gold,15000);
  p.prisonerHold=0;g.player.fleet={island:'i'};
  assert.equal(canCommand(g),false);assert.equal(shadowTown(g),null);
});
test('R30 switching allegiance releases old followers and their siege orders',()=>{
  const {g,c,command}=game(),{q}=command();
  const other=g.parties.follower={army:q.id,follow:q.id,mode:'army',besieging:'keep',kingdom:'k'};
  q.besieging='keep';g.settlements.keep.siege={by:q.id};
  c.kingdom=null;g.day++;riseDaily(g);
  assert.equal(other.army,null);assert.equal(other.follow,null);assert.equal(other.besieging,null);
  assert.equal(g.settlements.keep.siege,null);assert.equal(other.kingdom,'k');
});
test('R31 only service under an active oath counts toward a grant',()=>{
  const {g,c,command}=game(),{h}=command();h.rise.service=0;
  c.kingdom=null;g.day++;riseDaily(g);
  c.kingdom='k';c.mercenary=true;g.day++;riseDaily(g);
  assert.equal(h.rise.service,0);
  c.mercenary=false;g.day++;riseDaily(g);assert.equal(h.rise.service,1);
});
test('R32 a commander still leading a host or lacking a paid fit company cannot leave with a fief',()=>{
  const {g,command}=game(),{h,q}=command();
  const can=()=>grantInfo(g,h.id,'keep').ok;
  g.parties.follower={army:q.id};assert.equal(can(),false);
  delete g.parties.follower;q.unpaid=1;assert.equal(can(),false);
  q.unpaid=0;q.troops[0].wounded=q.troops[0].count;assert.equal(can(),false);
  q.troops[0].wounded=0;assert.ok(can());
});
test('R33 expulsion from a village blocks local collection without halting family production',()=>{
  const {g,v}=game();assert.ok(foundYurt(g,v));
  g.player.crimes={k:51};
  for(g.day=1;g.day<=12;g.day++)yurtDay(g);
  assert.ok(g.player.yurt.stock.grain>0);
  assert.equal(manageYurt(g,'collect'),false);
  g.player.crimes.k=50;assert.ok(manageYurt(g,'collect'));
});
test('R34 personal hostility closes the circle even without a formal war, until a successful entry',()=>{
  const {g,town}=game();g.player.rebelFrom='k';
  assert.equal(shadowTown(g),null);
  g.player.gateTry={t:{day:g.day,ok:true}};assert.equal(shadowTown(g),town);
  g.day++;delete g.player.rebelFrom;g.player.hostileKingdoms=['k'];assert.equal(shadowTown(g),null);
});
test('R35 a hostile source cannot sell a contract they will immediately cancel',()=>{
  const {g,town,council}=game();council();town.notables[0].relation=-25;
  assert.equal(shadowAct(g,town,'contact'),false);assert.equal(g.player.gold,15000);
  town.notables[0].relation=-20;assert.ok(shadowAct(g,town,'contact'));
});
test('R36 the council seat is lost immediately when withdrawing dues takes sway below 30',()=>{
  const {g,town,council}=game();const a=council();
  assert.ok(shadowAct(g,town,'dues'));assert.equal(a.sway,24);
  assert.equal(a.seated,false);assert.equal(shadowInfo(g,town).rank,1);
});
test('R37 court gossip excludes children and affairs with a nonexistent spouse',()=>{
  const {g,town,council}=game();const a=council();
  g.heroes.lord.birthDay=-7*DAYS_PER_YEAR;
  shadowAct(g,town,'contact');g.day+=2;shadowsDay(g,{});
  assert.ok(a.report);assert.ok(!a.letter);
  g.heroes.lord.birthDay=-25*DAYS_PER_YEAR;
  for(let seed=0;seed<20;seed++){
    g.seed=seed;a.reportAt=g.day+1;a.until=g.day+3;g.player.shadows.named={};g.player.secrets=[];
    g.day++;shadowsDay(g,{});assert.notEqual(a.letter.kind,'affair');
  }
});
test('R38 autumn qualifiers never overlap the winter final, including saved old dates',()=>{
  const {g,town}=game();
  for(const n of [1,2,20])g.settlements['t'+n]={...town,id:'t'+n,tournamentDay:21-n};
  const c=circuit(g);
  assert.ok(c.stops[2].end<c.stops[3].start);
  Object.assign(c.stops[2],{start:62,end:66,town:'t20'});
  Object.assign(c.stops[3],{start:65,end:69,town:'t2'});
  g.day=65;circuit(g);assert.ok(c.stops[2].champ);

  // Enumerate all 10,626 multisets of four opening offsets (the route sorts them).
  g.day=0;
  const hosts=Object.values(g.settlements).filter(s=>s.kind==='town');
  const blank={...c,stops:[]};
  for(let a=0;a<21;a++)for(let b=a;b<21;b++)for(let x=b;x<21;x++)for(let y=x;y<21;y++){
    g.player.circuit=blank;
    [a,b,x,y].forEach((v,i)=>{hosts[i].tournamentDay=v;});
    const route=circuit(g).stops;
    for(const [i,leg] of route.entries()){
      assert.ok(leg.start<leg.end && leg.end<=DAYS_PER_YEAR);
      if(i)assert.ok(route[i-1].end<leg.start);
      assert.equal((leg.start+g.settlements[leg.town].tournamentDay)%21,0);
    }
  }
});
test('R39 a stale arena scene cannot register an old prize or alter a different bracket',()=>{
  const {g,town}=game();
  const T=circuitTourney(g,town,createTourney(g,town,{luck:1}));
  const opp=playerPair(T).find(o=>o.rival);
  const old=g.player.circuit;delete g.player.circuit;
  const current=circuit(g);circuitBout(g,T,opp,true);
  assert.equal(current.rivals.find(r=>r.id===opp.id).won,0);
  g.player.circuit=old;g.day=21;
  assert.equal(register(g,T),false);assert.ok(!g.player.lastTournament);
});
test('R40 an heir cannot enter a championship on a dead champion’s personal points',()=>{
  const {g}=game(),c=circuit(g);c.stops[0].points={me:15};
  assert.ok(qualified(g));
  const dead=g.heroes[g.player.heroId],heir=g.heroes.lord;
  g.player.heroId=heir.id;succession(g,dead,heir);
  assert.equal(qualified(g),false);assert.equal(standings(g).find(r=>r.id==='me').starts,0);
  assert.equal(c.stops[0].hero,dead.id);
});
test('R41 visiting a schedule before towns are loaded cannot drain the fan base repeatedly',()=>{
  const {g,town}=game();delete g.settlements.t;
  const c=circuit(g);c.fans=50;c.last='Alp';
  for(let i=0;i<3;i++)circuit(g);
  g.settlements.t=town;const now=circuit(g);assert.equal(now.fans,50);assert.equal(now.last,'Alp');
});
