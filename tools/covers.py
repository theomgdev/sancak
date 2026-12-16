"""Compare title plates and inspect the launch menu without writing player saves."""
import argparse
import base64
from stages import Files, ROOT, Thread, ThreadingHTTPServer, partial, sync_playwright

def check(browser, url, width, height, lang, frame, gallery):
    folder = ROOT/'test-results'/'covers'
    folder.mkdir(parents=True,exist_ok=True)
    page = browser.new_page(viewport=dict(width=width,height=height), reduced_motion='reduce')
    errors = []
    page.on('pageerror',lambda e: (print(e.stack), errors.append(str(e))))
    page.on('console',lambda m: errors.append(m.text[:200]) if m.type=='error' else None)
    page.add_init_script("""{
      const draw=CanvasRenderingContext2D.prototype.drawImage;
      window.paintTimes=[];
      CanvasRenderingContext2D.prototype.drawImage=function(...args){
        if (this.canvas.parentNode?.classList?.contains('sk-horizon')) paintTimes.push(performance.now());
        return draw.apply(this,args);
      }
    }""")
    page.add_init_script(f"localStorage.setItem('sancak.lang','{lang}')")
    page.goto(url+'?dev=1&cover=citadel&seed=25',wait_until='domcontentloaded')
    page.locator('.sk-horizon canvas').wait_for(timeout=45000)
    gallery_results = page.evaluate("""async frame => {
      const {COVERS,compose}=await import('./src/ui/titleScene.js');
      const c=document.createElement('canvas');c.width=1280;c.height=1800;
      const ctx=c.getContext('2d');
      const stats=[];
      for(const [i,id] of COVERS.entries()){
        const t=performance.now(), plate=compose(id,25,1.2);
        const setup=performance.now()-t;
        const digest=()=>{
          const canvas=plate.out;
          const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
          let h=0;
          for(let j=0;j<pixels.length;j+=548)h=Math.imul(h,31)+pixels[j]|0;
          return h;
        };
        plate.draw(frame/24);
        const first=digest();
        ctx.drawImage(plate.out,i%2*640,Math.floor(i/2)*360,640,360);
        plate.draw(frame/24+1.7);
        const next=digest();
        plate.draw(frame/24);
        stats.push({id,setup:Math.round(setup),first,moves:first!==next,repeat:first===digest()});
        plate.release();
      }
      c.id='proof'; c.style='position:fixed;inset:0;z-index:9999';
      document.body.append(c);
      return stats;
    }""",frame)
    data=page.evaluate("document.querySelector('#proof').toDataURL('image/jpeg',.94).split(',')[1]")
    (folder/f'proof-{frame}.jpg').write_bytes(base64.b64decode(data))
    print(gallery_results,flush=True)
    assert len(set(p['first'] for p in gallery_results))==10
    assert all(p['moves'] and p['repeat'] for p in gallery_results)
    if not gallery:
        for entry in gallery_results:
            name=entry['id']
            page.goto(url+f'?dev=1&cover={name}&seed=25&frame={frame}',wait_until='domcontentloaded')
            page.locator(f'.sk-horizon[data-cover="{name}"] canvas').wait_for()
            page.evaluate('document.fonts.ready.then(()=>true)')
            page.screenshot(path=folder/f'{name}-{lang}-{width}-{frame}.jpg',quality=92)
            assert page.evaluate("""()=>[...document.querySelectorAll('.sk-title button')].every(button=>{
              const r=button.getBoundingClientRect();
              return r.left>=0 && r.right<=innerWidth+1 && button.scrollWidth<=button.clientWidth+2;
            })"""), name
        # Real-time checks use the actual title, not a separate test renderer.
        page.goto(url+'?dev=1&cover=camp&seed=25',wait_until='domcontentloaded')
        page.locator('.sk-horizon canvas').wait_for()
        page.wait_for_timeout(250)
        assert not page.evaluate('paintTimes.length')
        page.emulate_media(reduced_motion='no-preference')
        page.wait_for_function('paintTimes.length >= 6')
        page.wait_for_timeout(1650)
        fps = page.evaluate("""() => (paintTimes.length/3-1)*1000/(paintTimes.at(-3)-paintTimes[0])""")
        print('Title updates/s',round(fps,1))
        page.locator('.sk-title__menu button').last.click()
        page.locator('.sk-panel').wait_for()
        page.evaluate("""async () => {
          const {_debug} = await import('./src/audio/audio.js');
          window.liveAudio = _debug.engine;
          if (liveAudio && liveAudio.amb.kind !== 'cover:camp') throw Error('wrong cover sound');
        }""")
        page.evaluate('paintTimes.length=0')
        page.wait_for_timeout(310)
        assert not page.evaluate('paintTimes.length'), 'motion behind dialog'
        page.keyboard.press('Escape')
        page.wait_for_function('paintTimes.length>0')
        page.emulate_media(reduced_motion='reduce')
        # Wait for the page to see the preference. A fixed delay can expire
        # before the media-query change is delivered on a busy runner.
        page.wait_for_function("document.querySelector('.sk-horizon').playhead() === null")
        page.evaluate('paintTimes.length=0')
        page.evaluate("""async () => {
          const start = performance.now();
          let frames = 0;
          do {
            await new Promise(requestAnimationFrame);
            frames++;
          } while (frames < 6 || performance.now() - start < 250);
        }""")
        assert not page.evaluate('paintTimes.length'), 'reduced motion ignored'
        page.emulate_media(reduced_motion='no-preference')
        page.wait_for_function('paintTimes.length>0')
        page.evaluate("window.oldPlate=document.querySelector('.sk-horizon canvas');paintTimes.length=0")
        page.locator('.sk-title__menu button').first.click()
        page.locator('.sk-choice button.sk-btn.primary').first.click()
        page.wait_for_function('!oldPlate.isConnected && oldPlate.width===1')
        page.evaluate('paintTimes.length=0')
        page.wait_for_timeout(180)
        assert not page.evaluate('paintTimes.length'), 'animation after title removal'
        assert not page.evaluate("!!window.liveAudio?.amb.cover"), 'cover audio after title removal'
    assert not errors,errors
    page.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--width',type=int,default=1920)
    parser.add_argument('--height',type=int,default=1080)
    parser.add_argument('--lang',default='tr',choices=['en','tr'])
    parser.add_argument('--frame',type=int,default=60)
    parser.add_argument('--gallery',action='store_true')
    args=parser.parse_args()
    ThreadingHTTPServer.request_queue_size=128
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Files,directory=str(ROOT))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(args=['--enable-gpu'])
        try:
            check(browser,f'http://127.0.0.1:{server.server_port}/',**vars(args))
        finally:
            browser.close()
            server.shutdown()
