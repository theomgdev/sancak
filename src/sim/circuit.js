// The circuit is a travelling field, not a second calendar. Each leg uses
// the host's existing tournament dates, discipline, bookmaker and prizes.
import { RNG, hash, clamp } from '../core/rng.js';
import { locale } from '../i18n/index.js';
import { makeName, CULTURES } from '../data/cultures.js';
import { DAYS_PER_YEAR, SEASON_START, calendarDay } from './calendar.js';
import { createTourney, advance, meOf, playerPair, playerIn, PERIOD_DAYS, tourneyPeriod } from './tourney.js';
import { recordDeed } from './annals.js';

const L = (tr,en) => locale().startsWith('en') ? en : tr;
export const FINAL_GOLD = 450;
export const FINAL_RENOWN = 10;
export const fanBonus = c => Math.min(8,Math.floor(c.fans/15));
const yearOf = g => Math.floor(calendarDay(g) / DAYS_PER_YEAR);
const score = wins => [1,3,6,10,15][wins];

function competitors(g) {
  const rng = new RNG(hash(g.seed,48701));
  return rng.shuffle(Object.keys(CULTURES)).map((culture,i)=>{
    const female = rng.chance(.22), tier = 2 + i%3;
    const w = {aggr:1,bal:1,cau:1};
    w[rng.pick(Object.keys(w))] = 2.4;
    return { id:'rival'+i, name:makeName(rng,culture,female), culture, female,
      look:rng.int(1,1e6), color:CULTURES[culture].colors[0],
      power:38+tier*21+rng.int(-6,7), tier, w, guile:rng.float(.03,.13),
      won:0,lost:0,history:[],titles:0 };
  });
}

// Ages and the circuit count March-to-February years. Ordinary town events
// still follow the uninterrupted 21-day clock, even after a calendar upgrade.
function opening(g,year,season,town) {
  const first=year*DAYS_PER_YEAR+SEASON_START[season]-(g.calendarOffset || 0);
  const phase=town.tournamentDay || 0;
  return Math.ceil((first+phase)/PERIOD_DAYS)*PERIOD_DAYS-phase;
}

function itinerary(g,year) {
  const pp = g.parties[g.player.partyId];
  const dist = s => Math.hypot(s.x-pp.x,s.y-pp.y);
  const towns = Object.values(g.settlements).filter(s=>s.kind==='town')
    .sort((a,b)=>dist(a)-dist(b)).slice(0,8);
  if (!towns.length) return [];
  // Prefer four different nearby towns, with enough time to reach each one.
  const rng = new RNG(hash(g.seed,year,8250));
  const pool = rng.shuffle(towns);
  return Array.from({length:4},(_,i)=>{
    const s=pool[i%pool.length];
    const start=opening(g,year,i,s);
    return {town:s.id,start,end:start+4,final:i===3};
  });
}

// An 84-day save carries its actual opponents, venues, played results and
// active registration window. Only move the future legs. A route already
// generated after migration can have synthetic past dates before cutover;
// those are civil dates and must not be expanded a second time.
function upgradeRoute(g,c) {
  if (c.yearDays || !Number.isInteger(g.calendarCutover)) return;
  c.yearDays=DAYS_PER_YEAR;
  const oldRoute=c.stops.length===4 &&
    c.stops.every((s,i)=>Math.floor(s.start/PERIOD_DAYS)===c.year*4+i);
  if (!oldRoute) return;
  c.stops.forEach((stop,i)=>{
    if (stop.end<=g.calendarCutover) stop.legacy=true;
    const town=g.settlements[stop.town];
    if (!town || stop.start<=g.calendarCutover || stop.champ || stop.announced) return;
    stop.start=Math.max(stop.start,opening(g,c.year,i,town));
    stop.end=stop.start+4;
  });
}

