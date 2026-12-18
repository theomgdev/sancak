// A small animated still life in front of the town panorama. All motion
// derives from playback progress. Only constant path strings enter folio.
import { spectator } from './gallery.js';
import { ramp, braid, rosette } from '../scenes/atelier.js';
import { brush, TAU, fir } from './folio.js';

export function paintHours(c,kind,time,u) {
  const b=brush(c), {box,poly,line,dot,glow,star,at,fill,grad}=b;
  const {sin,cos}=Math, phase=TAU*u, wave=sin(phase);
  const ink='#101d24', gilt='#f2c579', bone='#ffe5ae', trim='#aa6a35';
  const a=(time%24-12)*TAU/24, light=Math.max(0,Math.min(1,.5+.78*cos(a)));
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
        box('#2f3940',x,53,34,74);poly(ink,x-5,53,x+17,29,x+39,53);
        for(let j=0;j<3;j++)box('#ffcb70',x+6+j*9,62,3,7);
        box('#00091455',x,54,8,69);
        for(const y of [53,73,102]){box('#977147',x-2,y,38,1.6);box('#181826',x-2,y+2,38,2);}
        line('#e5b77399',1,x+18,30,x+38,53);
        flag(x+17,17,'#a34129');
      }
      if(kind==='build')for(let i=0;i<10;i++)line(trim,3,101+i*5,130,101+i*5,130-(i+1)*7*u);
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
    for(let i=0;i<9;i++)flag(10+i*54,39+sin(i*19)*24,i%2?'#862d25':'#216063');
    if(kind==='battle'){
      for(let i=0;i<8;i++)glow(70+i*45+u*42,118+8*sin(phase+i),49,'#d7a065',.48);
      for(let i=0;i<5;i++){
        const x=120+i*56;
        dot('#17202b',x,126,24,24);dot(trim,x,126,22);dot(i%2?'#742d2b':'#19494a',x,126,20);
        star(x,126,16,gilt);dot('#5a3322',x,126,9);dot(gilt,x,126,5);
      }
    }
    if(kind==='drill')for(let i=0;i<10;i++){
      const x=37+i*45+u*15,y=110+sin(i+phase*2)*3;
      line('#956638',2,x+10,y-36,x+10,y+13);
      poly(steel,x+7,y-35,x+10,y-46,x+13,y-35);
      at(x,y-12,1.3,()=>spectator(c,ink,'#d99b6d','#6c7979',false,false,i));
      dot(ink,x,y,11,16);dot(copper,x,y,10);dot('#862d25',x,y,8);rosette(c,x,y,6);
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
  dot('#0e1019af',240,139,128,10);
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
        at(293-j*4,122-j*12,1,()=>{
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
      for(let i=0;i<4;i++){dot('#152e36',326,86-i*8,24-i*4,7);dot('#627578',326,84-i*8,20-i*4,4);}
      steam(317,69,19);
    }
    if(kind==='recovery'){box(bone,262,128,62,14);dot('#dfab77',262,135,7);dot('#714027',262,135,3);}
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
        for(let j=0;j<3;j++){box('#5c4140',288+j*11,123-j*8,54,11);box('#aab7ac',288+j*11,122-j*8,54,4);}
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
    if(kind==='net')for(let i=0;i<9;i++){
      const x=144+i*11,y=92+12*sin(i+phase);
      at(x,y,.85,()=>{
        fill(grad(-5,4,'#18323e','#f1d996','#718179'),'M-5 0 Q2 -8 8 0 Q1 7 -5 0Z',ink,.65);
        poly('#bd713a',-4,0,-10,4,-9,-3);dot(ink,4,-.4,1);
        line('#f9f6b3',.8,1,-2,-3,0);
      },.35*cos(i+phase));
    }
    dot('#ab4635',304,107+wave*3,6,10);box('#faf4c2',298,107+wave*3,12,3);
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
    for(let i=0;i<3;i++){
      const bounce=sin(Math.PI*u);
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
    if(kind==='highTable')for(let i=0;i<8;i++){dot(trim,333,135-i*3,15,5);dot(gilt,333,134-i*3,15,4);}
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
    if(plain) for(let i=0;i<(kind==='kin'?3:1);i++)dot(gilt,264+i*13,138-26*(1-u),7,3);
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
      fill(ink,'M133 133 Q164 96 176 61 L185 133Z');
      fill('#ffcc7940','M176 61 L206 132 H187Z M176 61 L122 133 H105Z');
      line(gilt,1,82,133,176,61,268,133);line(trim,2,176,57,176,131);
      for(let i=0;i<6;i++)rosette(c,195+i*9,122,3.4);
      if(kind==='hunt')for(let i=0;i<7;i++)dot('#deb980',282+i*17,133+i%2*8,3,5,-.45);
    }
    if(kind==='offering'||kind==='prayer'){
      for(const x of [174,306]){box(trim,x,99,9,41);flame(x+4,87,14);}
      star(244,79,31,gilt);star(244,79,24,'#703024');star(244,79,17,bone);
      if(kind==='offering'){
        dot(copper,244,124,43,17);
        for(let i=0;i<17;i++)dot(i%2?bone:gilt,215+i*3.4,111+3*sin(i),6,3);
      }
    }
    if(kind==='favour'){
      box(paper,184,78,102,57);poly('#efc785',184,78,235,116,286,78);line(trim,1,184,78,235,116,286,78);
      dot('#a13821',235,116,14);star(235,116,9,gilt);
    }
    if(kind==='shrine'||kind==='penance')for(let i=0;i<9;i++){
      const h=i%3*7;box('#ebcf98',154+i*21,96+h,6,42-h);flame(157+i*21,90+h,8);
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
  if(kind==='shrine'){
    dot(ink,240,73,37);box(ink,199,73,82,31);
    dot('#744c30',240,73,25);dot('#203339',240,73,23);star(240,73,16,gilt);star(240,73,11,ink);
  }
  if(kind==='rustle'){
    for(let i=0;i<3;i++)at(95+i*100+u*76,102+3*sin(phase+i),1,()=>{
      for(let j=0;j<4;j++){
        const x=(j-1.5)*10;
        line(ink,4,x,3,x+4*sin(j*3+phase*2),28);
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
