import { present } from './presence.js';
// World simulation: movement, AI, encounters, economy, politics, life.
import { expeditionDay, writsDay } from './expedition.js';
import { pactsDay, pactWar, hasPact } from './pacts.js';
import { civiliansDay } from './civilians.js';
import { sarayDay } from './saray.js';
import { circuitDay } from './circuit.js';
import { endowmentDay } from './endowment.js';
import { merchantDay, routeCaravan, tradeStop } from './merchant.js';
import { ambitionsDay } from './ambitions.js';
import { shadowsDay } from './shadows.js';
import { yurtDay } from './yurt.js';
import { crisesDay } from './crises.js';
import { lenderDay } from './lender.js';
import { riseDaily } from './rise.js';
import { bondsDay } from './bonds.js';
import { housesDay } from './houses.js';
import { t as Tt, tx as TXs } from '../i18n/index.js';
import { revoltDay } from './unrest.js';
import { educationDay, familyMoment, pregnancyDay } from './dynasty.js';
import { addMonths } from './calendar.js';
import { plagueDay, plagued } from './plague.js';
import { chiefsDaily, chiefParty, chiefBandSize } from './chiefs.js';
import { isPitched, CAMP_GUARD } from './camp.js';
import { hash, hashStr, clamp, dist } from '../core/rng.js';
import { TROOPS, troopTree, recruitsFor, BANDIT_TYPES, CARAVAN, PEASANTS, MILITIA } from '../data/troops.js';
import { GOODS, GOOD_IDS, FOOD_IDS, TOWN_CONSUMPTION, priceFor, WORKSHOP_INDEX, VILLAGE_TYPE_INDEX, seasonPriceMul } from '../data/goods.js';
import { autoResolve, battleWeather } from './combat.js';
import { addTroops, removeTroops, troopCount, healthyCount, partyPower, DAYS_PER_YEAR } from './game.js';
import { fiefDay, taxIncome, ensureFief } from './fief.js';
import { councilDay, propose as councilPropose, canCampaign } from './council.js';
import { armyDay, armyTotals, fieldArmy, ARMY_SPEED_CAP } from './army.js';
import { informantReports } from './guard.js';
import { cargoWeight, carryCapacity, overloadFactor, slopeFactor } from './load.js';
import { difficultyOf } from './difficulty.js';
import { enlistedStep, enlistedBattle } from './enlist.js';
import { banditBoldness } from './standing.js';
import { warPriceMul, banditMul, deserterChance } from './warzone.js';
import { hasDog, DOG_SIGHT, DOG_GUARD } from './hunt.js';
import { hunterDue, makeHunters, bountyOf, HUNTER_SPEED } from './bounty.js';
import { lordBuysFood, lordPayday } from './strain.js';
import { spawnColumn, columnArrives, COLUMN_DAYS, COLUMN_SPEED } from './refugees.js';
import { bridgeDay, syncBridgesOut, springFlood } from './bridges.js';
import { sagaDay } from './sagas.js';
import { settlersDay, foundedGrowth, foundingHour } from './founding.js';
import { taleDay } from './tales.js';
import { isWayfarer, wayfarerHour, thinkWayfarer, thinkWolves, wolvesWant, wayfarerName, sortOf, SPEED as WAYFARER_SPEED } from './wayfarers.js';
import { mountedLoss, thickWord, sightFactor, spoilFood, spoilText } from './realism.js';
import { BIOMES, CROSSING_TR } from '../world/worldgen.js';
import { ensureWorkshops, depositCargo, caravanProfitMul, logIncome, workshopDay, aiRetoolWorkshop, marketOpen, weeklyMarket } from './economy.js';
import { PathFinder } from './pathfind.js';
import { makeName } from '../data/cultures.js';
import { inheritGenes } from '../gfx/portrait.js';
import { dailyRations, perkEffects, roleHolder, roleSkill, giveSkillXp } from './player.js';

const outlaw = p => p.kind === 'bandit' || p.kind === 'deserter';
const localParty = (p, player) => player && Math.abs(p.x - player.x) < 80 && Math.abs(p.y - player.y) < 80;

// Closest approach during this movement step, including two groups crossing
// between frames (QA-029). _px/_py are overwritten on the very next step.
function sweptHit(p, q) {
  const rx = (p._px ?? p.x) - (q._px ?? q.x), ry = (p._py ?? p.y) - (q._py ?? q.y);
  const vx = p.x - q.x - rx, vy = p.y - q.y - ry, v2 = vx * vx + vy * vy;
  const t = v2 > 1e-8 ? clamp(-(rx * vx + ry * vy) / v2, 0, 1) : 1;
  const dx = rx + vx * t, dy = ry + vy * t;
  return dx * dx + dy * dy <= 1.6 * 1.6;
}

// Preserve the annual odds of family events when spreading rolls over
// 365 days. Newly married players keep the original first-child wait.
const dailyOdds = p => 1 - (1-p)**(84/DAYS_PER_YEAR);
const MARRIAGE = dailyOdds(.004), CONCEPTION = dailyOdds(.08/28);
export class Sim {
  constructor(game) {
    this.g = game; this.pf = new PathFinder(game.world);
    this.rng = game.simRng;
    this.hourAcc = 0; this.aiCursor = 0;
    this.paused = false;
    for (const s of Object.values(game.settlements || {})) if (s.kind !== 'village') ensureFief(s);
    syncBridgesOut(game); // a save remembers which bridges are down; the world learns it here
  }

  // ---------------- time ----------------
  advance(dtHours) {
    const g = this.g;
    if (!Number.isFinite(dtHours) || dtHours < 0) throw RangeError('Invalid duration');
    let remaining = dtHours;
    while (remaining > 1e-10) {
      // Decisions, wages and birthdays belong to the boundary itself.
      const untilHour = Math.floor(g.hour) + 1 - g.hour;
      const step = Math.min(remaining, 0.25, untilHour);
      remaining -= step;
      const parties = this.moveAll(step);
      const before = Math.floor(g.hour);
      g.hour += step;
      if (Math.ceil(g.hour) - g.hour < 1e-10) g.hour = Math.ceil(g.hour);
      if (Math.floor(g.hour) !== before) {
        if (g.hour >= 24) { g.hour -= 24; g.day++; this.daily(); }
        this.hourly();
        if (g.heroes?.[g.player?.heroId]?.alive === false) return null;
      } else this.roadContact(parties);
      // surface interrupts after every step, not only on the hour: when the player reaches a
      // settlement mid-hour its path is empty, the game loop stops advancing time, and an arrival
      // held for the next hour boundary would strand the player at the gate
      if (this.interrupt) { const i = this.interrupt; this.interrupt = null; return i; }
    }
    return null;
  }

  // ---------------- movement ----------------
  partySpeed(p) { return this.speedRows(p).total; }
  mountedBonus(p) { const n = Math.max(1, troopCount(p)); let m = 0; for (const t of p.troops) if (TROOPS[t.id]?.mounted) m += t.count; return 1.6 * (m / n); }
  // Travel speed with its reasons, each step as an added amount so the rows sum to the total.
  speedRows(p, withTerrain = false, travelGrade = null) {
    const g = this.g, rows = [];
    const n = Math.max(1, troopCount(p));
    let mounted = 0; for (const t of p.troops) if (TROOPS[t.id]?.mounted) mounted += t.count;
    let s = 6; rows.push(['Temel', 6]);
    const add = (label, v) => { if (Math.abs(v) > 0.005) rows.push([label, v]); s += v; };
    const mul = (label, f) => add(label, s * (f - 1));
    add('Atlılar', 1.6 * (mounted / n));
    mul('Kalabalık', 1 - 0.1 * Math.log10(n + 0.5 * p.prisoners.reduce((a, t) => a + t.count, 0)));
    if (g.isNight) mul('Gece', 0.75);
    const w = g.weatherAt ? g.weatherAt(p.x, p.y) : 'clear';
    const wf = { rain: 0.92, storm: 0.84, snow: 0.8, fog: 0.94 }[w];
    if (wf) mul({ rain: 'Yağmur', storm: 'Fırtına', snow: 'Kar', fog: 'Sis' }[w], wf);
    if (p.morale > 70) mul('Yüksek moral', 1.05); else if (p.morale < 30) mul('Düşük moral', 0.9);
    const wounded = p.troops.reduce((a, t) => a + t.wounded, 0); if (wounded) mul('Yaralılar', 1 - 0.1 * wounded / n);
    if (p.kind === 'caravan' || p.kind === 'villager') mul('Yük', 0.85);
    if (p.kind === 'refugee') mul('Göç: çoluk çocuk, yaşlı', COLUMN_SPEED);
    if (isWayfarer(p) && WAYFARER_SPEED[sortOf(p)]) mul(p.kind === 'wolves' ? 'Kurt adımı' : 'Yolcular', WAYFARER_SPEED[sortOf(p)]);
    if (p.disorganized > 0) mul('Dağınıklık', 0.6);
    if (p.chief && g.chiefs?.[p.chief]?.temper === 'cunning') mul('Kurnaz reis', 1.12);
    if (p.kind === 'hunter') mul('Ödül avcıları', HUNTER_SPEED);
    if (p.kind === 'player' && g.player.escort) mul('Kervanla birlikte', 0.85);
    if (p.kind === 'player' && g.player.settlers?.n) mul('Göçmen aileler', 0.88);
    if (p.kind === 'player') {
      const scoutSpd = roleSkill(g, 'scout', 'scouting') / 1500;
      const perkSpd = perkEffects(g).partySpeed || 0;
      const totalBonus = (g.player.speedBonus || 0) + scoutSpd + perkSpd;
      if (totalBonus) mul('Beceriler', 1 + totalBonus);
    }
    if (p.kind === 'player' && g.player.inventory) { const of = overloadFactor(cargoWeight(g), carryCapacity(g)); if (of < 1) mul('Aşırı yük', of); }
    const capped = (p.army && this.g.parties[p.army]) || (p.kind === 'player' && (g.player.army || []).length);
    // A campaigning marshal sets a slower pace so the rear can close the gap.
    const column = p.kind === 'lord' && p.armyFormed != null && !p.army;
    const limit = column ? ARMY_SPEED_CAP * 0.8 : ARMY_SPEED_CAP;
    if ((capped || column) && s > limit) add('Ordu düzeni', limit - s);
    if (s < 1) add('En düşük', 1 - s); else if (s > 12) add('En yüksek', 12 - s);
    if (withTerrain) {
      const b = this.pf.biomeAt(p.x, p.y);
      const ml = mountedLoss(b);
      if (ml && mounted && (p.kind === 'player' || p.kind === 'lord')) add(`Atlar ${thickWord(b)} yedekte`, -Math.min(s - 0.5, 1.6 * (mounted / n) * ml));
      const f = Math.max(0.35, this.pf.speedAt(p.x, p.y));
      if (f !== 1) mul(b === 'river' ? `Nehir: ${CROSSING_TR[g.world.crossing(p.x, p.y)].toLowerCase()}` : `Arazi: ${BIOMES[b]?.name || 'arazi'}`, f);
      if (b === 'river' && g.world.crossing(p.x, p.y) !== 'bridge' && springFlood(g,p.x,p.y,w)) mul('Bahar seli', 0.7);
      const sf = travelGrade !== null ? slopeFactor(travelGrade) : p.moving ? (p.slope ?? 1) : 1;
      if (sf < 1) mul((travelGrade ?? p.grade) > 0 ? 'Yokuş' : 'Dik iniş', sf);
    }
    return { rows, total: s, weather: w };
  }
  setDestination(p, x, y, target = null) {
    const player = p.kind === 'player';
    if (player && ['arrive','legend','blocked'].includes(this.interrupt?.type)) this.interrupt = null;
    if (player && p.besieging && !this.g.settlements[p.besieging]?.siege) p.besieging = null;
    p._seaRepath = p._repathAt = -1;
    p.path = this.pf.find(p.x, p.y, x, y, player ? 20000 : 5000, player);
    if (!p.path.length) {
      p.target = null; p.moving = false;
      if (player) this.g.notify(Tt('Oraya giden bir yol bulunamadı.'), 'war');
      return false;
    }
    // Only a valid march leaves camp. A volunteer may leave without
    // lifting the marshal's siege.
    if (player && p.besieging) {
      const site = this.g.settlements[p.besieging];
      if (site?.siege?.by === p.id) this.endSiege(site);
      p.besieging = null;
    }
    p.target = target; p.tx = x; p.ty = y;
    p.inSettlement = null;
    return true;
  }
  // Older saves can carry a partial route or a straight shortcut through sea.
  // Repair once, and never treat an exhausted path as proof of arrival.
  repairRoute(p, x, y) {
    const nowH = this.g.day * 24 + this.g.hour, player = p.kind === 'player';
    if ((p._seaRepath ?? -1) <= nowH && Number.isFinite(x) && Number.isFinite(y)) {
      p._seaRepath = nowH + 2;
      p.path = this.pf.find(p.x,p.y,x,y,player ? 20000 : 800,player);
      if (p.path.length) return;
    }
    p.path = null; p.target = null; p.moving = false;
    if (player) this.interrupt = { type: 'blocked' };
  }
  moveAll(dt) {
    const g = this.g;
    const parties = Object.values(g.parties);
    for (const p of parties) {
      p._px = p.x; p._py = p.y;
      if (p.inSettlement || p.besieging || p.prisonerHold) { p.moving = false; continue; }
      if (p.kind === 'player' && (g._staying || g.player.waiting)) { p.moving = false; continue; }
      // follow moving targets
      if (p.target && p.target.type === 'party') {
        const q = g.parties[p.target.id];
        const nowH = g.day * 24 + g.hour;
        if (!q) { p.target = null; p.path = null; }
        else {
          // Keep the long-distance detour budget, but don't wait for five
          // units of drift once within striking distance of a moving party.
          const close = dist(p.x, p.y, q.x, q.y) < 8;
          const drift = dist(q.x, q.y, p.tx, p.ty);
          if (drift > (close ? 0.4 : 5) || (!p.path?.length && drift > 0.01)) {
            if (this.canSteerDirectly(p, q.x, q.y)) {
              p.tx = q.x; p.ty = q.y; p.path = [[q.x, q.y]];
            } else if ((p._repathAt ?? -1) <= nowH) {
              p._repathAt = nowH + 2;
              if (!this.steerTo(p, q.x, q.y, p.target, p.kind === 'player' ? 20000 : 600) && p.kind === 'player') {
                p.target = null;
                this.interrupt = { type:'blocked' };
              }
            }
          }
        }
      }
      if (!p.path || !p.path.length) { p.moving = false; continue; }
      // the lie of the land: climbing towards the next waypoint slows the march
      { const [wx, wy] = p.path[0]; const gr = this.pf.gradeAt(p.x, p.y, Math.atan2(wy - p.y, wx - p.x)); p.grade = gr; p.slope = slopeFactor(gr); }
      let base = this.partySpeed(p);
      const bNow = this.pf.biomeAt(p.x, p.y);
      if (p.kind === 'player' || p.kind === 'lord') { const ml = mountedLoss(bNow); if (ml) base -= this.mountedBonus(p) * ml; }
      const flood = (bNow === 'river' && g.world.crossing(p.x, p.y) !== 'bridge' && springFlood(g,p.x,p.y)) ? 0.7 : 1;
      let budget = Math.max(0.5, base) * dt * Math.max(0.35, this.pf.speedAt(p.x, p.y)) * p.slope * flood;
      while (budget > 0 && p.path.length) {
        const [wx, wy] = p.path[0];
        const d = dist(p.x, p.y, wx, wy);
        if (d < 0.001) { p.path.shift(); continue; }
        const m = Math.min(budget, d);
        const nx = p.x + (wx - p.x) / d * m, ny = p.y + (wy - p.y) / d * m;
        // prevent stepping into deep impassable sea if a stale waypoint crossed a bay (QA-025)
        const blocked = p.kind === 'player' ? !this.pf.landLine(p.x,p.y,nx,ny) : this.pf.speedAt(nx, ny) <= 0;
        if (blocked && (p.kind === 'player' ? !this.pf.returningToShore(p.x,p.y,wx,wy) : this.pf.speedAt(p.x,p.y) > 0)) {
          this.repairRoute(p,p.tx ?? wx,p.ty ?? wy);
          break;
        }
        p.heading = Math.atan2(wy - p.y, wx - p.x);
        p.x = nx; p.y = ny; budget -= m;
        if (m >= d - 1e-6) p.path.shift();
      }
      if (p.kind === 'player' && (p.x !== p._px || p.y !== p._py)) {
        g.player.marchHours = (g.player.marchHours || 0) + dt;
        giveSkillXp(g, 'riding', dt * 0.6);
        if (g.player.marchHours >= 1) {
          g.player.marchHours -= 1;
          const scout = roleHolder(g, 'scout');
          if (scout) giveSkillXp(g, 'scouting', .5, scout.id);
          for (const id of g.player.companions || []) {
            const c = g.heroes[id];
            if (present(g,c) && c.hp > 20) giveSkillXp(g, c.equip?.horse?'riding':'athletics', .3, id);
          }
        }
      }
      p.moving = true;
      if (!p.path || !p.path.length) { p.moving = false; this.arrived(p); }
    }
    if (g.player?.enlisted) { const d = enlistedStep(g); if (d) g.notify(Tt('{p1} bölüğü dağıldı; sancağın altından çözüldün. {p2} gün hizmet ettin.', { p1: d.lord || 'Beyin', p2: d.days }), 'war'); }
    return parties;
  }
  arrived(p) {
    const g = this.g;
    const t = p.target;
    if (!t) return;
    // Bounded searches can end on a partial path, short of the actual target.
    if (t.type === 'party' && p.kind === 'player') {
      const q = g.parties[t.id];
      if (!q || dist(p.x,p.y,q.x,q.y) < 1.8) return;
      if (dist(p.tx,p.ty,q.x,q.y) > 0.5 && this.steerTo(p,q.x,q.y,t,8000)) return;
      p.target = null;
      this.interrupt = { type:'blocked' };
      return;
    }
    if (t.type === 'settlement') {
      const s = g.settlements[t.id];
      if (!s || dist(p.x,p.y,s.x,s.y) >= 1.6 || !this.pf.landLine(p.x,p.y,s.x,s.y)) {
        // Resume only an explicit march order. A bare or stale target id
        // must not launch an unsolicited journey on a player's behalf.
        if (p.kind === 'player' && s && dist(p.tx,p.ty,s.x,s.y) < .02) { this.repairRoute(p,s.x,s.y); return; }
        p.target = null;
        if (p.kind === 'player') this.interrupt = { type:'blocked' };
        return;
      }
      if (p.kind === 'player') { this.interrupt = { type: 'arrive', settlement: s.id }; return; }
      this.aiArriveSettlement(p, s);
    }
    if (p.kind === 'player' && (t.type === 'legend' || t.type === 'point')) {
      if (!(dist(p.x,p.y,p.tx,p.ty) <= (t.type === 'legend' ? 4 : .02)) || !this.pf.landLine(p.x,p.y,p.tx,p.ty)) {
        this.repairRoute(p,p.tx,p.ty);
        return;
      }
      p.target = null;
      if (t.type === 'legend') this.interrupt = { type: 'legend', id: t.id };
    }
  }

