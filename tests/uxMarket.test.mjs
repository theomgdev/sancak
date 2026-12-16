import { fakeEvent } from './helpers/fake-dom.mjs';
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { Game, troopCount } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import * as P from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { ITEMS } from '../src/data/items.js';
import { PERK_INDEX, MAX_SKILL, xpForLevel } from '../src/data/skills.js';
import { setLang } from '../src/i18n/index.js';
import { closeAllPanels, topPanel, fmt } from '../src/ui/ui.js';
import { openTrade, tradeVenue, equippedFor, slotForEquip, quoteGoods } from '../src/ui/trade.js';
import { openInventory } from '../src/ui/inventory.js';
import { openCharacter, skillView } from '../src/ui/character.js';
import { openParty, openRecruit, slotRequirement } from '../src/ui/party.js';
import { openSmithy } from '../src/ui/smithy.js';

const seed = new Game(4242);
seed.ensureRealmsAround(0, 0);
const home = Object.values(seed.settlements).find(s => s.kind === 'town');
P.createPlayer(seed, { name:'Gezgin', culture:home.culture, x:home.x, y:home.y, gold:50000 });
const saved = serialize(seed);
function world() {
  const g = deserialize(saved), sim = new Sim(g);
  const town = g.settlements[home.id], p = P.playerParty(g), h = P.playerHero(g);
  return { g, sim, town, h, p, refresh() {} };
}
function companion({g, h}, name, props = {}) {
  const id = 'comp-' + g.player.companions.length;
  g.player.companions.push(id);
  return g.heroes[id] = { ...structuredClone(h), name, id, isPlayer:false, companionOf:g.player.clan, ...props };
}
const one = sel => topPanel().root.querySelector(sel);
const all = sel => topPanel().root.querySelectorAll(sel);
const tab = i => all('.sk-tab')[i].click();
const input = (sel, text) => { const el = one(sel); el.value = text; el.dispatchEvent(fakeEvent('input')); };
const shop = (ctx, i = 0) => { openTrade(ctx, ctx.town); tab(i); if (!i) input('.tr-search', ''); };
const tick = () => new Promise(resolve => setImmediate(resolve));
const toast = () => document.querySelector('.sk-toast');
afterEach(() => { closeAllPanels(); document.querySelectorAll('.sk-panel,.sk-toast').forEach(n=>n.remove()); setLang('tr'); });

