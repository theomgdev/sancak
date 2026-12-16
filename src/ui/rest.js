import { el, panel } from './ui.js';
import { LANG } from '../i18n/index.js';
import { brush, TAU } from '../gfx/folio.js';

// Resolve once, synchronously. Neither animation frame rate, skipping nor a
// background tab can change the cost or leave a saved player stuck waiting.
export function stay(ctx, hours, heal = false) {
  const {g,sim}=ctx, pl=g.player, party=g.parties[pl.partyId];
  const start=g.day*24+g.hour, elapsed=()=>g.day*24+g.hour-start;
  let interrupt=null;
  const waiting=pl.waiting;
  g._staying=true;
  pl.waiting=true;
  try {
    for(let t=0;t<hours;t+=2) {
      if (heal && t%24===0 && !party.troops.some(x=>x.wounded>0)) break;
      const step=Math.min(2,hours-t);
      pl.safeUntil=g.day*24+g.hour+step+1;
      interrupt=sim.advance(step);
      if(interrupt || !g.heroes[pl.heroId]?.alive || (heal && pl.familyMoments?.length)) break;
    }
  } finally { pl.waiting=waiting; delete g._staying; }
  return {start, hours:elapsed(), interrupt};
}

const clock = h => String(Math.floor(h)%24).padStart(2,'0')+':'+String(Math.floor(h*60)%60).padStart(2,'0');
export function restDial(place,start,hours) {
  return new Promise(resolve=>{
    let frame;
    const p=panel(place,{cls:'sk-rest',onClose:()=>{cancelAnimationFrame(frame);resolve();}});
    const cv=el('canvas',{width:960,height:320,'aria-hidden':'true'});
    const label=el('strong.gold');
    p.body.append(cv,label,el('button.sk-btn.small',{onclick:p.close},LANG==='en'?'Skip':'Atla'));
    const c=cv.getContext('2d');
    if(!c) return p.close();
    c.scale(2,2);
    const {grad,glow,dot,line,box,star,poly}=brush(c);
    const origin=performance.now(), reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    function paint(now) {
      const u=reduced ? 1 : Math.min(1,Math.max(0,(now-origin)/1650));
      const hour=start+hours*(u*u*(3-2*u)), a=(hour%24-12)*TAU/24;
      const light=Math.max(0,Math.min(1,.5+.78*Math.cos(a)));
      box(grad(0,140,'#0a1926','#304452','#ce7243'),0,0,480,160);
      for(let i=1;i<60;i++) star(i*127%480,i*33%105,i%3*.6,'#ffffe9ac');
      c.globalAlpha=light;
      box(grad(0,140,'#387285','#fadfa8','#ed9d55'),0,0,480,160);c.globalAlpha=1;
      for(const d of [-1,1]) {
        const x=240+d*186*Math.sin(a),y=119-d*79*Math.cos(a);
        glow(x,y,60,d>0?'#ffb73e':'#cee5ff',.62);
        dot(d>0?'#ffedbc':'#d4e5e9',x,y,d>0?17:13);
        if(d<0)dot('#233847',x+5,y-3,11);
      }
      for(let j=0;j<3;j++)for(let i=-1;i<15;i++){
        const x=38*i,y=80+j*22+17*Math.sin(i*37+j);
        poly(['#41495a99','#243340','#111e24'][j],x-55,160,x,y,x+65,160);
      }
      for(let i=0;i<17;i++){
        const x=18*i+90,y=116+Math.sin(i*4)*5;
        box('#1a252d',x,y,20,24);
        poly('#312832',x-3,y,x+10,y-7,x+22,y);
        box(i%3?'#bb8854':'#543d39',x+5,y+3,2,4);
        box('#132029',x+11,y+2,3,5);
      }
      for(const x of [128,296,355]){
        box('#15222a',x,91,6,48);box('#162832',x-2,96,10,3);
        poly('#15222a',x-1,91,x+3,72,x+7,91);
      }
      dot('#18232b',240,119,38,25);line('#17232d',2,240,97,240,86);
      star(240,87,3,'#edcb8c');
      for(let i=0;i<9;i++)box('#cf9d61',210+i*7,119,2,5);
      box('#101c23',0,134,480,26);
      for(let i=0;i<25;i++) {
        const x=20*i,h=10+Math.sin(i*42)*6;
        line('#eac37c',1,x,159,x,159-h);
        if(i%6===0)star(x,146-h,4,'#ffdb8d');
      }
      label.textContent=clock(start)+'  →  '+clock(hour)+'   ·   +'+Math.round(hour-start)+(LANG==='en'?' h':' sa');
      if(u<1) frame=requestAnimationFrame(paint);
      else setTimeout(p.close,reduced?550:240);
    }
    frame=requestAnimationFrame(paint);
  });
}
