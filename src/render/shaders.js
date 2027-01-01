// GLSL (ES 3.0 via three's ShaderMaterial conventions) for the campaign map.
// All materials share one set of "environment" uniforms (sun, fog, season, time...).
// Lighting is done by hand (no three.js lights) for a soft, painterly look.

import * as THREE from '../vendor/three.module.js';

export function createCommonUniforms() {
  return {
    uTime: { value: 0 },
    uStreetArea: { value: new THREE.Vector4() },
    uStreets: { value: null },
    uShadeDepth: { value: null },
    uShadeMatrix: { value: new THREE.Matrix4() },
    uShadeStep: { value: new THREE.Vector3() },
    uShadeStrength: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() }, // key light (sun or moon)
    uSunColor: { value: new THREE.Color(1, 0.95, 0.85) },
    uSkyAmb: { value: new THREE.Color(0.35, 0.42, 0.52) },
    uGroundAmb: { value: new THREE.Color(0.20, 0.18, 0.14) },
    uFogColor: { value: new THREE.Color(0.6, 0.66, 0.7) },
    uFogSunColor: { value: new THREE.Color(0.8, 0.7, 0.6) },
    uFog: { value: new THREE.Vector2(400, 1200) },
    uPartySight: { value: new THREE.Vector4(0,0,0,0) },
    uCloudCover: { value: 0.35 },
    uWind: { value: new THREE.Vector2(0.006, 0.0025) },
    uNight: { value: 0 },
    uSeason: { value: new THREE.Vector4(0, 1, 0, 0) },
    uHS: { value: 0.75 },
    uSnowLine: { value: 54 },
    uWet: { value: 0 },          // rain wetness 0..1
    uSnowCover: { value: 0 },    // falling-snow extra cover 0..1
  };
}

export const COMMON_GLSL = /* glsl */`
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyAmb;
uniform vec3 uGroundAmb;
uniform vec3 uFogColor;
uniform vec3 uFogSunColor;
uniform vec2 uFog;
uniform float uCloudCover;
uniform vec2 uWind;
uniform float uNight;
uniform vec4 uSeason;
uniform float uHS;
uniform float uSnowLine;
uniform float uWet;
uniform float uSnowCover;

uniform highp sampler2D uShadeDepth;
uniform mat4 uShadeMatrix;
uniform vec3 uShadeStep;
uniform float uShadeStrength;

float sunlight(vec3 p, vec3 n) {
  if (uShadeStrength < 0.001) return 1.0;
  // A world-scaled bias and smooth fade on the capture boundary. Average
  // comparisons (not depths) across a compact filter in light space.
  vec3 coord = (uShadeMatrix * vec4(p + n * uShadeStep.y * 1.35, 1.0)).xyz * 0.5 + 0.5;
  vec2 d = abs(coord.xy - 0.5);
  float fade = 1.0 - smoothstep(0.39, 0.495, max(d.x, d.y));
  if (fade <= 0.0 || coord.z < 0.0 || coord.z > 1.0) return 1.0;
  float depth = coord.z - uShadeStep.y * uShadeStep.z * 0.85;
  float occ = 0.0;
  vec2 f = fract(coord.xy / uShadeStep.x) - 0.5;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 tap = vec2(float(x),float(y));
    vec2 weight = clamp(1.5 - abs(tap-f), 0.0, 1.0);
    float sampleZ = textureLod(uShadeDepth, coord.xy + tap * uShadeStep.x, 0.0).r;
    occ += weight.x * weight.y * smoothstep(0.0, uShadeStep.y * uShadeStep.z * 1.4, depth - sampleZ);
  }
  return 1.0 - occ * 0.25 * uShadeStrength * fade;
}

vec3 s2l(vec3 c) { return pow(c, vec3(2.2)); }
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
             mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm3(vec2 p) {
  float s = 0.0; float a = 0.5;
  for (int i = 0; i < 3; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.7); a *= 0.5; }
  return s / 0.875;
}
float cloudShadow(vec2 xz) {
  float n = fbm3(xz / 520.0 + uWind * uTime * 6.0);
  float c = smoothstep(1.0 - uCloudCover, 1.0 - uCloudCover + 0.28, n);
  return mix(1.0, 0.5, c);
}
vec3 fogTint(vec3 dir) {
  vec2 a = normalize(dir.xz + vec2(1e-5));
  vec2 b = normalize(uSunDir.xz + vec2(1e-5));
  float s = pow(max(dot(a, b), 0.0), 6.0);
  return mix(uFogColor, uFogSunColor, s);
}
vec3 applyFog(vec3 col, vec3 wpos) {
  vec3 d = wpos - cameraPosition;
  float dist = length(d);
  float f = smoothstep(uFog.x, uFog.y, dist);
  // a little height haze in valleys
  return mix(col, fogTint(d / max(dist, 1e-3)), f);
}
float fogAmount(vec3 wpos) { return smoothstep(uFog.x, uFog.y, length(wpos - cameraPosition)); }
// Soft wrapped diffuse with mild painterly banding.
vec3 shade(vec3 albedo, vec3 n, float ao, float shadow) {
  float ndl = dot(n, uSunDir);
  float diff = clamp((ndl + 0.18) / 1.18, 0.0, 1.0);
  diff = mix(diff, smoothstep(0.08, 0.7, diff), 0.4);
  vec3 amb = mix(uGroundAmb, uSkyAmb, n.y * 0.5 + 0.5);
  vec3 light = amb * ao * mix(vec3(.68,.75,.88),vec3(1.),shadow) + uSunColor * diff * shadow * mix(1.,ao,.5);
  vec3 moon = mix(albedo,vec3(dot(albedo,vec3(.26,.57,.17))),.45);
  return mix(albedo, moon*vec3(.61,.82,1.34), uNight)*light;
}
`;

