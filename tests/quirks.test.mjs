import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quirkOf, canChat, canGift, chatAbout, giveQuirkGift } from '../src/sim/quirks.js';
import { QUIRKS } from '../src/data/quirks.js';
import { GOODS } from '../src/data/goods.js';
import en from '../src/i18n/en.js';

test('quirks are translated and prize real goods', () => {
  for (const q of QUIRKS) { assert.ok(GOODS[q.good], q.id); for (const k of ['name', 'desc', 'topic', 'ok', 'meh']) assert.ok(en[q[k]], q.id + k); }
});
test('every lord has a pastime, the same every time; talk and gifts wait their turn', () => {
  const lords = Array.from({ length: 60 }, (_, i) => ({ id: 'h' + i, isLord: true, skills: {} }));
  const kinds = new Set(lords.map(h => quirkOf(h).id));
  assert.ok(kinds.size >= 10);
  assert.equal(quirkOf(lords[3]).id, quirkOf({ ...lords[3] }).id);
  assert.equal(quirkOf({ id: 'p', isLord: true, isPlayer: true }), null);
  const h = lords[0], q = quirkOf(h), g = { day: 10, player: { inventory: { goods: { [q.good]: 1 } } } };
  assert.ok(canChat(g, h));
  const expert = chatAbout(g, h, { skills: { [q.skill]: 120 } }, 0);
  assert.ok(expert.ok && expert.rel === 3);
  assert.ok(!canChat(g, h)); g.day += 5; assert.ok(canChat(g, h));
  assert.ok(canGift(g, h)); giveQuirkGift(g, h);
  assert.ok(!canGift(g, h)); assert.equal(g.player.inventory.goods[q.good], undefined);
});
