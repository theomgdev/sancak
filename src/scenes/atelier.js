// Shared ornaments and scenery. Work in local units, bake the costly pieces
// into the scene's existing static layers. No simulation RNG or external art.
import { RNG, hash } from '../core/rng.js';

export function ramp(g, x, y, u, v, ...colors) {
  const grad = g.createLinearGradient(x, y, u, v);
  colors.forEach((c, i) => grad.addColorStop(i / (colors.length - 1), c));
  return grad;
}

export function rosette(g, x, y, r, metal = '#eac277', ink = '#572b20') {
  g.save(); g.translate(x, y); g.scale(r, r);
  g.fillStyle = metal;
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8, d = i % 2 ? .59 : 1;
    g.lineTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  g.closePath(); g.fill();
  g.fillStyle = ink; g.beginPath(); g.arc(0, 0, .4, 0, 7); g.fill();
  g.fillStyle = metal; g.fillRect(-.14, -.14, .28, .28);
  g.restore();
}

export function braid(g, x, y, w, h, col = '#d6a658') {
  const n = Math.max(1, Math.round(w / (h * 1.7))), dx = w / n;
  g.save(); g.translate(x, y);
  g.fillStyle = '#27142079'; g.fillRect(0, 0, w, h);
  g.fillStyle = col; g.fillRect(0, 0, w, h * .13); g.fillRect(0, h * .87, w, h * .13);
  g.lineWidth = h * .115; g.strokeStyle = col;
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const l = i * dx;
    g.moveTo(l, h * .5); g.lineTo(l + dx * .5, 0); g.lineTo(l + dx, h * .5);
    g.lineTo(l + dx * .5, h); g.lineTo(l, h * .5);
    g.fillRect(l + dx * .43, h * .4, dx * .14, h * .2);
  }
  g.stroke(); g.restore();
}

// Model a house in three dimensions. Each planar face gets its own local
// coordinate frame under the oblique projection. Roof pitch, overhang, eaves,
// window bays and floor beams keep their proportions at every scale.
export function house(g, seed, x, y, width, height, roof, day) {
  const rng = new RNG(seed);
  const flat = roof === 'flat', steep = roof === 'slate' || roof === 'turf';
  const yaw = rng.float(.23, .64), cs = Math.cos(yaw), sn = Math.sin(yaw), d = 64;
  const pitch = flat ? 4 : steep ? 63 : 37, rise = .12;
  const project = (u, v, z) => [u * cs + z * sn, -v + (u * sn - z * cs) * rise];
  const face = (a, b, c, paint) => {
    g.save();
    g.transform((b[0]-a[0])/100, (b[1]-a[1])/100, (c[0]-a[0])/100, (c[1]-a[1])/100, a[0], a[1]);
    paint(); g.restore();
  };
  const wall = (side) => {
    g.fillStyle = side ? '#805b42' : rng.pick(['#d7b180','#e3c89d','#bb965f','#dab485']);
    g.fillRect(0, 0, 101, 100);
    g.fillStyle = ramp(g, 0, 0, 0, 100, '#270e0b97','#64321610','#45271d99');
    g.fillRect(0, 0, 101, 100);
    for (const v of [0, 48, 91]) {
      g.fillStyle = '#47281c'; g.fillRect(0, v, 101, 4);
      g.fillStyle = '#edcc913d'; g.fillRect(0, v, 101, 1);
    }
    for (let i = 0; i < 4; i++) {
      g.fillStyle = '#523427'; g.fillRect(i * 32, 0, 3.6, 100);
      if (i === 3) break;
      for (const v of [15, 59]) {
        const u = i * 32 + 9;
        g.fillStyle = '#322023'; g.fillRect(u, v, 17, 23);
        g.fillStyle = day < .47 && rng.chance(.6) ? '#ffbf58' : '#212028';
        g.fillRect(u + 2, v + 2, 13, 18);
        g.fillStyle = '#704329'; g.fillRect(u + 7, v, 2, 21);
        g.fillRect(u, v + 8, 17, 2); g.fillRect(u - 3, v + 22, 23, 3);
        g.fillStyle = '#eed5a0'; g.fillRect(u - 3, v + 22, 23, .85);
      }
    }
  };
  g.save(); g.translate(x, y); g.scale(width / 100, height / 100);
  const A = project(0, 100, 0), B = project(100, 100, 0), C = project(100, 100, d);
  face(B, C, project(100, 0, 0), () => wall(true));
  face(A, B, project(0, 0, 0), () => wall(false));
  const peak = project(100, 100 + pitch, d / 2);
  g.fillStyle = '#6c4229'; g.beginPath(); g.moveTo(...B); g.lineTo(...peak); g.lineTo(...C); g.fill();
  g.strokeStyle = '#40251c'; g.lineWidth = 3; g.stroke();
  face(project(-5, 100 + pitch, d/2), project(105, 100 + pitch, d/2), project(-5, 97, -6), () => {
    g.fillStyle = flat ? '#c3a16c' : steep ? '#474448' : rng.pick(['#ad5233','#7c3728','#a06c46']);
    g.fillRect(0, 0, 100, 100);
    for (let j = 0; j < 10; j++) {
      g.fillStyle = '#210d1460'; g.fillRect(0, j*10+7, 100, 3);
      g.fillStyle = '#ffe0a237'; g.fillRect(0, j*10, 100, 1.6);
      for (let i = j % 2; i < 23; i++) g.fillRect(i*4.3, j*10, 1, 7);
    }
    g.fillStyle = '#3a2020'; g.fillRect(0, 95, 100, 6);
  });
  g.restore();
}

