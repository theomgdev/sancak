// One illuminated courtyard per site. Architecture uses a separate stream
// from the guests so that the masonry stays put as the inn fills up.
import { traveller } from './figures.js';
import { brush } from './folio.js';
import { RNG, hash, hashStr } from '../core/rng.js';

export function sarayArt(g, s, h, suspended = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 1680; canvas.height = 640;
  Object.assign(canvas.style, { display: 'block', width: '100%', height: 'auto' });
  const c = canvas.getContext('2d'), seed = hash(g.seed, hashStr(s?.id || 'saray'));
  const r = new RNG(seed), people = new RNG(hash(seed, g.day));
  c.scale(2, 2);
  const night = g.hour >= 19 || g.hour < 6;
  const ink = '#241921', stone = '#bf875f', dark = '#613736', gold = '#ffd88b';
  const dye = r.pick(['#a73c2b', '#2d686c', '#895074']);
  const closed = suspended || h?.rate === 'shut' || s?.siege;
  function box(x,y,w,b,col) { c.fillStyle=col; c.fillRect(x,y,w,b); }
  function oval(x,y,w,b,col) { c.beginPath(); c.ellipse(x,y,w,b,0,0,Math.PI*2); c.fillStyle=col; c.fill(); }
  function poly(col,...a) {
    c.beginPath(); for(let i=0;i<a.length;i+=2)c.lineTo(a[i],a[i+1]);
    c.closePath(); c.fillStyle=col; c.fill();
  }
  function shade(y,b,...colors) {
    const grad=c.createLinearGradient(0,y,0,b);
    colors.forEach((col,i)=>grad.addColorStop(i/(colors.length-1),col)); return grad;
  }
  function glow(x,y,size) {
    const light=c.createRadialGradient(x,y,0,x,y,size);
    light.addColorStop(0,'#ffda8fb0'); light.addColorStop(.38,'#ff923844'); light.addColorStop(1,'#ff852000');
    box(x-size,y-size,size*2,size*2,light);
  }
  function vault(x,b,w,top,col) {
    c.beginPath(); c.moveTo(x-w,b); c.lineTo(x-w,top+w*1.4);
    c.quadraticCurveTo(x-w,top+w*.55,x,top);
    c.quadraticCurveTo(x+w,top+w*.55,x+w,top+w*1.4);
    c.lineTo(x+w,b); c.closePath(); c.fillStyle=col;c.fill();
  }
  function wall(x,y,w,b) {
    box(x,y,w,b,shade(y,y+b,'#d7a776',stone,'#a56949'));
    for(let j=y;j<y+b;j+=8) for(let i=x-14*r.int(0,1);i<x+w;i+=24) {
      const left=Math.max(i,x), right=Math.min(i+24,x+w);
      box(left,j,right-left,Math.min(7,b+y-j),r.pick(['#ffde9518','#2b10251a','#e8b57930']));
      box(left,j,right-left,1,'#ffd19744');box(left,j,1,Math.min(8,y+b-j),'#592a302a');
    }
    box(x-3,y-3,w+6,4,dark);box(x-3,y-4,w+6,2,gold);
  }
  function carpet(x,y,w,b) {
    box(x,y,w,b,dye);box(x+2,y+1,w-4,b-3,gold);box(x+3,y+2,w-6,b-5,dye);
    const a=x+w/2;
    for(const [scale,col] of [[.43,gold],[.33,ink],[.19,'#eb8150']])
      poly(col,a,y+b*(.5-scale),a+w*scale,y+b*.5,a,y+b*(.5+scale),a-w*scale,y+b*.5);
    const weave=brush(c);
    weave.star(a,y+b*.5,b*.16,'#572b30');
    weave.star(a,y+b*.5,b*.09,gold);
    if(w>90){
      for(const side of [-1,1]){
        weave.star(a+side*w*.38,y+b*.24,6,gold);
        weave.star(a+side*w*.38,y+b*.76,6,gold);
        for(let i=0;i<8;i++)weave.star(a+side*w*.46,y+5+i*5,2.3,'#efb35c');
      }
      for(let j=0;j<26;j++)box(x+2,y+1.4+j*1.7,w-4,.55,'#492d2e45');
    }
    for(let i=0;i<w;i+=3)box(x+i,y+b,1,3,gold);
  }
  box(0,0,840,204,night ? shade(0,180,'#14253f','#354c69','#e4a073') : shade(0,170,'#306070','#f5a867','#ffd88e'));
  const sun=r.int(495,640);
  glow(sun,34,65);oval(sun,34,19,19,night?'#fff3ca':gold);
  for(let i=0;i<95;i++) {
    const x=r.int(0,840), y=r.int(0,83);
    if(night)oval(x,y,.6,.6,'#fff7cc');
    else oval(x,y,r.int(4,61),r.float(.4,1.6),'#fff0aa39');
  }
  for(const [j,col] of ['#956269','#604556','#35414c'].entries()) {
    let y=68+j*19;
    for(let x=0;x<840;x+=35) {
      const z=r.int(46,91)+j*19;
      poly(col,x-1,y,x+35,z,x+35,180,x-1,180);y=z;
    }
  }
  // Far road and paved court.
  box(0,172,840,148,shade(172,320,'#d69c64','#b27754','#654039'));
  for(let y=184,d=7;y<320;y+=d,d*=1.14) {
    for(let x=-60;x<840;x+=d*3){
      const a=(x-420)*.055;
      poly(r.pick(['#f6c88936','#35192221','#f8d28a15']),x,y,x+d*3-1,y,x+d*3+a,y+d-1,x+a,y+d-1);
    }
  }
  poly('#fbd89154',380,175,465,175,656,320,375,320);
  // Kitchen chimney and guest rooms above the arcades.
  oval(722,90,68,51,shade(41,85,'#628289','#2b4e59'));
  box(710,24,18,57,dark);box(707,22,24,6,stone);
  if(!closed)for(let i=0;i<13;i++)oval(719+i*2,22-i*2,3+i,3,'#fff5d31e');
  for(let side=0;side<2;side++) {
    c.save(); if(side){c.translate(840,0);c.scale(-1,1);}
    const upper=h?.rooms ? 51 : 84;
    wall(0,upper,352,196-upper);
    for(let i=0;i<11;i++) {
      const x=i*31+16;
      vault(x,115,10,upper+5,dark);vault(x,115,7,upper+9,ink);
      if(!closed&&i%3!==1)box(x-5,upper+17,10,111-upper-17,'#eba457');
      box(x-1,upper+15,2,113-upper-15,dark);
    }
    box(0,112,354,9,dark); box(0,113,354,2,gold);
    for(let i=0;i<6;i++) {
      const x=29+i*59;
      vault(x,196,26,120,'#754037');vault(x,196,23,124,'#dfac73');
      vault(x,196,21,127,shade(130,196,ink,'#442529','#694036'));
      box(x-33,147,8,46,stone);box(x-35,145,12,4,gold);box(x-35,189,12,7,dark);
      if(i%2===0)carpet(x-13,103,26,24);
      if(!closed && i%2) {
        box(x,128,1,17,ink);box(x-3,145,7,9,gold);glow(x,148,33);
      }
    }
    box(0,196,348,5,dark);box(0,197,348,1,stone);
    c.restore();
  }
  // Carved portal, bronze bossed doors and the road beyond.
  wall(337,35,166,169);
  for(let i=0;i<8;i++)box(340+i*21,24,13,11,stone);
  box(347,43,146,161,'#794338');box(350,46,140,158,'#dbad72');
  box(353,49,134,155,'#2e6266');
  for(let i=0;i<18;i++) for(const x of [358,482]) {
    const y=55+i*8;poly(gold,x,y-3,x+3,y,x,y+3,x-3,y);
  }
  box(363,57,114,147,stone);vault(420,204,55,61,'#7f493f');
  vault(420,204,50,68,gold);vault(420,204,47,72,ink);
  if(!closed) {
    vault(420,204,35,89,shade(90,190,'#db8756','#fff0a7','#ce9058'));
    poly('#845452',385,170,399,155,421,166,432,150,455,162,455,182,385,182);
    poly('#fff0b3',414,177,424,177,445,204,396,204);
    glow(420,165,58);
  }
  for(const x of [371,455]) {
    box(x,141,14,63,'#663331');
    for(let j=147;j<202;j+=10)oval(x+7,j,1.5,1.5,gold);
  }
  box(419,2,2,32,ink);poly(dye,421,2,460,6,449,12,463,19,421,16);
  oval(431,10,4,4,gold);
  // Stone trough and tethered pack animals.
  function horse(x,y,k) {
    c.save();c.translate(x,y);c.scale(k,k);
    oval(0,1,42,5,'#25172575');
    for(const z of [-21,-14,12,20])poly(ink,z,-32,z+5,-31,z+2,-13,z+5,0,z,0,z-2,-13);
    const coat=x%2?'#b86d44':'#724337';
    poly(ink,-21,-43,-35,-39,-39,-12,-31,-23,-27,-37);
    oval(0,-35,28,13,shade(-48,-21,'#c8894e',coat,'#51262a'));oval(-17,-36,12,12,coat);
    poly(coat,10,-44,25,-65,34,-61,26,-30,13,-25);
    poly(ink,11,-43,16,-55,25,-68,27,-61,16,-42);
    poly(coat,24,-63,25,-72,30,-65,34,-71,34,-64,44,-53,41,-47,26,-53);
    oval(33,-60,1.4,1.4,ink);oval(42,-50,3,2,ink);
    const pen=brush(c);
    pen.fill(null,'M-26 -39 Q-15 -42 -12 -23 M-21 -42 Q-38 -36 -36 -26 M19 -31 Q15 -44 26 -60 M28 -59 L39 -49 L43 -54 M40 -49 Q18 -25 -2 -44','#fac577',.96);
    pen.fill(null,'M-17 -41 Q-13 -39 -15 -33 M-19 -41 Q-15 -38 -16 -33 M29 -64 L32 -57 M29 -57 L31 -54','#66312677',1.1);
    for(const z of [-21,-14,12,20])pen.line('#c79a65',.8,z,-17,z+1,-11,z+4,-3);
    carpet(-14,-45,25,16);box(-10,-53,19,9,'#bd8d58');box(-3,-54,3,10,ink);
    c.restore();
  }
  horse(85,224,1.15); horse(157,211,.81); if(h?.stable)horse(208,219,.86);
  box(11,219,201,6,dark);box(11,219,201,2,stone);
  for(let x=15;x<218;x+=49)box(x,214,6,31,dark);
  function person(x,y,k,staff=false) {
    const cloth=staff?dye:people.pick(['#b04e39','#3e6370','#633e48','#e09c4a','#476051']);
    traveller(brush(c),x,y,k,cloth,x>420||x===240?-1:1,staff||x%4===0);
  }
  if(!closed) {
    person(625,210,1.1,true);person(262,217,1.14,true);person(472,206,.92,true);
    if(h?.keeper)person(392,210,.95,true);
    // Keep the centre lane and the fountain open, even at 20 beds.
    // Stagger guests by depth instead of rolling intersecting bodies.
    for(let i=0;i<(h ? h.last?.guests || 0 : 5);i++){
      const row=Math.floor(i/8), column=(i>>1)%4;
      const x=(i%2?506:282)+column*27+(row%2)*8+people.int(-2,2);
      const y=214+row*33+(column%2)*6+people.int(-2,2);
      person(x,y,.8+row*.09);
    }
  }
  // Copper kitchen, tiled fountain, lanterns and foreground rugs.
  for(const x of h?.kitchen?[684,751]:[720]) {
    box(x-23,196,46,31,dark);vault(x,226,13,199,ink);
    if(!closed) { oval(x,218,8,7,'#e76d35');oval(x,220,4,4,gold);glow(x,216,43); }
    oval(x,191,21,11,'#9c533b');oval(x,187,23,5,'#e0a264');oval(x,186,19,4,ink);
  }
  oval(423,268,70,12,'#2a15206b');oval(420,260,65,14,'#4d3941');
  oval(420,253,65,14,'#eab376');oval(420,253,58,11,'#356773');
  for(let i=0;i<30;i++)box(r.int(374,455),r.int(249,257),7,.8,'#fff09b77');
  box(413,219,14,35,stone);oval(420,223,27,6,'#885143');oval(420,219,30,6,gold);
  oval(420,219,27,4,'#32545b');box(417,207,6,13,stone);oval(420,207,4,4,gold);
  for(let j=-8;j<=8;j++){
    const u=420+7.2*j,v=253+13*Math.sqrt(1-(j/9)**2);
    oval(u,v+4,2,1.5,gold);
    box(u-2,v,4,3,'#e4b88344');
  }
  for(const z of [227,230,247,250])box(411,z,18,1.8,gold);
  for(const x of [394,398,442,446])box(x,220,1.1,33,'#ffe6b698');
  for(const x of [0,840]) {
    c.save();c.translate(x,0);if(x)c.scale(-1,1);
    poly(ink,0,0,111,0,0,62);box(0,0,14,320,ink);
    box(43,0,2,80,ink);poly(ink,33,84,44,70,55,84,55,108,44,120,33,108);
    box(36,85,16,21,shade(85,105,'#c15831','#ffe9a0','#ef974b'));box(43,85,2,21,dark);glow(44,95,60);
    for(let i=0;i<4;i++)box(36+i*5,85,1,21,dark);
    for(const y of [84,106])box(31,y,26,2,stone);
    oval(44,119,2,2,gold);
    carpet(27,265,129,46);
    if(!closed && (!h || h.last?.guests)) { person(191,306,1.67); person(240,301,1.42); }
    c.restore();
  }
  if(night)box(0,0,840,320,'#12183d45');
  for(let i=0;i<15000;i++)box(r.next()*840,r.next()*320,.8,.8,r.chance(.5)?'#ffe3a52b':'#250e1f2d');
  c.strokeStyle='#eabd70aa';c.lineWidth=1.2;c.strokeRect(4,4,832,312);
  return canvas;
}
