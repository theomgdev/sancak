import './helpers/fake-dom.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BACKGROUNDS } from '../src/data/flavor.js';
import { backgroundTotals, chosenBackground, pickStartingKit, buildCreatorResult } from '../src/ui/creator.js';
import { Game } from '../src/sim/game.js';
import { createPlayer, playerParty } from '../src/sim/player.js';
import { troopCount } from '../src/sim/game.js';
import { ITEMS } from '../src/data/items.js';
import en from '../src/i18n/en.js';

const pick = (a, b, c, d) => chosenBackground('west', { childhood: a, youth: b, adulthood: c, calling: d });

test('every background stage offers 8 to 12 stories, all translated', () => {
  for (const st of ['childhood', 'youth', 'adulthood', 'calling']) {
    assert.ok(BACKGROUNDS[st].length >= 8 && BACKGROUNDS[st].length <= 12, st);
    for (const o of BACKGROUNDS[st]) {
      assert.ok(en[o.title] && en[o.text], o.id);
      if (o.note) assert.ok(en[o.note], o.id + ' note');
      for (const t of Object.values(o.cultureText || {})) assert.ok(en[t], o.id + ' culture');
    }
  }
});
test('the beggar starts poor but skilled; the heir starts rich but untested', () => {
  const beg = backgroundTotals(pick('street', 'gang', 'homeless', 'wanderlust'));
  const heir = backgroundTotals(pick('noble_child', 'scholar', 'heir', 'ambition'));
  const merc = backgroundTotals(pick('herder', 'guard', 'mercenary', 'revenge'));
  assert.ok(beg.gold < 100 && beg.gold >= 0, 'beggar purse ' + beg.gold);
  assert.ok(heir.gold > 3000, 'heir purse');
  assert.equal(beg.troops, 2); assert.equal(heir.troops, 10);
  assert.deepEqual(beg.kit, ['club', 'rags']);
  const sum = t => Object.values(t.skills).reduce((a, b) => a + b, 0) + Object.values(t.attrs).reduce((a, b) => a + b, 0) * 10;
  assert.ok(sum(beg) > sum(merc), 'beggar is compensated with skills');
  const kit = pickStartingKit('west', pick('noble_child', 'squire', 'heir', 'ambition'));
  assert.ok(kit.some(id => ITEMS[id].tier === 2), 'heir wears finer gear');
  assert.deepEqual(pickStartingKit('west', pick('street', 'gang', 'homeless', 'exile')), ['club', 'rags']);
});
test('creator result carries troops, goods and kit into the new game', () => {
  const st = { culture: 'west', female: false, age: 24, name: 'Dilenci', clanName: 'Yol', genes: {}, banner: {}, picks: { childhood: 'foundling', youth: 'gang', adulthood: 'homeless', calling: 'captivity' } };
  const r = buildCreatorResult(st);
  const g = new Game(5); g.ensureRealmsAround(0, 0);
  const h = createPlayer(g, { ...r, x: 0, y: 0 });
  assert.equal(g.player.gold, r.gold);
  assert.equal(troopCount(playerParty(g)), 2);
  assert.equal(g.player.inventory.goods.meat, undefined);
  assert.equal(g.player.inventory.goods.grain, 3);
  assert.equal(h.equip.body, 'rags');
  assert.equal(g.heroes[h.father].alive, false);
  assert.equal(g.heroes[h.mother].alive, false);
});
