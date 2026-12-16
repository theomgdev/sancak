"""First visit, unplug, start, save and resume under a GitHub Pages subpath."""
import sys
from archive import Deployment, READY, LIST, STATE
from stages import ThreadingHTTPServer, Thread, partial, ROOT, sync_playwright

class Unplugged(Deployment):
    down = False
    def do_GET(self):
        if self.down:
            self.close_connection = True
            return
        super().do_GET()

def check(engine, url):
    Unplugged.down = False
    browser = engine.launch()
    page = browser.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script("localStorage.setItem('sancak.mapMode','atlas')")
    page.goto(url, wait_until="domcontentloaded")
    page.wait_for_function("!!navigator.serviceWorker.controller", timeout=90000)
    page.locator('.sk-title__tools .sk-backups').click()
    page.wait_for_function("/hazır|Ready/.test(document.querySelector('.sk-offline')?.textContent)")
    Unplugged.down = True
    # Playwright WebKit's offline flag aborts navigation before fetch events.
    # Shut the origin down for all engines and supply its missing offline hint.
    if engine.name == 'webkit':
        page.add_init_script("Object.defineProperty(navigator,'onLine',{get:()=>false})")
    else:
        page.context.set_offline(True)
    page.goto(url+'index.html?quick=1&dev=1&seed=89', wait_until='domcontentloaded')
    page.wait_for_function(READY)
    page.wait_for_function(LIST+'.length===1')
    assert page.evaluate('__sancak.save()')
    state = page.evaluate(STATE)
    # Every lazy import, CSS file and worker must be reachable on its original URL.
    page.evaluate("""async()=>{for(const name of ['Cormorant SC','EB Garamond']){
        const faces=await document.fonts.load('500 16px "'+name+'"','İıŞşÇağ');
        if(faces.length<2) throw Error(name);
    }}""")
    count = page.evaluate("""async () => {
      const paths = Object.values(JSON.parse(document.querySelector('script[type=importmap]').textContent).imports);
      paths.push('./src/render/atlasWorker.js','manifest.webmanifest',...Array.from(document.styleSheets,s=>s.href).filter(u=>u?.startsWith(location.origin)));
      for(const url of paths) if(!(await fetch(url)).ok) throw Error(url);
      return paths.length;
    }""")
    page.goto(url, wait_until='domcontentloaded')
    page.locator('.sk-title__menu button').first.click()
    page.wait_for_function(READY)
    assert page.evaluate(STATE)==state
    page.wait_for_function("[...__sancak.map.tiles.values()].some(t=>t.ready)")
    assert not errors, errors
    print(engine.name, count, 'offline assets, new campaign and resume OK')
    browser.close()

if __name__ == '__main__':
    ThreadingHTTPServer.request_queue_size = 128
    with ThreadingHTTPServer(('127.0.0.1',0), partial(Unplugged,directory=str(ROOT))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        for name in sys.argv[1:] or ['chromium']:
            check(getattr(pw,name),f'http://127.0.0.1:{server.server_port}/sancak/')
        server.shutdown()
