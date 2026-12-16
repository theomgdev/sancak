import { el, toast, fmt } from './ui.js';
import { LANG, tx } from '../i18n/index.js';
import { support, merit, holdings, agents, appoint, POSTS, LIMITS } from '../sim/expedition.js';
import { foodCap, DAILY, TAX } from '../sim/fief.js';
import { freeParty, word } from '../sim/annals.js';

const L=(tr,en)=>LANG==='en'?en:tr;
const note=text=>el('p.df-note',{},text);
const option=(value,label,current)=>el('option',{value,selected:current===value},label);

export function expeditionPage(ctx,root,refresh) {
  const g=ctx.g, p=g.player, a=p.expedition, last=p.lastExpedition;
  if(last)root.append(el('div.df-card',{},L('Son sefer','Last campaign'),' · ',g.settlements[last.target]?.name,
    last.success?L(' · Zafer',' · Victory'):'',L(' · Katkı ',' · Merit '),last.points,L(' · Nüfuz +',' · Influence +'),last.influence));
  if(!a){
    root.append(note(L('Savaş hâlindeki bir devlete katıl. Sefer çağrısı uygun bir sınır oluşunca gün doğumunda gelir. Çağrılar arasında en az yedi gün var.',
      'Join a realm at war. The call comes at dawn when a front is available. There is a week of rest between campaigns.')));
    return;
  }
  const s=g.settlements[a.base], target=g.settlements[a.target], pos=g.parties[p.partyId];
  const live=s && target && g.playerKingdomId()===a.realm && g.kingdoms[a.realm]?.wars.includes(a.enemy)
    && g.kingdomOfSettlement(target)?.id===a.enemy && g.kingdomOfSettlement(s)?.id===a.realm && g.day<a.end;
  if(!live || !pos){
    root.append(note(L('Sefer şartları değişti. Sonuç gün doğumunda açıklanacak.',
      'Campaign conditions changed. The result will be announced at dawn.')));
    return;
  }
  const near=Math.hypot(pos.x-s.x,pos.y-s.y)<6;
  const place=(title,x)=>el('div.df-card',{},el('small.gold',{},title),el('h3',{},x.name),
    el('p',{},g.kingdomOfSettlement(x)?.name,' · ',Math.round(Math.hypot(x.x-pos.x,x.y-pos.y)),L(' fersah',' leagues')),
    el('button.sk-btn.small',{onclick:()=>{root.closest('.sk-panel').querySelector('.sk-x').click();ctx.focusMap(x.x,x.y);}},L('Haritada göster','Show on map')));
  root.append(el('div.df-row',{},el('strong.gold',{},a.end-g.day,L(' gün kaldı',' days left')),el('span',{},L('Katkı ','Merit '),merit(a))),
    el('div.df-grid',{},place(L('Toplanma yeri','Rally point'),s),place(L('Hedef','Objective'),target)),
    note(L('Hedefi al, toplanma yerini elde tut. Bölgede yenilen her düşman beyi +2 (en çok üç), hedefi bizzat almak +4, destek verdiğin kuşatmayı atlatmak +3 katkı. Barış veya taraf değişikliği seferi bitirir.',
      'Take the objective and hold the rally point. Gain 2 merit per nearby enemy lord defeated (up to three), 4 for personally capturing the objective and 3 for surviving a siege you supported. Peace or switching sides ends the campaign.')));
  if(!freeParty(g)){
    root.append(note(L('Seferi desteklemek için bölüğünün başına dön.', 'Return to your party to support the campaign.')));
    return;
  }
  function action(k,label,ok){
    return el('button.sk-btn',{disabled:!ok,onclick:()=>support(g,k)?refresh():toast(L('Sefer şartları değişti.','Campaign terms have changed.'),'war')},label);
  }
  if(!a.joined){root.append(action('join',L('Çağrıya uy','Answer the call'),true));return;}
  root.append(el('h3',{},s.name,' · ',L('Ambar ','Stocks '),Math.floor(s.foodStock||0),' / ',foodCap(s)),
    note(L('İkmal ve yardım için toplanma yerine yaklaş. Tahıl ambara girer ve serdarın bu sefere öncelik vermesini sağlar. Kuşatmada günde bir yardım yapabilirsin.',
      'Approach the rally point to deliver grain or relief. Grain fills the store and raises the marshal’s priority for this front. Relief is available once per siege day.')),
    el('div.df-row',{},
      action('supply',L('8 tahıl · +1','8 grain · +1')+' ('+a.supplies+'/3)',near&&!s.siege&&a.supplies<3&&p.inventory.goods.grain>=8&&s.foodStock<=foodCap(s)-8),
      action('aid',L('Kuşatma yardımı · 130 altın · +2','Siege relief · 130 gold · +2')+' ('+a.aid+'/2)',near&&s.siege&&a.aid<2&&p.gold>=130&&a.aidDay!==g.day)),
    note(L('Bir defalık heyet masrafı savaş yorgunluğunu iki azaltır. 30 ikna ve en az iki yorgunluk gerekir.','A one-time delegation eases war exhaustion by two. Requires 30 charm and at least two exhaustion.')),
    action('envoy',L('Heyet · 250 altın · +2','Delegation · 250 gold · +2'),!a.envoy&&p.gold>=250&&g.heroes[p.heroId].skills.charm>=30&&g.kingdoms[a.realm].exhaustion[a.enemy]>=2));
}

