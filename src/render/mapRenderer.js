// Sancak campaign-map renderer: infinite procedural world in three.js (WebGL2).
// Orchestrates terrain/water streaming, vegetation, settlements, parties, sky & weather,
// overlays (route, roads, rings, labels), camera controls and picking.

import * as THREE from '../vendor/three.module.js';
import { HEIGHT_SCALE, TerrainManager, SpatialIndex, makeFieldFn } from './terrain.js';
import { VegetationManager } from './vegetation.js';
import { SettlementLayer, settlementRadius } from './settlementMeshes.js';
import { PartyLayer } from './parties.js';
import { Streets } from './streets.js';
import { SunShadows } from './sunShadows.js';
import { SkyDome, WeatherSystem, skyState } from './sky.js';
import { BridgeLayer } from './bridgeMeshes.js';
import { PathOverlay, RoadsOverlay, RingFX, ParticleField, LabelLayer } from './overlays.js';
import { featuresNear } from '../world/features.js';
import { CameraRig, MIN_DIST, MAX_DIST } from './cameraRig.js';
import { createCommonUniforms, createTerrainMaterial, createWaterMaterial } from './shaders.js';
import { Swifts } from './swifts.js';
import { Lanes } from './lanes.js';
import { Meadow } from './meadow.js';
import { getAtlasTexture, disposeTextures, groundTexture } from './textures.js';
import { hash01 } from '../core/rng.js';
import { t as Tt } from '../i18n/index.js';

export { HEIGHT_SCALE };
export const VERTICAL_SCALE = HEIGHT_SCALE;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

function canUseWebGL(canvas) {
  return typeof window !== 'undefined' && canvas && typeof canvas.getContext === 'function';
}

