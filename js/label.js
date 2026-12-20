'use strict';
/* Fitness tracker · read a nutrition label from a photo: text recognition on this device (PaddleOCR models
   run by ONNX Runtime), then kcal and macros per 100 g */

// ---------- the text reader, with every file served by this app ----------
const OCR_DIR = 'vendor/ocr/';
// what the reader needs (about 17.5 MB), also cached ahead by the service worker so it works offline
const OCR_FILES = ['ort.wasm.min.js', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm', 'esearch-ocr.js', 'det.onnx', 'rec.onnx', 'dict.txt'].map(f => OCR_DIR + f);
// the reader needs WebAssembly SIMD: iOS 16.4 or newer, any current Android browser
const simdOK = () => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch { return false; } };
let ocrP = null, ocrProg = null;
function ocrInit() {
  if (ocrP) return ocrP;
  ocrP = (async () => {
    if (!simdOK()) throw Object.assign(new Error('no WebAssembly SIMD'), { old: true });
    if (!window.ort) await loadScript(OCR_DIR + 'ort.wasm.min.js');
    const base = new URL(OCR_DIR, location.href).href;
    // one thread: GitHub Pages cannot turn on the isolation that threads need
    Object.assign(ort.env.wasm, { wasmPaths: base, numThreads: 1 });
    const [lib, dic] = await Promise.all([import(base + 'esearch-ocr.js'), fetch(base + 'dict.txt').then(r => { if (!r.ok) throw new Error('dict ' + r.status); return r.text(); })]);
    lib.setOCREnv({ canvas: (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }) });
    return lib.init({
      det: { input: base + 'det.onnx', on: () => ocrProg?.(0.3) },
      rec: { input: base + 'rec.onnx', decodeDic: dic, optimize: { space: false }, on: (i, r, n) => ocrProg?.(0.3 + 0.7 * (i + 1) / n) },
      // labels read across and down; without this a tall photo may be taken for vertical text
      analyzeLayout: { docDirs: [{ block: 'tb', inline: 'lr' }] },
      ort
    });
  })().catch(e => { ocrP = null; throw e; });
  return ocrP;
}

// a photo as a canvas, turned upright and scaled so the long side is about 1600 px
function loadImg(file) { return new Promise((res, rej) => { const u = URL.createObjectURL(file), im = new Image(); im.onload = () => res({ im, u }); im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('not an image')); }; im.src = u; }); }
async function labelCanvas(file, long = 1600) {
  const { im, u } = await loadImg(file);
  try {
    const w = im.naturalWidth, h = im.naturalHeight, k = Math.min(2, long / Math.max(w, h));
    const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
    const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(u); }
}
// the lines of text on the photo, each with its box; the baseline runs along the box's bottom edge
async function ocrRead(canvas, onProg) {
  const p = await ocrInit(); ocrProg = onProg; onProg?.(0.05);
  try {
    const o = await p.ocr(canvas);
    return o.src.filter(s => s.text.trim()).map(s => {
      const xs = s.box.map(q => q[0]), ys = s.box.map(q => q[1]);
      return { t: s.text.trim(), x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), bl: { x0: s.box[3][0], y0: s.box[3][1], x1: s.box[2][0], y1: s.box[2][1] } };
    });
  } finally { ocrProg = null; }
}

