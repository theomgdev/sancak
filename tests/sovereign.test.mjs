import { test } from 'node:test';
import assert from 'node:assert';
import { Game, addTroops } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer, playerParty } from '../src/sim/player.js';
import * as S from '../src/sim/sovereign.js';
import { serialize, deserialize } from '../src/sim/save.js';

test('player founds and rules a kingdom', () => {
  const g = new Game(4242);
  g.ensureRealmsAround(0, 0);
  const castle = Object.values(g.settlements).find(s => s.kind === 'castle') || Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Tacsız', culture: castle.culture, x: castle.x, y: castle.y, gold: 90000 });
  const sim = new Sim(g);
  assert.ok(!S.canFound(g));
  const c = g.clans[g.player.clan];
  c.tier = 3; c.influence = 400;
  const p = playerParty(g);
  addTroops(p, p.troops[0].id, 70);
  const oldK = g.kingdomOfSettlement(castle);
  g.setOwner(castle, c);
  assert.ok(S.canFound(g), JSON.stringify(S.foundRequirements(g)));
  const nm = S.suggestKingdomName(g);
  const k = S.foundKingdom(g, sim, nm.name, nm.short);
  assert.strictEqual(g.playerKingdomId(), k.id);
  assert.ok(S.playerRulesKingdom(g));
  assert.ok(k.wars.includes(oldK.id), 'former owner holds a grudge');
  for (let d = 0; d < 5; d++) sim.advance(24);
  const ns = S.neighbours(g, k);
  assert.ok(ns.length > 0);
  const peaceful = ns.find(o => !k.wars.includes(o.id) && S.warCheck(g, k, o).ok);
  if (peaceful) { S.playerDeclareWar(g, sim, k, peaceful); assert.ok(k.wars.includes(peaceful.id)); }
  const t = S.peaceTerms(g, sim, k, oldK);
  console.log('peace terms', t, 'neighbours', ns.length);
  // win a landless clan over
  const cand = Object.values(g.clans).find(x => !x.isPlayer && !(x.fiefs || []).length && g.heroes[x.leader]?.alive && g.kingdoms[x.kingdom] && !g.kingdoms[x.kingdom].wars.includes(k.id) && g.kingdoms[x.kingdom].ruler !== x.id);
  if (cand) {
    const h = g.heroes[cand.leader]; h.relation = 60;
    const o = S.defectionOffer(g, sim, h);
    assert.ok(o && o.ok, JSON.stringify(o && { rel: o.rel, need: o.need, w: o.atWarWithUs }));
    assert.ok(S.acceptDefection(g, sim, h));
    assert.strictEqual(cand.kingdom, k.id);
  }
  for (let d = 0; d < 10; d++) sim.advance(24);
  const g2 = deserialize(serialize(g));
  assert.strictEqual(g2.playerKingdomId(), k.id);
});
