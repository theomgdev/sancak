import './helpers/fake-dom.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { createPlayer, sellGood } from '../src/sim/player.js';
import { serialize,deserialize } from '../src/sim/save.js';
import { fishery, dock, castNet, buySalt, signOrder, deliverOrder, RESERVE, SHOAL, REST, DEADLINE } from '../src/sim/fishery.js';
import { fisheryPanel } from '../src/ui/fishery.js';
import { setLang } from '../src/i18n/index.js';

function setup() {
  const g=new Game(427);
  createPlayer(g,{name:'Yel',culture:'steppe',x:0,y:0,gold:1000,startGoods:{}});
  const s=g.settlements.t={id:'t',kind:'town',name:'Kıyı',culture:'west',x:0,y:0,market:{fish:2},
    harbour:{island:{name:'Mercan',x:30,y:0,id:'i'}}};
  const p=g.player;
  p.fleet={ship:'cog',port:'t',island:'i'};
  g.weatherAt=()=>'clear';
  return {g,s,p,inv:p.inventory.goods};
}
test('no fleet, distant or wrong destination, overloaded or storm-bound boats cannot harvest',()=>{
  const {g,s,p,inv}=setup(), fleet=p.fleet;
  delete p.fleet;
  assert.equal(fishery(g,s).where,null);
  assert.equal(castNet(g,s,'haul'),false);
  p.fleet=fleet;
  fleet.island='z';
  assert.equal(buySalt(g,s,1),false);
  fleet.island=null;
  g.parties[p.partyId].x=8;
  assert.equal(dock(g,s),null);
  fleet.island='i';
  assert.equal(dock(g,s),null);
  g.parties[p.partyId].x=0;
  s.plague={quarantine:true};
  assert.equal(castNet(g,s,'light'),false);
  s.plague=null;
  inv.grain=30;
  assert.equal(castNet(g,s,'haul'),false);
  assert.equal(buySalt(g,s,1),false);
  inv.grain=0;
  g.weatherAt=()=>'storm';
  assert.equal(castNet(g,s,'light'),false);
  assert.equal(p.fisheries,undefined);
});
test('a daily net lands real goods, preserves breeding stock and recovers at the same rate across saves',()=>{
  const {g,s,p,inv}=setup();
  for(let i=0;i<6;i++) {
    g.day=i;
    assert.ok(castNet(g,s,'haul'));
    assert.equal(castNet(g,s,'haul'),false);
    assert.ok(fishery(g,s).stock>=RESERVE);
    sellGood(g,{price:()=>14},s,'fish',inv.fish);
  }
  assert.ok(p.gold>1000);
  assert.equal(fishery(g,s).stock,RESERVE);
  const reload=deserialize(serialize(g));
  assert.equal(castNet(reload,reload.settlements.t,'haul'),false);
  reload.day++;
  assert.equal(fishery(reload,reload.settlements.t).stock,RESERVE+1);
  reload.day+=20;
  assert.equal(fishery(reload,reload.settlements.t).stock,SHOAL);
});
test('selective fishing sustains a healthy shoal, earns trust and honours named orders once',()=>{
  const {g,s,p,inv}=setup();
  assert.equal(signOrder(g,s,2),false);
  assert.ok(signOrder(g,s,0));
  assert.equal(signOrder(g,s,1),false);
  const before=fishery(g,s);
  for(let i=0;i<3;i++) {g.day=i;assert.ok(castNet(g,s,'light'));}
  assert.equal(fishery(g,s).rep,1);
  assert.equal(fishery(g,s).stock,SHOAL-2);
  assert.equal(deliverOrder(g,s),false);
  p.fleet.island=null;
  assert.ok(deliverOrder(g,s));
  assert.equal(inv.fish,3);
  assert.equal(s.market.fish,5);
  assert.equal(p.gold,1000+before.order.payout);
  assert.equal(deliverOrder(g,s),false);
  assert.equal(signOrder(g,s,2),false);
  g.day+=REST;
  assert.ok(signOrder(g,s,2));
  g.day+=DEADLINE+1;
  p.fleet.island='i';
  assert.equal(deliverOrder(g,s),false);
  assert.equal(fishery(g,s).rep,2);
  assert.equal(fishery(g,s).families[0].contact,before.families[0].contact);
});
test('salt pans are finite and deliveries consume physical goods, not abstract purchases',()=>{
  const {g,s,p,inv}=setup();
  assert.ok(signOrder(g,s,1));
  for(const n of [-1,0,1.5,7,Infinity]) assert.equal(buySalt(g,s,n),false);
  assert.ok(buySalt(g,s,6));
  assert.equal(buySalt(g,s,1),false);
  assert.equal(inv.salt,6);
  assert.equal(p.gold,856);
  g.day+=2;
  assert.equal(fishery(g,s).salt,1);
  p.fleet.island=null;
  assert.ok(deliverOrder(g,s));
  assert.equal(inv.salt,3);
  assert.equal(s.market.salt,3);
  assert.equal(fishery(g,s).price,23);
  g.day+=REST;
  assert.ok(signOrder(g,s,2));
  p.fleet.island='i';
  assert.equal(deliverOrder(g,s),false);
  inv.hardwood=4;
  assert.ok(deliverOrder(g,s));
  assert.equal(inv.hardwood,undefined);
  assert.equal(fishery(g,s).timber,4);
  assert.ok(!s.market.hardwood);
});
test('island offers render in both languages, leave no ledger on preview and tolerate a missing boat',()=>{
  const {g,s,p}=setup();
  const root=document.createElement('div');
  try{
    for(const lang of ['tr','en']){
      setLang(lang);
      root.textContent='';
      fisheryPanel({g},root,()=>{},s);
      assert.match(root.textContent,lang==='en'?/Selective net/:/Seçici ağ/);
    }
    delete p.fleet;
    root.textContent='';
    fisheryPanel({g},root,()=>{},s);
    assert.equal(root.querySelector('button'),null);
    assert.equal(p.fisheries,undefined);
  }finally{setLang('tr');}
});
