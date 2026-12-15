// Sancak — the living battle map. A painterly 3/4 top-down canvas battlefield that plays back
// the event timeline of each combat phase, wrapped in a chronicle-styled DOM interface.
// Imports in Node without touching the DOM; everything browser-only happens inside openBattleScene.
import { t as Tt } from '../i18n/index.js';
import {
  createBattle, runPhase, aiChooseTactic, retreat, battleResult, availableTactics, TACTICS, CLASSES,
  nightLevel, sideStrength, terrainName, timeName, WEATHER, terrainEffects,
} from '../sim/combat.js';
import { locale as Tloc, tx as TXb } from '../i18n/index.js';
/** Translates the plain text nodes of a block built from a static HTML template. */
function trText(node) { const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode());) { const v = n.nodeValue; if (v.trim()) { const r = TXb(v); if (r !== v) n.nodeValue = r; } } }
import { RNG, hash, hash01, hashStr, clamp, lerp } from '../core/rng.js';
import { house } from './atelier.js';
import { fieldFrame, createRelief, standardBearer, standardRanks } from './fieldRelief.js';
import { Noise2 } from '../core/noise.js';
import { CULTURES } from '../data/cultures.js';

// ---------------------------------------------------------------------------------------------
// World layout (world units; the camera maps them to screen with vertical foreshortening K)
const FW = 1400, FH = 900, K = 0.6;
const GX0 = -360, GY0 = -180, GW = FW + 720, GH = FH + 440;
const GRES = 1; // ground texture pixels per world unit
const WALL_Y = 300, WALL_H = 46, GATE_X = FW / 2;
const PHASE_DUR = 6.6;
const MAX_SPRITES = 600;
const SR = 4; // sprite atlas pixels per world unit
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const SIDES = ['attacker', 'defender'];
const other = k => (k === 'attacker' ? 'defender' : 'attacker');

// ---------------------------------------------------------------------------------------------
// Colour helpers
function hexRgb(h) {
  if (typeof h !== 'string') return [120, 40, 40];
  let s = h.replace('#', '').trim();
  if (s.length === 3) s = s.split('').map(c => c + c).join('');
  const n = parseInt(s.slice(0, 6), 16);
  if (!Number.isFinite(n)) return [120, 40, 40];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgbStr = (c, a = 1) => a >= 1 ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mixRgb = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const shade = (c, t) => t >= 0 ? mixRgb(c, [255, 246, 228], t) : mixRgb(c, [12, 10, 8], -t);

// ---------------------------------------------------------------------------------------------
// Terrain palettes
const GROUND = {
  plains: { base: [92, 112, 56], alt: [122, 128, 64], dark: [58, 78, 38], blade: [[110, 140, 62], [86, 112, 48], [140, 150, 74]], dirt: [112, 92, 62], trees: 0.25, treeKind: 'broad' },
  forest: { base: [52, 72, 38], alt: [70, 82, 44], dark: [30, 44, 24], blade: [[62, 92, 42], [48, 70, 34], [84, 100, 50]], dirt: [84, 68, 46], trees: 1.0, treeKind: 'broad' },
  hills: { base: [104, 108, 64], alt: [128, 120, 76], dark: [70, 72, 46], blade: [[120, 126, 70], [96, 104, 58], [146, 138, 86]], dirt: [118, 100, 72], trees: 0.3, treeKind: 'broad', rocks: true },
  snow: { base: [214, 220, 226], alt: [236, 240, 244], dark: [168, 178, 190], blade: [[198, 206, 214], [180, 190, 200], [240, 244, 248]], dirt: [150, 146, 140], trees: 0.35, treeKind: 'pine', snow: true },
  desert: { base: [196, 164, 112], alt: [214, 186, 132], dark: [160, 128, 84], blade: [[204, 172, 120], [182, 150, 100], [224, 196, 146]], dirt: [170, 138, 96], trees: 0.05, treeKind: 'palm', sand: true },
  steppe: { base: [150, 140, 80], alt: [170, 156, 92], dark: [112, 104, 58], blade: [[176, 160, 92], [140, 130, 72], [196, 178, 104]], dirt: [140, 118, 80], trees: 0.03, treeKind: 'broad' },
  marsh: { base: [70, 86, 54], alt: [84, 96, 60], dark: [44, 56, 40], blade: [[80, 104, 58], [62, 84, 48], [100, 118, 66]], dirt: [74, 66, 46], trees: 0.35, treeKind: 'dead', water: true },
  taiga: { base: [64, 80, 56], alt: [80, 90, 62], dark: [40, 52, 38], blade: [[72, 96, 60], [58, 78, 50], [92, 108, 70]], dirt: [86, 72, 54], trees: 0.85, treeKind: 'pine' },
};

// ---------------------------------------------------------------------------------------------
// Tiny canvas factory (browser only)
function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return c;
}

// Sky & light by time of day
function lightFor(h, weather) {
  const night = nightLevel(h);
  const dusk = (h >= 5 && h < 8) || (h >= 17 && h < 21) ? 1 - Math.min(Math.abs(h - (h < 12 ? 6.2 : 19)) / 1.8, 1) : 0;
  let top = [96, 128, 150], hor = [214, 214, 196];
  if (dusk > 0) { top = mixRgb(top, [58, 66, 102], dusk); hor = mixRgb(hor, [232, 162, 98], dusk); }
  if (night > 0) { top = mixRgb(top, [8, 12, 26], night); hor = mixRgb(hor, [38, 46, 72], night); }
  if (weather === 'rain') { top = mixRgb(top, [80, 86, 94], 0.6); hor = mixRgb(hor, [140, 144, 148], 0.55); }
  if (weather === 'fog') { top = mixRgb(top, [170, 172, 168], 0.6); hor = mixRgb(hor, [200, 200, 192], 0.7); }
  if (weather === 'snow') { top = mixRgb(top, [150, 160, 172], 0.5); hor = mixRgb(hor, [210, 214, 220], 0.5); }
  // multiply tint applied over the whole scene
  let tint = [255, 255, 255], tintA = 0;
  if (dusk > 0) { tint = [255, 196, 150]; tintA = 0.35 * dusk; }
  if (night > 0) { tint = mixRgb(tint, [70, 86, 140], night); tintA = Math.max(tintA, 0.72 * night); }
  if (weather === 'rain') { tint = mixRgb(tint, [150, 158, 170], 0.5); tintA = Math.max(tintA, 0.3); }
  const sunX = h < 12 ? -1 : 1;
  const shadowLen = night ? 0.4 : 0.6 + 1.6 * (1 - Math.min(1, Math.abs(h - 12.5) / 7));
  return { top, hor, tint, tintA, night, dusk, sunX, shadowLen: 2.5 - shadowLen };
}

// ---------------------------------------------------------------------------------------------
// Procedural banner (used when a side has no bannerCanvas)
function makeBanner(color, seed) {
  const W = 40, H = 52, c = mkCanvas(W, H), g = c.getContext('2d');
  const base = hexRgb(color), r = new RNG(seed);
  const gold = [214, 178, 96], alt = shade(base, -0.45);
  g.fillStyle = rgbStr(base); g.fillRect(0, 0, W, H);
  g.fillStyle = rgbStr(alt);
  const kind = r.int(0, 4);
  if (kind === 0) { g.fillRect(0, H * 0.36, W, H * 0.16); }
  else if (kind === 1) { g.beginPath(); g.moveTo(0, H * 0.2); g.lineTo(W / 2, H * 0.55); g.lineTo(W, H * 0.2); g.lineTo(W, H * 0.4); g.lineTo(W / 2, H * 0.75); g.lineTo(0, H * 0.4); g.fill(); }
  else if (kind === 2) { g.fillRect(W * 0.42, 0, W * 0.16, H); g.fillRect(0, H * 0.4, W, H * 0.14); }
  else { for (let i = 0; i < 4; i++) g.fillRect(0, i * H / 4, W, H / 8); }
  g.fillStyle = rgbStr(gold);
  const em = r.int(0, 3), cx = W / 2, cy = H * 0.46;
  g.beginPath();
  if (em === 0) { g.arc(cx, cy, 9, 0, Math.PI * 2); g.fill(); g.fillStyle = rgbStr(base); g.beginPath(); g.arc(cx + 4, cy - 1, 8, 0, Math.PI * 2); g.fill(); }
  else if (em === 1) { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i & 1 ? 4 : 10; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } g.fill(); }
  else if (em === 2) { g.moveTo(cx, cy - 11); g.lineTo(cx + 8, cy + 8); g.lineTo(cx - 8, cy + 8); g.fill(); }
  else { g.arc(cx, cy, 7, 0, Math.PI * 2); g.fill(); g.fillStyle = rgbStr(alt); g.beginPath(); g.arc(cx, cy, 3, 0, Math.PI * 2); g.fill(); }
  // swallowtail notch + edge
  g.globalCompositeOperation = 'destination-out';
  g.beginPath(); g.moveTo(W * 0.3, H); g.lineTo(W / 2, H * 0.84); g.lineTo(W * 0.7, H); g.fill();
  g.globalCompositeOperation = 'source-over';
  g.strokeStyle = 'rgba(20,14,8,.55)'; g.lineWidth = 2; g.strokeRect(1, 1, W - 2, H - 2);
  return c;
}

