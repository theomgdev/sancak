// Save / load through IndexedDB (falls back to localStorage). The world itself regenerates from the seed.
import { Game } from './game.js';
import { ITEMS } from '../data/items.js';

const DB = 'sancak', STORE = 'saves', KEY = 'slot1', LS = 'sancak.save.slot1', META = 'sancak.save.meta';
const FIELDS = ['seed', 'hour', 'day', 'kingdoms', 'clans', 'heroes', 'settlements', 'parties', 'log', 'notices', 'nextId', 'player', 'quests'];

function openDB() {
  return new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') return rej(new Error('no idb'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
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
  const g = new Game(o.seed);
  for (const f of FIELDS) if (o[f] !== undefined) g[f] = o[f];
  g.activeRealms = new Set(o.activeRealms || []);
  if (o.rng) g.rng.s = o.rng;
  for (const it of Object.values(g.player?.craftedItems || {})) ITEMS[it.id] = it; // smithed weapons
  return g;
}
export async function saveGame(g) {
  const data = serialize(g);
  const meta = { day: g.day, name: g.heroes[g.player?.heroId]?.name, at: Date.now() };
  try {
    const db = await openDB();
    await new Promise((res, rej) => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(data, KEY); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
  } catch (e) {
    try { localStorage.setItem(LS, data); } catch (e2) { throw e2; }
  }
  try { localStorage.setItem(META, JSON.stringify(meta)); } catch (e) { }
}
export async function loadGame() {
  let data = null;
  try {
    const db = await openDB();
    data = await new Promise((res, rej) => { const tx = db.transaction(STORE, 'readonly'); const r = tx.objectStore(STORE).get(KEY); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  } catch (e) { }
  if (!data) try { data = localStorage.getItem(LS); } catch (e) { }
  if (!data) return null;
  try { return deserialize(data); } catch (e) { console.error(e); return null; }
}
export function hasSave() { try { return !!localStorage.getItem(META); } catch (e) { return false; } }
export async function deleteSave() {
  try { localStorage.removeItem(META); localStorage.removeItem(LS); } catch (e) { }
  try { const db = await openDB(); await new Promise(res => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).delete(KEY); tx.oncomplete = res; tx.onerror = res; }); } catch (e) { }
}
