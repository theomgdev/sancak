"""Render the forge catalogue, check icon margins and detect detached equipment.
Run python tools/forgecheck.py with Playwright Chromium installed. No player saves.
"""
import argparse
import base64
from functools import partial
from http.server import ThreadingHTTPServer
from threading import Thread

from playwright.sync_api import sync_playwright

from stages import Files, ROOT


class ForgeFiles(Files):
    def handle(self):
        try:
            super().handle()
        except (ConnectionResetError, ConnectionAbortedError, BrokenPipeError):
            # WebKit closes keep-alive sockets when the isolated page goes away.
            pass


CHECK = """async dpr => {
  const { drawArmor, drawWeapon } = await import('/src/ui/forgeArt.js');
  const { ITEMS, CRAFT_PARTS, craftArmor, craftWeapon } = await import('/src/data/items.js');
  const { paintGood, GOOD_GLYPHS } = await import('/src/ui/goodArt.js');
  const { paintItem } = await import('/src/ui/itemArt.js');
  const { renderShield, CHARGE_IDS } = await import('/src/gfx/heraldry.js');
  const canvas = (width,height) => Object.assign(document.createElement('canvas'), {width,height});
  const images={}, errors=[], counts={};
  // Ignore the fixed glow and decorative border. The opaque core of the
  // silhouette must be connected, not just held together by a cast shadow.
  const clear = new Map();
  function checkProfile(cv,id,expected) {
    const {width:w, height:h}=cv;
    const data = c => c.getContext('2d').getImageData(0,0,w,h).data;
    if(!clear.has(h)) {
      const bg=canvas(w,h);
      drawArmor(bg);
      clear.set(h,data(bg));
    }
    const image=data(cv), bg=clear.get(h), mask=new Uint8Array(w*h);
    let border=0;
    for(let i=0;i<mask.length;i++) {
      const a=i*4+3;
      if(image[a]<170 || image[a]-bg[a]<50) continue;
      mask[i]=1;
      if(i%w===0 || i%w===w-1 || i<w || i>=w*(h-1)) border++;
    }
    if(border) errors.push([id,'clipped',border]);
    const sizes=[],todo=[];
    for(let i=0;i<mask.length;i++) {
      if(!mask[i]) continue;
      let n=0;
      mask[i]=0; todo.push(i);
      while(todo.length) {
        const u=todo.pop(); n++;
        for(const j of [u-1,u+1,u-w,u+w]) {
          if(mask[j]) {mask[j]=0; todo.push(j);}
        }
      }
      if(n>14*dpr*dpr) sizes.push(n);
    }
    if(sizes.length!==expected) errors.push([id,'components',sizes]);
    // A bow-tie path may touch at a single pixel. Measure the narrowest
    // cross-section in each mirrored ankle, from shin through instep.
    if(id.startsWith('legs/')) for(const side of [0,1]) {
      const x0=side*w/2;
      for(let y=Math.floor(.64*h);y<.84*h;y++) {
        let covered=0;
        for(let x=x0;x<x0+w/2;x++) if(image[4*(y*w+x)+3]>190) covered++;
        if(covered<18*dpr) {errors.push([id,'pinched ankle',side,y]);break;}
      }
    }
  }
  function sheet(name,w,h,cols,list,draw) {
    const cv=canvas(cols*w,Math.ceil(list.length/cols)*h), c=cv.getContext('2d');
    c.fillStyle='#1c1814'; c.fillRect(0,0,cv.width,cv.height);
    for(let i=0;i<list.length;i++) {
      const entry=canvas(w*dpr,h*dpr);
      draw(entry,list[i]);
      c.drawImage(entry,i%cols*w,Math.floor(i/cols)*h,w,h);
    }
    counts[name]=list.length;
    images[name]=cv.toDataURL().split(',')[1];
  }
  const forged=[];
  const armor=['legs','head','hands','body'].flatMap(piece=>
    ['leather','mail','scale','lamellar','plate'].map(style=>[piece,style]));
  sheet('armor',240,300,5,armor,(v,[piece,style])=>{
    drawArmor(v,piece,style,'fine_steel');
    checkProfile(v,piece+'/'+style,piece==='legs'||piece==='hands'?2:1);
    forged.push(craftArmor(piece,style,style==='leather'?null:'fine_steel'));
  });
  const steel=k=>CRAFT_PARTS[k].filter(p=>p.material==='steel');
  const pommels=steel('pommel'), guards=steel('guard');
  const weapons=[...steel('head'),...steel('blade')].map((p,i)=>p.slot==='head' ?
    {head:p.id,grip:['spear','halberd'].includes(p.kind)?'pole_long':'haft_mid'} :
    {blade:p.id,grip:'grip_short',pommel:pommels[i%pommels.length].id,guard:guards[i%guards.length].id});
  sheet('weapons',240,360,5,weapons,(v,parts)=>{
    drawWeapon(v,parts);
    checkProfile(v,parts.head||parts.blade,1);
    forged.push(craftWeapon(parts));
  });
  function icon(paint) {
    return (cv,it)=>{
      const n=cv.width, c=cv.getContext('2d');
      c.scale(n/32,n/32); c.lineCap=c.lineJoin='round'; paint(c,it);
      const pixels=c.getImageData(0,0,n,n).data;
      let edge=0,area=0;
      for(let j=0;j<n*n;j++) if(pixels[4*j+3]>96) {
        area++;
        if(j%n===0||j%n===n-1||j<n||j>=n*(n-1)) edge++;
      }
      if(edge>1 || area<n*n*.025) errors.push([it.id||it,'icon edge or area',edge,area]);
    };
  }
  sheet('equipment',72,72,19,[...Object.values(ITEMS),...forged],icon(paintItem));
  sheet('goods',96,96,8,Object.keys(GOOD_GLYPHS),icon(paintGood));
  sheet('shields',120,142,8,CHARGE_IDS,(v,charge)=>{
    v.getContext('2d').drawImage(renderShield({charge},v.width),0,0);
  });
  return {images,errors,counts};
}"""


