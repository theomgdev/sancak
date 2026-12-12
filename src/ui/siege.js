// Player sieges: camp, engines, starvation, assault (auto-resolved with siege rules), capture.
import { el, choice, toast, fmt } from './ui.js';
import { playerHero, playerParty, playerClan, giveSkillXp, addRenown, addTrait } from '../sim/player.js';
import { healthyCount, troopCount, addTroops } from '../sim/game.js';
import { MILITIA } from '../data/troops.js';
import { fight } from './encounter.js';

const ENGINES = [
  { id: 'ladders', name: 'Merdivenler', days: 1, max: 8, step: 4, desc: 'Ucuz ve hızlı; ama surlara tırmanan ilk adam ölür.' },
  { id: 'ram', name: 'Koçbaşı', days: 2, max: 1, step: 1, desc: 'Kapıyı kırar, piyadeyi avluya döker.' },
  { id: 'towers', name: 'Kuşatma kulesi', days: 3, max: 2, step: 1, desc: 'Askerleri ok yağmurundan korur, burçlara köprü kurar.' },
  { id: 'trebuchets', name: 'Mancınık', days: 3, max: 3, step: 1, desc: 'Her gün surları dövüp gediği büyütür.' },
];

export async function beginPlayerSiege(ctx, s) {
  const g = ctx.g, p = playerParty(g);
  if (!s.siege) {
    s.siege = { by: p.id, byPlayer: true, kingdom: g.playerKingdomId(), start: g.day * 24 + g.hour, progress: 0, engines: { ladders: 0, ram: false, towers: 0, trebuchets: 0 }, wallHp: 1 };
    p.besieging = s.id;
    g.chronicle(`${playerHero(g).name}, ${s.name} kuşatmasına başladı.`);
    g.notify(`${s.name} kuşatıldı.`, 'war', { type: 'settlement', id: s.id });
  }
  return siegeCamp(ctx, s);
}

function garrisonCount(s) { return s.garrison.reduce((a, t) => a + t.count, 0) + Math.round(s.militia || 0); }

