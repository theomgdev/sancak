// Run: node --test tests/vegetation.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.js';
import { World } from '../src/world/worldgen.js';
import { VegetationManager } from '../src/render/vegetation.js';

test('trees stay on screen while their block is being re-scattered', () => {
  const world = new World(4242);
  const veg = new VegetationManager(world, new THREE.Scene(), {});
  const camera = new THREE.PerspectiveCamera(45, 1.6, 1, 6000);
  camera.position.set(0, 220, 220); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  const frame = deadline => veg.update(camera, { x: 0, y: 0 }, 250, deadline);
  frame(Infinity);
  const full = veg.instanceCount();
  assert.ok(full > 0, 'something grows here');
  veg.invalidateRect(-60, -60, 60, 60); // a town nearby grew
  frame(0); // a frame with no time to spare
  assert.equal(veg.instanceCount(), full, 'nothing vanished');
  veg.setExclude(() => true); // and now everything must go, once rebuilt
  frame(0);
  assert.equal(veg.instanceCount(), full);
  frame(Infinity);
  assert.equal(veg.instanceCount(), 0);
});
