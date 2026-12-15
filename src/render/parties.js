// Party visuals: tiny low-poly troops (foot, horse+rider, wagons+oxen) arranged in a column,
// a banner on the leader, blob shadow and selection ring. Geometry generation is pure.

import * as THREE from '../vendor/three.module.js';
import { RNG, hashStr } from '../core/rng.js';
import { MeshBuilder, hexToLinear, mulColor, mixColor, arraysToGeometry } from './meshBuilder.js';
import { ATLAS, bannerTextureFromCanvas, bannerTextureFromColor } from './textures.js';
import { createObjectMaterial, createBannerMaterial, createRingMaterial } from './shaders.js';
import { bannerGeometry } from './settlementMeshes.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const L = (h) => hexToLinear(h);
const SKIN = [L('#c99a76'), L('#a87a58'), L('#e0b896'), L('#8a603f')];
const HORSE = [L('#5a3a24'), L('#3a2a1e'), L('#8a6a4a'), L('#b8a890'), L('#2a2420')];
const METAL = L('#8d9599'), LEATHER = L('#5a3e28'), DARK = L('#2a221c');

// How many figures (and what) to show for a party.
export function partyComposition(kind, size) {
  const s = Math.max(1, Number(size) || 1);
  const n = Math.round(clamp(1.5 + Math.sqrt(s) * 1.35, 1, kind === 'army' ? 24 : 15));
  switch (kind) {
    case 'player': return { foot: Math.max(0, n - 1 - Math.floor(n * 0.3)), cav: 1 + Math.floor(n * 0.3), wagons: 0, oxen: 0, banner: true };
    case 'lord': return { foot: Math.floor(n * 0.45), cav: Math.max(1, n - Math.floor(n * 0.45)), wagons: 0, banner: true };
    case 'army': return { foot: Math.floor(n * 0.6), cav: Math.max(2, n - Math.floor(n * 0.6)), wagons: s > 120 ? 1 : 0, banner: true, bigBanner: true };
    case 'caravan': return { foot: 0, cav: Math.min(4, Math.max(1, Math.floor(n * 0.4))), wagons: clamp(Math.round(s / 18), 1, 3), banner: true };
    case 'villager': return { foot: clamp(Math.floor(n * 0.7), 1, 6), cav: 0, wagons: 1, cart: true, banner: false };
    case 'patrol': return { foot: 0, cav: Math.max(2, n), wagons: 0, banner: true };
    case 'bandit': return { foot: Math.max(2, n), cav: n > 6 ? 2 : 0, wagons: 0, banner: false, ragged: true };
    case 'hunter': return { foot: Math.max(1, Math.floor(n * 0.4)), cav: Math.max(2, n - Math.floor(n * 0.4)), wagons: 0, banner: false };
    case 'deserter': return { foot: Math.max(2, n), cav: 0, wagons: 0, banner: false, ragged: true };
    // the small folk of the road (sim/wayfarers.js)
    case 'pilgrims': return { foot: clamp(n, 3, 9), cav: 0, wagons: 0, banner: false, robed: true };
    case 'wedding': return { foot: clamp(n, 4, 9), cav: 1, wagons: 1, banner: false, festive: true };
    case 'wounded': return { foot: 0, cav: 0, wagons: 0, banner: false, lying: true };
    case 'fugitive': return { foot: 1, cav: 0, wagons: 0, banner: false, ragged: true, civil: true };
    case 'wolves': return { foot: 0, cav: 0, wagons: 0, banner: false, wolves: clamp(Math.round(s), 3, 8) };
    default: return { foot: n, cav: 0, wagons: 0, banner: false };
  }
}