// ---------- text lines back into table rows ----------
// A label is a table: the name on the left, the values far to the right, sometimes a name over two lines
// with its value in between. The reader returns each line with its box; rows are rebuilt from where the
// lines sit, after taking out the photo's tilt.
function labelLayout(words) {
  if (!words.length) return { rows: [], segs: [], h: 10 };
  const mid = a => { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };
  const bls = words.map(w => w.bl).filter(b => b && b.x1 - b.x0 > 150);
  const slope = bls.length ? mid(bls.map(b => (b.y1 - b.y0) / (b.x1 - b.x0))) : 0, h = mid(words.map(w => w.y1 - w.y0)) || 10;
  const segs = words.map(w => ({ t: lbClean(w.t), x0: w.x0, x1: w.x1, yc: (w.y0 + w.y1) / 2 - slope * (w.x0 + w.x1) / 2 })).sort((a, b) => a.yc - b.yc);
  const rows = [];
  for (const s of segs) {
    const r = rows[rows.length - 1];
    if (r && Math.abs(s.yc - r.yc) < h * 0.55) { r.ss.push(s); r.yc += (s.yc - r.yc) / r.ss.length; } else rows.push({ yc: s.yc, ss: [s] });
  }
  return { rows: rows.map(r => r.ss.sort((a, b) => a.x0 - b.x0).map(s => s.t).join(' ')), segs, h };
}

