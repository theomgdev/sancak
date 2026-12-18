import {sin,cos,gold,PI} from './folio.js';
import { profile, arm, hand } from './figures.js';

// The bridle belongs to the moving head; lag in the middle of the rein
// comes from its own weight, never from detaching either end.
export function bridle(phase,camel) {
  const a=sin(phase)*(camel?.045:.035);
  const x=camel?86:76,y=camel?-70:-13;
  return {angle:a,x:(camel?60:40)+x*cos(a)-y*sin(a),y:(camel?-24:-35)+x*sin(a)+y*cos(a)};
}

function rider(b,v,phase,tack) {
  const {at,fill,line,dot,star,grad}=b;
  at(0,v,1,()=>{
    fill(grad(-66,5,'#4f4950','#2e3039','#191e29'),
      'M-26 0 Q-15 -19 -15 -41 Q-20 -65 3 -70 L17 -68 Q32 -58 22 -36 L16 -13 Q23 -4 28 4 Q7 12 -26 0Z');
    fill('#7f5234','M1 -68 L4 -77 H17 L18 -58 L11 -55Z');
    profile(b,'courier',10,-77,.372,.11+.038*sin(phase),true,cos(phase*1.37)>.994);
    fill('#72372f','M-13 -63 Q4 -51 19 -59 L22 -55 Q10 -50 -9 -54Z');
    fill(null,'M-7 -60 Q4 -53 21 -57 M16 -53 L14 -28 M-14 -29 Q2 -23 18 -25','#e5a658',1.2);
    for(let j=0;j<4;j++)dot(gold,15,-45+j*5,.95);
    star(12,-53,3.7,gold);dot('#32525a',12,-53,1.6);
    fill(grad(-17,40,'#45404a','#252834','#211b25'),
      'M-17 -11 Q2 -21 27 -10 Q32 -6 29 3 L21 26 L10 23 L14 4 Q-21 11 -17 -11');
    fill(null,'M-4 -12 Q6 -16 23 -9 Q29 -8 27 -1 L23 4 M4 0 L19 -2 M21 -6 L16 -4','#c4865480',1.25);
    // Boot on a suspended bronze stirrup, heel set into its cup.
    line('#b48356',1.8,6,-3,7,35,11,46,33,46,30,25,21,4);
    fill(grad(8,45,'#7b4635','#472b2b','#30242a','#211e25'),
      'M10 5 L29 7 L24 31 Q26 38 36 38 L40 36 Q43 44 31 44 L10 42 L12 34Z','#1b1922',1);
    fill(null,'M11 7 L28 9 M13 12 L26 14 M13 29 L24 30 M15 38 Q16 33 22 34 M14 41 Q33 45 39 40','#ca8550',1.1);
    dot(gold,22,31,1.65);dot('#c47e4977',18,20,1.5,5,.16);
    const wind=8*sin(phase);
    b.poly(grad(-63,-5,'#a84b37','#792f30','#472333'),6,-64,-5,-33,-33,-6,-115,-9+wind,-91,-19+wind*.5,-110,-22,-51,-34);
    b.poly('#eda65e42',4,-63,-5,-38,-33,-10,-72,-15,-31,-19);
    for(let j=0;j<4;j++)line(j?'#f0a66666':'#f9be72',1.1,2,-63+j*5,-40,-36+j*6,-96,-23+j*3+wind*j*.22);
    const c=b.c;
    c.beginPath();c.moveTo(55,-25);c.quadraticCurveTo(84,-1,tack.x,tack.y-v);c.lineWidth=1.9;c.strokeStyle='#6b402d';c.stroke();
    c.beginPath();c.moveTo(55,-24);c.quadraticCurveTo(84,3,tack.x,tack.y-v);c.lineWidth=1.2;c.strokeStyle='#e5a365';c.stroke();
    dot('#e9b36a',tack.x,tack.y-v,2.3);
    arm(b,5,-50,20,-24,50,-26,'#483138',false,.435);
    hand(b,54,-25,.51,.16,true);
  });
}

