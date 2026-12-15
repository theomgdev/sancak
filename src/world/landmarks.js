// One quiet place off the road per cell, including cells at negative coordinates.
// Keep only the current neighbourhood. Save choices, never generated geometry.
import { hash, RNG } from '../core/rng.js';
import { makeName } from '../data/cultures.js';
import { t } from '../i18n/index.js';

export const LANDMARK_CELL = 156;
const legends = {
  ruin: [
    ['Kırık Kemer', 'Han kâtibi {name}, borç defterini kemerin harcına katmış. Yağmur vurunca {town} tüccarlarının adları hâlâ okunur.'],
    ['Yitik Han', 'İlk karda kapısını kapayan hancı, {name} adında bir yolcuyu dışarıda bırakmış. {town} ahalisi o kıştan beri han kapısına kilit vurmaz.'],
    ['Sırça Burç', 'Çinici {name}, {town} yolunu bulsunlar diye burca mavi sır sürmüş. Duvar yıkılmış, yerdeki kırıklar hâlâ göğü tutuyor.'],
  ],
  cave: [
    ['Yedi Yankı', '{town} çobanı {name} sürüsünü burada kaybetmiş. Kavalına yedi ayrı tepeden karşılık gelmiş. Duvarlarda koyun sayısı kadar çentik var.'],
    ['Kırk Damla', 'Kıtlık yılında {name}, {town} çeşmelerine buradan su yürütmüş. Taş oluğun başındaki bakır tasın sapı hâlâ ıslak.'],
    ['Kül İni', 'Dumanı görünce herkes dağı yanıyor sanmış. Oysa {name}, {town} çocuklarına bir fırın dolusu ekmek pişiriyormuş.'],
  ],
  shrine: [
    ['Ak Kandil', 'Kandili kim yakar bilinmez. {town} yolunda yitip de dönen her yolcu, {name} gibi kapıya bir tutam fitil bırakır.'],
    ['İki Servi', '{town} bahçıvanı {name}, barışan iki kardeş için birer servi dikmiş. Kökler sandukanın altında birbirine sarılmış.'],
    ['Dilek Taşı', 'Dokumacı {name} burada bir bez bağlamış. O yıl {town} tezgâhlarında aynı düğüm belirmiş. Hâlâ uğur sayılır.'],
  ],
};
export function landmark(world, i, j) {
  const rng = new RNG(hash(world.seed, i, j, 7041)), cell = LANDMARK_CELL;
  for (let n = 0; n < 9; n++) {
    const x = Math.round((i + rng.float(.15, .85)) * cell), y = Math.round((j + rng.float(.15, .85)) * cell);
    const h = world.height(x, y);
    if (h < 2 || h > 47 || world.speedAt(x,y) <= 0 ||
        [[4,0],[-4,0],[0,4],[0,-4]].some(([dx,dy]) => Math.abs(world.height(x+dx,y+dy)-h) > 1.25)) continue;
    const sites = world.sitesInRect(x-270, y-270, x+270, y+270).sort((a,b) => Math.hypot(a.x-x,a.y-y) - Math.hypot(b.x-x,b.y-y));
    const town = sites.find(s => s.kind !== 'hideout');
    if (!town || Math.hypot(sites[0].x-x,sites[0].y-y) < 23) continue;
    const kind = rng.pick(['ruin','shrine','cave']), [title, story] = rng.pick(legends[kind]);
    const name = makeName(rng, town.culture, rng.chance(.5));
    return { id: 'legend:' + i + ',' + j, x, y, kind, culture: town.culture, name: name + ' · ' + t(title),
      story: t(story, { name, town: town.name }), town: town.name, gold: rng.int(26,58), size: .2 };
  }
  return null;
}
export function nearbyLandmarks(world, x, y, previous = new Map()) {
  const i = Math.floor(x / LANDMARK_CELL), j = Math.floor(y / LANDMARK_CELL), next = new Map();
  for (let a = i-2; a <= i+2; a++) for (let b = j-2; b <= j+2; b++) {
    const id = 'legend:' + a + ',' + b;
    next.set(id, previous.has(id) ? previous.get(id) : landmark(world,a,b));
  }
  return next;
}
