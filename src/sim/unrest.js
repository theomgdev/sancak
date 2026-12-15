// A five-day dispute over a fief. The crowd supports a local claimant,
// never the distant patron who paid to stir it up.
import { t } from '../i18n/index.js';
import { releaseGovernor } from './fief.js';
import { changeRelation, playerParty, addTrait } from './player.js';

export function claimant(g, s) {
  const realm = g.kingdomOfSettlement(s);
  const realms = [...new Set([g.kingdoms[s.realmOrigin], realm])];
  for (const k of realms) {
    if (!k?.alive) continue;
    const candidates = k.clans.map(id => g.clans[id]).filter(c => c && c.kingdom === k.id &&
      c.id !== s.owner && c.id !== g.player.clan && g.heroes[c.leader]?.alive);
    if (candidates.length) return candidates.sort((a,b) => a.fiefs.length - b.fiefs.length)[0];
  }
  return null;
}
function announce(g, s, text) {
  g.chronicle(text);
  g.notify(text, 'war', { type: 'clan' }, s.owner === g.player.clan);
}
function start(g, s, patron) {
  const c = claimant(g, s);
  if (!c) return false;
  s.revolt = { owner: s.owner, claimant: c.id, until: g.day + 5, patron };
  announce(g, s, patron ? t('{town} halkı {clan} için ayaklandı. Beş gün direnirse kapılar açılacak.', { town: s.name, clan: c.name })
    : t('{town} halkı {clan} için ayaklandı. Beş gün içinde sadakati 35’e çıkar.', { town: s.name, clan: c.name }));
  return true;
}

export function revoltOptions(g, s) {
  if (!s || !['town','castle'].includes(s.kind) || s.siege || s.truceUntil > g.day || !s.owner) return [];
  const own = s.owner === g.player.clan, realm = g.kingdomOfSettlement(s);
  const pp = playerParty(g);
  if (!pp) return [];
  const near = Math.hypot(pp.x - s.x, pp.y - s.y) <= 120;
  const options = [];
  if (s.revolt) {
    if (s.revolt.owner !== s.owner) return [];
    if (own || (realm && realm.id === g.playerKingdomId() && !g.player.mercenaryOf)) {
      options.push({ id: 'relief', name: 'Ambarları aç', price: 460, effect: 'Sadakat en az 42 olur.' });
      if (near) options.push({ id: 'suppress', name: 'İsyanı bastır', price: 160, effect: 'Asayiş +12, refah −100, merhamet −3.' });
    }
  } else if (!own && near && s.loyalty < 50 && realm && realm.id !== g.playerKingdomId() && claimant(g, s)) {
    options.push({ id: 'incite', name: 'İsyan çıkar', price: 850, effect: 'Sadakat −22, sahibiyle ilişki −20, onur −4.' });
  }
  return options;
}

export function intervene(g, s, action) {
  const opt = revoltOptions(g, s).find(x => x.id === action);
  if (!opt || g.player.gold < opt.price) return false;
  if (action === 'incite') {
    if (!start(g, s, true)) return false;
    s.loyalty = Math.max(0, s.loyalty - 22);
    const head = g.heroes[g.clans[s.owner]?.leader];
    if (head) changeRelation(g, head, -20);
    addTrait(g, 'honor', -4);
  } else {
    if (action === 'suppress') {
      s.security = Math.min(100, (s.security ?? 50) + 12);
      s.prosperity = Math.max(500, (s.prosperity || 600) - 100);
      s.loyalty = Math.max(26, s.loyalty);
      addTrait(g, 'mercy', -3);
    } else s.loyalty = Math.max(42, s.loyalty);
    settle(g, s);
  }
  g.player.gold -= opt.price;
  return true;
}
function settle(g, s) {
  delete s.revolt;
  s.truceUntil = g.day + 42;
  announce(g, s, t('{town} sokakları duruldu.', { town: s.name }));
}

export function revoltDay(sim, s) {
  const g = sim.g, r = s.revolt;
  if (!r) {
    // Give players a warning well before the town changes hands.
    if (s.loyalty < 16 && !s.siege && !(s.truceUntil > g.day) && s.owner === g.player.clan) start(g, s, false);
    return;
  }
  const c = g.clans[r.claimant], old = g.kingdomOfSettlement(s);
  if (s.owner !== r.owner || !c || !g.heroes[c.leader]?.alive || !g.kingdomOfClan(c.id)?.alive || s.loyalty >= 35) {
    settle(g, s); return;
  }
  if (s.siege) { r.until++; return; }
  if (r.until > g.day) return;
  if (s.governor) releaseGovernor(g, s);
  delete s.revolt;
  s.truceUntil = g.day + 42;
  g.setOwner(s, c);
  s.loyalty = 44;
  s.security = Math.max(15, (s.security ?? 50) - 15);
  announce(g, s, t('{town} kapılarını {clan} hanesine açtı.', { town: s.name, clan: c.name }));
  if (old && old.id !== c.kingdom) sim.checkKingdomDeath(old);
}
