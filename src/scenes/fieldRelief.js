// Orthographic relief under the hand-painted units. One indexed mesh, one upload
// of the original field painting. Keep the playable lane level for the decal pass.
import { Noise2 } from '../core/noise.js';
import { hash, clamp } from '../core/rng.js';

export function fieldMesh(seed, terrain, rect, siege) {
  const n = new Noise2(hash(seed, 0xa872));
  const cols = 320, rows = 200, stride = cols + 1;
  const xyz = new Float32Array(stride * (rows + 1) * 3);
  const faces = new Uint16Array(rows * cols * 6);
  const amplitude = terrain === 'hills' ? 105 : terrain === 'marsh' ? 14 : 64;
  let v = 0, f = 0;
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const x = rect.x + rect.w * i / cols, y = rect.y + rect.h * j / rows;
      const edge = clamp(Math.max((Math.abs(x - 700) - 615) / 270, (Math.abs(y - 460) - 340) / 260), 0, 1);
      // Feather to a level apron at the near edge so a raised ridge cannot
      // uncover the background below the mesh on a tall screen.
      const apron = clamp((rect.y + rect.h - y) / 240, 0, 1);
      const k = siege && y < 350 ? 0 : apron * edge * edge * (3 - 2 * edge);
      xyz[v++] = x;
      xyz[v++] = y;
      xyz[v++] = k * amplitude * (0.4 + n.fbm(x / 270, y / 270, 4) * 0.62 + n.ridged(x / 180, y / 180, 3) * 0.45);
      if (i && j) {
        const a = j * stride + i;
        faces[f++] = a - stride - 1; faces[f++] = a - stride; faces[f++] = a;
        faces[f++] = a - stride - 1; faces[f++] = a; faces[f++] = a - 1;
      }
    }
  }
  function elevation(x, y) {
    const u = clamp((x - rect.x) / rect.w * cols, 0, cols);
    const v = clamp((y - rect.y) / rect.h * rows, 0, rows);
    const i = Math.min(cols - 1, Math.floor(u)), j = Math.min(rows - 1, Math.floor(v)), a = 3 * (j * stride + i) + 2;
    const dx = u - i, dy = v - j;
    return xyz[a] * (1 - Math.max(dx,dy)) + xyz[a+3*(stride+1)] * Math.min(dx,dy)
      + (dx > dy ? xyz[a+3] * (dx-dy) : xyz[a+3*stride] * (dy-dx));
  }
  return { xyz, faces, elevation };
}

// A continuous frame for the two formations, including standard bearers. Reserve
// space for both the top plates and the card hand, independent of screen ratio.
export function fieldFrame(stacks, width, height, pitch, space = null) {
  let l = Infinity, r = -Infinity, a = Infinity, b = -Infinity;
  for (const v of stacks) {
    if (v.gone || v.routing) continue;
    l = Math.min(l, v.ax - v.w / 2); r = Math.max(r, v.ax + v.w / 2);
    const lift = v.onWall ? (space?.wall || 0) / pitch : 0;
    a = Math.min(a, v.ay - v.d / 2 - lift); b = Math.max(b, v.ay + v.d / 2 - lift);
  }
  if (b < a) return null;
  if (space) {
    const top = a * pitch - 42, base = b * pitch + 6;
    const gap = Math.max(60, space.bottom - space.top);
    const z = Math.min(3.6, (width - 24) / (r - l + 50), gap / (base - top));
    const offset = (height * .53 - (space.top + gap / 2)) / z;
    return { x: (l + r) / 2, y: ((top + base) / 2 + offset) / pitch, z };
  }
  const z = Math.min(3.6, width * 0.58 / (r - l + 50), height * 0.56 / ((b - a) * pitch + 52));
  return { x: (l + r) / 2, y: (a + b) / 2 + (height * 0.064 / z - 14) / pitch, z };
}

// A lord can bring many tiny contingents of the same class. Reserve one
// standard for the strongest group of each class, even for a very small party.
export function standardRanks(stacks) {
  const ranks = new Map();
  for (const stack of stacks) {
    if (stack.gone || stack.routing) continue;
    let count = 0;
    for (const s of stack.sprites) if (s.st === 0) count++;
    if (count > (ranks.get(stack.cls)?.count || 0)) ranks.set(stack.cls, { stack, count });
  }
  return Array.from(ranks.values(), r => r.stack);
}

// Choose by slot, never by the jittered screen position. The cloth stays
// attached to one figure as the formation moves or a rank disappears.
export function standardBearer(rank) {
  let best = null, score = Infinity;
  for (const s of rank.sprites) {
    if (s.st !== 0) continue;
    const d = s.ox ** 2 + (s.oy + rank.dir * rank.d / 2) ** 2;
    if (d < score) { best = s; score = d; }
  }
  return best;
}

const vertex = `#version 300 es
layout(location=0) in vec3 position;
uniform vec4 rect;
uniform vec4 camera;
uniform vec2 view;
out vec2 uv;
out vec3 world;
void main(){
  world = position;
  uv = (position.xy - rect.xy) / rect.zw;
  vec2 p = (position.xy - camera.xy) * vec2(1., camera.w);
  p.y -= position.z;
  gl_Position = vec4(p * camera.z / view * vec2(2.,-2.) - vec2(0.,.06), -position.y * .0005, 1.);
}`;

