// The muster roll shares the simulation's checks. All spend/transfer actions
// revalidate after the confirmation so stale panels cannot duplicate a hero.
import { locale, tx } from '../i18n/index.js';
import { TROOPS } from '../data/troops.js';
import { renderPortrait } from '../gfx/portrait.js';
import { renderShield } from '../gfx/heraldry.js';
import { playerClan } from '../sim/player.js';
import { troopCount } from '../sim/game.js';
import { veteranTitle, SCARS } from '../sim/veterans.js';
import {
  RISE as R, riseHeroes, veteranFace, veteranInfo, elevateVeteran, commandInfo, giveCommand,
  fundCommand, grantInfo, grantFiefs, grantBeylik,
} from '../sim/rise.js';
import { el, choice, toast, canvasCopy, fmt } from './ui.js';

const t = (tr, en) => locale().startsWith('en') ? en : tr;
const money = n => fmt(n) + t(' altın', ' gold');
const note = s => el('div.df-note', { text: s });

export function risePage(ctx, root, refresh) {
  const g = ctx.g, c = playerClan(g), heroes = riseHeroes(g), veterans = g.player.veterans || [];
  root.append(el('h3', {}, t('Gaziden beye', 'From veteran to bey')),
    note(t('Beş savaştan sonra ikinci kademe ve üzerindeki erler ad kazanabilir. Sekiz savaş görenler yemin edebilir.',
      'After five battles, soldiers of tier two or higher can earn a name. Eight battles qualify them for the oath.')));
  if (!heroes.length && !veterans.length) {
    root.append(el('div.df-card', {}, t('Henüz deftere ad düşmedi.', 'No names on the roll yet.'),
      note(t('Katıldığın savaşlar', 'Battles fought') + ' · ' + fmt(g.player.stats?.battles || 0))));
    return;
  }
  if (heroes.some(h => h.alive && h.rise.rank === 'commander' && h.party)) {
    root.append(el('div.df-card.df-row', {},
      el('b', {}, t('Hanedan hazinesi', 'Clan treasury') + ' · ' + money(c.gold)),
      el('button.sk-btn.small', { disabled: g.player.gold < R.purse, onclick: () => {
        if (fundCommand(g)) refresh();
      } }, t('Ulufeye aktar', 'Fund payroll') + ' · ' + money(R.purse)),
      note(t('Kumandanların buradan er toplar ve ücret öder. Ücret ödenmeyen günler hizmetten sayılmaz.',
        'Commanders recruit and pay their soldiers from this fund. Unpaid days do not count towards service.'))));
  }
  const grid = el('div.df-grid');
  root.append(grid);
  function entry(v, h) {
    const rank = h?.rise.rank || 'veteran';
    const title = { veteran: t('Gazi', 'Veteran'), companion: t('Yoldaş', 'Companion'),
      commander: t('Kumandan', 'Commander'), bey: t('Bey', 'Bey') }[rank];
    const face = h || veteranFace(g, v);
    const art = size => canvasCopy(renderPortrait(face.genes, { size, culture: face.culture,
      age: h ? g.age(h) : face.age, frame: 'round', dead: !!h && !h.alive,
      attire: { tier: rank === 'bey' ? 5 : rank === 'commander' ? 4 : 2, colors: [g.clans[h?.clan]?.color || c.color] } }));
    const name = h?.name || veteranTitle(v);
    const card = el('section.df-card', { dataset: { rise: h?.id || v.id } },
      el('div.df-row', {}, art(74), el('div', {}, note(title), el('h3', { text: name }), note(v.home))),
      el('p', {}, tx(TROOPS[v.troop]?.name || '') + ' · ' + v.battles + t(' savaş', ' battles') +
        (SCARS[v.scar] ? ' · ' + tx(SCARS[v.scar].name) : '')));
    grid.append(card);
    const actions = el('div.df-row');
    function action(info, label, text, act) {
      const btn = el('button.sk-btn.primary', { disabled: !info.ok, onclick: async () => {
        const yes = await choice(name, el('p', { text }), [
          { label, value: true, primary: true }, { label: t('Vazgeç', 'Cancel'), value: false },
        ], { portrait: art(124) });
        if (!yes) return;
        const result = act();
        if (!result.ok) toast(result.why, 'bad');
        refresh();
        if (result.ok) root.querySelector('[data-rise="' + result.h.id + '"]')?.scrollIntoView({ block: 'nearest' });
      } }, label);
      actions.append(btn);
      if (!actions.parentNode) card.append(actions);
      if (!info.ok) card.append(note(info.why));
    }
    if (h && !h.alive) { card.append(note(t('Hatırası yaşar.', 'In remembrance.'))); return; }
    if (rank === 'bey') {
      const clan = g.clans[h.clan], s = g.settlements[h.rise.fief];
      card.append(el('div.df-row', {}, clan?.banner ? canvasCopy(renderShield(clan.banner, 42)) : null,
        el('b', {}, tx(clan?.name || '')), note(t('İlk dirliği', 'First grant') + ' · ' + s?.name)));
      return;
    }
    if (h && h.clan !== c.id) { card.append(note(t('Yollarınız ayrıldı.', 'You have parted ways.'))); return; }
    if (h?.prisonerOf) { card.append(note(t('Esarette.', 'Held captive.'))); return; }
    if (!h) {
      action(veteranInfo(g, v.id), t('Yemin ettir', 'Take oath') + ' · ' + money(R.companion),
        t(`${name} saflardan ayrılacak. ${money(R.companion)} karşılığında yoldaşın olacak ve ulufe alacak.`,
          `${name} will leave the ranks, joining you as a paid companion for ${money(R.companion)}.`),
        () => elevateVeteran(g, v.id));
    } else if (rank === 'companion') {
      const info = commandInfo(g, h.id);
      const men = info.stacks?.map(({ n, t }) => n + ' × ' + tx(TROOPS[t.id].name)).join(', ');
      card.append(note(t('Yeminden bu yana', 'Days since oath') + ' · ' + (g.day - h.rise.joined) + t(' gün', '')));
      action(info, t('Birlik ver', 'Give command') + ' · ' + money(R.commission),
        t('Görevinden ayrılıp sancağın altında bir birlik kurar. Hanedan hazinesine aktarılacak tutar ',
          'He leaves his role to lead a new party under your banner. The clan treasury receives ') +
          money(R.commission) + '. ' + t('Saflarından ayrılacaklar', 'Leaving your ranks') + ' · ' + men,
        () => giveCommand(g, h.id));
    } else {
      const p = g.parties[h.party], days = h.rise.service;
      const wage = p?.troops.reduce((sum, a) => sum + (TROOPS[a.id]?.wage || 1) * a.count, 0) || 0;
      card.append(note(t('Ücretli hizmet', 'Paid service') + ' · ' + days + (days < R.service ? '/' + R.service : '') +
        t(' gün', ' days') + ' · ' + (p ? troopCount(p) : 0) + t(' er', ' soldiers') + ' · ' + money(wage) + t('/gün', '/day')));
      const fiefs = grantFiefs(g), first = grantInfo(g, h.id, fiefs[0]?.id);
      if (!first.ok) { card.append(note(first.why)); return; }
      card.append(el('p', {}, money(R.endowment) + ' · ' + R.influence + t(' nüfuz', ' influence')));
      for (const s of fiefs) {
        const names = [s.name, ...(s.villages || []).map(id => g.settlements[id].name)].join(', ');
        action(first, t('Dirlik ver', 'Grant') + ' · ' + s.name,
          t(`${name} kendi hanedanını kuracak. ${names} ve gelirleri kalıcı olarak ona geçecek. Varsa valin dönecek.`,
            `${name} will found a vassal clan. You permanently give up ${names} and their revenues. Any governor returns.`) +
            ' −' + money(R.endowment) + ' · −' + R.influence + t(' nüfuz', ' influence'),
          () => grantBeylik(g, h.id, s.id));
      }
    }
  }
  for (const h of heroes.slice().reverse()) entry(h.rise.veteran, h);
  for (const v of veterans) entry(v);
}
