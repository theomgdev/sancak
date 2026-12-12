// Tournaments: a 16-entrant bracket of duels with tactics, wagers, a cheering crowd and real prizes.
import { el, panel, toast, fmt, clear, choice } from './ui.js';
import { playerHero, playerClan, addRenown, giveSkillXp, addItem, changeRelation } from '../sim/player.js';
import { RNG, hash, hashStr } from '../core/rng.js';
import { TOURNAMENT_LINES, fill, pickLine } from '../data/flavor.js';
import { makeName } from '../data/cultures.js';
import { ITEMS, ITEM_IDS } from '../data/items.js';

const TACTICS = [
  { id: 'aggr', name: 'Saldırgan', beats: 'cau', desc: 'Ağır darbeler; dikkatli rakibi ezer, dengeli rakibe açık verir.' },
  { id: 'bal', name: 'Dengeli', beats: 'aggr', desc: 'Kalkan ve kılıç; saldırganı yorar, dikkatliye karşı sabırsız.' },
  { id: 'cau', name: 'Dikkatli', beats: 'bal', desc: 'Bekle ve karşıla; dengeliyi tuzağa düşürür, saldırgan karşısında ezilir.' },
];

export function runTournament(ctx, s) {
  const g = ctx.g, me = playerHero(g);
  const period = Math.floor((g.day + (s.tournamentDay || 0)) / 21);
  g.player.lastTournament = s.id + ':' + period;
  const rng = new RNG(hash(hashStr(s.id), period, 5));
  const lords = Object.values(g.parties).filter(p => p.inSettlement === s.id && p.leader).map(p => g.heroes[p.leader]).filter(h => h && !h.female).slice(0, 6);
  const entrants = [{ id: 'me', name: me.name, power: me.power, hero: me, isMe: true }];
  for (const h of lords) entrants.push({ id: h.id, name: h.name, power: h.power || 80, hero: h });
  while (entrants.length < 16) { const tier = rng.int(1, 5); entrants.push({ id: 'x' + entrants.length, name: makeName(rng, rng.chance(0.7) ? s.culture : rng.pick(['steppe', 'north', 'west', 'desert', 'empire', 'forest', 'highland']), false), power: 40 + tier * 22 + rng.int(-10, 15), tier }); }
  rng.shuffle(entrants);
  const prizeGold = Math.round(200 + s.prosperity * 0.06);
  const pool = ITEM_IDS.filter(id => ['1h', '2h', 'polearm', 'body', 'head', 'horse', 'shield'].includes(ITEMS[id].type) && ITEMS[id].tier >= 4 && (!ITEMS[id].culture || ITEMS[id].culture === s.culture));
  const prizeItem = rng.pick(pool.length ? pool : ITEM_IDS);
  return new Promise(resolve => {
    const pn = panel(`${s.name} Turnuvası`, { wide: true, cls: 'sk-tourney', onClose: resolve, sub: `Ödül: ${fmt(prizeGold)} altın ve ${ITEMS[prizeItem].name}` });
    const bracket = el('div.sk-br'), log = el('div.sk-tlog'), controls = el('div.sk-tctl');
    pn.body.append(el('div.sk-tourney__wrap', {}, bracket, el('div.sk-tourney__right', {}, el('div.sk-tourney__prize', {}, el('b', {}, ITEMS[prizeItem].name), el('div.muted', {}, ITEMS[prizeItem].desc || '')), log, controls)));
    let round = 0, alive = entrants.slice(), bet = 0, betOn = null, purse = 0;
    const rounds = [alive.slice()];
    const say = (t, cls = '') => { log.prepend(el('div.sk-tlog__l', { class: cls }, t)); ctx.audio?.sfx && ctx.audio.sfx('crowd'); };
    say(pickLine(rng, TOURNAMENT_LINES.open, { town: s.name, gold: fmt(prizeGold) }), 'big');
    function drawBracket() {
      clear(bracket);
      rounds.forEach((r, i) => bracket.append(el('div.sk-br__col', {}, el('div.sk-br__h', {}, ['Son 16', 'Çeyrek final', 'Yarı final', 'Final', 'Şampiyon'][i]),
        r.map(e => el('div.sk-br__e', { class: (e.isMe ? 'me ' : '') + (rounds[i + 1] && !rounds[i + 1].includes(e) ? 'out' : '') }, e.name)))));
    }
    function duel(a, b, ta, tb) {
      // returns winner; best of exchanges with HP
      let ha = 100, hb = 100; const lines = [];
      const edge = (x, y) => x && y ? (TACTICS.find(t => t.id === x).beats === y ? 1.35 : TACTICS.find(t => t.id === y).beats === x ? 0.75 : 1) : 1;
      const ka = edge(ta, tb), kb = edge(tb, ta);
      for (let i = 0; i < 12 && ha > 0 && hb > 0; i++) {
        const da = Math.max(4, Math.round(rng.float(8, 22) * (a.power / 90) * ka)); const db = Math.max(4, Math.round(rng.float(8, 22) * (b.power / 90) * kb));
        if (rng.chance(0.5 + (a.power - b.power) / 400)) { hb -= da; if (rng.chance(0.4)) lines.push(fill(rng.pick(TOURNAMENT_LINES.hit), { a: b.name })); }
        else { ha -= db; if (rng.chance(0.4)) lines.push(fill(rng.pick(TOURNAMENT_LINES.hit), { a: a.name })); }
      }
      const w = ha > hb ? a : b, l = w === a ? b : a;
      return { w, l, lines, hp: [Math.max(0, ha), Math.max(0, hb)] };
    }
    function nextRound() {
      clear(controls);
      if (alive.length === 1) return finish(alive[0]);
      if (!alive.some(e => e.isMe)) {
        // player out: simulate rest quickly
        const next = []; for (let i = 0; i < alive.length; i += 2) { const r = duel(alive[i], alive[i + 1]); next.push(r.w); }
        alive = next; rounds.push(alive.slice()); round++; drawBracket();
        if (betOn && !alive.includes(betOn)) { betOn = null; }
        return setTimeout(nextRound, 350);
      }
      say(round === 3 ? pickLine(rng, TOURNAMENT_LINES.final, {}) : `${round + 1}. tur başlıyor!`, 'big');
      const idx = alive.findIndex(e => e.isMe); const opp = alive[idx % 2 === 0 ? idx + 1 : idx - 1];
      const odds = Math.max(1.1, Math.min(6, opp.power / Math.max(20, me.power) * 2));
      controls.append(el('div.sk-tctl__opp', {}, `Rakibin: `, el('b', {}, opp.name), el('span.muted', {}, ` · güç ${opp.power} (sen ${me.power})`)),
        el('div.sk-tctl__bet', {}, `Kendine bahis (oran ${odds.toFixed(1)}×): `,
          [0, 50, 150, 400].filter(x => x <= g.player.gold).map(x => el('button.sk-btn.small' + (bet === x ? '.primary' : ''), { onclick: e => { bet = x; controls.querySelectorAll('.sk-tctl__bet button').forEach(b => b.classList.remove('primary')); e.target.classList.add('primary'); } }, x ? fmt(x) : 'Yok'))),
        el('div.sk-tctl__tac', {}, TACTICS.map(t => el('button.sk-btn', { tip: t.desc, onclick: () => fightRound(opp, t.id, odds) }, t.name))));
    }
    function fightRound(opp, tac, odds) {
      clear(controls);
      const oppTac = rng.pick(TACTICS).id;
      const stake = Math.min(bet, g.player.gold); g.player.gold -= stake;
      const meE = alive.find(e => e.isMe);
      meE.power = playerHero(g).power;
      const r = duel(meE, opp, tac, oppTac);
      say(fill(rng.pick(TOURNAMENT_LINES.round), { round: round + 1, a: meE.name, b: opp.name }));
      say(`${opp.name} ${TACTICS.find(t => t.id === oppTac).name.toLowerCase()} bir duruş aldı.`, 'muted');
      r.lines.slice(0, 3).forEach((l, i) => setTimeout(() => say(l), 250 * (i + 1)));
      setTimeout(() => {
        const won = r.w === meE;
        say(won ? fill(rng.pick(TOURNAMENT_LINES.win), { a: meE.name }) : fill(rng.pick(TOURNAMENT_LINES.down), { a: meE.name }), won ? 'good' : 'bad');
        giveSkillXp(g, ['oneHanded', 'twoHanded', 'polearm'].sort((a, b) => me.skills[b] - me.skills[a])[0], 90); giveSkillXp(g, 'athletics', 40);
        if (stake) { if (won) { const pay = Math.round(stake * odds); g.player.gold += pay; purse += pay - stake; say(`Bahsini kazandın: +${fmt(pay)} altın`, 'good'); } else { purse -= stake; say(`Bahsin gitti: −${fmt(stake)} altın`, 'bad'); } }
        if (opp.hero && !won) changeRelation(g, opp.hero, 1);
        // rest of round
        const next = []; for (let i = 0; i < alive.length; i += 2) { const a = alive[i], b = alive[i + 1]; if (a.isMe || b.isMe) next.push(r.w); else next.push(duel(a, b).w); }
        alive = next; rounds.push(alive.slice()); round++; bet = 0; drawBracket();
        if (!won) { me.hp = Math.max(25, me.hp - 15); addRenown(g, round); controls.append(el('button.sk-btn', { onclick: () => nextRound() }, 'Turnuvayı izle')); }
        else controls.append(el('button.sk-btn.primary', { onclick: () => nextRound() }, round >= 4 ? 'Ödül töreni' : 'Sonraki tur'));
      }, 1100);
    }
    function finish(champ) {
      clear(controls);
      if (champ.isMe) {
        g.player.gold += prizeGold; addItem(g, prizeItem); addRenown(g, 25);
        g.player.stats.tournaments = (g.player.stats.tournaments || 0) + 1;
        g.chronicle(`${me.name}, ${s.name} turnuvasını kazandı!`);
        say(`Şampiyon: ${me.name}! ${fmt(prizeGold)} altın ve ${ITEMS[prizeItem].name} senin!`, 'big good');
        for (const h of lords) changeRelation(g, h, 2);
        toast(`${s.name} turnuvasının şampiyonu oldun!`, 'good');
      } else { say(`Şampiyon: ${champ.name}!`, 'big'); g.chronicle(`${champ.name}, ${s.name} turnuvasını kazandı.`); }
      rounds.push([champ]); drawBracket();
      controls.append(el('button.sk-btn.primary', { onclick: () => pn.close() }, 'Meydandan ayrıl'));
    }
    drawBracket(); nextRound();
  });
}
