// Fief management: buildings, construction, daily projects, governors, tax policy, food stores,
// garrison growth and the itemised daily change of prosperity, loyalty, security, militia and food.
// Every number the player sees in the "Tımar Divanı" comes from fiefReport(), and the simulation
// applies exactly the same report each day, so the tooltips never lie.
import { t as Tt } from '../i18n/index.js';
import { clamp, hashStr } from '../core/rng.js';
import { TROOPS, recruitsFor } from '../data/troops.js';
import { lawRows, lawMod } from './council.js';
import { perkEffects } from './player.js';
import { prosperityDrift } from './warzone.js';

export const BUILDINGS = {
  walls:    { name: 'Surlar',          icon: '♜', kinds: ['town', 'castle'], cost: 160, max: 3, desc: 'Kuşatmada savunmanın en büyük dayanağı. Her seviye kuşatanların işini zorlaştırır.', eff: lv => `Sur seviyesi ${lv}` },
  barracks: { name: 'Kışla',           icon: '⚑', kinds: ['town', 'castle'], cost: 110, max: 3, desc: 'Her gün garnizona yerli gençlerden asker yazılır; garnizon tavanı yükselir.', eff: lv => Tt('+{p1} asker/gün, tavan +{p2}', { p1: lv, p2: lv * 60 }) },
  drill:    { name: 'Talim Meydanı',   icon: '⚔', kinds: ['town', 'castle'], cost: 120, max: 3, desc: 'Garnizon her gün tecrübe kazanır; zamanla daha yüksek kademelere yükselir.', eff: lv => Tt('+{p1} tecrübe/gün', { p1: lv * 3 }) },
  granary:  { name: 'Ambar',           icon: '⛁', kinds: ['town', 'castle'], cost: 90,  max: 3, desc: 'Bolluk günlerinde erzak biriktirir, kıtlıkta ve kuşatmada halkı doyurur.', eff: lv => `Erzak deposu ${foodCap({ buildings: { granary: lv } })}` },
  gardens:  { name: 'Bağ ve Bostanlar', icon: '❦', kinds: ['town', 'castle'], cost: 80,  max: 3, desc: 'Sur içi bahçeler ve meyve bağları; günlük erzak ve az da olsa refah getirir.', eff: lv => Tt('+{p1} erzak/gün', { p1: lv * 2 }) },
  market:   { name: 'Kapalı Çarşı',    icon: '⚖', kinds: ['town'],           cost: 130, max: 3, desc: 'Tüccarlar ve loncalar. Vergi gelirini artırır.', eff: lv => `Vergi +%${lv * 10}` },
  forum:    { name: 'Divanhane',       icon: '⚜', kinds: ['town'],           cost: 120, max: 3, desc: 'Halkın derdini dinlediğin, ileri gelenlerin toplandığı salon. Sadakat ve nüfuz getirir.', eff: lv => Tt('Sadakat +{p1}/gün, nüfuz +{p2}/gün', { p1: (lv * 0.3).toFixed(1), p2: (lv * 0.2).toFixed(1) }) },
  aqueduct: { name: 'Su Kemerleri',    icon: '⌒', kinds: ['town'],           cost: 140, max: 3, desc: 'Çeşmeler, hamamlar, temiz su. Refah her gün biraz daha artar.', eff: lv => Tt('Refah +{p1}/gün', { p1: (lv * 0.8).toFixed(1) }) },
  kilns:    { name: 'Kireç Ocakları',  icon: '♨', kinds: ['town', 'castle'], cost: 70,  max: 3, desc: 'Harç, tuğla, kireç. Bütün inşaatlar daha hızlı ilerler.', eff: lv => Tt('İnşaat +%{p1}', { p1: lv * 25 }) },
  militia:  { name: 'Milis Ocağı',     icon: '⛨', kinds: ['town', 'castle'], cost: 90,  max: 3, desc: 'Kent halkından yedek savunucular. Kuşatmada surlara çıkarlar.', eff: lv => Tt('Milis tavanı +{p1}, artış +{p2}/gün', { p1: lv * 20, p2: (lv * 0.5).toFixed(1) }) },
};
export const BUILDING_IDS = Object.keys(BUILDINGS);

