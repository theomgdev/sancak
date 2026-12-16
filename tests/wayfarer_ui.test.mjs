// Meets each kind of wayfarer on a fake DOM, takes every answer in turn, and checks what came of it.
import './helpers/fake-dom.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { Game } = await import('../src/sim/game.js');
const { Sim } = await import('../src/sim/sim.js');
const { createPlayer } = await import('../src/sim/player.js');
const { RNG } = await import('../src/core/rng.js');
const W = await import('../src/sim/wayfarers.js');
const { openWayfarer } = await import('../src/ui/wayfarer.js');
const UI = await import('../src/ui/ui.js');

const clickLast = (i) => { const s = document.body.querySelectorAll('.sk-choice__opts'); const b = s[s.length - 1].querySelectorAll('button'); b[Math.min(i, b.length - 1)].click(); };
const tick = () => new Promise(r => setTimeout(r, 0));

test('every answer to every wayfarer can be taken and leaves the world sound', async () => {
  const errors = []; const old = console.error; console.error = (...a) => errors.push(a.join(' '));
  for (const sort of [...W.WAYFARER_SORTS, 'wolves']) {
    for (let pick = 0; pick < 4; pick++) {
      const g = new Game(5151); g.ensureRealmsAround(0, 0);
      const town = Object.values(g.settlements).find(s => s.kind === 'town');
      createPlayer(g, { name: 'Yolcu', culture: town.culture, x: town.x + 4, y: town.y + 4, gold: 500 });
      const pp = g.parties[g.player.partyId]; pp.inSettlement = null;
      g.player.inventory.goods.bread = 10;
      const sim = new Sim(g);
      let q = null; for (let s = 1; s < 30 && !q; s++) q = W.spawnWayfarer(g, new RNG(s * 31), pp, sort);
      const ctx = { g, sim, refresh() { }, markSettlementsDirty() { } };
      const gold = g.player.gold;
      const done = openWayfarer(ctx, q, sort === 'wolves');
      await tick(); clickLast(pick); await tick(); await tick();
      // The fake clock never emits RAF. Skip the elapsed-time painting via
      // the real panel stack before answering the road encounter.
      const receipt=UI.topPanel();
      if(receipt?.root.classList.contains('sk-rest')){
        assert.ok(g.day*24+g.hour>8);
        receipt.close();
        await tick();
      }
      clickLast(0); await done;
      assert.ok(Number.isFinite(g.player.gold) && g.player.gold >= 0, sort + ' gold');
      assert.ok(g.hour >= 0 && g.hour < 24, sort + ' hour ' + g.hour);
      if (sort === 'wolves') assert.ok(!g.parties[q.id], 'the pack is gone, one way or another');
      if (sort === 'pilgrims' && pick === 0) assert.equal(g.player.gold, gold - 30);
      UI.closeAllPanels && UI.closeAllPanels();
    }
  }
  console.error = old;
  assert.deepEqual(errors, []);
});
