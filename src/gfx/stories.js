// Composition runs once per selected plate. A paint callback receives
// elapsed seconds, never the campaign clock.
import {PI,TAU,sin,cos,ink,gold,heavens,fir,town,birds,banner,flecks} from './folio.js';
import {hammerPose,profile,arm,hand,companions,bequest,watchman,minstrel,artisan} from './figures.js';
import {caravan,courier,ship} from './procession.js';

const black='#101b22';
function meadow(b,rng,y,slope,color,shine,h=61) {
  const {box,grad,poly,line}=b;
  const ground=x=>y+(x-1180)*slope+sin(x*.016)*9+5*cos(x*.039);
  const edge=[];
  for(let x=0;x<=1600;x+=5)edge.push(x,ground(x));
  poly(grad(y-60,916,color,black),...edge,1600,1100,0,1100);
  for(let i=0;i<1700;i++){
    const x=rng.float(430,1630),v=ground(x)+rng.float(0,123),w=rng.float(4,24);
    line(i%2?shine+'22':'#16162533',rng.float(.4,1.6),x,v,x+w,v+w*slope+sin(v)*3);
    if(i%3)continue;
    const a=rng.float(-7,22),r=rng.float(6,h);
    poly(color,x-3,v,x+a,v-r,x+2,v);
    if(i%2)line(shine+'48',.95,x+1,v,x+a,v-r);
  }
}

function trees(b,rng,col,small=false,snow=false) {
  for(let j=0;j<62;j++){
    const x=j%2?rng.float(1410,1670):rng.float(470,874);
    fir(b,x,949,rng.float(180,small?350:682)*(.5+Math.abs(x-1160)/834),col,snow);
  }
}

function bough(b,rng,x,y,k,color,leaves) {
  function branch(x,y,a,len,d){
    const w=len*.083,u=x+len*cos(a),v=y+len*sin(a);
    b.poly(color,x-w*sin(a),y+w*cos(a),u-w*sin(a)*.62,v+w*cos(a)*.62,u+w*sin(a)*.62,v-w*cos(a)*.62,x+w*sin(a),y-w*cos(a));
    b.dot(color,u,v,w*.65);
    if(d) for(const turn of [-.45,.09,.48])branch(u,v,a+turn+rng.float(-.26,.26),len*rng.float(.55,.8),d-1);
    else if(leaves)for(let i=0;i<25;i++) {
      const f=rng.float(-30,30);
      b.dot(rng.pick(leaves),u+f,v+rng.float(-19,19),rng.float(4,13),rng.float(2,8),a+f/31);
    }
  }
  b.at(x,y,k,()=>branch(0,0,3,162,4));
}

function arch(b) {
  const {fill,line,box,star,at}=b;
  fill('#222932','M0 0 H1600 V900 H1540 V372 Q1536 152 1180 39 Q824 152 820 372 V900 H0Z');
  fill(null,'M807 837 V372 Q812 143 1180 25 Q1548 143 1554 372 V837','#78503e',12);
  fill(null,'M817 873 V372 Q825 152 1180 39 Q1534 152 1542 372 V873','#f1ae5a',3);
  for(const f of [1,-1])at(1180-389*f,0,1,()=>{
    for(let j=0;j<15;j++){
      box('#161d27',-55+j%2*28,35+j*55,73,53);
      star(-11,60+j*55,16,'#8a5833');
      star(-11,60+j*55,11,'#382735');star(-11,60+j*55,6,'#c28149');
      for(let a=-1;a<=1;a+=2)line('#97643d80',1.6,-11,36+j*55,-11+a*24,60+j*55,-11,84+j*55);
    }
    box(b.grad(373,900,'#382a32','#553738','#241e28'),-5,373,29,536);
    for(let i=0;i<7;i++)line('#ac7a4b62',1.2,-3+i*3,384,-3+i*3,760);
    box('#413238',2,373,31,539);box('#926046',27,373,6,539);
    for(const y of [352,370,756,775]){
      box('#161e27',-32,y,92,16);box('#ae7548',-33,y,94,3);
      for(let j=0;j<8;j++)star(-23+j*10,y+8,4,gold);
    }
    for(let j=0;j<14;j++){
      const angle=.5+1.05*j/14;
      line('#0f19237a',2,16+j*10,232-j*13,16+j*10-36*cos(angle),232-j*13-36*sin(angle));
    }
  },0,f);
}

function lamp(b,x,y,k,t) {
  const {at,poly,line,box,glow,dot}=b;
  const angle=sin(t*.94+x)*.041;
  // The top of the suspension stays planted in the arch.
  at(x-410*k*sin(angle),y+410*k*(cos(angle)-1),k,()=>{
    line('#251e25',2,0,-410,0,-43);
    for(let i=0;i<21;i++)dot('#a97748',0,-257+i*10,2);
    b.fill(b.grad(-46,40,'#ad6b3c','#3d2528','#5c352b','#43242a'),'M0 -49 Q2 -35 23 -16 L15 19 Q7 23 0 44 Q-8 23 -15 19 L-23 -16 Q-2 -35 0 -49Z');
    b.fill(null,'M-17 -19 Q-2 -32 0 -43 Q4 -31 17 -19 M-10 20 L0 32 L10 20','#e6ac64',1.3);
    poly(b.grad(-15,18,'#be6231','#ffe4a0','#da802f'),-19,-13,19,-13,13,17,-13,17);
    for(const a of [-14,-7,7,14])line('#532627',2,a,-14,a*.66,18);
    for(const a of [-17,17])box('#ba7741',-24,a,48,4);
    for(let i=-3;i<=3;i++)dot('#ebaf63',6*i,-15,1);
    b.star(0,-1,7,'#8d4a2d'); b.star(0,-1,4,'#fff7c7');
    dot(gold,0,41,4);glow(0,0,86,'#ffab47',.42+.053*sin(t*2+x));
  },angle);
}

