import { showMoment } from './ui/household.js';
// Sancak — boot, main loop, map wiring and HUD.
import { installLink } from './ui/install.js';
import { insignia } from './ui/insignia.js';
import { recordDeed } from './sim/annals.js';
import { shore } from './sim/coast.js';
import { t as Tt, tx as TXm } from './i18n/index.js';
import { plagued, setQuarantine } from './sim/plague.js';
import { featureHere } from './world/features.js';
import { EdgePan } from './render/edgePan.js';
import { Game, HOUR_REAL_SEC, SEASON_TR } from './sim/game.js';
import { Sim, partyName } from './sim/sim.js';
import { troopCount, healthyCount, partyPower } from './sim/game.js';
import { createPlayer, playerHero, playerParty, playerClan, playerDaily, partyLimit, moraleBreakdown, wageBreakdown, incomeBreakdown, foodDays, foodDaysText, biomeHere, recomputePower, addRenown, cargoWeight, carryCapacity, TIER_RENOWN, heirsOf, succeed, addTrait } from './sim/player.js';
import { SKILL_INDEX } from './data/skills.js';
import { MapRenderer } from './render/mapRenderer.js';
import { AtlasRenderer, webglAvailable } from './render/atlasRenderer.js';
import { audio } from './audio/audio.js';
import { overloadFactor } from './sim/load.js';
import { foodRows } from './sim/realism.js';
import { GOODS, FOOD_IDS } from './data/goods.js';
import { followNotice } from './ui/navigation.js';
import { el, $, clear, fmt, tip, breakdown, toast, panel, anyPanel, closeAllPanels, choice, canvasCopy, bar, esc, t as T } from './ui/ui.js';
import { LANG, LANGS, setLang, dsep, locale } from './i18n/index.js';
import { rankOf, RANKS, LEAVE_AFTER, canTakeLeave, discharge } from './sim/enlist.js';
import { renderPortrait } from './gfx/portrait.js';
import { renderBanner, renderShield, makeBanner, bannerColors } from './gfx/heraldry.js';
import { REALM_CELL } from './world/worldgen.js';
import { CULTURES } from './data/cultures.js';
import { coalesce, saveGame, loadGame, deleteSave, retireCampaign, SaveConflict, listCampaigns, newCampaignId, resetCraftedItems } from './sim/save.js';
import { DIFFICULTY } from './sim/difficulty.js';
import { openSettlement } from './ui/settlement.js';
import { openEncounter, openPlayerCaptured } from './ui/encounter.js';
import { openQuests, questsDaily, questsOnArrive, offerQuest, questsOnVictory, caravanLost } from './ui/quests.js';
import { companionsJudge } from './ui/livelihood.js';
import { openHunt } from './ui/hunt.js';
import { inspectLandmark } from './ui/explore.js';
import { LANDMARK_CELL, nearbyLandmarks } from './world/landmarks.js';
import { withinReach, LORE } from './sim/explore.js';
import { openHere } from './ui/here.js';
import { openFounding } from './ui/founding.js';
import { SITE_ID, atSite, siteOf, siteProgress } from './sim/founding.js';
import { strainsOf, strainSeen, strainLine } from './sim/strain.js';
import { runCampEvent } from './ui/camp.js';
import { isWayfarer, sortOf, wayfarerLine, COLOR as WAYFARER_COLOR } from './sim/wayfarers.js';
import { clock } from './ui/rest.js';
import { CAMP_HOURS, campState, campEventDue } from './sim/camp.js';
import { RNG, hash } from './core/rng.js';
import { notablePortrait } from './ui/settlement.js';

// Simulation multipliers. The HUD reports multiples of the calm first gear.
const RATES = [.5, 1, 3, 8];
const ctx = { g: null, sim: null, map: null, audio, speed: RATES[0], paused: true, refresh: () => hud.refresh(),
  focusMap: (x, y) => { ctx.map?.follow(null); ctx.map?.focus(x, y); },
  focusParty: id => { const p = ctx.g?.parties[id]; if (p && ctx.map) { ctx.map.focus(p.x, p.y); ctx.map.follow?.(id); } } };
window.__sancak = ctx;
// surface unexpected script errors instead of failing silently
window.__errors = [];
const reportError = (msg) => { window.__errors.push(String(msg).slice(0, 400)); try { toast('Bir aksaklık oldu: ' + String(msg).slice(0, 140), 'war'); } catch (e) { /* */ } };
addEventListener('error', e => reportError(e.message + (e.filename ? ' @' + e.filename.split('/').pop() + ':' + e.lineno : '')));
addEventListener('unhandledrejection', e => reportError(e.reason && (e.reason.stack || e.reason.message) || e.reason));
const lazy = {
  character: () => import('./ui/character.js').then(m => m.openCharacter),
  trade: () => import('./ui/trade.js').then(m => m.openTrade),
  party: () => import('./ui/party.js').then(m => m.openParty),
  inventory: () => import('./ui/inventory.js').then(m => m.openInventory),
  recruit: () => import('./ui/party.js').then(m => m.openRecruit),
  codex: () => import('./ui/encyclopedia.js').then(m => m.openEncyclopedia),
  clan: () => import('./ui/realm.js').then(m => m.openClan),
  kingdom: () => import('./ui/realm.js').then(m => m.openKingdom),
  chronicle: () => import('./ui/realm.js').then(m => m.openChronicle),
  army: () => import('./ui/army.js').then(m => m.openArmy),
};
ctx.openCharacter = async (id) => (await lazy.character())(ctx, id);
ctx.openEncyclopedia = async (ref) => (await lazy.codex())(ctx, ref);
ctx.openTrade = async (s) => (await lazy.trade())(ctx, s);
ctx.openParty = async () => (await lazy.party())(ctx);
ctx.openInventory = async () => (await lazy.inventory())(ctx);
ctx.openRecruit = async (s) => (await lazy.recruit())(ctx, s);
ctx.openClan = async () => (await lazy.clan())(ctx);
ctx.openKingdom = async () => (await lazy.kingdom())(ctx);
ctx.openChronicle = async () => (await lazy.chronicle())(ctx);
ctx.openDefter = async key => (await import('./ui/defter.js')).openDefter(ctx,key);
ctx.openArmy = async () => (await lazy.army())(ctx);
ctx.openQuests = () => openQuests(ctx);
ctx.offerQuest = (giver) => offerQuest(ctx, giver);
ctx.questsOnVictory = (party) => questsOnVictory(ctx, party);
ctx.caravanLost = (how) => caravanLost(ctx, how);
ctx.notablePortrait = (n, size) => notablePortrait(ctx.g, n, size);
ctx.goTo = t => {
  const g = ctx.g, p = playerParty(g);
  if (!p || !t || ctx.inTown || g.player.enlisted || p.prisonerHold || g._sailing) return;
  const destination = g.settlements[t.id] || g.parties[t.id];
  if (!destination || destination === p) return;
  ctx.sim.setDestination(p, destination.x, destination.y, {
    type: g.settlements[t.id] ? 'settlement' : 'party', id:t.id
  });
  if (!p.path?.length) { ctx.map.setPath(null); return; }
  ctx.map.setPath([[p.x,p.y], ...p.path]);
  g.player.waiting = false;
  if (ctx.paused) ctx.setSpeed(ctx.speed);
};

// ---------------------------------------------------------------------------------------------
const app = $('#app');
const canvas = $('#map');
let lastT = performance.now(), frameAcc = 0, settDirty = true, lastRealmCheck = -1;

function heroPortrait(h, size = 96) {
  const c = renderPortrait(h.genes, { age: ctx.g.age(h), female: h.female, culture: h.culture, size, attire: { tier: 3, colors: CULTURES[h.culture]?.colors }, frame: true });
  return canvasCopy(c, size, size);
}
ctx.heroPortrait = heroPortrait;

// ---------------------------------------------------------------------------------------------
// title
async function boot() {
  if (/[?&]dev=1/.test(location.search) && /[?&]quick=1/.test(location.search)) { newGame(true); return; }
  showTitle();
}

const backupText = () => LANG === 'en' ? 'Backups' : 'Yedekler';
const campaignName = c => c.copy ? c.name + ' · #' + c.copy : c.name;

function removeTitle(t) {
  audio.ambience(null);
  t.querySelector('.sk-horizon')?.dispose();
  t.remove();
}

