import { t } from '../i18n/index.js';
import { addTrait, changeRelation, perkEffects } from './player.js';
import { remember } from './memory.js';

export function ransomFor(g, h) {
  const c = g.clans[h.clan], mul = 1 + Math.max(0, perkEffects(g).ransom || 0);
  return Math.round((300 + (c?.tier || 1) * 400 + (h.power || 50) * 2) * mul);
}

export function exchangeList(g, h) {
  const k = g.kingdomOfClan(h.clan), ours = g.playerKingdomId();
  return Object.values(g.heroes).filter(x => {
    if (!x.alive || !x.prisonerOf || x.prisonerOf === 'player' || x.isPlayer) return false;
    const holder = g.parties[x.prisonerOf];
    return holder && (holder.clan === h.clan || (k && holder.kingdom === k.id)) &&
      (x.clan === g.player.clan || (ours && g.clans[x.clan]?.kingdom === ours));
  }).sort((a,b) => Number(b.clan === g.player.clan) - Number(a.clan === g.player.clan));
}

export function freeCaptive(g, h, action, other = null) {
  if (!h?.alive || h.prisonerOf !== 'player' || !g.player.prisonerHeroes.includes(h.id) ||
      !['ransom', 'exchange', 'release'].includes(action)) return false;
  let text;
  if (action === 'exchange') {
    if (!exchangeList(g, h).includes(other)) return false;
    const p = g.parties[other.prisonerOf];
    p.heroPrisoners = (p.heroPrisoners || []).filter(id => id !== other.id);
    other.prisonerOf = null;
    changeRelation(g, other, 12);
    text = t('{a} karşılığında {b} esaretten döndü.', { a: h.name, b: other.name });
  } else if (action === 'ransom') {
    const gold = ransomFor(g, h);
    g.player.gold += gold;
    text = t('{p1} fidye karşılığı serbest bırakıldı: +{p2}', { p1: h.name, p2: gold });
  } else {
    changeRelation(g, h, 20);
    remember(g, h, 'freed');
    addTrait(g, 'mercy', 6);
    addTrait(g, 'honor', 3);
    text = t('{p1} serbest. Bu iyiliği unutmayacak.', { p1: h.name });
  }
  h.prisonerOf = null;
  g.player.prisonerHeroes = g.player.prisonerHeroes.filter(id => id !== h.id);
  g.chronicle(text);
  g.notify(text, 'good');
  return true;
}
