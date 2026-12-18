import { ramp } from '../scenes/atelier.js';
// Sancak — ink-and-wash glyph kit shared by goods, items and troop badges.
// Glyphs paint on a 32×32 grid. Some suppress the default shadow for fine inkwork.
// Pure canvas calls, no DOM imports, so tests can paint glyphs into a recording context.
export const HAS_DOM = () => typeof document !== 'undefined' && typeof window !== 'undefined';
export const INK = '#15130f';
const urlCache = new Map();
function dpr() { return HAS_DOM() ? Math.min(3, Math.max(1, window.devicePixelRatio || 1)) : 1; }
export function glyphURL(key, size, paint) {
  if (!HAS_DOM()) return '';
  const r = Math.max(dpr(),Math.min(2,72/size)), k = key + '@' + size + 'x' + r;
  let u = urlCache.get(k); if (u) return u;
  const c = document.createElement('canvas'); c.width = c.height = Math.round(size * r);
  const x = c.getContext('2d');
  x.scale(c.width / 32, c.height / 32);
  x.lineJoin = 'round'; x.lineCap = 'round';
  x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowOffsetY = 0.9 * size / 32 * r; x.shadowOffsetX = 0.4 * size / 32 * r;
  try { paint(x); } catch (e) { /* never break a row for a glyph */ }
  u = c.toDataURL(); urlCache.set(k, u);
  if (urlCache.size > 600) urlCache.delete(urlCache.keys().next().value);
  return u;
}
export function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = v => Math.round(Math.max(0, Math.min(255, k >= 0 ? v + (255 - v) * k : v * (1 + k))));
  return '#' + ((1 << 24) | (f(r) << 16) | (f(g) << 8) | f(b)).toString(16).slice(1);
}
export function P(c, fill, stroke = INK, lw = 1.3) {
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { const s = c.shadowColor; c.shadowColor = 'transparent'; c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); c.shadowColor = s; }
}
export function E(c, x, y, rx, ry, rot = 0) { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); }
export function Pl(c, pts) { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); }
export function L(c, pts, col = INK, lw = 1.3) { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); const s = c.shadowColor; c.shadowColor = 'transparent'; c.strokeStyle = col; c.lineWidth = lw; c.stroke(); c.shadowColor = s; }
export function R(c, x, y, w, h) { c.beginPath(); c.rect(x, y, w, h); }
export function noShadow(c, f) {
  const s = c.shadowColor;
  c.shadowColor = 'transparent';
  try { f(); } finally { c.shadowColor = s; }
}