export class MapRenderer {
  constructor(canvas, world, opts = {}) {
    if (!world || typeof world.height !== 'function') throw new Error('MapRenderer: world with height(x,y) required');
    this.canvas = canvas; this.world = world; this.opts = opts;
    this.hs = opts.heightScale ?? HEIGHT_SCALE;
    this.budgetMs = opts.buildBudgetMs ?? 4;
    this.reducedMotion = !!(opts.reducedMotion ?? (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches));
    this.onClick = null; this.onRightClick = null; this.onHover = null; this.onFollowBreak = null;
    this._disposed = false;

    // --- renderer
    this.renderer = null;
    if (canUseWebGL(canvas) && opts.headless !== true) {
      try {
        this.renderer = new THREE.WebGLRenderer({ canvas, antialias: opts.antialias ?? true, powerPreference: 'high-performance', alpha: false, stencil: false });
        const gl = this.renderer.getContext && this.renderer.getContext();
        if (gl && gl.pixelStorei) {
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        }
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.maxPixelRatio ?? 2));
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.NeutralToneMapping;
        this.renderer.toneMappingExposure = opts.exposure ?? 1.0;
        this.renderer.setClearColor(0x6a7a86, 1);
        this.renderer.sortObjects = true;
      } catch (err) {
        console.error('[MapRenderer] WebGL init failed', err);
        this.renderer = null;
      }
    }
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(opts.fov ?? 42, 16 / 9, 0.5, 8000);

    // --- shared uniforms & materials
    this.U = createCommonUniforms();
    this.U.uHS.value = this.hs;
    this.setShadows(opts.shadows ?? true);
    this.atlas = getAtlasTexture();
    this.terrainMat = createTerrainMaterial(this.U);
    this.terrainMat.uniforms.uGround.value = groundTexture(world.seed);
    this.streets = new Streets(this.terrainMat);
    this.waterMat = createWaterMaterial(this.U);

    // ground height in three.js Y (water surface at 0)
    // (on a bridge, the deck)
    this.groundY = (x, y) => {
      const h = this.world.height(x, y);
      if (h < 8.5 && this.world.bridgeOn) {
        const b = this.world.bridgeOn(x, y, 1.3);
        if (b) { const d = this.world.bridgeDeck(b, x, y); if (d > h) return d * this.hs; }
      }
      return (Number.isFinite(h) ? Math.max(h, 0) : 0) * this.hs;
    };
    this.terrainY = (x, y) => { const h = this.world.height(x, y); return (Number.isFinite(h) ? h : 0) * this.hs; };

    // --- layers
    this.sky = new SkyDome(this.U); this.scene.add(this.sky.mesh);
    this.terrain = new TerrainManager(world, this.scene, this.terrainMat, this.waterMat, { heightScale: this.hs });
    this.settIndex = new SpatialIndex(128);
    this.fieldFn = makeFieldFn(this.settIndex);
    this.terrain.setAux(null, this.fieldFn, 'field');
    this.lanes = new Lanes(this.terrainMat,(x,z)=>world.height(x,z));
    this.roads = new RoadsOverlay(this.scene, this.U, this.groundY);
    this.veg = new VegetationManager(world, this.scene, this.U, { heightScale: this.hs, density: opts.vegetationDensity ?? 1 });
    this.veg.setExclude(this._makeVegExclude());
    if (!this.reducedMotion) this.swifts = new Swifts(this.scene);
    this.meadow = new Meadow(this.scene, this.U, world.seed, this.reducedMotion);
    this.settlements = new SettlementLayer(this.scene, this.U, this.atlas, (x, y) => this.world.height(x, y), this.hs);
    this.bridges = new BridgeLayer(this.scene, this.U, this.atlas, world, this.hs);
    this.parties = new PartyLayer(this.scene, this.U, this.atlas, this.groundY);
    this.path = new PathOverlay(this.scene, this.U, this.groundY);
    this.rings = new RingFX(this.scene, this.groundY);
    this.particles = new ParticleField(this.scene, this.U);
    this.weather = new WeatherSystem(this.U, this.reducedMotion ? 2500 : 6000);
    this.scene.add(this.weather.points);
    this.labels = new LabelLayer(canvas);

    // --- camera
    this.rig = new CameraRig(this.camera, canvas, { groundFn: this.groundY, dist: opts.zoom ?? 160, yaw: opts.yaw ?? 0 });
    this.rig.onClick = (e) => this._handleClick(e, false);
    this.rig.onRightClick = (e) => this._handleClick(e, true);
    this.rig.onHover = (e) => { if (e) this._hoverPending = [e.clientX, e.clientY]; else { this._hoverPending = null; this._setHover(null); } };
    this.rig.onFollowBreak = () => { this.followId = null; if (this.onFollowBreak) this.onFollowBreak(); };
    this.followId = null;

    // --- state
    this.time = 0;
    this._env = null; this._envTarget = null;
    this._tintStrength = 0; this._tintFn = null;
    this._hover = null; this._hoverPending = null;
    this._emitSig = ''; this._emitTimer = 0;
    this._ray = new THREE.Raycaster();
    this._v3 = new THREE.Vector3(); this._v2 = new THREE.Vector2(); this._camDir = new THREE.Vector3();
    this._clearColor = new THREE.Color();
    this._settlementList = [];
    this._partyList = [];
    this.stats = { terrainNodes: 0, pendingTerrain: 0, vegInstances: 0, settlements: 0, parties: 0, frameMs: 0 };

    this.setTime(10, 'summer', 'clear');
    this._envSnap();
    this.resize();
    this.rig.focus(opts.x ?? 0, opts.y ?? 0, true);
    if (typeof window !== 'undefined' && opts.autoResize !== false) {
      this._onResize = () => this.resize();
      window.addEventListener('resize', this._onResize);
    }
  }

  // ------------------------------------------------------------------ public API
  resize() {
    const c = this.canvas;
    let w = (c && c.clientWidth) || (typeof window !== 'undefined' ? window.innerWidth : 1280) || 1280;
    let h = (c && c.clientHeight) || (typeof window !== 'undefined' ? window.innerHeight : 720) || 720;
    w = Math.max(1, w | 0); h = Math.max(1, h | 0);
    this.width = w; this.height = h;
    if (this.renderer) {
      this.renderer.setPixelRatio(Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, this.opts.maxPixelRatio ?? 2));
      this.renderer.setSize(w, h, false);
    }
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.labels) this.labels.resize();
  }

  setTime(hours, season = 'summer', weather = 'clear', light) {
    const key = `${(+hours || 0).toFixed(3)}|${season}|${weather}|${light?.day}`;
    if (key === this._timeKey) return;
    this._timeKey = key;
    this._envTarget = skyState(hours, season, weather, light);
    if (!this._env) this._env = JSON.parse(JSON.stringify(this._envTarget));
    if (this.weather && this._weatherKind !== weather) { this.weather.setWeather(weather, this.reducedMotion); this._weatherKind = weather; }
  }

  // fallen bridges (site ids) and the names of those who paid to mend one (site id -> name)
  setBridges(ids, patrons) { try { this.bridges.setOut(ids, patrons); } catch (err) { console.warn('[MapRenderer] bridges', err); } }
  setSettlements(list) {
    const arr = Array.isArray(list) ? list.filter((s) => s && s.id != null && Number.isFinite(+s.x) && Number.isFinite(+s.y)) : [];
    this.lanes.setSites(arr);
    this._settlementList = arr;
    this.meadow.key = null;
    const rects = this.settlements.setList(arr);
    try { this.bridges.setSites(arr); } catch (err) { console.warn('[MapRenderer] bridges', err); }
    // spatial index for fields & vegetation exclusion
    this.settIndex.clear();
    for (const s of arr) this.settIndex.insert({ x: +s.x, y: +s.y, kind: s.kind, size: s.size, culture: s.culture, hidden: !!s.hidden, r: settlementRadius(s.kind, s.size) + 2, id: s.id });
    for (const r of rects) { this.terrain.markAuxRect(r[0], r[1], r[2], r[3]); this.veg.invalidateRect(r[0], r[1], r[2], r[3]); }
    this._emitSig = '';
  }

  setParties(list) { this._partyList = Array.isArray(list) ? list : []; this.parties.setList(this._partyList); }
  setPath(points) { this.path.set(points); }
  setRoads(polylines) { this.meadow.key = null; this.roads.set(polylines); this.veg.setExclude(this._makeVegExclude()); }

  setRealmTint(fn, strength = 0.6) {
    this._tintStrength = clamp(Number.isFinite(+strength) ? +strength : 0.6, 0, 1);
    if (fn !== this._tintFn) { this._tintFn = typeof fn === 'function' ? fn : null; this.terrain.setAux(this._tintFn, this.fieldFn, 'tint'); }
  }

  focus(x, y, instant = false) { this.rig.focus(+x, +y, instant); }
  follow(id) {
    this.followId = id == null ? null : id;
    if (this.followId == null) { this.rig.followFn = null; return; }
    this.rig.followFn = () => this.parties.get(this.followId);
  }
  getCameraTarget() { return { x: this.rig.target.x, y: this.rig.target.y, zoom: this.rig.dist }; }
  setZoom(d) { this.rig.goalDist = clamp(+d || 160, MIN_DIST, MAX_DIST); }

  update(dt) {
    if (this._disposed) return;
    const t0 = now();
    dt = clamp(Number.isFinite(dt) ? dt : 0.016, 0, 0.1);
    this.time += dt;
    this.U.uTime.value = this.time % (Math.PI * 2 * 300);
    this.rig.update(dt);
    const cam = this.camera, camPos = cam.position;
    const dist = this.rig.dist;
    const target = { x: this.rig.target.x, y: this.rig.target.y };
    this._blendEnv(dt);
    const env = this._env;
    this._lightning(dt, env);

    // ranges & fog
    const range = clamp(dist * 3.2 + 700, 800, 6500);
    const isFog = env.weather === 'fog';
    const fogNear = Math.max(range * env.fogNearK, dist * (isFog ? 0.35 : 0.85));
    const fogFar = Math.max(fogNear + 50, range * env.fogFarK, dist * (isFog ? 1.7 : 1.4));
    this.U.uFog.value.set(fogNear, Math.min(fogFar, range * 0.97));
    this.terrainMat.uniforms.uTint.value = this._tintFn ? this._tintStrength * sstep(220, 850, dist) : 0;
    this.terrainMat.uniforms.uDetail.value = 1 - sstep(260, 900, dist);

    // streaming within a time budget (boosted while holes are visible)
    const budget = this.terrain.coverageOk ? this.budgetMs : this.budgetMs * 3;
    const deadline = t0 + budget;
    cam.getWorldDirection(this._camDir);
    this.terrain.update(camPos, target, range, this.rig.targetY, deadline, this._camDir);
    const windAngle = Math.atan2(this.U.uWind.value.y, this.U.uWind.value.x);
    this.settlements.update(Math.max(deadline, now() + 0.5), camPos, windAngle, { x: target.x, y: target.y, zoom: dist });
    this.lanes.update(target, dist);
    this.streets.update(this.settlements, target, dist);
    this.swifts?.update(this.time, this.streets, dist, this.U);
    this.veg.update(cam, target, dist, deadline, this.terrain);
    this.meadow.update(this.terrain,target,dist,this.settIndex,this.roads);
    this.parties.update(dt, dist, camPos);
    // Cut away only trees between the lens and a party under inspection.
    const sight = this.U.uPartySight.value;
    sight.w = 0;
    if (dist < 48) {
      let best = 5;
      for (const e of this.parties.entries.values()) {
        if (!e.group.visible) continue;
        const offset = Math.hypot(e.x-target.x, e.y-target.y);
        if (offset >= best) continue;
        best = offset;
        sight.set(e.x,e.group.position.y+.52,e.y,Math.min(1,(48-dist)/16,(5-offset)/2));
      }
    }
    this.bridges.update(camPos);
    if (this.roads.mesh) this.roads.update(dist);
    this.path.update(dt, this.time, dist);
    this.rings.update(dt);

    // particle emitters (re-gathered when the set changes)
    this._emitTimer -= dt;
    if (this._emitTimer <= 0) {
      this._emitTimer = 0.4;
      const ecx = Math.round(target.x / 64), ecz = Math.round(target.y / 64);
      const sig = ecx + ',' + ecz + ',' + this.settlements.emitterVersion + ',' + this.bridges.version + ',' + (dist < 900 ? 1 : 0);
      if (sig !== this._emitSig) {
        this._emitSig = sig;
        let em = dist < 900 ? this.settlements.emittersNear(target.x, target.y, 380 + dist * 0.6).concat(this.bridges.emittersNear(target.x, target.y, 380 + dist * 0.6)) : [];
        if (this.reducedMotion) em = em.filter((e, i) => e.type === 2 || i % 3 === 0);
        if (em.length > 6000) em = em.slice(0, 6000);
        this.particles.set(em);
      }
    }
    const pxScale = this.height * ((this.renderer && this.renderer.getPixelRatio()) || 1) * cam.projectionMatrix.elements[5] * 0.5;
    this.particles.setPixelScale(pxScale);
    this.weather.material.uniforms.uPixelScale.value = pxScale;
    this.weather.update(dt, cam, dist, pxScale);
    this.sky.update(cam);

    // deferred hover pick (one per frame)
    if (this._hoverPending) { const [x, y] = this._hoverPending; this._hoverPending = null; if (!this.rig.isDragging) this.hover(x, y); }
    this._updateLabels(dist);

    this.stats.terrainNodes = this.terrain.displayed.size;
    this.stats.pendingTerrain = this.terrain.pendingCount();
    this.stats.vegInstances = this.veg.instanceCount();
    this.stats.settlements = this.settlements.entries.size;
    this.stats.parties = this.parties.entries.size;
    this.stats.frameMs = now() - t0;
  }

  setShadows(enabled) {
    this.shadows?.dispose();
    this.shadows = enabled && this.renderer ? new SunShadows(this.U, this.canvas.clientWidth <= 800 ? 1024 : 2048) : null;
  }

  render() {
    if (!this.renderer || this._disposed) return;
    if (this.shadows) {
      const rev = this.settlements.emitterVersion + ':' + this.bridges.version + ':' +
        this.terrain.revision + ':' + this.veg.revision;
      this.shadows.update(this.renderer, this.scene, this.rig, this.time, rev);
    }
    this.renderer.render(this.scene, this.camera);
  }

  // Raycast: entities (parties, settlements) before ground.
  pick(clientX, clientY) {
    const ray = this._rayFrom(clientX, clientY);
    if (!ray) return null;
    const ent = this._pickEntity(ray);
    if (ent) return { type: 'entity', id: ent.id, kind: ent.kind };
    const g = this._pickGround(ray);
    if (g) return { type: 'ground', x: g.x, y: g.z };
    return null;
  }

  worldToScreen(x, y, yOffset = 0) {
    const v = this._v3.set(+x, this.groundY(+x, +y) + yOffset, +y);
    return this._project(v);
  }

  hover(clientX, clientY) {
    const p = this.pick(clientX, clientY);
    const id = p && p.type === 'entity' ? p : null;
    this._setHover(id);
    return p;
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    if (this._onResize && typeof window !== 'undefined') window.removeEventListener('resize', this._onResize);
    this.rig.detach();
    this.shadows?.dispose();
    this.terrain.dispose(); this.veg.dispose(); this.settlements.dispose(); this.parties.dispose(); this.bridges.dispose();
    this.path.dispose(); this.roads.dispose(); this.rings.dispose(); this.particles.dispose();
    this.weather.dispose(); this.sky.dispose(); this.labels.dispose();
    this.streets.dispose();
    this.lanes.dispose();
    this.meadow.dispose();
    this.swifts?.dispose();
    this.terrainMat.uniforms.uGround.value.dispose();
    this.terrainMat.dispose(); this.waterMat.dispose();
    if (this.renderer) {
      const gl = this.renderer.getContext && this.renderer.getContext();
      if (gl && gl.pixelStorei) {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      }
      disposeTextures();
      this.renderer.dispose(); this.renderer = null;
    }
  }

  // ------------------------------------------------------------------ internals
  _makeVegExclude() {
    const idx = this.settIndex, field = this.fieldFn, roads = this.roads, world = this.world;
    const seed = (this.world.seed ?? 1) >>> 0;
    return (x, y) => {
      const near = idx.query(x, y, 20);
      for (const s of near) { if (Math.hypot(x - s.x, y - s.y) < s.r + 1.0) return true; }
      if (field) { const f = field(x, y); if (f > 0.3 && hash01(Math.floor(x * 3), Math.floor(y * 3), seed, 77) > 0.05) return true; }
      if (this.lanes.contains(x,y) || (roads && roads.distance(x, y) < 1.5)) return true;
      if (world.bridgeOn && world.height(x, y) < 8.5 && world.bridgeOn(x, y, 2.6)) return true; // keep the bridgeheads clear
      return false;
    };
  }

  _handleClick(e, right) {
    const p = this.pick(e.clientX, e.clientY);
    if (!right && p && p.type === 'ground') this.rings.pulse(p.x, p.y, this.rig.dist);
    if (right && p && p.type === 'ground') this.rings.pulse(p.x, p.y, this.rig.dist, '#a33a2a');
    try {
      if (right) { if (this.onRightClick) this.onRightClick(p, e); }
      else if (this.onClick) this.onClick(p, e);
    } catch (err) { console.error('[MapRenderer] click handler error', err); }
  }

  _setHover(ent) {
    const key = ent ? ent.kind + ':' + ent.id : null;
    if (key === (this._hover ? this._hover.kind + ':' + this._hover.id : null)) return;
    this._hover = ent;
    const isParty = ent && this.parties.entries.has(String(ent.id)) && !['town', 'castle', 'village', 'hideout'].includes(ent.kind);
    this.parties.setHover(isParty ? ent.id : null);
    this.settlements.setHover(ent && !isParty ? ent.id : null);
    if (this.canvas && this.canvas.style) this.canvas.style.cursor = ent ? 'pointer' : '';
    if (this.onHover) { try { this.onHover(ent); } catch (err) { console.error(err); } }
  }

  _rayFrom(clientX, clientY) {
    if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
    this.rig.ndc(clientX, clientY, this._v2);
    this.camera.updateMatrixWorld();
    this._ray.setFromCamera(this._v2, this.camera);
    return this._ray.ray;
  }
  _pickEntity(ray) {
    const o = ray.origin, d = ray.direction;
    const test = (list) => {
      let best = null;
      for (const p of list) {
        const ox = p.x - o.x, oy = p.y - o.y, oz = p.z - o.z;
        const tc = ox * d.x + oy * d.y + oz * d.z;
        if (tc < 0) continue;
        const d2 = ox * ox + oy * oy + oz * oz - tc * tc;
        if (d2 > p.r * p.r) continue;
        const t = tc - Math.sqrt(Math.max(0, p.r * p.r - d2));
        if (!best || t < best.t) best = { ...p, t };
      }
      return best;
    };
    const party = test(this.parties.pickables());
    const sett = test(this.settlements.pickables());
    if (party && sett && !party.hostile && Math.hypot(party.x - sett.x, party.z - sett.z) < sett.r * 1.6) return sett;
    if (party && (!sett || party.t < sett.t + sett.r * 1.2)) return party;
    return sett;
  }
  _pickGround(ray) {
    const o = ray.origin, d = ray.direction;
    let t = 0, prevT = 0;
    const maxT = this.camera.far;
    let hit = false;
    for (let i = 0; i < 750 && t < maxT; i++) {
      const px = o.x + d.x * t, py = o.y + d.y * t, pz = o.z + d.z * t;
      const gap = py - this.groundY(px, pz);
      if (gap <= 0.02) { hit = true; break; }
      prevT = t;
      t += Math.min(6.0, Math.max(0.35, gap * 0.32));
    }
    if (!hit) {
      // Grazing-angle fallback: intersect y=0 plane if ray points below horizon, then snap onto groundY
      if (d.y < -1e-4) {
        const tp = -o.y / d.y;
        if (tp > 0 && tp < maxT) {
          const fx = o.x + d.x * tp, fz = o.z + d.z * tp;
          return new THREE.Vector3(fx, this.groundY(fx, fz), fz);
        }
      }
      return null;
    }
    let a = prevT, b = t;
    for (let k = 0; k < 18; k++) {
      const m = (a + b) / 2;
      const py = o.y + d.y * m, px = o.x + d.x * m, pz = o.z + d.z * m;
      if (py - this.groundY(px, pz) > 0) a = m; else b = m;
    }
    return new THREE.Vector3(o.x + d.x * b, o.y + d.y * b, o.z + d.z * b);
  }
  _project(v) {
    const p = v.clone().project(this.camera);
    const vis = p.z > -1 && p.z < 1 && p.x > -1.05 && p.x < 1.05 && p.y > -1.05 && p.y < 1.05;
    const w = (this.canvas && this.canvas.clientWidth) || this.width || 1, h = (this.canvas && this.canvas.clientHeight) || this.height || 1;
    return { x: (p.x * 0.5 + 0.5) * w, y: (-p.y * 0.5 + 0.5) * h, visible: vis };
  }

  _updateLabels(dist) {
    if (!this.labels || !this.labels.el) return;
    const raw = [];
    const cam = this.camera.position;
    const w = (this.canvas && this.canvas.clientWidth) || this.width || 1;
    const h = (this.canvas && this.canvas.clientHeight) || this.height || 1;
    const hoverKey = this._hover ? String(this._hover.id) : null;
    for (const s of this._settlementList) {
      if (s.hidden) continue;
      const e = this.settlements.get(s.id);
      const baseY = e ? e.baseY : this.groundY(+s.x, +s.y);
      const top = e ? e.top : 3;
      const dc = Math.hypot(+s.x - cam.x, baseY - cam.y, +s.y - cam.z);
      let show;
      if (s.kind === 'town') show = dc < 7000;
      else if (s.kind === 'castle') show = dist < 1100 && dc < 2600;
      else if (s.kind === 'village') show = dist < 480 && dc < 900;
      else show = dist < 320 && dc < 520;
      const isHover = hoverKey === String(s.id);
      if (isHover) show = true;
      if (!show) continue;
      const scr = this._project(this._v3.set(+s.x, baseY + top + 0.8, +s.y));
      if (!scr.visible) continue;
      let cls = 'map-label--' + (s.kind || 'village');
      if (isHover) cls += ' is-hover';
      if (s.underSiege) cls += ' is-siege';
      if (s.raided) cls += ' is-raided';
      const pri = isHover ? 1000 : s.kind === 'town' ? 500 : s.kind === 'castle' ? 400 : s.kind === 'village' ? 200 : 180;
      const bw = Math.max(54, (s.name || '').length * (s.kind === 'town' ? 9.2 : 7.6) + 28);
      const bh = s.kind === 'town' ? 26 : 22;
      raw.push({ key: 's:' + s.id, text: s.name || '', cls, sx: scr.x, sy: scr.y, visible: true, z: s.kind === 'town' ? 30 : s.kind === 'castle' ? 20 : 10, color: s.ownerColor || null, pri, dc, bw, bh, force: isHover });
    }
    if (dist > 700) {
      const t = this.rig.target;
      for (const f of featuresNear(this.world, t.x, t.y, dist * 2.2, 2)) {
        const scr = this._project(this._v3.set(f.x, this.groundY(f.x, f.y) + 2, f.y)); if (!scr.visible) continue;
        raw.push({ key: 'f:' + f.id, text: f.name, cls: 'map-label--feature map-label--3d map-label--f-' + f.kind, sx: scr.x, sy: scr.y, visible: true, z: 5, pri: 100, dc: Math.hypot(f.x - cam.x, f.y - cam.z), bw: Math.max(60, (f.name || '').length * 10), bh: 20, force: false });
      }
    }
    // bridge names, close up
    if (dist < 520) for (const br of this.bridges.list()) {
      const dc = Math.hypot(br.cx - cam.x, br.cy - cam.z); if (dc > 700) continue;
      const scr = this._project(this._v3.set(br.cx, this.world.bridgeDeck(br, br.cx, br.cy) * this.hs + 1.4, br.cy)); if (!scr.visible) continue;
      const name = Tt('{p1} Köprüsü', { p1: br.name || '' }), pat = this.bridges.patronOf(br);
      const text = this.bridges.isBroken(br) ? name + ' · ' + Tt('yıkık') : pat ? name + ' · ' + Tt('{p1} onarttı', { p1: pat }) : name;
      raw.push({ key: 'b:' + br.id, text, cls: 'map-label--feature map-label--3d map-label--f-bridge', sx: scr.x, sy: scr.y, visible: true, z: 6, pri: 150, dc, bw: Math.max(60, text.length * 7.2), bh: 18, force: false });
    }
    const ps = this.parties.scale, columns = [];
    for (const p of this._partyList) {
      if (!p || p.hidden || p.id == null) continue;
      const e = this.parties.get(p.id); if (!e) continue;
      const isPlayer = p.kind === 'player', isHover = hoverKey === String(p.id);
      const dc = Math.hypot(e.x - cam.x, e.z - cam.y, e.y - cam.z);
      const show = isHover || isPlayer && dist < 900 || (dist < 380 && dc < 520);
      if (!show) continue;
      const scr = this._project(this._v3.set(e.x, e.z + 1.6 * ps, e.y));
      if (!scr.visible) continue;
      let cls = 'map-label--party';
      if (p.hostile) cls += ' is-hostile';
      if (isPlayer) cls += ' is-player';
      if (isHover) cls += ' is-hover';
      const label = p.label || '';
      const pri = isHover ? 1050 : isPlayer ? 900 : p.hostile ? 340 : 300;
      const column = this.parties.labelBounds(p.id,this.camera,w,h);
      if (column) columns.push(column);
      raw.push({ key: 'p:' + p.id, text: label, size: Number.isFinite(+p.size) ? Math.round(+p.size) : null, cls, sx: scr.x, sy: scr.y, column, visible: true, z: isPlayer ? 60 : isHover ? 70 : 40, pri, dc, bw: Math.max(52, label.length * 7.2 + 34), bh: 21, force: isHover || isPlayer });
    }
    // Screen-space decluttering & HUD safe margins (QA-012)
    raw.sort((a, b) => (b.pri - a.pri) || (a.dc - b.dc));
    const placed = columns;
    const items = [];
    const padX = 4, padY = 3;
    const minY = (this.hudBounds?.top ?? 74) + 23, maxY = (this.hudBounds?.bottom ?? h - 66) - 5, minX = 28, maxX = Math.max(minX + 40, w - 28);
    for (const it of raw) {
      if (it.column) {
        // At a low camera angle the projected models often occupy the old label
        // position. Prefer overhead, then beside the unit if another rank is there.
        const [l,t,r,b]=it.column, mid=(t+b+it.bh)/2, dx=it.bw*.5;
        const anchors=[[it.sx,t-6],[r+dx+7,mid],[l-dx-7,mid],[it.sx,b+it.bh+6],
          [r+dx+7,b],[l-dx-7,b],[r+dx+7,t+it.bh],[l-dx-7,t+it.bh]];
        const clear=anchors.find(([x,y])=>x>=dx&&x<=w-dx&&y>=minY&&y<=maxY&&
          !placed.some(a=>x-dx-padX<a[2]&&x+dx+padX>a[0]&&y-it.bh-padY<a[3]&&y+padY>a[1]));
        if(!clear&&!it.force) continue;
        [it.sx,it.sy]=clear||anchors[0];
        if(!clear) {
          it.sx=clamp(it.sx,dx,w-dx);
          it.sy=clamp(it.sy,minY,maxY);
        }
      }
      if (!it.force && (it.sy < minY || it.sy > maxY || it.sx < Math.max(minX,it.bw*.5) || it.sx > Math.min(maxX,w-it.bw*.5))) continue;
      const x0 = it.sx - it.bw * 0.5 - padX, x1 = it.sx + it.bw * 0.5 + padX;
      const y0 = it.sy - it.bh - padY, y1 = it.sy + padY;
      let hit = false;
      if (!it.force) {
        for (const b of placed) {
          if (x0 < b[2] && x1 > b[0] && y0 < b[3] && y1 > b[1]) { hit = true; break; }
        }
      }
      if (hit) continue;
      placed.push([x0, y0, x1, y1]);
      items.push(it);
    }
    this.labels.sync(items);
  }

  // Thunderstorm: now and then the whole land goes white for a breath, twice, and the thunder follows
  // a few seconds later (main.js plays it through onThunder). Skipped for reduced motion.
  _lightning(dt, env) {
    if (!env || env.weather !== 'storm' || this.reducedMotion) { this._flashT = null; return; }
    this._boltIn = (this._boltIn ?? 2.5) - dt;
    if (this._boltIn <= 0) {
      this._boltIn = 5 + Math.random() * 11; this._flashT = 0; this._flashPeak = 0.55 + Math.random() * 0.6;
      if (this.onThunder) try { this.onThunder(0.5 + Math.random() * 2.5, this._flashPeak); } catch (e) { }
    }
    if (this._flashT == null) return;
    const t = (this._flashT += dt);
    if (t > 1.2) { this._flashT = null; return; }
    const f = this._flashPeak * (t < 0.07 ? 1 : t < 0.13 ? 0.15 : t < 0.2 ? 0.85 : 0.85 * Math.exp(-(t - 0.2) * 8));
    const U = this.U, su = this.sky.material.uniforms;
    const add = (c, r, g, b) => c.setRGB(c.r + f * r, c.g + f * g, c.b + f * b);
    add(U.uSkyAmb.value, 0.5, 0.55, 0.7); add(U.uGroundAmb.value, 0.18, 0.2, 0.26);
    add(su.uCloudLit.value, 0.9, 0.92, 1); add(su.uZenith.value, 0.22, 0.24, 0.3); add(su.uHorizon.value, 0.15, 0.17, 0.22);
  }
  _envSnap() { this._env = JSON.parse(JSON.stringify(this._envTarget)); this._applyEnv(); }
  _blendEnv(dt) {
    const a = this._env, b = this._envTarget;
    if (!a || !b) return;
    const k = 1 - Math.exp(-dt * 2.2);
    const lerpArr = (x, y) => { for (let i = 0; i < x.length; i++) x[i] += (y[i] - x[i]) * k; };
    for (const key of ['sunDir', 'moonDir', 'keyDir', 'zenith', 'horizon', 'fogColor', 'fogSunColor', 'keyColor', 'skyAmb', 'groundAmb', 'sunDisc', 'cloudLit', 'cloudDark', 'seasonWeights']) {
      if (Array.isArray(a[key]) && Array.isArray(b[key])) lerpArr(a[key], b[key]);
    }
    for (const key of ['cloudCover', 'fogNearK', 'fogFarK', 'wet', 'snowFall', 'stars', 'night', 'snowLine', 'windK', 'day']) {
      if (Number.isFinite(a[key]) && Number.isFinite(b[key])) a[key] += (b[key] - a[key]) * k;
    }
    a.weather = b.weather; a.season = b.season;
    // the sun itself follows the clock exactly (no lag)
    a.sunDir = b.sunDir.slice();
    this._applyEnv();
  }
  _applyEnv() {
    const e = this._env, U = this.U;
    const kd = e.keyDir, l = Math.hypot(kd[0], kd[1], kd[2]) || 1;
    U.uSunDir.value.set(kd[0] / l, Math.max(0.05, kd[1] / l), kd[2] / l).normalize();
    U.uSunColor.value.setRGB(...e.keyColor);
    U.uSkyAmb.value.setRGB(...e.skyAmb);
    U.uGroundAmb.value.setRGB(...e.groundAmb);
    U.uFogColor.value.setRGB(...e.fogColor);
    U.uFogSunColor.value.setRGB(...e.fogSunColor);
    U.uCloudCover.value = e.cloudCover;
    U.uNight.value = clamp(e.night, 0, 1);
    U.uSeason.value.set(...e.seasonWeights);
    U.uSnowLine.value = e.snowLine;
    U.uWet.value = e.wet;
    U.uSnowCover.value = e.snowFall * 0.8;
    const wk = e.windK ?? 1;
    U.uWind.value.set(0.006 * wk, 0.0025 * wk);
    this.sky.apply(e);
    if (this.renderer) this.renderer.setClearColor(this._clearColor.setRGB(e.fogColor[0], e.fogColor[1], e.fogColor[2]), 1);
  }
}
