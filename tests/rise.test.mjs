import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, addTroops, troopCount } from '../src/sim/game.js';
import { createPlayer, playerClan, playerParty } from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { summonInfo } from '../src/sim/army.js';
import { RISE, veteranFace, elevateVeteran, giveCommand, grantBeylik, grantFiefs, fundCommand, riseDaily } from '../src/sim/rise.js';

function fixture() {
  const g = new Game(122);
  createPlayer(g, { name: 'Ay', culture: 'steppe', female: true, startTroops: 0, gold: 10000, x: 4, y: 9 });
  const c = playerClan(g), p = playerParty(g);
  Object.assign(c, { kingdom: 'k', tier: 3, influence: 100 });
  g.kingdoms.k = { id: 'k', alive: true, ruler: c.id, clans: [c.id] };
  p.kingdom = 'k';
  addTroops(p, 'steppe_archer2', 21, 3, 210);
  g.player.veterans = ['a','b'].map(id => ({ id, name: 'Yalçın', nick: 'Kara', troop: 'steppe_archer2',
    battles: RISE.battles, home: 'Ova', since: 0, kills: 4, scar: 'eye' }));
  return g;
}

test('an oath consumes one healthy veteran and preserves his identity through a save', () => {
  let g = fixture();
  const v = g.player.veterans[0], pre = veteranFace(g, v);
  v.battles--;
  assert.equal(elevateVeteran(g, v.id).ok, false);
  v.battles++;
  const { h } = elevateVeteran(g, v.id);
  assert.equal(elevateVeteran(g, v.id).ok, false);
  g = deserialize(serialize(g));
  const hero = g.heroes[h.id];
  assert.deepEqual(hero.genes, pre.genes);
  assert.equal(hero.genes.scar.k, 'eye');
  assert.deepEqual(hero.rise.veteran, v);
  assert.equal(playerParty(g).troops[0].wounded, 3);
  assert.equal(troopCount(playerParty(g)), 20);
  assert.deepEqual(g.player.companions, [h.id]);
  assert.equal(g.player.gold, 10000 - RISE.companion);
  assert.ok(hero.skillXp.bow > 0);
});

test('muster protects named men, the wounded and pooled XP. A lost party returns only the captain', () => {
  const g = fixture(), { h } = elevateVeteran(g, 'a');
  g.player.roles.scout = h.id;
  assert.equal(giveCommand(g, h.id).ok, false);
  g.day += RISE.days;
  const stack = playerParty(g).troops[0];
  stack.wounded++;
  assert.equal(giveCommand(g, h.id).ok, false);
  stack.wounded--;
  const { party } = giveCommand(g, h.id);
  assert.ok(summonInfo(g, party).ok);
  assert.equal(troopCount(party), RISE.party);
  assert.equal(stack.xp + party.troops[0].xp, 200);
  assert.equal(stack.count - stack.wounded, 1);
  assert.equal(g.player.roles.scout, null);
  assert.equal(giveCommand(g, h.id).ok, false);
  assert.ok(fundCommand(g));
  assert.equal(playerClan(g).gold, RISE.commission + RISE.purse);
  g.removeParty(party);
  h.prisonerOf = 'captor'; riseDaily(g);
  assert.deepEqual(g.player.companions, []);
  h.prisonerOf = null; riseDaily(g); riseDaily(g);
  assert.deepEqual(g.player.companions, [h.id]);
  assert.equal(troopCount(playerParty(g)), 4);
});

test('a grant requires paid service and a spare uncontested holding, and transfers the existing party', () => {
  let g = fixture();
  const id = elevateVeteran(g, 'a').h.id;
  g.day += RISE.days;
  const pid = giveCommand(g, id).party.id;
  g = deserialize(serialize(g));
  const c = playerClan(g), h = g.heroes[id], p = g.parties[pid];
  const place = (id, kind) => g.settlements[id] = { id, kind, name: id, owner: c.id };
  place('fort', 'castle').villages = ['mill']; place('mill', 'village');
  c.fiefs.push('fort','mill');
  p.unpaid = 1; g.day++; riseDaily(g); p.unpaid = 0;
  assert.equal(h.rise.service, 0);
  assert.equal(grantBeylik(g, id, 'fort').ok, false);
  for (let i = 0; i < RISE.service; i++) { g.day++; riseDaily(g); riseDaily(g); }
  assert.equal(h.rise.service, RISE.service);
  assert.deepEqual(grantFiefs(g), []);
  place('home', 'town'); c.fiefs.push('home');
  g.settlements.fort.siege = {};
  assert.equal(grantBeylik(g, id, 'fort').ok, false);
  g.settlements.fort.siege = null;
  const result = grantBeylik(g, id, 'fort');
  assert.ok(result.ok);
  assert.deepEqual(c.fiefs, ['home']);
  assert.deepEqual(result.clan.fiefs, ['fort', 'mill']);
  assert.equal(g.settlements.mill.owner, p.clan);
  assert.equal(p.clan, h.clan);
  assert.equal(h.party, pid);
  assert.equal(result.clan.leader, id);
  assert.ok(g.kingdoms.k.clans.includes(h.clan));
  assert.ok(!c.members.includes(id));
  assert.equal(c.influence, 100 - RISE.influence);
  assert.equal(g.player.annals.filter(a => a.heroId === id && a.kind === 'house').length, 3);
  assert.equal(grantBeylik(g, id, 'home').ok, false);
});
