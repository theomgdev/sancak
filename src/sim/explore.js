import { playerParty, addRenown, giveSkillXp } from './player.js';
import { t } from '../i18n/index.js';

export const LORE = {
  ruin: { name: 'Harabe', skill: 'engineering', action: 'Taşçı işaretlerini kopyala' },
  cave: { name: 'Mağara', skill: 'scouting', action: 'Gizli geçidi haritana işle' },
  shrine: { name: 'Türbe', skill: 'charm', action: 'Yolcuların duasını derle' },
};
export function withinReach(g, site) {
  const p = playerParty(g);
  return !!(p && site && Math.hypot(site.x - p.x, site.y - p.y) <= 4 && !g.player.enlisted && !p.prisonerHold);
}
export function explore(g, site, action) {
  if (!withinReach(g, site) || !LORE[site.kind] || !['study','purse'].includes(action) || g.player.discoveries?.[site.id]) return false;
  (g.player.discoveries ||= {})[site.id] = { day: g.day, action };
  if (action === 'study') {
    giveSkillXp(g, LORE[site.kind].skill, 65);
    addRenown(g, 1);
  } else if (site.kind === 'shrine') {
    const p = playerParty(g);
    p.morale = Math.min(100, p.morale + 4);
  } else g.player.gold += site.gold;
  g.chronicle(t('{place} keşfedildi. {story}', { place: site.name, story: site.story }));
  return true;
}
