// One evening at the camp fire: a card, two or three answers, and what came of it.
import { choice, toast, fmt } from './ui.js';
import { playerHero, playerParty, addTrait, changeRelation, giveSkillXp } from '../sim/player.js';
import { removeTroops, troopCount } from '../sim/game.js';
import { RNG, hash } from '../core/rng.js';
import { pickCampEvent, markCampEvent } from '../sim/camp.js';
import { veteransOf, veteranTitle } from '../sim/veterans.js';
import { FOOD_IDS } from '../data/goods.js';
import { rivalPair, RIFTS } from '../sim/standing.js';
import { tx, t as T } from '../i18n/index.js';

export async function runCampEvent(ctx) {
  const g = ctx.g, p = playerParty(g), me = playerHero(g);
  const rng = new RNG(hash(g.day, 77, troopCount(p)));
  const comps = (g.player.companions || []).map(id => g.heroes[id]).filter(c => c?.alive !== false && c?.party !== 'away');
  const vets = veteransOf(g);
  const rival = rivalPair(comps.filter(c => c.wanderer));
  const e = pickCampEvent(g, rng, { comps: comps.length, vets: vets.length, rivals: !!rival });
  markCampEvent(g, e);
  const pair = e.needsRivals ? [rival.a, rival.b] : rng.shuffle(comps.slice()).slice(0, 2);
  const [why, why2] = e.needsRivals ? RIFTS[rival.t] : ['', ''];
  const fill = t => tx(t).replaceAll('{a}', pair[0]?.name || '').replaceAll('{b}', pair[1]?.name || '').replace('{why}', tx(why)).replace('{why2}', tx(why2)).replace('{v}', vets[0] ? veteranTitle(rng.pick(vets)) : '');
  const opts = e.choices.map((c, i) => ({ label: fill(c.label), value: i, disabled: (typeof c.fx.gold === 'number' && g.player.gold < -c.fx.gold) || (c.fx.troop && troopCount(p) < 3) }));
  opts.push({ label: T('Çadırına çekil'), value: -1, tip: T('Bu gece karışma.') });
  const v = await choice(T('Ateş başı · {t}', { t: tx(e.title) }), `<p>${fill(e.text)}</p>`, opts, { cls: 'sk-enc' });
  if (v == null || v < 0) return;
  const c = e.choices[v], fx = c.fx;
  let after = c.after ? fill(c.after) : '';
  if (fx.morale) (g.player.cheer ||= []).push({ label: T('Ateş başı: {t}', { t: tx(e.title).toLowerCase() }), v: fx.morale * 2, until: g.day + 3 });
  for (const t of ['honor', 'mercy', 'generosity', 'valor']) if (fx[t]) addTrait(g, t, fx[t] * 2);
  if (typeof fx.gold === 'number') g.player.gold = Math.max(0, g.player.gold + fx.gold);
  if (fx.gold === 'dice') {
    const bet = Math.min(g.player.gold, 20), win = rng.chance(0.5 + (me.skills.roguery || 0) / 600);
    g.player.gold += win ? bet : -bet;
    after = win ? T('Zarlar senden yana döndü: +{n} altın. Adamlar beyin talihine kadeh kaldırıyor.', { n: fmt(bet) }) : T('Kaybettin: −{n} altın. Adamlar gülüyor, sen de gülüyorsun.', { n: fmt(bet) });
  }
  if (fx.troop) { const t = rng.pick(p.troops.filter(x => x.count > x.wounded)); if (t) removeTroops(p, t.id, 1); }
  if (fx.relComp) for (const x of pair) changeRelation(g, x, fx.relComp);
  if (fx.sideA) { changeRelation(g, pair[0], fx.sideA); changeRelation(g, pair[1], -fx.sideA); }
  if (fx.sideB) { changeRelation(g, pair[1], fx.sideB); changeRelation(g, pair[0], -fx.sideB); }
  if (fx.xp) for (const t of p.troops) t.xp = (t.xp || 0) + fx.xp;
  if (fx.food) { const f = FOOD_IDS.find(id => (g.player.inventory.goods[id] || 0) > 0); if (f) g.player.inventory.goods[f]--; }
  if (fx.rumor) {
    const lair = g.settlementsNear(p.x, p.y, 400, ['hideout']).find(s => !s.cleared && !g.player.known[s.id]);
    if (lair) { g.player.known[lair.id] = true; ctx.markSettlementsDirty && ctx.markSettlementsDirty(); after = T('Yolcu ekmeğini bitirince fısıldıyor: “Sabah yola çıkarken dikkat et. {name} denen yerde haydutlar yuvalanmış.” Haritana işaretledin.', { name: lair.name }); }
    else after = T('Yolcu karnını doyurup ateşin yanında uyuyor. Sabah dua ederek yoluna gidiyor.');
  }
  giveSkillXp(g, 'leadership', 25);
  if (after) await choice(tx(e.title), `<p>${after}</p>`, [{ label: T('İyi geceler'), primary: true }], { cls: 'sk-enc' });
  ctx.refresh && ctx.refresh();
}
