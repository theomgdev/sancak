"""Local art proofs. Python Playwright + Pillow, Chromium. No game saves."""
import argparse
import base64
import io
import json
import re
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

from stages import ROOT, Files

# Render the real painters. Keep neighbouring cells isolated to reveal clipped
# edges and make the second column exercise left-facing art at a different pose.
INIT = """async seed => {
  const {DISCIPLINES} = await import('/src/sim/tourney.js');
  const {fighterLook,drawFighter,walkPose,poseAt,choreograph,EX_DUR,contactPlan,exchangePoses,meetBlades} = await import('/src/scenes/tourneyScene.js');
  const {miniature,jewel} = await import('/src/gfx/illumination.js');
  const {paintSite}=await import('/src/ui/founding.js');
  const {drawCaravan} = await import('/src/ui/caravanPrint.js');
  const {wayfarerArt} = await import('/src/ui/wayfarer.js');
  const {HOURS}=await import('/src/sim/time.js');
  const hours=[...Object.keys(HOURS),'fish','hunt','siege','build','road','captivity','tale','saga','tourney','bridge'];
  const {paintHours} = await import('/src/gfx/hours.js');
  const {compose,COVERS} = await import('/src/ui/titleScene.js');
  const {paintItem} = await import('/src/ui/itemArt.js');
  const {buildAtlas,treeSprite,gateArtwork,paintWallFace}=await import('/src/scenes/battleScene.js');
  const {ITEMS} = await import('/src/data/items.js');
  const {KINDS} = await import('/src/scenes/interior.js');
  function paper(w,h) {
    const c = document.createElement('canvas');
    c.width=w;c.height=h; return c.getContext('2d');
  }
  // Exercise actual pixel connectivity rather than only the skeleton.
  window.contacts = async () => {
    const {drawWeapon}=await import('/src/scenes/armoury.js');
    const errors=[];
    function inspect(cv,name,threshold) {
      const {width:w,height:h}=cv;
      const data=cv.getContext('2d').getImageData(0,0,w,h).data;
      const todo=new Uint8Array(w*h);
      let clipped=false;
      for(let i=0;i<todo.length;i++){
        if(data[4*i+3]<42)continue;
        todo[i]=1;
        if(i%w===0||i%w===w-1||i<w||i>=w*(h-1))clipped=true;
      }
      const parts=[];
      for(let k=0;k<todo.length;k++)if(todo[k]){
        const stack=[k];
        todo[k]=0;
        let area=0;
        while(stack.length){
          const p=stack.pop();area++;
          for(let y=-w;y<=w;y+=w)for(let x=-1;x<=1;x++){
            const i=p+x+y;
            if(todo[i]&&Math.abs(i%w-p%w)<=1){todo[i]=0;stack.push(i);}
          }
        }
        if(area>=threshold)parts.push(area);
      }
      if(clipped||parts.length!==1)errors.push({name,clipped,parts});
    }
    for(const away of [false,true]){
      const atlas=buildAtlas('#802621','north',away,seed);
      for(const [key,unit] of Object.entries(atlas))
        unit.frames.forEach((cv,i)=>{
          inspect(cv,[away,key,i],4);
          const alpha=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
          const mask=alpha(unit.silhouettes[i]), frame=alpha(cv);
          for(let p=3;p<mask.length;p+=4)if(mask[p]!==frame[p])throw Error('Mismatched shadow: '+[away,key,i]);
        });
    }
    const sample=document.createElement('canvas');
    sample.width=760;sample.height=380;
    const g=sample.getContext('2d',{willReadFrequently:true});
    let count=0,top=0,bottom=0;
    for(const [culture,disc] of Object.entries(DISCIPLINES)){
      const look=fighterLook({culture,look:seed,color:'#812c25'},disc);
      look.size=1.05;look.bulk=1.12;
      if(disc.weapon!=='wrestle'){
        const w=paper(720,200);
        w.scale(4,4);drawWeapon(w,look,disc.weapon,65,18,Math.PI/2);
        inspect(w.canvas,culture,8);
      }
      for(const move of ['walk','special','aggr','bal','cau']){
        for(const win of move==='walk'?[true]:[true,false]){
          const seq=choreograph(move,win?'win':'lose',disc.weapon,disc.special.id,win?'win':'down','special');
          for(let j=0;j<=105;j++){
            const pose=move==='walk'?walkPose(j/105):poseAt(seq,j*EX_DUR/105);
            const f=j%2?1:-1;
            g.clearRect(0,0,760,380);
            drawFighter(g,look,pose,380,310,1,f);
            if(j%15===0)inspect(g.canvas,[culture,move,win,j],14);
            const pixels=new Uint32Array(g.getImageData(0,0,760,380).data.buffer);
            let first=0,last=pixels.length-1;
            while(first<=last&&!pixels[first])first++;
            while(last>=first&&!pixels[last])last--;
            if(first>last)throw Error('Blank fighter: '+culture);
            top=Math.max(top,310-Math.floor(first/760));
            bottom=Math.max(bottom,Math.floor(last/760)-310);
            // Project the full occupied raster into the studio's camera and mask.
            if(j%3===0){
              const shift=950+184*(pose.fall||0);
              for(let p=first;p<=last;p++)if(pixels[p]){
                const x=f*(p%760-380),y=Math.floor(p/760)-310;
                if(Math.abs(x)*.64>=240||y*.64<=-264||y*.64>=76||
                   shift+x*3.07<=0||shift+x*3.07>=1920||945+y*3.07<=0||945+y*3.07>=1080){
                  errors.push({culture,move,win,j,x,y});break;
                }
              }
            }
            if(g.getTransform().isIdentity===false)throw Error('Unbalanced canvas transform');
            count++;
          }
        }
      }
    }
    return {count,top,bottom,errors};
  };
  window.paint = ([type,id]) => {
    if(type==='exchanges'){
      const disc=DISCIPLINES[id];
      const g=paper(1560,1140);
      const looks=['#912e26','#226458'].map((color,i)=>fighterLook({culture:id,color,look:seed+i},disc));
      for(const [i,m] of ['aggr','bal','cau','special'].entries()){
        for(const [j,outcome] of ['a','clash','b'].entries()){
          const moves=[m,['cau','aggr','special','bal'][i]];
          const keys=moves.map((v,k)=>choreograph(v,outcome==='clash'?'clash':outcome==='ab'[k]?'win':'lose',disc.weapon,disc.special.id,null,moves[1-k]));
          const plan=contactPlan(looks,keys,{moveA:m,moveB:moves[1],outcome});
          const poses=meetBlades(exchangePoses(...keys.map(k=>poseAt(k,plan.beat)),disc.weapon),plan,plan.beat);
          g.save();g.translate(260+j*520,253+i*285);
          g.fillStyle=j%2?'#c3a379':'#ebd7b5';g.fillRect(-259,-252,518,283);
          for(let n=0;n<2;n++)drawFighter(g,looks[n],poses[n],n?plan.gap:-plan.gap,0,1,n?-1:1);
          g.strokeStyle='#00f5ff';g.lineWidth=1;g.beginPath();g.arc(plan.x,plan.y,7,0,Math.PI*2);g.stroke();
          g.restore();
        }
      }
      return g.canvas.toDataURL();
    }
    if(type==='sites'){
      const [culture,biome,stage]=id.split('-');
      const g=paper(840,500);g.scale(2,2);
      paintSite(g,420,250,{culture,biome,prog:+stage,seed,planning:stage==='0',water:true});
      return g.canvas.toDataURL();
    }
    if(type==='battle'){
      const g=paper(1440,600);
      if(id==='wall'){
        const stone='#a99172',{leaf,frame,mouth}=gateArtwork(stone);
        const wall=paintWallFace(stone,seed,240,46),tower=paintWallFace(stone,seed,60,72);
        g.scale(5,5);
        for(const [i,open] of [0,.5,1].entries()){
          const x=48+i*96;
          g.save();g.translate(x,97);
          g.drawImage(wall,-48,-46,96,46);
          for(const d of [-1,1])g.drawImage(tower,d*35-11,-70,22,72);
          g.drawImage(frame,-28,-42,56,42);
          g.clip(mouth);
          for(const d of [-1,1]){
            g.save();g.translate(-d*20,0);g.scale(d*(1-open*.85),1);g.drawImage(leaf,-1,-33,22,34);g.restore();
          }
          g.restore();
        }
      } else if(id==='trees'){
        for(const [i,kind] of ['pine','palm','dead','oak'].entries()){
          for(let j=0;j<2;j++)g.drawImage(treeSprite(kind,seed+i,j===1),i*340+70,j*294,182,280);
        }
      } else {
        const away=id==='away';
        const atlas=buildAtlas(away?'#a34022':'#326561','north',away,seed);
        for(const [j,unit] of Object.values(atlas).entries()) {
          const x=j*160+80-unit.w*3;
          unit.frames.forEach((cv,k)=>g.drawImage(cv,x,k*149,unit.w*6,unit.h*6));
        }
      }
      return g.canvas.toDataURL();
    }
    if(type==='covers'){
      const scene=compose(id,seed,1);
      scene.draw(37/24);
      const url=scene.out.toDataURL();
      scene.release();
      return url;
    }
    if(type==='prints'){
      if(id==='citadel') return miniature(seed,'test').toDataURL();
      if(id==='caravan'){
        const g=paper(1280,560);
        drawCaravan(g,seed);
        return g.canvas.toDataURL();
      }
      return (['ring','seal','brooch'].includes(id)?jewel(id):wayfarerArt(id,196)).toDataURL();
    }
    if(type==='hours'){
      const g=paper(960,320);g.scale(2,2);paintHours(g,id,14,.47);return g.canvas.toDataURL();
    }
    if(type==='items'){
      const g=paper(160,160);g.scale(5,5);g.lineCap=g.lineJoin="round";paintItem(g,ITEMS[id]);return g.canvas.toDataURL();
    }
    const g=paper(1664,928);
    const disc=DISCIPLINES[id];
    for(const [n,f] of [1,-1].entries()){
      const L=fighterLook({culture:id,look:seed,color:n?'#226458':'#912e26',female:!!n},disc);
      const frames=choreograph('special','win',disc.weapon,disc.special.id,'win','special');
      drawFighter(g,L,n?poseAt(frames,.4*EX_DUR):walkPose(.35),n?1424:236,840,4,f);
    }
    return g.canvas.toDataURL();
  };
  const exchanges=Object.keys(DISCIPLINES);
  const sites=Object.keys(DISCIPLINES).flatMap((k,i)=>[0,.54,1].map(n=>k+'-'+['steppe','plains','taiga','desert','oasis','forest','snow'][i]+'-'+n));
  return {exchanges,hours,sites,battle:['away','front','trees','wall'],arena:Object.keys(DISCIPLINES),items:Object.keys(ITEMS),rooms:KINDS,covers:COVERS,
    prints:['caravan','citadel','pilgrims','wedding','wounded','fugitive','wolves','ring','seal','brooch']};
}"""


