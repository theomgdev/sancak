// The founding screen: the ground you stand on painted as the village it could become, what it asks of you, who
// comes with you, what the village will live on and what it will be called. Once the foundations are laid the same
// screen shows the work rising, day by day, while you camp at the stakes.
import { brush, fir } from '../gfx/folio.js';
import { ramp, rosette, braid } from '../scenes/atelier.js';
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
  const b=brush(c);
  const timber='#4a3023';
  // shadow on the ground, for whatever stands; a staked plot is only scratched into the turf
  if (stage !== 'stakes') { c.fillStyle = 'rgba(20,16,8,.22)'; c.beginPath(); c.ellipse(2, 1, 16, 3.5, 0, 0, Math.PI * 2); c.fill(); }
  if (stage === 'stakes') {
    c.fillStyle = 'rgba(96,68,38,.32)'; c.beginPath(); c.moveTo(-12, 0); c.lineTo(12, 0); c.lineTo(9, -5); c.lineTo(-9, -5); c.closePath(); c.fill();
    c.strokeStyle = '#5a4028'; c.lineWidth = 1.3;
    for (const [px, py, hh] of [[-9, -5, 4.5], [9, -5, 4.5], [-12, 0, 6], [12, 0, 6]]) { c.beginPath(); c.moveTo(px, py); c.lineTo(px, py - hh); c.stroke(); }
    c.strokeStyle = 'rgba(236,226,200,.85)'; c.lineWidth = 0.6;
    c.beginPath(); c.moveTo(-12, -4.5); c.lineTo(12, -4.5); c.lineTo(9, -8.5); c.lineTo(-9, -8.5); c.closePath(); c.stroke();
    b.line('#795032',2,-9,-2,7,-2);
    b.line('#edc488',.55,-9,-2.5,7,-2.5);
  } else if (stage === 'frame') {
    c.strokeStyle = '#7a5a36'; c.lineWidth = 1.6;
    for (const px of [-11, 0, 11]) { c.beginPath(); c.moveTo(px, 0); c.lineTo(px, -13); c.stroke(); }
    c.beginPath(); c.moveTo(-12, -13); c.lineTo(12, -13); c.stroke();
    c.beginPath(); c.moveTo(-12, -13); c.lineTo(0, -23); c.lineTo(12, -13); c.stroke();
    c.lineWidth = 1; c.beginPath(); c.moveTo(-6, -13); c.lineTo(-6, -18); c.moveTo(6, -13); c.lineTo(6, -18); c.stroke();
    for(const d of [-1,1]) {
      b.line(timber,1,d*11,-2,0,-13);
      b.line('#e8c186',.44,d*11,-12,d*11,0);
    }
    b.line('#9e7139',1.5,0,-23,0,-13);
  } else if(culture==='steppe') {
    b.fill(ramp(c,-15,0,15,0,'#725743',wall,'#f5e8c4','#9a7350'),
      'M-15 -10 Q-12 -17 0 -18 Q12 -17 15 -10 L14 0 Q0 4 -14 0Z',timber,.8);
    b.fill(null,'M-15 -10 Q0 -7 15 -10 M-14 -2 Q0 1 14 -2','#913e2b',1.25);
    for(let i=-2;i<=2;i++){
      b.line('#60321c8a',.45,i*2,-17,i*6,-9,i*6,-1);
      if(i)rosette(c,i*5.5,-5.4,1.85,'#9e412a');
    }
    b.dot('#573524',0,-17.8,4,1);
    b.box(timber,-3,-7.6,6,9);b.box('#b5834c',-2,-7,1.5,8);
  } else {
    const north=culture==='north', flat=culture==='desert';
    const tall=flat?17:north?12:15;
    b.poly('#37252254',-13,0,12,1,23,-4,7,-7);
    b.box(wall,-13,-tall,21,tall);
    b.box(b.grad(-tall,1,'#2c1c2288','#fae6a516','#432b2e57'),-13,-tall,21,tall);
    b.poly('#896548',8,-tall,16,-tall-3,16,-3,8,0);
    b.poly('#26182275',8,-tall,16,-tall-3,16,-tall,8,-tall+4);
    b.line(timber,.73,-13,-tall,-13,0,8,0,16,-3,16,-tall-3);
    for(let j=1;j<6;j++){
      const y=-j*tall/6;
      b.line('#5a382645',.57,-13,y,8,y,16,y-3);
      b.line('#fdebb63e',.45,-13,y+.55,8,y+.55);
    }
    b.box(timber,-5,-9,5.6,9);
    b.box('#91623b',-4.3,-7.8,2,7.8);
    for(const u of [-10,2.5]){
      b.box('#351e17',u,-tall+3,3.6,4);b.box('#efab59',u+.4,-tall+3.5,2.5,2.5);
      b.line(timber,.55,u+1.6,-tall+3,u+1.6,-tall+7);
      b.box('#e2ba7b',u-.5,-tall+7,4.5,.7);
    }
    if(flat){
      b.fill('#eacc9d','M-14 -18 L-6 -22 H17 L9 -18Z',timber,.6);
      b.box(roof,-14,-19,23,3);
      for(let i=-12;i<10;i+=4)b.box(timber,i,-16.8,1.6,1.8);
      b.box('#c5a274',11,-10,3,4);
    }else{
      for(const x of [-12,-6,1,7])b.box(timber,x,-tall,1,tall);
      c.save();c.translate(0,-tall);
      if(north)c.scale(1,1.25);
      b.fill('#553723','M8 1 L4 -10 L14 -13 L18 -3Z',timber,.65);
      const tiles=new Path2D('M-15 1 L-8 -10 L14 -13 L9 1Z');
      c.fillStyle=roof;c.fill(tiles);c.strokeStyle=timber;c.lineWidth=.8;c.stroke(tiles);
      c.save();c.clip(tiles);
      for(let i=0;i<6;i++){
        b.line('#321d20a6',.76,-16,-i*1.78,16,-i*2.12);
        b.line('#ffe1a858',.55,-16,.6-i*1.78,16,.6-i*2.12);
      }
      c.restore();b.line('#ecc38e',.68,-8,-10,14,-13,18,-3);
      b.box('#614033',-5,-15,3.7,6);b.box('#cc9865',-6,-16,5,1.4);
      c.restore();
    }
  }
  c.restore();
}
function tent(c, x, y, s, col) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.fillStyle = 'rgba(20,16,8,.2)'; c.beginPath(); c.ellipse(1, 0.5, 9, 2.2, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = col; c.strokeStyle = 'rgba(40,30,20,.7)'; c.lineWidth = 0.8 / s;
  c.beginPath(); c.moveTo(-8, 0); c.lineTo(0, -11); c.lineTo(8, 0); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = 'rgba(30,22,14,.55)'; c.beginPath(); c.moveTo(-2, 0); c.lineTo(0, -6); c.lineTo(2, 0); c.closePath(); c.fill();
  const b=brush(c);
  b.fill('#46253044','M0 -11 L4 0 H8Z');
  b.line('#8a5031',.55,-10,0,0,-11,10,0);
  b.line('#753923',.92,-6,-2,-2,-2);
  b.line('#753923',.92,2,-2,6,-2);
  c.restore();
}
function logs(c, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s, s);
  for (let row = 0; row < 3; row++) for (let k = 0; k < 3 - row; k++) {
    const cx = -6 + row * 3 + k * 6, cy = -3 - row * 5;
    c.fillStyle = ramp(c,cx,cy-2.4,cx,cy+2.4,'#c39154','#704128','#382319');
    c.fillRect(cx - 7, cy - 2.4, 14, 4.8);
    c.fillStyle = '#c8a070'; c.beginPath(); c.ellipse(cx + 7, cy, 1.6, 2.4, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(40,28,16,.8)'; c.lineWidth = 0.6; c.stroke();
    c.beginPath();c.ellipse(cx+7,cy,.73,1.31,0,0,Math.PI*2);c.stroke();
  }
  c.restore();
}
// layout of the six plots, back to front, and the camp around them
const PLOTS = [[0.27, 0.60, 1.0], [0.53, 0.58, 0.95], [0.75, 0.63, 1.02], [0.16, 0.77, 1.25], [0.42, 0.83, 1.32], [0.67, 0.86, 1.38]];
export function paintSite(c, width, height, { biome = 'plains', culture = 'west', prog = 0, water = false, color = '#8a3a2a', seed = 1, planning = false } = {}) {
  const rng = new RNG(seed), sky = SKY[biome] || SKY.plains, base = BIOMES[biome]?.color || BIOMES.plains.color;
  const w=420,h=250, hz=h*.46;
  c.save(); c.scale(width/w,height/h);
  const b=brush(c), r=new RNG(hash(seed,555));
  const high=['hills','snow','taiga'].includes(biome), dunes=['desert','oasis','steppe'].includes(biome);
  let gr = c.createLinearGradient(0, 0, 0, hz); gr.addColorStop(0, sky[0]); gr.addColorStop(1, sky[1]);
  c.fillStyle = gr; c.fillRect(0, 0, w, hz + 2);
  const sun=88+r.next()*220;
  b.glow(sun,55,101,'#ffebbc',.85); b.dot('#fff4c9',sun,55,16);
  for(let j=0;j<9;j++){
    const x=r.next()*w,y=15+r.next()*51;
    b.at(x,y,.45+r.next(),()=>{
      b.fill('#fff2d340','M-48 2 Q-13 0 -7 -3 Q0 -8 9 -4 Q16 -4 18 -2 L50 2 Q0 4 -48 2');
      b.line('#ffefd66b',.86,-21,4,14,4);
    });
  }
  for(let j=0;j<5;j++)b.at(sun+32+j*8,39+Math.sin(j)*5,.6+r.next()*.49,()=>{
    b.fill(null,'M-4 0 Q-1 -1 0 2 Q1 -1 5 -1','#503a318a',.95);
  });
  // Each illuminated facet follows the very same skyline as its shady side.
  for(let k=0;k<3;k++){
    const height=(high?66:dunes?26:44)*(1-k*.32);
    const crest=x=>hz-height*(.79+.21*Math.sin(seed%13+x*.047+k*2)+.16*Math.sin(x*.107+k)+.037*Math.sin(x*.37));
    const ridges=[];
    for(let x=0;x<=w;x+=3)ridges.push(x,crest(x)+r.next()*(dunes?.65:2.5));
    b.poly(rgb(mix(base,[.46,.49,.57],.8-.22*k)),0,hz,...ridges,w,hz);
    c.save();c.clip();
    for(let i=0;i<ridges.length-2;i+=2){
      const x=ridges[i],y=ridges[i+1],dy=ridges[i+3]-y;
      if(dy<0)b.poly(high?'#fce3bb68':'#ffeac14c',x,y,x+3,y+dy,x-7,y+12,x-13,y+r.next()*22);
      if(high&&k===0&&y<61)b.poly('#fbeedea8',x,y,x+3,y+dy,x-3,y+4+r.next()*8);
    }
    b.box(b.grad(hz-height*1.5,hz,'#fff0e000','#fae4c280'),0,0,w,hz);
    c.restore();
  }
  gr = c.createLinearGradient(0, hz, 0, h); gr.addColorStop(0, rgb(mix(base, [0.9, 0.88, 0.8], 0.25))); gr.addColorStop(1, rgb(mix(base, [0.1, 0.08, 0.05], 0.25)));
  c.fillStyle = gr; c.fillRect(0, hz, w, h - hz);
  b.box(b.grad(hz,h,'#efc88c35','#58362a25','#30171759'),0,hz,w,h-hz);
  for(let i=0;i<340;i++){
    const x=r.next()*w,y=hz+r.next()*(h-hz);
    b.dot(i%2?'#32161419':'#ffe9a625',x,y,.5+r.next()*13,.23+r.next()*1.1);
  }
  const road='M143 115 C135 143 46 155 174 164 S238 211 203 250 H250 C284 170 228 165 168 159 S140 134 150 115';
  b.fill(b.grad(hz,h,'#d7b67f8c','#ddb276b9','#bb8047bc'),road,'#47251e4f',1);
  b.fill(null,'M144 115 C123 145 64 151 167 162 S253 200 211 250 M235 250 Q259 206 238 187','#8247206e',1.6);
  // Ripples and the reflection are confined to the water. Trees come later.
  if(water){
    const shore=new Path2D('M0 154 C51 164 31 209 76 250 H0Z');
    c.strokeStyle='#4231288a';c.lineWidth=6;c.stroke(shore);
    c.strokeStyle='#efdbad';c.lineWidth=2;c.stroke(shore);
    c.fillStyle=b.grad(154,250,'#99b3ac','#517b85','#355765');c.fill(shore);
    c.save();c.clip(shore);
    for(let i=0;i<130;i++){
      const x=r.next()*74,y=154+r.next()*96;
      b.line(i%2?'#fdf5cc84':'#25394388',.38+r.next(),x,y,x-2-r.next()*12,y+.6);
    }
    c.restore();
  }
  // the fields: wild grass at first, ploughed strips once half the work is done
  const fieldTone = prog >= 0.5 ? mix(base, [0.42, 0.32, 0.18], 0.55) : mix(base, [0.6, 0.6, 0.35], 0.15);
  if(prog>=.5)for (let k = 0; k < 4; k++) {
    const x0 = w * (0.52 + k * 0.11), x1 = x0 + w * 0.1;
    c.fillStyle = rgb(mix(fieldTone, [1, 1, 1], (k % 2) * 0.06));
    c.beginPath(); c.moveTo(x0, hz + 3); c.lineTo(x1, hz + 3); c.lineTo(x1 + w * 0.04, hz + h * 0.09); c.lineTo(x0 + w * 0.03, hz + h * 0.09); c.closePath(); c.fill();
    if (prog >= 0.5) { c.strokeStyle = 'rgba(40,28,14,.25)'; c.lineWidth = 0.6; for (let f = 1; f < 5; f++) { const t = f / 5; c.beginPath(); c.moveTo(x0 + (x1 - x0) * t, hz + 3); c.lineTo(x0 + w * 0.03 + (x1 + w * 0.01 - x0) * t, hz + h * 0.09); c.stroke(); } }
  }
  for(let k=0;k<140;k++){
    const x=rng.next()*w, y=hz+8+rng.next()*(h-hz-8), s=.45+(y-hz)/h*2;
    if((water&&x<12+(y-154)*.7)||(y>177&&x>192&&x<266) ||(y<140&&x>210&&prog>=.5))continue;
    b.dot('#3a291940',x+1,y,3*s,.6*s);
    if(k%4===1){
      b.poly('#6d5b40',x-2*s,y,x,y-1.3*s,x+2*s,y);
      b.line('#e2c595',.52,x-2*s,y,x,y-1.3*s);
    }else for(let i=-2;i<3;i++)b.line(i%2?'#4a4126a1':'#dbbb6eb8',.6*s,x,y,x+i*s,y-(1+rng.next()*3)*s);
  }
  // Along the edge of the meadow, light catches the crowns and the outer boughs.
  if(!['desert','steppe'].includes(biome)){
    for(let k=0;k<17;k++){
      const x=k%2?8+r.next()*102:331+r.next()*92, y=hz+3+k*.83;
      const size=.54+r.next()*.65+k*.033;
      b.dot('#39221e52',x+4,y,9*size,1.6*size);
      if(biome==='oasis')b.at(x,y,size,()=>{
        b.line('#66412a',2,0,0,2,-10,1,-17);
        for(let j=-2;j<=2;j++)b.at(1,-17,1,()=>{
          b.fill('#435523','M0 0 Q-5 -10 2 -12 Q0 -10 1 -6 L-1 -7 L1 -4Z');
          b.line('#b4a751',.61,0,0,-1,-6,0,-10);
        },j*.93);
      });
      else if(['snow','taiga'].includes(biome))fir(b,x,y,26*size,'#30433d',biome==='snow');
      else b.at(x,y,size,()=>{
        b.line('#472e21',1.8,0,0,0,-12);
        b.line('#472e21',1.1,-6,-11,0,-6,5,-10);
        for(let i=0;i<9;i++){
          const a=2.4*i, u=Math.sin(a)*5, v=-13+Math.cos(a)*5;
          b.dot('#354427',u,v,4.5,4);
          b.dot(i%2?'#707538':'#536431',u-.7,v-1.4,3.7,3.1);
          b.dot('#e5c26885',u-1.4,v-3,1.5,.79);
        }
      });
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
    b.at(x,y,s,()=>{
      b.dot('#45302169',2,0,6,1.3); b.line('#edc271',.7,-.48,-38,-.48,-1);
      b.star(0,-39,2.4,'#ecc681');
      b.poly('#29141d56',1,-36,8,-35,5,-26,11,-21,1,-22);
      rosette(c,6.3,-29.4,4.5);braid(c,.7,-24.6,11,1.9);
    });
  } });
  // the cookfire and its smoke while people still live under cloth
  if (tents) items.push({ y: 0.72, draw: () => {
    const x = w * 0.57, y = h * 0.72, s = 1.1 * h / 230;
    c.fillStyle = '#5a4a3a'; for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; c.beginPath(); c.arc(x + Math.cos(a) * 5 * s, y + Math.sin(a) * 1.6 * s, 1.4 * s, 0, Math.PI * 2); c.fill(); }
    b.at(x,y,s,()=>{
      b.glow(0,-3,16,'#f98a11',.84);
      b.line('#512416',2,-4,1,3,-1);b.line('#5c2b19',2,-3,-1,4,1);
      b.fill('#c44913','M-3 0 Q-5 -2 -3 -6 L-2 -3 Q1 -5 0 -11 Q4 -8 2 -4 L4 -6 Q5 -1 3 0Z');
      b.fill('#ffdb71','M-2 0 Q0 -2 1 -6 L2 -1Z');
      b.fill(b.grad(-51,-9,'#fff3d800','#ebd8bb58'),'M0 -9 C-3 -23 24 -18 11 -36 Q3 -44 24 -52 Q13 -42 22 -33 C29 -19 3 -20 0 -9');
    });
  } });
  items.sort((a, b) => a.y - b.y).forEach(i => i.draw());
  // a soft vignette at the edges, like an illumination
  gr = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(10,8,4,.55)'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
  c.restore();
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
