"""Real campaign actions and deterministic time vignettes. No personal profile."""
from stages import (Files, ThreadingHTTPServer, Thread, partial, ROOT,
                    sync_playwright, prepare_journey)
from archive import READY

OUT = ROOT / 'test-results' / 'hours'


def run(browser, url, lang, width, height, reduced):
    errors = []
    p = browser.new_page(viewport=dict(width=width, height=height),
                         reduced_motion='reduce' if reduced else 'no-preference')
    prepare_journey(p, lang, errors, 'hours')
    p.goto(url + '?quick=1&dev=1&seed=89', wait_until='domcontentloaded')
    p.wait_for_function(READY)
    p.evaluate("""async()=>{
      await document.fonts.ready;
      const c=__sancak, g=c.g;
      g.hour=14; g.player.gold=5000;
      const {openSettlement}=await import('./src/ui/settlement.js');
      openSettlement(c,Object.values(g.settlements).find(s=>s.kind==='town'));
    }""")
    p.locator('.sk-town__venue').nth(5).click()

    def state():
        return p.evaluate('()=>{const g=__sancak.g;return [g.day*24+g.hour,g.player.gold]}')

    def choose(action, cancel=False):
        p.locator('[data-sel="hotspot:' + action + '"]').first.evaluate('b=>b.click()')
        choice = p.locator('.sk-choice:not(.closing)')
        choice.wait_for(timeout=5000)
        if cancel:
            p.keyboard.press('Escape')
            choice.wait_for(state='detached')
        else:
            choice.locator('button.primary').evaluate('b=>{b.click();b.click()}')

    old = state()
    choose('shave', True)
    assert state() == old, 'cancelled service charged'
    for action, kind, hours in [('shave','barber',1),('soak','bath',2)]:
        old = state()
        choose(action)
        receipt = p.locator('.sk-rest[data-activity="' + kind + '"]')
        receipt.wait_for(timeout=4000)
        assert state()[0] == old[0]+hours, (action, state(), old)
        if kind == 'barber':
            assert state()[1] == old[1]-12
        assert receipt.evaluate("""e=>{
          const b=e.querySelector('.sk-panel__body');
          return b.scrollWidth<=b.clientWidth+1;
        }""")
        p.wait_for_timeout(160 if reduced else 460)
        p.screenshot(path=OUT/f'{kind}-{lang}-{width}.jpg',quality=94)
        receipt.wait_for(state='detached')
        assert state()[0] == old[0]+hours
    p.wait_for_function("""async()=>{
      const {loadGame}=await import('./src/sim/save.js');
      const g=await loadGame(__sancak.g.player.campaignId);
      return g?.hour===17 && !g.player.waiting && g.player.cleanUntil===5;
    }""",timeout=9000)
    # Start just before midnight. A full day of healing would overcharge this party.
    p.evaluate("""()=>{
      const {g}=__sancak;
      g.hour=23.75;
      g.parties[g.player.partyId].troops.forEach((t,i)=>t.wounded=i===0?1:0);
    }""")
    if width>=1024:
        buttons=p.locator('.sk-town button')
        rest=buttons.filter(has_text='Bir gün dinlen' if lang=='tr' else 'Rest a day').first
        rest.evaluate('b=>b.nextElementSibling.click()')
        p.locator('.sk-rest[data-activity="recovery"]').wait_for(timeout=3500)
        assert state()[0]==24, state()
        p.locator('.sk-rest').wait_for(state='detached')
    if width==1920:
        # Compare independent frames (including a seek back to the start).
        count=p.evaluate("""async()=>{
          const {paintHours}=await import('./src/gfx/hours.js');
          const {HOURS}=await import('./src/sim/time.js');
          const kinds=[...Object.keys(HOURS),'fish','hunt','siege','build','road','captivity','tale','saga','tourney','bridge'];
          const cv=document.createElement('canvas');
          cv.width=1200;cv.height=Math.ceil(kinds.length/4)*100;
          cv.id='hours-proof';cv.style='position:fixed;inset:0;z-index:99999;width:1200px';
          const c=cv.getContext('2d'), tmp=document.createElement('canvas');
          c.fillStyle='#16130f';c.fillRect(0,0,cv.width,cv.height);
          tmp.width=480;tmp.height=160;
          const seen=new Set();
          const ink=tmp.getContext('2d',{willReadFrequently:true});
          // Foreground details must survive the ground and sky compositing passes.
          // Count colour families instead of relying on anti-aliased pixel hashes.
          function visible(label,x,y,w,h,match,min){
            const data=ink.getImageData(x,y,w,h).data;
            let hits=0;
            for(let j=0;j<data.length;j+=4)if(match(data[j],data[j+1],data[j+2]))hits++;
            if(hits<min)throw Error(label+' missing or occluded: '+hits+' pixels');
          }
          kinds.forEach((k,i)=>{
            const frame=t=>{paintHours(ink,k,14,t);return tmp.toDataURL();};
            const first=frame(.35);
            if(frame(.79)===first || frame(.35)!==first)throw Error(k+' motion or repeat');
            if(seen.has(first))throw Error(k+' duplicate');
            seen.add(first);
            c.drawImage(tmp,i%4*300,Math.floor(i/4)*100,300,100);
            for(const t of [0,.25,.5,.75,1]){
              paintHours(ink,k,t*24,t);
              const {a,b,c,d,e,f}=ink.getTransform();
              if(a!==1||b||c||d!==1||e||f||ink.globalAlpha!==1)throw Error(k+' leaked transform or opacity');
              const brass=(r,g,b)=>r>140&&g>88&&b<g;
              if(k==='battle')visible('lower shield',149,125,53,20,brass,60);
              if(k==='build')visible('ladder feet',96,129,94,15,brass,20);
              if(k==='shrine')visible('spring basin',189,125,103,7,(r,g,b)=>b>r+25&&g>r+20,140);
              if(k==='field')visible('sheaf at ground level',197,123,40,15,brass,60);
              visible(k+' elapsed track',0,158,480,1,brass,Math.floor(479*t));
            }
          });
          document.body.append(cv);
          return kinds.length;
        }""")
        p.locator('#hours-proof').screenshot(path=OUT/'vignettes.jpg',quality=95)
        print(count, 'distinct animations')
        p.evaluate("document.querySelector('#hours-proof').remove()")
        # A retained route cannot earn riding practice while studying in town.
        p.locator('.sk-town__venue').nth(4).click()
        start = state()
        p.locator('[data-sel="hotspot:library"]').first.evaluate('b=>b.click()')
        p.locator('.sk-choice:not(.closing) .sk-choice__opts button:enabled').first.click()
        p.locator('.sk-rest[data-activity="book"]').wait_for(timeout=4000)
        assert state()[0] == start[0]+6
        p.locator('.sk-rest').wait_for(state='detached')
        p.keyboard.press('Escape')
    assert not errors, errors
    print(lang,width,'cancel, double input, clock, storage OK')
    p.wait_for_load_state("networkidle")
    p.close()


if __name__=='__main__':
    OUT.mkdir(exist_ok=True,parents=True)
    ThreadingHTTPServer.request_queue_size=128
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Files,directory=str(ROOT))) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch()
        try:
            for cfg in [('tr',1920,1080,False),('en',1024,768,True),('tr',390,844,True)]:
                run(browser,f'http://127.0.0.1:{server.server_port}/',*cfg)
        finally:
            browser.close()
            server.shutdown()