const fragment = `#version 300 es
precision highp float;
uniform sampler2D albedo;
uniform vec4 sky;
uniform vec2 sun;
uniform vec4 tint;
uniform vec3 climate;
in vec2 uv;
in vec3 world;
out vec4 color;
float rand(vec2 v){
  vec3 p = fract(v.xyx * vec3(.1031,.1030,.0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x+p.y)*p.z);
}
float noise(vec2 v){
  vec2 i=floor(v), f=fract(v);
  f=f*f*(3.-2.*f);
  return mix(mix(rand(i),rand(i+vec2(1,0)),f.x),mix(rand(i+vec2(0,1)),rand(i+1.),f.x),f.y);
}
void main(){
  vec2 p = world.xy;
  vec3 col = texture(albedo,uv).rgb;
  vec3 norm = normalize(cross(dFdy(world), dFdx(world)));
  float lit = dot(norm,normalize(vec3(-sun.x,-.55,1.1)));
  float wind = sky.w;
  float cloud = noise(p*.0036+vec2(wind*.013,0.))*.77 + noise(p*.009+wind*.022)*.23;
  float field = noise(p*.024)*.5+noise(p*.064)*.3+noise(p*.22)*.2;
  float grain = noise(p*1.1)-.5;
  float tuft = noise(p*vec2(.74,.23)+.07*sin(wind+p.y*.17))-.5;
  float wear = field*.44 + grain*.07 + noise(p*.008)*.56;
  float track = abs(p.y-449.-(noise(vec2(p.x*.003,9.))-.5)*92.-(field-.5)*22.);
  float road = (1.-smoothstep(4.,30.,track))*(1.-climate.z)*.48;
  float rut = 1.-smoothstep(.3,2.5,abs(track-7.));
  vec3 soil = mix(vec3(.48,.343,.21),col,climate.x*.71);
  float bare = max(road,smoothstep(.59,.81,wear)*.74);
  col = mix(col, soil*(.75+field*.55-rut*.3*road), bare);
  col *= .80+field*.4+grain*.15+tuft*.29*(1.-bare);
  col += vec3(.11,.072,.006)*smoothstep(.52,.73,field)*(1.-climate.x);
  float shade = smoothstep(.35,.75,cloud)*sun.y;
  vec3 direct = mix(vec3(.59,.71,.83),vec3(1.22,1.12,.94),shade);
  col *= direct * clamp(.49+lit*.76,.36,1.42);
  col += vec3(.06,.08,.09)*climate.y*smoothstep(.62,.84,wear);
  col = mix(col,sky.rgb,smoothstep(.48,1.,1.-uv.y)*.56);
  color = vec4(col*mix(vec3(1.),tint.rgb,tint.a),1.);
}`;

export function createRelief(host, painting, rect, battle, light) {
  if (typeof WebGL2RenderingContext === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.className = 'bt-canvas bt-relief';
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false });
  if (!gl) return null;
  const program = gl.createProgram();
  function close() {
    canvas.remove();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
  try {
    for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, code); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader); gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const { xyz, faces, elevation } = fieldMesh(battle.seed, battle.terrain, rect, battle.siege);
    const count = faces.length;
    for (const [type, data] of [[gl.ARRAY_BUFFER, xyz], [gl.ELEMENT_ARRAY_BUFFER, faces]]) {
      gl.bindBuffer(type, gl.createBuffer()); gl.bufferData(type, data, gl.STATIC_DRAW);
    }
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, painting);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
    gl.enable(gl.DEPTH_TEST);
    const loc = name => gl.getUniformLocation(program, name);
    const camera = loc('camera'), view = loc('view'), sky = loc('sky');
    const wet = ['storm', 'rain', 'fog'].includes(battle.weather);
    gl.uniform4f(loc('rect'), rect.x, rect.y, rect.w, rect.h);
    gl.uniform2f(loc('sun'), light.sunX, wet ? .55 : 1);
    gl.uniform4f(loc('tint'), light.tint[0]/255, light.tint[1]/255, light.tint[2]/255, light.tintA);
    gl.uniform3f(loc('climate'), ['snow', 'desert'].includes(battle.terrain) ? 1 : 0, wet ? 1 : 0, battle.siege ? 1 : 0);
    host.prepend(canvas);
    return {
      close, elevation,
      draw(cam, pitch, width, height, dpr, time) {
        if (gl.isContextLost()) return false;
        const w = Math.round(width * dpr), h = Math.round(height * dpr);
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w; canvas.height = h;
          gl.viewport(0, 0, w, h);
        }
        gl.uniform2f(view, width, height);
        gl.uniform4f(camera, cam.x, cam.y, cam.z, pitch);
        gl.uniform4f(sky, light.hor[0] / 255, light.hor[1] / 255, light.hor[2] / 255, time);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
        return true;
      },
    };
  } catch (err) {
    close();
    console.warn('[battle] Canvas fallback', err);
    return null;
  }
}
