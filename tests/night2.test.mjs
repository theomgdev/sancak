import { test } from 'node:test';
import assert from 'node:assert';
import { Game } from '../src/sim/game.js';
import { createPlayer, moraleBreakdown, foodDaysText, wageBreakdown, playerDaily } from '../src/sim/player.js';
import { butcher } from '../src/sim/inventory.js';
import { createBattle, runPhase } from '../src/sim/combat.js';
import { Sim } from '../src/sim/sim.js';

function setup(culture) {
  const g = new Game(777); g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Gezgin', culture: culture || town.culture, x: town.x, y: town.y, gold: 500 });
  return { g, p: g.parties[g.player.partyId] };
}

test('morale breakdown is in whole numbers', () => {
  const { g } = setup();
  g.player.recentWins = 0.15 * 7 + 0.0333;
  const m = moraleBreakdown(g, g.parties[g.player.partyId]);
  assert.ok(Number.isInteger(m.total), `total ${m.total}`);
  for (const r of m.rows) assert.ok(Number.isInteger(r[1]), `row ${r[0]} ${r[1]}`);
});

test('food days are written one way: tenths under ten, whole days after', () => {
  assert.strictEqual(foodDaysText(9.87), '9,8 gün');
  assert.strictEqual(foodDaysText(11.4), '11 gün');
  assert.strictEqual(foodDaysText(150), '99+ gün');
});

test('butchering turns beasts into meat and hides; horses upset the men outside the steppe', () => {
  const { g, p } = setup('north');
  g.player.inventory.goods.cattle = 2; g.player.inventory.goods.horses = 1;
  const m0 = p.morale;
  const r = butcher(g, 'cattle', 1, p);
  assert.strictEqual(g.player.inventory.goods.cattle, 1);
  assert.strictEqual(r.got.meat, 8);
  assert.strictEqual(p.morale, m0);
  const h = butcher(g, 'horses', 1, p);
  assert.ok(h.got.meat > 0);
  if (g.heroes[g.player.heroId].culture !== 'steppe') assert.ok(p.morale < m0);
  assert.strictEqual(butcher(g, 'grain', 1, p), null);
});

test('difficulty: harder road costs more wages and makes blows land harder', () => {
  const { g } = setup();
  const sum = () => -wageBreakdown(g).reduce((a, r) => a + r[1], 0);
  g.player.difficulty = 1; const normal = sum();
  g.player.difficulty = 2; const hard = sum();
  g.player.difficulty = 0; const easy = sum();
  assert.ok(hard > normal && easy < normal, `${easy} ${normal} ${hard}`);
  const side = taken => ({ isPlayer: true, taken, troops: [{ id: 'x', count: 80, tier: 2 }], morale: 70 });
  const foe = { troops: [{ id: 'y', count: 80, tier: 2 }], morale: 70 };
  const fitLeft = taken => { const b = createBattle({ attacker: side(taken), defender: foe, seed: 5, terrain: 'plains' }); runPhase(b, 'charge', 'charge'); return b.sides.attacker.troops.reduce((a, t) => a + t.fit, 0); };
  assert.ok(fitLeft(1.25) < fitLeft(0.7), `harder road hurts more: ${fitLeft(1.25)} vs ${fitLeft(0.7)}`);
});

test('the treasury ledger counts trade and loot, not only fixed income', () => {
  const { g } = setup();
  const sim = new Sim(g);
  playerDaily(g, sim);
  g.player.gold += 400; // a good day at the market
  g.day++;
  playerDaily(g, sim);
  const last = g.player.ledger[g.player.ledger.length - 1];
  assert.ok(last.income >= 400, `income ${last.income}`);
  assert.strictEqual(last.gold, g.player.gold);
});
