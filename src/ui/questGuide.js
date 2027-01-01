// A field guide that reads the same company, map and purse as the HUD.
// It never grants a quest, moves the party or awards progress on its own.
import { LANG } from '../i18n/index.js';
import { playerParty, foodDays, foodDaysText, wageBreakdown } from '../sim/player.js';
import { cargoWeight, carryCapacity } from '../sim/load.js';
import { el, fmt } from './ui.js';
import { openMarket } from './questRoutes.js';
import { mapBlock, showOnMap, setOut } from './navigation.js';

const L = (tr,en) => LANG === 'en' ? en : tr;
const button = (label,onclick) => el('button.sk-btn', { onclick }, label);
const section = (title, line, ...actions) => el('div.sk-card.sk-qcard', {},
  el('b.sk-qcard__head', {}, title), el('p', {}, line), actions);

function localWork(ctx, offersWork) {
  const { g, sim } = ctx, p = playerParty(g);
  const dist = s => Math.hypot(s.x-p.x,s.y-p.y);
  const near = ctx.inTown?.s ? [ctx.inTown.s] : g.settlementsNear(p.x,p.y,300,['village','town'])
    .sort((a,b) => dist(a) - dist(b)).slice(0,6);
  for (const s of near) {
    if (!openMarket(g,s)) continue;
    const who = s.notables?.find(offersWork);
    if (!who) continue;
    if (p.inSettlement === s.id || sim.pf.find(p.x,p.y,s.x,s.y,4500,true).length) return { s, who };
  }
  return null;
}

export function fieldGuide(ctx, offersWork) {
  const { g } = ctx;
  const wrap = el('div.sk-qlist');
  const active = g.player.quests.filter(q => q.status === 'active').length;
  const blocked = mapBlock(ctx,true);
  const work = active || (blocked && !ctx.inTown) ? null : localWork(ctx, offersWork);
  if (work) {
    const { s, who } = work;
    const board = s.kind === 'village' ? L('Muhtarın kapısı', "Headman's door") : L('İlan tahtası', 'Notice board');
    wrap.append(section(L(`İş arıyorsan · ${s.name}`,`Looking for work · ${s.name}`),
      L(`“${board}” üzerinden ${who.name} ile görüş. İlanlar haftalık değişir. Teklifi sonradan düşünmek istersen reddetmeden kapat.`,
        `Find ${who.name} at “${board}”. Offers change weekly. Close the offer without refusing if you want time to think.`),
      !blocked && button(L('Haritada göster','Show on map'), () => showOnMap(ctx,s.x,s.y)),
      !blocked && button(L('Oraya git','Go there'), () => setOut(ctx,s))));
  } else if (active) {
    wrap.append(section(L('Verdiğin sözler','Keeping your word'),
      L('Etkin sekmesinde hedefe bak. Eksik malın varsa pazar önerisini kontrol et. Teslim için son günün gece yarısına kadar vaktin var.',
        'Check your target under Active. If you lack goods, look for a market suggestion. You have until midnight at the end of the last day.')));
  }
  wrap.append(section(L('Yola çıkarken','On the road'),
    blocked || L('Haritada bir yer seç. Yol çizilince bölüğün ilerler. Durup düşünmek için saati durdur. Olduğun yerde zaman geçirmek için Bekle seçeneğini kullan.',
      'Pick a place on the map to plot a route and start moving. Pause the clock to plan. Use Wait to pass time where you stand.')));
  const days = foodDays(g), wages = -wageBreakdown(g).reduce((sum, [,n]) => sum+n,0);
  const provisions = g.player.enlisted ? L('Hizmette iaşe beyden. Gösterilen erzak, ayrılışından sonraki yolculuk içindir.', 'Your lord provides meals during service. Food days show your own reserves after leave.') : days < 3 ? L('İlk pazarda erzak al.', 'Buy food at the next market.')
    : L('Yeni asker alırken her gün yiyecek ve ulufe gerektiğini unutma.', 'New recruits need food and pay every day.');
  wrap.append(section(L(`Erzak · ${foodDaysText(days)}`,`Food · ${foodDaysText(days)}`),
    L(`Günlük ulufe ${fmt(wages)} altın. `,`Daily wages are ${fmt(wages)} gold. `) + provisions,
    ctx.openParty && button(L('Bölüğü incele','Review party'), () => ctx.openParty())));
  const weight = cargoWeight(g), capacity = carryCapacity(g);
  wrap.append(section(L(`Yük · ${fmt(weight)} / ${fmt(capacity)} kg`,`Cargo · ${fmt(weight)} / ${fmt(capacity)} kg`),
    weight > capacity
      ? L('Aşırı yük yürüyüşü yavaşlatıyor. Fazla malı sat veya yük atı al.', 'Overloading slows your march. Sell excess goods or buy pack horses.')
      : L('Yük sınırını aşarsan yavaşlarsın. Ticaret yaparken dönüş yoluna erzak ve yük payı ayır.',
        'Excess cargo slows the march. Leave room for provisions on the way back.'),
    ctx.openInventory && button(L('Heybeyi aç','Open inventory'), () => ctx.openInventory())));
  return wrap;
}
