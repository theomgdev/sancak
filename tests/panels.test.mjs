// Run: node --test tests/panels.test.mjs
// Builds every panel on a fake DOM, in Turkish and English, on a fresh campaign and on one that has been
// saved and loaded with older data, then clicks each tab and builds each tooltip.
import { fakeEvent } from './helpers/fake-dom.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { Game } = await import('../src/sim/game.js');
const { Sim } = await import('../src/sim/sim.js');
const P = await import('../src/sim/player.js');
const { serialize, deserialize } = await import('../src/sim/save.js');
const { ITEMS } = await import('../src/data/items.js');
const { makeGenes } = await import('../src/gfx/portrait.js');
const { setLang } = await import('../src/i18n/index.js');
const { RNG } = await import('../src/core/rng.js');
const UI = await import('../src/ui/ui.js');
const { openCharacter, traitLabel, TRAIT_IDS } = await import('../src/ui/character.js');
const { openInventory } = await import('../src/ui/inventory.js');
const { openParty, openRecruit } = await import('../src/ui/party.js');
const { openClan, openKingdom, openChronicle } = await import('../src/ui/realm.js');
const { openArmy } = await import('../src/ui/army.js');
const { openQuests } = await import('../src/ui/quests.js');
const { openEncyclopedia } = await import('../src/ui/encyclopedia.js');
const { openTrade } = await import('../src/ui/trade.js');
const { openWorkshops, openCaravanserai } = await import('../src/ui/commerce.js');
const { openFief } = await import('../src/ui/fief.js');
const { openSmithy } = await import('../src/ui/smithy.js');

const errors = [];
const realError = console.error;
console.error = (...a) => { errors.push(a.map(x => x?.stack || String(x)).join(' ')); };
test.after(() => { console.error = realError; });

function campaign() {
  const g = new Game(4242); g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  P.createPlayer(g, { name: 'Gezgin', culture: town.culture, x: town.x, y: town.y, gold: 90000, genes: makeGenes(new RNG(1), { culture: town.culture }), kit: Object.keys(ITEMS).slice(0, 8) });
  const sim = new Sim(g); for (let i = 0; i < 48; i++) sim.advance(1);
  for (const id of Object.keys(ITEMS).filter((_, i) => i % 11 === 0)) P.addItem(g, id);
  const hero = g.heroes[g.player.heroId];
  hero.traits = { honor: 2, mercy: -2, valor: 1, generosity: -1, calculating: 0 }; // every wording of a trait
  hero.unspentAttr = 1; hero.unspentFocus = 2;
  g.setOwner(town, g.clans[g.player.clan]);
  return { g, sim, town };
}
// an old save: items that no longer exist, and fields that had not been invented yet
function legacy() {
  const { g, town } = campaign();
  const o = JSON.parse(serialize(g));
  const h = o.heroes[o.player.heroId];
  h.equip.head = 'gone_helmet'; h.equip.w0 = 'gone_sword'; delete h.perks; delete h.traitXp;
  o.player.inventory.items.push({ id: 'gone_item', count: 2 });
  for (const k of ['chiefs', 'notices']) delete o[k];
  for (const k of ['shops', 'wanderers', 'ledger', 'workshops', 'caravans']) delete o.player[k];
  o.player.shops = {};
  const g2 = deserialize(JSON.stringify(o));
  return { g: g2, sim: new Sim(g2), town: g2.settlements[town.id] };
}

const tick = () => new Promise(r => setTimeout(r, 0));
const all = () => document.body.querySelectorAll('*');
function poke(where) {
  for (const n of all()) {
    if (/\bNaN\b/.test(n.textContent || '')) errors.push(where + ' displays NaN');
    if (!n._tip) continue;
    try { const v = typeof n._tip === 'function' ? n._tip() : n._tip; assert.notEqual(v, undefined); }
    catch (e) { errors.push(`${where} tooltip: ${e.stack}`); }
  }
}
async function show(where, open) {
  try { await open(); await tick(); } catch (e) { errors.push(`${where}: ${e.stack}`); }
  assert.ok(document.body.querySelector('.sk-panel'), `${where}: no panel opened`);
  poke(where);
  // every tab, including those of nested tab bars; the panel is rebuilt by some, so look them up again each time
  for (let i = 0; i < document.body.querySelectorAll('.sk-tab').length; i++) {
    const b = document.body.querySelectorAll('.sk-tab')[i];
    try { b.click(); await tick(); } catch (e) { errors.push(`${where} tab ${b.textContent}: ${e.stack}`); }
    poke(`${where} tab ${b.textContent}`);
  }
  // every equipment slot and filter
  for (let i = 0; i < document.body.querySelectorAll('.skch-slot').length; i++) document.body.querySelectorAll('.skch-slot')[i].click();
  UI.closeAllPanels();
  for (const n of document.body.querySelectorAll('.sk-panel')) n.remove();
}

