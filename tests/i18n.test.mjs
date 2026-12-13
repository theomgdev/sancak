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
  const ph = s => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',');
  for (const [k, v] of Object.entries(EN)) assert.equal(ph(v), ph(k), `placeholders differ in: ${k}`);
});
