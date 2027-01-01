import test from 'node:test';
import assert from 'node:assert/strict';
import * as interior from '../src/scenes/interior.js';
import { BELLOWS, HAMMER, IMPACT } from '../src/scenes/figurePose.js';
import { roomConditions, ambientExpression } from '../src/scenes/roomMood.js';
import { profileTraits } from '../src/scenes/miniature.js';

const cultures = ['west', 'north', 'desert', 'highland', 'steppe', 'empire', 'forest'];
const figures = (role, n = 1) => Array.from({ length: n }, (_, i) => ({ id: role + i, role }));

test('room expressions reflect local setbacks and recovery without changing a cast or a gesture', () => {
  const village = { kind:'village', hearth:350, loyalty:50, raidedUntil:24 };
  const spirit = day => roomConditions(village, day).spirit;
  assert.ok(spirit(11) < spirit(21) && spirit(21) < spirit(24));
  assert.equal(spirit(24), 0);
  const town = { kind:'town', prosperity:3500, loyalty:50 };
  const feeling = fields => roomConditions({...town,...fields}, 25).spirit;
  assert.ok(feeling({loyalty:30}) < 0 && feeling({prosperity:7000}) > 0);
  assert.ok(feeling({siege:true}) < 0 && feeling({plague:{}}) < 0);
  assert.equal(feeling({plague:{immuneUntil:34}}), 0);
  assert.equal(roomConditions({}, 2).spirit, 0);

  const people = figures('commoner',8);
  const L = interior.layoutScene({kind:'tavern', seed:25, people, spirit:spirit(24)});
  const cast = () => [...L.people,...L.extras];
  const poses = () => cast().map(p => [p.id,p.x,p.y,p.action,interior.figurePose(p,2.4)]);
  const original = poses(), expressions = cast().map(p => p.expression);
  assert.ok(new Set(expressions).size >= 3);
  interior.relayoutPeople(L,people,spirit(11));
  assert.ok(!cast().some(p => p.expression === 'warm'));
  assert.notDeepEqual(cast().map(p=>p.expression),expressions);
  assert.deepEqual(poses(),original);
  interior.relayoutPeople(L,people,spirit(24));
  assert.deepEqual(cast().map(p=>p.expression),expressions);
});

test('a known face responds to the player across venues while a working smith stays intent', () => {
  const notable = {id:'n1',relation:5};
  for(const kind of ['market','village','tavern','smithy']) {
    const people = [{...notable,id:'n:n1',identity:notable.id,role:'notable'}];
    const L = interior.layoutScene({kind,seed:25,people,spirit:0});
    assert.equal(L.people[0].expression,ambientExpression(notable));
    for(const [relation,expected] of [[30,'warm'],[-30,'stern']]) {
      interior.relayoutPeople(L,[{...people[0],relation}]);
      assert.equal(L.people[0].expression,expected);
    }
  }
  const L = interior.layoutScene({kind:'smithy',people:figures('smith'),spirit:-1});
  assert.equal(L.people[0].expression,'intent');
  assert.equal(L.extras.find(p=>p.action==='pump').expression,'intent');
  for (const [mood,expected] of [['neşeli','warm'],['angry','stern'],['neutral','calm'],['sad','weary']]) {
    const person = interior.layoutScene({kind:'village',spirit:-1,people:[{id:'guest',mood}]}).people[0];
    assert.equal(person.expression,expected);
  }
  assert.equal(profileTraits({seed:8,genes:{mouthCurve:.5}}).lip,0);
});

test('profile accents follow the upper body light and stay subdued on distant figures', () => {
  const p = {x:200,y:700,h:262,lift:40,sc:1,facing:1};
  const L = {outdoor:false, lights:[
    {x:150,y:470,r:180,i:1,on:'day',warm:0},
    {x:235,y:470,r:150,i:1,on:'night',warm:1},
    {x:220,y:700,r:50,i:1,on:'always',warm:1}, // by the feet
  ]};
  const alpha = colour => Number(colour.match(/,([\d.]+)\)$/)[1]);
  for (const hour of [0,12]) {
    const lit = interior.lightingAt(hour);
    const light = actor => interior.figureLight(actor,L,lit);
    const key = light(p), extra = light({...p,dim:true});
    assert.equal(key.side,hour===12 ? -1 : 1);
    assert.deepEqual(light({...p,facing:-1}),{...key,side:-key.side});
    for (const [tone,limit] of [['glint',.24],['ink',.34]]) {
      assert.ok(alpha(key[tone])<=limit);
      assert.ok(alpha(extra[tone])>0 && alpha(extra[tone])<alpha(key[tone]));
    }
  }
});

