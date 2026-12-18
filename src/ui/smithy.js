import { drawArmor, drawWeapon } from './forgeArt.js';
export { drawArmor, drawWeapon };
import { passage, HOURS, costTime } from './rest.js';
import { present } from '../sim/presence.js';
// Sancak — the forge. Three benches: the furnace (charcoal, smelting, refining), the melting pot
// (break down weapons you carry, learning their parts) and the anvil (assemble a weapon part by
// part, watch it take shape, name it). Each smith (you or a companion) has their own stamina.
import { t as Tt, locale } from '../i18n/index.js';
import { el, panel, toast, fmt, clear, choice, tabs, bar, esc } from './ui.js';
import { MATERIALS, MATERIAL_RECIPES, CRAFT_PARTS, CRAFT_PART_INDEX, validateCraft, craftCost, craftWeapon, smeltYield, ITEMS, itemPower, ARMOR_PIECES, ARMOR_STYLES, ARMOR_METALS, armorCost, craftArmor } from '../data/items.js';
import { playerHero, giveSkillXp, perkEffects, addItem, removeItem, marketPrice } from '../sim/player.js';
import { RNG, hash, hashStr, clamp } from '../core/rng.js';
import { GOODS } from '../data/goods.js';

let cssDone = false;
function css() { if (cssDone) return; cssDone = true; if (document.querySelector('link[data-sk="commerce"]')) return; document.head.append(el('link', { rel: 'stylesheet', href: 'css/commerce.css' })); }

const STARTER = ['blade_straight_wrought_iron', 'blade_short_wrought_iron', 'head_bearded_wrought_iron', 'head_leaf_wrought_iron', 'head_flanged_wrought_iron',
  'guard_bar_wrought_iron', 'pommel_round_wrought_iron', 'grip_short', 'haft_short', 'pole'];
const METAL_SKILL = { wrought_iron: 0, steel: 25, fine_steel: 75, hare_steel: 175, hardwood: 0 };
const SLOT_NAME = { blade: 'Ağız', head: 'Baş', guard: 'Balçak', grip: 'Kabza / Sap', pommel: 'Topuz' };

// Smithing materials live in the party's saddlebags (inventory goods), so what the forge makes
// can be sold in any market and what you buy at market can go into the forge.
export function smithState(g) {
  const fresh = !g.player.smith;
  const st = (g.player.smith ||= { mats: { hardwood: 4, charcoal: 2, iron_ore: 3 }, unlocked: STARTER.slice(), stam: {}, stamDay: g.day, made: 0 });
  if (st.mats) { const inv = g.player.inventory.goods; for (const [k, n] of Object.entries(st.mats)) if (n > 0) inv[k] = (inv[k] || 0) + n; delete st.mats; if (!fresh) st.migrated = true; }
  // stamina recovers 15 a day
  const days = g.day - (st.stamDay ?? g.day);
  if (days > 0) { for (const id in st.stam) st.stam[id] = Math.min(maxStamina(g, id), st.stam[id] + days * 15); st.stamDay = g.day; }
  return st;
}
export const matCount = (g, id) => g.player.inventory.goods[id] || 0;
export function addMat(g, id, n) { const inv = g.player.inventory.goods; const v = (inv[id] || 0) + n; if (v > 0.0001) inv[id] = v; else delete inv[id]; }
export function maxStamina(g, heroId) { const h = g.heroes[heroId]; return Math.round(100 + (h?.skills?.smithing || 0) * 0.6); }
function stamina(g, heroId) { const st = smithState(g); if (st.stam[heroId] == null) st.stam[heroId] = maxStamina(g, heroId); return st.stam[heroId]; }
function staminaCost(g, heroId, base) { const fx = perkEffects(g, heroId); return Math.max(1, Math.round(base * (1 - (fx.smithingStamina || 0)))); }
function spend(g, heroId, n) { const st = smithState(g); st.stam[heroId] = Math.max(0, stamina(g, heroId) - n); }

