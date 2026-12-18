// The smith's pattern book. All profiles use local coordinates, with the hinge,
// wrist or socket as the origin. Opposite pieces share a single mirrored outline.
import { ARMOR_STYLES, CRAFT_PART_INDEX } from '../data/items.js';
import { t } from '../i18n/index.js';
import { ramp, rosette } from '../scenes/atelier.js';

const ink = '#160f0e', gleam = '#fff5d5bd', recess = '#1a0f1490';
const hide = ['#372019','#7a4228','#b57a4d'];
const brass = ['#54301b','#bc8643','#ffdfa0'];
const metals = {
  wrought_iron: ['#332e2c','#7e766b','#c1b8a5'],
  steel: ['#32383d','#889297','#e4e5db'],
  fine_steel: ['#263441','#8fa5b4','#f0f9f6'],
  hare_steel: ['#28283a','#798998','#f5f9ff']
};

// Point, quadratic or cubic segment according to the count of coordinates.
function path(c, [[x,y], ...segments]) {
  c.beginPath(); c.moveTo(x,y);
  for (const p of segments) {
    if (p.length===2) c.lineTo(...p);
    else if (p.length===4) c.quadraticCurveTo(...p);
    else c.bezierCurveTo(...p);
  }
}
function edge(c, points, color=ink, width=1) {
  path(c,points); c.lineWidth=width; c.strokeStyle=color; c.stroke();
}
function shape(c, points, fill, color=ink, width=1.35) {
  path(c,points); c.closePath(); c.fillStyle=fill; c.fill();
  if (color) { c.strokeStyle=color; c.lineWidth=width; c.stroke(); }
}
function oval(c,x,y,w,h,fill,color=ink,width=1) {
  c.beginPath(); c.ellipse(x,y,w,h,0,0,Math.PI*2);
  c.fillStyle=fill; c.fill();
  if (color) { c.strokeStyle=color; c.lineWidth=width; c.stroke(); }
}
function stud(c,x,y,r=1.65) {
  oval(c,x,y,r,r,brass[1],recess,.9);
  oval(c,x-.28*r,y-.35*r,.48*r,.38*r,brass[2],null);
}
function roll(c,x,w,[dark,mid,light],side=1) {
  const a=side<0 ? x+w : x;
  return ramp(c,a,0,a+side*w,0,dark,mid,light,mid,mid,dark,mid);
}
function bind(c,x,y,w,h,metal=hide) {
  shape(c,[[x,y],[x+w/2,y+2,x+w,y],[x+w,y+h],[x+w/2,y+h+2,x,y+h]],roll(c,x,w,metal),ink,1);
  edge(c,[[x+1,y+1],[x+w/2,y+3,x+w-1,y+1]],gleam,.75);
  if (w>20) {
    stud(c,x+4,y+h/2+.5); stud(c,x+w-4,y+h/2+.5);
    c.setLineDash([2,2]); edge(c,[[x+8,y+h-1],[x+w/2,y+h,x+w-8,y+h-1]],'#ecc689a0',.85); c.setLineDash([]);
  }
}
function pair(c, offset, painter) {
  for(const side of [-1,1]) {
    c.save(); c.translate(side*offset,0); c.scale(side,1); painter(side); c.restore();
  }
}

