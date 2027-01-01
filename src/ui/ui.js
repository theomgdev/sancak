// Tiny DOM toolkit shared by every Sancak panel. No framework: elements, panels, tooltips, toasts.
// Plain strings passed here go through the language dictionary (src/i18n), so a whole text that has a
// translation shows translated without the caller knowing; in Turkish nothing changes.
import { tx, txHtml, locale } from '../i18n/index.js';
export { t } from '../i18n/index.js';
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
const TX_ATTRS = new Set(['title', 'aria-label', 'placeholder']);
export function el(tag, attrs = {}, ...kids) {
  const [t, ...cls] = tag.split('.');
  const e = document.createElement(t || 'div');
  if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className += (e.className ? ' ' : '') + v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = txHtml(v);
    else if (k === 'text') e.textContent = v;
    else if (k === 'tip') tip(e, v);
    else if (k === 'dataset') Object.assign(e.dataset, v);
    else e.setAttribute(k, v === true ? '' : TX_ATTRS.has(k) ? tx(v) : v);
  }
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) e.append(k instanceof Node ? k : document.createTextNode(typeof k === 'string' ? tx(k) : String(k)));
  return e;
}
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const clear = e => { while (e.firstChild) e.firstChild.remove(); return e; };
export const fmt = n => Math.round(n).toLocaleString(locale());
export const sign = n => (n >= 0 ? '+' : '−') + fmt(Math.abs(n));

// ----- tooltips: value may be string | Node | () => string|Node -----------------------------
let tipEl = null, tipFor = null, tipWatch = 0, tipMoved = 0, tipMouse = true, tipKeyboard = false;
// A tooltip stays only while its element is in the page and under the pointer. The usual way one got
// stuck: the element was re-rendered or removed while hovered, so 'pointerleave' never came. A light
// watchdog checks that, and as a last fallback hides a tip the pointer has not touched for 15 s.
function watchTip() {
  clearInterval(tipWatch);
  tipWatch = setInterval(() => {
    const f = tipFor;
    if (!f || !f.isConnected || (tipMouse && !f.matches(':hover')) || (tipKeyboard ? document.activeElement !== f : performance.now() - tipMoved > (tipMouse ? 15000 : 4000))) hideTip();
  }, 250);
}
if (typeof addEventListener !== 'undefined') {
  addEventListener('pointerdown', e => { if (!tipFor || !tipFor.contains(e.target)) hideTip(); }, true);
  addEventListener('wheel', () => hideTip(), { passive: true, capture: true });
  addEventListener('blur', () => hideTip());
  addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.isComposing) return;
    if (tipFor && tipKeyboard) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    hideTip();
  }, true);
}
export function tip(target, content) {
  target._tip = content;
  target.addEventListener('pointerenter', showTip);
  target.addEventListener('pointerleave', () => { if (!tipKeyboard && tipFor === target) hideTip(); });
  target.addEventListener('pointermove', moveTip);
  target.addEventListener('focus', () => {
    if (!target.matches(':focus-visible')) return;
    const r = target.getBoundingClientRect();
    showTip({ currentTarget:target, pointerType:'keyboard', clientX:r.left, clientY:r.bottom });
  });
  target.addEventListener('blur', () => { if (tipFor === target) hideTip(); });
}
function showTip(ev) {
  const c = ev.currentTarget._tip; if (!c) return;
  if (tipFor) hideTip();
  if (!tipEl) { tipEl = el('div.sk-tip', { id:'sk-explanation', role:'tooltip' }); document.body.append(tipEl); }
  tipFor = ev.currentTarget; tipMouse = ev.pointerType === 'mouse';
  tipKeyboard = ev.pointerType === 'keyboard';
  if (tipKeyboard) tipFor.setAttribute('aria-describedby', [tipFor.getAttribute('aria-describedby'), tipEl.id].filter(Boolean).join(' '));
  const v = typeof c === 'function' ? c() : c;
  clear(tipEl); if (v instanceof Node) tipEl.append(v); else tipEl.innerHTML = txHtml(v);
  tipEl.classList.add('on'); tipMoved = performance.now(); moveTip(ev); watchTip();
}
function moveTip(ev) {
  if (!tipEl || tipFor !== ev.currentTarget) return;
  tipMoved = performance.now();
  const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
  let x = ev.clientX + 16, y = ev.clientY + 14;
  if (x + w > innerWidth - 8) x = ev.clientX - w - 12;
  if (y + h > innerHeight - 8) y = ev.clientY - h - 10;
  x = Math.max(8, Math.min(x, innerWidth - w - 8));
  y = Math.max(8, Math.min(y, innerHeight - h - 8));
  tipEl.style.transform = `translate(${x}px,${y}px)`;
}
export function hideTip() {
  if (tipEl) tipEl.classList.remove('on');
  if (tipKeyboard && tipFor) {
    const ids = (tipFor.getAttribute('aria-describedby') || '').split(' ').filter(id => id && id !== tipEl.id);
    if (ids.length) tipFor.setAttribute('aria-describedby', ids.join(' '));
    else tipFor.removeAttribute('aria-describedby');
  }
  tipFor = null; tipKeyboard = false;
  clearInterval(tipWatch); tipWatch = 0;
}
// breakdown tooltip: title + [[label, value]] rows + total
export function breakdown(title, rows, total, unit = '') {
  return el('div.sk-bd', {}, el('div.sk-bd__t', {}, title),
    ...rows.filter(r => r && r[1] !== 0).map(([l, v]) => el('div.sk-bd__r', {}, el('span', {}, l), el('b', { class: v < 0 ? 'neg' : 'pos' }, (typeof v === 'number' ? sign(v) : v) + unit))),
    total != null ? el('div.sk-bd__r.tot', {}, el('span', {}, 'Toplam'), el('b', {}, (typeof total === 'number' ? fmt(total) : total) + unit)) : null);
}

