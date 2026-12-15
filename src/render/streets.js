import * as THREE from '../vendor/three.module.js';

// A single reusable local map. R is foot traffic, G is contact shade,
// B is pool of lantern light, A is trampled earth inside the walls.
export function paintStreets(data, size, plan) {
  const { radius, gate, houses, lamps } = plan;
  const scale = size / (2 * (radius + 6));
  data.fill(0);
  function daub(x,z,r,channel,strength) {
    const u = size/2+x*scale, v = size/2+z*scale, d = r*scale;
    const x0 = Math.max(0, Math.floor(u-d)), x1 = Math.min(size-1, Math.ceil(u+d));
    const z0 = Math.max(0, Math.floor(v-d)), z1 = Math.min(size-1, Math.ceil(v+d));
    for (let j=z0; j<=z1; j++) for (let i=x0; i<=x1; i++) {
      const w = 1 - ((i-u)**2+(j-v)**2)/(d*d);
      if (w <= 0) continue;
      const k = 4*(size*j+i) + channel;
      data[k] = Math.min(255, data[k] + strength*w*w);
    }
  }
  daub(0,0,radius*1.32,3,425);
  daub(0,0,radius*.4,0,290);
  for (const h of houses) {
    daub(h.x,h.z,h.r*1.55,1,235);
    daub(h.x,h.z,h.r*2.6,3,145);
    // Worn shortcuts from door to square.
    if (Math.hypot(h.x,h.z) > radius) continue;
    for (let t=.14; t<1; t+=.035) daub(h.x*t,h.z*t,.44,0,99);
  }
  if (gate != null) {
    for (let d=0; d<radius+5; d+=.16) {
      const dx = Math.cos(gate), dz = Math.sin(gate);
      daub(dx*d, dz*d, 1.05, 0, 63);
      for (const side of [-.32,.32]) daub(dx*d+side*dz,dz*d-side*dx,.21,1,51);
    }
  }
  for (const l of lamps) if (l.type===2 || l.type===1) daub(l.x,l.z,1.15+l.size,2,135);
}

export class Streets {
  constructor(mat) {
    this.U = mat.uniforms;
    this.size = 256;
    this.tex = new THREE.DataTexture(new Uint8Array(this.size*this.size*4),this.size,this.size);
    this.tex.magFilter = THREE.LinearFilter;
    this.tex.minFilter = THREE.LinearMipmapLinearFilter;
    this.tex.generateMipmaps = true;
    this.tex.needsUpdate = true;
    this.U.uStreets.value = this.tex;
  }
  update(layer, target, zoom) {
    const center = this.U.uStreetArea.value;
    center.w = 0;
    this.anchor = null;
    if (zoom > 158) return;
    let best = 62, entry;
    for (const e of layer.entries.values()) {
      if (!e.plan || e.desc.hidden) continue;
      const d = Math.hypot(e.desc.x-target.x, e.desc.y-target.y);
      if (d < best) { best = d; entry = e; }
    }
    if (!entry) return;
    this.anchor = entry;
    const { plan, desc } = entry;
    if (this.plan !== plan) {
      paintStreets(this.tex.image.data,this.size,plan);
      this.tex.needsUpdate = true;
      this.plan = plan;
    }
    const intensity = (1-THREE.MathUtils.smoothstep(zoom, 68, 158)) * (1-THREE.MathUtils.smoothstep(best, 29, 62));
    center.set(desc.x,desc.y,.5/(plan.radius+6),intensity);
  }
  dispose() { this.tex.dispose(); }
}
