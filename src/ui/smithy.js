import { passage, HOURS, costTime } from './rest.js';
import { present } from '../sim/presence.js';
// Sancak — the forge. Three benches: the furnace (charcoal, smelting, refining), the melting pot
// (break down weapons you carry, learning their parts) and the anvil (assemble a weapon part by
// part, watch it take shape, name it). Each smith (you or a companion) has their own stamina.
import { t as Tt, locale } from '../i18n/index.js';
import { el, panel, toast, fmt, clear, choice, tabs, bar, esc } from './ui.js';
import { MATERIALS, MATERIAL_RECIPES, CRAFT_PARTS, CRAFT_PART_INDEX, validateCraft, craftCost, craftWeapon, smeltYield, ITEMS, itemPower, ARMOR_PIECES, ARMOR_STYLES, ARMOR_METALS, armorCost, craftArmor } from '../data/items.js';
import { playerHero, giveSkillXp, perkEffects, addItem, removeItem, marketPrice } from '../sim/player.js';
import { RNG, hash, hashStr, clamp } from '../core/rng.js';
import { GOODS } from '../data/goods.js';

let cssDone = false;
function css() { if (cssDone) return; cssDone = true; if (document.querySelector('link[data-sk="commerce"]')) return; document.head.append(el('link', { rel: 'stylesheet', href: 'css/commerce.css' })); }

const STARTER = ['blade_straight_wrought_iron', 'blade_short_wrought_iron', 'head_bearded_wrought_iron', 'head_leaf_wrought_iron', 'head_flanged_wrought_iron',
  'guard_bar_wrought_iron', 'pommel_round_wrought_iron', 'grip_short', 'haft_short', 'pole'];
const METAL_SKILL = { wrought_iron: 0, steel: 25, fine_steel: 75, hare_steel: 175, hardwood: 0 };
const SLOT_NAME = { blade: 'Ağız', head: 'Baş', guard: 'Balçak', grip: 'Kabza / Sap', pommel: 'Topuz' };

// Smithing materials live in the party's saddlebags (inventory goods), so what the forge makes
// can be sold in any market and what you buy at market can go into the forge.
export function smithState(g) {
  const fresh = !g.player.smith;
  const st = (g.player.smith ||= { mats: { hardwood: 4, charcoal: 2, iron_ore: 3 }, unlocked: STARTER.slice(), stam: {}, stamDay: g.day, made: 0 });
  if (st.mats) { const inv = g.player.inventory.goods; for (const [k, n] of Object.entries(st.mats)) if (n > 0) inv[k] = (inv[k] || 0) + n; delete st.mats; if (!fresh) st.migrated = true; }
  // stamina recovers 15 a day
  const days = g.day - (st.stamDay ?? g.day);
  if (days > 0) { for (const id in st.stam) st.stam[id] = Math.min(maxStamina(g, id), st.stam[id] + days * 15); st.stamDay = g.day; }
  return st;
}
export const matCount = (g, id) => g.player.inventory.goods[id] || 0;
export function addMat(g, id, n) { const inv = g.player.inventory.goods; const v = (inv[id] || 0) + n; if (v > 0.0001) inv[id] = v; else delete inv[id]; }
export function maxStamina(g, heroId) { const h = g.heroes[heroId]; return Math.round(100 + (h?.skills?.smithing || 0) * 0.6); }
function stamina(g, heroId) { const st = smithState(g); if (st.stam[heroId] == null) st.stam[heroId] = maxStamina(g, heroId); return st.stam[heroId]; }
function staminaCost(g, heroId, base) { const fx = perkEffects(g, heroId); return Math.max(1, Math.round(base * (1 - (fx.smithingStamina || 0)))); }
function spend(g, heroId, n) { const st = smithState(g); st.stam[heroId] = Math.max(0, stamina(g, heroId) - n); }

// Register crafted items so the rest of the game (inventory, equipment, trade) can see them.
export function registerCrafted(g) { for (const it of Object.values(g.player?.craftedItems || {})) ITEMS[it.id] = it; }

