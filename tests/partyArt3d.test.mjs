import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.js';
import {buildPartyArrays, partyVisualScale, PartyLayer} from '../src/render/parties.js';
import {hides,skins} from '../src/render/partyCarving.js';
import {MapRenderer} from '../src/render/mapRenderer.js';

const kinds=['player','lord','army','patrol','villager','caravan','hunter','bandit',
  'deserter','pilgrims','wedding','wolves','wounded','fugitive'];
const make=(kind,near=true,culture='north',n=8)=>buildPartyArrays(kind,n,'#9a3029','rider',culture,near);
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-5, x+' ≠ '+y);

test('close party geometry is grounded and preserves composition, banner and pick sizes',()=>{
  for(const kind of kinds){
    const {arrays:a,contacts,comp,length,bannerAnchor,radius}=make(kind), compact=make(kind,false);
    assert.equal(length,compact.length,kind);
    assert.equal(radius,compact.radius,kind);
    assert.deepEqual(bannerAnchor,compact.bannerAnchor,kind);
    assert.equal(contacts.length,comp.wolves||comp.foot+comp.cav+2*(comp.wagons||0)||1,kind);
    assert.ok(a.count>compact.arrays.count,kind);
    assert.ok(a.position.every(Number.isFinite)&&a.normal.every(Number.isFinite),kind);
    assert.ok(a.index.every(i=>i<a.count),kind);
    let low=Infinity;
    for(let i=1;i<a.position.length;i+=3)low=Math.min(low,a.position[i]);
    assert.ok(low>=-1e-6&&low<.002,kind+' feet at '+low);
  }
});

test('distinct regional equipment, stable generation and a 16-bit index budget',()=>{
  const silhouettes=new Set();
  for(const id of ['north','west','forest','steppe','highland','empire','desert']){
    const a=make('army',true,id,1000).arrays;
    assert.ok(a.count<65536&&a.index.length<90000,id+' largest army at '+a.count+' vertices');
    silhouettes.add(a.count);
  }
  assert.ok(silhouettes.size>=5);
  assert.deepEqual(make('player').arrays.position,make('player').arrays.position);
});

test('changing detail never recolours the next rider or mount',()=>{
  const known=new Set([...hides,...skins].map(c=>new Float32Array(c).join('/')));
  function identities(near){
    const a=make('patrol',near,'forest',100).arrays;
    const colours=new Set();
    for(let i=0;i<a.count;i++){
      const c=a.aColor.subarray(3*i,3*i+3).join('/');
      if(known.has(c))colours.add(a.aAnim[i*4+1]+':'+c);
    }
    return colours;
  }
  const near=identities(true);
  assert.ok(near.size>=20);
  assert.deepEqual(near,identities(false));
});

test('all wheel parts share their own axle, with alternating stance pairs in every gait phase',()=>{
  for(const near of [true,false])for(const [kind,n] of [['caravan',4],['wedding',4],['villager',2],['wolves',0],['player',0]]){
    const a=make(kind,near).arrays,axles=new Set(),strides=new Map();
    for(let i=0;i<a.count;i++){
      const role=a.aAnim[i*4+3],phase=a.aAnim[i*4+1],p=i*3;
      if(role===2){
        const h=a.aHub.subarray(p,p+3);
        axles.add(h.join('/'));
        close(h[1],.105);
        assert.ok(Math.hypot(a.position[p]-h[0],a.position[p+1]-h[1])<.104);
      }else if(a.position[p+1]===0&&role){
        const leg=Math.abs(a.aAnim[i*4+2]);
        assert.ok(leg>.1 && leg<.25,kind+' leg height');
        if(!strides.has(phase))strides.set(phase,new Set());
        strides.get(phase).add(role);
      }
    }
    assert.equal(axles.size,n,kind);
    assert.ok(strides.size>0);
    for(const pair of strides.values())assert.deepEqual(pair,new Set([-1,1]));
  }
});

test('stale movement flags cannot march a paused column; the last interpolated step counts',()=>{
  const layer=new PartyLayer(new THREE.Scene(),{},null,()=>0);
  try{
    for(const kind of ['player','pilgrims','caravan','villager','wolves']){
      const unit={id:'q',kind,x:4,y:1,size:8,moving:true};
      layer.setList([unit]);
      const e=layer.entries.get('q');
      const u=e.mat.uniforms,phase=()=>u.uGait.value.x;
      layer.update(.2,16);
      close(phase(),0);close(u.uBob.value,0);close(u.uRoll.value,0);
      layer.setList([{...unit,x:4.04,y:1.03,moving:false}]);
      layer.update(.1,16);
      const distance=Math.hypot(e.x-4,e.y-1)/layer.scale;
      close(phase(),distance/u.uGait.value.y);
      close(u.uRoll.value,-distance/.103);
      assert.ok(u.uBob.value>0);
      const first=phase();
      layer.update(.1,90);
      assert.ok(phase()>first);
      for(let i=0;i<60;i++)layer.update(1/60,90);
      const stopped=phase(),roll=u.uRoll.value;
      close(u.uBob.value,0);
      layer.setList([{...unit,x:4.04,y:1.03}]);
      layer.update(.1,16);
      close(phase(),stopped);close(u.uRoll.value,roll);close(u.uBob.value,0);
      layer.setList([{...unit,x:104}]); // teleport, not a hundred-unit step
      layer.update(.1,16);
      close(e.x,104);close(phase(),stopped);close(u.uRoll.value,roll);close(u.uBob.value,0);
      layer.setList([]);
    }
  }finally{layer.dispose();}
});

