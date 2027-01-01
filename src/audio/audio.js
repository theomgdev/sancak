// Sancak — generative audio engine (WebAudio only, no audio files).
// Everything you hear is synthesized: Karplus-Strong strings baked into small buffers,
// persistent monophonic reed/bow voices with breath & vibrato, drones, formant choir,
// baked membranes & bells, procedural ambience beds and emitters, UI/game foley.
// Imports and no-ops cleanly in Node (no AudioContext): every entry point checks at call time.
import { RNG, hashStr, clamp } from '../core/rng.js';

import { solarHour } from '../sim/calendar.js';
import { CoverAmbience, coverId } from './coverAmbience.js';
import { titleBar } from './titleScore.js';

const TAU = Math.PI * 2;
const BAKE_SR = 32000;          // baked one-shots (resampled by the browser on playback)
const PLUCK_SR = 24000;         // strings: content sits well below 12 kHz
const DEFAULT_VOLUMES = { master: .8, music: .7, ambience: .8, sfx: .9 };
const LS_KEY = 'sancak.audio';
const LOOKAHEAD = 0.3;          // seconds of audio scheduled ahead in a visible tab
const TICK_MS = 50;
const MAX_VOICES = { music: 44, amb: 28, sfx: 36 };

const getAC = () => (typeof globalThis !== 'undefined' && (globalThis.AudioContext || globalThis.webkitAudioContext)) || null;
const getOAC = () => (typeof globalThis !== 'undefined' && (globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext)) || null;
const fin = (v, d = 0) => (Number.isFinite(v) ? v : d);
const pos = v => Math.max(1e-4, fin(v, 1e-4));
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const ftom = f => 69 + 12 * Math.log2(f / 440);

// ───────────────────────────── offline DSP helpers (operate on Float32Array) ─────────────────────────────
function coef(type, f, Q, sr, db = 0) {
  f = clamp(f, 10, sr * 0.45); Q = Math.max(0.05, Q);
  const w = TAU * f / sr, cw = Math.cos(w), sw = Math.sin(w), al = sw / (2 * Q);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lp') { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; }
  else if (type === 'hp') { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = b0; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; }
  else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; }
  else { const A = Math.pow(10, db / 40); b0 = 1 + al * A; b1 = -2 * cw; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cw; a2 = 1 - al / A; }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}
class Biq {
  constructor(c) { this.c = c; this.x1 = this.x2 = this.y1 = this.y2 = 0; }
  run(x) {
    const c = this.c, y = c[0] * x + c[1] * this.x1 + c[2] * this.x2 - c[3] * this.y1 - c[4] * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y;
  }
}
function filt(a, type, f, Q, sr, db = 0) { const b = new Biq(coef(type, f, Q, sr, db)); for (let i = 0; i < a.length; i++) a[i] = b.run(a[i]); return a; }
function sweep(a, type, fFn, Q, sr, db = 0, i0 = 0, i1 = a.length) {
  const b = new Biq(null), n = i1 - i0;
  for (let i = i0; i < i1; i += 64) {
    b.c = coef(type, fFn((i - i0) / n), Q, sr, db);
    const e = Math.min(i1, i + 64); for (let j = i; j < e; j++) a[j] = b.run(a[j]);
  }
  return a;
}
function normalize(a, peak = 0.9) { let m = 0; for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (v > m) m = v; } if (m > 1e-9) { const k = peak / m; for (let i = 0; i < a.length; i++) a[i] *= k; } return a; }
// loudness-normalize: RMS over the first `win` seconds → target, with a peak ceiling
function normLoud(a, sr, win, target, cap = 0.98) {
  const n = Math.min(a.length, Math.floor(win * sr)); let e = 0, pk = 0;
  for (let i = 0; i < n; i++) e += a[i] * a[i];
  for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (v > pk) pk = v; }
  const r = Math.sqrt(e / Math.max(1, n)); if (r < 1e-9) return a;
  const k = Math.min(target / r, cap / Math.max(pk, 1e-9));
  for (let i = 0; i < a.length; i++) a[i] *= k; return a;
}
// offline transient compressor (instant attack, smooth release) to tame a pluck's crest factor
function squash(a, sr, thrRel = 0.3, ratio = 3, rel = 0.06) {
  let pk = 0; for (let i = 0; i < a.length; i++) pk = Math.max(pk, Math.abs(a[i]));
  if (pk < 1e-9) return a;
  const thr = pk * thrRel, k = Math.exp(-1 / (rel * sr)), ex = 1 - 1 / ratio; let env = 0;
  for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); env = v > env ? v : env * k + v * (1 - k); if (env > thr) a[i] *= Math.pow(thr / env, ex); }
  return a;
}
function fadeEdges(a, sr, inS = 0.002, outS = 0.02) {
  const ni = Math.min(a.length, Math.floor(inS * sr)), no = Math.min(a.length, Math.floor(outS * sr));
  for (let i = 0; i < ni; i++) a[i] *= i / ni;
  for (let i = 0; i < no; i++) a[a.length - 1 - i] *= i / no;
  return a;
}
const rnd = rng => rng.next() * 2 - 1;
// sine-ish tone with frequency/amplitude trajectories and harmonic weights
function addTone(a, sr, t0, dur, fFn, aFn, harm = [1]) {
  const i0 = Math.max(0, Math.floor(t0 * sr)), n = Math.min(a.length - i0, Math.floor(dur * sr));
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n; ph += fFn(u) / sr; ph -= Math.floor(ph);
    let s = 0; for (let k = 0; k < harm.length; k++) if (harm[k]) s += harm[k] * Math.sin(TAU * ph * (k + 1));
    a[i0 + i] += s * aFn(u);
  }
}
// decaying inharmonic partials [[freq, amp, tau]]
function addPartials(a, sr, t0, parts, maxDur = 4) {
  const i0 = Math.max(0, Math.floor(t0 * sr));
  for (const [f, amp, tau] of parts) {
    if (f >= sr * 0.48) continue;
    const n = Math.min(a.length - i0, Math.floor(Math.min(maxDur, tau * 7) * sr));
    const w = TAU * f / sr, d = Math.exp(-1 / (tau * sr)), ph = (f * 0.0137 + amp * 5.1) % TAU;
    // recursive oscillator: cheap and stable for these lengths
    let s1 = Math.sin(ph), s0 = Math.sin(ph - w), k = 2 * Math.cos(w), env = amp;
    for (let i = 0; i < n; i++) { const s = k * s1 - s0; s0 = s1; s1 = s; a[i0 + i] += s * env; env *= d; }
  }
}
// pitched membrane: sine sweeping f0→f1 with decay, plus an inharmonic (1,1)-mode
function membrane(a, sr, t0, f0, f1, sweepTau, tau, amp, mode = 0.3) {
  const i0 = Math.max(0, Math.floor(t0 * sr)), n = Math.min(a.length - i0, Math.floor(tau * 8 * sr));
  let p1 = 0, p2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, f = f1 + (f0 - f1) * Math.exp(-t / sweepTau);
    p1 += f / sr; p2 += f * 1.593 / sr;
    const e = Math.exp(-t / tau), atk = Math.min(1, t * 2500);
    a[i0 + i] += atk * amp * (e * Math.sin(TAU * p1) + mode * e * e * Math.sin(TAU * p2));
  }
}
// filtered noise burst
function burst(a, sr, t0, rng, type, f, Q, tau, amp, atk = 0.0006) {
  const i0 = Math.max(0, Math.floor(t0 * sr)), n = Math.min(a.length - i0, Math.floor(tau * 8 * sr));
  if (n <= 0) return;
  const b = new Biq(coef(type, f, Q, sr));
  for (let i = 0; i < n; i++) { const t = i / sr; a[i0 + i] += b.run(rnd(rng)) * amp * Math.min(1, t / atk) * Math.exp(-t / tau); }
}
// formant voice: glottal saw + breath through 3 time-varying bandpass formants. ctl(tSec) → {f, F:[3], amp}
const VOW = { a: [760, 1180, 2500], e: [470, 1880, 2550], i: [310, 2200, 2950], o: [500, 860, 2450], u: [340, 760, 2300] };
function voiceSynth(a, sr, i0, n, ctl, rng, o = {}) {
  const bp = [new Biq(null), new Biq(null), new Biq(null)], fg = [1, 0.6, 0.3], bw = [90, 120, 170];
  const breath = o.breath ?? 0.08, rasp = o.rasp ?? 0, fs = o.fs ?? 1;
  let ph = 0, jit = 0, f = 120, amp = 0, ampT = 0, shim = 1;
  n = Math.min(n, a.length - i0);
  for (let i = 0; i < n; i++) {
    if ((i & 63) === 0) {
      const c = ctl(i / sr); f = Math.max(30, c.f); ampT = c.amp;
      for (let k = 0; k < 3; k++) { const F = c.F[k] * fs; bp[k].c = coef('bp', F, F / bw[k], sr); }
    }
    amp += (ampT - amp) * 0.004;
    ph += f * (1 + jit) / sr;
    if (ph >= 1) { ph -= 1; if (rasp) { jit = rnd(rng) * rasp; shim = 1 + rnd(rng) * rasp * 2; } }
    const src = (1 - 2 * ph) * (1 - breath) * shim + rnd(rng) * breath * 1.6;
    let y = 0; for (let k = 0; k < 3; k++) y += bp[k].run(src) * fg[k];
    a[i0 + i] += y * amp;
  }
}
const mixV = (A, B, u) => [0, 1, 2].map(k => A[k] + (B[k] - A[k]) * u);

// Karplus–Strong string with Jaffe–Smith allpass tuning, pluck-position comb and stretch-factor loop filter.
function ksAdd(out, sr, f, t60, bright, posn, S, amp, rng) {
  const P = sr / f;
  let D = Math.floor(P - S), frac = P - S - D;
  if (frac < 0.15) { D -= 1; frac += 1; }
  if (D < 2) return;
  const C = (1 - frac) / (1 + frac);
  const ring = new Float32Array(D), tmp = new Float32Array(D);
  let lp = 0, mean = 0; const k = 0.04 + 0.92 * bright;
  for (let i = 0; i < D; i++) { lp += k * (rnd(rng) - lp); tmp[i] = lp; }
  const pd = Math.max(1, Math.round(posn * D));
  for (let i = 0; i < D; i++) { ring[i] = tmp[i] - (i >= pd ? tmp[i - pd] : 0) * 0.92; mean += ring[i]; }
  mean /= D; for (let i = 0; i < D; i++) ring[i] -= mean;
  const rho = Math.pow(0.001, 1 / (f * t60));
  let prev = 0, apx = 0, apy = 0, p = 0;
  for (let n = 0; n < out.length; n++) {
    const x = ring[p]; out[n] += x * amp;
    const l = ((1 - S) * x + S * prev) * rho; prev = x;
    const y = C * l + apx - C * apy; apx = l; apy = y;
    ring[p] = y; if (++p === D) p = 0;
  }
}

// ───────────────────────────── musical data ─────────────────────────────
// Scales in cents. Makam-flavoured ones use non-tempered intonation (we synthesize, so we can).
const MODES = {
  hicaz: [0, 113, 384, 498, 702, 883, 996],      // Turkish Hicaz (Rast on the 4th)
  hijaz: [0, 113, 384, 498, 702, 792, 996],      // Hijaz with Nahawand-ish upper jins
  ussak: [0, 165, 294, 498, 702, 792, 996],      // Uşşak: neutral (segâh) second
  phrygdom: [0, 100, 400, 500, 700, 800, 1000],
  phrygian: [0, 100, 300, 500, 700, 800, 1000],
  byzantine: [0, 100, 400, 500, 700, 800, 1100],
  mixolydian: [0, 200, 400, 500, 700, 900, 1000],
  dorian: [0, 200, 300, 500, 700, 900, 1000],
  aeolian: [0, 200, 300, 500, 700, 800, 1000],
  pentaMaj: [0, 200, 400, 700, 900],
};
// meters as pulse (eighth-note) groupings
const METERS = {
  '4/4': [2, 2, 2, 2], '3/4': [2, 2, 2], '6/8': [3, 3], '5/8': [2, 3], '7/8': [2, 2, 3],
  'k9': [2, 2, 2, 3], 's9': [3, 3, 3], '10/8': [3, 2, 2, 3], '2/4': [2, 2],
};
const TIMBRES = {
  divan: { t60: 3.5, bright: .19, pos: .23, S: .46, courses: [-2, 2], peaks: [[195, 1.2, 2], [640, 1, -1]], lp: 3100, hp: 68, pick: 0, dur: 3.8 },
  oud: { t60: 1.5, bright: 0.5, pos: 0.16, S: 0.5, courses: [-1.5, 1.5], peaks: [[100, 1.4, 5], [230, 1.2, 4], [1250, 1.5, -3]], lp: 3800, hp: 60, pick: 0.3, dur: 2.2 },
  saz: { t60: 2.0, bright: 0.63, pos: 0.14, S: 0.32, courses: [-4, 4], oct: 0.28, peaks: [[280, 1.1, 3], [1900, 1.3, 1.5]], lp: 5100, hp: 90, pick: 0.19, dur: 2.4, trim: 1.12 },
  lute: { t60: 1.7, bright: 0.6, pos: 0.2, S: 0.48, courses: [-1.5, 1.5], peaks: [[160, 1.4, 4], [480, 1.1, 2]], lp: 5000, hp: 70, pick: 0.15, dur: 2.2, trim: 1.25 },
  harp: { t60: 2.8, bright: 0.42, pos: 0.33, S: 0.45, courses: [0], peaks: [[220, 1, 2]], lp: 5200, hp: 60, pick: 0.05, dur: 3.0 },
  lyre: { t60: 2.2, bright: 0.62, pos: 0.25, S: 0.42, courses: [-3, 3], peaks: [[200, 1.2, 4], [900, 1, 2]], lp: 4500, hp: 80, pick: 0.1, dur: 2.6 },
  gusli: { t60: 2.4, bright: 0.7, pos: 0.22, S: 0.4, courses: [-2.5, 2.5], peaks: [[350, 1.2, 3], [2200, 1.5, 3]], lp: 6500, hp: 90, pick: 0.12, dur: 2.6 },
};
const LEADS = {
  ney: { kind: 'wind', h2: 0.12, lp: 3200, vib: 12, vibRate: 4.8, att: 0.07, gain: 0.31 },
  svirel: { kind: 'wind', h2: 0.18, lp: 4200, vib: 10, vibRate: 5.6, att: 0.04, gain: 0.28 },
  recorder: { kind: 'wind', h2: 0.25, lp: 4800, vib: 6, vibRate: 5.2, att: 0.03, gain: 0.26 },
  flute: { kind: 'wind', h2: 0.1, lp: 4200, vib: 9, vibRate: 5.0, att: 0.05, gain: 0.28 },
  whistle: { kind: 'wind', h2: 0.06, lp: 6500, vib: 8, vibRate: 6.0, att: 0.02, gain: 0.24 },
  bowedDark: { kind: 'bow', lp: 1900, f1: 700, f2: 1700, vib: 18, vibRate: 5.5, att: 0.09, gain: 0.4, det: 5 },
  lyra: { kind: 'bow', lp: 3400, f1: 1000, f2: 2800, vib: 16, vibRate: 6.2, att: 0.06, gain: 0.34, det: 4 },
  fiddle: { kind: 'bow', lp: 3000, f1: 850, f2: 2400, vib: 14, vibRate: 5.8, att: 0.07, gain: 0.34, det: 6 },
};
const DRONES = {
  soft: { cut: 520, lfo: 200, parts: [[1, 0.5], [0.5, 0.6], [1.5, 0.22]], gain: 0.14, det: 7 },
  throat: { cut: 420, lfo: 120, parts: [[0.5, 0.85], [1, 0.35]], gain: 0.17, det: 4, overtone: true },
  hurdy: { cut: 1300, lfo: 160, parts: [[1, 0.5], [0.5, 0.5], [1.5, 0.35]], gain: 0.09, det: 3 },
  bowedLow: { cut: 650, lfo: 260, parts: [[0.5, 0.7], [1, 0.35], [0.75, 0.3]], gain: 0.14, det: 8 },
  pipes: { cut: 2100, lfo: 60, parts: [[1, 0.5], [0.5, 0.5], [2, 0.15]], gain: 0.06, det: 2 },
};
const CHOIRS = {
  chant: { vowel: 'a', fs: 1, gain: 0.055, det: 9 },
  male: { vowel: 'o', fs: 0.92, gain: 0.065, det: 10 },
  ison: { vowel: 'o', fs: 1, gain: 0.08, det: 7 },
};
const KIT_GAIN = { cymbal: 0.5, jingle: 0.6, davulTek: 0.9, frameTek: 0.85 };   // kit voices are loudness-normalized; accents a little under
const KITS = {
  davul: { D: 'davulDum', T: 'davulTek', t: 'davulTek', K: 'cymbal' },
  def: { D: 'frameDum', T: 'frameTek', t: 'frameTek', K: 'jingle' },
  frameSoft: { D: 'frameDum', T: 'frameTek', t: 'frameTek', K: 'jingle' },
  tabor: { D: 'taborLow', T: 'tabor', t: 'tabor', K: 'cymbal' },
  bodhran: { D: 'bodhran', T: 'bodhranTek', t: 'bodhranTek', K: null },
  north: { D: 'davulDum', T: 'bodhranTek', t: 'bodhranTek', K: null },
};
// culture → musical style
const STYLES = {
  steppe: { modes: ['hicaz', 'ussak'], tonic: 146.83, pluck: 'saz', answer: 'saz', leads: ['bowedDark', 'ney'], drone: 'throat', choir: null, kit: 'davul', dom: 3, orn: 0.35, glide: 0.3, hetero: 0.5, taksim: true, chordal: false, leadOct: 2, bells: null },
  desert: { modes: ['hijaz', 'phrygdom'], tonic: 146.83, pluck: 'oud', answer: 'oud', leads: ['ney'], drone: 'soft', choir: null, kit: 'def', dom: 3, orn: 0.45, glide: 0.4, hetero: 0.6, taksim: true, chordal: false, leadOct: 2, bells: null },
  empire: { modes: ['phrygian', 'byzantine'], tonic: 130.81, pluck: 'harp', answer: 'lute', leads: ['lyra'], drone: null, choir: 'ison', kit: 'frameSoft', dom: 4, orn: 0.3, glide: 0.25, hetero: 0.3, taksim: false, chordal: false, leadOct: 2, bells: 'church' },
  west: { modes: ['mixolydian', 'dorian'], tonic: 146.83, pluck: 'lute', answer: 'harp', leads: ['recorder', 'fiddle'], drone: 'hurdy', choir: 'chant', kit: 'tabor', dom: 4, orn: 0.15, glide: 0.08, hetero: 0.15, taksim: false, chordal: true, progs: [[0, 6, 3, 0], [0, 4, 6, 0], [0, 3, 4, 0]], leadOct: 2, bells: 'church' },
  north: { modes: ['dorian', 'aeolian'], tonic: 110, pluck: 'lyre', answer: 'lyre', leads: ['fiddle', 'flute'], drone: 'bowedLow', choir: 'male', kit: 'north', dom: 4, orn: 0.15, glide: 0.12, hetero: 0.2, taksim: false, chordal: true, progs: [[0, 5, 6, 0], [0, 3, 6, 0], [0, 6, 5, 4]], leadOct: 2, bells: null },
  forest: { modes: ['aeolian', 'dorian'], tonic: 164.81, pluck: 'gusli', answer: 'gusli', leads: ['svirel', 'fiddle'], drone: 'soft', choir: 'chant', kit: 'def', dom: 4, orn: 0.3, glide: 0.18, hetero: 0.3, taksim: false, chordal: true, progs: [[0, 5, 3, 4], [0, 6, 5, 4], [0, 3, 0, 4]], leadOct: 2, bells: 'hand' },
  highland: { modes: ['pentaMaj', 'mixolydian'], tonic: 110, pluck: 'harp', answer: 'harp', leads: ['whistle'], drone: 'pipes', choir: null, kit: 'bodhran', dom: 4, orn: 0.35, glide: 0.05, hetero: 0.2, taksim: false, chordal: true, progs: [[0, 4, 0, 4], [0, 6, 4, 0], [0, 3, 6, 0]], leadOct: 4, bells: null },
  _: { modes: ['dorian', 'aeolian'], tonic: 146.83, pluck: 'lute', answer: 'harp', leads: ['flute'], drone: 'soft', choir: 'chant', kit: 'frameSoft', dom: 4, orn: 0.2, glide: 0.1, hetero: 0.2, taksim: false, chordal: true, progs: [[0, 6, 3, 0], [0, 5, 6, 0]], leadOct: 2, bells: 'hand' },
};
const MOODS = {
  title: { bpm: 62, gain: .66 },
  map: { bpm: 78, density: 0.45, drums: 0.35, lead: 0.75, accomp: 'sparse', choir: 0.3, drone: 0.8, bells: 0.05, intensity: 0.45, rest: 0.3, taksim: 0.25, gain: 0.85 },
  travel: { bpm: 98, density: 0.55, drums: 0.85, lead: 0.75, accomp: 'ostinato', choir: 0.15, drone: 0.7, bells: 0, intensity: 0.62, rest: 0.12, taksim: 0.08, gain: 0.85 },
  town: { bpm: 104, density: 0.6, drums: 0.65, lead: 0.85, accomp: 'arp', choir: 0.12, drone: 0.4, bells: 0.15, intensity: 0.6, rest: 0.1, taksim: 0.05, gain: 0.85 },
  tavern: { bpm: 126, density: 0.7, drums: 1, lead: 0.95, accomp: 'strum', choir: 0, drone: 0.3, bells: 0, intensity: 0.8, rest: 0.04, taksim: 0, dance: true, gain: .78 },
  castle: { bpm: 70, density: 0.4, drums: 0.4, lead: 0.65, accomp: 'arpSlow', choir: 0.9, drone: 0.8, bells: 0.25, intensity: 0.55, rest: 0.15, taksim: 0.1, gain: 0.9 },
  battle: { bpm: 132, density: 0.65, drums: 1, lead: 0.9, accomp: 'ostinato', choir: 0.5, drone: 1, bells: 0, intensity: 1, rest: 0.02, taksim: 0, war: true, gain: .75 },
  siege: { bpm: 88, density: 0.45, drums: 1, lead: 0.6, accomp: 'ostinato', choir: 0.85, drone: 1, bells: 0.05, intensity: 0.85, rest: 0.06, taksim: 0, war: true, heavy: true, gain: .75 },
  night: { bpm: 58, density: 0.3, drums: 0, lead: 0.55, accomp: 'sparse', choir: 0.35, drone: 0.6, bells: 0, intensity: 0.3, rest: 0.45, taksim: 0.4, gain: 0.8 },
};
const STINGERS = { victory: 6.2, defeat: 7.6 };

