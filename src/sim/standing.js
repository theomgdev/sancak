// How the world reads you: your name for keeping your word, being a woman under a banner in a world
// that expects a man there, the companions who judge what you do, and the long art of asking a rich lord
// for help. Small, steady pressures rather than walls; each one shows up as a named row somewhere.
import { clamp, RNG, hash, hashStr } from '../core/rng.js';
import { troopCount } from './game.js';
import { perkEffects } from './player.js';

const hero = g => g.heroes[g.player.heroId];
export const honorOf = g => hero(g)?.traits?.honor || 0;

// ---- honour ---------------------------------------------------------------------------------------
// one more open recruit slot for a known word, one fewer for a known liar
export function honorSlot(g) { const h = honorOf(g); return h >= 1 ? 1 : h <= -1 ? -1 : 0; }
// soldiers ask for more from a captain whose pay may not come; a little less from one whose word holds
export function honorWageFactor(g) { const h = honorOf(g); return h < 0 ? 1 + 0.1 * -h : 1 - 0.04 * h; }
// a ruler takes an oath from someone whose oaths are known to break only with a deeper friendship
export function oathTrustNeed(g) { const h = honorOf(g); return h <= -2 ? 30 : h === -1 ? 15 : -5; }

// ---- a woman under a banner -----------------------------------------------------------------------
// The old courts and the walled towns look down on it most; the steppe and the north far less.
export const PREJUDICE = { empire: 1, west: 1, desert: 1, highland: 0.5, forest: 0.5, steppe: 0.25, north: 0.25 };
export function prejudice(g, culture) {
  const h = hero(g); if (!h?.female) return 0;
  const renown = g.clans[g.player.clan]?.renown || 0;
  // a name that is sung loud enough quiets the talk
  return (PREJUDICE[culture] ?? 0.5) * clamp(1 - renown / 1500, 0.3, 1);
}
// lords who look down on her want more before they will bargain
export function lordDoubt(g, lord) { return Math.round(prejudice(g, lord.culture) * 10); }
// road scum see an easier mark
export function banditBoldness(g) { const h = hero(g); return h?.female ? 0.92 : 1; }
// what she has that they do not expect: doors that open to her where they stay shut to a man
export function charmEdge(g, other) {
  const h = hero(g); if (!h?.female) return 0;
  return other?.female ? 6 : 10; // charm and gifts land better, and with women of standing, trust comes easier
}
export function femaleNotableSlot(g, n) { return hero(g)?.female && n.female ? 1 : 0; }

// ---- companions judge -----------------------------------------------------------------------------
// Each deed weighs on their traits: an honest companion hates theft, a merciful one hates cruelty.
const DEED = { theft: { honor: -1 }, robbery: { honor: -1, mercy: -1 }, raid: { mercy: -1, honor: -1 }, desert: { honor: -1 }, mercy: { mercy: 1 }, fairdeal: { honor: 1 }, company: { honor: -1 }, lure: { honor: -1 } };
export function companionsReact(g, deed) {
  const w = DEED[deed]; if (!w) return [];
  const out = [];
  for (const id of g.player.companions || []) {
    const c = g.heroes[id]; if (!c?.alive || !c.wanderer) continue; // kin and spouse stand by you whatever you do
    let d = 0; for (const [t, sign] of Object.entries(w)) d += (c.traits?.[t] || 0) * sign * 3;
    if (!d) continue;
    c.relation = clamp((c.relation || 0) + d, -100, 100);
    if (c.relation > 0) c.warned = null;
    // one clear warning first; only a companion already warned walks away
    const leaves = c.warned != null && c.relation <= -40, warn = !leaves && c.warned == null && c.relation <= -25;
    if (warn) c.warned = g.day;
    out.push({ c, d, leaves, warn });
  }
  return out;
}
// a companion who has had enough walks away
export function companionLeaves(g, c) {
  g.player.companions = g.player.companions.filter(id => id !== c.id);
  const clan = g.clans[g.player.clan]; if (clan) clan.members = clan.members.filter(id => id !== c.id);
  c.companionOf = null; c.clan = null; c.party = null; c.isLord = false;
}
// women among your companions: the men behave better, though some old soldiers mutter
export function femaleCompanionMorale(g) {
  const fem = (g.player.companions || []).map(id => g.heroes[id]).filter(c => c?.alive && c.female);
  if (!fem.length) return 0;
  const p = g.parties[g.player.partyId];
  const old = p ? p.troops.filter(t => (t.tier || 1) >= 3).reduce((a, t) => a + t.count, 0) / Math.max(1, troopCount(p)) : 0;
  return Math.round(fem.length * 2 - old * 3);
}

