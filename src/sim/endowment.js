import { bridgeOf } from './bridges.js';
import { addRenown, giveSkillXp } from './player.js';
import { recordDeed, word, workshop, freeParty, townOpen } from './annals.js';
import { ensureFief, foodCap } from './fief.js';

export const FOUNDATIONS={
  water:['Çeşme','Fountain',850,'Refah +1','Prosperity +1'],
  kitchen:['İmaret','Soup kitchen',1350,'Ambar +3','Food stores +3'],
  school:['Medrese','School',2200,'Nüfuz +1','Influence +1'],
  clinic:['Darüşşifa','Hospital',1900,'Şehirdeki yaralılara bakım','Care for wounded at the gate'],
  library:['Kütüphane','Library',1700,'Yakında kâhyalık +85 tecrübe','85 stewardship XP nearby'],
  bridge:['Köprü vakfı','Bridge trust',1400,'Yıkılma riski yarıya iner','Halves washout risk']
};
export function endow(g,kind){
  const s=workshop(g),p=g.player, def=FOUNDATIONS[kind];
  if(!Object.hasOwn(FOUNDATIONS,kind)||!s||s.waqf||p.gold<def[2]||s.plague?.quarantine||
    (kind==='bridge'&&(!bridgeOf(g,s)||s.bridgeOut>g.day))||(p.foundations||[]).length>=6)return false;
  p.gold-=def[2];
  s.waqf={kind,founder:p.heroId,day:g.day,reserve:120,next:g.day+7,services:0};
  (p.foundations||=[]).push(s.id);
  const name=g.heroes[p.heroId].name;
  recordDeed(g,name+' · '+s.name+' · '+def[0]+' vakfedildi.', name+' · '+s.name+' · '+def[1]+' endowed.',p.heroId,'land');
  addRenown(g,4);
  return true;
}
export function fund(g,id,holding){
  if(!g.player.foundations?.includes(id))return false;
  const w=g.settlements[id].waqf;
  if(holding){
    if(!g.player.holdings?.includes(holding)||holding.trust&&holding.trust!==id)return false;
    holding.trust=holding.trust?null:id;
  } else {
    if(g.player.gold<90||w.reserve>510)return false;
    g.player.gold-=90;w.reserve+=90;
  }
  return true;
}
export function endowmentDay(g){
  const p=g.player,q=g.parties[p.partyId];
  for(const id of p.foundations||[]){
    const s=g.settlements[id],w=s?.waqf;
    if(!w||g.day<w.next)continue;
    w.next=g.day+7;
    if(w.reserve<30){
      if(w.open!==false)g.notify(word([s.name+' vakfının kesesi boş.',s.name+' foundation needs funds.']),'info');
      w.open=false;continue;
    }
    w.open=true;w.reserve-=30;w.services++;
    s.loyalty=Math.min(100,(s.loyalty??50)+.4);
    const near=freeParty(g) && !q.besieging && Math.hypot(q.x-s.x,q.y-s.y)<6 &&
      (q.inSettlement===s.id || townOpen(g,s));
    if(w.kind==='kitchen'){ensureFief(s);s.foodStock=Math.min(foodCap(s),s.foodStock+3);}
    if(w.kind==='water')s.prosperity=Math.min(14000,(s.prosperity||0)+1);
    if(w.kind==='school'){
      const c=g.clans[p.clan]; c.influence=(c.influence||0)+1;
    }
    if(w.kind==='library'&&near)giveSkillXp(g,'steward',85);
    if(w.kind==='clinic'){
      for(const list of [s.garrison,near?q.troops:null]){
        const t=list?.find(t=>t.wounded>0);
        if(t)t.wounded-=Math.min(3,t.wounded);
      }
    }
  }
}
