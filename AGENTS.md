# Sancak

Sancak runs as static ES modules. Serve the checkout over HTTP with
`python -m http.server 8000 --bind 127.0.0.1` or use `npm start` after installing
the development server dependencies. Keep the deployed game playable without
Node, a build pipeline or third-party services.

## Visual changes

- Reproduce the defect with a fixed seed, viewport, language and animation
  frame. Save before and after images under the ignored `test-results/` directory.
- Trace the defect to the shared painter or pose calculation. Inspect other
  actions, rooms and costumes that use it, including mirrored and occluded
  figures. Sample the full motion cycle and add a regression for the shared
  cause. For room figures, use the studio joint overlay and also check the
  unmarked artwork for gaps around the neck, wrists and held objects.
- Open [the drawing studio](tools/studio.html) via the local server. Share a URL
  with the same pose, room or face. Check contact with the ground, both sides
  of a pose, overlapping layers, and transitions between keyframes.
- Preserve original, procedural artwork and the Anatolian setting. Reuse the
  existing palettes, motifs and type variables in [STYLE](docs/STYLE.md).
  Isolate visual randomness from the simulation. Cache static layers and
  release listeners, canvases and GPU resources when scenes close.
- Review desktop first, including 1920×1080 and 1024×768. Check narrow widths,
  reduced motion and the Canvas fallback for affected screens. Verify Turkish
  and English after fonts load. Check dotted and dotless I, long names, keyboard
  focus and the actual clickable area.

## Verification

- For cross-system fixes, reproduce the original failure on an isolated fixture,
  then check the next day and a save/load round trip. Cover another caller of
  the same logic. For balance changes compare actual gold, stock and experience
  with displayed costs, including cancellation and repeated clicks.
- See [the QA handbook](docs/qa/README.md#developer-commands) for seeded
  campaigns, real browser storage tests and keyboard/viewport checks. Keep
  personal saves and local screenshots under the ignored test-results directory.

- Run `npm run test:visual` for drawing and geometry regressions and `npm test`
  for the full suite. Add a small reproducer for each invariant you fix.
- Use `python tools/stages.py --quick` for Chromium screenshots and layout
  assertions. See [STAGES](docs/STAGES.md) for optional Playwright setup and
  frame timing. Inspect images and the browser console. State which devices,
  renderers and languages were actually exercised.
- For campaign UI changes, check both fresh starts and older saves in an isolated
  browser profile. Keep the player's saves intact.
- After edits to game scripts or styles, run `node tools/stamp.mjs` and include
  the updated references in `index.html` and `tools/studio.html`. Review
  `git diff --check` before commit.