const FRAG_END = /* glsl */`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

// ---------------------------------------------------------------- terrain
const TERRAIN_VS = /* glsl */`
${COMMON_GLSL}
attribute vec3 aColor;
attribute vec4 aMisc;   // temp, field, ao, river
attribute vec4 aTint;   // realm rgb (linear), a = has tint
varying vec3 vW;
varying vec3 vN;
varying vec3 vCol;
varying vec4 vMisc;
varying vec4 vTint;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normal;
  vCol = aColor;
  vMisc = aMisc;
  vTint = aTint;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const TERRAIN_FS = /* glsl */`
${COMMON_GLSL}
uniform sampler2D uGround;
uniform sampler2D uLanes;
uniform vec4 uLaneArea;
uniform sampler2D uStreets;
uniform vec4 uStreetArea;
uniform float uTint;        // realm tint strength (already zoom-weighted)
uniform float uDetail;      // 0..1, fades fine detail when far
varying vec3 vW;
varying vec3 vN;
varying vec3 vCol;
varying vec4 vMisc;
varying vec4 vTint;

vec3 seasonPick(vec3 sp, vec3 su, vec3 au, vec3 wi) {
  return sp * uSeason.x + su * uSeason.y + au * uSeason.z + wi * uSeason.w;
}
vec3 fieldColor(vec2 xz, out float edge) {
  // Following a warped contour keeps field boundaries continuous. Stagger
  // strips along that contour so no four corners meet in a chessboard.
  vec2 warp = vec2(vnoise(xz * 0.064), vnoise(xz * 0.042 + 12.7)) - 0.5;
  vec2 p = mat2(0.89,-0.456,0.456,0.89) * (xz + warp * 6.4);
  float row = floor(p.y / 5.6);
  float bias = hash12(vec2(row, 4.1));
  p.x = (p.x + bias * 19.0 + p.y * (bias - 0.5)) / (9.0 + bias * 7.0);
  p.y /= 5.6;
  vec2 f = fract(p);
  float h = hash12(floor(p));
  vec2 border = min(f, 1.0 - f) * vec2(2.1, 1.0);
  edge = min(border.x, border.y);
  float k = floor(h * 5.0);
  vec3 sp, su, au, wi;
  if (k < 1.0)      { sp = vec3(0.47, 0.60, 0.26); su = vec3(0.86, 0.70, 0.34); au = vec3(0.66, 0.55, 0.33); wi = vec3(0.36, 0.30, 0.24); }
  else if (k < 2.0) { sp = vec3(0.40, 0.56, 0.23); su = vec3(0.78, 0.72, 0.42); au = vec3(0.40, 0.29, 0.19); wi = vec3(0.40, 0.34, 0.27); }
  else if (k < 3.0) { sp = vec3(0.45, 0.33, 0.21); su = vec3(0.44, 0.54, 0.23); au = vec3(0.31, 0.23, 0.15); wi = vec3(0.33, 0.27, 0.21); }
  else if (k < 4.0) { sp = vec3(0.66, 0.62, 0.32); su = vec3(0.50, 0.58, 0.50); au = vec3(0.48, 0.48, 0.26); wi = vec3(0.42, 0.38, 0.30); }
  else              { sp = vec3(0.52, 0.57, 0.33); su = vec3(0.70, 0.64, 0.36); au = vec3(0.56, 0.50, 0.30); wi = vec3(0.38, 0.35, 0.28); }
  vec3 col = s2l(seasonPick(sp, su, au, wi));
  float furrow = sin((f.y + 0.04 * h * f.x) * 69.115 + h * 10.0);
  float detail = 1.0 - smoothstep(55.0, 220.0, distance(cameraPosition, vW));
  return col * (0.94 + detail * furrow * 0.105 * (1.0 - uSeason.w));
}

void main() {
  vec3 n = normalize(vN);
  float h = vW.y / uHS;
  float slope = 1.0 - n.y;
  vec2 xz = vW.xz;
  float temp = vMisc.x;
  float d1 = fbm3(xz * 0.045);
  float d2 = vnoise(xz * 0.6);
  float d3 = vnoise(xz * 2.7);
  float fine = uDetail;

  vec3 col = vCol;
  // painterly value variation (broad strokes + fine grain)
  col *= 0.84 + 0.30 * d1 + fine * (0.10 * (d2 - 0.5) + 0.06 * (d3 - 0.5));

  // Meadow windrows and outcrops break up long stretches of single biome.
  vec4 grain = texture2D(uGround, xz * .116 + vec2(d1,d2) * .026);
  vec4 chips = texture2D(uGround, mat2(.038,.028,-.028,.038) * xz);
  float meadow = smoothstep(.2,.75, d1*.63 + d2*.24 + chips.b*.2);
  float land = smoothstep(.25, 2.0, h);
  col *= mix(vec3(.75,.79,.68),vec3(1.19,1.1,1.05),meadow);
  col *= 1.0 + ((grain.b-.49)*.53 + (chips.b-.49)*.41)*fine;
  vec2 bump = (grain.rg - .502) * .59 + (chips.rg - .502) * .37;
  n = normalize(n + vec3(bump.x,0.0,bump.y)*fine);
  col = mix(col,vec3(.28,.235,.158),smoothstep(.27,.92,chips.a)*.45*fine);

  // vegetation-ness of the base colour
  float veg = clamp((col.g - max(col.r, col.b)) * 9.0, 0.0, 1.0);
  float lum = dot(col, vec3(0.3, 0.55, 0.15));
  // seasons
  vec3 autumn = mix(s2l(vec3(0.62, 0.36, 0.10)), s2l(vec3(0.70, 0.52, 0.14)), d2) * (lum * 4.2 + 0.25);
  autumn = mix(autumn, s2l(vec3(0.55, 0.20, 0.08)) * (lum * 4.0 + 0.2), step(0.72, d1) * 0.6);
  col = mix(col, autumn, veg * uSeason.z * 0.75);
  col = mix(col, col * vec3(1.10, 1.02, 0.78), veg * uSeason.y * 0.35 * smoothstep(-0.2, 0.4, temp));
  col = mix(col, col * vec3(0.95, 1.12, 0.92), veg * uSeason.x * 0.5);
  col = mix(col, vec3(lum) * vec3(0.95, 0.92, 0.85), veg * uSeason.w * 0.45);
  float sod = (1.0 - smoothstep(.025,.16,abs(col.r-col.g))) * land * (1.0-smoothstep(.08,.38,slope));
  float growth = smoothstep(.28,.64,d1 + (d2-.5)*.19);
  col *= mix(vec3(1.0), vec3(.62,.93,.69), sod*growth*(.62 + .36*uSeason.x));

  // spring meadow flowers (organic jittered dots instead of whole-cell squares)
  if (uSeason.x > 0.01 && fine > 0.5) {
    vec2 fp = xz * 1.6;
    vec2 fc = floor(fp);
    vec2 jit = (vec2(hash12(fc + 1.7), hash12(fc + 5.3)) - 0.5) * 0.42;
    float petal = 1.0 - smoothstep(0.06, 0.22, length(fract(fp) - 0.5 - jit));
    float fl = step(0.955, hash12(fc)) * petal * veg * (1.0 - slope * 3.0);
    vec3 flc = mix(s2l(vec3(0.88, 0.82, 0.36)), s2l(vec3(0.78, 0.42, 0.56)), hash12(fc + 3.1));
    col = mix(col, flc, smoothstep(32.,78.,distance(cameraPosition,vW)) * clamp(fl, 0.0, 1.0) * uSeason.x * (fine - 0.5) * 2.0);
  }

  // patchwork fields near settlements
  float fm = vMisc.y;
  if (fm > 0.01) {
    float edge;
    vec3 fc = fieldColor(xz, edge);
    // A grassy headland with a broken inner hedge instead of a hard,
    // light rectangular patch on the edge of the settlement mask.
    float verge = smoothstep(0.015, 0.112, edge + 0.055 * (d3 - 0.5));
    vec3 hedge = col * vec3(0.48, 0.62, 0.42) * (0.68 + 0.55 * d2);
    fc = mix(mix(col, hedge, smoothstep(0.2, 0.65, d2)), fc * (0.73 + 0.33*d2 + 0.21*d3), verge);
    float m = smoothstep(0.24, 0.84, fm + (d1 - 0.5) * 0.64 + (d2 - 0.5) * 0.14) * (1.0 - smoothstep(0.12, 0.3, slope)) * 0.82;
    col = mix(col, fc, m);
  }

  // Worn twin ruts and a ragged verge. The outermost texels of each
  // camera tile fade away before the next tile takes over.
  vec2 laneUV = (xz-uLaneArea.xy)*uLaneArea.z;
  float margin = max(abs(laneUV.x),abs(laneUV.y));
  if (margin < .495 && uLaneArea.w > 0.) {
    float mask = textureLod(uLanes, laneUV+.5+(grain.rg-.5)*.00036, 0.).r;
    float tyre = smoothstep(.71,.87,mask)*(1.-smoothstep(.87,.99,mask));
    float amount = smoothstep(.44,.91,mask+(chips.b-.5)*.31+(d2-.5)*.31)*land*uLaneArea.w*(1.-smoothstep(.33,.49,margin));
    vec3 clay = mix(vec3(.36,.246,.134),vec3(.23,.148,.084),tyre);
    col = mix(col,clay*(.65+.32*d2+grain.b*.47),amount*(.51+.32*d1));
  }

  // Compressed earth and lanes traced from the actual ground plan.
  vec2 roadUV = (xz - uStreetArea.xy)*uStreetArea.z + 0.5;
  float lamps = 0.0;
  if (uStreetArea.w > .001 && max(abs(roadUV.x-.5),abs(roadUV.y-.5)) < .499) {
    vec4 plan = textureLod(uStreets,roadUV + (grain.rg-.5)*.002,0.0);
    float amount = uStreetArea.w * land;
    float road = smoothstep(.19,.88,plan.r + (chips.b-.49)*.32);
    vec3 earth = mix(vec3(.19,.129,.067),vec3(.35,.255,.148),d2);
    col = mix(col,earth*(.72 + .51*grain.b),amount * plan.a * .72);
    col = mix(col,earth * (.85+chips.b*.55),road * amount * .94);
    col *= 1.0 - plan.g * amount * .67;
    lamps = plan.b * amount;
  }

  // rock on steep slopes and high peaks
  vec3 rock = mix(s2l(vec3(0.36, 0.34, 0.31)), s2l(vec3(0.56, 0.53, 0.48)), d2);
  float layer = h*.85 + d1*5.2 + d2*.35 + xz.x*.055;
  float seam = abs(fract(layer)-.5);
  float fracture = 1.0-smoothstep(.018,.095,seam);
  float strata = smoothstep(.20,.80,vnoise(vec2(layer*.9, xz.y*.09)));
  rock *= mix(vec3(.68,.71,.79),vec3(1.23,1.17,1.05),strata);
  rock *= (0.77 + 0.4*d3*fine + .17*grain.b) * (1.0-.29*fracture*fine);
  float rockAmt = smoothstep(0.26, 0.44, slope + (d1 - 0.5) * 0.18);
  rockAmt = max(rockAmt, smoothstep(44.0, 56.0, h + (d1 - 0.5) * 10.0) * 0.8);
  col = mix(col, rock, rockAmt);
  if (rockAmt > 0.02 && fine > 0.05) {
    float rnx = vnoise(xz * 0.75 + vec2(0.4, 0.0)) - vnoise(xz * 0.75 - vec2(0.4, 0.0));
    float rnz = vnoise(xz * 0.75 + vec2(0.0, 0.4)) - vnoise(xz * 0.75 - vec2(0.0, 0.4));
    n = normalize(n + vec3(rnx, 0.0, rnz) * (rockAmt * 0.45 * fine));
  }

  // shores: wet sand line, seabed fades dark
  float wetLine = (1.0 - smoothstep(0.05, 0.9, h)) * step(-0.2, h);
  float bank = smoothstep(.4,1.1,h) * (1.0 - smoothstep(1.3,3.2,h + d2*.85));
  col = mix(col, s2l(vec3(.30,.40,.19))*(.55+.85*grain.b),bank*veg*.58);
  col *= 1.0 - wetLine * 0.28;
  if (h < 0.0) col = mix(col, s2l(vec3(0.33, 0.34, 0.27)), clamp(-h / 3.0, 0.0, 1.0) * 0.6);
  // rain darkens the ground a bit
  col *= 1.0 - uWet * 0.18;

  // snow
  float coldLower = clamp(-temp, 0.0, 1.0) * 26.0;
  float sl = uSnowLine - coldLower;
  float snow = smoothstep(sl - 2.0, sl + 3.0, h + (d1 - 0.5) * 9.0);
  float blanket = max(uSeason.w, uSnowCover);
  snow = max(snow, blanket * (1.0 - smoothstep(-0.22, 0.12, temp + (d1 - 0.5) * 0.18)));
  snow = max(snow, uSnowCover * 0.55 * smoothstep(0.3, 0.6, d1 + 0.2));
  snow *= 1.0 - smoothstep(0.42, 0.68, slope);
  snow *= step(0.15, h);
  vec3 snowCol = s2l(vec3(0.93, 0.95, 0.98)) * (0.93 + 0.07 * d2);
  col = mix(col, snowCol, clamp(snow, 0.0, 1.0));

  float ao = vMisc.z;
  float sh = cloudShadow(xz) * sunlight(vW,n);
  vec3 lit = shade(col, n, ao, sh);
  vec3 viewDir = normalize(cameraPosition-vW);
  float varnish = max(wetLine, uWet * (.25 + .75*meadow)) * (1.0 - clamp(snow,0.0,1.0));
  lit += uSunColor * sh * varnish * pow(max(0.0,dot(viewDir, reflect(-uSunDir,n))),42.0)*.36;
  lit += vec3(.82,.344,.089) * lamps * uNight * (1.0 + .055*sin(uTime*4.0 + xz.x));
  // snow sparkle / rim
  lit += snow * uSunColor * 0.05;

  // political wash
  float ta = vTint.a * uTint;
  if (ta > 0.001) {
    vec3 tc = vTint.rgb;
    float shadeL = dot(lit, vec3(0.3, 0.55, 0.15));
    vec3 wash = tc * (0.35 + shadeL * 1.6);
    lit = mix(lit, wash, ta * 0.62);
    float edge = clamp(length(fwidth(vTint.rgb)) * 14.0, 0.0, 1.0);
    lit *= 1.0 - edge * ta * 0.35;
  }

  lit = applyFog(lit, vW);
  gl_FragColor = vec4(lit, 1.0);
  ${FRAG_END}
}
`;