async function showTitle() {
  const [camps, { panorama, seal }] = await Promise.all([listCampaigns(), import('./ui/titleScene.js')]);
  const last = camps[0];
  let remind = !!last;
  try { if (Date.now() - Number(localStorage.getItem('sancak.backupHint')) < 7 * 86400000) remind = false; } catch {}
  const backups = async () => {
    const { openArchive } = await import('./ui/archive.js');
    const campaigns = await listCampaigns();
    if (!t.isConnected || anyPanel()) return;
    openArchive({ campaigns, onImport:async () => {
      if (!t.isConnected) return;
      removeTitle(t);
      await showTitle();
    } });
  };
  const horizon = panorama();
  const t = el('div.sk-title', {},
    horizon,
    el('div.sk-title__inner', {},
      seal(),
      el('h1', {}, 'Sancak'),
      el('p.sk-title__sub', {}, 'Sonu olmayan bir dünyada kılıç, ticaret ve hanedan'),
      el('div.sk-title__menu', {},
        last ? el('button.sk-btn.primary', { onclick: async () => { audio.init(); removeTitle(t); await continueGame(last.id); } }, T('Devam et: {name}', { name: campaignName(last) })) : null,
        el('button.sk-btn' + (last ? '' : '.primary'), { onclick: async () => { audio.init(); const d = await pickDifficulty(); if (d == null) return; removeTitle(t); newGame(false, d); } }, 'Yeni sefer'),
        camps.length ? el('button.sk-btn', { onclick: () => showCampaigns(t) }, camps.length > 1 ? T('Bütün seferler ({n})', { n: camps.length }) : 'Seferler') : null,
        el('button.sk-btn', { onclick: () => showAbout() }, 'Hakkında ve emeği geçenler'),
      ),
      el('div.sk-title__tools', {},
        el('button.sk-backups', { onclick:backups }, backupText()),
        el('button.sk-sound', { onclick: openSound }, el('span', { 'aria-hidden': 'true' }, '♫ '), 'Ses'),
        installLink(last ? backups : null)),
      el('p.sk-title__age', {}, '18 yaş ve üzeri içindir. Savaş, şiddet, esaret, entrika ve yetişkin temaları içerir; bunlar açık sahnelerle değil, anlatı ve sonuçlarla işlenir.'),
      el('p.sk-title__foot', {}, remind
        ? (LANG === 'en' ? 'Before a long break, download a copy under Backups.' : 'Uzun bir mola öncesi Yedekler’den seferini indir.')
        : 'Her dünya bir tohumdan doğar; ufka yürüdükçe yeni krallıklar belirir.'),
      el('div.sk-title__lang', {}, langSelect()),
    ));
  document.body.append(t);
  audio.music('title', 'steppe');
  audio.ambience('cover:' + horizon.dataset.cover, horizon.playhead);
}
// language picker: the choice is kept in the browser and the page reloads in the new language
function langSelect(before = null) {
  return el('select.sk-select', { 'aria-label': 'Dil', onchange: async e => {
    const select = e.currentTarget, value = select.value, previous = LANG;
    select.disabled = true;
    if (before && await before() === false) { select.value = previous; select.disabled = false; return; }
    setLang(value);
    let saved = false;
    try { saved = localStorage.getItem('sancak.lang') === value; } catch { /* site data blocked */ }
    if (!saved) {
      setLang(previous); select.value = previous; select.disabled = false;
      toast(LANG === 'en' ? 'Language could not be saved. Check browser storage.' : 'Dil kaydedilemedi. Tarayıcı depolamasını kontrol et.', 'war');
      return;
    }
    toast('Dil değişti; sayfa yeniden açılıyor.', 'info');
    setTimeout(() => location.reload(), 500);
  } }, Object.entries(LANGS).map(([id, name]) => el('option', { value: id, selected: id === LANG ? true : null }, name)));
}
// the road's weight is chosen once, at the start, and stays with the character
async function pickDifficulty() {
  const v = await choice('Hangi yoldan?', '<p>' + T('Bu seçim sefer boyunca değişmez. Her karakterin tek bir kaydı vardır ve geri dönülmez anlarda kendiliğinden yazılır: kaybedilen savaş kaybedilmiş kalır.') + '</p>'
    + DIFFICULTY.map(d => `<p class="sk-diff"><b>${T(d.name)}.</b> ${T(d.desc)}</p>`).join(''),
    DIFFICULTY.map(d => ({ label: `${T(d.name)}: ${T(d.sub)}`, value: d.id, primary: d.id === 1, tip: d.desc })));
  return v == null ? null : v;
}
async function showCampaigns(titleEl) {
  const p = panel('Seferler', { sub: 'Her karakterin tek bir kaydı, tek bir hikâyesi var' });
  const draw = async () => {
    clear(p.body);
    const camps = await listCampaigns();
    if (!camps.length) { p.body.append(el('p.muted', {}, 'Kayıtlı sefer kalmadı.')); return; }
    for (const c of camps) {
      const d = DIFFICULTY[c.difficulty ?? 1];
      const day = c.day ? Tt('{p1}. gün', { p1: c.day }) : (LANG === 'en' ? 'Campaign start' : 'Sefer başlangıcı');
      const savedAt = c.at ? new Date(c.at).toLocaleString(locale(), { dateStyle:'short', timeStyle:'medium' }) : '';
      const details = [TXm(c.clan || ''), day, d && T(d.name), c.renown && Tt('{p1} ün', { p1: fmt(c.renown) })].filter(Boolean).join(' · ');
      const remove = LANG === 'en' ? 'Delete' : 'Sil';
      p.body.append(el('div.sk-camp', {},
        el('div.sk-camp__who', {}, el('b', {text:campaignName(c)}), el('span.muted', { text:details }), el('small.muted', { text:savedAt })),
        el('div.sk-camp__acts', {},
          el('button.sk-btn.primary.small', { onclick: async () => { audio.init(); p.close(); removeTitle(titleEl); await continueGame(c.id); } }, 'Yükle'),
          el('button.sk-btn.danger.small', { onclick: async () => {
            const ok = await choice('Seferi sil', Tt('<p>{p1} adlı karakterin kaydı kalıcı olarak silinecek. Bu geri alınamaz.</p>', { p1: esc(campaignName(c)) })
              + '<p>' + esc(details) + '<br>' + esc(savedAt) + '</p>', [{ label: remove, danger: true, value: 1 }, { label: 'Vazgeç', value: 0 }]);
            if (!ok) return;
            if (!await deleteSave(c.id, c.at)) { toast('Kayıt silinemedi.', 'war'); return; }
            // Rebuild Continue as well as the list after deleting the latest slot.
            p.close(); removeTitle(titleEl); await showTitle();
          } }, remove))));
    }
  };
  draw();
}
const ABOUT_EN = `
    <p><b>Sancak</b> is a sandbox RPG that runs in the browser, set in an endless, procedurally generated medieval world. Build your company, trade, serve lords, grow your clan and found your own kingdom.</p>
    <p>All graphics, portraits, coats of arms, interiors, music and sound are generated in code inside the game; no ready-made images or audio are used.</p>
    <h3>Credits</h3>
    <ul><li>three.js (MIT licence): 3D map engine</li>
    <li>Cormorant SC and EB Garamond typefaces (SIL Open Font License), via Google Fonts</li>
    <li>Game design, code, art and music: the Sancak team</li></ul>
    <h3>Licence</h3>
    <p><a href="https://cahitkarahan.com/projects/sancak/" target="_blank" rel="noopener noreferrer">Cahit Karahan · Building Sancak</a> · <a href="https://alienlife.cahitkarahan.com/" target="_blank" rel="noopener noreferrer">Another simulation · Alien Life Engine</a></p>
    <p>Sancak by theomgdev, <a href="https://github.com/theomgdev/sancak" target="_blank" rel="noopener">github.com/theomgdev/sancak</a>. Source-available under the Sancak License 1.0 (PolyForm Noncommercial 1.0.0 with the Sancak Additional Terms). Free for non-commercial use with attribution; forks stay open.</p>
    <h3>Shortcuts</h3>
    <p>Space: pause or resume · 1/2/3/4: speed · I: inventory · C: character · P: party · N: encyclopedia · L: clan · K: kingdom · O: army · B: house ledger · J: chronicle · Q: quests · T: wait · F: centre on party · H: scenic view · M: atlas · F5: save · Esc: close or open settings</p>`;
function showAbout() {
  const p = panel('Hakkında');
  p.body.append(el('div.sk-about', { html: LANG === 'en' ? ABOUT_EN : `
    <p><b>Sancak</b>, tarayıcıda çalışan, sonsuz ve yordamsal bir ortaçağ dünyasında geçen bir korumalı alan RPG'sidir. Bölüğünü kur, ticaret yap, lordlara hizmet et, hanedanını büyüt, kendi krallığını kur.</p>
    <p>Bütün grafikler, portreler, armalar, iç mekânlar, müzik ve sesler oyun içinde kodla üretilir; dışarıdan hazır görsel veya ses kullanılmaz.</p>
    <h3>Emeği geçenler</h3>
    <ul><li>three.js (MIT lisansı) — 3D harita motoru</li>
    <li>Cormorant SC ve EB Garamond yazı tipleri (SIL Open Font License) — Google Fonts üzerinden</li>
    <li>Oyun tasarımı, kod, sanat ve müzik: Sancak ekibi</li></ul>
    <h3>Lisans</h3>
    <p><a href="https://cahitkarahan.com/tr/projeler/sancak/" target="_blank" rel="noopener noreferrer">Cahit Karahan · Sancak’ın yapımı</a> · <a href="https://alienlife.cahitkarahan.com/" target="_blank" rel="noopener noreferrer">Bir başka simülasyon · Alien Life Engine</a></p>
    <p>Sancak, theomgdev, <a href="https://github.com/theomgdev/sancak" target="_blank" rel="noopener">github.com/theomgdev/sancak</a>. Sancak Lisansı 1.0 ile kaynağı açık (PolyForm Noncommercial 1.0.0 ve Sancak Ek Koşulları). Ticari olmayan kullanım atıfla serbest; çatallamalar açık kalır.</p>
    <h3>Kısayollar</h3>
    <p>Boşluk: duraklat veya sürdür · 1/2/3/4: hız · I: envanter · C: karakter · P: bölük · N: ansiklopedi · L: hanedan · K: krallık · O: ordu · B: defter · J: vakayiname · Q: görevler · T: bekle · F: bölüğe dön · H: seyir · M: atlas · F5: kaydet · Esc: kapat veya ayarları aç</p>` }));
}

async function newGame(auto = false, difficulty = 1) {
  const { openCreator } = await import('./ui/creator.js');
  const requested = auto ? new URLSearchParams(location.search).get('seed') : null;
  const seed = requested && /^\d{1,9}$/.test(requested) ? Number(requested) : (Math.random() * 1e9) | 0;
  openCreator({
    seed, auto,
    onCancel: showTitle,
    onDone: async (res) => {
      showLoading('Dünya doğuyor…');
      await new Promise(r => setTimeout(r, 30));
      resetCraftedItems();
      const g = new Game(seed);
      // find a realm of the chosen culture near the origin
      let start = null;
      outer: for (let r = 0; r < 6; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        const rs = g.world.realmSeedPoint(i, j);
        if (rs.culture === res.culture) { start = rs; break outer; }
      }
      start ||= g.world.realmSeedPoint(0, 0);
      g.ensureRealmsAround(start.x, start.y);
      const k = g.kingdoms[start.id] || Object.values(g.kingdoms)[0];
      const towns = Object.values(g.settlements).filter(s => s.kind === 'town' && s.realmOrigin === k.id);
      const town = towns[0] || Object.values(g.settlements).find(s => s.kind === 'town');
      const h = createPlayer(g, { ...res, x: town.x + 3, y: town.y + 3 });
      g.player.difficulty = difficulty; g.player.campaignId = newCampaignId();
      recomputePower(g, h);
      if (res.renown) addRenown(g, res.renown);
      g.player.known[town.id] = true;
      recordDeed(g, h.name + ', ' + town.name + ' kapılarında ilk sancağını dikti.', h.name + ' raised a first banner at the gates of ' + town.name + '.', h.id, 'reign');
      g.notify(Tt('{p1}, {p2} kapılarında yolculuğuna başlıyor.', { p1: h.name, p2: town.name }), 'good');
      g.chronicle(Tt('{p1} adında genç bir maceraperest, {p2} yakınlarında ilk sancağını dikti.', { p1: h.name, p2: town.name }));
      startGame(g);
      autosave();
      hideLoading();
      if (!auto) setTimeout(() => intro(town), 400);
    },
  });
}
function intro(town) {
  const g = ctx.g, h = playerHero(g);
  choice('İlk sancak', Tt(`<p>Cebinde {p1} altın, arkanda bir avuç köylü delikanlı var. {p2} surlarının üstünde bayraklar rüzgârda dalgalanıyor.</p>
  <p><em>Haritada</em> bir yere tıklayarak yürü, bir şehre tıklayarak gir. Yolda karşılaştığın birliklere tıklarsan onları kovalarsın. Köylerden ve şehirlerden asker topla, pazarlarda ucuz al pahalı sat, haydutları temizle, lordların dikkatini çek. Zenginleşince atölye satın al, kendi kervanını yola çıkar, demirhanede kendi kılıcını döv.</p>
  <p>Zaman ancak sen hareket ettiğinde ya da beklediğinde akar. Boşluk tuşu zamanı durdurur.</p>`, { p1: fmt(g.player.gold), p2: town.name }), [{ label: Tt('{p1} şehrine gir', { p1: town.name }), primary: true, value: 'enter' }, { label: LANG==='en'?'Field guide':'Yol rehberi', value:'guide' }, { label: 'Önce etrafa bakın', value: 'look' }], { portrait: heroPortrait(h, 120) })
    .then(v => { if (v === 'enter') arrive(town); else if (v === 'guide') openQuests(ctx,true); });
}
async function continueGame(id) {
  showLoading('Kayıt yükleniyor…');
  const g = await loadGame(id);
  hideLoading();
  if (!g) { await showTitle(); toast('Kayıt okunamadı.', 'war'); return; }
  // Settlement overlays are not part of a save. Resume visibly at the gate.
  const party = playerParty(g);
  if (party.inSettlement && !party.prisonerHold && !g.player.enlisted) {
    party.inSettlement = null;
    // Old checkpoints could capture the temporary rest flag at midnight.
    if (!g.player.founding) g.player.waiting = false;
  }
  startGame(g);
  toast(T('Kaldığın yerden devam ediyorsun.'), 'good');
  const camp = g.settlements[party.besieging];
  if (camp?.siege?.byPlayer && camp.siege.by === party.id && playerHero(g)?.alive &&
      !party.prisonerHold && Math.hypot(party.x-camp.x,party.y-camp.y) <= 16) {
    const { beginPlayerSiege } = await import('./ui/siege.js');
    if (ctx.g === g && camp.siege?.by === party.id) {
      await beginPlayerSiege(ctx,camp);
      hud.refresh();
      autosave();
    }
  }
}
function showLoading(text) { hideLoading(); document.body.append(el('div.sk-loading', { id: 'sk-loading' }, el('div.sk-loading__seal'), el('div', {}, text))); }
function hideLoading() { $('#sk-loading')?.remove(); }

