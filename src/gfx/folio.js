// Drawing vocabulary for the frontispieces. A folio is 1600 × 900 ink units.
// Only fixed contours are cached. Moving points never enter the path table.
export const {sin,cos,PI} = Math;
export const TAU = PI*2, ink = '#162329', gold = '#e7ae61';
const paths = new Map();
export function brush(c) {
  function fill(color,d,edge,w=1) {
    let p = paths.get(d);
    if (!p) { p = new Path2D(d); paths.set(d,p); }
    if(color) { c.fillStyle=color; c.fill(p); }
    if(edge) { c.strokeStyle=edge; c.lineWidth=w; c.stroke(p); }
  }
  function line(color,w,...v) {
    c.beginPath(); c.moveTo(v[0],v[1]);
    for(let i=2;i<v.length;i+=2)c.lineTo(v[i],v[i+1]);
    c.strokeStyle=color; c.lineWidth=w; c.stroke();
  }
  function poly(color,...v) {
    c.beginPath(); c.moveTo(v[0],v[1]);
    for(let i=2;i<v.length;i+=2)c.lineTo(v[i],v[i+1]);
    c.closePath(); c.fillStyle=color; c.fill();
  }
  function dot(color,x,y,w,h=w,angle=0) {
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,angle,0,TAU);c.fill();
  }
  function box(color,x,y,w,h) { c.fillStyle=color; c.fillRect(x,y,w,h); }
  function at(x,y,s,draw,angle=0,flip=1) {
    c.save();c.translate(x,y);c.rotate(angle);c.scale(s*flip,s);draw();c.restore();
  }
  function grad(y,b,...colors) {
    const g=c.createLinearGradient(0,y,0,b);
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
    return g;
  }
  function glow(x,y,r,color,opacity=1) {
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color); g.addColorStop(1,color.slice(0,7)+'00');
    c.save(); c.globalAlpha*=opacity; box(g,x-r,y-r,r*2,r*2); c.restore();
  }
  function star(x,y,r,col) {
    const pts=[];
    for(let i=0;i<16;i++){
      const a=i*PI/8, d=i%2?r*.57:r;
      pts.push(x+d*cos(a),y+d*sin(a));
    }
    poly(col,...pts);
  }
  c.lineJoin='round';c.lineCap='round';
  return {c,fill,line,poly,dot,box,at,grad,glow,star};
}

export function fir(b,x,y,h,col,snow=false) {
  b.poly(col,x-h*.016,y,x,y-h,x+h*.023,y);
  for(let j=0;j<10;j++) {
    const k=j/12,jitter=h>180?sin(j*4.7+x):0;
    const w=(.019+.166*k)*h*(1+jitter*.17), v=y-h+h*k+jitter*.013*h;
    b.poly(col,x,v,x-w*.48,v+h*.114,x-w,v+h*.159,x-w*.43,v+h*.145,
      x-w*.6,v+h*.17,x,v+h*.142,x+w*.87,v+h*.159,x+w*.52,v+h*.11);
    if(h>180 && j>0){
      for(const side of [1,-1]){
        const sway=.054*sin(j*14+x*.46);
        for(let q=0;q<5;q++){
          const d=.31+q*.145, a=x+side*w*d, t=v+h*(.06+d*(.079+sway*.3));
          b.poly(col,a,t,a-side*w*.15,t+h*.044,a+side*w*.17,t+h*(.042+sway*.17),a+side*w*.1,t+h*.021,a+side*w*.28,t+h*.034);
          if(snow)b.line('#c5d7db83',1.5,a,t+h*.014,a+side*w*.22,t+h*.035);
        }
        const row=v+h*.108;
        for(let q=0;q<7;q++){
          const d=.18+q*.108, a=x+side*w*d;
          const e=row+h*(d*.069-.02+.007*sin(q*14+j*3)), len=h*(.014+.013*cos(q*16+j*17+x));
          b.poly(col,a-side*len,e-len*1.2,a+side*len*1.7,e+len,a,e+len*.6);
          if(q%2===0)b.line(snow?'#f4f1d887':'#b196624b',1.15,a-side*len,e-len*1.6,a+side*len*1.6,e+.65*len);
        }
        b.line(snow?'#809aaa62':'#7f765349',h*.002,x,v+h*.043,x+side*w*.54,v+h*.111,x+side*w*.92,v+h*.141);
      }
    }
    if(snow && j>0) {
      const q=Math.sin(x*9+j*6.7)*.09;
      b.poly('#c2ced075',x,v+h*.046,x-w*(.88+q),v+h*.15,x-w*.31,v+h*.132,x,v+h*.108,x+w*.69,v+h*.14);
      b.poly('#ffefcf8c',x,v+h*.05,x+w*.69,v+h*.14,x+w*.25,v+h*.112);
      if(h>200) b.line('#93b1bc52',1.4,x-w*.39,v+h*.118,x-w*.82,v+h*.152);
    }
  }
}

