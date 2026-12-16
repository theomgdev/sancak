import { passage, HOURS, costTime } from './rest.js';
// Your own hall: the lords' feast and the divan.
import { t as Tt } from '../i18n/index.js';
import { choice, toast, fmt } from './ui.js';
import { addTrait } from '../sim/player.js';
import { feastCost, invitees, comeChance, canHoldFeast, holdLordFeast, answerTable, canHoldDivan, openDivan, divanCases, judge, PETITIONS } from '../sim/feast.js';

const pct = x => `%${Math.round(x * 100)}`;
const hallSub = s => Tt('{p1} salonu, ocaklar yanıyor', { p1: s.name });
export async function lordFeast(ctx, s) {
  const g = ctx.g, c = canHoldFeast(g, s);
  const list = invitees(g, s);
  const rows = list.map(h => `<li>${h.name} <span class="muted">· ${g.clans[h.clan]?.name || ''} · ${Tt('gelme ihtimali {p1}', { p1: pct(comeChance(g, h)) })}</span></li>`).join('');
  const go = await choice('Beylere ziyafet', `<p>${Tt('Salonun hazırlanıyor: uzun masalar, kuzu çevirme, mahzenden en iyi şarap. Ulaklar yakındaki beylere davetini götürecek.')}</p>${rows ? `<ul class="sk-list">${rows}</ul>` : ''}<p class="muted">${Tt('Seni sevenler gelir, sevmeyenler bahane bulur. Gelenler seni daha iyi hatırlar, şöhretin artar; masada konuşulanlar bazen bir evliliğe, bazen bir sırra, bazen bir kavgaya varır. Mevsimde bir kez.')}</p>${c.ok ? '' : `<p class="neg">${c.why}</p>`}`, [
    { label: Tt('Davet gönder ({p1} altın)', { p1: fmt(feastCost(g)) })+costTime(HOURS.audience), value: 1, primary: true, disabled: !c.ok },
    { label: 'Vazgeç', value: 0 },
  ], { cls: 'sk-enc', sub: hallSub(s) });
  if (!go) return;
  const r = holdLordFeast(g, s); if (!r) return;
  const names = r.came.map(h => h.name).join(', '), miss = r.asked.length - r.came.length;
  await choice('Ziyafet', Tt('<p>{p1} sofrana oturdu.{p2} Ozanlar çalıyor, kadehler kalkıyor; salonun gece yarısına dek dolu.</p>', { p1: names, p2: miss ? (' ' + Tt('{p1} bey bir bahane yolladı.', { p1: miss })) : '' }), [{ label: 'Sofraya otur', primary: true }], { cls: 'sk-enc', sub: hallSub(s) });
  const ev = r.event; if (!ev) return passage(ctx,'audience');
  if (ev.kind === 'match') {
    const v = await choice('Masada bir söz', Tt('<p>{p1} kadehini sana kaldırıyor: <i>“Bizim {p2} de evlenme çağında. Senin gibi birine verilse, hanedanlarımız aynı sofrada bir daha otururdu.”</i></p>', { p1: ev.h.name, p2: ev.kin.name }), [{ label: 'Tanışmak isterim', value: 'yes', primary: true }, { label: 'Gülüp geç', value: 'no' }], { cls: 'sk-enc', sub: hallSub(s) });
    if (answerTable(g, ev, v) === 'match') toast(Tt('{p1} ile tanıştın. Artık kur yapabilirsin.', { p1: ev.kin.name }), 'good');
  } else if (ev.kind === 'secret') {
    const v = await choice('Sarhoş bir bey', Tt('<p>Gece ilerledikçe {p1} fazla kaçırıyor; omzuna yaslanıp kimseye söylemediği bir şeyi anlatmaya başlıyor.</p><p class="muted">Duyduğunu aklında tutarsan ileride beyle konuşurken kullanabilirsin. Lafı kesersen sabah sana minnet duyar.</p>', { p1: ev.h.name }), [{ label: 'Dinle, aklında tut', value: 'keep', primary: true }, { label: 'Lafı kes, onu dinlenmeye gönder', value: 'kind' }], { cls: 'sk-enc', sub: hallSub(s) });
    const r2 = answerTable(g, ev, v); toast(r2 === 'secret' ? Tt('{p1} hakkında bir sır öğrendin.', { p1: ev.h.name }) : Tt('{p1} sabah sana teşekkür etti.', { p1: ev.h.name }), r2 === 'secret' ? 'info' : 'good');
  } else if (ev.kind === 'pledge') {
    await choice('Bir yemin', Tt('<p>{p1} ayağa kalkıp kılıcının kabzasına dokunuyor: <i>“Bu sofrada yediğim ekmek hakkı için: bir gün başın sıkışırsa çağır, gelirim.”</i></p><p class="muted">Bu sözü bir kez kullanabilirsin; konuşurken ondan yardım isteyebilirsin.</p>', { p1: ev.h.name }), [{ label: 'Kadehini kaldır', primary: true }], { cls: 'sk-enc', sub: hallSub(s) });
    answerTable(g, ev, 'ok');
  } else if (ev.kind === 'quarrel') {
    const v = await choice('Masada kavga', Tt('<p>{p1} ile {p2} eski bir sınır meselesi yüzünden sesini yükseltiyor; biri hançerine davranıyor. Bütün masa sana bakıyor.</p>', { p1: ev.a.name, p2: ev.b.name }), [{ label: Tt('{p1} haklı', { p1: ev.a.name }), value: 'a' }, { label: Tt('{p1} haklı', { p1: ev.b.name }), value: 'b' }, { label: 'Bu sofrada kavga olmaz, barışın', value: 'peace', primary: true }], { cls: 'sk-enc', sub: hallSub(s) });
    const r2 = answerTable(g, ev, v); toast(r2 === 'peace' ? 'İkisi de sofrada oturmaya devam etti.' : 'Biri sana minnettar, öbürü küs ayrıldı.', 'info');
  }
  await passage(ctx,'audience');
}

export async function divan(ctx, s) {
  const g = ctx.g, c = canHoldDivan(g, s);
  if (!c.ok) { await choice('Divan', `<p>${c.why}</p>`, [{ label: 'Tamam', primary: true }], { sub: Tt('{p1} divanı', { p1: s.name }) }); return; }
  if (!openDivan(g, s)) return;
  const cases = divanCases(g, s);
  for (const [i, id] of cases.entries()) {
    const p = PETITIONS[id];
    const v = await choice('Divan', `<p><b>${Tt(p.who)}</b> ${Tt(p.ask)}</p>`, p.options.map(o => {
      const cost = (o.fx.gold || 0) < 0 ? -o.fx.gold : 0;
      return { label: Tt(o.label), value: o.id, disabled: cost > g.player.gold };
    }), { cls: 'sk-enc', locked: true, sub: Tt('{p1} divanı · dilekçe {p2}/{p3}', { p1: s.name, p2: i + 1, p3: cases.length }) });
    judge(g, s, id, v, addTrait);
  }
  await passage(ctx,'council');
  toast(Tt('Divan dağıldı. {p1} halkı hükümlerini konuşuyor.', { p1: s.name }), 'info');
  ctx.refresh && ctx.refresh();
}
