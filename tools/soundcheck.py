"""Render the game's Web Audio graph in an isolated browser and check the mix."""
import argparse
import base64
import json
import math
import wave

from stages import Files, ROOT, Thread, ThreadingHTTPServer, partial, sync_playwright

RENDER = """async ([seconds, opts, exportSamples]) => {
  const { _renderTest, _debug: {coef, Biq} } = await import('/src/audio/audio.js');
  const {buffer, peak, rms, nan} = await _renderTest(seconds, opts);
  const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
  let loudest = 0, sum = 0, mono = 0, data = '';
  const block = Math.round(buffer.sampleRate / 10);
  const pcm = exportSamples && new Int16Array(left.length * 2);
  for (let i = 0; i < left.length; i++) {
    const a = left[i], b = right[i];
    sum += (a*a + b*b)/2;
    mono += (a+b)**2/4;
    if ((i+1)%block === 0) { loudest = Math.max(loudest, Math.sqrt(sum/block)); sum = 0; }
    if (pcm) { pcm[i*2] = a*32767; pcm[i*2+1] = b*32767; }
  }
  if (pcm) {
    const bytes = new Uint8Array(pcm.buffer);
    for (let i=0; i<bytes.length; i+=24576)
      data += btoa(String.fromCharCode(...bytes.subarray(i, i+24576)));
  }
  // Eighth-order Butterworth high-pass. Before the first drum, the title
  // exposes both string attacks and long reed notes without percussion.
  let treble = null;
  if (opts.mood === 'title' && !opts.ambience && seconds === 34) {
    let power = 0;
    for (const a of [left, right]) {
      const hp = [1,3,5,7].map(k => new Biq(coef('hp', 3000, .5/Math.cos(k*Math.PI/16), buffer.sampleRate)));
      for (let i=0; i<a.length; i++) {
        let v = a[i];
        for (const filter of hp) v = filter.run(v);
        power += v*v;
      }
    }
    treble = Math.sqrt(power/(2*left.length));
  }
  return {peak, rms, nan, loudest, treble, mono:Math.sqrt(mono/left.length), rate:buffer.sampleRate, data};
}"""


def cases(page, full):
    moods, effects, cultures = page.evaluate("""async () => {
      const { _debug, SFX_NAMES } = await import('/src/audio/audio.js');
      return [Object.keys(_debug.MOODS), SFX_NAMES, Object.keys(_debug.STYLES)];
    }""")
    covers = page.evaluate("async () => (await import('/src/ui/titleScene.js')).COVERS")
    yield 'strings-reed', 34, dict(mood='title', ambience=None)
    if full:
        yield 'score-only', 14, dict(mood='title', ambience=None)
    for cover in covers:
        yield 'cover-' + cover, 14, dict(mood=None, ambience='cover:' + cover)
        if full:
            yield 'mix-' + cover, 14, dict(mood='title', ambience='cover:' + cover)
    yield 'silent-cover', 6, dict(mood=None, ambience='cover:forge', volumes=dict(ambience=0))
    if full:
        yield 'aksam-gocu', 112, dict(mood='title', ambience=None)
    for mood in moods + ['victory', 'defeat']:
        yield mood, 8 if mood in ('victory', 'defeat') else 18, dict(mood=mood, ambience=None)
    for kind in ('map', 'forest', 'sea', 'snow', 'desert', 'village', 'town', 'market', 'hall', 'tavern', 'battle'):
        yield 'bed-' + kind, 9, dict(ambience=kind, mood=None)
    for weather in ('rain', 'storm'):
        yield weather, 12, dict(ambience='map', mood=None, weather=weather)
    for name in effects:
        yield 'fx-' + name, 3, dict(mood=None, ambience=None, sfx=[name])
    yield 'clash', 10, dict(mood='battle', ambience='battle', weather='storm',
                            sfx=['horn', 'march', 'sword', 'arrow', 'shield', 'cheer', 'thunder'])

    yield 'marketplace', 14, dict(mood='town', ambience='market', culture='desert',
                                  sfx=['open', 'page', 'coins', 'buy', 'sell', 'close'])
    yield 'evening', 14, dict(mood='tavern', ambience='tavern', culture='north', weather='rain', hour=22)
    yield 'maximum', 8, dict(mood='siege', ambience='battle', weather='storm', timeScale=8,
                             volumes=dict(master=1, music=1, sfx=1, ambience=1), sfx=effects)
    for key in ('muted', 'master', 'music', 'ambience', 'sfx'):
        yield 'silent-' + key, 3, dict(mood='title' if key in ('muted', 'master', 'music') else None,
                                      ambience='market' if key in ('muted', 'master', 'ambience') else None,
                                      sfx=['horn', 'coins'] if key in ('muted', 'master', 'sfx') else [],
                                      muted=key == 'muted', volumes={key: 0})
    if full:
        for culture in cultures:
            if culture == 'steppe':
                continue
            for mood in moods + ['victory', 'defeat']:
                if mood != 'title':
                    yield culture + '-' + mood, 12, dict(mood=mood, culture=culture, ambience=None)


def db(v):
    return round(20 * math.log10(max(1e-6, v)), 1)