export function standings(g,c=g.player.circuit) {
  const rows = [{id:'me',name:g.heroes[g.player.heroId].name},...c.rivals];
  return rows.map(h=>{
    const results = c.stops.filter(s=>!s.final && s.points?.[h.id] &&
      (h.id!=='me' || !s.hero || s.hero===g.player.heroId));
    return { ...h, points:results.reduce((sum,s)=>sum+s.points[h.id],0), starts:results.length };
  }).sort((a,b)=>b.points-a.points || b.starts-a.starts || a.id.localeCompare(b.id,'en'));
}
export function qualified(g,c=g.player.circuit) {
  return standings(g,c).slice(0,4).some(r=>r.id==='me' && r.points>0);
}

function field(g,c,stop,T,attending) {
  const rng = new RNG(hash(g.seed,stop.start,7381));
  const me = meOf(T);
  const guest = T.entrants.find(e=>!e.hero);
  const fighters = c.rivals.map(r=>({...r,rival:true}));
  if (stop.final) {
    const seeds = standings(g,c).filter(r=>r.id!=='me' || attending)
      .map(r=>r.id==='me'?me:fighters.find(f=>f.id===r.id));
    T.entrants = [seeds[0],seeds[3],seeds[1],seeds[2]];
    T.lords = [];
    T.prizeGold += FINAL_GOLD;
    T.final = true;
  } else {
    // A different familiar face greets you each season, with local lords
    // and the other six regulars sharing the remaining places.
    const first = fighters.splice((c.year*3+c.stops.indexOf(stop))%fighters.length,1)[0];
    const locals = T.entrants.filter(e=>!e.isMe && (attending || e!==guest))
      .sort((a,b)=>Number(!!b.hero)-Number(!!a.hero)).slice(0,8);
    T.entrants = [attending?me:guest,first,...rng.shuffle([...fighters,...locals])];
  }
  T.favour = clamp(T.favour+fanBonus(c),0,68);
  T.rounds = [T.entrants.map(e=>e.id)];
  T.alive = T.entrants.slice();
  T.stop = stop;
  return T;
}

// Record only bouts actually played. The other pairs count towards league
// points but never towards a player's personal record against a rival.
export function circuitBout(g,T,opp,won) {
  if (!T.stop || !opp?.rival || T.stop.champ || !g.player.circuit?.stops.includes(T.stop) ||
      !playerPair(T)?.includes(opp) || meOf(T)?.hero?.id!==g.player.heroId) return;
  const r = g.player.circuit.rivals.find(r=>r.id===opp.id);
  if (!r || r.history[0]?.start===T.stop.start) return;
  r[won?'won':'lost']++;
  r.history.unshift({start:T.stop.start,town:T.s.id,hero:g.player.heroId,won});
  r.history.length = Math.min(5,r.history.length);
}

// Leaving the stands still settles all remaining bouts. A fighter who walks
// out does not get to win a title or earn the crowd's loyalty off-screen.
export function settleCircuit(g,T,withdraw=false) {
  const stop = T.stop, c = g.player.circuit;
  if (!stop || stop.champ || !c?.stops.includes(stop)) return false;
  if ((!T.done && !withdraw) || (meOf(T) && meOf(T).hero?.id!==g.player.heroId)) return false;
  const walked = withdraw && playerIn(T) && !T.done;
  if (walked) advance(T,[playerPair(T).find(e=>!e.isMe)]);
  while (!T.done) advance(T);
  const champ = T.champion;
  stop.champ = champ.name;
  stop.winner = champ.id;
  const wins = id => T.rounds.slice(1).filter(ids=>ids.includes(id)).length;
  if (!stop.final) {
    stop.points = {};
    for (const e of T.entrants) {
      if (e.rival || (e.isMe && !walked)) stop.points[e.id] = score(wins(e.id));
    }
  }
  if (meOf(T) && !walked) {
    stop.hero = g.player.heroId;
    const before = c.fans;
    c.fans = clamp(c.fans + wins('me')*5 + Math.round((T.favour-45)/6) + (champ.isMe?10:0),0,250);
    stop.support = c.fans-before;
  }
  if (stop.final) {
    if (champ.isMe) c.titles++;
    else c.rivals.find(r=>r.id===champ.id).titles++;
    const tr = T.s.name+' meydanında yılın başpehlivanı '+champ.name+' oldu.';
    const en = champ.name+' took the annual circuit title at '+T.s.name+'.';
    recordDeed(g,tr,en,champ.isMe?g.player.heroId:null,'circuit');
    g.notify(L(tr,en),champ.isMe?'good':'info',{type:'settlement',id:stop.town});
  }
  return true;
}

