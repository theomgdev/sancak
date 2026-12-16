import {HOURS} from '../src/sim/time.js';
// node tools/wiki.mjs [wiki checkout]. No network, clock or campaign mutations.
import {readFileSync,writeFileSync,existsSync,readdirSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import '../src/sim/game.js';
import {DAYS_PER_YEAR,DAYS_PER_SEASON,PREGNANCY,MONTH} from '../src/sim/calendar.js';
import {GOODS,WORKSHOPS,VILLAGE_TYPES} from '../src/data/goods.js';
import {TROOPS} from '../src/data/troops.js';
import {ITEMS} from '../src/data/items.js';
import {SKILLS,SKILL_INDEX,ATTRIBUTE_INDEX} from '../src/data/skills.js';
import {CULTURES} from '../src/data/cultures.js';
import {SAGAS} from '../src/data/sagas.js';
import {FAITHS,HEAL_PER} from '../src/sim/faith.js';
import {TACTICS} from '../src/sim/combat.js';
import {STANCES,SPECIAL_COST,MAX_EXCHANGES} from '../src/sim/tourney.js';
import {DIFFICULTY} from '../src/sim/difficulty.js';
import {SCHOOLS} from '../src/sim/dynasty.js';
import {BUILDINGS} from '../src/sim/fief.js';
import {ATTIRE} from '../src/sim/attire.js';
import {TIER_RENOWN} from '../src/sim/player.js';
import {LAWS} from '../src/sim/council.js';
import {FOUNDATIONS} from '../src/sim/endowment.js';
import {SHIPS} from '../src/sim/maritime.js';
import {PACTS} from '../src/sim/pacts.js';
import {CRISES} from '../src/sim/crises.js';
import {LORE} from '../src/sim/explore.js';
import {HOLDINGS} from '../src/sim/homestead.js';
import {RANKS} from '../src/sim/enlist.js';

const root=fileURLToPath(new URL('..',import.meta.url));
const read=f=>readFileSync(join(root,f),'utf8').replace(/\r\n/g,'\n');
const repo='https://github.com/'+(process.env.GITHUB_REPOSITORY || 'theomgdev/sancak');
const link=(slug,label)=>'['+label+']('+repo+'/wiki/'+slug+')';
const source=(f,label=f)=>{
  if(!existsSync(join(root,f))) throw Error('Missing reference '+f);
  return '['+label+']('+repo+'/blob/main/'+f+')';
};
const values=Object.values;
function table(head,rows){
  const line=r=>'| '+r.map(v=>String(v).replaceAll('|','\\|').replace(/\s+/g,' ')).join(' | ')+' |';
  if(!rows.length || rows.some(r=>r.length!==head.length || r.some(v=>v==null))) throw Error('Incomplete '+head);
  return [line(head),line(head.map(()=>'---')),...rows.map(line)].join('\n');
}
const pages=new Map();
function add(slug,title,body,files=[]){
  if(pages.has(slug))throw Error('Duplicate '+slug);
  const tail=files.length?'\n\n**Oyun kodu** · '+files.map(f=>source('src/'+f+'.js',f.split('/').pop())).join(' · '):'';
  pages.set(slug,{title,body:body.trim()+tail});
}
const rules={DAYS_PER_YEAR,DAYS_PER_SEASON,PREGNANCY,MONTH,HEAL_PER,SPECIAL_COST,MAX_EXCHANGES};
for(const name of ['attire','founding','sovereign','army','lender','camp','saray','enlist','council','hunt','yurt','bounty','sagas']){
  const mod=await import('../src/sim/'+name+'.js');
  for(const [k,v] of Object.entries(mod)) if(typeof v==='number') rules[name+'.'+k]=v;
}
const manual='docs/wiki';
for(const f of readdirSync(join(root,manual)).filter(f=>f.endsWith('.md')).sort()){
  const [title,refs,...lines]=read(manual+'/'+f).split('\n');
  if(!/^# .+/.test(title)||!refs.startsWith('<!-- '))throw Error(f);
  const body=lines.join('\n').replace(/\{\{([\w.]+)\}\}/g,(_,key)=>{
    if(!Object.hasOwn(rules,key))throw Error('Unknown rule '+key);
    return rules[key];
  });
  add(f.slice(0,-3),title.slice(2),body,refs.slice(5,-4).trim().split(' ').filter(Boolean));
}
const guideCount=pages.size;
for(const [,name] of read('src/ui/defter.js').matchAll(/^  \['\w+','([^']+)','[^']+',\w+Page\],/gm)){
  if(!pages.get('07-Defter')?.body.includes('| '+name+' |'))throw Error('Undocumented ledger page '+name);
}
if(!pages.has('English') || !pages.has('Gelistirme'))throw Error('Missing guide');
const qty=list=>list.map(x=>(x.n??x.rate)+' × '+GOODS[x.good].name).join(', ');
const skill=id=>SKILL_INDEX[id].name;
add('Takvim','Takvim, kültürler ve inanç',
  'Bir yıl '+DAYS_PER_YEAR+' gün. Bayramın başlangıcı kendi mevsiminin günüdür. Her şehirde ayrıca haftalık pazar kurulur.\n\n'+
  '## Sefer saati\n\n'+
  'Bir eyleme karar vermeden menüde geçirdiğin süre seferden düşmez. Atla yalnızca geçiş çizimini kapatır. Gece yarısını aşarsan ücret, pazar, iyileşme ve görev süreleri de yeni güne geçer. Yoldaşlar yürüyerek, görevlerini yaparak ve katıldıkları savaşlarla gelişir.\n\n'+
  table(['İş','Sefer süresi'],Object.entries({
    barber:'Berber',bath:'Hamam',bench:'Sıcak taş',heal:'Şifahane',book:'Kitap',feast:'Bayram',penance:'Kefaret',
    refine:'Ocak',melt:'Eritme',forge:'Dövme',armour:'Zırh',drill:'Talim',explore:'İnceleme',shrine:'Kısa mola',
    battle:'Meydan savaşı',raid:'Köy baskını',song:'Türkü',room:'Han odası ve köy molası',rest:'Tam gün dinlenme',
    prayer:'Dua',offering:'Adak',council:'Divan',audience:'Beylere ziyafet',net:'Dalyan',favour:'İyilik',
    dice:'Zar',highTable:'Yüksek masa',wall:'İnce duvar',round:'İkram',banquet:'Şölen',house:'Gece gezisi',
    field:'Tarla',rustle:'Ağıl',night:'Gece işi',company:'Geceye eşlik',beg:'Dilenme',kin:'Aileye yardım'
  }).map(([id,name])=>{
    const h=HOURS[id];if(!h)throw Error('Unknown activity '+id);
    return [name,h<1?h*60+' dakika':h+' saat'];
  }))+'\n\nYaralılar iyileşene kadar kalırsan gece yarısında durumları yeniden değerlendirilir. En çok '+HOURS.recovery/24+' gün kalırsın. Turnuva tur sayısına, deniz seferi rotaya ve havaya, köprü onarımı günün saatine bağlıdır.\n\n'+
  values(CULTURES).map(c=>{
    const f=FAITHS[c.id];
    return '## '+c.name+' · '+f.name+'\n\n'+f.creed+'\n\n'+f.temple+' · '+f.priest+' · '+SAGAS[c.id].title+'\n\n'+
      table(['Bayram','Mevsim','Gün','Süre','Gelenek'],f.festivals.map(v=>[v.name,({spring:'Bahar',summer:'Yaz',autumn:'Güz',winter:'Kış'})[v.season],v.day,v.len,v.line]));
  }).join('\n\n'),['data/cultures','sim/faith','sim/time','data/sagas']);
add('Pazar','Pazar cetveli ve imalat',
 'Taban fiyat altın, ağırlık birim başına kg. Arz, talep, mevsim ve pazarlık satış sonucunu değiştirir. Son sözü alışveriş ekranındaki miktar ve toplam söyler.\n\n'+
 table(['Mal','Taban','Kg','Gıda değeri','Tanım'],values(GOODS).map(i=>[i.name,i.basePrice,i.weight,i.foodValue,i.desc]))+
 '\n\n## Köyden çıkan mallar\n\nÜretim katsayıları köyün fiilî stokundan farklı olabilir.\n\n'+
 table(['İş kolu','Üretim'],VILLAGE_TYPES.map(v=>[v.name,qty(v.produces)]))+
 '\n\n## Atölye reçeteleri\n\n'+table(['Atölye','Taban bedeli','Girdi','Çıktı'],WORKSHOPS.map(v=>[v.name,v.cost,qty(v.inputs),qty(v.outputs)])),['data/goods','sim/economy']);
add('Hunerler','Hüner ve meziyet seçimleri',
 'Her eşikte aynı satırdaki iki seçenekten birini seç. İki sütunda yazan etkileri birlikte toplama.\n\n'+
 SKILLS.map(s=>'## '+s.name+' · '+ATTRIBUTE_INDEX[s.attr].name+'\n\n'+s.desc+'\n\n'+
 table(['Seviye','Birinci yol','İkinci yol'],s.perks.map(p=>[p.level,p.a.name+' — '+p.a.desc,p.b.name+' — '+p.b.desc]))).join('\n\n'),['data/skills','sim/player']);
function groups(list,group,body) {
  const map=new Map();
  for(const row of list){const k=group(row); if(!map.has(k))map.set(k,[]); map.get(k).push(row);}
  return [...map].map(([k,v])=>'## '+k+'\n\n'+body(v)).join('\n\n');
}
add('Birlikler','Birlikler ve terfi yolları',
 'Ücret ve tecrübe katalog değerleridir. Son sütun bir sonraki seçenekleri gösterir. Özel birlikler için ilgili defter sayfasına da bak.\n\n'+
 groups(values(TROOPS),u=>CULTURES[u.culture]?.name || 'Diğer birlikler',list=>
 table(['Birlik','Kademe','Ücret','Terfi XP','Sonraki'],list.map(u=>[u.name,u.tier,u.wage,u.upgrades?.length?u.xpToUpgrade:'—',u.upgrades?.map(k=>TROOPS[k].name).join(' / ')||'—']))),['data/troops','sim/corps']);
const labels={'1h':'Tek el','2h':'Çift el',polearm:'Uzun',bow:'Yay',xbow:'Arbalet',throw:'Fırlatma',ammo:'Mühimmat',shield:'Kalkan',head:'Baş',body:'Gövde',hands:'Eller',legs:'Bacaklar',cape:'Pelerin',horse:'Binek',harness:'Koşum'};
add('Esya','Eşya ve ağırlık cetveli',
 'Katalog bedeli ve ağırlığı. Siparişle üretilen parçaların özellikleri seçimine bağlıdır.\n\n'+
 groups(values(ITEMS),i=>labels[i.type],list=>table(['Eşya','Kademe','Altın','Kg','Kültür'],list.map(i=>[i.name,i.tier,i.price,i.weight,CULTURES[i.culture]?.name||'—']))),['data/items','sim/inventory']);
add('Meydan','Zorluklar, taktik kartları ve turnuva',
 table(['Yol','Hasar çarpanı','Ücret çarpanı','Etkisi'],DIFFICULTY.map(v=>[v.name,v.taken,v.wages,v.desc]))+
 '\n\n## Taktik kartları\n\n'+table(['Kart','Etkisi'],values(TACTICS).map(v=>[v.name,v.desc]))+
 '\n\n## Turnuva duruşları\n\n'+table(['Duruş','Üstün geldiği','Nefes','Etkisi'],values(STANCES).map(v=>[v.name,STANCES[v.beats].name,v.cost,v.desc]))+
 '\n\n## Hizmet rütbeleri\n\n'+table(['Rütbe','Tecrübe','Ücret'],RANKS.map(r=>[r.name,r.xp,r.wage])),['sim/difficulty','sim/combat','sim/tourney','sim/enlist']);
add('Diyar','Diyarın kurumları',
 '## Hanedan katmanları\n\n'+table(['Katman','Ün eşiği'],TIER_RENOWN.map((n,i)=>[i,n]))+
 '\n\n## Kılık ve pazar\n\n'+table(['Kılık','Alış çarpanı','Satış çarpanı','Karşılanma'],values(ATTIRE).map(x=>[x.name,x.buy,x.sell,x.seen]))+
 '\n\n## Fermanlar\n\n'+table(['Yasa','Sonuç'],values(LAWS).map(x=>[x.name,x.desc]))+
 '\n\n## Tımar inşaatı\n\n'+table(['Yapı','Temel iş','Üst seviye','Getiri'],values(BUILDINGS).map(x=>[x.name,x.cost,x.max,x.desc]))+
 '\n\n## Vakıf\n\n'+table(['Tür','Kuruluş','Etki'],values(FOUNDATIONS).map(x=>[x[0],x[2],x[3]]))+
 '\n\n## Köy yatırımları\n\n'+table(['Mülk','Bedel','Günlük taban','Tanım'],values(HOLDINGS).map(x=>[x.name,x.cost,x.daily,x.desc]))+
 '\n\n## Elçiler\n\n'+table(['Teklif','Açıklama'],values(PACTS).map(x=>[x.name[0],x.text[0]]))+
 '\n\n## Buhranlar\n\n'+table(['Buhran','Yardım','Destek'],values(CRISES).map(x=>[x.name[0],x.aid[0],x.fund[0]])),
 ['sim/player','sim/attire','sim/council','sim/fief','sim/endowment','sim/homestead','sim/pacts','sim/crises']);
add('Yol','Keşifler, gemiler ve eğitim',
 table(['İz','Hüner','Eylem'],values(LORE).map(x=>[x.name,skill(x.skill),x.action]))+
 '\n\n'+table(['Gemi','Altın','Kapasite','Hız'],values(SHIPS).map(x=>[x.name[0],x.cost,x.berths,x.speed]))+
 '\n\n'+table(['Eğitim','Hünerler'],values(SCHOOLS).map(v=>[v.name,v.skills.map(skill).join(' / ')])),['sim/explore','sim/maritime','sim/dynasty']);
const testSources=readdirSync(join(root,'tests')).filter(f=>f.endsWith('.mjs')).sort().map(f=>[f,read('tests/'+f)]);
const sim=readdirSync(join(root,'src/sim')).filter(f=>f.endsWith('.js')).sort();
add('Kod','Geliştirici için kod haritası',
  'Bir kuralın kaynağına gitmek için modül adına tıkla. Aynı isimli arayüz ve doğrudan içe aktaran testler varsa sağda görünür. Tam doğrulama için '+source('docs/qa/README.md','QA el kitabı')+'.\n\n'+
  table(['Simülasyon','Arayüz','İlgili testler'],sim.map(file=>{
    const ui='src/ui/'+file;
    const tests=testSources.filter(([,content])=>content.includes('/sim/'+file)).map(([f])=>f);
    return [source('src/sim/'+file,file),existsSync(join(root,ui))?source(ui,'UI'):'—',tests.slice(0,4).map(f=>source('tests/'+f,f.split('.')[0])).join(' · ')||'—'];
  })));
const nav=[...pages].map(([slug,{title}])=>'- '+link(slug,title));
const contents='## Oyuncu rehberi\n\n'+nav.slice(0,guideCount).join('\n')+'\n\n## Koddan güncellenen cetveller\n\n'+nav.slice(guideCount).join('\n');
add('Home','Sancak • Sefer rehberi',
  '[Oyuna gir](https://theomgdev.github.io/sancak/) · '+link('English','English quick start')+' · [Soru sor]('+repo+'/discussions/categories/q-a)\n\nİlk gününde kısa bir yol seç. Pazarın hesabını, bölüğünün erzağını ve bir sonraki durağı birlikte düşün. Bu defterde kararın nedenlerini, tablolarda geçerli oyun değerlerini bulabilirsin.\n\n'+contents);
add('_Sidebar','',link('Home','Sancak')+'\n\n'+contents);
add('_Footer','','[Düzeltme öner]('+repo+'/tree/main/docs/wiki) · '+source('tools/wiki.mjs','Cetveller nasıl oluşuyor?')+' · [Topluluk]('+repo+'/discussions)');
const output=resolve(process.argv[2] || join(root,'test-results/wiki-preview'));
mkdirSync(output,{recursive:true});
const hash=s=>createHash('sha256').update(s).digest('hex');
for(const [slug,{body}] of pages) {
  const heading=slug.startsWith('_')?'':'# '+pages.get(slug).title+'\n\n';
  const md=heading+body.replace(/\[\[([\w-]+)\]\]/g,(_,key)=>{
    if(!pages.has(key))throw Error('Broken link '+key);
    return link(key,pages.get(key).title);
  })+'\n';
  if(/\b(undefined|NaN)\b/.test(md)||md.includes('{{')) throw Error('Incomplete page '+slug);
  const dest=join(output,slug+'.md');
  if(existsSync(dest)){
    const old=readFileSync(dest,'utf8').replace(/\r\n/g,'\n');
    const stamp=old.match(/^<!-- sancak:([a-f0-9]+) -->\n/);
    if(!(slug==='Home' && old.trim()==='Welcome to the sancak wiki!') && (!stamp||hash(old.slice(stamp[0].length))!==stamp[1]))
      throw Error('Manual wiki change, reconcile first: '+slug);
  }
  writeFileSync(dest,'<!-- sancak:'+hash(md)+' -->\n'+md);
}
console.log(pages.size+' pages, '+sim.length+' simulation modules, '+values(ITEMS).length+' items');