// The far pair is set a pace forward. The hind cannon meets a high hock,
// while the front knee is almost in line with the pastern and shoulder.
function courserLegs(b,far) {
  const {at,fill,grad,line,dot}=b;
  function hoof(x){
    at(x,0,1,()=>{
      fill(grad(-10,0,far?'#37303a':'#8f6044','#39282d','#171821'),
        'M-5 -9 Q2 -8 5 -10 Q9 -8 12 -1 Q7 1 -5 0 Q-7 -5 -5 -9Z','#1d1b25',.85);
      if(!far){
        fill(null,'M-4 -8 Q2 -7 5 -9 L9 -4 M-5 -2 Q1 -1 10 -2','#dfa26b99',1);
        line('#ab6945',.64,3,-6,6,-3);
      }
      dot('#1b192348',3,0,13,1.4);
    });
  }
  at(far?17:0,0,1,()=>{
    const hide=far?'#27222c':grad(-114,-7,'#84513d','#503336','#30232c','#583631','#30242a');
    fill(hide,'M39 -102 Q37 -79 48 -67 L52 -53 Q49 -46 53 -41 L50 -20 Q46 -12 51 -8 L60 -7 Q55 -14 58 -22 L62 -40 Q67 -45 64 -52 L68 -78 Q75 -91 58 -115Z');
    fill(hide,'M-76 -106 Q-78 -88 -69 -72 L-76 -51 Q-81 -46 -76 -41 L-67 -18 Q-69 -12 -63 -8 L-55 -7 Q-61 -15 -60 -23 L-65 -43 Q-64 -51 -50 -66 Q-39 -73 -34 -96Z');
    if(!far){
      fill('#81503c8f','M-71 -97 Q-65 -86 -46 -86 Q-51 -69 -69 -56 L-64 -72Z M47 -93 Q61 -77 67 -88 L60 -54 Q57 -72 47 -74Z');
      fill(null,'M-44 -83 Q-50 -68 -63 -55 L-69 -44 L-61 -17 M67 -86 L62 -52 Q66 -46 60 -41 L55 -17','#ecaf746d',1.9);
      fill(null,'M-71 -82 L-69 -72 L-76 -49 M-75 -39 L-66 -18 M45 -82 Q53 -74 54 -53 L52 -20','#ad755b77',1.25);
      fill(null,'M-75 -49 Q-72 -43 -66 -44 M53 -49 Q58 -45 63 -48 M-66 -16 Q-63 -12 -59 -14 M50 -14 L56 -14','#d19e6c7d',1.2);
      dot('#dea66c73',60,-49,2.3,3.4,.5);
    }
    hoof(-60);hoof(54);
  });
}