export const DAILY = {
  festival: { name: 'Şenlik ve oyunlar', desc: 'Halk eğlenir, efendisini sever.', eff: 'Sadakat +1/gün' },
  drills:   { name: 'Milis talimi',      desc: 'Esnaf ve çıraklar kalkan tutmayı öğrenir.', eff: 'Milis +1/gün' },
  housing:  { name: 'Mahalle inşası',    desc: 'Yeni evler, yeni dükkânlar.', eff: 'Refah +1/gün' },
  repair:   { name: 'Yol ve köprü onarımı', desc: 'Bağlı köylerin yolları düzelir.', eff: 'Bağlı köylerin hanesi +0,5/gün' },
};
export const TAX = {
  low:    { name: 'Hafif',   mul: 0.7,  loyalty: 0.6,  prosperity: 1,    desc: 'Halk rahat nefes alır.' },
  normal: { name: 'Olağan',  mul: 1,    loyalty: 0,    prosperity: 0,    desc: 'Âdet neyse o.' },
  high:   { name: 'Ağır',    mul: 1.35, loyalty: -0.8, prosperity: -1.5, desc: 'Kese dolar, gönüller soğur.' },
};

// ---------------------------------------------------------------------------------------------
export function ensureFief(s) {
  if (s.kind !== 'town' && s.kind !== 'castle') return s;
  if (!s.buildings) {
    const h = hashStr(s.id || s.name || 'x');
    s.buildings = {};
    for (const id of BUILDING_IDS) if (BUILDINGS[id].kinds.includes(s.kind)) s.buildings[id] = 1 + ((h >> (id.length * 2)) % 3 === 0 ? 1 : 0);
    s.buildings.walls = clamp(s.wallLevel || s.buildings.walls || 1, 1, 3);
  }
  s.build ||= { queue: [], progress: 0 };
  s.daily ||= s.kind === 'town' ? 'festival' : 'drills';
  s.tax ||= 'normal';
  if (s.foodStock == null) s.foodStock = Math.round(foodCap(s) * 0.6);
  s.wallLevel = s.buildings.walls;
  return s;
}
export const level = (s, id) => (s.buildings && s.buildings[id]) || 0;
export function foodCap(s) { return (s.kind === 'castle' ? 30 : 40) + level(s, 'granary') * 40; }
export function garrisonCap(s) { return (s.kind === 'castle' ? 110 : 160) + level(s, 'barracks') * 60; }
export function militiaCap(s) { return Math.round((s.kind === 'castle' ? (s.prosperity || 1000) / 20 : (s.prosperity || 1000) / 40) + level(s, 'militia') * 20); }
export function garrisonCount(s) { return (s.garrison || []).reduce((a, t) => a + t.count, 0); }
export function buildCost(s, id) { const b = BUILDINGS[id]; const lv = level(s, id); return Math.round(b.cost * lv * (s.kind === 'castle' ? 0.85 : 1)); }
export function canBuild(s, id) { const b = BUILDINGS[id]; return b && b.kinds.includes(s.kind) && level(s, id) < b.max; }
export function governorOf(g, s) { const h = s.governor && g.heroes[s.governor]; return h && h.alive ? h : null; }

export function buildRate(g, s) {
  const rows = [];
  rows.push(['Ustalar', s.kind === 'castle' ? 5 : 6]);
  if (s.kind === 'town') rows.push(['Refah', Math.round((s.prosperity || 1000) / 1000 * 10) / 10]);
  const base = rows.reduce((a, r) => a + r[1], 0);
  const k = level(s, 'kilns'); if (k) rows.push([Tt('Kireç ocakları ({p1})', { p1: k }), Math.round(base * 0.25 * k * 10) / 10]);
  const gov = governorOf(g, s); if (gov) { const e = Math.round(base * Math.min(0.6, (gov.skills.engineering || 0) / 250) * 10) / 10; if (e) rows.push([Tt('Vali: {p1} (Mühendislik)', { p1: gov.name }), e]); }
  { const K = g.kingdomOfSettlement ? g.kingdomOfSettlement(s) : null; const bm = lawMod(g, K, 'build'); if (bm) rows.push(['Kanunlar', Math.round(base * bm * 10) / 10]); }
  if (s.siege) rows.push(['Kuşatma altında', -Math.round(rows.reduce((a, r) => a + r[1], 0) * 0.8 * 10) / 10]);
  return { rows, total: Math.max(0, Math.round(rows.reduce((a, r) => a + r[1], 0) * 10) / 10) };
}

