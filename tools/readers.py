"""Replay keyboard, search, history and notice journeys without accessing local campaigns."""
import argparse
from stages import Files, ROOT, SEED, Thread, partial, ThreadingHTTPServer, sync_playwright, prepare_journey, capture_failure


def journey(browser, url, lang, width, height, options):
    tag = f"{lang}-{width}"
    folder = ROOT / 'test-results' / 'readers' / ('before' if options.baseline else 'after')
    if options.legacy:
        folder = folder / 'legacy'
    folder.mkdir(exist_ok=True, parents=True)
    errors = []
    p = browser.new_page(viewport=dict(width=width, height=height), reduced_motion='reduce')
    prepare_journey(p, lang, errors, tag)
    p.goto(url + f'?quick=1&dev=1&seed={SEED}', wait_until='domcontentloaded')
    p.wait_for_function('window.__sancak?.g?.player && __sancak.map')
    p.evaluate("document.fonts.ready.then(()=>true)")
    if options.legacy:
        p.evaluate("""async data=>{
            const g=(await import('./src/sim/save.js')).deserialize(data);
            const {Sim}=await import('./src/sim/sim.js');
            __sancak.g=g; __sancak.sim=new Sim(g);
            __sancak.sim.daily();
        }""", (ROOT/options.legacy).read_text(encoding='utf8'))
    p.evaluate("""async()=>{
        window.reader=await import('./src/ui/ui.js');
        const g=__sancak.g;
        window.city=Object.values(g.settlements).find(s=>s.kind==='town');
        window.turn=async (type,id)=>window.book=await __sancak.openEncyclopedia({type,id});
        await turn('home');
    }""")
    def capture(name):
        p.wait_for_timeout(210)
        p.screenshot(path=folder / f'{tag}-{name}.jpg', quality=91)

    def check(label, expression):
        result = p.evaluate(expression)
        if result is not True:
            errors.append((label, result))
    def widths(name):
        check(name, """()=>{
            const bad=Array.from(document.querySelectorAll('.cx-wrap,.cx-body,.cx-idx,.cx-sheet,.cx-page,.rl-book,.rl-vellum,.rl-tools,.rl-pane'))
              .filter(n=>n.clientWidth && n.scrollWidth>n.clientWidth+2)
              .map(n=>[n.className,n.clientWidth,n.scrollWidth]);
            return bad.length?bad:true
        }""")
    p.wait_for_selector('.cx-it')
    capture('home')
    widths('home')
    p.locator('[data-cat="hero"]').click()
    check('list height', "document.querySelector('.cx-list').clientHeight>=65 || document.querySelector('.cx-list').clientHeight")
    p.locator('.cx-subb').last.click()
    check('chip focus', "document.activeElement.matches('.cx-subb')")
    check('keyboard list', "!!document.querySelector('.cx-it[tabindex=\"0\"]')")
    capture('people')
    if not options.baseline:
        check('category labels', '''()=>Array.from(document.querySelectorAll('.cx-cat__l')).filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.textContent).join()||true''')
        p.locator('.cx-more').first.click()
        check('expanded list', "document.activeElement.getAttribute('aria-posinset')==='161'")
        p.keyboard.press('ArrowDown')
        p.keyboard.press('Enter')
        check('list selection', "document.activeElement.getAttribute('aria-posinset')==='162' && document.activeElement.getAttribute('aria-selected')==='true'")
        p.locator('[data-cat="culture"]').click()
        name = p.locator('.cx-it__t b').first.inner_text()
        p.locator('.cx-search__in').fill(name)
        p.keyboard.press('ArrowDown')
        check('match visible name', "document.activeElement.matches('.cx-it')")
        p.keyboard.press('Enter')
        check('enter result', "book.current.type==='culture'")
        p.evaluate("turn('settlement',city.id)")
        check('discard conflicting search', "!document.querySelector('.cx-search__in').value")
        p.keyboard.press('Alt+ArrowLeft')
        check('restore search', "book.current.type==='culture' && !!document.querySelector('.cx-search__in').value")
        p.keyboard.press('Alt+ArrowRight')
        check('forward', "book.current.id===city.id")
    p.evaluate("turn('hero',__sancak.g.player.heroId)")
    widths('hero')
    p.evaluate("turn('settlement',city.id)")
    widths('settlement')
    capture('city')
    p.evaluate("""()=>{document.querySelector('.cx-sheet').scrollTop=460;window.pos=document.querySelector('.cx-sheet').scrollTop; book.go({type:'home'});book.back()}""")
    check('reading position', "pos>0 && Math.abs(document.querySelector('.cx-sheet').scrollTop-pos)<2")
    search = p.locator('.cx-search__in')
    search.fill('İZZET')
    p.keyboard.press('Escape')
    check('clear search', "reader.topPanel()?.root===book.root && !document.querySelector('.cx-search__in').value")
    p.wait_for_timeout(200)
    p.evaluate("turn('settlement',city.id)")
    p.evaluate("()=>document.querySelector('.cx-mapbtn').click()")
    check('map visible', "!reader.anyPanel()")
    p.evaluate('reader.closeAllPanels()')
    p.wait_for_timeout(230)
    p.evaluate("""async()=>{
        const g=__sancak.g;
        g.notices=[{type:'clan'}, {type:'army'}, {type:'council'}, {type:'party',id:'expired'}]
           .map((ref,i)=>({ref,day:g.day,hour:9,text:'QA '+i}));
        await __sancak.openChronicle()
    }""")
    capture('chronicle')
    widths('chronicle')
    p.locator('.rl-search').fill('XYZ')
    p.wait_for_timeout(130)
    p.locator('.sk-tab').last.click()
    check('notice links', "document.querySelectorAll('.rl-notice.click button').length===3 && !document.querySelector('.rl-notice').matches('.click')")
    p.locator('.sk-tab').first.click()
    check('search retained', "document.querySelector('.rl-search').value==='XYZ'")
    p.evaluate("reader.closeAllPanels()")
    p.wait_for_timeout(200)
    p.evaluate("__sancak.openClan()")
    capture('clan')
    if not options.baseline:
        check('clan access', '''()=>{
          const panel=document.querySelector('.rl-clan .sk-panel__body');
          const tabs=panel.querySelector('.sk-tabs');
          return (tabs.getBoundingClientRect().top < innerHeight && panel.scrollWidth<=panel.clientWidth+1) || [tabs.getBoundingClientRect().top,panel.scrollWidth,panel.clientWidth]
        }''')
        p.evaluate('''()=>__sancak.g.player.ledger=Array.from({length:30},(_,i)=>({day:i,income:20+i,wages:14,gold:500+i}))''')
        p.locator('.rl-clan .sk-tab').nth(2).click()
        p.locator('.rl-chart__day').press('Home')
        check('treasury start', "document.querySelector('.rl-chart__read .gold').textContent.includes('500')")
        p.keyboard.press('End')
        check('treasury end', "document.querySelector('.rl-chart__read .gold').textContent.includes('529')")
        check('ledger labels', "!/null|undefined|NaN/.test(document.querySelector('.rl-chart__read').textContent)")
        if lang == 'en':
            check('ledger translated', "document.querySelector('.rl-chart__read').textContent.includes('Income ')")
        capture('treasury')
        p.locator('.rl-clan .sk-tab').nth(2).press('Home')
    check('member link', "!!document.querySelector('.rl-mem button.rl-mem__n')")
    if not options.baseline:
        p.evaluate("""()=>{
          reader.closeAllPanels();
          const a=reader.panel('QA');
          const b=reader.el('button', {tip:'Detail', 'aria-describedby':'existing'},'Next');
          a.body.append(b);
        }""")
        p.wait_for_timeout(220)
        p.keyboard.press('Tab')
        p.keyboard.press('Tab')
        check('focus tip', "document.activeElement.getAttribute('aria-describedby')==='existing sk-explanation'")
        p.keyboard.press('Escape')
        check('escape tip', "reader.anyPanel() && document.activeElement.getAttribute('aria-describedby')==='existing'")
        p.keyboard.press('Escape')
        check('escape panel', "!reader.anyPanel()")
        p.evaluate("""()=>{
          document.querySelectorAll('.sk-toast').forEach(t=>t.remove());
          window.count=0;
          reader.toast('QA','good',()=>window.count++,{big:true});
          const side=document.querySelector('.sk-toast');
          side.focus();side.click();document.querySelector('.sk-announce').click()
        }""")
        check('single activation', 'count===1')
    errors.extend(p.evaluate("window.__errors || []"))
    print(tag, errors or "ok", flush=True)
    p.close()
    return errors


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--baseline',action='store_true')
    parser.add_argument('--legacy')
    options=parser.parse_args()
    ThreadingHTTPServer.request_queue_size=128
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Files,directory=str(ROOT))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(headless=True,args=['--enable-gpu'])
        try:
            errors=[]
            for lang,w,h in [('en',1920,1080),('tr',1024,768),('en',390,844),('tr',360,640)]:
                errors+=journey(browser,f'http://127.0.0.1:{server.server_port}/',lang,w,h,options)
            if errors and not options.baseline:
                raise AssertionError(errors)
        except Exception:
            capture_failure(browser)
            raise
        finally:
            browser.close()
            server.shutdown()
