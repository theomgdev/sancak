import test from 'node:test';
import assert from 'node:assert/strict';
import { AtlasRenderer } from '../src/render/atlasRenderer.js';

function atlas(s=2.4) {
  const m = Object.create(AtlasRenderer.prototype);
  Object.assign(m, { cx:0, cy:0, width:1024, height:768, dist:768 / (s*1.25),
    _sett:[], _parties:[], _miniatures:new Map(), labels:{ sync:items=>{m.items=items;} },
    hudBounds:{top:76,bottom:700} });
  return m;
}

test('inked settlements stay inside their stamps and share only identical artwork', t => {
  const m=atlas(), blits=[];
  m.g = { drawImage: (...args)=>blits.push(args) };
  const old = globalThis.document;
  t.after(()=>{ if(old===undefined) delete globalThis.document; else globalThis.document=old; });
  // Bounds in the miniature's 20-unit coordinate system. Scale and mirror
  // transforms need to be applied before checking even the outer towers.
  globalThis.document = {createElement() {
    let x=0, y=0, sx=1, sy=1;
    const stack=[];
    const point=(u,v)=>{
      const [width,height]=[x+u*sx,y+v*sy];
      assert.ok(width>0 && width<tile.width && height>0 && height<tile.height);
    };
    const ctx={
      save(){stack.push([x,y,sx,sy]);}, restore(){[x,y,sx,sy]=stack.pop();},
      translate(u,v){x+=u*sx;y+=v*sy;}, scale(u,v){sx*=u;sy*=v;},
      lineTo:point,moveTo:point,quadraticCurveTo(u,v,a,b){point(u,v);point(a,b);},
      fillRect(u,v,w,h){point(u,v);point(u+w,v+h);},
      ellipse(u,v,w,h){point(u-w,v-h);point(u+w,v+h);},
      beginPath(){},closePath(){},fill(){},stroke(){},
    };
    const tile={getContext:()=>ctx};
    return tile;
  }};
  const town={kind:'town',culture:'desert'};
  m._miniature(town,13,'#abcdef');
  m._miniature({...town,culture:'empire',underSiege:true},23,'#abcdef');
  m._miniature({...town,culture:'north'},20,'#abcdef');
  m._miniature({kind:'castle'},18,'#abcdef');
  m._miniature({kind:'village'},9,'#abcdef');
  assert.equal(new Set(blits.map(([icon])=>icon)).size,4);
  for(const [,x,y,w,h] of blits) assert.ok(x===-w/2 && y===-h/2);
  for(let i=0;i<120;i++) m._miniature(town,20,'#'+i.toString(16).padStart(6,'0'));
  assert.equal(m._miniatures.size,64);
});

test('a large moving army clears its label and the gate keeps its own name', () => {
  for (const s of [1,2.4,7,15]) {
    const m=atlas(s);
    const player={kind:'player',x:0,y:0,label:'Tuğrul',size:300,moving:true,id:1};
    m.setParties([player]);
    m._labels(s);
    const above=m.items[0].sy;
    const height=2.46 * 11 * Math.min(1.4, (s*3)**.25) + .8;
    assert.ok(above < m.height/2-height);
    m.setSettlements([{kind:'town',name:'Dotekkent',id:10,x:0,y:0}]);
    m._labels(s);
    const [town,hero]=m.items;
    assert.ok(town.visible && hero.visible);
    assert.ok(town.sy<=above);
    assert.ok(hero.sy-20>m.height/2+m._settR(m._sett[0]));
  }
});

test('atlas edge labels are suppressed until hover, then stay within the HUD', () => {
  const m=atlas();
  const point=m.screenToWorld(2,90);
  m.setSettlements([{kind:'town',name:'İncekaya',id:'edge',...point}]);
  m._labels(m.ppu);
  assert.equal(m.items[0].visible,false);
  m._hover={id:'edge'};
  m._labels(m.ppu);
  const item=m.items[0];
  assert.ok(item.visible && item.sx>50 && item.sy>=m.hudBounds.top+28);
});

test('a village marker stays clear of its neighbour’s name across a row boundary', () => {
  const m = atlas();
  m.setSettlements([350,384].map((y,id)=>({kind:'village',id,name:'Ertuğrul',...m.screenToWorld(330,y)})));
  m._labels(m.ppu);
  assert.deepEqual(m.items.map(it=>it.visible), [true,false]);
});

test('the compass and distance key clear both HUD rows and the portrait', () => {
  for(const [width,height,top,bottom] of [[340,620,140,514],[390,844,147,735],[667,375,85,311],[1024,768,95,696],[1920,1080,82,1007]]) {
    const m=atlas();
    Object.assign(m,{width,height,hudBounds:{top,bottom}});
    for(const dist of [40,125,360,6000]) {
      m.dist=dist;
      const {R,cx,cy,bx,by,paper,bw,u}=m._atlasKey(m.ppu);
      assert.ok(cy+R<bottom && cy-R-18>top);
      assert.ok(by+12<bottom && by-20>top);
      assert.ok(bx+paper+8<cx-R);
      assert.ok(paper>=bw && bw<140);
      assert.equal(bw,m.ppu*u);
      if (width<=760 && height>480) assert.ok(by+12<bottom-72);
    }
  }
});
