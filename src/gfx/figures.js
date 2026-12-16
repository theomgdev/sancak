// Profile studies for the story plates. The hip is the origin for seated
// poses. Paint the far sleeve before the chest and the near sleeve last.
import { sin, cos, PI, ink, gold } from './folio.js';

const dark='#1d2229', hem='#d4a05c';
function profile(b,kind,x,y,k,tilt,lit,blink) {
  const {at,fill,line,dot,poly}=b;
  at(x,y,k,()=>{
    // Nose, lips and chin outlined by the source beyond the sitter.
    fill(lit?'#91523e':'#483439','M-24 20 L-20 -9 Q-33 -46 3 -51 Q31 -51 30 -19 L36 -7 L30 -4 L30 1 L27 4 Q31 15 19 16 L14 32 L-18 35Z');
    fill('#271f29a3','M-18 -38 Q-7 -30 25 -33 L11 -22 L17 -18 L12 0 L22 8 L10 25 L-23 29Z');
    line(lit?'#ffc077':'#d6975f',2.3,26,-33,30,-19,36,-7,30,-5);
    line('#251e23',2.4,16,-17,21,-19,27,-19);
    line(lit?'#ecab70':'#9e6448',1.4,19,-13,25,-14);
    if(!blink) {
      dot('#291c1d',24,-14,1.8);
      dot('#f5c28b',25,-14,.82);
    }
    line('#fbb76e99',1.2,31,-6,28,-6,26,-8);
    fill('#ffc58c1f','M11 -10 L22 -10 L23 -6 L15 -2Z');
    dot('#804331',-3,-8,6.3,9,-.39);
    line('#da8850',1.3,-8,-10,-5,-15,0,-12,-2,-6);
    if(kind!=='child'){
      fill(kind==='elder'?'#51474a':'#231f25','M-3 2 L4 -11 Q8 3 17 -1 Q26 -5 31 1 L24 1 L31 7 Q34 23 16 36 L16 31 L11 36 Q-6 30 -12 10Z');
      for(let j=0;j<21;j++){
        const x=-6+j*1.55;
        line(kind==='elder'?'#cbaa8860':'#ae775b4a',.91,x,6+4*sin(j*2),x+1.5,14,x+4,21+8*sin(j*.14)+3*sin(j*1.6));
      }
      line('#da9358',1.7,26,0,30,1,26,3);
    } else line('#be734b',1.3,24,1,29,1);
    if(kind==='guard'){
      b.c.translate(0,-8);
      fill('#2b3037','M-40 -13 L-34 -31 Q-29 -48 -8 -58 L-4 -71 L1 -58 Q29 -48 33 -24 L38 -20 L37 -15 L-15 -11 L-18 22 L-42 15Z', '#766352',2);
      fill('#525152','M-3 -56 Q21 -44 22 -25 L13 -25 Q13 -43 -3 -56');
      line('#ce955a',2,-29,-19,33,-22,38,-18);
      line('#ffc17a',2,2,-57,19,-46,28,-35,33,-24);
      for(let j=0;j<6;j++)dot(hem,-26+j*11,-15-j*.52,1.2);
    } else {
      fill('#28212a','M-39 23 Q-26 5 -34 -20 C-42 -68 17 -72 32 -37 L34 -24 Q19 -22 13 -30 L8 -24 L2 -29 L-1 -14 L-9 -19 L-15 13 L-23 7 L-22 19Z');
      if(kind==='elder'||kind==='bard'){
        fill(kind==='elder'?'#88705c':'#79362e','M-36 -3 Q-54 -20 -37 -38 Q-29 -71 6 -61 Q39 -57 33 -28 Q-4 -31 -36 -3Z');
        fill(null,'M-42 -21 Q-2 -52 29 -42 M-35 -12 Q-7 -36 32 -35 M-29 -42 Q7 -60 22 -50','#e8ac6977',2.8);
        line(gold,1.6,3,-58,21,-53,29,-45,32,-30);
      } else {
        fill(null,'M-30 -39 Q-6 -62 24 -41 L31 -33 M-17 -40 Q4 -48 19 -37','#b77b4c',2);
        if(kind==='smith')line('#a33d2d',7,-35,-24,-15,-29,30,-31);
      }
    }
  },tilt);
}

