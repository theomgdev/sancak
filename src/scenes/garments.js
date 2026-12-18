// Garments are cut in the same local coordinates as the interior figure.
// Only the shoulders follow the breath. The seat and hem stay anchored.
import { hash01 } from '../core/rng.js';
import { ramp, rosette } from './atelier.js';

function curve(c, x, y, u, v, a, b, color, width) {
  c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(u, v, a, b);
  c.strokeStyle = color; c.lineWidth = width; c.stroke();
}

function bead(c, x, y, r, color) {
  c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.fill();
}

// Each crease tapers to its anchor. Two translucent faces share a curved
// ridge so pleats still read on both dark wool and pale linen.
function crease(c, x, y, u, v, a, b, w, horizontal = false) {
  const dx = horizontal ? 0 : w, dy = horizontal ? w : 0;
  c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(u, v, a, b);
  c.quadraticCurveTo(u - dx * 1.45, v - dy * 1.45, x, y);
  c.fillStyle = '#190e2022'; c.fill();
  c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(u, v, a, b);
  c.quadraticCurveTo(u + dx, v + dy, x, y);
  c.fillStyle = '#ffe4a815'; c.fill();
}

export function drawCloak(c, P, sy, hip, lean) {
  const { k, look, pose, person } = P;
  const end = pose === 'stand' ? -9 : Math.min(-4, hip + 38);
  const tip = -47 - hash01(look.seed, 32) * 8;
  c.save();
  c.beginPath(); c.moveTo(-10 + lean, sy - 5);
  c.bezierCurveTo(-46, sy - 2, -32, hip - 18, tip, end - 5);
  c.quadraticCurveTo(tip + 7, end - 1, tip + 13, end - 4);
  c.quadraticCurveTo(-32, end + 3, -6, end - 1);
  c.lineTo(pose === 'stand' ? 30 : 4, end - 5);
  c.lineTo(22, sy + 14); c.closePath();
  c.fillStyle = ramp(c,tip,hip,22,hip,k.dark,
    person.role === 'wanderer' ? k.mainD : k.trimD,
    person.role === 'wanderer' ? k.main : k.trim,k.dark);
  c.fill(); c.clip();
  crease(c,-16,sy,tip+28,hip,tip+5,end,6);
  crease(c,-6,sy,-27,hip-5,-13,end+1,5);
  curve(c,tip+3,end-14,tip+20,end-8,0,end-9,'#fbd99858',.85);
  c.fillStyle = '#1c142337'; c.fillRect(-62, sy - 6, 100, end - sy + 12);
  crease(c, -23, sy, -38, hip + 8, tip + 5, end + 15, -8);
  crease(c, -20, sy, -28, hip + 13, -30, end + 19, -6);
  curve(c, tip - 1, end - 10, tip + 14, end - 5, 0, end - 6, '#ffdc9f45', 1.3);
  c.restore();
}

export function coatCut(look, pose, sy, hip, lean) {
  const sit = pose === 'sit', stand = pose === 'stand', ground = pose === 'ground';
  const waist = hip - 18 + (sy - hip + 84) * .32;
  const hem = stand ? (look.robe ? -8 : -56 - 9 * hash01(look.seed, 41))
    : sit ? hip + (look.robe ? 15 : 10) : ground ? -8 : look.robe ? -7 : hip + 26;
  const width = stand ? (look.robe ? (look.female ? 48 : 41) : 33) : 30;
  const knee = sit ? (look.robe ? 41 : 36) : ground ? 21 : width;
  return { waist, hem, width, knee, center: lean * .35, sit, ground };
}

// The embroidered border follows the same scallops as the lower edge.
function border(c, cut, seed, trim, ornate) {
  const { width, knee, hem, sit } = cut;
  const n = ornate ? 8 : 6, dx = (width + knee) / n;
  let x = -width, y = hem - 2;
  c.lineCap = 'butt';
  for (let i = 0; i < n; i++) {
    const next = hem - 2.8 + hash01(seed, i, 26) * 2.8 - (sit && i === 0 ? 2 : 0);
    const mid = (y + next) * .5 + 1;
    curve(c, x, y - 4, x + dx / 2, mid - 4, x + dx, next - 4, '#1c101e52', 5);
    curve(c, x, y - 2, x + dx / 2, mid - 2, x + dx, next - 2, trim, 1);
    if (ornate) {
      c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x + dx / 2, mid - 7);
      c.lineTo(x + dx, next - 4); c.lineTo(x + dx / 2, mid - 2);
      c.closePath(); c.strokeStyle = trim; c.lineWidth = .8; c.stroke();
    }
    x += dx; y = next;
  }
  c.lineCap = 'round';
}

