import test from 'node:test';
import assert from 'node:assert/strict';
import { previewAges } from '../src/ui/creator.js';
import { portraitGeometry, randomFaceForCreator, renderPortrait, setCanvasFactory } from '../src/gfx/portrait.js';
import { CULTURE_IDS } from '../src/data/cultures.js';

test('creator previews stay chronological even at the 38–40 year boundary', () => {
  for (let a = 18; a <= 40; a++) {
    const times = previewAges(a);
    assert.equal(times[0], a);
    assert.equal(times.length, 4);
    assert.ok(times.every((v, i) => Number.isInteger(v) && (i === 0 || v > times[i - 1])));
  }
});

// Record invalid arguments outside the renderer because it can catch drawing errors.
const issues = [];
function instrument(width, height) {
  const canvas = { width, height, depth: 0, calls: 0, arcs: [], topCurves: [] };
  const grad = { addColorStop(pos) { if (!(pos >= 0 && pos <= 1)) issues.push('stop'); } };
  const context = new Proxy({
    canvas,
    save() { canvas.depth++; },
    restore() { if (--canvas.depth < 0) issues.push('unbalanced restore'); },
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
  }, { get(obj, key) {
    if (key in obj) return obj[key];
    return (...args) => {
      canvas.calls++;
      if (args.some(v => v == null || (typeof v === 'number' && !Number.isFinite(v)))) issues.push(key);
      if (key === 'ellipse' && (args[2] < 0 || args[3] < 0)) issues.push(key);
      if (key === 'ellipse' && args[3] > 10) canvas.arcs.push(args);
      if (key === 'bezierCurveTo' && args[5] < 10) canvas.topCurves.push(args);
      if (key === 'arc' && args[2] < 0) issues.push(key);
      return grad;
    };
  } });
  canvas.getContext = () => context;
  return canvas;
}
setCanvasFactory(instrument);

test('a desert ruler has headroom above the turban even with the longest face', () => {
  for (const yaw of [-.35,0,.35]) {
    const genes = {...randomFaceForCreator(45,'desert',false), yaw, faceL:1};
    const opts = {age:41, female:false, size:295, attire:{tier:3,ruler:true}};
    const G = portraitGeometry(genes,opts);
    const cv = renderPortrait(genes,opts);
    const dome = cv.topCurves.find(([, , , , x]) => x === G.ccx+1);
    assert.ok(dome && dome[5] >= 4, 'turban crest is inside the frame');
  }
});

test('hood lining follows the entire opening on both turns, above and below the temples', () => {
  for (const yaw of [-.35,.35]) {
    const genes = {...randomFaceForCreator(43,'forest',false), yaw, faceW:1};
    const opts = {age:24, female:false, size:295, attire:{tier:0}};
    const G = portraitGeometry(genes,opts);
    const cv = renderPortrait(genes,opts);
    const window = cv.arcs.filter(([x]) => x === G.fx(0,.55));
    const [lining, opening] = window;
    assert.ok(lining && opening);
    assert.equal(lining[1],opening[1]);
    assert.ok(lining[2] >= opening[2] && lining[3] >= opening[3]);
    assert.equal(lining[6]-lining[5],Math.PI*2);
  }
});

test('north 25 and thin hairstyles use the same cranial arc underneath the hair', () => {
  for (const style of ['braids','queue','cropped','short','long','curly']) {
    for (const yaw of [-.35,0,.35]) {
      const g = {...randomFaceForCreator(25,'north',false), yaw, hairStyle:style};
      const opts = {age:80, female:false, bareHead:true, size:340};
      const G = portraitGeometry(g,opts);
      const cv = renderPortrait(g,opts);
      const crown = cv.arcs.filter(([x,y]) => x===G.ccx && y===G.ccy);
      assert.ok(crown.some(([,,w,h,,start,end]) => w===G.crx && h===G.cry &&
        start===Math.PI && end===2*Math.PI), 'skin follows the ellipse');
      assert.ok(crown.some(([,,w,h,,start,end]) => w>G.crx && h>G.cry &&
        start>2 && start<4 && end>5.5), style+' covers both temples');
    }
  }
});

test('opposite turns mirror landmarks and keep both irises inside their lids', () => {
  const close = (a,b) => assert.ok(Math.abs(a-b)<1e-7, a+' versus '+b);
  for (const culture of CULTURE_IDS) for (const female of [true,false]) {
    for (const age of [4,22,48,80]) for (const yaw of [.05,.19,.35]) {
      const g = randomFaceForCreator(25+age,culture,female);
      const pose = angle => portraitGeometry({...g,yaw:angle},{age,female});
      const l=pose(-yaw), r=pose(yaw);
      for (const key of ['mcx','ccx','ncx']) close(l[key]+r[key],100);
      for (const s of [-1,1]) {
        close(l.ala(s)+r.ala(-s),100);
        close(l.halfLip(s),r.halfLip(-s));
        close(l.jawX(s)+r.jawX(-s),100);
      }
      for (const t of [0,.5,1]) close(l.ridge(t)+r.ridge(t),100);
      for (const [i,e] of l.eyes.entries()) {
        const mirror = r.eyes[1-i];
        close(e.x+mirror.x,100);
        close(e.iris+mirror.iris,100);
        close(e.w,mirror.w);
        assert.ok(Math.abs(e.iris-e.x) < e.w*.5);
      }
      assert.ok(r.eyes[0].w>r.eyes[1].w && r.halfLip(-1)>r.halfLip(1));
      assert.ok(r.ridge(1)>r.mcx && r.mcx>r.ccx);
    }
  }
});

test('editing hair cannot return a cached portrait with headwear or change the saved face', () => {
  const g = randomFaceForCreator(2, 'desert', true);
  const original = structuredClone(g);
  const opts = { size: 440, age: 24 };
  const dressed = renderPortrait(g, opts);
  const bare = renderPortrait(g, { ...opts, bareHead: true });
  assert.notEqual(dressed, bare);
  assert.notEqual(dressed.calls, bare.calls, 'the scarf was removed for the hair editor');
  assert.equal(renderPortrait(g, opts), dressed);
  assert.deepEqual(g, original);
});

test('portraits keep balanced transforms and finite drawing coordinates at extreme yaw and ages', () => {
  let i = 0;
  for (const c of CULTURE_IDS) for (const female of [false, true]) for (const age of [1, 19, 40, 88]) {
    const g = randomFaceForCreator(++i, c, female);
    for (const sign of [-1, 1]) {
      const cv = renderPortrait({ ...g, yaw: sign * .35, tilt: sign * .08, faceW: +(sign > 0), faceL: +(sign < 0) },
        { age, size: 200, attire: { tier: i % 7 }, mood: sign < 0 ? 'angry' : 'happy' });
      assert.equal(cv.depth, 0, c + ' ' + age);
      assert.ok(cv.calls > 300, 'portrait completed');
      assert.deepEqual(issues, []);
    }
  }
});
