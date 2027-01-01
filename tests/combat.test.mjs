// Run: node --test tests/combat.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TACTICS, FIELD_TACTICS, SIEGE_ATTACK_TACTICS, SIEGE_DEFEND_TACTICS, createBattle, aiChooseTactic, runPhase,
  autoResolve, retreat, battleResult, availableTactics, tacticEdge, sideStrength, preparedTactic,
} from '../src/sim/combat.js';

const RANGED = ['arc', 'xbow', 'harc', 'skirm'], MOUNTED = ['cav', 'hcav', 'harc'];
const stack = (id, cls, tier, count, wounded = 0) => ({
  id, name: id, tier, cls, mounted: MOUNTED.includes(cls), hp: 30 + tier * 12, atk: 4 + tier * 4, def: 3 + tier * 4,
  rng: RANGED.includes(cls) ? 4 + tier * 4 : 0, spd: MOUNTED.includes(cls) ? 9 : 5, count, wounded, culture: 'west',
});
const side = (name, troops, o = {}) => ({
  name, color: '#7a1f1f', isPlayer: false, leader: { name: name + ' Bey', tactics: 60, leadership: 60 },
  heroes: [], troops, morale: 70, ...o,
});
const army = (p, m = 1, o = {}) => side(p, [
  stack(p + '_inf', 'inf', 3, Math.round(50 * m)), stack(p + '_spr', 'spear', 2, Math.round(30 * m)),
  stack(p + '_shd', 'shield', 3, Math.round(20 * m)), stack(p + '_arc', 'arc', 3, Math.round(30 * m)),
  stack(p + '_cav', 'cav', 4, Math.round(15 * m)), stack(p + '_hca', 'hcav', 5, Math.round(6 * m)),
], o);
const setup = (seed, o = {}) => ({
  attacker: army('a', 1, { isPlayer: true, heroes: [{ id: 'h1', name: 'Alp', power: 50, hp: 100 }] }),
  defender: army('d', 1, { heroes: [{ id: 'h2', name: 'Bora', power: 45, hp: 90 }] }),
  terrain: 'plains', timeOfDay: 13, weather: 'clear', seed, ...o,
});
const SIEGE = { wallLevel: 2, wallHp: 1, engines: { ladders: 6, ram: true, towers: 1, trebuchets: 1 }, defenderAdvantage: 0.2 };

function winRate(mk, n = 60) {
  const w = { attacker: 0, defender: 0, null: 0 };
  for (let s = 1; s <= n; s++) w[autoResolve(mk(s)).winner]++;
  return w;
}
function deepFinite(o, path = '') {
  if (typeof o === 'number') { assert.ok(Number.isFinite(o), `non-finite at ${path}: ${o}`); return; }
  if (o && typeof o === 'object') for (const k in o) deepFinite(o[k], path + '.' + k);
}
function checkCasualtyBounds(setupObj, res) {
  for (const k of ['attacker', 'defender']) {
    for (const st of setupObj[k].troops) {
      const c = res.casualties[k][st.id] || { killed: 0, wounded: 0 };
      assert.ok(c.killed >= 0 && c.wounded >= 0, 'negative casualties');
      assert.ok(c.killed + c.wounded + (c.captured || 0) <= st.count - st.wounded, `casualties exceed fit men for ${st.id}`);
      const sv = res.survivors[k].find(s => s.id === st.id);
      const total = sv ? sv.count : 0;
      assert.equal(total, st.count - c.killed - (c.captured || 0), 'survivor count mismatch ' + st.id);
      if (sv) assert.ok(sv.wounded <= sv.count && sv.wounded >= 0);
    }
  }
}