function coat(b,t,color,head='guard',bend=0,k=1) {
  const {at,fill,line,dot,star,grad}=b;
  at(0,0,k,()=>{
    const breath=sin(t*1.48)*1.6;
    fill(grad(-179,18,color,'#242332','#161f27'),'M-73 15 L-53 -65 Q-75 -156 -33 -174 L8 -186 Q53 -177 58 -139 L49 -69 L79 13 Z');
    for(let j=0;j<7;j++) {
      const a=j*6;
      line('#e99e5b35',1.4,42-a*.18,-126+a,19-a*.23,-108+a);
      line('#141b2845',1.4,-24,-118+a,4,-90+a);
    }
    fill('#15192185','M-46 -142 L40 -43 L-8 -50 L22 -42 L-28 -46 L-48 -30 L-61 -49Z');
    fill('#ecc18620','M23 -164 Q54 -146 46 -109 L37 -63 L13 -85 L36 -81Z');
    fill(null,'M-22 -179 L20 -115 L44 -166 M22 -110 L30 -62 M-54 -56 Q3 -41 50 -59 M-55 -47 Q0 -33 50 -51',hem,2);
    for(let i=0;i<6;i++)dot(gold,22+i*1.4,-109+8*i,1.8);
    fill('#201922','M-54 -50 Q0 -34 53 -54 L56 -40 Q0 -21 -57 -37Z');
    line('#a16b45',2,-49,-36,-4,-30,52,-40);
    star(22,-40,10,gold);dot('#60412e',22,-40,5);
    fill('#2a2429','M-29 -194 L19 -192 L21 -157 L-7 -153 L-27 -171Z');
    profile(b,head,3,-201+breath,.96,bend+.019*sin(t*1.43),head!=='guard',cos(t*1.37+k*4)>.996);
    fill(color,'M-41 -172 L-28 -187 Q-2 -163 25 -168 L40 -177 L37 -157 L18 -146 L-14 -158Z');
    fill(null,'M-36 -180 Q-9 -154 18 -151 L36 -160','#edb971b3',2.4);
    star(7,-152,7,gold);dot('#85422e',7,-152,3.2);
  });
}

// Both halves of a sleeve taper along their own axis. The elbow and
// cuff stay attached even when the hand changes direction.
function arm(b,ax,ay,ex,ey,wx,wy,color,hand=true,width=1) {
  const {at,poly,line,dot}=b;
  function segment(x,y,u,v,r,r2,cuff) {
    const l=Math.hypot(u-x,v-y);
    at(x,y,1,()=>{
      poly(color,0,-r,l,-r2,l,r2,0,r);
      poly('#0b15205c',0,r*.31,l*.3,-r*.1,l*.66,r2*.42,l*.91,0,l,r2,0,r);
      line('#e9a7669c',2,2,-r+1,l,-r2+1);
      for(let j=0;j<4;j++){
        const a=l*(cuff?.13:.57)+j*6;
        poly('#edbc8a25',a,-r*.6,a+5,-r*.54,a+13,r*.54);
      }
      if(cuff)for(const a of [l-13,l-7])line(hem,2.3,a,-r2,a,r2);
    },Math.atan2(v-y,u-x));
  }
  dot(color,ax,ay,width*28);
  segment(ax,ay,ex,ey,27*width,20*width,false);
  dot(color,ex,ey,20.5*width);
  segment(ex,ey,wx,wy,20*width,12*width,true);
  if(hand) {
    dot('#92563c',wx+7,wy,16*width,11*width);
    dot('#cb864e',wx+12,wy-6,10*width,4*width,-.18);
    for(let i=0;i<3;i++)line('#643735',1.4,wx+12+i*3,wy,wx+11+i*3,wy+6);
  }
}
function seated(b) {
  b.fill('#191d26','M-69 -19 Q-70 40 22 34 L98 12 L138 96 L187 96 Q191 89 153 76 L139 -12 Q136 -50 89 -38 L51 -31Z');
  b.fill('#35303a','M-53 -12 Q4 6 97 -30 L70 -9 L108 -20 L104 -5 L32 21Z');
  b.line('#a06c4b',3,126,68,151,64,153,73);
  b.line('#635049',2,127,75,151,72);
}
export function companions(b,t) {
  // The rims meet during the last part of the toast, then settle apart.
  const {at,box,dot,line,poly}=b;
  const lift=Math.min(1,1.046*Math.pow(.5-.5*cos(t*.86),3));
  for(const f of [1,-1])at(1190-f*209,647,1,()=>{
    seated(b);
    const col=f>0?'#3e4147':'#674037';
    arm(b,36,-128,54,-62,100,-50,'#292730');
    coat(b,t+f,col,f>0?'guard':'bard',-.16*lift-.035);
    const u=155+36*lift, v=-94-85*lift;
    arm(b,-18,-142,66,-53-37*lift,u-12,v,col);
    poly('#774130',u-18,v-35,u+18,v-35,u+13,v+7,u-13,v+7);
    box('#f1bf6c',u-18,v-36,36,4);box('#b67841',u-14,v+2,28,4);
    for(let i=0;i<4;i++)line('#ab6944',2,u-13+i*8,v-30,u-10+i*7,v);
    dot('#b87347',u-9,v-7,11,8);
    for(let i=0;i<3;i++)line('#ed9a53',2.4,u-10,v-12+i*4,u+1,v-13+i*4);
  },0,f);
}

