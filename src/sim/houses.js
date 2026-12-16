// Family memory travels with the player's house, separate from each witness's
// short-lived personal memories. Only acts someone actually witnessed enter it.
import { locale } from '../i18n/index.js';
import { clamp } from '../core/rng.js';
import { recordDeed } from './annals.js';

const say = (tr, en) => locale().startsWith('en') ? en : tr;
const WEIGHT = {
  freed: 3, bridge: 3, kept: 2, aided: 2,
  raided: -4, betrayed: -4, blackmail: -3, slandered: -2,
};
const MAX_TIES = 48, MAX_EVENTS = 5;
const binding = n => Math.abs(n) >= 3;
const hero = (g, id) => g.heroes?.[id];
const leader = (g, tie) => hero(g, g.clans?.[tie.clan]?.leader);
export const houseTie = (g, clan) => g.player?.houseTies?.find(t => t.clan === clan);

export function houseStatus(tie) {
  if (tie.score >= 3) return say('Vefa', 'Debt of honour');
  if (tie.score <= -3) return say('Kan davası', 'Blood feud');
  if (tie.score > 0) return say('Hatır', 'Goodwill');
  if (tie.score < 0) return say('Kırgınlık', 'Resentment');
  return say('Ödeşildi', 'Settled');
}

// Don't attribute an ancestor's actions to their heir. Store identities, not
// translated sentences, so an old account can be read in either language.
export function houseStory(g, event) {
  const a = hero(g, event.actor)?.name || say('Ataların', 'Your forebears');
  const b = hero(g, event.witness)?.name || say('Hane halkı', 'Their kin');
  const place = event.place || say('köy', 'the village');
  switch (event.kind) {
    case 'freed': return say(`${a} fidye istemedi. ${b} evine döndü.`, `${a} let ${b} go without a ransom.`);
    case 'bridge': return say(`${a}, ${place} köprüsünü onarttı. ${b} buna şahit oldu.`, `${b} remembers how ${a} paid to repair the bridge at ${place}.`);
    case 'kept': return say(`${a} sırrı sakladı. ${b} töhmetten kurtuldu.`, `${a} kept a secret for ${b}.`);
    case 'aided': return say(`${a} ile ${b} omuz omuza durdu.`, `${a} and ${b} stood together.`);
    case 'raided': return say(`${a} köyü yaktı. ${b}, ${place} üstünde tüten dumanı unutmadı.`, `${a} raided ${place}. ${b} remembers the smoke.`);
    case 'betrayed': return say(`${a} yeminini bozdu. ${b} bunu unutmadı.`, `${a} broke an oath sworn to ${b}.`);
    case 'blackmail': return say(`${a} susmak için bedel istedi. ${b} ödedi.`, `${a} demanded silver for silence. ${b} paid.`);
    case 'slandered': return say(`${a} iftira attı. ${b} lekelendi.`, `${a} spread a lie about ${b}.`);
    default: return say('Eski bir hane hatırası.', 'An old family memory.');
  }
}

// Only the family component of a relation is changed. Remember the actual
// applied delta at ±100, so making peace cannot generate free relation.
function imprint(h, before, desired) {
  const old = h.relation || 0;
  h.relation = clamp(old + desired - before, -100, 100);
  return before + h.relation - old;
}

function passOn(g, tie) {
  const clan = g.clans[tie.clan];
  const events = tie.events.filter(e => !e.closed && e.weight * tie.score > 0);
  const effect = binding(tie.score) ? tie.score * 2 : 0;
  const old = tie.marks;
  const next = {};
  const head = leader(g, tie);
  // Apply a bounded change once to the next holder of the standard, and
  // half to adult children of the witness. A minor may come of age later.
  if (effect && clan && events.length) {
    for (const id of clan.members || []) {
      const h = hero(g, id);
      if (!h?.alive || h.clan !== clan.id || (g.age && g.age(h) < 16)) continue;
      if (h === head && events.some(e => h.id !== e.witness || e.actor !== g.player.heroId)) next[id] = effect;
      else if (events.some(e => h.father === e.witness || h.mother === e.witness)) next[id] = effect / 2;
    }
  }
  for (const [id, mark] of Object.entries(old)) {
    const h = hero(g, id);
    if (!next[id] && h?.alive) imprint(h, mark.applied, 0);
  }
  const marks = {};
  for (const [id, desired] of Object.entries(next)) {
    marks[id] = old[id]?.desired === desired ? old[id] : {
      desired, applied: imprint(hero(g, id), old[id]?.applied || 0, desired),
    };
  }
  tie.marks = marks;
}

