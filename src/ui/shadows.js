import { locale, tx } from '../i18n/index.js';
import { SECRETS, secretsOn } from '../sim/intrigue.js';
import { BOUNTY_AT } from '../sim/bounty.js';
import { renderPortrait } from '../gfx/portrait.js';
import { renderShield } from '../gfx/heraldry.js';
import { SHADOW, shadowTown, shadowInfo, shadowAct } from '../sim/shadows.js';
import { el, canvasCopy, fmt, sign, toast } from './ui.js';

const t = (tr, en) => locale().startsWith('en') ? en : tr;
const note = s => el('div.df-note', { text: s });
const money = n => fmt(n) + t(' altın', ' gold');
const days = n => fmt(n) + t(' gün', n === 1 ? ' day' : ' days');
const rank = level => [t('Yabancı', 'Stranger'), t('Sırdaş', 'Confidant'), t('Sözcü', 'Speaker'), t('Meclis üyesi', 'Councillor')][level];
const name = seed => [
  t('Kül Meclisi', 'Council of Ash'), t('Yedi Kandil', 'Seven Lamps'),
  t('Kara Mühür', 'Black Seal'), t('Gece Kervanı', 'Night Caravan'),
  t('Sessiz Çınar', 'Silent Plane Tree'), t('Bakır Hilal', 'Copper Crescent'),
][seed % 6];

function emblem(seed) {
  return canvasCopy(renderShield({ field: ['sable', 'purpure', 'gules', 'azure'][seed % 4],
    chargeT: 'or', charge: ['wolf', 'star8', 'eagle2', 'horse', 'tree', 'crescent'][seed % 6] }, 124), 62, 62);
}
function face(n, job) {
  if (!n) return null;
  const art = n.genes && renderPortrait(n.genes, { size: 100, culture: n.culture, age: n.age, female: n.female,
    frame: 'round', attire: { tier: n.type === 'gang' ? 2 : 1, colors: ['#522c38', '#c6a76c'] } });
  return el('div.df-row', {}, art ? canvasCopy(art, 50, 50) : null,
    el('div', {}, el('b', { text: n.name }), note(job + ' · ' + sign(n.relation || 0))));
}

function letter(g, c) {
  const lord = g.heroes[c.letter?.lord];
  const known = lord?.alive && secretsOn(g, lord).some(a => a.kind === c.letter.kind && a.from === 'shadows');
  return el('div', {}, c.until > g.day ? note(t('Haberci · ', 'Informant · ') + days(c.until - g.day)) : null,
    c.report ? note(c.report.source + ' · ' + days(g.day - c.report.day) + t(' önce · Asayiş ', ' ago · Security ') + c.report.security +
      (c.report.grain ? t(' · Tahıl ', ' · Grain ') + money(c.report.grain) : '')) : null,
    known ? el('div.gold', {}, lord.name + ' · ' + tx(SECRETS[c.letter.kind].name) +
      t(' · Sırrı kullanmak için kendisiyle konuş.', ' · Speak to them to use the secret.')) : null);
}