function water(b,rng,x,y,colors) {
  b.box(b.grad(y,908,...colors),0,y,1600,920-y);
  for(let i=0;i<2700;i++) {
    const a=rng.float(0,1610),v=rng.float(y,905);
    const hot=Math.abs(a-x)<(v-y+33)*rng.float(.2,.91);
    b.box(hot?'#ffdf9a92':rng.pick(['#2c2c403a','#fff4d436']),a,v,rng.float(7,82),rng.float(.6,2.5));
  }
}
export function shimmer(b,t,x,y,w,h) {
  for(let j=0;j<128;j++){
    const q=(j*.6741)%1, a=x+sin(j*18.74)*w*q+9*sin(t+j);
    b.c.globalAlpha=.25+.25*sin(t*1.6+j*4.31);
    b.box('#ffe8aa',a,y+h*q,5+31*q,1.8);
  }
  b.c.globalAlpha=1;
}

function flame(b,t,x,y,k) {
  b.at(x,y,k,()=>{
    b.glow(0,-48,225,'#f87920',.65+.045*sin(t*7));
    for(let i=0;i<23;i++){
      const h=(23+67*(.5+.5*sin(i+t*4.8)))*(1-i/45);
      const u=sin(i*14.24)*(57-i), v=sin(t*3+i)*14;
      const c=b.c;
      c.beginPath();c.moveTo(u-14,4);
      c.bezierCurveTo(u-37,-h*.42,u+v+9,-h*.71,u+v,-h-18);
      c.bezierCurveTo(u+v+23,-h*.74,u+5,-h*.67,u+20,-h*.41);
      c.quadraticCurveTo(u+27,3,u,6);
      c.fillStyle=i<7?'#e4451aba':i<15?'#ff9c27bd':'#ffe291cb';
      c.fill();
    }
    b.dot('#fff1b7',0,0,44,8);
  });
}

function encampment(b,rng) {
  const {at,line,poly,box,grad,dot,glow}=b;
  for(let i=0;i<210;i++)fir(b,rng.float(320,1640),590,rng.float(33,147),'#1a2b34');
  box(grad(520,900,'#24303a','#3e3032','#121e23'),0,540,1600,420);
  for(const [x,y,k] of [[1122,505,.58],[1310,531,.68],[830,608,1.22],[1530,625,1.38]]){
    at(x,y,k,()=>{
      poly(grad(-109,0,'#a16e50','#523639','#332833'),-119,0,-63,-69,0,-113,64,-69,120,0);
      poly(grad(-104,2,'#cd8860','#66433e'),0,-113,64,-69,111,0,42,-4);
      for(let j=-4;j<=4;j++)line('#b77c4e80',1,0,-112,j*26,-4);
      for(let j=-3;j<=3;j++){
        poly('#361f2b5c',0,-111,j*26+12,-1,j*26+1,-1);
        line('#aa7857',1.2,-76,-47,0,-40,79,-47);
        b.star(j*19,-32,4,'#edb37290');
      }
      line('#262026',4,0,-105,0,-129);
      line('#302b32',1.6,0,-119,-148,5);
      poly('#1e2029',-25,0,0,-69,26,0);poly('#e38336',-17,0,0,-45,12,0);
      dot('#24232b',0,3,124,5);glow(0,-15,75,'#ed7737',.29);
    });
  }
  glow(1190,689,352,'#e67a2a',.47);
  for(let j=0;j<220;j++){
    const x=rng.float(690,1670),y=rng.float(580,860);
    dot('#241e2c66',x,y,rng.float(4,45),rng.float(1,4));
  }
  for(const x of [940,1440]){
    box(grad(660,738,'#8c5534','#492e2b','#271e26'),x-67,661,155,77);
    dot('#533329',x+86,699,22,38);
    for(let j=1;j<=5;j++){
      const ring=[];
      for(let k=0;k<=23;k++){
        const angle=k/23*TAU;
        ring.push(x+86+(22-j*3.8)*cos(angle)+sin(k*5)*1.6,699+(39-j*7)*sin(angle)+cos(k*8)*2);
      }
      line('#ce875785',1.2,...ring);
    }
    line('#311d24',2,x+80,690,x+73,678,x+81,673,x+83,665);
    for(let j=0;j<16;j++)line('#efb17049',1+(j%2),x-67,666+j*4,x-32,663+j*4+sin(j)*4,x+55,666+j*4+cos(j)*4);
    line('#bd7645',2,x-67,662,x+85,662);
  }
  for(let i=0;i<26;i++) {
    const a=i/26*TAU;
    const x=1190+127*cos(a),y=769+35*sin(a);
    poly(grad(y-11,y+10,'#9b5c38','#58302a','#30212a'),x-24,y+3,x-17,y-8,x+2,y-11,x+18,y-7,x+23,y+6,x+9,y+10,x-14,y+9);
    poly('#d4824c77',x-17,y-8,x+2,y-11,x+18,y-7,x-8,y-1);
    line('#f9974c',1.6,x-10,y-8,x,y-10,x+8,y-8);
  }
  for(const a of [-1,1])at(1190+a*190,753,1,()=>{
    b.fill(grad(-5,6,'#fff4bc','#f7c979','#5f4543'),'M-105 -5 L63 -4 L81 0 L64 5 L-105 6Z','#42282a',1.3);
    line('#8d5e41',1.45,-104,0,59,0,75,.3);
    line('#fff4ba',1.4,-93,-4,-26,-3,32,-3);
    b.fill(grad(-5,6,'#965043','#532f2c','#211e2a'),'M-150 -5 H-100 V5 H-150Z');
    b.fill(grad(-16,16,'#f5c376','#cc8a43','#8d5235'),'M-108 -16 Q-99 -15 -98 -10 L-103 -11 L-101 -3 L-90 0 L-101 3 L-103 11 L-98 10 Q-99 15 -108 16 L-112 0Z','#452d27',1);
    dot('#342931',-105,0,4);dot(gold,-105,-1,2.2);
    for(let j=0;j<7;j++)line('#cd864a',1.4,-145+5*j,-4,-142+5*j,4);
    dot('#d5a35d',-150,0,7,7);dot('#6e3026',-150,0,4,4);
  },-.13*a,-a);
}

