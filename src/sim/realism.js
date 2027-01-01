// Small touches of the real world on the march. Each one is mild on purpose: noticed, never a chore.
// - provisions go faster in heat and cold, slower where the woods give berries, game and mushrooms
// - horses help little in thick woods, bogs and mountains
// - woods hide what is ahead, high ground shows far, fog closes in
// - fresh food spoils in the heat; salt in the packs keeps fish and meat
import { t as Tt } from '../i18n/index.js';
import { GOODS } from '../data/goods.js';

const BIOME_FOOD = {
  desert: ['Çöl sıcağı', 1.12], snow: ['Kar ve ayaz', 1.1], mountain: ['Dağ havası', 1.06], taiga: ['Soğuk orman', 1.03],
  forest: ['Ormanda avlanma, yemiş', 0.9], oasis: ['Vaha', 0.95], plains: null, steppe: null, hills: null, marsh: null, beach: ['Kıyıda balık', 0.96],
};
// rows of [label, factor] that multiply what the company eats today
export function foodRows(g, p, biome) {
  const rows = [];
  if (!p || p.inSettlement) return rows;
  const b = BIOME_FOOD[biome]; if (b) rows.push([Tt(b[0]), b[1]]);
  if (g.season === 'winter' && biome !== 'desert') rows.push([Tt('Kış'), 1.06]);
  if (g.season === 'summer' && biome === 'desert') rows.push([Tt('Yaz güneşi'), 1.05]);
  return rows;
}
export function foodFactor(g, p, biome) { return foodRows(g, p, biome).reduce((a, r) => a * r[1], 1); }

const THICK = { forest: 'ormanda', taiga: 'ormanda', marsh: 'bataklıkta', mountain: 'dağda' };
// share of the mounted bonus lost on ground where horses must be led
export function mountedLoss(biome) { return THICK[biome] ? 0.6 : 0; }
export function thickWord(biome) { return THICK[biome] ? Tt(THICK[biome]) : ''; }

export function sightFactor(g, biome, weather) {
  let f = 1;
  if (biome === 'forest' || biome === 'taiga') f *= 0.8;
  else if (biome === 'hills') f *= 1.15; else if (biome === 'mountain') f *= 1.25;
  if (weather === 'fog') f *= 0.7; else if (weather === 'storm' || weather === 'snow') f *= 0.85;
  return f;
}

const PERISH = { fish: 1, grapes: 1, butter: 0.7, cheese: 0.3, meat: 0.4 };
const SALTED = ['fish', 'meat'];
// fresh food lost per day as a share of the stock (0 in cold), before rounding
export function spoilRate(g, gid, biome, hasSalt) {
  const base = PERISH[gid]; if (!base) return 0;
  const heat = g.season === 'summer' ? 1 : g.season === 'winter' ? 0 : 0.5;
  const hot = biome === 'desert' ? 2 : biome === 'snow' || biome === 'taiga' ? 0.3 : 1;
  let r = 0.025 * base * heat * hot;
  if (hasSalt && SALTED.includes(gid)) r *= 0.3;
  return r;
}
// once a day: rot some fresh food; whole units go, fractions carry over so small stocks are fair
export function spoilFood(g, biome, rng = Math.random) {
  const inv = g.player?.inventory?.goods; if (!inv) return [];
  const p = g.parties[g.player.partyId]; if (p?.inSettlement) return [];
  const hasSalt = (inv.salt || 0) > 0;
  g.player.spoilAcc ||= {};
  const lost = [];
  for (const gid of Object.keys(PERISH)) {
    const n = inv[gid] || 0; if (!n) { delete g.player.spoilAcc[gid]; continue; }
    const acc = (g.player.spoilAcc[gid] || 0) + n * spoilRate(g, gid, biome, hasSalt);
    const k = Math.min(n, Math.floor(acc));
    // An exhausted lot cannot age a fresh purchase made later the same day.
    if (k === n) delete g.player.spoilAcc[gid];
    else g.player.spoilAcc[gid] = acc - k;
    if (k > 0) { inv[gid] = n - k; if (!inv[gid]) delete inv[gid]; lost.push([gid, k]); }
  }
  return lost;
}
export function spoilText(lost) { return lost.map(([gid, k]) => `${k} ${Tt(GOODS[gid]?.name || gid)}`).join(', '); }
