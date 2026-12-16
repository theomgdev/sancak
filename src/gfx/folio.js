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
    const k=j/12, w=(.019+.166*k)*h, v=y-h+h*k;
    b.poly(col,x,v,x-w*.48,v+h*.114,x-w,v+h*.159,x-w*.43,v+h*.145,
      x-w*.6,v+h*.17,x,v+h*.142,x+w*.87,v+h*.159,x+w*.52,v+h*.11);
    if(snow && j>0) {
      const q=Math.sin(x*9+j*6.7)*.09;
      b.poly('#c2ced075',x,v+h*.046,x-w*(.88+q),v+h*.15,x-w*.31,v+h*.132,x,v+h*.108,x+w*.69,v+h*.14);
      b.poly('#ffefcf8c',x,v+h*.05,x+w*.69,v+h*.14,x+w*.25,v+h*.112);
      if(h>200) b.line('#93b1bc52',1.4,x-w*.39,v+h*.118,x-w*.82,v+h*.152);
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
      poly(col,...ridge);
      c.save();c.clip();
      const fold=[a-f*w,v-2,a,v];
      for(let i=1;i<=27;i++)fold.push(a+f*(w*i/67+rand(-18,18)),v+(y0+110-v)*i/27);
      poly(snow?'#d9d4c9':night?'#c195822e':'#ffb97855',...fold,a-f*w,y0+110);
      for(let i=0;i<66;i++){
        const u=rand(-w*.66,w*.66),z=v+rand(10,h+65);
        poly('#291f3316',a+u,z,a+u+Math.sign(u)*rand(10,77),z+rand(38,108),a+u+rand(-8,8),z+19);
      }
      if(snow)poly('#fff1d6cc',a-w*.45,v,a+w*.64,v,a+w*.48,v+h*.55,a+19,v+22,a+33,v+h*.41,a-9,v+17,a-w*.36,v+h*.59);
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
      for(let j=0;j<2;j++)box(col,a-11,-h+19+j*57,22,7);
      poly(col,a-9,-h,a,-h-33,a+9,-h);dot(gold,a,-h-33,2);
    }
    for(const [a,v,r] of [[-14,-113,53],[130,-68,31],[-112,-68,33]]) {
      dot(edge,a,v,r);dot(col,a+4,v+1,r-1);
      box(col,a-r-4,v-6,r*2+8,86);
      line(gold,2,a,v-r,a,v-r-17);
      for(let j=-3;j<4;j++)box('#e8a353',a+j*r*.24,v+3,3,9);
    }
    box(col,-365,-22,750,80);
    for(let j=-350;j<355;j+=12)box(col,j,-29,7,9);
    for(let j=-345;j<355;j+=81) {
      box(col,j,-47,32,99);box(edge,j,-47,4,70);
      for(let q=0;q<4;q++)box(col,j+q*9,-52,6,8);
    }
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
