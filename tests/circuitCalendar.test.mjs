import './helpers/fake-dom.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { createPlayer } from '../src/sim/player.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { calendarDay, dateParts, daylightAt, migrateCalendar, DAYS_PER_YEAR } from '../src/sim/calendar.js';
import { circuit, circuitDay, circuitTourney, entered, register, settleCircuit, standings } from '../src/sim/circuit.js';
import { festivalAt, joinFeast } from '../src/sim/faith.js';
import { createTourney, PERIOD_DAYS } from '../src/sim/tourney.js';
import { setLang } from '../src/i18n/index.js';
import { circuitPage } from '../src/ui/circuit.js';
import { arenaLight } from '../src/scenes/tourneyScene.js';

function campaign() {
  const g = new Game(777);
  createPlayer(g,{ name:'Alp', culture:'steppe', x:0, y:0, gold:3000 });
  for (let i=0; i<4; i++) {
    const id='town'+i;
    g.settlements[id]={id, name:id, kind:'town', culture:'steppe', x:i, y:0, tournamentDay:16-i};
  }
  return g;
}

function oldStops(day,phase) {
  const startYear=Math.floor(day/84)*84;
  return Array.from({length:4},(_,i)=>{
    const start=startYear+21*i+(21-phase(i))%21;
    const end=Math.min(start+4,startYear+84);
    return { town:'town'+i, start, end, final:i===3, ...(end<=day ? { champ:'Alp', points:{ me:10 } } : {}) };
  });
}

test('each cutover day and every town phase keeps the open window and moves unplayed legs into season',()=>{
  for (let day=168;day<252;day++) for (let phase=0;phase<21;phase++) {
    const stops=oldStops(day,()=>phase);
    const g={day, heroes:{}, kingdoms:{}, player:{circuit:{year:2,stops}}, settlements:{}};
    for (const s of stops) g.settlements[s.town]={tournamentDay:phase};
    const old=stops.map(s=>({...s}));
    migrateCalendar(g);
    const c=circuit(g);
    for (const [i,s] of c.stops.entries()) {
      if (old[i].start<=day) {
        assert.equal(s.start,old[i].start);
        assert.equal(s.end,old[i].end);
        assert.equal(s.champ,old[i].champ);
      } else {
        assert.equal(dateParts(calendarDay(g,s.start)).season,i);
        assert.equal((s.start+phase)%PERIOD_DAYS,0);
        assert.equal(s.end-s.start,4);
        assert.ok(calendarDay(g,s.end)<=3*DAYS_PER_YEAR);
      }
      if (i) assert.ok(c.stops[i-1].end<=s.start);
    }
  }
});

test('a legacy bracket keeps scores, supporters, an active entry and future hosts across save and next day',()=>{
  let g=campaign();
  const c=circuit(g);
  g.day=28;
  c.stops=oldStops(g.day,i=>16-i);
  delete c.yearDays;
  c.fans=45;
  const summer=g.settlements.town1;
  assert.ok(register(g,createTourney(g,summer,{luck:9})));
  const legacy=JSON.parse(serialize(g));
  delete legacy.calendarOffset;
  g=deserialize(legacy);
  const route=circuit(g);
  assert.deepEqual(route.stops.map(s=>s.town),c.stops.map(s=>s.town));
  assert.equal(route.fans,45);
  assert.equal(standings(g)[0].points,10);
  assert.ok(entered(g,summer));
  const starts=route.stops.map(s=>s.start);
  assert.equal(starts[1],27);
  assert.equal(dateParts(calendarDay(g,starts[3])).season,3);
  g=deserialize(serialize(g));
  g.day++; circuitDay(g);
  assert.deepEqual(circuit(g).stops.map(s=>s.start),starts);
  assert.ok(entered(g,summer));
  g.day=starts[2]; circuitDay(g);
  const town=g.settlements.town2;
  const T=circuitTourney(g,town,createTourney(g,town,{luck:7}));
  assert.equal(T.stop,g.player.circuit.stops[2]);
  assert.ok(register(g,T));
});

test('civil January does not reset the field and 1 March rolls it over exactly once',()=>{
  const g=campaign(), c=circuit(g);
  c.fans=100;
  g.day=306; circuitDay(g);
  assert.equal(circuit(g),c);
  const winner=c.stops[3].champ;
  assert.ok(winner);
  g.day=DAYS_PER_YEAR; circuitDay(g);
  const next=circuit(g);
  assert.equal(next.year,1);
  assert.equal(next.fans,80);
  assert.equal(next.last,winner);
  g.day++; circuitDay(g);
  assert.equal(circuit(g),next);
  assert.equal(next.fans,80);
});

test('a feast and a tournament on the same day each remember admission independently',()=>{
  let g=campaign();
  for (const town of Object.values(g.settlements)) town.tournamentDay=14;
  const first=circuit(g).stops[0], town=g.settlements[first.town];
  g.day=first.start;
  const feast=festivalAt(g,town);
  assert.equal(feast.id,'kimiz');
  assert.ok(joinFeast(g,town,feast).ok);
  const T=circuitTourney(g,town,createTourney(g,town,{luck:86}));
  assert.equal(T.stop,first);
  assert.ok(register(g,T));
  assert.ok(settleCircuit(g,T,true));
  const gold=g.player.gold;
  g=deserialize(serialize(g)); g.day++; circuitDay(g);
  const host=g.settlements[first.town];
  assert.equal(festivalAt(g,host).id,feast.id);
  assert.equal(joinFeast(g,host,feast).ok,false);
  assert.equal(register(g,createTourney(g,host,{luck:17})),false);
  assert.equal(g.player.gold,gold);
});

test('a new ledger opened after migration dates simulated past events on the civil axis',()=>{
  const g=campaign();
  g.day=52; migrateCalendar(g);
  for (const town of Object.values(g.settlements)) town.tournamentDay=g.calendarOffset%PERIOD_DAYS;
  const c=circuit(g);
  assert.equal(calendarDay(g,c.stops[0].start),0);
  try {
    for (const lang of ['tr','en']) {
      setLang(lang);
      const root=document.createElement('section');
      circuitPage({g},root,()=>{});
      assert.ok(root.textContent.includes(lang==='tr' ? '1–4 Mart 1084' : '1–4 March 1084'));
    }
  } finally { setLang('tr'); }
});

test('arena torches and shadows follow the campaign sun, with continuous twilight at the same civil time',()=>{
  const summer=daylightAt(112), winter=daylightAt(295);
  assert.ok(arenaLight(19,summer).sun>.8);
  assert.ok(arenaLight(19,winter).night>.9);
  for (const season of [summer,winter]) {
    assert.equal(arenaLight((season.rise+season.set)/2,season).sun,1);
    assert.equal(arenaLight(0,season).night,1);
    for (const t of [season.rise,season.set]) {
      assert.ok(Math.abs(arenaLight(t-.01,season).sun-arenaLight(t+.01,season).sun)<.01);
    }
  }
  assert.equal(arenaLight(12).hour,12);
});
