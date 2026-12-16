# Hanedan, şehir hayatı ve meydan denetimi

Her satırın son sütunu aynı kimlikle başlayan bir Node testine gider. Düzeltmelerden önce alınan kaynak kopyasında 41 testin tamamı başarısız oldu. Aynı 41 test güncel kodda geçti.

- **Şehir** · [qaRealmTown.test.mjs](../../tests/qaRealmTown.test.mjs)
- **Hane** · [qaRealmFamily.test.mjs](../../tests/qaRealmFamily.test.mjs)
- **Saha** · [qaRealmField.test.mjs](../../tests/qaRealmField.test.mjs)

`node --test tests/qaRealm*.test.mjs` komutu yalnız bu vakaları çalıştırır. Yüksek önem kalıcı kayıp veya haksız kazanç, orta önem yanlış ilerleme veya sonuç, düşük önem sınırlı tutarsızlık anlamına gelir. Geçmiş günleri atlayan kayıtlar ve henüz şehri bulunmayan dünyalar için ayrıca sınır durumları kuruldu. Bulgular simülasyon düzeyinde doğrulandı.

| Kimlik | Önem | Tetikleyici | Önce | Düzeltme | Doğrulama |
| --- | --- | --- | --- | --- | --- |
| R01 | Yüksek | Kapalı şehir yakınında Defter’den iş yaptırma | Mesafe yeterliydi. Savaş, karantina ve tutsaklık denetimleri atlanıyordu | Yadigâr, lonca ve vakıf işlemleri ortak giriş koşulunu kullanır. Başarılı gizli giriş yalnız o şehirde o gün geçerlidir | Şehir R01 |
| R02 | Orta | Kapısında arandığın şehirde yadigârı geri alma | Şehir dışından yerel fiyatla anında alınabiliyordu | Yerel teslim için açık kapı gerekir. Uzak teslimde 14 gün ve 180 altın ek ücret korunur | Şehir R02 |
| R03 | Orta | Yadigâr kayıpken sancak el değiştirir | Varis geri aldığında taşıyıcı sayısı ve moral eksik kalıyordu | Son kaybı yaşayan hükümdar ile geri alan karşılaştırılır. Aynı kişinin tekrar alması sayacı artırmaz | Şehir R03 |
| R04 | Yüksek | Desteklenen dilekten sonra 32 yeni kişi izlemeye girer | Ödenmiş dilek listeden düşüp donuyordu | Önce sonuçlanmış veya desteklenmemiş kayıtlar çıkarılır | Şehir R04 |
| R05 | Orta | İzleme listesinden düşen bir kişinin şehrine dönüş | Devam eden dilek yeniden izlemeye alınmıyordu | Mevcut ilerleme korunarak kişi yeniden listeye alınır | Şehir R05 |
| R06 | Orta | Beş adımın üçünü tamamlayan kişiye destek | Hedefe ulaşsa da yeni bir harcama veya yeni ürün bekliyordu | Destek sonucu hemen uygulanır. Eski kayıttaki tamamlanmış hedef de fazladan harcamaz | Şehir R06 |
| R07 | Orta | Son güne kalan destek veya süresi dolan toprak talebi | Tamamlanamayacak dilek para alıyor, geç geri alınan toprak ödül getiriyordu | Üç günlük takvimle kalan adımlar hesaplanır. Süre kontrolü ödülden önce gelir | Şehir R07 |
| R08 | Orta | Lonca başkanı için yeni dilek üretimi | Kendi makamına aday oluyor, ilerleyemediği halde para alıyordu | Mevcut başkan için zahire dileği seçilir ve eski makam talebi desteklenemez | Şehir R08 |
| R09 | Orta | Zahire için bağlı köylerden ürün seçimi | Yağma altındaki köyden tahıl çekiliyordu | İlk sağlam ve yeterli ambar seçilir | Şehir R09 |
| R10 | Orta | Handa 21 günlük konuk dönemi yenilenir | Ayrılmış gezgine destek verilebiliyor, indirim kullanılamıyordu | Güncel han listesi ve ayrılmadan önce kalan süre kontrol edilir | Şehir R10 |
| R11 | Orta | Desteklenen bey toprağını kaybeder | Yeni talebi önceki dileği sessizce siliyordu | Önceki desteğin yarım kaldığı kaydedilir, ardından toprak talebi açılır | Şehir R11 |
| R12 | Orta | Kuraklığın iki hasar günü arasında yağmur yağar | Hasar gününde hava açmışsa yağışın etkisi kayboluyordu | Yağış günlük izlenir ve kuraklığı aynı gün bitirir | Şehir R12 |
| R13 | Orta | Kriz merkezi başka devlete geçer | Kalan merkez yarım etki alıyor, kapanış yanlış şehirde duyuruluyordu | Etki, yardım ve duyuru aynı güncel merkeze bağlanır | Şehir R13 |
| R14 | Orta | Süresi dolmuş krizle kayda devam etme | Son tarihten sonra fazladan kayıp yazılıyordu | Süre geçmişse doğrudan kapanır. Son günün planlı etkisi korunur | Şehir R14 |
| R15 | Yüksek | Esirken bağış veya karantinada bizzat erzak teslimi | Gerçek tutsaklık kaydı ve kapı denetimi atlanıyordu | Tutsak işlem yapamaz. Hür oyuncu kapalı şehre uzaktan kaynak sağlayabilir | Şehir R15 |
| R16 | Orta | Olağan üst sınırı aşmış köy veya şehre yardım | Yardım hane sayısını veya refahı düşürebiliyordu | Yardım öncesi değer korunur, artış normal sınıra dek işler | Şehir R16 |
| R17 | Düşük | Refah 500 altındayken kıtlık hasarı | Hasar refahı 500’e yükseltiyordu | Zarar öncesi değerden yüksek sonuç üretilmez | Şehir R17 |
| R18 | Yüksek | Son yaşayan hane reisine doğrudan evlilik teklifi | Arkada sahipsiz bir hane bırakılabiliyordu | Reisin hanesinde en az bir yaşayan üye aranır | Hane R18 |
| R19 | Yüksek | Esir taşıyan veya ordu yöneten adayın evlenmesi | Bölük kaldırılınca esirler ve bağlı birlikler kopuyordu | Doğrudan ve görücü usulü evlilik aynı görev, esir ve bağlı ordu denetiminden geçer | Hane R19 |
| R20 | Orta | Dağılmış krallığın üyeleri için görücü listesi | Geçersiz teklif gösteriliyor, krallık silinmişse mesafe hesabı hata veriyordu | Yalnız yaşayan krallıkların adayları sıralanır | Hane R20 |
| R21 | Orta | Deneyim puanı bulunan varis ders alır | Beceri yükselirken deneyim geride kalıyordu | Mevcut seviye içi ilerleme yeni eşiğe taşınır | Hane R21 |
| R22 | Orta | Dönemleri geçmiş kayıtla aynı gün art arda eğitim kontrolü | Tek günde birkaç dönem sayılabiliyordu | Yeni dönem son ders gününden başlar. Esarette ders ertelenir | Hane R22 |
| R23 | Düşük | Kampta taraf tutma ilişkiyi eşik altına düşürür | Aşk ve moral katkısı ertesi güne kadar kalıyordu | Eşik geçilince bağ anında güncellenir | Hane R23 |
| R24 | Orta | Bir yoldaş ayrılma uyarısının son gününe gelir | Diğer bütün çiftlerin aynı günkü ilerlemesi kesiliyordu | Yalnız ayrılan kişiyi içeren çiftler atlanır | Hane R24 |
| R25 | Yüksek | Aynı beyden tekrarlanan iyiliklerin karşılığını isteme | Kişisel borç kapanırken aynı iyilikle aile arabuluculuğu alınabiliyordu | Tek hatırada birleşen ilgili olaylar birlikte kapatılır | Hane R25 |
| R26 | Orta | Aynı haneden ikinci kişi iyiliğe tanık olur | İlk tanığın çocuklarındaki ilişki etkisi yok oluyordu | Aynı yöndeki açık tanıklıkların tamamı hesaba katılır | Hane R26 |
| R27 | Orta | Esir durumdaki reisle kan davası kapatma | Reis zindandayken diyet alabiliyordu | Reis serbest kalana dek uzlaşma yapılamaz ve ödeme alınmaz | Hane R27 |
| R28 | Düşük | Kalıcı ocak adına tek harf ve çizgiler yazma | Noktalama işareti ikinci harf sayılıyordu | En az iki harf veya rakam aranır. Birleşik Türkçe harfler normalleştirilir | Saha R28 |
| R29 | Yüksek | Bölük esirken veya oyuncu adadayken yerel komut verme | Kahraman kaydı tek başına kullanıldığı için emirler işliyordu | Ocak, kumandan, yurt ve sokak işlemleri bölüğün gerçek konumunu ve tutsaklığını denetler | Saha R29 |
| R30 | Yüksek | Kumandan bağlılık değiştirirken kuşatmaya öncülük eder | Eski ülkenin birlikleri yeni ülkenin kumandanını izlemeyi sürdürüyordu | Eski bağlı birliklerin izleme ve kuşatma emirleri kaldırılır | Saha R30 |
| R31 | Orta | Yemin sona erer veya hane paralı hizmete geçer | Beylik için geçerli hizmet günü birikiyordu | Yalnız yaşayan devlete bağlı asli ve ücretli hizmet sayılır | Saha R31 |
| R32 | Yüksek | Beylik beratı öncesi son durum değişir | Ordu liderliği, ödenmemiş ücret ve tamamen yaralı bölük gözden kaçıyordu | Berat sırasında bağlı ordu, ücret ve sağlam asker durumu yeniden kontrol edilir | Saha R32 |
| R33 | Orta | Suç puanı 50’yi geçince köyden kovulma | Yurt üzerinden ürünler yine de toplanabiliyordu | Köye giriş yasakken yerel işlemler durur, ailenin üretimi sürer | Saha R33 |
| R34 | Orta | Resmî savaş olmadan kişisel husumet veya isyan | Sokak meclisi düşman şehirde erişilebilir kalıyordu | Husumet ve isyan kapıya bağlanır. Geçerli gizli giriş korunur | Saha R34 |
| R35 | Orta | Haberci ilişkisi −20’den düşük | İlk raporda iptal edilecek sözleşmenin bedeli kesiliyordu | Kaynağın ilişki eşiği ödemeden önce denetlenir | Saha R35 |
| R36 | Düşük | Haftalık pay çekince nüfuz 30 altına düşer | Meclis üyeliği bir gün fazla görünüyordu | Hem günlük değişim hem de işlem anında aynı üyelik kontrolü yapılır | Saha R36 |
| R37 | Orta | Çocuk reis veya eşi olmayan bey hakkında haber | Yaşa ve aile durumuna uymayan söylentiler üretilebiliyordu | Çocuklar konu edilmez, eş gerektiren haberler yaşayan eş yoksa seçilmez | Saha R37 |
| R38 | Yüksek | Geç sonbahar turnuvasını erken kış finali izler | Final sonuçlanmamış elemelerle başlayabiliyordu | Dört şehir için 10.626 tarih birleşimi çakışmasız doğrulandı. Eski rota çakışıyorsa eleme finalden önce sonuçlandırılır | Saha R38 |
| R39 | Orta | Eski turnuva sahnesinden gecikmiş sonuç veya kayıt gelir | Başka eşleşmeye sonuç veya eski döneme kayıt yazılabiliyordu | Dönem, oyuncu, etkin durak ve rakip yeniden doğrulanır | Saha R39 |
| R40 | Yüksek | Elemelerden sonra sancak el değiştirir | Varis ölen oyuncunun puanıyla finale çıkabiliyordu | Kişisel puanlar sahibinde kalır. Eski kayıtlarda kimlik devir anında tamamlanır | Saha R40 |
| R41 | Düşük | Şehirsiz dünya durumunda takvim tekrar açılır | Taraftarlar her açılışta yüzde 20 azalıyor, geçen yılın galibi kayboluyordu | Sezon kaybı yılda bir kez uygulanır ve önceki galip saklanır | Saha R41 |