test('room gestures keep both arms reachable and the head above the collar', () => {
  const actions = ['wait','gesture','drink','wipe','towel','lean','cross','play','hammer',
    'guard','staff','pump','slump','dice','idle'];
  const poses = {drink:'sit',dice:'sit',slump:'kneel',play:'sit'};
  for (const action of actions) for (const mood of ['sad','merry','neutral']) {
    const P = { action, pose:poses[action] || 'stand', [mood]:true,
      person:{role:'commoner'}, speed:1.15, phase:.07 };
    let prev;
    for (let frame=0;frame<=600;frame++) {
      const q = interior.figurePose(P,frame/60);
      const {hx,hy,lean,Sy,sN,sF,at,near,far} = q;
      assert.ok(Math.abs(hx-lean)<10 && Sy-hy>16 && Sy-hy<24,action+' neck');
      assert.ok(sN[0]<lean && sF[0]>lean,action+' shoulders');
      for (const [s,arm,goal,last] of [[sN,near,at.n,prev?.near],[sF,far,at.f,prev?.far]]) {
        const [x,y,u,v] = arm;
        assert.ok(Math.abs(Math.hypot(x-s[0],y-s[1])-44)<1e-6,action+' shoulder');
        assert.ok(Math.abs(Math.hypot(u-x,v-y)-42)<1e-6,action+' elbow');
        assert.ok(Math.hypot(u-goal[0],v-goal[1])<1e-6,action+' unreachable grip');
        if (last) assert.ok(Math.hypot(x-last[0],y-last[1])<12,action+' elbow jumped');
      }
      prev=q;
    }
  }
});

test('generated room casts reach their contacts in every culture', () => {
  const roles = 'commoner lord lady merchant innkeeper smith barber ruler attendant bard prisoner wanderer notable gambler guard priest'.split(' ');
  for (const kind of interior.KINDS) for (const culture of cultures) for (const seed of [2,25]) {
    const people = roles.map((role,i)=>({role,id:role+seed,mood:['sad','neutral','happy'][i%3]}));
    const L = interior.layoutScene({kind,culture,seed,people});
    for (const p of [...L.people,...L.extras]) for (let frame=0;frame<=300;frame+=15) {
      const {at,near,far} = interior.figurePose(p,frame/60);
      const error = Math.hypot(near[2]-at.n[0],near[3]-at.n[1],far[2]-at.f[0],far[3]-at.f[1]);
      if (!(error<1e-6)) assert.fail([kind,culture,seed,p.id,p.action,frame,error].join(' '));
    }
  }
});

