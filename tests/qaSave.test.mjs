import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { createPlayer, playerParty } from '../src/sim/player.js';
import { saveGame, loadGame, deleteSave, listCampaigns, coalesce, deserialize, serialize } from '../src/sim/save.js';

function game() {
  const g=new Game(409);
  createPlayer(g,{name:'Ece',culture:'steppe',gold:510,x:1,y:2});
  g.player.campaignId='a';
  return g;
}

// Model transactions separately from open/request success. Browsers may abort
// a transaction after the operation itself has succeeded (e.g. disk full).
function storage(t, options={}) {
  const local=new Map(), db=new Map();
  const original=['localStorage','indexedDB'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]);
  t.after(()=>{for(const [k,d] of original) if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];});
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:k=>local.get(k)??null, removeItem:k=>local.delete(k),
    setItem(k,v){if(options.full && k==='sancak.campaigns') throw Error('quota');local.set(k,v);}
  }});
  const later=fn=>{const req={};queueMicrotask(()=>fn(req));return req;};
  const connection={close(){},transaction(){
    const tx={objectStore:()=>({
      put(v,k){queueMicrotask(()=>{
        if(options.abort)tx.onabort?.();
        else if(options.fail)tx.onerror();
        else {db.set(k,v);tx.oncomplete();}
      });},
      get(k){return later(req=>{req.result=db.get(k);req.onsuccess();});},
      delete(k){queueMicrotask(()=>{if(!options.fail)db.delete(k);tx.oncomplete();});}
    })};
    return tx;
  }};
  Object.defineProperty(globalThis,'indexedDB',{configurable:true,value:{open:()=>later(req=>{
    if(options.blocked)req.onblocked?.();else {req.result=connection;req.onsuccess();}
  })}});
  return {local,db};
}
function within(job){
  let timeout;
  return Promise.race([job,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('pending')),300);})])
    .finally(()=>clearTimeout(timeout));
}
test('an aborted transaction falls back instead of hanging the save prompt', async t=>{
  storage(t,{abort:true});assert.equal(await within(saveGame(game())),true);
});
test('a blocked database upgrade releases the loading screen',async t=>{
  storage(t,{blocked:true});assert.equal(await within(saveGame(game())),true);
});
test('a fallback checkpoint wins over an older inaccessible database slot',async t=>{
  const options={};storage(t,options);const g=game();
  await saveGame(g);g.day=14;options.fail=true;await saveGame(g);options.fail=false;
  assert.equal((await loadGame('a')).day,14);
});
test('simultaneous title list reads import a legacy character exactly once',async t=>{
  const {local,db}=storage(t);
  local.set('sancak.save.meta','{"name":"Ece"}');db.set('slot1',serialize(game()));
  await Promise.all([listCampaigns(),listCampaigns()]);
  assert.equal((await listCampaigns()).length,1);
});
test('broken legacy JSON never consumes the original save during migration',async t=>{
  const {local,db}=storage(t);
  local.set('sancak.save.meta','{"name":"Ece"}');db.set('slot1','{');
  assert.equal((await listCampaigns()).length,0);assert.equal(db.get('slot1'),'{');
});
test('failed menu updates cannot destroy a campaign behind the user’s back',async t=>{
  const options={};storage(t,options);await saveGame(game());options.full=true;
  await deleteSave('a');assert.ok(await loadGame('a'));
});
test('a selected slot cannot overwrite another campaign after legacy import',async t=>{
  const {db}=storage(t);db.set('camp_b',serialize(game()));
  const g=await loadGame('b');assert.equal(g.player.campaignId,'b');
});
test('incomplete campaign objects are rejected before continuing into the map',async t=>{
  const {db}=storage(t);db.set('camp_b','{"seed":10,"player":{}}');
  assert.equal(!!await loadGame('b'),false);
});
test('a synchronous writer failure does not poison all later save requests',async()=>{
  let i=0;const save=coalesce(()=>{if(++i===1)throw Error('write');return i;});
  await assert.rejects(save());assert.equal(await save(),2);
});
test('a checkpoint preserves the remaining march including its next turning point',()=>{
  const g=game(),p=playerParty(g);
  p.target={type:'point'};p.path=[[11.1234,5],[80,40]];p.tx=80;p.ty=40;
  assert.deepEqual(playerParty(deserialize(serialize(g))).path,p.path);
});
test('a fractional training balance does not get rounded into a free promotion',()=>{
  const g=game(),p=playerParty(g);
  p.troops=[{id:'levy',count:2,wounded:1,xp:49.8}];
  assert.deepEqual(playerParty(deserialize(serialize(g))).troops,p.troops);
});
