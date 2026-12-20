"""Photograph the actual campaign renderer with fixed sites, lens and sun."""
import argparse
import base64
import json
import re
from stages import Files, Thread, ThreadingHTTPServer, ROOT, partial, Path, sync_playwright

SETUP = """async ({seed,width,height})=>{
  const {MapRenderer}=await import('/src/render/mapRenderer.js');
  const {World}=await import('/src/world/worldgen.js');
  const world=new World(seed);
  const canvas=document.createElement('canvas');
  canvas.style.cssText='position:fixed;top:0;left:0;width:'+width+'px;height:'+height+'px';
  document.body.replaceChildren(canvas);
  const m=new MapRenderer(canvas,world,{shadows:true});
  const gl=m.renderer.getContext();
  const ext=gl.getExtension('WEBGL_debug_renderer_info');
  window.plate=async ({kind,culture,heading,tilt,zoom,hour,season,frames,orbit})=>{
    let {x,y}=world.siteInCell('town',0,1);
    let site={x,y,id:'plate',name:'Güvercinlik',kind,culture,size:.65,ownerColor:'#982f23'};
    const columns=['player','army','caravan','villager','wedding','wolves','patrol','pilgrims','lord','bandit','fugitive','wounded','hunter','deserter'];
    const spans=new Map([['stone',[7,2]],['pointed',[1,1]],['boats',[4,5]],['timber',[9,3]]]);
    let yaw=heading;
    let parties=[];
    if(kind==='port'||kind==='isle'){
      const {shore}=await import('/src/sim/coast.js');
      const town=world.siteInCell('town',0,21);
      const h=shore(world,town);
      site={...site,...town,harbour:h};
      culture=town.culture;
      if(kind==='port'){
        x=h.x+4*h.dx-h.dy;y=h.y+4*h.dy+h.dx;
        yaw-=Math.atan2(h.dy,h.dx);
      }else{
        x=h.island.x;y=h.island.y;
        yaw+=Math.atan2(-h.dx,-h.dy)+.62;
      }
    }else if(columns.includes(kind)){
      parties.push({...site,color:'#82251b',size:kind==='army'?190:40,heading:1.1,moving:true});
      site=null;
    }else if(spans.has(kind)){
      const s=world.siteInCell('town',...spans.get(kind)),br=world.siteBridge(s);
      if(!br||br.style!==kind)throw Error('Bridge fixture changed: '+kind);
      site={...site,...s,kind:'town'};
      culture=s.culture;
      x=br.cx;y=br.cy;
      yaw-=Math.atan2(br.y1-br.y0,br.x1-br.x0);
      if(kind==='boats')yaw+=Math.PI;
    }else if(kind==='grove'){
      site=null;({x,y}=world.siteInCell('town',0,0));
    }else if(kind==='siege'||kind==='camp'){
      site.kind='castle';site.underSiege=true;
      if(kind==='camp'){
        const {buildSettlementArrays}=await import('/src/render/settlementMeshes.js');
        const fire=buildSettlementArrays(site).emitters.find(e=>e.type===1&&Math.hypot(e.x,e.z)>6);
        x+=fire.x;y+=fire.z;
        yaw+=Math.PI;
      }
    }else if(kind==='building'){
      site.kind='village';site.building=.62;
    }
    m.setSettlements(site?[site]:[]);
    m.setParties(parties);
    const r=m.rig;
    r.yaw=r.goalYaw=yaw;r.tilt=r.goalTilt=tilt;r.dist=r.goalDist=zoom;
    m.focus(x,y,true);m.setTime(hour,season,'clear');m._envSnap();
    const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    const step=()=>{m.update(1/60);m.render()};
    // Stream geometry before fixing the pose, independently of frame delivery.
    m.budgetMs=24;
    for(let i=0;i<120;i++){
      await tick();m.update(0);
      if(i%6===0)m.render();
      if(i>=22&&!m.stats.pendingTerrain)break;
    }
    m.budgetMs=4;m.time=0;m.shadows.last=-1;
    for(let i=0;i<35;i++){await tick();step()}
    if(site&&!m.settlements.entries.get(site.id)?.mesh && !spans.has(kind))
      throw Error('Missing settlement '+kind);
    if(spans.has(kind)&&!m.bridges.entries.size)throw Error('Missing crossing '+kind);
    if(parties.length&&!m.parties.entries.size)throw Error('Missing party '+kind);
    const img=canvas.toDataURL();
    const times=[],calls=[],tris=[];
    let last=await tick();
    for(let i=0;i<frames;i++){
      if(orbit){
        const t=(i+1)*2*Math.PI/frames;
        r.yaw=r.goalYaw=yaw+t;
        r.dist=r.goalDist=zoom+42*(1-Math.cos(t));
      }
      step();
      const info=m.renderer.info.render;
      calls.push(info.calls);tris.push(info.triangles);
      const t=await tick();times.push(t-last);last=t;
    }
    const q=(a,p)=>a.sort((a,b)=>a-b)[Math.floor((a.length-1)*p)];
    const error=gl.getError();
    if(error||gl.isContextLost())throw Error('WebGL '+error);
    return {img,x,y,yaw,actualCulture:culture,p50:q(times,.5),p95:q(times,.95),max:q(times,1),
            slowFrames:times.filter(t=>t>25).length,calls:q(calls,.5),triangles:q(tris,.5),
            geometries:m.renderer.info.memory.geometries,pending:m.stats.pendingTerrain};
  };
  window.disposePlate=()=>m.dispose();
  return gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
}"""


