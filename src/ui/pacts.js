import { locale } from '../i18n/index.js';
import { el, choice, clear, fmt, sign } from './ui.js';
import { PACTS, proposal, matches, sendEnvoy, breakPact, termsFor } from '../sim/pacts.js';

const L = (tr,en) => locale().startsWith('en') ? en : tr;
const days = n => L(n+' gün', n+(n===1?' day':' days'));
const gold = n => fmt(n)+L(' altın',' gold');
const influence = n => fmt(n)+L(' nüfuz',' influence');
const title = kind => L(...PACTS[kind].name);

function sealed(g,p,refresh) {
  const k = g.kingdoms[p.target];
  const left = days(Math.max(0,(p.due ?? p.until)-g.day));
  const line = p.due ? L('Elçi yolda · Yanıta ','Envoy away · Reply in ')+left
    : L('Mühürlü · Kalan ','Signed · Time left ')+left;
  const card = el('div.df-card',{},el('h3',{},k?.name || '—',' · ',title(p.kind)),
    el('strong',{},line),el('p',{},L(...PACTS[p.kind].text)));
  if (p.revealed) card.append(el('b.gold',{},L('Sır açığa çıktı.', 'The alliance is public.')));
  if (p.pair) card.append(el('p.df-note',{},p.pair.map(id=>g.heroes[id]?.name).join(' · '),
    p.due ? L(' · Başlık için ayır ', ' · Set aside ')+gold(p.fee) : ''));
  if (!p.due) {
    const label = L('Ahdi boz','Break pact');
    card.append(el('button.sk-btn.small.danger',{onclick:async()=>{
      const ok = await choice(k.name,el('p',{},L(
        'Hükümdarla ilişkin 20 düşer. 30 nüfuz kaybedersin. Bu karar duyulur.',
        'Lose 20 relations with the ruler and up to 30 influence. Word will spread.')),
        [{label,value:true,danger:true},{label:L('Vazgeç','Cancel'),value:null}]);
      if (ok && breakPact(g,p)) refresh();
    }},label));
  }
  return card;
}

function draft(g,k,kind,refresh) {
  const rule = termsFor(g,k,kind), card = el('article.df-card',{},
    el('h3',{},title(kind)),el('small.gold',{},days(rule.days),' · ',gold(rule.cost),
      rule.influence ? ' · '+influence(rule.influence) : ''),
    el('p',{},L(...rule.text)),el('p.df-note',{},L('Gereken ilişki ','Required relation '),sign(rule.need)));
  const action = el('div');
  function update(pair) {
    clear(action);
    const offer = proposal(g,k,kind,pair);
    if (!offer) return;
    if (offer.match) action.append(el('p.df-note',{},L('Başlık ', 'Marriage payment '), gold(offer.match.fee),
      L(' · Çeyiz ', ' · Dowry '),gold(offer.match.dowry)));
    const send = L('Elçi gönder','Send envoy');
    action.append(el('div.df-row',{},el('button.sk-btn.small',{disabled:!!offer.why,onclick:async()=>{
      const question = el('div',{},el('h3',{},title(kind)),el('p',{},L(...rule.text)),
        el('p',{},gold(rule.cost),' · ',influence(rule.influence),' · ',days(offer.days)),
        el('p.df-note',{},L('Yol masrafı ve nüfuz peşin alınır. Şartlar değişirse elçi eli boş dönebilir.',
          'Gold and influence are spent on departure. Changed circumstances can prevent signing.')));
      if (pair) question.append(el('p',{},pair.map(id=>g.heroes[id].name).join(' · '),
        L(' evlenecek. Kabulde başlık ', ' will marry. Payment on acceptance '),gold(offer.match.fee),
        L(' · Çeyiz ', ' · Dowry '),gold(offer.match.dowry)));
      const ok = await choice(k.name,question,[{label:send,primary:true,value:true},{label:L('Vazgeç','Cancel'),value:null}]);
      if (ok && sendEnvoy(g,k.id,kind,pair)) refresh();
    }},send),el('small.df-note',{},offer.why || days(offer.days))));
  }
  const pairs = kind==='wedding' ? matches(g,k) : [];
  if (pairs.length) {
    const pick = el('select',{'aria-label':L('Evlenecek çift','Marriage candidates')},
      pairs.map(({pair},i)=>el('option',{value:i},pair.map(id=>g.heroes[id].name).join(' · '))));
    pick.onchange=()=>update(pairs[pick.value].pair);
    card.append(pick);
  }
  update(pairs[0]?.pair);
  card.append(action);
  return card;
}

export function pactsPage(ctx,root,refresh) {
  const g = ctx.g, ours = g.clans[g.player.clan], list = g.player.pacts || [];
  if (list.length) root.append(el('section.df-grid',{},list.map(p=>sealed(g,p,refresh))));
  const pp = g.parties[g.player.partyId];
  const distance = k => Math.hypot(pp.x-k.x,pp.y-k.y);
  const courts = Object.values(g.kingdoms).filter(k=>k.alive && k.id !== ours.kingdom &&
    g.heroes[g.clans[k.ruler]?.leader]?.alive && !list.some(p=>p.target === k.id)).sort((a,b)=>distance(a)-distance(b));
  if (!courts.length) {
    root.append(el('p.df-note',{},L('Elçi gönderebileceğin başka saray yok.', 'No other court is available.')));
    return;
  }
  const select = el('select',{'aria-label':L('Elçinin gideceği saray','Destination court')},
    courts.map(k=>el('option',{value:k.id},k.name)));
  const banner = el('div.df-row'), grid = el('section.df-grid');
  function draw() {
    const k = g.kingdoms[select.value] || courts[0], h = g.heroes[g.clans[k.ruler].leader];
    clear(banner);
    clear(grid);
    banner.append(el('span',{},h.name,' · ',L('İlişki ','Relation '),sign(h.relation || 0)));
    if (ctx.heroPortrait && h.genes) banner.prepend(ctx.heroPortrait(h,42));
    for (const kind of Object.keys(PACTS)) grid.append(draft(g,k,kind,refresh));
  }
  select.onchange = draw;
  root.append(el('div.df-row',{},select,banner),el('p.df-note',{},influence(ours.influence || 0),
    L(' · Her saraya bir ahit. Yol ve ticaret için taç gerekmez.',
      ' · One pact per court. Travel and trade need no crown.')),grid);
  draw();
}
