// Hunting and the dog. Half a day in the woods or on the steppe: a few days of meat for a small company,
// sometimes a hide or, in the cold, a pelt worth selling. It never replaces trade: the same ground hunted
// day after day empties, winter thins the game, and a big company eats more than the hunters bring in.
// A dog from a village helps: it finds game, hears men in the dark before the watch does, lies by the fire.
import { RNG, hash, hashStr, clamp } from '../core/rng.js';
import { troopCount } from './game.js';

export const HUNT_HOURS = 6;
// what each kind of ground holds; rich = how easy game is to find there
export const GAME = {
  forest: { rich: 1, prey: ['geyik', 'yaban domuzu', 'tavşan'], hides: 0.35, fur: 0.08 },
  taiga: { rich: 0.9, prey: ['geyik', 'ren geyiği', 'sansar'], hides: 0.35, fur: 0.2 },
  steppe: { rich: 0.8, prey: ['ceylan', 'toy kuşu', 'bozkır tavşanı'], hides: 0.25, fur: 0.03 },
  plains: { rich: 0.6, prey: ['tavşan', 'keklik', 'karaca'], hides: 0.15, fur: 0 },
  hills: { rich: 0.7, prey: ['yaban keçisi', 'keklik', 'tilki'], hides: 0.2, fur: 0.06 },
  mountain: { rich: 0.5, prey: ['dağ keçisi', 'çengel boynuzlu koç'], hides: 0.25, fur: 0.05 },
  marsh: { rich: 0.6, prey: ['yaban ördeği', 'kaz', 'su kuşu'], hides: 0, fur: 0.04 },
  desert: { rich: 0.25, prey: ['ceylan', 'çöl tavşanı'], hides: 0.1, fur: 0 },
  oasis: { rich: 0.5, prey: ['kumru', 'ceylan'], hides: 0.05, fur: 0 },
  snow: { rich: 0.3, prey: ['ak tavşan', 'kar tilkisi'], hides: 0.1, fur: 0.3 },
  beach: { rich: 0.6, prey: ['balık'], hides: 0, fur: 0, fish: true },
  river: { rich: 0.8, prey: ['balık'], hides: 0, fur: 0, fish: true },
};
const SEASON = { spring: 0.9, summer: 1, autumn: 1.1, winter: 0.55 };
const CELL = 40; // ground units in one hunting cell
const cellOf = (x, y) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;

