import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from '../src/vendor/three.module.js';
import { createCommonUniforms } from '../src/render/shaders.js';
import { MeshBuilder } from '../src/render/meshBuilder.js';
import { ATLAS } from '../src/render/textures.js';
import { SettlementLayer, buildSettlementArrays, STYLES } from '../src/render/settlementMeshes.js';
import { frontage, gableArt } from '../src/render/settlementArt.js';

test('near architecture preserves streets, emitters and banners across cultures', () => {
  for (const culture of Object.keys(STYLES)) {
    for (const kind of ['town', 'castle', 'village']) {
      const site={id:'artisan',culture,kind,size:.88};
      const height=(x,z)=>12+.01*x+.023*z;
      const near=buildSettlementArrays(site,height,1);
      const far=buildSettlementArrays({...site,close:false},height,1);
      for (const k of ['plan','emitters','banners','radius','top','baseY']) assert.deepEqual(near[k],far[k],culture+' '+kind+' '+k);
      const a=near.arrays;
      assert.ok(a.count>far.arrays.count);
      assert.ok(a.index.length/3<60000,'close mesh should stay within its triangle budget');
      assert.ok(a.index.every(i=>i<a.count));
      for (const attr of ['position','aColor','aAnim','normal']) assert.ok(a[attr].every(Number.isFinite));
    }
  }
});

test('courtyard trees stand clear of felt roofs on their own and neighbouring plots', () => {
  const desc={id:'tree0',culture:'steppe',kind:'village',size:.95};
  const {arrays:a,plan}=buildSettlementArrays(desc,()=>12,1);
  let trunkVertices=0;
  for (let i=0;i<a.count;i++) {
    const [x,y,z]=a.position.subarray(i*3,i*3+3);
    if (Math.abs(y+.25)>1e-6 || !ATLAS.wood.every((v,k)=>Math.abs(a.aRect[i*4+k]-v)<1e-6)) continue;
    trunkVertices++;
    // Maximum yurt radius including the overhang is (.42 + 1.25*.22)*1.04.
    assert.ok(plan.houses.every(h=>Math.hypot(x-h.x,z-h.z)>.724));
  }
  assert.ok(trunkVertices>0);
});

test('small house windows leave room for the door, lofts have no floating door and both gable ends reach the ridge', () => {
  const c=[.49,.35,.22], P={dark:c,stone:c,wood:c,window:c,accent:[c],plaster:c};
  for (const craft of [true,false]) for (const loft of [true,false]) {
    const b=new MeshBuilder();
    frontage(b,{...P,craft},STYLES.west,.76,.68,.74,{shape:42,loft});
    const a=b.arrays();
    let minFront=Infinity,lightCount=0;
    for (let i=0;i<a.count;i++) {
      const [x,y,z]=a.position.subarray(i*3,i*3+3);
      if (z<.371 || Math.abs(x)>.38) continue;
      if (a.aAnim[4*i]>0) {
        assert.ok(Math.abs(x)>.132);
        lightCount++;
      }
      if (Math.abs(x)<.132 && y>=0) minFront=Math.min(minFront,y);
    }
    assert.equal(lightCount,8);
    if (!loft) assert.equal(minFront,0);
    else assert.ok(minFront>0);
    const ends=new MeshBuilder();
    gableArt(ends,{...P,craft},1.1,.86,.71,.665,.12);
    const g=ends.arrays();
    for (const s of [-1,1]) {
      assert.ok(g.position.some((x,i)=>i%3===0 && Math.abs(x-s*.556)<.001 && Math.abs(g.position[i+1]-1.375)<.001));
    }
  }
});

test('close trim has hysteresis, reuses material and disposes old meshes on zoom changes', () => {
  const layer=new SettlementLayer(new Scene(),createCommonUniforms(),null,()=>5);
  layer.setList([{id:'A',x:0,y:0,culture:'north',kind:'castle'}]);
  const e=layer.get('A');
  const view=x=>layer.update(Infinity,{x,y:14,z:0},0,{x,y:0,zoom:14});
  try {
    view(56);
    const middle=e.mesh.geometry, mat=e.mat;
    assert.equal(e.close,false);
    let disposed=false;
    middle.addEventListener('dispose',()=>{disposed=true;});
    view(40);
    const close=e.mesh.geometry;
    assert.equal(e.close,true);
    assert.equal(disposed,true);
    assert.equal(e.mat,mat);
    assert.ok(close.index.count>middle.index.count);
    view(60);
    assert.equal(e.mesh.geometry,close);
    view(70);
    assert.equal(e.close,false);
    assert.deepEqual(e.mesh.geometry.attributes.position.array,middle.attributes.position.array);
    view(35);
    assert.deepEqual(e.mesh.geometry.attributes.position.array,close.attributes.position.array);
  } finally { layer.dispose(); }
});