export function bequest(b,t) {
  const {at,fill,line,poly,dot,star}=b;
  const v=sin(t*.81)*3;
  dot('#14132477',1106,760,290,14);
  at(1021,645,1.35,()=>{
    fill(dark,'M-49 -34 Q-88 14 -27 47 L-136 54 L-168 86 L-134 93 L27 87 L47 55 L97 6 L108 82 L158 82 L140 66 L130 -19 Q120 -57 88 -45 L20 -26Z');
    fill('#30313b','M-65 -58 L-117 71 Q-41 96 60 68 L37 34 L86 -36 L-6 -47Z');
    fill(null,'M-112 64 Q-33 90 53 62 M-108 55 Q-36 84 47 53','#a2724a',2.3);
    arm(b,29,-131,75,-67,181,-59+v,'#383139');
    coat(b,t,'#723934','elder',.19+sin(t*.85)*.043);
    fill('#402833','M-31 -173 Q-79 -160 -86 -92 Q-104 24 -158 76 Q-76 89 -25 38 L-33 -87Z');
    fill('#683231','M-72 -134 Q-77 -26 -133 57 L-87 29 L-74 -16 L-76 24 L-51 -28Z');
    line('#ba7348',2,-147,66,-91,60,-40,32);
    for(let i=0;i<9;i++)star(-131+i*10,69-i*i*.48,4,hem);
    arm(b,-24,-130,11,-50,105,-56+v,'#53323a');
  });
  at(1397,662,1,()=>{
    poly(dark,-33,-40,30,-41,27,90,3,90,-1,13,-18,90,-55,90,-39,78);
    fill('#1a3135','M-33 -84 L35 -85 L56 33 Q0 50 -60 30Z');
    fill(null,'M-53 24 Q0 43 51 28','#cc9459',3);
    arm(b,18,-95,36,-52,113,-88+v,'#223236',true,.66);
    coat(b,t+1,'#305051','child',-.23+sin(t)*.03,.78);
    arm(b,-22,-96,1,-46,86,-87+v,'#284548',true,.7);
  },0,-1);
  // A single, sheathed family heirloom passes across the sunlit gap.
  at(1105,569+v,.91,()=>{
    fill('#3f2226','M0 -6 L233 -10 L231 8 L24 9Z',hem,2);
    line('#b67839',2,20,2,227,0);
    for(const x of [27,107,176])line(gold,5,x,-8,x,7);
    poly(gold,225,-25,234,-26,239,-6,287,-5,287,6,239,6,235,28,227,24);
    for(let j=0;j<6;j++)line('#642e29',3,242+j*7,-5,246+j*7,5);
    dot(gold,288,0,9);dot('#2b554e',288,0,5);
    for(const x of [73,185,210])for(let j=0;j<4;j++)line('#d68d56',4,x+j*4,-2,x+j*4,8);
  },-.015);
}

