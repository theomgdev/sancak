import { brush } from '../gfx/folio.js';
import { rosette, ramp } from '../scenes/atelier.js';
import { passage, costTime } from './rest.js';
// Meeting the small folk of the road (sim/wayfarers.js): one card, three or four answers, and what came of it.
import { t as Tt } from '../i18n/index.js';
import { choice, toast } from './ui.js';
import { playerHero, playerParty, addTrait, changeRelation, giveSkillXp, addRenown, partyLimit } from '../sim/player.js';
import { addTroops, troopCount } from '../sim/game.js';
import { recruitsFor } from '../data/troops.js';
import { GOODS, FOOD_IDS } from '../data/goods.js';
import { RNG, hash } from '../core/rng.js';
import { wayfarerOptions, wayfarerName, sortOf } from '../sim/wayfarers.js';

const nearest = (g, p, r, kinds) => g.settlementsNear(p.x, p.y, r, kinds).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];

// a small drawn emblem for the card: staff and shell, drum, bandage, running figure, wolf's head
export function wayfarerArt(sort, size = 132) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); if (!g) return c;
  const s = size / 100;
  g.scale(s, s);
  const bg = g.createRadialGradient(50, 45, 8, 50, 50, 50); bg.addColorStop(0, '#efe3c4'); bg.addColorStop(1, '#b99c6a');
  g.fillStyle = bg; g.beginPath(); g.arc(50, 50, 46, 0, 7); g.fill();
  g.strokeStyle = '#5a4128'; g.lineWidth = 2.5; g.stroke();
  g.beginPath(); g.arc(50, 50, 41, 0, 7); g.lineWidth = 0.8; g.stroke();
  const {fill,at,dot,line,grad}=brush(g);
  const ink='#39211e', light='#fff2ca', red='#902f21', shade='#704125';
  const bronze=grad(9,87,'#81522b','#f6cc76','#9d5e2f','#ffe8a9','#613119');
  for(let i=0;i<48;i++){
    const a=i*Math.PI/24;
    dot(i%3?shade:light,50+43.5*Math.cos(a),50+43.5*Math.sin(a),i%3?.56:1.18);
  }
  dot('#53281d26',50,79,21,3.1);
  if(sort==='pilgrims'){
    // A cord follows the crook and passes through the shell.
    fill(null,'M32 80 L47 24 Q48 14 56 19 Q64 26 54 29',ink,5.8);
    fill(null,'M31 79 L46 24 Q48 14 56 19 Q64 26 54 29',bronze,2.6);
    for(let i=0;i<6;i++)line(red,2,39-i*.6,40+i*2.1,46-i*.6,42+i*2.1);
    fill(null,'M44 38 Q67 28 61 55 M46 37 Q52 39 54 56',shade,1.45);
    fill(grad(49,74,'#a47249',light,'#cea56c'),'M54 49 L62 49 Q66 53 75 63 Q78 68 71 69 Q70 74 64 72 Q60 78 55 73 Q49 76 46 71 Q41 71 42 65Z',ink,1.4);
    for(const dx of [-12,-7,0,6,12])line('#aa7949',1.1,58,52,58+dx,71-Math.abs(dx)*.37);
    dot(ink,58,52,1.6);
  }else if(sort==='wedding'){
    fill(ramp(g,22,0,78,0,'#422021','#cd4d2a','#923026','#401d1f'),'M22 38 V63 C23 80 76 80 78 63 V38Z',ink,1.6);
    fill(null,'M22 61 C23 78 76 78 78 61 M22 44 C23 61 76 61 78 44',bronze,2.8);
    for(let i=-3;i<=3;i++){
      const x=47+i*7,y=55-i*i*.78;
      line(light,1,x-3,y,x,y+15,x+4,y-1);
    }
    dot(ink,50,38,29,12);dot('#c19055',50,38,27.5,10.5);dot(grad(28,48,'#b79a6d',light),50,38,24,9);
    fill(null,'M23 24 Q37 24 51 39 M70 19 L54 38',ink,3.8);
    fill(null,'M23 23 Q37 23 51 38 M70 18 L54 37',bronze,2);
    dot(red,54,37,4);dot('#f2ac5e',53,36,1.8);
  }else if(sort==='wounded'){
    for(const flip of [1,-1])at(50,52,1,()=>{
      fill(grad(-10,10,'#c39869',light,'#d7bb88'),'M-29 -8 L25 -10 Q31 -10 31 0 Q31 10 25 10 L-31 8Z',ink,1.3);
      for(let i=-24;i<=21;i+=5)line('#98714769',.87,i,-8,i+5,8);
      dot(shade,26,0,4,9);dot('#ffdf9e',26,0,3,7);dot(ink,26,0,1.5,4);
    },.72*flip);
    fill('#98351f','M50 37 C48 46 39 54 45 59 Q50 64 55 59 Q61 53 50 37Z',ink,.9);
    fill(null,'M46 54 Q46 58 50 58','#f5c379',1.3);
  }else if(sort==='fugitive'){
    // Windblown cloak, turned head and bent trailing ankle.
    fill(grad(46,71,'#2d2325','#573733','#27171a'),'M42 47 L54 56 Q49 62 39 70 L25 68 Q25 74 22 73 L18 62 Q22 60 26 62 L37 64Z',ink,1.15);
    line('#d58f52',1,28,63,27,68);line('#c1773c',1,31,64,30,69);
    fill(grad(47,80,'#4a251f','#8e5c31','#321d18'),'M52 45 L67 54 Q71 56 69 61 L63 75 Q71 78 70 80 H56 L60 60 Q45 59 41 55Z',ink,1.5);
    line('#dfb674',1,60,64,67,66);line('#dfb674',1,59,67,66,69);
    fill(grad(30,60,'#226255','#367264','#102833'),'M60 30 Q53 45 58 54 L43 53 L32 60 L31 53 L16 54 Q37 46 39 36Z',ink,1.6);
    fill(null,'M33 57 L43 51 Q49 50 55 51 M25 52 Q37 48 41 42','#e3c57f',.65);
    fill('#498173','M54 35 Q44 46 23 51 Q35 45 39 39Z');
    fill('#15282c','M57 36 L47 51 L36 56Z');
    fill(grad(23,35,'#8d4736','#efbb81','#ac663d'),'M56 20 L65 23 Q66 26 65 27 L68 30 H66 Q67 36 63 35 L53 32Z',ink,1);
    fill('#4a2f24','M59 27 Q60 33 65 32 Q66 37 61 37 L55 34Z');
    line(ink,.7,61,26,64,25);
    fill(red,'M68 25 Q54 7 48 28 L39 34 Q52 39 62 33 L58 26Z',ink,1.4);
    fill(null,'M55 36 L65 46 L77 40','#5b201d',6);
    line('#c05932',2,55,35,65,45,76,40);
    fill('#d49b63','M74 39 L77 35 Q79 33 79 36 Q84 34 82 39 L80 42 L76 42Z',ink,.89);
    line('#7d4032',.7,78,37,80,40);line('#7d4032',.7,80,37,81,39);
    line('#f5cb79',1.5,73,39,75,43);
    line(ink,1,62,27,64,27);
    fill(null,'M49 26 Q52 19 60 20 M34 48 L42 42 M61 57 L63 62 L60 73','#fff5c870',.85);
    line('#443020',1.4,58,70,64,71);
    rosette(g,53,34,4);
  }else{
    fill(grad(20,81,'#26282a','#867461','#313039'),'M23 19 L42 33 Q50 30 58 33 L77 19 L72 44 L79 54 L72 53 L74 63 L62 64 L55 78 H45 L38 64 L26 63 L28 53 L21 54 L28 44Z',ink,1.45);
    for(const d of [-1,1])at(50,0,1,()=>{
      fill('#b78767','M14 35 L24 25 L20 41Z');
      fill('#ead5a1','M0 70 L5 50 L21 45 L14 54 L22 51 L8 62 L5 74Z');
      fill(ink,'M4 53 Q11 41 19 45 Q15 54 4 53');
      dot('#f2bc48',11,49,3,2.4);dot(ink,11,49,1.2,2.2);
      for(let i=0;i<3;i++)line('#e3d6bc80',1,3+i*3,37,6+i*4,44);
    },0,d);
    fill(ink,'M43 70 Q50 66 57 70 L52 78 H48Z');
    line('#fff4cf77',1.1,46,71,51,70);
  }
  return c;
}

