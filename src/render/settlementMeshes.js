// Procedural settlements built from primitives, per culture.
// buildSettlementArrays() is pure (Node-testable): it returns merged vertex arrays plus
// particle emitters (chimney smoke, fires, torch glows) and banner anchors in local space.

import { SUN_LAYER } from './sunShadows.js';
import { well, haystack, tent, campfire, trebuchet, siegeTower, earthwork, landmark } from './mapCraft.js';
import * as THREE from '../vendor/three.module.js';
import { RNG, hashStr, hash } from '../core/rng.js';
import { CULTURES } from '../data/cultures.js';
import { MeshBuilder, hexToLinear, mulColor, mixColor, arraysToGeometry } from './meshBuilder.js';
import { ATLAS, bannerTextureFromCanvas, bannerTextureFromColor } from './textures.js';
import { createObjectMaterial, createBannerMaterial } from './shaders.js';
import { HEIGHT_SCALE } from './terrain.js';
import {
  frontage, gableArt, flue, shade, feltwork, roundhouse, rampart, bastion,
  stronghold, gatehouse, portcullis, sanctuary, millhouse, orchard, bazaar, annex,
} from './settlementArt.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const TAU = Math.PI * 2;
const L = (h) => hexToLinear(h);

export function settlementRadius(kind, size = 0.5) {
  size = clamp(size ?? 0.5, 0, 1);
  if (kind === 'town') return 7 + size * 6;
  if (kind === 'castle') return 4 + size * 2.5;
  if (kind === 'village') return 4.5 + size * 3;
  return 3; // hideout
}

// Culture -> architectural vocabulary.
export const STYLES = {
  steppe:   { house: 'yurt', wall: 'palisade', tower: 'woodbox', keep: 'greatyurt', temple: 'greatyurt', roof: 'felt', wallMat: 'wood', dome: '#c9a14a', mill: false },
  north:    { house: 'longhall', wall: 'palisade', tower: 'woodbox', keep: 'woodtower', temple: 'stave', roof: 'turf', wallMat: 'logs', dome: null, mill: true },
  west:     { house: 'gable', wall: 'stone', tower: 'round', keep: 'donjon', temple: 'spire', roof: 'slate', wallMat: 'timber', dome: null, mill: true },
  desert:   { house: 'flat', wall: 'mud', tower: 'square', keep: 'citadel', temple: 'domed', roof: 'flat', wallMat: 'mud', dome: '#e9e2d0', mill: false },
  empire:   { house: 'hip', wall: 'ashlar', tower: 'square', keep: 'palace', temple: 'basilica', roof: 'tile', wallMat: 'plaster', dome: '#c9a14a', mill: true },
  forest:   { house: 'gable', wall: 'palisade', tower: 'woodbox', keep: 'woodtower', temple: 'onion', roof: 'thatch', wallMat: 'logs', dome: '#5f9a86', mill: true },
  highland: { house: 'round', wall: 'stone', tower: 'round', keep: 'roundkeep', temple: 'roundkeep', roof: 'thatch', wallMat: 'stone', dome: null, mill: true },
};

function palette(culture, rng) {
  const c = CULTURES[culture] || CULTURES.west;
  const stone = L(c.stone), wood = L(c.wood);
  const roofs = {
    slate: [L('#566069'), L('#4b535c'), L('#5f6872')],
    tile: [L('#a8552f'), L('#b8643a'), L('#93492a'), L('#c27448')],
    thatch: [L('#b49a5e'), L('#a88c52'), L('#c2a96a')],
    felt: [L('#e8dfcb'), L('#ddd2b8'), L('#efe7d6')],
    turf: [L('#5d7a3c'), L('#6b8444'), L('#51703a')],
    flat: [L('#d8c39a'), L('#cdb68a'), L('#e1cfaa')],
  };
  return {
    stone, wood, culture: c,
    plaster: L('#e6dcc4'), mud: L('#cfae80'), dark: L('#2a2018'), window: L('#3a2a1a'),
    roofs, accent: c.colors.map(L),
    cobble: L('#9a9184'), dirt: L('#8a7458'), earth: L('#6f6a45'), turfTop: L('#62763e'),
  };
}

// ----------------------------------------------------------------- house primitives
// All house builders draw at local origin, facing +Z, base at y=0, with `below` metres of foundation.
function windowsOn(b, P, w, h, d, count = 2) {
  b.setRect(null).setColor(P.window).setAnim(1, -1, 0, 0);
  for (let k = 0; k < count; k++) {
    const x = (count === 1 ? 0 : (k / (count - 1) - 0.5) * w * 0.55);
    b.box(x, h * 0.45, d / 2 + 0.005, 0.16, 0.2, 0.04);
  }
  b.setAnim(0, -1, 0, 0);
}
function timberFront(b,P,w,h,d) {
  b.setRect(ATLAS.timber).setColor(mulColor(P.wood,.68));
  b.box(0,h-.08,0,w+.07,.105,d+.07);
  for (const side of [-1,1]) {
    b.box(w*.48*side,0,d*.5,.065,h,.05);
    b.box(w*.48*side,0,-d*.5,.065,h,.05);
  }
  b.setRect(ATLAS.ashlar).setColor(P.stone);
  b.box(0,-.08,0,w+.06,.22,d+.06,1.3);
}

function door(b, P, h, d) { b.setRect(ATLAS.wood).setColor(mulColor(P.wood, 0.7)); b.box(0, 0, d / 2 + 0.01, 0.24, Math.min(0.42, h * 0.7), 0.04, 2); }

function wallMat(P, matName) {
  switch (matName) {
    case 'timber': return [ATLAS.timber, P.plaster];
    case 'plaster': return [ATLAS.plaster, P.plaster];
    case 'logs': return [ATLAS.logs, P.wood];
    case 'wood': return [ATLAS.wood, P.wood];
    case 'mud': return [ATLAS.mud, P.mud];
    case 'stone': return [ATLAS.stone, P.stone];
    case 'ashlar': return [ATLAS.ashlar, P.stone];
    default: return [ATLAS.plaster, P.plaster];
  }
}
function roofRect(roof) { return { slate: ATLAS.slate, tile: ATLAS.tile, thatch: ATLAS.thatch, felt: ATLAS.felt, turf: ATLAS.turf, flat: ATLAS.mud }[roof] || ATLAS.tile; }

const HOUSES = {
  gable(b, P, S, rng, w, d, below, out) {
    const h = 0.65 + rng.next() * 0.35;
    const [wr, wc] = wallMat(P, S.wallMat === 'stone' ? 'stone' : S.wallMat);
    b.setRect(wr).setColor(mulColor(wc, 0.9 + rng.next() * 0.15)); b.box(0, -below, 0, w, h + below, d, 1.2);
    const rc = rng.pick(P.roofs[S.roof] || P.roofs.tile);
    b.setRect(roofRect(S.roof)).setColor(rc);
    const steep = S.roof === 'thatch' ? 0.85 : 0.62;
    b.gable(0, h, 0, w, d, d * steep, S.roof === 'thatch' ? 0.18 : 0.12, 1.4);
    timberFront(b,P,w,h,d);
    frontage(b,P,S,w,h,d,out);
    gableArt(b,P,w,d,h,d*steep,S.roof==='thatch' ? .18 : .12);
    if (rng.chance(.55)) {
      const cx=w*.28, height=d*steep*.9+.135;
      if (P.craft) flue(b,P,cx,h,d*.12,height);
      else b.setRect(ATLAS.stone).setColor(P.stone).box(cx,h,d*.12,.16,height,.16,2);
      out.smoke(cx,h+height+.03,d*.12);
    }
    return h + d * steep;
  },
  hip(b, P, S, rng, w, d, below, out) {
    const h = 0.7 + rng.next() * 0.5;
    b.setRect(ATLAS.plaster).setColor(mixColor(P.plaster, L('#e8c9a0'), rng.next() * 0.6)); b.box(0, -below, 0, w, h + below, d, 1.2);
    b.setRect(ATLAS.tile).setColor(rng.pick(P.roofs.tile)); b.hip(0, h, 0, w, d, d * 0.38, 0.14, 1.5);
    timberFront(b,P,w,h,d);
    frontage(b,P,S,w,h,d,out);
    if (rng.chance(.3)) {
      const height=d*.3+.13;
      if (P.craft) flue(b,P,w*.25,h,0,height);
      out.smoke(w*.25,h+height,0);
    }
    return h + d * 0.38;
  },
  flat(b, P, S, rng, w, d, below, out) {
    const h = 0.6 + rng.next() * 0.55;
    const c = mixColor(P.mud, L('#e9dcc0'), rng.next() * 0.7);
    b.setRect(ATLAS.mud).setColor(c); b.box(0, -below, 0, w, h + below, d, 1.2);
    b.setColor(mulColor(c, 0.92)); // parapet
    b.box(0, h, d / 2 - 0.04, w, 0.1, 0.08, 2); b.box(0, h, -d / 2 + 0.04, w, 0.1, 0.08, 2);
    b.box(w / 2 - 0.04, h, 0, 0.08, 0.1, d, 2); b.box(-w / 2 + 0.04, h, 0, 0.08, 0.1, d, 2);
    let top = h + 0.1;
    if (rng.chance(0.35)) { b.box(-w * 0.2, h, -d * 0.15, w * 0.5, 0.45, d * 0.5, 1.2); top = h + 0.45; }
    else if (rng.chance(0.2)) { b.setRect(ATLAS.plaster).setColor(L(rng.pick(['#e9e2d0', '#5a8aa8', '#d8c39a']))); b.dome(0, h, 0, Math.min(w, d) * 0.3, 8, 3, 1.5); top = h + Math.min(w, d) * 0.3; }
    frontage(b,P,S,w,h,d,out);
    if (rng.chance(.3)) {
      const dye=rng.pick(P.accent);
      if (P.craft) shade(b,P,0,h*.85,d/2,w*.68,.32,dye);
      else b.setRect(ATLAS.cloth).setColor(dye).box(0,h*.78,d/2+.16,w*.68,.04,.32,2);
    }
    if (rng.chance(.15)) {
      if (P.craft) flue(b,P,w*.29,h,0,top-h+.16);
      out.smoke(w*.29,top+.16,0);
    }
    return top;
  },
  yurt(b, P, S, rng, w, d, below, out) {
    const r = 0.42 + w * 0.22, h = 0.42;
    const felt = rng.pick(P.roofs.felt);
    b.setRect(ATLAS.felt).setColor(mulColor(felt,.89+w*.08)); b.cylinder(0, -below, 0, r, r, h + below, 10, false, false, 1.5);
    b.setColor(mulColor(felt, 0.94)); b.cone(0, h, 0, r * 1.04, r * 0.62, 10, 1.5);
    b.setRect(null).setColor(rng.pick(P.accent)); b.cylinder(0, h * 0.62, 0, r * 1.01, r * 1.01, 0.07, 10, false);
    b.setColor(P.accent[1]); b.cylinder(0,h*.13,0,r*1.016,r*1.016,.047,10,false);
    // Roof cords lie on the felt. A woven door flap faces the street.
    b.setColor(mulColor(P.wood,.7));
    for (let i=0; i<10; i++) {
      b.push().rotateY(i*TAU/10);
      b.tri([r*1.05,h,-.012],[.08,h+r*.59,0],[r*1.05,h,.012]);
      b.pop();
    }
    b.setColor(mulColor(P.wood, 0.8)); b.cylinder(0, h + r * 0.55, 0, 0.1, 0.1, 0.08, 6, true);
    b.setRect(ATLAS.wood).setColor(rng.pick(P.accent)); b.box(0, 0, r - 0.02, 0.22, 0.32, 0.06, 2);
    b.setRect(ATLAS.cloth).setColor(P.accent[1]).box(0,.27,r+.03,.29,.07,.065);
    b.setRect(null).setColor(P.window).setAnim(1).box(0,.05,r+.014,.14,.23,.025).setAnim();
    if (P.craft) feltwork(b,P,r,h,r*.62,10,P.accent[out.shape%P.accent.length]);
    out.smoke(0, h + r * 0.62, 0);
    return h + r * 0.62;
  },
  longhall(b, P, S, rng, w, d, below, out) {
    w = w * 1.6; d = d * 0.95;
    const h = 0.45;
    b.setRect(ATLAS.logs).setColor(mulColor(P.wood, 0.95 + rng.next() * 0.1)); b.box(0, -below, 0, w, h + below, d, 1.3);
    b.setRect(ATLAS.turf).setColor(rng.pick(P.roofs.turf)); b.gable(0, h, 0, w, d, d * 0.8, 0.22, 1.2);
    b.setRect(ATLAS.wood).setColor(mulColor(P.wood, 0.7));
    b.push().translate(w / 2 + 0.12, h + d * 0.62, 0).rotateZ(-0.5); b.box(0, 0, 0, 0.06, 0.32, 0.06); b.pop();
    b.push().translate(-w / 2 - 0.12, h + d * 0.62, 0).rotateZ(0.5); b.box(0, 0, 0, 0.06, 0.32, 0.06); b.pop();
    frontage(b,P,S,w,h,d,out);
    gableArt(b,P,w,d,h,d*.8,.22);
    out.smoke(0, h + d * 0.8, 0);
    return h + d * 0.8;
  },
  round(b, P, S, rng, w, d, below, out) {
    const r = 0.45 + w * 0.2, h = 0.5;
    b.setRect(ATLAS.stone).setColor(mulColor(P.stone, 0.9 + rng.next() * 0.2)); b.cylinder(0, -below, 0, r, r, h + below, 9, false, false, 1.4);
    b.setRect(ATLAS.thatch).setColor(rng.pick(P.roofs.thatch)); b.cone(0, h - 0.04, 0, r * 1.2, r * 1.25, 9, 1.4);
    b.setRect(ATLAS.timber).setColor(P.wood).cylinder(0,h-.1,0,r*1.09,r*1.09,.085,9,false);
    if (P.craft) roundhouse(b,P,r,h);
    else {
      door(b,P,h,r*2-.05);
      b.setRect(null).setColor(P.window).setAnim(1).box(r*.72,h*.32,r*.68,.14,.18,.07).setAnim();
    }
    out.smoke(0, h + r * 1.2, 0);
    return h + r * 1.25;
  },
};