export function skyline(g, seed, left, right, floor, scale, roof, day) {
  for (let row = 0; row < 2; row++) {
    const rng = new RNG(hash(seed, 691 + row));
    g.save(); g.globalAlpha = (row ? .94 : .62) * (.53 + day * .47);
    for (let x = left - 70; x < right; ) {
      const w = rng.float(94, 158) * scale;
      const h = rng.float(100, 170) * scale + (row ? 0 : 74 * scale);
      house(g, hash(seed, x | 0, row), x, floor, w, h, roof, day);
      x += w * rng.float(.82, 1.02);
    }
    g.restore();
  }
}

// Rim light and reflected ground light across a curved textile or metal plate.
// The caller supplies an active closed path.
export function volume(g, x, y, width, metal = false) {
  g.fillStyle = ramp(g, x, y, x + width, y + width * .12, ...(metal
    ? ['#0d1a2ddd','#d2e0f352','#fff6dddb','#71778952','#222135b5','#e7b57599']
    : ['#160e1ec9','#19112322','#ffdd9d32','#30152944','#160f23a6','#ffe8a33d']));
  g.fill();
}

// Integrate a strip of equal-length fabric segments in the horizontal plane.
// The free edge trails the wind. The same normal controls foreshortening,
// projected depth and the highlight, so a fold never stretches its embroidery.
export function pennant(g, x, y, w, h, phase, field, thread) {
  const n = 16;
  let left = x, top = y, depth = 0;
  for (let i = 1; i <= n; i++) {
    const u = i / n;
    const angle = (.2 + .62*u) * Math.sin(phase - 8*u) + .17*Math.cos(phase*.72 - u*13);
    const nx = Math.sin(angle), dx = Math.cos(angle)*w/n;
    depth += nx*w/n;
    const right = left + dx, bottom = y + depth*.36 + h*u*(.14 + .16*Math.sin(phase - u*5));
    g.save(); g.translate(left, top);
    g.transform(1, (bottom-top)/dx, 0, 1-depth/(w*3), 0, 0);
    g.fillStyle = field; g.fillRect(0,0,dx+.65,h);
    g.fillStyle = thread;
    g.fillRect(0,h*.42,dx+.65,h*.16);
    g.fillRect(0,h*.06,dx+.65,h*.038);
    g.fillRect(0,h*.9,dx+.65,h*.038);
    g.globalAlpha = Math.abs(nx)*.58;
    g.fillStyle = nx > 0 ? '#ffd58e' : '#160719'; g.fillRect(0,0,dx+.4,h);
    g.restore();
    left = right; top = bottom;
  }
  rosette(g,x+w*.24,y+h*.50,h*.27,thread,field);
}
