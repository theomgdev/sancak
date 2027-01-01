// Settled life: a small farm, a mill or a few hives beside a village. Small, steady money that follows
// the seasons and can burn when the village is raided. A way to get by without a lordship; no screen
// to manage, one card at the village.
import { t as Tt } from '../i18n/index.js';
import { clamp } from '../core/rng.js';

export const HOLDINGS = {
  apiary: { id: 'apiary', name: 'Arı kovanları', cost: 1200, daily: 11, season: { spring: 1.1, summer: 1.5, autumn: 0.9, winter: 0.1 },
    desc: 'Yamaçta bir sıra kovan ve onlara bakan yaşlı bir arıcı. Yazın bal akar, kışın kovanlar uyur.' },
  farm: { id: 'farm', name: 'Küçük çiftlik', cost: 2500, daily: 21, season: { spring: 0.6, summer: 1.0, autumn: 1.9, winter: 0.3 },
    desc: 'Birkaç dönüm tarla, bir ahır, ortakçı bir aile. Asıl kazanç hasatta gelir.' },
  mill: { id: 'mill', name: 'Değirmen', cost: 4000, daily: 32, season: { spring: 0.9, summer: 1.0, autumn: 1.3, winter: 0.8 }, needs: 'grain',
    desc: 'Derenin kenarında taş bir değirmen. Köyün ve çevrenin buğdayı burada un olur, değirmenci hakkını alır.' },
};
export const REPAIR = 0.35, SELL_BACK = 0.6;
export const maxHoldings = g => 3 + (g.clans[g.player.clan]?.tier || 0);

export const holdings = g => (g.player.holdings ||= []);
export const holdingAt = (g, v) => holdings(g).find(h => h.village === v.id) || null;
export function canHold(g, v, kind) {
  const k = HOLDINGS[kind]; if (!k || v.kind !== 'village') return { ok: false, why: '' };
  if (holdingAt(g, v)) return { ok: false, why: 'Bu köyde zaten bir mülkün var.' };
  if (holdings(g).length >= maxHoldings(g)) return { ok: false, why: Tt('En fazla {p1} mülke göz kulak olabilirsin.', { p1: maxHoldings(g) }) };
  if (k.needs && !(v.produces || []).some(p => (p.good || p) === k.needs)) return { ok: false, why: 'Bu köyde değirmene gelecek kadar buğday yetişmiyor.' };
  if (g.day < (v.raidedUntil || 0)) return { ok: false, why: 'Köy yeni yağmalanmış; kimse toprak satacak halde değil.' };
  if (g.player.gold < k.cost) return { ok: false, why: 'Kesen yetmiyor.' };
  return { ok: true };
}
export function buyHolding(g, v, kind) {
  if (!canHold(g, v, kind).ok) return null;
  const k = HOLDINGS[kind]; g.player.gold -= k.cost;
  const h = { kind, village: v.id, since: g.day, burnt: false, seenRaid: v.raidedUntil || 0, earned: 0 };
  holdings(g).push(h); return h;
}
export function sellHolding(g, h) {
  if (!h || !holdings(g).includes(h) || !HOLDINGS[h.kind]) return 0;
  const k = HOLDINGS[h.kind], price = Math.round(k.cost * SELL_BACK * (h.burnt ? 0.4 : 1));
  g.player.holdings = holdings(g).filter(x => x !== h); g.player.gold += price; return price;
}
export const repairCost = h => Math.round(HOLDINGS[h.kind].cost * REPAIR);
export function repairHolding(g, h) {
  if (!h || !holdings(g).includes(h) || !h.burnt || g.player.gold < repairCost(h)) return false;
  g.player.gold -= repairCost(h); h.burnt = false; return true;
}
// what one holding brings today, and why not if nothing
export function holdingYield(g, h) {
  const v = g.settlements[h.village], k = HOLDINGS[h.kind];
  if (!v) return { n: 0, why: 'Köy artık yok.' };
  if (h.burnt) return { n: 0, why: 'Yağmada yandı; onarılmadıkça bir şey getirmez.' };
  if (g.day < (v.raidedUntil || 0)) return { n: 0, why: 'Köy yağmadan toparlanıyor.' };
  const kv = g.kingdomOfSettlement(v), pk = g.playerKingdomId?.();
  if (kv && pk && kv.id !== pk && g.atWar(pk, kv.id)) return { n: 0, why: 'Bu diyarla savaştasın; kâhya parayı gönderemiyor.' };
  const hearth = clamp((v.hearth || 300) / 400, 0.6, 1.5);
  const mul = (k.season[g.season] ?? 1) * (h.kind === 'mill' ? hearth : clamp(0.85 + hearth * 0.15, 0.9, 1.1));
  const gross=Math.round(k.daily*mul), w=g.settlements[h.trust]?.waqf;
  if(!w)return {n:gross,why:''};
  const gift=h.sentDay===g.day ? Math.min(gross,h.sent) : Math.min(Math.floor(gross/2),Math.max(0,600-w.reserve));
  return {n:gross-gift,gift,why:''};
}
export function holdingsIncome(g) { let n = 0; for (const h of holdings(g)) n += holdingYield(g, h).n; return n; }
// once a day: count earnings, burn in raids, help the village a little
export function holdingsDaily(g, rng) {
  const burnt = [];
  let income = 0;
  for (const h of holdings(g)) {
    const v = g.settlements[h.village]; if (!v) continue;
    if ((v.raidedUntil || 0) > (h.seenRaid || 0)) {
      h.seenRaid = v.raidedUntil;
      if (!h.burnt && rng.next() < 0.35) { h.burnt = true; burnt.push({ h, v }); }
    }
    const {n:y,gift}=holdingYield(g,h);
    if(gift && h.sentDay!==g.day){
      g.settlements[h.trust].waqf.reserve+=gift;
      h.sentDay=g.day; h.sent=gift;
    }
    income += y;
    h.earned = (h.earned || 0) + y;
    if (y > 0) v.hearth = (v.hearth || 300) + 0.05;
  }
  return {burnt, income};
}
