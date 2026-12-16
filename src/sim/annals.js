// Family records survive the rolling world log. No random draws from the simulation.
import { LANG } from '../i18n/index.js';

export function recordDeed(g, tr, en, heroId = g.player?.heroId, kind = 'house') {
  const p = g.player;
  if (!p) return;
  const book = p.annals ||= [];
  const row = { day: g.day, tr, en, heroId, reign: p.heroId, kind };
  book.push(row);
  if (book.length > 180) book.splice(0, book.length - 180);
  return row;
}

export function recordLand(g, s, prev, next) {
  if (!g.player || prev?.id === next.id) return;
  const own = next.id === g.player.clan;
  if (!own && prev?.id !== g.player.clan) return;
  const entry = recordDeed(g, own ? s.name + ' haneye katıldı.' : s.name + ' elden çıktı.',
    s.name + (own ? ' joined the domain.' : ' left the domain.'), next.leader, 'land');
  entry.site = { id:s.id, x:s.x, y:s.y, from:prev?.name, to:next.name };
}

export const RELICS = {
  seal: ['Akik mühür', 'Agate seal'], ring: ['Firuze yüzük','Turquoise ring'], brooch: ['Güneş tokası','Sun clasp']
};
export const word = v => v[LANG === 'en' ? 1 : 0];
const here = g => g.parties[g.player.partyId];
// Ledger actions must obey the same restrictions as the settlement gates.
// A successful disguise lasts for this town and this day only.
export function freeParty(g) {
  const p = g.player, q = p && g.parties[p.partyId], h = p && g.heroes[p.heroId];
  return !!q && !q.prisonerHold && !p.prisonerOf && !h?.prisonerOf && h?.alive !== false &&
    !p.enlisted && !p.fleet?.island && !g._sailing;
}
export function townOpen(g,s) {
  if (!s || s.siege) return false;
  const p = g.player;
  if (s.owner === p.clan) return true;
  if (s.plague?.quarantine && s.plague.immuneUntil == null) return false;
  const k = g.kingdomOfSettlement?.(s), pk = g.playerKingdomId?.(), tried = p.gateTry?.[s.id];
  const id = k?.id || s.realmOrigin;
  const hostile = id && (p.rebelFrom === id || p.hostileKingdoms?.includes(id) || (pk && g.atWar(pk,id)));
  return !(hostile || p.crimes?.[id] > 40) || !!(tried?.ok && tried.day === g.day);
}
export function workshop(g) {
  if (!freeParty(g)) return;
  const p = here(g);
  if (!p.besieging) return g.settlementsNear(p.x,p.y,6,['town']).find(s => townOpen(g,s));
}
export function commission(g, id) {
  const p = g.player;
  if (p.relic || !Object.hasOwn(RELICS,id) || p.gold < 180 || !workshop(g)) return false;
  p.gold -= 180;
  p.relic = { id, victories:0, bearers:1, made:g.day, history:[] };
  const [tr,en] = RELICS[id], who = g.heroes[p.heroId].name;
  mark(g, tr + ' işlendi. İlk sahibi ' + who + '.', en + ' crafted for ' + who + '.');
  return true;
}
function mark(g,tr,en) {
  const r = g.player.relic;
  r.history.push(recordDeed(g,tr,en,g.player.heroId,'relic'));
  if (r.history.length > 16) r.history.splice(1,1);
}
export function relicMorale(g) {
  const r = g.player.relic;
  return !r || r.lost ? 0 : 1 + Number(r.victories >= 3) + Number(r.bearers > 1);
}
export function succession(g,dead,heir) {
  recordDeed(g, heir.name + ', ' + dead.name + ' ardından sancağı devraldı.',
    heir.name + ' succeeded ' + dead.name + '.', heir.id,'reign');
  // Older ledgers used a generic 'me' for all tournament points.
  for (const stop of g.player.circuit?.stops || []) if (stop.points?.me) stop.hero ||= dead.id;
  const r = g.player.relic;
  if (!r || r.lost) return;
  r.bearers++;
  mark(g, heir.name + ' yadigârı devraldı.', heir.name + ' inherited the heirloom.');
}
export function witness(g,place,foe) {
  const r = g.player.relic;
  const tr = (place || 'Kır') + ' · ' + foe + ' karşısında zafer.';
  const en = (place || 'Open country') + ' · Victory over ' + foe + '.';
  recordDeed(g,tr,en,g.player.heroId,'victory');
  if (!r || r.lost) return;
  r.victories++;
  if (r.victories === 3 || r.victories === 1 || r.victories % 10 === 0) {
    r.epithet ||= place;
    mark(g, 'Yadigâra ' + r.victories + '. zafer işlendi.', 'Victory ' + r.victories + ' engraved on the heirloom.');
  }
}
export function loseRelic(g,q) {
  const p = g.player, r = p.relic, c = g.clans[q?.clan];
  if (!r || r.lost) return;
  const pos = here(g);
  const s = c?.fiefs.map(id=>g.settlements[id]).find(s=>s?.kind === 'town')
    || g.settlementsNear(pos.x,pos.y,240,['town'])[0];
  if (!s) return;
  r.lost = s.id;
  mark(g,'Yadigâr ' + s.name + ' hazinesine düştü.', 'The heirloom passed to the treasury of ' + s.name + '.');
  g.notify?.(word([r.history.at(-1).tr,r.history.at(-1).en]),'war');
}
export function recovery(g) {
  const p = g.player, s = g.settlements[p.relic?.lost], pos = here(g);
  if (!s) return null;
  const keeper = g.heroes[g.clans[s.owner]?.leader];
  const price = s.owner === p.clan ? 0 : keeper?.relation >= 25 ? 60 : 200;
  const local = !!pos && townOpen(g,s) && Math.hypot(pos.x-s.x,pos.y-s.y) < 6;
  return { s, price, local, cost:local ? price : price+180, ok:freeParty(g) && !s.siege && (local || g.day-p.relic.history.at(-1).day >= 14) };
}
export function reclaim(g) {
  const a = recovery(g);
  if (!a?.ok || g.player.gold < a.cost) return false;
  g.player.gold -= a.cost;
  const r = g.player.relic, last = r.history.at(-1);
  if (last?.reign && last.reign !== g.player.heroId) r.bearers++;
  delete r.lost;
  mark(g, a.s.name + ' hazinesinden geri alındı.', 'Recovered from ' + a.s.name + '.');
  return true;
}
