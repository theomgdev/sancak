import test from 'node:test';
import assert from 'node:assert/strict';
import { companions, hammerPose } from '../src/gfx/figures.js';
import { bridle } from '../src/gfx/procession.js';
import { actors } from '../src/gfx/stories.js';
import { brush } from '../src/gfx/folio.js';

test('the toast meets rim to rim and each fist stays on its handle throughout the lift', () => {
  const noop=()=>{};
  let pose, rims, grips;
  // Record paint transforms in plate coordinates before drawing the local contours.
  const pen={
    c:new Proxy({},{get:()=>noop}),fill:noop,grad:noop,line:noop,star:noop,box:noop,poly:noop,
    at(x,y,k,paint,a=0,flip=1) {
      const prev=pose;
      const [u,v]=prev(x,y);
      if (a===-1.33) grips.push([u,v]);
      pose=(i,j)=>prev(x+k*(i*flip*Math.cos(a)-j*Math.sin(a)), y+k*(j*Math.cos(a)+i*flip*Math.sin(a)));
      paint();
      pose=prev;
    },
    dot(_,x,y,w,h) {if (w===18 && h===3) rims.push(pose(x,y));},
  };
  for(let j=0;j<=48;j++){
    pose=(x,y)=>[x,y]; rims=[]; grips=[];
    companions(pen,j*Math.PI/24/.86);
    assert.equal(rims.length,2);
    assert.equal(grips.length,2);
    const gap=rims[1][0]-rims[0][0]-36;
    assert.ok(gap>=-1e-8 && Math.abs(rims[0][1]-rims[1][1])<1e-8);
    if (j===24) assert.ok(gap<1e-8);
    for(const [i,[x,y]] of grips.entries()) {
      const outward=(x-rims[i][0])*(i ? 1 : -1);
      assert.ok(outward>18 && outward<30);
      assert.ok(y-rims[i][1]>8 && y-rims[i][1]<30);
    }
  }
});

test('the copper strike lands inside the lip once per cycle and retains a rigid grip', () => {
  for (let j=0;j<=192;j++) {
    const pose=hammerPose(j*Math.PI/192);
    const wristArc=Math.hypot(pose.x-53,pose.y+93);
    const lever=Math.hypot((1354-pose.tipX)/1.37-pose.x,(pose.tipY-668)/1.37-pose.y);
    assert.ok(Math.abs(wristArc-100)<1e-8);
    assert.ok(Math.abs(lever-Math.hypot(55,12))<1e-8);
    assert.ok(pose.tipY<537);
    if (j===96) {
      assert.ok(Math.abs(pose.tipX-1069)<5);
      assert.ok(Math.abs(pose.tipY-538)<4);
    } else if(Math.abs(j-96)>24) assert.ok(pose.tipY<512);
  }
});

test('a moving head carries the end of the rein on both pack and riding animals', () => {
  for (const camel of [true,false]) {
    for (let i=0;i<=96;i++) {
      const {x,y,angle}=bridle(i*Math.PI/48,camel);
      const dx=x-(camel?60:40),dy=y-(camel?-24:-35);
      // Inverse transform to unrotated head coordinates at the bit.
      assert.ok(Math.abs(dx*Math.cos(angle)+dy*Math.sin(angle)-(camel?86:76))<1e-8);
      assert.ok(Math.abs(dy*Math.cos(angle)-dx*Math.sin(angle)-(camel?-70:-13))<1e-8);
    }
  }
});

test('animated plate geometry is finite and the cache only receives fixed contours', () => {
  let depth=0;
  const check=(...args)=>{
    for(const arg of args) if(typeof arg==='number') assert.ok(Number.isFinite(arg));
  };
  const gradient=(...args)=>{check(...args);return {addColorStop:check};};
  const c=new Proxy({
    save(){depth++;}, restore(){assert.ok(--depth>=0);},
    createRadialGradient:gradient, createLinearGradient:gradient,
  },{get:(obj,k)=>obj[k]??check});
  const pen=brush(c), paths=new Set();
  // Intercept the SVG literals before Path2D parsing so this also works in Node.
  pen.fill=(_color,d)=>{assert.doesNotMatch(d,/NaN|Infinity/);paths.add(d);};
  for(const id of ['forge','camp','song','pass','heir','caravan','strait','cranes','vigil']){
    for(const t of [0,.1,1.25,Math.PI/2,3.67,7.1,11.4,71.3,183.3]){
      actors(id,pen,t);
      assert.equal(depth,0,id);
    }
  }
  const count=paths.size;
  for(const t of [1,2,3,4,5,6,7,8]){
    for(const id of ['forge','camp','song','pass','heir','caravan','strait','cranes','vigil'])
      actors(id,pen,t);
  }
  assert.equal(paths.size,count);
});
