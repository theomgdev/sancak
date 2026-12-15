// Human figures in the room: all joints and contacts in unmirrored local
// units. The painter applies facing, perspective and parallax exactly once.
import { clamp, lerp, smooth } from '../core/rng.js';

const TAU = Math.PI * 2;
const frac = x => x - Math.floor(x);
export const IMPACT = .72;
export const HAMMER = { reach:35, halfHeight:9, halfWidth:5, stock:4 };
export const BELLOWS = { hingeX:140, hingeY:-88, near:28, far:48 };
export const LUTE_ANGLE = -.55;

function ik(sx, sy, hx, hy, a, b, bend = 1) {
  let dx = hx - sx, dy = hy - sy, d = Math.hypot(dx, dy);
  const dmax = a + b - 0.5, dmin = Math.abs(a - b) + 0.5;
  if (d > dmax) { dx *= dmax / d; dy *= dmax / d; d = dmax; } else if (d < dmin) { const k = dmin / Math.max(d, 0.001); dx *= k; dy *= k; d = dmin; }
  const A = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
  const ang = Math.atan2(dy, dx) + bend*A;
  return [sx + Math.cos(ang) * a, sy + Math.sin(ang) * a, sx + dx, sy + dy];
}

export function hammerPhase(P, t) { return frac(t * 0.85 * P.speed + P.phase); }

// A grip on the way up must clear the cheek, while the lower face of the
// hammer at rest lies on the anvil even when the smith is breathing.
function forgeTargets(P, lift) {
  const x = P.strike ? (P.strike.x-P.x)*P.facing/P.sc : 83;
  const y = P.strike ? (P.strike.y-P.y+P.lift)/P.sc : -82;
  const arc = Math.sin(lift*Math.PI);
  const grip = [lerp(x-HAMMER.reach,43,lift)+31*arc, lerp(y-HAMMER.halfHeight,-222,lift)];
  return { n:grip, f:[x-33,y-39], item:'hammer', angle:-1.49*lift, target:[x,y] };
}

function armTargets(P, t, Sy, br, mouth, lift) {
  const ph = P.phase * TAU, sp = P.speed;
  const g = Math.sin(t * 1.25 * sp + ph), g2 = Math.sin(t * 2.3 * sp + ph * 1.3);
  const sw = Math.sin(t * 0.7 + ph) * 2;
  switch (P.action) {
    case 'wait': return { n: [-6, Sy + 80], f: [-12, Sy + 78], behind: true };
    case 'gesture': { const a = smooth(-0.4, 0, Math.sin(t * 0.31 * sp + ph)); return { n: [lerp(16, 26 + g * 10, a), lerp(Sy + 84 + br, Sy + 40 + g2 * 14, a)], f: [lerp(-12, -10, a), Sy + 84] }; }
    case 'drink': {
      const u = frac(t * 0.11 * sp + P.phase), rr = u < 0.16 ? Math.sin(u / 0.16 * Math.PI) : 0;
      // the cup swings out and up in an arc: a straight line would pass under the shoulder and spin the elbow round
      const tilt = rr * 1.1;
      // At the top of the arc the near lip (-5, -14) meets the mouth.
      const mx = mouth[0] + 5 * Math.cos(tilt) + 14 * Math.sin(tilt);
      const my = mouth[1] - 5 * Math.sin(tilt) + 14 * Math.cos(tilt);
      return { n: [lerp(30, mx, rr) + Math.sin(rr * Math.PI) * 15, lerp(Sy + 60, my, rr)], f: [18, Sy + 79], item: 'tankard', tilt };
    }
    case 'wipe': {
      const y = (P.worktop ?? -105)-7;
      return { n: [27+12*Math.sin(t*3.1+ph),y], f:[53,y], item:'rag' };
    }
    case 'towel': return { n:[16,Sy+66], f:[43,Sy+66], item:'towel' };
    case 'lean': return { n: [30, Sy + 84], f: [16, Sy + 86], item: 'tankard', tilt: 0 };
    case 'cross': return { n: [13, Sy + 48], f: [-12, Sy + 40], cross: true };
    case 'play': {
      const fret = 37 + Math.sin(t * 1.3 + ph) * 4, strum = Math.sin(t * 9.5 + ph);
      return { n: [9 + 3 * strum, Sy + 62 + 4 * strum], f: [12 + fret * Math.cos(LUTE_ANGLE), Sy + 62 + fret * Math.sin(LUTE_ANGLE)], item: 'lute' };
    }
    case 'hammer': return forgeTargets(P,lift);
    case 'guard': return { n: [20, Sy + 54 + br], f: [-12, Sy + 62], item: 'spear' };
    case 'staff': return { n: [24, Sy + 48 + br * 0.5], f: [-12, Sy + 84], item: 'staff' };
    case 'pump': {
      const {hingeX,hingeY,near,far} = BELLOWS;
      const y = -126 + 11*Math.sin(t*2.4 + ph);
      return { n:[near,y], f:[far,lerp(y,hingeY,(far-near)/(hingeX-near))] };
    }
    case 'slump': return { n: [30, Sy + 54], f: [17, Sy + 61], chains: P.person.role === 'prisoner' };
    case 'dice': {
      const u = frac(t * 0.2 + P.phase);
      const shake = smooth(0, .04, u) * (1 - smooth(.23, .28, u));
      const toss = smooth(.23, .28, u) * (1 - smooth(.32, .40, u));
      const n = [30 + shake * (3 * Math.sin(t * 22) - 2) + toss * 16, Sy + 64 - shake * 20 - toss * 2];
      return { n, f: [13, Sy + 66] };
    }
    default: return { n: [-7 + sw * .3, Sy + 88 + br], f: [27, Sy + 84] };
  }
}

