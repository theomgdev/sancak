// "Tımar Divanı": the management screen of a town or castle the player holds.
// A living skyline drawn from the fief's own buildings, the itemised daily change of every
// number, a construction yard with a queue, the garrison ledger, the governor's chair.
import { t as Tt } from '../i18n/index.js';
import { el, panel, tabs, tip, breakdown, toast, fmt, sign, clear, bar } from './ui.js';
import * as F from '../sim/fief.js';
import { playerParty, playerHero, partyLimit } from '../sim/player.js';
import { addTroops, removeTroops, healthyCount, troopCount } from '../sim/game.js';
import { TROOPS } from '../data/troops.js';
import { CULTURES } from '../data/cultures.js';
import { hashStr } from '../core/rng.js';

const STAT = [
  ['prosperity', 'Refah', 'Şehrin zenginliği: vergiyi, pazarı, nüfusu belirler.'],
  ['loyalty', 'Sadakat', 'Halkın sana bağlılığı. Düşerse vergi azalır, isyan kokusu yayılır.'],
  ['security', 'Asayiş', 'Sokakların ve yolların güvenliği.'],
  ['militia', 'Milis', 'Kuşatmada surlara çıkacak kent halkı.'],
];

export function openFief(ctx, s, onChange = null) {
  const g = ctx.g;
  F.ensureFief(s);
  const owner = g.clans[s.owner];
  const P = panel(Tt('{p1} · Tımar Divanı', { p1: s.name }), { wide: true, cls: 'fv', sub: `${s.kind === 'town' ? 'Şehir' : 'Kale'} · ${CULTURES[s.culture]?.name || ''}`, onClose: () => { onChange && onChange(); ctx.refresh && ctx.refresh(); } });
  let tabIdx = 0;
  const changed = () => { onChange && onChange(); ctx.refresh && ctx.refresh(); draw(); };
  function draw() {
    clear(P.body);
    const rep = F.fiefReport(g, s);
    P.body.append(skyline(s, owner), header(g, s, rep));
    const t = tabs([
      { label: 'İnşaat', render: () => buildTab(ctx, s, changed) },
      { label: 'Garnizon', render: () => garrisonTab(ctx, s, changed) },
      { label: 'Vali', render: () => governorTab(ctx, s, changed) },
      { label: 'Gelir ve vergi', render: () => taxTab(ctx, s, rep, changed) },
    ], tabIdx, i => { tabIdx = i; });
    P.body.append(t.el);
  }
  draw();
  return P;
}

