// Near-camera party miniatures. Sketch in thousandths of a map unit, +X forward.
// Lofted sections keep limb contacts explicit without separate Three objects.
import { hexToLinear as L, mulColor as tone, mixColor } from './meshBuilder.js';

const leather=L('#5f3925'), umber=L('#302321'), bronze=L('#d99b43'), gold=L('#f3c776'),
  ivory=L('#efdbb0'), iron=L('#59636a'), steel=L('#b2bdc2'), walnut=L('#8c5532'),
  charcoal=L('#221e21'), scarlet=L('#a13324'), jade=L('#277069');
export const hides=['#703e28','#482d24','#a87646','#cdb99c','#383038','#895037'].map(v=>L(v));
export const skins=['#cf8d5c','#b77951','#e5b48a','#906041'].map(v=>L(v));
const gear={
  north:[iron,walnut], west:[steel,scarlet], empire:[bronze,scarlet], highland:[iron,ivory],
  forest:[jade,leather], steppe:[leather,bronze], desert:[ivory,jade]
};
const sides=[-1,1];
const TAU=Math.PI*2;
const rings=new Map();
function angles(n){
  if(!rings.has(n))rings.set(n,Array.from({length:n},(_,i)=>[Math.cos(i*TAU/n),Math.sin(i*TAU/n)]));
  return rings.get(n);
}

// Each section is [height, forward offset, depth radius, width radius, lateral offset].
// The optional per-section colour gives a cut edge to layered hems and collars.
function loft(b,col,profile,n=6,covered=false) {
  const ring=angles(n);
  let prev,point=false;
  for(const [y,x,a,w,z=0,tint] of profile){
    const row=ring.map(([u,v])=>[x+u*a,y,z+v*w]);
    if(prev){
      b.setColor(tint||col);
      for(let i=0;i<n;i++){
        const j=(i+1)%n;
        if(point)b.tri(prev[0],row[i],row[j]);
        else if(!a)b.tri(prev[j],prev[i],row[0]);
        else b.quad(prev[j],prev[i],row[i],row[j]);
      }
    }else if(a&&y<0){
      b.setColor(col);
      for(let i=1;i<n-1;i++)b.tri(row[0],row[i],row[i+1]);
    }
    prev=row;
    point=!a;
  }
  if(!point&&!covered)for(let i=1;i<n-1;i++)b.tri(prev[0],prev[i+1],prev[i]);
}
function beam(b,col,a,p,r,t=r,n=5,cap=true){
  const x=p[0]-a[0],y=p[1]-a[1],z=p[2]-a[2];
  b.push().translate(...a).rotateY(-Math.atan2(z,x)).rotateZ(-Math.atan2(Math.hypot(x,z),y));
  b.setColor(col).cylinder(0,0,0,r,t,Math.hypot(x,y,z),n,cap,false);
  b.pop();
}
function jewel(b,col,x,y,z,w,h=w,d=w){ b.setColor(col).blob(x,y,z,w,h,d,0); }

