// Both camera levels share one marching order and one merged mesh per party.
// Geometry generation is pure. The banner, shadow and selection ring are separate.

import * as detail from './partyCarving.js';
import * as THREE from '../vendor/three.module.js';
import { RNG, hashStr } from '../core/rng.js';
import { MeshBuilder, hexToLinear, mulColor, mixColor, arraysToGeometry } from './meshBuilder.js';
import { ATLAS, bannerTextureFromCanvas, bannerTextureFromColor } from './textures.js';
import { createObjectMaterial, createBannerMaterial, createRingMaterial } from './shaders.js';
import { bannerGeometry } from './settlementMeshes.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const L = (h) => hexToLinear(h);
const METAL = L('#8d9599'), LEATHER = L('#5a3e28');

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
  const skin = rng.pick(detail.skins);
  const legs = opts.ragged ? L('#4a3e30') : mulColor(tunic, 0.55);
  b.setRect(null).setColor(legs);
  for (const d of [-1, 1]) b.setAnim(0, phase, .2, d).box(x, 0, z + .04*d, .07, .2, .06);
  b.setAnim(0, phase, 0, 0);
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
  const hc = rng.pick(detail.hides);
  b.setRect(null).setColor(hc);
  // horse (faces +X)
  for (const [dx, dz] of [[0.14, 0.05], [0.14, -0.05], [-0.14, 0.05], [-0.14, -0.05]])
    b.setAnim(0, phase, .24*Math.sign(dx), Math.sign(dx*dz)).box(x + dx, 0, z + dz, 0.05, 0.24, 0.05);
  b.setAnim(0, phase, 0, 0);
  b.box(x, 0.22, z, 0.42, 0.15, 0.14);
  b.push().translate(x + 0.22, 0.3, z).rotateZ(-0.7); b.box(0, 0, 0, 0.08, 0.22, 0.09); b.pop();
  b.box(x + 0.33, 0.39, z, 0.15, 0.07, 0.07);
  b.setColor(mulColor(hc, 0.6)); b.box(x - 0.23, 0.22, z, 0.05, 0.12, 0.04);
  if (opts.caparison) { b.setColor(tunic); b.box(x - 0.02, 0.15, z, 0.36, 0.12, 0.155); }
  // rider
  b.setColor(mulColor(tunic, 0.6)); b.box(x - 0.01, 0.34, z - 0.07, 0.08, 0.1, 0.03); b.box(x - 0.01, 0.34, z + 0.07, 0.08, 0.1, 0.03);
  b.setColor(tunic); b.box(x - 0.02, 0.37, z, 0.11, 0.19, 0.15);
  b.setColor(rng.pick(detail.skins)); b.blob(x - 0.02, 0.62, z, 0.05, 0.055, 0.05, 0);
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
    b.push().translate(x + dx, .105, z + dz).rotateX(Math.PI / 2);
    b.setHub(0,0,0).setAnim(0,-1,0,2).cylinder(0, -.02, 0, .103, .103, .04, 7, true, true);
    b.pop().setAnim(0,-1,0,0);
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
    const oxPhase = phase + (cart ? 0 : k ? 1 : -1);
    b.setColor(c);
    const fx = x + len / 2 + 0.3;
    for (const [dx, dz] of [[0.1, 0.04], [0.1, -0.04], [-0.1, 0.04], [-0.1, -0.04]])
      b.setAnim(0, oxPhase, .14*Math.sign(dx), Math.sign(dx*dz)).box(fx + dx, 0, z + oz + dz, 0.05, 0.14, 0.04);
    b.setAnim(0, oxPhase, 0, 0);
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
  b.setColor(rng.pick(detail.skins)); b.blob(x + 0.04, 0.41, z, 0.026, 0.034, 0.034, 0);
  b.setColor(L('#6a4a2a')); b.box(x + 0.07, 0, z + 0.08, 0.022, 0.62, 0.022);
  b.setColor(L('#b8863a')); b.blob(x + 0.07, 0.5, z + 0.08, 0.026, 0.036, 0.026, 0);
  b.setColor(L('#8a7a5a')); b.blob(x - 0.075, 0.27, z, 0.05, 0.065, 0.06, 0);
}
// a wolf, nose to +X
function wolf(b, rng, x, z, phase, col) {
  b.setAnim(0, phase, 0, 0); b.setRect(null).setColor(col);
  for (const [dx, dz] of [[0.11, 0.035], [0.11, -0.035], [-0.1, 0.035], [-0.1, -0.035]])
    b.setAnim(0, phase, .12*Math.sign(dx), Math.sign(dx*dz)).box(x + dx, 0, z + dz, 0.03, 0.12, 0.03);
  b.setAnim(0, phase, 0, 0);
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
  b.setColor(rng.pick(detail.skins)); b.blob(x + 0.17, 0.05, z, 0.055, 0.05, 0.055, 0);
  b.setColor(L('#e8e0cc')); b.box(x + 0.17, 0.07, z, 0.06, 0.03, 0.115);
  b.setColor(L('#9a2c22')); b.box(x + 0.02, 0.075, z + 0.03, 0.06, 0.012, 0.05);
  b.setColor(L('#8a7a5a')); b.blob(x - 0.05, 0.05, z - 0.22, 0.08, 0.06, 0.07, 0);
  b.setColor(L('#6a4a2a')); b.box(x - 0.25, 0, z + 0.2, 0.02, 0.55, 0.02);
  b.setColor(L('#d8cfb8')); b.box(x - 0.2, 0.44, z + 0.2, 0.1, 0.08, 0.01);
}

