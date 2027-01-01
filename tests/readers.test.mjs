import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/fake-dom.mjs';
import { el, panel, tabs, topPanel, closeAllPanels } from '../src/ui/ui.js';
import { mapBlock, noticeAction, setOut, showOnMap } from '../src/ui/navigation.js';
import { searchKey, ensureUI, travelBtn, troopGraph, openEncyclopedia } from '../src/ui/encyclopedia.js';
import { chronicleKind, ledgerChart, openClan } from '../src/ui/realm.js';
import { setLang } from '../src/i18n/index.js';
import { TROOP_IDS } from '../src/data/troops.js';
import { Game } from '../src/sim/game.js';
import { createPlayer } from '../src/sim/player.js';
import { deserialize, serialize } from '../src/sim/save.js';

await ensureUI();
afterEach(() => { closeAllPanels(); setLang('tr'); });

function fixture() {
  const town = { id:'t', x:1, y:2 }, party = { id:'u', x:9, y:8 };
  const g = {
    player:{partyId:'p',clan:'a'}, parties:{ p:{id:'p'}, u:party }, settlements:{t:town},
    kingdoms:{k:{},old:{}}, playerKingdomId:()=> 'k', heroes:{h:{clan:'a'}}, clans:{a:{}}
  };
  const calls = [];
  const ctx = { g, focusMap:(x,y)=>calls.push([x,y]), goTo:t=>calls.push(t.id) };
  for (const dest of ['Army','Quests','Kingdom','Clan','Encyclopedia','Character'])
    ctx['open'+dest] = arg => calls.push([dest,arg]);
  return { ctx, town, party, calls, g };
}

test('R01–03: a route reaches the map, but never dismisses a pending choice or moves a restricted party', () => {
  const {ctx,town,party,calls,g} = fixture();
  const locked = panel('Decision',{locked:true});
  const book = panel('Book');
  assert.equal(travelBtn(ctx,town).disabled, true);
  assert.ok(mapBlock(ctx));
  assert.equal(topPanel(), book);
  book.close();
  assert.equal(topPanel(),locked);
  locked.close();
  for (const [obj,key] of [[ctx,'inTown'],[g,'_sailing'],[g.player,'enlisted'],[g.player,'prisonerOf'],
    ...['prisonerHold','inSettlement','besieging'].map(k=>[g.parties.p,k])]) {
    obj[key] = true;
    const b = travelBtn(ctx,town);
    assert.equal(b.disabled,true,key);
    assert.ok(b.textContent);
    b.click();
    delete obj[key];
  }
  assert.deepEqual(calls,[]);
  panel('Journal'); panel('Book');
  showOnMap(ctx,1,2);
  assert.equal(topPanel(),undefined);
  panel('Journal'); setOut(ctx,party);
  panel('Book'); travelBtn(ctx,town).click();
  assert.deepEqual(calls,[[1,2],'u','t']);
  assert.equal(topPanel(),undefined);
});

test('R04–07: notice dispatch distinguishes the player house, council, historic kingdom and expired leads', () => {
  const {ctx,calls,g} = fixture();
  for (const [type,id] of [['clan'],['clan','a'],['hero','h'],['army'],['quest'],['council','k'],['council','old'],['party','u']])
    noticeAction(ctx,{type,id})();
  assert.equal(ctx._councilFirst,true);
  assert.deepEqual(calls,[['Clan',undefined],['Encyclopedia',{type:'clan',id:'a'}],['Character','h'],['Army',undefined],
    ['Quests',undefined],['Kingdom',undefined],['Encyclopedia',{type:'kingdom',id:'old'}],[9,8]]);
  delete g.parties.u;
  for (const type of ['party','tale','saga','settlement','hero','unknown'])
    assert.equal(noticeAction(ctx,{type,id:'u'}),null);
});

