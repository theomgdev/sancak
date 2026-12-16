import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, craftWeapon, craftArmor, CRAFT_PARTS } from '../src/data/items.js';
import { GOOD_IDS } from '../src/data/goods.js';
import { GOOD_GLYPHS, paintGood } from '../src/ui/goodArt.js';
import { paintItem, hasOwnLook, paintTroopClass, troopClassItem } from '../src/ui/itemArt.js';

// A canvas stand-in that records every drawing call (numbers rounded), so two icons that draw the
// same thing give the same signature.
function recorder() {
  const log = [];
  const r = v => typeof v === 'number' ? Math.round(v * 10) / 10 : typeof v === 'string' ? v : '';
  const ctx = new Proxy({}, {
    get(o, k) { if (k in o) return o[k]; if (k === 'canvas') return { width: 32, height: 32 }; return (...a) => { log.push(k + '(' + a.map(r).join(',') + ')'); if (k === 'createLinearGradient' || k === 'createRadialGradient') return { addColorStop() {} }; }; },
    set(o, k, v) { log.push(k + '=' + r(v)); o[k] = v; return true; },
  });
  return { ctx, sig: () => log.join(';'), n: () => log.length };
}
const sigOf = paint => { const rec = recorder(); paint(rec.ctx); return { sig: rec.sig(), n: rec.n() }; };

test('every good has its own drawing, none borrowed from another good', () => {
  const seen = new Map();
  for (const gid of GOOD_IDS) {
    assert.ok(GOOD_GLYPHS[gid], `no glyph for good ${gid}`);
    const { sig, n } = sigOf(c => paintGood(c, gid));
    assert.ok(n > 8, `glyph for ${gid} draws almost nothing`);
    assert.ok(!seen.has(sig), `${gid} looks exactly like ${seen.get(sig)}`);
    seen.set(sig, gid);
  }
});

test('isolated equipment gets the material pass while badge grounds retain their own colours',()=>{
  for (const it of Object.values(ITEMS)) {
    const {sig} = sigOf(c=>paintItem(c,it));
    assert.match(sig,/globalCompositeOperation=source-atop/);
    assert.match(sig,/createRadialGradient/);
    assert.ok(sig.endsWith('restore()'));
  }
  assert.doesNotMatch(sigOf(c=>paintTroopClass(c,'inf','steppe',3)).sig,/globalCompositeOperation=source-atop/);
});

test('every catalogue item has a look of its own, and no two items draw the same picture', () => {
  const seen = new Map();
  for (const it of Object.values(ITEMS)) {
    if (it.crafted) continue;
    assert.ok(hasOwnLook(it), `item ${it.id} (${it.type}) has no look of its own`);
    const { sig, n } = sigOf(c => paintItem(c, it));
    assert.ok(n > 12, `icon for ${it.id} draws almost nothing`);
    assert.ok(!seen.has(sig), `${it.id} looks exactly like ${seen.get(sig)}`);
    seen.set(sig, it.id);
  }
});

test('forged weapons and armour are drawn from their parts, and different parts give different pictures', () => {
  const sigs = new Set();
  const grips = { blade: ['grip_short', 'grip_long'], head: ['haft_short', 'haft_long', 'pole'] };
  for (const b of CRAFT_PARTS.blade.filter(p => p.material === 'steel')) {
    const it = craftWeapon({ blade: b.id, guard: 'guard_bar_steel', grip: 'grip_short' });
    assert.ok(it, b.id);
    const { sig, n } = sigOf(c => paintItem(c, it)); assert.ok(n > 12); sigs.add(sig);
  }
  for (const h of CRAFT_PARTS.head.filter(p => p.material === 'steel')) {
    const grip = (h.kind === 'spear' || h.kind === 'halberd') ? 'pole' : 'haft_mid';
    const it = craftWeapon({ head: h.id, grip });
    assert.ok(it, h.id);
    const { sig, n } = sigOf(c => paintItem(c, it)); assert.ok(n > 12); sigs.add(sig);
  }
  assert.equal(sigs.size, CRAFT_PARTS.blade.filter(p => p.material === 'steel').length + CRAFT_PARTS.head.filter(p => p.material === 'steel').length);
  for (const piece of ['head', 'body', 'hands', 'legs']) for (const st of ['leather', 'scale', 'mail', 'lamellar', 'plate']) {
    const it = craftArmor(piece, st, st === 'leather' ? null : 'fine_steel');
    assert.ok(it, piece + st);
    assert.ok(sigOf(c => paintItem(c, it)).n > 12, `${piece} ${st}`);
  }
  assert.ok(grips);
});

test('troop badges show each class its own weapon or mount, in the troop\'s culture where one exists', () => {
  for (const cul of [null, 'steppe', 'north', 'west', 'desert', 'empire', 'forest', 'highland']) {
    const sigs = new Set();
    for (const cls of ['inf', 'spear', 'shield', 'arc', 'xbow', 'skirm', 'cav', 'hcav', 'harc']) {
      const it = troopClassItem(cls, cul, 2);
      assert.ok(it, `${cls} ${cul}`);
      sigs.add(sigOf(c => paintTroopClass(c, cls, cul, 2)).sig);
    }
    assert.equal(sigs.size, 9, `badges repeat for ${cul}`);
  }
  assert.equal(troopClassItem('arc', 'steppe', 2).culture, 'steppe');
});
