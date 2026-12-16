# Sancak sahnelerini karşılaştırma

## Tarayıcıda çizim atölyesi

[Çizim atölyesini aç](https://theomgdev.github.io/sancak/tools/studio.html) veya yerel sunucunda `/tools/studio.html` yoluna git. Atölye oyunun çizim kodunu kullanır ve kayıt yüklemez. Aynı örneği paylaşmak için bağlantıyı kopyala. PNG tam çözünürlükte kaydedilir.

- **Turnuva** ekranında hareketi ve kültürü seç. Eklemleri gösterip kaydırıcıya odaklan. Ok tuşlarıyla ilerleyerek el, dirsek ve ayak hizasına bak. Öndeki kol ve bacak altın, arkadakiler yeşil çizilir.
- **Mekânlar** sekmesinde 13 sahneden birini seç. Saat, hava, kültür ve tohumu ayarla. İlk beş saniyeyi 60 adım/saniye hızında kare kare inceleyebilirsin. Geri sarınca yağmur ve kıvılcımlar da seçtiğin kare için yeniden hesaplanır. Sesler çalmaz. **Eklemleri göster** seçeneği omuz, dirsek ve bileği aynı hareket hesabından çizer. Öndeki kol altın, arkadaki yeşil, gövde ile baş arasındaki hat krem rengidir. Çekiç demire indiğinde kırmızı nokta çekicin alt kenarında kalmalıdır. [Demirciyi incele](../tools/studio.html?view=room&kind=smithy&culture=desert&seed=25&step=37&rig=1).
- **Portre** sekmesinde aynı kişinin iki yandan ve karşıdan görünüşünü karşılaştır. Ortadaki yüz başlıksızdır. Alttaki kaydırıcı yaşı değiştirir. [80 yaşındaki Kuzey portresinde](https://theomgdev.github.io/sancak/tools/studio.html?view=portrait&step=62&culture=north&seed=25&bare=1) üç yüzü de başlıksız inceleyebilirsin. Dönüş açısını 0° ile 20° arasında değiştirirken saç çizgisini, gözleri, burnu ve çeneyi izle.

## Açılış sahneleri

[Ocak başı](https://theomgdev.github.io/sancak/?dev=1&cover=camp&seed=25) sahnesini tekrar açmak için bağlantıdaki `cover` ve `seed` değerlerini kullan. `&frame=88` eklersen sahne 24 kare/saniye üzerinden o karede sabit kalır. Bu seçenekler oyun kaydını değiştirmez.

| Sahne | cover | Bakılacak ayrıntı |
| --- | --- | --- |
| Taş köprü | citadel | Sancak, kuş sürüsü ve sudaki ışık |
| Şehir yolu | caravan | Kervan kapıya yaklaşırken küçülür |
| Ocak başı | camp | Kadehler 88. karede buluşur |
| Son direniş | vigil | Pelerin ve sancak aynı yöne açılır |
| Emanet | heir | İki kuşağın elleri kında buluşur |
| Boğaz | strait | Yelken, fener ve yansıma |
| Kış geçidi | pass | Kar taneleri, atın duruşu |
| Ay ışığında ozan | song | Sazın sapı, el ve yapraklar |
| Turnalar | cranes | Kanatlar, kayık ve sırık |
| Bakırcı | forge | Bakırın parlaması ve kıvılcımlar |

`python tools/covers.py` aynı karenin tekrarını, hareketi, menü yerleşimini, pencere açıldığında durmayı, azaltılmış hareket ayarını ve seferden önce çizim kaynaklarının bırakılmasını sınar. `--gallery` yalnızca on çizimi aynı sayfada karşılaştırır. Tam ekran görüntüleri için `--width 1024 --height 768 --lang en --frame 88` ekleyebilirsin. Görseller `test-results/covers/` altında kalır.

## Otomatik kontroller

Proje kökünde geometri ve animasyon kontrolleri için `npm run test:visual`,
simülasyon ve arayüz dahil tüm testler için `npm test` çalıştır.
Görsel kontrol için Python ve Playwright isteğe bağlıdır. Oyun bu araçları yüklemez.

```sh
python -m pip install playwright
python -m playwright install chromium
python tools/stages.py
python tools/stages.py --lang en --width 1024 --height 768 --reduced
python tools/stages.py --width 390 --height 844 --quick --canvas
```

Araç geçici bir yerel HTTP sunucusu ve boş bir Chromium profili açar.
Dünya tohumu 556126989, savaş tohumu 12'dir. Oyuncunun tarayıcısındaki kayıtlar korunur.
Ekran görüntüleri ve `results.json` dil, çözünürlük ve hareket tercihine göre
`test-results/stages-*` altına yazılır. Aynı seçeneklerle yeniden çalıştırmadan önce
karşılaştırmak istediğiniz sonuçları başka bir klasöre kopyalayın.

`--quick` süre ölçümlerini atlar. `--canvas` yalnızca savaş zemininde WebGL 2
olmadan çalışan çizimi sınar. Tarayıcı aracı portre ile sayaçların taşmasını,
kartların tavsiye etiketiyle kesişmesini, turnuva düğmelerinin önünün kapanmasını,
sonuç cetvelinin yatay taşmasını ve beklenmeyen çizim modunu hata olarak bildirir.
Atölyede pozun ilerlediğini, üç sekmenin farklı resimler çizdiğini ve fırtınalı
demirci sahnesinin 244. karesinin bağlantıdan tekrar açıldığında örneklenen
piksellerde aynı göründüğünü denetler. Farklı aygıtların piksellerini karşılaştırmaz.
Kuzey meyhanesinin 25 numaralı tohumla çizilen 244. karesini `profiles.png`
olarak kaydeder. İki çözünürlükte gözleri açık ve kapalı yüzleri tüm başlıklarla
çizer. Başlığın, örtünün veya saçın çizim alanının kenarına değmesini bildirir.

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

`renderer` haritanın grafik aygıtını, `relief` ve `siegeRelief` sırasıyla meydan
savaşı ve kuşatmada GPU arazi katmanının açılıp açılmadığını gösterir.
Her ölçülen sahnede kısa bir ısınmanın ardından 120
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
