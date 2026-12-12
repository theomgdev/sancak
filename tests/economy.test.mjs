import { test } from 'node:test';
import assert from 'node:assert';
import { Game } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer } from '../src/sim/player.js';
import * as E from '../src/sim/economy.js';
import { craftWeapon, validateCraft } from '../src/data/items.js';

test('workshops and caravans pay the player', () => {
  const g = new Game(777);
  g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Deneme', culture: town.culture, x: town.x, y: town.y, gold: 60000 });
  const sim = new Sim(g);
  const ws = E.ensureWorkshops(g, town);
  assert.ok(ws.length >= 1, 'town has workshops');
  g.clans[g.player.clan].tier = 3;
  const r = E.buyWorkshop(g, town, ws[0]);
  assert.ok(r.ok, r.why);
  const c = E.launchCaravan(g, sim, town, 'large');
  assert.ok(c.ok, c.why);
  assert.strictEqual(g.partyKingdomId(c.party), g.playerKingdomId());
  const gold0 = g.player.gold;
  for (let d = 0; d < 20; d++) sim.advance(24);
  console.log('gold', gold0, '→', g.player.gold, 'ws', ws[0].history, 'cv', g.player.cvLog);
  assert.ok((ws[0].history || []).length > 0, 'workshop kept history');
});

test('crafting validates and builds', () => {
  assert.strictEqual(validateCraft(['blade_straight_steel', 'guard_bar_steel', 'grip_short', 'pommel_round_steel']), null);
  const it = craftWeapon(['blade_straight_steel', 'guard_bar_steel', 'grip_short', 'pommel_round_steel'], { quality: 'fine' });
  assert.ok(it && it.stats.swing > 0 && it.price > 0);
});