// Break long roof-like slopes into eroded shoulders. Keep both endpoints
// and use the coordinates as a phase so details do not perturb the RNG.
export function crags(points) {
  const out=points.slice(0,2);
  for(let i=2;i<points.length;i+=2){
    const x=points[i-2], y=points[i-1], dx=points[i]-x, dy=points[i+1]-y;
    const steps=Math.ceil(Math.hypot(dx,dy)/5.5);
    for(let j=1;j<steps;j++){
      const t=j/steps,phase=x*3.28+y*.32;
      const bend=sin(t*PI)*(.46*sin(j*.43+phase)+.26*sin(j*1.06)+.27*sin(j*8.99+phase));
      const r=Math.min(12,steps*.66)*bend;
      out.push(x+t*dx+r*.75,y+t*dy-r);
    }
    out.push(points[i],points[i+1]);
  }
  return out;
}

// Sunlit spurs branch into finer clefts down the face of the mountain.
// Called inside the clipped silhouette of the current massif.
export function strata(b,x,y,w,h,snow) {
  const {poly,line}=b;
  for(let i=-8;i<=8;i++){
    const drift=w*i*.093, offset=Math.abs(i)*.066+.12*sin(i*8+x*.36);
    const a=x+drift*offset, z=y+h*offset;
    const u=x+drift, v=y+h*(.94+.13*sin(i*6.93));
    const x1=a+(u-a)*.36+9*sin(i*6.3+y), y1=z+(v-z)*.39;
    const x2=a+(u-a)*.53+7*cos(i*1.13+x), y2=z+(v-z)*.62;
    const side=i<0?-1:1;
    poly(snow?'#3039542b':'#261e3421',a,z,x1,y1,x2,y2,u,v,x2+side*11,y2-3,x1+side*6,y1-8);
    line(snow?'#fff7da55':'#ffcd9046',1.35,...crags([a,z,x1,y1,x2,y2,u,v]));
    for(let j=0;j<7;j++){
      const q=.18+j*.094, start=x1+(u-x1)*q+cos(i*12+j*7)*8;
      const top=y1+(v-y1)*q,tail=9+10*sin(i*6.79+j*5);
      poly(j%3?'#231b3321':'#fff1c25e',start,top,start+side*tail*.41,top+tail,start+side*7,top+3);
    }
  }
  if(snow) {
    for(let i=-10;i<=10;i++){
      const u=x+w*i*.039,v=y+h*(.15+.32*Math.abs(i*.1)+.06*sin(i*6.92+x));
      poly('#fff8e24d',x,y+2,u,v,u-4,v+6,u+3,v+19,u-16,v+1);
    }
  }
}