// Materials follow the bulge of each piece. Batch the recesses and highlights
// into two strokes to keep even the hauberk's hundreds of links inexpensive.
function tooling(c,style,x,y,w,h) {
  if (style==='mail') {
    // Opposing rows lean into one another. The dark gaps between links
    // distinguish open mail from overlapping fish scales even at 1×.
    c.fillStyle='#16121d66'; c.fillRect(x,y,w,h);
    for(const lit of [false,true]) {
      c.beginPath();
      const dx=6.45, dy=4.55;
      for(let j=0;j<h/dy+1;j++){
        const angle=j%2 ? 1.02 : -1.02;
        const ax=3.3*Math.cos(angle), ay=3.3*Math.sin(angle);
        for(let i=(j%2-1)*dx*.5;i<w+4;i+=dx){
          const u=x+i,v=y+j*dy+Math.cos(i*.069)*.8-(lit ? .4 : 0);
          c.moveTo(u-ax,v-ay);
          c.ellipse(u,v,3.3,1.9,angle,Math.PI,Math.PI*(lit ? 2.81 : 3));
        }
      }
      c.strokeStyle=lit?'#fff9dc88':'#201e2be8';
      c.lineWidth=lit ? .91 : 1.52;
      c.stroke();
    }
    return;
  }
  for(const lit of [false,true]) {
    c.save(); c.translate(x,y-(lit ? .85 : 0)); c.beginPath();
    if(style==='lamellar') {
      for(let j=0;j<h;j+=14) for(let i=-5;i<w;i+=9) {
        c.moveTo(i,j+14); c.lineTo(i,j+2); c.quadraticCurveTo(i+4.5,j-2,i+9,j+2);
        c.moveTo(i+2,j+4); c.lineTo(i+7,j+9); c.moveTo(i+7,j+4); c.lineTo(i+2,j+9);
      }
    } else if(style==='scale') {
      const dx=10.5, dy=7.7;
      for(let j=0;j<h+dy;j+=dy) for(let i=(Math.round(j/dy)%2-1)*dx*.5;i<w+dx;i+=dx) {
        c.moveTo(i-dx*.5,j);
        c.quadraticCurveTo(i-dx*.54,j+5,i,j+6.8);
        c.quadraticCurveTo(i+dx*.54,j+5,i+dx*.5,j);
        c.moveTo(i-.6,j+2); c.lineTo(i+.6,j+2);
      }
    } else if(style==='leather') {
      c.setLineDash([3,2]);
      for(let j=-h;j<w+h;j+=19) {
        c.moveTo(j,0); c.lineTo(j+h*.6,h); c.moveTo(j,0); c.lineTo(j-h*.6,h);
      }
    }
    c.strokeStyle=lit?'#fff9db63':'#140f1bb5'; c.lineWidth=lit ? .7 : 1.25; c.stroke(); c.restore();
  }
  if(style==='lamellar') for(let j=y+14;j<y+h;j+=14) {
    edge(c,[[x,j],[x+w,j]],'#502620',2.5);
    edge(c,[[x,j-.6],[x+w,j-.6]],'#b97147',.8);
  }
}
function burnish(c,[x,y,w,h],watered) {
  c.fillStyle=ramp(c,x,y,x+w*.65,y+h,'#241a2d50','#ffefc32b','#fff3d000','#130e2370','#ffbb632d');
  c.fillRect(x,y,w,h);
  if(watered) {
    c.beginPath();
    for(let j=y;j<y+h;j+=3) {
      c.moveTo(x,j);
      for(let i=x;i<x+w;i+=2) c.lineTo(i,j+Math.sin(i*.16+j*.32)*2+Math.cos(i*.4)*.8);
    }
    c.strokeStyle='#eeeaff54'; c.lineWidth=.75; c.stroke();
  }
  for(let k=0;k<2;k++) {
    c.beginPath();
    for(let i=0;i<w*h/60;i++) {
      const u=x+(17.431*i+9*k)%w, v=y+(41.23*i+4*k)%h;
      c.moveTo(u,v); c.lineTo(u+1+i%4,v-1.6);
    }
    c.strokeStyle=k?'#1d13232e':'#fff7d938'; c.lineWidth=.65; c.stroke();
  }
}
function panel(c,points,box,mat,style,side=1) {
  const [x,y,w,h]=box;
  shape(c,points,roll(c,x,w,mat,side));
  c.save(); c.clip();
  if(style) tooling(c,style,...box);
  burnish(c,box,mat===metals.hare_steel);
  c.restore();
  edge(c,points,recess,1.2);
}
function field(c,w,h) {
  c.clearRect(0,0,w,h);
  c.save(); c.scale(w/240,w/240); h=h*240/w; w=240;
  c.lineCap='round'; c.lineJoin='round';
  const glow=c.createRadialGradient(w*.45,h*.56,8,w*.5,h*.54,h*.53);
  glow.addColorStop(0,'#ffad4f37'); glow.addColorStop(1,'#96331600');
  c.fillStyle=glow; c.fillRect(0,0,w,h);
  c.translate(w/2,h/2);
  const r=Math.min(w*.44,h*.39);
  for(const inset of [0,4]) {
    c.beginPath(); c.arc(0,0,r-inset,0,Math.PI*2);
    c.strokeStyle='#ecb05623'; c.lineWidth=.8; c.stroke();
  }
  for(let i=0;i<32;i++) {
    c.rotate(Math.PI/16);
    if(i%16===7) rosette(c,0,r-2,6,'#946535','#372415');
    else edge(c,[[0,r-4],[0,r]],'#ffcf7e40',.8);
  }
  const scale=Math.min(w/234,h/286);
  c.scale(scale,scale);
}

