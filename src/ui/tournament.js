import { passage } from './rest.js';
// Tournaments: sixteen fighters, four rounds, a painted arena. Each bout is fought exchange by exchange: you read
// your opponent's tell, choose how to meet him, spend your breath and your one trick, and play to a crowd that
// remembers who fought boldly. Between bouts the bookmaker takes wagers on any pair but one: no man may bet
// against himself. The rules live in sim/tourney.js; the arena is drawn by scenes/tourneyScene.js.
import { t as Tt, locale } from '../i18n/index.js';
import { circuitTourney, circuitBout, settleCircuit, register, entered, FINAL_RENOWN } from '../sim/circuit.js';
import { el, toast, fmt, clear, choice } from './ui.js';
import { remember } from '../sim/memory.js';
import { dedicationOptions, dedicate } from '../sim/dedicate.js';
import { playerHero, addRenown, giveSkillXp, addItem, changeRelation } from '../sim/player.js';
import { hash, hashStr } from '../core/rng.js';
import { TOURNAMENT_LINES, fill, pickLine } from '../data/flavor.js';
import { ITEMS } from '../data/items.js';
import { renderPortrait, makeGenes } from '../gfx/portrait.js';
import { renderShield } from '../gfx/heraldry.js';
import { RNG } from '../core/rng.js';
import { CULTURES } from '../data/cultures.js';
import {
  createTourney, pairs, newBout, sideColours, intent, exchange, advance, oddsPair, stakeSteps, canMove, honesty, autoBout,
  study, canStudy, STUDY_COST, repeatedStance, matchup, wagerPayout,
  STANCES, STANCE_IDS, SPECIAL_COST, EXHAUSTED, MAX_EXCHANGES, ROUND_NAMES, renownFor, favourWord, moveName, isSpecial, playerIn, meOf,
} from '../sim/tourney.js';

export const MIN_HP = 40;
const L = (tr,en) => locale().startsWith('en') ? en : tr;

// a fighter's face, from his own blood if he is a lord, from the fighter's own luck otherwise
export function faceOf(e, size = 64) {
  try {
    const female = e.hero?.female ?? !!e.female;
    const genes = e.genes || e.hero?.genes || makeGenes(new RNG(e.look || 1), {culture:e.culture,female});
    const src = renderPortrait(genes, { age: e.age ?? (e.hero ? 30 : 28), female, culture: e.culture, size, attire: { tier: e.tier || 3, colors: [e.color, ...(CULTURES[e.culture]?.colors || []).slice(1)] }, frame: true });
    const c = document.createElement('canvas'); c.width = size; c.height = size; c.getContext('2d').drawImage(src, 0, 0, size, size); return c;
  } catch (er) { return el('div.tn-noface'); }
}
function shieldOf(g, e, size = 30) {
  const clan = e.hero && g.clans[e.hero.clan];
  if (!clan?.banner) return el('i.tn-lozenge', { style: { background: e.color } });
  try { const src = renderShield(clan.banner, size); const c = document.createElement('canvas'); c.width = size; c.height = Math.round(size * 1.18); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c; } catch (er) { return el('i.tn-lozenge', { style: { background: e.color } }); }
}
const leaning = e => { const w = e.w || {}; const k = STANCE_IDS.slice().sort((a, b) => (w[b] || 0) - (w[a] || 0))[0]; return ({ aggr: 'Üstüne yürür', bal: 'Ölçülü dövüşür', cau: 'Bekleyip karşılar' })[k]; };
const guileWord = e => (e.guile || 0) >= 0.1 ? 'Çok çalım atar' : (e.guile || 0) >= 0.05 ? 'Arada çalım atar' : 'Niyetini saklamaz';

