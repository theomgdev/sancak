import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { createPlayer, hireCompanion, wanderersIn } from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { bondRows, bondsDay, campBond, talkStatus, talkTogether } from '../src/sim/bonds.js';
import { setLang } from '../src/i18n/index.js';

function setup(n = 2) {
  const members = Array.from({ length: n }, (_, i) => String.fromCharCode(97 + i));
  const heroes = {};
  for (const id of members) heroes[id] = { id, name: id.toUpperCase(), alive: true, party: 'p', hp: 100,
    skills: {}, level: 8, wanderer: 'w', companionOf: 'c', clan: 'c', traits: {}, relation: 10, age: 24 };
  return { heroes, day: 0, hour: 12, seed: 2026, age: h => h.age, clans: { c: { members: [...members], leader: 'me' } },
    parties: { p: { morale: 55 } }, notices: [], notify(...args) { this.notices.push(args); },
    player: { partyId: 'p', heroId: 'me', clan: 'c', companions: members, inventory: { items: [] } } };
}
const run = (g, days) => { for (let i = 0; i < days; i++) { g.day++; bondsDay(g); } };
const clash = g => { g.heroes.a.traits.honor = -1; g.heroes.b.traits.honor = 1; };

test('a real pair of hired wanderers survives save/load, rereading and replay in either party order', () => {
  const g = new Game(4242);
  g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Usta', culture: town.culture, x: town.x, y: town.y, gold: 50000 });
  for (let i = 0; i < 12 && g.player.companions.length < 2; i++, g.day += 21) {
    for (const h of wanderersIn(g, town)) {
      if (g.player.companions.length === 2) break;
      assert.ok(hireCompanion(g, h));
      h.traits = {}; h.female = !!(g.player.companions.length - 1);
    }
  }
  assert.equal(bondRows(g).length, 1);
  assert.equal(g.player.bonds, undefined);
  run(g, 24);
  assert.equal(bondRows(g)[0].kind, 'friends');
  const copy = deserialize(serialize(g));
  copy.player.companions.reverse();
  bondsDay(copy);
  assert.deepEqual(copy.player.bonds, g.player.bonds);
  run(g, 90); run(copy, 90);
  assert.deepEqual(copy.player.bonds, g.player.bonds);
});

test('morale is capped, refreshed without stacking, and excludes companions on duty', () => {
  const g = setup(5);
  g.player.cheer = [{ label: 'Other', v: 4, until: 500 }];
  run(g, 35);
  assert.equal(g.player.bonds.length, 10);
  assert.deepEqual(g.player.cheer.map(c => c.v), [4, 3]);
  g.heroes.a.caravan = 'away'; g.heroes.b.governorOf = 'town'; g.heroes.c.prisonerOf = 'captor';
  run(g, 5);
  assert.equal(bondRows(g).length, 1);
  assert.equal(g.player.cheer[1].v, 1);
  g.heroes.d.alive = false;
  run(g, 1);
  assert.equal(g.player.cheer.length, 1);
  assert.equal(g.player.bonds.length, 6);
  g.heroes.a.caravan = null;
  assert.equal(bondRows(g)[0].r.days, 35);
});

test('courtship requires consenting adults outside the family and never promises the same companion twice', () => {
  const g = setup(3);
  g.heroes.a.female = true;
  g.heroes.a.father = g.heroes.b.father = 'kin';
  g.heroes.c.age = 17;
  run(g, 250);
  assert.ok(!g.player.bonds.some(r => r.love));
  g.heroes.c.age = 24;
  run(g, 500);
  assert.equal(g.player.bonds.find(r => r.love)?.b, 'c');
  g.heroes.b.father = null;
  run(g, 500);
  assert.equal(g.player.bonds.filter(r => r.love).length, 1);
  assert.equal(g.player.annals.length, 1);
  g.heroes.a.spouse = 'someone';
  run(g, 1);
  assert.ok(!g.player.bonds.some(r => r.love));
});

