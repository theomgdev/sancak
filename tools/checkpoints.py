"""Real IndexedDB and localStorage recovery checks in disposable Chromium profiles."""
from stages import Files, ROOT, Thread, ThreadingHTTPServer, partial, sync_playwright, prepare_journey, capture_failure


def exercise(browser, url, lang, fallback):
    page = browser.new_page(viewport={"width": 1024, "height": 768})
    errors = []
    prepare_journey(page, lang, errors, f"checkpoint-{lang}")
    if fallback:
        page.add_init_script("Object.defineProperty(window, 'indexedDB', {value: undefined})")
    page.goto(url+"?quick=1&dev=1&seed=89", wait_until="domcontentloaded")
    ready = 'window.__sancak?.map && __sancak.g?.player'
    page.wait_for_function(ready)
    page.wait_for_function("localStorage.getItem('sancak.campaigns')")
    entry = page.evaluate("JSON.parse(localStorage.getItem('sancak.campaigns'))[0]")
    assert entry["store"] == ("local" if fallback else "db")
    page.keyboard.press('b')
    page.locator('.df-side [data-key=relic]').click()
    page.locator('.df-page button:enabled').first.click()
    page.locator('.sk-choice button.primary').click()
    # Wait for the durable update, never ask the game to save it manually.
    page.wait_for_function("__sancak.g.player.relic && !!__sancak.g.player.relic.id")
    page.wait_for_function("""at => JSON.parse(localStorage.getItem('sancak.campaigns'))[0].at > at""",
                           arg=entry["at"])
    page.goto(url, wait_until="domcontentloaded")
    page.locator('.sk-title__menu button').first.click()
    page.wait_for_function(ready)
    assert page.evaluate("!!__sancak.g.player.relic"), (entry, page.evaluate("[__sancak.g.player.campaignId, __sancak.g.player.gold]"), errors)
    assert page.evaluate("""async () => {
        const c=__sancak, g=c.g, p=g.parties[g.player.partyId];
        p.inSettlement=Object.keys(g.player.known)[0];
        return c.save();
    }""")
    page.goto(url, wait_until="domcontentloaded")
    page.locator('.sk-title__menu button').first.click()
    page.wait_for_function(ready)
    assert not page.evaluate('__sancak.g.parties[__sancak.g.player.partyId].inSettlement')
    # Resume the camp through the title screen. Complete a one-day project,
    # reload its own checkpoint and lift without leaving an orphaned blockade.
    assert page.evaluate("""() => {
        const c=__sancak, g=c.g, p=g.parties[g.player.partyId];
        const s=Object.values(g.settlements).find(x=>x.kind==='castle' && !x.siege);
        p.x=s.x; p.y=s.y; p.besieging=s.id;
        s.siege={byPlayer:true,by:p.id,start:g.day*24+g.hour,progress:0,wallHp:1,
                 engines:{ladders:0,ram:false,towers:0,trebuchets:0}};
        return c.save();
    }""")
    for expected in (0,4):
        page.goto(url, wait_until="domcontentloaded")
        page.locator('.sk-title__menu button').first.click()
        page.locator('.sk-siege .sk-choice__opts').wait_for(timeout=10000)
        assert page.evaluate("""() => {
            const g=__sancak.g;
            return g.settlements[g.parties[g.player.partyId].besieging].siege.engines.ladders;
        }""")==expected
        at=page.evaluate("JSON.parse(localStorage.getItem('sancak.campaigns'))[0].at")
        if not expected:
            button=page.locator('.sk-siege .sk-choice__opts button').first
            if lang=='en':
                assert 'Build ladders (1 day)' in button.text_content()
            button.click()
        else:
            page.locator('.sk-siege button.danger').click()
        page.wait_for_function("at => JSON.parse(localStorage.getItem('sancak.campaigns'))[0].at > at",
                               arg=at,timeout=15000)
    assert page.evaluate("""() => {
        const g=__sancak.g;
        return !g.parties[g.player.partyId].besieging &&
            !Object.values(g.settlements).some(s=>s.siege?.byPlayer);
    }""")
    page.goto(url, wait_until="domcontentloaded")
    page.locator('.sk-title__menu button').nth(2).click()
    page.locator('.sk-camp button.danger').first.click()
    page.locator('.sk-choice button.danger').click()
    page.wait_for_function("JSON.parse(localStorage.getItem('sancak.campaigns')).length===0")
    page.wait_for_function("document.querySelectorAll('.sk-title__menu button').length===2")
    assert not errors, errors
    print(lang, entry['store'], 'checkpoint, resume, town, siege, deletion OK')
    page.context.close()


if __name__ == '__main__':
    ThreadingHTTPServer.request_queue_size = 128
    handler = partial(Files, directory=str(ROOT))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(headless=True, args=['--enable-gpu'])
        try:
            for lang, fallback in [('tr', False), ('en', True)]:
                exercise(browser, f'http://127.0.0.1:{server.server_port}/', lang, fallback)
        except Exception:
            capture_failure(browser)
            raise
        finally:
            browser.close()
            server.shutdown()