  // ---------------- hourly ----------------
  hourly() {
    const g = this.g;
    const parties = Object.values(g.parties);
    this.buildGrid();
    // Distant parties get one planning slot per three hours. Grouping by the
    // last character and re-rolling every hour could starve some parties
    // while all newly activated idle lords planned paths on the same frame.
    const watch = Math.floor(g.hour) % 3, player = g.parties[g.player?.partyId];
    for (const p of parties) {
      if (p.kind === 'player') continue;
      if (!this.isActive(p)) continue;
      const due = localParty(p, player)
        ? !p.mode || p.mode === 'idle' || (hash(p.id.length, g.hour | 0, g.day) + p.id.charCodeAt(p.id.length - 1)) % 3 === 0
        : hashStr(p.id) % 3 === watch;
      if (due) this.think(p);
      else if (outlaw(p)) {
        // A mounted column can cross the entire night watch radius between
        // two normal decisions. Only nearby sentries need the extra scan.
        if (player && (p.target?.id === player.id || (Math.abs(p.x-player.x) < 25 && Math.abs(p.y-player.y) < 25))) this.thinkBandit(p, true);
      }
      if (p.disorganized > 0) p.disorganized--;
    }
    this.encounters(parties);
    wayfarerHour(this);
    this.scoutHideouts();
    this.bridgeToll();
    this.sieges();
    this.raids();
    // food
    for (const p of parties) if ((p.kind === 'lord' && this.isActive(p)) || (p.kind === 'player' && !g.player?.enlisted)) this.eat(p, 1 / 24); // far lords are frozen: they neither think nor eat
    // the walls of a village you are founding go up only while you camp at the stakes
    if (g.player?.founding && !this.interrupt) { const v = foundingHour(g, this); if (v) { g.player.waiting = false; this.interrupt = { type: 'founded', settlement: v.id }; } }
    g.emit('hour');
  }
  // crossing a bridge beside a town or castle costs a few coins, once per bridge, unless it is yours or the realm is at war with you
  bridgeToll() {
    const g = this.g, pp = g.parties[g.player?.partyId]; if (!pp || pp.inSettlement) return;
    if (this.pf.biomeAt(pp.x, pp.y) !== 'river' || g.world.crossing(pp.x, pp.y) !== 'bridge') { if (this.pf.biomeAt(pp.x, pp.y) !== 'river') g.player.lastBridge = null; return; }
    const s = g.settlementsNear(pp.x, pp.y, 120, ['town', 'castle']).sort((a, b) => Math.hypot(a.x - pp.x, a.y - pp.y) - Math.hypot(b.x - pp.x, b.y - pp.y))[0];
    if (!s || g.player.lastBridge === s.id) return;
    g.player.lastBridge = s.id;
    if (s.owner === g.player.clan) return;
    if (s.bridgePatron && s.bridgePatron === g.player.clan) { g.notify(Tt('{p1} köprüsünün bekçisi seni tanıdı, şapkasını çıkarıp bariyeri kaldırdı: bu köprüyü sen yaptırdın.', { p1: s.name }), 'info', { type: 'settlement', id: s.id }); return; }
    const k = g.kingdomOfSettlement(s), pk = g.playerKingdomId();
    if (k && hasPact(g,k.id,'passage')) return;
    if (k && pk && g.atWar(pk, k.id)) { g.notify(Tt('{p1} köprüsündeki bekçiler sancağını görünce kaçtı.', { p1: s.name }), 'info'); return; }
    const toll = 2 + Math.ceil(troopCount(pp) / 8);
    if (g.player.gold >= toll) { g.player.gold -= toll; g.notify(Tt('{p1} köprüsünden geçtin: {p2} altın köprü parası.', { p1: s.name, p2: toll }), 'info', { type: 'settlement', id: s.id }); }
    else g.notify(Tt('{p1} köprüsünün bekçisi kesene bakıp seni parasız geçirdi.', { p1: s.name }), 'info');
  }
  // The player stumbles on hidden bandit lairs that come within a few sight ranges.
  scoutHideouts() {
    const g = this.g, pp = g.parties[g.player?.partyId]; if (!pp || !g.player.known) return;
    const r = this.sight(pp) * 2.6;
    for (const s of g.settlementsNear(pp.x, pp.y, r, ['hideout'])) {
      if (s.cleared || g.player.known[s.id]) continue;
      g.player.known[s.id] = true;
      g.notify(Tt('İzcilerin {p1} buldu: dumanı ağaçların arasından yükseliyor.', { p1: s.name }), 'war', { type: 'settlement', id: s.id });
    }
  }
  // fresh food rots a little in the heat; a word now and then, not every day
  spoilDay() {
    const g = this.g, pp = g.parties[g.player.partyId]; if (!pp) return;
    const lost = spoilFood(g, this.pf.biomeAt(pp.x, pp.y), () => this.rng.next());
    const total = lost.reduce((a, l) => a + l[1], 0);
    g.player.spoiledSince = (g.player.spoiledSince || 0) + total;
    if (g.player.spoiledSince >= 3 && g.day - (g.player.spoilNoteDay ?? -99) >= 4) {
      const salty = (g.player.inventory.goods.salt || 0) > 0;
      const hint = !salty && lost.some(l => l[0] === 'fish' || l[0] === 'meat') ? ' Yanında tuz olsa balık ve et daha uzun dayanır.' : '';
      g.notify(Tt('Sıcakta erzakın bir kısmı bozuldu{p1}.{p2}', { p1: total ? ': ' + spoilText(lost) : '', p2: hint }), 'info');
      g.player.spoilNoteDay = g.day; g.player.spoiledSince = 0;
    }
  }
  isActive(p) {
    const pp = this.g.parties[this.g.player.partyId];
    if (!pp) return true;
    return Math.abs(p.x - pp.x) < 1800 && Math.abs(p.y - pp.y) < 1800;
  }

  eat(p, days) {
    const need = p.kind === 'player' ? dailyRations(this.g, p) * days :
      (troopCount(p) + p.prisoners.reduce((a, t) => a + t.count, 0) * 0.5) * 0.05 * days;
    if (p.kind === 'player') {
      const inv = this.g.player.inventory;
      let left = need;
      const foods = FOOD_IDS.filter(f => (inv.goods[f] || 0) > 0);
      if (!foods.length) { p.starving = true; return; }
      p.starving = false;
      p.foodAcc = (p.foodAcc || 0) + left;
      while (p.foodAcc >= 1) {
        const f = foods.filter(f => (inv.goods[f] || 0) > 0);
        if (!f.length) { p.starving = true; break; }
        const pick = f[Math.floor(this.rng.next() * f.length)];
        inv.goods[pick]--; if (!inv.goods[pick]) delete inv.goods[pick];
        p.foodAcc -= GOODS[pick].foodValue || 1;
      }
    } else {
      p.food -= need;
      if (p.food < 0) { p.food = 0; p.starving = true; } else p.starving = false;
    }
  }

