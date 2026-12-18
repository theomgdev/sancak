// Standalone study surface. Reuse game painters without booting a campaign.
import { CULTURES, CULTURE_IDS } from '../src/data/cultures.js';
import { DISCIPLINES } from '../src/sim/tourney.js';
import { fighterLook, fighterJoints, drawFighter, choreograph, poseAt, walkPose, EX_DUR } from '../src/scenes/tourneyScene.js';
import { KINDS, KIND_LABELS, layoutScene, createRenderer, figurePose, toScreen } from '../src/scenes/interior.js';
import { randomFaceForCreator, renderPortrait } from '../src/gfx/portrait.js';

const $ = id => document.getElementById(id);
const canvas = document.querySelector('canvas'), g = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const buttons = [...document.querySelectorAll('[data-view]')];
const controls = [...document.querySelectorAll('input,select')];
for (const id of CULTURE_IDS) $('culture').add(new Option(CULTURES[id].name, id));
for (const id of KINDS) $('kind').add(new Option(KIND_LABELS[id], id));
$('culture').value = 'highland';
$('kind').value = 'loft';
let view = buttons.find(b => b.dataset.view === params.get('view'))?.dataset.view || 'arena';
const maxStep = () => view === 'portrait' ? 62 : view === 'room' ? 300 : 105;
$('step').max = maxStep();
for (const input of controls) {
  const val = params.get(input.id);
  if (val === null) continue;
  if (input.type === 'checkbox') input.checked = val === '1';
  else if (input.tagName === 'SELECT') {
    if ([...input.options].some(o => o.value === val)) input.value = val;
  } else if (Number.isInteger(+val) && +val >= +input.min && +val <= +input.max) input.value = +val;
}

function skeleton(look, pose, x, y, scale) {
  const j = fighterJoints(look, pose);
  g.save();
  g.translate(x + pose.x * scale, y);
  g.scale(scale * look.size, scale * look.size);
  if (pose.fall > 0) {
    g.translate(-10, -pose.fall * 3); g.rotate(-pose.fall * 1.5); g.translate(10, 0);
  }
  function chain(sx,sy,[mx,my,ex,ey],color) {
    g.strokeStyle = color; g.lineWidth = .8;
    g.beginPath(); g.moveTo(sx,sy); g.lineTo(mx,my); g.lineTo(ex,ey); g.stroke();
    for (const [cx,cy] of [[sx,sy],[mx,my],[ex,ey]]) {
      g.fillStyle = '#241b16'; g.beginPath(); g.arc(cx,cy,1.7,0,Math.PI*2); g.fill(); g.stroke();
    }
  }
  chain(0,j.hipY,j.bl,'#93f7dd'); chain(j.bShX,j.bShY,j.ba,'#93f7dd');
  chain(0,j.hipY,j.fl,'#ffdf7a'); chain(j.fShX,j.fShY,j.fa,'#ffdf7a');
  g.restore();
}

function arena(culture, seed, genes, female, step) {
  const disc = DISCIPLINES[culture], move = $('move').value, lose = $('lose').checked;
  const look = fighterLook({ culture, color:'#912e26', genes, female, look:seed }, disc);
  const t = step/105;
  const pose = move === 'walk' ? walkPose(t) : poseAt(choreograph(move, lose ? 'lose' : 'win',
    disc.weapon, disc.special.id, lose ? 'down' : 'win', 'special'), t*EX_DUR);
  // Follow a fallen fighter just enough to keep long spear points in the frame.
  const x = 950 + 184 * (pose.fall || 0), y = 945, scale = 3.07;
  g.fillStyle = '#dfceaa'; g.fillRect(0,0,1920,1080);
  g.fillStyle = '#c8b58f'; g.fillRect(0,y,1920,1080-y);
  g.fillStyle = '#776248'; g.fillRect(0,y,1920,2);
  drawFighter(g,look,pose,x,y,scale,1);
  if ($('rig').checked) skeleton(look,pose,x,y,scale);
}

const roles = {
  tavern:'innkeeper bard wanderer lord lady gambler commoner commoner', market:'merchant bard notable commoner lady wanderer',
  loft:'lady merchant notable commoner', hall:'ruler lady guard guard priest lord', dungeon:'guard prisoner prisoner prisoner',
  smithy:'smith merchant commoner', temple:'priest commoner commoner', bath:'commoner merchant lord', camp:'commoner guard lord bard',
};
function roomJoints({L,v,t,reduced}) {
  function chain(points,color) {
    g.beginPath();
    for (const [x,y] of points) g.lineTo(x,y);
    g.strokeStyle='#241b16'; g.lineWidth=3; g.stroke();
    g.strokeStyle=color; g.lineWidth=1.5; g.stroke();
    for (const [x,y] of points) {
      g.beginPath(); g.arc(x,y,3.1,0,Math.PI*2);
      g.fillStyle=color; g.fill(); g.lineWidth=1; g.strokeStyle='#241b16'; g.stroke();
    }
  }
  for (const p of [...L.people,...L.extras]) {
    const {x,y} = toScreen(v,p.f,p.x,p.y-p.lift);
    const {sF,sN,far,near,hx,hy,lean,Sy,hipY,at} = figurePose(p,t,reduced);
    g.save();
    g.setTransform(v.s*p.sc*p.facing,0,0,v.s*p.sc,x,y);
    chain([[0,hipY],[lean,Sy],[hx,hy]],'#fff6db');
    chain([sF,far,far.slice(2)],'#93f7dd');
    chain([sN,near,near.slice(2)],'#ffdf7a');
    if (at.target) chain([at.target],'#ff684b');
    g.restore();
  }
}

