// A town-specific two-colour print for the leather pannier. Only painted
// once when the goods tab opens. Its own seed never consumes a game roll.
import { RNG, hash } from '../core/rng.js';
import { Noise2 } from '../core/noise.js';
import { braid, rosette } from '../scenes/atelier.js';

export function drawCaravan(g, seed) {
  const r = new RNG(seed), n = new Noise2(hash(seed, 7));
  g.save();
  g.scale(g.canvas.width/640, g.canvas.height/280);
  const copper = '#c38946', gold = '#f5c97d', ink = '#21140f';
  function line(x, y, u, v, w, color) {
    g.lineWidth = w; g.strokeStyle = color;
    g.beginPath(); g.moveTo(x, y); g.lineTo(u, v); g.stroke();
  }
  const sun = r.float(280,430);
  g.fillStyle = gold; g.beginPath(); g.arc(sun,105,48,0,7); g.fill();
  for (let i=0; i<48; i++) {
    const a = i*Math.PI/24, dx = Math.cos(a), dy = Math.sin(a), s = i%2 ? 62 : 86;
    line(sun+dx*54,105+dy*54,sun+dx*s,105+dy*s,1.5,copper);
  }
  for (let i=0; i<3; i++) {
    g.beginPath(); g.moveTo(0,280);
    for (let x=0; x<=640; x+=2) {
      const h = 116 + i*39 - n.ridged(x/175,i*3.2,4)*54 + 24*Math.sin(x/171);
      g.lineTo(x,h);
    }
    g.lineTo(640,280); g.fillStyle = [copper,'#794125',ink][i]; g.fill();
    g.lineWidth = 1.2; g.strokeStyle = gold; g.stroke();
  }
  // An inn on a ridge, cypress trees, birds and a line of laden pack animals.
  for (let i=0;i<6;i++) {
    const x = 90+i*44, h = r.float(13,34);
    g.fillStyle = ink; g.fillRect(x,156-h,45,h+40);
    if (i%2 === 0) {
      g.beginPath(); g.arc(x+22,157-h,21,Math.PI,2*Math.PI); g.fill();
      line(x+22,139-h,x+22,124-h,2,ink);
    }
    for (let j=0;j<3;j++) {
      g.fillStyle = gold; g.fillRect(x+6+j*13,161-h,4,9);
    }
  }
  for (const x of [75,56,40,370,388,553,574,588]) {
    const h = r.float(20,51);
    g.fillStyle = ink; g.beginPath(); g.ellipse(x,195-h,7,h,.04,0,7); g.fill();
  }
  for (let i=0; i<7; i++) {
    const x = r.float(120,250), y = r.float(35,75);
    line(x-6,y-3,x,y,1.8,gold); line(x,y,x+7,y-4,1.8,gold);
  }
  for (let i=0;i<5;i++) {
    const x = 192+i*72, y = 220+5*Math.cos(i);
    g.fillStyle = gold; g.beginPath(); g.ellipse(x,y,22,9,0,0,7); g.fill();
    line(x+14,y,x+23,y-18,8,gold); line(x+22,y-18,x+33,y-16,7,gold);
    for (const dx of [-16,-10,11,16]) line(x+dx,y+4,x+dx+r.float(-6,6),y+21,3,gold);
    line(x-20,y-3,x-26,y+12,2,gold);
    g.fillRect(x-13,y-20,24,17);
    g.fillStyle = ink; g.fillRect(x-11,y-16,20,17);
    rosette(g,x-1,y-8,7,copper);
    if (i<4) line(x+32,y-15,x+54,220,1.6,gold);
  }
  braid(g,0,258,640,16);
  g.restore();
}
