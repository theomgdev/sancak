// The founding screen: the ground you stand on painted as the village it could become, what it asks of you, who
// comes with you, what the village will live on and what it will be called. Once the foundations are laid the same
// screen shows the work rising, day by day, while you camp at the stakes.
import { t as Tt } from '../i18n/index.js';
import { el, clear, panel, toast, choice, fmt, bar } from './ui.js';
import { goodIcon, ensureTradeCss } from './trade.js';
import { addHereAction } from './here.js';
import { GOODS } from '../data/goods.js';
import { CULTURES } from '../data/cultures.js';
import { BIOMES } from '../world/worldgen.js';
import { hash, RNG } from '../core/rng.js';
import { playerParty, playerClan, playerHero } from '../sim/player.js';
import {
  FOUND_TIER, MIN_SETTLERS, BUILD_DAYS, NEEDS, GROUND, foundingCheck, typesHere, nameOptions, cleanName, startFounding,
  siteOf, atSite, siteProgress, daysLeft, abandonFounding, maxVillages, foundedVillages, nearWater, releaseSettlers, workRate, settlersWithYou,
} from '../sim/founding.js';

const HAS_DOM = () => typeof document !== 'undefined';
export function ensureFoundingCss() {
  if (!HAS_DOM() || document.querySelector('link[data-sk="founding"]')) return;
  document.head.append(el('link', { rel: 'stylesheet', href: 'css/founding.css', dataset: { sk: 'founding' } }));
}

// ---------------------------------------------------------------------------------------------------------
// The vignette: a small painted view of the spot. Sky and far hills by biome, the fields, and the houses of the
// settlers' people, finished, framed or only staked out as the work goes on.
const SKY = {
  plains: ['#9fb6c8', '#e6dcc0'], steppe: ['#a9bccb', '#eadbb4'], hills: ['#97adc0', '#e0d6bc'], forest: ['#8ea6ad', '#d9d6c0'],
  taiga: ['#8d9fae', '#d4d6cf'], snow: ['#b4c2cf', '#eef0f0'], desert: ['#c4b49a', '#f2dcae'], oasis: ['#b9b6a0', '#f0dcb0'], marsh: ['#8f9e9a', '#d5d3bd'],
};
const ROOF = { west: '#8a4a30', empire: '#9a5236', forest: '#6a5a3a', north: '#4a4038', highland: '#7a6a48', desert: '#c9a878', steppe: '#e8e0cc' };
const WALL = { west: '#e2d6b8', empire: '#e8dcc0', forest: '#8a6a44', north: '#6a5034', highland: '#9a948a', desert: '#d8bc8a', steppe: '#d8ccb0' };
const rgb = a => `rgb(${a.map(v => Math.round(v * 255)).join(',')})`;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

