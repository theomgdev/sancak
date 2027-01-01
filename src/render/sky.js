// Sky, sun/moon, atmosphere colours, and weather particles.
// skyState() is pure (testable in Node); SkyDome / WeatherSystem wrap three.js objects.

import * as THREE from '../vendor/three.module.js';
import { createSkyMaterial, createWeatherMaterial } from './shaders.js';
import { srgbToLinear } from './meshBuilder.js';

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const lin = (c) => [srgbToLinear(c[0]), srgbToLinear(c[1]), srgbToLinear(c[2])];
const scale3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const grey = (a, t) => { const l = a[0] * 0.3 + a[1] * 0.55 + a[2] * 0.15; return mix3(a, [l, l, l], t); };

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const WEATHERS = ['clear', 'cloudy', 'rain', 'storm', 'snow', 'fog'];

// Season sun arcs: [sunrise hour, sunset hour, max elevation radians]
const SEASON_SUN = {
  spring: [6.0, 19.0, 0.95], summer: [5.0, 20.5, 1.15], autumn: [6.6, 18.2, 0.8], winter: [7.6, 16.8, 0.55],
};

export function seasonWeights(season) {
  const i = SEASONS.indexOf(season);
  const w = [0, 0, 0, 0]; w[i < 0 ? 1 : i] = 1; return w;
}

