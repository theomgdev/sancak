import './helpers/fake-dom.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, troopCount } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer, playerParty, partyLimit } from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { songOffer, commissionSong } from '../src/sim/tavern.js';
import { spreadGossip, gossipWait } from '../src/sim/intrigue.js';
import { festivalAt } from '../src/sim/faith.js';
import { TROOPS } from '../src/data/troops.js';
import { topPanel, closeAllPanels } from '../src/ui/ui.js';
import { openSettlement } from '../src/ui/settlement.js';
import { visitorTalk, bardTalk, innkeeperTalk } from '../src/ui/tavern.js';
import { questFor, offerQuest, openQuests, questActionsAt, questsOnArrive, questsOnVictory } from '../src/ui/quests.js';
import { RNG, hash, hashStr } from '../src/core/rng.js';
import { setLang } from '../src/i18n/index.js';

const tick = () => new Promise(resolve => setImmediate(resolve));
const buttons = () => topPanel().body.querySelectorAll('.sk-choice__opts button');
const button = text => {
  const b = buttons().find(x => x.textContent.includes(text));
  assert.ok(b, text + ' in ' + topPanel().body.textContent);
  return b;
};
const stack = (id, count, wounded = 0, xp = 0) => ({ id, count, wounded, xp });
function setup() {
  const g = new Game(89);
  g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  const village = Object.values(g.settlements).find(s => s.kind === 'village');
  createPlayer(g, { name: 'İnci', culture: town.culture, x: town.x, y: town.y, gold: 3500 });
  const ctx = { g, sim: new Sim(g), refresh() {}, audio: { music() {}, ambience() {}, sfx() {} },
    heroPortrait: () => document.createElement('canvas') };
  const quest = fields => {
    const q = { id: 'q', title: 'İş', desc: '', successText: '', status: 'active', stage: 'go', from: town.id,
      giver: town.notables[0].id, giverName: town.notables[0].name, deadline: g.day, gold: 150, ...fields };
    g.player.quests.push(q);
    return q;
  };
  return { g, town, village, ctx, quest, p: playerParty(g) };
}
async function enter(ctx, s) {
  openSettlement(ctx, s);
  await tick();
  const root = ctx.inTown.root;
  const press = selector => root.querySelector(selector).click();
  const venue = i => root.querySelectorAll('.sk-town__venue')[i].click();
  const action = name => root.querySelectorAll('.sk-town__act').find(b => b.textContent.includes(name)).click();
  return { root, press, venue, action };
}
test.afterEach(() => {
  closeAllPanels();
  for (const root of document.querySelectorAll('.sk-town')) if (!root.classList.contains('closing')) root.querySelector('.sk-town__leave').click();
  setLang('tr');
});

test('Y01–03 preview is side-effect-free, dismiss keeps the offer, refuse spends it once', async () => {
  const { g, ctx, town } = setup();
  const giver = { type: 'notable', notable: town.notables[0] };
  const next = g.nextId;
  const q = questFor(g, giver, true);
  assert.ok(q);
  assert.equal(g.nextId, next);
  let pending = offerQuest(ctx, giver);
  topPanel().close();
  assert.equal(await pending, false);
  assert.equal(questFor(g, giver, true).kind, q.kind);
  pending = offerQuest(ctx, giver);
  button('Reddet').click();
  assert.equal(await pending, false);
  assert.equal(await offerQuest(ctx, giver), null);
  const { press } = await enter(ctx, town);
  press('[data-sel="hotspot:notice"]');
  assert.ok(!topPanel().body.textContent.includes(giver.notable.name));
  assert.ok(topPanel().body.textContent.includes(town.notables[1].name));
});

