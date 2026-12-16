// Sancak — ownership screens: the town's workshop ledger (buy, upgrade, convert, sell) and the
// caravanserai (outfit and send off your own caravans, watch them on the roads).
import { t as Tt, locale } from '../i18n/index.js';
import { el, panel, toast, fmt, clear, choice } from './ui.js';
import { WORKSHOPS, WORKSHOP_INDEX, GOODS } from '../data/goods.js';
import {
  ensureWorkshops, workshopEstimate, workshopPrice, upgradeCost, convertCost, buyWorkshop, sellWorkshop,
  upgradeWorkshop, convertWorkshop, playerWorkshops, maxWorkshops, MAX_WS_LEVEL,
  CARAVAN_KINDS, playerCaravans, maxCaravans, launchCaravan, disbandCaravan, caravanProfitMul, recentIncome,
  canCaptain, caravanCaptain,
} from '../sim/economy.js';
import { troopCount } from '../sim/game.js';

let cssDone = false;
function css() { if (cssDone) return; cssDone = true; if (document.querySelector('link[data-sk="commerce"]')) return; document.head.append(el('link', { rel: 'stylesheet', href: 'css/commerce.css' })); }

const WS_ICON = { brewery: '⚱', winery: '❖', tannery: '◈', wool_weaver: '⌘', velvet_weaver: '✦', linen_weaver: '❋', pottery: '⚱', smithy: '⚒', wood_workshop: '⌂', olive_press: '✧', silversmith: '◇', meadery: '✶' };
const goodsLine = list => list.map(x => `${x.n}× ${Tt(GOODS[x.good]?.name || x.good)}`).join(' + ');

// a tiny sparkline of the last fortnight's takings
function spark(hist = []) {
  const W = 110, H = 26, c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2; c.style.width = W + 'px'; c.style.height = H + 'px'; c.className = 'sk-ws__spark';
  const x = c.getContext('2d'); x.scale(2, 2);
  if (!hist.length) { x.fillStyle = 'rgba(233,223,198,.25)'; x.font = '10px serif'; x.fillText(Tt('kayıt yok'), 4, 16); return c; }
  const mx = Math.max(30, ...hist.map(Math.abs));
  x.strokeStyle = 'rgba(233,223,198,.18)'; x.beginPath(); x.moveTo(0, H / 2); x.lineTo(W, H / 2); x.stroke();
  const bw = W / 14;
  hist.forEach((v, i) => { const h = (v / mx) * (H / 2 - 2); x.fillStyle = v >= 0 ? '#5f9a86' : '#a33a2a'; x.fillRect(i * bw + 1, v >= 0 ? H / 2 - h : H / 2, bw - 2, Math.abs(h)); });
  return c;
}