// Distinct climate and hour for each miniature, with the light kept on
// the illustrated side of the page.
const skies = {
  caravan:['#486e77','#e2a36f','#ffe7a6','#af7c5e',1007,273,75],
  camp:['#0f202e','#214053','#b18978','#342f38',1207,183,53],
  vigil:['#282831','#9b5140','#ffbc71','#453036',1038,316,94],
  heir:['#4f8385','#f4c88f','#ffe9b0','#b67550',1240,218,69],
  strait:['#253f56','#bb7070','#ffbf74','#683c38',1034,377,74],
  pass:['#446378','#d4c6b0','#ffdbab','#516271',1294,219,69],
  song:['#162739','#416178','#ca9175','#3f4348',976,226,59],
  cranes:['#517f80','#f1b890','#ffe39d','#916357',1166,320,104],
  forge:['#233944','#98543b','#ffc16a','#432d32',998,399,57],
};
export function heavens(b,id,rng) {
  const [top,mid,end,rock,x,y,r]=skies[id];
  const night=id==='song'||id==='camp', snow=id==='pass';
  const {box,dot,grad,line,poly,c,glow}=b, rand=(a,z)=>rng.float(a,z);
  box(grad(0,550,top,mid,end),0,0,1600,900);
  if(night)for(let i=0;i<470;i++){
    const a=rand(460,1600),v=rand(0,365);
    dot(rng.pick(['#ffdaa957','#fff6d586','#e5eeeab0']),a,v,rand(.3,1.45));
    if(i%29===0)b.star(a,v,3,'#ffe7b9bb');
  }
  glow(x,y,r*5,night?'#f2e8cc':'#ffcc69',night?.28:.63);
  for(let i=0;i<72;i++) {
    const a=TAU*i/72,d=r*(i%6?1.32:2.35);
    line(night?'#ffebc02b':'#fff1bf50',i%6?.9:1.7,x+cos(a)*r*1.17,y+sin(a)*r*1.17,x+cos(a)*d,y+sin(a)*d);
  }
  for(const scale of [1.11,1.16,1.48]) {
    c.strokeStyle='#fff4c672';c.lineWidth=.9;c.beginPath();c.arc(x,y,r*scale,0,TAU);c.stroke();
  }
  dot(night?'#ffefca':'#fff4be',x,y,r);
  if(id==='song')dot('#465567',x+14,y-9,r*.92);
  for(let i=0;i<65;i++){
    const a=rand(380,1650),v=rand(22,474),w=rand(40,209);
    const col=night?'#e9c1a10a':id==='vigil'?'#723b3618':'#fff2cd1c';
    for(let j=0;j<16;j++){
      const u=rand(-1,1);
      dot(col,a+w*u,v+rand(-12,12)*(1-u*u),w*rand(.1,.47),rand(.4,6));
    }
  }
  // Open floodplain, a smoky battlefield and the low hills of the coast
  // leave much more sky than the steep mountain passes.
  if(!['pass','heir','caravan'].includes(id)) {
    if(id==='vigil'||id==='forge')for(let i=0;i<70;i++) {
      const u=rand(520,1610),v=rand(90,424);
      glow(u,v,rand(39,171),'#271c29',.05+.17*Math.min(1,Math.abs(x-u)/214));
    }
    for(let k=0;k<4;k++){
      const ridge=[0,650], level=(id==='cranes'?458:367)+k*42;
      const wave=(id==='cranes'?25:63)*(1-.13*k);
      for(let a=0;a<=1610;a+=5){
        const h=level+wave*(sin(a*.008+k)+.3*cos(a*.027+k))+.08*wave*sin(a*.07+k);
        ridge.push(a,h+rand(-2,2));
        if(night && k>1 && rng.chance(.78))fir(b,a,h+9,rand(18,68),k===2?'#39404c':'#293442');
      }
      poly(night?['#686071','#515163','#39404c','#293442'][k]:[rock,'#765254','#604652','#3b3944'][k],...ridge,1610,650);
      c.save(); c.clip();
      for(let j=0;j<160;j++){
        const a=690+j*6+sin(j*9)*13;
        const z=level+wave*(sin(a*.008+k)+.3*cos(a*.027+k));
        const run=28+32*sin(j*8+k);
        poly(j%2?'#f8c59114':'#1c1b311d',a,z-4,a+run,z+49,a+run+18,z+62,a+run*.3,z+34);
      }
      c.restore();
      box(grad(level-wave,level+51,end+'00',end+(night?'38':'a9')),0,level-wave,1600,250);
    }
    return;
  }
  for(let k=0;k<3;k++) {
    const y0=405+k*67, broad=snow?155:74;
    const col=[rock,night?'#343647':snow?'#657480':'#795c56',night?'#1f303d':snow?'#364d5b':'#494349'][k];
    for(let a=20;a<1920;) {
      const w=rand(124,311),h=rand(.55,1.85)*broad;
      const v=y0-h+Math.max(0,1-Math.abs(x-a)/275)*broad*.9;
      const f=a>x?1:-1;
      const ridge=[a-w,y0+95,a-w*.62,v+h*.61,a-w*.33,v+h*.46,a-w*.28,v+h*.23,a-w*.23,v+h*.27,a,v,
        a+w*.17,v+h*.25,a+w*.27,v+h*.31,a+w*.4,v+h*.57,a+w*.48,v+h*.54,a+w,y0+95];
      poly(col,...crags(ridge));
      c.save();c.clip();
      const fold=[a-f*w,v-2,a,v];
      for(let i=1;i<=27;i++)fold.push(a+f*(w*i/67+rand(-8,8)+10*sin(i*.83+a)),v+(y0+110-v)*i/27);
      poly(snow?grad(v,y0+81,'#fff5e2','#c5c7c4','#89969e'):night?'#c195822e':'#ffb97855',...fold,a-f*w,y0+110);
      for(let i=0;i<66;i++){
        const u=rand(-w*.66,w*.66),z=v+rand(10,h+65);
        poly('#291f3316',a+u,z,a+u+Math.sign(u)*rand(10,77),z+rand(38,108),a+u+rand(-8,8),z+19);
      }
      if(snow)poly('#fff1d6a0',a-w*.45,v,a+w*.64,v,a+w*.48,v+h*.55,a+19,v+22,a+33,v+h*.41,a-9,v+17,a-w*.36,v+h*.59);
      if(a+w>500 && a-w<1600){
        strata(b,a,v,w,y0+95-v,snow);
        if(snow)for(let j=0;j<28;j++){
          const q=.12+j*.028,z=v+q*(y0+80-v),u=a+f*(q*.39*w+13*sin(j*1.86));
          const l=11+9*cos(j*7.5);
          poly('#4655664d',u,z,u+f*6,z-3,u+f*l,z+l*1.6,u+f*3,z+11);
          poly('#ffefd467',u,z,u+f*6,z-4,u+f*l,z+l*.89,u+f*4,z+3);
        }
      }
      c.restore(); a+=w*rand(.5,.96);
    }
    box(grad(y0-102,y0+67,end+'00',end+(night?'35':'8b')),0,y0-102,1600,232);
  }
  box(grad(566,900,rock,ink),0,566,1600,334);
}