// ---------------------------------------------------------------------------------------------
// Soldier sprite atlas. Foot sprites: 16x20 units, feet at (8,19). Mounted: 24x20, hooves at y=19.
function palette(sideColor, culture, seed) {
  const main = hexRgb(sideColor);
  const cc = CULTURES[culture]?.colors || ['#b8903e', '#3f6f63', '#e9dfc6', '#7a1f1f'];
  const alt = hexRgb(cc[hash(seed, 3) % cc.length]);
  return {
    main, alt: mixRgb(alt, shade(main, 0.35), 0.35), dark: shade(main, -0.55), light: shade(main, 0.3),
    skin: mixRgb([226, 182, 140], [120, 82, 56], hash01(seed, 7) * 0.7), hair: [40, 28, 18],
    steel: [150, 156, 160], wood: [104, 74, 44], leather: [92, 62, 36],
  };
}
function drawFoot(g, P, cls, frame, away, dead) {
  const cx = 8, b = 19;
  const f = frame ? 0.9 : -0.9;
  const S = c => dead ? rgbStr(shade(c, -0.55)) : rgbStr(c);
  g.lineCap = 'round';
  // legs
  g.strokeStyle = S(P.dark); g.lineWidth = 1.3;
  g.beginPath(); g.moveTo(cx - 1, b - 5.5); g.lineTo(cx - 1.4 + f, b); g.moveTo(cx + 1, b - 5.5); g.lineTo(cx + 1.4 - f, b); g.stroke();
  // back gear
  if (away && cls === 'arc') { g.fillStyle = S(P.leather); g.fillRect(cx + 0.6, b - 12, 1.6, 5); }
  if (away && cls === 'shield') { g.fillStyle = S(P.alt); g.beginPath(); g.ellipse(cx, b - 8, 3.4, 3.8, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = S(P.steel); g.beginPath(); g.arc(cx, b - 8, 0.9, 0, 7); g.fill(); }
  // tunic
  g.fillStyle = S(cls === 'skirm' ? P.leather : P.main);
  g.beginPath(); g.moveTo(cx - 2.2, b - 10.5); g.lineTo(cx + 2.2, b - 10.5); g.lineTo(cx + 2.9, b - 4.5); g.lineTo(cx - 2.9, b - 4.5); g.closePath(); g.fill();
  if (cls === 'inf' || cls === 'spear' || cls === 'shield' || cls === 'xbow') { // mail shoulders
    g.fillStyle = S(P.steel); g.fillRect(cx - 2.3, b - 10.6, 4.6, 1.4);
  }
  g.fillStyle = S(P.dark); g.fillRect(cx - 2.6, b - 6.8, 5.2, 0.8);
  // head
  g.fillStyle = S(away ? P.hair : P.skin); g.beginPath(); g.arc(cx, b - 12.3, 1.75, 0, Math.PI * 2); g.fill();
  if (cls === 'arc' || cls === 'skirm') { g.fillStyle = S(cls === 'arc' ? P.dark : P.alt); g.beginPath(); g.arc(cx, b - 12.7, 1.85, Math.PI, 0); g.fill(); }
  else { g.fillStyle = S(P.steel); g.beginPath(); g.arc(cx, b - 12.6, 1.95, Math.PI * 1.02, -0.02); g.fill(); g.fillRect(cx - 0.25, b - 15, 0.5, 1); }
  // weapons
  if (cls === 'spear') {
    g.strokeStyle = S(P.wood); g.lineWidth = 0.7; g.beginPath(); g.moveTo(cx + 2.8, b - 2); g.lineTo(cx + 3.6, b - 19.2); g.stroke();
    g.fillStyle = S(P.steel); g.beginPath(); g.moveTo(cx + 3.6, b - 20); g.lineTo(cx + 4.3, b - 17.6); g.lineTo(cx + 3, b - 17.8); g.fill();
  } else if (cls === 'inf') {
    g.strokeStyle = S(P.steel); g.lineWidth = 0.8; g.beginPath(); g.moveTo(cx + 2.6, b - 7); g.lineTo(cx + 4.8, b - 13); g.stroke();
    if (!away) { g.fillStyle = S(P.alt); g.beginPath(); g.ellipse(cx - 2.6, b - 7.6, 1.9, 2.6, 0, 0, 7); g.fill(); }
  } else if (cls === 'shield' && !away) {
    g.fillStyle = S(P.alt); g.beginPath(); g.ellipse(cx - 0.4, b - 7.6, 3.6, 3.9, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = S(P.dark); g.lineWidth = 0.5; g.stroke();
    g.fillStyle = S(P.steel); g.beginPath(); g.arc(cx - 0.4, b - 7.6, 1, 0, 7); g.fill();
    g.strokeStyle = S(P.steel); g.lineWidth = 0.7; g.beginPath(); g.moveTo(cx + 3, b - 8); g.lineTo(cx + 3.4, b - 14); g.stroke();
  } else if (cls === 'shield') {
    g.strokeStyle = S(P.steel); g.lineWidth = 0.7; g.beginPath(); g.moveTo(cx + 3, b - 8); g.lineTo(cx + 3.4, b - 14); g.stroke();
  } else if (cls === 'arc') {
    g.strokeStyle = S(P.wood); g.lineWidth = 0.8; g.beginPath(); g.arc(cx + 2.4, b - 9.5, 4.6, -1.15, 1.15); g.stroke();
    g.strokeStyle = 'rgba(230,220,200,.6)'; g.lineWidth = 0.3; g.beginPath(); g.moveTo(cx + 2.4 + 4.6 * Math.cos(-1.15), b - 9.5 + 4.6 * Math.sin(-1.15)); g.lineTo(cx + 2.4 + 4.6 * Math.cos(1.15), b - 9.5 + 4.6 * Math.sin(1.15)); g.stroke();
  } else if (cls === 'xbow') {
    g.strokeStyle = S(P.wood); g.lineWidth = 1; g.beginPath(); g.moveTo(cx - 1, b - 8); g.lineTo(cx + 4.5, b - 9.5); g.stroke();
    g.strokeStyle = S(P.steel); g.lineWidth = 0.6; g.beginPath(); g.moveTo(cx + 3.6, b - 12); g.lineTo(cx + 4.4, b - 7); g.stroke();
  } else if (cls === 'skirm') {
    g.strokeStyle = S(P.wood); g.lineWidth = 0.5;
    g.beginPath(); g.moveTo(cx + 2.5, b - 4); g.lineTo(cx + 4, b - 15); g.moveTo(cx + 3.3, b - 4); g.lineTo(cx + 4.8, b - 14); g.stroke();
  }
}
function drawMounted(g, P, cls, frame, dead) {
  const S = c => dead ? rgbStr(shade(c, -0.55)) : rgbStr(c);
  const b = 19, cx = 12;
  const coat = cls === 'harc' ? [150, 118, 72] : cls === 'hcav' ? [70, 62, 58] : [104, 70, 42];
  const f = frame ? 1 : -1;
  g.lineCap = 'round';
  // legs
  g.strokeStyle = S(shade(coat, -0.4)); g.lineWidth = 1.1;
  g.beginPath();
  g.moveTo(cx - 4.5, b - 6); g.lineTo(cx - 5.5 + f * 1.2, b);
  g.moveTo(cx - 3, b - 6); g.lineTo(cx - 2.6 - f * 1.2, b);
  g.moveTo(cx + 3.5, b - 6); g.lineTo(cx + 4.5 - f * 1.2, b);
  g.moveTo(cx + 5, b - 6); g.lineTo(cx + 5.6 + f * 1.2, b);
  g.stroke();
  // body
  g.fillStyle = S(coat); g.beginPath(); g.ellipse(cx, b - 7.8, 6.6, 2.9, 0, 0, Math.PI * 2); g.fill();
  // neck & head (facing right)
  g.beginPath(); g.moveTo(cx + 4.4, b - 9.6); g.lineTo(cx + 7.6, b - 13.6); g.lineTo(cx + 9.4, b - 13); g.lineTo(cx + 6.8, b - 7.6); g.closePath(); g.fill();
  g.beginPath(); g.ellipse(cx + 9.2, b - 12.6, 2, 1.1, 0.5, 0, 7); g.fill();
  g.strokeStyle = S(shade(coat, -0.5)); g.lineWidth = 0.9; g.beginPath(); g.moveTo(cx - 6.4, b - 8.4); g.quadraticCurveTo(cx - 8.4, b - 6, cx - 7.6, b - 3.5); g.stroke();
  if (cls === 'hcav' || cls === 'cav') { // caparison / saddle cloth
    g.fillStyle = S(cls === 'hcav' ? P.main : P.alt);
    g.beginPath(); g.moveTo(cx - 5.6, b - 9.6); g.lineTo(cx + 3.6, b - 9.6); g.lineTo(cx + (cls === 'hcav' ? 5.2 : 2.8), b - (cls === 'hcav' ? 4.8 : 6.8)); g.lineTo(cx - (cls === 'hcav' ? 6.2 : 3.6), b - (cls === 'hcav' ? 4.8 : 6.8)); g.closePath(); g.fill();
    if (cls === 'hcav') { g.fillStyle = S(P.alt); g.fillRect(cx - 6.2, b - 5.6, 11.4, 0.8); }
  }
  // rider
  g.fillStyle = S(cls === 'harc' ? P.leather : P.main);
  g.beginPath(); g.moveTo(cx - 1.8, b - 15.4); g.lineTo(cx + 1.6, b - 15.4); g.lineTo(cx + 2.2, b - 9.6); g.lineTo(cx - 2.4, b - 9.6); g.closePath(); g.fill();
  if (cls !== 'harc') { g.fillStyle = S(P.steel); g.fillRect(cx - 1.8, b - 15.5, 3.4, 1.2); }
  g.fillStyle = S(P.dark); g.fillRect(cx - 1.2, b - 10.5, 1.2, 3.2);
  g.fillStyle = S(P.skin); g.beginPath(); g.arc(cx, b - 17, 1.6, 0, Math.PI * 2); g.fill();
  g.fillStyle = S(cls === 'harc' ? P.alt : P.steel); g.beginPath(); g.arc(cx, b - 17.4, 1.8, Math.PI, 0); g.fill();
  if (cls === 'harc') {
    g.strokeStyle = S(P.wood); g.lineWidth = 0.8; g.beginPath(); g.arc(cx + 2.6, b - 13.4, 3.6, -1.2, 1.2); g.stroke();
  } else {
    g.strokeStyle = S(P.wood); g.lineWidth = 0.75; g.beginPath(); g.moveTo(cx - 4, b - 11); g.lineTo(cx + 11, b - 18.5); g.stroke();
    if (cls === 'hcav') { g.fillStyle = S(P.alt); g.beginPath(); g.moveTo(cx + 7.6, b - 16.9); g.lineTo(cx + 10, b - 18.1); g.lineTo(cx + 8.4, b - 15.6); g.fill(); }
    if (cls === 'cav') { g.fillStyle = S(P.alt); g.beginPath(); g.ellipse(cx - 2.6, b - 12, 1.4, 2, 0, 0, 7); g.fill(); }
  }
}
function buildAtlas(sideColor, culture, away, seed) {
  const atlas = {};
  for (const cls of Object.keys(CLASSES)) {
    const mounted = CLASSES[cls].mounted;
    const w = mounted ? 24 : 16, h = 21;
    const P = palette(sideColor, culture, seed + hashStr(cls));
    const frames = [];
    for (let fl = 0; fl < 2; fl++) for (let fr = 0; fr < 2; fr++) {
      const c = mkCanvas(w * SR, h * SR), g = c.getContext('2d');
      g.setTransform(SR * (fl ? -1 : 1), 0, 0, SR, fl ? w * SR : 0, 0);
      if (mounted) drawMounted(g, P, cls, fr, false); else drawFoot(g, P, cls, fr, away, false);
      // Reflected skylight on the silhouette, deep folds, brass belt and a sunlit shoulder.
      if (!mounted) {
        g.fillStyle = '#edc577'; g.fillRect(7.55, 12.12, .9, .86);
        g.fillRect(5.35, 13.75, 5.3, .35);
        g.fillStyle = '#fff4ce'; g.fillRect(6.7, 5.2, 1.36, .47);
        g.fillStyle = '#21131895'; g.fillRect(6.1, 6.15, 3.8, .46);
        g.fillRect(6.75, 10.55, .45, 3.18);
      }
      const wash = g.createLinearGradient(w / 2 - 3, 6, w / 2 + 3, 8);
      wash.addColorStop(0, '#ffe6a240'); wash.addColorStop(.32, '#ffeed800');
      wash.addColorStop(.86, '#16132975'); wash.addColorStop(1, '#15112251');
      g.globalCompositeOperation = 'source-atop'; g.fillStyle = wash; g.fillRect(0, 0, w, h);
      c.uw = w; c.uh = h;
      frames.push(c);
    }
    // corpse: drawn small for the decal layer, lying down
    const cw = 22, ch = 12, corpse = mkCanvas(cw * 2, ch * 2), cg = corpse.getContext('2d');
    cg.setTransform(2, 0, 0, 2, 0, 0);
    cg.translate(cw / 2, ch / 2); cg.rotate(Math.PI / 2 * (hash01(seed, 9) < 0.5 ? 1 : -1)); cg.scale(0.6, 0.6);
    cg.translate(-(mounted ? 12 : 8), -12);
    if (mounted) drawMounted(cg, P, cls, 0, true); else drawFoot(cg, P, cls, 0, away, true);
    corpse.uw = cw; corpse.uh = ch;
    const silhouette = mkCanvas(w * SR, h * SR), mask = silhouette.getContext('2d');
    mask.drawImage(frames[0], 0, 0);
    mask.globalCompositeOperation = 'source-in'; mask.fillStyle = '#181421'; mask.fillRect(0, 0, w * SR, h * SR);
    atlas[cls] = { frames, corpse, silhouette, w, h };
  }
  return atlas;
}

// Soft particle sprites
function radialSprite(r, stops) {
  const c = mkCanvas(r * 2, r * 2), g = c.getContext('2d');
  const gr = g.createRadialGradient(r, r, 0, r, r, r);
  for (const [o, col] of stops) gr.addColorStop(o, col);
  g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2);
  return c;
}

// Trees
function treeSprite(kind, seed, snowy) {
  const r = new RNG(seed);
  const W = 34, H = 52, c = mkCanvas(W * 3, H * 3), g = c.getContext('2d');
  g.setTransform(3, 0, 0, 3, 0, 0);
  const trunk = [72, 52, 34];
  if (kind === 'pine') {
    g.fillStyle = rgbStr(trunk); g.fillRect(W / 2 - 1.2, H - 10, 2.4, 9);
    const tiers = 4 + r.int(0, 2);
    for (let i = 0; i < tiers; i++) {
      const y = H - 8 - i * 8.5, w = 13 - i * 2.2 + r.float(-1, 1);
      const col = mixRgb([34, 58, 40], [56, 84, 52], i / tiers + r.float(-0.1, 0.1));
      g.fillStyle = rgbStr(col);
      g.beginPath(); g.moveTo(W / 2 - w, y); g.lineTo(W / 2, y - 14); g.lineTo(W / 2 + w, y); g.closePath(); g.fill();
      g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.moveTo(W / 2, y - 14); g.lineTo(W / 2 + w, y); g.lineTo(W / 2 + w * 0.2, y); g.fill();
      if (snowy) { g.fillStyle = 'rgba(240,244,250,.85)'; g.beginPath(); g.moveTo(W / 2 - w * 0.7, y - 3); g.lineTo(W / 2, y - 14); g.lineTo(W / 2 + w * 0.3, y - 6); g.closePath(); g.fill(); }
    }
  } else if (kind === 'palm') {
    g.strokeStyle = rgbStr([120, 92, 58]); g.lineWidth = 2; g.beginPath(); g.moveTo(W / 2, H - 1); g.quadraticCurveTo(W / 2 + 6, H - 22, W / 2 + 2, H - 36); g.stroke();
    g.strokeStyle = rgbStr([70, 104, 50]); g.lineWidth = 1.6;
    for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.55; g.beginPath(); g.moveTo(W / 2 + 2, H - 36); g.quadraticCurveTo(W / 2 + 2 + Math.cos(a) * 9, H - 40 + Math.sin(a) * 6, W / 2 + 2 + Math.cos(a) * 15, H - 33 + Math.sin(a) * 3 + 6); g.stroke(); }
  } else if (kind === 'dead') {
    g.strokeStyle = rgbStr([66, 58, 46]); g.lineWidth = 2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(W / 2, H - 1); g.lineTo(W / 2 + 1, H - 26);
    g.moveTo(W / 2 + 1, H - 18); g.lineTo(W / 2 + 8, H - 28); g.moveTo(W / 2, H - 22); g.lineTo(W / 2 - 7, H - 31); g.stroke();
    g.lineWidth = 1; g.beginPath(); g.moveTo(W / 2 + 1, H - 26); g.lineTo(W / 2 + 4, H - 34); g.moveTo(W / 2 - 7, H - 31); g.lineTo(W / 2 - 10, H - 34); g.stroke();
  } else {
    g.fillStyle = rgbStr(trunk); g.fillRect(W / 2 - 1.5, H - 16, 3, 15);
    const base = mixRgb([44, 73, 41], [114, 117, 47], r.next());
    for (let i = 0; i < 10; i++) {
      g.strokeStyle = '#423321'; g.lineWidth = .85;
      g.beginPath(); g.moveTo(W / 2, H - 10); g.lineTo(r.float(6, 28), H - 26); g.stroke();
    }
    for (let i = 0; i < 40; i++) {
      const a = i * 2.4, radius = 11 * Math.sqrt(1 - i / 40);
      const x = W / 2 + Math.cos(a) * radius, y = H - 25 + Math.sin(a) * radius * .85 - i * .28;
      const col = mixRgb([17, 35, 32], base, clamp(.4 + i * .013 - (x - 17) * .035, 0, 1));
      for (let j = 0; j < 25; j++) {
        const dx = r.float(-4, 4), dy = r.float(-3, 3) - j * .08;
        const k = Math.max(0, -(dx + dy) * .044);
        g.fillStyle = rgbStr(mixRgb(col, snowy ? [238, 246, 255] : [198, 184, 77], k * (snowy ? 2.4 : 1)));
        g.beginPath(); g.ellipse(x + dx, y + dy, r.float(.6, 1.9), r.float(.55, 1.35), a, 0, 7); g.fill();
      }
    }
  }
  c.uw = W; c.uh = H;
  c.shade = mkCanvas(c.width, c.height);
  const m = c.shade.getContext('2d');
  m.drawImage(c, 0, 0); m.globalCompositeOperation = 'source-in';
  m.fillStyle = '#181123'; m.fillRect(0, 0, c.width, c.height);
  return c;
}

// ---------------------------------------------------------------------------------------------
// Ground painting (once per battle)
function paintGround(terrain, seed, siege, stoneColor) {
  const G = GROUND[terrain] || GROUND.plains;
  const W = Math.round(GW * GRES), H = Math.round(GH * GRES);
  const c = mkCanvas(W, H), g = c.getContext('2d');
  const n = new Noise2(hash(seed, 0x9a));
  // low-res colour field
  const lw = Math.ceil(W / 4), lh = Math.ceil(H / 4);
  const low = mkCanvas(lw, lh), lg = low.getContext('2d');
  const img = lg.createImageData(lw, lh), d = img.data;
  for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
    const wx = x * 4 / GRES + GX0, wy = y * 4 / GRES + GY0;
    let v = n.fbm(wx * 0.004, wy * 0.004, 4) * 0.5 + 0.5;
    const v2 = n.fbm(wx * 0.02 + 40, wy * 0.02, 3) * 0.5 + 0.5;
    let col = mixRgb(G.base, G.alt, clamp(v * 1.3 - 0.15, 0, 1));
    col = mixRgb(col, G.dark, clamp((0.45 - v2) * 1.6, 0, 0.6));
    // trampled battle lane in the middle
    const lane = Math.exp(-Math.pow((wy - 470) / 120, 2)) * clamp(1 - Math.abs(wx - FW / 2) / (FW * 0.7), 0, 1);
    col = mixRgb(col, G.dirt, lane * 0.35 * (0.6 + v2 * 0.6));
    if (siege && wy < WALL_Y) col = mixRgb(col, [116, 104, 86], 0.55 + v2 * 0.2);
    if (G.water) { const wv = n.fbm(wx * 0.006 + 9, wy * 0.006 - 3, 3); if (wv > 0.25 && Math.abs(wy - 470) > 90) col = mixRgb(col, [52, 70, 72], clamp((wv - 0.25) * 6, 0, 0.85)); }
    const i = (y * lw + x) * 4;
    d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
  }
  lg.putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true;
  g.drawImage(low, 0, 0, W, H);
  g.setTransform(GRES, 0, 0, GRES, -GX0 * GRES, -GY0 * GRES);
  const r = new RNG(hash(seed, 0x51));
  // blades / tufts, batched by colour
  const blades = G.snow ? 3000 : G.sand ? 1200 : 22000;
  for (const col of G.blade) {
    g.strokeStyle = rgbStr(col, 0.75); g.lineWidth = G.sand ? 0.6 : 0.8; g.beginPath();
    for (let i = 0; i < blades / G.blade.length; i++) {
      const x = r.float(GX0, GX0 + GW), y = r.float(GY0, GY0 + GH);
      if (siege && y < WALL_Y + 10) continue;
      const lane = Math.exp(-Math.pow((y - 470) / 110, 2));
      if (r.next() < lane * 0.6) continue;
      const len = G.sand ? r.float(4, 9) : r.float(2, 5.5);
      if (G.sand) { g.moveTo(x, y); g.quadraticCurveTo(x + len / 2, y - 1.2, x + len, y); }
      else { g.moveTo(x, y); g.lineTo(x + r.float(-1.5, 1.5), y - len); }
    }
    g.stroke();
  }
  // flowers / pebbles
  g.fillStyle = G.snow ? 'rgba(255,255,255,.8)' : 'rgba(226,210,150,.55)';
  for (let i = 0; i < 1500; i++) { const x = r.float(GX0, GX0 + GW), y = r.float(GY0, GY0 + GH); g.fillRect(x, y, 1, 1); }
  // dirt patches
  for (let i = 0; i < 60; i++) {
    const x = r.float(GX0, GX0 + GW), y = r.float(GY0, GY0 + GH), rr = r.float(10, 40);
    g.fillStyle = rgbStr(G.dirt, 0.18); g.beginPath(); g.ellipse(x, y, rr, rr * 0.55, r.float(0, 3), 0, Math.PI * 2); g.fill();
  }
  if (G.rocks || terrain === 'taiga' || terrain === 'snow') {
    const count = G.rocks ? 130 : 40;
    for (let i = 0; i < count; i++) {
      const x = r.float(GX0, GX0 + GW), y = r.float(GY0, GY0 + GH);
      if (Math.abs(y - 470) < 120 && r.next() < 0.7) continue;
      const rr = r.float(2, G.rocks ? 9 : 5);
      g.fillStyle = 'rgba(30,26,20,.35)'; g.beginPath(); g.ellipse(x + 1.5, y + 1, rr, rr * 0.6, 0, 0, 7); g.fill();
      g.fillStyle = rgbStr(mixRgb([120, 116, 104], [160, 152, 136], r.next())); g.beginPath(); g.ellipse(x, y, rr, rr * 0.62, r.float(-0.4, 0.4), 0, 7); g.fill();
      g.fillStyle = 'rgba(255,250,236,.25)'; g.beginPath(); g.ellipse(x - rr * 0.3, y - rr * 0.2, rr * 0.45, rr * 0.25, 0, 0, 7); g.fill();
      if (G.snow) { g.fillStyle = 'rgba(244,246,250,.9)'; g.beginPath(); g.ellipse(x - rr * 0.1, y - rr * 0.3, rr * 0.7, rr * 0.3, 0, 0, 7); g.fill(); }
    }
    if (G.rocks) { // contour hatching suggests slopes
      g.strokeStyle = 'rgba(40,36,24,.12)'; g.lineWidth = 1.2;
      for (let k = 0; k < 14; k++) {
        const cx = r.float(GX0, GX0 + GW), cy = r.float(GY0, GY0 + GH), R = r.float(60, 160);
        for (let j = 0; j < 3; j++) { g.beginPath(); g.ellipse(cx, cy, R - j * 18, (R - j * 18) * 0.5, r.float(-0.3, 0.3), 0, Math.PI * 2); g.stroke(); }
      }
    }
  }
  if (G.sand) { // dune ripples
    g.strokeStyle = 'rgba(140,104,62,.22)'; g.lineWidth = 1;
    for (let i = 0; i < 260; i++) {
      const x = r.float(GX0, GX0 + GW), y = r.float(GY0, GY0 + GH), L = r.float(30, 90);
      g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + L * 0.3, y - 4, x + L * 0.7, y + 4, x + L, y); g.stroke();
    }
  }
  if (G.water) { // reeds
    g.strokeStyle = 'rgba(60,72,40,.8)'; g.lineWidth = 0.7; g.beginPath();
    for (let i = 0; i < 1800; i++) { const x = r.float(GX0, GX0 + GW), y = r.float(GY0, GY0 + GH); g.moveTo(x, y); g.lineTo(x + r.float(-2, 2), y - r.float(5, 10)); }
    g.stroke();
  }
  if (siege) {
    // cobbled courtyard and a moat-like ditch before the wall
    const st = hexRgb(stoneColor || '#a59a88');
    g.fillStyle = 'rgba(40,32,24,.35)'; g.fillRect(GX0, WALL_Y + 4, GW, 16);
    g.strokeStyle = rgbStr(shade(st, -0.4), 0.35); g.lineWidth = 0.8;
    for (let y = GY0; y < WALL_Y - 10; y += 7) {
      g.beginPath();
      for (let x = GX0 + ((y / 7) & 1) * 5; x < GX0 + GW; x += 10) { g.moveTo(x, y); g.lineTo(x, y + 6); }
      g.moveTo(GX0, y); g.lineTo(GX0 + GW, y);
      g.stroke();
    }
    // approach road to the gate
    g.fillStyle = 'rgba(110,92,66,.45)';
    g.beginPath(); g.moveTo(GATE_X - 26, WALL_Y + 10); g.lineTo(GATE_X + 26, WALL_Y + 10); g.lineTo(GATE_X + 80, GY0 + GH); g.lineTo(GATE_X - 80, GY0 + GH); g.fill();
  }
  // vignette burn on edges of the texture
  g.setTransform(1, 0, 0, 1, 0, 0);
  const vg = g.createLinearGradient(0, 0, 0, H);
  vg.addColorStop(0, 'rgba(20,16,10,.25)'); vg.addColorStop(0.18, 'rgba(20,16,10,0)'); vg.addColorStop(0.9, 'rgba(20,16,10,0)'); vg.addColorStop(1, 'rgba(20,16,10,.3)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  return c;
}

