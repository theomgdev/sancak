import './helpers/fake-dom.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer } from '../src/sim/player.js';
import { smithState, matCount, addMat } from '../src/ui/smithy.js';
import { GOODS, GOOD_IDS, WORKSHOPS, seasonPriceMul, SEASON_PRICE } from '../src/data/goods.js';
import { ARMOR_PIECES, ARMOR_STYLES, ARMOR_METALS, armorCost, craftArmor, CRAFT_PARTS, MATERIALS, craftWeapon } from '../src/data/items.js';
import en from '../src/i18n/en.js';

function world() { const g = new Game(11); g.ensureRealmsAround(0, 0); createPlayer(g, { name: 'Usta', culture: 'north', x: 0, y: 0 }); return g; }

test('forge materials live in the saddlebags and old stashes move there once', () => {
  const g = world();
  g.player.smith = { mats: { steel: 2, charcoal: 3 }, unlocked: [], stam: {}, stamDay: g.day, made: 0 };
  const before = g.player.inventory.goods.charcoal || 0;
  smithState(g);
  assert.equal(g.player.smith.mats, undefined);
  assert.equal(matCount(g, 'steel'), 2);
  assert.equal(matCount(g, 'charcoal'), before + 3);
  smithState(g); assert.equal(matCount(g, 'steel'), 2, 'not twice');
  addMat(g, 'steel', -2); assert.equal(g.player.inventory.goods.steel, undefined);
  for (const id of Object.keys(MATERIALS)) assert.ok(GOODS[id], 'material is a trade good: ' + id);
});
test('at least 45 goods, all translated, new workshops use real goods, seasons swing prices', () => {
  assert.ok(GOOD_IDS.length >= 45);
  for (const id of GOOD_IDS) assert.ok(en[GOODS[id].name] && en[GOODS[id].desc], id);
  for (const w of WORKSHOPS) { assert.ok(en[w.name] && en[w.desc], w.id); for (const x of [...w.inputs, ...w.outputs]) assert.ok(GOODS[x.good], w.id); }
  for (const id of Object.keys(SEASON_PRICE)) assert.ok(GOODS[id], id);
  assert.ok(seasonPriceMul('grapes', 'autumn') < 0.8 && seasonPriceMul('grapes', 'winter') > 1.3);
  assert.equal(seasonPriceMul('jewelry', 'winter'), 1);
});
test('old markets get the new goods at a sane price, not a famine price', () => {
  const g = world(); const sim = new Sim(g);
  const t = Object.values(g.settlements).find(s => s.kind === 'town');
  delete t.market.glass;
  const pr = sim.price(t, 'glass');
  assert.ok(pr < GOODS.glass.basePrice * 2.2, 'glass ' + pr);
});
test('armour bench: every piece, style and metal makes a sane, translated item', () => {
  for (const p of ARMOR_PIECES) assert.ok(en[p.name]);
  for (const s of ARMOR_STYLES) { assert.ok(en[s.name] && en[s.desc]); }
  for (const p of ARMOR_PIECES) for (const s of ARMOR_STYLES) for (const m of ARMOR_METALS) {
    const it = craftArmor(p.id, s.id, m.mat, { quality: 'normal' });
    assert.ok(it && it.type === p.id && it.stats.armor > 0 && it.stats.armor <= 60, p.id + s.id + m.mat);
    for (const k of Object.keys(armorCost(p.id, s.id, m.mat).materials)) assert.ok(GOODS[k], k);
  }
  const lb = craftArmor('body', 'leather', null), pb = craftArmor('body', 'plate', 'steel');
  assert.ok(pb.stats.armor > lb.stats.armor * 2 && pb.weight > lb.weight);
  for (const slot in CRAFT_PARTS) for (const part of CRAFT_PARTS[slot]) assert.ok(part.name, part.id);
  const w = craftWeapon(['blade_cleaver_steel', 'guard_shell_steel', 'grip_wrapped', 'pommel_pear_steel']);
  assert.ok(w && w.type === '1h' && w.stats.swing > 30);
  const h = craftWeapon(['head_moon_steel', 'haft_mid']);
  assert.ok(h && h.type === '2h');
});
test('crafted names compose into English from their parts', async () => {
  const { setLang, tx } = await import('../src/i18n/index.js');
  setLang('en');
  try {
    assert.equal(tx('Usta İşi Çelik Pul Gövde Zırhı'), 'Masterwork Steel Scale Body Armour');
    assert.equal(tx('Hareli Çelik Satır Ağzı'), 'Patterned Steel Cleaver Blade');
    assert.equal(tx('Demir Uzun Kılıç'), 'Iron Long Sword'.replace('Long Sword', tx('Uzun Kılıç')));
    assert.equal(tx('Ahmet Usta'), 'Ahmet Usta', 'names stay as they are');
  } finally { setLang('tr'); }
});
test('no furnace recipe destroys value at base prices', async () => {
  const { MATERIAL_RECIPES } = await import('../src/data/items.js');
  for (const r of MATERIAL_RECIPES) {
    const v = l => l.reduce((a, x) => a + GOODS[x.mat].basePrice * x.n, 0);
    assert.ok(v(r.outputs) >= v(r.inputs), r.id);
  }
});
