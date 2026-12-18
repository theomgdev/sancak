import { brush } from '../gfx/folio.js';
import { passage, HOURS, costTime } from './rest.js';
import { locale, t } from '../i18n/index.js';
import { el, fmt } from './ui.js';
import { GOODS } from '../data/goods.js';
import { RNG } from '../core/rng.js';
import { makeGenes } from '../gfx/portrait.js';
import { DAYS_PER_YEAR } from '../sim/game.js';
import { fishery, castNet, buySalt, signOrder, deliverOrder, SHOAL, RESERVE, DEADLINE } from '../sim/fishery.js';

const L=(tr,en)=>locale().startsWith('en')?en:tr;
const gold=n=>fmt(n)+L(' altın',' gold');
const days=n=>L(n+' gün',n+(n===1?' day':' days'));
const goods=(id,n)=>t(GOODS[id].name)+' × '+n;

// A small shoal cut into the account book. Six bronze fish mark the
// protected breeding stock. A hollow outline is an empty place.
function shoal(n) {
  const cv=el('canvas',{width:612,height:76,role:'img',
    'aria-label':L('Balık sürüsü ','Fish stock ')+n+'/'+SHOAL,
    style:{width:'100%',maxWidth:'306px',height:'auto',display:'block'}});
  const c=cv.getContext('2d');
  c.scale(2,2);
  const {fill,line,dot,grad}=brush(c);
  const profile='M-10 -4 L-5 -1 Q-3 -3 0 -3 L3 -5 L4 -3 Q8 -3 10 0 Q6 4 2 3 L0 5 L-1 3 Q-4 2 -5 1 L-10 4 L-8 0Z';
  const reserve=grad(-4,4,'#a06022','#ffe799','#c38736');
  const school=grad(-4,4,'#397369','#b2e2c4','#5a9e9d');
  for(let i=0;i<SHOAL;i++){
    c.save();
    c.translate(12+25*(i%12)+(i>=12?5:0),i<12?10:28);
    c.rotate(.09*Math.sin(i*3));
    if(i<n){
      fill(i<RESERVE?reserve:school,profile,'#291d18',.65);
      fill(null,'M4 -2 Q2 0 4 2 M-5 0 L2 0 M-2 -2 Q0 0 -2 2','#35241d94',.55);
      line('#ffefbc99',.55,-3,-1,1,-2,5,-2);
      dot('#342b23',6.1,-.56,.86);
    }else fill(null,profile,'#a39c8378',.75);
    c.restore();
  }
  return cv;
}

function waters(ctx,town,a,act) {
  const g=ctx.g;
  const cast=mode=>act(async()=>{
    if(castNet(g,town,mode))await passage(ctx,'net');
  });
  const card=el('article.df-card',{},el('h3',{},town.harbour.island.name,' · ',L('Dalyan','Fishery')),
    el('div.df-row',{},shoal(a.stock),el('b',{},a.stock+'/'+SHOAL)),
    el('p.df-note',{},L('Altın renkli altı balık damızlık. Sürü yarının altındayken günde bir, yoksa iki balık yenilenir.',
      'Six golden fish are protected. Below half stock the shoal recovers one fish a day, otherwise two.')));
  const note=a.storm?L('Fırtınada ağ atılmaz.', 'Storms prevent fishing.')
    :a.cast===g.day?L('Bugün ağını topladın.', 'You have hauled today’s net.')
    :a.stock<=RESERVE?L('Sürü dinleniyor.', 'The shoal needs time to recover.')
    :!a.haul?L('Yükte balığa yer yok.', 'No room for fish.')
    :L('Günde bir ağ. Her üç seçici av +1 itibar. Sürüyü yarının altına indiren geniş ağ −1 itibar.',
        'One cast a day. Every third selective catch earns 1 standing. A wide net leaving less than half stock costs 1.');
  card.append(el('div.df-row',{},
    el('button.sk-btn.small',{disabled:!a.light,onclick:cast('light')},L('Seçici ağ','Selective net'),' +'+a.light+costTime(HOURS.net)),
    el('button.sk-btn.small',{disabled:!a.haul,onclick:cast('haul')},L('Geniş ağ','Wide net'),' +'+a.haul+costTime(HOURS.net))),
    el('p.df-note',{},note),el('h3',{},L('Tuzla','Salt pans')),
    el('div.df-row',{},el('b',{},goods('salt',a.salt)),
      el('button.sk-btn.small',{disabled:a.saltLimit<1,onclick:act(()=>buySalt(g,town,1))},L('Al · ','Buy · '),gold(a.price)),
      a.saltLimit>1?el('button.sk-btn.small',{onclick:act(()=>buySalt(g,town,a.saltLimit))},L('Toplu al','Buy lot'),' × '+a.saltLimit+' · '+gold(a.saltLimit*a.price)):null),
    el('small.df-note',{},L('İki günde bir tuz çıkar. Her tuz teslimatı birim fiyatı 1 altın düşürür, en çok 4.',
      'One salt every two days. Each salt delivery saves 1 gold per unit, up to 4.')));
  return card;
}