// ---- the skyline: walls, towers, domes, aqueduct arches, granary, all from building levels ----
function skyline(s, owner) {
  const W = 960, H = 150, NS = 'http://www.w3.org/2000/svg';
  const L = id => F.level(s, id);
  const r = (() => { let x = hashStr(s.id) || 7; return () => ((x = (x * 1103515245 + 12345) >>> 0) / 4294967296); })();
  const col = owner?.color || '#7a1f1f';
  const parts = [];
  const add = (tag, a) => parts.push(`<${tag} ${Object.entries(a).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`);
  // sky & hills
  parts.push(`<defs><linearGradient id="fvsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2318"/><stop offset="1" stop-color="#5b4a30"/></linearGradient><linearGradient id="fvst" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cdbb92"/><stop offset="1" stop-color="#8f7d58"/></linearGradient></defs>`);
  add('rect', { x: 0, y: 0, width: W, height: H, fill: 'url(#fvsky)' });
  let hills = `M0 ${H} `; for (let x = 0; x <= W; x += 40) hills += `L${x} ${H - 34 - Math.sin(x / 90 + r() * 2) * 10 - r() * 8} `; hills += `L${W} ${H}Z`;
  parts.push(`<path d="${hills}" fill="#3a3122" opacity=".9"/>`);
  // aqueduct arches in the back
  const aq = L('aqueduct');
  if (aq) { const y = H - 70; let d = ''; const n = 6 + aq * 4; for (let i = 0; i < n; i++) { const x = 40 + i * 26; d += `M${x} ${H - 30} L${x} ${y + 10} Q${x + 13} ${y - 4} ${x + 26} ${y + 10} L${x + 26} ${H - 30} `; } parts.push(`<path d="${d}" fill="none" stroke="#a99569" stroke-width="5" opacity=".75"/><rect x="40" y="${y - 2}" width="${n * 26}" height="8" fill="#a99569" opacity=".75"/>`); }
  // houses (prosperity)
  const houses = s.kind === 'town' ? Math.round(10 + (s.prosperity || 3000) / 350) : 6;
  for (let i = 0; i < houses; i++) {
    const x = 180 + r() * 600, w = 18 + r() * 22, h = 16 + r() * 34, y = H - 34 - h;
    add('rect', { x: x.toFixed(1), y: y.toFixed(1), width: w.toFixed(1), height: h.toFixed(1), fill: ['#7d6a4a', '#8b7553', '#6d5c40', '#9a845d'][i % 4] });
    parts.push(`<path d="M${(x - 3).toFixed(1)} ${y.toFixed(1)} L${(x + w / 2).toFixed(1)} ${(y - 8 - r() * 8).toFixed(1)} L${(x + w + 3).toFixed(1)} ${y.toFixed(1)}Z" fill="#5c2a1c"/>`);
    if (r() < 0.5) add('rect', { x: (x + w / 2 - 2).toFixed(1), y: (y + h / 2).toFixed(1), width: 4, height: 5, fill: '#e8c46a', opacity: 0.85 });
  }
  // market domes
  const mk = L('market'); for (let i = 0; i < mk; i++) { const x = 420 + i * 70, y = H - 64; parts.push(`<rect x="${x - 26}" y="${y}" width="52" height="30" fill="#8f7b55"/><path d="M${x - 24} ${y} A24 22 0 0 1 ${x + 24} ${y}Z" fill="#6f8a86"/><rect x="${x - 1}" y="${y - 30}" width="2" height="9" fill="#d8c27a"/>`); }
  // forum: columned hall
  const fo = L('forum'); if (fo) { const x = 600, y = H - 74; parts.push(`<path d="M${x - 40} ${y} L${x} ${y - 18} L${x + 40} ${y}Z" fill="#b9a67b"/><rect x="${x - 40}" y="${y}" width="80" height="6" fill="#b9a67b"/>`); for (let i = 0; i < 3 + fo * 2; i++) add('rect', { x: x - 36 + i * (72 / (2 + fo * 2)), y: y + 6, width: 4, height: 34, fill: '#c9b78c' }); }
  // granary silos
  const gr = L('granary'); for (let i = 0; i < gr; i++) { const x = 250 + i * 22, y = H - 70; parts.push(`<rect x="${x}" y="${y}" width="16" height="36" fill="#a2875a"/><path d="M${x - 2} ${y} L${x + 8} ${y - 12} L${x + 18} ${y}Z" fill="#6b4a2e"/>`); }
  // keep
  const kx = s.kind === 'castle' ? 480 : 330, ky = H - 108;
  parts.push(`<rect x="${kx - 26}" y="${ky}" width="52" height="74" fill="url(#fvst)"/>`);
  for (let i = 0; i < 5; i++) add('rect', { x: kx - 26 + i * 11, y: ky - 7, width: 7, height: 8, fill: '#bfae86' });
  parts.push(`<line x1="${kx}" y1="${ky - 7}" x2="${kx}" y2="${ky - 40}" stroke="#2a2016" stroke-width="2"/><path d="M${kx} ${ky - 40} L${kx + 30} ${ky - 34} L${kx} ${ky - 26}Z" fill="${col}"><animate attributeName="d" dur="2.6s" repeatCount="indefinite" values="M${kx} ${ky - 40} L${kx + 30} ${ky - 34} L${kx} ${ky - 26}Z;M${kx} ${ky - 40} L${kx + 28} ${ky - 31} L${kx} ${ky - 26}Z;M${kx} ${ky - 40} L${kx + 30} ${ky - 34} L${kx} ${ky - 26}Z"/></path>`);
  // walls & towers
  const wl = L('walls'), wh = 16 + wl * 9, wy = H - 30 - wh;
  parts.push(`<rect x="120" y="${wy}" width="${W - 240}" height="${wh + 6}" fill="url(#fvst)"/>`);
  for (let x = 120; x < W - 120; x += 12) add('rect', { x, y: wy - 6, width: 7, height: 7, fill: '#c2b089' });
  const towers = 2 + wl * 2;
  for (let i = 0; i < towers; i++) {
    const x = 120 + i * ((W - 240) / (towers - 1)), th = wh + 18 + wl * 4, ty = H - 30 - th;
    parts.push(`<rect x="${x - 13}" y="${ty}" width="26" height="${th + 6}" fill="#b4a27a"/>`);
    if (wl >= 3) parts.push(`<path d="M${x - 16} ${ty} L${x} ${ty - 18} L${x + 16} ${ty}Z" fill="#5c2a1c"/>`);
    else for (let j = 0; j < 3; j++) add('rect', { x: x - 13 + j * 9.5, y: ty - 6, width: 7, height: 7, fill: '#c2b089' });
    add('rect', { x: x - 2, y: ty + 10, width: 4, height: 9, fill: '#1c160f' });
  }
  // gate
  parts.push(`<path d="M${W / 2 - 18} ${H - 24} L${W / 2 - 18} ${H - 50} A18 18 0 0 1 ${W / 2 + 18} ${H - 50} L${W / 2 + 18} ${H - 24}Z" fill="#20180f"/>`);
  // kilns smoke
  const kl = L('kilns'); for (let i = 0; i < kl; i++) { const x = 820 + i * 26; parts.push(`<rect x="${x}" y="${H - 52}" width="14" height="22" fill="#6b5a40"/><circle cx="${x + 7}" cy="${H - 62}" r="6" fill="#9a8f80" opacity=".5"><animate attributeName="cy" values="${H - 58};${H - 95}" dur="${3 + i}s" repeatCount="indefinite"/><animate attributeName="opacity" values=".55;0" dur="${3 + i}s" repeatCount="indefinite"/><animate attributeName="r" values="5;13" dur="${3 + i}s" repeatCount="indefinite"/></circle>`); }
  // ground
  add('rect', { x: 0, y: H - 30, width: W, height: 30, fill: '#2b241a' });
  // scaffolding on the current project
  const cur = s.build.queue[0];
  if (cur) { const pct = Math.min(1, s.build.progress / Math.max(1, F.buildCost(s, cur))); const x = W - 210; parts.push(`<g opacity=".9"><path d="M${x} ${H - 30} L${x} ${H - 96} M${x + 40} ${H - 30} L${x + 40} ${H - 96} M${x - 4} ${H - 50} L${x + 44} ${H - 50} M${x - 4} ${H - 72} L${x + 44} ${H - 72} M${x} ${H - 30} L${x + 40} ${H - 72}" stroke="#8a6b3e" stroke-width="2.5" fill="none"/><rect x="${x + 4}" y="${(H - 30 - 60 * pct).toFixed(1)}" width="32" height="${(60 * pct).toFixed(1)}" fill="#b4a27a"/></g>`); }
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'fv-sky'); svg.setAttribute('preserveAspectRatio', 'xMidYMax slice');
  svg.innerHTML = parts.join('');
  return svg;
}

