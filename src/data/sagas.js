// Sancak — culture sagas ("destanlar"): one three-step chain per culture. Generated content; Turkish is the
// source text, English comes through the dictionary. fx keys are read by sim/sagas.js.
export const SAGAS = {
 "steppe": {
  "title": "İlk Kağanın Yayı",
  "intro": "Obanın en yaşlısı ateşe bir tutam at kılı atıyor: \"İlk kağanın yayı öldüğü gün üçe kırıldı; üç parçası üç yere dağıldı. Kim üçünü birleştirirse bozkır onu dinler, derler. Masal mı, değil mi, bilmem. Ama sen bir sancak taşıyorsun.\"",
  "steps": [
   {
    "place": "village",
    "title": "Çadır direği",
    "arrive": "İlk parça {p1} köyünde, bir çoban ailesinin çadırında direk olmuş. Boynuz ile ağaç kaynaşmış; çocuklar ona kurt dişi asmış. Aile parçanın ne olduğunu biliyor.",
    "choices": [
     {
      "label": "Aileye bir sürü koyun bırak (150 altın)",
      "after": "Çadır yeni bir direkle kuruluyor. Aile seni kapıya kadar uğurluyor; çocuklar kurt dişini sana veriyor.",
      "fx": {
       "gold": -150,
       "needGold": 150,
       "generosity": 1,
       "notables": 5
      }
     },
     {
      "label": "Ailenin oğluyla at yarışına gir (Binicilik 60)",
      "after": "Üç tepe, bir dere. Burun farkıyla kazanıyorsun. Oğul gülüyor: \"Parça zaten senin olacaktı; ama şimdi hak ettin.\"",
      "fx": {
       "valor": 1,
       "renown": 2,
       "notables": 3
      },
      "need": {
       "skill": "riding",
       "at": 60
      }
     },
     {
      "label": "İşaretlerini kopyala, parçayı bırak",
      "after": "Yayın üstündeki oymaları deriye çiziyorsun. Aile şaşırıyor; parça çadırda kalıyor ama hikâye seninle geliyor.",
      "fx": {
       "calculating": 1,
       "mercy": 1
      }
     }
    ]
   },
   {
    "place": "castle",
    "title": "Beyin kılıcı",
    "arrive": "İkinci parça {p1} kalesinin beyinde. Onu kılıcının kabzasına sarmış. \"Bu parça bana kaganlık hakkı verir\" diyor. \"Yanımda dur, birlikte isteriz.\"",
    "choices": [
     {
      "label": "Ona yemin et, parçayı birlikte taşıyın",
      "after": "Bey parçayı sana emanet ediyor; karşılığında sözün onda. Kale meclisi alkışlıyor.",
      "fx": {
       "lord": 10,
       "mem": "honoured",
       "honor": 1
      }
     },
     {
      "label": "Hakkının olmadığını yüzüne söyle",
      "after": "Salon donuyor. Sonra bey gülüyor ve parçayı masaya atıyor: \"Al öyleyse. Bakalım bozkır seni mi dinleyecek.\" Gözlerinde kin var.",
      "fx": {
       "lord": -10,
       "mem": "scorned",
       "valor": 2
      }
     },
     {
      "label": "Parçayı satın al (300 altın)",
      "after": "Bey altını sayıyor. \"Kaganlık da satılık demek\" diye homurdanıyor, ama parçayı veriyor.",
      "fx": {
       "gold": -300,
       "needGold": 300,
       "calculating": 1
      }
     }
    ],
    "echo": [
     "Çobanların sürüsünü duyan bey seni cömert biri sanıyor.",
     "At yarışının haberi buraya kadar gelmiş; kalenin atlıları seni merakla süzüyor.",
     "Deriye çizdiğin oymaları gören bey bir an duraksıyor: \"Sen yayı okuyabiliyor musun?\""
    ]
   },
   {
    "place": "hideout",
    "title": "Kurtların sığınağı",
    "arrive": "Son parça {p1} yuvasındaydı. Haydut reisi kendini ilk kaganın torunu sanıyordu; parçayı göğsüne bağlamış. Artık üç parça elinde. Bozkır bekliyor.",
    "choices": [
     {
      "label": "Yayı hana sun",
      "after": "Han yayı kurultayda kaldırıyor. Bütün beyler diz çöküyor; adın onun yanında anılıyor.",
      "fx": {
       "ruler": 15,
       "renown": 8,
       "honor": 1
      }
     },
     {
      "label": "Yayı kendine sakla",
      "after": "Usta bir yaycı üç parçayı birleştiriyor. Kirişi gerdiğinde bölükte kimse ses çıkarmıyor. Obalar senin adını fısıldıyor.",
      "fx": {
       "valor": 2,
       "renown": 12,
       "morale": 10,
       "pskill": {
        "bow": 200
       }
      }
     },
     {
      "label": "Kurultayda yak, klanlar barışsın",
      "after": "Ateş yayı yutuyor. Beyler önce öfkeleniyor, sonra susuyor. \"Artık kimse ona sahip olamaz\" diyor yaşlılar, \"kimse de onun için ölmeyecek.\"",
      "fx": {
       "mercy": 2,
       "renown": 6,
       "ruler": 5,
       "notables": 6
      }
     }
    ],
    "echo": [
     "Yemin ettiğin bey haberi alınca sana bir atlı gönderiyor: \"Sözünü unutma.\"",
     "Yüzüne gerçeği söylediğin bey, parçaları birleştirmeni kıskançlıkla izliyor.",
     "Satın aldığın parça kesende ağırlık yapmış gibi; ama işte, üçü bir arada."
    ]
   }
  ]
 },
 "north": {
  "title": "Batık Geminin Şarkısı",
  "intro": "Limandaki yaşlı skald kadehini kaldırıyor: \"Kara Fırtına gemisi yüz yıl önce batırıldı. Mürettebat ihanete uğradı, adları şarkılardan silindi. Şarkının sonunu bulan, onları Valhal'a değil, belleğe geri götürür.\"",
  "steps": [
   {
    "place": "village",
    "title": "Kıyıdaki ihtiyar",
    "arrive": "{p1} köyünde, gemiyi batıranların son torunu yaşıyor: yaşlı, kör ve yoksul bir balıkçı. Atalarının sırrını biliyor ama söylemek istemiyor.",
    "choices": [
     {
      "label": "Sabırla dinle, bir gün kal",
      "after": "Gece yarısı ihtiyar konuşuyor: atası bir yarlın altınıyla gemiyi sığa sürmüş. \"Utancım benimdir\" diyor, \"ama artık senin de.\"",
      "fx": {
       "hours": 24,
       "mercy": 1,
       "honor": 1
      }
     },
     {
      "label": "Ona kış için odun ve balık bırak (80 altın)",
      "after": "Yaşlı adam ağlıyor ve sırrı anlatıyor. Köy seni cömert bir yabancı olarak anıyor.",
      "fx": {
       "gold": -80,
       "needGold": 80,
       "generosity": 1,
       "notables": 4
      }
     },
     {
      "label": "Köyün önünde utancını haykır",
      "after": "Köy toplanıyor, ihtiyar her şeyi itiraf ediyor. Gerçek ortada ama bir yaşlı kendi köyünde yalnız kaldı.",
      "fx": {
       "mercy": -2,
       "valor": 1,
       "notables": -4
      }
     }
    ]
   },
   {
    "place": "castle",
    "title": "Yarlın hazinesi",
    "arrive": "Altını veren yarlın soyu hâlâ {p1} kalesinde. Bugünkü yarl atasının utancını bilmiyor; hazinesinde Kara Fırtına'nın kırık pruvası duruyor.",
    "choices": [
     {
      "label": "Yarla gerçeği özel olarak anlat",
      "after": "Yarl uzun süre susuyor. Sonra pruvayı sana veriyor: \"Atamın borcunu ben öderim.\"",
      "fx": {
       "lord": 8,
       "mem": "honoured",
       "honor": 1
      }
     },
     {
      "label": "Meclisin önünde açıkla",
      "after": "Salon çalkalanıyor. Yarl yüzünü kaybediyor ama pruvayı vermek zorunda. Seni affetmeyecek.",
      "fx": {
       "lord": -12,
       "mem": "scorned",
       "renown": 4,
       "valor": 1
      }
     },
     {
      "label": "Pruvayı gece kaçır",
      "after": "Kimse görmeden pruva sırtınızda. Yarl sabah bir şeyin eksik olduğunu fark etmeyecek bile.",
      "fx": {
       "honor": -1,
       "calculating": 1,
       "crime": 6
      }
     }
    ],
    "echo": [
     "Yaşlı balıkçının anlattıkları yarlın atasının adıyla bitiyordu.",
     "Odun ve balık bıraktığın köyden bir genç seninle geldi; yarlın kapısını o gösteriyor.",
     "Köyde olanların haberi yarla da ulaşmış; kapıda soğuk karşılanıyorsun."
    ]
   },
   {
    "place": "town",
    "title": "Şarkının sonu",
    "arrive": "{p1} limanında skaldlar toplanmış. Pruva ve gerçek elinde. Şimdi şarkının sonunu söyleyecek kişi sensin.",
    "choices": [
     {
      "label": "Mürettebatın adlarını tek tek oku",
      "after": "Kırk iki ad, kırk iki kadeh. Limanda kimse ayakta kalmıyor; herkes diz çöküyor. Skaldlar yeni şarkıya senin adını da ekliyor.",
      "fx": {
       "honor": 2,
       "renown": 10,
       "notables": 6
      }
     },
     {
      "label": "Pruvayı denize geri ver",
      "after": "Pruva dalgaların arasında kayboluyor. Sessizlik. Sonra bir yaşlı kadın şarkıya başlıyor ve liman ona katılıyor.",
      "fx": {
       "mercy": 1,
       "renown": 7,
       "morale": 8
      }
     },
     {
      "label": "Pruvayı sancağının önünde taşı",
      "after": "Kara Fırtına'nın pruvası artık bölüğünün önünde. Kuzeyliler sana yeni bir lakap takıyor: Fırtına Taşıyan.",
      "fx": {
       "valor": 2,
       "renown": 8,
       "troops": 6
      }
     }
    ],
    "echo": [
     "Yarlın sana verdiği pruva tuzla parlıyor; yarl da limanda, başı eğik.",
     "Mecliste utandırdığın yarlın adamları kalabalığın kıyısında homurdanıyor.",
     "Gece kaçırdığın pruvayı görenler nereden bulduğunu soruyor; cevap vermiyorsun."
    ]
   }
  ]
 },
 "west": {
  "title": "Kayıp Şövalyenin Kalkanı",
  "intro": "Şehrin yaşlı arma ustası tozlu bir defteri açıyor: \"Beyaz Şövalye, iki krallık arasındaki savaşı tek bir düelloyla bitirdi ve ortadan kayboldu. Kalkanı bulunursa, barışın sözleşmesi de bulunur. O sözleşme bugün hâlâ çiğneniyor.\"",
  "steps": [
   {
    "place": "village",
    "title": "Manastırın mezarlığı",
    "arrive": "{p1} köyünün manastırında adsız bir mezar var; taşında yalnızca bir kalkan oyması. Keşişler mezarın açılmasını istemiyor.",
    "choices": [
     {
      "label": "Keşişlerin rızasını al, dua ile aç",
      "after": "Bir gün dua, bir gün kazı. Mezarda bir mühür yüzüğü ve bir mektup var: kalkan bir kaleye bırakılmış.",
      "fx": {
       "hours": 48,
       "honor": 1,
       "notables": 4
      }
     },
     {
      "label": "Manastıra bağış yap (120 altın)",
      "after": "Keşişler mezarı kendileri açıyor ve mektubu sana veriyor. Başrahip seni dualarına katacağını söylüyor.",
      "fx": {
       "gold": -120,
       "needGold": 120,
       "generosity": 1,
       "notables": 5
      }
     },
     {
      "label": "Gece mezarı aç",
      "after": "Kürek sesi, ay ışığı. Mektubu buluyorsun ama sabah keşişler bozulmuş toprağı görüyor.",
      "fx": {
       "honor": -1,
       "notables": -5,
       "valor": 1
      }
     }
    ]
   },
   {
    "place": "castle",
    "title": "Kontun salonu",
    "arrive": "Kalkan {p1} kalesinin salonunda asılı, ama kont onun kime ait olduğunu bilmiyor. Sözleşmenin metni kalkanın iç yüzüne kazınmış: sınır köyleri iki krallığa da vergi vermeyecek.",
    "choices": [
     {
      "label": "Konta yazıyı göster, adil olmasını iste",
      "after": "Kont okuyor, kızarıyor, sonra kabul ediyor: sınır köylerinden vergi alınmayacak. Kalkanı sana emanet ediyor.",
      "fx": {
       "lord": 6,
       "mem": "honoured",
       "honor": 1,
       "mercy": 1
      }
     },
     {
      "label": "Sessizce satın al (250 altın)",
      "after": "Kont eski bir kalkana bu kadar para verilmesine şaşırıyor ve memnun oluyor. Yazıdan haberi yok.",
      "fx": {
       "gold": -250,
       "needGold": 250,
       "calculating": 1
      }
     },
     {
      "label": "Kontu düelloya davet et (Tek El 80)",
      "after": "Avluda kılıçlar çarpışıyor; kont yere düşüyor. Kalkan senin, ama kont bu yenilgiyi unutmayacak.",
      "fx": {
       "valor": 2,
       "lord": -8,
       "mem": "scorned",
       "renown": 3
      },
      "need": {
       "skill": "oneHanded",
       "at": 80
      }
     }
    ],
    "echo": [
     "Keşişlerin dua ile verdiği mektup kontun atasının adını taşıyor.",
     "Bağış yaptığın başrahip konta seni övgüyle yazmış.",
     "Mezarı gece açan yabancının söylentisi buraya kadar gelmiş; kont şüpheli."
    ]
   },
   {
    "place": "town",
    "title": "İki krallığın pazarı",
    "arrive": "{p1} pazarında iki krallığın tüccarları, sınır köylülerinin vergi şikâyetleri. Kalkan elinde; sözleşme gün ışığına çıkabilir.",
    "choices": [
     {
      "label": "Kalkanı meydanda göster, sözleşmeyi oku",
      "after": "Kalabalık önce susuyor, sonra coşuyor. Sınır köyleri seni kurtarıcı sayıyor; krallar ise rahatsız.",
      "fx": {
       "honor": 2,
       "renown": 10,
       "notables": 8,
       "ruler": -5
      }
     },
     {
      "label": "Kalkanı krala sun",
      "after": "Kral kalkanı sarayına astırıyor. Sözleşme saray arşivinde; belki uygulanır, belki unutulur. Ama kral seni hatırlayacak.",
      "fx": {
       "ruler": 15,
       "renown": 6,
       "calculating": 1
      }
     },
     {
      "label": "Kalkanı taşı, Beyaz Şövalye'nin yolunu sür",
      "after": "Ağır, beyaz bir kalkan. Adamların sana bakışı değişiyor. Destanın kahramanı artık bir hikâye değil.",
      "fx": {
       "valor": 2,
       "renown": 8,
       "morale": 10,
       "pskill": {
        "oneHanded": 150
       }
      }
     }
    ],
    "echo": [
     "Vergi kaldıran kontun köylüleri pazarda seni tanıyor ve selamlıyor.",
     "Kalkanın yazısı hâlâ kimsenin bilmediği bir sır.",
     "Düelloda yendiğin kontun adamları pazarda seni gözetliyor."
    ]
   }
  ]
 },
 "desert": {
  "title": "Kum Altındaki Kuyu",
  "intro": "Su taşıyıcılarının yaşlı başı avucuna bir taş koyuyor: \"Bu taş kayıp Yedi Kuyu'nun ilkinden. Kuyular kurudu derler, oysa kum onları örttü. Yedinciyi bulan, çölü kervansız aşar.\"",
  "steps": [
   {
    "place": "village",
    "title": "Vahanın haritası",
    "arrive": "{p1} vahasında bir kadın, kuyuların haritasını halısına dokumuş. Halı onun çeyizi; satmak istemiyor.",
    "choices": [
     {
      "label": "Halının desenini ezberle (bir gün)",
      "after": "Bir gün boyunca desenlere bakıyorsun; kadın her düğümün anlamını anlatıyor. Sabah harita aklında.",
      "fx": {
       "hours": 24,
       "calculating": 1,
       "notables": 3
      }
     },
     {
      "label": "Çeyizine bir katkı yap (100 altın)",
      "after": "Kadın gülümsüyor ve halının bir köşesini kesip sana veriyor: kuyunun düğümü orada.",
      "fx": {
       "gold": -100,
       "needGold": 100,
       "generosity": 1,
       "notables": 5
      }
     },
     {
      "label": "Halıyı zorla al",
      "after": "Kadının çığlığı vahada yankılanıyor. Harita elinde ama vaha seni bir daha karşılamayacak.",
      "fx": {
       "mercy": -2,
       "honor": -1,
       "notables": -8
      }
     }
    ]
   },
   {
    "place": "castle",
    "title": "Emirin sarnıcı",
    "arrive": "Haritanın gösterdiği yer {p1} kalesinin altı. Emir, kalenin sarnıcının aslında eski bir kuyu olduğunu biliyor ve suyu tüccarlara pahalıya satıyor.",
    "choices": [
     {
      "label": "Emire suyu yolculara açmasını öner",
      "after": "Emir hesap yapıyor: yolcu gelirse kervansaray dolar. Kabul ediyor ve sana kuyunun ağzını gösteriyor.",
      "fx": {
       "lord": 6,
       "mem": "honoured",
       "notables": 4
      },
      "need": {
       "skill": "charm",
       "at": 50
      }
     },
     {
      "label": "Kuyudan su almak için ödeme yap (150 altın)",
      "after": "Emirin kâhyası seni sarnıca indiriyor. Duvarda bir kitabe: ikinci kuyunun yönü.",
      "fx": {
       "gold": -150,
       "needGold": 150,
       "calculating": 1
      }
     },
     {
      "label": "Gece sarnıca gizlice in",
      "after": "Karanlıkta ip, taş, su sesi. Kitabeyi buluyorsun ama bir muhafız seni görüyor ve kaçıyorsun.",
      "fx": {
       "honor": -1,
       "crime": 8,
       "lord": -5,
       "mem": "scorned"
      }
     }
    ],
    "echo": [
     "Halının desenleri gözünün önünde: sarnıcın taşları aynı düzende dizilmiş.",
     "Kadının kestiği halı köşesindeki düğüm emirin mührüne benziyor.",
     "Vahada olanlar duyulmuş; emirin adamları seni soğuk karşılıyor."
    ]
   },
   {
    "place": "town",
    "title": "Yedinci kuyu",
    "arrive": "{p1} şehrinin dışında kumun altında yedinci kuyu: taş bir ağız, soğuk su. Kimse bilmiyor. Ne yapacağını sen seçeceksin.",
    "choices": [
     {
      "label": "Kuyuyu herkese aç, bir çeşme kur (200 altın)",
      "after": "Çeşmenin başında kervanlar, çobanlar, çocuklar. Su taşıyıcılarının başı seni kucaklıyor. Adın bir taşa kazınıyor.",
      "fx": {
       "gold": -200,
       "needGold": 200,
       "generosity": 2,
       "renown": 12,
       "notables": 8
      }
     },
     {
      "label": "Yerini sultana bildir",
      "after": "Sultan kuyunun etrafına bir kervansaray kurduruyor. Saray seni sadık bir dost olarak anıyor.",
      "fx": {
       "ruler": 15,
       "renown": 6
      }
     },
     {
      "label": "Sır olarak sakla",
      "after": "Kuyunun yeri yalnızca sende. Bölüğün çölde artık suya muhtaç değil; kervanların sana sırrını soruyor.",
      "fx": {
       "calculating": 2,
       "renown": 4,
       "pskill": {
        "scouting": 150
       },
       "morale": 6
      }
     }
    ],
    "echo": [
     "Emirin açtığı kuyudan su içen yolcular sana yol gösteriyor.",
     "Sarnıçtaki kitabenin yönü seni doğruca buraya getirdi.",
     "Emirin muhafızları hâlâ sarnıca inen gölgeyi arıyor."
    ]
   }
  ]
 },
 "empire": {
  "title": "Despotun Mührü",
  "intro": "Arşivin yaşlı kâtibi titreyen elleriyle bir mumu yakıyor: \"Son meşru despotun mührü kayıp. Onu bulan, kimin taht hakkı olduğunu kanıtlayabilir. Ya da sonsuza dek susturabilir. Bu yüzden çok kişi onu arıyor ve çok kişi öldü.\"",
  "steps": [
   {
    "place": "town",
    "title": "Kâtiplerin kavgası",
    "arrive": "{p1} şehrinde iki kâtip ailesi mührün izini taşıyan defterin kendilerinde olduğunu iddia ediyor. Biri yalan söylüyor.",
    "choices": [
     {
      "label": "İki defteri karşılaştır (Kâhyalık 60)",
      "after": "Mürekkep, kâğıt, mühür izleri. Sahte defteri buluyorsun; gerçek aile minnettar.",
      "fx": {
       "honor": 1,
       "notables": 5
      },
      "need": {
       "skill": "steward",
       "at": 60
      }
     },
     {
      "label": "İkisine de para ver, ikisini de al (160 altın)",
      "after": "İki defter de elinde. Hangisi doğru, sonra anlarsın; iki aile de memnun.",
      "fx": {
       "gold": -160,
       "needGold": 160,
       "calculating": 1
      }
     },
     {
      "label": "Yalancıyı kadıya ihbar et",
      "after": "Kadı sahteciyi zindana atıyor. Gerçek defter senin ama sahteci ailenin kini de.",
      "fx": {
       "honor": 1,
       "mercy": -1,
       "renown": 2
      }
     }
    ]
   },
   {
    "place": "castle",
    "title": "Arkhonun kasası",
    "arrive": "Defterin izi {p1} kalesinin arkhonuna çıkıyor. Arkhon mührü kendi taht hakkı için saklıyor ve sana bir anlaşma öneriyor.",
    "choices": [
     {
      "label": "Anlaşmayı kabul et, mührü birlikte saklayın",
      "after": "Arkhon mührü sana emanet ediyor; karşılığında taht davasında yanında olacaksın. Tehlikeli bir dostluk.",
      "fx": {
       "lord": 12,
       "mem": "honoured",
       "calculating": 1
      }
     },
     {
      "label": "Mührün kimseye ait olmadığını söyle",
      "after": "Arkhon gülüyor ama gözleri gülmüyor. Mührü masaya bırakıyor: \"Götür. Ama artık düşmanımsın.\"",
      "fx": {
       "lord": -12,
       "mem": "scorned",
       "honor": 2
      }
     },
     {
      "label": "Mührü sahtesiyle değiştir",
      "after": "Usta bir taklitçi bir gecede sahte mühür yapıyor. Arkhon farkında değil; gerçeği koynunda.",
      "fx": {
       "honor": -2,
       "calculating": 1,
       "gold": -100,
       "needGold": 100
      }
     }
    ],
    "echo": [
     "Gerçek ailenin defteri arkhonun atasının mühür kaydını gösteriyor.",
     "İki defter iki ayrı yol gösteriyor; ama ikisi de bu kalede kesişiyor.",
     "Zindana attırdığın sahtecinin akrabaları arkhonun hizmetinde; kapıda seni tanıyorlar."
    ]
   },
   {
    "place": "town",
    "title": "Tahtın önünde",
    "arrive": "{p1} sarayında taht davası görülüyor. Mühür elinde. Söyleyeceğin tek söz bir hanedanı yükseltir ya da yıkar.",
    "choices": [
     {
      "label": "Mührü bugünkü despota ver, tahtı sağlamlaştır",
      "after": "Despot mührü kaldırıyor; saray alkışlıyor. Davalar susuyor. Sana bir saray unvanı veriliyor.",
      "fx": {
       "ruler": 20,
       "renown": 8
      }
     },
     {
      "label": "Mührü kır, kimse tahtı onunla istemesin",
      "after": "Mühür ikiye ayrılıyor. Saray şokta. Kimse kazanmadı, ama kimse de ölmeyecek.",
      "fx": {
       "mercy": 2,
       "honor": 1,
       "renown": 8
      }
     },
     {
      "label": "Mührü kendine sakla",
      "after": "Mühür koynunda. Saray seni korkuyla izliyor; artık her arkhon senin sözünü tartıyor.",
      "fx": {
       "calculating": 2,
       "renown": 10,
       "ruler": -10
      }
     }
    ],
    "echo": [
     "Anlaşma yaptığın arkhon sarayda, sana bakıp başını sallıyor.",
     "Düşmanın olan arkhon kalabalığın arasında; elini kılıcından ayırmıyor.",
     "Arkhonun kasasındaki sahte mühür hâlâ fark edilmedi."
    ]
   }
  ]
 },
 "forest": {
  "title": "Kutsal Meşenin Kökü",
  "intro": "Ormanın kıyısındaki bilici yere bir dal çiziyor: \"Büyük Meşe kesildi; kökü hâlâ yaşıyor. Üç köyün ateşi o kökten yakılırdı. Ateş sönerse ormanla insanın sözleşmesi de söner. Kökü bulup yeniden ateş yak.\"",
  "steps": [
   {
    "place": "village",
    "title": "Oduncunun suçu",
    "arrive": "{p1} köyünde Büyük Meşeyi kesen oduncu artık yaşlı. Kökün yerini bilen tek kişi o, ama köy onu lanetli sayıyor.",
    "choices": [
     {
      "label": "Oduncuyu köy önünde savun",
      "after": "Köy seni dinliyor; oduncu yıllar sonra ilk kez meydana çıkıyor ve kökün yerini anlatıyor.",
      "fx": {
       "mercy": 1,
       "honor": 1,
       "notables": 3
      }
     },
     {
      "label": "Oduncuyu sessizce yola çıkar (bir gün)",
      "after": "Bir gün yürüyorsunuz; yolda oduncu her ağacın adını sayıyor. Kökün yerine varıyorsunuz.",
      "fx": {
       "hours": 24,
       "mercy": 1
      }
     },
     {
      "label": "Köyün kararına uy, oduncuyu sürgün et",
      "after": "Köy memnun. Oduncu giderken kökün yerini bir çocuğa fısıldıyor; çocuk sana söylüyor.",
      "fx": {
       "mercy": -1,
       "notables": 6
      }
     }
    ]
   },
   {
    "place": "castle",
    "title": "Knezin avlusu",
    "arrive": "Kök {p1} kalesinin avlusunun altında; knez orada bir ahır yaptırmış. Ahırı yıkmak knezin onurunu kırar.",
    "choices": [
     {
      "label": "Knezi eski sözleşmeyle ikna et",
      "after": "Knez dedesinden duyduğu bir şarkıyı hatırlıyor ve ahırı kendi eliyle söküyor. Kök gün ışığında.",
      "fx": {
       "lord": 8,
       "mem": "honoured"
      },
      "need": {
       "skill": "charm",
       "at": 50
      }
     },
     {
      "label": "Yeni bir ahır için para ver (180 altın)",
      "after": "Knez memnun; yeni ahır kalenin öbür ucunda. Kök açığa çıkıyor.",
      "fx": {
       "gold": -180,
       "needGold": 180,
       "generosity": 1,
       "lord": 3
      }
     },
     {
      "label": "Gece ahırı yak",
      "after": "Alevler ahırı yutuyor, atlar kaçıyor. Kök açıkta ama knez yangını unutmayacak.",
      "fx": {
       "honor": -2,
       "valor": 1,
       "lord": -12,
       "mem": "scorned",
       "crime": 8
      }
     }
    ],
    "echo": [
     "Savunduğun oduncu seninle; knezi tanıyor, çocukken ona oyuncak oymuş.",
     "Oduncunun saydığı ağaç adları knezin bahçesindeki ağaçlarla aynı.",
     "Sürgün edilen oduncunun hikâyesi knezin kulağına gitmiş; seni sert biri sanıyor."
    ]
   },
   {
    "place": "village",
    "title": "Yeni ateş",
    "arrive": "{p1} köyünün meydanında kökten kesilen bir parça yanmaya hazır. Üç köyün ateşi senin elinde yeniden yanacak; ama nasıl?",
    "choices": [
     {
      "label": "Üç köyü birlikte çağır, ateşi paylaştır",
      "after": "Üç köy bir gece boyunca dans ediyor. Ateş üç meşaleye bölünüyor. Orman sessiz ama sanki memnun.",
      "fx": {
       "generosity": 1,
       "renown": 10,
       "notables": 8
      }
     },
     {
      "label": "Kökün yanına bir fidan dik",
      "after": "Ateş yanıyor, fidan toprakta. Bilici gülüyor: \"Yüz yıl sonra yine meşe olacak.\" Ormanlılar seni yeşil adla anıyor.",
      "fx": {
       "mercy": 1,
       "renown": 8,
       "morale": 6,
       "pskill": {
        "scouting": 120
       }
      }
     },
     {
      "label": "Ateşi knezin kalesine götür",
      "after": "Ateş artık knezin ocağında; köylüler ondan ateş almak için kaleye gidecek. Knez memnun, köyler kırgın.",
      "fx": {
       "ruler": 10,
       "lord": 6,
       "notables": -4,
       "calculating": 1
      }
     }
    ],
    "echo": [
     "Ahırını kendi eliyle söken knez de meydanda, halkla birlikte.",
     "Yeni ahırın parasını ödediğin knez bir fıçı bal yollamış.",
     "Yanan ahırın dumanı hâlâ ufukta; knezin adamları meydanın kıyısında."
    ]
   }
  ]
 },
 "highland": {
  "title": "Taş Çemberin Yemini",
  "intro": "Yaşlı ozan gaydasını dizine yatırıyor: \"Yedi klan bir zamanlar taş çemberde yemin etti: biri yenilirse diğerleri gelir. Yemin unutuldu, klanlar birbirini yiyor. Yeminin üç tanığı vardı. Onları bul, yemini yeniden ettir.\"",
  "steps": [
   {
    "place": "village",
    "title": "Çobanın kavalı",
    "arrive": "İlk tanık {p1} köyünde yaşlı bir çoban: yemin günü çaldığı kavalı hâlâ saklıyor ama iki klan arasındaki bir kan davası yüzünden konuşmaktan korkuyor.",
    "choices": [
     {
      "label": "Kan davasını çöz, iki klanı barıştır",
      "after": "İki gün süren bir pazarlık, bir düğün sözü. Kan davası bitiyor; çoban kavalını sana veriyor.",
      "fx": {
       "hours": 48,
       "honor": 1,
       "mercy": 1,
       "notables": 6
      },
      "need": {
       "skill": "charm",
       "at": 40
      }
     },
     {
      "label": "Çobanı koruman altına al",
      "after": "Çoban artık senin bölüğünle yürüyor. Kavalını sana çalıyor ve yeminin sözlerini söylüyor.",
      "fx": {
       "valor": 1,
       "notables": 2
      }
     },
     {
      "label": "Kan bedelini öde, davayı kapat (150 altın)",
      "after": "Altın davayı kapatıyor ama yaralar kapanmıyor. Çoban konuşuyor.",
      "fx": {
       "gold": -150,
       "needGold": 150,
       "generosity": 1,
       "notables": 3
      }
     }
    ]
   },
   {
    "place": "castle",
    "title": "Reisin kılıcı",
    "arrive": "İkinci tanık {p1} kalesinin reisinin büyük babası. Reis yemini hatırlıyor ama başka klanlara güvenmiyor: \"Önce benim için savaş.\"",
    "choices": [
     {
      "label": "Reisin şampiyonuyla güreş (Atletizm 70)",
      "after": "Taşların arasında bir güreş. Şampiyon yere düşüyor; reis kahkahayla yeminin sözlerini tekrarlıyor.",
      "fx": {
       "valor": 1,
       "lord": 8,
       "mem": "honoured",
       "renown": 2
      },
      "need": {
       "skill": "athletics",
       "at": 70
      }
     },
     {
      "label": "Ona sadakat sözü ver",
      "after": "Reis elini sıkıyor. Klanına bir dost kazandırdın ama artık onun davaları da senin.",
      "fx": {
       "lord": 12,
       "mem": "honoured",
       "calculating": 1
      }
     },
     {
      "label": "Ona yalnızca gerçeği söyle: yemin herkes için",
      "after": "Reis kızıyor, sonra düşünüyor. \"Belki haklısın\" diyor, ama seni sevmiyor.",
      "fx": {
       "honor": 2,
       "lord": -6
      }
     }
    ],
    "echo": [
     "Barıştırdığın iki klanın haberi buraya gelmiş; reis seni ilgiyle dinliyor.",
     "Yanındaki çoban reisi tanıyor; çocukken onun için kaval çalmış.",
     "Kan bedelini ödediğin dava burada da konuşuluyor; reis bunu zayıflık sayıyor."
    ]
   },
   {
    "place": "village",
    "title": "Taş çember",
    "arrive": "{p1} köyünün yukarısındaki taş çemberde yedi klanın reisleri ya da elçileri toplanmış. Tanıklar seninle. Şimdi yemin edilecek ya da toprağa gömülecek.",
    "choices": [
     {
      "label": "Yemini yeniden ettir ve sen de et",
      "after": "Yedi el, bir taş. Sen sekizinci elsin. Klanlar seni yeminin bekçisi ilan ediyor.",
      "fx": {
       "honor": 2,
       "renown": 12,
       "ruler": 10,
       "troops": 6
      }
     },
     {
      "label": "Yemini et ama sen dışarıda kal",
      "after": "Klanlar yemin ediyor; sen tanıksın. Bağlı değilsin, ama herkes adını biliyor.",
      "fx": {
       "calculating": 1,
       "renown": 8,
       "notables": 6
      }
     },
     {
      "label": "Yemini klanlar değil, halk etsin",
      "after": "Çobanlar, demirciler, anneler taşlara dokunuyor. Reisler homurdanıyor ama yemin artık daha geniş.",
      "fx": {
       "mercy": 1,
       "generosity": 1,
       "renown": 8,
       "notables": 10,
       "ruler": -5
      }
     }
    ],
    "echo": [
     "Uğruna güreştiğin reis yemin taşının yanında duruyor.",
     "Sadakat sözü verdiğin reis senin sözünü bekliyor.",
     "Gerçeği söylediğin reis çemberin dışında; kollarını kavuşturmuş."
    ]
   }
  ]
 }
};