function footman(b, rng, tunic, x, z, phase, opts) {
  b.setAnim(0, phase, 0, 0);
  const skin = rng.pick(SKIN);
  const legs = opts.ragged ? L('#4a3e30') : mulColor(tunic, 0.55);
  b.setRect(null).setColor(legs);
  b.box(x, 0, z - 0.04, 0.07, 0.2, 0.06); b.box(x, 0, z + 0.04, 0.07, 0.2, 0.06);
  b.setColor(tunic); b.box(x, 0.19, z, 0.12, 0.2, 0.17);
  b.setColor(skin); b.blob(x, 0.45, z, 0.055, 0.06, 0.055, 0);
  if (opts.civil) { // no helmet, no weapon: a cap, a headscarf, or bare hair; arms swinging empty
    b.setColor(rng.pick([L('#3a2a1e'), L('#6a4a2a'), L('#e6dcc4'), mulColor(tunic, 0.7), L('#b02a24')])); b.blob(x - 0.008, 0.49, z, 0.058, 0.03, 0.058, 0);
    return;
  }
  if (!opts.ragged && rng.chance(0.65)) { b.setColor(METAL); b.cone(x, 0.47, z, 0.06, 0.07, 5); }
  else if (opts.ragged) { b.setColor(L('#6a5a44')); b.box(x, 0.48, z, 0.1, 0.03, 0.1); }
  // weapon: spear or shield
  if (rng.chance(0.55)) { b.setColor(LEATHER); b.box(x + 0.02, 0.05, z + 0.11, 0.02, 0.62, 0.02); b.setColor(METAL); b.cone(x + 0.02, 0.67, z + 0.11, 0.02, 0.07, 4); }
  else { b.setColor(opts.shield || mulColor(tunic, 0.8)); b.box(x + 0.02, 0.17, z - 0.12, 0.13, 0.17, 0.03); }
}
function rider(b, rng, tunic, x, z, phase, opts) {
  b.setAnim(0, phase, 0, 0);
  const hc = rng.pick(HORSE);
  b.setRect(null).setColor(hc);
  // horse (faces +X)
  for (const [dx, dz] of [[0.14, 0.05], [0.14, -0.05], [-0.14, 0.05], [-0.14, -0.05]]) b.box(x + dx, 0, z + dz, 0.05, 0.24, 0.05);
  b.box(x, 0.22, z, 0.42, 0.15, 0.14);
  b.push().translate(x + 0.22, 0.3, z).rotateZ(-0.7); b.box(0, 0, 0, 0.08, 0.22, 0.09); b.pop();
  b.box(x + 0.33, 0.39, z, 0.15, 0.07, 0.07);
  b.setColor(mulColor(hc, 0.6)); b.box(x - 0.23, 0.22, z, 0.05, 0.12, 0.04);
  if (opts.caparison) { b.setColor(tunic); b.box(x - 0.02, 0.15, z, 0.36, 0.12, 0.155); }
  // rider
  b.setColor(mulColor(tunic, 0.6)); b.box(x - 0.01, 0.34, z - 0.07, 0.08, 0.1, 0.03); b.box(x - 0.01, 0.34, z + 0.07, 0.08, 0.1, 0.03);
  b.setColor(tunic); b.box(x - 0.02, 0.37, z, 0.11, 0.19, 0.15);
  b.setColor(rng.pick(SKIN)); b.blob(x - 0.02, 0.62, z, 0.05, 0.055, 0.05, 0);
  b.setColor(METAL); b.cone(x - 0.02, 0.64, z, 0.055, 0.08, 5);
  if (rng.chance(0.7)) { b.setColor(LEATHER); b.push().translate(x + 0.05, 0.4, z + 0.1).rotateZ(-0.35); b.box(0, 0, 0, 0.02, 0.6, 0.02); b.pop(); }
}
function wagon(b, rng, x, z, phase, cover, cart) {
  b.setAnim(0, -1, 0, 0);
  b.setRect(ATLAS.wood).setColor(L('#7a5a3a'));
  const len = cart ? 0.42 : 0.6;
  b.box(x, 0.12, z, len, 0.12, 0.3, 4);
  b.setRect(null).setColor(L('#3a2a1e'));
  for (const dx of cart ? [0] : [-len * 0.32, len * 0.32]) for (const dz of [-0.17, 0.17]) {
    b.push().translate(x + dx, 0.1, z + dz).rotateX(Math.PI / 2); b.cylinder(0, -0.02, 0, 0.1, 0.1, 0.04, 7, true, true); b.pop();
  }
  if (!cart) {
    b.setRect(ATLAS.cloth).setColor(cover);
    // canvas hood: half-cylinder along X
    for (let k = 0; k < 6; k++) {
      const a0 = (k / 6) * Math.PI, a1 = ((k + 1) / 6) * Math.PI;
      const p = (a, xx) => [x + xx, 0.24 + Math.sin(a) * 0.17, z + Math.cos(a) * 0.16];
      b.quad(p(a0, -len / 2), p(a0, len / 2), p(a1, len / 2), p(a1, -len / 2), [0, 0], [2, 0], [2, 0.3], [0, 0.3]);
    }
  } else { b.setRect(ATLAS.thatch).setColor(L('#c8a95e')); b.box(x, 0.24, z, len * 0.8, 0.1, 0.24, 3); }
  // draught animals (oxen) in front
  b.setRect(null);
  const ox = cart ? 1 : 2;
  for (let k = 0; k < ox; k++) {
    const oz = ox === 1 ? 0 : (k ? 0.1 : -0.1);
    const c = L(k ? '#8a6a4a' : '#6a4a32');
    b.setAnim(0, phase + k, 0, 0);
    b.setColor(c);
    const fx = x + len / 2 + 0.3;
    for (const [dx, dz] of [[0.1, 0.04], [0.1, -0.04], [-0.1, 0.04], [-0.1, -0.04]]) b.box(fx + dx, 0, z + oz + dz, 0.05, 0.14, 0.04);
    b.box(fx, 0.13, z + oz, 0.32, 0.13, 0.11);
    b.box(fx + 0.2, 0.17, z + oz, 0.09, 0.08, 0.07);
    b.setColor(L('#d8cba9')); b.box(fx + 0.22, 0.24, z + oz, 0.02, 0.03, 0.14);
  }
  b.setAnim(0, -1, 0, 0);
  b.setRect(ATLAS.wood).setColor(L('#5a4030')); b.box(x + len / 2 + 0.15, 0.12, z, 0.3, 0.03, 0.03, 4);
}