function header(g, s, rep) {
  const wrap = el('div.fv-stats');
  const vals = { prosperity: s.prosperity, loyalty: s.loyalty, security: s.security, militia: s.militia };
  for (const [k, name, desc] of STAT) {
    if (k === 'prosperity' && s.kind !== 'town') continue;
    const d = rep.totals[k] || 0;
    const card = el('div.fv-stat', {}, el('span.fv-stat__n', {}, name), el('b', {}, fmt(vals[k] || 0)), el('span.fv-stat__d', { class: d > 0 ? 'pos' : d < 0 ? 'neg' : '' }, Tt('{p1}{p2}/gün', { p1: d >= 0 ? '+' : '−', p2: Math.abs(d).toFixed(1) })));
    if (k === 'loyalty' || k === 'security') card.append(bar(vals[k] || 0, 100, k === 'loyalty' && vals[k] < 30 ? 'red' : 'green'));
    if (k === 'militia') card.append(bar(vals[k] || 0, F.militiaCap(s)));
    tip(card, () => el('div', {}, el('p.muted', { style: { margin: '0 0 .4rem', maxWidth: '18rem' } }, desc), breakdown(Tt('{p1}: günlük değişim', { p1: name }), rep[k], d)));
    wrap.append(card);
  }
  const fc = F.foodCap(s);
  const fcard = el('div.fv-stat', {}, el('span.fv-stat__n', {}, 'Erzak deposu'), el('b', {}, `${fmt(s.foodStock || 0)} / ${fc}`), el('span.fv-stat__d', { class: rep.foodDelta > 0 ? 'pos' : rep.foodDelta < 0 ? 'neg' : '' }, Tt('{p1}{p2}/gün', { p1: rep.foodDelta >= 0 ? '+' : '−', p2: Math.abs(rep.foodDelta).toFixed(1) })), bar(s.foodStock || 0, fc, rep.starving ? 'red' : ''));
  tip(fcard, () => el('div', {}, el('p.muted', { style: { margin: '0 0 .4rem', maxWidth: '18rem' } }, 'Ambarlarda kıtlık ve kuşatma için saklanan erzak. Boşalırsa halk aç kalır; kuşatmada garnizon erimeye başlar.'), breakdown('Erzak: günlük değişim', rep.food, rep.foodDelta)));
  wrap.append(fcard);
  const gc = F.garrisonCount(s), gcap = F.garrisonCap(s);
  const gcard = el('div.fv-stat', {}, el('span.fv-stat__n', {}, 'Garnizon'), el('b', {}, `${fmt(gc)} / ${gcap}`), el('span.fv-stat__d', { class: rep.totals.garrison > 0 ? 'pos' : rep.totals.garrison < 0 ? 'neg' : '' }, rep.totals.garrison ? Tt('{p1}/gün', { p1: sign(rep.totals.garrison) }) : 'sabit'), bar(gc, gcap));
  tip(gcard, () => breakdown('Garnizon: günlük değişim', rep.garrison.length ? rep.garrison : [['Kışla yok ya da tavan dolu', 0]], rep.totals.garrison));
  wrap.append(gcard);
  return wrap;
}

