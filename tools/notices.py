"""Exercise the notice stack and an encounter outcome on isolated campaigns."""
import argparse
from stages import Files, ROOT, SEED, Thread, partial, ThreadingHTTPServer, sync_playwright, prepare_journey


def swipe(page, target):
    # Chromium real touch delivery, including the compatibility click after a drag.
    session = page.context.new_cdp_session(page)
    try:
        box = target.bounding_box()
        x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
        for offset in (0, 18, 40, 74):
            session.send('Input.dispatchTouchEvent', dict(type='touchMove' if offset else 'touchStart',
                         touchPoints=[dict(x=x-offset, y=y)]))
        session.send('Input.dispatchTouchEvent', dict(type='touchEnd', touchPoints=[]))
    finally:
        session.detach()


def interactions(page, phone):
    # Stand in for any control under a notice. A tap on the passive text passes
    # through, whereas dismissing, swiping or reading it must never hit this button.
    page.evaluate("""()=>{
      clearSide();
      window.hits=window.read=0;
      window.behind=ui.el('button',{onclick:()=>hits++});
      behind.style.cssText='position:fixed;inset:0;z-index:59';
      document.body.append(behind);
      ui.toast('Kızılhisar');
    }""")
    page.wait_for_timeout(300)
    toast = page.locator('.sk-toast').first
    box = toast.bounding_box()
    (page.touchscreen.tap if phone else page.mouse.click)(box['x'] + 50, box['y'] + 20)
    assert page.evaluate('hits') == 1
    close = toast.locator('.sk-toast__dismiss')
    if phone:
        swipe(page, close)
    else:
        close.click()
    assert toast.count() == 0
    page.evaluate("ui.toast('Kızılhisar', 'war', ()=>read++)")
    page.wait_for_timeout(300)
    if phone:
        swipe(page, toast)
    else:
        toast.focus()
        page.keyboard.press('Escape')
    assert toast.count() == 0 and page.evaluate('[hits,read]') == [1, 0]
    page.evaluate("ui.toast('Kızılhisar', 'good', ()=>read++, {big:true})")
    page.wait_for_timeout(300)
    if phone:
        toast.tap()
    else:
        toast.focus()
        page.keyboard.press('Enter')
    page.evaluate("document.querySelector('.sk-announce')?.click(); behind.remove()")
    assert page.evaluate('[hits,read]') == [1, 1]
    if phone:
        page.evaluate("ui.toast('Kızılhisar', 'peace', null, {big:true})")
        band = page.locator('.sk-announce:not(.out) .sk-announce__band')
        band.wait_for()
        assert band.evaluate("""b=>{
          const r=b.getBoundingClientRect();
          return !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        }""")
        toast.locator('.sk-toast__dismiss').tap()
        assert not band.count()
        page.evaluate("ui.toast('Kızılhisar')")
        toast.wait_for(state='detached', timeout=6000)


def journey(browser, url, lang, w, h, baseline, legacy):
    tag = f"{lang}-{w}x{h}"
    out = ROOT / 'test-results' / 'notices' / ('before' if baseline else 'after')
    if legacy:
        out = out / 'legacy'
    out.mkdir(exist_ok=True, parents=True)
    errors = []
    phone = min(w, h) < 500
    page = browser.new_page(viewport=dict(width=w, height=h), has_touch=phone, is_mobile=phone,
                            reduced_motion='reduce' if lang == 'en' else 'no-preference')
    prepare_journey(page, lang, errors, tag)
    page.goto(url + f'?quick=1&dev=1&seed={SEED}', wait_until='domcontentloaded')
    page.wait_for_function('window.__sancak?.g?.player && __sancak.map')
    page.evaluate("""async data=>{
        await document.fonts.ready;
        window.ui=await import('./src/ui/ui.js');
        const save=await import('./src/sim/save.js');
        window.campaign=data ? save.deserialize(data) : __sancak.g;
        window.clearSide=()=>document.querySelectorAll('.sk-toast').forEach(t=>t.remove());
        clearSide();
        for(let i=0;i<7;i++)ui.toast(document.documentElement.lang==='en'?
         'The merchants of Kızılhisar ask for your protection on the road to the coast.':
         'Kızılhisar tüccarları, kıyı yolundaki kervanları için senden koruma istiyor.', i%2?'good':'info');
    }""", (ROOT / legacy).read_text(encoding='utf8') if legacy else None)

    def capture(name):
        page.wait_for_timeout(420)
        page.screenshot(path=out / f'{tag}-{name}.jpg', quality=90)

    capture('burst')
    stack = page.locator('.sk-toasts').last.bounding_box()
    print(tag, f"stack {stack['height']:.0f}/{h}", flush=True)
    if not baseline:
        assert stack['height'] <= h * .28, stack
        dock = page.locator('.sk-hud__menu').bounding_box()
        assert stack['y'] + stack['height'] <= dock['y'], (stack, dock)
        assert page.locator('.sk-toast').first.evaluate("""t=>{
          const r=t.getBoundingClientRect();
          return !t.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        }""")
    page.evaluate("""async()=>{
        clearSide();
        ui.toast('Tepe Ateşi', 'good', ()=>{});
        const {questsOnArrive}=await import('./src/ui/quests.js');
        const g=campaign, s=Object.values(g.settlements).find(s=>s.kind==='town');
        const q={id:'test',title:document.documentElement.lang==='en'?'The Lost Apprentice':'Kayıp Çırak',
            kind:'find_person',stage:'go',to:s.id,from:s.id,person:'İlyas',status:'active',
            giver:s.notables[0].id,deadline:g.day+4};
        g.player.quests.push(q);
        window.outcome=questsOnArrive({g,refresh(){}},s,q);
    }""")
    page.locator('.sk-choice__opts button').first.click()
    capture('persuasion')
    if not baseline:
        assert page.locator('.sk-choice:not(.closing)').count() == 1
        assert not page.locator('.sk-toast:visible').count()
        page.locator('.sk-choice:not(.closing) .sk-choice__opts button').first.click()
    page.evaluate('window.outcome')
    if not baseline:
        interactions(page, phone)
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--baseline', action='store_true')
    parser.add_argument('--legacy', help='isolated serialized campaign fixture')
    args = parser.parse_args()
    ThreadingHTTPServer.request_queue_size = 128
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Files, directory=str(ROOT))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(headless=True, args=['--enable-gpu'])
        try:
            for language, width, height in [('tr', 844, 390), ('en', 360, 640), ('tr', 320, 568),
                                            ('tr', 1024, 768), ('en', 1920, 1080)]:
                journey(browser, f'http://127.0.0.1:{server.server_port}/', language, width, height,
                        args.baseline, args.legacy)
        finally:
            browser.close()
            server.shutdown()