test('Y04 accepting a local dispute from a notable updates the current rail immediately', async () => {
  const { g, ctx, town } = setup();
  let n;
  for (let day = 0; day < 365; day += 7) {
    g.day = day;
    n = town.notables.find(notable => questFor(g, { type: 'notable', notable }, true)?.kind === 'rival_dispute');
    if (n) break;
  }
  assert.ok(n);
  const { root, press } = await enter(ctx, town);
  press('[data-sel="person:n:' + n.id + '"]');
  button('bir iş var mı').click(); await tick();
  button('Kabul ediyorum').click(); await tick();
  button('Hoşça kal').click(); await tick();
  assert.match(root.querySelector('.sk-town__rail').textContent, /hesaplaş/);
});

test('Y05 a local delivery after shopping only consumes the selected contract once', async () => {
  const { g, town, ctx, quest } = setup();
  const q = quest({ kind: 'deliver_goods', to: town.id, count: 6, good: 'grain' });
  g.player.inventory.goods.grain = 1;
  await questsOnArrive(ctx, town);
  assert.equal(q.status, 'active');
  const other = quest({ kind: 'deliver_goods', to: town.id, count: 2, good: 'grain' });
  g.player.inventory.goods.grain = 10;
  const action = questActionsAt(ctx, town)[0];
  const pending = action.run();
  buttons()[0].click(); await pending;
  await action.run();
  assert.equal(q.status, 'done');
  assert.equal(other.status, 'active');
  assert.equal(g.player.inventory.goods.grain, 4);
  assert.equal(g.player.gold, 3650);
});

test('Y06–08 debt can be postponed, partial reward and last day survive reload', async () => {
  const { g, ctx, town, quest } = setup();
  g.player.gold = 20;
  quest({ kind: 'retrieve_debt', stage: 'return', carry: 400 });
  const wait = questsOnArrive(ctx, town);
  assert.ok(button('Parayı teslim').disabled);
  button('Henüz değil').click(); await wait;
  const copy = deserialize(serialize(g));
  ctx.g = copy;
  const q = copy.player.quests[0];
  assert.equal(q.status, 'active');
  setLang('en');
  openQuests(ctx);
  assert.match(topPanel().body.textContent, /Last day/);
  assert.match(topPanel().body.textContent, /60/);
  topPanel().close();
  copy.player.gold = 400;
  const pay = questActionsAt(ctx, town)[0].run();
  buttons()[0].click(); await pay;
  assert.equal(copy.player.gold, 60);
  assert.equal(q.status, 'done');
  openQuests(ctx);
  topPanel().body.querySelectorAll('.sk-tab')[2].click();
  assert.match(topPanel().body.textContent, /60/);
});

for (const kind of ['recruit_troops', 'train_militia']) test('Y09–10 fit counts, preview and actual transfer agree for ' + kind, async () => {
  const { p, ctx, town, quest } = setup();
  const [a, b] = [4, 2].map(tier => Object.values(TROOPS).find(t => t.tier === tier));
  p.troops = [stack(a.id, 6, 4), stack(b.id, 2)];
  quest({ kind, count: 3, tier: 2 });
  openQuests(ctx);
  assert.match(topPanel().body.textContent, /4\/3/);
  topPanel().close();
  const pending = questsOnArrive(ctx, town);
  const militia = kind === 'train_militia';
  assert.ok(topPanel().body.textContent.includes((militia ? b : a).name + ' ×2'));
  buttons()[0].click(); await pending;
  assert.equal(troopCount(p), 5);
  assert.equal(p.troops[0].wounded, 4);
  assert.equal(p.troops[0].count, militia ? 5 : 4);
});

test('Y11 further wins do not complete a return journey again', () => {
  const { quest, ctx, town } = setup();
  const q = quest({ kind: 'hunt_bandits', need: 1, radius: 90 });
  const enemy = { kind: 'bandit', x: town.x, y: town.y };
  questsOnVictory(ctx, enemy); questsOnVictory(ctx, enemy);
  assert.equal(q.done, 1);
  assert.equal(q.stage, 'return');
});

