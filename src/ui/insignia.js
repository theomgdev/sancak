// Linework for the campaign desk. All paths share a 24-unit brass die.
const paths = {
  B: 'M5 3h14v18H5q-2-1-2-3V6q0-3 2-3Zm2 0v18M3 18q0-1 2-1h14M13 6l3 4-3 4-3-4Z',
  I: 'M3 10 5 6h14l2 4v10H3ZM8 6V4q4-3 8 0v2M3 11q9 4 18 0M10 12v4h4v-4M6 7v5m12-5v5',
  C: 'M9 13q-6-10 3-10t3 10l1 2 5 2 1 4H2l1-4 5-2ZM9 14l3 4 3-4M7 7q5-2 10 0M7 16l3 5m7-5-3 5',
  P: 'M8 18q0-6 4-6t4 6v3H8ZM10 7a2.5 3 0 1 0 5 0 2.5 3 0 1 0-5 0M3 10a2 2.5 0 1 0 4 0 2 2.5 0 1 0-4 0M6 19H2q-1-6 5-5M17 10a2 2.5 0 1 0 4 0 2 2.5 0 1 0-4 0M18 19h4q1-6-5-5',
  Q: 'M4 8V5q0-2 2-2h14q3 0 2 5h-4M6 3q2 0 2 3v11M18 5v14q0 2-2 2H4q-3 0-2-4h12q-1 4 2 4M11 8h4m-4 3h3m-3 3h4M4 8h3',
  L: 'M12 2 3 6v6q1 6 9 10 8-4 9-10V6ZM12 6l2 4 4 1-4 2-2 5-2-5-4-2 4-1ZM12 6v12',
  K: 'M2 7l6 5 4-9 4 9 6-5-3 11H5ZM5 20h14M5 15h14M11 12l1-2 1 2',
  O: 'M5 22V3m-1 0h2M6 5q4-3 8 0t8 0l-4 5 3 4q-4 2-8 0t-7 0M8 17q4-2 7 0M12 7l2 3-3 1-1-3Z',
  N: 'M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15M5 8l4 1m-4 2 4 1m-4 2 4 1m6-6 4-1m-4 4 4-1m-4 4 4-1',
  J: 'M4 21 17 6M8 16Q8 4 21 2q-1 8-4 10l-4 1 1 2-6 1ZM11 20h10',
  Esc: 'M12 2l3 4 5-1-1 5 3 2-3 3 1 5-5-1-3 3-3-3-5 1 1-5-3-3 3-2-1-5 5 1ZM8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  H: 'M2 12q10-15 20 0-10 15-20 0ZM8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0M11 12h2',
  F: 'M12 1v5m0 12v5M1 12h5m12 0h5M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M15 8l-2 5-4 3 2-5Z',
};
export function insignia(key) {
  const ns='http://www.w3.org/2000/svg';
  const icon=document.createElementNS(ns,'svg');
  const path=document.createElementNS(ns,'path');
  icon.setAttribute('aria-hidden','true');
  icon.setAttribute('viewBox','0 0 24 24');
  icon.setAttribute('class','sk-die');
  path.setAttribute('d',paths[key]);
  icon.append(path);
  return icon;
}
