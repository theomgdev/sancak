// Small works on the campaign map. Everything is baked into the site's one mesh.
// Angles are local to the site. P.craft adds the joinery visible at the near lens.
import { hexToLinear as L, mulColor as tone } from './meshBuilder.js';
import { ATLAS as T } from './textures.js';

const TAU = 2*Math.PI, sides = [-1,1];
const iron=L('#443b33'), flax=L('#c59f67'), bronze=L('#be8948'), soot=L('#251e18');

export function beam(b, [x,y,z], [u,v,w], width, depth=width) {
  const dx=u-x, dy=v-y, dz=w-z, run=Math.hypot(dx,dz), len=Math.hypot(run,dy);
  b.push().translate(x,y,z).rotateY(-Math.atan2(dz,dx)).rotateZ(Math.atan2(dy,run));
  b.box(len/2,-width/2,0,len,width,depth,1.6);
  b.pop();
}

export function well(b,P,x,z,gy,below) {
  b.push().translate(x,gy,z);
  b.setRect(T.stone).setColor(L('#b29a7e'));
  b.cylinder(0,-below,0,.44,.38,below+.3,10,false);
  b.setRect(null).setColor(L('#285156')).cylinder(0,.19,0,.37,.37,.02,10);
  b.setColor(iron).cylinder(0,.2,0,.31,.32,.15,10,false);
  for(let i=0;i<10;i++){
    b.push().rotateY(i*TAU/10);
    b.setRect(T.plaster).setColor(L(i%3?'#d1bb9c':'#bba486')).box(0,.295,.36,.232,.104,.128,3);
    b.pop();
  }
  b.setRect(T.wood).setColor(P.wood);
  for(const s of sides){
    b.box(.42*s,-.09,0,.078,1.15,.08);
    if(P.craft) for(const t of sides)beam(b,[.42*s,.76,0],[.42*s,1,t*.31],.044);
  }
  b.push().translate(0,.7,0).rotateZ(-Math.PI/2);
  b.cylinder(0,-.48,0,.047,.047,1.04,7,true,true,3);
  if(P.craft){
    b.setRect(null).setColor(flax).cylinder(0,-.14,0,.072,.072,.25,9);
    b.setColor(iron).box(.062,.54,0,.18,.028,.042);
    b.setColor(P.wood).cylinder(.14,.54,0,.026,.026,.105,6);
  }
  b.pop();
  b.setColor(flax).box(0,.43,.056,.017,.26,.017);
  b.setRect(T.wood).setColor(P.wood).box(0,.974,0,1.04,.07,.09);
  b.cylinder(0,.316,.054,.072,.096,.14,8,false);
  b.setRect(null).setColor(iron).cylinder(0,.414,.054,.097,.098,.022,8);
  b.setRect(T.tile).setColor(L('#984934')).gable(0,.99,0,1.08,.87,.294,.035,1.8);
  b.setRect(T.wood).setColor(tone(P.wood,.8));
  for(const s of sides)b.box(0,.956,s*.47,1.16,.054,.067);
  b.box(0,1.26,0,1.18,.05,.055);
  b.pop();
}

export function haystack(b,P,x,z,gy) {
  b.setRect(T.thatch).setColor(L('#ccaa60'));
  b.lathe(x,gy,z,[[.32,-.11],[.29,.22],[.215,.28],[.265,.29],[.13,.48],[0,.54]],8,3);
  if(P.craft){
    b.setRect(null).setColor(L('#83592f')).cylinder(x,gy+.227,z,.289,.26,.028,8,false);
    b.setColor(P.wood).cylinder(x,gy+.43,z,.031,.025,.177,5);
  }
}