test('tactics table is well formed', () => {
  for (const id of [...FIELD_TACTICS, ...SIEGE_ATTACK_TACTICS, ...SIEGE_DEFEND_TACTICS]) {
    const t = TACTICS[id];
    assert.ok(t && t.id === id && t.name && t.desc && typeof t.icon === 'string');
    assert.ok(t.mods && t.mods.melee && t.mods.ranged && t.mods.taken);
  }
  // rock-paper-scissors relations
  assert.ok(tacticEdge('hold', 'charge') > 0);
  assert.ok(tacticEdge('flank', 'hold') > 0);
  assert.ok(tacticEdge('cavalry', 'volley') > 0);
  assert.ok(tacticEdge('feint', 'charge') > 0);
  assert.ok(tacticEdge('charge', 'volley') > 0);
  assert.equal(tacticEdge('charge', 'hold'), -tacticEdge('hold', 'charge'));
  assert.ok(tacticEdge('man_walls', 'assault', 'defender', true) > 0);
  assert.ok(tacticEdge('sally', 'gate', 'defender', true) > 0);
});

test('big army beats small army', () => {
  const w = winRate(s => ({ ...setup(s), attacker: army('a', 3), defender: army('d', 1) }), 40);
  assert.ok(w.attacker >= 38, JSON.stringify(w));
  const w2 = winRate(s => ({ ...setup(s), attacker: army('a', 1), defender: army('d', 3) }), 40);
  assert.ok(w2.defender >= 38, JSON.stringify(w2));
});

test('quality matters: few veterans beat many recruits', () => {
  const w = winRate(s => ({ ...setup(s), attacker: side('v', [stack('v', 'inf', 6, 50)]), defender: side('r', [stack('r', 'inf', 1, 120)]) }), 30);
  assert.ok(w.attacker >= 25, JSON.stringify(w));
});

test('class matchups: spears vs cavalry, cavalry vs archers, horse archers prefer open ground', () => {
  const sp = winRate(s => ({ ...setup(s), attacker: side('s', [stack('s', 'spear', 3, 100)]), defender: side('c', [stack('c', 'cav', 3, 100)]) }), 30);
  assert.ok(sp.attacker > sp.defender, 'spears should beat equal cavalry ' + JSON.stringify(sp));
  const ca = winRate(s => ({ ...setup(s), attacker: side('c', [stack('c', 'cav', 3, 60)]), defender: side('a', [stack('a', 'arc', 3, 100)]) }), 30);
  assert.ok(ca.attacker > ca.defender, 'cavalry should ride down archers ' + JSON.stringify(ca));
  const mk = terr => s => ({ ...setup(s), terrain: terr, attacker: side('h', [stack('h', 'harc', 3, 60)]), defender: side('i', [stack('i', 'inf', 3, 100)]) });
  assert.ok(winRate(mk('steppe'), 30).attacker > winRate(mk('forest'), 30).attacker);
});

test('rain weakens archers', () => {
  let dry = 0, wet = 0;
  for (let s = 1; s <= 20; s++) {
    const mk = weather => ({ ...setup(s), weather, attacker: side('a', [stack('a', 'arc', 3, 100)]), defender: side('d', [stack('d', 'shield', 3, 60)]) });
    const b1 = createBattle(mk('clear')), b2 = createBattle(mk('rain'));
    const r1 = runPhase(b1, 'volley', 'hold'), r2 = runPhase(b2, 'volley', 'hold');
    dry += Object.values(r1.casualties.defender).reduce((a, c) => a + c.killed + c.wounded, 0);
    wet += Object.values(r2.casualties.defender).reduce((a, c) => a + c.killed + c.wounded, 0);
  }
  assert.ok(wet < dry, `rain ${wet} vs clear ${dry}`);
});

test('siege: walls give the defender a large advantage', () => {
  const mk = sg => s => ({ ...setup(s), siege: sg, attacker: army('a', 2), defender: army('d', 1) });
  const field = winRate(mk(undefined), 30);
  const walls = winRate(mk({ ...SIEGE, engines: { ladders: 0, ram: false, towers: 0, trebuchets: 0 } }), 30);
  assert.ok(field.attacker >= 27, 'field ' + JSON.stringify(field));
  assert.ok(walls.defender >= 25, 'walls ' + JSON.stringify(walls));
  // a crushing host with engines can still take the castle
  const big = winRate(s => ({ ...setup(s), siege: SIEGE, attacker: army('a', 5), defender: army('d', 1) }), 20);
  assert.ok(big.attacker >= 15, 'big siege ' + JSON.stringify(big));
  // higher walls hold better
  const lvl = wl => winRate(s => ({ ...setup(s), siege: { ...SIEGE, wallLevel: wl }, attacker: army('a', 3), defender: army('d', 1) }), 30).defender;
  assert.ok(lvl(3) >= lvl(1));
});

