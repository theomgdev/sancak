// How strangers speak to you: the name you have made decides it. A nobody is "yolcu"; a known blade gets
// a nod; a lord is "beyim"; in your own realm, a ruler is bowed to. Words only: nothing here changes a price
// or a gate. A disguise hides your name too.
import { attireOf } from './attire.js';
import { t as Tt, LANG as TLANG } from '../i18n/index.js';

// 0 unknown, 1 heard of, 2 famous, 3 a lord here, 4 the ruler here
export function standingHere(g, s) {
  const c = g.clans[g.player.clan], h = g.heroes[g.player.heroId];
  if (!c || !h) return 0;
  if (g.player.disguisedUntil > g.day * 24 + g.hour) return 0;
  const k = g.kingdomOfSettlement?.(s);
  if (k && k.ruler === c.id) return 4;
  if (s.owner === c.id || (k && c.kingdom === k.id && !g.player.mercenaryOf)) return 3;
  const r = c.renown || 0;
  if (r >= 500 || c.tier >= 3) return 2;
  if (r >= 150) return 1;
  return 0;
}
export function titleFor(g, level) {
  const f = g.heroes[g.player.heroId]?.female;
  if (TLANG === 'en') return [f ? 'sister' : 'traveller', f ? 'good woman' : 'good man', f ? 'madam' : 'sir', f ? 'my lady' : 'my lord', f ? 'Your Highness' : 'Your Majesty'][level];
  return [f ? 'bacım' : 'yolcu', f ? 'hanım' : 'yiğit', f ? 'hanımım' : 'ağam', f ? 'hanımefendi' : 'beyim', f ? 'sultanım' : 'hünkârım'][level];
}
const LINES = {
  village: [
    null,
    'Çeşme başındaki kadınlar fısıldaşıyor: “Bu o, hani haydutları kovalayan.”',
    'Köyün yaşlıları ayağa kalkıyor: “Hoş geldin, {t}. Adın senden önce geldi.”',
    'Kâhya koşarak geliyor, elini öpmeye uzanıyor: “Buyur, {t}, köy senin köyün.”',
    'Köylüler yol kenarına diziliyor, başlar eğik. Çocuklar annelerinin eteğine saklanıyor.',
  ],
  town: [
    null,
    'Pazarda bir tüccar seni tanıyor: “Sen o meşhur kılıç değil misin? Bir bak, sana iyi mal ayırırım.”',
    'Muhafız selam duruyor: “Hoş geldin, {t}. Şehirde adın konuşuluyor.”',
    'Muhafızlar mızraklarını kaldırıyor: “Yol açın! Buyurun, {t}.”',
    'Kapıda borazanlar çalıyor; halk yol boyunca diz çöküyor: “Çok yaşa, {t}!”',
  ],
};
// once a week per place at most, so it greets rather than nags
export function greetingHere(g, s) {
  const lv = standingHere(g, s); if (!lv) return null;
  const seen = (g.player.greeted ||= {});
  if (seen[s.id] && g.day - seen[s.id] < 7) return null;
  seen[s.id] = g.day;
  const set = LINES[s.kind === 'village' ? 'village' : 'town'];
  // rags make the famous look odd: they still know you, but say it differently
  const ragged = attireOf(g, g.heroes[g.player.heroId]) === 'rags' && lv >= 2;
  const line = ragged ? 'Biri seni tanıyor ama kılığına bakıp gözlerine inanamıyor: “Bu hâl ne, {t}?”' : set[lv];
  return Tt(line, { t: titleFor(g, lv) });
}