// Returns everything the renderer needs to light the scene (all colours linear RGB).
export function skyState(hours = 12, season = 'summer', weather = 'clear', light) {
  hours = ((Number(hours) % 24) + 24) % 24;
  if (!Number.isFinite(hours)) hours = 12;
  const [rise, set, maxEl] = light ? [light.rise,light.set,light.elevation] : SEASON_SUN[season] || SEASON_SUN.summer;
  // Sun: elevation follows a sine over the day; azimuth sweeps east -> south -> west.
  const dayLen = set - rise;
  const dayT = (hours - rise) / dayLen;                         // 0 at sunrise, 1 at sunset
  let sunEl;
  if (dayT >= 0 && dayT <= 1) sunEl = Math.sin(dayT * Math.PI) * maxEl;
  else {
    const nightLen = 24 - dayLen;
    let nt = (hours - set) / nightLen; if (nt < 0) nt += 24 / nightLen;
    sunEl = -Math.sin(clamp01(nt) * Math.PI) * 0.9;
  }
  // Complete the night arc continuously across midnight.
  const nightT=((hours-set+24)%24)/(24-dayLen);
  const az = dayT>=0 && dayT<=1 ? lerp(-Math.PI*.55,Math.PI*.55,dayT)
    : lerp(Math.PI*.55,Math.PI*1.45,nightT);
  const ce = Math.cos(sunEl);
  // world: +X east, -Z north (three default); south is +Z.
  const sunDir = [Math.sin(az) * ce, Math.sin(sunEl), Math.cos(az) * ce * 0.8 + 0.2 * ce];
  { const l = Math.hypot(...sunDir); sunDir[0] /= l; sunDir[1] /= l; sunDir[2] /= l; }
  const moonDir = [-sunDir[0] * 0.9 + 0.1, Math.max(0.25, -sunDir[1] * 0.9 + 0.35), -sunDir[2] * 0.8 - 0.2];
  { const l = Math.hypot(...moonDir); moonDir[0] /= l; moonDir[1] /= l; moonDir[2] /= l; }

  const elev = sunEl;                       // radians
  const day = sstep(-0.10, 0.18, elev);     // 0 night .. 1 day
  const golden = sstep(-0.12, 0.02, elev) * (1 - sstep(0.06, 0.45, elev)); // sunrise/sunset glow
  const night = 1 - sstep(-0.22, 0.02, elev);

  // palettes (sRGB authored, converted)
  const zDay = [0.30, 0.50, 0.76], hDay = [0.72, 0.80, 0.86];
  const zGold = [0.30, 0.36, 0.55], hGold = [0.96, 0.62, 0.38];
  const zNight = [0.025, 0.04, 0.085], hNight = [0.07, 0.09, 0.15];
  let zen = mix3(zNight, zDay, day); zen = mix3(zen, zGold, golden * 0.6);
  let hor = mix3(hNight, hDay, day); hor = mix3(hor, hGold, golden * 0.85);
  let sunHaze = mix3([0.12, 0.13, 0.2], [1.0, 0.86, 0.66], day); sunHaze = mix3(sunHaze, [1.0, 0.52, 0.25], golden);

  // key light: sun by day, moon by night
  let keyDir = sunDir, keyCol;
  const sunCol = mix3([1.0, 0.55, 0.30], [1.0, 0.95, 0.86], sstep(0.02, 0.5, elev));
  if (elev > -0.04) keyCol = scale3(sunCol, 1.45 * sstep(-0.04, 0.16, elev));
  else { keyDir = moonDir; keyCol = scale3([0.55, 0.65, 0.95], 0.32 * night); }
  let skyAmb = mix3([0.05, 0.065, 0.12], [0.50, 0.58, 0.70], day);
  skyAmb = mix3(skyAmb, [0.62, 0.50, 0.50], golden * 0.35);
  let groundAmb = mix3([0.03, 0.03, 0.04], [0.34, 0.30, 0.24], day);

  let cloudCover = 0.32, fogNearK = 0.38, fogFarK = 0.96, wet = 0, snowFall = 0, precip = 0, windK = 1;
  let cloudLit = mix3([0.25, 0.27, 0.35], [1.0, 0.98, 0.95], day); cloudLit = mix3(cloudLit, [1.0, 0.70, 0.52], golden * 0.8);
  let cloudDark = mix3([0.06, 0.07, 0.1], [0.62, 0.64, 0.70], day); cloudDark = mix3(cloudDark, [0.55, 0.40, 0.42], golden * 0.6);
  if (weather === 'storm') {
    // a summer thunderstorm: the light goes slate-green, the horizon shuts in, the wind tears at the trees
    cloudCover = 0.97; zen = scale3(grey(zen, 0.85), 0.5); hor = scale3(mix3(grey(hor, 0.7), [0.34, 0.40, 0.40], 0.35), 0.7);
    keyCol = scale3(keyCol, 0.3); skyAmb = mix3(scale3(grey(skyAmb, 0.55), 0.78), [0.30, 0.36, 0.38], 0.25 * day); sunHaze = grey(sunHaze, 0.85);
    fogNearK = 0.1; fogFarK = 0.5; wet = 1; precip = 1; windK = 3;
    cloudLit = scale3(grey(cloudLit, 0.7), 0.45); cloudDark = scale3(cloudDark, 0.32);
  } else if (weather === 'cloudy') {
    cloudCover = 0.7; zen = grey(zen, 0.35); hor = grey(hor, 0.25); keyCol = scale3(keyCol, 0.72); sunHaze = grey(sunHaze, 0.3);
    fogNearK = 0.3; fogFarK = 0.88; windK = 1.35; cloudLit = grey(cloudLit, 0.25);
  } else if (weather === 'rain') {
    cloudCover = 0.85; zen = grey(zen, 0.75); hor = grey(hor, 0.6); hor = scale3(hor, 0.82); zen = scale3(zen, 0.75);
    keyCol = scale3(keyCol, 0.42); skyAmb = scale3(grey(skyAmb, 0.5), 0.9); sunHaze = grey(sunHaze, 0.7);
    fogNearK = 0.16; fogFarK = 0.62; wet = 1; precip = 1; windK = 1.8;
    cloudLit = grey(scale3(cloudLit, 0.65), 0.6); cloudDark = scale3(cloudDark, 0.55);
  } else if (weather === 'snow') {
    cloudCover = 0.8; zen = grey(zen, 0.8); hor = mix3(grey(hor, 0.8), [0.85, 0.87, 0.9], 0.35 * day);
    keyCol = scale3(keyCol, 0.5); skyAmb = mix3(skyAmb, [0.7, 0.72, 0.78], 0.3 * day);
    fogNearK = 0.14; fogFarK = 0.6; snowFall = 1; precip = 1; windK = 0.8;
    cloudLit = grey(cloudLit, 0.7); cloudDark = grey(scale3(cloudDark, 0.85), 0.6);
  } else if (weather === 'fog') {
    cloudCover = 0.6; hor = mix3(hor, [0.78, 0.80, 0.80], 0.6 * day + 0.1); zen = mix3(zen, hor, 0.55);
    keyCol = scale3(keyCol, 0.55); skyAmb = mix3(skyAmb, scale3(hor, 0.9), 0.4);
    fogNearK = 0.015; fogFarK = 0.3; windK = 0.3; sunHaze = mix3(sunHaze, hor, 0.5);
  }
  const fogColor = hor;
  const sunDisc = elev > -0.03 ? mix3([1.0, 0.55, 0.25], [1.0, 0.95, 0.85], sstep(0.0, 0.4, elev)) : [0, 0, 0];
  return {
    hours, season, weather,
    sunDir, moonDir, keyDir, sunElevation: elev, day, night, golden,
    zenith: lin(zen), horizon: lin(hor), fogColor: lin(fogColor), fogSunColor: lin(mix3(fogColor, sunHaze, 0.6)),
    keyColor: keyCol.map((v) => v), // already "linear-ish" intensity
    skyAmb: lin(skyAmb), groundAmb: lin(groundAmb), sunDisc: lin(sunDisc).map((v) => v * (weather === 'clear' ? 1 : weather === 'cloudy' ? 0.6 : weather === 'storm' ? 0 : 0.35)),
    cloudLit: lin(cloudLit), cloudDark: lin(cloudDark),
    cloudCover, fogNearK, fogFarK, wet, snowFall, precip, windK,
    stars: night * (weather === 'clear' ? 1 : weather === 'cloudy' ? 0.4 : weather === 'fog' ? 0.15 : 0.05),
    snowLine: light?.snowLine ?? { spring: 46, summer: 55, autumn: 50, winter: 30 }[season] ?? 54,
    seasonWeights: light?.weights.slice() ?? seasonWeights(season),
  };
}

