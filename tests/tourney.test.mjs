import { test } from 'node:test';
import assert from 'node:assert';
import { Game } from '../src/sim/game.js';
import { createPlayer } from '../src/sim/player.js';
import * as T from '../src/sim/tourney.js';
import { RNG } from '../src/core/rng.js';

function setup(seed = 4242, culture) {
  const g = new Game(seed); g.ensureRealmsAround(0, 0);
  const towns = Object.values(g.settlements).filter(s => s.kind === 'town');
  const town = (culture && towns.find(s => s.culture === culture)) || towns[0];
  createPlayer(g, { name: 'Yiğit', culture: town.culture, x: town.x, y: town.y, gold: 5000 });
  return { g, s: town };
}

test('a field of sixteen, the player among them, every one priced and dressed', () => {
  const { g, s } = setup();
  const t = T.createTourney(g, s, { luck: 1 });
  assert.equal(t.entrants.length, 16);
  assert.equal(t.entrants.filter(e => e.isMe).length, 1);
  assert.equal(new Set(t.entrants.map(e => e.id)).size, 16);
  for (const e of t.entrants) {
    assert.ok(e.power > 0 && e.name && e.culture && e.color, JSON.stringify(e));
    assert.ok(e.guile >= 0 && e.guile <= 0.2);
    assert.ok(e.w && T.STANCE_IDS.every(k => e.w[k] > 0));
  }
  assert.ok(t.prizeGold > 200 && t.prizeItem);
  assert.ok(t.favour >= 40 && t.favour <= 60);
  assert.ok(t.disc === T.disciplineFor(s));
});

test('the same town in the same period draws the same field; luck only changes the bouts', () => {
  const { g, s } = setup();
  const a = T.createTourney(g, s, { luck: 1 }), b = T.createTourney(g, s, { luck: 999 });
  assert.deepEqual(a.entrants.map(e => e.id + e.name), b.entrants.map(e => e.id + e.name));
  g.day += T.PERIOD_DAYS;
  const c = T.createTourney(g, s, { luck: 1 });
  assert.notDeepEqual(a.entrants.map(e => e.name), c.entrants.map(e => e.name));
});

test('every realm has its own discipline, with a special that beats one stance and loses to another', () => {
  for (const [cul, d] of Object.entries(T.DISCIPLINES)) {
    assert.ok(d.name && d.weapon && d.skills.length && d.special.id && d.special.name, cul);
    const v = Object.values(d.special.vs);
    assert.ok(Math.max(...v) > 1 && Math.min(...v) < 1, cul + ' special must have a weakness and a strength');
  }
});

test('the ring: each stance beats one and loses to one', () => {
  const { g, s } = setup(); const t = T.createTourney(g, s, { luck: 3 });
  for (const m of T.STANCE_IDS) {
    const beaten = T.STANCES[m].beats;
    assert.ok(T.edgeOf(t, m, beaten) > 1 && T.edgeOf(t, beaten, m) < 1, m);
  }
  assert.equal(T.edgeOf(t, 'bal', 'bal'), 1);
});

test('breath: no heavy blow when spent, the special once and only with breath to spare', () => {
  const { g, s } = setup(); const t = T.createTourney(g, s, { luck: 4 });
  const [a, b] = T.pairs(t)[0]; const bt = T.newBout(t, a, b);
  assert.ok(T.canMove(bt, 0, 'special') && T.canMove(bt, 0, 'aggr'));
  bt.st[0] = T.EXHAUSTED - 1; assert.equal(T.canMove(bt, 0, 'aggr'), false); assert.ok(T.canMove(bt, 0, 'cau'));
  bt.st[0] = 100; bt.used[0] = true; assert.equal(T.canMove(bt, 0, 'special'), false);
  // the AI never picks what it cannot do
  for (let i = 0; i < 200; i++) { const b2 = T.newBout(t, a, b); b2.st[1] = 10; b2.used[1] = true; const it = T.intent(t, b2, 1); assert.ok(T.canMove(b2, 1, it.move), it.move); }
});