for (const [label, make] of [['new campaign', campaign], ['old save', legacy]]) {
  for (const lang of ['tr', 'en']) {
    test(`every panel builds: ${label}, ${lang}`, async () => {
      setLang(lang); errors.length = 0;
      const { g, sim, town } = make();
      const ctx = { g, sim, refresh() {}, map: null, audio: { sfx() {}, music() {} }, heroPortrait: () => document.createElement('canvas'), openCharacter: id => openCharacter(ctx, id), openEncyclopedia: r => openEncyclopedia(ctx, r) };
      const lord = Object.values(g.heroes).find(h => h.isLord && h.id !== g.player.heroId && h.alive !== false);
      const castle = Object.values(g.settlements).find(s => s.kind === 'castle');
      g.setOwner(castle, g.clans[g.player.clan]);
      await show('character', () => openCharacter(ctx));
      await show('character (a lord)', () => openCharacter(ctx, lord.id));
      await show('inventory', () => openInventory(ctx));
      await show('party', () => openParty(ctx));
      await show('recruit', () => openRecruit(ctx, town));
      await show('trade', () => openTrade(ctx, town));
      await show('clan', () => openClan(ctx));
      await show('kingdom', () => openKingdom(ctx));
      await show('chronicle', () => openChronicle(ctx));
      await show('army', () => openArmy(ctx));
      await show('quests', () => openQuests(ctx));
      await show('codex', () => openEncyclopedia(ctx));
      await show('codex hero', () => openEncyclopedia(ctx, { type: 'hero', id: lord.id }));
      await show('codex settlement', () => openEncyclopedia(ctx, { type: 'settlement', id: town.id }));
      await show('workshops', () => openWorkshops(ctx, town));
      await show('caravanserai', () => openCaravanserai(ctx, town));
      await show('fief', () => openFief(ctx, castle));
      await show('smithy', () => openSmithy(ctx, town));
      assert.deepEqual(errors, []);
    });
  }
}

test('trait names read at every strength', () => {
  for (const lang of ['tr', 'en']) {
    setLang(lang);
    for (const t of TRAIT_IDS) for (let v = -2; v <= 2; v++) assert.equal(typeof traitLabel(t, v), 'string');
  }
  setLang('tr');
});

test('a choice gives back the value it was given, also when that is null', async () => {
  const pick = async (options, i) => {
    const got = UI.choice('Soru', 'metin', options);
    const sheets = document.body.querySelectorAll('.sk-choice__opts'); // the newest one; an older sheet may still be fading out
    sheets[sheets.length - 1].querySelectorAll('button')[i].click();
    return got;
  };
  assert.equal(await pick([{ label: 'a', value: 'x' }, { label: 'Vazgeç', value: null }], 1), null);
  assert.equal(await pick([{ label: 'a', value: 0 }], 0), 0);
  assert.equal(await pick([{ label: 'a' }, { label: 'b' }], 1), 1, 'without a value the index comes back');
});

test('the gear tab says how you are seen', async () => {
  setLang('tr');
  const { g, sim } = campaign();
  openCharacter({ g, sim }, null);
  [...document.body.querySelectorAll('.sk-tab')][2].click();
  assert.ok(document.body.querySelector('.skinv-seen'), 'attire line');
  assert.equal(document.body.querySelectorAll('.skch-slot').length, P.SLOTS.length);
  UI.closeAllPanels();
});

test('inspecting and filtering never trades or leaves controls for a hidden good', () => {
  setLang('tr');
  const { g, sim, town } = campaign();
  const initial = g.player.gold;
  const panel = openTrade({ g, sim, refresh() {} }, town);
  try {
    panel.body.querySelector('.sk-tab').click();
    const goods = panel.body.querySelector('.tr-goods');
    const inspect = goods.querySelectorAll('.theirs .tr-inspect');
    assert.ok(inspect.length >= 2);
    inspect[1].click();
    assert.equal(inspect[1].getAttribute('aria-pressed'), 'true');
    const search = goods.querySelector('.tr-search');
    search.value = 'qqqxq';
    search.dispatchEvent(fakeEvent('input'));
    assert.ok(goods.querySelector('.tr-bench__empty'));
    assert.equal(goods.querySelector('.tr-bench button'), null);
    search.value = '';
    search.dispatchEvent(fakeEvent('input'));
    assert.ok(goods.querySelector('.tr-row.sel'));
    assert.ok(goods.querySelector('.tr-slider'));
    assert.equal(g.player.gold, initial);
  } finally {
    UI.closeAllPanels();
  }
});