// ------------------------------------------------------------------ weapon drawing
const METAL_LOOK = {
  wrought_iron: ['#6b6a66', '#9b988f', '#3a3936'], steel: ['#8d969b', '#d4dbde', '#4a5156'],
  fine_steel: ['#9fb0bc', '#eef6fb', '#526472'], hare_steel: ['#8e9aa3', '#f4f8fa', '#3b4650'],
};
export function drawWeapon(canvas, parts) {
  const P = {}; for (const id of Object.values(parts)) { const p = CRAFT_PART_INDEX[id]; if (p) P[p.slot] = p; }
  const x = canvas.getContext('2d'); const W = canvas.width, H = canvas.height;
  x.clearRect(0, 0, W, H);
  // floor glow
  const gl = x.createRadialGradient(W / 2, H * 0.62, 10, W / 2, H * 0.62, W * 0.6); gl.addColorStop(0, 'rgba(255,140,60,.16)'); gl.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gl; x.fillRect(0, 0, W, H);
  const main = P.blade || P.head; if (!main && !P.grip) { x.fillStyle = 'rgba(233,223,198,.35)'; x.font = '16px "EB Garamond", serif'; x.textAlign = 'center'; x.fillText(Tt('Örs boş'), W / 2, H / 2); return; }
  // layout in cm → px. Whole weapon length:
  const gripLen = P.grip ? P.grip.stats.reach : 12;
  const bladeLen = P.blade ? P.blade.stats.reach : 0;
  const headLen = P.head ? Math.max(18, P.head.stats.reach + 14) : 0;
  const total = gripLen + bladeLen + headLen + 14;
  const sc = (H - 30) / Math.max(total, 70);
  const cx = W / 2; let y = H - 15; // draw from pommel up
  const metal = m => METAL_LOOK[m] || METAL_LOOK.wrought_iron;
  // pommel
  if (P.pommel) {
    const [b, hi, lo] = metal(P.pommel.material); const r = P.pommel.id.includes('wheel') || P.pommel.id.includes('disk') ? 7 : 6;
    x.fillStyle = b; x.beginPath();
    if (P.pommel.id.includes('faceted')) { x.moveTo(cx, y - r * 2); x.lineTo(cx + r, y - r); x.lineTo(cx, y); x.lineTo(cx - r, y - r); x.closePath(); }
    else if (P.pommel.id.includes('pear')) x.ellipse(cx, y - r, r * 0.8, r * 1.15, 0, 0, Math.PI * 2);
    else x.arc(cx, y - r, r * (P.pommel.id.includes('wheel') || P.pommel.id.includes('disk') ? 1.25 : 1), 0, Math.PI * 2);
    x.fill(); x.strokeStyle = lo; x.lineWidth = 1.2; x.stroke(); x.fillStyle = hi; x.beginPath(); x.arc(cx - 2, y - r - 2, 1.6, 0, Math.PI * 2); x.fill();
    y -= r * 2;
  }
  // grip / haft
  const gl2 = gripLen * sc, haft = P.grip?.haft;
  const gw = haft ? 5 : 7;
  const wood = x.createLinearGradient(cx - gw, 0, cx + gw, 0); wood.addColorStop(0, '#3b2414'); wood.addColorStop(.5, '#7a5230'); wood.addColorStop(1, '#2c1a0e');
  x.fillStyle = wood; x.fillRect(cx - gw / 2, y - gl2, gw, gl2);
  if (!haft) { x.strokeStyle = 'rgba(20,10,4,.75)'; x.lineWidth = 1; for (let t = y - gl2 + 3; t < y; t += 4) { x.beginPath(); x.moveTo(cx - gw / 2, t); x.lineTo(cx + gw / 2, t + 2.5); x.stroke(); } }
  else { x.strokeStyle = 'rgba(255,220,170,.12)'; x.beginPath(); x.moveTo(cx - 1, y); x.lineTo(cx - 1, y - gl2); x.stroke(); }
  y -= gl2;
  // guard
  if (P.guard) {
    const [b, hi, lo] = metal(P.guard.material); const k = P.guard.id;
    const gwid = k.includes('basket') ? 26 : k.includes('disc') ? 18 : k.includes('shell') ? 22 : k.includes('curl') || k.includes('sbend') ? 30 : 32;
    x.fillStyle = b; x.strokeStyle = lo; x.lineWidth = 1.2;
    if (k.includes('shell')) { x.beginPath(); x.ellipse(cx, y - 1, gwid / 2, 7, 0, Math.PI, Math.PI * 2); x.closePath(); x.fill(); x.stroke(); }
    else if (k.includes('disc')) { x.beginPath(); x.ellipse(cx, y - 2, gwid / 2, 4, 0, 0, Math.PI * 2); x.fill(); x.stroke(); }
    else if (k.includes('curl') || k.includes('sbend')) { x.beginPath(); x.moveTo(cx - gwid / 2, y + 4); x.quadraticCurveTo(cx - gwid / 3, y - 6, cx, y - 3); x.quadraticCurveTo(cx + gwid / 3, y - 6, cx + gwid / 2, y + 4); x.lineWidth = 4; x.strokeStyle = b; x.stroke(); }
    else if (k.includes('basket')) { x.beginPath(); x.moveTo(cx - gwid / 2, y - 3); x.quadraticCurveTo(cx - gwid / 2 - 4, y + 18, cx - gw / 2, y + 24); x.lineTo(cx + gw / 2, y + 24); x.quadraticCurveTo(cx + gwid / 2 + 4, y + 18, cx + gwid / 2, y - 3); x.closePath(); x.globalAlpha = .85; x.fill(); x.globalAlpha = 1; x.stroke(); }
    else { x.fillRect(cx - gwid / 2, y - 5, gwid, 5); x.strokeRect(cx - gwid / 2, y - 5, gwid, 5); }
    x.fillStyle = hi; x.fillRect(cx - gwid / 2 + 2, y - 4.5, gwid / 3, 1);
    y -= 5;
  }
  // blade
  if (P.blade) {
    const [b, hi, lo] = metal(P.blade.material); const k = P.blade.id;
    const L = bladeLen * sc; const w0 = k.includes('cleaver') ? 13 : k.includes('needle') ? 5 : k.includes('broad') ? 11 : k.includes('short') ? 8 : k.includes('long') ? 8 : 9;
    x.save();
    const grd = x.createLinearGradient(cx - w0, 0, cx + w0, 0); grd.addColorStop(0, lo); grd.addColorStop(.45, hi); grd.addColorStop(.55, b); grd.addColorStop(1, lo);
    x.fillStyle = grd; x.beginPath();
    if (k.includes('cleaver')) {
      x.moveTo(cx - w0 / 2, y); x.lineTo(cx - w0 / 2, y - L); x.lineTo(cx + w0 / 2 + 3, y - L * 0.8); x.lineTo(cx + w0 / 2, y);
    } else if (k.includes('curved') || k.includes('sickle') || k.includes('hooked')) {
      const bend = k.includes('sickle') ? L * 0.22 : k.includes('hooked') ? L * 0.07 : L * 0.12;
      x.moveTo(cx - w0 / 2, y); x.quadraticCurveTo(cx - w0 / 2 + bend * 0.2, y - L * 0.6, cx + bend, y - L);
      x.quadraticCurveTo(cx + w0 / 2 + bend * 0.7, y - L * 0.55, cx + w0 / 2, y);
    } else {
      x.moveTo(cx - w0 / 2, y); x.lineTo(cx - w0 / 2 * 0.8, y - L * 0.86); x.lineTo(cx, y - L); x.lineTo(cx + w0 / 2 * 0.8, y - L * 0.86); x.lineTo(cx + w0 / 2, y);
    }
    x.closePath(); x.fill(); x.strokeStyle = lo; x.lineWidth = .8; x.stroke();
    x.clip();
    // fuller
    if (!k.includes('curved') && !k.includes('sickle') && !k.includes('short')) { x.fillStyle = 'rgba(0,0,0,.22)'; x.fillRect(cx - 1.2, y - L * 0.75, 2.4, L * 0.72); }
    // hare steel ripples (watered pattern)
    if (P.blade.material === 'hare_steel') {
      x.globalAlpha = .35; x.strokeStyle = '#f8fbff'; x.lineWidth = .7;
      for (let i = 0; i < 26; i++) { x.beginPath(); const yy = y - (i / 26) * L; for (let t = -w0; t <= w0; t += 1.5) x.lineTo(cx + t, yy + Math.sin(t * 0.9 + i * 1.7) * 2.2); x.stroke(); }
      x.globalAlpha = 1;
    }
    // edge glint
    x.fillStyle = 'rgba(255,255,255,.45)'; x.fillRect(cx - w0 / 2 + 1, y - L * 0.8, 0.8, L * 0.7);
    x.restore();
  }
  // head on a haft
  if (P.head) {
    const [b, hi, lo] = metal(P.head.material); const k = P.head.id;
    const top = y - (P.grip?.pole ? 0 : 0);
    x.fillStyle = b; x.strokeStyle = lo; x.lineWidth = 1.2;
    const hy = top - 6; x.beginPath();
    if (k.includes('bearded')) { x.moveTo(cx + 2, hy); x.lineTo(cx + 22, hy - 10); x.quadraticCurveTo(cx + 26, hy + 8, cx + 18, hy + 24); x.lineTo(cx + 2, hy + 10); }
    else if (k.includes('broad_axe')) { x.moveTo(cx + 2, hy - 2); x.lineTo(cx + 26, hy - 16); x.quadraticCurveTo(cx + 34, hy + 6, cx + 26, hy + 26); x.lineTo(cx + 2, hy + 12); }
    else if (k.includes('flanged')) { for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; x.moveTo(cx, hy + 6); x.lineTo(cx + Math.cos(a) * 12, hy + 6 + Math.sin(a) * 9); } x.closePath(); x.lineWidth = 4; x.strokeStyle = b; x.stroke(); x.beginPath(); x.arc(cx, hy + 6, 6, 0, 7); }
    else if (k.includes('star')) { x.arc(cx, hy + 4, 9, 0, 7); x.fill(); x.stroke(); x.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; x.moveTo(cx + Math.cos(a) * 8, hy + 4 + Math.sin(a) * 8); x.lineTo(cx + Math.cos(a) * 15, hy + 4 + Math.sin(a) * 15); } x.lineWidth = 2.5; x.strokeStyle = lo; x.stroke(); x.beginPath(); }
    else if (k.includes('leaf')) { x.moveTo(cx, hy - 30); x.quadraticCurveTo(cx + 9, hy - 12, cx + 2, hy + 6); x.lineTo(cx - 2, hy + 6); x.quadraticCurveTo(cx - 9, hy - 12, cx, hy - 30); }
    else if (k.includes('bodkin')) { x.moveTo(cx, hy - 34); x.lineTo(cx + 4, hy - 4); x.lineTo(cx + 2, hy + 6); x.lineTo(cx - 2, hy + 6); x.lineTo(cx - 4, hy - 4); }
    else if (k.includes('hammer')) { x.rect(cx - 12, hy - 2, 16, 11); x.moveTo(cx + 4, hy); x.lineTo(cx + 20, hy + 4); x.lineTo(cx + 4, hy + 8); }
    else if (k.includes('raven')) { x.moveTo(cx - 8, hy - 1); x.lineTo(cx + 2, hy - 3); x.quadraticCurveTo(cx + 20, hy, cx + 32, hy + 12); x.quadraticCurveTo(cx + 16, hy + 6, cx + 2, hy + 8); x.lineTo(cx - 8, hy + 8); }
    else if (k.includes('winged')) { x.moveTo(cx, hy - 30); x.quadraticCurveTo(cx + 8, hy - 12, cx + 2, hy + 2); x.lineTo(cx + 9, hy + 4); x.lineTo(cx + 9, hy + 7); x.lineTo(cx - 9, hy + 7); x.lineTo(cx - 9, hy + 4); x.lineTo(cx - 2, hy + 2); x.quadraticCurveTo(cx - 8, hy - 12, cx, hy - 30); }
    else if (k.includes('moon')) { x.moveTo(cx + 2, hy - 16); x.quadraticCurveTo(cx + 44, hy + 6, cx + 2, hy + 30); x.quadraticCurveTo(cx + 22, hy + 7, cx + 2, hy - 16); }
    else if (k.includes('glaive')) { x.moveTo(cx - 2, hy + 8); x.lineTo(cx - 2, hy - 30); x.quadraticCurveTo(cx + 18, hy - 22, cx + 12, hy + 4); x.lineTo(cx + 2, hy + 8); }
    x.closePath(); x.fill(); x.stroke();
    x.fillStyle = hi; x.globalAlpha = .55; x.fillRect(cx + 3, hy - 4, 2, 8); x.globalAlpha = 1;
  }
}

