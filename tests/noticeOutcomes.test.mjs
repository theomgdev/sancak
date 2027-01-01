import './helpers/fake-dom.mjs';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { createPlayer, playerHero } from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { setLang } from '../src/i18n/index.js';
import { closeAllPanels, topPanel } from '../src/ui/ui.js';
import { questsOnArrive, questActionsAt } from '../src/ui/quests.js';

const buttons = () => topPanel().body.querySelectorAll('.sk-choice__opts button');
const choose = async index => {
  buttons()[index].click();
  await new Promise(resolve => setImmediate(resolve));
};
afterEach(() => { closeAllPanels(); setLang('tr'); });

function campaign(kind, extra = {}) {
  const g = new Game(89);
  g.ensureRealmsAround(0, 0);
  const [home, town] = Object.values(g.settlements).filter(s => s.kind === 'town');
  createPlayer(g, { name: 'İnci', culture: home.culture, x: town.x, y: town.y, gold: 3500 });
  playerHero(g).skills.charm = 0;
  const q = { id: 'q0', title: 'İş', person: 'İlyas', kind, status: 'active', stage: 'go',
    from: home.id, to: town.id, giver: home.notables[0].id, deadline: g.day + 3, gold: 150, ...extra };
  g.player.quests.push(q);
  return { ctx: { g, refresh() {} }, town, home, q };
}

test('a failed appeal stays in the dialogue and can be retried in town after a night and a reload', async () => {
  const { ctx, town, q } = campaign('find_person');
  const pending = questsOnArrive(ctx, town);
  await choose(0);
  assert.match(topPanel().body.textContent, /İkna edemedin.*Yarın/);
  assert.equal(q.lastTryDay, ctx.g.day);
  assert.equal(q.stage, 'go');
  assert.equal(document.querySelector('.sk-toast'), null);
  topPanel().close();
  await pending;
  ctx.g = deserialize(serialize(ctx.g));
  const retry = () => questActionsAt(ctx, ctx.g.settlements[town.id])[0].run();
  const today = retry();
  assert.ok(buttons()[0].disabled);
  topPanel().close();
  await today;
  ctx.g.day++;
  const tomorrow = retry();
  assert.ok(!buttons()[0].disabled);
  const gold = ctx.g.player.gold;
  await choose(1);
  assert.match(topPanel().body.textContent, /100.*İlyas/);
  topPanel().close();
  await tomorrow;
  assert.equal(ctx.g.player.gold, gold - 100);
  assert.equal(ctx.g.player.quests[0].stage, 'return');
  assert.equal(questActionsAt(ctx, town).length, 0);
});

test('the last day never promises another attempt tomorrow', async () => {
  setLang('en');
  const { ctx, town, q } = campaign('find_person');
  q.deadline = ctx.g.day;
  const pending = questsOnArrive(ctx, town);
  await choose(0);
  assert.match(topPanel().body.textContent, /last day/);
  assert.doesNotMatch(topPanel().body.textContent, /tomorrow/);
  await choose(0);
  await pending;
});

test('the debt receipt and return destination match what entered the purse, even after closing', async () => {
  setLang('en');
  const { ctx, town, home, q } = campaign('retrieve_debt', { debt: 990 });
  const gold = ctx.g.player.gold;
  const pending = questsOnArrive(ctx, town);
  await choose(0);
  assert.equal(q.carry, 396);
  assert.ok(topPanel().body.textContent.includes(home.name));
  assert.match(topPanel().body.textContent, /396 gold/);
  topPanel().close();
  await pending;
  await questsOnArrive(ctx, town);
  assert.equal(ctx.g.player.gold, gold + 396);
});

test('a local settlement acknowledges the cost and the reward once, with no duplicate toast', async () => {
  const { ctx, town } = campaign('rival_dispute');
  const action = questActionsAt(ctx, town)[0];
  const gold = ctx.g.player.gold;
  const pending = action.run();
  await choose(2);
  assert.match(topPanel().body.textContent, /200.*150/);
  assert.equal(document.querySelector('.sk-toast'), null);
  await choose(0);
  await pending;
  await action.run();
  assert.equal(ctx.g.player.gold, gold - 200 + 150);
  assert.equal(ctx.g.player.stats.quests, 1);
});