function greaves(c,style,mat) {
  const plate=style==='plate';
  pair(c,41,side=>{
    // One continuous shoe contour from the calf, around heel, sole and instep.
    const tip=plate?65:style==='lamellar'?61:55;
    const rise=style==='lamellar'?90:106;
    panel(c,[[-16,25],[-19,58,-23,87],[-26,98,-22,111],[tip-12,112],
      [tip,111,tip,rise],[tip-8,102,40,96,31,87],[16,79,16,64],[21,26]],
      [-26,25,tip+28,89],hide,null,side);
    shape(c,[[-24,106],[-2,108,13,104],[42,110,tip,rise],[tip,110,tip-8,114],[10,114],[4,111],[-2,115],[-24,115]],'#281914');
    edge(c,[[-22,107],[7,104,19,107],[tip-10,110,tip-1,rise+1]],'#bd8354',1.4);
    edge(c,[[-20,100],[-17,81,11,84],[20,94,22,105]],'#c8814b',1);
    edge(c,[[20,83],[32,94,30,104]],recess,2.5);
    c.save();c.setLineDash([1.6,2]);
    edge(c,[[-19,103],[-15,84,9,86],[17,94,20,103]],'#ebc49895',.86);
    edge(c,[[-21,110],[8,107,18,110],[tip-9,112,tip-2,rise+4]],'#ac7952aa',1);
    c.restore();
    if(plate) panel(c,[[48,101],[53,97,62,102,65,106],[59,109,48,108]], [48,97,18,13],mat,null,side);
    if(plate) for(let i=4;i>=0;i--) {
      const x=i*10, y=74+i*6;
      panel(c,[[x-2,y],[x+8,y-2,x+14,y+2],[x+20,103,x+17,108],[x,106],[x+2,92,x-2,y]],
        [x-2,y-4,22,39],mat,null,side);
      stud(c,x+12,103,1.25);
    }
    panel(c,[[-27,-103],[-4,-113,27,-103],[31,-88,23,-62],[32,-32,30,-9,21,23],
      [15,54,22,73],[-2,83,-23,72],[-20,35,-27,3],[-31,-22,-24,-57],[-32,-79,-27,-103]],
      [-32,-114,64,197],mat,style,side);
    bind(c,-29,-104,58,10,style==='leather'?hide:brass);
    bind(c,-24,65,48,10);
    bind(c,-22,53,44,7,style==='lamellar'?brass:hide);
    if(plate) {
      panel(c,[[-31,-65],[-23,-100,15,-101,30,-69],[38,-52,23,-38],[-5,-22,-30,-49]],
        [-32,-101,69,78],mat,null,side);
      edge(c,[[-26,-62],[0,-77,30,-64]],gleam,1.8);
      edge(c,[[-25,-59],[0,-74,31,-61]],recess,1.2);
      edge(c,[[-7,-32],[-1,15,-5,52]],gleam,1.45);
      rosette(c,-2,-57,10);
      for(const i of [-1,1]) stud(c,i*24,-55);
    } else {
      bind(c,-27,-51,54,9);
      if(style==='leather') for(let i=0;i<5;i++) {
        const y=-36+i*17;
        edge(c,[[-10,y],[10,y+14]],'#402015',3.2); edge(c,[[10,y],[-10,y+14]],'#d49557',2);
        for(const sign of [-1,1]) stud(c,sign*10,y,1.4);
      }
    }
  });
}
function bracers(c,style,mat) {
  const cord=style==='leather'?'#e1c697':'#b74b32';
  pair(c,51,side=>{
    c.rotate(-.11);
    oval(c,0,-87,39,9,hide[0],hide[2],2);
    panel(c,[[-39,-87],[0,-71,39,-87],[34,-6,28,84],[0,98,-28,84],[-34,-6,-39,-87]],
      [-40,-90,80,188],mat,style,side);
    panel(c,[[20,-81],[36,-85],[27,84],[12,88]],[12,-85,24,173],hide,null,side);
    for(let i=0;i<11;i++) {
      const x=26-i*.65,y=-63+i*13;
      oval(c,x,y,3,3,ink,hide[2]);
      const lace=[[x,y],[x+10,y+2,x+13,y+5]];
      edge(c,lace,ink,4); edge(c,lace,cord,2.4); edge(c,lace,gleam,.55);
    }
    for(const [w,y] of [[40,-87],[36,-47],[31,43],[29,77]]) bind(c,-w,y,2*w,10,Math.abs(y)<50?hide:brass);
    panel(c,[[-9,-36],[3,-36],[0,42],[-10,42]],[-11,-36,15,78],hide);
    oval(c,-5,3,17,17,roll(c,-22,34,brass));
    rosette(c,-5,3,15,'#60241c','#ffda78');
    for(const y of [-28,34]) stud(c,-5,y,2);
  });
}
function gauntlets(c,style,mat) {
  if(ARMOR_STYLES.find(s=>s.id===style)?.kind.hands==='bracer') return bracers(c,style,mat);
  pair(c,50,side=>{
    c.rotate(-.1);
    for(let i=0;i<4;i++) {
      const x=-29+i*15, y=-[80,96,90,73][i];
      panel(c,[[x,-31],[x-2,y+6],[x+1,y-4,x+11,y],[x+16,y+2,x+15,-31]],
        [x-2,y-4,19,75],style==='plate'?mat:hide,null,side);
      for(let j=1;j<=2;j++) {
        const h=y+j*(-32-y)/3;
        edge(c,[[x+1,h],[x+6,h-3,x+13,h]],recess,2.5);
        edge(c,[[x+1,h+1],[x+6,h-2,x+13,h+1]],gleam,1);
      }
    }
    panel(c,[[-23,21],[-36,-5],[-49,-22,-47,-40,-39,-36],[-21,-21],[2,3]],[-50,-41,54,63],hide,null,side);
    panel(c,[[-31,-42],[-9,-55,30,-41],[35,-15,22,25],[-22,26],[-36,-8,-31,-42]],
      [-36,-55,71,84],mat,style,side);
    bind(c,-24,15,48,10);
    panel(c,[[-22,26],[22,26],[29,70,35,92],[2,105,-34,95],[-26,63,-22,26]],
      [-36,25,73,83],mat,style,side);
    bind(c,-35,91,70,8,style==='leather'?hide:brass);
    if(style==='plate') for(let j=0;j<4;j++) {
      const w=30-j*2,y=-44+j*12;
      panel(c,[[-w,y],[0,y-8,w,y],[w-1,y+13],[0,y+6,-w+1,y+15]],[-w,y-8,2*w,24],mat,null,side);
      for(const sign of [-1,1]) stud(c,(w-5)*sign,y+6);
    }
    if(style!=='mail') {
      edge(c,[[0,27],[0,90]],recess,3); edge(c,[[1,27],[1,90]],gleam,.8);
      oval(c,0,59,12,12,roll(c,-12,24,brass)); rosette(c,0,59,11,'#53241c','#e9af57');
    }
  });
}