function house(c, x, y, s, culture, stage) {
  const wall = WALL[culture] || WALL.west, roof = ROOF[culture] || ROOF.west;
  c.save(); c.translate(x, y); c.scale(s, s);
  c.lineJoin = 'round'; c.strokeStyle = 'rgba(30,22,14,.75)'; c.lineWidth = 1 / s * 0.9;
  // shadow on the ground, for whatever stands; a staked plot is only scratched into the turf
  if (stage !== 'stakes') { c.fillStyle = 'rgba(20,16,8,.22)'; c.beginPath(); c.ellipse(2, 1, 16, 3.5, 0, 0, Math.PI * 2); c.fill(); }
  if (stage === 'stakes') {
    c.fillStyle = 'rgba(96,68,38,.32)'; c.beginPath(); c.moveTo(-12, 0); c.lineTo(12, 0); c.lineTo(9, -5); c.lineTo(-9, -5); c.closePath(); c.fill();
    c.strokeStyle = '#5a4028'; c.lineWidth = 1.3;
    for (const [px, py, hh] of [[-9, -5, 4.5], [9, -5, 4.5], [-12, 0, 6], [12, 0, 6]]) { c.beginPath(); c.moveTo(px, py); c.lineTo(px, py - hh); c.stroke(); }
    c.strokeStyle = 'rgba(236,226,200,.85)'; c.lineWidth = 0.6;
    c.beginPath(); c.moveTo(-12, -4.5); c.lineTo(12, -4.5); c.lineTo(9, -8.5); c.lineTo(-9, -8.5); c.closePath(); c.stroke();
  } else if (stage === 'frame') {
    c.strokeStyle = '#7a5a36'; c.lineWidth = 1.6;
    for (const px of [-11, 0, 11]) { c.beginPath(); c.moveTo(px, 0); c.lineTo(px, -13); c.stroke(); }
    c.beginPath(); c.moveTo(-12, -13); c.lineTo(12, -13); c.stroke();
    c.beginPath(); c.moveTo(-12, -13); c.lineTo(0, -23); c.lineTo(12, -13); c.stroke();
    c.lineWidth = 1; c.beginPath(); c.moveTo(-6, -13); c.lineTo(-6, -18); c.moveTo(6, -13); c.lineTo(6, -18); c.stroke();
  } else if (culture === 'steppe') {
    c.fillStyle = wall; c.beginPath(); c.moveTo(-12, 0); c.lineTo(-12, -9); c.quadraticCurveTo(0, -22, 12, -9); c.lineTo(12, 0); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = '#8a3a2a'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-12, -6); c.lineTo(12, -6); c.stroke();
    c.fillStyle = '#3a2a1a'; c.fillRect(-2.5, -7, 5, 7);
  } else if (culture === 'desert') {
    c.fillStyle = wall; c.fillRect(-12, -14, 24, 14); c.strokeRect(-12, -14, 24, 14);
    c.fillStyle = '#c4a272'; c.fillRect(-13, -16, 26, 3); c.fillStyle = '#3a2a1a'; c.fillRect(-3, -8, 6, 8); c.fillRect(5, -11, 3, 3);
  } else {
    const tall = culture === 'north' ? 10 : 13;
    c.fillStyle = wall; c.fillRect(-12, -tall, 24, tall); c.strokeRect(-12, -tall, 24, tall);
    if (culture === 'west' || culture === 'empire') { c.strokeStyle = 'rgba(70,46,26,.8)'; c.beginPath(); c.moveTo(-12, -tall); c.lineTo(-4, 0); c.moveTo(12, -tall); c.lineTo(4, 0); c.stroke(); c.strokeStyle = 'rgba(30,22,14,.75)'; }
    c.fillStyle = roof; c.beginPath(); c.moveTo(-15, -tall + 1); c.lineTo(0, -tall - (culture === 'north' ? 14 : 11)); c.lineTo(15, -tall + 1); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#2a1e12'; c.fillRect(-2.5, -7, 5, 7);
    c.fillStyle = 'rgba(240,200,120,.85)'; c.fillRect(5, -tall + 4, 3, 3);
  }
  c.restore();
}
function tent(c, x, y, s, col) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.fillStyle = 'rgba(20,16,8,.2)'; c.beginPath(); c.ellipse(1, 0.5, 9, 2.2, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = col; c.strokeStyle = 'rgba(40,30,20,.7)'; c.lineWidth = 0.8 / s;
  c.beginPath(); c.moveTo(-8, 0); c.lineTo(0, -11); c.lineTo(8, 0); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = 'rgba(30,22,14,.55)'; c.beginPath(); c.moveTo(-2, 0); c.lineTo(0, -6); c.lineTo(2, 0); c.closePath(); c.fill();
  c.restore();
}
function logs(c, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s, s);
  for (let row = 0; row < 3; row++) for (let k = 0; k < 3 - row; k++) {
    const cx = -6 + row * 3 + k * 6, cy = -3 - row * 5;
    c.fillStyle = '#7a5a36'; c.fillRect(cx - 7, cy - 2.4, 14, 4.8);
    c.fillStyle = '#c8a070'; c.beginPath(); c.ellipse(cx + 7, cy, 1.6, 2.4, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(40,28,16,.8)'; c.lineWidth = 0.6; c.stroke();
  }
  c.restore();
}
// layout of the six plots, back to front, and the camp around them
const PLOTS = [[0.27, 0.60, 1.0], [0.53, 0.58, 0.95], [0.75, 0.63, 1.02], [0.16, 0.77, 1.25], [0.42, 0.83, 1.32], [0.67, 0.86, 1.38]];
export function paintSite(c, w, h, { biome = 'plains', culture = 'west', prog = 0, water = false, color = '#8a3a2a', seed = 1, planning = false } = {}) {
  const rng = new RNG(seed), sky = SKY[biome] || SKY.plains, base = BIOMES[biome]?.color || BIOMES.plains.color;
  const hz = h * 0.46;
  let gr = c.createLinearGradient(0, 0, 0, hz); gr.addColorStop(0, sky[0]); gr.addColorStop(1, sky[1]);
  c.fillStyle = gr; c.fillRect(0, 0, w, hz + 2);
  // two ranges of far hills, paler with distance
  for (const [k, amp, tone] of [[0, 0.11, 0.55], [1, 0.07, 0.35]]) {
    c.fillStyle = rgb(mix(base, [0.76, 0.8, 0.85], tone));
    c.beginPath(); c.moveTo(0, hz);
    for (let x = 0; x <= w; x += 6) c.lineTo(x, hz - h * amp * (0.55 + 0.45 * Math.sin(x / w * (5 + k * 3) + seed % 7 + k * 2)) * (biome === 'hills' || biome === 'snow' ? 1.5 : biome === 'steppe' || biome === 'desert' ? 0.6 : 1));
    c.lineTo(w, hz); c.closePath(); c.fill();
  }
  gr = c.createLinearGradient(0, hz, 0, h); gr.addColorStop(0, rgb(mix(base, [0.9, 0.88, 0.8], 0.25))); gr.addColorStop(1, rgb(mix(base, [0.1, 0.08, 0.05], 0.25)));
  c.fillStyle = gr; c.fillRect(0, hz, w, h - hz);
  // a stream in the low corner, if water is near
  if (water) {
    c.fillStyle = 'rgba(70,110,130,.85)'; c.beginPath(); c.moveTo(0, h * 0.62); c.bezierCurveTo(w * 0.12, h * 0.66, w * 0.08, h * 0.85, w * 0.18, h); c.lineTo(0, h); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(220,235,240,.45)'; c.lineWidth = 1; c.beginPath(); c.moveTo(w * 0.02, h * 0.7); c.quadraticCurveTo(w * 0.07, h * 0.78, w * 0.06, h * 0.9); c.stroke();
  }
  // the fields: wild grass at first, ploughed strips once half the work is done
  const fieldTone = prog >= 0.5 ? mix(base, [0.42, 0.32, 0.18], 0.55) : mix(base, [0.6, 0.6, 0.35], 0.15);
  for (let k = 0; k < 4; k++) {
    const x0 = w * (0.52 + k * 0.11), x1 = x0 + w * 0.1;
    c.fillStyle = rgb(mix(fieldTone, [1, 1, 1], (k % 2) * 0.06));
    c.beginPath(); c.moveTo(x0, hz + 3); c.lineTo(x1, hz + 3); c.lineTo(x1 + w * 0.04, hz + h * 0.09); c.lineTo(x0 + w * 0.03, hz + h * 0.09); c.closePath(); c.fill();
    if (prog >= 0.5) { c.strokeStyle = 'rgba(40,28,14,.25)'; c.lineWidth = 0.6; for (let f = 1; f < 5; f++) { const t = f / 5; c.beginPath(); c.moveTo(x0 + (x1 - x0) * t, hz + 3); c.lineTo(x0 + w * 0.03 + (x1 + w * 0.01 - x0) * t, hz + h * 0.09); c.stroke(); } }
  }
  // grass tufts
  c.strokeStyle = rgb(mix(base, [0, 0, 0], 0.35)); c.lineWidth = 0.8;
  for (let k = 0; k < 70; k++) { const x = rng.next() * w, y = hz + 8 + rng.next() * (h - hz - 8), s = 0.6 + (y - hz) / h * 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x - s, y - s * 2.2); c.moveTo(x, y); c.lineTo(x + s * 0.8, y - s * 2.4); c.stroke(); }
  // a few trees on the far side where there are trees to have
  if (['forest', 'taiga', 'plains', 'hills', 'marsh', 'oasis'].includes(biome)) {
    for (let k = 0; k < 9; k++) {
      const x = w * (0.02 + rng.next() * 0.25) + (k % 2) * w * 0.68, y = hz + 4 + rng.next() * 8, s = 0.7 + rng.next() * 0.5;
      c.fillStyle = biome === 'oasis' ? '#5a7a3a' : biome === 'taiga' ? '#2a3a2a' : '#3a5228';
      if (biome === 'oasis') { c.strokeStyle = '#6a5034'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 2, y - 10 * s, x + 1, y - 16 * s); c.stroke(); c.beginPath(); for (let f = 0; f < 5; f++) { const a = -Math.PI / 2 + (f - 2) * 0.6; c.moveTo(x + 1, y - 16 * s); c.quadraticCurveTo(x + 1 + Math.cos(a) * 6 * s, y - 16 * s + Math.sin(a) * 6 * s - 2, x + 1 + Math.cos(a) * 9 * s, y - 13 * s + Math.sin(a) * 4 * s); } c.stroke(); }
      else if (biome === 'taiga') { c.beginPath(); c.moveTo(x, y - 18 * s); c.lineTo(x + 5 * s, y); c.lineTo(x - 5 * s, y); c.closePath(); c.fill(); }
      else { c.beginPath(); c.arc(x, y - 9 * s, 6 * s, 0, Math.PI * 2); c.fill(); c.fillStyle = '#4a3420'; c.fillRect(x - 0.8, y - 4 * s, 1.6, 4 * s); }
    }
  }
  // the plots: finished houses, the one being raised, the rest staked out; in planning, all only staked
  const done = planning ? 0 : Math.floor(prog * PLOTS.length);
  const items = [];
  PLOTS.forEach(([px, py, s], i) => items.push({ y: py, draw: () => house(c, w * px, h * py, s * h / 230, culture, i < done ? 'house' : i === done && !planning ? 'frame' : 'stakes') }));
  const tents = planning ? 4 : Math.max(0, 4 - Math.floor(prog * 4));
  const cloth = ['#d8cba9', '#b8a888', '#a89a7a', '#cdbf9c'];
  for (let k = 0; k < tents; k++) { const px = 0.87 + (k % 2) * 0.07, py = 0.64 + k * 0.08; items.push({ y: py, draw: () => tent(c, w * px, h * py, (0.95 + k * 0.12) * h / 230, cloth[k]) }); }
  if (!planning && prog < 0.95) items.push({ y: 0.95, draw: () => logs(c, w * 0.27, h * 0.97, 1.2 * h / 230) });
  // the founder's banner on its pole
  items.push({ y: 0.62, draw: () => {
    const x = w * 0.42, y = h * 0.62, s = h / 230;
    c.strokeStyle = '#3a2c1e'; c.lineWidth = 1.6 * s; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 38 * s); c.stroke();
    c.fillStyle = color; c.beginPath(); c.moveTo(x, y - 37 * s); c.lineTo(x + 14 * s, y - 34 * s); c.lineTo(x + 12 * s, y - 27 * s); c.lineTo(x + 14 * s, y - 20 * s); c.lineTo(x, y - 22 * s); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(20,14,8,.6)'; c.lineWidth = 0.8; c.stroke();
  } });
  // the cookfire and its smoke while people still live under cloth
  if (tents) items.push({ y: 0.72, draw: () => {
    const x = w * 0.57, y = h * 0.72, s = 1.1 * h / 230;
    c.fillStyle = '#5a4a3a'; for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; c.beginPath(); c.arc(x + Math.cos(a) * 5 * s, y + Math.sin(a) * 1.6 * s, 1.4 * s, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#e8a040'; c.beginPath(); c.moveTo(x - 3 * s, y); c.quadraticCurveTo(x, y - 9 * s, x + 3 * s, y); c.closePath(); c.fill();
    c.fillStyle = 'rgba(200,196,186,.35)'; for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(x + k * 2.5 * s, y - 14 * s - k * 8 * s, (3 + k * 1.6) * s, 0, Math.PI * 2); c.fill(); }
  } });
  items.sort((a, b) => a.y - b.y).forEach(i => i.draw());
  // a soft vignette at the edges, like an illumination
  gr = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(10,8,4,.55)'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
}
function siteCanvas(opts) {
  const W = 420, H = 250, dpr = Math.min(2, (typeof devicePixelRatio !== 'undefined' && devicePixelRatio) || 1);
  const cv = el('canvas.fd-art__cv', { width: W * dpr, height: H * dpr });
  const c = cv.getContext('2d'); if (c) { c.scale(dpr, dpr); paintSite(c, W, H, opts); }
  return cv;
}

