// Near-camera masonry, woodworking and feltwork. All dimensions are in building
// space. Details share the site's mesh and atlas. No per-window objects or RNG.
import { mulColor, mixColor, hexToLinear } from './meshBuilder.js';
import { ATLAS } from './textures.js';

const tau = Math.PI * 2;
const brass = hexToLinear('#bd914a');
const iron = hexToLinear('#353538');
const chalk = hexToLinear('#d9c69f');

// Face-local relief inset a little less than a centimetre per layer. Only
// silhouetted elements (cornice, buttress, etc.) need fully closed geometry.
function plaque(b, c, x, y, z, w, h) {
  const a = x-w/2, d = x+w/2;
  b.setRect(null).setColor(c).quad([a,y,z],[d,y,z],[d,y+h,z],[a,y+h,z]);
}
function lozenge(b, c, x, y, z, w, h) {
  b.setRect(null).setColor(c).quad([x-w,y,z],[x,y-h,z],[x+w,y,z],[x,y+h,z]);
}
function beam(b, c, x0,y0,x1,y1,z,w) {
  const f = w*.5/Math.hypot(x1-x0,y1-y0), dx = (y1-y0)*f, dy = (x0-x1)*f;
  b.setRect(null).setColor(c).quad([x0+dx,y0+dy,z],[x1+dx,y1+dy,z],[x1-dx,y1-dy,z],[x0-dx,y0-dy,z]);
}
function faces(b, count, radius, fn) {
  for (let i=0; i<count; i++) {
    b.push().rotateY(i*tau/count).translate(0,0,radius);
    fn(i);
    b.pop();
  }
}

function light(b, P, x, y, z, w, h, shutters) {
  const trim = mulColor(P.wood,.68);
  plaque(b,trim,x,y-.022,z+.008,w+.05,h+.045);
  b.setAnim(1);
  plaque(b,P.window,x,y,z+.016,w,h);
  b.setAnim();
  plaque(b,trim,x,y,z+.023,.019,h);
  plaque(b,mixColor(P.stone,chalk,.5),x,y-.035,z+.023,w+.08,.035);
  if (shutters) for (const s of [-1,1]) {
    plaque(b,shutters,x+s*(w*.71+.03),y,z+.016,w*.4,h);
    plaque(b,trim,x+s*(w*.71+.03),y+h*.72,z+.022,w*.4,.017);
  }
}

function portal(b, P, x,y,z,w,h) {
  const c = mulColor(P.wood,.78);
  plaque(b,P.dark,x,y,z+.01,w*1.16,h*1.04);
  b.setRect(ATLAS.wood).setColor(c).box(x,y,z+.014,w,h,.044,2);
  plaque(b,P.dark,x,y,z+.042,w*.035,h);
  for (const f of [.24,.76]) plaque(b,iron,x,y+h*f,z+.045,w,.04*h);
  b.setRect(ATLAS.timber).setColor(P.wood).box(x,y+h,z+.028,w*1.42,h*.12,.095);
  lozenge(b,brass,x+w*.13,y+h*.5,z+.05,w*.067,h*.045);
}

