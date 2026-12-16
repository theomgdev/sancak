import { support, expeditionDay, appoint, writsDay } from '../src/sim/expedition.js';
import { aidCivilians, civilianReport, civiliansDay } from '../src/sim/civilians.js';
import { ensureFief } from '../src/sim/fief.js';
import { endowmentDay } from '../src/sim/endowment.js';
import { pactsDay, sendEnvoy, hasPact, pactWar } from '../src/sim/pacts.js';
import { fishery, signOrder, deliverOrder, buySalt } from '../src/sim/fishery.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer } from '../src/sim/player.js';

function world() {
  const g = new Game(44);
  createPlayer(g, {culture:'steppe',name:'Ay',gold:80000,x:0,y:0,startGoods:{}});
  const town = (id,x) => g.settlements[id] = {id,name:id,x,y:0,kind:'town',culture:'steppe',market:{grain:50},
    workshops:[],garrison:[],prosperity:6800,loyalty:62,security:62};
  const p = g.parties[g.player.partyId];
  p.x=p.y=0;
  return { g, p, a:town('a',0), b:town('b',60) };
}

function front() {
  const w=world(), {g,a,b}=w, c=w.c=g.clans[g.player.clan];
  c.kingdom='home'; c.influence=100; c.fiefs=[a.id];
  a.owner=c.id;
  b.owner='foreign';
  g.clans.foreign={id:'foreign',kingdom:'away',leader:'b',members:['b'],fiefs:[b.id]};
  g.heroes.b={id:'b',alive:true,relation:20,name:'Beg',clan:'foreign'};
  w.home=g.kingdoms.home={id:'home',name:'Home',x:0,y:0,alive:true,clans:[c.id],wars:['away'],ruler:c.id,truces:{}};
  w.away=g.kingdoms.away={id:'away',name:'Away',x:60,y:0,alive:true,clans:['foreign'],wars:['home'],ruler:'foreign',truces:{}};
  expeditionDay(g);
  return w;
}
function deputy() {
  const w=front(), {g,c,a}=w;
  c.members.push('agent');
  g.heroes.agent={id:'agent',name:'Gül',alive:true,birthDay:-15000,clan:c.id};
  ensureFief(a);
  return w;
}
function relief() {
  const w=front(), {a,g}=w;
  a.siege={by:g.makeParty('lord',0,0).id,start:0,assaultAt:180};
  return w;
}
function negotiation() {
  const w=front(), {p,b,g}=w;
  g.day=6;
  p.besieging=b.id;
  p.troops=[{id:'t',count:30,wounded:0}];
  b.foodStock=0;
  b.siege={byPlayer:true,by:p.id,start:0,civilians:{safe:true,hunger:90}};
  return w;
}
test('T24 relief counts even when peace ends the expedition the same day',()=>{
  const {g,home,a}=front();
  assert.ok(support(g,'join'));
  a.siege={};
  assert.ok(support(g,'aid'));
  a.siege=null; home.wars=[]; g.day++;
  expeditionDay(g);
  assert.equal(g.player.lastExpedition.points,5);
});
test('T25 captivity blocks a personal supply run without losing grain',()=>{
  const {g,a,p}=front();
  assert.ok(support(g,'join'));
  g.player.inventory.goods.grain=8;
  a.foodStock=0;
  p.prisonerHold=true;
  assert.equal(support(g,'supply'),false);
  assert.equal(g.player.inventory.goods.grain,8);
});
test('T26 a captain on the road cannot simultaneously govern by writ',()=>{
  const {g,a}=deputy();
  g.heroes.agent.caravan='c';
  assert.equal(appoint(g,a.id,'vizier','agent',0),false);
});
test('T27 unrest festivals keep the free construction slot they require',()=>{
  const {g,a}=deputy();
  a.loyalty=20;
  assert.ok(appoint(g,a.id,'purse','agent',0));
  g.day++; writsDay(g);
  assert.equal(a.daily,'festival');
  assert.equal(a.build.queue.length,0);
  g.day+=7; a.loyalty=70; writsDay(g);
  assert.equal(a.build.queue.length,1);
});
test('T28 a castle treasurer chooses an effective castle routine',()=>{
  const {g,a}=deputy();
  a.kind='castle'; a.buildings.kilns=3;
  assert.ok(appoint(g,a.id,'purse','agent',0));
  g.day++; writsDay(g);
  assert.equal(a.daily,'drills');
  assert.equal(a.build.queue.length,0);
});
test('T29 opening a legacy siege council preserves founding food on first delivery',()=>{
  const {g,a}=relief(), original=ensureFief({...a}).foodStock;
  g.player.inventory.goods.grain=6;
  assert.equal(civilianReport(g,a).stock,original);
  assert.ok(!Object.hasOwn(a,'foodStock'));
  assert.ok(aidCivilians(g,null,a,'bread'));
  assert.equal(a.foodStock,original+6);
});
test('T30 famine respects the lower prosperity bound of a town',()=>{
  const {g,a}=relief();
  g.day=2; a.foodStock=0; a.prosperity=500;
  civiliansDay(g);
  assert.equal(a.prosperity,500);
  assert.equal(a.siege.civilians.hunger,30);
});
test('T31 surrender compares fit garrison and stationed defenders with fit attackers',()=>{
  const {g,b}=negotiation();
  b.garrison=[{count:50,wounded:25}];
  const blocked=()=>!!civilianReport(g,b).actions.find(x=>x.id==='terms').why;
  assert.equal(blocked(),false);
  const q=g.makeParty('lord',b.x,b.y);
  Object.assign(q,{inSettlement:b.id,kingdom:'away',troops:[{count:10,wounded:1}]});
  assert.equal(blocked(),true);
});
test('T32 changing allegiance prevents signing surrender for a friendly town',()=>{
  const {g,b,c}=negotiation();
  assert.ok(civilianReport(g,b));
  c.kingdom='away';
  assert.equal(civilianReport(g,b),null);
});
test('T33 a hospital still tends the garrison but cannot heal its besieger',()=>{
  const {g,b,p}=negotiation();
  g.player.foundations=[b.id];
  b.waqf={kind:'clinic',next:0,reserve:60,services:0};
  p.x=b.x; p.troops[0].wounded=5;
  b.garrison=[{count:10,wounded:5}];
  endowmentDay(g);
  assert.equal(b.garrison[0].wounded,2);
  assert.equal(p.troops[0].wounded,5);
});
test('T34 a fountain cannot exceed the upper town prosperity limit',()=>{
  const {g,a}=world();
  g.player.foundations=[a.id];
  a.waqf={kind:'water',next:0,reserve:60,services:0};
  a.prosperity=14000;
  endowmentDay(g);
  assert.equal(a.prosperity,14000);
});
test('T35 changing allegiance cannot turn a cheap toll waiver into wartime protection',()=>{
  const {g,c}=front(), sim=new Sim(g);
  c.kingdom=null;
  assert.ok(sendEnvoy(g,'away','passage'));
  g.day=g.player.pacts[0].due; pactsDay(g,sim);
  assert.ok(hasPact(g,'away','passage'));
  c.kingdom='home';
  assert.equal(hasPact(g,'away','passage'),false);
  pactsDay(g,sim);
  assert.equal(g.player.pacts.length,0);
});
test('T36 a liege’s independent declaration ends trade without punishing a vassal',()=>{
  const {g,c,home,away}=front(), sim=new Sim(g);
  home.wars=[]; away.wars=[]; home.ruler='liege';
  assert.ok(sendEnvoy(g,'away','trade'));
  g.day=g.player.pacts[0].due; pactsDay(g,sim);
  home.wars=['away']; away.wars=['home']; pactWar(g,sim,home,away);
  assert.equal(g.player.pacts.length,0);
  assert.equal(c.influence,100);
  assert.equal(g.heroes.b.relation,20);
});
test('T37 a mainland purchase cannot stand in for an island consignment',()=>{
  const {g,a}=world();
  a.harbour={island:{id:'i',x:40,y:0}};
  g.player.fleet={port:'a',ship:'cog',island:'i'};
  assert.ok(signOrder(g,a,1));
  g.player.fleet.island=null;
  g.player.inventory.goods.salt=3;
  assert.equal(fishery(g,a).canDeliver,false);
  assert.equal(deliverOrder(g,a),false);
  delete g.player.inventory.goods.salt;
  g.player.fleet.island='i';
  assert.ok(buySalt(g,a,3));
  g.player.fleet.island=null;
  assert.ok(deliverOrder(g,a));
});