export function town(b,rng,x,y,s,col='#554049',edge='#ce8855') {
  const {box,poly,dot,line,at}=b;
  at(x,y,s,()=>{
    poly(col,-345,18,-188,-70,-49,-97,214,-38,290,-45,380,21,380,125,-360,125);
    for(let i=0;i<135;i++){
      const a=rng.float(-328,318),v=-98+Math.abs(a)*.31+rng.float(-20,72),w=rng.float(12,33);
      box(col,a,v,w,78);box(edge,a,v,w*.18,34);
      poly('#653b37',a-2,v,a+w*.45,v-w*.54,a+w+3,v);
      for(let j=0;j<3;j++)box(rng.chance(.3)?'#ffd284':'#231f2e',a+5+j*w*.23,v+5,2,4);
    }
    for(const a of [-158,-76,53,173]){
      const h=a===53?224:172;
      box(col,a-7,-h,14,h+20);box(edge,a-7,-h,2,h-30);
      for(let i=0;i<13;i++)box('#181b263b',a-7,-h+5+i*9,14,1);
      box('#1d1c2d44',a+3,-h,4,h-58);
      line(edge,1,a,-h-32,a-8,-h);
      for(let j=0;j<2;j++)box(col,a-11,-h+19+j*57,22,7);
      for(let j=0;j<2;j++){
        line(edge,1.6,a-11,-h+19+j*57,a+10,-h+19+j*57);
        for(let k=-1;k<=1;k++)box('#f4c98988',a+5*k,-h+11+j*57,2,5);
      }
      poly(col,a-9,-h,a,-h-33,a+9,-h);dot(gold,a,-h-33,2);
    }
    for(const [a,v,r] of [[-14,-113,53],[130,-68,31],[-112,-68,33]]) {
      dot(edge,a,v,r);dot(col,a+4,v+1,r-1);
      for(let j=-3;j<=3;j++){
        const x=a+r*j*.24;
        b.c.beginPath();b.c.moveTo(a,v-r);
        b.c.quadraticCurveTo(x,v-r*.65,x,v-4);
        b.c.strokeStyle='#f3b8705e';b.c.lineWidth=1.35;b.c.stroke();
      }
      box(col,a-r-4,v-6,r*2+8,86);
      box(edge,a-r-4,v-6,r*2+8,2);
      line(gold,2,a,v-r,a,v-r-17);
      for(let j=-3;j<4;j++)box('#e8a353',a+j*r*.24,v+3,3,9);
    }
    box(col,-365,-22,750,80);
    for(let j=0;j<5;j++)for(let u=-361;u<362;u+=19)box((u+j)%3?'#ffe1ae0e':'#1a1e2533',u+j%2*9,-17+8*j,17,7);
    box(edge,-365,-21,750,1.4);
    box('#1f243246',-365,-19,750,3);
    for(let j=0;j<6;j++) {
      const u=-284+105*j;
      for(let i=0;i<5;i++){
        const a=u+8*i, v=-42-11*sin(i*.8+j*9.2);
        box('#46343b',a,v,8,19);box(edge,a,v,1,15);
        poly('#793a34',a-2,v,a+3,v-6,a+10,v);
        box('#ffd5928f',a+3,v+3,2,4);
      }
    }
    for(let j=-350;j<355;j+=12)box(col,j,-29,7,9);
    for(let j=-345;j<355;j+=81) {
      box(col,j,-47,32,99);box(edge,j,-47,4,70);
      box('#1a172840',j+22,-44,10,64);box(edge,j,-47,32,2);
      for(let i=0;i<3;i++)box('#251d29',j+7+i*8,-36,2.7,6);
      for(let i=0;i<6;i++)box('#1a172844',j,-23+i*7,32,1.1);
      for(let q=0;q<4;q++)box(col,j+q*9,-52,6,8);
    }
    for(const [r,color] of [[32,edge],[30,col],[26,edge]]){dot(color,16,4,r);box(color,16-r,4,2*r,35);}
    for(let i=0;i<13;i++)line('#211c28a6',1.5,16+24*cos(i*PI/12),4-24*sin(i*PI/12),16+32*cos(i*PI/12),4-32*sin(i*PI/12));
    dot('#251f29',16,4,23);box('#251f29',-7,4,46,36);
  });
}