test('smith clears the face, strikes the stock and keeps both hands on the bellows lever', () => {
  const L = interior.layoutScene({kind:'smithy',culture:'desert',seed:25,people:figures('smith',2)});
  const smith = L.people.find(p=>p.action==='hammer'), helper=L.people.find(p=>p.action==='pump');
  const anvil = L.props.find(p=>p.type==='anvil');
  assert.equal(smith.f,anvil.f,'no parallax drift');
  const {hingeX,hingeY} = BELLOWS;
  for (const reduced of [false,true]) for (let i=0;i<=300;i++) {
    const q=interior.figurePose(smith,i/60,reduced);
    const {at,hx,hy,near:[ex,ey,x,y]}=q;
    const t = Math.max(0,Math.min(1,((hx-ex)*(x-ex)+(hy-ey)*(y-ey))/(42*42)));
    assert.ok(Math.hypot(ex+t*(x-ex)-hx,ey+t*(y-ey)-hy)>25,'forearm crossed face');
    const phase=interior.hammerPhase(smith,q.tt);
    const dx=HAMMER.reach*Math.cos(at.angle), dy=HAMMER.reach*Math.sin(at.angle);
    const bottom = y+dy+HAMMER.halfHeight*Math.cos(at.angle)-HAMMER.halfWidth*Math.sin(at.angle);
    assert.ok(bottom<=at.target[1]+1e-6,'hammer sank into the anvil');
    if (phase>=IMPACT) {
      assert.ok(Math.abs(smith.x+(x+dx)*smith.sc-smith.strike.x)<1e-6);
      assert.ok(Math.abs(smith.y+bottom*smith.sc-smith.strike.y)<1e-6);
      assert.ok(Math.abs(smith.strike.y+HAMMER.stock*smith.sc-(anvil.y-anvil.h*.86))<1e-6);
    }
    const {near,far}=interior.figurePose(helper,i/60,reduced);
    const slope = a => (a[3]-hingeY)/(a[2]-hingeX);
    assert.ok(Math.abs(slope(near)-slope(far))<1e-6,'hand left the lever');
  }
});

test('the cleaning cloth touches the counter on either side of a tavern', () => {
  const sides = new Set();
  for (let seed=0;seed<12;seed++) {
    const L = interior.layoutScene({kind:'tavern',seed,people:figures('innkeeper')});
    const counter=L.props.find(p=>p.type==='counter'), P=L.people[0];
    sides.add(P.facing);
    assert.equal(P.f,counter.f);
    for (let i=0;i<150;i++) {
      const {near}=interior.figurePose(P,i/60);
      assert.ok(Math.abs(P.y+(near[3]+7)*P.sc-(counter.y-counter.h))<1e-6);
    }
  }
  assert.equal(sides.size,2);
});

test('loft hostess stands between her screen and ledger, with a supported candle by the bed', () => {
  const mirrors = new Set();
  for (const culture of cultures) for (let seed = 0; seed < 12; ++seed) {
    const L = interior.layoutScene({ kind: 'loft', culture, seed, people: figures('lady') });
    mirrors.add(L.mirror);
    const person = L.people[0];
    const desk = L.props.find(p => p.items === 'ledger');
    const screen = L.props.find(p => p.type === 'screen');
    assert.ok(person.z > screen.z && person.z < desk.z, 'occluded hostess');
    assert.ok(person.y - person.sc * 218 < desk.y - desk.h);
    const bed = L.props.find(p => p.type === 'bed');
    const candle = L.anims.find(a => a.type === 'candle' && a.y === bed.y);
    const stand = L.props.find(p => p.type === 'nightstand');
    assert.ok(stand && candle.x === stand.x && candle.wy === stand.y - stand.h && candle.f === stand.f);
  }
  assert.equal(mirrors.size, 2);
});

test('five stall keepers are framed under their canopies and in front of their stock', () => {
  for (const culture of cultures) {
    const L = interior.layoutScene({ kind: 'market', culture, people: figures('merchant', 5) });
    for (const person of L.people) {
      const back = L.props.find(p => p.type === 'stallBack' && p.y === person.y + 12 && Math.abs(p.x - person.x) < p.w / 2);
      assert.ok(back, 'separate back of stall');
      const front = L.props.find(p => p.type === 'stall' && p.x === back.x);
      assert.ok(back.z < person.z && person.z < front.z);
      assert.ok(back.y - back.h < person.y - person.sc * 265, 'hat below awning');
      assert.ok(front.f === back.f);
    }
  }
});

test('bath seats sit on a single bench, and every prisoner fits between the outer pillars', () => {
  for (const culture of cultures) {
    const L = interior.layoutScene({ kind: 'bath', culture, people: figures('merchant', 3) });
    const bench = L.props.find(p => p.type === 'bench');
    const seated = L.people.filter(p => p.y === bench.y + 1);
    assert.equal(seated.length, 2);
    assert.ok(seated.every(p => !p.seat), 'no duplicate seat');
    const D = interior.layoutScene({ kind: 'dungeon', culture, people: figures('prisoner', 3) });
    const bars = D.props.find(p => p.type === 'cellBars');
    for (const P of D.people) assert.ok(Math.abs(P.x - bars.x) + 46 * P.sc < bars.w / 2 - 22);
  }
});

