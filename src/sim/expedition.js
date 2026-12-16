import { recordDeed, word, freeParty } from './annals.js';
import { addRenown } from './player.js';
import { foodCap, ensureFief, queueBuilding, rush, rushCost } from './fief.js';

const distance = (s,p)=>Math.hypot(s.x-p.x,s.y-p.y);
const realm = (g,s)=>s && g.kingdomOfSettlement(s)?.id;
const seat = (g,k)=>k.clans.flatMap(id=>g.clans[id]?.fiefs||[]).map(id=>g.settlements[id])
  .filter(s=>s && s.kind!=='village' && realm(g,s)===k.id);

// One public objective per front. No global party or terrain scan.
export function musterCampaign(g) {
  const k=g.kingdoms[g.playerKingdomId()];
  if (!k?.alive || !k.wars.length) return;
  const home=seat(g,k).sort((a,b)=>distance(a,g.parties[g.player.partyId])-distance(b,g.parties[g.player.partyId]));
  if (!home.length) return;
  const targets=k.wars.map(id=>g.kingdoms[id]).filter(o=>o?.alive).flatMap(o=>seat(g,o));
  const aim=targets.sort((a,b)=>distance(a,home[0])-distance(b,home[0]))[0];
  if (!aim) return;
  const base=home.sort((a,b)=>distance(a,aim)-distance(b,aim))[0];
  return { realm:k.id, enemy:realm(g,aim), target:aim.id, base:base.id, start:g.day, end:g.day+21,
    supplies:0, aid:0, victories:0, envoy:false, joined:false, saved:false };
}
export const merit = a=>a.supplies+2*a.aid+2*a.victories+(a.envoy?2:0)+(a.saved?3:0)+(a.taken?4:0);
function current(g,a) {
  return a && g.playerKingdomId()===a.realm && g.kingdoms[a.realm]?.wars.includes(a.enemy) &&
    realm(g,g.settlements[a.target])===a.enemy && realm(g,g.settlements[a.base])===a.realm && g.day<a.end;
}
export function expeditionDay(g){
  const p=g.player,a=p.expedition;
  if(!a){
    if(g.day<(p.nextExpedition||0))return;
    p.expedition=musterCampaign(g);
    if(p.expedition){
      const s=g.settlements[p.expedition.target];
      g.notify(word([s.name+' seferine çağrı var. Defterden katılabilirsin.', 'The realm calls for a campaign at '+s.name+'. Join in the ledger.']),'info',{type:'settlement',id:s.id});
    }
    return;
  }
  const base=g.settlements[a.base], target=g.settlements[a.target];
  // Relief and the end of the campaign can arrive in the same daily tick.
  if(a.danger && a.aid && base && !base.siege && realm(g,base)===a.realm)a.saved=true;
  if(current(g,a)){
    if(base.siege)a.danger=true;
    return;
  }
  const success=realm(g,target)===a.realm && realm(g,base)===a.realm;
  const loyal=g.playerKingdomId()===a.realm;
  const points=loyal && a.joined ? merit(a) : 0;
  const influence=points?Math.min(22,Math.floor(points*(success?1.5:.7))):0;
  delete p.expedition;
  p.nextExpedition=g.day+7;
  if(a.joined){
    const c=g.clans[p.clan];
    c.influence=(c.influence||0)+influence;
    if(points)addRenown(g,Math.min(12,points));
    const name=target?.name||'—';
    const row=recordDeed(g,name+' seferi '+(success?'zaferle bitti':'sona erdi')+'. Katkı '+points+' · Nüfuz +'+influence,
      name+' campaign '+(success?'won':'ended')+'. Merit '+points+' · Influence +'+influence,p.heroId,'campaign');
    p.lastExpedition={...a,points,influence,success};
    g.notify(word([row.tr,row.en]),success?'good':'info');
  }
}
export function campaignWin(g,q){
  const a=g.player.expedition;
  if(!a?.joined || !current(g,a) || q.kingdom!==a.enemy || q.kind!=='lord')return;
  if([a.base,a.target].some(id=>distance(g.settlements[id],q)<125))a.victories=Math.min(3,a.victories+1);
}
export function support(g,action){
  const p=g.player,a=p.expedition;
  if(!current(g,a)||!freeParty(g))return false;
  if(action==='join' && !a.joined){a.joined=true;return true;}
  if(!a.joined)return false;
  const s=g.settlements[a.base], near=distance(s,g.parties[p.partyId])<6;
  if(action==='supply' && near && !s.siege && a.supplies<3 && (p.inventory.goods.grain||0)>=8){
    ensureFief(s);
    if(s.foodStock>foodCap(s)-8)return false;
    p.inventory.goods.grain-=8;s.foodStock+=8;a.supplies++;
  } else if(action==='aid' && near && s.siege && a.aid<2 && p.gold>=130 && a.aidDay!==g.day){
    p.gold-=130;a.aid++;a.danger=true;a.aidDay=g.day;
    s.loyalty=Math.min(100,(s.loyalty??50)+3);
    s.militia=(s.militia||0)+4;
  } else if(action==='envoy' && !a.envoy && p.gold>=250 && (g.heroes[p.heroId].skills.charm||0)>=30){
    const k=g.kingdoms[a.realm];
    if(!(k.exhaustion[a.enemy]>=2))return false;
    p.gold-=250;a.envoy=true;k.exhaustion[a.enemy]-=2;
  } else return false;
  return true;
}

