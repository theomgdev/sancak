import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarDay, daylightAt } from '../src/sim/calendar.js';
import { Game } from '../src/sim/game.js';
import { createPlayer } from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { fieldHours, fieldWork, nightJob, nightOf, isDay, isNight } from '../src/sim/livelihood.js';
import { bridgeWorkHours } from '../src/ui/settlement.js';
import { lightingAt, timeLabel, layoutScene } from '../src/scenes/interior.js';

test('work, venue clock and visible sun agree at both boundaries every day', () => {
  const g = new Game(25);
  for (g.day=0;g.day<365;g.day++) {
    const {rise,set} = g.daylight;
    for (const [hour,day] of [[rise-1e-6,false],[rise,true],[set-1e-6,true],[set,false]]) {
      g.hour = hour;
      assert.equal(isDay(g),day);
      assert.equal(isNight(g),!day);
      assert.equal(nightOf(g),hour < rise ? g.day-1 : g.day);
      const scene = lightingAt(hour,'clear',false,g.daylight);
      assert.equal(scene.sunUp,day);
      assert.equal(timeLabel(hour,g.daylight).startsWith('Gece'),!day);
    }
  }
  const summer = daylightAt(112), winter = daylightAt(295);
  assert.equal(timeLabel(5.5,summer),'Şafak · 05:30');
  assert.equal(timeLabel(5.5,winter),'Gece · 05:30');
  assert.equal(timeLabel(18,summer),'Akşam · 18:00');
  assert.equal(timeLabel(18,winter),'Gece · 18:00');
  assert.ok(lightingAt(18,'clear',true,summer).day>.98);
  assert.ok(lightingAt(18,'clear',true,winter).day<.03);
  assert.equal(layoutScene({timeOfDay:winter.rise,daylight:winter}).timeOfDay,winter.rise);
});

test('late shifts stop at dusk, pay pro rata and cannot be farmed after reloading', () => {
  const g = new Game(99);
  g.ensureRealmsAround(0,0);
  const village = Object.values(g.settlements).find(s=>s.kind==='village');
  createPlayer(g,{name:'Hasat',culture:village.culture,x:village.x,y:village.y,gold:500});
  g.day=112; g.hour=18;
  const full = {...g, season:g.season, daylight:{rise:5,set:22}, hour:14};
  // Same roll and workers. Change only the harvest's available daylight.
  const sample = light => fieldWork({...full,player:{...g.player},daylight:light},{...village,notables:[]});
  const long = sample(full.daylight), half = sample({rise:5,set:18});
  assert.equal(long.hours,8);
  assert.equal(half.hours,4);
  assert.equal(half.xp*2,long.xp);
  assert.ok(Math.abs(half.gold*2-long.gold)<=1);
  const before = village.notables.map(n=>n.relation);
  const r = fieldWork(g,village);
  assert.equal(r.hours,2.5);
  assert.equal(g.hour+r.hours,g.daylight.set);
  assert.deepEqual(village.notables.map(n=>n.relation),before);
  const back=deserialize(serialize(g));
  assert.equal(fieldWork(back,back.settlements[village.id]).tired,true);
  back.day=295; back.hour=15;
  assert.equal(fieldHours(back),0);
  assert.equal(fieldWork(back,back.settlements[village.id]),null);
  assert.equal(back.player.fieldWork[village.id],112);
});

test('a night shift stays spent into January and before the next March dawn', () => {
  const g = new Game(99);
  g.ensureRealmsAround(0,0);
  const town = Object.values(g.settlements).find(s=>s.kind==='town');
  createPlayer(g,{name:'Gece',culture:town.culture,x:town.x,y:town.y,gold:500});
  for(const d of [305,364]){
    g.day=d; g.hour=g.daylight.set;
    assert.ok(nightJob(g,town,'waylay'));
    const back=deserialize(serialize(g));
    back.day++; back.hour=back.daylight.rise-.1;
    const place=back.settlements[town.id];
    assert.ok(nightJob(back,place,'waylay').tired);
    back.hour=back.daylight.rise;
    assert.equal(nightJob(back,place,'waylay'),null);
  }
});

test('bridge repair reaches the first light of the contracted morning even on a migrated clock', () => {
  for(const offset of [0,173]) for(const date of [112,295,305,364]) for(const hour of [0,1.99,2,12,23.99]){
    const g={calendarOffset:offset,day:date-offset,hour};
    const finish=hour+bridgeWorkHours(g), tomorrow=Number(hour>=2);
    assert.equal(Math.floor(finish/24),tomorrow);
    const rise=daylightAt(calendarDay(g)+tomorrow).rise;
    assert.ok(finish%24>=rise-1e-9 && finish%24<rise+1/60);
  }
});