function campMotion(b,t) {
  companions(b,t);
  b.glow(1190,681,311,'#ffa84b',.26+.036*sin(t*3.4));
  // Leave clear ground between each boot and the widest flame.
  flame(b,t,1190,762,1.04);
  for(const j of [-1,1]){
    b.line('#3c2523',18,1190+j*65,747,1190-j*56,785);
    for(let i=-3;i<=3;i++)b.line(i%2?'#ac544080':'#1c1a2188',1.35,1190+j*65,747+2*i,1190+j*11,763+2.5*i,1190-j*56,785+2*i);
    b.dot('#7f3b27',1190-j*56,785,8,8);
    b.dot('#e5773355',1190-j*56,785,4,5);
    b.line('#a64b24',3,1190+j*64,743,1190-j*56,782);
  }
  flecks(b,t,'fire',1190,445,76,287,51);
}

function horizon(b,rng) {
  b.box(b.grad(515,771,'#572a3300','#502a32','#1d212c'),0,515,1600,390);
  for(let j=0;j<6;j++){
    const x=770+j*155,y=523+40*sin(j*2.3);
    const color='#322630';
    b.line(color,3,x,y+55,x+12,y-100);
    b.poly('#6d3131',x+12,y-100,x-74,y-86,x-52,y-81,x-111,y-49,x+10,y-60);
  }
  for(let j=0;j<740;j++){
    const x=rng.float(-10,1620),y=534+sin(x*.009)*26+rng.float(-9,38);
    b.dot('#372732',x,y,5,8);
    b.poly('#372732',x-7,y+7,x,y,x+7,y+11,x+13,y+44,x-12,y+44);
    if(j%4===0)b.line('#382633',2,x,y+26,x+13,y-45);
  }
  b.box(b.grad(472,643,'#de6d3900','#c14d267c','#432833'),0,472,1600,306);
  for(let j=0;j<240;j++){
    const x=rng.float(540,1620), y=rng.float(611,778);
    b.dot('#a9694539',x,y,rng.float(4,39),rng.float(.7,2.5));
  }
  meadow(b,rng,694,-.14,'#342532','#d3542f',38);
  b.poly('#1a1f27',908,770,1071,601,1452,664,1600,616,1600,900,901,900);
  b.line('#241e29',8,1483,738,1424,185);
  b.dot('#be824e',1424,185,8);
}

function forge(b,rng) {
  const {box,poly,line,dot,glow,grad,fill}=b;
  box('#242028',0,0,868,900);box('#231f25',1458,0,155,716);
  for(let i=0;i<8;i++){
    const a=i*96;
    box('#39252a',1450,a,152,93);
    box('#935035',1450,a,5,93);
    line('#5c3329',3,1450,a+51,1600,a+51);
  }
  box('#281f27',0,0,1600,116);
  poly('#291d23',852,322,1010,110,1050,110,850,402);
  poly('#281f22',1470,286,1326,113,1268,113,1470,340);
  for(let j=0;j<15;j++)line('#8b54303b',rng.float(1,4),657,rng.float(60,109),1600,rng.float(55,116));
  for(const [a,v] of [[889,350],[936,255],[1408,290]])b.at(a,v,1,()=>{
    // Linked chain, hook and loop supporting a repoussé copper pan.
    line('#291d23',2,0,81-v,0,-45);
    for(let j=-51;j>81-v;j-=10){
      dot('#291e24',0,j,3,7);dot('#93613d',-.6,j,1.8,5.9);dot('#442728',0,j,1.1,4);
    }
    fill(null,'M0 -50 Q-9 -42 -4 -38 C2 -32 10 -41 5 -45 M-4 -38 L-4 -25 M4 -38 L4 -25','#392128',4.7);
    fill(null,'M-3 -47 Q-8 -39 -2 -37 M4 -38 L4 -25','#f1a053',1.25);
    dot('#392129',0,1,31,33);
    const copper=b.c.createRadialGradient(4,-10,1,2,3,32);
    for(const [i,col] of ['#ac522c','#6b2e25','#572328','#d37b43','#73352c'].entries())copper.addColorStop(i/4,col);
    dot(copper,0,1,29,30);
    fill(null,'M-27 4 Q-24 33 6 29 M-15 11 Q-8 25 13 17 M-19 -19 Q-4 -30 10 -24','#ffc574',1.45);
    b.star(0,2,15,'#bf603671');b.star(0,2,11,'#6a2f28');
    for(let j=0;j<18;j++)dot('#ffd1807d',22*cos(j*PI/9),1+22*sin(j*PI/9),1.05,1.55);
    dot('#421e22',0,-23,4);dot('#eba862',0,-24,2.4);
  });
  for(let i=0;i<11;i++){
    line('#ac693d54',1.4,859,349+i*3,940,210+i*5,1003+i*3,119);
    for(let j=0;j<7;j++)line('#f2995626',1.2,1468+i*11,11+91*j,1497+i*8,45+91*j);
  }
  box(grad(550,900,'#512d2c','#141922'),0,541,1600,400);
  glow(1064,537,344,'#f07829',.75);
  box(grad(634,879,'#76452c','#422325','#231d24'),970,642,188,247);
  for(let i=0;i<53;i++){
    const y=rng.float(698,830),x=rng.float(971,1151);
    line('#d277333b',rng.float(.8,3),x,y,x+3,y-19,x-1,y-41);
  }
  fill(grad(618,696,'#9c5834','#483039','#291f27'),'M933 617 Q1064 644 1197 617 L1171 689 L1135 699 H990 L954 680Z');
  line('#ad6636',5,945,640,1185,640);
  for(let j=0;j<16;j++){
    const x=967+j*13;
    dot('#281f27',x,657,4.8);dot('#b07746',x+1,656,3.2);dot('#daa255',x+2,655,1.4);
  }
  for(let j=0;j<2;j++)box('#1d1f27',966,727+44*j,194,8);
}

