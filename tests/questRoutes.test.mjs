import './helpers/fake-dom.mjs';
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer, playerParty, playerDaily } from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { setLang } from '../src/i18n/index.js';
import { offerQuest, openQuests, questFor, questActionsAt, questsDaily } from '../src/ui/quests.js';
import { settleTerms, forecast, openMarket } from '../src/ui/questRoutes.js';
import { tradeGoods, tradeVenue } from '../src/ui/trade.js';
import { topPanel, closeAllPanels } from '../src/ui/ui.js';

afterEach(() => { closeAllPanels(); setLang('tr'); });
const buttons = () => topPanel().body.querySelectorAll('button');
const honour = g => g.heroes[g.player.heroId].traitXp?.honor || 0;
function campaign(seed = 89) {
  const g = new Game(seed);
  g.ensureRealmsAround(0,0);
  const from = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g,{ name:'İnci', culture:from.culture, x:from.x, y:from.y, gold:3500 });
  const sim = new Sim(g), p = playerParty(g), ctx = { g, sim, refresh() {} };
  const dist = s => Math.hypot(s.x-p.x,s.y-p.y);
  const towns = g.settlementsNear(from.x,from.y,500,['town']).filter(t => t !== from).sort((a,b) => dist(a)-dist(b));
  const to = towns[0], far = towns.at(-1);
  for (const s of Object.values(g.settlements)) if (s.market) s.market.wool = 0;
  const q = { id:'qa', title:'Yün', desc:'', from:from.id, to:to.id, kind:'deliver_goods', count:5, good:'wool',
    gold:250, giveGoods:false, deadline:5, status:'active', giverName:'İnci', giver:from.notables[0].id };
  return { g, p, ctx, q, from, to, far };
}

// Isolate troops so no battle or diplomatic news interrupts the measurement.
// Use actual movement, terrain, night, wages, rations and the daily deadline.
function march({g,sim}, t) {
  const p = playerParty(g);
  if (Math.hypot(p.x-t.x,p.y-t.y) < .01) return;
  sim.setDestination(p,t.x,t.y,{type:'settlement',id:t.id});
  let steps = 0;
  while (!sim.interrupt && p.path?.length && steps++ < 2400) {
    sim.moveAll(.25);
    g.hour += .25;
    if (g.hour >= 24) { g.day++; g.hour -= 24; playerDaily(g,sim); }
  }
  assert.deepEqual(sim.interrupt, { type:'arrive', settlement:t.id });
  sim.interrupt = null;
}

for (const seed of [42,89]) test('actual delivery with ' + (seed === 42 ? 'local stock' : 'remote stock beyond five days'), async () => {
  const { g,p,ctx,q,from,to,far } = campaign(seed);
  const seller = seed === 42 ? from : far;
  seller.market.wool = 15;
  g.parties = { [p.id]:p }; g.hour = 21;
  const plan = settleTerms(ctx,q);
  assert.equal(plan.source.s, seller);
  assert.equal(q.gold, plan.source.cost + q.fee);
  const gold = g.player.gold;
  g.player.quests.push(q);
  march(ctx,seller);
  const purchase = tradeGoods(g,tradeVenue(g,ctx.sim,seller),'wool',5);
  assert.equal(purchase.n,5);
  if (seller === from) assert.equal(purchase.total,plan.source.cost);
  const afterBuy = forecast(ctx,q);
  assert.equal(afterBuy.missing,0);
  assert.equal(afterBuy.source,null);
  march(ctx,to);
  const elapsed = g.day*24 + g.hour - 21;
  assert.ok(Math.abs(elapsed - plan.hours) < 5, `${plan.hours} estimated, ${elapsed} marched`);
  assert.equal(g.day > 5, seller === far);
  assert.ok(g.day <= q.deadline);
  assert.equal(q.status,'active');
  const before = g.player.gold;
  assert.ok(gold - before >= purchase.total);
  assert.equal(gold - before - purchase.total,plan.wages);
  // Two immediate deliveries while the receipt is visible must settle once.
  g.player.inventory.goods.wool += 5;
  const action = questActionsAt(ctx,to)[0];
  const receipt = action.run();
  await action.run();
  buttons()[0].click();
  await receipt;
  assert.equal(q.status,'done');
  assert.equal(g.player.inventory.goods.wool,5);
  assert.equal(g.player.gold,before + q.gold);
  assert.ok(g.player.gold > gold);
});