// Split front, contrasting woven hem, ridge poles and tensioned guy ropes.
// +Z is the door. Slope allowance keeps the skirt below the ground.
export function tent(b,P,x,z,gy,r,color,ang=0,ridge=false) {
  // Pegs and hem must fit inside the footprint tested against river banks.
  const half = ridge ? r*.59 : r*.839;
  b.push().translate(x,gy,z).rotateY(ang-Math.PI/2).scale(half,r,half);
  const h=ridge?1.19:1.55;
  const edge=(i,t)=>ridge ? [i*t,h*(1-t),1] : [Math.sin(i*TAU/10)*t,h*(1-t),Math.cos(i*TAU/10)*t];
  b.setRect(T.cloth);
  if(ridge){
    for(const s of sides){
      b.setColor(tone(color,s<0?.85:1.06));
      b.quad([0,h,-s],[0,h,s],[s*1.22,-.26,s],[s*1.22,-.26,-s]);
      b.tri([0,h,1],[(s<0?-1.22:.46),-.26,1],[(s<0?-.46:1.22),-.26,1]);
    }
    b.setColor(color).tri([0,h,-1],[1.22,-.26,-1],[-1.22,-.26,-1]);
  }else{
    for(let i=0;i<10;i++){
      if(i===0||i===9)continue;
      b.setColor(tone(color,i%2?.94:1.07));
      b.tri(edge(0,0),edge(i,.55),edge(i+1,.55));
      b.quad(edge(i,.55),edge(i,1.16),edge(i+1,1.16),edge(i+1,.55));
    }
    for(const s of sides){
      const a=edge(s,1.16), v=[s*.36,-.248,1.1];
      b.setColor(color).tri(edge(0,0),s<0?a:v,s<0?v:a);
    }
  }
  b.setColor(soot).tri([0,h,ridge?.97:0],[-.51,-.24,1],[.51,-.24,1]);
  b.setRect(T.wood).setColor(P.wood);
  for(const v of ridge?[-1,1]:[0])b.cylinder(0,-.17,v,.041,.033,h+.36,6);
  if(P.craft){
    b.setRect(null).setColor(flax);
    if(!ridge){
      for(let j=1;j<9;j++){
        const a=.732,c=.786;
        b.push().translate(0,.009,0);
        b.setColor(tone(color,.54)).quad(edge(j,a),edge(j,c),edge(j+1,c),edge(j+1,a));
        b.pop();
        b.setColor(flax);
        // A narrow embroidered border follows the seams just above the skirt.
        beam(b,edge(j,c),edge(j+1,c),.019);
        if(j%2===0)beam(b,edge(j,.12),edge(j,.98),.016);
      }
    }
    for(const s of sides){
      beam(b,[0,h,ridge?1:0],[s*(ridge?.46:.36),-.22,ridge?1:1.1],.036);
      for(const t of sides){
        const start=ridge?[s*.58,h*.42,t]:edge(s*(t>0?2:3),.55);
        const end=[s*(ridge?1.25:1.065),.12,t*(ridge?1:.43)];
        b.setColor(flax);
        beam(b,start,end,.018);
        b.setColor(P.wood).cylinder(end[0],-.23,end[2],.038,.03,.39,5);
      }
    }
    b.setColor(bronze).lathe(0,h+.12,ridge?1:0,[[.046,0],[.079,.066],[0,.19]],6);
  }
  b.pop();
  return gy+(h+.31)*r;
}

// Earth packed against wicker hurdles. Elongated, banked shoulders bury
// the ends where adjacent sections of the siege line meet.
export function earthwork(b,P,x,z,y,angle,variant){
  b.push().translate(x,y,z).rotateY(angle);
  b.setRect(T.mud).setColor(L('#917044'));
  b.push().scale(.39,1,1.05);
  b.lathe(0,0,0,[[1,-.42],[1,.026],[.77,.201],[.38,.298],[0,.31]],8,1.6);
  b.pop();
  if(P.craft){
    for(let i=0;i<3;i++){
      const z=(i-1)*.57;
      b.setRect(T.thatch).setColor(L(i===variant%3?'#a27447':'#835d39'));
      b.cylinder(.208,-.12,z,.268,.247,.516,8,true,false,2);
      for(let k=0;k<6;k++){
        const a=k*TAU/6;
        b.setRect(T.wood).setColor(P.wood);
        b.cylinder(.208+.249*Math.cos(a),-.083,z+.249*Math.sin(a),.025,.022,.54,4);
      }
      b.setRect(T.mud).setColor(P.earth).cylinder(.208,.393,z,.2,.138,.041,8);
    }
    b.setRect(T.wood).setColor(P.wood);
    for(const t of sides)beam(b,[0,.022,.41*t],[-.51,.69,.42*t],.069);
  }
  b.pop();
}

