// Short-range botanical relief. All contours are baked once into shared meshes.
// Sides follow the same centreline from root to tip, including curved stems.
import { hash01 } from '../core/rng.js';
import { hexToLinear } from './meshBuilder.js';

const { sin, cos, PI } = Math;
const TAU = PI*2, gold = 2.399963;
const C = h => hexToLinear(h);
const bark=C('#5c3e2b'), barkDark=C('#402e23'), barkLit=C('#805939');
const tone = (c,v) => [c[0]*v,c[1]*v,c[2]*v];
const point = (a,r,h) => [r*cos(a),h,r*sin(a)];
const offset = (p,a,r,h) => [p[0]+cos(a)*r,p[1]+h,p[2]+sin(a)*r];
const along = (p,q,t) => [p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t];

function limb(b, start, end, r0, r1, sides=4) {
  const x=end[0]-start[0], y=end[1]-start[1], z=end[2]-start[2];
  const len=Math.hypot(x,y,z);
  b.push().translate(...start).rotateY(-Math.atan2(z,x)).rotateZ(-Math.acos(y/len));
  b.cylinder(0,-r0*.36,0,r0,r1,len+r0*.36,sides,false);
  b.pop();
}

// Rings with nonuniform radii. Shared vertices seal the bark and leaf masses.
function bands(b, rows, n, color, jitter=0, seed=0) {
  let prev;
  for (let j=0;j<rows.length;j++) {
    const [x,y,z,r,rz,tint,twist=0]=rows[j], ring=[];
    for(let i=0;i<n;i++){
      const a=TAU*i/n+twist, m=1+jitter*(hash01(i,j,seed,3)-.5);
      ring.push([x+m*r*cos(a),y+r*jitter*.47*(hash01(j,i,seed,19)-.5),z+m*rz*sin(a)]);
    }
    if(prev)for(let i=0;i<n;i++){
      const k=(i+1)%n;
      b.setColor(tone(color,tint*(1+jitter*.55*(hash01(i,j,seed,11)-.48))));
      if(!r)b.tri(prev[k],prev[i],ring[i]);
      else if(!rows[j-1][3])b.tri(prev[i],ring[i],ring[k]);
      else b.quad(prev[k],prev[i],ring[i],ring[k]);
    }
    prev=ring;
  }
}

function roots(b,r){
  for(let i=0;i<5;i++){
    b.setColor(i%2?bark:barkDark);
    const a=i*gold;
    const p=point(a,.47*r,.35-i*.03);
    const q=point(a,(2.38+sin(i)*.5)*r,-.25);
    limb(b,p,q,.52*r,.11*r,4);
  }
}

function fir(b,close) {
  b.setColor(bark).setAnim(0,-1,0,.28);
  b.cylinder(0,-.21,0,.115,.028,2.93,5,false);
  if(close)roots(b,.108);
  const pine=['#233f36','#2b513f','#355f46','#416e52','#56774d'].map(C);
  b.setAnim(1,-1,0,1);
  for(let k=0;k<5;k++){
    const y=.58+k*.46,r=.94-k*.153,n=11-k;
    for(let i=0;i<n;i++){
      const a=i*TAU/n+k*1.62,h=hash01(k,i,71);
      const R=r*(.72+h*.35);
      const origin=[0,y+.77-.032*k,0],tip=point(a,R,y-.15*h);
      const elbow=point(a,.61*R,y+.085-h*.09);
      for(const d of [-1,1]){
        const edge=point(a+d*PI/n,r*.56,y+.21);
        b.setColor(tone(pine[k],.79+.31*h+d*.065));
        if(!close){ b.tri(origin,edge,tip);continue; }
        const mid=point(a+d*.25,.77*R,y+.03-.05*h);
        b.tri(origin,edge,elbow);
        b.tri(edge,mid,elbow);
        b.tri(elbow,mid,tip);
        for(let j=0;j<3;j++){
          const q=along(origin,tip,.3+j*.19),e=along(edge,mid,.25+j*.32);
          const needle=offset(q,a+d*.68,r*(.36-j*.04),-.29+.02*j);
          b.setColor(tone(pine[k],.93+.26*hash01(k,i,d,j)));
          b.tri(q,needle,e);
        }
      }
    }
  }
}

// Low and high versions retain the same fork tips, asymmetry and crown centres.
// A second tier of smaller sprays follows the sunlit side of a larger mass.
function leaves(b,p,r,col,close,seed){
  const [x,y,z]=p;
  b.setAnim(1,-1,0,1);
  bands(b,[
    [x,y-.76*r,z,0,0,0],
    [x,y-.17*r,z,r,r*.93,.71],
    [x+.08*r,y+r*.39,z+.1*r,.82*r,.77*r,1,.18],
    [x-.09*r,y+.83*r,z,0,0,1.16]
  ],close?7:5,col,.51,seed);
  if(!close)return;
  for(let j=0;j<6;j++){
    const a=j*gold+seed,rr=r*(.33+.23*hash01(j,seed,64));
    const [u,v,w]=offset(p,a,r*(j===5 ? .45 : .72),r*(j===5 ? .58 : .36*cos(a+seed)));
    bands(b,[[u,v-.7*rr,w,0,0,0],[u,v,w,rr,rr,.77],[u,v+rr,w,0,0,1.2]],5,col,.54,seed+j);
    // Folded leaf pairs, growing from the terminal spray.
    for(let k=-1;k<=1;k++){
      const t=a+k*.84;
      const l=offset([u,v,w],t,.34*rr,.2*rr), e=offset(l,t,rr,.16*rr);
      const m=along(l,e,.52);
      b.setColor(tone(col,1.08+.31*sin(j+k)));
      b.tri(l,offset(m,t+PI/2,rr*.22,rr*.29),e);
      b.tri(l,e,offset(m,t-PI/2,rr*.31,rr*.23));
    }
  }
}

