// Parchment atlas tile painter. Pure function of (world, tile) so it runs in a worker
// or on the main thread. Produces RGBA pixels plus a list of map glyphs (mountains, trees,
// reeds, dunes, waves) that the atlas renderer draws on top as hand-inked symbols.
import { BIOMES } from '../world/worldgen.js';
import { hash01 } from '../core/rng.js';

export const TILE_PX = 64;

const PAPER = [222, 205, 165];
const INK = [58, 42, 26];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// biome base colours: the 3D palette pulled toward old paper
const BIOME_RGB = {};
for (const [k, v] of Object.entries(BIOMES)) BIOME_RGB[k] = mix(v.color.map(c => c * 255), PAPER, 0.42);
BIOME_RGB.forest = mix([92, 112, 62], PAPER, 0.25);
BIOME_RGB.taiga = mix([78, 96, 70], PAPER, 0.25);
BIOME_RGB.snow = [214, 222, 226];
BIOME_RGB.mountain = mix([150, 132, 108], PAPER, 0.3);
BIOME_RGB.desert = mix([222, 186, 120], PAPER, 0.35);
BIOME_RGB.steppe = mix([196, 180, 112], PAPER, 0.35);
BIOME_RGB.marsh = mix([110, 122, 88], PAPER, 0.3);

const SEA_DEEP = [70, 102, 112], SEA_SHALLOW = [132, 160, 158], RIVER = [78, 112, 126];

