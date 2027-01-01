import { t as Tt, LANG } from '../i18n/index.js';
import { xpForLevel } from '../data/skills.js';
import { freeParty, recordDeed } from './annals.js';
import { addTroops } from './game.js';
import { playerClan, playerHero, changeRelation, addRenown, heirsOf } from './player.js';

import { addMonths } from './calendar.js';

export function familyMoment(g, kind, a, b, child) {
  const p = g.player;
  if (!p || (kind !== 'wedding' && a.id !== p.heroId && b?.id !== p.heroId)) return;
  if (kind === 'wedding') recordDeed(g, a.name+' ile '+b.name+' evlendi.',a.name+' and '+b.name+' married.',p.heroId,'family');
  if (kind === 'birth') recordDeed(g, child.name+' dünyaya geldi.',child.name+' was born.',p.heroId,'family');
  (p.familyMoments ??= []).push({kind, day:g.day, a:a.id, b:b?.id, child:child?.id});
}

export function pregnancyDay(g, mother) {
  const left = mother.pregnantUntil - g.day;
  if (left <= 0) return;
  const due = mother.pregnantUntil;
  const start = mother.conceived ?? addMonths(g,due,-9);
  const near = mother.shortTerm ? due-7 : addMonths(g,start,8);
  const news = mother.shortTerm ? due-49 : addMonths(g,start,2);
  const stage = g.day >= near ? 2 : g.day >= news ? 1 : 0;
  if (stage <= (mother.pregnancyStage || 0)) return;
  mother.pregnancyStage = stage;
  familyMoment(g, stage === 1 ? 'expecting' : 'near', mother, g.heroes[mother.childFather || mother.spouse]);
}

export const SCHOOLS = {
  court: { name: 'Divan kalemi', skills: ['steward', 'charm'] },
  caravan: { name: 'Kervan yolu', skills: ['trade', 'scouting'] },
  saddle: { name: 'At meydanı', skills: ['riding', 'leadership'] },
  hospice: { name: 'Darüşşifa', skills: ['medicine', 'engineering'] },
};
const member = (g, h) => h?.alive && h.clan === g.player.clan && g.heroes[h.id] === h &&
  playerClan(g).members.includes(h.id) && !h.prisonerOf && (!h.companionOf || h.spouse || h.isLord);

export function eligibleMatch(g, h) {
  return member(g, h) && !h.spouse && g.age(h) >= 18 && !h.companionOf;
}

function lineage(g, h) {
  const ids = new Set([h.id]);
  for (const id of [h.father, h.mother]) if (id) {
    ids.add(id);
    for (const ancestor of [g.heroes[id]?.father, g.heroes[id]?.mother]) if (ancestor) ids.add(ancestor);
  }
  return ids;
}

export function mayWed(g, a, b) {
  if (!eligibleMatch(g, a) || !b?.alive || g.heroes[b.id] !== b || b.spouse || b.prisonerOf ||
      !!a.female === !!b.female || g.age(b) < 18 || b.clan === a.clan || !g.clans[b.clan]) return false;
  const c = g.clans[b.clan];
  if (!freeParty(g) || !c.members.includes(b.id) || b.governorOf || b.caravan || b.companionOf) return false;
  // A direct proposal must leave a living household behind, just like an arranged match.
  if (c.leader === b.id && !c.members.some(id => id !== b.id && g.heroes[id]?.alive && g.heroes[id].clan === c.id)) return false;
  if (b.party) {
    const p = g.parties[b.party], home = g.settlements[p?.home];
    if (!p || p.kind !== 'lord' || p.leader !== b.id || p.army || p.besieging || p.target?.type === 'party' ||
        p.prisoners?.some(t => t.count > 0) || p.heroPrisoners?.some(id => g.heroes[id]?.prisonerOf === p.id) ||
        home?.owner !== c.id || !home.garrison || Object.values(g.parties).some(q => q.army === p.id)) return false;
  }
  const kin = lineage(g, a);
  return ![...lineage(g, b)].some(id => kin.has(id));
}

// The bride's or groom's family contributes a chest out of its treasury.
// Recompute terms on acceptance. A suitor cannot take a clan, post or army away.
export function matchTerms(g, a, b) {
  if (!mayWed(g, a, b) || Math.abs(g.age(a) - g.age(b)) > 18) return null;
  const c = g.clans[b.clan], head = g.heroes[c.leader], mine = playerClan(g);
  if (!head?.alive || head === b || !g.kingdoms[c.kingdom]?.alive || g.atWar(c.kingdom, mine.kingdom) ||
      g.player.hostileKingdoms?.includes(c.kingdom) || g.player.rebelFrom === c.kingdom ||
      head.relation < -5 || b.relation < -5 || c.tier > mine.tier + 2) return null;
  const fee = Math.round(900 + c.tier * 450 - Math.min(400, (head.relation || 0) * 5 + mine.renown * .12));
  const dowry = Math.max(0, Math.floor(Math.min(fee * .4, (c.gold || 0) * .09, 120 + c.tier * 70 + (b.relation || 0) * 2)));
  return { fee, dowry, head, c };
}

export function suitors(g, a) {
  if (!eligibleMatch(g, a) || !freeParty(g)) return [];
  const pp = g.parties[g.player.partyId];
  return Object.values(g.heroes).filter(h => !h.spouse && !!a.female !== !!h.female)
    .map(h => ({ h, terms: matchTerms(g, a, h) })).filter(x => x.terms)
    .map(x => {
      const k = g.kingdoms[x.terms.c.kingdom];
      const d = Math.hypot(k.x - pp.x, k.y - pp.y);
      return { ...x, rank: d / 150 + Math.abs(g.age(x.h) - g.age(a)) - (x.terms.head.relation || 0) * 0.2 };
    }).sort((a, b) => a.rank - b.rank).slice(0, 6);
}

