"""Optional visual smoke test. Run with Python Playwright and its Chromium installed.
Writes local screenshots and frame delivery statistics under ignored test-results/.
The hosted game has no dependency on this tool.
"""

import argparse
import json
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SEED = 556126989


class Files(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}

    def log_message(self, *args):
        pass


def check(browser, lang, width, height, reduced):
    folder = ROOT / "test-results" / f"stages-{lang}-{width}x{height}{'-reduced' if reduced else ''}"
    folder.mkdir(parents=True, exist_ok=True)
    page = browser.new_page(viewport={"width": width, "height": height}, locale=lang,
                            reduced_motion="reduce" if reduced else "no-preference")
    errors, results = [], {}
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text[:500]) if m.type == "error"
            or m.text.startswith("[interior]") else None)
    page.add_init_script(f"localStorage.setItem('sancak.lang', '{lang}')")
    page.set_default_timeout(15000)

    def start():
        page.goto(f"http://127.0.0.1:{server.server_port}/?quick=1&dev=1&seed={SEED}",
                  wait_until="domcontentloaded")
        page.wait_for_function("window.__sancak?.map && window.__sancak?.g.player")
        assert page.evaluate("__sancak.g.seed") == SEED
        page.wait_for_timeout(1800)

    def record(scene):
        page.wait_for_timeout(700)
        page.screenshot(path=folder / f"{scene}.jpg", quality=94)
        results[scene] = page.evaluate("""async () => {
          const times = [];
          let prev = await new Promise(requestAnimationFrame);
          const start = prev;
          for (let i=0; i<120; i++) {
            const now = await new Promise(requestAnimationFrame);
            times.push(now-prev);
            prev = now;
          }
          times.sort((a,b)=>a-b);
          return {fps: 120000/(prev-start), median: times[59], p95: times[113]};
        }""")
        errors.extend(page.evaluate("window.__errors || []"))

    start()
    results["renderer"] = page.evaluate("""() => {
      const gl = document.querySelector('#map').getContext('webgl2');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unavailable';
    }""")
    page.evaluate("""async () => {
      const c = __sancak;
      const {openSettlement} = await import('./src/ui/settlement.js');
      window.town = Object.values(c.g.settlements).find(s=>s.kind==='town');
      c.g.hour = 14;
      openSettlement(c, town);
    }""")
    venues = page.locator(".sk-town__venue")
    venues.first.wait_for()
    record("market")
    venues.nth(1).click()
    record("tavern")
    if width >= 900:
        page.locator("button[data-view=wide]").click()
        record("wide")
        page.keyboard.press("Escape")
        assert venues.first.is_visible()
    for i in range(2, venues.count()):
        venues.nth(i).click()
        page.wait_for_timeout(350)
        assert page.locator(".sk-int__canvas").is_visible()
    venues.first.click()
    page.evaluate("() => { __sancak.openTrade(town) }")
    page.locator(".theirs .tr-inspect").first.wait_for()
    gold = page.evaluate("__sancak.g.player.gold")
    page.locator(".theirs .tr-inspect").nth(1).click()
    assert page.evaluate("__sancak.g.player.gold") == gold
    record("trade")
    page.keyboard.press("Escape")
    page.wait_for_selector(".tr-panel", state="detached")
    page.evaluate("""async () => {
      const {runTournament} = await import('./src/ui/tournament.js');
      runTournament(__sancak, town);
    }""")
    page.locator(".tn-ctl .primary").first.click()
    page.locator(".tn-move").first.wait_for()
    record("arena")
    page.locator(".tn-move:enabled").first.click()
    page.wait_for_timeout(1200)
    start()
    for siege in (False, True):
        page.evaluate("""async siege => {
          const {openBattleScene} = await import('./src/scenes/battleScene.js');
          const army = {name:'Akdoğan', leader:{name:'Alp'},
            troops:['inf','arc','cav','shield','spear','skirm'].map(cls=>
              ({id:cls,cls,count:80,tier:2,atk:10,def:8,hp:30,spd:5}))};
          window.scene = openBattleScene(document.body,{
            seed:12, terrain:siege?'hills':'forest', timeOfDay:siege?21:16,
            weather:siege?'rain':'clear', attacker:{...army,isPlayer:true},
            defender:{...army,name:'Karasu'},
            siege:siege ? {wallLevel:2,wallHp:1,engines:{ladders:6,ram:true,towers:1,trebuchets:1}} : null
          });
        }""", siege)
        page.locator(".bt-card").first.wait_for()
        if width >= 1024:
            assert page.evaluate("new Set([...document.querySelectorAll('.bt-card')].map(x=>x.offsetTop)).size===1")
        results["relief"] = page.locator(".bt-relief").count() == 1
        record("siege" if siege else "formation")
        page.locator(".bt-go").click()
        page.wait_for_timeout(1500)
        record("walls" if siege else "battle")
        page.evaluate("scene.close()")
    page.close()
    results["errors"] = errors
    (folder / "results.json").write_text(json.dumps(results, indent=2), encoding="utf8")
    print(folder, json.dumps(results))
    if errors:
        raise RuntimeError(errors)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--width", type=int, default=1600)
    parser.add_argument("--height", type=int, default=900)
    parser.add_argument("--lang", choices=["tr", "en"], default="tr")
    parser.add_argument("--reduced", action="store_true")
    args = parser.parse_args()
    handler = partial(Files, directory=str(ROOT))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        flags = ["--enable-gpu"] + (["--use-angle=d3d11"] if sys.platform == "win32" else [])
        browser = pw.chromium.launch(headless=True, args=flags)
        try:
            check(browser, args.lang, args.width, args.height, args.reduced)
        finally:
            browser.close()
            server.shutdown()