export function campfire(b,P,x,z,gy,out) {
  b.push().translate(x,gy,z);
  b.setRect(T.mud).setColor(soot).cylinder(0,-.18,0,.46,.37,.21,11);
  for(let k=0;k<9;k++){
    const a=k*TAU/9;
    b.setColor(L(k%2?'#71645a':'#938579')).blob(Math.cos(a)*.325,.036,Math.sin(a)*.325,.117,.067,.094,0,k+1);
  }
  b.setRect(null).setColor(L('#bf4614')).setAnim(2,-1,0,0).cylinder(0,.03,0,.233,.16,.036,9);
  b.setAnim(0,-1,0,0);
  for(let i=0;i<3;i++){
    b.push().rotateY(i*TAU/3+.23);
    b.setRect(T.logs).setColor(L('#4f3220'));
    beam(b,[.23,.064,0],[-.07,.24,0],.075);
    b.setColor(P.wood).push().translate(.69,.045,0).rotateX(Math.PI/2);
    b.cylinder(0,-.315,0,.09,.072,.63,7,true,true,2);
    b.pop().pop();
  }
  b.pop();
  out.fire(x,gy+.08,z,1.1);out.smoke(x,gy+.5,z);out.ember(x,gy+.2,z);
}

function chassis(b,P,length,width) {
  b.setRect(T.wood).setColor(P.wood);
  for(const s of sides){
    b.box(0,.16,s*width,length+.31,.14,.118);
    b.push().translate(s*length/2,.156,0).rotateX(Math.PI/2);
    b.cylinder(0,-width-.24,0,.062,.062,2*width+.48,7,true,true);
    for(const t of sides){
      b.setColor(iron).cylinder(0,t*width+.14*t-.05,0,.19,.19,.10,10,true,true);
      b.setColor(P.wood).cylinder(0,t*width+.14*t-.055,0,.154,.154,.11,10,true,true);
    }
    b.pop();
  }
}

export function trebuchet(b,P,x,z,gy,ang) {
  b.push().translate(x,gy,z).rotateY(ang);
  chassis(b,P,1.38,.32);
  for(const s of sides){
    const z=s*.32;
    b.box(0,.28,z,.093,1.16,.094);
    for(const t of sides)beam(b,[t*.72,.25,z],[0,1.36,z],.095);
    b.box(s*.54,.27,0,.11,.08,.72);
    b.setRect(null).setColor(iron).box(0,1.23,z,.21,.14,.132);
    b.setRect(T.wood).setColor(P.wood);
  }
  b.push().translate(0,1.35,0).rotateX(Math.PI/2);
  b.cylinder(0,-.46,0,.067,.067,.92,8,true,true);
  b.pop();
  const tip=[1.48,2.41,0], pivot=[-.63,.9,0];
  beam(b,pivot,tip,.116);
  b.setRect(T.wood).setColor(tone(P.wood,1.36)).box(-.63,.36,0,.43,.33,.42,2);
  for(const t of sides){
    b.setRect(null).setColor(iron);
    beam(b,[-.63,.375,.211*t],pivot,.037);
    b.setColor(flax);
    beam(b,tip,[1.18,.56,.082*t],.02);
  }
  b.setRect(T.felt).setColor(iron).lathe(1.18,.44,0,[[0,0],[.127,.059],[.11,.14],[0,.098]],7);
  b.pop();
}

