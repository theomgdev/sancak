"""First campaign, legacy slot migration and map controls in disposable Chromium contexts."""
from stages import Files, ROOT, Thread, ThreadingHTTPServer, partial, prepare_journey, sync_playwright

ART = ROOT / "test-results" / "ux-welcome"
READY = "window.__sancak?.map && __sancak.g?.player && localStorage.getItem('sancak.campaigns')"
ENTRY = "JSON.parse(localStorage.getItem('sancak.campaigns'))[0]"
CURRENT = ".skc-pane:not(.leave) "


def creator(page, url, lang):
    page.goto(url + "?dev=1")
    page.locator(".sk-title__menu button").last.click()
    about = page.locator(".sk-about").inner_text()
    assert all(k in about for k in ("I:", "F:", "Esc:"))
    page.keyboard.press("Escape")

    def start():
        page.locator(".sk-title__menu button").first.click()
        page.locator(".sk-choice:not(.closing) button.primary").click()
        page.wait_for_selector(".sk-creator.on")
        page.evaluate("document.fonts.ready")

    start()
    page.click(".skc-back")
    assert page.evaluate("document.querySelector('.sk-creator').inert")
    page.keyboard.press("Tab")
    assert page.evaluate("!!document.activeElement.closest('.skc-exit')")
    page.click(".sk-choice:not(.closing) button.primary")
    assert page.evaluate("document.activeElement.matches('.skc-back')")
    page.click(".skc-back")
    page.click(".sk-choice:not(.closing) button.danger")
    page.wait_for_selector(".sk-title")
    assert not page.evaluate("localStorage.getItem('sancak.campaigns')")
    start()
    page.locator(".skc-ccard").nth(1).focus()
    page.keyboard.press("Enter")
    assert page.evaluate("document.activeElement.matches('.skc-ccard.on')")
    page.wait_for_timeout(180)
    page.evaluate("window.still=document.querySelector('.skc-bg').toDataURL()")
    page.mouse.move(15, 15)
    page.wait_for_timeout(250)
    assert page.evaluate("still===document.querySelector('.skc-bg').toDataURL()")
    page.locator(".skc-ccard").first.click()
    page.keyboard.press("Enter")
    assert page.evaluate("document.querySelector('.skc-pane.leave')?.inert")
    page.click(".skc-next")
    page.wait_for_selector(CURRENT + ".skc-bgcard:nth-child(2)")
    # Browser accelerators and held keys cannot make background choices.
    page.evaluate("""() => {
      for (const extra of [{repeat:true}, {ctrlKey:true}, {altKey:true}])
        window.dispatchEvent(new KeyboardEvent('keydown',{key:'2', ...extra}));
    }""")
    assert page.is_disabled(".skc-next")
    # Go back before the delayed advance. Its old timer must not move us again.
    page.evaluate("""() => {
      document.querySelector('.skc-pane:not(.leave) .skc-bgcard').click();
      document.querySelector('.skc-next').click();
      document.querySelector('.skc-back').click();
    }""")
    page.wait_for_timeout(450)
    assert page.locator(".skc-thread__node.on .skc-thread__num").inner_text() == "II"
    page.click(".skc-next")
    page.locator(CURRENT + ".skc-bgcard").last.click()
    page.wait_for_selector(CURRENT + ".skc-thread__node.on:nth-child(4)")
    assert page.locator(".skc-pane:not(.leave)").evaluate("e=>e.scrollTop") == 0
    homeless = page.locator(CURRENT + ".skc-bgcard").filter(has_text="Homeless" if lang == "en" else "Evsiz")
    assert "−5 " in homeless.inner_text() and "−3 " in homeless.inner_text()
    homeless.click()
    page.wait_for_selector(CURRENT + ".skc-thread__node.on:nth-child(5)")
    page.locator(CURRENT + ".skc-bgcard").first.click()
    page.click(".skc-next")
    page.locator(".skc-groups button:nth-child(2)").focus()
    page.keyboard.press("Enter")
    assert page.evaluate("document.activeElement.matches('.skc-groups button.on')")
    page.locator(".skc-facetools button").first.click()
    page.keyboard.press("Enter")
    assert page.locator(CURRENT + ".skc-pane-arms").count() == 1
    icons = page.locator(".skc-divs button,.skc-trow button,.skc-charges button")
    assert icons.evaluate_all("a=>a.length>20 && a.every(b=>b.ariaLabel && b.ariaPressed)")
    page.locator(".skc-charges button").nth(2).focus()
    page.keyboard.press("Enter")
    assert page.evaluate("document.activeElement.matches('.skc-charges button.on')")
    page.evaluate("""() => {
      document.querySelector('.skc-next').click();
      document.querySelectorAll('.skc-input')[1].focus();
    }""")
    page.wait_for_timeout(450)
    name, clan = page.locator(".skc-input").all()
    assert page.locator('.skc-field__row button[aria-label]').count() == 2
    assert clan.evaluate("e=>e===document.activeElement")
    for field, valid in [(clan, "Iğdır İncileri"), (name, "İnci Işık")]:
        field.fill(" <> ")
        assert page.is_disabled(".skc-next") and field.get_attribute("aria-invalid") == "true"
        field.fill('<'+valid+'>')
        assert page.is_disabled('.skc-next') and page.locator('.skc-warning').inner_text()
        field.fill(valid)
    assert page.is_enabled(".skc-next")
    totals = page.locator(".skc-sumright .skc-chips").inner_text()
    assert "× 3" in totals and " 2" in totals and " 0" in totals
    page.click(".skc-next")
    page.wait_for_function(READY)
    page.locator(".sk-choice__opts button").last.click()
    assert page.evaluate("""() => {
      const g=__sancak.g, pl=g.player;
      return g.heroes[pl.heroId].name==='İnci Işık' && pl.inventory.goods.grain===3 &&
        !pl.inventory.goods.meat && g.parties[pl.partyId].troops.reduce((n,t)=>n+t.count,0)===2;
    }""")