// ---------------------------------------------------------------------------------------------
const HAS_GL = webglAvailable();
// Map preferences still work for the session when site storage is blocked.
function readMapOption(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function persistMapOption(key, value) {
  try { localStorage.setItem(key, value); }
  catch { toast(LANG === 'en' ? 'Map setting applied for this session only.' : 'Harita ayarı yalnızca bu oturumda geçerli.', 'info'); }
}
let atlas = !HAS_GL || readMapOption('sancak.mapMode') === 'atlas';
const edgePan = new EdgePan(Number(readMapOption('sancak.edgePan')));
let shadows = readMapOption('sancak.shadows') !== 'off';
function initMap(g) {
  const keep = ctx.map?.getCameraTarget(), follow = ctx.map?.followId;
  edgePan.reset();
  if (ctx.map) { ctx.map.dispose(); ctx.map = null; }
  const m = atlas ? new AtlasRenderer(canvas, g.world, {}) : new MapRenderer(canvas, g.world, { shadows });
  if (keep) { m.focus(keep.x, keep.y, true); m.setZoom(keep.zoom); m.follow(follow); }
  const party = playerParty(g);
  if (party?.path?.length) m.setPath([[party.x, party.y], ...party.path]);
  ctx.map = m;
  m.onClick = (pick, ev) => onMapClick(pick, ev);
  m.onRightClick = (pick, ev) => onMapClick(pick, ev, true);
  m.onHover = (pick, ev) => onMapHover(pick, ev);
  m.onThunder = (delay, peak) => { if (!document.querySelector('.sk-town:not(.closing), .battle-root')) audio.sfx('thunder', { delay, volume: 0.45 + peak * 0.4 }); };
  if (!initMap._rs) { initMap._rs = true; addEventListener('resize', () => ctx.map && ctx.map.resize()); }
  m.resize();
}
// Screens load lazily; warm them up in idle time after the game starts, so the first click on
// Recruit, Trade, the codex or a battle never waits on module downloads.
function preloadScreens() {
  const mods = [() => import('./ui/party.js'), () => import('./ui/inventory.js'), () => import('./ui/trade.js'), () => import('./ui/character.js'), () => import('./ui/army.js'),
    () => import('./ui/encyclopedia.js'), () => import('./ui/realm.js'), () => import('./ui/smithy.js'), () => import('./ui/commerce.js'),
    () => import('./ui/fief.js'), () => import('./ui/talk.js'), () => import('./scenes/battleScene.js')];
  const idle = typeof requestIdleCallback === 'function' ? fn => requestIdleCallback(fn, { timeout: 4000 }) : fn => setTimeout(fn, 300);
  const next = () => { const f = mods.shift(); if (!f) return; f().catch(() => { }).then(() => idle(next)); };
  idle(next);
}
// Slow-frame log: any main-thread task over 400 ms is recorded with the last thing clicked, so a
// "the screen came 3 seconds late" report names the exact action. Read it with __slow in the console.
window.__slow = [];
let lastAction = '';
addEventListener('pointerdown', e => { const t = e.target; lastAction = ((t && (t.closest && t.closest('button,[role=button],a')) || t)?.textContent || t?.className || '').toString().trim().slice(0, 60); }, true);
try {
  new PerformanceObserver(list => { for (const en of list.getEntries()) if (en.duration > 400) { window.__slow.push({ ms: Math.round(en.duration), after: lastAction, at: new Date().toLocaleTimeString() }); if (window.__slow.length > 50) window.__slow.shift(); if (/[?&]dev=1/.test(location.search)) console.warn('[yavaş]', Math.round(en.duration) + ' ms', lastAction); } }).observe({ type: 'longtask', buffered: false });
} catch (e) { /* longtask timing is not available in every browser */ }
function startGame(g) {
  if (!ctx.sim) { lastT = performance.now(); requestAnimationFrame(loop); }
  bannerCache.clear();
  ctx.g = g; ctx.sim = new Sim(g);
  ctx.landmarks = new Map(); ctx.region = null;
  refreshLegends(g);
  const traveller = playerParty(g);
  if (g.player.fleet) g.player.fleet.island=null; // shore leave ends on returning to the map
  if (traveller.target?.type === 'legend') {
    const site = ctx.landmarks.get(traveller.target.id);
    if (site) ctx.sim.setDestination(traveller, site.x, site.y, traveller.target);
    else traveller.target = null;
  }
  if (!traveller.path?.length && !traveller.inSettlement && !traveller.besieging && !traveller.prisonerHold && !g.player.waiting && !g.player.enlisted) {
    // Older checkpoints stored the order but discarded the route.
    const order = traveller.target;
    const dest = order?.type === 'settlement' ? g.settlements[order.id] :
      order?.type === 'party' ? g.parties[order.id] :
      order?.type === 'point' ? {x:traveller.tx, y:traveller.ty} : null;
    if (Number.isFinite(dest?.x) && Number.isFinite(dest.y)) ctx.sim.setDestination(traveller, dest.x, dest.y, order);
    else traveller.target = null;
  }
  preloadScreens();
  initMap(g);
  g.on('notice', n => { if (n.kind !== 'info' || n.ref || n.big) toast(n.text, n.kind, n.ref ? () => openRef(n.ref) : null, n.big ? { big: true } : null); });
  g.on('realm', () => { settDirty = true; });
  g.on('owner', () => { settDirty = true; });
  g.on('hour', () => {
    const p = playerParty(g); if (!p) return;
    const was = g.player.campPitched, st = campState(g, p);
    g.player.campPitched = st === 'pitched';
    if (st === 'pitched' && !was) g.notify('Ordugâh kuruldu: çadırlar dikildi, nöbetçiler yerinde, etrafa kazık çakıldı. Yaralar daha çabuk iyileşir.', 'good');
    if (Math.floor(g.hour) === 21 && campEventDue(g, new RNG(hash(g.day, 21, 5)))) ctx.campPending = true;
  });
  g.on('day', () => { playerDaily(g, ctx.sim); questsDaily(ctx); autosave(); });
  g.on('playerDeath', () => playerDied());
  const p = playerParty(g);
  ctx.map.focus(p.x, p.y, true); ctx.map.setZoom(150); ctx.map.follow(p.id);
  settDirty = true; ctx.paused = true; ctx.speed = RATES[0];
  hud.build();
  if (playerHero(g)?.alive === false) playerDied();
  audio.music('map', playerHero(g).culture);
  audio.ambience('map');
}
// plague in your own town: shut the gates or keep the market open
function plagueAsk() {
  const g = ctx.g;
  if (g._checkedOutbreaks===g.day) return false;
  const s = Object.values(g.settlements).find(t => t.plague?.ask && t.owner === g.player.clan);
  if (!s) { g._checkedOutbreaks=g.day; return false; }
  s.plague.ask = false; ctx.paused = true;
  choice(Tt('{p1}: salgın', { p1: s.name }), Tt('<p>Kâhyanın mektubu titrek bir elle yazılmış: {p1} sokaklarında salgın başladı. Hekimler kapıları kapatmanı istiyor; tüccarlar açık tutmanı.</p><p class="muted">Kapatırsan pazar durur ve refah daha hızlı düşer, ama salgın komşu şehirlere sıçramaz ve daha çabuk söner. Açık tutarsan ticaret sürer, salgın yollara karışabilir.</p>', { p1: s.name }), [
    { label: 'Kapıları kapat', value: 'shut', primary: true },
    { label: 'Pazar açık kalsın', value: 'open' },
  ], { cls: 'sk-enc', locked: true }).then(v => { if (v === 'shut') { setQuarantine(g, s, true); toast(Tt('{p1} kapılarını kapattı.', { p1: s.name }), 'info'); } ctx.paused = false; });
  return true;
}
function openRef(ref) {
  if (ref) return followNotice(ctx, ref);
}

const autosave = coalesce(async () => {
  if (ctx.g?._sailing || ctx.g?._staying) return false;
  try {
    const ok = await saveGame(ctx.g);
    if (ok) hud.flashSave();
    else toast('Kayıt yazılamadı: tarayıcı depolama alanı dolu olabilir.', 'war');
    return !!ok;
  } catch (e) {
    if (e instanceof SaveConflict) {
      setSpeed(0);
      toast(LANG === 'en' ? 'This save changed in another window. Export your progress in Settings → Backups.'
        : 'Kayıt başka pencerede değişti. İlerlemeni Ayarlar → Yedekler’den indir.', 'war');
    } else { console.warn('save failed', e); toast('Kayıt sırasında bir hata oluştu.', 'war'); }
    return false;
  }
});
ctx.save = autosave;
let pendingLedgerSave = 0;
ctx.checkpoint = () => {
  clearTimeout(pendingLedgerSave);
  pendingLedgerSave = setTimeout(() => {
    pendingLedgerSave = 0;
    autosave();
  }, 350);
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden && pendingLedgerSave) {
    clearTimeout(pendingLedgerSave);
    pendingLedgerSave = 0;
    autosave();
  }
});

// ---------------------------------------------------------------------------------------------
// map interaction
function refreshLegends(g) {
  const p = playerParty(g);
  if (!p) return;
  const i = Math.floor(p.x / LANDMARK_CELL), j = Math.floor(p.y / LANDMARK_CELL);
  if (ctx.region?.i === i && ctx.region.j === j) return;
  ctx.region = { i, j };
  ctx.landmarks = nearbyLandmarks(g.world, p.x, p.y, ctx.landmarks);
  settDirty = true;
}

ctx.visitLandmark = site => {
  const g = ctx.g, p = playerParty(g);
  if (!site || !p || g.player.enlisted || p.prisonerHold) return;
  if (withinReach(g, site)) { inspectLandmark(ctx, site); return; }
  ctx.sim.setDestination(p, site.x, site.y, { type: 'legend', id: site.id });
  if (!p.path?.length) { ctx.map.setPath(null); return; }
  g.player.waiting = false;
  ctx.map.setPath([[p.x, p.y], ...p.path]);
  setSpeed(ctx.speed);
};
function onMapClick(pick, ev, right = false) {
  const g = ctx.g; if (!g?.player || anyPanel()) return;
  if (ctx.scenic) { setScenic(false); return; }
  audio.init();
  if (g.player.enlisted) {
    if (!right) { enlistedPanel(); return; }
    if (pick?.type !== 'entity' || pick.id === SITE_ID) return;
  }
  const p = playerParty(g);
  if (!pick) return;
  if (pick.type === 'entity') {
    const legend = ctx.landmarks.get(pick.id);
    if (legend) { if (right) inspectLandmark(ctx, legend); else ctx.visitLandmark(legend); return; }
    if (pick.id === SITE_ID && siteOf(g)) {
      const site = siteOf(g);
      if (Math.hypot(site.x - p.x, site.y - p.y) <= 4) { openFounding(ctx); return; }
      ctx.sim.setDestination(p, site.x, site.y, { type: 'point' });
      if (!p.path?.length) { ctx.map.setPath(null); return; }
      ctx.map.setPath([[p.x, p.y], ...p.path]);
      g.player.waiting = false; if (ctx.paused) setSpeed(ctx.speed);
      audio.sfx('click');
      return;
    }
    const s = g.settlements[pick.id];
    if (s) {
      if (right) { ctx.openEncyclopedia({ type: 'settlement', id: s.id }); return; }
      if (s.hidden && !g.player.known[s.id]) return;
      ctx.sim.setDestination(p, s.x, s.y, { type: 'settlement', id: s.id });
      if (!p.path?.length) { ctx.map.setPath(null); return; }
      ctx.map.setPath([[p.x, p.y], ...p.path]);
      g.player.waiting = false; if (ctx.paused) setSpeed(ctx.speed);
      audio.sfx('click');
      return;
    }
    const q = g.parties[pick.id];
    if (q && q !== p) {
      if (right) { if (q.leader) ctx.openEncyclopedia({ type: 'hero', id: q.leader }); return; }
      if (Math.hypot(q.x - p.x, q.y - p.y) < 2.2) { encounter(q.id, false); return; }
      ctx.sim.setDestination(p, q.x, q.y, {type:'party', id:q.id});
      if (!p.path?.length) { ctx.map.setPath(null); return; }
      g.player.waiting = false; if (ctx.paused) setSpeed(ctx.speed);
      audio.sfx('click');
      return;
    }
  }
  if (pick.type === 'ground') {
    if (!g.world.passable(pick.x, pick.y)) { toast('Oraya yürünemez.', 'info'); return; }
    ctx.sim.setDestination(p, pick.x, pick.y, { type: 'point' });
    if (!p.path?.length) { ctx.map.setPath(null); return; }
    ctx.map.setPath([[p.x, p.y], ...p.path]);
    g.player.waiting = false; if (ctx.paused) setSpeed(ctx.speed);
    audio.sfx('click');
  }
}
const hoverTip = el('div.sk-tip.sk-maptip');
document.body.append(hoverTip);
let lastPtr = { clientX: 0, clientY: 0 };
addEventListener('pointermove', e => {
  lastPtr = e;
  if (ctx.map && e.target === ctx.map.canvas && e.pointerType === 'mouse' && !e.buttons)
    edgePan.point(e.clientX,e.clientY,innerWidth,innerHeight);
  else edgePan.reset();
}, { passive: true });
for (const event of ['pointerdown','wheel','blur','keydown','resize'])
  addEventListener(event, () => edgePan.reset(), {passive:true,capture:true});