// Pure. Formation spacing is shared across both levels of detail. Appearance
// and spacing have independent random streams, so zooming never shuffles ranks.
export function buildPartyArrays(kind, size, colorHex = '#7a1f1f', seedKey = 'p', culture = '', near = true) {
  const rng = new RNG(hashStr(String(seedKey) + kind)), layout=rng.fork('ranks');
  const style=culture || rng.fork('garb').pick(['steppe','north','west','desert','empire','forest','highland']);
  const comp = partyComposition(kind,size), base = L(colorHex || '#7a1f1f');
  const b = new MeshBuilder();
  const draw = near ? detail : { footman,rider,wagon,wolf,lyingMan };
  const contacts = near ? [] : null;
  const result=(length,bannerAnchor=null,radius=Math.max(.64,length*.55))=>
    ({arrays:b.arrays(),length,radius,bannerAnchor,comp,contacts});
  if(comp.lying){draw.lyingMan(b,rng,0,0);contacts?.push([0,0,.4,.28]);return result(.8);}
  if(comp.wolves){
    for(let i=0;i<comp.wolves;i++){
      const x=-Math.floor(i/3)*.58-(i%3 ? .18:0),z=[0,-.31,.31][i%3];
      const p=layout.float(1.1,7.1);
      const side=z+layout.float(-.05,.05);
      draw.wolf(b,rng,x,side,p,rng.pick([L('#67625b'),L('#484441'),L('#978871')]));
      contacts?.push([x,side,.25,.115]);
    }
    return result(.65+Math.floor((comp.wolves-1)/3)*.58);
  }
  const dyes = comp.robed ? ['#d9d0b8','#b8ac90','#8a7e66','#e6dcc4','#6a6252'].map(L)
    : comp.festive ? ['#c2402c','#d8a030','#2f6a8a','#e6dcc4','#7a2a5a','#3a7a3a'].map(L)
    : comp.ragged ? ['#5a4a3a','#4a4036','#6a5640','#3e3a34'].map(L)
    : [base,mixColor(base,L('#d8cba9'),.3),mulColor(base,.8)];
  let index=0;
  const member=(cav,x,z,first=false,drum=false)=>{
    // A richer outfit consumes more draws. Give each member a private stream
    // so this never changes the next person's tunic, skin or horse on zoom.
    const person=rng.fork(index++);
    const dye=first&&!comp.robed ? base : rng.pick(dyes);
    const phase=layout.float(1.1,7.1);
    const opts={kind,culture:style,caparison:first||rng.chance(.25),ragged:comp.ragged,
      civil:!!(comp.civil||comp.festive||comp.cart||comp.robed),robed:comp.robed,
      banner:first&&comp.banner,leader:first,drum};
    if(cav)draw.rider(b,person,dye,x,z,phase,opts);
    else if(comp.robed&&!near)robed(b,person,dye,x,z,phase);
    else draw.footman(b,person,dye,x,z,phase,opts);
    contacts?.push([x,z,cav ? .33:.15,cav ? .19:.14]);
  };
  const mounted=comp.cav>0;
  member(mounted,0,0,true);
  let bannerAnchor=null;
  if(comp.banner){
    const ph=comp.bigBanner?1.35:1.07,px=mounted ? .042:.055,pz=-.122;
    b.setAnim(0,-1,0,0).setRect(null).setColor(LEATHER);
    const foot=mounted ? .22:.012;
    b.cylinder(px,foot,pz,.014,.011,ph-foot,near?7:4,true);
    b.setColor(L('#daac52'));b.cone(px,ph,pz,.028,.062,5);
    bannerAnchor={x:px,y:ph,z:pz,w:comp.bigBanner ? .6:.42,h:comp.bigBanner ? .42:.3};
  }
  let tail=mounted ? .31:.15;
  for(let k=0;k<(comp.wagons||0);k++){
    const x=-(tail+(comp.cart ? .85:.99));
    const cover=comp.festive?base:rng.pick([L('#e6dcc4'),L('#d8cba9'),mixColor(base,L('#e6dcc4'),.6)]);
    draw.wagon(b,rng,x,0,layout.float(1.1,7.1),cover,!!comp.cart,comp.festive);
    contacts?.push([x,0,comp.cart ? .325:.43,.32],[x+(comp.cart ? .493:.57),0,.26,comp.cart ? .135:.25]);
    tail=-x+(comp.cart ? .25:.34);
  }
  const width=comp.foot+comp.cav>9?3:2;
  for(const cav of [true,false]){
    const count=(cav?comp.cav:comp.foot)-(cav===mounted?1:0);
    for(let i=0;i<count;i+=width){
      const n=Math.min(count-i,width),x=-(tail+(cav ? .46:.25));
      for(let j=0;j<n;j++){
        const z=(j-(n-1)/2)*.393+layout.float(-.017,.017);
        member(cav,x+layout.float(-.023,.023),z,false,comp.festive&&i+j===0);
      }
      tail=-x+(cav ? .29:.16);
    }
  }
  return result(Math.max(.6,tail+(mounted ? .37:.17)),bannerAnchor);
}

