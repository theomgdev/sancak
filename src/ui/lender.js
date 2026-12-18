import { brush } from '../gfx/folio.js';
import { ramp } from '../scenes/atelier.js';
// The sarraf's booth in the bazaar: borrow against your name, keep coin safe, and read your own ledger.
// Also the collector who waits at a town's gate when a payment was missed.
import { t as Tt } from '../i18n/index.js';
import { el, panel, toast, fmt, clear, choice } from './ui.js';
import { GOODS } from '../data/goods.js';
import {
  sarrafOf, loanOffer, takeLoan, repay, deposit, withdraw, owedTotal, depositTotal, depositEarnings,
  LOAN_WEEKS, DEPOSIT_RATE, DEPOSIT_CAP, STAGES, collectorFor, collectorDue, settleCollector,
} from '../sim/lender.js';
import { hash, hashStr, RNG } from '../core/rng.js';

let cssDone = false;
function css() { if (cssDone) return; cssDone = true; if (document.querySelector('link[data-sk="commerce"]') || document.querySelector('link[href^="css/commerce.css"]')) return; document.head.append(el('link', { rel: 'stylesheet', href: 'css/commerce.css' })); }

const TEMPER = {
  cimri: { tag: 'kuruşun hesabını tutan', hello: ['Terazinin kefesi boş durmaz, efendim. Ne getirdiniz, ne götüreceksiniz?', 'Faiz konuşmak kibarlıktır; anaparayı konuşmak dostluk.'] },
  babacan: { tag: 'babacan', hello: ['Gel evlat, otur. Önce bir çay, sonra hesap.', 'Senin gibilere borç vermeyi severim: ya zengin olursunuz ya da güzel bir hikâye bırakırsınız.'] },
  soğuk: { tag: 'soğukkanlı', hello: ['Defter açık. Adınız, mührünüz, niyetiniz.', 'Ben adama değil, deftere bakarım.'] },
  geveze: { tag: 'geveze', hello: ['Duydunuz mu, öteki çarşıda kumaş fiyatı uçmuş! Neyse, sizin işinize bakalım.', 'Bu şehirde kimin kime ne borcu var, hepsini bilirim; sizinkini de yazarım.'] },
};
const daysTo = (g, d) => Math.max(0, d - g.day);

