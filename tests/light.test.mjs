import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.js';
import { SunShadows } from '../src/render/sunShadows.js';
import { createCommonUniforms } from '../src/render/shaders.js';
import { groundTexture } from '../src/render/textures.js';

test('light-space captures are cached and restore scene state even on failure', () => {
  const U = createCommonUniforms(), shadow = new SunShadows(U, 128);
  const scene = new THREE.Scene(), rig = {dist: 35, target: {x:2,y:3}, targetY: 5};
  const renderer = { getRenderTarget() { return this.rt; }, setRenderTarget(rt) { this.rt = rt; }, render() {} };
  shadow.update(renderer,scene,rig,0,'A');
  shadow.update(renderer,scene,rig,3,'A');
  assert.equal(shadow.updates,1);
  rig.target.x += 90;
  shadow.update(renderer,scene,rig,4,'A');
  assert.equal(shadow.updates,2);
  renderer.render = () => { throw Error('interrupted'); };
  assert.throws(()=>shadow.update(renderer,scene,rig,6,'B'));
  assert.equal(scene.overrideMaterial,null);
  assert.equal(renderer.rt,undefined);
  shadow.dispose();
  assert.equal(U.uShadeDepth.value,null);
});
test('meadow texture is deterministic, mipmapped and seed specific', () => {
  const tex = groundTexture(125);
  assert.equal(tex.generateMipmaps,true);
  assert.deepEqual(tex.image.data, groundTexture(125).image.data);
  assert.notDeepEqual(tex.image.data, groundTexture(126).image.data);
});