// ----------------------------------------------------------------- big structures
function crenels(b, x0, z0, x1, z1, y, th, step = 0.42, mh = 0.22) {
  const len = Math.hypot(x1 - x0, z1 - z0); const n = Math.max(1, Math.floor(len / step));
  const ang = Math.atan2(z1 - z0, x1 - x0);
  for (let i = 0; i < n; i += 1) {
    if (i % 2) continue;
    const t = (i + 0.5) / n;
    b.push().translate(x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t).rotateY(-ang);
    b.box(0, 0, 0, len / n * 0.95, mh, th, 2); b.pop();
  }
}
function wallSegment(b, P, S, x0, z0, x1, z1, gy0, gy1, h, below) {
  const len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(z1 - z0, x1 - x0);
  const base = Math.min(gy0, gy1) - below, top = Math.max(gy0, gy1) + h;
  const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
  if (S.wall === 'palisade') {
    b.setRect(ATLAS.logs).setColor(mulColor(P.wood, 0.85));
    b.push().translate(mx, 0, mz).rotateY(-ang); b.box(0, base, 0, len, top - base - 0.25, 0.32, 1.6);
    // sharpened stakes: sawtooth on top
    const n = Math.max(2, Math.round(len / 0.32));
    for (let i = 0; i < n; i++) {
      const xa = -len / 2 + (i / n) * len, xb = xa + len / n, xm = (xa + xb) / 2, yt = top - 0.25;
      b.tri([xa, yt, 0.16], [xb, yt, 0.16], [xm, yt + 0.32, 0]); b.tri([xb, yt, -0.16], [xa, yt, -0.16], [xm, yt + 0.32, 0]);
      if (P.craft) {
        b.tri([xb,yt,.16],[xb,yt,-.16],[xm,yt+.32,0]);
        b.tri([xa,yt,-.16],[xa,yt,.16],[xm,yt+.32,0]);
      }
    }
    if (P.craft) rampart(b,P,S,P.wood,len,base,top,h);
    b.pop();
    // earthen bank
    b.setRect(ATLAS.turf).setColor(P.earth); b.push().translate(mx, 0, mz).rotateY(-ang); b.box(0, base, 0.0, len, (Math.min(gy0, gy1) - base) + 0.3, 0.9, 1); b.pop();
    return;
  }
  const [r, c] = S.wall === 'mud' ? [ATLAS.mud, P.mud] : S.wall === 'ashlar' ? [ATLAS.ashlar, mixColor(P.stone, L('#e2d6bd'), 0.4)] : [ATLAS.stone, P.stone];
  b.setRect(r).setColor(c);
  b.push().translate(mx, 0, mz).rotateY(-ang);
  b.box(0, base, 0, len, top - base, 0.5, 0.9);
  if (P.craft) rampart(b,P,S,c,len,base,top,h);
  b.setRect(r).box(0, top, -.2, len, .04, .1, 2);
  b.pop();
  const dx=Math.sin(ang)*.2, dz=-Math.cos(ang)*.2;
  crenels(b,x0+dx,z0+dz,x1+dx,z1+dz,top,.12);
}
function tower(b, P, S, x, z, gy, h, r, below, out, roofed = true) {
  const base = gy - below;
  if (P.craft) {
    b.push().translate(x,gy,z);
    bastion(b,P,S,r,h);
    b.pop();
  }
  if (S.tower === 'woodbox') {
    b.setRect(ATLAS.logs).setColor(mulColor(P.wood, 0.9)); b.box(x, base, z, r * 1.6, h + below, r * 1.6, 1.4);
    b.setRect(ATLAS.wood).setColor(mulColor(P.wood,.62));
    for (const y of [.22,h*.65,h-.33]) b.box(x,gy+y,z,r*1.74,.12,r*1.74);
    for (let k=0;k<4;k++) {
      b.push().translate(x,gy,z).rotateY(k*TAU/4);
      b.setRect(null).setColor(P.dark).setAnim(1).box(0,h*.7,r*.81,r*.49,.31,.06).setAnim();
      b.setRect(ATLAS.timber).setColor(P.wood).box(-r*.78,0,r*.78,.13,h,.13);
      b.pop();
    }
    b.setRect(ATLAS.wood).setColor(mulColor(P.wood, 0.75)); b.box(x, gy + h, z, r * 1.9, 0.12, r * 1.9, 1.5);
    b.setRect(roofRect(S.roof === 'felt' ? 'thatch' : S.roof)).setColor(P.roofs[S.roof === 'felt' ? 'thatch' : S.roof][0]);
    b.hip(x, gy + h + 0.4, z, r * 2.0, r * 2.0, r * 1.2, 0.05, 1.5);
    b.setRect(ATLAS.wood).setColor(mulColor(P.wood, 0.6));
    for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.box(x + dx * r * 0.85, gy + h + 0.1, z + dz * r * 0.85, 0.08, 0.32, 0.08);
    out.glow(x, gy + h + 0.4, z, 0.9);
    return gy + h + 0.4 + r * 1.2;
  }
  const [rr, cc] = S.wall === 'mud' ? [ATLAS.mud, P.mud] : S.wall === 'ashlar' ? [ATLAS.ashlar, mixColor(P.stone, L('#e2d6bd'), 0.4)] : [ATLAS.stone, P.stone];
  b.setRect(rr).setColor(cc);
  if (S.tower === 'square') {
    b.box(x, base, z, r * 1.8, h + below, r * 1.8, 0.9);
    crenels(b, x - r * 0.9, z - r * 0.9, x + r * 0.9, z - r * 0.9, gy + h, 0.12, 0.3);
    crenels(b, x - r * 0.9, z + r * 0.9, x + r * 0.9, z + r * 0.9, gy + h, 0.12, 0.3);
    crenels(b, x - r * 0.9, z - r * 0.9, x - r * 0.9, z + r * 0.9, gy + h, 0.12, 0.3);
    crenels(b, x + r * 0.9, z - r * 0.9, x + r * 0.9, z + r * 0.9, gy + h, 0.12, 0.3);
    out.glow(x, gy + h + 0.3, z, 0.9);
    return gy + h + 0.25;
  }
  b.cylinder(x, base, z, r * 1.05, r, h + below, 10, true, false, 0.9);
  b.cylinder(x, gy + h - 0.05, z, r * 1.12, r * 1.12, 0.22, 10, true, false, 1);
  b.setRect(ATLAS.ashlar).setColor(mulColor(cc,.78));
  b.cylinder(x,gy-.28,z,r*1.22,r*1.04,.84,10);
  b.cylinder(x,gy+h*.55,z,r*1.09,r*1.06,.13,10);
  if (!P.craft) for (let i=0;i<6;i++) {
    b.push().translate(x,gy,z).rotateY(i*TAU/6);
    b.setRect(null).setColor(P.dark).setAnim(1).box(0,h*.71,r,.105,.37,r*.13).setAnim();
    b.pop();
  }
  if (roofed) {
    b.setRect(roofRect(S.roof === 'thatch' ? 'slate' : S.roof)).setColor(S.roof === 'thatch' ? P.roofs.slate[0] : (P.roofs[S.roof] || P.roofs.slate)[0]);
    b.cone(x, gy + h + 0.17, z, r * 1.22, r * 2.2, 10, 1.5);
    b.setRect(ATLAS.copper).setColor(L('#bb964a')).cylinder(x,gy+h+.1+r*2.16,z,.073,.024,.27,6);
  }
  out.glow(x, gy + h + 0.2, z, 0.9);
  return gy + h + (roofed ? r * 2.4 : 0.3);
}

function keep(b, P, S, rng, x, z, gy, scale, below, out) {
  const s = scale;
  let top = gy, bx = x, bz = z;
  switch (S.keep) {
    case 'donjon': {
      b.setRect(ATLAS.ashlar).setColor(P.stone); b.box(x, gy - below, z, 2.2 * s, 4.2 * s + below, 2.2 * s, 0.8);
      b.box(x, gy + 4.2 * s, z, 2.35 * s, 0.12, 2.35 * s, 1);
      const e = 1.15 * s;
      crenels(b, x - e, z - e, x + e, z - e, gy + 4.32 * s, 0.14, 0.36); crenels(b, x - e, z + e, x + e, z + e, gy + 4.32 * s, 0.14, 0.36);
      crenels(b, x - e, z - e, x - e, z + e, gy + 4.32 * s, 0.14, 0.36); crenels(b, x + e, z - e, x + e, z + e, gy + 4.32 * s, 0.14, 0.36);
      for (const [dx, dz] of [[1, 1], [-1, -1]]) {
        b.setRect(ATLAS.stone).setColor(P.stone); b.cylinder(x + dx * e, gy + 3.2 * s, z + dz * e, 0.34 * s, 0.34 * s, 1.8 * s, 8, true);
        b.setRect(ATLAS.slate).setColor(P.roofs.slate[0]); b.cone(x + dx * e, gy + 5.0 * s, z + dz * e, 0.42 * s, 1.0 * s, 8, 1.5);
      }
      if (!P.craft) {
        b.setRect(null).setColor(P.window).setAnim(1);
        b.box(x,gy+2.6*s,z+1.11*s,.22,.34,.04).box(x+1.11*s,gy+3.1*s,z,.04,.34,.22).setAnim();
      }
      top = gy + 4.32 * s; break;
    }
    case 'palace': {
      b.setRect(ATLAS.plaster).setColor(mixColor(P.plaster, L('#efe2c6'), 0.5)); b.box(x, gy - below, z, 3.2 * s, 1.9 * s + below, 2.4 * s, 1);
      b.setRect(ATLAS.tile).setColor(P.roofs.tile[0]); b.hip(x, gy + 1.9 * s, z, 3.2 * s, 2.4 * s, 0.9 * s, 0.18, 1.5);
      b.setRect(ATLAS.ashlar).setColor(P.stone); b.box(x + 1.0 * s, gy - below, z - 0.5 * s, 1.1 * s, 3.4 * s + below, 1.1 * s, 0.9);
      b.setRect(ATLAS.tile).setColor(P.roofs.tile[2]); b.hip(x + 1.0 * s, gy + 3.4 * s, z - 0.5 * s, 1.1 * s, 1.1 * s, 0.7 * s, 0.1, 1.5);
      b.setRect(null).setColor(L('#e6dcc4'));
      for (const k of [-2,-1,1,2]) b.cylinder(x+k*.55*s,gy,z+1.3*s,.07,.07,1.4*s,6,true);
      b.setRect(ATLAS.tile).setColor(P.roofs.tile[1]); b.box(x, gy + 1.4 * s, z + 1.3 * s, 2.8 * s, 0.1, 0.5 * s, 1.5);
      b.push().translate(x,gy,z);
      if (!P.craft) {
        windowsOn(b,P,3*s,1.9*s,2.4*s,4);
        door(b,P,1.9*s,2.4*s);
      }
      b.pop();
      bx = x + 1.0 * s; bz = z - 0.5 * s; top = gy + 4.1 * s; break;
    }
    case 'citadel': {
      b.setRect(ATLAS.mud).setColor(P.mud); b.box(x, gy - below, z, 2.6 * s, 3.0 * s + below, 2.6 * s, 0.9);
      const e = 1.3 * s;
      crenels(b, x - e, z - e, x + e, z - e, gy + 3.0 * s, 0.14, 0.36); crenels(b, x - e, z + e, x + e, z + e, gy + 3.0 * s, 0.14, 0.36);
      crenels(b, x - e, z - e, x - e, z + e, gy + 3.0 * s, 0.14, 0.36); crenels(b, x + e, z - e, x + e, z + e, gy + 3.0 * s, 0.14, 0.36);
      b.setRect(ATLAS.copper).setColor(L(S.dome || '#e9e2d0')); b.cylinder(x, gy + 3.0 * s, z, 0.8 * s, 0.8 * s, 0.4 * s, 12, false); b.dome(x, gy + 3.4 * s, z, 0.8 * s, 12, 4, 1.5, 1.15);
      if (!P.craft) b.setRect(null).setColor(P.window).setAnim(1).box(x,gy+2*s,z+1.31*s,.2,.4,.04).setAnim();
      top = gy + 4.32 * s; break;
    }
    case 'woodtower': {
      b.setRect(ATLAS.logs).setColor(P.wood); b.box(x, gy - below, z, 2.8 * s, 1.1 * s + below, 1.6 * s, 1.3);
      b.setRect(roofRect(S.roof)).setColor(P.roofs[S.roof][0]); b.gable(x, gy + 1.1 * s, z, 2.8 * s, 1.6 * s, 1.1 * s, 0.2, 1.3);
      b.setRect(ATLAS.logs).setColor(mulColor(P.wood, 0.9)); b.box(x + 0.9 * s, gy - below, z + 0.9 * s, 1.0 * s, 3.4 * s + below, 1.0 * s, 1.3);
      b.setRect(ATLAS.wood).setColor(mulColor(P.wood, 0.7)); b.box(x + 0.9 * s, gy + 3.4 * s, z + 0.9 * s, 1.3 * s, 0.12, 1.3 * s, 1.5);
      for (const dx of [-1,1]) for (const dz of [-1,1])
        b.box(x+(.9+dx*.564)*s,gy+3.41*s,z+(.9+dz*.564)*s,.086*s,.46*s,.086*s);
      b.setRect(roofRect(S.roof)).setColor(P.roofs[S.roof][1]); b.hip(x + 0.9 * s, gy + 3.85 * s, z + 0.9 * s, 1.35 * s, 1.35 * s, 0.9 * s, 0.05, 1.3);
      out.glow(x + 0.9 * s, gy + 3.6 * s, z + 0.9 * s, 1);
      bx = x + 0.9 * s; bz = z + 0.9 * s; top = gy + 4.75 * s; break;
    }
    case 'greatyurt': {
      const r = 1.5 * s;
      b.setRect(ATLAS.felt).setColor(L('#efe7d6')); b.cylinder(x, gy - below, z, r, r, 0.9 * s + below, 14, false, false, 1.2);
      b.setColor(L('#e2d6bd')); b.cone(x, gy + 0.9 * s, z, r * 1.05, r * 0.7, 14, 1.2);
      b.setRect(null).setColor(P.accent[0]); b.cylinder(x, gy + 0.55 * s, z, r * 1.01, r * 1.01, 0.14, 14, false);
      b.setColor(P.accent[1]); b.cylinder(x, gy + 0.25 * s, z, r * 1.01, r * 1.01, 0.08, 14, false);
      b.setRect(ATLAS.copper).setColor(L(S.dome || '#c9a14a')); b.dome(x, gy + 0.9 * s + r * 0.68, z, 0.28 * s, 8, 3, 1);
      // Timber frame with a shaded lookout and lashed cross braces.
      b.push().translate(x+2*s,gy,z-.6*s);
      b.setRect(ATLAS.wood).setColor(P.wood);
      for (const ax of [-1,1]) for (const az of [-1,1]) b.box(ax*.348*s,-below,az*.348*s,.106*s,3.32*s+below,.106*s);
      for (const y of [.13,1.43,2.76]) b.box(0,y*s,0,.87*s,.13*s,.87*s);
      b.box(0,2.7*s,0,1.05*s,.11*s,1.05*s);
      b.setColor(mulColor(P.wood,.72));
      for(let k=0;k<4;k++) {
        b.push().rotateY(k*Math.PI/2);
        for(const h of [.8,2.13]) for(const dir of [-1,1]) {
          b.push().translate(0,h*s,(.37+dir*.023)*s).rotateZ(dir*.49);
          b.box(0,-.71*s,0,.061*s,1.42*s,.055*s);
          b.pop();
        }
        b.box(0,2.83*s,.45*s,1*s,.18*s,.064*s);
        b.pop();
      }
      b.setRect(null).setColor(P.accent[0]).box(0,3.21*s,0,1.03*s,.09*s,1.03*s);
      b.pop();
      b.setRect(ATLAS.wood).setColor(P.wood).box(x,gy,z+1.48*s,.57*s,.84*s,.11*s);
      b.setRect(null).setColor(L('#291811')).box(x,gy,z+1.54*s,.42*s,.76*s,.025*s);
      b.setRect(ATLAS.felt).setColor(P.accent[0]).box(x,gy+.8*s,z+1.66*s,.77*s,.055*s,.47*s);
      out.glow(x,gy+.62*s,z+1.65*s,.88);
      b.setRect(ATLAS.felt).setColor(L('#d8c9a8')); b.cone(x + 2.0 * s, gy + 3.3 * s, z - 0.6 * s, 0.7 * s, 0.6 * s, 6, 1);
      out.smoke(x, gy + 0.9 * s + r * 0.7, z);
      bx = x + 2.0 * s; bz = z - 0.6 * s; top = gy + 3.9 * s; break;
    }
    case 'roundkeep': default: {
      const r = 1.2 * s;
      b.setRect(ATLAS.stone).setColor(P.stone); b.cylinder(x, gy - below, z, r * 1.08, r, 3.8 * s + below, 12, true, false, 0.8);
      b.cylinder(x, gy + 3.7 * s, z, r * 1.15, r * 1.15, 0.3, 12, true, false, 1);
      for (let k = 0; k < 12; k += 2) { const a = k / 12 * TAU; b.box(x + Math.cos(a) * r * 1.05, gy + 4.0 * s, z + Math.sin(a) * r * 1.05, 0.3, 0.24, 0.3); }
      b.setRect(ATLAS.thatch).setColor(P.roofs.thatch[0]); b.box(x - 1.6 * s, gy - below, z + 0.4 * s, 1.6 * s, 0.8 * s + below, 1.1 * s, 1.3);
      b.gable(x - 1.6 * s, gy + 0.8 * s, z + 0.4 * s, 1.6 * s, 1.1 * s, 0.8 * s, 0.15, 1.3);
      if (!P.craft) b.setRect(null).setColor(P.window).setAnim(1).box(x,gy+2.4*s,z+r,.2,.3,.06).setAnim();
      top = gy + 4.0 * s; break;
    }
  }
  if (P.craft) {
    b.push().translate(x,gy,z).scale(s);
    stronghold(b,P,S);
    b.pop();
  }
  return { top, bx, bz };
}

