// One evening at the camp fire: a card, two or three answers, and what came of it.
import { choice, toast, fmt, esc } from './ui.js';
import { playerHero, playerParty, addTrait, changeRelation, giveSkillXp, addRenown } from '../sim/player.js';
import { removeTroops, addTroops, troopCount } from '../sim/game.js';
import { recruitsFor } from '../data/troops.js';
import { RNG, hash } from '../core/rng.js';
import { pickCampEvent, markCampEvent } from '../sim/camp.js';
import { veteransOf, veteranTitle } from '../sim/veterans.js';
import { FOOD_IDS } from '../data/goods.js';
import { rivalPair, RIFTS } from '../sim/standing.js';
import { tx, t as T, locale } from '../i18n/index.js';
import { bondRows, campBond, talkStatus, talkTogether } from '../sim/bonds.js';

export async function runCampEvent(ctx) {
  const g = ctx.g, p = playerParty(g), me = playerHero(g);
  const risk = bondRows(g).find(({ r }) => r.warning && !r.warning.asked && talkStatus(g, r) === 'ready');
  if (risk) {
    const { r, a, b } = risk, h = g.heroes[r.warning.id], other = h === a ? b : a;
    const say = (tr, en) => locale().startsWith('en') ? en : tr;
    r.warning.asked = true;
    g.player.lastCampEvent = g.day;
    const text = h.name + say(' heybesini topluyor. “', ' is packing. “') + other.name +
      say(' ile yan yana yürümeye artık takatim kalmadı.”', ' and I can no longer travel together.”');
    const answer = await choice(say('Yol ayrımı', 'A parting of ways'), '<p>' + esc(text) + '</p>', [
      { label: say('İkisini de dinle ve barıştır', 'Hear both sides and make peace'), value: 'peace', primary: true },
      { label: say('Şimdilik karışma', 'Leave it for now'), value: 'later' },
    ], { cls: 'sk-enc' });
    if (answer === 'peace' && talkTogether(g, r.a, r.b)) toast(say('Helalleştiler. İkisi de kalıyor.', 'They made peace. Both will stay.'), 'good');
    ctx.refresh?.();
    return;
  }
  const rng = new RNG(hash(g.day, 77, troopCount(p)));
  const comps = (g.player.companions || []).map(id => g.heroes[id]).filter(c => c?.alive !== false && c?.party !== 'away');
  const vets = veteransOf(g);
  const rival = rivalPair(comps.filter(c => c.wanderer));
  const biome = g.world?.biome ? g.world.biome(p.x, p.y) : null;
  const wounded = p.troops.reduce((a, t) => a + t.wounded, 0), prisoners = (p.prisoners || []).reduce((a, t) => a + t.count, 0);
  const e = pickCampEvent(g, rng, { comps: comps.length, vets: vets.length, rivals: !!rival, biome, season: g.season, wounded, prisoners, troops: troopCount(p) });
  markCampEvent(g, e);
  const pair = e.needsRivals ? [rival.a, rival.b] : rng.shuffle(comps.slice()).slice(0, 2);
  const [why, why2] = e.needsRivals ? RIFTS[rival.t] : ['', ''];
  const fill = t => tx(t).replaceAll('{a}', pair[0]?.name || '').replaceAll('{b}', pair[1]?.name || '').replace('{why}', tx(why)).replace('{why2}', tx(why2)).replace('{v}', vets[0] ? veteranTitle(rng.pick(vets)) : '');
  const opts = e.choices.map((c, i) => ({ label: fill(c.label), value: i, disabled: (typeof c.fx.gold === 'number' && g.player.gold < -c.fx.gold) || (c.fx.troop && troopCount(p) < 3) || (c.fx.food && FOOD_IDS.reduce((a, id) => a + (g.player.inventory.goods[id] || 0), 0) < Math.abs(c.fx.food)) }));
  opts.push({ label: T('Çadırına çekil'), value: -1, tip: T('Bu gece karışma.') });
  const v = await choice(T('Ateş başı · {t}', { t: tx(e.title) }), `<p>${fill(e.text)}</p>`, opts, { cls: 'sk-enc' });
  if (v == null || v < 0) return;
  const c = e.choices[v], fx = c.fx;
  let after = c.after ? fill(c.after) : '';
  if (fx.morale) (g.player.cheer ||= []).push({ label: T('Ateş başı: {t}', { t: tx(e.title).toLowerCase() }), v: fx.morale * 2, until: g.day + 3 });
  for (const t of ['honor', 'mercy', 'generosity', 'valor', 'calculating']) if (fx[t]) addTrait(g, t, fx[t] * 2);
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
  campBond(g, pair, e.id, fx);
  if (fx.xp) for (const t of p.troops) t.xp = (t.xp || 0) + fx.xp;
  if (fx.food) { const inv = g.player.inventory.goods; for (let n = 0; n < Math.abs(fx.food); n++) { const f = FOOD_IDS.find(id => (inv[id] || 0) > 0); if (f) { inv[f]--; if (!inv[f]) delete inv[f]; } } }
  if (fx.skill) giveSkillXp(g, fx.skill[0], fx.skill[1]);
  if (fx.renown) addRenown(g, fx.renown);
  if (fx.goods) { const inv = g.player.inventory.goods; for (const [id, n] of Object.entries(fx.goods)) { inv[id] = Math.max(0, (inv[id] || 0) + n); if (!inv[id]) delete inv[id]; } }
  if (fx.wound) { const t = rng.pick(p.troops.filter(x => x.count > x.wounded)); if (t) t.wounded++; }
  if (fx.prisoner) { const st = rng.pick(p.prisoners || []); if (st) { st.count--; if (st.count <= 0) p.prisoners.splice(p.prisoners.indexOf(st), 1); } }
  if (fx.recruit) { const id = recruitsFor(me.culture)[0]; addTroops(p, id, fx.recruit); }
  if (fx.lair) {
    const lair = g.settlementsNear(p.x, p.y, 400, ['hideout']).find(s => !s.cleared && !g.player.known[s.id]);
    if (lair) { g.player.known[lair.id] = true; ctx.markSettlementsDirty && ctx.markSettlementsDirty(); after += ' ' + T('Haritana işaretledin: {name}.', { name: lair.name }); }
  }
  if (fx.rumor) {
    const lair = g.settlementsNear(p.x, p.y, 400, ['hideout']).find(s => !s.cleared && !g.player.known[s.id]);
    if (lair) { g.player.known[lair.id] = true; ctx.markSettlementsDirty && ctx.markSettlementsDirty(); after = T('Yolcu ekmeğini bitirince fısıldıyor: “Sabah yola çıkarken dikkat et. {name} denen yerde haydutlar yuvalanmış.” Haritana işaretledin.', { name: lair.name }); }
    else after = T('Yolcu karnını doyurup ateşin yanında uyuyor. Sabah dua ederek yoluna gidiyor.');
  }
  giveSkillXp(g, 'leadership', 25);
  if (after) await choice(tx(e.title), `<p>${after}</p>`, [{ label: T('İyi geceler'), primary: true }], { cls: 'sk-enc' });
  ctx.refresh && ctx.refresh();
}
