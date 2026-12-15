// Tournaments: a 16-entrant bracket of duels with tactics, wagers, a cheering crowd and real prizes.
import { t as Tt } from '../i18n/index.js';
import { el, panel, toast, fmt, clear, choice } from './ui.js';
import { remember } from '../sim/memory.js';
import { dedicationOptions, dedicate } from '../sim/dedicate.js';
import { playerHero, playerClan, addRenown, giveSkillXp, addItem, changeRelation, perkEffects } from '../sim/player.js';
import { RNG, hash, hashStr } from '../core/rng.js';
import { TOURNAMENT_LINES, fill, pickLine } from '../data/flavor.js';
import { makeName } from '../data/cultures.js';
import { ITEMS, ITEM_IDS } from '../data/items.js';

const TACTICS = [
  { id: 'aggr', name: 'Saldırgan', beats: 'cau', desc: 'Ağır darbeler; dikkatli rakibi ezer, dengeli rakibe açık verir.' },
  { id: 'bal', name: 'Dengeli', beats: 'aggr', desc: 'Kalkan ve kılıç; saldırganı yorar, dikkatliye karşı sabırsız.' },
  { id: 'cau', name: 'Dikkatli', beats: 'bal', desc: 'Bekle ve karşıla; dengeliyi tuzağa düşürür, saldırgan karşısında ezilir.' },
];

// Each realm fights its own game in the sand; the matching skills count for more than raw strength.
const DISCIPLINES = {
  steppe: { name: 'Atlı okçuluk ve kılıç', skills: ['riding', 'bow'] },
  west: { name: 'Mızrak ve kalkan', skills: ['riding', 'polearm'] },
  north: { name: 'Balta ve kalkan', skills: ['oneHanded', 'athletics'] },
  desert: { name: 'Pala dövüşü', skills: ['oneHanded', 'athletics'] },
  empire: { name: 'Kılıç ve kalkan', skills: ['oneHanded', 'tactics'] },
  forest: { name: 'Mızrak ve kalkan', skills: ['polearm', 'athletics'] },
  highland: { name: 'İki elli kılıç', skills: ['twoHanded', 'athletics'] },
};
// what a fighter does before he moves: an honest tell most of the time, a feint now and then
const TELLS = {
  aggr: ['Omuzlarını kasıyor, ağırlığını öne veriyor.', 'Kılıcını yukarıda tutuyor, sabırsız.'],
  bal: ['Kalkanı göğüs hizasında, adımları ölçülü.', 'Seninle aynı hızda dönüyor, açık vermiyor.'],
  cau: ['Geri geri çekiliyor, seni gözlüyor.', 'Kalkanının ardına gömülmüş, bekliyor.'],
};
function temperament(e, rng) {
  const t = e.hero?.traits || {};
  const w = { aggr: 1 + Math.max(0, t.valor || 0) * 0.8, bal: 1, cau: 1 + Math.max(0, t.calculating || 0) * 0.8 + Math.max(0, -(t.valor || 0)) * 0.5 };
  if (!e.hero) { const k = rng.pick(['aggr', 'bal', 'cau']); w[k] += 1.2; }
  return w;
}
function pickWeighted(rng, w) { const tot = w.aggr + w.bal + w.cau; let r = rng.next() * tot; for (const k of ['aggr', 'bal', 'cau']) { r -= w[k]; if (r <= 0) return k; } return 'bal'; }

