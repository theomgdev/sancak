import { el, panel, clear, fmt, topPanel, choice } from './ui.js';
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
  const side=el('nav.df-side',{'aria-label':L('Defter bölümleri','Ledger sections')}), page=el('section.df-page',{tabindex:-1});
  p.body.append(side,page);
  let active, print;
  const controls = () => Array.from(page.querySelectorAll('button,select,input,summary'));
  const show=(leaf,reset=true)=>{
    const [id,tr,en,render]=leaf;
    if(id!=='maritime')disembark();
    const scroll=reset?0:page.scrollTop;
    const previous=!reset && page.contains(document.activeElement) ? document.activeElement : null;
    const index=previous ? controls().indexOf(previous) : -1;
    if(active !== id)print=null;
    active=id;
    clear(page);
    page.setAttribute('aria-label',L(tr,en));
    for(const b of side.querySelectorAll('button[data-key]')){
      b.setAttribute('aria-pressed',String(b.dataset.key===id));
      b.tabIndex=b.dataset.key===id ? 0 : -1;
    }
    if(id!=='maritime')page.append(el('header.df-head',{},print ||= miniature(g.seed,id),el('div',{},el('small',{},g.clans[g.player.clan].name),
      el('h2',{},L(tr,en)),el('span',{},g.dateText(),'  ·  ',fmt(g.player.gold),L(' altın',' gold')))));
    render(ctx,page,()=>{
      ctx.refresh?.();
      ctx.checkpoint?.();
      // A late async callback must not switch back to an abandoned chapter.
      if(active===id && p.root.isConnected && !p.root.classList.contains('closing'))show(leaf,false);
    });
    page.scrollTop=scroll;
    if(index>=0){
      const list=controls(), token=previous.dataset.focus;
      const next=token ? list.find(n=>n.dataset.focus===token) : list[index];
      // Never move focus to a different purchase or person with the same caption.
      (next && !next.disabled && next.tagName===previous.tagName && (token || next.textContent===previous.textContent)
        ? next : page).focus({preventScroll:true});
    }
  };
  const sections={annals:L('Hanedan','House'),ambitions:L('Diyar','Realm'),saray:L('Şehir hayatı','Town life'),corps:L('İktidar','Rule')};
  for(const leaf of leaves){
    const group=sections[leaf[0]];
    if(group)side.append(el('h4',{},group));
    side.append(el('button',{dataset:{key:leaf[0]},onclick:()=>show(leaf)},L(leaf[1],leaf[2])));
  }
  side.append(el('button',{onclick:()=>ctx.openChronicle()},L('Vakayiname · J','Chronicle · J')));
  p.root.addEventListener('keydown',e=>{
    if(topPanel()!==p || e.altKey || e.ctrlKey || e.metaKey || e.isComposing ||
      e.target.matches('input,select,textarea') || e.target.isContentEditable)return;
    if(e.key.toLowerCase()==='j'){
      e.preventDefault();
      if(!e.repeat)ctx.openChronicle();
      return;
    }
    if(!side.contains(e.target) || !e.target.dataset.key)return;
    const horizontal=matchMedia('(max-width:700px)').matches;
    const delta=e.key===(horizontal?'ArrowRight':'ArrowDown') ? 1 : e.key===(horizontal?'ArrowLeft':'ArrowUp') ? -1 : 0;
    if(!delta && e.key!=='Home' && e.key!=='End')return;
    e.preventDefault();
    const all=Array.from(side.querySelectorAll('button[data-key]'));
    const i=e.key==='Home'?0:e.key==='End'?all.length-1:(all.indexOf(e.target)+delta+all.length)%all.length;
    all[i].focus({preventScroll:true});
    all[i].scrollIntoView({block:'nearest',inline:'nearest'});
    all[i].click();
  });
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
  const draw=(offset=0,turn=false)=>{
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
    if(entries.length>8)body.append(el('div.df-row',{},el('span',{},offset+1,'–',offset+slice.length,' / ',entries.length),
      ...[-8,8].map(n=>el('button.sk-btn.small',{disabled:offset+n<0||offset+n>=entries.length,onclick:()=>draw(offset+n,true)},n<0?L('Yeni','Newer'):L('Eski','Older')))));
    if(turn){
      const entry=body.querySelector('.df-entry');
      entry.setAttribute('tabindex','-1');
      entry.focus({preventScroll:true});
      entry.scrollIntoView({block:'start'});
    }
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
        el('button.sk-btn',{disabled:!town||p.gold<180,onclick:async()=>{
          const yes=await choice(word(name),L('Bu eser hanenin tek yadigârı olacak. Seçim kalıcıdır.',
            'This will be the only heirloom of your house. The choice is permanent.'),[
            {label:L('İşlet · 180 altın','Commission · 180 gold'),value:true,primary:true},
            {label:L('Vazgeç','Cancel'),value:false}],{portrait:jewel(id)});
          if(yes && commission(g,id))refresh();
        }},L('İşlet · 180 altın','Commission · 180 gold'))))));
    return;
  }
  const a=recovery(g);
  root.append(el('div.df-card.df-row',{},jewel(r.id),el('div',{},el('h3.gold',{},[r.epithet,word(RELICS[r.id])].filter(Boolean).join(' · ')),
    r.victories,L(' zafer · ',' victories · '),r.bearers,L(' kuşak · Moral +',' generations · Morale +'),relicMorale(g))));
  if(a){
    const wait=Math.max(0,r.history.at(-1).day+14-g.day);
    root.append(el('p',{},a.s.name,' · ',L('Şehirde bedel ','Local price '),a.price,
      L(' altın. Elçi bedeli 180 altın.',' gold. Courier fee 180 gold.')),
      el('p.gold',{},a.s.siege?L('Kuşatma sırasında hazine kapalı.','The treasury is closed during a siege.')
        : !a.local&&wait?L('Elçi göndermeye kalan gün ','Days before a courier can be sent ')+wait
          : p.gold<a.cost?L('Eksik altın ','Gold shortfall ')+fmt(a.cost-p.gold):''),
      el('button.sk-btn',{disabled:!a.ok||p.gold<a.cost,onclick:()=>reclaim(g)&&refresh()},
        a.local?L('Geri al','Recover'):L('Elçi gönder','Send courier'),' · ',a.cost,L(' altın',' gold')));
  }
  root.append(...lines(r.history.slice().reverse()));
}