// ------------------------------------------------------------------ armour drawing
const LEATHER_LOOK = ['#6b4026', '#a9744a', '#3a2214'];
export function drawArmor(canvas, pieceId, styleId, metalId) {
  const x = canvas.getContext('2d'); const W = canvas.width, H = canvas.height;
  x.clearRect(0, 0, W, H);
  const gl = x.createRadialGradient(W / 2, H * 0.55, 10, W / 2, H * 0.55, W * 0.6); gl.addColorStop(0, 'rgba(255,140,60,.14)'); gl.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gl; x.fillRect(0, 0, W, H);
  if (!pieceId || !styleId) return;
  const [b, hi, lo] = styleId === 'leather' ? LEATHER_LOOK : (METAL_LOOK[metalId] || METAL_LOOK.wrought_iron);
  const cx = W / 2, cy = H * 0.5;
  x.save(); x.beginPath();
  if (pieceId === 'head') { x.moveTo(cx - 52, cy + 30); x.quadraticCurveTo(cx - 58, cy - 70, cx, cy - 78); x.quadraticCurveTo(cx + 58, cy - 70, cx + 52, cy + 30); x.lineTo(cx + 30, cy + 34); x.lineTo(cx + 26, cy - 4); x.lineTo(cx - 26, cy - 4); x.lineTo(cx - 30, cy + 34); }
  else if (pieceId === 'body') { x.moveTo(cx - 40, cy - 110); x.lineTo(cx - 88, cy - 86); x.lineTo(cx - 92, cy - 20); x.lineTo(cx - 64, cy - 14); x.lineTo(cx - 62, cy + 100); x.quadraticCurveTo(cx, cy + 116, cx + 62, cy + 100); x.lineTo(cx + 64, cy - 14); x.lineTo(cx + 92, cy - 20); x.lineTo(cx + 88, cy - 86); x.lineTo(cx + 40, cy - 110); x.quadraticCurveTo(cx, cy - 86, cx - 40, cy - 110); }
  else if (pieceId === 'hands') { for (const sx of [-1, 1]) { const ox = cx + sx * 46; x.moveTo(ox - 22, cy + 60); x.lineTo(ox - 26, cy - 10); x.quadraticCurveTo(ox - 28, cy - 60, ox - 12, cy - 64); x.lineTo(ox + 18, cy - 60); x.quadraticCurveTo(ox + 30, cy - 30, ox + 22, cy + 60); x.closePath(); } }
  else { for (const sx of [-1, 1]) { const ox = cx + sx * 30; x.moveTo(ox - 20, cy - 110); x.lineTo(ox + 20, cy - 110); x.lineTo(ox + 18, cy + 70); x.quadraticCurveTo(ox + sx * 36, cy + 96, ox + sx * 40, cy + 110); x.lineTo(ox - sx * 22, cy + 110); x.lineTo(ox - 18, cy + 70); x.closePath(); } }
  const grd = x.createLinearGradient(cx - 90, 0, cx + 90, 0); grd.addColorStop(0, lo); grd.addColorStop(.4, hi); grd.addColorStop(.6, b); grd.addColorStop(1, lo);
  x.fillStyle = grd; x.fill(); x.strokeStyle = 'rgba(0,0,0,.55)'; x.lineWidth = 2; x.stroke();
  x.clip();
  x.globalAlpha = .55; x.strokeStyle = lo; x.lineWidth = 1;
  if (styleId === 'scale') { for (let yy = cy - 120; yy < cy + 120; yy += 9) for (let xx = cx - 100 + ((yy / 9) % 2) * 5; xx < cx + 100; xx += 10) { x.beginPath(); x.arc(xx, yy, 5.5, 0, Math.PI); x.stroke(); } }
  else if (styleId === 'mail') { for (let yy = cy - 120; yy < cy + 120; yy += 4) for (let xx = cx - 100 + ((yy / 4) % 2) * 2; xx < cx + 100; xx += 4) { x.beginPath(); x.arc(xx, yy, 1.6, 0, Math.PI * 2); x.stroke(); } }
  else if (styleId === 'lamellar') { for (let yy = cy - 120; yy < cy + 120; yy += 16) for (let xx = cx - 100; xx < cx + 100; xx += 7) { x.strokeRect(xx, yy, 6, 15); } x.strokeStyle = '#5b3a20'; for (let yy = cy - 120; yy < cy + 120; yy += 16) { x.beginPath(); x.moveTo(cx - 100, yy + 8); x.lineTo(cx + 100, yy + 8); x.stroke(); } }
  else if (styleId === 'plate') { x.lineWidth = 2; for (let yy = cy - 90; yy < cy + 120; yy += 34) { x.beginPath(); x.moveTo(cx - 100, yy); x.quadraticCurveTo(cx, yy + 10, cx + 100, yy); x.stroke(); } x.fillStyle = '#fff'; x.globalAlpha = .18; x.fillRect(cx - 18, cy - 120, 10, 240); x.globalAlpha = .7; x.fillStyle = lo; for (let i = 0; i < 9; i++) { x.beginPath(); x.arc(cx - 70 + i * 17, cy - 60, 2, 0, 7); x.fill(); } }
  else { x.setLineDash([4, 4]); x.strokeStyle = '#e3c48f'; for (let yy = cy - 100; yy < cy + 120; yy += 40) { x.beginPath(); x.moveTo(cx - 100, yy); x.lineTo(cx + 100, yy); x.stroke(); } x.setLineDash([]); }
  if (metalId === 'hare_steel' && styleId !== 'leather') { x.globalAlpha = .3; x.strokeStyle = '#f8fbff'; for (let i = 0; i < 30; i++) { x.beginPath(); const yy = cy - 120 + i * 8; for (let t = -100; t <= 100; t += 3) x.lineTo(cx + t, yy + Math.sin(t * 0.07 + i * 1.7) * 3); x.stroke(); } }
  x.restore();
}

