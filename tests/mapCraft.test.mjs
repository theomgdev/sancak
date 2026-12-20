import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from '../src/vendor/three.module.js';
import { World } from '../src/world/worldgen.js';
import { MeshBuilder, hexToLinear } from '../src/render/meshBuilder.js';
import { tent, siegeTower, trebuchet } from '../src/render/mapCraft.js';
import { buildSettlementArrays, SettlementLayer } from '../src/render/settlementMeshes.js';
import { buildBridgeArrays, BridgeLayer } from '../src/render/bridgeMeshes.js';
import { createCommonUniforms } from '../src/render/shaders.js';

const paint={craft:true,wood:hexToLinear('#815734')};
const ground=(x,z)=>10+.024*x-.036*z;
function valid(a){
  for(const v of Object.values(a))if(ArrayBuffer.isView(v))assert.ok(v.every(Number.isFinite));
  assert.ok(a.index.every(i=>i<a.count));
  assert.equal(a.position.length,3*a.count);
}
function somePoint(a,fn){
  const p=a.position;
  for(let i=0;i<p.length;i+=3)if(fn(p[i],p[i+1],p[i+2]))return true;
  return false;
}

test('landmarks keep the same lights and footprint while the camera reveals local carving',()=>{
  const layer=new SettlementLayer(new Scene(),createCommonUniforms(),null,ground);
  try{
    for(const kind of ['shrine','ruin','cave','hideout']){
      const site={id:kind,kind,culture:'steppe',x:0,y:0};
      const a=buildSettlementArrays(site,ground),b=buildSettlementArrays({...site,close:false},ground);
      valid(a.arrays);
      assert.deepEqual(a.emitters,b.emitters);
      assert.deepEqual(a.arrays.position,buildSettlementArrays(site,ground).arrays.position);
      assert.equal(a.radius,b.radius);
      assert.ok(a.triCount>b.triCount && a.triCount<4000);
      layer.setList([site]);
      layer.update(Infinity,{x:0,y:11,z:10},0,{x:0,y:0,zoom:16});
      assert.equal(layer.get(kind).mesh.geometry.index.count,3*a.triCount);
    }
  }finally{layer.dispose();}
});

test('both tent cuts have two outward faces and all stakes stay inside the checked plot',()=>{
  for(const ridge of [false,true]){
    const b=new MeshBuilder();
    tent(b,paint,0,0,0,1,paint.wood,Math.PI/2,ridge);
    const a=b.arrays();
    valid(a);
    assert.ok(!somePoint(a,(x,y,z)=>Math.hypot(x,z)>1.01));
    for(const side of [-1,1]){
      assert.ok(a.normal.some((v,i)=>i%3===0&&v*side>.5&&a.normal[i+1]>.2&&a.position[i+1]>1));
    }
  }
});

test('siege engines rest on two axles with wheels on both sides, not horizontal disks',()=>{
  for(const draw of [siegeTower,trebuchet]){
    const b=new MeshBuilder();
    draw(b,paint,0,0,0,0);
    const a=b.arrays();
    valid(a);
    for(const sx of [-1,1])for(const sz of [-1,1])
      assert.ok(somePoint(a,(x,y,z)=>y<0 && sx*x>.3 && sz*z>.36));
  }
});

test('all four bridge crafts keep a navigable, finite mesh and preserve the damage state on zoom',()=>{
  const w=new World(556126989);
  for(const [i,j,style] of [[7,2,'stone'],[1,1,'pointed'],[4,5,'boats'],[9,3,'timber']]){
    const site=w.siteInCell('town',i,j), br=w.siteBridge(site);
    assert.equal(br.style,style);
    for(const broken of [false,true]){
      const near=buildBridgeArrays(br,.75,broken,true),far=buildBridgeArrays(br,.75,broken,false);
      valid(near.arrays);
      assert.ok(near.triCount>far.triCount && near.triCount<12000);
      assert.deepEqual(near.emitters,far.emitters);
      if(style==='boats'&&!broken)for(const t of [-1,1]){
        assert.ok(somePoint(near.arrays,(x,y,z)=>Math.abs(x)<2&&z*t>1.5&&y>.24));
        assert.ok(somePoint(near.arrays,(x,y,z)=>Math.abs(x)<2&&z*t>1&&y<0));
      }
    }
    const layer=new BridgeLayer(new Scene(),createCommonUniforms(),null,w);
    try{
      layer.setSites([site]);layer.setOut([br.site]);
      const frame=d=>layer.update({x:br.cx+d,y:8,z:br.cy}), read=()=>layer.entries.get(br.id);
      let released=false;
      read().mesh.geometry.addEventListener('dispose',()=>{released=true;});
      frame(32);
      assert.ok(released && read().broken && read().close);
      const mesh=read().mesh;
      frame(67);
      assert.equal(read().mesh,mesh);
      frame(99);
      assert.ok(read().broken&&!read().close);
      assert.equal(layer.group.children.length,1);
    }finally{layer.dispose();}
  }
});
