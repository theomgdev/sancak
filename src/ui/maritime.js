import { clock } from './rest.js';
import { brush } from '../gfx/folio.js';
import { el, panel, toast, fmt } from './ui.js';
import { LANG } from '../i18n/index.js';
import { ports } from '../sim/coast.js';
import { SHIPS, reason, vessel, pier, sail, routes, quote } from '../sim/maritime.js';
import { word } from '../sim/annals.js';
import { harbourArt } from '../gfx/harbour.js';
import { fisheryPanel } from './fishery.js';

const L=(tr,en)=>LANG==='en'?en:tr;
const note=(...words)=>el('p.df-note',{},...words);
const button=(label,onclick,disabled=false)=>el('button.sk-btn.small',{onclick,disabled},label);
const gold=n=>fmt(n)+L(' altın',' gold');

function sailChart(route){
  const cv=el('canvas',{width:1100,height:210,style:{width:'100%',display:'block'}});
  const c=cv.getContext('2d');
  const {box,poly,grad,glow,line,dot,star}=brush(c);
  const draw=(t,hour)=>{
    const angle=(hour-12)*Math.PI/12, light=Math.max(0,Math.cos(angle));
    box(grad(0,107,'#101932','#394857','#bd7959'),0,0,1100,210);
    for(let i=0;i<66;i++)star(i*179%1100,i*27%79,i%3,'#ffefc974');
    c.globalAlpha=light;box(grad(0,107,'#365f77','#d6c09b','#fab16c'),0,0,1100,210);c.globalAlpha=1;
    const xSky=550+378*Math.sin(angle), ySky=87-53*Math.abs(Math.cos(angle));
    glow(xSky,ySky,98,'#ffd698',.68);dot('#ffeeae',xSky,ySky,20);
    if(!light)dot('#273547',xSky+8,ySky-4,16);
    for(let j=0;j<22;j++){
      const x=j*56-t*35;
      poly('#172f39',x-70,112,x,86-23*Math.cos(j*7),x+92,112);
    }
    box(grad(98,210,'#49686b','#264e53','#102937'),0,98,1100,112);
    for(let j=0;j<14;j++){
      const x=xSky+Math.sin(j*8+t*24)*18;
      line('#ffe0a156',2,x-14-j*1.4,102+j*8,x+16+j*1.4,102+j*8);
    }
    for(let j=0;j<8;j++){
      c.beginPath();
      for(let x=0;x<=1100;x+=8)c.lineTo(x,105+15*j+4*Math.sin(.04*x+j*2-t*32));
      c.lineWidth=1.5;c.strokeStyle='#8bbbb22a';c.stroke();
    }
    c.strokeStyle='#ecc681';c.lineWidth=2;c.setLineDash([9,8]);c.beginPath();c.moveTo(64,145);c.lineTo(1036,145);c.stroke();c.setLineDash([]);
    for(const x of route.round?[64,550,1036]:[64,1036]){
      c.fillStyle='#ffc773';c.beginPath();c.arc(x,145,8,0,7);c.fill();
    }
    const x=64+972*t;
    c.save();
    c.translate(x,112+Math.sin(18*t)*3);c.rotate(.04*Math.sin(15*t));c.translate(-x,-112);
    c.fillStyle=grad(112,132,'#e7c88a','#693825','#ad6e46');c.beginPath();c.moveTo(x-37,112);c.lineTo(x+38,112);c.lineTo(x+22,131);c.lineTo(x-25,131);c.fill();
    for(let j=0;j<5;j++)dot('#fee8b1',x-20+10*j,118,2);
    line('#413022',1.5,x-35,112,x,33,x+31,112);
    poly('#992d2c',x,33,x+29,29+Math.sin(19*t)*5,x,19);
    c.fillRect(x-1,33,3,80);c.fillStyle='#e2d6af';c.beginPath();c.moveTo(x-5,37);c.lineTo(x-5,106);c.lineTo(x-49,99);c.fill();
    c.fillStyle='#c36449';c.beginPath();c.moveTo(x+5,49);c.lineTo(x+5,106);c.lineTo(x+32,103);c.fill();
    line('#eacb9a',1,x-9,55,x-18,98,x-43,98);
    star(x+14,92,7,'#fcd891');
    c.restore();
  };
  draw(0,12);
  return {cv,draw};
}
async function crossing(ctx,root,refresh,r,cost,shelter){
  const chart=sailChart(r), label=el('p.gold');
  const sheet=panel(r.name,{locked:true});
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const start=ctx.g.hour,origin=ctx.g.day*24+start;
  let skip=reduced;
  chart.draw(0,start);
  sheet.body.append(chart.cv,label,el('button.sk-btn.small',{onclick:e=>{skip=true;e.currentTarget.disabled=true;}},L('Atla','Skip')));
  ctx.paused=true;
  try{
    const ok=await sail(ctx.g,ctx.sim,r.id,shelter,t=>{
      if(skip)return;
      chart.draw(t,ctx.g.hour);
      label.textContent=Math.round(cost.hours*t)+' / '+cost.hours+L(' saat',' hours');
      return new Promise(resolve=>setTimeout(resolve,Math.max(10,920/cost.hours)));
    });
    chart.draw(ok?1:0,ctx.g.hour);
    label.textContent=clock(start)+' → '+clock(ctx.g.hour)+' · '+Math.round(ctx.g.day*24+ctx.g.hour-origin)+L(' saat',' hours');
    if(!skip || reduced)await new Promise(resolve=>setTimeout(resolve,350));
    if(!ok){toast(L('Yol kapanınca limana döndün.','Passage closed. You returned to port.'),'war');return;}
    const q=ctx.g.parties[ctx.g.player.partyId];
    ctx.map?.setPath(null);
    ctx.map?.focus(q.x,q.y,true);
    ctx.map?.follow?.(q.id);
    ctx.markSettlementsDirty?.();
  } finally {
    if(ctx.g.day*24+ctx.g.hour>origin && !ctx.sim.interrupt)ctx.save?.();
    ctx.inTown?.refreshTime?.();ctx.refresh?.();
    sheet.close();refresh();root.scrollTop=0;
  }
}
export function maritimePage(ctx,root,refresh){
  const g=ctx.g,p=g.player,f=p.fleet,s=pier(g),q=g.parties[p.partyId];
  const h=s?.harbour, isle=f?.island, ship=f&&SHIPS[f.ship];
  const art=harbourArt({seed:s?.seed??g.seed,hour:g.hour,weather:g.weatherAt(q.x,q.y),island:!!isle,ship:s&&f?.port===s.id?f.ship:null});
  root.append(art,el('div.df-row.df-card',{},el('h3',{},isle?h.island.name+L(' Adası',' Island'):s?.name||L('Kıyı rehberi','Coastal pilot')),
    el('span',{},g.dateText()),el('span.gold',{},gold(p.gold)),
    ship?el('span',{},word(ship.name),' · ',f.miles,L(' fersah',' leagues')):null));
  if(!s){
    root.append(note(L('Limanlı bir şehrin kapısına yaklaş. İskeleler denizdeki küçük balıkçı adalarına açılır.','Approach the gate of a coastal town. Its pier serves the fishing islands.')));
    const near=ports(g).slice(0,7);
    if(!near.length)root.append(note(L('Yakın sularda liman yok. Keşfe devam et.','No port in these waters. Explore farther afield.')));
    for(const dest of near){
      root.append(el('div.df-entry',{},el('span.gold',{},Math.round(Math.hypot(q.x-dest.x,q.y-dest.y)),L(' fersah',' leagues')),
        el('div.df-row',{},dest.name,button(L('Haritada göster','On map'),()=>{
          root.closest('.sk-panel').querySelector('.sk-x').click();ctx.focusMap(dest.x,dest.y);
        },!!ctx.inTown),button(L('Yola çık','Travel'),()=>{
          root.closest('.sk-panel').querySelector('.sk-x').click();ctx.goTo(dest);
        },!!ctx.inTown||p.enlisted||q.besieging||q.prisonerHold))));
    }
    return;
  }
  const why=reason(g,s);
  if(why){root.append(note(word(why)));return;}
  if(isle){
    root.append(note(L('Dönüş ücret ve süreye dâhildir. Sayfadan ayrıldığında rıhtıma dönersin.','Return included in fare and time. Leaving this page returns you to the dock.')),
      button(L('Rıhtıma dön','Return to dock'),()=>{f.island=null;refresh();}));
    fisheryPanel(ctx,root,refresh,s);return;
  }
  const buy=(id,text,price)=>button(text+' · '+gold(price),()=>vessel(g,id)&&refresh(),p.gold<price);
  if(f&&f.port!==s.id){
    root.append(note(L('Teknenin bağlı olduğu liman','Vessel moored at'),' · ',g.settlements[f.port]?.name),
      f.transferDay===g.day?note(L('Yarın nakledebilirsin.','Transfer available tomorrow.')):buy('transfer',L('Tekne nakli','Transfer ship'),180));return;
  }
  if(!f||f.ship==='skiff'){
    root.append(el('div.df-row',{},Object.entries(SHIPS).filter(([id])=>f?.ship!==id).map(([id,d])=>
      buy(id,word(d.name)+' · '+d.berths+L(' yolcu',' berths')+' · '+d.speed+L(' fersah/s',' leagues/h'),d.cost))));
  }
  if(!f){root.append(note(L('Kayık veya gemi al. Balıkçılarla anlaş, ada tuzunu karaya getir veya başka bir limana geç.',
    'Buy a boat to meet fishing families, trade island salt or cross to another harbour.')));return;}
  root.append(el('div.df-row',{},L('Gövde ','Hull '),100-f.wear,' / 100',
    f.wear?buy('repair',L('Kalafat','Caulk'),3*f.wear):null),
    note(L('Kapasite üstündeki her yolcu için 4 altın ek sandal ücreti alınır. Ada seferi gidiş dönüş, şehirler arası sefer tek yönlüdür.',
      'Extra launches cost 4 gold per passenger beyond capacity. Island trips include the return. Town passages are one way.')));
  const choices=routes(g,s);
  if(choices.length===1)root.append(note(L('Bu kıyıdan başka bir şehre açık deniz geçidi yok.','No open passage to another town from this coast.')));
  if(ctx.inTown&&choices.length>1)root.append(note(L('Başka şehre yelken açmak için şehirden ayrıl ve B ile defteri aç.','Leave town and press B to book a passage to another city.')));
  for(const r of choices){
    const price=quote(g,s,r,false);
    const card=el('div.df-card',{},el('h3',{},r.name,r.round?L(' Adası · gidiş dönüş',' Island · return'):L(' Limanı',' Harbour')),
      note(price.miles,L(' fersah · ',' leagues · '),gold(price.fee),price.storm?L(' · Fırtına',' · Storm'):null));
    for(const safe of price.storm?[true,false]:[true]){
      const c=quote(g,s,r,safe);
      const title=price.storm?(safe?L('Koyda bekle','Shelter'):L('Devam et','Press on')):L('Yelken aç','Sail');
      card.append(button(title+' · '+c.hours+L(' saat · Gövde −',' hours · Hull −')+c.wear,
        ()=>crossing(ctx,root,refresh,r,c,safe),!!c.why||!!ctx.inTown&&!r.round));
      if(c.why)card.append(note(word(c.why)));
    }
    root.append(card);
  }
  fisheryPanel(ctx,root,refresh,s);
}
