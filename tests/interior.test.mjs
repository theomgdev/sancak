// Node tests for src/scenes/interior.js — run: node tests/interior.test.mjs
// Pure layout/lighting/picking checks, plus smoke runs of the renderer and of openInterior
// against a mock 2D context and a tiny fake DOM (there is no browser here).
import test from 'node:test';
import assert from 'node:assert/strict';
import { profilePainter, profileTraits } from '../src/scenes/miniature.js';
import { skinColor } from '../src/gfx/portrait.js';

const M = await import('../src/scenes/interior.js');
const CULTURES = ['steppe', 'north', 'west', 'desert', 'empire', 'forest', 'highland'];
const ROLES = ['ruler', 'lord', 'lady', 'innkeeper', 'smith', 'bard', 'merchant', 'guard', 'prisoner', 'gambler', 'notable', 'wanderer', 'commoner', 'priest'];

test('scrubbing the studio replays weather and sparks silently, independent of frame order', () => {
  for (const kind of ['market','smithy']) {
    let sounds = 0;
    const L = M.layoutScene({ kind, seed:25, weather:'storm', people:[{ id:'smith',role:'smith' }] });
    const R = M.createRenderer(L, { makeCanvas:mockCanvas, onStrike:() => sounds++ });
    const ctx = mockCanvas(960,540).getContext('2d');
    R.resize(960,540,1);
    const snapshot = () => JSON.stringify([R.wx, R.parts, R.lightning, R.strikes]);
    R.preview(ctx,244);
    const expected = snapshot();
    if (kind === 'market') assert.ok(R.wx.length > 0 && R.lightning > 0);
    if (kind === 'smithy') assert.ok(R.strikes > 0);
    R.preview(ctx,58);
    assert.notEqual(snapshot(),expected);
    R.preview(ctx,244);
    assert.equal(snapshot(),expected);
    assert.equal(sounds,0);
    R.destroy();
  }
});

// ---------------------------------------------------------------------------------------------
// mock canvas: a Proxy 2D context that rejects the inputs real browsers reject
function mockCanvas(w, h) {
  const stats = { calls: 0 };
  const grad = {
    addColorStop(o, c) {
      if (!Number.isFinite(o) || o < 0 || o > 1) throw new Error('bad colour stop offset ' + o);
      if (typeof c !== 'string' || /NaN|undefined|Infinity/.test(c)) throw new Error('bad colour stop ' + c);
    },
  };
  const fin = (name, a) => { for (const v of a) if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`non-finite argument to ${name}: ${a.join(',')}`); };
  const target = {
    stats,
    createLinearGradient: (...a) => { fin('createLinearGradient', a); return grad; },
    createRadialGradient: (...a) => { fin('createRadialGradient', a); if (a[2] < 0 || a[5] < 0) throw new Error('negative gradient radius'); return grad; },
    createPattern: () => ({}),
    createImageData: (iw, ih) => ({ width: iw, height: ih, data: new Uint8ClampedArray(iw * ih * 4) }),
    measureText: () => ({ width: 10 }),
    drawImage: (img, ...a) => { stats.calls++; if (!img || !(img.width > 0) || !(img.height > 0)) throw new Error('drawImage of empty image'); fin('drawImage', a); },
    ellipse: (...a) => { stats.calls++; fin('ellipse', a); if (a[2] < 0 || a[3] < 0) throw new Error('negative ellipse radius'); },
    arc: (...a) => { stats.calls++; fin('arc', a.slice(0, 5)); if (a[2] < 0) throw new Error('negative arc radius'); },
  };
  const ctx = new Proxy(target, {
    get(t, k) { if (k in t) return t[k]; return (...a) => { stats.calls++; fin(String(k), a); }; },
    set(t, k, v) {
      if (typeof v === 'string' && /NaN|undefined|Infinity/.test(v)) throw new Error(`bad ${String(k)}: ${v}`);
      if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`non-finite ${String(k)}`);
      t[k] = v; return true;
    },
  });
  const cv = { width: w, height: h, getContext: () => ctx };
  target.canvas = cv;
  return cv;
}

