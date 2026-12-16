# Defter, karar pencereleri ve yerleşim çizimleri

Chromium’da 4242 tohumlu dünyada Defter’in 20 bölümünü Türkçe 1024×768 ve İngilizce 390×844 boyutlarında açtık. Yeni ve eski kayıtların her iki dilde ekran kurulumunu ayrıca [panel testleri](../../tests/panels.test.mjs) denetliyor. Bunlar kare hızı ölçümü değil. Sayısal yerleşim kontrolleri üretilen üçgenlerin köşelerine dayanıyor.

**P1–P10** [panel kontrollerinin](../../tests/qaVisualPanels.test.mjs) dosyadaki sırasıdır. **G** [geometri testlerinde](../../tests/qaVisualMeshes.test.mjs) aynı kimliği taşıyan testi gösterir. **B** aşağıdaki Chromium denemeleridir. **İ** kaynak kodu incelemesidir, otomatik kapsam iddiası taşımaz.

- **B1** Haritaya odaklan, Defter’den portreli 12 seçenekli bir karar aç. Uzun tek sözcüklü etiket ve 105 karakterlik kilit açıklaması kullan. Ctrl+1, Shift+Tab, 0 ve Esc tuşlarını dene.
- **B2** Dokuzdan çok kayıtta sonraki sayfaya geç, Defter’in bölüm düğmelerinde dikey veya yatay okları ve End’i, sayfada J’yi dene. Yadigâr siparişini iptal et.
- **B3** Kervana 12 tahıl ve 12 altın tavanı belirle. Ambarda 10 tahıl bulunsun. Önce ambardan yüklemeyi seç, ardından miktarı 14, tavanı 20 yap ve yün yatır.
- **B4** Satış şehrini alış şehriyle aynı yap. Mühürlemeyi ve akit onayındaki durakları kontrol et. Esc ile iptal et. İpucu eklenen işaret kutusuna Tab ile girip çık.