export function frontage(b, P, S, w,h,d, {shape,loft}) {
  const flat = S.house==='flat', z = d*.5, wx = Math.min(.16,w*.17);
  const wy = h*.4, wh = Math.min(h*.32,.22);
  if (!P.craft) {
    b.setRect(null).setColor(P.window).setAnim(1);
    for (const s of [-1,1]) plaque(b,P.window,s*w*.284,wy,z+.01,wx,wh);
    b.setAnim();
    if (!loft) b.setRect(ATLAS.wood).setColor(mulColor(P.wood,.7)).box(0,0,z+.01,.24,Math.min(.42,h*.7),.04,2);
    return;
  }
  const dye = mixColor(P.wood,P.accent[shape%P.accent.length],.48);
  if (!loft) portal(b,P,0,0,z,Math.min(.245,w*.31),Math.min(.43,h*.69));
  else {
    // Floor joists cantilever from the narrower stone ground floor.
    b.setRect(ATLAS.wood).setColor(P.wood);
    for (const s of [-1,1]) b.box(s*w*.34,-.095,0,.069,.089,d+.105);
    b.push().translate(0,-.53,0).rotateY(Math.PI);
    light(b,P,0,.158,d*.46,.102,.165);
    b.pop();
    if (w>.88 && shape%3!==1) {
      // Oriel gallery over the stone shopfront, with rail and joist ends.
      b.setRect(ATLAS.wood).setColor(P.wood).box(0,-.049,z+.091,w*.91,.065,.239);
      b.box(0,.182,z+.192,w*.89,.038,.051);
      for (let i=-3;i<=3;i++) plaque(b,P.wood,i*w*.138,.005,z+.19,.033,.187);
      b.setRect(ATLAS.cloth).setColor(dye).box(.108,.068,z+.223,.193,.159,.012);
      plaque(b,chalk,.108,.085,z+.235,.193,.023);
    }
  }
  for (const s of [-1,1]) {
    light(b,P,s*w*.294,wy,z,wx,wh, w>1 && h>.58 && shape%3 ? dye : null);
    b.push().rotateY(s*Math.PI*.5);
    light(b,P,0,wy,w*.5,wx,wh);
    b.pop();
  }
  b.push().rotateY(Math.PI);
  if (shape%3===1 && w>1.1) for (const s of [-1,1]) light(b,P,s*w*.26,wy,z,wx,wh);
  else light(b,P,0,wy,z,wx,wh);
  b.pop();
  if (flat) {
    b.setRect(ATLAS.mud).setColor(mulColor(P.mud,.84)).box(0,h-.088,0,w+.043,.074,d+.043);
    for (const s of [-1,1]) b.setRect(ATLAS.wood).setColor(P.wood).box(s*w*.35,h-.116,0,.07,.07,d+.19);
  } else if (S.house==='hip') {
    // Raised terracotta tiles on the four diagonal hips.
    const rise=d*.38, ridge=Math.max(0,(w-d)/2);
    for (const s of [-1,1]) for (const t of [-1,1]) {
      const a=[s*(w*.5+.14),h+.009,t*(d*.5+.14)], p=[s*ridge,h+rise+.017,0];
      b.setRect(null).setColor(mulColor(P.roofs.tile[3],1.09));
      const u=[a[0]-s*.072,a[1],a[2]], v=[a[0],a[1],a[2]-t*.072];
      if (s*t>0) b.tri(u,a,p).tri(a,v,p);
      else b.tri(v,a,p).tri(a,u,p);
    }
    if (ridge>.025) b.setRect(ATLAS.tile).setColor(P.roofs.tile[3]).box(0,h+rise-.025,0,ridge*2+.05,.064,.096);
    b.setRect(ATLAS.timber).setColor(P.wood).box(0,h-.047,0,w+.28,.047,d+.28);
  }
}

// Close the gap between the inset triangular gable and the extended roof
// planes. Build both pitched bargeboards, a king post and the ridge timber.
export function gableArt(b,P,w,d,h,rise,over) {
  const beamColor = mulColor(P.wood,.78), span=d*.5+over, run=w*.5+over;
  const facing = mixColor(P.wood,P.plaster,.26);
  for (const s of [-1,1]) {
    b.push().rotateY(s*Math.PI/2);
    const z=w*.5+.006, y=h+rise;
    b.setRect(ATLAS.wood).setColor(facing).tri([-span,h,z],[span,h,z],[0,y,z]);
    if (P.craft) {
      for (const t of [-1,1]) {
        beam(b,beamColor,0,h,t*span*.59,h+rise*.39,z+.007,.046);
        beam(b,beamColor,t*span,h,0,y,run,.058);
      }
      plaque(b,beamColor,0,h,z+.012,.055,rise);
      plaque(b,beamColor,0,h-.035,z+.012,span*2,.072);
      lozenge(b,P.dark,0,h+rise*.52,z+.02,.071,.092);
    }
    b.pop();
  }
  if (!P.craft) return;
  b.setRect(ATLAS.wood).setColor(beamColor).box(0,h+rise-.031,0,run*2+.045,.069,.095);
  for (const s of [-1,1]) b.box(0,h-.044,s*(span-.027),run*2,.046,.057);
}

export function flue(b,P,x,y,z,h) {
  b.setRect(ATLAS.ashlar).setColor(P.stone).box(x,y,z,.138,h,.138,2);
  b.setRect(ATLAS.stone).setColor(mulColor(P.stone,.72)).box(x,y+h-.069,z,.186,.07,.186);
  b.setRect(null).setColor(P.dark).quad([x-.044,y+h+.007,z+.044],[x+.044,y+h+.007,z+.044],
    [x+.044,y+h+.007,z-.044],[x-.044,y+h+.007,z-.044]);
}