export class SkyDome {
  constructor(U) {
    this.material = createSkyMaterial(U);
    this.geometry = new THREE.SphereGeometry(1, 48, 24);
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
    this.mesh.matrixAutoUpdate = true;
  }
  apply(state) {
    const u = this.material.uniforms;
    u.uZenith.value.setRGB(...state.zenith);
    u.uHorizon.value.setRGB(...state.horizon);
    u.uSunTrue.value.set(...state.sunDir);
    u.uMoonDir.value.set(...state.moonDir);
    u.uSunDisc.value.setRGB(...state.sunDisc);
    u.uCloudLit.value.setRGB(...state.cloudLit);
    u.uCloudDark.value.setRGB(...state.cloudDark);
    u.uStars.value = state.stars;
  }
  update(camera) {
    const r = camera.far * 0.85;
    this.mesh.position.copy(camera.position);
    this.mesh.scale.setScalar(r);
  }
  dispose() { this.geometry.dispose(); this.material.dispose(); }
}

export class WeatherSystem {
  constructor(U, count = 6000) {
    this.count = count;
    const pos = new Float32Array(count * 3), seed = new Float32Array(count);
    let s = 12345;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < count; i++) { pos[i * 3] = rnd() * 1000; pos[i * 3 + 1] = rnd() * 1000; pos[i * 3 + 2] = rnd() * 1000; seed[i] = rnd(); }
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.material = createWeatherMaterial(U);
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 50;
    this.points.visible = false;
    this.kind = 'clear';
    this.intensity = 0; this.target = 0;
    this._dir = new THREE.Vector3();
  }
  setWeather(weather, reducedMotion = false) {
    this.kind = weather;
    this.target = weather === 'rain' || weather === 'storm' || weather === 'snow' ? (reducedMotion ? 0.35 : 1) : 0;
    const u = this.material.uniforms;
    if (weather === 'snow') { u.uKindW.value = 1; u.uFall.value = 4.5; u.uTintW.value.setRGB(0.95, 0.96, 1.0); }
    else if (weather === 'rain') { u.uKindW.value = 0; u.uFall.value = 38; u.uTintW.value.setRGB(0.62, 0.68, 0.78); }
    else if (weather === 'storm') { u.uKindW.value = 0; u.uFall.value = 56; u.uTintW.value.setRGB(0.5, 0.56, 0.64); }
  }
  update(dt, camera, camDist, pixelScale) {
    this.intensity += (this.target - this.intensity) * Math.min(1, dt * 1.5);
    const u = this.material.uniforms;
    u.uIntensity.value = this.intensity;
    // particles live in a box around the camera, sized with zoom so they stay visible but sparse
    const bx = Math.min(220, 40 + camDist * 0.6), by = Math.min(160, 30 + camDist * 0.45);
    u.uBox.value.set(bx, by, bx);
    // put the box between camera and the ground a little in front of the camera
    camera.getWorldDirection(this._dir);
    u.uOrigin.value.copy(camera.position).addScaledVector(this._dir, Math.min(camDist * 0.45, bx * 0.4));
    u.uPixelScale.value = pixelScale;
    this.points.visible = this.intensity > 0.01 && camDist < 900;
  }
  dispose() { this.geometry.dispose(); this.material.dispose(); }
}
