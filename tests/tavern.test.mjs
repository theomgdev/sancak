import { test } from 'node:test';
import assert from 'node:assert';
import { Game } from '../src/sim/game.js';
import { createPlayer, moraleBreakdown } from '../src/sim/player.js';
import { buyRound, canRound, holdFeast, canFeast, commissionSong, knownSong, hasPleasureHouse, sendMenToHouse, visitorsAt, sorcererTell, sorceryOutcome, cheerRows } from '../src/sim/tavern.js';
import { RNG } from '../src/core/rng.js';

function setup() {
  const g = new Game(4242); g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Gezgin', culture: town.culture, x: town.x, y: town.y, gold: 2000 });
  return { g, p: g.parties[g.player.partyId], town };
}

test('a round lifts morale once a day and the cheer fades', () => {
  const { g, town } = setup();
  const before = moraleBreakdown(g, g.parties[g.player.partyId]).total;
  assert.ok(buyRound(g, town));
  assert.strictEqual(canRound(g, town).ok, false);
  const after = moraleBreakdown(g, g.parties[g.player.partyId]).total;
  assert.ok(after > before, `${before} -> ${after}`);
  g.day += 2; const fading = cheerRows(g)[0][1];
  assert.ok(fading < 6 && fading > 0);
  g.day += 5; assert.strictEqual(cheerRows(g).length, 0);
});

test('a feast warms the notables and waits a week', () => {
  const { g, town } = setup();
  const rel0 = (town.notables || []).map(n => n.relation || 0);
  const r = holdFeast(g, town, true);
  assert.ok(r && r.renown === 4);
  (town.notables || []).forEach((n, i) => assert.ok(n.relation > rel0[i]));
  assert.strictEqual(canFeast(g, town).ok, false);
  g.day += 7; assert.strictEqual(canFeast(g, town).ok, true);
});

test('a song needs a deed, is made once, and travels', () => {
  const { g, town } = setup();
  assert.strictEqual(commissionSong(g, town), null);
  g.player.deeds = [{ day: g.day, kind: 'victory', place: 'Ova', foe: 'Kara Çete', count: 40, strong: true }];
  const r = commissionSong(g, town); assert.ok(r.song);
  assert.ok(commissionSong(g, town).already);
  const far = Object.values(g.settlements).filter(s => s.kind === 'town' && s.id !== town.id)
    .sort((a, b) => Math.hypot(b.x - town.x, b.y - town.y) - Math.hypot(a.x - town.x, a.y - town.y))[0];
  assert.ok(knownSong(g, town));
  assert.strictEqual(knownSong(g, far), null);
  g.day += 400; assert.ok(knownSong(g, far));
});

test('no house behind the tavern in desert or steppe towns', () => {
  assert.strictEqual(hasPleasureHouse({ kind: 'town', culture: 'desert' }), false);
  assert.strictEqual(hasPleasureHouse({ kind: 'town', culture: 'steppe' }), false);
  assert.strictEqual(hasPleasureHouse({ kind: 'village', culture: 'north' }), false);
  const { g, town } = setup();
  const gold = g.player.gold, r = sendMenToHouse(g, town);
  assert.ok(r && g.player.gold <= gold - r.cost);
});

test('visitors: only towns, sorcerers only in the desert, fraud amulets do little', () => {
  const { g, town } = setup();
  assert.deepStrictEqual(visitorsAt(g, { ...town, kind: 'village' }), []);
  let sorc = 0;
  for (let w = 0; w < 200; w++) { g.day = w * 7; sorc += visitorsAt(g, { ...town, culture: 'north' }).filter(v => v.id === 'sorcerer').length; }
  assert.strictEqual(sorc, 0);
  for (let w = 0; w < 200; w++) { g.day = w * 7; sorc += visitorsAt(g, { ...town, culture: 'desert' }).filter(v => v.id === 'sorcerer').length; }
  assert.ok(sorc > 20 && sorc < 110, `sorcerers ${sorc}`);
  assert.ok(typeof sorcererTell({ kind: 'novice', seed: 3 }, 50) === 'string');
  const out = sorceryOutcome(g, { kind: 'fraud' }, 'healing', new RNG(1));
  assert.strictEqual(out.real, false);
});
