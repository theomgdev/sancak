"""Campaign clock, sight, edge control and enlistment, in disposable Chromium profiles.

python tools/pace.py [--baseline PATH_TO_OLD_CHECKOUT]
"""
import argparse
import os
from pathlib import Path
from stages import Files, ROOT, Thread, ThreadingHTTPServer, partial, prepare_journey, sync_playwright

OUT = ROOT / "test-results" / "pace"
ZOOM = """async dist=>{
    const {map:m,g}=__sancak, p=g.parties[g.player.partyId];
    m.focus(p.x,p.y,true);
    m.setZoom(dist);
    if(m.rig)m.rig.dist=m.rig.goalDist;
    else m.dist=m.goalDist;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    return (m._parties||m._partyList).filter(q=>!q.hidden).map(q=>q.id).sort();
}"""


def check(browser,url,old,lang,w,h,atlas):
    atlas=atlas or os.getenv('SANCAK_QA_ATLAS')=='1'
    page=browser.new_page(viewport={"width":w,"height":h},reduced_motion="reduce" if atlas else "no-preference")
    errors=[]
    label=f'{"before" if old else "after"}-{lang}-{w}x{h}'
    prepare_journey(page,lang,errors,label)
    page.add_init_script(f"localStorage.setItem('sancak.mapMode','{'atlas' if atlas else '3d'}')")
    page.goto(url+'?quick=1&dev=1&seed=89',wait_until='domcontentloaded')
    page.wait_for_function('window.__sancak?.map && __sancak.g?.player')
    page.evaluate('document.fonts.ready')
    page.wait_for_timeout(1050)
    assert page.evaluate('!!__sancak.map.rig') != atlas
    page.screenshot(path=OUT/(label+'.jpg'))
    at=[page.evaluate(ZOOM,z) for z in [899,900,1500]]
    print(label,'visible',list(map(len,at)),flush=True)
    if old:
        page.close()
        return
    assert at[0]==at[1]==at[2] and at[0]
    assert page.evaluate('''()=>{
        const buttons=[...document.querySelectorAll('.sk-speed')];
        return __sancak.speed===.5 && buttons.length===5 && buttons.every(b=>{
          const r=b.getBoundingClientRect();
          return r.left>=0 && r.right<=innerWidth && document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===b;
        });
    }''')
    for i,rate in enumerate([.5,1,3,8]):
        page.keyboard.press(str(i+1))
        assert page.evaluate('__sancak.speed')==rate
    page.keyboard.press('Space')
    page.evaluate(ZOOM,100)
    page.mouse.move(1,h//2)
    page.wait_for_timeout(800)
    assert page.evaluate('!!__sancak.map.followId')
    page.keyboard.press('Escape')
    page.locator('.sk-edge-pan').select_option('1')
    page.keyboard.press('Escape')
    page.wait_for_timeout(500)
    page.mouse.move(w//2,h//2)
    page.mouse.move(w-1,h//2)
    assert page.evaluate("localStorage.getItem('sancak.edgePan')")=="1"
    page.wait_for_function('!__sancak.map.followId',timeout=6000)
    page.mouse.move(w//2,h//2)
    page.keyboard.press('f')
    page.keyboard.press('1')
    page.keyboard.press('Space')
    if lang=='tr':
        page.evaluate("""()=>{
            const {g,map}=__sancak, p=g.parties[g.player.partyId];
            const lord=Object.values(g.parties).find(x=>x.kind==='lord' && !g.hostile(p,x) && g.heroes[x.leader]?.alive);
            lord.inSettlement=null; lord.x=p.x+.2; lord.y=p.y;
            g.heroes[lord.leader].relation=50;
            window.lordId=lord.id;
            map.onClick({type:'entity',id:lord.id},{});
        }""")
        for text in ['Konuş','er olarak yürümek','Emrindeyim']:
            page.locator('.sk-choice:not(.closing) button').filter(has_text=text).first.click(timeout=6000)
        page.wait_for_function('__sancak.g.player.enlisted && !__sancak.paused && __sancak.g.hour>8.3',timeout=6000)
        page.keyboard.press('Space')
        assert page.evaluate("""()=>{
            const {g,map}=__sancak, p=g.parties[g.player.partyId], lord=g.parties[lordId];
            return p.hidden && !g.player.waiting && p.x===lord.x && p.y===lord.y && map.followId===p.id;
        }""")
        assert page.locator('.sk-stat.food b').inner_text().strip() == 'İaşeli'
        assert not page.locator('.sk-stat.food.warn').count()
        page.screenshot(path=OUT/(label+'-service.jpg'))
        page.keyboard.press('t')
        page.locator('.sk-choice:not(.closing) button').filter(has_text='Yürüyüşe devam').click(timeout=6000)
        page.wait_for_function('!__sancak.paused')
        page.evaluate('__sancak.g.player.enlisted.since-=14')
        page.wait_for_timeout(500)
        page.keyboard.press('t')
        page.locator('.sk-choice:not(.closing) button').filter(has_text='İzin iste').click(timeout=6000)
        page.wait_for_function('!__sancak.g.player.enlisted && __sancak.paused && !__sancak.g.player.waiting')
    assert not errors,errors
    page.close()


def run(browser,root,old):
    ThreadingHTTPServer.request_queue_size=128
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Files,directory=str(root)))
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        for case in [('tr',1920,1080,False),('en',1024,768,True),('tr',844,390,True),('en',360,640,True)]:
            check(browser,f'http://127.0.0.1:{server.server_port}/',old,*case)
    finally:
        server.shutdown()
        server.server_close()


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--baseline',type=Path)
    args=parser.parse_args()
    OUT.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        if args.baseline:
            run(browser,args.baseline,True)
        run(browser,ROOT,False)
        browser.close()
