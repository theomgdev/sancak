import test from 'node:test';
import assert from 'node:assert/strict';
import { curtainTiles } from '../src/scenes/battleScene.js';
import { fieldFrame, fieldMesh, standardBearer, standardRanks } from '../src/scenes/fieldRelief.js';
import { COVERS, pickCover, camera } from '../src/ui/titleScene.js';
import { shower, listeningDistance } from '../src/audio/audio.js';

test('relief is seeded, indices fit 16 bits and gameplay lanes stay flat', () => {
  const rect = { x: -360, y: -180, w: 2120, h: 1340 };
  const { xyz, faces, elevation } = fieldMesh(12345, 'hills', rect);
  assert.deepEqual(xyz, fieldMesh(12345, 'hills', rect).xyz);
  assert.ok(xyz.length / 3 < 65536);
  assert.equal(faces.at(-2), xyz.length / 3 - 1);
  assert.ok(faces.every(i => 3 * i < xyz.length));
  let highest = 0;
  for (let i = 0; i < xyz.length; i += 3) {
    const x = xyz[i], y = xyz[i+1], z = xyz[i+2];
    if (x >= 85 && x <= 1315 && y >= 120 && y <= 800) assert.equal(Math.abs(z), 0);
    highest = Math.max(highest, z);
  }
  assert.ok(highest > 60);
  for (let i = 0; i <= 320; i++) assert.equal(Math.abs(elevation(rect.x + rect.w*i/320, rect.y+rect.h)), 0);
  for (let i = 0; i < xyz.length; i+= 3*97) {
    assert.ok(Math.abs(elevation(xyz[i],xyz[i+1]) - xyz[i+2]) < .02);
  }
});

test('camera follows active formations without chasing a routed detachment', () => {
  const ranks = [300, 600].map(ay => ({ ax: 710, ay, w: 140, d: 42 }));
  const get = () => fieldFrame(ranks, 1600, 900, .6);
  const a = get();
  assert.equal(a.x, 710);
  assert.ok(a.z > 1.8 && a.z <= 3.6);
  ranks.push({ ax: -100, ay: -100, routing: true });
  assert.deepEqual(get(), a);
  ranks[1].ay -= 200;
  assert.ok(get().z > a.z);
  for (const v of ranks) v.gone = true;
  assert.equal(get(), null);
});

test('planning frame fits the actual space between army plates and cards, including elevated ranks', () => {
  for (const [width, height, top, bottom] of [[1024,768,150,515], [1920,1080,154,820], [390,844,205,540]]) {
    const ranks = [{ ax: 700, ay: 184, d: 72, w: 260 }, { ax: 700, ay: 292, d: 10, w: 1160, onWall: true },
      { ax: 692, ay: 710, d: 54, w: 360 }];
    const pitch = .6;
    const f = fieldFrame(ranks, width, height, pitch, { top, bottom, wall: 46 });
    for (const r of ranks) {
      const y = height * .53 + ((r.ay - f.y) * pitch - (r.onWall ? 46 : 0)) * f.z;
      assert.ok(y - (r.d * pitch / 2 + 42) * f.z >= top - .01);
      assert.ok(y + (r.d * pitch / 2 + 4) * f.z <= bottom + .01);
      assert.ok((Math.abs(r.ax - f.x) + r.w / 2 + 20) * f.z <= width / 2);
    }
  }
});

test('a banner follows a living bearer in the rear rank, including when the formation breaks', () => {
  const front = { st: 0, ox: 0, oy: -6 }, rear = { st: 0, ox: 1, oy: 6 };
  const rank = { dir: -1, d: 18, sprites: [front, rear, { st: 2, ox: 0, oy: 6 }] };
  assert.equal(standardBearer(rank), rear);
  rear.st = 1;
  assert.equal(standardBearer(rank), front);
  front.st = 3;
  assert.equal(standardBearer(rank), null);
});

test('small contingents sharing a class do not form a wall of identical banners', () => {
  const rank = (cls, ...states) => ({ cls, sprites: states.map(st => ({ st })) });
  const a = rank('inf',0,1,2), b = rank('inf',0,0), c = rank('arc',0);
  assert.deepEqual(standardRanks([a,b,c]), [b,c]);
  b.routing = true;
  assert.deepEqual(standardRanks([a,b,c]), [a,c]);
  a.sprites[0].st = 2;
  assert.deepEqual(standardRanks([a,b,c]), [c]);
});

test('rain relents even at a fixed hour, shelter and music do not depend on zoom', () => {
  for (let start = 0; start < 150; start++) {
    const samples = Array.from({ length: 45 }, (_, i) => shower(start + i * .5));
    assert.ok(Math.min(...samples) < .16 && Math.max(...samples) > .57);
    assert.ok(samples.every(n => n > 0 && n <= 1));
  }
  for (const k of ['hall', 'battle', 'market', 'tavern', null]) assert.equal(listeningDistance(880, k), 1);
  assert.equal(listeningDistance(160, 'map'), 1);
  assert.ok(listeningDistance(32, 'map') > 1);
  assert.ok(listeningDistance(880, 'map') < .5);
  assert.equal(listeningDistance(NaN, 'map'), 1);
});

test('the cover draw is reproducible and never repeats the previous title', () => {
  assert.equal(new Set(COVERS).size,10);
  for(const previous of COVERS) {
    const seen=new Set();
    for(let i=0;i<200;i++) {
      const id=pickCover(i,previous);
      assert.equal(id,pickCover(i,previous));
      assert.notEqual(id,previous);
      assert.ok(COVERS.includes(id));
      seen.add(id);
    }
    assert.equal(seen.size,9);
  }
});

test('no parallax plate exposes the canvas edge during a long idle menu', () => {
  for(let t=0;t<3600;t+=.31)for(const d of [1,6,17]){
    const {dx,dy,zoom}=camera(t,d);
    assert.ok(dx<=1160*(zoom-1) && -dx<=440*(zoom-1));
    assert.ok(dy<=480*(zoom-1) && -dy<=420*(zoom-1));
  }
});

test('wall masonry tracks the gate through a pan at any zoom, including partial end tiles', () => {
  for (const z of [.47, 1, 2.1, 3.9]) {
    const x=-410*z, end=x+2120*z;
    for(const offset of [-64,-1,0,1,82]){
      const tiles=curtainTiles(x+offset,end+offset,z,9999);
      assert.ok(tiles[0][0]<=0 && tiles[0][0]+tiles[0][1]>0);
      for(const [u,w] of tiles) {
        const index=(u-x-offset)/(240*z);
        assert.ok(Math.abs(index-Math.round(index))<1e-6);
        assert.ok(w>0 && w<=240*z);
      }
      assert.ok(Math.abs(tiles.at(-1)[0]+tiles.at(-1)[1]-end-offset)<1e-6);
    }
  }
  assert.deepEqual(curtainTiles(-200,500,0,900),[]);
});
