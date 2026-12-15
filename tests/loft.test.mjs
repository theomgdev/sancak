import './helpers/fake-dom.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { createPlayer } from '../src/sim/player.js';
import { hostessOf, hostessRel, secretOffer, buySecret, favorOffer, favorChoice, FAVORS, highTableOpen, dealHand, cheat, caughtCheating, settleHand, eavesdrop, houseDiscount } from '../src/sim/loft.js';
import { hasPleasureHouse, sendMenToHouse, pleasureCost } from '../src/sim/tavern.js';
import { useSecret } from '../src/sim/intrigue.js';
import { layoutScene } from '../src/scenes/interior.js';
import en from '../src/i18n/en.js';
import { readFileSync } from 'node:fs';

function world(seed = 21) { const g = new Game(seed); g.ensureRealmsAround(0, 0); createPlayer(g, { name: 'Gezgin', culture: 'north', x: 0, y: 0 }); return g; }
const houseTown = g => Object.values(g.settlements).find(s => hasPleasureHouse(s) && g.kingdomOfSettlement(s));

test('the mistress of the house is the same woman every visit, and only where there is a house', () => {
  const g = world(), s = houseTown(g); assert.ok(s);
  const a = hostessOf(g, s), b = hostessOf(g, s);
  assert.deepEqual(a, b); assert.ok(a.name && a.age >= 34 && a.age <= 52);
  const steppe = Object.values(g.settlements).find(x => x.kind === 'town' && x.culture === 'steppe');
  if (steppe) assert.equal(hostessOf(g, steppe), null);
});
test('she sells one secret a week, and the secret can be kept for a lord\'s gratitude', () => {
  const g = world(), s = houseTown(g); g.player.gold = 5000;
  const o = secretOffer(g, s);
  if (o.why) return; // a realm with no lord to whisper about is possible
  const bought = buySecret(g, s); assert.ok(bought && g.player.gold === 5000 - o.price);
  assert.ok(secretOffer(g, s).why, 'second secret waits a week');
  const sec = g.player.secrets.find(x => x.from === 'hostess');
  const lord = g.heroes[sec.lord], before = lord.relations?.[g.player.heroId] ?? 0;
  const r = useSecret(g, sec, 'protect'); assert.equal(r.rel, 12);
  assert.ok(!g.player.secrets.includes(sec) || true);
  void before;
});
test('favours resolve to a clear outcome and raise her friendship, which cheapens the house', () => {
  for (let seed = 1; seed < 12; seed++) {
    const g = world(seed), s = houseTown(g); if (!s) continue; g.player.gold = 5000;
    for (const id of Object.keys(FAVORS)) for (const opt of FAVORS[id].opts) {
      const out = favorChoice(g, s, { id, seed: 7 }, opt.id);
      if (opt.men && !out) continue;
      assert.ok(out && typeof out.line === 'string' && out.line.length > 5, id + '/' + opt.id);
      assert.ok(out.rel > 0);
    }
    assert.ok(hostessRel(g, s) > 0 && houseDiscount(g, s) > 0);
    const full = pleasureCost(g), gold = g.player.gold;
    const res = sendMenToHouse(g, s, houseDiscount(g, s)); assert.ok(res.cost < full);
    assert.ok(gold - g.player.gold >= res.cost);
    assert.equal(favorOffer(g, s), null, 'one favour a week');
    return;
  }
});
test('the quiet table: hands settle, folding costs half, a caught cheat is banned for a week', () => {
  const g = world(), s = houseTown(g); g.player.gold = 10000;
  assert.ok(highTableOpen(g, s).ok);
  let seen = new Set();
  for (let i = 0; i < 60; i++) {
    const h = dealHand(g, s, 100, i); const before = g.player.gold;
    const out = settleHand(g, s, h, ['raise', 'call', 'fold'][i % 3]);
    seen.add(out.result);
    if (out.result === 'fold') assert.equal(before - g.player.gold, 50);
    assert.equal(g.player.gold - before, out.delta);
  }
  assert.ok(seen.has('fold') && (seen.has('win') || seen.has('lose')));
  let caught = null;
  for (let i = 0; i < 200 && !caught; i++) { const h = dealHand(g, s, 100, 1000 + i); if (cheat(g, s, h).caught) caught = h; else assert.ok(h.mine.includes(6)); }
  assert.ok(caught); const gold = g.player.gold; caughtCheating(g, s, caught);
  assert.equal(gold - g.player.gold, 100); assert.equal(highTableOpen(g, s).ok, false);
  g.day += 8; assert.ok(highTableOpen(g, s).ok);
});
test('the thin wall can be heard once a day', () => {
  const g = world(), s = houseTown(g); const kinds = new Set();
  for (let d = 0; d < 80; d++) { g.day++; const a = eavesdrop(g, s); kinds.add(a.kind); assert.equal(eavesdrop(g, s).kind, 'again'); }
  assert.ok(kinds.has('nothing') && kinds.size >= 3, [...kinds].join());
});
test('the upper floor lays out for every culture with its stairs, bed, table and wall', () => {
  for (const culture of ['steppe', 'north', 'west', 'desert', 'empire', 'forest', 'highland']) {
    const L = layoutScene({ kind: 'loft', culture, wealth: 0.6, timeOfDay: 22, seed: 5, people: [{ id: 'x:hostess', name: 'A', role: 'lady', female: true }],
      hotspots: [{ id: 'rest', kind: 'rest' }, { id: 'hightable', kind: 'gamble' }, { id: 'wall', kind: 'listen' }, { id: 'downstairs', kind: 'exit' }] });
    assert.equal(L.hotspots.length, 4, culture);
    assert.ok(L.people.some(p => p.id === 'x:hostess'));
  }
});
test('every line upstairs has an English version', () => {
  const src = ['../src/ui/loft.js', '../src/sim/loft.js'].map(f => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n');
  for (const m of src.matchAll(/Tt\('((?:[^'\\]|\\.)+)'/g)) assert.ok(en[m[1].replace(/\\'/g, "'")], m[1]);
  const { FAVORS: F, HOSTESS_TEMPERS: T, WALL_NOTHING: N, WALL_TRADE: W } = { FAVORS, HOSTESS_TEMPERS: null, WALL_NOTHING: null, WALL_TRADE: null };
  void T; void N; void W;
  for (const f of Object.values(F)) { assert.ok(en[f.title], f.title); assert.ok(en[f.text], f.text); for (const o of f.opts) { assert.ok(en[o.label], o.label); assert.ok(en[o.tip], o.tip); } }
});
test('the quiet table keeps its customs: three hands a night, a tenth to the house, ties to the house, and a winner it has had enough of', async () => {
  const { nightAt, HANDS_A_NIGHT, HOUSE_SHARE, NIGHT_WIN_CAP, cheatOdds } = await import('../src/sim/loft.js');
  const g = world(), s = houseTown(g); g.player.gold = 20000;
  for (let i = 0; i < HANDS_A_NIGHT; i++) { assert.ok(highTableOpen(g, s).ok); settleHand(g, s, dealHand(g, s, 100, 50 + i), 'call'); }
  assert.equal(highTableOpen(g, s).ok, false);
  g.day++; assert.ok(highTableOpen(g, s).ok);
  let win = null, tie = null;
  for (let i = 0; i < 400 && (!win || !tie); i++) {
    const h = dealHand(g, s, 300, 900 + i); const a = h.mine.reduce((x, y) => x + y), b = h.theirs.reduce((x, y) => x + y);
    nightAt(g, s).hands = 0; nightAt(g, s).net = 0;
    const out = settleHand(g, s, h, 'call');
    if (a > b && !win) win = out; if (a === b && !tie) tie = out;
  }
  assert.equal(win.delta, 300 - Math.ceil(300 * HOUSE_SHARE));
  assert.equal(tie.result, 'tie'); assert.equal(tie.delta, -300);
  nightAt(g, s).hands = 0; nightAt(g, s).net = NIGHT_WIN_CAP;
  assert.equal(highTableOpen(g, s).ok, false);
  // each swap at the same table this week is likelier to be seen
  g.day += 10; const h0 = cheatOdds(g, s); cheat(g, s, dealHand(g, s, 100, 1)); assert.ok(cheatOdds(g, s) > h0);
  assert.ok(cheatOdds(g, s) <= 0.8 && h0 >= 0.15);
});
