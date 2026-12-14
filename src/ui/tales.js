// Sancak — the screens of a companion's wish: the evening they ask, and the day you stand at the place together.
import { t as Tt } from '../i18n/index.js';
import { choice, toast } from './ui.js';
import { taleOf, acceptTale, declineTale, taleHere, resolveTale, optionOpen } from '../sim/tales.js';

const fillAll = (s, h, place) => Tt(s, { p1: h.name, p2: place?.name || '' });

// opened from the notice, from the party screen or the hero page
export async function openTale(ctx, heroId) {
  const g = ctx.g, h = g.heroes[heroId], T = taleOf(h), t = h?.tale;
  if (!T || !t) return;
  const s = g.settlements[t.place];
  const port = ctx.heroPortrait ? ctx.heroPortrait(h, 140) : null;
  if (t.stage === 'ask') {
    const v = await choice(Tt(T.short), `<p><i>${fillAll(T.ask, h, s)}</i></p><p class="muted">${Tt('Söz verirsen {p1} bir ay boyunca seni bekler. Oraya birlikte gitmelisiniz.', { p1: h.name })}</p>`, [
      { label: Tt('Söz ver: {p1} yolumuzda', { p1: s?.name || '' }), value: 'yes', primary: true },
      { label: 'Haritada göster', value: 'map' },
      { label: 'Şimdi olmaz', value: 'later' },
      { label: 'Bu yük senin, benim değil', value: 'no' },
    ], { portrait: port, sub: h.title || '' });
    if (v === 'yes') { acceptTale(g, h); toast(Tt('{p1} sana minnetle baktı. {p2} yolunda buluşacağız.', { p1: h.name, p2: s?.name || '' }), 'good'); s && ctx.map?.focus(s.x, s.y); ctx.markSettlementsDirty && ctx.markSettlementsDirty(); }
    else if (v === 'map') { s && ctx.map?.focus(s.x, s.y); }
    else if (v === 'no') { declineTale(g, h); toast(Tt('{p1} başını salladı ve ateşe döndü.', { p1: h.name }), 'info'); }
    return;
  }
  if (t.stage === 'go') {
    const left = Math.max(0, (t.until || g.day) - g.day);
    const v = await choice(Tt(T.short), `<p>${Tt('{p1} ile {p2} yerine gitmeye söz verdin. {p3} gün kaldı.', { p1: h.name, p2: s?.name || '', p3: left })}</p>${s?.kind === 'hideout' ? `<p class="muted">${Tt('Önce yuvayı dağıtmanız gerek.')}</p>` : ''}`, [
      { label: 'Haritada göster', value: 'map', primary: true }, { label: 'Kapat', value: 'x' }], { portrait: port });
    if (v === 'map' && s) ctx.map?.focus(s.x, s.y);
  }
}

// settlement rail: one button per wish whose place this is
export function taleActionsAt(ctx, s) {
  return taleHere(ctx.g, s).filter(x => s.kind !== 'hideout').map(({ h, T, present }) => ({
    label: Tt('{p1}: {p2}', { p1: h.name, p2: Tt(T.short) }),
    disabled: !present, tip: present ? null : Tt('{p1} bölükte değil. Birlikte gelmelisiniz.', { p1: h.name }),
    run: () => runTale(ctx, h, s),
  }));
}

// after a lair falls: a wish tied to it plays at once
export async function talesOnHideout(ctx, s) {
  for (const { h, present } of taleHere(ctx.g, s)) if (present) await runTale(ctx, h, s);
}

export async function runTale(ctx, h, s) {
  const g = ctx.g, T = taleOf(h); if (!T) return;
  const port = ctx.heroPortrait ? ctx.heroPortrait(h, 140) : null;
  const idx = await choice(Tt(T.short), `<p>${fillAll(T.arrive, h, s)}</p>`, T.choices.map((o, i) => ({
    label: fillAll(o.label, h, s), value: i, primary: i === 0,
    disabled: !optionOpen(g, o), tip: !optionOpen(g, o) ? Tt('Kesende {p1} altın yok.', { p1: o.fx.needGold }) : null,
  })), { portrait: port, locked: true, sub: h.title || '' });
  if (idx == null) return;
  const r = resolveTale(g, h, idx); if (!r) return;
  if (r.hours) {
    const was = g.player.waiting; g.player.waiting = true;
    g.player.safeUntil = Math.max(g.player.safeUntil || 0, g.day * 24 + g.hour + r.hours + 1);
    try { ctx.sim.advance(r.hours); } finally { g.player.waiting = was; }
  }
  const tail = r.leave ? `<p class="muted">${Tt('{p1} artık senin sancağının altında değil.', { p1: h.name })}</p>`
    : r.title ? `<p class="muted">${Tt('Bölükte artık “{p1}” diye anılıyor.', { p1: Tt(r.title) })}</p>` : '';
  await choice(Tt(T.short), `<p>${fillAll(r.after, h, s)}</p>${tail}`, [{ label: 'Yola devam', primary: true }], { portrait: port });
  toast(r.leave ? Tt('{p1} bölükten ayrıldı.', { p1: h.name }) : Tt('{p1} ile bağın değişti.', { p1: h.name }), r.leave ? 'info' : 'good');
}

// one line for the companion card
export function taleLine(g, h) {
  const T = taleOf(h), t = h?.tale; if (!T || !t) return null;
  const s = g.settlements[t.place];
  if (t.stage === 'ask') return Tt('Dileği var: {p1}', { p1: Tt(T.short) });
  if (t.stage === 'go') return Tt('Söz verdin: {p1} · {p2}', { p1: s?.name || '', p2: Tt(T.short) });
  if (t.stage === 'done') return Tt('Dileği yerine geldi: {p1}', { p1: Tt(T.short) });
  return null;
}