function beast(b,phase,camel,guide) {
  const {at,fill,dot,poly,line,box,star}=b;
  const tack=bridle(phase,camel);
  const coat=camel?'#654438':'#393039', shade='#2d2530';
  // The pack train walks left. In the snowy pass the courier is at rest.
  function feet(far) {
    if(!camel)return courserLegs(b,far);
    for(const f of [-1,1]) {
      const h=115, a=phase+far*PI+(f<0?1.42:0);
      const x=f*56+far*7, foot=x+7.6*sin(a), y=-Math.max(0,cos(a))*14;
      const knee=x+f*6+6*sin(a+.58), color=far?shade:coat;
      poly(far?color:b.grad(-h,0,'#82553d',coat,'#241e26'),x-16,-h-18,x+16,-h-18,knee+7,-h*.48,foot+4,y-7,foot-5,y-6,knee-7,-h*.48);
      dot(color,knee,-h*.48,7,8);
      poly('#28202a',foot-6,y-9,foot+5,y-8,foot+12,y,foot-6,y);
      if(!far) {
        line('#be8150',1.5,x+11,-h*.88,knee+6,-h*.5,foot+4,y-9);
        line('#dfa46977',1.6,x-9,-h*.99,knee-4,-h*.51,foot-2,y-15);
        line('#39232b',1.5,knee-5,-h*.45,knee,-h*.43,knee+5,-h*.48);
        line('#c78c5e99',1.7,foot-4,y-8,foot+3,y-7,foot+8,y-3);
        dot('#f6b9713d',knee+2,-h*.51,2.7,4);
      }
    }
  }
  dot('#231d293d',-15,2,116,9);
  feet(1); feet(0);
  at(0,(camel?-119:-91)+(camel?2:.65)*sin(phase*2),1,()=>{
    fill(shade,'M-55 -39 Q-91 -55 -97 10 Q-102 38 -123 45 Q-96 48 -88 7 L-66 -22Z');
    fill(coat,'M-80 -21 Q-78 -49 -45 -45 Q0 -38 47 -51 Q84 -57 80 -19 Q82 8 57 11 L-51 6 Q-84 14 -80 -21Z');
    fill(null,'M-86 -23 Q-99 39 -117 39 M-72 -37 Q-86 -21 -86 7 M-69 -31 Q-79 -21 -82 0','#c28d6355',1.3);
    if(!camel){
      fill(b.grad(-43,10,'#986950','#594042','#251e2c'),'M-77 -23 Q-75 -45 -45 -43 Q0 -37 48 -49 Q78 -48 76 -22 Q73 9 51 9 L-44 4 Q-76 10 -77 -23Z');
      fill(b.grad(-26,17,'#603a3300','#57363c','#332530'),'M-76 -26 Q-77 13 -63 17 Q-47 19 -40 10 Q-24 4 -7 7 Q24 9 40 15 Q60 22 73 4 L76 -22Z');
      fill(null,'M-68 8 Q-60 17 -49 10 Q-43 4 -48 -9 M69 -13 Q67 13 53 13','#c8906438',1.6);
      fill(null,'M-71 -36 C-102 -22 -84 40 -121 44 M-75 -28 Q-86 11 -99 24 M-79 -28 Q-86 34 -116 49','#2c2430',3);
      fill(null,'M-77 -36 Q-93 -23 -93 13 Q-95 27 -111 38 M-80 -31 Q-88 -17 -92 4','#ecac6645',1.1);
      fill('#e1ae7752','M-71 -28 Q-49 -57 -33 -21 Q-54 -42 -68 -18Z');
      fill(null,'M39 -35 Q67 -34 48 6 M-76 -21 Q-86 1 -83 19 M-78 -23 Q-98 2 -94 21','#c8865655',1.7);
    }
    if(camel) {
      fill(coat,'M-58 -39 Q-26 -106 0 -72 Q26 -104 54 -41 L20 -24Z');
      at(60,-24,1,()=>{
        fill(b.grad(-88,27,'#936547','#80503b','#452d30'),'M-13 -18 C39 27 39 -87 66 -95 Q77 -101 90 -86 Q108 -82 110 -73 Q110 -65 93 -68 L74 -71 C53 -38 73 41 3 34Z');
        poly(coat,63,-87,58,-106,71,-94,76,-106,80,-91);
        fill(null,'M7 27 Q44 33 55 -38 Q59 -61 72 -78 M86 -87 L83 -70',gold,2.7);
        for(let j=0;j<6;j++)dot('#d6813c',45+2*j,-33+7*j,3);
        dot('#171821',75,-85,2);
        line('#37242b',1,106,-72,93,-74);
        fill(null,'M75 -91 Q97 -85 108 -77 M82 -87 L77 -72 M87 -73 Q64 -81 60 -53 M42 -11 Q16 22 -1 8','#e2a67088',1.8);
        dot('#26151e',103,-77,2.2,1.5);dot('#edc18c',75.7,-85.2,.86);
      },tack.angle);
    } else {
      fill('#201e29','M-3 -44 Q40 -117 102 -102 L89 -73 L47 -39Z');
      for(let j=0;j<5;j++){
        const a=j*6.4;
        fill(null,[
          'M86 -97 Q72 -103 47 -82','M77 -95 Q54 -97 29 -73',
          'M66 -92 Q45 -94 20 -63','M57 -91 Q29 -84 12 -55',
          'M48 -87 Q22 -74 5 -51'][j%5],'#a26e534a',1.25);
        line('#d19a595c',1.2,71-a,-99+a*.66,62-a,-88+a*.64);
      }
      at(40,-35,1,()=>{
        fill(b.grad(-64,27,'#744838','#492f30','#332733'),'M-12 -4 Q14 -75 63 -64 C72 -61 70 -51 82 -39 Q87 -32 97 -26 Q105 -21 97 -16 Q97 -8 90 -9 Q84 -7 79 -12 L66 -22 Q59 -20 54 -24 C47 -5 48 9 37 27 Q25 44 -15 28Z');
        fill('#3d2630','M49 -57 Q43 -67 45 -78 Q54 -73 59 -63 Q58 -73 65 -80 Q69 -72 68 -58Z');
        fill('#e2a06938','M53 -38 Q55 -49 68 -41 C77 -35 67 -18 58 -26Z');
        fill('#2c2532af','M82 -17 Q82 -32 96 -26 Q104 -22 98 -16 Q96 -9 88 -10Z');
        fill(null,'M76 -44 Q89 -29 98 -25 M96 -14 Q91 -10 85 -11 M60 -40 Q54 -35 61 -28','#efbe8c75',1.1);
        fill(null,'M62 -47 Q66 -50 72 -47 M66 -40 Q71 -38 74 -41','#2f1c20',1.2);
        fill('#fbd2a680','M50 -63 L50 -70 L56 -64 L53 -61 M62 -60 L64 -72 L66 -60');
        fill('#bd804d6e','M76 -43 Q86 -25 94 -23 L83 -24 L75 -39Z');
        fill('#1819269d','M45 -38 Q21 7 28 26 L44 17 L54 -19Z');
        fill(null,'M44 -35 Q36 3 29 7 M50 -31 Q41 5 35 11 M25 4 Q34 7 41 0 M12 13 Q20 19 36 14','#fcb37c3f',1.2);
        line(gold,2,49,-58,76,-13,96,-24);
        fill('#c18b623d','M-12 -5 Q14 -58 45 -62 L36 -51 L22 -43 L29 -45 L-9 9Z');
        line('#ab7452',1.6,45,-63,32,-63,11,-48,-7,-25);
        fill('#ffe0a240','M58 -62 Q78 -44 95 -22 L88 -25 L63 -50Z');
        for(let j=0;j<7;j++)line('#a571515c',1.2,42-j*3,-60+j*2,35-j*3,-50+j*3,21-j*2,-43+j*3);
        dot('#131a21',89,-21,3.4,2);
        fill(null,'M97 -16 Q90 -13 84 -16','#ce9262',1.2);
        line('#985031',3,47,-45,65,-56,78,-44);
        dot('#190f1b',68,-44,3.3,2);dot('#ffe0a8',69,-45,1);
        for(let j=0;j<6;j++)dot('#ffe8ab',53+j*4,-50+j*6,1);
        line('#cf935a',1.3,75,-32,92,-30);
        for(let j=0;j<3;j++)dot('#fff7de35',105+j*5,-19+j*2,6+j*3,3+j,.4);
      },tack.angle);
    }
    fill('#c990673d','M-77 -25 Q-68 -44 -37 -39 Q-67 -36 -65 -11 L-63 -1Z');
    line('#bd885983',1.1,-64,-37,-52,-32,-40,-19);
    const v=camel?-71:-52;
    poly('#512b2e',-45,v,37,v,31,-6,-40,-9);
    box(b.grad(v,-19,'#76302b','#b35238','#60252b'),-41,v+6,74,-20-v);
    for(let i=0;i<7;i++){
      star(-34+i*10,-23,5,'#da9754');
      line(gold,2,-34+i*10,-13,-35+i*10,-5);
    }
    for(const y of [v+10,-16])line('#ffcd77aa',1,-41,y,32,y);
    for(let j=0;j<12;j++)dot('#fadba3',-37+j*6,v+13,1);
    for(let i=0;i<6;i++) {
      for(let j=0;j<2;j++)line('#efb3688f',.9,-35+i*11,v+15+j*4,-30+i*11,v+11+j*4,-25+i*11,v+15+j*4);
      dot('#ac593d',-35+i*10,-5,1.8,2.8);
    }
    if(guide)rider(b,v,phase,tack);
    else {
      box(b.grad(v-14,v+20,'#c58a49','#885131','#58312d'),-49,v-13,77,33);
      dot('#835138',-10,v-14,40,8);
      box('#442d30',-49,v+6,77,6);
      for(const i of [-37,-5,17])box('#4b332c',i,v-19,4,41);
      line(gold,2,-44,v-15,21,v+18);
      line('#efb368',1.8,-42,v+18,20,v-17);
      for(const i of [-35,-3,19])for(const h of [-10,8])dot('#ebb476',i,v+h,1.6);
    }
  });
}

