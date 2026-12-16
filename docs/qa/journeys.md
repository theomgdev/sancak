# Sancak · Oyuncu deneyimi denetimi

Başlangıç sürümü `2a6dcdd`. **125 ayrı bulgu** dört oyuncu yolculuğuna göre gruplandı. Aynı hatanın iki dilde, farklı ekranlarda veya farklı kayıtlarda ortaya çıkması toplamı artırmıyor. Kodlar önem sırası belirtmiyor.

Öncelik sırası kayıt kaybı ve istenmeyen kararlar, ilerlemeyi engelleyen işlemler, yanlış tutar ve ödüller, ardından erişim ve okunabilirlikti. Her satırın son sütunu ilgili uygulamayı ve denetimi gösteriyor. Aynı yolculuk birden fazla kontrol içeriyor. Her satır ayrı bir otomatik test anlamına gelmiyor.

## Tekrarlama

- `npm test` tüm birim ve arayüz testlerini çalıştırır. Bu turdaki yeni dosyalar `tests/venues-ux.test.mjs`, `tests/uxMarket.test.mjs` ve `tests/readers.test.mjs`.
- Chromium ve Playwright ile `python tools/ux_welcome.py`, `python tools/ux_market.py` ve `python tools/readers.py` çalıştırılır. Son ikisi `--legacy test-results/old.json` ile yerel bir eski kayıt da kabul eder. İlk araç tek yuvalı eski kayıt düzenini ayrıca canlandırır.
- Kodeks için `python tools/readers.py --baseline` önceki davranışı kaydetmek içindir. Güncel sürümü sınarken bu seçeneği çıkar. Önceki ve sonraki görseller `test-results/readers/` altında kalır.
- [Denetim rehberi](README.md#developer-commands) kayıt, takvim, çevrimdışı çalışma ve görsel kontrolleri kapsar. Kişisel kayıtları veya ekran görüntülerini depoya ekleme.

## Bu turda sınanan ortam

Windows üzerinde Chromium, Türkçe ve İngilizce, 1920×1080 ve 1024×768 masaüstü, 390×844 ve 360×640 dar görünümler kullanıldı. Bölük için ayrıca 360×740 ve 844×390 denendi. Gerçek masaüstü çiziminde RTX 3060 Ti ve Direct3D 11, hafif denemelerde Atlas, Canvas ve SwiftShader kullanıldı. Dar görünümler tarayıcı emülasyonudur. Firefox ve WebKit kontrolleri çevrimdışı açılış ve kayıt devamıyla sınırlıdır.

36 günlük 12 tohumda toplam 432 sefer günü, 1.432 ticaret işlemi, 103 ziyaret ve 144 yeniden yükleme sınandı. Bunlar simülasyon kontrolleridir. Kullanılabilirlik değerlendirmesi için ayrıca tarayıcı yolculukları ve önceki görüntüler kullanıldı.

## İlk açılış, karakter, kayıt ve harita · 30

| Kod | Tetikleyici | Oyuncunun karşılaştığı sorun | Çözüm | İz ve denetim |
| --- | --- | --- | --- | --- |
| W01 | Yeni sefer açıp zorluğu seçtikten sonra vazgeç | İlk adımda Geri kapalı, ana menüye dönüş yok | İlk adımdan onayla ana menüye dön | src/ui/creator.js updateFoot, back · Onay, iptal, Esc, Tab ve odak dönüşü geçti. İptalde kayıt oluşmadı. |
| W02 | Telefonda köken seçeneklerinin en altındaki kartı seç | Sonraki soru önceki kaydırma konumunda açılıyor, soru başı görünmüyor | Yeni yaşam evresine üstten başla | src/ui/creator.js refresh, renderBackground · 390 px ekranda son karttan sonra yeni sorunun kaydırması 0. |
| W03 | Köken seçip otomatik ilerlemeden hemen önce ileri ve geri git | Eski 320 ms sayacı oyuncuyu tekrar ileri atıyor | Her yeni görünümde önceki sayacı iptal et | src/ui/creator.js renderBackground · İleri ve geri sonrası 450 ms boyunca ikinci evre korundu. |
| W04 | Kültür veya yüz seçeneğini klavyeyle değiştir | Yeniden çizimde odak kayboluyor, Tab başa dönüyor | Aynı komuta odağı geri ver | src/ui/creator.js refresh · Kültür, yüz ve arma seçiminde etkin denetim doğrulandı. |
| W05 | Karakter adımları arasında geçerken Tab kullan | Kaybolan adım 380 ms daha odaklanabilir | Giden adımı anında etkisizleştir | src/ui/creator.js refresh, css/panels-character.css .skc-pane.leave · Geçiş sırasında eski kart kapsayıcısı inert. |
| W06 | İsim ekranı açılır açılmaz hanedan alanını seç | 350 ms sonra imleç zorla ad alanına taşınıyor | Odağı yalnızca kullanıcı başka bir kontrol seçmediyse taşı | src/ui/creator.js renderSummary · Hanedan odağı 450 ms sonra yerinde. |
| W07 | Ad veya hanedana yalnızca açı parantezleri yaz | Başlat etkin, kayıtta habersizce Adsız oluyor | Kayıtla aynı kurala göre doğrula ve uyar | src/ui/creator.js stepValid, buildCreatorResult · İki ad alanı ayrı ayrı reddedildi. İnci Işık ile sefer açıldı. |
| W08 | Karakter oluştururken Enter ya da sayı tuşunu basılı tut | Tek basış birden fazla adımı geçebiliyor veya yeni kökeni seçiyor | Tuş yinelemelerini yoksay | src/ui/creator.js onKey · Tekrarlı sayı olayı seçim yapmadı. |
| W09 | Köken seçiminde Ctrl veya Alt ile rakam kullan | Tarayıcı sekmesi yerine karakterin geçmişi değişiyor | Değiştirici tuşlu birleşimleri tarayıcıya bırak | src/ui/creator.js onKey · Ctrl ve Alt kısayolları seçim yapmadı. |
| W10 | Evsiz Dilenci kökenini incele | Tahıl ve et eksileri gizli, oyuncu başlangıç erzağını yanlış değerlendiriyor | Eksi malları da işaret ve adetle göster | src/ui/creator.js bonusChips, src/data/flavor.js homeless · Kartta −5 ve −3 görüldü. |
| W11 | Birden fazla başlangıç seçimi sonrası son özeti oku | Geri dönmeden asker, erzak ve ün toplamı doğrulanamıyor | Son özete gerçek başlangıç toplamlarını ekle | src/ui/creator.js renderSummary, src/sim/player.js createPlayer · Özette ve gerçek oyunda iki asker, üç tahıl, et yok. |
| W12 | Hareket azaltma etkin halde karakter oluştur | İmleç paralaksı, arka plan kayması ve kıvılcımlar sürüyor | Bu tercihte statik arka plan göster | src/ui/creator.js makeBackdrop · İmleçle aynı piksel çıktısı ve canlı tercih değişimi doğrulandı. |
| W13 | Arma düzenleyicisini ekran okuyucuyla aç | Çizim ve renk düğmeleri isimsiz, seçili durum salt görsel | Seçeneğin adını, alanını ve durumunu erişilebilir yap | src/ui/creator.js renderArms · Arma seçeneklerinin erişilebilir ad ve basılı durumları doğrulandı. |
| W14 | Aynı adla iki sefer oluşturup silmeyi dene | Gün ve hanedan da aynıysa kayıtlar ve onay metinleri ayırt edilemiyor | Yazım zamanı ve sefer ayrıntılarını listeyle onayda göster | src/main.js showCampaigns · Aynı adlı eski ve yeni kayıtta farklı zaman, onayda doğru zaman görüldü. |
| W15 | İlk kayıtla Seferler listesini aç | Liste 0. gün, harita 1. gün, arşiv sefer başlangıcı diyor | İlk kayıtta arşivdeki başlangıç ifadesini kullan | src/main.js showCampaigns, src/ui/archive.js day · İki dilde başlangıç ifadesi doğrulandı. |
| W16 | Site depolamasına yazma engelliyken dil değiştir | Başarı bildirimi ve tekrar yükleme sonrası eski dil geri geliyor | Yazıldığını doğrula, başarısızsa mevcut dili koru | src/main.js langSelect, src/i18n/index.js setLang · Dil yazımı engellendiğinde seçici Türkçede kaldı. |
| W17 | WebGL açık ancak depolama erişimi engelliyken başla | Harita ayarı okunurken oyun yükleme ekranında kalıyor | Tercihleri güvenli oku, oturum içinde sürdürebil | src/main.js mapMode, initMap · Tercih okumaları engelliyken harita ve HUD açıldı. |
| W18 | WebGL desteği yokken ayarları aç | Çalışmayacak 3B düğmesi etkin ve tıklayınca ayarları kapatıyor | Destek yoksa açıklamayı göster, geçiş sunma | src/main.js openSettings · WebGL kapalıyken Atlas açıldı, 3B geçiş düğmesi yok. |
| W19 | Web Audio yokken oyun içi ayarlara git | Ana menü sorunu bildirirken oyun içinde çalışmayan ses sürgüleri var | İki girişte de aynı destek denetimini yap | src/main.js openSound, openSettings · Web Audio kapalıyken işlevsiz sürgü sunulmadı. |
| W20 | Bölük takibi etkinken görevden Haritada göster de | Takip odağı sonraki karede geri alıyor | Sabit konuma odaklanırken takibi bırak | src/main.js ctx.focusMap, src/render/atlasRenderer.js update · İki çizicide hedefe bir birimden yakın odak doğrulandı. |
| W21 | Haritayı elle kaydırıp M ile görünümü değiştir | Kamera incelenen yeri bırakıp oyuncuyu izliyor | Önceki takip hedefini veya serbest kamerayı koru | src/main.js toggleMapMode · 3B → Atlas → 3B geçişinde serbest kamera korundu. |
| W22 | Yol üzerindeyken duraklatıp M ile görünümü değiştir | Rota çizgisi zaman yeniden başlayana kadar kayboluyor | Yeni haritaya mevcut yolu aktar | src/main.js initMap, loop · Duraklatılmış rotanın iki çizicide de son noktası var. |
| W23 | En yüksek hızda duraklat düğmesine basıp Boşlukla sürdür | Klavye duraklatmasından farklı olarak hız normale dönüyor | Duraklatmada son hareket hızını koru | src/main.js setSpeed, keydown · Fare ve Boşluk ile 8× sürdü. Klavye odaklı 3× düğmesi çalıştı. |
| W24 | Haritada Boşluk, T, H veya M tuşunu basılı tut | Zaman, bekleme ve harita modu peş peşe tersine dönüyor | Durum komutlarını her fiziksel basışta bir kez işle | src/main.js keydown · Basılı T beklemeyi bir kez açtı. |
| W25 | Türkçe klavyede ı veya İ ile envanter çağır | Küçük harfe dönüştürme iki tuşu da kaçırıyor | Türkçe i biçimlerini kısayolda eşleştir | src/main.js keydown · ı ve İ envanteri ayrı ayrı açtı. |
| W26 | Ayarlarda sürgü odaktayken ya da seyir görünümündeyken F5 kullan | Kaydetmek yerine tarayıcı oyunu yeniliyor | F5’i ilgili erken dönüşlerden önce ele al | src/main.js keydown · Seyirde ve ses sürgüsünde F5 ile kayıt zamanı ilerledi. |
| W27 | İngilizce sefer listesinden kayıt silmeyi dene | Hem satırdaki hem onaydaki kalıcı silme eyleminin metni Türkçe Sil olarak kaldı | Her iki düğmede de Delete göster | src/main.js showCampaigns, before-1024-campaigns.jpg · İngilizce listede Delete, Türkçede Sil doğrulandı. |
| W28 | Kamp tamamlandıktan sonra bekleme düğmesine bak | Beklemeyi bitiren komutun başlığı hâlâ kamp kur diyor, metin Kamp oluyor | Durdurma eylemini ve kamp durumunu ayır | src/main.js hud.tick, hud.build · Kamp kurulduğunda Bitir veya Stop ve T ipucu görüldü. |
| W29 | Başka sekmede kayıt değiştikten sonra bu pencerede kaydet | Çakışma oyunu durduruyor, HUD hâlâ çalışır hız gösteriyor | Çakışma anında hız göstergesini yenile | src/main.js autosave · İkinci sekme yazdıktan sonra ilk sekme durdu, duraklatma göstergesi seçildi. |
| W30 | Hakkında bölümünden kısayolları öğren | Envanter, bölüğe dönüş ve ayarlar tuşları listede yok | İki dilde gerçek kısayolları listele | src/main.js showAbout, ABOUT_EN · Kısayol metninde I, F ve Esc iki dilde doğrulandı. |

## Yerleşimler, görevler ve meyhane · 28

| Kod | Tetikleyici | Oyuncunun karşılaştığı sorun | Çözüm | İz ve denetim |
| --- | --- | --- | --- | --- |
| Y01 | İlan tahtasını aç, işaretli kişiye git | İşaret ve ilan ayrı bir olasılık hesabına bağlı. Gerçek işler gizlenebiliyor, boş ilan sessizce kapanabiliyor. | İlan ve işaretler görev önizlemesini kullanıyor. Önizleme kimlik tüketmiyor. | settlement.js hasQuest, quests.js questFor · venues-ux.test.mjs L58 geçti |
| Y02 | Görev teklifini Esc veya çarpıyla kapat | İncelemek haftalık ret sayılıyor. | Yalnızca açık kabul veya ret haftalık teklifi tüketiyor. | quests.js offerQuest · venues-ux.test.mjs L58 geçti |
| Y03 | Bey veya ileri gelenin teklifini reddet ya da bölük doluyken kapat | Teklifin hemen ardından mevcut iş olmadığını söyleyen ikinci bir pencere çıkıyor. | İş çıkmaması ile vazgeçme ayrıldı. | talk.js openLordTalk, settlement.js notableTalk · venues-ux.test.mjs L58 geçti |
| Y04 | İleri gelenle konuşup aynı şehirdeki husumet görevini al | Yerleşimden çıkıp dönmeden hesaplaşma eylemi belirmiyor. | Görüşme sonrası eylem listesi yenileniyor. | settlement.js person, drawRail · venues-ux.test.mjs L79 geçti |
| Y05 | Teslimat şehrine eksik malla gir, pazardan tamamla | Teslimat yalnızca girişte kontrol ediliyor. | İçeriden yalnızca seçilen sözleşme teslim edilebiliyor. | quests.js questsOnArrive, questActionsAt · venues-ux.test.mjs L96 geçti |
| Y06 | Tahsilat parasının bir bölümünü harcayıp geri gel | Kilitli diyalog tek etkin seçenekle parayı çalmaya ve görevi kaybetmeye zorluyor. | Ödeme ertelenebiliyor ve içeriden yeniden başlatılabiliyor. | quests.js retrieve_debt dönüşü · venues-ux.test.mjs L114 geçti |
| Y07 | Borcun yalnızca bir kısmını tahsil et | Görev defteri ve geçmiş tam ödülü yazıyor, ödenen tutar kısmi. | Ödül ve geçmiş tahsilatın %15’ini gösteriyor. Eski metindeki %10 da düzeltildi. | quests.js finish, openQuests · venues-ux.test.mjs L114 geçti |
| Y08 | Son geçerli günde göreve bak | Sayaç sıfır gün yazıyor, sürenin dolup dolmadığı anlaşılmıyor. | Son gün ayrı yazılıyor. | quests.js openQuests, sim/player.js g.day > q.deadline · venues-ux.test.mjs L114 geçti |
| Y09 | Tecrübeli asker isteğinde yaralı veya yetersiz askerle dön | Gereken kademe ve uygun sayı görünmüyor, girişte açıklama da yok. | Gereken kademe ve hazır sağlam asker sayısı gösteriliyor. | quests.js questProgress, questsOnArrive · venues-ux.test.mjs L140 geçti |
| Y10 | Kıdemli askerler listede önceyken asker teslim et | Kimlerin ayrılacağı gösterilmeden ilk uygun askerler alınıyor. | Onayda görülen birimler sayı ve sırayla aktarılıyor. | quests.js recruit_troops ve train_militia · venues-ux.test.mjs L140 geçti |
| Y11 | Hedefe ulaştıktan sonra yakınlarda bir haydut daha yen | Aynı görev için yeniden tamamlandı mesajı geliyor, sayaç hedefi aşıyor. | Dönüş görevinde ek zaferler sayılmıyor. | quests.js questsOnVictory · venues-ux.test.mjs L157 geçti |
| Y12 | 150 altından az parayla kaçakçılıkta yakalan | Gerçek kesintiden bağımsız olarak 150 altın ödendi yazıyor. | Gerçek kesinti gösteriliyor. | quests.js smuggle · venues-ux.test.mjs L166 geçti |
| Y13 | Kasabada hizmet alıp geceyi geçir, meydanda turnuva başlasın veya bitsin | Münadi yenileniyor, sahnedeki eylem etiketi eski günün idman veya turnuva bilgisini koruyor. | Turnuva durumu değişince sahne eylemleri yenileniyor. | settlement.js syncClock, hotspots, refreshPeople · venues-ux.test.mjs L179 geçti · Chromium |
| Y14 | Bayram günü girip hemen ayrıl veya bildirimi ertesi gün aç | Eski bildirimden başka yer ve zamanda kutlama başlatılabiliyor. | Konum, takvim ve katılım bildirimde ve tıklamada kontrol ediliyor. | settlement.js inside, sim/faith.js joinFeastCheck · venues-ux.test.mjs L190 geçti |
| Y15 | Aile olayı beklerken yaralılarla nekahet seç | Bekleme sıfır saat sürünce yaralın yok deniyor. | Aile olayı nedeniyle durma açıkça belirtiliyor. | settlement.js wait, sim/time.js spendTime · venues-ux.test.mjs L203 geçti |
| Y16 | Zindana esir asker bırakıp hücreleri tekrar aç | Soylu yoksa hücrelere boş deniyor, bırakılan askerler görünmüyor. | Asker ve soylu mevcudu birlikte gösteriliyor. | settlement.js dungeonView · venues-ux.test.mjs L213 geçti |
| Y17 | Köyde iki ayrı türden birer sağlam askeri garnizona bırak | Tür başına aşağı yuvarlama sıfır nakilde bile başarı mesajı veriyor. | Sağlam toplamın yarısı aktarılıyor, yaralılar korunuyor, deneyim paylaştırılıyor. | settlement.js manageFief drop, take · venues-ux.test.mjs L225 geçti |
| Y18 | Bölük doluyken köy garnizonundan asker al | İşlem sonrası kapasite aşımı ve olası kayıplar önceden görünmüyor. | Şehirdeki gibi sınırı aşmaya izin verildi. Aktarım sonrası sayı ve hız, moral kaybı uyarısı artık onaydan önce görünüyor. | settlement.js manageFief take · venues-ux.test.mjs L225 geçti |
| Y19 | Köy sadakati 95–100 iken şölen ver | 300 altına +10 vaat ediliyor, gerçek artış 0–5. Sıfır sadakat de 50 kabul ediliyor. | Katkı kalan sadakat payına göre gösteriliyor. Sıfır artık korunuyor. | settlement.js manageFief feast · venues-ux.test.mjs L225 geçti |
| Y20 | Dolu bölükle meyhanede kaçak kirala | Sayı kapasite nesnesiyle karşılaştırılıyor ve sınır uygulanmıyor. | Bölük sınırının sayısal toplamı kullanılıyor. | tavern.js visitorTalk, sim/player.js partyLimit · venues-ux.test.mjs L251 geçti |
| Y21 | Kaçağın 40 altınlık teklifini al | Satın almadan önce teçhizat bekleniyor, envantere bir alet ekleniyor. | Envantere eklenecek bir alet baştan gösteriliyor. | tavern.js visitorTalk deserter · venues-ux.test.mjs L251 geçti |
| Y22 | Sağlıklı bölükle gezgin hekime uğra veya büyücüye tedavi yaptır | Hekim yaralı var diyor. Büyücü hiç yaralı yokken 150 altın alabiliyor. | İki ziyaretçide yaralı yokken tedavi kapalı. | tavern.js visitorTalk physician, sorcerer · venues-ux.test.mjs L264 geçti |
| Y23 | Meyhanede kulak misafiri ol veya hancıdan dedikodu iste | Habersiz iki altın kesiliyor. | Hancı gerçek bedeli, sahne eylemi üst sınırı gösteriyor. Ücretsiz konuşmalar korundu. | settlement.js rumor, tavern.js innkeeperTalk · venues-ux.test.mjs L275 geçti · Chromium |
| Y24 | Ozandan bir şey çalmasını iste, ardından parasızken bahşiş seç | İlk şarkı on altın kesebiliyor, kesesi boş oyuncuya işlemeyen bahşiş sunuluyor. | Ücret önceden görünüyor, parasızken bahşiş kapalı. | settlement.js bard, tavern.js bardTalk · venues-ux.test.mjs L275 geçti · Chromium |
| Y25 | Zafer için türkü sipariş et | Tutar onay öncesinde bilinmiyor, yeterli para varsa doğrudan düşüyor. | Teklif ve kesinti aynı tutarı kullanıyor. | tavern.js bardTalk, sim/tavern.js commissionSong · venues-ux.test.mjs L293 geçti · Chromium |
| Y26 | En büyük zaferin türküsü yazıldıktan sonra daha küçük yeni bir zafer kazan | Ozan hep işlenmiş zaferi seçiyor, yeni türkü yazılamıyor. | İşlenmiş zaferler yeni sipariş havuzundan çıkarıldı. | sim/tavern.js songworthyDeed, commissionSong · venues-ux.test.mjs L293 geçti |
| Y27 | Hancıya söylenti yaydır, aynı hafta kara çaldırmaya çalış | Hedef seçimi sonuna kadar haftalık engel görünmüyor. | İki eylem ortak bekleme süresini gösteriyor. | tavern.js whisper, sim/intrigue.js spreadGossip · venues-ux.test.mjs L312 geçti |
| Y28 | Nüfuzu az bir bey hakkında söylenti yaydır | Kişinin adı hanedan adı yerine yineleniyor, kayıp mevcut nüfuzu aşabiliyor. | Hanedanın adı ve gerçek nüfuz kaybı gösteriliyor. | tavern.js whisper, sim/intrigue.js spreadGossip · venues-ux.test.mjs L312 geçti |

## Pazar, kuşam, bölük ve demirhane · 30

| Kod | Tetikleyici | Oyuncunun karşılaştığı sorun | Çözüm | İz ve denetim |
| --- | --- | --- | --- | --- |
| M01 | İngilizce tarayıcıda Türkçe TAHIL ara | Tahıl bulunmuyor | Pazar araması oyun dilinin yanında Türkçe büyük/küçük harfleri de eşleştiriyor | trade.js matchesGoodFilter · uxMarket.test.mjs M01 |
| M02 | Stok varken sonuçsuz arama yap | Heybe ve pazarın boş olduğu söyleniyor | Süzgeç boşsa aramayla eşleşen mal bulunamadığı belirtiliyor | trade.js syncList · uxMarket.test.mjs M02 |
| M03 | Kıt pazarda aynı maldan çok sat | Tahmini toplam ilk birim fiyatıyla çarpılıp abartılıyor | Tahmin, pazara giren her birimi yeni stokta fiyatlıyor | trade.js sync, quoteGoods · uxMarket.test.mjs M03 |
| M04 | Pazarda stoğu değiştirip başka şehre geç | Fiyat defterinde işlem öncesi fiyat kalıyor | Alım ve satıştan sonra pazar belleği yenileniyor | trade.js rememberHere, after · uxMarket.test.mjs M04 · ertesi gün ve yeniden yükleme |
| M05 | İki şehirden farklı fiyatlarla aynı malı al | Ağırlıklı ortalama son alış fiyatı diye veriliyor | Ortalama maliyet ve son alış yeri ayrı gösteriliyor | trade.js goodTip, sim/player.js buyGood · uxMarket.test.mjs M05 |
| M06 | Arama açıkken ticari yükü sat | Gizli mallar da uyarı olmadan gidiyor | Onay penceresi süzgeç dışında kalanlar dahil tüm satılabilir birimleri listeliyor. Kesirli artık heybede kalıyor | trade.js renderGoodBar, sellCargo · uxMarket.test.mjs M06 · iptal ve 1,75 birim ot |
| M07 | Altın bir çuvala yettiğinde 10 günlük erzak al | Eksik alımda da tam başarı bildiriliyor | Kısmi alımda erzağın kaç gün yeteceği uyarıda yazıyor | trade.js renderGoodBar, provision · uxMarket.test.mjs M07 |
| M08 | Altın yokken sürgüyü alıma çek | İşlem reddedilse de sürgü yeni adette kalıyor | Başarısız işlemde sürgü gerçek adede dönüyor | trade.js act, renderBench · uxMarket.test.mjs M08 |
| M09 | At pazarında simgeyle incele | Alt çubuk inceleme vaat ettiği halde tıklama para harcıyor | Simge ayrı bir inceleme penceresi açıyor | trade.js renderItems, renderFooter · uxMarket.test.mjs M09 |
| M10 | Klavyeyle at alışverişi yap | İşlem yalnız satırın fare tıklamasında | Fiyat düğmesi klavyeyle tek işlem yapıyor | trade.js renderItems.row · uxMarket.test.mjs M10 |
| M11 | Dört yuva doluyken yeni tür eşya incele | Boş yuva deniyor ama ilk eşyanın yerini alıyor | Karşılaştırma, kuşanırken değişecek yuvayı kullanıyor | trade.js equippedFor, slotForEquip · uxMarket.test.mjs M11 |
| M12 | Yük atını heybeden çıkar | İki panelde 55 kg yazıyor, kapasite 65 kg değişiyor | Her iki panel de yük atı başına 65 kg gösteriyor | trade.js renderFooter, inventory.js head, sim/load.js · uxMarket.test.mjs M12 |
| M13 | 2–10 kalemlik yığında yükü biraz hafiflet | Geri alınamayan bırakma işlemi yalnız tüm yığını kapsıyor | Bir birim bırakma seçeneği eklendi | inventory.js goodsCol · uxMarket.test.mjs M13 |
| M14 | Zırh filtresi ardından bir yuva seçip Tümünü göster de | Eşya listesi eski kategoriye dönüyor | Her iki ekranda da kategori ve yuva seçimi temizleniyor | inventory.js bagCol, character.js renderGear · uxMarket.test.mjs M14 |
| M15 | Esir veya görevlendirilmiş yoldaşın kuşamını aç | Uzak kişiye anında eşya aktarılabiliyor | Her iki ekran da yalnız bölükteki yoldaşlara eşya aktarımına izin veriyor | inventory.js wearers, character.js renderGear, sim/presence.js · uxMarket.test.mjs M15 |
| M16 | Envanterin altından eşya kuşan | Yenileme tüm sütunları başa kaydırıyor | Sütunların ve dar ekrandaki ortak listenin konumları korunuyor | inventory.js render · uxMarket.test.mjs M16 |
| M17 | Klavye ile belirli kuşam yuvasını seç | Yalnız fare ile belirli bir yuva seçilebiliyor | Kuşam yuvalarındaki düğmeler Enter ve Boşluk ile çalışıyor. Odak seçilen yuvaya dönüyor | inventory.js gearCol, character.js slotBox · uxMarket.test.mjs M17 · ux_market.py |
| M18 | İki aynı adlı yoldaşa eşya paylaştır | Yalnız ilk sözcük göründüğünden kişiler ayırt edilemiyor | Kişilerin tam adları ve seçim durumu gösteriliyor | inventory.js gearCol · uxMarket.test.mjs M18 |
| M19 | Yoldaşa portresinden geç | Üst açıklama hâlâ oyuncuyu betimliyor, portre düğmeleri adsız | Üst açıklama etkin kişiyi izliyor. Portre düğmeleri kişinin adını taşıyor | character.js build, renderRoster · uxMarket.test.mjs M19 |
| M20 | Eski kayıtta beceri seviyesi yüksek ama beceri XP değeri sıfır | İpucunda negatif ilerleme çıkıyor | Deneyim göstergesi seviyenin asgari puanından başlıyor | character.js skillView, sim/player.js giveSkillXp · uxMarket.test.mjs M20 |
| M21 | Son beceri seviyesinin ipucunu aç | 300. seviyede ipucu 0/0 deneyim ve yavaş ilerleme uyarısı gösteriyor | Beceri tavanında son seviye bilgisi gösteriliyor | character.js skillRow, sim/player.js giveSkillXp · uxMarket.test.mjs M21 |
| M22 | Atanmış yoldaş esirken veya canı 20 altındayken bölüğü aç | Üst kart görevdeki kişiyi ve geçerli beceriyi yanlış gösteriyor | Kartta simülasyonun kullandığı görev sahibi ve beceri yer alıyor. Geçici vekâlet belirtiliyor | party.js roleHolder, sim/player.js roleHolder · uxMarket.test.mjs M22 |
| M23 | Soylu tutsak varken bölüğü aç | Başlık soyluları saymadığı için 0 esir diyebiliyor | Başlık soylu ve sıradan tutsakları birlikte sayıyor | party.js partyStats, renderPrisoners · uxMarket.test.mjs M23 |
| M24 | Fidye Pazarlığı yeteneğiyle toplu fidye al | Önizleme yetenek primini içermiyor | Fidye önizlemesi yetenek primini toplama katıyor ve ayrıca gösteriyor | party.js renderPrisoners, sim/player.js sellPrisoners · uxMarket.test.mjs M24 |
| M25 | İlişki −41 ve birkaç ek sıra hakkı varken kilitlere bak | Ara eşiklerde −20 yetse de 0 istiyor | Kilitli sıranın açılacağı en düşük ilişki değeri hesaplanıyor | party.js slotRequirement · uxMarket.test.mjs M25 |
| M26 | Bölük doluyken veya altın yokken Hepsini al | Boşuna tıklanabilen toplu alım düğmeleri tüm gönüllülerin bedelini gösteriyor | Alımın bir kopyada denenmesiyle gerçek kişi sayısı ve bedel gösteriliyor. Alım mümkün değilse düğme nedenini açıklıyor | party.js openRecruit, recruitAll · uxMarket.test.mjs M26 |
| M27 | Demirhanede malzeme al | Kese görünmüyor, fiyat yalnız fare ipucunda | Malzeme listesindeki düğmeler alış ve satış fiyatını gösteriyor. Kese işlemden sonra yenileniyor | smithy.js left · uxMarket.test.mjs M27 |
| M28 | Demirhanede tezgâhlar arasında geç | Girilen özel ad diğer tezgâha da taşınıyor, 32 karakterden sonrası sessizce kırpılıyor | Tezgâhlar ayrı taslak tutuyor. Ad alanı 32 karakterle sınırlı | smithy.js nameInput · uxMarket.test.mjs M28 |
| M29 | Klavye ile demirci değiştir | Yoldaş satırları sekmeyle seçilemiyor | Klavye ile seçilebilen demirci düğmeleri etkin kişiyi bildiriyor | smithy.js left · uxMarket.test.mjs M29 |
| M30 | 390×844 ekranda bölüğü aç | Yoldaş sütunu asker listesini 22 piksele sıkıştırıyor. Terfi ve ayırma düğmeleri kesiliyor | Dar ekranda askerler, yoldaşlar ve tutsaklar tek kaydırma alanında alt alta gösteriliyor. Terfi düğmeleri, görev bilgileri ve esir eylemleri gerektiğinde ayrı satıra geçiyor | css/panels-trade.css · tools/ux_market.py · 360, 390, 844 ve 1024 piksel |

## Haberler, Kodeks, hanedan ve ortak pencereler · 37

| Kod | Tetikleyici | Oyuncunun karşılaştığı sorun | Çözüm | İz ve denetim |
| --- | --- | --- | --- | --- |
| R01 | Bir yerleşimin Kodeks sayfasından Haritada göster | Odak değişse bile pencereler haritayı kapatıyor | Haritaya dönerken açık pencereleri kapat, yerleşim içindeyken çıkış gerektiğini bildir | encyclopedia.js mapBtn, realm.js · tools/readers.py |
| R02 | Şehirde, seferde veya esarette Yola çık | Pencereler kapanıyor ama bölük gitmiyor | Hareket şartlarını düğmeye ve işleme bağla | travelBtn, main.js goTo · tests/readers.test.mjs |
| R03 | Kilitli karar üstünden Kodeks'e git | Yola çık alttaki zorunlu seçimi de reddediyor | Açık seçimleri koru ve engeli bildir | UI.closeAllPanels · tests/readers.test.mjs |
| R04 | Katman yükselişi haberini aç | Kimliksiz hanedan kaydı silinmiş sayfaya götürüyor | Hanem sayfasına git | main.js openRef · tests/readers.test.mjs |
| R05 | Birlik veya divan bildirimini Vakayiname'den aç | Ok var, tıklama boş | Canlı ve geçmiş duyuruları aynı yerde yönlendir | realm.js noticesTab · tests/readers.test.mjs |
| R06 | Artık haritada olmayan kafilenin haberine dön | Geçersiz hedef hâlâ seçilebilir | Bağlantıyı kaldır, eski hedefe geri bildirim ver | noticesTab · tools/readers.py |
| R07 | Kayıtlı duyuruları klavyeyle takip et | Oklar odak alamıyor | İsimli düğme ekle | noticesTab · tools/readers.py |
| R08 | Hanedan üyesinin karakter sayfasına klavyeyle git | Yalnız Kodeks'e erişiliyor | Adı etkin düğme yap | realm.js member · tools/readers.py |
| R09 | Ayrı birlik yöneten hanedan üyesine bak | Aynı kişiyi kendi bölüğüne çağırarak iki birliğe birden bağlamak mümkün | Ayrı görevdeyken eylemi sunma | familyAction · tests/readers.test.mjs |
| R10 | Kişilerde alt filtreyi seç | Yeni düğmeler klavye odağını yok ediyor | Düğme ve seçimi koru | renderSubs · tools/readers.py |
| R11 | Kodeks listesindeki ikinci kayda klavyeyle git | Satırlar Tab ve yön tuşlarıyla seçilemiyor | Tek Tab durağı ve yön tuşları | renderList · tools/readers.py |
| R12 | Kodeks'te Esc ile aramayı temizle | Panel tümüyle kapanıyor | Dolu arama önce temizlensin | ui.js keydown · tools/readers.py |
| R13 | Türkçe ismi işaretsiz harflerle ara | Düz i, ı veya ç eşleşmiyor | Arama için harfleri birleştir | trLower · tests/readers.test.mjs |
| R14 | İngilizce görünen kültür adını ara | Liste Türkçe kaynağı arıyor | İki dildeki adları dizinle | currentEntries · tools/readers.py |
| R15 | Sonuçlarda sayfa bağlantısıyla başka kayda geç | Eski filtre yeni kaydı gizliyor | Yalnız uyumsuz filtreyi temizle | show · tools/readers.py |
| R16 | Bir sayfanın sonundan başka birine gidip geri dön | Hep sayfa başına dönülüyor | Geri ve ileri için sayfa konumunu sakla | show, api.back · tools/readers.py |
| R17 | Arama sonrası farklı bölüme geçip geri dön | Sorgu ve alt bölüm kayboluyor | Dizin durumunu geçmişe ekle | api.go · tools/readers.py |
| R18 | Kodeks dizininde daha fazla göster | Odak kayboluyor, önceki seçime zıplıyor | İlk yeni kayda git | renderList · tools/readers.py |
| R19 | Yüzlerce sonuçtan yeni süzgece geç | Dizin önceki kaydırma konumunda kalıyor | Yeni süzgeçte başı aç | renderList · tools/readers.py |
| R20 | Telefonda Kişiler listesini aç | Başlık ve filtreler listeyi sıkıştırıyor | Dar ekranda kaydırmalı bölüm şeridi | panels-codex.css · tools/readers.py |
| R21 | Kodeks'te donanım sayfasını aç | Dizinde dinar, sayfada altın yazıyor | Kodeks ve hanedan hesaplarında fiyatları altın cinsinden göster | entriesFor, linkTip · tests/readers.test.mjs |
| R22 | Yükseltme ağacında klavyeyle dal seç | Kartlar fare istiyor | Gerçek düğme kullan | troopGraph · tests/readers.test.mjs |
| R23 | Vakayiname'den Bildirimler'e git ve geri dön | Arama ve tür seçimi siliniyor | Pencere boyunca filtreyi tut | chronicleTab · tools/readers.py |
| R24 | Günlükten kategori değiştir | Seçim sadece renk, odak kayboluyor | Sayılarla birlikte durumu ve odağı koru | renderChips · tools/readers.py |
| R25 | Ortak sekmelerde uzun sayfadan başka sekmeye geç | Yeni içerik de ortadan başlıyor | Sekmeye özel kaydırma konumu | ui.js tabs · tests/readers.test.mjs |
| R26 | Bir sekmeyi tekrar seç | Sayfa yeniden oluşturulup girdi kayboluyor | Etkin sekmeye tıklamayı etkisiz kıl | tabs · tests/readers.test.mjs |
| R27 | Klavye ile bir ipucunu incele | Dört saniyede kayboluyor, alan ile açıklama ilişkisiz | Odak boyunca açıklamayı bağla | watchTip · tools/readers.py |
| R28 | Klavye odağıyla açılan ipucu varken Esc | Açıklamayla panel de kayboluyor | İlk Esc yalnız açıklamayı gizlesin | ui.js keydown · tools/readers.py |
| R29 | İşlem içeren yan bildirime klavyeyle git | Yalnız fare ile açılabiliyor | Haber eylemini düğme yap ve okurken kapanma süresini durdur | ui.js toast · tools/readers.py |
| R30 | Büyük haberin merkez ve yan kopyalarını art arda aç | Aynı işlem iki kez tetiklenebiliyor | Eşli bildirimi tek işlemde tüket | toast, announce · tools/readers.py |
| R31 | 1024×768 ekranda Kodeks dizinini aç | 285 piksellik dizin 239 piksele sığmıyor. Sağ sütun kesiliyor. | Dizine yer ayır ve sütunların içeriğe göre küçülmesini sağla | css/panels-codex.css .cx-cats · tools/readers.py |
| R32 | 360×640 ekranda Vakayiname aç | Kâtiplerin alt başlığı sayfanın sağından 39 piksel taşıyor. | Alt başlığı dar sayfada bir sonraki satıra al | css/panels-codex.css .rl-vellum__head · tools/readers.py |
| R33 | 360×640 ekranda hanedanını aç | Arma ve terfi mesajı satıra tek sözcük sığmasına ve sekmelerin ekran dışında kalmasına yol açıyor. | Dar ekranda armayı ve istatistikleri küçült, terfi başlığını ayır | css/panels-codex.css .rl-top · tools/readers.py |
| R34 | İngilizce oyunda devlet haberlerini süz | Olaylar Türkçe kalıplarla sınıflandığı için örnek seferde 11 devlet haberi varken filtre görünmüyor. | Altı haber sınıfını iki dilde tanı | realm.js chronicleKind · tests/readers.test.mjs |
| R35 | Dokunarak veya klavyeyle eski hazine hareketlerini incele | Geçmiş gün yalnızca üzerinde fare durduğu sürece okunuyor. | Gün seçici ekle ve seçilen günü fare ayrıldığında koru | realm.js ledgerChart · tools/readers.py |
| R36 | Ticaret olmayan bir günü İngilizce incele | Grafik açıklamasında null ve Türkçe gelir gider başlıkları görünüyor. | Boş açıklamayı atla ve tutarları doğru dilde ver | realm.js setRead · tools/readers.py |
| R37 | Karakter adımında rastgele isim seç | İki zarın da erişilebilir adı aynı simge. Hangi ismin değişeceği belirsiz. | Ad ve hanedan zarlarını ayrı adlandır | creator.js nameIn, clanIn · tools/ux_welcome.py |
