// Sancak — the tournament sand. A painted arena in the town's own style (stands, the lord's box, banners, a crowd
// that rises and falls with the fight) and two fighters drawn limb by limb who act out every exchange the rules
// decide. The scene only shows: the flow and the rules live in ui/tournament.js and sim/tourney.js.
// Imports in Node without touching the DOM; everything browser-only happens inside openTourneyScene.
import { tx as TXb } from '../i18n/index.js';
import { RNG, hash, clamp, lerp } from '../core/rng.js';
import { solarHour } from '../sim/calendar.js';
import { braid, pennant, ramp, rosette, skyline, volume } from './atelier.js';
import { drawWeapon, drawHead, grasp } from './armoury.js';
import { spectator } from '../gfx/gallery.js';
import { brush } from '../gfx/folio.js';
import { CULTURES } from '../data/cultures.js';

const Tt = s => TXb(s);

// ---------------------------------------------------------------------------------------------
// colour helpers
export function hexRgb(h) {
  if (typeof h !== 'string') return [120, 40, 40];
  let s = h.replace('#', '').trim();
  if (s.length === 3) s = s.split('').map(c => c + c).join('');
  const n = parseInt(s.slice(0, 6), 16);
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [120, 40, 40];
}
const rgb = (c, a = 1) => a >= 1 ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const shade = (c, t) => t >= 0 ? mix(c, [255, 246, 228], t) : mix(c, [14, 11, 8], -t);
const skinRgb = s => mix([96, 62, 40], [238, 204, 176], clamp(s, 0, 1));
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
const easeOut = t => t < 0 ? 0 : t > 1 ? 1 : 1 - (1 - t) * (1 - t);

// How each realm builds its arena: what the stands are made of, the canopy cloth, what rises behind them.
export const ARENA_STYLE = {
  west: { stand: 'timber', wood: [112, 82, 52], cloth: 'stripe', back: 'castle', stone: [150, 142, 128], sand: [196, 170, 124] },
  north: { stand: 'timber', wood: [92, 70, 48], cloth: 'plain', back: 'hall', stone: [120, 118, 112], sand: [170, 152, 118] },
  empire: { stand: 'stone', wood: [120, 92, 60], cloth: 'stripe', back: 'columns', stone: [214, 200, 172], sand: [206, 182, 136] },
  desert: { stand: 'stone', wood: [126, 96, 62], cloth: 'scallop', back: 'domes', stone: [214, 182, 136], sand: [222, 192, 142] },
  steppe: { stand: 'felt', wood: [126, 98, 64], cloth: 'felt', back: 'yurts', stone: [168, 150, 120], sand: [192, 172, 124] },
  forest: { stand: 'timber', wood: [96, 76, 50], cloth: 'plain', back: 'trees', stone: [118, 112, 100], sand: [168, 148, 110] },
  highland: { stand: 'timber', wood: [104, 80, 56], cloth: 'check', back: 'mountains', stone: [132, 128, 120], sand: [176, 158, 120] },
};

// ---------------------------------------------------------------------------------------------
// The fighter: a side-on figure built from joints. Units: a man is ~180 tall, feet at y=0, facing +x.
const BODY = { thigh: 44, shin: 44, torso: 54, neck: 7, head: 12.5, upper: 30, fore: 28 };
// Poses: angles from straight down (0), forward is positive (π/2 points ahead, π points up).
// a/b = front (near, shield) and back (far, weapon) limbs. wpn is the weapon's own angle.
const P = {
  idle: { x: 0, crouch: 0, lean: 0.06, head: 0, fT: 0.22, fS: -0.02, bT: -0.18, bS: -0.06, fU: 0.55, fF: 1.25, bU: 0.25, bF: 0.85, wpn: 2.2, fall: 0 },
  guard: { x: 0, crouch: 7, lean: 0.14, head: 0.05, fT: 0.42, fS: 0.02, bT: -0.32, bS: -0.14, fU: 0.85, fF: 1.45, bU: 0.45, bF: 1.45, wpn: 2.0, fall: 0 },
  back: { x: -18, crouch: 9, lean: -0.04, head: -0.02, fT: 0.3, fS: 0.0, bT: -0.42, bS: -0.2, fU: 1.0, fF: 1.75, bU: 0.35, bF: 1.2, wpn: 2.5, fall: 0 },
  windup: { x: 4, crouch: 6, lean: -0.08, head: 0.04, fT: 0.38, fS: 0.04, bT: -0.3, bS: -0.12, fU: 0.95, fF: 1.5, bU: 2.7, bF: 3.05, wpn: 3.9, fall: 0 },
  strike: { x: 34, crouch: 10, lean: 0.36, head: 0.12, fT: 0.7, fS: 0.0, bT: -0.55, bS: -0.3, fU: 0.6, fF: 1.0, bU: 1.45, bF: 1.7, wpn: 2.0, fall: 0 },
  thrustPrep: { x: -2, crouch: 8, lean: -0.02, head: 0.02, fT: 0.36, fS: 0.02, bT: -0.36, bS: -0.16, fU: 0.95, fF: 1.5, bU: 0.6, bF: 1.25, wpn: 1.62, fall: 0 },
  thrust: { x: 30, crouch: 9, lean: 0.3, head: 0.08, fT: 0.68, fS: 0.0, bT: -0.55, bS: -0.28, fU: 1.1, fF: 1.55, bU: 1.35, bF: 1.58, wpn: 1.6, fall: 0 },
  block: { x: -6, crouch: 10, lean: -0.02, head: -0.08, fT: 0.4, fS: 0.04, bT: -0.36, bS: -0.18, fU: 1.35, fF: 2.25, bU: 0.6, bF: 1.4, wpn: 2.7, fall: 0 },
  // Keep the defeated contestant's blade outside the incoming torso, with
  // the forward arm high enough to take the blow on the buckler.
  parry: { x: -2, crouch: 9, lean: -.08, head: -.12, fT: .41, fS: .05, bT: -.4, bS: -.2, fU: .92, fF: 1.65, bU: .48, bF: 1.62, wpn: 2.86, fall: 0 },
  stagger: { x: -26, crouch: 4, lean: -0.38, head: -0.35, fT: 0.12, fS: -0.1, bT: -0.5, bS: -0.25, fU: 0.25, fF: 0.75, bU: -0.35, bF: 0.15, wpn: 0.9, fall: 0 },
  down: { x: -40, crouch: 0, lean: -0.12, head: 0.25, fT: 0.42, fS: -0.3, bT: 0.12, bS: 0.05, fU: 2.2, fF: 2.6, bU: 2.4, bF: 2.9, wpn: 3.4, fall: 1 },
  victory: { x: 0, crouch: 0, lean: -0.1, head: -0.24, fT: 0.2, fS: 0.0, bT: -0.2, bS: -0.06, fU: 0.45, fF: 0.9, bU: 2.3, bF: 2.75, wpn: 2.95, fall: 0 },
  salute: { x: 0, crouch: 0, lean: 0.02, head: 0.06, fT: 0.18, fS: 0.0, bT: -0.16, bS: -0.04, fU: 0.4, fF: 1.0, bU: 1.0, bF: 2.6, wpn: 3.1, fall: 0 },
  lunge: { x: 30, crouch: 22, lean: 0.62, head: 0.25, fT: 0.95, fS: 0.15, bT: -0.6, bS: -0.45, fU: 1.4, fF: 1.55, bU: 1.3, bF: 1.5, wpn: 1.5, fall: 0 },
  crouch: { x: 0, crouch: 20, lean: 0.4, head: 0.18, fT: 0.65, fS: 0.05, bT: -0.45, bS: -0.35, fU: 1.0, fF: 1.25, bU: 0.95, bF: 1.25, wpn: 1.5, fall: 0 },
  sweepPrep: { x: -4, crouch: 10, lean: -0.15, head: 0.0, fT: 0.4, fS: 0.04, bT: -0.36, bS: -0.16, fU: 2.0, fF: 2.4, bU: 2.1, bF: 2.6, wpn: 4.6, fall: 0 },
  sweep: { x: 32, crouch: 12, lean: 0.3, head: 0.1, fT: 0.7, fS: 0.02, bT: -0.55, bS: -0.3, fU: 1.6, fF: 1.7, bU: 1.6, bF: 1.75, wpn: 1.6, fall: 0 },
  thrown: { x: -30, crouch: 0, lean: -0.6, head: -0.4, fT: 0.9, fS: 0.6, bT: 0.6, bS: 0.5, fU: 2.0, fF: 2.3, bU: 2.2, bF: 2.6, wpn: 2.5, fall: 0.85 },
};
const POSE_KEYS = Object.keys(P.idle);
export function blendPose(a, b, t) { const o = {}; for (const k of POSE_KEYS) o[k] = lerp(a[k], b[k], t); return o; }
export const POSES = P;

const dir = a => [Math.sin(a), Math.cos(a)];
// Two-bone reach: elbow placed so the hand lands on the target (falls back to straight reach when too far).
function reach(sx, sy, tx, ty, l1, l2, bendSign = 1, slack = .01) {
  const dx = tx - sx, dy = ty - sy; let d = Math.hypot(dx, dy) || 1;
  const dd = Math.min(d, l1 + l2 - slack);
  const a = Math.atan2(dy, dx), c = clamp((l1 * l1 + dd * dd - l2 * l2) / (2 * l1 * dd), -1, 1), off = Math.acos(c) * bendSign;
  const ex = sx + Math.cos(a + off) * l1, ey = sy + Math.sin(a + off) * l1;
  const k = dd / d; return [ex, ey, sx + dx * k, sy + dy * k];
}

// what a fighter wears and carries, by realm and by luck
export function fighterLook(e, disc) {
  const r = new RNG(hash(e.look || 1, 77));
  const cul = CULTURES[e.culture] ? e.culture : 'west';
  const C = CULTURES[cul].colors.map(hexRgb);
  const team = hexRgb(e.color);
  const genes = e.hero?.genes ?? e.genes;
  const female = !!(e.hero?.female ?? e.female ?? (genes?.sex === 'f'));
  // Keep the draw order stable when a portrait overrides the seeded fallback.
  const tone = lerp(CULTURES[cul].skin?.[0] ?? 0.7, CULTURES[cul].skin?.[1] ?? 0.9, r.next());
  const tint = r.pick(CULTURES[cul].hair || ['#3a2a1c']);
  const skin = skinRgb(Number.isFinite(genes?.skin) ? genes.skin : tone);
  const age = Number.isFinite(e.age) ? e.age : 28;
  const greyAge = Number.isFinite(genes?.greyAge) ? genes.greyAge : 46;
  const hair = mix(hexRgb(genes?.hairColor || tint), [203,195,182], .82 * ease((age-greyAge+6)/28));
  const beard = !female && r.chance(0.6);
  return {
    seed: e.look || 1, genes, age, longBeard: !female && ['long','braided','forked'].includes(genes?.beard), culture: cul, weapon: disc.weapon, team, trim: shade(C[2] || [220, 200, 160], -0.1), dark: shade(C[3] || [60, 50, 40], -0.35),
    skin, hair, beard: genes?.beard ? !female && genes.beard !== 'none' : beard, female,
    shield: ['axe', 'sword', 'spear'].includes(disc.weapon),
    steel: [168 + r.int(-8, 8), 170, 172], leather: [r.int(84, 104), r.int(58, 70), r.int(36, 46)],
    plume: shade(team, 0.25), size: r.float(0.96, 1.05), bulk: r.float(0.92, 1.12),
  };
}

// limb: a tapered capsule between two joints
function limb(g, x1, y1, x2, y2, w1, w2, fill, edge) {
  const a = Math.atan2(y2 - y1, x2 - x1), px = -Math.sin(a), py = Math.cos(a);
  g.beginPath();
  g.moveTo(x1 + px * w1 / 2, y1 + py * w1 / 2); g.lineTo(x2 + px * w2 / 2, y2 + py * w2 / 2);
  g.arc(x2, y2, w2 / 2, a + Math.PI / 2, a - Math.PI / 2, true);
  g.lineTo(x1 - px * w1 / 2, y1 - py * w1 / 2);
  g.arc(x1, y1, w1 / 2, a - Math.PI / 2, a + Math.PI / 2, true);
  g.closePath(); g.fillStyle = fill; g.fill();
  g.fillStyle = ramp(g, x1 - px*w1/2, y1 - py*w1/2, x1 + px*w1/2, y1 + py*w1/2,
    '#110e1f99', '#3721342f', '#ffeab431', '#170d2377');
  g.fill();
  if (edge) { g.lineWidth = 1.3; g.strokeStyle = edge; g.stroke(); }
}

