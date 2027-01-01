import { showOnMap, setOut } from './navigation.js';
import { solarHour } from '../sim/calendar.js';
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
  const {fill,at,box,poly,grad,glow,line,dot,star}=brush(c);
  const draw=(t,hour)=>{
    const angle=(hour-12)*Math.PI/12, light=Math.max(0,Math.cos(angle));
    box(grad(0,107,'#101932','#394857','#bd7959'),0,0,1100,210);
    for(let i=0;i<66;i++)star(i*179%1100,i*27%79,i%3,'#ffefc974');
    c.globalAlpha=light;box(grad(0,107,'#365f77','#d6c09b','#fab16c'),0,0,1100,210);c.globalAlpha=1;
    const xSky=550+378*Math.sin(angle), ySky=87-53*Math.abs(Math.cos(angle));
    glow(xSky,ySky,98,'#ffd698',.68);dot('#ffeeae',xSky,ySky,20);
    if(hour<6||hour>=18)dot('#273547',xSky+8,ySky-4,16);
    // Distant ridges slide more slowly than the towers on the near headlands.
    for(let layer=0;layer<2;layer++){
      c.beginPath(); c.moveTo(0,110);
      for(let x=0;x<=1100;x+=4){
        const u=x+t*(layer?48:17);
        const y=78+layer*12+15*Math.cos(.013*u+layer*4)+6*Math.cos(.041*u)+2*Math.sin(.17*u)+.9*Math.sin(.52*u);
        c.lineTo(x,y);
      }
      c.lineTo(1100,110);c.closePath();
      c.fillStyle=layer?grad(60,100,'#37484b','#172f39'):grad(50,102,'#384954af','#977967a3');c.fill();
    }
    for (const side of [-1,1]) at(side<0?105-56*t:1045-56*t,97,1,()=>{
      fill('#1a3035','M-118 2 L-107 -17 L-78 -21 L-61 -29 L-34 -22 L-15 -25 L8 -16 L35 -12 L56 2Z');
      for(let j=0;j<7;j++){
        const x=-76+j*9, y=-29+j%3*4;
        box('#223339',x,y,11,12);poly('#512c28',x-1,y,x+5,y-6,x+12,y);
        box('#f0b76a',x+4,y+2,2,3);
      }
      fill(grad(-52,-13,'#a88d76','#26373b'),'M-7 -16 L-4 -48 L4 -48 L8 -16Z','#202730',1.5);
      line('#18232b',3,-7,-48,7,-48);box('#ffdd87',-4,-55,8,6);
      poly('#421e22',-7,-56,0,-63,7,-56);
      glow(0,-52,21,'#ffbe66',.88);
      for(let j=0;j<4;j++)dot('#182f32',9+5*j,-18,2,8+j%3*3);
    },0,-side);
    box(grad(98,210,'#49686b','#264e53','#102937'),0,98,1100,112);
    for(let j=0;j<110;j++){
      const x=xSky+Math.sin(j*8+t*12)*(12+j*.44),y=99+j;
      line('#ffe0a14c',1.6,x-j%12,y,x+4+j%17,y);
    }
    for(let j=0;j<160;j++){
      const x=(j*97+1100-t*53)%1100,y=100+j*31%108+1.4*Math.sin(j+t*14);
      line(j%3?'#8bbbb241':'#0c2a345e',1.5,x,y,x+8,y-1,x+14+j%21,y);
    }
    // A ruled line with a bright completed section and brass harbour marks.
    const x=64+972*t;
    line('#06172261',4,64,168,1036,168);
    c.setLineDash([9,8]);line('#ecc68196',2,64,168,1036,168);c.setLineDash([]);
    line('#ffd993',2,64,168,x,168);
    for(const stop of route.round?[64,550,1036]:[64,1036]){
      dot('#201816',stop,168,10);dot('#ffc773',stop,168,8);
      star(stop,168,7,'#71391e');dot('#ffefc1',stop,168,2.5);
    }
    poly('#ffd993',x-5,154,x,164,x+5,154);
    dot('#0d1d27ad',x-5,142,52,5);
    for(let i=1;i<22;i++){
      const a=x-15-i*4;
      line('#bfd7c46b',.8,a,140+3*Math.sin(i+34*t),a+9,140+(i%5));
    }
    at(x,137,1,()=>{
      line('#4d3022',3,0,0,0,-119);line('#ffcb85',1,-1,0,-1,-119);
      line('#2d1b1a',1,-41,-17,0,-99,49,-25);
      line('#f6d690',1,-38,-16,-1,-91,33,-16);
      poly('#982f28',0,-119,34,-107+Math.sin(t*12)*3,1,-101);
      star(9,-110,5,'#fff1c5');
      fill(grad(-99,-26,'#f9e9c1','#d9b986','#ffebbc'),'M-4 -100 Q-22 -56 -48 -31 Q-26 -34 -4 -27 Q-11 -55 -4 -100Z','#49301e');
      fill(grad(-89,-25,'#872728','#c8623b','#853533'),'M4 -89 Q25 -62 40 -30 Q23 -34 4 -28 Q13 -54 4 -89Z','#49301e');
      fill(null,'M-7 -85 Q-18 -56 -25 -35 M-8 -77 Q-12 -49 -12 -32 M8 -79 Q27 -47 30 -35','#7e442f88',1.2);
      line('#eed3a5',1.2,-46,-31,-38,-14,-6,-28,0,-17,5,-28,35,-16,39,-30,49,-25);
      star(20,-48,8,'#ffd587');
      fill(grad(-26,5,'#dfae6b','#783b23','#3c2320'),'M-48 -23 Q-15 -14 26 -20 L52 -29 Q41 -3 23 5 L-26 5 Q-40 -1 -48 -23Z','#241919',2);
      fill(null,'M-44 -19 Q0 -9 49 -25 M-39 -10 Q-4 1 43 -15 M-33 -2 Q1 6 34 -6','#e5b36d',1.2);
      for(let j=0;j<6;j++){
        const u=-29+11*j,v=-8-u*u*.005;
        dot('#321d16',u,v,3.7);dot('#eab767',u,v,2.7);dot('#76371a',u,v,1.4);
      }
      dot('#e1c891',50,-27,2.6);
    },.037*Math.sin(15*t));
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
      chart.draw(t,solarHour(ctx.g.hour,ctx.g.daylight));
      label.textContent=Math.round(cost.hours*t)+' / '+cost.hours+L(' saat',' hours');
      return new Promise(resolve=>setTimeout(resolve,Math.max(10,920/cost.hours)));
    });
    chart.draw(ok?1:0,solarHour(ctx.g.hour,ctx.g.daylight));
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
  const art=harbourArt({seed:s?.seed??g.seed,hour:g.hour,daylight:g.daylight,weather:g.weatherAt(q.x,q.y),island:!!isle,ship:s&&f?.port===s.id?f.ship:null});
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
          showOnMap(ctx, dest.x,dest.y);
        },!!ctx.inTown),button(L('Yola çık','Travel'),()=>{
          setOut(ctx, dest);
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
