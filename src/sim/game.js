// Core game state: realms activate as the player explores an infinite world.
import { t as Tt } from '../i18n/index.js';
import { World, REALM_CELL } from '../world/worldgen.js';
import { LANG, t as T } from '../i18n/index.js';
import { RNG, hash, hashStr, clamp, dist } from '../core/rng.js';
import { CULTURES, CULTURE_IDS, makeName, makePlaceName } from '../data/cultures.js';
import { TROOPS, recruitsFor, troopTree, MILITIA, BANDIT_TYPES } from '../data/troops.js';
import { GOODS, GOOD_IDS, pickVillageType, TOWN_CONSUMPTION } from '../data/goods.js';
import { SKILL_IDS, ATTRIBUTES } from '../data/skills.js';
import { makeGenes } from '../gfx/portrait.js';
import { recordLand } from './annals.js';
import { claimLost } from './ambitions.js';
import { hasPact } from './pacts.js';
import { makeBanner, bannerColors } from '../gfx/heraldry.js';
import { NOTABLE_TYPES } from '../data/flavor.js';

export const HOUR_REAL_SEC = 0.5;
import { START_YEAR, DAYS_PER_YEAR, calendarDay, seasonOf, dateParts, civilDate, daylightAt } from './calendar.js';
export { START_YEAR, DAYS_PER_YEAR };
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const SEASON_TR = { spring: 'İlkbahar', summer: 'Yaz', autumn: 'Sonbahar', winter: 'Kış' };
export const ACTIVATE_R = REALM_CELL * 1.7;

const TRAITS = ['honor', 'mercy', 'valor', 'generosity', 'calculating'];

export const NEWS_PER_DAY = 180, NEWS_MAX_DAYS = 6;
export class Game {
  constructor(seed = 1337) {
    this.seed = seed >>> 0;
    this.world = new World(this.seed);
    this.hour = 8; this.day = 0; // elapsed days, independent of calendar migration
    this.calendarOffset = 0;
    this.kingdoms = {}; this.clans = {}; this.heroes = {}; this.settlements = {}; this.parties = {};
    this.activeRealms = new Set();
    this.log = []; this.notices = [];
    this.nextId = 1;
    this.player = null; // {heroId, partyId, ...}
    this.quests = [];
    this.listeners = {};
    this.rng = new RNG(hash(seed, 4242));
    this.simRng = new RNG(hash(seed, 999));
  }
  on(ev, fn) { (this.listeners[ev] ||= []).push(fn); }
  emit(ev, data) { for (const fn of this.listeners[ev] || []) try { fn(data); } catch (e) { console.error(e); } }
  uid(p) { return p + (this.nextId++).toString(36); }

  get season() { return SEASONS[seasonOf(calendarDay(this))]; }
  get year() { return dateParts(calendarDay(this)).year; }
  get dayOfSeason() { return dateParts(calendarDay(this)).dos; }
  // Daily fronts travel across the world. Fog follows the local light
  // cycle, while rain stays consistent with the farms' midnight observation.
  weatherAt(x, y) {
    const sun = this.daylight;
    const [spring,summer,,winter] = sun.weights;
    const phase = (this.seed % 4096) * .01;
    const r = (Math.sin(this.day * .21 + x * .003 + phase) + Math.sin(this.day * .53 + 2 + y * .002 - phase)) * .5;
    const b = this.world?.biome ? this.world.biome(x, y) : 'grass';
    const upland = b === 'snow' || b === 'taiga' || b === 'mountain';
    const arid = b === 'desert' || b === 'oasis';
    const wet = r + .055*spring - .085*summer - (arid ? .34 : 0);
    if (wet > .50 && !arid && winter > (upland ? .24 : .64)) return 'snow';
    if (wet > .79) return 'storm';
    if (wet > .50) return 'rain';
    if (wet > .30 - (upland ? .14*winter : 0)) return 'cloudy';
    if (b !== 'desert' && r < -.85 && (this.hour < sun.rise + 1.5 || this.hour >= sun.set - .5)) return 'fog';
    return 'clear';
  }
  get daylight() { return daylightAt(calendarDay(this)); }
  get isNight() { const sun=this.daylight; return this.hour < sun.rise || this.hour >= sun.set; }
  dateText() { return civilDate(calendarDay(this), LANG === 'en'); }
  age(h) { return ((h.alive === false ? h.deathDay ?? this.day : this.day) - h.birthDay) / DAYS_PER_YEAR; }

