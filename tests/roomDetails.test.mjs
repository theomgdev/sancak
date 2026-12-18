import test from 'node:test';
import assert from 'node:assert/strict';
import { createRenderer, layoutScene } from '../src/scenes/interior.js';

test('workstations keep their attendants even with higher-ranked visitors', () => {
  for (let seed=0;seed<20;seed++) {
    const people=[{id:'guest',role:'ruler'},{id:'master',role:'smith'}];
    for (const named of [false,true]) {
      if (named) people.push({id:'helper',role:'commoner'});
      const L=layoutScene({kind:'smithy',seed,people});
      const helpers=[...L.people,...L.extras].filter(p=>p.action==='pump');
      assert.equal(helpers.length,1);
      assert.equal(helpers[0].id,named?'helper':'~bellows');
    }
    const bath=layoutScene({kind:'bath',seed,people:['x:barber','x:attendant'].map(id=>({id,role:'commoner'}))});
    assert.equal(bath.people.find(p=>p.id==='x:attendant').action,'towel');
    assert.equal(bath.people.find(p=>p.id==='x:barber').action,'gesture');
  }
});

test('smoke starts at the roof vent for low, pitched and mirrored village houses', () => {
  for (const [culture,rise] of Object.entries({north:.8,steppe:.92,desert:.7,west:.98,forest:.98,empire:.98,highland:.98})) {
    const room = layoutScene({kind:'village',culture,seed:25});
    const smoke = room.emitters.filter(e=>e.type==='smoke');
    for (const hut of room.props.filter(p=>p.type==='hut')) {
      const x = hut.x + (culture==='steppe' ? 0 : (hut.flip ? -.22 : .22) * hut.w);
      assert.ok(smoke.some(e=>e.x===x && e.y===hut.y-hut.h*rise && e.f===hut.f), culture);
    }
  }
});

test('no feast candle occupies a plate, even as wealth changes the number of courses', () => {
  for (let i = 0; i <= 100; i++) {
    const hall = layoutScene({kind:'hall', wealth:i/100, seed:25});
    const table = hall.props.find(p => p.items === 'feast');
    const candles = hall.anims.filter(a => a.type === 'candle' && a.y === table.y);
    const n = Math.round(4 + hall.rich * 5);
    assert.equal(candles.length, hall.rich > .5 ? 4 : 2);
    assert.equal(new Set(candles.map(a => a.x)).size, candles.length);
    for (const candle of candles) {
      assert.ok(Math.abs(candle.x - table.x) < .43 * table.w);
      for (let j = 0; j < n; j++) {
        const x = table.x + (j / (n - 1) - .5) * .86 * table.w;
        assert.ok(Math.abs(x - candle.x) > .044 * table.w);
      }
    }
  }
});

test('the standard pole clears both the camp guard and his spear', () => {
  const camp = layoutScene({kind:'camp', people:[{role:'guard',id:'g'},{role:'lord',id:'l'}]});
  const guard = camp.people.find(p=>p.id==='g');
  const flag = camp.anims.find(a=>a.type==='flag');
  assert.ok(flag.x-guard.x > 65*guard.sc);
});

test('arena neighbours have shoulder room and the box has seats', () => {
  for (let seed = 1; seed <= 64; seed++) {
    const arena = layoutScene({kind:'arena', seed, wealth:1});
    let prev;
    for (const h of arena.crowd) {
      assert.ok(h.dye >= 0 && h.dye < 4);
      if (prev && prev.y === h.y) assert.ok(h.x - prev.x > 17 * (prev.s + h.s));
      prev = h;
    }
    const box = arena.slots.filter(s => s.lift === 200);
    assert.equal(box.length, 2);
    assert.ok(box.every(s => s.seat === 'stool'));
  }
});

test('spectator artwork is cached per lighting pass and released on scene close', () => {
  const makeCanvas = (width, height) => {
    const ctx = new Proxy({
      createLinearGradient: () => ({addColorStop(){}}),
      createRadialGradient: () => ({addColorStop(){}}),
      createImageData: (w,h) => ({data:new Uint8ClampedArray(w*h*4)}),
    }, {get: (obj,k) => obj[k] ?? (()=>{})});
    return ctx.canvas = {width, height, getContext:()=>ctx};
  };
  const ctx = makeCanvas(800,450).getContext();
  const room = createRenderer(layoutScene({kind:'arena', seed:25}), {makeCanvas});
  room.resize(800,450);
  room.frame(ctx);
  const atlas = room.spectators;
  assert.ok(atlas);
  const blits = [];
  ctx.drawImage = (source,x,y,w,h,...dest) => {
    if (source !== atlas) return;
    assert.ok(x >= 0 && y >= 0 && x+w <= atlas.width && y+h <= atlas.height);
    assert.ok(Math.abs(w/dest[2]-h/dest[3]) < 1e-9, 'cheering must not stretch faces');
    assert.ok(y%120+h <= 120, 'never pull the next row into a cheer');
    blits.push(dest);
  };
  for (let i=0;i<30;i++) room.frame(ctx);
  assert.equal(blits.length, room.L.crowd.length*30);
  room.setTime(23);
  room.frame(ctx);
  assert.ok(room.spectators && room.spectators !== atlas);
  room.destroy();
  assert.equal(room.spectators, null);
});
