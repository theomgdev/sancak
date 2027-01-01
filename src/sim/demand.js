// Demanding that a party on the map lay down its arms. The player may always ask, however foolish:
// a lone rider shouting at a host of two hundred is laughed at, and a lord may have him seized as a madman.
import { healthyCount, partyPower } from './game.js';
import { fieldArmy, armyTotals } from './army.js';

const MOCK = {
  lord: ['“Şaka mı yapıyorsun? Adamlarım gülmekten atlarından düşecek.”', '“Bu kadar azla mı? Git, büyüyünce gel.”', '“Cesaretini takdir ettim, aklını etmedim.”'],
  bandit: ['“Hah! Duydunuz mu çocuklar? Bize teslim ol diyor!”', '“Senin gibi kahramanları her hafta gömüyoruz.”'],
  trader: ['“Muhafızlarım seni bir lokmada yer. Yolundan şaşma.”', '“Gülmeyelim mi ağlayalım mı bilemedik.”'],
};
const MAD = ['“Bu adamın aklı yerinde değil. Bağlayın, şehre götürüp hekime gösterelim.”', '“Tek başına bir orduya meydan okuyan ya deli ya casustur. İkisi de zindanlıktır.”'];

// Returns { kind: 'yield' | 'ransom' | 'lordYields' | 'refuse' | 'mock' | 'arrest', line, ratio }
export function demandOutcome(g, p, q, roll = Math.random()) {
  const present = fieldArmy(g,q);
  const army = present.length ? armyTotals(g,present) : null;
  const mine = army ? army.power : partyPower(p, g), theirs = Math.max(1, partyPower(q, g));
  const ratio = mine / theirs;
  const alone = !army && healthyCount(p) <= 1;
  const role = q.kind === 'lord' ? 'lord' : q.kind === 'bandit' || q.kind === 'deserter' ? 'bandit' : 'trader';
  const pick = a => a[Math.floor(roll * 997) % a.length];
  if (alone && role === 'lord') return { kind: 'arrest', line: pick(MAD), ratio };
  if (alone || ratio < 0.6) return { kind: 'mock', line: pick(MOCK[role]), ratio };
  // the odds of giving in grow with the gap in strength and shrink with their morale
  const morale = Math.max(10, Math.min(100, q.morale ?? 60));
  const need = (role === 'lord' ? 3.2 : role === 'bandit' ? 2.2 : 1.8) * (0.7 + morale / 166);
  const chance = Math.max(0, Math.min(0.95, (ratio - need * 0.75) / (need * 0.75)));
  if (roll >= chance) return { kind: 'refuse', line: role === 'lord' ? '“Bir beyin kılıcı ancak elinden alınır, verilmez.”' : role === 'bandit' ? '“Gel de al bakalım!”' : '“Malımızı vermektense dövüşürüz.”', ratio };
  if (role === 'lord') return ratio >= need * 1.8 ? { kind: 'lordYields', line: '“Adamlarımı boş yere öldürtmeyeceğim. Kılıcım senin.”', ratio } : { kind: 'ransom', line: '“Bu kez sen kazandın. Al şu keseyi, yolumuzu açık bırak.”', ratio };
  return { kind: 'yield', line: role === 'bandit' ? '“Tamam, tamam! Silahlarımızı bırakıyoruz, canımızı bağışla!”' : '“Al ne alacaksan, yeter ki kan dökülmesin.”', ratio };
}