// ---------------------------------------------------------------------------------------------------------
const word = (v, lo, hi, a, b, c) => v < lo ? a : v > hi ? c : b;
function groundCard(g, biome, x, y) {
  const gd = GROUND[biome] || GROUND.plains;
  return el('div.fd-ground', {},
    el('h3', {}, Tt(gd.label)), el('p', {}, Tt(gd.text)),
    el('div.fd-facts', {},
      el('span', {}, el('small', {}, 'Büyüme'), el('b', {}, Tt(word(gd.grow, 0.85, 1.15, 'Yavaş', 'Orta', 'Hızlı')))),
      el('span', {}, el('small', {}, 'Korunma'), el('b', {}, Tt(word(gd.sec, -3, 5, 'Zor', 'Orta', 'Kolay')))),
      el('span', {}, el('small', {}, 'Su'), el('b', {}, nearWater(g, x, y) ? 'Yakında' : 'Kuyu kazılır'))));
}
const mark = ok => el('span.fd-mark' + (ok ? '.ok' : '.no'), { 'aria-label': ok ? 'tamam' : 'eksik' }, ok ? '✓' : '✕');

export function openFounding(ctx) {
  ensureTradeCss(); ensureFoundingCss();
  const g = ctx.g; if (!g?.player) return;
  const p = panel('Köy kur', { wide: true, cls: 'fd-panel', sub: siteOf(g) ? 'Duvarlar yükseliyor' : 'Yeni bir ocak, yeni bir ad' });
  const state = { vtype: null, name: null, usePeasants: false };
  const draw = () => { clear(p.body); p.body.append(siteOf(g) ? siteView(ctx, p, draw) : planView(ctx, p, state, draw)); };
  draw();
}

