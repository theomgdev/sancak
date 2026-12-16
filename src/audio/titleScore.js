// Akşam Göçü · 9/8 (2+2+2+3). A call across the valley, a reed answering,
// then the same tune a little farther away. Degrees relative to D in Uşşak.
// Each line is one bar: bass degree, [eighth, degree, held eighths].
// A rest is space for the previous note's wood and the room to ring out.
const CALL = [
  [0, [1, 0, 2.8], [4, 3, 1.8], [6, 4, 2.5]],
  [3, [0, 3, 3], [3, 2, 1], [4, 1, 2], [6, 0, 2.5]],
  [-1, [1, -1, 1], [2, 0, 2], [4, 2, 2], [6, 1, 2.2]],
  [0, [0, 0, 5]],
];
const ANSWER = [
  [0, [0, 4, 3.5], [4, 5, 1], [5, 4, 1], [6, 3, 2.7]],
  [3, [0, 2, 2], [2, 3, 3.6], [6, 2, 1], [7, 1, 1.6]],
  [-1, [0, 0, 2.8], [3, -1, 1], [4, 0, 2], [6, 1, 2.5]],
  [0, [0, 0, 4.5]],
];
const CREST = [
  [3, [0, 3, 2], [2, 4, 2], [4, 5, 3.7]],
  [4, [0, 4, 3], [3, 5, 1], [4, 6, 2], [6, 7, 2.8]],
  [-1, [0, 6, 2], [2, 5, 2], [4, 4, 2], [6, 3, 2.5]],
  [3, [0, 2, 2], [2, 3, 4.5]],
];
const CODA = [
  [0, [0, 4, 3], [4, 3, 2], [6, 2, 2.6]],
  [-1, [0, 1, 3], [4, 0, 2], [6, -1, 2.4]],
  [0, [0, 0, 5]],
  [0],
];
const FORM = [CALL, ANSWER, CALL, CREST, ANSWER, CODA];

export function titleBar(s, t) {
  const index = s.ph++, part = Math.floor(index / 4) % FORM.length, bar = index % 4;
  const [root, ...line] = FORM[part][bar];
  const reed = part === 1 || part === 3 || (part === 4 && bar < 2);
  const reprise = index >= 24 && Math.floor(index / 24) % 2;
  const beat = s.pd * (bar === 3 ? 1.055 : 1) * (part === 5 ? 1.08 : 1);
  const at = pulse => t + pulse * beat;
  const v = [1, .91, .85, 1, .91, .73][part] * s.rng.float(.96, 1.03);
  const string = (d, pulse, strength, pan, oct = 1) =>
    s.pl('divan', s.deg2f(d, oct), at(pulse) + s.hum(), v * strength, {pan});
  // Pluck across two courses; leave space under the first breath of each line.
  string(root, 0, .44, -.21);
  string(root + 4, .085, .22, -.12);
  if (part !== 5 || bar < 2) {
    string(root + 7, 2.03, .16, -.26);
    if (bar !== 3) string(root + 4, 6.04, .24, -.15);
    if (bar === 3 || (reprise && bar === 1)) {
      string(4, 6, .27, .28);
      string(3, 7, .21, .24);
      string(1, 8, .14, .19);
    }
  }
  if (bar === 0) s.drone.level(t, [.55, .75, .48, .83, .56, .23][part]);
  if (part === 3 || part === 2) {
    s.dr('frameDum', t, .16, {pan: -.08});
    if (bar !== 3) s.dr('frameTek', at(6), .085, {pan: .15});
  }
  for (let i = 0; i < line.length; i++) {
    const [pulse, d, length] = line[i], when = at(pulse);
    const last = line[i-1], next = line[i+1];
    const tied = last && last[0] + last[2] === pulse;
    if (reed) {
      s.ln(s.lead, when, length * beat, s.deg2f(d, 2), v * (length > 2 ? .52 : .4), {
        tied, glide: tied ? .078 : 0, legato: next && pulse + length === next[0], vib: .62,
      });
      if (i === 0 && bar !== 3) string(d, pulse + .09, .15, .25, 2);
    } else {
      if (i && length >= 2 && s.rng.chance(.23))
        string(d + 1, pulse - .17, .13, .19, 2);
      string(d, pulse, length > 2 ? .56 : .41, .14, 2);
      if (length >= 3 && (part === 2 || reprise)) string(d, pulse + .65, .2, .32, 2);
    }
  }
  return at(9);
}
