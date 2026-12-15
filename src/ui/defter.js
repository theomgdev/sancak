import { el, panel, clear, fmt } from './ui.js';
import { LANG } from '../i18n/index.js';
import { START_YEAR, DAYS_PER_YEAR } from '../sim/game.js';
import { RELICS, word, commission, reclaim, recovery, workshop, relicMorale } from '../sim/annals.js';
import { miniature, jewel } from '../gfx/illumination.js';
import { corpsPage } from './corps.js';
import { expeditionPage, writsPage } from './expedition.js';
import { pactsPage } from './pacts.js';
import { civiliansPage } from './civilians.js';
import { sarayPage } from './saray.js';
import { circuitPage } from './circuit.js';
import { guildPage } from './guild.js';
import { endowmentPage } from './endowment.js';
import { merchantPage } from './merchant.js';
import { ambitionsPage } from './ambitions.js';
import { shadowsPage } from './shadows.js';
import { yurtPage } from './yurt.js';
import { crisesPage } from './crises.js';
import { maritimePage } from './maritime.js';
import { risePage } from './rise.js';
import { bondsPage } from './bonds.js';
import { housesPage } from './houses.js';

const L = (tr,en)=>LANG==='en'?en:tr;
const leaves = [
  ['annals','Vakanüvis','Annals',annalsPage],
  ['rise','Gaziler','Veterans',risePage],
  ['bonds','Yoldaş bağları','Bonds',bondsPage],
  ['houses','Kan ve vefa','Feuds & favours',housesPage],
  ['relic','Yadigâr','Heirloom',relicPage],
  ['ambitions','Emeller','Ambitions',ambitionsPage],
  ['shadows','Gölge âlemi','Underworld',shadowsPage],
  ['yurt','Yurt','Homestead',yurtPage],
  ['crises','Buhranlar','Crises',crisesPage],
  ['maritime','Limanlar','Harbours',maritimePage],
  ['saray','Kervansaray','Caravanserai',sarayPage],
  ['circuit','Turnuva mevsimi','Tournament circuit',circuitPage],
  ['guild','Ahilik','Guild',guildPage],
  ['endowment','Vakıflar','Endowments',endowmentPage],
  ['merchant','Ticaret yolları','Trade routes',merchantPage],
  ['corps','Asker ocağı','Custom corps',corpsPage],
  ['expedition','Büyük sefer','Campaign',expeditionPage],
  ['pacts','Elçiler','Embassies',pactsPage],
  ['writs','Vekiller','Deputies',writsPage],
  ['civilians','Kuşatma divanı','Siege council',civiliansPage],
];
export function openDefter(ctx,key) {
  const g=ctx.g;
  function disembark(){ if(g.player.fleet?.island)g.player.fleet.island=null; }
  const p=panel(L('Sancak defteri','House ledger'),{wide:true,cls:'df',onClose:disembark});
  const side=el('nav.df-side'), page=el('section.df-page');
  p.body.append(side,page);
  const show=(leaf,reset=true)=>{
    const [id,tr,en,render]=leaf;
    if(id!=='maritime')disembark();
    const scroll=reset?0:page.scrollTop;
    const previous=page.contains(document.activeElement)?document.activeElement.textContent:null;
    clear(page);
    for(const b of side.children)b.setAttribute('aria-pressed',String(b.dataset.key===id));
    if(id!=='maritime')page.append(el('header.df-head',{},miniature(g.seed,id),el('div',{},el('small',{},g.clans[g.player.clan].name),
      el('h2',{},L(tr,en)),el('span',{},g.dateText(),'  ·  ',fmt(g.player.gold),L(' altın',' gold')))));
    render(ctx,page,()=>{ctx.refresh?.();show(leaf,false);});
    page.scrollTop=scroll;
    if(previous) Array.from(page.querySelectorAll('button')).find(b=>b.textContent===previous)?.focus({preventScroll:true});
  };
  const sections={annals:L('Hanedan','House'),ambitions:L('Diyar','Realm'),saray:L('Şehir hayatı','Town life'),corps:L('İktidar','Rule')};
  for(const leaf of leaves){
    const group=sections[leaf[0]];
    if(group)side.append(el('h4',{},group));
    side.append(el('button',{dataset:{key:leaf[0]},onclick:()=>show(leaf)},L(leaf[1],leaf[2])));
  }
  side.append(el('button',{onclick:()=>ctx.openChronicle()},L('Vakayiname · J','Chronicle · J')));
  show(leaves.find(a=>a[0]===key)||leaves[0]);
  side.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});
  return p;
}
function lines(rows) {
  return rows.map(a=>el('div.df-entry',{},el('small.gold',{},START_YEAR+Math.floor(a.day/DAYS_PER_YEAR),' · ',1+a.day%DAYS_PER_YEAR),
    el('div',{},L(a.tr,a.en),a.site?el('small.df-note',{},(a.site.from||'—')+' → '+a.site.to):null)));
}
function annalsPage(ctx,root) {
  const g=ctx.g,p=g.player,history=[...(p.annals||[])].reverse();
  const body=el('div'), nav=el('div.df-row'), list=el('select',{'aria-label':L('Hükümdar','Ruler')});
  const ids=new Set([p.heroId,...history.map(a=>a.reign)]);
  for(const id of ids)list.append(el('option',{value:id},g.heroes[id]?.name||id));
  const draw=(offset=0)=>{
    const entries=history.filter(a=>a.reign===list.value),h=g.heroes[list.value];
    clear(body);
    body.append(el('div.df-row.df-card',{},h?.genes?ctx.heroPortrait(h,96):null,
      el('div',{},el('h3.gold',{},h?.name||'—'),el('span',{},L('Hanedan kaydı','House entries'),' · ',entries.length),
        el('div.df-note',{},L('Zaferler, el değiştiren topraklar ve hanenin dönüm noktaları burada yazılır.','Victories, lands changing hands and turning points in the life of your house appear here.')))));
    const slice=entries.slice(offset,offset+8);
    for (const [i,node] of lines(slice).entries()) {
      const a=slice[i], hero=g.heroes[a.heroId];
      if (a.site) node.lastChild.append(el('button.sk-btn.small',{onclick:()=>{
        root.closest('.sk-panel').querySelector('.sk-x').click();
        ctx.focusMap(a.site.x,a.site.y);
      }},L('Haritaya git','Show on map')));
      if(hero?.genes && a.heroId!==list.value)node.firstChild.append(el('div',{},ctx.heroPortrait(hero,48)));
      body.append(node);
    }
    if(entries.length>8)body.append(el('div.df-row',{},...[-8,8].map(n=>el('button.sk-btn.small',{disabled:offset+n<0||offset+n>=entries.length,onclick:()=>draw(offset+n)},n<0?L('Yeni','Newer'):L('Eski','Older')))));
    if(!entries.length)body.append(el('p',{},L('İlk sayfan hâlâ boş. Şehir kapılarında bir yadigâr işlet veya gazilerine ad kazandır.','Your first page awaits. Commission an heirloom at a town gate or bring your veterans to renown.')));
  };
  list.onchange=()=>draw();
  nav.append(list,el('button.sk-btn.small',{onclick:()=>ctx.openChronicle()},L('Dünya haberleri ve bildirimler','World news & notices')));
  root.append(nav,body);draw();
}
function relicPage(ctx,root,refresh) {
  const g=ctx.g,p=g.player,r=p.relic;
  if(!r){
    const town=workshop(g);
    root.append(el('p',{},L('Hanen için bir eser seç. İlk sahibine +1 moral verir. Üç zafer ve ilk devir birer puan daha kazandırır. Esarette hazineye düşebilir.',
      'Choose one piece for your house. Gain one morale, another after three victories and one on inheritance. Capture can cost you the piece.')),
      el('p.gold',{},town?.name||L('Kuşatmasız bir şehir kapısına yaklaş.','Approach the gate of a town not under siege.')),
      el('div.df-grid',{},...Object.entries(RELICS).map(([id,name])=>el('div.df-card',{},jewel(id),el('h3',{},word(name)),
        el('button.sk-btn',{disabled:!town||p.gold<180,onclick:()=>commission(g,id)&&refresh()},L('İşlet · 180 altın','Commission · 180 gold'))))));
    return;
  }
  const a=recovery(g);
  root.append(el('div.df-card.df-row',{},jewel(r.id),el('div',{},el('h3.gold',{},[r.epithet,word(RELICS[r.id])].filter(Boolean).join(' · ')),
    r.victories,L(' zafer · ',' victories · '),r.bearers,L(' kuşak · Moral +',' generations · Morale +'),relicMorale(g))));
  if(a)root.append(el('p',{},a.s.name,' · ',L('Şehirde bedel ','Local price '),a.price,L('. 14 gün sonra 180 altın ek ücretle elçi gönderebilirsin. Kuşatma sırasında hazine kapalı.', '. After 14 days a courier can recover it for an extra 180 gold. The treasury closes under siege.')),
    el('button.sk-btn',{disabled:!a.ok||p.gold<a.cost,onclick:()=>reclaim(g)&&refresh()},L('Geri al','Recover'),' · ',a.cost));
  root.append(...lines(r.history.slice().reverse()));
}