let renderer, roomKey;
function room(culture,seed,step) {
  const kind = $('kind').value, timeOfDay = +$('hour').value, weather = $('weather').value;
  const key = [kind,culture,seed,timeOfDay,weather].join('/');
  if (key !== roomKey) {
    renderer?.destroy();
    const people = (roles[kind] || 'commoner guard notable').split(' ').map((role,i) => ({
      role, id:'p'+i, name:role, colors:CULTURES[culture].colors,
    }));
    const layout = layoutScene({kind, culture, seed, timeOfDay, weather, wealth:.8, people});
    const makeCanvas = (width,height) => Object.assign(document.createElement('canvas'), {width,height});
    renderer = createRenderer(layout,{ makeCanvas, onError: error => { throw error; } });
    renderer.resize(1920,1080,1);
    roomKey = key;
  }
  renderer.preview(g,step);
  if ($('rig').checked) roomJoints(renderer);
}

let lastWrite = -Infinity, pending;
function syncLink(force = false) {
  clearTimeout(pending);
  // Dragging at display refresh rate can exceed browser history limits.
  if (!force && performance.now() - lastWrite < 120) {
    pending = setTimeout(syncLink, 120);
    return;
  }
  const params = new URLSearchParams({view});
  for (const input of controls) {
    if (input.type === 'checkbox') { if (input.checked) params.set(input.id,1); }
    else params.set(input.id,input.value);
  }
  if (location.search !== '?' + params) {
    history.replaceState(null,'','?'+params);
    lastWrite = performance.now();
  }
}
function redraw() {
  const age = view === 'portrait';
  const step = +$('step').value, culture = $('culture').value, seed = +$('seed').value, female = $('female').checked;
  syncLink();
  $('number').value = age ? (18+step)+' yaş' : step+' / '+$('step').max;
  $('prev').disabled = step === 0;
  $('next').disabled = step === +$('step').max;
  const zoom = +$('zoom').value;
  if (canvas.style.width !== (zoom*100)+'%') {
    canvas.style.width = (zoom*100)+'%';
    const frame = $('frame');
    frame.scrollLeft = (frame.scrollWidth - frame.clientWidth)/2;
    frame.scrollTop = (frame.scrollHeight - frame.clientHeight)/2;
  }
  $('share').textContent = 'Bağlantıyı kopyala';
  if (view === 'room') return room(culture,seed,step);
  const genes = randomFaceForCreator(seed,culture,female);
  if (!age) return arena(culture,seed,genes,female,step);
  g.fillStyle = '#211e18'; g.fillRect(0,0,1920,1080);
  const degrees = +$('angle').value;
  $('degrees').value = degrees+'°';
  $('angle').setAttribute('aria-valuetext', degrees+' derece');
  // Preserve the original maximum yaw for previously shared studio links.
  const angle = degrees === 20 ? .35 : degrees * Math.PI / 180;
  for (const [i,yaw] of [-angle,0,angle].entries()) {
    const face = renderPortrait({...genes,yaw},{culture, female, size:620, age:18+step, frame:true,
      bareHead:i===1 || $('bare').checked});
    g.drawImage(face,10+i*640,230,620,620);
  }
}
function mode(next) {
  if (view === 'room' && next !== view) { renderer?.destroy(); renderer = roomKey = null; }
  view = next;
  for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.view === view));
  for (const el of document.querySelectorAll('[data-for]')) el.hidden = !el.dataset.for.split(' ').includes(view);
  $('step').max = maxStep();
  $('step').setAttribute('aria-label',view === 'portrait' ? 'Yaş' : 'Kare');
  redraw();
}
for (const b of buttons) b.onclick = () => mode(b.dataset.view);
let raf = 0;
for (const input of controls) input.oninput = () => {
  if (input.value === '' || !input.validity.valid) return;
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(redraw);
};
for (const input of controls) input.onchange = () => {
  cancelAnimationFrame(raf);
  if (input.value === '' || !input.validity.valid) input.value = input.defaultValue;
  redraw();
};
$('prev').onclick = () => { $('step').stepDown(); redraw(); };
$('next').onclick = () => { $('step').stepUp(); redraw(); };
$('share').onclick = async () => {
  syncLink(true);
  try { await navigator.clipboard.writeText(location.href); $('share').textContent = 'Kopyalandı'; }
  catch { $('share').textContent = 'Adres çubuğundan kopyala'; }
};
$('export').onclick = e => {
  e.currentTarget.download = ['sancak',view,$('culture').value,$('seed').value,$('step').value].join('-')+'.png';
  e.currentTarget.href = canvas.toDataURL('image/png');
};
mode(view);
