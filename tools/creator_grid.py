"""Story-card layouts and native selections. Run python tools/creator_grid.py [chromium firefox webkit]."""
import sys
from stages import Files, ROOT, Thread, ThreadingHTTPServer, partial, prepare_journey, sync_playwright

ART = ROOT / "test-results" / "creator-grid"
SIZES = [(3440, 1440), (1920, 1080), (1024, 768), (844, 390), (390, 844)]
STAGES = [("childhood", 10, 5), ("youth", 10, 5), ("adulthood", 12, 6), ("calling", 9, 3)]

# offsetTop ignores the intentional hover lift. Measure h4 relative to its own
# card, so a button centring its short content vertically still fails.
MEASURE = """async pane => {
  await document.fonts.ready;
  const opts = pane.querySelector('.skc-bgopts, .skc-cultures');
  await Promise.allSettled(opts.getAnimations().map(a => a.finished));
  const rows = [];
  for (const b of opts.children) {
    const title = b.querySelector('h4, .skc-ccard__name'), story = b.querySelector('p, .skc-ccard__tag');
    const effects = b.querySelector('.skc-bgcard__effects') || title;
    const clipped = [b, title, story].some(el => el.scrollWidth > el.clientWidth+1 ||
      el.scrollHeight > el.clientHeight+1 || !el.textContent.trim() || !el.clientHeight);
    if (!rows.length || rows.at(-1)[0].top !== b.offsetTop) rows.push([]);
    rows.at(-1).push({top:b.offsetTop, height:b.offsetHeight, left:b.offsetLeft, right:b.offsetLeft+b.offsetWidth,
      effects:effects.getBoundingClientRect().top - b.getBoundingClientRect().top,
      title:title.getBoundingClientRect().top - b.getBoundingClientRect().top, clipped});
  }
  return {rows, scroll:pane.scrollTop, overflow:pane.scrollWidth-pane.clientWidth};
}"""

WATCH = """b => {
  const pane = b.closest('.skc-pane');
  const state = () => [pane.scrollTop, b.offsetLeft, b.offsetTop, b.offsetWidth, b.offsetHeight];
  window.gridCheck = null;
  b.addEventListener('pointerdown', () => {
    const start = state();
    b.addEventListener('click', () => {
      window.gridCheck = {start, end:state(), chosen:b.isConnected &&
        b.matches('.on[aria-pressed=true]') && getComputedStyle(b).opacity === '1' &&
        pane.querySelectorAll('.skc-bgcard.on').length === 1 &&
        pane.querySelector('.skc-thread__node.on .skc-thread__pick').textContent === b.querySelector('h4').textContent};
    }, {once:true});
  }, {once:true});
}"""


def check_layout(data, total, columns):
    rows = data["rows"]
    sizes = [len(row) for row in rows]
    assert sum(sizes) == total and max(sizes) <= (7 if total == 7 else 6), sizes
    assert max(sizes) - min(sizes) <= 1, ("unbalanced rows", sizes)
    if columns:
        assert sizes == [columns] * (total // columns), sizes
        if total == 12:
            heights = [c["height"] for row in rows for c in row]
            assert max(heights) - min(heights) <= 2, ("uneven ranks", heights)
    assert data["scroll"] == 0 and data["overflow"] <= 1, (data["scroll"], data["overflow"])
    centre = rows[0][0]["left"] + rows[0][-1]["right"]
    for row in rows:
        assert abs(row[0]["left"] + row[-1]["right"] - centre) <= 3, ("off-centre", row)
        assert max(c["title"] for c in row) - min(c["title"] for c in row) <= 1, ("titles", row)
        assert max(c["effects"] for c in row) - min(c["effects"] for c in row) <= 1, ("effects", row)
        assert not any(c["clipped"] for c in row), ("clipping", row)
        assert all(a["right"] <= b["left"] for a, b in zip(row, row[1:])), ("overlap", row)


def journey(page, url, tag, width):
    press = "tap" if width < 1024 else "click"
    page.goto(url + "?dev=1&seed=89")
    getattr(page.locator(".sk-title__menu button").first, press)()
    getattr(page.locator(".sk-choice:not(.closing) button.primary"), press)()
    page.wait_for_selector(".sk-creator.on")
    culture = page.locator('.skc-pane:not(.leave):has(.skc-cultures)')
    check_layout(culture.evaluate(MEASURE), 7, 7 if width == 3440 else None)
    getattr(page.locator(".skc-ccard").nth(1), press)()
    for _ in range(2):
        getattr(page.locator(".skc-next"), press)()
    results = []
    for index, (name, total, columns) in enumerate(STAGES, 1):
        if press == "click":
            page.mouse.move(1, 1)  # Keep hovering stat tooltips out of the next stage.
        pane = page.locator(f'.skc-pane:not(.leave)[data-step="1:{index}"]')
        data = pane.evaluate(MEASURE)
        sizes = "+".join(str(len(row)) for row in data["rows"])
        results.append(f"{name} {sizes}")
        if name == "adulthood":
            page.screenshot(path=ART / f"{tag}-{name}.jpg", quality=90)
        check_layout(data, total, columns if width == 3440 else None)
        card = pane.locator(".skc-bgcard").last
        card.scroll_into_view_if_needed()
        card.evaluate(WATCH)
        getattr(card, press)()
        check = page.evaluate("window.gridCheck")
        assert check and check["chosen"] and check["start"] == check["end"], (name, check)
        if name == "calling":
            # Last step has no advance timer. Make two fast, genuine revisions.
            page.keyboard.press("1")
            page.keyboard.press("2")
            assert pane.locator(".skc-bgcard.on").count() == 1
            assert pane.locator(".skc-bgcard").nth(1).get_attribute("aria-pressed") == "true"
    print(tag, ", ".join(results), flush=True)


def run(browser, url):
    ART.mkdir(exist_ok=True, parents=True)
    engine = browser.browser_type.name
    for w, h in SIZES:
        for lang in ("tr", "en"):
            tag = f"{engine}-{lang}-{w}x{h}"
            page = browser.new_page(viewport={"width": w, "height": h}, has_touch=w < 1024,
                                    is_mobile=w < 1024 and engine != "firefox",
                                    reduced_motion="reduce" if lang == "tr" else "no-preference")
            errors = []
            prepare_journey(page, lang, errors, tag)
            try:
                journey(page, url, tag, w)
                assert not errors, errors
            except Exception:
                page.screenshot(path=ART / f"{tag}-failure.png")
                print(tag, "failed", flush=True)
                raise
            finally:
                page.context.close()


if __name__ == "__main__":
    ThreadingHTTPServer.request_queue_size = 128
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Files, directory=str(ROOT))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            for engine in sys.argv[1:] or ["chromium"]:
                browser = getattr(pw, engine).launch()
                try:
                    run(browser, f"http://127.0.0.1:{server.server_port}/")
                finally:
                    browser.close()
        finally:
            server.shutdown()