test('mediation at a pitched camp withdraws the warning and respects both cooldowns', () => {
  const g = setup(3); clash(g);
  g.heroes.a.relation = -1;
  run(g, 42);
  const { r } = bondRows(g)[0];
  assert.equal(r.warning.left, 7);
  assert.equal(talkStatus(g, r), 'road');
  assert.equal(talkTogether(g, 'a', 'b'), false);
  g.player.waiting = true; g.player.campSince = g.day * 24 + g.hour - 4;
  assert.ok(talkTogether(g, 'a', 'b'));
  assert.equal(r.warning, undefined);
  assert.equal(r.score, 0);
  assert.equal(talkTogether(g, 'a', 'c'), false);
  run(g, 1);
  assert.equal(talkTogether(g, 'a', 'b'), false);
  run(g, 6);
  assert.ok(talkTogether(g, 'a', 'b'));
  assert.equal(g.player.annals.length, 1);
  assert.equal(g.player.companions.length, 3);
});

test('a companion gives seven shared days of warning before leaving, returning gear and releasing roles', () => {
  const g = setup(3); clash(g);
  g.heroes.a.relation = -5;
  g.heroes.a.equip = { head: 'cap', body: 'coat' };
  g.player.roles = { surgeon: 'a', steward: 'b' };
  g.player.inventory.items = [{ id: 'cap', count: 1 }];
  setLang('en');
  try {
    run(g, 42);
    assert.match(g.notices[0][0], /seven days/);
    g.heroes.b.party = 'away';
    run(g, 20);
    g.heroes.b.party = 'p';
    run(g, 6);
    assert.equal(g.player.companions.length, 3);
    run(g, 1);
    assert.match(g.notices[1][0], /left the company/);
  } finally { setLang('tr'); }
  assert.deepEqual(g.player.companions, ['b', 'c']);
  assert.deepEqual(g.clans.c.members, ['b', 'c']);
  assert.equal(g.heroes.a.companionOf, null);
  assert.equal(g.heroes.a.party, null);
  assert.deepEqual(g.heroes.a.equip, {});
  assert.deepEqual(g.player.inventory.items, [{ id: 'cap', count: 2 }, { id: 'coat', count: 1 }]);
  assert.deepEqual(g.player.roles, { surgeon: null, steward: 'b' });
  assert.equal(g.player.bonds.length, 1);
  assert.equal(g.player.annals.length, 1);
});

test('clashing personalities alone never force departures, and recovering from hunger rescinds the ultimatum', () => {
  const g = setup(); clash(g);
  run(g, 150);
  assert.equal(g.notices.length, 0);
  g.parties.p.starving = true;
  run(g, 1);
  assert.ok(g.player.bonds[0].warning);
  g.parties.p.starving = false;
  run(g, 7);
  assert.equal(g.player.bonds[0].warning, undefined);
  g.heroes.a.relation = -5; g.heroes.a.tale = { stage: 'go' };
  run(g, 10);
  assert.equal(g.player.companions.length, 2);
  assert.equal(g.notices.length, 1);
});

test('the actual camp speakers react to favouritism and reconciliation before their first dawn', () => {
  const g = setup(3), pair = [g.heroes.c, g.heroes.a];
  campBond(g, pair, 'rivals', { sideA: 4 });
  campBond(g, pair, 'rivals', { sideB: 4 });
  assert.equal(bondRows(g)[0].kind, 'rivals');
  assert.equal(g.player.cheer[0].v, -1);
  campBond(g, pair, 'brawl', { relComp: 3 });
  assert.equal(g.player.bonds[0].score, 0);
  assert.equal(g.player.cheer.length, 0);
  assert.equal(g.player.annals.length, 1);
});

test('a sworn veteran can make friends and rivals, but keeps the oath even during a feud', () => {
  const g = setup(3);
  delete g.heroes.a.wanderer;
  g.heroes.a.rise = { rank: 'companion' };
  g.heroes.a.relation = -5;
  clash(g);
  run(g, 60);
  assert.equal(bondRows(g).find(({ b }) => b.id === 'b').kind, 'rivals');
  assert.equal(bondRows(g).find(({ a, b }) => a.id === 'a' && b.id === 'c').kind, 'friends');
  assert.equal(g.notices.length, 0);
  g.parties.p.prisonerHold = 12;
  run(g, 5);
  assert.equal(g.player.cheer.length, 0);
  assert.ok(g.player.bonds.every(r => r.days === 60));
});