export function birds(b,t,x,y,n,s=1,col='#463638') {
  for(let i=0;i<n;i++) {
    const a=i*13.18, phase=t*(2.6+i%3*.24)+a;
    const u=x+sin(t*.052+i*.13)*169+i*11-n*12, v=y+cos(t*.16+a)*19+sin(i*6.73)*33;
    const r=s*(3+i%5);
    b.line(col,r*.2,u-r,v+sin(phase)*r*.65,u-r*.44,v-r*.21,u,v,u+r*.49,v-r*.23,u+r,v+sin(phase)*r*.61);
  }
}

export function banner(b,t,x,y,s,col='#902d28') {
  const {poly,star,line,at}=b;
  at(x,y,s,()=>{
    const edge=(u)=>u*(sin(7*u-2*t)*4+cos(1.3*t-9*u)*2);
    for(let j=0;j<31;j++){
      const u=j/31, v=(j+1)/31;
      const notch=z=>Math.max(0,(z-.69)*40);
      for(const side of [-1,1]){
        const p=[u*86,edge(u)+13+side*13,v*86+.9,edge(v)+13+side*13,
          v*86+.9,edge(v)+13+side*(notch(v)-.5),u*86,edge(u)+13+side*(notch(u)-.5)];
        poly(col,...p);
        poly('rgba(255,184,99,'+(.09+.085*sin(7*u-2*t))+')',...p);
      }
    }
    line('#ffcf7866',1,0,2,18,edge(.21)+2,38,edge(.44)+2,58,edge(.67)+2);
    star(16,13+edge(.19),8,'#efb262');
    b.dot(col,16,13+edge(.19),3);
  });
}

// Fixed phase offsets rather than frame-by-frame random draws.
export function flecks(b,t,kind,x,y,w,h,n) {
  const snow=kind==='snow', ember=kind==='fire', leaves=kind==='leaf';
  for(let i=1;i<=n;i++) {
    const speed=(ember?.17:snow?.051:.036)*(1+.51*sin(i*41));
    const q=(i*.618034+t*speed)%1, a=i*11.3, scale=1.3+.76*cos(a);
    const u=x+w*sin(i*53.5)*(ember?.1+q:1)+sin(t*.91+a)*(ember?9:22)+q*(snow?73:0);
    const v=y+h*(ember?1-q:q);
    b.c.globalAlpha=Math.min(1,5*q,6*(1-q))*(snow?.71:ember?.94:.62);
    b.dot(ember?'#ffcc70':leaves?'#eb994c':snow?'#f8ecda':'#ffd882',u,v,
      scale*(leaves?4:1),scale*(leaves?1.42:.85),t+a);
  }
  b.c.globalAlpha=1;
}
