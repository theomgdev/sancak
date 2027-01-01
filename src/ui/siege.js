import { passage } from './rest.js';
// Player sieges: camp, engines, starvation, assault (auto-resolved with siege rules), capture.
import { t as Tt, locale } from '../i18n/index.js';
import { openCivilians } from './civilians.js';
import { el, choice, toast, fmt } from './ui.js';
import { playerHero, playerParty, playerClan, giveSkillXp, addRenown, addTrait, perkEffects, roleHolder } from '../sim/player.js';
import { healthyCount } from '../sim/game.js';
import { fieldArmy, armyMembers } from '../sim/army.js';
import { MILITIA } from '../data/troops.js';
import { fight, openEncounter } from './encounter.js';

const ENGINES = [
  { id: 'ladders', name: 'Merdivenler', days: 1, max: 8, step: 4, desc: 'Ucuz ve hızlı; ama surlara tırmanan ilk adam ölür.' },
  { id: 'ram', name: 'Koçbaşı', days: 2, max: 1, step: 1, desc: 'Kapıyı kırar, piyadeyi avluya döker.' },
  { id: 'towers', name: 'Kuşatma kulesi', days: 3, max: 2, step: 1, desc: 'Askerleri ok yağmurundan korur, burçlara köprü kurar.' },
  { id: 'trebuchets', name: 'Mancınık', days: 3, max: 3, step: 1, desc: 'Her gün surları dövüp gediği büyütür.' },
];

import { breachAgainst } from '../sim/pacts.js';
export async function beginPlayerSiege(ctx, s) {
  const g = ctx.g, p = playerParty(g);
  if (!s.siege) {
    breachAgainst(g,g.kingdomOfSettlement(s)?.id);
    s.siege = { by: p.id, byPlayer: true, kingdom: g.playerKingdomId(), start: g.day * 24 + g.hour, progress: 0, engines: { ladders: 0, ram: false, towers: 0, trebuchets: 0 }, wallHp: 1 };
    p.besieging = s.id;
    g.chronicle(Tt('{p1}, {p2} kuşatmasına başladı.', { p1: playerHero(g).name, p2: s.name }));
    g.notify(Tt('{p1} kuşatıldı.', { p1: s.name }), 'war', { type: 'settlement', id: s.id });
  }
  return siegeCamp(ctx, s);
}

function defenders(sim,s) {
  return healthyCount({troops:s.garrison}) + Math.round(s.militia || 0) +
    sim.stationedLords(s).reduce((n,q) => n+healthyCount(q),0);
}

function engineBuildDays(g, baseDays) {
  const eng = roleHolder(g, 'engineer')?.skills?.engineering || 0;
  const spd = 1 + Math.max(0, perkEffects(g).siegeSpeed || 0);
  return Math.max(1, Math.round(baseDays * (1 - Math.min(0.65, eng / 400)) / spd));
}