| Kimlik | Önem | Tetik | Önceki sorun | Düzeltme | Doğrulama |
|---|---|---|---|---|---|
| V01 | Yüksek | İç içe pencere | Odak haritada kalıyor, Tab alttaki pencereye geçiyordu | Başlıklı iletişim kutusu, alt katmanı kilitleme ve çıkışta odağı geri verme | P1, B1 |
| V02 | Yüksek | Esc basılı veya kapanış animasyonu | Birden çok pencere kapanabiliyor, kapanan kontroller etkileşime açık kalıyordu | Yinelenen Esc yok sayılıyor, kapanan katman anında etkisiz | P1 |
| V03 | Yüksek | Ctrl+1 veya basılı sayı | Tarayıcı kısayolu oyun kararı veriyordu | Değiştiriciler, yazı bileşimi ve tekrarlar filtrelendi | P1, B1 |
| V04 | Orta | 10 ve üzeri seçenek | 10 ve sonraki rozetler tek tuşla çalışmıyordu | Onuncu seçenek 0, daha sonrasında sahte kısayol yok | P1, B1 |
| V05 | Orta | Uzun kilit gerekçesi | 90 karakter üzeri neden dokunmatik ekranda kayboluyordu | Açıklama düğmede satır kırarak gösteriliyor | P1, B1 |
| V06 | Yüksek | Portre ve uzun seçenek | Karar içeriği masaüstünde 76, dar ekranda 437 piksel taşıyordu | Sütunlar daralıyor ve uzun metin kırılıyor, iki ölçümde de taşma sıfır | B1 |
| V07 | Orta | Yalnız klavye ile gezinme | Fareyle açılan ipuçlarına ulaşılamıyordu | Klavye odağında denetimin yanında ipucu, ayrılınca kapanış | B4 |
| V08 | Orta | Defter açıkken J | Gösterilen kısayol haberleri açmıyordu | Defter tuşu yerel karşılıyor, yazı alanını dışlıyor | P2, B2 |
| V09 | Orta | Bölüm listesini geçmek | İçeriğe gitmek için bütün bölüm düğmelerini geçmek gerekiyordu | Tek Tab durağı, yön uyumlu oklar ve Home/End | P2, B2 |
| V10 | Orta | Vakayinamede sayfa çevirme | Yeni kayıtlar yukarıda kalıyor, okuma konumu kayboluyordu | Görünen aralık ve ilk yeni satıra odak | B2 |
| V11 | Yüksek | Kalıcı yadigâr siparişi | Yanlış tek tıkla seçim ve harcama kesinleşiyordu | İptal edilebilir onay | P2, B2 |
| V12 | Orta | Uzakta kalmış yadigâr | Süre geçse de sabit bekleme yazısı gösteriliyordu | Kalan gün, bedel ve yerel teslim ayrımı | P9 |
| V13 | Yüksek | Rota düzenlerken ambara mal koyma | Yenileme girilen değerleri sıfırlıyordu | Sayfa ve kervana özel geçici taslak, kayda yazılmaz | B3 |
| V14 | Yüksek | Yün yatırdıktan sonra tekrar işlem | Odak ilk aynı yazılı düğmeye, tahıla atlıyordu | Mal ve işlem yönüne göre odak kimliği ve erişilebilir ad | B3 |
| V15 | Yüksek | Önce ambardan yükle | Eldeki malı da satın alınacak sayıyor, 24 yerine 144 altın gösteriyordu | Stok düşülerek canlı üst sınır hesaplanıyor | B3 |
| V16 | Orta | Aynı şehir veya uygunsuz adet | Geçersiz emre fiyat gösteriliyor, ret nedeni görünmüyordu | Koşul açıklanıyor ve geçersiz tutar gizleniyor | B4 |
| V17 | Yüksek | Taslak ve mühürlü rota farklı | Teminatın hangi güzergâh için yatırılacağı belirsizdi | Akdin mühürlü durakları ve şartlarıyla onay, uyuşmazlık uyarısı | B4 |
| V18 | Orta | Lonca desteği 11 veya 12 | Destek tavanında alınamayacak puan vaat ediliyordu | Gerçek artış yazılıyor | P3 |
| V19 | Orta | Hammadde yok, süre dolmuş | Sıfır gün bekle ifadesi üretim engelini saklıyordu | Eksik mal ve süre ayrı gösteriliyor | P3 |
| V20 | Orta | Lonca başkanlığı bitimi | Eski seçim başarısı güncel görev gibi okunuyordu | Kalan görev günü ve geçerli indirim ayrıldı | P3 |
| V21 | Yüksek | Vekilin kayıttan eksilmesi | Ad okunurken sayfa çöküyordu | Geçerli vekil aranıyor, yeniden atama açıklanıyor | P4 |
| V22 | Yüksek | Cephe hedefi kaybolmuş | Geçersiz hedef kartı oluşturuluyor, sayfa açılamıyordu | Güncel cephe denetleniyor, değişiklikte sonuç zamanı gösteriliyor | P4 |
| V23 | Orta | İlk gün biten dilek | Gün sıfır boş sayılıp açık istek gösteriliyordu | Tamamlanma günü açıkça denetleniyor | P5 |
| V24 | Orta | Destek menzili 50,2 fersah | 50 yazarken destek verilemiyordu | Yukarı yuvarlama ve simülasyonla ortak uygunluk denetimi | P5 |
| V25 | Yüksek | Kervansaraydan uzakta | Mal alım ve ikmal düğmeleri sonuçsuz işlem sunuyordu | Yerel erişim ortak kuralla sınanıyor | P6 |
| V26 | Orta | Küçük ve büyük çadır | Tepe direği bezin üzerinde boşlukla duruyordu | Direk tepeye gömüldü | G |
| V27 | Orta | Kıyıda kuru çadır merkezi | Çadır eteği suya taşıyordu | Çevrede 12 nokta ve doluluk denetimi ile yeni yer aranıyor | G |
| V28 | Orta | Eğimli yurt | Yokuş aşağı etek ve ocak havada kalıyordu | Eğim boyunca zemine inen ayrı kaideler | G |
| V29 | Orta | İmaret dumanı | Duman kubbenin içinden çıkıyordu | Fiziksel baca ve ağzına bağlı duman | G |
| V30 | Yüksek | Şehirde tek vakıf hakkı | Tek tık kalıcı inşaat ve harcama başlatıyordu | Haftalık giderli onay ve şehir kontrolü | P8 |
| V31 | Orta | Vakıf kasası 30 altının altında | Hizmetin durduğu anlaşılamıyordu | Kasa uyarısı, hizmet günü ve karşılanan haftalar | P8 |
| V32 | Orta | Yurt üretimi durmuş | Dolu depo ile hammadde yokluğu ayırt edilemiyordu | İlgili zanaatkârın yanında durma nedeni | P7 |
| V33 | Orta | Han tarifesi değiştirme | Görünüş değişmeden avlu baştan çiziliyordu | Aynı sayfada resim korunuyor, kapanışta yenileniyor | P6 |
| V34 | Orta | Misafirin son günü | Etkin teklif sıfır gün gösteriyordu | Son gün ifadesi eklendi | P6 |
| V35 | Orta | Turnuvada yaşlı veya genç kahraman | Portreye yaş geçmeyince varsayılan yaş çiziliyordu | Gerçek katılımcının yaşı aktarılıyor | İ · tournament.js faceOf |
| V36 | Orta | Sezon ortası varis değişimi | Eski karakterin tur puanı yeni karakterinmiş gibi görünüyordu | Önceki katılımcı adı puanın yanında | P10 |
