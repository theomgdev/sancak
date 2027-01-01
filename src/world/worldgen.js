// Infinite deterministic world: terrain, biomes, rivers, realms and settlement sites.
// Pure functions of (seed, x, y). No state here — the simulation layers state on top.
import { Noise2 } from '../core/noise.js';
import { hash, hash01, RNG, clamp, smooth } from '../core/rng.js';
import { CULTURES, CULTURE_IDS, makePlaceName } from '../data/cultures.js';

export const CHUNK = 128;          // render/terrain chunk size (world units)
export const REALM_CELL = 900;     // one kingdom seed per cell
export const TOWN_CELL = 300, CASTLE_CELL = 230, VILLAGE_CELL = 88, HIDEOUT_CELL = 240;
export const SEA_LEVEL = 0;
// river banks are levelled around a settlement: [kind, grid cell, grid offset, flat radius, fade-out radius]
// probe offsets nearest first, for finding the river beside a town; and how near a bridge deck counts as on it
const BRIDGE_PROBE = []; for (let i = -50; i <= 50; i += 2) for (let j = -50; j <= 50; j += 2) BRIDGE_PROBE.push([i, j]);
BRIDGE_PROBE.sort((a, b) => a[0] * a[0] + a[1] * a[1] - b[0] * b[0] - b[1] * b[1]);
export const BRIDGE_REACH = 6;
// how each people bridges a river: stone arches, pointed arches, timber trestles, or a road of boats
export const BRIDGE_STYLE = { west: 'stone', empire: 'stone', highland: 'stone', desert: 'pointed', north: 'timber', forest: 'timber', steppe: 'boats' };
// deck height (world height units) at fraction t along a bridge: a hump for arches and trestles; a road of
// boats rides the water, with a plank gangway down from each bank
export function bridgeDeckAt(b, t) {
  t = clamp(t, 0, 1);
  if (b.style === 'boats') {
    const s = t * b.len, e = 2.6, low = 0.45;
    return s < e ? b.h0 + (low - b.h0) * (s / e) : s > b.len - e ? low + (b.h1 - low) * ((s - (b.len - e)) / e) : low;
  }
  return b.h0 + (b.h1 - b.h0) * t + b.rise * 4 * t * (1 - t);
}
const LEVELLED = [['town', TOWN_CELL, 0, 15, 22], ['castle', CASTLE_CELL, 0.5, 10, 15], ['village', VILLAGE_CELL, 0, 10, 15]];

export const BIOMES = {
  sea: { name: 'Deniz', color: [0.12, 0.22, 0.30], speed: 0 },
  beach: { name: 'Kıyı', color: [0.78, 0.72, 0.55], speed: 0.9 },
  plains: { name: 'Ova', color: [0.45, 0.55, 0.27], speed: 1 },
  steppe: { name: 'Bozkır', color: [0.66, 0.62, 0.36], speed: 1.08 },
  desert: { name: 'Çöl', color: [0.84, 0.71, 0.47], speed: 0.82 },
  oasis: { name: 'Vaha', color: [0.42, 0.55, 0.30], speed: 1 },
  forest: { name: 'Orman', color: [0.22, 0.38, 0.17], speed: 0.72 },
  taiga: { name: 'Tayga', color: [0.24, 0.34, 0.24], speed: 0.7 },
  snow: { name: 'Karlı Düzlük', color: [0.88, 0.9, 0.92], speed: 0.6 },
  marsh: { name: 'Bataklık', color: [0.30, 0.38, 0.25], speed: 0.55 },
  hills: { name: 'Tepeler', color: [0.48, 0.50, 0.30], speed: 0.8 },
  mountain: { name: 'Dağlar', color: [0.50, 0.47, 0.42], speed: 0.35 },
  river: { name: 'Nehir', color: [0.18, 0.32, 0.40], speed: 0.45 },
};

export const CROSSING_SPEED = { bridge: 1, ford: 0.55, deep: 0.2 };
export const CROSSING_TR = { bridge: 'Köprü', ford: 'Sığlık', deep: 'Derin su' };

