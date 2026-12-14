// Meeting the small folk of the road (sim/wayfarers.js): one card, three or four answers, and what came of it.
import { t as Tt } from '../i18n/index.js';
import { choice, toast } from './ui.js';
import { playerHero, playerParty, addTrait, changeRelation, giveSkillXp, addRenown, partyLimit } from '../sim/player.js';
import { addTroops, troopCount } from '../sim/game.js';
import { recruitsFor } from '../data/troops.js';
import { GOODS, FOOD_IDS } from '../data/goods.js';
import { RNG, hash } from '../core/rng.js';
import { wayfarerOptions, wayfarerName, sortOf } from '../sim/wayfarers.js';

const nearest = (g, p, r, kinds) => g.settlementsNear(p.x, p.y, r, kinds).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];

// a small drawn emblem for the card: staff and shell, drum, bandage, running figure, wolf's head
export function wayfarerArt(sort, size = 132) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); if (!g) return c;
  const s = size / 100;
  g.scale(s, s);
  const bg = g.createRadialGradient(50, 45, 8, 50, 50, 50); bg.addColorStop(0, '#efe3c4'); bg.addColorStop(1, '#b99c6a');
  g.fillStyle = bg; g.beginPath(); g.arc(50, 50, 46, 0, 7); g.fill();
  g.strokeStyle = '#5a4128'; g.lineWidth = 2.5; g.stroke();
  g.beginPath(); g.arc(50, 50, 41, 0, 7); g.lineWidth = 0.8; g.stroke();
  g.fillStyle = '#3a2a1c'; g.strokeStyle = '#3a2a1c'; g.lineCap = 'round'; g.lineJoin = 'round';
  if (sort === 'pilgrims') {
    g.lineWidth = 3.5; g.beginPath(); g.moveTo(40, 82); g.lineTo(56, 22); g.stroke();
    g.beginPath(); g.arc(59, 22, 6, Math.PI * 0.9, Math.PI * 2.4); g.lineWidth = 3; g.stroke();
    g.fillStyle = '#e9dcbc'; g.beginPath(); g.moveTo(62, 48); g.quadraticCurveTo(76, 44, 74, 60); g.quadraticCurveTo(66, 70, 58, 60); g.closePath(); g.fill(); g.lineWidth = 1.6; g.stroke();
    for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(62 + i * 0.5, 50); g.lineTo(64 + i * 3, 64 - i); g.lineWidth = 0.9; g.stroke(); }
  } else if (sort === 'wedding') {
    g.fillStyle = '#a8382a'; g.beginPath(); g.ellipse(50, 56, 24, 9, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#c84a32'; g.fillRect(26, 40, 48, 16); g.beginPath(); g.ellipse(50, 40, 24, 9, 0, 0, 7); g.fillStyle = '#efe3c4'; g.fill(); g.lineWidth = 1.6; g.stroke();
    g.beginPath(); g.moveTo(26, 40); g.lineTo(26, 56); g.moveTo(74, 40); g.lineTo(74, 56); g.stroke();
    g.lineWidth = 1; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(28 + i * 8, 47); g.lineTo(32 + i * 8, 58); g.stroke(); }
    g.lineWidth = 3; g.beginPath(); g.moveTo(60, 30); g.lineTo(76, 18); g.stroke(); g.beginPath(); g.arc(77, 17, 3.5, 0, 7); g.fill();
    g.strokeStyle = '#c8a040'; g.lineWidth = 2; g.beginPath(); g.moveTo(30, 30); g.bezierCurveTo(22, 20, 36, 14, 30, 6); g.stroke();
  } else if (sort === 'wounded') {
    g.fillStyle = '#efe3c4'; g.lineWidth = 2;
    g.save(); g.translate(50, 50); g.rotate(-0.6); g.fillRect(-28, -8, 56, 16); g.strokeRect(-28, -8, 56, 16);
    g.fillStyle = '#9a2c22'; g.beginPath(); g.arc(0, 0, 5, 0, 7); g.fill(); g.restore();
    g.save(); g.translate(50, 50); g.rotate(0.6); g.fillStyle = '#efe3c4'; g.fillRect(-28, -8, 56, 16); g.strokeRect(-28, -8, 56, 16); g.restore();
  } else if (sort === 'fugitive') {
    g.lineWidth = 4.5;
    g.beginPath(); g.arc(58, 24, 6, 0, 7); g.fill();
    g.beginPath(); g.moveTo(56, 31); g.lineTo(46, 52); g.lineTo(58, 64); g.lineTo(54, 80); g.moveTo(46, 52); g.lineTo(34, 62); g.lineTo(26, 58); g.stroke();
    g.beginPath(); g.moveTo(54, 36); g.lineTo(68, 44); g.moveTo(52, 38); g.lineTo(38, 36); g.stroke();
    g.lineWidth = 1.2; for (const y of [40, 50, 60]) { g.beginPath(); g.moveTo(16, y); g.lineTo(28, y); g.stroke(); }
  } else {
    g.fillStyle = '#4a4a46';
    g.beginPath(); g.moveTo(28, 26); g.lineTo(38, 44); g.lineTo(62, 44); g.lineTo(72, 26); g.lineTo(66, 52); g.lineTo(54, 78); g.lineTo(46, 78); g.lineTo(34, 52); g.closePath(); g.fill();
    g.fillStyle = '#e8c44a'; for (const x of [42, 58]) { g.beginPath(); g.moveTo(x - 5, 52); g.lineTo(x + 5, 50); g.lineTo(x, 55); g.closePath(); g.fill(); }
    g.fillStyle = '#2a2a28'; g.beginPath(); g.arc(50, 74, 4, 0, 7); g.fill();
  }
  return c;
}