document.addEventListener('pointerleave', () => edgePan.reset());
function onMapHover(pick, ev) {
  ev = ev || lastPtr;
  const g = ctx.g;
  if (ctx.scenic || !g?.player || !pick || pick.type !== 'entity' || anyPanel()) { hoverTip.classList.remove('on'); return; }
  const s = g.settlements[pick.id], q = g.parties[pick.id], site = pick.id === SITE_ID ? siteOf(g) : null;
  clear(hoverTip);
  const legend = ctx.landmarks.get(pick.id);
  if (legend) hoverTip.append(el('h4', {}, legend.name), el('div.muted', {}, LORE[legend.kind].name), el('div', {}, legend.story));
  else if (site) hoverTip.append(el('h4', {}, site.name), el('div.muted', {}, Tt('Kurulmakta olan köy · %{p1}', { p1: Math.round(siteProgress(site) * 100) })), el('div', {}, Tt('{p1} kişi işin başında. Sen kamp kurup başında durdukça duvarlar yükselir.', { p1: site.people })));
  else if (s) hoverTip.append(settlementTip(s));
  else if (q) hoverTip.append(partyTip(q));
  else { hoverTip.classList.remove('on'); return; }
  hoverTip.classList.add('on');
  const x = Math.max(6, Math.min(ev.clientX + 18, innerWidth - hoverTip.offsetWidth - 10)), y = Math.max(6, Math.min(ev.clientY + 16, innerHeight - hoverTip.offsetHeight - 10));
  hoverTip.style.transform = `translate(${x}px,${y}px)`;
}
const KIND_TR = { town: 'Şehir', castle: 'Kale', village: 'Köy', hideout: 'Haydut sığınağı' };
function settlementTip(s) {
  const g = ctx.g, k = g.kingdomOfSettlement(s), c = g.clans[s.owner];
  const rows = [el('h4', {}, s.name), el('div.muted', {}, `${Tt(KIND_TR[s.kind])}${k ? ' · ' + TXm(k.name) : ''}`)];
  if (c) rows.push(el('div', {}, Tt('Sahibi: {p1}', { p1: TXm(c.name) })));
  const garr = () => fmt(s.garrison.reduce((a, t) => a + t.count, 0));
  if (s.kind === 'town') rows.push(el('div', {}, Tt('Refah {p1} · Garnizon {p2} · Milis {p3}', { p1: fmt(s.prosperity), p2: garr(), p3: fmt(s.militia) })));
  if (s.kind === 'castle') rows.push(el('div', {}, Tt('Garnizon {p1} · Sur {p2}. derece', { p1: garr(), p2: s.wallLevel })));
  if (s.kind === 'village') rows.push(el('div', {}, Tt('{p1} hane · {p2}', { p1: fmt(s.hearth), p2: (s.produces || []).map(p => TXm(GOODS[p.good]?.name || p.good)).join(', ') })));
  if (s.siege) rows.push(el('div.neg', {}, 'Kuşatma altında!'));
  if (plagued(s)) rows.push(el('div.neg', {}, s.plague.quarantine ? 'Salgın var · kapılar kapalı' : 'Salgın var'));
  if (g.day < s.raidedUntil) rows.push(el('div.neg', {}, 'Yağmalanmış'));
  const pk = g.playerKingdomId(); if (k && pk && g.atWar(pk, k.id)) rows.push(el('div.neg', {}, 'Düşman toprağı'));
  const mem = g.player.priceMemory[s.id]; if (mem) rows.push(el('div.muted', {}, Tt('Fiyatlar {p1} gün önce görüldü', { p1: g.day - mem.day })));
  const pp = playerParty(g);
  if (pp && !pp.inSettlement) { const d = Math.hypot(s.x - pp.x, s.y - pp.y) * 1.2, v = ctx.sim.partySpeed(pp) * 0.85; const hrs = d / Math.max(0.5, v); rows.push(el('div', {}, `Yol: ≈ ${hrs < 1 ? 'bir saatten az' : hrs < 30 ? Math.round(hrs) + ' saat' : dsep((hrs / 24).toFixed(1)) + ' gün'}`)); }
  rows.push(el('div.muted', { style: { fontSize: '.8rem', marginTop: '.3rem' } }, 'Tıkla: git · Sağ tık: ansiklopedi'));
  return el('div', {}, rows);
}
function partyTip(q) {
  const g = ctx.g, h = q.leader ? g.heroes[q.leader] : null, k = g.kingdoms[g.partyKingdomId(q)];
  const pp = playerParty(g);
  const ratio = partyPower(q, g) / Math.max(1, partyPower(pp, g));
  const threat = ratio > 1.6 ? ['Ezici', 'neg'] : ratio > 1.05 ? ['Güçlü', 'neg'] : ratio > 0.6 ? ['Denk', ''] : ['Zayıf', 'pos'];
  const rows = [el('h4', {}, partyName(g, q)), el('div.muted', {}, k ? k.name : q.kind === 'bandit' ? 'Kanun kaçakları' : '')];
  if (q.kind === 'wolves') rows.push(el('div', {}, Tt('{p1} kurt; açlar', { p1: q.pack || 5 })));
  else { rows.push(el('div', {}, Tt('{p1} sağlam / {p2} kişi', { p1: fmt(healthyCount(q)), p2: fmt(troopCount(q)) })));
  if (!isWayfarer(q)) rows.push(el('div', {}, 'Güç: ', el('b', { class: threat[1] }, threat[0]))); }
  const vq = ctx.sim.partySpeed(q), vp = ctx.sim.partySpeed(pp);
  const cmp = vq > vp * 1.04 ? (g.hostile(pp, q) ? ['Senden hızlı: kaçamazsın', 'neg'] : ['Senden hızlı', '']) : vq < vp * 0.96 ? (g.hostile(pp, q) ? ['Senden yavaş: yetişebilirsin, kaçabilirsin', 'pos'] : ['Senden yavaş', '']) : ['Seninle aynı hızda', ''];
  rows.push(el('div', {}, (Tt('Hız {p1} ·', { p1: dsep(vq.toFixed(1)) }) + ' '), el('span', { class: cmp[1] }, cmp[0])));
  if (g.hostile(pp, q)) rows.push(el('div.neg', {}, 'Düşman'));
  const mode = { patrol: 'Devriye geziyor', chase: 'Birini kovalıyor', flee: 'Kaçıyor', raid: 'Yağmaya gidiyor', siege: 'Kuşatmaya gidiyor', muster: LANG === 'en' ? 'Waiting for reinforcements' : 'Takviye bekliyor', trade: 'Ticaret yolunda', deliver: 'Pazara mal götürüyor', return: 'Köyüne dönüyor', roam: 'Av arıyor', replenish: 'İkmale gidiyor', army: 'Orduya katıldı', resting: 'Dinleniyor', refugee: Tt('Yurdundan göçüyor{p1}', { p1: g.settlements[q.dest] ? ': ' + g.settlements[q.dest].name + ' yolunda' : '' }) }[q.mode];
  if (isWayfarer(q)) rows.push(el('div.muted', {}, wayfarerLine(g, q)));
  else if (mode && !q.besieging) rows.push(el('div.muted', {}, mode));
  if (q.besieging) rows.push(el('div.neg', {}, Tt('{p1} kuşatmasında', { p1: g.settlements[q.besieging]?.name })));
  if (q.kind === 'lord' && strainSeen(g, q, pp, ctx.sim.sight(pp))) { const st = strainsOf(g, q, ctx.sim.partyLimit(q)); if (st.length) rows.push(el('div.pos', {}, Tt('İzcilerin: {p1}', { p1: strainLine(st).toLocaleLowerCase('tr') }))); }
  return el('div', {}, rows);
}

// ---------------------------------------------------------------------------------------------
// encounters & arrival
function encounter(partyId, forced) {
  ctx.paused = true; hud.refresh();
  // what happens on the road happens: the slot is written before and after, so a reload cannot undo it
  autosave();
  openEncounter(ctx, partyId, forced).then(() => {
    const p=playerParty(ctx.g);
    ctx.map.setPath(p?.path?.length ? [[p.x,p.y],...p.path] : null);
    if (ctx.g.player.enlisted) { centerOnParty(); setSpeed(ctx.speed); }
    else hud.refresh();
    autosave();
  });
}
function arrive(s) {
  const g = ctx.g, p = playerParty(g);
  ctx.paused = true;
  p.path = null; p.target = null; ctx.map.setPath(null);
  g.player.known[s.id] = true;
  if (s.kind === 'hideout' && s.cleared) { toast('Sığınak boş; yalnızca küllenmiş ocaklar kalmış.'); return; }
  questsOnArrive(ctx, s).catch(e => console.error(e)).then(() => openSettlement(ctx, s)).then(() => { hud.refresh(); autosave(); }).catch(e => reportError(e && e.stack || e));
}
ctx.arrive = arrive;
function playerDied() {
  const g = ctx.g, dead = playerHero(g), c = playerClan(g);
  const heirs = heirsOf(g, dead);
  const yrs = Math.floor(g.age(dead));
  const st = g.player.stats || {};
  ctx.paused = true; hud.refresh();
  if (!heirs.length) {
    choice('Son', Tt('<p>{p1} {p2} yaşında hayatını kaybetti. {p3} sancağını devralacak kimse kalmadı; hanedanın hikâyesi burada bitiyor.</p><p class="muted">{p4} gün · {p5} zafer · {p6} ün</p>', { p1: esc(dead.name), p2: yrs, p3: esc(TXm(c.name)), p4: st.days || 0, p5: st.won || 0, p6: fmt(c.renown) }), [{ label: 'Yeni sefer', primary: true }], { portrait: heroPortrait(dead, 140), locked: true }).then(async () => { await retireCampaign(g); location.reload(); });
    return;
  }
  const P = panel(Tt('{p1} öldü', { p1: dead.name }), { wide: true, cls: 'sk-heir', locked: true });
  const skillsOf = h => Object.entries(h.skills || {}).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => el('span.sk-heir__sk', {}, `${SKILL_INDEX[k]?.name || k} ${Math.round(v)}`));
  P.body.append(
    el('div.sk-heir__dead', {}, el('div.sk-heir__pt', {}, heroPortrait(dead, 120)),
      el('div', {}, el('p.sk-heir__epi', {}, Tt('{p1}, {p2} reisi, {p3} yaşında toprağa verildi.', { p1: dead.name, p2: TXm(c.name), p3: yrs })),
        el('p.muted', {}, Tt('{p1} gün süren bir yol · {p2} savaş, {p3} zafer · {p4} ün · {p5} toprak', { p1: st.days || 0, p2: st.battles || 0, p3: st.won || 0, p4: fmt(c.renown), p5: c.fiefs?.length || 0 })),
        el('p', {}, 'Ama bir hanedan tek bir canla ölmez. Sancağı kim devralacak?'))),
    el('div.sk-heir__list', {}, ...heirs.map(({ h, word, age }) => el('button.sk-heir__card', { onclick: () => {
      if (!succeed(g, ctx.sim, h)) return;
      P.close(); recomputePower(g, h); ctx.map && ctx.map.follow && ctx.map.follow(g.player.partyId);
      toast(Tt('{p1} artık {p2} reisi.', { p1: h.name, p2: TXm(c.name) }), 'family', null, { big: true }); hud.refresh(); autosave();
    } }, heroPortrait(h, 96), el('b', {}, h.name), h.id === g.player.successor ? el('strong.gold', {}, 'Veliaht') : null, el('span', {}, Tt('{p1} · {p2} yaşında', { p1: word, p2: age })), el('div.sk-heir__sks', {}, ...skillsOf(h))))));
}

