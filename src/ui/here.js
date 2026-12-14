// "Burada" — what the party can do on the spot it stands on. One small menu under the clock in place of
// a row of single-purpose buttons: each action says whether it can be done here and, if not, why not.
// Other systems add their own actions with addHereAction (founding a village, searching a ruin, ...).
import { t as Tt } from '../i18n/index.js';
import { el, clear } from './ui.js';
import { playerParty, biomeHere } from '../sim/player.js';
import { canHunt, GAME, HUNT_HOURS } from '../sim/hunt.js';
import { openHunt } from './hunt.js';

const ACTIONS = [];
// def: { id, order, icon, label(ctx) -> string, sub(ctx) -> string, why(ctx) -> null | reason, run(ctx), show?(ctx) }
export function addHereAction(def) { const i = ACTIONS.findIndex(a => a.id === def.id); if (i >= 0) ACTIONS.splice(i, 1); ACTIONS.push(def); ACTIONS.sort((a, b) => (a.order ?? 50) - (b.order ?? 50)); }
export function hereActions(ctx) { return ACTIONS.filter(a => !a.show || a.show(ctx)); }

const ICON = {
  camp: '<path d="M3 20h18M6 20l6-13 6 13M12 7V3M9.5 20l2.5-5 2.5 5"/>',
  hunt: '<path d="M4 20L20 4M14 4h6v6M4 14l3 3M7 11l3 3"/>',
  fish: '<path d="M3 12c4-5 10-5 14 0-4 5-10 5-14 0zM17 12l4-3v6zM8 11.5h.01"/>',
  build: '<path d="M3 21h18M5 21V11l7-6 7 6v10M10 21v-5h4v5"/>',
  gate: '<path d="M4 21V9l8-5 8 5v12M4 21h16M9 21v-6a3 3 0 016 0v6"/>',
  look: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z"/>',
};
const svg = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICON[k] || ICON.look}</svg>`;

addHereAction({
  id: 'camp', order: 10, icon: 'camp',
  label: ctx => ctx.g.player.waiting ? 'Kampı boz, yola koyul' : 'Kamp kur, bekle',
  sub: ctx => ctx.g.player.waiting ? 'Çadırlar sökülür, bölük yeni emri bekler.' : 'Saatler akar, yaralar sarılır. Gece ateşin uzaktan görünür; ormanda daha az.',
  why: () => null,
  run: ctx => ctx.toggleWait(),
});
addHereAction({
  id: 'hunt', order: 20,
  icon: ctx => GAME[biomeHere(ctx.g, playerParty(ctx.g))]?.fish ? 'fish' : 'hunt',
  label: ctx => GAME[biomeHere(ctx.g, playerParty(ctx.g))]?.fish ? 'Balık tut' : 'Ava çık',
  sub: () => Tt('{p1} saat sürer; birkaç günlük erzak getirebilir.', { p1: HUNT_HOURS }),
  why: ctx => { const g = ctx.g, p = playerParty(g), c = canHunt(g, p, biomeHere(g, p)); return c.ok ? null : c.why; },
  run: ctx => openHunt(ctx),
});

// Standing at a gate you have just left: step back in without hunting for it on the map.
export function settlementAtFoot(g) {
  const p = playerParty(g); if (!p) return null;
  let best = null, bd = 1.6;
  for (const s of Object.values(g.settlements)) {
    if (s.kind === 'hideout') continue;
    const d = Math.hypot(s.x - p.x, s.y - p.y); if (d < bd) { bd = d; best = s; }
  }
  return best;
}
addHereAction({
  id: 'enter', order: 5, icon: 'gate',
  show: ctx => !!ctx.arrive && !!settlementAtFoot(ctx.g),
  label: ctx => { const s = settlementAtFoot(ctx.g); return Tt('Kapıdan gir: {p1}', { p1: s?.name || '' }); },
  sub: ctx => { const s = settlementAtFoot(ctx.g); return s?.kind === 'village' ? 'Köy meydanına dön.' : 'Kapıdan yeniden geç; çarşı, meyhane ve saray seni bekliyor.'; },
  why: () => null,
  run: ctx => { const s = settlementAtFoot(ctx.g); if (s) ctx.arrive(s); },
});

let menu = null, anchor = null;
function close() { if (menu) { menu.remove(); menu = null; } anchor?.classList.remove('on'); anchor = null; removeEventListener('pointerdown', outside, true); removeEventListener('keydown', esc, true); }
function outside(e) { if (menu && !menu.contains(e.target) && e.target !== anchor && !anchor?.contains(e.target)) close(); }
function esc(e) { if (e.key === 'Escape' && menu) { e.stopPropagation(); close(); } }

export function openHere(ctx, btn) {
  if (menu) { close(); return; }
  const g = ctx.g; if (!g?.player) return;
  anchor = btn; btn.classList.add('on');
  menu = el('div.sk-here', { role: 'menu' });
  menu.append(el('div.sk-here__head', {}, el('b', {}, 'Burada'), el('span', {}, 'Olduğun yerde yapılabilecekler')));
  for (const a of hereActions(ctx)) {
    let why = null; try { why = a.why ? a.why(ctx) : null; } catch (e) { why = null; }
    const icon = typeof a.icon === 'function' ? a.icon(ctx) : a.icon;
    const row = el('button.sk-here__row' + (why ? '.off' : ''), {
      role: 'menuitem', 'aria-disabled': why ? 'true' : null,
      onclick: () => { if (why) return; close(); a.run(ctx); },
    },
      el('span.sk-here__ic', { html: svg(icon) }),
      el('span.sk-here__txt', {}, el('b', {}, a.label(ctx)), el('small', {}, why || (a.sub ? a.sub(ctx) : ''))));
    menu.append(row);
  }
  document.body.append(menu);
  const r = btn.getBoundingClientRect(), w = menu.offsetWidth;
  menu.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left)) + 'px';
  menu.style.top = (r.bottom + 6) + 'px';
  addEventListener('pointerdown', outside, true); addEventListener('keydown', esc, true);
}
export function closeHere() { close(); }