function face(b,rng,culture,dye,skin,civil,leader){
  const [metal,trim]=gear[culture]||gear.west;
  const cloth=civil||culture==='desert'||culture==='forest';
  const hat=cloth?(civil?dye:metal):leader?steel:metal;
  const beard=rng.pick([umber,leather,charcoal]);
  loft(b,skin,[[-52,0,29,30],[-25,6,39,36],[1,6,51,44],[39,0,47,45]],8,true);
  loft(b,beard,[[-40,-19,20,29],[5,-21,31,47],[34,-11,42,45]],6,true);
  if(!civil||rng.chance(.35)){
    loft(b,beard,[[-51,31,5,8],[-25,25,28,33],[-12,24,30,34]],6);
  }
  jewel(b,tone(skin,1.13),53,-2,0,13,11,9);
  for(const d of sides)jewel(b,umber,47,8,d*20,5,4,6);
  const point=cloth?62:culture==='north'?73:culture==='steppe'?103:91;
  const brim=culture==='west'&&!civil?71:56;
  const fur=culture==='highland'&&!civil;
  loft(b,hat,[[15,0,brim-2,brim-8],[22,0,brim,brim-4,0,leader?gold:trim],
    [fur?45:34,0,fur?64:58,fur?58:52,0,fur?walnut:hat],
    [fur?67:50,-6,45,41],[point,-13,0,0]],8);
  if (cloth) {
    loft(b,ivory,[[18,0,54,49],[27,1,60,53],[32,-2,53,48]],8);
    if(culture==='desert'&&!civil){
      loft(b,ivory,[[-87,-63,15,44],[-77,-65,12,47,0,trim],[27,-41,16,37]],6,true);
    }else beam(b,trim,[-37,30,0],[-67,-51,10],18,11);
  }else{
    for(const d of sides)beam(b,iron,[6,21,d*42],[11,-23,d*40],14,8,4);
    if(leader||culture==='empire')beam(b,leader?dye:trim,[-11,point-6,0],[-78,point+15,0],8,16);
  }
}