// Resolve the pose in body space, before facing, camera and fall transforms.
// Feet set the stance width. Lower the hips when necessary to keep both legs
// within reach without telescoping their shins or reversing a knee.
export function fighterJoints(L, pose) {
  const { thigh, shin, upper, fore, torso } = BODY;
  const ankle = -5;
  const front = Math.sin(pose.fT) * thigh + Math.sin(pose.fS) * shin;
  const back = Math.sin(pose.bT) * thigh + Math.sin(pose.bS) * shin;
  const depth = Math.sqrt(Math.max(0, (thigh + shin - .02) ** 2 - Math.max(front**2, back**2)));
  const hipY = ankle - Math.min(depth, thigh + shin - pose.crouch);
  const fl = reach(0, hipY, front, ankle - (pose.frontLift || 0), thigh, shin, -1);
  const bl = reach(0, hipY, back, ankle - (pose.backLift || 0), thigh, shin, -1);
  const [tx, ty] = dir(Math.PI - pose.lean);
  const nx = tx * torso, ny = hipY + ty * torso;
  const shX = tx * (torso - 6), shY = hipY + ty * (torso - 6);
  const bShX = shX - 3, bShY = shY - 2, fShX = shX + 3, fShY = shY + 1;
  function arm(sx, sy, u, v) {
    const x = sx + upper * Math.sin(u), y = sy + upper * Math.cos(u);
    return [x, y, x + fore * Math.sin(v), y + fore * Math.cos(v)];
  }
  let ba = arm(bShX, bShY, pose.bU, pose.bF);
  let fa = arm(fShX, fShY, pose.fU, pose.fF);
  const two = L.weapon === 'greatsword' || L.weapon === 'poleaxe' || L.weapon === 'spear' && !L.shield;
  if (two) {
    // Project the pair of hands together. Limiting only one arm makes its
    // fingers detach on long reaches. Both elbows bend below the arm line.
    const offset = L.weapon === 'greatsword' ? -14 : 30;
    const dx = Math.sin(pose.wpn) * offset, dy = Math.cos(pose.wpn) * offset;
    fa = reach(fShX, fShY, ba[2] + dx, ba[3] + dy, upper, fore, 1, 2);
    ba = reach(bShX, bShY, fa[2] - dx, fa[3] - dy, upper, fore);
  }
  return { hipY, nx, ny, shX, shY, fl, bl, ba, fa, fShX, fShY, bShX, bShY, two };
}

