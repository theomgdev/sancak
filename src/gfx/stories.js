// Composition runs once per selected plate. A paint callback receives
// elapsed seconds, never the campaign clock.
import {PI,TAU,sin,cos,ink,gold,heavens,fir,town,birds,banner,flecks} from './folio.js';
import {companions,bequest,watchman,minstrel,artisan} from './figures.js';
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
    }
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
  at(x,y,k,()=>{
    line('#251e25',2,0,-470,0,-43);
    for(let i=0;i<17;i++)dot('#a97748',0,-212+i*10,2);
    poly('#35252a',0,-49,23,-16,15,19,0,44,-15,19,-23,-16);
    poly('#ffb958',-19,-13,19,-13,13,17,-13,17);
    for(const a of [-13,-6,6,13])line('#532627',2,a,-14,a*.66,18);
    for(const a of [-17,17])box('#ba7741',-24,a,48,4);
    dot(gold,0,41,4);glow(0,0,86,'#ffab47',.42+.053*sin(t*2+x));
  },sin(t*.94+x)*.041);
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
      poly('#332833',-119,0,-63,-69,0,-113,64,-69,120,0);
      poly('#775144',0,-113,64,-69,111,0,42,-4);
      for(let j=-4;j<=4;j++)line('#b77c4e80',1,0,-112,j*26,-4);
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
    box('#271e26',x-67,661,155,77);dot('#624032',x+89,699,21,38);
    line('#bd7645',2,x-67,662,x+85,662);
  }
  for(let i=0;i<26;i++) {
    const a=i/26*TAU;
    const x=1190+127*cos(a),y=769+35*sin(a);
    dot('#35262a',x,y,23,10);dot('#965334',x,y-6,18,5);
    line('#f9974c',1.6,x-10,y-8,x,y-10,x+8,y-8);
  }
  for(const a of [-1,1])at(1190+a*190,753,1,()=>{
    poly('#95745a',-105,-3,73,-3,91,1,73,4,-105,4);
    box('#452d24',-150,-4,50,9);box(gold,-109,-13,6,28);
  },-.13*a,-a);
}