def menu(browser, url, out):
    errors = []
    page = browser.new_page(reduced_motion='reduce')
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' or '[sancak/audio]' in m.text else None)
    page.add_init_script("localStorage.setItem('sancak.mapMode','atlas')")
    page.goto(url + 'metadata.json')
    for lang, width, height in [('tr', 1920, 1080), ('en', 1024, 768), ('tr', 360, 740)]:
        page.set_viewport_size(dict(width=width, height=height))
        page.evaluate("lang => localStorage.setItem('sancak.lang',lang)", lang)
        page.goto(url + '?dev=1&cover=camp&seed=25&frame=88', wait_until='domcontentloaded')
        page.locator('.sk-sound').wait_for()
        page.evaluate("""async () => {
          await document.fonts.ready;
          window.sound = await import('./src/audio/audio.js');
          if (sound.audio.context) throw Error('started before interaction');
        }""")
        page.screenshot(path=out / f'menu-{width}.jpg', quality=92)
        page.locator('.sk-sound').click()
        dialog = page.locator('.sk-sound-panel')
        dialog.wait_for()
        if not page.evaluate("!!(window.AudioContext || window.webkitAudioContext)"):
            assert dialog.locator('p.muted').count() and not errors, errors
            page.keyboard.press('Escape')
            page.locator('.sk-title__menu button').first.click()
            page.locator('.sk-choice').wait_for()
            print("No Web Audio in this build. Silent menu fallback passed. Skipping audio renders.")
            page.close()
            return False
        page.wait_for_function("sound.audio.ready && sound._debug.engine.current?.mood === 'title'", timeout=8000)
        assert page.evaluate("sound._debug.engine.amb.kind === 'cover:camp'")
        assert page.evaluate("sound.audio.muted") == (width == 1024)
        assert not dialog.evaluate("(e) => [...e.querySelectorAll('.sk-volume')].some(r=>r.scrollWidth>r.clientWidth+1)")
        page.wait_for_timeout(300)
        page.screenshot(path=out / f'sound-{width}.jpg', quality=92)
        music = dialog.locator('[data-channel=music]')
        if width == 1920:
            music.press('ArrowLeft')
            assert page.evaluate("sound.audio.getVolume().music") == .69
        else:
            assert music.input_value() == '69'
        if width != 360:
            dialog.locator('.sk-btn').click()
            assert page.evaluate("sound.audio.muted") == (width == 1920)
        page.keyboard.press('Escape')
        dialog.wait_for(state='detached')
    assert not page.evaluate("sound._debug.engine.cache.has('cheer:0:0')"), 'battle preload on title'
    page.wait_for_function("sound._debug.engine.active.amb > 0", timeout=8000)
    # Exercise real transitions, including an immediate repeated cue.
    assert page.evaluate("""() => {
      const {audio, _debug:{engine:e}} = sound;
      audio.music('battle', 'desert'); audio.ambience('battle'); audio.music('battle');
      if (e.amb.cover || e.sceneCues.size || e.current.culture !== 'desert' || e.dying.length !== 1) return false;
      if (!audio.sfx('march') || audio.sfx('march') || !e.sceneCues.size) return false;
      audio.music('victory');
      if (e.stinger?.culture !== 'desert') return false;
      audio.ambience('map'); audio.music('map', 'desert');
      return !e.sceneCues.size && e.returnTo?.mood === 'map';
    }""")
    page.wait_for_function("sound._debug.engine.current?.mood === 'map' && !sound._debug.engine.dying.length && !sound._debug.engine.active.sfx", timeout=15000)
    assert not errors, errors
    page.close()
    return True


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--full', action='store_true')
    parser.add_argument('--wav', action='store_true')
    parser.add_argument('--label', default='mix')
    parser.add_argument('--browser', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    args = parser.parse_args()
    out = ROOT / 'test-results' / 'audio' / args.label
    out.mkdir(parents=True, exist_ok=True)
    report = {}
    ThreadingHTTPServer.request_queue_size = 128
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Files, directory=str(ROOT))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = getattr(pw, args.browser).launch()
        url = f'http://127.0.0.1:{server.server_port}/'
        if not menu(browser, url, out):
            browser.close()
            server.shutdown()
            return
        page = browser.new_page()
        page.goto(url + 'metadata.json')
        print('name               peak     rms   100ms    mono   (dBFS)')
        for name, seconds, opts in cases(page, args.full):
            result = page.evaluate(RENDER, [seconds, opts, args.wav])
            if args.wav:
                with wave.open(str(out / (name + '.wav')), 'wb') as w:
                    w.setparams((2, 2, result['rate'], 0, 'NONE', ''))
                    w.writeframes(base64.b64decode(result['data']))
            levels = {key: db(result[key]) for key in ('peak', 'rms', 'loudest', 'mono')}
            print(f'{name:16}', *(f'{n:7.1f}' for n in levels.values()), flush=True)
            if result['treble'] is not None:
                levels['above3k'] = db(result['treble'])
                print('  RMS above 3 kHz', levels['above3k'], 'dBFS')
            report[name] = levels
            assert not result['nan'] and result['peak'] < 1, name
            if name.startswith('silent-'):
                assert result['peak'] == 0, name
            elif name.startswith('cover-'):
                assert -76 < levels['rms'] < -46 and levels['loudest'] < -37, name
                assert levels['mono'] >= levels['rms'] - 5, name
            elif name != 'maximum':
                # Firefox's compressor fades in on its first non-silent samples.
                # A single 5 ms hover has very low RMS over a 3 s take.
                assert levels['peak'] > -55 and levels['loudest'] < -13, name
                assert levels['mono'] >= levels['rms'] - 5, name
            else:
                assert levels['peak'] <= -1, name
        assert report['strings-reed']['above3k'] < -78
        assert -39 < report['title']['rms'] < -28
        for name, levels in report.items():
            if name.startswith('mix-'):
                assert abs(levels['rms'] - report['score-only']['rms']) < .5, name
        assert report['title']['rms'] <= report['map']['rms'] + 2
        assert report['fx-horn']['loudest'] < -18
        assert report['storm']['rms'] < -28
        browser.close()
        server.shutdown()
    (out / 'levels.json').write_text(json.dumps(report, indent=2))
    print(f'{len(report)} renders passed in {args.browser}')


if __name__ == '__main__':
    main()
