import { locale, tx } from '../i18n/index.js';
import { GOOD_IDS, GOODS } from '../data/goods.js';
import { renderShield } from '../gfx/heraldry.js';
import { playerCaravans } from '../sim/economy.js';
import {
  BOND, HOUSES, STORE, signContract, houseFor, setRoute, cancelRoute, openTown, localTown,
  storageUsed, openWarehouse, storeGoods, orderPrice, loadLimit,
} from '../sim/merchant.js';
import { el, clear, canvasCopy, fmt, toast, choice } from './ui.js';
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
// A warehouse transfer refreshes the page, but should not erase the orders
// currently being drafted for this caravan (or a different one).
const ordersByPage = new WeakMap();

export function merchantPage(ctx, root, refresh) {
  const { g, sim } = ctx, m = g.player.merchant, town = localTown(g);
  if (!ordersByPage.has(root)) ordersByPage.set(root, new Map());
  const drafts = ordersByPage.get(root);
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
      const saved = drafts.get(p.id);
      const d = saved && saved.route === r && ids.includes(saved.from) && ids.includes(saved.to) ? saved : r;
      const start = d?.from || (ids.includes(p.home) ? p.home : ids[0]);
      const from = pick(ids, place, start), to = pick(ids, place, d?.to || ids.find(id => id !== start));
      const good = pick(GOOD_IDS, goodName, d?.good || 'grain');
      from.disabled = good.disabled = !!r?.loaded;
      const numeric = (value, max) => el('input', { type: 'number', min: 1, max, value, style: { width: '6em' } });
      const qty = numeric(d?.qty ?? 12, loadLimit(p)), buy = numeric(d?.buy ?? 10, 9999), sell = numeric(d?.sell ?? 13, 9999);
      const warehouse = el('input', { type: 'checkbox', checked: !!d?.warehouse });
      const quote = el('div.df-row', { 'aria-live':'polite' }), spec = () => ({ from: from.value, to: to.value, good: good.value,
        qty: +qty.value, buy: +buy.value, sell: +sell.value, warehouse: warehouse.checked });
      const apply = btn(t('Rotayı mühürle', 'Seal orders'), true, () => {
        const ok = setRoute(g, p, spec());
        if (ok) drafts.delete(p.id);
        act(ok);
      });
      const preview = event => {
        warehouse.disabled = !m?.warehouses?.[from.value];
        if (warehouse.disabled) warehouse.checked = false;
        const o = spec(), a = g.settlements[o.from], b = g.settlements[o.to];
        if (event) drafts.set(p.id, { ...o, route: r, qty: qty.value, buy: buy.value, sell: sell.value });
        const valid = [qty, buy, sell].every(f => f.value && f.validity.valid);
        const reason = a === b ? t('İki farklı şehir seç.', 'Choose two different towns.')
          : (!r?.loaded && !openTown(g, a)) || !openTown(g, b) ? t('Kapalı pazar yerine açık bir şehir seç.', 'Replace the closed market with an open town.')
            : !valid ? t('Tam sayı gir. Yük sınırına ve 1–9.999 fiyat aralığına dikkat et.', 'Use whole numbers within the load limit and prices from 1 to 9,999.') : '';
        apply.disabled = !!reason;
        // Quotes never initialise missing stock on a legacy market.
        const price = (s, buying) => s.visited || s.id === p.lastTown || s.id === p.home
          ? money(orderPrice(g, sim, p, { ...s, market: { ...s.market } }, o.good, buying)) : '—';
        const stock = o.warehouse ? m?.warehouses?.[o.from]?.[o.good] || 0 : 0;
        clear(quote).append(goodIcon(o.good, 32), note(t('Bugünkü fiyat', 'Today’s price') + ' · ' +
          price(a, true) + ' → ' + price(b, false)), note(t('Yük sınırı · ', 'Load limit · ') + loadLimit(p)));
        if (reason) quote.append(el('strong.gold', {}, reason));
        else {
          if (o.warehouse) quote.append(note(t('Ambardan ', 'From warehouse ') + Math.min(stock, o.qty)));
          quote.append(note(t('Bu stokla sonraki alış en çok ', 'Next purchase at current stock, up to ') +
            money(o.buy * Math.max(0, o.qty - stock))));
          const contract = m?.contract;
          if (contract && r && ['from','to','good'].every(k=>contract[k]===r[k]) &&
              ['from','to','good'].some(k=>contract[k]!==o[k]))
            quote.append(el('strong.gold',{},t('Yeni rota açık akdine sayılmaz.', 'This new route will not count towards the active contract.')));
        }
      };
      from.onchange = to.onchange = warehouse.onchange = qty.oninput = buy.oninput = sell.oninput = preview;
      good.onchange = e => {
        buy.value = GOODS[good.value].basePrice;
        sell.value = Math.ceil(+buy.value * 1.25);
        preview(e);
      };
      card.append(el('div.df-row', {}, field(t('Alış', 'Buy at'), from), field(t('Satış', 'Sell at'), to),
        field(t('Mal', 'Goods'), good), field(t('Adet', 'Units'), qty),
        field(t('En çok öde', 'Max buy'), buy), field(t('En az al', 'Min sale'), sell)),
        quote, el('div.df-row', {}, el('label', {}, warehouse, t(' Önce ambardan yükle', ' Load warehouse first')), apply,
          r ? btn(t('Serbest bırak', 'Free trade'), !r.loaded, () => {
            const ok = cancelRoute(g, p);
            if (ok) drafts.delete(p.id);
            act(ok);
          }) : null));
      preview();
    } else card.append(note(t('İki açık pazar gerek.', 'Two open markets needed.')));
    if (!r) continue;
    if (r.loaded) card.append(note(t('Serbest ticaret için önce yükü sat. Yol kapanırsa satış şehrini değiştirebilirsin.',
      'Sell the cargo before resuming free trade. You can redirect it to another town.')));
    const i = houseFor(r.good), h = m?.families?.[i];
    if (h && !m.contract && !(h.until > g.day)) {
      const terms = place(r.from) + ' → ' + place(r.to) + ' · ' + BOND.amount + ' × ' + goodName(r.good) + ' · ' + BOND.days + t(' gün', ' days');
      const sign = t('Akit yap', 'Sign contract') + ' · ' + money(BOND.deposit);
      const open = openTown(g,g.settlements[r.from]) && openTown(g,g.settlements[r.to]);
      card.append(el('div.df-row', {}, seal(i), note(houseName(i) + ' · ' + terms),
        btn(sign, open && g.player.gold >= BOND.deposit && m.last?.day !== g.day, async () => {
          const confirm = await choice(houseName(i), el('div',{},el('b',{},terms),
            el('p',{},t('Yalnız mühürlü rota geçerli. Süre aşılırsa teminat yanar.',
              'Only the sealed route counts. Miss the deadline and the deposit is lost.'))),
            [{label:sign,value:true},{label:t('Vazgeç','Cancel'),value:false}]);
          if (confirm) act(p.route===r && signContract(g,p));
        }), !open ? note(t('İki pazarın da açık olması gerek.','Both markets must be open.')) : null));
    }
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
      for (const gid of goods) {
        const transfer = n => {
          const label = (n>0 ? t('Bırak ', 'Deposit ') : t('Al ', 'Take ')) + Math.abs(n);
          const allowed = n>0 ? inv[gid] >= n && used + n <= STORE.cap : store[gid] >= -n;
          return el('button.sk-btn.small', { disabled:!allowed, dataset:{focus:'store-'+id+'-'+gid+'-'+n},
            'aria-label':label+' · '+goodName(gid), onclick:()=>act(storeGoods(g,id,gid,n)) }, label);
        };
        card.append(el('div.df-row', {}, goodIcon(gid),
        note(goodName(gid) + ' · ' + t('Heybe ', 'Pack ') + Math.floor(inv[gid] || 0) + t(' · Ambar ', ' · Store ') + (store[gid] || 0)),
          [1,5,-1,-5].map(transfer)));
      }
    } else card.append(note(Object.entries(store).map(([gid, count]) => goodName(gid) + ' ×' + count).join(' · ')));
  }
}
