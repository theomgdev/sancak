// How much the company carries and can carry, and what that and the lie of the land do to its pace.
// Kept free of other sim modules so both the sim and the screens can use it.
import { GOODS } from '../data/goods.js';
import { ITEMS } from '../data/items.js';
import { TROOPS } from '../data/troops.js';

export function cargoWeight(g) {
  let w = 0;
  for (const [gid, n] of Object.entries(g.player.inventory.goods)) w += (GOODS[gid]?.weight || 1) * n;
  for (const it of g.player.inventory.items) w += (ITEMS[it.id]?.weight || 1) * it.count;
  return w;
}
export function carryCapacity(g) {
  const p = g.parties[g.player.partyId]; let c = 30;
  for (const t of p?.troops || []) c += t.count * (TROOPS[t.id]?.mounted ? 40 : 10);
  for (const it of g.player.inventory.items) if (ITEMS[it.id]?.type === 'horse') c += 60 * it.count;
  c += (g.player.inventory.goods.horses || 0) * 50;
  return c;
}
// Overload slows the march, but gently: 10% over costs 5%, half again over costs 25%, never below 60%.
export function overloadFactor(weight, capacity) {
  if (!(capacity > 0) || weight <= capacity) return 1;
  return Math.max(0.6, 1 - 0.5 * (weight / capacity - 1));
}
// Climbing slows the march, steep descents a little too; gentle rises cost nothing.
// grade = height gained per unit of ground covered.
export function slopeFactor(grade) {
  if (grade > 0.08) return Math.max(0.6, 1 / (1 + 0.6 * (grade - 0.08)));
  if (grade < -0.6) return 0.92;
  return 1;
}
