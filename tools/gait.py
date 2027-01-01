"""Inspect real campaign strides on the GPU and detect walking during pause.

Run python tools/gait.py with the same Playwright install as tools/stages.py.
An optional --baseline <old checkout> renders comparison plates without checks.
"""
import argparse
import base64
from stages import Files, ROOT, Path, Thread, ThreadingHTTPServer, partial, sync_playwright


PROBE = """async ({kind, reverse}) => {
  const T = await import('/src/vendor/three.module.js');
  const {PartyLayer} = await import('/src/render/parties.js');
  const {getAtlasTexture} = await import('/src/render/textures.js');
  const {createCommonUniforms} = await import('/src/render/shaders.js');
  const r = new T.WebGLRenderer({antialias:true});
  const gl = r.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  const scene = new T.Scene(), env = createCommonUniforms();
  scene.background = new T.Color(0x857a63);
  env.uCloudCover.value = 0;
  const layer = new PartyLayer(scene, env, getAtlasTexture(), () => 0);
  const p = {kind, id:'gait-89', x:0, y:0, heading:reverse ? Math.PI : 0,
             color:'#a2381e', culture:'steppe', size:4, moving:true};
  layer.setList([p]);
  const e = layer.entries.get(p.id);
  const camera = new T.OrthographicCamera(-1.6,1.6,.6,-.6,.01,10);
  r.setSize(720,270);
  const sheet = document.createElement('canvas'), ctx = sheet.getContext('2d');
  sheet.width = 1440; sheet.height = 270 * 6;
  const frame = (speed, count) => {
    for(let i=0;i<count;i++) {
      p.x += (reverse ? -1 : 1) * speed / 60;
      env.uTime.value += 1/60;
      layer.setList([p]); layer.update(1/60,16);
    }
    // The standard and ring have independent idle animations. Isolate the mesh.
    if (e.banner) e.banner.visible = false;
    e.ring.visible = false;
    camera.position.set(e.x,.85,6); camera.lookAt(e.x,.41,0);
    r.render(scene,camera);
  };
  let first, moving = false;
  for (let i=0;i<10;i++) {
    const laden = kind === 'caravan' || kind === 'villager';
    frame(5,i===0 ? 60 : laden ? 6 : 4);
    if (!i) first = r.domElement.toDataURL();
    if (i===2) moving = first !== r.domElement.toDataURL();
    ctx.drawImage(r.domElement,i%2*720,Math.floor(i/2)*270);
  }
  frame(0,120);
  ctx.drawImage(r.domElement,0,1350);
  const paused = r.domElement.toDataURL();
  frame(0,13);
  ctx.drawImage(r.domElement,720,1350);
  const still = paused === r.domElement.toDataURL();
  // Film one real hoof or boot from a stationary camera. At a walk the
  // body advances by 144 pixels while the supporting foot stays planted.
  let slip = null;
  if (e.mat.uniforms.uGait) {
    frame(.3,60);
    const geo = e.mesh.geometry.clone(), {position:pos, aAnim:anim} = geo.attributes;
    const indices = [], source = geo.index.array;
    let phase, center;
    for (let i=0;i<source.length;i+=3) {
      const v = source[i];
      if (anim.getW(v)!==1 || anim.getZ(v)<=0 || (phase && phase!==anim.getY(v))) continue;
      if (Math.max(pos.getY(v),pos.getY(source[i+1]),pos.getY(source[i+2]))>.038) continue;
      phase = anim.getY(v); center = pos.getX(v);
      indices.push(v,source[i+1],source[i+2]);
    }
    if (!indices.length) throw Error('No supporting foot for '+kind);
    geo.setIndex(indices);
    const foot = new T.Mesh(geo,e.mat), probe = new T.Scene();
    foot.matrixAutoUpdate = false;
    probe.add(foot);
    const x = e.x + (reverse ? -1 : 1)*(center+e.geo.offsetX)*layer.scale;
    const lens = new T.OrthographicCamera(-.25,.25,.09,-.09,.01,10);
    lens.position.set(x,.015,3); lens.lookAt(x,.015,0);
    const stance = (4-.12-(phase+e.mat.uniforms.uPhase.value)/(2*Math.PI))%1;
    e.mat.uniforms.uGait.value.x = stance;
    const bounds = () => {
      foot.matrix.copy(e.mesh.matrixWorld);
      foot.matrixWorldNeedsUpdate = true;
      r.render(probe,lens);
      const row = new Uint8Array(720*4);
      gl.readPixels(0,135,720,1,gl.RGBA,gl.UNSIGNED_BYTE,row);
      const lit = [];
      for(let i=0;i<720;i++) if (row[i*4]) lit.push(i);
      if(!lit.length || lit[0]===0 || lit.at(-1)===719) throw Error('Lost foot in '+kind);
      return [lit[0],lit.at(-1)];
    };
    const start = bounds();
    frame(.3,20);
    slip = Math.max(...bounds().map((v,i)=>Math.abs(v-start[i])));
    // Negative control: replaying the first pose must drag it with the body.
    e.mat.uniforms.uGait.value.x = stance;
    if (Math.abs(Math.abs(bounds()[0]-start[0])-144)>1) throw Error('Invalid gait control');
    geo.dispose();
  }
  const error = gl.getError() || gl.isContextLost();
  layer.dispose(); r.dispose(); r.forceContextLoss();
  return {gpu, still, moving, slip, error, sheet:sheet.toDataURL()};
}"""


def run(pw, root, baseline):
    dest = ROOT/'test-results'/'gait'/('before' if baseline else 'after')
    dest.mkdir(exist_ok=True, parents=True)
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Files, directory=str(root))) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(args=['--enable-gpu'])
        errors = []
        try:
            for width, height, lang, kind in [(1920,1080,'tr','player'), (1024,768,'en','caravan'),
                                              (420,800,'tr','wolves'), (1920,1080,'en','villager'),
                                              (1024,768,'tr','fugitive')]:
                page = browser.new_page(viewport=dict(width=width,height=height), locale=lang,
                                        reduced_motion='reduce' if width < 1100 else 'no-preference')
                page.on('pageerror', lambda err: errors.append(str(err)))
                page.on('console', lambda msg: errors.append(msg.text) if msg.type=='error' else None)
                page.add_init_script(f"localStorage.setItem('sancak.lang','{lang}')")
                page.goto(f'http://127.0.0.1:{server.server_port}/tools/studio.html')
                result = page.evaluate(PROBE, dict(kind=kind, reverse=lang=='en'))
                png = base64.b64decode(result.pop('sheet').split(',')[1])
                (dest/f'{kind}.png').write_bytes(png)
                print(kind, result, flush=True)
                if result['error'] or not result['moving'] or (not baseline and
                        (not result['still'] or result['slip'] is None or result['slip'] > 1)):
                    errors.append(kind)
                page.close()
            if errors:
                raise RuntimeError(errors)
        finally:
            browser.close()
            server.shutdown()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--baseline', type=Path)
    args = parser.parse_args()
    with sync_playwright() as pw:
        if args.baseline:
            run(pw, args.baseline, True)
        run(pw, ROOT, False)
