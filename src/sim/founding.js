// Sancak — founding a village. Late in a captain's life, with a house of standing, you can put down roots: pick a
// spot on your own land or on land no lord holds, haul the timber, tools and seed grain there yourself, bring
// people (refugees who chose to follow you, peasants from your ranks, households from your own villages), lay the
// foundations, and stay while the first walls go up. The work goes on only while you camp at the site: leave and it
// waits, and whoever finds you there finds a camp full of timber and tired people. The ground decides what the
// village becomes: what it can grow, how fast it fills, how hard it is to hold. A village stays a village; it never
// grows into a castle or a town.
import { t as Tt } from '../i18n/index.js';
import { RNG, hash, clamp } from '../core/rng.js';
import { makePlaceName } from '../data/cultures.js';
import { villageTypesForBiome, VILLAGE_TYPE_INDEX } from '../data/goods.js';
import { PEASANTS } from '../data/troops.js';
import { BIOMES } from '../world/worldgen.js';
import { playerParty, playerClan, playerHero, addRenown, roleSkill } from './player.js';
import { addTroops, removeTroops } from './game.js';

export const FOUND_TIER = 3;                 // a house that lords already know by name
export const LAND_R = 170;                   // whoever holds the nearest town or castle within this holds the land
export const NEIGHBOUR_R = 42;               // room for fields between you and the next village
export const ENEMY_R = 30;                   // nobody lays foundations with an enemy band in sight
export const AT_SITE_R = 4;                  // close enough to the stakes to be working on them
export const MIN_SETTLERS = 20;
export const BUILD_DAYS = 5;
export const BUILD_HOURS = BUILD_DAYS * 24;
export const SITE_ID = '_site';              // the half-built village on the map; never a real settlement id
export const NEEDS = { hardwood: 40, tools: 8, grain: 30 };
export const goldNeed = g => 6000 + 3000 * foundedVillages(g).length;
export const maxVillages = g => Math.max(0, (playerClan(g)?.tier || 0) - (FOUND_TIER - 1));
export const foundedVillages = g => Object.values(g.settlements).filter(s => s.founded && s.owner === g.player?.clan);
export const siteOf = g => g.player?.founding || null;
const NAME_RE = /^[\p{L}][\p{L}' -]{1,22}[\p{L}]$/u;

// what the ground gives a village: growth, the year's hardness, how easily it is held
export const GROUND = {
  plains: { id: 'plains', label: 'Bereketli ova', text: 'Toprak yumuşak, tohum tutar. Haneler çabuk çoğalır, ama ova her yandan açıktır.', grow: 1.35, sec: -8 },
  steppe: { id: 'steppe', label: 'Otlak', text: 'Ufuk geniş, çayır bol. Sürüler semirir, haneler orta hızda çoğalır.', grow: 1.1, sec: -4 },
  hills: { id: 'hills', label: 'Tepe başı', text: 'Yamaçta taş ev, aşağıda tarla. Yavaş büyür ama kolay korunur.', grow: 0.9, sec: 14 },
  forest: { id: 'forest', label: 'Orman kıyısı', text: 'Kereste kapıda, av yakında. Haydut da yakında; sık ağaç her şeyi saklar.', grow: 1.0, sec: -6 },
  taiga: { id: 'taiga', label: 'Sert kış', text: 'Kış uzun, yaz kısa. Kürk ve odun bol, ama nüfus zor artar.', grow: 0.7, sec: 6 },
  snow: { id: 'snow', label: 'Kar ülkesi', text: 'Yalnız sabırlı olanlar kalır. Büyümesi çok yavaştır, ama kimse kolay gelmez.', grow: 0.55, sec: 12 },
  desert: { id: 'desert', label: 'Kum kenarı', text: 'Su azdır, her damla sayılır. Yavaş büyür; kervan yolu yakınsa kurtarır.', grow: 0.7, sec: 4 },
  oasis: { id: 'oasis', label: 'Vaha kuyusu', text: 'Kuyu başında hurma ve gölge. Çölün ortasında bir avuç bereket.', grow: 1.25, sec: 0 },
  marsh: { id: 'marsh', label: 'Sazlık', text: 'Sazdan çatı, balçıktan duvar. Sıtma vardır, ama düşman bataklığa kolay giremez.', grow: 0.8, sec: 10 },
};
const BUILDABLE = Object.keys(GROUND);

// standing water within a short walk: fish and reeds join what the land can give
export function nearWater(g, x, y) {
  for (let a = 0; a < 8; a++) for (const r of [10, 20, 30]) {
    const px = x + Math.cos(a * Math.PI / 4) * r, py = y + Math.sin(a * Math.PI / 4) * r;
    if (g.world.height(px, py) < 0.5) return true;
  }
  return false;
}

// The same test the world uses when it places its own villages: dry, not on a river bank, no cliff across the
// footprint, so the houses sit on the ground and nothing hangs over water.
export function groundAt(g, x, y) {
  const w = g.world, h = w.naturalHeight(x, y, true), carved = w._carved;
  const b = h < 0.5 ? 'river' : w.biome(x, y, h);
  if (h < 1.5 || carved) return { ok: false, biome: b, why: 'Su kenarı: temel ıslak toprağa atılmaz.' };
  if (h > 40 || !BUILDABLE.includes(b)) return { ok: false, biome: b, why: Tt('{p1} köye yer vermez.', { p1: Tt(BIOMES[b]?.name || b) }) };
  for (const [dx, dy] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) if (w.naturalHeight(x + dx, y + dy, true) < 0.5) return { ok: false, biome: b, why: 'Su kenarı: temel ıslak toprağa atılmaz.' };
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4, nh = w.naturalHeight(x + Math.cos(a) * 5, y + Math.sin(a) * 5, true);
    if (nh < 0.5) return { ok: false, biome: b, why: 'Su kenarı: temel ıslak toprağa atılmaz.' };
    if (Math.abs(nh - h) > 7) return { ok: false, biome: b, why: 'Yamaç fazla dik: evler kayar, tarla tutmaz.' };
  }
  return { ok: true, biome: b, why: null };
}