function harbour(b,rng) {
  const {box,poly,dot,line}=b;
  water(b,rng,1034,553,['#ed9a6e','#86666a','#385463','#182832']);
  poly('#473340',1280,592,1401,511,1600,449,1600,616);
  for(let i=0;i<45;i++){
    const x=rng.float(1430,1620),y=460+sin(x)*32;
    box('#3a3540',x,y,45,75);poly('#572f32',x,y,x+22,y-20,x+45,y);
    box('#fbb15c',x+7,y+11,5,8);
  }
  poly(b.grad(305,566,'#7f4638','#452835','#241f2a'),1337,563,1356,309,1394,309,1412,563);
  poly('#de914e',1337,545,1356,309,1365,309,1352,518);
  for(const y of [306,351,438,524]){
    box('#382930',1347-(y-306)*.07,y,57+(y-306)*.14,10);
    line('#9e674c',2,1347,y,1404,y);
  }
  for(let j=0;j<17;j++){
    const y=362+j*10;
    line('#e8975644',1,1355-j*.79,y,1398+j*.7,y);
    line('#271f2b99',1.2,1368+j%3*12,y,1367+j%3*12,y+10);
  }
  for(const y of [380,470])b.at(1372,y,1,()=>{
    b.fill('#f5a75b','M-6 22 V4 Q-6 -2 0 -6 Q6 -2 6 4 V22Z');
    b.fill(null,'M-5 21 H6 M0 -4 V21 M-6 7 H6','#46272d',2);
  });
  box('#ffbc64',1356,268,38,38);
  for(let j=0;j<4;j++)box('#382931',1356+j*12,266,3,46);
  poly('#302633',1340,268,1376,232,1412,268);dot(gold,1376,232,3);
  for(let j=0;j<16;j++){
    const x=1335+j*17,y=583+sin(j)*21;
    poly(b.grad(y-31,y+20,'#755044','#342d37','#242532'),x-36,y+9,x-29,y-17,x-7,y-30,x+19,y-27,x+44,y+11,x+19,y+18,x-9,y+17);
    poly('#c6794566',x-36,y+9,x-29,y-17,x-7,y-30,x+8,y-24,x-23,y-11);
    line('#d5874e73',1,x-35,y+11,x-5,y+18,x+19,y+18);
  }
}

