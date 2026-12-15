import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aidCivilians, civilianReport, civiliansDay } from '../src/sim/civilians.js';
import { Game } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer } from '../src/sim/player.js';
import { deserialize, serialize } from '../src/sim/save.js';
import { FOOD_IDS } from '../src/data/goods.js';

function setup() {
  const s = { id: 't', name: 'Hisar', kind: 'town', x: 0, y: 0, owner: 'c', foodStock: 3, prosperity: 3600,
    militia: 30, security: 45, loyalty: 50, siege: { by: 'enemy', start: 23, assaultAt: 100 } };
  const g = { player: { clan: 'c', partyId: 'me', gold: 2200, inventory: { goods: { [FOOD_IDS[0]]: 4, [FOOD_IDS[1]]: 2 } } },
    day: 1, hour: 0, settlements: { t: s }, parties: { me: { id: 'me', x: 0, y: 1 }, enemy: {} },
    playerKingdomId: () => null, notices: [], notify(text) { this.notices.push(text); } };
  return { g, s };
}

test('full days consume the civilian share only once, deep hunger carries real costs and one alert', () => {
  const { g, s } = setup();
  assert.equal(civilianReport(g, s).need, 3);
  assert.equal(s.siege.civilians, undefined);
  civiliansDay(g);
  assert.equal(s.foodStock, 3);
  g.day++;
  civiliansDay(g); civiliansDay(g);
  assert.equal(s.foodStock, 0);
  assert.equal(s.siege.civilians.days, 1);
  for (let i = 0; i < 6; i++) { g.day++; civiliansDay(g); }
  assert.equal(s.siege.civilians.hunger, 100);
  assert.ok(s.loyalty < 50 && s.prosperity < 3600 && s.militia < 30 && s.security < 45);
  assert.equal(g.notices.length, 1);
});

test('local food transfers are atomic, cannot overfill stores or repeat on the same day', () => {
  const { g, s } = setup();
  const goods = g.player.inventory.goods;
  g.parties.me.x = 100;
  assert.equal(aidCivilians(g, null, s, 'bread'), false);
  g.parties.me.x = 0;
  s.foodStock = 38;
  assert.equal(aidCivilians(g, null, s, 'bread'), false);
  assert.equal(Object.keys(goods).length, 2);
  s.foodStock = 3;
  assert.ok(aidCivilians(g, null, s, 'bread'));
  assert.deepEqual(goods, {});
  assert.equal(s.foodStock, 9);
  assert.equal(aidCivilians(g, null, s, 'guild'), false);
  assert.equal(g.player.gold, 2200);
  g.day++;
  assert.ok(aidCivilians(g, null, s, 'guild'));
  assert.equal(s.foodStock, 21);
  assert.equal(g.player.gold, 1820);
  g.day++;
  assert.equal(aidCivilians(g, null, s, 'guild'), false);
});

test('elders negotiate exactly twelve hours once, with no access after a siege ends or changes sides', () => {
  const { g, s } = setup();
  assert.equal(aidCivilians(g, null, s, 'safe'), false);
  assert.ok(aidCivilians(g, null, s, 'truce'));
  g.day++;
  assert.equal(s.siege.assaultAt, 112);
  assert.equal(aidCivilians(g, null, s, 'truce'), false);
  assert.equal(g.player.gold, 1650);
  s.owner = 'other';
  assert.equal(civilianReport(g, s), null);
  g.playerKingdomId = () => 'realm';
  g.kingdomOfSettlement = () => ({ id: 'realm' });
  assert.ok(aidCivilians(g, null, s, 'shelter'));
  s.siege = null;
  assert.equal(aidCivilians(g, null, s, 'bread'), false);
});

test('a pledge survives saving and actual negotiated capture uses the normal ownership and siege cleanup paths', () => {
  let g = new Game(4242);
  g.ensureRealmsAround(0, 0);
  let s = Object.values(g.settlements).find(x => x.kind === 'town');
  createPlayer(g, { name: 'Usta', culture: s.culture, x: s.x, y: s.y, gold: 50000 });
  let p = g.parties[g.player.partyId];
  p.besieging = s.id;
  s.siege = { byPlayer: true, by: p.id, start: g.day * 24 + g.hour };
  s.foodStock = 0;
  s.garrison = []; s.militia = 0;
  assert.equal(aidCivilians(g, new Sim(g), s, 'terms'), false);
  assert.ok(aidCivilians(g, null, s, 'safe'));
  g = deserialize(serialize(g)); s = g.settlements[s.id]; p = g.parties[p.id];
  const sim = new Sim(g);
  assert.ok(s.siege.civilians.safe);
  for (let i = 0; i < 4; i++) { g.day++; civiliansDay(g, sim); }
  p.troops = [{ id: 'sample', count: 19, wounded: 0, xp: 0 }];
  assert.equal(aidCivilians(g, sim, s, 'terms'), false);
  p.troops[0].count = 40;
  const before = g.player.gold;
  assert.ok(aidCivilians(g, sim, s, 'terms'));
  assert.equal(s.owner, g.player.clan);
  assert.equal(s.loyalty, 50);
  assert.equal(s.siege, null);
  assert.equal(p.besieging, null);
  assert.ok(g.player.gold < before);
  assert.equal(aidCivilians(g, sim, s, 'terms'), false);
});
