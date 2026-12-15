import { test } from 'node:test';
import assert from 'node:assert/strict';
import { remember, memoriesOf, strongest, memoryGreeting, wantsDuel, settleDuel, canCallFavour, callFavour, fadeDays, MAX_MEMORIES } from '../src/sim/memory.js';

test('lords keep at most three memories, strongest first, and they fade', () => {
  const g = { day: 0 }; const h = { traits: {} };
  remember(g, h, 'aided'); remember(g, h, 'raided', 'Kırkpınar köyümü'); remember(g, h, 'bested'); remember(g, h, 'captured');
  assert.equal(h.memories.length, MAX_MEMORIES);
  assert.equal(strongest(g, h).kind, 'raided');
  assert.match(memoryGreeting(g, h), /Kırkpınar/);
  g.day = fadeDays(h) + 1;
  assert.equal(memoriesOf(g, h).length, 0);
});
test('a merciful lord forgives sooner than a cruel one', () => {
  assert.ok(fadeDays({ traits: { mercy: 2 } }) < fadeDays({ traits: { mercy: -2 } }));
});
test('a brave lord with a grudge challenges once, and the duel settles it', () => {
  const g = { day: 10 }; const h = { traits: { valor: 1 }, relation: -30 };
  remember(g, h, 'raided');
  assert.ok(wantsDuel(g, h));
  settleDuel(g, h, false);
  assert.equal(wantsDuel(g, h), null);
  assert.ok(!memoriesOf(g, h).some(m => m.w < 0));
  assert.equal(h.relation, -26);
});
test('gratitude can be called in once', () => {
  const g = { day: 5 }; const h = { traits: {} };
  remember(g, h, 'freed');
  assert.ok(canCallFavour(g, h));
  const f = callFavour(g, h, 20000);
  assert.equal(f.gold, 1200);
  assert.ok(!canCallFavour(g, h));
});
test('a burned village is remembered by its name, in both tongues, old saves included', async () => {
  const { MEMORY_KINDS, memoryLine } = await import('../src/sim/memory.js');
  const { setLang } = await import('../src/i18n/index.js');
  const k = MEMORY_KINDS.raided;
  assert.equal(k.say('Kırkpınar'), 'Kırkpınar köyümü yaktın. Dumanını hâlâ görüyorum.');
  assert.equal(k.say('Kırkpınar köyümü'), k.say('Kırkpınar'));   // an old save's place string
  assert.equal(k.line('Kırkpınar'), 'Kırkpınar köyünü yaktın');
  setLang('en');
  try {
    assert.equal(k.say('Kırkpınar köyümü'), 'You burned my village of Kırkpınar. I can still see the smoke.');
    assert.doesNotMatch(memoryLine({ kind: 'raided', place: 'Kırkpınar köyümü', n: 1 }), /köy/);
  } finally { setLang('tr'); }
});