function reeds(b,rng) {
  for(let i=0;i<156;i++){
    const u=rng.float(460,1660),v=randHeight(u);
    const lean=rng.float(-48,48);
    b.poly(black,u-6,925,u+lean*.52,(925+v)*.5-11,u+lean,v,u+3,925);
    if(i%3===0) {
      b.line('#cc8d5759',1.2,u+lean,v,u+lean*.54,(925+v)*.5,u+1,918);
      const a=(925+v)*.5;
      b.poly('#102028',u-1,914,u+lean*.5,a,u+lean*.5+30,a-25,u+lean*.5+8,a+8);
    }
    if(i%4===0) {
      b.dot('#1a2327',u+lean,v,5,26,lean*.004);
      for(let j=-5;j<=4;j++)b.dot('#db9e5930',u+lean-2-j*lean*.016,v+j*4,1.5,2.5);
    }
  }
  function randHeight(u){return 918-rng.float(16,147)-Math.abs(u-1130)*.36;}
}
function flight(b,t) {
  for(let j=0;j<7;j++){
    const a=t*.078+j*.33, x=1266-82*j+147*cos(a),y=214+j*39+27*sin(a*2.4);
    const k=1.16-j*.111;
    b.at(x,y,k,()=>{
      const p=sin(t*2.04-j*.46), h=29*p;
      const c=b.c;
      c.beginPath(); c.moveTo(8,6);
      c.bezierCurveTo(-34,-26+h,-59,-45+h,-93,-36+h);
      c.quadraticCurveTo(-102,-32+h,-114,-23+h);
      c.bezierCurveTo(-76,-28+h,-40,1+h*.6,-19,7);
      c.closePath();c.fillStyle=b.grad(-32+h,5,'#845848','#60373a');c.fill();
      b.poly('#6c4140',-52,-27+h,-33,-24+h*.85,11,4,-26,6);
      for(let i=0;i<6;i++){
        c.beginPath(); c.moveTo(-69+i*4.1,-34+h);
        c.quadraticCurveTo(-47+i*3,-20+h,-25+i*3,1);
        c.strokeStyle='#e399694d';c.lineWidth=1.05;c.stroke();
      }
      for(let i=0;i<7;i++){
        const x=-72-i*3,y=-36+h+i*1.35;
        b.at(x,y,1,()=>b.fill('#4d3640','M9 -1 Q-12 -6 -37 5 Q-16 5 5 4Z'),-.06*i);
      }
      b.line('#573939',3,-17,1,-62,13,-100,15);
      b.line('#573939',2,-27,1,-61,17,-104,19);
      b.fill('#f6d99c','M-51 3 Q-26 -10 13 -4 Q44 0 62 -16 Q69 -23 73 -14 C49 -7 29 12 -2 13 Q-41 12 -51 3');
      b.fill(null,'M-43 7 Q-13 17 11 11 L66 -12','#9a6242',1.4);
      b.fill('#422736','M45 -3 Q59 -27 73 -20 L77 -16 Q57 -10 45 -3Z');
      b.fill('#9d3829','M60 -17 Q69 -26 76 -19 Q71 -14 60 -17');
      b.poly('#462a2a',74,-20,100,-19,73,-15);
      b.line('#f3b975',.91,75,-19,96,-19);
      b.fill(null,'M65 -13 Q48 -4 40 1 M-27 7 Q-6 10 10 8','#fff4d4',1.7);
      b.dot('#151721',72,-18,1.45);
      b.fill(null,'M-45 6 C-6 -6 19 13 60 -10 M-29 8 Q-2 14 9 8','#b269476e',1.2);
      // Rotate the primaries about the wrist. At the bottom of the
      // downstroke the fan folds against the back without separating.
      const wristX=-57+6*p,wristY=-53+42*p;
      const elbowX=-11-18*p,elbowY=-31+h;
      c.beginPath();c.moveTo(-33,3);
      c.bezierCurveTo(elbowX-38,elbowY+9,wristX-16,wristY+8,wristX-21,wristY-3);
      c.lineTo(wristX+4,wristY-7);
      c.bezierCurveTo(elbowX+21,elbowY-8,1,2,15,5);
      c.quadraticCurveTo(-13,10,-33,3);
      c.fillStyle=b.grad(wristY-14,9,'#ecad70','#f9da95','#fff1c5');c.fill();
      c.save(); c.clip();
      for(let i=0;i<12;i++){
        const xx=wristX+5-i*2.5;
        c.beginPath(); c.moveTo(xx,wristY-9);
        c.quadraticCurveTo(elbowX+15-i*4.4,elbowY-1,9-i*3.8,6);
        c.strokeStyle=i%2?'#fff4d87a':'#9e584722';c.lineWidth=1.4;c.stroke();
      }
      c.restore();
      b.at(wristX,wristY,1,()=>{
        for(let i=7;i>=0;i--){
          const x=6-i*3;
          b.at(x,i*.9,1-.014*i-.08*cos(i*.78),()=>{
            b.fill(b.grad(-40,7,'#2c252f','#503645','#69515a'),
              'M5 5 Q7 -14 1 -40 Q-8 -28 -7 -11 L-3 5Z');
            b.fill(null,'M1 -36 Q-2 -22 -1 -2','#f7c28b4d',.95);
            b.fill('#d9a565','M-5 5 Q-2 -7 2 -4 Q4 -4 6 5Z');
          },-i*.078);
        }
      },-.67-p*.67);
    },-.08);
  }
}

export function landscape(id,b,rng) {
  heavens(b,id,rng);
  if(id==='caravan')town(b,rng,1025,460,1.03);
  if(id==='heir'||id==='forge'||id==='song')town(b,rng,1126,id==='song'?605:553,.76,'#524048','#af7451');
  if(id==='pass')town(b,rng,1048,491,.46,'#465260','#e4bb8d');
  if(id==='strait')town(b,rng,755,515,.65);
}