// how much of a cell's game is left (1 = untouched); it grows back a tenth a day
export function gameLeft(g, x, y) {
  const e = (g.player.huntSpots || {})[cellOf(x, y)]; if (!e) return 1;
  return clamp(e.left + (g.day - e.day) * 0.1, 0, 1);
}
export function canHunt(g, p, biome) {
  if (!GAME[biome] || biome === 'sea') return { ok: false, why: 'Burada avlanacak bir şey yok.' };
  if (p.inSettlement) return { ok: false, why: 'Önce yerleşimden çık.' };
  if (g.player.huntDay === g.day) return { ok: false, why: 'Bugün zaten ava çıktın. Adamlar yorgun, av da ürkmüş.' };
  if (g.isNight) return { ok: false, why: 'Gece ava çıkılmaz; ok karanlıkta yolunu bulmaz.' };
  return { ok: true };
}
// chance that the half day brings something home, and what weighs on it
export function huntOdds(g, p, biome, skill) {
  const G = GAME[biome]; if (!G) return { p: 0, rows: [] };
  const rows = [['Arazi', G.rich], ['Mevsim', SEASON[g.season] || 1], ['Kalan av', gameLeft(g, p.x, p.y)], ['İzcilik', 1 + skill / 300]];
  if (hasDog(g)) rows.push(['Köpek', 1.25]);
  const v = rows.reduce((a, r) => a * r[1], 1);
  return { p: clamp(0.15 + v * 0.65, 0.05, 0.95), rows, day:g.day, season:g.season, cell:cellOf(p.x,p.y) };
}
// days of food a successful hunt aims for, scaled by luck: never more than two days for the whole company
// A hunt begun at summer dusk may finish after midnight. Keep the displayed
// odds and charge the departure day, even when the season changes overnight.
export function hunt(g, p, biome, skill, rng, plan = huntOdds(g,p,biome,skill)) {
  const G = GAME[biome];
  const { day, season, cell:key, p:odds } = plan;
  if (!G || (g.player.huntDay ?? -1) >= day || day > g.day || g.day-day > 1 || key !== cellOf(p.x,p.y)) return null;
  rng ||= new RNG(hash(day,hashStr(key),hashStr('hunt')));
  g.player.huntDay = day;
  const spots = (g.player.huntSpots ||= {});
  spots[key] = { left: Math.max(0, gameLeft(g, p.x, p.y) - 0.35), day: g.day };
  // drop cells that have grown back, so the save stays small
  for (const k of Object.keys(spots)) if (spots[k].left + (g.day - spots[k].day) * 0.1 >= 1) delete spots[k];
  const res = { ok: rng.next() < odds, prey: rng.pick(G.prey), fish: !!G.fish, goods: {}, hurt: 0, dogHurt: false };
  const eat = (troopCount(p) + 1) * 0.05; // food units the company eats a day
  if (res.ok) {
    const days = rng.float(0.8, 2) * (hasDog(g) ? 1.15 : 1);
    res.goods[G.fish ? 'fish' : 'meat'] = clamp(Math.round(eat * days), 1, 8);
    if (rng.chance(G.hides)) res.goods.hides = 1;
    if (rng.chance(G.fur * (season === 'winter' ? 2 : 1))) res.goods.fur = 1;
  }
  // whatever the prey did, the scouts come back with a fistful of herbs now and then
  if (!G.fish && season !== 'winter' && rng.chance(biome === 'forest' || biome === 'hills' || biome === 'mountain' ? 0.25 : 0.1)) res.goods.herbs = 1;
  // a cornered boar, a slip on the rocks: rare, never deadly
  if (!G.fish && rng.chance(biome === 'forest' || biome === 'mountain' ? 0.06 : 0.03)) {
    res.hurt = rng.int(6, 14);
    if (hasDog(g) && rng.chance(0.5)) { res.hurt = 0; res.dogHurt = true; }
  }
  for (const [gid, n] of Object.entries(res.goods)) g.player.inventory.goods[gid] = (g.player.inventory.goods[gid] || 0) + n;
  return res;
}

// ---- the dog ------------------------------------------------------------------------------------
export const DOG_PRICE = 40;
const DOG_NAMES = ['Karabaş', 'Kurtçu', 'Akbaş', 'Toros', 'Duman', 'Pamuk', 'Şimşek', 'Yıldız', 'Boncuk', 'Aslan', 'Çakır', 'Kömür', 'Paşa', 'Sarı', 'Bulut'];
const DOG_LOOKS = ['iri, kara maskeli bir çoban köpeği', 'kulakları kesik, sırtı geniş bir kangal', 'kır tüylü, uzun bacaklı bir tazı', 'boynunda çivili tasması olan kocaman bir köpek', 'kıvırcık tüylü, gözü fıldır fıldır bir av köpeği'];
export const hasDog = g => !!(g.player.dog && g.player.dog.alive !== false);
export function adoptDog(g, s) {
  if (hasDog(g) || g.player.gold < DOG_PRICE) return null;
  const rng = new RNG(hash(g.day, hashStr(s.id), 7));
  g.player.gold -= DOG_PRICE;
  g.player.dog = { name: rng.pick(DOG_NAMES), look: rng.pick(DOG_LOOKS), from: s.name, since: g.day, alive: true };
  return g.player.dog;
}
// small, honest effects
export const DOG_SIGHT = 0.15;   // at night, a dog hears what eyes miss
export const DOG_GUARD = 1.1;    // bandits think twice about a camp with a dog
export const DOG_MORALE = 1;
// after a lost battle the dog may not come back
export function dogAfterBattle(g, won, rng = Math.random) {
  if (!hasDog(g) || won) return null;
  if (rng() < 0.15) { g.player.dog.alive = false; g.player.dog.died = g.day; return g.player.dog; }
  return null;
}
