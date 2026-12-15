import test from 'node:test';
import assert from 'node:assert/strict';
import { fighterLook, fighterJoints, exchangePoses, walkPose, POSES, poseAt, choreograph, EX_DUR } from '../src/scenes/tourneyScene.js';
import { DISCIPLINES } from '../src/sim/tourney.js';

function* samples(disc) {
  yield* Object.values(POSES);
  for (const move of ['aggr', 'bal', 'cau', 'special']) {
    for (const outcome of ['win', 'lose']) {
      const frames = choreograph(move, outcome, disc.weapon, disc.special.id, outcome === 'win' ? 'win' : 'down', 'special');
      for (let i = 0; i <= 105; i++) yield poseAt(frames, i * EX_DUR / 105);
    }
  }
}

function checkChain(x, y, [mx, my, ex, ey], first, second, sign) {
  assert.ok(Math.abs(Math.hypot(mx - x, my - y) - first) < 1e-6);
  assert.ok(Math.abs(Math.hypot(ex - mx, ey - my) - second) < 1e-6);
  assert.ok(sign * ((ex - x) * (my - y) - (ey - y) * (mx - x)) >= 0);
}

test('arena joints keep their lengths and bend consistently through each exchange', () => {
  for (const disc of Object.values(DISCIPLINES)) {
    const look = fighterLook({ culture: disc.id }, disc);
    for (const pose of samples(disc)) {
      const { hipY, fl, bl, fa, ba, fShX, fShY, bShX, bShY } = fighterJoints(look, pose);
      for (const leg of [fl, bl]) {
        checkChain(0, hipY, leg, 44, 44, -1);
        assert.ok(Math.abs(leg[3] + 5) < 1e-6, 'the boot sole should touch the sand in local space');
      }
      checkChain(fShX, fShY, fa, 30, 28, 1);
      checkChain(bShX, bShY, ba, 30, 28, 1);
      if (disc.weapon === 'poleaxe' || disc.weapon === 'greatsword') {
        const offset = disc.weapon === 'poleaxe' ? 30 : -14;
        assert.ok(Math.abs(fa[2] - ba[2] - Math.sin(pose.wpn) * offset) < 1e-6);
        assert.ok(Math.abs(fa[3] - ba[3] - Math.cos(pose.wpn) * offset) < 1e-6);
      }
    }
  }
});

test('arena walk lifts alternate soles, lands on the idle stance and keeps a support foot', () => {
  const look = fighterLook({ culture: 'empire' }, DISCIPLINES.empire);
  let front = false, back = false;
  for (let i = 0; i <= 90; i++) {
    const { fl, bl } = fighterJoints(look, walkPose(i/90));
    assert.ok(Math.abs(Math.max(fl[3], bl[3]) + 5) < 1e-6);
    if (fl[3] < -10) front = true;
    if (bl[3] < -10) back = true;
  }
  assert.ok(front && back);
  assert.deepEqual(fighterJoints(look, walkPose(1)), fighterJoints(look, POSES.idle));
});

test('simultaneous advances respect the centre, independent of facing and without changing keyframes', () => {
  for (const { weapon } of Object.values(DISCIPLINES)) {
    const [a, b] = exchangePoses(POSES.strike, POSES.thrust, weapon);
    const [l, r] = exchangePoses(POSES.thrust, POSES.strike, weapon);
    assert.deepEqual([a, b], [r, l]);
    assert.ok(a.x <= 12 && b.x <= 12);
    assert.equal(exchangePoses(POSES.strike, POSES.guard, weapon)[0].x, 34);
  }
});

test('arena appearance uses the portrait colour and facial hair when available', () => {
  const genes = { hairColor: '#3b2414', skin: 0, beard: 'none' };
  const look = fighterLook({ culture: 'north', genes }, DISCIPLINES.north);
  assert.deepEqual(look.hair, [59, 36, 20]);
  assert.deepEqual(look.skin, [96, 62, 40]);
  assert.equal(look.beard, false);
});

test('tournament entrants keep the hero’s appearance when drawing the arena figure', () => {
  for (let look = 1; look <= 50; look++) {
    const hero = { female: true };
    const model = fighterLook({ culture: 'highland', look, hero }, DISCIPLINES.highland);
    assert.equal(model.female, true);
    assert.equal(model.beard, false);
  }
});