export async function openWayfarer(ctx, q, forced) {
  const g = ctx.g, p = playerParty(g), me = playerHero(g);
  const inv = g.player.inventory.goods;
  const food = FOOD_IDS.reduce((a, id) => a + (inv[id] || 0) * (GOODS[id]?.foodValue || 1), 0);
  const room = partyLimit(g, ctx.sim).total - troopCount(p);
  const opts = wayfarerOptions(g, q, p, { food, room, medicine: me.skills?.medicine || 0, herbs: inv.herbs || 0, wood: (inv.hardwood || 0) + (inv.charcoal || 0) });
  const sort = sortOf(q);
  const list = opts.map(o => ({ label: o.label, value: o.value, tip: o.tip, disabled: o.disabled, danger: o.danger }));
  if (sort !== 'wolves') list.push({ label: Tt('Selam verip geç'), value: 'leave' });
  const sub = sort === 'wolves' ? Tt(g.isNight ? 'Gece, ağaçların arasında' : 'Karlı bir öğleden sonra') : Tt('Yolda');
  const v = await choice(wayfarerName(q), opts.text || '', list, { portrait: wayfarerArt(sort), cls: 'sk-enc sk-wayfarer', locked: forced && sort === 'wolves', sub });
  if (!v || v === 'leave') return;
  const o = opts.find(x => x.value === v); if (!o) return;
  const rng = new RNG(hash(g.day, g.hour | 0, q.id.length * 7 + 1));
  applyRoadFx(ctx, q, o.fx, rng);
  const rest = Object.values(g.parties).includes(q);
  if (o.fx.slay || o.fx.scare || sort === 'wolves') { if (rest) g.removeParty(q); }
  else if (v === 'rob' || v === 'toll' || v === 'search' || v === 'hand' || v === 'carry' || v === 'hide' || (sort === 'wounded' && v === 'tend')) { if (rest) g.removeParty(q); }
  else q.met = g.day; // they remember you greeted them; clicking them again does nothing new
  await choice(wayfarerName(q), `<p>${o.after}</p>`, [{ label: Tt('Yola devam'), primary: true }], { portrait: wayfarerArt(sort), cls: 'sk-enc sk-wayfarer' });
  ctx.markSettlementsDirty && ctx.markSettlementsDirty();
  ctx.refresh && ctx.refresh();
}

function applyRoadFx(ctx, q, fx, rng) {
  const g = ctx.g, p = playerParty(g), me = playerHero(g), inv = g.player.inventory.goods;
  if (typeof fx.gold === 'number' && fx.gold) g.player.gold = Math.max(0, g.player.gold + fx.gold);
  for (const t of ['honor', 'mercy', 'generosity', 'valor', 'calculating']) if (fx[t]) addTrait(g, t, fx[t] * 2);
  if (fx.morale) (g.player.cheer ||= []).push({ label: Tt('Yolda: {p1}', { p1: wayfarerName(q).toLocaleLowerCase('tr') }), v: fx.morale * 2, until: g.day + 3 });
  if (fx.renown) addRenown(g, fx.renown);
  if (fx.skill) giveSkillXp(g, fx.skill[0], fx.skill[1]);
  if (fx.hours) { // the road takes its hours: the world goes on while you stand there, you do not
    const was = g.player.waiting; g.player.waiting = true; g.player.safeUntil = Math.max(g.player.safeUntil || 0, g.day * 24 + g.hour + fx.hours + 1);
    try { ctx.sim.advance(fx.hours); } finally { g.player.waiting = was; }
  }
  if (fx.food) { let left = fx.food; for (const id of [...FOOD_IDS].sort((a, b) => GOODS[a].basePrice - GOODS[b].basePrice)) while (left > 0 && (inv[id] || 0) > 0) { inv[id]--; left -= GOODS[id].foodValue || 1; if (!inv[id]) delete inv[id]; } }
  if (fx.burn) { const id = ['charcoal', 'hardwood'].find(k => inv[k] > 0); if (id) { inv[id]--; if (!inv[id]) delete inv[id]; } }
  if (fx.goods) for (const [id, n] of Object.entries(fx.goods)) if (n > 0 && GOODS[id]) inv[id] = (inv[id] || 0) + n;
  if (fx.recruit) { const id = recruitsFor(me.culture)[0]; if (id) addTroops(p, id, fx.recruit); }
  if (fx.wound) for (let k = 0; k < fx.wound; k++) { const t = rng.pick(p.troops.filter(x => x.count > x.wounded)); if (t) t.wounded++; }
  if (fx.crime) { const s = nearest(g, p, 200, ['town', 'castle']); const kid = s && g.kingdomOfSettlement(s)?.id; if (kid) { g.player.crimes ||= {}; g.player.crimes[kid] = (g.player.crimes[kid] || 0) + fx.crime; } }
  if (fx.rel) { const s = g.settlements[q.home] || nearest(g, p, 120, ['village', 'town']); for (const n of s?.notables || []) changeRelation(g, n, fx.rel); }
  if (fx.relLord) { const s = nearest(g, p, 200, ['castle', 'town']); const h = s && g.heroes[g.clans[s.owner]?.leader]; if (h) changeRelation(g, h, fx.relLord); }
  if (fx.lair) {
    const lair = g.settlementsNear(p.x, p.y, 400, ['hideout']).find(s => !s.cleared && !g.player.known[s.id]);
    if (lair) { g.player.known[lair.id] = true; toast(Tt('Haritana işaretledin: {p1}.', { p1: lair.name }), 'good'); }
  }
  giveSkillXp(g, 'leadership', 10);
}
