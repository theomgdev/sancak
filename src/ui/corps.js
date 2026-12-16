import { passage, HOURS, costTime } from './rest.js';
import { RNG, hash } from '../core/rng.js';
import { locale, tx } from '../i18n/index.js';
import { CORPS_TREES, TROOPS } from '../data/troops.js';
import { renderPortrait, makeGenes } from '../gfx/portrait.js';
import { renderShield, bannerColors } from '../gfx/heraldry.js';
import { playerClan, playerParty, perkEffects, upgradeable, upgradeTroops } from '../sim/player.js';
import { CORPS as C, INSIGNIA, foundCorps, canCommand, corpsBanner, corpsLimit, recruitCorps, muster, trainCorps } from '../sim/corps.js';
import { el, clear, choice, canvasCopy, toast, fmt } from './ui.js';

const t = (tr, en) => locale().startsWith('en') ? en : tr;
const money = n => fmt(n) + t(' altın', ' gold');
const note = s => el('div.df-note', { text: s });
const designation = s => ({
  guard: t('Muhafız', 'Guard'), bow: t('Okçu', 'Archer'), rider: t('Akıncı', 'Raider'),
})[s];

function insignia(g, c) {
  const b = corpsBanner(c), { primary, secondary } = bannerColors(b);
  const genes = makeGenes(new RNG(hash(g.seed, 721)), { culture: b.culture, female: false });
  const portrait = renderPortrait(genes, { size: 192, culture: b.culture, age: 30, frame: 'round',
    attire: { tier: c.dress, colors: [primary, secondary] } });
  return el('div.df-row', {}, canvasCopy(portrait, 96, 96), canvasCopy(renderShield(b, 160), 80, 80));
}

