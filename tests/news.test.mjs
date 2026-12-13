import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, NEWS_PER_DAY } from '../src/sim/game.js';

function stub() {
  const g = Object.create(Game.prototype);
  Object.assign(g, { day: 10, hour: 8, notices: [], player: { partyId: 'pp' }, parties: { pp: { x: 0, y: 0 } }, emit() {} });
  return g;
}
test('far news arrives days later with its age; news of your own realm comes at once', () => {
  const g = stub();
  g.notifyFrom(NEWS_PER_DAY * 3.5, 0, 'Uzakta savaş', 'war');
  assert.equal(g.notices.length, 0); assert.equal(g.player.news.length, 1);
  g.notifyFrom(NEWS_PER_DAY * 3.5, 0, 'Bizim diyar savaşta', 'war', null, true);
  assert.equal(g.notices.length, 1);
  g.notifyFrom(20, 0, 'Yakında kuşatma', 'war');
  assert.equal(g.notices.length, 2);
  g.day = 12; g.deliverNews(); assert.equal(g.notices.length, 2);
  g.day = 13; g.deliverNews(); assert.equal(g.notices.length, 3);
  assert.match(g.notices[2].text, /3 gün önceki haber/);
});
test('a town near the event hears it early', () => {
  const g = stub();
  g.notifyFrom(1000, 0, 'Kale düştü', 'war');
  g.deliverNews(n => n.at <= g.day || Math.hypot(n.x - 900, n.y) < 700);
  assert.equal(g.notices.length, 1); assert.equal(g.player.news.length, 0);
});