// ------------------------------------------------------------------ the forge screen
export function openSmithy(ctx, s) {
  css();
  const g = ctx.g;
  const st = smithState(g);
  let smithId = g.player.heroId;
  const sel = { blade: null, head: null, guard: null, grip: null, pommel: null };
  let slot = 'blade';
  const names = { armour: '', anvil: '' };
  const nameInput = (key, preview) => el('input.sk-sm__name', {
    placeholder: Tt(preview.name), value: names[key], maxlength: 32,
    'aria-label': locale().startsWith('en') ? 'Item name (up to 32 characters)' : 'Eşya adı (en fazla 32 karakter)',
    oninput: e => { names[key] = e.target.value.slice(0, 32); },
  });
  const arm = { piece: 'body', style: 'leather', metal: 'wrought_iron' };
  const P = panel(locale().startsWith('en') ? `${s.name} Smithy` : `${s.name} Demirhanesi`, { wide: true, sub: 'Kömür, demir, sabır' });
  const smiths = () => [g.player.heroId, ...g.player.companions].map(id => g.heroes[id]).filter(h => present(g,h));
  const skill = () => g.heroes[smithId]?.skills?.smithing || 0;
  // Materials are trade goods now: the forge buys and sells at this town's market price.
  // In a town the stall's own prices hold (skill, perks, market day, and a buy-back always below the sale).
  const atStall = id => ctx.sim && s.kind === 'town' && GOODS[id] && s.market;
  const base = id => Math.round((GOODS[id]?.basePrice || MATERIALS[id].price) * clamp((s.prosperity || 3000) / 4000, 0.8, 1.3));
  const matPrice = id => atStall(id) ? marketPrice(g, ctx.sim, s, id, true) : base(id);
  const matSell = id => atStall(id) ? marketPrice(g, ctx.sim, s, id, false) : Math.max(1, Math.floor(base(id) * 0.85));

  function left() {
    const col = el('div.sk-sm__col');
    col.append(el('div.sk-section', {}, 'Demirci'));
    for (const h of smiths()) {
      const mx = maxStamina(g, h.id), cur = stamina(g, h.id);
      col.append(el('button.sk-sm__mat', {
        style: { width: '100%', background: 'none', color: 'inherit', border: 'none', fontFamily: 'inherit', cursor: 'pointer', opacity: smithId === h.id ? 1 : .75 },
        'aria-pressed': String(smithId === h.id),
        onclick: () => { smithId = h.id; draw(); P.body.querySelector('button.sk-sm__mat[aria-pressed="true"]')?.focus({ preventScroll: true }); },
      },
        el('span', {}, (smithId === h.id ? '⚒ ' : '') + h.name), el('span.muted', {}, Tt('Demircilik {p1}', { p1: h.skills?.smithing || 0 }))));
      if (smithId === h.id) col.append(el('div.sk-sm__stam', {}, el('div.lbl', {}, Tt('Dayanıklılık {p1}/{p2}', { p1: Math.round(cur), p2: mx })), bar(cur, mx)));
    }
    col.append(el('div.sk-section', {}, 'Malzeme'), el('div.sk-sm__mat', {}, el('span', {}, 'Kese'),
      el('b', {}, Tt('{p1} altın', { p1: fmt(g.player.gold) }))));
    for (const id of Object.keys(MATERIALS)) {
      const n = matCount(g, id), pr = matPrice(id), sp = matSell(id);
      const townStock = s.kind === 'town' && s.market ? Math.floor(s.market[id] || 0) : 99;
      col.append(el('div.sk-sm__mat', { tip: MATERIALS[id].desc, style: { flexWrap: 'wrap' } }, el('span', {}, MATERIALS[id].name, ' ', el('b', {}, '×' + n)),
        el('span', { style: { display: 'flex', gap: '2px', marginLeft: 'auto' } }, el('button.sk-btn.small', {
          'aria-label': [Tt('Al'), Tt(MATERIALS[id].name), Tt('{p1} altın', { p1: fmt(pr) })].join(' · '),
          disabled: g.player.gold < pr || townStock < 1 ? true : null, onclick: () => { if (P.root.inert || !col.isConnected || g.player.gold < pr || townStock < 1) return; g.player.gold -= pr; addMat(g, id, 1); if (s.market) s.market[id] = Math.max(0, (s.market[id] || 0) - 1); ctx.refresh(); draw(); }, tip: townStock < 1 ? Tt('Pazarda kalmadı') : Tt('{p1} altın (pazar: {p2})', { p1: pr, p2: townStock }) }, Tt('Al'), ' ', fmt(pr)),
          el('button.sk-btn.small', {
            'aria-label': [Tt('Sat'), Tt(MATERIALS[id].name), Tt('{p1} altın', { p1: fmt(sp) })].join(' · '),
            disabled: n < 1 ? true : null, onclick: () => { if (P.root.inert || !col.isConnected || n < 1) return; g.player.gold += sp; addMat(g, id, -1); if (s.market) s.market[id] = (s.market[id] || 0) + 1; ctx.refresh(); draw(); }, tip: Tt('{p1} altına sat', { p1: sp }) }, Tt('Sat'), ' ', fmt(sp)))));
    }
    col.append(el('p.muted', { style: { fontSize: '.82rem' } }, 'Malzemeler heybende durur: pazarda satılır, pazardan alınır. Dayanıklılık günde 15 dolar; yoldaşların da örsün başına geçebilir.'));
    return col;
  }

  function furnace() {
    const box = el('div');
    box.append(el('p.muted', {}, 'Cevher erir, demir dövülür, çelik katlanır. Daha iyi metal daha iyi silah demektir.'));
    for (const r of MATERIAL_RECIPES) {
      const can = r.inputs.every(i => matCount(g, i.mat) >= i.n);
      const sc = staminaCost(g, smithId, r.stamina);
      const lock = skill() < r.skill;
      box.append(el('div.sk-sm__recipe', {},
        el('div', {}, el('b', {}, r.name), el('div.io', {}, r.inputs.map(i => `${i.n}× ${MATERIALS[i.mat].name}`).join(' + '), ' ⟶ ', r.outputs.map(o => `${o.n}× ${MATERIALS[o.mat].name}`).join(' + '))),
        el('button.sk-btn.small' + (lock ? '' : '.green'), { disabled: !can || lock || stamina(g, smithId) < sc ? true : null, tip: lock ? Tt('Demircilik {p1} gerek', { p1: r.skill }) : Tt('{p1} dayanıklılık', { p1: sc }), onclick: async event => {
          if (!event.currentTarget.isConnected || P.root.inert) return;
          for (const i of r.inputs) addMat(g, i.mat, -i.n); for (const o of r.outputs) addMat(g, o.mat, o.n);
          spend(g, smithId, sc); giveSkillXp(g, 'smithing', 12 + r.skill * 0.3, smithId); ctx.audio?.sfx?.('hammer');
          await passage(ctx,'refine');
          toast(`${Tt(r.name)}: ${r.outputs.map(o => `${o.n}× ${Tt(MATERIALS[o.mat].name)}`).join(', ')}`); draw();
        } }, lock ? `🔒 ${r.skill}` : Tt('Ocağa sür')+costTime(HOURS.refine))));
    }
    return box;
  }

  function melt() {
    const box = el('div');
    box.append(el('p.muted', {}, 'Elindeki silahları eritip metaline geri döndür. Her eritme, o silahın yapısından bir parça öğretir.'));
    const items = g.player.inventory.items.filter(it => smeltYield(ITEMS[it.id]).length);
    if (!items.length) box.append(el('p', {}, 'Eritilecek silah yok. Savaş ganimetleri iyi bir kaynaktır.'));
    for (const it of items) {
      const item = ITEMS[it.id]; const y = smeltYield(item); const sc = staminaCost(g, smithId, 6);
      box.append(el('div.sk-sm__item', {}, el('div', {}, el('b', {}, item.name), el('span.muted', {}, ` ×${it.count}`), el('div.muted', {}, '⟶ ' + y.map(m => `${m.n}× ${MATERIALS[m.mat].name}`).join(', '))),
        el('button.sk-btn.small', { disabled: stamina(g, smithId) < sc ? true : null, onclick: async event => {
          if (!event.currentTarget.isConnected || P.root.inert) return;
          removeItem(g, it.id, 1); for (const m of y) addMat(g, m.mat, m.n); spend(g, smithId, sc);
          giveSkillXp(g, 'smithing', 10, smithId);
          const learned = unlockFrom(item); ctx.audio?.sfx?.('hammer');
          await passage(ctx,'melt');
          toast(Tt('{p1} eritildi.{p2}', { p1: Tt(item.name), p2: learned ? (' ' + Tt('Öğrendin: {p1}', { p1: Tt(learned.name) })) : '' }), learned ? 'good' : 'info'); draw();
        } }, Tt('Erit')+costTime(HOURS.melt))));
    }
    return box;
  }
  function unlockFrom(item, extra = 0) {
    const kind = item.kind; const r = new RNG(hash(hashStr(item.id), st.made + st.unlocked.length));
    const pool = Object.values(CRAFT_PART_INDEX).filter(p => !st.unlocked.includes(p.id) && (METAL_SKILL[p.material] ?? 0) <= skill() + 30 && (!kind || !p.kind || p.kind === kind || p.slot === 'guard' || p.slot === 'pommel' || p.slot === 'grip'));
    if (!pool.length) return null;
    const p = r.pick(pool); st.unlocked.push(p.id); return p;
  }

  function anvil() {
    const box = el('div');
    const slots = el('div.sk-sm__slots', {}, Object.keys(SLOT_NAME).map(k => el('button.sk-sm__slot', { class: slot === k ? 'on' : '', onclick: () => { slot = k; draw(); } }, SLOT_NAME[k], el('small', {}, sel[k] ? CRAFT_PART_INDEX[sel[k]].name : '—'))));
    box.append(slots);
    const parts = el('div.sk-sm__parts');
    const list = CRAFT_PARTS[slot];
    parts.append(el('button.sk-sm__part', { class: !sel[slot] ? 'on' : '', onclick: () => { sel[slot] = null; draw(); } }, 'Yok', el('span.t', {}, 'Bu yuvayı boş bırak')));
    for (const p of list) {
      const known = st.unlocked.includes(p.id);
      const tooHard = (METAL_SKILL[p.material] ?? 0) > skill();
      const stat = p.stats.swing != null ? Tt('kesme {p1} · saplama {p2}', { p1: p.stats.swing, p2: p.stats.thrust }) : p.stats.reach != null ? Tt('menzil +{p1} · hız {p2}{p3}', { p1: p.stats.reach, p2: p.stats.speed >= 0 ? '+' : '', p3: p.stats.speed }) : Tt('hız {p1}{p2}{p3}', { p1: p.stats.speed >= 0 ? '+' : '', p2: p.stats.speed, p3: p.stats.block ? ' · ' + Tt('savunma +{p1}', { p1: p.stats.block }) : '' });
      parts.append(el('button.sk-sm__part', { class: (sel[slot] === p.id ? 'on' : '') + (known ? '' : ' locked'), disabled: known ? null : true, tip: known ? (tooHard ? Tt('Bu metal için Demircilik {p1} gerek (yine de deneyebilirsin, kalite düşer)', { p1: METAL_SKILL[p.material] }) : null) : 'Henüz öğrenilmedi: silah eriterek ya da dövdükçe açılır', onclick: () => {
        sel[slot] = p.id; if (slot === 'blade' && p) sel.head = null; if (slot === 'head') sel.blade = null; draw();
      } }, known ? p.name : '???', el('span.t', {}, known ? stat : '')));
    }
    box.append(parts, el('p.muted', { style: { fontSize: '.84rem', marginTop: '.6rem' } }, Tt('{p1}/{p2} parça biliniyor.', { p1: st.unlocked.length, p2: Object.keys(CRAFT_PART_INDEX).length })));
    return box;
  }

  function armorBench() {
    const box = el('div');
    box.append(el('p.muted', {}, 'Deri, kumaş ve metal; ölçüyü al, levhayı döv, halkayı perçinle. Deri ve kumaşı pazardan alabilirsin.'));
    const row = (label, list, key, name, lockOf) => el('div', {}, el('div.sk-section', {}, label), el('div.sk-sm__slots', {}, list.map(o => {
      const lock = lockOf ? lockOf(o) : null;
      return el('button.sk-sm__slot', { class: arm[key] === o.id ? 'on' : '', tip: lock || o.desc || null, onclick: () => { arm[key] = o.id; draw(); } }, name(o), lock ? el('small', {}, lock) : null);
    })));
    box.append(row('Parça', ARMOR_PIECES, 'piece', o => o.name));
    box.append(row('Biçim', ARMOR_STYLES, 'style', o => o.name, o => skill() < o.skill ? Tt('Demircilik {p1}', { p1: o.skill }) : null));
    if (ARMOR_STYLES.find(x => x.id === arm.style)?.metalMul) box.append(row('Metal', ARMOR_METALS.map(m => ({ ...m, id: m.mat, name: MATERIALS[m.mat].name })), 'metal', o => o.name, o => skill() < o.skill ? Tt('Demircilik {p1}', { p1: o.skill }) : null));
    return box;
  }
  function armorRight() {
    const col = el('div.sk-sm__col.sk-sm__preview');
    const cv = document.createElement('canvas'); cv.width = 240; cv.height = 300;
    const S = ARMOR_STYLES.find(x => x.id === arm.style);
    const metal = S?.metalMul ? arm.metal : null;
    drawArmor(cv, arm.piece, arm.style, metal || arm.metal);
    col.append(cv);
    const cost = armorCost(arm.piece, arm.style, metal), preview = craftArmor(arm.piece, arm.style, metal);
    if (!cost || !preview) { col.append(el('div.sk-sm__err', {}, 'Bir parça ve biçim seç.')); return col; }
    const stats = el('div.sk-sm__stats');
    const rows = [['Parça', ARMOR_PIECES.find(p => p.id === arm.piece).name], ['Zırh', preview.stats.armor], ['Ağırlık', preview.weight + ' kg'], ['Değer', Tt('{p1} altın', { p1: fmt(preview.price) })]];
    for (const [a, b] of rows) stats.append(el('div', {}, el('span.muted', {}, a), el('b', {}, String(b))));
    const lack = Object.entries(cost.materials).filter(([m, n]) => matCount(g, m) < n);
    stats.append(el('div', {}, el('span.muted', {}, 'Malzeme'), el('span', {}, Object.entries(cost.materials).map(([m, n]) => `${n}× ${GOODS[m]?.name || m} (${matCount(g, m)})`).join(', '))));
    const sc = staminaCost(g, smithId, cost.stamina);
    stats.append(el('div', {}, el('span.muted', {}, 'Zorluk'), el('b', { class: cost.difficulty > skill() ? 'neg' : 'pos' }, Tt('{p1} (sen {p2})', { p1: cost.difficulty, p2: skill() }))));
    stats.append(el('div', {}, el('span.muted', {}, 'Dayanıklılık'), el('b', {}, sc)));
    col.append(stats);
    col.append(nameInput('armour', preview));
    col.append(el('button.sk-btn.primary', { disabled: lack.length || stamina(g, smithId) < sc ? true : null, tip: lack.length ? Tt('Eksik: {p1}', { p1: lack.map(([m]) => Tt(GOODS[m]?.name || m)).join(', ') }) : null, onclick: () => forgeArmor(cost, sc, metal, cv) }, Tt('⚒ Biç ve döv')+costTime(HOURS.armour)));
    return col;
  }
  async function forgeArmor(cost, sc, metal, cv) {
    if (P.root.inert || !cv.isConnected) return;
    const r = new RNG(hash(g.day * 37 + g.hour, st.made, hashStr(smithId + 'arm')));
    const fx = perkEffects(g, smithId);
    const edge = (skill() - cost.difficulty) / 60 + (fx.craftQuality || 0) * 4 + r.gauss() * 0.6;
    const q = edge < -1 ? 'crude' : edge < 0.6 ? 'normal' : edge < 1.4 ? 'fine' : edge < 2.2 ? 'masterwork' : 'legendary';
    const cleanName = names.armour.replace(/[<>]/g, '').trim();
    const item = craftArmor(arm.piece, arm.style, metal, { quality: q, name: cleanName || undefined });
    if (!item) return;
    if (cleanName) item.id = item.id + '_' + hashStr(cleanName).toString(36);
    for (const [m, n] of Object.entries(cost.materials)) addMat(g, m, -n);
    spend(g, smithId, sc);
    ITEMS[item.id] = item; (g.player.craftedItems ||= {})[item.id] = item;
    addItem(g, item.id, 1); st.made++;
    giveSkillXp(g, 'smithing', 25 + cost.difficulty, smithId);
    ctx.audio?.sfx?.('hammer'); cv.classList.add('sk-sm__spark');
    const qName = Tt({ crude: 'kaba', normal: 'sağlam', fine: 'özenli', masterwork: 'usta işi', legendary: 'destansı' }[q]);
    await passage(ctx,'armour');
    choice('Tezgâhtan çıktı', Tt('<p><b>{p1}</b>: {p2} bir iş. Zırh {p3}, ağırlık {p4} kg.</p><p class="muted">Piyasa değeri yaklaşık {p5} altın. Heybende.</p>', { p1: esc(item.name), p2: qName, p3: item.stats.armor, p4: item.weight, p5: fmt(item.price) }), [{ label: 'Güzel', value: 1 }]);
    names.armour = ''; draw(); ctx.refresh?.();
  }

  function right() {
    if (tabIndex === 3) return armorRight();
    const col = el('div.sk-sm__col.sk-sm__preview');
    const cv = document.createElement('canvas'); cv.width = 240; cv.height = 360;
    const ids = Object.fromEntries(Object.entries(sel).filter(([, v]) => v));
    drawWeapon(cv, ids);
    col.append(cv);
    const err = Object.keys(ids).length ? validateCraft(Object.values(ids)) : 'Bir ağız ya da baş seç.';
    const cost = err ? null : craftCost(Object.values(ids));
    const preview = err ? null : craftWeapon(Object.values(ids), { quality: 'normal' });
    const stats = el('div.sk-sm__stats');
    if (preview) {
      const S = preview.stats;
      const rows = [['Tür', { '1h': 'Tek el', '2h': 'İki el', polearm: 'Uzun sap' }[preview.type]], ['Kesme', S.swing], ['Saplama', S.thrust], ['Hız', S.speed], ['Menzil', S.reach + ' cm'], ['Ağırlık', preview.weight + ' kg'], ['Güç', Math.round(itemPower(preview))]];
      if (S.block) rows.push(['Savunma', S.block]);
      for (const [a, b] of rows) stats.append(el('div', {}, el('span.muted', {}, a), el('b', {}, String(b))));
      const lack = Object.entries(cost.materials).filter(([m, n]) => matCount(g, m) < n);
      stats.append(el('div', {}, el('span.muted', {}, 'Malzeme'), el('span', {}, Object.entries(cost.materials).map(([m, n]) => `${n}× ${MATERIALS[m].name}`).join(', '))));
      const sc = staminaCost(g, smithId, cost.stamina);
      stats.append(el('div', {}, el('span.muted', {}, 'Zorluk'), el('b', { class: cost.difficulty > skill() ? 'neg' : 'pos' }, Tt('{p1} (sen {p2})', { p1: cost.difficulty, p2: skill() }))));
      stats.append(el('div', {}, el('span.muted', {}, 'Dayanıklılık'), el('b', {}, sc)));
      col.append(stats);
      col.append(nameInput('anvil', preview));
      col.append(el('button.sk-btn.primary', { disabled: lack.length || stamina(g, smithId) < sc ? true : null, tip: lack.length ? Tt('Eksik: {p1}', { p1: lack.map(([m]) => Tt(MATERIALS[m].name)).join(', ') }) : null, onclick: () => forge(ids, cost, sc, cv) }, Tt('⚒ Döv')+costTime(HOURS.forge)));
    } else col.append(el('div.sk-sm__err', {}, err));
    return col;
  }

  async function forge(ids, cost, sc, cv) {
    if (P.root.inert || !cv.isConnected) return;
    const r = new RNG(hash(g.day * 31 + g.hour, st.made, hashStr(smithId)));
    const fx = perkEffects(g, smithId);
    const edge = (skill() - cost.difficulty) / 60 + (fx.craftQuality || 0) * 4 + r.gauss() * 0.6;
    const q = edge < -1 ? 'crude' : edge < 0.6 ? 'normal' : edge < 1.4 ? 'fine' : edge < 2.2 ? 'masterwork' : 'legendary';
    const cleanName = names.anvil.replace(/[<>]/g, '').trim();
    const item = craftWeapon(Object.values(ids), { quality: q, name: cleanName || undefined });
    if (!item) return;
    if (cleanName) item.id = item.id + '_' + hashStr(cleanName).toString(36);
    for (const [m, n] of Object.entries(cost.materials)) addMat(g, m, -n);
    spend(g, smithId, sc);
    ITEMS[item.id] = item; (g.player.craftedItems ||= {})[item.id] = item;
    addItem(g, item.id, 1); st.made++;
    giveSkillXp(g, 'smithing', 30 + cost.difficulty * 1.2, smithId);
    const learned = [unlockFrom(item), skill() > 60 ? unlockFrom(item) : null].filter(Boolean);
    ctx.audio?.sfx?.('hammer');
    cv.classList.add('sk-sm__spark');
    const qName = Tt({ crude: 'kaba', normal: 'sağlam', fine: 'özenli', masterwork: 'usta işi', legendary: 'destansı' }[q]);
    await passage(ctx,'forge');
    choice('Örsten çıktı', Tt('<p><b>{p1}</b>: {p2} bir iş. Kesme {p3}, saplama {p4}, hız {p5}.</p><p class="muted">Piyasa değeri yaklaşık {p6} altın.{p7}</p>', { p1: esc(item.name), p2: qName, p3: item.stats.swing, p4: item.stats.thrust, p5: item.stats.speed, p6: fmt(item.price), p7: learned.length ? ' ' + Tt('Dövdükçe öğrendin: {p1}.', { p1: learned.map(p => Tt(p.name)).join(', ') }) : '' }), [{ label: 'Envantere koy', primary: true }]).then(() => draw());
    names.anvil = '';
  }

  let tabIndex = 2;
  function draw() {
    if (!present(g,g.heroes[smithId])) smithId = g.player.heroId;
    clear(P.body);
    const center = el('div.sk-sm__col');
    const t = tabs([{ label: 'Ocak', render: furnace }, { label: 'Eritme', render: melt }, { label: 'Örs', render: anvil }, { label: 'Zırh Tezgâhı', render: armorBench }], tabIndex, i => { const was = tabIndex; tabIndex = i; if ((was === 3) !== (i === 3)) draw(); });
    center.append(t.el);
    P.body.append(el('div.sk-sm', {}, left(), center, right()));
  }
  draw();
  return P;
}