// Wall texture strip
function paintWallFace(stone, seed, width, height) {
  const st = hexRgb(stone || '#a59a88');
  const c = mkCanvas(width * 2, height * 2), g = c.getContext('2d');
  g.setTransform(2, 0, 0, 2, 0, 0);
  const r = new RNG(seed);
  g.fillStyle = rgbStr(shade(st, -0.12)); g.fillRect(0, 0, width, height);
  for (let y = 0, row = 0; y < height; y += 6, row++) {
    for (let x = -(row & 1) * 6; x < width; x += 12) {
      const col = shade(st, r.float(-0.25, 0.08));
      g.fillStyle = rgbStr(col); g.fillRect(x + 0.6, y + 0.6, 10.8, 4.8);
      g.fillStyle = 'rgba(255,248,230,.12)'; g.fillRect(x + 0.6, y + 0.6, 10.8, 1);
    }
  }
  const gr = g.createLinearGradient(0, 0, 0, height);
  gr.addColorStop(0, 'rgba(255,240,210,.08)'); gr.addColorStop(1, 'rgba(10,8,6,.45)');
  g.fillStyle = gr; g.fillRect(0, 0, width, height);
  return c;
}

// Link css/battle.css once if the host page has not already done so.
function ensureStyles() {
  try {
    if (document.querySelector('link[data-sancak-battle], link[href*="battle.css"]')) return;
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = new URL('../../css/battle.css', import.meta.url).href;
    l.setAttribute('data-sancak-battle', '');
    (document.head || document.documentElement).appendChild(l);
  } catch (e) { /* styles are optional */ }
}

