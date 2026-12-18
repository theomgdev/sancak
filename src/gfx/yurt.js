import { traveller } from './figures.js';
import { brush } from './folio.js';
import { RNG, hash, hashStr } from '../core/rng.js';

// A seasonal steppe miniature, redrawn only when the ledger is opened.
export function yurtArt(g, s, y) {
  const canvas = document.createElement('canvas');
  canvas.width = 1680; canvas.height = 600;
  Object.assign(canvas.style, { width: '100%', height: 'auto', display: 'block' });
  const c = canvas.getContext('2d'), rng = new RNG(hash(g.seed, hashStr(s?.id || 'home')));
  const pen=brush(c);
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
      poly(col,x-114,160,x-67,top+(160-top)*.46,x-49,top+(160-top)*.39,x-31,top+(160-top)*.19,x-24,top+(160-top)*.23,x,top,x+49,top+(160-top)*.42,x+61,top+(160-top)*.39,x+122,160);
      c.save();c.clip();
      poly('#1c254433',x,top,x+122,160,x+15,160,x-8,top+30);
      for(let i=0;i<18;i++){
        const a=i*3.8,b=top+(160-top)*.034*i+7+Math.sin(i*5)*5;
        poly('#f3bc8c30',x-a,b,x-a-14,b+33+Math.cos(i)*14,x-a+2,b+12);
      }
      c.restore();
      if(top<65)poly('#ffe4bfa9',x-23,top+21,x,top,x+23,top+20,x+6,top+13,x,top+18,x-5,top+12);
    }
  }
  for(let i=0;i<100;i++)dot(rng.int(0,840),153,rng.int(4,16),rng.int(12,34),'#273f42');
  box(0,145,840,155,snow?wash(145,300,'#fff0d7','#9eb0bb'):fall?wash(145,300,'#dfab5f','#904e30'):wash(145,300,'#c6b868','#768645','#424a37'));
  poly('#639a9c',645,145,664,145,587,165,755,196,705,225,856,236,840,287,642,228,714,199,565,166);
  poly('#f1c888',366,145,370,145,309,173,513,226,359,300,226,300,476,227,296,173);
  for(let i=0;i<1000;i++)box(rng.int(0,840),rng.int(145,299),rng.float(1,9),.8,rng.pick(['#ffd98669','#25222843','#fff8bc30']));
  function tree(x,b,size) {
    dot(x,b,size*.25,1.8,'#24232c5e');
    poly(ink,x-2,b,x+1,b-size*.88,x+3,b);
    pen.line('#af7345',.85,x,b-1,x+1,b-size*.7);
    for(let j=0;j<7;j++){
      const a=rng.float(-.22,.22)*size;
      dot(x+a,b-size*.85+Math.abs(a),size*.18,size*.27,fall?'#ac4b31':'#28463e');
      pen.line(ink,1.25,x,b-size*.43,x+a,b-size*.83);
      dot(x+a-3,b-size*.91+Math.abs(a),size*.146,size*.15,snow?'#fcf1da':fall?'#eca345':'#738344');
      for(let l=0;l<11;l++) {
        const angle=l*14+j*1.4;
        dot(x+a+size*.14*Math.cos(angle),b-size*.84+Math.abs(a)+size*.21*Math.sin(angle),size*.055,size*.057,
          l%3?'#36243a32':snow?'#fff3cd99':'#fedc733f');
      }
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
    poly(snow?'#faf1db':wash(-77,-42,'#d89e68','#fae2af','#eac28f'),-59,-42,-12,-75,11,-75,59,-42);
    poly('#62343655',8,-74,57,-42,19,-42);
    for(let i=-5;i<=5;i++)pen.line('#97563d75',.9,i*2,-74,i*11,-42);
    pen.fill('#54273342','M-55 -31 Q3 -27 55 -31 V-35 H-55Z');
    box(-12,-77,24,4,ink);
    for(const z of [-41,-13]){
      box(-56,z,112,8,col);
      for(let a=-50;a<55;a+=10){
        poly(gold,a-4,z+4,a,z+1,a+4,z+4,a,z+7);
        pen.star(a,z+4,2.3,col);
      }
    }
    box(-14,-36,28,39,ink);box(-11,-33,22,33,'#724137');
    box(-9,-30,18,30,night?'#faac55':ink);
    for(const d of [-1,1]){
      pen.line('#4d372c',.9,d*8,-76,d*58,-41,d*74,4);
      for(let a=0;a<4;a++)pen.star(d*12,-32+a*8,2.4,gold);
    }
    poly(col,-9,0,9,0,16,11,-16,11);box(-14,6,28,2,gold);
    for(let i=0;i<12;i++)dot(i*2,-78-i*2,3+i,3,'#fff4c029');
    c.restore();
  }
  const count=(y?.families.length||0)+(y?.veterans.length||0)+(y?.artisans.length||0);
  for(const [i,x] of [234,546,128,680,314,603].entries())if(count>i)tent(x,161+i*3,.66,i%2?red:teal);
  tent(414,191,1.25,red);
  box(504,75,2,108,ink);poly(red,505,75,546,79,530,88,545,94,505,92);dot(515,84,4,4,gold);
  function person(x,b,col) {
    traveller(pen,x,b,.7,col,x>480?-1:1,x%3===0);
  }
  for(const [i,a] of (y?.artisans||[]).entries()){
    const x=62+i*93;
    box(x-31,198,5,45,ink);box(x+29,198,5,45,ink);
    for(let j=0;j<7;j++) {
      const col=j%2?red:gold;
      pen.at(x-30+j*10,204,1,()=>{
        pen.fill(col,'M-5 -10 H5 V0 Q0 6 -5 0Z');
        pen.fill(null,'M-5 -7 L-5 0 Q0 6 5 0','#47212966',.75);
      });
    }
    person(x-11,240,teal);box(x-22,232,48,11,wash(232,243,'#bf8751','#613833'));
    for(let j=0;j<3;j++)pen.at(x+2+j*9,231,.91,()=>{
      if(a.id==='potter'){
        pen.fill(wash(-14,1,'#cb7640','#b4532b','#6d2e30'),'M-4 -12 H4 L2 -8 Q8 -6 3 1 H-3 Q-8 -5 -2 -8Z');
        pen.line('#ffc478',1,-4,-5,4,-5);pen.dot(ink,0,-12,3.8,.9);
      }else{
        pen.box(a.id==='weaver'?red:'#87472a',-4,-9,8,10);
        pen.line(gold,1,-3,-8,3,-1);pen.line(gold,1,-3,-1,3,-8);
      }
    });
  }
  for(let i=0;i<(y?.families.length||0);i++)person(534+(i%5)*21+Math.floor(i/5)*9,207+i%2*4+Math.floor(i/5)*31,red);
  for(let i=0;i<(y?.veterans.length||0);i++)person(300+(i%5)*25+Math.floor(i/5)*7,241+i%2*7+Math.floor(i/5)*35,ink);
  for(let i=0;i<3+(y?.level||1)*2;i++){
    const x=549+(i%5)*39+Math.floor(i/5)*14+rng.int(-3,3),b=264+Math.floor(i/5)*24+rng.int(-3,3);
    dot(x,b,12,1.6,'#231c2a66');
    pen.at(x,b,1,()=>{
      pen.fill(ink,'M-9 -11 H-4 L-6 0 H-8 L-7 -6 M4 -10 H7 V0 H5Z');
      pen.fill(wash(-21,-5,'#fbebb8','#edcd93','#b07a57'),'M-10 -10 Q-14 -18 -7 -18 Q-4 -22 1 -19 Q6 -21 9 -17 Q14 -11 8 -9 Q7 -4 3 -6 Q-3 -4 -8 -7Z');
      pen.fill(ink,'M7 -14 Q8 -20 13 -18 L17 -20 L14 -16 L16 -10 Q11 -7 9 -12 L5 -13Z');
      pen.fill(null,'M-9 -15 Q-8 -12 -5 -13 Q-5 -10 -2 -11 M-3 -15 Q-2 -12 2 -14 Q4 -10 6 -13','#b07b5c99',.8);
      pen.dot(gold,12,-15,.8);
    },0,i%3?1:-1);
  }
  if(y?.age>=10)for(let i=0;i<7;i++)tree(24+i*30,285,31+Math.min(31,y.age/2));
  if(night)box(0,0,840,300,'#17174255');
  const light=c.createRadialGradient(480,240,3,480,240,62);
  light.addColorStop(0,'#ffe69ea0');light.addColorStop(1,'#eb713300');box(418,178,124,124,light);
  dot(480,240,22,6,ink);poly('#f07439',466,238,473,218,478,230,485,207,493,238);dot(481,233,7,8,gold);
  for(let j=0;j<8;j++)dot(464+j*4,241,2.7,1.5,'#a56339');
  for(let i=0;i<6;i++)pen.line(i%2?'#ffcf75':'#db6a37',1.35,471+i*3,237,475+i*3,226,471+i*3,219+Math.sin(i)*6);
  person(448,247,red);person(514,252,teal);
  for(let i=0;i<12000;i++)box(rng.next()*840,rng.next()*300,.75,.85,rng.chance(.5)?'#ffd39832':'#290e1832');
  c.strokeStyle='#ffc577bc';c.strokeRect(4,4,832,292);
  return canvas;
}