function planView(ctx, pnl, state, redraw) {
  const g = ctx.g, pp = playerParty(g), c = playerClan(g), me = playerHero(g);
  const chk = foundingCheck(g);
  const culture = g.player.settlers?.culture || me?.culture || c?.culture || 'west';
  const types = typesHere(g, pp.x, pp.y, chk.biome);
  if (!state.vtype || !types.some(t => t.id === state.vtype)) state.vtype = types[0]?.id;
  const names = nameOptions(g, culture);
  if (state.name == null) state.name = names[0] || '';
  const st = settlersWithYou(g);
  const water = nearWater(g, pp.x, pp.y);
  const art = el('div.fd-art', {},
    siteCanvas({ biome: GROUND[chk.biome] ? chk.biome : 'plains', culture, prog: 0, water, color: c?.color || '#8a3a2a', seed: hash(Math.round(pp.x), Math.round(pp.y)), planning: true }),
    GROUND[chk.biome] ? groundCard(g, chk.biome, pp.x, pp.y) : el('div.fd-ground', {}, el('p', {}, 'Bu toprak bir köy taşımaz. Kuru, düz ve suya yakın ama su başında olmayan bir yer ara.')));

  // what it asks of you
  const need = el('div.fd-need');
  for (const r of chk.rows) {
    const G = GOODS[r.id];
    need.append(el('div.fd-row' + (r.ok ? '' : '.miss'), {}, mark(r.ok),
      G ? goodIcon(r.id, 20) : null,
      el('span.fd-row__l', {}, G ? Tt(G.name) : r.label),
      r.need != null ? el('span.fd-row__n', {}, `${fmt(r.have)} / ${fmt(r.need)}`) : null));
  }

  // who comes with you
  const peasOpt = st.peasants > 0 ? el('label.fd-opt', {},
    el('input', { type: 'checkbox', checked: state.usePeasants || null, onchange: e => { state.usePeasants = e.target.checked; redraw(); } }),
    el('span', {}, Tt('Bölükteki bütün köylüler yerleşsin ({p1} kişi)', { p1: st.peasants }), el('small', {}, 'Kapalıysa yalnız eksik kalan kadarı askerlikten ayrılır.'))) : null;
  const people = Math.min(st.total, state.usePeasants ? st.total : Math.max(MIN_SETTLERS, st.families));
  const who = el('div.fd-who', {},
    el('p', {}, st.families ? Tt('Yanında {p1} göçmen yürüyor.', { p1: st.families }) : 'Yanında göçmen yok.', ' ',
      st.peasants ? Tt('Bölüğünde {p1} sağlam köylü var.', { p1: st.peasants }) : 'Bölüğünde köylü yok.'),
    peasOpt,
    el('p.muted', {}, Tt('Göçmen bulmanın yolları: yanmış köylerden kaçan kafileler seninle gelmeyi seçebilir; kendi köylerinden gönüllü aile alabilirsin; bölüğündeki köylüler toprağa döner. En az {p1} kişi gerekir.', { p1: MIN_SETTLERS })),
    st.families ? el('button.sk-btn.small', { onclick: () => {
      const r = releaseSettlers(g); if (!r) return;
      toast(r.home ? Tt('{p1} göçmen {p2} köyüne yerleşti.', { p1: r.n, p2: r.home.name }) : Tt('{p1} göçmen kendi yoluna gitti.', { p1: r.n }), 'info');
      ctx.refresh?.(); redraw();
    } }, 'Göçmenleri bırak') : null);

  // what the village will live on
  const kinds = el('div.fd-kinds', { role: 'radiogroup' }, types.map(t => el('button.fd-kind' + (t.id === state.vtype ? '.on' : ''), {
    role: 'radio', 'aria-checked': t.id === state.vtype ? 'true' : 'false', onclick: () => { state.vtype = t.id; redraw(); },
  }, el('span.fd-kind__ic', {}, t.produces.map(pr => goodIcon(pr.good, 24))), el('b', {}, Tt(t.name)),
    el('small', {}, t.produces.map(pr => Tt(GOODS[pr.good]?.name || pr.good)).join(', ')))));

  // its name
  const nameErr = el('small.fd-name__err');
  const input = el('input.fd-name__in', { type: 'text', maxlength: 24, value: state.name, 'aria-label': 'Köyün adı', oninput: e => { state.name = e.target.value; check(); } });
  const chips = el('div.fd-chips', {}, names.map(n => el('button.fd-chip', { onclick: () => { state.name = n; input.value = n; check(); }, text: n })));
  const go = el('button.sk-btn.primary.fd-go', { onclick: async () => {
    const nm = cleanName(g, state.name); if (!nm.ok) { check(); return; }
    const vt = types.find(t => t.id === state.vtype);
    const ok = await choice(Tt('{p1} için temel at', { p1: nm.name }),
      Tt('<p>Kereste, alet ve tohumluk tahıl iniyor; {p2} altın ustalara ve ilk kışın ekmeğine gidiyor. {p3} kişi kazmaya sarılacak.</p><p>İş aşağı yukarı {p4} gün sürer, ama yalnız sen kamp kurup başında durdukça ilerler. Yola çıkarsan iş bekler. Vazgeçersen altın geri gelmez.</p><p class="muted">Köy: {p5} · {p6}</p>', {
        p2: fmt(chk.rows.find(r => r.id === 'gold')?.need || 0), p3: people, p4: Math.round(BUILD_DAYS / workRate(g, people) * 10) / 10, p5: Tt(vt?.name || ''), p6: Tt(GROUND[chk.biome]?.label || ''),
      }), [{ label: 'Temeli at', value: 1, primary: true }, { label: 'Biraz daha düşün', value: 0 }], { cls: 'sk-enc' });
    if (!ok) return;
    const site = startFounding(g, { vtype: state.vtype, name: nm.name, usePeasants: state.usePeasants });
    if (!site) { toast('Temel atılamadı: koşullardan biri değişti.', 'war'); redraw(); return; }
    toast(Tt('{p1} için ilk kazık çakıldı. Kamp kurdun; iş başladı.', { p1: site.name }), 'good');
    if (!g.player.waiting) ctx.toggleWait?.();
    ctx.markSettlementsDirty?.(); ctx.refresh?.();
    pnl.close();
  } }, 'Temeli at');
  function check() {
    const nm = cleanName(g, state.name);
    nameErr.textContent = nm.ok ? '' : Tt(nm.why);
    go.disabled = !(chk.ok && nm.ok);
    go.title = !chk.ok ? Tt('Eksikler var: {p1}', { p1: chk.rows.filter(r => !r.ok).map(r => GOODS[r.id] ? Tt(GOODS[r.id].name) : r.label).join(', ') }) : '';
  }
  check();

  const limit = el('p.muted.fd-limit', {}, Tt('Hanedanın {p1}. katmandan başlayarak her katmanda bir köy kurabilir. Şimdi: {p2} / {p3}.', { p1: FOUND_TIER, p2: foundedVillages(g).length, p3: maxVillages(g) }));
  return el('div.fd-wrap', {}, art, el('div.fd-main', {},
    el('section', {}, el('h4', {}, 'Gerekenler'), need, limit),
    el('section', {}, el('h4', {}, 'Yerleşimciler'), who),
    el('section', {}, el('h4', {}, 'Köyün geçimi'), kinds),
    el('section', {}, el('h4', {}, 'Adı'), chips, input, nameErr),
    el('div.fd-foot', {}, go, el('button.sk-btn', { onclick: () => pnl.close() }, 'Kapat'))));
}