export function shade(b,P,x,y,z,w,d,dye) {
  const drop=d*.235, edge=z+d;
  for (let i=0; i<5; i++) {
    const a=x-w*.5+i*w/5, c=a+w/5;
    b.setRect(ATLAS.cloth).setColor(i%2?P.plaster:dye);
    b.quad([a,y-drop,edge],[c,y-drop,edge],[c,y,z],[a,y,z]);
    b.quad([a,y-drop,edge],[a+.01,y-drop-.048,edge],[c-.01,y-drop-.048,edge],[c,y-drop,edge]);
  }
  b.setRect(ATLAS.wood).setColor(P.wood);
  for (const s of [-1,1]) {
    b.push().translate(x+s*w*.44,y-.022,z).rotateX(.23);
    b.box(0,-.014,d*.5,.033,.029,d);
    b.pop();
  }
}

// Facet-centred bands on cylindrical buildings. MeshBuilder starts on +X.
function facets(b,n,radius,fn) {
  b.push().rotateY(Math.PI/2-Math.PI/n);
  faces(b,n,radius*Math.cos(Math.PI/n),fn);
  b.pop();
}
export function feltwork(b,P,r,h,rise,n,dye) {
  const span = 2*r*Math.sin(Math.PI/n);
  facets(b,n,r,i=>{
    const z=r*.026;
    lozenge(b,dye,0,h*.46,z,span*.18,h*.132);
    lozenge(b,chalk,0,h*.46,z+.006,span*.075,h*.06);
    if (i%2) plaque(b,P.wood,-span*.467,0,z,span*.045,h);
  });
  b.setRect(ATLAS.cloth).setColor(dye).cylinder(0,h+rise*.66,0,r*.38,r*.287,rise*.09,n,false);
  b.setRect(ATLAS.wood).setColor(P.wood).cylinder(0,h+rise*.88,0,r*.181,r*.177,rise*.154,n);
  b.setRect(null).setColor(P.dark).cylinder(0,h+rise*1.03,0,r*.128,r*.128,.007,n);
}

export function roundhouse(b,P,r,h) {
  b.setRect(ATLAS.thatch).setColor(mulColor(P.roofs.thatch[1],.84)).cylinder(0,h-.1,0,r*1.17,r*1.2,.06,9,false);
  facets(b,9,r,i=>{
    if (i===0 || i===1 || i===6) light(b,P,0,h*.32,0,.135,.18);
  });
  b.setRect(ATLAS.wood).setColor(P.wood).cylinder(0,h+r*.99,0,r*.232,r*.19,.063,9);
  portal(b,P,0,0,r-.002,.236,h*.72);
}

// Clipped lancets, staggered keystones and narrow reveals give tall stone
// elevations depth without tessellating every brick or cutting boolean holes.
function arch(b,c,x,y,z,w,h,point=.24) {
  const a=x-w/2, d=x+w/2, top=y+h, spring=top-h*point;
  plaque(b,c,x,y,z,w,spring-y);
  const p=[a,spring,z], q=[d,spring,z], apex=[x,top,z];
  b.tri(p,q,apex).tri(p,apex,[x-w*.33,spring+h*point*.66,z])
   .tri(q,[x+w*.33,spring+h*point*.66,z],apex);
}

function lancet(b,P,x,y,w,h,c) {
  arch(b,c,x,y-.04,.009,w+.10,h+.082);
  arch(b,P.dark,x,y-.01,.016,w+.026,h+.036);
  b.setAnim(1);
  arch(b,P.window,x,y,.024,w,h);
  b.setAnim();
  if (w>.14) {
    plaque(b,c,x,y,.03,.027,h*.98);
    plaque(b,c,x,y+h*.62,.031,w,.024);
  }
  plaque(b,c,x,y-.057,.033,w+.13,.05);
}

function archway(b,P,w,h,c) {
  arch(b,c,0,0,.015,w*1.46,h*1.31,.32);
  arch(b,P.dark,0,0,.024,w*1.16,h*1.17,.28);
  arch(b,mulColor(P.wood,.74),0,0,.037,w,h*1.1,.26);
  b.setRect(ATLAS.ashlar).setColor(c);
  for (const s of [-1,1]) {
    b.box(s*w*.664,-.025,.029,w*.17,h*.90,.132);
    b.box(s*w*.664,h*.846,.04,w*.239,h*.084,.196);
  }
  plaque(b,P.dark,0,0,.044,w*.033,h*1.107);
  for (const f of [.24,.69]) plaque(b,iron,0,h*f,.048,w,.05*h);
  for (const s of [-1,1]) lozenge(b,brass,s*w*.112,h*.46,.052,w*.052,h*.045);
  lozenge(b,mixColor(chalk,c,.48),0,h*1.24,.039,w*.104,h*.11);
}