function makePeople(n = ROLES.length, tag = 'p') {
  return Array.from({ length: n }, (_, i) => ({
    id: tag + i, name: 'Kişi ' + i, title: 'Unvan ' + i, role: ROLES[i % ROLES.length],
    colors: ['#7a1f1f', '#b8903e'], highlight: i === 1, mood: ['happy', 'sad', 'angry', undefined][i % 4],
  }));
}
const allHotspots = () => M.HOTSPOT_KINDS.map(k => ({ id: 'h_' + k, kind: k }));
const placementSig = L => JSON.stringify({
  props: L.props.map(p => [p.type, p.x, p.y, p.w, p.h, p.z, p.hs || null]),
  people: L.people.map(p => [p.id, p.x, p.y, p.z, p.pose, p.action, p.facing, p.slot]),
  extras: L.extras.map(p => [p.id, p.x, p.y, p.pose]),
  hotspots: L.hotspots.map(h => [h.id, h.x0, h.y0, h.x1, h.y1, h.propId]),
  windows: L.windows, lights: L.lights.length, emitters: L.emitters.length,
});

// ---------------------------------------------------------------------------------------------
test('exports', () => {
  for (const k of ['openInterior', 'layoutScene', 'relayoutPeople', 'createRenderer', 'normalizeOpts', 'lightingAt', 'lightField', 'hitTest', 'makeView', 'toScreen', 'timeLabel'])
    assert.equal(typeof M[k], 'function', k);
  assert.equal(M.KINDS.length, 13);
  for (const k of M.KINDS) assert.ok(M.KIND_LABELS[k], 'label ' + k);
  for (const k of M.HOTSPOT_KINDS) assert.ok(M.HOTSPOT_LABELS[k], 'hotspot label ' + k);
});

