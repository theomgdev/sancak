// Painted only when a leaf turns. No textures, frame loop or shared RNG.
import { brush } from './folio.js';
import { ramp, rosette } from '../scenes/atelier.js';
import { RNG, hash, hashStr } from '../core/rng.js';
export function miniature(seed, key) {
  const cv=document.createElement('canvas');
  cv.width=1680; cv.height=320; cv.className='df-print';
  const c=cv.getContext('2d'), r=new RNG(hash(seed,hashStr(key)));
  c.scale(2,2);
  const gold='#f4ce7b', ink='#23262a', red='#9c3930';
  function box(x,y,w,h,col) { c.fillStyle=col; c.fillRect(x,y,w,h); }
  function disc(x,y,a,b,col) { c.fillStyle=col; c.beginPath(); c.ellipse(x,y,a,b,0,0,Math.PI*2); c.fill(); }
  function shape(col,...pts) {
    c.beginPath(); for(let j=0;j<pts.length;j+=2)c.lineTo(pts[j],pts[j+1]); c.closePath(); c.fillStyle=col;c.fill();
  }
  const sky=c.createLinearGradient(0,0,0,138);
  sky.addColorStop(0,'#335363'); sky.addColorStop(.55,'#db9970'); sky.addColorStop(1,gold);
  box(0,0,840,160,sky);
  const sun=r.int(470,550);
  disc(sun,58,34,34,'#ffde891e'); disc(sun,58,29,29,'#ffc87166');disc(sun,58,25,25,'#ffe3a1');
  for(let i=0;i<54;i++) disc(r.int(0,840),r.int(25,77),r.int(6,65),r.float(.2,.95),'#ffd9974d');
  for(let i=0;i<9;i++) {
    const x=r.int(330,460),y=r.int(19,58);
    shape(ink,x-5,y,x,y+1,x+5,y-2,x,y+2);
  }
  for(const [j,col] of ['#9b6660','#665462','#37505a','#223941'].entries()){
    let y=70+j*19;
    for(let x=-30;x<840;){
      const w=r.int(22,63),z=69+j*21+r.int(-21,20);
      const ridge=[];
      for(let k=0;k<=12;k++){
        const u=k/12,t=x+w*u;
        ridge.push(t,y+(z-y)*u+Math.sin(Math.PI*u)*(4*Math.sin(t*.26+j)+1.5*Math.sin(t*.75)));
      }
      shape(col,x-1,y,...ridge,x+w,161,x-1,161);
      c.save();c.clip();
      for(let k=0;k<24;k+=2){
        const u=ridge[k],v=ridge[k+1];
        if(ridge[k+3]<v)shape('#ffd7973d',u,v,u+w/12,v-3,u-3,v+9,u-8,v+14);
        else shape('#281e3022',u,v,u+w/12,v+1,u+8,v+15);
      }
      c.restore();
      y=z;x+=w;
    }
  }
  function tower(x,y,w,high) {
    const left=x-w/2;
    box(left,y,w,high,ramp(c,left,0,left+w,0,'#a26550','#d6a56e','#b87b57','#754744','#56373c'));
    for(let i=0;i<high/4;i++){
      box(left,y+i*4,w,.6,'#4f303544');
      for(let u=left+2+i%2*3;u<left+w;u+=7)box(u,y+i*4,.6,4,'#62323648');
    }
    box(left-1,y-3,w+2,4,'#dfa969');
    for(let a=left;a<x+w/2;a+=5) box(a,y-6,3,4,'#e4b271');
    for(let b=y+5;b<y+high-3;b+=9)for(let a=left+3;a<x+w/2-1;a+=6)box(a,b,1.8,4,r.chance(.22)?gold:ink);
  }
  for(let i=0;i<48;i++) {
    const x=r.int(510,806),y=87+Math.abs(x-664)*.23+r.int(-7,13);
    box(x,y,17,27,r.pick(['#965546','#c18154','#855346']));
    shape('#643739',x-2,y,x+8,y-6,x+19,y);box(x+3,y+4,3,4,gold);
  }
  tower(656,40,48,74); tower(629,48,14,62); tower(681,48,14,62);
  box(655,10,1.5,30,ink);shape(red,656,11,677,14,688,10,682,18,688,22,656,21);
  disc(664,16,2,2,gold);
  for(let i=0;i<7;i++)tower(568+i*29,80+Math.abs(i-3)*6,30,45);
  for(let i=0;i<4;i++)tower(555+i*58,63+Math.abs(i-1.5)*13,19,62);
  disc(655,105,12,17,ink);box(643,106,24,22,ink);
  shape('#152b30',0,114,220,106,461,138,655,113,840,124,840,160,0,160);
  const b=brush(c);
  b.fill(b.grad(113,160,'#f2c782','#ba7e52','#e5ab65'),'M651 113 H660 Q534 132 694 160 H620 Q477 134 651 113');
  b.fill(null,'M654 113 Q507 134 636 160 M658 113 Q524 133 677 160','#7d48367a',1.25);
  for(let i=0;i<90;i++)b.line('#f1ad642e',.89,(i*173)%840,138+i%21,(i*173)%840+3+i%11,138+i%21);
  for(let i=0;i<45;i++){
    const x=r.int(0,840); if(x>524&&x<710)continue;
    const h=r.int(16,61);
    box(x,143-h,1.5,h,ink);
    c.save();c.translate(x,140);c.scale(h/42,h/42);
    const {fill}=brush(c);
    fill('#13282b','M0 0 Q-11 -5 -1 -45 Q12 -3 0 0Z');
    fill('#456251','M0 -40 Q7 -16 2 -8 Q4 -19 0 -40');
    for(let i=0;i<6;i++){
      fill(null,'M0 -7 L-4 -14','#ffca7d35',.65);
      c.translate(0,-4);
    }
    c.restore();
  }
  for(let i=0;i<6800;i++) box(r.next()*840,r.next()*160,.65,.75,r.chance(.5)?'#ffdea52f':'#291e2438');
  for(const inset of [3,6]){c.strokeStyle='#ffdc8f99';c.lineWidth=.65;c.strokeRect(inset,inset,840-2*inset,160-2*inset);}
  return cv;
}

