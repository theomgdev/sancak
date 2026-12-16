// Families retain their own accounts. The island's shoal and salt pans are
// renewable stocks, not daily grants. A visit or a save/load never refills them.
import { RNG, hash, hashStr, clamp } from '../core/rng.js';
import { GOODS } from '../data/goods.js';
import { CULTURES, makeName } from '../data/cultures.js';
import { cargoWeight, carryCapacity } from './load.js';
import { giveSkillXp } from './player.js';
import { recordDeed } from './annals.js';
import { portClosed } from './coast.js';

export const SHOAL=24, RESERVE=6, PANS=6, DEADLINE=14, REST=5;
export const FAMILIES=[
  {title:['Ağcılar','Netmakers'],name:['Sabah mezadı','Dawn auction'],good:'fish',qty:3},
  {title:['Tuzcular','Salt workers'],name:['Tuzla yükü','Salt pans'],good:'salt',qty:3},
  {title:['Kayıkçılar','Boatwrights'],name:['Kayıkhanenin kerestesi','Boatyard timber'],good:'hardwood',qty:4},
];

function kin(g,town,index) {
  const seed=hash(g.seed,hashStr(town.id),index,620);
  const rng=new RNG(seed), culture=CULTURES[town.culture]?town.culture:'steppe', female=index===1;
  return {...FAMILIES[index],index,seed,culture,female,age:rng.int(27,61),contact:makeName(rng,culture,female)};
}

export function dock(g,town) {
  const p=g.player, fleet=p?.fleet, island=town?.harbour?.island;
  if (!island || !fleet || !['skiff','cog'].includes(fleet.ship) || fleet.port!==town.id ||
      g.settlements[town.id]!==town || g._sailing || p.enlisted || p.prisonerOf || g.heroes[p.heroId]?.prisonerOf) return null;
  const party=g.parties[p.partyId];
  if (!party || party.prisonerHold || portClosed(g,town) || Math.hypot(town.x-party.x,town.y-party.y)>=8) return null;
  if (fleet.island!=null) return fleet.island===island.id?'island':null;
  return 'port';
}

// Advance only the local account, and only when reading it. Returning a
// snapshot keeps the UI side-effect free. Actions commit the snapshot.
function account(g,town) {
  const old=g.player.fisheries?.[town.id];
  const a=old ? {...old,bonds:[...old.bonds]} : {
    stock:SHOAL,salt:PANS,day:g.day,cast:-1,rep:0,bonds:[0,0,0],landed:0,selective:0,
    deliveries:0,receipts:0,next:0,
  };
  if (a.order) a.order={...a.order};
  // Two fish daily while the shoal is healthy, only one below half stock.
  const elapsed=Math.max(0,g.day-a.day), slow=Math.min(elapsed,Math.max(0,SHOAL/2-a.stock));
  a.stock=Math.min(SHOAL,a.stock+slow+(elapsed-slow)*2);
  a.salt=Math.min(PANS,a.salt+Math.floor(g.day/2)-Math.floor(a.day/2));
  a.day=g.day;
  if (a.order && a.order.due<g.day) {
    a.rep=Math.max(0,a.rep-2);
    a.last={family:a.order.family,day:a.order.due+1,failed:true};
    delete a.order;
  }
  return a;
}
function save(g,town,a) {
  (g.player.fisheries ||= {})[town.id]=a;
}
const room=(g,id)=>Math.max(0,Math.floor((carryCapacity(g)-cargoWeight(g))/GOODS[id].weight));
const reputation=(a,n)=>{ a.rep=clamp(a.rep+n,0,50); };
const saltPrice=a=>24-Math.min(4,a.bonds[1]);

function offers(a) {
  return FAMILIES.map(({good,qty},family)=>{
    const amount=qty+(a.rep>=10?1:0);
    const fee=35+Math.min(20,a.deliveries*3)+Math.min(15,a.bonds[family]*3);
    const payout=GOODS[good].basePrice*amount+fee;
    return {family,good,amount,payout,to:good==='hardwood'?'island':'port'};
  });
}

function net(g,a,light) {
  const base=light?2:g.player.fleet.ship==='cog'?6:4;
  const limit=base+(!light && a.landed>=24?1:0);
  const leaving=light?SHOAL/2:RESERVE;
  return Math.max(0,Math.min(limit,a.stock-leaving,room(g,'fish')));
}