// whose land is this? own | wild | other {clan}
export function landAt(g, x, y) {
  let best = null, bd = LAND_R;
  for (const s of Object.values(g.settlements)) {
    if (s.kind !== 'town' && s.kind !== 'castle') continue;
    const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = s; }
  }
  if (!best) return { kind: 'wild', fief: null };
  if (best.owner && best.owner === g.player.clan) return { kind: 'own', fief: best };
  return { kind: 'other', fief: best, clan: g.clans[best.owner] || null };
}

// healthy peasants in your ranks: the wounded are carried, not put to work
export function peasantsWithYou(g) {
  let n = 0; for (const t of playerParty(g)?.troops || []) if (PEASANTS.includes(t.id)) n += Math.max(0, t.count - (t.wounded || 0));
  return n;
}
export function settlersWithYou(g) {
  const fam = g.player.settlers?.n || 0, peas = peasantsWithYou(g);
  return { families: fam, peasants: peas, total: fam + peas };
}

function nearestBlocker(g, x, y) {
  let near = null, nd = NEIGHBOUR_R;
  for (const s of Object.values(g.settlements)) {
    if (s.kind === 'hideout' && s.cleared) continue;
    const d = Math.hypot(s.x - x, s.y - y); if (d < nd) { nd = d; near = s; }
  }
  return near;
}
function enemyNear(g, p) {
  for (const q of Object.values(g.parties)) {
    if (q === p || q.inSettlement || q.prisonerHold) continue;
    if (Math.hypot(q.x - p.x, q.y - p.y) > ENEMY_R) continue;
    if (g.hostile(p, q)) return q;
  }
  return null;
}

