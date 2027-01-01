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

test('an assault applies losses to every matching row and only trains troops able to fight',()=>{
  const garrison={troops:[{id,count:2,wounded:0},{id,count:12,wounded:2,xp:1},{id,count:4,wounded:4,xp:2}]};
  const res={casualties:{defender:{[id]:{killed:5,captured:1,wounded:3}}},xp:{defender:{[id]:20}}};
  const [lost]=shareCasualties([garrison],res,'defender');
  assert.deepEqual(lost,{killed:5,wounded:3});
  assert.equal(garrison.troops.reduce((n,t)=>n+t.count,0),12);
  assert.equal(garrison.troops.reduce((n,t)=>n+t.wounded,0),9);
  assert.ok(garrison.troops.every(t=>Number.isFinite(t.xp)&&t.wounded<=t.count));
  assert.equal(garrison.troops.at(-1).xp,2);
});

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
