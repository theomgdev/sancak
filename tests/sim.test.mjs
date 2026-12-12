import { test } from 'node:test';
import assert from 'node:assert';
import { Game } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';

test('world sim runs 60 days', () => {
  const g = new Game(12345);
  g.player = { heroId: null, partyId: null, clan: null, hostileTo: [], inventory: { goods: {}, items: [] }, gold: 1000, prisonerHeroes: [] };
  const t0 = Date.now();
  g.ensureRealmsAround(0, 0);
  const t1 = Date.now();
  const sim = new Sim(g);
  const stats = () => ({ k: Object.keys(g.kingdoms).length, s: Object.keys(g.settlements).length, p: Object.keys(g.parties).length, h: Object.keys(g.heroes).length });
  console.log('gen ms', t1 - t0, stats());
  let battles = 0; g.on('battle', () => battles++);
  for (let d = 0; d < 60; d++) sim.advance(24);
  console.log('sim ms', Date.now() - t1, stats(), 'battles', battles, 'wars', Object.values(g.kingdoms).map(k => k.wars.length).join(','));
  console.log(g.log.slice(-15).map(l => l.day + ': ' + l.text).join('\n'));
  assert.ok(Object.keys(g.parties).length > 10);
});