// a pilgrim: a hooded robe, a staff with a gourd, a bundle on the back
function robed(b, rng, col, x, z, phase) {
  b.setAnim(0, phase, 0, 0);
  b.setRect(ATLAS.cloth).setColor(col); b.cylinder(x, 0, z, 0.085, 0.055, 0.37, 6, true, false);
  b.setRect(null).setColor(mulColor(col, 0.82)); b.blob(x, 0.42, z, 0.062, 0.068, 0.062, 0);
  b.setColor(rng.pick(SKIN)); b.blob(x + 0.04, 0.41, z, 0.026, 0.034, 0.034, 0);
  b.setColor(L('#6a4a2a')); b.box(x + 0.07, 0, z + 0.08, 0.022, 0.62, 0.022);
  b.setColor(L('#b8863a')); b.blob(x + 0.07, 0.5, z + 0.08, 0.026, 0.036, 0.026, 0);
  b.setColor(L('#8a7a5a')); b.blob(x - 0.075, 0.27, z, 0.05, 0.065, 0.06, 0);
}
// a wolf, nose to +X
function wolf(b, rng, x, z, phase, col) {
  b.setAnim(0, phase, 0, 0); b.setRect(null).setColor(col);
  for (const [dx, dz] of [[0.11, 0.035], [0.11, -0.035], [-0.1, 0.035], [-0.1, -0.035]]) b.box(x + dx, 0, z + dz, 0.03, 0.12, 0.03);
  b.box(x - 0.02, 0.1, z, 0.28, 0.09, 0.085);
  b.setColor(mixColor(col, L('#d8d0c0'), 0.25)); b.box(x + 0.1, 0.09, z, 0.1, 0.12, 0.1);
  b.setColor(col); b.box(x + 0.19, 0.16, z, 0.09, 0.07, 0.07);
  b.setColor(mulColor(col, 0.7)); b.box(x + 0.255, 0.155, z, 0.065, 0.035, 0.04);
  b.setColor(L('#1a1a18')); b.box(x + 0.29, 0.168, z, 0.015, 0.02, 0.022);
  b.setColor(col); b.cone(x + 0.18, 0.225, z + 0.022, 0.016, 0.045, 3); b.cone(x + 0.18, 0.225, z - 0.022, 0.016, 0.045, 3);
  b.setColor(L('#e8c44a')); b.box(x + 0.235, 0.18, z + 0.028, 0.012, 0.012, 0.006); b.box(x + 0.235, 0.18, z - 0.028, 0.012, 0.012, 0.006);
  b.setColor(mulColor(col, 0.85)); b.push().translate(x - 0.15, 0.15, z).rotateZ(0.6); b.box(-0.07, 0, 0, 0.14, 0.035, 0.035); b.pop();
}
// someone lying by the road: a bandaged head, a dropped bundle, a stick with a rag to be seen by
function lyingMan(b, rng, x, z) {
  b.setAnim(0, -1, 0, 0); b.setRect(null);
  b.setColor(L('#4a3e30')); b.box(x - 0.17, 0, z, 0.22, 0.05, 0.11);
  b.setColor(L('#7a5a3a')); b.box(x + 0.02, 0, z, 0.2, 0.08, 0.17);
  b.setColor(rng.pick(SKIN)); b.blob(x + 0.17, 0.05, z, 0.055, 0.05, 0.055, 0);
  b.setColor(L('#e8e0cc')); b.box(x + 0.17, 0.07, z, 0.06, 0.03, 0.115);
  b.setColor(L('#9a2c22')); b.box(x + 0.02, 0.075, z + 0.03, 0.06, 0.012, 0.05);
  b.setColor(L('#8a7a5a')); b.blob(x - 0.05, 0.05, z - 0.22, 0.08, 0.06, 0.07, 0);
  b.setColor(L('#6a4a2a')); b.box(x - 0.25, 0, z + 0.2, 0.02, 0.55, 0.02);
  b.setColor(L('#d8cfb8')); b.box(x - 0.2, 0.44, z + 0.2, 0.1, 0.08, 0.01);
}

