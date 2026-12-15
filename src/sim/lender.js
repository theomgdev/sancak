// The moneylender (sarraf). Every town's bazaar has one. He lends against your name, takes his instalment
// from your purse each week without being asked, and keeps a ledger with a long memory. Miss a payment and
// the ledger walks: a polite letter, then a man at the gate, then your saddlebags, then a price on your head.
// He also keeps coin for you: a little interest, safe from the road (what a sarraf holds, a defeat can't take).
import { t as Tt } from '../i18n/index.js';
import { RNG, hash, hashStr, clamp } from '../core/rng.js';
import { makeName } from '../data/cultures.js';
import { GOODS } from '../data/goods.js';
import { BOUNTY_AT } from './bounty.js';

export const LOAN_WEEKS = 8;
export const DEPOSIT_RATE = 0.005;     // per week
export const DEPOSIT_CAP = 4000;       // only this much of a deposit earns
export const COLLECTOR_FEE = 0.15;
export const WORD_DAYS = 180;        // after a default, no sarraf anywhere lends for this long
export const STAGES = ['Temiz', 'Uyarı', 'Tahsildar', 'Haciz', 'Ödül'];

const ledger = g => {
  const p = g.player;
  p.loans ||= []; p.deposits ||= {}; p.lenderBan ||= {};
  return p;
};
export function sarrafOf(g, s) {
  const r = new RNG(hash(hashStr(s.id), 4421));
  const female = r.next() < 0.18;
  return { id: 'sarraf:' + s.id, name: makeName(r, s.culture, female), female, temper: ['cimri', 'babacan', 'soğuk', 'geveze'][r.int(0, 3)] };
}
const clanTier = g => g.clans[g.player.clan]?.tier || 0;
const honor = g => g.heroes[g.player.heroId]?.traits?.honor || 0;

export function owedTotal(g) { return (g.player.loans || []).reduce((a, l) => a + l.owed, 0); }
export function depositTotal(g) { return Object.values(g.player.deposits || {}).reduce((a, d) => a + d.amount, 0); }

// What he will lend you today, and at what price.
export function loanOffer(g, s) {
  const p = ledger(g);
  if (p.lenderBan[s.id]) return { max: 0, rate: 0, why: 'ban' };
  const late = p.loans.some(l => l.stage >= 2);
  if (late) return { max: 0, rate: 0, why: 'late' };
  // sarrafs write to each other: a debt handed to the kadi closes every counter for half a year,
  // and each one after that makes the next loan smaller
  const defaults = p.lenderDefaults || 0;
  if (defaults && g.day - (p.lenderDefaultDay ?? -1e9) < WORD_DAYS) return { max: 0, rate: 0, why: 'word' };
  const renown = g.clans[p.clan]?.renown || 0;
  const cap = Math.round(clamp(400 + renown * 2.5 + clanTier(g) * 450 + Math.max(0, honor(g)) * 6 + Math.floor((s.prosperity || 2000) / 40), 400, 9000) / (1 + defaults) / 50) * 50;
  const max = Math.max(0, Math.floor((cap - owedTotal(g)) / 50) * 50);
  const rate = clamp(0.22 - clanTier(g) * 0.015 - Math.max(0, honor(g)) * 0.002 + Math.max(0, -honor(g)) * 0.003 + p.loans.length * 0.03, 0.08, 0.35);
  return { max, rate: Math.round(rate * 100) / 100, why: max <= 0 ? 'full' : null };
}

export function takeLoan(g, s, amount) {
  const p = ledger(g), o = loanOffer(g, s);
  amount = Math.floor(amount);
  if (amount < 50 || amount > o.max) return null;
  const owed = Math.round(amount * (1 + o.rate));
  const l = { id: 'ln' + g.day + '_' + p.loans.length + '_' + hashStr(s.id) % 997, town: s.id, townName: s.name, principal: amount, owed, inst: Math.ceil(owed / LOAN_WEEKS), next: g.day + 7, missed: 0, stage: 0, day: g.day };
  p.loans.push(l); p.gold += amount;
  return l;
}

export function repay(g, loanId, amount) {
  const p = ledger(g), l = p.loans.find(x => x.id === loanId); if (!l) return 0;
  // paying the whole thing early: he waives a share of the interest not yet earned
  const weeksLeft = Math.max(0, Math.ceil((l.owed) / l.inst) - 1);
  const discount = amount >= l.owed ? Math.round(weeksLeft * l.inst * 0.03) : 0;
  const pay = Math.min(p.gold, Math.min(amount, l.owed - discount));
  if (pay <= 0) return 0;
  p.gold -= pay; l.owed -= pay;
  if (l.owed <= discount) l.owed = 0;
  if (l.owed > 0 && l.stage > 0 && pay >= l.inst) { l.stage = Math.max(0, l.stage - 1); l.missed = Math.max(0, l.missed - 1); }
  if (l.owed <= 0) p.loans = p.loans.filter(x => x !== l);
  return pay;
}

