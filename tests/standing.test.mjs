import { test } from 'node:test';
import assert from 'node:assert';
import { Game } from '../src/sim/game.js';
import { createPlayer, openSlots, wageBreakdown } from '../src/sim/player.js';
import { honorSlot, honorWageFactor, oathTrustNeed, prejudice, banditBoldness, companionsReact, companionLeaves, canPetition, petitionTurn, petitionResult, femaleNotableSlot } from '../src/sim/standing.js';
import { canSellCompany, sellCompany } from '../src/sim/livelihood.js';

function setup(female = false) {
  const g = new Game(41); g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Gezgin', culture: town.culture, x: town.x, y: town.y, gold: 100, female });
  return { g, town, me: g.heroes[g.player.heroId] };
}

test('a known word opens a slot and lowers wages; a broken one does the opposite', () => {
  const { g, me } = setup();
  const n = Object.values(g.settlements).flatMap(s => s.notables || [])[0];
  const base = openSlots(g, n);
  me.traits.honor = 2; assert.strictEqual(honorSlot(g), 1); assert.ok(honorWageFactor(g) < 1); assert.ok(oathTrustNeed(g) < 0);
  me.traits.honor = -2; assert.strictEqual(honorSlot(g), -1); assert.ok(honorWageFactor(g) > 1); assert.strictEqual(oathTrustNeed(g), 30);
  assert.ok(openSlots(g, n) <= base);
  assert.ok(wageBreakdown(g).some(r => r[0].startsWith('Adın')));
});

test('a woman under a banner: doubted by old courts, less in the steppe, quieted by renown', () => {
  const { g } = setup(true);
  assert.ok(prejudice(g, 'empire') > prejudice(g, 'steppe'));
  assert.ok(banditBoldness(g) < 1);
  const before = prejudice(g, 'empire'); g.clans[g.player.clan].renown = 1200;
  assert.ok(prejudice(g, 'empire') < before);
  const fn = { female: true }; assert.strictEqual(femaleNotableSlot(g, fn), 1);
  const m = setup(false); assert.strictEqual(prejudice(m.g, 'empire'), 0); assert.strictEqual(banditBoldness(m.g), 1);
});

test('companions judge deeds by their own traits and walk away when pushed too far', () => {
  const { g } = setup();
  // build a plain wanderer by hand
  const w = Object.values(g.heroes).find(h => h.id !== g.player.heroId);
  Object.assign(w, { wanderer: 'test', clan: g.player.clan, companionOf: g.player.clan, alive: true, relation: 0 });
  w.traits = { ...(w.traits || {}), honor: 2, mercy: 1 };
  g.player.companions.push(w.id); g.clans[g.player.clan].members.push(w.id);
  const r = companionsReact(g, 'robbery');
  assert.strictEqual(r.length, 1); assert.ok(r[0].d < 0);
  w.relation = -38; w.warned = 1; const r2 = companionsReact(g, 'raid'); assert.ok(r2[0].leaves); // warned already: this time they go
  companionLeaves(g, w); assert.ok(!g.player.companions.includes(w.id));
});

test('asking a rich lord: cooldown, a cost in goodwill, gold on success', () => {
  const { g } = setup();
  const lord = Object.values(g.heroes).find(h => h.isLord && g.clans[h.clan]?.leader === h.id && h.id !== g.player.heroId);
  const clan = g.clans[lord.clan]; clan.gold = 10000; lord.relation = 30;
  assert.ok(canPetition(g, lord).ok);
  const t = petitionTurn(g, lord, 'honor', 0); assert.ok(typeof t.win === 'boolean');
  const gold = g.player.gold; const out = petitionResult(g, lord, 3, 'gold');
  assert.ok(out.ok && g.player.gold > gold && lord.relation < 30);
  assert.ok(!canPetition(g, lord).ok, 'not again within the month');
  g.day += 31; assert.ok(canPetition(g, lord).ok);
  const fail = petitionResult(g, lord, 1, 'gold'); assert.ok(!fail.ok);
});

test('selling company: only a grown woman, only in town at night, once a night', () => {
  const { g, town } = setup(true);
  g.hour = 23;
  assert.ok(canSellCompany(g, town));
  const gold = g.player.gold; const r = sellCompany(g, town); assert.ok(r.gold > 0 && g.player.gold > gold);
  assert.ok(sellCompany(g, town).tired);
  const m = setup(false); m.g.hour = 23; assert.ok(!canSellCompany(m.g, m.town));
});
