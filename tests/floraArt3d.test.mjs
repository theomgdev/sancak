import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.js';
import { nodeKey, NODE_BASE } from '../src/render/terrain.js';
import { Meadow } from '../src/render/meadow.js';
import { MapRenderer } from '../src/render/mapRenderer.js';
import { SunShadows } from '../src/render/sunShadows.js';
import { createCommonUniforms } from '../src/render/shaders.js';
import { makeVegetationGeometries, rootHeight, packItems, VegetationManager, VEG_KINDS } from '../src/render/vegetation.js';

test('botanical silhouettes have grounded feet, reproducible relief and bounded LOD costs', () => {
  const far=makeVegetationGeometries(), near=makeVegetationGeometries(true), copy=makeVegetationGeometries(true);
  const budget=[100,170,103,64,79,64,18,40];
  for(const [i,kind] of VEG_KINDS.entries()){
    const tris=g=>g.index.count/3;
    assert.ok(tris(far[i])<=budget[i],kind);
    assert.ok(tris(near[i])>tris(far[i]) && tris(near[i])<=1100,kind);
    assert.deepEqual(near[i].attributes.position.array,copy[i].attributes.position.array);
    for(const g of [near[i],far[i]]){
      g.computeBoundingBox();
      assert.ok(g.boundingBox.min.y<0 && g.boundingBox.max.y>.25,kind);
      for (const a of Object.values(g.attributes)) assert.ok(a.array.every(Number.isFinite),kind);
      const n=g.attributes.normal;
      for(let j=0;j<n.count;j+=3)assert.ok(Math.abs(Math.hypot(n.getX(j),n.getY(j),n.getZ(j))-1)<.0001,kind);
    }
  }
  for(const g of near.concat(far,copy))g.dispose();
});

test('root height follows the displayed mesh, including negative tiles and fallback during swaps', () => {
  const key=nodeKey(0,-1,0), res={x0:-NODE_BASE,y0:0,step:NODE_BASE,V:2,
    position:[0,1,0, 0,4,0, 0,3,0, 0,5,0]};
  const terrain={displayed:new Set([key]),nodes:new Map([[key,{res}]])};
  assert.equal(rootHeight(terrain,-32,32,9),3-.07);
  assert.equal(rootHeight(terrain,-Number.EPSILON,32,9),4.5-.07);
  terrain.displayed.clear();
  assert.equal(rootHeight(terrain,-32,32,9),9);
});

test('near and distant batches partition the same trees during growth, zoom and lazy replacement', () => {
  const scene=new THREE.Scene(), veg=new VegetationManager({seed:25},scene,{});
  const camera=new THREE.PerspectiveCamera(45,1.6,.5,6000);
  camera.position.set(32,12,46);
  camera.lookAt(32,0,32); camera.updateMatrixWorld();
  const items=Array.from({length:90},(_,j)=>({
    kind:1, x:(j<80?31:97)+.01*j,y:0,z:32,rot:j*.37,s:1,c0:.86,c1:j/100,c2:0,rank:j/90
  }));
  veg.blocks.set('0,0',{bi:0,bj:0,rev:1,minY:0,maxY:0,data:packItems(items)});
  const frame=dist=>veg.update(camera,{x:32,y:32},dist,0);
  frame(16);
  const near=veg.meshes[VEG_KINDS.length+1];
  assert.equal(near.count,80);
  assert.equal(veg.meshes[1].count,10);
  for(let j=0;j<80;j++){
    assert.equal(near.instanceMatrix.array[j*16+12],Math.fround(items[j].x));
    assert.equal(near.instanceColor.array[j*3+1],Math.fround(items[j].c1));
  }
  veg.invalidateRect(0,0,128,128);
  for (const zoom of [16,38,44,51,58,145,31,16]){
    frame(zoom); assert.equal(veg.instanceCount(),90);
    if(zoom>=60)assert.equal(near.count,0);
  }
  frame(850); assert.equal(veg.instanceCount(),0);
  frame(16); assert.equal(near.count,80);
  veg.dispose(); assert.equal(scene.children.length,0);
});

test('every blossom face opens around the tip of a stalk instead of scaling from the ground', () => {
  const meadow=new Meadow(new THREE.Scene(),{},25,true);
  const {position:p,aBloom:b}=meadow.mesh.geometry.attributes;
  const tip=[0,Math.fround(.32),Math.fround(.01)];
  const at=j=>[p.getX(j),p.getY(j),p.getZ(j)];
  let attached=false;
  for(let i=0;i<p.count;i+=3){
    if(b.getX(i)>0)assert.deepEqual(at(i),tip);
    else if(p.getY(i+2)===tip[1]){assert.deepEqual(at(i+2),tip);attached=true;}
  }
  assert.ok(attached && b.array.includes(1) && b.array.includes(2));
  assert.ok(p.count/3<=21);
  meadow.dispose();
});

test('shadow cache follows a broadleaf-only block even when no conifer was uploaded', () => {
  const scene=new THREE.Scene(), U=createCommonUniforms();
  const veg=new VegetationManager({seed:25},scene,U);
  const camera=new THREE.PerspectiveCamera(45,1.6,.5,6000);
  camera.position.set(32,12,46);
  camera.lookAt(32,0,32); camera.updateMatrixWorld();
  const shadows=new SunShadows(U,128);
  const rig={dist:16,target:{x:32,y:32},targetY:0};
  const renderer={getRenderTarget(){return null;},setRenderTarget(){},render(){}};
  function frame(time){
    veg.update(camera,rig.target,rig.dist,0);
    MapRenderer.prototype.render.call({renderer,scene,camera,shadows,rig,time,veg,
      terrain:{revision:1},settlements:{emitterVersion:1},bridges:{version:1}});
  }
  frame(0);
  const visible=packItems([{kind:1,x:31,y:0,z:32,rot:0,s:1,c0:.95,c1:.5,c2:0,rank:.4}]);
  veg.blocks.set('0,0',{bi:0,bj:0,rev:1,minY:0,maxY:0,data:visible});
  frame(1); frame(2);
  assert.equal(veg.instanceCount(),1);
  assert.equal(shadows.updates,2,'one shadow refresh for the newly visible tree');
  veg.enabled=false; frame(3); frame(4);
  assert.equal(shadows.updates,3,'the last tree leaves no ghost shadow');
  shadows.dispose(); veg.dispose();
});