function apron(c, k, sy, cut, lean, smith) {
  const { waist, hem, sit } = cut;
  const end = Math.min(hem + 4, -39);
  const cloth = smith ? k.leather : k.apron;
  const bib = lean*.72;
  for (const side of [-1, 1]) {
    curve(c, lean + side * 12, sy, bib + side * 14, sy + 9, bib + 4 + side * 12, sy + 28, cloth, 3.2);
  }
  c.beginPath(); c.moveTo(bib-10, sy + 21); c.quadraticCurveTo(bib+4, sy + 25, bib+18, sy + 20);
  c.lineTo(21+cut.center, waist); c.quadraticCurveTo(22, waist + 14, sit ? 37 : 28, end - 4);
  c.quadraticCurveTo(10, end, -19, end - 1); c.lineTo(-16+cut.center, waist); c.closePath();
  c.fillStyle = cloth; c.fill();
  c.strokeStyle = '#28181b45'; c.lineWidth = 1.2; c.stroke();
  c.save(); c.clip();
  c.fillStyle = ramp(c, -19, sy + 27, 26, sy + 31, '#23121925', '#fff2bf11', '#38271515', '#fff8d70c');
  c.fillRect(-22, sy + 12, 65, end - sy);
  curve(c, -17, end - 5, 8, end - 4, sit ? 35 : 26, end - 8, '#40201a5c', 1);
  crease(c, -11, waist, 1, waist + 12, -6, end - 1, 6);
  crease(c, 12, waist, 12, waist + 10, 23, end - 5, 5);
  crease(c, -10, sy + 24, -5, sy + 41, 18, sy + 49, 4, true);
  // The bib is rolled and stitched. Aprons crease from the two fasteners.
  curve(c,bib-11,sy+23,bib+4,sy+28,bib+19,sy+22,'#2d142443',1.42);
  curve(c,bib-11,sy+22,bib+4,sy+27,bib+19,sy+21,'#fff1c374',.87);
  for (const side of [-1,1]) {
    const x=bib+4+side*12;
    crease(c,x,sy+24,x-side*2,sy+33,x-side*8,waist,3.4);
    curve(c,x,sy+28,side*17,waist+3,side*17+4,end,'#fff3c439',.91);
  }
  if (smith) {
    c.beginPath();
    for(let i=0;i<12;i++) {
      const x=-12+i*2.6,y=waist+14+Math.sin(i*4)*9;
      c.moveTo(x,y); c.lineTo(x+2,y+5+Math.cos(i*2)*3);
    }
    c.strokeStyle='#ffdbab39'; c.lineWidth=.86; c.stroke();
  }
  c.restore();
  for (const x of [-8, 16]) {
    bead(c,bib+x,sy+25,1.95,k.dark);
    bead(c,bib+x,sy+25,1.53,smith ? k.gold : k.leather);
    bead(c,bib+x-.47,sy+24.55,.63,'#ffecbdb0');
  }
}

