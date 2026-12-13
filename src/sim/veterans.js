// Named veterans: once your company has seen a few fights, the men who keep coming back get a name, a
// home and a nickname. They stand on their own row, follow their stack through promotions, lift the
// company's spirits, and may carry a lasting wound. When one falls, the company feels it.
import { t as Tt } from '../i18n/index.js';
import { makeName, makePlaceName, CULTURE_IDS } from '../data/cultures.js';
import { TROOPS } from '../data/troops.js';

export const MAX_VETERANS = 12;
export const SCARS = {
  limp: { name: 'Topal', desc: 'Bir okun izi dizinde kaldı. Yürüyüşte geride kalıyor, ama yerinden kımıldamaz.' },
  eye: { name: 'Tek göz', desc: 'Bir kılıç yüzünü yardı. Uzağı seçemiyor; yakında kimse ondan iyi dövüşmüyor.' },
  hand: { name: 'Eksik parmak', desc: 'İki parmağını bir kalkan kenarında bıraktı. Silahı sıkı tutamıyor.' },
  face: { name: 'Yüzü yarık', desc: 'Yüzündeki iz çocukları korkutuyor; kendisi buna gülüyor.' },
};
const NICKS = ['Demir', 'Sakallı', 'Uzun', 'Kara', 'Sessiz', 'Deli', 'Hızlı', 'Kör Talih', 'Çolak', 'Ayı', 'Kurt', 'Şahin', 'Kel', 'Yaşlı', 'Ozan', 'Kumarbaz', 'Dua Eden', 'Aşçı'];
// only proper soldiers earn a name; bandits, militia and peasants rarely live long enough in your ranks
const eligible = id => (TROOPS[id]?.tier || 0) >= 2;

export function veteransOf(g) { return (g.player.veterans ||= []); }

// Called after each battle the player fought in. pre: {troopId: count before}, cas: {troopId: {killed, wounded}}.
// Returns news lines (fallen, scarred, named) for the aftermath screen.
export function veteransAfterBattle(g, rng, { pre, cas, won, medicine = 0, battles = 0 }) {
  const vs = veteransOf(g), out = [];
  for (const v of vs.slice()) {
    const n = pre[v.troop] || 0, c = cas[v.troop] || {};
    if (!n) continue;
    v.battles++;
    // a veteran is harder to kill than a recruit: half the stack's odds
    const pDie = Math.min(0.9, (c.killed || 0) / n) * 0.5, pHurt = Math.min(0.9, (c.wounded || 0) / n);
    if (rng.next() < pDie) { vs.splice(vs.indexOf(v), 1); v.fell = g.day; out.push({ kind: 'fell', v }); continue; }
    if (rng.next() < pHurt) {
      v.wounds = (v.wounds || 0) + 1;
      if (!v.scar && rng.next() < 0.12 * (1 - Math.min(0.7, medicine / 300))) { v.scar = rng.pick(Object.keys(SCARS)); out.push({ kind: 'scar', v }); }
    }
    if (won) v.kills = (v.kills || 0) + rng.int(0, 2);
  }
  // after a handful of fights the company starts telling its own stories
  if (battles >= 5 && vs.length < MAX_VETERANS && rng.next() < (won ? 0.45 : 0.2)) {
    const pool = Object.entries(pre).filter(([id, k]) => eligible(id) && k - ((cas[id]?.killed) || 0) > vs.filter(v => v.troop === id).length);
    if (pool.length) {
      const [id] = rng.pick(pool);
      const culture = TROOPS[id].culture && CULTURE_IDS.includes(TROOPS[id].culture) ? TROOPS[id].culture : rng.pick(CULTURE_IDS);
      const v = { id: 'vet' + g.day + '_' + vs.length + '_' + rng.int(0, 999), name: makeName(rng, culture, false), nick: rng.pick(NICKS), home: makePlaceName(rng, culture), troop: id, battles: 5, kills: rng.int(2, 9), since: g.day };
      vs.push(v); out.push({ kind: 'named', v });
    }
  }
  return out;
}

// Keep each veteran in step with his stack: follow a promotion, leave with a discharge.
export function syncVeterans(g, party) {
  const vs = veteransOf(g);
  const have = id => party.troops.find(t => t.id === id && t.count > 0);
  for (const v of vs.slice()) {
    if (have(v.troop) && party.troops.find(t => t.id === v.troop).count >= vs.filter(x => x.troop === v.troop).length) continue;
    const up = (TROOPS[v.troop]?.upgrades || []).find(id => have(id));
    if (up) { v.troop = up; v.promoted = (v.promoted || 0) + 1; continue; }
    vs.splice(vs.indexOf(v), 1);
  }
}

// Morale: each named man is worth a point; a scarred one half that, up to six.
export function veteranMorale(g) {
  let m = 0; for (const v of veteransOf(g)) m += v.scar ? 0.5 : 1;
  const grief = (g.player.vetGriefUntil || 0) > g.day ? -4 : 0;
  return Math.min(6, Math.round(m)) + grief;
}
export function veteranTitle(v) { return `${v.nick} ${v.name}`; }
export function veteranTip(v) {
  const t = TROOPS[v.troop];
  return `${v.home} doğumlu ${t?.name || 'asker'}. ${v.battles} savaş gördü${v.kills ? Tt(', {p1} düşman devirdi', { p1: v.kills }) : ''}${v.promoted ? `, ${v.promoted} kez terfi etti` : ''}.${v.scar ? ` ${SCARS[v.scar].name}: ${SCARS[v.scar].desc}` : ''}`;
}
