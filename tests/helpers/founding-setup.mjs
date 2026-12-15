import { Game, addTroops } from '../../src/sim/game.js';
import { createPlayer, playerParty, playerClan } from '../../src/sim/player.js';
import { Sim } from '../../src/sim/sim.js';
import * as F from '../../src/sim/founding.js';

// A house of tier 3 standing on good ground next to its own castle, with everything a village asks for.
export function setup(seed = 5151) {
  const g = new Game(seed); g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Kurucu', culture: town.culture, x: town.x, y: town.y, gold: 50000 });
  const c = playerClan(g); c.tier = 3;
  const forts = Object.values(g.settlements).filter(s => s.kind === 'castle' || s.kind === 'town');
  const p = playerParty(g);
  for (const castle of forts.filter(s => s.kind === 'castle')) {
    for (let r = 50; r < 150; r += 7) for (let a = 0; a < 24; a++) {
      const x = castle.x + Math.cos(a / 24 * Math.PI * 2) * r, y = castle.y + Math.sin(a / 24 * Math.PI * 2) * r;
      if (!F.groundAt(g, x, y).ok) continue;
      let nearest = null, nd = Infinity; for (const f of forts) { const d = Math.hypot(f.x - x, f.y - y); if (d < nd) { nd = d; nearest = f; } }
      if (nearest !== castle) continue;
      if (Object.values(g.settlements).some(s => Math.hypot(s.x - x, s.y - y) < F.NEIGHBOUR_R + 2)) continue;
      castle.owner = c.id; if (!c.fiefs.includes(castle.id)) c.fiefs.push(castle.id);
      p.x = x; p.y = y; p.inSettlement = null;
      // no armed bands in sight for the test
      for (const q of Object.values(g.parties)) if (q !== p && Math.hypot(q.x - x, q.y - y) < F.ENEMY_R + 5) { q.x += 400; q.y += 400; }
      const inv = g.player.inventory.goods;
      Object.assign(inv, { hardwood: 60, tools: 12, grain: 50 });
      F.addSettlers(g, 12, town.culture);
      addTroops(p, 'peasant', 14);
      return { g, p, c, castle, sim: new Sim(g) };
    }
  }
  throw new Error('no buildable spot in this world');
}