function temple(b, P, S, rng, x, z, gy, s, below, ang, out) {
  b.push().translate(x, 0, z).rotateY(ang);
  let top = gy;
  switch (S.temple) {
    case 'spire': {
      b.setRect(ATLAS.ashlar).setColor(mixColor(P.stone, L('#d9cfb8'), 0.4)); b.box(0, gy - below, 0, 3.0 * s, 1.5 * s + below, 1.4 * s, 1);
      b.setRect(ATLAS.slate).setColor(P.roofs.slate[1]); b.gable(0, gy + 1.5 * s, 0, 3.0 * s, 1.4 * s, 1.0 * s, 0.1, 1.5);
      b.setRect(ATLAS.ashlar).setColor(P.stone); b.box(-1.8 * s, gy - below, 0, 1.0 * s, 3.0 * s + below, 1.0 * s, 1);
      b.setRect(ATLAS.slate).setColor(P.roofs.slate[0]); b.hip(-1.8 * s, gy + 3.0 * s, 0, 1.0 * s, 1.0 * s, 2.2 * s, 0.06, 2);
      b.setRect(null).setColor(L('#c9a14a')); b.box(-1.8 * s, gy + 5.2 * s, 0, 0.05, 0.4, 0.05);
      if (!P.craft) b.setColor(P.window).setAnim(1).box(1.51*s,gy+.8*s,0,.04,.6,.4).setAnim();
      top = gy + 5.6 * s; break;
    }
    case 'basilica': case 'domed': {
      const desert = S.temple === 'domed';
      b.setRect(desert ? ATLAS.mud : ATLAS.ashlar).setColor(desert ? mixColor(P.mud, L('#efe6d2'), 0.5) : mixColor(P.stone, L('#efe6d2'), 0.4));
      b.box(0, gy - below, 0, 2.6 * s, 1.5 * s + below, 2.6 * s, 1);
      b.cylinder(0, gy + 1.5 * s, 0, 1.0 * s, 1.0 * s, 0.45 * s, 14, false, false, 1);
      b.setRect(ATLAS.copper).setColor(L(S.dome || '#c9a14a')); b.dome(0, gy + 1.95 * s, 0, 1.02 * s, 14, 5, 1.2, desert ? 1.15 : 0.95);
      b.setRect(null).setColor(L('#e0bd6a')); b.cylinder(0, gy + 1.95 * s + 1.0 * s, 0, 0.04, 0.0, 0.4, 4, false);
      if (desert) {
        b.setRect(ATLAS.mud).setColor(L('#e9e2d0')); b.cylinder(1.6 * s, gy - below, 1.6 * s, 0.3 * s, 0.24 * s, 4.4 * s + below, 8, true, false, 1);
        b.cylinder(1.6 * s, gy + 3.6 * s, 1.6 * s, 0.36 * s, 0.36 * s, 0.14, 8, true);
        b.setRect(ATLAS.copper).setColor(L(S.dome || '#e9e2d0')); b.dome(1.6 * s, gy + 4.4 * s, 1.6 * s, 0.24 * s, 8, 3, 1, 1.4);
        out.glow(1.6 * s, gy + 3.8 * s, 1.6 * s, 1);
      } else {
        b.setRect(ATLAS.tile).setColor(P.roofs.tile[0]);
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { b.box(dx * 1.45 * s, gy - below, dz * 1.45 * s, dx ? 0.4 * s : 1.4 * s, 1.0 * s + below, dz ? 0.4 * s : 1.4 * s, 1); }
      }
      if (!P.craft) b.setRect(null).setColor(P.window).setAnim(1).box(0,gy+.6*s,1.31*s,.4,.6,.04).setAnim();
      top = gy + 3.4 * s; break;
    }
    case 'onion': {
      b.setRect(ATLAS.logs).setColor(P.wood); b.box(0, gy - below, 0, 2.2 * s, 1.4 * s + below, 1.4 * s, 1.3);
      b.setRect(ATLAS.wood).setColor(mulColor(P.wood, 0.8)); b.gable(0, gy + 1.4 * s, 0, 2.2 * s, 1.4 * s, 0.8 * s, 0.1, 1.5);
      b.setRect(ATLAS.logs).setColor(P.wood); b.box(-0.6 * s, gy + 1.4 * s, 0, 0.7 * s, 1.4 * s, 0.7 * s, 1.3);
      const onion = (ox, oy, r) => { b.setRect(ATLAS.copper).setColor(L(S.dome || '#5f9a86')); b.lathe(ox, oy, 0, [[r * 0.6, 0], [r, r * 0.6], [r * 0.85, r * 1.1], [r * 0.3, r * 1.6], [0, r * 2.2]], 10, 1.5); b.setRect(null).setColor(L('#e0bd6a')); b.box(ox, oy + r * 2.2, 0, 0.04, 0.35, 0.04); };
      onion(-0.6 * s, gy + 2.8 * s, 0.45 * s); onion(0.6 * s, gy + 2.2 * s, 0.3 * s);
      top = gy + 3.9 * s; break;
    }
    case 'stave': {
      b.setRect(ATLAS.wood).setColor(mulColor(P.wood, 0.85));
      for (let t = 0; t < 3; t++) {
        const w = (2.2 - t * 0.6) * s, y = gy + t * 1.0 * s;
        b.box(0, t ? y : y - below, 0, w * 0.75, 1.0 * s + (t ? 0 : below), w * 0.75, 1.5);
        b.setRect(ATLAS.wood).setColor(mulColor(P.wood, 0.55)); b.gable(0, y + 0.8 * s, 0, w, w * 0.75, 0.55 * s, 0.18, 2);
        b.setColor(mulColor(P.wood, 0.85));
      }
      b.setColor(mulColor(P.wood, 0.5)); b.cone(0, gy + 3.0 * s, 0, 0.3 * s, 1.0 * s, 6);
      top = gy + 4.0 * s; break;
    }
    case 'greatyurt': {
      const r = 1.1 * s;
      b.setRect(ATLAS.felt).setColor(L('#f0e9d8')); b.cylinder(0, gy - below, 0, r, r, 0.7 * s + below, 12, false, false, 1.2);
      b.setColor(L('#e6dcc4')); b.cone(0, gy + 0.7 * s, 0, r * 1.04, r * 0.75, 12, 1.2);
      b.setRect(null).setColor(P.accent[3] || P.accent[0]); b.cylinder(0, gy + 0.4 * s, 0, r * 1.01, r * 1.01, 0.1, 12, false);
      for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + 0.4; b.setColor(L('#3a2a1a')); b.cylinder(Math.cos(a) * r * 1.6, gy, Math.sin(a) * r * 1.6, 0.03, 0.03, 2.0 * s, 4, true); b.setColor(P.accent[k % 4]); b.box(Math.cos(a) * r * 1.6, gy + 1.6 * s, Math.sin(a) * r * 1.6, 0.06, 0.4 * s, 0.06); }
      top = gy + 2.0 * s; break;
    }
    case 'roundkeep': default: {
      b.setRect(ATLAS.stone).setColor(P.stone); b.box(0, gy - below, 0, 2.2 * s, 1.2 * s + below, 1.2 * s, 1);
      b.setRect(ATLAS.slate).setColor(P.roofs.slate[0]); b.gable(0, gy + 1.2 * s, 0, 2.2 * s, 1.2 * s, 0.9 * s, 0.1, 1.5);
      b.setRect(ATLAS.stone).setColor(P.stone); b.cylinder(-1.3 * s, gy - below, 0, 0.45 * s, 0.42 * s, 2.6 * s + below, 9, true, false, 1);
      b.setRect(ATLAS.slate).setColor(P.roofs.slate[1]); b.cone(-1.3 * s, gy + 2.6 * s, 0, 0.5 * s, 0.9 * s, 9, 1.5);
      top = gy + 3.5 * s; break;
    }
  }
  if (P.craft) {
    b.push().translate(0,gy,0).scale(s);
    sanctuary(b,P,S);
    b.pop();
  }
  b.pop();
  return top;
}

function windmill(b, P, S, rng, x, z, gy, below, out) {
  if (P.craft) {
    b.push().translate(x,gy,z);
    millhouse(b,P);
    b.pop();
  }
  const s = 1;
  b.setRect(S.wallMat === 'logs' || S.wallMat === 'wood' ? ATLAS.logs : ATLAS.plaster).setColor(S.wallMat === 'logs' ? P.wood : P.plaster);
  b.cylinder(x, gy - below, z, 0.55, 0.38, 1.9 + below, 8, false, false, 1.2);
  b.setRect(roofRect(S.roof === 'felt' || S.roof === 'flat' ? 'thatch' : S.roof)).setColor((P.roofs[S.roof] || P.roofs.thatch)[0]);
  b.cone(x, gy + 1.9, z, 0.5, 0.55, 8, 1.4);
  // sails spin about local X axis through hub
  const hx = x + 0.61, hy = gy + 1.7, hz = z;
  b.setRect(ATLAS.wood).setColor(P.wood).box(x+.46, hy-.065, z, .34, .13, .13);
  b.setRect(null).setColor(P.dark).box(hx, hy-.085, hz, .14, .17, .17);
  b.setHub(hx, hy, hz).setRect(ATLAS.cloth).setColor(L('#e7dcc6')).setAnim(0, -1, 0.9 + rng.next() * 0.5, 0);
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + 0.3;
    const ca = Math.cos(a), sa = Math.sin(a);
    const p = (r, t, depth = 0) => [hx + depth, hy + ca * r - sa * t, hz + sa * r + ca * t];
    const sheet = (r0, r1, t0, t1, depth) => {
      const A = p(r0,t0,depth), B = p(r1,t0,depth), C = p(r1,t1,depth), D = p(r0,t1,depth);
      b.quad(A,B,C,D).quad(D,C,B,A);
    };
    b.setRect(ATLAS.cloth).setColor(L('#e7dcc6'));
    sheet(.2, 1.25, 0, .2, 0);
    b.setRect(ATLAS.wood).setColor(P.wood);
    sheet(.025, 1.29, -.025, .025, .014);
    for (const r of [.21,.55,.89,1.23]) sheet(r-.01, r+.01, 0, .21, .016);
  }
  b.setRect(null).setColor(mulColor(P.wood, 0.7)); b.box(hx+.064, hy - 0.05, hz, 0.065, 0.1, 0.1);
  b.setAnim(0, -1, 0, 0).setHub(0, 0, 0);
  return gy + 2.95;
}
function fenceLoop(b, P, cx, cz, r, ground, n = 12) {
  b.setRect(ATLAS.wood).setColor(mulColor(P.wood, 0.85));
  for (let k = 0; k < n; k++) {
    const a0 = k / n * TAU, a1 = (k + 1) / n * TAU;
    const x0 = cx + Math.cos(a0) * r, z0 = cz + Math.sin(a0) * r, x1 = cx + Math.cos(a1) * r, z1 = cz + Math.sin(a1) * r;
    const g0 = ground(x0, z0);
    b.box(x0, g0 - 0.2, z0, 0.06, 0.5, 0.06);
    const len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(z1 - z0, x1 - x0);
    const rise = ground(x1, z1) - g0, span = Math.hypot(len, rise);
    b.push().translate((x0 + x1) / 2, g0 + rise/2, (z0 + z1) / 2).rotateY(-ang);
    for (const h of [.2, .075]) {
      b.push().translate(0,h,0).rotateZ(Math.atan2(rise,len));
      b.box(0,-.02,0,span,.04,.03);
      b.pop();
    }
    b.pop();
  }
}
// Camp equipment and landmarks share the same timberwork in mapCraft.