// Shared shoulder, hand and head stations. The wrist and the object it carries
// use the same coordinates, including when a rider leans forward to the reins.
function jacket(b,rng,dye,opts,mount,phase){
  const {civil,ragged,leader,culture,robed,drum,banner,kind}=opts;
  const skin=rng.pick(skins), trim=leader?gold:(gear[culture]||gear.west)[1];
  const coat=ragged?leather:dye, front=mount?21:4;
  const soldier=!civil&&!robed;
  const mail=soldier&&!ragged&&(leader||rng.chance(.55));
  loft(b,coat,[[robed?-154:-28,0,robed?81:65,robed?93:83],[robed?-137:-15,0,robed?78:61,robed?91:81,0,trim],
    [55,0,49,63],[68,0,53,67,0,umber],[130,front,62,86,0,mail?iron:coat],
    [165,front,49,78],[179,front,36,39,0,trim],[195,front,28,30,0,leather]],8,true);
  jewel(b,bronze,54,64,0,8,12,16);
  if(leader||robed||culture==='north'){
    loft(b,tone(coat,robed ? .73:.79),[[3,-88,12,103],[12,-85,12,101,0,trim],[139,-43,15,86],[172,-20,16,55]],6);
  }
  if(kind==='hunter'||(mount&&(culture==='forest'||culture==='steppe'))){
    // Hunched recurved stave and a leather quiver slung across the back.
    beam(b,leather,[-89,31,-66],[-77,174,80],27,33);
    for(const dz of [-10,11])beam(b,ivory,[-77,154,62+dz],[-74,219,120+dz],4,7,4);
    const stave=[[-91,12,-137],[-132,31,-115],[-108,117,0],[-130,188,111],[-99,214,128]];
    for(let i=1;i<stave.length;i++)beam(b,walnut,stave[i-1],stave[i],8,7,4,false);
    beam(b,ivory,stave[0],stave[4],2,2,3,false);
  }else if(kind==='villager'||kind==='fugitive'){
    beam(b,walnut,[-92,68,-55],[-92,68,55],53,48,7);
    beam(b,ivory,[-82,116,-68],[-82,116,68],28,23,6);
    for(const d of sides)beam(b,leather,[-84,141,d*42],[-139,66,d*42],7);
  }
  b.push().translate(front,207,0);face(b,rng,culture,coat,skin,civil||robed,leader);b.pop();
  for(const d of sides){
    const shoulder=[front,138,78*d],elbow=[mount?34:9,70,100*d];
    const holdPole=banner&&d===-1;
    // Carry the shield or spear with its hand. Keep a planted staff, drum
    // and reins anchored; an empty hand swings further than a loaded one.
    const swing = mount || drum || holdPole || (robed && d>0) ? 0 : d*(soldier ? .32 : 1);
    b.setAnim(0,phase,0,swing);
    const hand=holdPole?[55,110,-122]:mount?[121,102,67*d]:drum?[109,91,61*d]:
      d>0&&(!civil||robed)?[91,91,117]:[51,29,107*d];
    beam(b,coat,shoulder,elbow,35,25,5,false);
    if(mail)beam(b,leader?bronze:steel,shoulder,[front+4,114,d*87],38,34,6);
    beam(b,soldier?leather:coat,elbow,hand,25,18,5,false);
    jewel(b,skin,...hand,23,22,20);
    if(robed&&d>0){
      beam(b,walnut,[91,-188,117],[91,leader?508:391,117],10,8);
      jewel(b,bronze,91,330,117,22,32,22);
      if(leader){
        const a=[91,491,117],p=[91,375,117],q=[-136,444,117];
        b.setColor(ivory);b.tri(a,p,q);b.tri(a,q,p);
      }
    }else if(d>0&&soldier&&!mount){
      const spear=!ragged||rng.chance(.45);
      const end=spear?455:255;
      beam(b,walnut,[62,spear?-133:-9,117],[122,end,117],8,6);
      if(spear)jewel(b,steel,122,end+20,117,15,53,10);
      else beam(b,iron,[109,end-19,117],[167,end-11,117],16,33,4);
    }else if(d<0&&soldier&&!mount&&!banner){
      b.push().translate(50,67,-119).rotateX(-Math.PI/2);
      if(culture==='west'||culture==='empire')b.scale(.85,1,1.29);
      loft(b,bronze,[[-17,0,0,0],[-16,0,81,81,0,walnut],[-15,0,94,94],
        [8,0,91,91],[12,0,80,80],[15,0,34,34,0,ragged?walnut:dye],[34,0,0,0,0,iron]],10);
      for(const k of sides){
        const v=k*32;
        b.setColor(umber).quad([-51,-18,v-6],[51,-18,v-6],[51,-18,v+6],[-51,-18,v+6]);
      }
      for(let i=0;i<6;i++)jewel(b,gold,58*Math.cos(i*TAU/6),15,58*Math.sin(i*TAU/6),6);
      b.pop();
    }else if(mount&&!holdPole){
      beam(b,walnut,hand,[350,-9,d*43],4,3,4,false);
    }
  }
  b.setAnim(0,phase,0,0);
  if(robed){
    jewel(b,leather,-98,110,0,44,67,68);
    beam(b,ivory,[-96,149,-70],[-96,149,70],23,22,6);
  }
  if(drum){
    b.setColor(scarlet).cylinder(119,-27,0,78,78,103,10,true,true);
    b.setColor(ivory).cylinder(119,76,0,80,80,9,10);
    for(let i=0;i<8;i++){
      const a=i*TAU/8;
      beam(b,bronze,[119+79*Math.cos(a),-26,79*Math.sin(a)],[119+79*Math.cos(a+.45),76,79*Math.sin(a+.45)],4);
    }
  }
}

export function footman(b,rng,dye,x,z,phase,opts){
  b.push().translate(x,0,z).scale(.001).setRect(null);
  for(const d of sides){
    const u=14*d;
    b.setAnim(0,phase,.2,d);
    loft(b,tone(dye,.46),[[52,u,25,23,44*d],[107,u+9,32,27,43*d],[218,0,38,35,42*d]],5,true);
    loft(b,leather,[[0,u+11,47,27,44*d],[15,u+14,48,26,44*d,umber],[38,u,27,25,44*d],[91,u,32,28,44*d],[101,u,34,30,44*d,walnut]],6);
  }
  b.setAnim(0,phase,0,0).translate(0,199,0);
  jacket(b,rng,dye,opts,false,phase);
  b.pop();
}


