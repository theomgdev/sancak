// Neighbourhood societies are anchored to existing notables. A preview is
// pure; only a choice starts a persistent chapter in this town.
import { hash, hashStr, clamp } from '../core/rng.js';
import { locale } from '../i18n/index.js';
import { playerParty, playerHero, giveSkillXp, addTrait, rememberPrices } from './player.js';
import { crimeIn, addCrime } from './livelihood.js';
import { BOUNTY_AT } from './bounty.js';
import { SECRETS, secretsOn } from './intrigue.js';
import { plagued } from './plague.js';
import { recordDeed } from './annals.js';

export const SHADOW = { gap: 3, seat: 60, contact: 20, days: 14, seal: 240, dues: 145 };
const text = (tr, en) => locale().startsWith('en') ? en : tr;
const relate = (n, delta) => { if (n) n.relation = clamp((n.relation || 0) + delta, -100, 100); };
const watch = (s, delta) => { s.security = clamp((s.security ?? 60) + delta, 0, 100); };
const atGate = (p, s) => p.inSettlement === s.id || (!p.inSettlement && Math.hypot(p.x - s.x, p.y - s.y) <= 2);
const officer = (s, role) => s.notables?.find(n => n.type === role);
const shut = s => !!s.siege || (plagued(s) && s.plague.quarantine);
export const shadowTown = g => {
  const p = playerParty(g);
  if (!p || g.player.enlisted || playerHero(g)?.prisonerOf) return null;
  const s = Object.values(g.settlements).find(a => a.kind === 'town' && atGate(p, a) && officer(a, 'gang'));
  if (!s || shut(s)) return null;
  const k = g.kingdomOfSettlement(s)?.id;
  const barred = s.owner !== g.player.clan && (crimeIn(g, s) > 40 || g.atWar(g.playerKingdomId(), k));
  const pass = g.player.gateTry?.[s.id];
  return barred && !(pass?.ok && pass.day === g.day) ? null : s;
};

function newCircle(g, s, chief) {
  return {
    sway: clamp(Math.floor((chief.relation || 0) / 2), 0, 12),
    chest: 130 + Math.floor((chief.power || 80) / 2),
    day: g.day, next: g.day, started: g.day,
  };
}
export function shadowInfo(g, s) {
  const chief = officer(s, 'gang');
  if (!chief) return null;
  const artisan = officer(s, 'artisan'), merchant = officer(s, 'merchant');
  const network = g.player.shadows, c = network?.towns[s.id] || newCircle(g, s, chief);
  const seed = hash(g.seed, hashStr(s.id), 337);
  const tale = hash(seed, Math.floor(g.day / 4)) % 3;
  const crime = crimeIn(g, s), free = c.next <= g.day && shadowTown(g) === s;
  const income = Math.min(c.chest, 70 + 15 * tale + Math.min(35, Math.floor((playerHero(g).skills?.roguery || 0) / 6)));
  const contactFee = clamp(220 - 2 * (artisan?.relation || 0), 135, 260);
  const rank = c.seated ? 3 : c.sway >= 40 ? 2 : c.sway >= SHADOW.contact ? 1 : 0;
  const open = {
    bread: g.player.gold >= 90 && !!artisan,
    share: income >= 45 && !!merchant && (g.kingdomOfSettlement(s)?.id || s.realmOrigin) != null,
    contact: !!artisan && c.sway >= SHADOW.contact && !(c.until > g.day) && g.player.gold >= contactFee,
    seal: !c.seated && c.sway >= SHADOW.seat && g.player.gold >= SHADOW.seal && (chief.relation || 0) >= 8,
    dues: c.seated && c.chest >= SHADOW.dues && !(c.payAfter > g.day) && !!merchant && (g.kingdomOfSettlement(s)?.id || s.realmOrigin) != null,
    peace: c.seated && c.chest >= 90 && !!merchant && !!artisan,
  };
  for (const id of Object.keys(open)) open[id] = !!(free && open[id]);
  return { chief, merchant, artisan, c, seed, tale, crime, rank, income, contactFee, open };
}

