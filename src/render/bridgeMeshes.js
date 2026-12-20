// Bridges on the campaign map: one span per town or castle that stands by a river (see World.siteBridge).
// buildBridgeArrays() is pure (Node-testable). Each people builds its own kind: round stone arches with
// cutwaters, pointed arches, timber trestles, or a road of boats lashed side by side.
// Local space: origin at the middle of the span on the water line, +X along the deck from the town end.

import { SUN_LAYER } from './sunShadows.js';
import * as THREE from '../vendor/three.module.js';
import { RNG, hashStr } from '../core/rng.js';
import { CULTURES } from '../data/cultures.js';
import { MeshBuilder, hexToLinear, mulColor, mixColor, arraysToGeometry } from './meshBuilder.js';
import { ATLAS } from './textures.js';
import { createObjectMaterial } from './shaders.js';
import { HEIGHT_SCALE } from './terrain.js';
import { bridgeDeckAt } from '../world/worldgen.js';
import { beam } from './mapCraft.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const L = (h) => hexToLinear(h);
export const DECK_W = 1.9;

// A recessed bilge between curved gunwales. Local +Z follows the current.
function pontoon(b, hull, plank, rope, craft) {
  const sections=[[-1.64,.028,.223],[-1.25,.32,.044],[-.82,.47,0],[.82,.47,0],[1.25,.32,.044],[1.64,.028,.223]];
  for(const s of [-1,1]){
    for(let j=1;j<sections.length;j++){
      const [z,w,h]=sections[j-1], [v,r,y]=sections[j];
      const a=[s*w,h,z], c=[s*r,y,v], d=[s*r*.53,y-.42,v*.86], e=[s*w*.53,h-.42,z*.86];
      b.setRect(ATLAS.wood).setColor(hull);
      if(s>0)b.quad(a,c,d,e);else b.quad(e,d,c,a);
      b.setColor(mulColor(plank,.64));
      if(s>0)b.quad(e,d,c,a);else b.quad(a,c,d,e);
      b.setColor(plank);
      beam(b,a,c,.046,.056);
    }
    if(craft){
      b.box(0,.015,1.17*s,.636,.048,.11);
      b.setRect(null).setColor(rope);
      for(const t of [-1,1])beam(b,[0,.19,1.58*s],[.32*t,.11,.895*s],.024);
    }
  }
  b.setRect(ATLAS.wood).setColor(hull).box(0,-.19,0,.53,.062,2.38);
}

function lantern(b,x,y,z){
  b.setRect(null).setColor(L('#f8bb62')).setAnim(.95).cylinder(x,y,z,.079,.1,.176,6);
  b.setAnim().setColor(L('#463424')).cylinder(x,y-.035,z,.108,.102,.048,6);
  b.lathe(x,y+.166,z,[[.134,0],[.064,.066],[.028,.07],[0,.142]],6);
  for(const s of [-1,1])b.box(x+.085*s,y,z,.019,.18,.026);
}

// a prism slice between xa and xb: bottom and top may slope, sides at z0..z1
function slice(b, xa, xb, ba, bb, ta, tb, z0, z1, topRect, topColor, sideRect, sideColor) {
  b.setRect(sideRect).setColor(sideColor);
  b.quad([xa, ba, z1], [xb, bb, z1], [xb, tb, z1], [xa, ta, z1], [0, ba], [xb - xa, bb], [xb - xa, tb], [0, ta]);
  b.quad([xb, bb, z0], [xa, ba, z0], [xa, ta, z0], [xb, tb, z0], [0, bb], [xb - xa, ba], [xb - xa, ta], [0, tb]);
  b.quad([xa, ba, z0], [xb, bb, z0], [xb, bb, z1], [xa, ba, z1], [0, 0], [xb - xa, 0], [xb - xa, z1 - z0], [0, z1 - z0]);
  b.setRect(topRect).setColor(topColor);
  b.quad([xa, ta, z1], [xb, tb, z1], [xb, tb, z0], [xa, ta, z0], [0, 0], [xb - xa, 0], [xb - xa, z1 - z0], [0, z1 - z0]);
}
// the closing faces at the two ends of a run of slices
function endCap(b, x, bot, top, z0, z1, flip) {
  if (flip) b.quad([x, bot, z0], [x, bot, z1], [x, top, z1], [x, top, z0]);
  else b.quad([x, bot, z1], [x, bot, z0], [x, top, z0], [x, top, z1]);
}

