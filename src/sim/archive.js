// Portable checkpoints. Hash the exact UTF-8 payload, including RNG state.
// The digest detects damage, not who created a file. Preview must not load a
// Game, register items, or change the player's current slot.
import { addCampaignCopy } from './save.js';

export const MAX_BYTES = 32 * 1024 * 1024;
const header = 'SANCAK/1\n';
const bytes = new TextEncoder();
const record = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const whole = n => Number.isSafeInteger(n) && n >= 0;
const invalid = () => { throw Error('invalid'); };

function inspect(value, depth = 0) {
  if (depth > 64) invalid();
  if (typeof value === 'number' && !Number.isFinite(value)) invalid();
  if (typeof value === 'string' && (/<[a-z/!?]/i.test(value) || /^(?:__proto__|constructor|prototype)$/.test(value))) invalid();
  if (value && typeof value === 'object') {
    for (const k of Object.keys(value)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype' || k.includes('<')) invalid();
      inspect(value[k], depth + 1);
    }
  }
}

function decode(raw) {
  let o;
  try { o = JSON.parse(raw); } catch { invalid(); }
  if (!record(o)) invalid();
  if (o.v !== 2) throw Error('version');
  inspect(o);
  if (o.calendarOffset !== undefined && (!whole(o.calendarOffset) || !whole(o.calendarOffset+o.day))) invalid();
  if (o.calendarCutover !== undefined && (!whole(o.calendarCutover) || o.calendarCutover>o.day || !whole(o.calendarOffset))) invalid();
  const cut = o.festivalCutover;
  if (cut != null && (!record(cut) || !whole(cut.day) || cut.day > o.day || typeof cut.short !== 'boolean')) invalid();
  const p = o.player;
  if (![p, o.heroes, o.clans, o.parties, o.settlements, o.kingdoms, p?.inventory, p?.inventory?.goods].every(record)
      || ![p.inventory.items, p.companions, o.activeRealms, o.log, o.notices, o.quests].every(Array.isArray)
      || ![o.day, o.seed, o.nextId, o.rng, o.simRng].every(whole)
      || !Number.isFinite(o.hour) || o.hour < 0 || o.hour >= 24 || !Number.isFinite(p.gold)
      || ![0,1,2].includes(p.difficulty ?? 1)) invalid();
  const h = o.heroes[p.heroId], c = o.clans[p.clan], party = o.parties[p.partyId];
  if (!h || !c || !party || h.id !== p.heroId || c.id !== p.clan || party.id !== p.partyId ||
      party.kind !== 'player' || !Number.isFinite(party.x) || !Number.isFinite(party.y) ||
      ![h.name,c.name].every(v => typeof v === 'string' && v.trim() && v.length <= 200)) invalid();
  for (const group of [o.clans, o.kingdoms, o.heroes, o.settlements, o.parties]) {
    for (const row of Object.values(group)) if (!record(row)) invalid();
  }
  for (const s of Object.values(o.settlements)) {
    if (s.notables != null && (!Array.isArray(s.notables) || !s.notables.every(record))) invalid();
  }
  for (const r of [...Object.values(o.parties), ...Object.values(o.settlements)]) {
    for (const a of [r.troops,r.garrison,r.prisoners]) {
      if (a != null && (!Array.isArray(a) || !a.every(t => Array.isArray(t) && typeof t[0] === 'string' && whole(t[1])))) invalid();
    }
  }
  if (p.craftedItems != null && (!record(p.craftedItems) ||
      Object.entries(p.craftedItems).some(([id, it]) => !record(it) || it.id !== id))) invalid();
  return { o, name:h.name, clan:c.name, day:o.day, seed:o.seed };
}

async function digest(raw) {
  if (!globalThis.crypto?.subtle) throw Error('https');
  const hash = await crypto.subtle.digest('SHA-256', bytes.encode(raw));
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2,'0')).join('');
}

export async function packageCampaign(raw) {
  const { name, day, seed } = decode(raw);
  const blob = new Blob([header, await digest(raw), '\n', raw], { type:'application/octet-stream' });
  if (blob.size > MAX_BYTES) throw Error('size');
  const stem = name.normalize().replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0,48);
  return { blob, filename:'Sancak_' + stem + '_' + day + '_' + seed + '.sancak' };
}

export async function previewCampaign(file) {
  if (!file?.size) invalid();
  if (file.size > MAX_BYTES) throw Error('size');
  const text = await file.text();
  if (!text.startsWith(header)) {
    if (text.startsWith('SANCAK/')) throw Error('version');
    invalid();
  }
  const offset = header.length + 64;
  const raw = text.slice(offset + 1);
  if (text[offset] !== '\n' || await digest(raw) !== text.slice(header.length, offset)) throw Error('damage');
  const { o, name, clan, day, seed } = decode(raw);
  let pending;
  return { name, clan, day, seed, source:o.player.campaignId,
    // Even two confirmation events in the same turn create only one copy.
    commit() {
      return pending ||= addCampaignCopy(o).then(entry => {
        if (!entry) throw Error('quota');
        return entry;
      }).catch(err => { pending = null; throw err; });
    }
  };
}
