import { test } from 'node:test';
import assert from 'node:assert';
import { t, setLang, LANGS } from '../src/i18n/index.js';
import EN from '../src/i18n/en.js';

test('Turkish is the source: unknown and known texts pass through, placeholders fill', () => {
  setLang('tr');
  assert.equal(t('Yeni sefer'), 'Yeni sefer');
  assert.equal(t('Devam et: {name}', { name: 'Aygöz' }), 'Devam et: Aygöz');
});

test('English translates what it has and falls back to Turkish for the rest', () => {
  setLang('en');
  assert.equal(t('Yeni sefer'), 'New campaign');
  assert.equal(t('Devam et: {name}', { name: 'Aygöz' }), 'Continue: Aygöz');
  assert.equal(t('Henüz çevrilmemiş bir cümle'), 'Henüz çevrilmemiş bir cümle');
  setLang('tr');
});

test('every translation keeps the placeholders of its Turkish source', () => {
  assert.ok(LANGS.en);
  // A flavour template's Turkish case ending ({town|de}) is the same slot as a plain {town} in English;
  // a translation may use a slot more or fewer times, but never drop or invent one.
  const ph = s => [...new Set([...s.matchAll(/\{(\w+)(?:\|~?\w+)?\}/g)].map(m => m[1]))].sort().join(',');
  for (const [k, v] of Object.entries(EN)) assert.equal(ph(v), ph(k), `placeholders differ in: ${k}`);
});

test('flavour templates fill in English without Turkish case endings', async () => {
  const { fill } = await import('../src/data/flavor.js');
  setLang('en');
  assert.equal(fill('{lord}, {castle|i} kuşatmak için asker topluyormuş. Paralı askerlerin yüzü gülüyor.', { lord: 'Arda', castle: 'Taşkale' }),
    'Arda is gathering men to besiege Taşkale. The mercenaries are all smiles.');
  setLang('tr');
  assert.equal(fill('{town|e} gider', { town: 'Karakent' }), "Karakent'e gider");
});
