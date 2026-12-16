import { el, choice, fmt } from './ui.js';
import { tx, LANG } from '../i18n/index.js';
import { workshop, word } from '../sim/annals.js';
import { bridgeOf } from '../sim/bridges.js';
import { FOUNDATIONS, endow, fund } from '../sim/endowment.js';
import { HOLDINGS } from '../sim/homestead.js';
const L=(tr,en)=>LANG==='en'?en:tr;
export function endowmentPage(ctx,root,refresh){
  const g=ctx.g,p=g.player,s=workshop(g);
  root.append(el('p',{},L('Her şehirde bir eser, hanende en çok altı vakıf. İlk dört hafta dâhil. Haftalık hizmet 30 altın tutar. Bir mülkün gelirinin yarısını ayırabilirsin. Kasa 600 altına ulaşınca kesinti durur.',
    'One monument per town, six per house. Four weeks included. Each week costs 30 gold. You can pledge half a holding’s yield until the treasury reaches 600.')));
  for(const id of p.foundations||[]){
    const town=g.settlements[id],w=town?.waqf;
    if(!w || !FOUNDATIONS[w.kind])continue;
    const d=FOUNDATIONS[w.kind],h=g.heroes[w.founder];
    root.append(el('div.df-card',{},el('div.df-row',{},h?.genes?ctx.heroPortrait(h,68):null,
      el('div',{},el('h3',{},town.name,' · ',word(d)),h?.name,' · ',word(d.slice(3)),el('div.df-note',{},
        L('Hizmet haftası ','Weeks served '),w.services,L(' · Kasa ',' · Treasury '),w.reserve,' / 600'))),
      el('div.df-note',{},w.open===false?L('Hizmet durdu. ','Service paused. '):'',
        L('Sonraki hizmete kalan gün ','Days to next service '),Math.max(0,w.next-g.day),' · ',
        w.reserve<30?L('Kasa yetersiz','Insufficient funds'):L('Karşılanan hafta ','Funded weeks ')+Math.floor(w.reserve/30)),
      el('div.df-row',{},el('button.sk-btn.small',{disabled:p.gold<90||w.reserve>510,onclick:()=>fund(g,id)&&refresh()},L('90 altın ver','Donate 90 gold')),
        (p.holdings||[]).map(m=>el('button.sk-btn.small',{disabled:!!m.trust&&m.trust!==id,onclick:()=>fund(g,id,m)&&refresh()},
          g.settlements[m.village].name,' · ',tx(HOLDINGS[m.kind].name),m.trust===id?L(' · Payı kes',' · Withdraw'):L(' · Pay ayır',' · Pledge'))))));
  }
  if(!s||s.waqf||(p.foundations||[]).length>=6){
    root.append(el('p.gold',{},(p.foundations||[]).length>=6?L('Altı vakıf kurdun.','Six endowments founded.'):L('Henüz eser dikmediğin bir şehir kapısına yaklaş.','Approach a town without a monument.')));return;
  }
  root.append(el('h3.gold',{},s.name),el('div.df-grid',{},Object.entries(FOUNDATIONS).map(([k,d])=>el('div.df-card',{},
    el('h3',{},word(d)),el('p',{},word(d.slice(3))),
    k==='bridge'&&(!bridgeOf(g,s)||s.bridgeOut>g.day)?el('p.df-note',{},L('İşleyen bir köprü gerek.', 'Requires a working bridge.')):null,
    el('button.sk-btn',{disabled:p.gold<d[2]||s.plague?.quarantine||k==='bridge'&&(!bridgeOf(g,s)||s.bridgeOut>g.day),
      onclick:async()=>{
        const ok=await choice(s.name+' · '+word(d),L('Bu şehirde başka eser vakfedemezsin. İlk dört haftadan sonra hizmet haftada 30 altın tutar.',
          'This is the only monument you can endow here. After four weeks, service costs 30 gold per week.'),
          [{label:L('Vakfet · ','Endow · ')+fmt(d[2])+L(' altın',' gold'),value:true},{label:L('Vazgeç','Cancel'),value:false}]);
        if(ok&&workshop(g)===s&&endow(g,k)){ctx.markSettlementsDirty?.();refresh();}
      }},L('Vakfet · ','Endow · '),fmt(d[2]),L(' altın',' gold'))))));
}