// Pure. Returns {arrays, bannerAnchor:{x,y,z,w,h}, radius}
export function buildPartyArrays(kind, size, colorHex = '#7a1f1f', seedKey = 'p') {
  const rng = new RNG(hashStr(String(seedKey) + kind));
  const comp = partyComposition(kind, size);
  const base = hexToLinear(colorHex || '#7a1f1f');
  if (comp.wolves || comp.lying) {
    const b = new MeshBuilder();
    if (comp.lying) lyingMan(b, rng, 0, 0);
    else {
      const greys = [L('#6b6b66'), L('#5a564e'), L('#7e786c'), L('#4a4844'), L('#8a8476')];
      for (let k = 0; k < comp.wolves; k++) {
        const a = k * 2.4, r = k ? 0.22 + 0.11 * Math.sqrt(k) : 0;
        wolf(b, rng, -Math.abs(Math.cos(a)) * r - (k ? 0.1 : 0), Math.sin(a) * r, rng.next() * 6, rng.pick(greys));
      }
    }
    return { arrays: b.arrays(), bannerAnchor: null, radius: comp.lying ? 0.55 : 0.75, length: 0.8, comp };
  }
  if (comp.robed || comp.festive) {
    // a file of pilgrims, or a wedding: robes or bright clothes, no weapons, a pennant or a drum
    const b = new MeshBuilder();
    const robes = [L('#d9d0b8'), L('#b8ac90'), L('#8a7e66'), L('#e6dcc4'), L('#6a6252')];
    const bright = [L('#c2402c'), L('#d8a030'), L('#2f6a8a'), L('#e6dcc4'), L('#7a2a5a'), L('#3a7a3a')];
    let row = 0;
    if (comp.festive) {
      rider(b, rng, L('#c2402c'), 0, 0, rng.next() * 6, { caparison: true });
      wagon(b, rng, -0.75, 0, rng.next() * 6, L('#c8452e'), false);
      b.push().translate(-0.75, 0.24, 0); robed(b, rng, L('#b02a24'), 0, 0, -1); b.pop();
      b.setAnim(0, -1, 0, 0).setRect(null);
      for (const [rx, rz, c] of [[-1.0, 0.17, '#d8a030'], [-0.62, -0.17, '#2f6a8a'], [-0.45, 0.17, '#3a7a3a']]) { b.setColor(L(c)); b.box(-0.0 + rx, 0.28, rz, 0.02, 0.18, 0.02); }
      row = 2;
    }
    const n = comp.foot;
    for (let k = 0; k < n; k++) {
      const x = -row * 0.5 - Math.floor(k / 2) * 0.38 - (comp.festive ? 0.5 : 0), z = (k % 2 ? 0.15 : -0.15) + (rng.next() - 0.5) * 0.06;
      if (comp.robed) robed(b, rng, rng.pick(robes), x, z, rng.next() * 6);
      else {
        footman(b, rng, rng.pick(bright), x, z, rng.next() * 6, { civil: true });
        if (k === 0) { b.setColor(L('#a8382a')); b.cylinder(x + 0.1, 0.17, z, 0.075, 0.075, 0.09, 8, true, true); b.setColor(L('#e6dcc4')); b.box(x + 0.1, 0.26, z, 0.13, 0.008, 0.13); }
      }
    }
    if (comp.robed) { // a white pennant on the leader's staff
      b.setAnim(0, -1, 0, 0).setRect(null).setColor(L('#5a4128')); b.box(0.08, 0, -0.1, 0.02, 0.95, 0.02);
      b.setColor(L('#efe6d0')); b.quad([0.09, 0.93, -0.1], [0.09, 0.79, -0.1], [0.36, 0.86, -0.1], [0.36, 0.86, -0.1], [0, 0], [0, 1], [1, 0.5], [1, 0.5]);
      b.quad([0.36, 0.86, -0.1], [0.09, 0.79, -0.1], [0.09, 0.93, -0.1], [0.09, 0.93, -0.1], [1, 0.5], [0, 1], [0, 0], [0, 0]);
    }
    const length = Math.max(0.6, row * 0.5 + Math.ceil(n / 2) * 0.38);
    return { arrays: b.arrays(), bannerAnchor: null, radius: Math.max(0.55, length / 2), length, comp };
  }
  const tunics = comp.ragged ? [L('#5a4a3a'), L('#4a4036'), L('#6a5640'), L('#3e3a34')] : [base, mixColor(base, L('#d8cba9'), 0.35), mulColor(base, 0.75)];
  const b = new MeshBuilder();
  const slots = [];
  const total = comp.foot + comp.cav + (comp.wagons || 0) * 2;
  // column formation along -X behind the leader (leader at origin facing +X)
  let row = 0, col = 0;
  const perRow = total > 9 ? 3 : 2;
  const pushSlot = (w) => {
    const x = -row * (w ? 0.75 : 0.42), z = (col - (perRow - 1) / 2) * 0.34;
    slots.push([x + (rng.next() - 0.5) * 0.08, z + (rng.next() - 0.5) * 0.08]);
    col++; if (col >= perRow || w) { col = 0; row++; }
  };
  // leader first
  const leaderCav = comp.cav > 0;
  let bannerAnchor = null;
  if (leaderCav) { rider(b, rng, base, 0, 0, rng.next() * 6, { caparison: true }); }
  else { footman(b, rng, base, 0, 0, rng.next() * 6, { ragged: comp.ragged, civil: comp.civil }); }
  if (comp.banner) {
    const ph = comp.bigBanner ? 1.35 : 1.05, px = -0.06, pz = leaderCav ? -0.13 : -0.16;
    b.setAnim(0, -1, 0, 0).setRect(null).setColor(L('#3a2c1e'));
    b.cylinder(px, 0.05, pz, 0.018, 0.014, ph, 4, true);
    b.setColor(L('#c9a14a')); b.blob(px, ph + 0.06, pz, 0.03, 0.03, 0.03, 0);
    bannerAnchor = { x: px, y: ph + 0.02, z: pz, w: comp.bigBanner ? 0.6 : 0.42, h: comp.bigBanner ? 0.42 : 0.3 };
  }
  row = 1;
  for (let k = 0; k < (comp.wagons || 0); k++) { pushSlot(true); const [x, z] = slots[slots.length - 1]; wagon(b, rng, x - 0.3, 0, rng.next() * 6, rng.pick([L('#e6dcc4'), L('#d8cba9'), mixColor(base, L('#e6dcc4'), 0.6)]), !!comp.cart); }
  const order = [];
  for (let k = 0; k < comp.cav - (leaderCav ? 1 : 0); k++) order.push('c');
  for (let k = 0; k < comp.foot - (leaderCav ? 0 : 1); k++) order.push('f');
  for (const t of order) {
    pushSlot(false);
    const [x, z] = slots[slots.length - 1];
    if (t === 'c') rider(b, rng, rng.pick(tunics), x - 0.1, z, rng.next() * 6, { caparison: rng.chance(0.3) });
    else footman(b, rng, rng.pick(tunics), x, z, rng.next() * 6, { ragged: comp.ragged, shield: rng.pick(tunics) });
  }
  const length = Math.max(0.6, row * 0.5);
  const radius = Math.max(0.55, Math.hypot(length / 2, perRow * 0.2));
  return { arrays: b.arrays(), bannerAnchor, radius, length, comp };
}

