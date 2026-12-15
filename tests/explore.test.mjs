import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { playerParty, createPlayer } from '../src/sim/player.js';
import { nearbyLandmarks, landmark } from '../src/world/landmarks.js';
import { explore } from '../src/sim/explore.js';
import { buildSettlementArrays } from '../src/render/settlementMeshes.js';
import { serialize, deserialize } from '../src/sim/save.js';

test('legends cross cell boundaries deterministically with dry sites and distinct models', () => {
  const { world } = new Game(556126989), seen = new Set();
  for (let i = -5; i <= 5; i++) for (let j = -4; j <= 4; j++) {
    const s = landmark(world,i,j);
    if (!s) continue;
    assert.ok(world.height(s.x,s.y) >= 2 && s.story.includes(s.town));
    assert.deepEqual(landmark(world,i,j), s);
    if (seen.has(s.kind)) continue;
    const m = buildSettlementArrays(s, (x,y) => world.height(x,y));
    assert.ok(m.triCount > 20 && !m.banners.length);
    assert.ok(m.arrays.position.every(Number.isFinite));
    seen.add(s.kind);
  }
  assert.equal(seen.size,3);
});
test('arrival interrupts travel, treasure requires proximity and cannot be taken twice after loading', () => {
  const g = new Game(556126989), site = [...nearbyLandmarks(g.world,0,0).values()].find(s => s?.kind==='ruin');
  createPlayer(g,{ name:'Yolcu', culture:'steppe', x:site.x-10, y:site.y, gold:70 });
  const p = playerParty(g), sim = new Sim(g);
  assert.equal(explore(g,site,'study'),false);
  p.x = site.x - .05;
  sim.setDestination(p,site.x,site.y,{type:'legend',id:site.id});
  assert.equal(sim.advance(.2)?.id,site.id);
  assert.ok(explore(g,site,'purse'));
  assert.equal(g.player.gold,70+site.gold);
  assert.equal(explore(deserialize(serialize(g)),site,'study'),false);
});
