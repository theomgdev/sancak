"""Optional visual smoke test. Run with Python Playwright and its Chromium installed.
Writes local screenshots and frame delivery statistics under ignored test-results/.
The hosted game has no dependency on this tool.
"""

import argparse
import json
import os
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SEED = 556126989


class Files(SimpleHTTPRequestHandler):
    # Reuse sockets for the game modules and the offline verification pass.
    protocol_version = "HTTP/1.1"
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}

    def log_message(self, *args):
        pass


def prepare_journey(page, lang, errors, label):
    """Use the player's atlas preference for CPU-only CI journeys. Keep scenes in 3D."""
    page.set_default_timeout(45000)
    page.add_init_script(f"localStorage.setItem('sancak.lang','{lang}')")
    if os.getenv("SANCAK_QA_ATLAS") == "1":
        page.add_init_script("localStorage.setItem('sancak.mapMode','atlas')")

    def report(message):
        errors.append(message)
        print(label, message, flush=True)

    page.on("pageerror", lambda e: report(str(e)))
    page.on("console", lambda m: report(m.text[:500]) if m.type == "error" else None)


def capture_failure(browser):
    """Retain the last open test page without hiding the original exception."""
    folder = ROOT / "test-results" / "failures"
    for context in browser.contexts:
        for page in context.pages:
            try:
                folder.mkdir(parents=True, exist_ok=True)
                page.screenshot(path=folder / f"{Path(sys.argv[0]).stem}.png", timeout=10000)
            except Exception as exc:
                print("Screenshot failed:", exc)