test('Y12 actual fine matches the purse even below 150', async () => {
  const { quest, g, town, ctx } = setup();
  g.player.gold = 17;
  g.heroes[g.player.heroId].skills.roguery = 0;
  const q = quest({ kind: 'smuggle', to: town.id });
  while (new RNG(hash(hashStr(q.id), g.day)).int(0, 100) < 40) q.id += 'a';
  const pending = questsOnArrive(ctx, town);
  buttons()[0].click(); await tick();
  assert.match(topPanel().body.textContent, /17 altın/);
  assert.equal(g.player.gold, 0);
  buttons()[0].click(); await pending;
});

test('Y13 the arena action and herald change together at the end of a tournament', async () => {
  const { ctx, g, town } = setup();
  town.tournamentDay = 0;
  const { venue, root } = await enter(ctx, town);
  venue(3);
  const label = () => root.querySelector('[data-sel="hotspot:arena"]').textContent;
  assert.match(label(), /Turnuvaya/);
  g.day = 4; ctx.inTown.refreshTime();
  assert.match(label(), /İdman/);
});

test('Y14 a festival notification cannot start a remote celebration after leaving', async () => {
  const { ctx, g, town } = setup();
  while (!festivalAt(g, town) && g.day < 365) g.day++;
  const f = festivalAt(g, town);
  const { press } = await enter(ctx, town);
  await new Promise(resolve => setTimeout(resolve, 960));
  const notice = document.querySelectorAll('.sk-toast').find(t => t.textContent.includes(f.name));
  assert.ok(notice);
  press('.sk-town__leave');
  notice.click(); await tick();
  assert.equal(topPanel(), undefined);
});

test('Y15 a family interruption is not an empty infirmary', async () => {
  const { ctx, g, town, p } = setup();
  p.troops[0].wounded = 1;
  g.player.familyMoments = [{ kind: 'birth' }];
  const { action } = await enter(ctx, town);
  action('Yaralılar iyileşene'); await tick();
  assert.match(document.querySelector('.sk-toast').textContent, /aile/);
  assert.equal(p.troops[0].wounded, 1);
});

test('Y16 dungeon lists deposited captives, including when there are no nobles', async () => {
  const { ctx, g, town, p } = setup();
  g.setOwner(town, g.clans[g.player.clan]);
  p.prisoners = [stack('looter', 3)];
  const { venue, press } = await enter(ctx, town);
  venue(7);
  press('[data-sel="hotspot:prison"]');
  buttons()[0].click(); await tick();
  press('[data-sel="hotspot:prison"]');
  assert.match(topPanel().body.textContent, /Esir askerler · 3/);
});

test('Y17–19 mixed village transfers conserve XP and wounds, overflow and capped feast gains are explicit', async () => {
  const { ctx, g, village, p } = setup();
  g.setOwner(village, g.clans[g.player.clan]);
  p.troops = [stack('peasant', 1), stack('looter', 1, 0, 23)];
  village.garrison = [];
  village.loyalty = 99;
  const { action } = await enter(ctx, village);
  action('Köyü yönet');
  assert.match(button('şölen').textContent, /\+1\)/);
  button('garnizona asker bırak').click(); await tick();
  assert.equal(troopCount(p), 1);
  assert.equal(village.garrison[0].xp, 23);
  p.troops[0].count = partyLimit(g).total;
  village.garrison[0].count = 3; village.garrison[0].wounded = 1;
  action('Köyü yönet');
  assert.match(button('Garnizondan').textContent, /moral/);
  button('Garnizondan').click(); await tick();
  assert.equal(village.garrison[0].wounded, 1);
  assert.equal(village.garrison[0].xp + p.troops[1].xp, 23);
  village.loyalty = 0;
  action('Köyü yönet');
  button('şölen').click(); await tick();
  assert.equal(village.loyalty, 10);
  assert.equal(g.player.gold, 3200);
});

