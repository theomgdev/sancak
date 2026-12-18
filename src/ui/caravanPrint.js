// A town-specific two-colour print for the leather pannier. Only painted
// once when the goods tab opens. Its own seed never consumes a game roll.
import { RNG, hash } from '../core/rng.js';
import { Noise2 } from '../core/noise.js';
import { brush } from '../gfx/folio.js';
import { braid, rosette } from '../scenes/atelier.js';

export function drawCaravan(g, seed) {
  const r = new RNG(seed), n = new Noise2(hash(seed, 7));
  g.save();
  g.scale(g.canvas.width/640, g.canvas.height/280);
  const copper = '#c38946', gold = '#f5c97d', ink = '#21140f';
  function line(x, y, u, v, w, color) {
    g.lineWidth = w; g.strokeStyle = color;
    g.beginPath(); g.moveTo(x, y); g.lineTo(u, v); g.stroke();
  }
  const {fill,dot,at,grad,poly}=brush(g);
  const sun = r.float(280,430);
  g.fillStyle = gold; g.beginPath(); g.arc(sun,105,48,0,7); g.fill();
  for (let i=0; i<48; i++) {
    const a = i*Math.PI/24, dx = Math.cos(a), dy = Math.sin(a), s = i%2 ? 62 : 86;
    line(sun+dx*54,105+dy*54,sun+dx*s,105+dy*s,1.5,copper);
  }
  for (let i=0; i<3; i++) {
    g.beginPath(); g.moveTo(0,280);
    const heights=[];
    for (let x=0; x<=640; x+=2) {
      const fold=n.ridged(x/175,i*3.2,4);
      const h=119+i*39-51*Math.sqrt(Math.max(0,fold))+19*Math.sin(x/171)+4*Math.sin(x*.077+i)+1.2*Math.cos(x*.38);
      g.lineTo(x,h);heights.push(h);
    }
    g.lineTo(640,280); g.fillStyle = [copper,'#794125',ink][i]; g.fill();
    g.lineWidth = 1.2; g.strokeStyle = gold; g.stroke();
    g.save();g.clip();
    for(let j=1;j<heights.length;j++){
      const x=j*2,y=heights[j],s=heights[j-1]-y;
      if(s>0)poly('#ffdc9154',x,y,x-2,y+s,x-8,y+s*6,x-15,y+19,x-6,y+11);
      else if(j%2===0)line(x,y,x-9,y+15+6*Math.cos(j),.93,'#331a1e66');
    }
    g.restore();
  }
  for(let i=0;i<48;i++){
    const x=r.float(25,615),y=r.float(174,248);
    line(x,y,x+12,y-.6,.9,'#d9894544');
  }
  // An inn on a ridge, cypress trees, birds and a line of laden pack animals.
  for (let i=0;i<6;i++) {
    const x = 90+i*44, h = r.float(13,34);
    g.fillStyle = ink; g.fillRect(x,156-h,45,h+40);
    if (i%2 === 0) {
      g.beginPath(); g.arc(x+22,157-h,21,Math.PI,2*Math.PI); g.fill();
      line(x+22,139-h,x+22,124-h,2,ink);
      dot(gold,x+22,124-h,2);
      at(x+22,156-h,1,()=>fill(null,'M-18 0 Q-16 -16 0 -20 Q13 -15 15 0 M-5 0 Q-7 -12 0 -20','#fbc5679c',1.2));
    }
    line(x,156-h,x+45,156-h,1.5,copper);
    for(let j=0;j<4;j++)line(x,173-h+j*5,x+45,173-h+j*5,.65,'#c3894670');
    for (let j=0;j<3;j++)at(x+8+j*13,166-h,1,()=>{
      fill(gold,'M-2 4 V-2 Q-2 -5 0 -6 Q2 -5 2 -2 V4Z');
      line(0,-3,0,4,.6,ink);
    });
  }
  for (const x of [75,56,40,370,388,553,574,588]) {
    const h = r.float(20,51);
    at(x,195,h/35,()=>{
      fill(ink,'M0 0 C-12 -10 -3 -50 0 -70 Q10 -20 0 0Z');
      for(let j=0;j<6;j++)line(0,-20-j*5,-3,-26-j*5,.78,'#da95487a');
    });
  }
  for (let i=0; i<7; i++) {
    const x = r.float(120,250), y = r.float(35,75);
    line(x-6,y-3,x,y,1.8,gold); line(x,y,x+7,y-4,1.8,gold);
  }
  // The tether sags between the leading muzzle and the next pack.
  const levels=Array.from({length:5},(_,i)=>220+5*Math.cos(i));
  for(let i=0;i<4;i++){
    const x=192+i*72;
    g.strokeStyle=copper;g.lineWidth=1.2;
    g.beginPath();g.moveTo(x+31,levels[i]-16);
    g.quadraticCurveTo(x+48,levels[i]+2,x+60,levels[i+1]-13);g.stroke();
  }
  levels.forEach((y,i)=>at(192+i*72,y,1,()=>{
    for(const d of [-1,1])at(0,0,1,()=>{
      const step=Math.sin(i*1.6)*5;
      at(13,2,1,()=>{
        fill(copper,'M-3 -2 L2 0 L5 10 L3 18 H6 V20 H1 L2 10Z');
      },step*.044);
      at(15,1,1,()=>{
        fill(gold,'M-4 -3 Q3 -4 2 7 L0 17 L4 19 H-2 L-2 9Z');
      },-step*.04);
    },0,d);
    fill(grad(-17,9,gold,'#ffda89',copper),
      'M-23 2 Q-25 -10 -12 -9 L10 -8 Q14 -11 17 -19 L16 -26 L21 -22 L24 -27 L24 -21 Q29 -20 34 -16 L33 -12 L24 -14 Q20 -10 19 0 Q18 7 12 7 Q0 12 -15 7 Q-23 8 -23 2Z');
    fill(null,'M-19 -6 Q-26 -7 -26 3 L-29 12',copper,2);
    fill(null,'M17 -18 L11 -10 M23 -21 L20 -10 M27 -18 L26 -13',ink,1.25);
    dot(ink,24,-18,1);
    fill(ink,'M-15 -10 L8 -11 L11 4 Q-4 8 -17 4Z',gold,1.2);
    fill(copper,'M-15 -11 V-17 Q-9 -24 7 -18 L10 -11Z',gold,1);
    for(const x of [-9,4])line(x,-19,x,-11,1.6,ink);
    rosette(g,-3,-3,6,gold);
    for(let j=-13;j<10;j+=4)line(j,5,j,8,.8,gold);
  }));
  braid(g,0,258,640,16);
  g.restore();
}