export async function openWayfarer(ctx, q, forced) {
  const g = ctx.g, p = playerParty(g), me = playerHero(g);
  const inv = g.player.inventory.goods;
  const food = FOOD_IDS.reduce((a, id) => a + (inv[id] || 0) * (GOODS[id]?.foodValue || 1), 0);
  const room = partyLimit(g, ctx.sim).total - troopCount(p);
  const opts = wayfarerOptions(g, q, p, { food, room, medicine: me.skills?.medicine || 0, herbs: inv.herbs || 0, wood: (inv.hardwood || 0) + (inv.charcoal || 0) });
  const sort = sortOf(q);
  const list = opts.map(o => ({ label: o.label+costTime(o.fx?.hours), value: o.value, tip: o.tip, disabled: o.disabled, danger: o.danger }));
  if (sort !== 'wolves') list.push({ label: Tt('Selam verip geç'), value: 'leave' });
  const sub = sort === 'wolves' ? Tt(g.isNight ? 'Gece, ağaçların arasında' : 'Karlı bir öğleden sonra') : Tt('Yolda');
  const v = await choice(wayfarerName(q), opts.text || '', list, { portrait: wayfarerArt(sort), cls: 'sk-enc sk-wayfarer', locked: forced && sort === 'wolves', sub });
  if (!v || v === 'leave') return;
  const o = opts.find(x => x.value === v); if (!o) return;
  const rng = new RNG(hash(g.day, g.hour | 0, q.id.length * 7 + 1));
  applyRoadFx(ctx, q, o.fx, rng);
  const rest = Object.values(g.parties).includes(q);
  if (o.fx.slay || o.fx.scare || sort === 'wolves') { if (rest) g.removeParty(q); }
  else if (v === 'rob' || v === 'toll' || v === 'search' || v === 'hand' || v === 'carry' || v === 'hide' || (sort === 'wounded' && v === 'tend')) { if (rest) g.removeParty(q); }
  else q.met = g.day; // they remember you greeted them; clicking them again does nothing new
  if(o.fx.hours) await passage(ctx,({feast:'feast',bless:'penance',tend:'heal',carry:'heal',legend:'explore'})[v] || 'road',o.fx.hours);
  await choice(wayfarerName(q), `<p>${o.after}</p>`, [{ label: Tt('Yola devam'), primary: true }], { portrait: wayfarerArt(sort), cls: 'sk-enc sk-wayfarer' });
  ctx.markSettlementsDirty && ctx.markSettlementsDirty();
  ctx.refresh && ctx.refresh();
}

