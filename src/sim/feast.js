// Your own hall: a feast for the lords (they come by how they feel about you; at the table there is
// a match to talk about, a drunk guest's secret, a pledge, or a quarrel to settle) and the divan,
// where your town's people bring their troubles and you judge. Feasts are costly and every three weeks;
// the divan is a few short cases, once a week.
import { LANG, t as Tt } from '../i18n/index.js';
import { RNG, hash, hashStr, clamp } from '../core/rng.js';
import { recruitsFor } from '../data/troops.js';
import { addTroops } from './game.js';
import { remember } from './memory.js';

export const FEAST_GAP = 21, DIVAN_GAP = 7, MAX_GUESTS = 8, FEAST_REACH = 900;
const roll = (g, key, salt = 0) => new RNG(hash(g.day, hashStr(key), salt));
export const isHall = (g, s) => !!s && (s.kind === 'town' || s.kind === 'castle') && s.owner === g.player.clan;
export const feastCost = g => 1500 + (g.clans[g.player.clan]?.tier || 0) * 400;
function heroXY(g, h) {
  const p = h.party && g.parties[h.party]; if (p) return p;
  return g.settlements[h.location] || null;
}
export function invitees(g, s) {
  const pk = g.playerKingdomId?.();
  return Object.values(g.heroes).filter(h => {
    if (!h.alive || h.isPlayer || h.prisonerOf || !h.clan || h.clan === g.player.clan || g.age(h) < 18) return false;
    const c = g.clans[h.clan]; if (!c || c.isBandit || c.leader !== h.id && !h.party) return false;
    if ((h.relation || 0) < -10) return false;
    const k = g.kingdomOfClan(h.clan); if (k && pk && k.id !== pk && g.atWar(pk, k.id)) return false;
    const at = heroXY(g, h); return at && Math.hypot(at.x - s.x, at.y - s.y) < FEAST_REACH;
  }).sort((a, b) => (b.relation || 0) - (a.relation || 0)).slice(0, MAX_GUESTS);
}
export function comeChance(g, h) {
  const pk = g.playerKingdomId?.(), same = pk && g.kingdomOfClan(h.clan)?.id === pk;
  const renown = g.clans[g.player.clan]?.renown || 0;
  return clamp(0.35 + (h.relation || 0) / 100 + (same ? 0.2 : 0) + renown / 3000, 0.1, 0.95);
}
export function canHoldFeast(g, s) {
  if (!isHall(g, s)) return { ok: false, why: Tt('Bu salon sana ait değil; yalnızca kendi şehrinin ya da kalenin salonunda ziyafet verebilirsin.') };
  const wait = Math.max(0, FEAST_GAP - (g.day - (g.player.lastLordFeast ?? -99)));
  if (wait) return { ok: false, why: LANG === 'en'
    ? `Leave three weeks between feasts. ${wait} ${wait === 1 ? 'day' : 'days'} left.`
    : `İki ziyafet arasında üç hafta geçmeli. ${wait} gün kaldı.` };
  if (g.player.gold < feastCost(g)) return { ok: false, why: Tt('Kesen bu sofraya yetmiyor.') };
  if (!invitees(g, s).length) return { ok: false, why: Tt('Davetine gelecek bir bey yok yakında.') };
  return { ok: true };
}
// the feast itself: who came, and the one thing that happened at the table
export function holdLordFeast(g, s) {
  if (!canHoldFeast(g, s).ok) return null;
  const rng = roll(g, s.id, 77);
  g.player.gold -= feastCost(g); g.player.lastLordFeast = g.day;
  const asked = invitees(g, s), came = asked.filter(h => rng.next() < comeChance(g, h));
  if (!came.length) came.push(asked[0]);
  for (const h of came) h.relation = clamp((h.relation || 0) + rng.int(3, 6), -100, 100);
  for (const h of asked) if (!came.includes(h)) h.relation = clamp((h.relation || 0) - 1, -100, 100);
  const clan = g.clans[g.player.clan]; clan.renown = (clan.renown || 0) + 5 + came.length * 2;
  if (g.playerKingdomId?.()) clan.influence = (clan.influence || 0) + came.length * 3;
  return { came, asked, event: tableEvent(g, came, rng) };
}
function tableEvent(g, came, rng) {
  const me = g.heroes[g.player.heroId], opts = [];
  if (me && !me.spouse) for (const h of came) {
    const kin = (g.clans[h.clan]?.members || []).map(id => g.heroes[id]).find(k => k?.alive && !k.spouse && !k.isPlayer && !!k.female !== !!me.female && g.age(k) >= 18 && g.age(k) <= 40);
    if (kin) { opts.push({ kind: 'match', h, kin }); break; }
  }
  const drunk = came.find(h => !(g.player.secrets || []).some(x => x.lord === h.id));
  if (drunk) opts.push({ kind: 'secret', h: drunk });
  opts.push({ kind: 'pledge', h: [...came].sort((a, b) => (b.relation || 0) - (a.relation || 0))[0] });
  if (came.length >= 2) { const [a, b] = rng.shuffle([...came]); opts.push({ kind: 'quarrel', a, b }); }
  return opts.length ? opts[rng.int(0, opts.length - 1)] : null;
}
// what the player does with the table's moment
export function answerTable(g, ev, how) {
  if (!ev) return null;
  if (ev.kind === 'match') {
    if (how !== 'yes') return null;
    const cs = (g.player.courting ||= {}); cs[ev.kin.id] = Math.max(cs[ev.kin.id] || 0, 1);
    ev.kin.relation = clamp((ev.kin.relation || 0) + 10, -100, 100); return 'match';
  }
  if (ev.kind === 'secret') {
    if (how === 'keep') { const kinds = ['debt', 'letter', 'affair', 'coward']; (g.player.secrets ||= []).push({ lord: ev.h.id, kind: kinds[hashStr(ev.h.id) % kinds.length], day: g.day }); return 'secret'; }
    ev.h.relation = clamp((ev.h.relation || 0) + 6, -100, 100); return 'kind';
  }
  if (ev.kind === 'pledge') { remember(g, ev.h, 'pledged'); return 'pledge'; }
  if (ev.kind === 'quarrel') {
    const [win, lose] = how === 'a' ? [ev.a, ev.b] : how === 'b' ? [ev.b, ev.a] : [null, null];
    if (!win) { ev.a.relation = clamp((ev.a.relation || 0) + 2, -100, 100); ev.b.relation = clamp((ev.b.relation || 0) + 2, -100, 100); return 'peace'; }
    win.relation = clamp((win.relation || 0) + 8, -100, 100); lose.relation = clamp((lose.relation || 0) - 8, -100, 100); return 'side';
  }
  return null;
}