function crest(b,P,y,w) {
  const h=w*1.33;
  plaque(b,mulColor(P.accent[0],.82),0,y,.022,w,h);
  b.tri([-w*.5,y,.022],[0,y-w*.38,.022],[w*.5,y,.022]);
  plaque(b,brass,0,y+h,.028,w*1.24,w*.093);
  lozenge(b,chalk,0,y+h*.52,.031,w*.36,w*.41);
  lozenge(b,P.accent[0],0,y+h*.52,.04,w*.18,w*.22);
}

export function rampart(b,P,S,c,len,base,top,h) {
  const wood=S.wall==='palisade';
  b.setRect(wood?ATLAS.wood:ATLAS.ashlar).setColor(mulColor(c,.76));
  if (wood) {
    b.box(0,top-.51,0,len,.108,.421);
    b.box(0,top-h*.74,0,len,.108,.421);
    const n=Math.ceil(len/1.8);
    for (let i=0;i<n;i++) b.box(len*((i+.5)/n-.5),base,-.17,.109,top-base-.298,.123);
  } else {
    b.box(0,top-.171,0,len,.11,.604);
    b.setColor(mixColor(c,chalk,.38)).box(0,top-.067,0,len,.07,.653);
    const n=Math.max(2,Math.round(len/1.6));
    for (let i=0;i<n;i++) {
      const x=len*((i+.5)/n-.5);
      b.push().translate(x,0,-.25).rotateY(Math.PI);
      if (i%2) {
        b.setRect(ATLAS.ashlar).setColor(mulColor(c,.88)).box(0,base,0,.316,top-base-.139,.318);
        b.setColor(c).box(0,top-.3,.046,.364,.136,.278);
      } else {
        plaque(b,P.dark,0,top-h*.48,.008,.075,.29);
        plaque(b,P.dark,0,top-h*.48+.171,.009,.165,.051);
      }
      b.pop();
    }
  }
  b.setColor(c);
}

export function bastion(b,P,S,r,h,lookout=false) {
  const c=S.wall==='mud'?P.mud:P.stone;
  if (S.tower==='woodbox') {
    faces(b,4,r*.8,()=>{
      for (const s of [-1,1]) beam(b,mulColor(P.wood,.52),-s*r*.72,.34,s*r*.72,h*.65,.013,.078);
      plaque(b,P.wood,0,h*.7,r*.012+.046,.044,.31);
      plaque(b,brass,0,h*.652,.071,.071,.068);
    });
    const rise=lookout ? .9 : r*1.2, half=lookout ? .725 : r+.05;
    const y=h+(lookout ? .45 : .4);
    b.setRect(ATLAS.wood).setColor(P.wood).box(0,y-.061,0,half*2,.063,half*2);
    faces(b,4,0,()=>{
      const apex=[0,y+.012+rise,0], mid=[0,y+.012+rise*.27,half*.73];
      b.setRect(ATLAS.timber).setColor(mulColor(P.wood,1.12));
      b.tri([-half,y+.012,half],[-half+.062,y+.012,half],apex);
      b.tri([half-.062,y+.012,half],[half,y+.012,half],apex);
      b.setRect(null).setColor(brass).tri([-.049,y+.012,half],[.049,y+.012,half],mid);
    });
  } else if (S.tower==='square') {
    b.setRect(ATLAS.ashlar).setColor(mulColor(c,.74));
    b.box(0,h-.236,0,r*1.96,.126,r*1.96).box(0,h*.48,0,r*1.9,.133,r*1.9);
    b.setColor(c).box(0,h-.12,0,r*2.075,.125,r*2.075);
    b.box(0,-.159,0,r*2,.46,r*2);
    faces(b,4,r*.9,()=>{
      for (const s of [-1,1]) {
        lancet(b,P,s*r*.37,h*.653,.113,.374,mixColor(c,chalk,.4));
        b.setRect(ATLAS.ashlar).setColor(mulColor(c,.87)).box(s*r*.72,h-.44,.041,.111,.218,.129);
      }
    });
  } else {
    // Align reveals with actual decagon facets, avoiding raised black blocks
    // along the silhouette where the old six slits crossed the vertices.
    facets(b,10,r*1.015,i=>{
      if (i%2===0) lancet(b,P,0,h*.713,.089,.373,mixColor(c,chalk,.35));
    });
    b.setRect(ATLAS.ashlar).setColor(mulColor(c,.75)).cylinder(0,h-.26,0,r,r*1.116,.21,10,false);
    b.setRect(ATLAS.timber).setColor(P.wood).cylinder(0,h+.11,0,r*1.154,r*1.214,.066,10,false);
  }
}

