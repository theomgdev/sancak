// Miniature profiles, in the same local space as the figure's arms. The near
// corner of a raised cup meets the lips at (14, 9.4), even on mirrored poses.
import { hash01 } from '../core/rng.js';

// A line, a quadratic or a cubic per segment. Keep paths in Canvas coordinates
// so the same drawing code runs on the DOM-free test surface.
function brush(c, k) {
  const trace = ([x, y], ...segments) => {
    c.beginPath(); c.moveTo(x, y);
    for (const s of segments) {
      if (s.length === 2) c.lineTo(...s);
      else if (s.length === 4) c.quadraticCurveTo(...s);
      else c.bezierCurveTo(...s);
    }
  };
  function fill(colour, ...path) {
    trace(...path); c.closePath(); c.fillStyle = colour; c.fill();
  }
  function pen(colour, width, ...path) {
    trace(...path); c.strokeStyle = colour; c.lineWidth = width; c.stroke();
  }
  function oval(colour, x, y, a, b, angle = 0) {
    c.beginPath(); c.ellipse(x, y, a, b, angle, 0, Math.PI * 2);
    c.fillStyle = colour; c.fill();
  }
  function wash(x, y, u, v, ...tones) {
    const g = c.createLinearGradient(x, y, u, v);
    tones.forEach((t, i) => g.addColorStop(i / (tones.length - 1), t));
    return g;
  }
  // Major planes only. Ink sits just outside the silhouette. A narrower
  // band of reflected light fades before the jaw or the folds of a veil.
  const glint = wash(18*k.side,-17,-14*k.side,9,k.glint,'#ffebc310','#ffebc300');
  function mass(colour, ...path) {
    trace(...path); c.closePath();
    c.lineWidth = 1.65; c.strokeStyle = k.ink; c.stroke();
    c.fillStyle = colour; c.fill();
    c.save(); c.clip();
    c.lineWidth = 2.6; c.strokeStyle = glint; c.stroke();
    c.restore();
  }
  function glow(colour, x, y, r) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, colour); g.addColorStop(1, colour.slice(0,7) + '00');
    return g;
  }
  return { c, fill, mass, pen, oval, wash, glow };
}

// Keep proportions tied to identity across rooms. Motion, light and dress
// must not consume random numbers or change a person's bone structure.
export function profileTraits(lk) {
  const r = n => hash01(lk.seed, n);
  const trait = (key,n) => Number.isFinite(lk.genes?.[key]) ? Math.max(0,Math.min(1,lk.genes[key])) : r(n);
  return {
    jaw: (lk.female ? 15 : 16.5) + 3.1 * trait('faceL',61),
    chin: (lk.female ? 8.8 : 10) + 2.5 * trait('chin',62),
    nose: (lk.female ? 15.9 : 17) + 2.6 * trait('noseLen',63),
    bridge: 12.4 + trait('noseBridge',64) * 1.6,
    arch: .65 + trait('browArch',65) * 2,
    eye: 8 + trait('eyeGap',66) * 1.85,
    lid: (lk.female ? .92 : .59) + trait('eyeSize',73)*.59,
    sweep: trait('hairLine',67), locks: trait('hairCurl',68),
    braid: lk.genes?.hairStyle ? /braid/i.test(lk.genes.hairStyle) : r(69) > .54,
    drop: 1.6 + r(70) * 1.55,
    lip: (trait('mouthCurve',71) - .5) * .58,
  };
}

