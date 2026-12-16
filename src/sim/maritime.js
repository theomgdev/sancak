import { ports, shore, seaLane, portClosed } from './coast.js';
import { recordDeed } from './annals.js';
import { cargoWeight, carryCapacity } from './load.js';
import { troopCount } from './game.js';

export const SHIPS={
  skiff:{name:['Kıyı kayığı','Coastal skiff'],cost:750,berths:32,speed:14},
  cog:{name:['Ticaret gemisi','Merchant ship'],cost:3200,berths:110,speed:23}
};
const party=g=>g.parties[g.player.partyId];
const dist=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
export function pier(g){
  const q=party(g);
  return g.settlementsNear(q.x,q.y,8,['town']).find(s=>shore(g.world,s));
}
export function reason(g,s){
  const p=g.player,q=party(g);
  if(!s||s!==pier(g))return ['Liman kapısına yaklaş.','Approach a port gate.'];
  if(portClosed(g,s))return ['Kuşatma, husumet veya karantina limanı kapattı.','Siege, hostilities or quarantine closed the harbour.'];
  const hero=g.heroes[p.heroId];
  const leading=p.army?.some(id=>{
    const ally=g.parties[id];
    return ally?.army===q.id && g.heroes[ally.leader]?.alive;
  });
  if(g._sailing||q.prisonerHold||p.prisonerOf||hero?.prisonerOf||p.enlisted||q.besieging||leading||p.escort||p.founding||!hero?.alive)
    return ['Yalnız serbest bölüğünle yelken açabilirsin.','Sail with a free party, without an army, escort or building duty.'];
  return null;
}
export function vessel(g,action){
  const p=g.player,s=pier(g),f=p.fleet;
  if(reason(g,s)||f?.island)return false;
  if(action==='transfer'){
    if(!f||f.port===s.id||p.gold<180||f.transferDay===g.day)return false;
    p.gold-=180;f.port=s.id;f.transferDay=g.day;return true;
  }
  if(action==='repair'){
    if(!f||f.port!==s.id||f.wear<=0||p.gold<f.wear*3)return false;
    p.gold-=f.wear*3;f.wear=0;return true;
  }
  if(!Object.hasOwn(SHIPS,action)||f&&(f.ship!=='skiff'||action!=='cog'||f.port!==s.id))return false;
  const cost=SHIPS[action].cost;
  if(p.gold<cost)return false;
  p.gold-=cost;
  p.fleet={...f,ship:action,port:s.id,island:null,wear:0,miles:f?.miles||0};
  recordDeed(g,s.name+' · '+SHIPS[action].name[0]+' denize indi.',s.name+' · '+SHIPS[action].name[1]+' launched.');
  return true;
}
// Water geometry is immutable for a generated pair of ports. Cache failures
// as well as routes, but re-check ownership, blockades and weather each visit.
const lanes=new WeakMap();
function passage(world,from,to){
  let cache=lanes.get(from);
  if(!cache)lanes.set(from,cache=new WeakMap());
  if(!cache.has(to))cache.set(to,seaLane(world,from,to));
  return cache.get(to);
}
export function routes(g,s){
  if(!s?.harbour)return [];
  const a=s.harbour, isle=a.island;
  const arr=[{id:isle.id,name:isle.name,round:true,path:[a,isle,a]}];
  for(const dest of ports(g)){
    if(dest===s||portClosed(g,dest))continue;
    const path=passage(g.world,a,dest.harbour);
    if(path)arr.push({id:dest.id,name:dest.name,round:false,path});
  }
  return arr;
}
export function quote(g,s,route,shelter){
  const p=g.player,f=p.fleet,q=party(g),ship=SHIPS[f?.ship];
  if(!ship)return null;
  const miles=Math.ceil(route.path.slice(1).reduce((n,t,i)=>n+dist(t,route.path[i]),0));
  const storm=route.path.some(t=>g.weatherAt(t.x,t.y)==='storm');
  const hours=Math.max(6,Math.ceil(miles/ship.speed))+(storm&&shelter?8:0);
  const wear=2+Math.floor(miles/100)+(storm&&!shelter?16:0);
  const heads=troopCount(q)+p.companions.length+1+(p.settlers?.n||0)
    +q.prisoners.reduce((a,t)=>a+t.count,0)+(p.prisonerHeroes?.length||0);
  const fee=10+Math.ceil(miles*.14)+Math.max(0,heads-ship.berths)*4;
  const landing=route.round?null:disembarkAt(g,g.settlements[route.id]);
  const why=reason(g,s)||(!route.round&&!landing?['Rıhtımda karaya çıkacak yer yok.','No safe landing at this dock.']:null)||(f.port!==s.id||f.island?['Gemin rıhtımda değil.','Your ship is away.']:
    f.wear+wear>100?['Önce kalafata gir.','Repair the hull first.']:
    cargoWeight(g)>carryCapacity(g)?['Fazla yükü boşalt.','Unload excess cargo.']:
    fee>p.gold?['Yol parası eksik.','Not enough gold.']:null);
  return {hours,fee,miles,storm,wear,why};
}

