import { test } from 'node:test';
import assert from 'node:assert';
import { setup } from './helpers/founding-setup.mjs';
import { playerParty } from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';
import * as F from '../src/sim/founding.js';

const row = (g, id) => F.foundingCheck(g).rows.find(r => r.id === id);
const nameFor = g => F.nameOptions(g, 'west', 1)[0];

test('the check passes on good ground and names every reason it would not', () => {
  const { g, p, c } = setup();
  const chk = F.foundingCheck(g);
  assert.ok(chk.ok, JSON.stringify(chk.rows.filter(r => !r.ok)));
  c.tier = 2; assert.equal(row(g, 'tier').ok, false); assert.equal(row(g, 'count').ok, false); c.tier = 3;
  const gold = g.player.gold; g.player.gold = 100; assert.equal(row(g, 'gold').ok, false); g.player.gold = gold;
  g.player.inventory.goods.tools = 3; assert.equal(row(g, 'tools').ok, false); g.player.inventory.goods.tools = 12;
  g.player.enlisted = { lord: 'x' }; assert.equal(row(g, 'busy').ok, false); g.player.enlisted = null;
  p.inSettlement = 'somewhere'; assert.equal(row(g, 'busy').ok, false); p.inSettlement = null;
  assert.ok(F.foundingCheck(g).ok);
});

test('wounded peasants do not count as settlers', () => {
  const { g, p } = setup();
  assert.equal(F.settlersWithYou(g).total, 26);
  const t = p.troops.find(t => t.id === 'peasant'); t.wounded = 10;
  assert.equal(F.peasantsWithYou(g), 4);
  assert.equal(row(g, 'settlers').ok, false);
});

test('an uncleared hideout or a neighbour too close blocks the spot; a cleared hideout does not', () => {
  const { g, p } = setup();
  const h = { id: 'HXT', kind: 'hideout', x: p.x + 10, y: p.y, name: 'İn', cleared: false };
  g.settlements[h.id] = h;
  assert.equal(row(g, 'room').ok, false);
  h.cleared = true; assert.equal(row(g, 'room').ok, true);
  delete g.settlements[h.id];
});

test('an enemy band in sight stops the foundations', () => {
  const { g, p } = setup();
  const foe = Object.values(g.parties).find(q => q !== p && q.kind === 'bandit') || Object.values(g.parties).find(q => q !== p && g.hostile(p, q));
  if (!foe || !g.hostile(p, foe)) return; // no hostile band in this world to test with
  const ox = foe.x, oy = foe.y, ins = foe.inSettlement; foe.x = p.x + 5; foe.y = p.y; foe.inSettlement = null;
  assert.equal(row(g, 'enemy').ok, false);
  foe.x = ox; foe.y = oy; foe.inSettlement = ins;
});

test('names: letters only, a sane length, never one already on the map', () => {
  const { g } = setup();
  const taken = Object.values(g.settlements)[0].name;
  assert.equal(F.cleanName(g, taken).ok, false);
  assert.equal(F.cleanName(g, taken.toLocaleUpperCase('tr')).ok, false);
  assert.equal(F.cleanName(g, '<b>x</b>').ok, false);
  assert.equal(F.cleanName(g, 'ab').ok, false);
  assert.equal(F.cleanName(g, 'Köy123').ok, false);
  assert.ok(F.cleanName(g, '  Yeşil   Çayır ').ok);
  assert.equal(F.cleanName(g, '  Yeşil   Çayır ').name, 'Yeşil Çayır');
  for (const nm of F.nameOptions(g, 'west', 3)) assert.ok(F.cleanName(g, nm).ok, nm);
});

test('laying the foundations pays everything up front and takes the people', () => {
  const { g, p } = setup();
  const gold = g.player.gold, need = F.goldNeed(g), inv = g.player.inventory.goods;
  const site = F.startFounding(g, { name: nameFor(g), usePeasants: true });
  assert.ok(site);
  assert.equal(g.player.gold, gold - need);
  assert.equal(inv.hardwood, 20); assert.equal(inv.tools, 4); assert.equal(inv.grain, 20);
  assert.equal(site.people, 26); assert.equal(g.player.settlers, null);
  assert.ok(!p.troops.some(t => t.id === 'peasant'));
  assert.ok(F.atSite(g));
  // one site at a time
  assert.equal(F.startFounding(g, { name: nameFor(g) }), null);
  assert.equal(row(g, 'site').ok, false);
});

test('without the peasants only as many are taken as are missing', () => {
  const { g, p } = setup();
  const site = F.startFounding(g, { name: nameFor(g), usePeasants: false });
  assert.equal(site.people, F.MIN_SETTLERS);
  assert.equal(p.troops.find(t => t.id === 'peasant').count, 6);
});

