import './helpers/fake-dom.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { createPlayer, playerParty } from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { calendarDay, civilDate, SEASON_START } from '../src/sim/calendar.js';
import { FAITHS, SEASON_ORDER, festivalAt, festivalToday, upcomingFestivals, joinedFeast,
  joinFeastCheck, joinFeast, healWounded, woundedCount } from '../src/sim/faith.js';
import { canHoldFeast } from '../src/sim/feast.js';
import { explore, shrineMorale } from '../src/sim/explore.js';
import { topPanel } from '../src/ui/ui.js';
import { inspectLandmark } from '../src/ui/explore.js';
import { feast, library, priestTalk } from '../src/ui/temple.js';

const start = f => SEASON_START[SEASON_ORDER.indexOf(f.season)] + f.day - 1;
const tick = () => new Promise(resolve => setImmediate(resolve));
const press = i => topPanel().body.querySelectorAll('button')[i].click();
const reload = g => deserialize(serialize(g));

function campaign(culture) {
  const g = new Game(89);
  g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  town.culture = culture;
  createPlayer(g, { name: 'İnci', culture, x: town.x, y: town.y, gold: 3500 });
  const p = playerParty(g);
  p.inSettlement = town.id;
  return { g, town, p };
}

for (const short of [true, false]) {
  test(`every ${short ? 84 : 365}-day cutover keeps today's schedule and forecasts the real start`, () => {
    for (let day = 0; day < (short ? 84 : 365); day++) {
      const old = { v: 2, seed: 89, day };
      if (!short) old.calendarOffset = 0;
      const g = deserialize(old);
      for (const [culture, faith] of Object.entries(FAITHS)) {
        const past = faith.festivals.find(f => {
          const i = SEASON_ORDER.indexOf(f.season);
          const first = (short ? 21 * i : SEASON_START[i]) + (f.oldDay ?? f.day) - 1;
          return day >= first && day < first + f.len;
        });
        assert.equal(festivalToday(g, culture)?.id, past?.id);
        for (const { festival, inDays } of upcomingFestivals(g, [culture])) {
          const actual = festivalToday(g, culture, day + inDays);
          assert.equal(actual?.id, festival.id);
          if (inDays > 0) assert.equal(actual.into, 0);
        }
      }
    }
  });

  test(`old ${short ? 84 : 365}-day campaigns keep all ongoing festivals and spent rewards through repeated saves`, () => {
    for (const [culture, faith] of Object.entries(FAITHS)) for (const f of faith.festivals) {
      // Use a nonzero offset for campaigns that already converted once.
      const i = SEASON_ORDER.indexOf(f.season), offset = 281;
      const first = (short ? 3 * 84 + i * 21 : 3 * 365 + SEASON_START[i] - offset) + (f.oldDay ?? f.day) - 1;
      const s = { id: 'town', kind: 'town', culture };
      for (const into of [0, f.len - 1]) {
        const old = { v: 2, seed: 89, day: first + into, player: { feasts: { [`town:${f.id}:3`]: first } } };
        if (!short) old.calendarOffset = offset;
        let g = deserialize(old);
        for (let n = 0; n < 2; n++) {
          g = reload(g);
          const now = festivalAt(g, s);
          assert.equal(now?.id, f.id);
          assert.equal(now.left, f.len - into);
          assert.ok(joinedFeast(g, s, now));
          assert.equal(joinFeast(g, s, now).ok, false);
          assert.equal(upcomingFestivals(g, [culture])[0].inDays, 0);
        }
        g.day += f.len - into;
        g = reload(g);
        const next = upcomingFestivals(g, [culture]).find(u => u.festival.id === f.id);
        assert.equal(calendarDay(g) + next.inDays, 4 * 365 + start(f), f.id);
        g.day += next.inDays;
        assert.equal(festivalAt(g, s).year, 4);
        assert.equal(joinedFeast(g, s, festivalAt(g, s)), false);
      }
    }
  });
}

test('the winter solstice, civil new year and next March agree with the forecast at every offset', () => {
  const cultures = Object.keys(FAITHS);
  for (const calendarOffset of [0, 281]) {
    const g = { calendarOffset };
    for (let day = 270; day <= 370; day++) {
      g.day = day;
      for (const u of upcomingFestivals(g, cultures, 14)) {
        const predicted = festivalToday(g, u.culture, day + u.inDays);
        assert.equal(predicted?.id, u.festival.id);
        if (u.inDays) assert.equal(predicted.into, 0);
      }
    }
  }
  assert.equal(civilDate(start(FAITHS.north.festivals[0])), '21 Aralık 1084');
  assert.equal(festivalToday({}, 'highland', 365).year, 1);
});