export function runTournament(ctx, s) {
  const g = ctx.g, me = playerHero(g);
  const period = Math.floor((g.day + (s.tournamentDay || 0)) / 21);
  g.player.lastTournament = s.id + ':' + period;
  const rng = new RNG(hash(hashStr(s.id), period, 5));
  const lords = Object.values(g.parties).filter(p => p.inSettlement === s.id && p.leader).map(p => g.heroes[p.leader]).filter(h => h && h.id !== me.id).slice(0, 6);
  const entrants = [{ id: 'me', name: me.name, power: me.power, hero: me, isMe: true }];
  for (const h of lords) entrants.push({ id: h.id, name: h.name, power: h.power || 80, hero: h });
  while (entrants.length < 16) { const tier = rng.int(1, 5); entrants.push({ id: 'x' + entrants.length, name: makeName(rng, rng.chance(0.7) ? s.culture : rng.pick(['steppe', 'north', 'west', 'desert', 'empire', 'forest', 'highland']), rng.chance(0.2)), power: 40 + tier * 22 + rng.int(-10, 15), tier }); }
  rng.shuffle(entrants);
  const disc = DISCIPLINES[s.culture] || DISCIPLINES.empire;
  const skillPow = h => h ? Math.round((h.power || 80) * (0.75 + disc.skills.reduce((a, k) => a + (h.skills?.[k] || 0), 0) / disc.skills.length / 400) * (h.id === me.id ? 1 + Math.max(0, perkEffects(g).tournamentPower || 0) : 1)) : null;
  for (const e of entrants) if (e.hero) e.power = skillPow(e.hero);
  const prizeGold = Math.round(200 + s.prosperity * 0.06);
  const pool = ITEM_IDS.filter(id => ['1h', '2h', 'polearm', 'body', 'head', 'horse', 'shield'].includes(ITEMS[id].type) && ITEMS[id].tier >= 4 && (!ITEMS[id].culture || ITEMS[id].culture === s.culture));
  const prizeItem = rng.pick(pool.length ? pool : ITEM_IDS);
  return new Promise(resolve => {
    const pn = panel(Tt('{p1} Turnuvası', { p1: s.name }), { wide: true, cls: 'sk-tourney', onClose: resolve, sub: Tt('{p1} · Ödül: {p2} altın ve {p3}', { p1: disc.name, p2: fmt(prizeGold), p3: ITEMS[prizeItem].name }) });
    const bracket = el('div.sk-br'), log = el('div.sk-tlog'), controls = el('div.sk-tctl');
    pn.body.append(el('div.sk-tourney__wrap', {}, bracket, el('div.sk-tourney__right', {}, el('div.sk-tourney__prize', {}, el('b', {}, ITEMS[prizeItem].name), el('div.muted', {}, ITEMS[prizeItem].desc || '')), log, controls)));
    let round = 0, alive = entrants.slice(), bet = 0, betOn = null, purse = 0;
    const rounds = [alive.slice()];
    const say = (t, cls = '') => { log.prepend(el('div.sk-tlog__l', { class: cls }, t)); ctx.audio?.sfx && ctx.audio.sfx('cheer'); };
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
      say(round === 3 ? pickLine(rng, TOURNAMENT_LINES.final, {}) : Tt('{p1}. tur başlıyor!', { p1: round + 1 }), 'big');
      const idx = alive.findIndex(e => e.isMe); const opp = alive[idx % 2 === 0 ? idx + 1 : idx - 1];
      const meE = alive.find(e => e.isMe); meE.power = skillPow(playerHero(g));
      const odds = Math.max(1.1, Math.min(6, opp.power / Math.max(20, meE.power) * 2));
      controls.append(el('div.sk-tctl__opp', {}, Tt('Rakibin:') + ' ', el('b', {}, opp.name), el('span.muted', {}, (' ' + Tt('· {p1} gücü {p2} (sen {p3})', { p1: Tt(disc.name).toLocaleLowerCase(), p2: opp.power, p3: meE.power })))),
        el('div.sk-tctl__bet', {}, Tt('Kendine bahis (oran {p1}×):', { p1: odds.toFixed(1) }) + ' ',
          [0, 50, 150, 400].filter(x => x <= g.player.gold).map(x => el('button.sk-btn.small' + (bet === x ? '.primary' : ''), { onclick: e => { bet = x; controls.querySelectorAll('.sk-tctl__bet button').forEach(b => b.classList.remove('primary')); e.target.classList.add('primary'); } }, x ? fmt(x) : 'Yok'))),
        el('button.sk-btn.primary', { onclick: () => startDuel(meE, opp, odds) }, 'Meydana çık'));
    }
    // A duel is a few exchanges. Before each, watch your opponent; then choose how to meet him.
    function startDuel(meE, opp, odds) {
      const stake = Math.min(bet, g.player.gold); g.player.gold -= stake;
      const d = { hp: [100, 100], ex: 0, w: temperament(opp, rng) };
      say(fill(rng.pick(TOURNAMENT_LINES.round), { round: round + 1, a: meE.name, b: opp.name }));
      const read = Math.min(0.9, 0.55 + (playerHero(g).skills?.tactics || 0) / 600);
      function exchange() {
        clear(controls);
        const next = pickWeighted(rng, d.w);
        const shown = rng.chance(read) ? next : rng.pick(['aggr', 'bal', 'cau']);
        const bar = (n, v) => el('div.sk-duel__hp', {}, el('span', {}, n), el('i', {}, el('b', { style: { width: Math.max(0, v) + '%' } })), el('em', {}, String(Math.max(0, Math.round(v)))));
        controls.append(el('div.sk-duel', {}, bar(meE.name, d.hp[0]), bar(opp.name, d.hp[1])),
          el('div.sk-tctl__opp', {}, el('span.muted', {}, Tt('{p1}. hamle', { p1: d.ex + 1 }) + ' · '), el('i', {}, `${opp.name}: ${Tt(rng.pick(TELLS[shown]))}`)),
          el('div.sk-tctl__tac', {}, TACTICS.map(t => el('button.sk-btn', { tip: t.desc, onclick: () => resolve(t.id, next) }, t.name))));
      }
      function resolve(tac, oppTac) {
        const A = TACTICS.find(t => t.id === tac), B = TACTICS.find(t => t.id === oppTac);
        const edge = A.beats === oppTac ? 1.45 : B.beats === tac ? 0.65 : 1;
        const ratio = meE.power / Math.max(20, opp.power);
        const mine = Math.round(rng.float(16, 30) * Math.pow(ratio, 0.6) * edge), theirs = Math.round(rng.float(16, 30) * Math.pow(1 / ratio, 0.6) / edge);
        d.hp[1] -= mine; d.hp[0] -= theirs; d.ex++;
        say(Tt('{p1} {p2} karşıladı. {p3}', { p1: opp.name, p2: Tt(B.name).toLocaleLowerCase(), p3: Tt(edge > 1 ? 'Açığını yakaladın!' : edge < 1 ? 'Seni okudu!' : 'Kılıçlar birbirine kilitlendi.') }), edge > 1 ? 'good' : edge < 1 ? 'bad' : 'muted');
        if (rng.chance(0.5)) say(fill(rng.pick(TOURNAMENT_LINES.hit), { a: mine >= theirs ? opp.name : meE.name }));
        // an opponent who keeps getting caught changes his habits
        if (edge > 1) d.w[oppTac] *= 0.7;
        if (d.hp[0] > 0 && d.hp[1] > 0 && d.ex < 5) return exchange();
        done(d.hp[0] > d.hp[1]);
      }
      function done(won) {
        clear(controls);
        say(won ? fill(rng.pick(TOURNAMENT_LINES.win), { a: meE.name }) : fill(rng.pick(TOURNAMENT_LINES.down), { a: meE.name }), won ? 'good' : 'bad');
        giveSkillXp(g, ['oneHanded', 'twoHanded', 'polearm'].sort((a, b) => me.skills[b] - me.skills[a])[0], 90); giveSkillXp(g, 'athletics', 40); giveSkillXp(g, 'tactics', 25);
        if (stake) { if (won) { const pay = Math.round(stake * odds); g.player.gold += pay; purse += pay - stake; say(Tt('Bahsini kazandın: +{p1} altın', { p1: fmt(pay) }), 'good'); } else { purse -= stake; say(Tt('Bahsin gitti: −{p1} altın', { p1: fmt(stake) }), 'bad'); } }
        if (opp.hero && !won) changeRelation(g, opp.hero, 1);
        if (opp.hero && won && (opp.hero.traits?.valor || 0) > 0) { changeRelation(g, opp.hero, 2); remember(g, opp.hero, 'bested'); } // a brave man respects the one who beat him
        const winner = won ? meE : opp;
        const next = []; for (let i = 0; i < alive.length; i += 2) { const a = alive[i], b = alive[i + 1]; if (a.isMe || b.isMe) next.push(winner); else next.push(duel(a, b).w); }
        alive = next; rounds.push(alive.slice()); round++; bet = 0; drawBracket();
        if (!won) { me.hp = Math.max(25, me.hp - 15); addRenown(g, round); controls.append(el('button.sk-btn', { onclick: () => nextRound() }, 'Turnuvayı izle')); }
        else controls.append(el('button.sk-btn.primary', { onclick: () => nextRound() }, round >= 4 ? 'Ödül töreni' : 'Sonraki tur'));
      }
      exchange();
    }
    function finish(champ) {
      clear(controls);
      if (champ.isMe) {
        g.player.gold += prizeGold; addItem(g, prizeItem); addRenown(g, 25);
        g.player.stats.tournaments = (g.player.stats.tournaments || 0) + 1;
        g.chronicle(Tt('{p1}, {p2} turnuvasını kazandı!', { p1: me.name, p2: s.name }));
        say(Tt('Şampiyon: {p1}! {p2} altın ve {p3} senin!', { p1: me.name, p2: fmt(prizeGold), p3: ITEMS[prizeItem].name }), 'big good');
        for (const h of lords) changeRelation(g, h, 2);
        toast(Tt('{p1} turnuvasının şampiyonu oldun!', { p1: s.name }), 'good');
        const opts = dedicationOptions(g, s, lords);
        drawBracket();
        choice('Zaferini kime adarsın?', '<p>Kalabalık susup bekliyor. Şampiyon, zaferini birine adayabilir.</p>', opts.map((o, i) => ({ label: o.label, value: i, primary: i === 0 })), { locked: true }).then(i => {
          const o = opts[i] ?? opts[opts.length - 1];
          say(dedicate(g, s, o, lords), 'good');
          controls.append(el('button.sk-btn.primary', { onclick: () => pn.close() }, 'Meydandan ayrıl'));
        });
        return;
      } else { say(Tt('Şampiyon: {p1}!', { p1: champ.name }), 'big'); g.chronicle(Tt('{p1}, {p2} turnuvasını kazandı.', { p1: champ.name, p2: s.name })); }
      drawBracket();
      controls.append(el('button.sk-btn.primary', { onclick: () => pn.close() }, 'Meydandan ayrıl'));
    }
    drawBracket(); nextRound();
  });
}
