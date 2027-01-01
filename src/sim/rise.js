// A named soldier is part of a stack, never an extra man. The same hero and
// portrait follow him into command and, eventually, his own landed household.
import { calendarDay, historyDay } from './calendar.js';
import { RNG, hash, hashStr } from '../core/rng.js';
import { locale } from '../i18n/index.js';
import { CULTURES } from '../data/cultures.js';
import { TROOPS } from '../data/troops.js';
import { SKILL_IDS, xpForLevel } from '../data/skills.js';
import { makeGenes } from '../gfx/portrait.js';
import { makeBanner, bannerColors } from '../gfx/heraldry.js';
import { addTroops, removeTroops, healthyCount, DAYS_PER_YEAR } from './game.js';
import { playerParty, playerClan, recomputePower } from './player.js';
import { releaseGovernor } from './fief.js';
import { veteranTitle } from './veterans.js';
import { recordDeed, freeParty as free } from './annals.js';

export const RISE = {
  battles: 8, companion: 800, days: 7, party: 16, commission: 2000,
  service: 14, endowment: 4000, influence: 60, purse: 1000,
};
const say = (tr, en) => locale().startsWith('en') ? en : tr;
const denied = (tr, en) => ({ ok: false, why: say(tr, en) });
const mine = (g, h) => h?.alive && h.clan === g.player.clan && h.id !== g.player.heroId &&
  h.companionOf === h.clan && playerClan(g).members.includes(h.id);
export const riseHeroes = g => (g.player.riseHeroes || []).map(id => g.heroes[id]).filter(h => h?.rise);
const commander = (g, h) => {
  if (!h) return null;
  const p = g.parties[h.party];
  return p?.kind === 'lord' && p.leader === h.id && p.clan === h.clan ? p : null;
};
const lacking = (g, price) => denied(`Kesende ${price - g.player.gold} altın eksik.`, `You need ${price - g.player.gold} more gold.`);
const away = () => denied('Bölüğünün başında olmalısın.', 'You must lead your own company.');

export function veteranFace(g, v) {
  const seed = hash(g.seed, hashStr(v.id), hashStr(v.name));
  const culture = [v.culture, TROOPS[v.troop]?.culture, playerClan(g).culture].find(c => CULTURES[c]) || 'steppe';
  const genes = makeGenes(new RNG(seed), { culture, female: false });
  if (v.scar === 'eye' || v.scar === 'face') {
    genes.scar = { k: v.scar === 'eye' ? 'eye' : 'cheek', s: seed % 2 ? 1 : -1, a: .4, l: .8 };
    // Saves normally reconstruct generated faces from _s. Keep this acquired scar.
    delete genes._s;
  }
  const age = 21 + seed % 13 + Math.floor(Math.max(0, calendarDay(g) - historyDay(g, v.since || 0)) / DAYS_PER_YEAR);
  return { genes, age, culture };
}

export function veteranInfo(g, id) {
  const rows = g.player.veterans || [], v = rows.find(v => v.id === id);
  if (!free(g)) return away();
  const stack = v && playerParty(g).troops.find(t => t.id === v.troop);
  if (!stack || !TROOPS[v.troop] || stack.count < rows.filter(x => x.troop === v.troop).length)
    return denied('Kıdemli artık saflarda değil.', 'The veteran is no longer in the ranks.');
  if (stack.count <= (stack.wounded || 0)) return denied('Önce yaraları iyileşsin.', 'Let his wounds heal first.');
  if (!(v.battles >= RISE.battles)) return denied(`${RISE.battles - v.battles} savaş daha görmeli.`, `Needs ${RISE.battles - v.battles} more battles.`);
  const limit = 1 + playerClan(g).tier;
  if (riseHeroes(g).filter(h => mine(g, h)).length >= limit)
    return denied(`Hanedanın en çok ${limit} gazi yetiştirebilir. Katmanını yükselt.`, `Your clan can sponsor ${limit} veterans. Raise its tier.`);
  if (g.player.gold < RISE.companion) return lacking(g, RISE.companion);
  return { ok: true, v, stack };
}

function withdraw(p, t, n) {
  const xp = Math.floor((t.xp || 0) * n / t.count);
  t.xp = (t.xp || 0) - xp;
  removeTroops(p, t.id, n);
  return xp;
}