export function setting(id,b,rng) {
  const {grad,fill,poly,box,line,dot}=b;
  switch(id) {
    case 'caravan':
      box(grad(483,905,'#c78b57','#a0613b','#3e2c34'),0,483,1600,450);
      for(let i=0;i<2400;i++)box(i%2?'#ffd28c31':'#37273235',rng.float(480,1600),rng.float(484,878),rng.float(2,62),rng.float(1,3));
      // Wheel ruts, hoofprints and an eroded verge scale with the road.
      const track=rng.fork('road');
      const near=[],far=[];
      for(let i=0;i<=72;i++){
        const q=i/72, x=1046+559*q;
        near.push(x,484+298*q+track.float(-8,8)*q);
        far.unshift(x,481+194*q+track.float(-9,9)*q);
      }
      poly(grad(482,774,'#ecc286','#f4ba76','#b37847'),...near,...far);
      b.c.save(); b.c.clip();
      for(let i=0;i<900;i++){
        const q=track.float(0,1),x=1046+562*q,y=483+track.float(192,302)*q;
        line(i%3?'#ffeab04a':'#622e2b36',.62+q,x,y,x+track.float(2,27)*q,y+.3);
      }
      for(const side of [-1,1]){
        for(let i=0;i<60;i++){
          const q=(i/60)**1.45,x=1044+567*q,y=483+(232+side*16)*q;
          line('#82462d33',.6+q*1.6,x,y,x+22*q,y+q*(9+side*.6));
          if(i%2)dot('#66342942',x,y+q*(7+sin(i)*5),5*q,2*q,.36);
        }
      }
      b.c.restore();
      for(let i=0;i<68;i++){
        const q=track.float(.05,1),x=1046+545*q;
        const y=483+(i%2?194-track.float(1,46):298+track.float(1,39))*q;
        const k=track.float(.22,1)*q;
        dot('#38262f59',x,y,19*k,3*k);
        if(i%3){
          for(let j=0;j<13;j++){
            const u=x+cos(j*5.8)*10*k,v=y-(6+7*Math.abs(sin(j*3.4)))*k;
            line(j%2?'#835538':'#c2833e',1.3,x,y,u,v);
            dot('#eeba66',u,v,1.7*k,2.7*k,.43);
          }
        } else {
          poly('#765040',x-11*k,y,x-8*k,y-6*k,x+5*k,y-8*k,x+13*k,y);
          poly('#e0a763',x-11*k,y,x-8*k,y-6*k,x+5*k,y-8*k,x-5*k,y-3*k);
        }
      }
      for(let j=0;j<17;j++){
        const x=rng.float(715,951);
        const h=rng.float(31,86);
        poly('#433639',x-h*.09,468,x-h*.045,482-h*.76,x,482-h*1.1,x+h*.083,471);
        for(let a=0;a<28;a++){
          const q=a/28,dx=h*.094*sin(q*PI);
          dot(a%3?'#403737':'#63463a',x+dx*cos(a*2.43),481-h*q,h*.038+dx*.41,h*.067);
          if(a%3===0)dot('#bf744932',x-dx,481-h*q,h*.04,h*.051);
        }
        box('#573f31',x-1,479-h*.5,2,h*.65);
        dot('#49303266',x,488,22,3);
      }
      for(let i=0;i<105;i++){
        const x=rng.float(710,1520), y=rng.float(514,815);
        if(Math.abs(y-483-(x-1046)*.46)<28+(y-480)*.15)continue;
        const size=(y-459)*.0036;
        b.at(x,y,size,()=>{
          line('#eab36066',2,-51,2,-9,-3,19,-4,55,-1);
          line('#65343166',1,-44,5,-11,1,36,0);
          if(i%4)return;
          for(let j=0;j<9;j++){
            const u=j*4-16,v=10+5*cos(j*14.5);
            poly(j%2?'#66342d':'#91502e',u,0,u+sin(j*3)*8,-v,u+3,0);
            line('#edb96c99',1.3,u,-2,u+sin(j*3)*8,-v);
          }
        });
      }
      break;
    case 'camp': encampment(b,rng);break;
    case 'vigil': horizon(b,rng);break;
    case 'song':
    case 'heir':
      if(id==='heir')arch(b);
      else water(b,rng,995,581,['#eeaa6e','#544253','#1a2830']);
      for(let i=0;i<18;i++){
        const x=670+i*54;
        box('#3e3439',x,570,15,118);dot('#744538',x+7,571,10);
        box('#262630',x-16,548,59,16);
      }
      for(let i=0;i<18;i++){
        const x=670+i*54;
        box('#ae6844',x+2,583,2.3,74);box('#201e29',x+11,583,3,74);
        for(const y of [588,633,646]){
          box('#3e2631',x-2,y,19,5);box('#d08b4e',x-2,y,19,1.5);
        }
        b.star(x+7,571,8,'#cf8448');dot('#6a352c',x+7,571,3.2);
      }
      box('#c5824d',613,545,982,4);
      box(grad(658,900,'#654538','#302b32','#1c242b'),0,660,1600,251);
      for(let j=0;j<8;j++)line('#f7c09736',2,580,666+j*j*5,1600,666+j*j*5);
      if(id==='song'){
        box(grad(660,763,'#6d4236','#432830','#201e29'),1260,661,168,102);
        for(let j=0;j<8;j++)box('#2c2129',1263+j*21,669,2,84);
        for(const y of [668,737]){
          box('#201c24',1258,y,172,12);box('#b37449',1258,y,172,2);
          for(let j=0;j<8;j++)dot('#c89a67',1268+j*21,y+6,1.8);
        }
        fill('#874134','M1250 656 H1434 L1430 703 Q1367 693 1252 704Z');
        for(let j=0;j<14;j++)b.star(1259+j*12,691,5,'#c89048');
        fill(null,'M1251 698 Q1356 689 1428 697 M1252 683 Q1367 676 1429 681','#eab467',1.2);
        fill('#241f2a','M1431 753 Q1492 519 1437 356 Q1373 229 1291 173 L1300 119 L1444 256 L1547 0 L1600 0 V730Z');
        for(let j=0;j<10;j++)line('#c584483b',2,1450+j*11,732,1466+j*11,477,1462+j*8,351,1410+j*8,260+j*5);
        bough(b,rng,1511,213,.95,ink,['#26323a','#1f2932','#1d2931']);
      }
      break;
    case 'strait':harbour(b,rng);break;
    case 'pass':
      for(let j=0;j<170;j++){
        const x=rng.float(360,1600),y=583-129*cos(x*.008)+45*sin(j);
        if(Math.abs(x-1048)>144)fir(b,x,y,rng.float(48,175),'#465765',true);
      }
      fill(grad(497,823,'#f5ddb4','#a2afb0','#6a7a86'),'M0 374 Q548 320 898 526 L962 497 Q1030 534 1132 499 Q1428 570 1600 419 V920 H0Z');
      const ice=rng.fork('cornice');
      for(let j=0;j<29;j++){
        const a=ice.float(548,1640),y=ice.float(562,845);
        const w=ice.float(28,162);
        const swale=[];
        for(let l=0;l<=20;l++){
          const q=l/20;
          swale.push(a+q*w,y-sin(q*PI)*w*.076+ice.float(-1.4,1.4));
        }
        poly(grad(y-w*.08,y+12,'#4f62762f','#4e658600'),...swale,a+w,y+16,a,y+16);
        line('#fffadd70',1.2,...swale);
      }
      fill('#eff1e07d','M1034 502 Q1180 543 1125 586 Q1003 646 1185 682 L1477 892 H1167 Q922 661 1042 614 Q1197 542 1034 502');
      fill(null,'M966 508 Q1060 541 1130 505 Q1380 568 1600 425 M1410 490 Q1493 486 1579 441','#fff5d798',3);
      for(let j=0;j<21;j++){
        const k=j/20,x=1115+244*k+27*Math.cos(k*4),y=683+188*k;
        for(const d of [-1,1]){
          const u=x+d*(13+k*18)+sin(j*19)*3,v=y+6*d+sin(j)*2;
          dot('#30445953',u,v,5+k*6,1.7+2*k,.18);
          dot('#fcf6e395',u,v+2,4+k*6,.85,.18);
        }
      }
      // Ice shelves, scattered stones and dry spires bordering the path.
      for(let i=0;i<65;i++){
        const x=rng.float(630,1580),y=rng.float(561,831);
        if(Math.abs(x-1168)<185)continue;
        const w=rng.float(6,34);
        dot('#3340533d',x+7,y+1,w*1.42,3);
        poly(grad(y-w*.51,y,'#4c596b','#788891'),x-w,y,x-w*.66,y-w*.55,x+w*.5,y-w*.68,x+w,y);
        line('#3647577a',1.6,x+w*.14,y-w*.34,x+w*.42,y-w*.11,x+w*.66,y-w*.07);
        poly('#fcf1d5',x-w,y,x-w*.74,y-w*.66,x+w*.51,y-w*.71,x+w*.75,y-w*.45,x-w*.4,y-w*.37);
        if(i%2)for(let j=0;j<4;j++)line('#61504177',1.1,x+w,y,x+w+sin(j*4.2)*7,y-w*1.1+cos(j)*4);
      }
      for(let j=0;j<670;j++)dot('#f7ebcf40',rng.float(610,1640),rng.float(553,895),rng.float(1,45),rng.float(.5,2));
      break;
    case 'cranes':
      for(let j=0;j<115;j++){
        const x=rng.float(351,1624);
        dot('#494045',x,554+13*sin(x*.01),rng.float(21,65),rng.float(20,51));
      }
      for(let j=0;j<440;j++){
        const x=rng.float(400,1620);
        fir(b,x,558,rng.float(29,64)+13*sin(x*.009),'#494045');
      }
      water(b,rng,1166,553,['#fac47d','#b3896d','#536066','#263c46']);
      break;
    case 'forge': forge(b,rng); break;
  }
}