function nape(b, lk, k, f) {
  const {fill, pen, wash} = b;
  const length = lk.longHair ? 35 + f.locks * 9 : 9 + 6 * f.locks;
  const hair = wash(-18, 3, -3, 0, k.hairShadow, k.hair, k.hairShadow);
  b.mass(hair, [-14,-11], [-21,0,-13,length*.45,-18,length*.69],
    [-20,length*.87,-16,length,-11,length+1], [-13,length-3,-11,length-5],
    [-8,length,-5,length-2,-4,length-4], [-6,10,4,5,2,-12]);
  for (let i=0; i<5; i++) {
    const x = -16 + 2*i;
    pen(i%2 ? '#ffdea334' : '#1d100e4d', .56, [x,-4],
      [x-2,4,x+3,length*.42,x-1,length*.62], [x-3,length*.86,x+1,length-3]);
  }
  if (lk.longHair && f.braid && lk.hat !== 'hood' && lk.hat !== 'veil') {
    for (let i=0; i<8; i++) {
      const x = -13 + Math.sin(i*.55)*1.8, y = 10 + i*3.9, s = i%2 ? -1 : 1;
      fill(k.hairShadow, [x+4*s,y-4], [x+5*s,y+2,x-2*s,y+5], [x-6*s,y,x+4*s,y-4]);
      pen(k.hairLight, 1, [x+2*s,y-2], [x+2*s,y,x-1*s,y+2]);
    }
    pen(k.trim, 1.9, [-17,42], [-12,42]);
  }
}

function complexion(b, lk, k, f) {
  const {c, fill, pen, wash, glow} = b;
  const {jaw, chin, nose, bridge} = f;
  // Continuous brow, bridge, lips, chin and jaw. Shade inside this contour.
  b.mass(wash(-12,10,15,-6,k.skinShadow,k.skinD,k.skin,k.skinLit),
    [-12,-10], [-7,-24,14,-21,14,-6], [14.4,-4,bridge,-2.3],
    [bridge+.3,.1,nose-1,2.5,nose,4], [nose+.8,5.4,14.1,5.7,13.7,6.6],
    [13.1,7.9,15.4,8.2,14.2,9.4], [15,10.4,13.4,11.6],
    [12.1,13.4,chin+3,jaw-.8,chin,jaw], [5,jaw+.6,-4,12,-8,8],
    [-13,3,-15,-4,-12,-10]);
  c.save(); c.clip();
  fill(glow('#ffdfac5c', k.side*9, -6, 18), [-17,-22],[20,-22],[21,19],[-17,19]);
  fill('#69322819', [-9,4],[2,8,9,6],[2,11,6,16],[-6,12]);
  fill(glow(lk.female ? '#c8503e55' : '#b452363a', 5, 5, 8), [-4,-4],[14,-4],[14,14],[-4,14]);
  fill(glow('#ffefd266', 8, 2, 5), [1,-4],[14,-4],[14,9],[1,9]);
  fill('#75362b37', [bridge,-2.2],[12,4,10.7,4.8],[13,6.6,19,5.1],[19,3.5],[nose-1,4.1]);
  pen('#ffedc585', .68, [bridge+.1,-.9],[14.3,2,nose-.65,3.9]);
  pen('#582c247d', .78, [11.8,5.3],[12.7,4.75,13.8,5.25]);
  pen('#71312752', .67, [10.5,12.4],[12,12.85,13.7,12.2]);
  pen('#ffefcf36', .84, [chin-1,jaw-1.6],[chin+1,jaw-2.2]);
  if (lk.age > 44) {
    pen('#72352840',.53,[10.3,5.2],[7.8,6.7,7.2,10.6]);
    pen('#71392436',.46,[2,-1],[5,1,8,1.4]);
    pen('#71392424',.41,[1,1],[3.5,1.6,4.1,2]);
  }
  c.restore();
}

// Offsets in the profile's own coordinates, positive down. Keep the lips at
// (14,9.4) for drinking. Only the corner, cheek and moustache follow the smile.
const EXPRESSIONS = {
  calm:   { tail: 0,    inner: 0,    lid: 1,   gaze: 0,   corner: 0 },
  warm:   { tail: .35,  inner: -.24, lid: .92, gaze: 0,   corner: -1.52 },
  weary:  { tail: .92,  inner: -.95, lid: .69, gaze: .37, corner: 1.32 },
  stern:  { tail: -.96, inner: 1.1,  lid: .81, gaze: 0,   corner: .62 },
  intent: { tail: -.38, inner: .65,  lid: .85, gaze: .64, corner: .16 },
};

