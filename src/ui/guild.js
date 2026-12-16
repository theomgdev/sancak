import { el, toast } from './ui.js';
import { LANG, tx } from '../i18n/index.js';
import { GOODS, WORKSHOP_INDEX } from '../data/goods.js';
import { goodIcon } from './trade.js';
import { word, workshop } from '../sim/annals.js';
import { crafts, grades, enterGuild, deliver, commissionInfo, exam, prove, ballot, stand } from '../sim/guild.js';

const L=(tr,en)=>LANG==='en'?en:tr;
const item=id=>[goodIcon(id,40),tx(GOODS[id].name)];
export function guildPage(ctx,root,refresh){
  const g=ctx.g,p=g.player,a=p.guild,site=workshop(g);
  if(!a){
    root.append(el('p',{},L('Şehir kapısında ömürlük bir meslek seç. Üç siparişle kalfa, altı sipariş ve sınavla usta olursun. İki günde bir teslimat yapabilirsin.',
      'Choose a lifelong craft at a town gate. Complete three orders to become a journeyman, then six in total and an exam for mastery. Deliver every other day.')),
      el('h3.gold',{},site?.name||L('Bir şehre yaklaş','Approach a town')),
      el('div.df-grid',{},crafts.map(id=>{
        const w=WORKSHOP_INDEX[id];
        return el('div.df-card',{},el('div.df-row',{},item(w.outputs[0].good)),
          el('p.df-note',{},w.inputs.map(i=>i.n+' × '+tx(GOODS[i.good].name)).join(' + ')),
          el('button.sk-btn',{disabled:p.gold<75||!site||site.plague?.quarantine,onclick:async()=>{
            const {choice}=await import('./ui.js');
            if(await choice(tx(w.name),L('Bir ömür bu ocağa bağlı kalacaksın.','This guild will be yours for life.'),
              [{label:L('Kuşan · 75 altın','Join · 75 gold'),value:true},{label:L('Vazgeç','Cancel'),value:false}])&&enterGuild(g,id))refresh();
          }},tx(w.name),' · 75'));
      })));
    return;
  }
  const j=commissionInfo(g),t=exam(g),v=ballot(g);
  const needs=j.ask.filter(i=>(p.inventory.goods[i.good]||0)<i.n).map(i=>tx(GOODS[i.good].name));
  const delay=j.s.plague?.quarantine ? L('Karantina sürüyor.','Under quarantine.')
    : site!==j.s ? L('Teslimat için bu şehrin kapısına dön.','Return to this town gate to deliver.')
    : a.next>g.day ? L('Kalan gün ','Days remaining ')+(a.next-g.day)
    : needs.length ? L('Eksik malzeme · ','Missing materials · ')+needs.join(', ')
    : L('Teslimata hazır','Ready for delivery');
  const support=gift=>Math.min(gift?3:1,12-a.favours);
  root.append(el('h3.gold',{},j.s.name,' · ',tx(WORKSHOP_INDEX[a.craft].name),' · ',word(grades[a.grade])),
    el('div.df-card',{},el('div.df-row',{},j.ask.map(i=>[item(i.good),' '+(p.inventory.goods[i.good]||0)+'/'+i.n]),' → ',item(j.out.good),' × '+j.qty),
      el('p',{},L('Teslimat ','Orders '),a.pieces,' · ',L('Esnaf desteği ','Support '),a.favours,'/12 · ',delay),
      el('div.df-row',{},...[false,true].map(gift=>el('button.sk-btn',{disabled:!j.ok,onclick:()=>deliver(g,gift)&&refresh()},
        (gift?L('Bağışla','Donate'):L('Teslim et','Deliver'))+' · +'+support(gift)+L(' destek',' support')+
        (gift ? L(' · Şehir sadakati',' · Town loyalty') : ' · '+j.pay+L(' altın',' gold')))))));
  if(t)root.append(el('div.df-card',{},el('div.df-row',{},item(t.product),L('Bu eser için hangi malzeme gerek?','Which material makes this piece?')),
    el('div.df-row',{},t.choices.map(id=>el('button.sk-btn',{disabled:a.next>g.day||site!==j.s||site.plague?.quarantine,onclick:()=>{
      if(!prove(g,id))toast(L('Usta iki gün daha çalışmanı istedi.','Study for two more days.'),'war');refresh();
    }},item(id))))));
  if(a.grade===2)root.append(el('div.df-card',{},el('h3',{},L('Lonca seçimi','Guild election')),
    el('p',{},L('Sen ','You '),v.support,' · ',v.opponent,' ',v.other),
    el('p.df-note',{},L('Beraberlik rakibe yarar. Şehir sadakati 60 ve kendi dalında atölye birer oy sağlar. Usta tüccar marjını %14, başkan %32 azaltır. Başkanlık 42 gün sürer.',
      'Ties favour your rival. Loyalty of 60 and a workshop in your craft grant one vote each. Masters cut the local spread by 14%, chairs by 32%. A term lasts 42 days.')),
    a.last?el('p',{},L('Son seçim · ','Last election · '),a.last.won?L('Kazandın','Won'):L('Kaybettin','Lost'),' · ',a.last.support,' / ',a.last.other):null,
    el('p.gold',{},a.chairUntil>g.day?L('Başkanlıktan kalan gün ','Days left as chair ')+(a.chairUntil-g.day)+L(' · Marj indirimi %32',' · Spread reduced by 32%')
      : L('Usta · Marj indirimi %14','Master · Spread reduced by 14%')),
    el('button.sk-btn',{disabled:!v.ready,onclick:()=>stand(g)&&refresh()},L('Aday ol','Stand for election'),a.ballot>g.day?' · '+(a.ballot-g.day)+L(' gün',' days'):'')));
}