// ---------- the numbers ----------
// Names in the Nordic languages, English, German, Dutch and French as they appear on EU labels, with the
// reader's usual slips (Karpohydrat, Kollydrat, Kostiber). "Of which" lines (saturates, sugars) and salt are
// left out. No lookbehind, so older iPhones can run it.
const LB_NAMES = {
  p: 'prot[eé]i\\p{L}*|eiwei\\p{L}*|eiwit\\p{L}*',
  fat: '(?:fett|fedt|fat|vet|vetten|matières grasses|lipides|rasvaa?|grassi|grasas)(?![\\p{L}])',
  c: 'kar[bp]o[hn]?ydrat\\p{L}*|k[ou]l+[hl]?ydrat\\p{L}*|carbohydrate\\p{L}*|carbs|kohlenhydrat\\p{L}*|koolhydrat\\p{L}*|glucides|hii?lihydraa?t\\p{L}*|carboidrati',
  fib: 'kost\\p{L}?fib\\p{L}*|kostiber|fiber|fibre\\p{L}*|ballaststoffe|vezels|ravintokuitu'
};
const LB_SUBS = 'hvorav|herav|heraf|varav|davon|waarvan|dont|of which|josta|mettede|mettet|mætte|mättad|mättat|gesättigt|saturat|saturé|verzadigd|tyydyttyn|sukker|sugar|zucker|socker|suiker|sucres|sokeri|enumett|flerumett|enkelumett|monounsat|polyunsat|trans|polyol|stivelse|starch|stärke|salt|salz|sel|zout';
const lbRe = (src, f = 'iu') => new RegExp(`(^|[^\\p{L}])(${src})`, f);
const LB_KEY = Object.fromEntries(Object.entries(LB_NAMES).map(([k, s]) => [k, lbRe(s, 'giu')]));
const LB_SUB = lbRe(LB_SUBS), LB_SUB0 = new RegExp(`^[^\\p{L}]*(${LB_SUBS})`, 'iu'), LB_ANY = lbRe([LB_SUBS, ...Object.values(LB_NAMES), 'energ\\p{L}*', 'kcal', 'kj'].join('|'));
const LB_REF = /(referan|referen|référen|reference|referenz|inntak|intake|2\s?000\s?kcal|8\s?400\s?kj)/iu;
// OCR mixes up O and 0, l and 1 inside numbers; a decimal comma becomes a point
function lbClean(s) {
  for (let i = 0; i < 2; i++) s = s.replace(/(\d)[Oo](?=[\d.,\s)]|$)/g, '$10');
  return s.replace(/(^|[\s(<])[Oo](?=[.,]\d)/g, '$10').replace(/(\d[.,]?)[lI](?=\d)/g, '$11').replace(/(\d),(\d)/g, '$1.$2');
}
// the first number after a name, as read: digits and the unit after them (g, a g read as 9, or none).
// mg, µg, % and kJ are not macros. When another nutrient's name comes first, the number belongs to that one.
function lbValue(s) {
  let m = s.match(/(<\s*)?(\d{1,3}(?:\.\d{1,2})?)(\s*)(mg|µg|ug|mcg|%|kj|k\s?ca\S|g|9(?!\d))?/iu);
  if (!m || m.index > 60 || LB_ANY.test(s.slice(0, m.index))) return null;
  if (m[2] === '9' && !m[4]) { // "g 46" read as "9 46": the unit comes first on some labels
    const n = s.slice(m.index + m[0].length).match(/^\s*(<\s*)?(\d{1,3}(?:\.\d{1,2})?)(\s*)(mg|µg|ug|mcg|%|kj|k\s?ca\S|g|9(?!\d))?/iu); if (n) m = n;
  }
  if (m[4] && !/^(g|9)$/i.test(m[4])) return null;
  return { raw: m[2], unit: (m[4] || '').toLowerCase() === 'g' || m[4] === '9' && m[3] ? 'g' : '', lt: !!m[1] };
}
// What a value read from a photo may have been, most likely first: as read; without a g read as 9
// ("629" for "62g" or "6,2g"); with a decimal comma the reader dropped ("47" for "4,7", "10g" for "1,0g");
// and without a unit in front read as 9 ("94.7" for "g 4,7").
function lbCands(x, mods0 = 0) {
  const out = [], add = (v, mods) => { if (v <= 100 && !out.some(o => o.v === v)) out.push({ v, mods: mods + mods0 }); }, s = x.raw;
  if (/^\d{1,2}\.\d\d$/.test(s) && +s >= 1) add(+s.slice(0, -1), 0); // "26.78": macros have one decimal, the last digit was the g
  add(+s, 0);
  if (!x.unit && /\d9$/.test(s)) { const t = s.slice(0, -1).replace(/\.$/, ''); add(+t, 1); if (/^\d{2,3}$/.test(t)) add(+t / 10, 2); }
  if (/^\d{2,3}$/.test(s)) add(+s / 10, 1);
  if (/^9\d/.test(s)) add(+s.slice(1), 1);
  return out;
}
// a line that names nutrient k, and not as an "of which" line
function lbNames(t, key) {
  if (LB_SUB0.test(t)) return false;
  key.lastIndex = 0; let k;
  while ((k = key.exec(t))) { const at = k.index + k[1].length; if (!LB_SUB.test(t.slice(Math.max(0, at - 28), at).replace(/^.*\d/s, ''))) return true; }
  return false;
}
function lbFind(rows, key) {
  for (const s of rows) {
    key.lastIndex = 0; let k;
    while ((k = key.exec(s))) {
      const at = k.index + k[1].length, before = s.slice(Math.max(0, at - 28), at).replace(/^.*\d/s, '');
      if (LB_SUB.test(before)) continue; // "hvorav mettede fett", "saturated fat"
      const val = lbValue(s.slice(at + k[2].length));
      if (val) return val;
    }
  }
  return null;
}
// by position: each value line goes to the name line on its left that is nearest in height,
// "of which" lines included, so a fat name never takes the saturates' value
const lbIsVal = t => /^[<~]?\s*(?:[gq9]\s*)?\d/i.test(t) && !/\p{L}{4}/u.test(t);
function lbGeo(segs, h) {
  const vals = segs.filter(s => lbIsVal(s.t)), names = segs.filter(s => !lbIsVal(s.t) && /\p{L}{3}/u.test(s.t)), own = new Map(), out = {};
  for (const v of vals) {
    let best = null, bd = 1.3 * h;
    for (const l of names) { if (l.x0 >= v.x0 - h) continue; const d = Math.abs(l.yc - v.yc); if (d < bd) { bd = d; best = l; } }
    if (best) { if (!own.has(best)) own.set(best, []); own.get(best).push(v); }
  }
  const first = l => (own.get(l) || []).sort((a, b) => a.x0 - b.x0).map(v => lbValue(' ' + v.t)).find(Boolean);
  for (const k of ['p', 'c', 'fat', 'fib']) for (const l of names) {
    if (!lbNames(l.t, LB_KEY[k])) continue;
    let v = first(l);
    // "Kolhydrat/ Kulhydrat/" over "Angliavandeniai 54g": the next line goes on with the name and holds the value
    if (!v && !own.has(l)) {
      const next = names.find(n => n.yc > l.yc && n.yc - l.yc < 1.8 * h && Math.abs(n.x0 - l.x0) < 3 * h);
      if (next && !LB_ANY.test(next.t)) v = first(next);
    }
    if (v) { out[k] = v; break; }
  }
  return out;
}
function lbEnergy(rows) {
  const ok = rows.filter(r => !LB_REF.test(r));
  for (const r of ok) { // "Energi kJ/kcal 1567/372"
    let m = r.match(/kj\s*[/|]\s*kcal\D{0,12}(\d{2,4})\s*[/|]\s*(\d{1,3})(?!\d)/i); if (m) return { kcal: +m[2] };
    m = r.match(/kcal\s*[/|]\s*kj\D{0,12}(\d{1,3})\s*[/|]\s*(\d{2,4})(?!\d)/i); if (m) return { kcal: +m[1] };
  }
  // "372 kcal"; not the kJ value in "kJ 268 kcal 64", where the unit comes first
  for (const r of ok) for (const m of r.matchAll(/(kj\W{0,3})?(\d{1,3}(?:\.\d)?)\s*k\s?(?:ca[l1iI|]|al(?![\p{L}]))/giu)) if (!m[1] || /\d\s*$/.test(r.slice(0, m.index))) return { kcal: +m[2] };
  for (const r of ok) { const m = r.match(/k\s?ca[l1iI|]\W{0,3}(\d{2,3})(?![\d.])/i); if (m) return { kcal: +m[1] }; } // "kcal 482"
  for (const r of ok) { const m = r.match(/(\d{1,2}\s\d{3}|\d{2,4})\s*kj/i); if (m) return { kcal: +m[1].replace(/\s/g, '') / 4.184, fromKj: true }; }
  for (const r of ok) { const m = r.match(/calories\D{0,6}(\d{1,3})(?!\d)/i); if (m) return { kcal: +m[1] }; }
  return {};
}
// a layout (or plain rows of text) in; values per 100 g, or per serving when the label only gives that, out,
// with what to double-check
function labelParse(lay) {
  if (Array.isArray(lay)) lay = { rows: lay.map(lbClean), segs: [], h: 10 };
  const rows = lay.rows, all = rows.join('\n'), geo = lbGeo(lay.segs, lay.h), flat = [rows.join(' ')];
  const e = lbEnergy(rows), r = { kcal: e.kcal != null ? Math.round(e.kcal) : null, fromKj: !!e.fromKj }, cand = {};
  for (const k of ['p', 'c', 'fat', 'fib']) {
    // by position first, then on the same row, then across rows for labels written as running text
    const list = [];
    for (const [v, m] of [[geo[k], 0], [lbFind(rows, LB_KEY[k]), 0.5], [lbFind(flat, LB_KEY[k]), 1]]) if (v) for (const c of lbCands(v, m)) if (!list.some(o => o.v === c.v)) list.push(c);
    cand[k] = list; r[k] = list[0]?.v ?? null;
  }
  const per100 = all.match(/100\s*(g|ml|gram)(?![\p{L}])/iu), srv = !per100 && all.match(/serving size\D{0,25}(\d{1,3})\s*g/i);
  r.per = per100 ? (per100[1].toLowerCase() === 'ml' ? '100ml' : '100g') : srv ? 'serving' : '100g';
  r.serving = srv ? +srv[1] : 100;
  if (r.kcal != null && (r.kcal > 950 || r.kcal < 1) && r.per !== 'serving') r.kcal = null;
  // the label's own calories pick between the readings: protein and carbs 4 kcal/g, fat 9, fiber 2
  const KC = { p: 4, c: 4, fat: 9 }, est = x => 4 * (x.p || 0) + 4 * (x.c || 0) + 9 * (x.fat || 0) + 2 * (x.fib || 0), err = x => Math.abs(r.kcal - est(x)), tol = () => Math.max(15, r.kcal * 0.12);
  if (r.kcal && cand.p.length && cand.c.length && cand.fat.length) {
    let best = null;
    for (const p of cand.p) for (const c of cand.c) for (const fat of cand.fat) for (const fib of cand.fib.length ? cand.fib : [{ v: null, mods: 0 }]) {
      const t = { p: p.v, c: c.v, fat: fat.v, fib: fib.v }, mods = p.mods + c.mods + fat.mods + fib.mods, e2 = err(t);
      if (t.p + t.c + t.fat > 101 || e2 > tol()) continue;
      if (!best || mods < best.mods || mods === best.mods && e2 < best.e) best = { t, mods, e: e2 };
    }
    if (best) Object.assign(r, best.t);
  }
  // one macro without its name (the reader missed it): the calories say what it should be; take a number
  // on the label that matches, else only suggest it
  const miss = ['p', 'c', 'fat'].filter(k => r[k] == null);
  if (r.kcal && miss.length === 1) {
    const k = miss[0], nums = [...all.matchAll(/(\d{1,3}(?:\.\d{1,2})?)\s*g(?![\p{L}])/giu)].map(m => +m[1]);
    let best = null;
    for (const fib of cand.fib.length ? cand.fib : [{ v: null }]) {
      const want = (r.kcal - est({ ...r, fib: fib.v, [k]: 0 })) / KC[k];
      if (want < 0 || want > 100) continue;
      // a small amount is too easy to match with the salt, so it is only suggested
      const hit = want < 2 ? null : nums.filter(v => Math.abs(v - want) <= want * 0.08).sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0];
      if (hit != null) { best = { hit, fib: fib.v }; break; }
      if (!best) best = { want, fib: fib.v };
    }
    if (best?.hit != null) Object.assign(r, { [k]: best.hit, fib: best.fib, guessed: k });
    else if (best) r.hint = { k, v: Math.round(best.want * 10) / 10 };
  }
  r.found = ['kcal', 'p', 'c', 'fat'].filter(k => r[k] != null);
  r.mismatch = !!(r.kcal && r.found.length === 4 && err(r) > tol());
  r.est = Math.round(est(r));
  return r;
}

