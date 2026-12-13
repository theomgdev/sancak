// Dedicating a tournament win: to the one you court, to a lord in the stands, to the town, or to no one.
// One choice per win and one short reaction; how it lands depends on who hears it.
import { changeRelation, addTrait, addRenown } from './player.js';
import { remember } from './memory.js';

export function dedicationOptions(g, s, lords) {
  const me = g.heroes[g.player.heroId], out = [];
  const sp = me?.spouse && g.heroes[me.spouse];
  if (sp?.alive) out.push({ kind: 'spouse', h: sp, label: `Eşim ${sp.name} için` });
  for (const [id, st] of Object.entries(g.player.courting || {})) {
    const h = g.heroes[id]; if (!h?.alive || h.spouse || st < 1) continue;
    out.push({ kind: 'court', h, label: `${h.name} için` });
    if (out.length >= 3) break;
  }
  const lord = [...lords].sort((a, b) => (b.relation || 0) - (a.relation || 0))[0];
  if (lord) out.push({ kind: 'lord', h: lord, label: `Tribündeki ${lord.name} için` });
  out.push({ kind: 'town', label: `${s.name} halkı için` });
  out.push({ kind: 'self', label: 'Kimseye. Bu zafer benim.' });
  return out;
}
// returns the line said and applies the effect
export function dedicate(g, s, o, lords = []) {
  const h = o.h, t = h?.traits || {};
  if (o.kind === 'spouse') { changeRelation(g, h, 6); return `${h.name} tribünde ayağa kalkıp sana el sallıyor; yüzü gururla parlıyor.`; }
  if (o.kind === 'court') {
    if ((t.valor || 0) > 0 || (t.honor || 0) > 0) {
      changeRelation(g, h, 8);
      const cs = g.player.courting; if ((cs[h.id] || 0) < 2) cs[h.id] = (cs[h.id] || 0) + 1;
      return `${h.name} başındaki örtüyü çıkarıp sana fırlatıyor. Kalabalık uğulduyor; bu hikâye sarayda günlerce anlatılacak.`;
    }
    if ((t.mercy || 0) > 0 && (t.valor || 0) < 0) { changeRelation(g, h, 3); return `${h.name} yüzünü saklıyor; herkesin önünde böyle bir şey beklemiyordu. Utanmış, ama gülümsediği de görülüyor.`; }
    changeRelation(g, h, 5); return `${h.name} başıyla seni selamlıyor. Bu jest unutulmayacak.`;
  }
  if (o.kind === 'lord') {
    if ((t.valor || 0) > 0) { changeRelation(g, h, 6); remember(g, h, 'aided'); return `${h.name} kadehini sana kaldırıyor: “Böyle bir kılıçla yan yana savaşmak isterim.”`; }
    if ((t.calculating || 0) > 0) { changeRelation(g, h, 3); return `${h.name} bu jestin bir bedeli olacağını biliyor; yine de memnun.`; }
    changeRelation(g, h, 4); return `${h.name} şaşırıyor, sonra başını eğerek teşekkür ediyor.`;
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
