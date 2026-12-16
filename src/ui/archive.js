import { offlineStatus } from './offline.js';
import { el, panel, toast } from './ui.js';
import { LANG, locale } from '../i18n/index.js';
import { serialize, campaignSnapshot, listCampaigns } from '../sim/save.js';
import { packageCampaign, previewCampaign } from '../sim/archive.js';

const t = (tr,en) => LANG === 'en' ? en : tr;
const day = d => d === 0 ? t('Sefer başlangıcı','Campaign start') : t(d + '. gün','Day ' + d);
const note = text => el('p', {text});
function problem(e) {
  switch (e.message) {
    case 'version': return t('Bu yedek sürümü desteklenmiyor.', 'Unsupported backup version.');
    case 'damage': return t('Dosya eksik veya değişmiş. Başka bir nüsha seç.', 'The file is incomplete or changed. Try another copy.');
    case 'size': return t('Yedek sınırı 32 MiB.', 'The backup limit is 32 MiB.');
    case 'https': return t('Yedeği doğrulamak için oyunu HTTPS üzerinden aç.', 'Open the game over HTTPS to verify backups.');
    case 'quota': return t('Kayıt için yer açılamadı. Yedek dosyanı sakla.', 'Storage unavailable. Keep your backup file.');
    default: return t('Geçerli bir Sancak yedeği okunamadı.', 'Could not read a valid Sancak backup.');
  }
}

function protection() {
  const slot = el('div.sk-archive__actions', {role:'status'});
  const api = navigator.storage;
  if (api?.persisted && api.persist) {
    const result = ok => slot.replaceChildren(note(ok
      ? t('Tarayıcı kalıcı depolamaya izin verdi. Site verilerini silersen kayıtların yine silinir.',
        'Persistent storage granted. Clearing site data still removes your campaigns.')
      : t('Kalıcı depolama izni alınamadı. Dosya yedeğini sakla.', 'Persistent storage unavailable. Keep a file backup.')));
    api.persisted().then(ok => {
      if (ok) return result(true);
      slot.append(el('button.sk-archive__link', { onclick: async e => {
        e.currentTarget.disabled = true;
        try { result(await api.persist()); } catch { result(false); }
      } }, t('Kalıcı depolama izni iste','Request persistent storage')));
    }).catch(() => {});
  }
  return slot;
}

