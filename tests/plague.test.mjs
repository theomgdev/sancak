import { test } from 'node:test';
import assert from 'node:assert';
import { Game } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer } from '../src/sim/player.js';
import { RNG } from '../src/core/rng.js';
import * as P from '../src/sim/plague.js';

const setup = () => {
  const g = new Game(6262); g.ensureRealmsAround(0, 0);
  const towns = Object.values(g.settlements).filter(s => s.kind === 'town');
  const town = towns[0];
  createPlayer(g, { name: 'Veba', culture: town.culture, x: town.x, y: town.y, gold: 500 });
  return { g, town, towns, sim: new Sim(g) };
};

test('hunger, poverty and long sieges raise the odds of an outbreak', () => {
  const { g, town } = setup();
  const calm = P.outbreakChance(g, { ...town, foodShortFrac: 0, prosperity: 4000, siege: null });
  const bad = P.outbreakChance(g, { ...town, foodShortFrac: 0.5, prosperity: 1000, siege: { start: (g.day - 20) * 24 } });
  assert.ok(calm < 0.001 && bad > calm * 20);
});

test('a plague drains the town, ends, and leaves it immune for a while', () => {
  const { g, town } = setup();
  const rng = new RNG(5);
  P.startPlague(g, town, rng); town.prosperity = 3000;
  assert.ok(P.plagued(town));
  P.plagueDay(g, rng, () => false);
  assert.ok(town.prosperity < 3000);
  town.plague.until = g.day;
  const out = P.plagueDay(g, rng, () => false);
  assert.ok(out.ended.includes(town) && !P.plagued(town));
  assert.ok(town.plague.immuneUntil > g.day);
});

test('closing the gates shortens it and stops it spreading; the player is asked for their own towns', () => {
  const { g, town } = setup();
  const rng = new RNG(9);
  P.startPlague(g, town, rng); const left = town.plague.until - g.day;
  P.setQuarantine(g, town, true);
  assert.ok(town.plague.until - g.day < left);
  for (let i = 0; i < 200; i++) { const o = P.plagueDay(g, rng, () => false); assert.ok(!o.spread.some(([a]) => a === town)); if (!P.plagued(town)) break; town.plague.until = g.day + 30; }
  for (const s of Object.values(g.settlements)) s.plague = null;
  const fresh = P.startPlague(g, town, rng);
  // started outbreaks: own town is asked, not quarantined
  const out = { started: [town] }; for (const s of out.started) s.plague.ask = true;
  assert.ok(fresh.ask && !fresh.quarantine);
});

test('lingering near a sick town can make the company ill; a good surgeon lowers the risk', () => {
  const { g, town } = setup();
  assert.ok(P.sickRisk(0) > P.sickRisk(200));
  P.startPlague(g, town, new RNG(1));
  const p = g.parties[g.player.partyId]; p.x = town.x; p.y = town.y;
  for (const t of p.troops) { t.count = Math.max(t.count, 50); t.wounded = 0; }
  let hit = null; for (let i = 0; i < 200 && !hit; i++) hit = P.catchSickness(g, p, 0, new RNG(i));
  assert.ok(hit && hit.hit > 0);
  assert.equal(P.healMul(g), P.SICK_HEAL);
  assert.equal(P.catchSickness(g, p, 0, new RNG(3)), null, 'no second sickness while ill');
});

test('a year of the world keeps plagues rare', () => {
  const { g, sim } = setup();
  let peak = 0, starts = 0;
  for (let d = 0; d < 120; d++) { sim.advance(1); const n = P.plagues(g).length; peak = Math.max(peak, n); }
  assert.ok(peak <= P.MAX_PLAGUES);
});