// a little still life for the booth: the balance, stacked coin and the open ledger
function boothArt(seed, balance) {
  const cv = el('canvas', { width: 660, height: 510, class: 'sk-lend__art',
    style: {width:'220px', maxWidth:'100%', height:'auto'}, 'aria-hidden':'true' });
  const c=cv.getContext('2d');
  c.scale(3,3);
  const {fill,line,poly,dot,box,at,grad,glow,star}=brush(c);
  const r = new RNG(seed), ink='#241410', brass='#e5b75b', bright='#fff1af';
  const gold=(x,w)=>ramp(c,x,0,x+w,0,'#5e341b','#c98532',bright,'#ab6325','#6e3516',brass);
  box(grad(0,120,'#161516','#583827','#261915'),0,0,220,170);
  // The shutter behind the scales catches the lamplight.
  for(const side of [-1,1]) at(110,0,1,()=>{
    box(grad(0,110,'#491e19','#643428','#321815'),72,0,38,113);
    for(let y=0;y<115;y+=13) for(let x=79;x<111;x+=13) {
      star(x,y,6,'#c6874739'); dot('#1a151366',x,y,2);
    }
    box(gold(70,4),70,0,4,118);
    for(let i=0;i<12;i++)line('#e4bb6f10',.8,70,i*9,0,i*9-74);
    for(let j=0;j<2;j++) fill(null,'M0 6 Q64 22 68 69 V115',j?'#8d542b':'#261510',j?1:5);
  },0,side);
  glow(118,77,84,'#efab55',.24);
  box(grad(109,171,'#392014','#935331','#59301e','#281611'),0,109,220,61);
  for(let i=0;i<86;i++) {
    const x=r.int(-30,209),y=r.int(111,171);
    line(i%3?'#27150f5d':'#ffd29b33',.6,x,y,x+r.int(5,51),y+.3);
  }
  for(const y of [111,129,157]) line('#18100eda',1.5,0,y,220,y);
  function coin(x,y) {
    dot('#23100cca',x,y+2,8,2.9);
    box(gold(x-8,16),x-8,y,16,2);
    dot(gold(x-8,16),x,y+1.5,8,2.7);
    dot('#78411a',x,y,8,2.8); dot('#f6c365',x,y-.22,7.65,2.55);
    dot('#a96824',x,y,5.6,1.85); dot('#efbe5c',x,y,5,1.52);
    at(x,y,1,()=>{c.scale(1,.38);star(0,0,3.6,'#96551b');});
    line(bright,.65,x-5,y-1.6,x-2,y-2.2,x+1,y-2.3);
  }
  // The beam rotates about its pin. Both pans hang vertically.
  dot('#160d0c9c',106,130,39,6);
  fill(gold(85,50),'M83 130 L88 124 Q104 122 106 107 L107 25 L113 25 L114 107 Q115 121 132 124 L137 130 Q110 138 83 130Z',ink);
  box(gold(106,8),106,26,8,86);
  for(const y of [20,54,102,108,113,118,123]) {
    const w=y<115?7:7+(y-112)*1.2;
    dot(ink,110,y+2,w,2);dot(gold(110-w,w*2),110,y,w,2.4);
  }
  fill(gold(103,14),'M103 20 Q109 15 110 8 Q111 15 117 20Z',ink);
  const tilt=-.114*balance;
  at(110,32,1,()=>{
    fill(grad(-4,6,bright,'#b87e36','#5c3219'),'M-59 -2 Q-27 2 0 -6 Q27 2 59 -2 L59 3 Q24 7 0 3 Q-24 7 -59 3Z',ink);
    line(bright,.8,-55,0,-30,0,0,-4,30,0,55,0);
    for(const i of [-1,1]) for(let j=1;j<5;j++) dot('#713821',i*j*10,1,1);
  },tilt);
  dot(ink,110,32,10);dot(gold(101,18),110,32,9);star(110,32,7,'#6c241b');dot(bright,110,32,2.1);
  for(const side of [-1,1]) at(110+56*side*Math.cos(tilt),32+56*side*Math.sin(tilt),1,()=>{
    dot(ink,0,0,4.2); dot(brass,0,0,3.3); dot(ink,0,0,1.9);
    for(const d of [-1,1]) {
      line(ink,1.65,0,1,d*20,48);
      for(let i=0;i<18;i++)dot(i%2?brass:'#f9de96',d*(i+.7)*20/18,2+i*2.63,.7,1.32,-d*.38);
    }
    fill(gold(-23,46),'M-23 48 Q0 72 23 48Z',ink);
    dot(brass,0,48,23,4.7);dot('#6f3719',0,48,21,3.7);
    for(let i=0;i<3-side*balance*2;i++)coin(0,46-3*i);
    line(bright,.95,-20,50,-8,52.1,6,52.5,20,50);
    line('#be873e',.8,0,2,0,52);
  });
  // Clothbound ledger, ruled columns, ink entries and a wax seal.
  at(161,145,1,()=>{
    dot('#140c0cb0',-4,4,56,16);
    fill('#6c201b','M-44 -14 L41 -14 L51 13 Q9 10 1 16 Q-25 10 -51 13Z',ink,2);
    for(const side of [-1,1]) at(0,0,1,()=>{
      for(const y of [4,2,0])at(0,y,1,()=>{
        fill(ramp(c,0,0,43,0,'#967048','#edd8a8','#ffedc3','#ceb083'),
          'M0 -12 Q14 -20 39 -16 L46 8 Q17 6 0 12Z','#805134',.6);
      });
      line('#a94835b3',.6,32,-14,37,7);
      for(let y=-10;y<9;y+=4) {
        line('#9872536d',.5,4,y,40,y-3);
        for(let j=5,end=r.int(20,30);j<end;j+=4) {
          const v=y-1-j*.09;
          line('#462517bc',.66,j,v,j+1.7,v-r.int(0,2)*.7,j+r.int(2,4),v+.35);
        }
      }
    },0,side);
    dot('#711910',28,8,6,5);dot('#b43d26',28,7,5,4);star(28,7,3.4,'#e98149');
  },-.09);
  at(188,133,1,()=>{
    fill(grad(-49,0,'#ffefc3','#cfad77','#6f4927'),'M4 -12 Q3 -29 13 -38 L12 -31 Q16 -40 25 -45 L24 -36 L16 -31 L23 -33 Q20 -16 4 -12Z',ink,.7);
    line('#f2d499',1,-1,1,8,-19,21,-40);
  });
  for(let i=0;i<4;i++) {
    const x=19+i*18, y=129+7*(i%2);
    dot('#1c100b8c',x-4,y+3,14,3.5);
    for(let j=0,n=r.int(3,9);j<n;j++)coin(x+r.int(-1,1)*.53,y-j*3);
  }
  for(const [x,y] of [[23,148],[47,149],[60,146],[61,143],[78,153],[91,143]]) coin(x,y);
  at(201,28,1,()=>{
    line(ink,1,0,-30,0,-16);
    fill(gold(-10,20),'M-9 -9 L0 -19 L9 -9 L7 10 L0 16 L-7 10Z',ink);
    box(grad(-8,9,'#f7973a',bright,'#e8762f'),-6,-8,12,16);
    line('#884716',1,-6,-8,0,8,6,-8);
    glow(0,0,51,'#ffc055',.54);dot('#fff6bd',0,1,2,5);
  });
  for(let i=0;i<1450;i++)box(i%2?'#fff4c71c':'#22120f2a',r.int(0,219),r.int(0,169),.6,.5);
  return cv;
}

