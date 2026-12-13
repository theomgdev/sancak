// A small fake DOM, enough to build every panel in Node (there is no browser in the test run).
// Import it before any src/ui module: the panels decide at import time whether a DOM exists.

function mock2d(canvas) {
  const grad = { addColorStop() {} };
  const img = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(4, (w | 0) * (h | 0) * 4)) });
  const target = {
    canvas, createLinearGradient: () => grad, createRadialGradient: () => grad, createConicGradient: () => grad, createPattern: () => ({}),
    createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }), isPointInPath: () => false,
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }), getLineDash: () => [],
  };
  return new Proxy(target, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
}

class FakeNode {
  constructor() { this.childNodes = []; this.parentNode = null; }
  get children() { return this.childNodes.filter(n => n instanceof FakeElement); }
  get firstChild() { return this.childNodes[0] || null; }
  get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; }
  get parentElement() { return this.parentNode; }
  get isConnected() { let n = this; while (n) { if (n === document.documentElement) return true; n = n.parentNode; } return false; }
  _adopt(k) { if (!(k instanceof FakeNode)) k = new FakeText(String(k)); k.remove(); k.parentNode = this; return k; }
  append(...kids) { for (const k of kids) this.childNodes.push(this._adopt(k)); }
  appendChild(k) { this.append(k); return k; }
  prepend(...kids) { this.childNodes.unshift(...kids.map(k => this._adopt(k))); }
  insertBefore(k, ref) { const n = this._adopt(k); const i = this.childNodes.indexOf(ref); this.childNodes.splice(i < 0 ? this.childNodes.length : i, 0, n); return n; }
  replaceChildren(...kids) { for (const c of this.childNodes.slice()) c.remove(); this.append(...kids); }
  remove() { const p = this.parentNode; if (!p) return; p.childNodes.splice(p.childNodes.indexOf(this), 1); this.parentNode = null; }
  contains(n) { for (; n; n = n.parentNode) if (n === this) return true; return false; }
}
class FakeText extends FakeNode {
  constructor(t) { super(); this.data = t; }
  get textContent() { return this.data; }
  set textContent(v) { this.data = String(v); }
}
class FakeElement extends FakeNode {
  constructor(tag) {
    super();
    this.tagName = tag.toUpperCase(); this.className = ''; this.attributes = {}; this.dataset = {}; this.listeners = {};
    this.style = { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } };
    this.scrollTop = 0; this.scrollLeft = 0; this.offsetWidth = 100; this.offsetHeight = 100; this.clientWidth = 800; this.clientHeight = 600;
    this._html = '';
    const names = () => this.className.split(/\s+/).filter(Boolean);
    this.classList = {
      add: (...c) => { this.className = [...new Set([...names(), ...c])].join(' '); },
      remove: (...c) => { this.className = names().filter(x => !c.includes(x)).join(' '); },
      contains: c => names().includes(c),
      toggle: (c, on) => { const want = on === undefined ? !names().includes(c) : !!on; want ? this.classList.add(c) : this.classList.remove(c); return want; },
    };
  }
  setAttribute(k, v) { this.attributes[k] = String(v); if (k === 'class') this.className = String(v); else if (k === 'id' || k === 'value' || k === 'type') this[k] = String(v); else if (k === 'width' || k === 'height') this[k] = +v; else if (k === 'disabled') this.disabled = true; }
  getAttribute(k) { return k === 'class' ? this.className : (this.attributes[k] ?? null); }
  hasAttribute(k) { return k in this.attributes; }
  removeAttribute(k) { delete this.attributes[k]; if (k === 'disabled') this.disabled = false; }
  get textContent() { return this._html.replace(/<[^>]*>/g, '') + this.childNodes.map(n => n.textContent).join(''); }
  set textContent(v) { this.replaceChildren(); this._html = ''; if (v !== '' && v != null) this.append(new FakeText(String(v))); }
  get innerText() { return this.textContent; }
  get innerHTML() { return this._html; }
  set innerHTML(v) { this.replaceChildren(); this._html = String(v); }
  insertAdjacentHTML(_, v) { this._html += v; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter(f => f !== fn); }
  dispatchEvent(ev) { ev.target ||= this; ev.currentTarget = this; for (const f of this.listeners[ev.type] || []) f.call(this, ev); this['on' + ev.type]?.(ev); return true; }
  click() { if (!this.disabled) this.dispatchEvent(fakeEvent('click')); }
  focus() {} blur() {} scrollIntoView() {} scrollTo() {} setPointerCapture() {} releasePointerCapture() {}
  animate() { return { finished: Promise.resolve(), cancel() {}, onfinish: null }; }
  getBoundingClientRect() { return { left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600, x: 0, y: 0 }; }
  getContext() { return (this._ctx ||= mock2d(this)); }
  toDataURL() { return 'data:image/png;base64,AAAA'; }
  toBlob(cb) { cb(null); }
  matches(sel) { return sel.split(',').some(s => matchChain(this, s.trim().split(/\s+/))); }
  closest(sel) { for (let n = this; n instanceof FakeElement; n = n.parentNode) if (n.matches(sel)) return n; return null; }
  querySelectorAll(sel) { const out = []; const walk = n => { for (const c of n.children) { if (c.matches(sel)) out.push(c); walk(c); } }; walk(this); return out; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}