// ----------------------------------------------------------------- layouts
// desc: {id, kind, x, y, culture, size, underSiege, raided, ownerColor}
// heightFn(wx, wy) -> height units. Returns {arrays, emitters, banners, radius, top, baseY}
const MAX_DROP = 4; // world units below the town centre
// ---- a village being founded: stakes, timber, frames, the first finished roofs ----
// A timber frame on the ground, `stage` 0..1: corner posts, then the sills and plates, then the rafters.
function houseFrame(b, P, x, z, gy, ang, w, d, stage, below) {
  b.push().translate(x, gy, z).rotateY(ang);
  b.setRect(ATLAS.wood).setColor(mulColor(P.wood, 0.95));
  // a sill beam laid on the ground first, sunk into a slope rather than floating over it
  b.box(0, -below, -d / 2, w, below + 0.07, 0.08); b.box(0, -below, d / 2, w, below + 0.07, 0.08);
  b.box(-w / 2, -below, 0, 0.08, below + 0.07, d); b.box(w / 2, -below, 0, 0.08, below + 0.07, d);
  const ph = 0.62;
  if (stage > 0.15) for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1]]) b.box(ox * w / 2, 0, oz * d / 2, 0.07, ph, 0.07);
  if (stage > 0.4) { b.box(0, ph - 0.06, -d / 2, w + 0.06, 0.07, 0.08); b.box(0, ph - 0.06, d / 2, w + 0.06, 0.07, 0.08); b.box(-w / 2, ph - 0.06, 0, 0.08, 0.07, d); b.box(w / 2, ph - 0.06, 0, 0.08, 0.07, d); }
  if (stage > 0.65) {
    const rise = 0.42, len = Math.hypot(d / 2, rise), a = Math.atan2(rise, d / 2);
    b.box(0, ph + rise - 0.03, 0, w + 0.14, 0.06, 0.06);
    for (const xk of [-w / 2, 0, w / 2]) {
      b.push().translate(xk, ph + rise / 2, d / 4).rotateX(a); b.box(0, -0.025, 0, 0.05, 0.05, len); b.pop();
      b.push().translate(xk, ph + rise / 2, -d / 4).rotateX(-a); b.box(0, -0.025, 0, 0.05, 0.05, len); b.pop();
    }
    // half the roof thatched on one side
    if (stage > 0.85) { b.setRect(ATLAS.thatch).setColor(P.roofs.thatch[0]); b.push().translate(0, ph + rise / 2 + 0.03, d / 4).rotateX(a); b.box(0, 0, 0, w * 0.6, 0.04, len); b.pop(); }
  }
  b.pop();
}
// a stack of logs, sunk into the ground where it slopes
function logPile(b, P, x, z, gy, ang, n = 3) {
  b.push().translate(x, gy, z).rotateY(ang);
  // Stack across the grain. Each row rests in the saddle of the pair below.
  for (let row=0;row<n;row++)for(let k=0;k<n-row;k++){
    const x=(2*k-(n-row-1))*.12, y=.081+row*.199;
    b.push().translate(x,y,(k-row)*.017).rotateX(Math.PI/2);
    b.setRect(ATLAS.wood).setColor(mulColor(P.wood,.78+.06*(k+row)));
    b.cylinder(0,-.45,0,.12,.117,.9,8,true,true,1.2);
    if(P.craft)for(const t of [-1,1]){
      b.setRect(null).setColor(L('#cea56b'));
      b.cylinder(0,t*.451-.004,0,.093,.093,.008,8,true,true);
      b.setColor(L('#96613b')).cylinder(.012,t*.457-.003,0,.041,.041,.006,6,true,true);
    }
    b.pop();
  }
  for(const s of [-1,1]){
    b.setRect(ATLAS.wood).setColor(P.wood);
    b.cylinder(.383*s,-.083,0,.036,.03,.372,6);
  }
  b.pop();
}
function stakes(b, P, x, z, ground, ang, w, d) {
  b.setRect(ATLAS.wood).setColor(mulColor(P.wood, 1.1));
  const ca = Math.cos(ang), sa = Math.sin(ang);
  for (const [ox, oz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) {
    const px = x + ox * ca + oz * sa, pz = z - ox * sa + oz * ca;
    b.box(px, ground(px, pz) - 0.15, pz, 0.04, 0.4, 0.04);
  }
  b.setRect(null).setColor(L('#d8cfb4'));
  b.push().translate(x, ground(x, z) + 0.18, z).rotateY(ang); b.box(0, 0, -d / 2, w, 0.012, 0.012); b.box(0, 0, d / 2, w, 0.012, 0.012); b.pop();
}

// A harbour belongs to its town's mesh, but not its land footprint. Local X
// follows the jetty out to sea. Sea level is absolute zero, even on cliffs.
function spar(b, a, end, radius) {
  const x = end[0]-a[0], y = end[1]-a[1], z = end[2]-a[2];
  b.push().translate(...a).rotateY(Math.atan2(x,z)).rotateX(Math.atan2(Math.hypot(x,z),y));
  b.cylinder(0,0,0,radius,radius,Math.hypot(x,y,z),4,false).pop();
}

// A flared hull lofted over transverse frames. The rise in the sheer at
// the ends continues through the deck and the narrow painted strake.
function hull(b, paint, coarse, craft=false, skiff=false) {
  const stations = coarse ? [[-2,.11,.7],[-.9,.64,.47],[.8,.61,.48],[2.25,.02,.82]]
    : [[-2,.14,.7],[-1.61,.49,.59],[-.85,.66,.48],[.25,.69,.46],[1.05,.58,.51],[1.74,.31,.64],[2.25,.024,.82]];
  const stages = coarse ? [[.46,-.27],[1,0]] : craft
    ? [[.45,-.28],[.86,-.21],[.92,-.17],[1,-.07],[1,0],[1.02,.055]]
    : [[.45,-.28],[.9,-.14],[1,-.07],[1,0]];
  const point = (i, j, side) => {
    const [x, w, h] = stations[i], [k, dy] = stages[j];
    return [x * (j ? 1 : .83), (j ? h : 0) + dy, side*w*k];
  };
  const top = stages.length - 1;
  for (let i = 1; i < stations.length; i++) {
    for (const side of [-1,1]) for (let j = 1; j <= top; j++) {
      const a = side > 0 ? i-1 : i, d = side > 0 ? i : i-1;
      const rail = craft && !coarse && (j===2 || j===4);
      b.setRect(ATLAS.wood).setColor(j===1 ? L('#663a26') : rail ? L('#eabd79') :
        j===top ? L(craft ? '#763f28' : '#dfb36d') : paint);
      b.quad(point(a,j-1,side), point(d,j-1,side), point(d,j,side), point(a,j,side));
    }
    const deck=craft && !coarse ? top-1 : top;
    b.setColor(L(skiff ? '#654325' : '#b07f52')).quad(point(i-1,deck,1),point(i,deck,1),point(i,deck,-1),point(i-1,deck,-1));
    if(craft && !coarse)for(const side of [-1,1]){
      const a=side>0 ? i-1 : i, d=side>0 ? i : i-1;
      b.setColor(L('#d69851')).quad(point(a,top,side),point(d,top,side),point(d,top,side*.88),point(a,top,side*.88));
    }
  }
  for (const side of [-1,1]) for (let j = 1; j <= top; j++) {
    const i = side < 0 ? 0 : stations.length-1;
    b.setColor(L('#78442a')).quad(point(i,j-1,side), point(i,j-1,-side), point(i,j,-side), point(i,j,side));
  }
}

// Oak staves and two iron hoops share their rings so there are no gaps.
function portCask(b,P,x,y,z,size) {
  b.push().translate(x,y,z).scale(size);
  const profile=[[0,.187],[.065,.21],[.098,.216],[.37,.216],[.403,.21],[.48,.181]];
  for(let i=1;i<profile.length;i++){
    const [bottom,r]=profile[i-1],[top,s]=profile[i];
    b.setRect(i%2 ? ATLAS.wood : null).setColor(i%2 ? L('#b37c42') : P.dark);
    b.cylinder(0,bottom,0,r,s,top-bottom,6,i===5);
  }
  b.pop();
}

function lateen(b, P, coarse) {
  const stripe = mixColor(P.accent[0], L('#a63824'), .68);
  hull(b, stripe, coarse, P.craft);
  b.setRect(ATLAS.wood).setColor(P.wood).cylinder(0,.42,0,.075,.038,3.64,6,true);
  spar(b, [-1.8,1.02,0], [1.55,3.7,0], .045);
  // A bowed, double-sided triangular sail. Share every edge between strips
  // to keep the belly seamless, including the narrow dyed border at the foot.
  const seam = (u,v) => [-1.68+u*3.08, 1.116+u*(2.464*v-.13*(1-v)),
    .025 + u*(1-v)*(.08+.42*Math.sin(u*Math.PI)) + u*.29*Math.sin(v*Math.PI)];
  const N = coarse ? 1 : 7, rows = coarse ? [0,1] : P.craft ? [0,.045,.105,.4,.69,.97,1] : [0,.08,.36,.70,1];
  b.setRect(ATLAS.cloth);
  for (let i=0; i<N; i++) for (let j=1; j<rows.length; j++) {
    const u = i/N, v = rows[j-1], w = (i+1)/N, t = rows[j];
    const A = seam(u,v), B = seam(w,v), C = seam(w,t), D = seam(u,t);
    if(P.craft && (j===2 || j===6))b.setColor(L('#d6a155'));
    else b.setColor(coarse || j !== 1 ? L(i%2 ? '#f6e7c1' : '#ece0bc') : stripe);
    // Real cloth coordinates taper to the clew. A rectangular UV grid
    // compresses a whole bolt of linen into one point and causes moiré.
    const uv=[u*2.8,u*v*2.5],wv=[w*2.8,w*v*2.5],wt=[w*2.8,w*t*2.5],ut=[u*2.8,u*t*2.5];
    if (i) {
      b.quad(A,B,C,D,uv,wv,wt,ut);
      b.quad(D,C,B,A,ut,wt,wv,uv);
    } else {
      b.tri(A,B,C,uv,wv,wt); b.tri(C,B,A,wt,wv,uv);
    }
  }
  if (coarse) return;
  b.setRect(null).setColor(P.dark);
  for (const sign of [-1,1]) {
    spar(b, [0,3.65,0], [-1.62,.57,sign*.44], .012);
    if (sign < 0) spar(b, [0,3.65,0], [1.74,.62,sign*.28], .012);
  }
  spar(b, seam(1,0), [2.18,.77,0], .016);
  spar(b, [-1.68,1.116,0], [-1.85,.63,0], .016);
  if(P.craft){
    b.setColor(L('#d4a86a'));
    for(const y of [2.33,2.42,3.61])b.cylinder(0,y,0,.083,.083,.05,6,false);
    // Leather-wrapped steering oar on the port quarter.
    b.setRect(ATLAS.wood).setColor(P.wood);
    spar(b,[-1.43,.94,.37],[-2.25,-.05,.37],.043);
    b.push().translate(-2.25,-.06,.37).rotateZ(-.68);
    b.box(0,-.13,0,.19,.48,.045).pop();
    for(const side of [-1,1])portCask(b,P,-.83,.456,side*.28,.75);
  } else {
    b.setRect(ATLAS.wood).setColor(P.wood);
    for (const side of [-1,1]) b.cylinder(-.83,.44,side*.28,.19,.17,.36,7,true);
  }
  b.setRect(ATLAS.wood).setColor(P.wood);
  b.setColor(L('#97623a')).box(.83,.46,0,.64,.31,.59);
  if(P.craft)for(const x of [.61,1.05])b.setColor(P.dark).box(x,.518,0,.037,.27,.61);
  else b.setColor(P.dark).box(.83,.77,0,.08,.02,.59);
}

// A slanted, weathered cap above a darker foot. The open base is buried
// in the bank. Moving the crest off-axis avoids identical round boulders.
function shoreStone(b,x,y,z,r,h,phase,color){
  const corners=[];
  for(let j=0;j<5;j++){
    const a=phase+j*TAU/5;
    corners.push([x+r*Math.cos(a),y+h*(.08+.29*Math.sin(j*3+phase)),z+.81*r*Math.sin(a)]);
  }
  for(let j=0;j<5;j++){
    const a=corners[j], c=corners[(j+1)%5];
    const foot=([u,,v])=>[u+.16*(u-x),y-h,v+.25*(v-z)];
    b.setColor(mulColor(color,.69)).quad(foot(c),foot(a),a,c);
    b.setColor(color).tri(c,a,[x+.26*r,y+.76*h,z-.18*r]);
  }
}

// A fisherman seated on the side of the landing. Both hands are sampled
// from the bamboo rod. The line enters the water clear of the moored skiff.
function angler(b,P) {
  const wool=L('#26545a'), flax=L('#d6ac70');
  b.push().translate(-.74,.86,4.55).rotateY(-Math.PI/2).setRect(null);
  for(const s of [-1,1]){
    const knee=[.063*s,.055,.165], foot=[.067*s,-.173,.206];
    b.setColor(P.dark);
    spar(b,[.047*s,.058,0],knee,.068);
    spar(b,knee,foot,.046);
    spar(b,foot,[.067*s,-.19,.29],.043);
  }
  b.setColor(wool).cylinder(0,-.005,0,.135,.103,.29,6);
  b.setColor(flax).cylinder(0,.12,0,.13,.128,.045,6,false);
  b.setColor(L('#ad7048')).cylinder(0,.285,.018,.074,.089,.147,6,false);
  b.setColor(P.dark).cylinder(0,.262,.084,.015,.069,.088,5,false);
  b.setColor(flax).cylinder(0,.39,.018,.122,.103,.068,7);
  b.setColor(L('#b04932')).cone(0,.458,.018,.089,.071,7);
  const rod=t=>[.084-t*.16,.14+t*.72,.055+t*1.56];
  b.setColor(flax);
  spar(b,rod(0),rod(1),.014);
  for(const s of [-1,1]){
    const elbow=[s*.144,.155,.092], grip=rod(s<0 ? .185 : .115);
    b.setColor(wool);
    spar(b,[s*.071,.253,.009],elbow,.056);
    b.setColor(L('#c69469')); spar(b,elbow,grip,.036);
  }
  b.setColor(P.dark);
  spar(b,rod(1),[-.07,-.9,1.82],.007);
  b.setColor(L('#df632d')).blob(-.07,-.83,1.81,.056,.067,.056,0);
  b.pop();
}

function fishingRock(b, P, rng, coarse) {
  const N = coarse ? 9 : 22;
  const shore = [], ledge = [], rim = [];
  for (let i=0; i<N; i++) {
    const a = i*TAU/N, x = Math.cos(a), z = Math.sin(a)*.83, r = rng.float(4.3,5.45);
    shore.push([x*r,-.25,z*r]); ledge.push([x*r*.89,rng.float(.16,.49),z*r*.89]);
    rim.push([x*3.27,.83,z*3.27]);
  }
  for (let i=0; i<N; i++) {
    const j = (i+1)%N;
    b.setRect(coarse ? null : ATLAS.mud).setColor(L('#827567')).quad(shore[j],shore[i],ledge[i],ledge[j]);
    b.setColor(L(i%3 ? '#b09d7f' : '#9c8a70')).tri(ledge[j],ledge[i],rim[i]);
    b.setColor(L(i%4 ? '#918777' : '#bcaa87')).tri(rim[i],rim[j],ledge[j]);
    b.setRect(ATLAS.turf).setColor(L('#8a934a')).tri([0,.83,0],rim[j],rim[i]);
    if (!coarse && i%3 === 1) {
      const [x,y,z] = ledge[i];
      b.setRect(ATLAS.plaster);
      shoreStone(b,x,y-.06,z,.69,.61,i,L('#a28f78'));
      shoreStone(b,x*.92+.35,y+.02,z*.94,.52,.52,i+62,L('#c2af92'));
      b.setRect(ATLAS.turf).setColor(L('#99a662'));
      b.blob(x*.83,y+.3,z*.83,.45,.29,.39,1,i+17);
    }
  }
  // Low plaster fishermen's cottages around a stone beacon.
  for (const [x,z,a] of [[-1.1,-1.13,.16],[-1.5,.38,-.43],[.28,.96,.12],[1.67,.21,.8]]) {
    const h = rng.float(.62,.93);
    b.push().translate(x,.83,z).rotateY(a);
    b.setRect(ATLAS.plaster).setColor(P.plaster).box(0,-.04,0,1.14,h+.04,.84);
    b.setRect(ATLAS.tile).setColor(rng.pick(P.roofs.tile)).gable(0,h,0,1.14,.84,.37,.09);
    if (!coarse) {
      b.setRect(ATLAS.wood).setColor(P.wood).box(0,.82*h,.426,1.17,.055,.05);
      b.setRect(ATLAS.ashlar).setColor(P.stone).box(0,-.015,0,1.18,.13,.89);
      b.setRect(ATLAS.wood).setColor(P.dark).quad([-.12,0,.431],[.12,0,.431],[.12,.42,.431],[-.12,.42,.431]);
      b.setRect(null).setColor(P.window).setAnim(1);
      for (const side of [-1,1]) {
        const u=.34*side,v=h*.38;
        b.quad([u-.08,v,.426],[u+.08,v,.426],[u+.08,v+.2,.426],[u-.08,v+.2,.426]);
      }
      b.setAnim().setRect(ATLAS.ashlar).setColor(P.stone).box(.32,h,0,.18,.56,.2);
      if(P.craft){
        b.setRect(ATLAS.wood).setColor(P.wood);
        b.box(.32,h+.5,0,.23,.068,.26);
        b.setColor(L('#305960'));
        for(const side of [-1,1]){
          const u=.34*side,v=.38*h;
          b.quad([u-.105,v-.026,.434],[u+.105,v-.026,.434],[u+.105,v+.014,.434],[u-.105,v+.014,.434]);
          const p=side*.576;
          b.quad([p,v,.1*side],[p,v,-.1*side],[p,v+.19,-.1*side],[p,v+.19,.1*side]);
        }
      }
    }
    b.pop();
  }
  const sides = coarse ? 6 : 10;
  b.setRect(ATLAS.ashlar).setColor(P.stone).cylinder(.65,.79,-1.07,.64,.43,1.7,sides);
  b.setRect(ATLAS.wood).setColor(P.wood).cylinder(.65,2.49,-1.07,.58,.58,.14,sides);
  b.setRect(null).setColor(L('#eaa453')).setAnim(1).cylinder(.65,2.63,-1.07,.32,.32,.43,sides,false);
  b.setAnim().setColor(L('#803928')).cone(.65,3.06,-1.07,.55,.52,sides);
  if (coarse) return;
  for (let i=0;i<6;i++) {
    const a = TAU*i/6;
    const point=(r,y,t=a)=>[.65+r*Math.cos(t),y,-1.07+r*Math.sin(t)];
    b.setColor(P.wood);
    spar(b,point(.33,2.61),point(.33,3.09),.045);
    if(P.craft){
      spar(b,point(.53,2.62),point(.53,2.82),.025);
      spar(b,point(.53,2.82),point(.53,2.82,a+TAU/6),.024);
    }
  }
  if(P.craft){
    b.setRect(ATLAS.stone).setColor(L('#a78960')).cylinder(.65,2.32,-1.07,.45,.58,.17,10,false);
    b.setRect(ATLAS.copper).setColor(L('#dcb06a')).cylinder(.65,3.045,-1.07,.56,.56,.055,10,false);
    b.cone(.65,3.51,-1.07,.09,.29,6);
  }
  for (const [x,z] of [[-2.31,-.49],[1.47,-1.26],[1.61,-1.49],[-.83,1.76]]) {
    b.setColor(P.wood).cylinder(x,.8,z,.065,.05,.51,5,false);
    const h=rng.float(.63,.93);
    b.setColor(L('#26483a')).cylinder(x,1.01,z,.093,.22,h*.49,5,false);
    b.setColor(L('#305844')).cone(x,1.01+h*.49,z,.25,h*.96,6);
    if(P.craft)b.setColor(L('#416044')).cone(x+.016,1.01+h*.89,z,.173,h*.97,6);
  }
  b.setRect(ATLAS.wood).setColor(P.wood).box(-.45,.73,3.86,.74,.13,2.94);
  for (const x of [-.77,-.13]) for (const z of [3.63,5.16]) b.box(x,-.28,z,.12,1.33,.12);
  if(P.craft){
    for(let j=0;j<13;j++){
      const z=2.404+j*.225;
      b.setColor(L(j%3 ? '#a47948' : '#926438'));
      b.quad([-.819,.864,z+.211],[-.081,.864,z+.211],[-.081,.864,z],[-.819,.864,z]);
    }
    angler(b,P);
  }
  // The old bow clipped the bank. Lie across the swell, outside the
  // largest possible shore radius, with the stern secured to the pile.
  b.push().translate(.852,0,5.055).rotateY(.064).scale(.42);
  hull(b,L('#385562'),true,false,true);
  for (const x of [-.91,0,.91]) b.setColor(P.wood).box(x,.45,0,.22,.115,1.12);
  if(P.craft){
    b.setColor(L('#d7a25d'));
    spar(b,[-1.27,.615,-.46],[1.29,.605,.41],.038);
    b.push().translate(1.29,.605,.41).rotateY(-.33);
    b.box(.16,-.033,0,.58,.066,.18).pop();
  }
  b.pop();
  b.setRect(null).setColor(P.dark);
  spar(b,[-.13,.98,5.16],[.022,.29,5.11],.017);
  // A path, baskets and a line of drying linen lead from the landing.
  b.setRect(ATLAS.cobble).setColor(L('#b8a079'));
  b.quad([-.69,.84,2.62],[-.21,.84,2.62],[-.27,.84,.13],[-.63,.84,.13]);
  b.quad([-.5,.84,1.98],[1.26,.84,1.19],[1.08,.84,.92],[-.5,.84,1.66]);
  b.setRect(ATLAS.wood).setColor(P.wood);
  for (const x of [.05,1.24]) b.box(x,.81,2.02,.04,.69,.04);
  b.box(.645,1.48,2.02,1.23,.022,.024);
  for (let j=0;j<4;j++) {
    b.setRect(ATLAS.cloth).setColor(L(['#f0e0bd','#8b472c','#e4d8bc','#405765'][j]));
    const x=.25+j*.26,y=1.15+(j%2)*.09;
    const a=[x-.097,y,2.08],c=[x+.097,y+.025,2.09],d=[x+.097,1.491,2.02],e=[x-.097,1.491,2.02];
    b.quad(a,c,d,e);b.quad(e,d,c,a);
  }
  for (const z of [2.73,3.05]) b.setRect(ATLAS.thatch).setColor(L('#b8854d')).cylinder(-.68,.85,z,.12,.14,.25,7);
}

function harbourMesh(b, desc, P, baseY, ground, banners, out) {
  const h = desc.harbour, coarse = !!desc.coarse;
  if (![h.x,h.y,h.dx,h.dy].every(Number.isFinite) || Math.hypot(h.dx,h.dy)<.01) return;
  const yaw = -Math.atan2(h.dy,h.dx), x = h.x - (desc.x || 0), z = h.y - (desc.y || 0);
  const ca = Math.cos(yaw), sa = Math.sin(yaw);
  const rng = new RNG(hash(siteSeed(desc),7321));
  b.push().translate(x,-baseY,z).rotateY(yaw).setAnim();
  b.setRect(ATLAS.wood).setColor(P.wood);
  b.box(3.46,.21,0,6.92,.18,1.17);
  // Grade the inshore ramp to the actual bank, not to the town's elevation.
  const rise = ground(x-ca*1.75,z+sa*1.75)+baseY-.36;
  b.push().translate(0,.38,0).rotateZ(-Math.atan2(rise,1.75));
  const length = Math.hypot(rise,1.75);
  b.box(-length/2,-.14,0,length,.14,1.17).pop();
  if (!coarse) {
    for (let i=0; i<28; i++) {
      const u=i*.247,v=u+.231;
      b.setColor(mulColor(L('#ab8052'),rng.float(.84,1.1)));
      b.quad([u,.393,.584],[v,.393,.584],[v,.393,-.584],[u,.393,-.584],[0,0],[.45,0],[.45,2.4],[0,2.4]);
    }
    for (const side of [-1,1]) for (let i=0; i<5; i++) {
      const u=.15+i*1.62,w=.57*side;
      b.setRect(ATLAS.wood).setColor(P.wood).cylinder(u,-.64,w,.088,.084,1.32,5,true);
      if(side<0 && (i===0 || i===4)){
        b.setRect(null).setColor(L('#eca94e')).setAnim(1).cylinder(u,.68,w,.066,.073,.125,4,false);
        b.setAnim().setColor(P.dark).cone(u,.805,w,.115,.096,5);
        out.glow(x+ca*u+sa*w,.746-baseY,z-sa*u+ca*w,.56);
      }
      if(P.craft && (i===0 || i===2 || i===4)){
        b.setRect(null).setColor(L('#c69962')).cylinder(u,.552,w,.1,.1,.066,6,false);
        if(i<4)spar(b,[u,.062,w],[u+.32,.31,w],.047);
      }
    }
    b.setColor(P.dark);
    spar(b,[3.39,.64,.57],[3.68,.6,1.18],.022);
    spar(b,[6.63,.64,.57],[7.08,.62,1.22],.022);
    b.setColor(P.wood).push().translate(5.03,.41,.48).rotateX(-.1);
    b.box(0,0,.37,.55,.065,.76).pop();
    for (const i of [1.2,1.68,2.16]) {
      if(P.craft)portCask(b,P,i,.389,-.28,i===1.68 ? .83 : 1);
      else b.setRect(ATLAS.wood).setColor(L('#936044')).cylinder(i,.389,-.28,.21,.196,.49,8);
    }
    b.setRect(ATLAS.wood).setColor(L('#c59859')).box(5.93,.389,-.28,.53,.52,.52);
    for(const u of [5.74,6.12])b.setColor(P.dark).box(u,.391,-.28,.041,.53,.54);
  }
  b.push().translate(5.35,0,1.5);
  lateen(b,P,coarse);
  b.pop().pop();
  if (!coarse) banners.push({ x:x+5.35*ca+1.5*sa, y:4-baseY, z:z-5.35*sa+1.5*ca, w:.91, h:.37 });
  const a = h.island;
  if (a && Number.isFinite(a.x) && Number.isFinite(a.y)) {
    const ix = a.x-(desc.x || 0), iz = a.y-(desc.y || 0), angle = Math.atan2(h.x-a.x,h.y-a.y);
    b.push().translate(ix,-baseY,iz).rotateY(angle);
    fishingRock(b,P,new RNG(hashStr(String(a.id))),coarse);
    b.pop();
    if (!coarse) out.glow(ix+.65*Math.cos(angle)-1.07*Math.sin(angle),2.85-baseY,
      iz-.65*Math.sin(angle)-1.07*Math.cos(angle),1.1);
  }
  b.setAnim();
}

// Beyond the readable scale retain the skyline, palette and gate massing.
// Never populate the entire infinite map with full-detail window geometry.
export function settlementDetail(kind, distance, previous) {
  const town = kind === 'town', castle = kind === 'castle';
  const full = town ? 335 : castle ? 245 : 190;
  const far = town ? 2650 : castle ? 1520 : 880;
  if (distance > far * (previous ? 1.15 : 1)) return 0;
  return distance < full * (previous === 2 ? 1.24 : 1) ? 2 : 1;
}

function skyline(b, P, S, kind, radius, rng, ground) {
  const fort = kind === 'town' || kind === 'castle';
  if (fort) {
    b.setRect(S.wall === 'palisade' ? ATLAS.logs : ATLAS.ashlar);
    b.setColor(S.wall === 'palisade' ? P.wood : P.stone);
    b.cylinder(0,-.55,0,radius,radius,1.75,12);
  }
  const count = fort ? 14 : 5, w = fort ? radius*.32 : 1.25;
  for (let i=0; i<count; i++) {
    const a = i*2.4, r = Math.sqrt(i/count) * radius * .82;
    const x = r*Math.cos(a), z = r*Math.sin(a);
    const y = fort ? 1.1 : ground(x,z), h = i===0 && fort ? 2.4 : rng.float(.6,1.15);
    b.setRect(ATLAS.stone).setColor(S.house === 'yurt' ? P.roofs.felt[0] : P.stone);
    b.cylinder(x,y-.4,z,w*.4,w*.4,h+.4,5,false);
    b.setRect(roofRect(S.roof)).setColor(rng.pick(P.roofs[S.roof]));
    b.cone(x,y+h,z,w*.5,S.roof === 'flat' ? .12 : w*.38,5);
  }
}

const siteSeed = desc => hashStr(String(desc.id ?? `${desc.x},${desc.y}`)) ^ hash(Math.round(desc.x || 0), Math.round(desc.y || 0));
function townOutline(rng, radius) {
  const first = rng.next()*TAU, sides = Math.round(11 + radius*.9);
  return { first, sides, gate: first + Math.PI/sides };
}
// Road planners can align with the actual gate before any roofs are built.
export function townBearing(desc) {
  const rng = new RNG(siteSeed(desc));
  palette(CULTURES[desc.culture] ? desc.culture : 'west', rng);
  return townOutline(rng, settlementRadius('town',desc.size)).gate;
}

export function* settlementGen(desc, heightFn, hs = HEIGHT_SCALE) {
  const kind = desc.kind || 'village';
  const culture = CULTURES[desc.culture] ? desc.culture : 'west';
  const S = STYLES[culture];
  const size = clamp(Number.isFinite(desc.size) ? desc.size : 0.5, 0, 1);
  const seed = siteSeed(desc);
  const rng = new RNG(seed);
  const P = palette(culture, rng);
  P.craft = !desc.coarse && desc.close !== false;
  const sx = Number(desc.x) || 0, sy = Number(desc.y) || 0;
  const H = (wx, wy) => { const h = heightFn ? heightFn(wx, wy) : 0; return Number.isFinite(h) ? Math.max(h, 0) : 0; };
  const baseY = H(sx, sy) * hs;
  const ground = (lx, lz) => H(sx + lx, sy + lz) * hs - baseY;
  // a site can sit on a river bank or a gorge: nothing is built over water or far down a drop, so the
  // river itself closes that side of the town instead of walls hanging down the cliff
  const unbuildable = (lx, lz) => !!heightFn && (!(heightFn(sx + lx, sy + lz) >= 0.5) || ground(lx, lz) < -MAX_DROP);
  const onLand = (a, r) => { // the nearest bearing to `a` with firm ground at distance r
    for (let i = 0; i < 16; i++) { const t = a + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * TAU / 16; if (!unbuildable(Math.cos(t) * r, Math.sin(t) * r)) return t; }
    return a;
  };
  const b = new MeshBuilder();
  const emitters = [], banners = [];
  const out = {
    smoke: (x, y, z) => emitters.push({ x, y, z, type: 0, size: 1.4 }),
    fire: (x, y, z, s = 1) => emitters.push({ x, y, z, type: 1, size: s }),
    glow: (x, y, z, s = 1) => emitters.push({ x, y, z, type: 2, size: s }),
    ember: (x, y, z) => emitters.push({ x, y, z, type: 3, size: 0.25 }),
  };
  const gardens = [];
  // wraps a house builder: local transform + emitters transformed back
  const placeHouse = (style, lx, lz, ang, w, d) => {
    const gc = ground(lx, lz);
    const ca = Math.cos(ang), sa = Math.sin(ang);
    let gmin = gc;
    if ([[0, 0], [-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]].some(([ox, oz]) => unbuildable(lx + ox * ca + oz * sa, lz - ox * sa + oz * ca))) return 0;
    for (const [ox, oz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) gmin = Math.min(gmin, ground(lx + ox * ca + oz * sa, lz - ox * sa + oz * ca));
    const below = gc - gmin + 0.25;
    const shape = hash(seed, Math.round(lx*13), Math.round(lz*13));
    const loft = kind==='town' && (style==='hip' || style==='gable' || style==='flat') && shape%4===0;
    const lift = loft ? .53 : 0;
    const localY = y => gc + lift + y;
    const localOut = {
      shape, loft,
      smoke: (x, y, z) => (kind !== 'town' || shape%5 < 2) && out.smoke(lx + x * ca + z * sa, localY(y), lz - x * sa + z * ca),
      glow: (x, y, z, s) => out.glow(lx + x * ca + z * sa, localY(y), lz - x * sa + z * ca, s),
      fire: (x, y, z, s) => out.fire(lx + x * ca + z * sa, localY(y), lz - x * sa + z * ca, s),
      ember: (x, y, z) => out.ember(lx + x * ca + z * sa, localY(y), lz - x * sa + z * ca),
    };
    b.push().translate(lx, gc, lz).rotateY(ang);
    if (loft) {
      b.setRect(ATLAS.ashlar).setColor(P.stone).box(0,-below,0,w*.92,below+lift,d*.92);
      door(b,P,.54,d*.92);
      b.translate(0,lift,0);
    }
    const houseStyle = style === 'round' && shape%5===0 ? 'gable' : style;
    const top = lift + (HOUSES[houseStyle] || HOUSES.gable)(b, P, S, rng, w, d, loft ? .04 : below, localOut);
    b.pop();
    if (shape%8<2) gardens.push({lx,lz,ca,sa,w,d,shape});
    houses.push({ x: lx, z: lz, y: gc, top: gc + top, r: Math.max(w, d) * 0.6 });
    return top;
  };
  const houses = [];
  const occupied = [];
  const free = (x, z, r) => occupied.every((o) => (o.x - x) ** 2 + (o.z - z) ** 2 > (o.r + r) ** 2);
  const occupy = (x, z, r) => occupied.push({ x, z, r });
  let top = 1, radius = settlementRadius(kind, size), gate = null;
  const banner = (x, z, gy, h, w = 0.9, fh = 0.6) => {
    b.setRect(null).setColor(L('#3a2c1e')); b.cylinder(x, gy, z, 0.045, 0.035, h, 5, true);
    b.setColor(L('#c9a14a')); b.blob(x, gy + h + 0.03, z, 0.07, 0.07, 0.07, 0);
    banners.push({ x: x + 0.04, y: gy + h - 0.05, z, w, h: fh });
  };

  if (desc.coarse && (kind === 'town' || kind === 'castle' || kind === 'village')) {
    skyline(b, P, S, kind, radius, rng, ground);
    top = kind === 'village' ? 1.8 : 4.5;
  } else if (kind === 'town') {
    const R = radius;
    const {first: gateA, sides: nSeg, gate: bearing} = townOutline(rng,R);
    const wallH = 1.6 + size * 0.7;
    const pts = [];
    for (let k = 0; k < nSeg; k++) { const a = gateA + (k / nSeg) * TAU; const r = R * (0.93 + rng.next() * 0.12); pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
    for (let k = 0; k < nSeg; k++) {
      const [x0, z0] = pts[k], [x1, z1] = pts[(k + 1) % nSeg];
      if (unbuildable(x0, z0) || unbuildable(x1, z1) || unbuildable((x0 + x1) / 2, (z0 + z1) / 2)) continue;
      if (k === 0) { // gatehouse between pts[0] and pts[1]
        const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, ang = Math.atan2(z1 - z0, x1 - x0);
        const g = ground(mx, mz);
        const [rr, cc] = S.wall === 'palisade' ? [ATLAS.logs, P.wood] : S.wall === 'mud' ? [ATLAS.mud, P.mud] : [ATLAS.ashlar, P.stone];
        b.setRect(rr).setColor(cc);
        b.push().translate(mx, 0, mz).rotateY(-ang);
        const len = Math.hypot(x1 - x0, z1 - z0);
        b.box(-len * 0.36, g - 1.2, 0, len * 0.28, wallH + 1.6 + 1.2, 1.1, 1); b.box(len * 0.36, g - 1.2, 0, len * 0.28, wallH + 1.6 + 1.2, 1.1, 1);
        b.box(0, g + wallH * 0.8, 0, len * 0.5, wallH * 0.6, 0.9, 1);
        b.setRect(ATLAS.wood).setColor(mulColor(P.wood,.55)).box(0,g-.2,.3,len*.44,wallH*.8+.205,.06,1.5);
        if (P.craft) {
          b.push().translate(0,g,0);
          gatehouse(b,P,S,len,wallH,cc);
          b.pop();
        }
        b.pop();
        out.glow(mx + Math.cos(ang) * len * 0.36, g + wallH + 0.4, mz + Math.sin(ang) * len * 0.36, 1.1);
        out.glow(mx - Math.cos(ang) * len * 0.36, g + wallH + 0.4, mz - Math.sin(ang) * len * 0.36, 1.1);
        continue;
      }
      wallSegment(b, P, S, x0, z0, x1, z1, ground(x0, z0), ground(x1, z1), wallH, 1.2);
    }
    yield 0;
    for (let k = 0; k < nSeg; k++) {
      const [x, z] = pts[k];
      if (unbuildable(x, z)) continue;
      // A tower can stand on dry ground but overhang the drop at a bend.
      const r=.62+size*.12, y=ground(x,z);
      let below=1.2;
      for(let j=0;j<8;j++){
        const a=j*TAU/8;
        below=Math.max(below,y-ground(x+Math.cos(a)*r,z+Math.sin(a)*r)+.24);
      }
      top = Math.max(top, tower(b, P, S, x, z, y, wallH + 0.8, r, below, out, true));
    }
    // central plaza
    const plazaR = 1.6 + size * 1.2;
    b.setRect(ATLAS.cobble).setColor(P.cobble); b.cylinder(0, -0.5, 0, plazaR, plazaR, 0.56, 14, true, false, 0.8);
    occupy(0, 0, plazaR + 0.2);
    // Stalls share the plaza rim with a clear centre for the fountain.
    const stalls = 5 + Math.round(size * 4);
    for (let k = 0; k < stalls; k++) {
      const a = gateA + (k+.5+rng.float(-.09,.09))*TAU/stalls;
      const r = plazaR * rng.float(.61,.8), x = Math.cos(a)*r, z = Math.sin(a)*r;
      b.push().translate(x,.07,z).rotateY(-a-Math.PI/2);
      b.setRect(ATLAS.wood).setColor(P.wood).box(0,0,0,.64,.23,.38,2);
      for (const side of [-1,1]) b.box(side*.31,0,-.1,.05,.59,.06);
      const fabric = rng.pick(P.accent);
      if (P.craft) bazaar(b,P,k);
      for (let j=-2; j<=2; j++) {
        const stripe = P.craft && fabric===P.accent[1] ? P.accent[0] : fabric;
        b.setRect(ATLAS.cloth).setColor(j%2 ? P.plaster : stripe);
        b.push().translate(j*.15,.53,0).rotateX(.23).box(0,0,0,.15,.04,.63); b.pop();
        b.box(j*.15,.38,.3,.15,.11,.025);
        b.setRect(null).setColor(L(k%2?'#b85327':'#d3a148')).blob(j*.112,.26,.09,.076,.069,.07,0);
      }
      b.pop();
      if (k%2===0) out.glow(x,.59,z,.43);
    }
    if (S.house === 'flat' || S.house === 'hip') { well(b, P, 0, 0, ground(0, 0), 0.6); }
    // keep (back side, opposite the gate)
    const kr = R * 0.48, ka = onLand(gateA + Math.PI + (rng.next() - 0.5) * 0.6, kr);
    const kx = Math.cos(ka) * kr, kz = Math.sin(ka) * kr;
    const kScale = 0.85 + size * 0.35;
    yield 0;
    const kres = keep(b, P, S, rng, kx, kz, ground(kx, kz), kScale, 1.0, out);
    occupy(kx, kz, 2.5 * kScale);
    banner(kres.bx, kres.bz, kres.top - 0.15, 1.5, 1.0, 0.65);
    top = Math.max(top, kres.top + 1.6);
    // temple
    const tr = R * 0.45, ta = onLand(ka + (rng.chance(0.5) ? 1 : -1) * (1.3 + rng.next() * 0.6), tr);
    const tx = Math.cos(ta) * tr, tz = Math.sin(ta) * tr;
    top = Math.max(top, temple(b, P, S, rng, tx, tz, ground(tx, tz), 0.85 + size * 0.25, 1.0, -ta, out));
    occupy(tx, tz, 2.2);
    // houses in rings, leaving a street from the gate to the plaza
    const want = Math.round(28 + size * 70);
    let placed = 0;
    gate = bearing;
    const gx = Math.cos(gate), gz = Math.sin(gate);
    for (let ring = plazaR + 1.0; ring < R - 1.0 && placed < want; ring += 1.35) {
      const n = Math.floor(TAU * ring / 1.35);
      const off = rng.next() * TAU;
      for (let k = 0; k < n && placed < want; k++) {
        const a = off + (k / n) * TAU;
        let x = Math.cos(a) * ring, z = Math.sin(a) * ring;
        x += (rng.next() - 0.5) * 0.35; z += (rng.next() - 0.5) * 0.35;
        // main street from the gate
        const along = x * gx + z * gz, across = Math.abs(-x * gz + z * gx);
        if (along > 0 && across < 0.9) continue;
        // a ring road halfway
        if (Math.abs(ring - R * 0.62) < 0.5) continue;
        const w = 0.8 + rng.next() * 0.55, d = 0.75 + rng.next() * 0.35;
        const rr = Math.max(w, d) * 0.55;
        if (!free(x, z, rr)) continue;
        if (rng.chance(0.12)) continue;
        occupy(x, z, rr);
        top = Math.max(top, placeHouse(S.house, x, z, -a - Math.PI / 2 + (rng.next() - 0.5) * 0.3, w, d) + ground(x, z));
        placed++;
        if ((placed & 7) === 0) yield placed;
      }
    }
    // suburbs outside the walls near the gate road
    const sub = Math.round(4 + size * 10);
    for (let k = 0; k < sub; k++) {
      const a = gateA + Math.PI / nSeg + (rng.next() - 0.5) * 1.6, r = R + 1.8 + rng.next() * 3.5;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const along = x * gx + z * gz, across = Math.abs(-x * gz + z * gx);
      if (across < 1.0 && along > 0) continue;
      if (!free(x, z, 0.7)) continue; occupy(x, z, 0.7);
      placeHouse(S.house, x, z, -a + Math.PI / 2, 0.8 + rng.next() * 0.4, 0.75 + rng.next() * 0.3);
      if ((k & 3) === 3) yield k;
    }
    radius = R + 2;
  } else if (kind === 'castle') {
    const R = radius;
    const mound = 1.1;
    // The paved summit has a stone retaining lip. Vary the toe with the
    // actual hillside instead of putting the whole fort on a vertical drum.
    const rim = R + 1.16, segments = 24;
    b.setRect(ATLAS.ashlar).setColor(P.stone);
    b.cylinder(0, mound-.28, 0, rim+.06, rim, .28, segments, true, false, 1);
    const bank = [];
    for (let i = 0; i < segments; i++) {
      const a = i*TAU/segments, x = Math.cos(a), z = Math.sin(a);
      const r = rim + 1.32 + (hash(seed,i,141) % 100) / 190;
      const foot = Math.min(mound-.3, ground(x*r,z*r)-.26);
      bank.push([[x*(rim+.06), mound-.28, z*(rim+.06)], [x*r, foot, z*r], [x*r, Math.min(-4.8,foot-.5), z*r]]);
    }
    for (let i = 0; i < segments; i++) {
      const [a,b0,c] = bank[i], [d,e,f] = bank[(i+1)%segments];
      const bankColor = culture === 'desert' ? P.mud : mixColor(L('#bba375'),L('#afba6a'),.15+(hash(seed,i,144)%6)*.12);
      b.setRect(culture === 'desert' ? ATLAS.mud : ATLAS.turf).setColor(bankColor);
      b.quad(a,d,e,b0,[0,0],[2,0],[2,2],[0,2]);
      b.setRect(ATLAS.stone).setColor(P.earth).quad(b0,e,f,c);
    }
    const g0 = mound; // everything on top of mound plateau
    const sides = rng.chance(0.5) ? 4 : rng.int(5, 7);
    const rot = rng.next() * TAU;
    const pts = []; for (let k = 0; k < sides; k++) { const a = rot + k / sides * TAU; pts.push([Math.cos(a) * R, Math.sin(a) * R]); }
    const wallH = 2.0 + size * 0.6;
    for (let k = 0; k < sides; k++) {
      const [x0, z0] = pts[k], [x1, z1] = pts[(k + 1) % sides];
      wallSegment(b, P, S, x0, z0, x1, z1, g0, g0, wallH, 0.4);
    }
    for (let k = 0; k < sides; k++) top = Math.max(top, tower(b, P, S, pts[k][0], pts[k][1], g0, wallH + 1.1, 0.8, 0.5, out, S.tower === 'round'));
    // gatehouse on first wall
    const [ax, az] = pts[0], [bx, bz] = pts[1];
    const gxm = (ax + bx) / 2, gzm = (az + bz) / 2;
    // Local +Z points outwards from the centre for both the door and the ramp.
    const yaw = Math.atan2(gxm, gzm), gateR = Math.hypot(gxm, gzm);
    const rubble = new RNG(hash(seed, 0xae91));
    for (let i = 0; i < 7; i++) {
      const angle = yaw + .35 + i*(TAU-.85)/7 + rubble.float(0,.61);
      const stones = rubble.int(1,5);
      for (let j = 0; j < stones; j++) {
        const a = angle + j*rubble.float(.034,.075);
        const r = rim + rubble.float(1.04,1.88);
        const x = Math.sin(a)*r, z = Math.cos(a)*r;
        const scale = rubble.float(.14,.42);
        const y = ground(x,z);
        if (y < -1.5 || y > mound) continue;
        b.setRect(ATLAS.stone).setColor(mulColor(P.stone,rubble.float(.76,1.3)));
        b.blob(x,y+.025,z,scale*1.3,scale*.83,scale,1,i*5+j+1);
      }
    }
    b.push().translate(gxm, g0, gzm).rotateY(yaw);
    b.setRect(S.wall === 'palisade' ? ATLAS.logs : ATLAS.ashlar).setColor(S.wall === 'palisade' ? P.wood : P.stone);
    b.box(0, -.4, 0, 1.6, wallH + 1.3, 1.2, 1);
    b.box(0,wallH+.86,0,1.75,.13,1.34);
    for (let i=-1; i<=1; i++) b.box(i*.69,wallH+.98,.55,.28,.28,.21);
    b.setRect(null).setColor(P.dark).box(0,0,.609,1.01,1.53,.04);
    for (const side of [-1,1]) {
      b.setRect(ATLAS.wood).setColor(P.wood).box(side*.221,0,.639,.43,1.42,.045,2);
      b.setRect(null).setColor(P.dark);
      for (const y of [.28,1.12]) b.box(side*.24,y,.668,.38,.055,.024);
      b.setRect(ATLAS.ashlar).setColor(P.stone).box(side*.57,0,.61,.14,1.55,.2);
    }
    b.box(0,1.52,.61,1.35,.16,.22);
    if (P.craft) portcullis(b,P,wallH);
    out.glow(gxm, g0 + wallH + 1.4, gzm, 1.2);
    const lip = rim - gateR, len = 2.48, endR = rim + len;
    const end = ground(Math.sin(yaw)*endR, Math.cos(yaw)*endR);
    const drop = g0 + .04 - end, span = Math.hypot(len, drop);
    b.setRect(ATLAS.cobble).setColor(P.cobble);
    b.box(0,-.08,(lip+.58)/2,1.15,.12,lip-.56);
    b.push().translate(0,.04,lip).rotateX(Math.atan2(drop,len));
    b.box(0,-.22,span/2,1.15,.22,span);
    b.setRect(ATLAS.ashlar).setColor(P.stone);
    for (const side of [-1,1]) b.box(side*.52,-.18,span/2,.12,.32,span);
    b.pop();
    // Stepped abutments follow the road down to the ground.
    for (let i=0; i<8; i++) {
      const h = .04 - drop*(i+.5)/8;
      b.box(0,Math.min(0,-drop)-1.4,lip+len*(i+.5)/8,1.03,h-Math.min(0,-drop)+1.3,len/8+.005);
    }
    b.pop();
    const ks = 0.95 + size * 0.3;
    const kres = keep(b, P, S, rng, 0, 0, g0, ks, 0.3, out);
    banner(kres.bx, kres.bz, kres.top - 0.15, 1.8, 1.1, 0.7);
    top = Math.max(top, kres.top + 1.9);
    // a few buildings against the walls
    for (let k = 0; k < 2 + Math.round(size * 3); k++) {
      const a = rot + (k + 0.5) / (2 + size * 3) * TAU + 0.4, r = R * 0.68;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      b.push().translate(x, g0, z).rotateY(-a - Math.PI / 2);
      const [wr, wc] = wallMat(P, S.wallMat);
      b.setRect(wr).setColor(wc); b.box(0, -0.3, 0, 1.3, 1.0, 0.8, 1.2);
      b.setRect(roofRect(S.roof === 'felt' ? 'thatch' : S.roof)).setColor((P.roofs[S.roof] || P.roofs.tile)[1]); b.gable(0, 0.7, 0, 1.3, 0.8, 0.4, 0.08, 1.4);
      if (P.craft) {
        gableArt(b,P,1.3,.8,.7,.4,.08);
        frontage(b,P,{house:'gable'},1.3,.7,.8,{shape:k});
        if (!k) flue(b,P,0,.7,0,.52);
      }
      b.pop();
      if (k === 0) out.smoke(x, g0 + 1.2, z);
    }
    radius = R + 3;
  } else if (kind === 'village' && Number.isFinite(desc.building)) {
    // the village being founded: tents for the people, a cookfire, timber and stone, and the houses rising
    const prog = clamp(desc.building, 0, 1), R = radius + 0.5;
    const plots = [];
    for (let tries = 0; plots.length < 6 && tries < 160; tries++) {
      const a = rng.next() * TAU, r = 1.8 + Math.sqrt(rng.next()) * (R - 1.8);
      const x = Math.cos(a) * r, z = Math.sin(a) * r, w = 0.8 + rng.next() * 0.35, d = 0.72 + rng.next() * 0.25;
      if (!free(x, z, Math.max(w, d) * 0.65 + 0.3) || unbuildable(x, z)) continue;
      occupy(x, z, Math.max(w, d) * 0.65 + 0.3); plots.push({ x, z, w, d, ang: rng.next() * TAU });
    }
    const done = Math.floor(prog * plots.length);
    plots.forEach((pl, i) => {
      if (i < done) { top = Math.max(top, placeHouse(S.house, pl.x, pl.z, pl.ang, pl.w, pl.d) + ground(pl.x, pl.z)); return; }
      const gc = ground(pl.x, pl.z);
      let gmin = gc; for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) gmin = Math.min(gmin, ground(pl.x + ox * pl.w / 2, pl.z + oz * pl.d / 2));
      if (i === done) { houseFrame(b, P, pl.x, pl.z, gc, pl.ang, pl.w, pl.d, prog * plots.length - done + 0.2, gc - gmin + 0.05); top = Math.max(top, gc + 1.1); }
      else stakes(b, P, pl.x, pl.z, ground, pl.ang, pl.w, pl.d);
    });
    if (prog >= 0.5) { well(b, P, 0, 0, ground(0, 0), 0.6); occupy(0, 0, 0.8); }
    else { campfire(b, P, 0, 0, ground(0, 0), out); occupy(0, 0, 0.9); }
    // timber and the stone for the hearths, less of it as the work goes on
    for (let k = 0; k < 3 - Math.floor(prog * 2); k++) {
      const a = rng.next() * TAU, r = R + 0.8 + rng.next() * 1.2, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!free(x, z, 0.7) || unbuildable(x, z)) continue; occupy(x, z, 0.7); logPile(b, P, x, z, ground(x, z), rng.next() * TAU, 3);
    }
    b.setRect(ATLAS.mud).setColor(P.stone);
    for (let k = 0; k < 6; k++) { const a = rng.next() * TAU, r = R + 1 + rng.next() * 1.5, x = Math.cos(a) * r, z = Math.sin(a) * r; if (!unbuildable(x, z)) b.blob(x, ground(x, z) + 0.04, z, 0.13, 0.09, 0.12, 0); }
    // the people's tents, fewer as the roofs go up
    const cloth = [L('#cdbf9c'), L('#a89a7a'), L('#8f7a5a'), L('#d8cba9')];
    for (let k = 0; k < 5 - Math.floor(prog * 4); k++) {
      const a = rng.next() * TAU, r = R + 2.2 + rng.next() * 1.6, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!free(x, z, 0.6) || unbuildable(x, z)) continue; occupy(x, z, 0.6);
      top = Math.max(top, tent(b, P, x, z, ground(x, z), 0.42 + rng.next() * 0.15, rng.pick(cloth), -a, rng.chance(0.5)));
    }
    // the founder's banner where the first stake went in
    banner(0.9, 0.2, ground(0.9, 0.2), 1.5, 0.6, 0.42);
    radius = R + 3;
  } else if (kind === 'village') {
    const R = radius;
    // centre: well (or yurt-ring for steppe)
    well(b, P, 0, 0, ground(0, 0), 0.6); occupy(0, 0, 0.8);
    const n = Math.round(5 + size * 10);
    let placed = 0, tries = 0;
    while (placed < n && tries++ < 200) {
      const a = rng.next() * TAU, r = 1.6 + Math.sqrt(rng.next()) * (R - 1.6);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const w = 0.75 + rng.next() * 0.5, d = 0.7 + rng.next() * 0.35;
      const rr = Math.max(w, d) * (S.house === 'longhall' ? 1.0 : 0.65);
      if (!free(x, z, rr + 0.25)) continue;
      occupy(x, z, rr + 0.25);
      top = Math.max(top, placeHouse(S.house, x, z, rng.next() * TAU, w, d) + ground(x, z));
      placed++;
    }
    // mill / corral / palms
    const ma = rng.next() * TAU, mr = R + 1.5;
    const mx = Math.cos(ma) * mr, mz = Math.sin(ma) * mr;
    if (S.mill) { top = Math.max(top, windmill(b, P, S, rng, mx, mz, ground(mx, mz), 0.6, out)); }
    else if (culture === 'steppe') { fenceLoop(b, P, mx, mz, 1.6, ground, 12); }
    for (let k = 0; k < 3 + Math.round(size * 3); k++) {
      const a = rng.next() * TAU, r = R + 2 + rng.next() * 4, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (free(x, z, 0.4)) { occupy(x, z, 0.4); if (culture !== 'desert') haystack(b, P, x, z, ground(x, z)); }
    }
    if (rng.chance(0.6) && culture !== 'steppe') {
      const a = rng.next() * TAU; fenceLoop(b, P, Math.cos(a) * (R + 3), Math.sin(a) * (R + 3), 1.3, ground, 10);
    }
    // small owner banner on a pole by the well
    banner(0.7, 0.3, ground(0.7, 0.3), 1.3, 0.55, 0.38);
    radius = R + 2;
  } else {
    top = landmark(b,P,kind,ground,out,rng);
    if (kind === 'hideout') radius = 3.5;
  }

  yield 0;
  if(desc.yurt && kind==='village'){
    for(let i=0;i<20;i++){
      const a=i*TAU/20, r=radius+3.8;
      const x=Math.cos(a)*r,z=Math.sin(a)*r;
      // Check the edges too: a dry centre does not keep a skirt off the
      // river, and a haystack can stand in this same outer ring.
      const sites=[[x,z,.82],[x-1.55,z+.3,.53],[x+1.55,z+.3,.53],[x,z+1.82,1.08]];
      const beds=[];
      for(const [u,v,radius] of sites){
        if(!free(u,v,radius+.08)) break;
        const points=[[u,v]];
        for(let k=0;k<12;k++){
          const t=k*TAU/12;
          points.push([u+(radius+.06)*Math.cos(t),v+(radius+.06)*Math.sin(t)]);
        }
        if(points.some(([px,pz])=>unbuildable(px,pz))) break;
        const heights=points.map(([px,pz])=>ground(px,pz));
        const hi=Math.max(...heights), lo=Math.min(...heights);
        if(hi-lo>.42 || Math.abs(hi-ground(x,z))>.5) break;
        beds.push({u,v,radius,lo,hi});
      }
      if(beds.length!==sites.length)continue;
      for(const [j,{u,v,radius,lo,hi}] of beds.entries()){
        // Packed earth fills the gap under the downslope hem.
        if(hi-lo>.03){
          b.setRect(ATLAS.stone).setColor(mulColor(P.stone,.78));
          b.cylinder(u,lo-.1,v,radius+.06,radius+.03,hi-lo+.11,12,true);
        }
        if(j===3) campfire(b,P,u,v,hi+.01,out);
        else tent(b,P,u,v,hi+.04,radius,L(j?'#b38050':'#ebddbd'),-a);
      }
      break;
    }
  }
  // Only plant once the whole block has been laid out. In particular a long
  // hall's roof extends beyond the nominal plot, as does a small yurt's felt.
  const wallRadius=settlementRadius(kind,size);
  for (const {lx,lz,ca,sa,w,d,shape} of gardens) {
    const tall=shape%2===1, clearance=tall ? .23 : .386;
    const dx=(S.house==='longhall' ? .8 : .5)*w+clearance;
    const dz=d*.5+clearance+.128;
    for (const side of [-1,1,0]) {
      const depth=side?dz:dz+.328;
      const x=lx+side*ca*dx-sa*depth, z=lz-side*sa*dx-ca*depth;
      if (!free(x,z,clearance) || unbuildable(x,z)) continue;
      const y=ground(x,z);
      if (kind==='town' && Math.abs(Math.hypot(x,z)-wallRadius)<.859) continue;
      occupy(x,z,clearance);
      b.push().translate(x,y,z);
      b.setColor(P.wood).setRect(ATLAS.wood).cylinder(0,-.25,0,.055,.04,1,5,false);
      if (P.craft) orchard(b,P,tall,shape);
      else b.setRect(null).setColor(L(tall?'#274535':'#5f762b')).blob(0,tall?1.17:.89,0,tall ? .21 : .42,tall ? .97 : .51,tall ? .22 : .39,1,shape%29);
      b.pop();
      break;
    }
  }
  // Civic annexes occupy separate plots outside the curtain wall. Sample the
  // full foundation and sink the plinth to the lowest corner, even on a slope.
  for(const [kind,side] of [[desc.waqf,1],[desc.saray?'inn':null,-1]]){
    if(!kind)continue;
    const inn=kind==='inn',d=inn?2.2:1.4;
    const bearing=gate??townBearing(desc);
    for(let i=0;i<9;i++){
      const theta=bearing+side*(.52+i*.26),reach=radius+d+1.3;
      const x=reach*Math.cos(theta),z=reach*Math.sin(theta);
      const plots=[-d,0,d].flatMap(dx=>[-d,0,d].map(dz=>[x+dx,z+dz]));
      if(plots.some(([a,b])=>unbuildable(a,b)))continue;
      const heights=plots.map(([a,b])=>ground(a,b)),hi=Math.max(...heights),lo=Math.min(...heights);
      if(hi-lo>1.1)continue;
      b.push().translate(x,hi+.09,z);
      if (P.craft) annex(b,P,kind);
      b.setRect(ATLAS.stone).setColor(P.stone);
      b.box(0,lo-hi-.25,0,d*2,hi-lo+.25,d*2);
      if(inn){
        for(const sign of [-1,1]){
          b.box(sign*1.7,0,0,.94,1.32,4.24);
          b.box(0,0,sign*1.7,2.5,1.32,.92);
        }
        b.box(0,0,1.8,1.56,1.88,.8);
        b.setRect(ATLAS.wood).setColor(P.wood);b.box(0,0,2.22,.84,1.4,.08);
        for(const sign of [-1,1]){
          b.setRect(ATLAS.slate).setColor(L('#a45d42'));
          b.box(sign*1.7,1.32,0,1.03,.14,4.35);b.box(0,1.32,sign*1.7,2.5,.12,.99);
          b.setRect(ATLAS.wood).setColor(P.wood);
          for(let k=-1;k<=1;k++)b.box(1.17*sign,0,k,.09,1.35,.1);
        }
        out.glow(x,hi+1.1,z+2.4,.45);
      } else {
        const roof={water:'#50a297',school:'#3a7892',kitchen:'#ad6146',clinic:'#f2e1b9',bridge:'#bb863a',library:'#528d73'}[kind];
        b.cylinder(0,0,0,1.24,1.24,.28,12,true);
        if(kind==='water'||kind==='bridge'){
          for(const a of [-.62,.62])for(const k of [-.62,.62])b.cylinder(a,.28,k,.09,.09,1.36,7,false);
          b.setRect(null).setColor(L('#568a93'));b.cylinder(0,.28,0,.74,.74,.1,10,true);
        }else{
          b.box(0,.22,0,1.98,1.45,1.98);
          b.setRect(ATLAS.wood).setColor(P.wood);b.box(0,.26,1,.52,1.08,.06);
          for(const a of [-.71,.71])b.box(a,.86,1,.23,.42,.06);
          if(kind==='kitchen'){
            // A flue above the dome, with the smoke attached to its lip.
            b.setRect(ATLAS.stone).setColor(P.stone);
            b.box(.75,1.69,-.75,.25,1,.25);
            b.box(.75,2.66,-.75,.32,.09,.32);
            out.smoke(x+.75,hi+.09+2.75,z-.75);
          }
        }
        b.setRect(ATLAS.copper).setColor(L(roof));
        b.cylinder(0,1.62,0,1.36,1.36,.16,12,true);b.dome(0,1.78,0,1.2,12,4,1.4,.82);
        b.setRect(null).setColor(L('#edbe64'));b.cone(0,2.7,0,.1,.38,6);
      }
      b.pop();
      break;
    }
  }
  // ---- siege camp
  if (desc.underSiege && (kind === 'town' || kind === 'castle' || kind === 'village')) {
    const R = radius + 5;
    const a0 = rng.next() * TAU;
    const cloth = [L('#8a3a2a'), L('#d8cba9'), L('#6b2a2a'), L('#a89a7a')];
    for (let k = 0; k < 14; k++) {
      const a = a0 + (k / 14) * Math.PI * 1.3, r = R + rng.next() * 4;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const width=.42+rng.next()*.2, dye=rng.pick(cloth), ridge=rng.chance(.4);
      if(!unbuildable(x,z))tent(b,P,x,z,ground(x,z),width,dye,-a,ridge);
    }
    const place=(a,r,draw,variant)=>{
      const x=Math.cos(a)*r,z=Math.sin(a)*r;
      if(unbuildable(x,z))return;
      const y=ground(x,z);
      if(draw===campfire)campfire(b,P,x,z,y,out);
      else draw(b,P,x,z,y,draw===siegeTower?Math.PI-a:-a,variant);
    };
    for(let k=0;k<3;k++)place(a0+.3+k*.4,R-2.2,campfire);
    for(let k=0;k<2;k++)place(a0+.15+k*.85,R-3.2,trebuchet);
    place(a0+.6,radius+.91,siegeTower);
    for(let k=0;k<10;k++)place(a0-.2+k*.17,R-1,earthwork,k);
    radius = R + 4;
  }
  // ---- raid fires
  if (desc.raided && houses.length) {
    const nf = Math.min(houses.length, 3 + Math.round(houses.length * 0.25));
    for (let k = 0; k < nf; k++) {
      const h = houses[(k * 7919 + 3) % houses.length];
      out.fire(h.x, h.top - 0.2, h.z, 1.5 + rng.next() * 0.8);
      out.fire(h.x + 0.2, h.top - 0.4, h.z - 0.15, 1.0);
      out.smoke(h.x, h.top + 0.4, h.z); out.smoke(h.x, h.top + 0.9, h.z);
      out.ember(h.x, h.top, h.z);
    }
  }
  if (desc.harbour && kind === 'town') {
    yield;
    const coast = { ...P, craft: !desc.coarse && (desc.coastClose ?? P.craft) };
    harbourMesh(b, desc, coast, baseY, ground, banners, out);
  }
  const plan = houses.length ? { radius: settlementRadius(kind,size), gate, houses, lamps: emitters } : null;
  return { arrays: b.arrays(), emitters, banners, radius, top, baseY, triCount: b.triCount, houses: houses.length, plan };
}

