import { LANG } from '../i18n/index.js';

let state = 'loading';
const messages = {
  embedded:['Kayıtlar bu tarayıcıya ve oyun sayfasına aittir. Başka yerde devam etmek için yedeğini indir.',
    'Saves stay in this browser on this game page. Download a backup to continue elsewhere.'],
  loading:['Çevrimdışı oyun hazırlanıyor…','Preparing offline play…'],
  ready:['Çevrimdışı oynamaya hazır.','Ready to play offline.'],
  update:['Yeni sürüm hazır. Tüm oyun pencerelerini kapatıp yeniden aç.','Update ready. Close all game windows and reopen to update.'],
  unavailable:['Çevrimdışı kopya doğrulanamadı. Bağlantını ve boş alanı kontrol edip yeniden aç.','Offline copy unavailable. Check your connection and storage, then reopen.']
};
function show(next) {
  state = next;
  document.querySelectorAll('.sk-offline').forEach(node => node.textContent = messages[state][+(LANG === 'en')]);
}
export function offlineStatus() {
  const node = document.createElement('p');
  node.className = 'sk-offline';
  node.setAttribute('role','status');
  node.textContent = messages[state][+(LANG === 'en')];
  return node;
}
async function prepare() {
  if (window.self !== window.top) return show('embedded');
  if (!navigator.serviceWorker || new URLSearchParams(location.search).has('dev')) return show('unavailable');
  const reg = await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});
  function check() {
    if (reg.waiting && reg.active) return show('update');
    if (!reg.active) return show(reg.installing ? 'loading' : 'unavailable');
    const channel = new MessageChannel();
    channel.port1.onmessage = e => {
      channel.port1.close();
      show(reg.waiting ? 'update' : e.data ? 'ready' : 'unavailable');
    };
    reg.active.postMessage('complete',[channel.port2]);
  }
  function watch() {
    const worker = reg.installing;
    worker?.addEventListener('statechange',()=>{
      if(worker.state === 'redundant' && !reg.active) show('unavailable');
      else check();
    });
    check();
  }
  reg.addEventListener('updatefound',watch);
  navigator.serviceWorker.addEventListener('controllerchange',check);
  watch();
}
if (typeof window !== 'undefined' && typeof navigator !== 'undefined') prepare().catch(() => show('unavailable'));