test('crossing a legacy winter preserves the promised deadline, birthday and days remaining', () => {
  const { g,q } = campaign();
  g.day = 83;
  g.player.quests.push({ ...q, deadline:88, start:80 });
  const legacy = JSON.parse(serialize(g));
  delete legacy.calendarOffset;
  delete legacy.calendarCutover;
  legacy.heroes[g.player.heroId].birthDay = 83 - 30*84;
  const copy = deserialize(legacy);
  assert.equal(copy.age(copy.heroes[copy.player.heroId]),30);
  assert.equal(copy.season,'winter');
  assert.equal(copy.player.quests[0].deadline - copy.day,5);
  openQuests({g:copy,sim:new Sim(copy)});
  assert.match(topPanel().body.textContent,/Son gün 1 Mart 1085/);
  closeAllPanels();
  copy.day += 4;
  const again = deserialize(serialize(copy));
  setLang('en');
  openQuests({g:again,sim:new Sim(again)});
  assert.match(topPanel().body.textContent,/Due 1 March 1085/);
  assert.match(topPanel().body.textContent,/1 day(?!s)/);
  assert.equal(again.player.quests[0].deadline,88);
  again.day++;
  assert.equal(again.season,'spring');
  assert.equal(again.dateText(),'1 March 1085');
});

test('a short night march is slower and crossing midnight includes that night’s pay', () => {
  const { g,q,ctx,from,to } = campaign();
  g.weatherAt = () => 'clear';
  g.day = 300;
  g.player.inventory.goods.wool = q.count;
  to.x = from.x + 8; to.y = from.y;
  g.hour = 12;
  const noon = forecast(ctx,q);
  g.hour = 23.75;
  const night = forecast(ctx,q);
  assert.ok(night.hours > noon.hours && night.hours < 6);
  assert.equal(noon.wages,0);
  assert.ok(night.wages > 0);
  assert.equal(g.day,300);
  assert.equal(g.hour,23.75);
});

test('prosperity and the winter premium affect the quote, never the accepted reward', () => {
  const { g,ctx,q,from } = campaign();
  from.market.wool = 8;
  from.prosperity = 1000;
  const spring = forecast(ctx,q).source.cost;
  from.prosperity = 5500;
  const richer = forecast(ctx,q).source.cost;
  assert.ok(richer > spring);
  g.day = 280;
  const winter = forecast(ctx,q).source.cost;
  assert.ok(winter > richer);
  assert.equal(tradeGoods(g,tradeVenue(g,ctx.sim,from),'wool',q.count).total,winter);
  assert.equal(q.gold,250);
  assert.equal(q.deadline,5);
});

test('old contracts keep their terms across reload, reroute around blockades and expire after the last day', () => {
  const { g, q, from, far } = campaign();
  from.market.wool = 9;
  far.market.wool = 9;
  g.player.quests.push(q);
  const copy = deserialize(serialize(g));
  const ctx = { g:copy, sim:new Sim(copy) }, old = copy.player.quests[0];
  const local = copy.settlements[from.id];
  assert.equal(forecast(ctx,old).source.s,local);
  local.plague = { quarantine:true };
  assert.equal(openMarket(copy,local),false);
  assert.equal(forecast(ctx,old).source.s.id,far.id);
  setLang('en'); openQuests(ctx);
  assert.match(topPanel().body.textContent,/Wool/);
  assert.match(topPanel().body.textContent,/miss the deadline/);
  assert.equal(old.gold,250);
  assert.equal(old.deadline,5);
  copy.day = 5; playerDaily(copy,ctx.sim);
  assert.equal(old.status,'active');
  copy.day++; playerDaily(copy,ctx.sim);
  assert.equal(old.status,'failed');
});

