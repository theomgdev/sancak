import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from '../src/vendor/three.module.js';
import { SettlementLayer, buildSettlementArrays } from '../src/render/settlementMeshes.js';
import { createCommonUniforms } from '../src/render/shaders.js';

const island={id:'S',x:152,y:0};
const harbour={x:63,y:0,dx:1,dy:0,island};
const town={id:'T',kind:'town',culture:'west',x:0,y:0,size:.44,harbour};

test('pier and island close-ups use their own focus distance and retain city LOD', () => {
  const layer=new SettlementLayer(new Scene(),createCommonUniforms(),null,()=>0);
  try {
    layer.setList([town]);
    const e=layer.entries.get(town.id);
    function frame(x,zoom=16) {
      layer.update(Infinity,{x,y:zoom,z:10},0,{x,y:0,zoom});
      return e.mesh.geometry;
    }
    const middle=frame(106);
    assert.equal(e.close,false);
    const islandView=frame(island.x);
    assert.equal(e.close,false);
    assert.ok(islandView.index.count>middle.index.count,'island has independent detail');
    assert.equal(frame(112),islandView,'retain detail inside hysteresis');
    assert.equal(frame(harbour.x),islandView,'one merged coastal mesh');
    assert.equal(frame(harbour.x,88).index.count,middle.index.count);
    assert.ok(frame(0).index.count>middle.index.count);
    assert.equal(e.coastClose,false);
    assert.equal(e.close,true);
  } finally { layer.dispose(); }
});

test('the skiff clears the longest possible shore and floats at sea level for either bearing', () => {
  const {x,y}=island;
  for(const sign of [-1,1]){
    const h={x:harbour.x*sign,y:0,dx:sign,dy:0,island:{...island,x:x*sign,y}};
    const {arrays:a,baseY}=buildSettlementArrays({...town,harbour:h},()=>12);
    let keel=0;
    for(let i=0;i<a.count;i++){
      // In island space the dock extends along positive Z toward the mainland.
      const u=sign*a.position[i*3+2],v=x-sign*a.position[i*3];
      const height=a.position[i*3+1]+baseY;
      if(Math.abs(u)>6 || Math.abs(v)>6 || Math.abs(height+.27*.42)>.0001)continue;
      assert.ok(u>0,'keel clears the pier');
      assert.ok(v>5.45*.83,'no submerged hull point lies inside the shoreline');
      keel++;
    }
    assert.ok(keel>=8);
  }
});

test('lamps mark the seaward and landward piles with no jump when the pier gains detail', () => {
  const across={...town,harbour:{x:0,y:63,dx:0,dy:1}};
  for(const coastClose of [false,true]){
    const {emitters,baseY}=buildSettlementArrays({...across,coastClose},()=>18);
    const lights=emitters.filter(e=>e.z>60);
    assert.equal(lights.length,2);
    for(const [i,light] of lights.entries()){
      assert.ok(Math.abs(light.x-.57)<.001);
      assert.ok(Math.abs(light.y+baseY-.746)<.001);
      assert.ok(Math.abs(light.z-63.15-6.48*i)<.001);
    }
  }
});