test('siege machinery: ram breaks the gate, trebuchets damage walls', () => {
  const b = createBattle({ ...setup(9), siege: { ...SIEGE, engines: { ladders: 0, ram: true, towers: 0, trebuchets: 3 } }, attacker: army('a', 4) });
  const r1 = runPhase(b, 'bombard', 'man_walls');
  assert.ok(b.siege.wallHp < 1);
  assert.ok(r1.events.some(e => e.type === 'bombard'));
  let guard = 0;
  while (!b.siege.gateBroken && !b.over && b.siege.engines.ram && guard++ < 8) runPhase(b, 'gate', 'man_walls');
  if (b.siege.engines.ram) assert.ok(b.siege.gateBroken || b.over);
  assert.ok(b.siege.gateHp < 1);
});

test('deterministic from seed', () => {
  const a = JSON.stringify(autoResolve(setup(1234)));
  const b = JSON.stringify(autoResolve(setup(1234)));
  assert.equal(a, b);
  const s1 = createBattle(setup(77)), s2 = createBattle(setup(77));
  const p1 = runPhase(s1, 'charge', 'hold'), p2 = runPhase(s2, 'charge', 'hold');
  assert.equal(JSON.stringify(p1), JSON.stringify(p2));
  // battle state is JSON-safe and can be resumed after a round trip
  const s3 = JSON.parse(JSON.stringify(s1));
  assert.equal(JSON.stringify(runPhase(s3, 'flank', 'volley')), JSON.stringify(runPhase(s2, 'flank', 'volley')));
  // different seeds give different stories
  const outs = new Set(); for (let s = 1; s <= 6; s++) outs.add(JSON.stringify(autoResolve(setup(s)).casualties));
  assert.ok(outs.size > 1);
});

test('no NaN and casualties never exceed counts across many scenarios', () => {
  const terrains = ['plains', 'forest', 'hills', 'snow', 'desert', 'steppe', 'marsh', 'taiga'];
  const weathers = ['clear', 'rain', 'snow', 'fog'];
  for (let s = 1; s <= 80; s++) {
    const st = {
      ...setup(s * 7919, { terrain: terrains[s % 8], weather: weathers[s % 4], timeOfDay: (s * 5) % 24 }),
      attacker: army('a', 0.2 + (s % 7) * 0.6, { isPlayer: s % 2 === 0, morale: (s * 13) % 100 }),
      defender: army('d', 0.2 + (s % 5) * 0.7, { morale: (s * 31) % 100 }),
    };
    st.attacker.troops[0].wounded = Math.floor(st.attacker.troops[0].count / 3);
    if (s % 3 === 0) st.siege = { ...SIEGE, wallLevel: 1 + (s % 3), wallHp: (s % 10) / 10 };
    const r = autoResolve(st);
    deepFinite(r);
    checkCasualtyBounds(st, r);
    assert.ok(['attacker', 'defender', null].includes(r.winner));
    assert.ok(r.phases >= 1 && r.phases <= 9);
    for (const id in r.heroWounds) assert.ok(r.heroWounds[id] >= 0 && r.heroWounds[id] <= 100);
  }
});

test('runPhase returns a usable animation timeline', () => {
  const b = createBattle(setup(5));
  const r = runPhase(b, 'charge', 'volley');
  assert.ok(r.events.length > 5);
  for (let i = 0; i < r.events.length; i++) {
    const e = r.events[i];
    assert.ok(e.t >= 0 && e.t <= 1, 'event time');
    if (i) assert.ok(e.t >= r.events[i - 1].t, 'sorted');
  }
  // death events add up to the casualty table
  for (const k of ['attacker', 'defender']) {
    const sum = {};
    for (const e of r.events) if (e.type === 'death' && e.side === k) { sum[e.stackId] = (sum[e.stackId] || 0) + e.killed + e.wounded; }
    for (const id in r.casualties[k]) assert.equal(sum[id] || 0, r.casualties[k][id].killed + r.casualties[k][id].wounded);
  }
  assert.ok(r.log.length >= 2 && r.log.every(l => typeof l === 'string'));
  assert.ok(typeof r.moraleDelta.attacker === 'number');
});