function disembarkAt(g,target) {
  if(!target)return null;
  const spot=g.findDrySpot(target.x,target.y,2,5);
  if(!spot || dist(target,spot)>=8 || !(g.world.height(spot.x,spot.y)>0) ||
     g.world.isRiver(spot.x,spot.y) || !(g.world.speedAt(spot.x,spot.y)>0))return null;
  return spot;
}

// The party boards at the gate. Advance ordinary world hours, including wages,
// food and ageing, while the voyage chart owns input. Islands are shore leave:
// one fare and one time charge cover both legs. Closing the leaf disembarks.
export async function sail(g,sim,id,shelter=true,frame=null){
  const s=pier(g),p=g.player,f=p.fleet,q=party(g);
  if(!s||!f||reason(g,s))return false;
  const route=routes(g,s).find(r=>r.id===id);
  if(!route)return false;
  const cost=quote(g,s,route,shelter);
  if(cost.why)return false;
  const target=route.round?s:g.settlements[route.id];
  const held=q.inSettlement;
  if(held && (!route.round||held!==s.id))return false;
  g._sailing=true;
  p.gold-=cost.fee;f.wear+=cost.wear;
  q.target=null;q.path=null;q.moving=false;p.waiting=false;p.waitUntil=0;
  q.inSettlement=s.id;
  try{
    for(let t=0;t<cost.hours;t++){
      const intr=sim.advance(1);
      if(intr || !g.heroes[p.heroId]?.alive){
        if(intr)sim.interrupt=intr;
        return false;
      }
      if(frame)await frame((t+1)/cost.hours);
    }
    if(portClosed(g,target))return false;
    if(route.round){
      f.island=route.id;
      if(!f.firstIsland){
        f.firstIsland=route.id;
        recordDeed(g,route.name+' Adası kıyılarında ilk demir.', 'First anchorage at '+route.name+' Island.');
      }
    }else{
      const spot=disembarkAt(g,target);
      if(!spot)return false;
      q.x=spot.x;q.y=spot.y;q._px=q.x;q._py=q.y;
      q.tx=q.x;q.ty=q.y;
      f.port=target.id;
      p.known[target.id]=true;
      p.safeUntil=Math.max(p.safeUntil||0,g.day*24+g.hour+1);
      recordDeed(g,s.name+' → '+target.name+' · '+cost.miles+' fersah deniz yolculuğu.',s.name+' → '+target.name+' · '+cost.miles+' leagues sailed.');
    }
    f.miles+=cost.miles;
    f.last={...cost,from:s.name,to:route.name,day:g.day};
    return true;
  }finally{
    q.inSettlement=held||null;
    delete g._sailing;
  }
}
