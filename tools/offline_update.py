"""Exercise a torn Pages deployment and a clean update, without modifying the checkout."""
from archive import Deployment
from stages import ThreadingHTTPServer, Thread, partial, ROOT, sync_playwright


class Versions(Deployment):
    phase = 'original'

    def do_GET(self):
        if self.path == '/sancak/offline.js' and self.phase != 'original':
            data = (ROOT/'offline.js').read_bytes() + b"\nself.release += '-" + self.phase.encode() + b"';"
            if self.phase == 'broken':
                # The CDN serves a module from the old release under a new URL.
                data += b"\nself.bundle['src/main.js'] = '0'.repeat(40);"
            self.send_response(200)
            self.send_header('Content-Type','text/javascript')
            self.send_header('Content-Length',str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        super().do_GET()


def update(page, phase):
    Versions.phase = phase
    return page.evaluate("""async()=>{
      const r = await navigator.serviceWorker.ready;
      const result = new Promise(resolve=>r.addEventListener('updatefound',()=>{
        const w = r.installing;
        w.addEventListener('statechange',()=>{
          if(['redundant','installed'].includes(w.state))resolve(w.state);
        });
      },{once:true}));
      await r.update();
      return Promise.race([result,new Promise(resolve=>setTimeout(()=>resolve('timeout'),90000))]);
    }""")


if __name__ == '__main__':
    ThreadingHTTPServer.request_queue_size = 128
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Versions,directory=str(ROOT))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch()
        ctx=browser.new_context()
        page=ctx.new_page()
        url=f'http://127.0.0.1:{server.server_port}/sancak/'
        try:
            page.goto(url,wait_until='domcontentloaded')
            page.wait_for_function('!!navigator.serviceWorker.controller',timeout=90000)
            original=page.evaluate("caches.keys()")
            assert len(original)==1
            page.evaluate("caches.open('neighbour')")
            assert update(page,'broken')=='redundant'
            assert set(page.evaluate('caches.keys()'))=={original[0],'neighbour'}
            assert update(page,'next')=='installed'
            assert page.evaluate("navigator.serviceWorker.ready.then(r=>!!r.waiting)")
            assert original[0] in page.evaluate('caches.keys()')
            page.close()
            ctx.set_offline(True)
            fresh=ctx.new_page()
            fresh.goto(url,wait_until='domcontentloaded')
            fresh.locator('.sk-title__menu').wait_for()
            fresh.wait_for_function("async()=> (await caches.keys()).length===2")
            assert set(fresh.evaluate('caches.keys()'))=={original[0]+'-next','neighbour'}
            print('Interrupted install rejected, active version retained, clean upgrade after close, neighbouring cache intact')
        finally:
            browser.close()
            server.shutdown()
