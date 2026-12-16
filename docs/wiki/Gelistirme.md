# Geliştirme, test ve Wiki yayını
<!-- main sim/sim sim/save sim/archive ui/defter gfx/portrait scenes/interior -->

## İlk değişiklik

Depoyu klonla, kök dizinde `python -m http.server 8000 --bind 127.0.0.1` çalıştır. [Oyunu yerelde aç](http://127.0.0.1:8000/?dev=1). Geliştirme adresini canlı oyundan ayrı tut. Önceden önbelleğe alınmış bir yerel sürüm varsa yeni bir port kullan. Oyun tarayıcıda statik ES modülleriyle çalışır.

| Bir değişiklik yapıyorum | Önce buraya bakarım |
| --- | --- |
| Simülasyon | [[Kod]] tablosunda kuralın sahibi ve testler. Günlük iş için Sim.daily, kısa adımlar için Sim.advance. |
| Kayıt | save.js paketleme ve geri açma, archive.js dosya önizlemesi. Eski kayıtta alan eksikse güvenli başlangıç değeri kullan. |
| Çizim | [Çizim atölyesi](https://theomgdev.github.io/sancak/tools/studio.html). Aynı tohum, dil, kare ve çözünürlükte karşılaştır. Çizim rastgeleliği simülasyonu ilerletmemeli. |
| Arayüz | Türkçe ve İngilizce, klavye, küçük pencere, azaltılmış hareket ve Canvas. Kapanışta dinleyici ve animasyonları temizle. |
| Çevrimdışı oyun | Kök sw.js ve tools/stamp.mjs. Yeni bir kaynak türü eklediğinde kapsama al. Farklı sürümleri karıştırmadan güncelle. |

## Göndermeden

- `node tools/stamp.mjs` ile iki HTML sayfasını ve offline.js dosyasını eşleştir. Sonra `git diff --check`.
- `npm test`, `npm run test:visual` ve `npm run test:campaign`. Uzun denemede QA_SEEDS virgülle ayrılır, QA_DAYS oyun günüdür.
- Playwright ile `python tools/stages.py --quick`, `python tools/household.py`, `python tools/offline.py chromium firefox webkit`. Kişisel kayıtları ve ekran görüntülerini test-results altında tut.

## Wiki nasıl güncellenir?

Metinlerin kaynağı docs/wiki. İlk satır başlık, ikinci satır src altındaki modülleri listeler. tools/wiki.mjs tablolara oyun verilerini getirir. `node tools/wiki.mjs` yerel önizlemeyi test-results/wiki-preview altına yazar. Aynı komut ikinci kez çalışınca içerik değişmemeli.

Bir katkı için ana depoya değişiklik gönder. Ana dalda Wiki iş akışı değişen sayfaları günceller. Web arayüzündeki bağımsız sayfalar korunur. Üretilen bir sayfa elle değiştirilmişse otomasyon durur. Değişikliği önce kaynak metne aktar, eşleştirilen Wiki sayfasını son üretilen sürüme döndür ve iş akışını tekrar çalıştır.