// ----- panels (full-screen sheets over the map) -------------------------------------------------
const stack = [];
let nextPanelId = 0;
export function panel(title, { wide = false, onClose = null, cls = '', sub = '', locked = false } = {}) {
  hideTip();
  const opener = document.activeElement, headingId = 'sk-panel-title-' + (++nextPanelId);
  const body = el('div.sk-panel__body');
  // a locked panel is a moment that must be answered: no ×, no Esc, no click outside
  const closeBtn = locked ? null : el('button.sk-x', { title: 'Kapat (Esc)', 'aria-label': 'Kapat' }, '×');
  const root = el('div.sk-panel' + (wide ? '.wide' : '') + (cls ? '.' + cls : ''), {
    role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': headingId, tabindex: -1 },
    el('div.sk-panel__sheet', {},
      el('header.sk-panel__head', {}, el('h2', { id: headingId }, title), sub ? el('span.sk-panel__sub', {}, sub) : null, closeBtn),
      body));
  let closed = false;
  const api = {
    root, body, locked,
    close() {
      if (closed || !root.isConnected) return;
      const top = topPanel() === api;
      closed = true;
      root.inert = true;
      root.classList.add('closing');
      setTimeout(() => root.remove(), 160);
      const i = stack.indexOf(api);
      if (i >= 0) stack.splice(i, 1);
      hideTip();
      if (top) {
        const under = topPanel()?.root;
        if (under) under.inert = false;
        const restore = opener?.isConnected && !opener.disabled && !opener.closest?.('.closing') &&
          (!under || under.contains(opener)) ? opener : under;
        restore?.focus?.({ preventScroll:true });
      }
      onClose?.();
    },
    setTitle(t) { root.querySelector('h2').textContent = t; },
  };
  if (closeBtn) closeBtn.onclick = () => api.close();
  // Keep the backdrop in place until the tap is consumed. Dismissing on
  // pointerdown lets a mobile browser deliver click to the panel underneath.
  if (!locked) {
    let outside = false;
    root.addEventListener('pointerdown', e => { outside = e.target === root && !e.button && e.isPrimary !== false; });
    root.addEventListener('pointercancel', () => { outside = false; });
    root.addEventListener('click', e => {
      if (outside && e.target === root) api.close();
      outside = false;
    });
  }
  if (topPanel()) topPanel().root.inert = true;
  document.body.append(root); stack.push(api);
  root.focus({ preventScroll:true });
  return api;
}
export function topPanel() { return stack[stack.length - 1]; }
export function closeAllPanels() { for (const p of stack.slice()) p.close(); }
export function hasDecision() {
  return stack.some(p => p.locked || p.root.classList.contains('sk-choice'));
}
export function anyPanel() { return stack.length > 0; }
if (typeof addEventListener !== 'undefined') addEventListener('keydown', e => {
  const top = topPanel();
  if (!top || e.isComposing) return;
  if (e.key === 'Escape') {
    e.stopPropagation();
    // A populated search field gets the first Escape, including in WebKit.
    if (e.target?.type === 'search' && e.target.value) {
      e.preventDefault();
      if (!e.repeat) {
        e.target.value = '';
        e.target.dispatchEvent(new Event('input', { bubbles: true }));
      }
      return;
    }
    if (!top.locked && !e.repeat) top.close();
    return;
  }
  if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey) return;
  const controls = Array.from(top.root.querySelectorAll('button,input,textarea,select,summary,a[href],[tabindex]'))
    .filter(n => n.tabIndex >= 0 && !n.disabled && n.getClientRects().length);
  const start = controls[0], end = controls.at(-1), here = document.activeElement;
  if (!controls.length || !top.root.contains(here) || here === (e.shiftKey ? start : end) ||
      (e.shiftKey && here === top.root)) {
    e.preventDefault();
    ((e.shiftKey ? end : start) || top.root).focus();
  }
}, true);

