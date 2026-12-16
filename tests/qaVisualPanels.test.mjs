import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeEvent } from './helpers/fake-dom.mjs';

// Exercise the real key listeners with the same lightweight DOM used by panels.
const keys = new Set();
const add = globalThis.addEventListener, remove = globalThis.removeEventListener;
globalThis.addEventListener = (type, fn, ...opts) => type==='keydown' ? keys.add(fn) : add(type,fn,...opts);
globalThis.removeEventListener = (type, fn, ...opts) => type==='keydown' ? keys.delete(fn) : remove(type,fn,...opts);
const ui = await import('../src/ui/ui.js');
const { openDefter } = await import('../src/ui/defter.js');
const { guildPage } = await import('../src/ui/guild.js');
const { writsPage, expeditionPage } = await import('../src/ui/expedition.js');
const { ambitionsPage } = await import('../src/ui/ambitions.js');
const { sarayPage } = await import('../src/ui/saray.js');
const { yurtPage } = await import('../src/ui/yurt.js');
const { endowmentPage } = await import('../src/ui/endowment.js');
const { setLang } = await import('../src/i18n/index.js');
const { Game } = await import('../src/sim/game.js');
const { createPlayer } = await import('../src/sim/player.js');
const { buildSaray } = await import('../src/sim/saray.js');
const { foundYurt, manageYurt } = await import('../src/sim/yurt.js');
const fire = (key,props={}) => {
  const e=fakeEvent('keydown',{key,target:ui.topPanel()?.root,...props});
  for (const fn of [...keys]) fn(e);
};
const button=(root,s)=>root.querySelectorAll('button').find(b=>b.textContent.includes(s));
function fixture() {
  setLang('en');
  const g=new Game(4242);
  g.ensureRealmsAround(0,0);
  const site=kind=>Object.values(g.settlements).find(s=>s.kind===kind);
  const t=site('town'), v=site('village');
  createPlayer(g,{name:'Alp',culture:t.culture,x:t.x,y:t.y,gold:50000});
  const pl=g.player, p=g.parties[pl.partyId];
  return {g,t,v,pl,p,ctx:{g,heroPortrait:()=>ui.el('canvas')},root:ui.el('div')};
}

test('dialogs isolate their parent, ignore held and modified shortcuts, and explain locked options',async()=>{
  const first=ui.panel('Ledger');
  const reason='The palace has closed its doors. '.repeat(6);
  const answer=ui.choice('Council','',Array.from({length:12},(_,i)=>({label:'Choice '+i,disabled:i===2,tip:i===2?reason:null})));
  const modal=ui.topPanel();
  assert.equal(first.root.inert,true);
  assert.equal(modal.root.getAttribute('aria-labelledby'),modal.root.querySelector('h2').id);
  assert.equal(modal.root.querySelector('.sk-choice__why').textContent,reason);
  assert.deepEqual(modal.root.querySelectorAll('.sk-key').map(k=>k.textContent),[...'1234567890']);
  for(const mods of [{ctrlKey:true},{altKey:true},{metaKey:true},{repeat:true},{isComposing:true}]) fire('1',mods);
  fire('3');
  fire('1',{target:ui.el('input')});
  assert.equal(ui.topPanel(),modal);
  fire('0');
  assert.equal(await answer,9);
  assert.equal(modal.root.inert,true);
  assert.equal(first.root.inert,false);
  fire('Escape',{repeat:true});
  assert.equal(ui.topPanel(),first);
  first.close();
});

test('ledger keyboard navigation respects active edits and the permanent heirloom can be cancelled',async()=>{
  const {ctx,pl}=fixture();
  let opened=0;
  ctx.openChronicle=()=>opened++;
  const p=openDefter(ctx,'relic');
  const menu=p.root.querySelector('[data-key="relic"]');
  p.root.dispatchEvent(fakeEvent('keydown',{key:'j',target:ui.el('input')}));
  assert.equal(opened,0);
  p.root.dispatchEvent(fakeEvent('keydown',{key:'j',target:menu}));
  assert.equal(opened,1);
  button(p.root,'Commission').click();
  assert.notEqual(ui.topPanel(),p);
  fire('Escape');
  await Promise.resolve();
  assert.ok(!pl.relic);
  p.root.dispatchEvent(fakeEvent('keydown',{key:'End',target:menu}));
  assert.equal(p.root.querySelector('[data-key="civilians"]').getAttribute('aria-pressed'),'true');
  p.close();
});

test('guild quotes actual remaining support, materials and the current term instead of past election status',()=>{
  const {root,pl,ctx,t,g}=fixture();
  const a=pl.guild={site:t.id,craft:'wool_weaver',grade:2,pieces:7,favours:11,next:g.day,ballot:g.day+2,chairUntil:g.day+2};
  pl.inventory.goods.wool=0;
  guildPage(ctx,root,()=>{});
  assert.match(root.textContent,/Missing materials/);
  assert.match(root.textContent,/Donate · \+1 support/);
  assert.match(root.textContent,/Days left as chair 2/);
  a.favours=12; g.day+=2;
  guildPage(ctx,ui.clear(root),()=>{});
  assert.match(root.textContent,/Deliver · \+0 support/);
  assert.match(root.textContent,/reduced by 14%/);
});

