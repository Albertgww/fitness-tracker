'use strict';
/* Fitness tracker · boot, event delegation, clock tick, wake lock, service worker */

// ---------- events ----------
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]'); if (!el || el.disabled) return;
  if (Date.now() - suppressClick < 400 && el.closest('[data-swipe]')) return;
  const f = A[el.dataset.a]; if (!f) return;
  if (el.tagName === 'A') e.preventDefault();
  try { f(el, e); } catch (err) { console.error(err); toast(_t('Something went wrong')); }
});
// iOS: a tap while the page is still scrolling or bouncing back only stops the scroll, and no click follows.
// The tab bar and the rest pill sit outside the scrolling content (#scroll), and also act on the touch itself, so they answer the first tap.
function fastTap(box) {
  let t0 = null;
  const at = t => document.elementFromPoint(t.clientX, t.clientY)?.closest('[data-a]');
  box.addEventListener('touchstart', e => { const t = e.touches[0], el = e.touches.length === 1 && at(t); t0 = el && box.contains(el) ? { x: t.clientX, y: t.clientY, a: el.dataset.a, v: el.dataset.v } : null; }, { passive: true });
  box.addEventListener('touchmove', e => { const t = e.touches[0]; if (t0 && Math.hypot(t.clientX - t0.x, t.clientY - t0.y) > 10) t0 = null; }, { passive: true });
  box.addEventListener('touchcancel', () => { t0 = null; }, { passive: true });
  box.addEventListener('touchend', e => {
    const s = t0; t0 = null; if (!s || e.touches.length) return;
    const el = at(e.changedTouches[0]); // the pill redraws every second, so its button may be a new one with the same action
    if (!el || !box.contains(el) || el.disabled || el.dataset.a !== s.a || el.dataset.v !== s.v || !A[s.a]) return;
    e.preventDefault(); // no click after this, so the action runs once
    try { A[s.a](el, e); } catch (err) { console.error(err); toast(_t('Something went wrong')); }
  });
}
fastTap(document.getElementById('tabs')); fastTap(document.getElementById('pill'));
document.addEventListener('input', e => { const el = e.target.closest('[data-on]'); if (el && I[el.dataset.on]) I[el.dataset.on](el, e); });
document.addEventListener('change', e => { const el = e.target.closest('[data-ch]'); if (el && C[el.dataset.ch]) C[el.dataset.ch](el, e); });
document.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    const el = e.target.closest('[data-enter]');
    if (el && A[el.dataset.enter]) { e.preventDefault(); A[el.dataset.enter](el, e); return; }
    const rb = e.target.closest('[role="button"][data-a]'); if (rb) { e.preventDefault(); rb.click(); }
  } else if (e.key === 'Escape' && SHEETS.length) closeSheet();
  else if (e.key === ' ' && e.target.matches('[role="button"][data-a]')) { e.preventDefault(); e.target.click(); }
});

// ---------- clock: elapsed time, rest countdown, midnight rollover ----------
let lastDay = today();
function tick() {
  Timer.tick(); tickTimerUI();
  if (S.active && !S.active.editOf) { const t = fmtClock((Date.now() - S.active.start) / 1000); $$('[data-elapsed]').forEach(el => { if (el.textContent !== t) el.textContent = t; }); }
  const d = today();
  if (d !== lastDay) { lastDay = d; if (!SHEETS.length && document.activeElement?.tagName !== 'INPUT') render(); }
}

// ---------- keep the screen on during a workout ----------
let WL = null;
async function wake(on) {
  try {
    if (on && S.set?.keepAwake && S.active && 'wakeLock' in navigator && document.visibilityState === 'visible') {
      if (!WL) { WL = await navigator.wakeLock.request('screen'); WL.addEventListener('release', () => { WL = null; }); }
    } else if (!on && WL) { const w = WL; WL = null; await w.release(); }
  } catch { WL = null; }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { if (S.active) putKV('active', S.active); Store.flush(); }
  else { if (S.active && UI.tab === 'workout') wake(true); tick(); }
});
window.addEventListener('resize', () => { $$('svg.frame').forEach(f => fitFrame(f)); });
window.addEventListener('pagehide', () => { if (S.active) putKV('active', S.active); Store.flush(); });

