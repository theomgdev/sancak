import test from 'node:test';
import assert from 'node:assert/strict';
import * as interior from '../src/scenes/interior.js';

const cultures = ['west', 'north', 'desert', 'highland', 'steppe', 'empire', 'forest'];
const figures = (role, n = 1) => Array.from({ length: n }, (_, i) => ({ id: role + i, role }));

test('loft hostess stands between her screen and ledger, with a supported candle by the bed', () => {
  const mirrors = new Set();
  for (const culture of cultures) for (let seed = 0; seed < 12; ++seed) {
    const L = interior.layoutScene({ kind: 'loft', culture, seed, people: figures('lady') });
    mirrors.add(L.mirror);
    const person = L.people[0];
    const desk = L.props.find(p => p.items === 'ledger');
    const screen = L.props.find(p => p.type === 'screen');
    assert.ok(person.z > screen.z && person.z < desk.z, 'occluded hostess');
    assert.ok(person.y - person.sc * 218 < desk.y - desk.h);
    const bed = L.props.find(p => p.type === 'bed');
    const candle = L.anims.find(a => a.type === 'candle' && a.y === bed.y);
    const stand = L.props.find(p => p.type === 'nightstand');
    assert.ok(stand && candle.x === stand.x && candle.wy === stand.y - stand.h && candle.f === stand.f);
  }
  assert.equal(mirrors.size, 2);
});

test('five stall keepers are framed under their canopies and in front of their stock', () => {
  for (const culture of cultures) {
    const L = interior.layoutScene({ kind: 'market', culture, people: figures('merchant', 5) });
    for (const person of L.people) {
      const back = L.props.find(p => p.type === 'stallBack' && p.y === person.y + 12 && Math.abs(p.x - person.x) < p.w / 2);
      assert.ok(back, 'separate back of stall');
      const front = L.props.find(p => p.type === 'stall' && p.x === back.x);
      assert.ok(back.z < person.z && person.z < front.z);
      assert.ok(back.y - back.h < person.y - person.sc * 265, 'hat below awning');
      assert.ok(front.f === back.f);
    }
  }
});

test('bath seats sit on a single bench, and every prisoner fits between the outer pillars', () => {
  for (const culture of cultures) {
    const L = interior.layoutScene({ kind: 'bath', culture, people: figures('merchant', 3) });
    const bench = L.props.find(p => p.type === 'bench');
    const seated = L.people.filter(p => p.y === bench.y + 1);
    assert.equal(seated.length, 2);
    assert.ok(seated.every(p => !p.seat), 'no duplicate seat');
    const D = interior.layoutScene({ kind: 'dungeon', culture, people: figures('prisoner', 3) });
    const bars = D.props.find(p => p.type === 'cellBars');
    for (const P of D.people) assert.ok(Math.abs(P.x - bars.x) + 46 * P.sc < bars.w / 2 - 22);
  }
});

test('the cup reaches the mouth without the elbow turning inside out', () => {
  for (const pose of ['sit', 'stand']) for (const sad of [false, true]) {
    const P = { pose, sad, speed: 1, merry: true, phase: 0, action: 'drink' };
    let prev;
    for (let i = 0; i <= 160; i++) {
      const { near, sN, hx, hy, at } = interior.figurePose(P, i / 110);
      const [ex, ey, x, y] = near;
      assert.ok(ey > sN[1], 'elbow above shoulder');
      assert.ok(Math.abs(Math.hypot(ex - sN[0], ey - sN[1]) - 44) < 1e-6);
      assert.ok(Math.abs(Math.hypot(x - ex, y - ey) - 42) < 1e-6);
      if (prev) assert.ok(Math.hypot(ex - prev[0], ey - prev[1]) < 4, 'joint popped');
      prev = near;
      if (i === 80) {
        const lipX = x - 5 * Math.cos(at.tilt) - 14 * Math.sin(at.tilt);
        const lipY = y + 5 * Math.sin(at.tilt) - 14 * Math.cos(at.tilt);
        assert.ok(Math.hypot(lipX - hx - 14, lipY - hy - 9.4) < .1);
      }
    }
  }
});

test('fingering hand slides along the lute neck and dice poses interpolate', () => {
  const P = { pose: 'sit', speed: 1, phase: 0 };
  let prev;
  for (let i = 0; i < 601; i++) {
    const { far, Sy } = interior.figurePose({ ...P, action: 'play' }, i / 60);
    const dx = far[2] - 12, dy = far[3] - Sy - 62;
    assert.ok(Math.abs(Math.atan2(dy, dx) + .55) < .001);
    assert.ok(Math.hypot(dx, dy) >= 32 && Math.hypot(dx, dy) <= 42);
    const { near } = interior.figurePose({ ...P, action: 'dice' }, i / 60);
    if (prev) assert.ok(Math.hypot(near[2] - prev[2], near[3] - prev[3]) < 5);
    prev = near;
  }
});

test('camp logs and temple benches support seated figures without duplicate benches', () => {
  for (const kind of ['camp', 'temple', 'bath', 'village']) {
    const L = interior.layoutScene({ kind });
    const seats = L.props.filter(p => ['bench', 'logSeat'].includes(p.type));
    assert.ok(seats.length);
    for (const seat of seats) {
      const sitter = L.slots.find(s => Math.abs(s.x - seat.x) < seat.w / 2 && s.y === seat.y + 1 && s.pose === 'sit');
      assert.ok(sitter && !sitter.seat);
      assert.ok(Math.abs(seat.h / seat.sc - 60) <= 2);
    }
  }
});

test('near awnings clear all five faces at both parallax extremes', () => {
  const L = interior.layoutScene({ kind: 'market', people: figures('merchant', 5) });
  const v = interior.makeView(1600, 900);
  for (const side of [-1, 1]) {
    v.panX = side * v.maxPanX;
    for (const p of L.people) {
      const face = interior.toScreen(v, p.f, p.x, p.y - 218 * p.sc);
      assert.deepEqual(interior.hitTest(L, v, face.x, face.y), { type: 'person', id: p.id });
      for (const canopy of L.props.filter(q => q.type === 'stallBack' && q.z > p.z)) {
        const rack = interior.toScreen(v, canopy.f, canopy.x, canopy.y);
        assert.ok(Math.abs(face.x - rack.x) / v.s > canopy.w * .59 + 22 * p.sc, p.id + ' obscured at pan ' + v.panX);
      }
    }
  }
});
