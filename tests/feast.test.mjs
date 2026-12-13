import { test } from 'node:test';
import assert from 'node:assert';
import { Game, troopCount } from '../src/sim/game.js';
import { createPlayer, addTrait } from '../src/sim/player.js';
import * as F from '../src/sim/feast.js';
import { canCallFavour } from '../src/sim/memory.js';

const setup = () => {
  const g = new Game(8080); g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Ev Sahibi', culture: town.culture, x: town.x, y: town.y, gold: 20000 });
  town.owner = g.player.clan; g.clans[g.player.clan].fiefs.push(town.id);
  return { g, town };
};

test('only your own hall, once a season, with guests nearby', () => {
  const { g, town } = setup();
  const other = Object.values(g.settlements).find(s => s.kind === 'town' && s !== town);
  assert.equal(F.canHoldFeast(g, other).ok, false);
  assert.ok(F.invitees(g, town).length > 0);
  assert.ok(F.canHoldFeast(g, town).ok);
  const gold = g.player.gold, r = F.holdLordFeast(g, town);
  assert.ok(r.came.length >= 1 && g.player.gold === gold - F.feastCost(g));
  assert.equal(F.canHoldFeast(g, town).ok, false);
  g.day += F.FEAST_GAP; assert.ok(F.canHoldFeast(g, town).ok);
});

test('guests who like you come more often; the table moments do what they say', () => {
  const { g, town } = setup();
  const h = F.invitees(g, town)[0];
  h.relation = 50; const hi = F.comeChance(g, h); h.relation = -5; assert.ok(F.comeChance(g, h) < hi);
  assert.equal(F.answerTable(g, { kind: 'secret', h }, 'keep'), 'secret');
  assert.ok(g.player.secrets.some(s => s.lord === h.id));
  F.answerTable(g, { kind: 'pledge', h }, 'ok');
  assert.ok(canCallFavour(g, h));
  const [a, b] = F.invitees(g, town); if (a && b) { const ra = a.relation, rb = b.relation; F.answerTable(g, { kind: 'quarrel', a, b }, 'a'); assert.ok(a.relation > ra && b.relation < rb); }
});

test('the divan: three cases, a week apart, and judgements move the town', () => {
  const { g, town } = setup();
  assert.ok(F.openDivan(g, town));
  assert.equal(F.canHoldDivan(g, town).ok, false);
  const cases = F.divanCases(g, town); assert.equal(cases.length, 3); assert.equal(new Set(cases).size, 3);
  const sec = town.security ?? 50; F.judge(g, town, 'thief', 'hang', addTrait); assert.ok(town.security > sec);
  const p = g.parties[g.player.partyId], n = troopCount(p); F.judge(g, town, 'youths', 'take', addTrait); assert.equal(troopCount(p), n + 4);
  g.player.gold = 10; assert.equal(F.judge(g, town, 'walls', 'pay', addTrait), null, 'cannot pay what you do not have');
});
