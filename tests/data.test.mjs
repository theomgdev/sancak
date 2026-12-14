// Schema & integrity tests for src/data/*. Run: node --test tests/data.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RNG } from '../src/core/rng.js';
import { CULTURE_IDS } from '../src/data/cultures.js';
import { BIOMES } from '../src/world/worldgen.js';
import { ITEMS, ITEM_TYPES, itemPower, shopStock, horseStock, CRAFT_PARTS, CRAFT_PART_INDEX, craftWeapon, validateCraft, craftCost, MATERIALS, MATERIAL_RECIPES, smeltYield } from '../src/data/items.js';
import { TROOPS, TROOP_CLASSES, troopTree, recruitsFor, troopPower, BANDIT_TYPES, MERCENARY_IDS, MILITIA, CARAVAN, PEASANTS, upgradeSources } from '../src/data/troops.js';
import { GOODS, VILLAGE_TYPES, WORKSHOPS, TOWN_CONSUMPTION, priceFor, pickVillageType, villageTypesForBiome } from '../src/data/goods.js';
import { ATTRIBUTES, SKILLS, EFFECT_KEYS, PERK_INDEX, xpForLevel, levelForXp, learningRate, learningLimit, characterLevelXp, characterLevelFromXp, sumPerkEffects } from '../src/data/skills.js';
import * as F from '../src/data/flavor.js';

const ATTR_IDS = new Set(ATTRIBUTES.map(a => a.id));
const SKILL_IDS = new Set(SKILLS.map(s => s.id));
const WAGE = [0, 1, 2, 3, 5, 8, 12];

// ------------------------------------------------------------------ ITEMS
test('items: schema', () => {
  const ids = Object.keys(ITEMS);
  assert.ok(ids.length >= 170, `expected ~180 items, got ${ids.length}`);
  for (const id of ids) {
    const it = ITEMS[id];
    assert.equal(it.id, id);
    assert.ok(ITEM_TYPES.includes(it.type), `${id} type ${it.type}`);
    assert.ok(it.culture === null || CULTURE_IDS.includes(it.culture), `${id} culture`);
    assert.ok(Number.isInteger(it.tier) && it.tier >= 0 && it.tier <= 6, `${id} tier`);
    assert.ok(Number.isInteger(it.price) && it.price > 0, `${id} price`);
    assert.ok(it.weight >= 0, `${id} weight`);
    assert.ok(it.name && it.desc, `${id} text`);
    assert.ok(itemPower(it) > 0, `${id} power`);
  }
  for (const t of ITEM_TYPES) assert.ok(ids.some(id => ITEMS[id].type === t), `no item of type ${t}`);
});

test('items: prices rise with tier within a type (on average)', () => {
  for (const t of ITEM_TYPES) {
    const byTier = {};
    for (const it of Object.values(ITEMS).filter(i => i.type === t)) (byTier[it.tier] ||= []).push(it.price);
    const tiers = Object.keys(byTier).map(Number).sort((a, b) => a - b);
    const avg = tiers.map(k => byTier[k].reduce((a, b) => a + b, 0) / byTier[k].length);
    for (let i = 1; i < avg.length; i++) assert.ok(avg[i] > avg[i - 1], `${t} price not rising at tier ${tiers[i]}`);
  }
});

test('items: shop stock deterministic and valid', () => {
  for (const c of CULTURE_IDS) {
    const a = shopStock(new RNG(42), c, 4000), b = shopStock(new RNG(42), c, 4000);
    assert.deepEqual(a, b);
    assert.ok(a.length >= 10);
    for (const id of a) assert.ok(ITEMS[id] && !['horse', 'harness'].includes(ITEMS[id].type));
    const poor = shopStock(new RNG(1), c, 500);
    assert.ok(poor.every(id => ITEMS[id].tier <= 2), 'poor town sells high tier');
    const h = horseStock(new RNG(3), c, 5000);
    assert.ok(h.length > 0 && h.every(id => ['horse', 'harness'].includes(ITEMS[id].type)));
  }
});

