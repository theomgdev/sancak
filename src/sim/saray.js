// Private roadside inns rent a plot outside a town. The marker lives on the
// settlement, accounts on the house. No extra parties, routes or RNG draws.
import { RNG, hash, hashStr, clamp } from '../core/rng.js';
import { CULTURES, makeName } from '../data/cultures.js';
import { locale } from '../i18n/index.js';
import { recordDeed, freeParty } from './annals.js';
import { logIncome } from './economy.js';

const say = (tr, en) => locale().startsWith('en') ? en : tr;
export const SARAY_COST = 3600;
export const SARAY_WORKS = { rooms: 1450, kitchen: 900, stable: 1150, keeper: 700 };
export const sarayLimit = g => 1 + Math.floor((g.clans[g.player.clan]?.tier || 0) / 2);
export const sarayBeds = h => h?.rooms ? 20 : 12;
const own = (g, s) => g.player.inns?.find(h => h.town === s.id);
const local = (g, s) => {
  const p = g.parties[g.player.partyId];
  return freeParty(g) && !p.besieging &&
    (p.inSettlement === s.id || Math.hypot(p.x - s.x, p.y - s.y) <= 8);
};
const rngFor = (g, s, day = 0) => new RNG(hash(g.seed, hashStr(s.id), 7352, day));
const name = (rng, s) => makeName(rng, CULTURES[s.culture] ? s.culture : 'steppe', rng.chance(.45));

export { local as sarayLocal };

export function sarayClosed(g, s) {
  if (!s || s.kind !== 'town' || s !== g.settlements[s.id]) return say('Şehir kapısında yer ara.', 'Find a plot at a town gate.');
  if (s.siege) return say('Kuşatma süresince kapalı.', 'Closed during the siege.');
  if (s.plague?.quarantine && s.plague.immuneUntil == null)
    return say('Karantina süresince kapalı.', 'Closed during quarantine.');
  const k = g.kingdomOfSettlement(s)?.id;
  if (k && (g.atWar(g.playerKingdomId(), k) || g.player.hostileKingdoms?.includes(k) || g.player.rebelFrom === k))
    return say('Düşman diyarında kapılar kapalı.', 'Shut in hostile territory.');
  return '';
}

export function saraySite(g, s) {
  return sarayClosed(g, s) || (s.saray || own(g, s) ? say('Bu kapıda bir hanın var.', 'You already have an inn here.')
    : (g.player.inns?.length || 0) >= sarayLimit(g) ? say('Hanedan katmanın başka bir hana yetmiyor.', 'Your clan tier limits your holdings.')
      : !local(g, s) ? say('Kurmak için şehre ya da kapısına gel.', 'Visit the town or its gate to build.')
        : g.player.gold < SARAY_COST ? say('Altının yetmiyor.', 'Not enough gold.') : '');
}

export function buildSaray(g, s) {
  if (saraySite(g, s)) return false;
  const rng = rngFor(g, s);
  const h = { town: s.id, day: g.day, opened: g.day, reputation: 25, rate: 'regular',
    host: name(rng, s), cook: name(rng, s), groom: name(rng, s), clerk: name(rng, s),
    earned: 0, visitors: 0, log: [], stories: [], next: g.day + 3 };
  g.player.gold -= SARAY_COST;
  (g.player.inns ||= []).push(h);
  s.saray = true;
  recordDeed(g, s.name + ' kapısında kervansaray açıldı.', 'A caravanserai opened outside the gates of ' + s.name + '.');
  return true;
}

export function manageSaray(g, s, id) {
  if (sarayClosed(g, s) || !s.saray || g.player.enlisted || g.parties[g.player.partyId]?.prisonerHold) return false;
  const h = own(g, s);
  if (!h) return false;
  if (['regular', 'alms', 'premium', 'shut'].includes(id)) { h.rate = id; return true; }
  const cost = SARAY_WORKS[id];
  if (typeof cost === 'number' && !h[id] && g.player.gold >= cost) {
    g.player.gold -= cost; h[id] = true;
    return true;
  }
  if (id === 'supply' && local(g, s) && (g.player.inventory.goods.grain || 0) >= 5 && (h.grain || 0) <= 15) {
    g.player.inventory.goods.grain -= 5;
    if (!g.player.inventory.goods.grain) delete g.player.inventory.goods.grain;
    h.grain = (h.grain || 0) + 5;
    return true;
  }
  const v = h.guest;
  if (!v || v.until < g.day || h.rate === 'shut') return false;
  const offer = guestOffer(v);
  if (id === 'help' && g.player.gold >= offer.cost) {
    g.player.gold -= offer.cost;
    h.reputation = Math.min(100, h.reputation + 9);
    s.loyalty = Math.min(100, (s.loyalty ?? 50) + 1);
  } else if (id === 'trade' && local(g, s) && g.player.gold >= offer.price) {
    g.player.gold -= offer.price;
    const goods = g.player.inventory.goods, held = goods[offer.good] || 0;
    const log = g.player.buyLog ||= {}, basis = log[offer.good]?.price ?? offer.price / 3;
    log[offer.good] = {price: (basis * held + offer.price) / (held + 3), town:s.id, day:g.day};
    goods[offer.good] = held + 3;
  } else return false;
  h.stories.unshift({ ...v, choice: id });
  h.stories.length = Math.min(4, h.stories.length);
  delete h.guest;
  return true;
}

