import { TROOPS } from '../data/troops.js';
import { troopCount, healthyCount, removeTroops } from './game.js';
import { syncVeterans } from './veterans.js';

// A short dry breakaway, never through the pursuer. On a shore try the
// flanks, then shorter runs, before committing any men to a rearguard.
function wayOut(sim, p, q) {
  const heading = p.x === q.x && p.y === q.y ? p.heading : Math.atan2(p.y - q.y, p.x - q.x);
  for (const r of [12, 6, 3]) {
    for (const turn of [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, Math.PI/2, -Math.PI/2]) {
      const angle = heading + turn;
      const x = p.x + Math.cos(angle) * r, y = p.y + Math.sin(angle) * r;
      if (sim.canSteerDirectly(p, x, y)) return { x, y, angle };
    }
  }
  return null;
}

// Compare travel on the escape heading, not an old slope or a stopped marker.
// Round to the precision the player sees. An equal pace cannot open a gap.
export function withdrawalPlan(sim, p, q) {
  const route = wayOut(sim, p, q);
  if (!route) return { ok:false, reason:'blocked' };
  const pace = party => {
    const grade = sim.pf.gradeAt(party.x, party.y, route.angle);
    return Math.round(sim.speedRows(party, true, grade).total * 100) / 100;
  };
  const ours = pace(p), theirs = pace(q);
  const cost = ours > theirs ? 0 : Math.max(1, Math.ceil(troopCount(p) * 0.12));
  const ok = healthyCount(p) >= cost;
  return { ok, route, ours, theirs, cost, reason:ok ? null : 'short' };
}

export function withdraw(sim, p, q, quotedCost) {
  const plan = withdrawalPlan(sim, p, q);
  if (!plan.ok || plan.cost !== quotedCost) return false;
  sim.setDestination(p, plan.route.x, plan.route.y, { type:'point' });
  if (!p.path?.length) return false;
  if (plan.cost) {
    let left = plan.cost;
    const tier = t => TROOPS[t.id]?.tier ?? 0;
    for (const stack of p.troops.slice().sort((a,b) => tier(a) - tier(b))) {
      const n = Math.min(left, stack.count - stack.wounded);
      if (!n) continue;
      stack.xp = Math.floor((stack.xp || 0) * (stack.count - n) / stack.count);
      left -= removeTroops(p, stack.id, n);
      if (!left) break;
    }
    syncVeterans(sim.g, p);
  }
  const g = sim.g;
  g.player.waiting = false;
  g.player.waitUntil = g.player.campSince = 0;
  g.player.campPitched = false;
  g.player.safeUntil = Math.max(g.player.safeUntil || 0, g.day * 24 + g.hour + 3);
  q.disorganized = Math.max(q.disorganized || 0, 3);
  q.target = q.path = null;
  q.mode = 'idle';
  return true;
}
