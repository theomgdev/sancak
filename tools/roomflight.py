"""Trace cached room props and sample real playback in an isolated browser page.

The normal pass checks sprite edges and a few frames. --cycle renders five
seconds at 60 simulation steps per second, records temporal contrast outliers
and exercises disposal across cultures, weather changes and seeds.
"""
import argparse
import json
from functools import partial
from http.server import ThreadingHTTPServer
from threading import Thread
from time import monotonic
from playwright.sync_api import sync_playwright
from stages import Files, ROOT

PROBE = """async opts=>{
  const {layoutScene,createRenderer}=await import('/src/scenes/interior.js');
  const {CULTURES}=await import('/src/data/cultures.js');
  const {kind,culture,seed,timeOfDay,weather,wealth,width,height,cycle,reduced}=opts;
  const people=('guard lady lord merchant bard commoner commoner smith'.split(' ')).map((role,i)=>({
    role,id:'p'+i,name:role,colors:CULTURES[culture].colors
  }));
  const layout=layoutScene({kind,culture,seed,timeOfDay,weather,wealth,people});
  const makeCanvas=(width,height)=>Object.assign(document.createElement('canvas'),{width,height});
  const frame=makeCanvas(width,height), ctx=frame.getContext('2d');
  const r=createRenderer(layout,{makeCanvas,reducedMotion:reduced,onError:e=>{throw e;}});
  const tiny=makeCanvas(160,90).getContext('2d',{willReadFrequently:true});
  function sample(){
    tiny.drawImage(frame,0,0,160,90);
    return tiny.getImageData(0,0,160,90).data;
  }
  function compare(a,b){
    let diff=0,lo=255,hi=0;
    for(let i=0;i<a.length;i+=4){
      if(a[i+3]<254)throw Error('Transparent gap in scene');
      diff+=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);
      lo=Math.min(lo,a[i]); hi=Math.max(hi,a[i]);
    }
    if(hi-lo<8)throw Error('Uniform scene');
    return diff/(3*a.length/4);
  }
  const edges=[];
  let props=0;
  try{
    r.resize(width,height,1);
    r.preview(ctx,0);
    for(const p of layout.props){
      const sprite=r.spr[p.id];
      if(!sprite)throw Error('Missing '+p.type);
      const cv=sprite.cv,w=cv.width,h=cv.height;
      const pixels=cv.getContext('2d').getImageData(0,0,w,h).data;
      const solid=(x,y)=>Number(pixels[(y*w+x)*4+3]>100);
      const hit=[0,0,0,0];
      for(let x=0;x<w;x++){hit[0]+=solid(x,0);hit[1]+=solid(x,h-1);}
      for(let y=0;y<h;y++){hit[2]+=solid(0,y);hit[3]+=solid(w-1,y);}
      if(Math.max(...hit)>1)edges.push({type:p.type,id:p.id,hit});
      props++;
    }
    const zero=sample();
    let prev=zero, peak=0, at=0, total=0;
    const n=cycle?300:3;
    for(let i=1;i<=n;i++){
      if(cycle)r.frame(ctx,1/60);else r.preview(ctx,[0,37,244,300][i]);
      const now=sample(), diff=compare(now,prev);
      if(diff>peak){peak=diff;at=i;}
      total+=diff;
      prev=now;
    }
    r.preview(ctx,0);
    const repeat=compare(sample(),zero);
    return {props,edges,frames:n+2,mean:total/n,peak,at,repeat};
  }finally{
    r.destroy();
    if(r.layers||Object.keys(r.spr).length)throw Error('Cached layers survived teardown');
  }
}"""


def fly(browser, url, options, out):
    errors = []
    start = monotonic()
    count = frames = clipped = 0
    with out.open('w', encoding='utf8') as report:
        for index, seed in enumerate(options.seeds):
            page = browser.new_page(viewport=dict(width=options.width,height=options.height))
            page.on('pageerror', lambda exc: errors.append(str(exc)))
            page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
            page.goto(url+'/tools/studio.html')
            kinds, cultures = page.evaluate("""async ()=>[
              (await import('/src/scenes/interior.js')).KINDS,
              (await import('/src/data/cultures.js')).CULTURE_IDS]""")
            for i, kind in enumerate(kinds):
                for j, culture in enumerate(cultures):
                    n = index + i*7 + j
                    case = dict(kind=kind, culture=culture, seed=seed,
                                timeOfDay=(n*7+14)%24, weather=['clear','storm','rain','snow','fog'][n%5],
                                wealth=(n%11)/10, width=options.width, height=options.height,
                                cycle=options.cycle, reduced=options.reduced)
                    try:
                        data = page.evaluate(PROBE,case)
                    except Exception:
                        print('Failed',case,flush=True)
                        raise
                    report.write(json.dumps(dict(**case,**data))+'\n')
                    report.flush()
                    frames+=data['frames']
                    count+=1
                    clipped+=len(data['edges'])
                    if data['repeat']>0.5:
                        errors.append(f"Frame 0 changed: {case}, mean delta {data['repeat']}")
                    if len(errors)>8:
                        raise RuntimeError(errors[:8])
            page.close()
            print(seed, count, 'scenes,', frames, 'frames,', clipped, 'sprite edges,',
                  round(monotonic()-start,1),'seconds',flush=True)
    if clipped:
        errors.append(f'Check {clipped} sprite edges in {out}')
    if errors:
        raise RuntimeError(errors)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--browser',choices=('chromium','webkit','firefox'),default='chromium')
    parser.add_argument('--cycle',action='store_true')
    parser.add_argument('--reduced',action='store_true')
    parser.add_argument('--seeds',nargs='+',type=int,default=[25])
    parser.add_argument('--width',type=int,default=1920)
    parser.add_argument('--height',type=int,default=1080)
    args=parser.parse_args()
    name=f"{args.width}x{args.height}-{'cycle' if args.cycle else 'quick'}-{args.seeds[0]}"
    if args.reduced:
        name+='-reduced'
    if args.browser != 'chromium':
        name+='-'+args.browser
    dest=ROOT/'test-results'/'roomflight'
    dest.mkdir(exist_ok=True,parents=True)
    ThreadingHTTPServer.request_queue_size=128
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Files,directory=str(ROOT))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        engine=getattr(pw,args.browser)
        browser=engine.launch(args=['--enable-gpu'] if args.browser=='chromium' else [])
        try:
            fly(browser,f'http://127.0.0.1:{server.server_port}',args,dest/(name+'.jsonl'))
        finally:
            browser.close()
            server.shutdown()