function expression(b, lk, k, f, closed, e) {
  const {c, fill, pen, oval, glow} = b;
  const x = f.eye;
  c.save(); c.translate(x,-1.25);
  if (!lk.female) c.scale(.91,.95);
  fill(glow('#6a362b5e',0,-1,5.2), [-6,-7],[6,-7],[6,5],[-6,5]);
  const { tail, inner, gaze } = e;
  fill(k.brow, [-5.3,-2.6+tail], [-2.4,-3.9-f.arch+tail,1.4,-4.35+inner,3.45,-3.95+inner],
    [4,-3.8+inner,3.6,-2.65+inner,2.6,-2.72+inner], [-1.5,-3.36-f.arch*.38,-5.3,-2.6+tail]);
  pen('#ffe6c35e', .5, [-3,-2.45+tail],[0,-3.34,2,-2.38+inner]);
  if (closed) {
    pen(k.dark, .85, [-3.5,0],[-.2,1.7,2.6,.4]);
  } else {
    const lid = f.lid * e.lid;
    fill(k.white, [-3,0],[-.45,-lid*1.65,2.6,.1],[.3,1.5,-3,0]);
    c.save(); c.clip();
    oval(k.iris, .65,gaze,1.47,1.67);
    oval(k.dark, .82,gaze,.84,1.25);
    oval('#fff9df',1.1,gaze-.48,.37,.37);
    c.restore();
    fill(k.dark, [lk.female ? -4 : -3.1,-.45],[-2.2,.34,-.8,-lid-1.54,2.93,.22],
    [1,-lid*.87,-.3,-lid*.77,-2.7,.32]);
    pen('#732f214d',.56,[-2.6,1],[-.8,1.95+e.corner*.4,1.8,1.2]);
    pen('#69302466',.45,[-3.35,-1.15],[-1.1,-2.5,1.6,-1.7+inner*.4]);
  }
  if (e === EXPRESSIONS.warm) pen('#87352770',.56,[-3.3,.4],[-4.4,.9,-5,1.9]);
  if (e === EXPRESSIONS.weary) pen('#72352855',.55,[-3.8,1.3],[-2,3.4,1,2.45]);
  c.restore();

  const corner = 9.55 + e.corner - f.lip;
  fill(k.lip, [8,corner],[11.8,9.25+e.corner*.2,12.75,7.6,14.42,9.18],
    [14.7,11.6,11,11.55,8,corner]);
  pen('#502123d9',.73,[7.4,corner],[10.5,9.55-e.corner*.3,12.65,9.1,14.4,9.4]);
  pen(lk.female ? '#ffe1bd85' : '#ffe1bd42',.5,[11.35,10.35],[12.4,10.73,13.48,10.24]);
}

