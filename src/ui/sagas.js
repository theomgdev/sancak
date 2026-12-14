// Sancak — the screens of a culture saga: the old voice that tells it, each place on the trail, the ending, and
// the pages of the journal where finished sagas are kept.
import { t as Tt } from '../i18n/index.js';
import { choice, toast, el } from './ui.js';
import { sagaOf, sagaOffer, startSaga, giveUpSaga, sagaHere, choiceOpen, bestSkill, echoLine, resolveSagaStep, sagaState, sagaLedger, liveSaga } from '../sim/sagas.js';
import { SKILL_INDEX } from '../data/skills.js';

const fillP = (s, place) => Tt(s, { p1: place?.name || '' });
const skillName = id => Tt(SKILL_INDEX[id]?.name || id);

// a town's rail: the old voice offers its saga
export function sagaOfferAt(ctx, s) {
  const S = sagaOffer(ctx.g, s); if (!S) return null;
  return { label: Tt('Destan: {p1}', { p1: Tt(S.title) }), tip: 'Şehrin yaşlıları eski bir hikâye anlatıyor', run: () => offerSaga(ctx, s) };
}

async function offerSaga(ctx, town) {
  const g = ctx.g, S = sagaOffer(g, town); if (!S) return;
  const v = await choice(Tt(S.title), `<p><i>${Tt(S.intro)}</i></p><p class="muted">${Tt('Destanın üç durağı var. Acelesi yok; yol seni bekler. Aynı anda yalnızca bir destan izleyebilirsin.')}</p>`, [
    { label: 'Hikâyenin peşine düş', value: 'yes', primary: true },
    { label: 'Başka bir zaman', value: 'no' },
  ], { sub: Tt('{p1} yaşlıları anlatıyor', { p1: town.name }) });
  if (v !== 'yes') return;
  const st = startSaga(g, town);
  if (!st) { toast('Yakında hikâyenin izini sürebileceğin bir yer yok.', 'info'); return; }
  const p = g.settlements[st.place];
  toast(Tt('İlk durak: {p1}', { p1: p?.name || '' }), 'good');
  ctx.markSettlementsDirty && ctx.markSettlementsDirty();
  p && ctx.map?.focus(p.x, p.y);
}

// the saga's place: one button on the rail
export function sagaActionAt(ctx, s) {
  const H = sagaHere(ctx.g, s); if (!H || s.kind === 'hideout') return null;
  return { label: Tt('{p1}: {p2}', { p1: Tt(H.S.title), p2: Tt(H.step.title) }), tip: 'Destanın bu durağı', run: () => runSagaStep(ctx, s) };
}
// a lair on the trail plays once it falls
export async function sagaOnHideout(ctx, s) { if (sagaHere(ctx.g, s)) await runSagaStep(ctx, s); }

export async function runSagaStep(ctx, s) {
  const g = ctx.g, H = sagaHere(g, s); if (!H) return;
  const { id, S, step, st } = H;
  const echo = echoLine(g, id);
  const n = st.step + 1, of = S.steps.length;
  const opts = step.choices.map((c, i) => {
    const open = choiceOpen(g, c);
    let tip = null;
    if (c.need) tip = Tt('{p1} {p2} gerekir (sende en iyi {p3})', { p1: skillName(c.need.skill), p2: c.need.at, p3: bestSkill(g, c.need.skill) });
    if (c.fx.needGold && g.player.gold < c.fx.needGold) tip = Tt('Kesende {p1} altın yok.', { p1: c.fx.needGold });
    return { label: fillP(c.label, s) + (c.need ? ` · ${skillName(c.need.skill)} ${c.need.at}` : ''), value: i, primary: i === 0 && open, disabled: !open, tip };
  });
  const idx = await choice(Tt(step.title), `${echo ? `<p class="muted"><i>${Tt(echo)}</i></p>` : ''}<p>${fillP(step.arrive, s)}</p>`, opts,
    { locked: true, sub: Tt('{p1} · {p2}/{p3}. durak', { p1: Tt(S.title), p2: n, p3: of }) });
  if (idx == null) return;
  const r = resolveSagaStep(g, id, idx); if (!r) return;
  if (r.hours) {
    const was = g.player.waiting; g.player.waiting = true;
    g.player.safeUntil = Math.max(g.player.safeUntil || 0, g.day * 24 + g.hour + r.hours + 1);
    try { ctx.sim.advance(r.hours); } finally { g.player.waiting = was; }
  }
  const next = !r.last ? g.settlements[sagaState(g)[id].place] : null;
  const tail = r.last ? `<p class="sk-saga-end">${Tt('Destan bitti. Bu yolu bundan sonra senin adınla anlatacaklar.')}</p>`
    : next ? `<p class="muted">${Tt('Sıradaki durak: {p1}', { p1: next.name })}</p>` : '';
  const v = await choice(Tt(step.title), `<p>${fillP(r.after, s)}</p>${tail}`,
    [{ label: r.last ? 'Destanı kapat' : 'Yola devam', value: 'go', primary: true }, ...(next ? [{ label: 'Haritada göster', value: 'map' }] : [])],
    { sub: Tt(S.title) });
  if (v === 'map' && next) ctx.map?.focus(next.x, next.y);
  ctx.markSettlementsDirty && ctx.markSettlementsDirty();
  toast(r.last ? Tt('“{p1}” tamamlandı.', { p1: Tt(S.title) }) : Tt('“{p1}”: {p2}/{p3}', { p1: Tt(S.title), p2: n, p3: of }), 'good');
}

