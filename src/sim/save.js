import { proper } from '../i18n/index.js';
// Save / load through IndexedDB (falls back to localStorage). The world itself regenerates from the seed.
import { Game } from './game.js';
import { ITEMS } from '../data/items.js';
import { RNG } from '../core/rng.js';
import { makeGenes } from '../gfx/portrait.js';

const DB = 'sancak', STORE = 'saves', KEY = 'slot1', LS = 'sancak.save.slot1', META = 'sancak.save.meta';
import { migrateCalendar } from './calendar.js';
const FIELDS = ['calendarOffset', 'calendarCutover', 'festivalCutover', 'seed', 'hour', 'day', 'kingdoms', 'clans', 'heroes', 'settlements', 'parties', 'log', 'notices', 'nextId', 'player', 'quests', 'chiefs'];
const BASE_ITEM_IDS = new Set(Object.keys(ITEMS));

const r2 = v => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : v);
const isEmptyObj = v => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0;

function packStacks(list) {
  if (!Array.isArray(list) || !list.length) return undefined;
  return list.map(t => {
    const w = t.wounded || 0, x = t.xp || 0;
    if (!w && !x) return [t.id, t.count];
    if (!x) return [t.id, t.count, w];
    return [t.id, t.count, w, x];
  });
}
function unpackStacks(list) {
  if (!Array.isArray(list)) return [];
  return list.map(t => Array.isArray(t)
    ? { id: t[0], count: t[1], wounded: t[2] || 0, xp: t[3] || 0 }
    : { id: t.id, count: t.count, wounded: t.wounded || 0, xp: t.xp || 0 });
}

function packGenes(genes, isPlayer = false) {
  if (!genes || typeof genes !== 'object') return genes;
  if (!isPlayer && typeof genes._s === 'number') return genes._s;
  const out = { ...genes };
  delete out._s;
  return out;
}
function unpackGenes(genes, culture, female) {
  if (typeof genes === 'number') return makeGenes(new RNG(genes), { culture, female: !!female });
  return genes;
}

function packSettlement(s) {
  const o = {};
  for (const k of Object.keys(s)) {
    if (k.startsWith('_')) continue;
    const v = s[k];
    if (k === 'x' || k === 'y') { o[k] = r2(v); continue; }
    if (k === 'garrison') { const pk = packStacks(v); if (pk) o[k] = pk; continue; }
    if (k === 'prisoners') { const pk = packStacks(v); if (pk) o[k] = pk; continue; }
    if (k === 'notables') {
      if (Array.isArray(v) && v.length) o[k] = v.map(n => ({ ...n, genes: packGenes(n.genes, false) }));
      continue;
    }
    if ((k === 'siege' || k === 'boundTo' || k === 'owner') && v == null) continue;
    if ((k === 'raidedUntil' || k === 'lastVisit') && v === -1) continue;
    if (k === 'visited' && v === false) continue;
    if ((k === 'villages' || k === 'workshops') && Array.isArray(v) && !v.length) continue;
    if ((k === 'store' || k === 'market') && isEmptyObj(v)) continue;
    o[k] = v;
  }
  return o;
}
function unpackSettlement(s) {
  const o = {
    owner: null, boundTo: null, villages: [], garrison: [], notables: [],
    raidedUntil: -1, siege: null, visited: false, lastVisit: -1,
    ...s,
  };
  if (o.kind === 'town') { o.market ||= {}; o.workshops ||= []; }
  if (o.kind === 'village') { o.store ||= {}; o.market ||= {}; }
  o.garrison = unpackStacks(s.garrison);
  if (s.prisoners) o.prisoners = unpackStacks(s.prisoners);
  o.notables = (s.notables || []).map(n => ({ ...n, genes: unpackGenes(n.genes, n.culture, n.female) }));
  return o;
}

function packHero(h, playerHeroId) {
  const o = {};
  const isPl = h.isPlayer || h.id === playerHeroId;
  for (const k of Object.keys(h)) {
    if (k.startsWith('_')) continue;
    const v = h[k];
    if (k === 'genes') { o[k] = packGenes(v, isPl); continue; }
    if ((k === 'spouse' || k === 'father' || k === 'mother' || k === 'party' || k === 'location' || k === 'prisonerOf') && v == null) continue;
    if ((k === 'lastMet' || k === 'pregnantUntil') && v === -1) continue;
    if ((k === 'relation' || k === 'gold') && v === 0) continue;
    if (k === 'children' && Array.isArray(v) && !v.length) continue;
    o[k] = v;
  }
  return o;
}
function unpackHero(h) {
  const o = {
    spouse: null, father: null, mother: null, children: [], party: null, location: null,
    relation: 0, lastMet: -1, prisonerOf: null, pregnantUntil: -1, gold: 0,
    ...h,
  };
  o.genes = unpackGenes(h.genes, o.culture, o.female);
  return o;
}

