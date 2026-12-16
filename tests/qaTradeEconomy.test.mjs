import './helpers/fake-dom.mjs';
import { setLang } from '../src/i18n/index.js';
import { openWorkshops, openCaravanserai } from '../src/ui/commerce.js';
import * as E from '../src/sim/economy.js';
import { exam, commissionInfo } from '../src/sim/guild.js';
import { GOODS, WORKSHOPS } from '../src/data/goods.js';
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

function kiln(a) {
  const w={type:'charcoal_kiln',level:1,owner:'player'};
  a.workshops.push(w);
  return w;
}

// Include both sides of the lower and upper appraisal caps.
function* scenarios() {
  for (const prosperity of [500,2400,2800,3500,4700,6399,6400,8400,14000])
    for (const def of WORKSHOPS) for (const level of [1,2,3]) yield {prosperity,def,level};
}

test('T01 immediate conversion and resale cannot generate cash',()=>{
  const {g,a}=world(), w=kiln(a), before=g.player.gold;
  w.owner=null;
  assert.ok(E.buyWorkshop(g,a,w).ok);
  assert.ok(E.convertWorkshop(g,a,w,'silversmith').ok);
  assert.ok(E.sellWorkshop(g,a,w).ok);
  assert.ok(g.player.gold<=before);
  for (const {prosperity,def,level} of scenarios()) for (const to of WORKSHOPS) {
    if (to===def) continue;
    const row={owner:null,type:def.id,level};
    a.prosperity=prosperity; a.workshops=[row]; g.player.gold=1e6;
    assert.ok(E.buyWorkshop(g,a,row).ok);
    assert.ok(E.convertWorkshop(g,a,row,to.id).ok);
    assert.ok(E.sellWorkshop(g,a,row).ok);
    assert.ok(g.player.gold<=1e6,def.id+' → '+to.id+' at level '+level+', prosperity '+prosperity);
  }
});
test('T02 quoting a missing legacy input is a read and predicts actual production',()=>{
  const {g,a}=world(), w=kiln(a), sim=new Sim(g);
  const quote=E.workshopEstimate(sim,a,w);
  assert.deepEqual(a.market,{grain:50});
  assert.deepEqual(E.workshopDay(sim,a,w,true),quote);
  for (const {prosperity,def,level} of scenarios()) for (const stock of [null,0,.7,1,2,5,20,130]) {
    const row={owner:'player',type:def.id,level};
    a.market={}; a.prosperity=prosperity;
    if (stock!==null) for (const i of [...def.inputs,...def.outputs]) a.market[i.good]=stock;
    const old={...a.market}, expected=E.workshopEstimate(sim,a,row);
    assert.deepEqual(a.market,old);
    assert.deepEqual(E.workshopDay(sim,a,row,true),expected);
    assert.ok(Object.values(a.market).every(n=>Number.isFinite(n)&&n>=0));
  }
});
test('T03 a full output batch cannot command the price of the first unit',()=>{
  const {g,a}=world(), w=kiln(a);
  a.market={hardwood:2,charcoal:0};
  const sim={g,price:(s,id)=>id==='charcoal'?100-10*s.market.charcoal:10};
  const quote=E.workshopEstimate(sim,a,w);
  assert.equal(quote.profit,Math.round((90+80+70+60-20)*E.WORKSHOP_MARGIN));
  assert.deepEqual(E.workshopDay(sim,a,w,true),quote);
  assert.deepEqual(a.market,{hardwood:0,charcoal:4});
});
test('T04 a profit perk never deepens workshop losses',()=>{
  const {g,a}=world(), w=kiln(a), sim={g,price:(_,id)=>id==='hardwood'?150:1};
  const baseline=E.workshopEstimate(sim,a,w).profit;
  assert.ok(baseline<0);
  g.heroes[g.player.heroId].perks=['trade_250_a'];
  assert.equal(E.workshopEstimate(sim,a,w).profit,baseline);
});
test('T05 workshop sales require the matching town register',()=>{
  const {g,a,b}=world(), w=kiln(a), before=g.player.gold;
  assert.equal(E.sellWorkshop(g,b,w).ok,false);
  assert.equal(w.owner,'player');
  assert.equal(g.player.gold,before);
});
test('T06 retooling clears the former workshop’s losses and idle flag',()=>{
  const {g,a}=world(), w=kiln(a);
  Object.assign(w,{idle:true,lastProfit:-70,history:[-70]});
  assert.ok(E.convertWorkshop(g,a,w,'silversmith').ok);
  assert.equal(w.lastProfit,0);
  assert.ok(!w.idle);
});
test('T07 decommissioning cannot be paid twice for a stale party',()=>{
  const {g}=world(), p=g.makeParty('caravan',0,0);
  p.owner='player';
  assert.ok(E.disbandCaravan(g,p)>0);
  const after=g.player.gold;
  assert.equal(E.disbandCaravan(g,p),0);
  assert.equal(g.player.gold,after);
});
test('T08 paid consignment must be unloaded before disbanding',()=>{
  const {g}=world(), p=g.makeParty('caravan',0,0);
  Object.assign(p,{owner:'player',route:{loaded:true},cargo:{grain:12}});
  assert.equal(E.disbandCaravan(g,p),0);
  assert.equal(g.parties[p.id].cargo.grain,12);
});
test('T09 captive companions cannot take a captaincy or incur fees',()=>{
  const {g,a}=world(), before=g.player.gold;
  g.heroes.c={id:'c',name:'Cem',alive:true,prisonerOf:'foe'};
  g.player.companions.push('c');
  assert.equal(E.launchCaravan(g,{price:()=>9,thinkCaravan(){}},a,'small','c').ok,false);
  assert.equal(g.player.gold,before);
});
test('T10 a deceased captain grants no trade bonus',()=>{
  const {g}=world(), p=g.makeParty('caravan',0,0);
  p.owner='player'; p.captain='c';
  g.heroes.c={id:'c',alive:false,caravan:p.id,skills:{trade:200}};
  assert.equal(E.caravanProfitMul(g,p),1);
});
test('T11 initial caravan stock stays within the cargo endowment',()=>{
  const {g,a}=world();
  a.market={jewelry:100};
  assert.ok(E.launchCaravan(g,{price:(_,id)=>id==='jewelry'?1200:100000,thinkCaravan(){}},a,'small').ok);
  assert.equal(a.market.jewelry,100);
});
test('T12 shared hides never produce duplicate or missing exam answers',()=>{
  const {g}=world();
  const guild=g.player.guild={site:'a',craft:'tannery',grade:1,pieces:6};
  for(guild.attempt=0;guild.attempt<100;guild.attempt++) {
    const {choices,answer}=exam(g);
    assert.ok(choices.every(id=>GOODS[id]));
    assert.equal(new Set(choices).size,3);
    assert.ok(choices.includes(answer));
  }
});
test('T13 zero and absent output stock earn the same scarcity premium',()=>{
  const {g,a}=world();
  g.player.guild={site:'a',craft:'silversmith',grade:0};
  const missing=commissionInfo(g).pay;
  a.market.jewelry=0;
  assert.equal(commissionInfo(g).pay,missing);
});
test('T38 lazy workshop initialization respects existing slots and ownership',()=>{
  const {g,a}=world(), original=kiln(a);
  a.workshops.push({type:'silversmith',level:2,owner:null});
  const shops=E.ensureWorkshops(g,a);
  assert.ok(shops.length<=E.workshopSlots(a));
  assert.equal(shops[0],original);
  assert.equal(new Set(shops.map(w=>w.type)).size,shops.length);
});
test('T39 the bilingual workshop ledger shows one daily batch per level',()=>{
  const {g,a}=world(), w=kiln(a);
  a.wsInit=true; w.level=2;
  for (const lang of ['tr','en']) {
    setLang(lang);
    const panel=openWorkshops({g,sim:new Sim(g)},a);
    try {
      assert.ok(panel.body.textContent.includes(lang==='tr'?'(×2/gün)':'(×2/day)'));
    } finally {panel.close(); setLang('tr');}
  }
});
test('T40 caravan offers count guards separately from their captain',()=>{
  const {g,a}=world();
  for (const lang of ['tr','en']) {
    setLang(lang);
    const panel=openCaravanserai({g,sim:new Sim(g)},a);
    try {
      assert.ok(panel.body.textContent.includes(lang==='tr'?'8 muhafız ·':'8 guards ·'));
    } finally {panel.close(); setLang('tr');}
  }
});