// Curved fetlocks and hocks, a sloping muzzle and visible harness distinguish
// cart oxen from mounts even at the 40–70 pixels of a normal hilltop view.
function beast(b,coat,ox,phase){
  const mane=tone(coat,.38), pale=tone(coat,1.4);
  b.setAnim(0,phase,0,0);
  b.push().translate(0,295,0).rotateZ(-Math.PI/2);
  loft(b,coat,[[-213,0,0,0],[-182,1,73,67],[-113,-9,92,90],[1,0,84,84],[130,-7,101,96],[177,-5,80,78],[202,7,13,16]],8);
  b.pop();
  for(const d of sides){
    for(const fore of sides){
      const f=fore>0, z=d*51, knee=(f?148:-163)+d*fore*7,foot=(f?138:-135)+d*fore*17;
      b.setAnim(0,phase,fore*(ox ? .14 : .24),d*fore);
      loft(b,coat,[[0,foot+3,33,23,z],[23,foot,30,22,z,charcoal],
        [42,foot-6,19,16,z,ox?coat:ivory],[123,knee,18,16,z],[137,knee+2,23,19,z],
        [f?231:198,f?157:-125,34,28,z],[292,f?140:-134,60,44,d*49]],5,true);
    }
  }
  b.setAnim(0,phase,0,0);
  loft(b,mane,[[119,-244,3,3],[169,-228,27,22],[266,-207,16,21],[330,-181,26,19]],5);
  b.push();
  if(ox)b.translate(0,68,0).scale(1,.76,1.12);
  loft(b,coat,[[250,120,59,63],[343,157,85,73],[453,219,59,48],[503,247,44,40],[512,246,14,13]],7);
  loft(b,mane,[[313,37,14,22],[392,122,35,20],[481,183,26,17],[511,214,29,16],[533,237,8,6]],5);
  loft(b,coat,[[372,353,23,29],[389,347,43,40,0,mane],[414,337,39,34,0,pale],
    [448,291,56,43],[495,264,55,46],[518,262,30,33],[520,253,0,0]],7);
  for(const d of sides){
    const z=d*43;
    beam(b,leather,[341,391,z],[273,502,z],6,6,4,false);
    jewel(b,bronze,337,390,z,10);
    jewel(b,charcoal,298,467,z,9,7,5);
    jewel(b,mane,371,405,29*d,8);
    if(ox){
      beam(b,ivory,[255,495,z],[241,534,101*d],18,10);
      beam(b,ivory,[241,534,101*d],[261,566,128*d],10,0);
    }else{
      beam(b,coat,[247,505,d*25],[230,565,z],18,0);
    }
  }
  beam(b,ox?walnut:bronze,[364,421,-33],[364,421,33],6,6);
  b.pop();
}

export function rider(b,rng,dye,x,z,phase,opts){
  b.push().translate(x,0,z).scale(.001).setRect(null);
  beast(b,rng.pick(hides),false,phase);
  const rug=opts.caparison?dye:walnut;
  loft(b,rug,[[223,-19,94,91],[243,-18,101,100,0,bronze],[345,-21,116,103],[388,-25,92,70],[397,-26,65,39]],8);
  for(const d of sides){
    for(let i=0;i<3;i++)jewel(b,ivory,-83+i*32,266,97*d,9,15,7);
    beam(b,tone(dye,.55),[-19,397,48*d],[57,330,111*d],38,35,5,false);
    beam(b,leather,[57,330,111*d],[9,229,120*d],33,21,5,false);
    beam(b,umber,[4,226,118*d],[63,226,122*d],22,15,6);
    beam(b,bronze,[28,212,103*d],[28,212,151*d],7,7,4,false);
    beam(b,bronze,[28,212,148*d],[45,300,136*d],4,4,4,false);
    beam(b,walnut,[-125,363,97*d],[-91,282,101*d],35,33,6);
  }
  b.translate(-13,399,0);
  jacket(b,rng,dye,opts,true,phase);
  b.pop();
}