export function taxIncome(g, s) {
  ensureFief(s);
  const rows = [];
  if (s.kind === 'town') rows.push(['Şehir vergisi', s.prosperity * 0.04 * (0.5 + s.loyalty / 100)]);
  else rows.push(['Kale gelirleri', 40]);
  const base = rows[0][1];
  const m = level(s, 'market'); if (m && s.kind === 'town') rows.push([Tt('Kapalı çarşı ({p1})', { p1: m }), base * 0.1 * m]);
  const t = TAX[s.tax] || TAX.normal; if (t.mul !== 1) rows.push([Tt('Vergi oranı: {p1}', { p1: t.name }), (base + (rows[1]?.[1] || 0)) * (t.mul - 1)]);
  const gov = governorOf(g, s); if (gov && (gov.skills.steward || 0) > 20) rows.push([Tt('Vali: {p1} (Kâhyalık)', { p1: gov.name }), base * Math.min(0.25, gov.skills.steward / 800)]);
  for (const [l, v] of lawRows(g, g.kingdomOfSettlement ? g.kingdomOfSettlement(s) : null, 'tax', base)) rows.push([l, v]);
  if (s.siege) rows.push(['Kuşatma', -base * 0.6]);
  const out = rows.map(([a, b]) => [a, Math.round(b)]);
  return { rows: out, total: Math.max(0, out.reduce((a, r) => a + r[1], 0)) };
}