export function siegeTower(b,P,x,z,gy,ang) {
  b.push().translate(x,gy,z).rotateY(ang);
  chassis(b,P,.87,.47);
  for(const s of sides){
    for(const t of sides)b.box(.44*t,.25,.47*s,.11,3,.11);
    for(let i=0;i<3;i++){
      const h=.31+i*.855;
      beam(b,[-.45,h,.47*s],[.45,h+.85,.47*s],.069);
      beam(b,[.45,h,.47*s],[-.45,h+.85,.47*s],.069);
    }
    b.box(.439,.36,.38*s,.128,2.64,.265);
  }
  for(let i=0;i<4;i++)b.box(0,.29+i*.855,0,1.07,.105,1.11);
  b.setRect(T.logs).setColor(L('#91593a')).box(.48,.39,0,.085,2.45,.93,1.35);
  b.setRect(T.felt).setColor(L('#84432e')).box(.535,.91,0,.027,1.68,.8);
  for(const s of sides){
    b.setRect(T.wood).setColor(P.wood).box(0,2.99,.48*s,1.07,.21,.108);
    for(const t of [-1,0,1])b.box(t*.41,3.18,.48*s,.21,.21,.09);
    b.setRect(null).setColor(flax);
    beam(b,[.45,3.24,.45*s],[1.1,3.58,.42*s],.023);
  }
  b.setRect(T.logs).setColor(P.wood);
  beam(b,[.47,2.93,0],[1.1,3.58,0],.078,.9);
  b.pop();
}

// Eight tangent frames keep each stone reveal and tile belt on its own facet.
function shrine(b,P,ground,out,rng) {
  const stone=L('#d6bd94'),tile=L('#28756e'),theta=Math.PI/8;
  const course=(y,a,c,h,col,tex=T.ashlar)=>b.setRect(tex).setColor(col).cylinder(0,y,0,a,c,h,8,true,false,1,theta);
  course(-.95,1.82,1.82,1.04,tone(stone,.75));
  course(.09,1.66,1.66,.155,stone);
  course(.245,1.52,1.52,.155,stone);
  course(.4,1.23,1.23,1.64,stone);
  course(1.79,1.23,1.32,.09,bronze);
  course(1.88,1.32,1.32,.155,tile,T.copper);
  course(2.035,1.34,1.46,.086,stone);
  course(2.121,1.47,.65,.746,tile,T.copper);
  course(2.867,.65,0,.564,tone(tile,1.2),T.copper);
  b.setRect(null).setColor(bronze).lathe(0,3.34,0,[[.11,0],[.05,.16],[.079,.21],[0,.402]],8);
  for(let i=0;i<8;i++){
    b.push().rotateY(i*theta*2);
    const door=i===0,w=door?.254:.126, foot=door?.399:.89;
    b.setRect(T.wood).setColor(door?L('#59321d'):soot);
    b.box(0,foot,1.14,2*w,1.31-foot,.042,2);
    b.tri([-w,1.31,1.161],[w,1.31,1.161],[0,1.31+w,1.161]);
    if(P.craft){
      b.setRect(T.plaster).setColor(tone(stone,1.18));
      for(const t of sides){
        const x=t*(w+.047);
        b.box(x,foot,1.17,.096,1.34-foot,.134);
        beam(b,[x,1.31,1.17],[0,1.36+w,1.17],.094,.134);
        b.box(x,1.27,1.17,.136,.061,.16);
        b.box(t*.432,.41,1.119,.068,1.38,.085);
        b.setRect(null).setColor(tile);
        beam(b,[t*.41,1.41,1.167],[0,1.75,1.167],.045);
        b.setColor(bronze).box(t*w*.49,foot,1.166,.019,1.3-foot,.019);
        b.setRect(T.plaster).setColor(tone(stone,1.18));
      }
      for(let j=-2;j<=2;j++){
        b.push().translate(j*.202,1.956,1.225).rotateZ(Math.PI/4);
        b.setRect(null).setColor(flax).box(0,-.043,0,.086,.086,.026);b.pop();
      }
      b.setColor(tone(tile,1.42));
      beam(b,[.56,2.115,1.36],[0,3.43,0],.042);
      if(door)for(const y of [.53,1.14])b.setColor(bronze).box(0,y,1.189,.48,.035,.019);
    }
    b.pop();
  }
  for(const t of sides){
    const h=rng.float(2.54,3.25);
    b.push().translate(t*1.78,ground(t*1.78,-1),-1);
    b.setRect(T.wood).setColor(P.wood).cylinder(0,-.29,0,.092,.048,.99,6);
    for(let i=0;i<(P.craft?5:1);i++){
      const y=.25+i*h*.141,w=.349-i*.048;
      b.setRect(T.turf).setColor(tone(L('#284c35'),.75+i*.144));
      b.lathe(0,y,0,[[.065,0],[w,.22],[w*.86,.59],[0,P.craft?h*.362:h]],7,1.8);
      b.rotateY(.4);
    }
    b.pop();
  }
  out.glow(0,1,1.23,.45);
  return 3.75;
}