export function rememberHouse(g, h, kind, place) {
  const weight = WEIGHT[kind], pl = g.player;
  const clan = g.clans?.[h.clan];
  if (!weight || !pl?.heroId || !h.id || !clan?.members || h.clan === pl.clan || !clan.members.includes(h.id)) return;
  const list = pl.houseTies ||= [];
  let tie = houseTie(g, h.clan);
  if (!tie) {
    if (list.length >= MAX_TIES) {
      // Retire a quiet account before an active one. Undo its effect too.
      const at = list.findLastIndex(t => !binding(t.score));
      const [retired] = list.splice(at === -1 ? list.length - 1 : at, 1);
      retired.score = 0;
      passOn(g, retired);
    }
    tie = { clan: h.clan, score: 0, events: [], marks: {} };
  } else {
    if (tie.events.some(e => e.day === g.day && e.actor === pl.heroId && e.witness === h.id && e.kind === kind && e.place === (place || null))) return;
    list.splice(list.indexOf(tie), 1);
  }
  list.unshift(tie);
  const previous = tie.score;
  tie.score = clamp(previous + weight, -6, 6);
  tie.events.unshift({ actor: pl.heroId, witness: h.id, kind, place: place || null, day: g.day, weight });
  if (tie.events.length > MAX_EVENTS) tie.events.length = MAX_EVENTS;
  tie.bearer = pl.heroId;
  tie.head = clan.leader;
  delete tie.settled;
  passOn(g, tie);
  if (binding(tie.score) && !binding(previous)) {
    const good = tie.score > 0;
    const tr = good ? `${clan.name} bu iyiliği evlatlarına anlatmaya ant içti.` : `${clan.name} ile hanen arasına kan davası girdi.`;
    const en = good ? `${clan.name} swore to pass this kindness on to their children.` : `A blood feud began between your house and ${clan.name}.`;
    recordDeed(g, tr, en, h.id);
    g.notify?.(say(tr, en), 'family', { type: 'hero', id: h.id });
  } else if (previous <= -3 && tie.score > -3) {
    recordDeed(g, `${clan.name} son iyilik üzerine davadan vazgeçti.`,
      `A kindness brought an end to the feud with ${clan.name}.`, h.id);
  }
}

// Collecting the lord's personal favour cannot leave the same debt
// available to spend a second time as a family intervention.
export function redeemHouseFavour(g, h, memory) {
  const tie = houseTie(g, h.clan);
  if (!tie || !memory) return;
  // A personal memory combines repeated encounters of the same kind.
  const events = tie.events.filter(e => !e.closed && e.witness === h.id && e.actor === memory.actor &&
    e.kind === memory.kind && e.day <= memory.day && e.weight > 0);
  if (events[0]?.day !== memory.day) return;
  for (const e of events) {
    e.closed = true;
    if (tie.score > 0) tie.score = Math.max(0, tie.score - e.weight);
  }
  if (!tie.score) tie.settled = { method: 'personal', day: g.day };
  passOn(g, tie);
}

export function housesDay(g) {
  for (const tie of g.player?.houseTies || []) {
    if (!binding(tie.score)) continue;
    const head = leader(g, tie);
    passOn(g, tie);
    if (!head?.alive || !hero(g, g.player.heroId)?.alive) continue;
    if (tie.bearer === g.player.heroId && tie.head === head.id) continue;
    tie.bearer = g.player.heroId;
    tie.head = head.id;
    const good = tie.score > 0;
    recordDeed(g, good ? `${head.name} eski iyiliği yeni sancağın altında da tanıdı.` : `${head.name} atadan kalan davayı sürdürdü.`,
      good ? `${head.name} honoured an old debt under a new standard.` : `${head.name} carried on the family feud.`, head.id);
  }
}

export function familyGreeting(g, h) {
  const tie = houseTie(g, h?.clan);
  if (!h || !tie?.marks[h.id]) return null;
  return tie.score > 0
    ? say('Ocağımızda hâlâ hanenin iyiliği anlatılır. Buyur, yerin hazır.', 'At our hearth we still tell of your house’s kindness. Take your seat.')
    : say('Büyüklerimiz o günün hesabını bize bıraktı. Barışa mı geldin?', 'Our elders left us a debt of blood. Have you come to make peace?');
}

export function peaceTerms(g, clanId) {
  const tie = houseTie(g, clanId), ours = g.clans[g.player.clan];
  if (!tie || tie.score > -3 || !ours || !leader(g, tie)?.alive || leader(g, tie).prisonerOf) return null;
  const gold = 150 * -tie.score, influence = 4 * -tie.score;
  const sponsor = g.player.houseTies.find(t => t.score >= 3 && leader(g, t)?.alive && !leader(g, t).prisonerOf);
  return { gold, influence, sponsor: sponsor?.clan, canPay: g.player.gold >= gold, canMediate: ours.influence >= influence };
}

function settleAccount(g, tie, method) {
  tie.score = 0;
  tie.settled = { method, day: g.day };
  passOn(g, tie);
  // Lay to rest only the offences or favours covered by these proceedings.
  for (const e of tie.events) {
    if (e.closed) continue;
    e.closed = true;
    const h = hero(g, e.witness);
    if ((e.weight > 0) === (method === 'called') && h?.clan === tie.clan && h.memories) {
      h.memories = h.memories.filter(m => m.kind !== e.kind || m.day !== e.day || m.actor !== e.actor);
    }
  }
}

export function reconcile(g, clanId, method, sponsorId) {
  const terms = peaceTerms(g, clanId);
  if (!terms) return false;
  const tie = houseTie(g, clanId), clan = g.clans[clanId];
  if (method === 'gold' && terms.canPay) {
    g.player.gold -= terms.gold;
    clan.gold = (clan.gold || 0) + terms.gold;
  } else if (method === 'influence' && terms.canMediate) {
    g.clans[g.player.clan].influence -= terms.influence;
  } else if (method === 'sponsor' && sponsorId && sponsorId === terms.sponsor) {
    settleAccount(g, houseTie(g, sponsorId), 'called');
  } else return false;
  settleAccount(g, tie, method);
  const broker = method === 'sponsor' ? g.clans[sponsorId].name : null;
  const paid = method === 'gold';
  const tr = paid ? `${clan.name} diyeti kabul etti. İki hane helalleşti.` : `${broker || 'Aksakallar'} araya girdi. ${clan.name} ile kan davası kapandı.`;
  const en = paid ? `${clan.name} accepted restitution. The two houses made peace.` : `${broker || 'The elders'} settled the feud with ${clan.name}.`;
  recordDeed(g, tr, en, clan.leader);
  g.notify?.(say(tr, en), 'family', { type: 'hero', id: clan.leader });
  return true;
}
