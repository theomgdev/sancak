import { test } from 'node:test';
import assert from 'node:assert';
import { Game } from '../src/sim/game.js';
import { createPlayer } from '../src/sim/player.js';
import { Sim } from '../src/sim/sim.js';
import { warPressure, warPriceMul, prosperityDrift, banditMul, warNote } from '../src/sim/warzone.js';
import { terrainEffects } from '../src/sim/combat.js';

function setup() {
  const g = new Game(61); g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town' && g.kingdomOfSettlement(s));
  createPlayer(g, { name: 'Gezgin', culture: town.culture, x: town.x, y: town.y, gold: 100 });
  return { g, town, k: g.kingdomOfSettlement(town) };
}

test('war raises bread and horse prices, bleeds prosperity and fills the roads; peace pays back', () => {
  const { g, town, k } = setup();
  const sim = new Sim(g);
  k.wars = []; town._wz = null;
  assert.strictEqual(warPressure(g, town), 0); assert.ok(prosperityDrift(g, town) > 0); assert.strictEqual(warNote(g, town), null);
  const breadPeace = sim.price(town, 'grain'), horsePeace = sim.price(town, 'horses');
  const foe = Object.keys(g.kingdoms).find(id => id !== k.id);
  k.wars = [foe]; g.day++;
  const w = warPressure(g, town);
  assert.ok(w > 0.3 && w <= 1);
  assert.ok(warPriceMul(g, town, 'grain') > 1 && warPriceMul(g, town, 'velvet') < 1);
  assert.ok(sim.price(town, 'grain') >= breadPeace && sim.price(town, 'horses') > horsePeace);
  assert.ok(prosperityDrift(g, town) < 0); assert.ok(banditMul(g, town) > 1); assert.ok(warNote(g, town));
});

test('terrain effects read in plain words', () => {
  const f = terrainEffects('forest');
  assert.ok(f.some(x => x.startsWith('Atlılar')) && f.some(x => x.startsWith('Dar cephe')));
  assert.ok(terrainEffects('steppe').some(x => x.includes('güçlü')));
});
