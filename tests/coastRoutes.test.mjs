import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { PathFinder } from '../src/sim/pathfind.js';
import { createPlayer, playerParty } from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { Sim } from '../src/sim/sim.js';
import { World } from '../src/world/worldgen.js';

function march(g, sim, end) {
  const p = playerParty(g);
  for (let n = 0; n < 5000 && p.path?.length && !sim.interrupt; n++) {
    sim.moveAll(.25);
    assert.ok(g.world.passable(p.x,p.y), 'no sea step at ' + [p.x,p.y]);
  }
  assert.deepEqual(sim.interrupt, { type:'arrive', settlement:end.id });
  assert.ok(Math.hypot(end.x-p.x,end.y-p.y) < .02);
}

test('Ranimir to Mive goes around the gulf in one order, even after midnight and reload', () => {
  const g = new Game(105), a = g.world.siteInCell('town',-1,5);
  g.ensureRealmsAround(a.x,a.y);
  const b = g.settlements.T0_4;
  createPlayer(g,{name:'Yolcu',culture:a.culture,x:a.x,y:a.y,gold:100});
  const sim = new Sim(g), p = playerParty(g);
  assert.equal(sim.pf.landLine(a.x,a.y,b.x,b.y), false);
  assert.ok(sim.setDestination(p,b.x,b.y,{type:'settlement',id:b.id}));
  assert.deepEqual(p.path.at(-1),[b.x,b.y]);
  const day = g.day;
  g.hour = 23.9;
  assert.equal(sim.advance(.11),null);
  assert.equal(g.day,day+1);
  const loaded = deserialize(serialize(g));
  // Keep the route and real terrain, without a thousand unrelated AI marches.
  const q = playerParty(loaded);
  loaded.parties = { [q.id]:q };
  march(loaded,new Sim(loaded),b);
});

test('legacy route pointing through sea is replanned from shore without a second click', () => {
  const g = new Game(105), a = g.world.siteInCell('town',-2,5), b = g.world.siteInCell('town',-4,5);
  createPlayer(g,{name:'Yolcu',culture:a.culture,x:a.x,y:a.y,gold:100});
  const sim = new Sim(g), p = playerParty(g);
  g.settlements[b.id] = b;
  Object.assign(p,{target:{type:'settlement',id:b.id},tx:b.x,ty:b.y,path:[[b.x,b.y]]});
  march(g,sim,b);
  assert.ok(p._seaRepath > 0);
});

test('submerged edges of a carved channel are crossable but open sea is not', () => {
  const w = new World(105);
  assert.ok(w.rawHeight(9,1932) > 0 && w.height(9,1932) < 0);
  assert.equal(w.biome(9,1932),'river');
  assert.ok(w.speedAt(9,1932) > 0 && w.passable(9,1932));
  assert.ok(w.rawHeight(-12,1908) < 0);
  assert.equal(w.speedAt(-12,1908),0);
  assert.equal(w.passable(-12,1908),false);
  const b = w.siteBridge(w.siteInCell('town',0,1));
  assert.equal(b.id,'BRT0_1');
  assert.ok(Math.hypot(b.cx-166.2682,b.cy-408.3898) < .001, 'Rako bridge kept its saved anchorage');
});

test('a legacy offshore start can take a step back to land, but cannot sail across the bay', () => {
  const pf = new PathFinder({speedAt:x=>Number(x>=0 || x<=-20)});
  const route = pf.find(-1.5,1,24,1,20000,true);
  assert.deepEqual(route[0],[0,1]);
  assert.ok(pf.returningToShore(-1.5,1,...route[0]));
  assert.ok(!pf.returningToShore(-1.5,1,-20,1));
  assert.ok(!pf.returningToShore(0,1,1,1));
  assert.deepEqual(route.at(-1),[24,1]);
});

test('a long headland requires first walking away, not ending on the nearest bank', () => {
  const dry = (x,y) => Math.abs(x) > 50 || y > 700;
  const pf = new PathFinder({speedAt:(x,y)=>Number(dry(x,y))});
  const path = pf.find(-60,0,60,0,20000,true);
  assert.deepEqual(path.at(-1),[60,0]);
  assert.ok(path.some(([,y])=>y>700));
  let start = [-60,0];
  for (const pt of path) {
    assert.ok(pf.landLine(...start,...pt));
    start = pt;
  }
  assert.deepEqual(pf.find(-60,0,60,0,10,true),[], 'no bogus direct fallback on exhaustion');
});

test('a stranded party cannot enter a town or open a legend, even just across a strait', () => {
  const g = new Game(42);
  createPlayer(g,{name:'Yolcu',culture:'steppe',x:3,y:2,gold:100});
  const sim = new Sim(g), p = playerParty(g);
  sim.pf = new PathFinder({speedAt:(x,y)=>Number(Math.abs(x-6) > 1 && Math.abs(x-6) < 4 && Math.abs(y-2) < 5)});
  g.settlements.a = {id:'a',kind:'town',x:9,y:2};
  for (const type of ['settlement','legend','point']) {
    const target = {type,id:'a'};
    assert.equal(sim.setDestination(p,9,2,target),false);
    assert.equal(p.target,null);
    Object.assign(p,{target,tx:9,ty:2,path:[]});
    sim.arrived(p);
    assert.equal(sim.interrupt?.type,'blocked');
    assert.equal(p.target,null);
    assert.equal(p.x,3);
  }
});