function hairline(b, lk, k, f) {
  const {c, fill, pen, wash} = b;
  const y = -12.8 + 2.9*f.sweep;
  const cap = wash(-14,8,2,-20,k.hairShadow,k.hair,k.hairLight,k.hair);
  b.mass(cap, [-13,9],[-22,1,-20,-21,-3,-21.5],
    [5,-23,16,-19,15.5,y+1.5],[12,y-2,8,y-2,5,y],
    [2,y+2,1,-7,.6,-4],[0,-1,-1,0,-2,1],[-3,-6,-9,-3,-7,3],
    [-6,7,-8,9,-9,12],[-12,9,-12,7],[-14,10]);
  c.save(); c.clip();
  for (let i=0; i<23; i++) {
    const a = hash01(lk.seed,90+i), x = -17+i*1.63;
    pen(i%3===1?'#ffde964f':'#2615113c', .26+a*.42, [x-1,-23],
      [x+4+a*4,-13-a*6,x-9,-11,x-9,2+a*6]);
  }
  c.restore();
  // Root every lock inside the scalp. Only the tapered tip crosses onto skin.
  for (let i=0; i<4; i++) {
    const x = 2 + 3.45*i, top = -16+i*.72;
    const tip = y + hash01(lk.seed,112+i)*3.2;
    fill(i%2?k.hair:k.hairShadow,[x,top],[x-1,y-3,x-5,tip-1,x-5,tip+1],
      [x+1,tip-4,x+1,y-1,x+1.6,top+1]);
    pen('#ffe0a139',.6,[x+.5,top],[x,tip-4,x-4,tip-1]);
  }
  if (lk.hat === 'none' || lk.hat === 'band' || lk.hat === 'circlet') {
    fill(wash(6,-23,9,-10,k.hair,k.hairLight,k.hair), [-5,-19],
      [3,-25,14,-25,16,-13],[18,-10,16,-7,15,-6],
      [15,-12,11,-9,6,-13],[1,-16,-2,-20,-5,-19]);
    pen('#fff3c44d',.58,[4,-20],[11,-22,15,-17,15,-13]);
    pen('#29170f49',.43,[-1,-19],[6,-21,6,-14,13,-12]);
    pen('#29170f42',.6,[2,-20],[10,-21,7,-16,15,-12]);
    pen(k.hair,.68,[-17,1],[-21,-16,-10,-22,-3,-22]);
  }
}

function whiskers(b, lk, k, f, e) {
  const {c,fill,pen,wash} = b;
  const tip = (lk.longBeard ? 26 + f.locks*8 : f.jaw+1.5+f.locks*3);
  const beard = wash(-5,5,13,15,k.hairShadow,k.hair,k.hairLight,k.hair);
  if (!['moustache','droopy'].includes(lk.genes?.beard)) {
    b.mass(beard, [-3,-1],[-.4,3.5,-1,6.8,4,8.4],[6,9.5,7.1,12.7,12.9,12.1],
      [14.3,14.4,14.7,tip-2,10.8,tip],[10.9,tip-1.4,10.4,tip-2.5],
      [9,tip-.35,7,tip+1],[-3,tip-4,-6,11,-6,4]);
    c.save(); c.clip();
    for (let i=0; i<20; i++) {
      const bend = hash01(lk.seed,i+124), x = -6 + i + bend;
      pen(i%2 ? '#120c123d' : '#ffdf9e43',.26+bend*.47,
        [x,3+bend*9],[x-2,12,x+6*bend,tip-4,x*.76+2,tip+1-bend*4]);
    }
    c.restore();
  }
  const dy = e.corner * .8;
  fill(k.hairShadow, [14.65,8.5],[10.4,5.1,8,8.8+dy,5,10.3+dy],
    [5.9,11.7+dy,4.7,12.1+dy],[9.8,11.6+dy,10.35,7.9,14.65,8.5]);
  pen(k.hairLight,.57,[12,7.47],[9,7.25,8,10+dy,6.4,10.1+dy]);
}

function ear(b, lk, k, f, jewel) {
  const {c, fill, pen, oval, wash} = b;
  c.save(); c.translate(-5.2,.75);
  fill(wash(-3,0,1,1,k.skinD,k.skin,k.skinD),[1.3,-1.25],
    [1.6,-4.6,-3.6,-5.35,-3.45,-1.7],[-3.28,.1,-2.3,.86,-2.1,2.1],
    [-1.7,4.7,.6,4,.55,2.1],[1.7,1.4,1.3,-1.25]);
  pen('#ffe1b073',.65,[-2.9,-.8],[-4,-4.4,.12,-4.64,.6,-2.2]);
  fill('#7b362b72',[-2.1,-.5],[-2.9,-3.1,-.1,-3.42,-.25,-.9],
    [-.3,.3,-1.4,.36,-.6,1.85],[-2,.96,-.8,-1.26,-1.3,-1.78]);
  if (jewel) {
    const y = 3.1+f.drop, gold = wash(-2,y,1,y,k.trimD,k.gold,k.cloth,k.trimD);
    oval(k.gold,-.82,3,.84,.78);
    c.beginPath(); c.ellipse(-.94,y,1.28,f.drop,.06,0,2*Math.PI);
    c.strokeStyle = gold; c.lineWidth = .66; c.stroke();
    if (lk.hat === 'veil' || f.drop>2.85) {
      oval(k.gold,-1,y+f.drop+.75,1.08,1.36);
      oval(k.cloth,-.65,y+f.drop+.45,.43,.61);
    }
  }
  c.restore();
}