// ---- the divan: petitions in your own hall --------------------------------------------------------
export const PETITIONS = {
  field: { who: 'İki köylü', ask: 'aynı tarlanın kendilerinin olduğunu söylüyor; biri atalarının mezarını gösteriyor, öbürü tapuyu.',
    options: [
      { id: 'deed', label: 'Tapu kimdeyse tarla onundur', fx: { loyalty: 1, honor: 1 } },
      { id: 'split', label: 'Tarlayı ikiye bölün', fx: { loyalty: 2 } },
      { id: 'fine', label: 'İkisinden de harç al (+60 altın)', fx: { gold: 60, loyalty: -3, generosity: -1 } } ] },
  toll: { who: 'Bir tüccar', ask: 'köprü ve kapı harçlarının kervanları başka şehirlere kaçırdığından yakınıyor.',
    options: [
      { id: 'lower', label: 'Harcı düşür (−120 altın)', fx: { gold: -120, prosperity: 60 } },
      { id: 'keep', label: 'Harç harçtır', fx: { prosperity: -10 } } ] },
  widow: { who: 'Bir dul kadın', ask: 'kocası senin sancağın altında ölmüş; üç çocukla ortada kalmış.',
    options: [
      { id: 'give', label: 'Kesesine yardım et (−100 altın)', fx: { gold: -100, loyalty: 3, generosity: 1 } },
      { id: 'work', label: 'Ona hanında bir iş bul', fx: { loyalty: 1 } },
      { id: 'no', label: 'Herkesin derdi kendine', fx: { loyalty: -2, mercy: -1 } } ] },
  thief: { who: 'Muhafızlar', ask: 'pazarda kese keserken yakaladıkları bir delikanlıyı huzuruna getirdi.',
    options: [
      { id: 'hang', label: 'Darağacına', fx: { security: 6, loyalty: -2, mercy: -2 } },
      { id: 'flog', label: 'Meydanda falaka', fx: { security: 3 } },
      { id: 'pardon', label: 'Bağışla, bir daha yapmasın', fx: { security: -3, mercy: 1 } },
      { id: 'enlist', label: 'Bölüğüne yaz, kılıçla akıllansın', fx: { recruit: 1, security: 1 } } ] },
  walls: { who: 'Lonca ustaları', ask: 'surların kuzey burcunun çatladığını, kış gelmeden onarılmazsa yıkılacağını söylüyor.',
    options: [
      { id: 'pay', label: 'Onarılsın (−250 altın)', fx: { gold: -250, loyalty: 2, prosperity: 30, food: 0 } },
      { id: 'later', label: 'Bahara kalsın', fx: { loyalty: -1 } } ] },
  steward: { who: 'Bir yazıcı', ask: 'kâhyanın vergi defterlerinde oynadığını fısıldıyor; elinde iki makbuz var.',
    options: [
      { id: 'probe', label: 'Defterler açılsın (+150 altın, kâhya kovulur)', fx: { gold: 150, loyalty: 1, honor: 1 } },
      { id: 'quiet', label: 'Kâhya ile baş başa konuş (+60 altın)', fx: { gold: 60, honor: -1 } },
      { id: 'dismiss', label: 'İftira bu, yazıcıyı kovun', fx: { loyalty: -1 } } ] },
  youths: { who: 'Köylerden gelen gençler', ask: 'sancağının altına yazılmak istiyor; anaları kapıda ağlıyor.',
    options: [
      { id: 'take', label: 'Hepsini al', fx: { recruit: 4, loyalty: -1 } },
      { id: 'some', label: 'Evin büyük oğlunu bırak, gerisini al', fx: { recruit: 2, loyalty: 1 } },
      { id: 'home', label: 'Evlerine dönsünler', fx: { loyalty: 1 } } ] },
  feud: { who: 'İki ileri gelen', ask: 'bir düğünde dökülen kan yüzünden birbirine düşmüş; sokaklar gergin.',
    options: [
      { id: 'blood', label: 'Kan bedeli ödensin', fx: { security: 2, honor: 1 } },
      { id: 'marry', label: 'İki aile kız alıp versin', fx: { loyalty: 2, security: 1 } },
      { id: 'exile', label: 'Kanı döken şehri terk etsin', fx: { security: 3, loyalty: -1, mercy: -1 } } ] },
};
export function canHoldDivan(g, s) {
  if (!isHall(g, s)) return { ok: false, why: Tt('Bu salon sana ait değil; yalnızca kendi şehrinin ya da kalenin salonunda divan toplayabilirsin.') };
  const last = (s.lastDivan ?? -99), wait = Math.max(0, DIVAN_GAP - (g.day - last));
  return wait ? { ok: false, why: Tt('Divan bu hafta toplandı ({p1} gün kaldı).', { p1: wait }) } : { ok: true };
}
export function divanCases(g, s) {
  const rng = roll(g, s.id, 31), ids = Object.keys(PETITIONS);
  const out = []; while (out.length < 3 && ids.length) out.push(ids.splice(rng.int(0, ids.length - 1), 1)[0]);
  return out;
}
export function openDivan(g, s) { if (!canHoldDivan(g, s).ok) return false; s.lastDivan = g.day; return true; }
// one judgement; returns what changed, for the closing line
export function judge(g, s, caseId, optId, addTrait) {
  const o = PETITIONS[caseId]?.options.find(x => x.id === optId); if (!o) return null;
  const fx = o.fx;
  if (fx.gold) { if (fx.gold < 0 && g.player.gold < -fx.gold) return null; g.player.gold += fx.gold; }
  if (fx.loyalty) s.loyalty = clamp((s.loyalty ?? 60) + fx.loyalty, 0, 100);
  if (fx.security) s.security = clamp((s.security ?? 50) + fx.security, 0, 100);
  if (fx.prosperity) s.prosperity = (s.prosperity || 1000) + fx.prosperity;
  for (const t of ['honor', 'mercy', 'generosity']) if (fx[t] && addTrait) addTrait(g, t, fx[t] * 2);
  if (fx.recruit) { const p = g.parties[g.player.partyId], id = recruitsFor(s.culture)[0]; if (p && id) addTroops(p, id, fx.recruit); }
  return fx;
}