// ---- construction ----------------------------------------------------------------------------
function buildTab(ctx, s, changed) {
  const g = ctx.g;
  const root = el('div.fv-build');
  const rate = F.buildRate(g, s);
  const cur = s.build.queue[0];
  const yard = el('div.fv-yard.sk-card');
  if (cur) {
    const need = F.buildCost(s, cur), left = Math.max(0, need - s.build.progress);
    const days = rate.total > 0 ? Math.ceil(left / rate.total) : '∞';
    const rc = F.rushCost(s);
    yard.append(
      el('div.fv-yard__ico', {}, F.BUILDINGS[cur].icon),
      el('div.fv-yard__main', {},
        el('div', {}, el('b', {}, `${F.BUILDINGS[cur].name} → ${F.level(s, cur) + 1}. seviye`), el('span.muted', {}, ('  ' + Tt('·  {p1} gün kaldı', { p1: days })))),
        bar(s.build.progress, need),
        el('div.muted.small', {}, Tt('{p1} / {p2} iş · günde {p3}', { p1: fmt(s.build.progress), p2: fmt(need), p3: rate.total }))),
      el('button.sk-btn.small' + (g.player.gold >= rc ? '.primary' : ''), { disabled: g.player.gold < rc ? true : null, onclick: () => { const c = F.rush(g, s); if (c) { toast(Tt('Ustalara {p1} altın ödedin; iş yarın bitecek.', { p1: fmt(c) }), 'good'); ctx.audio?.sfx?.('coins'); changed(); } } }, Tt('Hızlandır · {p1} altın', { p1: fmt(rc) })));
  } else {
    yard.append(el('div.fv-yard__ico', {}, '☼'), el('div.fv-yard__main', {}, el('b', {}, 'Sırada inşaat yok'), el('div.muted', {}, Tt('Ustalar gündelik işe bakıyor: {p1}. ({p2})', { p1: F.DAILY[s.daily]?.name, p2: F.DAILY[s.daily]?.eff }))));
  }
  tip(yard, () => breakdown('İnşaat hızı (iş/gün)', rate.rows, rate.total));
  root.append(yard);
  if (s.build.queue.length > 1) {
    root.append(el('div.sk-section', {}, 'Sıradaki işler'));
    const q = el('div.fv-queue');
    s.build.queue.forEach((id, i) => {
      if (i === 0) return;
      q.append(el('div.fv-q', {}, el('span', {}, `${i + 1}. ${F.BUILDINGS[id].icon} ${F.BUILDINGS[id].name}`),
        el('button.sk-btn.small', { onclick: () => { F.promote(s, i); changed(); }, tip: 'Öne al' }, '⇑ Öne al'),
        el('button.sk-btn.small.danger', { onclick: () => { F.unqueue(s, i); changed(); } }, '✕')));
    });
    root.append(q);
  }
  root.append(el('div.sk-section', {}, 'Yapılar'));
  const grid = el('div.fv-grid');
  for (const id of F.BUILDING_IDS) {
    const b = F.BUILDINGS[id]; if (!b.kinds.includes(s.kind)) continue;
    const lv = F.level(s, id), queued = s.build.queue.filter(x => x === id).length, maxed = lv + queued >= b.max;
    const cost = F.buildCost(s, id), days = rate.total ? Math.ceil(cost / rate.total) : '∞';
    const card = el('div.fv-b' + (lv >= b.max ? '.max' : ''), {},
      el('div.fv-b__head', {}, el('span.fv-b__ico', {}, b.icon), el('b', {}, b.name), el('span.fv-pips', {}, Array.from({ length: b.max }, (_, i) => el('i', { class: i < lv ? 'on' : i < lv + queued ? 'q' : '' })))),
      el('div.fv-b__eff', {}, lv ? b.eff(lv) : 'Henüz yok'),
      lv < b.max ? el('div.muted.small', {}, Tt('Sonraki: {p1} · ~{p2} gün', { p1: b.eff(lv + 1), p2: days })) : el('div.muted.small', {}, 'En üst seviyede'),
      el('button.sk-btn.small' + (maxed ? '' : '.green'), { disabled: maxed ? true : null, onclick: () => { if (F.queueBuilding(s, id)) { toast(Tt('{p1} sıraya alındı.', { p1: b.name })); ctx.audio?.sfx?.('hammer'); changed(); } } }, lv >= b.max ? 'Tamam' : queued ? 'Sırada' : cur ? 'Sıraya ekle' : 'İnşaata başla'));
    tip(card, b.desc);
    grid.append(card);
  }
  root.append(grid);
  root.append(el('div.sk-section', {}, 'Boş günlerin işi'));
  const daily = el('div.fv-daily');
  for (const [id, d] of Object.entries(F.DAILY)) {
    if (id === 'repair' && !(s.villages || []).length) continue;
    daily.append(el('button.fv-d' + (s.daily === id ? '.on' : ''), { onclick: () => { s.daily = id; changed(); } }, el('b', {}, d.name), el('span.muted', {}, d.desc), el('span.gold', {}, d.eff)));
  }
  root.append(daily, el('p.muted.small', {}, 'Sırada inşaat olmadığında ustalar ve halk bu işe döner.'));
  return root;
}

