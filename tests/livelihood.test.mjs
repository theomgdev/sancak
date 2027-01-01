import { test } from 'node:test';
import assert from 'node:assert';
import { Game } from '../src/sim/game.js';
import { createPlayer } from '../src/sim/player.js';
import { fieldWork, beg, canBeg, rustle, rustleOdds, nightJob, nightOdds, addCrime, crimeIn, crimeDaily, streetAmbushChance, rollStreetAmbush, fightThugs, youngKin } from '../src/sim/livelihood.js';

function setup() {
  const g = new Game(99); g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  const village = Object.values(g.settlements).find(s => s.kind === 'village');
  createPlayer(g, { name: 'Gezgin', culture: town.culture, x: town.x, y: town.y, gold: 500 });
  return { g, town, village };
}

test('field work pays a little, once a day, only by daylight', () => {
  const { g, village } = setup();
  g.hour = 22; assert.strictEqual(fieldWork(g, village), null);
  g.hour = 9; const r = fieldWork(g, village);
  assert.ok(r.gold > 0 && r.gold < 80, `gold ${r.gold}`);
  assert.ok(fieldWork(g, village).tired);
});

test('begging needs an empty purse', () => {
  const { g, town } = setup();
  assert.strictEqual(canBeg(g), false); assert.strictEqual(beg(g, town), null);
  g.player.gold = 5; const r = beg(g, town); assert.ok(r.gold >= 3 && r.gold <= 12);
});

test('theft either fills the saddlebags or marks you a criminal, and crime fades', () => {
  const { g, village } = setup();
  g.hour = 23;
  let got = 0, caught = 0;
  for (let d = 0; d < 60; d++) { g.day = d; const before = g.player.inventory.goods.sheep || 0; const r = rustle(g, village, 'sheep'); if (r.ok) { got++; assert.ok((g.player.inventory.goods.sheep || 0) > before); } else caught++; }
  const odds = rustleOdds(g, village);
  assert.ok(got > 0 && caught > 0, `${got}/${caught} at ${odds}`);
  assert.ok(crimeIn(g, village) > 0);
  const c = crimeIn(g, village); g.day = 300; crimeDaily(g); assert.ok(crimeIn(g, village) < c);
});

test('night jobs: one try a night, companions and skill help, failure costs blood and coin', () => {
  const { g, town } = setup();
  g.hour = 12; assert.strictEqual(nightJob(g, town, 'waylay'), null);
  g.hour = 23;
  const low = nightOdds(g, town, 'burgle');
  g.heroes[g.player.heroId].skills.roguery = 200;
  assert.ok(nightOdds(g, town, 'burgle') > low);
  const r = nightJob(g, town, 'burgle'); assert.ok(r.ok !== undefined);
  assert.ok(nightJob(g, town, 'burgle').tired);
  g.day++; g.hour=1;
  assert.ok(nightJob(g, town, 'burgle').tired);
  g.hour=22;
  assert.ok(!nightJob(g, town, 'burgle').tired);
});

test('thugs only try for a fat purse after dark', () => {
  const { g, town } = setup();
  g.hour = 12; assert.strictEqual(streetAmbushChance(g, town), 0);
  g.hour = 23; g.player.gold = 50; assert.strictEqual(streetAmbushChance(g, town), 0);
  g.player.gold = 3000; town.security = 10; assert.ok(streetAmbushChance(g, town) > 0.1);
  let a = null; for (let d = 0; d < 200 && !a; d++) { g.day = d; a = rollStreetAmbush(g, town); }
  assert.ok(a && a.thugs >= 3);
  const r = fightThugs(g, town, a); assert.ok(typeof r.win === 'boolean');
});

test('crime reaches the gate threshold after a peace raid', () => {
  const { g, village } = setup();
  addCrime(g, village, 45); assert.ok(crimeIn(g, village) > 40);
  assert.ok(Array.isArray(youngKin(g)));
});
