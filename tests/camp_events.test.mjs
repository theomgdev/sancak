import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_CAMP_EVENTS, campFits } from '../src/sim/camp.js';
import en from '../src/i18n/en.js';
import { GOODS } from '../src/data/goods.js';

test('camp events: unique ids, translated, known goods and fields', () => {
  const ids = new Set();
  const FX = new Set(['morale', 'honor', 'mercy', 'generosity', 'valor', 'calculating', 'gold', 'troop', 'relComp', 'sideA', 'sideB', 'xp', 'food', 'rumor', 'skill', 'renown', 'goods', 'wound', 'prisoner', 'recruit', 'lair']);
  for (const e of ALL_CAMP_EVENTS) {
    assert.ok(!ids.has(e.id), e.id); ids.add(e.id);
    for (const s of [e.title, e.text, ...e.choices.flatMap(c => [c.label, c.after])]) if (s) assert.ok(en[s], `${e.id}: ${s.slice(0, 40)}`);
    for (const c of e.choices) for (const k of Object.keys(c.fx)) assert.ok(FX.has(k), `${e.id}: fx ${k}`);
    for (const c of e.choices) for (const id of Object.keys(c.fx.goods || {})) assert.ok(GOODS[id], `${e.id}: good ${id}`);
  }
  assert.ok(ALL_CAMP_EVENTS.length >= 35);
});
test('camp events: conditions filter by place, season and company', () => {
  const e = ALL_CAMP_EVENTS.find(x => x.id === 'marsh_fever');
  assert.equal(campFits(e, { biome: 'marsh' }), true);
  assert.equal(campFits(e, { biome: 'desert' }), false);
  const pr = ALL_CAMP_EVENTS.find(x => x.id === 'prisoner_plea');
  assert.equal(campFits(pr, { prisoners: 0 }), false);
  assert.equal(campFits(pr, { prisoners: 2 }), true);
  // Every place and season has several evenings to draw from.
  for (const biome of ['plains', 'desert', 'marsh', 'snow', 'mountain']) for (const season of ['spring', 'winter'])
    assert.ok(ALL_CAMP_EVENTS.filter(x => campFits(x, { biome, season, troops: 20 })).length >= 12, biome + season);
});
