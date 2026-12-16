"""Download a real campaign, test collisions and continue in a fresh browser profile."""
import argparse
from tempfile import TemporaryDirectory
from pathlib import Path
from stages import (Files, ROOT, Thread, ThreadingHTTPServer, partial, sync_playwright,
                    prepare_journey, capture_failure)

READY = 'window.__sancak?.map && __sancak.g?.player'
LIST = "JSON.parse(localStorage.getItem('sancak.campaigns')||'[]')"
STATE = """() => {
    const g=__sancak.g, p=g.player;
    return [g.seed,g.day,p.gold,p.heroId,g.heroes[p.heroId].name,g.clans[p.clan].name,p.inventory.goods];
}"""


class Deployment(Files):
    def translate_path(self, path):
        # Reject absolute root paths outside the Pages project.
        if not path.startswith('/sancak/'):
            return str(ROOT/'test-results'/'missing-route')
        return super().translate_path(path[len('/sancak'):])


def exercise(browser, engine, url, transfer):
    errors = []
    folder = ROOT/'test-results'/'archive'/engine
    folder.mkdir(parents=True, exist_ok=True)

    def shot(page, label):
        page.evaluate('document.fonts.ready.then(()=>true)')
        page.wait_for_timeout(300)
        assert page.evaluate("""() => [...document.querySelectorAll('.sk-archive .sk-panel__body,.sk-title__inner')]
              .every(el => el.scrollWidth <= el.clientWidth + 2)"""), label
        page.screenshot(path=folder/(label+'.jpg'), quality=90)

    with TemporaryDirectory() as temp:
        p = browser.new_page(viewport={'width':1024, 'height':768})
        prepare_journey(p, 'tr', errors, engine)
        p.add_init_script("localStorage.setItem('sancak.mapMode','atlas')")
        p.goto(url+'?quick=1&dev=1&seed=89', wait_until='domcontentloaded')
        p.wait_for_function(READY)
        p.wait_for_function(LIST+'.length === 1')
        initial = p.evaluate(LIST)[0]
        p.keyboard.press('Escape')
        p.locator('.sk-panel .sk-backups').click()
        state = p.evaluate(STATE)
        with p.expect_download() as info:
            p.locator('.sk-archive a[download]').click()
        file = Path(temp)/info.value.suggested_filename
        assert file.suffix == '.sancak'
        info.value.save_as(file)
        assert file.stat().st_size > 1000
        p.goto(url, wait_until='domcontentloaded')
        p.locator('.sk-title__tools').wait_for()
        manifest_test = """async () => {
          const link=document.querySelector('link[rel=manifest]');
          const m=await (await fetch(link.href)).json();
          const icons=await Promise.all(m.icons.map(async i=>{
            const a=new Image(); a.src=new URL(i.src,link.href); await a.decode();
            return a.width+'x'+a.height===i.sizes;
          }));
          return m.display==='standalone' && new URL(m.start_url,link.href).href===location.href
              && new URL(m.scope,link.href).href===location.href && icons.every(Boolean);
        }"""
        assert p.evaluate(manifest_test)
        if engine == 'chromium':
            cdp = p.context.new_cdp_session(p)
            cdp.send('Page.enable')
            manifest = cdp.send('Page.getAppManifest')
            assert not manifest['errors'], manifest['errors']
            problems = cdp.send('Page.getInstallabilityErrors')['installabilityErrors']
            assert not problems, problems
        title_backups = p.locator('.sk-title__tools .sk-backups')
        shot(p,'title')
        p.locator('.sk-install').click()
        shot(p,'install')
        p.evaluate("""() => {
          window.prompts = 0;
          const event = new Event('beforeinstallprompt', {cancelable:true});
          event.prompt = () => { ++window.prompts; };
          event.userChoice = Promise.resolve({outcome:'dismissed'});
          dispatchEvent(event);
        }""")
        assert p.evaluate("prompts") == 0
        p.locator('.sk-archive .sk-btn.primary').click()
        assert p.evaluate("prompts") == 1
        p.locator('.sk-archive .sk-btn.green').click()
        p.locator('.sk-archive a[download]').wait_for()
        field = p.locator('.sk-archive input[type=file]')
        field.set_input_files(file)
        p.locator('.sk-archive__preview').wait_for()
        shot(p,'preview')
        p.locator('.sk-archive__preview button').last.click()
        assert p.evaluate(LIST) == [initial]
        field.set_input_files(file)
        p.locator('.sk-archive__preview button.primary').click()
        p.wait_for_function(LIST+'.length===2')
        p.wait_for_function("document.querySelector('.sk-title__menu button')?.textContent.includes('#2')")
        copies = p.evaluate(LIST)
        assert copies[1] == initial and copies[0]['id'] != initial['id'] and copies[0]['copy'] == 2
        title_backups.click()
        p.locator('.sk-archive:not(.closing) .sk-select').wait_for()
        p.locator('.sk-archive:not(.closing) .sk-select').select_option(initial['id'])
        p.locator('.sk-archive:not(.closing) a[download]').wait_for()
        p.context.close()

        if not transfer.exists():
            transfer.write_bytes(file.read_bytes())
        q = browser.new_context(viewport={'width':390,'height':844}).new_page()
        prepare_journey(q,'en',errors,engine)
        q.add_init_script("""localStorage.setItem('sancak.mapMode','atlas');
           Object.defineProperty(navigator,'standalone',{value:true,configurable:true})""")
        q.goto(url,wait_until='domcontentloaded')
        q.locator('.sk-title__tools .sk-backups').click()
        assert q.locator('.sk-install').count()==0
        field = q.locator('.sk-archive input[type=file]')
        field.set_input_files({'name':'bad.sancak','mimeType':'application/octet-stream',
                               'buffer':file.read_bytes()[:-5]})
        q.get_by_text('The file is incomplete',exact=False).wait_for()
        assert not q.evaluate(LIST)
        field.set_input_files(transfer)
        q.locator('.sk-archive__preview').wait_for()
        shot(q,'mobile')
        q.locator('.sk-archive__preview button.primary').click()
        q.wait_for_function(LIST+'.length===1')
        q.wait_for_function("document.querySelectorAll('.sk-title__menu button').length===4")
        assert q.evaluate(LIST)[0]['id'] != initial['id']
        q.locator('.sk-title__menu button').first.click()
        q.wait_for_function(READY)
        assert q.evaluate(STATE) == state
        if engine == 'chromium':
            tab = q.context.new_page()
            tab.add_init_script("localStorage.setItem('sancak.mapMode','atlas')")
            tab.goto(url, wait_until='domcontentloaded')
            tab.locator('.sk-title__menu button').first.click()
            tab.wait_for_function(READY)
            assert q.evaluate('__sancak.save()')
            assert not tab.evaluate('__sancak.save()')
            tab.close()
        assert q.evaluate('__sancak.save()')
        q.reload(wait_until='domcontentloaded')
        q.locator('.sk-title__menu button').first.click()
        q.wait_for_function(READY)
        assert q.evaluate(STATE) == state
        assert not errors, errors
        q.context.close()
        print(engine, 'manifest, duplicate, cancel, damage, transfer and resume OK')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('engines', nargs='*', default=['chromium'])
    args = parser.parse_args()
    ThreadingHTTPServer.request_queue_size=128
    # Serve from the same relative subdirectory as the public deployment.
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Deployment,directory=str(ROOT))) as server, \
            sync_playwright() as pw, TemporaryDirectory() as workspace:
        Thread(target=server.serve_forever,daemon=True).start()
        for engine in args.engines:
            browser = getattr(pw,engine).launch()
            try:
                exercise(browser,engine,f'http://127.0.0.1:{server.server_port}/sancak/',Path(workspace)/'transfer.sancak')
            except Exception:
                capture_failure(browser)
                server.shutdown()
                raise
            finally:
                browser.close()
        server.shutdown()