export class World {
  constructor(seed = 1337) {
    this.seed = seed >>> 0;
    this.nC = new Noise2(hash(seed, 1));   // continents
    this.nT = new Noise2(hash(seed, 2));   // terrain detail
    this.nM = new Noise2(hash(seed, 3));   // mountains
    this.nR = new Noise2(hash(seed, 4));   // rivers
    this.nW = new Noise2(hash(seed, 5));   // warp
    this.nClim = new Noise2(hash(seed, 6)); // temperature
    this.nMoist = new Noise2(hash(seed, 7));
    this.nB = new Noise2(hash(seed, 8));   // borders
    this.nF = new Noise2(hash(seed, 9));   // shallow stretches of rivers (fords)
    this._bridgeCache = new Map(); this._siteBridges = new Map();
    this.bridgesOut = new Set(); this.bridgeVersion = 0; // sites whose bridge a flood has carried away (set from the game)
    this._realmCache = new Map();
    this._siteCache = new Map();
    // Direct-mapped tile cache. Tags prevent distant cells colliding on long voyages.
    this._riverGradients = new Float64Array(256 * 256 * 3);
  }

  // --- terrain -----------------------------------------------------------
  // Returns elevation in world height units: <0 water, 0..~60 land.
  rawHeight(x, y) {
    const wx = x + this.nW.fbm(x / 900, y / 900, 3) * 260;
    const wy = y + this.nW.fbm(x / 900 + 31, y / 900 - 17, 3) * 260;
    const cont = this.nC.fbm(wx / 5200, wy / 5200, 4) * 0.9 + 0.32; // bias to land
    const det = this.nT.fbm(wx / 420, wy / 420, 5);
    const mmask = smooth(0.05, 0.45, this.nM.fbm(wx / 1900 + 9, wy / 1900 - 4, 3));
    const ridge = this.nM.ridged(wx / 520, wy / 520, 5);
    let h = cont * 30 + det * 7 + mmask * ridge * ridge * 55;
    return h;
  }
  signedRiver(x, y) {
    const wx = x + this.nW.fbm(x / 600 - 50, y / 600 + 50, 3) * 140;
    const wy = y + this.nW.fbm(x / 600 + 77, y / 600 + 13, 3) * 140;
    return this.nR.fbm(wx / 1700, wy / 1700, 3);
  }
  riverValue(x, y) { return Math.abs(this.signedRiver(x, y)); }
  // Approximate world-space river distance from the local rate of change.
  // Bilinear interpolation keeps the width continuous across cache cells.
  riverGradient(i, j) {
    const key = ((i & 255) + ((j & 255) << 8)) * 3, cache = this._riverGradients;
    if (cache[key] === i && cache[key+1] === j && cache[key+2]) return cache[key+2];
    const x = i * 24, y = j * 24;
    const dx = this.signedRiver(x+14,y) - this.signedRiver(x-14,y);
    const dy = this.signedRiver(x,y+14) - this.signedRiver(x,y-14);
    const value = Math.hypot(dx,dy) / 28;
    cache[key] = i; cache[key+1] = j; cache[key+2] = value;
    return value;
  }
  riverRate(x, y) {
    const u = x/24, v = y/24, i = Math.floor(u), j = Math.floor(v);
    const a = this.riverGradient(i,j)*(1-u+i) + this.riverGradient(i+1,j)*(u-i);
    const b = this.riverGradient(i,j+1)*(1-u+i) + this.riverGradient(i+1,j+1)*(u-i);
    return Math.max(.0015, a*(1-v+j) + b*(v-j));
  }
  height(x, y, sampleStep = 0) {
    const h = this.naturalHeight(x, y, false, sampleStep);
    // only land the river has cut into; the water itself stays where it is
    if (h <= 0.3 || !this._carved) return h;
    return this.levelled(x, y, h);
  }
  levelled(x, y, h) {
    let out = h;
    for (const [kind, cell, off, flat, fade] of LEVELLED) {
      for (let ci = Math.floor((x - fade) / cell - off); ci <= Math.floor((x + fade) / cell - off); ci++)
        for (let cj = Math.floor((y - fade) / cell - off); cj <= Math.floor((y + fade) / cell - off); cj++) {
          const st = this.siteInCell(kind, ci, cj);
          if (!st || st.h <= out) continue;
          const d = Math.hypot(st.x - x, st.y - y);
          if (d < fade) out += (st.h - out) * smooth(fade, flat, d);
        }
    }
    return out;
  }
  // the land as the rivers leave it; settlement sites are chosen on this
  // Carving fades out as the river climbs into high ground (a hard cut-off left sheer walls there).
  // `siting` keeps the old hard cut-off, so towns, bridges and saved games stay where they were.
  naturalHeight(x, y, siting = false, sampleStep = 0) {
    const raw = this.rawHeight(x, y);
    let h = raw;
    this._carved = false;
    if (h > 0 && h < (siting ? 34 : 100)) {
      const r = this.riverValue(x, y);
      // A stream narrower than one terrain quad otherwise breaks into
      // isolated pools at diagonal crossings. Filter the rendered bed over
      // the sample footprint only. Routes and site tests use the true bank.
      const width = sampleStep && r < .12 && raw < 48
        ? Math.max(.010, this.riverRate(x,y) * Math.min(6,sampleStep) * 1.55)
        : .010;
      if (r < width * 2.2 && h < 48) {
        this._carved = true;
        const t = smooth(width * 2.2, width * 0.5, r) * (siting ? 1 : smooth(48, 28, h)); // 0 outside, 1 at center
        const bed = -1.6;
        h = h * (1 - t * 0.98) + bed * t;
        if (r < width * 2.2 && r >= width) h = Math.max(h, 0.4 * (1 - t) + h * t);
      }
      // Preserve the wet channel exactly. Let the two banks climb over a broad
      // apron, tapering into high passes above the headwaters. The legacy
      // sampling pass above remains the sole authority for site placement.
      if (!siting && h > 0 && raw > 2 && r < .38) {
        const span = Math.min(.38, .022 + this.riverRate(x,y) * (9 + Math.min(raw,42)*1.85));
        if (r < span) {
          this._carved = true;
          const shoulder = smooth(0.008, span, r);
          const cut = smooth(2, 14, raw) * smooth(100, 36, raw);
          h *= 1 - 0.94 * cut * (1 - shoulder);
        }
      }
    }
    return h;
  }
  isRiver(x, y) {
    const h = this.rawHeight(x,y);
    if (h <= 0 || h >= 48) return false;
    const r = this.riverValue(x,y);
    // On low ground the channel cut in naturalHeight can submerge the
    // shoulders too. They belong to the river, not impassable strips of sea.
    return r < .0105 || (r < .022 && this.naturalHeight(x,y) < SEA_LEVEL);
  }
  climate(x, y) {
    const temp = this.nClim.fbm(x / 6000, y / 6000, 3) * 1.1 + this.nClim.n(x / 900, y / 900) * 0.12;
    const moist = this.nMoist.fbm(x / 3200, y / 3200, 4) + this.nMoist.n(x / 500, y / 500) * 0.1;
    return { temp, moist };
  }
  biome(x, y, h = this.height(x, y)) {
    if (h < SEA_LEVEL) return this.isRiver(x, y) ? 'river' : 'sea';
    if (h < 0.9 && !this.isRiver(x, y)) return 'beach';
    if (h > 46) return 'mountain';
    const { temp, moist } = this.climate(x, y);
    if (h > 32) return temp < -0.12 ? 'snow' : 'hills';
    if (temp < -0.66) return 'snow';
    if (temp < -0.28) return moist > -0.15 ? 'taiga' : 'steppe';
    if (temp > 0.38) {
      if (moist > 0.35) return 'oasis';
      return moist > 0.1 ? 'steppe' : 'desert';
    }
    if (moist > 0.42 && h < 8) return 'marsh';
    if (moist > 0.1) return 'forest';
    if (moist < -0.28) return 'steppe';
    return 'plains';
  }
  // a river is crossed at a bridge (built beside towns and castles), at a ford (a shallow stretch), or
  // slowly anywhere else, swimming the horses and floating the packs
  isFord(x, y) { return this.nF.n(x / 170, y / 170) > 0.42; }
  // A town or castle throws one bridge over the nearest river within reach: a straight span from bank to bank,
  // laid the short way across the water. The deck is the only bridge there is: a party crosses on it or not at all.
  siteBridge(st) {
    if (!st || (st.kind !== 'town' && st.kind !== 'castle')) return null;
    if (this._siteBridges.has(st.id)) return this._siteBridges.get(st.id);
    const R = st.kind === 'town' ? 50 : 30;
    let P = null;
    for (const [dx, dy] of BRIDGE_PROBE) {
      if (dx * dx + dy * dy > R * R) break;
      const x = st.x + dx, y = st.y + dy;
      // Keep saved bridge sites anchored to the original channel core,
      // ignoring flooded shoulders. Most of ~2,000 probes need no terrain.
      if (this.riverValue(x,y) >= .0105) continue;
      if (this.naturalHeight(x,y) < 0 && this.isRiver(x,y)) { P = [x,y]; break; }
    }
    let out = null;
    if (P) {
      const water = (x, y) => this.height(x, y) < 0.15;
      // the far bank is where dry land begins and holds for a few steps (not a spit of sand mid-stream)
      const reach = (ux, uy) => {
        for (let t = 0.75; t <= 80; t += 0.75) if (!water(P[0] + ux * t, P[1] + uy * t)) {
          let firm = true; for (let k = 1; k <= 5 && firm; k++) if (water(P[0] + ux * (t + k * 0.9), P[1] + uy * (t + k * 0.9))) firm = false;
          if (firm) return t;
        }
        return Infinity;
      };
      let best = null, spans = [];
      const maxBank = BRIDGE_STYLE[st.culture] === 'boats' ? 3 : BRIDGE_STYLE[st.culture] === 'timber' ? 5.5 : 7.5; // boats float at the waterline
      const scan = () => { spans = []; for (let a = 0; a < 24; a++) { const ang = a * Math.PI / 24, ux = Math.cos(ang), uy = Math.sin(ang); spans.push([ux, uy, reach(ux, uy), reach(-ux, -uy)]); } };
      // stand in midstream first (the nearest wet spot is often at the edge), then look again
      scan();
      { const m = spans.reduce((a, s) => (s[2] + s[3] < a[2] + a[3] ? s : a)); if (Number.isFinite(m[2] + m[3])) { P = [P[0] + m[0] * (m[2] - m[3]) / 2, P[1] + m[1] * (m[2] - m[3]) / 2]; scan(); } }
      const Lmin = Math.min(...spans.map(([, , f, b]) => f + b));
      // the river's own grain: its value grows away from midstream fastest straight across the water
      let gx = 0, gy = 0, gl = 0;
      for (let a = 0; a < 24; a++) {
        const ang = a * Math.PI / 24, ux = Math.cos(ang), uy = Math.sin(ang);
        const v = this.riverValue(P[0] + ux * 4, P[1] + uy * 4) + this.riverValue(P[0] - ux * 4, P[1] - uy * 4);
        if (v > gl) { gl = v; gx = ux; gy = uy; }
      }
      for (const [ux, uy, f, b] of spans) {
        const L = f + b;
        // across the stream, not along it
        if (!Number.isFinite(L) || L > Lmin * 1.3 + 1.5 || (gl > 1e-9 && Math.abs(ux * gx + uy * gy) < 0.8)) continue;
        // land on low banks of a like height: nobody bridges from a clifftop down to a meadow
        const ha = this.height(P[0] - ux * (b + 2.4), P[1] - uy * (b + 2.4)), hb = this.height(P[0] + ux * (f + 2.4), P[1] + uy * (f + 2.4));
        if (Math.max(ha, hb) > maxBank) continue;
        const score = L + 2 * (L - Lmin) + 4 * Math.max(0, Math.abs(ha - hb) - 1) + 3 * Math.max(0, Math.max(ha, hb) - 3); // square to the stream if it can
        if (!best || score < best.score) best = { ux, uy, f, b, L, score };
      }
      if (best && best.L <= 72) {
        const { ux, uy, f, b } = best, over = 2.4;
        let x0 = P[0] - ux * (b + over), y0 = P[1] - uy * (b + over), x1 = P[0] + ux * (f + over), y1 = P[1] + uy * (f + over);
        // the near end (where the toll keeper sits) is the one facing the town
        if (Math.hypot(x1 - st.x, y1 - st.y) < Math.hypot(x0 - st.x, y0 - st.y)) [x0, y0, x1, y1] = [x1, y1, x0, y0];
        const len = Math.hypot(x1 - x0, y1 - y0);
        const h0 = Math.max(0.2, this.height(x0, y0)), h1 = Math.max(0.2, this.height(x1, y1));
        const style = BRIDGE_STYLE[st.culture] || 'stone';
        // stone arches hump over the water, timber trestles barely, boats float flat on it
        // (a stone arch keeps a boat's height of air under its crown even between low banks)
        const rise = style === 'boats' ? 0.15 : style === 'timber' ? Math.max(0.35 + len * 0.012, 1.4 - (h0 + h1) / 2)
          : Math.min(3.6, Math.max(0.55 + len * 0.045, 2.8 - (h0 + h1) / 2));
        out = { id: 'BR' + st.id, site: st.id, name: st.name, kind: st.kind, culture: st.culture, style, x0, y0, x1, y1, len, h0, h1,
          rise, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
      }
    }
    this._siteBridges.set(st.id, out);
    return out;
  }
  // the bridge whose deck passes within `w` of a point (or null)
  bridgeOn(x, y, w = BRIDGE_REACH) {
    for (const [kind, cell, off] of [['town', TOWN_CELL, 0], ['castle', CASTLE_CELL, 0.5]]) {
      const ci = Math.floor(x / cell - off), cj = Math.floor(y / cell - off);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const st = this.siteInCell(kind, ci + i, cj + j);
        if (!st || Math.abs(st.x - x) > 135 || Math.abs(st.y - y) > 135) continue;
        if (this.bridgesOut.size && this.bridgesOut.has(st.id)) continue;
        const b = this.siteBridge(st); if (!b) continue;
        const dx = b.x1 - b.x0, dy = b.y1 - b.y0, t = clamp(((x - b.x0) * dx + (y - b.y0) * dy) / (b.len * b.len), 0, 1);
        if (Math.hypot(x - b.x0 - dx * t, y - b.y0 - dy * t) < w) return b;
      }
    }
    return null;
  }
  // the game tells the world which bridges are down; every cache that knew them standing forgets
  setBridgesOut(ids) {
    const next = new Set(ids || []);
    if (next.size === this.bridgesOut.size && [...next].every(id => this.bridgesOut.has(id))) return false;
    this.bridgesOut = next; this._bridgeCache.clear(); this.bridgeVersion++;
    return true;
  }
  // height of a bridge deck at a point along it (world height units), a gentle hump over the water
  bridgeDeck(b, x, y) { return bridgeDeckAt(b, ((x - b.x0) * (b.x1 - b.x0) + (y - b.y0) * (b.y1 - b.y0)) / (b.len * b.len)); }
  bridgeAt(x, y) {
    const k = Math.floor(x / 3) + ',' + Math.floor(y / 3);
    let v = this._bridgeCache.get(k);
    if (v === undefined) {
      v = !!this.bridgeOn(x, y);
      if (this._bridgeCache.size > 200000) this._bridgeCache.clear();
      this._bridgeCache.set(k, v);
    }
    return v;
  }
  crossing(x, y) { return this.bridgeAt(x, y) ? 'bridge' : this.isFord(x, y) ? 'ford' : 'deep'; }
  speedAt(x, y) {
    const h = this.height(x, y);
    if (h < SEA_LEVEL) return this.isRiver(x, y) ? CROSSING_SPEED[this.crossing(x, y)] : 0;
    return BIOMES[this.biome(x, y, h)].speed;
  }
  // Only the river cut can submerge land. Both the banks and the channel
  // allow travel, so the uncarved coastline alone determines passability.
  passable(x, y) { return this.rawHeight(x, y) >= SEA_LEVEL; }
  treeDensity(x, y, b = this.biome(x, y)) {
    const base = { forest: 0.75, taiga: 0.7, marsh: 0.25, plains: 0.07, hills: 0.18, oasis: 0.25, steppe: 0.015, snow: 0.05, mountain: 0.05 }[b] || 0;
    if (!base) return 0;
    const n = this.nT.n(x / 60, y / 60) * 0.5 + 0.5;
    return clamp(base * (0.4 + n * 1.2), 0, 1);
  }

