// Local ox-cart tracks are drawn into one camera-relative mask, so their
// surface follows the same terrain triangles through all LOD transitions.
import * as THREE from '../vendor/three.module.js';
import { hashStr } from '../core/rng.js';
import { settlementRadius, townBearing } from './settlementMeshes.js';

const W=1024, HALF=256, TEXELS=W/(HALF*2);
export function villageLane(v, town, height) {
  const dx=v.x-town.x, dz=v.y-town.y, d=Math.hypot(dx,dz);
  const r=settlementRadius(town.kind,town.size);
  if (d<r+7 || d>205) return null;
  const bearing=Math.atan2(dz,dx);
  const gate=town.kind==='town' ? townBearing(town) : bearing;
  const delta=Math.atan2(Math.sin(bearing-gate),Math.cos(bearing-gate));
  const around=Math.ceil(Math.abs(delta)*(r+3)/2);
  const lead=[];
  for (let i=-1;i<=around;i++) {
    const a=gate+Math.max(0,i)*delta/Math.max(1,around);
    const dist=i<0?r-.4:r+3;
    lead.push([town.x+Math.cos(a)*dist,town.y+Math.sin(a)*dist]);
  }
  // Test the winding track, its reflection and a direct route. Stop
  // entirely at deep water or steep cliffs. No implied river crossing.
  const [x,z]=lead.at(-1);
  const n=Math.ceil((d-r)/1.6);
  const phase=hashStr(String(v.id))%17;
  for(const bend of [1,-1,0]) {
    const line=lead.slice();
    for(let i=1;i<=n;i++) {
      const t=i/n, side=bend*Math.min(5,d*.067)*Math.sin(Math.PI*t)*Math.sin(phase+7*t);
      line.push([x+(v.x-x)*t-side*dz/d,z+(v.y-z)*t+side*dx/d]);
    }
    // Round the junction of the outer wall and its approach.
    for (let pass=0;pass<3;pass++) {
      for (let i=1;i<line.length-1;i++) {
        const [a,b]=line[i];
        const px=(line[i-1][0]+2*a+line[i+1][0])*.25, pz=(line[i-1][1]+2*b+line[i+1][1])*.25;
        if (Math.hypot(px-town.x,pz-town.y)>r+1.35) line[i]=[px,pz];
      }
    }
    let prev;
    if (line.every(([a,b])=>{
      const h=height(a,b);
      if (!(h>.46) || (prev!=null && Math.abs(h-prev)>1.6)) return false;
      prev=h;
      return true;
    })) return line;
  }
  return null;
}

export class Lanes {
  constructor(mat,height) {
    this.height=height;
    this.U=mat.uniforms.uLaneArea.value;
    this.data=new Uint8Array(W*W);
    this.mask=new THREE.DataTexture(this.data,W,W,THREE.RedFormat);
    this.mask.magFilter=THREE.LinearFilter;
    this.mask.minFilter=THREE.LinearMipmapLinearFilter;
    this.mask.generateMipmaps=true;
    this.mask.needsUpdate=true;
    mat.uniforms.uLanes.value=this.mask;
    this.routes=new Map();
    this.pairs=[];
  }
  setSites(list) {
    const sites=new Map(list.map(s=>[s.id,s]));
    const pairs=[];
    for (const v of list) if(v.kind==='village' && v.boundTo && sites.has(v.boundTo)) {
      const town=sites.get(v.boundTo);
      const key=[v.id,v.x,v.y,town.id,town.x,town.y,town.culture,Math.round(town.size*8)].join(':');
      pairs.push({key,v,town});
    }
    if(pairs.length===this.pairs.length && pairs.every((p,i)=>p.key===this.pairs[i].key)) return;
    this.pairs=pairs;
    this.dirty=true;
  }
  update(target,zoom) {
    const area=this.U;
    area.w=1-THREE.MathUtils.smoothstep(zoom,200,390);
    if (area.w===0) return;
    const x=Math.round(target.x/96)*96,z=Math.round(target.y/96)*96;
    if(!this.dirty && x===area.x && z===area.y && area.z) return;
    area.set(x,z,1/(HALF*2),area.w);
    this.dirty=false;
    this.data.fill(0);
    const keep=new Map();
    for(const {key,v,town} of this.pairs) {
      if (Math.abs(town.x-x)>HALF+205 || Math.abs(town.y-z)>HALF+205) continue;
      const path=this.routes.has(key)?this.routes.get(key):villageLane(v,town,this.height);
      keep.set(key,path);
      if (path) this.trace(path);
    }
    this.routes=keep;
    this.mask.needsUpdate=true;
  }
  trace(path) {
    const area=this.U, data=this.data;
    for(let j=1;j<path.length;j++) {
      const [x,z]=path[j-1], dx=path[j][0]-x, dz=path[j][1]-z;
      const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)*TEXELS));
      for(let k=0;k<=steps;k++) {
        const u=(x+dx*k/steps-area.x)*TEXELS+W/2-.5;
        const v=(z+dz*k/steps-area.y)*TEXELS+W/2-.5;
        const cx=Math.round(u),cz=Math.round(v);
        if (cx<3 || cz<3 || cx>=W-3 || cz>=W-3) continue;
        for(let a=cx-3;a<=cx+3;a++) for(let b=cz-3;b<=cz+3;b++) {
          const d=(a-u)**2+(b-v)**2;
          const p=b*W+a;
          if (d<9) data[p]=Math.max(data[p],255-28*d);
        }
      }
    }
  }
  contains(x,z) {
    const a=Math.floor((x-this.U.x)*TEXELS+W/2), b=Math.floor((z-this.U.y)*TEXELS+W/2);
    return a>=0 && b>=0 && a<W && b<W && this.data[b*W+a]>94;
  }
  dispose() { this.mask.dispose(); }
}