// broken: a flood has carried away a stretch of the span (World.bridgesOut): the deck stops in jagged ends,
// rubble or planks lie in the stream below, and a barricade of crossed poles closes each end.
export function buildBridgeArrays(br, hs = HEIGHT_SCALE, broken = false, craft = true) {
  const b = new MeshBuilder();
  const rng = new RNG(hashStr(br.id));
  const C = CULTURES[br.culture] || CULTURES.west;
  const stone = L(C.stone), wood = L(C.wood);
  const len = br.len, half = len / 2, W = DECK_W, hw = W / 2;
  const deck = (x) => bridgeDeckAt(br, (x + half) / len) * hs;
  const over = 2.4, wl = Math.max(1, len - over * 2); // the stretch over the water
  const emitters = [];
  const glow = (x, y, z, s = 1) => emitters.push({ x, y, z, type: 2, size: s });
  const step = 0.35;
  const xs = []; for (let x = -half; x < half - 1e-6; x += step) xs.push(x); xs.push(half);
  // the gap a flood tore out of the span, somewhere over the water (never the same place twice)
  const grng = new RNG(hashStr(br.id + ':gap'));
  const gw = broken ? clamp(wl * (0.22 + grng.next() * 0.14), 1.6, 9) : 0, gc = broken ? (grng.next() - 0.5) * Math.max(0, wl - gw) * 0.7 : 0;
  const g0 = gc - gw / 2, g1 = gc + gw / 2;
  const gap = (xa, xb) => broken && (xa + xb) / 2 > g0 && (xa + xb) / 2 < g1;
  if (broken) { for (let i = xs.length - 1; i >= 0; i--) if (xs[i] > g0 && xs[i] < g1) xs.splice(i, 1); xs.push(g0, g1); xs.sort((a, b) => a - b); }

  if (br.style === 'stone' || br.style === 'pointed') {
    const pointed = br.style === 'pointed';
    const n = clamp(Math.round(wl / (pointed ? 3.8 : br.culture === "empire" ? 2.9 : 3.3)), 1, 14), pw = n > 1 ? 0.55 : 0;
    const aw = (wl - (n - 1) * pw) / n, ahw = aw / 2, spring = 0.12;
    const centers = []; for (let k = 0; k < n; k++) centers.push(-wl / 2 + ahw + k * (aw + pw));
    const intrados = (x) => {
      for (const c of centers) {
        const u = Math.abs(x - c) / ahw; if (u >= 1) continue;
        const ar = Math.max(0.3, Math.min(pointed ? ahw * 1.35 : ahw, deck(c) - 0.42 - spring));
        return spring + ar * (pointed ? Math.sqrt(1 - u) : Math.sqrt(1 - u * u));
      }
      return -1.3; // pier or abutment: solid down into the riverbed
    };
    const face = mulColor(stone, 0.92 + rng.next() * 0.1), road = L('#9a9184');
    const sideRect = br.culture === 'empire' ? ATLAS.ashlar : ATLAS.stone;
    for (let i = 0; i < xs.length - 1; i++) {
      const xa = xs[i], xb = xs[i + 1]; if (gap(xa, xb)) continue;
      // follow the arch exactly at its springing: sample the intrados a hair inside the slice
      slice(b, xa, xb, intrados(xa + 1e-3), intrados(xb - 1e-3), deck(xa), deck(xb), -hw, hw, ATLAS.cobble, road, sideRect, face);
      // parapets, a darker coping on top
      for (const s of [-1, 1]) {
        const z0 = s < 0 ? -hw : hw - 0.18, z1 = s < 0 ? -hw + 0.18 : hw;
        slice(b, xa, xb, deck(xa), deck(xb), deck(xa) + 0.34, deck(xb) + 0.34, z0, z1, sideRect, mulColor(face, 0.8), sideRect, mulColor(face, 0.95));
        if(craft){
          const cap=mulColor(stone,1.03+(i%3)*.072);
          slice(b,xa,xb,deck(xa)+.335,deck(xb)+.335,deck(xa)+.408,deck(xb)+.408,z0-.037,z1+.037,ATLAS.plaster,cap,ATLAS.plaster,cap);
        }
      }
    }
    b.setRect(sideRect).setColor(face);
    endCap(b, -half, -1.3, deck(-half), -hw, hw, false); endCap(b, half, -1.3, deck(half), -hw, hw, true);
    if (broken) {
      // the torn faces, a ragged crown of stones on each, and the fallen arch heaped in the stream
      b.setRect(sideRect).setColor(mulColor(face, 0.8));
      endCap(b, g0, intrados(g0 - 1e-3), deck(g0) + 0.34, -hw, hw, true); endCap(b, g1, intrados(g1 + 1e-3), deck(g1) + 0.34, -hw, hw, false);
      for (const [ex, sg] of [[g0, -1], [g1, 1]]) for (let k = 0; k < 4; k++) {
        const z = -hw + 0.2 + k * (W - 0.4) / 3, hgt = 0.12 + grng.next() * 0.35;
        b.push().translate(ex + sg * 0.12, deck(ex) - 0.1, z).rotateZ((grng.next() - 0.5) * 0.6).rotateY(grng.next());
        b.box(0, 0, 0, 0.32, hgt, 0.3, 1); b.pop();
      }
      b.setColor(mulColor(face, 0.7));
      const nrub = 7 + Math.floor(gw * 1.5);
      for (let k = 0; k < nrub; k++) {
        const x = g0 + 0.2 + grng.next() * (gw - 0.4), z = (grng.next() - 0.35) * (W + 1.6), sz = 0.22 + grng.next() * 0.38;
        b.push().translate(x, -0.55 + grng.next() * 0.45, z).rotateY(grng.next() * 3).rotateZ((grng.next() - 0.5) * 1.1).rotateX((grng.next() - 0.5) * 0.9);
        b.box(0, 0, 0, sz * 1.3, sz, sz, 1); b.pop();
      }
    }
    // a ring of darker voussoirs round each arch, on both faces
    b.setRect(sideRect).setColor(mulColor(face, 0.72));
    for (const c of centers) {
      const m = 9;
      for (let k = 0; k < m; k++) {
        const xa = c - ahw + (k / m) * aw, xb = c - ahw + ((k + 1) / m) * aw;
        if (broken && xb > g0 && xa < g1) continue;
        const ia = intrados(clamp(xa, c - ahw + 1e-3, c + ahw - 1e-3)), ib = intrados(clamp(xb, c - ahw + 1e-3, c + ahw - 1e-3));
        for (const z of [-hw - 0.02, hw + 0.02]) {
          const zz = z < 0 ? [z, z + 0.04] : [z - 0.04, z];
          const key=k===4, tint=mulColor(face,key?1.34:.9+(k%2)*.17), rise=key?.345:.222;
          slice(b, xa, xb, ia, ib, ia+rise, ib+rise, zz[0], zz[1], ATLAS.plaster,tint,ATLAS.plaster,tint);
        }
      }
    }
    // cutwaters (pointed starlings) on the upstream and downstream faces of every pier
    b.setRect(sideRect).setColor(mulColor(face, 0.85));
    for (let k = 0; k < n - 1; k++) {
      const px = centers[k] + ahw + pw / 2;
      if(broken && px>g0 && px<g1)continue;
      for (const s of [-1, 1]) {
        const top=deck(px)*.64;
        b.setRect(sideRect).setColor(mulColor(face,.85));
        b.push().translate(px,0,s*hw).rotateY(Math.PI/4);
        b.box(0,-1.3,0,.427,1.3+top,.427);
        b.setRect(ATLAS.plaster).setColor(face).box(0,top,0,.48,.078,.48);
        b.cone(0,top+.07,0,.338,.25,4,1,Math.PI/4);
        b.pop();
      }
    }
    // a statue or an obelisk at each end on an empire bridge, lamp posts elsewhere
    for (const ex of [-half + 0.3, half - 0.3]) for (const s of [-1, 1]) {
      const y = deck(ex);
      if (br.culture === 'empire') { b.setRect(ATLAS.ashlar).setColor(L('#e2d6bb')); b.box(ex, y, s * (hw - 0.09), 0.3, 0.55, 0.3, 1); b.cone(ex, y + 0.55, s * (hw - 0.09), 0.13, 0.7, 4, 1, Math.PI / 4); }
      else if (s > 0) {
        const z=hw-.09;
        b.setRect(ATLAS.wood).setColor(mulColor(wood,.6)).cylinder(ex,y,z,.073,.049,1,7);
        lantern(b,ex,y+1,z);
        glow(ex,y+1.08,z,.7);
      }
    }
  } else if (br.style === 'timber') {
    const plank = mulColor(wood, 0.95), dark = mulColor(wood, 0.62), t = 0.2;
    for (let i = 0; i < xs.length - 1; i++) {
      const xa = xs[i], xb = xs[i + 1], jitter = 0.9 + ((i * 7) % 5) * 0.04; if (gap(xa, xb)) continue;
      slice(b, xa, xb, deck(xa) - t, deck(xb) - t, deck(xa), deck(xb), -hw, hw, ATLAS.wood, mulColor(plank, jitter), ATLAS.wood, dark);
    }
    b.setRect(ATLAS.wood).setColor(dark);
    endCap(b, -half, deck(-half) - t, deck(-half), -hw, hw, false); endCap(b, half, deck(half) - t, deck(half), -hw, hw, true);
    if (broken) {
      endCap(b, g0, deck(g0) - t, deck(g0), -hw, hw, true); endCap(b, g1, deck(g1) - t, deck(g1), -hw, hw, false);
      // splintered planks hanging from the ends, more drifting downstream
      for (const [ex, sg] of [[g0, 1], [g1, -1]]) for (let k = 0; k < 3; k++) {
        b.setColor(mulColor(plank, 0.8 + k * 0.08));
        b.push().translate(ex, deck(ex) - 0.05, -hw + 0.35 + k * (W - 0.7) / 2).rotateZ(sg * (0.7 + grng.next() * 0.5));
        b.box(sg * 0.35, -0.04, 0, 0.8 + grng.next() * 0.4, 0.07, 0.26, 1); b.pop();
      }
      for (let k = 0; k < 6; k++) {
        b.setColor(mulColor(plank, 0.7 + grng.next() * 0.2));
        b.push().translate(g0 + grng.next() * gw, 0.03, hw + 0.4 + grng.next() * 3.2).rotateY(grng.next() * 3);
        b.box(0, 0, 0, 1.1 + grng.next() * 0.6, 0.08, 0.28, 1); b.pop();
      }
    }
    // trestles: paired piles, a cap beam and a cross brace
    const nb = Math.max(1, Math.round(wl / 2.4));
    for (let k = 0; k <= nb; k++) {
      const x = -wl / 2 + (k / nb) * wl, y = deck(x) - t;
      if (broken && x > g0 && x < g1) { // a trestle snapped: two stumps above the water, one pile leaning
        b.setRect(ATLAS.logs).setColor(mulColor(dark, 0.85));
        for (const s of [-1, 1]) b.cylinder(x, -1.3, s * (hw - 0.12), 0.12, 0.11, 1.3 + 0.35 + grng.next() * 0.3, 6, true, false, 1);
        b.push().translate(x, -0.2, hw + 0.3).rotateZ(0.9 + grng.next() * 0.4); b.cylinder(0, 0, 0, 0.1, 0.09, y * 0.9 + 0.8, 6, true, false, 1); b.pop();
        continue;
      }
      b.setRect(ATLAS.logs).setColor(dark);
      for (const s of [-1, 1]) b.cylinder(x, -1.3, s * (hw - 0.12), 0.12, 0.11, y + 1.3, 6, false, false, 1);
      b.setRect(ATLAS.wood).setColor(dark); b.box(x, y - 0.16, 0, 0.22, 0.16, W + 0.3, 1);
      if(craft)for(const s of [-1,1]){
        b.setRect(null).setColor(L('#b4925c')).cylinder(x,y-.289,s*(hw-.12),.129,.128,.094,8,false);
        b.setRect(ATLAS.wood).setColor(plank);
        for(const d of [-1,1]){
          const end=x+.68*d;
          if(!broken||Math.max(x,end)<=g0||Math.min(x,end)>=g1)
            beam(b,[x,y-.74,s*(hw-.12)],[end,deck(end)-.215,s*(hw-.12)],.102);
        }
      }
      b.push().translate(x, y * 0.45, 0).rotateX(Math.atan2(y + 0.2, W)); b.box(0, -0.06, 0, 0.08, 0.12, Math.hypot(W, y + 0.2) * 0.95, 1); b.pop();
    }
    // railing: posts and a hand rail following the deck
    const np = Math.max(2, Math.round(len / 1.6));
    for (const s of [-1, 1]) {
      const z = s * (hw - 0.06);
      b.setRect(ATLAS.wood).setColor(dark);
      for (let k=0;k<=np;k++){
        const x=-half+.1+(k/np)*(len-.2);
        if(broken && x>g0 && x<g1)continue;
        b.setRect(ATLAS.wood).setColor(dark).box(x,deck(x)-.04,z,.092,.607,.092);
        if(craft){
          b.setRect(null).setColor(L('#b39058')).cylinder(x,deck(x)+.37,z,.075,.071,.066,6,false);
          b.setColor(dark).cone(x,deck(x)+.56,z,.085,.087,4,1,Math.PI/4);
          const end=x+(len-.2)/np;
          if(k<np && (!broken || end<=g0 || x>=g1)){
            b.setRect(ATLAS.wood).setColor(plank);
            beam(b,[x,deck(x)+.026,z],[end,deck(end)+.443,z],.044);
            beam(b,[x,deck(x)+.443,z],[end,deck(end)+.026,z],.044);
          }
        }
      }
      for (let i = 0; i < xs.length - 1; i++) { const xa = xs[i], xb = xs[i + 1]; if (gap(xa, xb)) continue; slice(b, xa, xb, deck(xa) + 0.44, deck(xb) + 0.44, deck(xa) + 0.52, deck(xb) + 0.52, z - 0.05, z + 0.05, ATLAS.wood, plank, ATLAS.wood, dark); }
    }
  } else { // boats: hulls side by side across the stream, planks laid over them
    const hull = L('#4a3726'), plank = mulColor(wood, 1.05), rope = L('#b9a37a');
    const nbo = Math.max(2, Math.round(wl / 1.25));
    for (let k = 0; k < nbo; k++) {
      const x = -wl / 2 + (k + 0.5) * (wl / nbo), yy = deck(x) - 0.156;
      b.setRect(ATLAS.wood).setColor(mulColor(hull, 0.9 + (k % 3) * 0.06));
      if (broken && x > g0 && x < g1) { // torn from its moorings: swung downstream, half swamped
        b.push().translate(x + (grng.next() - 0.5) * 0.8, -.045, hw + 1.2 + grng.next() * 2.6).rotateY(0.5 + grng.next() * 0.9).rotateZ(.52);
        pontoon(b,hull,plank,rope,false); b.pop(); continue;
      }
      b.push().translate(x,yy,0).scale(Math.min(1,wl/nbo),1,1);
      pontoon(b,hull,plank,rope,craft);
      b.setColor(plank).box(0,0,0,.123,.049,W+.24);
      b.pop();
    }
    for (let i = 0; i < xs.length - 1; i++) {
      const xa = xs[i], xb = xs[i + 1]; if (gap(xa, xb)) continue;
      slice(b, xa, xb, deck(xa) - 0.12, deck(xb) - 0.12, deck(xa), deck(xb), -hw, hw, ATLAS.wood, mulColor(plank, 0.88 + (i % 4) * 0.05), ATLAS.wood, mulColor(hull, 1.2));
    }
    // a guide rope along each side on short stakes
    for (const s of [-1, 1]) {
      b.setRect(ATLAS.wood).setColor(hull);
      for (let k = 0; k <= nbo; k++) { const x = -half + 0.2 + (k / nbo) * (len - 0.4); if (broken && x > g0 && x < g1) continue; b.box(x, deck(x), s * (hw - 0.05), 0.06, 0.42, 0.06, 1); }
      b.setRect(null).setColor(rope);
      for (let i = 0; i < xs.length - 1; i++) { const xa = xs[i], xb = xs[i + 1]; if (gap(xa, xb)) continue; slice(b, xa, xb, deck(xa) + 0.36, deck(xb) + 0.36, deck(xa) + 0.4, deck(xb) + 0.4, s * (hw - 0.05) - 0.02, s * (hw - 0.05) + 0.02, null, rope, null, rope); }
    }
  }

  // a fallen bridge is closed at both ends with crossed poles and a rag of warning cloth
  if (broken) for (const ex of [-half + 0.7, half - 0.7]) {
    const y = deck(ex);
    b.setRect(ATLAS.wood).setColor(mulColor(wood, 0.55));
    for (const r of [0.75, -0.75]) { b.push().translate(ex, y + 0.42, 0).rotateX(r); b.box(0, -0.04, 0, 0.09, 0.09, W * 1.15, 1); b.pop(); }
    b.setRect(null).setColor(L('#b8402e')); b.box(ex, y + 0.62, 0.15, 0.03, 0.28, 0.36, 1);
  }
  // the toll keeper's hut at the town end, with a lantern and a raised bar
  {
    const ex = -half - 0.2, side = rng.chance(0.5) ? 1 : -1, z = side * (hw + 1.0), gy = deck(-half) - 0.05;
    const wall = br.style === 'stone' || br.style === 'pointed' ? stone : wood;
    b.setRect(br.style === 'pointed' ? ATLAS.mud : br.style === 'stone' ? ATLAS.stone : ATLAS.logs).setColor(wall);
    b.box(ex, gy - 0.6, z, 1.0, 1.35, 0.9, 1);
    b.setRect(br.style === 'pointed' ? ATLAS.mud : br.style === 'boats' ? ATLAS.felt : ATLAS.thatch)
      .setColor(br.style === 'pointed' ? L('#d8c39a') : br.style === 'boats' ? L('#e8dfcb') : L('#a88c52'));
    if (br.style === 'pointed') b.box(ex, gy + 0.75, z, 1.1, 0.08, 1.0, 1);
    else if (br.style === 'boats') b.cone(ex, gy + 0.75, z, 0.75, 0.6, 8, 1);
    else b.gable(ex, gy + 0.75, z, 1.2, 1.0, 0.55, 0.1, 1);
    b.setRect(ATLAS.wood).setColor(L('#3a2a1a')); b.box(ex + 0.505, gy, z, 0.02, 0.5, 0.3, 1);
    // the bar: a striped pole tipped up out of the way
    b.setRect(null);
    const px = ex + 0.9, pz = side * (hw + 0.35);
    b.setColor(mulColor(wood, 0.55)); b.box(px, gy, pz, 0.1, 0.62, 0.1, 1);
    b.push().translate(px, gy + 0.62, pz).rotateX(side * 1.15);
    for (let k = 0; k < 4; k++) { b.setColor(k % 2 ? L('#e8e0cc') : L(C.colors[0] || '#7a1f1f')); b.box(0, 0, -side * (0.12 + k * 0.42), 0.07, 0.07, 0.42, 1); }
    b.pop();
    lantern(b,ex+.55,gy+.55,z-side*.3);
    if(craft){
      b.setRect(ATLAS.wood).setColor(wood);
      for(const s of [-1,1]){
        b.box(ex+s*.491,gy-.22,z-side*.45,.076,.977,.073);
        b.box(ex,gy+.699,z+s*.45,1.166,.079,.084);
        b.box(ex+.529,gy,z+.17*s,.056,.54,.054);
      }
      b.box(ex+.539,gy+.504,z,.073,.065,.47);
      b.setColor(L('#30261d')).box(ex,gy+.26,z-side*.456,.48,.298,.046);
      b.setColor(wood).box(ex,gy+.222,z-side*.51,.631,.05,.19);
      b.box(ex,gy+.25,z-side*.495,.041,.32,.033);
      b.setRect(ATLAS.cloth).setColor(L(C.colors[0])).box(ex,gy+.56,z-side*.511,.61,.062,.19);
    }
    glow(ex + 0.55, gy + 0.62, z - side * 0.3, 0.8);
  }
  return { arrays: b.arrays(), emitters, triCount: b.triCount };
}