async function siegeCamp(ctx, s) {
  const g = ctx.g, p = playerParty(g), me = playerHero(g);
  const sg = s.siege;
  while (s.siege && s.siege.byPlayer) {
    const eng = sg.engines;
    const days = Math.floor((g.day * 24 + g.hour - sg.start) / 24);
    const txt = `<p>Kuşatmanın ${days + 1}. günü. ${s.name} surları ${'▮'.repeat(s.wallLevel || 1)} · Sur sağlamlığı %${Math.round(sg.wallHp * 100)}</p>
      <p>Savunanlar: <b>${fmt(garrisonCount(s))}</b> kişi · Erzak: ${fmt(Math.round(s.foodStock || 0))} · Senin bölüğün: <b>${fmt(healthyCount(p))}</b> sağlam asker</p>
      <p class="muted">Kuşatma aletleri: ${eng.ladders} merdiven · ${eng.ram ? 'koçbaşı hazır' : 'koçbaşı yok'} · ${eng.towers} kule · ${eng.trebuchets} mancınık</p>`;
    const opts = [];
    for (const e of ENGINES) {
      const have = e.id === 'ram' ? (eng.ram ? 1 : 0) : eng[e.id];
      if (have >= e.max) continue;
      const d = Math.max(1, Math.round(e.days * (1 - (me.skills.engineering || 0) / 400)));
      opts.push({ label: `${e.name} inşa et (${d} gün)`, value: 'b:' + e.id, tip: e.desc });
    }
    opts.push({ label: 'Bir gün bekle, kuşatmayı sıkılaştır', value: 'wait' });
    opts.push({ label: 'Saldırı emri ver!', value: 'assault', primary: true, disabled: eng.ladders < 2 && !eng.ram && !eng.towers });
    opts.push({ label: 'Kuşatmayı kaldır', value: 'lift', danger: true });
    const v = await choice(`${s.name} kuşatması`, txt, opts, { cls: 'sk-siege' });
    if (v == null) return;
    if (v.startsWith && v.startsWith('b:')) {
      const e = ENGINES.find(x => x.id === v.slice(2));
      const d = Math.max(1, Math.round(e.days * (1 - (me.skills.engineering || 0) / 400)));
      for (let i = 0; i < d; i++) passDay(ctx, s);
      if (e.id === 'ram') eng.ram = true; else eng[e.id] = Math.min(e.max, eng[e.id] + e.step);
      giveSkillXp(g, 'engineering', 80 * d);
      toast(`${e.name} hazır.`, 'good');
    } else if (v === 'wait') passDay(ctx, s);
    else if (v === 'lift') { s.siege = null; p.besieging = null; toast('Kuşatmayı kaldırdın.'); return; }
    else if (v === 'assault') { await assault(ctx, s); return; }
    if (!s.siege) return;
  }
}
function passDay(ctx, s) {
  const g = ctx.g, p = playerParty(g), sg = s.siege;
  for (let h = 0; h < 24; h += 4) { g.player.safeUntil = g.day * 24 + g.hour + 5; ctx.sim.advance(4); }
  s.foodStock = Math.max(0, (s.foodStock || 0) - Math.max(4, garrisonCount(s) * 0.08));
  if (s.foodStock <= 0) { for (const t of s.garrison) t.count = Math.max(0, t.count - Math.ceil(t.count * 0.06)); s.militia = Math.max(0, (s.militia || 0) * 0.9); toast(`${s.name} açlıktan kırılıyor!`, 'war'); }
  sg.wallHp = Math.max(0.15, sg.wallHp - 0.06 * (sg.engines.trebuchets || 0));
  ctx.refresh();
}
async function assault(ctx, s) {
  const g = ctx.g, p = playerParty(g), sg = s.siege;
  const k = g.kingdomOfSettlement(s);
  const fake = g.makeParty('garrison', s.x, s.y, { home: s.id, name: `${s.name} garnizonu`, kingdom: k?.id, clan: s.owner });
  for (const t of s.garrison) fake.troops.push({ ...t });
  if (s.militia > 0) addTroops(fake, MILITIA.spear, Math.round(s.militia * 0.6)), addTroops(fake, MILITIA.archer, Math.round(s.militia * 0.4));
  fake.gold = Math.round(s.prosperity * 0.05);
  const res = await fight(ctx, fake, 'player', { siege: { wallLevel: s.wallLevel || 1, wallHp: sg.wallHp, engines: { ...sg.engines }, defenderAdvantage: 0.25 } });
  g.removeParty(fake);
  // survivors back to garrison
  const mil = new Set([MILITIA.spear, MILITIA.archer]);
  s.garrison = fake.troops.filter(t => !mil.has(t.id) && t.count > 0).map(t => ({ ...t }));
  s.militia = fake.troops.filter(t => mil.has(t.id)).reduce((a, t) => a + t.count, 0);
  if (res?.winner === 'attacker') {
    ctx.sim.captureSettlement(p, s, true);
    addRenown(g, s.kind === 'town' ? 60 : 35);
    const v = await choice(`${s.name} düştü!`, `<p>Sancağın ${s.name} burçlarında dalgalanıyor. Halk kapılarını kapatmış, ne yapacağını bekliyor.</p>`, [
      { label: 'Halka dokunma, düzeni sağla', value: 'mercy', primary: true }, { label: 'Askerlere üç gün yağma izni ver', value: 'sack', danger: true }]);
    if (v === 'sack') { const gold = Math.round(s.prosperity * 0.4); g.player.gold += gold; s.prosperity = Math.round(s.prosperity * 0.7); s.loyalty = 5; addTrait(g, 'mercy', -15); p.morale = Math.min(100, p.morale + 15); toast(`Yağmadan ${fmt(gold)} altın toplandı.`, 'war'); }
    else { addTrait(g, 'mercy', 8); s.loyalty = 40; }
    if (!g.playerKingdomId()) g.notify('Bağımsız bir hanedan olarak toprak tuttun. Bir krallık ilan etmek için Hanedan ekranına bak.', 'good', { type: 'clan' });
    ctx.markSettlementsDirty && ctx.markSettlementsDirty();
  } else if (s.siege) {
    toast('Saldırı püskürtüldü.', 'war');
    if (healthyCount(p) >= 6) return siegeCamp(ctx, s);
    s.siege = null; p.besieging = null;
  }
}