// ---------- the sheet: take or choose a photo, read it, hand the values on ----------
let LBS = null;
// onDone(result, thumbnail data URL)
function openLabel(onDone) {
  LBS = { onDone, busy: false, msg: '', pct: 0 };
  ocrInit().catch(() => {}); // start loading the reader while the camera is up
  openSheet({ id: 'label', title: 'Read nutrition label', live: true, render: labelBody, cleanup: () => { LBS = null; } });
}
function labelBody() {
  if (LBS?.busy) return `<div class="lb-prev">${LBS.thumb ? `<img src="${LBS.thumb}" alt="">` : ''}</div>
    <div class="lb-st" role="status"><span id="lb-msg">${esc(LBS.msg)}</span><span class="lb-bar"><i id="lb-bar" style="width:${(LBS.pct * 100).toFixed(0)}%"></i></span></div>`;
  return `<p class="muted sm" style="margin-top:0">Take a photo of the nutrition table. Fill the frame with it, keep the text level and avoid glare.</p>
    <label class="btn pri block">${ic('camera', 'sm')}Take photo<input type="file" accept="image/*" capture="environment" class="hide" data-ch="lbFile"></label>
    <label class="btn block mt8">${ic('image', 'sm')}Choose a photo<input type="file" accept="image/*" class="hide" data-ch="lbFile"></label>
    ${LBS?.err ? `<div class="warnline mt12">${ic('warn', 'sm')}<span>${esc(LBS.err)}</span></div>` : ''}
    <div class="muted xs mt12">Read on this device. The photo is not uploaded or saved.</div>`;
}
function lbShow(msg, pct) {
  if (!LBS) return; LBS.msg = msg; if (pct != null) LBS.pct = pct;
  const m = $('#lb-msg'), b = $('#lb-bar'); if (m) m.textContent = msg; if (b) b.style.width = (LBS.pct * 100).toFixed(0) + '%';
}
C.lbFile = async el => {
  const file = el.files?.[0], st = LBS; el.value = ''; if (!file || !st || st.busy) return;
  st.busy = true; st.err = ''; st.msg = 'Getting the photo ready'; st.pct = 0; refreshSheet('label');
  try {
    const cv = await labelCanvas(file);
    const th = document.createElement('canvas'), k = Math.min(1, 900 / cv.width); th.width = Math.round(cv.width * k); th.height = Math.round(cv.height * k);
    th.getContext('2d').drawImage(cv, 0, 0, th.width, th.height); st.thumb = th.toDataURL('image/jpeg', 0.8);
    if (LBS !== st) return; refreshSheet('label');
    lbShow('Loading the text reader…');
    const lines = await ocrRead(cv, f => { if (LBS === st) lbShow('Reading the label…', f); });
    if (LBS !== st) return;
    const res = labelParse(labelLayout(lines));
    if (!res.found.length) { st.busy = false; st.err = 'No calories or macros found. Try again closer, with the table filling the photo and the text level.'; refreshSheet('label'); return; }
    const done = st.onDone, thumb = st.thumb;
    closeSheet(sheetById('label'), true);
    done(res, thumb);
  } catch (e) {
    console.warn('label', e);
    if (LBS !== st) return;
    st.busy = false;
    st.err = e?.old ? 'This phone is too old for the text reader (it needs iOS 16.4 or newer). Type the numbers in instead.'
      : navigator.onLine === false ? 'The text reader is not on this device yet. Connect to the internet once, then try again.' : 'Could not read the photo. Try again.';
    refreshSheet('label');
  }
};
A.lbZoom = el => el.classList.toggle('big');

