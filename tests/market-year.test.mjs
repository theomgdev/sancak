import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer, playerParty } from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { weeklyMarket } from '../src/sim/economy.js';
import { marketDayOf } from '../src/sim/faith.js';
import { fiefDay, fiefReport, garrisonCap, garrisonCount } from '../src/sim/fief.js';
import { GOOD_IDS } from '../src/data/goods.js';

function fixture() {
  const g = new Game(556126989);
  createPlayer(g, { name:'Ülkü', culture:'steppe', x:10, y:10, gold:500 });
  const p = playerParty(g);
  const s = g.settlements;
  const town = s.t = { kind:'town', name:'Gökpazar', id:'t', x:p.x+30, y:p.y,
    prosperity:2500, market:{}, culture:'steppe', loyalty:60, security:50,
    owner:g.player.clan, garrison:[], villages:[], workshops:[], wsInit:true };
  const v = s.v = { kind:'village', name:'Dutlu', id:'v', x:p.x+6, y:p.y, boundTo:'c',
    store:{grain:60.75, horses:.75}, security:0, hearth:300, produces:[], raidedUntil:-1 };
  s.c = { kind:'castle', name:'Uzunkale', id:'c', x:p.x+12, y:p.y, villages:['v'], garrison:[],
    security:60, loyalty:60, owner:g.player.clan, culture:'steppe' };
  const sim = new Sim(g);
  sim.pf.find = (_, __, x, y) => [[x,y]];
  sim.rng.chance = n => n === .5;
  return {g, sim, town, v};
}

test('one daily siege bill, independent of the commander and of troop row sizes',()=>{
  for (const byPlayer of [true,false]) for(const split of [true,false]) {
    const {g,sim,town}=fixture();
    town.siege={byPlayer,start:0};
    town.garrison=(split?[1,99]:[100]).map(count=>({id:'militia_spear',count,wounded:count,xp:0}));
    town.foodStock=50; town.militia=40;
    const estimate=fiefReport(g,town,{foodShort:0});
    assert.equal(estimate.food.find(([k])=>k==='Garnizonun yediği')[1],-11.2);
    fiefDay(sim,town);
    assert.equal(town.foodStock,50+estimate.foodDelta);
    assert.equal(garrisonCount(town),100);
    town.foodStock=0;
    sim.rng.next=()=>0;
    const hungry=fiefReport(g,town,{foodShort:7});
    assert.equal(hungry.totals.garrison,-6);
    fiefDay(sim,town,{foodShort:7});
    assert.equal(town.siege.starving,true);
    assert.equal(garrisonCount(town),94);
    assert.ok(town.garrison.every(t=>t.wounded<=t.count));
    assert.equal(deserialize(serialize(g)).settlements.t.siege.starving,true);
  }
});

test('castle villages supply the nearest actual bazaar and keep unfinished lots', () => {
  const {g, sim, town, v} = fixture();
  sim.spawnTraffic();
  const p = Object.values(g.parties).find(p => p.kind === 'villager');
  assert.equal(p.target.id, town.id);
  assert.deepEqual(p.cargo, {grain:60});
  assert.deepEqual(v.store, {grain:.75, horses:.75});
  // An older checkpoint could already be on the way to a castle.
  sim.aiArriveSettlement(p, g.settlements.c);
  assert.equal(p.cargo.grain, 60);
  assert.equal(p.target, null);
  const saved = deserialize(serialize(g)), replay = new Sim(saved);
  replay.pf.find = sim.pf.find;
  const q = saved.parties[p.id], t = saved.settlements.t;
  replay.thinkVillager(q);
  assert.equal(q.target.id, t.id);
  t.siege = {};
  replay.aiArriveSettlement(q, t);
  assert.deepEqual(q.cargo, {grain:60});
  t.siege = null;
  replay.thinkVillager(q);
  replay.aiArriveSettlement(q, t);
  assert.equal(t.market.grain, 60);
  assert.equal(q.mode, 'return');
  assert.deepEqual(q.cargo, {});
});