test('a merchant supplies unavailable bales, without consuming stock on preview or dismissal', async () => {
  const { g,ctx,from } = campaign();
  const notable = from.notables.find(n => {
    const q = questFor(g,{type:'notable',notable:n},true);
    return q?.kind === 'deliver_goods' && !q.giveGoods;
  });
  const giver = { type:'notable', notable };
  const offer = questFor(g,giver,true);
  assert.equal(offer.good,'wool'); assert.equal(offer.giveGoods,false);
  const start = g.player.inventory.goods.wool || 0;
  const pending = offerQuest(ctx,giver);
  topPanel().close(); assert.equal(await pending,false);
  assert.equal(g.player.inventory.goods.wool || 0, start);
  const accepted = offerQuest(ctx,giver);
  buttons()[0].click();
  const q = await accepted;
  assert.equal(q.giveGoods,true);
  assert.equal(g.player.inventory.goods.wool,start + q.count);
  assert.equal(q.estimate,undefined);
  assert.equal(await offerQuest(ctx,giver),null);
});

test('the guide, unsold partial stacks and a closed purse never spend time, money or a quest', () => {
  const { g,ctx,from,q,p } = campaign();
  const next = g.nextId;
  openQuests(ctx,true);
  assert.match(topPanel().body.textContent,/Yola çıkarken/);
  assert.equal(g.nextId,next);
  assert.equal(g.player.quests.length,0);
  closeAllPanels();
  g.player.inventory.goods.wool = 1;
  g.player.gold = 0;
  from.market.wool = 2.8;
  g.player.quests.push(q);
  const before = serialize(g);
  const plan = forecast(ctx,q);
  assert.equal(plan.source.n,2);
  assert.ok(plan.source.cost > 0);
  ctx.goTo = s => { assert.equal(s.id,from.id); };
  openQuests(ctx);
  assert.match(topPanel().body.textContent,/altın eksik/);
  assert.match(topPanel().body.textContent,/2 yük daha/);
  assert.equal(serialize(g),before);
  assert.equal(p.x,from.x);
  buttons().find(b => b.textContent === 'Pazara git').click();
  assert.equal(topPanel() == null,true);
});

test('an expired collection penalises honour once across reloads, including legacy failures', () => {
  const { g,ctx,q,p } = campaign();
  Object.assign(q,{kind:'retrieve_debt',stage:'return',carry:400,parties:[p.id]});
  p.questOf = q.id;
  g.player.quests.push(q);
  g.day = q.deadline + 1;
  playerDaily(g,ctx.sim);
  questsDaily(ctx);
  assert.equal(q.status,'failed');
  assert.equal(p.questOf,null);
  assert.equal(honour(g),-6);
  const save = JSON.parse(serialize(g));
  for (const legacy of [false,true]) {
    const copy = deserialize(structuredClone(save));
    if (legacy) delete copy.player.quests[0].ended;
    const sim = new Sim(copy);
    copy.day++;
    playerDaily(copy,sim);
    questsDaily({g:copy});
    assert.equal(honour(copy),-6);
    assert.equal(copy.player.quests[0].ended,q.deadline+1);
  }
});

test('keeping collected gold is a single deliberate betrayal, never a second missed deadline', async () => {
  const { g,ctx,q,from } = campaign();
  Object.assign(q,{kind:'retrieve_debt',stage:'return',carry:400});
  g.player.quests.push(q);
  const gold = g.player.gold;
  const keep = questActionsAt(ctx,from)[0];
  const pending = keep.run();
  buttons().find(b => b.textContent.includes('kendine sakla')).click();
  await pending;
  assert.equal(q.status,'failed');
  assert.equal(honour(g),-12);
  assert.equal(g.player.gold,gold);
  assert.equal(q.ended,0);
  const copy = deserialize(serialize(g));
  copy.day++;
  playerDaily(copy,new Sim(copy));
  questsDaily({g:copy});
  assert.equal(honour(copy),-12);
});

test('two pending repayment dialogs debit one sum and award honour once', async () => {
  const { g,ctx,q,from } = campaign();
  Object.assign(q,{kind:'retrieve_debt',stage:'return',carry:400});
  g.player.quests.push(q);
  const gold = g.player.gold, repay = questActionsAt(ctx,from)[0];
  const first = repay.run(), second = repay.run();
  buttons()[0].click();
  await second;
  buttons()[0].click();
  await first;
  assert.equal(q.status,'done');
  assert.equal(g.player.gold,gold - 400 + 60);
  assert.equal(honour(g),2);
  assert.equal(g.player.stats.quests,1);
});
