'use strict';
/* Fitness tracker · barcode scanning: camera reader, saved-barcode match, Open Food Facts lookup */

// ---------- barcode numbers ----------
// EAN-13, EAN-8, UPC-A and GTIN-14 all end in the same mod-10 check digit
function bcValid(c) {
  if (!/^(\d{8}|\d{12,14})$/.test(c || '')) return false;
  const d = c.split('').map(Number), chk = d.pop();
  const s = d.reverse().reduce((a, x, i) => a + x * (i % 2 ? 1 : 3), 0);
  return (10 - s % 10) % 10 === chk;
}
// UPC-E (8 digits) written out as UPC-A (12 digits)
function upcE2A(e) {
  const d = e.slice(1, 7), l = d[5];
  const m = l <= '2' ? d.slice(0, 2) + l + '0000' + d.slice(2, 5) : l === '3' ? d.slice(0, 3) + '00000' + d.slice(3, 5) : l === '4' ? d.slice(0, 4) + '00000' + d[4] : d.slice(0, 5) + '0000' + l;
  return e[0] + m + e[7];
}
// one spelling per product: UPC-A gets the leading 0 of its EAN-13 form, so both scans match the same saved food
function bcNorm(raw, fmt) {
  let c = String(raw || '').replace(/\D/g, '');
  if (fmt === 'upc_e' && c.length === 8) c = upcE2A(c);
  if (c.length === 12) c = '0' + c;
  if (c.length === 14 && c[0] === '0') c = c.slice(1);
  return c;
}

// ---------- reader: the browser's own, else the bundled ZXing reader (iPhone, desktop Windows) ----------
const BC_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
let bcDet = null;
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('could not load ' + src)); document.head.append(s); }); }
async function bcDetector() {
  if (bcDet) return bcDet;
  try {
    if ('BarcodeDetector' in window) {
      const have = await BarcodeDetector.getSupportedFormats(), f = BC_FORMATS.filter(x => have.includes(x));
      if (f.includes('ean_13')) return (bcDet = new BarcodeDetector({ formats: f }));
    }
  } catch { /* use the bundled reader */ }
  if (!window.BarcodeDetectionAPI) await loadScript('vendor/barcode-detector.js');
  const api = window.BarcodeDetectionAPI;
  // the .wasm is served from this app, not a CDN, so the reader keeps working once cached
  await api.prepareZXingModule({ overrides: { locateFile: (p, pre) => p.endsWith('.wasm') ? new URL('vendor/' + p, location.href).href : pre + p }, fireImmediately: true });
  return (bcDet = new api.BarcodeDetector({ formats: BC_FORMATS }));
}