def controls(page, url, lang):
    press = page.keyboard.press
    page.goto(url + "?dev=1&quick=1&seed=89")
    page.wait_for_function(READY)
    page.evaluate("document.fonts.ready")
    page.locator(".sk-speed[data-s='3']").focus()
    press("Space")
    assert page.evaluate("!__sancak.paused && __sancak.speed===3 && document.activeElement.matches('.sk-speed')")
    page.click(".sk-speed[data-s='8']")
    page.click(".sk-speed[data-s='0']")
    press("Space")
    assert page.evaluate("!__sancak.paused && __sancak.speed===8")
    page.keyboard.down("t")
    page.keyboard.down("t")
    page.keyboard.up("t")
    assert page.evaluate("__sancak.g.player.waiting")
    page.evaluate("""() => {
      const c=__sancak; c.setSpeed(0); c.g.player.campSince=c.g.day*24+c.g.hour-5; c.refresh();
    }""")
    stop = page.locator(".sk-hud__clock button[aria-pressed=true]:not(.sk-speed)")
    assert stop.inner_text() == ("Stop" if lang == "en" else "Bitir") and "(T)" in stop.get_attribute("title")
    stop.click()
    press("f")
    page.evaluate("""() => {
      const c=__sancak, p=c.g.parties[c.g.player.partyId];
      window.target={x:p.x+28,y:p.y+9};
      c.focusMap(target.x,target.y);
      c.sim.setDestination(p,target.x,target.y,{type:'point'});
    }""")
    page.wait_for_function("""() => {
      const pt=__sancak.map.getCameraTarget();
      return Math.hypot(pt.x-target.x,pt.y-target.y)<1 && !__sancak.map.followId;
    }""")
    atlas = page.evaluate("!!__sancak.map.isAtlas")
    if not atlas:
        for to_atlas in [True, False]:
            press("m")
            assert page.evaluate("!!__sancak.map.isAtlas") == to_atlas
            assert page.evaluate("""() => {
              const m=__sancak.map;
              return !m.followId && __sancak.paused && !!(m.isAtlas ? m._path?.length : m.path.end);
            }""")
    for key in ["ı", "İ"]:
        page.evaluate("k=>window.dispatchEvent(new KeyboardEvent('keydown',{key:k}))", key)
        page.wait_for_selector(".sk-panel.skinv")
        press("Escape")
        page.wait_for_selector(".sk-panel.skinv", state="detached")

    def save():
        at = page.evaluate(ENTRY + ".at")
        press("F5")
        page.wait_for_function("prev=>" + ENTRY + ".at>prev", arg=at)

    press("h")
    save()
    assert page.evaluate("__sancak.scenic")
    press("Escape")
    press("Escape")
    if lang == "en":
        assert atlas and not page.locator(".sk-panel button").filter(has_text="(M)").count()
        assert not page.locator(".sk-volume").count()
    else:
        page.locator(".sk-volume input").first.focus()
        press("t")
        assert not page.evaluate("__sancak.g.player.waiting")
        save()
    press("Escape")

    # Recreate the previous single-slot layout in this disposable context.
    page.evaluate("""async () => {
      const {serialize}=await import('./src/sim/save.js');
      const g=__sancak.g, entry=JSON.parse(localStorage.getItem('sancak.campaigns'))[0];
      const data=JSON.parse(serialize(g));
      delete data.player.campaignId;
      delete data.player.difficulty;
      localStorage.setItem('sancak.save.slot1',JSON.stringify(data));
      localStorage.setItem('sancak.save.meta',JSON.stringify({name:entry.name,day:0,at:entry.at-86400000}));
    }""")
    page.goto(url+"?dev=1")
    page.locator(".sk-title__menu button").nth(2).click()
    page.wait_for_selector(".sk-camp:nth-child(2)")
    stamps = page.locator(".sk-camp__who small").all_inner_texts()
    assert stamps[0] != stamps[-1]
    assert ("Campaign start" if lang=="en" else "Sefer başlangıcı") in page.locator(".sk-camp").last.inner_text()
    remove = page.locator(".sk-camp button.danger").last
    assert remove.inner_text() == ("Delete" if lang=="en" else "Sil")
    remove.click()
    assert stamps[-1] in page.locator(".sk-choice").inner_text()
    press("Escape")
    page.locator(".sk-camp button.primary").last.click()
    page.wait_for_function(READY)
    assert page.evaluate("!!__sancak.g.parties[__sancak.g.player.partyId].path?.length")
    save()
    # A newer checkpoint in a second tab causes a conflict in this one.
    other = page.context.new_page()
    other.goto(url+"?dev=1")
    other.locator(".sk-title__menu button").first.click()
    other.wait_for_function(READY)
    assert other.evaluate("__sancak.save()")
    other.close()
    assert not page.evaluate("() => { __sancak.setSpeed(3); return __sancak.save(); }")
    assert page.evaluate("__sancak.paused && document.querySelector('.sk-speed.on').dataset.s==='0'")
    return "atlas" if atlas else "3D + atlas"


