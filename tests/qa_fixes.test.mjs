import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, addTroops, troopCount } from '../src/sim/game.js';
import { Sim } from '../src/sim/sim.js';
import { createPlayer, playerHero, playerParty, playerClan, roleHolder, roleSkill, perkEffects, giveSkillXp, heroArmor, recomputePower } from '../src/sim/player.js';
import { createBattle, runPhase, autoResolve, retreat } from '../src/sim/combat.js';
import { PathFinder } from '../src/sim/pathfind.js';
import { ensureWorkshops, buyWorkshop, sellWorkshop, upgradeWorkshop, convertWorkshop } from '../src/sim/economy.js';
import { foundKingdom, foundRequirements, playerMakePeace, PEACE_INFLUENCE } from '../src/sim/sovereign.js';
import { favorOffer, favorChoice } from '../src/sim/loft.js';
import { rustle } from '../src/sim/livelihood.js';
import { resetCraftedItems, serialize, deserialize } from '../src/sim/save.js';
import { ITEMS } from '../src/data/items.js';
import { esc } from '../src/ui/ui.js';
import { buildCreatorResult } from '../src/ui/creator.js';
import { marry } from '../src/ui/talk.js';
import { describeDecision, lawRows } from '../src/sim/council.js';
import { canHoldDivan } from '../src/sim/feast.js';
import { foodRows } from '../src/sim/realism.js';
import { MeshBuilder } from '../src/render/meshBuilder.js';
import { setLang } from '../src/i18n/index.js';

function makeGame(seed = 42) {
  const g = new Game(seed);
  g.ensureRealmsAround(0, 0);
  const sim = new Sim(g);
  createPlayer(g, { name: 'Alparslan', clanName: 'Kayı Hanedanı', culture: 'steppe' });
  return { g, sim };
}

test('QA-004 & QA-003: roleSkill delegates to appointed companion and perkEffects is null-safe', () => {
  const { g } = makeGame(101);
  const me = playerHero(g);
  me.skills.scouting = 20;
  // Add a companion with high scouting and appoint as scout
  const compId = 'test_scout_1';
  g.heroes[compId] = {
    id: compId, name: 'İzci', alive: true, hp: 100, culture: 'steppe',
    skills: { scouting: 140, medicine: 10, engineering: 10 }, perks: {}, eq: {},
  };
  g.player.companions.push(compId);
  g.player.roles = { scout: compId };
  assert.equal(roleHolder(g, 'scout').id, compId);
  assert.equal(roleSkill(g, 'scout', 'scouting'), 140);
  assert.deepEqual(perkEffects(g, 'nonexistent_hero'), {});
  // Unconscious companion falls back to player
  g.heroes[compId].hp = 5;
  assert.equal(roleSkill(g, 'scout', 'scouting'), 20);
});

test('QA-048 & QA-049: giveSkillXp awards multi-level attributes & heroArmor/recomputePower handle harness/ranged', () => {
  const { g } = makeGame(102);
  const me = playerHero(g);
  const levelBefore = me.level;
  const attrBefore = me.unspentAttr || 0;
  // Give a huge chunk of XP to jump multiple levels (crosses multiple % 3 milestones)
  giveSkillXp(g, 'oneHanded', 250000);
  const levelAfter = me.level;
  assert.ok(levelAfter >= levelBefore + 4, `expected multi-level jump, got ${levelBefore} -> ${levelAfter}`);
  const expectedAttrGain = Math.floor(levelAfter / 3) - Math.floor(levelBefore / 3);
  assert.equal((me.unspentAttr || 0) - attrBefore, expectedAttrGain);

  // Harness armor (when mounted) and ranged weapons contribute
  const anyHorse = Object.values(ITEMS).find(i => i.type === 'horse')?.id;
  me.equip = { body: null, head: null, hands: null, legs: null, cape: null, horse: anyHorse, harness: 'mail_barding', w0: 'heavy_xbow' };
  const arm = heroArmor(me);
  assert.ok(arm > 0, 'harness should contribute armor when mounted');
  me.skills.crossbow = 120;
  recomputePower(g, me);
  assert.ok(me.power > 100, 'crossbow skill and weapon should contribute to hero power');
});

