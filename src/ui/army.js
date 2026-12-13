// "Ordu": the host that marches under the player's banner. A row of swaying standards, one per
// lord, the cohesion that holds them together (itemised), and the lords within reach of a summons.
import { t as Tt, tx as TXa } from '../i18n/index.js';
import { el, panel, tip, breakdown, toast, fmt, clear, bar } from './ui.js';
import * as A from '../sim/army.js';
import { playerParty, playerHero } from '../sim/player.js';
import { healthyCount, troopCount, partyPower } from '../sim/game.js';
import { renderBanner } from '../gfx/heraldry.js';

function standard(g, clanId, label, sub, main = false) {
  const c = g.clans[clanId];
  const w = main ? 54 : 42, h = main ? 82 : 64;
  let flag = null;
  try { if (c?.banner) { const src = renderBanner(c.banner, w * 2, h * 2); flag = el('canvas', { width: w * 2, height: h * 2, style: { width: w + 'px', height: h + 'px' } }); flag.getContext('2d').drawImage(src, 0, 0); } } catch (e) { flag = null; }
  if (!flag) flag = el('div.ar-flag__plain', { style: { width: w + 'px', height: h + 'px', background: c?.color || '#7a1f1f' } });
  return el('div.ar-std' + (main ? '.main' : ''), { style: { animationDelay: `${(clanId?.length || 3) * -0.37}s` } },
    el('div.ar-std__flag', {}, flag), el('div.ar-std__pole'),
    el('div.ar-std__cap', {}, el('b', {}, label), el('span', {}, sub)));
}

