# Sancak sahnelerini karşılaştırma

Önce proje kökünde `npm test` ile simülasyon ve arayüz testlerini çalıştırın.
Görsel kontrol için Python ve Playwright isteğe bağlıdır. Oyun bu araçları yüklemez.

```sh
python -m pip install playwright
python -m playwright install chromium
python tools/stages.py
python tools/stages.py --lang en --width 1024 --height 768 --reduced
```

Araç geçici bir yerel HTTP sunucusu ve boş bir Chromium profili açar.
Dünya tohumu 556126989, savaş tohumu 12'dir. Oyuncunun tarayıcısındaki kayıtlar korunur.
Ekran görüntüleri ve `results.json` dil, çözünürlük ve hareket tercihine göre
`test-results/stages-*` altına yazılır. Aynı seçeneklerle yeniden çalıştırmadan önce
karşılaştırmak istediğiniz sonuçları başka bir klasöre kopyalayın.

## Görsel kontrol

- Çarşı ve meyhane arasında geçiş yapın. Tezgâhları, ışık kaynaklarını ve
  karakterlerin arayüzün altında kalıp kalmadığını inceleyin.
- Geniş görünümden Esc ile dönün. Ticarette mal simgesinden inceleme açıldığında
  altın değişmemeli. Araç bu iki davranışı masaüstünde denetler.
- Turnuvada seyirci ve gölgelerin yarışmacıları örtmediğini kontrol edin.
- Orman meydanında ve yağmurlu gece kuşatmasında iki ordunun dizilişini,
  kart sırasını ve duvarların zeminle birleştiği yerleri karşılaştırın.
  Animasyonlar zamana bağlı olduğundan aynı tohumla da kareler değişebilir.

## Ölçümleri yorumlama

`renderer` haritanın grafik aygıtını, `relief` son savaşta arazi katmanının
açılıp açılmadığını gösterir. Her sahnede kısa bir ısınmanın ardından 120
`requestAnimationFrame` aralığı ölçülür. `median` ve `p95` milisaniye,
`fps` saniyedeki ortalama tarayıcı geri çağrısı sayısıdır. Ekran yenileme hızı
bu değeri sınırlayabilir. Bu ölçüm animasyonların kaç ayrı kare çizdiğini,
ilk yükleme süresini veya GPU'nun azami hızını göstermez.

## Çizim düzeni

`src/scenes/atelier.js` ortak kumaş, bezeme ve mimari çizimlerini içerir.
Yeni motifler için sahneye ait tohum kullanın. Oyun simülasyonunun rastgele
sayı akışını koruyun. Sabit ayrıntıları sahne hazırlanırken katmana çizin.

`src/scenes/fieldRelief.js` zemini WebGL 2 ile tek bir indeksli ağda çizer.
Birimler ve efektler ayrı Canvas 2D katmanında kalır. WebGL 2 kullanılamadığında
düz zeminle de diziliş ve kamera hizasını kontrol edin.
