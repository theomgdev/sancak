import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, DAYS_PER_YEAR } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { createPlayer, playerHero, playerParty, playerClan, playerDaily, wageBreakdown, incomeBreakdown,
  moraleBreakdown, giveSkillXp, succeed, heroExperience, recomputePower } from '../src/sim/player.js';
import { enlist, enlistedBattle, enlistedDaily, enlistedStep, discharge, rankOf } from '../src/sim/enlist.js';
import { xpForLevel, characterLevelXp, attributePointsAt } from '../src/data/skills.js';

function start() {
  const g = new Game(42);
  createPlayer(g,{ name:'Ayaz',culture:'steppe',x:2,y:2,gold:5000 });
  const lord = g.makeHero(g.simRng,{ culture:'steppe',age:37 });
  const host = g.makeParty('lord',2,2,{ leader:lord.id });
  lord.party = host.id;
  return { g, lord, host, p:playerParty(g), me:playerHero(g), sim:new Sim(g) };
}
function companion(g) {
  const h = g.makeHero(g.simRng,{ culture:'steppe',age:24,clan:g.player.clan });
  h.companionOf = g.player.clan;
  h.party = g.player.partyId;
  h.skills.athletics = 5;
  playerClan(g).members.push(h.id); g.player.companions.push(h.id);
  return h;
}
const total = rows => rows.reduce((a,row)=>a+row[1],0);

test('a full year in service pays the displayed wage once, including promotion days and a reload', () => {
  let { g, sim, lord, p } = start();
  p.starving = true;
  g.player.inventory.goods = {};
  assert.ok(enlist(g,lord).ok);
  const messages = [];
  g.notify = s => messages.push(s);
  const startGold = g.player.gold;
  let salaries = 0, costs = 0;
  for (let day=1; day<=DAYS_PER_YEAR; day++) {
    if (day===20) {
      g = deserialize(serialize(g)); sim = new Sim(g);
      g.notify = s => messages.push(s);
    }
    const wage = rankOf(g).wage;
    const expense = -total(wageBreakdown(g));
    assert.equal(total(incomeBreakdown(g,sim)),wage);
    g.day = day;
    playerDaily(g,sim);
    salaries += wage; costs += expense;
    assert.equal(g.player.gold,startGold + salaries - costs);
    assert.equal(g.player.ledger.at(-1).fixedIn, wage);
    assert.equal(g.player.ledger.at(-1).other, 0);
    assert.equal(g.player.enlisted.paid,salaries);
  }
  assert.equal(salaries,4449);
  assert.equal(costs,2190);
  assert.equal(playerHero(g).level,1,'service stripes do not turn into hero levels by themselves');
  assert.equal(playerHero(g).skills.athletics,5);
  assert.equal(g.player.enlisted.rank,4);
  assert.equal(g.player.ledger.length,60);
  assert.equal(messages.some(s => /açlık|Erzak azalıyor/.test(s)),false);
  assert.equal(moraleBreakdown(g,sim).rows.some(([name,n])=>name==='Açlık'||(name==='Yiyecek çeşidi'&&n<0)),false);
  assert.equal(discharge(g,'leave').paid,salaries);
  g.day++; playerDaily(g,sim);
  assert.ok(messages.some(s=>/açlık/.test(s)));
});

test('service combat gives real practice only to participants and never heals a wounded player', () => {
  const { g, lord, me } = start(), a = companion(g), b = companion(g);
  b.mission = 'far';
  enlist(g,lord);
  const before = me.skillXp.athletics;
  enlistedBattle(g,true,80);
  assert.ok(me.skillXp.athletics>before);
  assert.ok(a.skillXp.athletics>xpForLevel(5));
  assert.equal(b.skillXp,undefined);
  me.hp = 4;
  const r = enlistedBattle(g,false,100);
  assert.equal(me.hp,4);
  assert.equal(r.hurt,0);
});

test('a commander leaving his unit ends service without following an unrelated party', () => {
  const { g, lord, host } = start();
  enlist(g,lord);
  host.leader = g.player.heroId;
  assert.equal(enlistedStep(g)?.how,'lost');
  assert.equal(g.player.enlisted,null);
});

test('a minimal service record can be paid, saved and loaded without a second wage on the same dawn', () => {
  const { g, lord } = start();
  g.day = 10; g.player.enlisted = { lord:lord.id, since:9, paid:0 };
  enlistedDaily(g);
  const restored = deserialize(serialize(g));
  enlistedDaily(restored);
  assert.equal(restored.player.enlisted.paid,3);
  assert.equal(restored.player.enlisted.xp,6);
  assert.equal(restored.player.gold,5003);
  assert.equal(discharge(restored,'leave'),null);
  assert.ok(restored.player.enlisted);
});

test('practice during a year of monthly battles advances the hero separately from rank', () => {
  const { g, me, lord, sim } = start();
  enlist(g,lord);
  for (let day=1; day<=DAYS_PER_YEAR; day++) {
    g.day = day;
    if (!(day % 30)) enlistedBattle(g,true,40);
    playerDaily(g,sim);
  }
  assert.equal(g.player.enlisted.battles,12);
  assert.equal(me.level,2);
  assert.ok(me.skills.athletics>5);
});

test('a spouse retains their existing level and partial skill progress on succession', () => {
  const { g, sim, me } = start(), h = companion(g);
  h.spouse = me.id; me.spouse = h.id;
  const lvl = h.level;
  giveSkillXp(g,'athletics',10,h.id);
  assert.ok(h.skillXp?.athletics>xpForLevel(5));
  assert.ok(h.focus, 'any focus points earned can be invested');
  const partial = h.skillXp.athletics;
  me.alive = false;
  assert.ok(succeed(g,sim,h));
  assert.equal(h.level,lvl);
  assert.equal(heroExperience(h),characterLevelXp(lvl));
  assert.equal(h.skillXp.athletics,partial);
});

test('skill gains keep combat strength and attribute awards aligned with the character sheet', () => {
  const { g, me } = start();
  giveSkillXp(g,'oneHanded',250000);
  const power = me.power;
  recomputePower(g,me);
  assert.equal(power,me.power);
  assert.equal(attributePointsAt(me.level),me.unspentAttr);
});

test('a 30-day mercenary contract pays all 30 dawns and does not renew on the 31st', () => {
  const { g, sim, p } = start();
  p.troops = [];
  const startGold = g.player.gold;
  Object.assign(g.player,{ mercenaryOf:'realm',mercWage:45,mercUntil:30 });
  for (let day=1; day<=31; day++) {
    g.day = day; playerDaily(g,sim);
    assert.equal(g.player.gold,startGold + 45 * Math.min(30,day));
  }
  assert.equal(g.player.mercenaryOf,null);
});
