import './helpers/fake-dom.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, DAYS_PER_YEAR } from '../src/sim/game.js';
import { createPlayer, succeed } from '../src/sim/player.js';
import { freeCaptive } from '../src/sim/captives.js';
import { remember, memoryGreeting, wantsDuel, canCallFavour, callFavour } from '../src/sim/memory.js';
import { housesDay, houseTie, peaceTerms, reconcile } from '../src/sim/houses.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { housesPage } from '../src/ui/houses.js';
import { setLang } from '../src/i18n/index.js';

function setup() {
  const g = new Game(482);
  const me = createPlayer(g, { culture: 'steppe', name: 'Alp', x: 0, y: 0, gold: 1200 });
  function lord(id, clan, age, father) {
    g.clans[clan] ||= { id: clan, name: clan, members: [], leader: id, gold: 1000 };
    g.clans[clan].members.push(id);
    return g.heroes[id] = { id, name: id, clan, alive: true, relation: 0, father, birthDay: -age * DAYS_PER_YEAR, traits:{valor:1} };
  }
  const head = lord('Turgut','Bozkurt',45);
  const child = lord('Gökçe','Bozkurt',15,head.id);
  const friend = lord('Duru','Sarı',33);
  return { g, me, head, child, friend, lord };
}

test('personal encounters stay personal. A real release passes to grown children, then to the new head', () => {
  const {g, head, child} = setup();
  remember(g,head,'bested');
  remember(g,head,'captured');
  assert.equal(g.player.houseTies, undefined);
  head.prisonerOf = 'player';
  g.player.prisonerHeroes.push(head.id);
  assert.ok(freeCaptive(g,head,'release'));
  assert.equal(houseTie(g,head.clan).score,3);
  assert.equal(child.relation,0);
  g.day += DAYS_PER_YEAR;
  housesDay(g);
  assert.equal(child.relation,3);
  head.alive = false;
  g.clans[head.clan].leader = child.id;
  housesDay(g);
  assert.equal(child.relation,6);
  assert.match(memoryGreeting(g,child),/iyiliği/);
  assert.equal(canCallFavour(g,child),false);
  assert.equal(g.player.annals.length,2);
  const reloaded = deserialize(serialize(g));
  for (let i=0;i<600;i++) { reloaded.day++; housesDay(reloaded); }
  assert.equal(reloaded.heroes[child.id].relation,6);
  assert.equal(reloaded.player.annals.length,2);
});

test('player succession passes the house feud, never a first-person accusation or a personal duel', () => {
  const {g, me, head, lord} = setup();
  const heir = lord('Ayça',me.clan,22,me.id);
  remember(g,head,'raided','Söğüt');
  assert.ok(wantsDuel(g,head));
  me.alive = false;
  assert.equal(succeed(g,null,heir),true);
  housesDay(g);
  assert.equal(head.relation,-8);
  assert.match(memoryGreeting(g,head),/Büyüklerimiz/);
  assert.equal(wantsDuel(g,head),null);
  housesDay(g);
  assert.equal(head.relation,-8);
  remember(g,head,'bested');
  assert.match(memoryGreeting(g,head),/Turnuvada/);
});

test('restitution clears only related memories, costs once and restores only the applied relation delta', () => {
  const {g, head, child} = setup();
  g.day = DAYS_PER_YEAR;
  child.relation = -99;
  remember(g,head,'lied');
  remember(g,head,'raided','Kırkpınar');
  remember(g,head,'raided','Kırkpınar');
  assert.equal(child.relation,-100);
  const terms = peaceTerms(g, head.clan);
  assert.equal(terms.gold,600);
  g.player.gold = terms.gold - 1;
  assert.equal(reconcile(g,head.clan,'gold'),false);
  assert.equal(reconcile(g,head.clan,'influence'),false);
  assert.equal(reconcile(g,head.clan,'unknown'),false);
  g.player.gold++;
  assert.equal(reconcile(g,head.clan,'gold'),true);
  assert.equal(g.player.gold,0);
  assert.equal(g.clans[head.clan].gold,1600);
  assert.equal(reconcile(g,head.clan,'gold'),false);
  assert.equal(child.relation,-99);
  assert.deepEqual(head.memories.map(m=>m.kind),['lied']);
  assert.equal(houseTie(g,head.clan).score,0);
});

test('a friendly house can mediate once and the elders require actual influence', () => {
  const {g, head, friend} = setup();
  remember(g,head,'betrayed');
  remember(g,friend,'bridge','Fırat');
  const terms = peaceTerms(g,head.clan);
  assert.equal(terms.sponsor,friend.clan);
  friend.prisonerOf = 'player';
  assert.equal(reconcile(g,head.clan,'sponsor',friend.clan),false);
  friend.prisonerOf = null;
  assert.ok(reconcile(g,head.clan,'sponsor',friend.clan));
  assert.equal(canCallFavour(g,friend),false);
  assert.equal(houseTie(g,friend.clan).score,0);
  g.day++;
  remember(g,head,'betrayed');
  assert.equal(reconcile(g,head.clan,'sponsor',friend.clan),false);
  g.clans[g.player.clan].influence = terms.influence;
  assert.ok(reconcile(g,head.clan,'influence'));
  assert.equal(g.clans[g.player.clan].influence,0);
  assert.equal(g.player.gold,1200);
});

test('a personal favour cannot also pay for family mediation', () => {
  const {g, head, friend} = setup();
  remember(g,head,'raided','Söğüt');
  remember(g,friend,'freed');
  assert.equal(peaceTerms(g,head.clan).sponsor,friend.clan);
  callFavour(g,friend,5000);
  assert.equal(peaceTerms(g,head.clan).sponsor,undefined);
  assert.equal(houseTie(g,friend.clan).score,0);
});

test('older saves open silently and the ledger tells the same story in Turkish and English', async () => {
  const g = deserialize(serialize(setup().g));
  housesDay(g);
  assert.equal(g.player.houseTies,undefined);
  const root = document.createElement('div');
  document.body.append(root);
  try {
    for (const lang of ['tr','en']) {
      setLang(lang);
      root.textContent = '';
      housesPage({g},root,()=>{});
      assert.match(root.textContent,lang === 'tr' ? /köprüyü/ : /bridge/);
    }
    remember(g,g.heroes.Turgut,'raided','Söğüt');
    for (const lang of ['tr','en']) {
      setLang(lang);
      root.textContent = '';
      housesPage({g},root,()=>{});
      assert.match(root.textContent,/Söğüt/);
      assert.match(root.textContent,lang === 'tr' ? /Kan davası/ : /Blood feud/);
    }
    root.querySelector('button').click();
    const pay = document.body.querySelector('.sk-choice__opts button');
    assert.match(pay.textContent,/600 gold/);
    pay.click();
    await Promise.resolve();
    assert.equal(g.player.gold,600);
  } finally { root.remove(); setLang('tr'); }
});