function belt(c, k, cut, sash, merchant) {
  const { waist: y, center: x, hem } = cut;
  const leather = sash ? k.trimD : k.leather;
  curve(c, x - 26, y + 2, x, y + 10, x + 26, y + 3, '#160f1a69', 11);
  curve(c, x - 26, y, x, y + 7, x + 26, y + 2, leather, 9);
  curve(c, x - 26, y - 2, x, y + 5, x + 26, y, '#ffe3ab59', 1.4);
  if (sash) {
    curve(c, x - 24, y + 3, x + 1, y + 6, x + 23, y - 2, k.trim, 3.5);
    const end = Math.min(hem - 4, y + 29);
    curve(c, x + 9, y + 4, x + 14, y + 12, x + 9, end, k.trimD, 6);
    curve(c, x + 10, y + 5, x + 16, y + 12, x + 11, end, k.trim, 1.5);
    curve(c, x + 7, end - 3, x + 10, end - 1, x + 12, end - 2, k.gold, .9);
  }
  rosette(c, x + 10, y + 4, 4.7, k.gold, k.dark);
  if (merchant) {
    curve(c, -12, y, -10, y + 6, -11, y + 10, k.dark, 4);
    c.beginPath(); c.moveTo(-16,y+8);
    c.quadraticCurveTo(-11,y+6,-6,y+8); c.bezierCurveTo(-7,y+11,-1,y+13,-4,y+21);
    c.quadraticCurveTo(-11,y+26,-18,y+21); c.bezierCurveTo(-21,y+15,-14,y+11,-16,y+8);
    c.fillStyle = ramp(c,-19,y+14,-2,y+11,k.dark,k.leather,k.dark); c.fill();
    c.strokeStyle=k.dark; c.lineWidth=.84; c.stroke();
    curve(c,-17,y+12,-11,y+20,-5,y+12,k.dark,1.4);
    curve(c,-17,y+11,-11,y+19,-5,y+11,'#fce4c98c',1);
    curve(c,-16,y+16,-18,y+22,-12,y+22,'#fce4c95b',.9);
    bead(c, -11, y + 15, 1.4, k.gold);
  }
}

function mantle(c, k, sy, lean, seed) {
  c.save(); c.translate(lean, sy);
  c.beginPath(); c.moveTo(-33, 8); c.quadraticCurveTo(-31, -8, -9, -6);
  c.quadraticCurveTo(1, 11, 13, -5); c.quadraticCurveTo(30, -5, 31, 11);
  c.quadraticCurveTo(20, 18, 8, 20); c.quadraticCurveTo(-9, 19, -33, 8);
  c.fillStyle = ramp(c,-33,0,32,5,k.leather,k.fur,k.fur,k.leather); c.fill();
  // Root the tufts in the curved capelet. Vary the tips only, so breathing
  // never opens a gap between the fur and the neck.
  for (let i=0;i<29;i++) {
    const x=i*2.05-29;
    const y=19-Math.abs(x-6)*.27;
    const strand=hash01(seed,i,1), sweep=x*.12+strand*3-1.5;
    const tip=y+strand*4;
    c.beginPath(); c.moveTo(x-2,y-8); c.quadraticCurveTo(x-2,y-3,x+sweep,tip);
    c.quadraticCurveTo(x+1.9,y-3,x+1.5,y-8); c.closePath();
    c.fillStyle=k.fur;c.fill();
    curve(c,x-sweep*.3,y-10,x+sweep*.6,y-5,x+sweep,tip,i%2?'#20101f42':'#ffe0ac52',.84);
  }
  rosette(c, 10, 18, 5.4, k.gold, k.trimD);
  c.restore();
}

// The jaw moves with the profile, but the base of the neck stays sewn into
// the neckline. Paint the collar here so beards and veils fall over it.
export function drawNeck(c, P, { Sy, lean, hx, hy, nod }) {
  const { k, look } = P;
  const half = look.female ? 6.2 : 7.6;
  const top = hx - Math.sin(nod)*6 - 1, y = hy + 5;
  const base = lean + 1;
  c.save(); c.translate(base,Sy);
  const x = top-base, h = y-Sy;
  c.beginPath(); c.moveTo(x-half,h);
  c.bezierCurveTo(x-half,h+7,-half-1,-5,-12,-2);
  c.quadraticCurveTo(0,10,12,-2);
  c.bezierCurveTo(half,-4,x+half-1,h+10,x+half,h+1);
  c.closePath();
  c.fillStyle = ramp(c,-half,-4,half,-9,k.skinShadow,k.skinD,k.skin,k.skinD);
  c.fill();
  c.save(); c.clip();
  c.fillStyle = ramp(c,0,h+2,0,2,'#30121b99','#3b1c1c50','#451e1500');
  c.fillRect(-18,h,36,5-h);
  curve(c,x-half+1,h+4,x-4,h+10,4,1,'#f7c38a25',.8);
  c.restore();
  c.beginPath(); c.moveTo(-13,-4); c.quadraticCurveTo(-2,7,12,-3);
  c.lineTo(13,1); c.quadraticCurveTo(1,13,-13,.5); c.closePath();
  c.fillStyle = k.trimD; c.fill();
  curve(c,-13,-3,0,9,12,-2,k.trim,2.2);
  curve(c,-12,-3,0,8,12,-2,'#fff1c473',.75);
  c.restore();
}

