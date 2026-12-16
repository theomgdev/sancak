# Ticaret, sefer ve yerel idare denetimi

`node --test tests/qaTrade*.test.mjs` komutuyla bu grubu çalıştırabilirsiniz. Aynı testler `d1145cf` kaynak kopyasında 40 ayrı doğrulama hatası verdi. Güncel kodda 40 test geçti. Son sütunda test dosyasının kısa adı ile test başlığındaki kimlik yer alıyor.

- **Çarşı** · [qaTradeEconomy.test.mjs](../../tests/qaTradeEconomy.test.mjs)
- **Yol** · [qaTradeRoutes.test.mjs](../../tests/qaTradeRoutes.test.mjs)
- **Diyar** · [qaTradeRealm.test.mjs](../../tests/qaTradeRealm.test.mjs)

T01 dokuz refah düzeyinde, üç atölye seviyesinde ve 17 zanaat arasında 7.344 dönüşümü tarar. T02 aynı koşullarda sekiz farklı stok durumuyla 3.672 üretim tahminini gerçek üretimle karşılaştırır. T39 ve T40 Türkçe ve İngilizce panel metinlerini sanal DOM üzerinde denetler. Diğer testler doğrudan simülasyonda çalışır.

| Kimlik | Önem | Tetikleyici | Önce | Düzeltme | Doğrulama |
| --- | --- | --- | --- | --- | --- |
| T01 | Yüksek | Refahı 6.800 olan şehirde kömür ocağı alıp kuyumcuya çevirerek hemen satmak | Gün geçmeden 6.372 altın kazanılıyordu | Dönüşüm bedelinde iki atölyenin geri satış değeri farkı alt sınır oldu | Çarşı T01 |
| T02 | Orta | Eski kayıtta eksik pazar kalemleriyle üretim tahmini almak | Önizleme gerçek stoğu dolduruyor, ilk hesap yine de ithalat yazıyordu | Tahmin ayrı pazar kopyasında, ilk stok oluşunca yapılır | Çarşı T02 |
| T03 | Orta | Dar pazarda bir seferde dört kömür üretmek | Tüm parti boş raftaki yüksek fiyatla satılıyordu | Her hammadde alımı ve ürün teslimi kendi stok düzeyinde fiyatlanır | Çarşı T03 |
| T04 | Orta | Atölye kârı yeteneği varken zarar etmek | Kâr bonusu zararı da büyütüyordu | Çarpan yalnız pozitif farka uygulanır | Çarşı T04 |
| T05 | Yüksek | Atölyeyi başka bir şehrin kaydıyla satmak | Yanlış şehrin refahından ödeme alınabiliyordu | İşlem aynı şehirdeki güncel atölye kaydını gerektirir | Çarşı T05 |
| T06 | Orta | Durmuş ve zarar eden atölyeyi dönüştürmek | Yeni işin ilk gününde eski zarar ve duruş görünüyordu | İş değişiminde günlük hesap ve duruş bilgisi de sıfırlanır | Çarşı T06 |
| T07 | Yüksek | Kervanı dağıtan işlemi eski kafile kaydıyla yinelemek | İade yeniden ödeniyordu | Yalnız oyuncunun halen kayıtlı kervanı dağıtılabilir | Çarşı T07 |
| T08 | Yüksek | Bedeli ödenmiş sipariş yoldayken kervanı dağıtmak | Oyuncunun yükü karşılıksız siliniyordu | Yük boşalana kadar dağıtım engellenir, panelde nedeni gösterilir | Çarşı T08 |
| T09 | Yüksek | Esir yoldaşı kervanbaşı seçmek | Esaret sürerken ücret kesilip göreve başlanıyordu | Panel ve sevk işlemi aynı uygunluk denetimini kullanır | Çarşı T09 |
| T10 | Orta | Kervanbaşının ölümünden sonra alım satım | Eski beceri kârı artırmaya devam ediyordu | Sağ ve halen o kafileye bağlı kaptanın becerisi sayılır | Çarşı T10 |
| T11 | Orta | 900 altınlık başlangıç yükünde 1.200 altınlık mücevher | Yuvarlama bütçeyi aşan birim alımına izin veriyordu | Her birim kalan bütçeyle karşılaştırılır | Çarşı T11 |
| T12 | Yüksek | Debbağ ve parşömenci ortak deri girdisini ustalık sınavına taşımak | Aynı yanlış seçenek iki kez çıkıyor veya malzeme tanımsız kalıyordu | Ayrı zanaat seçilir, geçerli girdiler elenir, yanlış seçenekler tekrarsız çekilir | Çarşı T12 |
| T13 | Düşük | Henüz mücevher kaydı bulunmayan çarşıya lonca işi yapmak | Boş stok için verilen kıtlık primi kayboluyordu | Eksik ürün satırı ile sıfır stok aynı primi verir | Çarşı T13 |
| T14 | Orta | Karantinadaki kervansarayda gece geçirmek | Yeni yolcu kabul edilip pazardan tahıl alınıyordu | Han karantina boyunca durur, bağışıklık döneminde açılır | Yol T14 |
| T15 | Orta | Kervanı hanın kapısında günlerce bekletmek | Hareketsiz kafile her sabah yeni ziyaret geliri sağlıyordu | Mevcut ziyaretçiler saklanır, ayrılıp dönen kafile yeniden sayılır | Yol T15 |
| T16 | Orta | Hanın aynı gün üç çuval tahıl alması | Tüm çuvallara ilk ucuz fiyat yazılıyordu | Alım maliyeti azalan stokla hesaplanır, ödeme mümkünse stok düşer | Yol T16 |
| T17 | Orta | Eski yüne han konuğundan üç yeni birim eklemek | Satış deneyimine esas alış fiyatı değişmiyordu | Eski maliyet ve yeni ödeme miktara göre ağırlıklandırılır | Yol T17 |
| T18 | Orta | Ambara mal bırakıp başka bedelle aynı malı aldıktan sonra çekmek | Eski parti son alışın fiyatını devralıyordu | Ambar maliyeti ayrı tutulup çekilen miktarla birleştirilir | Yol T18 |
| T19 | Orta | Rakip tüccarın tek teslimle fiyatı düşen pazara yönelmesi | Kârsız satış yapılıp rakibin sayacı artıyordu | Rakip, malı rafa koyduktan sonraki fiyatla kârlılığı sınar | Yol T19 |
| T20 | Yüksek | Yol belirlendikten sonra kuşatılan varış noktasına akit imzalamak | İşlemeyen güzergâh için teminat kesiliyordu | İmza anında iki pazarın da açık olması gerekir | Yol T20 |
| T21 | Orta | Yeni güzergâhta eski durak için gecikmiş varış bildirimi | Geçersiz bildirim yeni yolu ve hedefi temizliyordu | Durak ve konum doğrulanmadan kafile durdurulmaz | Yol T21 |
| T22 | Orta | Adaya yanaşmışken ana karadaki ambara mal aktarmak | Harita koordinatı limanda kaldığından ambar erişilebiliyordu | Ada ziyareti süresince yerel depo işlemleri kapalıdır | Yol T22 |
| T23 | Orta | Otomatik kervanı ücretli siparişe geçirirken önceki yükü satmak | Komisyon tüm yük için ilk yüksek fiyattan ödeniyordu | Normal ve devredilen yükler ortak birim bazlı satış hesabını kullanır | Yol T23 |
| T24 | Orta | Yardım edilen üs kurtulduğu gün seferin bitmesi | Kurtarma için üç katkı puanı kayboluyordu | Üssün durumu son hesap öncesinde değerlendirilir | Diyar T24 |
| T25 | Orta | Esaret sürerken sefer üssüne erzak vermek | Esir oyuncu şahsen teslimat yapabiliyordu | Teslimattan önce bölüğün serbestliği denetlenir | Diyar T25 |
| T26 | Orta | Yoldaki kervanbaşını vekil atamak | Aynı kişi iki ayrı yerde hizmet veriyordu | Kervana veya göreve çıkmış kişi vekil olamaz | Diyar T26 |
| T27 | Orta | Sadakat 35 altındayken vekilin şenlik kararı | Aynı anda başlatılan inşaat şenliği etkisiz kılıyordu | Huzursuzluk geçene dek boş sıraya yeni proje eklenmez | Diyar T27 |
| T28 | Düşük | Kalesinde inşaatı tamamlamış hazinedar | Yalnız şehirde etkili mahalle inşası seçiliyordu | Kalede milis talimi seçilir | Diyar T28 |
| T29 | Yüksek | Eski kayıtta ilk kuşatma erzağı yardımı | Henüz kurulmamış ambar sıfır sayılıyor, başlangıç rezervi kayboluyordu | Divan önce normal rezervi gösterir, yardım bunun üzerine eklenir | Diyar T29 |
| T30 | Düşük | Refahı 500 olan şehirde kuşatma açlığı | Refah şehirler için belirlenen alt sınırın altına iniyordu | Açlık, şehir refahındaki düşüşü alt sınırda durdurur | Diyar T30 |
| T31 | Yüksek | Yaralı garnizon ve şehirde bekleyen savunma bölüğüyle teslim görüşmesi | Yaralılar tam sayılıyor, destek kuvveti yok sayılıyordu | İki tarafın sağlam mevcudu karşılaştırılır, şehirdeki savunmacılar eklenir | Diyar T31 |
| T32 | Yüksek | Kuşatma sırasında hedefin krallığına katılmak | Eski kuşatma kaydı müttefik şehirden teslim almaya izin veriyordu | Divan tarafı güncel bağlılığa göre belirlenir | Diyar T32 |
| T33 | Orta | Vakıf kurucusunun sonradan aynı şehri kuşatması | Darüşşifa kuşatan bölüğü de iyileştiriyordu | Garnizonun bakımı sürer, kuşatan bölük yerel hizmet alamaz | Diyar T33 |
| T34 | Düşük | Azami refahta haftalık çeşme hizmeti | Şehir refahı 14.001 oluyordu | Vakıf da şehrin 14.000 sınırına uyar | Diyar T34 |
| T35 | Yüksek | Barışta berat alıp savaştaki bir krallığa katılmak | 45 altınlık geçiş belgesi savaşta 45 gün koruma sağlıyordu | Barış beratı yeni düşmana karşı anında geçersiz olur | Diyar T35 |
| T36 | Yüksek | Hükümdarın, vasalın ticaret ortağına savaş açması | Vasal kendi bozmadığı ahitten 30 nüfuz ve 20 ilişki kaybediyordu | Hükümdarın kararı özel ahdi kişisel ceza vermeden kapatır | Diyar T36 |
| T37 | Orta | Adaya boş gidip dönüş siparişini limanda satın alınan tuzla kapatmak | Adadan hiç mal taşımadan teslim ücreti alınabiliyordu | Yeni dönüş siparişleri adada yüklenen miktarı ve teslimdeki envanteri denetler. Eski kayıtların mevcut akitleri korunur | Diyar T37 |
| T38 | Orta | Başlangıç işareti bulunmayan eski atölye listesi | Mevcut işletmelere tüm şehir kotası yeniden ekleniyordu | Yalnız kalan yerlere mevcutlardan farklı zanaatlar eklenir | Çarşı T38 |
| T39 | Düşük | İkinci seviye atölyenin günlük tarifini okumak | İki parti yerine dört parti gösteriliyordu | Gösterge gerçek üretim seviyesiyle eşleştirildi | Çarşı T39 |
| T40 | Düşük | Küçük kervanın teklif kartını açmak | Sekiz muhafız ve bir kaptan dokuz muhafız diye sunuluyordu | Muhafız ve toplam kişi sayıları ayrı hesaplanır | Çarşı T40 |
