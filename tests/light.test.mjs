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


import { SettlementLayer } from '../src/render/settlementMeshes.js';
import { paintStreets } from '../src/render/streets.js';

test('city detail and streets survive a return trip without keeping distant geometry', () => {
  const layer = new SettlementLayer(new THREE.Scene(),createCommonUniforms(),null,()=>5);
  const town = {id:'t',x:0,y:0,size:1,culture:'steppe',kind:'town'};
  const view = x => layer.update(Infinity,{x,y:32,z:20},0,{x,y:0});
  layer.setList([town]);
  const e = layer.entries.get('t');
  view(0);
  assert.ok(e.plan?.houses.length > 15);
  const vertices = e.mesh.geometry.attributes.position.count;
  const grid = new Uint8Array(256*256*4);
  paintStreets(grid,256,e.plan);
  for (let c=0;c<4;c++) assert.ok(grid.some((x,i)=>i%4===c && x>32));
  view(350);
  assert.equal(e.detail,2);
  view(520);
  assert.equal(e.detail,1);
  assert.ok(e.mesh.geometry.attributes.position.count < vertices/5);
  view(3400);
  assert.equal(e.mesh,null);
  assert.equal(e.group.parent,null);
  view(10);
  assert.equal(e.group.parent, layer.group);
  assert.equal(e.mesh.geometry.attributes.position.count,vertices);
  const copy = grid.slice();
  paintStreets(grid,256,e.plan);
  assert.deepEqual(grid,copy);
  layer.dispose();
});
