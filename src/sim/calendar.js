// Campaigns open on 1 March. Years for ages and the spring-to-winter
// circuit stay a fixed 365 days. The civil date rolls over on 1 January.
export const START_YEAR = 1084, DAYS_PER_YEAR = 365;
export const SEASON_START = [0, 92, 184, 275, 365];
const MONTH_START = [0,31,61,92,122,153,184,214,245,275,306,337,365];
const MONTH_TR = 'Mart Nisan Mayıs Haziran Temmuz Ağustos Eylül Ekim Kasım Aralık Ocak Şubat'.split(' ');
const MONTH_EN = 'March April May June July August September October November December January February'.split(' ');
const mod = (x,n) => ((x%n)+n)%n;
export const calendarDay = (g,day=g.day) => day+(g.calendarOffset || 0);
export const seasonOf = d => {
  const n=mod(d,DAYS_PER_YEAR);
  return n<92 ? 0 : n<184 ? 1 : n<275 ? 2 : 3;
};
export function dateParts(day) {
  const d=Math.floor(day || 0), n=mod(d,DAYS_PER_YEAR), season=seasonOf(d);
  let month=season*3;
  while (n>=MONTH_START[month+1]) month++;
  return { season, year:START_YEAR+Math.floor(d/DAYS_PER_YEAR)+(month>=10?1:0),
    dos:n-SEASON_START[season]+1, month, dom:n-MONTH_START[month]+1 };
}
export function monthName(month,en=false) { return (en ? MONTH_EN : MONTH_TR)[month]; }
export function civilDate(d,en=false) {
  const {year,month,dom}=dateParts(d);
  return en ? `${dom} ${MONTH_EN[month]} ${year}` : `${dom} ${MONTH_TR[month]} ${year}`;
}
// Clamp a missing day to the last day of the target month, including February.
export function addMonths(g,day,count) {
  const d=calendarDay(g,day), {month,dom}=dateParts(d);
  const i=mod(month+count,12);
  return day-mod(d,DAYS_PER_YEAR)+Math.floor((month+count)/12)*DAYS_PER_YEAR
    +Math.min(MONTH_START[i]+dom-1,MONTH_START[i+1]-1);
}

// Keep daily and hourly deadlines, market weekdays, RNG and elapsed play
// intact. Convert only the calendar axis, never advance the simulation.
function legacyDate(day) {
  const year=Math.floor(day/84), n=mod(day,84), i=Math.floor(n/21);
  return year*DAYS_PER_YEAR+SEASON_START[i]+Math.floor((n%21)*(SEASON_START[i+1]-SEASON_START[i])/21);
}
export const historyDay = (g,d) => d<g.calendarCutover ? legacyDate(d) : calendarDay(g,d);
export function migrateCalendar(g) {
  g.calendarCutover=g.day;
  g.calendarOffset=legacyDate(g.day)-g.day;
  const convert = day => legacyDate(day)-g.calendarOffset;
  for (const h of Object.values(g.heroes)) {
    if (Number.isFinite(h.birthDay)) h.birthDay=convert(h.birthDay);
    if (Number.isFinite(h.deathDay)) h.deathDay=convert(h.deathDay);
    // Keep the promised term and news timing for already pregnant households.
    if (h.pregnantUntil>=g.day) h.shortTerm=true;
  }
  for (const k of Object.values(g.kingdoms)) if (Number.isFinite(k.founded)) k.founded=convert(k.founded);
}

// Some painters and soundscapes use a fixed 06–18 art clock. Anchor
// it to real sunrise, solar noon and sunset without changing elapsed time.
export function solarHour(hour, daylight) {
  // Avoid adding 24 to an already valid fraction. The rounding can put
  // an exact sunrise back on the night side of the horizon.
  const h = !Number.isFinite(hour) ? 12 : hour >= 0 && hour < 24 ? hour : mod(hour,24);
  const {rise, set} = daylight || {};
  if (!(rise > 0 && set > rise && set < 24)) return h;
  if (h < rise) return 6 * h / rise;
  if (h < set) return 6 + 12 * (h - rise) / (set - rise);
  return 18 + 6 * (h - set) / (24 - set);
}

// One immutable light profile per day, shared across renderers and campaigns.
// The longest day is 21 June. Temperatures (and the snow line) lag the sun.
const light = [];
export function daylightAt(d) {
  const n=mod(Math.floor(d),DAYS_PER_YEAR);
  if (light[n]) return light[n];
  const summer=Math.cos((n-112)*2*Math.PI/DAYS_PER_YEAR);
  const noon=12.475+.275*summer, half=6.175+1.575*summer;
  const season=seasonOf(n), weights=[0,0,0,0];
  // Ease the land palette through a four-week window around each change.
  const before=n-SEASON_START[season], after=SEASON_START[season+1]-n;
  const u=Math.max(0,1-Math.min(before,after)/14);
  const blend=.5*u*u*(3-2*u);
  weights[season]=1-blend;
  weights[(season+(before<after?3:1))%4]=blend;
  return light[n]=Object.freeze({day:n,rise:noon-half,set:noon+half,elevation:.85+.30*summer,
    weights:Object.freeze(weights),snowLine:42.5+12.5*Math.cos((n-143)*2*Math.PI/DAYS_PER_YEAR)});
}