  // big: an important line that is also announced in the middle of the screen (see ui/ui.js announce)
  notify(text, kind = 'info', ref = null, big = false) {
    const n = { text, kind, ref, day: this.day, hour: Math.floor(this.hour) }; if (big) n.big = true;
    this.notices.push(n); if (this.notices.length > 200) this.notices.shift();
    this.emit('notice', n);
  }
  // News travels at a rider's pace: what happens far away reaches you days later, unless it touches your
  // realm or your house. A town's inns carry fresher word than the road (see deliverNews).
  notifyFrom(x, y, text, kind = 'info', ref = null, own = false) {
    const pp = this.parties[this.player?.partyId];
    const days = own || !pp ? 0 : Math.min(NEWS_MAX_DAYS, Math.floor(Math.hypot(x - pp.x, y - pp.y) / NEWS_PER_DAY));
    if (!days) return this.notify(text, kind, ref, own);
    (this.player.news ||= []).push({ text, kind, ref, x, y, at: this.day + days, day: this.day });
  }
  deliverNews(pred = n => n.at <= this.day) {
    const q = this.player?.news; if (!q?.length) return 0;
    const keep = [], out = [];
    for (const n of q) (pred(n) ? out : keep).push(n);
    this.player.news = keep;
    for (const n of out) { const ago = this.day - n.day; this.notify(ago > 0 ? Tt('{p1} ({p2} gün önceki haber)', { p1: n.text, p2: ago }) : n.text, n.kind, n.ref); }
    return out.length;
  }
  chronicle(text) { this.log.push({ day: this.day, text }); if (this.log.length > 400) this.log.shift(); }

