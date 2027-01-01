// One seal per court. Private toll and market privileges travel with the
// house, but only a reigning sovereign can bind two crowns.
import { locale } from '../i18n/index.js';
import { matchTerms, arrange } from './dynasty.js';
import { recordDeed } from './annals.js';
import { clamp } from '../core/rng.js';
import { truceDays } from './council.js';

const L = (tr,en) => locale().startsWith('en') ? en : tr;
export const PACTS = {
  passage: { name:['Yol beratı','Safe passage'], days:45, cost:45, influence:0, need:-10,
    text:['Köprüler ücretsiz. Savaşta 280 altına 10 günlük güvenli geçiş alırsın. Saldırı veya kuşatma beratı bozar.',
      'Free bridge crossings. In wartime, buy 10 days of safe passage for 280 gold. Attacking or besieging voids it.'] },
  trade: { name:['Ticaret imtiyazı','Trade charter'], days:60, cost:180, influence:0, need:0,
    text:['Bu ülkenin mal pazarlarında tüccar marjı yarıya iner.', 'Halve the merchant spread on goods in this realm.'] },
  peace: { name:['Saldırmazlık','Non-aggression'], days:60, cost:200, influence:20, need:-5,
    text:['İki taç birbirine savaş açamaz.', 'Neither crown may declare war on the other.'] },
  defence: { name:['Savunma ahdi','Defensive alliance'], days:75, cost:380, influence:40, need:10,
    text:['Yeni bir saldırıda iki taç birlikte savunur. Mevcut ateşkesler önceliklidir.', 'Join each other’s new defensive wars unless bound by a truce.'] },
  secret: { name:['Gizli ittifak','Secret alliance'], days:60, cost:500, influence:25, need:15,
    text:['İlk savunma çağrısında açığa çıkar. Saldırana karşı ateşkes yoksa savaşa girilir.', 'Mutual defence unless barred by a truce. The first intervention reveals the alliance.'] },
  wedding: { name:['Evlilik ahdi','Marriage pact'], days:120, cost:150, influence:30, need:0,
    text:['İki saray evlilikle bağlanır ve saldırmazlık yemini eder. Ahit bitse de nikâh sürer.', 'A royal marriage seals a truce. The marriage outlasts the pact.'] },
};
const ours = g => g.clans[g.player.clan];
const head = (g,k) => g.heroes[g.clans[k?.ruler]?.leader];
const realm = g => g.kingdoms[ours(g).kingdom];
const active = (g,p) => !p.due && p.until > g.day;
function enemies(g,k,kind) {
  if (kind === 'passage') {
    const siege = g.settlements[g.parties[g.player.partyId]?.besieging];
    if (siege && g.kingdomOfSettlement(siege) === k) return true;
  } else if (g.atWar(realm(g),k)) return true;
  return g.player.hostileKingdoms?.includes(k.id) || g.player.rebelFrom === k.id;
}
export function termsFor(g,k,kind) {
  return kind === 'passage' && g.atWar(realm(g),k)
    ? {...PACTS.passage,days:10,cost:280,need:0} : PACTS[kind];
}
const valid = (g,p,k) => k?.alive && k !== realm(g) && (!p.home || (realm(g)?.id === p.home && realm(g).alive && realm(g).ruler === ours(g).id));
const military = kind => kind === 'secret' || kind === 'defence';
// Swearing allegiance can make an existing war ours without a new declaration.
// A peacetime toll exemption cannot turn into wartime immunity.
const civilPassAtWar = (g,p,k) => p.kind==='passage' && p.duration===PACTS.passage.days && g.atWar(realm(g),k);

export function hasPact(g,id,kind) {
  return !!g.player?.pacts?.some(p => p.target === id && p.kind === kind && active(g,p) &&
    valid(g,p,g.kingdoms[id]) && !civilPassAtWar(g,p,g.kingdoms[id]) && !enemies(g,g.kingdoms[id],kind));
}