def regions(im):
    # Rank broad, near-uniform areas. Skip transparent margins. This is a
    # review list, never a quality score: flat sky and negative space can be intentional.
    im = im.convert('RGBA')
    im.thumbnail((640, 480))
    w, h = im.size
    # Largest rectangle of low local contrast, by histogram row.
    heights = [0] * (w // 8 + 1)
    best = (0, None)
    for y in range(0, h - 7, 8):
        stack = []
        for x in range(len(heights)):
            if x < len(heights)-1:
                *rgb, alpha = im.crop((8*x, y, 8*x+8, y+8)).getextrema()
                flat = alpha[0] >= 220 and max(b-a for a,b in rgb) <= 8
                heights[x] = heights[x]+1 if flat else 0
            start = x
            while stack and stack[-1][1] > heights[x]:
                start, height = stack.pop()
                area = height*(x-start)
                if area > best[0]:
                    best = area, [round(t, 3) for t in
                                  (8*start/w, (y+8-8*height)/h, 8*x/w, (y+8)/h)]
            if not stack or stack[-1][1] < heights[x]:
                stack.append((start, heights[x]))
    return round(6400*best[0]/(w*h), 3), best[1]


def run(page, url, folder, args):
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
    page.goto(url + '/tools/studio.html?view=arena&culture=north&step=37&seed=' + str(args.seed))
    page.evaluate("document.fonts.ready.then(()=>true)")
    ids = page.evaluate(INIT, args.seed)
    if args.motion:
        motion = page.evaluate("contacts()")
        (folder / 'motion.json').write_text(json.dumps(motion, indent=2))
        print('Motion', motion['count'], motion['top'], motion['bottom'], flush=True)
        if motion['errors']:
            errors.append(motion['errors'][:8])
    rows = []
    for group in args.groups:
        keys = ids[group]
        if group == 'rooms':
            keys = [f'{kind}-{cul}' for kind in keys for cul in
                    (ids['arena'] if args.all_cultures else ['desert'])]
        width, height, cols = dict(sites=(382,230,3),items=(124,124,10), hours=(384,128,3),
                                   prints=(448,196,2)).get(group,(500,282,2))
        sheet = Image.new('RGB', (width*cols, (height+18)*((len(keys)+cols-1)//cols)), '#211d19')
        for i, key in enumerate(keys):
            if group == 'rooms':
                kind, cul = key.split('-')
                page.evaluate("""([kind,cul])=>{
                  for (const [id,v] of Object.entries({kind,culture:cul,hour:14,view:'room'})){
                    if(id==='view')document.querySelector('[data-view=room]').click();
                    else document.getElementById(id).value=v;
                  }
                  document.getElementById('kind').dispatchEvent(new Event('input',{bubbles:true}));
                }""", [kind, cul])
                data = page.evaluate("document.querySelector('canvas').toDataURL()")
            else:
                data = page.evaluate('a=>paint(a)', [group, key])
            im = Image.open(io.BytesIO(base64.b64decode(data.split(',')[1]))).convert('RGBA')
            if not im.getbbox():
                raise ValueError(f'Empty proof {group}/{key}')
            name = f'{group}-{key}'
            im.save(folder / (name + '.png'))
            pct, box = regions(im)
            rows.append(dict(name=name, percent=pct, normalized_bounds=box))
            im.thumbnail((width-4, height-4))
            x, y = i%cols*width, i//cols*(height+18)
            sheet.paste(im, (x+(width-im.width)//2, y+(height-im.height)//2), im)
            ImageDraw.Draw(sheet).text((x+5,y+height),key,fill='#ecce94')
        sheet.save(folder / (group + '.png'))
        print(group, len(keys), flush=True)
    (folder / 'review.json').write_text(json.dumps(sorted(rows, key=lambda r:-r['percent']),indent=2))
    if errors:
        raise RuntimeError(errors)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--groups', nargs='+', default=['arena','prints','hours','items','covers','rooms','battle','sites','exchanges'],
                        choices=['arena','prints','hours','items','covers','rooms','battle','sites','exchanges'])
    parser.add_argument('--root', type=Path, default=ROOT)
    parser.add_argument('--seed', type=int, default=25)
    parser.add_argument('--motion', action='store_true')
    parser.add_argument('--all-cultures', action='store_true')
    parser.add_argument('--label', default='current', type=lambda s: re.sub(r'[^a-zA-Z0-9_-]', '_', s))
    args = parser.parse_args()
    folder = ROOT / 'test-results' / 'proofs' / args.label
    folder.mkdir(exist_ok=True, parents=True)
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Files, directory=str(args.root))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(args=['--enable-gpu'])
        try:
            run(browser.new_page(viewport=dict(width=1920,height=1080)), f'http://127.0.0.1:{server.server_port}',folder,args)
        finally:
            browser.close()
            server.shutdown()