test('Y20–21 full companies cannot hire, the alternative explains and delivers one trade good', async () => {
  const { ctx, g, town, p } = setup();
  p.troops = [stack('peasant', partyLimit(g).total)];
  const old = g.player.inventory.goods.tools || 0;
  const pending = visitorTalk(ctx, town, { id: 'deserter' });
  assert.ok(button('Bölüğe al').disabled);
  const buy = button('Alet ×1');
  buy.click(); buy.click(); await pending;
  assert.equal(g.player.gold, 3460);
  assert.equal(g.player.inventory.goods.tools, old + 1);
  assert.equal(troopCount(p), partyLimit(g).total);
});

test('Y22 medical visitors cannot sell healing to a healthy company', async () => {
  const { ctx, g, town } = setup();
  const doctor = visitorTalk(ctx, town, { id: 'physician' });
  assert.match(topPanel().body.textContent, /Yaralın yok/);
  buttons()[0].click(); await doctor;
  const sorcerer = visitorTalk(ctx, town, { id: 'sorcerer', kind: 'novice', seed: 11 });
  assert.ok(button('Yaralılara nefes').disabled);
  topPanel().close(); await sorcerer;
  assert.equal(g.player.gold, 3500);
});

test('Y23–24 tavern fees are visible before charging and tips require funds', async () => {
  const { ctx, g, town } = setup();
  const { venue, press, root } = await enter(ctx, town);
  venue(1);
  assert.match(root.querySelector('[data-sel="hotspot:listen"]').textContent, /2 altın/);
  press('[data-sel="person:x:innkeeper"]');
  button('2 altın').click(); await tick();
  assert.equal(g.player.gold, 3498);
  topPanel().close(); await tick();
  button('Hoşça kal').click(); await tick();
  g.player.gold = 10;
  press('[data-sel="person:x:bard"]');
  button('10 altın').click(); await tick();
  assert.equal(g.player.gold, 0);
  assert.ok(button('Bir altın').disabled);
  topPanel().close(); await tick();
});

test('Y25–26 song preview matches the commission, already celebrated deeds do not mask others', async () => {
  const { ctx, g, town } = setup();
  g.player.deeds = [{ day: g.day, strong: true, count: 40, foe: 'A' }];
  const ask = bardTalk(ctx, town, {});
  assert.match(button('Türkü yazdır').textContent, /160 altın/);
  topPanel().close(); await ask;
  assert.equal(g.player.gold, 3500);
  const first = commissionSong(g, town);
  assert.equal(first.cost, 160);
  assert.equal(g.player.gold, 3340);
  assert.equal(songOffer(g), null);
  g.day++;
  g.player.deeds.push({ day: g.day, strong: false, count: 1, foe: 'B' });
  const copy = deserialize(serialize(g));
  assert.equal(songOffer(copy).cost, 82);
  assert.equal(commissionSong(copy, town).song.foe, 'B');
  assert.ok(commissionSong(copy, town).already);
});

test('Y27–28 shared cooldown and actual influence loss are consistent at the inn', async () => {
  const { ctx, g, town } = setup();
  const k = g.kingdomOfSettlement(town);
  const clan = g.clans[k.clans[0]];
  clan.influence = 3;
  const ask = innkeeperTalk(ctx, town, {});
  button('Kulağına').click(); await tick();
  button('kara çaldır').click(); await tick();
  button(g.heroes[clan.leader].name).click(); await tick();
  assert.ok(topPanel().body.textContent.includes(clan.name));
  assert.match(topPanel().body.textContent, /−3/);
  assert.equal(clan.influence, 0);
  topPanel().close(); await tick();
  button('Kulağına').click(); await tick();
  assert.ok(button('kara çaldır').disabled && button('Adını yaydır').disabled);
  assert.match(button('Adını yaydır').textContent, /7 gün/);
  topPanel().close(); await tick();
  button('Hoşça kal').click(); await ask;
  assert.equal(gossipWait(g, town), 7);
  g.day++;
  assert.equal(spreadGossip(g, town, 'praise').soon, 6);
  g.day += 6;
  assert.equal(gossipWait(g, town), 0);
});
