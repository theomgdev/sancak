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


import { groundAt, Meadow } from '../src/render/meadow.js';
test('meadow heights follow both terrain diagonals, stable on revisit and bounded at long range', () => {
  const p = Float32Array.from([0,1,0, 2,4,0, 4,8,0, 0,2,2, 2,2,2, 4,1,2, 0,1,4, 2,1,4, 4,1,4]);
  const res={position:p,V:3,x0:0,y0:0,step:2,normal:new Float32Array(27).fill(1),
    aColor:Float32Array.from(Array(9).fill([.1,.2,.05]).flat()),aMisc:new Float32Array(36)};
  assert.equal(groundAt(res,0,0,.5,.5),1.5);
  assert.equal(groundAt(res,1,0,.5,.5),5);
  assert.equal(groundAt(res,1,0,.9,.9).toFixed(1),'1.8');
  const meadow=new Meadow(new THREE.Scene(),createCommonUniforms(),35,true,3);
  const id='0:0:0';
  const terrain={revision:1,displayed:new Set([id]),nodes:new Map([[id,{res}]])};
  const draw=(x,zoom)=>meadow.update(terrain,{x,y:2},zoom,{query:()=>[]},{distance:()=>100});
  draw(1,17);
  assert.equal(meadow.mesh.geometry.instanceCount,3);
  const roots=meadow.roots.array.slice();
  draw(230,20);
  assert.equal(meadow.mesh.geometry.instanceCount,0);
  draw(1,17);
  assert.deepEqual(meadow.roots.array,roots);
  draw(1,140);
  assert.equal(meadow.mesh.visible,false);
  meadow.dispose();
});


import { Lanes, villageLane } from '../src/render/lanes.js';
test('cart tracks start at the actual gate, reject cliffs and water, and expire after scrolling', () => {
  const layer = new SettlementLayer(new THREE.Scene(),createCommonUniforms(),null,()=>5);
  const town={id:'t',x:0,y:0,size:.9,culture:'steppe',kind:'town'};
  const village={id:'v',x:73,y:15,size:.4,kind:'village',boundTo:'t'};
  layer.setList([town]);
  layer.update(Infinity,{x:0,y:31,z:22},0,{x:0,y:0});
  const gate=layer.entries.get('t').plan.gate;
  const path=villageLane(village,town,()=>5);
  assert.ok(Math.abs(Math.cos(gate)-path[0][0]/Math.hypot(...path[0])) < 1e-6);
  assert.deepEqual(path.at(-1),[73,15]);
  assert.equal(villageLane(village,town,x=>x<40?5:-3),null);
  assert.equal(villageLane(village,town,x=>x<40?5:26),null);
  const lanes=new Lanes({uniforms:{uLaneArea:{value:new THREE.Vector4()},uLanes:{}}},()=>5);
  lanes.setSites([village,town]); lanes.update({x:0,y:0},80);
  assert.ok(lanes.contains(73,15));
  lanes.update({x:1300,y:0},80);
  assert.equal(lanes.routes.size,0);
  assert.equal(lanes.contains(73,15),false);
  lanes.dispose(); layer.dispose();
});
