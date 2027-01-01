// A crisis belongs to a realm, not to the player. A bad day by itself is
// not a famine. Observe consecutive shortages, failed workshops and rain
// before acting, even in towns outside the player's simulation radius.
import { clamp, hash, hashStr } from '../core/rng.js';
import { locale } from '../i18n/index.js';
import { foodCap } from './fief.js';
import { freeParty, townOpen, recordDeed } from './annals.js';

const L = (tr,en) => locale().startsWith('en') ? en : tr;
export const CRISES = {
  succession: {name:['Taht kavgası','Disputed succession'], cost:500, item:'influence', units:20,
    aid:['Beyleri barıştır','Mediate between lords'], fund:['Kurultay masrafını üstlen','Convene a council'],
    effect:['Sokaklarda güven ve tahta bağlılık azalır.', 'Order and loyalty to the crown erode.']},
  famine: {name:['Kıtlık','Famine'], cost:360, item:'grain', units:24,
    aid:['Tahıl dağıt','Distribute grain'], fund:['İmaretleri besle','Fund the kitchens'],
    effect:['Halkın bağlılığı ve şehrin refahı düşer.', 'Hunger erodes loyalty and prosperity.']},
  crash: {name:['Çarşı buhranı','Trade collapse'], cost:420, item:'tools', units:3,
    aid:['Ustalara alet ver','Equip the artisans'], fund:['Esnafa sermaye ver','Finance the guilds'],
    effect:['Dükkânlar kapanır, refah düşer, yollar güvensizleşir.', 'Closing stalls reduce prosperity and road security.']},
  migration: {name:['Büyük göç','Mass migration'], cost:300, item:'cloth', units:3,
    aid:['Çadır bezi getir','Bring tent cloth'], fund:['Göçmenlere yurt kur','Build shelters'],
    effect:['Köylerden şehre göç başlar. Ambarlar boşalır, asayiş zorlaşır.', 'Families move to town, straining food stores and public order.']},
  drought: {name:['Kuraklık','Drought'], cost:340, item:'hardwood', units:10,
    aid:['Su arklarını onar','Repair irrigation'], fund:['Kuyu açtır','Dig wells'],
    effect:['Köylerde hane sayısı, şehirde erzak azalır.', 'Farms shrink and town granaries empty.']},
};
export const GAP = 35, REST = 105, DURATION = 15;
const PULSE = 3;
const heading = e => L(...CRISES[e.kind].name);
const townsOf = (g,e) => e.towns.map(id=>g.settlements[id]).filter(s=>s && g.kingdomOfSettlement(s)?.id===e.realm);
const villagesOf = (g,s) => (s.villages || []).map(id=>g.settlements[id]).filter(v=>v && v.kind==='village');
// The warning ledger shows actual consecutive days. A summer drought
// can now last beyond the former 30-day cap.
const day = (old,x) => x ? (old||0)+1 : 0;
const stock = (s,n) => { s.foodStock=clamp((s.foodStock||0)+n,0,foodCap(s)); };
const stat = (s,key,n) => { s[key]=clamp((s[key]??50)+n,0,100); };

function observe(g,s) {
  const a = s.strain ||= {};
  if (a.day===g.day) return;
  if (a.day!==g.day-1) a.hunger=a.dry=a.loss=0;
  a.day=g.day;
  a.hunger=day(a.hunger,s.foodShortFrac>=.5 && s.foodStock<9);
  a.dry=day(a.dry,g.season==='summer' && !['storm','rain'].includes(g.weatherAt(s.x,s.y)));
  const shut = (s.workshops||[]).filter(w=>w.idle || w.lastProfit<0).length;
  a.loss=day(a.loss,shut>=2);
}

// Candidate priority rises with pressure. Equal candidates use a separate
// stable tie-break so neither save/load nor a UI visit consumes world RNG.
function pressures(g,k,towns,head,refugees) {
  const out=[];
  function offer(s,kind,level,source) {
    out.push({town:s,king:k,kind,level,source,order:hash(g.seed,hashStr(s.id),g.day)});
  }
  const previous = g.heroes[k.crownWatch];
  if (previous && head?.alive && previous.id!==head.id && !previous.alive &&
    previous.deathDay>=g.day-3 && (k.clans?.length || 0)>1) {
    const court = towns.find(s=>s.owner===k.ruler) || towns[0];
    if (court && (g.age(head)<18 || court.loyalty<55 || k.wars?.length))
      offer(court,'succession',9,{before:previous.name,after:head.name});
  }
  for (const s of towns) {
    const {hunger,dry,loss} = s.strain;
    const villages= villagesOf(g,s);
    const burned = villages.filter(v=>v.raidedUntil>g.day);
    const fleeing = refugees.get(s.id)||0;
    if (burned.length>=2 || fleeing>=2 || (burned.length && fleeing))
      offer(s,'migration',7,{burned:burned.length,fleeing});
    if (hunger>=4) offer(s,'famine',5+Math.min(1,hunger/10),{days:hunger});
    if (loss>=5) offer(s,'crash',6,{days:loss});
    if (dry>=10 && villages.length && (s.foodStock<foodCap(s)*.6 || villages.some(v=>v.hearth<300)))
      offer(s,'drought',6.5,{days:dry});
  }
  return out;
}

