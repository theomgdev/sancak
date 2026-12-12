import { test } from 'node:test';
import assert from 'node:assert';
import { Game } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer } from '../src/sim/player.js';
import * as C from '../src/sim/council.js';
import { serialize, deserialize } from '../src/sim/save.js';

test('council proposes, votes and enacts laws', () => {
  const g = new Game(31337);
  g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Oy', culture: town.culture, x: town.x, y: town.y, gold: 5000 });
  const sim = new Sim(g);
  const k = g.kingdomOfSettlement(town);
  // player joins the realm as vassal
  const pc = g.clans[g.player.clan]; pc.kingdom = k.id; k.clans.push(pc.id); pc.influence = 300;
  const p = g.parties[g.player.partyId]; p.kingdom = k.id;
  const prop = g.clans[k.clans.find(id => id !== k.ruler && id !== pc.id)];
  prop.influence = 500;
  const lawId = C.LAW_IDS.find(id => !C.lawsOf(k).includes(id));
  const d = C.propose(g, sim, k, prop, { type: 'enact', law: lawId });
  assert.ok(d && k.pending);
  assert.ok(C.playerVote(g, k, true, 2));
  assert.strictEqual(pc.influence, 300 - 80);
  const t = C.tally(k.pending);
  console.log('tally', t, 'laws before', C.lawsOf(k));
  const rec = C.resolve(g, sim, k);
  assert.ok(rec && !k.pending);
  if (rec.passes) assert.ok(C.lawsOf(k).includes(lawId));
  // a month of politics: AI realms keep their councils busy
  for (let i = 0; i < 40; i++) sim.advance(24);
  const logs = Object.values(g.kingdoms).reduce((a, x) => a + (x.councilLog?.length || 0), 0);
  console.log('decisions in 40 days', logs, Object.values(g.kingdoms).map(x => C.lawsOf(x).length).join(','));
  assert.ok(logs > 0);
  const g2 = deserialize(serialize(g));
  assert.deepStrictEqual(C.lawsOf(g2.kingdoms[k.id]), C.lawsOf(k));
});
