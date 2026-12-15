# Sancak'a katkı

[English](CONTRIBUTING.md) · **Türkçe**

Yardım etmek istediğin için teşekkürler. Yapabileceğin en faydalı şey **ayrıntılı bir issue açmak**. Pull request'ler de memnuniyetle karşılanır ama lütfen önce bir issue ile başla.

## Neden önce issue?

- **Sistemler birbirine sıkı bağlı.** Onur ücretleri, savaş fiyatları değiştirir; bir yalan haftalar sonra başka bir diyarda ortaya çıkabilir. Bir yerdeki küçük değişiklik başka yerde dengeyi bozabilir. Önce konuşmak, birleştirilemeyecek kod yazmanı önler.
- **Her şeyi tek kişi inceliyor.** Açık bir issue birkaç dakikada okunur. Bağlamı olmayan büyük bir pull request saatler sürebilir ve uzun süre bekleyebilir.
- **Oyunun bir sesi var.** İsimler, metinler ve görünüm bir stil rehberine uyar ([docs/STYLE.md](docs/STYLE.md)). Issue, sözcüklerden önce fikirde anlaşmamızı sağlar.
- **İyi bir bildirim zaten bir katkıdır.** Sorun tam anlatıldığında çoğu düzeltmeyi yazmak daha hızlıdır.

## İyi bir issue

**Hatalar:** ne yaptın, ne bekledin, ne oldu ve ne sıklıkla oluyor. Tarayıcını ve işletim sistemini, görebiliyorsan seferin tohumunu, bir ekran görüntüsünü ya da konsolda kırmızı bir şey varsa çıktısını ekle.

**Fikirler ve denge:** yalnızca mekaniği değil, istediğin deneyimi anlat. Oyuncu ne hissedecek, neye karar verecek? Mevcut hangi sistemlere dokunuyor (ekonomi, onur, savaş, yoldaşlar)? Neyi yorucu ya da istismar edilebilir yapabilir? Tarih, başka oyunların tasarım tartışmaları ya da mod toplulukları kaynak olarak memnuniyetle karşılanır; ama Sancak başka bir oyunun isimlerini, resimlerini, metinlerini ya da dosyalarını asla kopyalamaz.

Lütfen önce mevcut issue'lara bak ve her issue'da tek bir konu tut.

## Pull request'ler

Konuşulmuş bir issue'yu kodlamak istersen:

- Düz ES modülleri; **derleme adımı ve yeni npm paketi yok**. Bir bağımlılığı ancak konuştuktan sonra ekle.
- Değişikliği tek bir issue'ya odakla ve ona bağlantı ver.
- Oyun mantığı için `tests/` altına test ekle ya da güncelle ve `node --test tests/*.mjs` çalıştır.
- DOM'a ya da canvas'a dokunan modüller de Node'da çökmeden içe aktarılabilmeli.
- Bütün içerik özgün olmalı. Başka oyunlardan ya da eserlerden alınmış resim, ses, isim ya da metin ekleme.
- Oyuncunun gördüğü metinler mevcut tonu izler: sade sözcükler, kısa cümleler, başlıklarda tuş ipucu yok.
- Bir ekranı hızlıca denemek için oyunu `?dev=1&quick=1` ile aç. F9 en yakın şehri ve altın verir, F8 seni etki puanıyla en yakın krallığa bağlar, F7 en yakın köye sokar.

**Yapay zekâ destekli kod**, güncel bir öncü modelle üretilmişse, bir insan her satırını okuyup test etmişse ve pull request bunu belirtiyorsa kabul edilir. Elle yazmışsın gibi sorumluluğu sende.

## Görsel değişiklikleri sınama

[Çizim atölyesinde](https://theomgdev.github.io/sancak/tools/studio.html) pozu ve sahneyi seçip bağlantıyı paylaşabilirsin. Değişiklikten önce ve sonra aynı tohum, saat, kamera açısı ve pencere boyutunda görüntü al. Hareketli figürlerde iki duruş arasından da bir kare ekle. Oyun dilini, tarayıcı yakınlaştırmasını, ekran kartını ve hareket azaltma ayarını belirt. Küçük detayları yakın planda gösterirken bir de tam ekran görüntüsü ekle.

`npm run test:visual` animasyon ve geometriyi hızla denetler. Aynı testler her pull request'te otomatik çalışır. İki dilde gerçek tarayıcı kontrolleri ve sahne karşılaştırmaları için [sahne rehberine](docs/STAGES.md) bak.

## Çeviriler

Sancak Türkçe yazılır. Diğer diller `src/i18n/` altındaki sözlüklerdir ve anahtarları Türkçe metnin kendisidir; henüz çevrilmemiş bir satır Türkçe görünür.

1. Neyin eksik olduğunu dosya dosya görmek için `node tools/i18n-missing.mjs en` (ya da dilinin kodu) çalıştır.
2. `src/i18n/en.js` dosyasına satır ekle: önce koddaki Türkçe metin birebir, sonra çevirin. `{yer tutucuları}` olduğu gibi koru.
3. Yeni bir dil için `en.js` dosyasını `xx.js` olarak kopyala, `src/i18n/index.js` içindeki `LANGS` ve `DICTS` listelerine ekle.
4. Kodda `${…}` ile kurulan metinler eşleşemez; bunları adıyla bir issue'da bildir ya da `t('… {name} …', { name })` biçimine sar.

Oyun mantığına dokunmadıkları için çeviriler pull request olarak çok memnuniyetle karşılanır.

## Katkıların lisansı

Pull request açarak kodu gönderme hakkın olduğunu ve katkının projenin [LICENSE](LICENSE) dosyasındaki lisansla lisanslandığını kabul edersin. Lisansın A8 maddesinde yazdığı gibi, yazara katkını Sancak'ın parçası olarak ticari amaçlar dahil kullanma, değiştirme ve yeniden lisanslama konusunda süresiz, dünya çapında ve bedelsiz bir hak da tanırsın. Adın geçmişte ve emeği geçenler listesinde kalır.