export function openWorkshops(ctx, s, onChange) {
  css();
  const g = ctx.g, sim = ctx.sim;
  ensureWorkshops(g, s);
  const P = panel(Tt('{p1} Atölyeleri', { p1: s.name }), { wide: true, sub: 'Zanaat, sermaye ve sabır' });
  function owner(w) {
    if (w.owner === 'player') return el('span.sk-chip.gold', {}, 'Senin');
    const n = (s.notables || []).find(x => x.id === w.owner);
    return el('span.muted', {}, n ? n.name : 'Lonca');
  }
  function draw() {
    clear(P.body);
    const mine = playerWorkshops(g);
    P.body.append(el('p.sk-ws__lead', {},
      Tt('Bir atölye ham maddeyi pazardan alır, işler ve ürünü yine aynı pazara satar. Kârı, girdilerin bu şehirde ucuz, ürünün pahalı olmasına bağlıdır.') + ' ',
      el('b', {}, `${mine.length}/${maxWorkshops(g)}`), ' ', Tt('atölyen var (hanedan katmanınla artar).')));
    const grid = el('div.sk-ws__grid');
    for (const w of s.workshops) {
      const def = WORKSHOP_INDEX[w.type];
      const est = workshopEstimate(sim, s, w);
      const isMine = w.owner === 'player';
      const card = el('div.sk-ws', { class: isMine ? 'mine' : '' },
        el('div.sk-ws__ico', {}, WS_ICON[w.type] || '⚙'),
        el('div.sk-ws__main', {},
          el('div.sk-ws__name', {}, def.name, el('span.sk-ws__lv', {}, ' ' + '✦'.repeat(w.level || 1) + '✧'.repeat(MAX_WS_LEVEL - (w.level || 1)))),
          el('div.sk-ws__desc', {}, def.desc),
          el('div.sk-ws__flow', {}, el('span', {}, goodsLine(def.inputs)), el('span.arr', {}, ' ⟶ '), el('span', {}, goodsLine(def.outputs)), el('span.muted', {}, (' ' + Tt('(×{p1}/gün)', { p1: w.level || 1 })))),
          el('div.sk-ws__row', {}, owner(w),
            el('span', { class: 'sk-ws__est ' + (est.profit >= 0 ? 'pos' : 'neg') }, Tt('Tahmini: {p1}{p2}/gün', { p1: est.profit >= 0 ? '+' : '', p2: fmt(est.profit) })),
            est.short.length ? el('span.sk-chip.red', {}, Tt('Eksik: {p1}', { p1: est.short.map(gid => Tt(GOODS[gid]?.name || gid)).join(', ') })) : null,
            isMine && w.idle ? el('span.sk-chip.red', { tip: 'Zarar eden bir günü karşılayacak paran yok. Kesen dolunca usta kapıyı yeniden açar.' }, 'Durdu') : null),
          el('div.sk-ws__row', {}, el('span.muted', {}, 'Son 14 gün'), spark(w.history || []))),
        el('div.sk-ws__acts', {}, ...actions(w)));
      grid.append(card);
    }
    P.body.append(grid);
    if (mine.length) {
      P.body.append(el('div.sk-section', {}, 'Tüm atölyelerin'),
        el('div.sk-ws__mine', {}, mine.map(({ s: t, w }) => el('div.sk-ws__mini', {}, el('b', {}, WORKSHOP_INDEX[w.type].name), el('span.muted', {}, ' · ' + t.name), el('span', { class: (w.lastProfit || 0) >= 0 ? 'pos' : 'neg' }, ` ${(w.lastProfit || 0) >= 0 ? '+' : ''}${fmt(w.lastProfit || 0)}`)))));
    }
  }
  function actions(w) {
    const out = [];
    if (w.owner === 'player') {
      if ((w.level || 1) < MAX_WS_LEVEL) out.push(el('button.sk-btn.small.green', { onclick: () => act(upgradeWorkshop(g, s, w), 'Atölye büyütüldü.') }, Tt('Büyüt ({p1})', { p1: fmt(upgradeCost(g, s, w)) })));
      out.push(el('button.sk-btn.small', { onclick: () => convert(w) }, 'Dönüştür…'));
      out.push(el('button.sk-btn.small.danger', { onclick: async () => {
        const price = Math.round(workshopPrice(g, s, w) * 0.7);
        const v = await choice('Atölyeyi sat', Tt('<p>{p1} loncaya <b>{p2}</b> altına devredilecek.</p>', { p1: WORKSHOP_INDEX[w.type].name, p2: fmt(price) }), [{ label: 'Sat', value: 'y', danger: true }, { label: 'Vazgeç', value: 'n' }]);
        if (v === 'y') act(sellWorkshop(g, s, w), Tt('Atölye satıldı: +{p1} altın.', { p1: fmt(price) }));
      } }, 'Sat'));
    } else {
      const price = workshopPrice(g, s, w);
      out.push(el('button.sk-btn.small.primary', { disabled: g.player.gold < price ? true : null, onclick: async () => {
        const v = await choice('Atölye satın al', Tt('<p>{p1} için <b>{p2}</b> altın ödeyeceksin. Kâr ya da zarar her gün hazinene işler.</p>', { p1: WORKSHOP_INDEX[w.type].name, p2: fmt(price) }), [{ label: 'Satın al', value: 'y', primary: true }, { label: 'Vazgeç', value: 'n' }]);
        if (v === 'y') act(buyWorkshop(g, s, w), 'Atölye artık senin. Ustalar yeni efendilerini selamlıyor.');
      } }, Tt('Satın al ({p1})', { p1: fmt(price) })));
    }
    return out;
  }
  function act(r, okText) {
    if (!r.ok) return toast(r.why, 'war');
    toast(okText, 'good'); ctx.audio?.sfx?.('coins'); ctx.refresh(); onChange && onChange(); draw();
  }
  async function convert(w) {
    const opts = WORKSHOPS.filter(d => d.id !== w.type && !s.workshops.some(x => x !== w && x.type === d.id)).map(d => {
      const est = workshopEstimate(sim, s, { level: 1, owner:'player' }, d.id);
      return { profit: est.profit, label: Tt('{p1} {p2} · {p3}{p4}/gün · {p5} altın', { p1: WS_ICON[d.id] || '', p2: Tt(d.name), p3: est.profit >= 0 ? '+' : '', p4: est.profit, p5: fmt(convertCost(g, s, w, d.id)) }), value: d.id };
    }).sort((a, b) => b.profit - a.profit);
    opts.push({ label: 'Vazgeç', value: null });
    const to = await choice('Atölyeyi dönüştür', '<p>Tezgâhlar sökülür, yenileri kurulur. Seviye bire düşer.</p>', opts);
    if (to) act(convertWorkshop(g, s, w, to), 'Atölye dönüştürüldü.');
  }
  draw();
  return P;
}

