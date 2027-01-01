import { passage, HOURS, costTime } from './rest.js';
import { LANG, t, tx, locale } from '../i18n/index.js';
import { civilDate, historyDay } from '../sim/calendar.js';
import { LORE, explore, withinReach, shrineMorale } from '../sim/explore.js';
import { SKILL_INDEX } from '../data/skills.js';
import { choice, el, toast } from './ui.js';
import { playerParty } from '../sim/player.js';
import { addHereAction } from './here.js';

export async function inspectLandmark(ctx, site) {
  const { g } = ctx, here = withinReach(g, site), done = g.player.discoveries?.[site.id];
  ctx.paused = true;
  const info = LORE[site.kind];
  const text = el('div.sk-legend', {}, el('div.gold', {}, tx(info.name) + ' · ' + site.town), el('p', {}, site.story));
  const skill = tx(SKILL_INDEX[info.skill].name);
  const en = LANG === 'en', spring = site.kind === 'shrine', bonus = spring && shrineMorale(g);
  const gain = spring ? (en ? `Rest by the spring · +${bonus.toLocaleString(locale())} morale`
    : `Pınarda soluklan · +${bonus.toLocaleString(locale())} moral`)
    : t('Eski keseyi al · +{gold} altın', { gold: site.gold });
  if (done) text.append(el('p.muted', {}, (en ? 'Visited · ' : 'Ziyaret · ') + civilDate(historyDay(g, done.day), en)));
  const actions = !here ? [{ label: 'Yola koyul', value: 'go' }] : done ? [] : [
    { label: tx(info.action) + ' · ' + skill + ' +65 XP · ' + tx('Ün') + ' +1'+costTime(HOURS.explore), value: 'study' },
    { label: gain+costTime(HOURS.shrine), value: 'purse', disabled: spring && !bonus,
      tip: spring && !bonus ? (en ? 'Morale is already full.' : 'Bölüğün morali zaten tam.') : null },
  ];
  const answer = await choice(site.name, text, [...actions, { label: 'Dön', value: null }]);
  if (answer === 'go') ctx.visitLandmark(site);
  else if (explore(g, site, answer)) {
    await passage(ctx,answer==='study'?'explore':'shrine',undefined,{place:site.name});
    ctx.audio?.sfx(answer === 'purse' && site.kind !== 'shrine' ? 'coins' : 'click');
    toast(answer === 'study' ? tx(info.action) + ' · ' + skill : gain, 'good');
    ctx.markSettlementsDirty(); ctx.refresh();
  }
}

addHereAction({
  id: 'legends', order: 45, icon: 'look', label: () => 'Yöre efsaneleri',
  sub: () => 'Yakındaki harabe, mağara ve türbeleri sor.',
  run: async ctx => {
    const g = ctx.g, p = playerParty(g);
    const d = s => Math.round(Math.hypot(s.x-p.x,s.y-p.y));
    const sites = [...ctx.landmarks.values()].filter(Boolean).sort((a,b)=>d(a)-d(b)).slice(0,6);
    const site = await choice('Yöre efsaneleri', 'Bir yer seç. Yola çıkmadan önce hikâyesini dinleyebilirsin.',
      [...sites.map(s => ({ label: (g.player.discoveries?.[s.id] ? '✓ ' : '') + s.name + ' · ' + d(s), value: s })), { label: 'Dön', value: null }]);
    if (site) inspectLandmark(ctx,site);
  },
});