function applyRoadFx(ctx, q, fx, rng) {
  const g = ctx.g, p = playerParty(g), me = playerHero(g), inv = g.player.inventory.goods;
  if (typeof fx.gold === 'number' && fx.gold) g.player.gold = Math.max(0, g.player.gold + fx.gold);
  for (const t of ['honor', 'mercy', 'generosity', 'valor', 'calculating']) if (fx[t]) addTrait(g, t, fx[t] * 2);
  if (fx.morale) (g.player.cheer ||= []).push({ label: Tt('Yolda: {p1}', { p1: wayfarerName(q).toLocaleLowerCase('tr') }), v: fx.morale * 2, until: g.day + 3 });
  if (fx.renown) addRenown(g, fx.renown);
  if (fx.skill) giveSkillXp(g, fx.skill[0], fx.skill[1]);

  if (fx.food) { let left = fx.food; for (const id of [...FOOD_IDS].sort((a, b) => GOODS[a].basePrice - GOODS[b].basePrice)) while (left > 0 && (inv[id] || 0) > 0) { inv[id]--; left -= GOODS[id].foodValue || 1; if (!inv[id]) delete inv[id]; } }
  if (fx.burn) { const id = ['charcoal', 'hardwood'].find(k => inv[k] > 0); if (id) { inv[id]--; if (!inv[id]) delete inv[id]; } }
  if (fx.goods) for (const [id, n] of Object.entries(fx.goods)) if (n > 0 && GOODS[id]) inv[id] = (inv[id] || 0) + n;
  if (fx.recruit) { const id = recruitsFor(me.culture)[0]; if (id) addTroops(p, id, fx.recruit); }
  if (fx.wound) for (let k = 0; k < fx.wound; k++) { const t = rng.pick(p.troops.filter(x => x.count > x.wounded)); if (t) t.wounded++; }
  if (fx.crime) { const s = nearest(g, p, 200, ['town', 'castle']); const kid = s && g.kingdomOfSettlement(s)?.id; if (kid) { g.player.crimes ||= {}; g.player.crimes[kid] = (g.player.crimes[kid] || 0) + fx.crime; } }
  if (fx.rel) { const s = g.settlements[q.home] || nearest(g, p, 120, ['village', 'town']); for (const n of s?.notables || []) changeRelation(g, n, fx.rel); }
  if (fx.relLord) { const s = nearest(g, p, 200, ['castle', 'town']); const h = s && g.heroes[g.clans[s.owner]?.leader]; if (h) changeRelation(g, h, fx.relLord); }
  if (fx.lair) {
    const lair = g.settlementsNear(p.x, p.y, 400, ['hideout']).find(s => !s.cleared && !g.player.known[s.id]);
    if (lair) { g.player.known[lair.id] = true; toast(Tt('Haritana işaretledin: {p1}.', { p1: lair.name }), 'good'); }
  }
  giveSkillXp(g, 'leadership', 10);
}