  // ----- realm activation ------------------------------------------------
  ensureRealmsAround(x, y) {
    const ci = Math.floor(x / REALM_CELL), cj = Math.floor(y / REALM_CELL);
    let added = 0;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      const r = this.world.realmSeedPoint(ci + i, cj + j);
      if (this.kingdoms[r.id]) continue;
      if (dist(r.x, r.y, x, y) > ACTIVATE_R) continue;
      this.createRealm(r); added++;
    }
    return added;
  }

  createRealm(realm) {
    const rng = new RNG(realm.seed);
    const cult = CULTURES[realm.culture];
    const sites = this.world.sitesOfRealm(realm);
    let towns = sites.filter(s => s.kind === 'town'), castles = sites.filter(s => s.kind === 'castle');
    const villages = sites.filter(s => s.kind === 'village'), hideouts = sites.filter(s => s.kind === 'hideout');
    if (!towns.length) {
      const promote = castles.shift() || villages.shift();
      if (promote) { promote.kind = 'town'; towns = [promote]; }
    }
    const kname = makePlaceName(rng, realm.culture);
    const colors = cult.colors;
    const kingdomBanner = makeBanner(rng.fork('kb'), { culture: realm.culture });
    const k = {
      id: realm.id, name: `${kname} ${cult.realmWord}`, short: kname, culture: realm.culture,
      x: realm.x, y: realm.y, banner: kingdomBanner, color: bannerColors(kingdomBanner).primary,
      ruler: null, clans: [], wars: [], truces: {}, exhaustion: {}, alive: true, founded: this.day - rng.int(40, 400) * DAYS_PER_YEAR / 4,
      policies: [], marshal: null,
    };
    this.kingdoms[k.id] = k;

    // settlements
    const fiefs = [];
    for (const s of [...towns, ...castles, ...villages, ...hideouts]) {
      const st = this.makeSettlement(s, rng, k);
      this.settlements[st.id] = st;
      this._sgrid = null;
      if (st.kind === 'town' || st.kind === 'castle') fiefs.push(st);
    }
    // bind villages to nearest fief of same realm
    for (const s of villages) {
      const v = this.settlements[s.id];
      let best = null, bd = Infinity;
      for (const f of fiefs) { const d = dist(f.x, f.y, v.x, v.y); if (d < bd) { bd = d; best = f; } }
      if (best) { v.boundTo = best.id; best.villages.push(v.id); }
    }

    // clans: one per fief roughly + a couple landless
    const nClans = Math.max(2, Math.round(fiefs.length * 0.75) + rng.int(0, 2));
    const clans = [];
    for (let i = 0; i < nClans; i++) clans.push(this.makeClan(rng.fork(i), k, i === 0));
    k.ruler = clans[0].id;
    // distribute fiefs: ruler gets best town, then round-robin
    const sortedFiefs = fiefs.slice().sort((a, b) => (b.kind === 'town') - (a.kind === 'town') || b.prosperity - a.prosperity);
    sortedFiefs.forEach((f, i) => this.setOwner(f, clans[i % clans.length], true));
    // garrisons & lord parties
    for (const f of fiefs) this.fillGarrison(f, rng);
    for (const c of clans) for (const hid of c.members) {
      const h = this.heroes[hid];
      if (h.alive && this.age(h) >= 18 && this.age(h) < 62 && (!h.female || rng.chance(0.25)) && !h.party) {
        this.spawnLordParty(h, rng);
      }
    }
    k.marshal = clans[0].leader;
    this.chronicle(Tt('{p1} tarih sahnesine çıktı.', { p1: k.name }));
    this.emit('realm', k);
    return k;
  }

  makeSettlement(s, rng, k) {
    const r = new RNG(s.seed);
    let uniqueName = s.name;
    if (s.kind !== 'hideout') {
      if (!this._usedSettlementNames) {
        this._usedSettlementNames = new Set(Object.values(this.settlements).map(x => x.name));
      }
      if (this._usedSettlementNames.has(uniqueName)) {
        const nr = new RNG(hash(s.seed, 9137));
        for (let t = 0; t < 16 && this._usedSettlementNames.has(uniqueName); t++) {
          uniqueName = makePlaceName(nr, s.culture);
        }
        if (this._usedSettlementNames.has(uniqueName)) {
          const prefs = ['Yukarı', 'Aşağı', 'Yeni', 'Eski', 'Doğu', 'Batı', 'Kuzey', 'Güney'];
          for (const pf of prefs) {
            const cand = `${pf} ${s.name}`;
            if (!this._usedSettlementNames.has(cand)) { uniqueName = cand; break; }
          }
        }
      }
      this._usedSettlementNames.add(uniqueName);
    }
    const base = {
      id: s.id, kind: s.kind, x: s.x, y: s.y, name: uniqueName, culture: s.culture, biome: s.b, realmOrigin: k.id,
      owner: null, boundTo: null, villages: [], garrison: [], militia: 0, notables: [], seed: s.seed,
      loyalty: 60, security: 60, raidedUntil: -1, siege: null, visited: false, lastVisit: -1,
    };
    if (s.kind === 'town') {
      Object.assign(base, { prosperity: r.int(2200, 7500), wallLevel: r.int(1, 3), market: {}, workshops: [], tournamentDay: r.int(0, 20) });
      const types = ['merchant', 'artisan', 'gang', 'merchant'];
      for (const t of types) base.notables.push(this.makeNotable(r, s.culture, t, base));
      for (const g of GOOD_IDS) base.market[g] = Math.round((TOWN_CONSUMPTION[g] || 0.1) * base.prosperity / 1000 * r.float(3, 9));
      // workshops
      base.workshops = [];
    } else if (s.kind === 'castle') {
      Object.assign(base, { prosperity: r.int(700, 1800), wallLevel: r.int(2, 3), food: 200 });
      base.notables.push(this.makeNotable(r, s.culture, 'landowner', base));
    } else if (s.kind === 'village') {
      const vt = pickVillageType(r, s.b, s.culture);
      Object.assign(base, { hearth: r.int(200, 650), vtype: vt.id, produces: vt.produces, store: {}, market: {} });
      base.notables.push(this.makeNotable(r, s.culture, 'headman', base));
      if (r.chance(0.5)) base.notables.push(this.makeNotable(r, s.culture, 'landowner', base));
    } else if (s.kind === 'hideout') {
      const bt = BANDIT_TYPES.find(b => b.biomes.includes(s.b)) || BANDIT_TYPES[0];
      Object.assign(base, { banditType: bt.id, cleared: false, hidden: true, spawnTimer: r.int(0, 5), name: Tt('{p1} Sığınağı', { p1: s.name }) });
    }
    return base;
  }

  makeNotable(rng, culture, type, settlement) {
    const female = rng.chance(0.3);
    const id = this.uid('n');
    const recruitCulture = culture;
    const n = {
      id, name: makeName(rng, culture, female), female, culture, type, power: rng.int(40, 320),
      genes: makeGenes(rng.fork('g'), { culture, female }), age: rng.int(24, 66), relation: rng.int(-5, 8),
      slots: [], settlement: settlement.id, trait: rng.pick(TRAITS),
    };
    const pool = recruitsFor(recruitCulture, type === 'landowner');
    for (let i = 0; i < 6; i++) n.slots.push(rng.chance(0.55) ? pool[0] : null);
    return n;
  }

  makeHero(rng, { culture, female, age, clan = null, father = null, mother = null, isLord = true }) {
    const id = this.uid('h');
    const genes = makeGenes(rng.fork('g'), { culture, female });
    const traits = {}; for (const t of TRAITS) traits[t] = rng.chance(0.55) ? 0 : rng.pick([-2, -1, -1, 1, 1, 2]);
    const skills = {}; for (const s of SKILL_IDS) skills[s] = Math.round(clamp(rng.gauss(age * 1.6, 20), 0, 250));
    const attrs = {}; for (const a of ATTRIBUTES) attrs[a.id] = rng.int(2, 6);
    const h = {
      id, name: makeName(rng, culture, female), female, culture, clan, birthDay: this.day - Math.round(age * DAYS_PER_YEAR),
      genes, traits, skills, attrs, alive: true, spouse: null, father, mother, children: [], party: null, location: null,
      relation: 0, isLord, hp: 100, level: Math.round(clamp(age / 2, 1, 30)), power: 40 + Math.round(age * 1.2 + rng.int(0, 40)),
      lastMet: -1, prisonerOf: null, pregnantUntil: -1, gold: 0,
    };
    this.heroes[id] = h;
    return h;
  }

  makeClan(rng, k, isRuling) {
    const cult = CULTURES[k.culture];
    const id = this.uid('c');
    const banner = isRuling ? k.banner : makeBanner(rng.fork('b'), { culture: k.culture });
    const c = {
      id, name: makePlaceName(rng, k.culture).replace(/(kent|heim|grad|polis|abad|dun|mont)$/i, '') + 'oğulları', culture: k.culture, kingdom: k.id,
      banner, color: bannerColors(banner).primary, tier: isRuling ? 5 : rng.int(1, 4), renown: 0, influence: rng.int(20, 200),
      gold: rng.int(3000, 30000), members: [], leader: null, fiefs: [],
    };
    c.name = clanName(rng, k.culture);
    c.renown = [0, 60, 180, 450, 1100, 2600, 6000][c.tier] + rng.int(0, 40);
    this.clans[id] = c; k.clans.push(id);
    // family
    const leaderFemale = rng.chance(0.12);
    const la = rng.int(30, 58);
    const leader = this.makeHero(rng.fork('L'), { culture: k.culture, female: leaderFemale, age: la, clan: id });
    c.leader = leader.id; c.members.push(leader.id);
    if (rng.chance(0.8)) {
      const sp = this.makeHero(rng.fork('S'), { culture: k.culture, female: !leaderFemale, age: clamp(la + rng.int(-8, 4), 20, 70), clan: id });
      leader.spouse = sp.id; sp.spouse = leader.id; c.members.push(sp.id);
      const nk = rng.int(0, 4);
      // The younger parent also needs to have been an adult. Space births
      // backwards from the eldest without changing the clan's RNG draw count.
      let kidAge = Math.min(34, la - 20, this.age(sp) - 19);
      for (let i = 0; i < nk; i++) {
        const gap = Math.min(rng.int(1, 4), rng.int(1, 4));
        const kid = this.makeHero(rng.fork('K' + i), { culture: k.culture, female: rng.chance(0.5), age: kidAge, clan: id,
          father: leaderFemale ? sp.id : leader.id, mother: leaderFemale ? leader.id : sp.id });
        leader.children.push(kid.id); sp.children.push(kid.id); c.members.push(kid.id);
        kidAge = Math.max(nk - i - 2, kidAge - gap);
      }
    }
    if (rng.chance(0.5)) {
      const sib = this.makeHero(rng.fork('B'), { culture: k.culture, female: rng.chance(0.3), age: clamp(la + rng.int(-10, 6), 18, 60), clan: id });
      c.members.push(sib.id);
    }
    return c;
  }

  setOwner(settlement, clan, initial = false) {
    const prev = settlement.owner && this.clans[settlement.owner];
    if (prev) prev.fiefs = prev.fiefs.filter(f => f !== settlement.id);
    if (settlement.revolt && settlement.revolt.owner !== clan.id) {
      delete settlement.revolt;
      settlement.truceUntil = this.day + 42;
    }
    if (prev?.id !== clan.id) delete settlement.writ;
    settlement.owner = clan.id; clan.fiefs.push(settlement.id);
    for (const vid of settlement.villages || []) {
      const v = this.settlements[vid]; if (!v) continue;
      const pv = v.owner && this.clans[v.owner]; if (pv) pv.fiefs = pv.fiefs.filter(f => f !== vid);
      v.owner = clan.id; clan.fiefs.push(vid);
    }
    if (!initial) {
      claimLost(this, settlement, prev, clan);
      recordLand(this, settlement, prev, clan);
      this.emit('owner', settlement);
    }
  }
  fillGarrison(f, rng) {
    const k = this.kingdomOfSettlement(f);
    const cul = f.culture;
    const tree = troopTree(cul);
    const n = f.kind === 'town' ? rng.int(70, 160) : rng.int(40, 100);
    const stacks = {};
    for (let i = 0; i < n; i++) {
      const tier = clamp(Math.round(rng.gauss(2.2, 1)), 1, 5);
      const opts = tree.main.filter(id => TROOPS[id].tier === tier);
      const id = opts.length ? rng.pick(opts) : tree.root;
      stacks[id] = (stacks[id] || 0) + 1;
    }
    f.garrison = Object.entries(stacks).map(([id, count]) => ({ id, count, wounded: 0, xp: 0 }));
    f.militia = Math.round(f.kind === 'town' ? f.prosperity / 60 : f.prosperity / 30);
  }

  spawnLordParty(hero, rng) {
    const clan = this.clans[hero.clan];
    const home = clan.fiefs.map(id => this.settlements[id]).find(s => s.kind !== 'village') || this.settlements[clan.fiefs[0]] || this.nearestSettlementOfKingdom(clan.kingdom);
    if (!home) return null;
    const p = this.makeParty('lord', home.x + rng.float(-3, 3), home.y + rng.float(-3, 3), { leader: hero.id, clan: clan.id, kingdom: clan.kingdom, home: home.id });
    const tree = troopTree(hero.culture);
    const n = Math.round(rng.int(25, 70) * (1 + clan.tier * 0.25));
    this.addRandomTroops(p, tree, n, rng, 2.3 + clan.tier * 0.2);
    p.gold = rng.int(800, 4000);
    hero.party = p.id;
    return p;
  }
  addRandomTroops(p, tree, n, rng, meanTier = 2) {
    const add = {};
    for (let i = 0; i < n; i++) {
      const tier = clamp(Math.round(rng.gauss(meanTier, 1.1)), 1, 6);
      const pool = (rng.chance(0.12) ? tree.noble : tree.main).filter(id => TROOPS[id].tier === tier);
      const id = pool.length ? rng.pick(pool) : tree.root;
      add[id] = (add[id] || 0) + 1;
    }
    for (const [id, c] of Object.entries(add)) addTroops(p, id, c);
  }

  makeParty(kind, x, y, o = {}) {
    const id = this.uid('p');
    const p = {
      id, kind, x, y, tx: x, ty: y, heading: 0, troops: [], prisoners: [], leader: o.leader || null, clan: o.clan || null,
      kingdom: o.kingdom || null, home: o.home || null, gold: 0, food: 30, morale: 60, cargo: {}, target: null, path: null,
      mode: 'idle', modeUntil: 0, army: null, besieging: null, inSettlement: null, name: o.name || null, banditType: o.banditType || null,
      created: this.day, moving: false, disorganized: 0, lastBattle: -99,
    };
    this.parties[id] = p;
    if (kind === 'lord') this._marketLords?.add(p);
    return p;
  }
  removeParty(p) {
    if (!p) return;
    if (p.leader) { const h = this.heroes[p.leader]; if (h && h.party === p.id) h.party = null; }
    for (const id of p.heroPrisoners || []) {
      const h = this.heroes[id];
      if (h?.prisonerOf === p.id) h.prisonerOf = null;
    }
    const site = p.besieging;
    const camp = this.settlements[site];
    const lifted = camp?.siege?.by === p.id;
    if (lifted) camp.siege = null;
    for (const q of Object.values(this.parties)) {
      if (q.army === p.id) { q.army = null; q.follow = null; q.mode = 'idle'; }
      if (lifted && q.besieging === site) q.besieging = null;
    }
    if (p.owner === 'player' && p.kind === 'caravan' && !p.disbanding) {
      const cap = p.captain && this.heroes[p.captain];
      const assigned = cap?.caravan === p.id;
      if (assigned) cap.caravan = null;
      const returned = assigned && cap.alive && !cap.isPlayer && !cap.prisonerOf && !cap.mission && !cap.governorOf;
      if (returned && this.player && !this.player.companions.includes(cap.id)) {
        this.player.companions.push(cap.id);
        cap.party = this.player.partyId;
      }
      this.notify(Tt('{p1} yolda dağıtıldı. Mallar ve muhafızlar kayıp{p2}.', { p1: p.name || 'Kervanın', p2: returned ? Tt('; {p1} sağ kurtulup bölüğüne döndü', { p1: cap.name }) : '' }), 'war');
    }
    this._marketLords?.delete(p);
    delete this.parties[p.id];
    this.emit('partyRemoved', p);
  }

  // ----- queries --------------------------------------------------------------
  kingdomOfClan(cid) { const c = this.clans[cid]; return c && this.kingdoms[c.kingdom]; }
  kingdomOfSettlement(s) { return s.owner ? this.kingdomOfClan(s.owner) : this.kingdoms[s.realmOrigin]; }
  kingdomOfParty(p) { return p.kingdom ? this.kingdoms[p.kingdom] : null; }
  nearestSettlementOfKingdom(kid, x = null, y = null) {
    let best = null, bd = Infinity;
    for (const s of Object.values(this.settlements)) {
      if (s.kind === 'hideout' || s.kind === 'village') continue;
      const k = this.kingdomOfSettlement(s); if (!k || k.id !== kid) continue;
      const d = x == null ? 0 : dist(s.x, s.y, x, y); if (d < bd) { bd = d; best = s; }
    }
    return best;
  }
  atWar(kA, kB) {
    if (!kA || !kB || kA === kB) return false;
    const a = typeof kA === 'string' ? this.kingdoms[kA] : kA; const bid = typeof kB === 'string' ? kB : kB.id;
    return !!a && a.wars.includes(bid);
  }
  hostile(pa, pb) {
    if (pa === pb) return false;
    if (pa.kind === 'wayfarer' || pb.kind === 'wayfarer') { const o = pa.kind === 'wayfarer' ? pb : pa, w = o === pa ? pb : pa; return o.kind === 'player' && !!this.player.hostileTo?.includes(w.id); } // the road's small folk quarrel with no one
    if (pa.kind === 'wolves' || pb.kind === 'wolves') { const o = pa.kind === 'wolves' ? pb : pa; return o.kind === 'player'; }
    if (pa.kind === 'hunter' || pb.kind === 'hunter') { const o = pa.kind === 'hunter' ? pb : pa; return o.kind === 'player'; } // they want one man only
    const bandit = p => p.kind === 'bandit' || p.kind === 'deserter';
    if (bandit(pa) && bandit(pb)) return false;
    if (pa.kind === 'refugee' || pb.kind === 'refugee') { const r = pa.kind === 'refugee' ? pa : pb, o = r === pa ? pb : pa; return bandit(o) || (o.kind === 'player' && !!this.player.hostileTo?.includes(r.id)); } // nobody's war but the wolves'
    if (bandit(pa) || bandit(pb)) return true;
    const ka = this.partyKingdomId(pa), kb = this.partyKingdomId(pb);
    const isPl = p => p.kind === 'player' || p.owner === 'player';
    if (isPl(pa) && isPl(pb)) return false;
    if (isPl(pa) || isPl(pb)) {
      const other = isPl(pa) ? pb : pa;
      if (this.player?.hostileTo?.includes(other.id)) return true;
      const ok = this.partyKingdomId(other);
      if (ok && hasPact(this,ok,'passage')) return false;
      if (ok && (this.player?.hostileKingdoms?.includes(ok) || this.player?.rebelFrom === ok)) return true;
      return this.atWar(this.playerKingdomId(), ok);
    }
    return this.atWar(ka, kb);
  }
  partyKingdomId(p) {
    if (p.kind === 'player') return this.playerKingdomId();
    if (p.owner === 'player') return this.playerKingdomId();
    if (p.kind === 'caravan' || p.kind === 'villager' || p.kind === 'refugee') { const s = this.settlements[p.home]; const k = s && this.kingdomOfSettlement(s); return k && k.id; }
    return p.kingdom;
  }
  playerKingdomId() { const c = this.clans[this.player?.clan]; return c ? c.kingdom : null; }
  settlementsNear(x, y, r, kinds = null) {
    const out = [];
    const C = 128;
    if (!this._sgrid) {
      this._sgrid = new Map();
      for (const s of Object.values(this.settlements)) { const k = Math.floor(s.x / C) + ',' + Math.floor(s.y / C); let a = this._sgrid.get(k); if (!a) this._sgrid.set(k, a = []); a.push(s); }
    }
    const i0 = Math.floor((x - r) / C), i1 = Math.floor((x + r) / C), j0 = Math.floor((y - r) / C), j1 = Math.floor((y + r) / C);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const s of this._sgrid.get(i + ',' + j) || []) {
      if (kinds && !kinds.includes(s.kind)) continue;
      if (Math.abs(s.x - x) < r && Math.abs(s.y - y) < r && dist(s.x, s.y, x, y) < r) out.push(s);
    }
    return out;
  }
  // Find a passable dry-land coordinate near (x, y) within [rMin, rMax] (QA-038).
  findDrySpot(x, y, rMin = 2, rMax = 12, rng = null) {
    const ok = (px, py) => this.world.height(px, py) >= 0.25 && !this.world.isRiver(px, py) && this.world.speedAt(px, py) > 0;
    const a0 = rng ? rng.float(0, Math.PI * 2) : 0;
    const steps = 16;
    for (let ring = 0; ring < 6; ring++) {
      const r = rMin + (rMax - rMin) * (ring / 5);
      for (let i = 0; i < steps; i++) {
        const a = a0 + (i / steps) * Math.PI * 2;
        const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
        if (ok(px, py)) return { x: px, y: py };
      }
    }
    for (let r = Math.max(2, rMax); r <= Math.max(40, rMax * 3); r += 4) {
      for (let i = 0; i < steps; i++) {
        const a = a0 + (i / steps) * Math.PI * 2;
        const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
        if (ok(px, py)) return { x: px, y: py };
      }
    }
    return ok(x, y) ? { x, y } : { x, y };
  }
}