export function shadowAct(g, s, id) {
  if (!s || shadowTown(g) !== s) return false;
  const info = shadowInfo(g, s);
  if (!Object.hasOwn(info.open, id) || !info.open[id]) return false;
  const { c, chief, merchant, artisan, contactFee, income } = info;
  const pl = g.player, network = pl.shadows ||= { towns: {}, named: {} };
  network.towns[s.id] = c;
  const prior = c.sway, gold = pl.gold, crime = info.crime;
  switch (id) {
    case 'bread':
      pl.gold -= 90; c.sway += 10; c.chest += 45;
      relate(artisan, 3); relate(chief, 2); watch(s, 1);
      addTrait(g, 'generosity', 2);
      break;
    case 'share':
      pl.gold += income; c.chest -= income; c.sway += 17;
      relate(chief, 4); relate(merchant, -4); watch(s, -2);
      if (crime < 100) addCrime(g, s, 8);
      addTrait(g, 'honor', -4);
      break;
    case 'contact':
      pl.gold -= contactFee;
      c.until = g.day + SHADOW.days; c.reportAt = g.day + 2;
      c.source = artisan.id; c.sway += 4;
      relate(artisan, 1);
      break;
    case 'seal':
      pl.gold -= SHADOW.seal; c.seated = true; c.payAfter = g.day + 7;
      c.chest += 90; relate(chief, 5);
      recordDeed(g, s.name + ' sokaklarında söz sahibi oldun.', 'You took a seat at the secret council of ' + s.name + '.');
      break;
    case 'dues':
      pl.gold += SHADOW.dues; c.chest -= SHADOW.dues; c.payAfter = g.day + 7;
      c.sway -= 8; relate(merchant, -5); watch(s, -3);
      if (crime < 100) addCrime(g, s, 10);
      addTrait(g, 'honor', -5);
      break;
    case 'peace':
      c.chest -= 90; c.sway -= 4;
      watch(s, 4); relate(merchant, 4); relate(artisan, 3);
      addTrait(g, 'honor', 2);
      break;
  }
  c.sway = clamp(c.sway, 0, 100); c.chest = clamp(c.chest, 0, 480);
  c.next = g.day + SHADOW.gap; c.lastVisit = g.day;
  c.last = { day: g.day, id, gold: pl.gold - gold, crime: crimeIn(g, s) - crime, sway: c.sway - prior };
  giveSkillXp(g, id === 'bread' || id === 'peace' ? 'charm' : 'roguery', 28);
  return true;
}

// An artisan sends prices and one piece of court gossip per term. Each lord
// can be named by this network only once, even across towns and successions.
function report(g, sim, s, c) {
  const source = s.notables.find(n => n.id === c.source);
  if (!source || source.relation < -20) { c.until = g.day; return; }
  const pl = g.player, known = pl.shadows.named;
  pl.priceMemory ||= {};
  if (s.market) rememberPrices(g, sim, s);
  const lord = g.heroes[g.clans[s.owner]?.leader];
  c.report = { day: g.day, security: Math.round(s.security ?? 60), source: source.name, grain: pl.priceMemory[s.id]?.prices?.grain };
  if (c.sent === c.until || !lord?.alive || lord.clan === pl.clan || lord.id === pl.heroId ||
      known[lord.id] || secretsOn(g, lord).length) return;
  const kinds = Object.keys(SECRETS), kind = kinds[hash(g.seed, hashStr(lord.id), hashStr(s.id)) % kinds.length];
  (pl.secrets ||= []).push({ lord: lord.id, kind, day: g.day, from: 'shadows' });
  known[lord.id] = true; c.sent = c.until; c.letter = { day: g.day, lord: lord.id, kind };
  g.notify(text(source.name + ', ' + lord.name + ' hakkında bir sır gönderdi.', source.name + ' sent a secret about ' + lord.name + '.'),
    'info', { type: 'settlement', id: s.id });
}

export function shadowsDay(g, sim) {
  const towns = g.player?.shadows?.towns;
  if (!towns) return;
  for (const [id, c] of Object.entries(towns)) {
    const s = g.settlements[id];
    if (!s || !officer(s, 'gang') || c.day >= g.day) continue;
    c.day = g.day;
    const closed = shut(s);
    const pressure = (s.security ?? 60) >= 80 || crimeIn(g, s) >= BOUNTY_AT;
    c.chest = clamp(c.chest + (closed ? -8 : pressure ? 5 : 12 + Math.min(10, Math.floor((s.prosperity || 0) / 700))), 0, 480);
    if (g.day - c.lastVisit > 7) c.sway = Math.max(0, c.sway - (pressure ? 2 : 1));
    if (c.seated && c.sway < 30) {
      c.seated = false;
      g.notify(text(s.name + ' meclisindeki yerini yitirdin.', 'You lost your council seat in ' + s.name + '.'), 'info', { type: 'settlement', id });
    }
    if (!closed && c.until > g.day && c.reportAt <= g.day) {
      report(g, sim, s, c);
      c.reportAt = g.day + 4;
    }
  }
}
