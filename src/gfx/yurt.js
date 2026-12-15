import { RNG, hash, hashStr } from '../core/rng.js';

// A seasonal steppe miniature, redrawn only when the ledger is opened.
export function yurtArt(g, s, y) {
  const canvas = document.createElement('canvas');
  canvas.width = 1680; canvas.height = 600;
  Object.assign(canvas.style, { width: '100%', height: 'auto', display: 'block' });
  const c = canvas.getContext('2d'), rng = new RNG(hash(g.seed, hashStr(s?.id || 'home')));
  const snow = g.season === 'winter', fall = g.season === 'autumn', night = g.hour >= 19 || g.hour < 6;
  const gold = '#f5c577', ink = '#272334', red = '#9a372e', teal = '#246369';
  c.scale(2,2);
  function box(x,b,w,h,col) { c.fillStyle=col; c.fillRect(x,b,w,h); }
  function dot(x,b,w,h,col) { c.beginPath(); c.ellipse(x,b,w,h,0,0,Math.PI*2); c.fillStyle=col; c.fill(); }
  function poly(col,...a) {
    c.beginPath(); for(let i=0;i<a.length;i+=2)c.lineTo(a[i],a[i+1]);
    c.closePath();c.fillStyle=col;c.fill();
  }
  function wash(b,end,...cols) {
    const grad=c.createLinearGradient(0,b,0,end);cols.forEach((col,i)=>grad.addColorStop(i/(cols.length-1),col));return grad;
  }
  box(0,0,840,160,night?wash(0,150,'#15223d','#4a5f81','#dc9e6c'):wash(0,125,'#31657a','#ce9c79','#ffe0a0'));
  const sun=rng.int(145,590);
  for(const r of [68,49,34])dot(sun,51,r,r,'#ffdb7d21');
  dot(sun,51,25,25,night?'#ffeec9':'#ffdf92');
  for(let i=0;i<135;i++)dot(rng.int(0,840),rng.int(0,101),night ? .7 : rng.int(1,52),.9,night?'#ffefc0':'#ffd9993d');
  for(const [n,col] of ['#936969','#654965','#364753'].entries()) {
    for(let x=-100;x<940;x+=78) {
      const top=rng.int(26,89)+n*31;
      poly(col,x-114,160,x,top,x+122,160);
      poly('#1c254433',x,top,x+122,160,x+15,160,x-8,top+30);
      if(top<65)poly('#ffe4bfa9',x-23,top+21,x,top,x+23,top+20,x+6,top+13,x,top+18,x-5,top+12);
    }
  }
  for(let i=0;i<100;i++)dot(rng.int(0,840),153,rng.int(4,16),rng.int(12,34),'#273f42');
  box(0,145,840,155,snow?wash(145,300,'#fff0d7','#9eb0bb'):fall?wash(145,300,'#dfab5f','#904e30'):wash(145,300,'#c6b868','#768645','#424a37'));
  poly('#639a9c',645,145,664,145,587,165,755,196,705,225,856,236,840,287,642,228,714,199,565,166);
  poly('#f1c888',366,145,370,145,309,173,513,226,359,300,226,300,476,227,296,173);
  for(let i=0;i<1000;i++)box(rng.int(0,840),rng.int(145,299),rng.float(1,9),.8,rng.pick(['#ffd98669','#25222843','#fff8bc30']));
  function tree(x,b,size) {
    box(x-2,b-size,4,size,ink);
    for(let j=0;j<7;j++){
      const a=rng.float(-.22,.22)*size;
      dot(x+a,b-size*.85+Math.abs(a),size*.18,size*.27,fall?'#ac4b31':'#28463e');
      dot(x+a-3,b-size*.91+Math.abs(a),size*.146,size*.15,snow?'#fcf1da':fall?'#eca345':'#738344');
    }
  }
  for(let i=0;i<9;i++){tree(rng.int(0,120),rng.int(150,184),rng.int(50,105));tree(rng.int(737,840),rng.int(150,181),rng.int(45,91));}
  function tent(x,b,k,col) {
    c.save();c.translate(x,b);c.scale(k,k);
    dot(7,1,68,10,'#29222d69');
    const felt=wash(-64,0,'#ab704f','#ffe6b8','#ba835d');
    box(-55,-46,110,46,felt);
    dot(0,-2,55,7,'#bb865b');
    for(let a=-52;a<55;a+=8)box(a,-43,.9,42,'#663d3044');
    poly(snow?'#faf1db':'#f5d49f',-59,-42,-12,-75,11,-75,59,-42);
    poly('#62343655',8,-74,57,-42,19,-42);
    box(-12,-77,24,4,ink);
    for(const z of [-41,-13]){
      box(-56,z,112,8,col);
      for(let a=-50;a<55;a+=10)poly(gold,a-4,z+4,a,z+1,a+4,z+4,a,z+7);
    }
    box(-14,-36,28,39,ink);box(-11,-33,22,33,'#724137');
    box(-9,-30,18,30,night?'#faac55':ink);
    poly(col,-9,0,9,0,16,11,-16,11);box(-14,6,28,2,gold);
    for(let i=0;i<12;i++)dot(i*2,-78-i*2,3+i,3,'#fff4c029');
    c.restore();
  }
  const count=(y?.families.length||0)+(y?.veterans.length||0)+(y?.artisans.length||0);
  for(const [i,x] of [234,546,128,680,314,603].entries())if(count>i)tent(x,161+i*3,.66,i%2?red:teal);
  tent(414,191,1.25,red);
  box(504,75,2,108,ink);poly(red,505,75,546,79,530,88,545,94,505,92);dot(515,84,4,4,gold);
  function person(x,b,col) {
    dot(x,b,8,2,'#211e2999');box(x-4,b-8,8,8,ink);
    poly(col,x-5,b-22,x+5,b-22,x+8,b-4,x-8,b-4);box(x-5,b-15,10,2,gold);
    dot(x,b-25,4,5,'#c18458');dot(x,b-29,5,3,ink);
  }
  for(const [i,a] of (y?.artisans||[]).entries()){
    const x=62+i*93;
    box(x-31,198,5,45,ink);box(x+29,198,5,45,ink);
    for(let j=0;j<7;j++)box(x-35+j*10,194,10,12,j%2?red:gold);
    person(x-11,240,teal);box(x-22,232,48,11,'#613833');
    for(let j=0;j<3;j++)dot(x+j*9,228,5,6,a.id==='potter'?'#af5940':a.id==='weaver'?'#cd9547':'#694232');
  }
  for(let i=0;i<(y?.families.length||0);i++)person(539+i*15,207+i%2*9,red);
  for(let i=0;i<(y?.veterans.length||0);i++)person(300+i*16,244+i%2*8,ink);
  for(let i=0;i<3+(y?.level||1)*2;i++){
    const x=rng.int(555,752),b=rng.int(255,296);
    box(x-7,b-9,2,9,ink);box(x+5,b-9,2,9,ink);dot(x,b-12,11,7,'#fae0ad');dot(x+10,b-13,4,5,ink);
  }
  if(y?.age>=10)for(let i=0;i<7;i++)tree(24+i*30,285,31+Math.min(31,y.age/2));
  if(night)box(0,0,840,300,'#17174255');
  const light=c.createRadialGradient(480,240,3,480,240,62);
  light.addColorStop(0,'#ffe69ea0');light.addColorStop(1,'#eb713300');box(418,178,124,124,light);
  dot(480,240,22,6,ink);poly('#f07439',466,238,473,218,478,230,485,207,493,238);dot(481,233,7,8,gold);
  person(448,247,red);person(514,252,teal);
  for(let i=0;i<12000;i++)box(rng.next()*840,rng.next()*300,.75,.85,rng.chance(.5)?'#ffd39832':'#290e1832');
  c.strokeStyle='#ffc577bc';c.strokeRect(4,4,832,292);
  return canvas;
}
