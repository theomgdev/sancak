import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, DAYS_PER_YEAR, DAYS_PER_SEASON } from '../src/sim/game.js';
import { createPlayer, playerClan, playerParty } from '../src/sim/player.js';
import { xpForLevel } from '../src/data/skills.js';
import { mayWed, matchTerms, arrange, suitors, teach, educationDay } from '../src/sim/dynasty.js';
import { remember, callFavour } from '../src/sim/memory.js';
import { peaceTerms, reconcile, houseTie } from '../src/sim/houses.js';
import { campBond, bondMorale, bondsDay } from '../src/sim/bonds.js';

function family(){
  const g=new Game(122);
  const me=createPlayer(g,{name:'Ay',culture:'steppe',female:true,gold:5000,x:0,y:0});
  const c=playerClan(g), p=playerParty(g);c.tier=2;
  const other=g.clans.f={id:'f',name:'Ova',members:['head','suitor'],leader:'head',tier:2,kingdom:'k',gold:4000};
  g.kingdoms.k={id:'k',alive:true,wars:[],x:4,y:0};
  function hero(id,clan='f',age=24){
    return g.heroes[id]={id,clan,name:id,female:false,age,alive:true,birthDay:-age*DAYS_PER_YEAR,traits:{},skills:{},hp:100,level:5,relation:0};
  }
  const head=hero('head','f',42), b=hero('suitor');
  const guard=()=>{
    const q=g.makeParty('lord',0,0,{leader:b.id,clan:'f',kingdom:'k'});
    b.party=q.id;q.home='fort';
    g.settlements.fort={owner:'f',garrison:[]};
    return q;
  };
  const child=()=>{
    const h=hero('kid',c.id,10);
    c.members.push(h.id);h.skills={charm:12,steward:8};
    assert.ok(teach(g,h,'court'));return h;
  };
  const hire=id=>{
    const h=hero(id,c.id);
    c.members.push(id);g.player.companions.push(id);
    return Object.assign(h,{wanderer:'w',companionOf:c.id,party:p.id});
  };
  return {g,me,c,p,head,b,other,hero,guard,child,hire};
}

test('R18 a direct proposal cannot leave a living clan without its sole member',()=>{
  const {g,me,b,head}=family();
  head.birthDay=b.birthDay;b.alive=false;
  assert.equal(mayWed(g,me,head),false);
  b.alive=true;assert.ok(mayWed(g,me,head));
});
test('R19 marriage cannot erase a party holding actual prisoners or detach a host',()=>{
  const {g,me,b,guard,hero}=family();const q=guard();
  assert.ok(matchTerms(g,me,b));
  const captive=hero('prisoner');captive.prisonerOf=q.id;q.heroPrisoners=[captive.id];
  assert.equal(arrange(g,me,b),false);
  assert.equal(g.parties[captive.prisonerOf],q);assert.equal(g.player.gold,5000);
  q.heroPrisoners=[];q.prisoners=[{id:'west_recruit',count:3}];assert.equal(mayWed(g,me,b),false);
  q.prisoners=[];g.parties.follower={army:q.id};assert.equal(mayWed(g,me,b),false);
  delete g.parties.follower;assert.ok(arrange(g,me,b));
});
test('R20 obsolete kingdoms have neither a marriage offer nor a distance to rank',()=>{
  const {g,me,b}=family();assert.ok(matchTerms(g,me,b));
  g.kingdoms.k.alive=false;assert.deepEqual(suitors(g,me),[]);
  delete g.kingdoms.k;assert.deepEqual(suitors(g,me),[]);
});
test('R21 an educated heir retains fractional skill experience above each new threshold',()=>{
  const {g,child}=family(),h=child();
  h.skillXp={charm:xpForLevel(12)+.5};
  g.day=DAYS_PER_SEASON;educationDay(g);
  assert.equal(h.skills.charm,15);
  assert.equal(h.skillXp.charm,xpForLevel(15)+.5);
  assert.equal(h.skillXp.steward,xpForLevel(11));
});
test('R22 resuming late still requires separate school terms and a captive can earn no term',()=>{
  const {g,child}=family(),h=child();g.day=DAYS_PER_YEAR;
  educationDay(g);educationDay(g);
  assert.equal(h.skills.charm,15);assert.equal(h.education.left,3);
  g.day+=DAYS_PER_YEAR;h.prisonerOf='p';
  educationDay(g);educationDay(g);h.prisonerOf=null;educationDay(g);
  assert.equal(h.skills.charm,15);
});
test('R23 a falling out at camp immediately withdraws the courtship morale bonus',()=>{
  const {g,hire}=family(),a=hire('a'),b=hire('b');b.female=true;
  g.player.bonds=[{a:'a',b:'b',days:35,score:20,love:true}];
  assert.equal(bondMorale(g),2);
  campBond(g,[a,b],'brawl',{sideB:4});
  assert.equal(bondMorale(g),0);assert.ok(!g.player.bonds[0].love);
});
test('R24 one departure cannot cancel shared days for companions who stayed',()=>{
  const {g,hire}=family(),a=hire('a');hire('b');hire('c');
  a.relation=-5;
  g.player.bonds=[{a:'a',b:'b',days:51,score:-60,warning:{id:'a',left:1}}];
  g.day=60;bondsDay(g);
  assert.deepEqual(g.player.companions,['b','c']);assert.equal(g.player.bonds.length,1);
  assert.equal(g.player.bonds[0].days,1);
});
test('R25 calling a merged favour removes the corresponding family sponsorship',()=>{
  const {g,head}=family();remember(g,head,'freed');g.day++;remember(g,head,'freed');
  assert.equal(head.memories[0].n,2);callFavour(g,head,5000);
  const tie=houseTie(g,'f');assert.equal(tie.score,0);assert.ok(tie.events.every(e=>e.closed));
});
test('R26 another witness in the same house does not erase a child’s memory',()=>{
  const {g,head,b,other,hero}=family();
  const kid=hero('son');kid.father=head.id;other.members.push(kid.id);
  remember(g,head,'freed');assert.equal(kid.relation,3);
  g.day++;remember(g,b,'bridge','Kaya');
  assert.equal(kid.relation,6);assert.equal(houseTie(g,'f').marks.son.applied,6);
});
test('R27 a captive clan head cannot conclude a blood settlement or take restitution',()=>{
  const {g,head}=family();remember(g,head,'raided','Kaya');
  assert.ok(peaceTerms(g,'f'));head.prisonerOf='player';
  assert.equal(reconcile(g,'f','gold'),false);assert.equal(g.player.gold,5000);
  head.prisonerOf=null;assert.ok(reconcile(g,'f','gold'));
});