test('the cup reaches the mouth without the elbow turning inside out', () => {
  for (const pose of ['sit', 'stand']) for (const sad of [false, true]) {
    const P = { pose, sad, speed: 1, merry: true, phase: 0, action: 'drink' };
    let prev;
    for (let i = 0; i <= 160; i++) {
      const { near, sN, hx, hy, nod, at } = interior.figurePose(P, i / 110);
      const [ex, ey, x, y] = near;
      assert.ok(ey > sN[1], 'elbow above shoulder');
      assert.ok(Math.abs(Math.hypot(ex - sN[0], ey - sN[1]) - 44) < 1e-6);
      assert.ok(Math.abs(Math.hypot(x - ex, y - ey) - 42) < 1e-6);
      if (prev) assert.ok(Math.hypot(ex - prev[0], ey - prev[1]) < 4, 'joint popped');
      prev = near;
      if (i === 80) {
        const lipX = x - 5 * Math.cos(at.tilt) - 14 * Math.sin(at.tilt);
        const lipY = y + 5 * Math.sin(at.tilt) - 14 * Math.cos(at.tilt);
        // Compare in the profile's own coordinates, including the sad head tilt.
        const dx = lipX-hx, dy = lipY-hy;
        assert.ok(Math.hypot(dx*Math.cos(nod)+dy*Math.sin(nod)-14,
          dy*Math.cos(nod)-dx*Math.sin(nod)-9.4) < .1);
      }
    }
  }
});

test('fingering hand slides along the lute neck and dice poses interpolate', () => {
  const P = { pose: 'sit', speed: 1, phase: 0 };
  let prev;
  for (let i = 0; i < 601; i++) {
    const { far, Sy } = interior.figurePose({ ...P, action: 'play' }, i / 60);
    const dx = far[2] - 12, dy = far[3] - Sy - 62;
    assert.ok(Math.abs(Math.atan2(dy, dx) + .55) < .001);
    assert.ok(Math.hypot(dx, dy) >= 32 && Math.hypot(dx, dy) <= 42);
    const { near } = interior.figurePose({ ...P, action: 'dice' }, i / 60);
    if (prev) assert.ok(Math.hypot(near[2] - prev[2], near[3] - prev[3]) < 5);
    prev = near;
  }
});

test('camp logs and temple benches support seated figures without duplicate benches', () => {
  for (const kind of ['camp', 'temple', 'bath', 'village']) {
    const L = interior.layoutScene({ kind });
    const seats = L.props.filter(p => ['bench', 'logSeat'].includes(p.type));
    assert.ok(seats.length);
    for (const seat of seats) {
      const sitter = L.slots.find(s => Math.abs(s.x - seat.x) < seat.w / 2 && s.y === seat.y + 1 && s.pose === 'sit');
      assert.ok(sitter && !sitter.seat);
      assert.ok(Math.abs(seat.h / seat.sc - 60) <= 2);
    }
  }
});

test('near awnings clear all five faces at both parallax extremes', () => {
  const L = interior.layoutScene({ kind: 'market', people: figures('merchant', 5) });
  const v = interior.makeView(1600, 900);
  for (const side of [-1, 1]) {
    v.panX = side * v.maxPanX;
    for (const p of L.people) {
      const face = interior.toScreen(v, p.f, p.x, p.y - 218 * p.sc);
      assert.deepEqual(interior.hitTest(L, v, face.x, face.y), { type: 'person', id: p.id });
      for (const canopy of L.props.filter(q => q.type === 'stallBack' && q.z > p.z)) {
        const rack = interior.toScreen(v, canopy.f, canopy.x, canopy.y);
        assert.ok(Math.abs(face.x - rack.x) / v.s > canopy.w * .59 + 22 * p.sc, p.id + ' obscured at pan ' + v.panX);
      }
    }
  }
});