def check(browser, lang, width, height, reduced, quick=False, fallback=False):
    suffix = ('-reduced' if reduced else '') + ('-canvas' if fallback else '') + ('-quick' if quick else '')
    folder = ROOT / "test-results" / f"stages-{lang}-{width}x{height}{suffix}"
    folder.mkdir(parents=True, exist_ok=True)
    page = browser.new_page(viewport={"width": width, "height": height}, locale=lang,
                            reduced_motion="reduce" if reduced else "no-preference")
    errors, results = [], {}
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text[:500]) if m.type == "error"
            or m.text.startswith(("[interior]", "portrait failed")) else None)
    page.add_init_script(f"localStorage.setItem('sancak.lang', '{lang}')")
    page.set_default_timeout(30000)

    def start():
        page.goto(f"http://127.0.0.1:{server.server_port}/?quick=1&dev=1&seed={SEED}",
                  wait_until="domcontentloaded")
        page.wait_for_function("window.__sancak?.map && window.__sancak?.g.player")
        assert page.evaluate("__sancak.g.seed") == SEED
        page.wait_for_timeout(1800)

    def record(scene):
        page.wait_for_timeout(700)
        page.evaluate("document.fonts.ready.then(() => true)")
        page.screenshot(path=folder / f"{scene}.jpg", quality=94)
        faults = page.evaluate("""scene => {
          const problems = [];
          const all = s => [...document.querySelectorAll(s)].filter(el => el.getClientRects().length);
          function fit(selector) {
            for (const el of all(selector)) {
              const r = el.getBoundingClientRect();
              if (r.left < -1 || r.right > innerWidth+1 || el.scrollWidth > el.clientWidth+2)
                problems.push(el.className + ' horizontal overflow');
            }
          }
          function separate(left, right) {
            for (const a of all(left)) for (const b of all(right)) {
              const x = a.getBoundingClientRect(), y = b.getBoundingClientRect();
              if (Math.min(x.bottom,y.bottom) - Math.max(x.top,y.top) > 1 &&
                  Math.min(x.right,y.right) - Math.max(x.left,y.left) > 1)
                problems.push(a.className + ' over ' + b.className);
            }
          }
          if (scene === 'formation' || scene === 'siege') {
            fit('.bt-side, .bt-sidebody, .bt-bar, .bt-bottom, .bt-card, .bt-actions');
            separate('.bt-rec', '.bt-icon, .bt-key');
            separate('.bt-intel', '.bt-card');
            separate('.bt-top', '.bt-bottom');
            if (all('.bt-card[aria-pressed=true]').length !== 1) problems.push('selection');
            if (innerWidth > 900 && new Set(all('.bt-card').map(el => el.offsetTop)).size > 1)
              problems.push('deck wraps');
          } else if (scene === 'result') {
            fit('.bt-rsheet, .bt-rside, .bt-rspoils');
          } else if (scene === 'arena') {
            fit('.tn-move');
            for (const el of all('.tn-move:enabled')) {
              const r = el.getBoundingClientRect();
              if (!el.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2)))
                problems.push('move obscured: ' + el.innerText);
            }
          } else if (scene === 'trade') {
            fit('.tr-panel');
            if (document.documentElement.lang === 'en' && all('.tr-tone').some(el => el.innerText.toLowerCase()==='ucuz'))
              problems.push('untranslated price');
          }
          return problems;
        }""", scene)
        errors.extend(f"{scene}: {fault}" for fault in faults)
        errors.extend(page.evaluate("window.__errors || []"))
        if quick:
            return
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

    start()
    results["renderer"] = page.evaluate("""() => {
      const gl = document.querySelector('#map').getContext('webgl2');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unavailable';
    }""")
    if lang == 'tr':
        assert page.evaluate("""() => ['.sk-menu','.sk-btn'].every(sel =>
          [...document.querySelectorAll(sel)].every(el =>
            getComputedStyle(el).fontVariantCaps === 'small-caps'))"""), "Turkish small capitals"
    for kind, zoom in [('castle', 24), ('village', 20), ('town', 40)]:
        page.evaluate("""([kind, zoom]) => {
          const {g,map} = __sancak;
          const s = Object.values(g.settlements).find(s=>s.kind===kind);
          map.follow(null); map.focus(s.x,s.y,true); map.setZoom(zoom);
        }""", [kind, zoom])
        page.wait_for_function("z => Math.abs(__sancak.map.getCameraTarget().zoom-z) < 1", arg=zoom)
        record(kind)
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
        page.screenshot(path=folder / f"venue-{i}.jpg", quality=92)
    venues.first.click()
    page.evaluate("() => { __sancak.openTrade(town) }")
    page.locator(".theirs .tr-inspect").first.wait_for()
    gold = page.evaluate("__sancak.g.player.gold")
    page.locator(".theirs .tr-inspect").nth(1).click()
    assert page.evaluate("__sancak.g.player.gold") == gold
    page.mouse.move(1, 1)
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
    if fallback:
        # Force only the battle terrain down the Canvas path. Keep the map's GPU context.
        page.evaluate("""() => {
          const original = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function(kind,...args) {
            if (kind === 'webgl2' && this.classList.contains('bt-relief')) return null;
            return original.call(this,kind,...args);
          };
        }""")
    for siege in (False, True):
        page.evaluate("""async siege => {
          const {openBattleScene} = await import('./src/scenes/battleScene.js');
          const c = __sancak, g = c.g, hero = g.heroes[g.player.heroId];
          const army = {name:'Akdoğan', leader:{name:hero.name, portraitCanvas:c.heroPortrait(hero,104)},
            troops:['inf','arc','cav','shield','spear','skirm'].map(cls=>
              ({id:cls,cls,count:80,tier:2,atk:10,def:8,hp:30,spd:5}))};
          window.scene = openBattleScene(document.body,{
            seed:12, terrain:siege?'hills':'forest', timeOfDay:siege?21:16,
            weather:siege?'rain':'clear', attacker:{...army,isPlayer:true, bannerCanvas:c.clanBannerCanvas(g.player.clan)},
            defender:{...army,name:'Şarkın Derbent Muhafızları', leader:{name:'Alp'}},
            siege:siege ? {wallLevel:2,wallHp:1,engines:{ladders:6,ram:true,towers:1,trebuchets:1}} : null
          });
        }""", siege)
        page.locator(".bt-card").first.wait_for()
        relief = page.locator(".bt-relief").count() == 1
        results["relief" if not siege else "siegeRelief"] = relief
        if relief == fallback:
            errors.append("Unexpected battle renderer")
        record("siege" if siege else "formation")
        page.locator(".bt-go").click()
        page.wait_for_timeout(1500)
        record("walls" if siege else "battle")
        if siege:
            page.locator(".bt-auto").click()
            page.locator(".bt-continue").wait_for()
            page.wait_for_timeout(200)
            record("result")
        page.evaluate("scene.close()")
    # Compare frames within this browser run. Rasterisation can differ across GPUs.
    page.goto(f"http://127.0.0.1:{server.server_port}/tools/studio.html?rig=1&kind=smithy&weather=storm")

    def studio_frame():
        return page.locator("canvas").evaluate("""canvas => {
          const {width, height} = canvas;
          const pixels = canvas.getContext('2d').getImageData(0,0,width,height).data;
          let hash = 0;
          for (let i = 0; i < pixels.length; i += 44) hash = (hash * 31 + pixels[i]) >>> 0;
          return hash;
        }""")

    pose = studio_frame()
    page.locator("#next").click()
    if pose == studio_frame():
        errors.append("Studio pose did not advance")
    page.locator("[data-view=portrait]").click()
    portrait = studio_frame()
    page.locator("[data-view=room]").click()
    page.locator("#step").fill("244")
    page.wait_for_function("new URLSearchParams(location.search).get('step') === '244'")
    room = studio_frame()
    if len({room, portrait, pose}) < 3:
        errors.append("Studio view did not change")
    page.reload()
    if room != studio_frame():
        errors.append("Shared studio frame changed on reload")
    page.locator("#rig").uncheck()
    if room == studio_frame():
        errors.append("Room joint overlay did not change the canvas")
    page.goto(f"http://127.0.0.1:{server.server_port}/tools/studio.html?"
              "view=room&kind=tavern&culture=desert&seed=25&step=37&hour=14")
    page.locator("canvas").screenshot(path=folder / "desert-tavern.png")
    # Render onto transparency. A patterned wall or scarf can hide a break
    # in the neck, so also exercise short hair and no headwear.
    errors.extend(page.evaluate("""async () => {
      const {layoutScene,createRenderer,figurePose,drawFigure} = await import('../src/scenes/interior.js');
      const makeCanvas = (width,height) => Object.assign(document.createElement('canvas'), {width,height});
      const g = makeCanvas(192,256).getContext('2d',{willReadFrequently:true});
      const errors = [];
      for (const [kind,roles] of [['tavern',['lord','lady','innkeeper','bard','gambler']],
                                  ['smithy',['smith','commoner']],['dungeon',['prisoner']]]) {
        const L = layoutScene({kind,seed:25,culture:'desert',people:roles.map((role,i)=>({role,id:'p'+i}))});
        const r = createRenderer(L,{makeCanvas,onError:e=>{throw e;}});
        r.resize(640,360); r.preview(makeCanvas(640,360).getContext('2d'),37);
        for (const p of L.people) for (const facing of [-1,1]) for (const frame of [0,17,37,53,82]) {
          const t = frame/60;
          const P = {...p,facing,look:{...p.look,hat:'none',longHair:false,beard:false}};
          const {hx,hy,lean,Sy} = figurePose(P,t);
          g.clearRect(0,0,192,256);
          g.save(); g.translate(96,160); g.scale(3/P.sc,3/P.sc);
          g.translate(-P.x,-P.y+P.lift-Sy*P.sc);
          drawFigure(g,P,t); g.restore();
          const pixels = g.getImageData(0,0,192,256).data;
          for (let i=0; i<=80; i++) {
            const x = Math.round(96+3*facing*(hx+(lean-hx)*i/80));
            const y = Math.round(160+3*(hy-Sy)*(1-i/80));
            if ([-6,0,6].some(dx=>pixels[4*(y*192+x+dx)+3]<235)) {
              errors.push('Broken neck: '+kind+' '+P.id+' frame '+frame+' facing '+facing);
              break;
            }
          }
        }
        r.destroy();
      }
      return errors;
    }"""))
    page.goto(f"http://127.0.0.1:{server.server_port}/tools/studio.html?"
              "view=portrait&step=62&culture=north&seed=25&bare=1")
    page.locator("canvas").screenshot(path=folder / "portrait-turn.png")
    turned = studio_frame()
    page.locator("#angle").fill("0")
    if studio_frame() == turned:
        errors.append("Portrait angle control did not change the side views")
    # Just outside the cap, changing the skin pigment must not affect the
    # pixels. Sample both temples across the old protruding scalp contour.
    errors.extend(page.evaluate("""async () => {
      const {randomFaceForCreator, portraitGeometry, renderPortrait} = await import('../src/gfx/portrait.js');
      const problems = [];
      const opts = {age:80, female:false, bareHead:true, size:400, culture:'north'};
      for (const yaw of [-.35,0,.35]) {
        const g = {...randomFaceForCreator(25,'north',false), yaw, tilt:0};
        const {ccx,ccy,crx,cry} = portraitGeometry(g,opts);
        const paint = skin => renderPortrait({...g,skin},opts).getContext('2d').getImageData(0,0,400,400).data;
        const a = paint(.43), b = paint(.99);
        const forehead = 4*(400*Math.floor(4*(ccy-5))+Math.floor(4*ccx));
        if (Math.abs(a[forehead]-b[forehead]) < 10) problems.push('No skin contrast at yaw '+yaw);
        let leaks = 0;
        for (const offset of [1.35,1.7,2.05]) for (const s of [-1,1]) for (let i=0; i<36; i++) {
          const angle = .48 + i*.015;
          const x = Math.floor(4*(ccx+s*(crx+offset)*Math.sin(angle)));
          const y = Math.floor(4*(ccy-(cry+offset)*Math.cos(angle)));
          const off = 4*(400*y+x);
          if (Math.abs(a[off]-b[off]) > 8) leaks++;
        }
        if (leaks) problems.push('Exposed scalp at yaw '+yaw+' in '+leaks+' samples');
      }
      return problems;
    }"""))
    # Revisit the reported tavern frame. Test actual alpha at the perimeter of
    # each head tile, including the highest hats and the longest veils.
    page.goto(f"http://127.0.0.1:{server.server_port}/tools/studio.html?"
              "view=room&step=244&culture=north&seed=25&kind=tavern&hour=14")
    page.locator("canvas").screenshot(path=folder / "profiles.png")
    errors.extend(page.evaluate("""async () => {
      const {createRenderer, layoutScene} = await import('../src/scenes/interior.js');
      const {profilePainter} = await import('../src/scenes/miniature.js');
      const problems = [];
      const makeCanvas = (width,height) => Object.assign(document.createElement('canvas'), {width,height});
      const scene = layoutScene({kind:'tavern', seed:25, culture:'north', people:[
        {id:'p2', role:'wanderer', female:false}, {id:'p4', role:'lady'}]});
      const renderer = createRenderer(scene, {makeCanvas, onError: e => {throw e;}});
      renderer.resize(640,360);
      const ctx = makeCanvas(640,360).getContext('2d');
      renderer.frame(ctx,0);
      for (const density of [1,2]) {
        let tile;
        const paint = profilePainter((w,h) => tile = makeCanvas(w,h), density);
        for (const p of scene.people) for (const hat of ['none','veil','hood','kerchief','crown',
             'circlet','fur','chaperon','bork','band','bonnet','turban','helm']) {
          const person = {...p, k:{...p.k}, look:{...p.look,hat,longHair:true,longBeard:true}};
          for (const blink of [true,false]) {
            paint(ctx,person,blink);
            const {width:w,height:h} = tile;
            const data = tile.getContext('2d').getImageData(0,0,w,h).data;
            let pixels = 0, clipped = false;
            for (let i=0; i<w*h; i++) if (data[4*i+3]) {
              pixels++;
              if (i<w || i>=w*(h-1) || i%w===0 || i%w===w-1) clipped = true;
            }
            if (clipped || pixels < w*h*.1) problems.push('Profile empty or cropped: '+hat+' '+p.id);
          }
        }
      }
      renderer.destroy();
      return problems;
    }"""))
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
    parser.add_argument("--quick", action="store_true", help="Skip frame timing, keep layout checks and screenshots")
    parser.add_argument("--canvas", action="store_true", help="Test battle rendering without WebGL 2")
    args = parser.parse_args()
    ThreadingHTTPServer.request_queue_size = 128
    handler = partial(Files, directory=str(ROOT))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        flags = ["--enable-gpu"] + (["--use-angle=d3d11"] if sys.platform == "win32" else [])
        browser = pw.chromium.launch(headless=True, args=flags)
        try:
            check(browser, args.lang, args.width, args.height, args.reduced, args.quick, args.canvas)
        except Exception:
            capture_failure(browser)
            raise
        finally:
            browser.close()
            server.shutdown()
