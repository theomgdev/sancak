// A small animated still life in front of the town panorama. All motion
// derives from playback progress. Only constant path strings enter folio.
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
  for(let j=0;j<3;j++)for(let i=-2;i<16;i++){
    const x=40*i-u*(j+1)*6,y=64+j*21+14*sin(i*37+j);
    poly(['#56455e69','#423e4cc7','#192d37'][j],x-55,140,x,y,x+63,140);
    poly('#ffd49a24',x,y,x-19,y+15,x-52,140);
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
      dot(gilt,x+3,53,1.4);
    }
    for(const x of [83,390]){dot(ink,x,105,28,20);line(ink,2,x,92,x,80);star(x,80,2,gilt);}
  }
  function flame(x,y,r) {
    glow(x,y,r*4,'#ff851d',.54+.1*sin(phase*4));
    dot('#ff961a',x,y,r*.51,r,.15*wave);dot('#fff3ae',x,y+2,r*.31,r*.76,-wave*.17);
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
    }
    star(x+11,y+14,5,bone);dot(col,x+11,y+14,2);
  }
  if(['siege','build','battle','raid','drill','tourney','captivity'].includes(kind)){
    if(kind==='siege'||kind==='build'||kind==='raid'){
      box(ink,156,72,167,61);
      for(let i=0;i<12;i++)box(ink,156+i*14,64,9,12);
      for(const x of [144,299]){
        box('#2f3940',x,53,34,74);poly(ink,x-5,53,x+17,29,x+39,53);
        for(let j=0;j<3;j++)box('#ffcb70',x+6+j*9,62,3,7);
        flag(x+17,17,'#a34129');
      }
      if(kind==='build')for(let i=0;i<10;i++)line(trim,3,101+i*5,130,101+i*5,130-(i+1)*7*u);
      if(kind==='raid')for(let i=0;i<6;i++){flame(173+i*26,73,9+i%3*4);steam(173+i*26,65,9);}
    }
    if(kind==='tourney'){
      for(let i=0;i<37;i++){const y=94+13*sin(i/36*Math.PI);dot(ink,14*i,y,8);box('#672c2b',14*i-7,y+6,15,28);star(14*i,y+14,3,gilt);}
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
      dot(ink,x,y-13,7,9);dot(ink,x,y,11,16);dot(trim,x,y,10);dot('#862d25',x,y,8);star(x,y,5,gilt);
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
      at(x,130,1,()=>fill('#6f5243','M-8 0 V-44 H82 V0 H65 Q37 -64 9 0Z',trim));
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
        box(j===1?'#385f62':'#dfca97',293-j*4,122-j*12,57,12);
        for(let k=0;k<4;k++)box('#80352d',300+k*4,122-j*12,2,12);
      }
    }else{
      dot('#47796e',308,119,17,20);box('#40655d',302,89,12,21);
      box(trim,300,86,16,8);box(gilt,301,98,14,3);star(308,119,9,bone);
      for(let j=0;j<9;j++)dot(j%2?'#88a760':'#445f3d',158+j*6,120-j%3*8,6,18,(j-4)*.24);
    }
    fill(copper,'M162 97 Q172 139 221 139 Q272 139 280 97Z',trim);
    dot(gilt,221,97,60,12);dot('#35616a',221,97,56,10);
    for(let i=0;i<3;i++){dot('#aaf3ed80',220+wave*8,97,36-i*9,6-i);dot('#48737b',220+wave*8,97,34-i*9,5-i);}
    for(let i=0;i<9;i++)star(181+i*10,115+sin(i*.4)*6,3,gilt);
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
      star(38,94,kind==='saga'?17:8,'#853327');star(38,94,5,gilt);
    },0,d);
    if(kind==='explore'){
      line('#7e3827',2,164,116,191,93,238,122,295,84);
      star(295,84,12,'#924133');star(295,84,6,gilt);
    }else{
      const x=240+cos(phase*.5)*87;
      poly(paper,240,76,x,61-24*sin(phase*.5),x+10*cos(phase*.5),128-17*sin(phase*.5),240,140);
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
    box('#de5725',192,90,83,6);box('#ffdb76',190,89,86,2);
    if(kind==='forge'||kind==='armour'){
      if(kind==='armour'){dot(steel,235,92,35,20);for(let i=-3;i<=3;i++)dot(gilt,235+i*8,86,1.5);
        for(let i=0;i<4;i++){dot('#77512e',320,136-i*6,24,6);dot(steel,320,134-i*6,22,5);}}
      at(323,118,1,()=>{box('#86522c',-90,-4,112,8);box('#566571',-99,-22,29,42);box('#b2bbac',-98,-22,26,5);box(bone,-98,18,27,2);},.5+.46*sin(phase*2));
    }else{
      for(let i=0;i<6;i++)flame(192+i*16,84,9+5*sin(i+phase));
      at(231,68,1,()=>{poly(ink,-24,-25,25,-25,16,6,-12,6);box(trim,-26,-28,54,6);},.52+.49*wave);
      if(kind==='melt'){
        line('#ffdf70',4,254,58,253,91);
        for(let j=0;j<3;j++){box('#5c4140',288+j*11,123-j*8,54,11);box('#aab7ac',288+j*11,122-j*8,54,4);}
      }
    }
    for(let i=0;i<28;i++){const v=(i*.17+u*2)%1;dot(i%2?gilt:bone,235+sin(i*33)*v*66,89-v*61,1-v);}
  }else if(kind==='fish'||kind==='net'){
    box(grad(96,160,'#739591','#153444'),0,96,480,64);
    for(let i=0;i<70;i++){const x=i*79%480+wave*5,y=99+i*29%62;line('#ffd99665',.9,x,y,x+i%18+4,y);}
    for(let i=0;i<7;i++)line('#ffd395ae',1,119+i*22,63+8*sin(i*.6)+wave*5,175+i*11,134);
    line(gilt,2,119,63+wave*5,182,72+wave*5,251,63+wave*5);
    if(kind==='net')for(let i=0;i<9;i++){
      const x=144+i*11,y=92+12*sin(i+phase);
      dot('#d6c7a8',x,y,6,3);poly('#bd713a',x-4,y,x-9,y+3,x-9,y-3);dot(ink,x+3,y,1);
    }
    dot('#ab4635',304,107+wave*3,6,10);box('#faf4c2',298,107+wave*3,12,3);
    for(let i=0;i<3;i++){const r=12+(u+i*.33)%1*40;line('#f7efcf98',1,304-r,117+i*4,304+r,117+i*4);}
  }else if(kind==='song'){
    at(208,114,1,()=>{
      box(trim,0,-5,132,10);dot(grad(-24,24,'#f5d183','#b87839','#72331f'),0,0,44,24);
      dot('#e8bd75',0,0,39,21);dot('#853625',-13,0,14);star(-13,0,13,gilt);dot(ink,16,0,8);
      for(let i=-1;i<=1;i++)line(bone,.7,-25,i*2,13,i*2+wave,125,i*2);
      for(let i=0;i<4;i++)dot(gilt,105+i*6,-7,2,5);
    },-.48+.03*wave);
  }else if(kind==='dice'||kind==='highTable'){
    box(kind==='dice'?'#592b23':'#19463e',95,93,290,55);
    for(let i=0;i<3;i++){
      const bounce=sin(Math.PI*u);
      at(191+i*49+7*wave,118-37*bounce*(1-i*.14),1,()=>{
        box('#9e673b',-17,-12,34,34);
        box('#f2d69d',-17,-17,34,33);
        line('#fff2c8',1,-16,15,-16,-16,16,-16);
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
      dot(copper,x,135,15,4);box(trim,x-3,105,6,29);dot(copper,x,96,18,18);dot(gilt,x,87,17,5);dot('#712836',x,87,15,4);
    }
    const plain=kind==='beg'||kind==='kin';
    dot(copper,240,133,80,12);
    for(let i=0;i<(plain?1:kind==='round'?2:5);i++){
      const x=218+sin(i*17)*42,y=119-11*(i%2);
      dot(grad(y-14,y+14,'#ffdb8c','#93452b'),x,y,25,14);
      for(let k=-1;k<=1;k++)line('#6d371c',2,x+k*9-4,y-10,x+k*9+3,y-3);
    }
    if(plain) for(let i=0;i<(kind==='kin'?3:1);i++)dot(gilt,264+i*13,138-26*(1-u),7,3);
    else for(let i=0;i<19;i++)dot(i%2?'#834158':'#aa6062',280+i%4*7+wave,99+i*2,5);
    steam(203,102,11);
  }else if(['rest','room','road','hunt','night','shrine','penance','prayer','offering','favour','house','wall'].includes(kind)){
    if(kind==='rest'||kind==='room'){
      fill(ink,'M0 0H480V160H440V78Q426 18 240 5Q54 18 40 78V160H0Z');
      if(kind==='room')for(const d of [1,-1])at(240,0,1,()=>fill('#60262a','M100 0 Q125 58 168 100 L140 160 H240V0Z',trim),0,d);
    }
    if(kind==='road'||kind==='hunt'){
      poly('#ac6440',114,133,176,61,243,133);poly(ink,144,133,176,61,182,133);
      line(gilt,1,115,133,176,61,246,133);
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
    if(kind==='wall'||kind==='house')for(let j=0;j<16;j++)box(j%2?'#462926':'#54342b',j*31,0,29,148);
    const x=kind==='house'||kind==='wall'?185+u*110:kind==='night'?240+u*110:kind==='road'||kind==='hunt'?260:99;
    line(ink,1,x,0,x,76);dot(ink,x,92,18,24);dot('#ac5626',x,93,14,19);
    flame(x,95,14);for(let i=-1;i<=1;i++)line(trim,2,x+i*10,78,x+i*10,107);
    box(ink,x-16,108,32,5);star(x,120,4,gilt);
  }
  if(kind==='company'||kind==='house'){
    for(const x of [105,375]){
      line(ink,2,x,0,x,40);
      dot('#88352a',x,56,14,23);flame(x,55,12);
      for(const j of [-1,1])box(gilt,x-10,55+j*17,20,3);
      star(x,83,3,bone);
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
      dot(ink,24,-3,7,11,-.6);dot(gilt,25,-6,1);
    });
  }
  if(kind==='captivity'){
    for(let i=0;i<8;i++)box(ink,i*68-4+wave*3,0,14,160);
    for(let i=0;i<15;i++){dot(trim,110+i*18,143-33*cos(i*.44),13,7);dot(ink,110+i*18,143-33*cos(i*.44),10,4);}
  }
  // Framing inlay and an explicit duration track, still visible at midnight.
  for(const x of [0,480])glow(x,151,116,'#100f18',.85);
  for(let i=0;i<26;i++)star(15+i*18,152,i%5?1.1:2.3,'#e0a765a3');
  box('#523f31',0,157,480,3);box(gilt,0,157,480*u,3);
}
