// Close ground cover. Sample the *drawn* pair of triangles at each cell,
// including their alternating diagonals. No height/noise queries per blade.
import * as THREE from '../vendor/three.module.js';
import { hash01 } from '../core/rng.js';
import { NODE_BASE, nodeKey } from './terrain.js';
import { COMMON_GLSL } from './shaders.js';

export function groundAt(res, i, j, u, v) {
  const { position: p, V } = res;
  const k = (j*V+i)*3+1, stride = V*3;
  const a=p[k], b=p[k+3], c=p[k+stride], d=p[k+stride+3];
  if ((i+j)&1) return u+v<=1 ? a+(b-a)*u+(c-a)*v : d+(c-d)*(1-u)+(b-d)*(1-v);
  return u>v ? a+(b-a)*u+(d-b)*v : a+(c-a)*v+(d-c)*u;
}

const vs = COMMON_GLSL + `
attribute vec4 aRoot;
attribute vec3 aTone;
uniform vec2 uEye;
uniform float uGain;
uniform float uMotion;
varying vec3 vColor;
varying vec3 vRoot;
void main() {
  float ang = 6.28318*aTone.y;
  float fade = 1.0-smoothstep(13.,24.,distance(aRoot.xz,uEye));
  vec3 p = position * aRoot.w * fade * uGain;
  float dry = aTone.x;
  vec3 green = mix(vec3(.112,.192,.038),vec3(.356,.265,.078), dry);
  green *= mix(vec3(1.),vec3(.76,1.23,.8),uSeason.x);
  green = mix(green,vec3(.48,.27,.07),uSeason.z*.68);
  vec3 col = green * (.58+position.y*3.9);
  if (position.y>.32) {
    float flowers = uSeason.x+uSeason.y*.42;
    p *= aTone.z<.92 ? 0. : flowers;
    col = aTone.z>.983 ? vec3(.87,.048,.012) : (aTone.z>.95 ? vec3(1.,.68,.04) : vec3(1.,.93,.7));
  }
  vColor = col*(.79+aTone.y*.38);
  vRoot = aRoot.xyz;
  p.xz = mat2(cos(ang),sin(ang),-sin(ang),cos(ang))*p.xz;
  float wind = dot(vRoot.xz,vec2(.67,.29)) - uTime*2.7;
  p.xz += uWind*(sin(wind)*24.+18.+8.*sin(wind*2.37+ang))*p.y*uMotion;
  gl_Position = projectionMatrix*viewMatrix*vec4(p+vRoot,1.);
}`;
const fs = COMMON_GLSL + `
varying vec3 vColor;
varying vec3 vRoot;
void main() {
  vec3 n=vec3(0.,1.,0.);
  vec3 lit=shade(vColor,n,.96,cloudShadow(vRoot.xz)*sunlight(vRoot,n));
  gl_FragColor=vec4(applyFog(lit,vRoot),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Meadow {
  constructor(scene, U, seed, still, capacity = 6400) {
    this.seed=seed;
    this.capacity=capacity;
    const g = new THREE.InstancedBufferGeometry();
    const stalks=[];
    for (let i=0;i<6;i++) {
      const a=i*2.4, x=Math.cos(a), z=Math.sin(a), r=.032+i*.012;
      stalks.push(r*x-.026*z,-.04,r*z+.026*x, r*x+.026*z,-.04,r*z-.026*x,
        x*r*2.7,.29-.025*i,z*r*2.7);
    }
    // Small tilted petals. The high central stem reaches the cup.
    stalks.push(-.015,-.02,.005,.014,-.02,.008,0,.32,.01,
      -.066,.377,0,.066,.37,0,0,.321,.045, 0,.39,-.06,0,.379,.073,.04,.322,0);
    g.setAttribute('position',new THREE.Float32BufferAttribute(stalks,3));
    this.roots=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(THREE.DynamicDrawUsage);
    this.tones=new THREE.InstancedBufferAttribute(new Float32Array(capacity*3),3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aRoot',this.roots);
    g.setAttribute('aTone',this.tones);
    g.instanceCount=0;
    this.U={...U,uEye:{value:new THREE.Vector2()},uMotion:{value:still?0:1},uGain:{value:1}};
    this.mesh=new THREE.Mesh(g,new THREE.ShaderMaterial({name:'SancakMeadow',uniforms:this.U,
      vertexShader:vs,fragmentShader:fs,side:THREE.DoubleSide}));
    this.mesh.visible=false;
    this.mesh.frustumCulled=false;
    scene.add(this.mesh);
  }
  update(terrain,target,zoom,towns,roads) {
    const gain=(1-THREE.MathUtils.smoothstep(zoom,32,66))*(1-Math.max(this.U.uSeason.value.w,this.U.uSnowCover.value));
    this.U.uGain.value=gain;
    this.mesh.visible=gain>.015;
    if (!this.mesh.visible) return;
    this.U.uEye.value.set(target.x,target.y);
    const x=Math.round(target.x/6)*6, z=Math.round(target.y/6)*6;
    const key=x+':'+z+':'+terrain.revision;
    if (this.key===key) return;
    this.key=key;
    const near=towns.query(x,z,57);
    let count=0;
    for (let a=Math.floor((x-30)/NODE_BASE);a<=Math.floor((x+30)/NODE_BASE);a++)
      for (let b=Math.floor((z-30)/NODE_BASE);b<=Math.floor((z+30)/NODE_BASE);b++) {
        const id=nodeKey(0,a,b);
        if (!terrain.displayed.has(id)) continue;
        const res=terrain.nodes.get(id).res;
        const {x0,y0,step,V,normal,aColor,aMisc}=res;
        for(let j=0;j<V-1;j++) for(let i=0;i<V-1;i++) {
          const k=j*V+i, xx=x0+step*i, zz=y0+step*j, cx=xx+step/2, cz=zz+step/2;
          if ((cx-x)**2+(cz-z)**2>900 || normal[k*3+1]<.89 || aMisc[k*4+1]>.27) continue;
          const green=aColor[k*3+1], red=aColor[k*3];
          if (red>green*1.29 || green<aColor[k*3+2]*1.36) continue;
          if (near.some(s=>!s.hidden && (cx-s.x)**2+(cz-s.y)**2<s.r*s.r) || roads.distance(cx,cz)<1.36) continue;
          const patch=hash01(xx,zz,this.seed,315);
          const dry=THREE.MathUtils.clamp((red/Math.max(.01,green)-.7)*1.7,0,1);
          const n=Math.floor(1+14*patch*patch);
          for(let h=0; h<n && count<this.capacity; h++) {
            const u=hash01(xx,zz,this.seed,h*4), v=hash01(xx,zz,this.seed,h*4+1);
            const y=groundAt(res,i,j,u,v);
            if (y<.16) continue;
            const size=(.42+patch*.68)*(.65+hash01(xx,zz,this.seed,h*4+2)*.73);
            this.roots.setXYZW(count,xx+u*step,y,zz+v*step,size);
            this.tones.setXYZ(count,dry,hash01(xx,zz,this.seed,h*4+3),hash01(xx,zz,this.seed,320+h%5));
            count++;
          }
        }
      }
    this.mesh.geometry.instanceCount=count;
    this.roots.needsUpdate=this.tones.needsUpdate=true;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
