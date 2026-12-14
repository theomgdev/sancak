import { test } from 'node:test';
import assert from 'node:assert';
import { Game } from '../src/sim/game.js';
import { createPlayer, wanderersIn, hireCompanion } from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { WANDERERS } from '../src/data/flavor.js';
import { TALES } from '../src/data/companions.js';
import { SKILL_IDS } from '../src/data/skills.js';
import * as TL from '../src/sim/tales.js';
import en from '../src/i18n/en.js';

function setup(seed = 4242) {
  const g = new Game(seed); g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Usta', culture: town.culture, x: town.x + 3, y: town.y + 3, gold: 5000 });
  g.parties[g.player.partyId].inSettlement = null;
  return { g, town };
}
// a hired wanderer of the given kind
function hire(g, town, kind) {
  let h = null;
  for (let d = 0; d < 4000 && !h; d += 21) { g.day = d; h = wanderersIn(g, town).find(w => !kind || w.wanderer === kind) || null; }
  if (!h) { h = wanderersIn(g, town)[0]; }
  assert.ok(h, 'a wanderer turns up in the inn');
  if (kind) h.wanderer = kind;
  assert.ok(hireCompanion(g, h));
  return h;
}

test('forty wanderers, each with a wish whose text is whole and translated', () => {
  assert.equal(WANDERERS.length, 40);
  assert.equal(new Set(WANDERERS.map(w => w.id)).size, 40);
  const kinds = new Set(['town', 'village', 'castle', 'hideout']);
  for (const w of WANDERERS) {
    assert.ok(TALES[w.id], 'wish for ' + w.id);
    for (const k of Object.keys(w.skills)) assert.ok(SKILL_IDS.includes(k), w.id + ' skill ' + k);
    assert.ok(en[w.text] && en[w.hire] && en[w.title], 'english for ' + w.id);
    const T = TALES[w.id];
    assert.ok(kinds.has(T.place));
    assert.equal(T.choices.length, 3);
    for (const s of [T.short, T.ask, T.arrive, ...T.choices.flatMap(o => [o.label, o.after])]) assert.ok(en[s], 'english: ' + s.slice(0, 50));
    for (const o of T.choices) {
      for (const k of Object.keys(o.fx.cskill || {})) assert.ok(SKILL_IDS.includes(k));
      for (const k of Object.keys(o.fx.pskill || {})) assert.ok(SKILL_IDS.includes(k));
      if (o.fx.title) assert.ok(en[o.fx.title]);
      if (o.fx.gold < 0) assert.equal(o.fx.needGold, -o.fx.gold, w.id + ' cost is checked');
    }
  }
});

test('a wish comes up after some weeks, one at a time, and fades if never answered', () => {
  const { g, town } = setup();
  const a = hire(g, town, 'healer'), b = hire(g, town, 'bard');
  const d0 = g.day;
  TL.taleDay(g);
  assert.ok(!a.tale && !b.tale, 'not on the first day');
  for (let i = 1; i <= 30 && !TL.liveTale(g); i++) { g.day = d0 + i; TL.taleDay(g); }
  const h = TL.liveTale(g); assert.ok(h, 'one of them speaks up');
  assert.equal(h.tale.stage, 'ask');
  const s = g.settlements[h.tale.place]; assert.equal(s.kind, TALES[h.wanderer].place);
  assert.ok(g.notices.some(n => n.ref?.type === 'tale' && n.ref.id === h.id));
  const other = h === a ? b : a;
  for (let i = 0; i < 5; i++) { g.day++; TL.taleDay(g); }
  assert.ok(!other.tale, 'never two at once');
  const rel = h.relation;
  g.day = h.tale.day + 13; TL.taleDay(g);
  assert.equal(h.tale.stage, 'faded'); assert.ok(h.relation < rel);
});

test('a promise kept: the ending changes the companion, the purse and the name; a save keeps it', () => {
  const { g, town } = setup();
  const h = hire(g, town, 'healer');
  h.joinedDay = g.day - 40; TL.taleDay(g);
  assert.equal(h.tale?.stage, 'ask');
  assert.ok(TL.acceptTale(g, h)); assert.equal(h.tale.stage, 'go');
  const s = g.settlements[h.tale.place];
  const here = TL.taleHere(g, s); assert.equal(here.length, 1); assert.ok(here[0].present);
  const g2 = deserialize(serialize(g)); assert.equal(g2.heroes[h.id].tale.stage, 'go');
  const gold = g.player.gold, rel = h.relation, med = h.skills.medicine;
  const r = TL.resolveTale(g, h, 0);
  assert.ok(r); assert.equal(g.player.gold, gold - 250); assert.ok(h.relation > rel);
  assert.equal(h.title, 'Şifahane Kuran Hekim'); assert.equal(h.tale.stage, 'done');
  // the teaching ending would have raised their medicine; check that the second ending raises skills on a fresh game
  const { g: g3, town: t3 } = setup(4243); const h3 = hire(g3, t3, 'healer');
  h3.joinedDay = g3.day - 40; TL.taleDay(g3); TL.acceptTale(g3, h3);
  const m3 = h3.skills.medicine; const r3 = TL.resolveTale(g3, h3, 1);
  assert.equal(r3.hours, 72); assert.ok(h3.skills.medicine > m3);
  assert.ok(med >= 0);
});

test('a farewell ending lets them go; a costly ending waits for the gold; a broken promise stings', () => {
  const { g, town } = setup();
  const h = hire(g, town, 'deserter');
  h.joinedDay = g.day - 40; TL.taleDay(g); TL.acceptTale(g, h);
  g.player.gold = 10;
  assert.equal(TL.resolveTale(g, h, 1), null, 'cannot pay 300 with 10');
  const r = TL.resolveTale(g, h, 2);
  assert.ok(r.leave); assert.ok(!g.player.companions.includes(h.id)); assert.equal(h.companionOf, null);
  assert.equal(g.player.gold, 210);
  g.player.gold = 5000; const k = hire(g, town, 'bard');
  k.joinedDay = g.day - 40; g.player.taleNext = 0; TL.taleDay(g); TL.acceptTale(g, k);
  const rel = k.relation; g.day = k.tale.until + 1; TL.taleDay(g);
  assert.equal(k.tale.stage, 'broken'); assert.ok(k.relation <= rel - 10);
});