export function runTournament(ctx, s) {
  const g = ctx.g, me = playerHero(g);
  if (entered(g,s)) return choice('Münadi', '<p><i>“Bu turnuvada zaten yarıştın, yiğit. Bir dahakine!”</i></p>', [{ label: 'Peki', primary: true }]);
  if ((me.hp ?? 100) < MIN_HP) return choice('Münadi', '<p><i>“Bu yaralarla meydana çıkamazsın, yiğit. Kum seni bekler; önce iyileş.”</i></p>', [{ label: 'Peki', primary: true }]);
  const T = circuitTourney(g,s,createTourney(g,s));
  const roundName = n => ROUND_NAMES[n+(T.final?2:0)];
  const prize = ITEMS[T.prizeItem];
  const ownerClan = g.clans[s.owner] || null;
  return new Promise(resolve => {
    import('../scenes/tourneyScene.js').then(({ openTourneyScene }) => {
      const host = el('div.sk-tourneyhost'); document.body.append(host);
      try { ctx.audio?.ambience?.('market'); } catch (e) { /* optional */ }
      const sc = openTourneyScene(host, {
        culture: s.culture, hour: g.hour, daylight: g.daylight, weather: g.weatherAt(s.x, s.y),
        color: ownerClan?.color || CULTURES[s.culture]?.colors?.[0], seed: hash(hashStr(s.id), T.period), audio: ctx.audio,
        title: T.final ? s.name+L(' · Yılın finali',' · Championship') : Tt('{p1} Turnuvası', { p1: s.name }),
        subtitle: Tt('{p1} · Ödül: {p2} altın ve {p3}', { p1: Tt(T.disc.name), p2: fmt(T.prizeGold), p3: Tt(prize.name) }),
      });
      if (!sc) { host.remove(); return resolve(); }
      if (!register(g,T)) { sc.close(); host.remove(); return resolve(); }
      const E = sc.el, rng = T.rng;
      let st = 'lobby', bout = null, opp = null, stake = 0, betOn = null, betOdds = 0, wonEx = 0, closing = false, finished = false;
      let busy = false;

      // ---------------- pieces of the screen
      const say = (t, cls = '') => { E.log.prepend(el('div.tn-l', { class: cls }, t)); while (E.log.children.length > 80) E.log.lastChild.remove(); };
      function drawBracket(focus = []) {
        clear(E.bracket);
        // Preserve readable names across rounds. Open on the latest column.
        const cur = T.done ? T.rounds.length - 1 : T.round;
        E.bracket.style.gridTemplateColumns = T.final
          ? 'repeat('+T.rounds.length+', minmax(0, 1fr))'
          : T.rounds.map((_, i) => i < cur ? 'minmax(92px, .78fr)' : 'minmax(110px, 1fr)').join(' ');
        T.rounds.forEach((ids, i) => {
          const col = el('div.tn-col', { class: i < cur ? 'past' : '' }, el('div.tn-colh', {}, roundName(i)));
          for (let k = 0; k < ids.length; k += 2) {
            const pair = el('div.tn-pair', { class: focus.some(f => ids.slice(k, k + 2).includes(f)) ? 'now' : '' });
            for (const id of ids.slice(k, k + 2)) {
              const e = T.entrants.find(x => x.id === id), out = T.rounds[i + 1] && !T.rounds[i + 1].includes(id);
              pair.append(el('div.tn-ent', { class: (e.isMe ? 'me ' : '') + (out ? 'out ' : '') + (e.hero ? 'lord' : ''), title: e.name }, el('i', { style: { backgroundColor: e.color } }), el('span', {}, e.name)));
            }
            col.append(pair);
          }
          E.bracket.append(col);
        });
        E.bracket.scrollLeft = E.bracket.scrollWidth;
        E.round.textContent = T.done ? Tt('Şampiyon belli oldu') : Tt(roundName(T.round));
      }
      // the colours two fighters wear for one bout, so that the pair can be told apart in the sand
      const tint = new Map();
      function pairUp(a, b) { tint.clear(); if (a && b) tint.set(b.id, sideColours(a.color, b.color)[1]); }
      const dressed = e => e ? {
        ...e, color: tint.get(e.id) || e.color,
        age: e.hero ? g.age(e.hero) : e.age,
        genes: e.hero?.genes ?? makeGenes(new RNG(e.look || 1), { culture: e.culture, female: e.hero?.female ?? !!e.female }),
      } : e;
      function stage(a, b, opts) { return sc.setFighters(dressed(a), dressed(b), T.disc, opts); }
      function plate(side, e, b, i) {
        e = dressed(e);
        clear(side); if (!e) { side.hidden = true; return; }
        side.hidden = false; side.style.setProperty('--side', tint.get(e.id) || e.color);
        side.classList.toggle('is-me', !!e.isMe);
        const hp = b ? b.hp[i] : 100, br = b ? b.st[i] : 100, used = b ? b.used[i] : false;
        side.append(el('div.tn-face', {}, faceOf(e, 64)),
          el('div.tn-pbody', {},
            el('div.tn-name', {}, shieldOf(g, e, 22), el('span', { title: e.name }, e.name), e.isMe ? el('em', {}, 'Sen') : null),
            el('div.tn-meta', {}, Tt('Güç {p1}', { p1: e.power }) + (e.hero && !e.isMe ? ' · ' + Tt('soylu') : '') +
              (e.rival ? L(' · Rekabet ',' · Rivalry ')+e.won+'–'+e.lost : '')),
            el('div.tn-bar.hp', { title: Tt('Dayanma gücü') }, el('label', {}, 'Can'), el('div', {}, el('span', { style: { width: hp + '%' } })), el('b', {}, String(Math.round(hp)))),
            el('div.tn-bar.st', { title: Tt('Nefes') }, el('label', {}, 'Nefes'), el('div', {}, el('span', { style: { width: br + '%' }, class: br < EXHAUSTED ? 'low' : br < SPECIAL_COST ? 'mid' : '' })), el('b', {}, String(Math.floor(br)))),
            el('div.tn-trick', { class: used ? 'used' : br >= SPECIAL_COST ? 'ready' : '' }, Tt(T.disc.special.name) + ' · ' + Tt(used ? 'kullanıldı' : br >= SPECIAL_COST ? 'hazır' : 'nefes yetmiyor'))));
      }
      function favour() {
        clear(E.favour);
        E.favour.append(el('div.tn-favh', {}, el('span', {}, 'Seyirci'), el('b', {}, favourWord(T.favour))),
          el('div.tn-favbar', {}, el('i', { style: { left: T.favour + '%' } })),
          el('div.tn-favnote.muted', {}, 'Cesur hamleler sevilir; hep geri çekilen yuhalanır. Kalabalık seni severse hakemler de sever.'));
        sc.excite(0.25 + T.favour / 200);
      }
      const ctl = (...kids) => { clear(E.ctl); E.ctl.append(...kids.filter(Boolean)); };
      const btn = (label, onclick, cls = '', key = '') => el('button.tn-btn' + (cls ? '.' + cls : ''), { type: 'button', onclick: () => { if (!busy) onclick(); } }, el('span', {}, label), key ? el('kbd', {}, key) : null);

      // ---------------- the wager: any pair but against yourself
      function betBlock() {
        const list = [];
        for (const [a, b] of pairs(T)) {
          // the house prices no side it is too sure of (odds 0): there is nothing to win on it
          if (a.isMe || b.isMe) { const o = a.isMe ? b : a, [om] = oddsPair(T, meOf(T), o); if (om) list.push({ who: meOf(T), vs: o, odds: om }); continue; }
          const [oa, ob] = oddsPair(T, a, b); if (oa) list.push({ who: a, vs: b, odds: oa }); if (ob) list.push({ who: b, vs: a, odds: ob });
        }
        betOn = list.find(x => x.who === betOn?.who) || list[0] || null;
        const steps = stakeSteps(T, g.player.gold);
        if (!list.length || steps.length < 2) return null;
        const sel = el('select.tn-sel', { 'aria-label': 'Bahis', onchange: e => { betOn = list[+e.target.value]; betOdds = betOn.odds; } },
          list.map((x, i) => el('option', { value: i, selected: x === betOn }, `${x.who.isMe ? Tt('Kendine') : x.who.name} (${Tt('karşısında')} ${x.vs.name}) · ${x.odds.toFixed(1)}×`)));
        betOdds = betOn.odds;
        if (!steps.includes(stake)) stake = 0;
        const stakeRow = el('div.tn-stakes', {}, steps.map(v => el('button.tn-chip' + (v === stake ? '.on' : ''), { type: 'button', onclick: ev => { stake = v; ev.currentTarget.parentNode.querySelectorAll('.tn-chip').forEach(x => x.classList.toggle('on', x === ev.currentTarget)); } }, v ? fmt(v) : Tt('Yok'))));
        return el('div.tn-bet', {}, el('label', {}, 'Bahis'), sel, stakeRow, el('div.tn-betnote.muted', {}, Tt('Bahisçi her eşleşmeyi sınar ve payını alır. Kendi aleyhine bahis yok.')));
      }
      function takeStake() {
        if (!stake || !betOn) { stake = 0; return null; }
        const amt = Math.min(stake, g.player.gold); g.player.gold -= amt; T.purse -= amt;
        say(Tt('{p1} altın {p2} üstüne, oran {p3}×', { p1: fmt(amt), p2: betOn.who.isMe ? Tt('kendi') : betOn.who.name, p3: betOn.odds.toFixed(1) }), 'muted');
        const b = { who: betOn.who, amt, odds: betOn.odds }; stake = 0; return b;
      }
      function settle(b) {
        if (!b) return;
        const pay = wagerPayout(T, b);
        if (pay) { g.player.gold += pay; T.purse += pay; say(Tt('Bahsini kazandın: +{p1} altın', { p1: fmt(pay) }), 'good'); ctx.audio?.sfx?.('coins'); }
        else say(Tt('Bahsin gitti: −{p1} altın', { p1: fmt(b.amt) }), 'bad');
      }

      // ---------------- the round lobby
      function lobby() {
        st = 'lobby'; drawBracket(); favour();
        if (T.done) return finish();
        const mine = pairs(T).find(([a, b]) => a.isMe || b.isMe);
        if (mine) {
          opp = mine[0].isMe ? mine[1] : mine[0];
          sc.say(T.alive.length === 2 ? pickLine(rng, TOURNAMENT_LINES.final, {}) : Tt('{p1} başlıyor', { p1: Tt(roundName(T.round)) }));
          drawBracket([meOf(T).id, opp.id]);
          pairUp(meOf(T), opp); plate(E.left, meOf(T), null, 0); plate(E.right, opp, null, 1);
          stage(meOf(T), opp, { walk: false });
          ctl(el('div.tn-opp', {}, el('b', {}, opp.name), el('span', {}, ` · ${Tt('Güç {p1}', { p1: opp.power })} (${Tt('sen')} ${meOf(T).power}) · ${Tt(leaning(opp))} · ${Tt(guileWord(opp))}`)),
            betBlock(),
            el('div.tn-acts', {}, btn('Meydana çık', startBout, 'primary', 'Enter')));
        } else {
          // out of it: watch from the stands, wager on the others
          const ps = pairs(T); const head = ps.slice().sort((x, y) => (y[0].power + y[1].power) - (x[0].power + x[1].power))[0];
          sc.say(Tt('{p1}: tribünden izliyorsun', { p1: Tt(roundName(T.round)) }));
          pairUp(head[0], head[1]); plate(E.left, head[0], null, 0); plate(E.right, head[1], null, 1);
          stage(head[0], head[1], { walk: false });
          ctl(el('div.tn-opp', {}, Tt('Elendin; ama meydan seni hâlâ eğlendirebilir.')), betBlock(),
            el('div.tn-acts', {}, btn('Turu izle', watchRound, 'primary', 'Enter'), btn('Sona atla', skipToEnd)));
        }
      }

      // ---------------- the player's bout
      async function startBout() {
        const myBet = takeStake();
        st = 'bout'; busy = true;
        const m = meOf(T); bout = newBout(T, m, opp); wonEx = 0;
        say(fill(rng.pick(TOURNAMENT_LINES.round), { round: T.round + 1, a: opp.name, b: m.name }), 'big'); // a comes in from the right
        if (opp.rival && opp.history.length) {
          const prev = opp.history[0], town = g.settlements[prev.town]?.name || '—';
          say(town+' · '+(prev.won ? L('Son karşılaşmayı hanen kazandı.', 'Your house won the last meeting.') : L('Son karşılaşmayı rakibin kazandı.', 'Your rival won the last meeting.')), 'muted');
        }
        ctl(el('div.tn-wait', {}, 'Meydana çıkıyorsunuz…'));
        pairUp(m, opp); await stage(m, opp, { walk: true });
        busy = false; bout.bet = myBet; nextExchange();
        if (leaveAsked) leave();
      }
      function nextExchange() {
        if (closing) return;
        const it = bout.pending || (bout.pending = intent(T, bout, 1, honesty(T, opp)));
        plate(E.left, meOf(T), bout, 0); plate(E.right, opp, bout, 1);
        const moves = [...STANCE_IDS, 'special'];
        const studied = bout.studiedAt === bout.ex, known = studied || isSpecial(it.shown);
        const seen = studied ? it.move : it.shown;
        const readLabel = L('Hamleyi oku', 'Read move');
        const readHint = L('Dövüşte bir kez rakibin gerçek hamlesini öğrenirsin. Sıra hâlâ sende.',
          'Once per bout, reveal the actual move. You still choose how to respond.');
        const tell = el('div.tn-tell', { role: 'status' },
          el('span.tn-ex', {}, Tt('{p1}. hamle / {p2}', { p1: bout.ex + 1, p2: MAX_EXCHANGES })),
          el('b', {}, (known ? L('Kesin', 'Confirmed') : L('Sezgi', 'Hunch')) + ' · ' + Tt(moveName(T, seen))),
          el('i', {}, studied && !it.honest ? L('Çalımını sezdin.', 'You saw through the feint.') : Tt(it.tell)));
        const read = bout.studiedAt != null || known ? null : el('button.tn-read', {
          type: 'button', title: readHint, disabled: !canStudy(bout), onclick: () => {
            if (busy || bout?.pending !== it || !study(bout)) return;
            nextExchange();
            E.ctl.querySelector('.tn-tell')?.focus({ preventScroll: true });
          },
        }, readLabel, el('span', {}, Tt('Nefes −{p1}', { p1: STUDY_COST })), el('small', {}, L('Dövüşte bir kez', 'Once per bout')));
        tell.setAttribute('tabindex', '-1');
        const repeat = repeatedStance(bout, 0), last = bout.log[bout.ex - 1];
        const ring = el('div.tn-ring', {},
          last ? el('span', {}, Tt(moveName(T, last.moveA)) + ' · ' + Tt(moveName(T, last.moveB)) + ' — ' +
            Tt('vurdun {p1}, yedin {p2}', { p1: last.dA, p2: last.dB })) : null,
          repeat ? el('strong', {}, L('Aynı duruşu iki kez seçtin. Rakibin karşılık arıyor.', 'Same stance twice. Your rival is looking for a counter.')) :
            last ? null : known ? L('Hamlesini biliyorsun. Darbenin gücü sana ve nefesine bağlı.', 'You know the move. Power and breath still matter.') :
              L('Üstünlük görünen hamleye göredir. Rakibin çalım atabilir.', 'The cards rate the apparent move. Your rival can feint.'));
        ctl(el('div.tn-counsel', {}, tell, read),
          el('div.tn-moves', {}, moves.map((k, i) => {
            const ok = canMove(bout, 0, k), sp = isSpecial(k);
            const cost = sp ? SPECIAL_COST : STANCES[k].cost;
            const why = ok ? '' : sp ? (bout.used[0] ? Tt('Bu dövüşte kullandın') : Tt('Nefesin yetmiyor')) : Tt('Nefesin tükendi');
            const edge = matchup(T, k, seen);
            const hint = edge === 'a' ? L('Üstün', 'Edge') : edge === 'b' ? L('Açık verir', 'Exposed') : L('Denk', 'Even');
            return el('button.tn-move' + (sp ? '.special' : ''), { type: 'button', disabled: !ok, title: sp ? Tt(T.disc.special.desc) : Tt(STANCES[k].desc), onclick: () => ok && bout?.pending === it && choose(k) },
              el('kbd', {}, String(i + 1)), el('b', {}, sp ? Tt(T.disc.special.name) : Tt(STANCES[k].name)),
              el('small', {}, why || (cost > 0 ? Tt('Nefes −{p1}', { p1: cost }) : Tt('Nefes +{p1}', { p1: -cost })),
                ok ? el('strong.tn-edge', { class: edge }, hint + (known ? '' : '?')) : null));
          })), ring);
      }
      async function choose(k) {
        if (busy || st !== 'bout' || !bout?.pending || bout.over || !canMove(bout, 0, k)) return;
        busy = true;
        const it = bout.pending, m = meOf(T); bout.pending = null;
        const r = exchange(T, bout, k, it.move, { playerSide: 0 });
        if (r.outcome === 'a') wonEx++;
        const phrase = r.outcome === 'a' ? (isSpecial(k) ? Tt('{p1} tuttu!', { p1: Tt(T.disc.special.name) }) : Tt('Açığını yakaladın!')) : r.outcome === 'b' ? (isSpecial(it.move) ? Tt('{p1} seni hazırlıksız yakaladı!', { p1: Tt(T.disc.special.name) }) : Tt('Seni okudu!')) : T.disc.weapon === 'wrestle' ? Tt('Pehlivanlar birbirine kenetlendi.') : Tt('Silahlar birbirine kilitlendi.');
        say(`${Tt(moveName(T, r.moveA))} · ${Tt(moveName(T, r.moveB))}: ${phrase} (${Tt('vurdun {p1}, yedin {p2}', { p1: r.dA, p2: r.dB })})`, r.outcome === 'a' ? 'good' : r.outcome === 'b' ? 'bad' : 'muted');
        if (r.favourDelta <= -6) say(Tt('Kalabalık ıslık çalıyor: geri çekilenden hoşlanmazlar.'), 'bad');
        else if (r.favourDelta >= 7) say(Tt('Kalabalık ayağa kalktı!'), 'good');
        if (!it.honest && bout.studiedAt !== bout.ex - 1 && r.outcome === 'b') say(Tt('{p1} sana çalım attı.', { p1: opp.name }), 'muted');
        ctl(el('div.tn-wait', {}, Tt(phrase)));
        sc.say(phrase);
        await sc.playExchange(r, T.disc);
        favour(); plate(E.left, m, bout, 0); plate(E.right, opp, bout, 1);
        busy = false;
        if (closing) return;
        if (bout.over) endBout(bout.winner === 0, r.how); else nextExchange();
        if (leaveAsked) leave();
      }
      function endBout(won, how) {
        const m = meOf(T), b = bout; bout = null; st = 'after';
        circuitBout(g,T,opp,won);
        const taken = 100 - b.hp[0];
        me.hp = Math.max(20, (me.hp ?? 100) - Math.round(taken * 0.15));
        if (won) say(fill(rng.pick(TOURNAMENT_LINES.win), { a: m.name }), 'good big'); else if (how === 'down') say(fill(rng.pick(TOURNAMENT_LINES.down), { a: m.name }), 'bad big');
        if (how === 'judges') say(Tt('Hakemler kararını verdi: {p1}', { p1: won ? m.name : opp.name }), 'muted');
        for (const k of T.disc.skills) giveSkillXp(g, k, 50 + (won ? 30 : 0));
        giveSkillXp(g, 'tactics', 15 + wonEx * 8);
        if (opp.hero && !won) changeRelation(g, opp.hero, 1);
        if (opp.hero && won && (opp.hero.traits?.valor || 0) > 0) { changeRelation(g, opp.hero, 2); remember(g, opp.hero, 'bested'); } // a brave man respects the one who beat him
        const res = advance(T, [won ? m : opp]);
        settle(b.bet);
        for (const x of res) if (!(x.a.isMe || x.b.isMe)) say(Tt('{p1}, {p2} karşısında galip.', { p1: x.w.name, p2: (x.w === x.a ? x.b : x.a).name }), 'muted');
        drawBracket();
        if (!won) {
          const rn = renownFor(T, false); if (rn) addRenown(g, rn);
          say(pickLine(rng, TOURNAMENT_LINES.playerLose, { player: m.name }), 'muted');
          ctl(el('div.tn-opp', {}, Tt('Elendin. Can kaybın: {p1}', { p1: Math.round(taken * 0.15) })), el('div.tn-acts', {}, btn('Turnuvayı izle', lobby, 'primary', 'Enter'), btn('Meydandan ayrıl', () => leave())));
        } else ctl(el('div.tn-acts', {}, btn(T.done ? 'Ödül töreni' : 'Sonraki tur', lobby, 'primary', 'Enter')));
      }

      // ---------------- watching from the stands
      async function watchRound() {
        const myBet = takeStake();
        busy = true;
        const ps = pairs(T);
        const watched = myBet ? ps.find(p => p.includes(myBet.who)) : ps.slice().sort((x, y) => (y[0].power + y[1].power) - (x[0].power + x[1].power))[0];
        const [a, b] = watched;
        pairUp(a, b); plate(E.left, a, null, 0); plate(E.right, b, null, 1); drawBracket([a.id, b.id]);
        say(fill(rng.pick(TOURNAMENT_LINES.round), { round: T.round + 1, a: b.name, b: a.name }), 'big');
        let fast = false;
        // this one button works while the bout plays: it only hurries the picture
        const hurry = el('button.tn-btn', { type: 'button', onclick: () => { fast = true; hurry.disabled = true; } }, el('span', {}, 'Hızlandır'));
        ctl(el('div.tn-wait', {}, Tt('{p1} ile {p2} meydanda', { p1: a.name, p2: b.name })), el('div.tn-acts', {}, hurry));
        await stage(a, b, { walk: true });
        const bt = newBout(T, a, b);
        while (!bt.over && !closing) {
          const ia = intent(T, bt, 0), ib = intent(T, bt, 1);
          const r = exchange(T, bt, ia.move, ib.move);
          if (!fast) { await sc.playExchange(r, T.disc); plate(E.left, a, bt, 0); plate(E.right, b, bt, 1); }
        }
        if (closing) return;
        const w = bt.winner === 0 ? a : b;
        say(fill(rng.pick(TOURNAMENT_LINES.win), { a: w.name }), 'big');
        const res = advance(T, [w]);
        settle(myBet);
        for (const x of res) if (x.w !== w) say(Tt('{p1}, {p2} karşısında galip.', { p1: x.w.name, p2: (x.w === x.a ? x.b : x.a).name }), 'muted');
        busy = false; lobby();
      }
      function skipToEnd() { while (!T.done) advance(T); lobby(); }

      // ---------------- the end
      function finish() {
        if (finished) return; finished = true; st = 'done';
        settleCircuit(g,T);
        const champ = T.champion, m = meOf(T);
        drawBracket(); favour();
        pairUp(champ, null); plate(E.left, champ, null, 0); plate(E.right, null);
        stage(champ, null, { walk: false });
        sc.say(fill(rng.pick(TOURNAMENT_LINES.champion), { town: s.name, a: champ.name }));
        const box = E.results; clear(box); box.hidden = false;
        const rows = [];
        if (champ.isMe) {
          g.player.gold += T.prizeGold; addItem(g, T.prizeItem);
          const rn = renownFor(T, true) + (T.final ? FINAL_RENOWN : 0); addRenown(g, rn);
          g.player.stats.tournaments = (g.player.stats.tournaments || 0) + 1;
          g.chronicle(Tt('{p1}, {p2} turnuvasını kazandı!', { p1: me.name, p2: s.name }));
          for (const h of T.lords) changeRelation(g, h, 2);
          sc.celebrate();
          say(pickLine(rng, TOURNAMENT_LINES.playerWin, { player: m.name }), 'big good');
          toast(Tt('{p1} turnuvasının şampiyonu oldun!', { p1: s.name }), 'good');
          rows.push(['Ödül', `${fmt(T.prizeGold)} ${Tt('altın')} · ${Tt(prize.name)}`], ['Şan', '+' + rn]);
        } else {
          g.chronicle(Tt('{p1}, {p2} turnuvasını kazandı.', { p1: champ.name, p2: s.name }));
          const outAt = T.rounds.findIndex((ids, i) => i > 0 && !ids.includes('me'));
          rows.push(['Şampiyon', champ.name], ['Sen', Tt('{p1} turunda elendin', { p1: Tt(roundName(Math.max(0, outAt - 1))) })]);
        }
        if (T.stop) rows.push([L('Devre','Circuit'), (T.final ? L('Yılın finali','Championship') : T.stop.points.me+L(' puan',' pts')) +
          ' · '+g.player.circuit.fans+L(' taraftar',' fans')]);
        if (T.purse) rows.push(['Bahis', (T.purse > 0 ? '+' : '−') + fmt(Math.abs(T.purse)) + ' ' + Tt('altın')]);
        rows.push(['Seyirci', Tt(favourWord(T.favour))]);
        box.append(el('div.tn-card', {},
          el('h2', {}, champ.isMe ? Tt('Şampiyon: {p1}', { p1: champ.name }) : Tt('{p1} Turnuvası bitti', { p1: s.name })),
          el('dl', {}, rows.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])),
          champ.isMe ? el('div.tn-ded') : null,
          el('div.tn-acts', {}, btn('Meydandan ayrıl', () => leave(), 'primary', 'Enter'))));
        ctl();
        if (champ.isMe) {
          // the champion may dedicate the victory: in the arena, before the crowd
          const opts = dedicationOptions(g, s, T.lords), ded = box.querySelector('.tn-ded'), acts = box.querySelector('.tn-acts');
          acts.hidden = true;
          ded.append(el('p', {}, 'Kalabalık susup bekliyor. Zaferini kime adarsın?'),
            el('div.tn-dedopts', {}, opts.map(o => el('button.tn-btn', { type: 'button', onclick: () => { clear(ded); ded.append(el('p.good', {}, dedicate(g, s, o, T.lords))); acts.hidden = false; sc.celebrate(); } }, el('span', {}, o.label)))));
        }
      }

      // ---------------- leaving: mid-bout counts as a lost bout, a wager on the sand is lost with it
      let leaveAsked = false;
      function leave(force = false) {
        if (finished || force || !playerIn(T)) return shut();
        if (T.done) return finish();
        // mid-blow: ask as soon as the exchange has played out
        if (busy) { leaveAsked = true; return; }
        leaveAsked = false;
        // still in it: ask once, in the arena
        closing = false;
        const back = st;
        ctl(el('div.tn-opp', {}, st === 'bout' ? Tt('Dövüşün ortasında çekilirsen yenilmiş sayılırsın; bahsin de gider.') : Tt('Turnuvadan çekilirsen ödülden vazgeçersin.')),
          el('div.tn-acts', {}, btn('Çekil', () => shut(), 'danger'), btn('Kal', () => { if (back === 'bout' && bout) nextExchange(); else lobby(); }, 'primary')));
      }
      let shutDone = false;
      async function shut() {
        if (shutDone) return;
        shutDone = closing = true;
        if (bout && !bout.over) circuitBout(g,T,opp,false);
        if (!finished) settleCircuit(g,T,true);
        if (bout && !bout.over) { me.hp = Math.max(20, (me.hp ?? 100) - Math.round((100 - bout.hp[0]) * 0.15)); if (bout.bet) say(Tt('Bahsin gitti: −{p1} altın', { p1: fmt(bout.bet.amt) }), 'bad'); }
        removeEventListener('keydown', onKey);
        sc.close(); setTimeout(() => host.remove(), 300);
        try { ctx.audio?.ambience?.('town'); } catch (e) { /* optional */ }
        await passage(ctx,'tourney',Math.max(1,T.round+(bout && !bout.over?1:0)));
        resolve();
      }
      E.close.onclick = () => leave();
      function onKey(e) {
        if (closing || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === 'Escape') { e.preventDefault(); return leave(); }
        if (busy) return;
        if (e.target?.matches?.('select, input, button') && e.key === 'Enter') return;
        if (st === 'bout' && bout && !bout.over && E.ctl.querySelector('.tn-move') && /^[1-4]$/.test(e.key)) { const k = [...STANCE_IDS, 'special'][+e.key - 1]; if (canMove(bout, 0, k)) choose(k); return; }
        if (e.key === 'Enter') { const b = (E.results.hidden ? E.ctl : E.results).querySelector('.tn-btn.primary'); if (b && !b.closest('[hidden]')) { e.preventDefault(); b.click(); } }
      }
      addEventListener('keydown', onKey);
      say(pickLine(rng, TOURNAMENT_LINES.open, { town: s.name, gold: fmt(T.prizeGold) }), 'big');
      if (T.stop) say((T.final ? L('Yılın finali', 'Championship') : L('Turnuva devresi', 'Circuit event'))+
        ' · '+g.player.circuit.fans+L(' taraftar',' fans'),'good');
      say(Tt('Bugünün dövüşü: {p1}. {p2}', { p1: Tt(T.disc.name), p2: Tt(T.disc.special.desc) }), 'muted');
      lobby();
    });
  });
}
// for tests: a whole tournament settled at once, no screen
export function quickTourney(g, s) { const T = createTourney(g, s, { luck: 1 }); while (!T.done) advance(T); return T; }
export { autoBout };