// ------------------------------------------------------------------ three glue
const _geoCache = new Map();
export function partyGeometry(kind, size, color, seedKey) {
  const comp = partyComposition(kind, size);
  const sig = kind + '|' + comp.foot + '|' + comp.cav + '|' + (comp.wagons || 0) + '|' + color + '|' + seedKey;
  let e = _geoCache.get(sig);
  if (!e) {
    const r = buildPartyArrays(kind, size, color, seedKey);
    e = { geometry: arraysToGeometry(r.arrays), bannerAnchor: r.bannerAnchor, radius: r.radius, length: r.length, refs: 0, sig };
    // centre the column around the party position
    e.offsetX = r.length * 0.35;
    _geoCache.set(sig, e);
  }
  e.refs++;
  return e;
}
export function releasePartyGeometry(e) {
  if (!e) return;
  e.refs--;
  if (e.refs <= 0) { e.geometry.dispose(); _geoCache.delete(e.sig); }
}
export function clearPartyGeometryCache() { for (const e of _geoCache.values()) e.geometry.dispose(); _geoCache.clear(); }

// ===================================================================== scene layer
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export function partyVisualScale(camDist) { return clamp(1 + (camDist - 45) / 120, 1, 6); }

export class PartyLayer {
  constructor(scene, U, atlas, heightFn) {
    this.scene = scene; this.U = U; this.atlas = atlas; this.heightFn = heightFn;
    this.entries = new Map();
    this.group = new THREE.Group(); this.group.name = 'parties';
    scene.add(this.group);
    this.quad = new THREE.PlaneGeometry(1, 1);
    this.shadowMat = createRingMaterial([0.02, 0.018, 0.015], 1);
    this.hoverId = null;
    this.scale = 1;
  }
  setList(list) {
    const seen = new Set();
    for (const p of Array.isArray(list) ? list : []) {
      if (!p || p.id == null || !Number.isFinite(+p.x) || !Number.isFinite(+p.y)) continue;
      const id = String(p.id); seen.add(id);
      let e = this.entries.get(id);
      const heading = Number.isFinite(+p.heading) ? +p.heading : 0;
      if (!e) {
        e = { id, data: p, x: +p.x, y: +p.y, h: heading, tx: +p.x, ty: +p.y, th: heading, group: new THREE.Group(), inner: new THREE.Group(), mesh: null, geo: null, mat: null, banner: null, bannerMat: null, geoKey: null, bob: 0 };
        e.group.add(e.inner); this.group.add(e.group);
        e.shadow = new THREE.Mesh(this.quad, this.shadowMat); e.shadow.renderOrder = 3; this.group.add(e.shadow);
        e.ringMat = createRingMaterial([1, 1, 1], 0);
        e.ring = new THREE.Mesh(this.quad, e.ringMat); e.ring.renderOrder = 26; e.ring.visible = false; this.group.add(e.ring);
        this.entries.set(id, e);
      }
      e.data = p;
      e.tx = +p.x; e.ty = +p.y; e.th = heading;
      if (Math.hypot(e.tx - e.x, e.ty - e.y) > 60) { e.x = e.tx; e.y = e.ty; e.h = e.th; } // teleport
      const kind = p.kind || 'lord';
      const comp = partyComposition(kind, p.size);
      const key = kind + '|' + comp.foot + '|' + comp.cav + '|' + (comp.wagons || 0) + '|' + (p.color || '');
      if (key !== e.geoKey) this._rebuild(e, kind, p);
      const bk = (p.bannerCanvas ? 'c' : '') + (p.color || '');
      if (e.bannerMat && (e.bannerKey !== bk || e._bannerCanvas !== (p.bannerCanvas || null))) this._bannerTex(e, p);
    }
    for (const [id, e] of this.entries) if (!seen.has(id)) { this._dispose(e); this.entries.delete(id); }
  }
  _bannerTex(e, p) {
    const tex = p.bannerCanvas ? bannerTextureFromCanvas(p.bannerCanvas) : bannerTextureFromColor(p.color || '#7a1f1f', hashStr(String(p.color || p.id)));
    e.bannerMat.uniforms.uMap.value = tex; e.bannerMat.uniforms.uUseMap.value = tex ? 1 : 0;
    e.bannerMat.uniforms.uColor.value.setRGB(...hexToLinear(p.color || '#7a1f1f'));
    if (p.bannerCanvas && tex) tex.needsUpdate = true;
    e.bannerKey = (p.bannerCanvas ? 'c' : '') + (p.color || ''); e._bannerCanvas = p.bannerCanvas || null;
  }
  _rebuild(e, kind, p) {
    if (e.mesh) { e.inner.remove(e.mesh); releasePartyGeometry(e.geo); e.mesh = null; }
    if (e.banner) { e.inner.remove(e.banner); e.banner.geometry?.dispose(); e.banner = null; }
    const comp = partyComposition(kind, p.size);
    e.geoKey = kind + '|' + comp.foot + '|' + comp.cav + '|' + (comp.wagons || 0) + '|' + (p.color || '');
    e.geo = partyGeometry(kind, p.size, p.color || '#7a1f1f', e.id);
    if (!e.mat) { e.mat = createObjectMaterial(this.U, this.atlas); e.mat.uniforms.uPhase.value = (hashStr(e.id) % 1000) / 100; }
    e.mesh = new THREE.Mesh(e.geo.geometry, e.mat);
    e.mesh.position.x = e.geo.offsetX;
    e.mesh.userData.partyId = e.id;
    e.inner.add(e.mesh);
    if (e.geo.bannerAnchor) {
      const a = e.geo.bannerAnchor;
      if (!e.bannerMat) { e.bannerMat = createBannerMaterial(this.U, null, hexToLinear(p.color || '#7a1f1f'), a.w); this._bannerTex(e, p); }
      e.bannerMat.uniforms.uFlagW.value = a.w;
      e.banner = new THREE.Mesh(bannerGeometry(a.w, a.h), e.bannerMat);
      e.banner.position.set(a.x + e.geo.offsetX, a.y, a.z);
      e.banner.rotation.y = Math.PI; // stream backwards
      e.inner.add(e.banner);
    }
    e.radius = e.geo.radius;
  }
  update(dt, camDist) {
    const s = partyVisualScale(camDist);
    this.scale = s;
    const k = 1 - Math.exp(-dt * 10), kh = 1 - Math.exp(-dt * 8);
    for (const e of this.entries.values()) {
      const p = e.data;
      e.x += (e.tx - e.x) * k; e.y += (e.ty - e.y) * k;
      e.h += angDiff(e.h, e.th) * kh;
      const gy = this.heightFn(e.x, e.y);
      e.group.position.set(e.x, gy, e.y);
      e.group.scale.setScalar(s);
      e.inner.rotation.y = -e.h;
      const moving = !!p.moving;
      e.bob += ((moving ? 1 : 0) - e.bob) * Math.min(1, dt * 6);
      if (e.mat) { e.mat.uniforms.uBob.value = 0.045 * e.bob; e.mat.uniforms.uBobSpeed.value = (p.kind === 'caravan' || p.kind === 'villager') ? 6 : 9; }
      const vis = !p.hidden;
      e.group.visible = vis;
      // blob shadow and ring sit on the ground in world space
      const rs = (e.radius || 0.8) * s * 2.2;
      e.shadow.visible = vis;
      placeFlat(e.shadow, e.x, e.y, gy + 0.06 + camDist * 0.0006, rs * 1.1, this.heightFn);
      const isPlayer = p.kind === 'player', isHover = this.hoverId === e.id;
      e.ring.visible = vis && (isPlayer || isHover || (p.hostile && camDist < 600));
      if (e.ring.visible) {
        const col = isHover ? [0.85, 0.78, 0.62] : isPlayer ? [0.75, 0.52, 0.16] : [0.55, 0.09, 0.05];
        e.ringMat.uniforms.uColor.value.setRGB(col[0], col[1], col[2]);
        e.ringMat.uniforms.uOpacity.value = isHover ? 1 : isPlayer ? 0.95 : 0.55;
        e.ringMat.uniforms.uRadius.value = 0.82; e.ringMat.uniforms.uWidthR.value = isPlayer ? 0.11 : 0.08;
        e.ringMat.uniforms.uTimeR.value += dt;
        placeFlat(e.ring, e.x, e.y, gy + 0.1 + camDist * 0.0008, rs * 1.15, this.heightFn);
      }
    }
  }
  pickables() {
    const out = [];
    for (const e of this.entries.values()) {
      if (e.data.hidden) continue;
      const r = Math.max(0.9, (e.radius || 0.8) * this.scale * 1.15);
      out.push({ id: e.data.id, kind: e.data.kind, x: e.x, y: e.group.position.y + 0.35 * this.scale, z: e.y, r, type: 'party', hostile: !!e.data.hostile });
    }
    return out;
  }
  get(id) { const e = this.entries.get(String(id)); return e ? { x: e.x, y: e.y, z: e.group.position.y } : null; }
  setHover(id) {
    if (this.hoverId === id) return;
    const o = this.entries.get(String(this.hoverId)); if (o && o.mat) o.mat.uniforms.uHighlight.value.setRGB(0, 0, 0);
    this.hoverId = id == null ? null : String(id);
    const e = this.entries.get(String(id)); if (e && e.mat) e.mat.uniforms.uHighlight.value.setRGB(0.07, 0.06, 0.04);
  }
  _dispose(e) {
    if (e.mesh) releasePartyGeometry(e.geo);
    if (e.banner) { e.banner.geometry?.dispose(); e.banner = null; }
    if (e.mat) e.mat.dispose();
    if (e.bannerMat) e.bannerMat.dispose();
    e.ringMat.dispose();
    this.group.remove(e.group); this.group.remove(e.shadow); this.group.remove(e.ring);
  }
  dispose() {
    for (const e of this.entries.values()) this._dispose(e);
    this.entries.clear();
    this.quad.dispose(); this.shadowMat.dispose();
    this.scene.remove(this.group);
  }
}
const _Z = new THREE.Vector3(0, 0, 1), _N = new THREE.Vector3();
function placeFlat(obj, x, z, y, size, hf) {
  obj.position.set(x, y, z);
  if (hf) {
    const e = Math.max(0.5, size * 0.3);
    _N.set(-(hf(x + e, z) - hf(x - e, z)) / (2 * e), 1, -(hf(x, z + e) - hf(x, z - e)) / (2 * e)).normalize();
    obj.quaternion.setFromUnitVectors(_Z, _N);
  } else obj.rotation.set(-Math.PI / 2, 0, 0);
  obj.scale.setScalar(size);
}