test('M01 Turkish grain search respects dotless I even on an English host', () => {
  const c = world(); shop(c);
  input('.tr-search','TAHIL');
  assert.ok(one('.mine [data-gid="grain"]'));
});
test('M02 a filter with no matches does not report empty stalls', () => {
  setLang('en'); const c = world(); shop(c);
  input('.tr-search','zzz');
  for (const e of all('.tr-list .tr-empty')) assert.match(e.textContent, /match/i);
});
test('M03 bag value accounts for each unit entering a thin market', () => {
  const c = world(), {g, sim, town} = c;
  g.player.inventory.goods = { wool:90 };
  town.market.wool = 1; shop(c);
  const quote = quoteGoods(g, tradeVenue(g,sim,town), 'wool', -90);
  assert.equal(one('.mine .tr-gold').textContent, fmt(quote.total));
  assert.equal(town.market.wool, 1);
});
test('M04 price memory survives a sale, next day and reload', () => {
  const c = world(), {g, sim, town} = c;
  town.market.wool = 1; g.player.inventory.goods.wool = 90; shop(c);
  one('.mine [data-gid="wool"]').dispatchEvent(fakeEvent('click',{ctrlKey:true}));
  const price = sim.price(town,'wool');
  sim.advance(24);
  assert.equal(deserialize(serialize(g)).player.priceMemory[town.id].prices.wool, price);
});
test('M05 mixed lots show average cost and last market separately', () => {
  const c = world(), {g,town} = c;
  g.player.buyLog = { grain:{price:37,town:town.id,day:0} }; shop(c);
  const tip = one('.mine [data-gid="grain"]')._tip().textContent;
  assert.match(tip,/Ortalama.*37/);
  assert.ok(tip.includes(town.name));
});
test('M06 hidden cargo is listed before sale, cancellation preserves it', async () => {
  const c = world(), {g} = c; g.player.inventory.goods = {grain:1, wool:7, horses:1, herbs:1.75, salt:0.5}; shop(c);
  input('.tr-search','Tahıl');
  const sell = () => all('.tr-gfilter .sk-btn').at(-1).click();
  sell();
  const receipt = one('.sk-choice__text')?.textContent;
  assert.match(receipt, /Yün/);
  assert.match(receipt, /Şifalı Ot × 1/);
  assert.doesNotMatch(receipt, /Tuz/);
  all('.sk-choice__opts button').at(-1).click(); await tick();
  assert.equal(g.player.inventory.goods.wool, 7); assert.equal(g.player.gold,50000);
  sell(); one('.sk-choice__opts button').click(); await tick();
  assert.deepEqual(g.player.inventory.goods,{grain:1,horses:1,herbs:0.75,salt:0.5}); assert.ok(g.player.gold>50000);
});
test('M07 partial provisions report actual days covered', () => {
  const c = world(), {g,town} = c; g.player.inventory.goods = {};
  for (const k in town.market) town.market[k] = 0;
  town.market.grain = 1; shop(c); one('.tr-gfilter .sk-btn').click();
  assert.ok(P.foodDays(g)<10); assert.ok(toast().textContent.includes(P.foodDaysText(P.foodDays(g))));
});
test('M08 a failed slider purchase restores the original quantity', () => {
  const c = world(); c.g.player.gold=0; c.town.market.grain=5; shop(c);
  one('.mine [data-gid="grain"] .tr-inspect').click();
  input('.tr-slider','10'); one('.tr-slider').dispatchEvent(fakeEvent('change'));
  assert.equal(+one('.tr-slider').value,c.g.player.inventory.goods.grain);
});
test('M09 item inspection has no transaction side effects', () => {
  const c=world(); shop(c,2); one('.theirs .tr-inspect').click();
  assert.ok(one('.sk-choice .tr-itip')); assert.equal(c.g.player.gold,50000);
});
test('M10 keyboard price button trades once and remains distinct from inspection', () => {
  const c=world(); shop(c,2); const b=one('.theirs button.tr-price');
  assert.ok(b?.getAttribute('aria-label')); b.click();
  b.click(); // detached after the first purchase
  assert.equal(c.g.player.inventory.items[0].count,1);
});
test('M11 comparison follows the replacement slot when the loadout is full', () => {
  const a=Object.values(ITEMS).find(it=>it.type==='1h'), b=Object.values(ITEMS).find(it=>it.type==='shield');
  const h={equip:{w0:a.id,w1:a.id,w2:a.id,w3:a.id}};
  assert.equal(equippedFor(h,b)?.slot,slotForEquip(h,b));
  delete h.equip.w2; assert.equal(equippedFor(h,b),null);
});
test('M12 load explanations match capacity in both panels', () => {
  const c=world(), base=P.carryCapacity(c.g);
  c.g.player.inventory.goods.horses++;
  assert.equal(P.carryCapacity(c.g)-base,65);
  shop(c); assert.match(one('.load')._tip().textContent,/yük atı 65/);
  openInventory(c); assert.match(one('.load')._tip().textContent,/yük atı 65/);
});
test('M13 one unit may be dropped from a small stack', async () => {
  const c=world(); c.g.player.inventory.goods={grain:3}; openInventory(c);
  one('.skinv-drop').click(); all('.sk-choice__opts button').find(b=>/Birini/.test(b.textContent)).click();
  await tick(); assert.equal(c.g.player.inventory.goods.grain,2);
});
test('M14 show all clears a previously selected category', () => {
  const c=world();
  for (const panel of [openInventory,openCharacter]) {
    panel(c); if (panel===openCharacter) tab(2);
    all('.skch-seg button')[2].click(); one('.skch-slot').click(); one('.skch-inv__slot button').click();
    assert.equal(one('.skch-seg .on').textContent,'Tümü');
  }
});
test('M15 away companions cannot move equipment through either panel', () => {
  const c=world(), away=companion(c,'Uzaktaki',{prisonerOf:'away'});
  openInventory(c); assert.equal(one('.skinv-who'),null);
  openCharacter(c,away.id); tab(2); assert.equal(one('.skch-inv__head'),null);
});
test('M16 equipping preserves all inventory scroll positions', () => {
  const c=world(); P.addItem(c.g,Object.keys(ITEMS)[0]); openInventory(c);
  all('.skinv-col').forEach((node,i)=>node.scrollTop=37+i);
  one('.skch-irow button').click();
  assert.deepEqual(all('.skinv-col').map(n=>n.scrollTop),[37,38,39]);
});
test('M17 both slot pickers handle keyboard activation', () => {
  const c=world();
  for (const panel of [openInventory,openCharacter]) {
    panel(c); if (panel===openCharacter) tab(2);
    assert.ok(one('button.skch-slot__lab'));
    one('.skch-slot').click();
    assert.equal(one('button.skch-slot__lab').getAttribute('aria-pressed'),'true');
  }
});
test('M18 companions with matching given names are distinguishable', () => {
  const c=world(); companion(c,'İlhan Işıklı'); companion(c,'İlhan Demircioğlu'); openInventory(c);
  assert.match(one('.skinv-who').textContent,/Işıklı.*Demircioğlu/);
});
test('M19 switching portrait updates both title and perspective', () => {
  const c=world(); companion(c,'İlhan Işıklı'); openCharacter(c);
  const sub=one('.sk-panel__sub').textContent, btn=all('.skch-roster__b')[1]; btn.click();
  assert.notEqual(one('.sk-panel__sub').textContent,sub); assert.equal(btn.getAttribute('aria-label'),one('h2').textContent);
});
test('M20 legacy skill XP starts at the attained level', () => {
  const h={skills:{trade:50},skillXp:{trade:0}};
  assert.equal(skillView(h,'trade').xp,xpForLevel(50));
});
test('M21 capped skills show a final level instead of 0/0 XP', () => {
  const c=world(); c.h.skills.oneHanded=MAX_SKILL;
  c.h.skillXp.oneHanded=xpForLevel(MAX_SKILL); openCharacter(c);
  const row=all('.skch-skill').find(x=>x.querySelector('.skch-skill__lv').textContent==='300');
  assert.doesNotMatch(row._tip().textContent,/0 \/ 0|Sınıra yaklaştın/);
});
test('M22 role summary follows effective skill when a companion is incapacitated', () => {
  const c=world(), scout=companion(c,'İzci',{hp:19}); c.g.player.roles.scout=scout.id;
  openParty(c); assert.equal(all('.pt-role__h')[1].textContent,'Sen');
  scout.hp=20; openParty(c); assert.equal(all('.pt-role__h')[1].textContent,scout.name);
});
test('M23 prisoner count includes nobles', () => {
  const c=world(); c.g.player.prisonerHeroes=[Object.keys(c.g.heroes)[0]];
  openParty(c); assert.equal(all('.pt-stat__v')[6].textContent,'1');
});
test('M24 ransom quote includes the bonus actually paid', () => {
  const c=world(); c.h.perks=[Object.values(PERK_INDEX).find(p=>p.effect.key==='ransom').id];
  c.p.prisoners=[{id:c.p.troops[0].id,count:5}]; c.p.inSettlement=c.town.id;
  openParty(c); const preview=one('.pt-pris__sum .tr-gold').textContent, gold=c.g.player.gold;
  one('.pt-pris__sum button').click(); assert.equal(preview,fmt(c.g.player.gold-gold));
});
test('M25 relationship threshold opens the exact first locked slot', () => {
  const c=world(), n={relation:-41,power:202,settlement:c.town.id};
  c.h.skills.leadership=75;
  for(let i=0;i<6;i++){
    const need=slotRequirement(c.g,n,i).need;
    assert.ok(P.openSlots(c.g,{...n,relation:need})>i);
    assert.ok(P.openSlots(c.g,{...n,relation:need-1})<=i);
  }
});
test('M26 bulk recruitment respects space, budget and actual price', () => {
  const c=world(), id=c.p.troops[0].id;
  c.town.notables=[{...c.town.notables[0],relation:100,slots:[id,id,id]}];
  const lim=P.partyLimit(c.g,c.sim).total; c.p.troops[0].count=lim-1;
  const price=P.playerRecruitCost(c.g,id); c.g.player.gold=0;
  openRecruit(c,c.town); assert.ok(one('.pt-head__acts button').disabled);
  c.g.player.gold=500; openRecruit(c,c.town);
  const btn=one('.pt-head__acts button'); assert.ok(btn.textContent.includes(fmt(price))); btn.click();
  assert.equal(troopCount(c.p),lim); assert.equal(c.g.player.gold,500-price);
  assert.ok(one('.pt-head__acts button').disabled);
});
test('M27 forge shows the purse and the charged unit prices', () => {
  const c=world(); c.town.market.iron_ore=10; openSmithy(c,c.town);
  const prices=()=>all('.sk-sm__mat button');
  assert.ok(one('.sk-sm__col').textContent.includes(fmt(c.g.player.gold)));
  for(const i of [0,1]){
    const b=prices()[i], gold=c.g.player.gold, stock=c.town.market.iron_ore;
    b.click(); b.click(); // the detached quote must not execute twice
    assert.ok(b.textContent.includes(fmt(Math.abs(c.g.player.gold-gold))));
    assert.equal(c.town.market.iron_ore,stock+(i?1:-1));
  }
});
test('M28 forge drafts respect the length cap and stay on their bench', () => {
  const c=world(); openSmithy(c,c.town); tab(3);
  input('.sk-sm__name','Işıklı'); tab(2);
  for (const idx of [0,2,3]) {
    all('.sk-sm__slot')[idx].click();
    all('.sk-sm__part').slice(1).find(b=>!b.disabled).click();
  }
  assert.equal(one('.sk-sm__name').value,'');
  tab(3); assert.equal(one('.sk-sm__name').value,'Işıklı');
  assert.equal(one('.sk-sm__name').getAttribute('maxlength'),'32');
});
test('M29 smiths can be chosen through named buttons', () => {
  const c=world(); companion(c,'İlhan'); openSmithy(c,c.town);
  all('button.sk-sm__mat')[1].click();
  assert.equal(all('button.sk-sm__mat')[1].getAttribute('aria-pressed'),'true');
});