export const POSTS={
  vizier:['Vezir','Vizier','festival','forum'],
  steward:['Kâhya','Steward','repair','granary'],
  purse:['Hazinedar','Treasurer','housing','market'],
  captain:['Kale kumandanı','Castellan','drills','militia']
};
export const LIMITS=[0,150,450,900];
export const holdings=g=>g.clans[g.player.clan].fiefs.map(id=>g.settlements[id]).filter(s=>s?.owner===g.player.clan && s.kind!=='village');
export function agents(g){
  const p=g.player;
  return g.clans[p.clan].members.map(id=>g.heroes[id]).filter(h=>h?.alive && !h.isPlayer && !h.prisonerOf &&
    !h.caravan && !h.mission && h.id!==p.heroId && h.clan===p.clan && g.age(h)>=16 &&
    (!h.party || h.party===p.partyId) && !Object.values(p.roles||{}).includes(h.id));
}
export function appoint(g,site,post,who,limit){
  const s=holdings(g).find(s=>s.id===site);
  if(!s || !Object.hasOwn(POSTS,post) || !LIMITS.includes(limit))return false;
  if(!who){delete s.writ;return true;}
  if(!agents(g).some(h=>h.id===who && (!h.governorOf||h.governorOf===site)) ||
    holdings(g).some(o=>o!==s && o.writ?.who===who && o.writ.owner===s.owner)) return false;
  s.writ={owner:s.owner,post,who,limit,log:[],next:Math.max(g.day+1,(s.lastReview??-7)+7)};
  return true;
}
export function writsDay(g){
  const sites=holdings(g).filter(s=>s.writ);
  if(!sites.length)return;
  const list=agents(g);
  for(const s of sites){
    const w=s.writ;
    const h=list.find(x=>x.id===w.who && (!x.governorOf||x.governorOf===s.id));
    if(!h || w.owner!==s.owner){ delete s.writ;continue; }
    if(g.day<w.next || s.siege)continue;
    ensureFief(s);
    s.lastReview=g.day;w.next=g.day+7;
    const [,,routine,building]=POSTS[w.post];
    const unrest=s.loyalty<35;
    s.daily=unrest?'festival':s.kind==='castle' && routine==='housing'?'drills':routine;
    s.tax=s.loyalty<45?'low':w.post==='purse'&&s.loyalty>75?'high':'normal';
    // A new project would immediately suppress the emergency festival.
    // Keep any projects already chosen by the player.
    if(!unrest && !s.build.queue.length)queueBuilding(s,s.kind==='castle' && ['forum','market'].includes(building)?'kilns':building);
    const cost=rushCost(s);
    let spent=0;
    if(cost>0 && cost<=w.limit && cost<=g.player.gold-500)spent=rush(g,s)||0;
    w.log.unshift({day:g.day,spent,tax:s.tax,routine:s.daily});w.log.length=Math.min(4,w.log.length);
    if(s.loyalty<25)g.notify(word([s.name+' · Vekilin halkın kaygılarını bildiriyor.',s.name+' · Your deputy warns of unrest.']),'war',{type:'settlement',id:s.id});
  }
}
