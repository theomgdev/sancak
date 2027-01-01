// Wayfarers: the small life of the road. Near you, now and then, someone else is on the move: a file
// of pilgrims, a wedding party with a drum, a wounded traveller by the ditch, a fugitive cutting across
// the fields, and at night in the woods a wolf pack. Each one is a party on the map (with its own figures
// in 3D), each one is a short choice when you meet it, and none of them fights anyone but you.
// They only appear near the player and go away when you leave them behind, so the world stays cheap.
import { t as Tt } from '../i18n/index.js';
import { RNG, hash } from '../core/rng.js';
import { PEASANTS } from '../data/troops.js';
import { addTroops, troopCount, healthyCount } from './game.js';
import { isPitched } from './camp.js';

export const WAYFARER_SORTS = ['pilgrims', 'wedding', 'wounded', 'fugitive'];
export const NEAR = 90;          // how far around you the road "lives"
export const MAX_NEAR = 2;       // at most this many at once around you
export const SPAWN_CHANCE = 0.02; // per hour, when there is room
export const FORGET = 160;       // left this far behind, they are gone
export const WOLF_BOLD = 30;     // a pack will only try a band of this many able men or fewer
export const SPEED = { pilgrims: 0.62, wedding: 0.72, wounded: 0, fugitive: 1.12, wolves: 1.3 };
export const COLOR = { pilgrims: '#d9d0b8', wedding: '#c2402c', wounded: '#8a6a50', fugitive: '#4e4438', wolves: '#6b6b66' };
const WOLF_LAND = new Set(['forest', 'taiga', 'snow', 'mountain', 'hills', 'marsh']);

