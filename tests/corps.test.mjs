import test from 'node:test';
import assert from 'node:assert/strict';
import { stackFor } from '../src/sim/sim.js';
import { createBattle, sideStrength } from '../src/sim/combat.js';
import { Game, addTroops, troopCount } from '../src/sim/game.js';
import { createPlayer, playerParty, playerClan, upgradeTroops } from '../src/sim/player.js';
import { TROOPS, TROOP_IDS, CORPS_TREES, troopPower, upgradeSources } from '../src/data/troops.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { CORPS, muster, foundCorps, recruitCorps, trainCorps, corpsLimit } from '../src/sim/corps.js';

function fixture() {
  const g = new Game(122);
  createPlayer(g, { name: 'Ay', culture: 'steppe', startTroops: 0, gold: 10000, x: 4, y: 9 });
  playerClan(g).tier = 1;
  addTroops(playerParty(g), 'west_recruit', 12, 4, 120);
  addTroops(playerParty(g), 'north_recruit', 8);
  return g;
}

test('legacy saves can found one validated corps without leaking across campaigns', () => {
  const g = deserialize(serialize(fixture())), spec = { name: 'Gök   Atlılar', school: 'rider', dress: 3 };
  for (const opt of [{ name: '<script>' }, { school: 'constructor' }, { field: '#000' }, { dress: 7 }]) {
    assert.equal(foundCorps(g, { ...spec, ...opt }), false);
  }
  assert.equal(g.player.gold, 10000);
  g.player.gold = 0;
  assert.equal(foundCorps(g, spec), false);
  g.player.gold = 10000;
  assert.ok(foundCorps(g, spec));
  assert.equal(g.player.corps.name, 'Gök Atlılar');
  assert.equal(foundCorps(g, spec), false);
  assert.equal(g.player.gold, 10000 - CORPS.price);
  assert.ok(!fixture().player.corps);
});

test('enrolment transfers healthy troops and proportional XP without exceeding the cap', () => {
  const g = fixture(), p = playerParty(g);
  foundCorps(g, { name: 'Alpler' });
  assert.equal(muster(g).available, 16);
  for (const n of [0, -1, 1.5, NaN, corpsLimit(g) + 1]) assert.equal(recruitCorps(g, n), false);
  assert.ok(recruitCorps(g, corpsLimit(g)));
  assert.equal(recruitCorps(g), false);
  assert.equal(troopCount(p), 20);
  assert.equal(p.troops[0].count, 4);
  assert.equal(p.troops[0].wounded, 4);
  assert.equal(p.troops[0].xp, 40);
  assert.equal(p.troops.at(-1).xp, 80);
});

test('drills recheck funds and custody, survive a save and never double charge', () => {
  let g = fixture();
  foundCorps(g, { name: 'Turnalar' });
  recruitCorps(g, 1);
  g.player.gold = 0;
  assert.equal(trainCorps(g), false);
  g.player.gold = 100;
  g.player.enlisted = true;
  assert.equal(trainCorps(g), false);
  g.player.enlisted = false;
  assert.ok(trainCorps(g));
  const saved = g.player.corps;
  g = deserialize(serialize(g));
  assert.deepEqual(g.player.corps, saved);
  assert.equal(trainCorps(g), false);
  for (let i = 0; i < 2; i++) { g.day++; assert.ok(trainCorps(g)); }
  g.day++;
  assert.equal(trainCorps(g), false);
  assert.equal(g.player.gold, 100 - 3 * CORPS.drill);
  assert.ok(upgradeTroops(g, ...CORPS_TREES.guard.slice(0, 2), 1));
});

test('all six paths promote through native combat stacks without inflating power or polluting public trees', () => {
  for (const [school, tree] of Object.entries(CORPS_TREES)) {
    for (const branch of [2, 4]) {
      const g = fixture();
      foundCorps(g, { school, name: 'Gökbörüler' });
      recruitCorps(g, 1);
      for (const i of [1, branch, branch + 1]) {
        const from = playerParty(g).troops.at(-1), to = tree[i], tr = TROOPS[to];
        from.xp = TROOPS[from.id].xpToUpgrade;
        assert.deepEqual(upgradeSources(to), [from.id]);
        assert.ok(!TROOP_IDS.includes(to));
        assert.equal(upgradeTroops(g, from.id, to, 1), 1);
        assert.equal(troopPower(to), troopPower(tr.model));
        assert.equal(tr.wage, TROOPS[tr.model].wage);
        const army = id => ({ troops: [stackFor({ id, count: 16, wounded: 2 })] });
        const battle = createBattle({ attacker: army(to), defender: army(tr.model) });
        assert.ok(sideStrength(battle, 'attacker') > 0);
        assert.equal(sideStrength(battle, 'attacker'), sideStrength(battle, 'defender'));
      }
      assert.equal(trainCorps(g), false);
    }
  }
});