function matchOne(e, s) {
  const attrs = [...s.matchAll(/\[([\w-]+)(?:="?([^"\]]*)"?)?\]/g)];
  const bare = s.replace(/\[[^\]]*\]|:[\w-]+(\([^)]*\))?/g, '');
  const tag = /^[a-zA-Z][\w-]*/.exec(bare)?.[0];
  if (tag && e.tagName !== tag.toUpperCase()) return false;
  for (const m of bare.matchAll(/\.([\w-]+)/g)) if (!e.classList.contains(m[1])) return false;
  const id = /#([\w-]+)/.exec(bare)?.[1]; if (id && e.id !== id) return false;
  return attrs.every(([, k, v]) => { const got = k.startsWith('data-') ? e.dataset[k.slice(5)] : e.getAttribute(k); return got != null && (v === undefined || got === v); });
}
function matchChain(e, parts) {
  if (!matchOne(e, parts[parts.length - 1])) return false;
  let n = e.parentNode;
  for (let i = parts.length - 2; i >= 0; i--) {
    if (parts[i] === '>') continue;
    while (n instanceof FakeElement && !matchOne(n, parts[i])) n = n.parentNode;
    if (!(n instanceof FakeElement)) return false;
    n = n.parentNode;
  }
  return true;
}
export const fakeEvent = (type, extra = {}) => ({ type, preventDefault() {}, stopPropagation() {}, clientX: 10, clientY: 10, key: '', ...extra });

const html = new FakeElement('html'), head = new FakeElement('head'), body = new FakeElement('body');
html.append(head, body);
const winListeners = new FakeElement('window');
const document = {
  documentElement: html, head, body, title: 'Sancak',
  createElement: t => new FakeElement(t), createElementNS: (_, t) => new FakeElement(t), createTextNode: t => new FakeText(t),
  querySelector: s => html.querySelector(s), querySelectorAll: s => html.querySelectorAll(s), getElementById: id => html.querySelector('#' + id),
  addEventListener: (t, f) => winListeners.addEventListener(t, f), removeEventListener: (t, f) => winListeners.removeEventListener(t, f),
  fonts: { ready: Promise.resolve(), load: () => Promise.resolve([]) }, activeElement: body, visibilityState: 'visible',
};
const store = new Map();
const def = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
def('window', globalThis); def('document', document); def('Node', FakeNode); def('Element', FakeElement); def('HTMLElement', FakeElement);
def('localStorage', { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) });
def('location', { search: '', href: 'http://test/', reload() {} });
def('innerWidth', 1280); def('innerHeight', 800); def('devicePixelRatio', 1);
def('addEventListener', (t, f) => winListeners.addEventListener(t, f));
def('removeEventListener', (t, f) => winListeners.removeEventListener(t, f));
def('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
def('getComputedStyle', () => ({ getPropertyValue: () => '' }));
def('requestAnimationFrame', () => 0); def('cancelAnimationFrame', () => {});
def('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
def('Path2D', class { moveTo() {} lineTo() {} arc() {} rect() {} closePath() {} bezierCurveTo() {} quadraticCurveTo() {} ellipse() {} addPath() {} });
def('Image', class extends FakeElement { constructor() { super('img'); } });
def('DOMMatrix', class { constructor() { return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }; } });