export function fishery(g,town) {
  if (!town?.harbour?.island || !g.player) return null;
  const a=account(g,town), where=dock(g,town), island=town.harbour.island;
  const storm=where==='island' && g.weatherAt(island.x,island.y)==='storm';
  const ready=where==='island' && !storm && a.cast!==g.day;
  const price=saltPrice(a), inv=g.player.inventory.goods;
  return {...a,where,storm,price,
    saltLimit:where==='island'?Math.min(a.salt,room(g,'salt'),Math.floor(g.player.gold/price)):0,
    light:ready?net(g,a,true):0,haul:ready?net(g,a,false):0,
    families:FAMILIES.map((_,i)=>kin(g,town,i)),
    offers:!a.order && a.next<=g.day ? offers(a):[],
    canDeliver:!!(a.order && where===a.order.to && aboard(a.order,inv)),
  };
}

// Record what was actually aboard at the island. Buying from the mainland
// buyer upon return is not a delivery. Existing unsigned manifests in old
// saves remain redeemable with the original inventory requirement.
function manifest(g,a) {
  const o=a.order;
  if (o?.to==='port') o.loaded=Math.min(o.amount,g.player.inventory.goods[o.good]||0);
}
function aboard(o,inv) {
  return (inv[o.good]||0)>=o.amount && (o.loaded??o.amount)>=o.amount;
}

// Caught fish and bought salt share the ordinary cargo ledger. Blend their
// cost with older purchases so selling a mixed lot grants the correct XP.
function load(g,town,id,n,price) {
  const p=g.player, inv=p.inventory.goods, old=inv[id]||0;
  const log=p.buyLog ||= {};
  const oldPrice=log[id]?.price ?? GOODS[id].basePrice;
  inv[id]=old+n;
  log[id]={price:(oldPrice*old+price*n)/(old+n),day:g.day,town:town.id};
  p.gold-=price*n;
}

export function castNet(g,town,mode) {
  if (dock(g,town)!=='island' || !['haul','light'].includes(mode)) return false;
  const a=account(g,town), island=town.harbour.island;
  if (a.cast===g.day || g.weatherAt(island.x,island.y)==='storm') return false;
  const count=net(g,a,mode==='light');
  if (!count) return false;
  load(g,town,'fish',count,0);
  manifest(g,a);
  a.cast=g.day;
  a.stock-=count;
  a.landed+=count;
  if (mode==='light') {
    a.selective++;
    if (a.selective%3===0) reputation(a,1);
  } else if (a.stock<SHOAL/2) reputation(a,-1);
  save(g,town,a);
  giveSkillXp(g,'scouting',count*3);
  return true;
}

export function buySalt(g,town,n) {
  if (dock(g,town)!=='island' || !Number.isInteger(n) || n<=0) return false;
  const a=account(g,town), price=saltPrice(a);
  if (n>a.salt || n>room(g,'salt') || price*n>g.player.gold) return false;
  load(g,town,'salt',n,price);
  manifest(g,a);
  a.salt-=n;
  save(g,town,a);
  return true;
}

// A bill of lading is signed at the origin. Even a well-stocked captain
// must complete an actual crossing before receiving payment.
export function signOrder(g,town,index) {
  const where=dock(g,town);
  if (!where || !Number.isInteger(index) || !FAMILIES[index]) return false;
  const a=account(g,town), offer=offers(a)[index];
  if (a.order || a.next>g.day || offer.to===where) return false;
  a.order={...offer,due:g.day+DEADLINE};
  manifest(g,a);
  save(g,town,a);
  return true;
}

export function deliverOrder(g,town) {
  const where=dock(g,town);
  if (!where) return false;
  const a=account(g,town), o=a.order;
  if (!o || o.to!==where) return false;
  const {family,good,amount,payout}=o, p=g.player, inv=p.inventory.goods;
  if (!aboard(o,inv)) return false;
  inv[good]-=amount;
  if (!inv[good]) {
    delete inv[good];
    if(p.buyLog) delete p.buyLog[good];
  }
  if (where==='port') {
    const market=town.market ||= {};
    market[good]=(market[good]||0)+amount;
  } else {
    // Timber is spent on the boats. It does not reappear on the mainland.
    a.timber=(a.timber||0)+amount;
  }
  p.gold+=payout;
  p.stats.traded+=payout;
  a.bonds[family]++;
  a.deliveries++;
  a.receipts+=payout;
  a.next=g.day+REST;
  a.last={day:g.day,family,payout};
  reputation(a,3);
  delete a.order;
  save(g,town,a);
  giveSkillXp(g,'trade',20+amount*4);
  if (a.deliveries===1 || a.deliveries===5) {
    const h=kin(g,town,family);
    recordDeed(g,town.name+' · '+h.contact+' ile deniz ticaretinde '+a.deliveries+'. teslimat tamamlandı.',
      town.name+' · Harbour delivery '+a.deliveries+' completed with '+h.contact+'.',p.heroId,'trade');
  }
  return true;
}