// The itemised daily change. foodShort: food the town market could not supply today.
export function fiefReport(g, s, { foodShort = null } = {}) {
  ensureFief(s);
  const owner = g.clans[s.owner];
  const gov = governorOf(g, s);
  const tax = TAX[s.tax] || TAX.normal;
  const isTown = s.kind === 'town';
  const K = g.kingdomOfSettlement ? g.kingdomOfSettlement(s) : null;
  const r = { prosperity: [], loyalty: [], security: [], militia: [], food: [], garrison: [] };
  const add = (k, label, v) => { if (v && Math.abs(v) >= 0.05) r[k].push([label, Math.round(v * 10) / 10]); };

  // ---- food
  if (foodShort == null) foodShort = s.lastFoodShort || 0;
  const gardens = level(s, 'gardens');
  if (isTown) add('food', foodShort > 0.5 ? 'Pazarda erzak az' : 'Pazar halkı doyuruyor', foodShort > 0.5 ? -foodShort : 2);
  else { add('food', 'Bağlı köylerin teslimatı', 2); if (!s.siege) add('food', 'Garnizonun yediği', -garrisonCount(s) / 60); }
  if (gardens) add('food', Tt('Bağ ve bostanlar ({p1})', { p1: gardens }), gardens * 2);
  if (s.siege) {
    // The daily ledger owns wall rations, even when a relief force interrupts
    // the camp UI. Civilian provisions are handled separately by civiliansDay.
    add('food', 'Kuşatma: yollar kesik', isTown ? -3 : -2);
    const onDuty = garrisonCount(s) + Math.round(s.militia || 0);
    if (onDuty) add('food', 'Garnizonun yediği', -Math.max(4, onDuty * .08));
  }
  const foodDelta = r.food.reduce((a, x) => a + x[1], 0);
  const starving = (s.foodStock || 0) + foodDelta < 0;
  // Granaries prevent starvation. A shortage still hurts trade and public
  // confidence, without applying a second penalty to a starving town.
  const shortage = isTown && !starving && foodShort > .5 ? foodShort : 0;

  if (isTown) {
    // ---- prosperity
    add('prosperity', starving ? 'Kıtlık' : 'Doygun halk', starving ? -6 : 2);
    add('prosperity', 'Pazarda erzak az', -shortage);
    if (g.kingdomOfSettlement) {
      const drift = prosperityDrift(g, s);
      add('prosperity', drift < 0 ? 'Savaş' : 'Barış', drift);
    }
    if (s.siege) add('prosperity', 'Kuşatma', -5);
    const aq = level(s, 'aqueduct'); if (aq) add('prosperity', `Su kemerleri (${aq})`, aq * 0.8);
    if (gardens) add('prosperity', 'Bağ ve bostanlar', gardens * 0.3);
    if (s.daily === 'housing' && !s.build.queue.length) add('prosperity', 'Mahalle inşası', 1);
    add('prosperity', `Vergi: ${tax.name}`, tax.prosperity);
    if (gov) add('prosperity', Tt('Vali: {p1} (Kâhyalık)', { p1: gov.name }), Math.min(2, (gov.skills.steward || 0) / 120));
    if (owner && owner.id === g.player?.clan) {
      const pp = perkEffects(g).prosperity || 0;
      if (pp > 0) add('prosperity', 'Yetenekler', pp * 40);
    }
    for (const [l, v] of lawRows(g, K, 'prosperity')) add('prosperity', l, v);
    if (s.loyalty < 25) add('prosperity', 'Huzursuz halk', -2);
    if ((s.security ?? 50) < 20) add('prosperity', 'Sokaklarda haydutlar', -1);
    if (s.prosperity > 7000) add('prosperity', 'Kalabalık ve pahalılık', -(s.prosperity - 7000) / 600);
  }
  // ---- loyalty
  const L = s.loyalty ?? 50;
  add('loyalty', L < 50 ? 'Yerleşen düzen' : 'Halkın beklentisi büyüyor',
    (50 - L) * 0.025 - (isTown ? Math.max(0, L - 80) * .07 : 0));
  if (owner) add('loyalty', owner.culture === s.culture ? 'Efendi bizden' : 'Yabancı efendi', owner.culture === s.culture ? 0.4 : -0.6);
  if (gov) {
    add('loyalty', `Vali: ${gov.name}`, 0.5 + Math.min(1, (gov.skills.leadership || 0) / 200));
    if (gov.culture && gov.culture !== s.culture) add('loyalty', 'Valinin dili yabancı', -0.3);
  }
  const fo = level(s, 'forum'); if (fo && isTown) add('loyalty', `Divanhane (${fo})`, fo * 0.3);
  if (s.daily === 'festival' && !s.build.queue.length) add('loyalty', 'Şenlikler', 1);
  add('loyalty', `Vergi: ${tax.name}`, tax.loyalty);
  if (starving) add('loyalty', 'Açlık', -2);
  add('loyalty', 'Pazarda erzak az', -shortage / 8);
  for (const [l, v] of lawRows(g, K, 'loyalty')) add('loyalty', l, v);
  if (owner && owner.fiefs.length > 4 && owner.id === g.player?.clan) add('loyalty', 'Çok dağınık topraklar', -0.2 * (owner.fiefs.length - 4));

  // ---- security
  add('security', 'Garnizon', garrisonCount(s) / 100 - 0.5);
  if (s.militia > 40) add('security', 'Milis devriyeleri', Math.min(0.6, s.militia / 300));
  if (gov) add('security', `Vali: ${gov.name} (Taktik)`, Math.min(1, (gov.skills.tactics || 0) / 200));
  if (s.siege) add('security', 'Kuşatma', -1);
  for (const [l, v] of lawRows(g, K, 'security')) add('security', l, v);

  // ---- militia
  const cap = militiaCap(s), mil = s.militia || 0;
  if (mil < cap && !(s.siege && starving)) {
    add('militia', 'Gönüllüler', isTown ? s.prosperity / 3000 : 0.5);
    const ml = level(s, 'militia'); if (ml) add('militia', Tt('Milis ocağı ({p1})', { p1: ml }), ml * 0.5);
    if (s.daily === 'drills' && !s.build.queue.length) add('militia', 'Milis talimi', 1);
    if (gov) add('militia', `Vali: ${gov.name}`, Math.min(1, (gov.skills.leadership || 0) / 250));
    for (const [l, v] of lawRows(g, K, 'militia')) add('militia', l, v);
  } else if (mil > cap + 1) add('militia', 'Tavanın üstünde, dağılıyor', -Math.min(3, (mil - cap) * 0.1));
  if (starving) add('militia', 'Açlık', s.siege ? -mil * .1 : -1);

  // ---- garrison
  const bl = level(s, 'barracks');
  if (bl && garrisonCount(s) < garrisonCap(s) && !s.siege)
    add('garrison', Tt('Kışla ({p1})', { p1: bl }), Math.min(bl, garrisonCap(s) - garrisonCount(s)));
  if (starving && s.siege) add('garrison', 'Kuşatmada açlık', -Math.ceil(garrisonCount(s) * 0.06));

  const sum = k => Math.round(r[k].reduce((a, x) => a + x[1], 0) * 10) / 10;
  return { ...r, foodDelta: Math.round(foodDelta * 10) / 10, starving, totals: { prosperity: sum('prosperity'), loyalty: sum('loyalty'), security: sum('security'), militia: sum('militia'), garrison: sum('garrison') } };
}