export function matches(g,k) {
  const pairs = [];
  const busy = new Set((g.player.pacts || []).filter(p=>p.due && p.pair).flatMap(p=>p.pair));
  for (const a of ours(g).members) for (const b of g.clans[k.ruler]?.members || []) {
    if (busy.has(a) || busy.has(b)) continue;
    const terms = matchTerms(g,g.heroes[a],g.heroes[b]);
    if (terms) pairs.push({pair:[a,b], fee:terms.fee, dowry:terms.dowry});
  }
  return pairs;
}

export function proposal(g,k,kind,pair) {
  if (!Object.hasOwn(PACTS,kind) || !k?.alive || k === realm(g) || !head(g,k)?.alive ||
      g.player.pacts?.some(p => p.target === k.id)) return null;
  const rule = termsFor(g,k,kind), home = realm(g);
  const pp = g.parties[g.player.partyId];
  const days = 2 + Math.ceil(Math.hypot(k.x-pp.x,k.y-pp.y)/400);
  const match = kind === 'wedding' && matches(g,k).find(m=>m.pair[0]===pair?.[0] && m.pair[1]===pair?.[1]);
  const why = enemies(g,k,kind) ? L('Önce barış gerek.', 'Make peace first.')
    : rule.influence && (!home?.alive || home.ruler !== ours(g).id) ? L('Yalnız hükümdar mühürler.', 'Only a sovereign may sign.')
    : (head(g,k).relation || 0) < rule.need ? L('Hükümdarla ilişkin yetersiz.', 'Improve relations with their ruler.')
    : kind === 'wedding' && !match ? L('Uygun eş yok.', 'No eligible match.')
    : (ours(g).influence || 0) < rule.influence ? L('Nüfuz yetmiyor.', 'Insufficient influence.')
    : g.player.gold < rule.cost + (match?.fee || 0) ? L('Altın yetmiyor.', 'Insufficient gold.') : null;
  return { why, days, match };
}

export function sendEnvoy(g,id,kind,pair) {
  const k = g.kingdoms[id], offer = proposal(g,k,kind,pair);
  if (!offer || offer.why) return false;
  const rule = termsFor(g,k,kind);
  g.player.gold -= rule.cost;
  if (rule.influence) ours(g).influence -= rule.influence;
  (g.player.pacts ||= []).push({kind,target:id,due:g.day+offer.days,home:rule.influence ? realm(g).id : null,
    duration:rule.days, need:rule.need,
    pair:offer.match?.pair, fee:offer.match?.fee, net:offer.match ? offer.match.fee-offer.match.dowry : undefined});
  return true;
}

function announce(g,p,tr,en,publicly=false) {
  recordDeed(g,tr,en,head(g,g.kingdoms[p.target])?.id,'pact');
  g.notify(L(tr,en),'info',{type:'kingdom',id:p.target});
  if (publicly) g.chronicle(L(tr,en));
}

function close(g,p) {
  g.player.pacts = g.player.pacts.filter(q=>q!==p);
  if (!p.previous) return;
  // Restore any pre-existing truce, without undoing a later peace settlement.
  for (const [id,to] of [[p.home,p.target],[p.target,p.home]]) {
    const book = g.kingdoms[id]?.truces;
    if (book?.[to] !== p.until-1) continue;
    if (p.previous[id] != null) book[to] = p.previous[id];
    else delete book[to];
  }
}

export function breachAgainst(g,id) {
  const p = g.player?.pacts?.find(p=>p.target===id);
  if (!p) return false;
  if (p.due) {
    close(g,p);
    announce(g,p,'Saldırı üzerine elçi döndü.', 'Your attack recalled the envoy.');
    return true;
  }
  return breakPact(g,p);
}

