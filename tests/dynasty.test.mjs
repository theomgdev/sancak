import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, DAYS_PER_SEASON } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer, playerHero, playerClan, heirsOf, succeed } from '../src/sim/player.js';
import { suitors, arrange, designate, teach, educationDay, mayWed } from '../src/sim/dynasty.js';
import { serialize, deserialize } from '../src/sim/save.js';

function family() {
  const g = new Game(99);
  g.ensureRealmsAround(0,0);
  createPlayer(g, { name: 'Ay', culture: 'steppe', x: 0, y: 0, gold: 6000, female: true });
  return g;
}
test('a match pays both houses, binds the spouses once and rechecks consent', () => {
  const g = family(), me = playerHero(g), [offer] = suitors(g, me);
  const { h, terms: { fee, dowry, c } } = offer;
  const purse = c.gold + (g.parties[h.party]?.gold || 0);
  h.prisonerOf = 'player';
  assert.equal(arrange(g, me, h), false);
  h.prisonerOf = null;
  assert.ok(arrange(g, me, h));
  assert.ok(dowry > 0 && dowry < fee);
  assert.equal(g.player.gold, 6000 - fee + dowry);
  assert.equal(c.gold, purse + fee - dowry);
  assert.ok(!c.members.includes(h.id) && playerClan(g).members.includes(h.id));
  assert.equal(h.spouse, me.id);
  assert.equal(me.spouse, h.id);
  assert.equal(arrange(g, me, h), false);
  assert.ok(!mayWed(g, me, g.heroes[me.father]));
});

import { PREGNANCY, pregnancyDay } from '../src/sim/dynasty.js';
import { stay } from '../src/ui/rest.js';

test('nine months, two milestones and a single birth across save boundaries',()=>{
  let g=family(), me=playerHero(g), partner=suitors(g,me)[0].h;
  assert.ok(arrange(g,me,partner));
  const sim=new Sim(g);
  sim.rng.chance=p=>p===.08/28;
  sim.life();
  const day=g.day;
  assert.equal(me.pregnantUntil,day+63);
  assert.equal(PREGNANCY,63);
  assert.equal(me.children.length,0);
  for(const delta of [13,14,15,55,56,62,63,64]){
    g=deserialize(serialize(g));
    g.day=day+delta;
    const tick=new Sim(g);
    tick.rng.chance=()=>false;
    tick.life();
    me=playerHero(g);
    assert.equal(me.children.length,+(delta>=63));
    assert.equal(g.player.familyMoments.length,1+Number(delta>=14)+Number(delta>=56)+Number(delta>=63));
  }
  const child=g.heroes[me.children[0]];
  assert.equal(child.father,partner.id);
  assert.equal(teach(g,child,'saddle'),false);
  assert.equal(g.player.annals.filter(row=>row.kind==='family').length,2);
  assert.equal(child.birthDay,day+63);
  assert.equal(g.age(child),1/84);
  assert.deepEqual(g.player.familyMoments.map(e=>e.kind),['wedding','expecting','near','birth']);
});
test('late legacy pregnancy keeps its due date and father after a new marriage',()=>{
  const g=family(), h=playerHero(g), dad=suitors(g,h)[0].h;
  h.childFather=dad.id; h.pregnantUntil=g.day+2;
  pregnancyDay(g,h); pregnancyDay(g,h);
  assert.deepEqual(g.player.familyMoments.map(e=>e.kind),['near']);
  g.day+=2;
  const sim=new Sim(g);sim.rng.chance=()=>false;
  sim.life();
  assert.equal(g.heroes[h.children[0]].father,dad.id);
});
test('odd hours, early interruption and exceptions never strand a party waiting',()=>{
  const g=family(),sim=new Sim(g);
  g.player.waiting=false;
  assert.equal(stay({g,sim},3).hours,3);
  assert.equal(stay({g,sim},240,true).hours,0);
  sim.interrupt={type:'blocked'};
  assert.equal(stay({g,sim},12).hours,.25);
  assert.throws(()=>stay({g,sim:{advance(){throw Error('stop');}}},24));
  assert.equal(g.player.waiting,false);
  assert.ok(!g._staying);
});
test('a designated heir studies through a save, never earns lessons twice, and keeps skills on succession', () => {
  let g = family();
  const kid = g.makeHero(g.rng, { culture: 'steppe', age: 15, clan: g.player.clan, mother: g.player.heroId });
  playerClan(g).members.push(kid.id);
  assert.equal(designate(g, kid), false);
  assert.ok(teach(g, kid, 'court'));
  assert.equal(teach(g, kid, 'court'), false);
  for (let i = 0; i < 4; i++) {
    g.day += DAYS_PER_SEASON;
    g = deserialize(serialize(g));
    educationDay(g); educationDay(g);
  }
  const heir = g.heroes[kid.id], sim = new Sim(g);
  assert.equal(heir.skills.charm, kid.skills.charm + 12);
  assert.ok(designate(g, heir));
  assert.equal(heirsOf(g)[0].h, heir);
  const ally=Object.values(g.parties).find(q=>q.kind==='lord' && q.leader);
  g.player.army=[ally.id]; ally.army=ally.follow=g.player.partyId;
  sim.killHero(playerHero(g), 'test');
  assert.equal(playerClan(g).leader, g.player.heroId);
  heir.prisonerOf = 'p1';
  assert.equal(succeed(g, sim, heir), false);
  heir.prisonerOf = null;
  assert.ok(succeed(g, sim, heir));
  assert.equal(playerHero(g).skills.charm, kid.skills.charm + 12);
  assert.ok(!g.player.successor);
  assert.equal(ally.army,null);
  assert.equal(ally.follow,null);
});