function wheel(b,x,z){
  b.push().translate(x,105,z).setHub(0,0,0).setAnim(0,-1,0,2);
  const ring=angles(12);
  for(let i=0;i<12;i++){
    const [u,v]=ring[i],[a,d]=ring[(i+1)%12];
    const point=(s,r,h)=>[s*r[0],s*r[1],h];
    const A=[u,v],B=[a,d];
    for(const k of sides){
      b.setColor(walnut);
      const p=point(103,A,k*12),q=point(103,B,k*12),r=point(83,B,k*12),s=point(83,A,k*12);
      if(k>0)b.quad(p,q,r,s);else b.quad(s,r,q,p);
    }
    b.setColor(charcoal).quad(point(103,A,-12),point(103,B,-12),point(103,B,12),point(103,A,12));
    b.setColor(leather).quad(point(83,A,12),point(83,B,12),point(83,B,-12),point(83,A,-12));
    // Rotation only, so each spoke keeps the rim's common animation centre.
    if(i<6)b.push().rotateZ(i*TAU/12).setColor(leather).cylinder(0,-90,0,7,7,180,4,false).pop();
  }
  b.push().rotateX(Math.PI/2).setColor(bronze).cylinder(0,-22,0,21,21,44,7,true,true).pop();
  b.pop().setAnim(0,-1,0,0);
}

export function wagon(b,rng,x,z,phase,cover,cart,festive){
  b.push().translate(x,0,z).scale(.001).setRect(null).setAnim(0,-1,0,0);
  const h=cart?208:285;
  b.setColor(leather).box(0,117,0,2*h,34,301);
  for(const k of cart?[0]:sides)beam(b,umber,[k*(h-85),105,-183],[k*(h-85),105,183],15);
  for(const d of sides){
    for(let j=0;j<3;j++)b.setColor(j===1?walnut:leather).box(0,154+j*35,d*139,2*h,31,24);
    for(const k of sides)b.setColor(umber).box(k*(h-32),120,d*155,24,154,12);
    for(const k of cart?[0]:sides)wheel(b,k*(h-85),d*183);
    b.setColor(leather).box(d*(h-11),149,0,21,93,278);
  }
  if(cart){
    for(const d of sides)beam(b,d===1?ivory:bronze,[-168,269,d*68],[171,269,d*68],72,70,8);
    beam(b,ivory,[161,337,0],[-163,337,0],65,60,7);
    for(const k of sides){
      for(const d of sides)beam(b,leather,[k*97,211,d*143],[k*97,400,0],7,7,4);
    }
  }else{
    const arch=(u,i,r)=>[u,250+Math.sin(i*Math.PI/8)*r,Math.cos(i*Math.PI/8)*r];
    for(let i=0;i<8;i++){
      b.setColor(cover).quad(arch(-h,i,159),arch(h,i,159),arch(h,i+1,159),arch(-h,i+1,159));
      for(const k of [-h+10,0,h-10])beam(b,walnut,arch(k,i,162),arch(k,i+1,162),7,7,4);
      for(const d of sides){
        const p=arch(d*(h-10),i,157),q=arch(d*(h-10),i+1,157),c=[d*(h-10),246,0];
        b.setColor(tone(cover,.76));
        if(d<0)b.tri(c,p,q);else b.tri(c,q,p);
      }
    }
    for(const d of sides){
      beam(b,festive?gold:walnut,[-h,250,d*159],[h,250,d*159],8,8,5);
      if(!festive)continue;
      for(let j=0;j<7;j++){
        const u=-h+41+j*81;
        const p=[u-39,249,d*161],q=[u,185,d*169],r=[u+39,249,d*161];
        b.setColor([ivory,jade,gold][j%3]);
        if(d>0)b.tri(p,q,r);else b.tri(r,q,p);
      }
    }
  }
  const ox=h+285;
  for(const d of cart?[0]:sides){
    b.push().translate(ox,0,d*92).scale(.73,.69,.71);
    beast(b,d<0?walnut:leather,true,phase+d);
    b.pop();
  }
  b.setAnim(0,-1,0,0);
  const w=cart?118:182;
  beam(b,walnut,[ox+108,271,-w],[ox+108,271,w],17,16,6);
  for(const d of sides)beam(b,leather,[h-12,170,d*w],[ox+108,259,d*w],11,11,5);
  b.pop();
}


