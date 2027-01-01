import { test } from 'node:test';
import assert from 'node:assert';
import { Game } from '../src/sim/game.js';
import { createPlayer, incomeBreakdown, playerDaily } from '../src/sim/player.js';
import { Sim } from '../src/sim/sim.js';
import { RNG } from '../src/core/rng.js';
import * as H from '../src/sim/homestead.js';

const setup = () => {
  const g = new Game(4040); g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Çiftçi', culture: town.culture, x: town.x, y: town.y, gold: 20000 });
  const grain = Object.values(g.settlements).find(s => s.kind === 'village' && (s.produces || []).some(p => p.good === 'grain'));
  const other = Object.values(g.settlements).find(s => s.kind === 'village' && !(s.produces || []).some(p => p.good === 'grain'));
  return { g, grain, other, sim: new Sim(g) };
};

test('mill settles at the pre-growth rate even when its village crosses a rounding boundary', () => {
  const {g,grain,sim} = setup();
  const h = H.buyHolding(g,grain,'mill');
  g.day = 92; // 1 June
  grain.hearth = 381.24;
  const amount = H.holdingYield(g,h).n;
  assert.equal(amount,30);
  playerDaily(g,sim);
  assert.equal(h.earned,amount);
  assert.equal(g.player.ledger.at(-1).fixedIn,amount);
  assert.equal(H.holdingYield(g,h).n,31); // next day's estimate
});

test('one holding per village, a mill only where grain grows, a cap on how many', () => {
  const { g, grain, other } = setup();
  assert.equal(H.canHold(g, other, 'mill').ok, false);
  assert.ok(H.buyHolding(g, grain, 'mill'));
  assert.equal(H.canHold(g, grain, 'farm').ok, false);
  const vs = Object.values(g.settlements).filter(s => s.kind === 'village' && s !== grain);
  let n = 1; for (const v of vs) { if (H.buyHolding(g, v, 'apiary')) n++; if (n > 10) break; }
  assert.equal(H.holdings(g).length, H.maxHoldings(g));
});

test('income follows the seasons and shows in the treasury; hives sleep in winter', () => {
  const { g, other, sim } = setup();
  const h = H.buyHolding(g, other, 'apiary');
  const at = season => { for (let d = 0; d < 400; d++) { g.day = d; if (g.season === season) return H.holdingYield(g, h).n; } };
  assert.ok(at('summer') > at('winter'));
  assert.ok(at('winter') <= 1);
  g.day = 0; while (g.season !== 'summer') g.day++;
  assert.ok(incomeBreakdown(g, sim).some(r => r[0].startsWith('Çiftlik') && r[1] > 0));
});

test('a raid can burn it; repair brings it back; selling returns part of the price', () => {
  const { g, other } = setup();
  const h = H.buyHolding(g, other, 'farm');
  let burnt = false;
  for (let i = 0; i < 20 && !burnt; i++) { other.raidedUntil = g.day + 1 + i; burnt = H.holdingsDaily(g, new RNG(i)).burnt.length > 0; }
  assert.ok(burnt && h.burnt);
  other.raidedUntil = 0;
  assert.equal(H.holdingYield(g, h).n, 0);
  const gold = g.player.gold; assert.ok(H.repairHolding(g, h)); assert.equal(g.player.gold, gold - H.repairCost(h));
  assert.ok(H.holdingYield(g, h).n > 0 || g.season === 'winter');
  const g2 = g.player.gold, got = H.sellHolding(g, h);
  assert.equal(g.player.gold, g2 + got); assert.equal(H.holdings(g).length, 0);
});

import { gateLine } from '../src/sim/attire.js';
test('guards greet their own lord, even in rags', () => {
  const g = { player: { clan: 'c1', disguisedUntil: 0 }, day: 1, hour: 8, items: {} };
  const line = gateLine(g, { equip: {} }, 0.1, true);
  assert.ok(!line || !/kimin adamısın/.test(line));
});