function helm(c,style,mat) {
  const mail=style==='mail', pointed=style==='lamellar', visor=style==='plate';
  const top=pointed?-105:-86;
  oval(c,0,5,64,67,'#170f0d');
  if(mail||pointed) {
    panel(c,[[-65,-20],[-68,58,-90,79],[-10,124,92,83],[63,52,66,-30],[39,-27],
      [42,38,20,46],[0,62,-27,43],[-46,21,-41,-22]],[-97,-30,194,155],mat,'mail');
    edge(c,[[-87,79],[0,118,90,83]],'#7c4726',7);
    edge(c,[[-86,78],[0,117,90,82]],'#d9a669',1);
  }
  if(!mail) pair(c,0,side=>{
    panel(c,[[42,-15],[67,-20],[67,32,56,65],[33,75],[36,43,28,25],[42,5]],
      [28,-20,41,95],mat,style==='plate'?null:style,side);
    edge(c,[[61,1],[60,39,53,60],[40,66]],gleam,1);
    stud(c,49,8,2.5); stud(c,46,55,2);
  });
  const cap=[[-69,-21],pointed?[-64,-68,-9,-73,0,top]:[-66,-75,-36,top,0,top],
    pointed?[11,-74,66,-69,69,-21]:[36,top,65,-72,69,-21],
    [67,-12],[0,-29,-67,-12]];
  panel(c,cap,[-69,top,138,102],mat,style);
  if(!mail) {
    pair(c,0,()=>{
      edge(c,[[0,top+4],[36,-68,37,-21]],recess,5);
      edge(c,[[0,top+4],[35,-68,36,-21]],gleam,1.5);
    });
    if(pointed) {
      bind(c,-3,-108,6,10,brass);
      bind(c,-8,-101,16,6,brass); stud(c,0,-107,4);
    }
  }
  shape(c,[[-70,-22],[0,-40,70,-22],[69,-8],[0,-25,-69,-8]],roll(c,-70,140,mail?hide:brass));
  for(let j=-3;j<=3;j++) stud(c,j*20,-23+j*j*.7,2.2);
  if(visor) {
    panel(c,[[-63,-6],[0,-16,63,-6],[61,64],[0,99,-61,64]],[-63,-16,126,116],mat);
    pair(c,0,()=>{
      shape(c,[[5,1],[54,5],[50,12],[6,10]],'#160e0f');
      edge(c,[[6,12],[50,14]],gleam,1.5);
      for(let j=1;j<6;j++) for(let i=0;i<4;i++) oval(c,10+j*7,28+i*7-j*.7,1.7,2,ink,null);
    });
    panel(c,[[-5,-19],[5,-19],[3,79],[-4,79]],[-5,-19,10,100],brass);
    for(const y of [0,34,70]) stud(c,0,y,2);
  } else if(!mail&&style!=='leather') {
    panel(c,[[-6,-21],[6,-21],[8,23],[0,32],[-8,23]],[-8,-21,16,55],mat);
    stud(c,0,20,2);
  }
  if(!mail) rosette(c,0,-23,9,'#60241c','#ffda78');
}
function cuirass(c,style,mat) {
  const plate=style==='plate', long=plate||style==='mail';
  const y=long ? 69:style==='leather'?-45:-16;
  pair(c,0,side=>{
    c.save(); c.translate(63,-88); c.rotate(long ? -.12 : -.22);
    const length=y+88;
    panel(c,[[-30,13],[7,-24,27,12],[24,length],[0,length+6,-18,length]],
      [-32,-13,60,length+30],style==='leather'?hide:mat,style==='lamellar'?'mail':style,side);
    bind(c,-19,length-7,44,9);
    if(plate) {
      for(let i=0;i<4;i++) {
        const h=44-i*14;
        panel(c,[[-26,h],[2,h-22,37,h],[37,h+16],[0,h+6,-29,h+22]],
          [-29,h-22,66,44],mat,null,side);
        stud(c,29,h+5,2);
      }
      bind(c,-24,79,50,8,brass);
    }
    c.restore();
  });
  panel(c,[[-26,-111],[-68,-95],[-71,-53,-52,26],[-64,102],[-27,114,-7,111],[0,70],[7,111],[31,114,64,102],
    [52,26],[72,-53,68,-95],[26,-111],[0,-91,-26,-111]],[-72,-113,144,230],mat,style);
  if(plate) {
    for(let j=3;j>=0;j--) {
      const y=31+j*17,w=54+j*3;
      panel(c,[[-w,y],[0,y+12,w,y],[w+2,y+20],[0,y+35,-w-2,y+20]],[-w-2,y,w*2+4,36],mat);
      for(const side of [-1,1]) stud(c,side*(w-5),y+14,2);
    }
    panel(c,[[-24,-108],[-60,-93],[-57,-63,-70,-46],[-68,-15,-50,16],[0,30,50,16],
      [69,-12,70,-46],[57,-63,60,-93],[24,-108],[0,-88,-24,-108]],[-70,-108,140,140],mat);
    edge(c,[[0,-78],[0,19]],gleam,2);
    pair(c,0,()=>{
      edge(c,[[0,14],[26,-1,57,-13]],recess,2.4);
      edge(c,[[0,11],[26,-4,57,-16]],gleam,1);
    });
    oval(c,0,-43,21,21,roll(c,-21,42,brass)); rosette(c,0,-43,20,'#5b3026','#ffe59e');
  } else {
    pair(c,0,()=>{
      edge(c,[[65,-87],[54,-47,49,22],[54,98]],recess,7);
      edge(c,[[65,-87],[54,-47,49,22],[54,98]],'#dbab69',1);
      edge(c,[[6,107],[32,108,61,99]],recess,6);
      edge(c,[[6,107],[32,108,61,99]],'#ddbb8d',1);
    });
    if(style!=='mail') {
      shape(c,[[-5,-81],[5,-81],[5,26],[-5,26]],roll(c,-5,10,hide));
      for(let j=0;j<4;j++) bind(c,-13,-64+j*23,26,5,brass);
    }
  }
  const collar=style==='leather'?hide:brass;
  shape(c,[[-31,-109],[-28,-124,28,-124,31,-109],[29,-87,0,-76],[-29,-87,-31,-109]],roll(c,-31,62,collar));
  oval(c,0,-110,28,7,'#251713',collar[2],1.7);
  edge(c,[[-28,-99],[0,-81,28,-99]],gleam,1.4);
  bind(c,-55,18,110,14);
  shape(c,[[-17,15],[8,15],[8,36],[-17,36]],roll(c,-17,25,brass));
  shape(c,[[-13,20],[4,20],[4,31],[-13,31]],'#41261a');
  edge(c,[[-4,25],[8,25]],brass[2],2);
  for(let i=0;i<4;i++) stud(c,14+i*9,26);
}