// ------------------------------------------------------------------ caravanserai
export function openCaravanserai(ctx, s, onChange) {
  css();
  const g = ctx.g, sim = ctx.sim;
  const P = panel('Kervansaray', { wide: true, sub: Tt('{p1} · yol, yük, kâr', { p1: s.name }) });
  let pickKind = 'small', captain = null;
  function draw() {
    clear(P.body);
    const mine = playerCaravans(g);
    P.body.append(el('p.sk-ws__lead', {},
      Tt('Kendi kervanın şehir şehir dolaşır, ucuz aldığını pahalı satar ve her durakta kârını hazinene yollar. Haydutlara ya da düşman beylerine yakalanırsa her şey kaybolur.') + ' ',
      el('b', {}, `${mine.length}/${maxCaravans(g)}`), ' ', Tt('kervanın var.')));
    const kinds = el('div.sk-cv__kinds', {}, CARAVAN_KINDS.map(k => el('button.sk-cv__kind', { class: pickKind === k.id ? 'on' : '', onclick: () => { pickKind = k.id; draw(); } },
      el('div.sk-cv__kn', {}, k.name), el('div.sk-cv__kp', {}, Tt('{p1} altın', { p1: fmt(k.cost) })), el('div.muted', {}, Tt('{p1} muhafız · {p2} altınlık ilk yük', { p1: k.guards + k.veterans, p2: fmt(k.cargo) })), el('div.sk-cv__kd', {}, k.desc))));
    const comps = g.player.companions.map(id => g.heroes[id]).filter(h => canCaptain(g, h));
    if (captain && !comps.some(h => h.id === captain)) captain = null;
    const capSel = el('div.sk-cv__caps', {},
      el('button.sk-cv__cap', { class: !captain ? 'on' : '', onclick: () => { captain = null; draw(); } }, el('b', {}, 'Kiralık kervanbaşı'), el('div.muted', {}, Tt('Ticaret {p1}', { p1: 0 }))),
      comps.map(h => el('button.sk-cv__cap', { class: captain === h.id ? 'on' : '', onclick: () => { captain = h.id; draw(); } }, ctx.heroPortrait ? ctx.heroPortrait(h, 34) : null, el('div', {}, el('b', {}, h.name), el('div.muted', {}, Tt('Ticaret {p1} · kâr ×{p2}', { p1: h.skills?.trade || 0, p2: (1 + (h.skills?.trade || 0) / 250).toFixed(2) }))))));
    const k = CARAVAN_KINDS.find(x => x.id === pickKind);
    P.body.append(el('div.sk-section', {}, 'Yeni kervan donat'), kinds, el('div.sk-section', {}, 'Kervanbaşı'), capSel,
      el('div.sk-cv__go', {}, el('button.sk-btn.primary', { disabled: g.player.gold < k.cost || mine.length >= maxCaravans(g) ? true : null, onclick: async () => {
        const cap = captain ? g.heroes[captain] : null;
        const v = await choice('Kervanı yola çıkar', Tt('<p>{p1} için <b>{p2}</b> altın ödeyeceksin.{p3}</p>', { p1: Tt(k.name), p2: fmt(k.cost), p3: cap ? (' ' + Tt('{p1} kervanın başına geçecek ve bölüğünden ayrılacak.', { p1: cap.name })) : '' }), [{ label: 'Yola çıkar', value: 'y', primary: true }, { label: 'Vazgeç', value: 'n' }]);
        if (v !== 'y') return;
        const r = launchCaravan(g, sim, s, k.id, captain);
        if (!r.ok) return toast(r.why, 'war');
        captain = null;
        toast(Tt('{p1} develeri yükledi, {p2} kapısından çıktı.', { p1: r.party.name, p2: s.name }), 'good'); ctx.audio?.sfx?.('coins'); ctx.refresh(); onChange && onChange(); draw();
      } }, Tt('Kervanı yola çıkar · {p1} altın', { p1: fmt(k.cost) }))));
    if (mine.length) {
      P.body.append(el('div.sk-section', {}, 'Yoldaki kervanların'));
      if (ctx.openDefter) P.body.append(el('button.sk-btn.small', {
        onclick: () => { P.close(); ctx.closeTown?.(); ctx.openDefter('merchant'); },
      }, locale().startsWith('en') ? 'Trade routes and contracts' : 'Ticaret yolları ve akitler'));
      for (const p of mine) {
        const cap = caravanCaptain(g, p);
        const dest = p.target?.type === 'settlement' ? g.settlements[p.target.id] : null;
        const last = p.lastStop ? g.settlements[p.lastStop.town] : null;
        const cargoVal = Object.entries(p.cargo || {}).reduce((a, [gid, n]) => a + (GOODS[gid]?.basePrice || 0) * n, 0);
        const cargoList = Object.entries(p.cargo || {}).map(([gid, n]) => `${Tt(GOODS[gid]?.name || gid)} ×${n}`).join(', ') || Tt('boş');
        P.body.append(el('div.sk-cv', {},
          el('div.sk-cv__main', {},
            el('b', {}, p.name), el('span.muted', {}, (' ' + Tt('· {p1} kişi · {p2} · kâr ×{p3}', { p1: troopCount(p) + Number(!!cap), p2: cap ? cap.name : Tt('kiralık kervanbaşı'), p3: caravanProfitMul(g, p).toFixed(2) }))),
            el('div', {}, dest ? Tt('Yolda: {p1}', { p1: dest.name }) : Tt('Mola veriyor'), last ? el('span.muted', {}, ' · ' + (p.lastStop.n < 0 ? last.name + ' (' + fmt(p.lastStop.n) + ')' : Tt('son durak {p1} (+{p2})', { p1: last.name, p2: fmt(p.lastStop.n) }))) : null),
            el('div.muted', {}, Tt('Yük: {p1} (~{p2} altın) · toplam kazanç {p3}', { p1: cargoList, p2: fmt(cargoVal), p3: fmt(p.earned || 0) }))),
          el('div.sk-cv__acts', {},
            el('button.sk-btn.small', { onclick: () => { P.close(); ctx.closeTown?.(); ctx.focusParty?.(p.id); } }, 'Haritada göster'),
            p.route?.loaded ? el('span.muted', {}, locale().startsWith('en') ? 'Unload before disbanding.' : 'Dağıtmadan önce yükü boşalt.') :
            el('button.sk-btn.small.danger', { onclick: async () => {
              const v = await choice('Kervanı dağıt', Tt('<p>{p1} dağıtılacak. Develer ve arabalar satılır, sana {p2} altın kalır.{p3}</p>', { p1: p.name, p2: fmt(Math.round((CARAVAN_KINDS.find(x => x.id === p.caravanKind)?.cost || 4000) * 0.3)), p3: cap ? (' ' + Tt('{p1} bölüğüne döner.', { p1: cap.name })) : '' }), [{ label: 'Dağıt', value: 'y', danger: true }, { label: 'Vazgeç', value: 'n' }]);
              if (v === 'y') { const back = disbandCaravan(g, p); if (back) toast(Tt('Kervan dağıtıldı: +{p1} altın.', { p1: fmt(back) })); ctx.refresh(); onChange && onChange(); draw(); }
            } }, 'Dağıt'))));
      }
      const avg = recentIncome(g.player.cvLog, 7, g.day);
      P.body.append(el('p.muted', {}, Tt('Son yedi günde kervanlar günde ortalama {p1} altın getirdi.', { p1: fmt(avg) })));
    }
  }
  draw();
  return P;
}