export function createTerrainMaterial(U) {
  return new THREE.ShaderMaterial({
    name: 'SancakTerrain',
    uniforms: { ...U, uGround: { value: null }, uLanes: { value: null }, uLaneArea: { value: new THREE.Vector4() }, uTint: { value: 0 }, uDetail: { value: 1 } },
    vertexShader: TERRAIN_VS,
    fragmentShader: TERRAIN_FS,
  });
}

// ---------------------------------------------------------------- water
const WATER_VS = /* glsl */`
${COMMON_GLSL}
attribute vec4 aWater; // depth (height units), flow x, flow z, riverness
varying vec3 vW;
varying vec4 vWater;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vWater = aWater;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
const WATER_FS = /* glsl */`
${COMMON_GLSL}
varying vec3 vW;
varying vec4 vWater;
float waveH(vec2 xz, vec2 flow, float river) {
  vec2 p1 = xz * 0.13 + uTime * vec2(0.05, 0.03);
  vec2 p2 = xz * 0.29 - uTime * vec2(0.03, -0.06);
  float sea = vnoise(p1) + 0.5 * vnoise(p2);
  vec2 pr = xz * vec2(0.35) - flow * uTime * 1.4;
  float riv = vnoise(pr) + 0.5 * vnoise(pr * 2.1 + 3.0);
  return mix(sea, riv, river);
}
void main() {
  float depth = vWater.x;
  if (depth < -0.25) discard;
  vec2 flow = vWater.yz;
  float river = clamp(vWater.w, 0.0, 1.0);
  vec2 xz = vW.xz;
  float e = 0.35;
  float h0 = waveH(xz, flow, river);
  float hx = waveH(xz + vec2(e, 0.0), flow, river);
  float hz = waveH(xz + vec2(0.0, e), flow, river);
  float amp = mix(0.55, 0.35, river) * (1.0 + uWet * 0.6);
  vec3 n = normalize(vec3(-(hx - h0) / e * amp, 1.0, -(hz - h0) / e * amp));
  vec3 V = normalize(cameraPosition - vW);
  float fres = 0.04 + 0.86 * pow(1.0 - max(dot(n, V), 0.0), 4.0);

  vec3 shallow = s2l(vec3(0.24, 0.64, 0.60));
  vec3 mid = s2l(vec3(0.10, 0.40, 0.50));
  vec3 deep = s2l(vec3(0.04, 0.16, 0.30));
  vec3 wc = mix(shallow, mid, smoothstep(0.0, 1.6, depth));
  wc = mix(wc, deep, smoothstep(1.6, 7.0, depth));
  wc = mix(wc, s2l(vec3(0.20, 0.42, 0.40)), river * 0.55);
  float sh = cloudShadow(xz) * sunlight(vW,n);
  vec3 col = wc * (uSkyAmb * 0.95 + uSunColor * (0.25 + 0.5 * max(uSunDir.y, 0.0)) * sh);
  // Moving caustics in the shallows and a reflection of the same cloud field.
  vec2 eddy = xz * .56 - flow * (uTime * .26) + n.xz * .42;
  float caustic = 1.0-smoothstep(.012,.078,abs(vnoise(eddy)-vnoise(eddy.yx*1.3+uTime*.082)));
  col += wc * caustic * sh * smoothstep(.0,.36,depth) * (1.0-smoothstep(.65,3.5,depth)) * .37;
  vec3 reflected = reflect(-V,n);
  float haze = cloudShadow(xz + reflected.xz*(95.0/max(.32,reflected.y)));
  vec3 skyRef = mix(uFogColor, uSkyAmb * 1.6, 0.45) * (1.32-.40*haze);
  col = mix(col, skyRef, fres * 0.8);
  vec3 R = reflect(-uSunDir, n);
  float sd = max(dot(R, V), 0.0);
  float spec = pow(sd, 220.0) * 3.0 + pow(sd, 28.0) * 0.12;
  col += uSunColor * spec * sh;

  // shoreline foam
  float fw = min(.22,fwidth(depth));
  float shore = 1.0 - smoothstep(0.0, 0.45 + fw * 2.0, depth);
  float fn = vnoise(xz * 0.8 + vec2(uTime * 0.21, -uTime * 0.13));
  float waves = sin(depth * 10.0 - uTime * 1.7 + fn * 5.0) * 0.5 + 0.5;
  float foam = shore * smoothstep(0.45, 0.85, fn * 0.55 + waves * 0.6);
  foam = max(foam, 1.0 - smoothstep(0.0, 0.08 + fw, depth));
  // river ripples
  float rip = river * smoothstep(0.82, 0.95, vnoise(xz * vec2(0.9) - flow * uTime * 2.4)) * 0.5;
  foam = clamp(max(foam, rip), 0.0, 1.0);
  vec3 foamCol = s2l(vec3(0.93, 0.95, 0.93)) * (uSkyAmb * 1.1 + uSunColor * 0.7 * sh);
  col = mix(col, foamCol, foam * mix(0.78,0.48,river));

  float alpha = mix(0.42, 0.93, smoothstep(0.0, 2.6, depth));
  alpha = max(alpha, foam * 0.92);
  alpha = max(alpha, fres * 0.85);
  alpha *= smoothstep(-0.25, 0.02, depth);
  col = applyFog(col, vW);
  gl_FragColor = vec4(col, alpha);
  ${FRAG_END}
}
`;
export function createWaterMaterial(U) {
  return new THREE.ShaderMaterial({
    name: 'SancakWater',
    uniforms: { ...U },
    vertexShader: WATER_VS,
    fragmentShader: WATER_FS,
    transparent: true,
    depthWrite: false,
  });
}

// ---------------------------------------------------------------- objects (settlements, parties)
const OBJECT_VS = /* glsl */`
${COMMON_GLSL}
attribute vec3 aColor;
attribute vec4 aRect;
attribute vec4 aAnim;   // emit, bob phase (<0 none), spin speed, sway
attribute vec3 aHub;
uniform float uBob;     // bob amplitude (0 when idle)
uniform float uBobSpeed;
uniform float uPhase;
#ifdef PARTY_CARVING
uniform vec2 uGait;   // cycle phase, local travel per cycle
uniform float uRoll;
uniform vec3 uGrade;
#endif
varying vec3 vW;
varying vec3 vN;
varying vec3 vCol;
varying vec4 vRect;
varying vec2 vUv;
varying float vEmit;
void main() {
  vec3 p = position;
  vec3 nn = normal;
#ifndef PARTY_CARVING
  if (aAnim.z != 0.0) {
    float ang = uTime * aAnim.z;
    float c = cos(ang); float s = sin(ang);
    vec3 q = p - aHub;
    p = aHub + vec3(q.x, c * q.y - s * q.z, s * q.y + c * q.z);
    nn = vec3(nn.x, c * nn.y - s * nn.z, s * nn.y + c * nn.z);
  }
#endif
#ifdef PARTY_CARVING
  if (aAnim.w == 2.0) {
    float c = cos(uRoll), s = sin(uRoll);
    mat2 wheel = mat2(c, s, -s, c);
    p.xy = aHub.xy + wheel * (p.xy - aHub.xy);
    nn.xy = wheel * nn.xy;
  } else if (aAnim.y >= 0.0 && uBob > 0.0) {
    // Diagonal hooves move together. The rider follows the same saddle beat.
    float t = uGait.x + (aAnim.y + uPhase) * 0.159154943;
    float beat = sin(t * 6.283185307);
    float lift = 0.24 * beat * beat;
    if (aAnim.z != 0.0) {
      // Leg height is signed so hocks flex back while knees bend forward.
      // On the ground, cancel travel linearly. Bound reach and contact
      // time when one fast-forward frame spans a whole horse or more.
      float leg = abs(aAnim.z);
      float foot = 1.0 - smoothstep(0.038, leg, p.y);
      float reach = min(leg * 0.45, uGait.y * 0.25);
      float contact = max(0.055, reach / uGait.y);
      float phase = fract(t + (aAnim.w > 0.0 ? 0.5 : 0.0)) - 0.5;
      float swing = smoothstep(contact, 0.5, abs(phase));
      float travel = clamp(phase / contact, -1.0, 1.0) - sign(phase) * swing;
      float arc = swing * (2.0 - swing);
      float flex = aAnim.z * 0.44 * (1.0 - foot) * arc;
      p.x += (flex - travel * reach) * foot * (uBob / 0.045);
      lift = mix(lift, arc * leg * 3.6, foot);
    } else if (aAnim.w != 0.0) {
      // Free arms counter-swing from the shoulder at y = .199 + .138.
      p.x += (0.337 - p.y) * aAnim.w * beat * uBob * 6.0;
    }
    p.y += uBob * lift;
  }
  p.y += dot(vec2(p.x + uGrade.z, p.z), uGrade.xy);
#else
  if (aAnim.y >= 0.0) {
    float t = uTime * uBobSpeed + aAnim.y + uPhase;
    p.y += abs(sin(t)) * uBob;
    p.x += sin(t) * uBob * 0.25 * step(0.5, p.y);
  }
#endif
  mat4 M = modelMatrix;
#ifdef USE_INSTANCING
  M = modelMatrix * instanceMatrix;
#endif
  vec4 w = M * vec4(p, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(M) * nn);
  vCol = aColor;
  vRect = aRect;
  vUv = uv;
  vEmit = aAnim.x;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
const OBJECT_FS = /* glsl */`
${COMMON_GLSL}
uniform sampler2D uAtlas;
uniform vec3 uHighlight;   // additive highlight (hover)
uniform float uBurn;
uniform sampler2D uStreets;
uniform vec4 uStreetArea;       // 0..1 scorched (raided)
varying vec3 vW;
varying vec3 vN;
varying vec3 vCol;
varying vec4 vRect;
varying vec2 vUv;
varying float vEmit;
void main() {
  vec3 albedo = vCol;
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  if (vRect.z > 0.0) {
    vec2 uvw = vRect.xy + fract(vUv) * vRect.zw;
    vec3 tx = textureGrad(uAtlas, uvw, dFdx(vUv) * vRect.zw, dFdy(vUv) * vRect.zw).rgb;
    albedo *= tx;
    // Use the already filtered mortar, fibres and wood grain as shallow
    // relief. Fade before minification, without another atlas lookup.
    vec3 dx=dFdx(vW), dy=dFdy(vW);
    vec3 a=cross(dy,n), b=cross(n,dx);
    float det=dot(dx,a);
    float tone=dot(tx,vec3(.3,.6,.1));
    vec3 slope=(a*dFdx(tone)+b*dFdy(tone))*sign(det)/max(abs(det),1e-7);
    float detail=1.-smoothstep(21.,58.,distance(cameraPosition,vW));
    n=normalize(n-detail*clamp(slope*.009,vec3(-.17),vec3(.17)));
  }
  if (uBurn > 0.0) {
    float b = smoothstep(0.35, 0.75, vnoise(vW.xz * 1.7) + uBurn * 0.4) * uBurn;
    albedo = mix(albedo, vec3(0.025, 0.02, 0.018), b * 0.85);
  }
  // simple snow on up-facing surfaces in winter / cold
  float snowUp = smoothstep(0.55, 0.9, n.y) * max(uSeason.w * 0.85, uSnowCover * 0.7);
  albedo = mix(albedo, s2l(vec3(0.92, 0.94, 0.97)), snowUp * (vRect.z > 0.0 ? 1.0 : 0.6));
  vec3 lit = shade(albedo, n, 1.0, cloudShadow(vW.xz) * sunlight(vW,n));
  float emit = vEmit > 1.5 ? 1.0 : vEmit * uNight;
  float flick = 0.85 + 0.15 * sin(uTime * 7.0 + vW.x * 3.0 + vW.z * 2.0);
  if (uNight>.015 && uStreetArea.w>.01) {
    vec2 uv = (vW.xz-uStreetArea.xy)*uStreetArea.z;
    if (max(abs(uv.x),abs(uv.y))<.49) {
      float flame=textureLod(uStreets,uv+.5,1.45).b;
      lit += (albedo*.84+vec3(.022))*vec3(1.,.47,.16)*uNight*flame*mix(1.,.31,abs(n.y))*uStreetArea.w;
    }
  }
  lit += s2l(vec3(1.0, 0.70, 0.35)) * emit * (1.05+.48*vnoise(vW.xz*.82)) * flick;
  lit += uHighlight;
  lit = applyFog(lit, vW);
  gl_FragColor = vec4(lit, 1.0);
  ${FRAG_END}
}
`;
export function createObjectMaterial(U, atlas, extra = {}) {
  return new THREE.ShaderMaterial({
    name: 'SancakObject',
    uniforms: {
      ...U, uAtlas: { value: atlas }, uBob: { value: 0 }, uBobSpeed: { value: 9 }, uPhase: { value: 0 },
      uHighlight: { value: new THREE.Color(0, 0, 0) }, uBurn: { value: 0 },
    },
    vertexShader: OBJECT_VS,
    fragmentShader: OBJECT_FS,
    side: extra.side ?? THREE.FrontSide,
  });
}

// ---------------------------------------------------------------- vegetation (instanced)
const VEG_VS = /* glsl */`
${COMMON_GLSL}
attribute vec3 aColor;
attribute vec2 aVeg;    // x: part (0 trunk, 1 foliage), y: sway weight
uniform float uKind;    // 0 conifer 1 broadleaf 2 palm 3 bush 4 dead 5 cactus 6 reeds 7 rock
uniform float uWindAmt;
uniform vec4 uPartySight;
varying float vCut;
varying vec3 vW;
varying vec3 vN;
varying vec3 vCol;
varying vec3 vInst;
varying float vPart;
void main() {
  vec3 p = position;
  vec3 inst = vec3(1.0, 0.5, 0.0);
#ifdef USE_INSTANCING_COLOR
  inst = instanceColor;
#endif
  // bare-ish broadleaf crowns in winter
  if (uKind == 1.0 && aVeg.x > 0.5) {
    float shrink = 1.0 - uSeason.w * 0.45;
    vec3 c = vec3(0.0, 1.35, 0.0);
    p = c + (p - c) * shrink;
  }
  mat4 M = modelMatrix;
#ifdef USE_INSTANCING
  M = modelMatrix * instanceMatrix;
#endif
  vec4 w = M * vec4(p, 1.0);
  float ph = w.x * 0.21 + w.z * 0.17;
  vCut = 0.;
  if (uPartySight.w>0. && uKind<5.5) {
    vec3 ray = cameraPosition-uPartySight.xyz;
    vec3 root = M[3].xyz-uPartySight.xyz;
    float t = dot(root.xz,ray.xz)/max(dot(ray.xz,ray.xz),.01);
    float side = length(root.xz-ray.xz*t);
    float h = ray.y*t-root.y;
    float scale = length(M[1].xyz);
    float corridor = 1.04+.6*scale;
    vCut = uPartySight.w*(1.-smoothstep(corridor,corridor+1.1,side))
         * smoothstep(-.96,-.1,t*length(ray.xz))
         * (1.-smoothstep(2.65*scale,3.5*scale+.45,h));
  }
  float sway = aVeg.y * uWindAmt;
  vec2 wd = normalize(uWind + vec2(1e-5));
  float g = sin(uTime * 1.6 + ph) * 0.6 + sin(uTime * 2.9 + ph * 1.7) * 0.25;
  w.xz += wd * (g + 0.5) * sway * 0.09;
  vW = w.xyz;
  vN = normalize(mat3(M) * normal);
  vCol = aColor;
  vInst = inst;
  vPart = aVeg.x;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
const VEG_FS = /* glsl */`
${COMMON_GLSL}
uniform float uKind;
varying float vCut;
varying vec3 vW;
varying vec3 vN;
varying vec3 vCol;
varying vec3 vInst;
varying float vPart;
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 col = vCol * vInst.x;
  if(vCut>0. && vCut>=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))) discard;
  float fol = step(0.5, vPart);
  // seasonal foliage
  if (uKind == 1.0 || uKind == 3.0) {
    vec3 au = mix(s2l(vec3(0.78, 0.38, 0.08)), s2l(vec3(0.85, 0.62, 0.12)), vInst.y);
    au = mix(au, s2l(vec3(0.62, 0.16, 0.07)), step(0.8, vInst.y));
    col = mix(col, au * vInst.x, fol * uSeason.z * 0.85);
    col = mix(col, s2l(vec3(0.36, 0.30, 0.24)) * vInst.x, fol * uSeason.w * 0.75);
    col = mix(col, col * vec3(0.9, 1.15, 0.85), fol * uSeason.x * 0.5);
  }
  if (uKind == 6.0) col = mix(col, s2l(vec3(0.62, 0.52, 0.30)), (uSeason.z + uSeason.w) * 0.7);
  // Broken sunlit crowns, deep inner leaves and grazing backlight.
  float flecks = vnoise(vW.xz*6.2 + vW.y*4.1);
  float leaf = vnoise(vW.xz * 23.0 + vec2(-17.,14.) * vW.y);
  float veins = smoothstep(.28,.74,leaf*.56+flecks*.44);
  col *= mix(1.0, .48 + veins*.72 + leaf*.28, fol);
  col = mix(col, vec3(dot(col,vec3(.33,.52,.15))),.13*fol);
  n = normalize(n + (vec3(leaf,flecks,veins)-.5)*.38*fol);
  col *= mix(vec3(1.0),vec3(1.18,1.03,.72),fol * vInst.y);
  // snow cap on top-facing parts
  float cold = max(vInst.z, 0.0);
  float snow = smoothstep(0.35, 0.8, n.y) * max(uSeason.w * cold, max(uSnowCover * 0.8, step(1.5, cold)));
  col = mix(col, s2l(vec3(0.92, 0.94, 0.97)), clamp(snow, 0.0, 1.0) * (uKind == 7.0 ? 0.8 : 0.9));
  float ao = mix(0.75, 1.0, clamp(n.y * 0.5 + 0.5, 0.0, 1.0));
  float sh = cloudShadow(vW.xz) * sunlight(vW,n);
  vec3 lit = shade(col, n, ao, sh);
  float rim = pow(1.0 - max(dot(n,normalize(cameraPosition - vW)),0.0),3.0);
  lit += col*vec3(1.3,1.12,.55)*uSunColor*fol*rim*sh*.7;
  lit = applyFog(lit, vW);
  gl_FragColor = vec4(lit, 1.0);
  ${FRAG_END}
}
`;
export function createVegetationMaterial(U, kind) {
  return new THREE.ShaderMaterial({
    name: 'SancakVeg' + kind,
    uniforms: { ...U, uKind: { value: kind }, uWindAmt: { value: kind === 7 ? 0 : 1 } },
    vertexShader: VEG_VS,
    fragmentShader: VEG_FS,
    side: kind === 0 || kind === 6 || kind === 2 ? THREE.DoubleSide : THREE.FrontSide,
  });
}

// ---------------------------------------------------------------- banner cloth
const BANNER_VS = /* glsl */`
${COMMON_GLSL}
uniform float uPhase;
uniform float uFlagW;
varying vec3 vW;
varying vec3 vN;
varying vec2 vUv;
void main() {
  vec3 p = position;  // x from pole 0..W, y down 0..-H, z = 0
  float u = clamp(uv.x, 0.0, 1.0);
  float fw = uv.x > 0.01 ? p.x / uv.x : uFlagW;
  float t = uTime * 3.4 + uPhase;
  float wave = sin(p.x * 3.1 - t) * 0.5 + sin(p.x * 5.3 - t * 1.37 + p.y * 1.5) * 0.25;
  p.z += wave * 0.16 * fw * u;
  p.y -= u * u * 0.05 * fw;
  float dz = (cos(p.x * 3.1 - t) * 3.1 * 0.5 + cos(p.x * 5.3 - t * 1.37 + p.y * 1.5) * 5.3 * 0.25) * 0.16 * fw * u;
  vec3 nn = normalize(vec3(-dz, 0.0, 1.0));
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * nn);
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
const BANNER_FS = /* glsl */`
${COMMON_GLSL}
uniform sampler2D uMap;
uniform vec3 uColor;
uniform float uUseMap;
uniform vec3 uHighlight;
varying vec3 vW;
varying vec3 vN;
varying vec2 vUv;
void main() {
  vec3 albedo = uColor;
  if (uUseMap > 0.5) albedo = texture2D(uMap, vUv).rgb;
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 lit = shade(albedo, n, 1.0, cloudShadow(vW.xz) * sunlight(vW,n));
  lit += albedo * 0.12 + uHighlight;
  lit = applyFog(lit, vW);
  gl_FragColor = vec4(lit, 1.0);
  ${FRAG_END}
}
`;
export function createBannerMaterial(U, tex, colorLinear, flagW = 1) {
  return new THREE.ShaderMaterial({
    name: 'SancakBanner',
    uniforms: {
      ...U, uPhase: { value: Math.random() * 6 }, uFlagW: { value: flagW }, uMap: { value: tex },
      uColor: { value: new THREE.Color(colorLinear[0], colorLinear[1], colorLinear[2]) }, uUseMap: { value: tex ? 1 : 0 },
      uHighlight: { value: new THREE.Color(0, 0, 0) },
    },
    vertexShader: BANNER_VS,
    fragmentShader: BANNER_FS,
    side: THREE.DoubleSide,
  });
}

