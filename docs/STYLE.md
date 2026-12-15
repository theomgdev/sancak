# Sancak — visual & audio direction

Sancak is an original medieval sandbox RPG (genre: Mount&Blade-like, but its own world, names and look).
Do NOT copy any commercial game's names, art, UI look, music or assets.

## Mood
"Illuminated chronicle at candlelight." Ink, vellum, oxblood, verdigris, tarnished gold.
Grounded and tactile: paper grain, ink bleed, wax seals, stitched leather, brass rivets.
Avoid generic "AI" look: no purple/orange gradients, no glassmorphism, no neon glow, no emoji icons,
no rounded-pill buttons everywhere. Prefer hard-cut corners, engraved lines, small caps, hand-drawn feel.

## Palette (CSS variables in css/base.css)
--ink:#15130f (near-black warm)   --ink-2:#221e18   --ink-3:#2f2a22
--vellum:#e9dfc6  --vellum-2:#d8cba9  --vellum-dim:#a89a7a
--oxblood:#7a1f1f  --oxblood-hi:#a33a2a
--verdigris:#3f6f63  --verdigris-hi:#5f9a86
--gold:#b8903e  --gold-hi:#e0bd6a
--steel:#7d8a8f   --azure:#2e4a6b
Text on dark: var(--vellum). Text on vellum: var(--ink).

## Type
Headings use var(--display), Cormorant SC with EB Garamond and Georgia fallbacks.
Body uses var(--text), EB Garamond with Georgia and Times New Roman fallbacks.
Check Turkish small caps after fonts load. Keep the dot in “İzci” and distinguish “ı” from “i” in “Kılıç” and “Birlik”. Follow the Turkish overrides in css/base.css.
Numbers: tabular figures (font-variant-numeric: tabular-nums).

## Cultures (src/data/cultures.js)
steppe (horse lords, felt yurts, hijaz modes), north (sea raiders, turf halls), west (feudal knights, slate roofs),
desert (emirates, flat roofs, courtyards), empire (old imperial, tiled roofs, mosaics), forest (wooden princedoms, thatch),
highland (clans, stone & thatch, pentatonic). Each culture has `colors` (4 hex) used for clothing/banners.

## Rendering conventions
- Canvas modules must handle devicePixelRatio and resize.
- Everything procedural must be deterministic from a seed (use src/core/rng.js RNG / hash).
- Cache expensive renders (portraits, banners) by key.
- Respect `prefers-reduced-motion` minimally (fewer particles).