function drape(b, lk, k, role) {
  const {c,fill,pen,wash} = b;
  const hood = lk.hat === 'hood', veil = lk.hat === 'veil';
  const shade = hood ? (role === 'wanderer' ? k.mainD : k.trimD) : veil ? k.veilD : k.trimD;
  const body = hood ? (role === 'wanderer' ? k.main : k.trim) : veil ? k.veil : k.kerchief;
  const cloth = wash(-22,1,11,-13,shade,body,shade,body);
  const gather = hash01(lk.seed, 141);
  const end = hood ? 31 + gather * 5 : veil ? 42 : 16 + gather * 8;
  const back = hood ? -24-gather*4 : -21;
  // Fall behind the ear, over the back of the collar. The lower edge rolls
  // back on itself. The forehead stays open to show a strip of hair.
  b.mass(cloth, [16,-10],[10,-14,2,-14,-6,-8],
    [-12,-2,-13,10,hood?-5:-9,end-5],[-12,end+1,-20,end-1,back,end+2],
    [back+5,end-11,back-3,-6,-16,-17],[-9,hood?-31:-28,14,-28,16,-10]);
  c.save(); c.clip();
  fill('#fff2cb31',[-25,end+4],[-14,4,-25,-14,-3,-25],[-12,-13,-16,-8,-20,end+4]);
  fill('#1c15243d',[-11,-16],[-21,-3,-13,11,-18,end],[-11,end],[-16,2,-11,-16]);
  pen('#fff0bf46',1,[-14,end-3],[-10,end-15,-20,-6,-5,-13]);
  pen('#29172354',1,[-22,end-1],[-18,end-4,-14,end-2,-8,end-8]);
  for(let i=0; i<(hood?1:3); i++) {
    pen(i===1?'#1f132442':'#fff2cb4a',.74,[-21,-3-i*3],[-10,-17-i*3,4,-18-i*2,17,-10-i*2]);
  }
  c.restore();
  if (hood) {
    fill(wash(-20,15,-13,33,shade,body,shade),[-13,10],[-13,22,-7,28,3,30],
      [-9,35,-20,30,back,end+2],[-22,26,-16,30,-13,10]);
    pen('#ffedbf40',.86,[-15,18],[-14,29,-4,30]);
  }
  pen('#24121f60',1.22,[-10,8],[-12,-11,3,-17,15.5,-10]);
  pen(veil?k.gold:'#ffefc653', veil?1.25:.65,[-11,7],[-13,-12,4,-18,15.4,-11.1]);
  if (veil) {
    pen(k.cloth,.64,[-13,-1],[-8,-19,8,-17,14,-13]);
    for(let i=0; i<6; i++) {
      const x = -5+3.2*i;
      b.oval(k.gold, x, -16+.042*(x-4)**2,.57,.58);
    }
    pen(k.gold,.8,[-13,9],[-13,23,-11,35,-14,39]);
  } else if (!hood) {
    const tail = end + 6 + gather*8;
    fill(cloth,[-17,2],[-19,14,-15,tail-7,-23,tail],[-22,tail-8,-26,18,-21,3]);
    pen('#fff1c842',1,[-20,5],[-24,16,-19,tail-10,-22,tail-5]);
    b.oval(shade,-19,2,4.6,3.1,-.55);
    pen('#ffeac54a',1,[-22,3],[-22,0,-17,-.5]);
  }
}