// ---------- boot ----------
(async function boot() {
  await Store.init(); window.bootStep?.('d', 0.4); // the start screen in index.html follows these steps
  try { hydrate(await Store.loadAll()); } catch (e) { console.error('load failed', e); }
  window.bootStep?.('d', 0.8);
  const fresh = !S.set;
  if (fresh) seedBase();
  migrate();
  if (fresh && IN_FRAME) makeDemo(); // the preview inside Claude shows sample history; the installed app starts clean
  UI.tab = S.active ? 'workout' : 'macros';
  render(); window.bootDone?.();
  setInterval(tick, 250);
  if (S.active) wake(true);
  if (canUpdate()) swSetup();
  if (matchMedia('(display-mode: standalone)').matches) navigator.storage?.persist?.().catch(() => {});
})();

// ---------- updates: a new version takes over at once, but an open page keeps running the old files ----------
function swSetup() {
  const sw = navigator.serviceWorker; let ctl = sw.controller;
  // the first install also changes the controller; only a change from an older version means new files
  sw.addEventListener('controllerchange', () => { const was = ctl; ctl = sw.controller; if (was) updateReady(); });
  sw.ready.then(appVersion);
  sw.register('sw.js').then(reg => {
    // fetch the label reader ahead (once, 17.5 MB), unless the phone asks to save data or cannot run it
    sw.ready.then(r => setTimeout(() => { if (!navigator.connection?.saveData && simdOK()) r.active?.postMessage({ type: 'ocr', files: OCR_FILES }); }, 8000));
    // an installed app can stay open for days, and on iPhone coming back to it does not restart it:
    // look for an update each time it comes back to the front, at most once a minute
    let last = Date.now();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - last > 6e4) { last = Date.now(); reg.update().catch(() => {}); } });
  }).catch(() => {});
}
// the version this page runs: the name of the cache it was served from, such as ft-v25.
// While a new version installs, its cache is there too, so the page's own is the oldest one.
let APPV = '', UPD_READY = false;
const canUpdate = () => 'serviceWorker' in navigator && !IN_FRAME && /^https?:$/.test(location.protocol);
async function appVersion() {
  if (APPV) return;
  try { APPV = (await caches.keys()).filter(k => /^ft-v\d+$/.test(k)).sort((a, b) => a.slice(4) - b.slice(4))[0] || ''; } catch { APPV = ''; }
  const d = $('#app-ver'); if (d) d.textContent = verText();
}
const verText = () => UPD_READY ? _t('A new version is ready: tap Reload') : APPV ? _t`You have version ${APPV.slice(4)}` : _t('Looks for a new version of the app');
A.updCheck = async el => {
  if (UPD_READY) { updateReady(); return; } // it came already; Later only hid the bar
  const d = el.querySelector('.d'); if (el.disabled) return;
  let reg = null; try { reg = await navigator.serviceWorker?.getRegistration(); } catch { /* none */ }
  if (!reg) { toast(_t('Updates come with the installed app')); return; }
  el.disabled = true; d.textContent = _t('Checking…');
  try {
    await reg.update();
    if (reg.installing || reg.waiting) d.textContent = _t('Getting the new version…'); // the bar shows when it is ready
    else { d.textContent = verText(); toast(_t`You have the newest version${APPV ? ` (${APPV.slice(4)})` : ''}`); }
  } catch { d.textContent = verText(); toast(navigator.onLine === false ? _t('You are offline. Connect to check for updates.') : _t('Could not check for updates. Try again later.')); }
  finally { el.disabled = false; }
};
function updateReady() {
  UPD_READY = true; const d = $('#app-ver'); if (d) d.textContent = verText();
  $('#upd').innerHTML = `<div class="toast" role="status">${ic('cycle')}<span class="msg">${_t`New version ready`}</span><button class="later" data-a="updLater">${_t`Later`}</button><button data-a="updReload">${_t`Reload`}</button></div>`;
}
// a workout in progress is saved first and comes back after the reload
A.updReload = () => { if (S.active) putKV('active', S.active); Store.flush(); setTimeout(() => location.reload(), 150); };
A.updLater = () => { $('#upd').innerHTML = ''; };