function packParty(p) {
  // AI can re-plan. A player's order must survive closing the browser mid-march.
  const o = p.kind === 'player' && p.path?.length ? { march:p.path } : {};
  for (const k of Object.keys(p)) {
    if (k.startsWith('_') || k === 'path') continue;
    const v = p[k];
    if (k === 'x' || k === 'y' || k === 'tx' || k === 'ty' || k === 'heading') { o[k] = r2(v); continue; }
    if (k === 'troops' || k === 'prisoners') { const pk = packStacks(v); if (pk) o[k] = pk; continue; }
    if ((k === 'target' || k === 'army' || k === 'besieging' || k === 'inSettlement' || k === 'name' || k === 'banditType') && v == null) continue;
    if (k === 'cargo' && isEmptyObj(v)) continue;
    if ((k === 'modeUntil' || k === 'disorganized') && v === 0) continue;
    o[k] = v;
  }
  return o;
}
function unpackParty(p) {
  const { march, ...fields } = p;
  return {
    cargo: p.cargo || {},
    target: null, path: march || null, modeUntil: 0, army: null, besieging: null, inSettlement: null,
    name: null, banditType: null, disorganized: 0,
    ...fields,
    troops: unpackStacks(p.troops),
    prisoners: unpackStacks(p.prisoners),
  };
}

export function resetCraftedItems() {
  for (const id of Object.keys(ITEMS)) if (!BASE_ITEM_IDS.has(id)) delete ITEMS[id];
}

function openDB() {
  return new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') return rej(new Error('no idb'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    let blocked = false;
    r.onblocked = () => { blocked = true; rej(new Error('save store blocked')); };
    r.onsuccess = () => { const db = r.result; if (blocked) { db.close(); return; } db.onversionchange = () => db.close(); res(db); };
    r.onerror = () => rej(r.error);
  });
}
export function serialize(g) {
  const o = { v: 2 };
  const plId = g.player?.heroId;
  for (const f of FIELDS) {
    if (f === 'settlements') {
      o.settlements = {};
      for (const [id, s] of Object.entries(g.settlements || {})) o.settlements[id] = packSettlement(s);
    } else if (f === 'heroes') {
      o.heroes = {};
      for (const [id, h] of Object.entries(g.heroes || {})) o.heroes[id] = packHero(h, plId);
    } else if (f === 'parties') {
      o.parties = {};
      for (const [id, p] of Object.entries(g.parties || {})) o.parties[id] = packParty(p);
    } else {
      o[f] = g[f];
    }
  }
  o.festivalCutover ??= null;
  o.activeRealms = [...g.activeRealms];
  o.rng = g.rng.s;
  o.simRng = g.simRng.s;
  // Most campaigns are already clean after packing. Avoid a JS callback for
  // every number, array element and property in a multi-realm autosave.
  // Unusual nested fields (or cycles in private caches) need the full filter.
  try {
    const json = JSON.stringify(o);
    if (!json.includes('"_') && !json.includes('"path":[')) return json;
  } catch { /* the filter can discard a circular cache before it is visited */ }
  return JSON.stringify(o, (k, v) => {
    if (k === 'path' && Array.isArray(v)) return null;
    if (k.startsWith('_')) return undefined;
    return v;
  });
}
export function deserialize(json) {
  // Migrations change nested dates. A decoded snapshot may be reused by
  // previews and tests, so each restored world needs its own state.
  return restoreWorld(typeof json === 'string' ? JSON.parse(json) : structuredClone(json));
}
function restoreWorld(o) {
  resetCraftedItems();
  const g = new Game(o.seed);
  const v2 = (o.v || 1) >= 2;
  for (const f of FIELDS) {
    if (o[f] === undefined) continue;
    if (v2 && f === 'settlements') {
      g.settlements = {};
      for (const [id, s] of Object.entries(o.settlements || {})) g.settlements[id] = unpackSettlement(s);
    } else if (v2 && f === 'heroes') {
      g.heroes = {};
      for (const [id, h] of Object.entries(o.heroes || {})) g.heroes[id] = unpackHero(h);
    } else if (v2 && f === 'parties') {
      g.parties = {};
      for (const [id, p] of Object.entries(o.parties || {})) g.parties[id] = unpackParty(p);
    } else {
      g[f] = o[f];
    }
  }
  g.activeRealms = new Set(o.activeRealms || []);
  const short = !Number.isSafeInteger(o.calendarOffset);
  if (short) migrateCalendar(g);
  if (o.festivalCutover === undefined) g.festivalCutover = { day:g.day, short };
  // Older campaigns needed a manual wait to make time pass during service.
  // Its deadline must never stop the lord's march when that save is resumed.
  if (g.player?.enlisted) {
    Object.assign(g.player, { waiting: false, waitUntil: 0, campSince: 0, campPitched: false });
    const p = g.parties[g.player.partyId];
    if (p) Object.assign(p, { hidden: true, path: null, target: null });
  }
  if (Number.isInteger(o.rng)) g.rng.s = o.rng >>> 0;
  if (Number.isInteger(o.simRng)) g.simRng.s = o.simRng >>> 0;
  for (const it of Object.values(g.player?.craftedItems || {})) ITEMS[it.id] = it; // smithed weapons
  for (const k of ['heroes', 'settlements']) for (const x of Object.values(g[k] || {})) proper(x?.name); for (const x of Object.values(g.kingdoms || {})) proper(x?.short); // saved names stay names in every language
  return g;
}
// ---- one save per character -----------------------------------------------------------------
// Every campaign keeps exactly one slot, written over at each irreversible moment. There is no
// second slot to fall back on, so a lost battle stays lost: the road remembers.
const LIST = 'sancak.campaigns';
const slotKey = id => 'camp_' + id;
function readList(strict = false) {
  try {
    const list = JSON.parse(localStorage.getItem(LIST) || '[]');
    if (!Array.isArray(list) || (strict && list.some(e => !e?.id))) throw Error('Invalid campaign list');
    return list.filter(e => e?.id);
  } catch (err) { if (strict) throw err; return []; }
}
function writeList(l) {
  try { localStorage.setItem(LIST, JSON.stringify(l)); return true; }
  catch { return false; }
}
async function transaction(mode, operation) {
  const db = await openDB();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      tx.onerror = tx.onabort = () => reject(tx.error || new Error('Save transaction aborted'));
      const req = operation(tx.objectStore(STORE));
      if (mode === 'readonly') {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      } else tx.oncomplete = () => resolve();
    });
  } finally { db.close(); }
}
const idbPut = (key, data) => transaction('readwrite', store => store.put(data, key));
const idbGet = key => transaction('readonly', store => store.get(key));
const idbDel = key => transaction('readwrite', store => store.delete(key));
export function newCampaignId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
// Keep the index and each payload in sync across tabs. Older engines still
// serialize writes in this document and check the last observed revision.
let pending = Promise.resolve();
function exclusive(job) {
  let locks;
  try { locks = globalThis.navigator?.locks; } catch { /* Storage restricted by browser. */ }
  if (locks?.request) return locks.request('sancak.campaigns', job);
  const next = pending.then(job);
  pending = next.catch(() => {});
  return next;
}
const revisions = new WeakMap();
export class SaveConflict extends Error {}

