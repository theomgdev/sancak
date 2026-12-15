// Sancak — trade-good glyphs. One distinct ink drawing per good; no shared fallback shapes.
import { ramp } from '../scenes/atelier.js';
import { INK, shade, P, E, Pl, L, R, noShadow, sack, jar, bolt, rock, horseHead } from './glyphKit.js';

export const GOOD_GLYPHS = {
  grain: c => { sack(c, '#c9a96a'); E(c, 16, 5, 3.5, 1.8); P(c, '#e3c47b', INK, 0.9); },
  fish: c => {
    Pl(c, [[24, 16], [30, 9], [29, 23]]); P(c, '#5e7d86');
    E(c, 14, 16, 11, 5.5); P(c, '#7d9aa0');
    noShadow(c, () => { c.beginPath(); c.ellipse(14, 18, 9, 2.3, 0, 0, Math.PI); c.fillStyle = '#c7d3cf'; c.fill(); E(c, 7, 15, 1.1, 1.1); c.fillStyle = INK; c.fill();
      L(c, [[10, 12], [9, 16], [10, 20]], INK, 0.8); for (let x = 13; x < 22; x += 3) L(c, [[x, 13], [x + 1.5, 15]], '#4b666d', 0.7); });
  },
  meat: c => {
    L(c, [[17, 18], [26, 27]], INK, 4.4); L(c, [[17, 18], [26, 27]], '#efe3c4', 2.6);
    E(c, 27, 25.5, 2, 2); P(c, '#efe3c4', INK, 1); E(c, 25, 28, 2, 2); P(c, '#efe3c4', INK, 1);
    E(c, 13, 13, 9, 7.5, -0.7); P(c, '#9c3b2e');
    noShadow(c, () => { E(c, 12, 12, 5.5, 4, -0.7); c.fillStyle = '#c0604a'; c.fill(); L(c, [[9, 8], [14, 7]], 'rgba(255,230,200,.4)', 1); });
  },
  cheese: c => {
    Pl(c, [[4, 23], [27, 23], [27, 15], [9, 10]]); P(c, '#e2b84e');
    Pl(c, [[4, 23], [27, 23], [27, 27], [4, 27]]); P(c, '#c99a35');
    noShadow(c, () => { for (const [x, y, r] of [[12, 16, 1.8], [20, 18, 2.2], [24, 15, 1.2], [9, 25, 1.2], [19, 25, 1.4]]) { E(c, x, y, r, r * 0.8); c.fillStyle = '#9a7424'; c.fill(); } });
  },
  butter: c => { // a wooden churn with its dasher, and a pat of yellow butter on a dock leaf
    c.beginPath(); c.moveTo(6, 9); c.lineTo(16, 9); c.lineTo(18, 27); c.lineTo(4, 27); c.closePath(); P(c, '#8a5a32');
    noShadow(c, () => { for (const y of [13, 23]) L(c, [[5.2, y], [17.2, y]], '#3e3a36', 1.6); for (const x of [8, 11, 14]) L(c, [[x - 0.3, 10], [x + (x - 11) * 0.12, 26]], '#6a4224', 0.6); });
    E(c, 11, 9, 5, 1.6); P(c, '#6a4224', INK, 1); L(c, [[11, 9], [11, 2]], INK, 2.4); L(c, [[11, 9], [11, 2]], '#b08a5a', 1.2); L(c, [[8.5, 2], [13.5, 2]], INK, 2); L(c, [[8.5, 2], [13.5, 2]], '#b08a5a', 1);
    c.beginPath(); c.moveTo(15, 28); c.quadraticCurveTo(21, 20, 30, 24); c.quadraticCurveTo(25, 31, 15, 28); c.closePath(); P(c, '#5f8a3a', INK, 1);
    noShadow(c, () => L(c, [[16, 27.6], [29, 24.2]], '#3e5f24', 0.6));
    Pl(c, [[18, 22], [26, 20.5], [27, 25], [19, 26.5]]); P(c, '#f0d060', INK, 1);
    Pl(c, [[18, 22], [26, 20.5], [27.5, 19], [19.5, 20.5]]); P(c, '#f8e48a', INK, 0.9);
    noShadow(c, () => L(c, [[20, 21], [25, 20]], '#c9a530', 0.6));
  },
  olives: c => { jar(c, '#7e6b4a', '#3f4a2a'); for (const [x, y] of [[13, 6], [17, 5], [20, 7]]) { E(c, x, y, 2, 1.5); P(c, '#4a5a2a', INK, 0.8); } },
  dates: c => {
    L(c, [[6, 8], [16, 6], [26, 9]], '#6a4a2a', 1.4);
    for (const [x, y, r] of [[9, 17, 0.25], [16, 19, 0], [23, 17, -0.25]]) { E(c, x, y, 3.2, 7, r); P(c, '#7a3f1e'); }
    noShadow(c, () => { for (const [x, y] of [[8, 14], [15, 16], [22, 14]]) L(c, [[x, y], [x + 0.5, y + 5]], 'rgba(255,200,150,.35)', 1); });
  },
  grapes: c => {
    L(c, [[16, 3], [16, 8]], '#5a4020', 1.6);
    c.beginPath(); c.moveTo(16, 6); c.quadraticCurveTo(23, 1, 28, 5); c.quadraticCurveTo(23, 10, 16, 6); P(c, '#5f8a4a', INK, 0.9);
    for (const [x, y] of [[11, 11], [16, 10], [21, 11], [13, 16], [18, 16], [23, 16], [10, 16], [15, 21], [20, 21], [17, 26]]) { E(c, x, y, 3, 3); P(c, '#5a2a52', INK, 0.9); }
    noShadow(c, () => { for (const [x, y] of [[10, 10], [15, 15], [19, 20]]) { E(c, x, y, 0.9, 0.9); c.fillStyle = 'rgba(255,220,255,.4)'; c.fill(); } });
  },
  honey: c => { jar(c, '#a77a3a', '#e3a63a', '#6a4a2a'); L(c, [[20, 3], [26, 14]], INK, 2.4); L(c, [[20, 3], [26, 14]], '#a07848', 1.2); },
  salt: c => {
    Pl(c, [[3, 27], [11, 13], [16, 9], [22, 13], [29, 27]]); P(c, '#e7e3da');
    noShadow(c, () => { for (const [x, y] of [[10, 22], [16, 17], [21, 23], [14, 25]]) { Pl(c, [[x, y - 2], [x + 2, y], [x, y + 2], [x - 2, y]]); c.fillStyle = '#ffffff'; c.fill(); L(c, [[x - 2, y], [x + 2, y]], '#b9b3a6', 0.5); }
      L(c, [[3, 27], [29, 27]], '#9a9384', 1); });
  },
  flax: c => {
    for (let i = -4; i <= 4; i++) L(c, [[16, 27], [16 + i * 2.4, 6 + Math.abs(i) * 1.2]], i % 2 ? '#c8b06a' : '#a8904a', 1.5);
    for (let i = -4; i <= 4; i += 2) { E(c, 16 + i * 2.4, 5 + Math.abs(i) * 1.2, 1.4, 2); P(c, '#d9c27a', INK, 0.6); }
    R(c, 13, 18, 6, 3); P(c, '#7a1f1f', INK, 0.8);
  },
  cotton: c => {
    Pl(c, [[16, 29], [12, 20], [20, 20]]); P(c, '#6b4a2a');
    for (const [x, y, r] of [[11, 14, 5], [21, 14, 5], [16, 9, 5.5], [16, 17, 5]]) { E(c, x, y, r, r); P(c, '#f3efe4', INK, 0.9); }
    noShadow(c, () => { for (const [x, y] of [[12, 13], [17, 8], [21, 15]]) L(c, [[x, y], [x + 2, y + 1]], '#cfc7b4', 0.8); });
  },
  wool: c => {
    for (const [x, y, r] of [[10, 18, 6], [22, 18, 6], [16, 12, 7], [16, 22, 6]]) { E(c, x, y, r, r); P(c, '#e4d6b4', INK, 1); }
    noShadow(c, () => { for (const [x, y] of [[11, 16], [16, 11], [21, 19], [15, 22], [19, 13]]) { c.beginPath(); c.arc(x, y, 1.8, 0.3, 4.6); c.strokeStyle = '#a8946a'; c.lineWidth = 0.8; c.stroke(); } });
  },
  hides: c => {
    Pl(c, [[6, 7], [12, 9], [20, 8], [26, 6], [25, 13], [28, 20], [24, 27], [16, 25], [8, 28], [5, 21], [7, 14]]); P(c, '#a7754a');
    noShadow(c, () => { Pl(c, [[10, 12], [22, 11], [23, 22], [10, 23]]); c.fillStyle = '#bd8c5e'; c.fill(); L(c, [[16, 10], [16, 24]], '#7a4f2e', 0.7); });
  },
  hardwood: c => {
    for (const [y, l] of [[12, 3], [21, 6]]) {
      R(c, l, y - 4.5, 19, 9); P(c, '#7a5232');
      E(c, l + 19, y, 4, 4.5); P(c, '#c49a62');
      noShadow(c, () => { c.beginPath(); c.arc(l + 19, y, 2.2, 0, 7); c.strokeStyle = '#8a6238'; c.lineWidth = 0.7; c.stroke(); L(c, [[l + 3, y - 2], [l + 14, y - 2]], '#5a3a22', 0.7); });
    }
  },
  clay: c => {
    c.beginPath(); c.moveTo(5, 25); c.bezierCurveTo(3, 15, 10, 8, 17, 9); c.bezierCurveTo(26, 9, 30, 18, 27, 25); c.closePath(); P(c, '#a35a3a');
    noShadow(c, () => { for (const [x, y] of [[12, 16], [19, 15], [15, 21]]) { E(c, x, y, 2.2, 1.6, 0.4); c.fillStyle = '#7f4229'; c.fill(); } L(c, [[8, 13], [14, 10]], 'rgba(255,210,180,.3)', 1); });
  },
  iron_ore: c => rock(c, '#5c5752', '#a3452a', null),
  silver_ore: c => rock(c, '#4a4d52', '#9aa6ad', '#eef3f5'),
  linen: c => bolt(c, '#d9cfb4', 'rgba(150,130,90,.35)'),
  cloth: c => bolt(c, '#2e4a6b', 'rgba(180,140,60,.7)'),
  leather: c => {
    E(c, 16, 17, 11, 8); P(c, '#7a4a28');
    noShadow(c, () => { c.beginPath(); c.arc(16, 17, 5, 0, 7); c.strokeStyle = '#5a321a'; c.lineWidth = 1; c.stroke(); c.beginPath(); c.arc(16, 17, 2.2, 0, 7); c.stroke(); });
    L(c, [[5, 25], [27, 25]], INK, 3); L(c, [[5, 25], [27, 25]], '#b8903e', 1.6);
  },
  pottery: c => {
    c.beginPath(); c.moveTo(12, 6); c.lineTo(20, 6); c.lineTo(19, 9); c.bezierCurveTo(28, 12, 28, 24, 20, 29); c.lineTo(12, 29); c.bezierCurveTo(4, 24, 4, 12, 13, 9); c.closePath(); P(c, '#b5603a');
    noShadow(c, () => { L(c, [[7, 15], [25, 15]], '#2a1c12', 1.2); for (let x = 9; x < 24; x += 3) L(c, [[x, 18], [x + 1.5, 21], [x + 3, 18]], '#e9dfc6', 0.8); L(c, [[7, 23], [25, 23]], '#2a1c12', 1); });
  },
  tools: c => {
    c.beginPath(); c.arc(17, 13, 9, Math.PI * 0.95, Math.PI * 1.95); c.strokeStyle = INK; c.lineWidth = 3.4; c.stroke(); c.strokeStyle = '#a9b0b2'; c.lineWidth = 2; c.stroke();
    L(c, [[8, 14], [6, 28]], INK, 3); L(c, [[8, 14], [6, 28]], '#8a6238', 1.6);
    L(c, [[12, 28], [24, 12]], INK, 3); L(c, [[12, 28], [24, 12]], '#8a6238', 1.6);
    Pl(c, [[20, 8], [28, 14], [26, 17], [18, 11]]); P(c, '#7d8a8f');
  },
  woodwork: c => {
    R(c, 4, 14, 24, 13); P(c, '#8a5a32');
    c.beginPath(); c.moveTo(4, 14); c.quadraticCurveTo(16, 4, 28, 14); c.closePath(); P(c, '#9e6a3c');
    noShadow(c, () => { for (const x of [8, 24]) { R(c, x - 1, 10, 2, 17); c.fillStyle = '#4a4440'; c.fill(); } R(c, 14, 16, 4, 4); c.fillStyle = '#b8903e'; c.fill(); L(c, [[4, 20], [28, 20]], '#5a3a22', 0.7); });
  },
  beer: c => {
    E(c, 16, 17, 10, 12); P(c, '#8a5a32');
    noShadow(c, () => { for (const y of [9, 25]) L(c, [[7, y], [25, y]], '#4a4440', 2); for (const x of [11, 16, 21]) L(c, [[x, 6], [x, 28]], '#6a4224', 0.7); });
    E(c, 16, 6, 6, 2.2); P(c, '#efe8d0', INK, 0.9);
  },
  oil: c => {
    c.beginPath(); c.moveTo(14, 5); c.lineTo(18, 5); c.lineTo(18, 11); c.bezierCurveTo(27, 13, 27, 28, 16, 29); c.bezierCurveTo(5, 28, 5, 13, 14, 11); c.closePath(); P(c, '#8f8a3a');
    noShadow(c, () => { c.beginPath(); c.ellipse(16, 22, 7, 5, 0, 0, Math.PI * 2); c.fillStyle = '#c7b24a'; c.fill(); L(c, [[11, 15], [10, 22]], 'rgba(255,255,220,.4)', 1.1); });
    R(c, 13, 3, 6, 3); P(c, '#6a4a2a', INK, 0.8);
  },
  wine: c => {
    c.beginPath(); c.moveTo(13, 4); c.lineTo(19, 4); c.lineTo(18, 9); c.bezierCurveTo(26, 12, 25, 22, 16, 30); c.bezierCurveTo(7, 22, 6, 12, 14, 9); c.closePath(); P(c, '#7a2a24');
    c.beginPath(); c.moveTo(14, 8); c.bezierCurveTo(8, 7, 8, 13, 11, 13); c.moveTo(18, 8); c.bezierCurveTo(24, 7, 24, 13, 21, 13); c.strokeStyle = INK; c.lineWidth = 1.4; c.stroke();
    noShadow(c, () => { L(c, [[10, 14], [24, 14]], '#d8b25a', 1); L(c, [[12, 13], [11, 20]], 'rgba(255,200,180,.35)', 1.1); });
  },
  velvet: c => bolt(c, '#4a1f4a', 'rgba(224,189,106,.5)'),
  jewelry: c => {
    c.beginPath(); c.arc(15, 19, 8, 0, Math.PI * 2); c.strokeStyle = INK; c.lineWidth = 4.6; c.stroke(); c.strokeStyle = '#d6b35a'; c.lineWidth = 2.8; c.stroke();
    Pl(c, [[15, 6], [20, 10], [15, 14], [10, 10]]); P(c, '#a33a4a');
    noShadow(c, () => { Pl(c, [[15, 7], [17, 10], [15, 11], [13, 10]]); c.fillStyle = '#e88a98'; c.fill(); E(c, 25, 7, 1.2, 1.2); c.fillStyle = '#fff5d0'; c.fill(); L(c, [[25, 4], [25, 10]], '#fff5d0', 0.6); L(c, [[22, 7], [28, 7]], '#fff5d0', 0.6); });
  },
  spice: c => { // three little brass bowls heaped with saffron, pepper and sumac, cinnamon bark across
    for (const [x, y, col, dot] of [[9, 23, '#d8792a', '#f2b45a'], [22, 23, '#2a2420', '#5a5048'], [15.5, 15, '#9a2a2a', '#d0604a']]) {
      c.beginPath(); c.moveTo(x - 6.5, y); c.quadraticCurveTo(x - 4, y - 5.5, x, y - 6); c.quadraticCurveTo(x + 4, y - 5.5, x + 6.5, y); c.closePath(); P(c, col, INK, 0.9);
      noShadow(c, () => { for (let k = 0; k < 6; k++) { E(c, x - 4 + k * 1.6, y - 1.5 - (k % 3), 0.5, 0.5); c.fillStyle = dot; c.fill(); } });
      c.beginPath(); c.moveTo(x - 7, y); c.lineTo(x + 7, y); c.bezierCurveTo(x + 6, y + 5, x - 6, y + 5, x - 7, y); c.closePath(); P(c, '#b88a3a', INK, 1);
      noShadow(c, () => L(c, [[x - 5, y + 1.6], [x + 5, y + 1.6]], '#e2c27a', 0.6));
    }
    for (const d of [0, 2.2]) { c.beginPath(); c.moveTo(3, 8 + d); c.lineTo(13, 3 + d); c.lineTo(14, 5 + d); c.lineTo(4, 10 + d); c.closePath(); P(c, '#8a4a22', INK, 0.8); noShadow(c, () => L(c, [[4, 9 + d], [13, 4.5 + d]], '#c27a44', 0.6)); }
  },
  fur: c => {
    c.beginPath(); c.moveTo(4, 14); c.bezierCurveTo(8, 6, 18, 6, 24, 11); c.bezierCurveTo(29, 15, 29, 22, 24, 25); c.bezierCurveTo(16, 29, 7, 26, 5, 22); c.closePath(); P(c, '#6a5040');
    c.beginPath(); c.moveTo(24, 22); c.bezierCurveTo(30, 24, 30, 30, 24, 30); c.bezierCurveTo(27, 28, 26, 26, 22, 25); c.closePath(); P(c, '#4a3830');
    noShadow(c, () => { for (let x = 8; x < 24; x += 3) L(c, [[x, 10], [x + 1, 24]], 'rgba(220,200,170,.25)', 0.8); });
  },
  horses: c => horseHead(c, '#8a5a36'),
  cattle: c => {
    c.beginPath(); c.moveTo(6, 8); c.quadraticCurveTo(3, 3, 9, 4); c.lineTo(12, 9); P(c, '#efe3c4', INK, 1.1);
    c.beginPath(); c.moveTo(26, 8); c.quadraticCurveTo(29, 3, 23, 4); c.lineTo(20, 9); P(c, '#efe3c4', INK, 1.1);
    c.beginPath(); c.moveTo(9, 9); c.lineTo(23, 9); c.bezierCurveTo(25, 17, 23, 23, 21, 28); c.lineTo(11, 28); c.bezierCurveTo(9, 23, 7, 17, 9, 9); c.closePath(); P(c, '#6a4228');
    noShadow(c, () => { E(c, 16, 25, 5.5, 3.6); c.fillStyle = '#c28a74'; c.fill(); for (const x of [14, 18]) { E(c, x, 25, 0.8, 1); c.fillStyle = INK; c.fill(); } for (const x of [12, 20]) { E(c, x, 15, 1, 1); c.fill(); }
      Pl(c, [[14, 9], [18, 9], [16, 14]]); c.fillStyle = '#efe3c4'; c.fill(); });
  },
  sheep: c => {
    for (const x of [10, 14, 18, 22]) L(c, [[x, 22], [x, 28]], INK, 1.8);
    for (const [x, y, r] of [[10, 16, 5], [16, 13, 6], [21, 16, 5], [15, 19, 5.5]]) { E(c, x, y, r, r); P(c, '#ece3cc', INK, 0.9); }
    E(c, 26, 13, 3.4, 2.6, 0.3); P(c, '#2a2420');
    noShadow(c, () => { E(c, 27, 12, 0.6, 0.6); c.fillStyle = '#e9dfc6'; c.fill(); });
  },
  // ---- added goods: each its own drawing ----
  fruit: c => { // a quince-yellow pear behind a red apple with stem and leaf, and a dried apple ring
    c.beginPath(); c.moveTo(21, 6); c.bezierCurveTo(17, 8, 18, 13, 16, 16); c.bezierCurveTo(13, 21, 15, 28, 21, 28); c.bezierCurveTo(28, 28, 30, 21, 26, 16); c.bezierCurveTo(24, 13, 25, 8, 21, 6); c.closePath(); P(c, '#c9b23e');
    noShadow(c, () => { L(c, [[21, 6], [22, 3]], '#5a3a1a', 1.2); E(c, 24.5, 22, 2.2, 3.5, -0.3); c.fillStyle = 'rgba(255,240,160,.35)'; c.fill(); for (const [x, y] of [[19, 20], [23, 25], [26, 19]]) { E(c, x, y, 0.4, 0.4); c.fillStyle = '#7a6a20'; c.fill(); } });
    c.beginPath(); c.moveTo(12, 12); c.bezierCurveTo(7, 9, 3, 13, 3.5, 19); c.bezierCurveTo(4, 26, 9, 29, 12, 27.5); c.bezierCurveTo(15, 29, 20, 26, 20.5, 19); c.bezierCurveTo(21, 13, 17, 9, 12, 12); c.closePath(); P(c, '#b3322a');
    noShadow(c, () => { L(c, [[12, 12.5], [11, 7.5]], '#4a2a14', 1.3); c.beginPath(); c.moveTo(11.5, 9); c.quadraticCurveTo(15, 5, 18, 7.5); c.quadraticCurveTo(15, 10.5, 11.5, 9); c.fillStyle = '#5f8a3a'; c.fill(); L(c, [[12, 9], [17, 7.6]], '#3e5f24', 0.6);
      E(c, 8, 16.5, 2, 3.2, 0.4); c.fillStyle = 'rgba(255,200,180,.45)'; c.fill(); c.beginPath(); c.arc(12, 20, 6.5, 0.2, 1.4); c.strokeStyle = 'rgba(80,10,10,.35)'; c.lineWidth = 1; c.stroke(); });
  },
  herbs: c => { // a hanging bundle of dried sage and St John's wort, tied with red twine
    L(c, [[16, 2], [16, 7]], '#8a2a1f', 1.2);
    for (const [a, len, col] of [[-0.55, 21, '#7d8f62'], [-0.3, 23, '#93a37a'], [-0.05, 24, '#6f8458'], [0.2, 23, '#8b9c6e'], [0.45, 21, '#77895c']]) {
      const ex = 16 + Math.sin(a) * len, ey = 7 + Math.cos(a) * len;
      L(c, [[16, 8], [ex, ey]], '#5a5a32', 1);
      for (let k = 0.35; k < 1; k += 0.2) { const x = 16 + Math.sin(a) * len * k, y = 7 + Math.cos(a) * len * k; E(c, x - 1.6, y, 1.9, 0.9, -0.6 + a); P(c, col, INK, 0.5); E(c, x + 1.6, y + 0.6, 1.9, 0.9, 0.6 + a); P(c, shade(col, -0.08), INK, 0.5); }
    }
    noShadow(c, () => { for (const [x, y] of [[9, 25], [12, 28], [21, 27], [24, 24], [17, 29]]) { for (let k = 0; k < 5; k++) { E(c, x + Math.cos(k * 1.26) * 1.1, y + Math.sin(k * 1.26) * 1.1, 0.7, 0.7); c.fillStyle = '#e3b93a'; c.fill(); } E(c, x, y, 0.5, 0.5); c.fillStyle = '#a5651a'; c.fill(); } });
    R(c, 13.5, 6.5, 5, 3.4); P(c, '#a33a2a', INK, 0.9); noShadow(c, () => L(c, [[13.6, 8.2], [18.4, 8.2]], '#d9775f', 0.6));
  },
  wax: c => { // three stacked beeswax cakes, the top one still showing the comb
    for (const [y, col] of [[24, '#c99a2e'], [18.5, '#d8aa3a'], [13, '#e6bd4e']]) {
      c.beginPath(); c.ellipse(16, y, 11, 4, 0, 0, Math.PI); c.lineTo(5, y - 3.5); c.ellipse(16, y - 3.5, 11, 4, 0, Math.PI, 0, true); c.closePath(); P(c, shade(col, -0.12));
      E(c, 16, y - 3.5, 11, 4); P(c, col, INK, 1);
    }
    noShadow(c, () => {
      for (let i = 0; i < 9; i++) { const x = 9.5 + (i % 4) * 4 + (Math.floor(i / 4) % 2) * 2, y = 8 + Math.floor(i / 4) * 2.2; if (x > 23) continue; const h = []; for (let k = 0; k < 6; k++) h.push([x + Math.cos(k * 1.047) * 1.6, y + Math.sin(k * 1.047) * 0.8]); Pl(c, h); c.strokeStyle = '#a77a1e'; c.lineWidth = 0.6; c.stroke(); }
      L(c, [[7, 8], [12, 6.5]], 'rgba(255,245,200,.5)', 1);
    });
    L(c, [[26, 28], [29.5, 6]], INK, 3.4); L(c, [[26, 28], [29.5, 6]], '#ecd27a', 2.1); L(c, [[29.5, 6], [29.7, 3.6]], INK, 0.9);
  },
  dye: c => { // a dyer's board: heaps of madder red, weld yellow and indigo, a skein dipped blue
    c.beginPath(); c.moveTo(2, 23); c.lineTo(30, 23); c.lineTo(28, 29); c.lineTo(4, 29); c.closePath(); P(c, '#7a5232');
    noShadow(c, () => L(c, [[4, 26], [28, 26]], '#5a3a22', 0.7));
    for (const [x, col, r] of [[8, '#a8322a', 5.5], [16.5, '#d9b23a', 4.8], [24.5, '#2f3f8a', 5.2]]) {
      c.beginPath(); c.moveTo(x - r, 23); c.quadraticCurveTo(x - r * 0.4, 23 - r * 1.5, x, 23 - r * 1.6); c.quadraticCurveTo(x + r * 0.4, 23 - r * 1.5, x + r, 23); c.closePath(); P(c, col, INK, 1);
      noShadow(c, () => { for (let k = 0; k < 4; k++) { E(c, x - r * 0.4 + k * r * 0.25, 22 - k * 1.3, 0.5, 0.5); c.fillStyle = shade(col, 0.35); c.fill(); } });
    }
    for (const [x, b] of [[7, 0.4], [12, -0.3], [17, 0.25]]) { c.beginPath(); c.moveTo(x, 3); c.bezierCurveTo(x + 3 * b + 2, 6, x - 2, 9, x + 1 + b, 13); c.strokeStyle = INK; c.lineWidth = 2.6; c.stroke(); c.strokeStyle = '#9a3a24'; c.lineWidth = 1.3; c.stroke(); }
    noShadow(c, () => { E(c, 24, 6, 3.6, 2.6, 0.3); c.fillStyle = '#2f3f8a'; c.fill(); c.strokeStyle = INK; c.lineWidth = 0.9; c.stroke(); L(c, [[22, 5], [25.5, 4.6]], 'rgba(200,210,255,.5)', 0.7); });
  },
  parchment: c => { // an unrolled sheet with ruled ink, the rest still rolled, a red seal on a ribbon
    c.beginPath(); c.moveTo(4, 9); c.lineTo(24, 6); c.lineTo(26, 25); c.lineTo(6, 28); c.closePath(); P(c, '#e7d8b0');
    noShadow(c, () => { for (let i = 0; i < 5; i++) L(c, [[7.5, 12.5 + i * 3], [21 - (i === 4 ? 6 : 0), 10 + i * 3]], '#5a4630', 0.7); E(c, 9, 12, 1.4, 1.4); c.fillStyle = '#8a2a1f'; c.fill(); });
    c.beginPath(); c.moveTo(22, 5.5); c.lineTo(27, 4.5); c.lineTo(29, 24); c.lineTo(24.5, 25); c.closePath(); P(c, '#d4c08e');
    E(c, 24.5, 5.3, 2.5, 1.2, -0.2); P(c, '#c4ae7a', INK, 0.9);
    L(c, [[18, 27], [16, 31]], '#8a2a1f', 1.4); L(c, [[19, 27], [22, 31]], '#8a2a1f', 1.4);
    E(c, 18.5, 26.5, 3, 3); P(c, '#9e2a22', INK, 1); noShadow(c, () => { E(c, 18.5, 26.5, 1.5, 1.5); c.strokeStyle = '#d9775f'; c.lineWidth = 0.7; c.stroke(); });
  },
  glass: c => { // a blown flask and a small lamp, both see-through, packed on straw
    noShadow(c, () => { for (let i = 0; i < 9; i++) L(c, [[3 + i * 3, 29], [5 + i * 3 + (i % 2), 26]], '#c9a960', 0.9); });
    c.beginPath(); c.moveTo(12, 3); c.lineTo(16, 3); c.lineTo(16, 10); c.bezierCurveTo(23, 12, 24, 22, 20, 27); c.lineTo(8, 27); c.bezierCurveTo(4, 22, 5, 12, 12, 10); c.closePath(); P(c, 'rgba(150,200,190,.55)', '#2f4a48', 1.2);
    noShadow(c, () => { c.beginPath(); c.moveTo(7, 20); c.quadraticCurveTo(14, 18, 21.6, 20); c.lineTo(20.5, 25.5); c.lineTo(7.8, 25.5); c.closePath(); c.fillStyle = 'rgba(70,140,130,.45)'; c.fill(); L(c, [[9, 14], [8, 22]], 'rgba(255,255,255,.75)', 1.2); L(c, [[13, 4], [13, 9]], 'rgba(255,255,255,.6)', 0.8); R(c, 11.3, 2.2, 5.4, 1.6); c.fillStyle = '#7a5232'; c.fill(); });
    c.beginPath(); c.moveTo(20, 21); c.bezierCurveTo(20, 16, 30, 16, 30, 21); c.bezierCurveTo(30, 25, 26, 27, 25, 27); c.bezierCurveTo(23, 27, 20, 25, 20, 21); c.closePath(); P(c, 'rgba(120,170,210,.6)', '#2a3a52', 1);
    noShadow(c, () => { L(c, [[22, 19], [22.5, 23]], 'rgba(255,255,255,.7)', 0.9); E(c, 25, 16.5, 1.1, 1.8); c.fillStyle = '#f0b040'; c.fill(); E(c, 25, 17, 0.5, 0.9); c.fillStyle = '#fff3c0'; c.fill(); });
  },
  incense: c => { // frankincense tears in a brass bowl, a thread of smoke rising
    noShadow(c, () => { c.beginPath(); c.moveTo(15, 14); c.bezierCurveTo(11, 10, 20, 8, 16, 4); c.bezierCurveTo(13, 1, 19, 0, 18, -1); c.strokeStyle = 'rgba(220,215,205,.7)'; c.lineWidth = 1.4; c.stroke(); c.beginPath(); c.moveTo(18, 14); c.bezierCurveTo(22, 11, 17, 8, 21, 5); c.strokeStyle = 'rgba(220,215,205,.45)'; c.lineWidth = 1; c.stroke(); });
    c.beginPath(); c.moveTo(4, 17); c.lineTo(28, 17); c.bezierCurveTo(27, 25, 22, 28, 16, 28); c.bezierCurveTo(10, 28, 5, 25, 4, 17); c.closePath(); P(c, '#b88a3a');
    R(c, 12, 27, 8, 2.6); P(c, '#8a6428', INK, 1);
    for (const [x, y, r] of [[9, 16, 2.4], [13, 15, 2.8], [17.5, 15.5, 2.5], [22, 16, 2.6], [11, 17.5, 2], [20, 17.4, 2.1], [15.5, 13.2, 2]]) { E(c, x, y, r, r * 0.8, 0.4); P(c, '#e2b25a', '#6a4a1a', 0.7); }
    noShadow(c, () => { for (const [x, y] of [[12.4, 14.3], [17, 14.8], [21.3, 15.2], [15, 12.6]]) { E(c, x, y, 0.8, 0.5); c.fillStyle = 'rgba(255,245,210,.8)'; c.fill(); } L(c, [[6, 20], [26, 20]], '#e2c27a', 0.8); });
  },
  charcoal: c => { // split charcoal sticks, cracked black with a last ember
    for (const [x0, y0, x1, y1, w] of [[4, 25, 24, 20, 5], [8, 19, 28, 14, 4.6], [5, 13, 20, 8, 4.2], [15, 27, 29, 25, 4]]) {
      const a = Math.atan2(y1 - y0, x1 - x0), nx = -Math.sin(a) * w / 2, ny = Math.cos(a) * w / 2;
      Pl(c, [[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]]); P(c, '#26221f', INK, 1);
      E(c, x1, y1, w * 0.3, w / 2, a); P(c, '#3a3430', INK, 0.8);
      noShadow(c, () => { for (let k = 0.2; k < 0.9; k += 0.22) L(c, [[x0 + (x1 - x0) * k + nx * 0.8, y0 + (y1 - y0) * k + ny * 0.8], [x0 + (x1 - x0) * (k + 0.06) - nx * 0.2, y0 + (y1 - y0) * (k + 0.06) - ny * 0.2]], '#55504a', 0.6); L(c, [[x0 + nx * 0.6, y0 + ny * 0.6], [x1 + nx * 0.6, y1 + ny * 0.6]], 'rgba(160,160,170,.35)', 0.6); });
    }
    noShadow(c, () => { E(c, 28, 14, 1.2, 1.9, -0.25); c.fillStyle = '#e0602a'; c.fill(); E(c, 28.2, 14, 0.5, 0.9); c.fillStyle = '#ffd070'; c.fill(); });
  },
  crude_iron: c => { // a raw bloom: a spongy, pitted lump with slag still clinging
    c.beginPath(); c.moveTo(5, 20); c.bezierCurveTo(3, 13, 9, 7, 15, 8); c.bezierCurveTo(19, 5, 27, 9, 28, 15); c.bezierCurveTo(31, 20, 26, 27, 19, 27); c.bezierCurveTo(13, 29, 6, 26, 5, 20); c.closePath(); P(c, '#4e4640');
    noShadow(c, () => {
      for (const [x, y, r] of [[10, 13, 1.6], [16, 11, 1.2], [22, 13, 1.8], [13, 19, 1.4], [20, 20, 1.2], [25, 18, 1], [9, 22, 1.1], [17, 24, 1.3]]) { E(c, x, y, r, r * 0.8); c.fillStyle = '#2a2420'; c.fill(); E(c, x - 0.4, y - 0.4, r * 0.5, r * 0.4); c.fillStyle = '#6a5e54'; c.fill(); }
      for (const [x, y] of [[7, 17], [26, 22], [14, 26], [21, 9]]) { E(c, x, y, 1.6, 1); c.fillStyle = '#8a4a24'; c.fill(); }
      L(c, [[9, 9.5], [15, 8], [21, 7.5]], 'rgba(220,200,180,.3)', 1);
      E(c, 27, 26, 2.4, 1.4); c.fillStyle = '#6a6a74'; c.fill(); E(c, 4, 26, 1.5, 0.9); c.fill();
    });
  },
  wrought_iron: c => { // three square bars bound with an iron strap, hammer marks along them
    for (const d of [4, 0, -4]) {
      Pl(c, [[3 + d * 0.4, 21 + d], [24 + d * 0.4, 14 + d], [28 + d * 0.4, 16 + d], [7 + d * 0.4, 23 + d]]); P(c, '#6b6c6e', INK, 1);
      Pl(c, [[24 + d * 0.4, 14 + d], [28 + d * 0.4, 16 + d], [28 + d * 0.4, 19 + d], [24 + d * 0.4, 17 + d]]); P(c, '#4c4d50', INK, 0.9);
      noShadow(c, () => { for (let k = 0; k < 5; k++) { const x = 7 + k * 3.8 + d * 0.4, y = 20.2 - k * 1.27 + d; E(c, x, y, 0.9, 0.5, -0.3); c.fillStyle = '#8f9195'; c.fill(); } });
    }
    for (const x of [10, 21]) { c.beginPath(); c.moveTo(x - 1, 27 - (x - 10) * 0.33); c.lineTo(x - 1, 14 - (x - 10) * 0.33); c.lineTo(x + 1.4, 14.6 - (x - 10) * 0.33); c.lineTo(x + 1.4, 27.6 - (x - 10) * 0.33); c.closePath(); P(c, '#3a3634', INK, 0.9); }
  },
  steel: c => { // two bright steel ingots, stacked crosswise, with a blue temper sheen
    for (const [y, x0] of [[21, 4], [13, 8]]) {
      Pl(c, [[x0, y], [x0 + 20, y], [x0 + 18, y + 6], [x0 + 2, y + 6]]); P(c, '#8a959c');
      Pl(c, [[x0 + 2, y - 4], [x0 + 18, y - 4], [x0 + 20, y], [x0, y]]); P(c, '#c3ccd2');
      noShadow(c, () => { L(c, [[x0 + 4, y - 3], [x0 + 15, y - 3]], 'rgba(255,255,255,.75)', 0.8); L(c, [[x0 + 3, y + 3], [x0 + 17, y + 3]], 'rgba(90,120,170,.55)', 1.2); L(c, [[x0 + 4, y + 4.6], [x0 + 16, y + 4.6]], 'rgba(170,120,70,.35)', 0.8); });
    }
    noShadow(c, () => { c.beginPath(); c.arc(18, 10, 1.6, 0, Math.PI * 2); c.strokeStyle = '#4a5a6a'; c.lineWidth = 0.7; c.stroke(); L(c, [[18, 8.4], [18, 11.6]], '#4a5a6a', 0.6); });
  },
  fine_steel: c => { // a long folded billet: the layers show as fine stripes, a smith's mark stamped near the end
    c.save(); c.translate(16, 16); c.rotate(-0.42);
    R(c, -13, -4, 26, 8); P(c, '#b3bfc6');
    c.clip();
    noShadow(c, () => { for (let i = -12; i < 13; i += 1.3) { c.beginPath(); c.moveTo(i, -4); c.bezierCurveTo(i + 1.5, -1, i - 1.5, 1, i + 0.6, 4); c.strokeStyle = i % 2.6 < 1.3 ? 'rgba(70,85,95,.55)' : 'rgba(240,248,252,.6)'; c.lineWidth = 0.55; c.stroke(); } });
    c.restore();
    c.save(); c.translate(16, 16); c.rotate(-0.42); R(c, -13, -4, 26, 8); P(c, null, INK, 1.2);
    noShadow(c, () => { L(c, [[-12, -3], [12, -3]], 'rgba(255,255,255,.8)', 0.7); Pl(c, [[8, -1.8], [10, 0], [8, 1.8], [6, 0]]); c.strokeStyle = '#2a3440'; c.lineWidth = 0.7; c.stroke(); });
    c.restore();
  },
  hare_steel: c => { // a round crucible cake whose face is alive with watered ripples
    c.beginPath(); c.ellipse(16, 19, 13, 6, 0, 0, Math.PI); c.lineTo(3, 15); c.ellipse(16, 15, 13, 6, 0, Math.PI, 0, true); c.closePath(); P(c, '#5e6870');
    E(c, 16, 15, 13, 6); P(c, '#bac6cc', INK, 1.2);
    noShadow(c, () => {
      c.save(); E(c, 16, 15, 12.3, 5.4); c.clip();
      for (let i = 0; i < 11; i++) { c.beginPath(); for (let x = 3; x <= 29; x += 1) { const y = 9 + i * 1.3 + Math.sin(x * 0.55 + i * 1.9) * 1.1 + Math.sin(x * 0.21 + i) * 0.8; x === 3 ? c.moveTo(x, y) : c.lineTo(x, y); } c.strokeStyle = i % 2 ? 'rgba(60,70,80,.55)' : 'rgba(250,252,255,.75)'; c.lineWidth = 0.6; c.stroke(); }
      c.restore();
      E(c, 10, 12.5, 3, 1); c.fillStyle = 'rgba(255,255,255,.4)'; c.fill();
      for (const [x, y] of [[23, 11], [8, 17]]) { L(c, [[x - 1.4, y], [x + 1.4, y]], '#fff', 0.6); L(c, [[x, y - 1.4], [x, y + 1.4]], '#fff', 0.6); }
    });
  },
};
// Paint a good; an unknown id paints a plain bale so the row never breaks (tests forbid it for real goods).
export function paintGood(c, gid) {
  (GOOD_GLYPHS[gid] || (k => bolt(k, '#8a7a5a', null)))(c);
  // Shade only the inked surface, at the resolution of the cached glyph.
  c.save();
  c.globalCompositeOperation = 'source-atop'; c.shadowColor = 'transparent';
  c.fillStyle = ramp(c, 5, 8, 26, 22, '#ffd68412','#ffedb466','#ffbe5300','#32152650','#100b1b91');
  c.fillRect(0, 0, 32, 32);
  if (c.canvas.width >= 64) {
    c.strokeStyle = '#25101b3d'; c.lineWidth = .14;
    c.beginPath();
    for (let i = -12; i < 32; i+=.68) { c.moveTo(i,32); c.lineTo(i+24,3); }
    c.stroke();
  }
  c.restore();
}
