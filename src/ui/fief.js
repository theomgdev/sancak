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
import { hashStr, RNG } from '../core/rng.js';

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
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 960 150');
  svg.setAttribute('class', 'fv-sky');
  svg.setAttribute('preserveAspectRatio', 'xMidYMax slice');
  svg.setAttribute('aria-hidden', 'true');
  const r = new RNG(hashStr(s.id));
  const color = /^#[0-9a-f]{6}$/i.test(owner?.color) ? owner.color : '#8c2821';
  const moving = !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const L = id => Math.max(0, Math.min(F.BUILDINGS[id].max, Math.floor(F.level(s, id))));
  const parts = [];
  const put = markup => parts.push(markup);
  const at = (x,y,body) => put(`<g transform="translate(${x} ${y})">${body}</g>`);
  // The same stones, shingles and arrow loops repeat across the skyline.
  // Use local paint servers instead of creating a DOM node for every brick.
  const defs = [];
  function shade(id, colors, vertical=false) {
    const stops=colors.map((col,i)=>`<stop offset="${i/(colors.length-1)}" stop-color="${col}"/>`);
    defs.push(`<linearGradient id="fv${id}" x2="${vertical?0:1}" y2="${vertical?1:0}">${stops.join('')}</linearGradient>`);
  }
  shade('sky',['#2b2930','#a86645','#f6bc70'],true);
  shade('stone',['#876748','#debe88','#b68859','#614335']);
  shade('shadow',['#583224','#b48b61','#856344','#493024'],true);
  shade('roof',['#713226','#b75229','#592218']);
  shade('dome',['#304543','#89a99a','#405956','#283834']);
  shade('earth',['#66432b','#33261d','#211917'],true);
  put(`<defs>${defs.join('')}
    <radialGradient id="fvsun"><stop stop-color="#ffdb83" stop-opacity=".55"/><stop offset="1" stop-color="#ffd177" stop-opacity="0"/></radialGradient>
    <pattern id="fvashlar" width="20" height="10" patternUnits="userSpaceOnUse">
      <path fill="#291d12" opacity=".15" d="M0 0h10v5H0zM5 5h10v5H5z"/>
      <path stroke="#41251c" stroke-width=".55" opacity=".6" d="M0 0h20M0 5h20M10 0v5M0 0v5M5 5v5M15 5v5"/>
      <path stroke="#fff0b6" opacity=".29" stroke-width=".5" d="M2 1h7M16 1h3M7 6h7"/>
    </pattern>
    <pattern id="fvtiles" width="7" height="4" patternUnits="userSpaceOnUse">
      <path fill="none" d="M0 1q1 2 3 0t4 0" stroke="#f5ce8a" opacity=".35" stroke-width=".75"/>
    </pattern>
    <pattern id="fvwall" width="12" height="8" patternUnits="userSpaceOnUse">
      <path fill="#cda574" d="M0 2h7v6H0z"/><path d="M5 2h2v6H5z" fill="#63422e"/>
      <path d="M0 2h6" stroke="#f1d092"/>
    </pattern>
    <g id="fvslit"><path d="M-2 8V1Q0 -3 2 1V8" fill="#30221a" stroke="#dab073" stroke-width=".6"/>
      <path d="M-1 6V1L0 0v6" fill="#efaa50"/></g>
    <g id="fvtree">
      <ellipse rx="8" ry="1.25" fill="#211815" opacity=".45"/>
      <path fill="#272923" d="M-1 0v-7Q-9 -7 0 -35Q9 -7 1 -7V0Z"/>
      <path fill="#605436" d="M0 -35Q-6 -12 -2 -9L-1 -17Z"/>
      <path stroke="#877142" stroke-width=".55" d="M-1 -10l-2 -4m1 -3l-1 -3m4 7l2 -5m-4 -5l1 -4"/>
    </g>
    <g id="fvhouse">
      <path d="M-16 1L-8 -11H10L17 1Z" fill="url(#fvroof)" stroke="#49241e"/>
      <path d="M-16 1L-8 -11H10L17 1Z" fill="url(#fvtiles)"/>
      <path d="M-6 -11L-11 1H-16Z" fill="#ffb34c" opacity=".35"/>
      <path d="M6 -11L10 2H17L10 -11Z" fill="#46241b" opacity=".62"/>
      <path d="M-10 -11H10M-16 1H16" stroke="#f6a75d" stroke-width=".8"/>
    </g>
    <g id="fvcone">
      <path d="M-17 1L0 -18L17 1Z" fill="url(#fvroof)" stroke="#502919"/>
      <path d="M-17 1L0 -18L17 1Z" fill="url(#fvtiles)"/>
      <path d="M-17 2H17M-6 1L0 -18L6 1" stroke="#54271d" fill="none"/>
      <path d="M-16 0L0 -18V-22" stroke="#e9b36b" fill="none"/>
    </g>
  </defs>
  <rect width="960" height="150" fill="url(#fvsky)"/>
  <circle cx="721" cy="37" r="71" fill="url(#fvsun)"/>
  <circle cx="721" cy="37" r="19" fill="#ffe3a6" opacity=".83"/>`);
  for(let i=0;i<12;i++) at(r.int(0,960),r.int(7,55),
    '<path d="M-85 0Q-49 -3 -28 -1Q-7 -9 17 -3L94 0L-12 2Z" fill="#ffe4b9" opacity=".12"/>');
  for(let j=0;j<3;j++) {
    let path='M0 130';
    for(let x=0;x<=960;x+=8) path+=`L${x} ${Math.round(62+17*j+13*Math.sin(x/68+3*j)+5*Math.sin(x/24)+r.int(-3,4))}`;
    put(`<path d="${path}V130Z" fill="${['#835647','#563f35','#372f27'][j]}"/>`);
  }
  for(let i=0;i<45;i++) at(r.int(0,960),119,`<use href="#fvtree" transform="scale(${r.int(4,12)/10})"/>`);
  const aq=L('aqueduct');
  if(aq) for(let i=0;i<6+aq*4;i++) at(20+i*26,73,`
    <path d="M0 48V0H26V48H23V18A10 11 0 0 0 3 18V48Z" fill="#947550" stroke="#583e32"/>
    <path d="M0 48V0H26V48H23V18A10 11 0 0 0 3 18V48Z" fill="url(#fvashlar)"/>
    <path d="M0 0H26M2 18A11 12 0 0 1 24 18" stroke="#d0ab74" fill="none"/>`);
  const houses=s.kind==='town'?Math.min(64,10+Math.round((s.prosperity||3000)/350)):6;
  for(let i=0;i<houses;i++) {
    const w=r.int(10,20);
    at(r.int(148,810),r.int(58,90),`
      <rect x="-${w}" width="${2*w}" height="60" fill="url(#fvstone)"/>
      <path d="M-${w} 2H${w}M-${w} 15H${w}M0 0V40" stroke="#69402c" stroke-width="2"/>
      <use href="#fvslit" x="-5" y="5"/><use href="#fvslit" x="5" y="5"/>
      ${i%3===0?'<path d="M4 -16H8V-6H4Z" fill="#644031" stroke="#432817"/>':''}
      <use href="#fvhouse" transform="scale(${w/14} ${.7+i%4*.13})"/>`);
  }
  for(let i=0;i<L('market');i++) at(409+i*56,61,`
    <rect x="-25" y="0" width="50" height="60" fill="url(#fvstone)"/>
    <path d="M-24 0Q-25 -17 0 -24Q25 -17 24 0Z" fill="url(#fvdome)" stroke="#473122"/>
    <path d="M-25 1H25M0 -24V-32M-14 0Q-13 -18 0 -24Q13 -18 14 0" stroke="#ceb377" fill="none"/>
    <circle cy="-32" r="2.2" fill="#eac479"/>
    <use href="#fvslit" x="-12" y="6"/><use href="#fvslit" y="6"/><use href="#fvslit" x="12" y="6"/>`);
  const forum=L('forum');
  if(forum) {
    at(625,59,`<rect x="-38" width="76" height="60" fill="#593427"/>
      <path d="M-43 2L0 -15L43 2Z" stroke="#edcf95" stroke-width="3" fill="#a65c33"/>
      <circle r="4" cy="-4" fill="#d5aa6a"/>`);
    for(let i=0;i<3+forum*2;i++) at(589+i*72/(2+forum*2),62,
      '<path d="M-4 0H4L2 5L3 53H-3L-2 5Z" fill="url(#fvstone)"/>');
  }
  for(let i=0;i<L('granary');i++)at(191+i*25,62,`
    <rect x="-10" width="20" height="55" fill="url(#fvstone)"/>
    <path d="M-10 4H10M-10 12H10M-10 20H10" stroke="#593720" stroke-width="2"/>
    <use href="#fvcone" transform="scale(.76)"/>`);
  function wall(x,y,w,tower) {
    const h=121-y;
    at(x,y,`<rect width="${w}" height="${h}" fill="url(#${tower?'fvstone':'fvshadow'})"/>
      <rect width="${w}" height="${h}" fill="url(#fvashlar)"/>
      <rect width="${w}" y="-8" height="8" fill="url(#fvwall)"/>
      <path d="M0 0H${w}M0 4H${w}" stroke="#673e24" stroke-width="2"/>
      <path d="M0 -1H${w}" stroke="#ebc58d"/>`);
  }
  const keep=s.kind==='town'?368:480;
  wall(keep-27,35,54,true);
  for(let i=-1;i<=1;i++) at(keep+i*15,46,'<use href="#fvslit"/><use href="#fvslit" y="17"/>');
  at(keep,5,`<path d="M0 29V-2" stroke="#2e1f18" stroke-width="2"/>
    <circle r="2" cy="-2" fill="#e2af5a"/>
    <path d="M0 0Q10 -4 20 1L38 6L18 11Q8 9 0 13Z" fill="${color}" stroke="#dda456" stroke-width=".7">
    ${moving?'<animate attributeName="d" dur="3.2s" repeatCount="indefinite" values="M0 0Q10 -4 20 1L38 6L18 11Q8 9 0 13Z;M0 0Q10 4 20 3L35 1L18 14Q8 15 0 13Z;M0 0Q10 -4 20 1L38 6L18 11Q8 9 0 13Z"/>':''}</path>
    <path d="M7 6l3 -3 3 3 -3 3z" fill="#f3ca86"/>`);
  const wl=L('walls'),wy=104-wl*9,towers=2+wl*2;
  wall(120,wy,720,false);
  for(let i=0;i<towers;i++){
    const x=Math.round(120+720*i/(towers-1)),y=wy-18-wl*4;
    at(x+12,wy,'<path d="M0 0L16 5V45H0Z" fill="#221312" opacity=".3"/>');
    wall(x-14,y,28,true);
    if(wl===3)at(x,y+1,'<use href="#fvcone"/>');
    at(x,y,`<use href="#fvslit" y="9"/><use href="#fvslit" y="24"/>
      <path d="M-15 0H15M-15 4H15" stroke="#67422b" stroke-width="2"/>
      <path d="M-15 1H15" stroke="#ffe4a4"/>`);
  }
  // The gatehouse stands above the arch even at the first wall level.
  wall(452,69,56,true);
  at(480,120,`
    <path d="M-18 0V-20A18 18 0 0 1 18 -20V0" stroke="#704b32" stroke-width="7" fill="#271712"/>
    <path d="M-18 0V-20A18 18 0 0 1 18 -20V0" stroke="#e1c18c" stroke-width="4" fill="none" stroke-dasharray="7 1"/>
    <path d="M-14 0V-21A14 13 0 0 1 14 -21V0" fill="url(#fvshadow)"/>
    <path d="M0 -34V0M-7 -32V0M7 -32V0M-14 -20H14M-14 -6H14" stroke="#301912" stroke-width="1.6"/>
    <path d="M-5 -42H5L3 -34H-3Z" fill="#e4b36c"/>
    <circle cx="-4" cy="-14" r="2" stroke="#d8a850" fill="none"/><circle cx="4" cy="-14" r="2" stroke="#d8a850" fill="none"/>`);
  for(let i=0;i<L('kilns');i++)at(872+i*29,121,`
    <path fill="#ecdbb8" opacity=".32" d="M-2 -30C8 -52 -9 -44 8 -58Q1 -53 9 -51Q17 -46 2 -30Z">
      ${moving?'<animate attributeName="opacity" values=".23;.4;.23" dur="4s" repeatCount="indefinite"/>':''}</path>
    <path d="M-11 0Q-13 -16 -5 -18L-4 -30H4L5 -18Q13 -16 11 0Z" fill="url(#fvstone)" stroke="#392118"/>
    <path d="M-5 0V-7A5 5 0 0 1 5 -7V0" fill="#e78538" stroke="#402218" stroke-width="2"/>`);
  put('<rect y="120" width="960" height="30" fill="url(#fvearth)"/><path d="M465 120Q480 131 415 150H522Q475 128 495 120Z" fill="#ad8454" opacity=".65"/>');
  let scratches='';
  for(let j=0;j<240;j++)scratches+=`M${r.int(0,958)} ${r.int(121,149)}h${r.int(1,13)}`;
  put(`<path d="${scratches}" stroke="#d9ab71" stroke-width=".65" opacity=".24"/>`);
  for(let i=0;i<8+L('gardens')*7;i++){
    const x=i%2?r.int(14,360):r.int(578,850);
    at(x,r.int(122,144),`<use href="#fvtree" transform="scale(${r.int(4,12)/10})"/>`);
  }
  const cur=s.build.queue[0];
  if(cur){
    const h=Math.min(60,60*s.build.progress/Math.max(1,F.buildCost(s,cur)));
    at(750,121,`<rect x="4" y="-${h}" width="32" height="${h}" fill="url(#fvstone)"/>
      <rect x="4" y="-${h}" width="32" height="${h}" fill="url(#fvashlar)"/>
      <path d="M0 0V-66M40 0V-66M-4 -20H44M-4 -42H44M0 0L40 -42M0 -42L40 0" stroke="#412416" stroke-width="3" fill="none"/>
      <path d="M1 0V-66M41 0V-66M-4 -21H44M-4 -43H44M1 0L41 -42M1 -42L41 0" stroke="#c29557" fill="none"/>`);
  }
  // Scope paint and symbol references when two panels coexist.
  let prefix='fv'+hashStr(s.id)+'-';
  while(document.getElementById?.(prefix+'sky')) prefix+='x';
  svg.innerHTML = parts.join('').replace(/(id="|href="#|url\(#)fv/g, '$1'+prefix);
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