function family(ctx,h,a) {
  const face=ctx.heroPortrait?.({genes:makeGenes(new RNG(h.seed),h),culture:h.culture,
    female:h.female,birthDay:ctx.g.day-h.age*DAYS_PER_YEAR},42);
  return el('div.df-row',{style:{marginTop:'.8rem'}},face,el('div',{},el('strong.gold',{},h.contact,' · ',L(...h.title)),
    el('div.df-note',{},L(...h.name),' · ',L('Teslimat ','Deliveries '),a.bonds[h.index])));
}

function bills(ctx,town,a,act) {
  const g=ctx.g, inv=g.player.inventory.goods;
  const card=el('article.df-card',{},el('h3',{},L('İskele aileleri','Harbour families')));
  if(a.last && !a.order) card.append(el('small.df-note',{},a.families[a.last.family].contact,' · ',
    a.last.failed?L('Vade geçti · İtibar −2','Overdue · Standing −2'):L('Teslim edildi · ','Delivered · ')+gold(a.last.payout)));
  if(a.next>g.day) {
    card.append(el('p',{},L('Yeni siparişe ','New orders in '),days(a.next-g.day)));
    return card;
  }
  const onIsland=a.where==='island';
  if(!a.order) card.append(el('p.df-note',{},L('Çıkışta imzala, karşı kıyıda teslim et. Vade ','Sign at departure, deliver across the water. Deadline '),
    days(DEADLINE),L(' · Teslim +3 itibar, gecikme −2.',' · Delivery +3 standing, overdue −2.')));
  const orders=a.order?[a.order]:a.offers.filter(o=>o.to!==a.where);
  for(const o of orders){
    const h=a.families[o.family], dest=o.to==='port'?town.name:town.harbour.island.name;
    card.append(family(ctx,h,a),el('p',{},goods(o.good,o.amount),' → ',dest,' · ',gold(o.payout)),
      a.order && o.loaded != null && o.loaded < o.amount ?
        el('small.df-note',{},L('Adadan yüklenen ','Loaded at island '),o.loaded+'/'+o.amount) : null,
      el('div.df-row',{},el('small.df-note',{},L('Yükte ','On board '),inv[o.good]||0,'/'+o.amount),
        a.order?el('strong',{},o.due===g.day?L('Son gün','Due today'):days(o.due-g.day)):null,
        a.order?el('button.sk-btn.small.green',{disabled:!a.canDeliver,onclick:act(()=>deliverOrder(g,town))},L('Teslim et','Deliver')):
          el('button.sk-btn.small',{onclick:act(()=>signOrder(g,town,o.family))},L('İmzala','Sign'))));
  }
  if(!a.order && !onIsland) card.append(el('p.df-note',{},L('Adada Ağcılar balık, Tuzcular tuz için dönüş yükü verir.',
    'Sign return orders for fish and salt with island families.')));
  return card;
}

export function fisheryPanel(ctx,root,refresh,town) {
  const g=ctx.g, a=fishery(g,town);
  if(!a) return;
  const inv=g.player.inventory.goods;
  const act=fn=>async()=>{await fn();refresh();};
  const rank=a.rep>=10?L('İskele emini','Harbour veteran'):a.rep>=3?L('Tanıdık yelken','Familiar sail'):L('Yeni yelken','New sail');
  root.append(el('div.df-row',{},el('strong.gold',{},town.name,' · ',rank),
    el('span',{},L('İtibar ','Standing '),a.rep+'/50'),el('span',{},goods('fish',inv.fish||0),' · ',goods('salt',inv.salt||0))));
  if (!a.where) {
    root.append(el('p.df-note',{},L('Tekneni bu limana getir. Balık ve tuz adadan gelir, kereste kıyıdan gider.',
      'Bring your boat to this harbour. Fish and salt come from the island, timber from the coast.')));
    return;
  }
  const log=el('details',{},el('summary',{},L('Ustalık defteri','Career ledger'),' · ',
    L('Av ','Catch '),a.landed,' · ',L('Teslimat ','Deliveries '),a.deliveries),
    el('p.df-note',{},L('24 balıkta geniş ağ bir fazla alır. 10 itibarda aileler daha büyük sipariş verir. Düzenli seferler navlun ücretini artırır.',
      'Land 24 fish to widen your net by one. At 10 standing, families order larger lots. Repeat deliveries raise freight fees.')),
    el('p',{},L('Brüt hasılat ','Gross receipts '),gold(a.receipts)));
  root.append(log,el('div.df-grid',{},a.where==='island'?waters(ctx,town,a,act):null,bills(ctx,town,a,act)));
}
