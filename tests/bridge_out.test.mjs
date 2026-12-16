import { test } from 'node:test';
import assert from 'node:assert';
import { Game } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer } from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { PathFinder } from '../src/sim/pathfind.js';
import { buildBridgeArrays } from '../src/render/bridgeMeshes.js';
import * as B from '../src/sim/bridges.js';

// a game whose player stands beside a town or castle that has a bridge
function setup(seed = 5151) {
  const g = new Game(seed); g.ensureRealmsAround(0, 0);
  const s = Object.values(g.settlements).find(x => B.bridgeOf(g, x));
  assert.ok(s, 'some town or castle has a bridge');
  createPlayer(g, { name: 'Usta', culture: s.culture, x: s.x + 3, y: s.y + 3, gold: 2000 });
  const pp = g.parties[g.player.partyId]; pp.inSettlement = null;
  return { g, s, br: B.bridgeOf(g, s), pp };
}
const alwaysRng = { chance: () => true, next: () => 0.5 };

test('a fallen bridge is gone from the world: no deck, water to wade, paths re-priced', () => {
  const { g, br } = setup();
  const pf = new PathFinder(g.world);
  assert.equal(g.world.bridgeOn(br.cx, br.cy)?.id, br.id);
  const before = pf.speedAt(br.cx, br.cy), v0 = g.world.bridgeVersion;
  assert.ok(g.world.setBridgesOut([br.site]));
  assert.ok(g.world.bridgeVersion > v0);
  assert.equal(g.world.bridgeOn(br.cx, br.cy), null);
  assert.notEqual(g.world.crossing(br.cx, br.cy), 'bridge');
  if (g.world.height(br.cx, br.cy) < 0) assert.ok(pf.speedAt(br.cx, br.cy) < before, 'the path finder forgot the old bridge');
  assert.equal(g.world.setBridgesOut([br.site]), false, 'same set: nothing to redo');
  g.world.setBridgesOut([]);
  assert.equal(g.world.bridgeOn(br.cx, br.cy)?.id, br.id);
});

test('a storm near you can take a bridge; it stands again in its time, and a save remembers it', () => {
  const { g, s, br } = setup();
  g.weatherAt = () => 'storm';
  const out = B.bridgeDay(g, alwaysRng);
  assert.ok(out.fell, 'a bridge fell');
  const f = out.fell, fb = B.bridgeOf(g, f);
  assert.ok(B.isBridgeOut(g, f) && g.world.bridgesOut.has(f.id));
  assert.ok(g.notices.some(n => /köprü/i.test(n.text)) || (g.player.news || []).length);
  assert.equal(B.bridgeDay(g, alwaysRng).fell?.id === f.id, false, 'a fallen bridge does not fall twice');
  // save and load: the world learns again which bridges are down
  const g2 = deserialize(serialize(g)); new Sim(g2);
  assert.ok(g2.world.bridgesOut.has(f.id));
  assert.equal(g2.world.bridgeOn(fb.cx, fb.cy), null);
  // the town rebuilds it
  g.day = f.bridgeOut; g.weatherAt = () => 'clear';
  const r = B.bridgeDay(g, alwaysRng);
  assert.ok(r.rebuilt.includes(f));
  assert.ok(!B.isBridgeOut(g, f) && !g.world.bridgesOut.has(f.id));
  // and a mended bridge is spared the next storm
  g.weatherAt = () => 'storm';
  assert.equal(B.washoutChance(g, f, fb), 0);
  void s; void br;
});

test('stone stands better than boats; calm days take nothing', () => {
  const { g, s, br } = setup();
  g.weatherAt = () => 'clear'; assert.equal(B.washoutChance(g, s, br), 0);
  g.weatherAt = () => 'storm';
  const st = B.washoutChance(g, s, { ...br, style: 'stone' }), bo = B.washoutChance(g, s, { ...br, style: 'boats' });
  assert.ok(st > 0 && bo > st);
  g.weatherAt = () => 'rain'; g.day = 0;
  assert.ok(g.season !== 'spring' || B.washoutChance(g, s, br) > 0);
});

test('paying the masons opens the bridge at once; the toll keeper and the lord remember', () => {
  const { g, s } = setup();
  s.bridgeOut = g.day + 15; B.syncBridgesOut(g);
  const o = B.repairOffer(g, s); assert.ok(o && o.cost > 0 && o.days === 15);
  const gold = g.player.gold;
  assert.ok(B.repairBridge(g, s));
  assert.equal(g.player.gold, gold - o.cost);
  assert.ok(!B.isBridgeOut(g, s) && !g.world.bridgesOut.has(s.id));
  assert.equal(s.bridgePatron, g.player.clan);
  assert.ok(g.player.bridges.includes(s.id));
  assert.equal(B.repairOffer(g, s), null);
  const lord = g.heroes[g.clans[s.owner]?.leader];
  if (lord && s.owner !== g.player.clan) assert.ok((lord.memories || []).some(m => m.kind === 'bridge'));
  // too poor to pay: no mending
  s.bridgeOut = g.day + 5; g.player.gold = 0;
  assert.equal(B.repairBridge(g, s), null);
});

test('a broken span is drawn with its gap, rubble and barricades, for every kind of bridge', () => {
  const { br } = setup();
  for (const style of ['stone', 'pointed', 'timber', 'boats']) {
    const b = { ...br, style };
    const whole = buildBridgeArrays(b, 1), broken = buildBridgeArrays(b, 1, true);
    assert.ok(broken.triCount > 50, style + ' broken has geometry');
    assert.notEqual(broken.triCount, whole.triCount, style + ' differs when broken');
    for (const v of broken.arrays.position) assert.ok(Number.isFinite(v), style + ' finite');
  }
});

test('the supervised bridge stays down until the builders finish, without a second payment',()=>{
  const {g,s}=setup();
  g.hour=16;
  s.bridgeOut=g.day+12;
  B.syncBridgesOut(g);
  const gold=g.player.gold;
  const order=B.repairBridge(g,s,true);
  assert.ok(order && B.isBridgeOut(g,s));
  assert.equal(B.repairBridge(g,s,true),null);
  assert.equal(g.player.gold,gold-order.cost);
  g.day++;g.hour=0;g.weatherAt=()=>'clear';
  B.bridgeDay(g,g.simRng);
  assert.ok(!B.isBridgeOut(g,s) && !g.world.bridgesOut.has(s.id));
});
