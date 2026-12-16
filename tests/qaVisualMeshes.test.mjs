import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSettlementArrays as build } from '../src/render/settlementMeshes.js';

const base={id:'camp',kind:'village',culture:'west',x:0,y:0,size:.5};
const flat=()=>12;
function points(mesh,offset=0){
  const p=mesh.arrays.position, out=[];
  for(let i=offset;i<p.length;i+=3) out.push([p[i],p[i+1],p[i+2]]);
  return out;
}
function camp(terrain){
  const plain=build(base,terrain,1);
  const site=build({...base,yurt:true},terrain,1);
  const fire=site.emitters.slice(plain.emitters.length).find(e=>e.type===1);
  assert.ok(fire,'a safe camp was found');
  return {fire,vertices:points(site,plain.arrays.position.length)};
}
const near=(a,b)=>Math.abs(a-b)<1e-5;

test('V26 both sizes of tent pole penetrate the fabric at the apex',()=>{
  const {vertices}=camp(flat);
  for(const r of [.53,.82]){
    const tip=vertices.find(([,y])=>near(y,r*1.5-.01));
    assert.ok(tip);
    const corners=vertices.filter(([x,,z])=>near(Math.abs(x-tip[0]),.015)&&near(Math.abs(z-tip[2]),.015));
    assert.ok(corners.some(([,y])=>y<tip[1])&&corners.some(([,y])=>y>tip[1]));
  }
});
test('V27 a dry centre with a submerged hem requires moving camp',()=>{
  const {fire}=camp(flat);
  const bank=(x,z)=>Math.hypot(x-fire.x-.88,z)<.17?0:12;
  assert.equal(bank(fire.x,0),12);
  const moved=camp(bank);
  assert.ok(Math.hypot(fire.x-moved.fire.x,fire.z-moved.fire.z)>2);
  assert.ok(moved.vertices.every(([x,,z])=>bank(x,z)>0));
});
test('V28 foundations touch the downslope below each tent and hearth',()=>{
  const hill=(x,z)=>12+.07*x+.04*z;
  const {vertices}=camp(hill);
  const beds=vertices.filter(([x,y,z])=>y<hill(x,z)-12-.085);
  assert.ok(new Set(beds.map(([,y])=>y)).size>=4);
});
test('V29 soup kitchen smoke starts at four upper flue corners',()=>{
  const kitchen=build({...base,kind:'town',waqf:'kitchen'},flat,1);
  const f=kitchen.emitters.filter(e=>e.type===0).at(-1);
  const lip=points(kitchen).filter(([x,y,z])=>near(y,f.y)&&near(Math.abs(x-f.x),.16)&&near(Math.abs(z-f.z),.16));
  assert.equal(new Set(lip.map(([x,,z])=>[x,z].join())).size,4);
});