function siteView(ctx, pnl, redraw) {
  const g = ctx.g, site = siteOf(g), c = playerClan(g), here = atSite(g);
  const prog = siteProgress(site);
  const art = el('div.fd-art', {},
    siteCanvas({ biome: site.biome, culture: site.culture, prog, water: nearWater(g, site.x, site.y), color: c?.color || '#8a3a2a', seed: hash(Math.round(site.x), Math.round(site.y)) }),
    groundCard(g, site.biome, site.x, site.y));
  const vt = typesHere(g, site.x, site.y, site.biome).find(t => t.id === site.vtype);
  const phase = prog < 0.2 ? 'Kazıklar çakılıyor, temel çukurları kazılıyor.' : prog < 0.45 ? 'Kütükler soyuluyor, ilk çatkılar dikiliyor.' : prog < 0.7 ? 'Tarla sürülüyor, kuyu kazılıyor, duvarlar örülüyor.' : prog < 0.95 ? 'Çatılar sazla örtülüyor; ocaklarda ilk ateş yanıyor.' : 'Son kirişler yerine oturuyor.';
  const main = el('div.fd-main', {},
    el('section', {}, el('h3.fd-site__name', { text: site.name }),
      el('div.fd-prog', {}, bar(prog * 100, 100), el('span', {}, Tt('%{p1} · aşağı yukarı {p2} gün daha', { p1: Math.round(prog * 100), p2: daysLeft(g, site) }))),
      el('p', {}, Tt(phase)),
      el('div.fd-facts', {},
        el('span', {}, el('small', {}, 'İşçi'), el('b', {}, fmt(site.people))),
        el('span', {}, el('small', {}, 'Geçim'), el('b', {}, Tt(vt?.name || ''))),
        el('span', {}, el('small', {}, 'Başlangıç'), el('b', {}, Tt('{p1} gün önce', { p1: Math.max(0, g.day - site.startDay) }))))),
    el('section', {}, here
      ? el('p', {}, g.player.waiting ? 'Kamptasın; iş sürüyor. Saati ileri aldıkça duvarlar yükselir. Yakına düşman gelirse önce ona bakarsın.' : 'Başındasın ama bölük yürüyüşe hazır; iş duruyor.')
      : el('p.neg', {}, Tt('Temel {p1} uzakta. Sen başında durmadıkça iş ilerlemez.', { p1: fmt(Math.hypot(site.x - playerParty(g).x, site.y - playerParty(g).y)) }))),
    el('div.fd-foot', {},
      here ? el('button.sk-btn.primary', { onclick: () => { ctx.toggleWait?.(); ctx.refresh?.(); pnl.close(); } }, g.player.waiting ? 'Kampı boz' : 'İşe koyul (kamp kur)')
        : el('button.sk-btn.primary', { onclick: () => { const pp = playerParty(g); ctx.sim.setDestination(pp, site.x, site.y, { type: 'point' }); ctx.map?.setPath?.(pp.path ? [[pp.x, pp.y], ...pp.path] : null); g.player.waiting = false; ctx.refresh?.(); pnl.close(); } }, 'Oraya yürü'),
      el('button.sk-btn.danger', { disabled: !here || null, title: here ? null : Tt('Vazgeçmek için temelin başında olmalısın.'), onclick: async () => {
        const v = await choice(Tt('{p1}: vazgeç', { p1: site.name }), '<p>Kazıklar sökülür, insanlar sana döner. Taşıyabildiğin kadar kereste ve aletin yarısını geri alırsın; altın gitti.</p>', [{ label: 'Vazgeç', value: 1, danger: true }, { label: 'İşe devam', value: 0, primary: true }], { cls: 'sk-enc' });
        if (!v) return;
        const back = abandonFounding(g);
        toast(Tt('Temel söküldü. Geri gelen: {p1} kereste, {p2} alet, {p3} kişi.', { p1: back.hardwood, p2: back.tools, p3: back.families + back.peasants }), 'info');
        ctx.markSettlementsDirty?.(); ctx.refresh?.(); redraw(); pnl.close();
      } }, 'Vazgeç'),
      el('button.sk-btn', { onclick: () => pnl.close() }, 'Kapat')));
  return el('div.fd-wrap', {}, art, main);
}