// Rotation is from the street looking out, so the public face lies at -Z.
export function gatehouse(b,P,S,w,h,c) {
  const wood=S.wall==='palisade', stone=mixColor(c,chalk,.34);
  const tex=wood?ATLAS.wood:ATLAS.ashlar;
  for (const s of [-1,1]) {
    const x=w*.36*s, width=w*.28, top=h+1.6;
    b.setRect(tex).setColor(mulColor(c,.74)).box(x,top-.24,0,width+.102,.128,1.224);
    b.setColor(c).box(x,top-.115,0,width+.179,.126,1.272);
    if (wood) {
      b.setRect(ATLAS.thatch).setColor(P.roofs.thatch[1]).hip(x,top,0,width+.09,1.16,.59,.138);
    } else {
      for (const a of [-1,1]) for (const t of [-1,1])
        b.box(x+a*(width*.5-.062),top,t*.492,.244,.264,.24);
    }
    b.push().translate(x,0,0);
    for (const a of [0,Math.PI]) {
      b.push().rotateY(a).translate(0,0,.55);
      lancet(b,P,0,top-.978,.164,.54,wood?P.wood:stone);
      lancet(b,P,0,h*.51,.108,.387,wood?P.wood:stone);
      b.pop();
    }
    b.pop();
  }
  b.setRect(tex).setColor(mulColor(c,.76)).box(0,h*1.4-.09,0,w*.497,.102,1.058);
  b.push().rotateY(Math.PI).translate(0,0,.45);
  archway(b,P,w*.34,h*.783,wood?P.wood:stone);
  crest(b,P,h*1.101,.269);
  b.pop();
}

export function portcullis(b,P,h) {
  b.push().translate(0,0,.6);
  crest(b,P,1.969,.389);
  for (const s of [-1,1]) {
    lancet(b,P,s*.516,h+.085,.09,.38,chalk);
    lozenge(b,brass,s*.106,.739,.09,.046,.066);
    for (const y of [.313,1.151]) for (const x of [.117,.356]) lozenge(b,brass,s*x,y,.089,.023,.027);
  }
  b.pop();
}

function hall(b,P,w,d,h,timber) {
  const c=timber?P.wood:mixColor(chalk,P.stone,.5);
  b.setRect(timber?ATLAS.logs:ATLAS.ashlar).setColor(mulColor(c,.72));
  b.box(0,h-.105,0,w+.16,.106,d+.16).box(0,-.075,0,w+.096,.234,d+.096);
  for (const s of [-1,1]) {
    b.push().rotateY(s>0?0:Math.PI).translate(0,0,d*.5);
    for (const t of [-1,1]) {
      b.setRect(timber?ATLAS.wood:ATLAS.ashlar).setColor(mulColor(c,.817)).box(t*w*.425,0,.008,.114,h-.096,.172);
      lancet(b,P,t*w*.271,h*.356,.168,h*.363,c);
    }
    if (s>0) archway(b,P,.413,h*.56,c);
    else lancet(b,P,0,h*.356,.178,h*.364,c);
    b.pop();
    b.push().rotateY(s*Math.PI/2).translate(0,0,w*.5);
    if (d>2) {
      for (const t of [-1,0,1]) lancet(b,P,t*d*.263,h*.359,.188,h*.365,c);
    } else lancet(b,P,0,h*.332,.203,h*.395,c);
    b.pop();
  }
}