function chooseMeter(mood, cul, rng) {
  const pick = arr => rng.pick(arr);
  const mak = cul === 'steppe' || cul === 'desert';
  switch (mood) {
    case 'tavern': return ({ steppe: 'k9', desert: pick(['k9', '10/8']), empire: '7/8', forest: '7/8', west: '6/8', north: pick(['6/8', '4/4']), highland: pick(['6/8', 's9']) })[cul] || '6/8';
    case 'travel': return ({ steppe: pick(['5/8', '7/8', '4/4']), desert: pick(['k9', '4/4']), empire: pick(['7/8', '4/4']), forest: pick(['2/4', '7/8']), highland: '6/8', west: pick(['6/8', '4/4']), north: '4/4' })[cul] || '4/4';
    case 'town': return ({ steppe: pick(['k9', '4/4']), desert: pick(['10/8', '4/4']), empire: pick(['7/8', '4/4']), forest: pick(['7/8', '2/4']), highland: '6/8', west: pick(['6/8', '3/4']), north: '4/4' })[cul] || '4/4';
    case 'battle': return mak && rng.chance(0.35) ? '7/8' : '4/4';
    case 'siege': return '4/4';
    case 'map': return mak && rng.chance(0.3) ? 'k9' : rng.chance(0.25) ? '3/4' : '4/4';
    default: return rng.chance(0.2) ? '3/4' : '4/4';
  }
}

// ───────────────────────────── bake library: every one-shot sound, synthesized into a buffer once ─────────────────────────────
// Each entry: [seconds, channels, sampleRate|0, fn(chs, sr, rng, variant, arg)]
function loopify(a, sr, xf = 0.3) {  // crossfade tail into head so the buffer loops seamlessly
  const X = Math.min(Math.floor(xf * sr), a.length >> 2), n = a.length - X;
  for (let i = 0; i < X; i++) { const u = i / X; a[i] = a[i] * u + a[n + i] * (1 - u); }
  for (let i = n; i < a.length; i++) a[i] = a[i - n];  // tail now duplicates the head; loopEnd trims it
  return n;
}
function crowdVoice(a, sr, rng, o) {
  // a stream of syllables with word gaps and phrase intonation
  const segs = []; let t = rng.float(0, 0.6); const T = a.length / sr;
  const base = o.base ?? rng.float(105, 230), vowels = 'aaeeioou';
  while (t < T) {
    const words = rng.int(1, 4);
    for (let w = 0; w < words && t < T; w++) {
      const syl = rng.int(1, 3), wf = base * rng.float(0.9, 1.15);
      for (let s = 0; s < syl; s++) {
        const d = rng.float(o.syl0 ?? 0.09, o.syl1 ?? 0.22);
        segs.push({ t0: t, t1: t + d, f: wf * (1 - s * 0.04) * (o.rise ? 1 + s * 0.1 : 1), A: VOW[vowels[rng.int(0, 7)]], B: VOW[vowels[rng.int(0, 7)]], amp: rng.float(0.5, 1) });
        t += d;
      }
      t += rng.float(0.02, 0.12);
    }
    t += rng.float(o.gap0 ?? 0.15, o.gap1 ?? 0.7);
  }
  let j = 0;
  voiceSynth(a, sr, 0, a.length, tt => {
    while (j < segs.length - 1 && tt > segs[j].t1) j++;
    const s = segs[j];
    if (!s || tt < s.t0 || tt > s.t1) return { f: s ? s.f : base, F: VOW.a, amp: 0 };
    const u = (tt - s.t0) / (s.t1 - s.t0);
    return { f: s.f * (1 + 0.06 * Math.sin(u * 3)), F: mixV(s.A, s.B, u), amp: s.amp * Math.pow(Math.sin(Math.PI * u), 0.6) * (o.gain ?? 1) };
  }, rng, { breath: o.breath ?? 0.12, rasp: o.rasp ?? 0.02, fs: o.fs ?? (base > 170 ? 1.15 : 1) });
}
function birdNotes(a, sr, rng, notes) { for (const n of notes) addTone(a, sr, n.t, n.d, u => n.f0 + (n.f1 - n.f0) * (n.shape === 'arch' ? Math.sin(Math.PI * u) : u), u => n.a * Math.pow(Math.sin(Math.PI * u), 0.5), n.h || [1, 0.08]); }

// Short foreground details for the title plates. Each is baked once on
// demand. A slow release and a small attack keep both ends free of ticks.
function detail(seconds, draw) {
  return [seconds, 1, 22050, ([a], sr, rng) => {
    draw(a, sr, rng);
    fadeEdges(a, sr, .004, .09);
    normalize(a, .62);
  }];
}