export function actors(id,b,t) {
  switch(id) {
    case 'caravan':
      caravan(b,t);
      flecks(b,t,'dust',1215,385,397,409,88);break;
    case 'camp':campMotion(b,t);break;
    case 'vigil':
      b.at(1426,199,1,()=>banner(b,t,0,0,2.15),.055,-1);
      watchman(b,t);
      flecks(b,t,'fire',1139,251,417,562,96);break;
    case 'heir':
      lamp(b,904,324,.9,t);lamp(b,1456,324,.9,t);
      bequest(b,t);flecks(b,t,'dust',1180,171,362,621,88);break;
    case 'song':
      lamp(b,1140,321,1.02,t);lamp(b,1446,282,.8,t);minstrel(b,t);
      b.glow(1264,407,176,'#ffb34b',.11+.018*sin(t*1.74));
      flecks(b,t,'leaf',1184,111,391,721,27);break;
    case 'strait':
      shimmer(b,t,1034,556,202,282);
      b.glow(1376,285,113,'#ffbd57',.56+.1*cos(t*.9));
      ship(b,791+sin(t*.06)*67,571,.44,t);
      ship(b,1111+sin(t*.081)*57,708+sin(t)*3,1.21,t,true);
      for(let j=0;j<28;j++)b.box('#33253970',1030+sin(t*.081)*57+sin(j)*79,719+j*4,117-2*j,1.8);
      break;
    case 'pass':
      courier(b,t);flecks(b,t,'snow',1050,-30,735,970,304);break;
    case 'cranes':
      flight(b,t);
      shimmer(b,t,1166,556,214,243);
      b.at(1226+72*sin(t*.061),675+sin(t),1,()=>{
        b.fill(ink,'M-135 -33 Q0 -9 131 -38 L97 -3 Q22 9 -93 0Z');
        b.fill(b.grad(-28,2,'#704336','#25222a'),'M-123 -26 Q-4 -7 123 -32 L96 -6 Q3 5 -94 -2Z');
        b.fill(null,'M-119 -24 Q0 -2 120 -30 M-109 -13 Q-9 0 101 -19','#e7af68',1.6);
        for(let j=-5;j<6;j++)b.dot('#ecb571',j*18,-9-.00084*(j*18)**2,1.4);
        b.dot('#2a253155',0,8,103,5);
        b.fill(b.grad(-75,-18,'#6b3d34','#3d2c34'),'M-44 -27 L-35 -65 Q-30 -78 -15 -78 Q3 -75 9 -23Z');
        profile(b,'courier',-15,-84,.36,.16,true,false);
        b.fill(null,'M-30 -70 Q-22 -60 -7 -60 M-30 -67 L-33 -31 M-35 -51 L-39 -31','#ecb979ac',1.4);
        const rise=5*sin(t*.8);
        b.line(ink,4,-88,14,51,-133+rise);
        b.line('#b48251',1,-89,13,50,-134+rise);
        for(const [j,f] of [[0,.68],[1,.41]]){
          const x=-88+139*f,y=14+(-147+rise)*f;
          arm(b,-21,-62,-9-j*15,-60+j*26,x,y,'#603e34',false,.32);
          hand(b,x,y,.47,.64,true);
        }
      });
      break;
    case 'forge':
      flame(b,t,1104,618,1.2);artisan(b,t);
      b.fill(b.grad(536,645,'#ffe29b','#f27c2a','#ab3822','#402334'),'M944 536 H1194 Q1174 660 1060 645 Q963 642 944 536');
      b.dot('#ffc75a',1069,538,126,12);b.dot('#9d3d20',1069,538,113,7);
      for(let j=0;j<22;j++){
        const a=j*PI/22;
        b.line('#ffe69a3d',1,1069+cos(a)*119,549,1069+cos(a)*99,592,1069+cos(a)*54,632);
      }
      for(let j=0;j<32;j++)b.star(963+j*6.8,571,3.6,'#ffdb8f');
      b.glow(1069,526,127,'#ff9e29',.38);
      // The copper catches a brief flare at the lowest point of the stroke.
      const q=((t+PI*.5)%PI)/PI;
      if(q<.31) {
        const impact=hammerPose(PI*.5);
        b.glow(impact.tipX,impact.tipY,82,'#ffda86',.46*(1-q/.31));
        for(let j=1;j<26;j++){
          const f=q/.31;
          b.dot('#ffe79d',impact.tipX+104*sin(j*34)*f,impact.tipY-4*f*(1-f)*(36+26*cos(j*5)),1.75*(1-f));
        }
      }
      flecks(b,t,'fire',1066,358,73,177,19);break;
  }
}

