import { el, panel } from './ui.js';
import { LANG } from '../i18n/index.js';
const t = (tr,en) => LANG === 'en' ? en : tr;

// This event belongs to this page and can be consumed only once. Never show
// the native dialog during boot, gameplay, or a scripted menu transition.
let invite, installed = false;
const changes = new EventTarget();
function refresh() {
  changes.dispatchEvent(new Event('change'));
  if (installed) document.querySelectorAll('.sk-install').forEach(b => b.remove());
}
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  invite = e;
  refresh();
});
window.addEventListener('appinstalled', () => {
  installed = true;
  invite = null;
  refresh();
});

function instructions() {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
    return t('Safari’de Paylaş → Ana Ekrana Ekle yolunu izleyip varsa “Web Uygulaması Olarak Aç” seçeneğini aç.',
      'In Safari, use Share → Add to Home Screen. Enable “Open as Web App” if shown.');
  }
  if (/Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Edg/.test(ua)) {
    return t('Yeni Safari sürümlerinde Dosya → Dock’a Ekle’yi seç.', 'In recent versions of Safari, choose File → Add to Dock.');
  }
  return /Android/.test(ua)
    ? t('Tarayıcı menüsünde “Uygulamayı yükle” veya “Ana ekrana ekle” seçeneğini ara.', 'Look for “Install app” or “Add to Home screen” in the browser menu.')
    : t('Adres çubuğunda veya tarayıcı menüsünde yükleme seçeneğini ara. Görünmüyorsa yer imi ekleyebilirsin.',
      'Look for Install in the address bar or browser menu. If unavailable, bookmark this page.');
}

export function installLink(backup) {
  if (installed || navigator.standalone || matchMedia('(display-mode: standalone)').matches) return null;
  return el('button.sk-install', { onclick: () => {
    const p = panel(t('Sancak’ı ekle','Add Sancak'), { cls:'sk-archive', onClose: () => changes.removeEventListener('change', update) });
    const action = el('div.sk-archive__actions');
    const status = el('p', {role:'status'});
    function update() {
      action.replaceChildren();
      if (installed) {
        status.textContent = t('Sancak eklendi.', 'Sancak has been installed.');
      } else if (invite) {
        status.textContent = '';
        action.append(el('button.sk-btn.primary', { onclick: async e => {
          if (!invite) return;
          const native = invite;
          invite = null;
          e.currentTarget.disabled = true;
          try {
            await native.prompt();
            const result = await native.userChoice;
            if (result?.outcome === 'accepted') { p.close(); return; }
          } catch { /* Manual instructions remain available. */ }
          update();
        } }, t('Uygulamayı yükle','Install app')));
      } else status.textContent = instructions();
    }
    p.body.append(el('div.sk-archive__lead', {}, el('img', {src:'./icons/seal-192.png',alt:''}),
      el('div', {}, el('h3', {}, t('Tek dokunuşla sefere dön','Return with one tap')),
        el('p', {}, t('Kurulum isteğe bağlıdır. Oyunu açmak için internet gerekir.', 'Installation is optional. Opening the game requires an internet connection.')))),
      el('div.sk-archive__card', {}, el('h3', {}, t('Önce seferini koru','Keep your campaign safe')),
        el('p', {}, t('Özellikle Safari’de uygulama ayrı bir kayıt alanı kullanabilir. Mevcut seferini indir. Uygulama boş açılırsa Yedekler’den dosyanı içe aktar.',
          'Especially in Safari, the app may use separate storage. Download your campaign first. If the app opens without it, import your file under Backups.')),
        backup ? el('button.sk-btn.green', { onclick: () => { p.close(); backup(); } }, t('Yedeklere git','Open backups')) : null),
      status, action);
    changes.addEventListener('change',update);
    update();
  } }, t('Sancak’ı ekle', 'Add Sancak'));
}