// everything the spot asks for, as rows the screen can show; ok when all pass
export function foundingCheck(g) {
  const p = playerParty(g), c = playerClan(g), inv = g.player.inventory.goods;
  const rows = [];
  const add = (id, label, ok, have = null, need = null) => rows.push({ id, label, ok: !!ok, have, need });
  const max = maxVillages(g), mine = foundedVillages(g).length;
  add('tier', Tt('Hanedan katmanı {p1}', { p1: FOUND_TIER }), (c?.tier || 0) >= FOUND_TIER, c?.tier || 0, FOUND_TIER);
  add('count', 'Kurabileceğin köy', mine < max, mine, max);
  const site = siteOf(g);
  if (site) add('site', Tt('Temel zaten atıldı: {p1}', { p1: site.name }), false);
  const busy = g.player.enlisted ? 'Bir beyin sancağı altında hizmettesin.' : p.besieging ? 'Kuşatma sürerken olmaz.' : p.inSettlement ? 'Önce kapıdan çık.' : null;
  if (busy) add('busy', busy, false);
  const gr = groundAt(g, p.x, p.y);
  add('ground', gr.ok ? Tt('Arazi: {p1}', { p1: Tt(GROUND[gr.biome]?.label || BIOMES[gr.biome]?.name || gr.biome) }) : gr.why, gr.ok);
  const near = nearestBlocker(g, p.x, p.y);
  add('room', near ? Tt('Çok yakın: {p1}', { p1: near.name }) : 'Tarlalara yer var', !near);
  const land = landAt(g, p.x, p.y);
  add('land', land.kind === 'own' ? Tt('Kendi toprağın: {p1}', { p1: land.fief.name }) : land.kind === 'wild' ? 'Sahipsiz toprak'
    : Tt('{p1} hanedanının toprağı', { p1: land.clan?.name || land.fief.name }), land.kind !== 'other');
  const foe = enemyNear(g, p);
  add('enemy', foe ? Tt('Yakında düşman var: {p1}', { p1: foe.name || 'silahlı bir bölük' }) : 'Ufuk temiz', !foe);
  const st = settlersWithYou(g);
  add('settlers', 'Yerleşimci', st.total >= MIN_SETTLERS, st.total, MIN_SETTLERS);
  for (const [gid, n] of Object.entries(NEEDS)) add(gid, gid, (inv[gid] || 0) >= n, inv[gid] || 0, n);
  add('gold', 'Altın', g.player.gold >= goldNeed(g), g.player.gold, goldNeed(g));
  return { ok: rows.every(r => r.ok), rows, biome: gr.biome, land, settlers: st };
}

// the village types this spot can hold: what the biome grows, plus the water's gifts
export function typesHere(g, x, y, b) {
  const list = villageTypesForBiome(b).slice();
  if (nearWater(g, x, y) && !list.some(v => v.id === 'fishing')) list.push(VILLAGE_TYPE_INDEX.fishing);
  return list;
}
const usedNames = g => new Set(Object.values(g.settlements).map(s => String(s.name).toLocaleLowerCase('tr')));
export function nameOptions(g, culture, n = 3) {
  const out = [], used = usedNames(g), rng = new RNG(hash(g.seed, g.day, g.nextId, 913));
  for (let i = 0; i < 40 && out.length < n; i++) { const nm = makePlaceName(rng, culture); if (!out.includes(nm) && !used.has(nm.toLocaleLowerCase('tr'))) out.push(nm); }
  return out;
}
// a name the map and the chronicle can carry: letters, spaces, hyphen or apostrophe; and not already taken
export function cleanName(g, raw) {
  const nm = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!NAME_RE.test(nm)) return { ok: false, name: nm, why: 'Ad 3 ile 24 harf arasında olmalı; yalnız harf, boşluk, kesme ve tire.' };
  if (usedNames(g).has(nm.toLocaleLowerCase('tr'))) return { ok: false, name: nm, why: 'Bu adda bir yer zaten var.' };
  return { ok: true, name: nm, why: null };
}

// how many hours of work a day of camping at the site is worth: more hands and a good engineer go faster
export function workRate(g, people) {
  const eng = roleSkill(g, 'engineer', 'engineering') || 0;
  return clamp(0.75 + people / 80, 0.8, 1.4) * (1 + Math.min(0.3, eng / 600));
}