export function guestOffer(v) {
  const [good, price, cost, text, result] = [
    ['wool', 57, 65, say('Yayladan inen çobanın tezgâhı su almış. Son yününü satacak.', 'A shepherd from the highlands has a flooded stall and one last bale of wool.'),
      say('Yeniden tezgâh açtı.', 'The stall reopened.')],
    ['honey', 99, 85, say('Geçidi kar tutmuş. Arıcı, kovanlarına dönecek bir katır arıyor.', 'Snow closed the pass. A beekeeper needs a mule to reach the hives.'),
      say('Kovanlarına kavuştu.', 'The beekeeper reached the hives.')],
    ['salt', 64, 70, say('Tuz gölünden gelen kafilenin arabası kırıldı. Usta peşin istiyor.', 'A cart from the salt lake broke down. The wheelwright wants payment up front.'),
      say('Araba yola çıktı.', 'The cart is on its way.')],
    ['flax', 45, 55, say('Dokumacı çırağı ilk pazarına çıkacak. Lonca aidatı eksik.', 'A young weaver is short of the guild fee for a first market day.'),
      say('Çırak ilk pazarına çıktı.', 'The apprentice reached the market.')],
  ][v.tale];
  return { good, price, cost, text, result };
}

export function sarayDay(g, sim) {
  if (!g.player?.inns?.length) return;
  // A passing party may only contribute to one inn per day.
  const passing = Object.values(g.parties).filter(p => ['caravan', 'villager', 'wayfarer'].includes(p.kind));
  const served = new Set();
  for (const h of g.player.inns) {
    const s = g.settlements[h.town];
    if (!s?.saray || h.day === g.day) continue;
    h.day = g.day;
    if (h.guest?.until < g.day) delete h.guest;
    if (sarayClosed(g, s) || h.rate === 'shut') { h.last = null; continue; }
    const rng = rngFor(g, s, g.day);
    let caravans = 0, road = 0;
    // An order waiting at the gate for a better price is one visit, not
    // another party on the road every morning. Persist only current visitors.
    const previous = new Set(h.present);
    h.present = [];
    for (const q of passing) {
      if (served.has(q.id) || (q.inSettlement ? q.inSettlement !== s.id : Math.hypot(q.x - s.x, q.y - s.y) > 14)) continue;
      served.add(q.id);
      h.present.push(q.id);
      if (previous.has(q.id)) continue;
      if (q.kind === 'caravan') caravans++;
      else road++;
    }
    const premium = h.rate === 'premium', alms = h.rate === 'alms';
    const demand = Math.floor(1 + (s.prosperity || 0) / 1300 + (s.security || 0) / 38 +
      h.reputation / 24 + rng.int(-2, 2) + caravans * 4 + road * 2 + (h.keeper ? 2 : 0) +
      (premium ? -3 : alms ? 4 : 0) - (g.season === 'winter' ? 2 : 0));
    const guests = clamp(demand, 0, sarayBeds(h));
    const needed = Math.ceil(guests / (h.kitchen ? 9 : 7));
    const pantry = Math.min(h.grain || 0, needed);
    const bought = Math.max(0, Math.min(Math.floor(s.market?.grain || 0), needed - pantry));
    let provisions = 0;
    if (bought) {
      const quote = { ...s, market: { ...s.market } };
      for (let i=0; i<bought; i++) {
        provisions += sim.price(quote, 'grain');
        quote.market.grain--;
      }
    }
    const fed = Math.min(guests, (pantry + bought) * (h.kitchen ? 9 : 7));
    const income = guests * (premium ? 10 : alms ? 2 : 6) + fed * (h.kitchen ? 5 : 3)
      + Math.min(caravans, 3) * (h.stable ? 22 : 6);
    const cost = 13 + (h.keeper ? 5 : 0) + (h.stable ? 2 : 0) + provisions;
    const net = income - cost;
    // Never run up debt or take grain for a day the house cannot finance.
    if (g.player.gold + net < 0) { h.rate = 'shut'; h.last = null; continue; }
    h.grain = (h.grain || 0) - pantry;
    if (bought) s.market.grain -= bought;
    g.player.gold += net;
    h.reputation = clamp(h.reputation + (fed < guests ? -3 : !guests ? 0 : alms ? 3 : premium ? -1 : h.reputation < 50 ? 1 : 0), 0, 100);
    h.visitors += guests;
    h.earned += net;
    h.last = { day: g.day, guests, caravans, road, fed, bought, income, cost, net };
    h.log.unshift(net); if (h.log.length > 14) h.log.pop();
    logIncome(g, 'sarayLog', net);
    if (guests && !h.guest && g.day >= h.next) {
      const tale = ((h.tale ?? rng.int(0, 3)) + rng.int(1, 3)) % 4;
      h.tale = tale;
      h.guest = { name: name(rng, s), tale, until: g.day + 4 };
      h.next = g.day + rng.int(7, 11);
    }
  }
}
