import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { createPlayer, playerParty } from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { secretsOn, useSecret } from '../src/sim/intrigue.js';
import { SHADOW, shadowTown, shadowInfo, shadowAct, shadowsDay } from '../src/sim/shadows.js';
import { bountyOf } from '../src/sim/bounty.js';

const sim = { price: () => 10 };
const next = (g, days = SHADOW.gap) => {
  for (let i = 0; i < days; i++) { g.day++; shadowsDay(g, sim); }
};
function fixture() {
  const g = new Game(155);
  createPlayer(g, { name: 'Ay', culture: 'steppe', startTroops: 0, gold: 5000, x: 4, y: 9 });
  const s = g.settlements.o = { id: 'o', kind: 'town', x: 4, y: 9, security: 60, owner: 'c',
    name: 'Üsküdar', market: { grain: 10 }, prosperity: 7400 };
  s.notables = ['gang','merchant','artisan'].map(type => ({ id: type, type, name: 'Aras', power: 300, relation: 0 }));
  g.clans.c = { id: 'c', leader: 'lord', kingdom: 'k' };
  g.heroes.lord = { id: 'lord', alive: true, name: 'Ayaz', clan: 'c', relation: 0 };
  g.kingdoms.k = { id: 'k', alive: true, wars: [] };
  return { g, s };
}

test('preview remains pure and access obeys gate checks, custody, cooldown and purse', () => {
  const { g, s } = fixture();
  assert.ok(shadowInfo(g, s).open.share);
  assert.ok(!g.player.shadows);
  g.player.crimes = { k: 43 };
  assert.equal(shadowTown(g), null);
  g.player.gateTry = { o: { ok: true, day: g.day } };
  g.player.gold = 0;
  assert.equal(shadowAct(g, s, 'bread'), false);
  assert.ok(shadowAct(g, s, 'share'));
  assert.equal(shadowAct(g, s, 'share'), false);
  assert.equal(shadowAct(g, s, 'constructor'), false);
  assert.equal(g.player.crimes.k, 51);
  assert.equal(s.notables[0].relation, 4);
  assert.equal(s.notables[1].relation, -4);
  assert.equal(s.security, 58);
  next(g);
  assert.equal(shadowTown(g), null);
  delete g.player.crimes.k;
  g.heroes[g.player.heroId].prisonerOf = 'lord';
  assert.equal(shadowAct(g, s, 'share'), false);
});

test('a named source sends real prices and only one usable secret about a lord across saves', () => {
  let { g, s } = fixture();
  for (const id of ['bread', 'share', 'contact']) { assert.ok(shadowAct(g, s, id)); next(g); }
  g = deserialize(serialize(g));
  const lord = g.heroes.lord;
  assert.equal(g.player.priceMemory.o.prices.grain, 10);
  assert.equal(secretsOn(g, lord).length, 1);
  useSecret(g, secretsOn(g, lord)[0], 'protect');
  assert.equal(lord.relation, 12);
  next(g, 12);
  const last = g.player.priceMemory.o.day;
  next(g, 6);
  assert.equal(g.player.priceMemory.o.day, last);
  assert.equal(shadowAct(g, g.settlements.o, 'contact'), false); // local trust faded
  assert.ok(shadowAct(g, g.settlements.o, 'bread'));
  next(g);
  assert.ok(shadowAct(g, g.settlements.o, 'contact'));
  next(g);
  assert.equal(secretsOn(g, lord).length, 0);
});

test('a seat grants limited dues, draws a real bounty, and fades without local support', () => {
  const { g, s } = fixture();
  assert.equal(shadowAct(g, s, 'seal'), false);
  for (const id of ['share', 'bread', 'share', 'bread', 'share']) { assert.ok(shadowAct(g, s, id)); next(g); }
  assert.ok(shadowAct(g, s, 'seal'));
  assert.equal(shadowInfo(g, s).rank, 3);
  next(g, 6);
  assert.equal(shadowAct(g, s, 'dues'), false);
  next(g, 1);
  const gold = g.player.gold;
  assert.ok(shadowAct(g, s, 'dues'));
  assert.equal(g.player.gold, gold + SHADOW.dues);
  assert.ok(bountyOf(g, 'k') > 0);
  next(g);
  assert.equal(shadowAct(g, s, 'dues'), false);
  assert.ok(shadowAct(g, s, 'peace'));
  playerParty(g).x += 60;
  next(g, 50);
  assert.equal(shadowAct(g, s, 'share'), false);
  assert.equal(g.player.shadows.towns.o.seated, false);
  const chest = g.player.shadows.towns.o.chest;
  shadowsDay(g, sim);
  assert.equal(g.player.shadows.towns.o.chest, chest);
});
