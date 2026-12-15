import { locale } from '../i18n/index.js';
import { houseStatus, houseStory, peaceTerms, reconcile } from '../sim/houses.js';
import { choice, el, fmt } from './ui.js';

const say = (tr, en) => locale().startsWith('en') ? en : tr;
const sign = n => n > 0 ? '+' + n : String(n);

async function offerPeace(ctx, clan, refresh) {
  const g = ctx.g, terms = peaceTerms(g, clan.id);
  if (!terms) return refresh();
  const sponsor = g.clans[terms.sponsor];
  const options = [
    { label: say(`Diyet gönder · ${fmt(terms.gold)} altın`, `Pay restitution · ${fmt(terms.gold)} gold`),
      value: 'gold', disabled: !terms.canPay, tip: say('Diyet doğrudan karşı haneye geçer.', 'Restitution goes straight to the other house.') },
    { label: say(`Aksakalları çağır · ${terms.influence} nüfuz`, `Call the elders · ${terms.influence} influence`),
      value: 'influence', disabled: !terms.canMediate, tip: say('Hanedanın nüfuzu harcanır.', 'This spends your clan’s influence.') },
  ];
  if (sponsor) options.push({
    label: say(`${sponsor.name} araya girsin · Vefa borcu kapanır`, `Ask ${sponsor.name} to mediate · Their debt ends`),
    value: 'sponsor', tip: say('O hanenin vefa bağı ve buna bağlı ilişki artışı sona erer.', 'This ends the other house’s debt and its relationship bonus.'),
  });
  const method = await choice(clan.name, el('div', {},
    el('p', {}, say('Barışla birlikte bu davadan kalan kin ve mirasçılara geçen ilişki etkisi silinir. Krallıkların savaşı bundan etkilenmez.',
      'Peace clears the grievances and inherited penalties of this feud. Wars between realms continue.')),
    el('p.muted', {}, say(`Kesende ${fmt(g.player.gold)} altın · Hanedanda ${fmt(g.clans[g.player.clan].influence || 0)} nüfuz`,
      `Purse · ${fmt(g.player.gold)} gold · House · ${fmt(g.clans[g.player.clan].influence || 0)} influence`))),
    [...options, { label: say('Vazgeç', 'Cancel'), value: null }]);
  if (!method) return;
  reconcile(g, clan.id, method, terms.sponsor);
  refresh();
}

export function housesPage(ctx, root, refresh) {
  const g = ctx.g, ties = g.player.houseTies || [];
  root.append(el('p.df-note', {}, say(
    'Bir esiri fidyesiz bırakmak vefa, bir köyü yakmak kan davası doğurur. Hatır ya da kin üç çentiğe varınca hane reisi ve yetişen evlatlar da payını alır.',
    'Release a captive for honour or raid a village to start a feud. At three marks, the head of the house and grown children share the memory.')));
  if (!ties.length) {
    root.append(el('div.df-card', {}, el('b', {}, say('Henüz kimseyle bir hesabın yok.', 'Your house owes no debts yet.')),
      el('p', {}, say('Bir köprüyü onart. O yöredeki bey öldükten sonra bile ailesi adını hatırlasın.',
        'Restore a bridge. Even after the local lord dies, the family will remember your name.'))));
    return;
  }
  const grid = el('div.df-grid');
  for (const tie of ties) {
    const clan = g.clans[tie.clan];
    if (!clan) continue;
    const head = g.heroes[clan.leader];
    const card = el('article.df-card');
    const header = el('div.df-row', {},
      head?.alive && ctx.heroPortrait ? ctx.heroPortrait(head, 48) : null,
      el('div', {}, el('strong', {}, clan.name), el('div.df-note', {}, head?.alive ? head.name : say('Ocak sönmüş', 'No living head'))));
    card.append(header, el('h3.sk-section', {},
      el(tie.score < 0 ? 'span.neg' : tie.score > 0 ? 'span.pos' : 'span', {}, houseStatus(tie)),
      el('small', { 'aria-label': String(Math.abs(tie.score)) }, '◆'.repeat(Math.abs(tie.score)))));
    const [event, ...past] = tie.events;
    card.append(el('p', {}, houseStory(g, event)));
    for (const [id, mark] of Object.entries(tie.marks)) {
      const bearer = g.heroes[id];
      if (!bearer?.alive) continue;
      card.append(el('div.df-row', {}, el('span', {}, bearer.name),
        el(mark.applied < 0 ? 'strong.neg' : 'strong.pos', {}, say('İlişki ', 'Relation ') + sign(mark.applied))));
    }
    if (tie.settled?.method === 'personal') card.append(el('p.df-note', {},
      say('İyiliğinin karşılığını aldın.', 'Your favour was repaid.')));
    else if (tie.settled) card.append(el('p.df-note', {}, tie.settled.method === 'called'
      ? say('Başka iki ocağı barıştırarak borcunu ödedi.', 'The house repaid its debt by mediating peace.')
      : say('İki hane helalleşti.', 'The two houses made peace.')));
    else if (tie.score >= 3) card.append(el('p.df-note', {}, say('Bir kan davasında araya girmelerini isteyebilirsin.', 'You can ask them to mediate a blood feud.')));
    if (past.length) card.append(el('details', {}, el('summary', {}, say('Eski hatıralar', 'Earlier memories')),
      past.map(e => el('p.df-note', {}, houseStory(g, e)))));
    const ago = g.day - (tie.settled?.day ?? event.day);
    const footer = el('div.df-row', {}, el('small.df-note', {}, ago === 0 ? say('Bugün', 'Today')
      : ago === 1 ? say('Dün', 'Yesterday') : say(`${ago} gün önce`, `${ago} days ago`)));
    if (peaceTerms(g, clan.id)) footer.append(el('button.sk-btn.small.green', {
      type: 'button', onclick: () => offerPeace(ctx, clan, refresh),
    }, say('Barış yolları', 'Make peace')));
    card.append(footer);
    grid.append(card);
  }
  root.append(grid);
}