export function openArmy(ctx) {
  const g = ctx.g;
  const P = panel('Ordu', { wide: true, cls: 'ar', sub: 'Sancağının altında yürüyenler' });
  const draw = () => {
    clear(P.body);
    const p = playerParty(g), me = playerHero(g), clan = g.clans[g.player.clan];
    const kid = g.playerKingdomId(), k = g.kingdoms[kid];
    const ms = A.armyMembers(g), st = A.armyState(g), tot = A.armyTotals(g);

    // column of standards
    const col = el('div.ar-col', {},
      standard(g, g.player.clan, me.name, Tt('{p1} kişi', { p1: fmt(healthyCount(p)) }), true),
      ...ms.map(q => { const h = g.heroes[q.leader]; return standard(g, q.clan, h?.name || '—', Tt('{p1} kişi', { p1: fmt(healthyCount(q)) })); }));
    const empty = ms.length ? null : el('div.ar-col__empty', {}, kid ? 'Henüz kimse sancağına katılmadı. Aşağıdan beyleri çağırabilirsin.' : 'Bağımsız bir hanedanın ordusu kendi bölüğünden ibarettir. Bir krallığa bağlan ya da kendi tahtını kur.');
    P.body.append(el('div.ar-hero', {}, el('div.ar-hero__sky'), empty, col, el('div.ar-hero__ground')));

    // numbers
    const rows = A.cohesionRows(g); const dd = rows.reduce((a, r) => a + r[1], 0);
    const coh = el('div.ar-stat', {}, el('span', {}, 'Birlik'), el('b', {}, ms.length ? `${Math.round(st.cohesion)}` : '—'),
      el('span.ar-stat__d', { class: dd < 0 ? 'neg' : 'pos' }, ms.length ? Tt('{p1}{p2}/gün', { p1: dd >= 0 ? '+' : '−', p2: Math.abs(dd).toFixed(1) }) : ''), bar(ms.length ? st.cohesion : 0, 100, st.cohesion < 25 ? 'red' : ''));
    tip(coh, () => el('div', {}, el('p.muted', { style: { margin: '0 0 .4rem', maxWidth: '19rem' } }, 'Beyleri bir arada tutan bağ. Sıfıra inerse herkes kendi yoluna gider. Zaferler ve ziyafetler artırır.'), rows.length ? breakdown('Birlik: günlük değişim', rows, dd) : el('div', {}, 'Ordun yok.')));
    const days = ms.length && st.formed != null ? g.day - st.formed : 0;
    const left = ms.length && dd < 0 ? Math.floor(st.cohesion / -dd) : null;
    P.body.append(el('div.ar-stats', {},
      coh,
      el('div.ar-stat', {}, el('span', {}, 'Sancak'), el('b', {}, fmt(tot.parties)), el('span.ar-stat__d', {}, ms.length ? Tt('{p1}. gün', { p1: days }) : '')),
      el('div.ar-stat', {}, el('span', {}, 'Sağlam asker'), el('b', {}, fmt(tot.men)), el('span.ar-stat__d', {}, tot.wounded ? Tt('+{p1} yaralı', { p1: fmt(tot.wounded) }) : '')),
      el('div.ar-stat', {}, el('span', {}, 'Savaş gücü'), el('b', {}, fmt(tot.power)), el('span.ar-stat__d', {}, '')),
      el('div.ar-stat', {}, el('span', {}, 'Nüfuz'), el('b', {}, fmt(clan.influence || 0)), el('span.ar-stat__d', {}, left != null ? Tt('birlik ~{p1} gün dayanır', { p1: left }) : '')),
    ));

    if (!kid) {
      P.body.append(el('p.ar-note', {}, 'Ordu toplamak için bir krallığa yemin etmeli ya da kendi tacını ilan edip beyleri sancağına çekmelisin. Beyler çağrına nüfuzla uyar; bağımsız bir hanedanın nüfuzu yoktur.'));
      return;
    }
    // actions
    if (ms.length) P.body.append(el('div.ar-actions', {},
      el('button.sk-btn', { disabled: (clan.influence || 0) < A.BOOST_COST || st.cohesion >= 100, onclick: () => { if (A.boost(g)) { toast(`Beylere ziyafet verdin. Birlik +${A.BOOST_GAIN}.`, 'good'); ctx.refresh?.(); draw(); } }, tip: 'Beylere ziyafet, hil\'at ve ganimetten pay: ordunun birliği tazelenir.' }, Tt('Ziyafet ver · +{p1} birlik · {p2} nüfuz', { p1: A.BOOST_GAIN, p2: A.BOOST_COST })),
      el('button.sk-btn.danger', { onclick: () => { A.disband(g, 'Orduyu dağıttın. Beyler kendi işlerine döndü.'); ctx.refresh?.(); draw(); } }, 'Orduyu dağıt')));

    // members
    if (ms.length) {
      const list = el('div.ar-list');
      for (const q of ms) {
        const h = g.heroes[q.leader]; const c = g.clans[q.clan];
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        list.append(el('div.ar-row', {},
          h ? el('div.ar-row__pt', {}, ctx.heroPortrait(h, 52)) : null,
          el('div.ar-row__main', {}, el('b', {}, h?.name || '—'), el('span', {}, Tt('{p1} · ilişki {p2}', { p1: TXa(c?.name || ''), p2: h?.relation || 0 }))),
          el('div.ar-row__num', {}, el('b', {}, fmt(healthyCount(q))), el('span', {}, 'asker')),
          el('div.ar-row__num', {}, el('b', {}, fmt(partyPower(q, g))), el('span', {}, 'güç')),
          el('div.ar-row__num', {}, el('b', {}, d < 8 ? 'yanında' : `${Math.round(d)}`), el('span', {}, d < 8 ? '' : 'fersah geride')),
          el('button.sk-btn.small', { onclick: () => { A.release(g, q); toast(Tt('{p1} ordudan ayrıldı.', { p1: h?.name || 'Bey' })); ctx.refresh?.(); draw(); } }, 'Serbest bırak')));
      }
      P.body.append(el('h3.sk-section', {}, 'Sancağının altındakiler'), list);
    }

    // candidates
    const cands = A.candidates(g).filter(x => x.q.army !== p.id);
    const cl = el('div.ar-list');
    for (const { q, d, info } of cands.slice(0, 14)) {
      const h = g.heroes[q.leader]; const c = g.clans[q.clan];
      const btn = info.ok
        ? el('button.sk-btn.small.primary', { disabled: (clan.influence || 0) < info.cost, onclick: () => { const r = A.summon(g, q); if (r.ok) { toast(Tt('{p1} çağrına uydu ve yola çıktı.', { p1: h?.name }), 'good'); ctx.refresh?.(); draw(); } else toast(r.reason, 'war'); } }, Tt('Çağır · {p1} nüfuz', { p1: info.cost }))
        : el('span.ar-row__why', {}, info.reason);
      if (info.ok) tip(btn, () => breakdown('Çağrının bedeli (nüfuz)', info.rows, info.cost));
      cl.append(el('div.ar-row' + (info.ok ? '' : '.off'), {},
        h ? el('div.ar-row__pt', {}, ctx.heroPortrait(h, 52)) : null,
        el('div.ar-row__main', {}, el('b', {}, h?.name || '—'), el('span', {}, Tt('{p1} · ilişki {p2}', { p1: TXa(c?.name || ''), p2: h?.relation || 0 }))),
        el('div.ar-row__num', {}, el('b', {}, fmt(healthyCount(q))), el('span', {}, 'asker')),
        el('div.ar-row__num', {}, el('b', {}, fmt(partyPower(q, g))), el('span', {}, 'güç')),
        el('div.ar-row__num', {}, el('b', {}, `${Math.round(d)}`), el('span', {}, 'fersah')),
        btn));
    }
    P.body.append(el('h3.sk-section', {}, 'Çağrına uyabilecek beyler'), cands.length ? cl : el('p.ar-note', {}, Tt('{p1} beylerinden hiçbiri {p2} fersahlık çağrı menzilinde değil.', { p1: k?.name || 'Krallığının', p2: A.ARMY_RANGE })));
    P.body.append(el('p.ar-note', {}, 'Çağrılan beyler senin yanına gelir, senin hızınla yürür ve karşılaştığın her savaşa seninle girer. Kuşatmalarda ordunun tamamı surlara yüklenir. Bedel uzaklık, asker sayısı ve aranızdaki ilişkiye göre değişir.'));

    if (st.log?.length) {
      P.body.append(el('h3.sk-section', {}, 'Ordu defteri'), el('div.ar-log', {}, ...st.log.slice(0, 10).map(e => el('div', {}, el('span.muted', {}, (Tt('{p1}. gün ·', { p1: e.day }) + ' ')), e.text))));
    }
  };
  draw();
  return P;
}
