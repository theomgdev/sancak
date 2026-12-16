# Sancak

[Player handbook](https://github.com/theomgdev/sancak/wiki/English) · [Community](https://github.com/theomgdev/sancak/discussions) · [Code map](https://github.com/theomgdev/sancak/wiki/Kod)

[**Play in your browser**](https://theomgdev.github.io/sancak/) · [How the world works](https://theomgdev.github.io/projects/sancak/) · [Türkçe](README_TR.md)

[![Sancak title screen with a mountain citadel at sunset](docs/gallery/sancak.jpg)](https://theomgdev.github.io/sancak/)

Start with a small company at a town gate. Take wool to the next market, back a claimant in a restless province or follow a rumour to a ruined sanctuary. A generation later, your heir will live with your decisions.

Sancak is a single-player medieval sandbox RPG inspired by Anatolia. It runs in JavaScript and WebGL, with an illustrated atlas available on devices without WebGL. No install or account required. Campaigns stay in your browser profile.

| Gelanburg on the river | Dotekkent after sunset |
| --- | --- |
| ![A bridge at Gelanburg](docs/gallery/gelanburg.jpg) | ![Lamplight on the wooden walls of Dotekkent](docs/gallery/dotekkent.jpg) |

Press **H** to pause and hide the interface, **M** for the atlas and **F** to find your company again. For the best view, use a desktop browser.

Press **B** to open the house ledger. Promote a veteran to companion, establish an endowment or plan your first island crossing from Harbours. **J** opens the chronicle directly.

## Installation and campaign backups

**Add Sancak** lets you launch the game in a separate window on supported devices. Installation is optional. Open online once and check **Backups → Ready to play offline**. The entire game is cached, including lazy scenes. The game includes its typefaces. Updates take effect after all game windows close. Clearing site data removes the offline copy and saves. Safari and the installed app in particular may use separate storage.

1. Before installing or taking a long break, use **Backups** → **Download .sancak**. During play, **Settings** → **Backups** exports your live progress.
2. Check that the download finished. If changing devices, transfer the file yourself.
3. On the destination title screen, use **Backups** → **Choose file**. Check the hero, clan, day and seed. **Add as new campaign** always creates a separate save.

There is no cloud sync. Keep your own file outside the browser in case site data is cleared. Backups are unencrypted. Transfer requires HTTPS or localhost.

## What it is

- **An infinite world.** Every campaign grows from a seed. Walk towards the horizon and new kingdoms, cultures, towns and roads appear.
- **A living politics.** Seven original cultures, kingdoms that declare war and make peace, clans that rise, fall and change sides, lords with traits and memories.
- **Turn-based battles.** No reflex combat: battles are fought in phases where you choose tactics, and the ground, weather and time of day matter.
- **Towns you can walk into.** Markets, smiths, taverns with bards and strange visitors, keeps with their lords, back streets at night.
- **Choices with weight.** Honour, mercy and valour change how the world treats you. Lies need more lies. Companions judge what you do.
- **Procedural runtime assets.** Art, portraits, heraldry, interiors, music and sound are generated in code at runtime (typography uses local WOFF2 files with system serif fallbacks).

Sancak is in active development. The interface is in Turkish and English (beta); more languages are welcome.

> Sancak is rated 18+. It deals with war, violence, captivity, intrigue and adult themes. These are told through narration and consequences, never through explicit scenes.

## Running it locally

There is no build step and no package to install.

```sh
git clone https://github.com/theomgdev/sancak.git
cd sancak
python3 -m http.server 8000   # any static file server works
# open http://localhost:8000
```

Tests use Node's built-in runner (Node 20 or newer):

```sh
node --test tests/*.mjs
```

Run `npm run test:visual` for a quick check of character poses, portraits, town interiors, battle framing and settlement geometry. The optional [Chromium scene checks](docs/STAGES.md) capture both languages and check for overlapping controls.

The [drawing studio](https://theomgdev.github.io/sancak/tools/studio.html) lets you step through tournament poses, compare a face at different ages or change the light in a tavern. Share the URL to reproduce the scene. The studio controls are in Turkish.

## Contributing

[QA handbook and regression reports](docs/qa/README.md#developer-commands) · [Community guidelines](CODE_OF_CONDUCT.md#sancak-community-guidelines)

Run `npm run test:campaign` to replay trade, island crossings and checkpoint recovery across seeded worlds. The bot uses temporary worlds and leaves browser saves alone.

**Please open a detailed issue before you write code.** Bug reports, balance notes, design ideas and research are all very welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for why issues come first and what a good one looks like.

## Support

If you enjoy Sancak and want to support its development, see the project repository on GitHub for ways to contribute or request a commercial-use grant as described in the licence.

## Licence

Sancak is **source-available**, not open source in the OSI sense. The licence is the Sancak License 1.0: the [PolyForm Noncommercial 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0) licence plus the Sancak Additional Terms. You may read, run, modify and share it for non-commercial purposes, with attribution, and forks must stay public under the same licence. Commercial use is open to the author, to people with the author's written permission and to supporters who gave USD 10 or more (a personal, non-transferable grant). A fork that earns more than USD 1,000 in a year pays the author 5% of the part above that. Making and sharing videos, streams or guides about playing the game is always fine, even when monetised. The full terms are in [LICENSE](LICENSE). Third-party components keep their own licences, listed in [CREDITS.md](CREDITS.md).

For commercial permission or to report fork revenue, open an issue titled "Licensing" in this repository or contact [theomgdev on GitHub](https://github.com/theomgdev).
