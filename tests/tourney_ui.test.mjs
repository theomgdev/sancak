// The tournament screen on a fake DOM: the herald turns the wounded away; the arena opens, a bout starts,
// one exchange is fought, and leaving mid-bout costs what it should. Frames never run here, so this also proves
// the flow never waits on a picture.
import './helpers/fake-dom.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { Game } = await import('../src/sim/game.js');
const { createPlayer, playerHero } = await import('../src/sim/player.js');
const { runTournament, MIN_HP } = await import('../src/ui/tournament.js');
const { STUDY_COST } = await import('../src/sim/tourney.js');
const { setLang } = await import('../src/i18n/index.js');

const sleep = ms => new Promise(r => setTimeout(r, ms));
const errors = [];
const realError = console.error;
console.error = (...a) => { errors.push(a.map(x => x?.stack || String(x)).join(' ')); };
test.after(() => { console.error = realError; setLang('tr'); });

function setup() {
  const g = new Game(777); g.ensureRealmsAround(0, 0);
  const s = Object.values(g.settlements).find(x => x.kind === 'town');
  createPlayer(g, { name: 'Yiğit', culture: s.culture, x: s.x, y: s.y, gold: 3000 });
  return { g, s, ctx: { g, refresh() {}, audio: null } };
}
const root = () => document.body.querySelector('.tourney-root');
const until = async (f, ms = 6000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) return false; await sleep(25); } return true; };

test('the wounded are turned away before the field is drawn', async () => {
  const { g, s, ctx } = setup();
  playerHero(g).hp = MIN_HP - 5;
  const done = runTournament(ctx, s);
  await sleep(10);
  assert.equal(root(), null);
  assert.equal(g.player.lastTournament, undefined, 'a refusal does not use up the tournament');
  const b = document.body.querySelector('.sk-panel button'); assert.ok(b); b.click();
  await done;
});

for (const lang of ['tr', 'en']) {
  test(`the arena opens, a bout is fought, leaving mid-bout costs the bout: ${lang}`, async () => {
    setLang(lang); errors.length = 0;
    const { g, s, ctx } = setup();
    const me = playerHero(g); me.hp = 100;
    let ended = false; const done = runTournament(ctx, s).then(() => { ended = true; });
    assert.ok(await until(() => root()), 'arena opened');
    const r = root();
    assert.ok(g.player.lastTournament?.startsWith(s.id + ':'));
    assert.ok(r.querySelectorAll('.tn-col').length >= 1, 'bracket drawn');
    assert.ok(r.querySelector('.tn-left .tn-name') && r.querySelector('.tn-right .tn-name'), 'both fighters named');
    assert.ok(r.querySelector('.tn-bet select'), 'the bookmaker is open');
    const go = r.querySelector('.tn-ctl .tn-btn.primary'); assert.ok(go);
    if (lang === 'en') assert.doesNotMatch(r.textContent, /Meydana çık|Fikstür|Kalabalık|Bahis|Güç \d/);
    go.click();
    assert.ok(await until(() => r.querySelectorAll('.tn-move').length === 4), 'four moves offered after the walk-in');
    assert.equal(r.querySelectorAll('.tn-edge').length, 4);
    const read = r.querySelector('.tn-read');
    if (read) {
      assert.match(read.textContent, lang === 'tr' ? /Hamleyi oku/ : /Read move/);
      read.click(); read.click();
      assert.equal(r.querySelector('.tn-read'), null);
      assert.equal(r.querySelector('.tn-left .st b').textContent, String(100 - STUDY_COST));
    }
    assert.match(r.querySelector('.tn-tell').textContent, lang === 'tr' ? /Kesin/ : /Confirmed/);
    for (const hint of r.querySelectorAll('.tn-edge')) assert.doesNotMatch(hint.textContent, /\?/);
    const tell = r.querySelector('.tn-tell')?.textContent; assert.ok(tell);
    // the tell does not change when you open and close the leave dialog
    r.querySelector('.tn-close').click();
    const stay = [...r.querySelectorAll('.tn-ctl .tn-btn')].find(b => b.className.includes('primary')); assert.ok(stay); stay.click();
    assert.equal(r.querySelector('.tn-tell')?.textContent, tell);
    const mv = [...r.querySelectorAll('.tn-move')].find(b => !b.disabled); mv.click();
    assert.ok(await until(() => r.querySelectorAll('.tn-move').length === 4 || r.querySelector('.tn-ctl .tn-btn')), 'the exchange plays out');
    assert.ok(r.querySelector('.tn-log').children.length >= 3, 'the herald wrote it down');
    // leave mid-bout (or after it, if one blow ended it)
    r.querySelector('.tn-close').click();
    const out = [...r.querySelectorAll('.tn-ctl .tn-btn')].find(b => b.className.includes('danger'));
    if (out) out.click(); else { const any = r.querySelector('.tn-ctl .tn-btn:not(.primary)') || r.querySelector('.tn-close'); any.click(); }
    assert.ok(await until(() => ended, 3000), 'the screen closed');
    assert.ok(me.hp <= 100 && me.hp >= 20);
    assert.deepEqual(errors, []);
    await done;
    assert.ok(await until(() => !root(), 2000), 'the arena is taken down');
  });
}