export function stronghold(b,P,S) {
  const stone=mixColor(chalk,P.stone,.45);
  if (S.keep==='donjon' || S.keep==='citadel') {
    const mud=S.keep==='citadel', h=mud?3:4.2, size=mud?2.6:2.2;
    const c=mud?P.mud:stone;
    b.setRect(ATLAS.ashlar).setColor(mulColor(c,.71));
    for (const y of [h*.48,h-.288]) b.box(0,y,0,size+.114,.128,size+.114);
    b.setColor(c).box(0,h-.172,0,size+.177,.161,size+.177);
    b.setColor(mulColor(c,.78)).box(0,-.134,0,size+.266,.471,size+.266);
    faces(b,4,size/2,i=>{
      for (const s of [-1,1]) {
        const x=s*size*.411;
        b.setRect(ATLAS.ashlar).setColor(mulColor(c,.856)).box(x,0,.014,.236,h-.194,.197);
        b.setColor(c).box(x,0,.034,.293,.923,.255);
        lancet(b,P,s*size*.197,h*.641,.194,h*.174,c);
        if (i) lancet(b,P,s*size*.197,h*.247,.124,h*.13,c);
      }
      if (!i) {
        b.push().translate(0,0,.137);
        archway(b,P,.661,1.051,c);
        b.pop();
        crest(b,P,h*.68,.31);
      }
      for (let j=-2;j<=2;j++) {
        b.setRect(ATLAS.ashlar).setColor(c).box(j*size*.148,h-.473,.051,.131,.203,.155);
      }
    });
    if (mud) facets(b,12,.8,()=>lancet(b,P,0,3.075,.096,.232,stone));
  } else if (S.keep==='woodtower') {
    hall(b,P,2.8,1.6,1.1,true);
    gableArt(b,P,2.8,1.6,1.1,1.1,.2);
    b.push().translate(.9,0,.9);
    bastion(b,P,S,.625,3.4,true);
    faces(b,4,.5,()=>{
      light(b,P,0,2.38,0,.31,.428);
      b.setRect(ATLAS.timber).setColor(P.wood).box(-.461,0,0,.114,3.39,.128);
    });
    b.pop();
  } else if (S.keep==='palace') {
    hall(b,P,3.2,2.4,1.9,false);
    b.push().translate(1,0,-.5);
    b.setRect(ATLAS.ashlar).setColor(stone).box(0,3.28,0,1.27,.123,1.27);
    faces(b,4,.55,()=>lancet(b,P,0,2.807,.177,.366,stone));
    b.pop();
  } else if (S.keep==='roundkeep') {
    b.setRect(ATLAS.ashlar).setColor(mulColor(P.stone,.82));
    b.cylinder(0,-.119,0,1.431,1.293,.577,12);
    b.cylinder(0,3.438,0,1.211,1.389,.264,12,false);
    b.cylinder(0,1.84,0,1.302,1.311,.14,12);
    facets(b,12,1.259,i=>{
      lancet(b,P,0,2.476,.144,.503,stone);
      if (i%2) lancet(b,P,0,.878,.097,.38,stone);
    });
    b.push().translate(-1.6,0,.4);
    gableArt(b,P,1.6,1.1,.8,.8,.15);
    hall(b,P,1.6,1.1,.8,true);
    b.pop();
  } else feltwork(b,P,1.5,.9,1.05,14,P.accent[0]);
}

export function sanctuary(b,P,S) {
  const type=S.temple, c=mixColor(chalk,P.stone,.4);
  if (type==='greatyurt') {
    feltwork(b,P,1.1,.7,.825,12,P.accent[0]);
    portal(b,P,0,0,1.1,.36,.547);
    shade(b,P,0,.664,1.087,.61,.317,P.accent[0]);
  } else if (type==='basilica' || type==='domed') {
    const desert=type==='domed';
    b.setRect(ATLAS.ashlar).setColor(c).box(0,1.374,0,2.754,.132,2.754);
    b.setColor(mulColor(c,.811)).cylinder(0,1.849,0,1.071,1.081,.11,14);
    facets(b,14,1,i=>lancet(b,P,0,1.568,.124,.201,i%2?chalk:c));
    faces(b,4,1.3,i=>{
      for (const sign of [-1,1]) {
        lancet(b,P,sign*.863,.503,.204,.613,c);
        b.setRect(ATLAS.ashlar).setColor(c).box(sign*1.182,0,.003,.139,1.407,.16);
      }
      if (desert && i) lancet(b,P,0,.455,.254,.706,c);
      else {
        b.push().translate(0,0,desert?0:.35);
        archway(b,P,.478,.751,c);
        b.pop();
      }
    });
    if (desert) {
      b.push().translate(1.6,0,1.6);
      b.setRect(ATLAS.ashlar).setColor(c);
      b.cylinder(0,-.153,0,.437,.303,.92,8).cylinder(0,3.378,0,.259,.363,.233,8);
      b.setRect(ATLAS.copper).setColor(brass);
      for (const y of [.81,3.307,4.314]) b.cylinder(0,y,0,.293,.293,.061,8);
      facets(b,8,.262,()=>lancet(b,P,0,3.854,.068,.305,c));
      b.pop();
    }
  } else if (type==='stave') {
    for (let t=0;t<3;t++) {
      const w=2.2-.6*t;
      gableArt(b,P,w,w*.75,t+.8,.55,.18);
      b.setRect(ATLAS.wood).setColor(mulColor(P.wood,.55));
      for (const s of [-1,1]) for (const a of [-1,1]) b.box(s*w*.35,t,a*w*.35,.101,.82,.101);
      faces(b,4,w*.375,i=>{
        if (!t && !i) portal(b,P,0,0,0,.413,.608);
        else light(b,P,0,t+.41,0,.144,.246);
      });
    }
  } else {
    const west=type==='spire', onion=type==='onion', h=west?1.5:onion?1.4:1.2;
    const d=west||onion?1.4:1.2;
    gableArt(b,P,west?3:2.2,d,h,west?1:onion ? .8 : .9,.1);
    hall(b,P,west?3:2.2,d,h,onion);
    if (west || onion) {
      b.push().translate(west?-1.8:-.6,0,0);
      const w=west?1:.7, y=west?3:2.8;
      b.setRect(ATLAS.ashlar).setColor(onion?P.wood:c).box(0,y-.131,0,w+.127,.129,w+.127);
      b.box(0,y-.825,0,w+.097,.084,w+.097);
      faces(b,4,w/2,()=>{
        for (const s of [-1,1]) lancet(b,P,s*w*.17,y-.622,.119,.391,onion?P.wood:chalk);
      });
      b.pop();
    } else {
      b.push().translate(-1.3,0,0);
      b.setRect(ATLAS.ashlar).setColor(c).cylinder(0,2.451,0,.466,.518,.152,9);
      facets(b,9,.439,()=>lancet(b,P,0,1.908,.106,.338,c));
      b.pop();
    }
  }
}

