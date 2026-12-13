// Run: node --test tests/allies.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { autoResolve } = await import('../src/sim/combat.js');
const { stackFor, shareCasualties } = await import('../src/sim/sim.js');
const { TROOPS } = await import('../src/data/troops.js');

const id = Object.keys(TROOPS)[0];
const party = count => ({ troops: [{ id, count, wounded: 0, xp: 0 }] });
const side = parties => ({ troops: parties.flatMap(p => p.troops.map(stackFor)), leader: {}, morale: 70 });
const total = (r, k) => r.totals[k].killed + r.totals[k].wounded + r.totals[k].captured;

test('allies with the same troop type keep every loss, and share it instead of repeating it', () => {
  for (let seed = 1; seed < 20; seed++) {
    const a = party(30), b = party(30), foe = party(70);
    const res = autoResolve({ attacker: side([a, b]), defender: side([foe]), seed });
    const c = res.casualties.attacker[id];
    assert.equal(c.killed + c.wounded + (c.captured || 0), total(res, 'attacker'), 'seed ' + seed);
    const dead = res.totals.attacker.killed + res.totals.attacker.captured;
    const lost = shareCasualties([a, b], res, 'attacker');
    assert.ok(Math.abs(lost[0].killed - lost[1].killed) <= 1, 'equal stacks lose alike, seed ' + seed);
    const left = [a, b].reduce((n, p) => n + (p.troops[0]?.count || 0), 0);
    assert.equal(60 - left, dead, 'seed ' + seed);
  }
});