function orchard(b,close) {
  const palette=['#385c31','#5b782e','#486a35','#486736','#527835','#52793c','#63833b'].map(C);
  b.setAnim(0,-1,0,.34).setColor(bark);
  if(close){
    bands(b,[[0,-.21,0,.21,.19,1],[0,.18,0,.134,.127,.77],[.023,.79,0,.105,.105,.91],
      [-.055,1.28,0,.097,.087,1],[.06,1.88,0,.042,.042,.9]],8,bark,.27,41);
    roots(b,.14);
  } else b.cylinder(0,-.19,0,.138,.046,2.07,5,false);
  for(let i=0;i<5;i++){
    const a=i*gold,dy=hash01(i,6)*.32;
    const base=[0,.62+dy,0], elbow=point(a,.35,1.04+dy),p=point(a,.59,1.46+dy);
    b.setColor(barkDark).setAnim(0,-1,0,.38);
    if(close){
      limb(b,base,elbow,.077,.053);
      limb(b,elbow,p,.061,.026);
      limb(b,elbow,point(a+.47,.77,1.51+dy),.042,0);
    } else limb(b,base,p,.09,0,3);
    leaves(b,p,.614,palette[i],close,19+i*3);
  }
  leaves(b,[.055,2.04,.12],.89,palette[5],close,38);
  leaves(b,[-.32,2.4,-.11],.486,palette[6],close,49);
}

function palm(b,close){
  b.setAnim(0,-1,0,1);
  const shaft=[];
  const n=close?14:4;
  for(let j=0;j<=n;j++){
    const f=j/n,r=.132-.062*f;
    shaft.push([.69*f*f,3.08*f-.18*(1-f),0,r,r,.81+.18*f]);
  }
  bands(b,shaft,close?7:5,C('#80613e'),.08,7);
  if(close)for(let j=1;j<n;j++){
    const [x,y,z,r]=shaft[j];
    bands(b,[[x-.01,y-.072,z,r*.99,r*.99,1],[x,y,z,r*1.26,r*1.26,.91],
      [x+.01,y+.044,z,r,r,1.39]],6,barkLit,.07,j);
  }
  b.setAnim(1,-1,0,1);
  const base=[.69,3.07,0];
  for(let i=0;i<(close?12:9);i++){
    const a=i*gold,R=1.45-.086*(i%4),h=(i%3)*.37-.64;
    const col=C(['#416331','#567731','#698836'][i%3]);
    b.setColor(col);
    const mid=offset(base,a,.44*R,.28+h*.42), end=offset(base,a,R,h);
    if(close){
      let prev=base;
      for(let j=1;j<=6;j++){
        const t=j/6, next=offset(base,a,t*R,.33*sin(t*PI)+h*t);
        const w=.09+.24*sin(t*PI);
        for(const d of [-1,1]){
          const side=a+d*1.08;
          const edge=offset(prev,side,w,-.13);
          b.setColor(tone(col,1+.10*d));
          b.tri(prev,next,edge);
          b.tri(next,edge,offset(next,side,w*.82,-.16));
          b.setColor(tone(col,1.16));
          b.tri(prev,next,offset(next,side,w*1.22,-.22));
        }
        prev=next;
      }
    }else{
      for(const d of [-1,1]){
        const edge=offset(mid,a+d*PI*.5,.217,-.16);
        b.tri(base,mid,edge);b.tri(mid,edge,end);
      }
    }
  }
}

function bush(b,close){
  const cols=['#4b6a30','#587a38','#58803d'].map(C);
  leaves(b,[0,.28,0],.48,cols[0],close,23);
  leaves(b,[.35,.23,.19],.326,cols[1],close,8);
  leaves(b,[-.29,.19,.2],.315,cols[2],close,41);
}

function snag(b,close) {
  const knots=[[0,-.18,0],[.05,.73,0],[-.07,1.42,.09],[.04,1.94,0],[.13,2.27,-.04]];
  b.setAnim(0,-1,0,.37);
  if(close)roots(b,.123);
  for(let i=0;i<4;i++){
    b.setColor(i%2?bark:barkDark);
    limb(b,knots[i],knots[i+1],.135-.03*i,i===3?0:.11-.03*i,close?7:4);
  }
  for(let i=0;i<4;i++){
    const a=i*gold, origin=along(knots[1],knots[2],i*.33);
    const fork=offset(origin,a,.38,.23), tip=offset(fork,a+.37,.27,.39);
    limb(b,origin,fork,.066,.042,4);
    limb(b,fork,tip,.049,0);
    if(close){
      b.setColor(barkLit);
      limb(b,fork,offset(fork,a-.51,.36,.23),.035,0);
      limb(b,along(fork,tip,.53),offset(fork,a+.75,.15,.46),.021,0);
    }
  }
}

