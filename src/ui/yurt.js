import { locale, tx } from '../i18n/index.js';
import { GOODS } from '../data/goods.js';
import { yurtArt } from '../gfx/yurt.js';
import { HOME_COST, TRADES, yurtName, yurtSite, yurtSize, yurtCapacity, yurtBlock, foundYurt, familyCandidates, canRetire, manageYurt } from '../sim/yurt.js';
import { veteranTitle } from '../sim/veterans.js';
import { veteranFace } from '../sim/rise.js';
import { renderPortrait } from '../gfx/portrait.js';
import { el, choice, canvasCopy, fmt, toast } from './ui.js';

const say = (tr, en) => locale().startsWith('en') ? en : tr;
const note = (...text) => el('div.df-note', {}, ...text);
const row = (...text) => el('div.df-row', {}, ...text);
const card = (...text) => el('div.df-card', {}, ...text);
const title = (...text) => el('h3', {}, ...text);
const gold = n => fmt(n) + say(' altın', ' gold');
const btn = (label, click, disabled) => el('button.sk-btn', { disabled, onclick: click }, label);
const good = id => tx(GOODS[id].name);

export function yurtPage(ctx, root, refresh) {
  const g = ctx.g, pl = g.player, p = g.parties[pl.partyId], y = pl.yurt;
  if (!y) {
    const nearby = Object.values(g.settlements).filter(s => s.kind === 'village' && p &&
      (p.inSettlement === s.id || Math.hypot(p.x - s.x, p.y - s.y) <= 8));
    const s = nearby.find(s => p.inSettlement === s.id) || nearby[0];
    const why = yurtBlock(g, s);
    root.append(yurtArt(g, s), card(title(s?.name || say('İlk ocak', 'First hearth')),
      el('p', {}, say('Bir köyün kırında yurt kur. Gazilerin toprağa dönsün, yoldaş aileleri ocak açsın, ustalar iş tutsun. Köyün mülkiyeti değişmez.',
        'Settle outside a village. Veterans can retire to the fields, families settle and artisans take up work. The village keeps its owner.')),
      row(btn(say('Yurt kur · ', 'Found homestead · ') + gold(HOME_COST), async () => {
        const ok = await choice(s.name, say('Hanedanın tek yurdu olacak. Sonradan yerini değiştiremezsin.',
          'This will be your clan’s only homestead. Its location is permanent.'), [
          { label: say('Buraya yerleş', 'Settle here'), value: true }, { label: say('Vazgeç', 'Cancel'), value: false }]);
        if (ok && foundYurt(g, s)) { ctx.markSettlementsDirty?.(); refresh(); }
      }, !!why || pl.gold < HOME_COST), gold(pl.gold)), note(why)));
    return;
  }
  const s = yurtSite(g);
  if (!s) { root.append(note(say('Yurduna ulaşılamıyor.', 'The homestead cannot be reached.'))); return; }
  const why = yurtBlock(g, s), full = yurtSize(y) >= yurtCapacity(y);
  const act = (what, key) => {
    if (!manageYurt(g, what, key)) toast(say('Koşullar değişti.', 'Conditions have changed.'), 'war');
    refresh();
  };
  root.append(yurtArt(g, s, y), card(row(title(s.name + say(' Yurdu', ' Homestead')),
    el('b', {}, yurtSize(y) + '/' + yurtCapacity(y) + say(' hane', ' households')), gold(pl.gold),
    y.level < 3 ? btn(say('3 hane yeri aç · ', 'Add 3 plots · ') + gold(y.level * 650), () => act('expand'), !!why || pl.gold < y.level * 650) : null),
    note(why || say('Gaziler ve aileler hasadı hızlandırır. Kışın ekin daha geç yetişir.',
      'Veterans and families speed up the harvest. Growth slows in winter.')),
    row(title(say('Ambar', 'Granary')), Object.entries(y.stock).map(([id, n]) => el('span', {}, good(id) + ' × ' + n)),
      btn(say('Ürünleri al', 'Collect goods'), () => act('collect'), !!why || !Object.keys(y.stock).length)),
    note(say('Hasat ', 'Harvest ') + y.harvest + '/12 · ' + say('12 tahıl ve her üründen 6 adet saklanır.', 'Stores 12 grain and 6 of each craft.'))));
  const trades = { potter: say('Çömlekçi', 'Potter'), weaver: say('Dokumacı', 'Weaver'), dresser: say('Debbağ', 'Tanner') };
  const grid = el('div.df-grid');
  for (const [id, t] of Object.entries(TRADES)) {
    const a = y.artisans.find(a => a.id === id);
    const held = Math.floor(pl.inventory.goods[t.input] || 0), n = Math.min(held, 8 - (a?.material || 0));
    const stalled = y.stock[t.output] >= 6 ? say('Ambar dolu. Devam etmek için ürünleri al.', 'Store full. Collect goods to resume.')
      : !a?.material ? say('Hammadde bekliyor.', 'Waiting for materials.') : '';
    grid.append(card(title(trades[id] + ' · ' + (a?.name || yurtName(g, s, id))),
      note(good(t.input) + ' → ' + good(t.output) + say(' · 4 gün', ' · 4 days')),
      a && stalled ? el('strong.gold',{},stalled) : null,
      a ? row(say('Malzeme ', 'Materials ') + a.material + '/8 · ' + say('Gün ', 'Day ') + a.days + '/4', btn(say('Malzeme bırak × ', 'Deliver × ') + n,
        () => act('deliver', id), !!why || n <= 0)) : btn(say('Ustayı çağır · ', 'Invite · ') + gold(t.cost),
        () => act('hire', id), !!why || full || pl.gold < t.cost)));
  }
  root.append(grid);
  const vets = card(title(say('Gazi ocağı', 'Veteran hearth')), note(say('Emekli olan her gazi kalıcı olarak saflardan ayrılır.',
    'Each retired veteran permanently leaves the ranks.')));
  for (const v of [...y.veterans, ...(pl.veterans || [])]) {
    const face = veteranFace(g, v);
    vets.append(row(canvasCopy(renderPortrait(face.genes, { size: 46, age: face.age, culture: face.culture, frame: true }), 46, 46),
      el('b', {}, veteranTitle(v)), el('span', {}, v.home + ' · ' + v.battles + say(' savaş', ' battles')),
      y.veterans.includes(v) ? note(say('Emekli', 'Retired')) : btn(say('Emekli et', 'Retire'), async () => {
        const consent = await choice(veteranTitle(v), say('Bu gaziyi kalıcı olarak bölükten ayırıp yurda yerleştir.',
          'Permanently release this veteran from the party to settle here.'), [
          { label: say('Yurda yerleştir', 'Settle here'), value: true }, { label: say('Vazgeç', 'Cancel'), value: false }]);
        if (consent) act('retire', v.id);
      }, !!why || full || !canRetire(g, v))));
  }
  const families = card(title(say('Yoldaş aileleri', 'Companion families')), note(say('Yoldaşın yanında kalır. Ailesi burada yaşadıkça 14 günde bir ilişkin bir puan artar, en çok 35 olur.',
    'Companions stay with you. Their settled family grants 1 relation every 14 days, up to 35.')));
  for (const f of y.families) families.append(row(el('b', {}, f.name), say('Hane büyüğü ', 'Household elder ') + f.elder));
  for (const h of familyCandidates(g)) families.append(row(el('b', {}, h.name),
    btn(say('Ailesini çağır · ', 'Invite family · ') + gold(160), () => act('invite', h.id), !!why || full || pl.gold < 160)));
  root.append(el('div.df-grid', {}, vets, families));
}
