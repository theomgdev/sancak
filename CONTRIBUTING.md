# Contributing to Sancak

[Türkçe aşağıda](#türkçe)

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

## Translations

Sancak is written in Turkish. Other languages are dictionaries in `src/i18n/`, keyed by the Turkish text itself, so a line that is not translated yet simply shows in Turkish.

1. Run `node tools/i18n-missing.mjs en` (or your language code) to see what is missing, file by file.
2. Add lines to `src/i18n/en.js`: the Turkish text exactly as it is in the code, then your translation. Keep any `{placeholders}`.
3. For a new language, copy `en.js` to `xx.js`, add it to `LANGS` and `DICTS` in `src/i18n/index.js`.
4. Texts built with `${…}` in the code cannot be matched; open an issue naming them, or wrap them as `t('… {name} …', { name })`.

Translations are very welcome as pull requests, since they touch no game logic.

## Licence of contributions

By opening a pull request you confirm that you have the right to submit the code, and you agree that your contribution is licensed under the project's [LICENSE](LICENSE). Because the licence lets the author grant commercial permissions, you also grant the author a perpetual, worldwide, royalty-free right to use, modify and relicense your contribution as part of Sancak, including commercially. Your name stays in the history and in the credits.

---

## Türkçe

Yardım etmek istediğin için teşekkürler. Yapabileceğin en faydalı şey **ayrıntılı bir issue açmak**. Pull request'ler de memnuniyetle karşılanır ama lütfen önce bir issue ile başla.

### Neden önce issue?

- **Sistemler birbirine sıkı bağlı.** Onur ücretleri, savaş fiyatları değiştirir; bir yalan haftalar sonra başka bir diyarda ortaya çıkabilir. Bir yerdeki küçük değişiklik başka yerde dengeyi bozabilir. Önce konuşmak, birleştirilemeyecek kod yazmanı önler.
- **Her şeyi tek kişi inceliyor.** Açık bir issue birkaç dakikada okunur. Bağlamı olmayan büyük bir pull request saatler sürebilir ve uzun süre bekleyebilir.
- **Oyunun bir sesi var.** İsimler, metinler ve görünüm bir stil rehberine uyar. Issue, sözcüklerden önce fikirde anlaşmamızı sağlar.
- **İyi bir bildirim zaten bir katkıdır.** Sorun tam anlatıldığında çoğu düzeltmeyi yazmak daha hızlıdır.

### İyi bir issue

**Hatalar:** ne yaptın, ne bekledin, ne oldu ve ne sıklıkla oluyor. Tarayıcını ve işletim sistemini, görebiliyorsan seferin tohumunu, bir ekran görüntüsünü ya da konsolda kırmızı bir şey varsa çıktısını ekle.

**Fikirler ve denge:** yalnızca mekaniği değil, istediğin deneyimi anlat. Oyuncu ne hissedecek, neye karar verecek? Mevcut hangi sistemlere dokunuyor? Neyi yorucu ya da istismar edilebilir yapabilir? Tarih, başka oyunların tasarım tartışmaları ya da mod toplulukları kaynak olarak memnuniyetle karşılanır; ama Sancak başka bir oyunun isimlerini, resimlerini, metinlerini ya da dosyalarını asla kopyalamaz.

Lütfen önce mevcut issue'lara bak ve her issue'da tek bir konu tut.

### Pull request'ler

Konuşulmuş bir issue'yu kodlamak istersen: derleme adımı ve yeni npm paketi yok; değişikliği tek bir issue'ya odakla; oyun mantığı için `tests/` altına test ekle ve `node --test tests/*.mjs` çalıştır; tüm içerik özgün olsun.

**Yapay zekâ destekli kod**, güncel bir öncü modelle üretilmişse, bir insan her satırını okuyup test etmişse ve pull request bunu belirtiyorsa kabul edilir. Elle yazmışsın gibi sorumluluğu sende.

### Katkıların lisansı

Pull request açarak kodu gönderme hakkın olduğunu ve katkının projenin [LICENSE](LICENSE) dosyasındaki lisansla lisanslandığını kabul edersin. Lisans yazarın ticari izin verebilmesine dayandığından, yazara katkını Sancak'ın parçası olarak ticari amaçlar dahil kullanma, değiştirme ve yeniden lisanslama konusunda süresiz, dünya çapında ve bedelsiz bir hak da tanırsın. Adın geçmişte ve emeği geçenler listesinde kalır.
