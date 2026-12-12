import { test } from 'node:test';
import assert from 'node:assert';
import { Game } from '../src/sim/game.js';
import { createPlayer } from '../src/sim/player.js';
import { bribeOdds, desertOdds, tryBribe, tryDesert, canTryGuard, guardTroop, informantReports } from '../src/sim/guard.js';

function setup() {
  const g = new Game(4242); g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town' && s.garrison.length);
  createPlayer(g, { name: 'Gezgin', culture: town.culture, x: town.x, y: town.y, gold: 1000 });
  return { g, town, p: g.parties[g.player.partyId] };
}

test('guard schemes are long shots but possible, once a day', () => {
  const { g, town } = setup();
  const b = bribeOdds(g, town), d = desertOdds(g, town);
  assert.ok(b > 0.1 && b < 0.7, `bribe odds ${b}`);
  assert.ok(d > 0.02 && d < 0.45, `desert odds ${d}`);
  assert.ok(canTryGuard(g, town));
  tryBribe(g, town, 0.99);
  assert.ok(!canTryGuard(g, town));
  g.day++;
  assert.ok(canTryGuard(g, town));
});

test('a bought guard sends news, and a swayed guard leaves the garrison for your party', () => {
  const { g, town, p } = setup();
  assert.ok(tryBribe(g, town, 0).ok);
  assert.ok(g.player.informants[town.id] >= g.day + 19);
  town.siege = { by: 'x' };
  const before = g.log?.length ?? 0;
  const seen = [];
  const orig = g.notify.bind(g); g.notify = (t, ...a) => { seen.push(t); return orig(t, ...a); };
  informantReports(g);
  assert.ok(seen.some(t => t.includes(town.name) && t.includes('kuşatma')), seen.join(' | '));
  town.siege = null;
  const st = guardTroop(town), n = st.count, men = p.troops.reduce((a, t) => a + t.count, 0);
  const r = tryDesert(g, p, town, 0);
  assert.ok(r.ok);
  assert.strictEqual(st.count, n - 1);
  assert.strictEqual(p.troops.reduce((a, t) => a + t.count, 0), men + 1);
  g.day += 25; informantReports(g);
  assert.ok(!g.player.informants[town.id], 'the informant falls silent after twenty days');
});