function slider(min, max, step, val, onInput) {
  const inp = el('input.sk-lend__range', { type: 'range', min, max, step, value: val });
  inp.oninput = () => onInput(+inp.value);
  return inp;
}

export function openSarraf(ctx, s, onChange) {
  css();
  const g = ctx.g, who = sarrafOf(g, s), tp = TEMPER[who.temper];
  const P = panel(Tt('Sarraf {p1}', { p1: who.name }), { wide: true, cls: 'sk-lend', sub: Tt('{p1} çarşısının {p2} sarrafı · borç, emanet, havale', { p1: s.name, p2: Tt(tp.tag) }) });
  let loanAmt = 0, depAmt = 0;
  const r = new RNG(hash(hashStr(s.id), g.day, 3));
  const hello = Tt(tp.hello[r.int(0, tp.hello.length - 1)]);
  function changed() { onChange && onChange(); ctx.refresh && ctx.refresh(); draw(); }
  function draw() {
    clear(P.body);
    const o = loanOffer(g, s);
    const loans = g.player.loans || [], here = (g.player.deposits || {})[s.id];
    const art = boothArt(hash(hashStr(s.id), 9), Math.sign(owedTotal(g)-depositTotal(g)));
    P.body.append(el('div.sk-lend__top', {}, art, el('div', {},
      el('p.sk-lend__hello', {}, el('i', {}, '“' + hello + '”')),
      el('div.sk-lend__sum', {},
        el('div', {}, el('span.muted', {}, 'Kesende'), el('b', {}, fmt(Math.floor(g.player.gold)))),
        el('div', {}, el('span.muted', {}, 'Toplam borç'), el('b', { class: owedTotal(g) ? 'neg' : '' }, fmt(owedTotal(g)))),
        el('div', {}, el('span.muted', {}, 'Sarraflardaki emanet'), el('b', { class: depositTotal(g) ? 'pos' : '' }, fmt(depositTotal(g))))),
      el('p.muted.sk-lend__note', {}, 'Sarrafın tuttuğu para yolda kaybedilmez: bir yenilgide kesen boşalsa bile emanetin yerinde durur.'))));
    const cols = el('div.sk-lend__cols');
    // --- borrow
    const bor = el('section.sk-lend__card', {}, el('h3', {}, 'Borç al'));
    if (o.max <= 0) {
      bor.append(el('p.muted', {}, o.why === 'ban' ? 'Bu sarraf adını defterden sildi. Sana bir daha para vermez.' : o.why === 'late' ? 'Geciken bir taksitin varken hiçbir sarraf yeni borç vermez.' : o.why === 'word' ? 'Sarraflar birbirine mektup yazar. Kadıya düşen borcun duyuldu; bir süre kimse sana para vermez.' : 'Adının bugünkü ağırlığı bu kadarını taşıyor; önce eski borçlar kapansın.'));
    } else {
      loanAmt = Math.min(Math.max(50, loanAmt || Math.min(o.max, 500)), o.max);
      const out = el('div.sk-lend__calc');
      const takeBtn = el('button.sk-btn.primary', { onclick: () => { const l = takeLoan(g, s, loanAmt); if (!l) return; ctx.audio?.sfx?.('coins'); toast(Tt('{p1} altın kesende. İlk taksit {p2} gün sonra: {p3} altın.', { p1: fmt(l.principal), p2: 7, p3: fmt(l.inst) }), 'good'); changed(); } }, '');
      const paint = () => { clear(out); const owed = Math.round(loanAmt * (1 + o.rate)); out.append(
        el('div', {}, el('span.muted', {}, 'Alacağın'), el('b', {}, fmt(loanAmt))),
        el('div', {}, el('span.muted', {}, Tt('Faiz (%{p1})', { p1: Math.round(o.rate * 100) })), el('b', {}, '+' + fmt(owed - loanAmt))),
        el('div', {}, el('span.muted', {}, Tt('{p1} hafta, haftada', { p1: LOAN_WEEKS })), el('b', {}, fmt(Math.ceil(owed / LOAN_WEEKS)))));
        takeBtn.textContent = Tt('Defteri imzala, {p1} altını al', { p1: fmt(loanAmt) }); };
      paint();
      bor.append(el('p.muted', {}, Tt('Adına güvenip en çok {p1} altın verir. Taksit her hafta kesenden kendiliğinden alınır.', { p1: fmt(o.max) })),
        slider(50, o.max, 50, loanAmt, v => { loanAmt = v; paint(); }), out,
        takeBtn,
        el('p.muted.sk-lend__fine', {}, 'Ödenmeyen taksit önce bir mektup, sonra kapıda bir tahsildar, sonra haciz, en sonunda başına ödül getirir.'));
    }
    cols.append(bor);
    // --- ledger
    const led = el('section.sk-lend__card', {}, el('h3', {}, 'Defterin'));
    if (!loans.length) led.append(el('p.muted', {}, 'Hiçbir sarrafa borcun yok. Defterde adının yanı bembeyaz.'));
    for (const l of loans) {
      const local = l.town === s.id, fee = local ? 0 : 0.02;
      const payInst = Math.min(l.inst, l.owed), payAll = l.owed;
      const cost = n => Math.ceil(n * (1 + fee));
      led.append(el('div.sk-lend__loan', { class: l.stage >= 2 ? 'late' : l.stage ? 'warn' : '' },
        el('div.sk-lend__lh', {}, el('b', {}, l.townName), el('span.sk-chip' + (l.stage >= 2 ? '.red' : l.stage ? '' : '.green'), {}, Tt(STAGES[l.stage]))),
        el('div.sk-lend__lr', {}, el('span', {}, Tt('Kalan {p1}', { p1: fmt(l.owed) })), el('span', {}, Tt('taksit {p1}', { p1: fmt(l.inst) })), el('span.muted', {}, daysTo(g, l.next) ? Tt('{p1} gün sonra', { p1: daysTo(g, l.next) }) : 'bugün')),
        el('div.sk-lend__la', {},
          el('button.sk-btn', { disabled: g.player.gold < cost(payInst) ? true : null, onclick: () => { g.player.gold -= cost(payInst) - payInst; repay(g, l.id, payInst); ctx.audio?.sfx?.('coins'); changed(); } }, Tt('Bir taksit öde ({p1})', { p1: fmt(cost(payInst)) })),
          el('button.sk-btn', { disabled: g.player.gold < cost(payAll) ? true : null, onclick: () => { g.player.gold -= cost(payAll) - payAll; repay(g, l.id, payAll); ctx.audio?.sfx?.('coins'); toast(Tt('{p1} sarrafına borcun kapandı.', { p1: l.townName }), 'good'); changed(); } }, Tt('Tamamını kapat ({p1})', { p1: fmt(cost(payAll)) }))),
        local ? null : el('p.muted.sk-lend__fine', {}, 'Başka şehrin borcu: sarraflar arası havale %2 kesintiyle.')));
    }
    cols.append(led);
    // --- deposit
    const dep = el('section.sk-lend__card', {}, el('h3', {}, 'Emanet'));
    const held = here?.amount || 0;
    dep.append(el('p.muted', {}, Tt('Haftada %{p1} işler. Bütün sarraflardaki emanetin toplamda {p2} altını geçerse üstü faiz getirmez. İstediğin gün geri alırsın.', { p1: (DEPOSIT_RATE * 100).toFixed(1), p2: fmt(DEPOSIT_CAP) })),
      el('div.sk-lend__calc', {}, el('div', {}, el('span.muted', {}, 'Burada'), el('b', {}, fmt(held))), el('div', {}, el('span.muted', {}, 'Haftalık'), el('b', {}, '+' + fmt(depositEarnings(g)[s.id] || 0)))));
    const gold = Math.floor(g.player.gold);
    if (gold >= 10) {
      depAmt = Math.min(Math.max(10, depAmt || Math.floor(gold / 2 / 10) * 10), gold);
      const lab = el('b', {}, fmt(depAmt));
      dep.append(slider(10, gold, 10, depAmt, v => { depAmt = v; lab.textContent = fmt(v); }), el('div.sk-lend__la', {},
        el('button.sk-btn.primary', { onclick: () => { deposit(g, s, depAmt); ctx.audio?.sfx?.('coins'); depAmt = 0; changed(); } }, 'Bırak: ', lab)));
    }
    if (held) dep.append(el('div.sk-lend__la', {},
      el('button.sk-btn', { onclick: () => { withdraw(g, s, Math.floor(held / 2)); changed(); } }, Tt('Yarısını çek ({p1})', { p1: fmt(Math.floor(held / 2)) })),
      el('button.sk-btn', { onclick: () => { withdraw(g, s, held); ctx.audio?.sfx?.('coins'); changed(); } }, Tt('Hepsini çek ({p1})', { p1: fmt(held) }))));
    const others = Object.entries(g.player.deposits || {}).filter(([id]) => id !== s.id);
    if (others.length) dep.append(el('p.muted.sk-lend__fine', {}, Tt('Başka şehirlerde: {p1}', { p1: others.map(([, d]) => `${d.townName} ${fmt(d.amount)}`).join(', ') })));
    cols.append(dep);
    P.body.append(cols);
  }
  draw();
  return P;
}