export function sack(c, col, tie = '#7a1f1f') {
  c.beginPath(); c.moveTo(11, 11); c.bezierCurveTo(3, 16, 4, 29, 16, 29); c.bezierCurveTo(28, 29, 29, 16, 21, 11); c.closePath();
  P(c, ramp(c,6,16,25,23,shade(col,-.23),shade(col,.23),col,shade(col,-.32),col));
  Pl(c, [[11, 11], [21, 11], [20, 6], [12, 6]]); P(c, shade(col, -0.12));
  L(c, [[11, 11], [21, 11]], tie, 2);
  noShadow(c,()=>{
    for(let x=12;x<=20;x+=2) {
      L(c,[[x,7],[16+(x-16)*.7,10]],shade(col,-.26),.6);
      L(c,[[x,12],[16+(x-16)*1.45,15]],shade(col,-.22),.65);
    }
    L(c,[[17,12],[20,10],[24,13],[21,13],[19,17]],tie,1.1);
    L(c,[[10,24],[13,26],[18,27]],shade(col,.38),.8);
  });
  noShadow(c, () => { L(c, [[10, 20], [12, 24]], shade(col, -0.3), 0.8); L(c, [[20, 17], [22, 23]], shade(col, -0.3), 0.8); });
}
export function jar(c, body, content, lid = '#8a6a3a') {
  c.beginPath(); c.moveTo(11, 9); c.bezierCurveTo(5, 12, 5, 27, 11, 29); c.lineTo(21, 29); c.bezierCurveTo(27, 27, 27, 12, 21, 9); c.closePath();
  P(c,ramp(c,7,0,25,0,shade(body,-.24),shade(body,.28),body,shade(body,-.33),body),INK,.97);
  R(c, 11, 5, 10, 4); P(c, ramp(c,11,0,21,0,lid,shade(lid,.3),shade(lid,-.28)),INK,.79);
  noShadow(c,()=>{
    for(const y of [11,23,25]) L(c,[[9,y],[13,y+.7],[19,y+.7],[23,y]],shade(body,-.33),.65);
    E(c,16,5,5,1); P(c,shade(lid,.23),INK,.6);
    L(c,[[10,13],[12,11]],'#fff3c776',.8);
  });
  noShadow(c,()=>{
    R(c,7.7,14,16.6,7); P(c,ramp(c,8,0,24,0,shade(content,-.3),shade(content,.17),content,shade(content,-.33)),null);
    for(let x=9;x<=21;x+=4) L(c,[[x,17.4],[x+1.7,15.7],[x+3.4,17.4],[x+1.7,19.1],[x,17.4]],'#ffedb9ad',.47);
    L(c,[[9,13],[10,25]],'#fff0d045',.73);
  });
}
export function bolt(c, col, pat) {
  R(c,6,11,17,13); P(c,ramp(c,0,11,0,24,col,shade(col,.23),col,shade(col,-.29)));
  noShadow(c,()=>{
    for(let y=13;y<24;y+=2) L(c,[[7,y],[15,y+.4],[22,y]],shade(col,-.24),.38);
    for(let x=8;x<22;x+=2) L(c,[[x,12],[x+.6,12]],shade(col,.5),.54);
  });
  E(c, 23, 17.5, 3, 6.5); P(c, shade(col, -0.2));
  E(c, 23, 17.5, 1, 2.4); P(c, shade(col, -0.45), null);
  c.beginPath(); c.moveTo(6, 24); c.lineTo(6, 29); c.lineTo(13, 27); c.lineTo(15, 24); c.closePath(); P(c, shade(col, 0.1));
  noShadow(c, () => { if (pat) for (let x = 9; x < 22; x += 4) L(c, [[x, 11], [x, 24]], pat, 0.9); });
}
export function rock(c, col, vein, sparkle) {
  Pl(c, [[4,22],[7,17],[7,12],[15,6],[18,8],[22,7],[26,11],[25,14],[29,18],[24,26],[16,28],[9,27]]);
  P(c, ramp(c,8,9,18,28,shade(col,.19),col,shade(col,-.32)),INK,.99);
  noShadow(c, () => {
    Pl(c,[[7,12],[15,6],[18,8],[15,12],[14,16]]); P(c,shade(col,.32),null);
    Pl(c,[[18,8],[22,7],[26,11],[21,10],[17,14]]); P(c,shade(col,.19),null);
    Pl(c,[[25,14],[29,18],[24,26],[19,21],[22,18]]); P(c,shade(col,-.35),null);
    Pl(c,[[4,22],[9,27],[16,28],[13,23]]); P(c,shade(col,-.22),null);
    Pl(c,[[7,16],[10,15],[12,17],[15,16],[21,10],[20,14],[17,15],[16,18],[12,19]]); P(c,vein,null);
    L(c,[[11,25],[14,21],[18,22],[23,17],[27,18]],vein,1.2);
    L(c,[[14,21],[16,23],[21,24]],vein,.59);
    for (const [x,y] of [[8,16],[15,17],[19,12],[13,22],[21,19],[17,22]]) {
      Pl(c,[[x-1,y],[x+.48,y-1.2],[x+1,y+.52]]);
      P(c, sparkle || '#d77642',null);
      L(c,[[x+.6,y+1],[x+1.25,y+.6]],shade(vein,-.54),.44);
    }
    L(c, [[8, 12], [15, 7], [18, 8]], 'rgba(255,255,255,.4)', .67);
  });
}
export function horseHead(c, col, mane = '#2a1c12', armor = null) {
  c.beginPath(); c.moveTo(10, 29); c.bezierCurveTo(9, 22, 11, 15, 14, 11); c.lineTo(13, 4); c.lineTo(17, 8);
  c.bezierCurveTo(22, 9, 27, 15, 28, 21); c.bezierCurveTo(28, 24, 25, 25, 23, 23); c.bezierCurveTo(21, 21, 19, 21, 18, 23); c.lineTo(20, 29); c.closePath();
  P(c, ramp(c,11,20,22,14,shade(col,-.42),col,shade(col,.23),col),INK,.84);
  noShadow(c, () => {
    Pl(c,[[14,6],[15,10],[16,8.4]]); P(c,'#603721',null);
    E(c,17,16,2.6,3.9,-.56); P(c,shade(col,.17),null);
    E(c,25,21,2.6,2.2,.55); P(c,'#503226',null);
    L(c,[[20,10],[22,12],[23,14]],'#efc88c',.74);
    c.beginPath(); c.moveTo(14, 11); c.bezierCurveTo(10, 15, 8, 22, 9, 29); c.lineTo(11, 29); c.bezierCurveTo(11, 22, 12, 16, 15, 12); c.closePath(); c.fillStyle = mane; c.fill();
    for(let j=0;j<7;j++) {
      const x=14-j*.68,y=11+j*2;
      c.beginPath(); c.moveTo(x,y); c.quadraticCurveTo(x-3,y+1,x-4.5,y+6);
      c.quadraticCurveTo(x-2,y+3,x+.46,y+3);
      P(c,shade(mane,j%2 ? .2 : .06),INK,.32);
    }
    L(c,[[16,10],[19,17],[25,16]],'#382214',1.2);
    L(c,[[19,17],[23,21],[13,26]],'#c1955a',.64);
    L(c,[[23,22],[24,18],[27,17]],'#57351f',1.16);
    L(c,[[19,12],[21,12.7]],'#3d2216',.63);
    L(c,[[24.5,23],[26.6,23]],'#301f1c',.54);
    E(c, 20, 13.5, 1, 1); c.fillStyle = INK; c.fill(); E(c, 26, 21, 0.8, 0.8); c.fill();
    E(c,20.3,13.2,.31,.31); P(c,'#ffebc0',null);
    E(c,22.9,21.2,.9,.9); P(c,'#c59845','#422317',.4);
    if (armor) { Pl(c, [[16, 9], [23, 11], [27, 18], [22, 18], [17, 13]]); c.fillStyle = armor; c.fill(); L(c, [[16, 9], [23, 11], [27, 18]], INK, 0.8); }
  });
}
