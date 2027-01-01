# Çarşı, üretim ve nakit akışı
<!-- ui/trade ui/smithy sim/economy sim/merchant sim/guild sim/lender sim/homestead sim/saray sim/endowment -->

## Bir sefer gerçekten kârlı mı?

Bir köyden 8 çuvalı 10’ar altına alıp 13’e sattığını varsay. Brüt fark 24 altın. Fazladan iki günlük yol 18 altın tutarsa geriye 6 kalır. Fiyatı ilk çuval üzerinden çarpmak yanıltır. Büyük alışverişlerde **toplam bedeli** kontrol et. Stok değiştikçe sonraki birimin fiyatı da değişebilir.

Şehrin haftalık pazarını [[Takvim]] üzerinden bul. Gezgin satıcılar tahıl ve alet gibi temel mallar getirir, alıcılar da fazla stokun bir kısmını götürür. Kış ve savaş sevkiyatı azaltır. Kuşatma veya karantina sırasında bu kervanlar gelmez. Acil teslimatlarda haftalık pazara güvenmeden önce görev süreni kontrol et.

1. [[Pazar]] içinden kaynağı ve tüketiciyi eşleştir. İmalathanenin girdisini düzenli satan köyü, sonra ona yakın bir şehri seç.
2. Yük sınırını ve açlığını kontrol et. Pahalı malın ağırlık başına getirisi daha iyi olabilir. Kış, savaş ve kıtlık önceden bildiğin fiyatı değiştirebilir.
3. **B → Ticaret yolları** üzerinden düzenli bir hattın alım ve satım koşullarını gözden geçir. Depoda bırakılan stok, bölüğün yanındaki yükten ayrı izlenir. Yolun iki ucundan biri kapanırsa emirleri yeniden kontrol et.

## Parayı nereye bağlamalı?

| Tercih | Önce bak | Sonra izle |
| --- | --- | --- |
| Köy mülkü | Mevsimlik getiri ve masraf | Yağmadan sonra gereken onarım |
| Atölye | Hammadde fiyatı, çıktı talebi | Kâr ile sermayenin geri dönüşü |
| Kervan | Yoldaşın başka görevi ve yolun güvenliği | Yolculuk, kayıp ve gelir |
| Kervansaray | B → Kervansaray, kuruluş için {{saray.SARAY_COST}} altın | İşler ve yerel hareket |
| Vakıf | B → Vakıflar, yararlanacak yer | Halkın aldığı hizmet ve etkisi |

**Ahilik** sayfasında zanaat ve rütbeni takip et. Çırak, kalfa ve usta arasında ilerlerken hangi işin sayılacağını önce oku. Demircide işin malzeme ve bedelini, çıkacak eşyanın ağırlığını ve karakterin kuşanacağı yeri kontrol et. [[Esya]] katalog bedellerini gösterir.

## Sarraf

Borç süresi {{lender.LOAN_WEEKS}} hafta. Emanetin yalnızca ilk {{lender.DEPOSIT_CAP}} altınından haftalık pay hesaplanır. Borç ve emanet hesaplarını ayrı kontrol et. Gecikince tahsildar ve haciz aşamaları gelebilir. Borcu temerrüde düşürmek başka şehirde de {{lender.WORD_DAYS}} gün yeni kredi almanı engelleyebilir.
