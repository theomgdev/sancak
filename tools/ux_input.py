"""Playwright touch and creator regression. Optional arguments: chromium firefox webkit."""
import sys
from stages import Files, ROOT, Thread, ThreadingHTTPServer, partial, prepare_journey, sync_playwright

ART = ROOT / "test-results" / "ux-input"
OPTIONS = ".sk-choice:not(.closing) .sk-choice__opts button"


def turkish_type(page, tag):
    # Compare actual painted text within the same engine, not cross-platform bitmaps.
    page.evaluate("""async () => {
      const b = document.createElement('button');
      b.className = 'sk-btn';
      b.id = 'test-glyphs';
      b.style.cssText = 'position:fixed;inset:0 auto auto 0;z-index:9999;background:#19140f;width:540px;height:80px;' +
        'font-size:32px;clip-path:none;transition:none;pointer-events:none';
      b.textContent = 'İleri · Iğdır · Geçiş · Şair';
      document.body.appendChild(b);
      void b.offsetWidth;
      await document.fonts.ready;
    }""")
    sample = page.locator('#test-glyphs')
    words = sample.screenshot(path=ART / f"{tag}-letters.png")
    if page.evaluate("CSS.supports('-webkit-hyphens:auto')"):
        sample.evaluate("b => b.style.fontSynthesisSmallCaps = 'none'")
        assert sample.screenshot() == words, "WebKit used synthetic glyphs across Latin subsets"
        sample.evaluate("b => b.style.removeProperty('font-synthesis-small-caps')")
    for dotted, plain in [('İ', 'I'), ('i', 'ı')]:
        sample.evaluate("(b, text) => b.textContent = text", dotted)
        ink = sample.screenshot()
        sample.evaluate("(b, text) => b.textContent = text", plain)
        assert sample.screenshot() != ink, f"{dotted} indistinguishable from {plain}"
    sample.evaluate("b => b.remove()")


def story(page, url, tag):
    page.goto(url + "?dev=1&seed=89")
    page.locator(".sk-title__menu button").first.tap()
    page.locator(".sk-choice:not(.closing) button.primary").tap()
    page.wait_for_selector(".sk-creator.on")
    page.evaluate("document.fonts.ready")
    if page.evaluate("document.documentElement.lang === 'tr'"):
        turkish_type(page, tag)
    page.locator(".skc-ccard").nth(1).focus()
    page.keyboard.press("Enter")
    assert page.evaluate("document.activeElement.matches('.skc-ccard.on[aria-pressed=true]')")
    for _ in range(2):
        page.tap(".skc-next")
    card = page.locator(".skc-pane:not(.leave) .skc-bgcard").last
    card.scroll_into_view_if_needed()
    # Sample the actual click turn, before even the first paint or auto-advance.
    card.evaluate("""b => {
      const pane = b.closest('.skc-pane');
      b.addEventListener('pointerdown', () => window.offset = pane.scrollTop);
      b.addEventListener('click', () => {
        window.selection = b.isConnected && b.matches('.on[aria-pressed=true]') &&
          getComputedStyle(b).opacity === '1' && pane.scrollTop === offset &&
          getComputedStyle(pane.querySelector('.skc-tally__skill')).opacity === '1' &&
          pane.querySelector('.skc-thread__node.on .skc-thread__pick').textContent === b.querySelector('h4').textContent;
      });
    }""")
    card.tap()
    assert page.evaluate("window.selection"), "selection disappeared or jumped before the next stage"
    page.wait_for_selector(".skc-thread__node.on:nth-child(3)")
    assert page.evaluate("document.querySelector('.skc-pane:not(.leave)').scrollTop === 0")
    page.tap(".skc-back")
    # Quickly revising an answer should leave just one timer. The tenth card
    # has the same 0 shortcut as the tenth button in a choice dialog.
    page.evaluate("""() => {
      for (const key of ['1','0']) window.dispatchEvent(new KeyboardEvent('keydown',{key}));
      window.tenth = document.querySelector('.skc-bgcard:nth-child(10)').matches('.on');
    }""")
    assert page.evaluate("window.tenth")
    page.wait_for_selector(".skc-thread__node.on:nth-child(3)")
    page.locator(".skc-bgcard").first.focus()
    page.keyboard.press("Enter")
    page.wait_for_selector(".skc-thread__node.on:nth-child(4)")
    assert page.evaluate("document.activeElement.matches('.skc-stagetitle')")
    page.keyboard.press("Tab")
    assert page.evaluate("document.activeElement.matches('.skc-bgcard')")
    assert page.evaluate("""() => {
      const b = document.activeElement, r = b.getBoundingClientRect();
      const pane = b.closest('.skc-pane').getBoundingClientRect();
      return r.height > pane.height || (r.top >= pane.top - 1 && r.bottom <= pane.bottom + 1);
    }"""), "focused card bonuses hidden by the footer"
    page.screenshot(path=ART / f"{tag}-story.png")