test('an exchange keeps hp and breath in bounds, and a bout always ends within the limit', () => {
  const { g, s } = setup();
  for (let k = 0; k < 40; k++) {
    const t = T.createTourney(g, s, { luck: k + 10 }); const [a, b] = T.pairs(t)[k % 8];
    const bt = T.newBout(t, a, b); let n = 0, r;
    do {
      const ma = T.intent(t, bt, 0).move, mb = T.intent(t, bt, 1).move; r = T.exchange(t, bt, ma, mb); n++;
      for (const i of [0, 1]) { assert.ok(bt.hp[i] >= 0 && bt.hp[i] <= 100); assert.ok(bt.st[i] >= 0 && bt.st[i] <= 100); }
      assert.ok(['a', 'b', 'clash'].includes(r.outcome));
    } while (!r.over);
    assert.ok(n <= T.MAX_EXCHANGES); assert.ok(r.winner === 0 || r.winner === 1); assert.ok(['down', 'judges'].includes(r.how));
  }
});

test('the bracket: four rounds from sixteen to one, decided bouts kept, nobody fights twice in a round', () => {
  const { g, s } = setup(); const t = T.createTourney(g, s, { luck: 77 });
  const me = T.meOf(t);
  const myPair = T.playerPair(t); assert.ok(myPair.includes(me));
  const r1 = T.advance(t, [me]); assert.equal(r1.length, 8); assert.ok(t.alive.includes(me));
  let rounds = 1;
  while (!t.done) { const ids = T.pairs(t).flat().map(e => e.id); assert.equal(new Set(ids).size, ids.length); T.advance(t); rounds++; }
  assert.equal(rounds, 4); assert.equal(t.alive.length, 1); assert.ok(t.champion); assert.equal(t.rounds.length, 5);
  for (let i = 1; i < t.rounds.length; i++) for (const id of t.rounds[i]) assert.ok(t.rounds[i - 1].includes(id));
});

test('reading the tells is worth it: a careful reader wins far more often than a coin', () => {
  const { g, s } = setup(); const t = T.createTourney(g, s, { luck: 5 });
  const a = { id: 'p', power: 100, w: { aggr: 1, bal: 1, cau: 1 }, guile: 0.05 }, b = { id: 'q', power: 100, w: { aggr: 1, bal: 1, cau: 1 }, guile: 0.05 };
  let plain = 0, smart = 0; const N = 400;
  for (let i = 0; i < N; i++) { t.rng = new RNG(i + 1); if (T.autoBout(t, a, b).winner === 0) plain++; t.rng = new RNG(i + 1); t.read = 0.7; if (T.autoBout(t, a, b, { smart: 0.7 }).winner === 0) smart++; }
  assert.ok(Math.abs(plain / N - 0.5) < 0.1, 'even fighters split ' + plain / N);
  assert.ok(smart / N > 0.68 && smart / N < 0.95, 'a reader should be favoured, not certain: ' + smart / N);
});

test('the bookmaker never offers a sure thing: a heavy favourite gets no price rather than a winning one', () => {
  for (const p of [0.5, 0.7, 0.8, 0.82, 0.9, 0.97, 0.999]) {
    const o = Math.floor(Math.min(T.HOUSE / p, 8) * 10 + 1e-9) / 10;
    assert.ok(T.HOUSE / p < T.MIN_PRICE || o * p <= T.HOUSE + 1e-9, String(p));
  }
  // over many fields no offered price ever has a positive expectation
  for (let seed = 1; seed < 9; seed++) {
    const { g, s } = setup(seed); const t = T.createTourney(g, s, { luck: seed });
    for (const [a, b] of T.pairs(t)) { const p = T.winChance(t, a, b), [pa, pb] = T.oddsPair(t, a, b); if (pa) assert.ok(pa * p < 1); if (pb) assert.ok(pb * (1 - p) < 1); }
  }
});