// the note on top of the food editor: the photo next to what was read, and what to check
function labelNote(r, thumb) {
  const miss = ['kcal', 'p', 'c', 'fat'].filter(k => r[k] == null).map(k => ({ kcal: 'calories', p: 'protein', c: 'carbs', fat: 'fat' })[k]);
  const per = r.per === 'serving' ? `per serving (${fmtG(r.serving)})` : r.per === '100ml' ? 'per 100 ml, saved as 100 g' : 'per 100 g';
  return `${thumb ? `<img class="lb-thumb" src="${thumb}" alt="Your photo of the label" data-a="lbZoom" title="Tap to enlarge">` : ''}<b>Read from your photo, ${per}.</b> Check each number against the label before saving.`
    + (miss.length ? `<br>Not found: ${miss.join(', ')}. Type ${miss.length > 1 ? 'them' : 'it'} in.` : '')
    + (r.mismatch ? `<br><span class="red">The macros add up to ${r.est} kcal, not ${r.kcal}. One number may be misread.</span>` : '')
    + (r.fromKj ? '<br>Calories worked out from kJ.' : '');
}
// a new food from the photo (picker chip), ending in the amount sheet like a scan
A.labelFood = () => openLabel((r, thumb) => openFoodEd(null, { pre: { serving: r.serving, servingName: r.per === 'serving' ? 'serving' : '', kcal: r.kcal, p: r.p, c: r.c, fat: r.fat, fib: r.fib }, src: labelNote(r, thumb), log: true }));
// fill in the food editor that is open (a new food, or a barcode Open Food Facts did not know)
A.feLabel = () => openLabel((r, thumb) => {
  if (!FE) return;
  const n1 = v => v != null ? nstr(v, 1) : '';
  Object.assign(FE, { unit: 'g', _serv: nstr(gOut(r.serving), 1), servingName: r.per === 'serving' ? 'serving' : '', _kcal: n1(r.kcal), _p: n1(r.p), _c: n1(r.c), _fat: n1(r.fat), _fib: n1(r.fib), _src: labelNote(r, thumb) });
  refreshSheet('foodEd');
});
