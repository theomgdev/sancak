// The bathhouse. Every people washes its own way: a marble hamam under a dome in the south and east, a log steam
// house with hot stones in the north and the forest, a wooden tub house in the west and the hills. It is where
// the town undresses its rank: a merchant beside a soldier, a lord's steward beside a smith, and they talk.
// Washing the company lifts its spirits and closes small wounds; the barber trims you up (folk treat a clean
// man better at court); the benches hear the town's gossip.
import { RNG, hash, hashStr } from '../core/rng.js';
import { troopCount } from './game.js';
import { addCheer } from './tavern.js';
import { changeRelation, giveSkillXp } from './player.js';

const partyOf = g => g.parties[g.player.partyId];
const heroOf = g => g.heroes[g.player.heroId];
const book = g => (g.player.bath ||= {});
const at = (g, s) => (book(g)[s.id] ||= {});

export const BATH_STYLE = { steppe: 'hamam', desert: 'hamam', empire: 'hamam', north: 'steam', forest: 'steam', west: 'tubs', highland: 'tubs' };
export const BATH_NAME = { hamam: 'Hamam', steam: 'Buhar Evi', tubs: 'Yıkanma Evi' };
export const BATH_LINE = {
  hamam: 'Kubbenin yıldız biçimli deliklerinden süzülen ışık, mermer göbek taşı, kurnalardan akan sıcak su ve buhar.',
  steam: 'Kütük duvarlar, kızgın taşlara dökülen su, huş dallarıyla dövülen sırtlar ve dışarıda bekleyen kar.',
  tubs: 'Sıra sıra meşe fıçılar, ocakta kaynayan kazanlar, sabun kokusu ve tahta tabanda biriken su.',
};
export const BATH_KEEPER = { hamam: ['Tellak', 'Kese ve köpük'], steam: ['Taşçı', 'Sıcak taşın bekçisi'], tubs: ['Kazancı', 'Kazanın başında'] };
export const bathStyle = s => BATH_STYLE[s.culture] || 'tubs';
export const bathName = s => BATH_NAME[bathStyle(s)];
export const bathKeeper = s => BATH_KEEPER[bathStyle(s)];
export const hasBath = s => s?.kind === 'town';

export const bathCost = g => 4 + Math.ceil(troopCount(partyOf(g)) * 0.5);
export const canBathe = (g, s) => at(g, s).washed !== g.day;
export function bathe(g, s) {
  const cost = bathCost(g);
  if (!canBathe(g, s) || g.player.gold < cost) return { ok: false, cost };
  g.player.gold -= cost; at(g, s).washed = g.day;
  addCheer(g, 'Sıcak su ve temiz çamaşır', 5, 4);
  // small wounds close faster once they are clean: one wounded man in ten is back on his feet
  let healed = 0;
  for (const t of partyOf(g)?.troops || []) { const k = Math.floor(t.wounded / 10); t.wounded -= k; healed += k; }
  const h = heroOf(g); if (h && h.hp != null) h.hp = Math.min(100, h.hp + 10);
  g.player.cleanUntil = Math.max(g.player.cleanUntil ?? -1, g.day + 3);
  return { ok: true, cost, healed };
}
// a clean, trimmed man is better received for a few days (talk with lords and notables)
export const isClean = g => (g.player.cleanUntil ?? -1) >= g.day;

export const BARBER_COST = 12;
export const canBarber = (g, s) => at(g, s).barber !== g.day;
export function barber(g, s) {
  if (!canBarber(g, s) || g.player.gold < BARBER_COST) return { ok: false };
  g.player.gold -= BARBER_COST; at(g, s).barber = g.day;
  g.player.cleanUntil = Math.max(g.player.cleanUntil ?? -1, g.day + 5);
  const h = heroOf(g); if (h && h.hp != null) h.hp = Math.min(100, h.hp + 5);
  return { ok: true };
}

// the bench: one person to talk to each day, someone the town listens to
export const BENCH_LINES = [
  'Sırtına sıcak su döken adam, sesini alçaltıp konuşmaya başlıyor.',
  'Buharın içinden bir ses: “Sen yabancısın, değil mi? İyi. Yabancılara her şey anlatılır.”',
  'Yanındaki şişman adam havluyla terini siliyor, sonra sana dönüyor.',
  'Göbek taşında yatan yaşlı biri, gözlerini açmadan konuşuyor.',
];
export function benchMate(g, s) {
  const ns = (s.notables || []).filter(n => n.type !== 'gang');
  if (!ns.length) return null;
  const r = new RNG(hash(g.day, hashStr(s.id), 5511));
  return { notable: r.pick(ns), line: r.int(0, BENCH_LINES.length - 1) };
}
export const canBench = (g, s) => at(g, s).bench !== g.day;
export function sitOnBench(g, s) {
  if (!canBench(g, s)) return null;
  const m = benchMate(g, s);
  at(g, s).bench = g.day;
  if (m) changeRelation(g, m.notable, 2);
  giveSkillXp(g, 'charm', 8);
  return m;
}