test('battle ends within max phases', () => {
  const st = { ...setup(3), attacker: side('a', [stack('a', 'shield', 3, 80)]), defender: side('d', [stack('d', 'shield', 3, 80)]) };
  const b = createBattle(st);
  let n = 0;
  while (!b.over) { runPhase(b, 'hold', 'hold'); n++; assert.ok(n <= 6); }
  assert.ok(b.winner);
  const after = runPhase(b, 'charge', 'charge');
  assert.equal(after.events.length, 0);
});

test('AI picks valid tactics; invalid requests fall back', () => {
  const b = createBattle({ ...setup(1), attacker: side('a', [stack('a', 'inf', 2, 40)]) });
  const av = availableTactics(b, 'attacker');
  assert.equal(av.find(t => t.id === 'volley').available, false);
  assert.equal(av.find(t => t.id === 'cavalry').available, false);
  const pick = aiChooseTactic(b, 'attacker');
  assert.ok(av.find(t => t.id === pick).available);
  const r = runPhase(b, 'volley', 'nonsense');
  assert.notEqual(r.tactics.attacker, 'volley');
  assert.ok(FIELD_TACTICS.includes(r.tactics.defender));
  const sb = createBattle({ ...setup(1), siege: SIEGE });
  assert.ok(SIEGE_ATTACK_TACTICS.includes(aiChooseTactic(sb, 'attacker')));
  assert.ok(SIEGE_DEFEND_TACTICS.includes(aiChooseTactic(sb, 'defender')));
});

test('field preparation lasts one phase, is symmetric, and a printed counter breaks it', () => {
  const b = createBattle(setup(21));
  const card = id => availableTactics(b, 'attacker').find(t => t.id === id);
  assert.equal(card('hold').prepares, 'volley');
  assert.equal(preparedTactic(b, 'attacker'), null);
  runPhase(b, 'hold', 'feint');
  assert.ok(card('volley').prepared);
  assert.ok(card('volley').losesTo.includes('charge'));
  const restored = JSON.parse(JSON.stringify(b));
  const second = runPhase(b, 'volley', 'charge');
  assert.deepEqual(second.preparations, { attacker: 'broken', defender: 'used' });
  assert.deepEqual(second, runPhase(restored, 'volley', 'charge'));
  assert.equal(card('volley').prepared, false);
  assert.equal(preparedTactic(b, 'attacker'), 'flank');
  assert.deepEqual(runPhase(b, 'hold', 'hold').preparations, { defender: 'used' });
  b.phase = b.maxPhases - 1;
  assert.ok(availableTactics(b, 'attacker').every(t => t.prepares === null));
});

test('preparation rechecks casualties and never carries into sieges or a finished fight', () => {
  const b = createBattle(setup(9));
  runPhase(b, 'hold', 'hold');
  b.sides.attacker.troops.find(s => s.cls === 'arc').fit = 0;
  assert.equal(preparedTactic(b, 'attacker'), 'charge');
  assert.equal(preparedTactic(b, 'defender'), 'volley');
  b.over = true;
  assert.equal(preparedTactic(b, 'attacker'), null);
  const siege = createBattle(setup(9, { siege: SIEGE }));
  runPhase(siege, 'volley', 'volley');
  for (const k of ['attacker', 'defender']) {
    assert.ok(availableTactics(siege, k).every(t => !t.prepared && !t.prepares));
  }
});

