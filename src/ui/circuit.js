import { showOnMap, setOut } from './navigation.js';
import { el } from './ui.js';
import { locale, t } from '../i18n/index.js';
import { circuit, standings, qualified, entered, fanBonus, FINAL_GOLD, FINAL_RENOWN } from '../sim/circuit.js';
import { calendarDay, civilDate, dateParts, historyDay, monthName } from '../sim/calendar.js';
import { disciplineFor } from '../sim/tourney.js';
import { faceOf } from './tournament.js';
import { freeParty, townOpen } from '../sim/annals.js';

const L = (tr,en) => locale().startsWith('en')?en:tr;
const days = n => L(n+' gün',n+(n===1?' day':' days'));
const pts = n => L(n+' puan',n+' pts');

function dateRange(g,stop) {
  const en=locale().startsWith('en'), map=stop.legacy ? historyDay : calendarDay;
  const from=map(g,stop.start), to=map(g,stop.end-1);
  const a=dateParts(from), b=dateParts(to);
  if (from===to) return civilDate(from,en);
  const start=a.year!==b.year ? civilDate(from,en) : a.month!==b.month ? a.dom+' '+monthName(a.month,en) : a.dom;
  return start+'–'+civilDate(to,en);
}

function itinerary(ctx,c) {
  const g = ctx.g, pp = g.parties[g.player.partyId];
  const route = el('section.df-card',{},el('h3',{},L('Meydanlar','Circuit route')));
  const ready = c.stops.slice(0,3).every(stop=>stop.champ);
  c.stops.forEach((stop,i)=>{
    const town = g.settlements[stop.town];
    if (!town) return;
    const row = el('div.df-entry',{},el('small.gold',{},dateRange(g,stop)));
    const details = el('div',{},el('strong',{},town.name,stop.final ? L(' · Büyük final',' · Championship') : ''),
      el('div.df-note',{},t(disciplineFor(town).name)));
    if (stop.champ) {
      details.append(el('div',{},L('Galip · ','Winner · '),stop.champ));
      if (stop.points?.me) details.append(el('strong.pos',{},stop.hero && stop.hero!==g.player.heroId ? (g.heroes[stop.hero]?.name||'—')+' · ' : '',pts(stop.points.me)));
    } else if (stop.final && ready && !qualified(g,c)) {
      details.append(el('span.df-note',{},L('İlk dörde giremedin.', 'You missed the top four.')));
    } else {
      const now = g.day>=stop.start;
      const status = !now ? L('Başlamasına ','Opens in ')+days(stop.start-g.day)
        : entered(g,town) ? L('Katıldın','Entered') : L('Meydan açık · Son '+days(stop.end-g.day),'Arena open · '+days(stop.end-g.day)+' left');
      details.append(el(now?'strong.pos':'span',{},status));
      if (stop.final && ready) details.append(el('div.pos',{},L('Finale kaldın!', 'You qualified!')));
      const actions = el('div.df-row');
      if (ctx.goTo && freeParty(g) && !pp.inSettlement && !pp.besieging)
        actions.append(el('button.sk-btn.small',{onclick:()=>{ setOut(ctx, town); }},L('Yola çık','Ride there')));
      if (ctx.focusMap) actions.append(el('button.sk-btn.small',{onclick:()=>{ showOnMap(ctx, town.x,town.y); }},L('Haritada gör','Show on map')));
      details.append(actions);
      if (!townOpen(g,town))
        details.append(el('small.neg',{},town.siege?L('Kuşatma altında', 'Under siege'):
          town.plague?.quarantine ? L('Karantina altında','Quarantined') : L('Kapılar sana kapalı','Gates closed to you')));
    }
    row.append(details);
    route.append(row);
  });
  return route;
}

function ranks(ctx,c) {
  const g = ctx.g, table = el('section.df-card',{},el('h3',{},L('Puan sırası','Standings')));
  const rows = standings(g,c);
  rows.forEach((r,i)=>{
    const me = r.id==='me';
    const details = el('div',{},el('strong',{class:me?'gold':''},r.name,me?L(' · Sen',' · You'):''),
      el('div.df-note',{},pts(r.points),' · ',L('Katılım ','Starts '),r.starts));
    if (!me) {
      const records = el('details',{},el('summary',{},L('Rekabet ','Rivalry '),r.won+'–'+r.lost));
      const style = r.w.aggr>1 ? L('Atılgan','Bold') : r.w.bal>1 ? L('Ölçülü','Steady') : L('Temkinli','Patient');
      records.append(el('div.df-note',{},style,' · ',L('Güç ','Power '),r.power,' · ',L('Kupa ','Titles '),r.titles));
      for (const m of r.history) records.append(el('div',{},el(m.won?'b.pos':'b.neg',{},m.won?L('Galibiyet','Win'):L('Yenilgi','Loss')),
        ' · ',g.heroes[m.hero]?.name || '—',' · ',g.settlements[m.town]?.name || '—',' · ',dateParts(historyDay(g,m.start)).year));
      details.append(records);
    }
    const face = me ? ctx.heroPortrait?.(g.heroes[g.player.heroId],46) : faceOf(r,46);
    const rank = el('div.df-row',{},el(i<4?'b.gold':'b',{},(i+1)+'.'),face);
    table.append(el('div.df-entry',{style:{alignItems:'center'}},rank,details));
  });
  return table;
}

export function circuitPage(ctx,root,refresh) {
  const c = circuit(ctx.g);
  if (!c.stops.length) {
    root.append(el('p.df-note',{},L('Takvim için bir şehir keşfet.', 'Discover a town to see the circuit.')));
    return;
  }
  root.append(el('div.df-row',{},el('b.gold',{},L('Taraftar ','Fans '),c.fans),
    el('span',{},L('Başlangıç coşkusu +','Starting favour +'),fanBonus(c)),
    el('span',{},L('Kupa ','Titles '),c.titles),
    c.last?el('span.df-note',{},L('Geçen yıl · ','Last year · '),c.last):null),
    el('p.df-note',{},L('Belirtilen günlerde şehrin Er Meydanı’na gir. Kazandığın tur sayısına göre 1, 3, 6, 10 veya 15 puan alırsın. Çekilirsen puan alamazsın. İlk dört kışın şampiyonluk için yarışır.',
      'Enter the town arena on the dates shown. Earn 1, 3, 6, 10 or 15 points by rounds won. Withdrawal scores nothing. The top four compete for the title in winter.')),
    el('small.gold',{},L('Şampiyonluk ikramiyesi · ','Champion’s bonus · '),'+'+FINAL_GOLD+L(' altın · +',' gold · +'),FINAL_RENOWN+L(' şan',' renown')),
    el('div.df-grid',{},itinerary(ctx,c),ranks(ctx,c)));
}