export function clanName(rng, culture) {
  const base = makeName(rng, culture, false);
  // Stored in one form for every language; i18n PATTERNS turn these shapes into English when shown.
  const fmt = { steppe: n => `${n} Oğulları`, north: n => `${n}ingler`, west: n => `${n} Hanedanı`, desert: n => `Benî ${n}`,
    empire: n => `${n}os Evi`, forest: n => `${n}viçler`, highland: n => `Mac${n.toLowerCase()} Klanı` }[culture] || (n => `${n} Hanedanı`);
  return fmt(base);
}

export function addTroops(p, id, count, wounded = 0, xp = 0) {
  if (count <= 0) return;
  let st = p.troops.find(t => t.id === id);
  if (!st) { st = { id, count: 0, wounded: 0, xp: 0 }; p.troops.push(st); }
  st.count += count; st.wounded += wounded;
  if (xp > 0) st.xp = (st.xp || 0) + xp;
}
export function removeTroops(p, id, count) {
  if (!Number.isSafeInteger(count) || count <= 0) return 0;
  const st = p.troops.find(t => t.id === id); if (!st) return 0;
  const n = Math.min(count, st.count);
  st.count -= n; st.wounded = Math.min(st.wounded, st.count);
  if (st.count <= 0) p.troops = p.troops.filter(t => t !== st);
  return n;
}
export const troopCount = p => p.troops.reduce((a, t) => a + t.count, 0);
export const healthyCount = p => p.troops.reduce((a, t) => a + t.count - t.wounded, 0);
export function partyPower(p, game) {
  let v = 0;
  for (const t of p.troops) { const tr = TROOPS[t.id]; if (!tr) continue; v += (t.count - t.wounded) * Math.pow(2 + tr.tier, 1.5) * (tr.mounted ? 1.3 : 1) * (tr.rng ? 1.1 : 1); }
  if (p.leader && game) { const h = game.heroes[p.leader]; if (h) v += h.power * 0.4; }
  return v;
}
