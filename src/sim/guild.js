import { GOODS, WORKSHOP_INDEX } from '../data/goods.js';
import { hash, hashStr } from '../core/rng.js';
import { addRenown, giveSkillXp } from './player.js';
import { recordDeed, workshop, word } from './annals.js';

export const crafts=['wool_weaver','tannery','wood_workshop','glassworks','parchment_maker','silversmith'];
export const grades=[['Çırak','Apprentice'],['Kalfa','Journeyman'],['Usta','Master']];
const nearGuild=(g,a)=>a && workshop(g)?.id===a.site && !g.settlements[a.site].plague?.quarantine;
export function enterGuild(g,craft){
  const p=g.player,s=workshop(g);
  if(p.guild||!s||s.plague?.quarantine||p.gold<75||!crafts.includes(craft))return false;
  p.gold-=75;
  p.guild={site:s.id,craft,grade:0,pieces:0,favours:0,next:g.day,ballot:g.day+14};
  return true;
}
export function commissionInfo(g){
  const a=g.player.guild;
  if(!a)return;
  const s=g.settlements[a.site], def=WORKSHOP_INDEX[a.craft], out=def.outputs[0];
  const qty=a.grade+1, ask=def.inputs.map(i=>({...i,n:i.n*qty}));
  const rate=GOODS[out.good].basePrice;
  const pay=Math.round(ask.reduce((n,i)=>n+GOODS[i.good].basePrice*i.n,0)*.85 + 12*qty +
    ((s.market[out.good]??0)<6 ? Math.min(30,rate*.15):0));
  const ok=nearGuild(g,a)&&g.day>=a.next&&ask.every(i=>(g.player.inventory.goods[i.good]||0)>=i.n);
  return {s,qty,out,ask,ok,pay};
}
export function deliver(g,gift=false){
  const job=commissionInfo(g);
  if(!job?.ok)return false;
  const {s,qty,out,ask,pay}=job,p=g.player,a=p.guild;
  for(const i of ask)p.inventory.goods[i.good]-=i.n;
  s.market[out.good]=(s.market[out.good]||0)+qty*out.n;
  if(!gift)p.gold+=pay;
  else s.loyalty=Math.min(100,(s.loyalty??50)+.6);
  a.favours=Math.min(12,a.favours+(gift?3:1));
  a.next=g.day+2;a.pieces++;
  if(a.pieces===3)a.grade=1;
  giveSkillXp(g,'trade',25*qty);
  return true;
}
// The master submits a second trade's sample. The correct material varies with the town and attempt.
export function exam(g){
  const a=g.player.guild;
  if(!a||a.grade!==1||a.pieces<6)return;
  const code=hash(g.seed,hashStr(a.site),a.attempt||0);
  const others=crafts.filter(id=>id!==a.craft);
  const sample=WORKSHOP_INDEX[others[code%others.length]];
  const answer=sample.inputs[0].good;
  // Tanners and parchment makers both use hides. Draw distinct distractors,
  // excluding all valid inputs to the sample, even secondary materials.
  const options=[...new Set(crafts.map(id=>WORKSHOP_INDEX[id].inputs[0].good))]
    .filter(x=>!sample.inputs.some(i=>i.good===x));
  const choices=[options.splice(code%options.length,1)[0]];
  choices.push(options[(code>>>4)%options.length]);
  choices.splice((code>>>8)%3,0,answer);
  return {choices,answer,product:sample.outputs[0].good};
}
export function prove(g,id){
  const a=g.player.guild, trial=exam(g);
  if(!trial || !nearGuild(g,a) || a.next>g.day || !trial.choices.includes(id))return false;
  a.next=g.day+2;a.attempt=(a.attempt||0)+1;
  if(id!==trial.answer)return false;
  a.grade=2;
  const s=g.settlements[a.site];
  recordDeed(g,s.name+' loncasında ustalık kuşağı bağlandı.', 'Invested as a master in the guild of '+s.name+'.');
  addRenown(g,6);
  return true;
}
export function ballot(g){
  const a=g.player.guild;
  if(!a)return;
  const s=g.settlements[a.site],cycle=Math.floor(g.day/21);
  const other=8+hash(g.seed,hashStr(a.site),cycle)%4;
  const support=a.favours+Number(s.loyalty>=60)+Number(s.workshops?.some(w=>w.type===a.craft&&w.owner==='player'));
  return {other,support,opponent:s.notables?.[0]?.name||word(['Esnaf kethüdası','Elders']),ready:nearGuild(g,a)&&a.grade===2&&g.day>=a.ballot};
}
export function stand(g){
  const vote=ballot(g);
  if(!vote?.ready)return false;
  const a=g.player.guild, s=g.settlements[a.site];
  const won=vote.support>vote.other;
  a.ballot=g.day+(won?42:7);
  a.last={...vote,won};
  if(!won){a.favours=Math.max(0,a.favours-1);return true;}
  a.chairUntil=g.day+42;a.favours=0;
  const c=g.clans[g.player.clan];
  c.influence=(c.influence||0)+10;
  recordDeed(g,s.name+' esnafı seni lonca başına seçti.', 'The guild of '+s.name+' elected you to its chair.');
  return true;
}
export function guildRate(g,s){
  const a=g.player?.guild;
  return a && s.id===a.site && a.grade===2 ? (a.chairUntil>g.day ? .68 : .86) : 1;
}