test('items: crafting', () => {
  for (const slot in CRAFT_PARTS) for (const p of CRAFT_PARTS[slot]) {
    assert.ok(MATERIALS[p.material], `${p.id} material`);
    for (const m in p.cost) assert.ok(MATERIALS[m], `${p.id} cost material ${m}`);
  }
  for (const r of MATERIAL_RECIPES) for (const x of [...r.inputs, ...r.outputs]) assert.ok(MATERIALS[x.mat], `${r.id} ${x.mat}`);
  const sword = craftWeapon({ blade: 'blade_straight_steel', guard: 'guard_bar_steel', grip: 'grip_short', pommel: 'pommel_round_steel' });
  assert.equal(sword.type, '1h'); assert.ok(sword.stats.swing > 0 && sword.price > 0);
  const great = craftWeapon(['blade_long_fine_steel', 'guard_basket_fine_steel', 'grip_long']);
  assert.equal(great.type, '2h');
  const spear = craftWeapon(['head_leaf_hare_steel', 'pole_long']);
  assert.equal(spear.type, 'polearm'); assert.ok(spear.stats.reach > 200);
  const axe = craftWeapon(['head_bearded_steel', 'haft_short']);
  assert.equal(axe.type, '1h');
  assert.equal(craftWeapon(['head_leaf_steel', 'grip_short']), null);
  assert.ok(validateCraft(['blade_straight_steel', 'pole']));
  assert.ok(craftCost(['head_leaf_steel', 'pole']).materials.steel === 1);
  // determinism + quality ordering
  assert.equal(craftWeapon(['head_star_steel', 'haft_long']).id, craftWeapon(['head_star_steel', 'haft_long']).id);
  assert.ok(craftWeapon(['head_star_steel', 'haft_long'], { quality: 'masterwork' }).stats.swing > craftWeapon(['head_star_steel', 'haft_long']).stats.swing);
  assert.ok(smeltYield('khan_saber').length > 0);
  assert.ok(Object.keys(CRAFT_PART_INDEX).length > 50);
});

// ------------------------------------------------------------------ TROOPS
test('troops: schema & upgrade graph', () => {
  for (const [id, t] of Object.entries(TROOPS)) {
    assert.equal(t.id, id);
    assert.ok(t.tier >= 1 && t.tier <= 6, `${id} tier`);
    assert.ok(TROOP_CLASSES.includes(t.cls), `${id} cls`);
    assert.equal(typeof t.mounted, 'boolean');
    for (const k of ['hp', 'atk', 'def', 'spd']) assert.ok(t[k] > 0, `${id} ${k}`);
    assert.ok(t.rng >= 0);
    if (['arc', 'xbow', 'harc', 'skirm'].includes(t.cls)) assert.ok(t.rng > 0, `${id} ranged troop without rng`);
    assert.ok(t.wage >= 1);
    if (t.faction !== 'mercenary') assert.equal(t.wage, Math.max(1, Math.round(WAGE[t.tier] * (t.mounted ? 1.4 : 1))), `${id} wage`);
    assert.ok(t.name && t.desc, `${id} text`);
    assert.ok(t.gear.length >= 2, `${id} gear`);
    for (const g of t.gear) assert.ok(ITEMS[g], `${id} gear ${g} missing`);
    if (t.mounted) assert.ok(t.gear.some(g => ITEMS[g].type === 'horse'), `${id} mounted without horse`);
    for (const u of t.upgrades) {
      assert.ok(TROOPS[u], `${id} -> missing ${u}`);
      assert.ok(TROOPS[u].tier > t.tier, `${id} -> ${u} tier not increasing`);
      if (TROOPS[u].mounted && !t.mounted) assert.ok(TROOPS[u].requiresHorse, `${u} should require horse`);
    }
    if (t.upgrades.length) assert.ok(t.upgradeCost > 0 && t.xpToUpgrade > 0, `${id} upgrade cost`);
    assert.ok(troopPower(t) > 0);
  }
  // higher tiers stronger on average
  const avg = T => { const l = Object.values(TROOPS).filter(t => t.tier === T); return l.reduce((a, t) => a + troopPower(t), 0) / l.length; };
  for (let T = 2; T <= 6; T++) assert.ok(avg(T) > avg(T - 1), `tier ${T} not stronger`);
});