export const isWayfarer = p => p && (p.kind === 'wayfarer' || p.kind === 'wolves');
export const sortOf = p => (p.kind === 'wolves' ? 'wolves' : p.sort);
export function wayfarerName(p) {
  return Tt({ pilgrims: 'Hacı kafilesi', wedding: 'Düğün alayı', wounded: 'Yaralı yolcu', fugitive: 'Kaçak', wolves: 'Kurt sürüsü' }[sortOf(p)] || 'Yolcular');
}
export function wayfarersNear(g, x, y, r = NEAR) {
  return Object.values(g.parties).filter(q => isWayfarer(q) && Math.abs(q.x - x) < r && Math.abs(q.y - y) < r);
}
// What the road brings depends on where and when: no weddings in winter, wolves in the woods at dusk,
// pilgrims thickest in the warm months.
export function sortWeights(g, biome, hour = g.hour) {
  const s = g.season, night = hour >= (g.daylight?.set ?? 18) || hour < (g.daylight?.rise ?? 6);
  const w = {
    pilgrims: (s === 'spring' || s === 'summer' ? 4 : s === 'winter' ? 1 : 2.5) * (night ? 0.3 : 1),
    wedding: (s === 'winter' ? 0 : s === 'autumn' ? 3 : 2) * (night ? 0.2 : 1),
    wounded: 2,
    fugitive: night ? 3 : 1.5,
    wolves: biome === 'desert' || biome === 'oasis' || biome === 'beach' ? 0
      : (WOLF_LAND.has(biome) ? 2.5 : s === 'winter' ? 1 : 0.25) * (s === 'winter' ? 2.2 : 1) * (night ? 1.6 : 0.15),
  };
  return w;
}
export function pickSort(g, rng, biome, hour = g.hour) {
  const w = sortWeights(g, biome, hour); let sum = 0; for (const k in w) sum += w[k];
  if (sum <= 0) return null;
  let r = rng.next() * sum; for (const k in w) { r -= w[k]; if (r <= 0) return k; }
  return 'wounded';
}
const dry = (g, x, y) => { const h = g.world.height(x, y); return h > 0.3 && g.world.biome(x, y, h) !== 'river' && g.world.biome(x, y, h) !== 'sea'; };
export function spawnWayfarer(g, rng, near, sort) {
  let x = 0, y = 0, ok = false;
  for (let t = 0; t < 14 && !ok; t++) {
    const a = rng.float(0, Math.PI * 2), r = rng.float(20, 42);
    x = near.x + Math.cos(a) * r; y = near.y + Math.sin(a) * r; ok = dry(g, x, y);
  }
  if (!ok) return null;
  const towns = g.settlementsNear(x, y, 220, ['town']), villages = g.settlementsNear(x, y, 90, ['village']);
  const byDist = (a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y);
  if (sort === 'wedding' && villages.length < 1) sort = 'pilgrims';
  if (sort === 'pilgrims' && !towns.length) sort = 'wounded';
  const kind = sort === 'wolves' ? 'wolves' : 'wayfarer';
  const p = g.makeParty(kind, x, y, {});
  p.sort = sort; p.tale = rng.int(0, 2); p.until = g.day + (sort === 'wounded' || sort === 'wolves' ? 2 : 4);
  const near1 = g.settlementsNear(x, y, 200, ['town', 'village', 'castle']).sort(byDist)[0];
  p.culture = near1?.culture || 'west'; p.home = near1?.id || null;
  if (sort === 'pilgrims') { addTroops(p, PEASANTS[0], rng.int(4, 9)); addTroops(p, PEASANTS[1], rng.int(2, 6)); p.dest = rng.pick(towns.sort(byDist).slice(0, 4)).id; p.gold = 40; }
  if (sort === 'wedding') { const vs = villages.sort(byDist); p.home = vs[0].id; p.dest = (vs[1] || vs[0]).id; addTroops(p, PEASANTS[0], rng.int(5, 9)); addTroops(p, PEASANTS[1], rng.int(4, 8)); p.gold = 60; }
  if (sort === 'wounded') { addTroops(p, PEASANTS[2] || PEASANTS[0], 1); p.troops[0].wounded = 1; p.gold = 25; }
  if (sort === 'fugitive') { addTroops(p, PEASANTS[0], 1); p.gold = 2; }
  if (sort === 'wolves') { p.pack = rng.int(3, 8); p.den = { x, y }; }
  p.mode = sort === 'wounded' ? 'resting' : 'roam';
  return p;
}
// once an hour: forget the ones left behind, maybe put someone new on the road ahead
export function wayfarerHour(sim) {
  const g = sim.g, pp = g.parties[g.player?.partyId]; if (!pp) return null;
  for (const q of Object.values(g.parties)) {
    if (!isWayfarer(q)) continue;
    if (g.day > q.until || Math.hypot(q.x - pp.x, q.y - pp.y) > FORGET) g.removeParty(q);
  }
  if (pp.inSettlement || pp.prisonerHold || g.player.enlisted || g._staying || g._sailing) return null;
  const now = g.day*24 + Math.floor(g.hour);
  if (now - (g.player.lastRoadHour ?? -Infinity) < (g.player.waiting ? 24 : 12)) return null;
  if (wayfarersNear(g, pp.x, pp.y).length >= MAX_NEAR) return null;
  const rng = new RNG(hash(g.day, (g.hour | 0) * 7 + 3, g.seed ^ Math.floor(pp.x) ^ Math.floor(pp.y)));
  if (!rng.chance(SPAWN_CHANCE * (g.player.waiting ? .5 : 1))) return null;
  const sort = pickSort(g, rng, g.world.biome(pp.x, pp.y)); if (!sort) return null;
  const q = spawnWayfarer(g, rng, pp, sort);
  if (q) g.player.lastRoadHour = now;
  if (q) g.notify(Tt({ pilgrims: 'Yolun ilerisinde bastonlu bir kafile ilahi söyleyerek yürüyor.', wedding: 'Uzaktan davul zurna sesi geliyor: yolda bir düğün alayı var.', wounded: 'Gözcülerin yol kenarında yatan birini gördü.', fugitive: 'Tarlaların arasında biri koşuyor; arkasından toz kalkıyor.', wolves: 'Ağaçların arasından kurt ulumaları geliyor.' }[q.sort]), q.sort === 'wolves' ? 'war' : 'info', { type: 'party', id: q.id });
  return q;
}
export function thinkWayfarer(sim, p) {
  const g = sim.g;
  if (p.sort === 'wounded' || p.resting) { p.path = null; p.mode = 'resting'; return; }
  if (p.path && p.path.length) return;
  if (p.sort === 'fugitive') {
    // away from the nearest seat of justice, across whatever is open
    const s = g.settlementsNear(p.x, p.y, 120, ['town', 'castle']).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    const a = s ? Math.atan2(p.y - s.y, p.x - s.x) + sim.rng.float(-0.6, 0.6) : sim.rng.float(0, 6.28);
    for (let t = 0; t < 6; t++) { const x = p.x + Math.cos(a + t * 0.4) * 30, y = p.y + Math.sin(a + t * 0.4) * 30; if (sim.pf.speedAt(x, y) > 0) { sim.setDestination(p, x, y, null); break; } }
    p.mode = 'flee'; return;
  }
  const s = g.settlements[p.dest];
  if (!s) { g.removeParty(p); return; }
  if (Math.hypot(s.x - p.x, s.y - p.y) < 3) { g.removeParty(p); return; }
  sim.setDestination(p, s.x, s.y, { type: 'settlement', id: s.id }); p.mode = 'travel';
}
// a pack goes after a small band at night, or in winter by day; a pitched camp's fires keep it off
export function wolvesWant(g, w, pp) {
  if (!pp || pp.inSettlement || pp.prisonerHold || g.player.enlisted || g._sailing) return false;
  if (isPitched(g)) return false;
  if (!(g.isNight || g.season === 'winter')) return false;
  return healthyCount(pp) <= WOLF_BOLD;
}
export function thinkWolves(sim, w) {
  const g = sim.g, pp = g.parties[g.player?.partyId];
  if (pp && wolvesWant(g, w, pp) && Math.hypot(pp.x - w.x, pp.y - w.y) < 16) {
    if (sim.steerTo(w,pp.x,pp.y,{ type:'party', id:pp.id })) { w.mode = 'chase'; return; }
    w.target = null;
  }
  if (w.mode === 'chase') { w.target = null; w.path = null; }
  if (w.path && w.path.length) return;
  const c = w.den || w;
  for (let t = 0; t < 5; t++) {
    const a = sim.rng.float(0, Math.PI * 2), r = sim.rng.float(4, 22), x = c.x + Math.cos(a) * r, y = c.y + Math.sin(a) * r;
    if (sim.pf.speedAt(x, y) > 0) { sim.setDestination(w, x, y, null); w.mode = 'roam'; break; }
  }
}