export function figurePose(P, t, reduced = false) {
  const tt = reduced ? t * .3 : t, ph = P.phase * TAU;
  const br = Math.sin(tt * 1.6 * P.speed + ph);
  const pose = P.pose;
  const oy = pose === 'sit' ? 40 : pose === 'kneel' ? 58 : pose === 'ground' ? 92 : 0;
  const hipY = -108 + oy;
  const slump = P.action === 'slump' || P.sad;
  const smith = P.action === 'hammer';
  const v = smith ? hammerPhase(P,tt) : 0;
  const lift = v < .56 ? smooth(0,.56,v) : 1 - smooth(.56,IMPACT,v);
  const wipe = P.action === 'wipe';
  const lean = smith ? 17-11*lift : wipe ? 10 : P.action === 'lean' || P.action === 'pump' ? 6 :
    slump ? 5 : P.merry ? Math.sin(tt*.8+ph)*3 : 0;
  const Sy = -192+oy+br*.9 + (smith ? 18-16*lift : wipe ? 6 : slump ? 8 : 0);
  const nod = smith ? .29-.18*lift : slump ? .24 : P.action === 'drink' ? 0 :
    (P.action === 'play' || P.action === 'dice' || P.action === 'wipe' ? .13 : 0) + br*.024;
  const hx = lean + (slump ? 6 : 3) + 12*nod;
  const hy = Sy - (slump ? 18 : 22) + br*.3;
  const mouth = [hx+14*Math.cos(nod)-9.4*Math.sin(nod), hy+14*Math.sin(nod)+9.4*Math.cos(nod)];
  const at = armTargets(P,tt,Sy,br,mouth,lift);
  const sF = [lean+14,Sy+8], sN = [lean-14+(smith ? 6 : 0),Sy+8];
  const far = ik(...sF,...at.f,44,42,at.cross ? -1 : 1);
  const near = ik(...sN,...at.n,44,42);
  return { tt, ph, pose, hipY, lean, Sy, hx, hy, nod, mouth, slump, at, sF, sN, far, near };
}