// ---------- scan sheet ----------
let SC = null; // the open scan: { onCode, sheet, stream, track, timer, last, hits, errs, torch }
function openScan(onCode) {
  const st = { onCode, last: '', hits: 0, errs: 0, torch: false };
  st.sheet = openSheet({ id: 'scan', full: true, title: _t('Scan barcode'), render: scanBody, cleanup: () => stopScan(st) });
  SC = st; startScan(st);
}
// look inside this scan's own sheet: a closing one can still be on screen for a moment
const scEl = (st, sel) => st.sheet.el.querySelector(sel);
function scanBody() {
  return `<div class="scan-view"><video id="sc-vid" playsinline muted autoplay></video><div class="scan-frame"><i></i></div><div class="scan-msg" id="sc-msg" role="status">${_t`Starting camera…`}</div><button class="circ scan-torch hide" id="sc-torch" data-a="scTorch" aria-label="${_t`Torch`}" aria-pressed="false">${ic('zap')}</button></div>
    <div class="muted sm mt12">${_t`Hold the barcode inside the frame. A barcode you have saved before is found without internet.`}</div>
    <div class="lbl mt16">${_t`Or type the number`}</div>
    <div class="row"><div class="grow">${numIn('sc-code', '', { enter: 'scType', label: _t('Barcode number'), ph: _t('13 digits under the bars') })}</div><button class="btn" data-a="scType">${_t`Look up`}</button></div>`;
}
const scMsg = (st, t) => { if (SC === st) { const m = scEl(st, '#sc-msg'); if (m) m.textContent = t; } };
function stopScan(st) {
  if (!st) return; clearTimeout(st.timer);
  st.stream?.getTracks().forEach(t => t.stop()); st.stream = null;
  if (SC === st) SC = null;
}
async function startScan(st) {
  if (!navigator.mediaDevices?.getUserMedia) { scMsg(st, _t('No camera here. Type the number below.')); return; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } }); }
  catch (e) { scMsg(st, e?.name === 'NotAllowedError' ? _t('Camera blocked. Allow the camera for this app, or type the number below.') : _t('Could not start the camera. Type the number below.')); return; }
  if (SC !== st) { stream.getTracks().forEach(t => t.stop()); return; } // closed while asking
  st.stream = stream; st.track = stream.getVideoTracks()[0];
  const v = scEl(st, '#sc-vid'); v.srcObject = stream; try { await v.play(); } catch { /* autoplay attribute starts it */ }
  try { if (st.track?.getCapabilities?.().torch) scEl(st, '#sc-torch')?.classList.remove('hide'); } catch { /* no torch */ }
  scMsg(st, _t('Loading the reader…'));
  let det;
  try { det = await bcDetector(); } catch (e) { console.warn('barcode reader', e); scMsg(st, _t('The barcode reader did not load. Type the number below.')); return; }
  if (SC !== st) return;
  scMsg(st, _t('Point at a barcode'));
  const step = async () => {
    if (SC !== st) return;
    if (v.readyState >= 2 && v.videoWidth) {
      try {
        const hit = (await det.detect(v)).map(b => bcNorm(b.rawValue, b.format)).find(bcValid);
        st.errs = 0;
        // two reads of the same number in a row, so a half-seen code is never used
        if (hit) { if (hit === st.last) st.hits++; else { st.last = hit; st.hits = 1; } if (st.hits >= 2 && SC === st) { scanDone(st, hit); return; } }
      } catch (e) { if (++st.errs > 8) { console.warn('barcode detect', e); scMsg(st, _t('The barcode reader stopped. Type the number below.')); return; } }
    }
    st.timer = setTimeout(step, 120);
  };
  step();
}
function scanDone(st, code) {
  try { navigator.vibrate?.(40); } catch { /* no vibration */ }
  closeSheet(st.sheet, true);
  st.onCode(code);
}
A.scType = () => {
  const st = SC; if (!st) return;
  const el = scEl(st, '#sc-code'), c = bcNorm(el?.value);
  if (!bcValid(c)) { shake(el); toast(c.length < 8 ? _t('Type all the digits under the bars') : _t('That number does not add up. Check for a typo.')); return; }
  scanDone(st, c);
};
A.scTorch = async el => {
  const st = SC; if (!st?.track) return;
  try { await st.track.applyConstraints({ advanced: [{ torch: !st.torch }] }); st.torch = !st.torch; el.classList.toggle('on', st.torch); el.setAttribute('aria-pressed', st.torch); } catch { el.classList.add('hide'); }
};
// the camera is released when the app goes to the background
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && SC) closeSheet(SC.sheet, true); });