export function elevateVeteran(g, id) {
  const info = veteranInfo(g, id);
  if (!info.ok) return info;
  const { v, stack } = info, c = playerClan(g), p = playerParty(g), tr = TROOPS[v.troop];
  const { genes, culture, age } = veteranFace(g, v);
  const h = g.makeHero(new RNG(hash(g.seed, hashStr(id))), { culture, female: false, age, clan: c.id });
  h.name = veteranTitle(v); h.genes = genes; h.joinedDay = g.day;
  h.rise = { veteran: { ...v }, rank: 'companion', joined: g.day, service: 0 };
  h.party = p.id; h.companionOf = c.id; h.relation = 15;
  const specialty = ({ harc: 'bow', arc: 'bow', xbow: 'crossbow', cav: 'riding', hcav: 'riding',
    spear: 'polearm', skirm: 'throwing' })[tr.cls] || 'oneHanded';
  h.level = 5 + tr.tier; h.equip = {}; h.xp = 0; h.perks = [];
  for (const k of SKILL_IDS) h.skills[k] = Math.min(h.skills[k], 45);
  h.skills[specialty] = 44 + tr.tier * 8 + Math.min(14, v.battles);
  h.skills.leadership = 30 + Math.min(30, v.battles);
  h.skillXp = Object.fromEntries(SKILL_IDS.map(k => [k, xpForLevel(h.skills[k])]));
  h.focus = Object.fromEntries(SKILL_IDS.map(k => [k, k === specialty ? 3 : k === 'leadership' ? 2 : 0]));
  recomputePower(g, h);
  withdraw(p, stack, 1);
  g.player.veterans.splice(g.player.veterans.indexOf(v), 1);
  g.player.gold -= RISE.companion;
  c.members.push(h.id); g.player.companions.push(h.id); (g.player.riseHeroes ||= []).push(h.id);
  recordDeed(g, `${v.home} doğumlu ${h.name}, ${v.battles} savaşın ardından yoldaşlık yemini etti.`,
    `${h.name} of ${v.home} swore the companion's oath after ${v.battles} battles.`, h.id);
  return { ok: true, h };
}

// Lowest tiers first. Never conscript a named veteran or a wounded soldier.
function muster(g) {
  let left = RISE.party;
  const stacks = [];
  const troops = playerParty(g).troops.filter(t => TROOPS[t.id]).sort((a, b) => TROOPS[a.id].tier - TROOPS[b.id].tier);
  for (const t of troops) {
    const named = (g.player.veterans || []).filter(v => v.troop === t.id).length;
    const n = Math.min(left, t.count - (t.wounded || 0) - named);
    if (n > 0) { stacks.push({ t, n }); left -= n; }
    if (!left) break;
  }
  return left ? null : stacks;
}

export function commandInfo(g, id) {
  const h = g.heroes[id], c = playerClan(g);
  if (!free(g)) return away();
  if (!mine(g, h) || h.rise?.rank !== 'companion' || !g.player.companions.includes(id) ||
      h.party !== g.player.partyId || h.governorOf || h.caravan || h.prisonerOf || h.hp < 50)
    return denied('Sağlıklı olup bölüğünde bulunmalı.', 'He must be healthy and in your company.');
  const days = g.day - h.rise.joined;
  if (days < RISE.days) return denied(`Yemininden sonra ${RISE.days - days} gün daha geçmeli.`, `Wait ${RISE.days - days} more days after his oath.`);
  if (h.relation < 0) return denied('Önce aranı düzelt.', 'Mend your relationship first.');
  if (!g.kingdoms[c.kingdom]?.alive || c.mercenary || g.player.mercenaryOf)
    return denied('Bir hükümdar ya da vasal olmalısın.', 'Become a ruler or a vassal.');
  if (riseHeroes(g).filter(x => mine(g, x) && x.rise.rank === 'commander').length >= 2)
    return denied('İki kumandanın zaten seferde.', 'Two commanders are already in the field.');
  const stacks = muster(g);
  if (!stacks || healthyCount(playerParty(g)) <= RISE.party)
    return denied(`${RISE.party} sağlıklı adsız asker ayırıp yanında en az bir sağlam er bırak.`, `Spare ${RISE.party} healthy unnamed soldiers and keep one fit soldier with you.`);
  if (g.player.gold < RISE.commission) return lacking(g, RISE.commission);
  return { ok: true, h, stacks };
}

export function giveCommand(g, id) {
  const info = commandInfo(g, id);
  if (!info.ok) return info;
  const { h, stacks } = info, c = playerClan(g), p = playerParty(g);
  const q = g.makeParty('lord', p.x, p.y, { clan: c.id, kingdom: c.kingdom, leader: id });
  for (const { t, n } of stacks) addTroops(q, t.id, n, 0, withdraw(p, t, n));
  g.player.gold -= RISE.commission;
  c.gold = (c.gold || 0) + RISE.commission;
  g.player.companions = g.player.companions.filter(i => i !== id);
  for (const [role, who] of Object.entries(g.player.roles || {})) if (who === id) g.player.roles[role] = null;
  h.party = q.id; h.location = null;
  Object.assign(h.rise, { rank: 'commander', commissioned: g.day, lastDuty: g.day });
  recordDeed(g, `${h.name} ilk buyruğunu verdi. ${RISE.party} er sancağının altına girdi.`,
    `${h.name} took command of ${RISE.party} soldiers.`, id);
  return { ok: true, h, party: q };
}

export function fundCommand(g) {
  if (!free(g) || g.player.gold < RISE.purse || !riseHeroes(g).some(h => mine(g, h) && commander(g, h))) return false;
  g.player.gold -= RISE.purse;
  playerClan(g).gold += RISE.purse;
  return true;
}

const lands = g => playerClan(g).fiefs.map(fid => g.settlements[fid])
  .filter(s => s?.owner === g.player.clan && ['town','castle'].includes(s.kind));