export function deposit(g, s, amount) {
  const p = ledger(g); amount = Math.floor(Math.min(amount, p.gold)); if (amount <= 0) return 0;
  p.gold -= amount; const d = (p.deposits[s.id] ||= { amount: 0, townName: s.name, since: g.day }); d.amount += amount; d.townName = s.name;
  return amount;
}
export function withdraw(g, s, amount) {
  const p = ledger(g), d = p.deposits[s.id]; if (!d) return 0;
  amount = Math.floor(Math.min(amount, d.amount)); if (amount <= 0) return 0;
  d.amount -= amount; p.gold += amount; if (d.amount <= 0) delete p.deposits[s.id];
  return amount;
}
export const weeklyInterest = d => Math.floor(Math.min(d.amount, DEPOSIT_CAP) * DEPOSIT_RATE);
// What each deposit earns a week. The cap is on all your coin with sarrafs together, oldest deposit first,
// so spreading money over many towns earns no more than keeping it in one.
export function depositEarnings(g) {
  const out = {}; let room = DEPOSIT_CAP;
  const list = Object.entries(g.player?.deposits || {}).sort((a, b) => (a[1].since || 0) - (b[1].since || 0) || (a[0] < b[0] ? -1 : 1));
  for (const [sid, d] of list) { const e = Math.min(d.amount, room); room -= e; out[sid] = Math.floor(e * DEPOSIT_RATE); }
  return out;
}

// Take goods out of the saddlebags at base value until `need` is covered. Returns {value, taken: [[id,n]]}.
function seizeGoods(g, need) {
  const inv = g.player.inventory?.goods || {};
  const ids = Object.keys(inv).filter(id => inv[id] > 0 && GOODS[id]).sort((a, b) => GOODS[b].basePrice - GOODS[a].basePrice);
  let value = 0; const taken = [];
  for (const id of ids) {
    if (value >= need) break;
    const each = GOODS[id].basePrice * 0.7; // a seizure never fetches the full price
    const n = Math.min(inv[id], Math.ceil((need - value) / each));
    inv[id] -= n; if (inv[id] <= 0) delete inv[id];
    value += n * each; taken.push([id, n]);
  }
  return { value: Math.round(value), taken };
}

// Called once a day. Returns notices for the sim to post.
export function lenderDay(g) {
  const p = g.player; if (!p) return [];
  const out = [];
  if (!(p.loans?.length) && !Object.keys(p.deposits || {}).length) return out;
  ledger(g);
  // deposits earn on the town's weekday
  // the cap is on all your coin with sarrafs together: spreading it over many towns earns no more
  const earns = depositEarnings(g);
  for (const [sid, d] of Object.entries(p.deposits)) if ((g.day - (d.since || 0)) > 0 && (g.day - (d.since || 0)) % 7 === 0) d.amount += earns[sid] || 0;
  for (const l of p.loans.slice()) {
    if (l.next === g.day + 2 && p.gold < l.inst) out.push({ kind: 'info', text: Tt('{p1} sarrafının taksiti iki gün sonra: {p2} altın. Kesende {p3} var.', { p1: l.townName, p2: l.inst, p3: Math.floor(p.gold) }), ref: { type: 'settlement', id: l.town } });
    if (g.day < l.next) continue;
    l.next += 7;
    const due = Math.min(l.inst, l.owed);
    if (p.gold >= due) {
      p.gold -= due; l.owed -= due;
      out.push({ kind: 'quiet', text: Tt('{p1} sarrafı haftalık taksitini aldı: {p2} altın. Kalan borç {p3}.', { p1: l.townName, p2: due, p3: l.owed }) });
      if (l.stage > 0) { l.stage = Math.max(0, l.stage - 1); l.missed = Math.max(0, l.missed - 1); }
      if (l.owed <= 0) { p.loans = p.loans.filter(x => x !== l); out.push({ kind: 'good', text: Tt('{p1} sarrafına borcun bitti. Defterde adının yanına bir çizgi çekildi.', { p1: l.townName }) }); }
      continue;
    }
    l.missed++; l.owed += Math.round(due * 0.08); l.stage = Math.min(4, l.stage + 1);
    if (l.stage === 1) out.push({ kind: 'war', text: Tt('{p1} sarrafından mühürlü bir mektup: taksit ödenmedi. Kibar bir dille, bir dahakinin böyle geçmeyeceği yazıyor.', { p1: l.townName }) });
    else if (l.stage === 2) { l.collector = true; out.push({ kind: 'war', big: true, text: Tt('{p1} sarrafı tahsildarını yola çıkardı. O diyarın bir şehrine girersen kapıda seni bekliyor olacak.', { p1: l.townName }) }); }
    else if (l.stage === 3) {
      let need = l.inst * 2, got = 0; const from = [];
      for (const [sid, d] of Object.entries(p.deposits)) { if (got >= need) break; const n = Math.min(d.amount, need - got); d.amount -= n; got += n; if (d.amount <= 0) delete p.deposits[sid]; from.push(d.townName); }
      if (got < need) { const r = seizeGoods(g, need - got); got += r.value; if (r.taken.length) from.push(Tt('heybeden {p1}', { p1: r.taken.map(([id, n]) => `${GOODS[id].name} ×${n}`).join(', ') })); }
      l.owed = Math.max(0, l.owed - got);
      out.push({ kind: 'war', big: true, text: got ? Tt('Haciz! {p1} sarrafının adamları {p2} altın değerinde mal ve parana el koydu ({p3}). Kalan borç {p4}.', { p1: l.townName, p2: got, p3: from.join(', '), p4: l.owed }) : Tt('{p1} sarrafının adamları haciz için geldi ama alacak bir şey bulamadı. Bir dahaki adım kadıya gitmek.', { p1: l.townName }) });
      if (l.owed <= 0) p.loans = p.loans.filter(x => x !== l);
    } else if (l.stage >= 4) {
      const s = g.settlements[l.town], k = s && g.kingdomOfSettlement(s);
      p.loans = p.loans.filter(x => x !== l); p.lenderBan[l.town] = true;
      p.lenderDefaults = (p.lenderDefaults || 0) + 1; p.lenderDefaultDay = g.day;
      const hero = g.heroes[p.heroId]; if (hero) hero.traits.honor = (hero.traits.honor || 0) - 6;
      if (k) { p.crimes ||= {}; p.crimes[k.id] = Math.max((p.crimes[k.id] || 0), BOUNTY_AT) + Math.ceil(l.owed * 1.25 / 12); }
      out.push({ kind: 'war', big: true, text: Tt('{p1} sarrafı alacağını kadıya devretti. {p2} senin başına ödül koydu; avcılar yola çıkacak. Bu sarraf sana bir daha para vermez.', { p1: l.townName, p2: k ? k.name : 'Diyar' }) });
    }
  }
  return out;
}

