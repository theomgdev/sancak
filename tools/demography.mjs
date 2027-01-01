// Compare age-dependent event rates over equal numbers of *years*, not ticks.
// node tools/demography.mjs [other-checkout ...]
// Isolated realms: no war, recruitment, economy, player marriages or save I/O.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL, fileURLToPath} from 'node:url';

const seeds = [1,2,3,4,5,13,21,34,55,89,144,233];
const years = [0,1,5,10,20];

function census(g, row) {
  const all = Object.values(g.heroes);
  const pairs = new Set();
  for (const h of all) {
    if (h.alive) {
      assert.ok(g.clans[h.clan]?.members.includes(h.id), 'living hero without a clan');
      assert.ok(g.age(h)>=0, 'negative age');
      if (h.spouse) {
        const partner = g.heroes[h.spouse];
        assert.ok(partner?.alive && partner.spouse===h.id, 'one-sided marriage');
      }
      row.living++;
      if (g.age(h)<18) row.minors++;
      if (h.pregnantUntil>g.day) row.expecting++;
    } else row.deaths++;
    // Widowed survivors can remarry; their late spouses retain the first link.
    if (h.spouse) pairs.add([h.id,h.spouse].sort().join(':'));
    if (h.birthDay>0) {
      assert.ok(g.heroes[h.mother]?.children.includes(h.id), 'maternal link lost');
      assert.ok(g.heroes[h.father]?.children.includes(h.id), 'paternal link lost');
      row.births++;
    }
    row.largestFamily = Math.max(row.largestFamily,h.children.length);
  }
  row.marriages += pairs.size;
}

async function measure(root) {
  const load = name => import(pathToFileURL(resolve(root,'src/sim',name+'.js')));
  const {Game, DAYS_PER_YEAR} = await load('game');
  const {Sim} = await load('sim');
  const rows = years.map(year => ({year,living:0,minors:0,births:0,deaths:0,marriages:0,expecting:0,largestFamily:0}));
  for (const seed of seeds) {
    const g = new Game(seed);
    g.createRealm(g.world.realmSeedPoint(0,0));
    const sim = new Sim(g);
    for (const row of rows) {
      while (g.day < row.year*DAYS_PER_YEAR) {
        g.day++;
        sim.life();
      }
      census(g,row);
    }
  }
  const initial = rows[0].marriages;
  for (const row of rows) {
    row.marriages -= initial;
    assert.equal(row.living, rows[0].living + row.births - row.deaths);
  }
  console.log(root, DAYS_PER_YEAR, 'days/year,', seeds.length, 'realms; cumulative births, deaths and new marriages');
  console.table(rows);
}

for (const root of [...process.argv.slice(2),fileURLToPath(new URL('..',import.meta.url))]) await measure(root);