export function surround(id,b,rng) {
  switch(id) {
    case 'camp': case 'pass':
      trees(b,rng,black,false,id==='pass');
      meadow(b,rng,854,-.064,black,id==='camp'?'#ce8046':'#afbfbe',51);break;
    case 'vigil':
      meadow(b,rng,852,-.056,black,'#ac5a36',56);break;
    case 'caravan':
      meadow(b,rng,845,.12,'#352730','#ffb460',86);
      bough(b,rng,1630,35,.68,ink,['#453434','#342a30','#393338']);break;
    case 'heir':
      bough(b,rng,1530,23,.62,ink,['#4f392c','#6e4327','#322d2d']);
      meadow(b,rng,881,.012,black,'#bf8652',30);break;
    case 'forge':
      // Leave a quiet face behind the menu. The bowls stand on the same
      // workbench, with the larger one raised on a hooped block of wood.
      b.fill(b.grad(518,900,'#271f25','#121a25'),'M0 506 H604 Q629 520 630 539 L660 900 H0Z');
      b.fill(b.grad(775,817,'#3a2325','#895133','#49302a'),'M702 775 H1600 V819 H644Z');
      for(let j=0;j<10;j++)b.line('#ffc38625',1,704,776+j*4,1194,778+j*4+sin(j)*2,1598,777+j*4);
      b.dot('#181724ac',785,799,103,10);
      b.fill(b.grad(750,807,'#864630','#533029','#241c25'),'M702 750 H871 L879 798 Q788 815 695 798Z');
      for(let i=-9;i<=9;i++)b.line('#d5834a46',1.6,787+i*8.5,751,786+i*8.7,776,789+i*9,798);
      b.fill(null,'M700 781 Q788 797 875 781','#271f25',10);
      b.fill(null,'M700 776 Q788 792 875 776','#9e5933',2);
      for(let i=-3;i<=3;i++)b.dot('#d68f50',787+i*25,790-.78*i*i,2.5);
      b.dot('#713925',787,750,85,15);
      for(const [x,y,s] of [[914,733,1],[1490,742,.79],[787,632,1.57]]){
        b.at(x,y,s,()=>{
          b.dot('#140f19ae',0,73,54,5);
          b.dot('#432326',0,71,26,4);
          b.fill(b.grad(0,72,'#843b28','#63302a','#362028','#1f1d26'),'M-63 0 H63 Q63 69 3 73 Q-54 74 -63 0');
          b.dot('#a45131',0,0,63,11);b.dot(b.grad(-7,7,'#281d26','#803c28'),0,0,55,7);
          b.fill(null,'M-32 61 Q0 76 34 61 M-24 71 Q2 75 24 71','#d08546',1.55);
          for(let j=0;j<30;j++){
            const q=j%6,x=17*q-43+sin(j)*3;
            b.dot('#ffc97929',x,32+Math.floor(j/6)*4+2*cos(j),1.3,.9);
          }
          for(let j=0;j<13;j++)b.star(-54+j*9,18,4,'#955033');
          for(let j=-5;j<=5;j++)b.line('#c5764844',1.4,10*j,26,j*8,48,j*5,60);
          b.fill(null,'M-51 38 Q-43 54 -19 60 M-31 65 Q4 74 33 63 M-46 -2 Q-11 -13 42 -4','#da8148',1.6);
          b.line('#cc7940',2,-57,23,0,27,57,23);
        });
      }
      b.box(b.grad(815,910,'#684334','#2e2128','#111923'),672,817,949,87);
      for(let j=0;j<23;j++)b.line('#dfa46323',1+(j%2),700,818+j*3,1108,819+j*3+sin(j)*6,1600,816+j*3+cos(j)*4);
      for(let j=0;j<7;j++){
        const x=709+j*133;
        b.box('#16151d',x,815,17,100); b.dot('#7a4c35',x+8,826,4);
      }
      break;
    case 'strait':
      b.poly(black,1410,901,1600,693,1600,900);
      for(let j=0;j<24;j++){
        const x=1505+j*6;
        b.dot(black,x,817-j*4,39,62,sin(j));
      }
      for(const [x,v] of [[829,695],[902,768],[986,854]]){
        b.box(black,x,v,38,310);
        for(let j=0;j<8;j++)b.line('#ca814443',.9,x+3+j*4,v+3,x+1+j*4,v+75,x+6+j*4,v+143);
        b.dot('#ac6e43',x+19,v,19,6);b.dot('#49303a',x+19,v,17,5);b.dot('#8a5439',x+19,v,10,3);
        for(let j=0;j<5;j++)b.line('#95613c',1.6,x+2,v+10+j*4,x+35,v+12+j*4);
        b.line('#bb8452',3,x+2,v+21,x+36,v+22);
        b.line('#976041',4,x+2,v+27,x+36,v+27);
      }
      b.fill(null,'M849 715 Q845 802 920 789 Q912 872 1006 880 Q1076 957 1200 926',ink,8);
      break;
    case 'song': case 'cranes':
      if(id==='cranes')reeds(b,rng);
      if(id==='song')bough(b,rng,1670,-8,.79,black,['#101e25','#17232a','#101c24']);
      break;
  }
}