// A collector waits at the gate of any town in the realm whose sarraf sent him.
export function collectorFor(g, s) {
  const loans = g.player.loans || [];
  const k = g.kingdomOfSettlement(s);
  return loans.find(l => l.collector && l.stage >= 2 && (l.town === s.id || (k && g.kingdomOfSettlement(g.settlements[l.town] || {})?.id === k.id))) || null;
}
export function collectorDue(l) { return Math.round(Math.min(l.owed, l.inst * 2) * (1 + COLLECTOR_FEE)); }
export function settleCollector(g, l, how, rngSeed = 0) {
  const p = g.player;
  if (how === 'pay') {
    const due = collectorDue(l); if (p.gold < due) return { ok: false };
    p.gold -= due; l.owed = Math.max(0, l.owed - Math.round(due / (1 + COLLECTOR_FEE))); l.collector = false; l.stage = 1; l.missed = 0;
    if (l.owed <= 0) p.loans = p.loans.filter(x => x !== l);
    return { ok: true, paid: due };
  }
  if (how === 'goods') {
    const r = seizeGoods(g, collectorDue(l)); if (!r.value) return { ok: false };
    l.owed = Math.max(0, l.owed - Math.round(r.value / (1 + COLLECTOR_FEE))); l.collector = false; l.stage = 1; l.missed = 0;
    if (l.owed <= 0) p.loans = p.loans.filter(x => x !== l);
    return { ok: true, taken: r.taken, value: r.value };
  }
  if (how === 'plead') {
    const h = g.heroes[p.heroId], skill = (h?.skills?.charm || 0) + (h?.attrs?.heart || 0) * 8 + (h?.skills?.trade || 0) * 0.3;
    const r = new RNG(hash(rngSeed, g.day, hashStr(l.id)));
    const ok = r.int(0, 100) < 25 + skill * 0.35 - l.missed * 8 + Math.max(0, honor(g)) * 0.5;
    l.collector = false;
    if (ok) { l.stage = 1; l.next = Math.max(l.next, g.day + 7); return { ok: true }; }
    l.stage = 2; return { ok: false };
  }
  if (how === 'drive') {
    const s = g.settlements[l.town], k = s && g.kingdomOfSettlement(s);
    l.collector = false; l.stage = 3; l.next = Math.min(l.next, g.day + 1);
    if (k) { p.crimes ||= {}; p.crimes[k.id] = (p.crimes[k.id] || 0) + 12; }
    return { ok: true };
  }
  return { ok: false };
}