let migration;
function migrate() {
  return migration ||= exclusive(migrateSlot).finally(() => { migration = null; });
}
async function migrateSlot() {
  let meta = null; try { meta = JSON.parse(localStorage.getItem(META) || 'null'); } catch (e) { }
  if (!meta) return;
  let list;
  try { list = readList(true); } catch { return; }
  let data = null;
  try { data = await idbGet(KEY); } catch (e) { }
  if (!data) try { data = localStorage.getItem(LS); } catch (e) { }
  if (!data) return;
  {
    const id = newCampaignId();
    try {
      const o = JSON.parse(data);
      if (!o?.player || typeof o.player !== 'object') return;
      o.player.campaignId = id;
      data = JSON.stringify(o);
    } catch { return; }
    try { await idbPut(slotKey(id), data); } catch (e) { try { localStorage.setItem('sancak.' + slotKey(id), data); } catch (e2) { return; } }
    // Keep the source until both the slot and its menu entry are durable.
    if (!writeList([{ id, name: meta.name || 'Adsız', day: meta.day || 0, at: meta.at || Date.now() }, ...list])) {
      try { localStorage.removeItem('sancak.' + slotKey(id)); } catch {}
      try { await idbDel(slotKey(id)); } catch {}
      return;
    }
  }
  try { localStorage.removeItem(META); localStorage.removeItem(LS); } catch (e) { }
  try { await idbDel(KEY); } catch (e) { }
}
export async function listCampaigns() { await migrate(); return readList().sort((a, b) => b.at - a.at); }
// Run `job` one at a time; calls made while it runs are folded into one more run afterwards, so the
// newest state is never left unwritten.
export function coalesce(job) {
  let running = null, again = false;
  return () => {
    again = true;
    if (!running) {
      // Install the shared promise before invoking the writer. It can throw
      // synchronously or even request another save from inside the first.
      let resolve, reject;
      running = new Promise((ok, fail) => { resolve = ok; reject = fail; });
      const current = running;
      (async () => {
        let result;
        try {
          while (again) { again = false; result = await job(); }
          resolve(result);
        } catch (error) { reject(error); }
        finally { running = null; }
      })();
      return current;
    }
    return running;
  };
}
function describe(g) {
  const pl = g.player;
  const h = g.heroes[pl.heroId], c = g.clans[pl.clan];
  return { id: pl.campaignId, name: h?.name || 'Adsız', clan: c?.name || '', day: g.day, at: Date.now(), difficulty: pl.difficulty ?? 1, renown: Math.round(c?.renown || 0), female: !!h?.female };
}

