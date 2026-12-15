// Natural shore sites are repeatable, independent of discovery order, and
// derived afresh on load. Shore tests use uncarved height to exclude rivers.
import { hash, hashStr } from '../core/rng.js';

const at=(p,d)=>({x:p.x+d*p.dx,y:p.y+d*p.dy});
const separated=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const sea=(world,p)=>world.rawHeight(p.x,p.y)<-.04;
function openWater(world,p,r){
  if(!sea(world,p))return false;
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    if(!sea(world,{x:p.x+Math.cos(a)*r,y:p.y+Math.sin(a)*r}))return false;
  }
  return true;
}
function clearSea(world,a,b){
  const steps=Math.ceil(separated(a,b)/3);
  for(let i=0;i<=steps;i++){
    const f=i/(steps||1);
    if(!sea(world,{x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f}))return false;
  }
  return true;
}

export function shore(world,town){
  if(!town || town.kind!=='town' || !world?.rawHeight)return null;
  if(Object.hasOwn(town,'harbour'))return town.harbour;
  let site=null;
  const tag=hash(town.seed,hashStr(town.id));
  search: for(const distance of [32,64,96]){
    for(let i=0;i<12;i++){
      const a=(i+(tag%12))*Math.PI/6, dx=Math.cos(a),dy=Math.sin(a);
      // Saved site coordinates carry two decimals. Use the same origin before the first save.
      const ray={x:Math.round(town.x*100)/100,y:Math.round(town.y*100)/100,dx,dy};
      if(!sea(world,at(ray,distance)))continue;
      let hi=distance,lo=0;
      while(hi-lo>.12){
        const mid=(hi+lo)/2;
        if(sea(world,at(ray,mid)))hi=mid;else lo=mid;
      }
      const port={...at(ray,hi),dx,dy};
      if(!openWater(world,at(port,5.5),2.6)||!sea(world,at(port,8)))continue;
      const names=['Sedef','Kınalı','Mercan','Kumru','Yelken','Mavi','İncir','Sakız','Çınarlı'];
      for(let d=76+tag%25;d>=18;d-=8){
        const islet=at(port,d);
        if(!openWater(world,islet,7)||!clearSea(world,at(port,5.5),islet))continue;
        port.island={...islet,name:names[tag%names.length],id:'isle-'+town.id};
        site=port;break search;
      }
    }
  }
  Object.defineProperty(town,'harbour',{value:site,configurable:true});
  return site;
}

// The same restrictions apply to booking a berth and to island contracts.
export function portClosed(g,town) {
  if (!town || town.siege || town.plague?.quarantine) return true;
  const id=g.kingdomOfSettlement(town)?.id;
  return !!id && (g.player.rebelFrom===id || g.player.hostileKingdoms?.includes(id) ||
    g.atWar(g.playerKingdomId(),id));
}

export function ports(g){
  const p=g.parties[g.player.partyId];
  return g.settlementsNear(p.x,p.y,1800,['town']).filter(s=>shore(g.world,s))
    .sort((a,b)=>separated(a,p)-separated(b,p));
}

// Search a bounded number of offshore waypoints. Never join towns across a
// peninsula just because their straight-line distance is short.
export function seaLane(world,a,b){
  if(!a || !b || a===b || separated(a,b)>700)return null;
  const from=at(a,6),to=at(b,6);
  if(clearSea(world,from,to))return [from,to];
  const d=separated(from,to), dx=(to.x-from.x)/(d||1),dy=(to.y-from.y)/(d||1);
  for(const radius of [18,45,90,150,235]){
    for(const sign of [-1,1]){
      const bend={x:(to.x+from.x)/2-dy*radius*sign,y:(to.y+from.y)/2+dx*radius*sign};
      if(clearSea(world,from,bend)&&clearSea(world,to,bend))return [from,bend,to];
      const a1=at(a,radius),b1=at(b,radius);
      if(sign===1&&clearSea(world,from,a1)&&clearSea(world,to,b1)&&clearSea(world,a1,b1))return [from,a1,b1,to];
    }
  }
  return null;
}