def blocked(page, url):
    page.goto(url+"?dev=1")
    page.wait_for_selector(".sk-title")
    page.evaluate("""() => {
      const write=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v) {
        if (k==='sancak.lang') throw Error('storage blocked');
        return write.call(this,k,v);
      };
    }""")
    page.locator(".sk-title select").select_option("en")
    assert page.locator(".sk-title select").input_value()=="tr"
    page.add_init_script("""{
      const read=Storage.prototype.getItem;
      Storage.prototype.getItem=function(k) {
        if (k==='sancak.mapMode'||k==='sancak.shadows') throw Error('storage blocked');
        return read.call(this,k);
      };
    }""")
    page.goto(url+"?dev=1&quick=1&seed=89")
    page.wait_for_function(READY)
    assert page.is_visible(".sk-hud__clock")


def verify(browser, url):
    ART.mkdir(parents=True, exist_ok=True)
    for lang, w, h in [("tr",1920,1080), ("en",390,844)]:
        page=browser.new_context(viewport={"width":w,"height":h},reduced_motion="reduce").new_page()
        errors=[]
        prepare_journey(page,lang,errors,"welcome")
        page.set_default_timeout(12000)
        try:
            if lang=="en":
                page.add_init_script("""{
                  window.AudioContext=window.webkitAudioContext=undefined;
                  const context=HTMLCanvasElement.prototype.getContext;
                  HTMLCanvasElement.prototype.getContext=function(type,...args) {
                    return type.startsWith('webgl') ? null : context.call(this,type,...args);
                  };
                }""")
            creator(page,url,lang)
            page.set_viewport_size({"width":1024,"height":768})
            renderer=controls(page,url,lang)
            if lang=="tr":
                blocked(page,url)
            assert not errors,errors
            print(lang,renderer,"creator, HUD and migrated save OK",flush=True)
        except Exception:
            page.screenshot(path=ART/f"error-{lang}.png")
            raise
        finally:
            page.context.close()


if __name__ == "__main__":
    ThreadingHTTPServer.request_queue_size = 128
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Files,directory=str(ROOT))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(args=["--enable-gpu"])
        try:
            verify(browser, f"http://127.0.0.1:{server.server_port}/")
        finally:
            browser.close()
            server.shutdown()
