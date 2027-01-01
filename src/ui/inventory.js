// Sancak — inventory (I): everything the company carries on one sheet, like a saddlebag tipped out on
// a cloak: trade goods and provisions with weight and worth, the bag of gear, and what each hero wears.
import { present } from '../sim/presence.js';
import { t as Tt, locale } from '../i18n/index.js';
import { ITEMS, itemPower } from '../data/items.js';
import { SLOTS, SLOT_NAMES, slotAccepts, equipItem, unequip, heroArmor, playerHero, playerParty, biomeHere, foodDaysText } from '../sim/player.js';
import { inventorySummary, dropGood, CAT_NAME, canButcher, butcher, BUTCHER } from '../sim/inventory.js';
import { overloadFactor } from '../sim/load.js';
import { foodRows } from '../sim/realism.js';
import { goodIcon, itemIcon, ensureTradeCss, loadExplanation } from './trade.js';
import { TYPE_LABEL, keyStat, slotFor, slotLabel } from './character.js';
import { ATTIRE, attireOf } from '../sim/attire.js';

const HAS_DOM = typeof window !== 'undefined' && typeof document !== 'undefined';
const UI = HAS_DOM ? await import('./ui.js') : null;
let open = null;

function ensureCss() {
  if (!HAS_DOM) return;
  for (const name of ['panels-character', 'panels-inventory']) {
    if (document.querySelector(`link[data-sk="${name}"]`)) continue;
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `css/${name}.css`; l.dataset.sk = name;
    document.head.append(l);
  }
  ensureTradeCss && ensureTradeCss();
}

// heroes whose gear the player may change: the player and companions riding with the company
function wearers(g) {
  const list = [playerHero(g)];
  for (const id of g.player.companions || []) { const h = g.heroes[id]; if (present(g, h)) list.push(h); }
  return list.filter(Boolean);
}

export function isInventoryOpen() { return !!(open && open.root.isConnected); }