export function drawKaftan(c, P, sy, hip, lean) {
  const { k, look, pose, person: { role } } = P;
  const seed = look.seed;
  const cut = coatCut(look, pose, sy, hip, lean);
  const { waist, hem, width, knee, center, sit, ground } = cut;
  const noble = role === 'lord' || role === 'ruler';
  const work = role === 'smith' || role === 'innkeeper', plain = role === 'prisoner';
  c.save(); c.lineJoin = c.lineCap = 'round';
  c.beginPath(); c.moveTo(lean - 9, sy - 4);
  c.bezierCurveTo(lean - 35, sy + 1, lean*.78 - 30, sy + 17, center - 24, waist - 8);
  c.quadraticCurveTo(center - 28, waist - 5, center - 23, waist + 3);
  c.bezierCurveTo(-22, waist + 14, -width - 3, hem - 17, -width, hem - 2);
  c.quadraticCurveTo(-width * .6, hem + 2, -7, hem - 1);
  c.quadraticCurveTo(1, hem + 2, knee * .4, hem - 1);
  c.quadraticCurveTo(knee * .8, hem + 1, knee, hem - 3);
  if (sit) c.bezierCurveTo(knee, hip - 11, 36, hip - 6, center + 23, waist + 3);
  else c.quadraticCurveTo(width * .78, (hem + waist) / 2, center + 23, waist + 3);
  c.quadraticCurveTo(center + 27, waist - 4, center + 24, waist - 8);
  c.bezierCurveTo(lean*.83 + 27, sy + 26, lean + 34, sy + 3, lean + 11, sy - 4);
  c.quadraticCurveTo(lean, sy + 5, lean - 9, sy - 4);
  c.closePath(); c.fillStyle = k.main; c.fill();
  c.strokeStyle = k.ink || '#1b101f40'; c.lineWidth = 1.4; c.stroke();
  c.save(); c.clip();
  if (k.glint) {
    c.strokeStyle = ramp(c,lean+28*k.side,sy,lean,sy+37,k.glint,'#ffe4b900');
    c.lineWidth = 3.2; c.stroke();
  }
  // The overlap of the two front panels pulls across the lap when seated.
  if (look.robe && !work && !plain) {
    const edge = sit ? 30 : 11 + hash01(seed, 77) * 12;
    c.beginPath(); c.moveTo(9, waist);
    c.quadraticCurveTo(9, waist + (hem - waist) * .38, edge, hem);
    c.lineTo(54, hem); c.lineTo(42, waist); c.closePath();
    c.fillStyle = '#1e102222'; c.fill();
    curve(c, 9, waist, 9, waist + (hem - waist) * .38, edge, hem, k.trimD, 2.5);
    curve(c, 10, waist, 10, waist + (hem - waist) * .38, edge + 1, hem, '#fff3c360', .9);
  }
  if (!plain && !ground && role!=='guard') border(c, cut, seed, k.trim, noble || look.robe || role === 'bard');
  // From the sash towards gravity, or around the bent knee when seated.
  for (let i = -2; i <= 2; i++) {
    const u = hash01(seed, i, 12), v = hash01(seed, i, 54);
    const x = i * 8 + u * 4, y = waist + 5, base = i * width * .37 + v * 7;
    crease(c, x, y, x + (sit ? 7 : -5) + u * 9, y + (hem - y) * .42,
      base + (sit ? 9 : 0), hem + v * 12, k.side * (3 + u * 4));
  }
  for (let i = 0; i < 4; i++) {
    const u = hash01(seed, i, 29), side = i % 2 ? -1 : 1;
    const y = waist - 6 - i * 6;
    crease(c, center + 26 * side, y, 13 * side, y + u * 8, -side * (6 + u * 12), y - u * 10, 3.8, true);
  }
  crease(c, lean - 22, sy + 2, -7, sy + 29, 18, sy + 40, 5, true);
  if (role === 'guard') {
    // Cut the mail to a curved skirt above the hem. The surcoat and its
    // binding bend with the chest rather than ending in straight rectangles.
    const lower = hem-13;
    c.save(); c.beginPath(); c.moveTo(lean-40,sy-5);
    c.lineTo(lean+40,sy-5); c.lineTo(40,lower-6);
    c.quadraticCurveTo(4,lower+6,-40,lower-6); c.closePath();
    c.fillStyle=ramp(c,-28,sy,28,sy,k.metalD,k.metal,k.metalD,k.metal);
    c.fill(); c.clip();
    c.beginPath();
    for (let j=0;sy+5+j*5.65<lower+4;j++) for (let i=-6;i<6;i++) {
      const x=6*i+3*(j%2), y=sy+5+j*5.65-.003*x*x;
      c.moveTo(x,y); c.quadraticCurveTo(x+3,y+5,x+6,y);
    }
    c.strokeStyle='#1c122585'; c.lineWidth=1.83; c.stroke();
    c.strokeStyle='#fff5cf69'; c.lineWidth=.79; c.stroke();
    c.restore();
    curve(c,-40,lower-6,4,lower+6,40,lower-6,k.mainD,2.2);
    curve(c,-40,lower-4,4,lower+8,40,lower-4,'#fff3c389',.85);
    c.beginPath(); c.moveTo(lean-13,sy-4);
    c.quadraticCurveTo(-6,waist-20,-12,hem);
    c.quadraticCurveTo(7,hem+1,19,hem-2);
    c.quadraticCurveTo(12,waist+4,lean+20,sy-4); c.closePath();
    c.fillStyle=ramp(c,-11,sy,20,sy,k.mainD,k.main,k.main,k.mainD); c.fill();
    c.strokeStyle=k.trim;c.lineWidth=1.7;c.stroke();
    crease(c,0,waist,-4,waist+13,4,hem,4);
    curve(c,lean-9,sy-3,2,sy+20,lean+13,sy-4,k.mainD,3.5);
    border(c,cut,seed,k.trim,true);
    rosette(c, 5, sy + 29, 8, k.trim, k.mainD);
  } else if (!plain) {
    c.beginPath(); c.moveTo(lean - 12, sy - 4); c.lineTo(9, sy + 24);
    c.lineTo(lean + 15, sy - 4); c.fillStyle = k.mainD; c.fill();
    curve(c, lean + 14, sy - 2, 13, sy + 12, 8, sy + 24, k.trimD, 4);
    curve(c, lean - 14, sy - 3, -8, sy + 12, 10, sy + 24, k.trim, 3);
    if (!work) {
      curve(c, 10, sy + 24, 13, sy + 41, 9, waist, k.trimD, 3);
      for (let i=0;i<4;i++) {
        const y=sy+26+i*9;
        if (noble || role==='merchant' || role==='lady') {
          curve(c,3,y,9,y+1,16,y,k.trimD,2.3);
          curve(c,3,y-.53,9,y+.47,16,y-.53,k.trim,.89);
        }
        bead(c,9,y+.45,1.96,k.trimD);
        bead(c,9,y,1.62,k.gold);
        bead(c,8.5,y-.56,.68,'#fff5d7a1');
      }
    }
  }
  // Broad grazing light over the cloth, with no bright axial stripe.
  const fire = Math.min(.18, .065 + k.rim * .16);
  c.fillStyle = ramp(c, -31 * k.side, sy, 31 * k.side, sy + 6,
    '#180d203b', '#160d191d', '#dfbf8f08', 'rgba(255,205,137,' + fire + ')');
  c.fillRect(-56, sy - 6, 112, hem - sy + 10);
  if (!work) belt(c, k, cut, look.female && !plain, role === 'merchant');
  c.restore();
  if (work) {
    apron(c, k, sy, cut, lean, role === 'smith');
    c.save(); c.beginPath(); c.rect(center - 24, waist - 6, 48, hem - waist + 4); c.clip();
    belt(c, k, cut, look.female, false);
    c.restore();
  }
  c.restore();
  if (noble) mantle(c, k, sy, lean, seed);
}