test('a stale deputy or a front that changed hands cannot crash the ledger',()=>{
  const {root,g,pl,t,ctx}=fixture();
  t.owner=pl.clan;
  g.clans[pl.clan].fiefs.push(t.id);
  t.writ={owner:pl.clan,who:'vanished',post:'vizier',limit:150,log:[]};
  writsPage(ctx,root,()=>{});
  assert.match(root.textContent,/Deputy unavailable/);
  pl.expedition={base:t.id,target:'gone',realm:'k'};
  expeditionPage(ctx,ui.clear(root),()=>{});
  assert.match(root.textContent,/conditions changed/);
});

test('a wish settled on day zero stays complete and the support radius is not rounded down',()=>{
  const {root,g,pl,t,p,ctx}=fixture();
  const h=t.notables[0];
  h.wish={site:t.id,kind:'bread',progress:2,start:0,done:0,success:true};
  pl.motives=[{id:h.id,site:t.id}];
  ambitionsPage(ctx,root,()=>{});
  assert.match(root.textContent,/Fulfilled/);
  delete h.wish.done;
  p.x=t.x+50.2;
  ambitionsPage(ctx,ui.clear(root),()=>{});
  assert.match(root.textContent,/51 leagues/);
  assert.ok(button(root,'Support').disabled);
});

test('caravanserai cannot offer remote purchases and reuses the painting on a price change',()=>{
  const {root,g,pl,t,p,ctx}=fixture();
  assert.ok(buildSaray(g,t));
  const h=pl.inns[0];
  h.guest={name:'Mira',tale:0,until:g.day};
  pl.inventory.goods.grain=12;
  p.x+=100;
  sarayPage(ctx,root,()=>{});
  const art=root.querySelector('canvas');
  assert.ok(button(root,'Buy ·').disabled);
  assert.ok(button(root,'Deliver 5').disabled);
  assert.match(root.textContent,/Last day/);
  h.rate='premium';
  sarayPage(ctx,ui.clear(root),()=>{});
  assert.equal(root.querySelector('canvas'),art);
  h.rate='shut';
  sarayPage(ctx,ui.clear(root),()=>{});
  assert.notEqual(root.querySelector('canvas'),art);
});

test('full stores and missing materials show different work stoppages at the homestead',()=>{
  const {root,g,v,p,pl,ctx}=fixture();
  p.x=v.x; p.y=v.y;
  assert.ok(foundYurt(g,v));
  assert.ok(manageYurt(g,'hire','potter'));
  pl.yurt.artisans[0].material=0;
  yurtPage(ctx,root,()=>{});
  assert.match(root.textContent,/Waiting for materials/);
  pl.yurt.stock.pottery=6;
  yurtPage(ctx,ui.clear(root),()=>{});
  assert.match(root.textContent,/Store full/);
});

test('V30–31 cancelling a permanent monument is free and a suspended service reports its shortfall', async()=>{
  const {ctx,root,g,pl,t}=fixture();
  const gold=pl.gold;
  endowmentPage(ctx,root,()=>{});
  button(root,'Endow ·').click();
  assert.match(ui.topPanel().root.textContent,/30 gold per week/);
  fire('Escape');
  await Promise.resolve();
  assert.equal(pl.gold,gold);
  assert.ok(!t.waqf);
  pl.foundations=['missing',t.id];
  t.waqf={kind:'water',founder:pl.heroId,open:false,next:g.day+4,reserve:15,services:1};
  endowmentPage(ctx,ui.clear(root),()=>{});
  assert.match(root.textContent,/Service paused/);
  assert.match(root.textContent,/Days to next service 4/);
  assert.match(root.textContent,/Insufficient funds/);
});

test('V12 the courier wait counts down and then shows the actual gold shortfall', async()=>{
  const {ctx,g,t,p,pl}=fixture();
  const {commission,recovery}=await import('../src/sim/annals.js');
  assert.ok(commission(g,'seal'));
  pl.relic.lost=t.id;
  p.x+=100;
  g.day+=11;
  let panel=openDefter(ctx,'relic');
  assert.match(panel.root.textContent,/Days before a courier can be sent 3/);
  panel.close();
  g.day+=3;
  pl.gold=recovery(g).cost-19;
  panel=openDefter(ctx,'relic');
  assert.match(panel.root.textContent,/Gold shortfall 19/);
  assert.ok(button(panel.root,'Send courier').disabled);
  panel.close();
});

test('V36 a previous bearer retains credit for their own circuit score',async()=>{
  const {g,root,ctx,pl}=fixture();
  const {circuit}=await import('../src/sim/circuit.js');
  const {circuitPage}=await import('../src/ui/circuit.js');
  const h=Object.values(g.heroes).find(h=>h.id!==pl.heroId);
  const stop=circuit(g).stops[0];
  Object.assign(stop,{champ:'Winner',hero:h.id,points:{me:3}});
  circuitPage(ctx,root,()=>{});
  assert.ok(root.textContent.includes(h.name+' · 3 pts'));
});