test('a postponed feast must still be local, current and affordable at confirmation', async () => {
  const { g, town, p } = campaign('desert');
  g.day = start(FAITHS.desert.festivals[0]);
  const f = festivalAt(g, town);
  const pending = feast({ g }, town, f);
  p.inSettlement = null;
  press(0);
  await pending;
  assert.equal(g.player.feasts, undefined);
  p.inSettlement = town.id;
  const old = g.player.gold;
  g.day += f.len;
  assert.equal(joinFeast(g, town, f).ok, false);
  g.day += 365 - f.len;
  assert.equal(joinFeast(g, town, f).ok, false);
  assert.equal(g.player.gold, old);
  const current = festivalAt(g, town);
  g.player.gold = current.act.cost - 1;
  assert.equal(joinFeast(g, town, current).ok, false);
  g.player.gold++;
  const result = feast({ g }, town, current);
  press(0);
  await tick();
  assert.ok(topPanel().body.textContent.includes(current.name));
  topPanel().close();
  await result;
  assert.equal(g.player.gold, 0);
  assert.ok(joinedFeast(reload(g), town, current));
});

test('a new save does not acquire a legacy festival schedule when reloaded halfway through spring', () => {
  const { g, town } = campaign('empire');
  g.day = FAITHS.empire.festivals[0].oldDay - 1;
  const resumed = reload(reload(g));
  assert.equal(festivalAt(resumed, town), null);
  const up = upcomingFestivals(resumed, ['empire'])[0];
  assert.equal(up.inDays, 50);
  resumed.day += up.inDays;
  assert.equal(festivalAt(resumed, town).id, 'altinalay');
});

test('reading and healing feedback stays visible on returning to the library or the priest', async () => {
  const { g, town, p } = campaign('west');
  const read = library({ g }, town);
  press(0);
  await tick();
  assert.match(topPanel().body.textContent, /kitabını bitirdin/);
  assert.ok(topPanel().body.querySelector('button').disabled);
  topPanel().close();
  await read;
  p.troops[0].wounded = 1;
  const visit = priestTalk({ g }, town);
  press(2);
  await tick();
  press(0);
  await tick();
  assert.match(topPanel().body.textContent, /ayağa kalktı/);
  topPanel().close();
  await visit;
});

test('wounded marchers are ineligible, a company split into single casualties gains no extra healing', () => {
  const { g, town, p } = campaign('empire');
  g.day = start(FAITHS.empire.festivals[0]);
  p.troops = Array.from({ length: 4 }, () => ({ id: 'guard', count: 6, wounded: 1 }));
  const f = festivalAt(g, town);
  assert.ok(joinFeastCheck(g, town, f).ok);
  p.troops[0].count--;
  assert.equal(joinFeastCheck(g, town, f).ok, false);
  assert.equal(healWounded(g).healed, 3);
  assert.equal(woundedCount(g), 1);
  assert.ok(joinFeastCheck(g, town, f).ok);
});

test('the hall keeps its three-week wait across New Year, and an old day-zero visit has a civil date', async () => {
  const { g, town, p } = campaign('north');
  town.owner = g.player.clan;
  g.player.lastLordFeast = 295;
  g.day = 315;
  assert.match(canHoldFeast(g, town).why, /1 gün/);
  g.day++;
  assert.doesNotMatch(canHoldFeast(g, town).why || '', /hafta/);
  const site = { id: 's', kind: 'shrine', name: 'Pınar', x: p.x, y: p.y, story: 'Su', town: town.name };
  p.morale = 100;
  assert.equal(explore(g, site, 'purse'), false);
  p.morale = 99;
  assert.equal(shrineMorale(g), 1);
  const inspecting = inspectLandmark({ g }, site);
  assert.match(topPanel().body.textContent, /\+1 moral/);
  topPanel().close();
  await inspecting;
  assert.ok(explore(g, site, 'purse'));
  assert.equal(p.morale, 100);
  const legacy = JSON.parse(serialize(g));
  legacy.player.discoveries.s.day = 0;
  delete legacy.calendarOffset;
  delete legacy.festivalCutover;
  const visit = inspectLandmark({ g: reload(deserialize(legacy)) }, site);
  assert.match(topPanel().body.textContent, /1 Mart 1084/);
  topPanel().close();
  await visit;
});
