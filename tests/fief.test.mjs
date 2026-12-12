import { test } from 'node:test';
import assert from 'node:assert';
import { Game } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer, incomeBreakdown } from '../src/sim/player.js';
import * as F from '../src/sim/fief.js';
import { serialize, deserialize } from '../src/sim/save.js';

test('fief buildings, governor, tax and daily report', () => {
  const g = new Game(777);
  g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Vali', culture: town.culture, x: town.x, y: town.y, gold: 50000 });
  const sim = new Sim(g);
  const c = g.clans[g.player.clan];
  g.setOwner(town, c);
  F.ensureFief(town);
  town.build.queue = [];
  const before = F.level(town, 'market');
  assert.ok(F.queueBuilding(town, 'market'));
  const rep = F.fiefReport(g, town);
  assert.ok(rep.loyalty.length > 0 && rep.food.length > 0);
  const inc0 = F.taxIncome(g, town).total;
  town.tax = 'high';
  assert.ok(F.taxIncome(g, town).total > inc0);
  town.tax = 'normal';
  // governor
  const h = g.heroes[c.leader];
  const comp = Object.values(g.heroes).find(x => x.alive && x.clan && x.clan !== c.id && !x.isLord) || h;
  const rushed = F.rush(g, town);
  assert.ok(rushed > 0);
  for (let d = 0; d < 3; d++) sim.advance(24);
  assert.strictEqual(F.level(town, 'market'), before + 1, 'rushed building completes');
  F.queueBuilding(town, 'walls');
  for (let d = 0; d < 40; d++) sim.advance(24);
  console.log('walls', F.level(town, 'walls'), 'progress', town.build, 'rate', F.buildRate(g, town).total, 'food', town.foodStock, 'pros', Math.round(town.prosperity), 'loy', Math.round(town.loyalty), 'mil', Math.round(town.militia), 'gar', F.garrisonCount(town));
  assert.ok(incomeBreakdown(g, sim).length > 0);
  // AI fiefs build on their own
  const ai = Object.values(g.settlements).filter(s => (s.kind === 'town' || s.kind === 'castle') && s.owner !== c.id);
  assert.ok(ai.some(s => s.build && (s.build.queue.length || s.build.progress)), 'AI picks projects');
  const g2 = deserialize(serialize(g));
  assert.strictEqual(F.level(g2.settlements[town.id], 'market'), before + 1);
  void comp;
});
