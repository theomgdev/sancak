import { locale } from '../i18n/index.js';
import { el, fmt, choice, toast } from './ui.js';
import { civilianReport, aidCivilians } from '../sim/civilians.js';

const say = (tr, en) => locale().startsWith('en') ? en : tr;
function council(ctx, s, report) {
  const { c, stock, cap, need, hours, supply } = report;
  const body = el('div', {},
    el('h3.gold', {}, s.name, ' · ', report.role === 'inside' ? say('Savunma', 'Defence') : say('Kuşatma', 'Siege')),
    el('div.df-row', {}, el('b', {}, say('Ambar ', 'Stores ') + fmt(stock) + '/' + cap),
      el('span', {}, say('Halkın günlük payı ', 'Daily civilian share ') + need),
      hours > 0 ? el('span', {}, say('Kalan süre ', 'Time left ') + hours + say(' saat', ' h')) : null),
    el('div.df-note', {}, say('Bölükteki yiyecek ', 'Party food ') + fmt(supply) + say(' · Dağıtılan ', ' · Donated ') + c.aid +
      say(' · Altın ', ' · Gold ') + fmt(ctx.g.player.gold)));
  for (const [label, value, detail] of [
    [say('İmaret · Açlık', 'Soup kitchen · Hunger'), c.hunger, say('30 ve üzerinde sadakat ve refah düşer.', 'At 30, loyalty and prosperity decline.')],
    [say('Mahalle · Korku', 'Households · Fear'), c.fear, say('55 ve üzerinde güvenlik düşer.', 'At 55, security declines.')],
    [say('Lonca · İtiraz', 'Guild · Dissent'), c.dissent, say('55 ve üzerinde milisler dağılır.', 'At 55, militia begin to disperse.')],
  ]) {
    const colour = value >= 50 ? '#e49073' : '#d8b877';
    body.append(el('div', { style: { marginTop: '.65rem' } },
      el('div.df-row', {}, el('strong', { style: { color: colour } }, label + ' ' + value), el('small.df-note', {}, detail)),
      el('div', { style: { height: '4px', background: '#0f0908' } },
        el('div', { style: { width: value + '%', height: '100%', background: colour } }))));
  }
  const measures = [c.truce && say('Mühlet alındı', 'Truce agreed'), c.shelter && say('Sığınaklar açık', 'Shelters open'),
    c.safe && say('Eman verildi', 'Safe passage guaranteed'), c.guild && say('Lonca payı alındı', 'Guild stores released')].filter(Boolean);
  if (measures.length) body.append(el('p.gold', {}, measures.join(' · ')));
  return body;
}
const label = a => a.name + (a.cost ? ' · ' + fmt(a.cost) + say(' altın', ' gold') : '');

export async function openCivilians(ctx, s) {
  const report = civilianReport(ctx.g, s);
  if (!report) return;
  const siege = s.siege;
  const options = report.actions.map(a => ({ label: label(a), value: a.id, disabled: !!a.why, tip: a.why || a.effect }));
  options.push({ label: say('Geri dön', 'Return'), value: 'back' });
  const id = await choice(say('Kuşatma divanı', 'Siege council'), council(ctx, s, report), options);
  const action = report.actions.find(a => a.id === id);
  if (!action || action.why) return;
  const consent = await choice(action.name, el('div', {}, el('p', {}, s.name), action.effect), [
    { label: label(action), value: 'yes', primary: true }, { label: say('Vazgeç', 'Cancel'), value: 'no' }]);
  if (consent !== 'yes') return;
  if (s.siege !== siege || !aidCivilians(ctx.g, ctx.sim, s, id)) {
    toast(say('Koşullar değişti.', 'Conditions have changed.'), 'war');
    return;
  }
  toast(s.name + ' · ' + action.effect, 'good');
  if (!s.siege) ctx.markSettlementsDirty?.();
  ctx.refresh?.();
}

export function civiliansPage(ctx, root, refresh) {
  const grid = el('div.df-grid');
  for (const s of Object.values(ctx.g.settlements)) {
    if (!s.siege) continue;
    const report = civilianReport(ctx.g, s);
    if (!report) continue;
    const card = council(ctx, s, report);
    card.classList.add('df-card');
    card.append(el('button.sk-btn', { style: { marginTop: '1rem' }, onclick: async () => {
      await openCivilians(ctx, s);
      refresh();
    } }, say('Divanı topla', 'Convene council')));
    grid.append(card);
  }
  root.append(el('div.df-card', {}, grid.childElementCount
    ? say('Her yerleşimde günde bir karar alabilirsin. Kendi erzağını ulaştırmak için yakına git. Ayan ve loncaya uzaktan haber gönderebilirsin.',
      'One decision per settlement each day. Bring supplies in person or send word to the elders and guild from afar.')
    : say('Şu an ne senin kuşattığın ne de senin diyarında kuşatma altında olan bir yer var. Kuşatma başladığında buradan halka yardım edebilirsin.',
      'No settlement is under siege by you or under siege in your realm. You can arrange relief here when a siege begins.')));
  root.append(grid);
}