function cactus(b,close){
  const green=C('#628048');
  b.setAnim(0,-1,0,.08);
  function stem(x,y,h,r){
    const base=[x,y,0,r,r,.79],tip=[x,y+h,0,0,0,1.19];
    const neck=[x,y+h-r*.64,0,r*.88,r*.88,1];
    const heel=[x,y-.62*r,0,0,0,1];
    const rows=close?[heel,base,[x,y+.52*h,0,r,r,1],neck,[x,y+h-.23*r,0,.6*r,.6*r,1.11],tip]:[base,neck,tip];
    bands(b,rows,close?11:5,green,.07,7);
    if(close && x<=0){
      const bud=[x,y+h-.014,0];
      for(let j=0;j<6;j++){
        const a=j*TAU/6;
        b.setColor(C(j%2?'#d0793c':'#b95632'));
        const p=offset(bud,a,.056,.085);
        b.tri(bud,offset(p,a-PI/2,.035,-.025),p);
        b.tri(bud,p,offset(p,a+PI/2,.035,-.025));
      }
    }
    if(close)for(let j=0;j<7;j++){
      const a=j*TAU/7,p=[x,y,0];
      b.setColor(C('#bfb25f'));
      limb(b,offset(p,a,r*.96,0),offset(p,a,r*.82,h-.6*r),.011,.006,3);
      for(let k=1;k<5;k++){
        const t=offset(p,a,r,h*.18*k);
        b.tri(t,offset(t,a,.039,.025),offset(t,a,.002,.016));
      }
    }
  }
  stem(0,-.17,1.39,.155);
  for(const d of [-1,1]){
    const y=d<0 ? .68 : .45;
    b.setColor(green);
    limb(b,[.08*d,y,0],[.326*d,y+.056,0],.084,.073,close?7:4);
    stem(.322*d,y-.011,d<0 ? .36 : .53,.082);
  }
}

function reeds(b,close){
  b.setAnim(1,-1,0,1);
  for(let i=0;i<(close?16:6);i++){
    const a=i*gold,h=.32+.44*hash01(8,i,4),r=.09+.03*(i%5);
    b.setColor(C(i%2?'#6a7a3a':'#89904b'));
    const p=point(a,r,-.08),q=point(a,r*1.8,h);
    const side=offset(p,a+PI/2,.064,0);
    if(!close)b.tri(p,side,q);
    else{
      const mid=offset(along(p,q,.54),a,-.041,.082);
      const m=offset(mid,a+PI/2,.052,-.016);
      b.quad(p,side,m,mid);b.tri(mid,m,q);
    }
  }
  for(let i=0;i<(close?3:1);i++){
    const h=.84+.17*i,a=2.4*i;
    const p=point(a,.039,-.04),q=point(a,.108,h-.148);
    b.setColor(C('#758039'));
    limb(b,p,q,.021,.012,3);
    b.setColor(C('#764828'));
    limb(b,q,offset(q,a,.014,.148),.033,.026,3);
  }
}

function outcrop(b,close){
  b.setAnim(0,-1,0,0);
  for(let i=0;i<2;i++){
    const x=.47*i,z=.19*i,r=i ? .295 : .58,y=i ? 0 : .085;
    const rows=[[x,y-.57*r,z,r*.89,r*.79,.65],[x,y+.18*r,z,r,r*.79,.64],
      [x-.15*r,y+.62*r,z-.055*r,r*.71,r*.57,1.03],[x-.25*r,y+.74*r,z+.1*r,0,0,1.16]];
    if(close)rows.splice(2,0,[x-.05*r,y+.28*r,z,r*.89,r*.71,.81],[x-.08*r,y+.36*r,z,r*.83,r*.71,1.04]);
    bands(b,rows,close?8:4,C(i?'#7d7569':'#867d71'),.34,i*18);
  }
  if(close){
    // Broken shelves intersect the main mass so that, on a grade, even
    // the small projecting chips bear on stone rather than hover in air.
    for(let j=0;j<5;j++){
      const [x,,z]=point(j*gold,.41,0),r=.11+.16*hash01(j,12,1);
      const h=.09+.08*sin(j);
      bands(b,[[x,-.22,z,r,r,.64],[x,h,z,.95*r,.86*r,.86],
        [x-.13*r,h+.49*r,z,.74*r,.65*r,1],[x-.31*r,h+.56*r,z,0,0,1.15]],
        5,C(j%2?'#847d74':'#756e60'),.41,j+3);
    }
  }
}

export const floraModels=[fir,orchard,palm,bush,snag,cactus,reeds,outcrop];