// Voussoirs sit on a common spring line even on sloping ground.
function ruin(b,P,ground,rng) {
  const stone=L('#bda887'), h=1.65, r=.87, z=-.85;
  for(const s of sides){
    const x=s*r, g=Math.min(ground(x,z),.52);
    b.setRect(T.ashlar).setColor(stone).box(x,g-.64,z,.69,.91,.74);
    b.setRect(T.plaster).lathe(x,g+.26,z,[[.314,0],[.31,.125],[.229,.17],[.2,h-g-.52],[.27,h-g-.43]],10);
    b.setRect(T.ashlar).box(x,h-.18,z,.57,.19,.61);
  }
  const n=13;
  for(let i=0;i<n;i++){
    const key=i===6;
    const point=(j,outer,side)=> {
      const a=j*Math.PI/n, rad=outer?(key?1.24:1.116):.65;
      return [rad*Math.cos(a),h+rad*Math.sin(a),z+side*(key?.32:.26)];
    };
    b.setRect(T.plaster).setColor(tone(stone,key?1.27:rng.float(.77,1.11)));
    for(const s of sides){
      const a=s>0?i:i+1, c=s>0?i+1:i;
      b.quad(point(a,0,s),point(a,1,s),point(c,1,s),point(c,0,s));
      const outer=s>0;
      b.quad(point(a,outer,1),point(a,outer,-1),point(c,outer,-1),point(c,outer,1));
    }
    if(key)for(const j of [i,i+1])b.quad(point(j,0,-1),point(j,0,1),point(j,1,1),point(j,1,-1));
  }
  for(const s of sides){
    for(let j=0;j<4;j++){
      const x=s*1.55, z=j*.67-.86, g=ground(x,z), y=.25+rng.float(0,1.18)*(1-j/5);
      b.setRect(T.ashlar).setColor(stone).box(x,g-.45,z,.46,y+.45,.684);
      b.push().translate(x,g+y,z).rotateY(.22*j);
      b.setRect(T.mud).setColor(tone(stone,.81)).box(0,-.04,0,.5,.148,.62);
      b.pop();
    }
    if(P.craft){
      b.push().translate(s*.81,ground(s*.81,.94),.94).rotateY(.54*s);
      b.setRect(T.plaster).setColor(stone).rotateX(Math.PI/2);
      b.cylinder(0,-.45,-.125,.23,.202,.97,10,true,true);
      b.cylinder(0,-.41,-.125,.273,.273,.118,10);
      b.pop();
    }
  }
  return 2.9;
}