test('the bookmaker: prices are sane, his house edge holds, and he prices your own skill whichever side you stand', () => {
  const { g, s } = setup(); const t = T.createTourney(g, s, { luck: 9 });
  const me = T.meOf(t);
  for (const [a, b] of T.pairs(t)) {
    const [pa, pb] = T.oddsPair(t, a, b);
    const p = T.winChance(t, a, b);
    for (const [o, q] of [[pa, p], [pb, 1 - p]]) {
      assert.ok(o === 0 || (o >= T.MIN_PRICE && o <= 8), 'price ' + o);
      // no side is a good bet by the house's own reckoning: the expected return stays under the stake
      if (o) assert.ok(o * q <= T.HOUSE + 1e-9, 'edge ' + o + ' at ' + q);
    }
  }
  const opp = T.playerPair(t).find(e => !e.isMe);
  const p1 = T.winChance(t, me, opp), p2 = T.winChance(t, opp, me);
  assert.ok(Math.abs(p1 + p2 - 1) < 1e-9, 'the same bout priced from either side: ' + p1 + ' ' + p2);
  // the stake grows with the round, never above what you carry
  const st = T.stakeSteps(t, 100000); assert.equal(st[0], 0); assert.ok(st.every((v, i) => !i || v > st[i - 1]));
  assert.ok(Math.max(...T.stakeSteps(t, 37)) <= 37);
  const m0 = T.maxStake(t); t.round = 2; assert.ok(T.maxStake(t) > m0);
});

test('renown: a champion is famed, an early loss earns nothing, a loved loser a little', () => {
  const { g, s } = setup(); const t = T.createTourney(g, s, { luck: 2 });
  t.favour = 50; assert.ok(T.renownFor(t, true) >= 25);
  t.round = 0; t.favour = 40; assert.equal(T.renownFor(t, false), 0);
  t.round = 3; t.favour = 80; assert.ok(T.renownFor(t, false) > 0 && T.renownFor(t, false) < T.renownFor(t, true));
});

test('every name the player reads is there: stances, specials, tells, rounds', () => {
  const { g, s } = setup(); const t = T.createTourney(g, s, { luck: 1 });
  for (const m of [...T.STANCE_IDS, 'special']) assert.ok(T.moveName(t, m));
  for (const m of T.STANCE_IDS) for (const d of Object.values(T.DISCIPLINES)) {
    const ts = T.tellsFor(d, m);
    assert.ok(ts.length >= 3, d.id + ' ' + m);
    // nothing a fighter does not carry: no shield talk outside the shield games, no blade for a wrestler
    if (!['north', 'empire', 'forest'].includes(d.id)) assert.ok(!ts.some(t => /[Kk]alkan/.test(t)), d.id + ' shield tell');
    if (d.weapon === 'wrestle') assert.ok(!ts.some(t => /[Ss]ilah|[Uu]cu/.test(t)), 'wrestle weapon tell');
  }
  assert.equal(T.ROUND_NAMES.length, 5);
  for (const f of [0, 10, 30, 50, 70, 90]) assert.ok(T.favourWord(f));
});

test('two fighters never wear the same colour in one bout', () => {
  const pal = ['#7a1f1f', '#2e4a6b', '#3f5a2e', '#b8903e', '#5a2a5e', '#a8452a', '#1f5f63', '#6b2a2a', '#2f6e5a', '#8a2f22', '#c49a3a', '#3b2a4a'];
  for (const a of pal) for (const b of pal) {
    const [ca, cb] = T.sideColours(a, b);
    assert.equal(ca, a, 'the left keeps his own');
    if (a === b) assert.notEqual(cb, a);
  }
  assert.deepEqual(T.sideColours('#7a1f1f', '#2e4a6b'), ['#7a1f1f', '#2e4a6b'], 'far colours are left alone');
  assert.notEqual(T.sideColours('#7a1f1f', '#8a2f22')[1], '#8a2f22', 'two reds are parted');
});
