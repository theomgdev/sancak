import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RNG } from '../src/core/rng.js';
import {
  DISCIPLINES, STANCE_IDS, SPECIAL_COST, STUDY_COST, EXHAUSTED,
  newBout, study, canStudy, canMove, exchange, intent, matchup, repeatedStance, advance, wagerPayout,
} from '../src/sim/tourney.js';

const fighter = id => ({ id, power: 100, w: { aggr: 1, bal: 1, cau: 1 } });
function bout(disc = DISCIPLINES.empire) {
  const T = { disc, rng: new RNG(94), favour: 50 };
  return { T, b: newBout(T, fighter('a'), fighter('b')) };
}

test('reading footwork costs breath once and never rerolls, advances or disarms the rival', () => {
  const { T, b } = bout();
  assert.equal(study(b), false);
  b.pending = Object.freeze({ shown: 'special', move: 'special', honest: true });
  assert.equal(canStudy(b), false);
  const feint = b.pending = Object.freeze({ shown: 'bal', move: 'special', honest: false });
  b.st[0] = STUDY_COST - 0.25;
  assert.equal(study(b), false);
  b.st[0] = STUDY_COST + SPECIAL_COST - 0.25;
  assert.ok(canMove(b, 0, 'special'));
  assert.ok(study(b));
  assert.equal(study(b), false);
  assert.equal(b.ex, 0);
  assert.equal(b.studiedAt, 0);
  assert.deepEqual(b.st, [SPECIAL_COST - 0.25, 100]);
  assert.equal(canMove(b, 0, 'special'), false);
  assert.equal(b.pending, feint);
  const result = exchange(T, b, 'bal', b.pending.move);
  assert.equal(result.moveB, 'special');
  b.pending = { shown: 'cau', move: 'cau' };
  assert.equal(study(b), false);
  assert.notEqual(b.studiedAt, b.ex);
});

test('the four hints agree with the combat engine for every discipline and stance', () => {
  const moves = [...STANCE_IDS, 'special'];
  for (const disc of Object.values(DISCIPLINES)) for (const mine of moves) for (const theirs of moves) {
    const { T, b } = bout(disc);
    assert.equal(matchup(T, mine, theirs), exchange(T, b, mine, theirs).outcome);
  }
});

test('a repeated stance invites a counter on either side, but can still bait a mistake', () => {
  for (const side of [0, 1]) {
    const { T, b } = bout();
    const key = side ? 'moveA' : 'moveB';
    b.log.push({ [key]: 'bal' }, { [key]: 'bal' });
    b.ex = 2;
    b.used[side] = true;
    assert.equal(repeatedStance(b, 1 - side), 'bal');
    const count = () => {
      T.rng = new RNG(7);
      let counters = 0;
      for (let i = 0; i < 1000; i++) if (intent(T, b, side).move === 'cau') counters++;
      return counters;
    };
    const adapted = count();
    b.log[0][key] = 'aggr';
    assert.equal(repeatedStance(b, 1 - side), null);
    assert.ok(adapted > count() + 130 && adapted < 700);
  }
});

test('an exhausted fighter cannot even feint a heavy blow, including a zero roll', () => {
  const { T, b } = bout();
  b.st[1] = EXHAUSTED - 0.25;
  T.rng.next = () => 0;
  const choice = intent(T, b, 1, 0);
  assert.ok(canMove(b, 1, choice.move));
  assert.ok(canMove(b, 1, choice.shown));
  assert.notEqual(choice.shown, choice.move);
});

test('a wager on another pairing pays even if the player loses on the sand', () => {
  const { T } = bout();
  const [me, rival, winner, loser] = T.alive = ['me', 'r', 'w', 'l'].map(fighter);
  T.round = 0; T.rounds = [T.alive.map(e => e.id)];
  advance(T, [rival, winner]);
  const pay = who => wagerPayout(T, { who, amt: 50, odds: 1.7 });
  assert.deepEqual([pay(me), pay(rival), pay(winner), pay(loser)], [0, 85, 85, 0]);
});