// ---------- Open Food Facts ----------
// resolves to the product, null when it is not in the database; throws when the lookup itself fails
async function offProduct(code) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=code,product_name,generic_name,brands,serving_quantity,serving_quantity_unit,nutriments`, { signal: ctl.signal });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('Open Food Facts ' + r.status);
    const j = await r.json();
    return j.status === 1 && j.product ? j.product : null;
  } finally { clearTimeout(t); }
}
// a product becomes a new food: one serving if the database knows its weight, else 100 g
function offToFood(p, code) {
  const n = p.nutriments || {}, v = k => { const x = parseFloat(n[k + '_100g']); return Number.isFinite(x) && x >= 0 ? x : null; };
  let kcal = v('energy-kcal'); if (kcal == null) { const kj = v('energy-kj') ?? v('energy'); if (kj != null) kcal = kj / 4.184; }
  const per = { kcal, p: v('proteins'), c: v('carbohydrates'), fat: v('fat'), fib: v('fiber') };
  const brand = String(p.brands || '').split(',')[0].trim();
  let name = String(p.product_name || p.generic_name || '').trim();
  if (brand && !name.toLowerCase().includes(brand.toLowerCase())) name = name ? `${name} (${brand})` : brand;
  const sq = parseFloat(p.serving_quantity), su = String(p.serving_quantity_unit || 'g').toLowerCase();
  const srv = sq > 0 && sq <= 2000 && (su === 'g' || su === 'ml') ? rnd(sq, 1) : 100;
  const sc = x => x == null ? null : rnd(x * srv / 100, 1);
  return { pre: { name, serving: srv, servingName: srv !== 100 ? _t('serving') : '', kcal: sc(per.kcal), p: sc(per.p), c: sc(per.c), fat: sc(per.fat), fib: sc(per.fib), barcode: code }, per, srv, has: ['kcal', 'p', 'c', 'fat'].some(k => per[k] != null) };
}

// the note on top of the food editor when the values come from Open Food Facts
function offNote(o) {
  const x = o.per, f1 = k => x[k] == null ? '–' : (k === 'kcal' ? Math.round(x[k]) : r1(x[k]));
  return `${_t`From Open Food Facts. Check it against the label before saving.`}${o.srv !== 100 ? `<br>${_t`One serving is ${fmtG(o.srv)}. Per 100 g: `}<span class="num">${_t`${f1('kcal')} kcal · P ${f1('p')} · C ${f1('c')} · F ${f1('fat')}`}</span>` : ''}`;
}

// waiting for Open Food Facts: the loader ring over the barcode (also for a scan in AI, js/photo.js)
function openLook(code) {
  const t0 = performance.now();
  return openSheet({ id: 'scanLook', title: _t('Looking it up'), render: () => `<div class="ld-look">${ldRing({ cls: 'sm', t0, label: _t('Looking it up') })}<p class="muted">${_t`Barcode `}<span class="num">${esc(code)}</span>${_t` on Open Food Facts…`}</p></div>` });
}

// ---------- scan to log ----------
// from Macros (Scan), the Add-to-meal picker or a meal's ingredient picker; ends in the amount sheet
A.scanFood = () => openScan(foodFromCode);
async function foodFromCode(code) {
  const pk = sheetById('picker'), ing = pk?.P.ing;
  const own = S.foods.find(f => f.barcode === code && !f.hidden && !(ing && f.kind === 'recipe'));
  if (own) {
    if (ing) return openAmount({ food: own, ing });
    if (pk) return openAmount({ food: own, date: pk.P.date, slot: pk.P.slot, picker: true });
    return openAmount({ food: own, date: selDate(), slot: guessSlot() });
  }
  const blank = msg => { openFoodEd(null, { pre: { barcode: code }, log: true }); toast(msg); };
  if (navigator.onLine === false) return blank(_t('Offline: type it in, or tap Read label. The next scan finds it.'));
  const wait = openLook(code);
  let p;
  try { p = await offProduct(code); } catch (e) { console.warn('lookup', e); p = undefined; }
  if (!SHEETS.includes(wait)) return; // closed while waiting
  closeSheet(wait, true);
  if (p === undefined) return blank(_t('Could not reach Open Food Facts. Type it in, or tap Read label.'));
  if (p === null) return blank(_t('Not in Open Food Facts yet. Type it in or tap Read label: the next scan finds it.'));
  const o = offToFood(p, code);
  openFoodEd(null, { pre: o.pre, src: offNote(o), log: true });
  if (!o.has) toast(_t('Found it, but without nutrition values. Type them in, or tap Read label.'));
  else if (!o.pre.name) toast(_t('Found it, but without a name. Give it one.'));
}
