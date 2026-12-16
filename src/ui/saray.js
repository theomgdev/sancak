import { el, fmt, sign, toast } from './ui.js';
import { locale } from '../i18n/index.js';
import { GOODS } from '../data/goods.js';
import { sarayArt } from '../gfx/saray.js';
import { SARAY_COST, SARAY_WORKS, sarayLimit, sarayBeds, sarayClosed, saraySite, sarayLocal, buildSaray, manageSaray, guestOffer } from '../sim/saray.js';

const say = (tr, en) => locale().startsWith('en') ? en : tr;
const note = (...text) => el('div.df-note', {}, ...text);
const title = (...text) => el('h3', {}, ...text);
const row = (...text) => el('div.df-row', {}, ...text);
const card = (...content) => el('div.df-card', {}, ...content);
const price = n => fmt(n) + say(' altın', ' gold');
const button = (label, click, disabled = false) => el('button.sk-btn', { disabled, onclick: click }, label);
// Pricing and stocking refresh the accounts but do not rebuild a courtyard.
// Keep one painting per visible inn in this ledger, never in the saved state.
const artByPage = new WeakMap();
function courtyard(root, g, town, h, closed) {
  if (!artByPage.has(root)) artByPage.set(root,new Map());
  const pages = artByPage.get(root);
  const state = [g.day, g.hour, !!closed, h.rate==='shut', h.last?.guests, h.rooms, h.kitchen, h.stable, h.keeper].join('|');
  if (pages.get(h.town)?.state !== state)
    pages.set(h.town,{state,canvas:sarayArt(g,town,h,!!closed)});
  return pages.get(h.town).canvas;
}
const captions = () => ({
  regular: say('Pazar ücreti', 'Standard'), premium: say('Seçkin sofra', 'Premium'),
  alms: say('Vakıf sofrası', 'Charity'), shut: say('Kapalı', 'Closed'),
});