function signature(kind,comp,color,culture,near){
  return [kind,comp.foot,comp.cav,comp.wagons||0,comp.wolves||0,color,culture,near].join('|');
}

// ------------------------------------------------------------------ three glue
function contactGeometry(contacts) {
  const pos=[],uv=[],idx=[];
  for(const [x,z,w,d] of contacts){
    const i=pos.length/3;
    pos.push(x-w,0,z+d, x+w,0,z+d, x+w,0,z-d, x-w,0,z-d);
    uv.push(0,0, 1,0, 1,1, 0,1);
    idx.push(i,i+1,i+2, i,i+2,i+3);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  return g.setIndex(idx);
}
const _geoCache = new Map();
export function partyGeometry(kind, size, color, seedKey, culture='', near=true) {
  const comp = partyComposition(kind, size);
  const sig = signature(kind,comp,color,culture,near)+'|'+seedKey;
  let e = _geoCache.get(sig);
  if (!e) {
    const r = buildPartyArrays(kind,size,color,seedKey,culture,near);
    e = { geometry: arraysToGeometry(r.arrays), bannerAnchor: r.bannerAnchor, radius: r.radius, length: r.length, refs: 0, sig };
    // centre the column around the party position
    e.offsetX = Math.max(0,r.length*.5-(comp.cav ? .37:comp.lying ? .4:comp.wolves ? .26:.17));
    if(r.contacts)e.contacts=contactGeometry(r.contacts);
    _geoCache.set(sig, e);
  }
  e.refs++;
  return e;
}
export function releasePartyGeometry(e) {
  if (!e) return;
  e.refs--;
  if (e.refs <= 0) { e.geometry.dispose(); e.contacts?.dispose(); _geoCache.delete(e.sig); }
}
export function clearPartyGeometryCache() { for (const e of _geoCache.values()) { e.geometry.dispose();e.contacts?.dispose(); } _geoCache.clear(); }

// ===================================================================== scene layer
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export function partyVisualScale(camDist) {
  const close=clamp((45-camDist)/29,0,1);
  return clamp(1+(camDist-45)/120,1,6)+.17*close*close*(3-2*close);
}

// The campaign compresses hours into seconds. Keep a physical stride at a
// walk, then cover more map distance per cycle rather than aliasing at 20+ Hz.
// A longer stride preserves the slower cadence of a loaded column.
function march(u, distance, dt, kind) {
  if (!(dt > 0)) return;
  const speed = distance / dt;
  if (speed < .00001) { u.uBob.value = 0; return; }
  const laden = kind === 'caravan' || kind === 'villager';
  const stride = (.36 + Math.max(0, speed - .36) / (1 + .54 * Math.log1p(speed))) * (laden ? 1.5 : 1);
  const gait = u.uGait.value;
  gait.x = (gait.x + distance / stride) % 1;
  gait.y = stride;
  u.uBob.value = .045 * Math.min(1, speed / .15);
  u.uRoll.value = (u.uRoll.value - distance / .103) % (Math.PI * 2);
}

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
        e = { id, data: p, x: +p.x, y: +p.y, h: heading, tx: +p.x, ty: +p.y, th: heading, group: new THREE.Group(), inner: new THREE.Group(), mesh: null, geo: null, mat: null, banner: null, bannerMat: null, geoKey: null };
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
      const key = signature(kind,comp,p.color,p.culture,!!e.near);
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
    e.geoKey = signature(kind,comp,p.color,p.culture,!!e.near);
    e.geo = partyGeometry(kind,p.size,p.color||'#7a1f1f',e.id,p.culture,!!e.near);
    if (!e.mat) {
      e.mat = createObjectMaterial(this.U, this.atlas);
      e.mat.defines.PARTY_CARVING = 1;
      e.mat.uniforms.uPhase.value = (hashStr(e.id) % 1000) / 100;
      e.mat.uniforms.uGait = { value: new THREE.Vector2() };
      e.mat.uniforms.uRoll = { value: 0 };
      e.mat.uniforms.uGrade = { value: new THREE.Vector3() };
    }
    e.mat.uniforms.uGrade.value.set(0,0,e.geo.offsetX);
    e.mesh = new THREE.Mesh(e.geo.geometry, e.mat);
    e.mesh.position.x = e.geo.offsetX;
    e.mesh.userData.partyId = e.id;
    e.inner.add(e.mesh);
    e.shadow.geometry=e.geo.contacts||this.quad;
    e.shadow.matrixAutoUpdate=!e.near;
    (e.near?e.mesh:this.group).add(e.shadow);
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
  update(dt, camDist, camPos) {
    const s = partyVisualScale(camDist);
    this.scale = s;
    const k = 1 - Math.exp(-dt * 18), kh = 1 - Math.exp(-dt * 8);
    let upgrades=0;
    for (const e of this.entries.values()) {
      const p = e.data;
      const dx=e.tx-e.x, dy=e.ty-e.y, gap=Math.hypot(dx,dy);
      // At fast forward a fixed smoothing time puts the column several
      // riders behind its waypoint. Limit both trailing and side-stepping.
      const follow = dt > 0 && gap > .18 ? Math.max(k,1-.18/gap) : k;
      const travel = gap * follow / s;
      e.x += dx * follow; e.y += dy * follow;
      e.h += angDiff(e.h, e.th) * Math.max(kh, Math.min(1,travel/.4));
      const distance=camPos?Math.hypot(e.x-camPos.x,e.y-camPos.z):camDist;
      const close=!p.hidden && camDist<(e.near?72:58) && distance<(e.near?79:65);
      if(close!==!!e.near && (!close||p.kind==='player'||upgrades++===0)){
        e.near=close;
        this._rebuild(e,p.kind||'lord',p);
      }
      const gy = this.heightFn(e.x, e.y);
      e.group.position.set(e.x, gy, e.y);
      e.group.scale.setScalar(s);
      e.inner.rotation.y = -e.h;
      // Use the displayed displacement after interpolation. The simulation's
      // moving flag can stay true while paused or clear before the last step.
      march(e.mat.uniforms, travel, dt, p.kind);
      const vis = !p.hidden;
      e.group.visible = vis;
      // blob shadow and ring sit on the ground in world space
      const rs = (e.radius || 0.8) * s * 2.2;
      e.shadow.visible = vis;
      if (e.near) {
        // Project the terrain gradient into column coordinates.
        // Apply the same grade to the cloth as to the tip of its staff.
        const a=e.geo.bannerAnchor,g=e.mat.uniforms.uGrade.value;
        const n=groundNormal(e.x,e.y,rs*1.1,this.heightFn);
        const c=Math.cos(e.h),sn=Math.sin(e.h),inv=-1/Math.max(.1,n.y);
        g.x=clamp((n.x*c+n.z*sn)*inv,-.5,.5);
        g.y=clamp((n.z*c-n.x*sn)*inv,-.5,.5);
        if(a)e.banner.position.y=a.y+(a.x+g.z)*g.x+a.z*g.y;
        // A single merged shadow draw, with a footprint under each traveller.
        e.shadow.matrix.makeShear(g.x,0,0,0,0,g.y).setPosition(0,g.z*g.x+.03,0);
        e.shadow.matrixWorldNeedsUpdate=true;
      }else placeFlat(e.shadow,e.x,e.y,gy+.06+camDist*.0006,rs*1.1,this.heightFn);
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
  // Project the 8 corners of the close column and, separately, its banner.
  // The upper edge changes with the viewing angle as well as the march grade.
  labelBounds(id,camera,w,h) {
    const e=this.entries.get(String(id));
    if(!e?.near)return null;
    const {min,max}=e.geo.geometry.boundingBox,g=e.mat.uniforms.uGrade.value,a=e.geo.bannerAnchor;
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    const m=e.mesh;
    m.updateWorldMatrix(true,false);
    for(let i=0;i<(a?10:8);i++){
      const x=i>=8?a.x-(i-8)*a.w:i&1?min.x:max.x;
      const z=i>=8?a.z:i&2?min.z:max.z;
      const y=i>=8?max.y:i&4?min.y:Math.min(.78,max.y+.012);
      const v=_corner.set(x,y+(x+g.z)*g.x+z*g.y,z).applyMatrix4(m.matrixWorld).project(camera);
      const px=(v.x+1)*w*.5,py=(1-v.y)*h*.5;
      left=Math.min(left,px);right=Math.max(right,px);
      top=Math.min(top,py);bottom=Math.max(bottom,py);
    }
    return [left,top,right,bottom];
  }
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
const _Z = new THREE.Vector3(0, 0, 1), _N = new THREE.Vector3(), _corner = new THREE.Vector3();
function groundNormal(x,z,size,hf){
  const e = Math.max(0.5, size * 0.3);
  return _N.set(-(hf(x + e, z) - hf(x - e, z)) / (2 * e), 1, -(hf(x, z + e) - hf(x, z - e)) / (2 * e)).normalize();
}
function placeFlat(obj, x, z, y, size, hf) {
  obj.position.set(x, y, z);
  if (hf) {
    obj.quaternion.setFromUnitVectors(_Z, groundNormal(x,z,size,hf));
  } else obj.rotation.set(-Math.PI / 2, 0, 0);
  obj.scale.setScalar(size);
}
