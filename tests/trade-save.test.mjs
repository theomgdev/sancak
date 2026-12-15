// Run: node --test tests/trade-save.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { priceFor, GOOD_IDS } = await import('../src/data/goods.js');
const P = await import('../src/sim/player.js');
const { coalesce } = await import('../src/sim/save.js');

test('buying a unit and selling it straight back never pays, however thin the shelf', () => {
  const g = { day: 0, player: { heroId: 'h', gold: 1e9, inventory: { goods: {} }, stats: { traded: 0 }, buyLog: {} }, heroes: { h: { skills: { trade: 0 }, equip: {} } }, notify() { } };
  for (const gid of GOOD_IDS) for (const demand of [0.7, 3, 30]) for (const pros of [1000, 6000]) {
    const sim = { price: (s, id) => priceFor(id, s.market[id] || 0, demand, pros) };
    for (let stock = 1; stock <= 12; stock++) {
      const s = { id: 's', market: { [gid]: stock } };
      const paid = P.buyGood(g, sim, s, gid, 1).spent, got = P.sellGood(g, sim, s, gid, 1).earned;
      assert.ok(got <= paid, `${gid} stock ${stock} demand ${demand}: paid ${paid}, got ${got}`);
    }
  }
});

test('a save asked for while one is being written is not dropped', async () => {
  let state = 1; const written = [];
  const save = coalesce(async () => { const now = state; await new Promise(r => setTimeout(r, 5)); written.push(now); });
  const a = save(); state = 2; const b = save(); state = 3; const c = save();
  await Promise.all([a, b, c]);
  assert.deepEqual(written, [1, 3]);
  await save();
  assert.deepEqual(written, [1, 3, 3]);
});


test('callers waiting for a save see the final write failure before leaving a campaign', async () => {
  let writes=0;
  const save=coalesce(async () => ++writes === 1);
  const results=await Promise.all([save(),save(),save()]);
  assert.deepEqual(results,[false,false,false]);
});
test('the old single campaign survives failed migration and can be reopened on retry',async t=>{
  const old=globalThis.localStorage;
  t.after(()=>{if (old===undefined) delete globalThis.localStorage; else globalThis.localStorage=old;});
  const {listCampaigns}=await import('../src/sim/save.js');
  const data=new Map([['sancak.save.slot1','{"player":{}}'],['sancak.save.meta','{"name":"Ayla"}']]);
  let full=true;
  globalThis.localStorage={getItem:k=>data.get(k),removeItem:k=>data.delete(k),
    setItem(k,v) { if(full && k==='sancak.campaigns') throw Error('quota'); data.set(k,v); }};
  assert.deepEqual(await listCampaigns(),[]);
  assert.equal(data.get('sancak.save.slot1'),'{"player":{}}');
  full=false;
  const list=await listCampaigns();
  assert.equal(list.length,1);
  assert.equal(list[0].name,'Ayla');
  assert.equal(data.has('sancak.save.slot1'),false);
  assert.equal(JSON.parse(data.get('sancak.camp_'+list[0].id)).player.campaignId,list[0].id);
});