function headdress(b, lk, k) {
  const {fill,pen,oval,wash,c} = b;
  if (lk.hat === 'none') return;
  const cloth = wash(-19,0,17,-7,k.trimD,k.trim,k.trimD,k.trim);
  const gold = wash(-17,0,16,0,k.trimD,k.gold,k.cloth,k.gold,k.trimD);
  if (lk.hat === 'helm') {
    const t = lk.helm;
    const steel = wash(-18,-9,16,-15,k.metalD,k.metal,k.cloth,k.metal,k.metalD);
    if (t === 'spike') {
      b.mass(wash(-19,7,-9,6,k.metalD,k.metal,k.metalD),[-18,-8],[-19,12],[-17,15,-11,16],[-9,-8]);
      pen(k.gold,.65,[-17,-6],[-17.6,11],[-12.3,13],[-11,-8]);
      for (let j=0; j<6; j++) pen('#160e2375',.67,[-17,-6+j*3],[-11,-4+j*3]);
      b.mass(steel,[-18,-8],[-15,-30,1,-44],[17,-30,18,-8]);
    } else {
      b.mass(steel,[-18,-8],[-18,-33,17,-34,18,-8]);
    }
    // Raised ribs follow the skull. Keep the highlights inside the metal.
    c.save(); c.clip();
    const apex = t==='spike' ? -44 : -27;
    fill('#2f1b2442',[-20,-22],[-4,-35],[-11,-20,-9,-11],[18,-12],[18,-6],[-22,-6]);
    for (const s of [-1,1]) {
      pen('#15182372',1.42,[1,apex],[s*10.3,-21,s*11.2,-8]);
      pen('#ffedbda8',.65,[1.5,apex],[s*10.3+.6,-21,s*11.2+.6,-8]);
    }
    pen('#2b233383',1.82,[1,apex],[2.6,-21,2.5,-9]);
    pen(k.gold,.67,[1.5,apex],[3.2,-21,3.1,-9]);
    pen('#fff2c577',.78,[-18,-11],[0,-15,18,-11]);
    if (t==='spike') {
      pen(k.metalD,2.7,[-9,-35],[1,-29,10,-35]);
      pen(k.gold,.94,[-9,-35],[1,-29,10,-35]);
    }
    c.restore();
    if (t === 'crest') {
      b.mass(wash(-5,-32,2,-20,k.trim,k.trimD,k.trim),[-16,-21],[-2,-45,18,-24],[14,-19],[-2,-34,-12,-17]);
      for (let i=0; i<13; i++) {
        const x=-14+i*2.4,y=-32.2+.037*(x-1)**2;
        pen(i%2?'#2c16264f':'#fff3c8a0',.77,[x,y],[x*.84,y+4.7]);
      }
      pen(k.gold,.84,[-12,-17],[-2,-34,14,-19]);
      fill(wash(-4,0,.5,0,k.metalD,k.metal,k.metalD),[-4,-8],[-5,6],[-1,9],[0,-8]);
      oval(k.gold,-2.5,4,.82,.84);
    }
    if (t === 'nasal') {
      pen(k.metalD,3.5,[14,-9],[14,-4,16,5]);
      pen(steel,2.2,[14,-9],[14,-4,16,5]);
      pen('#fff1bed1',.58,[14.7,-8],[14.6,-4,16.6,4.8]);
    }
    const edge = t === 'kettle' ? 25 : 18;
    pen(k.metalD,3.6,[-edge,-8],[0,-11,edge,-8]);
    pen(steel,1.9,[-edge,-9],[0,-12,edge,-9]);
    for(let i=-14; i<17; i+=7) oval(k.gold,i,-9.8+.005*i*i,.67,.68);
  } else if (lk.hat === 'turban') {
    // Raised front roll leaves the eyebrow and temple visible.
    b.mass(wash(-16,-11,10,-31,k.veilD,k.cloth,k.veil,k.cloth),
      [-17,-4],[-28,-18,-15,-32,1,-31],[16,-31,23,-21,18,-9],
      [8,-14,-3,-12,-17,-4]);
    c.save(); c.clip();
    for (let i=0; i<4; i++) {
      const y = -5-i*5;
      pen('#4e321e4a',1.4,[-22,y],[1,y-18,21,y-6]);
      pen('#fff8d991',.9,[-22,y-.9],[1,y-19,21,y-7]);
    }
    fill(wash(-14,-17,-9,-23,k.veilD,k.cloth),[-21,-5],[-9,-6,11,-20,14,-32],
      [4,-33],[-2,-20,-22,-17]);
    pen('#634f334d',.8,[-21,-11],[3,-18,10,-33]);
    c.restore();
    oval(k.trimD,9,-18,2.6,3.6,.42);
    oval(k.gold,9,-18.5,1.5,2,.42);
  } else if (lk.hat === 'crown' || lk.hat === 'circlet') {
    if (lk.hat === 'crown') {
      b.mass(gold,[-17,-11],[-18,-27],[-12,-15,-8,-31],[-4,-17,1,-33],
        [6,-16,12,-30],[14,-17,17,-26],[16,-11]);
      for (const [x,y] of [[-17.8,-27],[-8,-31],[1,-33],[12,-30],[17,-26]]) {
        oval(k.gold,x,y,1.4,1.5);
        oval('#fff2baa0',x-.35,y-.6,.71,.71);
        if (Math.abs(x)<16) {
          fill('#6e3c2390',[x,y+3],[x+1.3,-18],[x,-16],[x-1.3,-18]);
          pen('#fff2bc88',.6,[x+.4,y+4],[x+1.5,-17]);
        }
      }
      pen('#fffae0b3',.6,[-16,-15],[2,-19,16,-15]);
    }
    pen(k.trimD,4.2,[-17,-12],[0,-16,16,-11]);
    pen(gold,3.3,[-17,-12.3],[0,-16.3,16,-11.3]);
    for (let i=-12; i<15; i+=6) oval(i===6?'#962e1b':k.cloth,i,-14+.01*i*i,1,i===6?2:1);
  } else if (lk.hat === 'band') {
    pen(wash(-15,-7,15,-10,k.trimD,k.leather,k.trimD,k.leather),4.2,[-17,-10],[-5,-16,15,-10]);
    pen('#28152480',.7,[-17,-8.4],[-5,-14.4,15,-8.4]);
    for(let i=-14;i<16;i+=4) oval('#f8c487b0',i,-12+.012*(i-1)**2,.54,.42);
    pen('#ffdfa455',.78,[-17,-11],[-5,-17,15,-11]);
  } else if (lk.hat === 'chaperon') {
    b.mass(wash(-24,11,-16,10,k.trimD,k.trim,k.trimD),[-13,-16],[-28,-9,-19,17,-25,26],[-17,29],[-12,13,-18,4,-8,-13]);
    pen('#ffe6b332',1.2,[-17,-8],[-22,3,-17,15,-22,24]);
    b.mass(cloth,[-17,-9],[-27,-23,-10,-29,3,-27],[18,-27,23,-18,16,-9],[5,-13,-17,-9]);
    fill('#3e1a2138',[-18,-14],[-11,-26,7,-25],[1,-19,-18,-14]);
    pen('#ffedd062',.88,[-17,-14],[-14,-24,4,-25]);
    pen('#3a1c2450',1.1,[-13,-13],[4,-16,15,-19]);
    pen('#44252d4e',.83,[-19,1],[-18,12,-22,20]);
    pen(k.gold,.72,[-24,24],[-22,23,-17,25]);
    pen(k.trimD,3,[-17,-10],[-2,-15,16,-10]);
    pen('#fff2cb64',.9,[-18,-14],[-4,-18,13,-24]);
  } else if (lk.hat === 'bonnet') {
    b.mass(cloth,[-16,-9],[-33,-15,-12,-28,-1,-27],[21,-28,31,-15,16,-10],[2,-13,-16,-9]);
    c.save(); c.clip();
    for(let i=-3;i<=3;i++) {
      const x=6*i;
      fill('#23142649',[x,-10],[x*1.6,-19,x*1.1,-26],[x*1.5+3,-19,x+1,-10]);
      pen('#ffe5b15a',.74,[x-.8,-11],[x*1.6-.75,-19,x*1.1,-26]);
    }
    c.restore();
    pen(k.main,3,[-17,-10],[-1,-16,16,-11]);
    pen('#fbe7ab98',.61,[-16,-11],[-1,-17,16,-12]);
    oval(k.trimD,8,-15,2.84,2.84);
    oval(k.gold,8,-15,2.35,2.35);
    oval(k.trim,8,-15,1.3,1.3);
    oval('#fffac2',8.4,-15.4,.62,.62);
  } else if (lk.hat === 'bork' || lk.hat === 'fur') {
    const y = lk.hat === 'bork' ? -45 : -32;
    b.mass(cloth,[-16,-11],[-14,y+10,-6,y,2,y],[13,y,16,y+12,16,-10]);
    pen('#27122a63',.98,[1,y+1],[-6,y+4,-8,-19]);
    pen('#ffe3b96b',.64,[2,y+1],[-5,y+4,-7,-19]);
    pen('#fff2cb38',1.15,[3,y+3],[12,y+6,12,-16]);
    fill(wash(-19,0,16,-5,k.dark,k.fur,k.leather,k.fur),
      [-18,-6],[-24,-19,-15,-21,0,-21],[18,-22,22,-18,18,-6],[2,-10,-18,-6]);
    for(let i=-17; i<18; i++) {
      const y0 = -20 + .011*i*i;
      const wave=hash01(lk.seed,i+42)*3-1.5;
      pen(i%2?'#ffdda247':'#23161a83',.75,[i,y0],[i+wave,y0+2,i+wave*.4,y0+5+hash01(lk.seed,i)*5]);
    }
  }
}