// Register crafted items so the rest of the game (inventory, equipment, trade) can see them.
export function registerCrafted(g) { for (const it of Object.values(g.player?.craftedItems || {})) ITEMS[it.id] = it; }

function previewCanvas(height) {
  const cv = document.createElement('canvas');
  const dpr = Math.min(2, Math.max(1, globalThis.devicePixelRatio || 1));
  cv.width = Math.round(240*dpr);
  cv.height = Math.round(height*dpr);
  cv.style.width = '240px';
  cv.style.maxWidth = '100%';
  cv.style.height = 'auto';
  return cv;
}

// ------------------------------------------------------------------ the forge screen
export function openSmithy(ctx, s) {
  css();
  const g = ctx.g;
  const st = smithState(g);
  let smithId = g.player.heroId;
  const sel = { blade: null, head: null, guard: null, grip: null, pommel: null };
  let slot = 'blade';
  const names = { armour: '', anvil: '' };
  const nameInput = (key, preview) => el('input.sk-sm__name', {
    placeholder: Tt(preview.name), value: names[key], maxlength: 32,
    'aria-label': locale().startsWith('en') ? 'Item name (up to 32 characters)' : 'Eşya adı (en fazla 32 karakter)',
    oninput: e => { names[key] = e.target.value.slice(0, 32); },
  });
  const arm = { piece: 'body', style: 'leather', metal: 'wrought_iron' };
  const P = panel(locale().startsWith('en') ? `${s.name} Smithy` : `${s.name} Demirhanesi`, { wide: true, sub: 'Kömür, demir, sabır' });
  const smiths = () => [g.player.heroId, ...g.player.companions].map(id => g.heroes[id]).filter(h => present(g,h));
  const skill = () => g.heroes[smithId]?.skills?.smithing || 0;
  // Materials are trade goods now: the forge buys and sells at this town's market price.
  // In a town the stall's own prices hold (skill, perks, market day, and a buy-back always below the sale).
  const atStall = id => ctx.sim && s.kind === 'town' && GOODS[id] && s.market;
  const base = id => Math.round((GOODS[id]?.basePrice || MATERIALS[id].price) * clamp((s.prosperity || 3000) / 4000, 0.8, 1.3));
  const matPrice = id => atStall(id) ? marketPrice(g, ctx.sim, s, id, true) : base(id);
  const matSell = id => atStall(id) ? marketPrice(g, ctx.sim, s, id, false) : Math.max(1, Math.floor(base(id) * 0.85));

  function left() {
    const col = el('div.sk-sm__col');
    col.append(el('div.sk-section', {}, 'Demirci'));
    for (const h of smiths()) {
      const mx = maxStamina(g, h.id), cur = stamina(g, h.id);
      col.append(el('button.sk-sm__mat', {
        style: { width: '100%', background: 'none', color: 'inherit', border: 'none', fontFamily: 'inherit', cursor: 'pointer', opacity: smithId === h.id ? 1 : .75 },
        'aria-pressed': String(smithId === h.id),
        onclick: () => { smithId = h.id; draw(); P.body.querySelector('button.sk-sm__mat[aria-pressed="true"]')?.focus({ preventScroll: true }); },
      },
        el('span', {}, (smithId === h.id ? '⚒ ' : '') + h.name), el('span.muted', {}, Tt('Demircilik {p1}', { p1: h.skills?.smithing || 0 }))));
      if (smithId === h.id) col.append(el('div.sk-sm__stam', {}, el('div.lbl', {}, Tt('Dayanıklılık {p1}/{p2}', { p1: Math.round(cur), p2: mx })), bar(cur, mx)));
    }
    col.append(el('div.sk-section', {}, 'Malzeme'), el('div.sk-sm__mat', {}, el('span', {}, 'Kese'),
      el('b', {}, Tt('{p1} altın', { p1: fmt(g.player.gold) }))));
    for (const id of Object.keys(MATERIALS)) {
      const n = matCount(g, id), pr = matPrice(id), sp = matSell(id);
      const townStock = s.kind === 'town' && s.market ? Math.floor(s.market[id] || 0) : 99;
      col.append(el('div.sk-sm__mat', { tip: MATERIALS[id].desc, style: { flexWrap: 'wrap' } }, el('span', {}, MATERIALS[id].name, ' ', el('b', {}, '×' + n)),
        el('span', { style: { display: 'flex', gap: '2px', marginLeft: 'auto' } }, el('button.sk-btn.small', {
          'aria-label': [Tt('Al'), Tt(MATERIALS[id].name), Tt('{p1} altın', { p1: fmt(pr) })].join(' · '),
          disabled: g.player.gold < pr || townStock < 1 ? true : null, onclick: () => { if (P.root.inert || !col.isConnected || g.player.gold < pr || townStock < 1) return; g.player.gold -= pr; addMat(g, id, 1); if (s.market) s.market[id] = Math.max(0, (s.market[id] || 0) - 1); ctx.refresh(); draw(); }, tip: townStock < 1 ? Tt('Pazarda kalmadı') : Tt('{p1} altın (pazar: {p2})', { p1: pr, p2: townStock }) }, Tt('Al'), ' ', fmt(pr)),
          el('button.sk-btn.small', {
            'aria-label': [Tt('Sat'), Tt(MATERIALS[id].name), Tt('{p1} altın', { p1: fmt(sp) })].join(' · '),
            disabled: n < 1 ? true : null, onclick: () => { if (P.root.inert || !col.isConnected || n < 1) return; g.player.gold += sp; addMat(g, id, -1); if (s.market) s.market[id] = (s.market[id] || 0) + 1; ctx.refresh(); draw(); }, tip: Tt('{p1} altına sat', { p1: sp }) }, Tt('Sat'), ' ', fmt(sp)))));
    }
    col.append(el('p.muted', { style: { fontSize: '.82rem' } }, 'Malzemeler heybende durur: pazarda satılır, pazardan alınır. Dayanıklılık günde 15 dolar; yoldaşların da örsün başına geçebilir.'));
    return col;
  }

  function furnace() {
    const box = el('div');
    box.append(el('p.muted', {}, 'Cevher erir, demir dövülür, çelik katlanır. Daha iyi metal daha iyi silah demektir.'));
    for (const r of MATERIAL_RECIPES) {
      const can = r.inputs.every(i => matCount(g, i.mat) >= i.n);
      const sc = staminaCost(g, smithId, r.stamina);
      const lock = skill() < r.skill;
      box.append(el('div.sk-sm__recipe', {},
        el('div', {}, el('b', {}, r.name), el('div.io', {}, r.inputs.map(i => `${i.n}× ${MATERIALS[i.mat].name}`).join(' + '), ' ⟶ ', r.outputs.map(o => `${o.n}× ${MATERIALS[o.mat].name}`).join(' + '))),
        el('button.sk-btn.small' + (lock ? '' : '.green'), { disabled: !can || lock || stamina(g, smithId) < sc ? true : null, tip: lock ? Tt('Demircilik {p1} gerek', { p1: r.skill }) : Tt('{p1} dayanıklılık', { p1: sc }), onclick: async event => {
          if (!event.currentTarget.isConnected || P.root.inert) return;
          for (const i of r.inputs) addMat(g, i.mat, -i.n); for (const o of r.outputs) addMat(g, o.mat, o.n);
          spend(g, smithId, sc); giveSkillXp(g, 'smithing', 12 + r.skill * 0.3, smithId); ctx.audio?.sfx?.('hammer');
          await passage(ctx,'refine');
          toast(`${Tt(r.name)}: ${r.outputs.map(o => `${o.n}× ${Tt(MATERIALS[o.mat].name)}`).join(', ')}`); draw();
        } }, lock ? `🔒 ${r.skill}` : Tt('Ocağa sür')+costTime(HOURS.refine))));
    }
    return box;
  }

  function melt() {
    const box = el('div');
    box.append(el('p.muted', {}, 'Elindeki silahları eritip metaline geri döndür. Her eritme, o silahın yapısından bir parça öğretir.'));
    const items = g.player.inventory.items.filter(it => smeltYield(ITEMS[it.id]).length);
    if (!items.length) box.append(el('p', {}, 'Eritilecek silah yok. Savaş ganimetleri iyi bir kaynaktır.'));
    for (const it of items) {
      const item = ITEMS[it.id]; const y = smeltYield(item); const sc = staminaCost(g, smithId, 6);
      box.append(el('div.sk-sm__item', {}, el('div', {}, el('b', {}, item.name), el('span.muted', {}, ` ×${it.count}`), el('div.muted', {}, '⟶ ' + y.map(m => `${m.n}× ${MATERIALS[m.mat].name}`).join(', '))),
        el('button.sk-btn.small', { disabled: stamina(g, smithId) < sc ? true : null, onclick: async event => {
          if (!event.currentTarget.isConnected || P.root.inert) return;
          removeItem(g, it.id, 1); for (const m of y) addMat(g, m.mat, m.n); spend(g, smithId, sc);
          giveSkillXp(g, 'smithing', 10, smithId);
          const learned = unlockFrom(item); ctx.audio?.sfx?.('hammer');
          await passage(ctx,'melt');
          toast(Tt('{p1} eritildi.{p2}', { p1: Tt(item.name), p2: learned ? (' ' + Tt('Öğrendin: {p1}', { p1: Tt(learned.name) })) : '' }), learned ? 'good' : 'info'); draw();
        } }, Tt('Erit')+costTime(HOURS.melt))));
    }
    return box;
  }
  function unlockFrom(item, extra = 0) {
    const kind = item.kind; const r = new RNG(hash(hashStr(item.id), st.made + st.unlocked.length));
    const pool = Object.values(CRAFT_PART_INDEX).filter(p => !st.unlocked.includes(p.id) && (METAL_SKILL[p.material] ?? 0) <= skill() + 30 && (!kind || !p.kind || p.kind === kind || p.slot === 'guard' || p.slot === 'pommel' || p.slot === 'grip'));
    if (!pool.length) return null;
    const p = r.pick(pool); st.unlocked.push(p.id); return p;
  }

  function anvil() {
    const box = el('div');
    const slots = el('div.sk-sm__slots', {}, Object.keys(SLOT_NAME).map(k => el('button.sk-sm__slot', { class: slot === k ? 'on' : '', onclick: () => { slot = k; draw(); } }, SLOT_NAME[k], el('small', {}, sel[k] ? CRAFT_PART_INDEX[sel[k]].name : '—'))));
    box.append(slots);
    const parts = el('div.sk-sm__parts');
    const list = CRAFT_PARTS[slot];
    parts.append(el('button.sk-sm__part', { class: !sel[slot] ? 'on' : '', onclick: () => { sel[slot] = null; draw(); } }, 'Yok', el('span.t', {}, 'Bu yuvayı boş bırak')));
    for (const p of list) {
      const known = st.unlocked.includes(p.id);
      const tooHard = (METAL_SKILL[p.material] ?? 0) > skill();
      const stat = p.stats.swing != null ? Tt('kesme {p1} · saplama {p2}', { p1: p.stats.swing, p2: p.stats.thrust }) : p.stats.reach != null ? Tt('menzil +{p1} · hız {p2}{p3}', { p1: p.stats.reach, p2: p.stats.speed >= 0 ? '+' : '', p3: p.stats.speed }) : Tt('hız {p1}{p2}{p3}', { p1: p.stats.speed >= 0 ? '+' : '', p2: p.stats.speed, p3: p.stats.block ? ' · ' + Tt('savunma +{p1}', { p1: p.stats.block }) : '' });
      parts.append(el('button.sk-sm__part', { class: (sel[slot] === p.id ? 'on' : '') + (known ? '' : ' locked'), disabled: known ? null : true, tip: known ? (tooHard ? Tt('Bu metal için Demircilik {p1} gerek (yine de deneyebilirsin, kalite düşer)', { p1: METAL_SKILL[p.material] }) : null) : 'Henüz öğrenilmedi: silah eriterek ya da dövdükçe açılır', onclick: () => {
        sel[slot] = p.id; if (slot === 'blade' && p) sel.head = null; if (slot === 'head') sel.blade = null; draw();
      } }, known ? p.name : '???', el('span.t', {}, known ? stat : '')));
    }
    box.append(parts, el('p.muted', { style: { fontSize: '.84rem', marginTop: '.6rem' } }, Tt('{p1}/{p2} parça biliniyor.', { p1: st.unlocked.length, p2: Object.keys(CRAFT_PART_INDEX).length })));
    return box;
  }

  function armorBench() {
    const box = el('div');
    box.append(el('p.muted', {}, 'Deri, kumaş ve metal; ölçüyü al, levhayı döv, halkayı perçinle. Deri ve kumaşı pazardan alabilirsin.'));
    const row = (label, list, key, name, lockOf) => el('div', {}, el('div.sk-section', {}, label), el('div.sk-sm__slots', {}, list.map(o => {
      const lock = lockOf ? lockOf(o) : null;
      return el('button.sk-sm__slot', { class: arm[key] === o.id ? 'on' : '', tip: lock || o.desc || null, onclick: () => { arm[key] = o.id; draw(); } }, name(o), lock ? el('small', {}, lock) : null);
    })));
    box.append(row('Parça', ARMOR_PIECES, 'piece', o => o.name));
    box.append(row('Biçim', ARMOR_STYLES, 'style', o => o.name, o => skill() < o.skill ? Tt('Demircilik {p1}', { p1: o.skill }) : null));
    if (ARMOR_STYLES.find(x => x.id === arm.style)?.metalMul) box.append(row('Metal', ARMOR_METALS.map(m => ({ ...m, id: m.mat, name: MATERIALS[m.mat].name })), 'metal', o => o.name, o => skill() < o.skill ? Tt('Demircilik {p1}', { p1: o.skill }) : null));
    return box;
  }
  function armorRight() {
    const col = el('div.sk-sm__col.sk-sm__preview');
    const cv = previewCanvas(300);
    const S = ARMOR_STYLES.find(x => x.id === arm.style);
    const metal = S?.metalMul ? arm.metal : null;
    drawArmor(cv, arm.piece, arm.style, metal || arm.metal);
    col.append(cv);
    const cost = armorCost(arm.piece, arm.style, metal), preview = craftArmor(arm.piece, arm.style, metal);
    if (!cost || !preview) { col.append(el('div.sk-sm__err', {}, 'Bir parça ve biçim seç.')); return col; }
    const stats = el('div.sk-sm__stats');
    const rows = [['Parça', ARMOR_PIECES.find(p => p.id === arm.piece).name], ['Zırh', preview.stats.armor], ['Ağırlık', preview.weight + ' kg'], ['Değer', Tt('{p1} altın', { p1: fmt(preview.price) })]];
    for (const [a, b] of rows) stats.append(el('div', {}, el('span.muted', {}, a), el('b', {}, String(b))));
    const lack = Object.entries(cost.materials).filter(([m, n]) => matCount(g, m) < n);
    stats.append(el('div', {}, el('span.muted', {}, 'Malzeme'), el('span', {}, Object.entries(cost.materials).map(([m, n]) => `${n}× ${GOODS[m]?.name || m} (${matCount(g, m)})`).join(', '))));
    const sc = staminaCost(g, smithId, cost.stamina);
    stats.append(el('div', {}, el('span.muted', {}, 'Zorluk'), el('b', { class: cost.difficulty > skill() ? 'neg' : 'pos' }, Tt('{p1} (sen {p2})', { p1: cost.difficulty, p2: skill() }))));
    stats.append(el('div', {}, el('span.muted', {}, 'Dayanıklılık'), el('b', {}, sc)));
    col.append(stats);
    col.append(nameInput('armour', preview));
    col.append(el('button.sk-btn.primary', { disabled: lack.length || stamina(g, smithId) < sc ? true : null, tip: lack.length ? Tt('Eksik: {p1}', { p1: lack.map(([m]) => Tt(GOODS[m]?.name || m)).join(', ') }) : null, onclick: () => forgeArmor(cost, sc, metal, cv) }, Tt('⚒ Biç ve döv')+costTime(HOURS.armour)));
    return col;
  }
  async function forgeArmor(cost, sc, metal, cv) {
    if (P.root.inert || !cv.isConnected) return;
    const r = new RNG(hash(g.day * 37 + g.hour, st.made, hashStr(smithId + 'arm')));
    const fx = perkEffects(g, smithId);
    const edge = (skill() - cost.difficulty) / 60 + (fx.craftQuality || 0) * 4 + r.gauss() * 0.6;
    const q = edge < -1 ? 'crude' : edge < 0.6 ? 'normal' : edge < 1.4 ? 'fine' : edge < 2.2 ? 'masterwork' : 'legendary';
    const cleanName = names.armour.replace(/[<>]/g, '').trim();
    const item = craftArmor(arm.piece, arm.style, metal, { quality: q, name: cleanName || undefined });
    if (!item) return;
    if (cleanName) item.id = item.id + '_' + hashStr(cleanName).toString(36);
    for (const [m, n] of Object.entries(cost.materials)) addMat(g, m, -n);
    spend(g, smithId, sc);
    ITEMS[item.id] = item; (g.player.craftedItems ||= {})[item.id] = item;
    addItem(g, item.id, 1); st.made++;
    giveSkillXp(g, 'smithing', 25 + cost.difficulty, smithId);
    ctx.audio?.sfx?.('hammer'); cv.classList.add('sk-sm__spark');
    const qName = Tt({ crude: 'kaba', normal: 'sağlam', fine: 'özenli', masterwork: 'usta işi', legendary: 'destansı' }[q]);
    await passage(ctx,'armour');
    choice('Tezgâhtan çıktı', Tt('<p><b>{p1}</b>: {p2} bir iş. Zırh {p3}, ağırlık {p4} kg.</p><p class="muted">Piyasa değeri yaklaşık {p5} altın. Heybende.</p>', { p1: esc(item.name), p2: qName, p3: item.stats.armor, p4: item.weight, p5: fmt(item.price) }), [{ label: 'Güzel', value: 1 }]);
    names.armour = ''; draw(); ctx.refresh?.();
  }

  function right() {
    if (tabIndex === 3) return armorRight();
    const col = el('div.sk-sm__col.sk-sm__preview');
    const cv = previewCanvas(360);
    const ids = Object.fromEntries(Object.entries(sel).filter(([, v]) => v));
    drawWeapon(cv, ids);
    col.append(cv);
    const err = Object.keys(ids).length ? validateCraft(Object.values(ids)) : 'Bir ağız ya da baş seç.';
    const cost = err ? null : craftCost(Object.values(ids));
    const preview = err ? null : craftWeapon(Object.values(ids), { quality: 'normal' });
    const stats = el('div.sk-sm__stats');
    if (preview) {
      const S = preview.stats;
      const rows = [['Tür', { '1h': 'Tek el', '2h': 'İki el', polearm: 'Uzun sap' }[preview.type]], ['Kesme', S.swing], ['Saplama', S.thrust], ['Hız', S.speed], ['Menzil', S.reach + ' cm'], ['Ağırlık', preview.weight + ' kg'], ['Güç', Math.round(itemPower(preview))]];
      if (S.block) rows.push(['Savunma', S.block]);
      for (const [a, b] of rows) stats.append(el('div', {}, el('span.muted', {}, a), el('b', {}, String(b))));
      const lack = Object.entries(cost.materials).filter(([m, n]) => matCount(g, m) < n);
      stats.append(el('div', {}, el('span.muted', {}, 'Malzeme'), el('span', {}, Object.entries(cost.materials).map(([m, n]) => `${n}× ${MATERIALS[m].name}`).join(', '))));
      const sc = staminaCost(g, smithId, cost.stamina);
      stats.append(el('div', {}, el('span.muted', {}, 'Zorluk'), el('b', { class: cost.difficulty > skill() ? 'neg' : 'pos' }, Tt('{p1} (sen {p2})', { p1: cost.difficulty, p2: skill() }))));
      stats.append(el('div', {}, el('span.muted', {}, 'Dayanıklılık'), el('b', {}, sc)));
      col.append(stats);
      col.append(nameInput('anvil', preview));
      col.append(el('button.sk-btn.primary', { disabled: lack.length || stamina(g, smithId) < sc ? true : null, tip: lack.length ? Tt('Eksik: {p1}', { p1: lack.map(([m]) => Tt(MATERIALS[m].name)).join(', ') }) : null, onclick: () => forge(ids, cost, sc, cv) }, Tt('⚒ Döv')+costTime(HOURS.forge)));
    } else col.append(el('div.sk-sm__err', {}, err));
    return col;
  }

  async function forge(ids, cost, sc, cv) {
    if (P.root.inert || !cv.isConnected) return;
    const r = new RNG(hash(g.day * 31 + g.hour, st.made, hashStr(smithId)));
    const fx = perkEffects(g, smithId);
    const edge = (skill() - cost.difficulty) / 60 + (fx.craftQuality || 0) * 4 + r.gauss() * 0.6;
    const q = edge < -1 ? 'crude' : edge < 0.6 ? 'normal' : edge < 1.4 ? 'fine' : edge < 2.2 ? 'masterwork' : 'legendary';
    const cleanName = names.anvil.replace(/[<>]/g, '').trim();
    const item = craftWeapon(Object.values(ids), { quality: q, name: cleanName || undefined });
    if (!item) return;
    if (cleanName) item.id = item.id + '_' + hashStr(cleanName).toString(36);
    for (const [m, n] of Object.entries(cost.materials)) addMat(g, m, -n);
    spend(g, smithId, sc);
    ITEMS[item.id] = item; (g.player.craftedItems ||= {})[item.id] = item;
    addItem(g, item.id, 1); st.made++;
    giveSkillXp(g, 'smithing', 30 + cost.difficulty * 1.2, smithId);
    const learned = [unlockFrom(item), skill() > 60 ? unlockFrom(item) : null].filter(Boolean);
    ctx.audio?.sfx?.('hammer');
    cv.classList.add('sk-sm__spark');
    const qName = Tt({ crude: 'kaba', normal: 'sağlam', fine: 'özenli', masterwork: 'usta işi', legendary: 'destansı' }[q]);
    await passage(ctx,'forge');
    choice('Örsten çıktı', Tt('<p><b>{p1}</b>: {p2} bir iş. Kesme {p3}, saplama {p4}, hız {p5}.</p><p class="muted">Piyasa değeri yaklaşık {p6} altın.{p7}</p>', { p1: esc(item.name), p2: qName, p3: item.stats.swing, p4: item.stats.thrust, p5: item.stats.speed, p6: fmt(item.price), p7: learned.length ? ' ' + Tt('Dövdükçe öğrendin: {p1}.', { p1: learned.map(p => Tt(p.name)).join(', ') }) : '' }), [{ label: 'Envantere koy', primary: true }]).then(() => draw());
    names.anvil = '';
  }

  let tabIndex = 2;
  function draw() {
    if (!present(g,g.heroes[smithId])) smithId = g.player.heroId;
    clear(P.body);
    const center = el('div.sk-sm__col');
    const t = tabs([{ label: 'Ocak', render: furnace }, { label: 'Eritme', render: melt }, { label: 'Örs', render: anvil }, { label: 'Zırh Tezgâhı', render: armorBench }], tabIndex, i => { const was = tabIndex; tabIndex = i; if ((was === 3) !== (i === 3)) draw(); });
    center.append(t.el);
    P.body.append(el('div.sk-sm', {}, left(), center, right()));
  }
  draw();
  return P;
}
