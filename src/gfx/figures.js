// Profile studies for the story plates. The hip is the origin for seated
// poses. Paint the far sleeve before the chest and the near sleeve last.
import { sin, cos, PI, gold } from './folio.js';

const dark='#1d2229', hem='#d4a05c';
export function profile(b,kind,x,y,k,tilt,lit,blink) {
  const {at,fill,line,dot,grad}=b;
  at(x,y,k,()=>{
    // The lit rim follows the brow, nose and cupid's bow. The lower jaw
    // stays readable even in the tiny mounted vignette.
    const rim=lit?'#ffd199':'#dc9d68', elder=kind==='elder';
    fill(grad(-40,20,'#4d3137',lit?'#ae6747':'#7c4736','#5c3531'),
      'M-24 20 L-20 -9 Q-33 -46 3 -51 Q30 -51 30 -23 Q28 -19 30 -15 L36 -8 Q37 -6 31 -5 L30 -2 L32 0 L30 1 L31 3 Q28 4 30 9 Q31 16 19 16 L14 32 L-18 35Z');
    fill('#271f2966','M-18 -38 Q-7 -30 25 -33 L11 -22 Q18 -11 9 -4 Q16 8 23 10 L10 25 L-23 29Z');
    fill('#ffb87341','M19 -10 Q25 -9 27 -6 L16 -1 Q12 -8 19 -10 M30 -14 L35 -8 L31 -8Z');
    fill(null,'M26 -34 Q31 -24 29 -18 L36 -8 Q37 -6 31 -5 L30 -2 L32 0',rim,1.55);
    fill('#422526','M13 -18 Q16 -23 27 -21 L27 -19 Q18 -20 13 -18');
    if(blink) fill(null,'M17 -14 Q21 -12 27 -15','#40232b',1.5);
    else {
      fill('#52282c','M17 -14 Q20 -18 27 -15 Q24 -11 17 -14');
      fill('#d9a47f','M18 -14 Q21 -17 26 -15 Q24 -12 18 -14');
      dot('#281d23',23,-14.9,1.8);
      dot('#ffe0ad',23.8,-15.2,.72);
    }
    fill(null,'M20 -11 Q24 -10 26 -12 M31 -6 Q28 -7 27 -5 M26 0 L31 1','#5c302e',1);
    if(elder)fill(null,'M12 -15 L16 -15 M11 -12 L17 -13 M18 -26 Q22 -28 27 -27 M22 -5 Q19 -4 18 -2','#603836',1);
    fill(grad(-18,3,'#512e2d','#b46842','#794030'),'M-10 -9 C-14 -22 5 -21 3 -9 Q1 3 -5 1Z');
    fill(null,'M-9 -10 C-11 -20 2 -17 1 -12 Q-4 -12 -3 -6 M-5 -4 Q-4 0 -2 -2','#f5ae6d9e',1.4);
    if(kind!=='child'){
      fill(grad(-12,34,elder?'#352e35':'#191920',elder?'#726363':'#392427',elder?'#4d454a':'#231f25'),
        'M-3 2 L4 -11 Q8 3 17 -1 Q26 -5 31 1 L24 1 L31 6 Q34 23 16 36 L16 31 L11 36 Q-6 30 -12 10Z');
      for(let j=0;j<18;j++){
        const u=-6+j*1.8;
        line(elder?'#dec19966':'#ae775b57',.91,u,6+4*sin(j*2),u+1.5,14,u+2,17+11*sin(j*PI/18)+3*sin(j*1.6));
      }
      fill('#211923b0','M30 0 Q25 -6 17 -1 Q13 5 9 4 Q13 11 23 2Z');
      fill(null,'M30 0 C24 -4 17 5 13 4 M31 6 Q35 18 23 27','#d7946080',1.3);
      line('#da9358',1.4,26,1,30,1,27,3);
    } else line('#de8b60',1.1,24,1,29,1);
    if(kind==='guard'){
      b.c.translate(0,-8);
      fill(grad(-61,-11,'#423c3e','#646062','#282c34'),'M-40 -13 L-34 -31 Q-29 -48 -8 -58 L-4 -71 L1 -58 Q29 -48 33 -24 L38 -20 L37 -15 L-15 -11 L-18 22 L-42 15Z','#766352',1.6);
      fill('#252936a8','M-36 -21 Q-27 -49 -6 -56 Q-16 -44 -13 -23Z');
      fill('#f9c38b50','M-3 -56 Q21 -44 22 -25 L13 -25 Q13 -43 -3 -56');
      fill(null,'M-4 -58 Q-1 -43 0 -24 M-37 -20 Q-5 -26 34 -24 L38 -18 M-38 -13 L-40 12 L-22 17 L-19 -15','#ce955a',1.7);
      fill(null,'M-4 -69 L1 -57 Q28 -43 33 -24 M-35 -16 Q1 -22 36 -19',rim,1.6);
      for(let j=0;j<7;j++)dot(hem,-31+j*10,-15-j*.38,1.15);
      for(let j=0;j<6;j++)line('#dfa57757',1,-37,-10+j*3.8,-22,-8+j*3.8);
    } else {
      fill(grad(-58,16,'#624033','#29212a','#221d26'),'M-38 21 Q-26 5 -34 -20 C-42 -68 17 -72 32 -37 L34 -24 Q19 -22 13 -30 L8 -24 L2 -29 L-1 -14 L-9 -19 L-15 13 L-23 7 L-22 19Z');
      fill(null,'M-25 -19 Q-19 -4 -27 9 M-20 -23 Q-14 -11 -19 3 M-36 -18 Q-27 -9 -32 3 M-18 -24 Q-12 -18 -12 -9','#bd81555c',1.6);
      if(elder||kind==='bard'||kind==='courier'){
        const light=kind==='courier';
        fill(grad(-62,-9,...(light?['#f3dba7','#c19a68','#76513f']:elder?['#bc9a70','#8c715e','#604440']:['#ab5237','#79362e','#412531'])),
          'M-36 -3 Q-54 -20 -37 -38 Q-29 -71 6 -61 Q39 -57 33 -28 Q-4 -31 -36 -3Z');
        fill('#341f2859','M-42 -22 Q-30 -36 29 -42 Q-16 -41 -41 -17 M-35 -12 Q5 -37 32 -36 Q5 -32 -36 -6');
        fill(null,'M-42 -21 Q-2 -52 29 -42 M-36 -11 Q-7 -36 32 -35 M-35 -39 Q7 -60 22 -50 M-28 -48 Q-1 -62 14 -56','#ffd19791',1.9);
        fill(null,'M-42 -22 Q-45 -52 0 -63 M3 -61 Q33 -57 33 -30',rim,1.6);
        if(light){
          fill('#913834','M-39 -19 Q-4 -45 34 -39 L34 -33 Q-6 -38 -37 -12');
          b.star(18,-36,6,gold);dot('#345355',18,-36,3.2);
        }
      } else {
        fill(null,'M-30 -39 Q-6 -62 24 -41 L31 -33 M-17 -40 Q4 -48 19 -37 M-24 -33 Q2 -46 12 -38 M-32 -43 Q7 -72 29 -41','#b77b4c88',1.7);
        if(kind==='smith'){
          fill('#9c3b2c','M-36 -29 Q-3 -39 34 -34 L34 -26 Q-6 -30 -34 -21 L-55 -7 L-51 -16 L-39 -26 L-58 -23 L-50 -31Z');
          fill(null,'M-32 -27 Q-1 -37 33 -32','#f0a960',1.5);
        }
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
    fill(null,'M-54 -88 Q-32 -74 5 -68 M-39 -73 Q-14 -64 9 -62 M-19 -165 Q-9 -134 13 -121 M-52 -17 Q-26 -30 -13 -27 M-52 -9 Q-21 -24 -7 -24','#d894653d',1.6);
    fill('#15192155','M-46 -142 L40 -43 L-8 -50 L22 -42 L-28 -46 L-48 -30 L-61 -49Z');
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
// Local x points toward the fingertips. Wrists extend under the cuff.
// A full grip has four separate curled phalanges in front of the object.
export function hand(b,x,y,s,angle=0,grip=false){
  b.at(x,y,s,()=>{
    b.fill(b.grad(-12,10,'#e5a66a','#b97149','#713d33'),
      'M-16 -7 C-6 -8 -5 -12 5 -10 C13 -9 14 -3 12 4 Q7 11 -4 9 L-15 7Z','#5a3029',.8);
    for(let j=0;j<4;j++)b.at(grip?-7+4.8*j:6-(j>1?(j-1)*2:0),grip?0:-5+3.9*j,1,()=>{
      b.fill(b.grad(-2.4,2.5,'#e9a769','#bc784a','#824333'),
        'M-4 -2 Q1 -3 8 -2 C12 -1 12 2 9 2 L-4 2','#75402e',.65);
      b.line('#f6b37d99',.8,1,-1.6,5,-1.4);
      if (s>.7) {
        b.fill(null,'M2 0 Q2 .8 2.7 1.7 M6 -.8 L6.5 .25','#8d4b327f',.62);
        b.fill('#ffd09d6b','M7 -1.2 Q10 -1.2 10 0 Q10 1 7 .85Z');
      }
    },grip?1.43+j*.08:.28-j*.035);
    b.fill(b.grad(-11,0,'#ffbd7a','#b76f43','#864534'),
      'M-11 -8 Q-5 -14 4 -11 L12 -5 Q13 -1 8 -1 L2 -4 Q-3 0 -8 -2','#743826',.8);
    b.fill(null,'M-9 -8 Q-4 -12 3 -10 L8 -6','#ffc47c',1.1);
    if (s>.7) {
      b.fill('#ffd2a170','M9 -6 Q13 -5 11 -3 Q10 -2 8 -3.7Z');
      b.fill(null,'M3 -6 Q4 -8 6 -8 M-13 4 L-8 6','#82463495',.66);
    }
  },angle);
}

export function arm(b,ax,ay,ex,ey,wx,wy,color,showHand=true,width=1) {
  const {at,fill,line,grad}=b;
  function segment(x,y,u,v,r,r2,cuff) {
    const l=Math.hypot(u-x,v-y);
    at(x,y,1,()=>{
      const c=b.c;
      c.beginPath();
      c.moveTo(0,-r);c.quadraticCurveTo(l*.45,-r*1.09,l,-r2);
      c.lineTo(l,r2);c.quadraticCurveTo(l*.4,r*1.04,0,r);
      c.bezierCurveTo(-r*1.25,r,-r*1.38,-r,0,-r);
      c.fillStyle=grad(-r,r,color,color,'#221e29');c.fill();
      c.save();c.clip();
      b.box(grad(-r,r,'#f6b77452','#dd975411','#100e224a'),-r*1.2,-r*1.2,l+r*2.4,2.4*r);
      for(let j=0;j<4;j++){
        const a=cuff?j*6*width:l-j*7*width, h=r*(.38+.43*sin(j*2.7+1));
        const side=cuff?1:-1;
        b.poly('#1a131e38',a,h,a+side*12*width,-h,a+side*6*width,-h);
        line('#efb47836',1.3*width,a+2*width,h,a+side*12*width+1,-h);
      }
      line('#f9c18a70',1.5,0,-r+2,l*.5,-r*.9,l,-r2+1);
      if(cuff) {
        b.box(grad(-r2,r2,'#956348','#543137','#2c2126'),l-18*width,-r,18*width,r*2);
        for(const a of [l-17*width,l-4*width])line(hem,1.7*width,a,-r,a,r);
        for(let i=-2;i<=2;i++)b.star(l-10*width,i*5*width,2.6*width,'#e7b271bb');
      }else{
        at(0,0,width,()=>fill(null,'M-18 -7 Q-13 -23 6 -22','#ffd29566',1.3));
        for(let i=0;i<4;i++)line('#c3885566',width,l*.21,l*.01+i*3*width,l*.58,-r*.37+i*3*width);
      }
      c.restore();
    },Math.atan2(v-y,u-x));
  }
  segment(ax,ay,ex,ey,26*width,19*width,false);
  segment(ex,ey,wx,wy,20*width,12*width,true);
  if(showHand) {
    const a=Math.atan2(wy-ey,wx-ex);
    hand(b,wx+9*width*cos(a),wy+9*width*sin(a),width,a);
  }
}
// 48-unit vignettes for the caravanserai and seasonal encampment.
// Use the portraits and sleeves from the cover plates at ledger scale.
export function traveller(b,x,y,k,color,flip=1,keeper=false) {
  b.at(x,y,k,()=>{
    const {fill,line,grad,star}=b;
    b.dot('#20182366',2,0,12,2.2);
    fill(dark,'M-7 -13 H6 L7 -3 L11 -2 Q11 1 3 0 L1 -10 L-2 -2 L0 0 H-8Z');
    arm(b,4,-28,10,-21,15,-25,color,true,.13);
    fill(grad(-34,-4,color,color,'#251e2ab0'),
      'M-6 -32 Q2 -37 7 -31 L6 -20 L11 -6 Q3 -3 -10 -6 L-7 -19Z');
    fill(null,'M-7 -21 Q-2 -19 6 -21 M-8 -8 Q2 -6 9 -8 M-4 -33 L3 -25 L6 -31','#efb96c',1);
    fill('#fbe2a62e','M1 -19 L5 -19 L9 -9 L3 -9Z');
    star(3,-20,1.7,gold);
    profile(b,keeper?'courier':'bard',0,-38,.146,.05,true,false);
    arm(b,-4,-29,-4,-21,3,-18,color,true,.15);
    line('#fbe2a66b',.7,-6,-19,-9,-6);
  },0,flip);
}

function seated(b) {
  b.fill('#191d26','M-69 -19 Q-70 40 22 34 L98 12 L138 96 L187 96 Q191 89 153 76 L139 -12 Q136 -50 89 -38 L51 -31Z');
  b.fill(b.grad(27,95,'#352331','#53322c','#271d25'),'M116 34 L145 28 L155 74 Q168 86 183 82 L191 79 Q196 95 175 96 L137 96Z','#211f27',1.5);
  b.fill(null,'M121 45 Q133 48 147 39 M126 55 Q134 58 148 50 M137 91 Q161 95 187 89 M144 85 Q144 75 151 74','#c2824e',1.5);
  b.fill(null,'M50 -5 Q83 -34 110 -30 M62 -6 Q111 -32 122 -17 M105 3 Q118 -9 128 -7 M118 19 L137 6 M124 26 L138 13','#cca27855',1.7);
  b.fill('#35303a','M-53 -12 Q4 6 97 -30 L70 -9 L108 -20 L104 -5 L32 21Z');
  b.line('#a06c4b',3,126,68,151,64,153,73);
  b.line('#635049',2,127,75,151,72);
}
// Bring the feet back under the knee, clear of the fire ring and swords.
// The minstrel's outstretched leg would otherwise disappear in the flames.
function campSeat(b) {
  const {fill,grad,dot}=b;
  b.c.save(); b.c.scale(.86,1);
  dot('#19172780',86,94,55,6);
  fill('#191d26','M-43 -22 Q11 -10 80 -34 Q121 -48 137 -21 Q144 -4 121 28 L104 73 L133 80 Q140 89 116 88 H76 L87 18 Q42 31 -27 18Z');
  fill(null,'M116 43 L101 73 Q107 82 126 80 M127 16 L120 34','#e7a55869',1.6);
  fill(grad(-39,39,'#49313a','#28212e','#141c26'),
    'M-65 -16 Q-61 43 14 32 L79 8 L72 61 L104 62 Q128 -9 115 -27 Q108 -45 71 -33 L26 -21Z');
  fill('#ca845026','M9 1 Q66 -38 95 -33 L65 -18 L104 -26 L58 -2 L98 -10 Q66 3 29 14Z');
  fill(null,'M44 -7 Q83 -35 107 -25 M71 -6 Q108 -24 114 -9 M85 7 Q104 -5 115 1 M80 13 L109 7','#e79f606e',1.6);
  fill(grad(17,93,'#835441','#492b2a','#1c1e26'),
    'M73 17 Q94 25 115 17 L101 73 Q105 81 121 77 Q131 72 129 84 Q128 96 113 96 H60 L61 82Z','#291c25',1);
  fill(null,'M74 21 Q94 28 113 21 M72 27 Q94 33 111 27 M66 59 Q79 67 104 63 M65 65 Q83 73 103 68 M61 90 Q120 98 128 86 M97 78 Q110 85 124 79','#d3914c',1.7);
  fill(null,'M80 35 L77 51 M106 30 L101 56 M70 47 L86 53 M68 56 L81 57 M99 71 Q88 72 89 84','#ecb8757d',1.3);
  dot(hem,98,66,3);
  b.c.restore();
}
export function companions(b,t) {
  // The rims meet during the last part of the toast, then settle apart.
  const {at,dot,line}=b;
  const lift=Math.min(1,1.046*Math.pow(.5-.5*cos(t*.86),3));
  for(const f of [1,-1])at(1190-f*209,647,1,()=>{
    campSeat(b);
    const col=f>0?'#3e4147':'#674037';
    arm(b,36,-128,54,-62,88,-50,'#292730');
    coat(b,t+f,col,f>0?'guard':'bard',-.16*lift-.035);
    const u=155+36*lift, v=-94-85*lift;
    arm(b,-18,-142,66,-53-37*lift,u-26,v-6,col,false);
    at(u,v,1,()=>{
      b.fill(null,'M-14 -29 C-38 -37 -32 3 -13 -5','#8a4c36',5);
      b.fill(null,'M-14 -29 C-38 -37 -32 3 -13 -5','#edb96b',1.6);
      b.fill(b.grad(-34,8,'#ab6743','#683937','#a7603c'),'M-17 -34 H17 L14 4 Q0 11 -14 4Z','#35202a');
      b.fill('#efac6e42','M4 -34 H15 L11 6 L6 5Z');
      for(let i=0;i<4;i++)line('#5d3030',1.4,-13+i*8,-30,-10+i*7,3);
      for (const y of [-24,2]) at(0,y,1,()=>{
        b.fill(b.grad(-2,5,'#ffe09a','#d78e42','#814434'),'M-16 -2 Q0 2 16 -2 L16 2 Q0 6 -16 2Z');
        dot('#743630',-8,1,1.1);dot('#743630',9,1,1.1);
      });
      dot('#de9954',0,-34,18,3);
      dot('#542725',0,-34,16,1.9);dot('#fce2ae',4,-33,9,1.1);
      b.star(6,-12,6,hem);dot('#63332c',6,-12,2);
      hand(b,-24,-12,.91,-1.33,true);
    });
  },0,f);
}

export function bequest(b,t) {
  const {at,fill,line,poly,dot,star}=b;
  const v=sin(t*.81)*3;
  dot('#14132477',1106,760,290,14);
  at(1021,645,1.35,()=>{
    fill(dark,'M-49 -34 Q-88 14 -27 47 L-136 54 L-168 86 L-134 93 L27 87 L47 55 L97 6 L108 82 L158 82 L140 66 L130 -19 Q120 -57 88 -45 L20 -26Z');
    fill(b.grad(14,83,'#29202a','#47292b','#191e27'),'M95 11 L134 5 L140 65 Q143 76 163 70 L168 67 Q174 81 161 83 H107Z');
    fill(null,'M96 14 L134 9 M99 20 L135 15 M108 55 L138 52 M109 60 L139 56 M110 78 Q160 84 166 74 M123 71 Q124 61 138 61','#bd8857',1.3);
    dot('#f4b363',132,55,2.5);
    fill('#30313b','M-65 -58 L-117 71 Q-41 96 60 68 L37 34 L86 -36 L-6 -47Z');
    fill(null,'M-112 64 Q-33 90 53 62 M-108 55 Q-36 84 47 53','#a2724a',2.3);
    arm(b,29,-131,75,-67,157,-55+v/1.35,'#383139',false);
    coat(b,t,'#723934','elder',.19+sin(t*.85)*.043);
    fill('#402833','M-31 -173 Q-79 -160 -86 -92 Q-104 24 -158 76 Q-76 89 -25 38 L-33 -87Z');
    fill(null,'M-47 -145 Q-73 30 -132 62 M-51 -121 Q-70 19 -92 41 M-38 -90 Q-39 11 -66 32 M-34 -115 Q-27 -2 -43 25','#c774524a',1.9);
    fill('#683231','M-72 -134 Q-77 -26 -133 57 L-87 29 L-74 -16 L-76 24 L-51 -28Z');
    line('#ba7348',2,-147,66,-91,60,-40,32);
    for(let i=0;i<9;i++)star(-131+i*10,69-i*i*.48,4,hem);
    arm(b,-24,-130,11,-50,99,-55+v/1.35,'#53323a',false);
  });
  at(1397,662,1,()=>{
    poly(dark,-33,-40,30,-41,27,90,3,90,-1,13,-18,90,-55,90,-39,78);
    for(const u of [-27,15])at(u,89,.86,()=>{
      fill(b.grad(-42,0,'#805043','#312029','#161b24'),'M-15 -38 L15 -38 L13 -15 Q21 -6 29 -8 Q34 3 14 3 L-14 3Z');
      fill(null,'M-15 -31 H14 M-13 -27 H12 M-12 -4 Q10 0 26 -4','#b47c48',1.6);
    });
    fill('#1a3135','M-33 -84 L35 -85 L56 33 Q0 50 -60 30Z');
    fill(null,'M-53 24 Q0 43 51 28','#cc9459',3);
    arm(b,18,-95,36,-52,108,-96+v,'#223236',false,.66);
    coat(b,t+1,'#305051','child',-.23+sin(t)*.03,.78);
    arm(b,-22,-96,1,-46,84,-94+v,'#284548',false,.7);
  },0,-1);
  // A single, sheathed family heirloom passes across the sunlit gap.
  at(1105,569+v,.91,()=>{
    fill(b.grad(-10,8,'#ba7245','#602932','#321f28'),'M0 -6 L233 -10 L231 8 L24 9Z',hem,2);
    line('#b67839',2,20,2,227,0);
    for(const x of [27,107,176])line(gold,5,x,-8,x,7);
    poly(gold,225,-25,234,-26,239,-6,287,-5,287,6,239,6,235,28,227,24);
    for(let j=0;j<6;j++)line('#642e29',3,242+j*7,-5,246+j*7,5);
    dot(gold,288,0,9);dot('#2b554e',288,0,5);
    for(const x of [27,107,176]){
      star(x,0,8,gold);dot('#27535a',x,0,3.4);
    }
    hand(b,65,2,1.2,0,true);hand(b,155,1,1.2,0,true);
    hand(b,196,2,.77,PI,true);hand(b,220,1,.8,PI,true);
  },-.015);
}

export function watchman(b,t) {
  const {at,fill,line,dot,poly,star}=b;
  at(1202,670,1.53,()=>{
    dot('#1316247d',-83,81,153,10);
    fill('#181e28','M-36 -31 Q20 -74 94 -36 L123 84 L177 90 L149 73 L134 -27 L113 -64 L61 -65 L34 -51Z');
    fill(b.grad(-34,81,'#503036','#302535','#181e28'),
      'M-36 -79 Q-67 -36 -98 32 C-150 34 -173 49 -184 67 L-214 82 L-70 85 Q-42 86 -20 47 L16 11Z');
    fill(null,'M-101 37 Q-63 46 -62 70 M-113 41 Q-73 47 -75 69 M-135 53 Q-107 62 -91 57 M-93 74 Q-75 77 -57 72','#d887564a',1.6);
    fill(b.grad(33,89,'#6e4536','#30242b','#191d24'),'M-121 34 Q-113 54 -124 80 L-215 86 Q-232 82 -228 68 Q-214 79 -184 55 Q-167 41 -121 34Z');
    fill(null,'M-228 74 Q-211 89 -124 74 M-212 70 Q-185 63 -174 50 M-177 54 Q-174 61 -173 73 M-170 52 L-166 73 M-132 38 Q-125 58 -135 79 M-126 37 Q-118 58 -129 78','#ad7143',1.45);
    fill(null,'M-166 52 L-153 60 M-158 47 L-150 55 M-147 43 L-139 50 M-217 78 Q-194 82 -163 75','#ebb57267',1.2);
    dot(hem,-129,57,2.8);
    fill(b.grad(-27,70,'#302234','#523038','#402833'),'M-58 -64 L39 -46 L-29 55 Q-52 65 -99 36 L-82 14Z');
    fill(null,'M-89 29 Q-63 52 -27 48 M-95 34 Q-64 60 -31 54','#c68447',1.6);
    line('#9e6244',4,119,61,145,54);
    const wind=sin(t*1.36)*8;
    poly('#6b3033',-12,-161,-57,-143,-124,-102+wind,-227,-77-wind,-295,-84+wind,-264,-60,-319,-48+wind,-211,-44,-242,-28,-133,-24,-162,-14,-101,-8,-47,5);
    poly('#a24834',-50,-129,-157,-86,-271,-69+wind,-145,-58,-185,-52,-116,-48);
    for(let j=0;j<6;j++){
      const v=sin(j*2)*7+wind;
      poly('#491d2e63',-43,-137+j*17,-139,-70+v+j*7,-74,-92+j*12);
      line('#f8bc6f5a',1,-67,-91+j*14,-167,-70+j*8,-207,-64+j*6);
    }
    for(let j=0;j<3;j++)line('#c46a46',1.6,-44,-135+j*16,-115,-90+wind*.6+j*15,-216,-65+j*10);
    at(0,0,1,()=>{
      coat(b,t,'#414044','guard',.28+.045*sin(t));
      arm(b,-23,-131,1,-43,111,-67,'#41353b');
    },.19+.014*sin(t*1.6));
    fill(null,'M-69 10 L-85 29 M-57 18 L-75 35 M-47 22 L-63 38 M-38 23 L-50 40','#a7694c88',1.3);
    dot(b.grad(-104,89,'#694b39','#303039','#121b24'),117,-7,89,97);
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
    dot('#b57740',117,-7,26);
    const cap=b.c.createRadialGradient(127,-18,2,117,-7,26);
    cap.addColorStop(0,'#ffddaa');cap.addColorStop(.23,'#9e7653');cap.addColorStop(.7,'#403339');cap.addColorStop(1,'#26232a');
    dot(cap,117,-7,24);
    for(let i=0;i<8;i++)at(117,-7,1,()=>{
      fill(null,'M34 -18 Q52 -33 53 0 Q58 -8 55 -17 M53 0 Q46 26 35 22','#dea162a8',1.6);
      star(51,-11,4,hem);
    },PI*i/4);
  });
}

export function minstrel(b,t) {
  const {at,fill,line,dot,star}=b;
  at(1342,632,1.19,()=>{
    seated(b);
    coat(b,t,'#643331','bard',.27+.055*sin(t*1.4));
    arm(b,39,-134,93,-76,171,-123,'#3f3335',false);
    at(20,-47,1,()=>{
      fill(b.grad(-43,45,'#975036','#e9a252','#bc703a','#5b302c'),'M-63 1 C-64 -53 13 -58 66 -7 L231 -6 L248 -14 L253 -9 L229 5 L65 6 C9 55 -62 57 -63 1',hem,2);
      fill('#58312a','M-58 11 Q-20 58 67 6 Q6 68 -52 28Z');
      for(let j=0;j<19;j++)line('#562c23',1,73+j*8,-6,73+j*8,6);
      for(let j=-3;j<=3;j++)fill(null,['M-50 -22 Q-21 -43 33 -21','M-48 -18 Q-14 -34 47 -14','M-57 -8 Q-20 -22 46 -6','M-49 2 Q-20 -6 43 0','M-54 15 Q-24 27 36 10','M-46 24 Q-21 35 42 15','M-33 34 Q-14 41 22 27'][j+3],'#5c28224a',.9);
      for(let j=0;j<18;j++)star(-24+cos(j*PI/9)*22,sin(j*PI/9)*22,2.7,'#66332c');
      star(-24,0,21,'#703b29');dot('#2a2227',-24,0,13);
      star(-24,0,12,hem);star(-24,0,9,'#2a2227');
      b.box('#3a1f21',-48,-10,6,20);
      fill('#ead2a782','M61 -5 L229 -5 L233 -3 L61 -2Z');
      for(let j=-1;j<=1;j++)line('#ffeaa4',.96,-44,j*2.9,235,j*1.7);
      for(let j=0;j<4;j++)dot(hem,227+6*j,-9-j,3);
      hand(b,176,0,.85,PI,true);
    },-.49);
    const pick=-43+sin(t*4.3)*7;
    arm(b,-31,-133,-45,-72,1,pick-4,'#5c3534',false);
    hand(b,10,pick,.95,.23+sin(t*4.3)*.14);
  },0,-1);
}

// Hammer, wrist, striking end and spark origin share one rigid transform.
// In local coordinates the shaft crosses the palm, its face lies at (55,12).
export function hammerPose(t){
  const lift=.5+.5*cos(2*t), a=-.16-lift*.97;
  const x=53+100*cos(a),y=-93+100*sin(a),angle=a+.16;
  return {x,y,angle,tipX:1354-1.37*(x+55*cos(angle)-12*sin(angle)),
    tipY:668+1.37*(y+55*sin(angle)+12*cos(angle))};
}

export function artisan(b,t) {
  const {at,poly,fill,dot,line}=b;
  at(1354,668,1.37,()=>{
    poly(dark,-52,-46,59,-45,88,200,-75,200);
    coat(b,t,'#5a4240','smith',.3+.055*sin(t*2));
    fill(b.grad(-167,92,'#503130','#64382d','#3d2528'),'M-18 -157 L19 -167 L29 -133 L52 -125 L75 85 L-41 92 L-19 -95 L-2 -120Z');
    line('#c47c45',2,-11,-152,12,-133,49,-121,64,42);
    line('#ad6739',2,58,50,20,54,-35,54);
    for(const x of [-9,26,40])dot(hem,x,-128,2.4);
    for(let i=0;i<14;i++){
      line('#ffad6766',1.2,52+i*.89,-108+i*11,52.5+i*.89,-104+i*11);
      line('#f7c18129',1.1,-13+i*3,-45+12*sin(i*8),-20+i*3,21+11*cos(i));
    }
    fill('#160f1c47','M-23 -92 L54 -55 L11 -62 L61 -36 L51 9 L49 -30 L2 -48 L-36 27Z');
    arm(b,32,-124,74,-73,97,-42,'#463033',false);
    // The far hand braces the hot copper with long iron tongs.
    fill(null,'M85 -22 L129 -71 L155 -99 M96 -18 L129 -71 L145 -99','#372932',5);
    fill(null,'M85 -22 L129 -71 L155 -99 M96 -18 L129 -71 L145 -99','#b97948',1.5);
    dot('#d69e56',129,-71,3.5);
    hand(b,105,-40,.96,-.69,true);
    const {x,y,angle}=hammerPose(t);
    arm(b,-32,-146,53,-93,x-10*cos(angle),y-10*sin(angle),'#68463b',false);
    at(x,y,1,()=>{
      fill(b.grad(-6,6,'#da9753','#96603a','#4a2826'),'M-31 -5 L56 -4 L56 4 L-31 6 Q-36 0 -31 -5Z','#3f2427',1.2);
      line('#f8bc7688',1,-29,-2,44,-3);
      for(let j=0;j<4;j++)line('#553333',2,17+j*4,-4,19+j*4,4);
      fill(b.grad(-38,12,'#a77d61','#3e3640','#252331','#8d5b41'),
        'M50 -37 H60 L66 -10 L64 -2 L68 7 V12 H42 V7 L46 -2 L44 -10Z','#352629',1);
      fill('#ffcb873f','M59 -36 L65 -10 L64 -1 L67 7 L61 6 L57 -8Z');
      fill(null,'M51 -37 H60 L66 -10 M43 11 H67 M45 7 H64','#ffc77b',1.25);
      dot('#462c27',55,-3,6,4);dot('#b87742',55,-4,4,2.7);
      hand(b,0,0,1.09,0,true);
    },angle);
  },0,-1);
}