export function paintProfile(c, P, closed) {
  const {look:lk,k} = P, f = profileTraits(lk), role = P.person.role;
  const e = EXPRESSIONS[P.expression] || (P.action === 'slump' || P.sad ? EXPRESSIONS.weary : P.merry ? EXPRESSIONS.warm : EXPRESSIONS.calm);
  c.save();
  c.lineCap = c.lineJoin = 'round';
  const b = brush(c,k);
  nape(b,lk,k,f);
  complexion(b,lk,k,f);
  expression(b,lk,k,f,closed,e);
  hairline(b,lk,k,f);
  if (lk.beard) whiskers(b,lk,k,f,e);
  ear(b,lk,k,f,lk.female && role !== 'prisoner');
  if (['hood','veil','kerchief'].includes(lk.hat)) drape(b,lk,k,role);
  else headdress(b,lk,k);
  c.restore();
}

// Each room owns its tiles. New light or people give each figure a fresh
// palette object, releasing both eyelid states without a global sprite table.
export function profilePainter(makeCanvas, density) {
  const tiles = new WeakMap();
  const px = density > 1.5 ? 3 : 2;
  return (c,P,closed) => {
    let pair = tiles.get(P.k);
    if (!pair) tiles.set(P.k, pair = []);
    const i = closed ? 1 : 0;
    if (!pair[i]) {
      const tile = makeCanvas(60*px, 100*px);
      const g = tile?.getContext?.('2d');
      if (!g) return paintProfile(c,P,closed);
      g.scale(px,px); g.translate(31,49);
      paintProfile(g,P,closed);
      pair[i] = tile;
    }
    c.drawImage(pair[i], -31,-49,60,100);
  };
}