// ---------------------------------------------------------------------------------------------
export function openBattleScene(container, setup, opts = {}) {
  if (typeof document === 'undefined' || typeof window === 'undefined' || !container) {
    return { close() {} };
  }
  const audio = opts.audio || null;
  const lastSfx = {};
  const sfx = name => {
    if (!audio || typeof audio.sfx !== 'function') return;
    const now = performance.now();
    if (lastSfx[name] && now - lastSfx[name] < 140) return;
    lastSfx[name] = now;
    try { audio.sfx(name); } catch (e) { /* ignore */ }
  };
  const music = mood => { try { audio && typeof audio.music === 'function' && audio.music(mood); } catch (e) { /* ignore */ } };
  const reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const PART = reduced ? 0.35 : 1;

  ensureStyles();
  const battle = createBattle(setup);
  const setupSides = { attacker: setup.attacker || {}, defender: setup.defender || {} };
  const siege = !!battle.siege;
  const playerKey = battle.sides.attacker.isPlayer ? 'attacker' : battle.sides.defender.isPlayer ? 'defender' : null;
  const nearKey = siege ? 'attacker' : (playerKey || 'attacker');
  const farKey = other(nearKey);
  const leftKey = playerKey || 'attacker';
  const seed = battle.seed;
  const light = lightFor(battle.timeOfDay, battle.weather);

  // ---------------- DOM
  const root = document.createElement('div');
  root.className = 'battle-root' + (siege ? ' is-siege' : '');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', Tt('Savaş'));
  root.innerHTML = `
    <canvas class="bt-canvas"></canvas>
    <div class="bt-vignette"></div>
    <header class="bt-top">
      <section class="bt-side bt-left"></section>
      <div class="bt-mid">
        <div class="bt-phase"></div>
        <div class="bt-cond"></div>
        <div class="bt-siege"></div>
      </div>
      <section class="bt-side bt-right"></section>
    </header>
    <aside class="bt-chronicle"><h3><button type="button" aria-expanded="true">Vakayiname</button></h3><div class="bt-log"></div></aside>
    <div class="bt-herald" aria-live="polite"></div>
    <footer class="bt-bottom">
      <div class="bt-intel"></div>
      <div class="bt-tactics"></div>
      <div class="bt-actions">
        <button class="bt-btn bt-go" type="button"><span>Safhayı Başlat</span><kbd>Boşluk</kbd></button>
        <button class="bt-btn bt-auto" type="button"><span>Otomatik Çöz</span></button>
        <button class="bt-btn bt-flee" type="button"><span>Geri Çekil</span></button>
      </div>
    </footer>
    <div class="bt-results" hidden></div>`; trText(root);
  container.appendChild(root);
  const $ = s => root.querySelector(s);
  const canvas = $('.bt-canvas');
  const ctx = canvas.getContext('2d');
  const elLog = $('.bt-log'), elTactics = $('.bt-tactics'), elHerald = $('.bt-herald'), elIntel = $('.bt-intel');
  const journal = $('.bt-chronicle button');
  journal.addEventListener('click', () => {
    const folded = $('.bt-chronicle').classList.toggle('folded');
    journal.setAttribute('aria-expanded', String(!folded));
  });
  if (siege || window.innerWidth < 1180) journal.click();
  const elPhase = $('.bt-phase'), elCond = $('.bt-cond'), elSiege = $('.bt-siege');
  const btnGo = $('.bt-go'), btnAuto = $('.bt-auto'), btnFlee = $('.bt-flee');
  const elResults = $('.bt-results');
  const topBar = $('.bt-top'), bottomBar = $('.bt-bottom');
  const space = { top: 150, bottom: 0, wall: WALL_H };
  function measurePlates() {
    space.top = topBar.offsetHeight + 10;
    space.bottom = ch - bottomBar.offsetHeight - 12;
    root.style.setProperty('--bt-head', space.top + 'px');
  }

  // ---------------- graphics resources
  const banners = {}, atlases = {}, sideCulture = {};
  for (const k of SIDES) {
    const S = battle.sides[k];
    sideCulture[k] = S.troops.find(t => t.culture)?.culture || null;
    banners[k] = (setupSides[k].bannerCanvas && setupSides[k].bannerCanvas.width) ? setupSides[k].bannerCanvas : makeBanner(S.color, hash(seed, k === 'attacker' ? 1 : 2));
    atlases[k] = buildAtlas(S.color, sideCulture[k], k === nearKey, hash(seed, k === 'attacker' ? 31 : 37));
  }
  const stoneColor = (CULTURES[sideCulture.defender] || CULTURES.west).stone;
  const ground = paintGround(battle.terrain, seed, siege, stoneColor);
  const relief = createRelief(root, ground, { x: GX0, y: GY0, w: GW, h: GH }, battle, light);
  root.style.background = 'linear-gradient(' + rgbStr(light.top) + ',' + rgbStr(light.hor) + ' 25%, #15130f 55%)';
  const decal = mkCanvas(ground.width, ground.height);
  const dctx = decal.getContext('2d');
  dctx.setTransform(GRES, 0, 0, GRES, -GX0 * GRES, -GY0 * GRES);
  const wallFace = siege ? paintWallFace(stoneColor, seed, 240, WALL_H) : null;
  const towerFace = siege ? paintWallFace(stoneColor, seed + 5, 60, WALL_H + 26) : null;
  const SPR = {
    dust: radialSprite(32, [[0, 'rgba(170,150,116,.55)'], [0.6, 'rgba(150,130,100,.22)'], [1, 'rgba(150,130,100,0)']]),
    smoke: radialSprite(32, [[0, 'rgba(70,66,62,.6)'], [0.6, 'rgba(60,58,56,.25)'], [1, 'rgba(60,58,56,0)']]),
    glow: radialSprite(32, [[0, 'rgba(255,214,140,.9)'], [0.35, 'rgba(255,140,50,.45)'], [1, 'rgba(255,90,20,0)']]),
    fog: radialSprite(64, [[0, 'rgba(226,226,218,.35)'], [1, 'rgba(226,226,218,0)']]),
    shadow: radialSprite(16, [[0, 'rgba(10,8,6,.5)'], [0.7, 'rgba(10,8,6,.25)'], [1, 'rgba(10,8,6,0)']]),
  };
  if (battle.terrain === 'snow' || battle.weather === 'snow') SPR.dust = radialSprite(32, [[0, 'rgba(236,240,246,.6)'], [1, 'rgba(236,240,246,0)']]);

  // trees & scenery (depth sorted)
  const scenery = [];
  {
    const G = GROUND[battle.terrain] || GROUND.plains;
    const r = new RNG(hash(seed, 0x7ee));
    const kinds = [0, 1, 2, 3].map(i => treeSprite(G.treeKind, hash(seed, 100 + i), battle.terrain === 'snow' || battle.weather === 'snow'));
    const count = Math.round(50 + G.trees * 310);
    for (let i = 0; i < count; i++) {
      let x = r.float(GX0 + 20, GX0 + GW - 20), y = r.float(GY0 + 40, GY0 + GH - 10);
      // keep the battle lanes open
      const inField = x > 60 && x < FW - 60 && y > 120 && y < FH - 60;
      if (inField && (Math.abs(x - FW / 2) < 305 || r.next() < 0.63)) continue;
      if (siege && y < WALL_Y + 40 && y > WALL_Y - 160) continue;
      const s = r.float(0.75, 1.3);
      scenery.push({ kind: 'tree', x, y, img: kinds[r.int(0, 3)], s, sway: r.float(0, 6) });
    }
    if (!siege && G.trees > .1) {
      for (const flank of [-1, 1]) for (let j = 0; j < 5; j++) {
        const tx = FW / 2 + flank * r.float(310, 480), ty = r.float(80, 860);
        for (let i = 0; i < 3 + G.trees * 8; i++) {
          scenery.push({ kind: 'tree', x: tx + r.float(-34, 34), y: ty + r.float(-38, 38),
            img: kinds[r.int(0, 3)], s: r.float(.62, 1.62), sway: r.float(0, 6) });
        }
      }
    }
    if (siege) {
      // houses beyond the wall
      for (let i = 0; i < 16; i++) {
        const x = GX0 + 120 + i * (GW - 240) / 16 + r.float(-20, 20), y = WALL_Y - r.float(110, 200);
        const w = r.float(34, 58), d = r.float(20, 30), h = r.float(22, 38), roof = r.int(0, 2);
        const img = mkCanvas(320, 240), g = img.getContext('2d');
        g.scale(3, 3);
        house(g, hash(seed, 471, i), 12, 70, w, h, ['tile', 'slate', 'flat'][roof], 1-light.night);
        scenery.push({ kind: 'house', x, y, w, d, img });
      }
    }
  }

  // ---------------- stacks & sprites
  const totalFit = SIDES.reduce((a, k) => a + battle.sides[k].troops.reduce((b, s) => b + s.fit, 0), 0);
  const menPer = Math.max(1, Math.ceil(totalFit / MAX_SPRITES));
  const vis = {}; // stackKey -> visual stack
  const vstacks = [];
  const sprites = [];
  const keyOf = (side, id) => side + ':' + id;
  for (const k of SIDES) {
    for (const s of battle.sides[k].troops) {
      if (s.fit <= 0) continue;
      const v = {
        key: keyOf(k, s.id), side: k, id: s.id, cls: s.cls, mounted: s.mounted, name: s.name,
        ax: FW / 2, ay: k === nearKey ? FH - 100 : 150, gx: 0, gy: 0, hx: 0, hy: 0, w: 40, d: 20,
        speed: s.mounted ? 120 : 52, mode: 'hold', target: null, engaged: 0, routing: false, gone: false,
        deathAcc: 0, sprites: [], dir: k === nearKey ? -1 : 1, onWall: false, wing: 'center', climb: 0,
      };
      vis[v.key] = v; vstacks.push(v);
      const n = Math.max(1, Math.round(s.fit / menPer));
      const r = new RNG(hash(seed, hashStr(v.key)));
      for (let i = 0; i < n; i++) {
        const sp = { v, i, row: 0, ox: 0, oy: 0, x: 0, y: 0, h: 0, jx: r.float(-1.6, 1.6), jy: r.float(-1.2, 1.2), ph: r.float(0, 6.28), st: 0, ft: 0, flip: v.mounted ? (r.next() < 0.5 ? 1 : 0) : 0, delay: r.float(0, 0.6), fade: 1, spd: r.float(0.85, 1.15), hv: 0 };
        v.sprites.push(sp); sprites.push(sp);
      }
    }
  }

  const standards = [];
  function layout(initial) {
    standards.length = 0;
    for (const k of SIDES) {
      const near = k === nearKey, dir = near ? -1 : 1;
      const list = vstacks.filter(v => v.side === k && !v.gone && !v.routing);
      standards.push(...standardRanks(list));
      const foot = list.filter(v => ['spear', 'shield', 'inf'].includes(v.cls));
      const shooters = list.filter(v => ['arc', 'xbow'].includes(v.cls));
      const skirm = list.filter(v => v.cls === 'skirm');
      const cav = list.filter(v => ['cav', 'hcav'].includes(v.cls));
      const harc = list.filter(v => v.cls === 'harc');
      const order = { shield: 0, inf: 1, spear: 2 };
      foot.sort((a, b) => order[a.cls] - order[b.cls]);
      // interleave so shields sit in the middle
      const center = [];
      foot.forEach((v, i) => { if (i % 2) center.push(v); else center.unshift(v); });
      const shape = v => {
        const n = v.sprites.filter(s => s.st === 0).length || 1;
        const sx = v.mounted ? 13 : 8.2, sy = v.mounted ? 11 : 7.2;
        const ratio = v.mounted ? 1.4 : (v.cls === 'arc' || v.cls === 'xbow' || v.cls === 'skirm' ? 3.8 : 2.2);
        const maxCols = n > 60 ? 22 : n > 30 ? 28 : 34;
        const cols = clamp(Math.round(Math.sqrt(n * ratio)), 1, maxCols);
        const rows = Math.ceil(n / cols);
        v.cols = cols; v.rows = rows; v.sx = sx; v.sy = sy; v.w = cols * sx; v.d = rows * sy;
      };
      list.forEach(shape);
      let frontY;
      if (siege) frontY = k === 'defender' ? WALL_Y - 6 : 650;
      else frontY = near ? 600 : 336;
      const gap = 14;
      const lineW = arr => arr.reduce((a, v) => a + v.w, 0) + Math.max(0, arr.length - 1) * gap;
      const place = (arr, y, cx = FW / 2, maxW = FW - 180) => {
        if (!arr.length) return { depth: 0, width: 0 };
        const ranks = [];
        let cur = [], curW = 0;
        for (const v of arr) {
          const add = (cur.length ? gap : 0) + v.w;
          if (cur.length && curW + add > maxW) { ranks.push(cur); cur = [v]; curW = v.w; }
          else { cur.push(v); curW += add; }
        }
        if (cur.length) ranks.push(cur);
        let ry = y, totalDepth = 0, maxSpan = 0;
        for (const rk of ranks) {
          const rw = lineW(rk);
          maxSpan = Math.max(maxSpan, rw);
          let x = cx - rw / 2;
          let rd = 0;
          for (const v of rk) { v.hx = x + v.w / 2; v.hy = ry - dir * v.d / 2; x += v.w + gap; rd = Math.max(rd, v.d); }
          ry -= dir * (rd + 14);
          totalDepth += rd + 14;
        }
        return { depth: Math.max(0, totalDepth - 14), width: maxSpan };
      };
      if (siege && k === 'defender') {
        // shooters and part of the infantry man the walkway; the rest wait in the bailey
        const onWall = [...shooters, ...skirm, ...harc];
        const walkY = WALL_Y - 8;
        const spread = (arr, x0, x1) => {
          arr.forEach((v, i) => {
            const n = Math.max(1, v.sprites.filter(s => s.st === 0).length);
            v.hx = lerp(x0, x1, (i + 0.5) / arr.length); v.hy = walkY; v.onWall = true;
            v.cols = Math.max(1, Math.ceil(n / 2)); v.rows = Math.min(2, n);
            v.sx = Math.max(3, Math.min(9, ((x1 - x0) / arr.length) / v.cols)); v.sy = 5; v.w = v.cols * v.sx; v.d = v.rows * 5;
          });
        };
        const wallFoot = center.slice(0, Math.ceil(center.length / 2));
        const yard = [...center.slice(Math.ceil(center.length / 2)), ...cav];
        spread([...onWall.filter((_, i) => i % 2 === 0), ...wallFoot, ...onWall.filter((_, i) => i % 2 === 1)], 120, FW - 120);
        yard.forEach(shape);
        place(yard, WALL_Y - 80);
        for (const v of yard) v.onWall = false;
      } else {
        const footBox = place(center, frontY, FW / 2, FW - 300);
        place(shooters, frontY - dir * (footBox.depth + 26), FW / 2, FW - 260);
        place(skirm, frontY + dir * 34, FW / 2, FW - 260);
        const halfCenter = Math.min(footBox.width / 2, (FW - 360) / 2);
        let lx = FW / 2 - halfCenter - 26, rx = FW / 2 + halfCenter + 26;
        let ly = frontY - dir * 10, ry = frontY - dir * 10;
        const placeWing = (arr, extraPad, extraBack) => {
          arr.forEach((v, i) => {
            if (i % 2 === 0) {
              if (lx - v.w < 55) { lx = FW / 2 - halfCenter - 26; ly -= dir * (v.d + 22); }
              v.hx = lx - v.w / 2 - extraPad; v.hy = ly - dir * (v.d / 2 + extraBack); lx -= v.w + 20; v.wing = 'left';
            } else {
              if (rx + v.w > FW - 55) { rx = FW / 2 + halfCenter + 26; ry -= dir * (v.d + 22); }
              v.hx = rx + v.w / 2 + extraPad; v.hy = ry - dir * (v.d / 2 + extraBack); rx += v.w + 20; v.wing = 'right';
            }
          });
        };
        placeWing(cav, 0, 0);
        placeWing(harc, 12, 20);
        for (const v of list) {
          v.hx = clamp(v.hx, 50 + Math.min(80, v.w * 0.35), FW - 50 - Math.min(80, v.w * 0.35));
          v.hy = clamp(v.hy, GY0 + 18, FH - 18);
        }
      }
      // sprite slots
      for (const v of list) {
        const alive = v.sprites.filter(s => s.st === 0);
        alive.forEach((s, i) => {
          const c = i % v.cols, rw = Math.floor(i / v.cols);
          s.row = rw;
          s.ox = (c - (v.cols - 1) / 2) * v.sx + (rw & 1 ? v.sx * 0.5 : 0) * (v.mounted ? 0.6 : 1);
          s.oy = (rw - (v.rows - 1) / 2) * v.sy * (-dir);
        });
        v.gx = v.hx; v.gy = v.hy; v.mode = 'hold'; v.engaged = 0; v.target = null;
        if (initial) {
          v.ax = v.hx; v.ay = v.hy + (v.side === nearKey ? 120 : -120);
          if (siege && k === 'defender') v.ay = v.hy;
          for (const s of alive) { s.x = v.ax + s.ox + s.jx; s.y = v.ay + s.oy + s.jy; s.h = v.onWall ? WALL_H : 0; }
        }
      }
    }
  }
  layout(true);

  // siege engines
  const engines = { ladders: [], towers: [], rams: [], trebs: [], gateHp: 1, gateOpen: 0, gateBroken: false, wallDamage: [], ramX: GATE_X, ramY: 720, ramGoal: 720, ramSwing: 0, ramBurn: 0 };
  if (siege) {
    const E = battle.siege.engines;
    const r = new RNG(hash(seed, 0x5ee6));
    for (let i = 0; i < Math.min(E.ladders, 12); i++) engines.ladders.push({ x: 150 + (i + 0.5) * (FW - 300) / Math.min(E.ladders, 12) + r.float(-10, 10), up: 0, goal: 0, burn: 0, gone: false });
    for (let i = 0; i < E.towers; i++) engines.towers.push({ x: i % 2 ? GATE_X + 260 + i * 40 : GATE_X - 260 - i * 40, p: battle.siege.towerProgress[i] || 0, goal: battle.siege.towerProgress[i] || 0, burn: 0, gone: false });
    for (let i = 0; i < E.trebuchets; i++) engines.trebs.push({ x: FW / 2 + (i - (E.trebuchets - 1) / 2) * 210 + (i === 0 && E.trebuchets % 2 ? 140 : 0), y: 800, arm: 0, fire: 0, gone: false });
    engines.hasRam = E.ram;
    engines.gateHp = battle.siege.gateHp;
  }

  // ---------------- dynamic state
  const arrows = [], stones = [], parts = [], fallers = [], duels = [], hot = [];
  let shake = 0;
  const cam = { x: FW / 2, y: FH / 2 + 10, z: 1, tx: FW / 2, ty: FH / 2, tz: 1 };
  let cw = 800, ch = 600, dpr = 1, fitZ = 1;
  let state = 'intro', phaseT = 0, phaseRes = null, evIdx = 0, speed = 1;
  let selected = null, fleeArm = 0;
  let disp = {}; // displayed numbers for the top bar
  let timeAcc = 0, last = performance.now(), raf = 0, closed = false;
  let pendingResult = null, resultTimer = 0;
  const preMorale = {}, preStr = {};

  // weather particles (screen space)
  const wx = [];
  {
    const r = new RNG(hash(seed, 0xa11));
    const n = battle.weather === 'rain' ? 380 : battle.weather === 'snow' ? 260 : battle.weather === 'fog' ? 14 : 0;
    for (let i = 0; i < n * PART; i++) wx.push({ x: r.next(), y: r.next(), z: r.float(0.4, 1), s: r.float(0, 6.28) });
  }

  // ---------------- helpers
  const stackOf = (side, id) => vis[keyOf(side, id)] || null;
  const aliveSprites = v => v.sprites.filter(s => s.st === 0);
  function proj(x, y, h = 0) {
    return [(x - cam.x) * cam.z + cw / 2, (y - cam.y) * cam.z * K + ch * 0.53 - h * cam.z];
  }
  function addPart(type, x, y, h, o = {}) {
    if (parts.length > 1600 * PART) return;
    parts.push({ type, x, y, h, vx: o.vx || 0, vy: o.vy || 0, vh: o.vh || 0, life: 0, max: o.max || 1, size: o.size || 8, rot: o.rot || 0, col: o.col || null, grow: o.grow ?? 1 });
  }
  function hotSpot(x, y, w = 1, dur = 1.5) { hot.push({ x, y, w, t: dur }); }
  function stamp(sp) {
    const v = sp.v, a = atlases[v.side][v.cls];
    const img = a.corpse;
    dctx.save();
    dctx.translate(sp.x, sp.y);
    dctx.globalAlpha = 0.8;
    dctx.fillStyle = 'rgba(70,14,10,.35)';
    dctx.beginPath(); dctx.ellipse(1, 1, 3.2, 1.6, 0, 0, Math.PI * 2); dctx.fill();
    dctx.drawImage(img, -img.uw / 2 * 0.7, -img.uh / 2 * 0.7, img.uw * 0.7, img.uh * 0.7);
    dctx.restore();
  }
  function contactPoint(a, b) {
    return [(a.ax + b.ax) / 2, (a.ay + b.ay) / 2];
  }

  // ---------------- top bar
  function sideHTML(k) {
    const S = battle.sides[k];
    return ('\n      ' + Tt('<div class="bt-banner"></div>\n      <div class="bt-sidebody">\n        <div class="bt-name"></div>\n        <div class="bt-leader"></div>\n        <div class="bt-count"><b></b><span>savaşçı</span><i></i></div>\n        <div class="bt-bar bt-morale" title="Maneviyat"><label>Maneviyat</label><div><span></span></div></div>\n        <div class="bt-bar bt-str" title="Kuvvet"><label>Kuvvet</label><div><span></span></div></div>\n      </div>\n      {p1}', { p1: setupSides[k].leader && setupSides[k].leader.portraitCanvas ? '<div class="bt-portrait"></div>' : '' }));
    void S;
  }
  const sideEls = {};
  for (const k of SIDES) {
    const el = $(k === leftKey ? '.bt-left' : '.bt-right');
    el.innerHTML = sideHTML(k);
    el.classList.add('is-' + k);
    if (k === playerKey) el.classList.add('is-player');
    const S = battle.sides[k];
    el.querySelector('.bt-name').textContent = S.name; el.querySelector('.bt-name').dataset.yours = TXb('Sizin sancağınız');
    el.querySelector('.bt-leader').textContent = `${S.leader.name} · ${TXb(siege ? (k === 'defender' ? 'Savunan' : 'Kuşatan') : (k === 'attacker' ? 'Saldıran' : 'Savunan'))}`;
    for (const label of el.querySelectorAll('.bt-name, .bt-leader')) label.title = label.textContent;
    el.style.setProperty('--side', S.color);
    const bc = mkCanvas(80, 104); bc.getContext('2d').drawImage(banners[k], 0, 0, 80, 104);
    el.querySelector('.bt-banner').appendChild(bc);
    const pc = setupSides[k].leader && setupSides[k].leader.portraitCanvas;
    if (pc && pc.width) { const c = mkCanvas(104, 104); c.getContext('2d').drawImage(pc, 0, 0, 104, 104); el.querySelector('.bt-portrait').appendChild(c); }
    sideEls[k] = {
      count: el.querySelector('.bt-count b'), wounded: el.querySelector('.bt-count i'),
      morale: el.querySelector('.bt-morale span'), str: el.querySelector('.bt-str span'),
    };
    disp[k] = { fit: S.troops.reduce((a, s) => a + s.fit, 0), wounded: S.troops.reduce((a, s) => a + s.wounded0, 0), morale: S.morale, str: 1 };
  }
  const condText = `${terrainName(battle.terrain)} · ${timeName(battle.timeOfDay)} · ${(battle.weather && battle.weather !== 'clear' ? TXb(WEATHER[battle.weather]?.name || '') : Tt('Hava açık'))}`;
  elCond.textContent = condText.charAt(0).toLocaleUpperCase(Tloc()) + condText.slice(1);
  { const fx = terrainEffects(battle.terrain, battle.weather); if (fx.length) elCond.title = fx.join('\n'); }
  function refreshTop() {
    for (const k of SIDES) {
      const d = disp[k], e = sideEls[k];
      e.count.textContent = String(Math.max(0, Math.round(d.fit)));
      e.wounded.textContent = d.wounded > 0 ? Tt('+{p1} yaralı', { p1: Math.round(d.wounded) }) : '';
      e.morale.style.width = clamp(d.morale, 0, 100) + '%';
      e.morale.parentElement.parentElement.classList.toggle('is-low', d.morale < 30);
      e.str.style.width = clamp(d.str * 100, 0, 100) + '%';
    }
    const maxP = battle.maxPhases;
    const pi = state === 'play' ? battle.phase - 1 : battle.phase;
    elPhase.innerHTML = (battle.over && state !== 'play') ? '<span>Savaş sona erdi</span>' : `<small>Safha</small> <b>${ROMAN[pi] || pi + 1}</b> <small>/ ${ROMAN[maxP - 1] || maxP}</small>`; trText(elPhase);
    if (siege) {
      const sg = battle.siege;
      elSiege.innerHTML = `<span>Sur <b>${Math.round(sg.wallHp * 100)}</b></span><span>Kapı <b>${sg.gateBroken ? Tt('yıkık') : Math.round(sg.gateHp * 100)}</b></span><span>Merdiven <b>${sg.engines.ladders}</b></span><span>Kule <b>${sg.engines.towers}</b></span>${sg.engines.ram ? '<span>Koç</span>' : ''}${sg.engines.trebuchets ? `<span>Mancınık <b>${sg.engines.trebuchets}</b></span>` : ''}`; trText(elSiege);
    }
  }
  function strFrac(k) { const S = battle.sides[k]; return S.str0 > 0 ? sideStrength(battle, k) / S.str0 : 0; }
  for (const k of SIDES) disp[k].str = strFrac(k);
  refreshTop();

  // ---------------- chronicle
  function chronicle(lines, heading) {
    const block = document.createElement('div');
    block.className = 'bt-entry';
    if (heading) { const h = document.createElement('h4'); h.textContent = TXb(heading); block.appendChild(h); }
    for (const l of lines) { const p = document.createElement('p'); p.textContent = l; block.appendChild(p); }
    elLog.appendChild(block);
    elLog.scrollTop = elLog.scrollHeight;
    requestAnimationFrame(() => block.classList.add('is-in'));
  }
  chronicle([battle.log[0] || ''], 'Başlangıç');

  // ---------------- herald (big centred captions)
  let heraldTimer = 0;
  function herald(main, sub = '', tone = '') {
    elHerald.innerHTML = `<div class="bt-herald-main"></div><div class="bt-herald-sub"></div>`;
    elHerald.querySelector('.bt-herald-main').textContent = TXb(main);
    elHerald.querySelector('.bt-herald-sub').textContent = TXb(sub);
    elHerald.className = 'bt-herald is-on ' + tone;
    clearTimeout(heraldTimer);
    heraldTimer = setTimeout(() => { elHerald.className = 'bt-herald'; }, 2300);
  }

  // ---------------- tactic cards
  let cards = [];
  function svgIcon(path) {
    return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
  function buildCards() {
    if (!playerKey) {
      elTactics.innerHTML = `<div class="bt-spectate">${esc(TXb('Bu savaşı uzaktan izliyorsunuz. Komutanlar kendi tedbirlerini seçecek.'))}</div>`;
      cards = [];
      return;
    }
    const list = availableTactics(battle, playerKey);
    const rec = aiChooseTactic(battle, playerKey);
    if (!selected || !list.find(t => t.id === selected && t.available)) selected = rec;
    const name = id => TACTICS[id]?.name || id;
    elTactics.innerHTML = '';
    cards = list.map((t, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'bt-card' + (t.available ? '' : ' is-off') + (t.id === selected ? ' is-sel' : '') + (t.id === rec ? ' is-rec' : '');
      b.disabled = !t.available;
      b.setAttribute('aria-pressed', String(t.id === selected));
      const hint = [t.beats.length ? Tt('Üstün: {p1}', { p1: t.beats.map(x => TXb(name(x))).join(', ') }) : '', t.losesTo.length ? Tt('Zayıf: {p1}', { p1: t.losesTo.map(x => TXb(name(x))).join(', ') }) : ''].filter(Boolean).join(' · ');
      b.innerHTML = `<span class="bt-key">${i + 1}</span><span class="bt-icon">${svgIcon(t.icon)}</span><span class="bt-cname"></span><span class="bt-cdesc"></span><span class="bt-chint"></span>${t.id === rec ? ('<span class="bt-rec">' + TXb('Kumandanın tavsiyesi') + '</span>') : ''}`;
      b.querySelector('.bt-cname').textContent = TXb(t.name);
      b.querySelector('.bt-cdesc').textContent = TXb(t.available ? t.desc : t.reason);
      b.querySelector('.bt-chint').textContent = hint;
      b.addEventListener('click', () => selectTactic(t.id));
      b.addEventListener('dblclick', () => { selectTactic(t.id); startPhase(); });
      elTactics.appendChild(b);
      return { id: t.id, el: b, available: t.available };
    });
    // scouting intel scales with the commander's tactics
    const enemyKey = other(playerKey);
    const sk = battle.sides[playerKey].leader.tactics / 300;
    const guess = aiChooseTactic(battle, enemyKey);
    const roll = hash01(seed, battle.phase + 1, 0x5c);
    if (roll < 0.15 + sk * 0.7) elIntel.textContent = Tt('Öncüler, düşmanın {p1} hazırlığında olduğunu bildiriyor.', { p1: TXb(name(guess)) });
    else elIntel.textContent = TXb('Öncüler düşmanın niyetini sezemedi.');
  }
  function selectTactic(id) {
    if (state !== 'plan') return;
    const c = cards.find(c => c.id === id);
    if (!c || !c.available) return;
    selected = id;
    for (const cc of cards) {
      cc.el.classList.toggle('is-sel', cc.id === id);
      cc.el.setAttribute('aria-pressed', String(cc.id === id));
    }
    sfx('march');
  }
  function setControls(on) {
    root.classList.toggle('is-playing', !on);
    for (const c of cards) c.el.disabled = !on || !c.available;
    btnGo.disabled = !on && state !== 'play';
    btnGo.querySelector('span').textContent = TXb(state === 'play' ? 'Hızlandır' : 'Safhayı Başlat');
    btnAuto.disabled = state === 'done' || state === 'results';
    btnFlee.disabled = !playerKey || !on;
    if (on) measurePlates();
  }

  // ---------------- phase playback
  function startPhase() {
    if (state === 'play') {
      speed = speed > 1 ? 1 : 4;
      btnGo.querySelector('span').textContent = speed > 1 ? TXb('Normal hıza dön') : TXb('Hızlandır');
      return;
    }
    if (state !== 'plan' || battle.over) return;
    const tA = playerKey === 'attacker' ? selected : aiChooseTactic(battle, 'attacker');
    const tD = playerKey === 'defender' ? selected : aiChooseTactic(battle, 'defender');
    for (const k of SIDES) { preMorale[k] = battle.sides[k].morale; preStr[k] = strFrac(k); }
    phaseRes = runPhase(battle, tA, tD);
    phaseT = 0; evIdx = 0; speed = 1;
    state = 'play';
    fleeArm = 0; btnFlee.querySelector('span').textContent = TXb('Geri Çekil');
    setControls(false);
    const ph = phaseRes.phase;
    const tName = k => TXb(TACTICS[phaseRes.tactics[k]].name);
    if (playerKey) herald(Tt('{p1}. Safha', { p1: ROMAN[ph - 1] || ph }), Tt('{p1} — düşman: {p2}', { p1: tName(playerKey), p2: tName(other(playerKey)) }));
    else herald(Tt('{p1}. Safha', { p1: ROMAN[ph - 1] || ph }), `${tName('attacker')} — ${tName('defender')}`);
    chronicle([phaseRes.log[0]], Tt('{p1}. Safha', { p1: ROMAN[ph - 1] || ph }));
    // movement / engagement orders
    for (const v of vstacks) { if (!v.gone && !v.routing) { v.mode = 'hold'; v.gx = v.hx; v.gy = v.hy; } }
    if (siege) {
      for (const L of engines.ladders) L.goal = phaseRes.tactics.attacker === 'assault' && !L.gone ? 1 : L.goal * 0.5;
      engines.ramGoal = phaseRes.tactics.attacker === 'gate' && engines.hasRam ? WALL_Y + 34 : 720;
      if (phaseRes.tactics.defender === 'sally') engines.gateOpen = 1;
    }
  }
  function endPhase() {
    // fold remaining chronicle lines
    const rest = phaseRes.log.slice(1);
    if (rest.length) {
      const block = elLog.lastElementChild;
      if (block) { for (const l of rest) { const p = document.createElement('p'); p.textContent = l; block.appendChild(p); } elLog.scrollTop = elLog.scrollHeight; }
    }
    // reconcile displayed numbers with the truth
    for (const k of SIDES) {
      const S = battle.sides[k];
      disp[k].fit = S.troops.reduce((a, s) => a + s.fit, 0);
      disp[k].wounded = S.troops.reduce((a, s) => a + s.wounded0 + s.wounded, 0);
      disp[k].morale = S.morale; disp[k].str = strFrac(k);
      // sprites must not outnumber the living
      for (const s of S.troops) {
        const v = stackOf(k, s.id); if (!v) continue;
        const want = s.fit <= 0 ? 0 : Math.max(1, Math.round(s.fit / menPer));
        let alive = aliveSprites(v);
        while (alive.length > want) { const sp = alive.pop(); killSprite(sp); }
      }
    }
    if (siege) {
      engines.gateHp = battle.siege.gateHp; engines.gateBroken = battle.siege.gateBroken;
      if (!engines.gateBroken) engines.gateOpen = 0;
      engines.towers.forEach((t, i) => { t.goal = battle.siege.towerProgress[i] ?? t.goal; });
    }
    phaseRes = null;
    if (battle.over) { finish(battleResult(battle), 1.6); refreshTop(); return; }
    state = 'plan';
    refreshTop();
    for (const v of vstacks) if (!v.gone && !v.routing) v.climb = 0;
    layout(false);
    buildCards();
    setControls(true);
  }
  function killSprite(sp) {
    if (sp.st !== 0) return;
    sp.st = 1; sp.ft = 0;
    fallers.push(sp);
  }
  function processEvent(e) {
    const vS = e.stackId ? stackOf(e.side, e.stackId) : null;
    const vT = e.targetStackId ? stackOf(other(e.side), e.targetStackId) : null;
    switch (e.type) {
      case 'horn': sfx('horn'); break;
      case 'advance':
      case 'charge': {
        if (!vS || vS.gone || vS.routing) break;
        vS.mode = e.mode || 'hold'; vS.target = vT; vS.wing = e.wing || vS.wing;
        if (vS.onWall && vS.mode !== 'walls') vS.mode = 'walls';
        if (e.type === 'charge') { vS.mode = 'charge'; sfx('march'); }
        if (vS.mode === 'engage' || vS.mode === 'charge') sfx('march');
        break;
      }
      case 'volley': {
        if (!vS || vS.gone) break;
        const shooters = aliveSprites(vS);
        if (!shooters.length) break;
        let tgt = vT && !vT.gone ? vT : null;
        if (!tgt) tgt = vstacks.find(v => v.side !== vS.side && !v.gone && aliveSprites(v).length);
        if (!tgt) break;
        const tSpr = aliveSprites(tgt);
        const n = Math.min(Math.round((e.arrows || 10) * PART), 26);
        const r = new RNG(hash(seed, Math.round(e.t * 1e4), hashStr(vS.key)));
        for (let i = 0; i < n; i++) {
          const s = shooters[r.int(0, shooters.length - 1)];
          const t = tSpr.length ? tSpr[r.int(0, tSpr.length - 1)] : null;
          const tx = (t ? t.x : tgt.ax) + r.float(-14, 14), ty = (t ? t.y : tgt.ay) + r.float(-10, 10);
          const dist = Math.hypot(tx - s.x, ty - s.y);
          arrows.push({ x0: s.x, y0: s.y, h0: s.h + 9, x1: tx, y1: ty, h1: (t ? t.h : 0), t: -r.float(0, 0.35), T: 0.7 + dist / 520, apex: Math.min(170, 30 + dist * 0.32), fire: !!e.fire, bolt: vS.cls === 'xbow' });
        }
        sfx('arrow');
        break;
      }
      case 'clash': {
        if (!vS || !vT) break;
        vS.engaged = Math.max(vS.engaged, 2.2); vT.engaged = Math.max(vT.engaged, 2.2);
        if (vS.mode === 'hold' || vS.mode === 'screen') { vS.mode = 'engage'; vS.target = vT; }
        if (!vS.target) vS.target = vT;
        const [x, y] = contactPoint(vS, vT);
        hotSpot(x, y, 1 + (e.intensity || 0.5), 2.5);
        sfx('sword');
        break;
      }
      case 'death': {
        if (!vS) break;
        vS.deathAcc += ((e.killed || 0) + (e.wounded || 0)) / menPer;
        let n = Math.floor(vS.deathAcc);
        vS.deathAcc -= n;
        const alive = aliveSprites(vS);
        // keep one man while the stack still lives
        const st = battle.sides[e.side].troops.find(s => s.id === e.stackId);
        const minKeep = st && st.fit > 0 ? 1 : 0;
        n = Math.min(n, alive.length - minKeep);
        if (n <= 0) break;
        // the front ranks fall first (nearest to the enemy)
        alive.sort((a, b) => a.row - b.row + (hash01(a.i, b.i) - 0.5) * 2.2);
        for (let i = 0; i < n; i++) killSprite(alive[i]);
        disp[e.side].fit -= (e.killed || 0) + (e.wounded || 0);
        disp[e.side].wounded += e.wounded || 0;
        break;
      }
      case 'rout': {
        if (!vS) break;
        vS.routing = true; vS.mode = 'rout';
        const edge = vS.side === nearKey ? FH + 160 : GY0 - 60;
        vS.gx = vS.ax + (vS.ax < FW / 2 ? -1 : 1) * 120; vS.gy = edge; vS.speed = vS.mounted ? 150 : 80;
        break;
      }
      case 'duel': {
        const a = vstacks.filter(v => v.side === 'attacker' && !v.gone && !v.routing && FOOT_OK(v));
        const d = vstacks.filter(v => v.side === 'defender' && !v.gone && !v.routing && FOOT_OK(v));
        const pa = a[0], pd = d[0];
        let x = FW / 2, y = 470;
        if (pa && pd) [x, y] = contactPoint(pa, pd);
        if (siege) { x = GATE_X + 60; y = WALL_Y + 30; }
        duels.push({ x, y, t: 0, T: 2.6, a: e.attackerHero, d: e.defenderHero, winner: e.winner });
        hotSpot(x, y, 3, 2.6);
        herald('Teke tek!', Tt('{p1} ile {p2}', { p1: e.attackerHero.name, p2: e.defenderHero.name }), 'is-duel');
        sfx('sword');
        break;
      }
      case 'feint_turn': {
        for (const v of vstacks) if (v.side === e.side && v.mode === 'fallback' && !v.routing) {
          const foes = vstacks.filter(o => o.side !== v.side && !o.gone && !o.routing);
          let best = null, bd = 1e9;
          for (const o of foes) { const dd = Math.hypot(o.ax - v.ax, o.ay - v.ay); if (dd < bd) { bd = dd; best = o; } }
          v.mode = 'engage'; v.target = best;
        }
        sfx('horn');
        break;
      }
      case 'cheer': {
        sfx('cheer');
        for (const v of vstacks) if (v.side === e.side && !v.routing) for (const s of v.sprites) s.hv = 6 + hash01(s.i, 3) * 8;
        break;
      }
      case 'withdraw': {
        for (const v of vstacks) if (v.side === e.side && !v.routing) { v.mode = 'withdraw'; v.gx = v.ax; v.gy = v.side === nearKey ? FH + 140 : GY0 - 40; v.speed = 40; }
        break;
      }
      case 'bombard': {
        const tr = engines.trebs[(e.index || 0) % Math.max(1, engines.trebs.length)];
        if (!tr) break;
        tr.arm = 1;
        const r = new RNG(hash(seed, Math.round(e.t * 1e4), 77));
        const tx = clamp(tr.x + r.float(-260, 260), 80, FW - 80);
        const hit = e.target === 'wall';
        stones.push({ x0: tr.x, y0: tr.y - 4, h0: 40, x1: tx, y1: hit ? WALL_Y + 2 : WALL_Y + r.float(30, 90), h1: hit ? WALL_H * r.float(0.3, 0.9) : 0, t: 0, T: 1.9, hit });
        sfx('march');
        break;
      }
      case 'ram': {
        engines.ramSwing = 1;
        engines.gateHp = e.gateHp;
        setTimeout(() => { if (!closed) { sfx('sword'); shake = Math.max(shake, 3); for (let i = 0; i < 8 * PART; i++) addPart('debris', GATE_X + (Math.random() - 0.5) * 20, WALL_Y + 2, 10 + Math.random() * 20, { vx: (Math.random() - 0.5) * 60, vy: Math.random() * 30, vh: 30 + Math.random() * 40, max: 1, col: [96, 70, 44], size: 2 }); } }, 300);
        hotSpot(GATE_X, WALL_Y + 30, 1.5, 1.2);
        break;
      }
      case 'breach': {
        if (e.kind === 'gate') { engines.gateBroken = true; engines.gateOpen = 1; herald('Kapı yıkıldı!', '', 'is-alarm'); }
        else { engines.wallDamage.push(clamp(FW / 2 + (hash01(seed, battle.phase) - 0.5) * 700, 150, FW - 150)); herald('Surda gedik!', '', 'is-alarm'); }
        shake = Math.max(shake, 8);
        const x = e.kind === 'gate' ? GATE_X : engines.wallDamage[engines.wallDamage.length - 1];
        for (let i = 0; i < 40 * PART; i++) addPart(i % 3 ? 'dust' : 'debris', x + (Math.random() - 0.5) * 60, WALL_Y + 4, Math.random() * 40, { vx: (Math.random() - 0.5) * 70, vy: Math.random() * 50, vh: 20 + Math.random() * 60, max: 1.2 + Math.random() * 1.5, size: i % 3 ? 26 : 3, col: [140, 130, 116] });
        hotSpot(x, WALL_Y + 20, 3, 2.5);
        sfx('cheer');
        break;
      }
      case 'ladders': {
        for (const L of engines.ladders) if (!L.gone) L.goal = 1;
        break;
      }
      case 'tower': {
        const tw = engines.towers[e.index];
        if (tw) { tw.goal = e.progress; hotSpot(tw.x, lerp(720, WALL_Y + 30, tw.p), 0.8, 2); }
        break;
      }
      case 'engine_burned': {
        let x = GATE_X, y = engines.ramY;
        if (e.engine === 'ram') { engines.ramBurn = 1; engines.hasRam = false; }
        else if (e.engine === 'tower') { const tw = engines.towers.filter(t => !t.gone).pop(); if (tw) { tw.burn = 1; x = tw.x; y = lerp(720, WALL_Y + 30, tw.p); } }
        else if (e.engine === 'ladder') { const ls = engines.ladders.filter(l => !l.gone); for (let i = 0; i < (e.count || 1) && ls.length; i++) { const L = ls.splice(Math.floor(hash01(seed, i, battle.phase) * ls.length), 1)[0]; L.burn = 1; L.goal = 0; x = L.x; y = WALL_Y + 6; } }
        else if (e.engine === 'trebuchet') { const tr = engines.trebs.filter(t => !t.gone).pop(); if (tr) { tr.fire = 1; x = tr.x; y = tr.y; } }
        hotSpot(x, y, 1.5, 2);
        break;
      }
      case 'sally': engines.gateOpen = 1; herald('Huruç!', 'Kapılar açıldı', 'is-alarm'); sfx('horn'); break;
      default: break;
    }
  }
  const FOOT_OK = v => v.cls !== 'arc' && v.cls !== 'xbow';

  // ---------------- per-frame simulation of visuals
  function goalFor(v) {
    const dir = v.dir;
    const tgt = v.target && !v.target.gone && !v.target.routing ? v.target : null;
    switch (v.mode) {
      case 'engage': case 'charge': {
        if (siege && v.side === 'attacker' && !(tgt && !tgt.onWall)) {
          // rush the wall where ladders and towers stand
          const ladders = engines.ladders.filter(l => !l.gone);
          const spots = [...ladders.map(l => l.x), ...engines.towers.filter(t => t.p >= 1 && !t.gone).map(t => t.x)];
          if (engines.gateBroken) spots.push(GATE_X);
          let bx = v.hx;
          if (spots.length) { let bd = 1e9; for (const sx of spots) { const dd = Math.abs(sx - v.hx); if (dd < bd) { bd = dd; bx = sx; } } }
          return [bx, WALL_Y + 16 + v.d / 2];
        }
        if (siege && v.side === 'defender' && v.ay < WALL_Y + 14 && !v.onWall) {
          // a sally pours out through the gate
          if (engines.gateOpen > 0.3 || engines.gateBroken) return [GATE_X + (v.hx - GATE_X) * 0.1, WALL_Y + 40];
          return [v.hx, v.hy];
        }
        if (!tgt) return [v.ax, v.ay + dir * 30];
        const gap = (v.d + tgt.d) / 2 + 3;
        const side = v.mode === 'charge' && v.wing !== 'center' && Math.abs(v.ax - tgt.ax) > 80 ? (v.wing === 'left' ? -1 : 1) : 0;
        if (tgt.onWall) return [tgt.ax, WALL_Y + 18 + v.d / 2];
        return [lerp(v.ax, tgt.ax, 0.85) + side * tgt.w * 0.35, tgt.ay - dir * gap];
      }
      case 'wheel': {
        if (!tgt) return [v.hx, v.hy + dir * 60];
        const sideSign = v.wing === 'left' ? -1 : 1;
        if (v.cls === 'harc') return [tgt.ax + sideSign * (tgt.w / 2 + 120), tgt.ay - dir * 40];
        return [tgt.ax + sideSign * (tgt.w / 2 + v.w / 2 + 4), tgt.ay];
      }
      case 'screen': return [v.hx, v.hy + dir * (siege ? 120 : 34)];
      case 'reserve': return [v.hx, v.hy - dir * 24];
      case 'fallback': return [v.hx, v.hy - dir * 110];
      case 'ram': return [GATE_X + (v.hx < GATE_X ? -40 : 40), WALL_Y + 70];
      case 'walls': return [v.hx, v.hy];
      case 'rout': case 'withdraw': return [v.gx, v.gy];
      default: return [v.hx, v.hy];
    }
  }

  function step(dt) {
    const tNow = timeAcc;
    // phase timeline
    if (state === 'play' && phaseRes) {
      phaseT += dt * speed / PHASE_DUR;
      const evs = phaseRes.events;
      while (evIdx < evs.length && evs[evIdx].t <= phaseT) processEvent(evs[evIdx++]);
      const m = clamp((phaseT - 0.3) / 0.6, 0, 1);
      for (const k of SIDES) { disp[k].morale = lerp(preMorale[k], battle.sides[k].morale, m); disp[k].str = lerp(preStr[k], strFrac(k), m); }
      if (phaseT >= 1.08) { while (evIdx < evs.length) processEvent(evs[evIdx++]); endPhase(); }
      refreshTopThrottled(dt);
    }
    const sdt = dt * (state === 'play' ? speed : 1);
    // stacks
    for (const v of vstacks) {
      if (v.gone) continue;
      const [gx, gy] = goalFor(v);
      if (v.mode !== 'rout' && v.mode !== 'withdraw') { v.gx = gx; v.gy = gy; }
      let sp = v.speed * (v.mode === 'charge' ? 1.45 : v.mode === 'fallback' ? 0.9 : 1);
      if (state === 'intro') sp *= 0.8;
      const dx = v.gx - v.ax, dy = v.gy - v.ay, dist = Math.hypot(dx, dy);
      if (dist > 0.5) { const s = Math.min(dist, sp * sdt); v.ax += dx / dist * s; v.ay += dy / dist * s; v.moving = s / Math.max(sdt, 1e-3); }
      else v.moving = 0;
      v.engaged = Math.max(0, v.engaged - sdt);
      if (v.mode === 'charge' && v.moving > 60 && Math.random() < 0.5 * PART) { const s = v.sprites[Math.floor(Math.random() * v.sprites.length)]; if (s && s.st === 0) addPart('dust', s.x, s.y, 2, { vx: (Math.random() - 0.5) * 10, vy: -v.dir * -12, max: 1.6, size: 14 + Math.random() * 10 }); }
      if (v.engaged > 0 && Math.random() < 0.7 * PART && v.target) {
        const [x, y] = contactPoint(v, v.target);
        if (Math.random() < 0.6) addPart('spark', x + (Math.random() - 0.5) * Math.min(v.w, v.target.w), y + (Math.random() - 0.5) * 10, 6 + Math.random() * 6, { vx: (Math.random() - 0.5) * 80, vy: (Math.random() - 0.5) * 40, vh: 30 + Math.random() * 40, max: 0.35 });
        if (Math.random() < 0.25) addPart('dust', x + (Math.random() - 0.5) * v.w, y + (Math.random() - 0.5) * 14, 4, { vx: (Math.random() - 0.5) * 14, vy: (Math.random() - 0.5) * 8, max: 2.4, size: 22 + Math.random() * 18 });
      }
      // rout: once off the field the stack is gone
      if (v.mode === 'rout' && (v.ay > FH + 140 || v.ay < GY0 - 40)) v.gone = true;
    }
    // sprites
    for (const s of sprites) {
      if (s.st !== 0 && s.st !== 3) continue;
      const v = s.v;
      if (v.gone) { s.st = 4; continue; }
      let tx = v.ax + s.ox + s.jx, ty = v.ay + s.oy + s.jy;
      if (v.routing) {
        // scatter: everyone for himself
        tx = v.ax + s.ox * 2.2 + Math.sin(s.ph) * 30; ty = v.ay + s.oy * 2 + Math.cos(s.ph * 1.3) * 20;
      } else if (v.engaged > 0) {
        tx += Math.sin(tNow * 7 + s.ph) * 2.2; ty += Math.cos(tNow * 6 + s.ph) * 1.8 + (s.row === 0 ? v.dir * 2.5 : 0);
      }
      const dx = tx - s.x, dy = ty - s.y, dd = Math.hypot(dx, dy);
      const vmax = v.speed * s.spd * (v.mode === 'charge' ? 1.6 : 1.25) * (v.routing ? 1.2 : 1);
      if (dd > 0.2) { const m = Math.min(dd, vmax * sdt, dd * Math.min(1, sdt * 6)); s.x += dx / dd * m; s.y += dy / dd * m; s.mv = m / Math.max(sdt, 1e-3); if (v.mounted && Math.abs(dx) > 3) s.flip = dx < 0 ? 1 : 0; }
      else s.mv = 0;
      // elevation: on walls, climbing ladders, cheering hops
      let hTarget = v.onWall ? WALL_H : 0;
      if (siege && v.side === 'attacker' && v.engaged > 0 && s.row === 0 && !v.mounted) {
        const near = engines.ladders.some(l => !l.gone && l.up > 0.8 && Math.abs(l.x - s.x) < 14) || engines.towers.some(t => !t.gone && t.p >= 1 && Math.abs(t.x - s.x) < 22);
        if (near && s.y < WALL_Y + 30) hTarget = WALL_H * (0.5 + 0.5 * Math.sin(tNow * 0.8 + s.ph));
      }
      s.h += (hTarget - s.h) * Math.min(1, sdt * 3);
      if (s.hv > 0) { s.hj = Math.abs(Math.sin(tNow * 9 + s.ph)) * Math.min(4, s.hv); s.hv -= sdt * 4; } else s.hj = 0;
      if (v.routing && (s.y > FH + 120 || s.y < GY0 - 20)) { s.fade -= sdt * 2; if (s.fade <= 0) s.st = 4; }
    }
    // falling men
    for (let i = fallers.length - 1; i >= 0; i--) {
      const s = fallers[i];
      s.ft += sdt * 2.6;
      if (s.h > 0) s.h = Math.max(0, s.h - sdt * 120);
      if (s.ft >= 1 && s.h <= 0) {
        stamp(s); s.st = 2; fallers.splice(i, 1);
        if (Math.random() < 0.3 * PART) addPart('dust', s.x, s.y, 1, { max: 1.2, size: 10 });
      }
    }
    // arrows
    for (let i = arrows.length - 1; i >= 0; i--) {
      const a = arrows[i];
      a.t += sdt / a.T;
      if (a.t >= 1) {
        if (Math.random() < 0.25 * PART) addPart('dust', a.x1, a.y1, a.h1, { max: 0.6, size: 6 });
        if (a.fire && Math.random() < 0.3) addPart('fire', a.x1, a.y1, a.h1, { max: 1.2 + Math.random(), size: 6, vh: 8 });
        else if (Math.random() < 0.35) { dctx.strokeStyle = 'rgba(60,44,28,.6)'; dctx.lineWidth = 0.5; dctx.beginPath(); dctx.moveTo(a.x1, a.y1); dctx.lineTo(a.x1 + 1, a.y1 - 2.5); dctx.stroke(); }
        arrows.splice(i, 1);
      }
    }
    // stones
    for (let i = stones.length - 1; i >= 0; i--) {
      const st = stones[i];
      st.t += sdt / st.T;
      if (st.t >= 1) {
        stones.splice(i, 1);
        shake = Math.max(shake, st.hit ? 6 : 3);
        sfx('sword');
        for (let k = 0; k < 18 * PART; k++) addPart(k % 2 ? 'dust' : 'debris', st.x1 + (Math.random() - 0.5) * 20, st.y1, st.h1 + Math.random() * 10, { vx: (Math.random() - 0.5) * 90, vy: Math.random() * 40, vh: 20 + Math.random() * 70, max: 1 + Math.random(), size: k % 2 ? 24 : 2.5, col: [130, 122, 108] });
        if (!st.hit) { dctx.fillStyle = 'rgba(40,30,20,.45)'; dctx.beginPath(); dctx.ellipse(st.x1, st.y1, 8, 4, 0, 0, 7); dctx.fill(); }
        else engines.wallScars = (engines.wallScars || []).concat([[st.x1, st.h1]]).slice(-40);
        hotSpot(st.x1, st.y1, 1.2, 1);
      }
    }
    // particles
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life += sdt;
      if (p.life >= p.max) { parts.splice(i, 1); continue; }
      p.x += p.vx * sdt; p.y += p.vy * sdt; p.h += p.vh * sdt;
      if (p.type === 'debris' || p.type === 'spark') { p.vh -= 160 * sdt; if (p.h < 0) { p.h = 0; p.vh *= -0.25; p.vx *= 0.5; p.vy *= 0.5; } }
      if (p.type === 'fire') { p.vh = 10; if (Math.random() < 0.1) addPart('smoke', p.x, p.y, p.h + 6, { vh: 14, vx: 6, max: 2.2, size: 12 }); }
      if (p.type === 'smoke') p.vx += 2 * sdt;
    }
    // engines
    if (siege) {
      for (const L of engines.ladders) { L.up += (L.goal - L.up) * Math.min(1, sdt * 1.6); if (L.burn > 0) { L.burn -= sdt * 0.4; if (Math.random() < 0.4 * PART) addPart('fire', L.x, WALL_Y + 4, WALL_H * L.up * Math.random(), { max: 0.8, size: 6, vh: 10 }); if (L.burn <= 0) L.gone = true; } }
      for (const T of engines.towers) {
        T.p += clamp(T.goal - T.p, -sdt * 0.12, sdt * 0.18);
        if (T.burn > 0) { T.burn -= sdt * 0.25; if (Math.random() < 0.9 * PART) addPart('fire', T.x + (Math.random() - 0.5) * 24, lerp(720, WALL_Y + 30, T.p), Math.random() * 70, { max: 1, size: 9, vh: 16 }); if (T.burn <= 0) T.gone = true; }
      }
      engines.ramY += clamp(engines.ramGoal - engines.ramY, -sdt * 60, sdt * 60);
      engines.ramSwing = Math.max(0, engines.ramSwing - sdt * 2.5);
      if (engines.ramBurn > 0) { engines.ramBurn -= sdt * 0.3; if (Math.random() < 0.8 * PART) addPart('fire', GATE_X + (Math.random() - 0.5) * 24, engines.ramY, Math.random() * 18, { max: 1, size: 8, vh: 12 }); }
      for (const tr of engines.trebs) { tr.arm = Math.max(0, tr.arm - sdt * 0.6); if (tr.fire > 0) { tr.fire -= sdt * 0.25; if (Math.random() < 0.7 * PART) addPart('fire', tr.x + (Math.random() - 0.5) * 30, tr.y, Math.random() * 40, { max: 1, size: 9, vh: 14 }); if (tr.fire <= 0) tr.gone = true; } }
      if (!engines.gateBroken && state !== 'play') engines.gateOpen = Math.max(0, engines.gateOpen - sdt * 0.5);
    }
    // duels
    for (let i = duels.length - 1; i >= 0; i--) { const d = duels[i]; d.t += sdt; if (d.t > d.T) duels.splice(i, 1); else if (Math.random() < 0.4 * PART) addPart('spark', d.x + (Math.random() - 0.5) * 6, d.y, 9, { vx: (Math.random() - 0.5) * 60, vh: 40, max: 0.3 }); }
    // hot spots
    for (let i = hot.length - 1; i >= 0; i--) { hot[i].t -= sdt; if (hot[i].t <= 0) hot.splice(i, 1); }
    // intro settles into plan
    if (state === 'intro') { introT += dt; if (introT > 2.2) { state = 'plan'; buildCards(); setControls(true); } }
    updateCamera(dt);
    shake = Math.max(0, shake - dt * 14);
  }
  let introT = 0;
  let topAcc = 0;
  function refreshTopThrottled(dt) { topAcc += dt; if (topAcc > 0.12) { topAcc = 0; refreshTop(); } }

  function updateCamera(dt) {
    let tx = FW / 2, ty = FH / 2 + 10, tz = fitZ;
    if (siege) ty = FH / 2 - 20;
    if (hot.length && state === 'play') {
      let sx = 0, sy = 0, sw = 0;
      for (const h of hot) { const w = h.w * Math.min(1, h.t); sx += h.x * w; sy += h.y * w; sw += w; }
      if (sw > 0) { tx = lerp(tx, sx / sw, 0.55); ty = lerp(ty, sy / sw, 0.55); tz = fitZ * (duels.length ? 1.45 : 1.22); }
    } else {
      tx += Math.sin(timeAcc * 0.11) * 30; ty += Math.cos(timeAcc * 0.08) * 12;
      tz = fitZ * (1.02 + Math.sin(timeAcc * 0.07) * 0.02);
    }
    const planning = state === 'plan';
    const frame = fieldFrame(vstacks, cw, ch, K, planning ? space : null);
    if (frame && (state === 'plan' || state === 'intro' || state === 'play')) {
      const focus = state === 'play' && !reduced ? (duels.length ? .58 : .24) : 0;
      tx = lerp(frame.x, tx, focus);
      ty = lerp(frame.y, ty, focus);
      tz = planning ? frame.z : Math.max(fitZ, Math.min(siege ? fitZ * 1.5 : 3.6, frame.z)) * (1 + focus * .35);
    }
    const visibleH = planning ? Math.max(100, space.bottom - space.top) : ch;
    tz = Math.max(tz, cw / GW, visibleH / (GH * K));
    const k = reduced ? 1 : 1 - Math.exp(-dt * (planning ? 5 : state === 'intro' ? 2.1 : 1.7));
    cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k; cam.z += (tz - cam.z) * k;
    // keep the ground in view
    const halfW = cw / 2 / cam.z;
    cam.x = halfW * 2 > GW ? FW / 2 : clamp(cam.x, GX0 + halfW, GX0 + GW - halfW);
    const upper = GY0 + (ch * .53 - (planning ? space.top : 0)) / (K * cam.z);
    const lower = GY0 + GH - ((planning ? space.bottom : ch) - ch * .53) / (K * cam.z);
    cam.y = clamp(cam.y, upper, lower);
  }

  // ---------------- rendering
  function drawSky() {
    const [, syTop] = proj(0, GY0 + 40);
    const hy = Math.max(0, syTop);
    const gr = ctx.createLinearGradient(0, 0, 0, Math.max(hy + 1, ch * 0.2));
    gr.addColorStop(0, rgbStr(light.top)); gr.addColorStop(1, rgbStr(light.hor));
    ctx.fillStyle = gr; ctx.fillRect(0, 0, cw, ch);
    if (hy > 2) {
      // distant ridges
      const r = new RNG(hash(seed, 0xd15));
      for (let layer = 0; layer < 2; layer++) {
        ctx.fillStyle = rgbStr(mixRgb(light.hor, [40, 44, 46], 0.25 + layer * 0.2), 0.9);
        ctx.beginPath(); ctx.moveTo(0, hy + 2);
        const step = 40;
        let y = hy - 10 - layer * 6;
        for (let x = 0; x <= cw + step; x += step) { y = clamp(y + r.float(-8, 8), hy - 34 + layer * 12, hy - 4); ctx.lineTo(x - (cam.x * 0.05 * (layer + 1)) % step, y); }
        ctx.lineTo(cw, hy + 2); ctx.closePath(); ctx.fill();
      }
      if (light.night > 0.5) { // moon and stars
        ctx.fillStyle = 'rgba(240,236,220,.9)'; ctx.beginPath(); ctx.arc(cw * 0.78, hy * 0.35, 9, 0, 7); ctx.fill();
        const r2 = new RNG(hash(seed, 0x57a));
        ctx.fillStyle = 'rgba(255,250,230,.7)';
        for (let i = 0; i < 60; i++) ctx.fillRect(r2.next() * cw, r2.next() * hy * 0.9, 1, 1);
      }
    }
  }
  function drawGround(gpu) {
    const z = cam.z * dpr, sx = (Math.random() - 0.5) * shake * (reduced ? 0 : 1), sy = (Math.random() - 0.5) * shake * (reduced ? 0 : 1);
    ctx.setTransform(z, 0, 0, z * K, dpr * (cw / 2 - cam.x * cam.z + sx), dpr * (ch * 0.53 - cam.y * cam.z * K + sy));
    ctx.imageSmoothingEnabled = true;
    if (!gpu) ctx.drawImage(ground, GX0, GY0, GW, GH);
    ctx.drawImage(decal, GX0, GY0, GW, GH);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // haze where field meets sky
    const [, syTop] = proj(0, GY0);
    const [, syBase] = proj(0, GY0 + GH);
    if (syTop + 170 * cam.z > 0) {
      const hz = ctx.createLinearGradient(0, syTop, 0, syTop + 170 * cam.z);
      hz.addColorStop(0, rgbStr(light.hor));
      hz.addColorStop(.23, rgbStr(light.hor, battle.weather === 'fog' ? .85 : .5));
      hz.addColorStop(1, rgbStr(light.hor, 0));
      ctx.fillStyle = hz; ctx.fillRect(0, syTop - 2, cw, 170 * cam.z + 4);
    }
    if (syBase < ch + 90) {
      const fade = ctx.createLinearGradient(0, syBase - 90, 0, syBase);
      fade.addColorStop(0, 'rgba(21,19,15,0)'); fade.addColorStop(1, '#15130f');
      ctx.fillStyle = fade; ctx.fillRect(0, syBase - 90, cw, ch - syBase + 90);
    }
  }

  // drawables: {y, draw()}
  function drawSprite(s) {
    const v = s.v, a = atlases[v.side][v.cls];
    const moving = s.mv > 4 || v.engaged > 0;
    const fr = moving ? (Math.floor(timeAcc * (v.mounted ? 9 : 6) + s.ph) & 1) : 0;
    const img = a.frames[(s.flip ? 2 : 0) + fr];
    const [px, py] = proj(s.x, s.y, s.h + (s.hj || 0));
    const z = cam.z, w = a.w * z * 0.89, h = a.h * z * 0.89;
    if (px < -40 || px > cw + 40 || py < -40 || py > ch + 60) return;
    // shadow
    const sl = light.shadowLen;
    if (s.h < 2 && s.st === 0) {
      ctx.save(); ctx.translate(px, py - z);
      ctx.transform(1, 0, -light.sunX * (sl + .48) * .58, -.38, 0, 0);
      ctx.globalAlpha = .34; ctx.drawImage(a.silhouette, -w / 2, -h, w, h);
      ctx.restore();
    }
    if (s.h < 2) ctx.drawImage(SPR.shadow, px - w * 0.36 + light.sunX * sl * z * 1.5, py - h * 0.07, w * 0.72, h * 0.18);
    let alpha = v.routing ? clamp(s.fade, 0, 1) : 1;
    if (s.st === 1) alpha = 1 - s.ft * 0.4;
    if (alpha < 1) ctx.globalAlpha = Math.max(0, alpha);
    if (s.st === 1) {
      ctx.save(); ctx.translate(px, py); ctx.rotate((s.flip ? -1 : 1) * s.ft * 1.45); ctx.drawImage(img, -w / 2, -h, w, h); ctx.restore();
    } else ctx.drawImage(img, px - w / 2, py - h + 0.5, w, h);
    if (alpha < 1) ctx.globalAlpha = 1;
  }
  function drawBanner(v) {
    if (v.gone) return;
    const bearer = standardBearer(v);
    if (!bearer) return;
    const [px, py] = proj(bearer.x, bearer.y, bearer.h + (bearer.hj || 0) + 3);
    const z = cam.z;
    const pole = (v.mounted ? 38 : 34) * z;
    ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = Math.max(1, 1.1 * z);
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, py - pole); ctx.stroke();
    const img = banners[v.side];
    const fw = 17 * z, fh = 22 * z, strips = 10;
    const t = (reduced ? 0 : timeAcc) * (v.moving > 10 ? 6 : 3) + hashStr(v.key) % 10;
    const fall = v.routing ? 0.6 : 0;
    for (let i = 0; i < strips; i++) {
      const sxs = img.width / strips, off = Math.sin(t + i * 0.8) * 1.4 * z * (i / strips), dw = fw / strips;
      ctx.drawImage(img, i * sxs, 0, sxs + 0.5, img.height, px + i * dw, py - pole + off + fall * i * 3 * z, dw + 0.6, fh);
    }
    ctx.fillStyle = '#c9a552'; ctx.beginPath(); ctx.arc(px, py - pole - 1, 1.3 * z, 0, 7); ctx.fill();
  }
  function drawTree(o, gpu) {
    const [px, py] = proj(o.x, o.y, gpu ? relief.elevation(o.x, o.y) : 0);
    const z = cam.z * o.s, w = o.img.uw * z * 0.9, h = o.img.uh * z * 0.9;
    if (px < -w || px > cw + w || py < -10 || py > ch + h) return;
    ctx.drawImage(SPR.shadow, px - w * 0.45 + light.sunX * light.shadowLen * 6 * z, py - h * 0.08, w * 0.9, h * 0.2);
    if (light.night < .5) {
      ctx.save(); ctx.translate(px, py);
      ctx.transform(1, .06, -light.sunX * (.48 + light.shadowLen * .6), -.46, 0, 0);
      ctx.globalAlpha = .36;
      ctx.drawImage(o.img.shade, -w / 2, -h, w, h); ctx.restore();
    }
    const sway = reduced ? 0 : Math.sin(timeAcc * 0.9 + o.sway) * 0.6 * z * (battle.weather === 'rain' ? 2 : 1);
    ctx.save(); ctx.translate(px, py); ctx.transform(1, 0, sway * 0.02, 1, 0, 0); ctx.drawImage(o.img, -w / 2, -h, w, h); ctx.restore();
  }
  function drawHouse(o) {
    const z = cam.z;
    const [x, y] = proj(o.x, o.y);
    ctx.drawImage(SPR.shadow, x - o.w*z, y - o.d*z*.5, o.w*z*2, o.d*z);
    ctx.drawImage(o.img, x - (o.w/2+12)*z, y - 70*z, o.img.width*z/3, o.img.height*z/3);
  }
  function drawWall() {
    const z = cam.z;
    const [xL, yb] = proj(GX0, WALL_Y);
    const [xR] = proj(GX0 + GW, WALL_Y);
    const hpx = WALL_H * z, top = yb - hpx, walk = 16 * z * K;
    const sg = battle.siege;
    const dmg = 1 - (state === 'play' ? lerp(sg.wallHp0, sg.wallHp, clamp(phaseT, 0, 1)) : sg.wallHp);
    // walkway top
    ctx.fillStyle = rgbStr(shade(hexRgb(stoneColor), -0.05)); ctx.fillRect(xL, top - walk, xR - xL, walk);
    // face (tiled texture)
    const tileW = 240 * z;
    for (let x = xL - ((xL % tileW) + tileW) % tileW; x < xR; x += tileW) ctx.drawImage(wallFace, x, top, tileW + 1, hpx);
    // crenellations
    ctx.fillStyle = rgbStr(shade(hexRgb(stoneColor), -0.08));
    const mer = 12 * z;
    const r = new RNG(hash(seed, 0xc4e));
    for (let x = xL; x < xR; x += mer) {
      if (r.next() < dmg * 0.6) continue;
      ctx.fillRect(x, top - 7 * z, mer * 0.55, 7 * z);
    }
    // scars
    ctx.fillStyle = 'rgba(30,24,18,.45)';
    for (const [sx, sh] of (engines.wallScars || [])) { const [px, py] = proj(sx, WALL_Y, sh); ctx.beginPath(); ctx.ellipse(px, py, 7 * z, 4 * z, 0, 0, 7); ctx.fill(); }
    // cracks proportional to damage
    ctx.strokeStyle = 'rgba(25,20,14,.6)'; ctx.lineWidth = Math.max(1, z * 0.8);
    const r2 = new RNG(hash(seed, 0xcc));
    for (let i = 0; i < Math.floor(dmg * 26); i++) {
      const wxp = r2.float(80, FW - 80); const [px, py] = proj(wxp, WALL_Y, r2.float(5, WALL_H - 5));
      ctx.beginPath(); ctx.moveTo(px, py); let qx = px, qy = py;
      for (let j = 0; j < 4; j++) { qx += r2.float(-5, 5) * z; qy += r2.float(2, 6) * z; ctx.lineTo(qx, qy); }
      ctx.stroke();
    }
    // breaches
    for (const bx of engines.wallDamage) {
      const [px] = proj(bx, WALL_Y);
      ctx.save(); ctx.beginPath(); ctx.moveTo(px - 26 * z, top - 8 * z); ctx.lineTo(px - 14 * z, yb - hpx * 0.2); ctx.lineTo(px + 16 * z, yb - hpx * 0.25); ctx.lineTo(px + 28 * z, top - 8 * z); ctx.closePath();
      ctx.fillStyle = 'rgba(40,34,26,.92)'; ctx.fill(); ctx.restore();
      ctx.fillStyle = rgbStr(shade(hexRgb(stoneColor), -0.2));
      for (let i = 0; i < 14; i++) { const rx = px + (hash01(i, 1, bx) - 0.5) * 60 * z, ry = yb + hash01(i, 2, bx) * 10 * z; ctx.beginPath(); ctx.ellipse(rx, ry, (2 + hash01(i, 3) * 4) * z, (1.5 + hash01(i, 4) * 2) * z, 0, 0, 7); ctx.fill(); }
    }
    // towers along the wall
    for (let tx = GX0 + 140; tx < GX0 + GW; tx += 300) {
      if (Math.abs(tx - GATE_X) < 120) continue;
      drawWallTower(tx, 34);
    }
    // gatehouse
    drawWallTower(GATE_X - 44, 40); drawWallTower(GATE_X + 44, 40);
    const [gx, gy] = proj(GATE_X, WALL_Y);
    const gw = 40 * z, gh = 34 * z;
    ctx.fillStyle = '#17120c';
    ctx.beginPath(); ctx.moveTo(gx - gw / 2, gy); ctx.lineTo(gx - gw / 2, gy - gh * 0.62); ctx.quadraticCurveTo(gx, gy - gh * 1.2, gx + gw / 2, gy - gh * 0.62); ctx.lineTo(gx + gw / 2, gy); ctx.fill();
    const open = engines.gateOpen;
    const shakeG = engines.ramSwing > 0.6 ? Math.sin(timeAcc * 60) * 1.2 * z : 0;
    if (!engines.gateBroken) {
      const leaf = gw / 2 * (1 - open * 0.85);
      ctx.fillStyle = '#5a3c22';
      ctx.fillRect(gx - gw / 2 + shakeG, gy - gh * 0.78, leaf, gh * 0.78);
      ctx.fillRect(gx + gw / 2 - leaf + shakeG, gy - gh * 0.78, leaf, gh * 0.78);
      ctx.strokeStyle = '#2c1d10'; ctx.lineWidth = Math.max(1, z);
      for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(gx - gw / 2 + shakeG, gy - gh * 0.78 * i / 5); ctx.lineTo(gx - gw / 2 + leaf + shakeG, gy - gh * 0.78 * i / 5); ctx.moveTo(gx + gw / 2 - leaf + shakeG, gy - gh * 0.78 * i / 5); ctx.lineTo(gx + gw / 2 + shakeG, gy - gh * 0.78 * i / 5); ctx.stroke(); }
      // damage marks on the gate
      const gd = 1 - engines.gateHp;
      ctx.strokeStyle = 'rgba(220,190,140,.5)';
      for (let i = 0; i < gd * 10; i++) { const ox = (hash01(i, 5) - 0.5) * gw * 0.8, oy = hash01(i, 6) * gh * 0.7; ctx.beginPath(); ctx.moveTo(gx + ox, gy - oy); ctx.lineTo(gx + ox + 3 * z, gy - oy - 4 * z); ctx.stroke(); }
    } else {
      ctx.fillStyle = '#4a321c';
      ctx.save(); ctx.translate(gx - gw / 2, gy); ctx.rotate(-1.2); ctx.fillRect(0, -3 * z, gw * 0.45, 4 * z); ctx.restore();
      ctx.save(); ctx.translate(gx + gw / 2, gy); ctx.rotate(-1.9); ctx.fillRect(0, -3 * z, gw * 0.45, 4 * z); ctx.restore();
    }
  }
  function drawWallTower(x, w) {
    const z = cam.z;
    const [px, py] = proj(x, WALL_Y + 6);
    const hpx = (WALL_H + 24) * z, wpx = w * z;
    ctx.drawImage(towerFace, px - wpx / 2, py - hpx, wpx, hpx);
    ctx.fillStyle = rgbStr(shade(hexRgb(stoneColor), -0.02));
    ctx.fillRect(px - wpx / 2 - 2 * z, py - hpx - 10 * z * K, wpx + 4 * z, 10 * z * K);
    for (let i = 0; i < 4; i++) ctx.fillRect(px - wpx / 2 - 2 * z + i * (wpx + 4 * z) / 3.6, py - hpx - 10 * z * K - 6 * z, (wpx + 4 * z) / 7, 6 * z);
    ctx.fillStyle = '#16110b'; ctx.fillRect(px - 1.5 * z, py - hpx * 0.7, 3 * z, 8 * z);
    if (light.night > 0.3) ctx.drawImage(SPR.glow, px - 10 * z, py - hpx * 0.7 - 6 * z, 20 * z, 20 * z);
  }
  function drawLadder(L) {
    if (L.gone && L.burn <= 0) return;
    const z = cam.z;
    const [bx, by] = proj(L.x, WALL_Y + 22);
    const [tx, ty] = proj(L.x, WALL_Y + 2, WALL_H * L.up + 2);
    if (L.up < 0.05) {
      const [lx, ly] = proj(L.x, WALL_Y + 90);
      ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = Math.max(1, 1.2 * z);
      ctx.beginPath(); ctx.moveTo(lx - 12 * z, ly); ctx.lineTo(lx + 12 * z, ly - 2 * z); ctx.moveTo(lx - 12 * z, ly + 3 * z); ctx.lineTo(lx + 12 * z, ly + 1 * z); ctx.stroke();
      return;
    }
    ctx.strokeStyle = L.burn > 0 ? '#2a1a0e' : '#7a5530'; ctx.lineWidth = Math.max(1, 1.1 * z);
    const o = 3 * z;
    ctx.beginPath(); ctx.moveTo(bx - o, by); ctx.lineTo(tx - o, ty); ctx.moveTo(bx + o, by); ctx.lineTo(tx + o, ty);
    for (let i = 1; i < 8; i++) { const f = i / 8; ctx.moveTo(lerp(bx, tx, f) - o, lerp(by, ty, f)); ctx.lineTo(lerp(bx, tx, f) + o, lerp(by, ty, f)); }
    ctx.stroke();
  }
  function drawTower(T) {
    if (T.gone) return;
    const z = cam.z;
    const y = lerp(720, WALL_Y + 30, clamp(T.p, 0, 1));
    const [px, py] = proj(T.x, y);
    const w = 30 * z, h = 78 * z;
    ctx.drawImage(SPR.shadow, px - w * 0.8, py - 6 * z, w * 1.6, 12 * z);
    const wob = Math.sin(timeAcc * 3 + T.x) * 0.5 * z * (T.goal > T.p ? 1 : 0);
    ctx.save(); ctx.translate(px + wob, py);
    ctx.fillStyle = '#5c4026'; ctx.fillRect(-w / 2, -h, w, h);
    ctx.fillStyle = '#7c5a36'; for (let i = 0; i < 9; i++) ctx.fillRect(-w / 2, -h + i * h / 9, w, h / 18);
    ctx.fillStyle = 'rgba(120,98,70,.9)'; ctx.fillRect(-w / 2 - 2 * z, -h * 0.75, w + 4 * z, h * 0.5); // wet hides
    ctx.strokeStyle = 'rgba(60,44,28,.6)'; ctx.lineWidth = Math.max(1, z * 0.6);
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(-w / 2 - 2 * z, -h * 0.75 + i * h * 0.1); ctx.lineTo(w / 2 + 2 * z, -h * 0.72 + i * h * 0.1); ctx.stroke(); }
    ctx.fillStyle = '#3a2816'; ctx.fillRect(-w / 2 - 3 * z, -h - 5 * z, w + 6 * z, 6 * z);
    ctx.fillStyle = '#2a1c10'; for (const wx2 of [-w / 2 + 3 * z, w / 2 - 3 * z]) { ctx.beginPath(); ctx.arc(wx2, -2 * z, 4 * z, 0, 7); ctx.fill(); }
    if (T.p >= 0.99) { ctx.fillStyle = '#6a4a2a'; ctx.fillRect(-w / 2, -h - 1 * z, w, 3 * z); }
    ctx.restore();
  }
  function drawRam() {
    if (!engines.hasRam && engines.ramBurn <= 0) return;
    const z = cam.z;
    const [px, py] = proj(GATE_X, engines.ramY);
    const w = 22 * z, l = 46 * z * K + 10 * z;
    ctx.drawImage(SPR.shadow, px - w, py - 4 * z, w * 2, 10 * z);
    ctx.fillStyle = engines.ramBurn > 0 ? '#2a1a10' : '#5a3e24';
    ctx.beginPath(); ctx.moveTo(px - w / 2, py); ctx.lineTo(px - w / 2, py - l * 0.6); ctx.lineTo(px, py - l * 0.85); ctx.lineTo(px + w / 2, py - l * 0.6); ctx.lineTo(px + w / 2, py); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#2c1d10'; ctx.lineWidth = Math.max(1, z * 0.7);
    for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(px - w / 2, py - l * 0.6 * i / 5); ctx.lineTo(px + w / 2, py - l * 0.6 * i / 5); ctx.stroke(); }
    const sw = Math.sin(engines.ramSwing * Math.PI) * 6 * z;
    ctx.fillStyle = '#3a2a1a'; ctx.fillRect(px - 3 * z, py - l * 0.55 - 10 * z - sw, 6 * z, 12 * z);
    ctx.fillStyle = '#8a8f92'; ctx.fillRect(px - 3.5 * z, py - l * 0.55 - 12 * z - sw, 7 * z, 3 * z);
  }
  function drawTreb(tr) {
    if (tr.gone) return;
    const z = cam.z;
    const [px, py] = proj(tr.x, tr.y);
    ctx.drawImage(SPR.shadow, px - 26 * z, py - 5 * z, 52 * z, 12 * z);
    ctx.strokeStyle = '#5c4028'; ctx.lineWidth = Math.max(1, 2.2 * z); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(px - 16 * z, py); ctx.lineTo(px, py - 30 * z); ctx.lineTo(px + 16 * z, py); ctx.moveTo(px - 20 * z, py); ctx.lineTo(px + 20 * z, py); ctx.stroke();
    // arm swings forward when fired
    const ang = tr.arm > 0 ? lerp(1.9, -1.2, clamp((1 - tr.arm) * 3, 0, 1)) : 1.9;
    const ax = px, ay = py - 30 * z;
    const L1 = 34 * z, L2 = 10 * z;
    ctx.strokeStyle = '#6e4c2e'; ctx.lineWidth = Math.max(1, 1.8 * z);
    ctx.beginPath(); ctx.moveTo(ax - Math.cos(ang) * L2, ay + Math.sin(ang) * L2); ctx.lineTo(ax + Math.cos(ang) * L1, ay - Math.sin(ang) * L1); ctx.stroke();
    ctx.fillStyle = '#3c3a36'; ctx.fillRect(ax - Math.cos(ang) * L2 - 5 * z, ay + Math.sin(ang) * L2, 10 * z, 8 * z);
  }
  function drawArrow(a) {
    if (a.t < 0) return;
    const p = t => {
      const x = lerp(a.x0, a.x1, t), y = lerp(a.y0, a.y1, t), h = lerp(a.h0, a.h1, t) + 4 * a.apex * t * (1 - t);
      return proj(x, y, h);
    };
    const [x1, y1] = p(a.t), [x0, y0] = p(Math.max(0, a.t - 0.05));
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
    const len = (a.bolt ? 4 : 6) * cam.z;
    ctx.strokeStyle = a.fire ? 'rgba(255,170,70,.35)' : 'rgba(40,30,20,.25)'; ctx.lineWidth = 1;
    const [tx0, ty0] = p(Math.max(0, a.t - 0.12));
    ctx.beginPath(); ctx.moveTo(tx0, ty0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = a.fire ? '#ffb14a' : '#2a2016'; ctx.lineWidth = Math.max(0.8, cam.z * 0.6);
    ctx.beginPath(); ctx.moveTo(x1 - dx / L * len, y1 - dy / L * len); ctx.lineTo(x1, y1); ctx.stroke();
    if (a.fire) { ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(SPR.glow, x1 - 5 * cam.z, y1 - 5 * cam.z, 10 * cam.z, 10 * cam.z); ctx.globalCompositeOperation = 'source-over'; }
  }
  function drawStone(st) {
    const t = st.t;
    const x = lerp(st.x0, st.x1, t), y = lerp(st.y0, st.y1, t), h = lerp(st.h0, st.h1, t) + 4 * 260 * t * (1 - t);
    const [sx, sy] = proj(x, y), [px, py] = proj(x, y, h);
    ctx.drawImage(SPR.shadow, sx - 6 * cam.z, sy - 2 * cam.z, 12 * cam.z, 5 * cam.z);
    ctx.fillStyle = '#4a4640'; ctx.beginPath(); ctx.arc(px, py, 3.2 * cam.z, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,250,236,.3)'; ctx.beginPath(); ctx.arc(px - cam.z, py - cam.z, 1.2 * cam.z, 0, 7); ctx.fill();
  }
  function drawParts(additive) {
    for (const p of parts) {
      const isAdd = p.type === 'spark' || p.type === 'fire';
      if (isAdd !== additive) continue;
      const f = p.life / p.max;
      const [px, py] = proj(p.x, p.y, p.h);
      const z = cam.z;
      if (p.type === 'dust' || p.type === 'smoke') {
        const s = p.size * z * (0.5 + f * p.grow);
        ctx.globalAlpha = (1 - f) * (p.type === 'smoke' ? 0.6 : 0.5);
        ctx.drawImage(p.type === 'smoke' ? SPR.smoke : SPR.dust, px - s / 2, py - s / 2, s, s * 0.7);
      } else if (p.type === 'spark') {
        ctx.globalAlpha = 1 - f;
        ctx.strokeStyle = '#ffe2a0'; ctx.lineWidth = Math.max(0.6, z * 0.5);
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - p.vx * 0.02 * z, py + p.vh * 0.02 * z); ctx.stroke();
      } else if (p.type === 'fire') {
        const s = p.size * z * (1.2 - f * 0.6);
        ctx.globalAlpha = (1 - f) * 0.9;
        ctx.drawImage(SPR.glow, px - s / 2, py - s, s, s * 1.3);
      } else if (p.type === 'debris') {
        ctx.globalAlpha = 1 - f * 0.5;
        ctx.fillStyle = rgbStr(p.col || [120, 110, 96]);
        ctx.fillRect(px - p.size * z / 2, py - p.size * z / 2, p.size * z, p.size * z);
      }
    }
    ctx.globalAlpha = 1;
  }
  function drawDuels() {
    for (const d of duels) {
      const z = cam.z, f = d.t / d.T;
      const [px, py] = proj(d.x, d.y);
      const a = Math.min(1, d.t * 3) * Math.min(1, (d.T - d.t) * 2);
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#e0bd6a'; ctx.lineWidth = Math.max(1, 1.4 * z);
      ctx.beginPath(); ctx.ellipse(px, py, 22 * z, 22 * z * K, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([3 * z, 3 * z]); ctx.beginPath(); ctx.ellipse(px, py, 28 * z, 28 * z * K, timeAcc, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      // two champions trading blows
      for (const [side, sx] of [['attacker', -1], ['defender', 1]]) {
        const img = atlases[side].inf.frames[(sx > 0 ? 2 : 0) + ((Math.floor(d.t * 8) + (sx > 0 ? 1 : 0)) & 1)];
        const lunge = Math.max(0, Math.sin(d.t * 9 + (sx > 0 ? Math.PI : 0))) * 3 * z;
        const fallen = f > 0.8 && d.winner !== side;
        const w = 16 * z, h = 21 * z;
        ctx.save(); ctx.translate(px + sx * (7 * z - lunge), py);
        if (fallen) ctx.rotate(sx * (f - 0.8) * 7);
        ctx.drawImage(img, -w / 2, -h, w, h);
        ctx.restore();
      }
      ctx.font = `${Math.round(11 * Math.min(1.4, z))}px "Sancak Display", Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(21,19,15,.7)';
      const label = `${d.a.name}  ⚔  ${d.d.name}`;
      const tw = ctx.measureText(label).width + 12;
      ctx.fillRect(px - tw / 2, py - 46 * z - 12, tw, 16);
      ctx.fillStyle = '#e9dfc6'; ctx.fillText(label, px, py - 46 * z);
      ctx.globalAlpha = 1;
    }
  }
  function drawWeather(dt) {
    if (!wx.length) return;
    if (battle.weather === 'rain') {
      ctx.strokeStyle = 'rgba(200,210,220,.35)'; ctx.lineWidth = 1; ctx.beginPath();
      for (const p of wx) {
        p.y += dt * (1.6 + p.z) * 0.9; p.x += dt * 0.12;
        if (p.y > 1) { p.y -= 1; p.x = (p.x + 0.37) % 1; }
        if (p.x > 1) p.x -= 1;
        const x = p.x * cw, y = p.y * ch, l = 12 * p.z;
        ctx.moveTo(x, y); ctx.lineTo(x - l * 0.25, y - l);
      }
      ctx.stroke();
    } else if (battle.weather === 'snow') {
      ctx.fillStyle = 'rgba(250,252,255,.85)';
      for (const p of wx) {
        p.y += dt * 0.06 * (0.5 + p.z); p.x += Math.sin(timeAcc + p.s) * dt * 0.02;
        if (p.y > 1) p.y -= 1;
        if (p.x > 1) p.x -= 1; if (p.x < 0) p.x += 1;
        ctx.beginPath(); ctx.arc(p.x * cw, p.y * ch, 1 + p.z * 1.6, 0, 7); ctx.fill();
      }
    } else if (battle.weather === 'fog') {
      for (const p of wx) {
        p.x += dt * 0.008 * p.z; if (p.x > 1.3) p.x -= 1.6;
        const s = (0.35 + p.z * 0.4) * cw;
        ctx.globalAlpha = 0.7;
        ctx.drawImage(SPR.fog, p.x * cw - s / 2, p.y * ch - s * 0.2, s, s * 0.4);
      }
      ctx.globalAlpha = 1;
    }
  }

  const drawList = [];
  function render(dt) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const gpu = relief?.draw(cam, K, cw, ch, dpr, reduced ? 0 : timeAcc);
    if (gpu) {
      ctx.clearRect(0, 0, cw, ch);
      const horizon = proj(0, GY0)[1];
      if (horizon > 0) {
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, cw, horizon); ctx.clip();
        drawSky(); ctx.restore();
      }
    } else drawSky();
    drawGround(gpu);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // depth-sorted world objects
    drawList.length = 0;
    for (const s of sprites) if (s.st === 0 || s.st === 1 || s.st === 3) drawList.push({ y: s.y + (s.h > WALL_H * 0.4 ? 22 : 0), f: 0, o: s });
    for (const o of scenery) drawList.push({ y: o.y, f: o.kind === 'tree' ? 1 : 2, o });
    if (siege) {
      drawList.push({ y: WALL_Y + 0.5, f: 3, o: null });
      for (const L of engines.ladders) drawList.push({ y: WALL_Y + 1, f: 4, o: L });
      for (const T of engines.towers) drawList.push({ y: lerp(720, WALL_Y + 30, clamp(T.p, 0, 1)) + 1, f: 5, o: T });
      drawList.push({ y: engines.ramY + 1, f: 6, o: null });
      for (const tr of engines.trebs) drawList.push({ y: tr.y, f: 7, o: tr });
    }
    drawList.sort((a, b) => a.y - b.y);
    for (const d of drawList) {
      switch (d.f) {
        case 0: drawSprite(d.o); break;
        case 1: drawTree(d.o, gpu); break;
        case 2: drawHouse(d.o); break;
        case 3: drawWall(); break;
        case 4: drawLadder(d.o); break;
        case 5: drawTower(d.o); break;
        case 6: drawRam(); break;
        case 7: drawTreb(d.o); break;
      }
    }
    for (const v of standards) drawBanner(v);
    for (const st of stones) drawStone(st);
    drawParts(false);
    for (const a of arrows) drawArrow(a);
    // light & tint
    if (light.tintA > 0) {
      ctx.globalCompositeOperation = gpu ? 'source-atop' : 'multiply';
      ctx.globalAlpha = light.tintA * (gpu ? .57 : 1); ctx.fillStyle = rgbStr(light.tint); ctx.fillRect(0, 0, cw, ch);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalCompositeOperation = 'lighter';
    drawParts(true);
    if (light.night > 0.3) { // torches at each side's command post
      for (const k of SIDES) {
        const list = vstacks.filter(v => v.side === k && !v.gone);
        if (!list.length) continue;
        const cx = list.reduce((a, v) => a + v.ax, 0) / list.length, cy = list.reduce((a, v) => a + v.ay, 0) / list.length - list[0].dir * 40;
        const [px, py] = proj(cx, cy, 14);
        const fl = 0.85 + Math.sin(timeAcc * 13) * 0.08 + Math.sin(timeAcc * 7.3) * 0.07;
        const s = 90 * cam.z * fl;
        ctx.globalAlpha = 0.35 * light.night; ctx.drawImage(SPR.glow, px - s / 2, py - s / 2, s, s); ctx.globalAlpha = 1;
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    drawDuels();
    drawWeather(dt);
    if (battle.weather === 'fog') { ctx.fillStyle = 'rgba(210,212,206,.18)'; ctx.fillRect(0, 0, cw, ch); }
  }

  // ---------------- loop & sizing
  function resize() {
    const r = root.getBoundingClientRect();
    cw = Math.max(320, r.width || window.innerWidth || 800); ch = Math.max(240, r.height || window.innerHeight || 600);
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
    const visH = ch * 0.62;
    fitZ = Math.min(cw / (FW * 0.92), visH / ((FH - 120) * K));
    fitZ = clamp(fitZ, 0.35, 2.4);
    measurePlates();
    if (!cam.init) { cam.z = Math.max(fitZ * 0.85, cw / GW, ch / (GH * K)); cam.init = true; }
  }
  let ro = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(entries => {
      if (entries.some(e => e.target === root)) resize();
      else measurePlates();
    });
    for (const part of [root, topBar, bottomBar]) ro.observe(part);
  }
  window.addEventListener('resize', resize);
  resize();

  function frame(now) {
    if (closed) return;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    timeAcc += dt;
    try { step(dt); render(dt); } catch (err) { console.error('[battle]', err); }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  // ---------------- results
  function finish(result, delay = 0) {
    if (pendingResult) return;
    pendingResult = result;
    state = 'done';
    setControls(false);
    btnGo.disabled = true; btnAuto.disabled = true; btnFlee.disabled = true;
    resultTimer = setTimeout(() => showResults(result), delay * 1000);
  }
  function classSummary(k, result) {
    const rows = {};
    for (const s of battle.sides[k].troops) {
      const key = s.cls;
      const c = result.casualties[k][s.srcId] || { killed: 0, wounded: 0 };
      const r = rows[key] || (rows[key] = { name: CLASSES[s.cls]?.name || s.cls, start: 0, killed: 0, wounded: 0, captured: 0 });
      r.start += s.count0; r.killed += c.killed; r.wounded += c.wounded; r.captured += c.captured || 0;
    }
    return Object.values(rows);
  }
  function showResults(result) {
    state = 'results';
    const pk = playerKey;
    let title, tone;
    if (pk) {
      if (battle.retreated === pk) { title = 'Geri Çekiliş'; tone = 'is-retreat'; }
      else if (result.winner === pk) { title = 'Zafer!'; tone = 'is-win'; }
      else { title = 'Bozgun'; tone = 'is-loss'; }
    } else { title = result.winner ? Tt('{p1} Galip', { p1: battle.sides[result.winner].name }) : TXb('Berabere'); tone = 'is-win'; }
    music(tone === 'is-win' ? 'victory' : 'defeat');
    if (tone === 'is-win') sfx('cheer');
    const sub = result.log[result.log.length - 1] || '';
    const tbl = k => {
      const rows = classSummary(k, result);
      const S = battle.sides[k];
      return `<div class="bt-rside"><h4 style="--side:${S.color}"><span class="bt-chip"></span>${esc(S.name)}</h4>
        <table><thead><tr><th>Birlik</th><th>Mevcut</th><th>Ölü</th><th>Yaralı</th><th>Esir</th><th>Kalan</th></tr></thead><tbody>
        ${rows.map(r => `<tr><td>${esc(TXb(r.name))}</td><td>${r.start}</td><td class="k">${r.killed}</td><td class="w">${r.wounded}</td><td>${r.captured}</td><td>${r.start - r.killed - r.captured}</td></tr>`).join('')}
        </tbody></table></div>`;
    };
    const heroes = [];
    for (const k of SIDES) for (const h of battle.sides[k].heroes) { const l = result.heroWounds[h.id] || 0; if (l > 0) heroes.push(`${esc(h.name)} <b>-${l}</b>`); }
    const winKey = result.winner;
    const prisoners = winKey ? result.prisoners[winKey] : 0;
    const tag = tone === 'is-win' ? (result.decisive ? 'Kesin zafer' : 'Zafer') : tone === 'is-loss' ? (result.decisive ? 'Ağır yenilgi' : 'Yenilgi') : 'Artçılar feda edildi';
    elResults.innerHTML = `
      <div class="bt-rsheet ${tone}">
        <div class="bt-seal"></div>
        <h2>${esc(TXb(title))}</h2>
        <div class="bt-rtag">${esc(TXb(tag))} · ${esc(result.phases === 1 ? Tt('1 safha') : Tt('{p1} safha', { p1: result.phases }))}</div>
        <p class="bt-rsub">${esc(sub)}</p>
        <div class="bt-rgrid">${tbl(leftKey)}${tbl(other(leftKey))}</div>
        <div class="bt-rspoils">
          <div><label>Esirler</label><b>${prisoners}</b></div>
          <div><label>Ganimet</label><b>${result.loot}</b></div>
          <div><label>Şöhret</label><b>${pk && winKey !== pk ? 0 : result.renown}</b></div>
        </div>
        ${heroes.length ? `<div class="bt-rheroes"><label>Yaralanan yiğitler</label> ${heroes.join(' · ')}</div>` : ''}
        <button class="bt-btn bt-continue" type="button"><span>Devam</span><kbd>Enter</kbd></button>
      </div>`; trText(elResults);
    elResults.hidden = false;
    requestAnimationFrame(() => elResults.classList.add('is-on'));
    elResults.querySelector('.bt-continue').addEventListener('click', done);
    finalResult = result;
  }
  let finalResult = null;
  function done() {
    const res = finalResult || pendingResult || battleResult(battle);
    api.close();
    try { opts.onFinish && opts.onFinish(res); } catch (e) { console.error(e); }
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  // ---------------- controls
  function autoResolveNow() {
    if (state === 'done' || state === 'results') return;
    if (state === 'play' && phaseRes) { phaseT = 1.1; step(0); }
    const lines = [];
    let guard = 0;
    while (!battle.over && guard++ < 20) {
      const r = runPhase(battle, aiChooseTactic(battle, 'attacker'), aiChooseTactic(battle, 'defender'));
      lines.push(...r.log);
    }
    if (lines.length) chronicle(lines, TXb('Otomatik'));
    for (const k of SIDES) {
      const S = battle.sides[k];
      disp[k].fit = S.troops.reduce((a, s) => a + s.fit, 0);
      disp[k].wounded = S.troops.reduce((a, s) => a + s.wounded + s.wounded0, 0);
      disp[k].morale = S.morale; disp[k].str = strFrac(k);
      for (const s of S.troops) { const v = stackOf(k, s.id); if (!v) continue; const want = s.fit <= 0 ? 0 : Math.max(1, Math.round(s.fit / menPer)); let a = aliveSprites(v); while (a.length > want) killSprite(a.pop()); }
    }
    for (const v of vstacks) if (v.side !== battle.winner && !v.gone) { v.routing = true; v.mode = 'rout'; v.gx = v.ax; v.gy = v.side === nearKey ? FH + 160 : GY0 - 60; v.speed = 80; }
    refreshTop();
    finish(battleResult(battle), 1.2);
  }
  function fleeNow() {
    if (!playerKey || state !== 'plan') return;
    if (!fleeArm) { fleeArm = 1; btnFlee.querySelector('span').textContent = TXb('Emin misiniz?'); setTimeout(() => { fleeArm = 0; if (!closed && state === 'plan') btnFlee.querySelector('span').textContent = TXb('Geri Çekil'); }, 2600); return; }
    const res = retreat(battle, playerKey);
    chronicle(battle.log.slice(-2), TXb('Ricat'));
    sfx('horn');
    for (const v of vstacks) if (v.side === playerKey && !v.gone) { v.mode = 'withdraw'; v.gx = v.ax; v.gy = v.side === nearKey ? FH + 160 : GY0 - 60; v.speed = 70; }
    for (const s of battle.sides[playerKey].troops) { const v = stackOf(playerKey, s.id); if (!v) continue; const want = s.fit <= 0 ? 0 : Math.max(1, Math.round(s.fit / menPer)); let a = aliveSprites(v); while (a.length > want) killSprite(a.pop()); }
    disp[playerKey].fit = battle.sides[playerKey].troops.reduce((a, s) => a + s.fit, 0);
    disp[playerKey].wounded = battle.sides[playerKey].troops.reduce((a, s) => a + s.wounded + s.wounded0, 0);
    disp[playerKey].str = strFrac(playerKey);
    refreshTop();
    finish(res, 1.8);
  }
  btnGo.addEventListener('click', startPhase);
  btnAuto.addEventListener('click', autoResolveNow);
  btnFlee.addEventListener('click', fleeNow);
  function onKey(e) {
    if (closed) return;
    if (e.target === journal && (e.key === ' ' || e.key === 'Enter')) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (state === 'results') { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); done(); } return; }
    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      if (e.repeat) return;
      if (document.activeElement && root.contains(document.activeElement) && document.activeElement.blur) document.activeElement.blur();
      startPhase(); return;
    }
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= 9 && cards[n - 1]) { e.preventDefault(); selectTactic(cards[n - 1].id); }
  }
  window.addEventListener('keydown', onKey);

  setControls(false);
  btnGo.disabled = true;
  music('battle');
  sfx('horn');
  herald(siege ? 'Kuşatma' : 'Savaş', `${battle.sides.attacker.name} — ${battle.sides.defender.name}`);

  const api = {
    close() {
      if (closed) return;
      closed = true;
      cancelAnimationFrame(raf);
      clearTimeout(resultTimer); clearTimeout(heraldTimer);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', resize);
      if (ro) ro.disconnect();
      relief?.close();
      if (root.parentNode) root.parentNode.removeChild(root);
    },
    battle, // exposed for debugging / integration
  };
  return api;
}
