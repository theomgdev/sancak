import test from 'node:test';
import assert from 'node:assert/strict';
import { _debug, SFX_NAMES } from '../src/audio/audio.js';
import { CoverAmbience, COVER_SOUNDS, coverId } from '../src/audio/coverAmbience.js';
import { COVERS } from '../src/ui/titleScene.js';
import { titleBar } from '../src/audio/titleScore.js';
import { RNG } from '../src/core/rng.js';

test('Akşam Göçü keeps time, leaves rests for breath and varies the reprise', () => {
  const play = () => {
    const notes = [];
    const record = (kind, t, gain) => {
      assert.ok(Number.isFinite(t) && gain > 0 && gain <= 1);
      notes.push([kind, t, gain]);
    };
    const s = {
      rng: new RNG(25), ph: 0, pd: 30 / _debug.MOODS.title.bpm,
      drone: { level: t => record('drone', t, 1) },
      deg2f: d => d, hum: () => 0,
      pl: (name, f, t, v) => record(name, t, v),
      ln: (_, t, d, f, v) => record('ney', t, v),
      dr: record,
    };
    let t = 0;
    const counts = [];
    for (let i = 0; i < 48; i++) {
      const start = notes.length;
      const next = titleBar(s, t);
      assert.ok(next - t >= 9*s.pd - 1e-8 && next - t < 10.5*s.pd);
      assert.ok(notes.slice(start).every(([,time]) => time >= t && time < next));
      counts.push(notes.length - start);
      t = next;
    }
    assert.ok(t > 210 && t < 220);
    assert.ok(notes.some(([kind]) => kind === 'ney'));
    assert.ok(notes.filter(([,t]) => t < 17).every(([k]) => k === 'divan' || k === 'drone'));
    assert.notDeepEqual(counts.slice(0,24), counts.slice(24));
    return notes;
  };
  assert.deepEqual(play(), play());
});

test('scene cues throttle per engine and release scheduled sources on exit', () => {
  const engine = Object.create(_debug.Engine.prototype);
  const stopped = [];
  engine.ctx = { currentTime: 1 };
  engine.lastSfx = new Map();
  engine.sceneCues = new Set([{ _g: { gain: { setTargetAtTime() {} } }, stop: t => stopped.push(t) }]);
  for (const name of SFX_NAMES) {
    assert.ok(engine.allowCue(name), name);
    assert.ok(!engine.allowCue(name), name);
  }
  engine.ctx.currentTime += .25;
  assert.ok(engine.allowCue('click'));
  assert.ok(!engine.allowCue('march'));
  engine.leaveScene();
  assert.ok(engine.allowCue('march'));
  assert.deepEqual(stopped, [1.4]);
  assert.equal(engine.sceneCues.size, 0);
});

test('saved zero gains apply before the first sample, later changes ramp', () => {
  const engine = Object.create(_debug.Engine.prototype);
  engine.ctx = { currentTime: 0 };
  const events = [];
  const gain = { setValueAtTime: v => events.push(['initial', v]), setTargetAtTime: v => events.push(['ramp', v]) };
  for (const k of ['master', 'musicVol', 'ambVol', 'sfxVol', 'sfxWetVol', 'muteG']) engine[k] = { gain };
  engine.setVolumes({ master: 0, music: 0, sfx: 0, ambience: 0 }, true);
  assert.deepEqual(events, Array(6).fill(['initial', 0]));
  engine.setVolumes({ master: 1, music: 1, sfx: 1, ambience: 1 }, false);
  assert.ok(events.slice(6).every(([k,v]) => k === 'ramp' && v > 0 && v <= 1));
});

test('each cover has its own bounded, reproducible ambience on the ambience bus', () => {
  assert.deepEqual(Object.keys(COVER_SOUNDS).sort(), [...COVERS].sort());
  assert.equal(coverId('cover:missing'), null);
  assert.equal(coverId('cover:constructor'), null);
  const render = id => {
    const cues = [], bus = {}, track = new Set();
    const e = {
      ambIn: bus, sceneCues: track,
      bake: name => {
        assert.ok(_debug.GEN[name], name);
        return name;
      },
      play: (name, t, options) => {
        assert.equal(options.dest, bus);
        assert.equal(options.track, track);
        assert.equal(options.cat, 'amb');
        assert.ok(!options.loop && options.gain < .08);
        cues.push([name, t, options.gain]);
      },
    };
    const scene = new CoverAmbience(id, 2);
    for (let i = 0; i < 1200; i++) scene.tick(e, 2 + i * .05, 2.3 + i * .05);
    assert.ok(cues.every(([,t]) => t >= 2.5));
    assert.ok(cues.length < 36);
    return cues;
  };
  const patterns = new Set();
  for (const id of COVERS) {
    assert.equal(coverId('cover:' + id), id);
    const cues = render(id);
    assert.deepEqual(cues, render(id));
    const names = new Set(cues.map(([name]) => name));
    assert.equal(names.size, COVER_SOUNDS[id].length);
    patterns.add([...names].sort().join(' '));
  }
  assert.equal(patterns.size, COVERS.length);
});

test('cup and copper sounds follow visible contact, including a paused clock', () => {
  for (const [id, key, period, hit] of [
    ['camp', 'clink', 2 * Math.PI / .86, Math.acos(1 - 2 * Math.cbrt(1 / 1.046)) / .86],
    ['forge', 'copper', Math.PI, Math.PI / 2],
  ]) {
    let time = 0, count = 0;
    const scene = new CoverAmbience(id, 0, () => time);
    const e = { bake: name => name, play: name => { if (name === key) count++; } };
    for (let i = 0; i < 1000; i++) {
      time = Math.min(12, i / 24);
      scene.tick(e, i / 24, i / 24 + .3);
      assert.equal(count, Math.floor((time - hit) / period) + 1);
    }
    // A jump across several cycles must not create a burst of missed notes.
    time += 4 * period;
    const before = count;
    scene.tick(e, 99, 99.3);
    assert.equal(count, before + 1);
  }
});
