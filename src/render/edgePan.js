// The two maps have different camera units. Express pan in screen axes
// and a fraction of each renderer's view distance per second.
export class EdgePan {
  constructor(level) {
    this.level = level===1 || level===2 ? level : 0;
    this.reset();
  }
  reset() { this.x=this.y=this.elapsed=0; }
  point(x,y,w,h) {
    if (!this.level || x<0 || x>=w || y<0 || y>=h) return this.reset();
    const dx=edge(x,w), dy=edge(y,h);
    if (dx*this.x+dy*this.y<=0) this.elapsed=0;
    this.x=dx; this.y=dy;
  }
  update(map,dt) {
    if (!this.level || !(this.x || this.y)) return;
    const rig=map.rig || map;
    if (rig.keys.size || rig._drag) return this.reset();
    // WebGL resolves the new hover only at the end of this frame.
    if (map._hoverPending || map._hp) return;
    if (map._hover) return this.reset();
    this.elapsed+=dt;
    const t=Math.min(1,(this.elapsed-.35)/.6);
    if (t<=0) return;
    const d=rig.dist*dt*(this.level===1 ? .32 : .68)*t*t*(3-2*t)/Math.max(1,Math.hypot(this.x,this.y));
    rig._breakFollow();
    if (map.rig) {
      const c=Math.cos(rig.yaw), s=Math.sin(rig.yaw);
      rig.goal.x+=(this.x*c+this.y*s)*d;
      rig.goal.y+=(this.y*c-this.x*s)*d;
    } else {
      map.goal=null;
      map.cx+=this.x*d; map.cy+=this.y*d;
    }
  }
}
function edge(x,size) {
  const band=Math.min(24, size*.025);
  return x<band ? x/band-1 : x>size-band ? 1-(size-x)/band : 0;
}
