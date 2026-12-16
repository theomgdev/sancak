import { LANG } from '../i18n/index.js';
import { el, panel } from './ui.js';
import { brush, TAU } from '../gfx/folio.js';
import { renderPortrait } from '../gfx/portrait.js';
import { CULTURES } from '../data/cultures.js';
import { DAYS_PER_YEAR } from '../sim/game.js';

const t = (tr,en) => LANG === 'en' ? en : tr;

export function earlierFamily(h) {
  const n = h.children?.length || 0;
  return (n ? t(' · Önceki çocuk sayısı ',' · Children already born ')+n : '') +
    (h.pregnancyStage ? t(' · Çocuk bekliyor',' · Expecting a child') : '');
}

function miniature(canvas, g, event, a, b, child) {
  const c = canvas.getContext('2d');
  if (!c) return () => {};
  c.scale(2,2);
  const {box,line,dot,star,glow,grad,fill} = brush(c);
  const wedding = event.kind === 'wedding', near = event.kind === 'near';
  const gold = '#e4bb72', lit = '#fff0b7';
  const faces = new Map();
  function portrait(h,x,y,r,opacity=1) {
    if (!h) return;
    if (!faces.has(h.id)) faces.set(h.id,renderPortrait(h.genes,{
      age:Math.max(0,((h.deathDay ?? event.day)-h.birthDay)/DAYS_PER_YEAR),
      female:h.female,culture:h.culture,dead:!h.alive,frame:'round',size:Math.ceil(r*4),
      attire:{tier:4,colors:CULTURES[h.culture]?.colors}
    }));
    c.save(); c.globalAlpha = opacity;
    dot('#1b1820',x,y,r+5);
    for(let i=0;i<48;i++){
      const q=i*TAU/48;
      dot(i%2?gold:lit,x+(r+2)*Math.cos(q),y+(r+2)*Math.sin(q),i%2?1:1.6);
    }
    c.drawImage(faces.get(h.id),x-r,y-r,r*2,r*2);
    c.restore();
  }
  const start=performance.now(), reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let timer;
  function paint() {
    const time = reduced.matches ? 6 : (performance.now()-start)/1000;
    const ease = 1-Math.pow(1-Math.min(1,time/1.9),3);
    box(grad(0,300,wedding?'#491e28':'#132b35','#243238','#100f16'),0,0,720,300);
    glow(360,150,287,wedding?'#b2502f':'#489e91',.47);
    for (const d of [-1,1]) {
      c.save();c.translate(360,0);c.scale(d,1);
      fill(grad(0,240,'#8a3c34','#531e29','#311825'),'M0 0H360V300H314Q328 200 276 119Q98 111 0 0Z','#ba824b',2);
      for(let j=0;j<6;j++) {
        c.beginPath();c.moveTo(16+j*46,0);c.quadraticCurveTo(180+j*21,128-j*12,317,124-j*8);
        c.lineWidth=8-j; c.strokeStyle='#260f203b'; c.stroke();
      }
      for(let j=0;j<31;j++) star(16+j*11,11,3,gold);
      for(let i=0;i<3;i++) {
        const x=218+i*48,y=48+21*Math.sin(i*2+1);
        line('#c0a066',.9,x,0,x,y);
        glow(x,y,34+3*Math.sin(time*3+i),'#ffb047',.64);
        dot(gold,x,y,5,10);dot(lit,x,y,3,7);
      }
      c.restore();
    }
    for(let i=0;i<67;i++){
      const x=(i*113+6*Math.sin(time+i))%720, y=(i*123+time*(4+i%4))%300;
      star(x,y,1+i%3,'#ffdd965c');
    }
    for(let i=0;i<24;i++){
      const q=(i/24)*TAU+time*.018;
      star(360+130*Math.cos(q),145+127*Math.sin(q),i%3===0?6:3,'#ddaf6a99');
    }
    if(wedding) {
      for(const [d,h] of [[-1,a],[1,b]]) {
        portrait(g.heroes[h?.mother],360+228*d,125,35,.9);
        portrait(g.heroes[h?.father],360+254*d,199,32,.86);
        portrait(h,360+d*(93+44*(1-ease)),146,82);
      }
      for(const d of [-1,1]) {
        c.beginPath(); c.arc(360+d*(10+29*(1-ease)),216,18,0,TAU);
        c.strokeStyle=grad(197,235,gold,lit,'#a57539',gold);c.lineWidth=4;c.stroke();
      }
      star(360,201,8+Math.sin(time*2)*2,lit);
    } else {
      for (const [d,h] of [[-1,a],[1,b]]) portrait(h,360+d*(172+18*(1-ease)),149,56);
      if(child) portrait(child,360,147+4*Math.sin(time*1.5),91* (.78+ease*.22));
      else {
        glow(360,140,109,'#ffe8ac',.5);
        dot(lit,360,121,43);
        dot('#3b5555',373,110,near?22:40);
        star(386,106,11,gold);
        const swing=5*Math.sin(time*1.6);
        c.save(); c.translate(360+swing,198); c.rotate(swing*.012);
        fill(grad(-30,24,'#f5cb7b','#83432e','#381c1d'),'M-62 -23Q0 -5 62 -23Q48 38 0 26Q-48 38 -62 -23Z',gold,2);
        for(let j=-3;j<=3;j++)star(j*12,4-j*j,5,gold);
        c.restore();
        for(let j=-4;j<=4;j++) dot(j<(near?4:-2)?lit:'#977755',360+j*14,250,3.2);
      }
    }
    for(const y of [5,294]) line('#bd945e',1,5,y,715,y);
    if(time<6 && canvas.isConnected) timer=setTimeout(paint,1000/24);
  }
  paint();
  return () => { clearTimeout(timer); faces.clear(); };
}