test('normalizeOpts survives garbage', () => {
  const o = M.normalizeOpts({ kind: 'spaceship', culture: 'mars', wealth: 9, timeOfDay: -3, weather: 'kar', season: 'kış', people: [null, { id: 1 }, { id: 1 }, { id: 'b', role: 'pirate', colors: ['zz'] }], hotspots: [{ id: 'x', kind: 'teleport' }, {}] });
  assert.equal(o.kind, 'tavern');
  assert.equal(o.culture, 'west');
  assert.ok(o.wealth >= 0 && o.wealth <= 1);
  assert.equal(o.timeOfDay, 21);
  assert.equal(o.weather, 'snow');
  assert.equal(o.season, 'winter');
  assert.equal(o.people.length, 2);
  assert.equal(o.people[1].role, 'commoner');
  assert.match(o.people[1].colors[0], /^#[0-9a-f]{6}$/i);
  assert.equal(o.hotspots.length, 1);
  assert.equal(o.hotspots[0].kind, 'notice');
  assert.doesNotThrow(() => M.layoutScene());
  assert.doesNotThrow(() => M.layoutScene(null));
});

test('lightingAt is bounded and follows the sun', () => {
  for (const w of ['clear', 'cloudy', 'rain', 'storm', 'snow', 'fog']) for (let h = 0; h <= 24; h += 0.5) for (const out of [false, true]) {
    const l = M.lightingAt(h, w, out);
    for (const k of ['day', 'warm', 'cloud', 'dark', 'shaft', 'stars']) assert.ok(l[k] >= 0 && l[k] <= 1, `${k}=${l[k]} @${h} ${w}`);
    for (const c of [l.skyTop, l.skyBot, l.darkTint]) for (const v of c) assert.ok(Number.isFinite(v));
  }
  assert.ok(M.lightingAt(12).day > 0.95 && M.lightingAt(0).day < 0.05);
  assert.ok(M.lightingAt(0).dark > M.lightingAt(12).dark);
  assert.ok(M.lightingAt(23).lampsOn && !M.lightingAt(12).lampsOn);
});

test('fire light: a tavern is warmer and brighter by the hearth at night', () => {
  const L = M.layoutScene({ kind: 'tavern', culture: 'west', timeOfDay: 22, seed: 3 });
  const lit = M.lightingAt(22, 'clear', false);
  const fire = L.lights.reduce((a, b) => (b.i * b.r > a.i * a.r ? b : a));
  const near = M.lightField(L, lit, fire.x, fire.y), far = M.lightField(L, lit, fire.x > 800 ? -200 : 1800, 80);
  assert.ok(near.d < far.d, 'darker away from the fire');
  assert.ok(near.warm > far.warm, 'warmer by the fire');
});

test('layoutScene is deterministic from the seed', () => {
  for (const kind of M.KINDS) {
    const o = { kind, culture: 'desert', wealth: 0.7, seed: 'Kızılkale', people: makePeople(9), hotspots: allHotspots() };
    assert.equal(placementSig(M.layoutScene(o)), placementSig(M.layoutScene(o)), kind);
  }
  const a = placementSig(M.layoutScene({ kind: 'market', seed: 1, people: makePeople(5) }));
  const b = placementSig(M.layoutScene({ kind: 'market', seed: 2, people: makePeople(5) }));
  assert.notEqual(a, b, 'different seeds give different scenes');
});

test('every kind × culture places every person and hotspot sensibly', () => {
  for (const kind of M.KINDS) for (const culture of CULTURES) for (const wealth of [0.05, 0.9]) {
    const people = makePeople(16), hs = allHotspots();
    const L = M.layoutScene({ kind, culture, wealth, seed: 11, people, hotspots: hs });
    const tag = `${kind}/${culture}/${wealth}`;
    assert.equal(L.people.length, people.length, tag + ' people');
    assert.equal(L.hotspots.length, hs.length, tag + ' hotspots');
    assert.deepEqual(new Set(L.people.map(p => p.id)), new Set(people.map(p => p.id)));
    const slots = new Set();
    for (const P of L.people) {
      assert.ok(!slots.has(P.slot), tag + ' slot reused ' + P.slot); slots.add(P.slot);
      assert.ok(P.x > -M.PAD_X && P.x < M.SCENE_W + M.PAD_X, tag + ' x ' + P.x);
      assert.ok(P.y >= L.floorY - 1 - (P.lift ? 400 : 0) && P.y <= M.SCENE_H + 60, tag + ' y ' + P.y);
      assert.ok(P.sc > 0.4 && P.sc < 1.6 && Number.isFinite(P.z) && Number.isFinite(P.f), tag + ' scale');
      assert.ok(['stand', 'sit', 'ground', 'kneel'].includes(P.pose));
    }
    for (const h of L.hotspots) {
      assert.ok(h.x1 > h.x0 && h.y1 > h.y0, tag + ' hotspot box ' + h.id);
      assert.ok(L.props.some(p => p.id === h.propId && p.hs === h.id), tag + ' hotspot prop ' + h.id);
      assert.ok(h.x0 > -M.PAD_X - 300 && h.x1 < M.SCENE_W + M.PAD_X + 300, tag + ' hotspot x ' + h.id);
    }
    const props = new Set(L.hotspots.map(h => h.propId));
    assert.equal(props.size, L.hotspots.length, tag + ' one prop per hotspot');
    // draw list is sorted and complete
    for (let i = 1; i < L.drawList.length; i++) assert.ok(L.drawList[i].z >= L.drawList[i - 1].z);
    assert.equal(L.drawList.filter(d => d.k === 'person').length, L.people.length + L.extras.length);
  }
});

test('role-appropriate placement', () => {
  const L = M.layoutScene({ kind: 'smithy', seed: 5, people: [{ id: 's', role: 'smith' }] });
  assert.equal(L.people[0].action, 'hammer');
  assert.ok(L.people[0].strike);
  const T = M.layoutScene({ kind: 'tavern', seed: 5, people: [{ id: 'b', role: 'bard' }] });
  assert.equal(T.people[0].action, 'play');
  const D = M.layoutScene({ kind: 'dungeon', seed: 5, people: [{ id: 'x', role: 'prisoner' }] });
  assert.equal(D.people[0].action, 'slump');
  const H = M.layoutScene({ kind: 'hall', seed: 5, people: [{ id: 'k', role: 'ruler' }] });
  assert.ok(H.people[0].lift > 0 || H.people[0].pose === 'sit', 'ruler sits on the dais throne');
});

test('hitTest and toScreen agree', () => {
  for (const kind of ['tavern', 'market', 'hall', 'camp']) {
    const L = M.layoutScene({ kind, seed: 21, people: makePeople(6), hotspots: allHotspots() });
    for (const [cw, ch] of [[1280, 720], [390, 780], [1920, 820]]) {
      const v = M.makeView(cw, ch);
      v.scroll = v.maxScroll * 0.3; v.panX = 12;
      let hits = 0;
      for (const P of L.people) {
        const b = M.personBox(P), c = M.toScreen(v, P.f, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
        const h = M.hitTest(L, v, c.x, c.y);
        assert.ok(h && h.type === 'person', `${kind} ${cw}x${ch} centre of ${P.id} hits a person`);
        if (h.id === P.id) hits++;
      }
      assert.ok(hits >= Math.ceil(L.people.length / 2), `${kind}: most people pickable (${hits}/${L.people.length})`);
      const far = M.hitTest(L, v, -5000, -5000);
      assert.equal(far, null);
    }
  }
});

test('relayoutPeople keeps the architecture', () => {
  const L = M.layoutScene({ kind: 'court', seed: 8, people: makePeople(4, 'a'), hotspots: allHotspots() });
  const before = JSON.stringify(L.props.map(p => [p.type, p.x, p.y])) + JSON.stringify(L.hotspots);
  M.relayoutPeople(L, makePeople(7, 'b'));
  assert.equal(JSON.stringify(L.props.map(p => [p.type, p.x, p.y])) + JSON.stringify(L.hotspots), before);
  assert.deepEqual(L.people.map(p => p.id).sort(), makePeople(7, 'b').map(p => p.id).sort());
  M.relayoutPeople(L, []);
  assert.equal(L.people.length, 0);
});

test('timeLabel', () => {
  assert.equal(M.timeLabel(19.5), 'Akşam · 19:30');
  assert.equal(M.timeLabel(3), 'Gece · 03:00');
  assert.equal(M.timeLabel(26), 'Gece · 02:00');
});

test('renderer smoke: all kinds × cultures × light × weather', () => {
  let errors = 0, strikes = 0;
  const combos = [[12, 'clear', 'summer'], [21.5, 'snow', 'winter'], [6.8, 'storm', 'autumn'], [16, 'fog', 'spring'], [1, 'rain', 'autumn']];
  let ci = 0;
  for (const kind of M.KINDS) for (const culture of CULTURES) {
    const [tod, weather, season] = combos[ci++ % combos.length];
    const L = M.layoutScene({ kind, culture, wealth: (ci % 3) / 2, timeOfDay: tod, weather, season, seed: ci, people: makePeople(13), hotspots: allHotspots() });
    const R = M.createRenderer(L, { makeCanvas: mockCanvas, onError: e => { errors++; console.error(kind, culture, e); } });
    R.resize(ci % 2 ? 1280 : 420, ci % 2 ? 720 : 820, ci % 3 ? 1 : 2);
    const ctx = mockCanvas(1280, 720).getContext('2d');
    for (let i = 0; i < 70; i++) { R.setPointer(Math.sin(i * 0.3), Math.cos(i * 0.2)); R.frame(ctx, 1 / 20); }
    R.hover = { type: 'person', id: 'p1' }; R.select = { type: 'hotspot', id: 'h_trade' }; R.frame(ctx, 0.016);
    R.drag(40, 10); R.frame(ctx, 0.016);
    assert.ok(R.parts.length <= 900 && R.wx.length <= 600, 'particle pools bounded');
    assert.ok(R.anchor('person', 'p0') && R.anchor('hotspot', 'h_exit'));
    R.setTime(tod + 9); R.frame(ctx, 0.016);
    R.setPeople(makePeople(3, 'q')); R.frame(ctx, 0.016);
    strikes += R.strikes;
    R.destroy();
  }
  assert.equal(errors, 0);
  assert.ok(strikes > 0, 'the smith strikes the anvil');
});

test('renderer is deterministic: same seed, same draw calls', () => {
  const run = () => {
    const L = M.layoutScene({ kind: 'tavern', culture: 'north', seed: 99, timeOfDay: 20, people: makePeople(6), hotspots: allHotspots() });
    const R = M.createRenderer(L, { makeCanvas: mockCanvas, reducedMotion: true });
    R.resize(800, 500, 1);
    const cv = mockCanvas(800, 500), ctx = cv.getContext('2d');
    for (let i = 0; i < 20; i++) R.frame(ctx, 1 / 30);
    return ctx.stats.calls;
  };
  assert.equal(run(), run());
});

test('a named traveller keeps portrait traits under different role IDs, clothes and light', () => {
  const genes = Object.freeze({ skin: .7, skinHue: .33, hairColor:'#643428', hairStyle:'braids',
    eyeColor:'#3c4847', noseLen:.8, eyeSize:.91, chin:.12, beard:'long', greyAge:55 });
  const person = { identity:'journeyman', female:false, age:34, genes };
  function study(kind, culture, role, timeOfDay) {
    const L = M.layoutScene({ kind, culture, seed:25, timeOfDay, people:[{ ...person, id:role+':12', role }] });
    const R = M.createRenderer(L,{ makeCanvas:mockCanvas, onError:e=>{ throw e; } });
    R.resize(600,400);
    R.frame(mockCanvas(600,400).getContext('2d'));
    R.destroy();
    return L.people[0];
  }
  const a = study('tavern','north','wanderer',14);
  const b = study('dungeon','desert','prisoner',2);
  assert.notEqual(a.look.hat,b.look.hat);
  assert.notEqual(a.k.skin,b.k.skin);
  assert.deepEqual(a.look.skin, skinColor(.7,.33).slice(1).match(/../g).map(x=>parseInt(x,16)));
  assert.deepEqual(a.look.hair,[100,52,40]);
  assert.deepEqual(a.look.skin,b.look.skin);
  assert.deepEqual(a.look.hair,b.look.hair);
  assert.ok(a.look.longBeard && b.look.longBeard && a.look.longHair);
  assert.deepEqual(profileTraits(a.look),profileTraits(b.look));
  assert.ok(profileTraits(a.look).braid);
  assert.notEqual(profileTraits(a.look).nose,profileTraits({ ...a.look, genes:{ noseLen:.1 } }).nose);
});

test('each profile caches its open and closed eyes independently and relights on a palette change', () => {
  const L = M.layoutScene({kind:'tavern',culture:'north',seed:25,people:makePeople(5)});
  const R = M.createRenderer(L, {makeCanvas:mockCanvas, onError:e=>{throw e;}});
  const ctx = mockCanvas(960,540).getContext('2d');
  R.resize(960,540); R.preview(ctx,244);
  const P = L.people[0], tiles = [];
  const draw = profilePainter((w,h) => {
    const tile = mockCanvas(w,h);
    tiles.push(tile);
    return tile;
  }, 2);
  for (const closed of [false,true,true,false]) draw(ctx,P,closed);
  assert.equal(tiles.length,2);
  assert.notEqual(tiles[0].getContext('2d').stats.calls,tiles[1].getContext('2d').stats.calls);
  draw(ctx,L.people[1],false);
  assert.equal(tiles.length,3);
  R.setTime(1,'storm'); R.preview(ctx,244);
  draw(ctx,P,false);
  assert.equal(tiles.length,4);
  R.destroy();
});

test('openInterior without a document returns a harmless API', () => {
  const api = M.openInterior({}, { kind: 'tavern' });
  for (const k of ['close', 'setPeople', 'setTime', 'flash']) assert.equal(typeof api[k], 'function');
  assert.doesNotThrow(() => { api.setPeople([]); api.setTime(3); api.flash('x'); api.close(); api.close(); });
});

// ---------------------------------------------------------------------------------------------
// a tiny fake DOM, just enough for openInterior's wiring
function installFakeDom() {
  const rafQ = [];
  class ClassList {
    constructor() { this.s = new Set(); }
    add(...c) { c.forEach(x => this.s.add(x)); } remove(...c) { c.forEach(x => this.s.delete(x)); }
    toggle(c, on) { if (on === undefined ? !this.s.has(c) : on) this.s.add(c); else this.s.delete(c); }
    contains(c) { return this.s.has(c); }
  }
  class El {
    constructor(tag) {
      this.tagName = tag.toUpperCase(); this.children = []; this.parent = null; this.style = {}; this.dataset = {};
      this.attrs = {}; this.ls = {}; this.classList = new ClassList(); this.hidden = false; this._text = ''; this.innerHTML = '';
      this.clientWidth = 1100; this.clientHeight = 680; this.offsetWidth = 210; this.offsetHeight = 64;
      if (tag === 'canvas') { this.width = 300; this.height = 150; this._cv = null; }
    }
    set className(v) { this.classList = new ClassList(); String(v).split(/\s+/).filter(Boolean).forEach(c => this.classList.add(c)); }
    get className() { return [...this.classList.s].join(' '); }
    set textContent(v) { this.children = []; this._text = String(v); }
    get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
    append(...n) { n.forEach(c => this.appendChild(c)); }
    appendChild(c) { c.parent = this; this.children.push(c); return c; }
    remove() { if (this.parent) { this.parent.children = this.parent.children.filter(c => c !== this); this.parent = null; } }
    setAttribute(k, v) { this.attrs[k] = String(v); } getAttribute(k) { return this.attrs[k]; }
    addEventListener(t, f) { (this.ls[t] = this.ls[t] || []).push(f); }
    removeEventListener(t, f) { this.ls[t] = (this.ls[t] || []).filter(g => g !== f); }
    fire(t, ev = {}) { (this.ls[t] || []).slice().forEach(f => f({ type: t, target: this, ...ev })); }
    querySelectorAll(sel) {
      const out = [], key = sel === '[data-sel]' ? 'sel' : null;
      const walk = e => { for (const c of e.children) { if (key && c.dataset[key] != null) out.push(c); walk(c); } };
      walk(this); return out;
    }
    getBoundingClientRect() { return { left: 0, top: 0, width: this.clientWidth, height: this.clientHeight }; }
    getContext() {
      if (this.tagName !== 'CANVAS') return null;
      if (!this._cv || this._cv.width !== this.width || this._cv.height !== this.height) this._cv = mockCanvas(this.width, this.height);
      return this._cv.getContext('2d');
    }
    setPointerCapture() {} releasePointerCapture() {}
    get offsetWidthLive() { return this.offsetWidth; }
  }
  // drawImage of a fake-DOM canvas: give the mock something with width/height
  const g = globalThis;
  const saved = { document: g.document, window: g.window, requestAnimationFrame: g.requestAnimationFrame, cancelAnimationFrame: g.cancelAnimationFrame };
  g.document = { hidden: false, activeElement: null, createElement: t => new El(t),
    querySelector: selector => selector.includes('.tourney-root') && g.document.arena ? g.document.arena : null };
  g.window = { devicePixelRatio: 1, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} };
  g.requestAnimationFrame = cb => { rafQ.push(cb); return rafQ.length; };
  g.cancelAnimationFrame = () => {};
  return {
    El, rafQ,
    pump(n, dtMs = 16) { let t = 1000; for (let i = 0; i < n; i++) { const q = rafQ.splice(0); t += dtMs; q.forEach(cb => cb(t)); } },
    restore() { Object.assign(g, saved); for (const k of Object.keys(saved)) if (saved[k] === undefined) delete g[k]; },
  };
}

test('openInterior wires DOM, pointer and API (fake DOM)', () => {
  const dom = installFakeDom();
  try {
    const got = { person: [], hotspot: [], sfx: [], amb: [] };
    const audio = { ambience: k => got.amb.push(k), sfx: n => got.sfx.push(n) };
    const host = new dom.El('div');
    const api = M.openInterior(host, {
      kind: 'tavern', culture: 'steppe', settlementName: 'Kızılkale', seed: 4, timeOfDay: 20,
      people: makePeople(5), hotspots: allHotspots(), audio,
      onPerson: id => got.person.push(id), onHotspot: id => got.hotspot.push(id),
    });
    assert.equal(host.children.length, 1);
    const root = host.children[0];
    assert.ok(root.classList.contains('sk-int'));
    assert.ok(root.textContent.includes('Kızılkale'));
    assert.deepEqual(got.amb, ['tavern']);
    dom.pump(8);
    const canvas = root.children[0].children[0].children[0];
    assert.equal(canvas.tagName, 'CANVAS');
    assert.equal(canvas.width, 1100);
    const stats = canvas._cv.getContext('2d').stats, before = stats.calls;
    document.arena = new dom.El('div');
    dom.pump(3);
    assert.equal(stats.calls, before, 'the hidden tavern yields to the arena');
    document.arena = null;
    dom.pump(2);
    assert.ok(stats.calls > before, 'the tavern resumes drawing on return');
    // strip has one button per person and hotspot
    const btns = root.querySelectorAll('[data-sel]');
    assert.equal(btns.length, 5 + M.HOTSPOT_KINDS.length);
    // keyboard focus shows the card; click activates
    const pb = btns.find(b => b.dataset.sel === 'person:p1');
    pb.fire('focus'); dom.pump(1);
    pb.fire('click');
    assert.deepEqual(got.person, ['p1']);
    btns.find(b => b.dataset.sel === 'hotspot:h_exit').fire('click');
    assert.deepEqual(got.hotspot, ['h_exit']);
    // a mouse click on a person in the picture
    const L = M.layoutScene({ kind: 'tavern', culture: 'steppe', seed: 4, timeOfDay: 20, people: makePeople(5), hotspots: allHotspots() });
    const v = M.makeView(1100, 680);
    const P = L.people.slice().sort((a, b) => b.z - a.z)[0], b = M.personBox(P);
    const c = M.toScreen(v, P.f, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
    canvas.fire('pointermove', { pointerType: 'mouse', clientX: c.x, clientY: c.y, pointerId: 1 });
    canvas.fire('pointerdown', { pointerType: 'mouse', clientX: c.x, clientY: c.y, pointerId: 1 });
    canvas.fire('pointerup', { pointerType: 'mouse', clientX: c.x, clientY: c.y, pointerId: 1 });
    assert.equal(got.person.length, 1, 'do not put a dialog under the pending click');
    canvas.fire('click');
    assert.ok(got.person.length === 2 && L.people.some(p => p.id === got.person[1]), 'clicked a person: ' + got.person);
    // touch: first tap selects, second activates; a drag does neither
    canvas.fire('pointerdown', { pointerType: 'touch', clientX: c.x, clientY: c.y, pointerId: 2 });
    canvas.fire('pointerup', { pointerType: 'touch', clientX: c.x, clientY: c.y, pointerId: 2 });
    canvas.fire('click');
    assert.equal(got.person.length, 2);
    canvas.fire('pointerdown', { pointerType: 'touch', clientX: c.x, clientY: c.y, pointerId: 3 });
    canvas.fire('pointerup', { pointerType: 'touch', clientX: c.x, clientY: c.y, pointerId: 3 });
    assert.equal(got.person.length, 2, 'the touch release must not open a choice under its compatibility click');
    canvas.fire('click');
    canvas.fire('click');
    assert.equal(got.person.length, 3);
    canvas.fire('pointerdown', { pointerType: 'touch', clientX: c.x, clientY: c.y, pointerId: 4 });
    canvas.fire('pointermove', { pointerType: 'touch', clientX: 180, clientY: 110, pointerId: 4 });
    canvas.fire('pointerup', { pointerType: 'touch', clientX: c.x, clientY: c.y, pointerId: 4 });
    canvas.fire('click');
    canvas.fire('pointerdown', { pointerType: 'touch', clientX: c.x, clientY: c.y, pointerId: 5 });
    canvas.fire('pointercancel', { pointerId: 5 });
    canvas.fire('pointerup', { pointerType: 'touch', clientX: c.x, clientY: c.y, pointerId: 5 });
    canvas.fire('click');
    assert.equal(got.person.length, 3);
    dom.pump(4);
    api.setTime(9); api.setPeople(makePeople(2, 'z')); api.flash('Yeni bir haber!');
    dom.pump(4);
    assert.equal(root.querySelectorAll('[data-sel]').length, 2 + M.HOTSPOT_KINDS.length);
    assert.ok(root.textContent.includes('Yeni bir haber!'));
    assert.ok(root.textContent.includes('Sabah'));
    api.close();
    assert.equal(host.children.length, 0);
    assert.equal(got.amb.at(-1), null);
    assert.doesNotThrow(() => { api.close(); api.flash('x'); api.setTime(1); });
  } finally { dom.restore(); }
});

test('a local trader shares one painted study across the roster and hover until people refresh', () => {
  const dom = installFakeDom(), host = new dom.El('div');
  const elements = [];
  const create = document.createElement;
  document.createElement = tag => {
    const element = create(tag);
    if (tag === 'canvas') elements.push(element);
    return element;
  };
  // The renderer also allocates a 128px radial glow with a single fill.
  const studies = () => elements.filter(el=>el.width===128 && el.height===128 && el.getContext('2d').stats.calls>100);
  const people = [{id:'vendor',name:'Pazarcı',role:'merchant'}, {id:'notable',portrait:mockCanvas(96,96)}];
  let api;
  try {
    api = M.openInterior(host,{kind:'market',seed:25,people});
    assert.equal(studies().length,1,'preserve an existing campaign portrait');
    const vendor = host.querySelectorAll('[data-sel]').find(b=>b.dataset.sel==='person:vendor');
    vendor.fire('focus');
    assert.equal(studies().length,1);
    api.setPeople(people,-1);
    assert.equal(studies().length,2,'a change of mood invalidates the previous study');
  } finally { api?.close(); dom.restore(); }
});

test('resting through a storm updates the same room and clears stale rain and lightning', () => {
  const L = M.layoutScene({ kind: 'market', weather: 'storm', timeOfDay: 11, seed: 114 });
  const R = M.createRenderer(L, { makeCanvas: mockCanvas });
  R.resize(960, 560, 1);
  const ctx = mockCanvas(960, 560).getContext('2d');
  R.frame(ctx, .05);
  assert.ok(R.wx.length);
  R.lightning = .88;
  R.setTime(20, 'clear');
  R.frame(ctx, .05);
  assert.equal(L.weather, 'clear');
  assert.equal(L.timeOfDay, 20);
  assert.equal(R.lightning, 0);
  assert.equal(R.wx.length, 0);
  R.setTime(23, 'snow');
  R.setTime(1);
  assert.equal(L.weather, 'snow');
  R.destroy();
});