  // --- realms -------------------------------------------------------------
  realmSeedPoint(ci, cj) {
    const k = ci + ',' + cj;
    let r = this._realmCache.get(k);
    if (r) return r;
    const rng = new RNG(hash(this.seed, ci, cj, 77));
    // try a few jittered points, prefer land
    let best = null;
    for (let t = 0; t < 8; t++) {
      const x = (ci + 0.15 + rng.next() * 0.7) * REALM_CELL, y = (cj + 0.15 + rng.next() * 0.7) * REALM_CELL;
      const h = this.naturalHeight(x, y, true);
      if (h > 2 && h < 40) { best = { x, y }; break; }
      if (!best) best = { x, y };
    }
    const b = this.biome(best.x, best.y, this.naturalHeight(best.x, best.y, true));
    const culture = this.cultureForBiome(b, rng);
    r = { id: `R${ci}_${cj}`, ci, cj, x: best.x, y: best.y, culture, seed: hash(this.seed, ci, cj, 99) };
    this._realmCache.set(k, r);
    return r;
  }
  cultureForBiome(b, rng) {
    const fits = CULTURE_IDS.filter(c => CULTURES[c].biome.includes(b));
    if (fits.length && rng.chance(0.82)) return rng.pick(fits);
    return rng.pick(CULTURE_IDS);
  }
  // Initial (generation-time) realm that owns a point. Borders are warped Voronoi.
  realmAt(x, y) {
    const bx = x + this.nB.fbm(x / 700, y / 700, 3) * 220, by = y + this.nB.fbm(x / 700 + 40, y / 700 - 40, 3) * 220;
    const ci = Math.floor(bx / REALM_CELL), cj = Math.floor(by / REALM_CELL);
    let best = null, bd = Infinity;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const r = this.realmSeedPoint(ci + i, cj + j);
      const d = (r.x - bx) ** 2 + (r.y - by) ** 2;
      if (d < bd) { bd = d; best = r; }
    }
    return best;
  }

  // --- settlement sites -----------------------------------------------------
  // Each grid cell of each type yields at most one candidate site.
  siteInCell(kind, ci, cj) {
    const key = kind + ci + ',' + cj;
    if (this._siteCache.has(key)) return this._siteCache.get(key);
    const cell = { town: TOWN_CELL, castle: CASTLE_CELL, village: VILLAGE_CELL, hideout: HIDEOUT_CELL }[kind];
    const salt = { town: 11, castle: 12, village: 13, hideout: 14 }[kind];
    const rng = new RNG(hash(this.seed, ci, cj, salt));
    let site = null;
    const ox = kind === 'castle' ? 0.5 : kind === 'hideout' ? 0.25 : 0; // offset grids so types don't align
    for (let t = 0, tries = kind === 'hideout' ? 12 : 10; t < tries && !site; t++) {
      const x = (ci + ox + 0.12 + rng.next() * 0.76) * cell, y = (cj + ox + 0.12 + rng.next() * 0.76) * cell;
      const h = this.naturalHeight(x, y, true);
      if (h < 1.5) continue;
      const b = this.biome(x, y, h);
      if (kind === 'hideout') { if (['forest', 'hills', 'taiga', 'marsh', 'mountain', 'desert', 'steppe', 'plains', 'oasis'].includes(b) && h < 50) site = { x, y, b, h }; continue; }
      if (b === 'mountain' || b === 'beach' || b === 'river' || h > 40) continue;
      if (kind === 'village' && rng.chance(b === 'desert' || b === 'snow' ? 0.55 : 0.1)) continue;
      // keep away from water edges and sheer cliffs across the settlement footprint
      if (this.naturalHeight(x + 4, y, true) < 0.5 || this.naturalHeight(x - 4, y, true) < 0.5 || this.naturalHeight(x, y + 4, true) < 0.5 || this.naturalHeight(x, y - 4, true) < 0.5) continue;
      const rad = kind === 'town' ? 10 : kind === 'castle' ? 7 : 5;
      let bad = false, wet = 0;
      for (let k = 0; k < 8; k++) {
        const a = k * (Math.PI / 4), px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
        const nh = this.naturalHeight(px, py, true), carved = this._carved;
        if (nh < 0.25) {
          if (!carved && !this.isRiver(px, py)) { bad = true; break; }
          if (++wet > 2) { bad = true; break; }
        }
        if (!carved && Math.abs(nh - h) > 9.5) { bad = true; break; }
      }
      if (bad) continue;
      site = { x, y, b, h };
    }
    if (site) {
      site.h = this.naturalHeight(site.x, site.y);
      site.kind = kind; site.id = kind === 'hideout' ? `HD${ci}_${cj}` : `${kind[0].toUpperCase()}${ci}_${cj}`; // hideouts moved to a denser grid: new prefix so ids never clash with older saves
      site.ci = ci; site.cj = cj;
      const realm = this.realmAt(site.x, site.y);
      site.realm = realm.id; site.culture = realm.culture;
      site.name = makePlaceName(new RNG(hash(this.seed, ci, cj, salt + 100)), realm.culture);
      site.seed = hash(this.seed, ci, cj, salt + 200);
    }
    this._siteCache.set(key, site);
    return site;
  }
  // All raw sites in a rectangle, with spacing rules applied (villages avoid towns/castles, castles avoid towns).
  sitesInRect(x0, y0, x1, y1, kinds = ['town', 'castle', 'village', 'hideout']) {
    const out = [];
    for (const kind of kinds) {
      const cell = { town: TOWN_CELL, castle: CASTLE_CELL, village: VILLAGE_CELL, hideout: HIDEOUT_CELL }[kind];
      for (let ci = Math.floor(x0 / cell) - 1; ci <= Math.floor(x1 / cell) + 1; ci++)
        for (let cj = Math.floor(y0 / cell) - 1; cj <= Math.floor(y1 / cell) + 1; cj++) {
          const s = this.siteInCell(kind, ci, cj);
          if (!s || s.x < x0 || s.x >= x1 || s.y < y0 || s.y >= y1) continue;
          if (!this.siteValid(s)) continue;
          out.push(s);
        }
    }
    return out;
  }
  siteValid(s) {
    if (s._valid !== undefined) return s._valid;
    let ok = true;
    const near = (kind, cell, r) => {
      const ci = Math.floor(s.x / cell), cj = Math.floor(s.y / cell);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const o = this.siteInCell(kind, ci + i, cj + j);
        if (o && o !== s && (o.x - s.x) ** 2 + (o.y - s.y) ** 2 < r * r && (kind !== s.kind || o.id < s.id)) {
          if (kind === s.kind || this.siteValid(o)) return true;
        }
      }
      return false;
    };
    if (s.kind === 'castle') ok = !near('town', TOWN_CELL, 110);
    else if (s.kind === 'village') ok = !near('town', TOWN_CELL, 42) && !near('castle', CASTLE_CELL, 34) && !near('village', VILLAGE_CELL, 40);
    else if (s.kind === 'hideout') ok = !near('town', TOWN_CELL, 75) && !near('castle', CASTLE_CELL, 50) && !near('village', VILLAGE_CELL, 22) && !near('hideout', HIDEOUT_CELL, 120);
    s._valid = ok;
    return ok;
  }
  // Settlements that initially belong to a realm (scan its neighbourhood).
  sitesOfRealm(realm) {
    const x0 = (realm.ci - 1) * REALM_CELL, y0 = (realm.cj - 1) * REALM_CELL;
    return this.sitesInRect(x0, y0, x0 + REALM_CELL * 3, y0 + REALM_CELL * 3).filter(s => s.realm === realm.id);
  }
}
