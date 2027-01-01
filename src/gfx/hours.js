// A small animated still life in front of the town panorama. All motion
// derives from playback progress. Only constant path strings enter folio.
import { spectator } from './gallery.js';
import { ramp, braid, rosette } from '../scenes/atelier.js';
import { brush, TAU, fir } from './folio.js';
import { solarHour } from '../sim/calendar.js';

export function paintHours(c,kind,time,u,daylight) {
  const b=brush(c), {box,poly,line,dot,glow,star,at,fill,grad}=b;
  const {sin,cos}=Math, phase=TAU*u, wave=sin(phase);
  const ink='#101d24', gilt='#f2c579', bone='#ffe5ae', trim='#aa6a35';
  const a=(solarHour(time,daylight)-12)*TAU/24, light=Math.max(0,Math.min(1,.5+(daylight?1.25:.78)*cos(a)));
  const copper=grad(89,141,'#ffeab0','#b57136','#693824','#ecaf59','#321f19');
  const paper=grad(65,138,'#946034','#ffefbf','#e8bd7a','#8f5736');
  const steel=grad(60,129,'#162834','#8db0b0','#fff4cc','#3a5660','#141c26');
  const ground=grad(116,160,'#7d4933','#392523','#130f13');
  box(grad(0,140,'#09152b','#37536b','#d67450'),0,0,480,160);
  for(let i=1;i<65;i++)star(i*127%480,i*33%105,.2+i%4*.4,'#ffffe9bf');
  c.globalAlpha=light;
  box(grad(0,140,'#326578','#ffdda3','#db8141'),0,0,480,160);c.globalAlpha=1;
  for(const d of [-1,1]){
    const x=240+d*186*sin(a),y=116-d*84*cos(a);
    glow(x,y,64,d>0?'#ffcd73':'#cee5ff',.76);
    dot(d>0?'#fff5bf':'#e3e8ee',x,y,d>0?16:13);
    if(d<0)dot('#26354a',x+5,y-3,11);
  }
  for(let i=0;i<22;i++)dot('#fff1de24',(i*123+u*28)%540-30,18+i*19%55,10+i%6*6,.8+i%3);
  // Connected ridges leave room for the sun, receding in layers of haze.
  for(let j=0;j<3;j++){
    const h=x=>70+j*21+13*sin(x*.026+j*7)+5*cos(x*.083)+3*sin(x*.18+j)+1.5*cos(x*.44);
    const dx=u*(j+1)*6;
    const haze=['#64526677','#494456cc','#223440'][j];
    c.beginPath();c.moveTo(-20,140);
    for(let x=-20;x<=510;x+=2)c.lineTo(x-dx,h(x));
    c.lineTo(500,140);c.fillStyle=grad(58+j*16,132,haze,'#182b3c');c.fill();
    c.save();c.clip();
    for(let x=-20;x<510;x+=7){
      const q=x-dx,y=h(x);
      poly('#ffdba42e',q,y,q+10,y-8,q-11,y+12+sin(x)*6,q-6,y+4);
    }
    c.restore();
  }
  const wild=['hunt','fish','net','bridge','road','explore','field','rustle','shrine','siege','build','raid','drill','battle','captivity'].includes(kind);
  if(wild){
    for(let i=0;i<25;i++)fir(b,i*22-8-u*12,140,42+sin(i*43)*25,ink);
  }else {
    for(let i=0;i<29;i++){
      const x=17*i,y=98+sin(i*4)*9;
      box('#1a252d',x,y,20,39);
      poly('#312832',x-3,y,x+10,y-7,x+22,y);
      for(let j=0;j<3;j++)box(i%3?'#ce955a':'#543d39',x+4+j*5,y+4,2,5);
    }
    for(const x of [62,106,360,414]){
      box('#172532',x,76,6,54);box(ink,x-2,79,10,3);
      poly(ink,x-1,76,x+3,53,x+7,76);
      line('#f7cc896b',.8,x+5,78,x+5,103);
      for(const y of [75,81,91])box('#b78a55',x-1,y,8,.8);
      box(gilt,x+2,84,1.8,4);
      dot(gilt,x+3,53,1.4);
    }
    for(const x of [83,390])at(x,103,1,()=>{
      fill(grad(-20,18,'#4c5860',ink),'M-28 19 V-1 Q-25 -14 0 -20 Q25 -14 28 -1 V19Z');
      fill(null,'M-22 -1 Q-20 -14 0 -20 Q12 -14 14 -1 M-7 -1 Q-6 -15 0 -20 M-27 0 H27','#ffdc8e57',.85);
      line(ink,2,0,-19,0,-25);star(0,-26,2,gilt);
      for(let i=-20;i<=20;i+=7)box('#eea24e98',i,4,2,4);
    });
  }
  function flame(x,y,r) {
    glow(x,y,r*4,'#ff851d',.54+.1*sin(phase*4));
    at(x,y,r,()=>{
      fill('#ff961a','M0 1 Q-.9 .7 -.37 -.48 L-.26 -.06 Q.19 -.6 .1 -1.3 C1 .2 .55 1 0 1');
      fill('#fff3ae','M0 1 Q-.55 .65 .07 -.45 Q.65 .74 0 1');
    },.15*wave);
  }
  // Pierced copper body, chimney and pendant share a pivot with the flame.
  function lamp(x,y,s,angle){
    line(ink,1.5,x,0,x,y);
    at(x,y,s,()=>{
      const brass=ramp(c,-17,0,17,0,'#4f271c','#f7bb60','#98441c','#e79939','#542b22');
      fill(brass,'M-19 18 L-7 7 L-5 4 H5 L7 7 L19 18 L15 48 L9 54 L0 59 L-9 54 L-15 48Z',ink,1.8);
      dot(ink,0,2,4);dot(gilt,0,2,1.7);
      fill(grad(18,49,'#6f2318','#ffa121','#a43c12'),'M-15 20 H15 L12 46 H-12Z');
      flame(0,33,12);
      for(const d of [-1,1]){
        line(ink,2,d*9,18,d*7,46);
        line(gilt,.7,d*10,18,d*8,46);
        line('#783414',1,d*10,28,d*14,36,d*8,42);
        dot(ink,6*d,12,1.65);
      }
      for(const v of [17,47]){
        box(ink,-18,v-1,36,3);line(gilt,.8,-17,v,17,v);
      }
      rosette(c,0,11,4);rosette(c,0,53,3);
      line(trim,1,0,59,0,64);star(0,65,3,bone);
    },angle);
  }
  function candle(x,h,s=1) {
    at(x,138,s,()=>{
      const wax=ramp(c,-4,0,4,0,'#9a582c','#ffeabd','#fbd68c','#a96638');
      const brass=ramp(c,-9,0,9,0,'#552e20','#f0bc65','#904320','#ffcd70','#542914');
      dot('#100e1966',0,0,13,2.7);
      fill(brass,'M-9 0 Q-7 -3 -3 -4 V-8 Q-8 -9 -9 -14 H9 Q8 -9 3 -8 V-4 Q7 -3 9 0Z',ink,.75);
      line(gilt,1,-9,-13,9,-13);line(gilt,.8,-4,-6,4,-6);
      box(wax,-4,-h,8,h-14);
      at(0,-h,1,()=>{
        fill('#ffe5a1','M-4 0 Q-2 -2 4 0 V6 Q3 9 2 5 Q1 2 0 3 L-1 10 Q-3 13 -3 8Z');
        dot('#ce8852',0,0,4,1.4);
        line('#321e1b',1,0,0,1,-5);
        flame(.5,-8,7);
      });
    });
  }
  // Carved stone facing, recessed glazed tiles and a spring in the foothills.
  function niche(water) {
    at(240,0,1,()=>{
      const stone=grad(36,130,'#bc955c','#815333','#412b28');
      fill(stone,'M-56 132 V69 Q-56 38 0 18 Q56 38 56 69 V132Z',ink,2);
      fill(null,'M-50 126V69 Q-50 41 0 24 Q50 41 50 69 V126',gilt,1.5);
      fill(grad(33,115,'#142331','#276063','#102b36'),'M-41 128 V70 Q-41 46 0 31 Q41 46 41 70 V128Z','#432925',3);
      for(let i=-3;i<=3;i++){
        for(let j=0;j<4;j++)rosette(c,i*11,71+11*j,5,'#7fbca550','#15282f');
      }
      for(const d of [-1,1]){
        for(let i=0;i<5;i++)rosette(c,d*48,70+11*i,4,gilt,'#844329');
        line(bone,1,d*41,69,d*41,126);
      }
      for(const [r,v] of [[23,ink],[21,stone],[19,gilt],[18,'#482525']])dot(v,0,64,r);
      rosette(c,0,64,17,gilt,'#1d5556');
      rosette(c,0,64,6,bone,'#843b2a');
      box(stone,-60,119,120,15);braid(c,-60,119,120,6);
      if(water){
        dot('#17131a99',0,140,91,6);
        fill(grad(121,141,'#ebc385','#846345','#352629'),'M-68 126 H68 L53 142 H-53Z','#583328');
        dot(gilt,0,126,68,9);dot('#213a41',0,126,63,7.5);
        dot('#3b8081',0,127,57,5);
        for(let i=0;i<3;i++){
          const r=(u*3+i/3)%1;
          c.save();c.globalAlpha*=1-r;
          c.beginPath();c.ellipse(0,126,5+41*r,2+3*r,0,0,TAU);c.strokeStyle='#c8fafa';c.lineWidth=.8;c.stroke();c.restore();
        }
        rosette(c,0,98,10,trim,ink);
        dot(gilt,0,98,5);dot('#231e21',0,99,3.6);
        line('#94dbde',3,0,100,1,105,1+wave*.65,126);
        line('#ecfff3',1,-.5,100,.25,105,.25+wave*.65,124);
        for(let i=0;i<6;i++)dot('#fcffe1',sin(i*13+phase)*6,125+cos(i+phase*4)*2,.95);
      }
    });
  }
  function steam(x,y,w) {
    for(let i=0;i<7;i++){
      const v=(i/7+u*1.3)%1;
      glow(x+sin(i*12+phase)*w,y-v*56,11+v*17,'#fffbe0',.27*(1-v));
    }
  }
  function flag(x,y,col) {
    line('#c28e53',2,x,y,x,140);star(x,y,3,bone);
    for(let i=0;i<32;i++){
      const v=sin(phase*2-i*.22)*i/9;
      box(col,x+i,y+4+v,1.2,20-Math.max(0,i-21));
      box('#ffdf9550',x+i,y+4+v,1.3,1.4);
      box(sin(phase*2-i*.22)>.4?'#f4bd7328':'#310f1820',x+i,y+6+v,1.1,17-Math.max(0,i-21));
    }
    rosette(c,x+11,y+14+sin(phase*2-2.42),6,bone,col);
  }
  // Studs and the boss belong to the same plane even on a discarded shield.
  function buckler(x,y,r,aspect,red,turn) {
    at(x,y,r/22,()=>{
      c.scale(1,aspect);
      const bronze=grad(-22,22,'#6c3b29','#ffdb7f','#a56731','#41281d','#ca843d');
      const lacquer=red?grad(-19,19,'#bb5431','#7d241e','#321b23'):grad(-19,19,'#377473','#16444b','#102333');
      dot(ink,0,1,23);dot(bronze,0,0,22);dot('#402420',0,0,20);dot(lacquer,0,0,19);
      for(let j=0;j<16;j++){
        const a=j*TAU/16;
        dot(bone,20.9*cos(a),20.9*sin(a),.58);
        if(j%2)continue;
        at(0,0,1,()=>{
          fill('#d6a050','M-3 -6 L0 -18 L3 -6 L0 -10Z');
          fill(bone,'M0 -17 L3 -6 L0 -10Z');
          dot(gilt,6,-14,.9);
        },a);
      }
      dot('#201925',0,1,8.8);dot(bronze,0,0,8.2);
      dot(ramp(c,-6,-5,5,6,bone,'#92724e','#402822',gilt),0,0,6);
      dot('#fff8d9b0',-2,-3,2,1,-.4);
    },turn);
  }
  if(['siege','build','battle','raid','drill','tourney','captivity'].includes(kind)){
    if(kind==='siege'||kind==='build'||kind==='raid'){
      box(ink,156,72,167,61);
      for(let i=0;i<12;i++)box(ink,156+i*14,64,9,12);
      for(let j=0;j<8;j++)for(let i=0;i<10;i++){
        box((j+i)%3?'#fff2c716':'#e5c2a029',161+i*15+(j%2)*6,73+6*j,14,5);
      }
      fill(ink,'M219 125 V100 Q221 84 240 78 Q259 84 261 100 V125');
      fill('#563329','M224 125 V100 Q224 89 240 83 Q256 89 256 100 V125Z',trim);
      for(const y of [101,116])box('#221e22',224,y,32,3);
      line(ink,1.4,240,84,240,123);
      for(const x of [144,299]){
        box(ramp(c,x,0,x+34,0,ink,'#565451','#373a3d','#1b252f'),x,53,34,74);
        for(let i=0;i<8;i++)for(let j=0;j<3;j++){
          const q=x+1+j*10+i%2*3,y=76+i*6;
          box((i+j)%3?'#13142642':'#dbb57421',q,y,9,5);
        }
        poly(ink,x-5,53,x+17,29,x+39,53);
        poly('#5f3533',x,52,x+17,30,x+31,52);
        for(let i=-2;i<=2;i++)line('#ffd68369',.66,x+17,30,x+16+7*i,52);
        for(let j=0;j<3;j++)box('#ffcb70',x+6+j*9,62,3,7);
        box('#00091455',x,54,8,69);
        for(const y of [53,73,102]){box('#977147',x-2,y,38,1.6);box('#181826',x-2,y+2,38,2);}
        line('#e5b77399',1,x+18,30,x+38,53);
        for(const y of [80,107]){
          box(ink,x+14,y,5,10);box('#d29b59',x+14,y,1.1,10);
        }
        c.save();c.beginPath();c.rect(x+13,0,42,31);c.clip();
        flag(x+17,6,'#a34129');c.restore();
      }

      if(kind==='raid')for(let i=0;i<6;i++){flame(173+i*26,73,9+i%3*4);steam(173+i*26,65,9);}
    }
    if(kind==='tourney'){
      for(let i=0;i<36;i++){
        const y=94+13*sin(i/36*Math.PI);
        at(14*i,y,.92,()=>spectator(c,i%2?'#8c4230':'#425658',i%3?'#c68858':'#e9bc8f',
          i%4?'#ad824e':null,i%5===1,i===17,i));
      }
      box('#692c24',0,116,480,10);braid(c,0,116,480,6);
    }
    const fort=['siege','build','raid'].includes(kind);
    for(let i=0;i<9;i++){
      if(fort && i>=2 && i<=6)continue;
      flag(10+i*54,39+sin(i*19)*24,i%2?'#862d25':'#216063');
    }
    if(kind==='battle'){
      for(let i=0;i<8;i++)glow(70+i*45+u*42,118+8*sin(phase+i),49,'#d7a065',.48);
      // An exhausted column receding through dust behind the earthwork.
      for(let i=0;i<12;i++){
        const x=63+i*29+31*u,y=111+4*sin(i*32)+sin(phase*3+i);
        line('#573329',1.4,x+4,y+13,x+14,y-28);
        poly(steel,x+11,y-23,x+16,y-35,x+15,y-23);
        at(x,y,1.14,()=>spectator(c,i%2?'#71352e':'#2b5054','#d39970','#62787c',false,false,i));
        buckler(x-4,y+8,7,.87,i%2,-.22);
      }
    }
    if(kind==='drill')for(let i=0;i<10;i++){
      const x=37+i*45+u*15,y=110+sin(i+phase*2)*3;
      line('#956638',2,x+10,y-36,x+10,y+13);
      poly(steel,x+7,y-35,x+10,y-46,x+13,y-35);
      at(x,y-12,1.3,()=>spectator(c,ink,'#d99b6d','#6c7979',false,false,i));
      buckler(x,y,10,1.12,true,0);
    }
  }
  if(kind==='field'||kind==='rustle'){
    for(let i=0;i<100;i++){
      const x=i*5,y=104-23*sin(i*49),z=x+sin(phase+i*.11)*4;
      line('#c6974d',1,x,139,z,y);
      for(let j=0;j<4;j++)dot(j%2?gilt:trim,z+(j%2?1:-1),y+j*2,1.5,3,j%2?.5:-.5);
    }
  }
  box(ground,0,123,480,37);
  for(let i=0;i<18;i++)line('#ffc88824',.6,17*i,128+i*7%31,17*i+114,128+i*7%31);
  if(!['rest','room','siege','build','raid','battle','night','drill','tourney','wall','house','rustle','field','captivity'].includes(kind))
    dot('#0e1019af',240,139,128,10);
  if(kind==='battle'){
    dot('#130f18b0',223,142,99,6);
    at(210,134,1,()=>{
      box(grad(-2,2,'#e2b975','#9e572d','#321a16'),-109,-2,198,4);
      for(let i=0;i<6;i++)box(gilt,57+i*3,-2,1,4);
      fill(grad(-6,6,'#71908d',bone,'#3e4951',ink),'M80 -2 L91 -6 L136 0 L91 6 L80 2Z',ink,.82);
      line(bone,.8,78,0,133,0);
    },-.09);
    buckler(175,133,26,.47,false,.09);
    buckler(235,115,28,.82,true,-.25);
    for(let i=0;i<12;i++)glow((i*137+64*u)%520-20,125+6*sin(phase+i),21,'#ffcf91',.18);
  }
  if(kind==='build'){
    dot('#0e1019b8',144,142,73,5);
    // Assemble the rungs across the pair of trestles.
    for(const x of [112,174]){
      line('#271519',7,x-10,141,x,116,x+10,141);
      line('#b7773c',3.5,x-10,141,x,116,x+10,141);
    }
    at(97,111,1,()=>{
      for(let i=0;i<11;i++){
        if(i>u*11)break;
        const x=1+i*9;
        box(ramp(c,x,0,x+4,0,'#633324','#eab372','#87502e'),x,-10,4,18);
      }
      for(const y of [-10,6]){
        box(grad(y,y+6,gilt,'#8e4c28','#40221a'),-6,y,111,6);
        for(let i=0;i<11&&i<=u*11;i++)dot(ink,3+i*9,y+2.8,.8);
      }
    });
  }
  if(kind==='field'){
    // Bound sheaf, awns catching light, and a hand sickle lying across the stubble.
    dot('#1b131acf',239,139,99,6);
    for(let j=0;j<38;j++){
      const d=(j-18.5)/19,x=216+15*d,y=70+sin(54*j)*10+12*d*d,end=217+41*d+wave*2;
      const col=[trim,gilt,'#c18337','#ffc76a'][j%4];
      line(col,1.4,x,139-2*cos(j),217+9*d,113,end,y);
      line(bone,.55,end,y,end+6*d,y-12);
      for(let k=0;k<5;k++)dot(k%2?col:gilt,end-k*d+(k%2?1:-1),y+1.8*k,1.4,3.7,d*.48+(k%2?.51:-.5));
    }
    for(let j=0;j<4;j++)line(j%2?'#842825':'#d75732',2.7,206,109+j*2,227,113+j*2);
    fill(ramp(c,237,72,312,135,'#344149','#fff5db','#66918c','#283440'),
        'M264 132 Q308 102 255 63 Q325 80 283 130 L271 137Z',ink,1);
    fill(null,'M256 64 Q311 85 265 132',bone,1.2);
    at(237,137,1,()=>{
      fill(grad(-5,5,trim,'#fed080','#954a23','#472019'),'M-9 -6 H35 V5 H-9 Q-14 0 -9 -6Z',ink,.8);
      for(const x of [-7,28,31])box(gilt,x,-5,2,10);
    },-.13);
  }
  if(kind==='bridge'){
    box(grad(113,160,'#64858b','#1d3a4c'),0,113,480,50);
    for(let i=0;i<47;i++){const x=i*67%480+wave*8;line('#fff4c350',1,x,118+i%37,x+13,118+i%37);}
    for(let i=0;i<5;i++){
      const x=66+i*74;
      at(x,130,1,()=>{
        const arch=new Path2D('M-8 0 V-44 H82 V0 H65 Q37 -64 9 0Z');
        c.fillStyle=grad(-44,0,'#ca9461','#896147','#483436');c.fill(arch);
        c.save();c.clip(arch);
        for(let j=0;j<6;j++)for(let k=0;k<7;k++){
          const x=-12+k*16-(j%2)*8,y=-42+j*7;
          box((j+k)%3?'#25141b1d':'#ffca7f23',x,y,15,6);
          line('#49262080',.65,x,y,x+16,y,x+16,y+7);
        }
        c.restore();
        fill(null,'M9 0 Q37 -64 65 0 M-8 -42 H82','#332626',1.7);
        line('#eab471',1,-7,-40,81,-40);
      });
      for(let j=0;j<9;j++)line('#dca969',2,x+37-32*cos(j*.39),129-37*sin(j*.39),x+37-27*cos(j*.39),129-32*sin(j*.39));
    }
    for(let i=0;i<=37*u;i++)box(i%2?gilt:trim,56+10*i,81,10,6);
    flag(63,30,'#af392b');
  }else if(kind==='barber'){
    dot(copper,238,136,50,6);box(copper,232,91,12,44);
    for(const [r,col] of [[47,trim],[45,bone],[43,'#5c3924'],[40,steel]])dot(col,238,77,r,r*1.09);
    for(let i=0;i<24;i++)star(238+43*cos(i*TAU/24),77+47*sin(i*TAU/24),1.9,gilt);
    at(238,77,1,()=>{
      c.beginPath();c.ellipse(0,0,40,43,0,0,TAU);c.clip();
      for(const d of [0,14])line('#fffce356',d?4:10,-90+u*137+d,50,-44+u*137+d,-50);
    });
    at(297,95,1,()=>{
      for(const d of [-1,1])at(0,0,1,()=>{
        c.scale(1,-d);
        dot(gilt,-21,6,10,7);dot('#3a2924',-21,6,7,4.5);
        poly('#e1e5d5',-14,5,-13,1,4,-2,40,-4,9,2);
        // Mirror across the long axis, keeping both handles on the same end.
      },d*(.15+.15*sin(phase*3)));
      dot(trim,0,0,3);dot(bone,0,0,1);
    },-1.1);
    for(let j=0;j<10;j++)line(j%2?gilt:trim,2,153+j*4,132,153+j*4,144);
    box(trim,151,126,42,7);line(gilt,1,151,127,193,127);
  }else if(['bath','bench','heal','recovery'].includes(kind)){
    const bath=kind==='bath'||kind==='bench';
    if(bath){
      for(let j=0;j<3;j++){
        at((kind==='bench'?126:293)-j*4,122-j*12,1,()=>{
          fill(grad(0,12,'#f5c986',j===1?'#385f62':'#dfca97','#7b563d'),'M4 0 H54 Q63 6 54 12 H3 Q-3 7 4 0Z',ink,.6);
          fill(null,'M52 9 H6 Q2 6 7 5 H42','#5a3525b2',1.1);
          for(let k=0;k<3;k++)box('#80352d',9+k*4,0,2,12);
          braid(c,30,1,21,4);
        });
      }
    }else{
      fill(ramp(c,291,0,325,0,'#182d2f','#63a698','#296562','#12262f'),
        'M302 94 H314 V101 Q333 109 320 138 Q308 141 296 138 Q283 109 302 101Z',ink);
      box(trim,300,86,16,8);box(gilt,301,98,14,3);
      line(bone,1,300,87,316,87);line('#e7fff592',2,299,107,296,111,295,119);
      rosette(c,308,119,9,bone);
      for(let j=0;j<9;j++)dot(j%2?'#88a760':'#445f3d',158+j*6,120-j%3*8,6,18,(j-4)*.24);
    }
    fill(copper,'M162 97 Q172 139 221 139 Q272 139 280 97Z',trim);
    dot(gilt,221,97,60,12);dot('#35616a',221,97,56,10);
    for(let i=0;i<3;i++){dot('#aaf3ed80',220+wave*8,97,36-i*9,6-i);dot('#48737b',220+wave*8,97,34-i*9,5-i);}
    for(let i=0;i<9;i++)star(181+i*10,115+sin(i*.4)*6,3,gilt);
    fill(null,'M170 111 Q224 130 273 111 M179 123 Q221 144 263 123','#632d238a',1.2);
    fill(null,'M168 97 Q198 81 258 90','#f7ffffa3',1.4);
    steam(214,94,26);steam(242,96,18);
    if(kind==='bench'){
      dot('#1a1925b3',325,138,39,5);
      for(let i=0;i<4;i++){
        const x=325+sin(11*i)*3,y=130-i*12,r=31-i*4;
        at(x,y,r/30,()=>{
          fill(grad(-12,10,'#90aa9a','#385154','#1a2831'),'M-30 -1 Q-29 -13 -5 -12 Q22 -14 29 -4 Q35 6 16 9 Q-26 15 -30 -1Z',ink);
          fill(null,'M-22 -5 Q-15 -12 9 -9 M16 -9 Q24 -8 25 -4','#fff9da7c',1);
          for(let j=0;j<5;j++)dot('#c6e8df48',-18+j*7,3*sin(j+i),.94,.61);
        },sin(i*6.91)*.08);
      }
      steam(317,74,19);
    }
    if(kind==='recovery'){
      box(grad(125,143,'#97663c','#fff1c5','#ddbd84','#ae763d'),262,125,62,18);
      dot('#b3773b',324,134,6,9);dot(bone,262,134,7.5,9);dot('#714027',262,134,3,4);
      for(let i=0;i<12;i++)line('#7558364f',.72,270+i*4.7,126,268+i*4.7,142);
      for(let i=0;i<6;i++)line('#fff3c481',.68,268,127+i*2.5,322,127+i*2.5);
    }
  }else if(['book','tale','saga','explore','council'].includes(kind)){
    for(const d of [-1,1])at(240,0,1,()=>{
      fill('#692921','M0 79 L82 64 L104 136 L0 145Z',gilt,2);
      fill(paper,'M0 76 Q31 58 78 65 L96 130 Q50 122 0 140Z');
      for(let i=0;i<8;i++)line('#76472eac',1,9,85+i*6,37,77+i*6,68+i*1.6,75+i*6);
      fill(null,'M5 79 Q34 65 75 69 L91 126 Q43 119 5 135Z','#93572999',1.3);
      for(let i=0;i<7;i++)for(let j=0;j<12;j++){
        const x=12+j*4.7,y=85+i*6-Math.sin(j*.14)*8;
        if((j+3*i)%7)line('#582820ae',.86,x,y,x+1.7,y-1-i*j%3,x+3,y-.6);
      }
      rosette(c,38,94,kind==='saga'?17:8,'#853327',gilt);
      line('#f4dd91',1,2,77,2,139);
    },0,d);
    if(kind==='explore'){
      line('#7e3827',2,164,116,191,93,238,122,295,84);
      star(295,84,12,'#924133');star(295,84,6,gilt);
    }else{
      const x=240+cos(phase*.5)*87;
      const k=cos(phase*.5);
      poly(paper,240,76,x,61-24*sin(phase*.5),x+10*k,128-17*sin(phase*.5),240,140);
      for(let i=1;i<9;i++)line('#73371680',.83,240+9*k,76+i*6,x+(i-9)*k,61-24*sin(phase*.5)+i*6.7);
      line(bone,1,240,76,x,61-24*sin(phase*.5));
    }
    if(kind==='council'){
      flag(103,40,'#17464d');flag(350,40,'#8b3323');
      dot('#84291f',264,114,12);star(264,114,8,gilt);
    }
    if(kind==='tale')flag(361,64,'#1f6564');
    if(kind==='saga'){dot('#99332b',324,125,17);dot('#722021',324,125,13);star(324,125,10,gilt);}
  }else if(['refine','melt','forge','armour'].includes(kind)){
    glow(235,105,125,'#f24713',.7);
    fill(steel,'M156 96 L314 96 Q305 113 271 113 L271 131 L291 138 H195 L214 129 V112 Q180 116 156 96');
    fill(null,'M161 99 H309 M218 114 L218 130 L201 137 H282','#fcda9988',1.6);
    for(let i=0;i<12;i++)line('#30182855',.7,208+i*5,97,204+i*5,102);
    box('#de5725',192,90,83,6);box('#ffdb76',190,89,86,2);
    if(kind==='forge'||kind==='armour'){
      if(kind==='armour'){
        fill(ramp(c,196,0,273,0,'#172932','#91a1a5','#ffeece','#466979','#1e313c'),
          'M198 96 Q202 73 235 72 Q268 72 272 96Z',ink);
        fill(null,'M215 95 Q215 76 235 72 Q249 76 249 96 M201 88 H269',ink,1.4);
        box(trim,199,89,72,6);box(gilt,200,89,70,1);
        for(let i=-3;i<=3;i++)dot(gilt,235+i*10,92,1.5);
        for(let i=0;i<4;i++){dot('#77512e',320,136-i*6,24,6);dot(steel,320,134-i*6,22,5);}}
      // The moving face settles against the hot billet or helmet crown.
      const lift=.5+.5*sin(phase*2), angle=(kind==='armour'?.33:.55)*lift*lift;
      at(235+85*(1-cos(angle)),(kind==='armour'?53:70)-85*sin(angle),1,()=>{
        box(ramp(c,0,-4,0,4,'#321a11','#bd753c','#55311f'),0,-4,107,8);
        for(let i=0;i<8;i++)line('#351a16',2,74+i*4,-4,77+i*4,4);
        fill(ramp(c,-14,0,14,0,'#263340','#929d9b','#e7d9c2','#415464'),
          'M-14 -19 H13 L11 -4 L13 19 H-15 L-12 3Z',ink,1.2);
        box('#2c3441',-15,13,28,4);box('#f9e3b9',-15,17,28,2);
        dot(ink,0,0,4);dot(trim,0,-.7,3);dot(bone,1,-1,1);
      },angle);
    }else{
      for(let i=0;i<6;i++)flame(192+i*16,84,9+5*sin(i+phase));
      const tilt=.52+.49*wave;
      at(231,68,1,()=>{
        fill(ramp(c,-20,0,22,0,'#24151a','#8d563b','#412d29',ink),'M-24 -25 H25 L16 6 H-12Z',ink);
        braid(c,-18,-15,37,6);box(trim,-26,-28,54,6);
        dot('#622f20',1,-28,27,5);dot('#ffcd59',1,-28,24,3);
      },tilt);
      if(kind==='melt'){
        const lipX=231+26*cos(tilt)+28*sin(tilt), lipY=68+26*sin(tilt)-28*cos(tilt);
        line('#de511b',5,lipX,lipY,lipX+3,89);
        line('#ffdf70',2,lipX,lipY,lipX+3,89);
        for(let j=0;j<3;j++)at(298+(j%2)*9,136-j*12,1,()=>{
          fill(grad(-11,1,'#a5baba','#55646c','#39303a'),'M0 0 L4 -10 H48 L54 0Z',ink);
          fill('#bfd4cd','M4 -10 L10 -14 H55 L48 -10Z');
          fill('#344047','M48 -10 L55 -14 L60 -4 L54 0Z');
          line('#fff0bc',.8,4,-10,48,-10);rosette(c,24,-5,4,'#b8b5a5','#45444c');
        });
      }
    }
    const sparks=kind==='armour'?72:89;
    for(let i=0;i<28;i++){const v=(i*.17+u*2)%1;dot(i%2?gilt:bone,235+sin(i*33)*v*66,sparks-v*61,1-v);}
  }else if(kind==='fish'||kind==='net'){
    box(grad(96,160,'#739591','#153444'),0,96,480,64);
    for(let i=0;i<70;i++){const x=i*79%480+wave*5,y=99+i*29%62;line('#ffd99665',.9,x,y,x+i%18+4,y);}
    // A tensioned diamond mesh. Floats, strands and the weighted hem share knots.
    const knot=(i,j)=>[119+i*11+j*(5.6-i*.55),63+j*7.1+(.8*sin(i*Math.PI/12)*10+wave*5)*(1-j*.1)];
    for(let j=0;j<10;j++)for(let i=j%2;i<=12;i+=2){
      for(const d of [-1,1])if(i+d>=0&&i+d<=12)
        line(j>5?'#ffd39577':'#ffd395cc',.83,...knot(i,j),...knot(i+d,j+1));
    }
    for(let i=0;i<12;i++){
      line(gilt,1.5,...knot(i,0),...knot(i+1,0));
      line('#8b623c',1.5,...knot(i,10),...knot(i+1,10));
      if(i%2===0)dot('#d99446',...knot(i,0),3,2.5);
    }
    for(let i=0;i<2;i++)line('#ffd395aa',1,...knot(i*12,0),...knot(i*12,10));
    // Both top corners run to the hauling ropes. The dinghy anchors the float.
    for(const i of [0,12]){
      const [x,y]=knot(i,0);
      line('#a67340',2,x,y,181,13);line(bone,.65,x,y,181,13);
    }
    line('#704022',3,181,0,181,14);
    dot(gilt,181,13,3);
    at(345,97+wave*2,1,()=>{
      line(ink,2.2,-3,3,-7,-64);
      fill(grad(-61,-9,'#ffe7b3','#b87d4b'),'M-5 -60 Q23 -37 28 -12 L-2 -7Z','#703724');
      fill(null,'M-3 -54 Q9 -31 12 -10 M-1 -33 L14 -37','#91493288',.74);
      fill(grad(-7,9,'#b9703c','#462426','#271b20'),'M-44 -11 Q-9 -2 50 -13 Q37 9 21 8 L-28 7Z',ink,1.1);
      fill(null,'M-40 -8 Q-6 1 45 -9 M-32 -2 Q2 3 37 -3',gilt,.9);
      line(ink,1.1,-39,-9,-42,9);
    },wave*.05);
    if(kind==='net')for(let i=0;i<9;i++){
      const x=144+i*11,y=92+12*sin(i+phase);
      at(x,y,.85,()=>{
        fill(grad(-5,4,'#18323e','#f1d996','#718179'),'M-5 0 Q2 -8 8 0 Q1 7 -5 0Z',ink,.65);
        poly('#bd713a',-4,0,-10,4,-9,-3);dot(ink,4,-.4,1);
        line('#f9f6b3',.8,1,-2,-3,0);
      },.35*cos(i+phase));
    }
    at(304,109+wave*2,1,()=>{
      dot(ramp(c,-6,0,6,0,'#86281a','#f25632','#66231c'),0,0,6,10);
      box('#faf4c2',-6,0,12,3);dot('#ffd3a9',-2,-5,1.3,2);
    });
    for(let i=0;i<3;i++){const r=12+(u+i*.33)%1*40;line('#f7efcf98',1,304-r,117+i*4,304+r,117+i*4);}
  }else if(kind==='song'){
    at(208,114,1,()=>{
      fill(grad(-24,24,'#f5d183','#b87839','#542719'),'M-43 0 C-40 -39 13 -26 44 -5 H133 V6 H44 C14 29 -42 37 -43 0Z',ink,1.8);
      fill(grad(-18,25,'#f9db9e','#d5984c','#a86933'),'M-40 -1 C-39 -32 15 -22 40 -4 V4 C12 23 -39 28 -40 -1Z','#642819',1.1);
      fill(null,'M-38 0 C-37 -30 13 -20 37 -4 M-37 5 Q-24 27 27 8','#ffefb9',1);
      box('#57321e',41,-5,63,10);
      for(let i=0;i<13;i++)line('#ebc986',.68,42+3.06*i+.152*i*i,-5,42+3.06*i+.152*i*i,5);
      for(let i=0;i<4;i++){
        const d=i%2?1:-1;
        line('#3b2020',2,106+i*7,0,106+i*7,d*9);
        dot(trim,106+i*7,d*10,2.5,3.6);dot(bone,105+i*7,d*10,1,2);
      }
      rosette(c,-10,0,16,'#7c3022',gilt);
      dot(ink,19,0,7);rosette(c,19,0,6,gilt,ink);
      box(ink,-27,-9,4,18);
      for(let i=-1;i<=1;i++)line(bone,.64,-25,i*2,13,i*2+wave,125,i*2);
    },-.48+.03*wave);
  }else if(kind==='dice'||kind==='highTable'){
    const felt=kind==='dice'?'#692e26':'#1a544b';
    fill(grad(93,148,ink,felt,ink),'M109 93 H371 L389 148 H91Z',trim,1.6);
    braid(c,95,139,290,7);
    for(const x of [122,358])rosette(c,x,115,11,'#ca904452',ink);
    const bounce=sin(Math.PI*u);
    for(let i=0;i<3;i++)dot('#150f18a3',191+i*49+7*wave,138,19-bounce*6,4-bounce);
    for(let i=0;i<3;i++){
      at(191+i*49+7*wave,118-37*bounce*(1-i*.14),1,()=>{
        fill('#a86f3f','M-17 -13 H16 L20 -8 V17 Q20 21 16 21 H-11 Q-17 21 -17 13Z',ink);
        fill(grad(-17,16,'#fff9ce','#f3d394','#cb9551'),'M-17 -12 Q-17 -17 -12 -17 H12 Q17 -17 17 -12 V11 Q17 16 12 16 H-12 Q-17 16 -17 11Z','#ffe7ac',1);
        fill(null,'M-14 10 V-12 Q-14 -14 -12 -14 H12','#ffffff6b',1);
        for(const d of [-1,1]){
          dot('#3b2325',d*9,d*9,2.7);
          if(i!==1)dot('#3b2325',d*9,-d*9,2.7);
        }
        if(i!==2)dot('#84382a',0,0,3);
      },(i+1)*TAU*u+.2*i);
    }
    if(kind==='highTable'){
      const edge=ramp(c,318,0,348,0,'#784523',gilt,'#945031','#e9b660','#704328');
      for(let i=0;i<8;i++){
        const x=333+sin(i*17),y=135-i*3;
        dot('#6b3421',x,y,15,5);dot(edge,x,y-1,15,4);
      }
      dot(gilt,334,112,14,4);
      c.save();c.translate(334,112);c.scale(1,.32);rosette(c,0,0,10,trim,gilt);c.restore();
    }
  }else if(['feast','banquet','audience','round','company','kin','beg'].includes(kind)){
    if(kind==='audience'){flag(140,41,'#632338');flag(312,41,'#3b7259');}
    if(kind==='banquet'||kind==='round')for(const x of [143,337]){
      at(x,135,1,()=>{
        const brass=ramp(c,-17,0,17,0,'#512519','#d58637','#ffdd8a','#854723','#3a1c1c');
        dot(brass,0,0,15,4);box(brass,-3,-28,6,29);
        fill(brass,'M-17 -48 Q-17 -23 0 -22 Q17 -23 17 -48Z',ink,.8);
        dot(gilt,0,-48,17,5);dot('#712836',0,-48,15,4);
        dot('#ffb4908a',-6,-49,4,.95);braid(c,-13,-40,26,4);
        dot(brass,0,-15,5,4);dot(bone,-1,-16,1.4);
      });
    }
    const plain=kind==='beg'||kind==='kin';
    dot(copper,240,133,80,12);
    for(let i=0;i<(plain?1:kind==='round'?2:5);i++){
      const x=218+sin(i*17)*42,y=119-11*(i%2);
      at(x,y,1,()=>{
        fill(grad(-15,14,'#ffe29d','#dc9945','#803a23'),
          'M-24 6 Q-27 -3 -17 -10 Q-3 -20 14 -11 Q26 -7 25 4 Q23 13 0 13 Q-18 14 -24 6Z','#572521',1);
        for(let k=-1;k<=1;k++)at(k*10,-7,1,()=>{
          fill('#77331d','M-5 -5 Q4 -4 6 6 Q0 4 -5 -5Z');
          fill('#fff0ae','M-4 -4 Q2 -3 5 5 Q0 2 -4 -4Z');
        });
        for(let j=1;j<=16;j++)dot('#fff0b9aa',19*cos(j*3.6),sin(j)*3+4,.94,.53,j);
      },sin(i)*.24);
    }
    if(plain)for(let i=0;i<(kind==='kin'?3:1);i++)at(264+i*13,136-26*(1-u),1,()=>{
      dot('#60311a',0,1,7,4);dot(gilt,0,0,7,4);
      c.scale(1,.57);rosette(c,0,0,5,trim,gilt);
    },(1-u)*Math.PI);
    else at(290,101,1,()=>{
      fill('#4e632e','M0 -2 Q-9 -15 -28 -7 L-20 0 L-24 4 Q-12 8 0 -2');
      line('#c7af54',1,-21,-5,0,-2,8,-13);
      for(let j=0;j<5;j++)for(let k=0;k<5-j;k++){
        const x=(k+j*.5-2)*8,y=j*8+sin(k*3.5);
        dot('#3d1f35',x,y,5.6);
        dot(grad(y-5,y+3,'#cb7371','#763049','#502138'),x,y,5);
        dot('#ffbd8c99',x-1.6,y-2,1.45,.93,-.5);
      }
    },wave*.07);
    steam(203,102,11);
  }else if(['rest','room','road','hunt','night','shrine','penance','prayer','offering','favour','house','wall'].includes(kind)){
    if(kind==='rest'||kind==='room'){
      fill(ink,'M0 0H480V160H440V78Q426 18 240 5Q54 18 40 78V160H0Z');
      fill(null,'M26 145 V77 Q42 14 240 1 Q437 14 454 77 V145','#c3914a88',2);
      for(const d of [1,-1])at(240,0,1,()=>{
        for(let i=0;i<6;i++)rosette(c,216,56+i*16,5,'#a26732','#422124');
        if(kind==='rest')return;
        fill(ramp(c,105,0,241,0,'#381621','#943431','#522028','#882c2a','#310f20'),
          'M100 0 Q125 58 168 100 L140 160 H240V0Z',trim);
        for(let i=0;i<6;i++)line(i%2?'#ffcc8b28':'#200e2277',3,113+i*23,0,172+i*6,99,149+i*16,160);
        fill(null,'M107 0 Q133 58 174 99 L146 160',gilt,1.3);
        line(trim,5,168,100,193,90,222,84);rosette(c,167,100,6);
      },0,d);
    }
    if(kind==='road'||kind==='hunt'){
      fill(grad(62,133,'#e59e53','#843c2c'),'M96 133 Q151 106 176 61 Q197 93 244 107 L259 133Z',trim);
      for(let j=0;j<8;j++){
        const x=184+j*10,y=89+j*6;
        line('#eead6330',3,x,y,x+13,131);
      }
      fill(null,'M177 64 Q190 108 243 111 M183 78 Q192 109 209 132','#ffe3a874',1.2);
      line('#331a1b',3,188,129,254,129);
      line('#d49e52',1,188,128,254,128);
      fill(ink,'M133 133 Q164 96 176 61 L185 133Z');
      fill('#ffcc7940','M176 61 L206 132 H187Z M176 61 L122 133 H105Z');
      line(gilt,1,82,133,176,61,268,133);line(trim,2,176,57,176,131);
      for(let i=0;i<6;i++)rosette(c,195+i*9,122,3.4);
      if(kind==='hunt'){
        for(let i=0;i<7;i++)at(291+i*16,132+i%2*8,1,()=>{
          const q=i<6*u?'#eca652':'#b4764673';
          fill(q,'M-3 3 Q-6 -1 -1 -5 L0 2Z M1 2 L1 -5 Q6 -1 4 3Z');
        },1.3);
        dot('#120f19ac',301,134,29,3);
        at(331,93,1,()=>{
          fill(null,'M-52 0 Q-40 -15 -23 -17 Q-6 -20 0 -27 Q6 -20 23 -17 Q40 -15 52 0','#4e2819',5);
          fill(null,'M-52 0 Q-40 -15 -23 -17 Q-6 -20 0 -27 Q6 -20 23 -17 Q40 -15 52 0','#efa958',2);
          line(bone,.9,-51,0,51,0);line('#653327',5.2,-6,-23,0,-26,6,-23);
          line('#dba04f',1.9,-49,-4,44,-4);
          poly(steel,41,-8,56,-4,41,0);
          for(let j=0;j<3;j++)line(bone,1.8,-49+j*4,-7,-42+j*4,-4,-49+j*4,-1);
        },-.87);
      }
    }
    if(kind==='offering'||kind==='prayer'){
      niche(false);
      for(const x of [162,318])candle(x,52,1.13);
      if(kind==='offering'){
        fill(copper,'M197 116 H283 Q279 137 252 138 H228 Q201 137 197 116Z',ink,1.5);
        dot('#71402a',240,116,43,7);
        for(let i=0;i<17;i++){
          const x=206+i*4.2,y=114-7*sin(i*.2)+3*sin(i);
          dot('#72381d',x,y+2,6,2.7);dot(i%2?bone:gilt,x,y,6,2.7);
          dot(trim,x,y,3.5,1.25);
        }
        braid(c,204,121,72,6);box(copper,219,137,42,4);
      }else{
        fill(grad(116,141,'#542626','#aa4125','#521826'),'M196 117 H284 L305 142 H175Z',trim,1.4);
        for(let i=0;i<7;i++)rosette(c,195+i*15,130,7,gilt,'#5d2422');
        braid(c,182,137,116,4);
      }
    }
    if(kind==='favour'){
      box(grad(71,135,'#fcdea3','#bc874c'),181,72,109,64);
      fill(paper,'M181 72 L235 115 L290 72Z','#784432',1);
      line('#85512a',1,182,135,219,103);line('#85512a',1,252,103,288,135);
      for(const x of [187,283])rosette(c,x,126,3,trim,'#915631');
      line('#a04328',3,235,72,235,135);line('#a04328',3,181,110,290,110);
      dot('#4d1e1c',236,112,14);
      dot(grad(99,125,'#f98042','#9f231b','#531717'),235,110,14);
      rosette(c,235,110,10,gilt,'#6f1821');
    }
    if(kind==='shrine'){
      niche(true);
      for(const x of [156,324])candle(x,59,.74);
    }
    if(kind==='penance'){
      for(let i=0;i<9;i++)candle(155+i*21,41+20*sin(i*3.4)**2,1);
    }
    if(kind==='night'){
      dot('#0e1019af',198,138,77,8);
      at(194,131,1,()=>{
        fill(ramp(c,-45,0,45,0,'#2d1d20','#975024','#683122','#2c1a19'),
          'M-45 5 V-34 Q-45 -51 -27 -51 H27 Q45 -51 45 -34 V5Z',ink,2);
        for(let i=0;i<5;i++)line('#efa7514d',.9,-44,-29+i*7,44,-29+i*7);
        for(const x of [-36,26]){
          box(grad(-51,4,'#352422','#a18b5b',ink,'#534d44'),x,-50,10,54);
          for(const y of [-44,-26,-4])dot(gilt,x+5,y,1.6);
        }
        box('#201f28',-45,-32,90,6);box('#c48843',-44,-32,88,1.1);
        fill(copper,'M-9 -35 H9 V-17 L0 -12 L-9 -17Z',ink,1);
        dot(ink,0,-24,3);line(ink,2,0,-23,0,-17);
        line('#ffcf83',1,-38,-47,33,-47);
      });
      glow(194,109,56,'#fcc571',.3*(1-u));
    }
    if(kind==='wall'||kind==='house')for(let j=0;j<16;j++){
      const x=j*31;
      box(ramp(c,x,0,x+31,0,'#28161a','#593531','#462927','#321b19'),x,0,31,148);
      for(let i=0;i<5;i++){
        const a=x+4+i*5;line('#fada9617',.7,a,0,a+sin(i*j)*2,43,a-2,87,a,150);
      }
      dot('#24171971',x+13,28+j*37%86,3,9,.08);
    }
    const x=kind==='house'||kind==='wall'?185+u*110:kind==='night'?240+u*110:kind==='road'||kind==='hunt'?260:99;
    lamp(x,58,1,.048*wave);
  }
  if(kind==='company'||kind==='house'){
    for(const x of [105,375]){
      lamp(x,27,.88,.037*wave);
    }
  }
  if(kind==='wall'){
    for(const y of [40,142]){
      box('#322326',0,y,480,10);
      for(let x=16;x<480;x+=31)dot('#c19962',x,y+4,1.6);
    }
    glow(333,77,42,'#ffb54e',.5);
    box('#ffdd94',332,42,1.5,96);
  }
  if(kind==='rustle'){
    for(let i=0;i<3;i++)at(95+i*100+u*76,102+3*sin(phase+i),1,()=>{
      dot('#1e14179c',0,32,24,3);
      for(let j=0;j<4;j++){
        const x=(j-1.5)*10,a=sin(j*3+phase*2),hoof=x+5*a,y=30-3*Math.max(0,cos(j*3+phase*2));
        const knee=x+2*a+(j>1?2:-2);
        line(ink,3.2,x,3,knee,20,hoof,y);
        line(j%2?'#b58c5d':'#73533c',5,x,4,knee,16);
        line('#522e27',1.3,knee,20,hoof,y);
        poly(ink,hoof-1.6,y-2,hoof+2,y-2,hoof+4,y+1,hoof-1.5,y+1);
      }
      for(let j=0;j<10;j++)dot(j%2?'#c6a579':'#ecd4a7',cos(j)*18,sin(j)*7,10,9);
      fill(grad(-15,14,'#fff4c9','#d9b077','#805135'),'M-25 3 Q-31 -12 -16 -13 Q-3 -17 7 -12 Q26 -15 23 1 Q20 14 0 13 Q-20 15 -25 3');
      for(let k=0;k<14;k++)at(-20+k*3,-5+sin(k*49)*4,.9,()=>fill(null,'M-2 1 Q0 5 3 1','#7f4c2c55',1));
      fill(ink,'M15 -9 L7 -16 Q17 -18 20 -13 Q28 -15 33 1 Q28 7 22 4Z');
      fill(null,'M16 -11 Q17 -21 24 -16 Q30 -11 21 -8',trim,2);dot(gilt,25,-6,1);
    });
  }
  if(kind==='captivity'){
    for(let i=0;i<8;i++){
      const x=i*68-4+wave*3;
      box(ramp(c,x,0,x+14,0,ink,'#585051','#252831',ink),x,0,14,160);
      for(const y of [18,126]){
        box(steel,x-2,y,18,8);box(ink,x-2,y+7,18,2);dot(trim,x+7,y+4,2);
      }
    }
    for(let i=0;i<19;i++){
      const x=92+i*16,t=(i-9)/9;
      at(x,142-37*t*t,1,()=>fill(null,'M-6 -4 H6 A4 4 0 0 1 6 4 H-6 A4 4 0 0 1 -6 -4Z',grad(-5,5,trim,gilt,'#543729',trim),i%2?3.7:2.6),-.47*t);
    }
  }
  // Framing inlay and an explicit duration track, still visible at midnight.
  for(const x of [0,480])glow(x,151,116,'#100f18',.85);
  for(let i=0;i<26;i++)star(15+i*18,152,i%5?1.1:2.3,'#e0a765a3');
  box('#523f31',0,157,480,3);box(gilt,0,157,480*u,3);
}