// The whole figure at (x, y) on the sand, scale s, facing f (1 right, -1 left).
export function drawFighter(g, L, pose, x, y, s, f, opts = {}) {
  const { flash = 0, hurt = 0 } = opts;
  g.save();
  g.translate(x + pose.x * f * s, y); g.scale(f * s * L.size, s * L.size);
  // Fall around the heels so the hem meets the sand at the end.
  if (pose.fall > 0) { g.translate(-10, -pose.fall * 3); g.rotate(-pose.fall * 1.5); g.translate(10, 0); }
  const bulk = L.bulk;
  const { hipY, nx, ny, shX, shY, fl, bl, ba, fa, fShX, fShY, bShX, bShY, two } = fighterJoints(L, pose);
  const team = rgb(shade(L.team, hurt * 0.2)), teamLo = rgb(shade(L.team, -0.32)), teamHi = rgb(shade(L.team, 0.22));
  const trou = rgb(L.dark), trouLo = rgb(shade(L.dark, -0.3)), boot = rgb(shade(L.leather, -0.45));
  const skin = rgb(L.skin), skinLo = rgb(shade(L.skin, -0.25));
  const steel = rgb(L.steel), steelLo = rgb(shade(L.steel, -0.35));
  const cul = L.culture;

  // Draw both thighs beneath the hem. Shaft and buckles turn with each
  // shin while the stitched sole stays parallel to the contact plane.
  function leg([kx, ky, ax, ay], near) {
    const cloth = near ? trou : trouLo;
    limb(g, 0, hipY, kx, ky, 16 * bulk, 12 * bulk, cloth);
    limb(g, kx, ky, ax, ay - 1, 12 * bulk, 8, cloth);
    g.save(); g.translate(kx,ky); g.rotate(Math.atan2(ay-ky,ax-kx)-Math.PI/2);
    const {fill,line}=brush(g);
    fill('#1a141d4d','M-5 -2 Q1 1 6 -1 L5 3 Q2 5 -5 -2');
    fill('#ffeabc2b','M-5 8 Q-2 4 4 4 Q1 5 -5 8');
    fill('#1a141d3b','M-5 8 Q2 7 5 6 Q4 10 -4 10');
    line('#ffe8b430',.5,-4,11,3,13);
    g.restore();
    g.save(); g.translate(ax, ay);
    g.save(); g.rotate(Math.atan2(ay-ky,ax-kx)-Math.PI/2);
    g.fillStyle = ramp(g, -6, 0, 6, 0, '#241619',near ? '#704227' : '#53311f','#351d19');
    g.beginPath(); g.moveTo(-6,-25); g.lineTo(6,-25); g.lineTo(4.5,0); g.lineTo(-4.5,0); g.closePath(); g.fill();
    for (let j = 0; j < 3; j++) {
      g.fillStyle = near ? '#aa7748' : '#86532b'; g.fillRect(-6+j*.4,-25+j*7,12-j*.8,1.35);
      g.fillStyle = near ? '#eca94e' : '#c88742'; g.fillRect(2,-25+j*7,2,2);
    }
    fill('#452418','M-6 -26 Q-4 -23 6 -25 L6 -20 Q1 -18 -6 -22Z');
    fill(null,'M-6 -25 Q-3 -22 6 -24 M-4 -9 Q0 -6 5 -7 M-4 -5 Q-2 -4 4 -5','#ecad677a',.62);
    line('#24151699',.75,-3,-19,-2,-6);
    for(let j=0;j<3;j++){
      g.strokeStyle='#f1c97c';g.lineWidth=.56;
      g.strokeRect(1.5,-25+j*7,2.5,2.35);
    }
    g.restore();
    g.fillStyle = ramp(g, 0,-6,0,5,near ? '#61351f' : '#462718',boot,'#1b0f0d');
    g.beginPath(); g.moveTo(-4.8,-4); g.lineTo(4,-4); g.quadraticCurveTo(5,0,11,0);
    g.quadraticCurveTo(15,0,14,4); g.lineTo(-5,4); g.closePath(); g.fill();
    g.fillStyle = '#261310'; g.fillRect(-5,3.5,19,1.5);
    fill(null,'M-3 3 L13 3 M1 -2 Q5 2 6 2','#c08752',.56);
    fill('#eab17551','M6 0 Q13 -1 13 2 Q10 .5 6 1Z');
    g.restore();
  }
  leg(bl, false);
  leg(fl, true);

  const weaponFar = () => {
    if (L.weapon === 'wrestle') return;
    drawWeapon(g, L, L.weapon, ba[2], ba[3], pose.wpn);
  };
  if (!two) weaponFar();
  limb(g, bShX, bShY, ba[0], ba[1], 12 * bulk, 10 * bulk, L.weapon === 'wrestle' ? skinLo : cul === 'desert' ? rgb(shade(L.trim, -0.15)) : teamLo);
  limb(g, ba[0], ba[1], ba[2], ba[3], 10 * bulk, 8, L.weapon === 'wrestle' ? skinLo : rgb(shade(L.leather, -0.2)));
  if (two) weaponFar();
  grasp(g,L,ba,pose.wpn,false);

  // torso: the cloth or armour of the realm
  const tw = 30 * bulk;
  g.save(); g.translate(0, hipY); g.rotate(pose.lean);
  const tunic = (top, bot, w1, w2, fill, edge) => {
    g.beginPath();
    if(top===0){
      g.moveTo(-w1/2,0); g.lineTo(w1/2,0);
      g.lineTo(w2/2,bot); g.quadraticCurveTo(0,bot+3,-w2/2,bot);
    } else {
      g.moveTo(-w1/2,top+7);
      g.quadraticCurveTo(-w1*.44,top-5,0,top-2);
      g.quadraticCurveTo(w1*.5,top-3,w1*.5,top+7);
      g.bezierCurveTo(w1*.66,top+18,w2*.32,bot-24,w2*.5,bot);
      g.quadraticCurveTo(0,bot+3,-w2*.5,bot);
      g.bezierCurveTo(-w2*.32,bot-24,-w1*.65,top+18,-w1*.5,top+7);
    }
    g.closePath(); g.fillStyle = fill; g.fill();
    volume(g, -w1/2, top, w1, fill === steel);
    if (edge) { g.strokeStyle = edge; g.lineWidth = 1.2; g.stroke(); }
    if (fill === steel) return; // Preserve the mail silhouette for the rings.
    g.save(); g.clip();
    if (fill !== skin && top<0) {
      for(let i=0;i<6;i++){
        const y=top+7+i*6.3;
        g.beginPath();g.moveTo(-w1/2,y);
        g.quadraticCurveTo(-w1*.18,y+6,w1*.28,y+9-i);
        g.quadraticCurveTo(-w1*.19,y+10,-w1/2,y+3);
        g.fillStyle='#200e191e';g.fill();
        g.strokeStyle='#ffe0a424';g.lineWidth=.46;g.stroke();
      }
    }
    if (fill === team && bot > 5) {
      for (let i = -2; i <= 2; i++) {
        g.fillStyle = '#1a0d223b'; g.beginPath(); g.moveTo(i*4, -8);
        g.lineTo(i*7-4, bot); g.lineTo(i*7+1, bot); g.fill();
      }
      braid(g, -w2/2, bot-6, w2, 4);
    }
    g.restore();
  };
  if (L.weapon === 'wrestle') {
    // bare-chested, leather breeches to the knee
    tunic(-BODY.torso + 2, 4, tw + 4, tw - 2, skin, skinLo);
    if (L.female) tunic(-BODY.torso + 2, 0, tw + 4, tw, team, teamLo);
    else {
      g.fillStyle = 'rgba(63,27,18,.14)'; g.beginPath(); g.ellipse(4, -BODY.torso + 22, 9, 6, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#5327184f'; g.lineWidth = .9;
      g.beginPath(); g.moveTo(3,-28); g.quadraticCurveTo(-1,-20,3,-13); g.moveTo(2,-22); g.lineTo(9,-22); g.stroke();
    }
    g.fillStyle = rgb(shade(L.leather, 0.05)); g.fillRect(-tw / 2 - 2, -6, tw + 4, 18);
    g.fillStyle = team; g.fillRect(-tw / 2 - 2, -11, tw + 4, 9); braid(g,-tw/2-2,-9,tw+4,4); g.beginPath(); g.moveTo(tw / 2 - 4, -4); g.lineTo(tw / 2 + 4, 12); g.lineTo(tw / 2 - 2, 12); g.closePath(); g.fill(); // the kuşak: the belt both grip
  } else {
    if (cul === 'north' || cul === 'west') { // mail under the cloth
      tunic(-BODY.torso + 2, 22, tw + 2, tw + 10, steel, steelLo);
      g.save(); g.clip();
      g.strokeStyle = 'rgba(30,30,34,.35)'; g.lineWidth = 0.8;
      g.beginPath();
      for(let row=0;row<22;row++){
        for(let xx=-tw*.5-6;xx<tw*.5+7;xx+=3.4){
          const x=xx+(row%2)*1.7,y=-48+row*3.2;
          g.moveTo(x+1.4,y);g.arc(x,y,1.4,0,Math.PI);
        }
      }
      g.stroke();
      g.restore();
    }
    if (cul === 'west') tunic(-BODY.torso + 4, 26, tw - 4, tw + 12, team, teamLo);           // the surcoat
    else if (cul === 'north') tunic(-BODY.torso + 10, 8, tw - 2, tw + 4, team, teamLo);
    else if (cul === 'empire') {                                                             // lamellar and strips
      tunic(-BODY.torso + 2, 0, tw + 2, tw, rgb([168, 132, 76]), rgb([98, 74, 40]));
      g.strokeStyle = 'rgba(70,48,22,.55)'; g.lineWidth = 0.8;
      for (let yy = -BODY.torso + 8; yy < 0; yy += 4.5) { g.beginPath(); g.moveTo(-tw / 2, yy); g.lineTo(tw / 2, yy); g.stroke(); }
      for (let i = -3; i <= 3; i++) { g.fillStyle = i % 2 ? team : teamLo; g.fillRect(i * 4.4 - 2, 0, 4, 16); }
    } else if (cul === 'steppe') { tunic(-BODY.torso + 2, 30, tw + 2, tw + 16, team, teamLo); g.strokeStyle = rgb(L.trim); g.lineWidth = 2.2; g.beginPath(); g.moveTo(3, -BODY.torso + 4); g.lineTo(-2, 30); g.stroke(); }
    else if (cul === 'desert') { // the robe, a sleeveless coat in the fighter's colours open over it, a broad sash
      tunic(-BODY.torso + 2, 34, tw + 2, tw + 18, rgb(shade(L.trim, 0.1)), rgb(shade(L.trim, -0.3)));
      tunic(-BODY.torso + 4, 30, tw - 8, tw + 8, team, teamLo); g.fillStyle = rgb(shade(L.trim, 0.1)); g.fillRect(3, -BODY.torso + 6, 6, BODY.torso + 22);
      g.fillStyle = teamHi; g.fillRect(-tw / 2 - 2, -10, tw + 5, 9); g.beginPath(); g.moveTo(-tw / 2 + 2, -2); g.lineTo(-tw / 2 - 4, 16); g.lineTo(-tw / 2 + 4, 15); g.closePath(); g.fill(); }
    else if (cul === 'forest') { tunic(-BODY.torso + 2, 18, tw + 2, tw + 8, rgb(shade(L.leather, 0.12)), rgb(shade(L.leather, -0.3))); g.fillStyle = team; g.beginPath(); g.moveTo(-tw / 2, -BODY.torso + 4); g.lineTo(tw / 2, -BODY.torso + 4); g.lineTo(0, -BODY.torso + 16); g.closePath(); g.fill(); }
    else if (cul === 'highland') {
      // Woven sash and pleated hem
      tunic(-BODY.torso + 2, 6, tw + 2, tw, rgb([226, 216, 192]), rgb([150, 136, 110]));
      g.save(); g.beginPath(); g.moveTo(-tw / 2, -BODY.torso + 2); g.lineTo(-tw / 2 + 10, -BODY.torso + 2); g.lineTo(tw / 2 + 4, 0); g.lineTo(tw / 2 - 8, 6); g.closePath(); g.fillStyle = team; g.fill(); g.clip();
      g.strokeStyle = rgb(shade(L.team, -0.45)); g.lineWidth = 1.4; for (let i = -40; i < 40; i += 6) { g.beginPath(); g.moveTo(i, -60); g.lineTo(i + 40, 10); g.stroke(); }
      g.restore();
      tunic(0, 26, tw, tw + 10, team, teamLo);                                               // the kilt
      g.strokeStyle = rgb(shade(L.team, -0.45)); g.lineWidth = 1; for (let i = -tw / 2 + 2; i < tw / 2; i += 5) { g.beginPath(); g.moveTo(i, 2); g.lineTo(i + 2, 20); g.stroke(); }
    }
    // Crossed facing, brooch and a studded belt.
    g.strokeStyle = '#321b18a8'; g.lineWidth = 4; g.beginPath();
    g.moveTo(-tw*.39,-BODY.torso+5); g.lineTo(tw*.4,-4); g.stroke();
    g.strokeStyle = '#e3ab65'; g.lineWidth = .8; g.stroke();
    rosette(g, 2, -30, 5, '#edc275', teamLo);
    // belt
    if (cul !== 'desert') { g.fillStyle = rgb(shade(L.leather, -0.4)); g.fillRect(-tw / 2 - 1, -4, tw + 3, 5);
    g.fillStyle = rgb([196, 162, 82]); g.fillRect(-2, -4, 5, 5);
    for (let i = -2; i <= 2; i++) g.fillRect(i*6, -2.5, 1.4, 1.4); }
  }
  if (cul === 'north' && L.weapon !== 'wrestle') {
    g.save(); g.translate(0,-BODY.torso+4);
    const b=brush(g);
    b.fill(b.grad(-7,8,'#ccb288','#725241','#362221'),'M-19 5 Q-20 -8 0 -7 Q19 -8 20 4 L14 3 L13 7 L1 5 L-8 10 L-7 6 L-17 9 L-15 5Z');
    for(let i=0;i<24;i++){
      const x=i*1.5-17;
      b.line(i%2?'#ffdfa367':'#27141773',.74,x,-4+x*x*.012,x-2,1,x-4,4+Math.sin(i*74)*2);
    }
    g.restore();
  }
  g.restore();

  // head and helmet
  const [hx, hy] = (() => { const [a, b] = dir(Math.PI - pose.lean - pose.head * 0.5); return [nx + a * (BODY.neck + BODY.head), ny + b * (BODY.neck + BODY.head)]; })();
  limb(g, nx, ny + 5, hx, hy + 4, 14 * bulk, 11, skinLo);
  g.save(); g.translate(hx, hy); g.rotate(pose.lean + pose.head);
  drawHead(g,L);
  g.restore();

  // near arm: the shield or the second blade, or the grappling hand
  limb(g, fShX, fShY, fa[0], fa[1], 12.5 * bulk, 10.5 * bulk, L.weapon === 'wrestle' ? skin : cul === 'desert' ? rgb(shade(L.trim, 0.05)) : (cul === 'empire' || cul === 'highland') ? skin : team, L.weapon === 'wrestle' ? skinLo : cul === 'desert' ? null : teamLo);
  limb(g, fa[0], fa[1], fa[2], fa[3], 10.5 * bulk, 8.5, L.weapon === 'wrestle' || cul === 'empire' || cul === 'highland' ? skin : rgb(shade(L.leather, -0.1)));
  if (L.weapon !== 'wrestle') {
    g.save(); g.translate(fa[2], fa[3]); g.rotate(Math.atan2(fa[3]-fa[1],fa[2]-fa[0]));
    g.fillStyle = ramp(g, 0,-5,0,5,'#2b1920','#985830','#4a2623'); g.fillRect(-23,-5,18,10);
    const band = ramp(g,0,-5,0,5,'#593119','#ffdf98','#c19851','#5a351c');
    for(let i=0;i<3;i++){
      const x=-22+i*7;
      g.fillStyle=band;g.fillRect(x,-5.1,1.6,10.2);
      g.fillStyle='#432320';g.fillRect(x+.42,-.7,.78,.8);
      if(i<2) {
        g.strokeStyle='#db9a5c77';g.lineWidth=.54;
        g.beginPath();g.moveTo(x+2,-3);g.lineTo(x+6,2);g.moveTo(x+2,2);g.lineTo(x+6,-3);g.stroke();
      }
    }
    g.restore();
  }
  if (L.weapon === 'twinsabre') drawWeapon(g, L, 'twinsabre', fa[2], fa[3], pose.fF + 0.35);
  grasp(g,L,fa,L.weapon==='twinsabre'?pose.fF+.35:pose.wpn,true);
  if(L.weapon!=='wrestle'){
    g.save();g.translate(fShX,fShY);g.rotate(-pose.fU);
    const b=brush(g);
    const pad = cul==='west'||cul==='empire'||cul==='north';
    b.fill(ramp(g,-9,0,9,0,...(pad?['#342731',steel,'#fff1d3','#6b7078','#372935']:[teamLo,team,teamHi,teamLo])),
      'M-10 1 Q-10 -11 1 -10 Q10 -9 10 1 L9 6 Q0 10 -10 6Z','#271821aa',.64);
    b.fill(null,'M-10 3 Q0 8 9 3 M-9 6 Q0 10 8 6','#dab069',.9);
    for(let x=-6;x<8;x+=4)b.dot('#49251d',x,6.3-x*x*.026,.67);
    rosette(g,0,-2,4.2,teamLo,'#e4c288');
    g.restore();
  }
  if (L.shield) {
    const big = cul === 'empire', rx = big ? 13 : 10, ry = big ? 30 : 23;
    const sx = fa[2] + (big ? 2 : 3), sy = fa[3] - 3, tilt = clamp((pose.fF - 1.4) * 0.6, -0.8, 0.9);
    g.save(); g.translate(sx, sy); g.rotate(tilt);
    g.beginPath(); if (big) { g.moveTo(-rx, -ry); g.quadraticCurveTo(0, -ry - 6, rx, -ry); g.lineTo(rx, ry); g.quadraticCurveTo(0, ry + 6, -rx, ry); g.closePath(); } else g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    g.fillStyle = team; g.fill();
    g.lineWidth = 2.2; g.strokeStyle = rgb(cul === 'north' ? [96, 72, 48] : [176, 142, 70]); g.stroke();
    g.save(); g.clip();
    g.fillStyle = rgb(shade(L.team, -0.28)); if (cul === 'north') { g.fillRect(-rx, -ry, rx, ry); g.fillRect(0, 0, rx, ry); } else { g.fillRect(-rx, -3, rx * 2, 6); }
    g.fillStyle = 'rgba(255,240,210,.12)'; g.beginPath(); g.ellipse(-rx * 0.3, -ry * 0.4, rx * 0.5, ry * 0.4, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = ramp(g,-rx,0,rx,0,'#210f28a0','#fff3b229','#210f2877');
    g.fillRect(-rx,-ry-4,2*rx,2*ry+8);
    g.restore();
    g.save(); g.scale(rx/ry,1);
    const {dot,line}=brush(g);
    for(let i=0;i<16;i++){
      g.rotate(Math.PI/8);
      line('#ebc08080',.75,0,9,0,ry-4);
      dot('#39211e',0,ry-2.8,1.3);dot('#ebbf6d',.3,ry-3.15,.83);
      if(i%2===0){
        g.fillStyle='#e7b268be';g.beginPath();g.moveTo(-2,11);
        g.lineTo(0,ry-5);g.lineTo(2,11);g.closePath();g.fill();
      }
    }
    dot('#352122',0,0,10);
    dot(ramp(g,-9,0,9,0,'#60472c','#f8d595','#866036'),0,0,9.35);
    const boss=g.createRadialGradient(3,-3,.8,0,0,8);
    ['#ffefcb','#99a9ac','#343340','#69544a'].forEach((c,i)=>boss.addColorStop(i/3,c));
    dot(boss,0,0,7.7);g.restore();
    g.restore();
  }
  // a hit flashes the body
  if (flash > 0) {
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = flash * 0.35;
    g.translate(shX*.5, hipY-18);
    const glow = g.createRadialGradient(0,0,2,0,0,42);
    glow.addColorStop(0,'#fff1cb'); glow.addColorStop(1,'#ffd49c00');
    g.fillStyle = glow; g.fillRect(-42,-42,84,84);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  g.restore();
}

// ---------------------------------------------------------------------------------------------
// The choreography of one exchange: for each fighter, a list of [time, pose] keys.
// role: 'win' (lands the blow), 'lose' (is caught), 'clash'. Durations in seconds.
export const EX_DUR = 1.75;
const ATTACK = { sword: ['windup', 'strike'], axe: ['windup', 'strike'], greatsword: ['windup', 'strike'], twinsabre: ['windup', 'strike'], spear: ['thrustPrep', 'thrust'], poleaxe: ['thrustPrep', 'thrust'], wrestle: ['crouch', 'lunge'] };
// how far apart two fighters stand, by what they fight with (half the distance, in body units)
const REACH = { wrestle: 54, sword: 101, axe: 90, twinsabre: 96, greatsword: 115, spear: 124, poleaxe: 108 };
// Keep the figures on their own sides when both keyframes move forward.
// A single lunge still travels its full distance.
export function exchangePoses(a, b, weapon) {
  const both = Math.min(a.x, b.x);
  if (both <= 0) return [a, b];
  const space = weapon === 'wrestle' ? 8 : 4;
  const retreat = Math.max(0, both - space);
  return [{ ...a, x: a.x-retreat }, { ...b, x: b.x-retreat }];
}

// Point on the actual cutting edge (in weapon coordinates, measured from
// the rear palm). In a bind the blades cross nearer their guards.
function strikingEdge(look, pose, bind, bash) {
  const {ba,fa} = fighterJoints(look,pose);
  if (bash || look.weapon==='wrestle') return [(fa[2]+(bash?15:4))*look.size,(fa[3]-3)*look.size];
  const [along,across] = {
    sword:[bind?34:71,0], greatsword:[bind?42:97,0], twinsabre:bind?[33,2]:[62,13],
    spear:[bind?47:98,0], poleaxe:[bind?56:90,0], axe:[46,21],
  }[look.weapon];
  const x = Math.sin(pose.wpn), y = Math.cos(pose.wpn);
  return [(ba[2]+x*along-y*across)*look.size,(ba[3]+y*along+x*across)*look.size];
}

// Solve once per exchange, never in the frame loop. Move the stance and
// rotate the wrist together. The articulated arms retain their full lengths.
export function contactPlan(looks, keys, result) {
  const bind=result.outcome==='clash', i=result.outcome==='b'?1:0, j=1-i;
  const move=i?result.moveB:result.moveA;
  const beat=!bind&&move==='cau'?.72:.62;
  const weapon=looks[i].weapon, gap=REACH[weapon];
  const poses=exchangePoses(...keys.map(k=>poseAt(k,beat)),weapon);
  const bash=weapon==='sword'&&!bind&&move==='special';
  const joint=fighterJoints(looks[j],poses[j]);
  const shield=looks[j].shield, defence=looks[j].size;
  const targetY=bind?-123:(shield?joint.fa[3]-3:joint.shY+12)*defence;
  const turn=[0,0], step=[0,0];
  function aim(side){
    const pose=poses[side], look=looks[side];
    if(bash)turn[side]=1.4; // keep the sword raised behind the charging shield
    if(!bash && weapon!=='wrestle'){
      let lo=.86, hi=2.56;
      for(let k=0;k<11;k++){
        const wpn=(lo+hi)/2;
        const [,y]=strikingEdge(look,{...pose,wpn},bind,false);
        if(y>targetY)lo=wpn;else hi=wpn;
      }
      turn[side]=(lo+hi)/2-pose.wpn;
    }
    return strikingEdge(look,{...pose,wpn:pose.wpn+turn[side]},bind,bash);
  }
  const [u,y]=aim(i);
  const v=bind?aim(j)[0]:(shield?joint.fa[2]+13:joint.shX+10)*defence;
  const extra=2*gap-poses[i].x-poses[j].x-u-v;
  step[i]=extra*(bind?.5:.65);
  step[j]=extra-step[i];
  const x=(i?-1:1)*(poses[i].x+step[i]+u-gap);
  return {beat,x,y,turn,step,gap};
}

export function meetBlades(poses, plan, t) {
  const weight=ease((t-plan.beat+.26)/.26)*ease((plan.beat+.29-t)/.29);
  if(!weight)return poses;
  return poses.map((p,i)=>({...p,x:p.x+weight*plan.step[i],wpn:p.wpn+weight*plan.turn[i]}));
}

export function walkPose(t) {
  const phase = t * Math.PI * 4, weight = 1-ease((t-.72)/.28);
  const stride = Math.sin(phase) * weight * .49, lift = Math.cos(phase) * weight * 7;
  return { ...P.idle, fT: P.idle.fT+stride, bT: P.idle.bT-stride,
    frontLift: Math.max(0,lift), backLift: Math.max(0,-lift),
    fU: P.idle.fU-stride*.42, bU: P.idle.bU+stride*.42,
    crouch: weight*(3+Math.cos(phase*2)*1.3) };
}

const SPECIAL = { throw: ['crouch', 'lunge'], hook: ['thrustPrep', 'lunge'], beard: ['windup', 'lunge'], feint: ['back', 'strike'], bash: ['guard', 'lunge'], keep: ['thrustPrep', 'thrust'], sweep: ['sweepPrep', 'sweep'] };
export function choreograph(move, role, weapon, specialId, final, foeMove) {
  const [prep, hit] = move === 'special' ? SPECIAL[specialId] || ['windup', 'strike'] : ATTACK[weapon] || ['windup', 'strike'];
  const k = [[0, 'guard']];
  // thrown by the other's special: off the feet, onto the back, and up again unless it ends the bout
  if (role === 'lose' && foeMove === 'special' && specialId === 'throw') {
    k.push([0.62, 'guard'], [0.81, 'thrown'], [1.02, 'down']);
    if (final === 'down') k.push([EX_DUR, 'down']); else k.push([1.3, 'down'], [1.6, 'crouch'], [EX_DUR, 'guard']);
    return k;
  }
  const caught = foeMove === 'cau' ? .72 : .62;
  const defence = weapon==='wrestle'?'guard':'parry';
  if (move === 'cau') {
    k.push([0.3, 'back']);
    if (role === 'win') k.push([0.55, 'block'], [0.72, hit], [0.95, hit]);
    else if (role === 'lose') k.push([caught, defence], [caught+.16, 'stagger']);
    else k.push([0.48, 'block'], [0.62, hit], [0.84, hit]);
  } else {
    k.push([move === 'aggr' ? 0.36 : 0.3, prep]);
    if (role === 'lose') k.push([caught, defence], [caught+.14, 'stagger']);
    else k.push([0.62, hit], [0.84, hit]);
  }
  if (final === 'down' && role !== 'win') k.push([1.05, 'stagger'], [1.5, 'down'], [EX_DUR, 'down']);
  else if (final === 'win') k.push([1.25, 'guard'], [EX_DUR, 'victory']);
  else if (role === 'lose' && move === 'special' && specialId) k.push([1.35, 'guard'], [EX_DUR, 'guard']);
  else k.push([1.3, 'guard'], [EX_DUR, 'guard']);
  return k;
}
export function poseAt(keys, t) {
  if (t <= keys[0][0]) return P[keys[0][1]];
  for (let i = 1; i < keys.length; i++) {
    const [t1, p1] = keys[i], [t0, p0] = keys[i - 1];
    if (t <= t1) return blendPose(P[p0], P[p1], ease((t - t0) / Math.max(1e-3, t1 - t0)));
  }
  return P[keys[keys.length - 1][1]];
}

// ---------------------------------------------------------------------------------------------
function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
function ensureStyles() {
  try {
    if (document.querySelector('link[data-sancak-tourney], link[href*="tourney.css"]')) return;
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = new URL('../../css/tourney.css', import.meta.url).href;
    l.setAttribute('data-sancak-tourney', '');
    (document.head || document.documentElement).appendChild(l);
  } catch (e) { /* optional */ }
}

// Blend the four original washes once per visit, centred on local sunrise and sunset.
const midnight = { sky: [[14, 18, 34], [44, 48, 70]], tint: [70, 84, 140], tintA: 0.5, night: 1, sun: 0 };
const dusk = { sky: [[70, 70, 104], [236, 162, 96]], tint: [255, 186, 130], tintA: 0.22, night: 0.25, sun: 0.5 };
const dawn = { sky: [[86, 102, 140], [238, 190, 150]], tint: [255, 206, 170], tintA: 0.16, night: 0.1, sun: 0.4 };
const noon = { sky: [[98, 140, 176], [222, 222, 204]], tint: [255, 255, 255], tintA: 0, night: 0, sun: 1 };
export function arenaLight(hour, daylight) {
  const h = solarHour(hour, daylight);
  const from = h < 12 ? dawn : dusk, to = h < 6 || h > 18 ? midnight : noon;
  const t = ease(Math.abs(Math.abs(h - 12) - 6) / 1.5);
  return { hour: h, sky: from.sky.map((c,i) => mix(c,to.sky[i],t)), tint: mix(from.tint,to.tint,t),
    tintA: lerp(from.tintA,to.tintA,t), night: lerp(from.night,to.night,t), sun: lerp(from.sun,to.sun,t) };
}

// ---------------------------------------------------------------------------------------------
// The scene. `info`: { town, culture, hour, color (the town's), seed, audio, title, subtitle }
// Returns a small API the tournament flow drives.
export function openTourneyScene(container, info = {}) {
  if (typeof document === 'undefined' || typeof window === 'undefined' || !container) return null;
  ensureStyles();
  const audio = info.audio || null, lastSfx = {};
  const sfx = name => { if (!audio?.sfx) return; const now = performance.now(); if (lastSfx[name] && now - lastSfx[name] < 120) return; lastSfx[name] = now; try { audio.sfx(name); } catch (e) { /* ignore */ } };
  const reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const style = ARENA_STYLE[info.culture] || ARENA_STYLE.west;
  const C = (CULTURES[info.culture] || CULTURES.west).colors.map(hexRgb);
  const town = hexRgb(info.color || '#7a1f1f');
  const light = arenaLight(info.hour ?? 13, info.daylight);
  const seed = info.seed || 1;
  const raining = info.weather === 'rain' || info.weather === 'storm';
  const snowing = info.weather === 'snow';
  const overcast = raining || snowing || info.weather === 'cloudy' || info.weather === 'fog';
  // Normalized screen coordinates survive resizing without re-rolling the shower.
  const drops = [];
  if ((raining || snowing) && !reduced) {
    const wind = new RNG(hash(seed, 0x42c));
    const count = info.weather === 'storm' ? 422 : 236;
    for (let i=0;i<count;i++) drops.push({
      x: wind.next(), phase: wind.next(), depth: wind.float(.38,1), ground: wind.float(.51,1.12),
    });
  }

  const root = document.createElement('div');
  root.className = 'tourney-root';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', info.title || 'Turnuva');
  // built node by node (no innerHTML): every piece keeps a handle
  const mk = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = Tt(text); if (parent) parent.appendChild(e); return e; };
  const canvas = mk('canvas', 'tn-canvas', root); mk('div', 'tn-vignette', root);
  const top = mk('header', 'tn-top', root);
  const N = { left: mk('section', 'tn-plate tn-left', top) };
  const ttl = mk('div', 'tn-title', top); N.h2 = mk('h2', '', ttl, info.title || ''); N.sub = mk('div', 'tn-sub', ttl, info.subtitle || ''); N.round = mk('div', 'tn-round', ttl);
  N.right = mk('section', 'tn-plate tn-right', top);
  N.bracketBox = mk('aside', 'tn-bracket', root); mk('span', '', mk('h3', '', N.bracketBox), 'Fikstür'); N.bracket = mk('div', 'tn-br', N.bracketBox);
  N.sideBox = mk('aside', 'tn-side', root); N.favour = mk('div', 'tn-favour', N.sideBox); mk('span', '', mk('h3', '', N.sideBox), 'Meydan'); N.log = mk('div', 'tn-log', N.sideBox);
  N.herald = mk('div', 'tn-herald', root); N.herald.setAttribute('aria-live', 'polite');
  N.ctl = mk('div', 'tn-ctl', mk('footer', 'tn-bottom', root));
  N.close = mk('button', 'tn-close', root, '×'); N.close.type = 'button'; N.close.title = Tt('Meydandan çekil'); N.close.setAttribute('aria-label', N.close.title);
  N.results = mk('div', 'tn-results', root); N.results.hidden = true;
  container.appendChild(root);
  const g = canvas.getContext('2d');

  // ---------------- layout
  let gallery, W = 1, H = 1, dpr = 1, cx = 0, clearance = 0, feetY = 0, fs = 1, bg = null, fg = null, crowd = [], poles = [], torches = [];
  function measure() {
    const r = root.getBoundingClientRect();
    W = Math.max(320, r.width | 0); H = Math.max(320, r.height | 0);
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = H * dpr;
    // the open sand between the side panels
    const lb = N.bracketBox.getBoundingClientRect(), rb = N.sideBox.getBoundingClientRect();
    const L = lb.width && getComputedStyle(N.bracketBox).display !== 'none' && lb.right < W * 0.45 ? lb.right : 0;
    const R = rb.width && getComputedStyle(N.sideBox).display !== 'none' && rb.left > W * 0.55 ? rb.left : W;
    cx = (L + R) / 2;
    clearance = (R - L) / 2 - 10;
    feetY = Math.max(H*.5, Math.min(H*.74, H - (W < 720 ? 268 : 196)));
    fs = Math.min(H * .345 / 180, clearance / 174, (feetY - H*.23)/196);
    if (H < 590 || (W < 560 && H < 720)) {
      // Portrait stacks the plates and two rows of cards. Keep the soles above the deck
      // and leave room beneath the plates for the herald's line in either orientation.
      feetY = W < 560 ? H * .54 : H * .575;
      fs = Math.min(fs, Math.max(.35, (feetY - top.getBoundingClientRect().bottom - 36) / 192));
    }
    build();
  }

  // ---------------- the painted arena (static layer)
  function build() {
    const r = new RNG(hash(seed, 0xa7e));
    bg = mkCanvas(W * dpr, H * dpr); const b = bg.getContext('2d'); b.scale(dpr, dpr);
    const horizon = H * 0.36, standTop = H * 0.2, standBot = H * 0.5;
    // sky
    const sk = b.createLinearGradient(0, 0, 0, horizon); sk.addColorStop(0, rgb(light.sky[0])); sk.addColorStop(1, rgb(light.sky[1]));
    b.fillStyle = sk; b.fillRect(0, 0, W, horizon + 4);
    // Stars and firelight cannot redraw the town or rearrange the crowd.
    if (light.night && !overcast) {
      const stars = r.fork('stars');
      b.fillStyle = 'rgba(255,250,230,.8)';
      for (let i = 0; i < 120; i++) {
        const x = stars.float(0,W), y = stars.float(0,horizon*.8), size = stars.float(.4,1.4);
        b.globalAlpha = stars.float(.3,.9)*light.night;
        b.fillRect(x,y,size,size);
      }
      b.globalAlpha = 1;
    }
    for (let i = 0; i < 7; i++) { // soft clouds
      const x = r.float(-0.1, 1.1) * W, y = r.float(0.03, 0.16) * H, w = r.float(0.08, 0.2) * W;
      const cg = b.createRadialGradient(x, y, 0, x, y, w); cg.addColorStop(0, `rgba(255,250,240,${0.32 * light.sun + 0.05})`); cg.addColorStop(1, 'rgba(255,250,240,0)');
      b.fillStyle = cg; b.save(); b.translate(x, y); b.scale(1, 0.32); b.translate(-x, -y); b.beginPath(); b.arc(x, y, w, 0, Math.PI * 2); b.fill(); b.restore();
    }
    backdrop(b, r, horizon, standTop);
    if (['west','empire','highland','north'].includes(info.culture)) {
      skyline(b, seed, 0, W, standTop + 36, Math.max(.16, H / 2350), info.culture === 'north' ? 'slate' : 'tile', light.sun);
    }
    stands(b, r, standTop, standBot);
    // One atlas per seating plan. No paths or gradients per person per frame.
    const rows = Math.ceil(crowd.length/32);
    gallery = mkCanvas(32*48, rows*56);
    const seat = gallery.getContext('2d');
    crowd.forEach((p,i)=>{
      p.u=i%32*48;p.v=Math.floor(i/32)*56;
      seat.setTransform(p.x<cx?2:-2,0,0,2,p.u+24,p.v+24);
      spectator(seat,rgb(p.c),rgb(p.skin),p.hat&&rgb(p.hat),p.female,p.crown,i);
    });
    sand(b, r, standBot);
    // Projecting shade under the canopy. Soft side light picks out the dusty centre.
    b.fillStyle = ramp(b, 0, standTop, 0, standBot, '#110c20a6','#21122262','#46221220','#1d122060');
    b.fillRect(0,standTop,W,standBot-standTop);
    const pool = b.createRadialGradient(cx,feetY,0,cx,feetY,W*.48);
    pool.addColorStop(0,'#ffdc8733'); pool.addColorStop(.5,'#e8853719'); pool.addColorStop(1,'#140f227a');
    b.fillStyle = pool; b.fillRect(0,standBot,W,H-standBot);
    if (overcast) {
      b.fillStyle = ramp(b,0,0,0,H,'#222f47a1','#43496742','#32334962');
      b.fillRect(0,0,W,H);
      if (raining) {
        const sheen = new RNG(hash(seed,715));
        for (let i=0; i<480; i++) {
          const x = sheen.float(0,W), y = sheen.float(standBot,H);
          b.fillStyle = i%3 ? '#e6f4fa24' : '#26172223';
          b.beginPath(); b.ellipse(x,y,sheen.float(2,30),sheen.float(.4,1.7),0,0,Math.PI*2); b.fill();
        }
      }
    }
    // light of the hour over everything
    if (light.tintA) { b.globalCompositeOperation = 'multiply'; b.fillStyle = rgb(light.tint, light.tintA); b.fillRect(0, 0, W, H); b.globalCompositeOperation = 'source-over'; }
    // the front rail and the heads of the nearest crowd (drawn over the fighters)
    fg = mkCanvas(W * dpr, H * dpr); const f = fg.getContext('2d'); f.scale(dpr, dpr);
    rail(f, r);
  }

  function backdrop(b, r, horizon, standTop) {
    const far = mix(light.sky[1], C[3] || [70, 70, 80], 0.35), mid = shade(mix(far, style.stone, 0.4), -0.18);
    const base = standTop + H * 0.06;
    b.fillStyle = rgb(shade(far, -0.05));
    if (style.back === 'mountains') {
      b.beginPath(); b.moveTo(0, base); let x = 0; while (x < W) { const w = r.float(0.08, 0.2) * W; b.lineTo(x + w / 2, base - r.float(0.08, 0.18) * H); b.lineTo(x + w, base - r.float(0.01, 0.05) * H); x += w; } b.lineTo(W, base); b.closePath(); b.fill();
      b.fillStyle = 'rgba(240,240,244,.5)'; // snow caps are hinted by a pale haze over the peaks
      b.fillRect(0, base - H * 0.2, W, H * 0.02);
    } else {
      b.beginPath(); b.moveTo(0, base); for (let x = 0; x <= W; x += W / 40) b.lineTo(x, base - H * 0.03 - Math.sin(x / W * 7 + seed) * H * 0.012 - r.float(0, H * 0.006)); b.lineTo(W, base); b.closePath(); b.fill();
    }
    b.fillStyle = rgb(mid);
    const sil = (x, w, h) => b.fillRect(x, base - h, w, h);
    const n = Math.ceil(W / 90);
    for (let i = 0; i < n; i++) {
      const x = i * 90 + r.float(-20, 20);
      if (style.back === 'castle') { const h = r.float(0.04, 0.08) * H; sil(x, 70, h * 0.6); if (r.chance(0.35)) { sil(x + 20, 22, h * 1.4); b.beginPath(); b.moveTo(x + 16, base - h * 1.4); b.lineTo(x + 31, base - h * 1.4 - 18); b.lineTo(x + 46, base - h * 1.4); b.fill(); } for (let k = 0; k < 70; k += 10) sil(x + k, 5, h * 0.6 + 5); }
      else if (style.back === 'hall') { const h = r.float(0.03, 0.06) * H; b.beginPath(); b.moveTo(x, base); b.lineTo(x, base - h); b.lineTo(x + 40, base - h - 26); b.lineTo(x + 80, base - h); b.lineTo(x + 80, base); b.fill(); if (r.chance(0.6)) { b.beginPath(); b.moveTo(x + 86, base); b.lineTo(x + 92, base - 70); b.lineTo(x + 98, base); b.fill(); } }
      else if (style.back === 'columns') { const h = r.float(0.06, 0.09) * H; for (let k = 0; k < 4; k++) sil(x + k * 20, 9, h); sil(x - 4, 74, 8); b.beginPath(); b.moveTo(x - 6, base - h - 2); b.lineTo(x + 33, base - h - 22); b.lineTo(x + 72, base - h - 2); b.fill(); }
      else if (style.back === 'domes') { const h = r.float(0.03, 0.06) * H; sil(x, 60, h); b.beginPath(); b.arc(x + 30, base - h, 24, Math.PI, 0); b.fill(); if (r.chance(0.4)) { sil(x + 66, 9, h * 2.2); b.beginPath(); b.arc(x + 70.5, base - h * 2.2, 6, Math.PI, 0); b.fill(); } }
      else if (style.back === 'yurts') { const y0 = base - r.float(0, 6); b.beginPath(); b.moveTo(x, y0); b.lineTo(x, y0 - 18); b.quadraticCurveTo(x + 22, y0 - 40, x + 44, y0 - 18); b.lineTo(x + 44, y0); b.fill(); if (r.chance(0.5)) { b.fillRect(x + 56, y0 - 58, 2, 58); b.beginPath(); b.moveTo(x + 57, y0 - 58); b.quadraticCurveTo(x + 64, y0 - 44, x + 58, y0 - 30); b.lineTo(x + 56, y0 - 50); b.fill(); } }
      else { // trees and mountains both get a tree line in front
        for (let k = 0; k < 4; k++) { const tx = x + k * 22 + r.float(-6, 6), th = r.float(40, 80); if (style.back === 'trees' && r.chance(0.5)) { b.beginPath(); b.moveTo(tx - 12, base); b.lineTo(tx, base - th); b.lineTo(tx + 12, base); b.fill(); } else { b.beginPath(); b.arc(tx, base - th * 0.6, th * 0.32, 0, Math.PI * 2); b.fill(); b.fillRect(tx - 2, base - th * 0.4, 4, th * 0.4); } }
      }
    }
  }

  function stands(b, r, top, bot) {
    const wood = style.wood, stone = style.stone;
    const mat = style.stand === 'stone' ? stone : wood;
    const tiers = H > 700 ? 5 : 4, th = (bot - top - H * 0.07) / tiers, canopyY = top;
    const boxW = Math.min(W * 0.2, 340), boxL = cx - boxW / 2, boxR = cx + boxW / 2;
    // the back wall of the stands
    b.fillStyle = rgb(shade(mat, -0.45)); b.fillRect(0, canopyY + 18, W, bot - canopyY - 18);
    // the tiers, seen from the front: benches with their risers
    for (let i = 0; i < tiers; i++) {
      const y = canopyY + H * 0.05 + i * th;
      b.fillStyle = rgb(shade(mat, -0.25 + i * 0.05)); b.fillRect(0, y + th * 0.55, W, th * 0.45);
      b.fillStyle = rgb(shade(mat, 0.05 + i * 0.04)); b.fillRect(0, y + th * 0.5, W, 3);
      if (style.stand === 'stone') { b.strokeStyle = rgb(shade(mat, -0.4), 0.5); b.lineWidth = 1; for (let x = (i % 2) * 18; x < W; x += 36) { b.beginPath(); b.moveTo(x, y + th * 0.55); b.lineTo(x, y + th); b.stroke(); } }
      else { b.strokeStyle = rgb(shade(mat, -0.5), 0.35); b.lineWidth = 1; b.beginPath(); b.moveTo(0, y + th * 0.78); b.lineTo(W, y + th * 0.78); b.stroke(); }
      // the crowd on this tier: placed now, drawn alive every frame
      const ps = th * 0.3 * (0.9 + i * 0.06) / 4.2;          // a person fills most of the bench height
      for (let x = r.float(0, 10); x < W; x += ps * 4.2 * r.float(1.7, 2.3)) {
        if (x > boxL - 6 && x < boxR + 6) continue;
        if (r.chance(0.07)) continue;
        crowd.push({ x, y: y + th * r.float(.39, .59), s: ps * r.float(.91,1.09), c: shade(r.chance(0.5) ? shade(r.pick(C), r.float(-0.35, 0.05)) : r.pick([[120, 96, 70], [86, 72, 58], [150, 130, 100], [70, 80, 92], [118, 60, 46], [96, 110, 70], [140, 120, 92]]), -0.12 - (tiers - 1 - i) * 0.05), skin: skinRgb(r.float(0.45, 0.95)), hat: r.chance(0.25) ? r.pick([[60, 46, 34], [180, 160, 120], C[0], C[1]]) : null, ph: r.float(0, 6.28), rate: r.float(2.2, 4.2), tier: i, female: r.chance(0.35) });
      }
    }
    // posts and the canopy with its cloth
    if (style.stand === 'stone') {
      b.fillStyle = rgb(shade(stone, -0.05));
      for (let x = 0; x < W; x += 120) { b.fillRect(x - 7, canopyY + 6, 14, bot - canopyY - 6); }
      b.fillStyle = rgb(shade(stone, 0.12)); b.fillRect(0, canopyY, W, 12); b.fillStyle = rgb(shade(stone, -0.3)); b.fillRect(0, canopyY + 12, W, 3);
      if (style.back === 'domes') for (let x = 0; x < W; x += 120) { b.strokeStyle = rgb(shade(stone, 0.1)); b.lineWidth = 6; b.beginPath(); b.arc(x + 60, canopyY + 40, 52, Math.PI, 0); b.stroke(); }
    } else {
      b.fillStyle = rgb(shade(wood, -0.15));
      for (let x = 0; x < W; x += 96) b.fillRect(x - 4, canopyY + 4, 8, bot - canopyY - 4);
    }
    const awning = (x0, x1, y, depth, big) => {
      const stripeW = big ? 22 : 30;
      for (let x = x0, k = 0; x < x1; x += stripeW, k++) {
        const c = style.cloth === 'plain' ? (k % 2 ? C[0] : shade(C[0], -0.08)) : style.cloth === 'felt' ? shade([214, 200, 172], k % 2 ? -0.05 : 0) : style.cloth === 'check' ? (k % 2 ? C[0] : C[2]) : (k % 2 ? C[0] : C[2] || [230, 220, 200]);
        b.fillStyle = rgb(big ? mix(c, town, 0.4) : c);
        b.beginPath(); b.moveTo(x, y); b.lineTo(x + stripeW, y); b.lineTo(x + stripeW, y + depth);
        if (style.cloth === 'scallop' || big) b.quadraticCurveTo(x + stripeW / 2, y + depth + 9, x, y + depth); else b.lineTo(x + stripeW / 2, y + depth + 6), b.lineTo(x, y + depth);
        b.closePath(); b.fill();
      }
      b.fillStyle = 'rgba(0,0,0,.18)'; b.fillRect(x0, y + depth - 2, x1 - x0, 2);
      if (style.cloth === 'felt') { b.strokeStyle = rgb(C[1] || [60, 90, 90]); b.lineWidth = 2; b.beginPath(); for (let x = x0; x < x1; x += 14) { b.moveTo(x, y + depth - 6); b.lineTo(x + 7, y + depth - 11); b.lineTo(x + 14, y + depth - 6); } b.stroke(); }
    };
    if (style.stand !== 'stone') awning(0, W, canopyY - 4, 20, false);
    // the lord's box: raised, under a peaked canopy, the town's own banner on it
    const by0 = top + H * 0.035, by1 = bot - H * 0.02;
    b.fillStyle = rgb(shade(mat, -0.15)); b.fillRect(boxL, by0, boxW, by1 - by0);
    b.fillStyle = rgb(shade(town, -0.25)); b.fillRect(boxL + 6, by0 + (by1 - by0) * 0.55, boxW - 12, (by1 - by0) * 0.45);
    b.fillStyle = rgb([196, 162, 82]); b.fillRect(boxL + 6, by0 + (by1 - by0) * 0.55, boxW - 12, 3); b.fillRect(boxL + 6, by1 - 3, boxW - 12, 3);
    // drapes with the town's colour hanging from the box rail
    for (let i = 0; i < 5; i++) { const x = boxL + 14 + i * (boxW - 28) / 4; b.fillStyle = rgb(i % 2 ? town : shade(town, 0.12)); b.beginPath(); b.moveTo(x - 12, by0 + (by1 - by0) * 0.58); b.lineTo(x + 12, by0 + (by1 - by0) * 0.58); b.lineTo(x + 12, by1 - 10); b.lineTo(x, by1 - 2); b.lineTo(x - 12, by1 - 10); b.closePath(); b.fill(); b.fillStyle = rgb([210, 176, 96]); b.beginPath(); b.arc(x, by0 + (by1 - by0) * 0.75, 3, 0, Math.PI * 2); b.fill(); }
    // Velvet backing with a carved arcade and woven borders.
    const railY = by0 + (by1 - by0)*.55;
    b.fillStyle = ramp(b, 0, by0, 0, railY, '#160d18', '#3b1d24', '#27151b');
    b.fillRect(boxL+6, by0, boxW-12, railY-by0);
    for (let i=0; i<3; i++) {
      const u = boxL+boxW*(i+.5)/3, w=boxW/6-3;
      b.beginPath(); b.moveTo(u-w,railY); b.lineTo(u-w,by0+22);
      b.quadraticCurveTo(u,by0-16,u+w,by0+22); b.lineTo(u+w,railY);
      b.strokeStyle='#b88542'; b.lineWidth=3; b.stroke();
      b.save(); b.clip();
      const drop=railY-by0;
      for(const side of [-1,1]){
        b.save();b.translate(u,by0);b.scale(w*side,drop);
        const cloth=brush(b);
        cloth.fill(ramp(b,.28,0,1,0,'#301421',rgb(town),'#511b1e','#ab6640','#391d20'),
          'M0 0 H1 V1 H.71 Q.66 .74 .84 .54 Q.25 .4 0 0Z');
        cloth.fill(null,'M0 0 Q.28 .4 .84 .54 L1 .54 M.31 0 Q.56 .35 .85 .49 M.71 1 L.87 .55','#f1c171',.018);
        cloth.fill(null,'M.61 0 Q.7 .34 .92 .46 M.83 1 L.9 .55','#241521a1',.052);
        b.restore();
      }
      b.restore();
      rosette(b,u,by0+19,Math.min(7,w*.24));
    }
    for(let i=0;i<5;i++){
      const x=boxL+6+(boxW-12)*i/5, w=(boxW-12)/5;
      b.fillStyle=ramp(b,x,0,x+w,0,'#21151799','#eead6630','#100d1e66','#efb14c16','#2d161670');
      b.fillRect(x,railY,w,by1-railY);
    }
    braid(b,boxL+6,railY,boxW-12,9);
    braid(b,boxL+6,by1-14,boxW-12,9);
    for (let i=0; i<5; i++) rosette(b,boxL+14+i*(boxW-28)/4,by1-32,10);
    // nobles in the box
    for (let i = 0; i < 6; i++) crowd.push({ x: boxL + (i+.5)*boxW/6, y: by0 + (by1 - by0) * 0.5, s: Math.min(boxW / 6 * 0.4, th * 0.48) / 4.2, c: i === 2 || i === 3 ? shade(town, 0.05) : shade(r.pick(C), -0.1), skin: skinRgb(r.float(0.55, 0.95)), hat: i === 2 ? [212, 176, 80] : null, crown: i === 2, ph: r.float(0, 6), rate: 1.6, tier: 9, female: i === 3 });
    // the canopy over the box
    const cy0 = top - H * 0.04;
    b.fillStyle = rgb(shade(wood, -0.3)); b.fillRect(boxL - 2, cy0 + 10, 8, by0 - cy0 + 10); b.fillRect(boxR - 6, cy0 + 10, 8, by0 - cy0 + 10);
    awning(boxL - 10, boxR + 10, cy0 + 10, 26, true);
    b.fillStyle = rgb(mix(town, [230, 200, 140], 0.2)); b.beginPath(); b.moveTo(boxL - 12, cy0 + 12); b.lineTo(cx, cy0 - H * 0.05); b.lineTo(boxR + 12, cy0 + 12); b.closePath(); b.fill();
    b.strokeStyle = rgb([200, 166, 88]); b.lineWidth = 2; b.stroke();
    volume(b, boxL, cy0, boxW);
    braid(b,boxL-10,cy0+8,boxW+20,9);
    rosette(b,cx,cy0-6,12);
    // banner poles along the stands; their cloth is drawn alive
    const n = Math.max(4, Math.round(W / 260));
    for (let i = 0; i <= n; i++) {
      const x = (i + 0.5) * W / (n + 1); if (Math.abs(x - cx) < boxW * 0.6) continue;
      poles.push({ x, y: top - H * 0.02, h: H * 0.09, c: i % 2 ? C[0] : town, c2: i % 2 ? C[2] || [230, 220, 200] : shade(town, 0.35), ph: r.float(0, 6) });
    }
    poles.push({ x: cx, y: cy0 - H * 0.05, h: H * 0.07, c: town, c2: [212, 176, 80], ph: 1, big: true });
    if (light.sun < 0.6) {
      const fire = r.fork('torches');
      for (let i = 0; i <= n + 1; i++) torches.push({ x: i * W / (n + 1), y: bot + H * 0.005, ph: fire.float(0, 6) });
    }
    // the barrier between stands and sand
    b.fillStyle = rgb(shade(mat, -0.05)); b.fillRect(0, bot - H * 0.025, W, H * 0.025);
    b.fillStyle = rgb(shade(mat, 0.2)); b.fillRect(0, bot - H * 0.025, W, 2);
    b.fillStyle = rgb(shade(mat, -0.45)); for (let x = 30; x < W; x += 60) b.fillRect(x, bot - H * 0.025, 3, H * 0.025);
    // shields of champions past, hung on the barrier
    for (let x = 90; x < W - 40; x += 180) {
      if (Math.abs(x - cx) < boxW * 0.55) continue;
      hungShield(b, r, x, bot - H * 0.018, H * 0.042);
    }
  }

  // a champion's heater shield: a field, one division in a second tincture, a gilt rim and a nail it hangs from
  function hungShield(b, r, x, y, h) {
    const w = h * 0.82, f1 = r.pick(C), f2 = r.chance(0.5) ? [226, 214, 186] : r.pick([[196, 158, 64], [28, 26, 30], ...C.filter(c => c !== f1)]);
    const path = () => { b.beginPath(); b.moveTo(x - w / 2, y - h * 0.45); b.lineTo(x + w / 2, y - h * 0.45); b.lineTo(x + w / 2, y + h * 0.05); b.quadraticCurveTo(x + w / 2, y + h * 0.42, x, y + h * 0.6); b.quadraticCurveTo(x - w / 2, y + h * 0.42, x - w / 2, y + h * 0.05); b.closePath(); };
    b.fillStyle = 'rgba(0,0,0,.35)'; b.save(); b.translate(2, 2); path(); b.fill(); b.restore();
    path(); b.fillStyle = rgb(f1); b.fill();
    b.save(); path(); b.clip(); b.fillStyle = rgb(f2);
    const kind = r.int(0, 4);
    if (kind === 0) b.fillRect(x, y - h, w, h * 2);                                                  // per pale
    else if (kind === 1) { b.beginPath(); b.moveTo(x - w, y + h * 0.5); b.lineTo(x, y - h * 0.12); b.lineTo(x + w, y + h * 0.5); b.lineTo(x + w, y + h * 0.75); b.lineTo(x, y + h * 0.13); b.lineTo(x - w, y + h * 0.75); b.closePath(); b.fill(); } // chevron
    else if (kind === 2) { b.fillRect(x - w, y - h, w, h); b.fillRect(x, y, w, h); }                     // quarterly
    else if (kind === 3) b.fillRect(x - w, y - h * 0.08, w * 2, h * 0.2);                               // fess
    else { b.beginPath(); b.arc(x, y + h * 0.02, h * 0.17, 0, Math.PI * 2); b.fill(); }               // a roundel
    b.restore();
    path(); b.strokeStyle = rgb([200, 166, 88]); b.lineWidth = Math.max(1, h * 0.07); b.stroke();
    b.fillStyle = rgb([60, 48, 36]); b.beginPath(); b.arc(x, y - h * 0.52, Math.max(1, h * 0.06), 0, Math.PI * 2); b.fill();
  }

  function sand(b, r, top) {
    const base = style.sand;
    const gr = b.createLinearGradient(0, top, 0, H); gr.addColorStop(0, rgb(shade(base, -0.25))); gr.addColorStop(0.3, rgb(base)); gr.addColorStop(1, rgb(shade(base, -0.12)));
    b.fillStyle = gr; b.fillRect(0, top, W, H - top);
    // the shadow the stands cast on the near sand
    const sh = b.createLinearGradient(0, top, 0, top + H * 0.08); sh.addColorStop(0, 'rgba(20,14,8,.35)'); sh.addColorStop(1, 'rgba(20,14,8,0)'); b.fillStyle = sh; b.fillRect(0, top, W, H * 0.08);
    // grain: pebbles and dark specks, denser and bigger toward the viewer
    for (let i = 0; i < W * H / 260; i++) {
      const y = top + Math.pow(r.next(), 0.8) * (H - top), x = r.float(0, W), k = (y - top) / (H - top), s = 0.6 + k * 1.6;
      b.fillStyle = r.chance(0.5) ? rgb(shade(base, -r.float(0.1, 0.3)), 0.5) : rgb(shade(base, r.float(0.05, 0.25)), 0.55);
      b.fillRect(x, y, s, s * 0.6);
    }
    // Fine sand and wind-swept bands at the foot of the stands.
    const grit = new RNG(hash(seed, 733));
    for (let j = 0; j < Math.min(46000, W * H / 32); j++) {
      const y = grit.float(top,H), k = (y-top) / (H-top);
      b.fillStyle = grit.chance(.53) ? '#59282132' : '#fff1be58';
      b.fillRect(grit.next()*W,y,(1+k*4)*grit.float(.35,1.3),.48+k*.88);
    }
    // the raked rings and the trampled middle where bouts are fought
    b.save(); b.translate(cx, feetY); b.scale(1, 0.22);
    const tr = b.createRadialGradient(0, 0, 0, 0, 0, W * 0.3); tr.addColorStop(0, rgb(shade(base, -0.12), 0.55)); tr.addColorStop(1, rgb(shade(base, -0.12), 0)); b.fillStyle = tr; b.beginPath(); b.arc(0, 0, W * 0.3, 0, Math.PI * 2); b.fill();
    b.strokeStyle = rgb(shade(base, -0.18), 0.32); b.lineWidth = 3;
    for (let rr = W * 0.12; rr < W * 0.75; rr += W * 0.035) { b.beginPath(); b.arc(0, 0, rr, 0, Math.PI * 2); b.stroke(); }
    for (let i = 0; i < 48; i++) {
      b.rotate(Math.PI / 24);
      rosette(b, W*.235, 0, W*.006, '#ffe9aca6', '#863e2070');
    }
    b.strokeStyle = '#fff2c697'; b.lineWidth = 4;
    for (const rr of [.22,.25]) { b.beginPath(); b.arc(0,0,W*rr,0,Math.PI*2); b.stroke(); }
    b.restore();
    // footprints and scuffs of earlier bouts
    for (let i = 0; i < 60; i++) { const x = cx + r.gauss(0, W * 0.12), y = feetY + r.gauss(0, H * 0.03); b.fillStyle = rgb(shade(base, -0.28), 0.35); b.beginPath(); b.ellipse(x, y, r.float(3, 6), r.float(1.2, 2), r.float(-0.4, 0.4), 0, Math.PI * 2); b.fill(); }
  }

  function rail(f, r) {
    const mat = style.wood, y = H * 0.9;
    const gr = f.createLinearGradient(0, y - H * 0.06, 0, H); gr.addColorStop(0, 'rgba(10,8,6,0)'); gr.addColorStop(0.35, 'rgba(10,8,6,.55)'); gr.addColorStop(1, 'rgba(10,8,6,.92)');
    f.fillStyle = gr; f.fillRect(0, y - H * 0.06, W, H);
    // posts and two rails, dark against the bright sand
    f.fillStyle = rgb(shade(mat, -0.55)); f.fillRect(0, y, W, 8); f.fillRect(0, y + 26, W, 7);
    for (let x = r.float(10, 40); x < W; x += 110) { f.fillRect(x, y - 16, 12, H - y + 16); f.fillStyle = rgb(shade(mat, -0.35)); f.fillRect(x, y - 16, 3, H - y + 16); f.fillStyle = rgb(shade(mat, -0.55)); }
    // the heads of the people pressed against the rail
    for (let x = r.float(0, 30); x < W; x += r.float(26, 44)) {
      const s = r.float(14, 20) * (H / 800), yy = y + r.float(10, 30);
      const hat=r.chance(.3);
      f.save(); f.translate(x,yy); f.scale(s*(x<cx?1:-1),s);
      const b=brush(f);
      b.fill(b.grad(.4,3,'#30221c','#190f0f','#0e0b0a'),
        'M-1.5 4 Q-1.7 1.4 -1 1 L-.45 .75 L-.4 .28 L.37 .2 L.48 .72 Q1.5 .9 1.65 2 L1.65 4Z');
      b.fill('#150f11','M-.68 -.06 C-.73 -1 .58 -1 .62 -.18 L.72 .13 L.56 .18 Q.52 .77 -.15 .58 L-.56 .73Z');
      b.fill(null,'M.14 -.74 Q.54 -.65 .62 -.18 L.72 .13 M.51 .83 Q1.1 .93 1.3 1.34','#d0925754',.055);
      if(hat){
        b.fill('#261919','M-.75 .2 Q-1.1 -.92 -.21 -.93 Q.6 -1 .73 -.34 Q-.25 -.51 -.75 .2Z');
        b.fill(null,'M-.72 .11 Q-.38 -.55 .7 -.4','#a97b4977',.082);
      }else b.fill(null,'M-.5 -.34 Q-.54 .41 -.12 .58 M-.35 -.41 Q-.35 .25 .04 .37','#edb66a21',.069);
      b.fill(null,'M-.95 1 Q-.46 1.53 .71 .93 M-.5 1.43 L-.89 2.99 M.43 1.2 L.82 3','#d796552a',.074);
      f.restore();
    }
  }

  // ---------------- the living parts
  let excite = 0.3, exciteT = 0.3, t0 = performance.now(), last = t0, raf = 0, closed = false, shake = 0;
  const parts = [], floaters = [];
  const F = [null, null]; // the two on the sand: { e, look, keys, start, pose, base, flash, hp }
  let mode = 'idle', exStart = 0, exDone = null, walk = 0;

  function drawCrowd(now) {
    const t = reduced ? 0 : now / 1000;
    for (const p of crowd) {
      const ex = p.tier === 9 ? excite * 0.35 : excite;
      const up = ex > 0.55 ? Math.max(0, Math.sin(t * p.rate + p.ph)) * (ex - 0.45) * 8 * p.s : Math.sin(t * p.rate * 0.5 + p.ph) * 0.8 * p.s;
      const x = p.x, y = p.y - up, s = p.s * 4.2;
      if (ex > 0.62 && Math.sin(t * 1.3 + p.ph * 3) > 0.2) { g.strokeStyle = rgb(p.c); g.lineWidth = s * 0.34; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + s * 0.7, y + s * 0.4); g.lineTo(x + s * 1.1, y - s * 0.7 - up * 0.3); g.stroke(); g.fillStyle = rgb(p.skin); g.beginPath(); g.arc(x + s * 1.12, y - s * 0.8 - up * 0.3, s * 0.2, 0, Math.PI * 2); g.fill(); }
      g.drawImage(gallery,p.u,p.v,48,56,x-s*1.2,y-s*1.2,s*2.4,s*2.8);
    }
  }
  function drawPoles(now) {
    const t = now / 1000;
    for (const p of poles) {
      g.fillStyle = 'rgb(70,52,34)'; g.fillRect(p.x - 1.5, p.y - p.h, 3, p.h + 20);
      g.fillStyle = 'rgb(210,176,90)'; g.beginPath(); g.arc(p.x, p.y - p.h - 2, 3, 0, Math.PI * 2); g.fill();
      const len = p.big ? H * 0.07 : H * 0.055, wd = p.big ? H * 0.032 : H * 0.022;
      pennant(g, p.x, p.y - p.h, len, wd, t*3.2 + p.ph, rgb(p.c), rgb(p.c2));
    }
    for (const tc of torches) {
      const fl = 0.85 + Math.sin(now / 90 + tc.ph) * 0.1 + Math.sin(now / 37 + tc.ph * 2) * 0.05;
      const gl = g.createRadialGradient(tc.x, tc.y - 30, 0, tc.x, tc.y - 30, H * 0.12 * fl);
      gl.addColorStop(0, `rgba(255,190,110,${0.35 + light.night * 0.25})`); gl.addColorStop(1, 'rgba(255,150,60,0)');
      g.globalCompositeOperation = 'lighter'; g.fillStyle = gl; g.fillRect(tc.x - H * 0.12, tc.y - 30 - H * 0.12, H * 0.24, H * 0.24); g.globalCompositeOperation = 'source-over';
      g.fillStyle = 'rgb(60,44,30)'; g.fillRect(tc.x - 2, tc.y - 30, 4, 32);
      g.fillStyle = `rgb(255,${180 + (fl * 40) | 0},90)`; g.beginPath(); g.ellipse(tc.x, tc.y - 36, 4 * fl, 9 * fl, 0, 0, Math.PI * 2); g.fill();
    }
  }
  function fighterPos(i) {
    const weapon = F[0]?.look.weapon || F[1]?.look.weapon;
    const gap = Math.min(clearance - 44 * fs, (REACH[weapon] || 100) * fs);
    return i === 0 ? cx - gap : cx + gap;
  }
  // The same articulated pose casts a flattened silhouette across the sand.
  // A single low-resolution mask serves both figures, even on HiDPI displays.
  // Fallen fighters sweep long shafts sideways (up to ~355 pose units).
  const maskScale = .64;
  const mask = mkCanvas(480, 340), shadeCtx = mask.getContext('2d');
  function drawFighters(dt) {
    const order = [0, 1].filter(i => F[i]).sort((a, b) => (F[a].pose?.fall || 0) - (F[b].pose?.fall || 0));
    for (const i of order) {
      const f = F[i], face = i === 0 ? 1 : -1, fx = fighterPos(i) - (f.walk || 0) * face;
      shadeCtx.clearRect(0,0,480,340);
      drawFighter(shadeCtx, f.look, f.pose || P.idle, 240, 264, maskScale, face);
      if (raining) {
        g.save(); g.translate(fx,feetY); g.scale(fs/maskScale,-fs/maskScale*.41);
        g.globalAlpha = .14;
        g.drawImage(mask,-240,-264); g.restore();
      }
      shadeCtx.globalCompositeOperation = 'source-in';
      shadeCtx.fillStyle = '#230f21'; shadeCtx.fillRect(0,0,480,340);
      shadeCtx.globalCompositeOperation = 'source-over';
      g.save(); g.translate(fx, feetY); g.scale(fs/maskScale,fs/maskScale);
      g.transform(1,0,(light.hour < 12 ? -.58 : .58)*(1.38-light.sun*.6),.26,0,0);
      g.globalAlpha = overcast ? .14 : .35 - light.night * .17;
      g.drawImage(mask,-240,-264); g.restore();
    }
    for (const i of order) {
      const f = F[i], fx = fighterPos(i) + (f.walk || 0) * (i === 0 ? -1 : 1), face = i === 0 ? 1 : -1;
      // shadow on the sand: under the feet while standing, under the whole body once he lies on it
      const px = fx + (f.pose?.x || 0) * face * fs;
      g.fillStyle = 'rgba(20,14,8,.3)'; g.beginPath(); g.ellipse(px + face * (6 - (f.pose?.fall || 0) * 62 * (f.look.size || 1)) * fs, feetY + 2, 46 * fs * (1 + (f.pose?.fall || 0) * 0.9), 8 * fs, 0, 0, Math.PI * 2); g.fill();
      drawFighter(g, f.look, f.pose || P.idle, fx, feetY, fs, face, { flash: f.flash || 0 });
      f.flash = Math.max(0, (f.flash || 0) - dt * 3.6);
    }
  }
  function spawn(kind, x, y, n) {
    if (reduced) n = Math.ceil(n * 0.35);
    for (let i = 0; i < n; i++) {
      if (kind === 'spark') parts.push({ kind, x, y, vx: (Math.random() - 0.5) * 520, vy: -Math.random() * 380 - 60, life: 0.35 + Math.random() * 0.3, t: 0 });
      else if (kind === 'dust') parts.push({ kind, x: x + (Math.random() - 0.5) * 40 * fs, y, vx: (Math.random() - 0.5) * 90, vy: -Math.random() * 40, life: 0.9 + Math.random() * 0.6, t: 0, r: (10 + Math.random() * 16) * fs });
      else if (kind === 'petal') parts.push({ kind, x: cx + (Math.random() - 0.5) * W * 0.6, y: H * 0.45 - Math.random() * H * 0.2, vx: (Math.random() - 0.5) * 40, vy: 30 + Math.random() * 40, life: 3 + Math.random() * 2, t: 0, rot: Math.random() * 6, c: Math.random() < 0.5 ? [196, 40, 52] : Math.random() < 0.5 ? [236, 216, 120] : [240, 236, 226] });
    }
  }
  function drawParts(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.t += dt; if (p.t > p.life) { parts.splice(i, 1); continue; }
      const k = p.t / p.life;
      if (p.kind === 'spark') { p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt; g.strokeStyle = `rgba(255,${220 - k * 120 | 0},120,${1 - k})`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.02, p.y - p.vy * 0.02); g.stroke(); }
      else if (p.kind === 'dust') {
        p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.exp(-2.4 * dt);
        const radius = p.r * (.6 + k);
        const veil = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius);
        veil.addColorStop(0, rgb(style.sand, .36 * (1 - k)));
        veil.addColorStop(1, rgb(style.sand, 0));
        g.fillStyle = veil; g.fillRect(p.x-radius,p.y-radius,radius*2,radius*2);
      }
      else if (p.kind === 'petal') { p.x += (p.vx + Math.sin(p.t * 3 + p.rot) * 30) * dt; p.y += p.vy * dt; p.rot += dt * 4; if (p.y > feetY + 30) p.vy = 0, p.vx = 0; g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = rgb(p.c, k > 0.8 ? (1 - k) * 5 : 1); g.beginPath(); g.ellipse(0, 0, 3.2, 1.6, 0, 0, Math.PI * 2); g.fill(); g.restore(); }
    }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i]; f.t += dt; if (f.t > 1.4) { floaters.splice(i, 1); continue; }
      const k = f.t / 1.4, y = f.y - easeOut(k) * 50 * fs;
      g.font = `700 ${Math.round((f.big ? 34 : 26) * Math.max(0.8, fs * 1.1))}px "Cormorant SC", "EB Garamond", Georgia, serif`;
      g.lineWidth = 4; g.strokeStyle = `rgba(16,12,8,${0.85 * (1 - k)})`; g.strokeText(f.text, f.x, y);
      g.fillStyle = f.color.replace('A', String(1 - k * k)); g.fillText(f.text, f.x, y);
    }
  }

  function frame(now) {
    if (closed) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    excite += (exciteT - excite) * Math.min(1, dt * 2.2);
    exciteT += (0.3 - exciteT) * dt * 0.08;
    // the fighters' poses for this moment
    if (mode === 'exchange') {
      const t = (now - exStart) / 1000 * (reduced ? 1.6 : 1);
      for (const f of F) if (f?.keys) f.pose = poseAt(f.keys, t);
      if (contact && F[0] && F[1]) {
        const pair = exchangePoses(F[0].pose, F[1].pose, F[0].look.weapon);
        [F[0].pose, F[1].pose] = meetBlades(pair,contact,t);
      }
      for (const ev of exEvents) if (!ev.done && t >= ev.t) { ev.done = true; ev.fn(); }
      if (t >= EX_DUR) { mode = 'hold'; const d = exDone; exDone = null; d && d(); }
    } else if (mode === 'walk') {
      const t = (now - exStart) / 1000;
      for (const f of F) if (f) {
        f.walk = Math.max(0, 1 - t / 1.1) * Math.min(180*fs, W*.25);
        f.pose = walkPose(clamp(t/1.1,0,1));
      }
      if (t >= 1.1) { for (const f of F) if (f) f.walk = 0; mode = 'salute'; exStart = now; }
    } else if (mode === 'salute') {
      const t = (now - exStart) / 1000;
      for (const f of F) if (f) f.pose = t < 0.5 ? blendPose(P.idle, P.salute, ease(t / 0.5)) : t < 1.1 ? P.salute : blendPose(P.salute, P.guard, ease((t - 1.1) / 0.4));
      if (t >= 1.5) { mode = 'hold'; const d = exDone; exDone = null; d && d(); }
    } else if (!reduced) for (const f of F) if (f && f.idleBob !== false && f.pose && !f.pose.fall && f.pose !== P.victory) { const b = Math.sin(now / 520 + (f === F[0] ? 0 : 2)) * 1.6; f.pose = { ...f.rest, crouch: (f.rest?.crouch || 0) + b }; }
    // draw
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sx = !reduced && shake > 0 ? (Math.random() - 0.5) * shake : 0, sy = !reduced && shake > 0 ? (Math.random() - 0.5) * shake * 0.6 : 0; shake = Math.max(0, shake - dt * 40);
    g.save(); g.translate(sx, sy);
    g.drawImage(bg, 0, 0, W, H);
    drawCrowd(now); drawPoles(reduced ? 0 : now);
    // Oblique light and airborne grit between the gallery and the contestants.
    g.save();
    const beam = g.createLinearGradient(cx - W*.28,0,cx + W*.18,H*.23);
    beam.addColorStop(0,'#ffe0ab00'); beam.addColorStop(.35,'#ffdda32c'); beam.addColorStop(.65,'#ffeabc0d'); beam.addColorStop(1,'#ffe0b000');
    g.globalAlpha = .3 + .7*light.sun;
    g.fillStyle = beam; g.fillRect(0,0,W,H);
    const time = reduced ? 0 : now*.0001;
    for (let j=0;j<(overcast ? 0 : 78);j++) {
      const phase = (j*.618 + time*.4)%1;
      const x = cx+W*((j*.331 + time*.25)%1-.5)*.8;
      g.fillStyle = j%2 ? '#ffe9ae87' : '#fffceb66';
      g.globalAlpha = Math.sin(phase*Math.PI)*.78;
      g.fillRect(x+Math.sin(time*8+j)*8, H*(.28+phase*.52), 1+j%3, 1+j%2);
    }
    g.restore();
    // Keep a falling contestant in the opening between the two side panels.
    const fall = Math.max(F[0]?.pose.fall || 0, F[1]?.pose.fall || 0);
    const span = fighterPos(1) - cx + fs*365;
    const zoom = lerp(1, Math.min(1,clearance/span), ease(fall*1.55));
    g.save(); g.translate(cx,feetY); g.scale(zoom,zoom); g.translate(-cx,-feetY);
    drawFighters(dt);
    g.restore();
    drawParts(dt);
    if (drops.length) {
      g.save();
      g.strokeStyle = '#d4e5f05c'; g.lineWidth = 1.05; g.beginPath();
      g.fillStyle = '#edfaffae';
      for (const drop of drops) {
        const z = drop.depth, phase = (drop.phase + now * (snowing ? .00013 : .0013) * z) % 1;
        const x = (drop.x + 1 - phase*.1)%1 * W;
        const y = phase * drop.ground * H;
        if (snowing) g.fillRect(x+Math.cos(phase*13)*10,y,3*z,3*z);
        else if (phase < .95) { g.moveTo(x,y); g.lineTo(x+2*z,y-16*z); }
        else {
          const radius = (phase-.95)*146*z;
          g.moveTo(x+radius,y);
          g.ellipse(x,y,radius,radius*.28,0,0,Math.PI*2);
        }
      }
      g.stroke(); g.restore();
    }
    g.restore();
    g.drawImage(fg, 0, 0, W, H);
  }

  // ---------------- what the flow drives
  let exEvents = [], contact = null;
  const api = {
    root,
    el: { left: N.left, right: N.right, bracket: N.bracket, log: N.log, favour: N.favour, ctl: N.ctl, herald: N.herald, results: N.results, round: N.round, close: N.close },
    // put two fighters on the sand: they walk in from the sides and salute the box
    setFighters(a, b, disc, { walk = true } = {}) {
      F[0] = a ? { e: a, look: fighterLook(a, disc), pose: P.idle, rest: P.guard } : null;
      F[1] = b ? { e: b, look: fighterLook(b, disc), pose: P.idle, rest: P.guard } : null;
      if (!walk || reduced) { mode = 'idle'; for (const f of F) if (f) f.pose = P.guard; return Promise.resolve(); }
      mode = 'walk'; exStart = performance.now(); sfx('horn');
      // frames stop in a hidden tab: a timer finishes the walk so the tournament never waits on a picture
      return new Promise(res => {
        let tm = 0; const fin = () => { if (!tm) return; clearTimeout(tm); tm = 0; exDone = null; if (mode === 'walk' || mode === 'salute') { mode = 'hold'; for (const f of F) if (f) { f.walk = 0; f.pose = P.guard; } } res(); };
        exDone = fin; tm = setTimeout(fin, 2800);
      });
    },
    clearFighters() { F[0] = F[1] = null; mode = 'idle'; },
    // play one exchange: r is the rules' result; final 'down' / 'judges' or null
    playExchange(r, disc) {
      const roleA = r.outcome === 'a' ? 'win' : r.outcome === 'b' ? 'lose' : 'clash', roleB = r.outcome === 'b' ? 'win' : r.outcome === 'a' ? 'lose' : 'clash';
      const endA = r.over ? (r.winner === 0 ? 'win' : r.how === 'down' ? 'down' : null) : null, endB = r.over ? (r.winner === 1 ? 'win' : r.how === 'down' ? 'down' : null) : null;
      if (F[0]) F[0].keys = choreograph(r.moveA, roleA, F[0].look.weapon, disc.special.id, endA, r.moveB);
      if (F[1]) F[1].keys = choreograph(r.moveB, roleB, F[1].look.weapon, disc.special.id, endB, r.moveA);
      contact = F.every(Boolean) ? contactPlan(F.map(f=>f.look),F.map(f=>f.keys),r) : null;
      exEvents = [
        { t: 0.3, fn: () => sfx(r.moveA === 'aggr' || r.moveB === 'aggr' ? 'drum' : 'click') },
        { t: contact?.beat ?? .62, fn: () => {
          const hitX = cx + (contact?.x ?? 0)*fs, hitY = feetY + (contact?.y ?? -115)*fs;
          if (disc.weapon === 'wrestle') {
            sfx('drum'); shake = 4;
          } else if (r.outcome === 'clash') {
            spawn('spark', hitX, hitY, 22);
            sfx('sword'); shake = 5;
          }
          else {
            const loser = r.outcome === 'a' ? 1 : 0;
            spawn(r.moveA === 'cau' || r.moveB === 'cau' ? 'spark' : 'dust', hitX, hitY, 12);
            sfx(F[0]?.look.shield || F[1]?.look.shield ? 'shield' : 'sword');
            shake = Math.min(14, 5 + Math.max(r.dA, r.dB) * 0.3);
            if (F[loser]) F[loser].flash = 1;
          }
          spawn('dust', fighterPos(0) + 30 * fs, feetY, 4); spawn('dust', fighterPos(1) - 30 * fs, feetY, 4);
          if (r.dA) floaters.push({ x: fighterPos(1), y: feetY - 200 * fs, text: '−' + r.dA, color: r.outcome === 'a' ? 'rgba(255,214,120,A)' : 'rgba(240,226,200,A)', big: r.outcome === 'a', t: 0 });
          if (r.dB) floaters.push({ x: fighterPos(0), y: feetY - 200 * fs, text: '−' + r.dB, color: r.outcome === 'b' ? 'rgba(255,140,110,A)' : 'rgba(240,226,200,A)', big: r.outcome === 'b', t: 0 });
          exciteT = clamp(exciteT + (r.outcome === 'clash' ? 0.12 : 0.22) + (r.moveA === 'special' || r.moveB === 'special' ? 0.15 : 0), 0, 1);
        } },
      ];
      if (r.over) exEvents.push({ t: 1.4, fn: () => { sfx('cheer'); exciteT = 1; } });
      mode = 'exchange'; exStart = performance.now();
      return new Promise(res => {
        let tm = 0; const fin = () => {
          if (!tm) return; clearTimeout(tm); tm = 0; exDone = null;
          if (mode === 'exchange') { mode = 'hold'; for (const f of F) if (f?.keys) f.pose = P[f.keys[f.keys.length - 1][1]]; for (const ev of exEvents) if (!ev.done) { ev.done = true; } }
          for (const f of F) if (f) f.rest = f.pose; res();
        };
        exDone = fin; tm = setTimeout(fin, EX_DUR / (reduced ? 1.6 : 1) * 1000 + 900);
      });
    },
    // a whole bout played back quickly (a bout you watch from the stands)
    excite(v) { exciteT = clamp(v, 0, 1); },
    celebrate() { spawn('petal', 0, 0, 90); exciteT = 1; sfx('cheer'); },
    say(text) { const h = api.el.herald; h.textContent = text; h.classList.remove('show'); void h.offsetWidth; h.classList.add('show');
      clearTimeout(messageTimer); messageTimer = setTimeout(() => h.classList.remove('show'), 2600);
    },
    close() { if (closed) return; closed = true; cancelAnimationFrame(raf); clearTimeout(rsT); clearTimeout(messageTimer); removeEventListener('resize', onResize); ro?.disconnect(); gallery = bg = fg = null; root.classList.add('closing'); setTimeout(() => root.remove(), 260); },
  };
  let ro = null, rsT = 0, messageTimer = 0;
  function alignSidePanels() {
    root.style.setProperty('--t-aside-top', Math.ceil(top.getBoundingClientRect().bottom + 8) + 'px');
  }
  const onResize = () => { clearTimeout(rsT); rsT = setTimeout(() => { crowd = []; poles = []; torches = []; measure(); }, 120); };
  addEventListener('resize', onResize);
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(entries => {
      alignSidePanels();
      if (entries.some(entry => entry.target === root)) onResize();
    });
    ro.observe(root); ro.observe(top);
  }
  raf = requestAnimationFrame(() => { alignSidePanels(); measure(); raf = requestAnimationFrame(frame); });
  return api;
}