// ----- tabs ---------------------------------------------------------------------------------
export function tabs(defs, initial = 0, onChange = null) {
  const bar = el('div.sk-tabs'), host = el('div.sk-tabhost');
  const btns = defs.map((d, i) => el('button.sk-tab', { onclick: () => { if (cur !== i) show(i); } }, d.label));
  bar.append(...btns);
  const offsets = [];
  bar.addEventListener('keydown', e => {
    if (e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const at = btns.indexOf(e.target);
    if (at < 0) return;
    const next = { Home: 0, End: btns.length - 1, ArrowLeft: (at + btns.length - 1) % btns.length, ArrowRight: (at + 1) % btns.length }[e.key];
    if (!Number.isInteger(next)) return;
    e.preventDefault();
    btns[next].focus();
    btns[next].click();
  });
  let cur = -1;
  function show(i) {
    if (cur >= 0) offsets[cur] = host.scrollTop;
    cur = i;
    btns.forEach((b, j) => {
      b.classList.toggle('on', j === i);
      b.setAttribute('aria-pressed',String(j === i));
    });
    clear(host); host.append(defs[i].render()); host.scrollTop = offsets[i] || 0; onChange && onChange(i);
  }
  show(initial);
  return { el: el('div.sk-tabwrap', {}, bar, host), show, get current() { return cur; } };
}

// ----- toasts -------------------------------------------------------------------------------
let toastHost = null;
// A swipe belongs to the link or close handle. The rest of an ordinary notice is
// transparent to map gestures and to controls in the settlement behind it.
function swipeNotice(control, item, dismiss, pause, resume) {
  let drag, moved;
  control.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    moved = false;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    control.setPointerCapture(e.pointerId);
    pause();
  });
  control.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 10 || Math.abs(e.clientY - drag.y) > 10) moved = true;
    if (moved) item.style.setProperty('--slide', dx + 'px');
  });
  const end = e => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x;
    const swipe = e.type === 'pointerup' && Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(e.clientY - drag.y);
    drag = null;
    item.style.removeProperty('--slide');
    if (swipe) { moved = true; dismiss(); }
    else resume();
  };
  for (const type of ['pointercancel', 'pointerup', 'lostpointercapture']) control.addEventListener(type, end);
  control.addEventListener('click', e => {
    // Suppress the compatibility click from a drag without suppressing Enter/Space.
    if (moved && e.detail) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
}

// Two levels: a plain toast slides in at the side; an important one ({ big: true }) is announced once in
// the middle of the screen, large and readable, then settles into the side list like any other.
export function toast(text, kind = 'info', onClick = null, opts = null) {
  if (!toastHost) { toastHost = el('div.sk-toasts', { 'aria-live':'polite', 'aria-relevant':'additions' }); document.body.append(toastHost); }
  const pair = opts?.big ? { linked: !!onClick } : null;
  let taken = false, hovering = false, pressing = false, timer, removeTimer;
  const dismiss = () => {
    if (taken) return;
    taken = true;
    if (pair) { pair.read = true; pair.dismiss?.(); }
    cancel();
    t.remove();
    return true;
  };
  const activate = () => { if (dismiss()) onClick?.(); };
  const close = onClick ? null : el('button.sk-toast__dismiss', { type: 'button',
    'aria-label': locale() === 'tr-TR' ? 'Bildirimi kapat' : 'Dismiss notice' }, '×');
  const t = el((onClick ? 'button' : 'div') + '.sk-toast.' + kind, { onclick: activate },
    el('i.sk-toast__mark'), el('span', {}, text), close);
  const control = close || t;
  const cancel = () => { clearTimeout(timer); clearTimeout(removeTimer); t.classList.remove('fade'); };
  const schedule = () => {
    cancel();
    if (taken || document.activeElement === control || hovering || pressing) return;
    timer = setTimeout(() => {
      t.classList.add('fade');
      removeTimer = setTimeout(() => t.remove(), 500);
    }, onClick || pair ? 6500 : Math.min(6500, 3100 + String(text).length * 24));
  };
  control.addEventListener('focus', cancel);
  control.addEventListener('blur', schedule);
  control.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); dismiss(); }
  });
  t.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { hovering = true; cancel(); } });
  t.addEventListener('pointerleave', () => { if (hovering) { hovering = false; schedule(); } });
  swipeNotice(control, t, dismiss, () => { pressing = true; cancel(); }, () => { pressing = false; schedule(); });
  toastHost.prepend(t);
  while (toastHost.children.length > 6) {
    const oldest = [...toastHost.children].reverse().find(n => !n.contains(document.activeElement));
    oldest.remove();
  }
  schedule();
  if (pair) announce(text, kind, activate, pair);
}