const GEN = {
  pennant: detail(1.42, (a, sr, r) => {
    for (const [t, f, g] of [[0, 210, .7], [.17, 280, .5], [.63, 160, .9], [.91, 320, .35]]) {
      burst(a, sr, t, r, 'bp', f, .8, .084, g, .039);
      burst(a, sr, t + .053, r, 'bp', 770, 1.2, .032, g * .22, .006);
    }
  }),
  silk: detail(1.38, (a, sr, r) => {
    for (let i = 0; i < 19; i++) {
      const t = i * .052;
      burst(a, sr, t, r, 'bp', 460 + 380 * Math.sin(3*t), 1.3, .041, Math.sin(6*t)**2, .022);
    }
  }),
  embers: detail(1.5, (a, sr, r) => {
    burst(a, sr, 0, r, 'bp', 315, .83, .36, .21, .16);
    const n = r.int(5, 13);
    for (let i = 0; i < n; i++) {
      const t = r.float(.02, 1.25), f = r.float(680, 2950);
      burst(a, sr, t, r, 'bp', f, .82, r.float(.004, .023), r.float(.14, .52), .0015);
      burst(a, sr, t + .01, r, 'bp', 360, .76, .05, .11);
    }
  }),
  hoofbeats: detail(2.8, (a, sr, r) => {
    for (let i = 0; i < 9; i++) {
      const t = .024 + i * .29 + (i % 2 ? -.054 : 0) + r.float(-.018, .018);
      const g = (.38 + .54 * Math.sin(i * Math.PI / 8)) * r.float(.68, 1);
      membrane(a, sr, t, 210, 97, .018, .043, g * .7);
      membrane(a, sr, t + .035, 305, 143, .009, .037, g * .57);
      burst(a, sr, t + .038, r, 'bp', 760, .8, .04, g * 1.8, .004);
      addPartials(a, sr, t, [[370, .27*g, .022], [620, .25*g, .014]]);
    }
  }),
  packBell: detail(2, (a, sr) => {
    for (const [t, g] of [[0, 1], [.31, .47], [.85, .36]])
      addPartials(a, sr, t, [[872, g, .22], [886, g*.5, .28], [1560, g*.42, .15], [2357, g*.2, .07]]);
  }),
  buckle: detail(.86, (a, sr) => {
    for (const t of [0, .058, .17])
      addPartials(a, sr, t, [[610, .4, .026], [1260, .6, .087], [1950, .27, .053]]);
  }),
  lapping: detail(2.35, (a, sr, r) => {
    // A short bow wave followed by little rising bubble resonances.
    burst(a, sr, 0, r, 'bp', 280, .74, .44, .78, .31);
    burst(a, sr, .64, r, 'bp', 435, .67, .33, .37, .13);
    for (let i = 0; i < 36; i++) {
      const t = r.float(.18, 1.69), f = r.float(340, 1820);
      burst(a, sr, t, r, 'bp', f, 2.1, r.float(.013, .048), .14 * (1 - .42*t), .007);
      addTone(a, sr, t, r.float(.01, .033), u => f * (1 + .14*u),
        u => .023 * Math.sin(u * Math.PI) * (1 - .48*t));
    }
  }),
  timber: detail(1.1, (a, sr, r) => {
    for (let i = 0; i < 16; i++) {
      const f = 153 + 28 * Math.sin(i * .25), g = Math.sin(i * Math.PI / 16);
      const t = .029*i + .0012*i*i + r.float(0, .015);
      addPartials(a, sr, t, [[f, .46*g, .025], [f*2.8, .38*g, .018], [f*4.2, .22*g, .022]]);
      burst(a, sr, t, r, 'bp', 605, 1.5, .023, g);
    }
  }),
  cranes: detail(2, (a, sr) => {
    for (const [t, f, g] of [[0, 478, 1], [.24, 405, .62], [.95, 463, .75]])
      addTone(a, sr, t, .42, u => f*(.96 + .11*Math.sin(u*4) + .012*Math.sin(115*u)),
        u => g * Math.sin(Math.PI*u)**.83 * (.76 + .24*Math.cos(108*u)), [.38, .85, 1, .62, .41, .21]);
  }),
  copper: detail(1.6, (a, sr, r) => {
    membrane(a, sr, 0, 270, 125, .009, .043, .62);
    burst(a, sr, .004, r, 'bp', 1500, .95, .016, .88);
    addPartials(a, sr, 0, [[585, .56, .19], [591, .36, .24], [1377, .46, .13], [2230, .34, .09]]);
  }),
  soundboard: detail(2.9, (a, sr) => {
    // Open courses tuned to the tonic and fifth of Akşam Göçü.
    addPartials(a, sr, 0, [[146.83, .8, .46], [294, .4, .36], [439, .25, .27]]);
    addPartials(a, sr, .087, [[220, .7, .57], [220.8, .54, .49], [440, .29, .26]]);
  }),
  // ── noise beds (loops)
  rainfall: [5.3, 2, 22050, (channels, sr, r) => {
    // Fine spray behind scattered drops. Different impacts at each ear
    // keep the wet foreground distinct from the continuous wind.
    let end;
    for (const a of channels) {
      let mist = 0;
      for (let i = 0; i < a.length; i++) {
        mist += .19 * (rnd(r) - mist);
        a[i] = mist * .72;
      }
      for (let t = 0; t < a.length / sr; t += r.float(.002, .018)) {
        const f = r.float(600, 3900);
        burst(a, sr, t, r, 'bp', f, r.float(.65, 2.8), r.float(.008, .036), .18 + .78*r.next()**4);
      }
      normLoud(a, sr, 5, .16);
      end = loopify(a, sr, .55);
    }
    return end;
  }],
  pink: [4, 2, 0, (c, sr, r) => { let n = 0; for (const a of c) { let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0; for (let i = 0; i < a.length; i++) { const w = rnd(r); b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; a[i] = (b0 + b1 + b2 + b3 + b4 + b5 + w * 0.5362) * 0.11; } n = loopify(a, sr, 0.5); } return n; }],
  brown: [4, 2, 0, (c, sr, r) => { let n = 0; for (const a of c) { let y = 0; for (let i = 0; i < a.length; i++) { y = (y + 0.02 * rnd(r)) / 1.02; a[i] = y * 3.2; } filt(a, 'hp', 20, 0.7, sr); n = loopify(a, sr, 0.5); normalize(a, 0.7); } return n; }],
  murmur: [7, 2, 22050, (c, sr, r) => { let n = 0; for (const a of c) { for (let v = 0; v < 6; v++) crowdVoice(a, sr, r, { gain: r.float(0.5, 1) }); filt(a, 'lp', 2800, 0.7, sr); filt(a, 'hp', 110, 0.7, sr); n = loopify(a, sr, 0.6); normalize(a, 0.7); } return n; }],

  // ── kit
  davulDum: [1.3, 1, 0, (c, sr, r, v) => { const a = c[0], k = 1 + v * 0.03; membrane(a, sr, 0, 96 * k, 52 * k, 0.03, 0.42, 1, 0.35); burst(a, sr, 0, r, 'lp', 260, 0.8, 0.05, 0.9); burst(a, sr, 0, r, 'bp', 1300, 1.2, 0.012, 0.35); normLoud(a, sr, 0.08, 0.3); }],
  davulTek: [0.35, 1, 0, (c, sr, r, v) => { const a = c[0]; burst(a, sr, 0, r, 'bp', 3400 + v * 200, 1.1, 0.022, 1); membrane(a, sr, 0, 430, 390, 0.01, 0.035, 0.45, 0.2); burst(a, sr, 0, r, 'hp', 6000, 0.7, 0.008, 0.35); normLoud(a, sr, 0.08, 0.3); }],
  frameDum: [0.9, 1, 0, (c, sr, r, v) => { const a = c[0], k = 1 + v * 0.025; membrane(a, sr, 0, 132 * k, 80 * k, 0.02, 0.28, 1, 0.3); burst(a, sr, 0, r, 'lp', 420, 0.8, 0.04, 0.45); normLoud(a, sr, 0.08, 0.3); }],
  frameTek: [0.3, 1, 0, (c, sr, r, v) => { const a = c[0]; burst(a, sr, 0, r, 'bp', 2200 + v * 150, 2, 0.032, 1); membrane(a, sr, 0, 620, 570, 0.008, 0.03, 0.4, 0.2); normLoud(a, sr, 0.08, 0.3); }],
  jingle: [0.45, 1, 0, (c, sr, r) => { const a = c[0]; const P = []; for (let i = 0; i < 7; i++) P.push([r.float(4300, 9200), r.float(0.2, 0.5), r.float(0.04, 0.12)]); for (let k = 0; k < 3; k++) addPartials(a, sr, k * 0.012 * r.float(0.5, 1.5), P.map(p => [p[0] * r.float(0.98, 1.02), p[1], p[2]])); burst(a, sr, 0, r, 'hp', 5500, 0.7, 0.06, 0.4); normalize(a, 0.6); }],
  tabor: [0.45, 1, 0, (c, sr, r, v) => { const a = c[0]; membrane(a, sr, 0, 215 + v * 6, 182, 0.01, 0.08, 0.7, 0.25); burst(a, sr, 0, r, 'bp', 2600, 0.8, 0.11, 0.85); normLoud(a, sr, 0.08, 0.3); }],
  taborLow: [0.7, 1, 0, (c, sr, r, v) => { const a = c[0]; membrane(a, sr, 0, 112 + v * 3, 84, 0.02, 0.22, 1, 0.3); burst(a, sr, 0, r, 'lp', 600, 0.8, 0.05, 0.5); normLoud(a, sr, 0.08, 0.3); }],
  bodhran: [0.9, 1, 0, (c, sr, r, v) => { const a = c[0]; membrane(a, sr, 0, 108 + v * 3, 70, 0.03, 0.32, 1, 0.4); burst(a, sr, 0, r, 'bp', 720, 1.2, 0.03, 0.35); normLoud(a, sr, 0.08, 0.3); }],
  bodhranTek: [0.3, 1, 0, (c, sr, r, v) => { const a = c[0]; membrane(a, sr, 0, 245 + v * 8, 212, 0.008, 0.055, 0.7, 0.3); burst(a, sr, 0, r, 'bp', 1800, 1.2, 0.025, 0.5); normLoud(a, sr, 0.08, 0.3); }],
  cymbal: [2.4, 1, 0, (c, sr, r) => { const a = c[0]; const P = []; for (let i = 0; i < 26; i++) P.push([r.float(320, 9000), r.float(0.05, 0.25), r.float(0.25, 1.1)]); addPartials(a, sr, 0, P); burst(a, sr, 0, r, 'hp', 3200, 0.6, 0.5, 0.35, 0.002); normalize(a, 0.6); }],

  // ── bells (arg = freq)
  bell: [4.5, 1, 24000, (c, sr, r, v, f) => {
    const a = c[0]; f = f || 196; const P = [];
    for (const [m, amp, tau] of [[0.5, 0.5, 2.4], [1, 0.9, 1.7], [1.19, 0.55, 1.2], [1.5, 0.32, 0.95], [2, 0.5, 0.8], [2.51, 0.22, 0.5], [2.66, 0.18, 0.42], [3.01, 0.16, 0.32], [4.16, 0.1, 0.2]]) { P.push([f * m, amp, tau]); P.push([f * m + 0.6 + m * 0.3, amp * 0.5, tau * 0.9]); }
    addPartials(a, sr, 0, P); burst(a, sr, 0, r, 'hp', 2500, 0.7, 0.006, 0.4); fadeEdges(a, sr, 0.001, 0.3); normalize(a, 0.8);
  }],
  handbell: [2.4, 1, 24000, (c, sr, r, v, f) => {
    const a = c[0]; f = f || 880;
    addPartials(a, sr, 0, [[f, 1, 0.9], [f + 1.1, 0.5, 0.8], [f * 2.01, 0.45, 0.45], [f * 2.76, 0.32, 0.3], [f * 5.4, 0.12, 0.12], [f * 8.9, 0.05, 0.06]]);
    burst(a, sr, 0, r, 'hp', 4000, 0.7, 0.003, 0.2); fadeEdges(a, sr, 0.001, 0.2); normalize(a, 0.7);
  }],

  // ── ambience emitters
  warbler: [0.9, 1, 0, (c, sr, r) => { const n = r.int(8, 14), up = r.chance(0.5), N = []; let t = 0.02; const fa = r.float(3800, 4600); for (let i = 0; i < n; i++) { const k = up ? i / n : 1 - i / n; N.push({ t, d: 0.042, f0: fa + 900 * k + 700, f1: fa + 900 * k, a: 0.6 + 0.4 * Math.sin(i / n * Math.PI) }); t += r.float(0.055, 0.07); } birdNotes(c[0], sr, r, N); normalize(c[0], 0.5); }],
  thrush: [1.5, 1, 0, (c, sr, r) => { const n = r.int(3, 5), N = []; let t = 0.02; const ph = []; for (let i = 0; i < n; i++) ph.push({ d: r.float(0.1, 0.2), f0: r.float(1900, 3400), f1: r.float(1900, 3400), shape: r.chance(0.3) ? 'arch' : 'lin' }); for (let rep = 0; rep < 2; rep++) { for (const p of ph) { N.push({ t, ...p, a: 0.8, h: [1, 0.14, 0.04] }); t += p.d + r.float(0.03, 0.07); } t += 0.12; } birdNotes(c[0], sr, r, N); normalize(c[0], 0.5); }],
  sparrow: [0.8, 1, 0, (c, sr, r) => { const n = r.int(3, 7), N = []; let t = 0.02; for (let i = 0; i < n; i++) { N.push({ t, d: 0.036, f0: r.float(3500, 4100), f1: r.float(4600, 5200), shape: 'arch', a: 0.7 }); t += r.float(0.08, 0.11); } birdNotes(c[0], sr, r, N); normalize(c[0], 0.45); }],
  lark: [2.4, 1, 0, (c, sr, r) => { const a = c[0]; let tgt = 4000, f = 4000; const jumps = []; for (let t = 0; t < 2.4; t += 0.06) jumps.push(r.float(3000, 5400)); addTone(a, sr, 0.02, 2.3, u => { const j = jumps[Math.min(jumps.length - 1, Math.floor(u * 2.3 / 0.06))]; tgt = j; f += (tgt - f) * 0.02; return f + 300 * Math.sin(u * 2.3 * TAU * 23); }, u => 0.6 * Math.pow(Math.sin(Math.PI * u), 0.3) * (0.6 + 0.4 * Math.sin(u * 140)), [1, 0.1]); normalize(a, 0.45); }],
  cuckoo: [0.9, 1, 0, (c, sr, r) => { const f = r.float(650, 720); birdNotes(c[0], sr, r, [{ t: 0.02, d: 0.2, f0: f, f1: f * 0.98, a: 0.8, h: [1, 0.05] }, { t: 0.32, d: 0.34, f0: f * 0.81, f1: f * 0.79, a: 0.7, h: [1, 0.05] }]); normalize(c[0], 0.5); }],
  dove: [1.5, 1, 0, (c, sr, r) => { const a = c[0], f = r.float(390, 450); birdNotes(a, sr, r, [{ t: 0.02, d: 0.25, f0: f * 0.95, f1: f, a: 0.6, h: [1, 0.15] }, { t: 0.33, d: 0.42, f0: f * 1.12, f1: f * 1.05, a: 0.9, h: [1, 0.15] }, { t: 0.82, d: 0.32, f0: f, f1: f * 0.92, a: 0.6, h: [1, 0.15] }]); filt(a, 'lp', 1600, 0.7, sr); normalize(a, 0.5); }],
  woodpecker: [0.8, 1, 0, (c, sr, r) => { const a = c[0]; const n = r.int(12, 18); let t = 0.01, dt = 0.05; for (let i = 0; i < n; i++) { burst(a, sr, t, r, 'bp', 1100, 3, 0.008, 1 - i / n * 0.6); t += dt; dt *= 0.985; } normalize(a, 0.5); }],
  cricket: [0.22, 1, 0, (c, sr, r) => { const a = c[0], f = r.float(4500, 5100), n = r.int(3, 4); for (let i = 0; i < n; i++) addTone(a, sr, 0.005 + i * 0.026, 0.015, () => f, u => Math.sin(Math.PI * u), [1, 0.08]); normalize(a, 0.35); }],
  owl: [1.7, 1, 0, (c, sr, r) => { const a = c[0], f = r.float(360, 410); const nt = [[0.02, 0.34], [0.62, 0.14], [0.82, 0.55]]; for (const [t, d] of nt) { addTone(a, sr, t, d, u => f * (1 - 0.06 * u), u => Math.pow(Math.sin(Math.PI * u), 0.8), [1, 0.07]); burst(a, sr, t, r, 'lp', 700, 0.7, d * 0.4, 0.04, 0.05); } normalize(a, 0.5); }],
  wolf: [3.4, 1, 0, (c, sr, r) => { const a = c[0], f0 = r.float(270, 320), pk = r.float(500, 580); addTone(a, sr, 0.05, 3.2, u => (u < 0.2 ? f0 + (pk - f0) * smoothstep(0, 0.2, u) : u < 0.7 ? pk * (1 + 0.012 * Math.sin(u * 3.2 * TAU * 5)) : pk + (f0 * 1.15 - pk) * smoothstep(0.7, 1, u)), u => Math.pow(Math.sin(Math.PI * u), 0.5), [1, 0.45, 0.22, 0.1]); filt(a, 'peak', 650, 1.2, sr, 4); normalize(a, 0.55); }],
  frog: [0.45, 1, 0, (c, sr, r) => { const a = c[0], f = r.float(700, 950); for (const [t0, t1] of [[0, 0.12], [0.18, 0.27]]) for (let t = t0; t < t1; t += 1 / 42) addTone(a, sr, t, 0.012, () => f, u => Math.exp(-u * 4), [1, 0.5, 0.25]); filt(a, 'bp', 1100, 1.5, sr); normalize(a, 0.5); }],
  gull: [1.4, 1, 0, (c, sr, r) => { const a = c[0], n = r.int(2, 3), f = r.float(1400, 1650); for (let i = 0; i < n; i++) addTone(a, sr, 0.02 + i * 0.4, 0.33, u => f * (1 - 0.25 * u) * (1 + 0.03 * Math.sin(u * 40)), u => Math.pow(Math.sin(Math.PI * u), 0.4) * (1 - i * 0.2), [1, 0.6, 0.45, 0.3, 0.2, 0.12]); normalize(a, 0.45); }],
  crow: [1.3, 1, 0, (c, sr, r) => { const a = c[0], n = r.int(2, 3); for (let i = 0; i < n; i++) { const t0 = 0.02 + i * 0.38, d = 0.26; voiceSynth(a, sr, Math.floor(t0 * sr), Math.floor(d * sr), tt => ({ f: 360 - tt * 160, F: VOW.a, amp: Math.pow(Math.sin(Math.PI * clamp(tt / d, 0, 1)), 0.5) }), r, { rasp: 0.35, breath: 0.3, fs: 1.5 }); } normalize(a, 0.5); }],
  hawk: [1.3, 1, 0, (c, sr, r) => { const a = c[0]; addTone(a, sr, 0.02, 1.15, u => 3200 - 1100 * u + 60 * Math.sin(u * 60), u => Math.min(1, u * 12) * Math.pow(1 - u, 1.2), [1, 0.4, 0.2]); burst(a, sr, 0.02, r, 'bp', 3000, 1.5, 0.3, 0.06, 0.05); normalize(a, 0.45); }],
  dog: [0.65, 1, 0, (c, sr, r) => { const a = c[0], f = r.float(330, 450); for (const t0 of [0.01, 0.3]) voiceSynth(a, sr, Math.floor(t0 * sr), Math.floor(0.17 * sr), tt => ({ f: f * (1 - tt * 1.8), F: mixV(VOW.a, VOW.o, tt / 0.17), amp: Math.pow(Math.sin(Math.PI * clamp(tt / 0.17, 0, 1)), 0.4) }), r, { rasp: 0.25, breath: 0.35, fs: 1.25 }); normalize(a, 0.6); }],
  rooster: [1.9, 1, 0, (c, sr, r) => { const a = c[0], k = r.float(0.92, 1.08); const S = [[0.02, 0.17, 520, 540, 'o'], [0.21, 0.14, 600, 620, 'o'], [0.37, 0.24, 780, 800, 'i'], [0.63, 1.05, 790, 610, 'u']]; for (const [t0, d, f0, f1, vw] of S) voiceSynth(a, sr, Math.floor(t0 * sr), Math.floor(d * sr), tt => { const u = clamp(tt / d, 0, 1); return { f: k * (f0 + (f1 - f0) * u) * (1 + 0.02 * Math.sin(tt * 60)), F: vw === 'u' ? mixV(VOW.u, VOW.o, u) : VOW[vw], amp: Math.pow(Math.sin(Math.PI * u), 0.35) }; }, r, { rasp: 0.18, breath: 0.2, fs: 1.5 }); normalize(a, 0.55); }],
  chop: [0.3, 1, 0, (c, sr, r) => { const a = c[0]; membrane(a, sr, 0, 185, 140, 0.01, 0.05, 0.9, 0.3); burst(a, sr, 0, r, 'bp', 900, 1.5, 0.035, 0.8); burst(a, sr, 0, r, 'hp', 3000, 0.7, 0.005, 0.5); normalize(a, 0.7); }],
  clink: [0.4, 1, 0, (c, sr, r) => { const a = c[0], k = r.float(0.9, 1.15); for (const [t, g] of [[0, 1], [r.float(0.04, 0.08), 0.45]]) { addPartials(a, sr, t, [[1700 * k, 0.6 * g, 0.08], [2900 * k, 0.4 * g, 0.06], [4600 * k, 0.25 * g, 0.04], [6100 * k, 0.12 * g, 0.03]]); burst(a, sr, t, r, 'hp', 3000, 0.7, 0.002, 0.3 * g); } normalize(a, 0.55); }],
  laugh: [1.2, 1, 0, (c, sr, r) => { const a = c[0]; let f = r.float(170, 260), t = 0.02; const n = r.int(4, 7); for (let i = 0; i < n; i++) { const d = r.float(0.09, 0.13), g = 1 - i / n * 0.5, ff = f; voiceSynth(a, sr, Math.floor(t * sr), Math.floor(d * sr), tt => ({ f: ff * (1 - tt * 0.6), F: VOW.a, amp: g * Math.pow(Math.sin(Math.PI * clamp(tt / d, 0, 1)), 0.5) }), r, { breath: 0.35, rasp: 0.05, fs: ff > 200 ? 1.15 : 1 }); t += d + r.float(0.03, 0.06); f *= 0.94; } normalize(a, 0.6); }],
  call: [1.8, 1, 0, (c, sr, r) => { const a = c[0], base = r.float(150, 230), steps = [1, 9 / 8, 6 / 5, 4 / 3, 3 / 2], n = r.int(2, 4); let t = 0.02; for (let i = 0; i < n; i++) { const last = i === n - 1, d = last ? r.float(0.55, 0.85) : r.float(0.18, 0.36), f = base * r.pick(steps), A = VOW[r.pick(['a', 'a', 'e', 'o', 'i'])], B = VOW[r.pick(['a', 'o', 'u'])]; voiceSynth(a, sr, Math.floor(t * sr), Math.floor(d * sr), tt => { const u = clamp(tt / d, 0, 1); return { f: f * (last ? 1 - 0.08 * u : 1) * (1 + 0.01 * Math.sin(tt * 34)), F: mixV(A, B, u), amp: Math.pow(Math.sin(Math.PI * u), 0.3) }; }, r, { breath: 0.1, rasp: 0.04, fs: base > 190 ? 1.12 : 1 }); t += d + 0.02; } normalize(a, 0.6); }],
  crackle: [0.12, 1, 0, (c, sr, r) => { const a = c[0], n = r.int(1, 3); for (let i = 0; i < n; i++) burst(a, sr, r.float(0, 0.05), r, 'bp', r.float(1800, 6000), 1.5, r.float(0.0015, 0.004), r.float(0.4, 1), 0.0001); if (r.chance(0.3)) burst(a, sr, 0, r, 'lp', 500, 0.7, 0.01, 0.5); normalize(a, 0.6); }],
  drip: [0.12, 1, 0, (c, sr, r) => { const f0 = r.float(900, 1400); addTone(c[0], sr, 0.002, 0.06, u => f0 * (1 + 1.4 * Math.min(1, u * 3)), u => Math.exp(-u * 5), [1]); normalize(c[0], 0.4); }],
  thunder: [5, 2, 22050, (c, sr, r) => { const env = []; for (let i = 0; i < 60; i++) env.push(r.float(0.3, 1)); for (const a of c) { let y = 0; for (let i = 0; i < a.length; i++) { const t = i / a.length; y = (y + 0.03 * rnd(r)) / 1.03; const e = env[Math.floor(t * 59)] * Math.exp(-t * 2.6) * Math.min(1, t * 30); a[i] = y * e * 5; } filt(a, 'lp', 220, 0.7, sr); burst(a, sr, 0.04, r, 'bp', 900, 0.6, 0.18, 0.12, 0.01); normalize(a, 0.9); } }],
  step: [0.18, 1, 0, (c, sr, r) => { const a = c[0]; membrane(a, sr, 0, 125, 90, 0.01, 0.03, 0.6, 0.2); burst(a, sr, 0, r, 'bp', 1700, 1, 0.018, 0.45); burst(a, sr, 0.008, r, 'hp', 3500, 0.7, 0.01, 0.2); normalize(a, 0.6); }],
  shout: [1.4, 1, 0, (c, sr, r) => { const a = c[0]; for (let k = 0; k < 3; k++) { const f = r.float(160, 220), d = r.float(0.8, 1.25), t0 = r.float(0, 0.12); voiceSynth(a, sr, Math.floor(t0 * sr), Math.floor(d * sr), tt => { const u = clamp(tt / d, 0, 1); return { f: f * (1 + 0.35 * smoothstep(0, 0.35, u)), F: mixV(VOW.a, VOW.o, u * 0.6), amp: Math.min(1, u * 8) * Math.pow(1 - u, 0.5) }; }, r, { rasp: 0.12, breath: 0.2 }); } filt(a, 'hp', 120, 0.7, sr); normalize(a, 0.7); }],

  // ── sfx
  click: [0.07, 1, 0, (c, sr, r, v) => { const a = c[0], k = 1 + (v - 1) * 0.08; burst(a, sr, 0, r, 'bp', 2400 * k, 3, 0.002, 0.6); membrane(a, sr, 0, 230 * k, 185 * k, 0.004, 0.016, 0.8, 0.4); normalize(a, 0.5); }],
  hover: [0.05, 1, 0, (c, sr, r) => { const a = c[0]; burst(a, sr, 0, r, 'hp', 3800, 0.7, 0.005, 0.5, 0.002); addTone(a, sr, 0, 0.03, () => 1850, u => 0.12 * Math.exp(-u * 6)); normalize(a, 0.25); }],
  open: [0.55, 1, 0, (c, sr, r) => { const a = c[0]; for (let i = 0; i < 70; i++) { const t = Math.pow(r.next(), 1.4) * 0.36; burst(a, sr, t, r, 'bp', r.float(2500, 5500), 1, 0.002, r.float(0.2, 0.6) * (1 - t * 2)); } const sw = new Float32Array(a.length); for (let i = 0; i < sw.length; i++) sw[i] = rnd(r) * Math.sin(Math.PI * Math.min(1, i / (0.36 * sr))) * 0.25; sweep(sw, 'bp', u => 1200 + 2600 * u, 0.9, sr); for (let i = 0; i < a.length; i++) a[i] += sw[i]; membrane(a, sr, 0.33, 145, 110, 0.01, 0.05, 0.7, 0.3); normalize(a, 0.6); }],
  close: [0.4, 1, 0, (c, sr, r) => { const a = c[0], n = Math.floor(0.13 * sr); const sw = new Float32Array(n); for (let i = 0; i < n; i++) sw[i] = rnd(r) * Math.sin(Math.PI * i / n) * 0.3; sweep(sw, 'bp', u => 3200 - 2200 * u, 0.9, sr); for (let i = 0; i < n; i++) a[i] += sw[i]; membrane(a, sr, 0.1, 125, 88, 0.01, 0.06, 1, 0.3); burst(a, sr, 0.1, r, 'lp', 600, 0.7, 0.03, 0.6); normalize(a, 0.65); }],
  page: [0.5, 1, 0, (c, sr, r) => { const a = c[0], n = Math.floor(0.4 * sr); const sw = new Float32Array(n); for (let i = 0; i < n; i++) { const u = i / n; sw[i] = rnd(r) * Math.pow(Math.sin(Math.PI * u), 1.5) * 0.35; } sweep(sw, 'bp', u => 900 + 2600 * Math.sin(Math.PI * Math.min(1, u * 1.3)), 0.8, sr); for (let i = 0; i < n; i++) a[i] += sw[i]; for (let i = 0; i < 18; i++) burst(a, sr, r.float(0.05, 0.35), r, 'bp', r.float(3000, 6000), 1.2, 0.0015, r.float(0.1, 0.35)); burst(a, sr, 0.36, r, 'lp', 400, 0.7, 0.02, 0.5); normalize(a, 0.55); }],
  error: [0.45, 1, 0, (c, sr, r) => { const a = c[0]; membrane(a, sr, 0, 155, 122, 0.01, 0.07, 1, 0.35); burst(a, sr, 0, r, 'lp', 500, 0.7, 0.02, 0.5); membrane(a, sr, 0.14, 122, 94, 0.01, 0.09, 0.9, 0.35); burst(a, sr, 0.14, r, 'lp', 450, 0.7, 0.02, 0.45); normalize(a, 0.7); }],
  coins: [0.8, 2, 0, (c, sr, r) => { const n = r.int(5, 8); for (let i = 0; i < n; i++) { const t = Math.pow(r.next(), 1.6) * 0.36, f = r.float(1850, 3850), d = r.float(.46, .92), g = r.float(0.4, 1), p = r.next(); const P = [[f, 1 * g, 0.18 * d], [f * 1.42, 0.6 * g, 0.12 * d], [f * 2.09, 0.4 * g, 0.08 * d], [f * 2.76, 0.25 * g, 0.05 * d]]; addPartials(c[0], sr, t, P.map(q => [q[0], q[1] * (1 - p) * 1.4, q[2]])); addPartials(c[1], sr, t, P.map(q => [q[0], q[1] * p * 1.4, q[2]])); burst(c[0], sr, t, r, 'hp', 3000, 0.7, 0.002, 0.3 * g); burst(c[1], sr, t, r, 'hp', 3000, 0.7, 0.002, 0.3 * g); } for (const a of c) { membrane(a, sr, .035, 370, 230, .012, .047, .72); filt(a, 'lp', 4200, .7, sr); normalize(a, .53); } }],
  coinsPouch: [0.6, 1, 0, (c, sr, r) => { const a = c[0]; for (let i = 0; i < 5; i++) { const t = r.float(0, 0.16), f = r.float(3000, 5000); addPartials(a, sr, t, [[f, 0.7, 0.1], [f * 1.42, 0.4, 0.07], [f * 2.09, 0.2, 0.05]]); } filt(a, 'lp', 2600, 0.7, sr); membrane(a, sr, 0.17, 115, 90, 0.01, 0.05, 1.1, 0.3); burst(a, sr, 0.17, r, 'lp', 600, 0.7, 0.04, 0.8); normalize(a, 0.65); }],
  coinDrop: [1.0, 1, 0, (c, sr, r) => { const a = c[0], f = r.float(2500, 3400); let t = 0, dt = 0.17, g = 1; for (let i = 0; i < 9; i++) { addPartials(a, sr, t, [[f, g, 0.12], [f * 1.42, 0.6 * g, 0.08], [f * 2.09, 0.35 * g, 0.05], [f * 2.76, 0.2 * g, 0.03]]); burst(a, sr, t, r, 'hp', 3000, 0.7, 0.002, 0.3 * g); t += dt; dt *= 0.66; g *= 0.72; } normalize(a, 0.6); }],
  sword: [1.0, 1, 0, (c, sr, r) => { const a = c[0], f = r.float(1350, 1900); const R = [1, 1.53, 2.31, 3.17, 4.12, 5.26], A = [0.6, 0.5, 0.45, 0.35, 0.25, 0.18], T = [0.36, 0.28, 0.2, 0.15, 0.1, 0.07]; const P = []; R.forEach((m, i) => { P.push([f * m, A[i], T[i]]); P.push([f * m + r.float(3, 7), A[i] * 0.6, T[i] * 0.9]); }); addPartials(a, sr, 0, P); burst(a, sr, 0, r, 'bp', 3500, 0.7, 0.01, 1.2); const n = Math.floor(0.16 * sr), sc = new Float32Array(n); for (let i = 0; i < n; i++) sc[i] = rnd(r) * Math.sin(Math.PI * i / n) * 0.12; filt(sc, 'hp', 2600, 0.7, sr); for (let i = 0; i < n; i++) a[i + Math.floor(0.012 * sr)] += sc[i]; normalize(a, 0.85); }],
  arrow: [0.65, 1, 0, (c, sr, r) => { const a = c[0], n = Math.floor(0.42 * sr), w = new Float32Array(n); for (let i = 0; i < n; i++) { const u = i / n; w[i] = rnd(r) * Math.pow(Math.sin(Math.PI * u), 2) * 0.6; } sweep(w, 'bp', u => 700 + 2600 * Math.sin(Math.PI * Math.min(1, u * 1.2)), 2.2, sr); for (let i = 0; i < n; i++) a[i] += w[i]; membrane(a, sr, 0.42, 230, 150, 0.01, 0.05, 1, 0.3); burst(a, sr, 0.42, r, 'bp', 900, 1.5, 0.03, 0.7); normalize(a, 0.75); }],
  shield: [0.6, 1, 0, (c, sr, r) => { const a = c[0]; membrane(a, sr, 0, 135, 92, 0.02, 0.11, 1, 0.4); burst(a, sr, 0, r, 'lp', 700, 0.7, 0.05, 0.8); addPartials(a, sr, 0, [[820, 0.15, 0.18], [1370, 0.1, 0.12], [2150, 0.07, 0.08]]); burst(a, sr, 0, r, 'bp', 2500, 0.8, 0.006, 0.4); normalize(a, 0.85); }],
  hammer: [1.8, 1, 0, (c, sr, r) => { const a = c[0], f = r.float(980, 1120); const P = [[f, 0.8, 0.9], [f * 2.56, 0.55, 0.6], [f * 4.3, 0.4, 0.35], [f * 6.1, 0.25, 0.22], [f * 8.0, 0.12, 0.12]]; addPartials(a, sr, 0, P); addPartials(a, sr, 0.13, P.map(p => [p[0], p[1] * 0.28, p[2] * 0.7])); burst(a, sr, 0, r, 'hp', 2000, 0.7, 0.006, 1); burst(a, sr, 0.13, r, 'hp', 2000, 0.7, 0.004, 0.3); membrane(a, sr, 0, 190, 160, 0.01, 0.03, 0.4, 0.2); normalize(a, 0.75); }],
  horn: [2.8, 1, 22050, (c, sr, r, v, f0) => {
    const a = c[0]; f0 = f0 || 110; const n = a.length, H = 24; let ph = 0;
    const amps = new Float32Array(H);
    for (let i = 0; i < n; i++) {
      const t = i / sr, A = Math.min(1, t / 0.22) * (t > 1.45 ? Math.max(0, 1 - (t - 1.45) / 0.85) : 1) * (0.85 + 0.15 * Math.sin(t * 2.2));
      const f = f0 * (0.94 + 0.06 * smoothstep(0, 0.18, t)) * (t > 1.48 ? 1 - 0.035 * smoothstep(1.48, 2.2, t) : 1) * (1 + (t > 0.7 ? 0.004 * Math.sin(t * TAU * 4.6) : 0));
      ph += f / sr; ph -= Math.floor(ph);
      if ((i & 31) === 0) { const al = 2.4 - 1.3 * A; for (let k = 0; k < H; k++) amps[k] = (f * (k + 1) < sr * 0.45) ? Math.pow(k + 1, -al) : 0; }
      let s = 0; for (let k = 0; k < H; k++) if (amps[k]) s += amps[k] * Math.sin(TAU * ph * (k + 1));
      a[i] = s * A;
    }
    filt(a, 'peak', 520, 1, sr, 1.5); filt(a, 'lp', 2400, 0.7, sr);
    burst(a, sr, 0, r, 'bp', 1200, 0.8, 0.4, 0.02, 0.1); normalize(a, 0.85);
  }],
  cheer: [2.6, 2, 22050, (c, sr, r) => {
    for (const a of c) {
      for (let k = 0; k < 12; k++) { const t0 = r.float(0, 0.45), d = r.float(0.8, 1.9), f = r.float(170, 330), A = VOW[r.pick(['a', 'e', 'o', 'a'])]; voiceSynth(a, sr, Math.floor(t0 * sr), Math.floor(d * sr), tt => { const u = clamp(tt / d, 0, 1); return { f: f * (1 + 0.18 * smoothstep(0, 0.3, u)), F: mixV(A, VOW.a, u), amp: Math.min(1, u * 6) * Math.pow(1 - u, 0.6) * 0.6 }; }, r, { rasp: 0.06, breath: 0.15, fs: f > 220 ? 1.15 : 1 }); }
      for (let k = 0; k < 40; k++) burst(a, sr, r.float(0.3, 2.3), r, 'bp', r.float(1100, 1800), 0.8, 0.006, r.float(0.3, 0.7) * 0.25);
      filt(a, 'hp', 140, 0.7, sr); normalize(a, 0.75);
    }
  }],
  door: [1.1, 1, 0, (c, sr, r) => {
    const a = c[0], n = Math.floor(0.8 * sr), imp = new Float32Array(n); let t = 0, rate = 40;
    while (t < 0.78) { const i = Math.floor(t * sr); if (i < n) imp[i] = r.float(0.5, 1) * Math.sin(Math.PI * t / 0.78); rate += (r.float(30, 95) - rate) * 0.15; t += 1 / rate; }
    const out = new Float32Array(n);
    for (const [f, Q, g] of [[320, 8, 1], [780, 6, 0.7], [1650, 5, 0.4]]) { const b = new Biq(coef('bp', f, Q, sr)); for (let i = 0; i < n; i++) out[i] += b.run(imp[i]) * g; }
    for (let i = 0; i < n; i++) a[i] += out[i] * 2;
    membrane(a, sr, 0.82, 95, 70, 0.02, 0.08, 1.2, 0.3); burst(a, sr, 0.82, r, 'lp', 400, 0.7, 0.05, 0.8); normalize(a, 0.7);
  }],
  gallop: [2.2, 1, 0, (c, sr, r) => { const a = c[0], per = 0.42; for (let s = 0; s < 5; s++) for (const [o, g] of [[0, 0.7], [0.09, 0.8], [0.19, 1]]) { const t = 0.02 + s * per + o + r.float(-0.008, 0.008), e = Math.sin(Math.PI * (t / 2.15)); membrane(a, sr, t, 165, 110, 0.01, 0.035, g * e, 0.2); burst(a, sr, t, r, 'bp', 1400, 0.8, 0.014, 0.5 * g * e); burst(a, sr, t, r, 'lp', 220, 0.7, 0.03, 0.4 * g * e); } normalize(a, 0.75); }],
  fire: [1.3, 1, 0, (c, sr, r) => { const a = c[0], n = a.length; for (let i = 0; i < n; i++) { const u = i / n; a[i] = rnd(r) * Math.min(1, u * 5) * Math.pow(1 - u, 1.3) * 0.5; } sweep(a, 'lp', u => 300 + 2400 * Math.sin(Math.PI * Math.min(1, u * 1.5)), 0.7, sr); for (let i = 0; i < 22; i++) burst(a, sr, r.float(0.1, 1.1), r, 'bp', r.float(2000, 6000), 1.5, 0.003, r.float(0.2, 0.6), 0.0001); normalize(a, 0.7); }],
  seal: [0.65, 1, 0, (c, sr, r) => { const a = c[0]; for (let i = 0; i < 8; i++) burst(a, sr, r.float(0, 0.05), r, 'hp', 4000, 0.7, 0.002, 0.2); membrane(a, sr, 0.06, 92, 68, 0.02, 0.07, 1, 0.3); const n = Math.floor(0.25 * sr), sq = new Float32Array(n); for (let i = 0; i < n; i++) { const u = i / n; sq[i] = rnd(r) * Math.sin(Math.PI * u) * (0.6 + 0.4 * Math.sin(u * TAU * 7)) * 0.35; } filt(sq, 'lp', 520, 1.2, sr); const o = Math.floor(0.07 * sr); for (let i = 0; i < n; i++) a[o + i] += sq[i]; normalize(a, 0.7); }],
  dice: [1.15, 1, 0, (c, sr, r) => { const a = c[0]; for (let i = 0; i < 32; i++) burst(a, sr, r.float(0, 0.33), r, 'bp', r.float(2400, 4000), 4, 0.004, r.float(0.15, 0.4)); filt(a, 'lp', 3500, 0.7, sr); let t = 0.45, dt = 0.13, g = 1; for (let i = 0; i < 7; i++) { burst(a, sr, t, r, 'bp', r.float(1800, 2600), 6, 0.008, g); membrane(a, sr, t, 420, 380, 0.005, 0.01, 0.3 * g, 0.2); t += dt; dt *= 0.78; g *= 0.75; } normalize(a, 0.7); }],
  choirSwell: [2.0, 2, 22050, (c, sr, r, v, f) => {
    f = f || 220; c.forEach((a, ch) => {
      for (const m of [1, 1.25, 1.5, 2]) for (let k = 0; k < 2; k++) { const ff = f * m * (1 + (k ? 0.004 : -0.004) * (ch ? 1 : -1)); voiceSynth(a, sr, 0, a.length, tt => ({ f: ff * (1 + 0.006 * Math.sin(tt * TAU * 5.2 + k)), F: mixV(VOW.o, VOW.a, Math.min(1, tt * 1.5)), amp: Math.min(1, tt * 2.5) * Math.max(0, 1 - Math.max(0, tt - 1.2) / 0.75) * 0.5 }), r, { breath: 0.06 }); }
      filt(a, 'lp', 4000, 0.7, sr); normalize(a, 0.6);
    });
  }],
};
// drum kit voices have small variants
const VARIANTS = { davulDum: 3, davulTek: 3, frameDum: 3, frameTek: 3, tabor: 3, taborLow: 2, bodhran: 3, bodhranTek: 3, click: 3, warbler: 4, thrush: 4, sparrow: 3, lark: 2, cuckoo: 2, dove: 2, cricket: 3, owl: 2, wolf: 2, gull: 3, crow: 2, dog: 3, rooster: 2, chop: 2, clink: 3, laugh: 3, call: 5, crackle: 6, drip: 4, step: 3, shout: 3, sword: 4, coins: 2, hammer: 2, jingle: 2 };

