// Named geography: the great rivers, mountain ranges, forests, marshes and deserts take a name from
// the people who live by them, with a line of legend. Pure function of the world seed: one look per
// feature cell, cached. The map shows the names when zoomed out; inns and the encyclopedia use them.
import { RNG, hash } from '../core/rng.js';
import { makeFeatureName } from '../data/cultures.js';

// each kind is looked at in its own cell size: a river is long, so one name covers a long stretch
export const FEATURE_KINDS = {
  river: { word: 'Irmağı', cell: 3200, min: 14, biomes: ['river'] },
  mountain: { word: 'Dağları', cell: 1800, min: 30, biomes: ['mountain'] },
  forest: { word: 'Ormanı', cell: 1800, min: 100, biomes: ['forest', 'taiga'] },
  marsh: { word: 'Bataklığı', cell: 1500, min: 24, biomes: ['marsh'] },
  desert: { word: 'Çölü', cell: 2400, min: 120, biomes: ['desert'] },
};
const GRID = { river: 40, mountain: 20, forest: 20, marsh: 18, desert: 20 };
const LEGENDS = {
  river: ['Bir zamanlar iki kardeş bu suyun iki yakasına düşmüş; köprüyü kuran olmadığı için hâlâ küsler derler.', 'Balıkçılar ay dolunca sudan bir çan sesi geldiğine yemin eder.', 'Eski bir han atını burada sulamış ve “bu sudan içen yenilmez” demiş; ertesi yıl yenilmiş.', 'Bahar selleri her yıl bir değirmeni alır götürür; değirmenciler yine de kıyıdan ayrılmaz.'],
  mountain: ['Doruklarında kar hiç erimez; çobanlar oraya çıkanın geri dönmediğini anlatır.', 'Geçitleri kervanların ve kaçakçıların; köylüler her taşın altında bir hazine olduğuna inanır.', 'Bir savaşta yenilen bir bey ordusuyla buraya çekilmiş, kayalara oyduğu mağaralar hâlâ durur.', 'Demirciler en iyi cevherin bu yamaçlarda olduğunu, ama dağın onu kolay vermediğini söyler.'],
  forest: ['İçinde yolunu kaybedenler bir ışığın peşinden gidip sabah başka bir köyde uyanır.', 'Odunculara göre en yaşlı ağaç bir kralın mezarının üstünde biter; kimse ona balta vurmaz.', 'Haydutlar burayı sever, avcılar daha çok; ikisi de birbirini görmezden gelir.', 'Kış gecelerinde kurtların bu ormanın adını uluduğunu söyleyen yaşlılar vardır.'],
  marsh: ['Sisli gecelerde bataklıkta fenerler yanar; kimin taşıdığını bilen yoktur.', 'Kamışçılar burada bir ordunun battığını, zırhların hâlâ çamurun altında beklediğini anlatır.', 'Sıtma ve sivrisinek; ama kaçaklar için ondan iyi saklanacak yer yoktur.'],
  desert: ['Rüzgâr kumu her yıl başka yere taşır; haritacılar buna kızar, deveciler güler.', 'Kumların altında bir şehir yattığı, kuyuların ona açılan kapılar olduğu söylenir.', 'Vahadan vahaya giden yolu bilen kılavuz altınla değil, sözle tutulur.'],
};
const cache = new Map();

function lookCell(world, kind, ci, cj) {
  const key = world.seed + ':' + kind + ':' + ci + ',' + cj;
  if (cache.has(key)) return cache.get(key);
  const K = FEATURE_KINDS[kind], n = GRID[kind], step = K.cell / n, x0 = ci * K.cell, y0 = cj * K.cell;
  const list = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = x0 + (i + 0.5) * step, y = y0 + (j + 0.5) * step;
    if (K.biomes.includes(world.biome(x, y))) list.push([x, y]);
  }
  let out = null;
  if (list.length >= K.min) {
    const mx = list.reduce((a, p) => a + p[0], 0) / list.length, my = list.reduce((a, p) => a + p[1], 0) / list.length;
    let at = list[0], bd = Infinity; for (const p of list) { const d = (p[0] - mx) ** 2 + (p[1] - my) ** 2; if (d < bd) { bd = d; at = p; } }
    const realm = world.realmAt(at[0], at[1]);
    const rng = new RNG(hash(world.seed, ci, cj, kind.length * 131 + 7));
    out = { id: `F${kind}_${ci}_${cj}`, kind, name: `${makeFeatureName(rng, realm.culture)} ${K.word}`, x: at[0], y: at[1], size: list.length, culture: realm.culture, legend: rng.pick(LEGENDS[kind]) };
  }
  cache.set(key, out);
  if (cache.size > 4000) {
    let drop = 500;
    for (const k of cache.keys()) { cache.delete(k); if (--drop <= 0) break; }
  }
  return out;
}
// features whose label point is within r of (x, y); `budget` caps how many new cells are looked at (for frame time)
export function featuresNear(world, x, y, r, budget = Infinity) {
  const out = [];
  for (const [kind, K] of Object.entries(FEATURE_KINDS)) {
    const c0 = Math.floor((x - r) / K.cell), c1 = Math.floor((x + r) / K.cell);
    const d0 = Math.floor((y - r) / K.cell), d1 = Math.floor((y + r) / K.cell);
    for (let i = c0; i <= c1; i++) for (let j = d0; j <= d1; j++) {
      if (!cache.has(world.seed + ':' + kind + ':' + i + ',' + j)) { if (budget <= 0) continue; budget--; }
      const f = lookCell(world, kind, i, j);
      if (f && Math.hypot(f.x - x, f.y - y) <= r) out.push(f);
    }
  }
  return out;
}
// the named feature you stand in or nearest by, for a line of text
export function featureAt(world, x, y, r = 500, budget = Infinity) {
  const b = world.biome(x, y);
  const list = featuresNear(world, x, y, r, budget).sort((a, c) => Math.hypot(a.x - x, a.y - y) - Math.hypot(c.x - x, c.y - y));
  return list.find(f => FEATURE_KINDS[f.kind].biomes.includes(b)) || list[0] || null;
}
// only when you stand in it: the forest you are in, the river you ford
export function featureHere(world, x, y, budget = 1) {
  const f = featureAt(world, x, y, 700, budget);
  return f && FEATURE_KINDS[f.kind].biomes.includes(world.biome(x, y)) ? f : null;
}