// Laying the foundations: everything is paid and the people join the work. Returns the site or null.
export function startFounding(g, { vtype, name, usePeasants = true }) {
  const chk = foundingCheck(g); if (!chk.ok) return null;
  const nm = cleanName(g, name); if (!nm.ok) return null;
  const p = playerParty(g), c = playerClan(g), me = playerHero(g), inv = g.player.inventory.goods;
  const types = typesHere(g, p.x, p.y, chk.biome);
  const vt = types.find(v => v.id === vtype) || types[0];
  // people walking with you go first; peasants in your ranks fill what is missing, or all of them if you let them
  const fam = g.player.settlers?.n || 0;
  const wantPeas = usePeasants ? chk.settlers.peasants : Math.max(0, MIN_SETTLERS - fam);
  if (fam + Math.min(wantPeas, chk.settlers.peasants) < MIN_SETTLERS) return null;
  const peasTaken = [];
  let peas = 0;
  for (const t of [...p.troops]) {
    if (!PEASANTS.includes(t.id) || peas >= wantPeas) continue;
    const k = Math.min(t.count - (t.wounded || 0), wantPeas - peas); if (k <= 0) continue;
    removeTroops(p, t.id, k); peas += k; peasTaken.push([t.id, k]);
  }
  for (const [gid, n] of Object.entries(NEEDS)) { inv[gid] -= n; if (!inv[gid]) delete inv[gid]; }
  const gold = goldNeed(g);
  g.player.gold -= gold;
  const culture = g.player.settlers?.culture || me?.culture || c.culture;
  g.player.settlers = null;
  const land = chk.land;
  const site = {
    x: p.x, y: p.y, biome: chk.biome, ground: (GROUND[chk.biome] || GROUND.plains).id, vtype: vt.id, name: nm.name, culture,
    families: fam, peasants: peasTaken, people: fam + peas, hours: 0, startDay: g.day, land: land.kind, fief: land.fief?.id || null, gold,
  };
  g.player.founding = site;
  g.chronicle(Tt('{p1}, {p2} için temel attı. {p3} kişi kazmaya, baltaya sarıldı.', { p1: me?.name || '', p2: nm.name, p3: site.people }));
  g.emit('owner', {});
  return site;
}

export const atSite = (g, p = playerParty(g)) => { const s = siteOf(g); return !!(s && p && !p.inSettlement && Math.hypot(p.x - s.x, p.y - s.y) <= AT_SITE_R); };
export const siteProgress = s => s ? clamp(s.hours / BUILD_HOURS, 0, 1) : 0;
export const daysLeft = (g, s) => Math.max(0, Math.ceil((BUILD_HOURS - s.hours) / workRate(g, s.people) / 24 * 10) / 10);

// one hour of the clock: the work moves only while you camp at the stakes. Returns the village once it stands.
export function foundingHour(g, sim) {
  const s = siteOf(g); if (!s) return null;
  if (!g.player.waiting || !atSite(g)) return null;
  const before = Math.floor(siteProgress(s) * 4);
  s.hours += workRate(g, s.people);
  if (Math.floor(siteProgress(s) * 4) !== before) g.emit('owner', {}); // the site on the map grows
  if (s.hours >= BUILD_HOURS) return completeFounding(g);
  return null;
}

// the last roof goes on: the village joins the map as your fief
export function completeFounding(g) {
  const site = siteOf(g); if (!site) return null;
  const c = playerClan(g), me = playerHero(g);
  if (!c) return null;
  const ground = GROUND[site.ground] || GROUND.plains;
  const vt = VILLAGE_TYPE_INDEX[site.vtype] || villageTypesForBiome(site.biome)[0];
  // whose land it is now: a castle may have changed hands while the walls went up
  const land = landAt(g, site.x, site.y);
  const lord = land.kind === 'own' ? land.fief : null;
  const name = usedNames(g).has(site.name.toLocaleLowerCase('tr')) ? site.name + ' ' + Tt('Yeni') : site.name;
  const id = g.uid('PV');
  const s = {
    id, kind: 'village', x: site.x, y: site.y, name, culture: site.culture, biome: site.biome,
    realmOrigin: (land.fief && land.fief.realmOrigin) || g.world.realmAt?.(site.x, site.y)?.id || null,
    owner: c.id, boundTo: lord ? lord.id : null, villages: [], garrison: [], militia: 0, notables: [],
    seed: hash(g.seed, g.day, g.nextId), loyalty: 75, security: clamp(45 + ground.sec, 20, 90),
    raidedUntil: -1, siege: null, visited: true, lastVisit: g.day,
    hearth: Math.round(40 + site.people * 3), vtype: vt.id, produces: vt.produces.map(x => ({ ...x })), store: {}, market: {},
    founded: { day: g.day, by: me?.id || null, ground: ground.id, people: site.people },
  };
  g.settlements[id] = s;
  g._sgrid = null;
  c.fiefs.push(id);
  if (lord) lord.villages.push(id);
  s.notables.push(g.makeNotable(new RNG(s.seed), s.culture, 'headman', s));
  g.player.founding = null;
  addRenown(g, 15, Tt('{p1} kuruldu', { p1: name }));
  g.chronicle(Tt('{p1}, {p2} köyünü kurdu. {p3} kişi ilk ocakları yaktı.', { p1: me?.name || '', p2: name, p3: site.people }));
  g.notify(Tt('{p1} kuruldu. Haritada artık senin köyün var.', { p1: name }), 'good', { type: 'settlement', id }, true);
  g.emit('owner', s);
  return s;
}