// Runs the generator to completion (pure, synchronous).
export function buildSettlementArrays(desc, heightFn, hs = HEIGHT_SCALE) {
  const g = settlementGen(desc, heightFn, hs);
  let r;
  do { r = g.next(); } while (!r.done);
  return r.value;
}

// ===================================================================== scene layer
const _bannerGeoCache = new Map();
export function bannerGeometry(w, h) {
  const k = w.toFixed(2) + 'x' + h.toFixed(2);
  let g = _bannerGeoCache.get(k);
  if (!g) { g = new THREE.PlaneGeometry(w, h, 8, 4); g.translate(w / 2, -h / 2, 0); _bannerGeoCache.set(k, g); }
  return g;
}
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

function geomSig(d) {
  const h = d.harbour, port = h ? [h.x,h.y,h.dx,h.dy,h.island?.id,h.island?.x,h.island?.y].join(',') : '';
  return [port, d.kind, d.culture, Math.round((+d.size || 0) * 8), Number.isFinite(d.building) ? 'b' + d.building : '', (+d.x || 0).toFixed(1), (+d.y || 0).toFixed(1), d.underSiege ? 1 : 0, d.raided ? 1 : 0, d.waqf || '', +!!d.saray, +!!d.yurt].join('|');
}

export class SettlementLayer {
  constructor(scene, U, atlas, heightFn, hs = HEIGHT_SCALE) {
    this.scene = scene; this.U = U; this.atlas = atlas; this.heightFn = heightFn; this.hs = hs;
    this.entries = new Map();
    this.group = new THREE.Group(); this.group.name = 'settlements';
    scene.add(this.group);
    this.hoverId = null;
    this.emitterVersion = 0;
  }
  // Returns rects [x0,y0,x1,y1] whose fields/vegetation must refresh.
  setList(list) {
    const rects = [];
    const seen = new Set();
    for (const d of Array.isArray(list) ? list : []) {
      if (!d || d.id == null || !Number.isFinite(+d.x) || !Number.isFinite(+d.y)) continue;
      const id = String(d.id);
      seen.add(id);
      const sig = geomSig(d);
      let e = this.entries.get(id);
      if (!e) {
        e = { id, desc: d, sig: null, group: new THREE.Group(), mesh: null, mat: null, banners: [], pending: null, emitters: [], radius: settlementRadius(d.kind, d.size), top: 2, baseY: 0, bannerKey: null };
        e.group.name = 'settlement:' + id;
        this.entries.set(id, e);
      }
      const prev = e.desc;
      e.desc = d;
      if (e.desired !== sig) {
        e.desired = sig;
        e.pending = null;
        const r = settlementRadius(d.kind, d.size) + 40;
        rects.push([+d.x - r, +d.y - r, +d.x + r, +d.y + r]);
        if (prev && prev !== d && (prev.x !== d.x || prev.y !== d.y)) { const pr = settlementRadius(prev.kind, prev.size) + 40; rects.push([prev.x - pr, prev.y - pr, prev.x + pr, prev.y + pr]); }
      }
      if (!!(prev && prev.hidden) !== !!d.hidden && e.sig === sig) rects.push([+d.x - 50, +d.y - 50, +d.x + 50, +d.y + 50]);
      e.group.visible = !d.hidden;
      // banner texture / owner colour changes do not need a rebuild
      const bk = (d.bannerCanvas ? 'c' : '') + (d.ownerColor || '');
      if (e.bannerKey !== bk || (d.bannerCanvas && e._bannerCanvas !== d.bannerCanvas)) this._updateBannerMaterial(e);
      if (e.mat) e.mat.uniforms.uBurn.value = d.raided ? 0.65 : 0;
    }
    for (const [id, e] of this.entries) if (!seen.has(id)) {
      const d = e.desc; const r = e.radius + 40; rects.push([d.x - r, d.y - r, d.x + r, d.y + r]);
      this._dispose(e); this.entries.delete(id); this.emitterVersion++;
    }
    return rects;
  }
  _bannerTex(d) {
    if (d.bannerCanvas) return bannerTextureFromCanvas(d.bannerCanvas);
    return bannerTextureFromColor(d.ownerColor || '#7a1f1f', hashStr(String(d.ownerColor || d.id)));
  }
  _updateBannerMaterial(e) {
    const d = e.desc;
    e.bannerKey = (d.bannerCanvas ? 'c' : '') + (d.ownerColor || '');
    e._bannerCanvas = d.bannerCanvas || null;
    if (e.bannerMat) {
      const tex = this._bannerTex(d);
      e.bannerMat.uniforms.uMap.value = tex; e.bannerMat.uniforms.uUseMap.value = tex ? 1 : 0;
      e.bannerMat.uniforms.uColor.value.setRGB(...hexToLinear(d.ownerColor || '#7a1f1f'));
      if (d.bannerCanvas && tex) tex.needsUpdate = true;
    }
  }
  _finish(e, res) {
    const d = e.pending.desc;
    if (!e.group.parent) this.group.add(e.group);
    if (e.mesh) { e.group.remove(e.mesh); e.mesh.geometry.dispose(); }
    for (const bm of e.banners) e.group.remove(bm); // shared bannerGeometry cache
    e.banners = [];
    const geo = arraysToGeometry(res.arrays);
    if (!e.mat) e.mat = createObjectMaterial(this.U, this.atlas);
    e.mat.uniforms.uBurn.value = d.raided ? 0.65 : 0;
    e.mesh = new THREE.Mesh(geo, e.mat);
    e.mesh.layers.enable(SUN_LAYER);
    e.mesh.userData.settlementId = e.id;
    e.group.add(e.mesh);
    e.group.position.set(+d.x, res.baseY, +d.y);
    e.group.updateMatrixWorld(true);
    e.radius = res.radius; e.top = res.top; e.baseY = res.baseY;
    e.emitters = res.emitters;
    e.plan = res.plan;
    if (res.banners.length) {
      if (!e.bannerMat) { const tex = this._bannerTex(d); e.bannerMat = createBannerMaterial(this.U, tex, hexToLinear(d.ownerColor || '#7a1f1f'), 1); }
      for (const a of res.banners) {
        const m = new THREE.Mesh(bannerGeometry(a.w, a.h), e.bannerMat);
        m.position.set(a.x, a.y, a.z);
        e.group.add(m); e.banners.push(m);
      }
      this._updateBannerMaterial(e);
    }
    e.detail = e.pending.detail;
    e.close = e.pending.close;
    e.coastClose = e.pending.coastClose;
    e.sig = e.pending.sig;
    e.pending = null;
    this.emitterVersion++;
  }
  update(deadline, camPos, windAngle, focusPos = null) {
    // progress pending builds: nearest to camera look-at target first (so starting/centered towns finish first)
    const fx = focusPos ? focusPos.x : camPos.x;
    const fz = focusPos ? focusPos.y : camPos.z;
    const pend = [];
    const zoom = focusPos?.zoom ?? Math.hypot(camPos.x-fx,camPos.z-fz,camPos.y);
    for (const e of this.entries.values()) {
      const dist = Math.hypot(e.desc.x - fx, e.desc.y - fz);
      const range = Math.max(dist, zoom*.8);
      const detail = settlementDetail(e.desc.kind,range,e.detail);
      if (!detail) {
        e.pending = null;
        if (e.mesh) {
          this._dispose(e);
          e.group.clear();
          e.mesh = e.mat = e.bannerMat = e.sig = null;
          e.emitters = []; e.detail = 0; e.close = false; e.coastClose = false; e.plan = null;
          this.emitterVersion++;
        }
        continue;
      }
      // Only the closest sites carry facade relief. Hysteresis keeps a pan
      // along the threshold from constantly rebuilding the same settlement.
      const close = detail===2 && range<(e.close?66:48);
      // The pier and offshore island can both be well beyond the city's
      // detail radius. Approaching them should not rebuild ornate city walls.
      const port=e.desc.harbour, nearCoast=e.coastClose ? 47 : 34;
      const coastClose=!!port && detail===2 && zoom*.8<nearCoast &&
        (Math.hypot(port.x-fx,port.y-fz)<nearCoast ||
         (!!port.island && Math.hypot(port.island.x-fx,port.island.y-fz)<nearCoast));
      if (e.detail === detail && e.close === close && e.coastClose === coastClose && e.sig === e.desired) { e.pending = null; continue; }
      if (!e.pending || e.pending.detail !== detail || e.pending.close !== close || e.pending.coastClose !== coastClose) {
        const d = { ...e.desc, coarse:detail===1, close, coastClose };
        e.pending = { sig: e.desired, gen: settlementGen(d, this.heightFn, this.hs), desc: d, detail, close, coastClose };
      }
      const bias = e.desc.kind === 'town' ? 0.72 : e.desc.kind === 'castle' ? 0.85 : 1.0;
      pend.push([dist * bias, e]);
    }
    pend.sort((a, b) => a[0] - b[0]);
    let first = true;
    for (const [, e] of pend) {
      if (!first && now() > deadline) break;
      first = false;
      let r;
      try {
        do { r = e.pending.gen.next(); } while (!r.done && now() < deadline);
      } catch (err) {
        console.warn('[MapRenderer] settlement build failed', e.id, err);
        e.detail = e.pending.detail; e.close = e.pending.close; e.coastClose = e.pending.coastClose;
        e.sig = e.pending.sig; e.pending = null; continue;
      }
      if (r && r.done) this._finish(e, r.value);
      else break;
    }
    // distance culling + banner orientation
    for (const e of this.entries.values()) {
      if (!e.mesh) continue;
      const d = Math.hypot(e.desc.x - camPos.x, e.desc.y - camPos.z, e.baseY - camPos.y);
      const maxD = e.desc.kind === 'town' ? 9000 : e.desc.kind === 'castle' ? 6000 : e.desc.kind === 'village' ? 3200 : 1200;
      e.mesh.visible = d < maxD;
      for (const b of e.banners) { b.visible = d < Math.min(maxD, 2200); b.rotation.y = -windAngle; }
    }
  }
  // World-space emitters near a point (for the particle field)
  emittersNear(cx, cz, maxDist) {
    const out = [];
    for (const e of this.entries.values()) {
      if (!e.mesh || e.desc.hidden) continue;
      const d = e.desc;
      if (Math.hypot(d.x - cx, d.y - cz) > maxDist + e.radius) continue;
      for (const m of e.emitters) out.push({ x: m.x + d.x, y: m.y + e.baseY, z: m.z + d.y, type: m.type, size: m.size });
    }
    return out;
  }
  pickables() {
    const out = [];
    for (const e of this.entries.values()) {
      if (e.desc.hidden || !e.group.visible) continue;
      const r = Math.max(2.5, e.radius * (e.desc.kind === 'town' ? 0.75 : 0.8));
      out.push({ id: e.desc.id, kind: e.desc.kind, x: e.desc.x, y: e.baseY + Math.min(e.top, r) * 0.5, z: e.desc.y, r, type: 'settlement' });
      const h = e.desc.harbour;
      if (h) {
        const port = { id:e.desc.id, kind:e.desc.kind, type:'settlement', y:1 };
        out.push({ ...port, x:h.x+5.35*h.dx-1.5*h.dy, z:h.y+5.35*h.dy+1.5*h.dx, r:2.55 });
        if (h.island) out.push({ ...port, x:h.island.x, z:h.island.y, r:4.8 });
      }
    }
    return out;
  }
  setHover(id) {
    if (this.hoverId === id) return;
    const old = this.entries.get(String(this.hoverId));
    if (old && old.mat) old.mat.uniforms.uHighlight.value.setRGB(0, 0, 0);
    if (old && old.bannerMat) old.bannerMat.uniforms.uHighlight.value.setRGB(0, 0, 0);
    this.hoverId = id;
    const e = this.entries.get(String(id));
    if (e && e.mat) e.mat.uniforms.uHighlight.value.setRGB(0.05, 0.045, 0.03);
    if (e && e.bannerMat) e.bannerMat.uniforms.uHighlight.value.setRGB(0.05, 0.045, 0.03);
  }
  get(id) { return this.entries.get(String(id)) || null; }
  pendingCount() { let n = 0; for (const e of this.entries.values()) if (e.pending) n++; return n; }
  _dispose(e) {
    if (e.mesh) e.mesh.geometry.dispose();
    e.banners = [];
    if (e.mat) e.mat.dispose();
    if (e.bannerMat) e.bannerMat.dispose();
    this.group.remove(e.group);
  }
  dispose() {
    for (const e of this.entries.values()) this._dispose(e);
    this.entries.clear();
    this.scene.remove(this.group);
  }
}
