// The map, books and notices share destinations. Recheck on activation as a
// party can disappear, or a decision can arrive while a notice is on screen.
import { closeAllPanels, hasDecision, toast } from './ui.js';
import { LANG } from '../i18n/index.js';

const L = (tr, en) => LANG === 'en' ? en : tr;

export function mapBlock(ctx, travel = false) {
  const g = ctx.g, q = g.parties[g.player?.partyId];
  if (ctx.inTown || (travel && q?.inSettlement))
    return L('Önce yerleşimden ayrıl.', 'Leave the settlement first.');
  if (hasDecision() || g._sailing)
    return L('Önce açık işlemi tamamla.', 'Finish the current action first.');
  if (!travel) return '';
  if (!q || g.player.prisonerOf || q.prisonerHold)
    return L('Bölüğün şu an yola çıkamaz.', 'Your party cannot travel right now.');
  if (g.player.enlisted) return L('Seferde komutanının emrindesin.', 'Your commander sets the route while enlisted.');
  if (q.besieging) return L('Önce kuşatmayı bitir.', 'End the siege first.');
  return '';
}

export function showOnMap(ctx, x, y) {
  const why = mapBlock(ctx);
  if (why) return toast(why);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !ctx.focusMap) return;
  closeAllPanels();
  ctx.focusMap(x, y);
}

export function setOut(ctx, s) {
  const why = mapBlock(ctx, true);
  if (why) return toast(why);
  if (!ctx.goTo || !(ctx.g.settlements[s?.id] || ctx.g.parties[s?.id])) return;
  closeAllPanels();
  ctx.goTo(s);
}

const books = { settlement:'settlements', kingdom:'kingdoms', hero:'heroes', clan:'clans' };
export function noticeAction(ctx, ref) {
  if (!ref) return null;
  const { g } = ctx, { type, id } = ref;
  if (type === 'clan' && !id) return () => ctx.openClan();
  if (Object.hasOwn(books, type) && !g[books[type]]?.[id]) return null;
  switch (type) {
    case 'hero':
      if (g.player && g.heroes[id].clan === g.player.clan) return () => ctx.openCharacter(id);
      return () => ctx.openEncyclopedia(ref);
    case 'settlement':
      return () => {
        const s = g.settlements[id];
        ctx.focusMap?.(s.x, s.y);
        return ctx.openEncyclopedia(ref);
      };
    case 'clan': case 'kingdom': case 'troop': case 'item': case 'culture':
      return () => ctx.openEncyclopedia(ref);
    case 'character': return () => ctx.openCharacter();
    case 'quest': return () => ctx.openQuests();
    case 'army': return () => ctx.openArmy();
    case 'council':
      if (id && g.playerKingdomId?.() !== id)
        return g.kingdoms[id] ? () => ctx.openEncyclopedia({ type:'kingdom', id }) : null;
      return () => { ctx._councilFirst = true; return ctx.openKingdom(); };
    case 'party': {
      const q = g.parties[id];
      return q ? () => showOnMap(ctx, q.x, q.y) : null;
    }
    case 'tale':
      return ['ask','go'].includes(g.heroes[id]?.tale?.stage)
        ? () => import('./tales.js').then(m => m.openTale(ctx, id)) : null;
    case 'saga':
      return ['go','done'].includes(g.player?.sagas?.[id]?.stage)
        ? () => import('./sagas.js').then(m => m.openSaga(ctx, id)) : null;
    default: return null;
  }
}

export function followNotice(ctx, ref) {
  const action = noticeAction(ctx, ref);
  if (action) return action();
  toast(L('Bu haberin izi artık bulunamıyor.', 'This lead is no longer available.'));
}