test('closed gates block both off-map and active village deliveries until reopened', () => {
  const {g, sim, town, v} = fixture();
  town.plague = { quarantine:true };
  sim.spawnTraffic();
  assert.equal(Object.values(g.parties).filter(p=>p.kind==='villager').length, 0);
  v.x += 2000;
  sim.economy();
  assert.equal(v.store.grain, 60.75);
  assert.equal(v.security, .3);
  town.plague = null;
  sim.economy();
  assert.equal(town.market.grain, 60.75 * .85);
  assert.deepEqual(v.store, {});
});

test('market day replenishes scarce goods only once, and respects closed gates and rare steel', () => {
  const {g,town} = fixture();
  g.day = marketDayOf(town);
  town.market = { grain:.4, wool:3000 };
  town.siege = {};
  weeklyMarket(g,town);
  assert.deepEqual(town.market, {grain:.4, wool:3000});
  town.siege = null;
  const rng = g.simRng.s;
  weeklyMarket(g,town);
  assert.equal(g.simRng.s,rng);
  assert.ok(town.market.grain > 1 && town.market.wool < 3000);
  assert.ok(town.market.tools >= 1);
  assert.equal(town.market.hare_steel, undefined);
  town.market.grain = 0;
  const loaded = deserialize(serialize(g));
  weeklyMarket(loaded, loaded.settlements.t);
  assert.equal(loaded.settlements.t.market.grain,0);
  loaded.day++;
  weeklyMarket(loaded, loaded.settlements.t);
  assert.equal(loaded.settlements.t.market.grain,0);
  loaded.day += 6;
  weeklyMarket(loaded, loaded.settlements.t);
  assert.ok(loaded.settlements.t.market.grain >= 1);
});

test('a small player town applies its displayed change including peace, food pressure and barracks cap', () => {
  const {g,sim,town} = fixture();
  town.buildings.barracks = 3;
  town.garrison.push({id:'looter', count:garrisonCap(town)-1, wounded:0, xp:0});
  const p = town.prosperity, l = town.loyalty;
  const ample = fiefReport(g,town,{foodShort:0});
  const lean = fiefReport(g,town,{foodShort:7.8});
  assert.ok(ample.totals.prosperity > 0);
  assert.ok(lean.totals.prosperity < ample.totals.prosperity);
  assert.equal(lean.totals.garrison, 1);
  sim.economy();
  assert.equal(town.prosperity,p+lean.totals.prosperity);
  assert.equal(town.loyalty,l+lean.totals.loyalty);
  assert.equal(garrisonCount(town),garrisonCap(town));
});

test('two years of weekly fairs keep staple goods obtainable without suppressing winter prices', () => {
  const g = new Game(556126989);
  g.createRealm(g.world.realmSeedPoint(0,0));
  const sim = new Sim(g), towns = Object.values(g.settlements).filter(s => s.kind === 'town');
  assert.ok(towns.length);
  let autumn = 0, winter = 0;
  for (let i=1; i<=730; i++) {
    g.day=i;
    sim.economy();
    if (i>365 && (g.season==='autumn' || g.season==='winter')) {
      const price = towns.reduce((sum,s)=>sum+sim.price(s,'grain'),0);
      if (g.season==='winter') winter += price; else autumn += price;
    }
    for (const t of towns) {
      if (t.lastMarketDay===i) {
        for (const k of ['grain','charcoal','iron_ore','tools']) assert.ok(t.market[k]>=1,k);
      }
      for (const id of GOOD_IDS) assert.ok((t.market[id] ?? 0)>=0 && (t.market[id] ?? 0)<5000,id);
    }
  }
  assert.ok(winter/90 > autumn/91);
  assert.ok(towns.some(s=>s.loyalty<100 && s.prosperity<14000));
});
