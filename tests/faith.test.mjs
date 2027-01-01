import { SEASON_START } from '../src/sim/calendar.js';
import './helpers/fake-dom.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, DAYS_PER_YEAR } from '../src/sim/game.js';
import { createPlayer, marketPrice, playerParty } from '../src/sim/player.js';
import {
  FAITHS, faithOf, festivalToday, upcomingFestivals, joinFeast, joinFeastCheck, priestOf, canPray, pray, offeringCost, makeOffering, canOffer,
  healWounded, woundedCount, giveAlms, canAlms, penanceInfo, doPenance, libraryOf, readBook, isMarketDay, daysToMarket, marketDayOf, SEASON_ORDER,
} from '../src/sim/faith.js';
import { bathe, canBathe, bathCost, isClean, barber, sitOnBench, canBench, bathStyle, BATH_STYLE } from '../src/sim/bath.js';
import { layoutScene, KINDS } from '../src/scenes/interior.js';
import { CULTURES } from '../src/data/cultures.js';
import { GOOD_IDS } from '../src/data/goods.js';
import en from '../src/i18n/en.js';

function world(seed = 31) { const g = new Game(seed); g.ensureRealmsAround(0, 0); createPlayer(g, { name: 'Gezgin', culture: 'west', x: 0, y: 0 }); return g; }
const town = g => Object.values(g.settlements).find(s => s.kind === 'town' && g.kingdomOfSettlement(s));

test('every people has a faith with two feasts that fit inside the year and never overlap', () => {
  for (const c of Object.keys(CULTURES)) {
    const f = FAITHS[c]; assert.ok(f, c);
    assert.ok(f.name && f.temple && f.priest && f.creed && f.hall && f.blessing, c);
    assert.equal(f.festivals.length, 2, c);
    for (const fe of f.festivals) { assert.ok(SEASON_ORDER.includes(fe.season)); assert.ok(fe.day >= 1 && fe.day + fe.len - 1 <= SEASON_START[SEASON_ORDER.indexOf(fe.season)+1]-SEASON_START[SEASON_ORDER.indexOf(fe.season)], fe.id); assert.ok(fe.act?.label, fe.id); }
    let days = 0; for (let d = 0; d < DAYS_PER_YEAR; d++) if (festivalToday({}, c, d)) days++;
    assert.equal(days, f.festivals.reduce((a, x) => a + x.len, 0), c + ' feast days counted once');
  }
});
test('the calendar: upcoming feasts are sorted and a feast today shows as 0 days', () => {
  const g = world();
  const f = FAITHS.steppe.festivals[0];
  g.day = SEASON_START[SEASON_ORDER.indexOf(f.season)] + f.day - 1 + DAYS_PER_YEAR * 3;
  const up = upcomingFestivals(g, ['steppe', 'north', 'west'], 6);
  assert.equal(up[0].inDays, 0); assert.equal(up[0].festival.id, f.id);
  for (let i = 1; i < up.length; i++) assert.ok(up[i].inDays >= up[i - 1].inDays);
});
test('a feast can be joined once; a race pays or bruises', () => {
  const g = world(), s = town(g);
  const fs = FAITHS[s.culture].festivals[0];
  g.day = SEASON_START[SEASON_ORDER.indexOf(fs.season)] + fs.day - 1 + DAYS_PER_YEAR;
  const f = festivalToday(g, s.culture); assert.ok(f);
  g.player.gold = 1000; addMen(g, 30);
  assert.ok(joinFeastCheck(g, s, f).ok);
  const r = joinFeast(g, s, f); assert.ok(r.ok);
  assert.equal(joinFeastCheck(g, s, f).ok, false);
  assert.equal(joinFeast(g, s, f).ok, false);
});
function addMen(g, n) { const p = playerParty(g); p.troops.push({ id: p.troops[0]?.id || Object.keys(g.troopsData || {})[0] || 'recruit', count: n, wounded: 0, xp: 0 }); }

