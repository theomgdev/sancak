import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attireOf, attirePriceMul, attireSneak, wearDisguise } from '../src/sim/attire.js';
import { ITEMS, ITEM_IDS } from '../src/data/items.js';

const pick = (type, tier) => ITEM_IDS.find(id => ITEMS[id].type === type && ITEMS[id].tier === tier);
test('clothes decide how strangers read you, and the effects stay small', () => {
  const g = { day: 1, hour: 8, player: { gold: 100 } };
  assert.equal(attireOf(g, { equip: {} }), 'rags');
  assert.equal(attireOf(g, { equip: { body: pick('body', 2), head: pick('head', 1) } }), 'plain');
  const lord = { equip: { body: pick('body', 6), head: pick('head', 6) } };
  assert.equal(attireOf(g, lord), 'noble');
  assert.ok(attirePriceMul(g, lord, true) > 1 && attirePriceMul(g, lord, true) <= 1.06);
  assert.ok(attirePriceMul(g, { equip: {} }, false) >= 0.94);
  assert.ok(attireSneak(g, lord) < 0);
  wearDisguise(g);
  assert.equal(attireOf(g, lord), 'rags');
  assert.equal(g.player.gold, 70);
});
