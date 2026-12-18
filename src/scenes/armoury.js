// Tournament miniatures. Longitudinal weapon coordinates are measured from
// the palm, so both hands and the bevels follow the very same angular frame.
import { brush } from '../gfx/folio.js';
import { paintProfile } from './miniature.js';
import { ramp, rosette } from './atelier.js';

const ink='#302022', brass='#be8742', gleam='#ffe2a0';
const tone=(a,t=0)=>'rgb('+a.map(v=>Math.round(t<0?v*(1+t):v+(250-v)*t)).join(',')+')';
const metal=(g,x,y,u,v)=>ramp(g,x,y,u,v,'#31313a','#77848c','#ffeed0','#9aa7ae','#3a3d48');
const gold=(g,x,y,u,v)=>ramp(g,x,y,u,v,'#60391e',brass,gleam,'#99602e','#4e2d1b');

export function drawWeapon(g,L,kind,x,y,a) {
  g.save();g.translate(x,y);g.rotate(Math.PI/2-a);
  const {fill,line,dot,box}=brush(g);
  const pommel = gold(g,0,-4,0,4);
  const big=kind==='greatsword', sabre=kind==='twinsabre';
  if (big || sabre || kind==='sword') {
    const grip=big?22:11;
    box(ink,-grip,-2.3,grip+6,4.6);
    for(let i=-grip;i<=4;i+=2.2) line('#b97c4b',.82,i,-1.8,i+1.4,1.8);
    dot(ink,-grip-2,0,4,4.2);
    dot(pommel,-grip-2,0,3.6,3.8);
    dot(ink,-grip-2,0,1.8,1.9);dot(brass,-grip-2,0,1,1);
    if(sabre){
      // Both edges curve in the same direction. The old blade crossed itself.
      fill(metal(g,6,-3,5,8),'M5 -2.7 Q39 -3 55 4 Q61 7 64 14 Q40 3 5 2.7Z',ink,.64);
      fill('#e9ede5','M7 2 Q38 1 63 13 Q45 4 7 2.6Z');
      fill(null,'M9 -1 Q40 -1 54 6','#424450aa',.72);
    } else {
      g.save();g.scale(big?1.35:1,big?1.18:1);
      fill(metal(g,0,-3,0,3),'M4 -2.9 L64 -1.95 L74 0 L64 1.95 L4 2.9Z',ink,.65);
      fill('#2c3647a0','M6 -.4 L73 0 L64 1.55 L6 2Z');
      line('#fffae7',.5,8,-2.38,64,-1.67,72.5,0);
      line('#3b454e',.63,9,-.75,54,-.55);
      for(let i=0;i<3;i++) line(gleam,.55,10+i*2,0,11+i*2,1);
      g.restore();
    }
    g.scale(1,big?1.24:sabre?.77:1);
    fill(gold(g,3,0,9,0),'M3 -10 Q5 -5 4 0 Q5 6 3 10 L5.5 10 Q10 0 5.5 -10Z',ink,.7);
    for(const d of [-10,10])dot(brass,4,d,1.8,1.35);
    rosette(g,6,0,2.6,gleam,tone(L.team,-.45));
  } else {
    const short=kind==='axe', spear=kind==='spear';
    const start=short?-15:spear?-56:-46, end=short?53:76;
    box(ramp(g,0,-2.25,0,2.25,'#392022','#c4864e','#855030','#361e19'),start,-2.25,end-start,4.5);
    line('#ffecbc74',.38,6,-1,end-1,-1.4);
    for (const mid of short?[0]:[0,30]) {
      box('#3f2720',mid-8,-2.3,16,4.6);
      for(let i=-7;i<=6;i+=2.3)line('#945e39',1,mid+i,-1.94,mid+i+1.7,1.94);
      for(const d of [-8,7])box(pommel,mid+d,-2.6,1.5,5.2);
    }
    box(metal(g,0,-3,0,3),start-2,-2.7,5,5.4);
    if(spear){
      fill(metal(g,0,-5,0,5),'M69 -2 L77 -2.5 Q79 -5.5 84 -5.7 L100 0 L84 5.7 Q79 5.5 77 2.5 L69 2Z',ink,.7);
      fill('#32414cbd','M76 0 L99 0 L84 4.9 Q80 4.5 76 0');
      line('#edeee2',.8,73,0,84,-.8,98,0);
      for(let i=0;i<3;i++)box(pommel,66+i*2.6,-2.6,1.5,5.2);
    } else {
      g.translate(short?46:69,0);
      if(!short){
        fill(metal(g,0,-3,0,3),'M-7 0 L-10 -11 Q-3 -10 3 -3 L23 0 L5 2Z',ink,.8);
        line('#f5ebcd',.6,3,-1,21,0);
      }
      const face=metal(g,-10,5,8,23);
      fill(face,'M-6 0 Q-5 10 -14 14 Q-5 25 14 22 Q6 16 6 0Z',ink,.85);
      fill('#35404b9c','M-5 3 L5 3 Q4 10 9 18 Q-2 18 -9 14 Q-5 10 -5 3');
      fill('#ebeddf','M-13 14 Q-4 21 12 20 L13 21.6 Q-4 24 -13 14');
      fill(null,'M-9 14 Q-3 19 9 18','#f4d596',.58);
      rosette(g,0,12,3.6,'#d2b479','#43434a');
      box(metal(g,0,-3,0,4),-7,-3.6,14,7.2);
      for(const d of [-6,4])box(pommel,d,-3.9,1.6,7.8);
      dot(ink,0,0,1.65);dot(brass,0,-.3,1.15);
    }
  }
  g.restore();
}

