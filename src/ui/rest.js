import { el, panel } from './ui.js';
import { LANG } from '../i18n/index.js';
import { HOURS, spendTime } from '../sim/time.js';
import { daylightAt } from '../sim/calendar.js';
import { paintHours } from '../gfx/hours.js';
export { HOURS };

const labels={
  room:['Handa bir gece','At the inn'], rest:['Mola','Rest'], recovery:['Nekahet','Convalescence'],
  bath:['Hamam','Bathhouse'], bench:['Sıcak taş','The heated stone'], barber:['Berber','Barber'],
  book:['Kütüphane','Library'], heal:['Şifahane','Infirmary'], feast:['Bayram','Festival'],
  penance:['Kefaret','Penance'], shrine:['Mola','Respite'], song:['Ozanın türküsü','A minstrel’s song'],
  refine:['Ocak','Furnace'], melt:['Eritme','Smelting'], forge:['Örs başında','At the anvil'],
  armour:['Zırh tezgâhı','Armour bench'], drill:['Bölük talimi','Company drill'],
  prayer:['Dua','Prayer'], offering:['Adak','Offering'], council:['Divan','Council'],
  audience:['Beylere ziyafet','Feast of lords'], net:['Dalyan','Fishery'], favour:['Bir iyilik','A favour'],
  bridge:['Köprü onarımı','Bridge repairs'],
  dice:['Zar masası','Dice'], highTable:['Yüksek masa','High table'], wall:['İnce duvar','Thin wall'],
  round:['Bir tur','A round'], banquet:['Şölen','Banquet'], house:['Fenerler sönerken','Lanterns at dusk'],
  field:['Hasat','Fieldwork'], rustle:['Sürü peşinde','After the herd'], night:['Gece işi','Night work'],
  company:['Handa akşam','Evening at the inn'], beg:['Sadaka','Alms'], kin:['Aileye yardım','Helping the family'],
  saga:['Destan','Saga'], tale:['Yoldaş hikâyesi','Companion’s tale'], road:['Yol molası','By the roadside'],
  fish:['Balık vakti','Fishing'], hunt:['İz peşinde','On the trail'], explore:['Keşif','Exploration'],
  battle:['Meydan dağılıyor','After the battle'], captivity:['Esaret','Captivity'], raid:['Baskın','Raid'],
  siege:['Kuşatma','Siege'], build:['Kuşatma kampı','Siege camp'], tourney:['Er meydanı','Tournament']
};
const en=LANG==='en';
export const duration=h=> {
  const mins=Math.round(h*60);
  const whole=Math.floor(mins/60), rest=mins%60;
  if(!rest)return whole+(en?' h':' sa');
  return (whole?whole+(en?' h ':' sa '):'')+rest+(en?' min':' dk');
};
export const costTime=h=>h ? ' · '+duration(h) : '';
export function clock(h) {
  const m=Math.floor(h*60+1e-7);
  return String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
}

export const stay=(ctx,hours,heal=false)=>spendTime(ctx,hours,{heal});

// One receipt per action. No live simulation runs in the animation loop.
// Effects with their own aftermath may postpone the save until it is resolved.
export async function passage(ctx,kind,hours=HOURS[kind],opts={}) {
  if (!hours || !ctx.sim?.advance) return null;
  const receipt=spendTime(ctx,hours,opts);
  if (opts.paid) receipt.gold-=opts.paid;
  const {g}=ctx;
  if (g.heroes[g.player.heroId]?.alive===false) return receipt;
  if (!receipt.interrupt && opts.save!==false) ctx.save?.();
  if (receipt.hours>0 && typeof document!=='undefined') {
    const place=opts.place || ctx.inTown?.s?.name;
    const title=labels[kind][+en]+(place?' · '+place:'');
    await restDial(title,receipt,kind,g.calendarOffset);
  }
  ctx.inTown?.refreshTime?.();
  ctx.refresh?.();
  if (receipt.interrupt && !opts.handle) ctx.handleInterrupt?.(receipt.interrupt);
  return receipt;
}

export function restDial(title,{start,hours,gold,healed},kind,calendarOffset=0) {
  return new Promise(resolve=>{
    let frame,timer;
    const p=panel(title,{cls:'sk-rest',onClose:()=>{
      cancelAnimationFrame(frame);clearTimeout(timer);resolve();
    }});
    p.root.dataset.activity=kind;
    const cv=el('canvas',{width:960,height:320,'aria-hidden':'true'});
    const label=el('strong.gold');
    const details=el('div.sk-rest__detail');
    const end=start+hours;
    const changes=[clock(start)+' → '+clock(end)];
    const days=Math.floor((end+1e-9)/24)-Math.floor(start/24);
    if(days)changes.push('+'+days+(en?(days>1?' days':' day'):' gün'));
    if(gold)changes.push((gold>0?'+':'')+gold+(en?' gold':' altın'));
    if(healed>0)changes.push('+'+healed+(en?' recovered':' iyileşen'));
    details.textContent=changes.join('  ·  ');
    p.body.append(cv,el('button.sk-btn.small',{onclick:p.close},en?'Skip':'Atla'),label,details);
    const c=cv.getContext('2d');
    if(!c) return p.close();
    c.scale(2,2);
    const origin=performance.now(), reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ms=hours>=12?1650:hours>=2?1120:800;
    let last=-Infinity;
    function paint(now) {
      if(now-last<30){frame=requestAnimationFrame(paint);return;}
      last=now;
      const u=reduced ? 1 : Math.min(1,Math.max(0,(now-origin)/ms));
      const t=u*u*(3-2*u), hour=start+hours*t;
      // For multi-day stays animate a representative day, avoiding a strobe.
      const sky=hours>24 ? start+(hours%24 || 24)*t : hour;
      // The clock shows elapsed campaign time. Light follows the calendar
      // day, including pre-migration saves and the last day of a long rest.
      paintHours(c,kind,sky,t,daylightAt(Math.floor(hour/24)+calendarOffset));
      label.textContent=clock(hour)+'  ·  +'+duration(hours);
      if(u<1) frame=requestAnimationFrame(paint);
      else timer=setTimeout(p.close,reduced?650:270);
    }
    frame=requestAnimationFrame(paint);
  });
}