export function showMoment(ctx) {
  const g=ctx.g, queue=g.player.familyMoments;
  const e=queue[0], a=g.heroes[e?.a], b=g.heroes[e?.b], child=g.heroes[e?.child];
  const titles={
    wedding:t('İki hane, bir ocak','Two houses, one hearth'),
    expecting:t('Müjdeli haber','Good tidings'),
    near:t('Beşik hazır','The cradle is ready'),
    birth:t('Hoş geldin, küçük can','Welcome, little one')
  };
  if (!a || !Object.prototype.hasOwnProperty.call(titles,e.kind) || (e.kind==='birth' && !child)) { queue.shift(); return; }
  const names=[a.name,b?.name].filter(Boolean).join('  ·  ');
  const story={
    wedding:t('Kına yakıldı, yüzükler takıldı. Bu gece iki hanenin sofrası bir.', 'Henna stains the palms. Rings catch the light. Tonight two families share one table.'),
    expecting:t('Bir çocuk bekliyorsunuz. Sandıktan ilk kundak bezi çıktı.', 'You are expecting a child. The first length of swaddling linen is out of the chest.'),
    near:t('Doğuma son günler kaldı. Ocağın başında bir ninni mırıldanılıyor.', 'Only days remain. Someone is humming a lullaby beside the hearth.'),
    birth:t('İlk ağlayış, ilk nefes. Soy ağacına yeni bir dal eklendi.', 'A first cry, a first breath. A new branch on your family tree.')
  };
  let release;
  const p=panel(titles[e.kind],{cls:'sk-household',onClose:()=>{
    release?.();
    if(queue[0]===e) queue.shift();
    if(ctx.g===g) ctx.save?.();
  }});
  const canvas=el('canvas',{width:1440,height:600,'aria-hidden':'true'});
  p.body.append(canvas, el('h3',{text:child?.name || names}),
    child ? el('div.gold',{text:names}) : '', el('p',{},story[e.kind]),
    el('button.sk-btn.primary',{onclick:p.close},t('Devam','Continue')));
  if(e.kind==='wedding') ctx.save?.();
  release=miniature(canvas,g,e,a,b,child);
}
