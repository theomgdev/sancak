import './helpers/fake-dom.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer } from '../src/sim/player.js';
import { loanOffer, takeLoan, repay, deposit, withdraw, lenderDay, collectorFor, settleCollector, owedTotal, LOAN_WEEKS, weeklyInterest, DEPOSIT_CAP, sarrafOf } from '../src/sim/lender.js';
import { bountyOf } from '../src/sim/bounty.js';
import en from '../src/i18n/en.js';
import { readFileSync } from 'node:fs';

function world() { const g = new Game(21); g.ensureRealmsAround(0, 0); createPlayer(g, { name: 'Borçlu', culture: 'north', x: 0, y: 0 }); return g; }
const town = g => Object.values(g.settlements).find(s => s.kind === 'town');

test('a loan is paid back by itself, week by week, and then disappears', () => {
  const g = world(), s = town(g); g.player.gold = 0;
  const o = loanOffer(g, s); assert.ok(o.max >= 250 && o.rate > 0);
  const l = takeLoan(g, s, 400); assert.ok(l); assert.equal(g.player.gold, 400);
  assert.ok(l.owed > 400); g.player.gold = 5000;
  for (let d = 0; d < 7 * (LOAN_WEEKS + 1); d++) { g.day++; lenderDay(g); }
  assert.equal(g.player.loans.length, 0); assert.equal(owedTotal(g), 0);
  assert.ok(5000 - g.player.gold >= 400, 'interest was paid');
});
test('missed payments escalate: letter, collector at the gate, seizure, then a bounty', () => {
  const g = world(), s = town(g); g.player.gold = 0;
  const l = takeLoan(g, s, 400); g.player.gold = 0; g.player.inventory.goods = { wine: 6, grain: 2 };
  const stages = [];
  for (let d = 0; d < 7 * 5; d++) { g.day++; for (const n of lenderDay(g)) stages.push(n.text); if (!g.player.loans.length) break; }
  assert.ok(stages.some(t => t.includes('mektup')));
  assert.ok(stages.some(t => t.includes('tahsildar')));
  assert.ok(stages.some(t => t.includes('Haciz') || t.includes('haciz')));
  assert.ok(!g.player.inventory.goods.wine || g.player.inventory.goods.wine < 6, 'goods were seized');
  const k = g.kingdomOfSettlement(s);
  if (g.player.loans.length === 0 && k) assert.ok(bountyOf(g, k.id) > 0, 'debt became a bounty');
  assert.equal(loanOffer(g, s).max, 0);
});
test('the collector can be paid, and pleading never crashes', () => {
  const g = world(), s = town(g); g.player.gold = 0;
  const l = takeLoan(g, s, 400); g.player.gold = 0; g.player.inventory.goods = {};
  for (let d = 0; d < 14; d++) { g.day++; lenderDay(g); }
  assert.equal(l.stage, 2); assert.equal(collectorFor(g, s), l);
  g.player.gold = 5000; const r = settleCollector(g, l, 'pay'); assert.ok(r.ok); assert.equal(collectorFor(g, s), null);
  l.collector = true; l.stage = 2; settleCollector(g, l, 'plead', 3);
});
test('deposits earn a little, capped, and come back', () => {
  const g = world(), s = town(g); g.player.gold = 10000;
  deposit(g, s, 9000); assert.equal(g.player.gold, 1000);
  assert.equal(weeklyInterest({ amount: 9000 }), weeklyInterest({ amount: DEPOSIT_CAP }));
  for (let d = 0; d < 14; d++) { g.day++; lenderDay(g); }
  assert.ok(g.player.deposits[s.id].amount > 9000 && g.player.deposits[s.id].amount < 9100);
  withdraw(g, s, 1e9); assert.ok(g.player.gold > 10000); assert.equal(g.player.deposits[s.id], undefined);
});
test('early full repayment is accepted and texts are translated', () => {
  const g = world(), s = town(g); g.player.gold = 0; const l = takeLoan(g, s, 300);
  g.player.gold = 2000; repay(g, l.id, l.owed); assert.equal(g.player.loans.length, 0);
  assert.ok(sarrafOf(g, s).name);
  const src = readFileSync(new URL('../src/ui/lender.js', import.meta.url), 'utf8') + readFileSync(new URL('../src/sim/lender.js', import.meta.url), 'utf8');
  for (const m of src.matchAll(/Tt\('((?:[^'\\]|\\.)+)'/g)) assert.ok(en[m[1].replace(/\\'/g, "'")], m[1]);
});
test('a day in the sim with a loan runs', () => { const g = world(), sim = new Sim(g), s = town(g); takeLoan(g, s, 200); sim.advance(24 * 8); });
test('a default closes every counter for half a year, and later loans are smaller', async () => {
  const { WORD_DAYS } = await import('../src/sim/lender.js');
  const g = world(), towns = Object.values(g.settlements).filter(s => s.kind === 'town');
  const [a, b] = towns; assert.ok(b);
  const before = loanOffer(g, b).max;
  takeLoan(g, a, 400); g.player.gold = 0; g.player.inventory.goods = {};
  for (let d = 0; d < 7 * 6 && g.player.loans.length; d++) { g.day++; lenderDay(g); }
  assert.equal(g.player.loans.length, 0);
  assert.equal(loanOffer(g, b).max, 0); assert.equal(loanOffer(g, b).why, 'word');
  g.day += WORD_DAYS;
  const after = loanOffer(g, b); assert.ok(after.max > 0 && after.max < before, `${after.max} < ${before}`);
});
test('spreading coin over many sarrafs earns no more than one deposit at the cap', async () => {
  const { depositEarnings } = await import('../src/sim/lender.js');
  const g = world(), towns = Object.values(g.settlements).filter(s => s.kind === 'town').slice(0, 4);
  assert.equal(towns.length, 4);
  g.player.gold = DEPOSIT_CAP * 4;
  for (const s of towns) deposit(g, s, DEPOSIT_CAP);
  const e = depositEarnings(g);
  assert.equal(Object.values(e).reduce((x, y) => x + y, 0), weeklyInterest({ amount: DEPOSIT_CAP }));
  const start = Object.values(g.player.deposits).reduce((x, d) => x + d.amount, 0);
  for (let d = 0; d < 7; d++) { g.day++; lenderDay(g); }
  const end = Object.values(g.player.deposits).reduce((x, d) => x + d.amount, 0);
  assert.equal(end - start, weeklyInterest({ amount: DEPOSIT_CAP }));
});
