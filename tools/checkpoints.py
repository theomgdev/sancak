"""Real IndexedDB and localStorage recovery checks in disposable Chromium profiles."""
from stages import Files, ROOT, Thread, ThreadingHTTPServer, partial, sync_playwright


def exercise(browser, url, lang, fallback):
    page = browser.new_page(viewport={"width": 1024, "height": 768})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda m: errors.append(m.text[:200]) if m.type == "error" else None)
    page.add_init_script(f"localStorage.setItem('sancak.lang','{lang}')")
    if fallback:
        page.add_init_script("Object.defineProperty(window, 'indexedDB', {value: undefined})")
    page.set_default_timeout(16000)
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
    page.goto(url, wait_until="domcontentloaded")
    page.locator('.sk-title__menu button').nth(2).click()
    page.locator('.sk-camp button.danger').first.click()
    page.locator('.sk-choice button.danger').click()
    page.wait_for_function("JSON.parse(localStorage.getItem('sancak.campaigns')).length===0")
    page.wait_for_function("document.querySelectorAll('.sk-title__menu button').length===2")
    assert not errors, errors
    print(lang, entry['store'], 'checkpoint, resume, town, deletion OK')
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
        finally:
            browser.close()
            server.shutdown()