// ---- garrison ----------------------------------------------------------------------------
function garrisonTab(ctx, s, changed) {
  const g = ctx.g, p = playerParty(g);
  const root = el('div.fv-gar');
  const here = playerHereAt(g, s);
  if (!here) root.append(el('p.muted', {}, 'Asker bırakmak ya da almak için bu yerleşimde bulunmalısın.'));
  const cols = el('div.fv-cols');
  const garCap = F.garrisonCap(s), garRoom = Math.max(0, garCap - F.garrisonCount(s));
  const list = (title, troops, dir) => {
    const box = el('div.sk-card', {}, el('div.sk-section', {}, title));
    if (!troops.length) box.append(el('p.muted', {}, 'Kimse yok.'));
    for (const t of troops) {
      const tr = TROOPS[t.id]; if (!tr) continue;
      const free = t.count - (t.wounded || 0);
      const maxDrop = Math.min(free, garRoom);
      const move = n => {
        const cap = dir === 'drop' ? maxDrop : free;
        n = Math.min(n, cap);
        if (n <= 0) { if (dir === 'drop' && garRoom <= 0) toast('Garnizon dolu; daha fazla asker sığmaz.', 'war'); return; }
        const moveXp = Math.round((t.xp || 0) * n / Math.max(1, t.count));
        t.xp = Math.max(0, (t.xp || 0) - moveXp);
        if (dir === 'drop') {
          removeTroops(p, t.id, n);
          const st = s.garrison.find(x => x.id === t.id);
          if (st) { st.count += n; st.xp = (st.xp || 0) + moveXp; }
          else s.garrison.push({ id: t.id, count: n, wounded: 0, xp: moveXp });
        } else {
          t.count -= n; s.garrison = s.garrison.filter(x => x.count > 0);
          addTroops(p, t.id, n, 0, moveXp);
          if (troopCount(p) > partyLimit(g, ctx.sim).total) toast('Bölük sınırı aşıldı; hız ve moral düşebilir.', 'war');
        }
        changed();
      };
      const noRoom = dir === 'drop' && maxDrop < 1;
      box.append(el('div.fv-tr', {},
        el('span.fv-tr__t', {}, '◆'.repeat(tr.tier || 1)), el('span.fv-tr__n', {}, tr.name), el('b', {}, fmt(t.count)), t.wounded ? el('span.neg.small', {}, (' ' + Tt('({p1} yaralı)', { p1: t.wounded }))) : null,
        here ? el('span.fv-tr__b', {},
          el('button.sk-btn.small', { onclick: () => move(1), disabled: (free < 1 || noRoom) ? true : null, tip: noRoom ? 'Garnizon dolu' : null }, dir === 'drop' ? '1 ⟶' : '⟵ 1'),
          el('button.sk-btn.small', { onclick: () => move(dir === 'drop' ? maxDrop : free), disabled: (free < 1 || noRoom) ? true : null, tip: noRoom ? 'Garnizon dolu' : null }, dir === 'drop' ? 'hepsi ⟶' : '⟵ hepsi')) : null));
    }
    return box;
  };
  cols.append(list(Tt('Bölüğün ({p1} sağlam)', { p1: fmt(healthyCount(p)) }) + ` · ${fmt(troopCount(p))}/${fmt(partyLimit(g, ctx.sim).total)}`, p.troops.filter(t => TROOPS[t.id]), 'drop'), list(`${s.name} garnizonu (${fmt(F.garrisonCount(s))} / ${garCap})`, s.garrison, 'take'));
  root.append(cols);
  let wage = 0; for (const t of s.garrison) wage += t.count * (TROOPS[t.id]?.wage || 1) * 0.5;
  root.append(el('p.muted', {}, Tt('Garnizonun günlük ücreti: {p1} altın (sahra ücretinin yarısı). Kışla her gün yeni asker yazar; talim meydanı onları yükseltir.', { p1: fmt(wage) })));
  return root;
}
function playerHereAt(g, s) { const p = playerParty(g); return p && (p.inSettlement === s.id || Math.hypot(p.x - s.x, p.y - s.y) < 3); }

