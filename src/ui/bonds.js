import { el, sign, toast } from './ui.js';
import { locale } from '../i18n/index.js';
import { bondMorale, bondRows, talkStatus, talkTogether } from '../sim/bonds.js';
import { hashStr } from '../core/rng.js';

const say = (tr, en) => locale().startsWith('en') ? en : tr;
const days = n => say(n + ' gün', n + (n === 1 ? ' day' : ' days'));

function story({ r, kind, rift }) {
  if (r.warning) return say('Bir ateşin başına bile oturmuyorlar.', 'They will no longer share a fire.');
  if (r.truce) return say('Helalleştiler. Kalan mühlet ', 'They have made peace. Truce remaining · ') + days(r.truce);
  if (kind === 'love') return say('İkisi de eve yazdığı mektupta ötekini anıyor.', 'Each mentions the other in letters home.');
  if (rift === 'mercy') return say('Biri af diler, öteki ibret olsun ister.', 'One asks for mercy, the other for a stern example.');
  if (rift === 'honor') return say('Biri sözünden dönmez, öteki çıkarını gözetir.', 'One keeps every promise, the other counts the cost.');
  if (rift === 'valor') return say('Biri atılmak ister, öteki beklemeyi yeğler.', 'One rushes ahead, the other prefers to wait.');
  if (rift === 'calculating') return say('Biri ince hesap yapar, öteki yüreğine güvenir.', 'One weighs every move, the other trusts their heart.');
  if (kind === 'rivals') return say('Darlık günlerinde araları açıldı.', 'Hard times have driven them apart.');
  if (kind === 'friends') return [
    say('Son somunu bile bölüşürler.', 'They would share their last loaf.'),
    say('Biri yorulunca öteki heybesini yüklenir.', 'When one tires, the other carries both packs.'),
    say('Nöbeti birlikte tutmak için sözleşirler.', 'They always volunteer for the same watch.'),
    say('Birinin başladığı türküyü öteki tamamlar.', 'When one starts a tune, the other finishes it.'),
  ][hashStr(r.a + '|' + r.b) % 4];
  return say('Yol uzadıkça birbirlerini tanıyorlar.', 'They are getting to know each other on the road.');
}

export function bondsPage(ctx, root, refresh) {
  const g = ctx.g, rows = bondRows(g);
  const labels = { fellows: say('Yol arkadaşı', 'Fellow travellers'), friends: say('Dostluk', 'Friendship'),
    rivals: say('Rekabet', 'Rivalry'), love: say('Gönül bağı', 'Romance') };
  const colours = { rivals: '#ec9c76', friends: '#add29e', love: '#f4bfad', fellows: '#dbc595' };
  if (!rows.length) {
    root.append(el('div.df-card', {}, say('Aynı yola çıkan iki yoldaşın hikâyesi burada başlar. Meyhaneden en az iki yoldaş al ve onları yanında tut.',
      'Their story begins on the road. Hire at least two companions at a tavern and keep them with your party.')));
    return;
  }
  const v = bondMorale(g, rows);
  root.append(el('div.df-card', {},
    el('strong', {}, say('Bölük morali ', 'Party morale ') + sign(v)),
    el('div.df-note', {}, say('Dostluk ve sevda moral verir, rekabet düşürür. Toplam etki en çok ±3. Zafer ve ordugâh yakınlaştırır, açlık ve ödenmeyen ücretler arayı bozar.',
      'Friendship and love raise morale, rivalry lowers it. The combined effect is capped at ±3. Victories and camp bring people closer. Hunger and unpaid wages drive them apart.')),
    el('div.df-note', {}, say('Ordugâhta ya da yerleşimde her gün bir çiftle konuşabilirsin.', 'Speak with one pair a day in a pitched camp or settlement.'))));
  const grid = el('div.df-grid');
  root.append(grid);
  for (const row of rows) {
    const { r, a, b, kind, morale } = row;
    const status = talkStatus(g, r), peace = kind === 'rivals';
    const hint = {
      away: say('Bölüğünün başına dön.', 'Return to your company.'),
      road: say('Dört saat bekleyip ordugâh kur ya da bir yerleşime gir.', 'Wait four hours to pitch camp or enter a settlement.'),
      today: say('Bugünkü sohbet bitti.', 'You have spoken with a pair today.'),
      rest: say('Yeniden konuşmaya ', 'Next talk in ') + days(r.nextTalk - r.days),
      full: say('Aralarından su sızmıyor.', 'They are inseparable.'),
      ready: peace ? say('Rekabeti bitirir ve 21 gün mizaç çatışmasını önler.', 'Ends the rivalry and calms clashing temperaments for 21 days.')
        : say('Birlikte geçirilen yedi günde bir bağı güçlendirir.', 'Strengthens their bond once every seven days together.'),
    };
    const warning = r.warning && el('strong', { style: { color: colours.rivals } }, g.heroes[r.warning.id].name +
      say(' ayrılabilir. Kalan süre ', ' may leave. Time remaining · ') + days(r.warning.left));
    grid.append(el('section.df-card', { style: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '.4rem' } },
      el('div.df-row', {}, a.genes && ctx.heroPortrait?.(a, 38), el('strong', {}, a.name + ' · ' + b.name), b.genes && ctx.heroPortrait?.(b, 38)),
      el('div.df-row', {}, el('b', { style: { color: colours[kind] } }, labels[kind] + ' ' + sign(r.score)),
        el('span', {}, days(r.days)), morale ? el('span', {}, say('Moral ', 'Morale ') + sign(morale)) : null),
      warning, el('div', { style: { flexGrow: '1' } }, story(row)),
      el('button.sk-btn', { disabled: status !== 'ready', 'aria-label': (peace ? say('Aralarını bul', 'Mediate') : say('Sofrana çağır', 'Share your table')) + ' · ' + a.name + ' · ' + b.name, onclick: () => {
        if (talkTogether(g, a.id, b.id)) toast(peace ? say('El sıkışıp barıştılar.', 'They shook hands and made peace.')
          : say('Sohbet aralarını ısıttı.', 'The talk brought them closer.'), 'good');
        refresh();
      } }, peace ? say('Aralarını bul', 'Mediate') : say('Sofrana çağır · +10', 'Share your table · +10')),
      el('div.df-note', {}, hint[status])));
  }
}
