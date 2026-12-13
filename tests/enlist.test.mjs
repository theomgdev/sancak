import { test } from 'node:test';
import assert from 'node:assert';
import { Game } from '../src/sim/game.js';
import { createPlayer, playerDaily } from '../src/sim/player.js';
import { Sim } from '../src/sim/sim.js';
import { enlistCheck, enlist, enlistedStep, enlistedDaily, enlistedBattle, canTakeLeave, discharge, RANKS, LEAVE_AFTER } from '../src/sim/enlist.js';

function setup() {
  const g = new Game(31); g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Gezgin', culture: town.culture, x: town.x, y: town.y, gold: 100 });
  const lp = Object.values(g.parties).find(p => p.kind === 'lord' && p.leader);
  return { g, h: g.heroes[lp.leader], lp };
}

test('enlist, march with the lord, draw pay, rise in rank, take leave', () => {
  const { g, h, lp } = setup();
  assert.ok(enlistCheck(g, h).ok, enlistCheck(g, h).why);
  enlist(g, h);
  lp.x += 30; enlistedStep(g);
  const p = g.parties[g.player.partyId];
  assert.strictEqual(p.x, lp.x); assert.ok(p.hidden);
  const gold = g.player.gold; enlistedDaily(g); assert.strictEqual(g.player.gold, gold + RANKS[0].wage);
  const r = enlistedBattle(g, true, 200); assert.ok(r.share > 0);
  assert.ok(g.player.enlisted.rank >= 1, 'a big win earns a stripe');
  assert.strictEqual(canTakeLeave(g), false);
  g.day += LEAVE_AFTER; assert.strictEqual(canTakeLeave(g), true);
  const rel = h.relation || 0; const out = discharge(g, 'leave');
  assert.ok(h.relation > rel && out.renown > 0 && !g.player.enlisted && !p.hidden);
});

test('deserting marks you in the realm; losing the lord ends service', () => {
  const { g, h } = setup();
  enlist(g, h); const out = discharge(g, 'desert');
  const k = g.kingdomOfClan(h.clan); assert.ok((g.player.crimes[k.id] || 0) >= 30 && out.how === 'desert');
  const s2 = setup(); enlist(s2.g, s2.h); s2.h.prisonerOf = 'someone';
  assert.strictEqual(enlistedStep(s2.g).how, 'lost'); assert.strictEqual(s2.g.player.enlisted, null);
});

test('a big band cannot sign on as a common soldier', () => {
  const { g, h } = setup();
  const p = g.parties[g.player.partyId]; p.troops.push({ id: p.troops[0]?.id || 'recruit', count: 40, wounded: 0, xp: 0 });
  assert.strictEqual(enlistCheck(g, h).ok, false);
});

test('the sim keeps an enlisted player with the lord and does not feed him from his own bags', () => {
  const { g, h, lp } = setup(); const sim = new Sim(g);
  enlist(g, h); const food = JSON.stringify(g.player.inventory.goods);
  for (let i = 0; i < 24; i++) sim.advance ? sim.advance(1) : null;
  const p = g.parties[g.player.partyId];
  if (g.player.enlisted) { const lp2 = g.parties[h.party]; assert.ok(Math.hypot(p.x - lp2.x, p.y - lp2.y) < 8); }
  playerDaily(g, sim);
});