// ---- asking a rich lord for help -------------------------------------------------------------------
// Three turns of talk. Each turn you choose how to press: his pride, his purse, his honour, his fear.
// What works depends on who he is. Asking costs a little goodwill whatever happens.
export const APPEALS = [
  { id: 'honor', label: 'Sözüne ve onuruna seslen', trait: 'honor', skill: 'charm' },
  { id: 'valor', label: 'Zaferin şanından söz et', trait: 'valor', skill: 'leadership' },
  { id: 'greed', label: 'Sonra kat kat geri ödeyeceğini söyle', trait: 'calculating', skill: 'trade' },
  { id: 'flatter', label: 'Cömertliğini öv', trait: 'generosity', skill: 'charm' },
];
export function canPetition(g, lord) {
  const clan = g.clans[lord.clan]; if (!clan) return { ok: false, why: 'Bir hanedanı yok.' };
  const last = (g.player.petitions ||= {})[lord.id] ?? -99;
  if (g.day - last < 30) return { ok: false, why: '“Daha geçen ay istedin.”' };
  if ((lord.relation || 0) < 0) return { ok: false, why: '“Sana bir şey borçlu değilim.”' };
  if ((clan.gold || 0) < 3000) return { ok: false, why: '“Hazinem senin sandığın kadar dolu değil.”' };
  return { ok: true };
}
export function petitionTurn(g, lord, appealId, turn) {
  const a = APPEALS.find(x => x.id === appealId);
  const me = hero(g);
  const rng = new RNG(hash(g.day, hashStr(lord.id), turn * 13 + appealId.length));
  const fit = (lord.traits?.[a.trait] || 0) * 14;              // a proud man hears pride
  const sk = (me.skills?.[a.skill] || 0) / 6;
  const rel = (lord.relation || 0) / 3;
  const doubt = lordDoubt(g, lord), edge = a.skill === 'charm' ? charmEdge(g, lord) : 0;
  const lie = appealId === 'greed' && honorOf(g) < 0 ? 10 : 0;  // a known liar's promises sound thin
  const pers = (perkEffects(g).persuasion || 0) * 100;
  const score = 35 + fit + sk + rel + edge + pers - doubt - lie + rng.int(-15, 15);
  return { win: score >= 50, score: Math.round(score) };
}
export function petitionResult(g, lord, wins, want) {
  (g.player.petitions ||= {})[lord.id] = g.day;
  const clan = g.clans[lord.clan];
  lord.relation = clamp((lord.relation || 0) - (wins >= 2 ? 3 : 8), -100, 100);
  if (wins < 2) return { ok: false };
  const share = wins === 3 ? 0.08 : 0.04;
  if (want === 'gold') {
    const gold = Math.round(clamp((clan.gold || 0) * share, 150, 3000));
    clan.gold -= gold; g.player.gold += gold;
    return { ok: true, gold };
  }
  const lp = g.parties[lord.party]; if (!lp) return { ok: false, none: true };
  const give = Math.max(3, Math.round(troopCount(lp) * share * 2));
  const out = []; let left = give;
  for (const t of [...lp.troops].sort((x, y) => y.count - x.count)) {
    if (left <= 0) break; const k = Math.min(left, t.count - t.wounded - 1); if (k <= 0) continue;
    t.count -= k; left -= k; out.push([t.id, k]);
  }
  return { ok: true, troops: out };
}

// Two companions who see the world differently: the trait they clash over and who stands where.
export const RIFTS = { // [what the one high in the trait says, what the one low in it answers]
  mercy: ['Senin acımasızlığın bu bölüğe kara leke sürüyor.', 'Senin yumuşak kalbin askeri şımartıyor.'],
  honor: ['Senin kurnazlığın bir gün hepimizi darağacına götürecek.', 'Sözüne bu kadar bağlı kalmak bölüğü aç bırakıyor.'],
  valor: ['Senin temkinin korkaklıktan farksız.', 'Her kavgaya atılmak adam harcamaktır.'],
  calculating: ['Düşünmeden davranmak aptallıktır.', 'Her şeyi hesaplamak yüreksizliktir.'],
};
export function rivalPair(comps) {
  for (const t of Object.keys(RIFTS)) for (const a of comps) for (const b of comps) {
    if (a !== b && (a.traits?.[t] || 0) >= 1 && (b.traits?.[t] || 0) <= -1) return { a, b, t };
  }
  return null;
}