export function arrange(g, a, b) {
  const offer = matchTerms(g, a, b);
  if (!offer || g.player.gold < offer.fee) return false;
  const { fee, dowry, c } = offer;
  g.player.gold -= fee - dowry;
  c.gold += fee - dowry;
  marry(g, a, b);
  g.chronicle(Tt('{name} için {fee} altın başlık verildi. Çeyiz sandığından {dowry} altın çıktı.', { name: b.name, fee, dowry }));
  return true;
}

export function marry(g, me, h) {
  const oc = g.clans[h.clan];
  if (oc) {
    oc.members = oc.members.filter(m => m !== h.id);
    if (oc.leader === h.id) {
      const alive = oc.members.map(id => g.heroes[id]).filter(x => x && x.alive);
      const heir = alive.find(x => g.age(x) >= 18) || alive[0] || null;
      oc.leader = heir ? heir.id : null;
    }
  }
  h.clan = g.player.clan; playerClan(g).members.push(h.id); me.spouse = h.id; h.spouse = me.id;
  if (h.party) {
    const p = g.parties[h.party], home = g.settlements[p?.home];
    if (p && p.leader === h.id) {
      if (home?.owner === oc?.id && home?.garrison) {
        for (const t of p.troops) addTroops({ troops: home.garrison }, t.id, t.count, t.wounded || 0, t.xp);
        oc.gold += p.gold || 0;
      }
      g.removeParty(p);
    }
    h.party = null;
  }
  h.location = null; h.relation = Math.max(60, h.relation || 0);
  if (me.id === g.player.heroId) {
    h.companionOf = g.player.clan; g.player.companions.push(h.id); h.party = g.player.partyId;
  }
  if (oc && oc.leader) { const head = g.heroes[oc.leader]; if (head) changeRelation(g, head, 15); }
  g.chronicle(Tt('{p1} ile {p2} evlendi. Düğün şenlikleri günlerce sürdü.', { p1: me.name, p2: h.name }));
  familyMoment(g, 'wedding', me, h);
  addRenown(g, me.isPlayer ? 20 : 5);
}

export function designate(g, h) {
  if (!heirsOf(g).some(x => x.h === h)) return false;
  g.player.successor = h.id;
  return true;
}

export function canStudy(g, h) {
  return member(g, h) && h !== playerHero(g) && !h.education && g.age(h) >= 6 &&
    (g.age(h) < 16 || (g.player.successor === h.id && (h.lessons || 0) < 4));
}

export function teach(g, h, school) {
  if (!canStudy(g, h) || !Object.hasOwn(SCHOOLS, school) || g.player.gold < 120) return false;
  g.player.gold -= 120;
  h.education = { school, started: g.day, next: addMonths(g,g.day,3), left: 4 };
  return true;
}

// Announce the decision when it opens, without a modal or a yearly reminder.
function milestone(g,h) {
  if (!h?.alive || h.isPlayer || h.companionOf || h.prisonerOf) return;
  const age = g.age(h);
  if (h.milestoneAge === age) return;
  const en = LANG === 'en';
  let note;
  if (age === 6 && canStudy(g,h)) note = en ? 'You can now hire a tutor.' : 'Artık bir usta tutabilirsin.';
  if (age === 16 && heirsOf(g).some(x=>x.h===h)) note = en ? 'You can now name an heir.' : 'Artık veliaht ilan edebilirsin.';
  if (age === 18 && eligibleMatch(g,h)) note = en ? 'You can now arrange a marriage.' : 'Artık görücü gönderebilirsin.';
  if (!note) return;
  h.milestoneAge = age;
  g.notify(en ? `${h.name} turned ${age}. ${note}` : `${h.name} ${age} yaşına bastı. ${note}`, 'family', { type:'hero', id:h.id });
}

export function educationDay(g) {
  const c = playerClan(g);
  if (!c) return;
  for (const id of c.members) {
    const h = g.heroes[id], ed = h?.education;
    milestone(g,h);
    if (!ed || !h.alive || ed.next > g.day || h.isPlayer) continue;
    // Existing courses from the 84-day calendar finish as promised. New
    // courses anchor all quarters to enrolment so February cannot move
    // the final lesson before the birthday. Late lessons never stack up.
    if (ed.started == null && ed.next <= g.calendarCutover + 21) ed.shortTerm = true;
    if (ed.started != null) ed.delay = (ed.delay || 0) + g.day - ed.next + (h.prisonerOf ? 1 : 0);
    if (h.prisonerOf) { ed.next = g.day + 1; continue; }
    const course = SCHOOLS[ed.school];
    if (!Object.hasOwn(SCHOOLS, ed.school)) { delete h.education; continue; }
    for (const skill of course.skills) {
      const old = h.skills[skill] || 0;
      h.skills[skill] = Math.max(old, Math.min(90, old + 3));
      if (h.skillXp && h.skills[skill] > old) {
        const progress = Math.max(0, (h.skillXp[skill] || 0) - xpForLevel(old));
        h.skillXp[skill] = xpForLevel(h.skills[skill]) + progress;
      }
    }
    if (--ed.left === 0) {
      h.lessons = (h.lessons || 0) + 1;
      delete h.education;
      g.notify(Tt('{name} bir yıllık tahsilini tamamladı.', { name: h.name }), 'family', { type: 'hero', id });
    } else if (ed.started != null) ed.next = addMonths(g,ed.started,3*(5-ed.left)) + ed.delay;
    else ed.next = ed.shortTerm ? g.day+21 : addMonths(g,g.day,3);
  }
}