// ---- governor ----------------------------------------------------------------------------
function governorTab(ctx, s, changed) {
  const g = ctx.g;
  const root = el('div.fv-gov');
  const gov = F.governorOf(g, s);
  if (gov) {
    root.append(el('div.fv-govnow.sk-card', {}, ctx.heroPortrait ? ctx.heroPortrait(gov, 72) : null,
      el('div', {}, el('b', {}, gov.name), el('div.muted', {}, `${s.name} valisi`), skillLine(gov)),
      el('button.sk-btn.small', { onclick: () => { F.releaseGovernor(g, s); toast(Tt('{p1} valilikten çekildi.', { p1: gov.name })); changed(); } }, 'Görevden al')));
  } else root.append(el('p.muted', {}, 'Bu yerleşimin valisi yok. Bir yoldaşını atarsan bölüğünden ayrılıp burada kalır; becerileri tımara işler.'));
  root.append(el('div.sk-section', {}, 'Adaylar'));
  const cands = F.governorCandidates(g).sort((a, b) => F.governorScore(b) - F.governorScore(a));
  if (!cands.length) root.append(el('p.muted', {}, 'Bölüğünde vali olabilecek bir yoldaş yok. Meyhanelerde gezgin kahramanlar bulabilirsin.'));
  for (const h of cands) {
    root.append(el('div.fv-cand', {}, ctx.heroPortrait ? ctx.heroPortrait(h, 48) : null,
      el('div', {}, el('b', {}, h.name), skillLine(h), el('div.muted.small', {}, govEffects(h))),
      el('span.fv-score', {}, F.governorScore(h)),
      el('button.sk-btn.small.green', { onclick: () => { F.setGovernor(g, s, h.id); toast(Tt('{p1} artık {p2} valisi.', { p1: h.name, p2: s.name }), 'good'); changed(); } }, 'Vali ata')));
  }
  root.append(el('p.muted.small', {}, 'Mühendislik inşaatı, Kâhyalık refahı ve vergiyi, Önderlik sadakati ve milisi, Taktik asayişi güçlendirir. Vali bölüğünden ayrılır; görevden alınca geri döner.'));
  return root;
}
function skillLine(h) {
  const sk = h.skills || {};
  return el('div.fv-skl', {}, [['Kâhyalık', 'steward'], ['Mühendislik', 'engineering'], ['Önderlik', 'leadership'], ['Taktik', 'tactics']].map(([n, k]) => el('span.sk-chip', {}, `${n} ${sk[k] || 0}`)));
}
function govEffects(h) {
  const sk = h.skills || {};
  return [Tt('inşaat +%{p1}', { p1: Math.round(Math.min(0.6, (sk.engineering || 0) / 250) * 100) }), Tt('refah +{p1}/gün', { p1: Math.min(2, (sk.steward || 0) / 120).toFixed(1) }), Tt('sadakat +{p1}/gün', { p1: (0.5 + Math.min(1, (sk.leadership || 0) / 200)).toFixed(1) })].join(' · ');
}