// Called once a day by the simulation for every town and castle.
export function fiefDay(sim, s, { foodShort = 0 } = {}) {
  const g = sim.g;
  ensureFief(s);
  s.lastFoodShort = foodShort;
  const rep = fiefReport(g, s, { foodShort });
  s.foodStock = clamp((s.foodStock || 0) + rep.foodDelta, 0, foodCap(s));
  if (s.kind === 'town') s.prosperity = clamp(s.prosperity + rep.totals.prosperity, 500, 14000);
  s.loyalty = clamp((s.loyalty ?? 50) + rep.totals.loyalty, 0, 100);
  s.security = clamp((s.security ?? 50) + rep.totals.security, 0, 100);
  s.militia = clamp((s.militia || 0) + rep.totals.militia, 0, 999);
  // garrison growth & losses
  const owner = g.clans[s.owner];
  const gGrow = rep.garrison.filter(x => x[1] > 0).reduce((a, x) => a + x[1], 0);
  if (gGrow > 0) {
    const root = recruitsFor(owner?.culture || s.culture)[0];
    if (root && TROOPS[root]) { const st = s.garrison.find(t => t.id === root); if (st) st.count += gGrow; else s.garrison.push({ id: root, count: gGrow, wounded: 0, xp: 0 }); }
  }
  const gLoss = -rep.garrison.filter(x => x[1] < 0).reduce((a, x) => a + x[1], 0);
  if (s.siege) s.siege.starving = rep.starving;
  // Pick a soldier, not a row. Splitting a stack must never change the
  // number lost, nor leave more wounded than survivors.
  let left = garrisonCount(s);
  for (let i = 0; i < gLoss && left > 0; i++, left--) {
    let index = Math.floor(sim.rng.next() * left);
    for (const t of s.garrison) {
      if (index < t.count) {
        t.count--;
        t.wounded = Math.min(t.wounded || 0,t.count);
        break;
      }
      index -= t.count;
    }
  }
  s.garrison = s.garrison.filter(t => t.count > 0);
  // drill: xp and upgrades
  const dl = level(s, 'drill');
  if (dl) for (const t of s.garrison.slice()) {
    const tr = TROOPS[t.id]; if (!tr?.upgrades?.length || !tr.xpToUpgrade) continue;
    t.xp = (t.xp || 0) + dl * 3 * t.count;
    const n = Math.min(t.count - (t.wounded || 0), Math.floor(t.xp / tr.xpToUpgrade));
    if (n > 0) {
      const to = tr.upgrades[Math.floor(sim.rng.next() * tr.upgrades.length)];
      t.count -= n; t.xp -= n * tr.xpToUpgrade;
      const dst = s.garrison.find(x => x.id === to); if (dst) dst.count += n; else s.garrison.push({ id: to, count: n, wounded: 0, xp: 0 });
    }
  }
  s.garrison = s.garrison.filter(t => t.count > 0);
  for (const t of s.garrison) if (t.wounded) t.wounded = Math.max(0, t.wounded - Math.ceil(t.wounded * 0.2));
  // influence from forum
  const fo = level(s, 'forum'); if (fo && owner) owner.influence = (owner.influence || 0) + fo * 0.2;
  // daily project side effects
  if (s.daily === 'repair' && !s.build.queue.length) for (const v of Object.values(g.settlements)) if (v.kind === 'village' && v.boundTo === s.id) v.hearth = Math.min(900, v.hearth + 0.5);
  // construction
  const rate = buildRate(g, s).total;
  if (!s.build.queue.length && owner && owner.id !== g.player?.clan) aiPickProject(s);
  const cur = s.build.queue[0];
  if (cur) {
    if (!canBuild(s, cur)) { s.build.queue.shift(); s.build.progress = 0; }
    else {
      s.build.progress += rate;
      const need = buildCost(s, cur);
      if (s.build.progress >= need) {
        s.build.progress -= need; s.buildings[cur] = level(s, cur) + 1; s.build.queue.shift();
        if (cur === 'walls') s.wallLevel = s.buildings.walls;
        if (owner && owner.id === g.player?.clan) g.notify(Tt('{p1}: {p2} {p3}. seviyeye ulaştı.', { p1: s.name, p2: BUILDINGS[cur].name, p3: s.buildings[cur] }), 'good', { type: 'settlement', id: s.id });
        if (!s.build.queue.length) s.build.progress = 0;
      }
    }
  }
  // governor sanity: a governor whose clan no longer owns the fief goes home
  const gov = governorOf(g, s);
  if (s.governor && (!gov || gov.clan !== s.owner)) releaseGovernor(g, s);
  return rep;
}