test('preparation changes casualties, and disruption completely removes that benefit', () => {
  let ordinary = 0, prepared = 0;
  for (let seed = 1; seed <= 64; seed++) {
    const compare = (ready, response) => {
      const b = createBattle(setup(seed));
      b.phase = 1;
      b.sides.attacker.lastTactic = ready ? 'hold' : 'charge';
      return runPhase(b, 'volley', response).casualties.defender;
    };
    const lost = cas => Object.values(cas).reduce((n, stack) => n + stack.killed + stack.wounded, 0);
    ordinary += lost(compare(false, 'hold'));
    prepared += lost(compare(true, 'hold'));
    assert.deepEqual(compare(false, 'charge'), compare(true, 'charge'));
  }
  assert.ok(prepared > ordinary);
});

test('small equal bands can envelop a shield wall without flanking a whole army', () => {
  const flank = (n, m) => availableTactics(createBattle({
    attacker: side('A', [stack('a', 'inf', 2, n)]), defender: side('D', [stack('d', 'inf', 2, m)]),
  }), 'attacker').find(t => t.id === 'flank');
  assert.ok(flank(8, 16).available);
  assert.equal(flank(7, 7).available, false);
  assert.equal(flank(8, 17).available, false);
  assert.ok(flank(24, 64).available);
});

test('commanders notice repeated charges without reading the current selection', () => {
  function counterCount(repeated) {
    let count = 0;
    for (let seed = 1; seed <= 100; ++seed) {
      const b = createBattle(setup(seed));
      b.phase = 2;
      b.sides.attacker.lastTactic = 'charge';
      b.history = [{ tactics: { attacker: repeated ? 'charge' : 'hold' } }, { tactics: { attacker: 'charge' } }];
      const pick = aiChooseTactic(b, 'defender');
      assert.equal(aiChooseTactic(b, 'defender', 'volley'), pick);
      if (tacticEdge(pick, 'charge') >= 0.12) count++;
    }
    return count;
  }
  assert.ok(counterCount(true) > counterCount(false) + 10);
});

test('retreat leaves a rearguard and ends the battle', () => {
  const st = setup(42);
  const b = createBattle(st);
  runPhase(b, 'hold', 'charge');
  const before = b.sides.attacker.troops.reduce((a, s) => a + s.fit, 0);
  const r = retreat(b, 'attacker');
  assert.equal(r.winner, 'defender');
  assert.equal(r.decisive, false);
  const lost = Object.values(r.casualties.attacker).reduce((a, c) => a + (c.captured || 0), 0);
  assert.ok(lost > 0);
  const after = b.sides.attacker.troops.reduce((a, s) => a + s.fit, 0);
  assert.ok(after < before && after > 0);
  checkCasualtyBounds(st, r);
  deepFinite(r);
});

test('result structure and player wound ratio', () => {
  let pw = 0, pk = 0, aw = 0, ak = 0;
  for (let s = 1; s <= 20; s++) {
    const r = autoResolve(setup(s));
    for (const c of Object.values(r.casualties.attacker)) { pw += c.wounded; pk += c.killed; }
    for (const c of Object.values(r.casualties.defender)) { aw += c.wounded; ak += c.killed; }
    assert.ok(r.xp.attacker && r.xp.defender);
    assert.ok(typeof r.renown === 'number' && r.renown >= 0);
    assert.ok(Array.isArray(r.log) && r.log.length > 2);
    assert.ok(typeof r.decisive === 'boolean');
  }
  assert.ok(pw / (pw + pk) > aw / (aw + ak), 'player side should have more wounded than killed relative to AI');
  assert.ok(pw / (pw + pk) > 0.4 && pw / (pw + pk) < 0.7);
});

test('empty side and garbage input do not crash', () => {
  const r = autoResolve({ attacker: side('a', [stack('a', 'inf', 2, 10)]), defender: side('d', []), seed: 1 });
  assert.equal(r.winner, 'attacker');
  const r2 = autoResolve({ attacker: { troops: [{ id: 'x', cls: 'weird', count: 'many', tier: 99 }] }, defender: { troops: [{ id: 'y', count: 5 }] } });
  deepFinite(r2);
  const b = createBattle({});
  assert.ok(b.over);
  deepFinite(battleResult(b));
  assert.ok(sideStrength(createBattle(setup(1)), 'attacker') > 0);
});
