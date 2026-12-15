// The founding screen on a fake DOM: the plan, the site at work and away, in Turkish and English.
import './helpers/fake-dom.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { setup } = await import('./helpers/founding-setup.mjs');
const F = await import('../src/sim/founding.js');
const { openFounding, paintSite } = await import('../src/ui/founding.js');
const { setLang } = await import('../src/i18n/index.js');
const UI = await import('../src/ui/ui.js');

const tick = () => new Promise(r => setTimeout(r, 0));
const errors = [];
const realError = console.error;
console.error = (...a) => { errors.push(a.map(x => x?.stack || String(x)).join(' ')); };
test.after(() => { console.error = realError; setLang('tr'); });

const close = () => { UI.closeAllPanels(); for (const n of document.body.querySelectorAll('.sk-panel')) n.remove(); };
const panelText = () => document.body.querySelector('.sk-panel')?.textContent || '';

for (const lang of ['tr', 'en']) {
  test(`the founding screen builds in every state: ${lang}`, async () => {
    setLang(lang); errors.length = 0;
    const { g, p, sim } = setup();
    let waited = 0;
    const ctx = { g, sim, refresh() {}, map: null, toggleWait() { g.player.waiting = !g.player.waiting; waited++; } };
    openFounding(ctx); await tick();
    assert.ok(document.body.querySelector('.fd-wrap'), 'plan view');
    assert.ok(document.body.querySelectorAll('.fd-kind').length >= 1, 'village types offered');
    assert.ok(document.body.querySelectorAll('.fd-need .fd-row').length >= 8, 'needs listed');
    if (lang === 'en') assert.doesNotMatch(panelText(), /Yerleşimci|Temeli at|Köyün adı/);
    close();
    // the site, here and away
    F.startFounding(g, { name: F.nameOptions(g, 'west', 1)[0] });
    g.player.waiting = true;
    openFounding(ctx); await tick();
    assert.ok(document.body.querySelector('.fd-prog'), 'site view');
    close();
    p.x += 30;
    openFounding(ctx); await tick();
    assert.ok(document.body.querySelector('.fd-prog'));
    close();
    // not allowed yet: the screen still opens and says why
    g.player.founding = null; F.abandonFounding(g); g.clans[g.player.clan].tier = 1;
    openFounding(ctx); await tick();
    assert.ok(document.body.querySelector('.fd-wrap'));
    close();
    assert.deepEqual(errors, []);
  });
}

test('the painted view draws every ground and culture at every stage without throwing', () => {
  const cv = document.createElement('canvas'), c = cv.getContext('2d');
  for (const biome of Object.keys(F.GROUND)) for (const culture of ['west', 'empire', 'forest', 'north', 'highland', 'desert', 'steppe'])
    for (const prog of [0, 0.3, 0.6, 0.99]) paintSite(c, 420, 250, { biome, culture, prog, water: prog > 0.5, seed: 7, planning: prog === 0 });
});