// ---------------------------------------------------------------------------------------------
// loop
function setSpeed(s) { if (s) ctx.speed = s; ctx.paused = s === 0; hud.refresh(); audio.setTimeScale && audio.setTimeScale(s || 1); }
ctx.setSpeed = setSpeed;
ctx.handleInterrupt = handleInterrupt;
const WEATHER_TR = { clear: 'açık', cloudy: 'bulutlu', rain: 'yağmurlu', storm: 'fırtınalı', snow: 'karlı', fog: 'sisli' };
function weatherNow(g) { const p = playerParty(g) || { x: 0, y: 0 }; return g.weatherAt(p.x, p.y); }
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (t - lastT) / 1000); lastT = t;
  const g = ctx.g;
  if (g && g.player && ctx.sim) {
    const p = playerParty(g);
    if (Array.isArray(g.player.familyMoments) && g.player.familyMoments.length &&
        !document.querySelector('.battle-root,.tourney-root,.sk-creator,.sk-title,.sk-choice,.sk-household,.sk-rest') &&
        (!anyPanel() || g.player.familyMoments[0]?.kind === 'wedding')) showMoment(ctx);
    const blocked = anyPanel() || document.querySelector('.battle-root, .tourney-root, .sk-creator, .sk-title, .sk-town');
    if (!ctx.paused && !blocked && p) {
      const moving = p.path?.length || g.player.waiting || g.player.enlisted;
      if (moving) {
        const until = g.player.waiting && g.player.waitUntil;
        const limit = until ? Math.max(0,until - (g.day*24 + g.hour)) : Infinity;
        const hours = Math.min(limit,dt / HOUR_REAL_SEC * ctx.speed);
        const intr = ctx.sim.advance(hours);
        if (until && g.day*24 + g.hour >= until-1e-9) { g.player.waiting = false; g.player.waitUntil = 0; ctx.paused = true; }
        if (intr) handleInterrupt(intr);
        else if (plagueAsk()) { /* the gates of your own sick town wait on you */ }
        else if (ctx.campPending) { ctx.campPending = false; ctx.paused = true; runCampEvent(ctx).finally(() => { ctx.paused = false; }); }
        else {
          // reached a chased party?
          if (p.target?.type === 'party') { const q = g.parties[p.target.id]; if (q && Math.hypot(q.x - p.x, q.y - p.y) < 1.8) { p.path = null; const id = q.id; p.target = null; encounter(id, false); } else if (!q) { p.target = null; p.path = null; } }
          if (!p.path?.length && !g.player.waiting && !g.player.enlisted && (!p.target || p.target.type === 'point')) { p.target = null; ctx.paused = true; ctx.map.setPath(null); }
        }
        if (p.path && p.path.length) ctx.map.setPath([[p.x, p.y], ...p.path]); else if (!p.target) ctx.map.setPath(null);
      }
    }
    // realms around the player
    if (p && g.day !== lastRealmCheck) { lastRealmCheck = g.day; if (g.ensureRealmsAround(p.x, p.y)) settDirty = true; }
  }
  // the town and battle screens cover the whole map: skip drawing it so they get the GPU to themselves
  const uiBlocking = anyPanel() || !!document.querySelector('.battle-root, .tourney-root, .sk-creator, .sk-title, .sk-town');
  if (ctx.map) {
    if (uiBlocking || ctx.scenic || document.hidden) {
      edgePan.reset();
      hoverTip.classList.remove('on');
      ctx.map.keys?.clear();
    } else edgePan.update(ctx.map,dt);
  }
  if (ctx.map?.rig) {
    ctx.map.rig.enabled = !uiBlocking;
    if (uiBlocking && ctx.map.rig.keys?.size) ctx.map.rig.keys.clear();
  }
  const hideLabels = ctx.scenic || !!document.querySelector('.sk-title, .sk-creator, .sk-town, .battle-root, .tourney-root');
  if (ctx.map?.labels?.el) ctx.map.labels.el.style.display = hideLabels ? 'none' : '';
  const covered = document.hidden || !!document.querySelector('.sk-town:not(.closing), .battle-root, .tourney-root, .sk-creator');
  if (ctx.inTown) {
    ctx.inTown.syncClock();
    loop._amb = null;
  }
  if (ctx.map && !covered) {
    const panelOpen = anyPanel();
    const minStep = panelOpen ? 0.1 : 0;
    loop._drawAcc = (loop._drawAcc || 0) + dt;
    if (loop._drawAcc >= minStep) {
      const renderDt = minStep ? Math.min(0.1, loop._drawAcc) : dt;
      loop._drawAcc = 0;
      if (g) {
        const wn = g.player ? weatherNow(g) : 'clear';
        ctx.map.setTime(g.hour, g.season, wn, g.daylight);
        // the map's own sounds follow the sky and the ground under the player
        const ak = wn + '|' + Math.floor(g.hour * 4) + '|' + (g.player ? Math.floor(g.day) : 0);
        if (ak !== loop._amb) { loop._amb = ak; const pq = g.player && playerParty(g); audio.setWeather(wn); audio.setTimeOfDay(g.hour, g.daylight); if (pq) audio.setBiome(g.world.biome(pq.x, pq.y)); }
        syncMap(g);
      }
      ctx.map.update(renderDt);
      ctx.map.render();
    }
  }
  frameAcc += dt;
  if (frameAcc > 0.25) { frameAcc = 0; hud.tick(); }
}
function handleInterrupt(intr) {
  const g = ctx.g;
  ctx.paused = true;
  if (intr.type === 'blocked') { ctx.map.setPath(null); toast('Oraya giden bir yol bulunamadı.', 'war'); }
  else if (intr.type === 'arrive') { const s = g.settlements[intr.settlement]; if (s) arrive(s); }
  else if (intr.type === 'legend') {
    ctx.map.setPath(null);
    const site = ctx.landmarks.get(intr.id);
    if (withinReach(g, site)) inspectLandmark(ctx, site);
    else toast('Buraya giden yol kesildi.', 'war');
  }
  else if (intr.type === 'encounter') encounter(intr.party, true);
  else if (intr.type === 'founded') { const s = g.settlements[intr.settlement]; if (s) arrive(s); }
}

const bannerCache = new Map();
function clanBannerCanvas(clanId) {
  const c = ctx.g.clans[clanId]; if (!c || !c.banner) return null;
  let b = bannerCache.get(clanId);
  if (!b) { try { b = canvasCopy(renderBanner(c.banner, 64, 96), 64, 96); } catch (e) { b = null; } bannerCache.set(clanId, b); }
  return b;
}
ctx.clanBannerCanvas = clanBannerCanvas;
let syncAcc = 0;
function syncMap(g) {
  const m = ctx.map;
  const cam = m.getCameraTarget();
  audio.setMapZoom(cam.zoom);
  m.hudBounds = hud.bounds;
  if (g.player) refreshLegends(g);
  if (settDirty) {
    settDirty = false;
    const list = [];
    for (const s of Object.values(g.settlements)) {
      if (s.kind === 'hideout' && (s.cleared || (s.hidden && !g.player?.known[s.id]))) continue;
      const c = g.clans[s.owner];
      list.push({ id: s.id, kind: s.kind, boundTo: s.boundTo, x: s.x, y: s.y, name: s.name, culture: s.culture, size: s.kind === 'town' ? s.prosperity / 5000 : s.kind === 'village' ? s.hearth / 400 : 1,
        harbour:shore(g.world,s), waqf:s.waqf?.kind, saray:!!s.saray, yurt:!!s.yurt,
        ownerColor: c?.color || '#6a5a40', bannerCanvas: c ? clanBannerCanvas(c.id) : null, underSiege: !!s.siege, raided: g.day < s.raidedUntil, hidden: false });
    }
    // the village you are founding: stakes, timber and the first frames, growing as the work goes on
    const site = siteOf(g);
    if (site) { const c = g.clans[g.player.clan]; list.push({ id: SITE_ID, kind: 'village', x: site.x, y: site.y, name: site.name, culture: site.culture, size: 0.15, building: Math.floor(siteProgress(site) * 4) / 4,
      ownerColor: c?.color || '#6a5a40', bannerCanvas: c ? clanBannerCanvas(c.id) : null, underSiege: false, raided: false, hidden: false }); }
    if (g.player) for (const site of ctx.landmarks.values()) if (site) {
      const seen = !!g.player.discoveries?.[site.id];
      list.push({ ...site, name: (seen ? '✓ ' : '') + site.name, ownerColor: seen ? '#847558' : '#d2a64c' });
    }
    m.setSettlements(list);
  }
  // fallen bridges and the ones the player paid to mend
  { const sig = (g.world.bridgeVersion || 0) + ':' + (g.player?.bridges?.length || 0);
    if (m._bridgeSig !== sig && m.setBridges) {
      m._bridgeSig = sig;
      const me = g.player && g.heroes[g.player.heroId], pats = new Map();
      for (const id of g.player?.bridges || []) if (g.settlements[id]?.bridgePatron === g.player.clan && me) pats.set(id, me.name);
      m.setBridges([...(g.world.bridgesOut || [])], pats);
    } }
  // parties (only those near the camera)
  const pp = g.player ? playerParty(g) : null;
  const R = Math.max(260, cam.zoom * 3);
  const sight = pp ? ctx.sim.sight(pp) * 3.2 : Infinity;
  const list = [];
  for (const q of Object.values(g.parties)) {
    if (q.inSettlement) continue;
    if (Math.abs(q.x - cam.x) > R || Math.abs(q.y - cam.y) > R) continue;
    if (pp && q !== pp && q.owner !== 'player' && Math.hypot(q.x - pp.x, q.y - pp.y) > sight) continue;
    const c = g.clans[q.clan]; const k = g.kingdoms[g.partyKingdomId(q)];
    const wf = isWayfarer(q) ? sortOf(q) : null;
    list.push({ id: q.id, hidden: !!q.hidden, kind: q.army ? 'lord' : q.kind === 'refugee' ? 'villager' : wf || q.kind, x: q.x, y: q.y, heading: q.heading, moving: q.moving, size: wf === 'wolves' ? q.pack || 5 : troopCount(q),
      culture: q.culture || c?.culture || k?.culture || (q.kind === 'player' ? playerHero(g).culture : null),
      color: wf ? WAYFARER_COLOR[wf] : q.kind === 'bandit' ? '#4a3a2a' : c?.color || k?.color || '#7a6a50', bannerCanvas: q.clan ? clanBannerCanvas(q.clan) : null,
      label: q.kind === 'player' ? playerHero(g).name : partyName(g, q), hostile: pp ? g.hostile(pp, q) : false });
  }
  m.setParties(list);
  // only refresh settlements when siege/raid/known/count state actually changed (QA-020)
  syncAcc++;
  if (syncAcc % 30 === 0) {
    let sSig = '';
    for (const s of Object.values(g.settlements)) {
      const st = (s.siege ? 1 : 0) | (g.day < s.raidedUntil ? 2 : 0) | (s.cleared ? 4 : 0) | (g.player?.known?.[s.id] ? 8 : 0);
      if (st || s.owner) sSig += s.id + ':' + (s.owner || '') + ':' + st + ';';
    }
    if (sSig !== syncMap._sSig) { syncMap._sSig = sSig; settDirty = true; }
  }
}
ctx.markSettlementsDirty = () => { settDirty = true; };