def run(args):
    dest=ROOT/'test-results'/'map3d'/args.label
    dest.mkdir(exist_ok=True,parents=True)
    ThreadingHTTPServer.request_queue_size=128
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Files,directory=str(args.root))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(args=['--enable-gpu'])
        errors=[]
        try:
            p=browser.new_page(viewport=dict(width=args.width,height=args.height),reduced_motion='reduce' if args.reduced else 'no-preference')
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.on('console',lambda m:errors.append(m.text[:500]) if m.type=='error' or
                 (m.type=='warning' and '[MapRenderer]' in m.text) else None)
            p.goto(f'http://127.0.0.1:{server.server_port}/tools/studio.html')
            opts=dict(seed=556126989,width=args.width,height=args.height)
            gpu=p.evaluate(SETUP,opts)
            print(gpu,flush=True)
            results=[]
            for kind in args.kinds:
                for culture in args.cultures:
                    case=dict(kind=kind,culture=culture,heading=args.heading,tilt=args.tilt,zoom=args.zoom,
                              hour=args.hour,season=args.season,frames=args.frames,orbit=args.orbit)
                    result=p.evaluate('spec=>plate(spec)',case)
                    png=base64.b64decode(result.pop('img').split(',')[1])
                    if len(png)<5000:raise RuntimeError('Empty plate')
                    (dest/f'{kind}-{culture}.png').write_bytes(png)
                    print(kind,culture,result,flush=True)
                    results.append({**case,**result})
            p.evaluate('disposePlate()')
            (dest/'stats.json').write_text(json.dumps(dict(**opts,renderer=gpu,results=results,errors=errors),indent=2))
            if errors:raise RuntimeError(errors[:5])
        finally:
            browser.close()
            server.shutdown()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    safe=lambda s:re.sub('[^a-zA-Z0-9_-]','_',s)
    parser.add_argument('--label',default='current',type=safe)
    parser.add_argument('--root',type=Path,default=ROOT)
    parser.add_argument('--width',type=int,default=1920)
    parser.add_argument('--height',type=int,default=1080)
    parser.add_argument('--zoom',type=float,default=16)
    parser.add_argument('--heading',type=float,default=.32)
    parser.add_argument('--tilt',type=float,default=-.17)
    parser.add_argument('--hour',type=float,default=14)
    parser.add_argument('--season',default='summer')
    parser.add_argument('--frames',type=int,default=36)
    parser.add_argument('--orbit',action='store_true',help='Sweep 360 degrees and zoom out and in while measuring')
    parser.add_argument('--reduced',action='store_true')
    parser.add_argument('--cultures',nargs='+',default=['west'],type=safe)
    parser.add_argument('--kinds',nargs='+',default=['town','castle','village','building','siege','camp',
        'player','army','caravan','wedding','grove','stone','timber','boats','pointed',
        'hideout','shrine','ruin','cave','port','isle'],type=safe)
    args=parser.parse_args()
    if min(args.frames,args.width,args.height)<1:
        parser.error('Frames and dimensions must be positive')
    run(args)