// ───────────────────────────── engine core ─────────────────────────────
function setP(p, v, t, tc = 0.05) { if (p) p.setTargetAtTime(fin(v), Math.max(0, fin(t)), Math.max(0.001, tc)); }
function nowP(p, v, t) { if (p) p.setValueAtTime(fin(v), Math.max(0, fin(t))); }

class Engine {
  constructor(ctx, offline = false) {
    this.ctx = ctx; this.offline = offline;
    this.cache = new Map(); this.plCache = new Map();
    this.active = { music: 0, amb: 0, sfx: 0 };
    this.rng = new RNG(0x5a4c3b);
    this.timeScale = 1; this.seedN = 1;
    this.current = null; this.stinger = null; this.stingerEnd = 0; this.returnTo = null;
    this.dying = [];
    this.culture = null;
    this.lastSfx = new Map();
    this.sceneCues = new Set();
    this._build();
    this.amb = new Ambience(this);
  }
  get now() { return this.ctx.currentTime; }
  _gain(v = 1, dest = null) { const g = this.ctx.createGain(); g.gain.value = v; if (dest) g.connect(dest); return g; }
  _filter(type, f, Q = 0.707, dest = null) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = Q; if (dest) b.connect(dest); return b; }
  _build() {
    const c = this.ctx;
    this.master = this._gain(0.7, c.destination);
    this.muteG = this._gain(1, this.master);
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -2.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12;
    lim.connect(this.muteG);
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 10; comp.ratio.value = 2.8; comp.attack.value = 0.015; comp.release.value = 0.3;
    comp.connect(lim);
    // Leave room for simultaneous cues, especially during crossfades.
    const rumble = this._filter('highpass', 35, .7, comp);
    this.mix = this._gain(.79, rumble);
    this.mix.channelCountMode = 'explicit';
    // reverb: generated stereo impulse, high-passed send to keep the low end clean
    this.verbIn = this._gain(1);
    const vhp = this._filter('highpass', 170, 0.6); this.verbIn.connect(vhp);
    this.verb = c.createConvolver(); this.verb.buffer = this._impulse(2.9); vhp.connect(this.verb);
    this.verb.connect(this._filter('lowpass', 3800, .707, this._gain(.85, this.mix)));
    // buses (volume is post-fader; reverb sends follow it)
    this.musicIn = this._gain(1); this.musicVol = this._gain(0.5, this.mix); this.musicIn.connect(this.musicVol);
    this.musicVol.connect(this._gain(0.45, this.verbIn));
    this.ambIn = this._gain(1); this.ambLP = this._filter('lowpass', 18000, 0.5); this.ambIn.connect(this.ambLP);
    this.ambVol = this._gain(0.6, this.mix); this.ambLP.connect(this.ambVol); this.ambVol.connect(this._gain(0.14, this.verbIn));
    this.sfxIn = this._gain(1); this.sfxVol = this._gain(0.8, this.mix); this.sfxIn.connect(this.sfxVol);
    this.sfxVol.connect(this._gain(0.08, this.verbIn));
    this.sfxWet = this._gain(1); this.sfxWetVol = this._gain(0.8, this.verbIn); this.sfxWet.connect(this.sfxWetVol);
  }
  _impulse(T) {
    const c = this.ctx, sr = c.sampleRate, n = Math.floor(T * sr), b = c.createBuffer(2, n, sr), r = new RNG(77);
    const pre = Math.floor(0.012 * sr), taps = [0.011, 0.019, 0.027, 0.034, 0.043, 0.057, 0.071, 0.089];
    for (let ch = 0; ch < 2; ch++) {
      const a = b.getChannelData(ch); let y = 0;
      for (let i = pre; i < n; i++) {
        const t = (i - pre) / sr, k = 0.08 + 0.75 * Math.exp(-t * 1.6);   // tail darkens as it decays
        y += k * (rnd(r) - y);
        a[i] = y * Math.exp(-t * 2.7) * Math.min(1, t / 0.02);
      }
      taps.forEach((tt, j) => { const i = pre + Math.floor(tt * sr * (ch ? 1.07 : 1)); if (i < n) a[i] += (j % 2 === ch ? 0.5 : -0.35) * Math.exp(-tt * 12); });
    }
    return b;
  }
  setVolumes(v, muted) {
    const t = this.now, cv = x => Math.pow(clamp(fin(x, 0), 0, 1), 1.6);
    // Start at the saved levels. Smoothing from factory defaults on first
    // interaction leaks a short burst when the player previously muted.
    const apply = this.levelsSet ? setP : nowP;
    apply(this.master.gain, cv(v.master), t);
    apply(this.musicVol.gain, cv(v.music) * .58, t);
    apply(this.ambVol.gain, cv(v.ambience) * .47, t);
    apply(this.sfxVol.gain, cv(v.sfx) * .64, t);
    apply(this.sfxWetVol.gain, cv(v.sfx) * .64, t);
    apply(this.muteG.gain, muted ? 0 : 1, t, muted ? .012 : .075);
    this.levelsSet = true;
  }

  // ── buffers
  bake(name, v = 0, arg = 0) {
    const key = name + ':' + v + ':' + arg; let b = this.cache.get(key);
    if (b) return b;
    const G = GEN[name]; if (!G) return null;
    const [sec, ch, srx, fn] = G, sr = srx || BAKE_SR, n = Math.max(16, Math.floor(sec * sr));
    b = this.ctx.createBuffer(ch, n, sr);
    const chs = []; for (let i = 0; i < ch; i++) chs.push(b.getChannelData(i));
    let ret = 0;
    try { ret = fn(chs, sr, new RNG(hashStr(key) ^ 0x2545f491), v, arg); } catch (e) { /* a broken generator must never break the game */ }
    for (const a of chs) for (let i = 0; i < a.length; i++) { const x = a[i]; if (x !== x || x > 4 || x < -4) a[i] = 0; }
    b._loopEnd = ret ? ret / sr : 0;
    this.cache.set(key, b); return b;
  }
  bakeV(name) { const n = VARIANTS[name] || 1; return this.bake(name, n > 1 ? this.rng.int(0, n - 1) : 0); }
  pluckBuf(timbre, midi) {
    const key = timbre + ':' + midi, C = this.plCache; let b = C.get(key);
    if (b) { C.delete(key); C.set(key, b); return b; }
    const T = TIMBRES[timbre] || TIMBRES.lute, f = mtof(midi), sr = PLUCK_SR;
    b = this.ctx.createBuffer(1, Math.floor(T.dur * sr), sr);
    const a = b.getChannelData(0), r = new RNG(hashStr(key));
    const t60 = T.t60 * clamp(Math.pow(220 / f, 0.35), 0.55, 1.6);
    for (const cents of T.courses) ksAdd(a, sr, f * Math.pow(2, cents / 1200), t60, T.bright, T.pos, T.S, 1 / T.courses.length, r);
    // The paired strings need a stable fundamental even when the initial
    // noise happens to cancel it. Higher bridge resonances decay first.
    const soft = timbre === 'divan';
    const body = soft ? .39 : timbre === 'saz' ? .26 : .15;
    addPartials(a, sr, 0, [[f, body, t60 / 5], [2.003*f, body*.42, t60 / 8],
      [2.997*f, body*.26, t60 / 10], [4.008*f, body*.11, t60 / 14]]);
    if (T.oct) ksAdd(a, sr, f * 2.002, t60 * 0.7, T.bright, T.pos, T.S, T.oct, r);
    if (T.pick) burst(a, sr, 0, r, 'bp', 2500, 0.7, 0.004, T.pick, 0.0003);
    for (const p of T.peaks) filt(a, 'peak', p[0], p[1], sr, p[2]);
    filt(a, 'lp', T.lp, 0.707, sr); filt(a, 'hp', T.hp, 0.707, sr);
    // Tame the short broadband edge left by the initial string excitation.
    if (soft) filt(a, 'lp', 1750, .707, sr);
    squash(a, sr); fadeEdges(a, sr, soft ? .012 : .002, 0.3); normLoud(a, sr, 0.5, 0.25);
    for (let i = 0; i < a.length; i++) if (a[i] !== a[i]) a[i] = 0;
    C.set(key, b); if (C.size > 56) C.delete(C.keys().next().value);
    return b;
  }

  // ── one-shot player: BufferSource → [lowpass] → Gain → [Panner] → dest
  play(buf, t, o = {}) {
    const cat = o.cat || 'sfx';
    // Offline renders queue the entire score before onended can run.
    if (!buf || (!this.offline && this.active[cat] >= MAX_VOICES[cat] + (o.prio ? 10 : 0))) return null;
    const c = this.ctx, src = c.createBufferSource();
    src.buffer = buf; src.playbackRate.value = clamp(fin(o.rate, 1), 0.05, 8);
    if (o.loop) { src.loop = true; if (buf._loopEnd) { src.loopStart = 0; src.loopEnd = buf._loopEnd; } }
    const gv = fin(o.gain, 1), g = this._gain(gv);
    let head = src, lp = null;
    if (o.lp) { lp = this._filter('lowpass', o.lp, 0.7); src.connect(lp); head = lp; }
    head.connect(g);
    let out = g, pan = null;
    if (o.pan && c.createStereoPanner) { pan = c.createStereoPanner(); pan.pan.value = clamp(fin(o.pan), -1, 1); g.connect(pan); out = pan; }
    out.connect(o.dest || this.sfxIn);
    let wet = null; if (o.wet) { wet = this._gain(o.wet, this.sfxWet); out.connect(wet); }
    t = Math.max(0, fin(t, this.now));
    try { src.start(t, o.offset || 0); } catch (e) { return null; }
    if (o.dur) { nowP(g.gain, gv, t + o.dur); setP(g.gain, 0, t + o.dur, o.rel || 0.05); try { src.stop(t + o.dur + (o.rel || 0.05) * 6); } catch (e) { } }
    this.active[cat]++;
    const track = o.track; if (track) track.add(src);
    src.onended = () => {
      this.active[cat] = Math.max(0, this.active[cat] - 1); if (track) track.delete(src);
      try { src.disconnect(); g.disconnect(); if (lp) lp.disconnect(); if (pan) pan.disconnect(); if (wet) wet.disconnect(); } catch (e) { }
    };
    src._g = g;
    return src;
  }
  pluck(timbre, f, t, vel, o = {}) {
    if (!(f > 20 && f < 5000)) return null;
    const m = Math.round(ftom(f)), buf = this.pluckBuf(timbre, m);
    // A light stroke excites fewer high harmonics. Roll off the many
    // close-spaced accompaniment strokes more than the solo voice.
    const lp = timbre === 'saz' ? 1100 + 3900 * vel : 0;
    return this.play(buf, t, { lp, ...o, gain: vel * (TIMBRES[timbre]?.trim || 1), rate: f / mtof(m), cat: o.cat || 'music' });
  }
  bell(kind, f, t, vel, o = {}) {
    const m = Math.round(ftom(f)), name = kind === 'church' ? 'bell' : 'handbell';
    return this.play(this.bake(name, 0, Math.round(mtof(m) * 100) / 100), t, { ...o, gain: vel, rate: f / mtof(m), cat: o.cat || 'music' });
  }
  drum(name, t, vel, o = {}) { if (!name) return null; return this.play(this.bakeV(name), t, { ...o, gain: vel * (KIT_GAIN[name] ?? 0.7), rate: (o.rate || 1) * this.rng.float(0.985, 1.015), cat: o.cat || 'music' }); }

  // ── music control
  tempoMul() { return 1 + clamp(Math.log2(Math.max(1, this.timeScale)), 0, 3) * 0.05; }
  setMusic(mood, culture, fade = 3) {
    const t = this.now + 0.05;
    const cul = STYLES[culture] ? culture : (this.culture || '_');
    if (mood && STINGERS[mood]) {
      if (!this.stinger) this.returnTo = this.current ? { mood: this.current.mood, culture: this.current.culture } : this.returnTo;
      this._kill(this.current, 1.2); this.current = null;
      this._kill(this.stinger, 0.4);
      this.stinger = new Session(this, mood, cul, t, 0.05);
      this.stingerEnd = t + STINGERS[mood];
      return;
    }
    if (this.stinger) { this.returnTo = mood && MOODS[mood] ? { mood, culture: cul } : null; return; }
    this.returnTo = null;
    if (!mood || !MOODS[mood]) { this._kill(this.current, fade); this.current = null; return; }
    if (this.current && this.current.mood === mood && this.current.culture === cul) return;
    this._kill(this.current, fade);
    this.current = new Session(this, mood, cul, t, fade);
    this.culture = cul;
  }
  _kill(s, fade) { if (!s || s.dead) return; s.fadeOut(this.now, fade); this.dying.push(s); }
  tick(now = this.now, horizon = now + LOOKAHEAD) {
    if (this.stinger && !this.offline && now >= this.stingerEnd - 0.3) {
      const r = this.returnTo; this._kill(this.stinger, 2.5); this.stinger = null;
      if (r) { this.current = new Session(this, r.mood, r.culture, now + 0.05, 2.5); this.culture = r.culture; }
    }
    if (this.current) this.current.tick(now, horizon);
    if (this.stinger) this.stinger.tick(now, horizon);
    for (const s of this.dying) if (!s.dead) { if (now >= s.deadAt) s.dispose(); else s.tick(now, Math.min(horizon, s.deadAt)); }
    this.dying = this.dying.filter(s => !s.dead);
    this.amb.tick(now, horizon);
  }
  allowCue(name) {
    const now = this.now, last = this.lastSfx.get(name);
    if (last !== undefined && now - last < (SFX_GAP[name] || .07)) return false;
    this.lastSfx.set(name, now);
    return true;
  }
  leaveScene() {
    // A march schedules several seconds ahead; thunder may still be pending.
    for (const src of this.sceneCues) {
      setP(src._g.gain, 0, this.now, .025);
      try { src.stop(this.now + .15); } catch {}
    }
    this.sceneCues.clear();
    for (const name of SCENE_CUES) this.lastSfx.delete(name);
  }
  sfx(name, opts = {}) {
    if (!Object.hasOwn(SFX_TRIM, name) || opts.volume === 0 || !this.allowCue(name)) return false;
    return playSfx(this, name, opts);
  }
  style() { return STYLES[this.culture] || STYLES._; }
}