// ---------------------------------------------------------------------------------------------
// HUD
function marchingParty(g) {
  const lord = g.heroes[g.player.enlisted?.lord];
  return (lord && g.parties[lord.party]) || playerParty(g);
}
const hud = {
  root: null,
  build() {
    const self = this;
    this.root?.remove();
    this._clockRate = this._dialTime = null;
    const g = ctx.g, h = playerHero(g);
    const speedBtn = (s, label, title) => el('button.sk-speed', { dataset: { s }, title, 'aria-label': title,
      onclick: e => {
        // A pointer click returns Space to the map. Keyboard activation keeps its focus.
        if (e.detail) e.currentTarget.blur();
        setSpeed(s);
      } }, label);
    this.root = el('div.sk-hud', {},
      el('div.sk-hud__top', {},
        el('div.sk-hud__clock', {},
          this.dial = el('canvas.sk-dial', { width: 168, height: 168, 'aria-hidden': 'true' }),
          el('div', {}, this.date = el('div.sk-hud__date'), this.timeTxt = el('div.sk-hud__time')),
          el('div.sk-speeds', {}, speedBtn(0, '❚❚', 'Duraklat (Boşluk)'), ...RATES.map((rate,i) => {
            const name=(LANG==='en' ? ['Normal','Brisk','Fast','Very fast'] : ['Normal','Seri','Hızlı','Çok hızlı'])[i];
            return speedBtn(rate, i ? rate/RATES[0]+'×' : '▶', name+' ('+(i+1)+')');
          })),
          this.waitBtn = el('button.sk-btn.small', { onclick: () => toggleWait(), title: 'Olduğun yerde kamp kur. Gece kamp ateşin uzaktan görünür; ormanda daha az.' }, 'Bekle'),
          this.hereBtn = el('button.sk-btn.small.sk-herebtn', { onclick: (e) => openHere(ctx, e.currentTarget), title: 'Olduğun yerde yapılabilecekler: kamp, av, balık ve dahası', 'aria-haspopup': 'menu' }, 'Burada ▾'),
          el('button.sk-btn.small.sk-center', { onclick: () => centerOnParty(), title: 'Haritayı bölüğüne çevir (F)', 'aria-label': 'Bölüğünü ortala' }, insignia('F')),
          el('button.sk-btn.small.sk-center', { onclick: () => setScenic(true), title: 'Seyir görünümü (H)', 'aria-label': 'Seyir görünümü (H)' }, insignia('H')),
        ),
        el('div.sk-hud__stats', {},
          this.sGold = stat('Altın', 'gold'), this.sTroops = stat('Asker', 'troops'), this.sFood = stat('Erzak', 'food'),
          this.sMorale = stat('Moral', 'morale'), this.sSpeed = stat('Hız', 'speed', true), this.sRenown = stat('Ün', 'renown'), this.sInf = stat('Nüfuz', 'influence'),
        ),
      ),
      el('button.sk-hud__me', { onclick: () => ctx.openCharacter(), title: 'Karakter (C)' },
        this.portrait = el('div.sk-hud__portrait'),
        el('div', {}, this.meName = el('div.sk-hud__name'), this.meSub = el('div.sk-hud__sub'), this.hpBar = el('div.sk-hud__hp'))),
      el('nav.sk-hud__menu', {},
        menuBtn('I', 'Envanter', () => ctx.openInventory(), 'inv'), menuBtn('C', 'Karakter', () => ctx.openCharacter()), menuBtn('P', 'Bölük', () => ctx.openParty()),
        menuBtn('Q', 'Görevler', () => ctx.openQuests()), menuBtn('L', 'Hanedan', () => ctx.openClan()),
        menuBtn('K', 'Krallık', () => ctx.openKingdom()), menuBtn('O', 'Ordu', () => ctx.openArmy()), menuBtn('N', 'Ansiklopedi', () => ctx.openEncyclopedia()),
        menuBtn('B', 'Defter', () => ctx.openDefter(), 'book'), menuBtn('Esc', 'Ayarlar', () => openSettings())),
      el('button.sk-scenic-return', { onclick: () => setScenic(false) }, 'Haritaya dönmek için dokun veya Esc tuşuna bas'),
      this.saveMark = el('div.sk-hud__save', { role: 'status' }, 'Kaydedildi'),
      this.region = el('div.sk-hud__region'),
    );
    function stat(label, key, tagged = false) {
      const v = el('b'); const t = tagged ? el('em.sk-stat__tag') : null;
      const e = el('div.sk-stat.' + key, {}, el('i.sk-ico.' + key), el('div', {}, el('span', {}, label, t), v));
      e._v = v; if (t) self.sSpeedTag = t; return e;
    }
    function menuBtn(key, label, fn, cls = '') { return el('button.sk-menu' + (cls ? '.' + cls : ''), { onclick: fn, title: `${TXm(label)} (${key})` }, insignia(key), el('span.sk-key', {}, key), el('span.sk-menu__text', {}, label)); }
    document.body.append(this.root);
    if (typeof ResizeObserver !== 'undefined') {
      this.sizeWatcher?.disconnect();
      const top = this.root.querySelector('.sk-hud__top'), nav = this.root.querySelector('.sk-hud__menu');
      this.sizeWatcher = new ResizeObserver(() => {
        this.bounds = { top: top.getBoundingClientRect().bottom, bottom: nav.getBoundingClientRect().top };
      });
      this.sizeWatcher.observe(top); this.sizeWatcher.observe(nav);
    }
    tip(this.sGold, () => { const w = wageBreakdown(g), i = incomeBreakdown(g, ctx.sim); return el('div', {}, breakdown('Günlük gelir', i, i.reduce((a, r) => a + r[1], 0)), el('div', { style: { height: '.5rem' } }), breakdown('Günlük gider', w, w.reduce((a, r) => a + r[1], 0))); });
    tip(this.sTroops, () => { const l = partyLimit(g, ctx.sim); return breakdown('Bölük sınırı', l.rows, l.total); });
    tip(this.sMorale, () => { const m = moraleBreakdown(g, ctx.sim); return breakdown('Moral', m.rows, m.total); });
    tip(this.sFood, () => {
      if (g.player.enlisted) return el('div', {}, LANG==='en' ? 'Your lord feeds the company. Your provisions will last ' + foodDaysText(foodDays(g)) + ' after leave.' : 'Bölüğün iaşesi beyden. Ayrıldığında kendi erzağın ' + foodDaysText(foodDays(g)) + ' yeter.');
      const inv = g.player.inventory.goods; return el('div', {}, el('h4', {}, 'Erzak'), ...Object.entries(inv).filter(([k]) => FOOD_IDS.includes(k)).map(([k, n]) => el('div', {}, `${GOODS[k]?.name || k}: ${n}`)), el('div.muted', {}, 'Çeşitlilik morali yükseltir.'), ...(() => { const p = playerParty(g), rows = foodRows(g, p, biomeHere(g, p)); return rows.length ? [el('div', { style: { marginTop: '.4rem' } }, el('b', {}, 'Bugünkü tüketim')), ...rows.map(([l, f]) => el('div', {}, `${l}: ${f > 1 ? '+' : '−'}%${Math.round(Math.abs(f - 1) * 100)}`))] : []; })()); });
    tip(this.sRenown, () => { const c = playerClan(g); const next = TIER_RENOWN[c.tier + 1]; return el('div', {}, el('h4', {}, Tt('Hanedan katmanı {p1}', { p1: c.tier })), el('div', {}, Tt('Ün: {p1}{p2}', { p1: fmt(c.renown), p2: next ? ' / ' + fmt(next) : '' })), next ? bar(c.renown - TIER_RENOWN[c.tier], next - TIER_RENOWN[c.tier]) : null, el('div.muted', {}, 'Zaferler, turnuvalar ve görevler ün kazandırır.')); });
    tip(this.sSpeed, () => { const r = ctx.sim.speedRows(marchingParty(g), true); return el('div', {}, breakdown('Yol hızı (fersah/saat)', r.rows.map(([l, v]) => [l, Math.round(v * 10) / 10]), Math.round(r.total * 10) / 10), el('div.muted', { style: { fontSize: '.8rem', marginTop: '.3rem' } }, Tt('Hava: {p1}. Ormanda, bataklıkta ve dağda, dik yokuşta ve taşıma sınırını aşınca daha yavaş yürürsün; sık arazide atlar yedekte yürür.', { p1: WEATHER_TR[r.weather] || r.weather }))); });
    tip(this.sInf, 'Nüfuz: krallık içinde söz hakkın. Vasal olunca kazanılır; karar ve tımar taleplerinde harcanır.');
    this.refresh();
  },
  refresh() {
    if (!this.root || !ctx.g?.player) return;
    const g = ctx.g, p = playerParty(g), h = playerHero(g), c = playerClan(g);
    if (!p || !h) return;
    this.sGold._v.textContent = fmt(g.player.gold);
    const lim = partyLimit(g, ctx.sim).total;
    const am = (g.player.army || []).map(id => g.parties[id]).filter(q => q && q.army === p.id);
    const ready=healthyCount(p), hurt=troopCount(p)-ready;
    this.sTroops._v.textContent = ready + (hurt ? '⁺' + hurt : '') + ' / ' + lim;
    if (am.length) this.sTroops._v.append(el('small', {}, T('ordu') + ' ' + fmt(am.reduce((a,q)=>a+healthyCount(q),ready))));
    this.sTroops.classList.toggle('warn', troopCount(p) > lim);
    this.liveStats(g, p);
    this.paceTick(g, p);
    this.sRenown._v.textContent = fmt(c.renown); this.sInf._v.textContent = fmt(c.influence);
    this.meName.textContent = h.name;
    const k = g.kingdoms[c.kingdom];
    this.meSub.textContent = `${TXm(c.name)} · ${k ? T(g.player.mercenaryOf ? 'Paralı asker, ' : 'Vasal, ') + k.short : T('Bağımsız')}`;
    this.meSub.title = this.meSub.textContent;
    this.meName.title = h.name;
    this.hpBar.title = Math.round(h.hp) + ' / 100';
    clear(this.hpBar).append(bar(h.hp, 100, h.hp < 40 ? 'red' : 'green'));
    if (!this.portrait.firstChild || this._pHero !== h || this._pAge !== Math.floor(g.age(h))) { this._pHero = h; this._pAge = Math.floor(g.age(h)); clear(this.portrait).append(heroPortrait(h, 72)); }
    this.tick();
  },
  tick() {
    if (!this.root || !ctx.g?.player) return;
    const g = ctx.g;
    const rate=ctx.paused ? 0 : ctx.speed;
    if (this._clockRate !== rate) {
      this._clockRate=rate;
      for (const b of this.root.querySelectorAll('.sk-speed')) {
        const on=rate===+b.dataset.s;
        b.classList.toggle('on',on); b.setAttribute('aria-pressed',String(on));
      }
    }
    this.waitBtn.classList.toggle('primary', !!g.player.waiting);
    this.date.textContent = g.dateText();
    this.date.title = T(SEASON_TR[g.season])+' · '+g.dayOfSeason+' · '+(LANG==='en'?'Daylight ':'Gündüz ')+clock(g.daylight.rise)+'–'+clock(g.daylight.set);
    this.timeTxt.textContent = `${clock(g.hour)} · ${T(g.isNight ? 'gece' : g.hour < 11 ? 'sabah' : g.hour < Math.min(17, g.daylight.set-1.5) ? 'gündüz' : 'akşam')}`;
    const waiting = g.player.waiting;
    const building = waiting && siteOf(g) && atSite(g);
    const camp = waiting && !g.player.enlisted && !playerParty(g)?.inSettlement;
    const elapsed = Math.max(0,g.day*24+g.hour-(g.player.campSince||0));
    const progress = building ? siteProgress(siteOf(g)) : camp ? Math.min(1,elapsed/CAMP_HOURS) : 0;
    const face = g.day+this.timeTxt.textContent+'|'+Math.round(progress*100);
    if (this._dialTime !== face) {
      this._dialTime = face;
      drawDial(this.dial, g.hour, progress, g.daylight);
    }
    this.waitBtn.setAttribute('aria-pressed', String(!!waiting));
    if (g.player.enlisted) {
      this.waitBtn.textContent = LANG==='en' ? 'Service' : 'Bölük';
      this.waitBtn.title = T(rankOf(g).name)+' · '+(g.heroes[g.player.enlisted.lord]?.name || '')+' (T)';
      this.waitBtn.removeAttribute('aria-pressed');
    } else {
      this.waitBtn.textContent = waiting ? (LANG==='en'?'Stop':'Bitir') + (building ? ' ' + Math.floor(progress*100)+'%' : '') : T('Bekle');
      this.waitBtn.title = !waiting ? TXm('Olduğun yerde kamp kur. Gece kamp ateşin uzaktan görünür; ormanda daha az.')
        : camp && progress === 1 ? (LANG === 'en' ? 'Camp pitched. Stop waiting (T)' : 'Kamp kuruldu. Beklemeyi bitir (T)')
        : (LANG === 'en' ? 'Stop waiting (T)' : 'Beklemeyi bitir (T)');
    }
    this.sGold._v.textContent = fmt(g.player.gold);
    const p = playerParty(g);
    const b = g.world.biome(p.x, p.y);
    const near = g.settlementsNear(p.x, p.y, 90, ['town', 'castle']).sort((a, c) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(c.x - p.x, c.y - p.y))[0];
    const k = near && g.kingdomOfSettlement(near);
    const fh = featureHere(g.world, p.x, p.y);
    const region = fh ? `${fh.name}${near ? ' · ' + T('{name} yöresi', { name: near.name }) : ''}${k ? ' · ' + k.name : ''}` : `${({ plains: 'Ovalar', steppe: 'Bozkır', desert: 'Çöl', oasis: 'Vaha', forest: 'Orman', taiga: 'Tayga', snow: 'Karlı topraklar', marsh: 'Bataklık', hills: 'Tepeler', mountain: 'Dağlar', beach: 'Kıyı', river: 'Nehir kıyısı', sea: 'Deniz' })[b] ? T(({ plains: 'Ovalar', steppe: 'Bozkır', desert: 'Çöl', oasis: 'Vaha', forest: 'Orman', taiga: 'Tayga', snow: 'Karlı topraklar', marsh: 'Bataklık', hills: 'Tepeler', mountain: 'Dağlar', beach: 'Kıyı', river: 'Nehir kıyısı', sea: 'Deniz' })[b]) : ''}${near ? ' · ' + T('{name} yöresi', { name: near.name }) : ''}${k ? ' · ' + k.name : ''}`;
    if (this._fh !== fh) { this._fh = fh; tip(this.region, fh ? () => `${fh.name}. ${fh.legend}` : null); }
    if (this.region.textContent !== region) { this.region.textContent = region; this.region.classList.remove('flash'); void this.region.offsetWidth; this.region.classList.add('flash'); }
    this.liveStats(g, p);
    this.paceTick(g, p);
  },
  // food and morale change by the hour on the march: keep them fresh, written the same way the market writes them
  liveStats(g, p) {
    const fd = foodDays(g), txt = g.player.enlisted ? (LANG==='en' ? 'Supplied' : 'İaşeli') : foodDaysText(fd);
    if (this.sFood._v.textContent !== txt) this.sFood._v.textContent = txt;
    this.sFood.classList.toggle('warn', !g.player.enlisted && fd < 3);
    const m = String(Math.round(p.morale));
    if (this.sMorale._v.textContent !== m) this.sMorale._v.textContent = m;
    this.sMorale.classList.toggle('warn', p.morale < 30);
  },
  // pace: the speed readout shows the real march (terrain and slope included) and, quietly, why it is slow
  paceTick(g, p) {
    if (!ctx.sim || !this.sSpeed) return;
    if (g.player.enlisted) p = marchingParty(g);
    const r = ctx.sim.speedRows(p, true);
    const w = cargoWeight(g), cap = carryCapacity(g), over = !g.player.enlisted && w > cap;
    const climb = p.moving && (p.slope ?? 1) < 0.85;
    this.sSpeed._v.textContent = dsep(r.total.toFixed(1));
    const tag = TXm(over ? 'yük ağır' : climb ? (p.grade > 0 ? '▲ yokuş' : '▼ iniş') : '');
    if (this.sSpeedTag.textContent !== tag) this.sSpeedTag.textContent = tag;
    this.sSpeed.classList.toggle('slow', over || climb);
    // one quiet word when the load first tips over, and a single hint the first time a climb bites
    if (over && !this.wasOver) { const pct = Math.round((1 - overloadFactor(w, cap)) * 100); toast(Tt('Yük taşıma sınırını aştı, bölük %{p1} yavaş yürüyor. Envanterden mal bırakabilir ya da yük atı alabilirsin.', { p1: pct }), 'war'); }
    this.wasOver = over;
    if (climb && p.grade > 0 && !g.player.seenSlopeHint) { g.player.seenSlopeHint = true; toast('Dik yokuşu tırmanırken bölük yavaşlar. Hız göstergesinin üstüne gelince nedenini görürsün.'); }
  },
  flashSave() { if (!this.saveMark) return; this.saveMark.classList.remove('on'); void this.saveMark.offsetWidth; this.saveMark.classList.add('on'); },
};
ctx.hud = hud;
function setScenic(on) {
  ctx.scenic = on;
  document.body.classList.toggle('sk-scenic', on);
  hoverTip.classList.remove('on');
  if (on) { ctx.paused = true; hud.refresh(); }
}
function drawDial(c, hour, progress, {rise,set}) {
  const x = c.getContext('2d'), w = 56, r = w / 2;
  x.setTransform(c.width/w,0,0,c.height/w,0,0);
  x.clearRect(0, 0, w, w);
  x.save(); x.translate(r, r);
  x.beginPath(); x.arc(0, 0, r - 3, 0, Math.PI * 2); x.fillStyle = '#15130f'; x.fill();
  x.strokeStyle = 'rgba(224,189,106,.7)'; x.lineWidth = 1.5; x.stroke();
  // day/night disc
  for (let i=0;i<24;i++) {
    x.rotate(Math.PI/12);
    x.fillStyle = i%6 ? '#aa8649' : '#ffe299';
    x.fillRect(-.55, -24, 1.1, i%6 ? 1.5 : 3);
  }
  // The sun crosses the dial's horizon at local dawn and dusk.
  const turn = hour>=rise && hour<set ? (hour-rise)/(set-rise)-.5 : .5+((hour-set+24)%24)/(24-set+rise);
  const a = turn * Math.PI;
  x.rotate(a);
  const gr = x.createLinearGradient(0, -r, 0, r); gr.addColorStop(0, '#3b5f80'); gr.addColorStop(0.49, '#c9a861'); gr.addColorStop(0.51, '#1a1d2e'); gr.addColorStop(1, '#0b0c16');
  x.beginPath(); x.arc(0, 0, r - 7, 0, Math.PI * 2); x.fillStyle = gr; x.fill();
  x.fillStyle = '#f1d27a'; x.beginPath(); x.arc(0, -(r - 15), 5, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#e8e4d8'; x.beginPath(); x.arc(0, r - 15, 4, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#1a1d2e'; x.beginPath(); x.arc(2, r - 16, 3.4, 0, Math.PI * 2); x.fill();
  x.restore();
  if (progress>0) {
    x.beginPath(); x.lineWidth=2.4; x.lineCap='round';
    x.strokeStyle=progress===1?'#83c9ac':'#ffe392';
    x.arc(r,r,r-2,-Math.PI/2,Math.PI*(progress*2-.5)); x.stroke();
  }
  x.fillStyle = '#e0bd6a'; x.beginPath(); x.moveTo(r, 1); x.lineTo(r - 4, 8); x.lineTo(r + 4, 8); x.fill();
}
function toggleWait() {
  const g = ctx.g; if (!g?.player) return;
  if (g.player.enlisted) return enlistedPanel();
  g.player.waitUntil = 0;
  g.player.waiting = !g.player.waiting;
  g.player.campSince = g.player.waiting ? g.day*24 + g.hour : 0;
  g.player.campPitched = false;
  if (g.player.waiting) { const p = playerParty(g); p.path = null; p.target = null; ctx.map.setPath(null); setSpeed(ctx.speed); }
  else ctx.paused = true;
  hud.refresh();
}
ctx.toggleWait = toggleWait;
function centerOnParty() { const g = ctx.g, p = g?.player && playerParty(g); if (!p || !ctx.map) return; ctx.map.focus(p.x, p.y); ctx.map.follow(p.id); audio.sfx('click'); }
function toggleMapMode() {
  if (!HAS_GL) { toast('Bu tarayıcıda 3B harita açılamıyor; atlas görünümündesin.', 'info'); return; }
  atlas = !atlas;
  persistMapOption('sancak.mapMode', atlas ? 'atlas' : '3d');
  initMap(ctx.g); settDirty = true;
  toast(atlas ? 'Atlas görünümü: mürekkep ve parşömen.' : '3B harita görünümü.', 'info');
}
ctx.toggleMapMode = toggleMapMode;
function openSound() {
  const p = panel('Ses', { cls: 'sk-sound-panel', sub: 'Akşam Göçü' });
  p.body.append(...soundControls());
}

function soundControls() {
  if (!audio.init()) return [el('p.muted', {}, LANG === 'en' ? 'Audio is unavailable in this browser.' : 'Bu tarayıcıda ses başlatılamadı.')];
  const v = audio.getVolume();
  const controls = Object.entries({ master: 'Genel', music: 'Müzik', ambience: 'Ortam', sfx: 'Efektler' }).map(([key, label]) => {
    const value = el('span', { 'aria-hidden': 'true' });
    const slider = el('input.skc-range', { type: 'range', min: 0, max: 100, step: 1,
      value: Math.round(v[key] * 100), 'aria-label': label, dataset: { channel: key } });
    const update = () => {
      value.textContent = LANG === 'en' ? slider.value + '%' : '%' + slider.value;
      slider.setAttribute('aria-valuetext', value.textContent);
    };
    update();
    slider.oninput = () => { update(); audio.setVolume({ [key]: +slider.value / 100 }); };
    if (key === 'sfx') slider.onchange = () => audio.sfx('click');
    return el('label.sk-set.sk-volume', {}, el('span', {}, label), slider, value);
  });
  const muteBtn = el('button.sk-btn.small', { onclick: () => {
    audio.mute(!audio.muted);
    muteBtn.textContent = TXm(audio.muted ? 'Sesi aç' : 'Sesi kapat');
  } }, audio.muted ? 'Sesi aç' : 'Sesi kapat');
  return [...controls, el('div', { style: { marginTop: '6px' } }, muteBtn)];
}

function openSettings() {
  const p = panel('Ayarlar');
  p.body.append(
    el('div.sk-section', {}, 'Ses'),
    ...soundControls(),
    el('div.sk-section', {}, 'Harita'),
    el('label.sk-set', {}, el('span', {}, LANG==='en'?'Edge scrolling':'Kenardan kaydırma'),
      el('select.sk-select.sk-edge-pan', { onchange:e=>{
        edgePan.level=Number(e.target.value); edgePan.reset();
        persistMapOption('sancak.edgePan',e.target.value);
      } }, ...(LANG==='en'?['Off','Gentle','Brisk']:['Kapalı','Yumuşak','Seri']).map((name,i)=>
        el('option',{value:String(i),selected:i===edgePan.level},name)))),
    el('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' } },
      HAS_GL ? el('button.sk-btn', { onclick: () => { toggleMapMode(); p.close(); } }, atlas ? '3B haritaya geç (M)' : 'Atlas görünümüne geç (M)') : null,
      ctx.map?.setShadows ? el('button.sk-btn', { onclick: e => {
        const enabled = !ctx.map.shadows;
        ctx.map.setShadows(enabled);
        shadows = enabled;
        persistMapOption('sancak.shadows', enabled ? 'on' : 'off');
        e.currentTarget.textContent = TXm(enabled ? 'Gölgeleri kapat' : 'Gölgeleri aç');
      } }, ctx.map.shadows ? 'Gölgeleri kapat' : 'Gölgeleri aç') : null,
      HAS_GL ? null : el('span.sk-muted', {}, 'Tarayıcın WebGL sunmadığı için atlas görünümü kullanılıyor.')),
    el('div.sk-section', {}, 'Dil'),
    el('label.sk-set', {}, el('span', {}, 'Dil'), langSelect(() => autosave()), el('span')),
    el('p.muted', { style: { fontSize: '.85rem', margin: '0 0 .4rem' } }, 'Oyunun dili. Çevirisi henüz olmayan yazılar Türkçe kalır.'),
    el('div.sk-section', {}, 'Oyun'),
    el('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
      el('button.sk-btn', { onclick: async () => { if (await autosave()) toast('Oyun kaydedildi.', 'good'); } }, 'Şimdi kaydet'),
      el('button.sk-btn.sk-backups', { onclick: async () => {
        const { openArchive } = await import('./ui/archive.js');
        if (!p.root.inert && p.root.isConnected) openArchive({game:ctx.g});
      } }, backupText()),
      el('button.sk-btn', { onclick: () => showAbout() }, 'Hakkında'),
      el('button.sk-btn', { onclick: async () => { if (await choice('Ana menü', '<p>Sefer kaydedilip ana menüye dönülecek. Başka bir karakterle sürdürebilir ya da yeni bir sefere çıkabilirsin.</p>', [{ label: 'Kaydet ve ana menüye dön', primary: true, value: 1 }, { label: 'Vazgeç', value: 0 }])) { if (await autosave()) location.reload(); } } }, 'Ana menüye dön')),
    el('p.muted', { style: { fontSize: '.85rem', marginTop: '.6rem' } }, T('Yol: {name}. Bu karakterin tek kaydı var; savaşlardan, esaretten ve büyük kararlardan sonra kendiliğinden yazılır.', { name: T(DIFFICULTY[ctx.g.player.difficulty ?? 1].name) })),
  );
}