const AI_ORDER = { town: ['walls', 'market', 'barracks', 'granary', 'forum', 'aqueduct', 'militia', 'walls', 'drill', 'kilns', 'gardens'], castle: ['walls', 'barracks', 'granary', 'militia', 'drill', 'walls', 'gardens', 'kilns'] };
function aiPickProject(s) {
  for (const id of AI_ORDER[s.kind] || []) if (canBuild(s, id)) { s.build.queue.push(id); return; }
}

// ---- player actions --------------------------------------------------------------------------
export function queueBuilding(s, id) { ensureFief(s); if (!canBuild(s, id)) return false; const already = s.build.queue.filter(x => x === id).length; if (level(s, id) + already >= BUILDINGS[id].max) return false; s.build.queue.push(id); return true; }
export function unqueue(s, i) { if (i === 0) s.build.progress = 0; s.build.queue.splice(i, 1); }
export function promote(s, i) { if (i <= 0) return; const [x] = s.build.queue.splice(i, 1); s.build.queue.unshift(x); s.build.progress = 0; }
export const GOLD_PER_POINT = 9;
export function rushCost(s) { const cur = s.build.queue[0]; if (!cur) return 0; return Math.ceil(Math.max(0, buildCost(s, cur) - s.build.progress) * GOLD_PER_POINT); }
export function rush(g, s) {
  const cost = rushCost(s); if (!cost || g.player.gold < cost) return false;
  g.player.gold -= cost; s.build.progress = buildCost(s, s.build.queue[0]); return cost;
}
export function setGovernor(g, s, heroId) {
  releaseGovernor(g, s);
  const h = g.heroes[heroId]; if (!h) return false;
  for (const o of Object.values(g.settlements)) if (o.governor === heroId) releaseGovernor(g, o);
  s.governor = h.id; h.governorOf = s.id; h.party = null; h.location = s.id;
  g.player.companions = g.player.companions.filter(id => id !== h.id);
  for (const [role, id] of Object.entries(g.player.roles || {})) if (id === h.id) g.player.roles[role] = null;
  return true;
}
export function releaseGovernor(g, s) {
  const h = s.governor && g.heroes[s.governor];
  s.governor = null;
  if (!h) return;
  h.governorOf = null;
  if (h.alive && h.clan === g.player?.clan && !g.player.companions.includes(h.id)) {
    g.player.companions.push(h.id); h.party = g.player.partyId; h.location = null;
    g.notify(Tt('{p1} valilikten ayrıldı ve bölüğüne döndü.', { p1: h.name }), 'info');
  }
}
export function governorCandidates(g) {
  return g.player.companions.map(id => g.heroes[id]).filter(h => h && h.alive && !h.prisonerOf);
}
export function governorScore(h) { return Math.round((h.skills.steward || 0) + (h.skills.engineering || 0) * 0.8 + (h.skills.leadership || 0) * 0.7 + (h.skills.tactics || 0) * 0.4); }
