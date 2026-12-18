import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { ARMOR_STYLES, ARMOR_METALS, ARMOR_PIECES, CRAFT_PARTS } from '../src/data/items.js';
import { drawArmor, drawWeapon } from '../src/ui/forgeArt.js';

// Keep the geometry and palette in the signature, but don't freeze a specific
// drawing. tools/forgecheck.py also checks the actual pixels in the browser.
function render(paint, ...args) {
  let depth = 0;
  const hash = createHash('sha256');
  const ctx = new Proxy({}, {
    get(_, key) {
      return (...values) => {
        if (key === 'save') depth++;
        if (key === 'restore') assert.ok(--depth >= 0, 'extra restore');
        for (const v of values) if (typeof v === 'number') assert.ok(Number.isFinite(v), key);
        hash.update(key + '(' + values.join(',') + ')');
        if (key.startsWith('create')) return ctx;
      };
    },
    set(_, key, value) {
      if (typeof value === 'string') hash.update(key + value);
      return true;
    },
  });
  paint({ getContext: () => ctx, width: 240, height: paint === drawArmor ? 300 : 360 }, ...args);
  assert.equal(depth, 0, 'repainting must start with the original transform and clip');
  return hash.digest('hex');
}

test('each kind and grade of armour has a stable, separate preview', () => {
  const seen = new Set();
  for (const {id:piece} of ARMOR_PIECES) for (const {id:style} of ARMOR_STYLES) {
    for (const {mat} of style === 'leather' ? [{mat:null}] : ARMOR_METALS) {
      const signature = render(drawArmor, piece, style, mat);
      assert.ok(!seen.has(signature), [piece, style, mat].join('/'));
      seen.add(signature);
    }
  }
  assert.equal(render(drawArmor, 'legs', 'scale', 'steel'), render(drawArmor, 'legs', 'scale', 'steel'));
});

test('all individual forge fittings can be recognised before the next part is selected', () => {
  const seen = new Set();
  for (const [slot, parts] of Object.entries(CRAFT_PARTS)) for (const {id} of parts) {
    const signature = render(drawWeapon, { [slot]: id });
    assert.ok(!seen.has(signature), id);
    seen.add(signature);
  }
});