// ---- tax -------------------------------------------------------------------------------------
function taxTab(ctx, s, rep, changed) {
  const g = ctx.g;
  const root = el('div.fv-tax');
  const inc = F.taxIncome(g, s);
  root.append(el('div.sk-card', {}, breakdown('Günlük gelir', inc.rows, inc.total, ' altın')));
  root.append(el('div.sk-section', {}, 'Vergi oranı'));
  const row = el('div.fv-daily');
  for (const [id, t] of Object.entries(F.TAX)) {
    const pv = F.taxIncome(g, { ...s, tax: id, buildings: s.buildings, build: s.build }).total;
    row.append(el('button.fv-d' + (s.tax === id ? '.on' : ''), { onclick: () => { s.tax = id; changed(); } },
      el('b', {}, t.name), el('span.muted', {}, t.desc), el('span.gold', {}, Tt('{p1} altın/gün', { p1: fmt(pv) })),
      el('span.small', { class: t.loyalty < 0 ? 'neg' : t.loyalty > 0 ? 'pos' : 'muted' }, t.loyalty ? Tt('Sadakat {p1}{p2}/gün{p3}', { p1: t.loyalty > 0 ? '+' : '−', p2: Math.abs(t.loyalty), p3: s.kind === 'town' ? Tt(', refah {p1}{p2}/gün', { p1: t.prosperity > 0 ? '+' : '−', p2: Math.abs(t.prosperity) }) : '' }) : 'Ne artı ne eksi')));
  }
  root.append(row);
  if (s.loyalty < 30) root.append(el('p.neg', {}, 'Halk huzursuz. Ağır vergi isyanı yakınlaştırır; şenlik ve divanhane sadakati toparlar.'));
  return root;
}
