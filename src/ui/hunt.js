import { passage } from './rest.js';
// The hunt card: what the ground holds, the odds, half a day gone, and what came home.
import { t as Tt } from '../i18n/index.js';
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
    : Tt('<p>{p1} {p2} izleri var. Yarım gün sürer; bölük olduğu yerde bekler.</p>', { p1: BIOME_TR[biome] ? BIOME_TR[biome][0].toUpperCase() + BIOME_TR[biome].slice(1) : 'Burada', p2: G.prey.slice(0, 2).join(' ve ') });
  const notes = [
    `${SEASON_WORD[g.season]}: ${g.season === 'winter' ? 'av seyrek' : g.season === 'autumn' ? 'av semiz ve bol' : 'av olağan'}.`,
    left < 0.95 ? Tt('Bu yöre yakın zamanda avlandı; av ürkmüş ({p1}%).', { p1: Math.round(left * 100) }) : null,
    sk.who ? Tt('{p1} izi senden iyi sürer; o önden gidecek.', { p1: sk.who.name }) : null,
    hasDog(g) ? Tt('{p1} burnunu yere dayamış, sabırsızlanıyor.', { p1: g.player.dog.name }) : null,
  ].filter(Boolean);
  const html = Tt('{p1}<p class="muted">{p2}</p><p>Bir şey getirme şansın: <b>%{p3}</b>. Getirisi bir iki günlük erzak; ticaretin yerini tutmaz.</p>', { p1: lead, p2: notes.join(' '), p3: Math.round(odds.p * 100) });
  const v = await choice(G.fish ? 'Balık tut' : 'Avlan', html, [
    { label: G.fish ? Tt('Ağları at ({p1} saat)', { p1: HUNT_HOURS }) : Tt('Ava çık ({p1} saat)', { p1: HUNT_HOURS }), value: 1, primary: true },
    { label: 'Vazgeç', value: 0 },
  ], { cls: 'sk-enc' });
  if (!v) return;
  const spent=await passage(ctx,G.fish?'fish':'hunt',HUNT_HOURS,{save:false});
  if(spent?.interrupt || !h.alive) return;
  const r = hunt(g, p, biome, sk.value, undefined, odds);
  if (!r) return;
  giveSkillXp(g, 'scouting', r.ok ? 40 : 20, sk.who ? sk.who.id : h.id);
  if (!r.fish) giveSkillXp(g, 'bow', 15);
  if (r.hurt) h.hp = Math.max(10, (h.hp ?? 100) - r.hurt);
  const got = Object.entries(r.goods).map(([gid, n]) => `${n} ${GOODS[gid]?.name.toLowerCase() || gid}`).join(', ');
  let text;
  if (r.ok) text = r.fish ? `<p>Ağlar dolu çıktı. Akşam ateşte balık kızarıyor.</p>` : Tt('<p>Bir {p1} vurdunuz. Adamlar sırığa bağlayıp ordugâha taşıyor.</p>', { p1: r.prey });
  else text = r.fish ? '<p>Su durgun, balık nazlı. Eller boş döndünüz.</p>' : Tt('<p>Yarım gün {p1} izi sürdünüz ama av hep bir adım öndeydi. Eller boş döndünüz.</p>', { p1: r.prey });
  if (got) text += `<p>Heybeye: <b>${got}</b>.</p>`;
  if (r.hurt) text += Tt('<p class="muted">Köşeye sıkışan bir yaban hayvanı seni yaraladı (−{p1} can).</p>', { p1: r.hurt });
  if (r.dogHurt) text += Tt('<p class="muted">{p1} önüne atıldı; bacağı sarılı ama kuyruğunu sallıyor.</p>', { p1: g.player.dog.name });
  ctx.refresh?.(); ctx.save?.();
  await choice(r.ok ? 'Av döndü' : 'Boş dönüş', text, [{ label: 'Ordugâha dön', primary: true }], { cls: 'sk-enc' });
}