function missed(g,c) {
  for (const stop of c.stops) {
    if (stop.champ || stop.end>g.day) continue;
    const town = g.settlements[stop.town];
    if (!town) continue;
    const at = Object.create(g);
    at.day = stop.start;
    const T = createTourney(at,town,{luck:hash(g.seed,stop.start)});
    settleCircuit(g,field(g,c,stop,T,false),true);
  }
}

// Activate on first visit to the ledger or arena. Uninterested players get
// no extra daily work and no unsolicited tournament notifications.
export function circuit(g) {
  let c = g.player.circuit;
  const year = yearOf(g);
  if (c) {
    upgradeRoute(g,c);
    // Old saves may have an overlapping qualifier. Resolve it first.
    const [,,autumn,final]=c.stops;
    if (final && autumn && autumn.end>final.start) autumn.end=final.start;
    missed(g,c);
  }
  if (!c || c.year !== year || !c.stops.length) {
    const stops = itinerary(g,year);
    c = g.player.circuit = {year,yearDays:DAYS_PER_YEAR,stops,rivals:c?.rivals || competitors(g),
      fans:c?.year===year ? c.fans : Math.floor((c?.fans || 0)*.8),titles:c?.titles || 0,
      last:c?.year===year ? c.last : (c?.stops[3]?.champ || null)};
    missed(g,c);
  }
  return c;
}

export function circuitDay(g,sim) {
  if (!g.player?.circuit) return;
  const c = circuit(g);
  for (const stop of c.stops) {
    if (stop.start !== g.day || stop.announced || stop.champ || !g.settlements[stop.town]) continue;
    stop.announced = true;
    if (stop.final && !qualified(g,c)) continue;
    const town = g.settlements[stop.town];
    g.notify(town.name+' · '+(stop.final?L('Yılın finali başladı!', 'The championship opens!'):L('Turnuva başladı!', 'Circuit tournament opens!')),
      'info',{type:'settlement',id:town.id});
  }
}

export function circuitTourney(g,s,T) {
  const c = circuit(g);
  const stop = c.stops.find(a=>a.town===s.id && a.start<=g.day && g.day<a.end);
  if (!stop || stop.champ || (stop.final && !qualified(g,c))) return T;
  return field(g,c,stop,T,true);
}

// "Last tournament" alone lets you farm the same purse by riding A → B → A.
export function entered(g,s) {
  const key = s.id+':'+tourneyPeriod(g,s);
  return g.player.lastTournament===key || (g.player.arenaEntries?.[key] ?? -1)>g.day;
}
export function register(g,T) {
  if (T.period!==tourneyPeriod(g,T.s) || entered(g,T.s) || meOf(T)?.hero?.id!==g.player.heroId) return false;
  if (T.stop && (!g.player.circuit?.stops.includes(T.stop) || T.stop.champ ||
      g.day<T.stop.start || g.day>=T.stop.end)) return false;
  const entries = g.player.arenaEntries ||= {};
  for (const [key,end] of Object.entries(entries)) if (end<=g.day) delete entries[key];
  const key = g.player.lastTournament = T.s.id+':'+T.period;
  entries[key] = (T.period+1)*PERIOD_DAYS - (T.s.tournamentDay || 0);
  return true;
}
