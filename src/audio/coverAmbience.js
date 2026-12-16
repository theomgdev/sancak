import { RNG, hashStr } from '../core/rng.js';

// A few events separated by real silence. All times are seconds. The position
// of the first sound is fixed; later gaps, distance and phrasing vary.
const cue = (sound, first, gap, gain, pan, cutoff, rate = 1) =>
  ({ sound, first, gap, gain, pan, cutoff, rate });

export const COVER_SOUNDS = {
  citadel: [
    cue('dove', 1.4, 17, .047, -.23, 1700),
    cue('bell', 5.2, 26, .038, .38, 930),
    cue('pennant', 9, 12, .041, .51, 950),
  ],
  caravan: [
    cue('hoofbeats', .98, 6, .064, .29, 1350),
    cue('packBell', 2.3, 11, .049, .47, 1900),
    cue('thrush', 8.3, 22, .026, -.42, 2300, .85),
  ],
  camp: [
    cue('embers', .76, 4.8, .064, .33, 2300),
    cue('clink', 3.4, 13, .043, .25, 2700, .67),
    cue('owl', 9.8, 27, .035, -.37, 950, .89),
  ],
  vigil: [
    cue('pennant', 1.1, 8, .065, .48, 1200, .87),
    cue('crow', 4.6, 23, .036, -.32, 1300, .83),
    cue('embers', 7.7, 12, .045, .1, 1400, .78),
  ],
  heir: [
    cue('silk', 1.25, 9, .058, .26, 1500),
    cue('buckle', 2.1, 17, .044, .15, 2000),
    cue('dove', 6.1, 21, .032, -.39, 1200, .88),
  ],
  strait: [
    cue('lapping', .72, 5.3, .053, .16, 1300),
    cue('timber', 2.7, 9.6, .042, .41, 1250),
    cue('gull', 6.4, 18, .026, -.4, 1500, .89),
  ],
  pass: [
    cue('hoofbeats', 1.06, 7, .063, .36, 630, 1.31),
    cue('timber', 3.7, 13, .041, .24, 1100, 1.32),
    cue('wolf', 8.3, 36, .026, -.48, 800, .87),
  ],
  song: [
    cue('soundboard', 1.4, 14, .048, .34, 1700),
    cue('silk', 4, 9, .046, .46, 1200, .79),
    cue('lapping', 7.2, 13, .034, -.3, 710),
  ],
  cranes: [
    cue('lapping', 1.15, 6.6, .045, .32, 980, .83),
    cue('cranes', 3.8, 20, .037, -.28, 1900),
    cue('drip', 7.4, 8, .052, .21, 1650, .81),
  ],
  forge: [
    cue('copper', 1.57, 6.3, .046, .28, 2100),
    cue('embers', 2.7, 5.5, .057, .13, 1950, .81),
    cue('timber', 7.8, 16, .042, .45, 1250, .67),
  ],
};

export function coverId(kind) {
  const id = typeof kind === 'string' && kind.startsWith('cover:') && kind.slice(6);
  return id && Object.hasOwn(COVER_SOUNDS, id) ? id : null;
}

// Bound the cache to three takes for short, irregular textures.
const textured = new Set(['embers', 'lapping', 'silk', 'pennant', 'hoofbeats', 'timber']);

// Match the cup rims in companions() and the flash on the coppersmith's bowl.
// The picture may be paused behind a dialog. Never replay missed contacts.
export function contact(sound, seconds) {
  if (sound === 'copper') return Math.floor(seconds / Math.PI + .5);
  if (sound === 'clink') {
    const touch = Math.acos(1 - 2 * Math.cbrt(1 / 1.046));
    return Math.floor((seconds * .86 - touch) / (2 * Math.PI));
  }
  return null;
}

export class CoverAmbience {
  constructor(id, start, clock) {
    this.clock = clock;
    this.rng = new RNG(hashStr('cover:' + id));
    this.parts = COVER_SOUNDS[id].map(c => ({ ...c, next: start + c.first, last: null }));
  }
  tick(engine, now, horizon) {
    const time = this.clock?.(), r = this.rng;
    for (const c of this.parts) {
      const beat = time == null ? null : contact(c.sound, time);
      let t;
      if (beat !== null) {
        const struck = c.last !== null && beat > c.last;
        c.last = beat;
        if (!struck) continue;
        t = now;
      } else {
        c.last = null;
        if (c.next < now - .2) c.next = now + r.float(.6, 1.5);
        if (c.next >= horizon) continue;
        t = Math.max(now, c.next);
      }
      c.next = t + c.gap * r.float(.78, 1.33);
      const pitch = c.sound === 'soundboard' || c.sound === 'bell' ? 1 : r.float(.94, 1.05);
      if (textured.has(c.sound)) c.take = c.take == null ? 0 : (c.take + r.int(1, 2)) % 3;
      engine.play(engine.bake(c.sound, c.take), t, {
        cat: 'amb', dest: engine.ambIn, track: engine.sceneCues,
        gain: c.gain * r.float(.74, 1.08), pan: c.pan + r.float(-.12, .12),
        rate: c.rate * pitch, lp: c.cutoff,
      });
    }
  }
}