// ===================================================================== scene layer
export class BridgeLayer {
  constructor(scene, U, atlas, world, hs = HEIGHT_SCALE) {
    this.scene = scene; this.world = world; this.hs = hs;
    this.mat = createObjectMaterial(U, atlas);
    this.group = new THREE.Group(); this.group.name = 'bridges';
    scene.add(this.group);
    this.entries = new Map(); // bridge id -> {br, mesh, emitters, broken}
    this.version = 0; this.out = new Set(); this.patrons = new Map();
  }
  // the towns and castles on the map: each one by a river gets its bridge
  setSites(list) {
    const want = new Map();
    for (const s of list || []) {
      if (!s || (s.kind !== 'town' && s.kind !== 'castle')) continue;
      const br = this.bridgeForSite(s); if (br) want.set(br.id, br);
    }
    for (const [id, e] of this.entries) if (!want.has(id)) { this.group.remove(e.mesh); e.mesh.geometry.dispose(); this.entries.delete(id); this.version++; }
    for (const [id, br] of want) if (!this.entries.has(id)) this._build(br);
  }
  _build(br,close=false) {
    const broken = this.out.has(br.site);
    let res; try { res = buildBridgeArrays(br, this.hs, broken, close); } catch (err) { console.warn('[MapRenderer] bridge build failed', br.id, err); return; }
    const old = this.entries.get(br.id);
    if (old) { this.group.remove(old.mesh); old.mesh.geometry.dispose(); }
    const mesh = new THREE.Mesh(arraysToGeometry(res.arrays), this.mat);
    mesh.layers.enable(SUN_LAYER);
    mesh.position.set(br.cx, 0, br.cy);
    mesh.rotation.y = -Math.atan2(br.y1 - br.y0, br.x1 - br.x0);
    mesh.updateMatrixWorld(true);
    this.group.add(mesh);
    const c = Math.cos(mesh.rotation.y), sn = Math.sin(mesh.rotation.y);
    // local (x, z) -> world: rotateY(a) maps x to (cos a, -sin a)
    const emitters = res.emitters.map(m => ({ x: br.cx + m.x * c + m.z * sn, y: m.y, z: br.cy - m.x * sn + m.z * c, type: m.type, size: m.size }));
    this.entries.set(br.id, { br, mesh, emitters, broken, close });
    this.version++;
  }
  // which sites' bridges are down (World.bridgesOut) and who paid to mend which: rebuild the spans that changed
  setOut(ids, patrons) {
    this.out = new Set(ids || []); this.patrons = patrons || new Map();
    for (const e of [...this.entries.values()]) if (e.broken !== this.out.has(e.br.site)) this._build(e.br);
  }
  bridgeForSite(s) {
    const w = this.world; if (!w || !w.siteBridge) return null;
    const cell = s.kind === 'town' ? 300 : 230, off = s.kind === 'castle' ? 0.5 : 0;
    const ci = Math.floor(+s.x / cell - off), cj = Math.floor(+s.y / cell - off);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const st = w.siteInCell(s.kind, ci + i, cj + j);
      if (st && Math.abs(st.x - s.x) < 1 && Math.abs(st.y - s.y) < 1) return w.siteBridge(st);
    }
    return null;
  }
  update(camPos) {
    for (const e of this.entries.values()) {
      const distance=Math.hypot(e.br.cx-camPos.x, e.br.cy-camPos.z,camPos.y||0);
      e.mesh.visible=distance<2600;
      const close=distance<(e.close?83:61);
      if(close!==e.close)this._build(e.br,close);
    }
  }
  emittersNear(cx, cz, maxDist) {
    const out = [];
    for (const e of this.entries.values()) if (Math.hypot(e.br.cx - cx, e.br.cy - cz) < maxDist + e.br.len) out.push(...e.emitters);
    return out;
  }
  list() { return [...this.entries.values()].map(e => e.br); }
  isBroken(br) { return this.out.has(br.site); }
  patronOf(br) { return this.patrons.get(br.site) || null; }
  dispose() {
    for (const e of this.entries.values()) e.mesh.geometry.dispose();
    this.entries.clear(); this.mat.dispose(); this.scene.remove(this.group);
  }
}