// Connect irregular concentric sections of the mouth to a dark, recessed
// throat. The outer talus wraps around the back rather than ending in a card.
function cavern(b,P,ground,out,rng){
  const bands=[[-.88,.56,.5,'#261f19'],[.43,.87,1.24,'#463b30'],[1.01,1.04,1.48,'#716655'],
    [.65,1.58,2.26,'#a39277'],[-.23,2.2,2.91,'#918570'],[-1.33,2.18,2.46,'#837664'],[-2.12,1.76,.02,'#635c48']];
  let last;
  const n=14;
  for(const [d,w,h,col] of bands){
    const ring=[];
    for(let i=0;i<=n;i++){
      const a=i*Math.PI/n, f=rng.float(.878,1.135);
      const p=[Math.cos(a)*w*f,(i===0||i===n)?-.94:Math.sin(a)*h*f,d+rng.float(-.142,.142)];
      ring.push(p);
      if(!i)continue;
      b.setRect(T.mud).setColor(tone(L(col),rng.float(.78,1.17)));
      if(last){
        b.tri(last[i-1],ring[i-1],p);b.tri(last[i-1],p,last[i]);
      }else b.tri([0,-.67,-1.4],ring[i-1],p);
    }
    last=ring;
  }
  b.setRect(T.mud).setColor(soot).quad([-.98,.081,.55],[.94,.081,.55],[1,.16,-1.06],[-1,.16,-1.06]);
  b.setColor(L('#594b39')).quad([-.66,.05,.92],[.76,.05,1.015],[.94,.081,.55],[-.98,.081,.55]);
  b.setColor(L('#857051')).quad([-.45,-.04,1.49],[.68,-.04,1.31],[.76,.05,1.015],[-.66,.05,.92]);
  b.setColor(L('#201c1a')).box(0,-.84,-.89,2.56,1.45,.29);
  if(P.craft){
    for(let j=0;j<11;j++){
      const a=j*.266+.26, x=Math.cos(a),y=Math.sin(a);
      b.push().translate(1.27*x,1.81*y,.86).rotateZ(a-1.57).rotateX(-.38);
      b.setRect(T.mud).setColor(L(j%3?'#81725f':'#71604d'));
      b.lathe(0,-.26,0,[[.27,0],[.299,.15],[.221,.32],[0,.58]],5);
      b.pop();
    }
    for(let j=0;j<8;j++){
      const x=(j%2?1:-1)*(.44+.058*j),z=1.07+(j%3)*.103;
      b.setColor(L('#90816c')).blob(x,ground(x,z)+.044,z,.13,.076,.158,0,j+1);
    }
  }
  if(P.craft)for(const s of sides)for(let j=0;j<6;j++){
    const x=s*rng.float(1.14,2.34), z=rng.float(-1.12,1), w=rng.float(.19,.614);
    b.push().translate(x,ground(x,z)-.33,z).rotateY(j*1.4);
    b.setRect(T.mud).setColor(L(j%3?'#847560':'#998870')).lathe(0,0,0,[[w,0],[w*.87,w+.42],[w*.47,w+.59],[0,w+.616]],5);
    b.pop();
  }
  campfire(b,P,0,1.67,ground(0,1.67),out);
  return 3.36;
}

function hideout(b,P,ground,out,rng){
  const cloth=['#94563a','#736040','#b4966b','#5a4c36'];
  campfire(b,P,0,0,ground(0,0),out);
  let top=1;
  const n=rng.int(4,6), phase=TAU/n;
  // Leave an approach to the camp. Pack provisions into the lanes between tents.
  for(let i=1;i<n;i++){
    const a=i*phase+Math.PI/2+rng.float(-.12,.12), r=rng.float(1.97,2.23);
    const x=Math.cos(a)*r,z=Math.sin(a)*r;
    top=Math.max(top,tent(b,P,x,z,ground(x,z),rng.float(.6,.79),L(rng.pick(cloth)),-a,i%2===0));
    if(!P.craft)continue;
    const u=Math.cos(a-phase/2)*1.64,v=Math.sin(a-phase/2)*1.64;
    b.push().translate(u,ground(u,v),v).rotateY(-a+.2);
    b.setRect(T.wood).setColor(P.wood).box(0,-.087,0,.428,.41,.358,2);
    for(const s of sides){
      b.setRect(null).setColor(iron).box(.147*s,-.092,0,.039,.429,.374);
      b.setRect(T.wood).setColor(flax);
      beam(b,[-.19,.01,s*.18],[.19,.303,s*.18],.044,.018);
    }
    b.pop();
  }
  return top;
}

export function landmark(b,P,kind,ground,out,rng){
  if(kind==='shrine')return shrine(b,P,ground,out,rng);
  if(kind!=='cave'&&kind!=='ruin')return hideout(b,P,ground,out,rng);
  const top=kind==='cave'?cavern(b,P,ground,out,rng):ruin(b,P,ground,rng);
  if(P.craft)for(let j=0;j<27;j++){
    const a=rng.next()*TAU,r=rng.float(1.8,2.83),x=Math.cos(a)*r,z=Math.sin(a)*r;
    if(kind==='cave'&&Math.abs(x)<1&&z>0)continue;
    const w=rng.float(.083,.257);
    b.setRect(T.mud).setColor(L(j%4?'#ac9879':'#737344')).blob(x,ground(x,z),z,w,w*.81,w*1.16,0,j+1);
  }
  return top;
}