test('R08–09: kin away on another assignment cannot be added to the party a second time, including after loading', async () => {
  const g = new Game(89);
  g.ensureRealmsAround(0,0);
  const town = Object.values(g.settlements).find(s=>s.kind==='town');
  createPlayer(g,{name:'Burak',culture:town.culture,x:town.x,y:town.y,gold:500});
  const c = g.clans[g.player.clan];
  const kin = g.heroes[c.members.find(id => id !== g.player.heroId)];
  kin.birthDay = -25 * 365;
  kin.party = null; kin.alive = true; kin.companionOf = null;
  const join = async game => {
    const p = await openClan({g:game});
    const card = p.root.querySelectorAll('.rl-mem').find(n=>n.querySelector('.rl-mem__n').textContent===kin.name);
    assert.ok(card.querySelector('button.rl-mem__n'));
    const canJoin = !!card.querySelector('.sk-btn');
    p.close(); return canJoin;
  };
  assert.equal(await join(g),true);
  kin.party = Object.keys(g.parties).find(id => id !== g.player.partyId);
  assert.equal(await join(g),false);
  kin.party=null; kin.mission='away'; g.day++;
  assert.equal(await join(deserialize(serialize(g))),false);
});

test('R13: Turkish text can be searched with either keyboard and decomposed accents', () => {
  for (const v of ['Iğdır','İĞDİR','igdir','İğdır']) assert.equal(searchKey(v),'igdir');
  assert.equal(searchKey('ÇÖL ŞÛRASI'),'col surasi');
});

test('R15, R21–22: entry, branch and currency agree with the open codex page', async () => {
  const {ctx} = fixture();
  ctx.g.log=[];
  const graph=troopGraph(TROOP_IDS.slice(0,3),null,()=>{});
  assert.ok(graph.querySelector('button.cx-tg__n'));
  const api=await openEncyclopedia(ctx,{type:'culture',id:'steppe'});
  api.root.querySelector('[data-cat="item"]').click();
  assert.match(api.root.querySelector('.cx-it__t small').textContent,/altın/);
  api.root.querySelector('.cx-it').click();
  assert.equal(api.current.type,'item');
  assert.equal(api.root.querySelector('.cx-it.on').getAttribute('aria-selected'),'true');
});

test('R25–26: tabs preserve independent scroll and the active editor', () => {
  const t=tabs(['A','B'].map(label=>({label,render:()=>el('input')})));
  const host=t.el.querySelector('.sk-tabhost');
  const [a,b]=t.el.querySelectorAll('.sk-tab');
  const input=host.firstChild;
  host.scrollTop=270; a.click();
  assert.equal(host.firstChild,input);
  b.click(); assert.equal(host.scrollTop,0);
  host.scrollTop=190; a.click(); assert.equal(host.scrollTop,270);
  b.click(); assert.equal(host.scrollTop,190);
});

test('Chronicle topics match Turkish and English campaign lines, including mixed saves', () => {
  for (const [kind,tr,en] of [
    ['realm','tarih sahnesine çıktı','stepped onto the stage of history'],
    ['war','savaş ilan etti','declared war on'],
    ['death','öldü','died of fever'], ['peace','barış yaptı','made peace'],
    ['family','evlendi','were married'], ['siege','kuşatmasına başladı','began the siege of']
  ]) for (const line of [tr,en]) assert.equal(chronicleKind('Ada '+line+'.'),kind);
});

test('Treasury day selector reports historic values without missing text', () => {
  setLang('en');
  const root=ledgerChart([{day:1,gold:32,wages:4,income:10},{day:2,gold:44,wages:8,income:20}]);
  const day=root.querySelector('input');
  assert.match(day.getAttribute('aria-valuetext'),/Treasury 44 gold/);
  day.value='0'; day.dispatchEvent({type:'input'});
  assert.match(day.getAttribute('aria-valuetext'),/Income .*Expenses .*Treasury 32 gold/);
  assert.doesNotMatch(root.textContent,/null|undefined|NaN/);
});
