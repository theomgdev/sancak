"""Profile isolated campaign news, hourly route planning and midnight autosaves.

Run with Python Playwright and Chromium. Pass --root PATH for an earlier checkout,
--atlas to isolate CPU work from WebGL, and --stress to start each sample at
23:57 (first-tick AI planning, a delayed war report and a save on one frame).
Reports are inclusive main-thread milliseconds, not universal frame budgets.
"""
import argparse
import json
from pathlib import Path
from statistics import median

from stages import Files, ROOT, SEED, Thread, partial, ThreadingHTTPServer, sync_playwright, prepare_journey

PROBE = """async ({days,stress}) => {
  const c=window.__sancak, {g,sim,map}=c;
  const {listCampaigns,loadGame}=await import('./src/sim/save.js');
  c.paused=true;
  const rows=[];
  let row={};
  function wrap(target,key) {
    const fn=target[key];
    target[key]=function(...args) {
      const record=row, t=performance.now();
      try { return fn.apply(this,args); }
      finally {
        const cost=performance.now()-t;
        record[key]=(record[key]||0)+cost;
        if(key==='find') {
          record.paths=(record.paths||0)+1;
          record.maxPath=Math.max(record.maxPath||0,cost);
        }
      }
    };
  }
  const frame=()=>new Promise(requestAnimationFrame);
  await document.fonts.ready;
  if(!await c.save()) throw Error('Initial campaign save failed');
  for(const key of ['hourly','daily','think','politics','life','spawnTraffic','economy','declareWar','moveAll']) wrap(sim,key);
  for(const key of ['setSettlements','update','render']) wrap(map,key);
  for(const key of ['deliverNews','notify','ensureRealmsAround']) wrap(g,key);
  wrap(sim.pf,'find');
  wrap(JSON,'stringify');
  const emit=g.emit.bind(g);
  g.emit=function(k,...args){
    if(k!=='day') return emit(k,...args);
    const t=performance.now();
    try{return emit(k,...args);}finally{ row.dayEvents=performance.now()-t; }
  };
  for(let i=0;i<10;i++) await frame();
  const k=Object.values(g.kingdoms)[0];
  const text='Sınırda savaş başladı!';
  for(let i=0;i<days;i++) {
    row={day:g.day,control:true};
    g.notify(text,'war',{type:'kingdom',id:k.id},true);
    await frame();
    rows.push(row);
    if(stress) g.hour=23.95;
    const day=g.day;
    (g.player.news ||= []).push({text,kind:'war',ref:{type:'kingdom',id:k.id},at:day+1,day});
    for(let h=0;g.day===day;h++) {
      if(h>=24) throw Error('Did not reach midnight');
      row={day,hour:Math.floor(g.hour)};
      const t=performance.now();
      const interrupt=sim.advance(Math.floor(g.hour)+1-g.hour);
      if(interrupt) throw Error('Unexpected encounter '+JSON.stringify(interrupt));
      row.tick=performance.now()-t;
      await frame();
      row.nextFrame=performance.now()-t;
      rows.push(row);
    }
    // Don't let synthetic time compression coalesce two midnight writes.
    // Wait on the real save index without issuing another save.
    row={};
    for(let j=0;;j++) {
      if(j>200) throw Error('Midnight save failed');
      const current=(await listCampaigns()).find(x=>x.id===g.player.campaignId);
      if(current?.day===g.day) break;
      await frame();
    }
  }
  const saved=await loadGame(g.player.campaignId);
  if(saved?.day!==g.day || !saved.notices.some(n=>n.day===g.day && n.text.includes(text)))
    throw Error('Midnight save did not retain the war report');
  return {rows, settlements:Object.keys(g.settlements).length,parties:Object.keys(g.parties).length,
          seed:g.seed,renderer:map.constructor.name,slow:window.__slow,errors:window.__errors};
}"""


def run(args):
    errors = []
    ThreadingHTTPServer.request_queue_size = 128
    files = partial(Files, directory=str(args.root))
    with ThreadingHTTPServer(('127.0.0.1', 0), files) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(headless=True, args=['--enable-gpu'])
        try:
            page = browser.new_page(viewport=dict(width=1280, height=720))
            prepare_journey(page, 'tr', errors, 'news')
            if args.atlas:
                page.add_init_script("localStorage.setItem('sancak.mapMode','atlas')")
            page.goto(f'http://127.0.0.1:{server.server_port}/?quick=1&dev=1&seed={SEED}',
                      wait_until='domcontentloaded')
            page.wait_for_function('window.__sancak?.g?.player && __sancak.map')
            result = page.evaluate(PROBE, dict(days=args.days, stress=args.stress))
            assert not errors and not result['errors'], (errors, result['errors'])
            assert result['seed'] == SEED
            return result
        finally:
            browser.close()
            server.shutdown()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=ROOT)
    parser.add_argument('--days', type=int, default=5)
    parser.add_argument('--atlas', action='store_true')
    parser.add_argument('--stress', action='store_true')
    args = parser.parse_args()
    if args.days < 1:
        parser.error('--days must be positive')
    result = run(args)
    rows = result['rows']
    days = [r for r in rows if 'dayEvents' in r]
    assert len(days) == args.days and all('deliverNews' in r for r in days)
    out = ROOT / 'test-results' / 'news-perf'
    out.mkdir(parents=True, exist_ok=True)
    name = f"{args.root.resolve().name}-{result['renderer']}-{'stress' if args.stress else 'hourly'}.json"
    (out / name).write_text(json.dumps(result, indent=2), encoding='utf8')
    print(name, result['settlements'], 'settlements', result['parties'], 'parties')
    print('Control notification max %.1f ms' % max(r['notify'] for r in rows if r.get('control')))
    print('Heaviest tick', {k: round(v, 1) for k, v in max(rows, key=lambda r: r.get('tick', 0)).items()})
    print('Midnight median', {k: round(median(r.get(k, 0) for r in days), 1)
          for k in ['tick', 'daily', 'dayEvents', 'stringify', 'deliverNews', 'find', 'nextFrame']})