  // ---------------- AI ----------------
  think(p) {
    const g = this.g;
    if (p.kind === 'bandit' || p.kind === 'deserter') return this.thinkBandit(p);
    if (p.kind === 'caravan') return this.thinkCaravan(p);
    if (p.kind === 'villager') return this.thinkVillager(p);
    if (p.kind === 'lord') return this.thinkLord(p);
    if (p.kind === 'hunter') return this.thinkHunter(p);
    if (p.kind === 'refugee') return this.thinkRefugee(p);
    if (p.kind === 'wayfarer') return thinkWayfarer(this, p);
    if (p.kind === 'wolves') return thinkWolves(this, p);
  }
  buildGrid() {
    const G = new Map(), C = 16;
    for (const q of Object.values(this.g.parties)) { const k = (Math.floor(q.x / C) * 73856093) ^ (Math.floor(q.y / C) * 19349663); let a = G.get(k); if (!a) G.set(k, a = []); a.push(q); }
    this.grid = G; this.gridC = C;
  }
  nearbyParties(p, r) {
    const out = [];
    if (!this.grid) this.buildGrid();
    const C = this.gridC, i0 = Math.floor((p.x - r) / C), i1 = Math.floor((p.x + r) / C), j0 = Math.floor((p.y - r) / C), j1 = Math.floor((p.y + r) / C);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const a = this.grid.get((i * 73856093) ^ (j * 19349663)); if (!a) continue;
      for (const q of a) if (q !== p && this.g.parties[q.id] && Math.abs(q.x - p.x) < r && Math.abs(q.y - p.y) < r) out.push(q);
    }
    return out;
  }
  sight(p) {
    const isP = p.kind === 'player';
    const scoutBonus = isP ? (roleSkill(this.g, 'scout', 'scouting') / 500 + Math.max(0, perkEffects(this.g).viewRange || 0)) : 0;
    const base = (this.g.isNight ? 7 : 12) * (isP ? 1 + (this.g.player.sightBonus || 0) + scoutBonus : 1);
    if (outlaw(p)) return base * 1.5 * sightFactor(this.g, this.pf.biomeAt(p.x, p.y), this.g.weatherAt?.(p.x, p.y) || 'clear');
    if (!isP) return base;
    return base * (this.g.isNight && hasDog(this.g) ? 1 + DOG_SIGHT : 1) * sightFactor(this.g, this.pf.biomeAt(p.x, p.y), this.g.weatherAt ? this.g.weatherAt(p.x, p.y) : 'clear');
  }

  // Land-safe steering for AI chase/follow/flee (QA-025): direct line when dry, bounded A* detour when blocked by water.
  canSteerDirectly(p, x, y) {
    return this.pf.clearLine(p.x, p.y, x, y) && (p.kind !== 'player' || this.pf.landLine(p.x, p.y, x, y));
  }
  steerTo(p, x, y, target = null, maxIter = 700) {
    p.target = target; p.tx = x; p.ty = y;
    if (this.canSteerDirectly(p, x, y)) { p.path = [[x, y]]; return true; }
    const path = this.pf.find(p.x, p.y, x, y, maxIter, p.kind === 'player');
    if (path && path.length) { p.path = path; return true; }
    p.path = null;
    return false;
  }
  fleeVector(p, ang, range = 25) {
    const offs = [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, 2.0, -2.0, Math.PI];
    for (const d of offs) {
      const a = ang + d;
      const fx = p.x + Math.cos(a) * range, fy = p.y + Math.sin(a) * range;
      if (this.pf.speedAt(fx, fy) > 0 && this.pf.clearLine(p.x, p.y, fx, fy)) return [fx, fy];
    }
    return null;
  }

  // returns true if fleeing
  dangerCheck(p, reach = this.sight(p)) {
    const my = partyPower(p, this.g);
    let threat = null, tp = 0;
    for (const q of this.nearbyParties(p, reach)) {
      if (!this.g.hostile(p, q) || q.inSettlement || q.prisonerHold || q.hidden || dist(p.x,p.y,q.x,q.y) > reach) continue;
      const army = this.g.parties[q.army];
      const leader = army && (army.kind === 'player' || this.inFormation(army, q)) ? army : q;
      const qp = this.armyPower(leader);
      if (qp > my * 1.25 && qp > tp) { tp = qp; threat = q; }
    }
    if (threat) {
      const ang = Math.atan2(p.y - threat.y, p.x - threat.x);
      const pt = this.fleeVector(p, ang, 25);
      if (pt) { p.path = [pt]; p.tx = pt[0]; p.ty = pt[1]; p.target = null; p.mode = 'flee'; return true; }
    }
    return false;
  }
  chaseCheck(p, filter, reach = this.sight(p)) {
    const my = partyPower(p, this.g);
    const quarry = p.mode === 'chase' && p.target?.type === 'party' ? p.target.id : null;
    let best = null, bs = 0;
    for (const q of this.nearbyParties(p, reach * (quarry ? 1.25 : 1))) {
      if (!this.g.hostile(p, q) || q.inSettlement || q.prisonerHold || q.hidden || (filter && !filter(q))) continue;
      const d = dist(p.x,p.y,q.x,q.y), tracking = q.id === quarry;
      if (d > reach * (tracking ? 1.25 : 1)) continue;
      const qp = partyPower(q, this.g);
      if (q.kind === 'player' ? !this.wantsAttack(p, q) : qp >= my * 0.9) continue;
      const sc = (qp + 20) * (tracking ? 1.3 : 1) / (1 + d);
      if (sc > bs) { bs = sc; best = q; }
    }
    if (best && this.steerTo(p, best.x, best.y, { type: 'party', id: best.id })) { p.mode = 'chase'; return true; }
    // Finish the route to the last known position without following a target
    // through fog, a town gate or across the entire map.
    if (quarry || best) { p.target = null; p.mode = 'roam'; }
    return false;
  }

  // A camp at night means a fire, and a fire is seen from far off. Trees hide it somewhat.
  campfireReach() {
    const g = this.g, pp = g.parties[g.player?.partyId];
    if (!pp || !g.isNight || !g.player.waiting || pp.inSettlement || g.player.enlisted) return 0;
    const b = this.pf.biomeAt(pp.x, pp.y);
    return 7 * (b === 'forest' || b === 'taiga' ? 1.5 : 2.6);
  }
  thinkBandit(p, scanOnly = false) {
    const reach = this.sight(p);
    if (this.dangerCheck(p, reach)) return;
    const fire = this.campfireReach();
    if (fire) {
      const pp = this.g.parties[this.g.player.partyId];
      if (dist(p.x, p.y, pp.x, pp.y) < fire && this.g.hostile(p, pp) && this.wantsAttack(p, pp)) {
        if (this.steerTo(p, pp.x, pp.y, { type: 'party', id: pp.id })) {
          p.mode = 'chase';
          if (!this.g.player.fireSeenDay || this.g.player.fireSeenDay !== this.g.day) { this.g.player.fireSeenDay = this.g.day; this.g.notify('Karanlıkta kamp ateşinizi gören biri yaklaşıyor.', 'war'); }
          return;
        }
      }
    }
    if (this.chaseCheck(p, q => q.kind !== 'lord' || troopCount(q) < troopCount(p), reach)) return;
    if (scanOnly) return;
    if (!p.path || !p.path.length || this.rng.chance(0.15)) {
      const home = this.g.settlements[p.home];
      const cx = home ? home.x : p.haunt ? p.haunt.x : p.x, cy = home ? home.y : p.haunt ? p.haunt.y : p.y;
      for (let t = 0; t < 5; t++) {
        const a = this.rng.float(0, Math.PI * 2), r = this.rng.float(8, 70);
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        if (this.pf.speedAt(x, y) > 0) { this.setDestination(p, x, y, null); p.mode = 'roam'; break; }
      }
    }
  }
  // riders with a price to collect: they ride to where you are, close in when they can take you, keep their
  // distance when they cannot, and go home the day the price is paid or forgotten
  thinkHunter(p) {
    const g = this.g, pp = g.parties[g.player.partyId];
    if (!bountyOf(g, p.kingdom) || !pp || g.day - p.created > 40) { g.removeParty(p); return; }
    if (pp.inSettlement) { if (!p.path || !p.path.length) this.setDestination(p, pp.x + this.rng.float(-30, 30), pp.y + this.rng.float(-30, 30), null); p.mode = 'roam'; return; }
    const strong = partyPower(p, g) > partyPower(pp, g) * difficultyOf(g).boldness;
    if (strong && this.steerTo(p, pp.x, pp.y, { type: 'party', id: pp.id })) { p.mode = 'chase'; return; }
    p.target = null;
    const a = Math.atan2(p.y - pp.y, p.x - pp.x), r = 14;
    this.setDestination(p, pp.x + Math.cos(a) * r, pp.y + Math.sin(a) * r, null); p.mode = 'roam';
  }
  bountyNews() {
    const g = this.g, pp = g.parties[g.player.partyId]; if (!pp) return;
    const near = kid => Object.values(g.settlements).some(s => (s.kind === 'town' || s.kind === 'castle') && g.kingdomOfSettlement(s)?.id === kid && Math.abs(s.x - pp.x) < 500 && Math.abs(s.y - pp.y) < 500);
    const b = hunterDue(g, this.rng, near); if (!b) return;
    for (let t = 0; t < 6; t++) {
      const a = this.rng.float(0, Math.PI * 2), r = this.rng.float(90, 160), x = pp.x + Math.cos(a) * r, y = pp.y + Math.sin(a) * r;
      if (this.pf.speedAt(x, y) > 0) { makeHunters(g, b, x, y, this.rng); g.notify(Tt('{p1} başına {p2} altın ödül koydu. Atlı ödül avcıları izini sürüyor; ödülü diyarın bir şehrinde ödeyip kurtulabilirsin.', { p1: b.k.name, p2: b.gold }), 'war', null, true); return; }
    }
  }
  thinkCaravan(p) {
    if (this.dangerCheck(p)) return;
    if (p.route && routeCaravan(this.g,this,p)) return;
    if (p.target && p.target.type === 'settlement' && p.path && p.path.length) return;
    // pick a trade destination town (2..5 nearest towns, not at war with home)
    const home = this.g.settlements[p.home];
    const towns = this.g.settlementsNear(p.x, p.y, 520, ['town']).filter(s => s.id !== p.lastTown && !this.g.atWar(this.g.kingdomOfSettlement(s)?.id, this.g.partyKingdomId(p)));
    if (!towns.length) return;
    const dest = this.rng.pick(towns.sort((a, b) => dist(a.x, a.y, p.x, p.y) - dist(b.x, b.y, p.x, p.y)).slice(0, 5));
    this.setDestination(p, dest.x, dest.y, { type: 'settlement', id: dest.id }); p.mode = 'trade';
  }
  thinkRefugee(p) {
    const g = this.g;
    if (g.day - (p.left || 0) > COLUMN_DAYS) { g.removeParty(p); return; } // scattered along the way
    if (this.dangerCheck(p)) return;
    if (p.path && p.path.length) return;
    const s = g.settlements[p.dest]; if (!s) { g.removeParty(p); return; }
    this.setDestination(p, s.x, s.y, { type: 'settlement', id: s.id }); p.mode = 'refugee';
  }
  thinkVillager(p) {
    if (this.dangerCheck(p)) return;
    if (p.target && p.path && p.path.length) return;
    const v = this.g.settlements[p.home];
    if (!v) { this.g.removeParty(p); return; }
    if (p.mode === 'return') { this.setDestination(p, v.x, v.y, { type: 'settlement', id: v.id }); return; }
    // A castle can own a village, but only a town can buy the load.
    const t = this.marketTownFor(v);
    if (marketOpen(t)) { this.setDestination(p, t.x, t.y, { type: 'settlement', id: t.id }); p.mode = 'deliver'; }
  }
  thinkLord(p) {
    const g = this.g;
    const h = g.heroes[p.leader];
    if (!h || !h.alive) { this.disband(p); return; }
    const k = g.kingdoms[p.kingdom];
    if (p.army && g.parties[p.army]) { // follow army leader
      const a = g.parties[p.army];
      // a hungry lord does not starve for the marshal: outside a siege he rides off for bread
      if (!a.besieging && (p.starving || p.food < troopCount(p) * 0.05)) { p.army = null; p.mode = 'idle'; }
    }
    if (p.army && g.parties[p.army]) {
      const a = g.parties[p.army];
      this.followArmy(p, a);
      return;
    } else p.army = null;
    if (p.besieging) return; // siege logic handles
    if (p.mode === 'flee' && p.path && p.path.length) return;
    if (this.dangerCheck(p)) return;
    const n = healthyCount(p);
    const limit = this.partyLimit(p);
    // replenish
    if ((n < limit * 0.45 || p.food < troopCount(p) * 0.05 * 2) && p.mode !== 'replenish') {
      const s = this.friendlyTownNear(p);
      if (s) { this.setDestination(p, s.x, s.y, { type: 'settlement', id: s.id }); p.mode = 'replenish'; return; }
    }
    if (p.mode === 'replenish' && p.path && p.path.length) return;
    // war: marshal leads army
    const wars = k ? k.wars : [];
    if (wars.length && k.marshal === p.leader && n > 60) { if (this.marshalThink(p, k)) return; }
    // raid enemy villages occasionally
    if (wars.length && this.rng.chance(0.08) && (h.traits.mercy || 0) <= 0) {
      const vs = g.settlementsNear(p.x, p.y, 160, ['village']).filter(v => g.atWar(p.kingdom, g.kingdomOfSettlement(v)?.id) && g.day > v.raidedUntil);
      if (vs.length) { const v = vs[0]; this.setDestination(p, v.x, v.y, { type: 'raid', id: v.id }); p.mode = 'raid'; return; }
    }
    if (this.chaseCheck(p)) return;
    // patrol around own fiefs
    if (!p.path || !p.path.length || this.rng.chance(0.08)) {
      const clan = g.clans[p.clan];
      const fiefs = (clan?.fiefs || []).map(id => g.settlements[id]).filter(Boolean);
      const target = fiefs.length ? this.rng.pick(fiefs) : this.friendlyTownNear(p);
      if (target) {
        const a = this.rng.float(0, 6.28), r = this.rng.float(5, 30);
        const x = target.x + Math.cos(a) * r, y = target.y + Math.sin(a) * r;
        if (this.pf.speedAt(x, y) > 0) { this.setDestination(p, x, y, null); p.mode = 'patrol'; }
      }
    }
  }
  partyLimit(p) {
    const c = this.g.clans[p.clan];
    const h = this.g.heroes[p.leader];
    let l = 20 + 15 * (c ? c.tier : 1) + Math.floor((h?.skills?.leadership || 0) * 0.1);
    if (c && this.g.kingdoms[c.kingdom]?.ruler === c.id && c.leader === p.leader) l += 60;
    if (p.kind === 'player') l += this.g.player.partySizeBonus || 0;
    return l;
  }
  friendlyTownNear(p) {
    let best = null, bd = Infinity;
    for (const s of this.g.settlementsNear(p.x, p.y, 400, ['town', 'castle'])) {
      const k = this.g.kingdomOfSettlement(s); if (!k || k.id !== p.kingdom || s.siege) continue;
      const d = dist(s.x, s.y, p.x, p.y); if (d < bd) { bd = d; best = s; }
    }
    return best;
  }
  // A summons is a marching order, not proof of arrival. The last four
  // units must be on the same shore, even on a restored partial route.
  inFormation(leader, q) {
    return !q.inSettlement && !q.prisonerHold && !q.hidden &&
      dist(q.x,q.y,leader.x,leader.y) <= 4 && this.pf.landLine(q.x,q.y,leader.x,leader.y);
  }
  readyFollower(p, q, marching = false) {
    return q.army === p.id && q.kind === 'lord' && q.kingdom === p.kingdom &&
      !q.inSettlement && !q.prisonerHold && !q.hidden && healthyCount(q) > 0 && !this.g.heroes[q.leader]?.prisonerOf &&
      (marching ? dist(p.x,p.y,q.x,q.y) < 160 : this.inFormation(p,q));
  }
  followArmy(q, leader) {
    if (this.inFormation(leader, q)) {
      q.besieging = leader.besieging || null;
      q.path = null; q.target = null; q.moving = false;
      return;
    }
    q.besieging = null;
    if (q.inSettlement || q.prisonerHold) return;
    // moveAll already corrects a moving destination. Do not restart the
    // same detour every watch, especially while the camp is stationary.
    if (q.target?.type === 'party' && q.target.id === leader.id && q.path?.length) return;
    this.steerTo(q, leader.x, leader.y, {type: 'party', id: leader.id});
  }
  marshalThink(p, k) {
    const g = this.g;
    // gather army: nearby friendly lords
    const followers = Object.values(g.parties).filter(q => q.kind === 'lord' && q !== p && q.kingdom === k.id && !q.army && !q.besieging && !q.inSettlement && !q.prisonerHold && dist(q.x, q.y, p.x, p.y) < 160 && healthyCount(q) > 20 && q.food >= troopCount(q) * 0.05 * 3);
    for (const q of followers.slice(0, 5)) { q.army = p.id; q.mode = 'army'; q.target = null; q.path = null; q.raidHours = 0; }
    if (p.armyFormed == null) { p.armyFormed = g.day; g.chronicle(Tt('{p1}, {p2} için ordu topluyor.', { p1: g.heroes[p.leader].name, p2: k.name })); }
    const claims=new Set();
    for(const id of k.clans){
      const h=g.heroes[g.clans[id]?.leader], a=h?.wish;
      if(h?.alive && a?.kind==='return' && !a.done && g.day-a.start<42)claims.add(a.site);
    }
    // pick target: nearest enemy castle/town
    let best = null, bs = -Infinity;
    // Plan with the marching column. The order to invest the town still
    // requires the men to be present, not just expected on the next watch.
    const army = this.armyPower(p, true);
    const edge = 1.05; // garrisonPower already prices walls and stationed banners
    for (const s of g.settlementsNear(p.x, p.y, 420, ['castle', 'town'])) {
      if (s.siege) continue;
      const sk = g.kingdomOfSettlement(s); if (!sk || !k.wars.includes(sk.id)) continue;
      const def = this.garrisonPower(s);
      const order = g.player?.expedition;
      const priority = (order?.realm === k.id && order.target === s.id ? 12 + order.supplies * 3 : 0) + (claims.has(s.id) ? 16 : 0);
      const score = army / (def + 1) * 50 - dist(s.x, s.y, p.x, p.y) * 0.2 + (s.kind === 'town' ? 15 : 0) + priority;
      if (army > def * edge && score > bs) { bs = score; best = s; }
    }
    if (best) {
      if (dist(p.x, p.y, best.x, best.y) < 3 && this.pf.landLine(p.x,p.y,best.x,best.y)) {
        if (this.armyPower(p) > this.garrisonPower(best) * edge) {
          p.musterUntil = null; this.startSiege(p, best); return true;
        }
        const now = g.day * 24 + g.hour;
        if (p.musterUntil == null) p.musterUntil = now + 18;
        if (now >= p.musterUntil) return false;
        p.path = null; p.target = null; p.mode = 'muster';
        return true;
      }
      p.musterUntil = null;
      this.setDestination(p, best.x, best.y, { type: 'siege', id: best.id }); p.mode = 'siege'; return true;
    }
    return false;
  }
  armyPower(p, marching = false) {
    if (p.kind === 'player') return this.g.player.army?.length ? armyTotals(this.g,fieldArmy(this.g)).power : partyPower(p, this.g);
    let v = partyPower(p, this.g);
    for (const q of Object.values(this.g.parties)) if (this.readyFollower(p,q,marching)) v += partyPower(q, this.g);
    return v;
  }
  stationedLords(s) {
    const g = this.g, realm = g.kingdomOfSettlement(s)?.id;
    return Object.values(g.parties).filter(q => q.inSettlement === s.id && q.kind === 'lord' &&
      q.kingdom === realm && !q.prisonerHold && !g.heroes[q.leader]?.prisonerOf && healthyCount(q) > 0);
  }
  garrisonPower(s) {
    let v = 0; for (const t of s.garrison) { const tr = TROOPS[t.id]; if (tr) v += (t.count - t.wounded) * Math.pow(2 + tr.tier, 1.5); }
    v += (s.militia || 0) * 6; v *= 1 + 0.5 * (s.wallLevel || 1);
    for (const q of this.stationedLords(s)) v += partyPower(q, this.g) * 1.5;
    return v;
  }
  aiArriveSettlement(p, s) {
    const g = this.g;
    if (p.kind === 'refugee') { columnArrives(g, p, s); return; }
    if (isWayfarer(p)) { g.removeParty(p); return; } // through the gate and out of the story
    if (p.kind === 'caravan') {
      if (plagued(s) && s.plague.quarantine) { p.target = null; p.path = null; p.mode = 'idle'; return; } // turned away at a shut gate
      if (p.route && tradeStop(g,this,p,s)) return;
      // trade: sell cargo, buy cheap goods
      const earn = depositCargo(this, s, p.cargo) * .9;
      p.cargo = {};
      const cheap = GOOD_IDS.map(gid => [gid, this.price(s, gid) / GOODS[gid].basePrice]).sort((a, b) => a[1] - b[1]).slice(0, 3);
      for (const [gid] of cheap) { const n = Math.min(Math.floor((s.market[gid] || 0) * 0.3), 25); if (n > 0) { s.market[gid] -= n; p.cargo[gid] = (p.cargo[gid] || 0) + n; } }
      p.lastTown = s.id; p.target = null; p.path = null;
      if (p.owner === 'player') { const profit = Math.round((earn * 0.12 + 20) * caravanProfitMul(g, p)); g.player.gold += profit; g.player.caravanIncome = (g.player.caravanIncome || 0) + profit; p.earned = (p.earned || 0) + profit; p.lastStop = { town: s.id, day: g.day, n: profit }; logIncome(g, 'cvLog', profit); }
      else { const c = g.clans[g.settlements[p.home] ? g.settlements[p.home].owner : null]; if (c) c.gold += Math.round(earn * 0.05); }
      s.prosperity = (s.prosperity || 0) + 2;
      return;
    }
    if (p.kind === 'villager') {
      if (p.mode === 'deliver') {
        // The gate could have closed on the road. Keep the cargo for the
        // next watch, also repairing old orders that led to a castle.
        if (!marketOpen(s)) { p.target = null; p.path = null; return; }
        for (const [gid, n] of Object.entries(p.cargo)) s.market[gid] = (s.market[gid] || 0) + n;
        p.cargo = {}; p.mode = 'return'; p.target = null; p.path = null;
      } else { g.removeParty(p); }
      return;
    }
    if (p.kind === 'lord') {
      if (p.target?.type === 'raid' || p.target?.type === 'siege') return;
      // replenish: recruit + buy food, stay a few hours
      p.inSettlement = s.id; p.leaveAt = g.day * 24 + g.hour + this.rng.int(6, 20);
      lordBuysFood(g, p, 12); // bread before new mouths
      this.lordRecruit(p, s);
      p.mode = 'resting'; p.target = null; p.path = null;
    }
  }
  lordRecruit(p, s) {
    const g = this.g;
    const limit = this.partyLimit(p);
    const clan = g.clans[p.clan];
    const places = [s, ...(s.villages || []).map(v => g.settlements[v])].filter(Boolean);
    // a lord, like you, hires only men his clan can pay for a while: ten days of wages stay in the purse
    const reserve = () => 10 * p.troops.reduce((a, t) => a + t.count * (TROOPS[t.id]?.wage || 1), 0);
    for (const pl of places) for (const n of pl.notables) for (let i = 0; i < n.slots.length; i++) {
      if (troopCount(p) >= limit) return;
      const id = n.slots[i]; if (!id) continue;
      const cost = recruitCost(id);
      if (clan && clan.gold < cost + reserve() + 10 * (TROOPS[id]?.wage || 1)) return;
      addTroops(p, id, 1); n.slots[i] = null; if (clan) clan.gold -= cost;
    }
    // garrison top-up: if party still small, draw some from wealthy clan gold as mercenaries-lite
    if (troopCount(p) < limit * 0.5 && clan && clan.gold > 2000 + reserve()) {
      const tree = troopTree(s.culture);
      g.addRandomTroops(p, tree, Math.round(limit * 0.25), this.rng, 1.6); clan.gold -= 800;
    }
  }

  // ---------------- encounters ----------------
  roadContact(parties) {
    const g = this.g, p = g.parties[g.player?.partyId];
    if (!p || p.inSettlement || p.prisonerHold || g.player.enlisted || this.interrupt || g.player.safeUntil > g.day * 24 + g.hour) return;
    for (const q of parties) {
      // Reject distant parties cheaply. A step is capped at a quarter hour.
      if (Math.abs(q.x - p.x) > 12 || Math.abs(q.y - p.y) > 12 || q === p || q.inSettlement || q.prisonerHold || q.hidden) continue;
      if (!g.parties[q.id] || !sweptHit(p, q) || !g.hostile(p, q) || !this.wantsAttack(q, p)) continue;
      this.interrupt = { type: 'encounter', party: q.id, forced: true };
      return;
    }
  }
  encounters(parties) {
    const g = this.g;
    this.roadContact(parties);
    const engaged = this.interrupt?.type === 'encounter' ? this.interrupt.party : null;
    const grid = new Map(); const C = 10;
    const put = (p, x, y) => {
      const k = Math.floor(x / C) + ',' + Math.floor(y / C);
      let arr = grid.get(k); if (!arr) grid.set(k, arr = []);
      if (!arr.includes(p)) arr.push(p);
    };
    for (const p of parties) {
      if (p.kind === 'player' || p.id === engaged || p.inSettlement || p.prisonerHold) continue;
      put(p, p.x, p.y);
      if (p._px != null && p._py != null) put(p, p._px, p._py);
    }
    const done = new Set();
    for (const p of parties) {
      if (p.kind === 'player' || p.id === engaged || done.has(p.id) || p.inSettlement || p.prisonerHold || !g.parties[p.id]) continue;
      const ci = Math.floor(p.x / C), cj = Math.floor(p.y / C);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        for (const q of grid.get((ci + i) + ',' + (cj + j)) || []) {
          if (q === p || done.has(q.id) || !g.parties[q.id] || !g.parties[p.id]) continue;
          if (!sweptHit(p, q)) continue;
          if (!g.hostile(p, q)) continue;
          // someone must want the fight
          const aggressor = this.wantsAttack(p, q) ? p : this.wantsAttack(q, p) ? q : null;
          if (!aggressor) continue;
          const defender = aggressor === p ? q : p;
          this.aiBattle(aggressor, defender);
          done.add(p.id); done.add(q.id);
        }
      }
    }
  }
  wantsAttack(a, b) {
    if (a.kind === 'villager' || a.kind === 'caravan' || a.kind === 'refugee') return false;
    if (a.kind === 'wayfarer') return false;
    if (a.kind === 'player' && b.kind === 'wolves') return false; // you meet a pack by clicking it, not by bumping into it
    if (a.kind === 'wolves') return b.kind === 'player' && wolvesWant(this.g, a, b);
    if (b.kind !== 'player' && a.target?.type === 'party' && a.target.id === b.id) return true;
    const pa = partyPower(a, this.g), pb = b.kind === 'player' ? this.armyPower(b) : partyPower(b, this.g);
    if (b.kind !== 'player') return pa > pb * 1.05;
    if (a.disorganized > 0 || b.prisonerHold || this.g.player.enlisted) return false;
    const bait = a.kind === 'bandit' && this.g.player.escort ? 0.8 : 1;
    const guard = outlaw(a) && this.g.player.waiting ? (isPitched(this.g) ? CAMP_GUARD : 1) * (hasDog(this.g) ? DOG_GUARD : 1) : 1;
    return pa > pb * difficultyOf(this.g).boldness * bait * guard * (a.kind === 'bandit' ? banditBoldness(this.g) : 1);
  }
  sideFromParty(p, isPlayer = false) {
    const g = this.g;
    const h = p.leader ? g.heroes[p.leader] : null;
    const k = g.kingdoms[g.partyKingdomId(p)];
    const name = p.kind === 'player' ? (g.clans[g.player.clan]?.name || TXs('Bölüğün')) : TXs(partyName(g, p));
    return {
      name, color: (p.kind === 'bandit' ? '#5a4a3a' : (g.clans[p.clan]?.color || k?.color || '#777')), isPlayer,
      leader: { name: h ? h.name : TXs(p.kind === 'bandit' ? 'Haydut Başı' : p.kind === 'hunter' ? 'Avcıbaşı' : 'Kervanbaşı'), tactics: h?.skills?.tactics || 30, leadership: h?.skills?.leadership || 30 },
      heroes: h ? [{ id: h.id, name: h.name, power: h.power, hp: h.hp }] : [],
      troops: p.troops.map(t => stackFor(t)).filter(Boolean),
      morale: p.morale,
    };
  }
  aiBattle(att, def) {
    const g = this.g;
    const setup = { attacker: this.sideFromParty(att), defender: this.sideFromParty(def), terrain: terrainFor(g.world.biome(att.x, att.y)), timeOfDay: g.hour, daylight: g.daylight, weather: battleWeather(g.weatherAt(att.x, att.y)), seed: hash(g.day, g.hour | 0, att.id.length * 31 + def.id.length) };
    let res;
    try { res = autoResolve(setup); } catch (e) { console.warn('autoResolve', e); return; }
    // Credit the strength actually faced, before casualties or capture.
    const e = g.player?.enlisted;
    const mine = e && (att.leader === e.lord ? att : def.leader === e.lord ? def : null);
    const opposed = mine ? healthyCount(mine === att ? def : att) : 0;
    this.applyResult(att, res, 'attacker');
    this.applyResult(def, res, 'defender');
    const w = res.winner === 'attacker' ? att : res.winner === 'defender' ? def : null;
    const l = w === att ? def : w === def ? att : null;
    if (w && l) this.afterVictory(w, l);
    if (mine && e === g.player.enlisted) this.serviceBattle(w === mine, opposed);
    g.emit('battle', { a: att.id, d: def.id, winner: w?.id, x: att.x, y: att.y });
  }
  serviceBattle(won, opposed) {
    const g = this.g, r = enlistedBattle(g, won, opposed);
    if (r) g.notify(r.won ? Tt('Beyin saflarında savaştın ve kazandınız. {p1} altın pay, {p2} yara.{p3}', { p1: r.share, p2: r.hurt, p3: r.promoted ? (' ' + Tt('Rütben yükseldi: {p1}.', { p1: r.promoted })) : '' }) : Tt('Beyin bölüğü bozguna uğradı. {p1} yara aldın.', { p1: r.hurt }), r.won ? 'good' : 'war');
  }
  applyResult(p, res, side) {
    const cas = res.casualties?.[side] || {};
    for (const [sid, c] of Object.entries(cas)) {
      const st = p.troops.find(t => t.id === sid); if (!st) continue;
      const killed = Math.min(st.count, c.killed || 0); st.count -= killed;
      if (c.captured) st.count = Math.max(0, st.count - c.captured);
      st.wounded = clamp((st.wounded || 0) + (c.wounded || 0), 0, st.count);
    }
    const xp = res.xp?.[side] || {};
    for (const [sid, v] of Object.entries(xp)) { const st = p.troops.find(t => t.id === sid); if (st) st.xp += v; }
    p.troops = p.troops.filter(t => t.count > 0);
    if (p.leader && res.heroWounds?.[p.leader]) { const h = this.g.heroes[p.leader]; if (h) h.hp = Math.max(5, h.hp - res.heroWounds[p.leader]); }
    p.disorganized = 6; p.lastBattle = this.g.day;
  }
  afterVictory(w, l) {
    const g = this.g;
    // loot, prisoners, lord capture
    w.gold += Math.round(l.gold * 0.5); l.gold = Math.round(l.gold * 0.5);
    if (l.kind === 'caravan' || l.kind === 'villager') for (const [gid, n] of Object.entries(l.cargo)) { if (w.kind !== 'bandit') w.cargo[gid] = (w.cargo[gid] || 0) + n; }
    const healthy = healthyCount(l);
    const wiped = healthy <= 3 || l.troops.length === 0;
    if (l.leader) {
      const h = g.heroes[l.leader];
      if (h && w.kind !== 'bandit') {
        if (w.kind === 'player') { g.player.prisonerHeroes.push(h.id); h.prisonerOf = 'player'; h.party = null; }
        else { h.prisonerOf = w.id; h.party = null; (w.heroPrisoners ||= []).push(h.id); }
        g.chronicle(Tt('{p1}, {p2} tarafından esir alındı.', { p1: h.name, p2: partyName(g, w) }));
        if (l.kind !== 'player') { if (h.relation >= 10 || this.g.playerKingdomId() === l.kingdom) g.notify(Tt('{p1} esir düştü.', { p1: h.name }), 'war'); l.leader = null; }
      } else if (h) {
        // Keep h.party linked if the lord's party survives & flees so daily respawn never clones a duplicate lord party (QA-034).
        h.hp = Math.min(h.hp ?? 20, 20);
        if (wiped) { h.party = null; l.leader = null; }
      }
    }
    // prisoners: wounded of loser become prisoners for winner
    if (w.kind !== 'bandit' || this.rng.chance(0.3)) for (const t of l.troops) { const pr = Math.round(t.wounded * 0.8); if (pr > 0) addTroops({ troops: w.prisoners }, t.id, pr); }
    if (l.kind !== 'player') {
      if (wiped || (l.kind === 'lord' && !l.leader)) { if (l.kind === 'lord' && l.troops.length) this.disband(l); else g.removeParty(l); }
      else { l.troops.forEach(t => t.wounded = t.count - Math.ceil((t.count - t.wounded) * 0.7)); this.fleeFrom(l, w); }
    }
    // renown
    if (w.clan) { const c = g.clans[w.clan]; if (c) c.renown += Math.min(30, Math.round(Math.pow(partyPower(l, g) + 10, 0.5))); }
    if (w.kind === 'bandit' && l.kind === 'villager') { const v = g.settlements[l.home]; if (v) v.security = clamp((v.security || 50) - 5, 0, 100); }
  }
  fleeFrom(p, q) {
    const ang = Math.atan2(p.y - q.y, p.x - q.x);
    const pt = this.fleeVector(p, ang, 20);
    p.path = pt ? [pt] : null;
    if (pt) { p.tx = pt[0]; p.ty = pt[1]; }
    p.target = null; p.mode = 'flee';
  }
  disband(p) {
    const g = this.g;
    const home = g.settlements[p.home];
    if (home && home.garrison) for (const t of p.troops) { const st = home.garrison.find(x => x.id === t.id); if (st) {
      st.count += t.count;
      st.wounded = (st.wounded || 0) + (t.wounded || 0);
      st.xp = (st.xp || 0) + (t.xp || 0);
    } else home.garrison.push({ ...t }); }
    g.removeParty(p);
  }

  // ---------------- sieges & raids ----------------
  startSiege(p, s) {
    const g = this.g;
    if (s.siege || !this.inFormation(s,p) || !g.atWar(p.kingdom,g.kingdomOfSettlement(s))) return;
    s.siege = { by: p.id, kingdom: p.kingdom, start: g.day * 24 + g.hour, progress: 0, assaultAt: g.day * 24 + g.hour + this.rng.int(36, 90) };
    p.besieging = s.id; p.path = null; p.target = null;
    for (const q of Object.values(g.parties)) if (q.army === p.id) this.followArmy(q, p);
    const k = g.kingdoms[p.kingdom];
    g.chronicle(Tt('{p1} ordusu {p2} kuşatmasına başladı.', { p1: k?.name || '', p2: s.name }));
    const pk = g.playerKingdomId();
    if (pk && g.kingdomOfSettlement(s)?.id === pk) g.notify(Tt('{p1} kuşatma altında!', { p1: s.name }), 'war', { type: 'settlement', id: s.id }, true);
    else g.notifyFrom(s.x, s.y, Tt('{p1} kuşatıldı.', { p1: s.name }), 'war', { type: 'settlement', id: s.id });
  }
  sieges() {
    const g = this.g;
    const now = g.day * 24 + g.hour;
    for (const s of Object.values(g.settlements)) {
      if (!s.siege) continue;
      const p = g.parties[s.siege.by];
      if (!p) { this.endSiege(s); continue; }
      if (s.siege.byPlayer) {
        // A broken or pre-fix checkpoint must not blockade a market forever.
        if (p.besieging !== s.id || p.prisonerHold || dist(p.x,p.y,s.x,s.y) > 16) this.endSiege(s);
        continue;
      }
      if (p.besieging !== s.id || !this.inFormation(s,p) || !g.atWar(p.kingdom,g.kingdomOfSettlement(s))) {
        this.endSiege(s); continue;
      }
      s.siege.progress = clamp((now - s.siege.start) / (s.siege.assaultAt - s.siege.start), 0, 1);
      if (now >= s.siege.assaultAt) this.assault(p, s);
    }
  }
  assault(p, s) {
    const g = this.g;
    if (s.siege?.by !== p.id || s.siege.byPlayer) return;
    const followers = Object.values(g.parties).filter(q => {
      if (q === p) return false;
      // The player may have expressly joined this camp at the town gate.
      if (q.kind === 'player') return q.besieging === s.id && !g.hostile(p,q) && this.inFormation(s,q);
      return this.readyFollower(p,q);
    });
    const attackers = [p, ...followers], stationed = this.stationedLords(s);
    const guard = {troops:s.garrison}, defenders = [guard, ...stationed];
    const att = this.sideFromParty(p);
    for (const q of followers) att.troops.push(...q.troops.map(stackFor).filter(Boolean));
    const def = {
      name: s.name, color: g.clans[s.owner]?.color || '#888', isPlayer: false, leader: { name: 'Muhafız Komutanı', tactics: 60, leadership: 60 }, heroes: [],
      troops: [...defenders.flatMap(q => q.troops.map(stackFor).filter(Boolean)), ...(s.militia > 0 ? [{ ...stackFor({ id: MILITIA.spear, count: Math.round(s.militia), wounded: 0 }), id: 'militia' }] : [])], morale: 70,
    };
    const res = autoResolve({ attacker: att, defender: def, terrain: terrainFor(s.biome), timeOfDay: g.hour, daylight: g.daylight, weather: battleWeather(g.weatherAt(s.x, s.y)), seed: hash(g.day, s.seed), siege: { wallLevel: s.wallLevel || 1, wallHp: 0.6, engines: { ladders: 6, ram: true, towers: 1, trebuchets: 1 }, defenderAdvantage: 0.2 } });
    const lord = g.player?.enlisted?.lord;
    const servingSide = lord && (attackers.some(q => q.leader === lord) ? 'attacker' : stationed.some(q => q.leader === lord) ? 'defender' : null);
    if (servingSide) this.serviceBattle(res.winner === servingSide, healthyCount(servingSide === 'attacker' ? def : att));
    shareCasualties(attackers, res, 'attacker');
    shareCasualties(defenders, res, 'defender');
    for (const q of [...attackers, ...stationed]) { q.disorganized = 6; q.lastBattle = g.day; }
    if (p.leader && res.heroWounds?.[p.leader]) { const h = g.heroes[p.leader]; if (h) h.hp = Math.max(5, h.hp - res.heroWounds[p.leader]); }
    const cs = res.casualties?.defender || {};
    s.garrison = guard.troops;
    if (cs.militia) s.militia = Math.max(0, s.militia - (cs.militia.killed || 0) - (cs.militia.wounded || 0) - (cs.militia.captured || 0));
    if (res.winner === 'attacker') this.captureSettlement(p, s, false, followers);
    else { g.chronicle(Tt('{p1} surları saldırıya dayandı.', { p1: s.name })); this.endSiege(s); }
  }
  captureSettlement(p, s, byPlayer = false, followers = []) {
    const g = this.g;
    const oldK = g.kingdomOfSettlement(s);
    let newClan = g.clans[p.clan];
    if (!byPlayer) {
      // fief decision: lord in army with fewest fiefs
      const cands = [p, ...followers.filter(q => q.kind === 'lord')].map(q => g.clans[q.clan]).filter(Boolean);
      cands.sort((a, b) => a.fiefs.length - b.fiefs.length);
      const claimant=cands.find(c=>{const a=g.heroes[c.leader]?.wish;return a?.kind==='return' && !a.done && a.site===s.id && g.day-a.start<42;});
      newClan = claimant || cands[0] || newClan;
    }
    if (!newClan) return;
    g.setOwner(s, newClan);
    if (g.player?.expedition?.joined && g.player.expedition.target === s.id &&
        (byPlayer || followers.some(q => q.id === g.player.partyId))) g.player.expedition.taken = true;
    s.loyalty = 30; s.garrison = []; s.militia = Math.round((s.militia || 0) * 0.3);
    // leave some troops as garrison
    const n = Math.min(40, Math.floor(troopCount(p) * 0.2));
    let left = n; for (const t of p.troops) { if (left <= 0) break; const m = Math.min(left, t.count - t.wounded); if (m > 0) { removeTroops(p, t.id, m); s.garrison.push({ id: t.id, count: m, wounded: 0, xp: 0 }); left -= m; } }
    const nk = g.kingdomOfClan(newClan.id);
    g.chronicle(Tt('{p1}, {p2} eline geçti.', { p1: s.name, p2: nk ? nk.name : newClan.name }));
    { const pk = g.playerKingdomId(); g.notifyFrom(s.x, s.y, Tt('{p1} {p2} tarafından ele geçirildi.', { p1: s.name, p2: nk ? nk.short || nk.name : newClan.name }), 'war', { type: 'settlement', id: s.id }, (pk && (oldK?.id === pk || nk?.id === pk)) || newClan.id === g.player.clan); }
    if (oldK) oldK.exhaustion[nk?.id] = (oldK.exhaustion[nk?.id] || 0) + 8;
    this.endSiege(s);
    // lords inside become prisoners or flee
    for (const q of Object.values(g.parties)) if (q.inSettlement === s.id && q.kingdom === oldK?.id) { q.inSettlement = null; this.fleeFrom(q, p); }
    this.checkKingdomDeath(oldK);
  }
  endSiege(s) {
    const g = this.g;
    if (s.siege) {
      const p = g.parties[s.siege.by];
      if (p) {
        p.besieging = null; p.mode = 'idle'; p.armyFormed = null; p.musterUntil = null;
        for (const q of Object.values(g.parties)) if (q.army === p.id) {
          q.besieging = null;
          if (p.kind !== 'player') { q.army = null; q.follow = null; q.mode = 'idle'; q.path = null; q.target = null; }
        }
      }
      for (const q of Object.values(g.parties)) if (q.besieging === s.id) q.besieging = null;
    }
    s.siege = null;
  }
  raids() {
    const g = this.g;
    for (const p of Object.values(g.parties)) {
      if (p.kind !== 'lord' || p.target?.type !== 'raid') continue;
      const v = g.settlements[p.target.id];
      if (!v || v.raidedUntil > g.day || !g.atWar(p.kingdom, g.kingdomOfSettlement(v))) {
        p.target = null; p.path = null; p.raidHours = 0; p.mode = 'idle'; continue;
      }
      if (dist(p.x, p.y, v.x, v.y) < 2.5) {
        p.raidHours = (p.raidHours || 0) + 1; p.path = null;
        if (p.raidHours >= 8) {
          v.raidedUntil = g.day + 14; v.hearth = Math.max(50, Math.round(v.hearth * 0.85));
          p.gold += Math.round(v.hearth * 1.5); p.food += 20;
          p.target = null; p.raidHours = 0; p.mode = 'idle';
          g.chronicle(Tt('{p1} köyü yağmalandı.', { p1: v.name }));
          if (this.rng.chance(0.6)) spawnColumn(g, v); // some families take the road
          const pk = g.playerKingdomId(); if (pk && g.kingdomOfSettlement(v)?.id === pk) g.notify(Tt('{p1} yağmalandı!', { p1: v.name }), 'war', { type: 'settlement', id: v.id });
          const vk = g.kingdomOfSettlement(v); if (vk) vk.exhaustion[p.kingdom] = (vk.exhaustion[p.kingdom] || 0) + 1.5;
        }
      }
    }
  }
  checkKingdomDeath(k) {
    if (!k) return;
    const g = this.g;
    const has = Object.values(g.settlements).some(s => (s.kind === 'town' || s.kind === 'castle') && g.kingdomOfSettlement(s) === k);
    if (!has && k.alive) {
      k.alive = false; k.wars = [];
      for (const ok of Object.values(g.kingdoms)) ok.wars = ok.wars.filter(w => w !== k.id);
      g.chronicle(Tt('{p1} yıkıldı. Hanedanlar dağıldı.', { p1: k.name }));
      g.notifyFrom(k.x, k.y, Tt('{p1} yıkıldı!', { p1: k.name }), 'war', null, g.playerKingdomId() === k.id);
      // clans join a neighbour
      const others = Object.values(g.kingdoms).filter(o => o.alive && o !== k).sort((a, b) => dist(a.x, a.y, k.x, k.y) - dist(b.x, b.y, k.x, k.y));
      if (k.clans.includes(g.player?.clan)) {
        const pc = g.clans[g.player.clan]; pc.kingdom = null; pc.mercenary = false; g.player.mercenaryOf = null;
        const pp = g.parties[g.player.partyId]; if (pp) pp.kingdom = null;
        g.notify('Tacın düştü; hanedanın yeniden bağımsız.', 'war', { type: 'clan' }, true);
      }
      if (others[0]) for (const cid of k.clans) { const c = g.clans[cid]; if (!c || c.id === g.player.clan) continue; c.kingdom = others[0].id; others[0].clans.push(cid); for (const q of Object.values(g.parties)) if (q.clan === cid) q.kingdom = others[0].id; }
    }
  }

  // ---------------- daily ----------------
  daily() {
    const g = this.g;
    // Prices and traffic ask about the same lords in each settlement. Keep the
    // live references for this synchronous pass only, never across a move or save.
    g._marketLords = new Set(Object.values(g.parties).filter(p => p.kind === 'lord'));
    try {
      this.economy();
      this.spawnTraffic();
    } finally { delete g._marketLords; }
    this.lordsDaily();
    this.politics();
    this.life();
    crisesDay(g,this);
    if (g.player && g.clans[g.player.clan] && g.parties[g.player.partyId]) {
      educationDay(g);
      riseDaily(g);
      bondsDay(g);
      housesDay(g);
      ambitionsDay(g,this);
      shadowsDay(g,this);
      yurtDay(g,this);

      sarayDay(g,this);
      circuitDay(g,this);
      endowmentDay(g,this);
      merchantDay(g,this);
      expeditionDay(g,this);
      writsDay(g,this);
      pactsDay(g,this);
      civiliansDay(g,this);
    }
    this.plagueDaily();
    if (g.player) { bridgeDay(g, this.rng); taleDay(g); sagaDay(g); settlersDay(g); armyDay(g); informantReports(g); this.spoilDay(); this.chiefsNews(); this.bountyNews(); for (const n of lenderDay(g)) g.notify(n.text, n.kind === 'quiet' ? 'info' : n.kind, n.ref || null, !!n.big); g.deliverNews(); }
    this.recruitRefresh();
    g.emit('day');
  }
  plagueDaily() {
    const g = this.g, pc = g.player?.clan;
    const out = plagueDay(g, this.rng, s => s.owner === pc);
    const pp = g.player && g.parties[g.player.partyId];
    const own = s => s.owner === pc || (pp && Math.hypot(s.x - pp.x, s.y - pp.y) < 300);
    for (const s of out.started) { g.chronicle(Tt('{p1} şehrinde salgın başladı.', { p1: s.name })); g.notifyFrom(s.x, s.y, Tt('{p1} şehrinde salgın başladı{p2}.', { p1: s.name, p2: s.plague.quarantine ? '; kapılar kapandı' : '' }), 'war', { type: 'settlement', id: s.id }, own(s)); }
    for (const [a, s] of out.spread) { g.chronicle(Tt('Salgın {p1} şehrinden {p2} şehrine sıçradı.', { p1: a.name, p2: s.name })); g.notifyFrom(s.x, s.y, Tt('Salgın yollardan {p1} şehrine taşındı{p2}.', { p1: s.name, p2: s.plague.quarantine ? '; kapılar kapandı' : '' }), 'war', { type: 'settlement', id: s.id }, own(s)); }
    for (const s of out.ended) g.notifyFrom(s.x, s.y, Tt('{p1} şehrinde salgın dindi.', { p1: s.name }), 'good', { type: 'settlement', id: s.id }, own(s));
  }
  price(s, gid) {
    const demand = (TOWN_CONSUMPTION[gid] || 0.1) * (s.prosperity || 1000) / 1000 * 7;
    // Goods added after a save was made arrive in old markets with a normal stock, not as a famine.
    if (s.market && s.market[gid] == null && s.kind === 'town') s.market[gid] = Math.round(demand * 0.8 * 10) / 10;
    return Math.max(1, Math.round(priceFor(gid, s.market?.[gid] || 0, demand, s.prosperity || 1000) * warPriceMul(this.g, s, gid) * seasonPriceMul(gid, this.g.season)));
  }
  marketTownFor(v) {
    const g = this.g;
    const bound = g.settlements[v.boundTo];
    if (bound?.kind === 'town') return bound;
    // Activating a neighbouring realm may reveal a closer market.
    const count = Object.keys(g.kingdoms).length;
    const cached = v._mt?.count === count && g.settlements[v._mt.id];
    if (cached?.kind === 'town') return cached;
    let nearest = null, distance = Infinity;
    for (const s of Object.values(g.settlements)) if (s.kind === 'town') {
      const d = Math.hypot(s.x - v.x, s.y - v.y);
      if (d < distance) { distance = d; nearest = s; }
    }
    if (nearest) Object.defineProperty(v, '_mt', {
      value: { id: nearest.id, count }, writable: true, enumerable: false, configurable: true
    });
    return nearest;
  }
  economy() {
    const g = this.g;
    const season = g.season;
    const pp = g.parties[g.player?.partyId];
    for (const s of Object.values(g.settlements)) {
      if (s.kind === 'village') {
        if (g.day < s.raidedUntil) continue;
        const sf = { spring: 0.9, summer: 1.2, autumn: 1.3, winter: 0.55 }[season];
        const vt = VILLAGE_TYPE_INDEX[s.vtype];
        if (vt && s.produces !== vt.produces && vt.produces.length > (s.produces || []).length) s.produces = vt.produces;
        for (const pr of s.produces || []) {
          const cat = GOODS[pr.good]?.category;
          const amt = pr.rate * Math.pow(s.hearth / 300, 0.85) * (cat === 'food' ? sf : 1);
          s.store[pr.good] = (s.store[pr.good] || 0) + amt;
        }
        s.hearth = Math.min(900, s.hearth + 0.4 * foundedGrowth(s));
        s.security = clamp((s.security ?? 50) + 0.3, 0, 100);
        // Far from the player no villager parties are simulated: their trips to market happen off-screen.
        if (!pp || Math.abs(s.x - pp.x) >= 1300 || Math.abs(s.y - pp.y) >= 1300) {
          const t = this.marketTownFor(s);
          if (marketOpen(t)) { for (const [gid, n] of Object.entries(s.store)) if (n > 0) t.market[gid] = (t.market[gid] || 0) + n * 0.85; s.store = {}; }
        }
      } else if (s.kind === 'town') {
        // Food is fungible: people eat whatever the market has, in proportion to what is there.
        let foodShort = 0, foodNeed = 0, foodHave = 0;
        for (const gid of GOOD_IDS) {
          const c = (TOWN_CONSUMPTION[gid] || 0) * s.prosperity / 1000;
          if (GOODS[gid].category === 'food') { foodNeed += c; foodHave += s.market[gid] || 0; continue; }
          s.market[gid] = Math.max(0, (s.market[gid] || 0) - c);
        }
        if (foodHave > 0) { const eat = Math.min(1, foodNeed / foodHave); for (const gid of GOOD_IDS) if (GOODS[gid].category === 'food' && s.market[gid]) s.market[gid] *= 1 - eat; }
        foodShort = Math.max(0, foodNeed - foodHave);
        // workshops
        ensureWorkshops(g, s);
        for (const w of s.workshops) {
          // A losing day is paid from the owner purse. When the purse cannot cover it, the foreman
          // buys no materials and the looms stand still: no debt, no output, one word to the owner.
          const mine = w.owner === 'player', est = mine ? workshopDay(this, s, w, false).profit : 0;
          if (mine && est < 0 && g.player.gold < -est) {
            w.lastProfit = 0; (w.history ||= []).push(0); if (w.history.length > 14) w.history.shift();
            if (!w.idle) g.notify(Tt('{p1} şehrindeki {p2} durdu: kesende bugünkü malzemeyi karşılayacak para yok. Usta kapıyı kapattı, para gelince yeniden açar.', { p1: s.name, p2: WORKSHOP_INDEX[w.type]?.name || 'atölyen' }), 'war', { type: 'settlement', id: s.id });
            w.idle = true; continue;
          }
          if (w.idle) { w.idle = false; if (mine) g.notify(Tt('{p1} şehrindeki {p2} yeniden çalışıyor.', { p1: s.name, p2: WORKSHOP_INDEX[w.type]?.name || 'atölyen' }), 'info', { type: 'settlement', id: s.id }); }
          const { profit } = workshopDay(this, s, w, true);
          w.lastProfit = profit;
          (w.history ||= []).push(profit); if (w.history.length > 14) w.history.shift();
          if (w.owner === 'player') {
            g.player.gold += profit; g.player.workshopIncome = (g.player.workshopIncome || 0) + profit; logIncome(g, 'wsLog', profit);
            if (g.day % 7 === 0 && w.history.length >= 7 && w.history.slice(-7).reduce((a, b) => a + b, 0) < 0) g.notify(Tt('{p1} şehrindeki {p2} bu hafta zarar etti. Başka bir zanaata dönüştürmeyi düşünebilirsin.', { p1: s.name, p2: WORKSHOP_INDEX[w.type]?.name || 'atölyen' }), 'war', { type: 'settlement', id: s.id });
          } else if (g.day % 7 === (hashStr(s.id) % 7) && w.history.length >= 10 && w.history.reduce((a, b) => a + b, 0) < 0) aiRetoolWorkshop(this, s, w);
        }
        weeklyMarket(g, s);
        s.foodShortFrac = foodNeed > 0 ? foodShort / foodNeed : 0;
        fiefDay(this, s, { foodShort: Math.max(0, s.foodShortFrac - 0.35) * 12 });
        const c = g.clans[s.owner]; if (c && c.id !== g.player?.clan) c.gold += taxIncome(g, s).total;
      } else if (s.kind === 'castle') {
        fiefDay(this, s, { foodShort: 0 });
        const c = g.clans[s.owner]; if (c) { if (c.id !== g.player?.clan) c.gold += taxIncome(g, s).total; c.influence += 0.5; }
      }
      if (g.player && (s.kind === 'town' || s.kind === 'castle')) revoltDay(this, s);
      if (s.kind === 'village') { const c = g.clans[s.owner]; if (c) c.gold += Math.round(s.hearth * 0.05); }
    }
  }
  spawnTraffic() {
    const g = this.g;
    const pp = g.parties[g.player.partyId];
    const active = Object.values(g.settlements).filter(s => !pp || (Math.abs(s.x - pp.x) < 1300 && Math.abs(s.y - pp.y) < 1300));
    let caravans = 0, villagers = 0, bandits = 0;
    const banditList = [], based = new Map();
    for (const p of Object.values(g.parties)) {
      if (p.home) based.set(p.home,(based.get(p.home)||0)+1);
      if (p.kind === 'caravan') caravans++;
      else if (p.kind === 'villager') villagers++;
      else if (p.kind === 'bandit' || p.kind === 'deserter') { bandits++; banditList.push(p); }
    }
    // homeless looters far behind the player scatter, so the cap keeps the roads ahead busy
    if (pp) for (const q of banditList.slice()) if (!q.home && (Math.abs(q.x - pp.x) > 1600 || Math.abs(q.y - pp.y) > 1600)) { g.removeParty(q); banditList.splice(banditList.indexOf(q), 1); bandits--; }
    const banditsNear = (x, y, r) => { let n = 0; for (const q of banditList) if (Math.abs(q.x - x) < r && Math.abs(q.y - y) < r) n++; return n; };
    for (const s of active) {
      // looters gather on the roads around villages, not only at hideouts (thinner where the land is well kept)
      const nearPlayer = pp && Math.abs(s.x - pp.x) < 450 && Math.abs(s.y - pp.y) < 450;
      if (s.kind === 'village' && bandits < 170 && this.rng.chance(((nearPlayer ? 0.05 : 0.01) + 0.04 * (1 - (s.security ?? 60) / 100)) * banditMul(g, s)) && banditsNear(s.x, s.y, 120) < (nearPlayer ? 3 : 1)) {
        const a = this.rng.float(0, Math.PI * 2), r = this.rng.float(18, 45), x = s.x + Math.cos(a) * r, y = s.y + Math.sin(a) * r;
        if (this.pf.speedAt(x, y) > 0) { const p = this.spawnLooters(x, y); banditList.push(p); bandits++; }
      }
      if (s.kind === 'town' && bandits < 170 && this.rng.chance(deserterChance(g, s) * (nearPlayer ? 4 : 1))) { const p = this.spawnDeserters(s); if (p) { banditList.push(p); bandits++; } }
      if (s.kind === 'village' && g.day >= s.raidedUntil) {
        const val = Object.entries(s.store).reduce((a, [gid, n]) => a + Math.floor(n) * GOODS[gid].basePrice, 0);
        if (val > 400 && (s.boundTo || s.founded) && villagers < 140 && this.rng.chance(0.5) && marketOpen(this.marketTownFor(s))) {
          const p = g.makeParty('villager', s.x + 1, s.y + 1, { home: s.id, name: Tt('{p1} Köylüleri', { p1: s.name }) });
          addTroops(p, PEASANTS[2] || PEASANTS[0], this.rng.int(6, 16));
          for (const [gid, n] of Object.entries(s.store)) {
            const m = Math.floor(n);
            if (m > 0) p.cargo[gid] = m;
            if (n > m) s.store[gid] = n - m; else delete s.store[gid];
          }
          villagers++;
          // Reserve cargo immediately. Distant haulers set out on their
          // first watch instead of all searching for routes at midnight.
          if (localParty(p, pp)) this.thinkVillager(p);
        }
      } else if (s.kind === 'town' && caravans < 60 && this.rng.chance(0.06)) {
        const p = g.makeParty('caravan', s.x + 1, s.y - 1, { home: s.id, name: Tt('{p1} Kervanı', { p1: s.name }) });
        addTroops(p, CARAVAN.master, 1); addTroops(p, CARAVAN.guard, this.rng.int(10, 24)); if (this.rng.chance(0.4)) addTroops(p, CARAVAN.veteran, this.rng.int(2, 8));
        p.gold = 800; caravans++;
        const cheap = GOOD_IDS.slice().sort(() => this.rng.next() - 0.5).slice(0, 3);
        for (const gid of cheap) { const n = Math.min(Math.floor((s.market[gid] || 0) * 0.3), 20); if (n > 0) { s.market[gid] -= n; p.cargo[gid] = n; } }
        if (localParty(p, pp)) this.thinkCaravan(p);
      } else if (s.kind === 'hideout' && !s.cleared) {
        s.spawnTimer = (s.spawnTimer || 0) - 1;
        const mine = based.get(s.id) || 0;
        if (s.spawnTimer <= 0 && mine < 3 && bandits < 170) {
          s.spawnTimer = this.rng.int(3, 8);
          this.spawnBandits(s);
        }
      }
    }
  }
  chiefsNews() {
    const g = this.g;
    for (const n of chiefsDaily(g, this.rng)) {
      const lair = g.settlements[n.chief.lair];
      if (n.kind === 'rise') g.notify(Tt('Yollarda yeni bir ad dolaşıyor: {p1}. {p2}', { p1: n.chief.name, p2: lair ? lair.name + ' civarında adam topluyormuş.' : '' }), 'war');
      else g.notify(Tt('{p1} {p2} köyünü bastı. Köylüler korku içinde.', { p1: n.chief.name, p2: n.village.name }), 'war', { type: 'settlement', id: n.village.id });
    }
  }
  // men who walked away from a war that went on too long: better armed than looters, hungrier than soldiers
  spawnDeserters(s) {
    const g = this.g;
    const a = this.rng.float(0, Math.PI * 2), r = this.rng.float(60, 140), x = s.x + Math.cos(a) * r, y = s.y + Math.sin(a) * r;
    if (!(this.pf.speedAt(x, y) > 0)) return null;
    const p = g.makeParty('deserter', x, y, { home: null, name: 'Asker kaçakları' });
    p.haunt = { x, y };
    g.addRandomTroops(p, troopTree(s.culture), this.rng.int(8, 22), this.rng, 2.4);
    p.gold = this.rng.int(40, 220); p.morale = 35;
    return p;
  }
  spawnLooters(x, y) {
    const g = this.g, bt = BANDIT_TYPES[0];
    const p = g.makeParty('bandit', x, y, { home: null, name: bt.name, banditType: bt.id });
    p.haunt = { x, y };
    const n = this.rng.int(bt.size[0], bt.size[1]);
    for (let i = 0; i < n; i++) addTroops(p, this.rng.pick(bt.troops), 1);
    if (this.rng.chance(0.1)) addTroops(p, bt.boss, 1);
    p.gold = this.rng.int(20, 160); p.morale = 45;
    return p;
  }
  spawnBandits(s, size = null) {
    const g = this.g;
    const bt = BANDIT_TYPES.find(b => b.id === s.banditType) || BANDIT_TYPES[0];
    const p = g.makeParty('bandit', s.x + this.rng.float(-2, 2), s.y + this.rng.float(-2, 2), { home: s.id, name: bt.name, banditType: bt.id });
    const chief = s.chief && g.chiefs?.[s.chief];
    const leads = chief && !chief.dead && !chiefParty(g, chief);
    let n = size || this.rng.int(bt.size[0], bt.size[1]);
    if (leads) { n = chiefBandSize(chief, n); p.chief = chief.id; p.name = Tt('{p1} çetesi', { p1: chief.name }); }
    for (let i = 0; i < n; i++) addTroops(p, this.rng.pick(bt.troops), 1);
    if (leads) addTroops(p, bt.boss, 2 + Math.floor(chief.fame / 40));
    else if (this.rng.chance(0.15)) addTroops(p, bt.boss, 1);
    p.gold = this.rng.int(50, 400) + (leads ? Math.round(chief.fame * 8) : 0); p.morale = leads ? 70 : 50;
    return p;
  }
  lordsDaily() {
    const g = this.g;
    const now = g.day * 24 + g.hour;
    for (const p of Object.values(g.parties)) {
      if (p.kind !== 'lord') continue;
      if (p.inSettlement && now >= (p.leaveAt || 0)) { p.inSettlement = null; p.mode = 'idle'; }
      // wages from clan
      const c0 = g.clans[p.clan];
      // wages from clan: same purse rules as the player; arrears are counted and bleed men
      if (lordPayday(g, p, this.rng)) p.morale = clamp(p.morale + 1, 0, 90); else p.morale = clamp(p.morale - 3, 0, 90);
      if (p.starving) p.morale = clamp(p.morale - 4, 0, 90); // hunger bites a lord's men as it bites yours
      // a younger son whose men have gone a week unpaid sends them home and returns to the family hall
      if ((p.unpaid || 0) >= 6 && c0 && c0.leader !== p.leader && !p.army && !p.besieging && !Object.values(g.parties).some(q => q.army === p.id)) {
        const h = g.heroes[p.leader]; g.removeParty(p); if (h) h.location = c0.fiefs[0] || null; continue;
      }
      // heal & train
      for (const t of p.troops) { t.wounded = Math.max(0, t.wounded - Math.ceil(t.wounded * 0.1)); t.xp += 1; this.upgradeStack(p, t); }
      if (p.leader) { const h = g.heroes[p.leader]; if (h) h.hp = Math.min(100, h.hp + 8); }
      if (p.morale < 15 && this.rng.chance(0.3)) { const lose = Math.ceil(troopCount(p) * 0.05); for (let i = 0; i < lose; i++) { const t = this.rng.pick(p.troops); if (t) removeTroops(p, t.id, 1); } }
    }
    // Travel practice is settled in moveAll. Check prisoner escape once per day.
    if (g.player) {
      const escMul = Math.max(0.25, 1 + (perkEffects(g).prisonerEscape || 0));
      for (const pid of (g.player.prisonerHeroes || []).slice()) {
        const h = g.heroes[pid];
        if (!h || !h.alive) { g.player.prisonerHeroes = g.player.prisonerHeroes.filter(x => x !== pid); continue; }
        if (this.rng.chance(0.025 * escMul)) {
          h.prisonerOf = null;
          g.player.prisonerHeroes = g.player.prisonerHeroes.filter(x => x !== pid);
          g.notify(Tt('Esirin {p1} gece karanlığında kaçtı!', { p1: h.name }), 'war', { type: 'hero', id: h.id });
        }
      }
    }
    // respawn lord parties for free lords
    for (const h of Object.values(g.heroes)) {
      if (!h.alive || h.party || h.prisonerOf || !h.isLord || !h.clan || h.clan === g.player.clan) continue;
      const age = g.age(h); if (age < 18 || age > 64) continue;
      const c = g.clans[h.clan]; if (!c || c.leader !== h.id && !(this.rng.chance(0.02) && c.gold > 3000)) continue;
      if (this.rng.chance(0.2) && c.fiefs.length) {
        const p = g.spawnLordParty(h, this.rng); if (p) { p.troops = p.troops.slice(0, 3); p.troops.forEach(t => t.count = Math.ceil(t.count * 0.4)); }
      }
    }
    // prisoners held by AI parties: escape over time
    for (const h of Object.values(g.heroes)) {
      if (!h.prisonerOf || h.prisonerOf === 'player') continue;
      const captor = g.parties[h.prisonerOf];
      if (!captor || this.rng.chance(0.04)) {
        if (captor?.heroPrisoners) captor.heroPrisoners = captor.heroPrisoners.filter(id => id !== h.id);
        h.prisonerOf = null;
      }
    }
  }
  upgradeStack(p, t) {
    const tr = TROOPS[t.id]; if (!tr || !tr.upgrades?.length || p.kind === 'player') return;
    const ready = t.count - t.wounded;
    if (ready <= 0 || t.xp < tr.xpToUpgrade) return;
    const n = Math.min(ready, Math.floor(t.xp / tr.xpToUpgrade));
    const to = this.rng.pick(tr.upgrades);
    removeTroops(p, t.id, n); addTroops(p, to, n); t.xp = 0;
  }
  recruitRefresh() {
    const g = this.g;
    for (const s of Object.values(g.settlements)) {
      if (s.kind === 'hideout') continue;
      for (const n of s.notables) {
        const pool = recruitsFor(n.culture, n.type === 'landowner');
        for (let i = 0; i < n.slots.length; i++) {
          if (!n.slots[i] && this.rng.chance(0.12 * (0.5 + n.power / 400))) n.slots[i] = pool[0];
          else if (n.slots[i] && this.rng.chance(0.02)) { const tr = TROOPS[n.slots[i]]; if (tr && tr.tier < 3 && tr.upgrades?.length) n.slots[i] = this.rng.pick(tr.upgrades); }
        }
      }
    }
  }
  politics() {
    const g = this.g;
    const ks = Object.values(g.kingdoms).filter(k => k.alive);
    // Accrue both sides before any ruler decides. Old campaigns only
    // created an entry after a raid or capture, leaving distant wars eternal.
    for (const k of ks) {
      const book = k.exhaustion ||= {};
      for (const oid of k.wars) book[oid] = Math.min(100, (book[oid] || 0) + 0.3);
      for (const oid in book) if (!k.wars.includes(oid)) book[oid] = Math.max(0, book[oid] - 0.15);
    }
    const pk = g.playerKingdomId();
    const warChance = g.season === 'winter' ? 0.009 : 0.026;
    for (const k of ks) {
      const playerRuled = k.id === pk && k.ruler === g.player?.clan;
      const playerVassal = k.id === pk && !playerRuled && !g.player?.mercenaryOf;
      councilDay(g, this, k);
      // In the player's own realm war and peace go through the council, so the player gets a vote.
      const decide = (type, o) => { if (playerVassal) { if (!k.pending && g.clans[k.ruler]) councilPropose(g, this, k, g.clans[k.ruler], { type, target: o.id }, { free: true }); } else if (type === 'war') this.declareWar(k, o); else this.makePeace(k, o); };
      // peace
      for (const oid of k.wars.slice()) {
        if (playerRuled) break;
        const o = g.kingdoms[oid]; if (!o) continue;
        if ((k.exhaustion[oid] || 0) > 30 && this.rng.chance(0.06)) decide('peace', o);
      }
      // war
      if (!playerRuled && k.wars.length < 2 && this.rng.chance(warChance * (k.wars.length ? 0.3 : 1))) {
        const neigh = ks.filter(o => canCampaign(g, k, o) && dist(o.x, o.y, k.x, k.y) < 1700 &&
          (o.id !== pk || this.rng.chance(0.3)));
        if (neigh.length) {
          const myP = this.kingdomPower(k);
          const target = neigh.map(o => [o, this.kingdomPower(o)]).sort((a, b) => a[1] - b[1])[0];
          if (target && myP > target[1] * 0.9) decide('war', target[0]);
        }
      }
      // marshal: strongest party leader
      if (!g.heroes[k.marshal]?.alive || !g.heroes[k.marshal]?.party) {
        const cands = Object.values(g.parties).filter(p => p.kind === 'lord' && p.kingdom === k.id).sort((a, b) => troopCount(b) - troopCount(a));
        k.marshal = cands[0]?.leader || null;
      }
    }
  }
  kingdomPower(k) {
    let v = 0;
    for (const p of Object.values(this.g.parties)) if (p.kingdom === k.id && p.kind === 'lord') v += partyPower(p, this.g);
    if (k.id === this.g.playerKingdomId()) { const pp = this.g.parties[this.g.player.partyId]; if (pp) v += partyPower(pp, this.g); }
    return v + 200;
  }
  declareWar(k, o) {
    const g = this.g;
    if (k === o || !k.alive || !o.alive || k.wars.includes(o.id)) return;
    k.wars.push(o.id); o.wars.push(k.id);
    (k.exhaustion ||= {})[o.id] = 0;
    (o.exhaustion ||= {})[k.id] = 0;
    g.chronicle(Tt('{p1}, {p2} üzerine savaş ilan etti.', { p1: k.name, p2: o.name }));
    { const pk = g.playerKingdomId(); g.notifyFrom((k.x + o.x) / 2, (k.y + o.y) / 2, Tt('{p1} ile {p2} arasında savaş başladı!', { p1: k.short || k.name, p2: o.short || o.name }), 'war', { type: 'kingdom', id: k.id }, pk === k.id || pk === o.id); }
    g.emit('war', { a: k.id, b: o.id });
    pactWar(g,this,k,o);
  }
  makePeace(k, o) {
    const g = this.g;
    if (!k.wars.includes(o.id)) return;
    k.wars = k.wars.filter(x => x !== o.id); o.wars = o.wars.filter(x => x !== k.id);
    // Thirty protected days including today, the same convention as pacts.
    k.truces[o.id] = o.truces[k.id] = g.day + 29;
    (k.exhaustion ||= {})[o.id] = 0;
    (o.exhaustion ||= {})[k.id] = 0;
    for (const p of Object.values(g.parties)) {
      if (p.kind !== 'lord') continue;
      const own = p.kingdom === k.id ? k : p.kingdom === o.id ? o : null;
      if (!own) continue;
      const formerFoe = own === k ? o : k;
      if (!own.wars.length) {
        p.armyFormed = null; p.musterUntil = null;
        if (p.mode === 'muster') p.mode = 'idle';
        if (g.parties[p.army]?.kind === 'lord') {
          p.army = null; p.follow = null; p.target = null; p.path = null; p.mode = 'idle';
        }
      }
      const site = ['siege', 'raid'].includes(p.target?.type) && g.settlements[p.target.id];
      const quarry = p.mode === 'chase' && p.target?.type === 'party' && g.parties[p.target.id];
      if ((site && g.kingdomOfSettlement(site) === formerFoe) || (quarry && g.partyKingdomId(quarry) === formerFoe.id)) {
        p.raidHours = 0; p.target = null; p.path = null; p.mode = 'idle';
      }
    }
    for (const s of Object.values(g.settlements)) if (s.siege) { const p = g.parties[s.siege.by]; if (p && ((p.kingdom === k.id && g.kingdomOfSettlement(s) === o) || (p.kingdom === o.id && g.kingdomOfSettlement(s) === k))) this.endSiege(s); }
    g.chronicle(Tt('{p1} ile {p2} barış yaptı.', { p1: k.name, p2: o.name }));
    { const pk = g.playerKingdomId(); g.notifyFrom((k.x + o.x) / 2, (k.y + o.y) / 2, Tt('{p1} ile {p2} barış imzaladı.', { p1: k.short || k.name, p2: o.short || o.name }), 'peace', { type: 'kingdom', id: k.id }, pk === k.id || pk === o.id); }
    g.emit('peace', { a: k.id, b: o.id });
  }
  life() {
    const g = this.g;
    for (const h of Object.values(g.heroes)) {
      if (!h.alive) continue;
      const age = g.age(h);
      // death by old age (yearly probability spread over days)
      const pYear = age < 50 ? 0.002 : 0.01 * Math.pow(1.12, age - 50);
      if (this.rng.chance(pYear / DAYS_PER_YEAR)) { this.killHero(h, age < 50 ? 'hastalık' : 'yaşlılık'); continue; }
      // births
      if (h.female && h.spouse && age > 18 && age < 41 && h.pregnantUntil < 0) {
        const sp = g.heroes[h.spouse];
        const first = (h.id===g.player?.heroId || sp?.id===g.player?.heroId) &&
          !h.children.some(id=>g.heroes[id]?.alive && g.heroes[id].father===sp?.id);
        if (sp?.alive && sp.spouse===h.id && g.age(sp)>=18 && !h.prisonerOf && !sp.prisonerOf && this.rng.chance(first ? .08/28 : CONCEPTION)) {
          h.conceived = g.day;
          h.pregnantUntil = addMonths(g,g.day,9);
          h.childFather = sp.id;
        }
      }
      if (h.pregnantUntil > g.day) pregnancyDay(g, h);
      if (h.pregnantUntil >= 0 && g.day >= h.pregnantUntil) {
        h.pregnantUntil = -1;
        const father = g.heroes[h.childFather || h.spouse];
        delete h.childFather;
        delete h.pregnancyStage;
        delete h.conceived; delete h.shortTerm;
        const female = this.rng.chance(0.5);
        const kid = g.makeHero(this.rng.fork(h.id + g.day), { culture: father?.culture || h.culture, female, age: 0, clan: father?.clan || h.clan, father: father?.id, mother: h.id });
        kid.genes = inheritGenes(this.rng, h.genes, father?.genes || h.genes, female);
        kid.skills = Object.fromEntries(Object.keys(kid.skills).map(s => [s, 0]));
        h.children.push(kid.id); if (father) father.children.push(kid.id);
        const c = g.clans[kid.clan]; if (c) c.members.push(kid.id);
        familyMoment(g, 'birth', h, father, kid);
        if (g.player && kid.clan === g.player.clan) g.notify(Tt('{p1} dünyaya geldi! Hanedanın büyüyor.', { p1: kid.name }), 'family', { type: 'hero', id: kid.id }, true);
        else if (h.relation > 10 || father?.relation > 10) g.notify(Tt('{p1} bir {p2} doğurdu: {p3}.', { p1: h.name, p2: female ? 'kız' : 'oğul', p3: kid.name }), 'family', { type: 'hero', id: kid.id });
      }
      // AI marriages (QA-093: preserve clan leadership & never empty a clan into a 0-member ghost)
      if (!h.spouse && !h.prisonerOf && age > 19 && age < 40 && h.clan && h.clan !== g.player?.clan && h.id !== g.player?.heroId && this.rng.chance(MARRIAGE)) {
        const cand = Object.values(g.heroes).find(o => o.alive && !o.spouse && !o.prisonerOf && o.female !== h.female && o.clan && o.clan !== h.clan && o.clan !== g.player?.clan && o.id !== g.player?.heroId && Math.abs(g.age(o) - age) < 10 && g.age(o) > 18 && g.kingdomOfClan(o.clan) === g.kingdomOfClan(h.clan));
        if (cand) {
          const wife = h.female ? h : cand, husband = h.female ? cand : h;
          const wc = g.clans[wife.clan], hc = g.clans[husband.clan];
          // Determine who relocates: never leave a clan leaderless or empty.
          const wifeLivingOthers = (wc?.members || []).map(id => g.heroes[id]).filter(x => x && x.alive && x.id !== wife.id);
          const husbLivingOthers = (hc?.members || []).map(id => g.heroes[id]).filter(x => x && x.alive && x.id !== husband.id);
          let mover = wife, fromClan = wc, toClan = hc, others = wifeLivingOthers;
          if (wc && wc.leader === wife.id && !wifeLivingOthers.length) {
            if (hc && hc.leader === husband.id && !husbLivingOthers.length) continue;
            mover = husband; fromClan = hc; toClan = wc; others = husbLivingOthers;
          }
          h.spouse = cand.id; cand.spouse = h.id;
          if (fromClan) {
            fromClan.members = fromClan.members.filter(m => m !== mover.id);
            if (fromClan.leader === mover.id) {
              const next = others.filter(x => g.age(x) >= 16).sort((a, b) => g.age(b) - g.age(a))[0]
                || others.sort((a, b) => g.age(b) - g.age(a))[0];
              fromClan.leader = next ? next.id : null;
            }
          }
          mover.clan = toClan.id;
          if (!toClan.members.includes(mover.id)) toClan.members.push(mover.id);
          g.chronicle(Tt('{p1} ile {p2} evlendi.', { p1: husband.name, p2: wife.name }));
        }
      }
    }
  }
  killHero(h, cause) {
    const g = this.g;
    if (!h.alive) return;
    if (h.id === g.player?.successor) delete g.player.successor;
    if (h.governorOf) {
      const s = g.settlements[h.governorOf];
      if (s?.governor === h.id) s.governor = null;
      h.governorOf = null;
    }
    if (g.player) {
      if (g.player.companions) g.player.companions = g.player.companions.filter(id => id !== h.id);
      for (const [role, id] of Object.entries(g.player.roles || {})) if (id === h.id) g.player.roles[role] = null;
    }
    if (h.prisonerOf === 'player') g.player.prisonerHeroes = g.player.prisonerHeroes.filter(id=>id!==h.id);
    const captor = g.parties[h.prisonerOf];
    if (captor?.heroPrisoners) captor.heroPrisoners = captor.heroPrisoners.filter(id=>id!==h.id);
    h.prisonerOf = null;
    h.alive = false; h.deathDay = g.day; h.deathCause = cause;
    if (h.party) { const p = g.parties[h.party]; if (p && p.kind === 'lord') this.disband(p); }
    if (h.spouse) { const s = g.heroes[h.spouse]; if (s) s.spouse = null; }
    const c = g.clans[h.clan];
    let logged = false;
    // The player names an heir after death. An AI coronation here would
    // announce a different ruler before the succession screen opens.
    if (c && c.leader === h.id && h.id !== g.player?.heroId) {
      const living = c.members.map(id => g.heroes[id]).filter(x => x && x.alive).sort((a, b) => g.age(b) - g.age(a));
      const adults = living.filter(x => g.age(x) >= 16);
      const pool = adults.length ? adults : living; // QA-033: fall back to oldest living minor heir if no adult exists
      const heir = pool.find(x => x.father === h.id || x.mother === h.id) || pool[0] || null;
      if (heir) {
        c.leader = heir.id;
        g.chronicle(Tt('{p1} {p2} sebebiyle öldü. {p3} başına {p4} geçti.', { p1: h.name, p2: cause, p3: c.name, p4: heir.name }));
        logged = true;
      } else {
        c.leader = null;
        // Return orphaned fiefs to kingdom ruler clan so settlements never belong to a dead clan
        const k = g.kingdoms[c.kingdom];
        const rulerClan = k && g.clans[k.ruler];
        if (rulerClan && rulerClan !== c && c.fiefs?.length) {
          for (const fid of c.fiefs.slice()) { const fs = g.settlements[fid]; if (fs) g.setOwner(fs, rulerClan, true); }
        }
      }
    }
    if (!logged) g.chronicle(Tt('{p1} öldü ({p2}).', { p1: h.name, p2: cause })); // QA-096: always log heirless leader deaths
    if (!g.player) return;
    if (h.id === g.player.heroId) g.emit('playerDeath', h);
    else if (h.relation >= 20 || h.clan === g.player.clan) g.notify(Tt('{p1} hayatını kaybetti ({p2}).', { p1: h.name, p2: cause }), 'family', { type: 'hero', id: h.id }, h.clan === g.player.clan);
  }
}

