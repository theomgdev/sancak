import { test } from 'node:test';
import assert from 'node:assert';
import { Game } from '../src/sim/game.js';
import { createPlayer } from '../src/sim/player.js';
import { canLie, tellLie, liesDaily, answerDoubt, lieRisk, DOUBT_DAYS, spreadGossip, buyIntel, sendSpy, missionsDaily, secretsOn, useSecret } from '../src/sim/intrigue.js';

function setup() {
  const g = new Game(51); g.ensureRealmsAround(0, 0);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  createPlayer(g, { name: 'Gezgin', culture: town.culture, x: town.x, y: town.y, gold: 3000 });
  const lord = Object.values(g.heroes).find(h => h.isLord && g.clans[h.clan]?.leader === h.id && h.id !== g.player.heroId);
  return { g, town, lord, me: g.heroes[g.player.heroId] };
}

test('a lie, its doubt, and the truth coming out if left unanswered', () => {
  const { g, lord, me } = setup();
  me.skills.charm = 300; me.traits.calculating = 2;
  let r = null; for (let i = 0; i < 20 && !r?.believed; i++) { g.player.lies = []; lord.relation = 0; g.day++; r = tellLie(g, lord, 'lineage'); }
  assert.ok(r.believed); assert.ok(!canLie(g, lord, 'lineage'), 'one lie of a kind per lord');
  const lie = g.player.lies[0];
  assert.ok(lieRisk(g, lie) > 0 && lieRisk(g, lie) < 0.05);
  lie.doubt = true; lie.doubtDay = g.day;
  g.day += DOUBT_DAYS + 1;
  const rel = lord.relation;
  const ev = liesDaily(g);
  assert.strictEqual(ev[0].type, 'exposed'); assert.ok(lord.relation < rel); assert.strictEqual(g.player.lies.length, 0);
});

test('confessing ends the lie at a small cost; a longer chain is riskier', () => {
  const { g, lord } = setup();
  g.player.lies = [{ lord: lord.id, kind: 'deeds', day: g.day, chain: 1, doubt: true, doubtDay: g.day }];
  const a = lieRisk(g, { kind: 'deeds', chain: 1 }), b = lieRisk(g, { kind: 'deeds', chain: 3 });
  assert.ok(b > a);
  lord.relation = 10; const r = answerDoubt(g, g.player.lies[0], 'confess');
  assert.ok(r.confessed && lord.relation === 4 && !g.player.lies.length);
});

test('paid gossip: praise raises renown once a week per town; slander costs a clan influence', () => {
  const { g, town, lord } = setup();
  const c = g.clans[g.player.clan]; const ren = c.renown || 0;
  const r = spreadGossip(g, town, 'praise'); assert.ok(r.renown > 0 && c.renown > ren && g.player.loudUntil > g.day);
  assert.ok(spreadGossip(g, town, 'praise').soon);
  g.day += 8; g.clans[lord.clan].influence = 100;
  const s = spreadGossip(g, town, 'slander', lord); assert.ok(g.clans[lord.clan].influence < 100 && s.loss > 0);
});

test('informants cost gold; a spy leaves the party and may come home with a secret', () => {
  const { g, lord } = setup();
  const gold = g.player.gold; const i = buyIntel(g, lord); assert.ok(i && g.player.gold < gold && typeof i.where === 'string');
  const w = Object.values(g.heroes).find(h => h.id !== g.player.heroId && h.id !== lord.id && !h.isLord) || Object.values(g.heroes).find(h => h.id !== g.player.heroId && h.id !== lord.id);
  Object.assign(w, { wanderer: 'test', companionOf: g.player.clan, alive: true, female: true });
  w.skills = { ...(w.skills || {}), roguery: 250, charm: 250 };
  g.player.companions.push(w.id);
  const m = sendSpy(g, w, lord); assert.ok(m && !g.player.companions.includes(w.id));
  g.day = m.until; const out = missionsDaily(g);
  assert.strictEqual(out.length, 1); assert.ok(g.player.companions.includes(w.id));
  if (out[0].kind) {
    const sec = secretsOn(g, lord)[0]; assert.ok(sec);
    g.clans[lord.clan].gold = 10000; const gb = g.player.gold;
    const u = useSecret(g, sec, 'blackmail'); assert.ok(u.gold > 0 && g.player.gold > gb && !secretsOn(g, lord).length);
  } else assert.ok(out[0].caught);
});