// At a town's gate: the collector for a loan two payments late.
export async function collectorAtGate(ctx, s) {
  const g = ctx.g, l = collectorFor(g, s); if (!l) return true;
  const due = collectorDue(l);
  const hasGoods = Object.entries(g.player.inventory?.goods || {}).some(([id, n]) => n > 0 && GOODS[id]);
  const v = await choice('Tahsildar', Tt('<p>Kapının gölgesinden siyah cübbeli bir adam çıkıyor; elinde mühürlü bir defter, arkasında iki iri yarı. <i>“{p1} sarrafı selam söyledi. Geciken taksitler ve yol masrafı: <b>{p2}</b> altın. Bugün.”</i></p><p class="muted">Toplam borcun {p3}. Ödemezsen bir sonraki adım haciz.</p>', { p1: l.townName, p2: fmt(due), p3: fmt(l.owed) }), [
    { label: Tt('Öde ({p1} altın)', { p1: fmt(due) }), value: 'pay', primary: true, disabled: g.player.gold < due, tip: g.player.gold < due ? 'Kesen yetmiyor.' : null },
    { label: 'Yükten mal ver', value: 'goods', disabled: !hasGoods, tip: 'Heybedeki en değerli mallar piyasanın altında sayılır.' },
    { label: 'Bir hafta mühlet iste', value: 'plead', tip: 'Cazibe ve Ticaret işe yarar; sözünün eri olarak biliniyorsan dinler.' },
    { label: 'Adamları kovala', value: 'drive', danger: true, tip: 'Şehirde suç sayılır ve sarraf hemen hacze gider.' },
  ], { cls: 'sk-enc', locked: true });
  if (!v) return true;
  const res = settleCollector(g, l, v, hashStr(s.id));
  if (v === 'pay' && res.ok) toast(Tt('Tahsildar parayı saydı, deftere işledi. Borç takvimi yeniden işliyor.'), 'good');
  else if (v === 'goods' && res.ok) toast(Tt('Tahsildar {p1} aldı; {p2} altın saydı.', { p1: res.taken.map(([id, n]) => `${GOODS[id].name} ×${n}`).join(', '), p2: fmt(res.value) }), 'info');
  else if (v === 'plead') toast(res.ok ? Tt('Tahsildar defterine bir not düştü: bir hafta mühlet.') : Tt('Tahsildar başını iki yana sallıyor. “Sarraf bunu duymak istemez.”'), res.ok ? 'good' : 'war');
  else if (v === 'drive') toast(Tt('Adamlar kaçtı, ama kapıdakiler gördü. Sarraf haciz için yola çıkacak.'), 'war');
  ctx.refresh && ctx.refresh();
  return true;
}
