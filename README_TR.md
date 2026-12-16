# Sancak

[Sefer rehberi](https://github.com/theomgdev/sancak/wiki) · [Topluluk](https://github.com/theomgdev/sancak/discussions) · [Kod haritası](https://github.com/theomgdev/sancak/wiki/Kod)

[**Tarayıcıda oyna**](https://theomgdev.github.io/sancak/) · [Dünya nasıl kuruluyor?](https://theomgdev.github.io/tr/projeler/sancak/) · [English](README.md)

[![Sancak açılış ekranında dağlar, taş köprü ve kale](docs/gallery/sancak.jpg)](https://theomgdev.github.io/sancak/)

Bir avuç yol arkadaşıyla şehir kapısındasın. Heybendeki yünü öteki pazara götürebilir, ayaklanan bir şehrin beyine arka çıkabilir ya da bir harabenin peşine düşebilirsin. Gün gelir, aldığın kararların sonucunu sancağı devralan varisin görür.

Sancak, Anadolu’dan esinlenen tek oyunculu bir ortaçağ rol yapma oyunu. JavaScript ve WebGL ile tarayıcıda çalışır. WebGL yoksa resimli atlas açılır. Üyelik ve kurulum gerekmez. Sefer kayıtları oynadığın tarayıcının profilinde kalır.

| Nehir kıyısında Gelanburg | Geceleri Dotekkent |
| --- | --- |
| ![Gelanburg’un taş köprüsü](docs/gallery/gelanburg.jpg) | ![Dotekkent’in ışıklı ahşap surları](docs/gallery/dotekkent.jpg) |

**H** ile zamanı durdurup manzarayı seyret. **M** atlası açar, **F** bölüğünü bulur. Ayrıntıları görmek için masaüstü tarayıcı önerilir.

**B** ile Sancak defterini aç. Gazilerinden birini yoldaşlığa yükselt, bir vakıf kur ya da Limanlar sayfasından ilk ada seferini planla. **J** doğrudan vakayinameyi açar.

## Ana ekrana ekleme ve sefer yedekleri

**Sancak’ı ekle** ile desteklenen cihazlarda oyunu ayrı bir pencereden açabilirsin. Kurulum isteğe bağlıdır. İlk kez internete bağlıyken aç ve **Yedekler → Çevrimdışı oynamaya hazır** yazısını bekle. Sonradan açılan sahneler de saklanır. Çevrimdışıyken yerel yazı tipleri kullanılabilir. Güncelleme için tüm oyun pencerelerini kapatıp aç. Site verilerini silmek çevrimdışı kopyayı ve kayıtları kaldırır. Özellikle Safari’de uygulama ile tarayıcı farklı kayıt alanları kullanabilir.

1. Kurulumdan veya uzun bir aradan önce **Yedekler** → **.sancak indir** ile seferini sakla. Oyundayken **Ayarlar** → **Yedekler** o anki ilerlemeyi indirir.
2. Dosyanın kaydedildiğini kontrol et. Cihaz değiştiriyorsan dosyayı yeni cihaza taşı.
3. Hedefte ana menüden **Yedekler** → **Dosya seç** ile kendi dosyanı aç. Adı, hanedanı, günü ve tohumu kontrol et. **Yeni sefer olarak ekle** her zaman ayrı bir kayıt oluşturur.

Bulut eşitlemesi yoktur. Site verileri silinirse yeniden yükleyebilmek için dosyayı tarayıcının dışında sakla. Dosya şifrelenmez. Aktarım için HTTPS veya localhost gerekir.

## Neler var

- **Sonsuz dünya.** Her sefer bir tohumdan doğar. Ufka yürüdükçe yeni krallıklar, kültürler, şehirler ve yollar belirir.
- **Yaşayan siyaset.** Yedi özgün kültür, savaş açıp barış yapan krallıklar, yükselen ve düşen, taraf değiştiren hanedanlar, huyları ve hafızaları olan beyler.
- **Sıra tabanlı savaş.** Refleks yok: savaşlar safhalar halinde, taktik seçerek yapılır; arazi, hava ve günün saati önemlidir.
- **İçine girilen şehirler.** Çarşılar, demirciler, ozanlı ve tuhaf ziyaretçili meyhaneler, beylerin oturduğu kaleler, gece arka sokakları.
- **Ağırlığı olan seçimler.** Onur, merhamet ve yiğitlik dünyanın sana nasıl davrandığını değiştirir. Yalan yalanı doğurur. Yoldaşların yaptıklarını tartar.
- **Dış kaynak yok.** Resimler, portreler, armalar, iç mekânlar, müzik ve sesler çalışma anında kodla üretilir.

Oyun geliştirilmeye devam ediyor. Arayüz Türkçe ve İngilizce (beta); başka diller memnuniyetle karşılanır.

> Sancak 18 yaş ve üzeri içindir. Savaş, şiddet, esaret, entrika ve yetişkin temaları içerir; bunlar açık sahnelerle değil, anlatı ve sonuçlarla işlenir.

## Yerelde çalıştırmak

Derleme adımı ya da kurulacak paket yok.

```sh
git clone https://github.com/theomgdev/sancak.git
cd sancak
python3 -m http.server 8000   # herhangi bir statik dosya sunucusu olur
# http://localhost:8000 adresini aç
```

Testler Node'un yerleşik test aracıyla çalışır (Node 20 ya da üstü):

```sh
node --test tests/*.mjs
```

Karakter duruşlarını, portreleri, iç mekânları, savaş kamerasını ve yerleşim geometrisini hızlıca denetlemek için `npm run test:visual` çalıştır. [Chromium sahne aracı](docs/STAGES.md) iki dilde de görüntü alıp üst üste binen düğmeleri denetleyebilir.

[Çizim atölyesinde](https://theomgdev.github.io/sancak/tools/studio.html) turnuva hareketlerini kare kare incele, aynı portrenin yıllar içinde nasıl değiştiğine bak veya bir mekânı farklı saatlerde gör. Bağlantıyı paylaşarak başkasının da aynı örneği açmasını sağlayabilirsin.

## Katkı

[Kalite defteri ve denetim raporları](docs/qa/README.md) · [Topluluk ilkeleri](CODE_OF_CONDUCT.md)

`npm run test:campaign` ile farklı dünyalarda ticareti, ada seferlerini ve kayıt yüklemeyi sınayabilirsin. Bot geçici dünyalar kurar, tarayıcıdaki seferlerine dokunmaz.

**Kod yazmadan önce lütfen ayrıntılı bir issue aç.** Hata bildirimleri, denge notları, tasarım fikirleri ve araştırmalar çok değerli. Nedenini ve iyi bir issue'nun nasıl olduğunu [CONTRIBUTING_TR.md](CONTRIBUTING_TR.md) anlatıyor.

## Destek

Sancak'ı seviyor ve gelişimine destek olmak istiyorsan bağış bağlantıları burada yer alacak. 10 ABD doları ya da üzeri destek verenler lisanstaki ticari kullanım iznini alır.

## Lisans

Sancak **kaynağı açık** (source-available) bir projedir; OSI anlamında açık kaynak değildir. Lisans, Sancak Lisansı 1.0'dır: [PolyForm Noncommercial 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0) ile Sancak Ek Koşulları'ndan oluşur. Ticari olmayan amaçlarla okuyabilir, çalıştırabilir, değiştirebilir ve paylaşabilirsin; emeği geçeni anman ve çatallamaları aynı lisansla açık tutman gerekir. Ticari kullanım yazara, yazılı izni olanlara ve 10 ABD doları ya da üzeri bağış yapanlara (kişiye özel, devredilemez) açıktır. Bir yılda 1.000 ABD dolarından fazla kazanan bir çatallama, aşan kısmın %5'ini yazara öder. Oyunun oynanış videoları, yayınları ve rehberleri, para kazandırsa bile her zaman serbesttir.

Bağlayıcı metin İngilizce [LICENSE](LICENSE) dosyasıdır; Türkçe özeti [LICENSE_TR.md](LICENSE_TR.md) dosyasında. Üçüncü taraf bileşenler kendi lisanslarını korur; liste [CREDITS_TR.md](CREDITS_TR.md) dosyasında.

Ticari izin istemek ya da bir çatallamanın gelirini bildirmek için bu depoda "Licensing" başlıklı bir issue aç ya da [GitHub'da theomgdev](https://github.com/theomgdev) ile iletişime geç.
