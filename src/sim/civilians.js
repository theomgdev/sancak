// The council belongs to a particular siege, not to the town in perpetuity.
// Food, loyalty and prosperity are the actual fief values and survive the siege.
import { clamp } from '../core/rng.js';
import { locale } from '../i18n/index.js';
import { FOOD_IDS } from '../data/goods.js';
import { foodCap, ensureFief } from './fief.js';
import { healthyCount } from './game.js';
import { recordDeed } from './annals.js';

const say = (tr, en) => locale().startsWith('en') ? en : tr;
const bounded = n => clamp(n, 0, 100);
const now = g => g.day * 24 + g.hour;
const fresh = s => ({ hunger: 0, fear: bounded(Math.round((100 - (s.security ?? 50)) / 3)),
  dissent: bounded(Math.round((100 - (s.loyalty ?? 50)) / 3)), aid: 0, days: 0 });
const need = s => clamp(Math.ceil((s.prosperity || 1000) / 1200), 2, 8);
const side = (g, s) => {
  if (!s.siege || !g.player || !g.parties[s.siege.by]) return null;
  const p = g.parties[g.player.partyId];
  const k = g.playerKingdomId();
  const friendly = s.owner === g.player.clan || (k && k === g.kingdomOfSettlement(s)?.id);
  if (s.siege.byPlayer) return !friendly && p?.id === s.siege.by && p.besieging === s.id ? 'outside' : null;
  if (friendly) return 'inside';
  return null;
};

export function civiliansDay(g, sim) {
  for (const s of Object.values(g.settlements)) {
    if (!s.siege || !g.parties[s.siege.by] || s.siege.civilians?.day === g.day) continue;
    const c = s.siege.civilians ||= fresh(s);
    c.day = g.day;
    // Count whole days under siege, never bill the population for the few
    // hours between a late start and that evening's first midnight.
    if (now(g) - s.siege.start < (c.days + 1) * 24) continue;
    c.days++;
    if (s.foodStock == null) ensureFief(s);
    const mouths = need(s), stock = s.foodStock || 0;
    s.foodStock = Math.max(0, stock - mouths);
    c.hunger = bounded(c.hunger + (stock < mouths ? 30 : stock < mouths * 3 ? 10 : -6));
    c.fear = bounded(c.fear + (c.shelter ? 1 : 8) + (c.hunger >= 50 ? 7 : 0));
    c.dissent = bounded(c.dissent + (c.hunger >= 30 ? 12 : 3) + (c.fear >= 50 ? 8 : 0));
    if (c.hunger >= 30) {
      s.loyalty = bounded((s.loyalty ?? 50) - 2);
      const prosperity = s.prosperity || 0;
      const floor = s.kind === 'town' ? Math.min(500,prosperity) : 0;
      s.prosperity = Math.max(floor, prosperity - need(s) * 2);
    }
    if (c.fear >= 55) s.security = bounded((s.security ?? 50) - 3);
    if (c.dissent >= 55) s.militia = Math.max(0, (s.militia || 0) * .96);
    if (!c.warned && side(g, s) && Math.max(c.hunger, c.fear, c.dissent) >= 50) {
      c.warned = true;
      g.notify(s.name + say(' halkı yardım bekliyor. Defterden kuşatma divanına bak.',
        ' needs relief. Visit the siege council in your ledger.'), 'war', { type: 'settlement', id: s.id });
    }
  }
}