// level L: one pixel = 2^L world units; tile covers TILE_PX * 2^L units.
export function paintTile(world, tx, ty, L) {
  const N = TILE_PX, ps = 2 ** L, size = N * ps;
  const x0 = tx * size, y0 = ty * size;
  const H = new Float32Array((N + 2) * (N + 2));
  const at = (i, j) => H[(j + 1) * (N + 2) + (i + 1)];
  for (let j = -1; j <= N; j++) for (let i = -1; i <= N; i++) {
    H[(j + 1) * (N + 2) + (i + 1)] = world.height(x0 + (i + 0.5) * ps, y0 + (j + 0.5) * ps);
  }
  const px = new Uint8ClampedArray(N * N * 4);
  const seed = world.seed >>> 0;
  // realm ids on a coarse grid for border inking
  const RG = 4, rn = N / RG + 1;
  const realm = new Array(rn * rn);
  for (let j = 0; j < rn; j++) for (let i = 0; i < rn; i++) realm[j * rn + i] = world.realmAt(x0 + i * RG * ps, y0 + j * RG * ps).id;
  const contourStep = L <= 1 ? 5 : L <= 3 ? 8 : 14;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const wx = x0 + (i + 0.5) * ps, wy = y0 + (j + 0.5) * ps;
      const h = at(i, j);
      let c;
      if (h < 0) {
        const river = world.isRiver(wx, wy);
        if (river) {
          c = RIVER.slice();
          const cr = world.crossing ? world.crossing(wx, wy) : 'deep';
          if (cr === 'ford') { c = mix(RIVER, [196, 178, 132], 0.38); if (hash01(Math.floor(wx / Math.max(2, ps * 2)), Math.floor(wy / Math.max(2, ps * 2)), seed, 7) > 0.8) c = mix(c, PAPER, 0.35); }
          else if (cr === 'bridge' && (!world.bridgeOn || world.bridgeOn(wx, wy, Math.max(1.1, ps * 0.8)))) { c = mix(RIVER, [132, 96, 58], 0.5); if (((Math.floor(wx / Math.max(3, ps * 1.5)) + Math.floor(wy / Math.max(3, ps * 1.5))) & 1) === 0) c = mix(c, INK, 0.25); }
        }
        else {
          const t = clamp(-h / 14, 0, 1);
          c = mix(SEA_SHALLOW, SEA_DEEP, Math.sqrt(t));
          // engraved wave hatching on open water
          const wv = Math.sin((wx * 0.9 + Math.sin(wy * 0.05) * 18) / (3 * Math.max(1, ps * 0.6)));
          if (t > 0.25 && wv > 0.93) c = mix(c, [210, 220, 210], 0.18);
        }
        // coastline ink
        if (!river && (at(i - 1, j) >= 0 || at(i + 1, j) >= 0 || at(i, j - 1) >= 0 || at(i, j + 1) >= 0)) c = mix(c, INK, 0.55);
      } else {
        const b = world.biome(wx, wy, h);
        c = (BIOME_RGB[b] || PAPER).slice();
        // elevation tint
        if (h > 30) c = mix(c, BIOME_RGB.mountain, clamp((h - 30) / 22, 0, 0.7));
        if (h > 50) c = mix(c, [240, 236, 228], clamp((h - 50) / 10, 0, 0.8));
        // hillshade (light from north-west)
        const dx = at(i + 1, j) - at(i - 1, j), dy = at(i, j + 1) - at(i, j - 1);
        const slope = (-dx * 0.7 - dy * 0.7) / (2 * ps);
        const sh = 1 + Math.tanh(slope * 0.7) * 0.24;
        c = [c[0] * sh, c[1] * sh, c[2] * sh];
        // contour lines
        // contour lines, dropped where they would crowd closer than ~3px (steep slopes read by shading instead)
        const cs = h > 40 ? contourStep * 2 : contourStep;
        const grad = Math.hypot(dx, dy) / 2;
        const k = Math.floor(h / cs);
        if (h > 2 && grad < cs / 3 && (Math.floor(at(i + 1, j) / cs) !== k || Math.floor(at(i, j + 1) / cs) !== k)) c = mix(c, INK, 0.2);
      }
      // paper fibre
      const n = hash01(Math.floor(wx / Math.max(1, ps)), Math.floor(wy / Math.max(1, ps)), seed, 3) - 0.5;
      const f = 1 + n * 0.07;
      // realm border: dotted ink line
      const ri = Math.min(rn - 2, (i / RG) | 0), rj = Math.min(rn - 2, (j / RG) | 0);
      const r0 = realm[rj * rn + ri];
      if (h >= 0 && (r0 !== realm[rj * rn + ri + 1] || r0 !== realm[(rj + 1) * rn + ri])) {
        const fx = (i % RG) / RG, fy = (j % RG) / RG;
        const edgeX = r0 !== realm[rj * rn + ri + 1] && Math.abs(fx - 0.5) < 0.26;
        const edgeY = r0 !== realm[(rj + 1) * rn + ri] && Math.abs(fy - 0.5) < 0.26;
        if ((edgeX || edgeY) && ((i + j) & 3) < 2) c = mix(c, [128, 40, 32], 0.55);
      }
      const o = (j * N + i) * 4;
      px[o] = c[0] * f; px[o + 1] = c[1] * f; px[o + 2] = c[2] * f; px[o + 3] = 255;
    }
  }
  // glyphs on a jittered grid (only for detailed levels)
  const glyphs = [];
  if (L <= 3) {
    const step = 6 * Math.max(1, ps * 0.7);
    for (let gy = Math.floor(y0 / step); gy * step < y0 + size; gy++) {
      for (let gx = Math.floor(x0 / step); gx * step < x0 + size; gx++) {
        const jx = hash01(gx, gy, seed, 11), jy = hash01(gx, gy, seed, 12);
        const wx = (gx + jx) * step, wy = (gy + jy) * step;
        if (wx < x0 || wy < y0 || wx >= x0 + size || wy >= y0 + size) continue;
        const h = world.height(wx, wy);
        if (h < 0.5) continue;
        const r = hash01(gx, gy, seed, 13);
        if (h > 42) { if (r < 0.55 + clamp((h - 42) / 20, 0, 0.4)) glyphs.push([1, wx, wy, 0.8 + (h - 42) / 18 + r * 0.4]); continue; }
        if (h > 30) { if (r < 0.22) glyphs.push([2, wx, wy, 0.7 + r]); continue; }
        const b = world.biome(wx, wy, h);
        if (b === 'forest' || b === 'taiga') { if (r < world.treeDensity(wx, wy, b) * 0.95) glyphs.push([b === 'taiga' ? 4 : 3, wx, wy, 0.75 + r * 0.5]); }
        else if (b === 'marsh') { if (r < 0.35) glyphs.push([5, wx, wy, 0.8 + r * 0.4]); }
        else if (b === 'desert') { if (r < 0.12) glyphs.push([6, wx, wy, 0.8 + r * 0.6]); }
        else if (b === 'plains' || b === 'hills' || b === 'oasis') { if (r < world.treeDensity(wx, wy, b) * 0.6) glyphs.push([3, wx, wy, 0.6 + r * 0.4]); }
      }
    }
  }
  return { px, glyphs };
}
