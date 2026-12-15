# Contributing to Sancak

**English** · [Türkçe](CONTRIBUTING_TR.md)

Thank you for wanting to help. The most useful thing you can do is **open a detailed issue**. Pull requests are welcome too, but please start with an issue.

## Why issues come first

- **The systems are tightly linked.** Honour changes wages, war changes prices, a lie can surface weeks later in another realm. A small change in one place can break the balance somewhere else. Talking it through first saves you from writing code that cannot be merged.
- **One maintainer reviews everything.** A clear issue takes minutes to read. A large pull request with no context can take hours, and may wait a long time.
- **The game has a voice.** Names, texts and the look follow a style guide ([docs/STYLE.md](docs/STYLE.md)). An issue lets us agree on the idea before the wording.
- **A good report is already a contribution.** Many fixes are faster for the maintainer to write once the problem is precisely described.

## A good issue

**Bugs:** what you did, what you expected, what happened instead, and how often. Add your browser and operating system, the campaign seed if you can see it, and a screenshot or the browser console output if anything is red there.

**Ideas and balance:** describe the experience you want, not only the mechanic. What would the player feel or decide? Where does it touch existing systems (economy, honour, war, companions)? What could make it tiring or exploitable? References to history, other games' design discussions or modding communities are welcome, but Sancak never copies another game's names, art, texts or assets.

Please search existing issues first and keep one topic per issue.

## Pull requests

If an issue has been discussed and you want to implement it:

- Plain ES modules, **no build step and no new npm packages**. Add a dependency only after discussing it.
- Keep the change focused on one issue and link it.
- Add or update tests under `tests/` for game logic, and run `node --test tests/*.mjs`.
- Modules that touch the DOM or canvas must still import in Node without crashing.
- All content must be original. Do not add images, audio, names or text taken from other games or works.
- User-facing text follows the existing tone: plain words, short sentences, no key hints in titles.
- To try a screen quickly, open the game with `?dev=1&quick=1`. Then F9 grants the nearest town and gold, F8 swears you to the nearest kingdom with influence, and F7 steps into the nearest village.

**AI-assisted code** is accepted when it was produced with a current frontier model, a human has read and tested every line, and the pull request says so. You are responsible for it as if you wrote it by hand.

## Checking a visual change

Capture the same seed, time, camera angle and viewport before and after the change. For moving figures, include a frame between poses. Record the language, browser zoom, graphics device and reduced motion setting. Crops help with small details. Include a full frame so reviewers can spot changes elsewhere.

Run `npm run test:visual` for pose, projection and geometry checks. The normal test suite also runs these on every pull request. For browser checks, install Python Playwright and its Chromium, then run `python tools/stages.py --quick` and `python tools/stages.py --quick --width 1024 --height 768 --lang en --reduced`. [The scene guide](docs/STAGES.md) covers optional Canvas fallback checks and timing. Keep the generated files in `test-results/`.

## Translations

Sancak is written in Turkish. Other languages are dictionaries in `src/i18n/`, keyed by the Turkish text itself, so a line that is not translated yet simply shows in Turkish.

1. Run `node tools/i18n-missing.mjs en` (or your language code) to see what is missing, file by file.
2. Add lines to `src/i18n/en.js`: the Turkish text exactly as it is in the code, then your translation. Keep any `{placeholders}`.
3. For a new language, copy `en.js` to `xx.js`, add it to `LANGS` and `DICTS` in `src/i18n/index.js`.
4. Texts built with `${…}` in the code cannot be matched; open an issue naming them, or wrap them as `t('… {name} …', { name })`.

Translations are very welcome as pull requests, since they touch no game logic.

## Licence of contributions

By opening a pull request you confirm that you have the right to submit the code, and you agree that your contribution is licensed under the project's [LICENSE](LICENSE). As section A8 of the licence says, you also grant the author a perpetual, worldwide, royalty-free right to use, modify and relicense your contribution as part of Sancak, including commercially. Your name stays in the history and in the credits.