// ---- the road's choices ----------------------------------------------------------------------------
// Each option: label, tip, fx (applied by ui/wayfarer.js), after (the line you read once it is done).
// fx keys: gold, honor, mercy, generosity, valor, morale (cheer for 3 days), renown, skill [id, xp],
// food (units given), recruit (n), wound (n), hours (time lost), crime (in the nearest realm), lair (reveal),
// legend (reveal a named place's legend), rel (relation with the nearest village's or town's notables)
export function wayfarerOptions(g, p, pp, ctx = {}) {
  const sort = sortOf(p), tale = p.tale || 0, food = ctx.food || 0, room = ctx.room ?? 99;
  const med = ctx.medicine || 0, able = healthyCount(pp), dest = g.settlements[p.dest]?.name || Tt('şehre'), home = g.settlements[p.home]?.name || Tt('köyden');
  const O = [];
  if (sort === 'pilgrims') {
    const shrine = [Tt('Ak Taş Tapınağı'), Tt('Üç Pınar Ziyareti'), Tt('Yaşlı Ermişin Türbesi')][tale];
    O.text = Tt('<p>Bastonlu, toz içinde bir kafile; önde yaşlı bir kadın ilahi mırıldanıyor. {p1} yolunda {p2} ziyaretine gidiyorlar. Seni görünce yol veriyorlar, biri elini göğsüne koyup selam veriyor.</p>', { p1: dest, p2: shrine });
    O.push({ value: 'alms', label: Tt('Sadaka ver (30 altın)'), disabled: g.player.gold < 30, tip: Tt('Şerefin ve cömertliğin artar; adın ilahilerle yola düşer.'), fx: { gold: -30, honor: 2, generosity: 2, renown: 2 }, after: Tt('Yaşlı kadın parayı kesesine değil, alnına götürüp öpüyor. Kafile senin adını katarak yeni bir ilahiye başlıyor; ses tepeyi aşıp uzaklaşıyor.') });
    O.push({ value: 'bless', label: Tt('Bölüğün için dua iste'), tip: Tt('Adamların üç gün daha gönüllü yürür.'), fx: { morale: 6, hours: 1 }, after: Tt('Hacılar adamlarının arasında dolaşıp her birinin alnına bir parmak toz sürüyor. En katı yüzlü askerin bile gözleri yumuluyor.') });
    O.push({ value: 'legend', label: Tt('Yolda gördüklerini sor'), tip: Tt('Hacılar her yolu bilir; bir efsane, belki bir uyarı.'), fx: { skill: ['scouting', 40], lair: true, hours: 1 }, after: Tt('Kafilenin rehberi yere bir harita çiziyor: dereler, geçitler, bir de kaçınılacak bir koyak. “Orada kötü adamlar var,” diyor.') });
    O.push({ value: 'rob', label: Tt('Adaklarını al'), danger: true, tip: Tt('Şerefin ve merhametin düşer; bu duyulur.'), fx: { gold: 40, honor: -8, mercy: -6, crime: 15 }, after: Tt('Kimse direnmiyor. Yaşlı kadın sana bakıp bir şey söylüyor; anlamıyorsun ama adamların bir süre gözünü kaçırıyor.') });
  }
  if (sort === 'wedding') {
    const why = [Tt('Gelin {p1} köyünden, damat {p2} köyünden.'), Tt('Damat yaşlı ve zengin, gelin genç ve sessiz; davulcu bunu bilip daha hızlı çalıyor.'), Tt('Bu düğün iki köyün yıllardır süren mera kavgasını bitirecekmiş.')][tale];
    O.text = Tt('<p>Davul, zurna, kurdeleli bir araba. {p1} Alayın başındaki kadın seni görünce durup bir kap şerbet uzatıyor: <i>“Yolcunun hayır duası düğüne uğur getirir.”</i></p>', { p1: why.replace('{p1}', home).replace('{p2}', g.settlements[p.dest]?.name || Tt('komşu')) });
    O.push({ value: 'feast', label: Tt('Düğüne katıl, bir gece kal'), tip: Tt('Üç saat kaybedersin; adamların gülerek yola devam eder, köyle aran ısınır.'), fx: { hours: 3, morale: 10, rel: 6, gold: -10, skill: ['charm', 40] }, after: Tt('Adamların halay çekiyor; aşçın kazanın başına geçmiş. Gece yarısı damadın babası sana sarılıp “Sen bu köyün dostusun artık,” diyor.') });
    O.push({ value: 'gift', label: Tt('Geline hediye ver (60 altın)'), disabled: g.player.gold < 60, tip: Tt('Adın çevre köylerde iyi anılır.'), fx: { gold: -60, generosity: 3, honor: 1, renown: 4, rel: 10 }, after: Tt('Gelin duvağının altından başını eğiyor. Davulcu bir an susup adını haykırıyor, sonra iki kat hızla çalmaya başlıyor.') });
    O.push({ value: 'bless', label: Tt('Şerbeti iç, hayır dua et'), tip: Tt('Kısa bir mola; kimse bir şey kaybetmez.'), fx: { morale: 3 }, after: Tt('Şerbet soğuk ve tatlı. Alay seni arkada bırakıp ilerliyor; davul sesi uzun süre peşinden geliyor.') });
    O.push({ value: 'toll', label: Tt('Yolun bedelini iste'), danger: true, tip: Tt('Birkaç altın; ama düğün bozanın adı çabuk yayılır.'), fx: { gold: 25, honor: -6, generosity: -4, rel: -15 }, after: Tt('Davul susuyor. Gelin ağlamıyor; asıl o seni rahatsız ediyor.') });
  }
  if (sort === 'wounded') {
    const who = [Tt('Bir tüccar: kervanı soyulmuş, kendisi bacağından okla vurulmuş.'), Tt('Bir haberci: atı düşmüş, kolu kırık, mühürlü mektubu hâlâ göğsünde.'), Tt('Yaşlı bir asker: “Haydutlar,” diyor yalnızca, “üç gün önce.”')][tale];
    O.text = Tt('<p>Yol kenarında, bir ağacın dibinde biri yatıyor. {p1} Sizi görünce elini kaldırmaya çalışıyor.</p>', { p1: who });
    const tend = med >= 30 || (ctx.herbs || 0) > 0;
    O.push({ value: 'tend', label: Tt('Yarasını sar'), tip: tend ? Tt('Hekimliğin yeter; adam yaşar ve sana borçlu kalır.') : Tt('Hekimliğin zayıf ve heybende şifalı ot yok; elinden geleni yaparsın.'),
      fx: tend ? { hours: 2, mercy: 3, honor: 1, skill: ['medicine', 60], lair: true, gold: tale === 0 ? 40 : 0, recruit: tale === 2 && room > 0 ? 1 : 0 } : { hours: 2, mercy: 2, skill: ['medicine', 30] },
      after: tend ? [Tt('Tüccar ayağa kalktığında kesesinden kalan son parayı avucuna sıkıştırıyor, sonra kendisini soyanların yerini anlatıyor.'), Tt('Haberci mektubunu bırakmıyor ama sana kimin yolunu kestiğini anlatıyor; haritana işaretliyorsun.'), Tt('Yaşlı asker yarası sarılınca kalkıp kılıcını kuşanıyor: “Ekmeğini yedim, beyim. Yanında yürürüm.”')][tale]
        : Tt('Bezleri sardın, suyunu içirdin. Yaşayıp yaşamayacağını bilmiyorsun; ama yalnız ölmeyecek.') });
    O.push({ value: 'carry', label: Tt('En yakın köye taşıt'), tip: Tt('Üç saat; merhametin büyür.'), fx: { hours: 3, mercy: 3, rel: 4 }, after: Tt('Adamların bir sedye kurup yaralıyı köyün kapısına kadar götürüyor. Kadınlar koşup alıyor; biri arkandan dua ediyor.') });
    O.push({ value: 'search', label: Tt('Üstünü ara, yoluna devam et'), danger: true, tip: Tt('Birkaç altın; merhametin düşer, yoldaşların bunu görür.'), fx: { gold: 25, mercy: -6, honor: -3 }, after: Tt('Kesesinde ne varsa aldın. Arkana bakmıyorsun; adamların bakıyor.') });
  }
  if (sort === 'fugitive') {
    const why = [Tt('Bir çırak: ustasının kesesinden ekmek parası almış, şimdi bey eli kesmek istiyormuş.'), Tt('Bir genç kadın: istemediği bir adama verilmiş, düğün gecesi kaçmış.'), Tt('Bir ozan: beyin karısı için yazdığı türkü beyin kulağına gitmiş.')][tale];
    O.text = Tt('<p>Tarlaların arasından biri koşarak çıkıyor, nefes nefese. {p1} Uzaktan nal sesleri geliyor.</p>', { p1: why });
    O.push({ value: 'hide', label: Tt('Aranızda sakla'), tip: Tt('Atlılara yalan söylersin. Merhametin büyür, şerefin biraz lekelenir; beyin adamları kuşkulanabilir.'), fx: { mercy: 4, honor: -1, crime: 4, recruit: tale === 0 && room > 0 ? 1 : 0, skill: ['roguery', 40] },
      after: [Tt('Çırağı bir arabanın altına sakladın. Atlılar geçip gidince sana minnetle bakıyor: “Beni de al, beyim. Ekmeğini helal ederim.”'), Tt('Kadın atlılar geçene kadar bir askerin pelerininin altında titredi. Sonra sabaha karşı ormana karışıp gitti.'), Tt('Ozan teşekkür olarak senin için bir türkü yakıyor. Adamların onu ateş başında bir hafta söyleyecek.')][tale] });
    O.push({ value: 'free', label: Tt('Biraz ekmek ver, yolunu göster'), tip: Tt('Kimseye yalan söylemezsin; atlılar gelmeden yolunu ayırırsın.'), fx: { mercy: 2, food: 1 }, after: Tt('Ekmeği kapıp sana bir kez bakıyor, sonra gösterdiğin dereye doğru koşuyor. Atlılar geldiğinde sen yolunda yürüyorsun.') });
    O.push({ value: 'hand', label: Tt('Atlılara teslim et'), tip: Tt('Beyin adamları seni ödüllendirir. Merhametin düşer.'), fx: { gold: 30, mercy: -5, honor: 1, relLord: 3 }, after: Tt('Atlılar kaçağı atın terkisine bağlıyor. Biri sana bir kese atıyor: “Bey memnun kalacak.” Kaçak hiç bağırmıyor.') });
  }
  if (sort === 'wolves') {
    const n = p.pack || 5;
    O.text = Tt('<p>Ağaçların arasında gözler parlıyor: {p1} kurt, belki daha fazla. Atlar huysuzlanıyor, adamlar birbirine sokuluyor. Sürü açlıktan cesaret bulmuş.</p>', { p1: n });
    const strong = able >= n * 2;
    O.push({ value: 'fight', label: Tt('Mızrakları dikin, karşılayın'), tip: strong ? Tt('Adamların sürüden çok; birkaç sıyrıkla atlatırsınız ve postlar sizin olur.') : Tt('Adamların az; yaralananlar olur.'), fx: { wound: strong ? 1 : Math.ceil(n / 2), valor: 2, skill: ['polearm', 40], goods: { hides: Math.ceil(n / 2), fur: n >= 6 ? 1 : 0 }, slay: true },
      after: strong ? Tt('Sürünün lideri ilk mızrağa atılıyor ve düşüyor; gerisi ormana dağılıyor. Sabaha postlar yüklerin üstünde kuruyor.') : Tt('Boğuşma uzun sürüyor. Sonunda sürü çekiliyor ama birkaç adamın kolunda bacağında diş izleri var.') });
    O.push({ value: 'fire', label: Tt('Meşaleler yakın, ateşin etrafında bekleyin'), tip: (ctx.wood || 0) > 0 ? Tt('İki saat kaybedersin, bir yük odun ya da kömür yanar; kurtlar ateşe yaklaşmaz.') : Tt('Yanında odun yok; çalı çırpı toplamak üç saat sürer. Kurtlar ateşe yaklaşmaz.'), fx: { hours: (ctx.wood || 0) > 0 ? 2 : 3, burn: (ctx.wood || 0) > 0 ? 1 : 0, skill: ['scouting', 30], scare: true }, after: Tt('Ateşin çevresinde sabaha kadar nöbet tuttunuz. Gözler bir bir söndü; gün ağarınca sürü gitmişti.') });
    O.push({ value: 'feed', label: Tt('Bir parça et atıp uzaklaşın'), disabled: food < 2, tip: Tt('İki birim erzak; sürü yemekle oyalanır.'), fx: { food: 2, scare: true }, after: Tt('Etin üstüne üşüşen sürünün hırıltısı arkanızda kalıyor. Kimse koşmuyor ama herkes hızlı yürüyor.') });
  }
  return O;
}
// one line for the hover card
export function wayfarerLine(g, p) {
  const s = sortOf(p), dest = g.settlements[p.dest]?.name;
  if (s === 'pilgrims') return dest ? Tt('{p1} yolunda, bir ziyarete gidiyorlar', { p1: dest }) : Tt('Bir ziyarete gidiyorlar');
  if (s === 'wedding') return dest ? Tt('Gelini {p1} köyüne götürüyorlar', { p1: dest }) : Tt('Davul zurnayla yolda');
  if (s === 'wounded') return Tt('Yol kenarında yatıyor');
  if (s === 'fugitive') return Tt('Birilerinden kaçıyor');
  return p.mode === 'chase' ? Tt('Sizi kokladılar') : Tt('Ağaçların arasında dolaşıyorlar');
}
