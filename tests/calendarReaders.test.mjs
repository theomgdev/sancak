import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/fake-dom.mjs';
import { setLang } from '../src/i18n/index.js';
import { Game } from '../src/sim/game.js';
import { deserialize, serialize } from '../src/sim/save.js';
import { closeAllPanels, topPanel } from '../src/ui/ui.js';
import { ensureUI, fmtDate } from '../src/ui/encyclopedia.js';
import { openDefter } from '../src/ui/defter.js';
import { ledgerChart, openChronicle } from '../src/ui/realm.js';

await ensureUI();
afterEach(() => { closeAllPanels(); setLang('tr'); });

const labels = body => Array.from(body.querySelectorAll('.rl-ent__d'), n => n.getAttribute('aria-label'));
const headings = body => Array.from(body.querySelectorAll('.rl-nday'), n => n.textContent);
function fixture(days) {
  const g = new Game(89);
  g.day = days.at(-1);
  g.log = days.map(day => ({day, text:'Yeni bir kervan yola çıktı.'}));
  g.notices = g.log.map(row => ({...row, hour:10}));
  return g;
}

test('Chronicle dates, search and news use day of month over New Year and the February boundary', async () => {
  const g = fixture([305,306,316,336,337,364,365,366]);
  const { body } = await openChronicle({g});
  assert.equal(fmtDate(305,true), '31 Ara 1084');
  assert.deepEqual(labels(body), ['2 Mart 1085','1 Mart 1085','28 Şubat 1085','1 Şubat 1085',
    '31 Ocak 1085','11 Ocak 1085','1 Ocak 1085','31 Aralık 1084']);
  assert.deepEqual(Array.from(body.querySelectorAll('.rl-ent__d'), n => n.textContent),
    ['2.','1.','28.','1.','31.','11.','1.','31.']);
  const search = body.querySelector('.rl-search');
  for (const [query, matches] of [['1 Ocak',['1 Ocak 1085']],['subat',['28 Şubat 1085','1 Şubat 1085']],
    ['December 1084',['31 Aralık 1084']]]) {
    search.value = query;
    search.dispatchEvent({type:'input'});
    await new Promise(resolve => setTimeout(resolve,120));
    assert.deepEqual(labels(body), matches, query);
  }
  body.querySelectorAll('.sk-tab')[1].click();
  assert.deepEqual(headings(body).slice(0,3), ['Bugün · 2 Mart 1085','Dün · 1 Mart 1085','2 gün önce · 28 Şubat 1085']);
});

test('Converted 84-day campaigns agree across the chronicle, news, treasury and house annals after reload', async () => {
  setLang('en');
  const data = JSON.parse(serialize(fixture([70,71,83,84])));
  delete data.calendarOffset;
  delete data.calendarCutover;
  const g = deserialize(serialize(deserialize(JSON.stringify(data))));
  const chron = await openChronicle({g});
  const dates = ['1 March 1085','24 February 1085','4 January 1085','31 December 1084'];
  assert.deepEqual(labels(chron.body), dates);
  chron.body.querySelectorAll('.sk-tab')[1].click();
  assert.deepEqual(headings(chron.body), ['Today · 1 March 1085','5 days ago · 24 February 1085', ...dates.slice(2)]);
  chron.close();
  const slider = ledgerChart(g.log.map(({day}) => ({day,gold:120,income:10,wages:5})),g).querySelector('input');
  for (const [i,date] of dates.entries()) {
    slider.value = String(dates.length-1-i);
    slider.dispatchEvent({type:'input'});
    assert.ok(slider.getAttribute('aria-valuetext').includes(date), date);
  }
  g.heroes.h = {id:'h',name:'Alp'};
  g.clans.c = {name:'Alpler'};
  g.player = {heroId:'h',clan:'c',gold:100,annals:g.log.map(({day}) => ({day,reign:'h',en:'Caravan',tr:'Kervan'}))};
  openDefter({g},'annals');
  const body = topPanel().body, reign = body.querySelector('select');
  reign.value = 'h';
  reign.dispatchEvent({type:'change'});
  assert.deepEqual(Array.from(body.querySelectorAll('.df-entry'), n => n.firstChild.textContent), dates);
});
