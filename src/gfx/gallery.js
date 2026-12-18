// Busts for distant stands and the interlude. Local units, eyes at y=-1.
import { brush } from './folio.js';

export function spectator(g, cloth, skin, cap, female, royal, variant) {
  const {fill, dot, line, grad, star}=brush(g);
  const hair=variant%3?'#36201d':'#583227';
  const veil=cap||cloth;
  fill(cloth,'M-9 14 Q-10 3 -6 1 L0 -1 L6 1 Q10 3 9 14 Q1 15 -9 14Z');
  fill('#21112160','M-8 5 Q-3 8 -1 9 L5 3 L4 10 L8 5 L8 14 L-8 14Z');
  fill('#fff3cb40','M-9 9 Q-8 1 -4 2 L1 7 Q-6 1 -9 9');
  fill(null,'M-5 2 L0 7 L5 2 M0 7 L1 14','#ecb366',.64);
  if(female) fill(veil,'M-4 -4 Q-1 -8 4 -4 L7 7 L3 4 L-5 3 L-7 6Z');
  fill(skin,'M-3.7 -2 Q-3 -7 3 -4 L3.5 -.2 Q3 3 0 3.2 Q-4 2 -3.7 -2');
  fill('#70292550','M-3 -3 L0 -2 L-.5 .5 L1 1 L0 3 Q-4 2 -3 -3');
  line(hair,.68,-2.7,-1,-1.2,-1.1);line(hair,.68,1,-1.1,2.5,-1);
  if(!female && variant%4) fill(hair,'M-4 -2 Q-1 2 0 .5 Q2 1 3.5 -1 Q3 4 0 5 Q-4 4 -4 -2');
  else line('#802f20',.47,-.8,1.3,.9,1.3);
  const hue=female ? veil : cap||hair;
  fill(hue,'M-4 0 Q-6 -7 -1 -7 Q5 -8 4 0 Q3 -3 1 -3 Q-3 -3 -4 0');
  fill(grad(-7,-2,'#fff1c669','#21121d50'),'M-4 -2 Q-5 -7 0 -7 Q5 -7 4 -2 Q0 -5 -4 -2');
  if(royal) {
    fill('#efc167','M-4 -3 L-5 -8 L-2 -6 L0 -10 L2 -6 L5 -8 L4 -3Z','#75421a',.4);
    dot('#8c1722',0,-5,1);
    star(0,7,2.5,'#ffcf60');
  } else if(cap) fill(null,'M-4 -3 Q0 -5 4 -3','#ffdf897d',.88);
}