test('troops: every culture has a full tree and noble line', () => {
  for (const c of CULTURE_IDS) {
    const tr = troopTree(c);
    assert.ok(tr.root && TROOPS[tr.root].tier === 1, `${c} root`);
    assert.ok(TROOPS[tr.root].upgrades.length >= 2, `${c} root must branch`);
    assert.ok(tr.main.length >= 10, `${c} main tree size ${tr.main.length}`);
    assert.ok(Math.max(...tr.main.map(id => TROOPS[id].tier)) >= 5, `${c} main tree reaches tier 5`);
    assert.ok(tr.nobleRoot && TROOPS[tr.nobleRoot].tier === 2 && TROOPS[tr.nobleRoot].noble, `${c} noble root`);
    assert.ok(tr.noble.length >= 4, `${c} noble line size`);
    assert.ok(tr.noble.some(id => TROOPS[id].tier === 6), `${c} noble line reaches tier 6`);
    // every troop of the tree reachable from its root
    const seen = new Set(), stack = [tr.root, tr.nobleRoot];
    while (stack.length) { const id = stack.pop(); if (seen.has(id)) continue; seen.add(id); stack.push(...TROOPS[id].upgrades); }
    for (const id of tr.ids) assert.ok(seen.has(id), `${id} unreachable`);
    // culture identity: at least one culture item in elite gear
    const elite = tr.main.filter(id => TROOPS[id].tier >= 4);
    assert.ok(elite.every(id => TROOPS[id].gear.some(g => ITEMS[g].culture === c)), `${c} elites lack culture gear`);
    assert.deepEqual(recruitsFor(c), [tr.root]);
    assert.deepEqual(recruitsFor(c, true), [tr.nobleRoot]);
  }
  assert.ok(TROOPS.steppe_harc3.cls === 'harc' && TROOPS.west_noble5.cls === 'hcav' && TROOPS.desert_camel4.gear.some(g => ITEMS[g].kind === 'camel'));
  assert.ok(upgradeSources('steppe_archer2').includes('steppe_recruit'));
});

test('troops: generic groups', () => {
  const biomeIds = new Set(Object.keys(BIOMES));
  assert.equal(BANDIT_TYPES.length, 6);
  for (const b of BANDIT_TYPES) {
    for (const id of [...b.troops, b.boss]) assert.ok(TROOPS[id] && TROOPS[id].faction === 'bandit', `${b.id} ${id}`);
    for (const bi of b.biomes) assert.ok(biomeIds.has(bi), `${b.id} biome ${bi}`);
  }
  assert.ok(MERCENARY_IDS.length >= 4 && MERCENARY_IDS.length <= 8);
  for (const id of [...Object.values(MILITIA), ...Object.values(CARAVAN), ...PEASANTS]) assert.ok(TROOPS[id], id);
});

// ------------------------------------------------------------------ GOODS
test('goods: schema, villages, workshops, prices', () => {
  const ids = Object.keys(GOODS);
  assert.ok(ids.length >= 24);
  for (const id of ids) {
    const g = GOODS[id];
    assert.equal(g.id, id);
    assert.ok(['food', 'raw', 'processed', 'luxury', 'animal'].includes(g.category));
    assert.ok(g.basePrice > 0 && g.weight >= 0);
    assert.ok(g.category === 'food' ? g.foodValue > 0 : g.foodValue === 0, `${id} foodValue`);
    assert.ok(TOWN_CONSUMPTION[id] > 0, `${id} has no town consumption`);
  }
  for (const k in TOWN_CONSUMPTION) assert.ok(GOODS[k], `consumption of unknown ${k}`);
  const biomeIds = new Set(Object.keys(BIOMES));
  for (const v of VILLAGE_TYPES) {
    assert.ok(v.produces.length && v.produces.every(p => GOODS[p.good] && p.rate > 0), v.id);
    assert.ok(v.biomes.length && v.biomes.every(b => biomeIds.has(b)), `${v.id} biomes`);
    assert.ok(v.hearthBonus > 0);
  }
  for (const b of Object.keys(BIOMES)) if (b !== 'sea') assert.ok(villageTypesForBiome(b).length > 0);
  assert.ok(pickVillageType(new RNG(5), 'oasis', 'desert'));
  for (const w of WORKSHOPS) {
    for (const x of [...w.inputs, ...w.outputs]) assert.ok(GOODS[x.good] && x.n > 0, `${w.id} ${x.good}`);
    const inV = w.inputs.reduce((a, x) => a + GOODS[x.good].basePrice * x.n, 0);
    const outV = w.outputs.reduce((a, x) => a + GOODS[x.good].basePrice * x.n, 0);
    assert.ok(outV > inV, `${w.id} unprofitable`);
    assert.ok(w.cost > 0 && w.name && w.desc);
  }
  // every non-animal raw/food good produced somewhere
  const produced = new Set(VILLAGE_TYPES.flatMap(v => v.produces.map(p => p.good)));
  for (const id of ids) if (['raw', 'food'].includes(GOODS[id].category)) assert.ok(produced.has(id), `${id} never produced`);
  for (const id of ids) {
    const base = GOODS[id].basePrice;
    const scarce = priceFor(id, 0, 100, 3000), normal = priceFor(id, 20, 20, 3000), glut = priceFor(id, 1000, 5, 3000);
    assert.ok(scarce > normal && normal > glut, `${id} price curve`);
    assert.ok(scarce <= Math.ceil(base * 4) && glut >= Math.floor(base * 0.3), `${id} clamp`);
  }
});