// Keep the sustained voices harmonic. Finite partials leave quiet passages
// clean even when a player listens with the ambience fader all the way down.
function harmonics(ctx, partials) {
  return ctx.createPeriodicWave(new Float32Array(partials.length), Float32Array.from(partials), { disableNormalization: true });
}

// ── persistent monophonic lead: reed/flute or bowed pair with body formants
class LeadVoice {
  constructor(eng, dest, type, t) {
    const c = eng.ctx, L = LEADS[type] || LEADS.flute; this.L = L; this.eng = eng; this.type = type;
    this.amp = eng._gain(0); this.params = []; this.nodes = []; this.lastF = 0;
    let out = this.amp;
    if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = -0.14; this.amp.connect(p); out = p; this.nodes.push(p); }
    out.connect(dest);
    this.vib = c.createOscillator(); this.vib.frequency.value = L.vibRate; this.vibG = eng._gain(0); this.vib.connect(this.vibG);
    const osc = (type, m) => { const o = c.createOscillator(); o.type = type; o.frequency.value = 220 * m; this.vibG.connect(o.detune); this.params.push([o.frequency, m]); this.nodes.push(o); return o; };
    const lp = eng._filter('lowpass', L.lp, 0.7, this.amp);
    if (L.kind === 'wind') {
      // The start of a breath briefly brightens the second harmonic. The
      // envelope and delayed vibrato carry the rest, without a looping hiss.
      const pipe = osc('sine', 1);
      if (type !== 'whistle') {
        eng.pipeWave ??= harmonics(c, [0, .82, 0, -.086, 0, .024, 0, -.007]);
        pipe.setPeriodicWave(eng.pipeWave);
      }
      pipe.connect(lp);
      this.overtone = eng._gain(L.h2, lp);
      osc('sine', 2).connect(this.overtone);
    } else {
      const f1 = eng._filter('peaking', L.f1, 1.2); f1.gain.value = 4;
      const f2 = eng._filter('peaking', L.f2, 1.5); f2.gain.value = 2.5;
      f1.connect(f2); f2.connect(lp);
      const o1 = osc('sawtooth', 1), o2 = osc('sawtooth', 1); o1.detune.value = -L.det; o2.detune.value = L.det;
      // Bow contact damps the higher modes. An unequal pair keeps long
      // notes from hollowing out at the trough of every beat.
      if (!eng.bowWave) {
        const partials = Float32Array.of(0, 1, .48, .26, .17, .075, .035, .018, .026, .024, .014, .01);
        eng.bowWave = c.createPeriodicWave(new Float32Array(partials.length), partials);
      }
      for (const o of [o1, o2]) o.setPeriodicWave(eng.bowWave);
      o1.connect(eng._gain(.59, f1)); o2.connect(eng._gain(.29, f1));
    }
    t = Math.max(0, t);
    for (const n of this.nodes) if (n.start) n.start(t);
    this.vib.start(t);
  }
  note(t, dur, f, vel, o = {}) {
    if (!(f > 20)) return;
    const L = this.L, A = this.amp.gain, peak = vel * L.gain;
    for (const [p, m] of this.params) {
      if (o.grace) { nowP(p, o.grace * m, t); p.exponentialRampToValueAtTime(pos(f * m), t + 0.07); }
      else if (o.glide && this.lastF) { nowP(p, this.lastF * m, t); p.exponentialRampToValueAtTime(pos(f * m), t + o.glide); }
      else nowP(p, f * m, t);
    }
    if (!o.tied) {
      setP(A, peak, t, L.att);
      if (this.overtone) {
        setP(this.overtone.gain, L.h2 * (1 + .65 * vel), t, .014);
        setP(this.overtone.gain, L.h2, t + .055, .065);
      }
    } else setP(A, peak, t, 0.05);
    // Let a sustained breath bloom, then taper before the player inhales.
    if (L.kind === 'wind' && dur > .45)
      setP(A, peak * .63, t + dur * .43, dur * .29);
    setP(this.vibG.gain, 0, t, 0.03);
    if (dur > 0.3) setP(this.vibG.gain, L.vib * (o.vib ?? 1), t + Math.min(0.28, dur * 0.4), 0.18);
    if (!o.legato) { const r = t + dur * 0.9; setP(A, 0, r, L.kind === 'wind' ? 0.05 : 0.09); }
    this.lastF = f;
  }
  stop(t) { setP(this.amp.gain, 0, t, 0.1); for (const n of [...this.nodes, this.vib]) { try { n.stop(t + 1); } catch (e) { } } }
}

class Drone {
  constructor(eng, dest, type, f, t) {
    const c = eng.ctx, D = DRONES[type] || DRONES.soft; this.D = D; this.f = f; this.oscs = [];
    this.out = eng._gain(0, dest);
    const lp = eng._filter('lowpass', D.cut, 0.9, this.out);
    this.lfo = c.createOscillator(); this.lfo.frequency.value = 0.05 + eng.rng.next() * 0.05;
    const lg = eng._gain(D.lfo); this.lfo.connect(lg); lg.connect(lp.frequency);
    const sum = eng._gain(1, lp);
    for (const [m, g] of D.parts) for (const d of [-D.det, D.det]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * m; o.detune.value = d;
      if (type === 'soft') {
        eng.softWave ??= harmonics(c, [0, .46, .19, .095, .044, .019, .006]);
        o.setPeriodicWave(eng.softWave);
      }
      o.connect(eng._gain(g * 0.5, sum)); this.oscs.push([o, m]);
    }
    if (D.overtone) { this.ov = eng._filter('bandpass', f * 8, 28); sum.connect(this.ov); this.ov.connect(eng._gain(2.2, this.out)); this.harm = 8; }
    t = Math.max(0, t);
    for (const [o] of this.oscs) o.start(t); this.lfo.start(t);
    nowP(this.out.gain, 0, t); this.out.gain.linearRampToValueAtTime(D.gain, t + 2.5);
  }
  setPitch(t, f) { this.f = f; for (const [o, m] of this.oscs) setP(o.frequency, f * m, t, 0.25); if (this.ov) setP(this.ov.frequency, f * this.harm, t, 0.3); }
  harmonic(t, k) { if (!this.ov) return; this.harm = k; setP(this.ov.frequency, this.f * k, t, 0.35); }
  level(t, v) { setP(this.out.gain, this.D.gain * v, t, 1.2); }
  stop(t) { setP(this.out.gain, 0, t, 0.3); for (const [o] of this.oscs) { try { o.stop(t + 2); } catch (e) { } } try { this.lfo.stop(t + 2); } catch (e) { } }
}

class Choir {
  constructor(eng, dest, type, t) {
    const c = eng.ctx, C = CHOIRS[type] || CHOIRS.chant; this.C = C; this.eng = eng; this.oscs = [];
    this.out = eng._gain(0, dest);
    const sum = eng._gain(0.25);
    this.bp = [0, 1, 2].map(k => { const b = eng._filter('bandpass', VOW.a[k], 6); sum.connect(b); b.connect(eng._gain([5, 2.6, 1.4][k], this.out)); return b; });
    const body = eng._filter('lowpass', 700, 0.7); sum.connect(body); body.connect(eng._gain(0.35, this.out));
    this.vib = c.createOscillator(); this.vib.frequency.value = 5.1; const vg = eng._gain(7); this.vib.connect(vg);
    this.voices = [0, 1, 2, 3].map(() => {
      const g = eng._gain(0, sum), os = [-C.det, C.det].map(d => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 220; o.detune.value = d; vg.connect(o.detune); o.connect(g); this.oscs.push(o); return o; });
      return { g, os };
    });
    t = Math.max(0, t); for (const o of this.oscs) o.start(t); this.vib.start(t);
    this.vowel(t, C.vowel, 0.05);
  }
  vowel(t, v, tc = 0.5) { const F = VOW[v] || VOW.a, bw = [110, 150, 220]; this.bp.forEach((b, k) => { const f = F[k] * this.C.fs; setP(b.frequency, f, t, tc); setP(b.Q, f / bw[k], t, tc); }); }
  chord(t, freqs, vel, dur) {
    const n = Math.min(4, freqs.length);
    this.voices.forEach((v, i) => {
      if (i < n) { for (const o of v.os) setP(o.frequency, freqs[i], t, 0.09); setP(v.g.gain, 1 / Math.sqrt(n), t, 0.3); }
      else setP(v.g.gain, 0, t, 0.3);
    });
    setP(this.out.gain, vel * this.C.gain, t, 0.7);
    if (dur) setP(this.out.gain, vel * this.C.gain * 0.5, t + dur * 0.6, dur * 0.25);
    this.vowel(t, this.eng.rng.chance(0.5) ? this.C.vowel : this.eng.rng.pick(['a', 'o', 'u']), 0.8);
  }
  release(t, tc = 0.8) { setP(this.out.gain, 0, t, tc); }
  stop(t) { setP(this.out.gain, 0, t, 0.3); for (const o of [...this.oscs, this.vib]) { try { o.stop(t + 2); } catch (e) { } } }
}

