// Small, geographically bounded cast. Individual wishes persist on the people;
// the active index can be discarded without changing who owns a wish.
import { hash, hashStr, clamp } from '../core/rng.js';
import { freeParty, recordDeed } from './annals.js';

export const WISHES={
  hall:['Loncanın başına geçmek','Win the guild chair'],
  bread:['Kışlık zahire toplamak','Build a winter reserve'],
  return:['Kaybedilen yurda dönmek','Recover lost lands'],
  mend:['Halkın güvenini kazanmak','Restore public trust'],
  kin:['Gurbetteki ailesinden haber almak','Find news of family abroad']
};
function actor(g,r){
  return g.heroes[r.id] || g.settlements[r.site]?.notables?.find(n=>n.id===r.id);
}
function valid(g,h,a){
  const s=g.settlements[a.site];
  if(!s || !h || h.alive===false || h.companionOf || h.isPlayer)return false;
  if(a.kind==='return')return g.clans[h.clan]?.leader===h.id;
  if(a.kind==='mend')return h.clan===s.owner;
  if(a.kind==='hall')return a.done!=null||s.guildHead!==h.id;
  if(a.kind!=='kin')return true;
  const guests=g.player.wanderers?.[s.id+':'+Math.floor(g.day/21)];
  return !h.clan && h.location===a.site && guests?.includes(h.id);
}
export function ambitions(g){
  const rows=[];
  for(const r of g.player.motives||[]){
    const h=actor(g,r),a=h?.wish;
    if(a&&valid(g,h,a)&&(a.done!=null||g.day-a.start<42))rows.push({h,a,s:g.settlements[a.site]});
  }
  return rows;
}
export function claimLost(g,s,prev,next){
  if(!g.player||!prev||prev===next||prev.isPlayer||!['castle','town'].includes(s.kind)||prev.kingdom===next.kingdom)return;
  const h=g.heroes[prev.leader];
  if(!h?.alive)return;
  const old=h.wish;
  if(old?.backed && old.done==null && g.settlements[old.site])finish(g,h,g.settlements[old.site],old,false);
  h.wish={kind:'return',site:s.id,start:g.day,last:g.day,progress:0};
  track(g,h,s);
}
function track(g,h,s){
  const p=g.player;
  const list=[{id:h.id,site:s.id},...(p.motives||[]).filter(r=>r.id!==h.id)];
  if(list.length>32){
    const drop=list.findLastIndex(r=>{
      const a=actor(g,r)?.wish;
      return !a?.backed||a.done!=null;
    });
    if(drop>=0)list.splice(drop,1);
  }
  p.motives=list;
}
function offer(g,h,s,kind){
  if(!h||!h.id||h.companionOf||h.isPlayer||h.alive===false||h.prisonerOf)return;
  if(h.wish&&valid(g,h,h.wish)){
    const a=h.wish;
    if(a.done==null && g.day-a.start<42 || g.day<a.done+21){
      if(!g.player.motives?.some(r=>r.id===h.id))track(g,h,g.settlements[a.site]);
      return;
    }
  }
  if(kind==='hall'&&s.guildHead===h.id)kind='bread';
  // Guests leave at the next tavern rotation. Allow time for three backed steps.
  if(kind==='kin'&&g.day%21+9>=21)return;
  h.wish={kind,site:s.id,start:g.day,last:g.day,progress:0};
  track(g,h,s);
}
function finish(g,h,s,a,success){
  a.done=g.day;a.success=success;
  if(success){
    if(a.kind==='hall'){
      s.guildHead=h.id;h.power=Math.min(400,h.power+15);
      s.prosperity+=12;
    }
    if(a.kind==='bread')s.loyalty=Math.min(100,s.loyalty+2);
    if(a.kind==='kin')h.hireCost=Math.max(180,h.hireCost-60);
    if(a.kind==='mend')s.security=Math.min(100,s.security+4);
    if(a.kind==='return')g.clans[h.clan].influence=(g.clans[h.clan].influence||0)+6;
  }
  if(a.backed || success && a.kind==='return'){
    const tag=h.name+' · '+s.name+' · ', w=WISHES[a.kind];
    recordDeed(g,tag+w[0]+(success?' · Muradına erdi.':' · Yarım kaldı.'),tag+w[1]+(success?' · Fulfilled.':' · Unfinished.'),g.heroes[h.id]?h.id:g.player.heroId);
    if(a.backed&&success)h.relation=clamp((h.relation||0)+5,-100,100);
  }
}
export function canBackWish(g,h){
  const a=h?.wish, p=g.player, pos=g.parties[p.partyId];
  if(!a || !freeParty(g)||a.done!=null||a.backed||h.prisonerOf||p.gold<80||
     a.kind==='return'||g.day-a.start>=42||!valid(g,h,a))return false;
  // Automatic steps fall on days 1, 4, 7, ... . Do not charge for
  // progress that cannot finish before expiry even under ideal conditions.
  const steps=3-a.progress;
  if(steps>0){
    const earliest=g.day+1+(3-g.day%3)%3+3*(steps-1);
    if(earliest>=a.start+42 || (a.kind==='kin' && Math.floor(earliest/21)!==Math.floor(g.day/21)))return false;
  }
  const s=g.settlements[a.site];
  return Math.hypot(pos.x-s.x,pos.y-s.y)<=50;
}
export function backWish(g,id){
  const row=ambitions(g).find(r=>r.h.id===id);
  if(!row||!canBackWish(g,row.h))return false;
  const {a,s,h}=row,p=g.player;
  p.gold-=80;a.backed=true;a.progress+=2;
  if(a.kind==='bread')s.market.grain=(s.market.grain||0)+4;
  if(a.kind==='mend')s.loyalty=Math.min(100,s.loyalty+1);
  if(a.progress>=5)finish(g,h,s,a,true);
  return true;
}
export function ambitionsDay(g){
  const p=g.player,pos=g.parties[p.partyId];
  if(g.day%3!==1 || p.lastMotiveDay===g.day)return;
  p.lastMotiveDay=g.day;
  for(const r of p.motives||[]){
    const h=actor(g,r),a=h?.wish,s=g.settlements[a?.site];
    if(!a||a.done!=null||!s)continue;
    if(!valid(g,h,a)||g.day-a.start>=42){finish(g,h,s,a,false);continue;}
    if(a.kind==='return'?s.owner===h.clan:a.progress>=5){finish(g,h,s,a,true);continue;}
    if(h.prisonerOf||a.kind==='return'||s.siege||g.day<=a.last)continue;
    a.last=g.day;
    if(a.kind==='mend'){
      const c=g.clans[h.clan];if(c.gold<800)continue;
      c.gold-=18;s.loyalty=Math.min(100,s.loyalty+.35);
    }else if(a.kind==='bread'){
      const from=s.villages.map(id=>g.settlements[id]).find(v=>v?.store?.grain>=2&&!(v.raidedUntil>g.day));
      if(!from)continue;
      from.store.grain-=2;s.market.grain=(s.market.grain||0)+2;
    }else if(a.kind==='hall'){
      if(s.guildHead===h.id||s.prosperity<1400)continue;
      const rivals=s.notables.filter(n=>n.type==='merchant'&&n!==h);
      if(rivals.some(n=>n.power>h.power+80) && !a.backed)continue;
    }
    a.progress++;
    if(a.progress>=5)finish(g,h,s,a,true);
  }
  const towns=g.settlementsNear(pos.x,pos.y,420,['town']).sort((s,t)=>Math.hypot(s.x-pos.x,s.y-pos.y)-Math.hypot(t.x-pos.x,t.y-pos.y)).slice(0,3);
  for(const s of towns){
    const ms=s.notables.filter(n=>n.type==='merchant');
    const i=hash(g.seed,hashStr(s.id),Math.floor(g.day/42))%2;
    offer(g,ms[i],s,'hall');offer(g,ms[1-i],s,'bread');
    offer(g,g.heroes[g.clans[s.owner]?.leader],s,'mend');
    const guests=p.wanderers?.[s.id+':'+Math.floor(g.day/21)]||[];
    for(const id of guests)offer(g,g.heroes[id],s,'kin');
  }
}