// The pack is deliberately lower and longer-backed than a draught animal.
export function wolf(b,rng,x,z,phase,col){
  const fur=tone(col,.53),chest=mixColor(col,ivory,.45);
  b.push().translate(x,0,z).scale(.001).setRect(null).setAnim(0,phase,0,0);
  b.push().translate(0,154,0).rotateZ(-Math.PI/2);
  loft(b,col,[[-156,0,0,0],[-119,0,52,52],[0,-6,40,43],[97,0,64,56],[138,9,12,18]],6);
  b.pop();
  beam(b,fur,[-129,171,0],[-235,72,0],27,13);
  beam(b,col,[-184,113,0],[-242,68,4],29,2);
  for(const d of sides){
    for(const i of sides){
      const f=i>0,a=f?111:-124;
      b.setAnim(0,phase,.12*i,i*d);
      loft(b,col,[[0,a+8,25,14,d*35],[17,a+3,18,12,d*35,fur],[67,f?104:-138,10,11,d*35],[100,f?107:-111,21,16,d*34],[156,f?91:-108,35,21,d*32]],5);
    }
  }
  b.setAnim(0,phase,0,0);
  loft(b,chest,[[102,99,32,29],[168,119,53,56],[217,142,49,46],[242,173,39,33]],6);
  beam(b,col,[127,221,0],[198,237,0],54,45,7);
  beam(b,chest,[177,221,0],[254,207,0],38,18,6);
  jewel(b,charcoal,254,210,0,12);
  for(const d of sides){
    beam(b,fur,[151,253,d*26],[139,316,d*43],21,0,4);
    jewel(b,bronze,202,248,d*29,6);
  }
  b.pop();
}

export function lyingMan(b,rng,x,z){
  b.push().translate(x,0,z).scale(.001).setRect(null).setAnim(0,-1,0,0);
  b.push().translate(-47,62,0).rotateZ(-Math.PI/2);
  loft(b,walnut,[[-57,0,40,54],[0,0,42,58],[16,0,43,60,0,umber],[148,0,62,86],[173,0,30,43],[189,0,26,22]],7);
  b.pop();
  const skin=rng.pick(skins);
  for(const d of sides){
    const knee=[-163,d<0?90:44,d*46];
    beam(b,leather,[-72,56,32*d],knee,35,26);
    beam(b,umber,knee,[-253,27,d*58],24,21);
    beam(b,charcoal,[-258,23,d*57],[-269,79,d*53],24,16);
    beam(b,walnut,[78,64,d*64],[26,37,d*111],31,22);
    const hand=d>0?[-61,32,112]:[-18,104,-31];
    beam(b,leather,[26,37,d*111],hand,20,17);
    jewel(b,skin,...hand,24,16,17);
  }
  b.push().translate(179,78,0).rotateZ(-Math.PI/2).rotateY(Math.PI);
  face(b,rng,'desert',ivory,skin,true,false);
  b.pop();
  beam(b,scarlet,[55,107,-57],[19,109,58],16,16);
  beam(b,leather,[-107,57,-207],[49,57,-208],57,54,7);
  beam(b,walnut,[-230,1,218],[-240,533,213],11,9);
  b.setColor(ivory).quad([-240,434,213],[-111,414,221],[-110,499,221],[-240,514,213]);
  b.quad([-240,514,213],[-110,499,221],[-111,414,221],[-240,434,213]);
  b.pop();
}