export function crisisReason(e) {
  const a=e.source;
  switch (e.kind) {
    case 'succession': return L(a.before+' öldü. '+a.after+' tahta çıktı, beyler ikiye bölündü.',
      a.before+' died. The accession of '+a.after+' divided the court.');
    case 'migration': return L('Yağmalanan köy sayısı '+a.burned+' · Yoldaki göç kafilesi '+a.fleeing,
      'Raided villages '+a.burned+' · Refugee columns on the road '+a.fleeing);
    case 'drought': return L('Yazın '+a.days+' gündür bir damla yağmur düşmedi.',a.days+' summer days passed without rain.');
    case 'famine': return L(a.days+' gün boyunca erzak ihtiyacının en az yarısı pazarda karşılanamadı.',
      'Markets fell short by at least half for '+a.days+' days.');
    case 'crash': return L(a.days+' gündür en az iki atölye ya zarar ediyor ya da kapalı.',
      'At least two workshops were idle or losing money for '+a.days+' days.');
  }
}

function report(g,e,opening) {
  const s=townsOf(g,e)[0] || g.settlements[e.towns[0]];
  if (!s) return;
  const text=s.name+' · '+heading(e)+(opening?L(' başladı.', ' began.'):L(' sona erdi.', ' ended.'));
  g.chronicle(text);
  if (!g.player) return;
  if (opening) g.notifyFrom(s.x,s.y,text,'war',{type:'settlement',id:s.id},s.owner===g.player.clan);
  else if (e.aid || s.owner===g.player.clan) g.notify(text,'good',{type:'settlement',id:s.id});
}

function start(g,c,towns) {
  const s=c.town, k=c.king;
  const near=towns.filter(t=>t!==s && Math.hypot(t.x-s.x,t.y-s.y)<500)
    .sort((x,y)=>Math.hypot(x.x-s.x,x.y-s.y)-Math.hypot(y.x-s.x,y.y-s.y));
  const e=k.crisis={kind:c.kind,realm:k.id,source:c.source,start:g.day,end:g.day+DURATION,
    next:g.day+PULSE,towns:[s.id,...near.slice(0,2).map(t=>t.id)],pulses:0};
  report(g,e,true);
}

function end(g,k,e) {
  e.ended=g.day;
  k.lastCrisis=e;
  delete k.crisis;
  report(g,e,false);
}

function pulse(g,k,e) {
  const towns=townsOf(g,e);
  if (!k.alive || !towns.length) return end(g,k,e);
  const centre=towns[0];
  if (g.day>e.end || (e.kind==='drought' && !centre.strain.dry)) return end(g,k,e);
  if (g.day<e.next) {
    if (g.day===e.end) end(g,k,e);
    return;
  }
  const eased=e.kind==='famine' ? centre.foodStock>=18 && !centre.strain.hunger
    : e.kind==='crash' && !centre.strain.loss;
  if (eased) return end(g,k,e);
  e.next=g.day+PULSE;
  e.pulses++;
  const ruler=g.clans[k.ruler];
  // A solvent AI court can pay for relief, never from the player purse.
  if (!e.local && e.pulses>=3 && ruler && !ruler.isPlayer && ruler.id!==g.player?.clan && ruler.gold>=2400) {
    ruler.gold-=240;
    e.local=true;
  }
  for (const s of towns) {
    const scale=(s===centre ? 1 : .5)*(e.local ? .5 : 1);
    const prosperity=n=>{s.prosperity=clamp(s.prosperity-n*scale,Math.min(500,s.prosperity),Math.max(14000,s.prosperity));};
    const villages=villagesOf(g,s);
    switch(e.kind) {
      case 'succession': stat(s,'loyalty',-1.5*scale);stat(s,'security',-2*scale);break;
      case 'crash': prosperity(18);stat(s,'security',-scale);break;
      case 'famine': prosperity(10);stat(s,'loyalty',-scale);break;
      case 'migration': {
        const v=villages.find(v=>v.hearth>=84 && v.raidedUntil>g.day);
        if(v) {v.hearth-=4*scale;prosperity(-2);}
        stock(s,-3*scale);stat(s,'security',-scale);
        break;
      }
      case 'drought':
        for(const v of villages) v.hearth-=Math.min(Math.max(0,v.hearth-80),2*scale);
        stock(s,-4*scale);
        break;
    }
  }
  if (g.day>=e.end) end(g,k,e);
}

