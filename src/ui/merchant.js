import { locale, tx } from '../i18n/index.js';
import { GOOD_IDS, GOODS } from '../data/goods.js';
import { renderShield } from '../gfx/heraldry.js';
import { playerCaravans } from '../sim/economy.js';
import {
  BOND, HOUSES, STORE, signContract, houseFor, setRoute, cancelRoute, openTown, localTown,
  storageUsed, openWarehouse, storeGoods, orderPrice, loadLimit,
} from '../sim/merchant.js';
import { el, clear, canvasCopy, fmt, toast } from './ui.js';
import { goodIcon } from './trade.js';
import { drawCaravan } from './caravanPrint.js';

const t = (tr, en) => locale().startsWith('en') ? en : tr;
const note = s => el('div.df-note', { text: s });
const money = n => fmt(n) + t(' altın', ' gold');
const goodName = id => tx(GOODS[id].name);
const field = (title, input) => el('label', {}, note(title), input);
const pick = (ids, name, value) => el('select', {}, ids.map(id => el('option', { value: id, selected: id === value }, name(id))));
const seal = i => canvasCopy(renderShield({ ...HOUSES[i], division: 'plain', chargeT: 'or' }, 96), 48, 48);
const houseName = i => t(HOUSES[i].name, ['Grain Factors', 'Weavers', 'Goldsmiths'][i]);
const btn = (caption, enabled, onclick) => el('button.sk-btn.small', { disabled: !enabled, onclick }, caption);

