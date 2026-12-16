import { RNG } from '../core/rng.js';
import { brush, sin, cos, banner, birds } from '../gfx/folio.js';
import { landscape, setting, actors, surround, shimmer } from '../gfx/stories.js';
import { citadel } from './frontispiece.js';
export { seal } from './frontispiece.js';

export const COVERS = ['citadel','caravan','camp','vigil','heir','strait','pass','song','cranes','forge'];
const W=1600, H=900, interval=1000/24;
const quiet = new Set(['camp','song','forge','cranes','vigil']);

export function pickCover(seed, previous) {
  const choices=COVERS.filter(id=>id!==previous);
  return new RNG(seed).pick(choices);
}

// Once per page visit, independent of campaign RNG, language and saves.
// The deterministic URL is also used by the visual test bench.
let chosen;
function select() {
  if(chosen)return chosen;
  const q=new URLSearchParams(location.search);
  if(q.get('dev')==='1' && COVERS.includes(q.get('cover'))) {
    const frame=q.get('frame');
    return chosen={id:q.get('cover'),seed:Number(q.get('seed')||25)>>>0,
      still:frame!==null && /^\d{1,6}$/.test(frame)?Number(frame)/24:null};
  }
  const [seed,key]=crypto.getRandomValues(new Uint32Array(2));
  let last;
  try { last=sessionStorage.getItem('sancak.cover'); } catch {}
  const id=pickCover(key,last);
  try { sessionStorage.setItem('sancak.cover',id); } catch {}
  return chosen={id,seed,still:null};
}

function canvas(w,h) {
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  return c;
}
// Zoom covers the overscan at both ends of the pan, even on the nearest layer.
export function camera(t,depth) {
  const rise=sin(t*.202)*.75+cos(t*.34)*.25;
  return {
    dx:sin(t*.134)*depth, dy:rise*depth*.27,
    zoom:1.013+depth*(.00185+.00027*cos(t*.18))
  };
}

export function compose(id,seed,scale=1) {
  const w=Math.round(W*scale), h=Math.round(H*scale);
  const rng=new RNG(seed), layers=[];
  function sheet() {
    const plane=canvas(w,h), ctx=plane.getContext('2d');
    ctx.scale(w/W,h/H);
    layers.push(plane);
    return brush(ctx);
  }
  const far=sheet(), mid=sheet(), fore=sheet();
  if(id==='citadel')citadel(far,mid,fore,rng);
  else {
    landscape(id,far,rng.fork('sky'));
    setting(id,mid,rng.fork('place'));
    surround(id,fore,rng.fork('frame'));
  }
  // Print texture is baked into the top plate once, above the moving subjects.
  const grain=rng.fork('paper');
  for(let j=0;j<32000;j++)fore.box(j%2?'#29172512':'#ffe5be17',grain.float(0,W),grain.float(0,H),grain.float(.55,2.2),grain.float(.4,1.25));
  const out=canvas(w,h), ctx=out.getContext('2d',{alpha:false}), pen=brush(ctx);
  ctx.scale(w/W,h/H);
  function draw(t) {
    function plane(layer,d,animate) {
      ctx.save();
      const {dx,dy,zoom}=camera(t,d);
      ctx.translate(1160+dx,480+dy);
      ctx.scale(zoom,zoom);ctx.translate(-1160,-480);
      ctx.drawImage(layers[layer],0,0,W,H);
      if(animate)animate();
      ctx.restore();
    }
    plane(0,1,()=>{
      if(!quiet.has(id))birds(pen,t,898,219,13,1);
      if(id==='citadel')shimmer(pen,t,1037,577,103,186);
    });
    plane(1,6,()=>{
      if(id==='citadel')banner(pen,t,1334,130,1);
      else actors(id,pen,t);
    });
    plane(2,17);
  }
  function flatten() {
    for(const c of layers)c.width=c.height=1;
    layers.length=0;
  }
  return {out, draw, flatten, release() { flatten();out.width=out.height=1; }};
}

export function panorama() {
  const {id,seed,still}=select();
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const view=document.createElement('div');
  view.className='sk-horizon';
  view.setAttribute('aria-hidden','true');
  view.dataset.cover=id;
  let plate,scale,flattened=false,raf=0,last=0,next=0,seconds=still??2.6,dead=false;
  // Sound follows the painted frame, including pauses behind a dialog.
  view.playhead=()=>motion.matches||still!==null ? null : seconds;
  function resize() {
    // Four cached surfaces at most, independent of the number of stories.
    const resolution=Math.min(1.5,Math.max(.8,Math.ceil(4*devicePixelRatio*Math.max(innerWidth/W,innerHeight/H))/4));
    const freeze=motion.matches||still!==null;
    if(dead || (scale===resolution && (freeze || !flattened)))return;
    scale=resolution;
    plate?.release();
    plate=compose(id,seed,scale);
    plate.draw(seconds);
    if(freeze)plate.flatten();
    flattened=freeze;
    view.replaceChildren(plate.out);
  }
  function tick(now) {
    if(!view.isConnected){view.dispose();return;}
    if(now>=next){
      next=Math.max(next+interval,now+1);
      // A frame may already be queued when the media query changes.
      if(last && !motion.matches && !document.querySelector('.sk-panel')){
        seconds+=Math.min(.09,(now-last)*.001);
        plate.draw(seconds);
      }
      if(!last)next=now+interval;
      last=now;
    }
    raf=requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(raf); last=next=0;
    if(dead)return;
    if(motion.matches||still!==null) {
      if(!flattened)plate.flatten();
      flattened=true;
    } else if(!document.hidden) {
      if(flattened)resize();
      raf=requestAnimationFrame(tick);
    }
  }
  view.dispose=()=>{
    if(dead)return;
    dead=true;cancelAnimationFrame(raf);
    document.removeEventListener('visibilitychange',sync);
    motion.removeEventListener('change',sync);
    window.removeEventListener('resize',resize);
    plate.release();
  };
  resize();
  motion.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('resize',resize);
  sync();
  return view;
}
