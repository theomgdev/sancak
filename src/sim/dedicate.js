// Dedicating a tournament win: to the one you court, to a lord in the stands, to the town, or to no one.
// One choice per win and one short reaction; how it lands depends on who hears it.
import { t as Tt } from '../i18n/index.js';
import { changeRelation, addTrait, addRenown } from './player.js';
import { remember } from './memory.js';

export function dedicationOptions(g, s, lords) {
  const me = g.heroes[g.player.heroId], out = [];
  const sp = me?.spouse && g.heroes[me.spouse];
  if (sp?.alive) out.push({ kind: 'spouse', h: sp, label: Tt('Eşim {p1} için', { p1: sp.name }) });
  for (const [id, st] of Object.entries(g.player.courting || {})) {
    const h = g.heroes[id]; if (!h?.alive || h.spouse || st < 1) continue;
    out.push({ kind: 'court', h, label: Tt('{p1} için', { p1: h.name }) });
    if (out.length >= 3) break;
  }
  const lord = [...lords].sort((a, b) => (b.relation || 0) - (a.relation || 0))[0];
  if (lord) out.push({ kind: 'lord', h: lord, label: Tt('Tribündeki {p1} için', { p1: lord.name }) });
  out.push({ kind: 'town', label: Tt('{p1} halkı için', { p1: s.name }) });
  out.push({ kind: 'self', label: 'Kimseye. Bu zafer benim.' });
  return out;
}
// returns the line said and applies the effect
export function dedicate(g, s, o, lords = []) {
  const h = o.h, t = h?.traits || {};
  if (o.kind === 'spouse') { changeRelation(g, h, 6); return Tt('{p1} tribünde ayağa kalkıp sana el sallıyor; yüzü gururla parlıyor.', { p1: h.name }); }
  if (o.kind === 'court') {
    if ((t.valor || 0) > 0 || (t.honor || 0) > 0) {
      changeRelation(g, h, 8);
      const cs = g.player.courting; if ((cs[h.id] || 0) < 2) cs[h.id] = (cs[h.id] || 0) + 1;
      return Tt('{p1} başındaki örtüyü çıkarıp sana fırlatıyor. Kalabalık uğulduyor; bu hikâye sarayda günlerce anlatılacak.', { p1: h.name });
    }
    if ((t.mercy || 0) > 0 && (t.valor || 0) < 0) { changeRelation(g, h, 3); return Tt('{p1} yüzünü saklıyor; herkesin önünde böyle bir şey beklemiyordu. Utanmış, ama gülümsediği de görülüyor.', { p1: h.name }); }
    changeRelation(g, h, 5); return Tt('{p1} başıyla seni selamlıyor. Bu jest unutulmayacak.', { p1: h.name });
  }
  if (o.kind === 'lord') {
    if ((t.valor || 0) > 0) { changeRelation(g, h, 6); remember(g, h, 'aided'); return Tt('{p1} kadehini sana kaldırıyor: “Böyle bir kılıçla yan yana savaşmak isterim.”', { p1: h.name }); }
    if ((t.calculating || 0) > 0) { changeRelation(g, h, 3); return Tt('{p1} bu jestin bir bedeli olacağını biliyor; yine de memnun.', { p1: h.name }); }
    changeRelation(g, h, 4); return Tt('{p1} şaşırıyor, sonra başını eğerek teşekkür ediyor.', { p1: h.name });
  }
  if (o.kind === 'town') {
    for (const n of s.notables || []) n.relation = Math.min(100, (n.relation || 0) + 4);
    addTrait(g, 'generosity', 1); addRenown(g, 5);
    return 'Halk çılgına dönüyor; çocuklar adını bağırarak meydanda koşuşturuyor. Şehrin ileri gelenleri bunu unutmayacak.';
  }
  addTrait(g, 'valor', 1);
  for (const l of lords) changeRelation(g, l, -1);
  return 'Kalabalık bir an susuyor, sonra yine alkışlıyor. Tribündeki beylerden biri dudak büküyor.';
}