export function merchantPage(ctx, root, refresh) {
  const { g, sim } = ctx, m = g.player.merchant, town = localTown(g);
  const caravans = playerCaravans(g), place = id => g.settlements[id]?.name || '—';
  const act = ok => ok ? refresh() : toast(t('Emir uygulanamadı. Şartları yeniden denetle.', 'Order refused. Check the terms again.'), 'war');
  const art = el('canvas', { width: 640, height: 280, style: { width: '190px', height: 'auto' } });
  drawCaravan(art.getContext('2d'), g.seed);
  root.append(el('section.df-row.df-card', {}, art, el('div', { style: { flex: '1 1 240px' } },
    el('h3', {}, t('Yol ve yük', 'Roads and consignments') + ' · ' + caravans.length),
    note(caravans.length ? t('Alışlar kesenden çıkar. Fiyat tutmazsa kervan kapıda yarını bekler. Yoldaki yük yağmalanabilir.',
      'Purchases draw on your purse. Unfilled orders wait at the gate until tomorrow. Cargo can be lost on the road.')
      : t('Bir şehirde kervansaraya uğra ve ilk kervanını donat.', 'Outfit your first caravan at a town caravanserai.')),
    note(t('Emirle satılan mal · ', 'Goods sold on orders · ') + (m?.sold || 0)))));
  const towns = Object.values(g.settlements).filter(s => s.kind === 'town');
  const status = {
    road: t('Yolda', 'On the road'), blocked: t('Yol kapalı', 'Route blocked'), bought: t('Yüklendi', 'Loaded'),
    waitingBuy: t('Stok, fiyat veya altın bekliyor', 'Awaiting stock, price or funds'),
    waitingSell: t('Satış fiyatını bekliyor', 'Awaiting sale price'), sold: t('Satıldı', 'Sold'),
  };
  for (const p of caravans) {
    const r = p.route, card = el('section.df-card');
    const ids = towns.filter(s => openTown(g, s) || s.id === r?.from || s.id === r?.to)
      .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)).map(s => s.id);
    root.append(card);
    card.append(el('h3', {}, p.name), note(r ? [place(r.from), place(r.to), goodName(r.good) + ' ×' +
      (r.loaded ? p.cargo[r.good] : r.qty), status[r.status] || t('Emir verildi', 'Ordered')].join(' · ')
      : t('Serbest ticaret', 'Free trade')));
    if (p.lastStop) card.append(note(t('Son durak · ', 'Last stop · ') + place(p.lastStop.town) + ' · ' + money(p.lastStop.n)));
    if (ids.length >= 2) {
      const start = r?.from || (ids.includes(p.home) ? p.home : ids[0]);
      const from = pick(ids, place, start), to = pick(ids, place, r?.to || ids.find(id => id !== start));
      const good = pick(GOOD_IDS, goodName, r?.good || 'grain');
      from.disabled = good.disabled = !!r?.loaded;
      const numeric = (value, max) => el('input', { type: 'number', min: 1, max, value, style: { width: '6em' } });
      const qty = numeric(r?.qty || 12, loadLimit(p)), buy = numeric(r?.buy || 10, 9999), sell = numeric(r?.sell || 13, 9999);
      const warehouse = el('input', { type: 'checkbox', checked: !!r?.warehouse });
      const quote = el('div.df-row'), spec = () => ({ from: from.value, to: to.value, good: good.value,
        qty: +qty.value, buy: +buy.value, sell: +sell.value, warehouse: warehouse.checked });
      const apply = btn(t('Rotayı mühürle', 'Seal orders'), true, () => act(setRoute(g, p, spec())));
      const preview = () => {
        const o = spec(), a = g.settlements[o.from], b = g.settlements[o.to];
        warehouse.disabled = !m?.warehouses[o.from];
        if (warehouse.disabled) warehouse.checked = false;
        apply.disabled = a === b || (!r?.loaded && !openTown(g, a)) || !openTown(g, b) || ![qty, buy, sell].every(f => f.value && f.validity.valid);
        // Quotes never initialise missing stock on a legacy market.
        const price = (s, buying) => s.visited || s.id === p.lastTown || s.id === p.home
          ? money(orderPrice(g, sim, p, { ...s, market: { ...s.market } }, o.good, buying)) : '—';
        clear(quote).append(goodIcon(o.good, 32), note(t('Bugünkü fiyat', 'Today’s price') + ' · ' +
          price(a, true) + ' → ' + price(b, false)), note(t('Sefer başına en çok ', 'Spend at most ') + money(o.buy * o.qty)),
          note(t('Yük sınırı · ', 'Load limit · ') + loadLimit(p)));
      };
      from.onchange = to.onchange = qty.oninput = buy.oninput = sell.oninput = preview;
      good.onchange = () => {
        buy.value = GOODS[good.value].basePrice;
        sell.value = Math.ceil(+buy.value * 1.25);
        preview();
      };
      card.append(el('div.df-row', {}, field(t('Alış', 'Buy at'), from), field(t('Satış', 'Sell at'), to),
        field(t('Mal', 'Goods'), good), field(t('Adet', 'Units'), qty),
        field(t('En çok öde', 'Max buy'), buy), field(t('En az al', 'Min sale'), sell)),
        quote, el('div.df-row', {}, el('label', {}, warehouse, t(' Önce ambardan yükle', ' Load warehouse first')), apply,
          r ? btn(t('Serbest bırak', 'Free trade'), !r.loaded, () => act(cancelRoute(g, p))) : null));
      preview();
    } else card.append(note(t('İki açık pazar gerek.', 'Two open markets needed.')));
    if (!r) continue;
    if (r.loaded) card.append(note(t('Serbest ticaret için önce yükü sat. Yol kapanırsa satış şehrini değiştirebilirsin.',
      'Sell the cargo before resuming free trade. You can redirect it to another town.')));
    const i = houseFor(r.good), h = m.families[i];
    if (!m.contract && !(h.until > g.day)) card.append(el('div.df-row', {}, seal(i),
      note(houseName(i) + ' · ' + BOND.amount + ' × ' + goodName(r.good) + ' → ' + place(r.to) + ' · ' + BOND.days + t(' gün', ' days')),
      btn(t('Akit yap', 'Sign contract') + ' · ' + money(BOND.deposit), g.player.gold >= BOND.deposit && m.last?.day !== g.day, () => act(signContract(g, p)))));
  }

  root.append(el('h3', {}, t('Tüccar haneleri', 'Merchant houses')),
    note(t('Rakipler dört günde bir kazançlı hatlarında mal taşır. Akdi vaktinde tamamlarsan teminatın döner, 180 altın kazanırsın. Ortak hane 28 gün çekilir ve komisyon düşer. Süreyi kaçırırsan teminat yanar.',
      'Rivals trade on profitable routes every four days. Deliver on time for your deposit back and 180 gold. Your partner steps aside for 28 days and lowers fees. Miss the deadline and lose the deposit.')));
  const c = m?.contract;
  if (c) root.append(el('div.gold', {}, houseName(c.house) + ' · ' + place(c.from) + ' → ' + place(c.to) + ' · ' +
    goodName(c.good) + ' ' + c.done + '/' + BOND.amount + ' · ' + (c.due - g.day) + t(' gün kaldı', ' days left')));
  else if (m?.last) root.append(el('div.gold', {}, houseName(m.last.house) + ' · ' + (m.last.won
    ? t('Akit tamamlandı', 'Contract fulfilled') : t('Süre doldu', 'Contract expired'))));
  root.append(el('div.df-row', {}, HOUSES.map((_, i) => {
    const h = m?.families[i];
    return el('div.df-row.df-card', {}, seal(i), el('div', {}, el('b', {}, houseName(i)),
      note(h?.until > g.day ? t('Ortak · ', 'Partner · ') + (h.until - g.day) + t(' gün', ' days')
        : t('Rakip · ', 'Rival · ') + (h?.sold || 0) + t(' mal sattı', ' goods sold'))));
  })));

  root.append(el('h3', {}, t('Ambarlar', 'Warehouses')),
    note(t('Şehir kapısında ambar aç, mal bırak veya geri al. Hat emriyle buradan yüklenen mal için tekrar ödemezsin.',
      'At a town gate open a warehouse, deposit goods or withdraw them. Route orders can load stored goods at no further cost.')));
  if (town && !m?.warehouses[town.id]) root.append(btn(town.name + ' · ' + t('Ambar aç', 'Open warehouse') + ' · ' +
    money(STORE.price), g.player.gold >= STORE.price, () => act(openWarehouse(g, town.id))));
  for (const [id, store] of Object.entries(m?.warehouses || {})) {
    const used = storageUsed(store), here = town?.id === id;
    const card = el('div.df-card', {}, el('h3', {}, place(id) + ' · ' + used + '/' + STORE.cap));
    root.append(card);
    if (here) {
      const inv = g.player.inventory.goods;
      const goods = GOOD_IDS.filter(gid => inv[gid] >= 1 || store[gid]);
      for (const gid of goods) card.append(el('div.df-row', {}, goodIcon(gid),
        note(goodName(gid) + ' · ' + t('Heybe ', 'Pack ') + Math.floor(inv[gid] || 0) + t(' · Ambar ', ' · Store ') + (store[gid] || 0)),
        [1, 5].map(n => btn(t('Bırak ', 'Deposit ') + n, inv[gid] >= n && used + n <= STORE.cap,
          () => act(storeGoods(g, id, gid, n)))),
        [1, 5].map(n => btn(t('Al ', 'Take ') + n, store[gid] >= n, () => act(storeGoods(g, id, gid, -n))))));
    } else card.append(note(Object.entries(store).map(([gid, count]) => goodName(gid) + ' ×' + count).join(' · ')));
  }
}
