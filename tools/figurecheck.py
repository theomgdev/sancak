"""Render isolated room actors on transparent paper and detect separated parts."""
import argparse
import base64
import json
from functools import partial
from http.server import ThreadingHTTPServer
from threading import Thread
from time import monotonic

from playwright.sync_api import sync_playwright
from stages import ROOT, Files


SETUP = """async () => {
  const {KINDS,ROLE_LABELS,layoutScene,createRenderer,drawFigure}=await import('/src/scenes/interior.js');
  const {profilePainter}=await import('/src/scenes/miniature.js');
  const {CULTURE_IDS,CULTURES}=await import('/src/data/cultures.js');
  const makeCanvas=(width,height)=>Object.assign(document.createElement('canvas'),{width,height});
  const w=512,h=456,anchor=424;
  const canvas=makeCanvas(w,h), g=canvas.getContext('2d',{willReadFrequently:true});
  const mask=new Uint8Array(w*h), stack=new Int32Array(w*h);
  // Eight-connected opaque interiors. Count diagonals on hair, bow strings
  // and engraved metal. Ignore diffuse contact shadows and subpixel glints.
  function islands(){
    const px=g.getImageData(0,0,w,h).data, pieces=[];
    let edge=false;
    for(let p=0;p<mask.length;p++){
      if(px[4*p+3]<110)continue;
      mask[p]=1;
      if(p<w||p>=w*(h-1)||p%w===0||p%w===w-1)edge=true;
    }
    for(let p=0;p<mask.length;p++){
      if(!mask[p])continue;
      let n=1,area=0,l=w,r=0,top=h,bottom=0;
      mask[p]=0;stack[0]=p;
      while(n){
        const pt=stack[--n],x=pt%w,y=Math.floor(pt/w);
        area++;l=Math.min(l,x);r=Math.max(r,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
        for(let j=-w;j<=w;j+=w)for(let i=-1;i<=1;i++){
          const k=pt+j+i;
          if(mask[k]&&Math.abs(k%w-x)<=1){mask[k]=0;stack[n++]=k;}
        }
      }
      if(area>=7)pieces.push({area,l,top,r,bottom});
    }
    return {pieces,edge};
  }
  window.inspectCast=({kind,culture,seed,frames})=>{
    const people=Object.keys(ROLE_LABELS).map((role,i)=>({role,id:role+i,name:role,colors:CULTURES[culture].colors}));
    const L=layoutScene({kind,culture,seed,wealth:.8,people,timeOfDay:14,weather:'clear'});
    const R=createRenderer(L,{makeCanvas,onError:e=>{throw e;}});
    const profiles=profilePainter(makeCanvas,1);
    const actors=[];
    try{
      R.resize(960,540,1); R.preview(makeCanvas(960,540).getContext('2d'),0);
      for(const P of [...L.people,...L.extras]){
        const row={role:P.person.role,action:P.action,pose:P.pose,id:P.id,failures:0};
        for(let i=0;i<frames;i++){
          // Twelve seconds covers one slow drinking cycle. Mirror the same
          // pose without moving the work surface used by the forge targets.
          const t=12*i/frames, facing=i%2?-1:1;
          g.resetTransform();g.clearRect(0,0,w,h);
          g.translate(w/2,anchor);g.scale(facing/P.sc,1/P.sc);g.translate(-P.x,P.lift-P.y);
          drawFigure(g,P,t,false,profiles);
          const {edge,pieces}=islands();
          if(edge||pieces.length!==1){
            row.failures++;
            if(!row.first)row.first={i,t,facing,edge,pieces,frame:canvas.toDataURL()};
          }
        }
        actors.push(row);
      }
    }finally{R.destroy();}
    return actors;
  };
  return [KINDS,CULTURE_IDS];
}"""


def audit(page, args, out):
    kinds, cultures = page.evaluate(SETUP)
    start = monotonic()
    counts = dict(actors=0, frames=0, failures=0)
    with (out/'cast.jsonl').open('w', encoding='utf8') as report:
        for seed in args.seeds:
            for culture in cultures if args.all_cultures else ['desert']:
                for kind in kinds:
                    spec = dict(seed=seed, kind=kind, culture=culture, frames=args.frames)
                    actors = page.evaluate('s=>inspectCast(s)', spec)
                    for i, row in enumerate(actors):
                        counts['actors'] += 1
                        counts['frames'] += args.frames
                        counts['failures'] += row['failures']
                        if row['failures']:
                            first = row['first']
                            target = f"{seed}-{culture}-{kind}-{i}-{first['i']}.png"
                            (out/target).write_bytes(base64.b64decode(first.pop('frame').split(',')[1]))
                            first['image'] = target
                        report.write(json.dumps(dict(**spec, **row))+'\n')
                    report.flush()
                print(seed, culture, counts, round(monotonic()-start,1), 'seconds', flush=True)
    if counts['failures']:
        raise RuntimeError(f'Inspect disconnected or clipped actors in {out}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--browser', choices=['chromium','firefox','webkit'], default='chromium')
    parser.add_argument('--frames', type=int, default=12)
    parser.add_argument('--seeds', nargs='+', type=int, default=[25])
    parser.add_argument('--all-cultures', action='store_true')
    args = parser.parse_args()
    if args.frames < 1:
        parser.error('Expected a positive frame count')
    dest = ROOT/'test-results'/'figurecheck'/f'{args.browser}-{args.frames}-{args.seeds[0]}'
    dest.mkdir(exist_ok=True, parents=True)
    ThreadingHTTPServer.request_queue_size = 128
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Files,directory=str(ROOT))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser = getattr(pw,args.browser).launch()
        try:
            page = browser.new_page()
            errors = []
            page.on('pageerror',lambda e: errors.append(str(e)))
            page.goto(f'http://127.0.0.1:{server.server_port}/tools/studio.html')
            audit(page,args,dest)
            if errors:
                raise RuntimeError(errors)
        finally:
            browser.close()
            server.shutdown()