export function civilianReport(g, s) {
  if (!s || g.settlements[s.id] !== s) return null;
  const role = side(g, s);
  if (!role) return null;
  const sg = s.siege, c = sg.civilians || fresh(s), p = g.parties[g.player.partyId];
  const local = p && !g.player.fleet?.island && (p.inSettlement === s.id || Math.hypot(p.x - s.x, p.y - s.y) <= 12);
  // A legacy town still has the normal founding reserve. Preview it without
  // changing the save just because a player opened the council.
  const fief = s.foodStock == null ? ensureFief({...s}) : s;
  const inside = role === 'inside', stock = fief.foodStock || 0, cap = foodCap(fief);
  const supply = FOOD_IDS.reduce((n, id) => n + Math.floor(g.player.inventory?.goods?.[id] || 0), 0);
  const blocked = !p || p.prisonerHold || g.player.enlisted ? say('Bölüğünün başına dön.', 'Return to your company.')
    : c.acted === g.day ? say('Divan yarın toplanacak.', 'The council meets again tomorrow.') : '';
  const actions = [];
  function option(id, name, cost, effect, reason) {
    const why = blocked || reason || (g.player.gold < cost ? say('Altın yetmiyor.', 'Not enough gold.') : '');
    actions.push({ id, name, cost, effect, why });
  }
  option('bread', say('İmarete erzak ver', 'Supply the soup kitchen'), 0,
    say('6 yiyecek · ambara +6, açlık −25', '6 food · stores +6, hunger −25'),
    !local ? say('Yerleşime yaklaş.', 'Approach the settlement.') : supply < 6 ? say('Altı yiyecek gerek.', 'Bring six food.')
      : stock + 6 > cap ? say('Ambarda yer yok.', 'Not enough storage.') : '');
  if (!c.shelter) option('shelter', say('Hanelere sığınak aç', 'Open shelters'), 240,
    say('Korku −20, kuşatma boyunca korku daha yavaş artar.', 'Fear −20. Fear grows more slowly throughout the siege.'));
  if (inside) {
    if (!c.guild) option('guild', say('Lonca ambarını açtır', 'Buy guild reserves'), 380,
      say('Ambara +12, açlık −20, esnafın itirazı +8.', 'Stores +12, hunger −20, guild dissent +8.'),
      stock + 12 > cap ? say('Ambarda yer yok.', 'Not enough storage.') : '');
    if (!c.truce) option('truce', say('Ayanı görüşmeye yolla', 'Send elders to negotiate'), 550,
      say('12 saat mühlet kazan, korku −12.', 'Gain 12 hours of respite, fear −12.'),
      !(sg.assaultAt > now(g)) ? say('Görüşme vakti geçti.', 'Too late for talks.') : '');
  } else {
    if (!c.safe) option('safe', say('Halka eman ver', 'Guarantee safe passage'), 300,
      say('İtiraz −15, korku −15. Fetihte yağmadan vazgeçersin.', 'Dissent −15, fear −15. You forgo plunder if the town falls.'));
    let defenders = (s.garrison || []).reduce((n,t)=>n+t.count-(t.wounded||0),0) + Math.round(s.militia || 0);
    if (c.safe && !stock && c.hunger >= 60) {
      const owner = g.kingdomOfSettlement(s)?.id;
      for (const q of Object.values(g.parties)) if (q.kind==='lord' && q.inSettlement===s.id &&
        q.kingdom===owner && q.troops) defenders += healthyCount(q);
    }
    option('terms', say('Teslim şartlarını imzala', 'Sign surrender terms'), Math.round(1200 + (s.prosperity || 0) * .3),
      say('Halka tazminat öde. Yerleşim savaşsız teslim olur, sadakat 50.', 'Compensate the people. Take possession without a battle at 50 loyalty.'),
      !c.safe ? say('Önce eman ver.', 'First guarantee safe passage.')
        : now(g) - sg.start < 96 || stock > 0 || c.hunger < 60 ? say('Dört gün, boş ambar ve en az 60 açlık gerek.', 'Requires four days, empty stores and hunger of at least 60.')
          : !p || healthyCount(p) < Math.max(20, defenders) ? say('Savunanlar sayıca üstünken anlaşmazlar. En az 20 sağlam asker gerek.', 'They refuse while outnumbering you. Bring at least 20 fit troops.') : '');
  }
  return { role, c, actions, need: need(s), supply, stock, cap, hours: inside ? Math.max(0, Math.ceil(sg.assaultAt - now(g))) : null };
}

export function aidCivilians(g, sim, s, id) {
  const report = civilianReport(g, s);
  const action = report?.actions.find(x => x.id === id);
  if (!action || action.why || (id === 'terms' && (!sim?.captureSettlement || sim.g !== g))) return false;
  if (s.foodStock == null) ensureFief(s);
  const c = s.siege.civilians = report.c;
  c.acted = g.day;
  g.player.gold -= action.cost;
  if (id === 'bread') {
    const inv = g.player.inventory.goods;
    let remaining = 6;
    for (const key of FOOD_IDS) {
      const n = Math.min(remaining, Math.floor(inv[key] || 0));
      if (!n) continue;
      inv[key] -= n;
      if (!inv[key]) delete inv[key];
      remaining -= n;
      if (!remaining) break;
    }
    s.foodStock = report.stock + 6;
    c.hunger = bounded(c.hunger - 25);
    c.aid += 6;
  } else if (id === 'guild') {
    c.guild = true;
    s.foodStock = report.stock + 12;
    c.hunger = bounded(c.hunger - 20);
    c.dissent = bounded(c.dissent + 8);
  } else if (id === 'shelter') {
    c.shelter = true;
    c.fear = bounded(c.fear - 20);
  } else if (id === 'truce') {
    c.truce = true;
    c.fear = bounded(c.fear - 12);
    s.siege.assaultAt += 12;
    s.siege.progress = clamp((now(g) - s.siege.start) / (s.siege.assaultAt - s.siege.start), 0, 1);
    recordDeed(g, s.name + ' ayanı yarım gün mühlet aldı.', 'The elders of ' + s.name + ' secured a half-day reprieve.');
  } else if (id === 'safe') {
    c.safe = true;
    c.dissent = bounded(c.dissent - 15);
    c.fear = bounded(c.fear - 15);
    recordDeed(g, s.name + ' halkına eman verildi.', 'The people of ' + s.name + ' were promised safe passage.');
  } else if (id === 'terms') {
    sim.captureSettlement(g.parties[g.player.partyId], s, true);
    s.loyalty = 50;
    recordDeed(g, s.name + ' halkı eman sözü üzerine kapıları açtı.', 'The people of ' + s.name + ' opened the gates under a pledge of safety.');
  }
  return true;
}
