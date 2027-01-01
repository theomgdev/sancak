// A page from the pilot's book. Paint on demand, using independent seeds for
// land, buildings, weather and surf. A squall never rearranges the waterfront.
import { RNG, hash, hashStr, clamp } from '../core/rng.js';
import { locale } from '../i18n/index.js';

const W = 900, H = 236, sea = 122;
const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(
  parseInt(a.slice(i,i+2),16)*(1-t) + parseInt(b.slice(i,i+2),16)*t
).toString(16).padStart(2,'0')).join('');

import { solarHour } from '../sim/calendar.js';
export function harbourArt({ seed = 0, hour = 16, daylight, weather = 'clear', island = false, ship = null } = {}) {
  const cv = document.createElement('canvas');
  cv.width = W * 2; cv.height = H * 2;
  Object.assign(cv.style, { display: 'block', width: '100%', height: 'auto' });
  const c = cv.getContext('2d');
  c.scale(2,2); c.lineJoin = 'round'; c.lineCap = 'round';
  const say = (tr, en) => locale().startsWith('en') ? en : tr;
  const vessel = ship === 'cog' || ship === 'skiff';
  const storm = weather === 'storm', rain = storm || weather === 'rain';
  const mist = weather === 'fog' || weather === 'mist';
  hour = solarHour(hour, daylight);
  const night = daylight ? hour < 6 || hour >= 18 : hour < 5.5 || hour >= 19.5, dusk = !night && (hour < 8 || hour > 16);
  const place = say(island ? 'Balıkçı adası' : 'Liman', island ? 'Fishing island' : 'Harbour');
  const type = ship === 'cog' ? say('Ticaret gemisi','Trading cog') : say('Kayık','Skiff');
  cv.setAttribute('role','img');
  cv.setAttribute('aria-label', [place, vessel ? type + say(' · Latin yelken ve pruva', ' · Lateen sail and bow') : '',
    rain ? say('Yağışlı','Rainfall') : night ? say('Gece','Night') : say('Deniz kıyısı','Seashore')].filter(Boolean).join(' · '));
  const stream = n => new RNG(hash(typeof seed === 'string' ? hashStr(seed) : seed, n));
  const sky = stream(0), rock = stream(1), town = stream(2), water = stream(3), grain = stream(4);
  const ink = '#121e29', gold = '#ffd88c', foam = night ? '#91cddc' : '#fff7dc';
  const shade = (col, amount = 1) => mix(col, '#0a1832', amount*(night ? .60 : storm ? .40 : rain ? .22 : 0));
  const glow = (x,y,r,col) => {
    const g = c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,col+'c0'); g.addColorStop(.28,col+'54'); g.addColorStop(1,col+'00');
    rect(x-r,y-r,r*2,r*2,g);
  };
  function gradient(x,y,x2,y2,...cols) {
    const g = c.createLinearGradient(x,y,x2,y2);
    cols.forEach((col,i)=>g.addColorStop(i/(cols.length-1),col));
    return g;
  }
  const wash = (top,bottom,...cols) => gradient(0,top,0,bottom,...cols);
  function rect(x,y,w,h,col) { c.fillStyle=col; c.fillRect(x,y,w,h); }
  function oval(x,y,w,h,col) { c.beginPath(); c.ellipse(x,y,w,h,0,0,Math.PI*2); c.fillStyle=col; c.fill(); }
  function draw(points) {
    c.beginPath();
    for (const p of points) {
      if (p.length === 2) c.lineTo(...p);
      else if (p.length === 4) c.quadraticCurveTo(...p);
      else c.bezierCurveTo(...p);
    }
  }
  function fill(col,...points) { draw(points); c.closePath(); c.fillStyle=col; c.fill(); }
  function line(col,width,...points) { draw(points); c.strokeStyle=col; c.lineWidth=width; c.stroke(); }
  function polygon(col,...xy) {
    c.beginPath(); for(let i=0;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1]);
    c.closePath(); c.fillStyle=col; c.fill();
  }
  function at(x,y,k,fn) { c.save(); c.translate(x,y); c.scale(k,k); fn(); c.restore(); }

  // The gap between the headlands catches the last light.
  const sx = sky.int(299,365), sy = dusk ? 79 : sky.int(37,58);
  const horizon = night ? '#7184a3' : rain ? '#ced3c7' : dusk ? '#ffe599' : '#ffe6b6';
  rect(0,0,W,sea+1,wash(0,sea,
    night ? '#0c1833' : rain ? '#192a40' : dusk ? '#435873' : '#226183',
    night ? '#273655' : rain ? '#647987' : dusk ? '#d58060' : '#74b4bd',
    night ? '#655474' : rain ? '#869a9d' : dusk ? '#ffa651' : '#cbe3cc',horizon));
  for(let i=0;i<185;i++) {
    const x=sky.next()*W, y=sky.next()*110;
    if(night && !rain) oval(x,y,.52,.52,'#ffecd890');
    else oval(x,y,sky.float(1,46),sky.float(.2,1.2),'#fcebbe22');
  }
  if (!rain) {
    glow(sx,sy,114,night?'#adcdff':'#ffe999');
    oval(sx,sy,night?13:19,night?13:19,night?'#f2f1e2':'#fff3be');
  }
  for(let i=0;i<(rain?40:15);i++) {
    const x=sky.int(-50,950), y=sky.int(-6,rain?77:60), w=sky.int(45,164);
    const cloud=wash(y-23,y+6, rain?'#1f3047a8':'#fff0cf27',rain?'#475664bc':night?'#7375a333':'#fff8dc65');
    fill(cloud,[x-w,y],[x-w*.8,y-4,x-w*.55,y-3],[x-w*.46,y-15,x-w*.29,y-9],
      [x-w*.15,y-25,x+w*.15,y-13,x+w*.29,y-4],[x+w*.53,y-7,x+w,y+2]);
    line(rain?'#a2b5c144':'#ffedac61',.7,[x-w,y],[x+w*.64,y+1]);
  }
  if(storm) {
    glow(636,25,55,'#b6c2ff');
    line('#dbe8ffb5',1.1,[645,0],[629,23],[636,21],[612,50],[618,49],[597,83]);
    line('#bdcced88',.7,[627,32],[618,33],[602,46]);
  }
  for(const [j,col] of ['#8d8a93','#526d82','#345564'].entries()) {
    let y = 40+j*30;
    for(let x=-15;x<W;) {
      const w=rock.int(32,87), dx=Math.abs(x+w-411);
      const z=rock.int(61,96)+j*18-Math.min(50,dx*.11)+Math.max(0,45-dx*.25);
      polygon(shade(col),x-1,y,x+w,z,x+w,sea+3,x-1,sea+3);
      if(z<y)polygon('#ffd6b430',x,y,x+w,z,x+w*.67,z+20,x+w*.60,z+17);
      y=z;x+=w;
    }
    rect(0,82,W,40,wash(82,122,horizon+'00',horizon+'62'));
  }
  const waterLight = night ? '#617eac' : storm ? '#7b969e' : dusk ? '#ecb26b' : '#96ccc3';
  rect(0,sea,W,H-sea,wash(sea,H,waterLight,shade('#267d85'),shade('#15505f'),shade('#0e3947')));
  for(let i=0;i<1250;i++) {
    const t=water.next(), x=water.next()*W, y=sea+114*t, w=water.float(2,7+18*t);
    const glint=Math.abs(x-sx)<water.float(6,20+t*135);
    const col=glint&&!rain ? (night?'#c9e4ff87':'#ffdd95ad') :
      water.pick(['#c3f3dd32','#0e304748','#ffffff38','#07374b44']);
    line(col,water.float(.25,.6+t),[x,y],[x+w*.4,y-t*(storm?5:2),x+w,y]);
  }
  function breaker(x,y,w,k) {
    fill('#d5fffa45',[x,y],[x+w*.30,y-1,x+w*.40,y-k*2,x+w*.58,y-k],
      [x+w*.66,y-k*.2,x+w,y+1],[x+w*.49,y+2,x+w*.38,y-k*.6,x,y]);
    line(foam+'bc',.9,[x+w*.21,y-k*.55],[x+w*.4,y-k*1.1,x+w*.57,y-k],[x+w*.65,y-k*.46]);
    for(let i=0;i<5;i++)oval(x+w*water.float(.4,.7),y-k*water.float(.9,1.7),water.float(.4,1.1),.5,foam+'b5');
  }
  for(let i=0;i<(storm?60:20);i++)breaker(water.int(0,900),water.int(135,233),water.int(22,85),water.float(1,storm?9:4));

  // Wet stone and shutters break into coloured dashes below the quay.
  function reflection(x,b,w,h,col) {
    for(let i=0;i<h*1.7;i++) {
      const t=water.next(), dx=water.float(-.5,.5)*w+Math.sin(t*30)*t*6;
      rect(x+dx,b+t*h,water.float(2,10),water.float(.4,1.8),col+water.pick(['80','65','40','28']));
    }
  }
  function pine(x,b,h) {
    const top=b-h;
    rect(x-1,top+4,2,h-4,shade('#442b2b'));
    fill(shade('#183b3b'),[x,b-5],[x-h*.23,b-7,x-h*.08,top+5,x,top],
      [x+h*.12,top+1,x+h*.23,b-2,x,b-5]);
    line('#bdb3546b',1,[x-1,top+6],[x-.10*h,b-h*.52,x-.085*h,b-10]);
  }
  function house(x,b,w,h) {
    const y=b-h, wall=shade(town.pick(['#f8d89c','#e1ac77','#d88954','#f8d7ad']));
    rect(x,y,w,h,wall);
    rect(x+w*.61,y,w*.39,h,shade('#9f5c41'));
    polygon(shade('#ab4831'),x-2,y,x+w*.32,y-w*.27,x+w*.76,y-w*.26,x+w+2,y);
    polygon(shade('#723133'),x+w*.32,y-w*.27,x+w*.64,y,x-2,y);
    line(shade('#ffca81'),.9,[x+w*.32,y-w*.27],[x+w*.76,y-w*.26]);
    for(let a=3;a<w-1;a+=5)for(let v=3;v<h-3;v+=8) {
      rect(x+a,y+v,2.2,4,night||rain ? '#ffcb7d' : ink);
      rect(x+a-1,y+v+4,4,.7,'#fff1ac99');
    }
  }
  function lighthouse(x,b,k) {
    at(x,b,k,()=>{
      polygon(shade('#d59d6a'),-15,0,-8,-60,8,-60,15,0);
      polygon(shade('#85503f'),-15,0,-8,-60,-1,-60,-4,0);
      for(let j=0;j<5;j++)rect(-2,-54+j*10,3,6,ink);
      for(let j=0;j<2;j++)rect(-12+j*2,-29-j*20,24-j*4,3,shade('#9f3f34'));
      rect(-13,-62,26,4,ink);rect(-10,-65,20,3,shade('#e0a86e'));
      rect(-7,-78,14,13,ink);rect(-5,-76,10,10,gold);rect(-1,-77,2,11,'#984e32');
      polygon(shade('#802d29'),-11,-77,0,-89,11,-77);
      rect(-.8,-96,1.6,10,ink);
      if(night||rain)fill('#ffdfa529',[6,-73],[195,-65],[195,-35],[6,-68]);
      glow(0,-71,night||rain?46:15,'#ffbb5d');
    });
  }
  function pier(x,b,w) {
    for(let j=0;j<w;j+=17) {
      rect(x+j,b-7,4,23,shade('#553325'));
      rect(x+j,b-7,1,19,shade('#c18254'));
      rect(x+j-1,b-5,6,2,ink);
      reflection(x+j,b+16,5,14,ink);
      if(j+17<w)line(ink,1.6,[x+j,b+11],[x+j+17,b]);
    }
    rect(x-2,b-1,w+4,5,ink);rect(x-2,b-1,w+4,1.7,shade('#e5ae75'));
  }
  function fisher(x,y,k) {
    at(x,y,k,()=>{
      rect(-2,-6,1.4,6,ink);rect(1,-6,1.4,6,ink);
      fill(gradient(0,-13,0,-3,shade('#e08a4b'),shade('#92332d'),ink),[-4,-3],[-2,-12],[2,-12],[4,-3]);
      line(shade('#e5b876'),.8,[-2.6,-8],[2.7,-8]);
      line(shade('#83322c'),1.7,[0,-11],[2,-7],[5,-9]);
      oval(5,-9,.86,.95,shade('#df9f6c'));
      fill(shade('#bc7b51'),[-2,-15],[2,-15],[3,-12],[1,-11],[-1,-11]);
      oval(0,-15,2.8,1.5,shade('#e9c887'));
      line(shade('#90503b'),.75,[-2,-14],[2,-14]);
      oval(1.5,-13,.49,.47,ink);
    });
  }
  // A sheltered headland. Fishing huts replace the walled town at an island.
  for(const side of [0,1]) {
    c.save();if(side){c.translate(W,0);c.scale(-1,1);}
    const w=side ? 190 : island ? 250 : 285, b=side ? 144 : 151;
    const coast = side ? 9 : island ? 26 : 0;
    for(let x=0;x<w;x+=14)reflection(x,b,16,town.int(9,47),town.pick(['#25253c','#81514a','#173438']));
    fill(shade('#20383c'),[0,41+coast],[w*.43,61+coast,w*.72,133,w,b],[0,b+2]);
    for(let i=0;i<55;i++) {
      const x=town.int(0,w-13), y=60+coast+(x/w)*(82-coast)+town.int(-10,7);
      const a=town.int(7,25);
      polygon(shade(town.pick(['#694445','#97624a','#524143','#365046'])),x,y,x+a,y+8,x+a*.7,b,x-10,b);
      if(i%3===0)pine(x,y+5,town.int(18,47));
      if(i%4===0)oval(x+4,y+3,a*.61,5,shade('#375141'));
    }
    const fishing=side||island;
    if(!fishing) {
      for(let j=0;j<4;j++) for(let x=-1;x<w-63-j*39;) {
        const width=town.int(13,28);
        house(x,137-j*15+x*.085,width,town.int(16,28));x+=width+2;
      }
      oval(75,63,26,22,gradient(50,33,101,68,shade('#173346'),shade('#34767d'),shade('#9cb5a1')));
      rect(50,63,52,26,shade('#c98155'));rect(74,34,1.6,10,gold);oval(75,35,2,2,gold);
      rect(115,34,7,62,shade('#dfb37d'));rect(112,45,13,4,shade('#ac6342'));
      polygon(shade('#24505b'),113,34,118,13,124,34);
      rect(0,132,210,22,shade('#81594b'));
      for(let x=0;x<197;x+=26) {
        oval(x+13,146,10,10,ink);rect(x+3,146,20,8,ink);
        rect(x,132,26,2,shade('#f9c488'));
      }
      lighthouse(223,147,.95);
      pier(25,156,260);
      fisher(245,155,.9);fisher(194,155,1);
    } else {
      // Each hut sits directly on its own stepped stone foundation.
      for(let i=0;i<4;i++) {
        const x=i*30+9, floor=b-19+i*4;
        rect(x-3,floor,31,b-floor+2,shade('#5c4641'));
        rect(x-3,floor,31,2,shade('#be8861'));
        house(x,floor,22,15);
        for(let j=0;j<3;j++)oval(x+town.int(1,22),b-2,town.int(3,9),town.int(3,6),shade('#463939'));
      }
      pier(5,b+3,w-15);
      // Ropes and a drying net.
      for(const x of [91,142])rect(x,b-23,2,28,ink);
      for(let j=0;j<5;j++)line('#eed99f94',.7,[91,b-20+j*4],[117,b-10+j*4,142,b-20+j*4]);
      for(let j=0;j<10;j++)line('#e8c18190',.7,[91+j*5,b-20+Math.sin(j*.31)*5],[95+j*5,b-3+Math.sin(j*.31)*5]);
      fisher(w-31,b+1,.9);
      if(!side)lighthouse(44,b-13,.75);
      if(island&&!side){
        pine(140,b-12,38);
        pier(154,b+13,66);
        fisher(204,b+11,.82);
      }
    }
    for(let i=0;i<10;i++)breaker(town.int(4,w-5),b+town.int(1,7),town.int(10,35),1.4);
    c.restore();
  }
  for(let i=0;i<9;i++) {
    const x=sky.int(250,405), y=sky.int(14,69), k=sky.float(1,3);
    line(ink+'c0',.7,[x-k*2,y-k],[x,y-k*.6,x,y],[x+k,y-k*1.4,x+k*2,y-k]);
  }
  function boat(x,y,k,cog,detail,cloth) {
    const wood=shade('#8b482e'), oak=shade('#dda25a',.62), sail=shade(cloth,.69);
    const seam=shade('#986444',.65), trim=shade('#f4bd63',.35);
    at(x,y,k,()=>{
      if(detail) {
        reflection(-10,1,148,45,ink);
        reflection(16,2,100,41,cloth);
        reflection(-116,1,46,25,wood);
      }
      oval(0,0,153,3.5,'#1b2332b5');
      const a = cog ? -111 : -91, b = cog ? 119 : 96;
      // Standing rig and the long oblique yard, seen from slightly above.
      const rope = detail ? .85 : 1.5;
      line(ink,3.4,[-6,-34],[-13,-166]);
      line(wood,1.5,[-4,-34],[-12,-166]);
      line(ink,rope,[a,-32],[-13,-162],[b+20,-60]);
      line(ink,rope,[a+20,-33],[-12,-160],[b,-34]);
      line(ink,rope,[-10,-151],[-95,-162],[-89,-29]);
      line(ink,2,[b-12,-38],[b+27,-65]);
      if(cog) {
        line(ink,2.5,[71,-28],[67,-117]);
        line(ink,rope,[65,-114],[137,-55]);
        // The forward sail is on the far side of the rig.
        fill(gradient(48,-119,109,-66,shade('#b2977b'),sail,shade('#ca894d')),
          [39,-134],[68,-117,109,-73],[123,-60],[87,-59,64,-47],[61,-100,39,-134]);
        for(let j=1;j<6;j++)line(seam+'90',.65,[39+j*13,-134+j*11],[61+j*10,-106+j*9,64+j*9,-48-j*2]);
        line(wood,2.5,[36,-138],[125,-60]);
        line(ink,.85,[63,-47],[68,-33]);
      }
      // Broad curved cloth clipped to its leech. Curved gores and alternating
      // highlights suggest tension from the same three corners at all scales.
      const fabric=gradient(-81,-140,21,-45,shade('#c58753'),sail,shade('#fff1bb',.62),sail,shade('#ac653f',.7));
      const corners=[[-92,-160],[-15,-118,85,-56],[39,-65,-22,-63,-74,-40],[-56,-86,-71,-133,-92,-160]];
      fill(fabric,...corners);
      c.save();c.clip();
      for(let i=0;i<12;i++) {
        const t=i/12, u=(i+1)/12;
        const xa=-92+177*t, ya=-160+104*t;
        const xb=-74+159*t, yb=-40-16*t-Math.sin(t*Math.PI)*10;
        const arc=(1-t)*29;
        fill(i%2?'#ffdf9d2a':'#b5642722',[xa,ya],[xa+arc,ya+31*(1-t),xb+arc*.45,yb-31*(1-t),xb,yb],
          [xb+14,yb],[xa+14+arc,ya+35*(1-u),xa+15,ya+8]);
        line(seam+'78',.8,[xa,ya],[xa+arc,ya+31*(1-t),xb+arc*.45,yb-31*(1-t),xb,yb]);
      }
      line(shade('#903727'),5,[-88,-155],[-69,-125,-56,-86,-74,-44],[-22,-67,39,-65,85,-56]);
      if(detail) {
        c.save();c.translate(-22,-91);c.transform(1,.16,-.08,.90,0,0);
        for(const [radius,col] of [[21,shade('#97392b')],[16,trim],[13,shade('#97392b')],[7,trim],[4,shade('#97392b')]]) {
          const path=[];
          for(let j=0;j<16;j++) {
            const d=j*Math.PI/8, m=j%2?radius*.62:radius;
            path.push(Math.cos(d)*m,Math.sin(d)*m);
          }
          polygon(col,...path);
        }
        c.restore();
      }
      c.restore();
      line(ink,2.8,[-99,-165],[-11,-117,92,-52]);
      line(oak,1.4,[-99,-166],[-11,-118,92,-53]);
      line(ink,rope,[a,-41],[-74,-40]);line(ink,rope,[85,-56],[b-10,-35]);
      // Twin-tailed pennant and a brass truck.
      fill(shade('#b42e23',.43),[-12,-164],[-27,-168,-39,-157,-63,-166],[-50,-157],[-66,-153],
        [-40,-145,-30,-158,-12,-151]);
      oval(-13,-167,2.3,2.3,trim);oval(-26,-157,3,3,trim);
      const stern = cog ? -51 : -35;
      fill(wash(-50,0,wood,ink),[a-7,stern],[a+59,-21,b-36,-30,b+6,-46],
        [b,-23,b-28,0],[a+23,0],[a+3,-22]);
      c.save();c.clip();
      for(let j=0;j<9;j++){
        line(j%2?'#d68b4649':'#ffd59038',1.9,[a-8,stern+4+j*5],[a+59,-17+j*5,b-36,-26+j*5,b+10,-42+j*5]);
      }
      line(shade('#1d5f61'),9,[a-6,stern+13],[a+59,-8,b-36,-17,b+12,-33]);
      line(trim,1.2,[a-6,stern+17],[a+59,-4,b-36,-13,b+12,-29]);
      c.restore();
      line(trim,2.8,[a-7,stern],[a+59,-21,b-36,-30,b+6,-46]);
      if(cog) {
        polygon(wood,a-6,stern,a-14,-64,a+37,-59,a+43,-36);
        for(let j=0;j<6;j++) { rect(a-9+j*8,-60+j,4,9,night?gold:ink);rect(a-10+j*8,-61+j,6,1,trim); }
        line(trim,2.3,[a-17,-65],[a+39,-59]);
        for(let j=0;j<7;j++)rect(a-14+j*8,-75+j,2,11,wood);
        line(wood,2,[a-16,-75],[a+36,-69]);
        oval(b-9,-33,4,4,trim);oval(b-9,-33,2,2,ink);
      }
      if(detail){
        // Sailors, cargo lashings, ladder and swinging cabin lamp.
        for(let i=0;i<3;i++){
          const z=12+i*13;
          rect(z,-41,12,10,shade('#ac6a38'));rect(z+2,-41,2,10,ink);rect(z+9,-41,1,10,ink);
        }
        fisher(-43,-32,1.06);fisher(60,-33,1);fisher(-24,-30,.89);
        for(let j=0;j<7;j++) {
          const z=-67+j*19;
          c.strokeStyle=trim;c.lineWidth=1.1;
          c.beginPath(); c.arc(z,-23-Math.pow(z/38,2),3,0,Math.PI*2);c.stroke();
        }
        for(let j=0;j<2;j++)line(oak,1.7,[a+45+j*12,-36],[a+47+j*12,-6]);
        for(let j=0;j<6;j++)line(oak,1.3,[a+46,-10-j*4.5],[a+58,-10-j*4.5]);
        if(night||rain)glow(a+12,stern,23,'#ffab49');
      }
      if(detail) {
        for(let i=0;i<13;i++)breaker(water.int(a-26,b-26),water.float(-2,4),water.int(15,42),water.float(.4,3.4));
        for(let j=0;j<36;j++)oval(b+water.int(-40,4),water.next()**2*-12,.9,.6,foam+'b4');
      }
    });
  }
  for(const [i,x] of [297,376,669,705].entries()) {
    boat(x,133+i%2*9,.09+i*.022,false,false,i%2?'#e1b883':'#be6551');
  }
  if(mist||rain)rect(0,29,W,148,wash(29,177,'#edf3eb00',mist?'#ddf2dfb9':'#b1cce044','#b2d7d900'));
  const scale=ship==='cog' ? 1.035 : .84, base=ship==='cog'?204:195;
  if(vessel)boat(484,base,scale,ship==='cog',true,'#eebd75');
  else {
    boat(520,165,.56,true,false,'#dbaf78');
    boat(369,188,.64,false,false,'#edc28b');
  }
  pier(-8,208,175);
  for(let i=0;i<5;i++){
    const x=17+i*23,y=188-town.int(0,6);
    rect(x,y,22,208-y,shade('#8a4b2f'));rect(x+1,y+1,20,2,shade('#d19256'));
    for(const j of [0,1])line(ink,1.6,[x+j*21,y],[x+(1-j)*21,207]);
  }
  fisher(141,207,1.65);
  if(rain) {
    for(let j=0;j<(storm?1600:700);j++) {
      const x=grain.float(0,W), y=grain.float(0,H);
      line('#d0edfb42',grain.float(.25,.7),[x,y],[x-(storm?6:2),y+grain.float(4,12)]);
    }
  }
  for(let i=0;i<17000;i++)rect(grain.next()*W,grain.next()*H,.74,.76,grain.chance(.55)?'#ffecb22b':'#190f282b');
  const vignette=c.createRadialGradient(450,120,130,450,120,490);
  vignette.addColorStop(0,'#16162800');vignette.addColorStop(.75,'#15152712');vignette.addColorStop(1,'#14132395');
  rect(0,0,W,H,vignette);
  // Marginal captions, in the language of the open ledger. Keep narrow
  // layouts pictorial, with the same description available to screen readers.
  if(vessel && (globalThis.innerWidth || 1080) >= 800) {
    const caption=(text,x,y,toX,toY,left=false)=>{
      c.font='bold 14px Georgia, serif';
      const width=c.measureText(text).width+20;
      const a=left?x-width:x;
      const elbow = y < 40 ? 373 : x+(left?12:-12);
      line('#182128a0',2.4,[x,y],[elbow,y],[toX,toY]);
      line(gold,1,[x,y],[elbow,y],[toX,toY]);
      oval(toX,toY,3.2,3.2,ink);oval(toX,toY,2,2,gold);
      rect(a,y-11,width,22,'#161c23e6');c.strokeStyle='#fabc6dbb';c.lineWidth=.75;c.strokeRect(a,y-11,width,22);
      c.fillStyle='#ffe4b2';c.textBaseline='middle';c.fillText(text,a+10,y+1);
    };
    caption(say('Latin yelken','Lateen sail'),368,dusk?27:17,484-46*scale,base-115*scale,true);
    caption(say('Pruva','Bow'),660,110,484+(ship==='cog'?122:99)*scale,base-43*scale);
    if(ship==='cog')caption(say('Kıç kasarası','Sterncastle'),308,193,384,150,true);
  }
  c.strokeStyle='#ffdd8b8e';c.lineWidth=.85;c.strokeRect(4,4,W-8,H-8);
  return cv;
}
