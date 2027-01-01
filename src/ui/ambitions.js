import { DAYS_PER_YEAR } from '../sim/calendar.js';
import { el } from './ui.js';
import { LANG } from '../i18n/index.js';
import { ambitions, backWish, canBackWish, WISHES } from '../sim/ambitions.js';
import { word, freeParty } from '../sim/annals.js';
const L=(tr,en)=>LANG==='en'?en:tr;
export function ambitionsPage(ctx,root,refresh){
  const g=ctx.g,p=g.player,pos=g.parties[p.partyId],grid=el('div.df-grid');
  root.append(el('p',{},L('Hanlarda ve pazarda duydukların üç günde bir yenilenir. Bir dileğe 50 fersah içinde destek ol. Başarıya ulaşırsa ilişkiniz 5 artar.',
    'Word from taverns and markets arrives every three days. Back a wish within 50 leagues. Success improves relations by five.')),grid);
  for(const {a,s,h} of ambitions(g)){
    const distance=Math.ceil(Math.hypot(pos.x-s.x,pos.y-s.y));
    if(distance>420&&!a.backed&&!p.known[s.id])continue;
    const face=h.birthDay!=null?h:{...h,birthDay:g.day-DAYS_PER_YEAR*h.age};
    const achieved=a.done!=null?(a.success?L('Muradına erdi','Fulfilled'):L('Yarım kaldı','Unfinished')):null;
    const ready=canBackWish(g,h);
    const reason=!freeParty(g)?L('Bölüğüne dön.','Rejoin your party.')
      : h.prisonerOf?L('Esaret altında.','Held captive.')
      : distance>50?L('50 fersaha kadar yaklaş.','Approach within 50 leagues.')
      : p.gold<80?L('80 altın gerek.','You need 80 gold.')
      : L('Dileği gerçekleştirmeye vakit kalmadı.','There is no longer enough time.');
    grid.append(el('article.df-card',{},el('div.df-row',{},ctx.heroPortrait(face,72),
      el('div',{},el('h3',{},h.name),s.name,' · ',distance,L(' fersah',' leagues'))),
      el('p',{},word(WISHES[a.kind])),
      achieved?el('strong.gold',{},achieved):a.kind==='return'?el('p.df-note',{},L('Soyunun ordusu bu toprağı geri istiyor.','Their clan is pressing its claim.')):
      el('div.df-row',{},el('progress',{value:a.progress,max:5,'aria-label':word(WISHES[a.kind])}),
        a.backed?L('Destek verdin','Backed'):el('button.sk-btn.small',{disabled:!ready,
          onclick:()=>backWish(g,h.id)&&refresh()},L('Destekle · 80 altın','Support · 80 gold')),
        !a.backed&&!ready?el('small.df-note',{},reason):null)));
  }
  if(!grid.childElementCount)grid.append(el('p.df-note',{},L('Bir şehre yaklaş ve ilk haberleri bekle.','Approach a town and wait for news.')));
}