export function millhouse(b,P) {
  b.setRect(ATLAS.wood).setColor(P.wood).cylinder(0,1.787,0,.436,.482,.123,8);
  b.setRect(ATLAS.ashlar).setColor(P.stone).cylinder(0,-.186,0,.642,.532,.521,8);
  b.setRect(ATLAS.wood).setColor(mulColor(P.wood,.8)).cylinder(0,1.091,0,.517,.513,.083,8);
  facets(b,8,.438,i=>{
    if (i!==0 && i!==1) light(b,P,0,1.353,0,.128,.219);
  });
  portal(b,P,0,0,.568,.251,.553);
  shade(b,P,0,.713,.489,.471,.236,P.accent[0]);
}

// Serrated, overlapping boughs break the smooth outlines of the courtyard
// trees. A branch consists of two inclined leaf blades with different values.
export function orchard(b,P,tall,seed) {
  const leaf = hexToLinear(tall?'#28553d':'#778735');
  const lit = hexToLinear(tall?'#548051':'#acb049');
  const count = tall?35:29;
  b.setRect(ATLAS.turf).setColor(mulColor(leaf,.77));
  if (tall) {
    b.lathe(0,.297,0,[[.035,0],[.16,.17],[.19,.65],[.137,1.28],[0,1.831]],7,1.3);
  } else {
    b.blob(0,.944,0,.389,.439,.364,1,seed%41);
    for (let i=0;i<4;i++) {
      b.push().rotateY(i*2.4+seed%31);
      b.setRect(ATLAS.wood).setColor(P.wood).push().translate(0,.35,0).rotateX(.544);
      b.cylinder(0,0,0,.044,.026,.563,4,false).pop();
      b.setRect(ATLAS.turf).setColor(mixColor(leaf,lit,i*.144)).blob(0,.842+i*.067,.26,.22,.238,.212,1,i+7);
      b.pop();
    }
  }
  b.setRect(ATLAS.turf);
  for (let i=0;i<count;i++) {
    const t=i/count, a=i*2.4+seed%29, width=tall ? .094 : .163;
    const y=tall ? .365+t*1.566 : .66+t*.706;
    const r=tall ? .074+.148*Math.sin((t*.87+.12)*Math.PI) : .134+.319*Math.sin((t*.89+.055)*Math.PI);
    const tip=[0,tall ? .294 : .146,r*.91], hem=[0,-.063,r+.063];
    const left=[-width,.018,r*.762], right=[width,.031,r*.757];
    b.push().translate(0,y,0).rotateY(a);
    b.setColor(mixColor(leaf,lit,t*.55)).tri(left,hem,tip);
    b.setColor(mixColor(leaf,lit,t*.21)).tri(hem,right,tip);
    if (!tall && i%4===1) {
      b.setRect(null).setColor(hexToLinear(i%3?'#be5b23':'#ca9938')).blob(0,-.039,r+.047,.042,.05,.043,0);
      b.setRect(ATLAS.turf);
    }
    b.pop();
  }
}