// ----- announcements: one important line at a time, centred over the map ---------------------
const annQueue = []; let annOn = false;
const ANN_HEAD = { war: 'Haber', peace: 'Barış', family: 'Hanedan', good: 'Müjde', info: 'Haber' };
export function announce(text, kind = 'info', onClick = null, pair = null) {
  if (annQueue.length >= 3) return; // a burst becomes plain toasts; the side list already has them
  annQueue.push({ text, kind, onClick, pair }); if (!annOn) nextAnnounce();
}
function nextAnnounce() {
  const a = annQueue.shift(); if (!a) { annOn = false; return; }
  if (a.pair?.read) return nextAnnounce();
  annOn = true;
  const plain = String(a.text).replace(/<[^>]*>/g, '');
  const ms = Math.min(6000, 2600 + plain.length * 35);
  // The side list already speaks paired notices and owns keyboard activation.
  const linked = a.pair ? a.pair.linked : !!a.onClick;
  const box = el('div.sk-announce.' + a.kind, { class: linked ? 'linked' : null,
    role: a.pair ? null : 'status', onclick: () => { if (!gone) { done(); a.onClick?.(); } } },
    el('div.sk-announce__band', {},
      el('div.sk-announce__head', {}, ANN_HEAD[a.kind] || ANN_HEAD.info),
      el('div.sk-announce__text', {}, a.text)));
  document.body.append(box);
  let gone = false;
  const done = () => { if (gone) return; gone = true; box.classList.add('out'); setTimeout(() => { box.remove(); nextAnnounce(); }, 450); };
  if (a.pair) a.pair.dismiss = done;
  setTimeout(done, ms);
}

// ----- dialog (choice) ----------------------------------------------------------------------
export function choice(title, text, options, { portrait = null, banner = null, cls = '', locked = false, sub = '' } = {}) {
  return new Promise(res => {
    const p = panel(title, { cls: 'sk-choice ' + cls, onClose: () => res(null), locked, sub });
    const left = el('div.sk-choice__art');
    if (portrait) left.append(portrait);
    if (banner) left.append(banner);
    const opts = el('div.sk-choice__opts', {}, options.map((o, i) => el('button.sk-btn' + (o.primary ? '.primary' : '') + (o.danger ? '.danger' : ''), {
      disabled: o.disabled ? true : null, tip: o.tip || null,
      onclick: () => { res(o.value !== undefined ? o.value : i); p.close(); },
    }, i < 10 ? el('span.sk-key', {}, String((i+1)%10)) : null, o.label,
      // On touch screens the explanation cannot depend on hover.
      o.disabled && typeof o.tip === 'string' && o.tip ? el('small.sk-choice__why', {}, o.tip) : null)));
    p.body.append(el('div.sk-choice__wrap', {}, portrait || banner ? left : null, el('div.sk-choice__main', {}, typeof text === 'string' ? el('div.sk-choice__text', { html: text }) : text, opts)));
    const key = e => {
      const tg = e.target;
      if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || tg.isContentEditable)) return;
      if (e.repeat || e.isComposing || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || !/^\d$/.test(e.key)) return;
      const n = e.key === '0' ? 10 : +e.key;
      if (n >= 1 && n <= options.length && !options[n - 1].disabled && p.root.isConnected && topPanel() === p) { e.preventDefault(); opts.children[n - 1].click(); }
    };
    addEventListener('keydown', key); const oc = p.close; p.close = () => { removeEventListener('keydown', key); oc(); };
  });
}

// ----- small widgets ------------------------------------------------------------------------
export function bar(value, max, cls = '') {
  const pct = Math.max(0, Math.min(100, max ? value / max * 100 : 0));
  return el('div.sk-bar' + (cls ? '.' + cls : ''), {}, el('i', { style: { width: pct + '%' } }));
}
export function canvasCopy(src, w = src.width, h = src.height, cls = '') {
  const c = el('canvas' + (cls ? '.' + cls : ''), { width: w, height: h });
  c.getContext('2d').drawImage(src, 0, 0, w, h);
  return c;
}
export function num(input, min, max, val, onChange) {
  const e = el('input.sk-num', { type: 'number', min, max, value: val });
  e.oninput = () => onChange(Math.max(min, Math.min(max, +e.value || 0)));
  return e;
}
export function stars(n, max = 5) { return el('span.sk-stars', {}, '◆'.repeat(n) + '◇'.repeat(Math.max(0, max - n))); }