function charter(g, root, refresh) {
  const draft = { name: t('Gökbörüler', 'Sky Wolves') };
  const labels = {
    school: [t('İhtisas', 'School'), ...INSIGNIA.school.map(designation)],
    charge: [t('Damga', 'Emblem'), t('Kurt', 'Wolf'), t('At', 'Horse'), t('Çift başlı kartal', 'Double eagle'),
      t('Güneş', 'Sun'), t('Hilal', 'Crescent'), t('Tamga', 'Tamga')],
    field: [t('Zemin', 'Field'), t('Gök', 'Blue'), t('Al', 'Red'), t('Yeşil', 'Green'), t('Kara', 'Black'), t('Mor', 'Purple')],
    trim: [t('İşleme', 'Trim'), t('Altın', 'Gold'), t('Gümüş', 'Silver')],
    dress: [t('Kıyafet', 'Dress'), t('İşlemeli gömlek', 'Embroidered tunic'), t('Kapitoneli yelek', 'Gambeson'),
      t('Zincir gömlek', 'Mail'), t('Pullu zırh', 'Lamellar')],
  };
  const form = el('div.df-card', { style: { display: 'grid', gap: '.65rem',
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(184px, 100%), 1fr))' } });
  const art = el('div.df-card.df-row');
  const draw = () => {
    const path = CORPS_TREES[draft.school].map(id => tx(TROOPS[id].name));
    clear(art).append(insignia(g, draft), el('div', {}, el('h3', {}, path[0] + ' → ' + path[1]),
      note('↳ ' + path[2] + ' → ' + path[3]), note('↳ ' + path[4] + ' → ' + path[5]),
      draft.school === 'rider' ? note(t('İlk terfiye binek bedeli dâhil.', 'First promotion includes a mount surcharge.')) : null));
  };
  form.append(el('label', {}, note(t('Ocak adı', 'Corps name')), el('input', { maxlength: 24, value: draft.name, style: { width: '100%' },
    oninput: event => { draft.name = event.target.value; } })));
  for (const [key, options] of Object.entries(INSIGNIA)) {
    draft[key] = options[0];
    const select = el('select', { name: key, style: { width: '100%' }, onchange: e => {
      draft[key] = options[e.target.selectedIndex];
      draw();
    } }, options.map((value, i) => el('option', { value }, labels[key][i + 1])));
    form.append(el('label', {}, note(labels[key][0]), select));
  }
  draw();
  const can = canCommand(g) && playerClan(g).tier >= C.tier && g.player.gold >= C.price;
  root.append(note(t('Her hanedan tek ocak kurar. İhtisas terfi yollarını belirler. Tören kıyafeti savaş gücünü etkilemez.',
    'Each clan can found one corps. The school sets its promotion paths. Ceremonial dress has no combat effect.')),
    form, art, el('div.df-row', {}, el('button.sk-btn.primary', { disabled: !can, onclick: async () => {
      if (!await choice(t('Ocağı kur', 'Found the corps'), el('p', {
        text: draft.name + ' · ' + designation(draft.school) + ' · ' + money(C.price) +
          t(' — Bu seçimler kalıcıdır.', ' — These choices are permanent.'),
      }), [{ label: t('Onayla', 'Confirm'), value: true, primary: true }, { label: t('Vazgeç', 'Cancel'), value: false }],
      { banner: canvasCopy(renderShield(corpsBanner(draft), 120)) })) return;
      if (foundCorps(g, draft)) refresh();
      else toast(t('Ocak adı 2–24 harf veya rakam içermeli.', 'Use 2–24 letters or numbers for the name.'), 'war');
    } }, t('Ocağı kur', 'Found corps') + ' · ' + money(C.price)),
    note(t('Hanedan katmanı 1 · Sağlam birinci kademe acemilerden er seçilir.',
      'Clan tier 1 · Enrol healthy tier-one recruits from your party.'))));
}

export function corpsPage(ctx, root, refresh) {
  const g = ctx.g, c = g.player.corps, gold = g.player.gold;
  const free = canCommand(g);
  if (!free) root.append(note(t('Bölüğünün başında olmalısın.', 'You must lead your own party.')));
  if (!c) return charter(g, root, refresh);
  const m = muster(g), max = Math.min(m.available, m.slots, Math.floor(gold / C.outfit));
  const trained = c.trained === g.day;
  const enrol = n => el('button.sk-btn.small', { disabled: !free || n > max,
    onclick: () => recruitCorps(g, n) && refresh() }, t('Ocağa al ×', 'Enrol ×') + n + ' · ' + money(n * C.outfit));
  root.append(el('div.df-card.df-row', {}, insignia(g, c), el('div', {}, el('h3', { text: c.name }),
    note(designation(c.school) + ' · ' + m.count + ' / ' + corpsLimit(g) + t(' er', ' troops')),
    note(t('Bölüğündeki sağlam 1. kademe acemiler · ', 'Healthy tier-one recruits in party · ') + m.available))),
    el('div.df-row', {}, enrol(1), max > 1 ? enrol(Math.min(max, 5)) : null,
      el('button.sk-btn.small', { disabled: !free || trained || !m.trainees || gold < m.cost,
        onclick: async () => { if (trainCorps(g)) { await passage(ctx,'drill'); refresh(); } } }, trained ? t('Bugünkü talim bitti', 'Drilled today')
        : !m.trainees ? t('Talime katılacak er yok', 'No troops to drill') : t('Talim', 'Drill') + ' · +' + m.xp + ' XP · ' + money(m.cost)+costTime(HOURS.drill))),
    note(t('Günde bir talim. Yaralılar, son kademedekiler ve terfiye hazır erler katılmaz.',
      'Drill once per day. Wounded, fully trained and promotion-ready troops sit out.')));
  const tree = CORPS_TREES[c.school], party = playerParty(g);
  const factor = Math.max(0.5, 1 + (perkEffects(g).upgradeCost || 0));
  const rank = i => {
    const id = tree[i], tr = TROOPS[id], st = party?.troops.find(a => a.id === id);
    const ready = st ? upgradeable(party, st) : 0, price = Math.max(1, Math.round(tr.upgradeCost * factor));
    return el('section.df-card', {}, el('h3', {}, tr.tier + ' · ' + tx(tr.name) + ' ×' + (st?.count || 0)),
      note(money(tr.wage) + t('/gün', '/day') + (st?.wounded ? ' · ' + st.wounded + t(' yaralı', ' wounded') : '')),
      tr.xpToUpgrade ? note((st?.xp || 0) + ' / ' + tr.xpToUpgrade + t(' XP · Hazır ', ' XP · Ready ') + ready) : null,
      el('div.df-row', {}, tr.upgrades.map(to => el('button.sk-btn.small', {
        disabled: !free || !ready || gold < price,
        onclick: () => canCommand(g) && upgradeTroops(g, id, to, 1) && refresh(),
      }, '→ ' + tx(TROOPS[to].name) + ' · ' + money(price)))));
  };
  root.append(el('div.df-grid', {}, rank(0), rank(1)),
    el('div.df-grid', {}, el('div', {}, rank(2), rank(3)), el('div', {}, rank(4), rank(5))));
}