// ---------------------------------------------------------------- particles (smoke / fire / glow)
const PARTICLE_VS = /* glsl */`
${COMMON_GLSL}
attribute vec4 aP;      // phase, speed, type (0 smoke, 1 fire, 2 glow, 3 ember), size
uniform float uPixelScale;
varying float vA;
varying vec3 vC;
varying float vType;
void main() {
  vec3 base = position;
  float type = aP.z;
  float t = fract(uTime * aP.y + aP.x);
  vec3 p = base;
  float size = aP.w;
  float a = 1.0;
  vec3 c = vec3(1.0);
  if (type < 0.5) {               // smoke
    float rise = t * 7.0;
    p += vec3(sin(t * 3.0 + aP.x * 20.0) * 0.5 * t, rise, cos(t * 2.3 + aP.x * 13.0) * 0.4 * t);
    p.xz += uWind * 260.0 * t * t;
    size *= 0.29 + t * 1.93;
    a = smoothstep(0.0, 0.09, t) * (1.0 - t) * 0.39;
    vec3 sm = s2l(vec3(0.62, 0.60, 0.58));
    c = sm * (uSkyAmb * 1.2 + uSunColor * 0.6);
  } else if (type < 1.5) {        // fire
    p += vec3(sin(t * 9.0 + aP.x * 30.0) * .16, t * .96, cos(t * 7.0 + aP.x * 17.0) * .16)*size;
    size *= 1.0 - t * 0.78;
    a = smoothstep(0.0, 0.08, t) * (1.0 - t);
    c = mix(s2l(vec3(1.0, 0.66, 0.16)), s2l(vec3(0.85, 0.22, 0.05)), t) * 1.6;
  } else if (type < 2.5) {        // night glow (torch / window halo)
    float fl = 0.8 + 0.2 * sin(uTime * 8.0 + aP.x * 40.0);
    a = uNight * 0.85 * fl;
    c = s2l(vec3(1.0, 0.68, 0.32)) * 1.4;
  } else {                         // embers
    p += vec3(sin(t * 5.0 + aP.x * 9.0) * 0.8 * t, t * 5.0, cos(t * 4.0 + aP.x * 7.0) * 0.8 * t);
    a = (1.0 - t) * step(0.0, sin(uTime * 13.0 + aP.x * 50.0));
    c = s2l(vec3(1.0, 0.5, 0.15)) * 2.0;
  }
  vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(size * uPixelScale / max(-mv.z, 0.1), 0.0, 256.0);
  float fogf = fogAmount((modelMatrix * vec4(p, 1.0)).xyz);
  vA = a * (1.0 - fogf);
  vC = c;
  vType = type;
}
`;
const PARTICLE_FS = /* glsl */`
varying float vA;
varying vec3 vC;
varying float vType;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float d = length(q) * 2.0;
  if (d > 1.0) discard;
  float soft = vType < 0.5 ? (1.0 - d) * (1.0 - d) * (0.75 + 0.25 * sin(q.x * 9.0 + q.y * 7.0)) : pow(1.0 - d, 1.6);
  if (vType>.5 && vType<1.5) {
    float tip = .5-q.y;
    float x = (q.x+.085*sin(tip*7.)*tip)*(1.22+tip*2.3);
    soft = .29*soft+.72*max(0.,1.-length(vec2(x,q.y)*2.));
  }
  gl_FragColor = vec4(vC, vA * soft);
  ${FRAG_END}
}
`;
export function createParticleMaterial(U, additive) {
  return new THREE.ShaderMaterial({
    name: additive ? 'SancakGlow' : 'SancakSmoke',
    uniforms: { ...U, uPixelScale: { value: 600 } },
    vertexShader: PARTICLE_VS,
    fragmentShader: PARTICLE_FS,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}

// ---------------------------------------------------------------- weather (rain / snow around camera)
const WEATHER_VS = /* glsl */`
${COMMON_GLSL}
uniform vec3 uOrigin;     // camera position
uniform vec3 uBox;        // box size
uniform float uKindW;     // 0 rain, 1 snow
uniform float uFall;      // fall speed
uniform float uPixelScale;
uniform float uIntensity;
attribute float aSeed;
varying float vA;
varying float vKind;
void main() {
  vec3 p = position;
  p.y -= uTime * uFall * (0.8 + aSeed * 0.4);
  if (uKindW > 0.5) { p.x += sin(uTime * 0.9 + aSeed * 30.0) * 1.2; p.z += cos(uTime * 0.7 + aSeed * 21.0) * 1.2; }
  p.xz += uWind * uTime * 900.0;
  vec3 rel = mod(p - uOrigin + uBox * 0.5, uBox) - uBox * 0.5;
  vec3 w = uOrigin + rel;
  vec4 mv = viewMatrix * vec4(w, 1.0);
  gl_Position = projectionMatrix * mv;
  float sz = uKindW > 0.5 ? 0.22 : 0.5;
  gl_PointSize = clamp(sz * uPixelScale / max(-mv.z, 0.1), 1.0, 48.0);
  float edge = 1.0 - smoothstep(0.35, 0.5, max(abs(rel.x) / uBox.x, abs(rel.z) / uBox.z));
  vA = edge * step(aSeed, uIntensity) * (uKindW > 0.5 ? 0.9 : 0.42);
  vKind = uKindW;
}
`;
const WEATHER_FS = /* glsl */`
uniform vec3 uTintW;
varying float vA;
varying float vKind;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float a;
  if (vKind > 0.5) { float d = length(q) * 2.0; a = 1.0 - smoothstep(0.4, 1.0, d); }
  else { a = (1.0 - smoothstep(0.02, 0.07, abs(q.x + q.y * 0.12))) * (1.0 - smoothstep(0.3, 0.5, abs(q.y))); }
  if (a * vA < 0.01) discard;
  gl_FragColor = vec4(uTintW, a * vA);
  ${FRAG_END}
}
`;
export function createWeatherMaterial(U) {
  return new THREE.ShaderMaterial({
    name: 'SancakWeather',
    uniforms: {
      ...U, uOrigin: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(60, 40, 60) }, uKindW: { value: 0 },
      uFall: { value: 30 }, uPixelScale: { value: 600 }, uIntensity: { value: 1 }, uTintW: { value: new THREE.Color(0.7, 0.75, 0.82) },
    },
    vertexShader: WEATHER_VS,
    fragmentShader: WEATHER_FS,
    transparent: true,
    depthWrite: false,
  });
}

// ---------------------------------------------------------------- sky dome
const SKY_VS = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
const SKY_FS = /* glsl */`
${COMMON_GLSL}
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunTrue;     // real sun direction (may be below horizon)
uniform vec3 uMoonDir;
uniform vec3 uSunDisc;
uniform vec3 uCloudLit;
uniform vec3 uCloudDark;
uniform float uStars;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float el = d.y;
  vec3 col = mix(uHorizon, uZenith, pow(smoothstep(-0.02, 0.85, el), 0.55));
  float sd = dot(d, uSunTrue);
  float glowAmt = pow(max(sd, 0.0), 6.0);
  col += uFogSunColor * glowAmt * 0.45 * smoothstep(-0.3, 0.1, el);
  col = mix(fogTint(d), col, smoothstep(-0.12, 0.06, el));
  // sun disc + bloom
  col += uSunDisc * (smoothstep(0.99935, 0.99965, sd) * 6.0 + pow(max(sd, 0.0), 400.0) * 0.8) * step(-0.02, el);
  // moon
  float md = dot(d, uMoonDir);
  float moon = smoothstep(0.99955, 0.99975, md);
  col += vec3(0.75, 0.8, 0.9) * moon * (0.3 + uNight * 1.2);
  col += vec3(0.08, 0.1, 0.14) * pow(max(md, 0.0), 200.0) * uNight;
  // stars
  if (uStars > 0.01 && el > 0.0) {
    vec3 sp = d * 260.0;
    vec3 cell = floor(sp);
    float h = hash13(cell);
    float st = step(0.996, h) * (1.0 - smoothstep(0.08, 0.32, length(fract(sp) - 0.5)));
    float tw = 0.6 + 0.4 * sin(uTime * (2.0 + h * 5.0) + h * 40.0);
    col += vec3(0.9, 0.92, 1.0) * st * tw * uStars * smoothstep(0.0, 0.25, el) * 1.6;
  }
  // clouds
  if (el > -0.02) {
    vec2 cp = d.xz / (el + 0.18) * 1.7 + uWind * uTime * 9.0;
    float c = fbm3(cp) * 0.75 + fbm3(cp * 2.7 + 5.0) * 0.25;
    float cov = smoothstep(1.0 - uCloudCover - 0.12, 1.0 - uCloudCover + 0.32, c) * smoothstep(-0.02, 0.18, el);
    float lit = clamp(0.5 + 0.5 * dot(normalize(vec3(d.x, 0.0, d.z) + vec3(1e-4)), normalize(vec3(uSunTrue.x, 0.0, uSunTrue.z) + vec3(1e-4))), 0.0, 1.0);
    vec3 cc = mix(uCloudDark, uCloudLit, lit * 0.6 + 0.4 * (1.0 - c));
    col = mix(col, cc, cov * 0.9);
  }
  gl_FragColor = vec4(col, 1.0);
  ${FRAG_END}
}
`;
export function createSkyMaterial(U) {
  return new THREE.ShaderMaterial({
    name: 'SancakSky',
    uniforms: {
      ...U, uZenith: { value: new THREE.Color(0.2, 0.35, 0.6) }, uHorizon: { value: new THREE.Color(0.6, 0.66, 0.7) },
      uSunTrue: { value: new THREE.Vector3(0, 1, 0) }, uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
      uSunDisc: { value: new THREE.Color(1, 0.9, 0.7) }, uCloudLit: { value: new THREE.Color(1, 1, 1) },
      uCloudDark: { value: new THREE.Color(0.5, 0.5, 0.55) }, uStars: { value: 0 },
    },
    vertexShader: SKY_VS,
    fragmentShader: SKY_FS,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
  });
}

// ---------------------------------------------------------------- ribbons (path / roads)
const RIBBON_VS = /* glsl */`
${COMMON_GLSL}
attribute float aSide;
attribute vec2 aDir;
attribute float aDist;
uniform float uWidth;
uniform float uLift;
varying float vSide;
varying float vDist;
varying vec3 vW;
void main() {
  vec3 p = position;
  vec2 perp = vec2(-aDir.y, aDir.x);
  p.xz += perp * aSide * uWidth * 0.5;
  p.y += uLift;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz;
  vSide = aSide;
  vDist = aDist;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
const RIBBON_FS = /* glsl */`
${COMMON_GLSL}
uniform vec3 uColor;
uniform float uDash;     // dash length (0 = solid road)
uniform float uOpacity;
uniform float uTotal;    // total length (for fade near end)
varying float vSide;
varying float vDist;
varying vec3 vW;
void main() {
  float s = abs(vSide);
  float a;
  vec3 col;
  if (uDash > 0.0) {
    float k = fract(vDist / uDash - uTime * 0.7);
    float dash = smoothstep(0.0, 0.08, k) * (1.0 - smoothstep(0.55, 0.63, k));
    float core = 1.0 - smoothstep(0.25, 0.55, s);
    float glow = 1.0 - smoothstep(0.4, 1.0, s);
    col = uColor * (1.2 + core * 0.8);
    a = (core * dash * 0.95 + glow * 0.32) * uOpacity;
    a *= smoothstep(0.0, 1.5, vDist) * (1.0 - smoothstep(uTotal - 0.5, uTotal, vDist));
  } else {
    float n = vnoise(vW.xz * 1.3);
    a = (1.0 - smoothstep(0.45 + n * 0.25, 1.0, s)) * uOpacity;
    vec3 alb = uColor * (0.85 + 0.3 * n);
    alb = mix(alb, s2l(vec3(0.92, 0.94, 0.97)), uSeason.w * 0.45);
    col = shade(alb, vec3(0.0, 1.0, 0.0), 1.0, cloudShadow(vW.xz));
    col = applyFog(col, vW);
    a *= 1.0 - fogAmount(vW) * 0.5;
  }
  gl_FragColor = vec4(col, a);
  ${FRAG_END}
}
`;
export function createRibbonMaterial(U, colorLinear, dash, width) {
  return new THREE.ShaderMaterial({
    name: dash ? 'SancakPath' : 'SancakRoad',
    uniforms: {
      ...U, uColor: { value: new THREE.Color(colorLinear[0], colorLinear[1], colorLinear[2]) }, uDash: { value: dash },
      uOpacity: { value: 1 }, uWidth: { value: width }, uLift: { value: 0.12 }, uTotal: { value: 1e9 },
    },
    vertexShader: RIBBON_VS,
    fragmentShader: RIBBON_FS,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
}

// ---------------------------------------------------------------- decal rings / blob shadows
const RING_VS = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;
const RING_FS = /* glsl */`
uniform vec3 uColor;
uniform float uOpacity;
uniform float uRadius;  // 0..1 ring centre radius
uniform float uWidthR;  // ring half width
uniform float uMode;    // 0 ring, 1 shadow blob, 2 filled pulse
uniform float uTimeR;
varying vec2 vUv;
void main() {
  float d = length(vUv - 0.5) * 2.0;
  float a;
  if (uMode < 0.5) {
    a = 1.0 - smoothstep(uWidthR * 0.5, uWidthR, abs(d - uRadius));
    float ang = atan(vUv.y - 0.5, vUv.x - 0.5);
    a *= 0.75 + 0.25 * step(0.0, sin(ang * 12.0 + uTimeR * 2.0));
  } else if (uMode < 1.5) {
    a = (1.0 - smoothstep(0.2, 1.0, d)) * 0.55;
  } else {
    a = (1.0 - smoothstep(uRadius - uWidthR, uRadius, d)) * smoothstep(uRadius - uWidthR * 3.0, uRadius, d);
  }
  if (a * uOpacity < 0.003) discard;
  gl_FragColor = vec4(uColor, a * uOpacity);
  ${FRAG_END}
}
`;
export function createRingMaterial(colorLinear, mode = 0) {
  return new THREE.ShaderMaterial({
    name: 'SancakRing',
    uniforms: {
      uColor: { value: new THREE.Color(colorLinear[0], colorLinear[1], colorLinear[2]) }, uOpacity: { value: 1 },
      uRadius: { value: 0.8 }, uWidthR: { value: 0.08 }, uMode: { value: mode }, uTimeR: { value: 0 },
    },
    vertexShader: RING_VS,
    fragmentShader: RING_FS,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -6,
    blending: THREE.NormalBlending,
  });
}

// Exposed for shader validation tests.
export const SHADER_SOURCES = {
  terrain: [TERRAIN_VS, TERRAIN_FS], water: [WATER_VS, WATER_FS], object: [OBJECT_VS, OBJECT_FS], veg: [VEG_VS, VEG_FS],
  banner: [BANNER_VS, BANNER_FS], particle: [PARTICLE_VS, PARTICLE_FS], weather: [WEATHER_VS, WEATHER_FS], sky: [SKY_VS, SKY_FS],
  ribbon: [RIBBON_VS, RIBBON_FS], ring: [RING_VS, RING_FS],
};