// ───────────────────────────── composer: one Session per (mood, culture) ─────────────────────────────
const STEPS = [[-1, 0.3], [1, 0.27], [-2, 0.1], [2, 0.12], [0, 0.07], [3, 0.05], [-3, 0.05], [4, 0.02], [-4, 0.02]];
class Session {
  constructor(eng, mood, cul, t0, fade) {
    this.eng = eng; this.mood = mood; this.culture = cul; this.S = STYLES[cul] || STYLES._;
    this.stingerKind = STINGERS[mood] ? mood : null;
    this.M = MOODS[mood] || MOODS.castle;
    const r = this.rng = new RNG(hashStr(mood + '|' + cul) ^ Math.imul(eng.seedN++, 2654435761));
    this.out = eng._gain(0, eng.musicIn);
    nowP(this.out.gain, 0, t0); this.out.gain.linearRampToValueAtTime(this.stingerKind ? .69 : this.M.gain, t0 + Math.max(0.05, fade));
    this.track = new Set(); this.q = []; this.dead = false; this.deadAt = Infinity;
    this.t = t0 + 0.05; this.sec = -1; this.ph = 0;
    this._setMode(r.pick(this.S.modes));
    this.tonic = this.S.tonic; this.kit = KITS[this.S.kit] || null;
    this.lead = null; this.drone = null; this.choir = null; this.done = false;
    this.meterName = chooseMeter(mood, cul, r); this._setMeter();
  }
  _setMode(name) { this.modeName = name; this.scale = MODES[name] || MODES.dorian; this.n = this.scale.length; this.dom = this.n === 5 ? 3 : this.S.dom; }
  _setMeter() { this.groups = METERS[this.meterName] || METERS['4/4']; this.P = this.groups.reduce((a, b) => a + b, 0); this.bars = Math.max(2, Math.round(16 / this.P)); this.starts = []; let p = 0; for (const g of this.groups) { this.starts.push(p); p += g; } }
  deg2f(d, oct = 1) { const n = this.n, m = ((d % n) + n) % n, o = Math.floor(d / n); return this.tonic * oct * Math.pow(2, o + this.scale[m] / 1200); }
  get pd() { return 60 / (this.M.bpm * 2 * (this.mood === 'title' ? 1 : this.eng.tempoMul())); }
  hum() { return this.rng.float(-0.006, 0.006); }
  tick(now, horizon) {
    if (this.dead) return;
    if (this.stingerKind) { if (!this.done) { this.done = true; this._stinger(Math.max(this.t, now)); } return; }
    let guard = 0, gen = false;
    while (this.t < horizon && guard++ < 400) {
      if (this.t < now - 0.5) this.t = now + 0.05;   // fell behind (suspended tab): resync instead of bursting
      this.t = this._phrase(this.t); gen = true;
    }
    // phrases are composed ahead, but notes are only handed to WebAudio inside the lookahead window
    const q = this.q;
    if (gen) q.sort((a, b) => a.t - b.t);
    let i = 0;
    while (i < q.length && q[i].t < horizon) { const ev = q[i++]; if (ev.t >= now - 0.06) ev.fn(); }
    if (i) q.splice(0, i);
  }
  at(t, fn) { this.q.push({ t, fn }); }
  fadeOut(now, fade) {
    const g = this.out.gain; fade = Math.max(0.05, fade);
    const level = fin(g.value, 0);
    g.cancelScheduledValues(now);
    nowP(g, level, now); g.linearRampToValueAtTime(0, now + fade);
    this.deadAt = now + fade + 0.15;
  }
  dispose() {
    if (this.dead) return; this.dead = true; const t = this.eng.now;
    for (const v of [this.lead, this.drone, this.choir]) if (v) v.stop(t);
    for (const s of this.track) { try { s.stop(); } catch (e) { } }
    this.track.clear(); this.q.length = 0;
    try { this.out.disconnect(); } catch (e) { }
  }
  pl(timbre, f, t, vel, o = {}) { if (this.stingerKind) return this.eng.pluck(timbre, f, t, vel, { dest: this.out, track: this.track, ...o }); this.at(t, () => this.eng.pluck(timbre, f, t, vel, { dest: this.out, track: this.track, ...o })); }
  dr(name, t, v, o = {}) { this.at(t, () => this.eng.drum(name, t, v, { dest: this.out, track: this.track, ...o })); }
  ln(lead, t, d, f, v, o) { this.at(t, () => lead.note(t, d, f, v, o)); }
  _chord(root) { const n = this.n; return this.S.chordal ? (n === 5 ? [root, root + 2, root + 3] : [root, root + 2, root + 4]) : [root, root + 4, root + n]; }
  _rhythm(d) {
    const r = this.rng, out = [];
    for (const g of this.groups) {
      if (g === 2) { if (r.chance(d * 0.9)) out.push(1, 1); else out.push(2); }
      else if (g === 3) { const x = r.next(); if (x < d * 0.35) out.push(1, 1, 1); else if (x < d * 0.35 + 0.3) out.push(2, 1); else if (x < d * 0.35 + 0.5) out.push(1, 2); else out.push(3); }
      else out.push(g);
    }
    if (out.length > 2 && r.chance((1 - d) * 0.5)) { const i = r.int(0, out.length - 2); out.splice(i, 2, out[i] + out[i + 1]); }
    return out;
  }
  _motif() {
    const rhythm = this._rhythm(this.M.density), steps = [0];
    for (let i = 1; i < rhythm.length; i++) steps.push(this.rng.weighted(STEPS, s => s[1])[0]);
    return { rhythm, steps };
  }
  _vary(steps) {
    const r = this.rng, x = r.next();
    if (x < 0.35) return steps;
    if (x < 0.55) return steps.map((s, i) => (i ? -s : 0));                       // inversion
    if (x < 0.8) { const c = steps.slice(); const i = r.int(1, Math.max(1, c.length - 1)); c[i] = (c[i] || 0) + r.pick([-1, 1]); return c; }
    return steps.map((s, i) => (i ? (Math.abs(s) > 1 ? Math.trunc(s / 2) : s) : 0)); // flatten leaps
  }
  _newSection(t) {
    const M = this.M, S = this.S, r = this.rng, eng = this.eng;
    this.sec++;
    if (this.sec > 0 && S.modes.length > 1 && r.chance(0.18)) this._setMode(r.pick(S.modes));
    if (this.sec > 0 && r.chance(0.22)) { this.meterName = chooseMeter(this.mood, this.culture, r); this._setMeter(); }
    const brk = this.sec > 0 && this.sec % 4 === 3;
    const L = this.L = {
      drums: !!this.kit && (M.drums >= 0.9 || r.chance(M.drums * (this.sec === 0 ? 0.5 : 1))) && !(brk && M.intensity < 0.95),
      accomp: r.chance(brk ? 0.5 : 0.93),
      melody: !(this.sec > 0 && r.chance(0.12)),
      voice: r.chance(Math.min(1, M.lead + (this.sec > 0 ? 0.1 : 0))),
      choir: !!S.choir && r.chance(S.choir === 'ison' ? Math.max(0.55, M.choir) : M.choir),
      drone: !!S.drone && r.chance(M.drone),
    };
    if (!this.motA || r.chance(0.4)) this.motA = this._motif();
    if (!this.motB || r.chance(0.6)) this.motB = this._motif();
    this.prog = S.chordal ? r.pick(S.progs) : [0, 0, this.dom, 0];
    this.arpPat = r.pick([[0, 1, 2, 1], [0, 2, 1, 2], [0, 1, 2, 3], [0, 2, 3, 1]]);
    const want = L.melody && L.voice ? r.pick(S.leads) : null;
    if (want && (!this.lead || this.lead.type !== want)) { if (this.lead) this.lead.stop(t); this.lead = new LeadVoice(eng, this.out, want, t - 0.02); }
    if (L.drone) { if (!this.drone) this.drone = new Drone(eng, this.out, S.drone, this.tonic, t); else this.drone.level(t, 1); }
    else if (this.drone) this.drone.level(t, 0);
    if (L.choir && !this.choir) this.choir = new Choir(eng, this.out, S.choir, t);
    if (!L.choir && this.choir) this.choir.release(t);
    this.taksimPending = S.taksim && r.chance(M.taksim) && (this.sec > 0 || this.mood === 'night' || this.mood === 'title');
  }
  _phrase(t) {
    if (this.mood === 'title') {
      if (!this.lead) {
        this._setMode('ussak');
        this.lead = new LeadVoice(this.eng, this.out, 'ney', t);
        this.drone = new Drone(this.eng, this.out, 'soft', this.tonic, t);
      }
      return titleBar(this, t);
    }
    const r = this.rng;
    if (this.ph === 0) this._newSection(t);
    if (this.taksimPending) { this.taksimPending = false; return this._taksim(t); }
    const M = this.M, S = this.S, pd = this.pd, P = this.P, bars = this.bars, total = P * bars, role = this.ph;
    const root = this.prog[role % this.prog.length];
    const energy = clamp(M.intensity * (role === 2 ? 1.08 : role === 3 ? 0.95 : 1) * (1 + 0.08 * Math.min(3, Math.log2(Math.max(1, this.eng.timeScale)))), 0, 1.2);
    if (this.drone && this.L.drone && S.drone === 'throat') this.drone.harmonic(t, r.pick([6, 8, 9, 10, 12]));
    if (this.choir && this.L.choir) {
      const fr = S.choir === 'ison' ? (f => [f, f * 2])(this.deg2f(role === 2 ? this.dom : 0)) : this._chord(root).concat(root + this.n).map(d => this.deg2f(d));
      this.choir.chord(t, fr, 0.55 + 0.4 * energy, total * pd);
    }
    for (let b = 0; b < bars; b++) {
      const tb = t + b * P * pd;
      if (this.L.drums) this._drumBar(tb, pd, energy, role === 3 && b === bars - 1, b);
      if (this.L.accomp) this._accompBar(tb, pd, root, energy, b);
    }
    if (this.L.melody && !r.chance(M.rest)) this._playMelody(t, pd, role, energy);
    if (M.bells && S.bells && r.chance(M.bells)) this._bells(t, pd);
    this.ph = (this.ph + 1) % 4;
    return t + total * pd;
  }
  _melody(role) {
    const r = this.rng, S = this.S, n = this.n, dom = this.dom, mot = role === 2 ? this.motB : this.motA;
    const lo = -3, hi = n + 4;
    const fold = d => (d > hi ? hi - (d - hi) : d < lo ? lo + (lo - d) : d);
    const start = S.chordal ? [r.pick([0, 2, 4]), r.pick([2, 4, 0]), r.pick([4, 5, n]), r.pick([0, 2, 4])][role]
      : [dom + r.pick([0, 1, -1]), r.pick([dom, dom + 1, 2]), r.pick([n, dom + 2, dom + 3]), r.pick([dom, 2, 4])][role];
    const target = [r.pick([dom, dom, 1, 2]), 0, dom, 0][role];
    const notes = []; let deg = start, p = 0;
    for (let b = 0; b < this.bars; b++) {
      const rh = b === 0 ? mot.rhythm : r.chance(0.5) ? mot.rhythm : this._rhythm(this.M.density);
      const st = b === 0 ? mot.steps : this._vary(mot.steps);
      for (let i = 0; i < rh.length; i++) {
        const step = (b > 0 && i === 0) ? r.weighted(STEPS, s => s[1])[0] : (st[i] ?? r.weighted(STEPS, s => s[1])[0]);
        if (notes.length) deg = fold(deg + step);
        notes.push({ p, d: rh[i], deg }); p += rh[i];
      }
    }
    // cadence: long final note on the target, approached stepwise (from above, as makam seyir likes)
    if (notes.length >= 3 && notes[notes.length - 1].d < 2) { notes[notes.length - 2].d += notes[notes.length - 1].d; notes.pop(); }
    const last = notes[notes.length - 1], before = notes.length > 1 ? notes[notes.length - 2].deg : last.deg;
    last.deg = [target - n, target, target + n].reduce((a, c) => (Math.abs(c - before) < Math.abs(a - before) && c >= lo && c <= hi ? c : a), target);
    if (notes.length >= 2) {
      const above = r.chance(S.chordal ? 0.5 : 0.78);
      notes[notes.length - 2].deg = last.deg + (above ? 1 : -1);
      if (notes.length >= 4 && r.chance(0.45)) notes[notes.length - 3].deg = last.deg + (above ? 2 : -2);
    }
    if (notes[0].d >= 2 && r.chance(0.25)) { notes[0].p += 1; notes[0].d -= 1; }           // pickup breath
    if (this.pd > 0.26 && !S.chordal) {                                                     // quick makam runs
      for (let i = notes.length - 3; i >= 0; i--) { const x = notes[i]; if (x.d === 1 && r.chance(0.3 * S.orn * 2)) notes.splice(i, 1, { p: x.p, d: 0.5, deg: x.deg }, { p: x.p + 0.5, d: 0.5, deg: fold(x.deg + r.pick([-1, 1])) }); }
    }
    return notes;
  }
  _playMelody(t, pd, role, energy) {
    const r = this.rng, S = this.S, M = this.M, notes = this._melody(role);
    const lead = this.L.voice ? this.lead : null, useLead = !!lead && (role % 2 === 0 || r.chance(0.4));
    const timbre = role % 2 ? S.answer : S.pluck, vel0 = 0.55 + 0.35 * energy;
    const het = useLead && r.chance(S.hetero * (M.dance ? 1.3 : 1));
    let tied = false;
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i], nt = t + n.p * pd + this.hum(), dur = n.d * pd;
      const accent = this.starts.includes(n.p % this.P) ? 1 : 0.85, vel = vel0 * accent * r.float(0.9, 1.05);
      if (useLead) {
        const next = notes[i + 1], prev = notes[i - 1];
        const legato = !!next && next.deg !== n.deg && Math.abs(next.p - (n.p + n.d)) < 0.01 && r.chance(0.6);
        const glide = tied && prev && Math.abs(n.deg - prev.deg) <= 2 && r.chance(S.glide * 1.6) ? Math.min(0.12, dur * 0.3) : 0;
        const grace = !glide && r.chance(S.orn * (n.d >= 2 ? 1 : 0.35)) ? this.deg2f(n.deg + 1, S.leadOct) : 0;
        this.ln(lead, nt, dur, this.deg2f(n.deg, S.leadOct), vel, { legato, glide, grace, tied, vib: n.d >= 2 ? 1.1 : 0.8 });
        tied = legato;
        if (het && n.d >= 1) this.pl(S.pluck, this.deg2f(n.deg, 2), nt + 0.012, vel * 0.42, { dur: dur * 1.4, pan: 0.18, prio: 1 });
      } else {
        const f = this.deg2f(n.deg, 2);
        this.pl(timbre, f, nt, vel * 0.78, { dur: n.d < 2 ? dur * 1.7 : 0, pan: 0.12, prio: 1 });
        if (n.d >= 2 && (timbre === 'saz' || timbre === 'oud') && (M.dance || M.war || r.chance(0.25)))
          for (let k = 1; k < Math.min(n.d * 2, 5); k++) {
            const up = k % 2 === 1;
            this.pl(timbre, f, nt + k * pd / 2 + (up ? .008 : 0), vel * (up ? .24 : .34), { dur: pd * .67, pan: .12 });
          }
        if (n.d >= 1 && r.chance(S.orn * 0.5)) this.pl(timbre, this.deg2f(n.deg + 1, 2), nt - 0.055, vel * 0.4, { dur: 0.07, pan: 0.12 });
      }
    }
  }
  _accompBar(tb, pd, root, energy, b) {
    const M = this.M, S = this.S, r = this.rng, n = this.n, P = this.P, ch = this._chord(root), tim = S.pluck;
    const vel = (0.32 + 0.24 * energy) * (M.dance ? .68 : M.war ? .73 : .89), f = d => this.deg2f(d, 1), bass = this.tonic > 140 ? ch[0] - n : ch[0];
    const pl = (d, q, v, dur = 0) => this.pl(tim, f(d), tb + q * pd + this.hum(), v, { dur, pan: -0.1 });
    switch (M.accomp) {
      case 'sparse':
        if (r.chance(0.75)) pl(bass, 0, vel);
        if (r.chance(0.5)) pl(ch[1], this.starts[this.starts.length >> 1], vel * 0.7);
        break;
      case 'arpSlow':
        if (b === 0) pl(bass, 0, vel * 0.9);
        this.starts.forEach((s, k) => pl(ch[k % 3] + (k >= 3 ? n : 0), s + (k === 0 && b === 0 ? 0.5 : 0), vel * (k ? 0.72 : 0.9)));
        break;
      case 'arp':
        for (let q = 0; q < P; q++) { const i = this.arpPat[q % this.arpPat.length]; pl(i === 3 ? ch[0] + n : ch[i], q, vel * (this.starts.includes(q) ? 0.85 : 0.55), pd * 2.5); }
        break;
      case 'ostinato':
        for (let q = 0; q < P; q++) {
          if (this.starts.includes(q)) pl(bass, q, vel, pd * 2);
          else if (r.chance(M.war ? 0.9 : M.density)) pl(r.chance(0.6) ? ch[0] : ch[1], q, vel * 0.55, pd * 1.5);
        }
        if (M.war && b === 0 && this.ph === 2 && (tim === 'saz' || tim === 'oud')) for (let k = 0; k < 4; k++) pl(ch[0], k * 0.5, vel * (0.5 + k * 0.1), pd * 0.6);
        break;
      case 'strum':
        for (const s of this.starts) {
          ch.forEach((d, k) => pl(d, s + k * 0.093, vel * (s === 0 ? 1 : 0.75) * (1 - k * 0.1), pd * 2));
          if (r.chance(0.7)) pl(ch[2], s + 1, vel * 0.38, pd);
        }
        if (b === 0) pl(bass, 0, vel * 0.9, pd * 3);
        break;
    }
  }
  _drumBar(tb, pd, energy, fill, b) {
    const K = this.kit, M = this.M, r = this.rng, vel = 0.42 + 0.4 * energy;
    const hit = (name, q, v) => this.dr(name, tb + q * pd + r.float(-0.004, 0.004), v, { pan: name === K.D ? -0.05 : 0.15 });
    this.groups.forEach((g, gi) => {
      const s = this.starts[gi];
      if (fill && gi === this.groups.length - 1) {
        const sub = M.war || M.dance ? 2 : 1, steps = g * sub;
        for (let k = 0; k < steps; k++) hit(k === steps - 1 && r.chance(0.5) ? K.D : K.T, s + k / sub, vel * (0.5 + 0.5 * k / steps));
        return;
      }
      if (M.heavy) { if (gi === 0 || gi === 2) hit(K.D, s, vel * 1.1); else if (r.chance(0.5)) hit(K.t, s, vel * 0.4); return; }
      const strong = gi === 0 ? K.D : (M.war && gi % 2 === 0 ? K.D : K.T);
      hit(strong, s, vel * (gi === 0 ? 1 : 0.8));
      for (let q = 1; q < g; q++) if (r.chance(M.density * 0.75 * (M.dance ? 1.2 : 1))) hit(K.t, s + q, vel * 0.35);
      if (M.war && r.chance(0.3)) hit(K.D, s + g - 0.5, vel * 0.55);
    });
    if (K.K && b === 0 && this.ph === 0 && (M.war || M.dance) && r.chance(0.5)) hit(K.K, 0, vel * 0.45);
  }
  _bells(t, pd) {
    const r = this.rng, S = this.S, e = this.eng, o = { dest: this.out, track: this.track };
    const b = (k, f, tt, v) => this.at(tt, () => e.bell(k, f, tt, v, o));
    if (S.bells === 'church') { b('church', this.deg2f(0, 1), t, 0.32); if (r.chance(0.5)) b('church', this.deg2f(this.dom, 1), t + pd * 4, 0.22); }
    else { const k = r.int(2, 3); for (let i = 0; i < k; i++) b('hand', this.deg2f(r.pick([0, this.dom, this.n]), 4), t + i * pd * 2, 0.16); }
  }
  _taksim(t) {
    // free-rhythm improvisation (taksim): seyir climbs from the tonic to the güçlü and above, then settles home
    const r = this.rng, S = this.S, n = this.n, dom = this.dom;
    const lead = this.L.voice ? this.lead : null, useLead = !!lead && r.chance(0.45), tim = S.pluck, oct = useLead ? S.leadOct : 2;
    if (this.drone) this.drone.level(t, 1);
    const path = [r.int(0, 2), dom, dom + r.int(1, 3), r.pick([n, dom + 2]), dom, r.int(1, 2), 0];
    let tt = t + 0.25, deg = path[0];
    const play = (d, dur, vel, held) => {
      const f = this.deg2f(d, oct);
      if (useLead) this.ln(lead, tt, dur, f, vel, { legato: !held, glide: held ? 0 : (r.chance(0.3) ? 0.04 : 0), vib: held ? 1.4 : 0.5 });
      else {
        this.pl(tim, f, tt, vel, { dur: held ? 0 : dur * 2 });
        if (held && (tim === 'saz' || tim === 'oud')) for (let x = 0.08; x < dur - 0.1; x += 0.075) this.pl(tim, f, tt + x, vel * (0.35 + 0.15 * Math.sin(x * 9)), { dur: 0.12 });
      }
      tt += dur;
    };
    for (const goal of path.slice(1)) {
      let guard = 0;
      while (deg !== goal && guard++ < 16) { deg += Math.sign(goal - deg) * (Math.abs(goal - deg) > 2 && r.chance(0.2) ? 2 : 1); play(deg, r.float(0.11, 0.21), r.float(0.42, 0.55), false); if (r.chance(S.orn * 0.4)) { play(deg + 1, 0.07, 0.38, false); play(deg, 0.1, 0.45, false); } }
      play(goal, r.float(0.6, 1.4), 0.62, true);
      tt += r.float(0.05, 0.35);
    }
    play(0, 2.0, 0.6, true);
    return tt + 0.9;
  }
  _stinger(t) {
    const eng = this.eng, S = this.S, kit = this.kit || KITS.frameSoft, o = { dest: this.out, track: this.track };
    const f0 = this.tonic, c = x => Math.pow(2, x / 1200);
    if (this.stingerKind === 'victory') {
      let tt = t, dt = 0.11;
      for (let k = 0; k < 12; k++) { eng.drum(kit.T, tt, 0.3 + 0.5 * k / 12, o); tt += dt; dt = Math.max(0.035, dt * 0.85); }
      const T1 = tt;
      eng.drum(kit.D, T1, 1, o); eng.drum('cymbal', T1, 0.4, o);
      if (this.culture === 'steppe' || this.culture === 'north') eng.play(eng.bake('horn', 0, Math.round(f0 * (f0 > 120 ? 50 : 100)) / 100), T1 + 0.05, { ...o, gain: 0.22, cat: 'music' });
      this.lead = new LeadVoice(eng, this.out, S.leads[0], t);
      const lo = S.leadOct, fan = [[0, 0.17], [400, 0.17], [700, 0.17], [1200, 1.9]];
      let ft = T1;
      fan.forEach(([cents, d], i) => {
        this.lead.note(ft, d, f0 * lo * c(cents), 0.95, { grace: i === 3 ? f0 * lo * c(1400) : 0, vib: 1.3 });
        [0, 700, 1200].forEach((x, k) => this.pl(S.pluck, f0 * c(cents + x), ft + k * 0.02, 0.5 - k * 0.08, o));
        ft += d;
      });
      this.choir = new Choir(eng, this.out, S.choir || 'chant', t); this.choir.chord(T1, [f0, f0 * c(400), f0 * 1.5, f0 * 2], 1, 4.2); this.choir.release(T1 + 4.2, 0.6);
      this.drone = new Drone(eng, this.out, S.drone || 'soft', f0, T1 - 0.5);
      eng.bell('hand', f0 * 4, T1 + 0.51, 0.3, o); if (S.bells === 'church') eng.bell('church', f0, T1 + 0.51, 0.35, o);
      [[0.51, 'D', 0.9], [0.9, 'T', 0.6], [1.15, 'D', 0.8], [1.5, 'D', 0.95]].forEach(([d, k, v]) => eng.drum(kit[k], T1 + d, v, o));
      this.drone.level(T1 + 3.6, 0);
    } else {
      eng.drum(kit.D, t, 0.75, o); eng.drum(kit.D, t + 2.6, 0.45, o); eng.drum(kit.D, t + 5.2, 0.3, o);
      this.drone = new Drone(eng, this.out, S.drone || 'soft', f0, t);
      this.choir = new Choir(eng, this.out, S.choir === 'ison' ? 'ison' : (S.choir || 'male'), t);
      this.choir.chord(t + 0.3, [f0, f0 * c(300), f0 * 1.5], 0.75, 6); this.choir.release(t + 6, 0.9);
      this.lead = new LeadVoice(eng, this.out, S.leads[S.leads.length - 1], t);
      let lt = t + 0.6;
      [[4, 0.9], [3, 0.7], [2, 0.9], [1, 0.8], [0, 2.3]].forEach(([d, dur], i) => { this.lead.note(lt, dur, this.deg2f(d, S.leadOct), 0.8 - i * 0.05, { glide: i ? 0.12 : 0, legato: i < 4, tied: i > 0, vib: 1.5 }); lt += dur; });
      this.pl(S.pluck, f0, t + 5.4, 0.55, o); this.pl(S.pluck, f0 / 2, t + 5.42, 0.5, o);
      this.drone.level(t + 5.6, 0);
    }
  }
}