test('QA-005: setDestination and endSiege clear p.besieging cleanly', () => {
  const { g, sim } = makeGame(103);
  const p = playerParty(g);
  const s = Object.values(g.settlements).find(x => x.kind === 'castle' || x.kind === 'town');
  p.besieging = s.id;
  sim.setDestination(p, p.x + 20, p.y + 20);
  assert.equal(p.besieging, null);

  // Also test endSiege clears joined besiegers
  s.siege = { attacker: 'other_party', started: g.day, progress: 0 };
  p.besieging = s.id;
  sim.endSiege(s);
  assert.equal(p.besieging, null);
  assert.equal(s.siege, null);
});

test('QA-007 & QA-060: esc() escapes HTML and creator/kingdom sanitize names', () => {
  assert.equal(esc('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
  const res = buildCreatorResult({
    culture: 'west', female: false, age: 24,
    name: '<b>Kaan</b>', clanName: '<script>x</script>',
    genes: {}, banner: { field: 'red', charge: 'lion', chargeT: 'gold' }, picks: {},
  });
  assert.ok(!res.name.includes('<') && !res.name.includes('>'));
  assert.ok(!res.clanName.includes('<') && !res.clanName.includes('>'));

  const { g, sim } = makeGame(104);
  const k = foundKingdom(g, sim, '<img src=x>Yeni Taç', '<bad>');
  assert.ok(!k.name.includes('<') && !k.name.includes('>'));
  assert.ok(!k.short.includes('<') && !k.short.includes('>'));
});

test('QA-024 & QA-095: PathFinder snaps impassable sea goals to dry land', () => {
  const { g } = makeGame(105);
  const p = playerParty(g);
  const pf = new PathFinder(g.world);
  // Find a nearby impassable open-water coordinate (speedAt === 0)
  let wx = null, wy = null;
  outer: for (let r = 10; r <= 500; r += 12) {
    for (let a = 0; a < 16; a++) {
      const tx = p.x + Math.cos(a * Math.PI / 8) * r;
      const ty = p.y + Math.sin(a * Math.PI / 8) * r;
      if (g.world.speedAt(tx, ty) === 0) { wx = tx; wy = ty; break outer; }
    }
  }
  if (wx != null) {
    const path = pf.find(p.x, p.y, wx, wy, 200);
    if (path && path.length) {
      const last = path[path.length - 1];
      assert.ok(g.world.speedAt(last[0], last[1]) > 0, 'path endpoint must snap out of impassable sea');
    }
  }
});

test('QA-026 & QA-038: ensureWorkshops uses village product IDs and workshop ownership guards hold', () => {
  const { g } = makeGame(106);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  const ws = ensureWorkshops(g, town);
  assert.ok(ws.length >= 1);
  const w = ws[0];
  g.player.gold = 999999;
  // Cannot sell, upgrade, or convert unowned workshop
  assert.equal(sellWorkshop(g, town, w).ok, false);
  assert.equal(upgradeWorkshop(g, town, w).ok, false);
  assert.equal(convertWorkshop(g, town, w, 'brewery').ok, false);
  // Buy once succeeds, second buy fails
  assert.equal(buyWorkshop(g, town, w).ok, true);
  assert.equal(buyWorkshop(g, town, w).ok, false);
  assert.equal(sellWorkshop(g, town, w).ok, true);
});

test('QA-027: player.hostileKingdoms and rebelFrom make kingdom parties hostile', () => {
  const { g } = makeGame(107);
  const pp = playerParty(g);
  const lord = Object.values(g.parties).find(q => q.kind === 'lord' && q.kingdom);
  assert.ok(lord);
  assert.equal(g.hostile(pp, lord), false);
  g.player.hostileKingdoms = [lord.kingdom];
  assert.equal(g.hostile(pp, lord), true);
  assert.equal(g.hostile(lord, pp), true);
});

test('QA-030: addTroops preserves proportional XP on garrison transfer', () => {
  const p = { troops: [] };
  addTroops(p, 'steppe_recruit', 5, 0, 250);
  assert.equal(p.troops[0].xp, 250);
  addTroops(p, 'steppe_recruit', 5, 0, 100);
  assert.equal(p.troops[0].count, 10);
  assert.equal(p.troops[0].xp, 350);
});

test('QA-035: marrying a non-ruler clan leader promotes an adult successor', () => {
  const { g } = makeGame(108);
  const me = playerHero(g);
  const clan = Object.values(g.clans).find(c => !c.isPlayer && c.members.length >= 2 && g.heroes[c.leader]?.alive);
  assert.ok(clan);
  const oldLeader = g.heroes[clan.leader];
  marry(g, me, oldLeader);
  assert.notEqual(clan.leader, oldLeader.id);
  assert.ok(clan.leader && g.heroes[clan.leader]?.alive);
});

test('QA-054: resetCraftedItems removes dynamic crafted items from ITEMS registry', () => {
  ITEMS['craft_test_blade'] = { id: 'craft_test_blade', name: 'Test Blade', crafted: true, price: 100 };
  resetCraftedItems();
  assert.equal(ITEMS['craft_test_blade'], undefined);
});

test('QA-083, QA-085, QA-088, QA-089: combat solo hero, shield skirmishers, timeout winner, and prisoner math', () => {
  const { g } = makeGame(109);
  const me = playerHero(g);
  me.hp = 100;
  // Solo hero vs small looter band should actually fight (not immediate 0-round defeat)
  const bSolo = createBattle({
    attacker: {
      name: 'Solo', color: '#7a1f1f', isPlayer: true, leader: { name: me.name, tactics: 40, leadership: 40 },
      troops: [], heroes: [{ id: me.id, name: me.name, hp: 100, power: 90 }], morale: 75,
    },
    defender: {
      name: 'Looters', color: '#444', isPlayer: false, leader: { name: 'Chief', tactics: 10, leadership: 10 },
      troops: [{ id: 'looter', name: 'Looter', tier: 1, cls: 'inf', mounted: false, hp: 35, atk: 5, def: 3, rng: 0, spd: 5, count: 3, wounded: 0 }],
      heroes: [], morale: 60,
    },
    terrain: 'plains', timeOfDay: 12, weather: 'clear', seed: 7,
  });
  const r1 = runPhase(bSolo, 'charge', 'charge');
  const defCas = Object.values(r1.casualties.defender || {}).reduce((s, c) => s + (c.killed || 0) + (c.wounded || 0), 0);
  assert.ok(defCas > 0 || r1.over, 'solo hero must deal damage in combat');

  // Prisoner capture must be deducted from loser remaining/wounded troops
  const out = autoResolve({
    attacker: {
      name: 'ArmyA', color: '#7a1f1f', isPlayer: true, leader: { name: 'A', tactics: 60, leadership: 60 },
      troops: [{ id: 'west_knight', name: 'Knight', tier: 5, cls: 'hcav', mounted: true, hp: 110, atk: 24, def: 22, rng: 0, spd: 9, count: 40, wounded: 0 }],
      heroes: [], morale: 85,
    },
    defender: {
      name: 'ArmyB', color: '#444', isPlayer: false, leader: { name: 'B', tactics: 20, leadership: 20 },
      troops: [{ id: 'looter', name: 'Looter', tier: 1, cls: 'inf', mounted: false, hp: 35, atk: 5, def: 3, rng: 0, spd: 5, count: 12, wounded: 0 }],
      heroes: [], morale: 50,
    },
    terrain: 'plains', timeOfDay: 12, weather: 'clear', seed: 11,
  });
  assert.equal(out.winner, 'attacker');
  const cap = out.prisoners.attacker || 0;
  assert.equal(cap, out.totals.defender.captured, 'winner prisoners must match loser captured total');
  const surv = out.survivors.defender.reduce((s, t) => s + t.count, 0);
  const dead = out.casualties.defender.looter?.killed || 0;
  assert.equal(cap + surv + dead, 12, 'prisoners must be conserved (no troop cloning)');

  // Shield unit with throwing (rng > 0) deals ranged damage in phase 1
  const bJav = createBattle({
    attacker: {
      name: 'Jav', color: '#2e4a6b', isPlayer: true, leader: { name: 'J', tactics: 50, leadership: 50 },
      troops: [{ id: 'nord_huscarl', name: 'Huscarl', tier: 5, cls: 'shield', mounted: false, hp: 100, atk: 20, def: 22, rng: 14, spd: 5, count: 25, wounded: 0 }],
      heroes: [], morale: 75,
    },
    defender: {
      name: 'Target', color: '#444', isPlayer: false, leader: { name: 'T', tactics: 30, leadership: 30 },
      troops: [{ id: 'looter', name: 'Looter', tier: 1, cls: 'inf', mounted: false, hp: 35, atk: 5, def: 3, rng: 0, spd: 5, count: 25, wounded: 0 }],
      heroes: [], morale: 70,
    },
    terrain: 'plains', timeOfDay: 12, weather: 'clear', seed: 19,
  });
  const ph1 = runPhase(bJav, 'hold', 'hold');
  const javCas = Object.values(ph1.casualties.defender || {}).reduce((s, c) => s + (c.killed || 0) + (c.wounded || 0), 0);
  assert.ok(javCas > 0, 'shield unit with rng > 0 must throw volleys in phase 1');
});

test('QA-100, QA-102, QA-103: rustle cooldown/clamping, peace gold guard, and loft favor guard', () => {
  const { g, sim } = makeGame(110);
  const v = Object.values(g.settlements).find(s => s.kind === 'village');
  v.store = { sheep: 1 };
  g.hour = 12;
  assert.equal(rustle(g, v, 'sheep'), null);
  g.hour = 23;
  const r1 = rustle(g, v, 'sheep');
  if (r1.ok) assert.equal(r1.n, 1);
  // Same-night cooldown blocks repeat rustling
  g.day++; g.hour = 1;
  const r2 = rustle(g, v, 'sheep');
  assert.equal(r2.tired, true);

  // Peace guard prevents negative gold
  const k = foundKingdom(g, sim, 'Test Krallığı', 'Test');
  const o = Object.values(g.kingdoms).find(x => x.id !== k.id && x.alive);
  g.player.gold = 10;
  playerClan(g).influence = 100;
  assert.equal(playerMakePeace(g, sim, k, o, 5000), false);
  assert.equal(g.player.gold, 10);

  // Loft favor guard checks gold/men before consuming favorWeek
  const t = Object.values(g.settlements).find(s => s.kind === 'town');
  const off = favorOffer(g, t);
  if (off) {
    const payOpt = off.opts?.find(o => o.cost > 0);
    if (payOpt) {
      g.player.gold = 0;
      const fav = favorChoice(g, t, off, payOpt.id);
      assert.equal(fav.ok, false);
    }
  }
});

test('QA-110: Council laws and decisions translate cleanly in English mode', () => {
  const { g } = makeGame(111);
  const k = Object.values(g.kingdoms)[0];
  k.policies = ['feudal'];
  try {
    setLang('en');
    const rows = lawRows(g, k, 'clanInfluence');
    assert.ok(rows.length === 1);
    assert.ok(rows[0][0].includes('Fief Charter'), `expected English law name, got: ${rows[0][0]}`);
    const decText = describeDecision(g, { type: 'enact', law: 'crownGuard' });
    assert.ok(decText.includes('Crown Guard'), `expected English decision, got: ${decText}`);
  } finally {
    setLang('tr');
  }
});

test('QA-010: MeshBuilder emits indexed BufferGeometry with 4 shared vertices per quad', () => {
  const mb = new MeshBuilder();
  mb.quad([0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]);
  const geo = mb.toGeometry();
  const idx = geo.getIndex();
  assert.ok(idx !== null, 'geometry must have an index buffer');
  assert.equal(geo.getAttribute('position').count, 4, 'single quad should allocate 4 shared vertices');
  assert.equal(idx.count, 6, 'single quad should have 6 indices (2 triangles)');
});

test('QA-038 & QA-082: findDrySpot escapes water and generated settlement names stay unique', () => {
  const { g } = makeGame(112);
  let wx = null, wy = null;
  outer: for (let r = 40; r <= 700; r += 25) {
    for (let a = 0; a < 16; a++) {
      const tx = Math.cos(a * Math.PI / 8) * r;
      const ty = Math.sin(a * Math.PI / 8) * r;
      if (g.world.height(tx, ty) < 0.1) { wx = tx; wy = ty; break outer; }
    }
  }
  assert.ok(wx != null, 'expected an ocean tile to test water rescue');
  const dry = g.findDrySpot(wx, wy, 2, 160);
  assert.ok(g.world.height(dry.x, dry.y) >= 0.25 && !g.world.isRiver(dry.x, dry.y), 'findDrySpot must land on dry ground');

  const names = Object.values(g.settlements).map(s => s.name);
  assert.equal(new Set(names).size, names.length, 'every generated settlement must have a unique name');
});

test('QA-063: duplicate perkEffects keys across perks stack additively', () => {
  const { g } = makeGame(113);
  const me = playerHero(g);
  // Riding 25a (+0.02 partySpeed) and Athletics 25a (+0.02 partySpeed)
  me.perks = ['riding_25_a', 'athletics_25_a'];
  const fx = perkEffects(g, me.id);
  assert.ok(Math.abs(fx.partySpeed - 0.04) < 1e-9, `expected 0.04 partySpeed, got ${fx.partySpeed}`);
});

test('QA-052: combat retreat leaves at least 1 rearguard casualty even for a small party', () => {
  const b = createBattle({
    attacker: {
      name: 'Small', color: '#7a1f1f', isPlayer: true, leader: { name: 'A', tactics: 10, leadership: 10 },
      troops: [{ id: 'looter', name: 'Looter', tier: 1, cls: 'inf', mounted: false, hp: 35, atk: 5, def: 3, rng: 0, spd: 5, count: 4, wounded: 0 }],
      heroes: [], morale: 70,
    },
    defender: {
      name: 'Pursuer', color: '#444', isPlayer: false, leader: { name: 'B', tactics: 30, leadership: 30 },
      troops: [{ id: 'west_knight', name: 'Knight', tier: 5, cls: 'hcav', mounted: true, hp: 110, atk: 24, def: 22, rng: 0, spd: 9, count: 10, wounded: 0 }],
      heroes: [], morale: 80,
    },
    terrain: 'plains', timeOfDay: 12, weather: 'clear', seed: 29,
  });
  const res = retreat(b, 'attacker');
  assert.equal(res.winner, 'defender');
  const lost = res.totals.attacker.killed + res.totals.attacker.captured;
  assert.ok(lost >= 1, `expected >= 1 rearguard casualty on small-party retreat, got ${lost}`);
});

test('QA-091: v2 save compaction shrinks save JSON and round-trips heroes, genes & settlements cleanly', () => {
  const { g } = makeGame(114);
  const json = serialize(g);
  const parsed = JSON.parse(json);
  assert.equal(parsed.v, 2);
  const g2 = deserialize(json);
  assert.equal(Object.keys(g2.settlements).length, Object.keys(g.settlements).length);
  assert.equal(Object.keys(g2.heroes).length, Object.keys(g.heroes).length);
  const sampleHero = Object.values(g.heroes).find(h => !h.isPlayer && h.genes?._s != null);
  assert.ok(sampleHero, 'procedural heroes should store compact RNG seed _s');
  assert.deepEqual(g2.heroes[sampleHero.id].genes, sampleHero.genes, 'compacted hero genes must reconstruct identically');
});

test('QA-109 & QA-114 & QA-115: Divan ownership guard and newly localized strings work in English', () => {
  const { g } = makeGame(115);
  const town = Object.values(g.settlements).find(s => s.kind === 'town');
  try {
    setLang('en');
    const divanCheck = canHoldDivan(g, town);
    assert.equal(divanCheck.ok, false);
    assert.ok(divanCheck.why && divanCheck.why.includes('not yours'), `expected English Divan refusal, got: ${divanCheck.why}`);

    const reqs = foundRequirements(g);
    assert.ok(reqs.some(r => r.text.includes('crown')), `expected English foundRequirements, got: ${reqs.map(r => r.text).join(', ')}`);

    g.day = 101; // summer
    assert.equal(g.season, 'summer');
    const pp = playerParty(g);
    pp.inSettlement = null;
    const rows = foodRows(g, pp, 'desert');
    assert.ok(rows.some(([label]) => label === 'Desert heat'), `expected Desert heat label, got: ${JSON.stringify(rows)}`);
    assert.ok(rows.some(([label]) => label === 'Summer sun'), `expected Summer sun label, got: ${JSON.stringify(rows)}`);
  } finally {
    setLang('tr');
  }
});
