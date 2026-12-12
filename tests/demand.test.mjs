import { test } from 'node:test';
import assert from 'node:assert';
import { Game, addTroops } from '../src/sim/game.js';
import { createPlayer } from '../src/sim/player.js';
import { demandOutcome } from '../src/sim/demand.js';
import { TROOPS } from '../src/data/troops.js';

function setup() {
  const g = new Game(4242); g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Gezgin', culture: town.culture, x: town.x, y: town.y, gold: 100 });
  const p = g.parties[g.player.partyId];
  const lord = Object.values(g.parties).find(q => q.kind === 'lord' && q.leader);
  const tid = Object.keys(TROOPS)[0];
  return { g, p, lord, tid };
}

test('a lone rider who orders a lord to yield is seized as a madman', () => {
  const { g, p, lord, tid } = setup();
  p.troops = [];
  lord.troops = [{ id: tid, count: 250, wounded: 0 }];
  for (const roll of [0, 0.3, 0.99]) assert.strictEqual(demandOutcome(g, p, lord, roll).kind, 'arrest');
});

test('twenty men demanding from a host of two hundred are laughed at', () => {
  const { g, p, lord, tid } = setup();
  p.troops = []; addTroops(p, tid, 20);
  lord.troops = [{ id: tid, count: 250, wounded: 0 }];
  assert.strictEqual(demandOutcome(g, p, lord, 0).kind, 'mock');
});

test('an overwhelming host makes bandits and lords give in, a close match does not', () => {
  const { g, p, lord, tid } = setup();
  p.troops = []; addTroops(p, tid, 400);
  lord.troops = [{ id: tid, count: 20, wounded: 0 }]; lord.morale = 40;
  assert.ok(['lordYields', 'ransom'].includes(demandOutcome(g, p, lord, 0.01).kind));
  const bandit = { kind: 'bandit', troops: [{ id: tid, count: 15, wounded: 0 }], prisoners: [], morale: 45 };
  assert.strictEqual(demandOutcome(g, p, bandit, 0.01).kind, 'yield');
  p.troops = []; addTroops(p, tid, 16);
  assert.strictEqual(demandOutcome(g, p, bandit, 0.01).kind, 'refuse');
});
