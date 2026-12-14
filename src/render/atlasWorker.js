// Module worker: paints parchment atlas tiles off the main thread.
import { World } from '../world/worldgen.js';
import { paintTile } from './atlasTiles.js';

let world = null;
self.onmessage = (e) => {
  const m = e.data;
  if (m.type === 'init') { world = new World(m.seed); return; }
  if (m.type === 'bridges' && world) { world.setBridgesOut(m.out); return; }
  if (m.type === 'tile' && world) {
    const { px, glyphs } = paintTile(world, m.tx, m.ty, m.L);
    self.postMessage({ type: 'tile', key: m.key, gen: m.gen, px, glyphs }, [px.buffer]);
  }
};
