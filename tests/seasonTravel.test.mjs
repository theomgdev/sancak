import test from 'node:test';
import assert from 'node:assert/strict';
import { RNG } from '../src/core/rng.js';
import { Game, DAYS_PER_YEAR } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer, playerParty } from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { springFlood, bridgeDay, isBridgeOut } from '../src/sim/bridges.js';
import { campState, isPitched } from '../src/sim/camp.js';
import { crisesDay } from '../src/sim/crises.js';
import { canHunt, hunt, huntOdds } from '../src/sim/hunt.js';
import { spoilFood } from '../src/sim/realism.js';
import { thinkWolves, wayfarerHour } from '../src/sim/wayfarers.js';

function traveller() {
  const g = new Game(105);
  createPlayer(g, {name:'Orhan',culture:'steppe',x:0,y:0,gold:80});
  return g;
}

test('winter skies can clear in the highlands, snow misses the desert and fog follows the sun', () => {
  const g = traveller(), initial = g.simRng.s;
  const sky = new Set();
  let fog = 0;
  for (g.day=275; g.day<DAYS_PER_YEAR; g.day++) {
    g.hour = 12;
    g.world.biome = () => 'desert';
    assert.notEqual(g.weatherAt(0,0),'snow');
    g.world.biome = () => 'taiga';
    sky.add(g.weatherAt(0,0));
    g.hour = g.daylight.rise + 1;
    if (g.weatherAt(0,0) !== 'fog') continue;
    fog++;
    g.hour = g.daylight.rise + 2;
    assert.equal(g.weatherAt(0,0),'clear');
    g.hour = g.daylight.set - .25;
    assert.equal(g.weatherAt(0,0),'fog');
  }
  assert.ok(fog > 0 && sky.has('snow') && sky.has('clear'));
  assert.equal(g.simRng.s,initial);
});

test('a dry spring ford costs no flood penalty, while rain slows real travel and the pace display together', () => {
  const g = traveller(), p = playerParty(g), sim = new Sim(g);
  g.world.crossing = () => 'ford';
  sim.pf.biomeAt = () => 'river';
  sim.pf.gradeAt = () => 0;
  sim.pf.speedAt = () => .55;
  sim.pf.landLine = () => true;
  p.path = [[100,0]];
  const pace = weather => {
    g.weatherAt = () => weather;
    const start = p.x, displayed = sim.speedRows(p,true).total;
    sim.moveAll(.25);
    assert.ok(Math.abs((p.x-start)*4-displayed) < 1e-7);
    return displayed;
  };
  const dry = pace('clear'), wet = pace('rain');
  assert.ok(Math.abs(wet/dry - .92*.7) < 1e-6);
  assert.ok(springFlood(g,p.x,p.y));
  g.day = 92;
  assert.ok(!springFlood(g,p.x,p.y));
  assert.ok(Math.abs(pace('rain')/dry - .92) < 1e-6);
});

test('a timber bridge has occasional outages across ten full years, not a collapse per storm front', () => {
  const g = traveller(), rng = new RNG(1407), site = {id:'s',kind:'town',name:'Hisar',x:0,y:0};
  g.world.biome = () => 'plains';
  g.world.siteBridge = () => ({cx:0,cy:0,style:'timber'});
  g.settlements.s = site;
  g.settlementsNear = () => [site];
  let breaks = 0, closed = 0, rising = 0;
  for (g.day=0;g.day<10*DAYS_PER_YEAR;g.day++) {
    if (bridgeDay(g,rng).fell) breaks++;
    if (isBridgeOut(g,site)) closed++;
    if (springFlood(g,0,0)) rising++;
  }
  assert.ok(breaks >= 3 && breaks < 20 && closed < 170, JSON.stringify({breaks,closed}));
  assert.ok(rising > 80 && rising < 350);
});

test('the drought warning counts a long summer and resets on actual rain', () => {
  const g = traveller(), s = {kind:'town',id:'s',x:0,y:0,foodStock:100};
  const k = {id:'k',alive:true};
  g.kingdoms.k = k;
  g.settlements.s = s;
  g.kingdomOfSettlement = () => k;
  g.weatherAt = () => 'clear';
  for (g.day=92;g.day<182;g.day++) crisesDay(g);
  assert.equal(s.strain.dry,90);
  g.weatherAt = () => 'storm';
  crisesDay(g);
  assert.equal(s.strain.dry,0);
});

test('the last summer hunt keeps the offered odds after midnight and does not consume the next day', () => {
  const g = traveller(), p = playerParty(g);
  g.day=183; g.hour=18.25;
  assert.ok(canHunt(g,p,'forest').ok);
  const plan = huntOdds(g,p,'forest',0);
  g.day++; g.hour=.25;
  const autumn = huntOdds(g,p,'forest',0);
  const rng = new RNG(51);
  rng.next = () => (plan.p + autumn.p) / 2;
  assert.ok(plan.p < autumn.p);
  assert.equal(hunt(g,p,'forest',0,rng,plan).ok,false);
  assert.equal(hunt(g,p,'forest',0,rng,plan),null);
  const next = deserialize(serialize(g));
  next.hour = 10;
  assert.equal(next.player.huntDay,183);
  assert.ok(canHunt(next,playerParty(next),'forest').ok);
  next.player.inventory.goods = {fish:1};
  next.player.spoilAcc = {fish:.999};
  assert.deepEqual(spoilFood(next,'plains'),[['fish',1]]);
  assert.equal(next.player.spoilAcc.fish,undefined);
});

test('travellers leave quiet intervals, including after reload, and do not interrupt a voyage', () => {
  const g = traveller();
  g.world.height = () => 1;
  g.world.biome = () => 'plains';
  let last = -Infinity, count = 0;
  for (let t=0;t<24*90;t++) {
    g.day = Math.floor(t/24); g.hour = t%24;
    if (!wayfarerHour({g})) continue;
    assert.ok(t-last >= 12);
    last=t; count++;
    if (count === 1) {
      const next = deserialize(serialize(g));
      assert.equal(next.player.lastRoadHour,t);
      assert.equal(wayfarerHour({g:next}),null);
    }
  }
  assert.ok(count >= 8 && count < 40, String(count));
  g._sailing = true;
  for (g.day=90;g.day<100;g.day++) for (g.hour=0;g.hour<24;g.hour++) assert.equal(wayfarerHour({g}),null);
});

test('an obsolete camp does not protect an enlisted party, and wolves ask for a safe path', () => {
  const g = traveller(), p = playerParty(g);
  g.hour = 22; g.player.waiting = true; g.player.campSince = 12;
  assert.ok(isPitched(g));
  g.player.enlisted = {};
  assert.ok(!isPitched(g));
  assert.equal(campState(g,p),null);
  g.player.enlisted = null;
  const pack = g.makeParty('wolves',4,0,{});
  let attempts = 0;
  thinkWolves({g,rng:g.simRng,steerTo:()=>{attempts++; return false;},pf:{speedAt:()=>0}},pack);
  assert.equal(attempts,1);
  assert.ok(!pack.path?.length && !pack.target);
});
