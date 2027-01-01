import { calendarDay } from '../sim/calendar.js';
// Sancak — the dynasty tree: every generation of the player's house, couples side by side,
// children hanging beneath, the fallen in ash-grey, the head of the house crowned.
// Built from plain DOM cards over one SVG of connecting lines, inside a scrollable vellum sheet.
import { t as Tt, LANG } from '../i18n/index.js';
import { heroPortrait, dateParts, heroAge, openEncyclopedia } from './encyclopedia.js';

const CARD = 118, GAP = 14, CPL = 8, ROW = 178, PAD = 30;

export function lineageTree(ctx, c, UI) {
  const E = (...a) => UI.el(...a);
  const g = ctx.g;
  const H = id => (id && g.heroes[id]) || null;
  const members = (c.members || []).map(H).filter(Boolean);
  const blood = members.filter(h => !h.companionOf || H(h.spouse)?.clan === c.id);
  if (!blood.length) return E('p.rl-empty', {}, LANG==='en' ? 'Your family tree has only one branch.' : 'Soyağacın henüz tek bir daldan ibaret.');
  const inHouse = h => h && (h.clan === c.id || blood.includes(h));
  // find the oldest ancestor of each member that still belongs to the house
  const roots = new Set();
  for (const h of blood) {
    let x = h, guard = 0;
    while (guard++ < 40) { const p = [H(x.father), H(x.mother)].find(inHouse); if (!p) break; x = p; }
    roots.add(x);
  }
  // A late spouse keeps the link after the survivor becomes single. Display
  // that pair once, unless the survivor has since formed a new household.
  const partners = new Map();
  for (const h of members) {
    const sp = H(h.spouse);
    if (!sp || sp===h || (sp.spouse && sp.spouse!==h.id) || partners.has(sp.id)) continue;
    partners.set(h.id,sp); partners.set(sp.id,h);
  }
  // A married-in partner is drawn alongside the branch already in the tree.
  for (const r of roots) {
    const sp = partners.get(r.id);
    if (sp && [H(sp.father),H(sp.mother)].some(inHouse)) roots.delete(r);
  }
  const seen = new Set();
  const unit = (h, depth) => {
    seen.add(h.id);
    const partner = partners.get(h.id);
    const sp = partner && !seen.has(partner.id) ? partner : null;
    if (sp) seen.add(sp.id);
    const kidIds = [...new Set([...(h.children || []), ...(sp?.children || [])])];
    const kids = kidIds.map(H).filter(k => k && !seen.has(k.id)).sort((a, b) => a.birthDay - b.birthDay);
    const u = { h, sp, depth, kids: [] };
    if (depth < 8) for (const k of kids) if (!seen.has(k.id)) u.kids.push(unit(k, depth + 1));
    u.own = sp ? CARD * 2 + CPL : CARD;
    const kw = u.kids.reduce((a, k) => a + k.w, 0) + GAP * 2 * Math.max(0, u.kids.length - 1);
    u.w = Math.max(u.own, kw);
    return u;
  };
  const tops = [];
  for (const r of [...roots].sort((a, b) => a.birthDay - b.birthDay)) {
    if (!seen.has(r.id)) tops.push(unit(r, 0));
  }
  let maxD = 0;
  const place = (u, x0) => {
    maxD = Math.max(maxD, u.depth);
    u.x = x0 + (u.w - u.own) / 2; u.y = PAD + u.depth * ROW;
    let kx = x0 + (u.w - (u.kids.reduce((a, k) => a + k.w, 0) + GAP * 2 * Math.max(0, u.kids.length - 1))) / 2;
    for (const k of u.kids) { place(k, kx); kx += k.w + GAP * 2; }
  };
  let X = PAD; for (const t of tops) { place(t, X); X += t.w + GAP * 4; }
  const W = X - GAP * 4 + PAD, Ht = PAD * 2 + maxD * ROW + 150;

  const sheet = E('div.ln-sheet', { style: { width: W + 'px', minWidth:0, height: Ht + 'px' } });
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', W); svg.setAttribute('height', Ht); svg.setAttribute('class', 'ln-lines');
  const line = (d, cls) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('class', cls || ''); svg.append(p); };
  const leader = c.leader;
  let meCard = null;
  const card = (h, x, y, married) => {
    const age = Math.floor(heroAge(g, h));
    const born = dateParts(calendarDay(g,h.birthDay)).year;
    const life = h.alive ? Tt('{p1} · {p2} yaşında', { p1: born, p2: age }) : `${born} – ${dateParts(calendarDay(g,h.deathDay ?? g.day)).year} †`;
    const hero = H(g.player.heroId), partner = H(hero.spouse);
    const earlier = partner && [h.mother,h.father].includes(partner.id) && ![h.mother,h.father].includes(hero.id);
    const outsider = married && h.clan !== c.id;
    const el = E('button.ln-card' + (h.alive ? '' : '.dead') + (h.isPlayer ? '.me' : '') + (outsider ? '.in-law' : ''), {
      type:'button', style: { left: x + 'px', top: y + 'px', width: CARD + 'px', border:0 },
      tip: () => E('div', {}, E('b',{},h.name), E('div',{},life),
        h.deathCause ? E('div',{},h.deathCause) : null,
        outsider ? E('div',{},LANG==='en' ? 'By marriage' : 'Evlilikle gelen') : null),
      onclick: () => { if (h.alive && ctx.openCharacter && h.clan === c.id) ctx.openCharacter(h.id); else openEncyclopedia(ctx, { type: 'hero', id: h.id }); },
    },
      h.id === leader ? E('div.ln-crown', {}, '♛') : null,
      E('div.ln-pt', {}, heroPortrait(g, h, 64)),
      E('b', {}, h.name),
      E('span', { title: life }, earlier ? (LANG==='en' ? 'Stepchild · ' : 'Üvey · ') + age : life));
    if (h.isPlayer) meCard = { x, y };
    sheet.append(el);
  };
  const walk = u => {
    const [a, b] = u.sp ? [u.h, u.sp].sort((p, q) => (p.female ? 1 : 0) - (q.female ? 1 : 0)) : [u.h, null];
    card(a, u.x, u.y, a !== u.h);
    if (b) {
      card(b, u.x + CARD + CPL, u.y, b !== u.h);
      line(`M${u.x + CARD - 2} ${u.y + 44} H${u.x + CARD + CPL + 2}`, 'ln-wed');
      sheet.append(E('div.ln-ring', { style: { left: (u.x + CARD + CPL / 2 - 7) + 'px', top: (u.y + 36) + 'px' } }, '♥'));
    }
    if (u.kids.length) {
      const sx = u.x + u.own / 2, sy = u.y + 132, my = u.y + ROW - 22;
      line(`M${sx} ${sy} V${my}`);
      const xs = u.kids.map(k => k.x + (k.sp && k.h.female ? CARD + CPL : 0) + CARD / 2);
      if (xs.length > 1) line(`M${Math.min(...xs)} ${my} H${Math.max(...xs)}`);
      else if (Math.abs(xs[0] - sx) > 1) line(`M${sx} ${my} H${xs[0]}`);
      for (const x of xs) line(`M${x} ${my} V${u.y + ROW}`);
      u.kids.forEach(walk);
    }
  };
  tops.forEach(walk);
  sheet.prepend(svg);
  for (let d = 0; d <= maxD; d++) sheet.append(E('div.ln-gen', { style: { top: (PAD + d * ROW + 54) + 'px' } }, romanGen(d + 1)));

  const scroller = E('div.ln-scroll', {}, sheet);
  const living = blood.filter(h => h.alive).length, gens = maxD + 1;
  const wrap = E('div.ln', {},
    E('div.ln-head', {},
      E('span', {}, Tt('{p1}. kuşak', { p1: gens })), E('span', {}, Tt('{p1} yaşayan, {p2} ölü kan bağı', { p1: living, p2: blood.length - living })),
      E('span.muted', {}, LANG==='en' ? 'Select a portrait to see that person’s story. The crown marks the head of the house.'
        : 'Bir portre seçerek kişinin hikâyesini açabilirsin. Taç, hanedanın reisini gösterir.')),
    scroller);
  // bring the player's card into view once the sheet is on the page
  requestAnimationFrame(() => { if (meCard) { scroller.scrollLeft = Math.max(0, meCard.x - scroller.clientWidth / 2 + CARD / 2); scroller.scrollTop = Math.max(0, meCard.y - 40); } });
  // drag to pan
  let drag = null;
  scroller.addEventListener('pointerdown', e => { if (e.target.closest('.ln-card')) return; drag = { x: e.clientX, y: e.clientY, l: scroller.scrollLeft, t: scroller.scrollTop }; scroller.setPointerCapture(e.pointerId); scroller.classList.add('grab'); });
  scroller.addEventListener('pointermove', e => { if (!drag) return; scroller.scrollLeft = drag.l - (e.clientX - drag.x); scroller.scrollTop = drag.t - (e.clientY - drag.y); });
  const release = () => { drag = null; scroller.classList.remove('grab'); };
  for (const event of ['pointerup','pointercancel','lostpointercapture']) scroller.addEventListener(event,release);
  return wrap;
}
function romanGen(n) { return ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n - 1] || String(n); }
