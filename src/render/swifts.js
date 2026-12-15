import * as THREE from '../vendor/three.module.js';
import { hash01, hashStr } from '../core/rng.js';

// One tiny dynamic buffer for a flock over the nearest rooftops. The
// birds bank into their turns and alternate flapping and gliding.
const COUNT=8, TRIS=10;
export class Swifts {
  constructor(scene) {
    const g = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(COUNT*TRIS*9),3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position',this.position);
    const color=new THREE.Color('#30261e');
    this.mesh = new THREE.Mesh(g,new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide}));
    this.mesh.visible=false;
    this.mesh.frustumCulled=false;
    scene.add(this.mesh);
  }
  update(t, streets, zoom, U) {
    const mesh=this.mesh;
    mesh.visible=false;
    const s=streets.anchor;
    if (!s || zoom>84 || U.uNight.value>.28 || U.uSeason.value.w>.48 || U.uWet.value>.6) return;
    if (s.id!==this.id) { this.id=s.id; this.seed=hashStr(s.id); }
    const pos=this.position;
    const scale=THREE.MathUtils.smoothstep(streets.U.uStreetArea.value.w,.22,.83)
      *(1-THREE.MathUtils.smoothstep(zoom,53,84))
      *(1-THREE.MathUtils.smoothstep(U.uNight.value,.08,.28));
    if (scale<=0) return;
    mesh.visible=true;
    let n=0;
    for (let i=0;i<COUNT;i++) {
      const phase=hash01(this.seed,i)*6.283, group=i<5?1:-1;
      const a=group*t*.65 + 1.6*group + .14*i + Math.sin(t*.61+phase)*.27;
      const ca=Math.cos(a),sa=Math.sin(a),r=6.1+2.6*Math.sin(t*.49+phase)+.4*i;
      const x=s.desc.x+ca*r,z=s.desc.y+sa*r;
      const y=s.baseY+6.9+1.07*Math.sin(phase+t*1.39)+.6*Math.cos(a*2);
      const bank=.32+Math.sin(t*.91+phase)*.24;
      const flap=.05+.122*Math.sin(t*24.+phase)*THREE.MathUtils.smoothstep(Math.sin(t*2+phase),-.35,.4);
      function vertex(w,h,d) {
        const span=(w*group-h*bank)*scale, f=d*group*scale;
        pos.setXYZ(n++, x+ca*span-sa*f,y+(h+w*bank*group)*scale,z+sa*span+ca*f);
      }
      for (const side of [-1,1]) {
        const elbow=side*.168, tip=side*.31;
        vertex(0,.043,.132); vertex(.045*side,0,.01); vertex(0,0,-.143);
        vertex(0,0,-.08); vertex(0,0,-.14); vertex(.066*side,.009,-.193);
        vertex(0,0,.064); vertex(elbow,flap*.58,.093); vertex(0,0,-.075);
        vertex(0,0,-.075); vertex(elbow,flap*.58,.093); vertex(elbow,flap*.58,.007);
        vertex(elbow,flap*.58,.093); vertex(tip,flap,-.123); vertex(elbow,flap*.58,.007);
      }
    }
    pos.needsUpdate=true;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