export function sarayPage(ctx, root, refresh) {
  const g = ctx.g, p = g.parties[g.player.partyId], inns = g.player.inns || [];
  const nearby = Object.values(g.settlements).filter(s => s.kind === 'town' && !s.saray &&
    (p?.inSettlement === s.id || (p && Math.hypot(p.x - s.x, p.y - s.y) <= 8)));
  const s = nearby.find(x => p?.inSettlement === x.id) || nearby[0];
  const count = inns.length + '/' + sarayLimit(g);
  const intro = card(row(title(say('Hanların ', 'Your inns ') + count), price(g.player.gold)),
    note(say('Şehir kapısına han kur. Kafileler ve çevre köyler müşteri getirir. Tahıl önce kendi ambarından, sonra pazardan alınır.',
      'Build outside a town gate. Caravans and nearby villages bring guests. Grain comes from your stores first, then the market.')));
  if (!inns.length) intro.append(sarayArt(g, s));
  if (s || !inns.length) {
    const why = saraySite(g, s);
    intro.append(row(title(s?.name || say('Şehir kapısına gel', 'Visit a town gate')),
      button(say('Kervansaray kur · ', 'Build caravanserai · ') + price(SARAY_COST), () => {
        if (buildSaray(g, s)) {
          ctx.markSettlementsDirty?.();
          toast(say('Hanın kapıları açıldı.', 'The inn is open.'), 'good');
        }
        refresh();
      }, !!why)), note(why || say('Yolcu başına altı altın. Gündelik ve kira 13 altın.', 'Six gold per guest. Rent and wages cost 13 per day.')));
  }
  root.append(intro);
  for (const h of inns) {
    const town = g.settlements[h.town];
    if (!town) continue;
    const closed = sarayClosed(g, town);
    const act = id => {
      if (!manageSaray(g, town, id)) toast(say('Koşulları kontrol et. Mal alışverişi için hana gel.',
        'Check the requirements. Visit the inn to exchange goods.'), 'war');
      refresh();
    };
    const panel = card(row(title(town.name + say(' Hanı', ' Inn')), say('İtibar ', 'Reputation ') + h.reputation + '/100',
      el('span', {}, say('Toplam kazanç ', 'Lifetime net ') + sign(h.earned)), el('span', {}, fmt(h.visitors) + say(' yolcu', ' guests'))),
      courtyard(root,g,town,h,closed));
    root.append(panel);
    if (closed) { panel.append(note(closed)); continue; }
    const local = sarayLocal(g,town), unavailable = g.player.enlisted || p?.prisonerHold;
    const last = h.last;
    if (last) panel.append(row(title(say('Son hesap ', 'Last net ') + sign(last.net)),
      el('span', {}, say('Hasılat ', 'Revenue ') + fmt(last.income)), el('span', {}, say('Gider ', 'Costs ') + fmt(last.cost))),
      note(last.guests + '/' + sarayBeds(h) + say(' yatak · ', ' beds · ') + last.fed + say(' öğün · ', ' meals · ') +
        last.caravans + say(' kervan · ', ' caravans · ') + last.bought + say(' çuval alındı', ' sacks bought')),
      note(say('Son açık günler, yeniden eskiye ', 'Recent trading days, newest first ') + h.log.map(sign).join(' · ')));
    else panel.append(note(h.rate === 'shut' ? say('Kapılar kapalı, gider yok.', 'Closed. No running costs.')
      : say('İlk hesap ertesi gün kesilir.', 'First accounts arrive tomorrow.')));
    if (unavailable) {
      panel.append(note(say('Hanın işlerini görmek için bölüğünün başına dön.', 'Return to your company to run the inn.')));
      continue;
    }
    const rates = row();
    for (const [id, label] of Object.entries(captions())) rates.append(button((h.rate === id ? '✓ ' : '') + label, () => act(id), h.rate === id));
    panel.append(rates, note(say('Pazar 6, seçkin 10, vakıf 2 altın alır. Seçkin sofra müşteri ve itibar kaybettirir. Vakıf ikisini de artırır.',
      'Standard charges 6 gold, premium 10, charity 2. Premium reduces demand and reputation. Charity increases both.')));
    if (last && last.fed < last.guests)
      panel.append(el('p.gold',{},say('Tahıl yetmedi. Doymayan yolcu sayısı ', 'Grain ran short. Guests left unfed ') + (last.guests-last.fed)
        + say(' · İtibar kaybı en çok 3', ' · Up to 3 reputation lost')));
    const v = h.guest;
    if (v && v.until >= g.day && h.rate !== 'shut') {
      const o = guestOffer(v);
      panel.append(card(title(v.name + ' · ' + (v.until === g.day ? say('Son gün','Last day')
        : (v.until - g.day) + say(' gün kaldı', ' days left'))), el('p', {}, o.text),
        row(button(say('Yardım et · ', 'Help · ') + price(o.cost), () => act('help'), g.player.gold < o.cost),
          button(el('span', {}, say('Satın al · ', 'Buy · '), '3 × ', GOODS[o.good].name, ' · ', price(o.price)), () => act('trade'), !local || g.player.gold < o.price)),
        note(say('Yardım en çok 9 itibar ve 1 şehir sadakati verir. Alışveriş için hana gel.',
          'Giving aid grants up to 9 reputation and 1 town loyalty. Trade in person.'))));
    }
    const works = el('div.df-grid');
    for (const [id, label, staff, effect] of [
      ['rooms', say('Odalar', 'Rooms'), h.host, say('Üst kat 12 yatağı 20’ye çıkarır.', 'Upper gallery expands 12 beds to 20.')],
      ['kitchen', say('Mutfak', 'Kitchen'), h.cook, say('İkinci ocakla çuval başına 9 öğün, öğün başına 5 altın.', 'A second hearth serves 9 meals per sack at 5 gold each.')],
      ['stable', say('Ahır', 'Stables'), h.groom, say('Kervan başına 22 altın, günlük gider +2.', '22 gold per caravan, daily costs +2.')],
      ['keeper', say('Kâtip', 'Clerk'), h.clerk, say('İki müşteri daha çeker, günlük gider +5.', 'Attracts two more guests, daily costs +5.')],
    ]) works.append(card(title(label + ' · ' + staff), note(effect),
      h[id] ? el('b.gold', {}, say('Hizmette', 'In service')) :
        button((id === 'keeper' ? say('İşe al · ', 'Hire · ') : say('Genişlet · ', 'Expand · ')) + price(SARAY_WORKS[id]),
          () => act(id), g.player.gold < SARAY_WORKS[id])));
    panel.append(works, row(say('Ambarda ', 'Stored grain ') + (h.grain || 0) + '/20',
      button(say('5 çuval tahıl bırak', 'Deliver 5 sacks of grain'), () => act('supply'), !local || (h.grain || 0) > 15 || !(g.player.inventory.goods.grain >= 5))));
    if (!local) panel.append(note(say('Tahıl bırakmak için hana gel.', 'Visit the inn to deliver grain.')));
    for (const story of h.stories) panel.append(note(story.name + ' · ' +
      (story.choice === 'help' ? guestOffer(story).result : say('Malını sana sattı.', 'Sold you their goods.'))));
  }
}