export function watchman(b,t) {
  const {at,fill,line,dot,poly,star}=b;
  at(1202,670,1.53,()=>{
    fill('#181e28','M-36 -31 Q20 -74 94 -36 L123 84 L177 90 L149 73 L134 -27 L113 -64 L61 -65 L34 -51 L-36 -79 L-93 45 L-218 53 L-225 83 L-38 78 L4 28Z');
    fill('#44313a','M-57 -88 L41 -50 L-47 67 L-154 66 L-118 53 L-91 46Z');
    line('#9e6244',4,119,61,145,54);
    const wind=sin(t*1.36)*8;
    poly('#6b3033',-12,-161,-57,-143,-124,-102+wind,-227,-77-wind,-295,-84+wind,-264,-60,-319,-48+wind,-211,-44,-242,-28,-133,-24,-168,-13,-43,21);
    poly('#a24834',-50,-129,-157,-86,-271,-69+wind,-145,-58,-185,-52,-116,-48);
    for(let j=0;j<3;j++)line('#c46a46',1.6,-44,-135+j*16,-115,-90+wind*.6+j*15,-216,-65+j*10);
    at(0,0,1,()=>{
      coat(b,t,'#414044','guard',.28+.045*sin(t));
      arm(b,-23,-131,1,-43,111,-67,'#41353b');
    },.19+.014*sin(t*1.6));
    line('#a68a6d',2,-16,31,-60,62,-140,66);
    for(let i=0;i<6;i++)line('#a7694c88',1.3,-24-i*6,21,-44-i*8,45);
    dot('#171f25',117,-7,89,97);
    for(let i=-7;i<=7;i++){
      const h=Math.sqrt(86**2-(11*i)**2);
      line('#dda26619',1.2,117+10*i,-7-h,117+10*i,-7+h);
    }
    for(let j=0;j<4;j++) {
      const r=86-j*8;
      b.c.strokeStyle=['#bf8450','#494546','#584645','#9e633d'][j]; b.c.lineWidth=j?2.5:5;
      b.c.beginPath(); b.c.ellipse(117,-7,r*.91,r,0,0,PI*2); b.c.stroke();
    }
    for(let i=0;i<24;i++)dot(hem,117+67*sin(i*PI/12),-7+74*cos(i*PI/12),2);
    star(117,-7,54,'#845336');star(117,-7,42,'#2d292c');
    dot('#b57740',117,-7,26);dot('#39353a',114,-5,24);dot('#936d50',125,-17,7,4,-.43);
  });
}

export function minstrel(b,t) {
  const {at,fill,line,dot,star}=b;
  at(1342,632,1.19,()=>{
    seated(b);
    coat(b,t,'#643331','bard',.27+.055*sin(t*1.4));
    arm(b,39,-134,93,-76,175,-129,'#3f3335');
    at(20,-47,1,()=>{
      fill('#aa6035','M-63 1 C-64 -53 13 -58 66 -7 L231 -6 L248 -14 L253 -9 L229 5 L65 6 C9 55 -62 57 -63 1',hem,2);
      fill('#58312a','M-58 11 Q-20 58 67 6 Q6 68 -52 28Z');
      for(let j=0;j<19;j++)line('#562c23',1,73+j*8,-6,73+j*8,6);
      star(-24,0,24,'#703b29');dot('#2a2227',-24,0,13);
      for(let j=-1;j<=1;j++)line('#ffdc8a',1,-44,j*2,235,j*1.4);
      for(let j=0;j<4;j++)dot(hem,227+6*j,-9-j,3);
      dot('#be7c4c',176,-1,11,9);
    },-.49);
    arm(b,-31,-133,-45,-72,12,-43+sin(t*4.3)*7,'#5c3534');
  },0,-1);
}

export function artisan(b,t) {
  const {at,poly,fill,dot,line}=b;
  at(1354,668,1.37,()=>{
    poly(dark,-52,-46,59,-45,88,200,-75,200);
    coat(b,t,'#5a4240','smith',.3+.055*sin(t*2));
    fill('#472d2a','M-18 -157 L19 -167 L29 -133 L52 -125 L75 85 L-41 92 L-19 -95 L-2 -120Z');
    line('#c47c45',2,-11,-152,12,-133,49,-121,64,42);
    line('#ad6739',2,58,50,20,54,-35,54);
    for(const x of [-9,26,40])dot(hem,x,-128,2.4);
    fill('#160f1c47','M-23 -92 L54 -55 L11 -62 L61 -36 L51 9 L49 -30 L2 -48 L-36 27Z');
    arm(b,32,-124,84,-66,126,-47,'#463033');
    const phase=.5+.5*cos(2*t), a=-.16-phase**2*.97;
    const x=53+100*cos(a), y=-93+100*sin(a);
    arm(b,-32,-146,53,-93,x,y,'#68463b');
    at(x+9,y,1,()=>{
      line('#905632',9,-13,16,18,-52);
      poly('#322d31',-13,-68,49,-59,47,-38,-16,-47);
      line('#fdba68',2,-12,-67,49,-59);
      dot('#a5613d',0,2,12,9);
    },a+1.04);
  },0,-1);
}