test('prayer once a day, offering once a week and paid for', () => {
  const g = world(), s = town(g); g.player.gold = 2000;
  assert.ok(canPray(g, s)); assert.ok(pray(g, s).ok); assert.equal(canPray(g, s), false);
  const cost = offeringCost(g), r = makeOffering(g, s); assert.ok(r.ok); assert.equal(g.player.gold, 2000 - cost);
  assert.equal(canOffer(g, s), false); g.day += 7; assert.ok(canOffer(g, s)); assert.ok(canPray(g, s));
});
test('the infirmary heals three in four of the wounded for a fee', () => {
  const g = world(); const p = playerParty(g); g.player.gold = 5000;
  p.troops[0].count = 20; p.troops[0].wounded = 8;
  const n = woundedCount(g); const r = healWounded(g); assert.ok(r.ok);
  assert.equal(r.healed, Math.ceil(n * 0.75)); assert.equal(woundedCount(g), n - r.healed);
});
test('alms raise generosity once a week; penance cuts crime and is capped', () => {
  const g = world(), s = town(g), k = g.kingdomOfSettlement(s); g.player.gold = 5000;
  assert.ok(giveAlms(g, s, 60).ok); assert.equal(canAlms(g, s), false); assert.equal(giveAlms(g, s, 20).ok, false);
  g.player.crimes = { [k.id]: 40 };
  const pi = penanceInfo(g, s); assert.equal(pi.cut, 12);
  const r = doPenance(g, s); assert.ok(r.ok); assert.equal(g.player.crimes[k.id], 28);
  assert.equal(doPenance(g, s).ok, false, 'once a week');
});
test('library: three books per temple, each read once for experience', () => {
  const g = world(), s = town(g);
  const lib = libraryOf(g, s); assert.equal(lib.length, 3);
  assert.ok(readBook(g, s, lib[0].key).ok); assert.equal(readBook(g, s, lib[0].key).ok, false);
  assert.ok(libraryOf(g, s)[0].read);
});
test('market day: one day in seven, and buying then selling back never pays', () => {
  const g = world(), s = town(g);
  let n = 0; for (let d = 0; d < 7; d++) { g.day = 100 + d; if (isMarketDay(g, s)) n++; }
  assert.equal(n, 1);
  g.day = 100; while (!isMarketDay(g, s)) g.day++;
  assert.equal(daysToMarket(g, s), 0); assert.equal(marketDayOf(s), g.day % 7);
  const me = g.heroes[g.player.heroId]; me.skills.trade = 450;
  const sim = { price: (st, gid) => 100 };
  for (const gid of GOOD_IDS) assert.ok(marketPrice(g, sim, s, gid, true) >= marketPrice(g, sim, s, gid, false), gid);
});
test('the bathhouse: daily wash, barber and bench; three styles by culture', () => {
  const g = world(), s = town(g); g.player.gold = 500;
  assert.equal(isClean(g), false);
  const cost = bathCost(g); assert.ok(bathe(g, s).ok); assert.equal(g.player.gold, 500 - cost);
  assert.ok(isClean(g)); assert.equal(canBathe(g, s), false);
  assert.ok(barber(g, s).ok); assert.equal(barber(g, s).ok, false);
  sitOnBench(g, s); assert.equal(canBench(g, s), false);
  assert.deepEqual(new Set(Object.values(BATH_STYLE)), new Set(['hamam', 'steam', 'tubs']));
  for (const c of Object.keys(CULTURES)) assert.ok(BATH_STYLE[c], c);
});
test('temple and bath scenes lay out for every culture with their hotspots and the priest', () => {
  assert.ok(KINDS.includes('temple') && KINDS.includes('bath'));
  for (const culture of Object.keys(CULTURES)) for (const kind of ['temple', 'bath']) for (const hour of [9, 22]) {
    const hs = kind === 'temple' ? ['throne', 'notice', 'rest', 'storage', 'exit'] : ['rest', 'listen', 'trade', 'exit'];
    const L = layoutScene({ kind, culture, timeOfDay: hour, seed: 7, people: [{ id: 'x:priest', name: 'P', role: kind === 'temple' ? 'priest' : 'commoner' }], hotspots: hs.map(k => ({ id: k, kind: k, label: k })) });
    assert.equal(L.people.length, 1, kind + culture);
    for (const h of hs) assert.ok(L.hotspots.find(x => x.kind === h), `${kind} ${culture} ${h}`);
  }
});
test('new temple and bath words are translated', () => {
  for (const c of Object.keys(CULTURES)) {
    const f = faithOf(c);
    for (const w of [f.name, f.temple, f.priest, f.creed, f.hall, f.blessing, ...f.festivals.flatMap(x => [x.name, x.line, x.act.label])]) assert.ok(en[w], w);
  }
});
test('every trade perk at once still never lets a stall or a shop buy back above its selling price', async () => {
  const { PERK_INDEX } = await import('../src/data/skills.js');
  const { itemPrice } = await import('../src/sim/player.js');
  const { ITEMS } = await import('../src/data/items.js');
  const g = world(), s = town(g);
  const me = g.heroes[g.player.heroId]; me.skills.trade = 450;
  me.perks = Object.keys(PERK_INDEX).filter(id => PERK_INDEX[id].effect.key === 'tradePrice');
  assert.ok(me.perks.length >= 5);
  const sim = { price: () => 100 };
  for (const day of [100, 101, 102, 103, 104, 105, 106]) {
    g.day = day;
    for (const gid of GOOD_IDS) assert.ok(marketPrice(g, sim, s, gid, true) > marketPrice(g, sim, s, gid, false), gid);
  }
  for (const pros of [500, 3000, 9000]) {
    s.prosperity = pros;
    for (const id of Object.keys(ITEMS).slice(0, 80)) { const b = itemPrice(g, s, id, true), v = itemPrice(g, s, id, false); assert.ok(v < b || b === 1, id + ' ' + b + ' ' + v); }
  }
});
