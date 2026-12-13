# Sancak

**An endless medieval sandbox RPG that runs in your browser.** Raise a band, trade between towns, swear an oath to a ruler or carve out your own realm, marry, raise heirs, and watch a procedurally generated world of kingdoms, clans and lords live on around you.

▶ **Play:** https://theomgdev.github.io/sancak/ (desktop Chrome, Edge or Firefox recommended)

[Türkçe aşağıda](#türkçe)

## What it is

- **An infinite world.** Every campaign grows from a seed. Walk towards the horizon and new kingdoms, cultures, towns and roads appear.
- **A living politics.** Seven original cultures, kingdoms that declare war and make peace, clans that rise, fall and change sides, lords with traits and memories.
- **Turn-based battles.** No reflex combat: battles are fought in phases where you choose tactics, and the ground, weather and time of day matter.
- **Towns you can walk into.** Markets, smiths, taverns with bards and strange visitors, keeps with their lords, back streets at night.
- **Choices with weight.** Honour, mercy and valour change how the world treats you. Lies need more lies. Companions judge what you do.
- **No external assets.** Art, portraits, heraldry, interiors, music and sound are generated in code at runtime.

Sancak is in active development. The interface is Turkish for now; more languages are planned.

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

## Contributing

**Please open a detailed issue before you write code.** Bug reports, balance notes, design ideas and research are all very welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for why issues come first and what a good one looks like.

## Support

If you enjoy Sancak and want to support its development, donation links will be listed here. Supporters who give USD 10 or more receive the commercial-use grant described in the licence.

## Licence

Sancak is **source-available**, not open source in the OSI sense. The licence is the Sancak License 1.0: the [PolyForm Noncommercial 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0) licence plus the Sancak Additional Terms. You may read, run, modify and share it for non-commercial purposes, with attribution, and forks must stay public under the same licence. Commercial use is open to the author, to people with the author's written permission and to supporters who gave USD 10 or more (a personal, non-transferable grant). A fork that earns more than USD 1,000 in a year pays the author 5% of the part above that. Making and sharing videos, streams or guides about playing the game is always fine, even when monetised. The full terms are in [LICENSE](LICENSE). Third-party components keep their own licences, listed in [CREDITS.md](CREDITS.md).

For commercial permission or to report fork revenue, open an issue titled "Licensing" in this repository or contact [theomgdev on GitHub](https://github.com/theomgdev).

---

## Türkçe

**Tarayıcıda çalışan, sonu olmayan bir ortaçağ sandbox RPG'si.** Bir bölük topla, şehirler arasında ticaret yap, bir hükümdara yemin et ya da kendi krallığını kur, evlen, varis yetiştir; çevrende yaşayan, kendiliğinden üretilen krallıklar, hanedanlar ve beylerle dolu bir dünyayı izle.

▶ **Oyna:** https://theomgdev.github.io/sancak/ (masaüstünde Chrome, Edge ya da Firefox önerilir)

### Neler var

- **Sonsuz dünya.** Her sefer bir tohumdan doğar. Ufka yürüdükçe yeni krallıklar, kültürler, şehirler ve yollar belirir.
- **Yaşayan siyaset.** Yedi özgün kültür, savaş açıp barış yapan krallıklar, yükselen ve düşen, taraf değiştiren hanedanlar, huyları ve hafızaları olan beyler.
- **Sıra tabanlı savaş.** Refleks yok: savaşlar safhalar halinde, taktik seçerek yapılır; arazi, hava ve günün saati önemlidir.
- **İçine girilen şehirler.** Çarşılar, demirciler, ozanlı ve tuhaf ziyaretçili meyhaneler, beylerin oturduğu kaleler, gece arka sokakları.
- **Ağırlığı olan seçimler.** Onur, merhamet ve yiğitlik dünyanın sana nasıl davrandığını değiştirir. Yalan yalanı doğurur. Yoldaşların yaptıklarını tartar.
- **Dış kaynak yok.** Resimler, portreler, armalar, iç mekânlar, müzik ve sesler çalışma anında kodla üretilir.

Oyun geliştirilmeye devam ediyor. Arayüz şimdilik Türkçe; başka diller planlanıyor.

> Sancak 18 yaş ve üzeri içindir. Savaş, şiddet, esaret, entrika ve yetişkin temaları içerir; bunlar açık sahnelerle değil, anlatı ve sonuçlarla işlenir.

### Yerelde çalıştırmak

Derleme adımı ya da kurulacak paket yok. Depoyu indirip herhangi bir statik sunucuyla açman yeterli (yukarıdaki komutlara bak). Testler: `node --test tests/*.mjs`.

### Katkı

**Kod yazmadan önce lütfen ayrıntılı bir issue aç.** Hata bildirimleri, denge notları, tasarım fikirleri ve araştırmalar çok değerli. Nedenini ve iyi bir issue'nun nasıl olduğunu [CONTRIBUTING.md](CONTRIBUTING.md) anlatıyor.

### Destek

Sancak'ı seviyor ve gelişimine destek olmak istiyorsan bağış bağlantıları burada yer alacak. 10 ABD doları ya da üzeri destek verenler lisanstaki ticari kullanım iznini alır.

### Lisans

Sancak **kaynağı açık** (source-available) bir projedir; OSI anlamında açık kaynak değildir. Lisans, Sancak Lisansı 1.0'dır: [PolyForm Noncommercial 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0) ile Sancak Ek Koşulları'ndan oluşur. Ticari olmayan amaçlarla okuyabilir, çalıştırabilir, değiştirebilir ve paylaşabilirsin; emeği geçeni anman ve çatallamaları aynı lisansla açık tutman gerekir. Ticari kullanım yazara, yazılı izni olanlara ve 10 ABD doları ya da üzeri bağış yapanlara (kişiye özel, devredilemez) açıktır. Bir yılda 1.000 ABD dolarından fazla kazanan bir çatallama, aşan kısmın %5'ini yazara öder. Oyunun oynanış videoları, yayınları ve rehberleri, para kazandırsa bile her zaman serbesttir. Tüm koşullar [LICENSE](LICENSE) dosyasında.

Ticari izin istemek ya da bir çatallamanın gelirini bildirmek için bu depoda "Licensing" başlıklı bir issue aç ya da [GitHub'da theomgdev](https://github.com/theomgdev) ile iletişime geç.
