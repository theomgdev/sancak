import { showOnMap, setOut } from './navigation.js';
import { locale,t } from '../i18n/index.js';
import { el,fmt,choice } from './ui.js';
import { GOODS } from '../data/goods.js';
import { freeParty } from '../sim/annals.js';
import { CRISES, crisisReason, reliefTerms, intervene } from '../sim/crises.js';

const L=(tr,en)=>locale().startsWith('en')?en:tr;
const days=n=>L(n+' gün',n+(n===1?' day':' days'));
const places=(g,e)=>e.towns.map(id=>g.settlements[id]?.name).filter(Boolean).join(' · ');
const stock=s=>L('Ambar ','Stores ')+fmt(s.foodStock||0)+' · '+L('Sadakat ','Loyalty ')+fmt(s.loyalty)+' · '+L('Asayiş ','Security ')+fmt(s.security);
const impact={
  succession:['Sadakat +4, asayiş +5','Loyalty +4, security +5'],
  famine:['Ambar +18','Stores +18'],
  drought:['Bağlı köylerde hane +5','Village hearths +5'],
  migration:['Ambar +8, asayiş +4','Stores +8, security +4'],
  crash:['Refah +40','Prosperity +40'],
};

function travel(ctx,s) {
  const g=ctx.g,p=g.parties[g.player.partyId];
  return el('div.df-row',{},
    ctx.focusMap?el('button.sk-btn.small',{onclick:()=>{showOnMap(ctx, s.x,s.y);}},L('Haritada gör','Show on map')):null,
    ctx.goTo && freeParty(g) && !p.inSettlement && !p.besieging?
      el('button.sk-btn.small',{onclick:()=>{setOut(ctx, s);}},L('Yola çık','Ride there')):null);
}

function appeal(ctx,e,refresh) {
  const g=ctx.g,rule=CRISES[e.kind],terms=reliefTerms(g,e);
  const info=el('article.df-card',{},
    el('small.gold',{},g.kingdoms[e.realm].name,' · ',L('En çok ','Up to '),days(e.end-g.day)),
    el('h3',{},L(...rule.name),' · ',places(g,e)),
    el('p',{},crisisReason(e)),el('p.df-note',{},L(...rule.effect)));
  if(e.local) info.append(el('p.pos',{},L('Saray yardım gönderdi. Kayıplar yarıya indi.', 'Royal aid halved the losses.')));
  if(!terms) return info;
  const s=terms.s;
  info.append(el('p',{},s.name,' · ',stock(s)),travel(ctx,s));
  const item=rule.item==='influence'?L('Nüfuz','Influence'):t(GOODS[rule.item].name);
  const bill=fmt(rule.cost)+L(' altın',' gold');
  const request=item+' × '+rule.units;
  const relief=el('article.df-card',{},el('h3',{},L('İmdat çağrısı','Call for aid')),
    el('p',{},s.name,' · ',L(...impact[e.kind])),
    el('p.df-note',{},L('Yardım buhranı bitirir. Yakındaki etkilenen şehirler yarı pay alır.',
      'Relief ends the crisis. Affected neighbours gain half the benefit.')));
  function offer(method,label,cost,can) {
    return el('button.sk-btn.small',{disabled:!can,onclick:async()=>{
      const yes=await choice(s.name,el('div',{},el('p',{},label,' · ',cost),el('p',{},L(...impact[e.kind]))),
        [{label:L('Yardım et','Send aid'),value:true,primary:true},{label:L('Vazgeç','Cancel'),value:null}]);
      if(yes) { intervene(g,e,method); refresh(); }
    }},label,' · ',cost);
  }
  relief.append(el('div.df-row',{},
    offer('fund',L(...rule.fund),bill,terms.canFund),
    offer('deliver',L(...rule.aid),request,terms.canDeliver)),
    el('p.df-note',{},L('Elindeki ','Available · '),item,' × ',fmt(terms.have),' · ',
      s.siege?L('Kuşatmada elden teslim yapılamaz.', 'A siege prevents delivery.'):
        L('Elden teslim için şehir kapısına yaklaş.', 'Approach the town gate to deliver in person.')));
  return el('section.df-grid',{},info,relief);
}

function warnings(ctx,active) {
  const g=ctx.g;
  const list=Object.values(g.settlements).filter(s=>s.kind==='town' && s.strain && !active?.towns.includes(s.id))
    .map(s=>{
      const a=s.strain;
      const kind=a.hunger>=2?'famine':a.loss>=3?'crash':a.dry>=7?'drought':null;
      return {s,kind,n:kind==='famine'?a.hunger:kind==='crash'?a.loss:a.dry};
    }).filter(row=>row.kind).sort((a,b)=>b.n-a.n).slice(0,3);
  const area=el('section.df-card',{},el('h3',{},L('Uçlardan haberler','Reports from the provinces')));
  if(!list.length && active) return null;
  if(!list.length) area.append(el('p',{},L('Yollar sakin. Uzun süren açlık, yağmursuz yazlar ve kapanan tezgâhlar burada haber olur.',
    'The roads are quiet. Watch here for food shortages, dry summers and failing workshops.')));
  const alert={famine:L('Erzak sıkıntısı','Food shortage'),drought:L('Yağış yok','No rain'),crash:L('Atölyeler sıkıntıda','Workshops struggling')};
  for(const {s,kind,n} of list) area.append(el('div.df-entry',{},
    el('small.gold',{},days(n)),el('div',{},el('strong',{},s.name,' · ',alert[kind]),el('div.df-note',{},stock(s)),travel(ctx,s))));
  return area;
}

export function crisesPage(ctx,root,refresh) {
  const kingdoms=Object.values(ctx.g.kingdoms);
  const active=kingdoms.find(k=>k.crisis);
  if(active) root.append(appeal(ctx,active.crisis,refresh));
  else root.append(el('p.pos',{},L('Şimdilik yardım bekleyen bir diyar yok.', 'No realm currently needs emergency relief.')));
  const reports=warnings(ctx,active?.crisis);
  if(reports) root.append(reports);
  const past=kingdoms.map(k=>k.lastCrisis).filter(Boolean).sort((a,b)=>b.ended-a.ended).slice(0,5);
  if(!past.length) return;
  root.append(el('h3',{},L('Geçmiş buhranlar','Past crises')));
  for(const e of past) root.append(el('div.df-entry',{},
    el('small.gold',{},e.ended===ctx.g.day?L('Bugün','Today'):days(ctx.g.day-e.ended)+L(' önce',' ago')),
    el('div',{},L(...CRISES[e.kind].name),' · ',places(ctx.g,e),
      el('div.df-note',{},e.aid?L('Hanen yardım etti.', 'Your house sent aid.'):e.local?L('Saray el uzattı.', 'The court sent aid.'):L('Halk yaralarını sardı.', 'The townsfolk recovered.')))));
}