// ------------------------------------------------------------------ SKILLS
test('skills: attributes, perks, curves', () => {
  assert.equal(ATTRIBUTES.length, 6);
  assert.equal(SKILLS.length, 18);
  for (const id of ['oneHanded', 'twoHanded', 'polearm', 'bow', 'crossbow', 'throwing', 'riding', 'athletics', 'smithing', 'scouting', 'tactics', 'roguery', 'charm', 'leadership', 'trade', 'steward', 'medicine', 'engineering']) assert.ok(SKILL_IDS.has(id), id);
  const perkIds = new Set();
  for (const s of SKILLS) {
    assert.ok(ATTR_IDS.has(s.attr), `${s.id} attr`);
    assert.ok(s.name && s.desc);
    assert.ok(s.perks.length >= 6 && s.perks.length <= 11, `${s.id} perk count`);
    let last = 0;
    for (const p of s.perks) {
      assert.ok(p.level > last && p.level % 25 === 0 && p.level <= 275, `${s.id} perk level ${p.level}`);
      last = p.level;
      for (const side of ['a', 'b']) {
        const k = p[side];
        assert.ok(!perkIds.has(k.id)); perkIds.add(k.id);
        assert.ok(k.name && k.desc, k.id);
        assert.ok(EFFECT_KEYS.includes(k.effect.key), `${k.id} key ${k.effect.key}`);
        assert.ok(typeof k.effect.value === 'number' && k.effect.value !== 0);
        if (k.effect.key === 'battlePowerCls') assert.ok(TROOP_CLASSES.includes(k.effect.cls), `${k.id} cls`);
      }
    }
  }
  assert.equal(Object.keys(PERK_INDEX).length, perkIds.size);
  const eff = sumPerkEffects(['leadership_25_b', 'leadership_100_a', 'oneHanded_25_a']);
  assert.equal(eff.partySize, 13); assert.equal(eff['battlePowerCls:inf'], 0.03);
  for (let L = 1; L <= 300; L++) assert.ok(xpForLevel(L) > xpForLevel(L - 1));
  assert.equal(levelForXp(xpForLevel(120)), 120);
  for (let L = 2; L <= 62; L++) assert.ok(characterLevelXp(L) > characterLevelXp(L - 1));
  assert.equal(characterLevelXp(1), 0); assert.equal(characterLevelFromXp(characterLevelXp(17)), 17);
  assert.ok(learningRate(5, 3, 10) > learningRate(2, 0, 10));
  assert.ok(learningRate(5, 3, 10) > learningRate(5, 3, learningLimit(5, 3) - 5));
  assert.equal(learningRate(2, 0, learningLimit(2, 0) + 30), 0);
});

// ------------------------------------------------------------------ FLAVOR
function walkStrings(o, cb, path = '') {
  if (typeof o === 'string') return cb(o, path);
  if (Array.isArray(o)) return o.forEach((x, i) => walkStrings(x, cb, path + '[' + i + ']'));
  if (o && typeof o === 'object') for (const k in o) walkStrings(o[k], cb, path + '.' + k);
}