function campMotion(b,t) {
  companions(b,t);
  b.glow(1190,681,311,'#ffa84b',.26+.036*sin(t*3.4));
  flame(b,t,1190,761,1.21);
  for(const j of [-1,1]){
    b.line('#3c2523',18,1190+j*65,747,1190-j*56,785);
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
  for(const [a,v] of [[889,350],[936,255],[1408,290]]){
    line('#302126',3,a,81,a,v);
    for(let j=0;j<14;j++)dot('#59322b',a,v-9*j,3,6);
    dot('#2c1d25',a,v,26,32);dot('#ad673d',a-2,v+7,25,20);
    dot('#522321',a+5,v+6,22,17);
  }
  box(grad(550,900,'#512d2c','#141922'),0,541,1600,400);
  glow(1064,537,344,'#f07829',.75);
  box('#231d24',970,642,188,247);
  for(let i=0;i<53;i++){
    const y=rng.float(698,830),x=rng.float(971,1151);
    line('#d277333b',rng.float(.8,3),x,y,x+3,y-19,x-1,y-41);
  }
  fill('#463037','M933 617 Q1064 644 1197 617 L1171 689 L1135 699 H990 L954 680Z');
  line('#ad6636',5,945,640,1185,640);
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
  poly('#412b33',1337,563,1356,309,1394,309,1412,563);
  poly('#de914e',1337,545,1356,309,1365,309,1352,518);
  for(const y of [306,351,438,524]){
    box('#382930',1347-(y-306)*.07,y,57+(y-306)*.14,10);
    line('#9e674c',2,1347,y,1404,y);
  }
  box('#ffbc64',1356,268,38,38);
  for(let j=0;j<4;j++)box('#382931',1356+j*12,266,3,46);
  poly('#302633',1340,268,1376,232,1412,268);dot(gold,1376,232,3);
  for(let j=0;j<16;j++)dot('#2a2a36',1335+j*17,574+sin(j)*23,37,22);
}

function reeds(b,rng) {
  for(let i=0;i<156;i++){
    const u=rng.float(460,1660),v=randHeight(u);
    const lean=rng.float(-48,48);
    b.poly(black,u-6,925,u+lean,v,u+3,925);
    if(i%4===0)b.dot('#1a2327',u+lean,v,5,26,lean*.004);
  }
  function randHeight(u){return 918-rng.float(16,147)-Math.abs(u-1130)*.36;}
}
function flight(b,t) {
  for(let j=0;j<7;j++){
    const a=t*.078+j*.33, x=1266-82*j+147*cos(a),y=214+j*39+27*sin(a*2.4);
    const k=1.16-j*.111;
    b.at(x,y,k,()=>{
      const p=sin(t*2.04-j*.46), h=29*p;
      b.poly('#644447',-18,2,-46,-24+h,-76,-35+h,-119,-29+h,-80,-23+h,-44,-9+h*.69,17,9);
      b.line('#573939',3,-17,1,-62,13,-100,15);
      b.line('#573939',2,-27,1,-61,17,-104,19);
      b.fill('#f6d99c','M-51 3 Q-26 -10 13 -4 Q44 0 62 -16 Q69 -23 73 -14 C49 -7 29 12 -2 13 Q-41 12 -51 3');
      b.fill(null,'M-43 7 Q-13 17 11 11 L66 -12','#9a6242',1.4);
      b.dot('#83312a',70,-18,7,4);b.poly('#462a2a',74,-20,100,-19,73,-15);
      b.poly('#ffe2ab',-28,0,-44,-42+h,-93,-70+h*2,-56,-63+h*2,-9,-37+h,10,3);
      for(let i=0;i<5;i++)b.line('#ce935e66',1.2,-9-i*4,0,-59-i*5,-62+h*2);
      for(let i=0;i<7;i++){
        b.poly('#352f38',-45-i*6,-57-i*2+h*2,-56-i*6,-72+h*2,-86-i*5,-91+i*4+h*2,-61-i*6,-58+h*2);
      }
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
      poly('#f4b66b',1035,482,1063,482,1600,685,1600,790);
      for(let j=0;j<17;j++){
        const x=rng.float(715,951);
        const h=rng.float(31,86);
        dot('#473732',x,482-h*.47,h*.105,h*.49);
        box('#573f31',x-1,479-h*.5,2,h*.65);
        dot('#49303266',x,488,22,3);
      }
      for(let i=0;i<88;i++){
        const x=rng.float(720,1640);
        dot('#55303668',x,537+(x-1100)*.45,rng.float(5,44),2);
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
      box('#c5824d',613,545,982,4);
      box(grad(658,900,'#654538','#302b32','#1c242b'),0,660,1600,251);
      for(let j=0;j<8;j++)line('#f7c09736',2,580,666+j*j*5,1600,666+j*j*5);
      if(id==='song'){
        box('#271e25',1260,661,168,102);
        fill('#241f2a','M1431 753 Q1492 519 1437 356 Q1373 229 1291 173 L1300 119 L1444 256 L1547 0 L1600 0 V730Z');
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
      fill('#eff1e07d','M1034 502 Q1180 543 1125 586 Q1003 646 1185 682 L1477 892 H1167 Q922 661 1042 614 Q1197 542 1034 502');
      fill(null,'M966 508 Q1060 541 1130 505 Q1380 568 1600 425 M1410 490 Q1493 486 1579 441','#fff5d798',3);
      for(let j=0;j<21;j++){
        const k=j/20,x=1115+244*k+27*Math.cos(k*4),y=683+188*k;
        for(const d of [-1,1]){
          const u=x+d*(13+k*18),v=y+4*d;
          dot('#30445953',u,v,5+k*6,1.7+2*k,.18);
          dot('#fcf6e395',u,v+2,4+k*6,.85,.18);
        }
      }
      for(let j=0;j<670;j++)dot('#f7ebcf40',rng.float(610,1640),rng.float(553,895),rng.float(1,45),rng.float(.5,2));
      break;
    case 'cranes':
      for(let j=0;j<115;j++){
        const x=rng.float(351,1624);
        dot('#494045',x,554+13*sin(x*.01),rng.float(21,65),rng.float(20,51));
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
        b.fill('#473437','M-45 -13 L-30 -74 L-5 -76 L9 -14Z');
        b.dot(ink,-15,-85,13,15); b.dot('#703c2d',-10,-84,9,10);
        b.dot('#4a3030',-15,-95,15,7);b.line('#bc7450',3,-33,-92,1,-95);
        b.line(gold,1,-39,-27,-21,-57,-21,-72);
        b.line('#eebe7c',2,-120,-25,0,-18,114,-31);
        b.dot('#2a253155',0,8,103,5);
        b.line(ink,4,-88,14,51,-133+5*sin(t*.8));
        b.line('#3f3436',10,-17,-71,5,-83+3*sin(t*.8));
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
        b.glow(1047,534,82,'#ffda86',.46*(1-q/.31));
        for(let j=1;j<26;j++){
          const f=q/.31;
          b.dot('#ffe79d',1047+104*sin(j*34)*f,534-4*f*(1-f)*(36+26*cos(j*5)),1.75*(1-f));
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
      b.poly(black,320,562,795,575,959,910,153,910);
      b.box('#181b24',683,812,1002,120);
      for(const [x,y,s] of [[914,745,1],[1490,763,.79],[787,652,1.57]]){
        b.at(x,y,s,()=>{
          b.fill('#35232a','M-63 0 H63 Q63 69 3 73 Q-54 74 -63 0');
          b.dot('#a45131',0,0,63,11);b.dot('#291e27',0,0,55,7);
          for(let j=0;j<13;j++)b.star(-54+j*9,18,4,'#955033');
          b.line('#cc7940',2,-57,23,0,27,57,23);
        });
      }
      for(let j=0;j<7;j++)b.dot('#27232b',728+125*j,826,104,41);
      break;
    case 'strait':
      b.poly(black,1410,901,1600,693,1600,900);
      for(let j=0;j<24;j++){
        const x=1505+j*6;
        b.dot(black,x,817-j*4,39,62,sin(j));
      }
      for(const [x,v] of [[829,695],[902,768],[986,854]]){
        b.box(black,x,v,38,310);
        b.dot('#523834',x+19,v,19,6);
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
