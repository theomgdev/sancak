import { proper } from '../i18n/index.js';
// Save / load through IndexedDB (falls back to localStorage). The world itself regenerates from the seed.
import { Game } from './game.js';
import { ITEMS } from '../data/items.js';

const DB = 'sancak', STORE = 'saves', KEY = 'slot1', LS = 'sancak.save.slot1', META = 'sancak.save.meta';
const FIELDS = ['seed', 'hour', 'day', 'kingdoms', 'clans', 'heroes', 'settlements', 'parties', 'log', 'notices', 'nextId', 'player', 'quests', 'chiefs'];
const BASE_ITEM_IDS = new Set(Object.keys(ITEMS));

export function resetCraftedItems() {
  for (const id of Object.keys(ITEMS)) if (!BASE_ITEM_IDS.has(id)) delete ITEMS[id];
}

function openDB() {
  return new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') return rej(new Error('no idb'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => { const db = r.result; db.onversionchange = () => db.close(); res(db); };
    r.onerror = () => rej(r.error);
  });
}
export function serialize(g) {
  const o = { v: 1 };
  for (const f of FIELDS) o[f] = g[f];
  o.activeRealms = [...g.activeRealms];
  o.rng = g.rng.s;
  return JSON.stringify(o, (k, v) => (k === 'path' && Array.isArray(v) ? null : v));
}
export function deserialize(json) {
  const o = typeof json === 'string' ? JSON.parse(json) : json;
  resetCraftedItems();
  const g = new Game(o.seed);
  for (const f of FIELDS) if (o[f] !== undefined) g[f] = o[f];
  g.activeRealms = new Set(o.activeRealms || []);
  if (o.rng) g.rng.s = o.rng;
  for (const it of Object.values(g.player?.craftedItems || {})) ITEMS[it.id] = it; // smithed weapons
  for (const k of ['heroes', 'settlements']) for (const x of Object.values(g[k] || {})) proper(x?.name); for (const x of Object.values(g.kingdoms || {})) proper(x?.short); // saved names stay names in every language
  return g;
}
// ---- one save per character -----------------------------------------------------------------
// Every campaign keeps exactly one slot, written over at each irreversible moment. There is no
// second slot to fall back on, so a lost battle stays lost: the road remembers.
const LIST = 'sancak.campaigns';
const slotKey = id => 'camp_' + id;
function readList() { try { return JSON.parse(localStorage.getItem(LIST) || '[]'); } catch (e) { return []; } }
function writeList(l) { try { localStorage.setItem(LIST, JSON.stringify(l)); } catch (e) { } }
async function idbPut(key, data) { const db = await openDB(); try { await new Promise((res, rej) => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(data, key); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); } finally { db.close(); } }
async function idbGet(key) { const db = await openDB(); try { return await new Promise((res, rej) => { const tx = db.transaction(STORE, 'readonly'); const r = tx.objectStore(STORE).get(key); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); } finally { db.close(); } }
async function idbDel(key) { const db = await openDB(); try { await new Promise(res => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).delete(key); tx.oncomplete = res; tx.onerror = res; }); } finally { db.close(); } }
export function newCampaignId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
// the old single slot becomes the first campaign in the list
async function migrate() {
  let meta = null; try { meta = JSON.parse(localStorage.getItem(META) || 'null'); } catch (e) { }
  if (!meta) return;
  let data = null;
  try { data = await idbGet(KEY); } catch (e) { }
  if (!data) try { data = localStorage.getItem(LS); } catch (e) { }
  if (data) {
    const id = newCampaignId();
    try { const o = JSON.parse(data); if (o.player) { o.player.campaignId = id; data = JSON.stringify(o); } } catch (e) { }
    try { await idbPut(slotKey(id), data); } catch (e) { try { localStorage.setItem('sancak.' + slotKey(id), data); } catch (e2) { } }
    writeList([{ id, name: meta.name || 'Adsız', day: meta.day || 0, at: meta.at || Date.now() }, ...readList()]);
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
    return running ||= (async () => {
      try { while (again) { again = false; await job(); } }
      finally { running = null; }
    })();
  };
}
export async function saveGame(g) {
  const pl = g.player; if (!pl) return;
  pl.campaignId ||= newCampaignId();
  const data = serialize(g);
  const h = g.heroes[pl.heroId], c = g.clans[pl.clan];
  const entry = { id: pl.campaignId, name: h?.name || 'Adsız', clan: c?.name || '', day: g.day, at: Date.now(), difficulty: pl.difficulty ?? 1, renown: Math.round(c?.renown || 0), female: !!h?.female };
  // keep only one copy: a stale one left in the other store would be loaded in place of this one
  let ok = false;
  try { await idbPut(slotKey(entry.id), data); ok = true; try { localStorage.removeItem('sancak.' + slotKey(entry.id)); } catch (e) { } }
  catch (e) {
    try { localStorage.setItem('sancak.' + slotKey(entry.id), data); ok = true; try { await idbDel(slotKey(entry.id)); } catch (e2) { } }
    catch (e2) { console.error('Save failed in both IndexedDB and localStorage:', e, e2); return false; }
  }
  if (ok) writeList([entry, ...readList().filter(x => x.id !== entry.id)]);
  return ok;
}
export async function loadGame(id) {
  await migrate();
  id ||= readList().sort((a, b) => b.at - a.at)[0]?.id;
  if (!id) return null;
  let data = null;
  try { data = await idbGet(slotKey(id)); } catch (e) { }
  if (!data) try { data = localStorage.getItem('sancak.' + slotKey(id)); } catch (e) { }
  if (!data) return null;
  try { const g = deserialize(data); if (g.player) g.player.campaignId ||= id; return g; } catch (e) { console.error(e); return null; }
}
export function hasSave() { try { return readList().length > 0 || !!localStorage.getItem(META); } catch (e) { return false; } }
export async function deleteSave(id) {
  writeList(readList().filter(x => x.id !== id));
  try { localStorage.removeItem('sancak.' + slotKey(id)); } catch (e) { }
  try { await idbDel(slotKey(id)); } catch (e) { }
}