// opened from a notice
export async function openSaga(ctx, id) {
  const g = ctx.g, S = sagaOf(id), st = sagaState(g)[id]; if (!S || !st) return;
  if (st.stage === 'go') {
    const p = g.settlements[st.place];
    const v = await choice(Tt(S.title), `<p>${p ? Tt('Sıradaki durak: {p1} ({p2}/{p3}).', { p1: p.name, p2: st.step + 1, p3: S.steps.length }) : Tt('İz şimdilik kayıp; yola devam et, bulunur.')}</p>`,
      [{ label: 'Haritada göster', value: 'map', primary: true, disabled: !p }, { label: 'Destanı bırak', value: 'drop' }, { label: 'Kapat', value: 'x' }]);
    if (v === 'map' && p) ctx.map?.focus(p.x, p.y);
    if (v === 'drop') {
      const sure = await choice(Tt(S.title), `<p>${Tt('Bırakırsan bu destanın izi bir daha açılmaz.')}</p>`, [{ label: 'Bırak', value: 'y' }, { label: 'Vazgeç', value: 'n', primary: true }]);
      if (sure === 'y') { giveUpSaga(g, id); toast('Destanı bıraktın.', 'info'); }
    }
    return;
  }
  if (st.stage === 'done') await choice(Tt(S.title), `<p>${Tt(S.steps[S.steps.length - 1].choices[st.ending]?.after || '')}</p>`, [{ label: 'Kapat', primary: true }]);
}

// journal tab: one card per saga you have heard
export function sagaJournal(ctx, close) {
  const g = ctx.g, box = el('div.sk-qlist');
  const rows = sagaLedger(g);
  if (!rows.length) box.append(el('p.muted', {}, Tt('Henüz bir destan dinlemedin. Adın duyulunca ({p1} ün) şehirlerin yaşlıları kendi kültürlerinin eski hikâyesini anlatır.', { p1: 50 })));
  for (const r of rows) {
    const p = g.settlements[r.place];
    const status = r.stage === 'done' ? 'Tamamlandı' : r.stage === 'left' ? 'Bırakıldı' : Tt('{p1}/{p2}. durak', { p1: r.step + 1, p2: r.S.steps.length });
    const path = r.branch.map((b, i) => Tt(r.S.steps[i].choices[b]?.label || '')).map(x => x.replace(/\s*\(.*\)$/, ''));
    box.append(el('div.sk-card.sk-qcard.sk-saga', { class: r.stage },
      el('div.sk-qcard__head', {}, el('b', {}, Tt(r.S.title)), el('span.sk-chip', { class: r.stage === 'done' ? 'gold' : '' }, status)),
      el('p', {}, el('i', {}, Tt(r.S.intro))),
      path.length ? el('ol.sk-saga__path', {}, ...path.map(x => el('li', {}, x))) : null,
      r.stage === 'go' && p ? el('div.sk-qcard__prog', {}, '➤ ', Tt('{p1}: {p2}', { p1: Tt(r.S.steps[r.step].title), p2: p.name })) : null,
      r.stage === 'go' && p ? el('button.sk-btn.small', { onclick: () => { close(); ctx.focusMap(p.x, p.y); } }, 'Haritada göster') : null,
      r.stage === 'go' && p ? el('button.sk-btn.small.primary', { onclick: () => { close(); ctx.goTo && ctx.goTo(p); } }, 'Oraya git') : null,
    ));
  }
  return box;
}
export const hasLiveSaga = g => !!liveSaga(g);
