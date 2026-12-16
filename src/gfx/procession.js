import {sin,cos,ink,gold,PI} from './folio.js';

function beast(b,phase,camel,guide) {
  const {at,fill,dot,poly,line,box,star}=b;
  const coat=camel?'#654438':'#393039', shade='#2d2530';
  // The pack train walks left. In the snowy pass the courier is at rest.
  function feet(far) {
    for(const f of [-1,1]) {
      const h=camel?115:87, a=phase+far*PI+(f<0?1.42:0);
      const x=f*56+far*7, foot=x+(camel?7.6*sin(a):far*14-4), y=camel?-Math.max(0,cos(a))*14:0;
      const knee=x+f*6+(camel?6*sin(a+.58):far*6), color=far?shade:coat;
      poly(color,x-16,-h-18,x+16,-h-18,knee+7,-h*.48,foot+4,y-7,foot-5,y-6,knee-7,-h*.48);
      dot(color,knee,-h*.48,7,8);
      poly('#28202a',foot-6,y-9,foot+5,y-8,foot+12,y,foot-6,y);
      if(!far) line('#be8150',1.5,knee+6,-h*.5,foot+4,y-9);
    }
  }
  dot('#231d293d',-15,2,116,9);
  feet(1); feet(0);
  at(0,(camel?-119:-91)+(camel?2:.65)*sin(phase*2),1,()=>{
    fill(shade,'M-55 -39 Q-91 -55 -97 10 Q-102 38 -123 45 Q-96 48 -88 7 L-66 -22Z');
    fill(coat,'M-80 -21 Q-78 -49 -45 -45 Q0 -38 47 -51 Q84 -57 80 -19 Q82 8 57 11 L-51 6 Q-84 14 -80 -21Z');
    if(!camel){
      fill(b.grad(-43,10,'#986950','#594042','#251e2c'),'M-77 -23 Q-75 -45 -45 -43 Q0 -37 48 -49 Q78 -48 76 -22 Q73 9 51 9 L-44 4 Q-76 10 -77 -23Z');
      fill('#e1ae7752','M-71 -28 Q-49 -57 -33 -21 Q-54 -42 -68 -18Z');
      fill(null,'M39 -35 Q67 -34 48 6 M-76 -21 Q-86 1 -83 19 M-78 -23 Q-98 2 -94 21','#c8865655',1.7);
    }
    if(camel) {
      fill(coat,'M-58 -39 Q-26 -106 0 -72 Q26 -104 54 -41 L20 -24Z');
      at(60,-24,1,()=>{
        fill(coat,'M-13 -18 C39 27 39 -87 66 -95 Q77 -101 90 -86 Q108 -82 110 -73 Q110 -65 93 -68 L74 -71 C53 -38 73 41 3 34Z');
        poly(coat,63,-87,58,-106,71,-94,76,-106,80,-91);
        fill(null,'M7 27 Q44 33 55 -38 Q59 -61 72 -78 M86 -87 L83 -70',gold,2.7);
        for(let j=0;j<6;j++)dot('#d6813c',45+2*j,-33+7*j,3);
        dot('#171821',75,-85,2);
        line('#37242b',1,106,-72,93,-74);
      },sin(phase)*.045);
    } else {
      fill('#201e29','M11 -48 Q63 -128 102 -102 L89 -73 L47 -39Z');
      at(40,-35,1,()=>{
        fill(coat,'M-12 -4 Q18 -81 65 -63 L87 -34 L98 -18 Q94 -5 81 -10 L57 -24 Q46 1 31 30 L-20 28Z');
        poly(coat,49,-60,45,-78,60,-63,64,-80,69,-58);
        line(gold,2,49,-58,76,-13,96,-24);
        fill('#c18b623d','M-12 -5 Q14 -58 45 -62 L36 -51 L22 -43 L29 -45 L-9 9Z');
        line('#ab7452',1.6,45,-63,32,-63,11,-48,-7,-25);
        fill('#ffe0a240','M58 -62 Q78 -44 95 -22 L88 -25 L63 -50Z');
        for(let j=0;j<9;j++)line('#a571515c',1.2,42-j*3,-60+j*2,35-j*3,-50+j*3,21-j*2,-43+j*3);
        dot('#131a21',89,-21,3.4,2);
        line('#b07e56',1.3,94,-15,85,-15);
        line('#985031',3,47,-45,65,-56,78,-44);
        dot('#190f1b',68,-44,3.3,2);dot('#ffe0a8',69,-45,1);
        for(let j=0;j<6;j++)dot('#ffe8ab',53+j*4,-50+j*6,1);
        line('#cf935a',1.3,75,-32,92,-30);
        if(!camel)for(let j=0;j<3;j++)dot('#fff7de35',105+j*5,-19+j*2,6+j*3,3+j,.4);
        fill(null,'M79 -13 Q33 24 -31 -16','#a88056',2);
      },.035*sin(phase));
    }
    fill('#c990673d','M-77 -25 Q-68 -44 -37 -39 Q-67 -36 -65 -11 L-63 -1Z');
    line('#bd885983',1.1,-64,-37,-52,-32,-40,-19);
    const v=camel?-71:-52;
    poly('#512b2e',-45,v,37,v,31,-6,-40,-9);
    box('#8b3b32',-41,v+6,74,-20-v);
    for(let i=0;i<7;i++){
      star(-34+i*10,-23,5,'#da9754');
      line(gold,2,-34+i*10,-13,-35+i*10,-5);
    }
    for(const y of [v+10,-16])line('#ffcd77aa',1,-41,y,32,y);
    for(let j=0;j<12;j++)dot('#fadba3',-37+j*6,v+13,1);
    if(guide) {
      poly('#21252e',-25,v,5,v-79,23,v-61,16,v+6,33,v+46,18,v+47,1,v+8);
      dot('#3b3032',11,v-75,13,16);dot('#75473a',16,v-74,10,11);
      dot('#d9b781',9,v-83,16,9);
      line('#694032',3,-4,v-81,23,v-83);
      poly('#78322f',5,v-66,-4,v-34,-38,v-5,-111,v-10+8*sin(phase),-89,v-23,-107,v-23,-49,v-35);
      poly('#b05a426e',4,v-65,-4,v-34,-38,v-5,-65,v-13,-34,v-21);
      line('#eabb739c',1.4,2,v-64,-49,v-34,-99,v-23);
      line('#392d30',9,9,v-59,18,v-30,52,v-25);
      line('#dea16399',1.8,12,v-58,20,v-34,48,v-28);
      for(let i=0;i<3;i++)line('#b68258',1.4,41+i*3,v-31,40+i*3,v-23);
      line('#855840',2,7,v+1,16,v+47,34,v+47,33,v+38);
      dot(ink,26,v+46,13,5);
      line('#b17a46',2,16,v+36,30,v+32);
      dot('#a96540',53,v-25,5);
      line('#bd8859',2.1,54,v-24,camel?118:62,camel?-45:-39);
      line('#d7924e',1.5,-1,v-58,18,v-45,21,v-57);
      star(16,v-47,4,gold);
      poly('#945439',23,v-78,29,v-73,22,v-73);
      dot('#211e25',19,v-77,1.3);
      poly('#30252a',8,v-73,17,v-69,24,v-71,21,v-64,12,v-62);
      for(let j=0;j<3;j++)line('#c16f465e',1.2,0,v-54+j*6,-32,v-27+j*5,-76,v-20+sin(phase)*6);
      if(camel) line('#432a32',1.6,54,v-25,98,-53,148,-93);
    } else {
      box('#a67543',-49,v-13,77,33);
      dot('#835138',-10,v-14,40,8);
      box('#442d30',-49,v+6,77,6);
      for(const i of [-37,-5,17])box('#4b332c',i,v-19,4,41);
      line(gold,2,-44,v-15,21,v+18);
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
    fill('#2c2630','M-152 -51 Q-86 -19 109 -46 L158 -69 L133 -29 Q119 0 67 4 L-85 4 Q-130 1 -152 -51');
    fill(null,'M-143 -41 Q-34 -6 149 -53 M-138 -32 Q-42 1 135 -40','#c47c46',3);
    for(let i=-5;i<6;i++)dot('#ffbd65',i*20,-13-.001*(i*20)**2,2.3);
    line('#28252b',5,-13,-19,-13,-269);
    line('#422f30',3,-121,-37,-13,-261,129,-41);
    line('#332631',5,-101,-274,139,-69);
    const wind=9*sin(t*.66);
    poly('#e3b27d',-95,-264,124,-78,37,-92+wind,-49,-89+wind,-120,-61,-128,-144+wind,-117,-217);
    poly('#a6694f',-95,-264,-117,-133,-120,-61,-128,-144+wind,-117,-217);
    poly('#ffe4a2a6',-95,-264,124,-78,-93,-242);
    for(let i=0;i<6;i++)line('#8d58475e',1.7,-98+i*28,-260+i*24,-112+i*32,-142+i*9+wind,-104+i*32,-68-i*3);
    poly('#874234',-7,-251,130,-72,56,-141);
    b.star(-58,-145,27,'#994638');b.star(-58,-145,17,'#edc080');
    for(let i=0;i<4;i++)line('#513032',1.9,-13,-228+i*12,-106+i*10,-39);
    if(lantern){
      line('#41272a',3,87,-28,87,-70,82,-72);
      dot('#ffcc70',87,-56,5);glow(87,-56,42,'#e88a3c',.66);}
  },.017*sin(t*.91+x));
}