def check(browser, base, dpr):
    viewport = dict(width=1920, height=1080) if dpr == 1 else dict(width=1024, height=768)
    page = browser.new_page(viewport=viewport, device_scale_factor=dpr,
                            locale='tr-TR' if dpr == 1 else 'en-US', reduced_motion='reduce')
    lang = 'tr' if dpr == 1 else 'en'
    page.add_init_script(f"localStorage.setItem('sancak.lang', '{lang}')")
    errors = []
    page.on('pageerror', lambda ex: errors.append(str(ex)))
    page.on('console', lambda msg: errors.append(msg.text)
            if msg.type == 'error' or (msg.type == 'warning' and 'failed' in msg.text.lower()) else None)
    page.goto(base + '/tools/studio.html?view=room&kind=smithy&seed=25&culture=desert&step=37')
    page.evaluate('document.fonts.ready.then(()=>true)')
    result = page.evaluate(CHECK, dpr)
    folder = ROOT / 'test-results' / 'forgecheck'
    folder.mkdir(exist_ok=True, parents=True)
    for name, png in result['images'].items():
        (folder / f'{name}-{dpr}x.png').write_bytes(base64.b64decode(png))
    print(f'{dpr}x', result['counts'])
    errors.extend(result['errors'])
    page.close()
    return errors


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--browser', choices=['chromium', 'webkit', 'firefox'], default='chromium')
    args = parser.parse_args()
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(ForgeFiles, directory=str(ROOT))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = getattr(pw, args.browser).launch()
        try:
            url = f'http://127.0.0.1:{server.server_port}'
            failures = check(browser, url, 1) + check(browser, url, 2)
            if failures:
                raise RuntimeError(failures)
        finally:
            browser.close()
            server.shutdown()
