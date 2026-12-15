// Painted only when a leaf turns. No textures, frame loop or shared RNG.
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
      shape(col,x-1,y,x+w,z,x+w,161,x-1,161);
      if(z<y)shape('#ffd79725',x,y,x+w,z,x+w-12,z+17,x-10,y+21);
      y=z;x+=w;
    }
  }
  function tower(x,y,w,high) {
    const left=x-w/2;
    box(left,y,w,high,'#cc9462'); box(x+2,y,w/2-2,high,'#754744');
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
  shape('#cca16d',651,113,660,113,576,138,694,160,620,160,553,138);
  for(let i=0;i<45;i++){
    const x=r.int(0,840); if(x>524&&x<710)continue;
    const h=r.int(11,61); box(x,143-h,2,h,ink);disc(x,125-h*.32,h*.13,h*.61,'#13282b');disc(x+1,122-h*.32,h*.06,h*.5,'#2a4541');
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
  if(id==='seal'){c.fillStyle=g;c.fillRect(-18,8,36,56);c.fillRect(-47,59,94,13);c.translate(0,-22);}
  for(let i=0;i<16;i++){
    c.rotate(Math.PI/8); c.fillStyle=g;
    c.beginPath(); c.ellipse(0,37,6,id==='brooch'?(i%2?28:39):8,0,0,Math.PI*2); c.fill();
  }
  ring(36,9,g);
  const stone=c.createRadialGradient(-14,-14,2,0,0,34);
  stone.addColorStop(0,'#ffeacc');stone.addColorStop(.23,id==='ring'?'#70d4cb':'#d96347');stone.addColorStop(1,id==='ring'?'#113737':'#4f1520');
  ring(16,32,stone);ring(25,1,'#ffdfa499');
  return cv;
}
