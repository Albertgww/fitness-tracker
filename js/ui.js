'use strict';
/* Fitness tracker · UI primitives: render loop, sheets, toasts, dialogs, components, swipe */

const UI = {
  tab: 'macros', mac: 'day', date: null, after: [], ros: [],
  prog: { range: '3m', month: null, sel: null, bwAll: false },
  setTab: 'train'
};
const VIEWS = {};
const selDate = () => UI.date || today();
const finePointer = () => matchMedia('(pointer: fine)').matches;

// the content scrolls in #scroll, not the page (see app.css)
function toTop(smooth) { $('#scroll')?.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' }); }
function render() {
  const ae = document.activeElement, main = $('#main');
  const fid = ae && ae.id && main.contains(ae) ? ae.id : null;
  let sel = null; try { if (fid && ae.selectionStart != null) sel = [ae.selectionStart, ae.selectionEnd]; } catch { /* not a text field */ }
  UI.ros.forEach(r => r.disconnect()); UI.ros = []; UI.after = [];
  main.innerHTML = (VIEWS[UI.tab] || VIEWS.macros)();
  $$('#tabs [data-v]').forEach(b => { const on = b.dataset.v === UI.tab; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  UI.after.forEach(f => { try { f(); } catch (e) { console.error(e); } });
  if (fid) { const el = document.getElementById(fid); if (el) { el.focus({ preventScroll: true }); if (sel) try { el.setSelectionRange(sel[0], sel[1]); } catch { /* ignore */ } } }
  renderPill();
}
// re-render main view and any open sheet that knows how to refresh itself
function refreshAll() { render(); for (const s of SHEETS) if (s.live) drawSheet(s); }

// ---------- sheets (bottom sheets; centred dialogs on desktop) ----------
const SHEETS = [];
const HIST = !IN_FRAME;
// One history entry while any sheet is open, so the phone's back button closes the top sheet.
// Closing the last sheet waits a moment before going back, so closing one sheet and opening another never races.
let popSkip = 0, armed = false, disarmT = 0;
function armHist() { clearTimeout(disarmT); if (HIST && !armed) { try { history.pushState({ ftSheet: 1 }, ''); armed = true; } catch { /* ignore */ } } }
function disarmHist() { clearTimeout(disarmT); disarmT = setTimeout(() => { if (!SHEETS.length && armed) { armed = false; popSkip++; try { history.back(); } catch { popSkip--; } } }, 60); }
function openSheet(o) {
  if (o.id) { const old = SHEETS.find(s => s.id === o.id); if (old) closeSheet(old, true); }
  const w = document.createElement('div');
  w.className = 'sheet-wrap' + (o.full ? ' full' : '');
  w.innerHTML = `<div class="sheet-bg"></div><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div><div class="sheet-in"></div></div>`;
  $('#sheets').append(w);
  const s = { ...o, el: w, body: w.querySelector('.sheet-in') };
  w.querySelector('.sheet-bg').addEventListener('click', () => closeSheet(s));
  SHEETS.push(s); drawSheet(s);
  if (o.title) w.querySelector('.sheet').setAttribute('aria-label', o.title);
  document.body.classList.add('lock');
  requestAnimationFrame(() => requestAnimationFrame(() => w.classList.add('open')));
  const f = o.focus && w.querySelector(o.focus);
  if (f) { f.focus({ preventScroll: true }); try { f.select(); } catch { /* ignore */ } }
  armHist();
  return s;
}
function drawSheet(s) {
  const head = s.title != null ? `<div class="sh-head"><h2>${esc(s.title)}</h2>${s.head ? s.head(s) : ''}<button class="icon-btn" data-a="closeSheet" aria-label="Close">${ic('x')}</button></div>` : '';
  s.body.innerHTML = head + s.render(s);
  if (s.after) s.after(s);
}
const topSheet = () => SHEETS[SHEETS.length - 1];
const sheetOf = el => SHEETS.find(x => x.el === el.closest('.sheet-wrap'));
const sheetById = id => SHEETS.find(x => x.id === id);
function closeSheet(s = topSheet(), quiet, fromPop) {
  if (!s) return; const i = SHEETS.indexOf(s); if (i < 0) return;
  SHEETS.splice(i, 1);
  if (s.cleanup) try { s.cleanup(s); } catch (e) { console.error(e); } // runs on every close, quiet or not (e.g. stops the camera)
  s.el.classList.remove('open'); setTimeout(() => s.el.remove(), 260);
  if (!SHEETS.length) document.body.classList.remove('lock');
  if (!SHEETS.length && !fromPop) disarmHist();
  if (!quiet && s.onClose) s.onClose(s);
}
function refreshSheet(id) { const s = sheetById(id); if (s) drawSheet(s); return s; }
window.addEventListener('popstate', () => {
  if (popSkip) { popSkip--; return; }
  armed = false; const s = topSheet(); if (s) closeSheet(s, false, true);
  if (SHEETS.length) armHist();
});
A.closeSheet = el => closeSheet(sheetOf(el));

// ---------- toast with undo ----------
let toastT = null, UNDO = null;
function toast(msg, o = {}) {
  const w = $('#toast'); clearTimeout(toastT);
  w.innerHTML = `<div class="toast" role="status">${o.icon ? ic(o.icon) : ''}<span class="msg">${msg}</span>${o.undo ? '<button data-a="undo">Undo</button>' : ''}</div>`;
  UNDO = o.undo || null;
  toastT = setTimeout(() => { w.innerHTML = ''; UNDO = null; }, o.ms || (o.undo ? 6000 : 2600));
}
A.undo = () => { const f = UNDO; UNDO = null; clearTimeout(toastT); $('#toast').innerHTML = ''; if (f) { f(); refreshAll(); toast('Restored'); } };
// delete something with an Undo toast
function undoable(msg, doFn, undoFn) { doFn(); refreshAll(); toast(msg, { undo: undoFn }); }

// ---------- dialogs ----------
function ask({ title, text = '', ok = 'OK', danger = false, cancel = 'Cancel' }) {
  return new Promise(res => {
    let done = false; const fin = v => { if (!done) { done = true; res(v); } };
    const s = openSheet({
      title, onClose: () => fin(false),
      render: () => `${text ? `<p class="muted" style="margin-bottom:18px">${text}</p>` : ''}<div class="stack"><button class="btn block ${danger ? 'danger' : 'pri'}" data-a="askOk">${esc(ok)}</button><button class="btn block" data-a="closeSheet">${esc(cancel)}</button></div>`
    });
    s.ok = () => { fin(true); closeSheet(s, true); };
  });
}
A.askOk = el => sheetOf(el)?.ok?.();
function menu(title, items) { // items: [{icon,label,fn,danger,hide}]
  items = items.filter(x => !x.hide);
  const s = openSheet({ title, render: () => `<div class="list">${items.map((it, i) => `<button class="li ${it.danger ? 'red' : ''}" data-a="menuPick" data-i="${i}">${ic(it.icon || 'chevR')}<span class="t">${esc(it.label)}</span></button>`).join('')}</div>` });
  s.items = items;
}
A.menuPick = el => { const s = sheetOf(el), it = s.items[+el.dataset.i]; closeSheet(s, true); it.fn(); };

// ---------- components ----------
const seg = (act, opts, val, cls = '') => `<div class="seg ${cls}" role="tablist">${opts.map(([v, l]) => `<button role="tab" aria-selected="${v === val}" class="${v === val ? 'on' : ''}" data-a="${act}" data-v="${esc(v)}">${l}</button>`).join('')}</div>`;
const sw = (id, on, ch, extra = '') => `<label class="sw"><input type="checkbox" id="${id}" ${on ? 'checked' : ''} data-ch="${ch}" ${extra}><i></i></label>`;
const numIn = (id, val, o = {}) => `<input id="${id}" class="in ${o.cls || ''}" type="text" inputmode="${o.dec ? 'decimal' : 'numeric'}" ${o.dec ? '' : 'pattern="[0-9]*"'} autocomplete="off" enterkeyhint="${o.enter ? 'done' : 'next'}" value="${esc(val ?? '')}" placeholder="${esc(o.ph ?? '')}" ${o.on ? `data-on="${o.on}"` : ''} ${o.enter ? `data-enter="${o.enter}"` : ''} ${o.attrs || ''} aria-label="${esc(o.label || '')}">`;
const unitIn = (id, val, unit, o = {}) => `<div class="unit-in" style="--uw:${String(unit).length}">${numIn(id, val, o)}<span class="u">${unit}</span></div>`;
const slotName = id => S.set.slots.find(s => s.id === id)?.name || 'Other';
function guessSlot() {
  const h = new Date().getHours() + new Date().getMinutes() / 60, ids = S.set.slots.map(s => s.id);
  const pick = h < 10.5 ? 'breakfast' : h < 15 ? 'lunch' : h < 20.5 ? 'dinner' : 'snacks';
  return ids.includes(pick) ? pick : ids[0];
}
const slotChips = (sel, act) => `<div class="chips">${S.set.slots.map(s => `<button class="chip ${s.id === sel ? 'on' : ''}" data-a="${act}" data-v="${esc(s.id)}">${esc(s.name)}</button>`).join('')}</div>`;
function pickChip(el) { el.parentElement.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === el)); }
function demoNote() { return S.meta.demo ? `<div class="demo-note"><span>Sample history is shown so the charts have something to draw.</span><button class="link" data-a="clearDemo">Remove</button></div>` : ''; }
function banner() {
  const w = S.active; if (!w || UI.tab === 'workout') return '';
  return `<button class="wbanner" data-a="tab" data-v="workout"><span class="dot"></span><span class="grow">${w.editOf ? 'Editing workout' : esc(w.name)}</span>${w.editOf ? '' : `<span class="num" data-elapsed>${fmtClock((Date.now() - w.start) / 1000)}</span>`}${ic('chevR', 'sm')}</button>`;
}
A.clearDemo = async () => {
  if (!(await ask({ title: 'Remove sample history?', text: 'This deletes the sample weigh-ins, food log, workouts and the Full body B template. Your own entries stay.', ok: 'Remove', danger: true }))) return;
  removeDemo(); refreshAll(); toast('Sample history removed');
};
function shake(el) { if (!el) return; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
function download(name, text, type) {
  try { const url = URL.createObjectURL(new Blob([text], { type })); const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000); return true; } catch { return false; }
}

// ---------- swipe left to delete ([data-swipe] host, .swipe-fg row) ----------
let SWP = null, suppressClick = 0;
document.addEventListener('pointerdown', e => { const row = e.target.closest('[data-swipe] .swipe-fg'); if (!row || e.button) return; SWP = { row, x: e.clientX, y: e.clientY, dx: 0, on: false, id: e.pointerId }; });
document.addEventListener('pointermove', e => {
  if (!SWP || e.pointerId !== SWP.id) return;
  const dx = e.clientX - SWP.x, dy = e.clientY - SWP.y;
  if (!SWP.on) {
    if (dx < -10 && Math.abs(dx) > Math.abs(dy) * 1.3) { SWP.on = true; SWP.row.classList.add('drag'); try { SWP.row.setPointerCapture(e.pointerId); } catch { /* ignore */ } }
    else if (Math.abs(dy) > 10 || dx > 10) { SWP = null; return; } else return;
  }
  SWP.dx = Math.min(0, dx); SWP.row.style.transform = `translateX(${SWP.dx}px)`;
});
function swipeEnd() {
  if (!SWP) return; const s = SWP; SWP = null; if (!s.on) return;
  suppressClick = Date.now(); s.row.classList.remove('drag');
  if (s.dx < -Math.min(110, s.row.offsetWidth * 0.33)) {
    s.row.style.transform = 'translateX(-105%)';
    const host = s.row.closest('[data-swipe]');
    setTimeout(() => A[host.dataset.swipe + 'Del']?.(host), 170);
  } else s.row.style.transform = '';
}
document.addEventListener('pointerup', swipeEnd);
document.addEventListener('pointercancel', swipeEnd);