async function siegeCamp(ctx, s) {
  const g = ctx.g, p = playerParty(g);
  const sg = s.siege;
  while (s.siege && s.siege.byPlayer) {
    const eng = sg.engines;
    const days = Math.floor((g.day * 24 + g.hour - sg.start) / 24);
    let txt = Tt(`<p>Kuşatmanın {p1}. günü. {p2} surları {p3} · Sur sağlamlığı %{p4}</p>
      <p>Savunanlar: <b>{p5}</b> kişi · Erzak: {p6} · Senin bölüğün: <b>{p7}</b> sağlam asker</p>
      <p class="muted">Kuşatma aletleri: {p8} merdiven · {p9} · {p10} kule · {p11} mancınık</p>`, { p1: days + 1, p2: s.name, p3: '▮'.repeat(s.wallLevel || 1), p4: Math.round(sg.wallHp * 100), p5: fmt(defenders(ctx.sim,s)), p6: fmt(Math.round(s.foodStock || 0)), p7: fmt(healthyCount(p)), p8: eng.ladders, p9: eng.ram ? 'koçbaşı hazır' : 'koçbaşı yok', p10: eng.towers, p11: eng.trebuchets });
    const banners = armyMembers(g);
    if (banners.length) {
      const ready = fieldArmy(g);
      const men = fmt(ready.reduce((n,q) => n + healthyCount(q),0));
      txt += locale().startsWith('en')
        ? `<p>Reinforcements in camp: <b>${men}</b> fit soldiers · ${ready.length}/${banners.length} banners</p>`
        : `<p>Kamptaki takviye: <b>${men}</b> sağlam asker · ${ready.length}/${banners.length} sancak</p>`;
    }
    const opts = [];
    for (const e of ENGINES) {
      const have = e.id === 'ram' ? (eng.ram ? 1 : 0) : eng[e.id];
      if (have >= e.max) continue;
      const d = engineBuildDays(g, e.days);
      const label = locale().startsWith('en')
        ? `Build ${Tt(e.name).toLowerCase()} (${d} ${d === 1 ? 'day' : 'days'})`
        : Tt('{p1} inşa et ({p2} gün)', { p1: e.name, p2: d });
      opts.push({ label, value: 'b:' + e.id, tip: e.desc });
    }
    opts.push({ label: locale().startsWith('en') ? 'Siege council · Civilian relief' : 'Kuşatma divanı · Halka yardım', value: 'council' });
    opts.push({ label: 'Bir gün bekle, kuşatmayı sıkılaştır', value: 'wait' });
    opts.push({ label: 'Saldırı emri ver!', value: 'assault', primary: true, disabled: eng.ladders < 2 && !eng.ram && !eng.towers });
    opts.push({ label: 'Kuşatmayı kaldır', value: 'lift', danger: true });
    const v = await choice(Tt('{p1} kuşatması', { p1: s.name }), txt, opts, { cls: 'sk-siege', locked: true });
    if (v == null || v === 'lift') { ctx.sim.endSiege(s); toast('Kuşatmayı kaldırdın.'); return; }
    if (v.startsWith && v.startsWith('b:')) {
      const e = ENGINES.find(x => x.id === v.slice(2));
      const d = engineBuildDays(g, e.days);
      let interrupted = false;
      for (let i = 0; i < d; i++) {
        const res = await passDay(ctx, s,'build');
        if (res?.lifted) return;
        if (res?.relief) { interrupted = true; break; }
        if (!s.siege) return;
      }
      if (!interrupted && s.siege === sg) {
        if (e.id === 'ram') eng.ram = true; else eng[e.id] = Math.min(e.max, eng[e.id] + e.step);
        const engineer = roleHolder(g, 'engineer') || playerHero(g);
        giveSkillXp(g, 'engineering', 80 * d, engineer.id);
        toast(locale().startsWith('en') && e.id === 'ladders' ? 'The ladders are ready.' : Tt('{p1} hazır.', { p1: Tt(e.name) }), 'good');
      }
    } else if (v === 'council') { await openCivilians(ctx, s); }
    else if (v === 'wait') { if ((await passDay(ctx, s))?.lifted) return; }
    else if (v === 'assault') { await assault(ctx, s); return; }
    if (s.siege !== sg || p.besieging !== s.id) return;
    ctx.save?.();
    ctx.save?.();
  }
}
async function passDay(ctx, s, kind='siege') {
  const g = ctx.g, p = playerParty(g), sg = s.siege;
  const spent = await passage(ctx,kind,24,{safe:false,save:false,handle:true,place:s.name,
    stop:()=>s.siege!==sg || p.besieging!==s.id});
  const intr=spent?.interrupt;
  if (intr?.type === 'encounter' && g.parties[intr.party]) {
      toast(Tt('{p1} kuşatma kampına saldırdı!', { p1: g.parties[intr.party].name || 'Düşman' }), 'war');
      await openEncounter(ctx, intr.party, true);
      // If player was captured, fled away from siege, or lost their party, lift the siege cleanly
      if (!s.siege || healthyCount(p) < 4 || Math.hypot(p.x - s.x, p.y - s.y) > 16) {
        if (s.siege === sg) ctx.sim.endSiege(s);
        p.besieging = null;
      }
      ctx.refresh();
      return { relief: intr.party };
    }
  if (intr) { ctx.handleInterrupt?.(intr); return {relief:true}; }
  if (!playerHero(g).alive || s.siege!==sg || p.besieging!==s.id) return {lifted:true};
  if (sg.starving) toast(Tt('{p1} açlıktan kırılıyor!', { p1: s.name }), 'war');
  const eng = roleHolder(g, 'engineer')?.skills?.engineering || 0;
  const spd = 1 + Math.max(0, perkEffects(g).siegeSpeed || 0);
  sg.wallHp = Math.max(0.15, sg.wallHp - 0.06 * (sg.engines.trebuchets || 0) * (1 + eng / 500) * spd);
  ctx.refresh();
  return null;
}
async function assault(ctx, s) {
  const g = ctx.g, p = playerParty(g), sg = s.siege;
  const k = g.kingdomOfSettlement(s);
  const fake = g.makeParty('garrison', s.x, s.y, { home: s.id, name: `${s.name} garnizonu`, kingdom: k?.id, clan: s.owner });
  for (const t of s.garrison) fake.troops.push({ ...t });
  const militia = Math.round(s.militia || 0), spears = Math.round(militia * .6);
  for (const [id,count] of [[MILITIA.spear,spears],[MILITIA.archer,militia-spears]]) {
    if (count) fake.troops.push({id,count,wounded:0,xp:0,levy:true});
  }
  fake.gold = Math.round(s.prosperity * 0.05);
  const res = await fight(ctx, fake, 'player', { siege: { wallLevel: s.wallLevel || 1, wallHp: sg.wallHp, engines: { ...sg.engines }, defenderAdvantage: 0.25 } });
  if(g.parties[fake.id]) g.removeParty(fake);
  // survivors back to garrison
  s.garrison = fake.troops.filter(t => !t.levy && t.count > 0).map(t => ({ ...t }));
  s.militia = fake.troops.filter(t => t.levy).reduce((a,t) => a + t.count - t.wounded,0);
  if (res?.winner === 'attacker') {
    ctx.sim.captureSettlement(p, s, true);
    addRenown(g, s.kind === 'town' ? 60 : 35);
    const v = sg.civilians?.safe ? 'mercy' : await choice(Tt('{p1} düştü!', { p1: s.name }), Tt('<p>Sancağın {p1} burçlarında dalgalanıyor. Halk kapılarını kapatmış, ne yapacağını bekliyor.</p>', { p1: s.name }), [
      { label: 'Halka dokunma, düzeni sağla', value: 'mercy', primary: true }, { label: 'Askerlere üç gün yağma izni ver', value: 'sack', danger: true }]);
    if (v === 'sack') { const gold = Math.round(s.prosperity * 0.4); g.player.gold += gold; s.prosperity = Math.round(s.prosperity * 0.7); s.loyalty = 5; addTrait(g, 'mercy', -15); p.morale = Math.min(100, p.morale + 15); toast(Tt('Yağmadan {p1} altın toplandı.', { p1: fmt(gold) }), 'war'); }
    else { addTrait(g, 'mercy', 8); s.loyalty = sg.civilians?.safe ? 45 : 40; }
    if (!g.playerKingdomId()) g.notify('Bağımsız bir hanedan olarak toprak tuttun. Bir krallık ilan etmek için Hanedan ekranına bak.', 'good', { type: 'clan' }, true);
    ctx.markSettlementsDirty && ctx.markSettlementsDirty();
    await passage(ctx,v==='sack'?'raid':'battle',v==='sack'?72:1,{place:s.name});
  } else if (s.siege) {
    if (healthyCount(p)>0) await passage(ctx,'battle',1,{place:s.name,save:false});
    toast('Saldırı püskürtüldü.', 'war');
    if (s.siege !== sg || p.besieging !== s.id) return;
    if (healthyCount(p) >= 6) { ctx.save?.(); return siegeCamp(ctx, s); }
    ctx.sim.endSiege(s);
  }
}