// keyboard
addEventListener('keydown', e => {
  const g = ctx.g; if (!g?.player) return;
  if (e.altKey || e.metaKey || e.ctrlKey || e.defaultPrevented || e.isComposing) return;
  if (document.querySelector('.battle-root, .tourney-root, .sk-creator')) return;
  if (e.key === 'F5') {
    e.preventDefault();
    if (!e.repeat) autosave().then(ok => { if (ok) toast('Oyun kaydedildi.', 'good'); });
    return;
  }
  if (e.target?.matches?.('input,textarea,select') || e.target?.isContentEditable) return;
  if (e.key === ' ' && e.target?.matches?.('button:focus-visible') && !ctx.scenic) return;
  if (e.repeat) {
    if (e.key === ' ') e.preventDefault();
    return;
  }
  const k = e.key === 'ı' || e.key === 'İ' ? 'i' : e.key.toLowerCase();
  if (ctx.scenic) {
    if (k === 'h' || e.key === 'Escape' || e.key === ' ') { e.preventDefault(); setScenic(false); }
    return;
  }
  if (g._sailing) {e.preventDefault();return;}
  if (document.querySelector('.sk-rest,.sk-household')) return;
  // Tester's shortcut, only with ?dev=1 in the address: F9 grants the nearest town and some gold.
  if (e.key === 'F9' && /[?&]dev=1/.test(location.search)) {
    e.preventDefault();
    const pp = g.parties[g.player.partyId]; let best = null, bd = Infinity;
    for (const s of Object.values(g.settlements)) if (s.kind === 'town' && s.owner !== g.player.clan) { const d = Math.hypot(s.x - pp.x, s.y - pp.y); if (d < bd) { bd = d; best = s; } }
    if (best) { g.setOwner(best, g.clans[g.player.clan]); g.player.gold += 20000; toast(Tt('Sınama: {p1} artık senin.', { p1: best.name }), 'good'); hud.refresh(); }
    return;
  }
  // F7 (dev only): step into the nearest village, to try its screens without the walk
  if (e.key === 'F7' && /[?&]dev=1/.test(location.search)) {
    e.preventDefault();
    const pp = g.parties[g.player.partyId]; let best = null, bd = Infinity;
    for (const s of Object.values(g.settlements)) if (s.kind === 'village') { const d = Math.hypot(s.x - pp.x, s.y - pp.y); if (d < bd) { bd = d; best = s; } }
    if (best) { pp.x = best.x; pp.y = best.y; arrive(best); }
    return;
  }
  // F2 (dev only): meet the nearest bandit party, to try the encounter and battle screens without the chase
  if (e.key === 'F2' && /[?&]dev=1/.test(location.search)) {
    e.preventDefault();
    const pp = g.parties[g.player.partyId]; let best = null, bd = Infinity;
    for (const q of Object.values(g.parties)) if (q.kind === 'bandit') { const d = Math.hypot(q.x - pp.x, q.y - pp.y); if (d < bd) { bd = d; best = q; } }
    if (!best && ctx.sim?.spawnLooters) best = ctx.sim.spawnLooters(pp.x + 1, pp.y + 1);
    if (best) { pp.x = best.x; pp.y = best.y; encounter(best.id, true); }
    return;
  }
  // F8 (dev only): swear to the nearest kingdom and get influence, to try armies.
  if (e.key === 'F8' && /[?&]dev=1/.test(location.search)) {
    e.preventDefault();
    import('./ui/talk.js').then(({ joinKingdom }) => {
      const pp = g.parties[g.player.partyId]; let best = null, bd = Infinity;
      for (const s of Object.values(g.settlements)) { const k = g.kingdoms[g.clans[s.owner]?.kingdom]; if (!k || s.owner === g.player.clan) continue; const d = Math.hypot(s.x - pp.x, s.y - pp.y); if (d < bd) { bd = d; best = k; } }
      if (best) { if (!g.clans[g.player.clan].kingdom) joinKingdom(g, best, false); g.clans[g.player.clan].influence = (g.clans[g.player.clan].influence || 0) + 300; toast(Tt('Sınama: {p1} sancağı altındasın, +300 nüfuz.', { p1: best.name }), 'good'); hud.refresh(); }
    });
    return;
  }
  // I toggles the inventory anywhere outside battle, even over the town screen or another sheet
  if (k === 'i') {
    const top = document.querySelector('.sk-panel.skinv');
    if (top) { top.querySelector('.sk-x')?.click(); return; }
    if (!document.querySelector('.sk-choice')) { e.preventDefault(); ctx.openInventory(); }
    return;
  }
  if (anyPanel() || ctx.inTown) return;
  if (e.key === ' ') { e.preventDefault(); setSpeed(ctx.paused ? ctx.speed : 0); }
  else if (/^[1-4]$/.test(k)) setSpeed(RATES[Number(k)-1]);
  else if (k === 'c') ctx.openCharacter(); else if (k === 'p') ctx.openParty(); else if (k === 'n') ctx.openEncyclopedia();
  else if (k === 'l') ctx.openClan(); else if (k === 'k') ctx.openKingdom(); else if (k === 'o') ctx.openArmy(); else if (k === 'j') ctx.openChronicle();
  else if (k === 'b') ctx.openDefter();
  else if (k === 'q') ctx.openQuests(); else if (k === 't') toggleWait();
  else if (e.key === 'Escape') openSettings();
  else if (k === 'f') centerOnParty();
  else if (k === 'm') toggleMapMode();
  else if (k === 'h' && !e.ctrlKey && !e.metaKey) setScenic(true);
});
addEventListener('pointerdown', () => audio.init(), { once: true });

