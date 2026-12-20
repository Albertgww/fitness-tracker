'use strict';
/* Fitness tracker · boot, event delegation, clock tick, wake lock, service worker */

// ---------- events ----------
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]'); if (!el || el.disabled) return;
  if (Date.now() - suppressClick < 400 && el.closest('[data-swipe]')) return;
  const f = A[el.dataset.a]; if (!f) return;
  if (el.tagName === 'A') e.preventDefault();
  try { f(el, e); } catch (err) { console.error(err); toast('Something went wrong'); }
});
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
  await Store.init();
  try { hydrate(await Store.loadAll()); } catch (e) { console.error('load failed', e); }
  const fresh = !S.set;
  if (fresh) seedBase();
  migrate();
  if (fresh && IN_FRAME) makeDemo(); // the preview inside Claude shows sample history; the installed app starts clean
  UI.tab = S.active ? 'workout' : 'macros';
  render();
  setInterval(tick, 250);
  if (S.active) wake(true);
  if ('serviceWorker' in navigator && !IN_FRAME && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (matchMedia('(display-mode: standalone)').matches) navigator.storage?.persist?.().catch(() => {});
})();