// ───────────────────────────── ambience: looping beds + stochastic emitters ─────────────────────────────
const AMB_KINDS = ['map', 'town', 'tavern', 'hall', 'market', 'forest', 'snow', 'desert', 'sea', 'battle', 'village'];
const WEATHERS = ['clear', 'cloudy', 'rain', 'storm', 'snow', 'fog'];
const BIOME_FLAVOR = { sea: 'coast', beach: 'coast', coast: 'coast', river: 'temperate', plains: 'temperate', hills: 'temperate', steppe: 'steppe', desert: 'desert', oasis: 'desert', forest: 'forest', taiga: 'forest', marsh: 'forest', snow: 'cold', mountain: 'cold' };
const BIRDS = {
  temperate: [['warbler', 2], ['thrush', 2], ['sparrow', 2], ['dove', 0.5], ['cuckoo', 0.2]],
  steppe: [['lark', 3], ['sparrow', 1]], desert: [['dove', 2], ['sparrow', 1]],
  forest: [['warbler', 2], ['thrush', 3], ['cuckoo', 0.7], ['sparrow', 1], ['woodpecker', 0.4]],
  cold: [['sparrow', 1]], coast: [['sparrow', 1], ['warbler', 0.5]],
};
// emitter → [bake, gainMin, gainMax, lowpass, rate jitter]
const EMIT = {
  owl: ['owl', 0.1, 0.2, 0, 0.04], wolf: ['wolf', 0.05, 0.12, 2500, 0.06], frog: ['frog', 0.06, 0.14, 0, 0.1], hawk: ['hawk', 0.04, 0.09, 0, 0.05],
  gull: ['gull', 0.06, 0.14, 0, 0.08], crow: ['crow', 0.06, 0.13, 0, 0.06], dog: ['dog', 0.04, 0.1, 2400, 0.08], rooster: ['rooster', 0.06, 0.12, 0, 0.05],
  chop: ['chop', 0.06, 0.12, 2500, 0.08], clink: ['clink', 0.05, 0.12, 0, 0.06], laugh: ['laugh', 0.06, 0.13, 0, 0.06], call: ['call', 0.06, 0.13, 3500, 0.05],
  crackle: ['crackle', 0.04, 0.12, 0, 0.15], drip: ['drip', 0.02, 0.06, 0, 0.2], thunder: ['thunder', .16, .26, 0, 0.1], step: ['step', 0.04, 0.08, 3000, 0.08],
  clash: ['sword', 0.05, 0.16, 2600, 0.1], shout: ['shout', 0.06, 0.14, 2200, 0.1], arrow: ['arrow', 0.05, 0.1, 3000, 0.08], gallop: ['gallop', 0.08, 0.15, 1800, 0.06],
  shield: ['shield', 0.05, 0.12, 2000, 0.08], hammer: ['hammer', 0.04, 0.08, 2600, 0.03], door: ['door', 0.04, 0.07, 2200, 0.05],
};
const BEDS = {
  wind: ['pink', [['bandpass', 500, 0.8]]], whistle: ['pink', [['bandpass', 1200, 12]]], leaves: ['pink', [['highpass', 800, .7], ['lowpass', 3300, .7]]],
  rain: ['rainfall', [['highpass', 210, 0.7], ['lowpass', 7000, 0.7]]], waves: ['brown', [['lowpass', 380, 0.7]]], murmur: ['murmur', [['lowpass', 2500, 0.7]]],
  room: ['brown', [['lowpass', 160, 0.7]]], fire: ['brown', [['bandpass', 250, 0.6]]],
};
const expI = (r, rate) => Math.max(0.02, -Math.log(1 - r.next()) / rate);

// Real-time weather phrasing. The simulation can be paused for minutes at the
// same hour. The wind still brings showers in waves, even on a paused map.
export function shower(t, storm = false) {
  const swell = .5 + .32 * Math.cos(t * .315) + .18 * Math.cos(t * .113 + 1.2);
  const veil = smoothstep(.22, .8, swell);
  return storm ? .25 + .7 * veil : .045 + .81 * veil;
}
export function listeningDistance(zoom, kind) {
  if (kind !== 'map') return 1;
  const z = fin(zoom, 160);
  return 1 + .12 * (1 - smoothstep(32, 160, z)) - .58 * smoothstep(160, 770, z);
}

class Ambience {
  constructor(eng) {
    this.eng = eng; this.r = new RNG(0xa3b1); this.kind = null; this.biome = 'plains'; this.weather = 'clear'; this.hour = 12;
    this.beds = {}; this.em = {}; this.crickets = []; this.p = null; this.nextCtl = 0; this.gust = 0.5; this.zoom = 160; this.rainStart = null; this.waveNext = 0;
  }
  set(kind, clock) {
    const id = coverId(kind);
    const next = (id || AMB_KINDS.includes(kind)) ? kind : null;
    if (next !== this.kind) {
      this.eng.leaveScene();
      this.em = {}; this.crickets.length = 0;
      this.kind = next; this.p = null;
      this.cover = id ? new CoverAmbience(id, this.eng.now, clock) : null;
    }
  }
  params() {
    const k = this.kind; if (!k || this.cover) return null;
    const h = ((fin(this.hour, 12) % 24) + 24) % 24;
    const day = smoothstep(4.8, 7, h) * (1 - smoothstep(17, 19, h)), night = 1 - day, dawn = Math.exp(-((h - 6.2) ** 2) / 1.5), m = 0.35 + 0.65 * day;
    const indoor = k === 'tavern' || k === 'hall';
    const fl = k === 'forest' ? 'forest' : k === 'snow' ? 'cold' : k === 'desert' ? 'desert' : k === 'sea' ? 'coast' : (BIOME_FLAVOR[this.biome] || 'temperate');
    const W = this.weather, raining = (W === 'rain' || W === 'storm') && fl !== 'cold', snowing = W === 'snow' || ((W === 'rain' || W === 'storm') && fl === 'cold');
    const P = { fl, wind: 0, windF: 500, whistle: 0, leaves: 0, rain: 0, rainLP: 7000, waves: 0, murmur: 0, murmurLP: 2500, murmurRate: 1, room: 0, fire: 0, lp: 18000, R: {} };
    const R = P.R;
    if (!indoor) {
      P.wind = { temperate: 0.25, steppe: 0.42, desert: 0.34, forest: 0.16, cold: 0.5, coast: 0.32 }[fl];
      P.windF = { temperate: 480, steppe: 620, desert: 880, forest: 420, cold: 760, coast: 540 }[fl];
      P.whistle = fl === 'cold' ? 0.2 : 0;
      P.leaves = fl === 'forest' ? 0.22 : fl === 'temperate' ? 0.07 : 0;
      P.waves = fl === 'coast' ? (k === 'sea' ? 0.85 : 0.5) : 0;
      R.bird = day * { temperate: 0.45, steppe: 0.35, desert: 0.07, forest: 0.95, cold: 0.03, coast: 0.15 }[fl] * (1 + 1.6 * dawn);
      R.cricket = night * { temperate: 1, steppe: 1, desert: 0.6, forest: 0.6, cold: 0, coast: 0.4 }[fl];
      R.owl = night * ({ forest: 0.045, temperate: 0.015, cold: 0.008, steppe: 0.006 }[fl] || 0);
      R.wolf = night * (fl === 'cold' ? 0.012 : fl === 'forest' ? 0.004 : fl === 'steppe' ? 0.003 : 0);
      R.frog = (this.biome === 'marsh' || this.biome === 'river') ? night * 0.6 + 0.08 : 0;
      R.hawk = day * ({ steppe: 0.025, desert: 0.03, cold: 0.015 }[fl] || 0);
      R.gull = fl === 'coast' ? day * (k === 'sea' ? 0.22 : 0.15) : 0;
      R.crow = fl === 'cold' ? 0.03 * day : 0;
    }
    switch (k) {
      case 'town': P.murmur = 0.22 * m; P.murmurLP = 1800; R.bird *= 0.5; P.wind *= 0.6; R.hammer = 0.025 * day; R.dog = 0.01; R.step = 0.03 * m; R.bell = 0.006; break;
      case 'village': R.dog = 0.03; R.rooster = dawn * 0.09 + 0.003 * day; R.chop = 0.05 * day; P.murmur = 0.05 * m; P.murmurLP = 1200; R.bird *= 0.9; R.hammer = 0.006 * day; break;
      case 'market': P.murmur = 0.62 * m; P.murmurLP = 5200; R.call = 0.22 * day + 0.04; R.clink = 0.25; R.bird *= 0.3; P.wind *= 0.4; R.dog = 0.008; R.laugh = 0.02; break;
      case 'tavern': P.murmur = 0.5; P.murmurLP = 4500; P.room = 0.12; P.fire = 0.3; R.crackle = 1.6; R.clink = 0.32; R.laugh = 0.06; R.step = 0.03; R.cricket = night * 0.15; break;
      case 'hall': P.room = 0.22; P.fire = 0.38; R.crackle = 1.2; P.murmur = 0.09; P.murmurLP = 1400; R.step = 0.07; R.door = 0.006; break;
      case 'battle': P.murmur = 0.55; P.murmurLP = 1300; P.murmurRate = 0.82; R.clash = 1.5; R.shout = 0.32; R.arrow = 0.35; R.gallop = 0.04; R.shield = 0.4; R.bird = 0; R.cricket = 0; R.crow = 0.015; R.owl = 0; P.wind = Math.max(P.wind, 0.25); break;
    }
    if (raining) { P.rain = indoor ? 0.14 : 0.46; P.rainLP = indoor ? 630 : 4300; R.drip = indoor ? 0.4 : 2.5; R.thunder = .008; R.bird = (R.bird || 0) * 0.15; R.cricket = (R.cricket || 0) * 0.2; P.wind *= 1.2; R.gull = (R.gull || 0) * 0.4; }
    if (raining && W === 'storm') { P.rain = indoor ? 0.21 : 0.63; R.thunder = indoor ? .015 : .025; P.wind *= 1.5; R.drip *= 1.4; R.bird = 0; }
    if (W === 'cloudy' && !indoor) { P.wind *= 1.15; R.bird = (R.bird || 0) * 0.7; }
    if (snowing && !indoor) { P.wind = Math.max(P.wind, 0.3) * 1.5; P.whistle += 0.3; R.bird = (R.bird || 0) * 0.1; R.cricket = 0; R.frog = 0; P.lp = 3200; }
    if (W === 'fog' && !indoor) { P.wind *= 0.6; R.bird = (R.bird || 0) * 0.4; P.lp = 3600; R.crow = (R.crow || 0) + 0.03; }
    if (night > 0.5) P.wind *= 0.85;
    if (indoor) P.lp = 9000;
    return P;
  }
  _bed(name, target, t, upd, manual = false) {
    const e = this.eng; let b = this.beds[name];
    if (target > 0.001) {
      if (!b) {
        const [bufName, chain] = BEDS[name], buf = e.bake(bufName), src = e.ctx.createBufferSource();
        src.buffer = buf; src.loop = true; if (buf._loopEnd) { src.loopStart = 0; src.loopEnd = buf._loopEnd; }
        const fs = chain.map(([ty, f, q]) => e._filter(ty, f, q)); let head = src; for (const f of fs) { head.connect(f); head = f; }
        const g = e._gain(0, e.ambIn); head.connect(g);
        src.start(Math.max(0, t), this.r.next() * Math.max(0.1, (buf._loopEnd || buf.duration) - 0.1));
        b = this.beds[name] = { src, g, fs, idle: 0 };
      }
      b.idle = 0; if (!manual) setP(b.g.gain, target, t, name === 'rain' ? .48 : 1.2); if (upd) upd(b);
    } else if (b) {
      if (manual && !b.idle) {
        // Cancel the next swell too, or the sea rises again inside a hall.
        b.g.gain.cancelScheduledValues(t);
        this.waveNext = 0;
      }
      setP(b.g.gain, 0, t, name === 'rain' ? .18 : .62); b.idle += 0.5;
      if (b.idle > 8) { try { b.src.stop(t + 0.1); } catch (e2) { } b.src.onended = () => { try { b.src.disconnect(); b.g.disconnect(); b.fs.forEach(f => f.disconnect()); } catch (e3) { } }; delete this.beds[name]; }
    }
    return b;
  }
  control(t) {
    const P = this.p || (this.p = this.params()), r = this.r, Z = P || { wind: 0, whistle: 0, leaves: 0, rain: 0, waves: 0, murmur: 0, room: 0, fire: 0, lp: 18000 };
    this.gust = clamp(this.gust + (r.next() - 0.5) * 0.35 + (0.5 - this.gust) * 0.06, 0, 1);
    const g = 0.55 + 0.9 * this.gust;
    if (!Z.rain) this.rainStart = null;
    else if (this.rainStart == null) this.rainStart = t;
    const rain = shower(t - (this.rainStart ?? t), this.weather === 'storm');
    this._bed('wind', Z.wind * g * (Z.rain ? .62 + .38 * rain : 1), t, b => setP(b.fs[0].frequency, Z.windF * (0.75 + 0.5 * this.gust), t, 0.8));
    this._bed('whistle', Z.whistle * g * g, t, b => setP(b.fs[0].frequency, 900 + 900 * this.gust + r.float(-80, 80), t, 1));
    const rustle = .5 + .5 * Math.sin(t * .87 + 1.1 * Math.cos(t * .46));
    this._bed('leaves', Z.leaves * (.09 + .72 * rustle ** 2) * g, t);
    this._bed('rain', Z.rain * .68 * rain * r.float(.92, 1.04), t, b => setP(b.fs[1].frequency, Z.rainLP * (.5 + .5 * rain), t, .36));
    this._bed('murmur', Z.murmur * r.float(0.85, 1.15), t, b => { setP(b.fs[0].frequency, Z.murmurLP, t, 0.5); setP(b.src.playbackRate, Z.murmurRate || 1, t, 0.5); });
    this._bed('room', Z.room, t);
    this._bed('fire', Z.fire * r.float(0.7, 1.2), t, b => setP(b.fs[0].frequency, r.float(200, 450), t, 0.12));
    const wb = this._bed('waves', Z.waves, t, null, true);
    if (wb && Z.waves && t >= this.waveNext) {
      const T = r.float(5.5, 9), pk = Z.waves * .7 * r.float(0.7, 1.1);
      setP(wb.g.gain, pk, t, T * 0.18); setP(wb.g.gain, pk * 0.25, t + T * 0.45, T * 0.2);
      setP(wb.fs[0].frequency, r.float(1000, 1600), t, T * 0.15); setP(wb.fs[0].frequency, 300, t + T * 0.4, T * 0.2);
      this.waveNext = t + T * r.float(0.8, 1);
    }
    const distance = listeningDistance(this.zoom, this.kind);
    setP(this.eng.ambIn.gain, distance, t, .23);
    setP(this.eng.ambLP.frequency, Math.min(Z.lp, 2800 + 15200 * distance ** 3), t, .38);
  }
  _emit(name, t, P) {
    const e = this.eng, r = this.r, dest = e.ambIn;
    if (name === 'thunder' && !e.allowCue('thunder')) return;
    if (name === 'drip' && r.next() > shower(t - (this.rainStart ?? t), this.weather === 'storm')) return;
    if (name === 'bird') {
      const sp = r.weighted(BIRDS[P.fl] || BIRDS.temperate, x => x[1])[0], far = r.chance(0.4);
      e.play(e.bakeV(sp), t, { gain: r.float(0.06, 0.2) * (far ? 0.5 : 1), pan: r.float(-0.9, 0.9), rate: r.float(0.93, 1.08), lp: far ? 3500 : 0, cat: 'amb', dest });
      return;
    }
    if (name === 'bell') { e.play(e.bake('bell', 0, 196), t, { gain: 0.12, lp: 1800, pan: r.float(-0.6, 0.6), cat: 'amb', dest }); return; }
    const E = EMIT[name]; if (!E) return;
    e.play(e.bakeV(E[0]), t, { gain: r.float(E[1], E[2]), lp: E[3], pan: r.float(-0.85, 0.85), rate: r.float(1 - E[4], 1 + E[4]), cat: 'amb', dest });
  }
  tick(now, horizon) {
    if (this.cover) {
      this.cover.tick(this.eng, now, horizon);
      if (!Object.keys(this.beds).length) return;
    }
    if (this.nextCtl < now - 1) this.nextCtl = now;
    let g = 0; while (this.nextCtl < horizon && g++ < 400) { this.control(Math.max(now, this.nextCtl)); this.nextCtl += 0.5; }
    const P = this.p || (this.p = this.params()); if (!P) { this.em = {}; this.crickets.length = 0; return; }
    const r = this.r;
    for (const name in P.R) {
      const rate = P.R[name];
      if (name === 'cricket') continue;
      if (!(rate > 0)) { delete this.em[name]; continue; }
      let s = this.em[name];
      if (!s || s.next < now - 1 || s.next - now > 4 / rate) s = this.em[name] = { next: now + expI(r, rate) };
      let guard = 0; while (s.next < horizon && guard++ < 200) { this._emit(name, Math.max(now, s.next), P); s.next += expI(r, rate); }
    }
    // crickets: a few individuals, each chirping periodically at its own rate and place
    const want = Math.min(4, Math.round((P.R.cricket || 0) * 4));
    while (this.crickets.length < want) this.crickets.push({ per: r.float(0.45, 0.95), pan: r.float(-0.9, 0.9), v: r.int(0, 2), g: r.float(.045, .088), next: now + r.next() });
    this.crickets.length = want;
    for (const c of this.crickets) {
      if (c.next < now - 1) c.next = now + r.next() * c.per;
      let guard = 0; while (c.next < horizon && guard++ < 100) { this.eng.play(this.eng.bake('cricket', c.v), Math.max(now, c.next), { gain: c.g, pan: c.pan, rate: 1 + c.v * 0.02, cat: 'amb', dest: this.eng.ambIn }); c.next += c.per * r.float(0.97, 1.03) * (r.chance(0.08) ? 3 : 1); }
    }
  }
}

