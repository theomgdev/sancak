// Three ways to walk the road. Each one changes a few honest numbers, never the rules:
// what your men suffer in battle, what they cost, and how eager the road is to pick a fight with you.
export const DIFFICULTY = [
  { id: 0, name: 'Destan', sub: 'Hikâyenin tadını çıkarmak isteyenlere',
    desc: 'Adamların savaşta daha az yara alır, ücretler hafiftir, yollarda pusu kuranlar daha çekingendir.',
    taken: 0.7, wages: 0.85, boldness: 1.35 },
  { id: 1, name: 'Olağan', sub: 'Dünyanın kendi ağırlığıyla',
    desc: 'Sancak nasıl tasarlandıysa öyle. Hata yaparsan bedelini ödersin, ama dünya seni bekler.',
    taken: 1, wages: 1, boldness: 1.05 },
  { id: 2, name: 'Demir', sub: 'Her yaranın iz bıraktığı yol',
    desc: 'Savaş daha kanlıdır, askerler pahalıdır, haydutlar ve düşmanlar sana daha kolay saldırır.',
    taken: 1.25, wages: 1.15, boldness: 0.92 },
];
export function difficultyOf(g) { return DIFFICULTY[g?.player?.difficulty ?? 1] || DIFFICULTY[1]; }