export function caravan(b,t) {
  // A slow diagonal procession towards the gate. Each animal disappears
  // into the shadow of the gate at the far end of the road.
  for(let i=0;i<8;i++){
    const depth=1-((t*.044+i)%8)/8;
    // Space the line in projected distance. The gaps grow towards the eye.
    const d=(Math.exp(depth*3.1)-1)/(Math.exp(3.1)-1);
    const u=1042+874*d, v=480+358*d;
    const z=.044+1.19*d;
    if(u>1810)continue;
    b.c.globalAlpha=Math.min(1,depth*8);
    b.at(u,v,z,()=>beast(b,t*2.62+i*1.27,true,i%3===1),-.04,-1);
  }
  b.c.globalAlpha=1;
}

export function courier(b,t) {
  b.at(1182,694,1.58,()=>beast(b,t*1.04,false,true),0,-1);
}

export function ship(b,x,y,k,t,lantern=false) {
  const {at,fill,poly,line,dot,glow}=b;
  at(x,y,k,()=>{
    fill(b.grad(-51,5,'#84533e','#412e34','#251f2b'),'M-152 -51 Q-86 -19 109 -46 L158 -69 L133 -29 Q119 0 67 4 L-85 4 Q-130 1 -152 -51');
    fill(null,'M-143 -41 Q-34 -6 149 -53 M-138 -32 Q-42 1 135 -40','#c47c46',3);
    for(let i=-5;i<6;i++)dot('#ffbd65',i*20,-13-.001*(i*20)**2,2.3);
    fill(null,'M-149 -45 Q-21 -14 144 -56 M-132 -25 Q-31 14 121 -22 M-119 -13 Q-50 18 109 -10','#e4a46573',1.2);
    for(let i=-5;i<=5;i++)line('#1b20289f',2,i*18,-28-.0008*(i*18)**2,i*16,-3);
    for(let j=0;j<3;j++)line('#fff0c885',1.6,-132+j*8,3+j*3,-95+j*10,6+j*3,70+j*9,4+j*3,130+j*9,-2+j*4);
    line('#28252b',5,-13,-19,-13,-269);
    line('#422f30',3,-121,-37,-13,-261,129,-41);
    line('#332631',5,-101,-274,139,-69);
    const wind=9*sin(t*.66);
    poly(b.grad(-240,-61,'#ffdb97','#dfa970','#b77653'),-95,-264,124,-78,37,-92+wind,-49,-89+wind,-120,-61,-128,-144+wind,-117,-217);
    poly('#a6694f',-95,-264,-117,-133,-120,-61,-128,-144+wind,-117,-217);
    poly('#ffe4a2a6',-95,-264,124,-78,-93,-242);
    // Fold ends follow the bowed foot of the sail to avoid loose seams.
    b.c.save(); // Clip to the current sail including its animated leech.
    b.c.beginPath(); b.c.moveTo(-95,-264);
    for(const [u,v] of [[124,-78],[37,-92+wind],[-49,-89+wind],[-120,-61],[-128,-144+wind],[-117,-217]]) b.c.lineTo(u,v);
    b.c.closePath(); b.c.clip();
    for(let i=0;i<8;i++){
      const a=-98+i*28;
      poly('#ffedbb2d',a,-265+i*24,a-34,-122,a-17,-52,a-8,-48,a-17,-132);
      line('#8d58475e',1.6,a,-265+i*24,a-14,-142+i*9+wind,a-6,-38);
      line('#ffe8b599',1,a+2,-265+i*24,a-12,-142+i*9+wind,a-4,-38);
    }
    for(let j=0;j<26;j++)line('#7c463021',1,-140,-112-j*6,-69,-130-j*6,61,-147-j*6);
    b.c.restore();
    poly('#874234',-7,-251,130,-72,56,-141);
    b.star(-58,-145,27,'#994638');b.star(-58,-145,17,'#edc080');
    for(let i=0;i<4;i++)line('#513032',1.9,-13,-228+i*12,-106+i*10,-39);
    line('#ab7246',1.6,-99,-276,137,-73);
    line('#503439',2,-120,-61,-122,-42,63,-35,125,-78);
    for(let i=-4;i<=5;i++){
      const v=-31-.00067*(i*20)**2;
      line('#49313a',2,i*20,v,i*20,v-11);
      line('#a86846',2,i*20,v-11,(i+1)*20,v-11-.27*(2*i+1));
    }
    if(lantern){
      line('#41272a',3,87,-28,87,-70,82,-72);
      dot('#ffcc70',87,-56,5);glow(87,-56,42,'#e88a3c',.66);}
  },.017*sin(t*.91+x));
}