export function breakPact(g,p) {
  if (!g.player.pacts?.includes(p) || !active(g,p)) return false;
  const k = g.kingdoms[p.target], h = head(g,k);
  close(g,p);
  if (h) h.relation = clamp((h.relation || 0)-20,-100,100);
  ours(g).influence = Math.max(0,(ours(g).influence || 0)-30);
  announce(g,p,k.name+' ile ahdini bozdun.', 'You broke your pact with '+k.name+'.',true);
  return true;
}

// Called after registering an actual declaration. Counter-declarations cannot
// loop because the war is already registered before an ally can answer.
export function pactWar(g,sim,attacker,defender) {
  if (!g.player?.pacts?.length) return;
  const home = realm(g);
  if (!home || (home !== attacker && home !== defender &&
    !g.player.pacts.some(p=>p.target === defender.id && military(p.kind)))) return;
  for (const p of [...g.player.pacts]) {
    const k = g.kingdoms[p.target];
    if (!valid(g,p,k)) continue;
    if (p.due && ((attacker === home && defender === k) || (defender === home && attacker === k))) {
      close(g,p);
      announce(g,p,k.name+' ile savaş elçiyi geri döndürdü.', 'War with '+k.name+' recalled the envoy.');
      continue;
    }
    if (!active(g,p)) continue;
    if (attacker === home && defender === k) {
      if (home.ruler === ours(g).id) breakPact(g,p);
      else {
        close(g,p);
        announce(g,p,'Hükümdarının savaşı '+k.name+' ile ahdi sona erdirdi.', 'Your ruler’s war ended your pact with '+k.name+'.');
      }
      continue;
    }
    if (defender === home && attacker === k) {
      close(g,p);
      announce(g,p,k.name+' ahdi bozdu.',k.name+' broke the pact.',true);
      continue;
    }
    if (!military(p.kind)) continue;
    const ally = defender === home ? k : defender === k ? home : null;
    if (!ally || ally === attacker || g.atWar(ally,attacker) || truceDays(g,ally,attacker)) continue;
    // Defence must not automatically break a separate safe-conduct or charter.
    if (ally === home && g.player.pacts.some(q => q.target === attacker.id && active(g,q))) continue;
    if (p.kind === 'secret' && !p.revealed) {
      p.revealed = true;
      announce(g,p,k.name+' ile gizli ittifak açığa çıktı.', 'The secret alliance with '+k.name+' was revealed.',true);
    }
    sim.declareWar(ally,attacker);
  }
}

function wedding(g,p,k) {
  const a = g.heroes[p.pair[0]], b = g.heroes[p.pair[1]];
  const m = matchTerms(g,a,b);
  return m && b.clan === k.ruler && m.fee <= p.fee && m.fee-m.dowry <= p.net && arrange(g,a,b);
}

export function pactsDay(g,sim) {
  for (const p of g.player?.pacts || []) {
    const k = g.kingdoms[p.target], h = head(g,k), rule = PACTS[p.kind];
    const name = k?.name || '—';
    if (!valid(g,p,k) || civilPassAtWar(g,p,k) || enemies(g,k,p.kind) || p.until <= g.day) {
      close(g,p);
      announce(g,p,name+' ile ahit sona erdi.', 'The pact with '+name+' ended.');
      continue;
    }
    if (!p.due || g.day < p.due) continue;
    if (!h?.alive || (h.relation || 0) < p.need || (p.pair && !wedding(g,p,k))) {
      close(g,p);
      announce(g,p,name+' elçini geri çevirdi.',name+' turned your envoy away.');
      continue;
    }
    delete p.due;
    p.until = g.day + p.duration;
    if (p.home) {
      const home = realm(g);
      p.previous = {[home.id]:home.truces[k.id], [k.id]:k.truces[home.id]};
      for (const [a,b] of [[home,k],[k,home]]) a.truces[b.id] = Math.max(p.until-1,a.truces[b.id] ?? -1);
    }
    announce(g,p,name+' · '+rule.name[0]+' mühürlendi.',name+' · '+rule.name[1]+' signed.',!!p.home && p.kind !== 'secret');
  }
}
