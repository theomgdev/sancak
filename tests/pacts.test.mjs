import './helpers/fake-dom.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, DAYS_PER_YEAR } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer, marketPrice } from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { pactsDay, sendEnvoy, hasPact, breachAgainst, matches, breakPact } from '../src/sim/pacts.js';
import { pactsPage } from '../src/ui/pacts.js';
import { playerDeclareWar } from '../src/sim/sovereign.js';
import { setLang } from '../src/i18n/index.js';

function setup() {
  const g = new Game(8345);
  const me = createPlayer(g,{culture:'west',x:0,y:0,name:'Kutlu',gold:8000});
  const clan = g.clans[g.player.clan];
  Object.assign(clan,{tier:4,influence:200,kingdom:'a'});
  for (const id of ['a','b','c']) {
    const ruler = id === 'a' ? clan.id : id;
    g.kingdoms[id] = {id,ruler,alive:true,x:300,y:0,wars:[],truces:{},name:id,clans:[ruler]};
    if (id === 'a') continue;
    g.clans[id] = {id,leader:id,kingdom:id,members:[id],tier:3,gold:5000};
    g.heroes[id] = {id,alive:true,clan:id,name:id,relation:20};
  }
  return {g,clan,me,sim:new Sim(g),...g.kingdoms};
}
function sign(g,sim,kind,pair) {
  assert.ok(sendEnvoy(g,'b',kind,pair));
  const p = g.player.pacts[0];
  g.day=p.due;
  pactsDay(g,sim);
  assert.ok(hasPact(g,'b',kind));
  return p;
}

test('a saved embassy takes time, spends once and preserves an older truce after breach',()=>{
  const {g,a,b,clan} = setup();
  a.truces.b=12;
  assert.ok(sendEnvoy(g,b.id,'peace'));
  assert.equal(sendEnvoy(g,b.id,'defence'),false);
  assert.equal(g.player.gold,7800);
  assert.equal(clan.influence,180);
  const saved=deserialize(serialize(g)), sim = new Sim(saved);
  saved.day=2;
  pactsDay(saved,sim);
  assert.equal(hasPact(saved,'b','peace'),false);
  saved.day=3;
  pactsDay(saved,sim);
  assert.equal(saved.kingdoms.b.truces.a,62);
  assert.equal(saved.kingdoms.a.truces.b,62);
  assert.equal(playerDeclareWar(saved,sim,saved.kingdoms.a,saved.kingdoms.b),false);
  assert.equal(saved.clans[clan.id].influence,180);
  const p = saved.player.pacts[0];
  assert.ok(breakPact(saved,p));
  assert.equal(breakPact(saved,p),false);
  assert.equal(saved.kingdoms.a.truces.b,12);
  assert.equal(saved.kingdoms.b.truces.a,undefined);
  assert.equal(saved.heroes.b.relation,0);
  assert.equal(saved.clans[clan.id].influence,150);
});

test('trade narrows the actual buy spread and expires, private charters do not require a throne',()=>{
  const {g,sim,clan}=setup();
  clan.kingdom=null;
  assert.equal(sendEnvoy(g,'b','peace'),false);
  const s={id:'stall',market:{grain:3},owner:'b',kind:'village'}, price=()=>marketPrice(g,{price:()=>100},s,'grain',true);
  const before=price(),p=sign(g,sim,'trade');
  assert.ok(price()<before);
  g.day=p.until;
  pactsDay(g,sim);
  assert.equal(price(),before);
  assert.deepEqual(g.player.pacts,[]);
});

test('safe passage shields only its signatory, and attacking ends it without ending the war',()=>{
  const {g,sim,a,b}=setup();
  sim.declareWar(a,b);
  const party=g.parties[g.player.partyId], lord={kind:'lord',id:'lord',kingdom:b.id};
  assert.ok(g.hostile(party,lord));
  const p=sign(g,sim,'passage');
  assert.equal(p.until-g.day,10);
  assert.equal(g.player.gold,7720);
  assert.equal(g.hostile(lord,party),false);
  assert.ok(g.hostile(party,{kind:'bandit'}));
  assert.ok(breachAgainst(g,'b'));
  assert.ok(g.hostile(party,lord));
  assert.ok(g.atWar(a,b));
});

test('secret defence responds to attacks, never aggression or a protected attacker',()=>{
  for (const mode of ['defend','ally','truce','attack']) {
    const {g,sim,a,b,c}=setup();
    const p=sign(g,sim,'secret');
    if(mode==='truce') b.truces.c=g.day+5;
    if(mode==='attack') sim.declareWar(a,c);
    else sim.declareWar(c,mode==='ally'?b:a);
    const intervened=mode==='ally'||mode==='defend';
    assert.equal(g.atWar(mode==='ally'?a:b,c),intervened);
    assert.equal(!!p.revealed,intervened);
  }
});

test('a marriage needs two eligible adults at signing, pays the agreed terms and outlasts the truce',()=>{
  for(const refused of [true,false]) {
    const {g,sim,me}=setup();
    const h=g.heroes.sp={id:'sp',alive:true,name:'Ay',clan:'b',birthDay:-24*DAYS_PER_YEAR,relation:10,female:!me.female};
    g.clans.b.members.push(h.id);
    const m=matches(g,g.kingdoms.b)[0];
    assert.ok(sendEnvoy(g,'b','wedding',m.pair));
    if(refused) h.prisonerOf='c';
    g.day=3;
    pactsDay(g,sim);
    assert.equal(hasPact(g,'b','wedding'),!refused);
    assert.equal(g.player.gold,7850-(refused?0:m.fee-m.dowry));
    g.day=130;
    pactsDay(g,sim);
    assert.equal(h.spouse,refused?undefined:me.id);
  }
});

test('legacy ledger opens in both languages and the court can decline a stale offer',()=>{
  const {g,sim}=setup(),root=document.createElement('section');
  try {
    for (const lang of ['tr','en']) {
      setLang(lang);
      root.textContent='';
      pactsPage({g},root,()=>{});
      assert.match(root.textContent,lang==='en'?/Send envoy/:/Elçi gönder/);
    }
  } finally {setLang('tr');}
  assert.ok(sendEnvoy(g,'b','defence'));
  g.heroes.b.relation=0;
  g.day=7;
  pactsDay(g,sim);
  assert.deepEqual(g.player.pacts,[]);
  assert.equal(g.player.gold,7620);
});
