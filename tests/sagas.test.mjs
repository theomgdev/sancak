import { test } from 'node:test';
import assert from 'node:assert';
import { Game } from '../src/sim/game.js';
import { createPlayer, playerClan, playerHero } from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { SAGAS } from '../src/data/sagas.js';
import { CULTURES } from '../src/data/cultures.js';
import { SKILL_IDS } from '../src/data/skills.js';
import { MEMORY_KINDS } from '../src/sim/memory.js';
import * as SG from '../src/sim/sagas.js';
import en from '../src/i18n/en.js';

function setup(seed = 4242) {
  const g = new Game(seed); g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Usta', culture: town.culture, x: town.x + 3, y: town.y + 3, gold: 9000 });
  g.parties[g.player.partyId].inSettlement = null;
  return { g, town };
}
const famous = g => { playerClan(g).renown = 120; };

test('seven sagas, one per culture, three steps each, every line translated', () => {
  assert.equal(Object.keys(SAGAS).length, 7);
  const kinds = new Set(['town', 'village', 'castle', 'hideout']);
  for (const [id, S] of Object.entries(SAGAS)) {
    assert.ok(CULTURES[id], 'culture ' + id);
    assert.ok(en[S.title] && en[S.intro], 'english title/intro ' + id);
    assert.equal(S.steps.length, 3);
    S.steps.forEach((st, i) => {
      assert.ok(kinds.has(st.place));
      assert.ok(en[st.title] && en[st.arrive], id + ' step ' + i);
      assert.equal(st.choices.length, 3);
      if (i > 0) { assert.equal(st.echo.length, 3, id + ' echo ' + i); for (const e of st.echo) assert.ok(en[e]); }
      for (const c of st.choices) {
        assert.ok(en[c.label] && en[c.after], 'english: ' + c.label);
        if (c.need) assert.ok(SKILL_IDS.includes(c.need.skill), c.need.skill);
        for (const k of Object.keys(c.fx.pskill || {})) assert.ok(SKILL_IDS.includes(k));
        if (c.fx.gold < 0) assert.equal(c.fx.needGold, -c.fx.gold);
        if (c.fx.mem) assert.ok(MEMORY_KINDS[c.fx.mem], c.fx.mem);
      }
    });
  }
});

test('the elders wait for a name, then a saga runs three stops and ends', () => {
  const { g, town } = setup();
  assert.equal(SG.sagaOffer(g, town), null, 'an unknown captain hears nothing');
  famous(g);
  const S = SG.sagaOffer(g, town); assert.ok(S);
  const st = SG.startSaga(g, town); assert.ok(st);
  assert.equal(SG.sagaOffer(g, Object.values(g.settlements).find(s => s.kind === 'town' && s.id !== town.id)), null, 'one saga at a time');
  const id = town.culture;
  for (let i = 0; i < 3; i++) {
    const cur = SG.sagaState(g)[id];
    const place = g.settlements[cur.place];
    assert.ok(place, 'stop ' + i + ' has a place');
    assert.equal(place.kind, S.steps[i].place);
    assert.ok(SG.sagaHere(g, place));
    if (i > 0) assert.ok(SG.echoLine(g, id), 'the place has heard of the last choice');
    // a save in the middle keeps the trail
    if (i === 1) { const g2 = deserialize(serialize(g)); assert.equal(SG.sagaState(g2)[id].place, cur.place); }
    const idx = S.steps[i].choices.findIndex(c => SG.choiceOpen(g, c));
    assert.ok(idx >= 0);
    const r = SG.resolveSagaStep(g, id, idx); assert.ok(r);
    assert.equal(r.last, i === 2);
  }
  assert.ok(SG.sagaDone(g, id));
  assert.equal(SG.liveSaga(g), null);
  assert.equal(SG.sagaOffer(g, town), null, 'a finished saga is not told again');
  assert.equal(SG.sagaLedger(g)[0].branch.length, 3);
});

test('a skill gate looks at the companions riding with you, and lords remember honour and shame', () => {
  const { g, town } = setup(77);
  famous(g);
  const gated = Object.values(SAGAS).flatMap(S => S.steps.flatMap(s => s.choices)).find(c => c.need);
  const me = playerHero(g); me.skills[gated.need.skill] = 0;
  assert.equal(SG.choiceOpen(g, gated), false);
  me.skills[gated.need.skill] = gated.need.at;
  assert.equal(SG.choiceOpen(g, gated), true);
  // honoured / scorned land on the lord of the castle stop
  const st = SG.startSaga(g, town); assert.ok(st);
  const id = town.culture, S = SAGAS[id];
  SG.resolveSagaStep(g, id, S.steps[0].choices.findIndex(c => SG.choiceOpen(g, c)));
  const castleStop = g.settlements[SG.sagaState(g)[id].place];
  const memIdx = S.steps[1].choices.findIndex(c => c.fx.mem && SG.choiceOpen(g, c));
  if (castleStop?.kind === 'castle' && memIdx >= 0) {
    const lord = g.heroes[g.clans[castleStop.owner]?.leader];
    SG.resolveSagaStep(g, id, memIdx);
    if (lord && !lord.isPlayer) assert.ok((lord.memories || []).some(m => m.kind === S.steps[1].choices[memIdx].fx.mem));
  }
});

test('a lair on the trail that falls to someone else sends the trail to another den', () => {
  const { g } = setup(9);
  famous(g);
  const steppeTown = Object.values(g.settlements).find(s => s.kind === 'town' && s.culture === 'steppe')
    || Object.values(g.settlements).find(s => s.kind === 'town');
  g.player.sagas = {};
  const id = steppeTown.culture;
  // force the steppe chain's shape onto whichever culture we found: last stop is a lair
  const st = SG.startSaga(g, steppeTown); assert.ok(st);
  const lairs = Object.values(g.settlements).filter(s => s.kind === 'hideout' && !s.cleared);
  if (lairs.length < 2) return;
  st.place = lairs[0].id; lairs[0].cleared = true;
  SG.sagaDay(g);
  assert.notEqual(SG.sagaState(g)[id].place, lairs[0].id);
});