// ---------------------------------------------------------------------------------------------------------
// the "Burada" menu: found a village here, or go on with the one you started
addHereAction({
  id: 'site', order: 4, icon: 'build',
  show: ctx => !!siteOf(ctx.g) && atSite(ctx.g),
  label: ctx => { const s = siteOf(ctx.g); return Tt('{p1}: işe devam (%{p2})', { p1: s.name, p2: Math.round(siteProgress(s) * 100) }); },
  sub: ctx => ctx.g.player.waiting ? 'Kamptasın, iş sürüyor.' : 'Kamp kur; sen başında durdukça duvarlar yükselir.',
  why: () => null,
  run: ctx => openFounding(ctx),
});
addHereAction({
  id: 'found', order: 30, icon: 'build',
  show: ctx => !atSite(ctx.g),
  label: ctx => siteOf(ctx.g) ? Tt('Temel: {p1}', { p1: siteOf(ctx.g).name }) : 'Köy kur',
  sub: ctx => siteOf(ctx.g) ? 'Temelin durumuna bak.' : 'Toprağa bak, yerleşimcileri say, temeli at.',
  why: ctx => {
    const g = ctx.g, c = playerClan(g);
    if (siteOf(g)) return null;
    if ((c?.tier || 0) < FOUND_TIER) return Tt('Hanedanın {p1}. katmana ulaşınca köy kurabilirsin.', { p1: FOUND_TIER });
    if (foundedVillages(g).length >= maxVillages(g)) return 'Bu katmanda kurabileceğin köyü kurdun; hanedanın yükseldikçe bir köy daha.';
    return null;
  },
  run: ctx => openFounding(ctx),
});
export { NEEDS };
