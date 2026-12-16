"""Check live ledger pages and optional pre-ledger saves in an isolated browser."""
import argparse
from stages import Files, ROOT, SEED, Thread, partial, ThreadingHTTPServer, sync_playwright


def verify(browser, url, lang, width, height, legacy):
    folder = ROOT / "test-results" / "campaign"
    folder.mkdir(exist_ok=True, parents=True)
    errors = []
    page = browser.new_page(viewport=dict(width=width,height=height), reduced_motion="reduce")
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text[:240]) if m.type=="error" else None)
    page.add_init_script(f"localStorage.setItem('sancak.lang','{lang}')")
    page.goto(url+f'?quick=1&dev=1&seed={SEED}',wait_until="domcontentloaded")
    try:
        page.wait_for_function('window.__sancak?.g?.player && __sancak.map',timeout=45000)
    except Exception:
        print(errors)
        raise
    page.evaluate("document.fonts.ready.then(()=>true)")
    page.locator('.sk-menu.book').click(timeout=8000)
    page.wait_for_selector('.df-side button', timeout=6000)
    if legacy:
        page.evaluate("""async data=>{
            const g=(await import('./src/sim/save.js')).deserialize(data);
            const ctx={...__sancak,g,refresh:()=>{}};
            const {Sim}=await import('./src/sim/sim.js');
            ctx.sim=new Sim(g);
            ctx.sim.daily();
            (await import('./src/ui/ui.js')).closeAllPanels();
            (await import('./src/ui/defter.js')).openDefter(ctx);
        }""",legacy)
        page.wait_for_timeout(260)
    names=page.locator('.df-side button[data-key]').evaluate_all('nodes=>nodes.map(b=>b.dataset.key)')
    expected = {'annals','rise','bonds','houses','relic','ambitions','shadows','yurt','crises',
                'maritime','saray','circuit','guild','endowment','merchant','corps','expedition',
                'pacts','writs','civilians'}
    assert len(names) == len(set(names)) and expected.issubset(names), names
    for key in names:
        page.locator(f'.df-side [data-key="{key}"]').click()
        page.wait_for_function("""key=>document.querySelector('.df-side [aria-pressed=true]')?.dataset.key===key
                                && !!document.querySelector('.df-page > *')""", arg=key)
        issues=page.evaluate("""()=>{
          const page=document.querySelector('.df-page');
          return [page,...page.querySelectorAll('button,select,.df-row,.df-grid,.df-card')].filter(n=>n.scrollWidth>n.clientWidth+3 && n.clientWidth>0).map(n=>[n.className,n.scrollWidth,n.clientWidth]);
        }""")
        if issues: errors.append([key,issues])
        if width==1024 or key in ('annals','relic'):
            page.screenshot(path=folder/f'{width}-{key}.jpg',quality=90)
    errors.extend(page.evaluate("window.__errors || []"))
    page.close()
    print(lang, width, len(names), "legacy" if legacy else "new", errors)
    return errors


def voyage(browser, url, lang):
    """Play the same crossing in each language, including a storm and a day change."""
    folder = ROOT / 'test-results' / 'campaign'
    page = browser.new_page(viewport=dict(width=1366, height=860))
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text[:240]) if m.type == 'error' else None)
    page.add_init_script(f"localStorage.setItem('sancak.lang','{lang}')")
    page.goto(url+'?quick=1&dev=1&seed=89', wait_until='domcontentloaded')
    page.wait_for_function('window.__sancak?.g?.player && __sancak.map')
    origin = page.evaluate("""async () => {
        const {shore}=await import('./src/sim/coast.js'), {routes}=await import('./src/sim/maritime.js');
        const c=__sancak, g=c.g, p=g.parties[g.player.partyId];
        for (const s of Object.values(g.settlements)) {
            if (!shore(g.world,s)) continue;
            p.x=s.x+2; p.y=s.y;
            if (routes(g,s).length<2) continue;
            c.map.focus(s.harbour.x,s.harbour.y,true);
            c.map.setZoom(66);
            await c.openDefter('maritime');
            return s.id;
        }
    }""")
    assert origin
    page.evaluate("document.fonts.ready.then(()=>true)")
    page.set_default_timeout(12000)

    def capture(name):
        page.wait_for_timeout(450)
        page.screenshot(path=folder/f'sea-{lang}{name}.jpg', quality=93)

    def press(tr, en):
        page.locator('.df-page button').filter(has_text=tr if lang=='tr' else en).first.click()

    press('Kıyı kayığı', 'Coastal skiff')
    capture('harbour')
    # Scope to the destination. Under storm conditions a route has two buttons.
    routes = page.locator('.df-page > .df-card')
    routes.nth(1).locator('button').first.click()
    page.wait_for_function('__sancak.g.player.fleet.island')
    capture('island')
    press('Seçici ağ', 'Selective net')
    press('Rıhtıma dön', 'Return to dock')
    routes.nth(2).locator('button').first.click()
    page.wait_for_function('id => !__sancak.g._sailing && __sancak.g.player.fleet.port !== id', arg=origin)
    capture('arrival')
    state = page.evaluate("""() => {
        const p=__sancak.g.player;
        return [p.fleet.port,p.fleet.miles,p.fleet.wear,p.inventory.goods.fish,p.gold,__sancak.g.day];
    }""")
    errors.extend(page.evaluate("window.__errors || []"))
    page.close()
    assert not errors, errors
    assert state[1]>0 and state[2]>0 and state[3]>0 and state[4]>=0 and state[5]>0, state
    print(lang, 'crossing', state)
    return state


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--legacy',type=str)
    args=parser.parse_args()
    ThreadingHTTPServer.request_queue_size=128
    handler=partial(Files,directory=str(ROOT))
    with ThreadingHTTPServer(('127.0.0.1',0),handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(headless=True,args=['--enable-gpu'])
        try:
            errors=[]
            for lang,w,h in [('tr',1024,768),('en',1920,1080),('en',390,844)]:
                old=(ROOT/args.legacy).read_text(encoding='utf8') if args.legacy and w==1920 else None
                errors+=verify(browser,f'http://127.0.0.1:{server.server_port}/',lang,w,h,old)
            if errors: raise AssertionError(errors)
            states = [voyage(browser, f'http://127.0.0.1:{server.server_port}/', lang) for lang in ('tr','en')]
            if states[0] != states[1]: raise AssertionError(states)
        finally:
            browser.close()
            server.shutdown()
