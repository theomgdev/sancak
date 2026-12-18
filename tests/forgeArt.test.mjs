import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { ARMOR_STYLES, ARMOR_METALS, ARMOR_PIECES, CRAFT_PARTS } from '../src/data/items.js';
import { drawArmor, drawWeapon } from '../src/ui/forgeArt.js';
import { GOOD_IDS } from '../src/data/goods.js';
import { paintGood } from '../src/ui/goodArt.js';

// Keep the geometry and palette in the signature, but don't freeze a specific
// drawing. tools/forgecheck.py also checks the actual pixels in the browser.
function render(paint, ...args) {
  const shadows = [], original = 'rgba(0,0,0,.55)';
  let shadow = original;
  const hash = createHash('sha256');
  const ctx = new Proxy({}, {
    get(_, key) {
      if (key === 'shadowColor') return shadow;
      if (key === 'canvas') return { width: paint === paintGood ? args[1] : 240 };
      return (...values) => {
        if (key === 'save') shadows.push(shadow);
        if (key === 'restore') {
          assert.ok(shadows.length, 'extra restore');
          shadow = shadows.pop();
        }
        if (paint === paintGood && ['fill','stroke','fillRect'].includes(key)) {
          assert.equal(shadow, 'transparent', args.join(' at '));
        }
        for (const v of values) if (typeof v === 'number') assert.ok(Number.isFinite(v), key);
        hash.update(key + '(' + values.join(',') + ')');
        if (key.startsWith('create')) return ctx;
      };
    },
    set(_, key, value) {
      if (key === 'shadowColor') shadow = value;
      if (typeof value === 'string') hash.update(key + value);
      return true;
    },
  });
  if (paint === paintGood) {
    paint(ctx,args[0]);
    assert.equal(shadow, original, args[0] + ' leaked its shadow setting');
  } else paint({ getContext: () => ctx, width: 240, height: paint === drawArmor ? 300 : 360 }, ...args);
  assert.equal(shadows.length, 0, 'repainting must start with the original transform and clip');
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

test('goods keep ink details free of repeated shadows at satchel and counter sizes', () => {
  for (const width of [32,56,112]) for (const id of GOOD_IDS) render(paintGood,id,width);
});