export function drawArmor(canvas,piece,style,metal) {
  const c=canvas.getContext('2d');
  field(c,canvas.width,canvas.height);
  const mat=style==='leather'?hide:metals[metal]||metals.wrought_iron;
  const painter={head:helm,body:cuirass,hands:gauntlets,legs:greaves}[piece];
  if(style&&painter) painter(c,style,mat);
  c.restore();
}

function metalOf(part) { return metals[part?.material]||metals.wrought_iron; }
function partName(part) { return part.id.slice(part.slot.length+1,-part.material.length-1); }
function hilt(c,grip,length,haft) {
  const w=haft?5:7;
  panel(c,[[-w,0],[w,0],[w-.9,length*.7,w,length],[-w,length],[-w+.9,length*.7,-w,0]],[-w,0,2*w,length],hide);
  if(haft) {
    for(let i=-3;i<=3;i+=2) edge(c,[[i,7],[i+2,length*.5,i,length-9]],'#ffdd932f',.75);
    bind(c,-w-1,16,w*2+2,6,brass);
  }
  const top=haft?Math.max(27,length-78):3;
  const leather=grip?.id==='grip_wrapped'?['#142029','#28534d','#648876']:['#1e0f0f','#683325','#aa6641'];
  for(let j=top;j<length-9;j+=5) {
    shape(c,[[-w,j],[w,j+3],[w,j+9],[-w,j+6]],roll(c,-w,w*2,leather),recess,.8);
    edge(c,[[-w+1,j+1],[0,j+3]],'#ffdda170',.7);
  }
  bind(c,-w-1,top-2,w*2+2,4,brass);
  bind(c,-w-1,length-6,w*2+2,6,brass);
}
function pommel(c,p,length) {
  const kind=partName(p), mat=metalOf(p);
  const r=kind==='wheel'?12:kind==='disk'?10:9;
  c.save(); c.translate(0,length+r-1);
  if(kind==='faceted') panel(c,[[0,-12],[11,-2],[8,7],[0,11],[-8,7],[-11,-2]],[-11,-12,23,24],mat);
  else if(kind==='pear') panel(c,[[-6,-10],[-7,0,-16,10,0,11],[16,10,7,0,6,-10]],[-12,-10,24,22],mat);
  else oval(c,0,0,r,r,roll(c,-r,2*r,mat));
  oval(c,0,0,r*.68,r*.68,roll(c,-r*.68,r*1.36,brass),recess);
  if(kind==='wheel') rosette(c,0,0,r*.65,'#562519','#fedf8c');
  else stud(c,0,0,3.6);
  c.restore();
}
function guard(c,p) {
  const kind=partName(p), mat=metalOf(p);
  if(kind==='disc') oval(c,0,0,23,6,roll(c,-23,46,mat));
  else if(kind==='shell') {
    panel(c,[[-25,2],[-20,-18,20,-18,25,2],[0,9,-25,2]],[-25,-15,50,24],mat);
    for(let i=-2;i<=2;i++) edge(c,[[i*2,3],[i*8,-8]],recess,1.2);
  } else {
    if(kind==='basket') for(const w of [21,14]) {
      const curve=[[w,1],[w+6,22,5,30]];
      edge(c,curve,ink,5); edge(c,curve,mat[1],3.4); edge(c,curve,gleam,1);
    }
    pair(c,0,side=>{
      const off=kind==='curl'?10:kind==='sbend'?side*10:0;
      panel(c,[[-1,-5],[18,-4,29,off-2],[30,off+2],[17,3,-1,5]],[-1,-14,32,29],mat,null,side);
      stud(c,29,off,3);
    });
  }
  shape(c,[[0,-10],[9,0],[0,9],[-9,0]],roll(c,-9,18,brass));
  stud(c,0,0,3);
}
function blade(c,p,length) {
  const k=partName(p), mat=metalOf(p);
  const half=({broad:11,short:8,needle:4.7,cleaver:12,long:7})[k]||8;
  const bend=({curved:.14,sickle:.24,hooked:.11})[k]||0;
  const pt=(i,across)=>{
    const u=i/48;
    const dx=bend*length*u**(k==='hooked'?4:2);
    const tip=k==='cleaver'?1:Math.min(1,(1-u)*7);
    const w=half*tip*(1+(k==='cleaver'||k==='sickle' ? .36 : -.27)*u);
    const y=-u*length+(k==='cleaver'?u**7*(1+across)*13:0);
    return [dx+across*w,y];
  };
  const side=(a,n=0,m=48)=>Array.from({length:m-n+1},(_,i)=>pt(n+i,a));
  const outline=[...side(-1),...side(1).reverse()];
  shape(c,outline,ramp(c,0,0,58,-length,mat[0],mat[1],mat[2],mat[1],mat[0]));
  c.save(); c.clip();
  shape(c,[...side(.04),...side(1).reverse()],'#17223565',null);
  shape(c,[...side(.68),...side(1).reverse()],ramp(c,0,0,0,-length,mat[1],mat[2],mat[1],mat[2]),null);
  if(k!=='needle') {
    edge(c,side(-.27,3,38),recess,2.3);
    edge(c,side(-.45,3,38),gleam,.9);
  }
  burnish(c,[-half,-length,length*bend+2.4*half,length],p.material==='hare_steel');
  edge(c,side(-.88),gleam,1.25);
  edge(c,side(.85,16,42),'#ffffffaa',1.1);
  c.restore();
  rosette(c,0,-17,3.7,mat[0],mat[2]);
}

