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
    for key in names:
        page.locator(f'.df-side [data-key="{key}"]').click()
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
        finally:
            browser.close()
            server.shutdown()
