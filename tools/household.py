"""Seeded household milestones and settlement stay with real UI and saves."""
from stages import (Files, ThreadingHTTPServer, Thread, partial, ROOT,
                    sync_playwright, prepare_journey)
from archive import READY

def run(browser, url, lang, w, h, reduced):
    errors = []
    p = browser.new_page(viewport=dict(width=w,height=h),
                         reduced_motion='reduce' if reduced else 'no-preference')
    prepare_journey(p, lang, errors, 'household')
    p.add_init_script("localStorage.setItem('sancak.mapMode','atlas')")
    p.goto(url+'?quick=1&dev=1&seed=89',wait_until='domcontentloaded')
    p.wait_for_function(READY)
    p.evaluate("document.fonts.ready.then(()=>true)")
    folder=ROOT/'test-results'/'household'
    folder.mkdir(exist_ok=True,parents=True)
    def shot(label):
        p.screenshot(path=folder/f'{label}-{lang}-{w}.jpg',quality=94)
    p.evaluate("""async()=>{
        const {g}=__sancak, me=g.heroes[g.player.heroId];
        const {suitors,arrange}=await import('./src/sim/dynasty.js');
        g.player.gold=12000;
        const other=suitors(g,me)[0].h;
        if(!arrange(g,me,other))throw Error('match');
        window.mother=me.female?me:other;
    }""")
    for kind,left in [('wedding',None),('expecting',49),('near',7),('birth',0)]:
        if left is not None:
            p.evaluate("""left=>{
              const {g,sim}=__sancak;
              mother.pregnantUntil=g.day+left;
              mother.childFather=mother.spouse;
              sim.life();
            }""",left)
        sheet=p.locator('.sk-household')
        sheet.wait_for()
        p.wait_for_timeout(420 if reduced else 1920)
        assert p.evaluate("__sancak.g.player.familyMoments[0].kind")==kind
        assert sheet.evaluate('e=>e.querySelector(".sk-panel__body").scrollWidth<=e.clientWidth')
        shot(kind)
        p.keyboard.press('i')
        p.wait_for_timeout(150)
        assert not p.locator('.sk-panel.skinv').count(), 'hidden inventory behind family event'
        sheet.locator('button.primary').click()
        sheet.wait_for(state='detached')
    p.evaluate("""async()=>{
        const {openSettlement}=await import('./src/ui/settlement.js');
        const c=__sancak; c.g.hour=14;
        openSettlement(c,Object.values(c.g.settlements).find(s=>s.kind==='town'));
    }""")
    p.locator('.sk-town__venue').first.wait_for()
    day=p.evaluate('__sancak.g.day')
    p.locator('.sk-town button').filter(has_text='Bir gün dinlen' if lang=='tr' else 'Rest a day').first.click(timeout=5000)
    p.locator('.sk-rest').wait_for(timeout=3000)
    # Capture a complete transition without racing a timed button on CI.
    shot('rest')
    p.locator('.sk-rest').wait_for(state='detached')
    if not reduced:
        # Test skip and the shortcut guard on a separate stay. Trigger both
        # in one browser task, before an expensive paint can advance the clock.
        p.locator('.sk-town button').filter(has_text='Bir gün dinlen').first.click()
        assert p.evaluate("""()=>{
          const btn=document.querySelector('.sk-rest button.small');
          if(!btn)return false;
          window.dispatchEvent(new KeyboardEvent('keydown',{key:'i',bubbles:true}));
          btn.click();
          return true;
        }""")
        day+=1
        p.locator('.sk-rest').wait_for(state='detached')
        assert not p.locator('.sk-panel.skinv').count()
    assert p.evaluate('[__sancak.g.day,__sancak.g.hour]')==[day+1,14]
    p.wait_for_function("""async()=> {
      const {loadGame}=await import('./src/sim/save.js');
      const g=await loadGame(__sancak.g.player.campaignId);
      return g?.day===__sancak.g.day && g.hour===14 && !g.player.waiting && !g.player.familyMoments?.length;
    }""",timeout=6500)
    assert not errors,errors
    print(lang,w,h,'OK')
    p.close()

if __name__=='__main__':
    ThreadingHTTPServer.request_queue_size=128
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Files,directory=str(ROOT))) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch()
        try:
            for cfg in [('tr',1920,1080,False),('en',1024,768,True)]:
                run(browser,f'http://127.0.0.1:{server.server_port}/',*cfg)
        finally:
            browser.close()
            server.shutdown()