// Giving up: the people come back to you, and the timber and tools you can carry off. The gold is spent.
export function abandonFounding(g) {
  const site = siteOf(g); if (!site) return null;
  const p = playerParty(g), inv = g.player.inventory.goods, here = atSite(g, p);
  const back = { hardwood: 0, tools: 0, families: 0, peasants: 0 };
  if (here) {
    const left = 1 - siteProgress(site);
    back.hardwood = Math.floor(NEEDS.hardwood * 0.5 * left); back.tools = Math.floor(NEEDS.tools * 0.5);
    for (const k of ['hardwood', 'tools']) if (back[k]) inv[k] = (inv[k] || 0) + back[k];
    if (site.families) { addSettlers(g, site.families, site.culture); back.families = site.families; }
    for (const [tid, n] of site.peasants || []) { addTroops(p, tid, n); back.peasants += n; }
  }
  g.player.founding = null;
  g.emit('owner', {});
  return back;
}

// how fast a founded village fills, by its ground
export function foundedGrowth(s) { return s.founded ? (GROUND[s.founded.ground]?.grow || 1) : 1; }

// ---- people who walk with you to found a village --------------------------------------------------
export function addSettlers(g, n, culture) {
  const cur = g.player.settlers || { n: 0, culture };
  cur.n += n; if (!cur.culture) cur.culture = culture;
  g.player.settlers = cur;
  return cur.n;
}
// may these people follow you? only a house that can still found a village asks them
export const canTakeSettlers = g => (playerClan(g)?.tier || 0) >= FOUND_TIER && foundedVillages(g).length < maxVillages(g);
// households from your own village: it loses hearths, you gain people to found with
export const FAMILY_PEOPLE = 16;
export function familiesFrom(g, v) {
  if (!v || v.kind !== 'village' || v.owner !== g.player.clan) return 0;
  if ((v.hearth || 0) < 300) return 0;
  if (v.familiesDay != null && g.day - v.familiesDay < 60) return 0;
  return FAMILY_PEOPLE;
}
export function takeFamilies(g, v) {
  const n = familiesFrom(g, v); if (!n) return 0;
  v.hearth -= n * 3; v.familiesDay = g.day; v.loyalty = Math.max(0, (v.loyalty ?? 60) - 5);
  addSettlers(g, n, v.culture);
  return n;
}
// let the people you walk with go: they find a roof in the nearest village of yours, or scatter
export function releaseSettlers(g) {
  const st = g.player.settlers; if (!st?.n) return null;
  const p = playerParty(g);
  let home = null, bd = 220;
  for (const s of Object.values(g.settlements)) if (s.kind === 'village' && s.owner === g.player.clan) { const d = Math.hypot(s.x - p.x, s.y - p.y); if (d < bd) { bd = d; home = s; } }
  if (home) home.hearth = Math.min(900, (home.hearth || 0) + st.n * 3);
  g.player.settlers = null;
  return { n: st.n, home };
}
// people walk slowly and eat; if the bread runs out some drift away
export function settlersDay(g) {
  const st = g.player?.settlers; if (!st || !st.n) return;
  const p = playerParty(g);
  if (p?.starving) {
    const lost = Math.max(1, Math.round(st.n * 0.15)); st.n -= lost;
    g.notify(Tt('Açlık: {p1} göçmen yolda senden ayrıldı.', { p1: lost }), 'war');
    if (st.n <= 0) g.player.settlers = null;
  }
}
// taken prisoner: the people walking with you scatter; the stakes at a site stay where they are
export function settlersScatter(g) {
  const st = g.player?.settlers; if (!st?.n) return 0;
  g.player.settlers = null;
  return st.n;
}
