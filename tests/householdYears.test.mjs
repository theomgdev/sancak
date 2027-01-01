import './helpers/fake-dom.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {Game, DAYS_PER_YEAR} from '../src/sim/game.js';
import {Sim} from '../src/sim/sim.js';
import {createPlayer, playerClan, playerHero, heirsOf, succeed} from '../src/sim/player.js';
import {teach, educationDay, eligibleMatch, designate, pregnancyDay} from '../src/sim/dynasty.js';
import {serialize, deserialize} from '../src/sim/save.js';
import {lineageTree} from '../src/ui/lineage.js';
import * as UI from '../src/ui/ui.js';

function family(seed=33) {
  const g = new Game(seed);
  const me = createPlayer(g,{name:'Ay',culture:'steppe',age:22,female:true,x:0,y:0,gold:1500});
  const partner = g.makeHero(g.rng,{culture:'steppe',age:25,female:false,clan:me.clan});
  playerClan(g).members.push(partner.id);
  partner.spouse = me.id; me.spouse = partner.id;
  return g;
}

test('a May 31st school year lasts until the birthday even after the February lesson',()=>{
  let g=family();
  g.day=91;
  const kid=g.makeHero(g.rng,{culture:'steppe',age:15,clan:g.player.clan,mother:g.player.heroId});
  playerClan(g).members.push(kid.id);
  assert.ok(teach(g,kid,'court'));
  for(let term=1;term<=4;term++){
    g=deserialize(serialize(g));
    g.day=g.heroes[kid.id].education.next;
    educationDay(g);
  }
  assert.equal(g.day,91+DAYS_PER_YEAR);
  assert.ok(designate(g,g.heroes[kid.id]));
});

test('legacy school terms keep their promised short cadence after a save',()=>{
  const old={v:2,seed:89,day:40,player:{heroId:'a',clan:'c'},clans:{c:{members:['k']}},
    heroes:{k:{id:'k',alive:true,clan:'c',birthDay:-800,skills:{},education:{school:'court',left:3,next:46}}}};
  let g=deserialize(old);
  for(const day of [46,67,88]){
    g=deserialize(serialize(g));
    assert.equal(g.heroes.k.education.next,day);
    g.day=day;
    educationDay(g);
  }
  assert.equal(g.heroes.k.skills.charm,9);
});

test('a February due date does not move a January 31st milestone earlier',()=>{
  const g=family(), me=playerHero(g);
  me.conceived=91;
  me.pregnantUntil=364;
  g.day=335;
  pregnancyDay(g,me);
  assert.equal(me.pregnancyStage,1);
  g.day++;
  pregnancyDay(g,me);
  assert.equal(me.pregnancyStage,2);
});

test('a minor spouse or a stale marriage link cannot start a new pregnancy',()=>{
  const g=family(), me=playerHero(g), partner=g.heroes[me.spouse], sim=new Sim(g);
  sim.rng.chance=p=>p===.08/28;
  partner.birthDay=-17*DAYS_PER_YEAR;
  sim.life();
  assert.equal(me.pregnantUntil,-1);
  partner.birthDay=-20*DAYS_PER_YEAR;
  partner.spouse=null;
  sim.life();
  assert.equal(me.pregnantUntil,-1);
});

test('a minor who dies of natural causes is not recorded as dying of old age',()=>{
  const g=family(), sim=new Sim(g);
  const kid=g.makeHero(g.rng,{culture:'steppe',age:5,clan:g.player.clan});
  playerClan(g).members.push(kid.id);
  sim.rng.chance=p=>p===.002/DAYS_PER_YEAR;
  sim.life();
  assert.equal(kid.alive,false);
  assert.notEqual(kid.deathCause,'yaşlılık');
});

test('the first living child can be born after loss; each milestone opens the corresponding decision once',()=>{
  let g=family(), sim=new Sim(g), me=playerHero(g);
  const missing=g.makeHero(g.rng,{culture:'steppe',age:1,father:me.spouse,mother:me.id,clan:me.clan});
  me.children.push(missing.id);
  playerClan(g).members.push(missing.id);
  sim.killHero(missing,'test');
  sim.rng.chance=p=>p===.08/28;
  sim.life();
  assert.equal(me.pregnantUntil,275);
  g.day=275;
  sim.life();
  const id=me.children.at(-1);
  for(const age of [6,16,18]){
    g.day=275+age*DAYS_PER_YEAR;
    educationDay(g);
    g=deserialize(serialize(g));
    educationDay(g);
    const h=g.heroes[id];
    assert.equal(g.notices.filter(n=>n.day===g.day && n.ref?.id===id).length,1);
    if(age===6) assert.ok(teach(g,h,'court'));
    if(age===16) assert.ok(designate(g,h));
    assert.equal(eligibleMatch(g,h),age===18);
  }
  sim=new Sim(g);
  sim.killHero(playerHero(g),'test');
  assert.equal(heirsOf(g)[0].h.id,id);
  assert.ok(succeed(g,sim,g.heroes[id]));
});

test('a widowed parent appears once on the tree, including after a new marriage',()=>{
  const g=family(), sim=new Sim(g), me=playerHero(g);
  const dad=g.heroes[me.father], mom=g.heroes[me.mother];
  dad.name='Dede';mom.name='Nine';
  sim.killHero(dad,'test');
  for(const remarried of [false,true]){
    if(remarried){
      const partner=g.makeHero(g.rng,{age:50,clan:g.player.clan,culture:'steppe'});
      playerClan(g).members.push(partner.id);
      partner.spouse=mom.id; mom.spouse=partner.id;
    }
    const names=lineageTree({g},playerClan(g),UI).querySelectorAll('.ln-card b').map(el=>el.textContent);
    for(const name of ['Dede','Nine','Ay']) assert.equal(names.filter(n=>n===name).length,1,name);
  }
});