export function openInventory(ctx) {
  if (!HAS_DOM || !UI) return null;
  if (isInventoryOpen()) { open.close(); return null; }
  ensureCss();
  const { el, clear, fmt, panel, tip, bar, choice, toast } = UI;
  const g = ctx.g; if (!g?.player) return null;
  const pn = panel('Envanter', { wide: true, cls: 'skinv', sub: 'Heybeleri döküp tek tek saydığında', onClose: () => { if (open === pn) open = null; } });
  open = pn;
  let heroId = g.player.heroId, selSlot = null, filter = 'all';
  const changed = () => { try { ctx.refresh && ctx.refresh(); } catch (e) { console.error(e); } render(); };

  function head(sum) {
    const pct = sum.capacity ? sum.weight / sum.capacity : 0;
    const fd = sum.foodDays;
    return el('div.skinv-head', {},
      el('div.skinv-stat', {}, el('span', {}, 'Kese'), el('b.gold', {}, Tt('{p1} altın', { p1: fmt(g.player.gold) }))),
      el('div.skinv-stat.load', { tip: () => el('div', {}, el('b', {}, 'Yük'), el('div', {}, `${fmt(Math.round(sum.weight))} / ${fmt(sum.capacity)} kg`), el('div.muted', {}, loadExplanation()), el('div.muted', {}, 'Sınırı aşınca bölük yavaşlar: %10 fazlası %5, yarısı kadar fazlası %25 yavaşlatır, en fazla %40.')) },
        el('span', {}, 'Yük'), el('div.skinv-bar', {}, bar(sum.weight, sum.capacity, sum.over ? 'red' : pct > 0.85 ? '' : 'green')),
        el('b', { class: sum.over ? 'neg' : '' }, `${fmt(Math.round(sum.weight))} / ${fmt(sum.capacity)} kg`),
        sum.over ? el('em.skinv-slow', {}, Tt('bölük %{p1} yavaş', { p1: Math.round((1 - overloadFactor(sum.weight, sum.capacity)) * 100) })) : null),
      el('div.skinv-stat', { tip: () => { const pp = playerParty(g), rows = foodRows(g, pp, biomeHere(g, pp)); return el('div', {}, el('div', {}, g.player.enlisted ? (locale().startsWith('en') ? 'Your lord provides meals. These are your own reserves after service.' : 'Hizmette iaşe beyden. Bu erzak, ayrıldığında bölüğünde kalır.') : 'Bölüğün ve esirlerin bu erzakla kaç gün doyar.'), ...rows.map(([l, f]) => el('div.muted', {}, Tt('{p1}: tüketim {p2}%{p3}', { p1: l, p2: f > 1 ? '+' : '−', p3: Math.round(Math.abs(f - 1) * 100) }))), el('div.muted', {}, 'Balık, üzüm ve tereyağı sıcakta bozulur; tuz balığı ve eti korur.')); } }, el('span', {}, 'Erzak'), el('b', { class: g.player.enlisted ? '' : fd < 3 ? 'neg' : fd < 7 ? 'gold' : 'pos' }, foodDaysText(fd))),
      el('div.skinv-stat', { tip: 'Malların bildiğin pazar fiyatlarıyla, eşyaların demirci fiyatıyla tahmini değeri.' }, el('span', {}, 'Değer'), el('b', {}, Tt('≈ {p1} altın', { p1: fmt(sum.goodsValue + sum.itemsValue) }))));
  }

  function goodsCol(sum) {
    const col = el('section.skinv-col.goods', {}, el('div.skch-mini', {}, Tt('Mallar · ≈ {p1} altın', { p1: fmt(sum.goodsValue) })));
    if (!sum.goods.length) { col.append(el('div.muted.skinv-empty', {}, 'Torban boş. Pazarlardan mal ve erzak alabilirsin.')); return col; }
    let cat = null;
    for (const r of sum.goods) {
      if (r.category !== cat) { cat = r.category; col.append(el('div.skinv-cat', {}, CAT_NAME[cat] || cat)); }
      col.append(el('div.skinv-grow', {
        tip: () => el('div', {}, el('h4', {}, r.name), r.desc ? el('i.muted', {}, r.desc) : null,
          el('div', { style: { marginTop: '.3rem' } }, Tt('Birim ≈ {p1} altın {p2}', { p1: fmt(r.unit), p2: r.seen ? Tt('({p1} pazarın ortalaması)', { p1: r.seen }) : '(olağan fiyat)' })),
          r.best ? el('div', {}, Tt('En iyi fiyat: {p1}, {p2} altın', { p1: r.best.name, p2: fmt(r.best.price) })) : null),
      },
        goodIcon(r.id, 26),
        el('div.skinv-grow__n', {}, el('b', {}, r.name), el('span', {}, `${fmt(r.weight)} kg`)),
        el('div.skinv-grow__c', {}, `×${fmt(r.count)}`),
        el('div.skinv-grow__v', {}, `≈ ${fmt(r.value)}`),
        canButcher(r.id) ? el('button.skinv-cut', { title: 'Kes, etini ayır', onclick: async e => {
          e.stopPropagation();
          const b = BUTCHER[r.id], gives = [`${b.meat} et`, b.hides ? `${b.hides} deri` : null, b.wool ? Tt('{p1} yün', { p1: b.wool }) : null].filter(Boolean).join(', ');
          const warn = b.morale && playerHero(g)?.culture !== 'steppe' ? '<p class="neg">Adamların at etine burun kıvırır; moral düşer.</p>' : '';
          const v = await choice(`${r.name} kesilsin mi?`, Tt('<p>Her biri {p1} eder. Et tuzlanmazsa sıcakta çabuk bozulur.</p>{p2}', { p1: gives, p2: warn }),
            [{ label: 'Birini kes', value: 1, primary: true }, ...(r.count > 1 ? [{ label: r.count > 5 ? 'Beşini kes' : `Hepsini kes (${r.count})`, value: Math.min(5, r.count) }] : []), { label: 'Vazgeç', value: 0 }]);
          if (!v) return;
          const res = butcher(g, r.id, v, playerParty(g));
          if (res) { ctx.audio?.sfx?.('click'); toast(`${res.word}: ${fmt(res.got.meat || 0)} et${res.got.hides ? `, ${fmt(res.got.hides)} deri` : ''}${res.got.wool ? Tt(', {p1} yün', { p1: fmt(res.got.wool) }) : ''}.${res.morale ? ' Adamlar söylendi.' : ''}`, res.morale ? 'war' : 'good'); ctx.refresh && ctx.refresh(); changed(); }
        } }, 'Kes') : el('span'),
        el('button.skinv-drop', { title: 'Yere bırak', onclick: async e => {
          e.stopPropagation();
          const v = await choice(Tt('{p1} bırakılsın mı?', { p1: r.name }), Tt('<p>Elinde {p1} birim var ({p2} kg). Bıraktığın mal geri gelmez.</p>', { p1: fmt(r.count), p2: fmt(r.weight) }),
            [{ label: 'Hepsini bırak', value: r.count, danger: true }, ...(r.count > 1 ? [{ label: locale().startsWith('en') ? 'Drop one' : 'Birini bırak', value: 1 }] : []), ...(r.count > 10 ? [{ label: 'Yarısını bırak', value: Math.floor(r.count / 2) }] : []), { label: 'Vazgeç', value: 0, primary: true }]);
          if (v) { dropGood(g, r.id, v); toast(Tt('{p1} {p2} yolda kaldı.', { p1: fmt(v), p2: r.name })); changed(); }
        } }, '×')));
    }
    return col;
  }

  function bagCol(sum, h) {
    const FILTERS = [['all', 'Tümü', () => true], ['weapon', 'Silah', it => ['1h', '2h', 'polearm', 'bow', 'xbow', 'throw', 'ammo', 'shield'].includes(it.type)], ['armor', 'Zırh', it => ['head', 'body', 'hands', 'legs', 'cape'].includes(it.type)], ['mount', 'Binek', it => ['horse', 'harness'].includes(it.type)]];
    const fdef = FILTERS.find(f => f[0] === filter) || FILTERS[0];
    const shown = sum.items.filter(x => selSlot ? slotAccepts(selSlot, x.it) : fdef[2](x.it)).sort((a, b) => itemPower(b.it) - itemPower(a.it));
    const col = el('section.skinv-col.bag', {}, el('div.skch-mini', {}, Tt('Heybe · ≈ {p1} altın', { p1: fmt(sum.itemsValue) })),
      selSlot ? el('div.skch-inv__slot', {}, el('span', {}, Tt('{p1} yuvasına uyanlar', { p1: SLOT_NAMES[selSlot] })), el('button.sk-btn.small', { onclick: () => { selSlot = null; filter = 'all'; render(); } }, 'Tümünü göster'))
        : el('div.skch-seg', {}, FILTERS.map(([id, lab]) => el('button' + (filter === id ? '.on' : ''), { onclick: () => { filter = id; render(); } }, lab))));
    if (!shown.length) col.append(el('div.muted.skinv-empty', {}, sum.items.length ? 'Buna uyan eşya yok.' : 'Heybende eşya yok. Demircilerden alabilir, savaşlardan toplayabilirsin.'));
    const eq = h.equip || {};
    for (const x of shown) {
      const target = slotFor(h, x.it, selSlot); const cur = target ? ITEMS[eq[target]] : null;
      const delta = cur ? +(itemPower(x.it) - itemPower(cur)).toFixed(1) : itemPower(x.it);
      col.append(el('div.skch-irow.t' + Math.min(6, x.it.tier), { tip: () => el('div', {}, el('h4', {}, x.it.name), el('div.muted', {}, `${TYPE_LABEL[x.it.type] || x.it.type} · ${keyStat(x.it)}`), el('div', {}, Tt('{p1} kg · {p2} altın', { p1: x.it.weight, p2: fmt(x.it.price) })), cur ? el('div.muted', {}, Tt('Şu an: {p1}', { p1: cur.name })) : null) },
        el('div.skinv-ic', {}, itemIcon(x.id, 28)),
        el('div.skch-irow__n', {}, el('b', {}, x.it.name, x.count > 1 ? el('small', {}, ` ×${x.count}`) : null), el('span', {}, `${TYPE_LABEL[x.it.type] || ''} · ${keyStat(x.it)} · ${fmt(x.weight)} kg`)),
        el('div.skch-irow__d' + (delta > 0 ? '.pos' : delta < 0 ? '.neg' : ''), {}, delta ? (delta > 0 ? '▲ ' : '▼ ') + Math.abs(delta) : '='),
        el('button.sk-btn.small', { disabled: target ? null : true, onclick: () => { h.equip ||= {}; if (target && equipItem(g, h.id, target, x.id)) changed(); } }, cur ? 'Değiştir' : 'Kuşan')));
    }
    return col;
  }

  function gearCol(h) {
    const eq = h.equip || {};
    const who = wearers(g);
    const col = el('section.skinv-col.gear', {},
      el('div.skch-mini', {}, 'Kuşam'),
      who.length > 1 ? el('div.skch-seg.skinv-who', {}, who.map(x => el('button' + (x.id === h.id ? '.on' : ''), { 'aria-pressed': String(x.id === heroId), style: { overflowWrap: 'anywhere' }, onclick: () => { heroId = x.id; selSlot = null; render(); } }, x.id === g.player.heroId ? 'Sen' : x.name))) : null,
      el('div.skinv-stats', {}, el('span', {}, Tt('Zırh {p1}', { p1: fmt(heroArmor(h)) })), el('span', {}, Tt('Güç {p1}', { p1: fmt(h.power || 0) })),
        el('span', {}, `${SLOTS.reduce((a, s) => a + (ITEMS[eq[s]]?.weight || 0), 0).toFixed(1)} kg`)),
      h.id === g.player.heroId ? seenLine(g, h) : null);
    for (const s of SLOTS) {
      const it = ITEMS[eq[s]];
      col.append(el('div.skch-slot' + (it ? '.full' : '') + (selSlot === s ? '.on' : '') + '.t' + Math.min(6, it?.tier ?? 0), {
        tip: it ? `${it.name} · ${keyStat(it)}` : Tt('{p1}: tıklayınca heybede buna uyanlar listelenir', { p1: SLOT_NAMES[s] }),
        onclick: () => { selSlot = selSlot === s ? null : s; render(); pn.body.querySelector(`[data-slot="${s}"]`)?.focus({ preventScroll: true }); },
        oncontextmenu: e => { e.preventDefault(); if (it && unequip(g, h.id, s)) changed(); },
      },
        el('div.skch-slot__ic', {}, it ? itemIcon(eq[s], 30) : el('span.skinv-slotk', {}, SLOT_NAMES[s].slice(0, 1))),
        slotLabel(s, it, selSlot === s),
        it ? el('div.skch-slot__st', {}, `${SLOT_NAMES[s]} · ${keyStat(it)}`) : null,
        it ? el('button.skch-slot__x', { title: 'Çıkar', onclick: e => { e.stopPropagation(); if (unequip(g, h.id, s)) changed(); } }, '×') : null));
    }
    col.append(el('div.muted.skinv-foot', {}, 'Bir yuvaya tıkla, heybede ona uyanlar kalsın. Sağ tık ya da × çıkarır.'));
    return col;
  }

  function render() {
    const h = g.heroes[heroId] || playerHero(g);
    const sum = inventorySummary(g);
    const positions = Array.from(pn.body.querySelectorAll('.skinv-grid,.skinv-col'), node => node.scrollTop);
    clear(pn.body);
    pn.body.append(head(sum), el('div.skinv-grid', {}, goodsCol(sum), bagCol(sum, h), gearCol(h)));
    pn.body.querySelectorAll('.skinv-grid,.skinv-col').forEach((node, i) => { node.scrollTop = positions[i] || 0; });
  }
  render();
  return pn;
}

// one line under the gear: how strangers read you from what you wear
export function seenLine(g, h) {
  const { el } = UI;
  const a = ATTIRE[attireOf(g, h)];
  return el('div.skinv-seen', { tip: 'Pejmürde giyinenlerden kapıda hesap sorulur, pazarda malı ucuza istenir; soylu kılıklıya yol açılır ama fiyat yükselir. Kılık gizlice sızmayı da etkiler.' }, el('i', {}, 'Seni nasıl görüyorlar: '), el('b', {}, a.name), ' · ', a.seen);
}
