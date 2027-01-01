# Sancak · Kalite defteri

[English developer guide](#developer-commands) · [Katkı rehberi](../../CONTRIBUTING_TR.md) · [Çizim atölyesi](../../tools/studio.html)

## Oyuncu yolculukları

[125 bulgu ve düzeltme](journeys.md) ilk açılıştan eski kayıtla sefere dönmeye, görev tekliflerinden pazar işlemlerine, bölük ve hanedan yönetiminden Kodeks aramalarına uzanır.

## Oyuncunun göreceği değişiklikler

Önce kayıt bütünlüğü ve geri alınamayan kararları, ardından ekonomi, görevler, arayüz ve çizimleri inceledik. Örneğin bir lonca ustasının kâr tahmini artık pazardaki malı değiştiremiyor. Bir şehir düşerken kıyısına varırsan liman tekrar denetleniyor. Bir yoldaşın sancağı devralırsa önceki kervan görevi sona eriyor.

| Denetim | Vaka | Örnek |
| --- | ---: | --- |
| [Kayıt, sefer ve denizcilik](campaign.md) | 40 | Yarım rota, iptal edilen kayıt, esir ve varis durumu |
| [Hanedan, şehir hayatı ve meydan](realm.md) | 41 | Veraset, eğitim, turnuva tarihi, yemin ve bağlılık |
| [Ticaret, sefer ve idare](trade.md) | 40 | Atölye dönüşümü, kargo, kapasite ve vekâlet |
| [Görseller, karar ekranları ve Defter](visual.md) | 36 | Odak, taşma, tutarsız bilgi, çadır ve baca yerleşimi |

İlk üç tablodaki 121 senaryonun her biri `d1145cf` üzerinde başarısız olan ayrı bir regresyon testiyle eşleşir. Son tablodaki 36 bulgu tarayıcı denemeleri, geometri ve panel testleri ile kod incelemesini kapsar. Bir test birden fazla görsel koşulu kontrol edebilir. Durum birleşimleri ve ekran tekrarları ayrıca sayılmaz.

## Sorun bulduğunda

1. Tohumu, gün ve saati, dili, seferin eski mi yeni mi olduğunu yaz. Etkilenen ekranda görünen son başarılı işlemi belirt.
2. Tekrar edilebilen en kısa adımları kaydet. Önceki ve sonraki değerler için altın, mal, yaralı veya gün sayısı gibi somut bir ölçü seç.
3. Çizim sorununda aynı tohum, kamera, ekran ölçüsü ve hareket karesini karşılaştır. Oyuncunun özel kayıtlarını paylaşma.
4. Eski davranışı yakalayan testi düzeltmeyle birlikte gönder. Çalıştırdığın kontrolleri ve henüz sınamadığın koşulları belirt.

## Developer commands

Run from the checkout root. The game stays static. The simulation tests only need Node.js 22 or newer. No project dependency install is required for these tests.

| Command | What it checks |
| --- | --- |
| `npm test` | Full Node suite, including module parsing, rendering and campaign rules |
| `npm run test:qa` | Focused QA reproductions, including earlier regression cases |
| `npm run test:visual` | Drawing, terrain geometry, anatomy, ledger and modal controls |
| `npm run test:campaign` | Deterministic campaign actions with a temporary in-memory world |
| `python tools/checkpoints.py` | Buy an heirloom, reload, return from town, delete the test slot. Uses a fresh profile for each storage engine |
| `python tools/archive.py chromium firefox webkit` | Download in each engine. Test cancel, collision, damaged file and transfer from Chromium to fresh profiles under /sancak/. Includes a simulated install prompt and two Chromium tabs |
| `python tools/soundcheck.py` | Check the bilingual mixer, persistence and scene transitions. Render music, ambience and every effect in Chromium, including silence and maximum settings |
| `python tools/soundcheck.py --full --wav` | Add a whole title cycle, all cultures and fallback instruments. Listen to the stereo takes under `test-results/audio/mix/` |
| `python tools/app_icon.py` | Regenerate the three install icons locally with Chromium |
| `python tools/pace.py` | Check sight across the former zoom threshold, all four clock speeds, enlistment and edge controls. Pass `--baseline PATH` for an old checkout. |
| `python tools/creator_grid.py chromium firefox webkit` | Check culture and story rows, titles, bonus alignment and selection at five viewport sizes in both languages. |
| `python tools/ux_input.py` | Reproduce town click-through and creator selection flicker with touch and keyboard. |
| `python tools/notices.py` | Exercise tap-through, swipe, expiry, keyboard and contextual replies. Add `--legacy PATH` for an older campaign. |
| `python tools/gait.py` | Measure planted feet and paused motion on WebGL. |
| `python tools/news_perf.py --days 5` | Compare event, route and autosave costs. Repeat with `--atlas` on the same seed. |
| `node tools/demography.mjs` | Isolate 20 years of household events across seeded realms. This omits war and economy. |
| `python tools/ux_welcome.py` | Create and cancel a character, migrate a save and exercise map controls |
| `python tools/ux_market.py` | Check keyboard, touch, party actions and market prices at narrow widths |
| `python tools/readers.py` | Replay codex history, notices, tab order, clan and treasury in both languages |
| `python tools/ledger.py` | Visit the ledger at three viewport sizes and compare a bilingual island crossing |
| `python tools/ledger.py --legacy test-results/old.json` | Also supply a local pre-ledger serialized fixture for the English desktop pass |
| `python tools/forgecheck.py` | Inspect the smithy, goods, shields and equipment at 1× and 2×. Use `--browser firefox` or `--browser webkit` for the other engines |
| `python tools/proofs.py --all-cultures --motion --label current` | Paint a catalogue with the game renderers. Check weapon and boot connections, gait shadows, tournament framing and transforms |
| `python tools/roomflight.py` | Audit the four edges of cached prop bitmaps, replay the first frame and check scene teardown in all room and culture combinations |
| `python tools/stages.py --lang tr --width 1920 --height 1080` | Chromium scenes, console, layout and frame timing |
| `python tools/mapclose.py --label after --frames 60` | Photograph 21 WebGL campaign views at minimum distance. Collect renderer, triangle counts, draw calls, pending terrain and frame timings |

For Python tools, install [Playwright as described in STAGES](../STAGES.md). Results stay in the ignored `test-results/` directory. Do not commit player saves. After changing scripts or styles run `node tools/stamp.mjs` and include both generated HTML references and `offline.js`.

### Comparing artwork

Install Pillow for the proof sheets (`python -m pip install pillow`). Before editing, run
`python tools/proofs.py --label before --seed 25 --groups arena exchanges rooms`.
Repeat with `--label after` using the same seed, browser and dimensions. Use the same
`--all-cultures` setting both times. Compare the sheets in `test-results/proofs/`
and open the individual PNGs at native scale. The cyan ring in an exchange marks
the calculated impact. Rows depict aggressive, balanced, cautious and special moves.
Columns show left win, clash and right win. The ring is only drawn by this tool.

Run `python tools/artcompare.py before after` to compare matching pairs locally.

For the 3D map, run `python tools/mapclose.py --label before` before editing,
then repeat with `--label after` and compare with
`python tools/artcompare.py --map before after`. A separate checkout can be
selected with `--root PATH`. Each run uses an isolated Chromium context and
stores images and `stats.json` under `test-results/map3d/<label>/`.
The default sun, camera and seed are fixed. The columns and sites are staged
in the real terrain. River crossings use their actual towns and cultures.
For a second angle try `--kinds player caravan castle shrine --cultures desert north --heading 3.4 --hour 18`.
Inspect entrances, contact shadows and props on slopes. Check both sides of
the 48/66 detail thresholds during play. Compare frame delivery on an idle GPU
at the same viewport and refresh rate. The timed interval starts after streaming
and shader warm-up. Add `--orbit --frames 240` to cross detail thresholds in
both directions while turning the camera. Measure startup separately.
Open `test-results/proofs/before-vs-after.html` alongside its two image folders.
Filter by group, step through images with the arrow keys, zoom or use **Perde**
to slide a divider across the same pose. The address fragment selects a drawing.
The two runs must use the same scale and crop for the divider to line up.

`review.json` ranks the largest nearly uniform rectangle per image. Its bounds are
fractions of image width and height, ordered left, top, right, bottom. Check those
areas first, especially where an object seems unfinished. Quiet skies and space
left for text can also rank highly. The ranking never fails a test. Use
`--motion` on a current checkout for the slower raster tests. An older revision
without these painter exports needs an equivalent fixture.

Use `python tools/figurecheck.py --frames 16 --all-cultures` to paint individual
room actors on transparent paper over twelve seconds, alternating left and right.
Check `test-results/figurecheck/` for the first clipped or detached piece per
actor. The mask ignores soft shadows and isolated glints smaller than seven pixels.
Review the same pose in the studio for occlusion by other people and furniture.

Use `python tools/roomflight.py --cycle --seeds 25 739` to check five seconds of
continuous motion per scene at 60 simulation steps per second. Each row in
`test-results/roomflight/` records a reproducible case, prop edge contacts in
top, bottom, left, right order, mean frame difference, largest change and its frame.
Check outliers visually, especially storms where flashes are intentional. Without
`--cycle`, the three samples after the first are frames 37, 244 and 300.
With `--cycle`, 24 different seeds cover all hours for each room and culture.
Use `--width 390 --height 844 --reduced` for a small screen with reduced motion.
Add `--browser firefox` or `--browser webkit` after installing those Playwright
engines to check differences in rasterization. The default engine is Chromium.
These checks include pixel readbacks. Measure frame timing separately with
`stages.py` on an otherwise idle GPU.

### Listening pass

Use `--browser firefox --label firefox` for an independent mix report. A build without Web Audio tests the silent menu path only and prints a skip message. Keep the same playback volume while comparing takes. Start with `aksam-gocu`, then try `marketplace`, `evening`, `storm` and `clash`. The synthetic `maximum` stress case deliberately stacks cues at full gain. Check its numbers before listening.

The columns are sample peak, whole-take RMS, loudest non-overlapping 100 ms RMS and mono fold-down RMS in dBFS. These are digital levels. They cannot predict headphone loudness. A displayed −120 is the reporting floor. Silence checks use exact zero. Offline scheduling bypasses the live voice cap because sources cannot end until the graph starts rendering. The menu pass separately checks the live scheduler, duplicate cues and cleanup after a victory.

The 34-second `strings-reed` take covers the first two phrases before percussion enters. Check its RMS above 3 kHz for excess treble and listen for noise under sustained notes. In a full run, compare `score-only`, each isolated `cover-*` and the corresponding `mix-*` at the same playback level. Cover sounds follow the ambience control. To hear a moving scene, open `?dev=1&cover=camp&seed=25` or `?dev=1&cover=forge&seed=25`, interact once and close any dialog. Check the toast or copper strike against the picture. Still frames and reduced motion use a separate sound clock.

### Reproduce a simulation failure

Use the seed and number of iterations printed with the error. In PowerShell, a longer local run looks like this.

```powershell
$env:QA_SEEDS = '89,202,99'
$env:QA_DAYS = '36'
npm run test:campaign
```

The bot opens a guild and inn, tries round-trip trades and island visits when available, and restores a serialized checkpoint every third iteration. It checks gold, stocks, crew, troop counts, wounds, experience, active sieges and random state. It runs daily updates directly between voyages. Voyages also advance ordinary game hours. Iterations are therefore not a measure of wall time or of hours spent playing. Timing excludes direct browser rendering. Use a physical GPU to evaluate frame delivery.

Install all three Playwright engines for the transfer check with `python -m playwright install chromium firefox webkit`. The standalone flag and native prompt are simulated. Also test a real Home Screen launch on iOS before relying on platform-specific behavior.

Pull requests and pushes to main run the suite, deployment stamp check, short campaign and isolated browser journeys. On CI, `SANCAK_QA_ATLAS=1` selects the in-game atlas for storage, ledger and crossing tests to limit software rendering overhead. The scene checks still use the default map and exercise the Canvas battle fallback. Leave the variable unset locally to test the default map throughout. The weekly run increases the campaign seeds and days. Manual runs and failures retain browser evidence for seven days. A successful CI job does not replace the desktop visual review.

## Campaign time

Run `npm run test:time` to exercise quarter-hour movement, hourly food, daily
listeners, age and save continuity. Override `QA_DAYS` and `QA_SEEDS` for
longer campaigns. Use `npm run test:year` for 365 days on seed 89 or set
`QA_SEEDS=89,99,202` to repeat across three worlds. Each run checks that the
ledger reconciles to the purse, quest expiry runs after the player update,
1 January advances the civil year and the seasons last 92, 92, 91 and 90 days.
Every third day it reloads and compares the date, daylight, ledger and random
state. The player stays in town and varies action durations without buying the
services themselves. Weekly and manually triggered GitHub tests run this year
in a separate job. Use `test:campaign` separately for travel and trade.

Run `python tools/hours.py` for real barber, bath and recovery controls,
cancellation, double input, reduced motion and replayable frames. The contact
sheet is under `test-results/hours/`. Add service costs to `src/sim/time.js`,
use `passage` once after success, and keep animations independent of the
simulation clock. Ship journeys and continuous movement have separate live
drivers. Check the generated Wiki calendar with `node tools/wiki.mjs`.