def map_controls(page, url):
    page.goto(url + "?dev=1&quick=1&seed=89")
    page.wait_for_function("window.__sancak?.map && __sancak.g?.player")
    page.evaluate("""async () => {
      await document.fonts.ready;
      const {choice} = await import('./src/ui/ui.js');
      window.presses = [];
      window.mapClicks = 0;
      window.inspections = 0;
      document.addEventListener('click', e => presses.push(e.target.className), true);
      const map = __sancak.map;
      map.canvas.classList.add('test-map');
      map.onClick = () => { mapClicks++; choice('Sancak', '', [{label:'A'},{label:'B'}]); };
      map.onRightClick = () => inspections++;
    }""")
    x, y = page.viewport_size['width'] // 2, page.viewport_size['height'] // 2
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + 20, y)
    page.mouse.move(x, y)
    page.mouse.up()
    page.mouse.click(x, y, button="right")
    assert page.evaluate("[mapClicks,inspections]") == [0, 1]
    page.touchscreen.tap(x, y)
    page.wait_for_selector(OPTIONS)
    assert page.evaluate("mapClicks === 1 && presses.at(-1).includes('test-map')")
    page.touchscreen.tap(3, 3)
    page.wait_for_selector(".sk-choice", state="detached")
    assert page.evaluate("presses.at(-1).includes('sk-panel')"), "backdrop tap went through"
    return page.evaluate("__sancak.map.isAtlas ? 'atlas' : '3D'")


def market(page, tag, x, y):
    page.evaluate("""async () => {
      const c = __sancak, {openSettlement} = await import('./src/ui/settlement.js');
      c.g.hour = 14;
      openSettlement(c, Object.values(c.g.settlements).find(s => s.kind === 'town'));
    }""")
    page.wait_for_selector(".sk-int__canvas")
    # Seed 89. In Chromium portrait this merchant overlaps the first quest
    # button. Account for other engines' font metrics and canvas cropping by
    # checking the game's hover target before delivering actual touch input.
    point = page.wait_for_function("""([x,y]) => {
      const c = document.querySelector('.sk-int__canvas');
      for (const offset of [0,-24,24,-48,48,-72,72,-96,96,-120,120]) {
        const px = x + offset;
        if (document.elementFromPoint(px,y) !== c) continue;
        c.dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',clientX:px,clientY:y}));
        if (document.querySelector('.is-active[data-sel="person:n:n4"]')) {
          c.dispatchEvent(new PointerEvent('pointerleave',{pointerType:'mouse'}));
          return [px,y];
        }
      }
    }""", arg=[x, y])
    x, y = point.json_value()
    page.touchscreen.tap(x, y)
    page.wait_for_selector(".sk-int__card:not([hidden])")
    assert page.locator(OPTIONS).count() == 0
    page.touchscreen.tap(x, y)
    options = page.locator(OPTIONS)
    options.first.wait_for()
    assert page.evaluate("presses.at(-1).includes('sk-int__canvas')"), "same finger pressed a new option"
    assert options.count() >= 4
    page.locator(".sk-choice:not(.closing)").evaluate("p => Promise.allSettled(p.getAnimations().map(a=>a.finished))")
    page.screenshot(path=ART / f"{tag}-talk.png")
    options.first.tap()
    page.wait_for_function("sel => document.querySelectorAll(sel).length === 2", arg=OPTIONS)
    page.keyboard.press("Escape")


def run(browser, url):
    ART.mkdir(parents=True, exist_ok=True)
    engine = browser.browser_type.name
    for lang, w, h, x, y in [("en", 390, 844, 252, 538), ("tr", 844, 390, 406, 222)]:
        tag = f"{engine}-{lang}-{w}x{h}"
        page = browser.new_page(viewport={"width": w, "height": h}, has_touch=True, is_mobile=engine != "firefox",
                                reduced_motion="reduce" if lang == "tr" else "no-preference")
        errors = []
        prepare_journey(page, lang, errors, tag)
        if lang == "en":
            page.add_init_script("localStorage.setItem('sancak.mapMode','atlas')")
        try:
            story(page, url, tag)
            renderer = map_controls(page, url)
            market(page, tag, x, y)
            assert not errors, errors
            print(tag, renderer, "story, map gestures, dialog and quest OK", flush=True)
        except Exception:
            page.screenshot(path=ART / f"{tag}-failure.png")
            raise
        finally:
            page.context.close()


if __name__ == "__main__":
    ThreadingHTTPServer.request_queue_size = 128
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Files, directory=str(ROOT))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            for engine in sys.argv[1:] or ["chromium"]:
                browser = getattr(pw, engine).launch(args=["--enable-gpu"] if engine == "chromium" else [])
                try:
                    run(browser, f"http://127.0.0.1:{server.server_port}/")
                finally:
                    browser.close()
        finally:
            server.shutdown()