export function shadowsPage(ctx, root, refresh) {
  const g = ctx.g, town = shadowTown(g), networks = g.player.shadows?.towns || {};
  root.append(note(t('Her şehrin ayrı bir meclisi var. Üç günde bir söz alırsın. Yedi gün söz almazsan nüfuzun erir. 30’un altına inersen meclis üyeliğini yitirirsin.',
    'Each town has its own circle. Act once every three days. After a week of silence your influence fades. Below 30 you lose your seat.')));
  if (!town) {
    root.append(el('div.df-card.df-row', {}, emblem(g.seed),
      el('div', {}, el('h3', {}, t('Kandiller henüz yanmadı', 'The lamps are still dark')),
        note(t('Açık bir şehir kapısına yaklaş. Kapılar sana kapalıysa önce şehre girmelisin.',
          'Approach an open town gate. If barred, you must gain entry first.')))));
  } else {
    const { chief, merchant, artisan, c, seed, rank: level, income, open, contactFee, crime, tale } = shadowInfo(g, town);
    const stories = [
      t('Fırınların önünde sıra uzuyor. Meclis, gecenin hasılatıyla ekmek dağıtmayı tartışıyor.',
        'Bread queues lengthen. The circle debates feeding the poor with the night’s takings.'),
      t('Çarşıdaki yangından üç dükkân kurtulmuş. Esnaf yardım bekliyor, meclis payını istiyor.',
        'Three shops survived the bazaar fire. Traders plead for aid while the circle demands its share.'),
      t('Hanın avlusunda boş çuvallar var. Tüccarlar borç defterini açtı, çıraklar sofra bekliyor.',
        'Empty sacks line the inn yard. Merchants open their ledgers while apprentices wait for supper.'),
    ];
    root.append(el('section.df-card', {},
      el('div.df-row', {}, emblem(seed), el('div', {}, el('h3', {}, town.name + ' · ' + name(seed)),
        note(rank(level) + t(' · Nüfuz ', ' · Influence ') + c.sway + '/100 · ' + t('Sandık ', 'Chest ') + money(c.chest)),
        el('div' + (crime >= BOUNTY_AT ? '.neg' : '.df-note'), {}, t('Suç ', 'Crime ') + crime + ' · ' +
          t('Başına ödül konma eşiği ', 'Bounty threshold ') + BOUNTY_AT + t(' · Asayiş ', ' · Security ') + Math.round(town.security ?? 60)))),
      el('p', {}, stories[tale]),
      el('div.df-row', {}, face(chief, t('Çete başı', 'Gang chief')), face(artisan, t('Zanaatkâr', 'Artisan')),
        face(merchant, t('Tüccar', 'Merchant'))), letter(g, c)));
    if (c.last) root.append(el('div.gold', {}, t('Son karar · ', 'Last decision · ') + money(c.last.gold) +
      t(' · Suç ', ' · Crime ') + sign(c.last.crime) + t(' · Nüfuz ', ' · Influence ') + sign(c.last.sway)));
    if (c.next > g.day) root.append(note(t('Sıradaki meclise kalan süre · ', 'Next council in · ') + days(c.next - g.day)));
    const action = (id, title, detail) => el('div', {},
      el('button.sk-btn.small', { disabled: !open[id], dataset: { shadow: id }, onclick: () => {
        if (!shadowAct(g, town, id)) return toast(t('Meclis dağıldı.', 'The circle dispersed.'), 'war');
        refresh();
      } }, title), note(detail));
    root.append(el('div.df-card.df-grid', { style: { rowGap: '1rem' } },
      action('bread', t('Sofra kur', 'Feed the poor') + ' · ' + money(90),
        t('Nüfuz +10 · Asayiş +1 · Zanaatkâr ve çete başıyla aran düzelir.',
          'Influence +10 · Security +1 · Gain favour with the artisan and chief.')),
      action('share', t('Kara payı al', 'Take illicit proceeds') + ' · +' + money(income),
        t('Nüfuz +17 · Suç +8 · Asayiş −2 · Tüccarın güveni ve şerefin azalır. Sandıkta en az 45 altın gerek.',
          'Influence +17 · Crime +8 · Security −2 · Lose merchant trust and honour. Needs 45 gold in the chest.')),
      action('contact', t('Haberci tut', 'Hire informant') + ' · ' + money(contactFee),
        t('20 nüfuz gerek. 14 gün boyunca çarşı fiyatları ve asayiş haberleri gelir. Her beyden en çok bir yeni sır.',
          'Requires 20 influence. Get prices and security reports for 14 days. At most one fresh secret per lord.')),
      !c.seated ? action('seal', t('Meclise gir', 'Take a seat') + ' · ' + money(SHADOW.seal),
        t('60 nüfuz ve çete başıyla +8 ilişki gerek. Sandıktan pay alabilir veya esnafla barışabilirsin.',
          'Requires 60 influence and +8 with the chief. Unlock a weekly cut or make peace with traders.')) : [
        action('dues', t('Haftalık pay', 'Weekly cut') + ' · +' + money(SHADOW.dues),
          t('Nüfuz −8 · Suç +10 · Asayiş −3 · Tüccarın güveni ve şerefin azalır.', 'Influence −8 · Crime +10 · Security −3 · Lose trust and honour.') +
            (c.payAfter > g.day ? ' · ' + days(c.payAfter - g.day) : '')),
        action('peace', t('Esnafla barış', 'Make peace'),
          t('Sandıktan 90 altın · Nüfuz −4 · Asayiş +4 · Esnafla aran ve şerefin düzelir.',
            '90 gold from the chest · Influence −4 · Security +4 · Restore trust and honour.')),
      ]));
  }
  for (const [sid, c] of Object.entries(networks)) {
    const s = g.settlements[sid];
    if (!s || town === s) continue;
    const info = shadowInfo(g, s);
    if (!info) continue;
    root.append(el('section.df-card.df-row', {}, emblem(info.seed),
      el('div', {}, el('h3', {}, s.name + ' · ' + name(info.seed)),
        note(rank(info.rank) + ' · ' + c.sway + '/100'), letter(g, c))));
  }
}