export function writsPage(ctx,root,refresh){
  const g=ctx.g, sites=holdings(g), people=agents(g);
  root.append(note(L('Bir şehir veya kale edin. Haftalık fermanla vergi ve günlük düzeni bir vekile bırakabilirsin. Vekil inşaatı hızlandırırken seçtiğin tavanı aşmaz, kasada 500 altın bırakır. Kuşatmada bekler.',
    'Acquire a town or castle. A deputy reviews taxation and routines weekly. Rush costs respect your weekly ceiling and leave 500 gold in reserve. Reviews pause under siege.')),
    note(L('Vezir şenlik ve divanhaneye, kâhya yollara ve ambara, hazinedar konut ve pazara, kumandan talim ve milise öncelik verir. Sadakat düşünce vergiler hafifler.',
      'Viziers favour festivals and forums, stewards roads and stores, treasurers housing and markets, castellans drills and militia. Taxes ease when loyalty falls.')));
  for(const s of sites){
    const w=s.writ?.owner===s.owner?s.writ:null;
    const valid=people.filter(h=>(!h.governorOf||h.governorOf===s.id)&&!sites.some(x=>x!==s&&x.writ?.who===h.id&&x.writ.owner===x.owner));
    const current=w&&valid.find(h=>h.id===w.who);
    const select=(label,...opts)=>el('select',{'aria-label':label},...opts);
    const who=select(L('Vekil','Deputy'),option('',L('Vekil seç','Choose deputy'),''),...valid.map(h=>option(h.id,h.name,w?.who)));
    const role=select(L('Görev','Office'),...Object.entries(POSTS).map(([k,v])=>option(k,word(v),w?.post)));
    const budget=select(L('Haftalık tavan','Weekly cap'),...LIMITS.map(n=>option(n,fmt(n)+L(' altın',' gold'),w?.limit)));
    const save=el('button.sk-btn',{onclick:()=>appoint(g,s.id,role.value,who.value,+budget.value)&&refresh()},L('Mühürle','Seal'));
    const changed=()=>{save.disabled=!who.value || !!(w && who.value===w.who && role.value===w.post && +budget.value===w.limit);};
    who.onchange=role.onchange=budget.onchange=changed;
    changed();
    root.append(el('div.df-card',{},el('h3',{},s.name),current?el('div.df-row',{},
      current.genes?ctx.heroPortrait?.(current,62):null,
      el('b',{},current.name),el('span',{},word(POSTS[w.post])),
      s.siege?el('strong.gold',{},L('İnceleme kuşatma bitene dek durdu.','Review paused while besieged.')):
        el('span',{},L('İncelemeye kalan gün ','Days to review '),Math.max(0,w.next-g.day))):w?
        note(L('Vekil görev yapamıyor. Yeni bir vekil seç.','Deputy unavailable. Choose a replacement.')):null,
      !valid.length?note(L('Boşta yetişkin bir aile üyesi veya yoldaş gerekli.','An available adult relative or companion is required.')):null,
      el('div.df-row',{},who,role,budget,save,w?el('button.sk-btn.small',{onclick:()=>appoint(g,s.id,w.post,null,0)&&refresh()},L('Azlet','Dismiss')):null),
      (w?.log||[]).map(x=>note('#'+x.day+' · '+tx(DAILY[x.routine].name)+' · '+tx(TAX[x.tax].name)+' · '+(x.spent?'−':'')+fmt(x.spent)+L(' altın',' gold')))));
  }
}