export function grantFiefs(g) {
  const all = lands(g);
  return all.length < 2 ? [] : all.filter(s => !s.siege && !s.revolt &&
    (s.villages || []).every(id => g.settlements[id]?.owner === g.player.clan));
}

export function grantInfo(g, id, fid) {
  const h = g.heroes[id], c = playerClan(g), k = g.kingdoms[c.kingdom];
  if (!free(g)) return away();
  const p = commander(g, h);
  if (!mine(g, h) || h.rise?.rank !== 'commander' || !p || h.prisonerOf || p.besieging || p.army ||
      Object.values(g.parties).some(q => q.army === p.id))
    return denied('Kumandan hür ve ordudan ayrı olmalı.', 'The commander must be free and outside a host or siege.');
  if (p.unpaid || !healthyCount(p))
    return denied('Önce bölüğün ücretini ve sağlığını gözet.', 'The company must be paid and have fit soldiers.');
  if (h.rise.service < RISE.service) return denied(`${RISE.service - h.rise.service} gün daha birliğine kumanda etmeli.`, `Needs ${RISE.service - h.rise.service} more days in command.`);
  if (!k?.alive || k.ruler !== c.id || p.kingdom !== k.id) return denied('Beratı yalnız hükümdar verir.', 'Only the ruler may grant a fief.');
  const s = grantFiefs(g).find(s => s.id === fid);
  if (!s) return denied('Bir mülkünü elinde tut. Kuşatma ve isyan olmayan bir şehir ya da kale seç.', 'Keep one holding and choose another town or castle free of siege and revolt.');
  if (!(c.influence >= RISE.influence)) return denied(`${RISE.influence} nüfuz gerekli.`, `Requires ${RISE.influence} influence.`);
  if (g.player.gold < RISE.endowment) return lacking(g, RISE.endowment);
  return { ok: true, h, k, p, s };
}

export function grantBeylik(g, id, fid) {
  const info = grantInfo(g, id, fid);
  if (!info.ok) return info;
  const { h, k, p, s } = info, c = playerClan(g);
  const banner = makeBanner(new RNG(hash(g.seed, hashStr(id), 811)), { culture: h.culture });
  const clan = { id: g.uid('c'), name: h.rise.veteran.name + ' Oğulları', culture: h.culture, kingdom: k.id,
    banner, color: bannerColors(banner).primary, tier: 2, renown: 180, gold: RISE.endowment,
    influence: 0, members: [id], leader: id, fiefs: [] };
  g.player.gold -= RISE.endowment; c.influence -= RISE.influence;
  c.members = c.members.filter(i => i !== id);
  g.clans[clan.id] = clan; k.clans.push(clan.id);
  h.companionOf = null; h.clan = clan.id; h.relation = Math.min(100, h.relation + 15);
  Object.assign(h.rise, { rank: 'bey', granted: g.day, fief: s.id });
  p.clan = clan.id; p.home = s.id;
  if (s.governor) releaseGovernor(g, s);
  g.setOwner(s, clan);
  recordDeed(g, `${h.name} beylik beratı aldı. ${s.name} ve köyleri yeni hanedana geçti.`,
    `${h.name} became a bey. His new clan took possession of ${s.name} and its villages.`, id);
  return { ok: true, h, clan };
}

export function riseDaily(g) {
  if (!g.player?.riseHeroes?.length) return;
  const c = playerClan(g);
  for (const h of riseHeroes(g)) {
    if (h.rise.rank !== 'commander' || !mine(g, h) || h.prisonerOf) continue;
    const p = commander(g, h);
    if (!p) {
      if (h.party && g.parties[h.party]) continue;
      h.party = g.player.partyId; h.location = null; h.rise.rank = 'companion';
      if (!g.player.companions.includes(h.id)) g.player.companions.push(h.id);
      g.notify(say(`${h.name} birliğini yitirdi, bölüğüne döndü.`, `${h.name} lost his command and returned to your company.`), 'info');
      continue;
    }
    if (p.kingdom !== c.kingdom) {
      // Release the old realm's parties before changing allegiance. Otherwise
      // they keep marching behind a foreign commander, even during a siege.
      for (const q of Object.values(g.parties)) if (q.army === p.id) {
        q.army = q.follow = q.target = q.path = q.besieging = null;
        q.mode = 'idle';
      }
      if (p.army === g.player.partyId) g.player.army = (g.player.army || []).filter(id => id !== p.id);
      p.kingdom = c.kingdom; p.army = p.follow = p.target = p.path = null; p.mode = 'idle';
      const s = g.settlements[p.besieging];
      if (s?.siege?.by === p.id) s.siege = null;
      p.besieging = null;
    }
    if (h.rise.lastDuty !== g.day) {
      if (g.kingdoms[c.kingdom]?.alive && !c.mercenary && !g.player.mercenaryOf && healthyCount(p) > 0 && !p.unpaid)
        h.rise.service = (h.rise.service || 0) + 1;
      h.rise.lastDuty = g.day;
    }
  }
}