export function crisesDay(g,sim) {
  const realms=Object.values(g.kingdoms), towns=new Map();
  for(const s of Object.values(g.settlements)) {
    if(s.kind!=='town') continue;
    const k=g.kingdomOfSettlement(s);
    if(!k?.alive) continue;
    observe(g,s);
    if(!towns.has(k.id)) towns.set(k.id,[]);
    towns.get(k.id).push(s);
  }
  for (const k of realms) if (k.crisis) pulse(g,k,k.crisis);
  const waiting=realms.some(k=>k.crisis || (k.lastCrisis && g.day-k.lastCrisis.start<GAP));
  const refugees=new Map(), candidates=[];
  if (!waiting) for(const p of Object.values(g.parties)) if(p.kind==='refugee') refugees.set(p.dest,(refugees.get(p.dest)||0)+1);
  for(const k of realms) {
    if(!k.alive) continue;
    const head=g.heroes[g.clans[k.ruler]?.leader];
    if(!waiting && towns.has(k.id) && (!k.lastCrisis || g.day-k.lastCrisis.start>=REST))
      candidates.push(...pressures(g,k,towns.get(k.id),head,refugees));
    if(head?.alive) k.crownWatch=head.id;
  }
  // Repeated shortages in different towns must not drown out every other
  // kind of emergency. No random event can start without its actual cause.
  const fresh=candidates.filter(c=>!realms.some(k=>k.lastCrisis?.kind===c.kind && g.day-k.lastCrisis.start<2*GAP));
  const chosen=fresh.sort((a,b)=>b.level-a.level || a.order-b.order)[0];
  if(chosen) start(g,chosen,towns.get(chosen.king.id));
}

export function reliefTerms(g,e) {
  if (!e || !g.player || !g.kingdoms[e.realm]?.alive || g.kingdoms[e.realm].crisis!==e || g.day>=e.end) return null;
  const s=townsOf(g,e)[0], p=g.parties[g.player.partyId];
  if (!p || !s || !freeParty(g)) return null;
  const {cost,item,units}=CRISES[e.kind], influence=item==='influence';
  const nearby = Math.hypot(s.x-p.x,s.y-p.y)<=20;
  const have = (influence?g.clans[g.player.clan]?.influence:g.player.inventory.goods[item]) || 0;
  return {s,nearby,have,canDeliver:nearby && townOpen(g,s) && have>=units,canFund:g.player.gold>=cost};
}

export function intervene(g,e,method) {
  const terms=reliefTerms(g,e);
  if(!terms) return false;
  const rule=CRISES[e.kind], k=g.kingdoms[e.realm];
  if(method==='fund' && terms.canFund) g.player.gold-=rule.cost;
  else if(method==='deliver' && terms.canDeliver) {
    if(rule.item==='influence') g.clans[g.player.clan].influence-=rule.units;
    else g.player.inventory.goods[rule.item]-=rule.units;
  } else return false;
  e.aid=method;
  const s=terms.s;
  for(const town of townsOf(g,e)) {
    const n=town===s?1:.5;
    if(e.kind==='succession') {stat(town,'security',5*n);stat(town,'loyalty',4*n);}
    if(e.kind==='famine') stock(town,18*n);
    if(e.kind==='migration') {stock(town,8*n);stat(town,'security',4*n);}
    if(e.kind==='crash') town.prosperity=Math.max(town.prosperity,Math.min(14000,town.prosperity+40*n));
    if(e.kind==='drought') for(const v of villagesOf(g,town)) v.hearth=Math.max(v.hearth,Math.min(900,v.hearth+5*n));
  }
  const head=g.heroes[g.clans[s.owner]?.leader];
  if(head?.alive && head.clan!==g.player.clan) statRelation(head,method==='deliver'?5:3);
  end(g,k,e);
  recordDeed(g,s.name+' · '+rule.name[0]+' günlerinde halkın yardımına koştun.',
    s.name+' · You brought relief during the crisis ('+rule.name[1]+').',g.player.heroId,'land');
  return true;
}

function statRelation(h,n) { h.relation=clamp((h.relation||0)+n,-100,100); }
