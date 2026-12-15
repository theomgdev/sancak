import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { createPlayer } from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { buildSaray, manageSaray, guestOffer, sarayDay, SARAY_COST } from '../src/sim/saray.js';

function setup() {
  const g = new Game(4242);
  g.ensureRealmsAround(0, 0);
  const s = Object.values(g.settlements).find(t => t.kind === 'town');
  createPlayer(g, { name: 'Usta', culture: s.culture, x: s.x, y: s.y, gold: 30000 });
  s.market.grain = 250;
  g.player.inventory.goods.grain = 10;
  return { g, s };
}
const sim = { price: () => 10 };
function run(g, days) {
  for (let i = 0; i < days; i++) { g.day++; sarayDay(g, sim); }
}

test('a plot is local, unique and paid once, and a real save retains the gate and guest account', () => {
  const { g, s } = setup();
  const p = g.parties[g.player.partyId], before = g.player.gold;
  p.x += 60;
  assert.equal(buildSaray(g, s), false);
  p.x = s.x;
  assert.ok(buildSaray(g, s));
  assert.equal(buildSaray(g, s), false);
  assert.equal(g.player.gold, before - SARAY_COST);
  run(g, 3);
  const copy = deserialize(serialize(g));
  assert.ok(copy.settlements[s.id].saray);
  sarayDay(copy, sim);
  assert.deepEqual(copy.player.inns, g.player.inns);
  run(g, 30); run(copy, 30);
  assert.deepEqual(copy.player.inns, g.player.inns);
  const h = g.player.inns[0];
  assert.equal(g.player.gold, before - SARAY_COST + h.earned);
  assert.equal(h.log.length, 14);
  assert.ok(h.earned > 0);
});

test('real caravan traffic supports the stable, the private pantry precedes the market and sieges pause operation', () => {
  const { g, s } = setup();
  buildSaray(g, s);
  const h = g.player.inns[0];
  g.makeParty('caravan', s.x, s.y, {});
  for (const id of ['rooms', 'stable', 'kitchen', 'keeper']) {
    assert.ok(manageSaray(g, s, id));
    assert.equal(manageSaray(g, s, id), false);
  }
  assert.ok(manageSaray(g, s, 'supply'));
  assert.equal(g.player.inventory.goods.grain, 5);
  run(g, 1);
  assert.ok(h.last.caravans && h.last.fed && h.grain < 5);
  assert.equal(s.market.grain, 250);
  s.siege = { by: 'enemy' };
  const before = g.player.gold;
  run(g, 2);
  assert.equal(g.player.gold, before);
  assert.equal(h.last, null);
  assert.equal(manageSaray(g, s, 'supply'), false);
  s.siege = null;
  run(g, 8);
  assert.ok(s.market.grain < 250);
});

test('an offer is final, one trade or aid per traveller, and closed inns cannot mint income', () => {
  const { g, s } = setup();
  buildSaray(g, s);
  const h = g.player.inns[0];
  run(g, 3);
  const offer = guestOffer(h.guest);
  const goods = g.player.inventory.goods, amount = goods[offer.good] || 0;
  assert.ok(manageSaray(g, s, 'trade'));
  assert.equal(goods[offer.good], amount + 3);
  assert.equal(manageSaray(g, s, 'help'), false);
  run(g, h.next - g.day);
  const before = h.reputation;
  assert.ok(manageSaray(g, s, 'help'));
  assert.equal(h.reputation, before + 9);
  manageSaray(g, s, 'shut');
  const balance = g.player.gold;
  run(g, 30);
  assert.equal(g.player.gold, balance);
});