const profiles = {
  bearded:[[-6,-15],[12,-12,41,-29],[51,3,34,31],[28,14,24,4,4,7],[-6,7]],
  broad_axe:[[-8,-14],[20,-16,43,-36],[60,-3,44,30],[17,2,-8,7]],
  moon:[[0,-32],[62,-12,48,24,0,35],[17,17,16,9,0,6],[0,-5],[17,-6,16,-18,0,-32]],
  hammer:[[-27,-15],[-18,-15],[-17,-12],[5,-12],[34,-3],[6,5],[-17,5],[-18,8],[-27,8]],
  raven:[[-17,-11],[15,-24,43,15],[16,1,-17,8]],
  leaf:[[0,-57],[14,-33,17,-15,0,1],[-17,-15,-14,-33,0,-57]],
  bodkin:[[0,-61],[7,-11],[0,1],[-7,-11]],
  winged:[[0,-57],[12,-29,9,-16,4,-8],[15,-14],[12,-4],[0,0],[-12,-4],[-15,-14],[-4,-8],[-9,-16,-12,-29,0,-57]],
  glaive:[[-4,2],[-2,-46,-10,-64],[6,-55,24,-34,17,-12],[4,2]]
};
function head(c,p) {
  const k=partName(p), mat=metalOf(p);
  if(k==='flanged'||k==='star') {
    oval(c,0,-15,16,19,roll(c,-17,34,mat));
    if(k==='flanged') for(let i=-2;i<=2;i++) {
      const x=10*i;
      panel(c,[[i*3,-33],[x-3,-24],[x-3,-11],[3*i,1],[x+3,-11],[x+3,-24]], [x-5,-34,10,37],mat);
    } else for(let i=0;i<11;i++) {
      c.save(); c.translate(0,-15); c.rotate(i*Math.PI*2/11);
      shape(c,[[-4,-14],[0,-26],[4,-14]],roll(c,-4,8,mat)); c.restore();
    }
    rosette(c,0,-16,7,brass[1],brass[2]);
  } else {
    const point=p.kind==='spear'||k==='glaive';
    const axe=['moon','bearded','broad_axe'].includes(k);
    const points=profiles[k];
    if(points) {
      shape(c,points,point?roll(c,-10,22,mat):ramp(c,-5,-20,37,24,...mat,mat[1],mat[0]));
      c.save(); c.clip();
      if(point) edge(c,[[0,0],[0,-60]],gleam,1.7);
      if(axe) {
        const arc=k==='moon'?points.slice(0,2):[points[1].slice(-2),points[2]];
        edge(c,arc,mat[0],15); edge(c,arc,mat[2],12); edge(c,arc,'#fffffabd',4);
      } else edge(c,points,gleam,3.4);
      burnish(c,[-29,-65,88,102],p.material==='hare_steel'); c.restore();
      if(axe) rosette(c,20,-4,5,mat[0],mat[2]);
    }
  }
  const h=p.kind==='spear'||k==='glaive'||k==='star'?7:18;
  panel(c,[[-7,-h],[7,-h],[6,13],[-6,13]],[-7,-h,14,h+13],mat);
  bind(c,-8,-h,16,3,brass); bind(c,-7,9,14,4,brass);
  stud(c,0,3,2);
}

