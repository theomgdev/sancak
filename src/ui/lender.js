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
function boothArt(seed, heavyLeft) {
  const W = 220, H = 170, c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2; c.style.width = W + 'px'; c.style.height = H + 'px'; c.className = 'sk-lend__art';
  const x = c.getContext('2d'); x.scale(2, 2);
  const r = new RNG(seed);
  const g = x.createRadialGradient(110, 60, 10, 110, 80, 140); g.addColorStop(0, '#4a3e2c'); g.addColorStop(1, '#17130e'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  // table
  x.fillStyle = '#3a2a1a'; x.fillRect(0, 128, W, 42); x.fillStyle = 'rgba(0,0,0,.3)'; x.fillRect(0, 128, W, 3);
  // ledger
  x.save(); x.translate(150, 120); x.rotate(-0.08);
  x.fillStyle = '#5a2a1e'; x.fillRect(-46, -6, 92, 18); x.fillStyle = '#e9dcc0'; x.fillRect(-43, -9, 42, 16); x.fillRect(1, -9, 42, 16);
  x.strokeStyle = 'rgba(60,40,20,.55)'; x.lineWidth = 0.6; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(-40, -5 + i * 3.5); x.lineTo(-6 - r.int(0, 10), -5 + i * 3.5); x.stroke(); x.beginPath(); x.moveTo(4, -5 + i * 3.5); x.lineTo(38 - r.int(0, 12), -5 + i * 3.5); x.stroke(); }
  x.restore();
  // coin stacks
  for (let s = 0; s < 4; s++) { const cx = 24 + s * 17, n = 3 + r.int(0, 6); for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? '#c9a04a' : '#e0bd6a'; x.beginPath(); x.ellipse(cx, 128 - i * 3, 7, 2.6, 0, 0, Math.PI * 2); x.fill(); } }
  // balance
  const tilt = heavyLeft ? 0.12 : -0.06, bx = 110, by = 36;
  x.strokeStyle = '#b89448'; x.lineWidth = 3; x.beginPath(); x.moveTo(bx, 128); x.lineTo(bx, by); x.stroke();
  x.fillStyle = '#8a6a30'; x.fillRect(bx - 16, 124, 32, 6);
  x.save(); x.translate(bx, by); x.rotate(tilt);
  x.lineWidth = 2.5; x.beginPath(); x.moveTo(-50, 0); x.lineTo(50, 0); x.stroke();
  for (const side of [-1, 1]) {
    x.lineWidth = 0.8; x.beginPath(); x.moveTo(side * 48, 0); x.lineTo(side * 48 - 12, 34); x.moveTo(side * 48, 0); x.lineTo(side * 48 + 12, 34); x.stroke();
    x.fillStyle = '#a7833e'; x.beginPath(); x.ellipse(side * 48, 35, 15, 4, -tilt, 0, Math.PI * 2); x.fill();
    if (side === -1) for (let i = 0; i < 3; i++) { x.fillStyle = '#e0bd6a'; x.beginPath(); x.ellipse(-48, 31 - i * 2.4, 6, 2, -tilt, 0, Math.PI * 2); x.fill(); }
  }
  x.restore();
  x.fillStyle = '#e0bd6a'; x.beginPath(); x.arc(bx, by, 3.5, 0, Math.PI * 2); x.fill();
  // lamp glow
  const lg = x.createRadialGradient(196, 30, 2, 196, 30, 60); lg.addColorStop(0, 'rgba(255,190,100,.55)'); lg.addColorStop(1, 'rgba(255,190,100,0)'); x.fillStyle = lg; x.fillRect(130, 0, 90, 100);
  return c;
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
    const art = boothArt(hash(hashStr(s.id), 9), owedTotal(g) > depositTotal(g));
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