export async function saveGame(g) {
  if (!g.player) return false;
  g.player.campaignId ||= newCampaignId();
  const data = serialize(g), entry = describe(g);
  return exclusive(async () => {
    const old = readList(true).find(c => c.id === entry.id);
    if (old?.at !== revisions.get(g)) throw new SaveConflict();
    entry.at = Math.max(Date.now(), (old?.at || 0) + 1);
    if (old?.copy) entry.copy = old.copy;
    if (!await writeSlot(entry, data, !old)) return false;
    revisions.set(g, entry.at);
    return true;
  });
}

// Only accepts packed data already checked by the archive reader. Never use a
// filename, character name or a foreign campaign ID to choose a destination.
export function addCampaignCopy(packed) {
  return exclusive(async () => {
    const list = readList(true);
    const id = globalThis.crypto?.randomUUID?.() || newCampaignId();
    if (list.some(c => c.id === id)) throw new SaveConflict();
    const g = { ...packed, player: { ...packed.player, campaignId: id } };
    const entry = describe(g);
    const fold = s => String(s).normalize().trim().toLocaleLowerCase('tr');
    const names = list.filter(c => fold(c.name) === fold(entry.name));
    if (names.length) entry.copy = names.reduce((n,c) => Math.max(n, c.copy || 1), 1) + 1;
    return await writeSlot(entry, JSON.stringify(g), true) ? entry : null;
  });
}

async function writeSlot(entry, data, fresh) {
  const key = slotKey(entry.id);
  // Persist the chosen backend. A failed cleanup must never resurrect stale data.
  try { await idbPut(key, data); entry.store = 'db'; }
  catch (e) {
    try { localStorage.setItem('sancak.' + key, data); entry.store = 'local'; }
    catch (e2) { console.error('Save failed in both IndexedDB and localStorage:', e, e2); return false; }
  }
  let listed = false;
  try {
    listed = writeList([entry, ...readList(true).filter(x => x.id !== entry.id)]);
  } finally {
    if (!listed && fresh) {
      try {
        if (entry.store === 'db') await idbDel(key);
        else localStorage.removeItem('sancak.' + key);
      } catch { /* No index points at an incomplete import. */ }
    }
  }
  if (!listed) return false;
  try {
    if (entry.store === 'db') localStorage.removeItem('sancak.' + key);
    else await idbDel(key);
  } catch { /* stale backend is ignored by loadGame */ }
  return true;
}
async function snapshot(id) {
  const list = readList();
  const entry = id ? list.find(x => x.id === id) : list.sort((a,b) => b.at-a.at)[0];
  id ||= entry?.id;
  if (!id) return null;
  let data;
  if (entry?.store !== 'local') try { data = await idbGet(slotKey(id)); } catch {}
  if (!data && entry?.store !== 'db') try { data = localStorage.getItem('sancak.' + slotKey(id)); } catch {}
  return data ? { id, data, entry } : null;
}

export async function campaignSnapshot(id) {
  await migrate();
  return exclusive(() => snapshot(id));
}

export async function loadGame(id) {
  const saved = await campaignSnapshot(id);
  if (!saved) return null;
  const { data, entry } = saved;
  try {
    const o = JSON.parse(data), p = o?.player;
    if (!p || !o.heroes?.[p.heroId] || !o.parties?.[p.partyId] || !o.clans?.[p.clan] ||
        !p.inventory || !Number.isFinite(o.seed) || (o.v || 1) > 2) return null;
    const g = restoreWorld(o); // loadGame just parsed its own private copy
    g.player.campaignId = saved.id;
    revisions.set(g, entry?.at);
    return g;
  } catch { return null; }
}
export function hasSave() { try { return readList().length > 0 || !!localStorage.getItem(META); } catch (e) { return false; } }
function removeCampaign(id, canDelete) {
  return exclusive(async () => {
    let list;
    try { list = readList(true); } catch { return false; }
    const entry = list.find(c => c.id === id);
    if (!entry || !canDelete(entry)) return false;
    if (!writeList(list.filter(x => x.id !== id))) return false;
    try { localStorage.removeItem('sancak.' + slotKey(id)); } catch (e) { }
    try { await idbDel(slotKey(id)); } catch (e) { }
    return true;
  });
}
export function deleteSave(id, expected) {
  return removeCampaign(id, entry => expected === undefined || entry.at === expected);
}
export function retireCampaign(g) {
  // Read the revision only once earlier queued saves have finished.
  return removeCampaign(g.player.campaignId, entry => revisions.has(g) && entry.at === revisions.get(g));
}
