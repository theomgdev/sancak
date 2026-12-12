# Shared rules for parallel module work
- Repo: /home/user/sancak. Plain ES modules, NO build step, NO npm packages. three.js: import * as THREE from '../vendor/three.module.js' (r187, WebGL2).
- Read first: docs/STYLE.md, src/core/rng.js, src/core/noise.js, src/data/cultures.js, src/world/worldgen.js.
- Write ONLY the files assigned to you. Do not modify other files. Do not git commit or push.
- Never call any mcp__hearthbot__ tools. Do not install or download anything.
- There is NO browser here: you cannot render. Write careful, defensive code. Test pure logic with node,
  e.g. node --input-type=module -e "import('/home/user/sancak/src/....js').then(m=>...)".
  DOM/Canvas modules must import in Node without crashing (guard typeof document / window at call time, not import time).
- Player-facing text in Turkish. All content original (no Mount&Blade/Bannerlord names, art, UI look, music).
- Quality bar: make a player say "wow" — rich detail, tasteful polish, smooth 60 fps, deterministic from seeds.
- Finish with a concise summary (<400 words): exact exports & signatures, integration notes, known gaps.