// ───────────────────────────── sfx ─────────────────────────────
// Relative trims include the sustained tail, not just the peak of a sample.
const SFX_TRIM = {
  click: .85, hover: 1.3, open: .68, close: .64, page: .78, coins: .74,
  buy: .61, sell: .76, error: .62, notify: .7, quest: .58, levelup: .5,
  horn: .32, drum: .51, march: .7, sword: .69, arrow: .72, shield: .56,
  cheer: .58, hammer: .54, bell: .43, door: .71, gallop: .74, fire: .8,
  seal: .65, dice: .85, thunder: .47,
};
const SCENE_CUES = new Set(['march', 'horn', 'cheer', 'gallop', 'thunder']);
const SFX_GAP = {
  hover: .1, click: .055, coins: .105, page: .1, buy: .14, sell: .14, error: .28,
  horn: 2.6, march: 3.4, cheer: 1.9, bell: 1.6, thunder: 4.5, levelup: 1.35,
  sword: .095, arrow: .095, shield: .1, drum: .14, hammer: .18, quest: .6, notify: .38,
};
function sdeg(S, d, oct) { const sc = MODES[S.modes[0]] || MODES.dorian, n = sc.length, m = ((d % n) + n) % n; return S.tonic * oct * Math.pow(2, Math.floor(d / n) + sc[m] / 1200); }
function playSfx(e, name, o = {}) {
  const t = e.now + Math.max(0, fin(o.delay, 0)), vol = clamp(fin(o.volume, 1), 0, 2) * (SFX_TRIM[name] ?? 1), pan = clamp(fin(o.pan, 0), -1, 1), rate = clamp(fin(o.pitch ?? o.rate, 1), 0.25, 4);
  const S = STYLES[o.culture] || e.style(), n = (MODES[S.modes[0]] || MODES.dorian).length, dom = n === 5 ? 3 : S.dom;
  const track = SCENE_CUES.has(name) ? e.sceneCues : null;
  const P = (b, g, x = {}) => e.play(typeof b === 'string' ? e.bakeV(b) : b, t + (x.dt || 0), { gain: g * vol, pan: x.pan ?? pan, rate: (x.rate || 1) * rate * (x.jit ? e.rng.float(1 - x.jit, 1 + x.jit) : 1), wet: x.wet || 0, cat: 'sfx', track });
  const pl = (d, dt, v, oct = 2) => e.pluck(S.pluck, sdeg(S, d, oct) * rate, t + dt, v * vol, { dest: e.sfxIn, cat: 'sfx', pan });
  const hb = (f, dt, v) => e.bell('hand', f * rate, t + dt, v * vol, { dest: e.sfxIn, cat: 'sfx', pan, wet: 0.25 });
  switch (name) {
    case 'click': P('click', 0.5, { jit: 0.04 }); break;
    case 'hover': P('hover', 0.22, { jit: 0.06 }); break;
    case 'open': P('open', 0.6, { jit: 0.03 }); break;
    case 'close': P('close', 0.6, { jit: 0.03 }); break;
    case 'page': P('page', 0.55, { jit: 0.05 }); break;
    case 'coins': P('coins', 0.55, { jit: 0.03 }); break;
    case 'buy': P('coinsPouch', 0.6, { jit: 0.03 }); pl(0, 0.16, 0.32); pl(dom + 1 > n ? dom : 4, 0.2, 0.26); break;
    case 'sell': P('coinDrop', 0.5, { jit: 0.03 }); hb(sdeg(S, dom, 4), 0.25, 0.22); break;
    case 'quest': P('frameDum', 0.3, { wet: 0.2 }); [0, 2, 4].forEach((d, i) => pl(d, 0.02 + i * 0.09, 0.42 - i * 0.04)); hb(sdeg(S, n, 4), 0.3, 0.26); break;
    case 'levelup': [0, 2, 4, n, n + 2].forEach((d, i) => pl(d, i * 0.07, 0.4)); P(e.bake('choirSwell', 0, Math.round(S.tonic * 2)), 0.42, { dt: 0.22, wet: 0.35 }); hb(sdeg(S, 2 * n, 2), 0.36, 0.22); P('cymbal', 0.12, { dt: 0.34, wet: 0.3 }); break;
    case 'error': P('error', 0.6); break;
    case 'notify': hb(sdeg(S, dom, 4), 0, 0.22); hb(sdeg(S, n, 4), 0.13, 0.2); break;
    case 'horn': P(e.bake('horn', 0, ({ north: 98, steppe: 116.54, desert: 123.47 })[e.culture] || 110), 0.7, { wet: 0.5 }); break;
    case 'drum': P('davulDum', 0.8, { wet: 0.3, jit: 0.02 }); break;
    case 'march': for (let i = 0; i < 8; i++) { P('step', 0.32, { dt: i * 0.46, pan: clamp(pan + (i % 2 ? 0.15 : -0.15), -1, 1), jit: 0.05 }); P('tabor', i % 4 === 0 ? 0.42 : 0.26, { dt: i * 0.46, wet: 0.15 }); if (i % 4 === 3) P('tabor', 0.2, { dt: i * 0.46 + 0.23 }); } break;
    case 'sword': P('sword', 0.7, { jit: 0.04, wet: 0.15 }); break;
    case 'arrow': P('arrow', 0.6, { jit: 0.05 }); break;
    case 'shield': P('shield', 0.75, { jit: 0.05, wet: 0.1 }); break;
    case 'cheer': P('cheer', 0.6, { wet: 0.25 }); break;
    case 'thunder': P('thunder', 0.8, { wet: 0.35, jit: 0.12 }); break;
    case 'hammer': P('hammer', 0.6, { jit: 0.03, wet: 0.2 }); break;
    case 'bell': P(e.bake('bell', 0, 196), 0.65, { wet: 0.5 }); break;
    case 'door': P('door', 0.6, { jit: 0.04 }); break;
    case 'gallop': P('gallop', 0.6, { jit: 0.04 }); break;
    case 'fire': P('fire', 0.6, { jit: 0.05 }); break;
    case 'seal': P('seal', 0.7, { jit: 0.03 }); break;
    case 'dice': P('dice', 0.65, { jit: 0.04 }); break;
    default: return false;
  }
  return true;
}
export const SFX_NAMES = Object.freeze(Object.keys(SFX_TRIM));

// ───────────────────────────── public API (singleton) ─────────────────────────────
const st = {
  ctx: null, eng: null, timer: null, armed: false, loaded: false, muted: false, errLogged: false,
  vol: { ...DEFAULT_VOLUMES },
  want: { mood: null, culture: null }, amb: { kind: null, zoom: 160, biome: 'plains', weather: 'clear', hour: 12 }, timeScale: 1,
};
function loadVol() {
  if (st.loaded) return; st.loaded = true;
  try {
    if (typeof localStorage === 'undefined') return;
    const j = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
    if (j && typeof j === 'object') {
      for (const k of Object.keys(st.vol)) if (Number.isFinite(j[k])) st.vol[k] = clamp(j[k], 0, 1);
      if (typeof j.muted === 'boolean') st.muted = j.muted;
    }
  } catch (e) { }
}
function saveVol() { try { if (typeof localStorage !== 'undefined') localStorage.setItem(LS_KEY, JSON.stringify({ ...st.vol, muted: st.muted })); } catch (e) { } }
function arm() {
  if (st.armed || typeof window === 'undefined' || !window.addEventListener || !getAC()) return;
  st.armed = true;
  const evs = ['pointerdown', 'keydown', 'touchend', 'mousedown'];
  const h = () => { audio.init(); if (st.ctx && st.ctx.state === 'running') { evs.forEach(ev => window.removeEventListener(ev, h, true)); st.armed = false; } };
  evs.forEach(ev => window.addEventListener(ev, h, { capture: true, passive: true }));
}
function idle(fn) {
  const ric = typeof requestIdleCallback === 'function' ? requestIdleCallback : (f => setTimeout(f, 30));
  ric(() => { try { fn(); } catch (e) { } });
}
function prewarm(list) { let i = 0; const step = () => { if (!st.eng || i >= list.length) return; const [n, v, a] = list[i++]; st.eng.bake(n, v || 0, a || 0); idle(step); }; idle(step); }
// The covers only need the score. Keep the crowd, horns and combat effects
// out of the first interaction; bake them during idle time once a game starts.
function warmGame(e) {
  if (e.warming || st.muted || !st.want.mood || st.want.mood === 'title') return;
  e.warming = true;
  const pw = [['click', 0], ['click', 1], ['click', 2], ['hover'], ['open'], ['close'], ['page', 0], ['coins', 0], ['pink'], ['brown'], ['error'],
    ['coinsPouch'], ['coinDrop'], ['murmur'], ['choirSwell', 0, Math.round(e.style().tonic * 2)], ['horn', 0, 110], ['bell', 0, 196], ['cheer'], ['cymbal']];
  for (const k of ['davulDum', 'davulTek', 'frameDum', 'frameTek', 'tabor', 'taborLow', 'bodhran', 'bodhranTek', 'sword', 'step', 'coins', 'hammer', 'jingle'])
    for (let v = 0; v < (VARIANTS[k] || 1); v++) pw.push([k, v]);
  for (const k of ['arrow', 'shield', 'door', 'gallop', 'fire', 'seal', 'dice']) pw.push([k, 0]);
  prewarm(pw);
}
function guard(fn) { try { return fn(); } catch (e) { if (!st.errLogged) { st.errLogged = true; try { console.warn('[sancak/audio]', e); } catch (e2) { } } } }
function tick() {
  guard(() => {
    const c = st.ctx; if (!c || !st.eng || c.state !== 'running') return;
    if (typeof document !== 'undefined' && document.hidden) return;
    st.eng.tick();
  });
}

export const audio = {
  init() {
    const AC = getAC(); if (!AC) return false;
    loadVol();
    if (st.ctx) { if (!st.muted && st.ctx.state !== 'running' && st.ctx.resume) { try { const p = st.ctx.resume(); if (p && p.catch) p.catch(() => { }); } catch (e) { } } return true; }
    try { st.ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { try { st.ctx = new AC(); } catch (e2) { st.ctx = null; return false; } }
    try { st.eng = new Engine(st.ctx); } catch (e) { guard(() => { throw e; }); try { st.ctx.close && st.ctx.close(); } catch (e2) { } st.ctx = null; st.eng = null; return false; }
    const e = st.eng;
    e.setVolumes(st.vol, st.muted); e.timeScale = st.timeScale;
    Object.assign(e.amb, { zoom: st.amb.zoom, biome: st.amb.biome, weather: st.amb.weather, hour: st.amb.hour }); e.amb.set(st.amb.kind, st.amb.clock);
    if (st.want.mood) e.setMusic(st.want.mood, st.want.culture, 2);
    if (st.ctx.resume) { try { const p = st.ctx.resume(); if (p && p.catch) p.catch(() => { }); } catch (e2) { } }
    st.timer = setInterval(tick, TICK_MS);
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', () => {
        if (!st.ctx) return;
        if (document.hidden) {
          if (st.ctx.suspend) { try { const p = st.ctx.suspend(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
        } else {
          if (!st.muted && st.ctx.resume) { try { const p = st.ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
          else if (st.ctx.state !== 'running') arm();
          tick();
        }
      });
    }
    warmGame(e);
    arm();
    tick();
    return true;
  },
  get ready() { return !!(st.ctx && st.eng && st.ctx.state === 'running'); },
  get context() { return st.ctx; },
  getVolume() { loadVol(); return { ...st.vol, muted: st.muted }; },
  setVolume(v = {}) {
    loadVol();
    if (v && typeof v === 'object') for (const k of Object.keys(st.vol)) if (Number.isFinite(v[k])) st.vol[k] = clamp(v[k], 0, 1);
    saveVol();
    if (st.eng) guard(() => st.eng.setVolumes(st.vol, st.muted));
  },
  music(mood = null, culture = null) {
    const m = mood && (MOODS[mood] || STINGERS[mood]) ? mood : null;
    if (!STINGERS[m]) st.want = { mood: m, culture: culture || null };
    if (!st.eng) { arm(); return; }
    guard(() => {
      st.eng.setMusic(m, culture);
      warmGame(st.eng);
      const S = STYLES[culture]; if (S && m !== 'title' && !st.muted && !st.eng.offline) idle(() => st.eng && st.eng.bake('choirSwell', 0, Math.round(S.tonic * 2)));
      tick();
    });
  },
  ambience(kind = null, clock = null) {
    const id = coverId(kind);
    st.amb.kind = (id || AMB_KINDS.includes(kind)) ? kind : null;
    st.amb.clock = id ? clock : null;
    if (!st.eng) { arm(); return; }
    guard(() => st.eng.amb.set(st.amb.kind, st.amb.clock));
  },
  setMapZoom(zoom) {
    st.amb.zoom = fin(zoom, 160);
    if (st.eng) st.eng.amb.zoom = st.amb.zoom;
  },
  setTimeOfDay(hours, daylight) { st.amb.hour = solarHour(fin(+hours, 12), daylight); if (st.eng) { st.eng.amb.hour = st.amb.hour; st.eng.amb.p = null; } },
  setWeather(w) { st.amb.weather = WEATHERS.includes(w) ? w : 'clear'; if (st.eng) { st.eng.amb.weather = st.amb.weather; st.eng.amb.p = null; } },
  setBiome(b) { st.amb.biome = typeof b === 'string' ? b : 'plains'; if (st.eng) { st.eng.amb.biome = st.amb.biome; st.eng.amb.p = null; } },
  sfx(name, opts) {
    const e = st.eng; if (!e) { arm(); return false; }
    if (!st.ctx || st.ctx.state !== 'running') { arm(); return false; }
    if (st.muted || !st.vol.master || !st.vol.sfx || (typeof document !== 'undefined' && document.hidden)) return false;
    return !!guard(() => e.sfx(name, opts || {}));
  },
  setTimeScale(k) { st.timeScale = clamp(fin(+k, 1), 0, 64); if (st.eng) st.eng.timeScale = st.timeScale; },
  mute(b = true) {
    loadVol();
    st.muted = !!b;
    if (!st.muted && st.eng) warmGame(st.eng);
    saveVol();
    if (st.eng) guard(() => st.eng.setVolumes(st.vol, st.muted));
    if (!st.muted && st.ctx && st.ctx.state !== 'running' && !(typeof document !== 'undefined' && document.hidden) && st.ctx.resume) {
      try { const p = st.ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
    }
  },
  get muted() { loadVol(); return st.muted; },
};
export default audio;

// Offline render for manual checks in a browser console: `(await _renderTest(8)).peak`.
export async function _renderTest(seconds = 6, opts = {}) {
  const OAC = getOAC(); if (!OAC) return null;
  const sr = 44100, secs = clamp(fin(+seconds, 6), 0.5, 120), ctx = new OAC(2, Math.ceil(sr * secs), sr);
  const e = new Engine(ctx, true);
  e.setVolumes({ ...DEFAULT_VOLUMES, ...opts.volumes }, opts.muted);
  e.timeScale = fin(opts.timeScale, 1);
  e.setMusic(opts.mood === undefined ? 'town' : opts.mood, opts.culture === undefined ? 'steppe' : opts.culture, opts.fade ?? (opts.mood === 'title' ? 2 : .05));
  Object.assign(e.amb, { zoom: fin(opts.zoom, 160), biome: opts.biome || 'plains', weather: opts.weather || 'clear', hour: fin(opts.hour, 12) });
  e.amb.set(opts.ambience === undefined ? 'market' : opts.ambience);
  // Advance the scheduler in slices so distant events and cooldowns behave
  // like the live engine even though the offline clock is still at zero.
  let clock = 0;
  Object.defineProperty(e, 'now', { get: () => clock });
  for (let i = 0; i < secs * 10; i++) { clock = i / 10; e.tick(); }
  clock = 0;
  (opts.sfx || []).forEach((name, i) => playSfx(e, name, { delay: 0.3 + i * 0.35 }));
  const buffer = await ctx.startRendering();
  let peak = 0, sum = 0, nan = 0, N = 0;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) { const a = buffer.getChannelData(ch); for (let i = 0; i < a.length; i++) { const x = a[i]; if (x !== x) { nan++; continue; } const ax = Math.abs(x); if (ax > peak) peak = ax; sum += x * x; N++; } }
  return { buffer, seconds: secs, peak, rms: Math.sqrt(sum / Math.max(1, N)), nan };
}

// test/inspection hooks (not part of the game API)
export const _debug = { Engine, Session, LeadVoice, Drone, Choir, GEN, STYLES, MOODS, MODES, TIMBRES, coef, Biq, get engine() { return st.eng; } };
