import test from 'node:test';
import assert from 'node:assert/strict';

test('embedded campaigns show backup guidance without offering install or registering a worker', async t => {
  let calls = 0;
  const mocks = {
    window: { self:{}, top:{}, addEventListener() {} },
    navigator: { serviceWorker:{ register() { calls++; throw Error('unexpected registration'); } } },
    location: { search:'' },
    document: { documentElement:{}, querySelectorAll:()=>[], createElement:()=>({setAttribute(){}}) }
  };
  for (const [key, value] of Object.entries(mocks)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, {value, configurable:true});
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
  }
  const { offlineStatus } = await import('../src/ui/offline.js');
  const { installLink } = await import('../src/ui/install.js');
  assert.match(offlineStatus().textContent, /yedeğini indir/);
  assert.equal(installLink(), null);
  assert.equal(calls, 0);
});