// Cache only per fighter. Both the arena and the cast shadow reuse the
// same face. Weak references release the miniature at the end of the bout.
const faces=new WeakMap();
function face(g,L) {
  const cul=L.culture, west=cul==='west', imperial=cul==='empire';
  const hat={north:'helm',empire:'helm',west:'helm',forest:'chaperon',desert:'turban',highland:'bonnet',steppe:'band'}[cul];
  const k={side:1, ink:'#311c1a94',glint:'#ffedc274',white:'#ffeccc',iris:'#513626',lip:'#a35540',dark:'#321a19',
    skin:tone(L.skin),skinD:tone(L.skin,-.22),skinShadow:tone(L.skin,-.5),skinLit:tone(L.skin,.27),
    hair:tone(L.hair),hairLight:tone(L.hair,.24),hairShadow:tone(L.hair,-.55),brow:tone(L.hair,-.44),
    leather:tone(L.team),trim:tone(L.team),trimD:tone(L.team,-.54),main:tone(L.team,-.33),
    metal:imperial?'#daab5c':'#939ca2',metalD:imperial?'#614126':'#42414a',
    cloth:'#fff0cf',gold:gleam,veil:'#e0ccac',veilD:'#83644d'};
  const look={seed:L.seed,age:L.age,longBeard:L.longBeard,female:L.female,genes:L.genes,beard:!west&&L.beard,hat,
    helm:imperial?'crest':cul==='north'?'nasal':'round'};
  g.save();g.scale(.79,.79);
  paintProfile(g,{k,look,person:{role:'fighter'}},false);
  const {fill,line,dot}=brush(g);
  if (west) {
    fill(metal(g,-16,1,20,0),'M-17 -8 Q-4 -11 17 -9 L21 -1 L18 14 Q8 21 -14 13Z',ink,.8);
    fill('#201b20','M-2 -3 L18 -3 L18 .6 L0 1Z');
    line('#ffde96',.72,-2,1,17,.7);
    for(let j=0;j<2;j++)for(let i=0;i<4;i++)dot('#382e27',3+i*3.6,6+j*4,1,1.35);
    line('#634438',2,-8,-8,-7,14);line(gleam,.7,-7,-8,-6,13);
    fill(tone(L.team),'M0 -25 Q-10 -43 -29 -22 Q-19 -27 -17 -23 Q-9 -29 -2 -23Z',ink,.6);
    fill(null,'M-2 -24 Q-9 -35 -23 -26','#f2bc7388',.8);
  } else if(cul==='highland'){
    fill('#ebdbb8','M-10 -17 Q-18 -23 -31 -35 Q-13 -37 -10 -17Z',ink,.5);
    line('#855b35',.7,-11,-18,-26,-32);
    rosette(g,-11,-17,4);
  } else if(cul==='north'){
    fill(null,'M-3 -26 Q-9 -21 -9 -9 M-1 -26 Q6 -20 6 -10','#43363399',1.2);
    line(gleam,.75,14,-9,16,4);
  }
  g.restore();
}

export function drawHead(g,L) {
  if(typeof document==='undefined')return face(g,L);
  let cv=faces.get(L);
  if(!cv){
    cv=document.createElement('canvas');
    cv.width=320; cv.height=360;
    const c=cv.getContext('2d');
    c.scale(5,5); c.translate(32,36);
    face(c,L); faces.set(L,cv);
  }
  g.drawImage(cv,-32,-36,64,72);
}

// Knuckles curl across the weapon. In wrestling the palm opens into a
// hooking gesture, oriented with the wrist instead of a phantom shaft.
export function grasp(g,L,[ex,ey,x,y],angle,near){
  const bare=L.weapon==='wrestle';
  g.save();g.translate(x,y);
  g.rotate(bare?Math.atan2(y-ey,x-ex):Math.PI/2-angle);
  const {fill,line}=brush(g);
  const skin=tone(L.skin,near?0:-.12), shade=tone(L.skin,-.43);
  const flesh=ramp(g,-4,-4,3,4,shade,skin,tone(L.skin,.2),shade);
  if(bare){
    fill(flesh,'M-5 -4 Q-1 -4 5 -5 L10 -4 Q11 -3 9 -2 L6 -2 Q10 1 7 5 Q1 4 -4 4Z',shade,.48);
    fill(skin,'M-3 -2 Q3 -10 7 -8 Q9 -7 7 -6 L2 -2',shade,.5);
    for(let i=0;i<3;i++)line(shade,.46,4,i*1.6-2,8,i*1.6-1);
  } else {
    fill(flesh,'M-5 3 Q-7 -4 -3 -5 L4 -5 Q7 -2 4 4 Q0 6 -5 3',shade,.6);
    for(let i=-4;i<=3;i+=2.25)line('#683321a3',.5,i,-3.4,i+.4,.4,i-.3,2);
    fill(skin,'M-5 2 Q-5 -1 -3 -1 Q3 0 3 2 Q2 3 -1 2 L-3 4Z',shade,.5);
  }
  g.restore();
}
