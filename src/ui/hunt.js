// The hunt card: what the ground holds, the odds, half a day gone, and what came home.
import { choice, toast } from './ui.js';
import { playerParty, playerHero, giveSkillXp, biomeHere } from '../sim/player.js';
import { canHunt, huntOdds, hunt, HUNT_HOURS, GAME, hasDog } from '../sim/hunt.js';
import { GOODS } from '../data/goods.js';
import { bandSkill } from '../sim/livelihood.js';

const BIOME_TR = { plains: 'ovada', steppe: 'bozkırda', desert: 'çölde', oasis: 'vahada', forest: 'ormanda', taiga: 'taygada', snow: 'karlı topraklarda', marsh: 'bataklıkta', hills: 'tepelerde', mountain: 'dağlarda', beach: 'kıyıda', river: 'nehir kıyısında' };
const SEASON_WORD = { spring: 'İlkbahar', summer: 'Yaz', autumn: 'Güz', winter: 'Kış' };

export async function openHunt(ctx) {
  const g = ctx.g, p = playerParty(g), h = playerHero(g), biome = biomeHere(g, p);
  const can = canHunt(g, p, biome);
  if (!can.ok) { toast(can.why, 'war'); return; }
  const G = GAME[biome], sk = bandSkill(g, 'scouting');
  const odds = huntOdds(g, p, biome, sk.value);
  const left = odds.rows.find(r => r[0] === 'Kalan av')[1];
  const lead = G.fish
    ? `<p>Su kenarındasın. Oltalar, ağlar; şanslıysan akşama tava dolusu balık.</p>`
    : `<p>${BIOME_TR[biome] ? BIOME_TR[biome][0].toUpperCase() + BIOME_TR[biome].slice(1) : 'Burada'} ${G.prey.slice(0, 2).join(' ve ')} izleri var. Yarım gün sürer; bölük olduğu yerde bekler.</p>`;
  const notes = [
    `${SEASON_WORD[g.season]}: ${g.season === 'winter' ? 'av seyrek' : g.season === 'autumn' ? 'av semiz ve bol' : 'av olağan'}.`,
    left < 0.95 ? `Bu yöre yakın zamanda avlandı; av ürkmüş (${Math.round(left * 100)}%).` : null,
    sk.who ? `${sk.who.name} izi senden iyi sürer; o önden gidecek.` : null,
    hasDog(g) ? `${g.player.dog.name} burnunu yere dayamış, sabırsızlanıyor.` : null,
  ].filter(Boolean);
  const html = `${lead}<p class="muted">${notes.join(' ')}</p><p>Bir şey getirme şansın: <b>%${Math.round(odds.p * 100)}</b>. Getirisi bir iki günlük erzak; ticaretin yerini tutmaz.</p>`;
  const v = await choice(G.fish ? 'Balık tut' : 'Avlan', html, [
    { label: G.fish ? `Ağları at (${HUNT_HOURS} saat)` : `Ava çık (${HUNT_HOURS} saat)`, value: 1, primary: true },
    { label: 'Vazgeç', value: 0 },
  ], { cls: 'sk-enc' });
  if (!v) return;
  const step = 2;
  for (let t = 0; t < HUNT_HOURS; t += step) { g.player.safeUntil = g.day * 24 + g.hour + 3; ctx.sim.advance(step); }
  const r = hunt(g, p, biome, sk.value);
  giveSkillXp(g, 'scouting', r.ok ? 40 : 20, sk.who ? sk.who.id : h.id);
  if (!r.fish) giveSkillXp(g, 'bow', 15);
  if (r.hurt) h.hp = Math.max(10, (h.hp ?? 100) - r.hurt);
  const got = Object.entries(r.goods).map(([gid, n]) => `${n} ${GOODS[gid]?.name.toLowerCase() || gid}`).join(', ');
  let text;
  if (r.ok) text = r.fish ? `<p>Ağlar dolu çıktı. Akşam ateşte balık kızarıyor.</p>` : `<p>Bir ${r.prey} vurdunuz. Adamlar sırığa bağlayıp ordugâha taşıyor.</p>`;
  else text = r.fish ? '<p>Su durgun, balık nazlı. Eller boş döndünüz.</p>' : `<p>Yarım gün ${r.prey} izi sürdünüz ama av hep bir adım öndeydi. Eller boş döndünüz.</p>`;
  if (got) text += `<p>Heybeye: <b>${got}</b>.</p>`;
  if (r.hurt) text += `<p class="muted">Köşeye sıkışan bir yaban hayvanı seni yaraladı (−${r.hurt} can).</p>`;
  if (r.dogHurt) text += `<p class="muted">${g.player.dog.name} önüne atıldı; bacağı sarılı ama kuyruğunu sallıyor.</p>`;
  ctx.refresh?.();
  await choice(r.ok ? 'Av döndü' : 'Boş dönüş', text, [{ label: 'Ordugâha dön', primary: true }], { cls: 'sk-enc' });
}