export function drawWeapon(canvas,parts) {
  const c=canvas.getContext('2d');
  field(c,canvas.width,canvas.height);
  const slots={};
  for(const id of Object.values(parts)) {
    const p=CRAFT_PART_INDEX[id];
    if(p) slots[p.slot]=p;
  }
  const {blade:b,head:h,guard:g,grip,pommel:p}=slots;
  if(!Object.keys(slots).length) {
    c.font='16px "EB Garamond", serif'; c.textAlign='center'; c.fillStyle='#e9dfc6a8';
    c.fillText(t('Örs boş'),0,0);
  } else {
    // Keep the socket fixed, fit both extremes even on the longest pole.
    const gripLength=!grip ? 0 : grip.pole ? 195+(grip.stats.reach-150)*.5 : grip.stats.reach*(grip.haft?2.05:3.4);
    const reach=b?Math.min(235,b.stats.reach*2.65):h?66:14;
    const length=reach+gripLength+(p?26:0);
    const scale=Math.min(1.68,298/length);
    c.scale(scale,scale); c.translate(h?.kind==='axe'?-13:0,reach-length/2);
    if(grip) hilt(c,grip,gripLength,grip.haft);
    if(p) pommel(c,p,gripLength);
    if(b) blade(c,b,reach);
    if(h) head(c,h);
    if(g) guard(c,g);
  }
  c.restore();
}
