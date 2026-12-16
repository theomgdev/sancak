"""Check narrow party controls, touch inspection and keyboard transactions in isolated Chromium."""
import argparse
import re
from stages import ROOT, SEED, Files, Thread, ThreadingHTTPServer, partial, prepare_journey, sync_playwright


def check(browser, url, lang, legacy):
    folder = ROOT / "test-results" / "ux-market"
    folder.mkdir(exist_ok=True, parents=True)
    tag = lang + ("-legacy" if legacy else "-fresh")
    page = browser.new_page(viewport={"width": 1024, "height": 768}, has_touch=True,
                            locale="en-US", reduced_motion="reduce")
    errors = []
    prepare_journey(page, lang, errors, tag)
    page.goto(url + f"?quick=1&dev=1&seed={SEED}", wait_until="domcontentloaded")
    page.wait_for_function("window.__sancak?.g?.player && __sancak.map")
    page.evaluate("""async save => {
        const {deserialize, serialize} = await import('./src/sim/save.js');
        const {Sim} = await import('./src/sim/sim.js');
        const {playerParty, playerHero} = await import('./src/sim/player.js');
        const ui = await import('./src/ui/ui.js');
        const views = Object.assign({}, ...await Promise.all(
            ['party','trade','inventory','character','smithy'].map(x => import('./src/ui/'+x+'.js'))));
        const g = deserialize(save || serialize(__sancak.g));
        const ctx = {g, sim:new Sim(g), refresh(){}};
        const town = Object.values(g.settlements).find(t=>t.kind==='town');
        g.player.gold = 50000;
        g.player.inventory.goods.grain = 4;
        const p = playerParty(g);
        const {TROOPS} = await import('./src/data/troops.js');
        const recruit = Object.values(TROOPS).find(t=>t.upgrades.length);
        p.troops = [{id:recruit.id,count:8,wounded:1,xp:recruit.xpToUpgrade}];
        p.prisoners = [{id:recruit.id,count:2}];
        const id = g.uid('h');
        g.heroes[id] = {...structuredClone(playerHero(g)), id, isPlayer:false,
            companionOf:g.player.clan, name:'İlhan Işıklı', party:p.id};
        g.player.companions.push(id);
        window.purse = () => g.player.gold;
        window.openSheet = (name, tab) => {
            ui.closeAllPanels();
            const panel = views['open'+name](ctx, ['Trade','Recruit','Smithy'].includes(name) ? town : null);
            if (tab != null) panel.body.querySelectorAll('.sk-tab')[tab].click();
        };
    }""", legacy)
    page.evaluate("document.fonts.ready.then(()=>true)")
    page.set_default_timeout(7000)

    def show(name, tab=None):
        page.evaluate("([name,tab])=>openSheet(name,tab)", [name, tab])
        page.wait_for_timeout(230)

    for w, h in [(1024, 768), (390, 844), (360, 740), (844, 390)]:
        page.set_viewport_size({"width": w, "height": h})
        for name in ["Party", "Recruit"]:
            show(name)
            page.screenshot(path=folder / f"{tag}-{w}-{name}.jpg", quality=90)
            issues = page.evaluate("""() => Array.from(document.querySelectorAll(
                '.sk-panel__body,.pt-grid,.pt-side,.pt-troops,.pt-row,.rc-grid,.rc-card'))
                .filter(n=>n.scrollWidth>n.clientWidth+2 || n.clientWidth<200)
                .map(n=>[n.className,n.clientWidth,n.scrollWidth])""")
            assert not issues, (tag, w, name, issues)
            if name == "Party":
                # A little extra letter spacing also exercises wider fallback fonts.
                stress = page.add_style_tag(content=".pt-role__n,.pt-role__s{letter-spacing:.13em}")
                try:
                    issues = page.evaluate("""() => Array.from(document.querySelectorAll(
                        '.pt-side,.pt-roles,.pt-role,.pt-role__n,.pt-role__s,.pt-row.pris .pt-row__name b'))
                        .filter(n=>n.scrollWidth>n.clientWidth+2)
                        .map(n=>[n.className,n.clientWidth,n.scrollWidth])""")
                    if issues:
                        page.screenshot(path=folder / f"{tag}-{w}-wide-type.jpg", quality=90)
                    assert not issues, (tag,w,'wide type',issues)
                finally:
                    stress.evaluate('e=>e.remove()')
                for selector in ['.pt-up', '.pt-sel', '.pt-row.pris button']:
                    button = page.locator(selector).first
                    if button.count():
                        button.tap(trial=True)

    page.set_viewport_size({"width": 390, "height": 844})
    show("Trade", 2)
    gold = page.evaluate("purse()")
    page.locator(".theirs .tr-inspect").first.tap()
    page.wait_for_selector(".sk-choice .tr-itip")
    assert page.evaluate("purse()") == gold
    page.keyboard.press("Escape")
    price = page.locator(".theirs button.tr-price").first
    cost = int(re.sub(r"[^0-9]", "", price.inner_text()))
    price.press("Enter")
    assert page.evaluate("purse()") == gold - cost
    show("Trade", 0)
    page.locator(".tr-search").fill("TAHIL")
    assert page.locator('.mine [data-gid="grain"]').count()
    for name, tab, key in [("Inventory", None, "Enter"), ("Character", 2, "Space")]:
        show(name, tab)
        page.locator("button.skch-slot__lab").last.press(key)
        assert page.locator('.skch-slot.on button[aria-pressed="true"]:focus').count()
    show("Smithy", 3)
    page.locator("button.sk-sm__mat").last.press("Enter")
    assert page.locator("button.sk-sm__mat").last.get_attribute("aria-pressed") == "true"
    page.locator(".sk-sm__name").fill("I" * 42)
    assert len(page.locator(".sk-sm__name").input_value()) == 32
    assert not errors, errors
    print(tag, "ok", flush=True)
    page.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--legacy", help="Additional serialized campaign fixture")
    args = parser.parse_args()
    ThreadingHTTPServer.request_queue_size = 128
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Files, directory=str(ROOT))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(args=["--enable-gpu"])
        try:
            for lang in ["tr", "en"]:
                url = f"http://127.0.0.1:{server.server_port}/"
                check(browser, url, lang, None)
                if args.legacy:
                    check(browser, url, lang, (ROOT / args.legacy).read_text(encoding="utf8"))
        finally:
            browser.close()
            server.shutdown()
