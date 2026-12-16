# Kayıtlar, sefer ve yolculuk denetimi

Aşağıdaki 40 durum için testler önce `d1145cf` üzerinde çalıştırıldı. Her test kendi hata koşulunu yeniden üretti. S grubu dosyadaki test sırasını, diğerleri test adındaki kimliği kullanır.

- S01–S11 · [Kayıt deposu ve eski seferler](../../tests/qaSave.test.mjs)
- C01–C21 · [Hane, yolculuk ve simülasyon](../../tests/qaCampaign.test.mjs)
- M01–M08 · [Limanlar](../../tests/qaSea.test.mjs)

| Kimlik | Önem | Tetikleyici | Önce | Düzeltme |
| --- | --- | --- | --- | --- |
| S01 | Yüksek | IndexedDB yazma işlemi tarayıcıdan iptal edilir | Kaydet düğmesi süresiz bekliyordu | İptal, hata yoluna bağlanır ve yerel depo denenir |
| S02 | Yüksek | Başka sekme veritabanı açılışını kilitler | Menü yanıt vermiyordu | Engellenen açılış bekletilmez, geç gelen bağlantı kapatılır |
| S03 | Yüksek | İkinci kayıt yalnız yerel depoya yazılabilir | Tarayıcı düzelince eski gün açılıyordu | Menü son başarılı deponun adını tutar |
| S04 | Orta | Eski tek karakter kaydını iki liste aynı anda okur | Aynı haneden iki sefer oluşuyordu | Taşıma işlemi ortak bir söz üzerinden beklenir |
| S05 | Yüksek | Eski kaydın metni eksik kalır | Bozuk kayıt taşınmış sayılıp asıl kayıt kaldırılıyordu | Geçerli karakter verisi olmadan taşıma başlatılmaz |
| S06 | Yüksek | Yerel liste güncellenemediği sırada silme | Menüde görünen seferin verisi kayboluyordu | Liste yazılamazsa veri korunur ve silme hatası gösterilir |
| S07 | Yüksek | Taşınan kaydın iç kimliği seçilen yuvadan farklı | Sonraki yazma başka seferin üzerine gidebiliyordu | Kullanıcının seçtiği yuva esas alınır |
| S08 | Yüksek | Kahramanı veya bölüğü eksik sefer açılır | Harita başlatılırken hata oluşuyordu | Yükleme öncesinde bağlantılar kontrol edilir ve ana menüye dönülür |
| S09 | Orta | İlk yazma çağrısı eşzamanlı hata verir | Daha sonraki kayıtlar da hatalı sözü kullanıyordu | Kayıt sırası hata sonrası serbest kalır |
| S10 | Yüksek | Yürüyüşün ortasında kayıt | Yol emri kalıyor ama rota kayboluyordu | Yürüyüşün kalan kısmı korunur, eski kayıtların hedefi yeniden hesaplanır |
| S11 | Orta | Kesirli eğitim puanıyla kayıt | Yuvarlama terfi eşiğini değiştiriyordu | Puan olduğu gibi saklanır |
| C01 | Yüksek | Kervanbaşı varis olur | Aynı kişi hâlâ kervanı yönetiyordu | Yeni reis kervan görevini bırakır |
| C02 | Yüksek | Haber almaya giden varis başa geçer | Görev sonunda kendisinin yoldaşı oluyordu | Devirde görev kaydı kaldırılır |
| C03 | Yüksek | Valinin veya görevlendirilmiş yoldaşın ölümü | Koltuk ve bölük atamaları dolu kalıyordu | Atamalar ve etkin yoldaş kaydı temizlenir |
| C04 | Yüksek | Aynı yolcuya ikinci defa katılma emri | Yolcu iki kez maaş ve giriş ücreti alıyordu | İkinci istek ödeme öncesi reddedilir |
| C05 | Orta | Handan yoldaş alınır | Yolcunun eski şehir konumu kalıyordu | Katılımda sabit konum kaldırılır |
| C06 | Yüksek | Görevdeki haberci ikinci bir saraya gönderilir | İki rapor ve iki dönüş oluşabiliyordu | Hizmete uygun etkin yoldaş gerekir |
| C07 | Orta | Haberci görev sırasında ölür | Ölümünden sonra haber üretebiliyordu | Dönüşte sağlık ve görev durumu yeniden okunur |
| C08 | Yüksek | Esir düşmüş kaptanın kervanı dağılır | Esir etkin yoldaş olarak dönüyordu | Serbest ve hâlen atanmış kaptan dönebilir |
| C09 | Yüksek | Bölük aynı tip asker barındıran garnizona katılır | Yaralar ve eğitim puanı siliniyordu | Her iki değer birleştirilir |
| C10 | Yüksek | Yaralı asker bulunan bölük esir verir | Sağlam asker sayısı eksiye düşebiliyordu | Kalan mevcuda göre yaralı sınırı uygulanır |
| C11 | Yüksek | Aynı tür askerle iki müttefik birlikte katılır | Önceden yaralılar diğer tarafın kaybını üstleniyordu | Kayıplar savaşa katılabilen mevcuda dağıtılır |
| C12 | Orta | Tutsak taşıyan bölük haritadan kalkar | Tutsak silinmiş bir bölüğe bağlı kalıyordu | Esaret bağı bölüğün kaldırıldığı anda çözülür |
| C13 | Yüksek | Kuşatmayı yöneten birlik dağılır | Bağlı birlikler yerinde takılı kalıyordu | Kuşatma ve takip emirleri beraber temizlenir |
| C14 | Yüksek | Oyuncunun kuşatması biter | Nüfuzla çağrılan ordu kendiliğinden dağılıyordu | Kuşatma sona erer, ücretli ordu bağı korunur |
| C15 | Yüksek | Yol bulucu bir kıyıda yarım yol verir | Uzak şehrin kapısı ve işlemleri açılıyordu | Gerçek varış uzaklığı yeniden ölçülür |
| C16 | Orta | Takip edilen hedef dört birim yer değiştirir | Eski konuma gelindiğinde takip duruyordu | Son bölüm için yeniden yol aranır |
| C17 | Orta | Oyuncu tek başına gezer | Erzak tüketimi sıfıra iniyordu | Yolcunun kendi payı hesaba girer |
| C18 | Orta | Göçmenlerle yolculuk ve kısmen tüketilmiş stok | Kalan gün ile gerçek tüketim ayrışıyordu | Hesap ve uyarı tek tayın formülünü kullanır |
| C19 | Orta | Aynı gün ve aynı durumla firar | Kaybedilen asker kayıt dışı rastgeleliğe bağlıydı | Dünya simülasyonunun kaydedilen dizisi kullanılır |
| C20 | Orta | Stoktan fazla adet çıkarma | Kısmi stok tam teslim edilmiş sayılıyordu | Yetersiz stok korunur |
| C21 | Orta | Eksi veya kesirli asker çıkarma isteği | Asker veya esir sayısı artabiliyordu | Pozitif tam sayı koşulu getirildi |
| M01 | Yüksek | Bölük durumu kalkmış, kahraman hâlâ esir | Yelken açabiliyordu | Kahramanın esareti de denetlenir |
| M02 | Orta | Eski kayıtta dağılmış ordu kimliği | Liman süresiz kilitleniyordu | Fiilen bağlı liderler kontrol edilir |
| M03 | Orta | Göçmen ailelerle geçiş | Ek yolcular için ücret alınmıyordu | Yolcular kapasite hesabına katılır |
| M04 | Yüksek | Kıyı araması limandan çok uzakta biter | Tekne ile oyuncu farklı yerlerde kalıyordu | Ödeme öncesinde ve karaya çıkarken yer doğrulanır |
| M05 | Orta | Yolculukta hedef liman kapanır | Başarısız sefer tamamlanmış mesafeye ekleniyordu | Mesafe yalnız varıştan sonra yazılır |
| M06 | Orta | Ada seferi sırasında çıkış limanı karantinaya girer | Kapalı limandan adaya geçilebiliyordu | Dönüş limanı tekrar değerlendirilir |
| M07 | Düşük | Yol emrinden sonra gemiyle liman değişimi | Son kara hedefi eski konumda kalıyordu | Konum ve yürüyüş hedefi birlikte taşınır |
| M08 | Orta | Liman defterini art arda açma | Değişmeyen deniz yatağı her açılışta yeniden taranıyordu | Su geçitleri kıyı çiftine göre saklanır, engeller yeniden denetlenir |

[Tarayıcı testi](../../tools/checkpoints.py) ayrıca şu üç oyuncu yolculuğunu her iki depoyla sınar. Bunlar tablodaki sayıya dahil edilmedi.

- Bir yadigâr işlemi yaptıktan sonra elle kayıt almadan dönülür. Kalıcı seçimler kısa bir aralıkta birleştirilerek yazılır.
- Şehir içindeki kayıt açıldığında oyuncu görünür biçimde kapıya döner. Şehir kaplaması olmadan içeride takılı kalmaz.
- Son sefer silinince ana menüdeki devam düğmesi ve sefer sayısı birlikte yenilenir.