// During play export the live state even when the device cannot write another
// local checkpoint. Imports are deliberately confined to the title screen.
export function openArchive({ game, campaigns, onImport }) {
  let closed = false, url, generation = 0;
  function release() {
    if (!url) return;
    const old = url;
    url = null;
    setTimeout(() => URL.revokeObjectURL(old), 30000);
  }
  const p = panel(t('Hazine-i Evrak','Campaign archive'), {
    cls:'sk-archive', onClose() { closed = true; release(); }
  });
  const lead = el('div.sk-archive__lead', {}, el('img', {src:'./icons/seal-192.png',alt:''}),
    el('div', {}, el('h3', {}, t('Sefer yedekleri','Campaign backups')),
      note(t('Kayıtlar bu tarayıcıda kalır. Uzun bir aradan, cihaz değişiminden veya kurulumdan önce bir nüsha indir.',
        'Saves stay in this browser. Download a copy before a long break, a device change or installation.'))));
  p.body.append(lead, offlineStatus());
  if (game || campaigns.length) {
    const output = el('div.sk-archive__actions', {role:'status'});
    const select = game ? null : el('select.sk-select', { 'aria-label':t('Sefer','Campaign'), onchange:prepare },
      campaigns.map(c => el('option', {value:c.id, text:[c.name, c.copy ? '#' + c.copy : '', c.clan, day(c.day),
        new Date(c.at).toLocaleString(locale(),{dateStyle:'short',timeStyle:'short'})].filter(Boolean).join(' · ')})));
    const box = el('div.sk-archive__card', {}, el('h3', {}, t('Yedek indir','Download backup')),
      select || note(game.heroes[game.player.heroId].name + ' · ' + day(game.day)), output);
    p.body.append(box);
    async function prepare() {
      const token = ++generation;
      release();
      if (game?._sailing) {
        output.textContent = t('Yolculuk bitince yeniden aç.', 'Reopen after arrival.');
        return;
      }
      output.textContent = t('Nüsha hazırlanıyor…','Preparing copy…');
      try {
        const raw = game ? serialize(game) : (await campaignSnapshot(select.value))?.data;
        if (closed || token !== generation) return;
        const { blob, filename } = await packageCampaign(raw);
        if (closed || token !== generation) return;
        url = URL.createObjectURL(blob);
        const info = note((blob.size/1048576).toLocaleString(locale(),{maximumFractionDigits:2}) + ' MiB');
        const link = el('a.sk-btn.green', { href:url, download:filename, onclick: () => {
          // A click is only a reminder signal. We cannot verify OS download completion.
          try { localStorage.setItem('sancak.backupHint', String(Date.now())); } catch {}
          info.textContent = t('Dosyanın kaydedildiğini kontrol et.','Check that the file was saved.');
        } }, t('.sancak indir','Download .sancak'));
        output.replaceChildren(link, info);
      } catch (e) { if (!closed && token === generation) output.textContent = problem(e); }
    }
    prepare();
  }

  if (game) {
    p.body.append(note(t('Dosya içe aktarmak için ana menüden Yedekler’i aç.', 'To import a file, open Backups from the main menu.')));
  } else {
    const preview = el('div', { role:'status' });
    const input = el('input', { type:'file', hidden:true, onchange:inspect });
    const pick = el('button.sk-btn', { onclick: () => input.click() }, t('Dosya seç','Choose file'));
    p.body.append(el('div.sk-archive__card', {}, el('h3', {}, t('Yedeği içe aktar','Import backup')),
      note(t('Kendi .sancak dosyanı seç. Onayladığında ayrı bir sefer açılır. Mevcut kayıtların korunur.',
        'Choose your own .sancak file. Confirm to add a separate campaign. Existing saves stay intact.')), input, pick, preview));
    async function inspect() {
      const file = input.files[0];
      input.value = '';
      if (!file || pick.disabled) return;
      pick.disabled = true;
      preview.textContent = t('Mühür denetleniyor…','Checking seal…');
      try {
        const data = await previewCampaign(file);
        if (closed) return;
        const list = await listCampaigns();
        if (closed) return;
        const matches = list.filter(c => c.id === data.source || c.name === data.name);
        const add = el('button.sk-btn.primary', { onclick: async () => {
          if (add.disabled || closed) return;
          pick.disabled = cancel.disabled = add.disabled = true;
          try {
            const entry = await data.commit();
            p.close();
            await onImport(entry);
            toast(t('Yedek ayrı bir sefer olarak eklendi.', 'Backup added as a separate campaign.'), 'good');
          } catch {
            error.textContent = problem(Error('quota'));
            pick.disabled = cancel.disabled = add.disabled = false;
          }
        } }, t('Yeni sefer olarak ekle','Add as new campaign'));
        const cancel = el('button.sk-btn', {onclick: () => { preview.replaceChildren(); pick.focus(); }}, t('Vazgeç','Cancel'));
        const error = el('p', {role:'alert'});
        preview.replaceChildren(el('div.sk-archive__preview', {},
          el('strong', {text:data.name + ' · ' + data.clan}),
          note(day(data.day) + t(' · Tohum ', ' · Seed ') + data.seed),
          matches.length ? note(t('Eşleşen seferler korunacak. ', 'Matching campaigns will be preserved. ') +
            matches.slice(0,3).map(c => c.name + ' (' + day(c.day) + ')').join(', ')) : null,
          el('div.sk-archive__actions', {}, add, cancel), error));
        cancel.focus();
      } catch (e) { preview.textContent = problem(e); }
      finally { pick.disabled = false; }
    }
  }
  p.body.append(note(t('Site verileri silinebilir. Yedeğini tarayıcının dışında sakla.',
    'Site data can be cleared. Keep your backup outside the browser.')), protection());
}
