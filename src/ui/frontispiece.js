// The original copperplate, separated at the shoreline and the pine ridge.

import { fir, crags, strata } from '../gfx/folio.js';
const TAU = 2*Math.PI;
function surface(w,h,cls) {
  const c=document.createElement('canvas');
  c.width=w; c.height=h; c.className=cls;
  c.setAttribute('aria-hidden','true');
  return c;
}
function star(x,cx,cy,r,color) {
  x.save(); x.translate(cx,cy);
  x.strokeStyle=color;
  for(let i=0;i<8;i++) {
    x.rotate(TAU/8);
    x.beginPath(); x.moveTo(-.24*r,-.55*r); x.lineTo(0,-r);
    x.lineTo(.24*r,-.55*r); x.lineTo(-.24*r,.55*r); x.stroke();
  }
  x.restore();
}
export function seal() {
  const c=surface(540,120,'sk-seal');
  const x=c.getContext('2d');
  x.lineWidth=2;
  star(x,270,60,54,'#dfba70');
  star(x,270,60,25,'#8eb5a5');
  for (const s of [-1,1]) {
    x.save(); x.translate(270,60); x.scale(s,1);
    x.fillStyle='#bd8f44';
    x.fillRect(69,0,194,2);
    x.fillRect(95,7,130,1);
    for(let i=0;i<3;i++) {
      x.translate(i?19:72,0); x.rotate(Math.PI/4);
      x.fillRect(-5,-5,10,10); x.rotate(-Math.PI/4);
    }
    x.restore();
  }
  return c;
}