test('the work moves only while you camp at the stakes, and ends in a village of yours', () => {
  const { g, p, c, castle } = setup();
  const site = F.startFounding(g, { name: nameFor(g) });
  g.player.waiting = false;
  F.foundingHour(g); assert.equal(site.hours, 0);
  g.player.waiting = true; const x = p.x; p.x += 20;
  F.foundingHour(g); assert.equal(site.hours, 0);
  p.x = x;
  let v = null, hours = 0;
  while (!v && hours < 400) { v = F.foundingHour(g); hours++; }
  assert.ok(v, 'village done');
  assert.ok(hours >= 80 && hours <= 160, 'about five days: ' + hours);
  assert.equal(v.owner, c.id); assert.equal(v.boundTo, castle.id);
  assert.ok(castle.villages.includes(v.id)); assert.ok(c.fiefs.includes(v.id));
  assert.equal(v.name, site.name); assert.ok(v.founded && v.founded.people === 26);
  assert.ok(v.notables.length === 1 && v.produces.length > 0 && v.hearth > 100);
  assert.equal(g.player.founding, null);
  assert.equal(F.foundedVillages(g).length, 1);
  assert.equal(row(g, 'count').ok, false, 'tier 3 founds one village');
  assert.equal(F.canTakeSettlers(g), false);
});

test('a name taken while the walls went up gets a suffix, not a twin', () => {
  const { g } = setup();
  const site = F.startFounding(g, { name: nameFor(g) });
  g.settlements.ZZ = { id: 'ZZ', kind: 'hideout', x: 1e6, y: 1e6, name: site.name, cleared: true };
  site.hours = F.BUILD_HOURS;
  const v = F.completeFounding(g);
  assert.notEqual(v.name.toLocaleLowerCase('tr'), site.name.toLocaleLowerCase('tr'));
});

test('land lost while building: the village is still yours, but bound to no one else', () => {
  const { g, c, castle } = setup();
  F.startFounding(g, { name: nameFor(g) });
  const other = Object.values(g.clans).find(k => k.id !== c.id);
  castle.owner = other.id;
  const v = F.completeFounding(g);
  assert.equal(v.owner, c.id); assert.equal(v.boundTo, null);
  assert.ok(!castle.villages.includes(v.id));
});

test('giving up at the stakes returns people and part of the timber; the gold stays spent', () => {
  const { g, p } = setup();
  const gold = g.player.gold;
  const site = F.startFounding(g, { name: nameFor(g) });
  site.hours = F.BUILD_HOURS / 2;
  const back = F.abandonFounding(g);
  assert.equal(back.families, 12); assert.equal(back.peasants, 14);
  assert.equal(back.hardwood, 10); assert.equal(back.tools, 4);
  assert.equal(g.player.settlers.n, 12);
  assert.equal(p.troops.find(t => t.id === 'peasant').count, 14);
  assert.ok(g.player.gold < gold);
  assert.equal(g.player.founding, null);
  // starting and dropping again is never a gain
  assert.ok(g.player.inventory.goods.hardwood < 60 && g.player.inventory.goods.grain < 50);
});

test('the site and a founded village survive a save', () => {
  const { g } = setup();
  const site = F.startFounding(g, { name: nameFor(g) });
  site.hours = 37;
  const g2 = deserialize(serialize(g));
  assert.equal(g2.player.founding.name, site.name);
  assert.equal(g2.player.founding.hours, 37);
  g2.player.founding.hours = F.BUILD_HOURS;
  const v = F.completeFounding(g2);
  const g3 = deserialize(serialize(g2));
  assert.deepEqual(g3.settlements[v.id].founded, v.founded);
  assert.equal(g3.settlements[v.id].owner, v.owner);
});

test('families from your own village: big villages only, once in sixty days', () => {
  const { g, c } = setup();
  const v = Object.values(g.settlements).find(s => s.kind === 'village');
  v.owner = c.id; v.hearth = 500; v.familiesDay = null;
  const before = F.settlersWithYou(g).families;
  assert.equal(F.takeFamilies(g, v), F.FAMILY_PEOPLE);
  assert.equal(v.hearth, 500 - F.FAMILY_PEOPLE * 3);
  assert.equal(F.settlersWithYou(g).families, before + F.FAMILY_PEOPLE);
  assert.equal(F.takeFamilies(g, v), 0);
  g.day += 60; assert.equal(F.takeFamilies(g, v), F.FAMILY_PEOPLE);
  v.hearth = 200; g.day += 60; assert.equal(F.familiesFrom(g, v), 0);
  v.owner = 'someone'; v.hearth = 500; assert.equal(F.familiesFrom(g, v), 0);
});

test('captured: the people walking with you scatter; hunger drives some away', () => {
  const { g, p } = setup();
  p.starving = true; F.settlersDay(g); assert.ok(g.player.settlers.n < 12);
  assert.ok(F.settlersScatter(g) > 0); assert.equal(g.player.settlers, null);
});

test('a founded village grows by its ground', () => {
  assert.equal(F.foundedGrowth({}), 1);
  assert.ok(F.foundedGrowth({ founded: { ground: 'plains' } }) > F.foundedGrowth({ founded: { ground: 'desert' } }));
});

test('in the running world: camping at the stakes raises the village and stops the clock for it', () => {
  const { g, sim } = setup();
  F.startFounding(g, { name: nameFor(g) });
  g.player.waiting = true;
  let got = null, hours = 0;
  while (hours < 24 * 9 && !(got && got.type === 'founded')) {
    got = sim.advance(1); hours++;
    if (got && got.type !== 'founded') { g.player.waiting = true; got = null; } // encounters are handled by the screen; keep camping
    const p = playerParty(g); const s = g.player.founding; if (s) { p.x = s.x; p.y = s.y; p.path = null; p.target = null; }
  }
  assert.equal(got?.type, 'founded', 'founded within ' + hours + ' h');
  const v = g.settlements[got.settlement];
  assert.ok(v && v.founded);
  assert.equal(g.player.waiting, false);
});
