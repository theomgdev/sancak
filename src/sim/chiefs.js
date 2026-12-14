// Named bandit chiefs: a few lairs are run by a man with a name, a nickname and a temper. His fame grows
// with every village he frightens; a price goes on his head; the taverns know roughly where he sleeps.
// Hunting him is always optional, and never more than a handful roam the map at once.
import { makeName } from '../data/cultures.js';

export const MAX_CHIEFS = 3;
export const TEMPERS = {
  cruel: { name: 'Zalim', epithets: ['Kanlı', 'Kuzgun', 'Kör Bıçak', 'Dişsiz'], hint: 'Haraç almaz, kan ister. Köyler adını fısıltıyla anar.', terror: 1.5 },
  greedy: { name: 'Açgözlü', epithets: ['Altındiş', 'Doymaz', 'Kırk Kese', 'Sırma'], hint: 'Kesesi hiç dolmaz. Haracı ağır ister ama canını bağışlar.', terror: 1 },
  cunning: { name: 'Kurnaz', epithets: ['Tilki', 'Gölge', 'Yılan', 'Sisli'], hint: 'Yollarda iz bırakmaz, kovalayanı yorar. Yuvasını bilen azdır.', terror: 0.9 },
  proud: { name: 'Mağrur', epithets: ['Demirkol', 'Aslanyürek', 'Tek Kılıç', 'Kaya'], hint: 'Kendini bey sanır. Teke tek dövüşten geri durmaz derler.', terror: 1 },
};

export function chiefsOf(g) { return Object.values(g.chiefs || {}).filter(c => !c.dead); }
export function bounty(c) { return Math.round(200 + c.fame * 12); }
export function chiefParty(g, c) { return Object.values(g.parties).find(p => p.chief === c.id) || null; }
export function chiefOfParty(g, p) { const c = p?.chief ? g.chiefs?.[p.chief] : null; return c && !c.dead ? c : null; }
export function famed(c) { return c.fame >= 60 ? 'adı türkülere geçmiş' : c.fame >= 30 ? 'adı çevre köylerde biliniyor' : 'adı yeni duyuluyor'; }

export function makeChief(g, rng, lair) {
  g.chiefs ||= {};
  const temper = rng.pick(Object.keys(TEMPERS)), T = TEMPERS[temper];
  const first = makeName(rng, lair.culture || 'empire', false);
  const id = 'chief' + Object.keys(g.chiefs).length + '_' + lair.id;
  const c = { id, name: `${rng.pick(T.epithets)} ${first}`, temper, lair: lair.id, fame: rng.int(5, 20), born: g.day, villages: 0 };
  g.chiefs[id] = c; lair.chief = id;
  return c;
}

// Once a day: maybe a new chief rises in a lair near the player; the living ones frighten villages and grow famous.
export function chiefsDaily(g, rng, near = 900) {
  const pp = g.player && g.parties[g.player.partyId]; if (!pp) return [];
  const news = [];
  const alive = chiefsOf(g);
  if (alive.length < MAX_CHIEFS && rng.next() < 0.05) {
    const lairs = g.settlementsNear(pp.x, pp.y, near, ['hideout']).filter(s => !s.cleared && !s.chief && Math.hypot(s.x - pp.x, s.y - pp.y) > 150);
    if (lairs.length) { const c = makeChief(g, rng, rng.pick(lairs)); news.push({ kind: 'rise', chief: c }); }
  }
  for (const c of alive) {
    c.fame = Math.min(100, c.fame + 0.25);
    const lair = g.settlements[c.lair];
    const band = chiefParty(g, c);
    if (lair?.cleared && !band) { c.dead = true; c.diedDay = g.day; continue; } // nowhere to sleep, no men: he is gone
    if (band && rng.next() < 0.1 * TEMPERS[c.temper].terror) {
      const v = g.settlementsNear(band.x, band.y, 160, ['village'])[0];
      if (v && !(v.raidedUntil > g.day)) {
        v.security = Math.max(0, (v.security || 50) - 12); v.hearth = Math.max(80, (v.hearth || 300) - 15);
        v.terrorDay = g.day; c.fame = Math.min(100, c.fame + 5); c.villages++;
        if (Math.hypot(v.x - pp.x, v.y - pp.y) < 500) news.push({ kind: 'terror', chief: c, village: v });
      }
    }
  }
  return news;
}

// A chief's band is bigger and better armed than the lair's usual rabble.
export function chiefBandSize(c, base) { return Math.round(base * (1.4 + c.fame / 120)); }

// What the innkeeper knows about the chiefs within a few days' ride, and how sure he is of the lair.
export function chiefRumors(g, x, y, r = 700) {
  return chiefsOf(g).map(c => ({ c, lair: g.settlements[c.lair] })).filter(o => o.lair && Math.hypot(o.lair.x - x, o.lair.y - y) < r)
    .map(o => ({ ...o, dir: direction(o.lair.x - x, o.lair.y - y), days: Math.max(1, Math.round(Math.hypot(o.lair.x - x, o.lair.y - y) / 150)), sure: o.c.temper === 'cunning' ? 0.3 : 0.65 }));
}
export function direction(dx, dy) {
  const a = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
  return ['doğuda', 'güneydoğuda', 'güneyde', 'güneybatıda', 'batıda', 'kuzeybatıda', 'kuzeyde', 'kuzeydoğuda'][Math.round(a / 45) % 8];
}

// Single combat with a proud chief: his life against your purse.
export function chiefDuelOdds(meP, c) { return Math.max(0.15, Math.min(0.85, 0.55 + (meP - (90 + c.fame * 0.6)) / 220)); }

export function chiefFalls(g, c) { c.dead = true; c.diedDay = g.day; c.byPlayer = true; const lair = g.settlements[c.lair]; if (lair && lair.chief === c.id) lair.chief = null; return bounty(c); }
