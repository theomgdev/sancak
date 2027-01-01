import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { addMonths, calendarDay, civilDate, dateParts, historyDay, SEASON_START } from '../src/sim/calendar.js';
import { serialize, deserialize } from '../src/sim/save.js';
import { pregnancyDay } from '../src/sim/dynasty.js';
import { festivalToday, upcomingFestivals } from '../src/sim/faith.js';
import { EdgePan } from '../src/render/edgePan.js';
import { CameraRig } from '../src/render/cameraRig.js';

test('civil dates roll over in January, with four distinct seasons and no missing days',()=>{
  const g=new Game(89);
  const months=Array(12).fill(0);
  for(let d=0;d<365;d++){
    const p=dateParts(d);
    assert.equal(p.dom,++months[p.month]);
    assert.equal(p.dos,d-SEASON_START[p.season]+1);
    assert.equal(addMonths(g,d,12),d+365);
    assert.equal(addMonths(g,d,-12),d-365);
    assert.equal(dateParts(d-365).year,p.year-1);
  }
  assert.deepEqual(months,[31,30,31,30,31,31,30,31,30,31,31,28]);
  assert.equal(civilDate(305),'31 Aralık 1084');
  assert.equal(civilDate(306,true),'1 January 1085');
  assert.equal(civilDate(addMonths(g,91,9)),'28 Şubat 1085');
  assert.equal(civilDate(-1),'28 Şubat 1084');
  assert.equal(civilDate(365),'1 Mart 1085');
});

test('old 84-day saves keep aged heroes, due dates, local market days and daily deadlines on subsequent loads',()=>{
  for(const day of [0,20,21,42,63,83,84,110,167,312]){
    const old = {v:2,seed:89,day,hour:22.5,heroes:{
      h:{id:'h',birthDay:day-25*84,alive:true,pregnantUntil:day+50,childFather:'p'},
      p:{id:'p',birthDay:day-50*84,alive:false,deathDay:day-5*84}
    },player:{heroId:'h',waitUntil:day*24+28},quests:[{due:day+2}],kingdoms:{r:{founded:-84}}};
    let g=deserialize(JSON.stringify(old));
    const first=calendarDay(g);
    for(let i=0;i<3;i++){
      g=deserialize(serialize(g));
      assert.equal(g.day,day);
      assert.equal(g.hour,22.5);
      assert.equal(g.player.waitUntil,day*24+28);
      assert.equal(g.quests[0].due-day,2);
      assert.equal(calendarDay(g),first);
      assert.equal(dateParts(first).season,Math.floor(day%84/21));
      assert.equal(g.age(g.heroes.h),25);
      assert.equal(g.age(g.heroes.p),45);
      assert.equal(historyDay(g,0),0);
      assert.equal(calendarDay(g,g.kingdoms.r.founded),-365);
      for(const {festival:f,inDays} of upcomingFestivals(g,['steppe']))
        assert.equal(festivalToday(g,'steppe',day+inDays).id,f.id);
    }
    pregnancyDay(g,g.heroes.h);
    assert.equal(g.player.familyMoments,undefined);
    g.day++; pregnancyDay(g,g.heroes.h);
    assert.equal(g.player.familyMoments[0].kind,'expecting');
    assert.equal(g.heroes.h.pregnantUntil-day,50);
    assert.equal(calendarDay(g),first+1);
  }
});

test('previewing the same decoded legacy save twice never converts founding dates or ages twice',()=>{
  for(const v of [1,2]){
    const snapshot={v,seed:89,day:84,hour:8,heroes:{h:{id:'h',alive:true,birthDay:-84}},
      player:{heroId:'h'},kingdoms:{r:{founded:-84}}};
    for(let n=0;n<2;n++){
      const g=deserialize(snapshot);
      assert.equal(g.age(g.heroes.h),2);
      assert.equal(calendarDay(g,g.kingdoms.r.founded),-365);
      g.player.gold=42;
      assert.equal(snapshot.player.gold,undefined);
      assert.equal(snapshot.kingdoms.r.founded,-84);
    }
  }
});

test('old enlisted saves shed manual camp orders without losing service or advancing time',()=>{
  const legacy={v:2,seed:89,day:23,hour:9,player:{partyId:'p',waiting:true,campSince:550,waitUntil:562,
    enlisted:{lord:'a',since:22,paid:3}},parties:{p:{id:'p',kind:'player',march:[[4,5]],target:{type:'point'}}}};
  let g=deserialize(JSON.stringify(legacy));
  for(let i=0;i<2;i++){
    assert.equal(g.player.waiting,false);
    assert.equal(g.player.waitUntil,0);
    assert.equal(g.player.campSince,0);
    assert.equal(g.parties.p.hidden,true);
    assert.equal(g.parties.p.path,null);
    assert.equal(g.parties.p.target,null);
    assert.deepEqual(g.player.enlisted,legacy.player.enlisted);
    assert.equal(g.day*24+g.hour,561);
    g=deserialize(serialize(g));
  }
});

test('edge motion is optional, waits for intent, protects hover and works with both map projections',()=>{
  for(const atlas of [true,false]){
    const camera={dist:100, keys:new Set(),goal:{x:0,y:0},yaw:0,_breakFollow(){this.free=true;}};
    const map=atlas?{...camera,cx:0,cy:0}:{rig:camera};
    const position=()=>atlas?map.cx:camera.goal.x;
    const e=new EdgePan(0);
    const tick=(n)=>{while(n--)e.update(map,.05);};
    e.point(999,300,1000,600); tick(20);
    assert.equal(position(),0);
    e.level=1; e.point(999,300,1000,600); tick(6);
    assert.equal(position(),0);
    tick(6); const start=position();
    assert.ok(start>0);
    tick(6); assert.ok(position()>2*start);
    const stop=position();
    map._hover={id:'town'}; tick(2); map._hover=null; tick(10);
    assert.equal(position(),stop);
  }
  const rig=new CameraRig(null,null);
  rig._key({key:'w'},true);
  rig._key({key:'w',target:{tagName:'SELECT'},ctrlKey:true},false);
  assert.equal(rig.keys.size,0);
  rig.planeHit=()=>({x:1e6,z:-1e6});
  rig._wheel({deltaY:-100,preventDefault(){}});
  assert.ok(rig.goal.length() < rig.dist*.1);
});

import { skyState } from '../src/render/sky.js';
import { lightingAt } from '../src/scenes/interior.js';

test('the same seasonal horizon drives the sky, watch and indoor daylight without a midnight jump',()=>{
  const g=new Game(89);
  let last;
  for(g.day=0;g.day<=365;g.day++){
    const sun=g.daylight;
    assert.ok(Math.abs(sun.weights.reduce((sum,x)=>sum+x,0)-1)<1e-8);
    if(last) {
      assert.ok(Math.abs(sun.rise-last.rise)<.05);
      assert.ok(Math.abs(sun.snowLine-last.snowLine)<.25);
      assert.ok(Math.hypot(...sun.weights.map((w,i)=>w-last.weights[i]))<.09);
    }
    const sky=h=>skyState(h,g.season,'clear',sun);
    assert.ok(Math.hypot(...sky(23.999).sunDir.map((x,i)=>x-sky(0).sunDir[i]))<.01);
    for(const h of [sun.rise-.1,sun.rise+.1,sun.set-.1,sun.set+.1]){
      g.hour=h;
      assert.equal(g.isNight,sky(h).sunElevation<0);
      assert.equal(g.isNight,lightingAt(h,'clear',true,sun).day<.5);
    }
    last=sun;
  }
});