boot().catch(e => { console.error(e); document.body.append(el('pre.sk-fatal', {}, 'Başlatma hatası: ' + (e && e.stack || e))); });

// while serving under a lord, a click on the map asks how the service goes and offers the way out
async function enlistedPanel() {
  const g = ctx.g, e = g.player.enlisted; if (!e) return;
  const h = g.heroes[e.lord]; const r = rankOf(g); const next = RANKS[e.rank + 1];
  const days = g.day - e.since;
  const v = await choice(Tt('{p1} sancağı altında', { p1: h?.name || 'Beyin' }), Tt('<p>{p1} olarak {p2} gündür bu bölükle yürüyorsun. {p3}</p>\n    <table class="sk-mini"><tr><td>Günlük ücret</td><td>{p4} altın</td></tr><tr><td>Şimdiye dek alınan</td><td>{p5} altın</td></tr>{p6}</table>', { p1: r.name, p2: days, p3: e.battles ? Tt('{p1} savaşta saf tuttun.', { p1: e.battles }) : 'Henüz kılıç çekilmedi.', p4: r.wage, p5: fmt(e.paid), p6: next ? Tt('<tr><td>Sonraki rütbe</td><td>{p1} ({p2}/{p3})</td></tr>', { p1: next.name, p2: e.xp, p3: next.xp }) : '' }), [
    { label: 'Yürüyüşe devam', value: 'stay', primary: true },
    { label: 'İzin iste', value: 'leave', disabled: !canTakeLeave(g), tip: canTakeLeave(g) ? 'Onurlu bir ayrılık: bey seni hatırlar.' : Tt('{p1} gün dolmadan izin verilmez ({p2}/{p3}).', { p1: LEAVE_AFTER, p2: days, p3: LEAVE_AFTER }) },
    { label: 'Gece karanlığında kaç', value: 'desert', danger: true, tip: 'Kaçak sayılırsın: bey sana düşman olur, diyarında adın kara listeye girer.' },
  ]);
  if (v === 'stay') setSpeed(ctx.speed);
  if (v === 'leave' || v === 'desert') {
    setSpeed(0);
    const out = discharge(g, v);
    if (out.renown) addRenown(g, out.renown);
    if (v === 'desert') { addTrait(g, 'honor', -6); await companionsJudge(ctx, 'desert'); }
    toast(v === 'leave' ? Tt('{p1} seni {p2} olarak uğurladı. {p3} gün, {p4} savaş, {p5} altın.', { p1: out.lord, p2: out.rank, p3: out.days, p4: out.battles, p5: fmt(out.paid) }) : 'Gece karanlığında bölükten sıvıştın. Artık arkanı kollasan iyi olur.', v === 'leave' ? 'good' : 'war');
    ctx.refresh(); autosave();
  }
}