export function citadel(far,city,pines,rng) {
  let x=far.c;
  const rand=(a,b)=>rng.float(a,b);
  function grad(y,end,...colors) {
    const g=x.createLinearGradient(0,y,0,end);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
  }
  function box(col,a,b,w,h) { x.fillStyle=col; x.fillRect(a,b,w,h); }
  function poly(col,...p) {
    x.fillStyle=col; x.beginPath(); x.moveTo(p[0],p[1]);
    for(let i=2;i<p.length;i+=2) x.lineTo(p[i],p[i+1]);
    x.closePath(); x.fill();
  }
  function oval(col,a,b,w,h=w) {
    x.fillStyle=col; x.beginPath(); x.ellipse(a,b,w,h,0,0,TAU); x.fill();
  }
  const sun=1048, height=266;
  box(grad(0,580,'#193b48','#728c8d','#edac7c','#ffda92','#ecb075'),0,0,1600,900);
  const glow=x.createRadialGradient(sun,height,44,sun,height,427);
  glow.addColorStop(0,'#ffe592'); glow.addColorStop(.39,'#f7bb6991'); glow.addColorStop(1,'#eb994200');
  box(glow,0,0,1600,680);
  x.lineWidth=.83;
  for (let i=0;i<64;i++) {
    x.save(); x.translate(sun,height); x.rotate(i*TAU/64);
    poly('#ffe4aa44',-1.2,-94,0,i%4?-135:-213,1.2,-94);
    x.restore();
  }
  for (const r of [84,89,104]) {x.beginPath(); x.arc(sun,height,r,0,TAU); x.strokeStyle='#ffdf9aab'; x.stroke();}
  oval('#fff3bf',sun,height,74);
  for(let i=0;i<62;i++) {
    const a=rand(30,1640),b=rand(24,415),s=rand(22,144);
    for (let j=0;j<19;j++) {
      const m=rand(-1,1);
      oval(j<7?'#f9d4a11c':'#ffe1ac1a',a+m*s,b+rand(-9,9)*(1-m*m),rand(.12,.44)*s,rand(.6,5));
    }
  }
  // Receding ridges. Each massif has a sunward face, hanging snow and
  // broken strata following the fold of its shoulder.
  for(let k=0;k<3;k++) {
    let a=365;
    while(a<1710) {
      const w=rand(121,304), b=rand(280,398)+k*69+65*Math.cos((a-sun)*.01), floor=580+20*k;
      const rock=['#ac887c','#7f7272','#53626b'][k];
      const light=['#f4bf8d','#bd8a73','#8c7266'][k];
      const f=a<sun?-1:1;
      const ridge=[a,b];
      for(let j=1;j<=22;j++) {
        const t=j/22;
        ridge.push(a+f*w*t*.56+rand(-16,11),b+(floor-b)*t);
      }
      poly(rock,...crags([a-w,floor,a-.56*w,b+(floor-b)*.43,a-.41*w,b+(floor-b)*.41,a-.16*w,b+37,a,b,
        a+.19*w,b+54,a+.32*w,b+68,a+.37*w,b+62,a+w,floor]));
      x.save();x.clip();
      poly(light,...ridge,a-f*w,floor,a-f*w*.39,b+rand(60,103),a-f*w*.28,b+rand(48,85));
      for(let j=0;j<40;j++) {
        const t=rand(.05,.96),u=a+f*t*w*.4,v=b+t*(floor-b);
        poly('#f5d19f25',u,v,u-f*rand(14,91),v+rand(48,115),u-f*rand(1,17),v+21);
      }
      if(k===0) poly('#ffe2b6b5',a,b,a+w*.18,b+52,a+10,b+26,a+22,b+55,a-14,b+24,a-49,b+58);
      strata(far,a,b,w,floor-b,false);
      x.restore();
      a+=w*rand(.57,1.06);
    }
    box(grad(365+k*69,564+k*56,'#fcd79200','#fcd79296'),0,365+k*69,1600,250);
  }
  box(grad(573,900,'#f9ce8e','#b79f7d','#50636a','#192d36'),0,573,1600,360);
  for(let i=0;i<2600;i++) {
    const a=rand(0,1600),b=rand(575,867);
    const glare=Math.abs(a-sun)<(b-544)*rand(.16,.86);
    box(glare?'#ffdc8cbd':rng.pick(['#303b4733','#ffe0bf47']),a,b,rand(3,65),rand(.4,1.9));
  }
  function tree(a,b,h,col) {
    if(h>180){ fir(pines,a,b,h,col);return; }
    if(h>45) {
      for(let j=0;j<9;j++){
        const q=j*.086;
        const y=b-h+q*h,w=h*(.006+q*.14);
        poly(col,a,y,a-w,y+h*.19,a,y+h*.15,a+1.2*w,y+h*.19);
      }
    }
    box(col,a-h*.018,b-h*.6,h*.036,h*.61);
    for(let j=0;j<6;j++) {
      const u=j*.119;
      const w=(.024+u*.151)*h;
      poly(col,a,b-h+h*u,a-w,b-h+h*(u+.31),a,b-h+h*(u+.273),a+w,b-h+h*(u+.29));
    }
  }
  function turret(a,b,w,h,col,gleam,roof=true) {
    box(col,a,b,w,h);
    box(gleam,a,b,w*.16,h);
    for(let j=0;j<Math.floor(h/9);j++){
      const rw=w/4;
      for(let t=0;t<3;t++)box((j+t)%2?'#e4b77713':'#211c2a4d',a+t*rw+j%2*rw*.8,b+j*9,rw-.7,7.6);
    }
    if (w>25) {
      for(let j=0;j<Math.floor(h/36);j++){
        const y=b+29+j*32;
        city.box('#18182855',a-1,y,w+2,3);
        city.box('#edb87866',a,y,w,1.4);
        if(y+18>b+h)continue;
        for(let t=0;t<2;t++){
          const z=a+w*(.34+.32*t);
          city.dot('#191b25',z,y+10,2.2,2.8);
          city.box('#191b25',z-2.2,y+10,4.4,7);
          if((j+t)%2)city.box('#fcb355aa',z-1.6,y+10,2,5);
        }
      }
    }
    box('#201e2855',a+w*.71,b,w*.29,h);
    box('#201e2866',a,b+5,w,3);
    box(col,a-2,b-2,w+4,5);
    if (roof) {
      poly('#753634',a-4,b-2,a+w*.5,b-w*.75,a+w+4,b-2);
      poly('#ce7241',a-4,b-2,a+w*.5,b-w*.75,a+w*.25,b-2);
      box(col,a+w*.5,b-w*.75-11,1.5,13);
    } else {
      for(let q=0;q<5;q++) box(col,a+q*w*.21,b-7,w*.14,6);
    }
    for(let j=0;j<3;j++) {
      const u=a+w*(.26+.23*j);
      box('#1d2028',u,b+11,w*.07,8);
      if(rng.chance(.22)) box('#ffad52',u,b+13,w*.048,6);
    }
  }
  x=city.c;
  // The upper citadel, banner and the prayer hall of the lower town.
  const stone='#343543', edge='#ae704e';
  poly('#41404a',945,647,1128,516,1252,343,1418,322,1600,437,1600,681);
  for(let i=0;i<68;i++) {
    const a=rand(1130,1610),b=326+Math.abs(1350-a)*.69+rand(0,34);
    tree(a,b,rand(17,78),'#3e4249');
  }
  box(stone,1255,283,169,106);
  turret(1306,216,53,172,stone,edge,false);
  turret(1355,240,33,116,stone,edge);
  turret(1239,262,35,138,stone,edge);
  turret(1396,251,33,119,stone,edge,false);
  for(let j=0;j<17;j++) box(stone,1246+j*10,277,6,9);
  box(stone,1333,125,2.6,94);
  oval('#e6a740',1334,124,4);

  for(let i=0;i<110;i++) {
    const a=rand(1134,1650),b=364+Math.max(0,1250-a)*1.2+rand(-13,134);
    const w=rand(13,36);
    box(grad(b,b+89,'#52424a','#343743'),a,b,w,90);
    box('#97684f',a,b,w*.19,56);
    poly(rng.pick(['#873e31','#573434','#733a2d']),a-2,b,a+w*.42,b-w*.54,a+w+3,b);
    poly('#f7b66055',a-2,b,a+w*.42,b-w*.54,a+w*.2,b);
    box('#211d2a77',a,b,w,2);
    box('#211d2a66',a,b+14,w,1.4);
    for(let q=0;q<2;q++)box('#271f2d77',a+w*(.3+q*.29),b+18,2.5,5.4);
    for(let q=0;q<3;q++) box(rng.chance(.18)?'#ffb752':'#292833',a+w*(.27+.22*q),b+6,2.1,4.8);
  }
  for(const a of [1156,1264]) {
    turret(a,386,13,154,'#57434a','#e09153',false);
    box(stone,a-4,384,21,5);
    box(stone,a+2,360,9,24);
    poly(stone,a,360,a+6,316,a+13,360);
    oval('#dba34b',a+6,315,2.6);
  }
  oval('#294249',1210,459,42,47);
  oval('#688280',1198,437,17,17);
  oval('#294249',1213,452,38,40);
  box('#51404a',1162,453,94,75);
  box('#bd8057',1209,397,2,18);
  for(let j=0;j<9;j++)box('#efad5f',1172+9*j,465,3,9);
  poly('#31323a',973,642,1156,491,1547,423,1600,389,1600,783);
  for(let i=0;i<140;i++) {
    const a=rand(1030,1630),b=461+Math.max(0,1240-a)*.76+rand(17,67);
    tree(a,b,rand(23,79),'#28323a');
  }
  // Arches are open windows onto the reflection.
  for(let j=0;j<10;j++) {
    const a=584+57*j,b=611+Math.abs(4-j)*3;
    x.fillStyle='#413942'; x.beginPath(); x.moveTo(a,b); x.lineTo(a+58,b);
    x.lineTo(a+58,680); x.lineTo(a+50,680); x.lineTo(a+50,b+34);
    x.bezierCurveTo(a+50,b+8,a+6,b+8,a+6,b+34); x.lineTo(a+6,680); x.lineTo(a,680); x.fill();
    for(let j=0;j<13;j++){
      const p=j*Math.PI/12;
      city.line('#c0825b77',1.3,a+28+22*Math.cos(p),b+34-19*Math.sin(p),a+28+28*Math.cos(p),b+34-27*Math.sin(p));
    }
    for(let j=0;j<8;j++)box('#d78b525d',a,b+12+j*6,5,1.3);
    box('#b26b4b',a,b,58,2);
    box('#37303b',a-2,b-5,6,13);
    for(let i=0;i<14;i++)box('#372f3d60',a-rand(0,14),680+i*2,rand(8,30),1.8);
  }
  poly('#273036',...crags([1009,651,1149,558,1600,497,1600,769,1163,724]));
  for(let i=0;i<70;i++){
    const a=1030+i*8.1,b=645-Math.min(104,i*4.8)-i*.45;
    const q=13+24*Math.sin(i*7.2);
    poly('#5f504345',a,b,a+8,b-12,a+q,b+23,a+q*.83,b+47);
  }
  for(let j=0;j<350;j++){
    const a=rand(1040,1600),b=654-(a-1020)*.24+rand(0,35);
    city.poly('#9d775f24',a,b,a+10,b-16,a+rand(6,24),b-25,a+9,b-11);
  }
  for(let i=0;i<7;i++){
    const a=1210+11*(i-3);
    x.beginPath(); x.moveTo(1210,413); x.quadraticCurveTo(a,425,a,453);
    x.strokeStyle='#ffc97777';x.lineWidth=1.1;x.stroke();
  }
  for(let j=0;j<28;j++){
    const a=1058+j*21,b=656-j*6.1+9*Math.cos(j*8);
    tree(a,b,29+20*Math.sin(j*3.9),'#222f37');
  }
  x=pines.c;
  poly('#15232b',0,427,506,530,978,828,1116,734,1371,564,1600,521,1600,909,0,909);
  for(let j=0;j<540;j++) {
    const a=rand(0,1650),b=838-Math.abs(a-972)*.49+rand(-8,129);
    tree(a,b,rand(22,94)*(1+Math.abs(a-972)/590),'#15232b');
  }
  for(let j=0;j<600;j++) {
    const a=rand(608,1588),b=855-Math.abs(a-975)*.48+rand(0,203);
    const lean=rand(-10,16),h=rand(11,50);
    pines.poly(j%2?'#111d2566':'#7a68401f',a-2,b,a+lean,b-h,a+1,b);
    if(j%8===0)pines.line('#d5a66435',1,a,b,a+lean,b-h);
  }
  for(const [a,b,h] of [[1440,805,405],[1556,805,483],[1344,905,291],[619,882,361],[537,831,421]])tree(a,b,h,'#0f1c21');
}
