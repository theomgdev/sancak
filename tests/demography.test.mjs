import test from 'node:test';
import assert from 'node:assert/strict';
import {Game, DAYS_PER_YEAR} from '../src/sim/game.js';
import {makePlayerFamily} from '../src/sim/player.js';
import {serialize, deserialize} from '../src/sim/save.js';

function checkBirths(g) {
  for (const kid of Object.values(g.heroes)) {
    if (!kid.mother) continue;
    for (const id of [kid.mother,kid.father]) {
      const parent = g.heroes[id];
      const age = (kid.birthDay-parent.birthDay)/DAYS_PER_YEAR;
      assert.ok(age>=19 && (!parent.female || age<=41), 'parent age at birth '+age);
      assert.ok(parent.alive || parent.deathDay>=kid.birthDay, 'birth after parents vanished');
      assert.ok(parent.children.includes(kid.id));
    }
  }
}

test('generated clan children fit both parents and are ordered by distinct birth years',()=>{
  const g = new Game(12), realm = {id:'r',culture:'steppe',clans:[]};
  for(let i=0;i<160;i++) {
    const c = g.makeClan(g.rng.fork(i),realm,false);
    const kids = g.heroes[c.leader].children.map(id=>g.heroes[id]);
    for(let j=1;j<kids.length;j++) assert.ok(kids[j-1].birthDay<kids[j].birthDay);
  }
  checkBirths(g);
});

test('foundlings still have siblings but none born after their parents vanished',()=>{
  const g = new Game(13);
  for(const age of [18,22,40]) for(const background of ['foundling','revenge','exile','']) {
    for(let i=0;i<12;i++) {
      const rng = g.rng.fork(i);
      const clan = {id:g.uid('c'),members:[]};
      g.clans[clan.id] = clan;
      const me = g.makeHero(rng, {culture:'north',age,clan:clan.id});
      clan.members.push(me.id);
      const family = makePlayerFamily(g,me,clan,rng,[background]);
      assert.ok(family.siblings.length>=1);
      if(background==='foundling'){
        assert.equal(family.mother.deathDay,me.birthDay);
        assert.ok(family.siblings.every(h=>h.birthDay<me.birthDay));
      }
    }
  }
  checkBirths(g);
  const loaded = deserialize(serialize(g));
  loaded.day++;
  checkBirths(loaded);
});