test('cadence follows actual pace at 30–120 Hz, including fast forward, with slower cart rhythm',()=>{
  function cadence(speed,fps,kind='player'){
    const layer=new PartyLayer(new THREE.Scene(),{},null,()=>0);
    try{
      const p={id:'q',kind,x:0,y:0,size:2,heading:Math.PI/2};
      layer.setList([p]);
      const e=layer.entries.get('q'),u=e.mat.uniforms;
      let cycles=0;
      for(let i=1;i<=fps*2;i++){
        layer.setList([{...p,y:i*speed/fps}]);
        const prev=u.uGait.value.x,roll=u.uRoll.value,old=e.y;
        layer.update(1/fps,16);
        const travel=(e.y-old)/layer.scale;
        const step=(u.uGait.value.x+1-prev)%1;
        close(step,travel/u.uGait.value.y);
        close(u.uRoll.value,(roll-travel/.103)%(2*Math.PI));
        assert.ok(i*speed/fps-e.y<.181);
        if(i>fps)cycles+=step;
      }
      const pose=u.uGait.value.x;
      layer.update(0,90);
      close(pose,u.uGait.value.x);
      return cycles;
    }finally{layer.dispose();}
  }
  let last=0;
  for(const speed of [.3,2,5,10,30,80]){
    const normal=cadence(speed,60);
    assert.ok(last<normal&&normal<4);
    close(normal,cadence(speed,30));close(normal,cadence(speed,120));
    close(normal,cadence(speed,60,'caravan')*1.5);
    last=normal;
  }
});

test('near camera hysteresis, slope and shadow agreement, cache invalidation and disposal',()=>{
  const scene=new THREE.Scene(),layer=new PartyLayer(scene,{},null,(x,z)=>.1*x-.15*z);
  const unit={id:'q',kind:'wolves',size:3,x:6,y:1,heading:Math.PI/2};
  layer.setList([unit]);
  const e=layer.entries.get('q');
  layer.update(.016,16,{x:300,z:1});
  assert.ok(!e.near);
  layer.update(.016,16,{x:7,z:2});
  const old=e.geo;
  assert.ok(e.near);
  assert.equal(e.shadow.geometry,old.contacts);
  const g=e.mat.uniforms.uGrade.value;
  close(g.x,-.15);close(g.y,-.1);
  for(const x of [-1,0,1]){
    const q=new THREE.Vector3(x,0,.3).applyMatrix4(e.shadow.matrix);
    close(q.y,(x+g.z)*g.x+.3*g.y+.03);
  }
  let disposed=0;
  for(const g of [old.geometry,old.contacts])g.addEventListener('dispose',()=>disposed++);
  layer.update(.016,62);
  assert.equal(e.geo,old);
  layer.setList([{...unit,size:8}]);
  assert.equal(disposed,2);
  assert.equal(e.geo.contacts.index.count,8*6);
  layer.update(.016,81);
  assert.equal(e.shadow.geometry,layer.quad);
  assert.ok(e.shadow.matrixAutoUpdate);
  layer.dispose();
  assert.equal(scene.children.length,0);
  close(partyVisualScale(16),1.17);
  close(partyVisualScale(45),1);
  close(partyVisualScale(165),2);
});

test('at close zoom the label clears the party in head-on and lateral views',()=>{
  const layer=new PartyLayer(new THREE.Scene(),{},null,()=>0);
  const unit={id:'q',kind:'wedding',size:8,x:0,y:0,label:'Düğün alayı'};
  layer.setList([unit]);
  layer.update(.016,16);
  for(const [width,height] of [[1920,1080],[1024,768],[420,800]]){
    const camera=new THREE.PerspectiveCamera(45,width/height,.1,250);
    for(const angle of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
      camera.position.set(Math.sin(angle)*14,7,Math.cos(angle)*14);
      camera.lookAt(0,0,0);
      camera.updateMatrixWorld();
      let items;
      const ctx={camera,width,height,parties:layer,_partyList:[unit],_settlementList:[],
        _v3:new THREE.Vector3(),_project:MapRenderer.prototype._project,
        labels:{el:{},sync:list=>items=list},bridges:{list:()=>[]}};
      MapRenderer.prototype._updateLabels.call(ctx,16);
      assert.equal(items.length,1);
      const {sx,sy,bw,bh,column:[l,t,r,b]}=items[0];
      assert.ok(sy<t||sy-bh>b||sx+bw/2<l||sx-bw/2>r);
    }
  }
  layer.dispose();
});