test('flavor: templates & pools', () => {
  assert.equal(F.fill('{town|e} git, {lord|i} gör.', { town: 'Karakent', lord: 'Arda' }), "Karakent'e git, Arda'yı gör.");
  assert.equal(F.suffix('Sivas', 'den'), "Sivas'tan");
  assert.equal(F.fill('{a} {b}', { a: 1 }), '1 {b}');
  const pools = { RUMORS: F.RUMORS, NOTABLE_PERSONALITIES: F.NOTABLE_PERSONALITIES, LORD_GREETINGS: F.LORD_GREETINGS, QUESTS: F.QUESTS, BARD_SONGS: F.BARD_SONGS, TOURNAMENT_LINES: F.TOURNAMENT_LINES, BATTLE_LINES: F.BATTLE_LINES, SETTLEMENT_DESC: F.SETTLEMENT_DESC, BACKGROUNDS: F.BACKGROUNDS, WANDERERS: F.WANDERERS };
  for (const [name, pool] of Object.entries(pools)) walkStrings(pool, (s, p) => {
    const opens = (s.match(/\{/g) || []).length, closes = (s.match(/\}/g) || []).length;
    assert.equal(opens, closes, `${name}${p} unbalanced braces`);
    for (const m of s.matchAll(/\{([^}]*)\}/g)) assert.match(m[1], /^\w+(\|~?\w+)?$/, `${name}${p} bad placeholder {${m[1]}}`);
  });
  assert.ok(F.RUMORS.length >= 25);
  assert.equal(F.QUEST_KINDS.length, 13);
  for (const k of F.QUEST_KINDS) for (const f of ['title', 'desc', 'success', 'fail']) assert.ok(F.QUESTS[k][f].length > 0, `${k}.${f}`);
  for (const b of F.RELATION_BANDS) for (const t of F.LORD_TRAITS) assert.ok(F.LORD_GREETINGS[b.id][t.id].length >= 2, `${b.id}/${t.id}`);
  assert.equal(F.relationBand(-50), 'hostile'); assert.equal(F.relationBand(0), 'neutral'); assert.equal(F.relationBand(80), 'close');
  for (const kind of ['town', 'village']) for (const c of CULTURE_IDS) for (const band of ['poor', 'modest', 'rich']) assert.ok(F.SETTLEMENT_DESC[kind][c][band], `${kind}/${c}/${band}`);
  assert.ok(F.describeSettlement('village', 'north', 900, { name: 'Ulfvik' }).startsWith('Ulfvik'));
  // backgrounds
  for (const c of CULTURE_IDS) assert.ok(F.BACKGROUNDS.origin[c], `origin ${c}`);
  const checkBonus = (o, where) => {
    for (const a in o.attrs || {}) assert.ok(ATTR_IDS.has(a), `${where} attr ${a}`);
    for (const s in o.skills || {}) assert.ok(SKILL_IDS.has(s), `${where} skill ${s}`);
  };
  for (const c of CULTURE_IDS) checkBonus(F.BACKGROUNDS.origin[c], 'origin ' + c);
  for (const stage of ['childhood', 'youth', 'adulthood', 'calling']) {
    assert.ok(F.BACKGROUNDS[stage].length >= 8 && F.BACKGROUNDS[stage].length <= 12, stage);
    for (const ch of F.BACKGROUNDS[stage]) { assert.ok(ch.id && ch.title && ch.text); checkBonus(ch, stage + '.' + ch.id); for (const c in ch.cultureText || {}) assert.ok(CULTURE_IDS.includes(c)); }
  }
  for (const w of F.WANDERERS) { checkBonus(w, 'wanderer ' + w.id); assert.ok(TROOP_CLASSES.includes(w.cls)); assert.ok(w.text.includes('{name}')); for (const c of w.cultures || []) assert.ok(CULTURE_IDS.includes(c)); }
  assert.ok(F.WANDERERS.length >= 12);
  const line = F.pickLine(new RNG(9), F.TOURNAMENT_LINES.open, { town: 'Nurabad', gold: 500 });
  assert.ok(line.length > 10 && !line.includes('{town'));
  assert.ok(F.lordGreeting(new RNG(1), 25, 'honor', { player: 'Toprak', realm: 'Kızıl Hanlığı' }).length > 5);
});