export function bazaar(b,P,k) {
  b.setRect(ATLAS.timber).setColor(mulColor(P.wood,.65));
  b.box(0,.179,0,.689,.058,.419);
  b.box(0,.53,-.1,.722,.058,.06);
  for (const sign of [-1,1]) {
    b.box(sign*.286,-.073,.176,.055,.269,.064);
    b.push().translate(sign*.31,.336,-.106).rotateX(.935);
    b.box(0,0,0,.031,.255,.032).pop();
  }
  const c=P.accent[(k+1)%P.accent.length];
  plaque(b,c,0,.023,.212,.449,.205);
  for (const x of [-.151,0,.151]) lozenge(b,chalk,x,.121,.217,.044,.062);
}

// These small openings repeat across two adjacent buildings. The implied
// reveals need only the front polygons, preserving the shared civic budget.
function annexLight(b,P,x,y,w,h,c){
  for(const pad of [.046,0]){
    const d=w*.5+pad, z=pad?.012:.027, t=y+h*.79;
    b.setAnim(pad?0:1);
    plaque(b,pad?c:P.window,x,y-pad,z,2*d,t-y+pad);
    b.tri([x-d,t,z],[x+d,t,z],[x,y+h+pad,z]);
  }
  b.setAnim();
  plaque(b,c,x,y,.031,.025,h*.92);
}

function annexDoor(b,P,w,h,c){
  arch(b,c,0,0,.015,w*1.46,h*1.31,.32);
  arch(b,P.dark,0,0,.024,w*1.16,h*1.17,.28);
  arch(b,mulColor(P.wood,.74),0,0,.037,w,h*1.1,.26);
  plaque(b,P.dark,0,0,.044,w*.033,h*1.107);
  for(const y of [.24,.69])plaque(b,iron,0,h*y,.048,w,.05*h);
  lozenge(b,brass,0,h*.46,.052,w*.074,h*.06);
}

export function annex(b,P,kind) {
  const c=mixColor(P.stone,chalk,.54);
  if (kind==='inn') {
    // Four wings round the courtyard, with a higher gate on the south face.
    for (const s of [-1,1]) {
      b.push().rotateY(s*Math.PI/2).translate(0,0,2.17);
      for (let i=-2;i<=2;i++) annexLight(b,P,i*.76,.586,.228,.438,c);
      plaque(b,c,0,1.194,.08,4.297,.118);
      b.pop();
      b.push().rotateY(s>0?0:Math.PI).translate(0,0,2.161);
      for (const t of [-1,1]) {
        annexLight(b,P,t*1.684,.495,.223,.502,c);
        plaque(b,c,t*1.308,0,.07,.157,1.316);
      }
      if (s>0) {
        b.push().translate(0,0,.106);
        annexDoor(b,P,.914,1.297,c);
        b.setRect(ATLAS.ashlar).setColor(c).box(0,1.782,-.415,1.76,.123,.984);
        b.pop();
      } else for (let i=-1;i<=1;i++) annexLight(b,P,i*.66,.495,.226,.502,c);
      b.pop();
    }
  } else if (kind==='water'||kind==='bridge') {
    for (const x of [-.62,.62]) for (const z of [-.62,.62]) {
      b.setRect(ATLAS.ashlar).setColor(c);
      b.cylinder(x,.28,z,.155,.087,.167,5,false).cylinder(x,1.436,z,.087,.176,.187,5,false);
    }
    b.cylinder(0,.286,0,.832,.814,.082,10,false);
    b.cylinder(0,.375,0,.244,.117,.384,7,false).cylinder(0,.753,0,.132,.324,.122,7);
    b.setRect(null).setColor(hexToLinear('#6ca1a9')).cone(0,.876,0,.273,.012,7);
  } else {
    faces(b,4,.99,i=>{
      for (const s of [-1,1]) annexLight(b,P,s*.688,.838,.217,.422,c);
      if (!i) {
        b.push().translate(0,.254,.043);
        annexDoor(b,P,.537,.972,c);
        b.pop();
      } else annexLight(b,P,0,.82,.202,.461,c);
    });
    b.setRect(ATLAS.ashlar).setColor(c).box(0,1.488,0,2.081,.123,2.081);
    b.box(0,.282,1.089,.813,.078,.249);
  }
}