export function jewel(id) {
  const cv=document.createElement('canvas');cv.width=cv.height=196;
  cv.style.width='92px';cv.style.height='92px';
  const c=cv.getContext('2d');c.translate(98,98);
  const g=c.createLinearGradient(-40,-55,35,60);
  ['#6c3816','#ffedac','#a36427','#ffdb81','#743915'].forEach((x,i)=>g.addColorStop(i/4,x));
  const ring=(r,w,col)=>{c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.strokeStyle=col;c.lineWidth=w;c.stroke();};
  if(id==='ring'){c.translate(0,17);ring(53,14,g);c.translate(0,-50);}
  const {fill,dot,line,at}=brush(c);
  if(id==='seal'){
    fill(ramp(c,-42,0,42,0,'#87451c','#e3b155','#fff1b1','#a66625','#743218'),
      'M-20 6 Q-5 42 -23 54 L-45 58 L-48 71 Q0 84 48 71 L45 58 L23 54 Q5 42 20 6Z','#633923',2);
    fill(null,'M-21 53 Q0 60 21 53 M-45 62 Q0 72 45 62','#633923',2);
    for(let i=-36;i<=36;i+=8)dot('#ffe595',i,72-i*i*.004,1.7);
    c.translate(0,-22);
  }
  for(let i=0;i<16;i++){
    c.rotate(Math.PI/8); c.fillStyle=g;
    c.beginPath(); c.ellipse(0,37,6,id==='brooch'?(i%2?28:39):8,0,0,Math.PI*2); c.fill();
  }
  if(id==='brooch')for(let i=0;i<8;i++)at(0,0,1,()=>{
    fill('#2c5f5c','M0 43 Q9 52 0 69 Q-9 52 0 43Z','#663919',1.5);
    line('#d5e2b4',1.8,-1,47,-1,57);
  },i*Math.PI/4);
  ring(36,9,g);
  const stone=c.createRadialGradient(-14,-14,2,0,0,34);
  stone.addColorStop(0,'#ffeacc');stone.addColorStop(.23,id==='ring'?'#70d4cb':'#d96347');stone.addColorStop(1,id==='ring'?'#113737':'#4f1520');
  ring(16,32,stone);ring(28,1,'#ffdfa499');
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12;
    dot(i%2?'#844218':'#ffefb9',36*Math.cos(a),36*Math.sin(a),1.7);
  }
  rosette(c,0,0,21,'#ffde9959','#35132255');
  fill('#fff9d859','M-24 -8 Q-18 -27 4 -24 Q-16 -18 -24 -8Z');
  return cv;
}