export function recruitCost(id) { const t = TROOPS[id]; return t ? Math.round(10 * Math.pow(t.tier, 1.6) * (t.mounted ? 1.5 : 1)) + 10 : 20; }
export function stackFor(t) {
  const tr = TROOPS[t.id]; if (!tr) return null;
  return { id: t.id, name: tr.name, tier: tr.tier, cls: tr.cls, mounted: tr.mounted, hp: tr.hp, atk: tr.atk, def: tr.def, rng: tr.rng, spd: tr.spd, count: t.count, wounded: t.wounded || 0, culture: tr.culture };
}
// Parties that fought on one side share that side's casualty list, each losing in proportion to the men
// of that type it brought. Returns {killed, wounded} per party, in the order given.
export function shareCasualties(parties, result, side) {
  const lost = parties.map(() => ({ killed: 0, wounded: 0 }));
  for (const [id, c] of Object.entries(result.casualties?.[side] || {})) {
    // Garrisons and transferred companies may have several rows of the
    // same troop. The battle report groups them by troop ID.
    const held = [];
    parties.forEach((p,i) => {
      for (const st of p.troops) if (st.id === id && st.count > 0) {
        st.wounded ||= 0;
        held.push({i,st,fielded:st.count > st.wounded});
      }
    });
    const split = (n, room, take) => {
      let pool = held.reduce((a, h) => a + room(h.st), 0), left = Math.min(n || 0, pool);
      for (const h of held) { const r = room(h.st); if (!r) continue; const k = Math.round(left * r / pool); left -= k; pool -= r; take(h, k); }
    };
    split(c.killed, st => Math.max(0, st.count - (st.wounded || 0)), (h, k) => { h.st.count -= k; lost[h.i].killed += k; });
    const fit = held.reduce((n,h) => n + h.st.count - (h.st.wounded || 0), 0);
    split(c.captured, st => Math.max(0, st.count - (st.wounded || 0)), (h, k) => { h.st.count -= k; });
    if (c.captured > fit) split(c.captured - fit, st => st.count, (h,k) => { h.st.count -= k; });
    split(c.wounded, st => st.count - Math.min(st.wounded, st.count), (h, k) => { h.st.wounded += k; lost[h.i].wounded += k; });
    for (const {st,fielded} of held) {
      st.wounded = Math.min(st.wounded, st.count);
      if (fielded) st.xp = (st.xp || 0) + (result.xp?.[side]?.[id] || 0);
    }
  }
  for (const p of parties) p.troops = p.troops.filter(t => t.count > 0);
  return lost;
}
export function terrainFor(b) {
  return { plains: 'plains', steppe: 'steppe', desert: 'desert', oasis: 'desert', forest: 'forest', taiga: 'taiga', snow: 'snow', marsh: 'marsh', hills: 'hills', mountain: 'hills', beach: 'plains', river: 'plains', sea: 'plains' }[b] || 'plains';
}
export function partyName(g, p) {
  if (p.kind === 'player') return g.heroes[g.player.heroId]?.name || 'Sen';
  if (p.kind === 'lord') { const h = g.heroes[p.leader]; return h ? Tt('{p1} birliği', { p1: h.name }) : 'Soylu birliği'; }
  if (isWayfarer(p)) return wayfarerName(p);
  return p.name || { caravan: 'Kervan', villager: 'Köylüler', bandit: 'Haydutlar', deserter: 'Asker kaçakları', refugee: 'Göçmenler' }[p.kind] || 'Bölük';
}
