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
// the lines of text on the photo, each with its box; the baseline runs along the box's bottom edge.
// q keeps the four corners (top left, top right, bottom right, bottom left), to mark the photo with later.
async function ocrRead(canvas, onProg) {
  const p = await ocrInit(); ocrProg = onProg; onProg?.(0.05);
  try {
    const o = await p.ocr(canvas);
    return o.src.filter(s => s.text.trim()).map(s => {
      const xs = s.box.map(q => q[0]), ys = s.box.map(q => q[1]);
      return { t: s.text.trim(), x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), bl: { x0: s.box[3][0], y0: s.box[3][1], x1: s.box[2][0], y1: s.box[2][1] }, q: s.box.map(c => [c[0], c[1]]) };
    });
  } finally { ocrProg = null; }
}

// ---------- text lines back into table rows ----------
// A label is a table: the name on the left, the values far to the right, sometimes a name over two lines
// with its value in between. The reader returns each line with its box; rows are rebuilt from where the
// lines sit, after taking out the photo's tilt.
function labelLayout(words) {
  if (!words.length) return { rows: [], parts: [], segs: [], h: 10 };
  const mid = a => { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };
  const bls = words.map(w => w.bl).filter(b => b && b.x1 - b.x0 > 150);
  const slope = bls.length ? mid(bls.map(b => (b.y1 - b.y0) / (b.x1 - b.x0))) : 0, h = mid(words.map(w => w.y1 - w.y0)) || 10;
  const segs = words.map(w => ({ t: lbClean(w.t), x0: w.x0, x1: w.x1, yc: (w.y0 + w.y1) / 2 - slope * (w.x0 + w.x1) / 2, q: w.q })).sort((a, b) => a.yc - b.yc);
  const rows = [];
  for (const s of segs) {
    const r = rows[rows.length - 1];
    if (r && Math.abs(s.yc - r.yc) < h * 0.55) { r.ss.push(s); r.yc += (s.yc - r.yc) / r.ss.length; } else rows.push({ yc: s.yc, ss: [s] });
  }
  // parts: where each line of text starts in its row, so a number found in a row can be traced back to its line
  const parts = rows.map(r => { let o = 0; return r.ss.sort((a, b) => a.x0 - b.x0).map(s => { const p = { s, a: o }; o += s.t.length + 1; return p; }); });
  return { rows: parts.map(ps => ps.map(p => p.s.t).join(' ')), parts, segs, h };
}
// the line of text under character pos of a row, and where in that line: { s, i }
function lbSegAt(lay, row, pos) {
  for (const p of lay.parts?.[row] || []) if (pos >= p.a && pos < p.a + p.s.t.length) return { s: p.s, i: pos - p.a };
  return null;
}
// the same in text made of all the rows joined by one character
function lbSegAtJoined(lay, pos) {
  for (let r = 0; r < lay.rows.length; r++) { const n = lay.rows[r].length; if (pos < n) return lbSegAt(lay, r, pos); pos -= n + 1; }
  return null;
}
// a spot on the photo: n characters from where { s, i } points
const lbSpot = (w, n) => w && { s: w.s, i: w.i, n };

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
  let m = s.match(/(<\s*)?(\d{1,3}(?:\.\d{1,2})?)(\s*)(mg|µg|ug|mcg|%|kj|k\s?ca\S|g|9(?!\d))?/iu), base = 0;
  if (!m || m.index > 60 || LB_ANY.test(s.slice(0, m.index))) return null;
  if (m[2] === '9' && !m[4]) { // "g 46" read as "9 46": the unit comes first on some labels
    const b = m.index + m[0].length, n = s.slice(b).match(/^\s*(<\s*)?(\d{1,3}(?:\.\d{1,2})?)(\s*)(mg|µg|ug|mcg|%|kj|k\s?ca\S|g|9(?!\d))?/iu); if (n) { m = n; base = b; }
  }
  if (m[4] && !/^(g|9)$/i.test(m[4])) return null;
  // at: where the number starts in s; len: the number with its unit, to mark on the photo
  return { raw: m[2], unit: (m[4] || '').toLowerCase() === 'g' || m[4] === '9' && m[3] ? 'g' : '', lt: !!m[1], at: base + m.index + m[0].indexOf(m[2]), len: m[2].length + (m[4] ? m[3].length + m[4].length : 0) };
}
// What a value read from a photo may have been, most likely first: as read; without a g read as 9
// ("629" for "62g" or "6,2g"); with a decimal comma the reader dropped ("47" for "4,7", "10g" for "1,0g");
// and without a unit in front read as 9 ("94.7" for "g 4,7").
function lbCands(x, mods0 = 0) {
  const out = [], add = (v, mods) => { if (v <= 100 && !out.some(o => o.v === v)) out.push({ v, mods: mods + mods0, x }); }, s = x.raw;
  if (/^\d{1,2}\.\d\d$/.test(s) && +s >= 1) add(+s.slice(0, -1), 0); // "26.78": macros have one decimal, the last digit was the g
  add(+s, 0);
  if (!x.unit && /\d9$/.test(s)) { const t = s.slice(0, -1).replace(/\.$/, ''); add(+t, 1); if (/^\d{2,3}$/.test(t)) add(+t / 10, 2); }
  if (/^\d{2,3}$/.test(s)) add(+s / 10, 1);
  if (/^9\d/.test(s)) add(+s.slice(1), 1);
  return out;
}
// where a line names nutrient k, and not as an "of which" line: { i, n }, or null
function lbNameAt(t, key) {
  if (LB_SUB0.test(t)) return null;
  key.lastIndex = 0; let k;
  while ((k = key.exec(t))) { const at = k.index + k[1].length; if (!LB_SUB.test(t.slice(Math.max(0, at - 28), at).replace(/^.*\d/s, ''))) return { i: at, n: k[2].length }; }
  return null;
}
// the value after a name in rows of text; spot(row, pos) says where a character sits on the photo.
// w holds the spots of the value (v) and of the name (nm).
function lbFind(rows, key, spot = () => null) {
  for (let ri = 0; ri < rows.length; ri++) {
    const s = rows[ri]; key.lastIndex = 0; let k;
    while ((k = key.exec(s))) {
      const at = k.index + k[1].length, before = s.slice(Math.max(0, at - 28), at).replace(/^.*\d/s, '');
      if (LB_SUB.test(before)) continue; // "hvorav mettede fett", "saturated fat"
      const off = at + k[2].length, val = lbValue(s.slice(off));
      if (val) return { ...val, w: { v: lbSpot(spot(ri, off + val.at), val.len), nm: lbSpot(spot(ri, at), k[2].length) } };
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
  const first = l => { for (const v of (own.get(l) || []).sort((a, b) => a.x0 - b.x0)) { const x = lbValue(' ' + v.t); if (x) return { ...x, w: { v: { s: v, i: x.at - 1, n: x.len } } }; } return null; };
  for (const k of ['p', 'c', 'fat', 'fib']) for (const l of names) {
    const nm = lbNameAt(l.t, LB_KEY[k]); if (!nm) continue;
    let v = first(l);
    // "Kolhydrat/ Kulhydrat/" over "Angliavandeniai 54g": the next line goes on with the name and holds the value
    if (!v && !own.has(l)) {
      const next = names.find(n => n.yc > l.yc && n.yc - l.yc < 1.8 * h && Math.abs(n.x0 - l.x0) < 3 * h);
      if (next && !LB_ANY.test(next.t)) v = first(next);
    }
    if (v) { v.w.nm = { s: l, ...nm }; out[k] = v; break; }
  }
  return out;
}
// the calories, with where the number is: row, pos (in that row) and len
function lbEnergy(rows) {
  const ok = rows.map((t, row) => ({ t, row })).filter(r => !LB_REF.test(r.t));
  // the number is group g of match m: it ends the match (end), or no digit comes before it in the match
  const got = (r, m, g, end) => ({ kcal: +m[g].replace(/\s/g, ''), row: r.row, pos: m.index + (end ? m[0].length - m[g].length : m[0].indexOf(m[g])), len: m[g].length });
  for (const r of ok) { // "Energi kJ/kcal 1567/372"
    let m = r.t.match(/kj\s*[/|]\s*kcal\D{0,12}(\d{2,4})\s*[/|]\s*(\d{1,3})(?!\d)/i); if (m) return got(r, m, 2, true);
    m = r.t.match(/kcal\s*[/|]\s*kj\D{0,12}(\d{1,3})\s*[/|]\s*(\d{2,4})(?!\d)/i); if (m) return got(r, m, 1);
  }
  // "372 kcal"; not the kJ value in "kJ 268 kcal 64", where the unit comes first
  for (const r of ok) for (const m of r.t.matchAll(/(kj\W{0,3})?(\d{1,3}(?:\.\d)?)\s*k\s?(?:ca[l1iI|]|al(?![\p{L}]))/giu)) if (!m[1] || /\d\s*$/.test(r.t.slice(0, m.index))) return got(r, m, 2);
  for (const r of ok) { const m = r.t.match(/k\s?ca[l1iI|]\W{0,3}(\d{2,3})(?![\d.])/i); if (m) return got(r, m, 1, true); } // "kcal 482"
  for (const r of ok) { const m = r.t.match(/(\d{1,2}\s\d{3}|\d{2,4})\s*kj/i); if (m) { const o = got(r, m, 1); return { ...o, kcal: o.kcal / 4.184, fromKj: true, kj: o.kcal }; } }
  for (const r of ok) { const m = r.t.match(/calories\D{0,6}(\d{1,3})(?!\d)/i); if (m) return got(r, m, 1, true); }
  return {};
}
// a layout (or plain rows of text) in; values per 100 g, or per serving when the label only gives that, out,
// with what to double-check
function labelParse(lay) {
  if (Array.isArray(lay)) lay = { rows: lay.map(lbClean), segs: [], h: 10 };
  const rows = lay.rows, all = rows.join('\n'), geo = lbGeo(lay.segs, lay.h), flat = [rows.join(' ')];
  const e = lbEnergy(rows), r = { kcal: e.kcal != null ? Math.round(e.kcal) : null, fromKj: !!e.fromKj, kj: e.kj }, cand = {}, pick = {};
  const inRow = (ri, pos) => lbSegAt(lay, ri, pos), inAll = (ri, pos) => lbSegAtJoined(lay, pos);
  for (const k of ['p', 'c', 'fat', 'fib']) {
    // by position first, then on the same row, then across rows for labels written as running text
    const list = [];
    for (const [v, m] of [[geo[k], 0], [lbFind(rows, LB_KEY[k], inRow), 0.5], [lbFind(flat, LB_KEY[k], inAll), 1]]) if (v) for (const c of lbCands(v, m)) if (!list.some(o => o.v === c.v)) list.push(c);
    cand[k] = list; r[k] = list[0]?.v ?? null; pick[k] = list[0] || null;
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
      if (!best || mods < best.mods || mods === best.mods && e2 < best.e) best = { t, mods, e: e2, pk: { p, c, fat, fib: fib.x ? fib : null } };
    }
    if (best) { Object.assign(r, best.t); Object.assign(pick, best.pk); }
  }
  // one macro without its name (the reader missed it): the calories say what it should be; take a number
  // on the label that matches, else only suggest it
  const miss = ['p', 'c', 'fat'].filter(k => r[k] == null);
  if (r.kcal && miss.length === 1) {
    const k = miss[0], nums = [...all.matchAll(/(\d{1,3}(?:\.\d{1,2})?)\s*g(?![\p{L}])/giu)].map(m => ({ v: +m[1], raw: m[1], at: m.index, len: m[0].length }));
    let best = null;
    for (const fib of cand.fib.length ? cand.fib : [{ v: null }]) {
      const want = (r.kcal - est({ ...r, fib: fib.v, [k]: 0 })) / KC[k];
      if (want < 0 || want > 100) continue;
      // a small amount is too easy to match with the salt, so it is only suggested
      const hit = want < 2 ? null : nums.filter(n => Math.abs(n.v - want) <= want * 0.08).sort((a, b) => Math.abs(a.v - want) - Math.abs(b.v - want))[0];
      if (hit) { best = { hit, fib }; break; }
      if (!best) best = { want, fib };
    }
    if (best?.hit) {
      const h = best.hit;
      Object.assign(r, { [k]: h.v, fib: best.fib.v, guessed: k });
      pick[k] = { v: h.v, x: { raw: h.raw, w: { v: lbSpot(lbSegAtJoined(lay, h.at), h.len) } } }; pick.fib = best.fib.x ? best.fib : null;
    }
    else if (best) r.hint = { k, v: Math.round(best.want * 10) / 10 };
  }
  // where each number was read, to mark on the photo (w: { v, nm } spots), and the text read when it was taken
  // as something else ("47" taken as 4.7)
  r.where = {}; r.read = {};
  if (r.kcal != null && e.row != null) r.where.kcal = { v: lbSpot(lbSegAt(lay, e.row, e.pos), e.len) };
  for (const k of ['p', 'c', 'fat', 'fib']) {
    const x = r[k] != null && pick[k]?.v === r[k] ? pick[k].x : null; if (!x) continue;
    if (x.w) r.where[k] = x.w;
    if (+x.raw !== r[k]) r.read[k] = x.raw;
  }
  r.found = ['kcal', 'p', 'c', 'fat'].filter(k => r[k] != null);
  r.mismatch = !!(r.kcal && r.found.length === 4 && err(r) > tol());
  r.est = Math.round(est(r));
  return r;
}

// ---------- the photo, marked where each number was read ----------
// key, name, unit, the letter on the photo
const LB_ITEMS = [['kcal', 'Calories', 'kcal', 'K'], ['p', 'Protein', 'g', 'P'], ['c', 'Carbs', 'g', 'C'], ['fat', 'Fat', 'g', 'F'], ['fib', 'Fiber', 'g', 'Fi']];
const lbClr = k => k === 'fib' ? CLR.gold : CLR[k];
// the rough width of a character, in text heights, to find a number inside its line's box
const lbCw = ch => /[.,:;'|!iIl ]/.test(ch) ? 0.3 : /[mwMW%]/.test(ch) ? 0.85 : /[A-Z]/.test(ch) ? 0.68 : 0.55;
// the corners of a spot: the part of its line's box that holds those characters, a little padded
function lbQuad(sp) {
  const q = sp?.s?.q; if (!q || !sp.n) return null;
  const w = sp.s.t.split('').map(lbCw), upTo = n => w.slice(0, n).reduce((a, b) => a + b, 0), tot = upTo(w.length) || 1;
  const bw = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) || 1, bh = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]), pad = 0.2 * bh / bw;
  const fa = Math.max(0, upTo(sp.i) / tot - pad), fb = Math.min(1, upTo(sp.i + sp.n) / tot + pad);
  const L = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  return [L(q[0], q[1], fa), L(q[0], q[1], fb), L(q[3], q[2], fb), L(q[3], q[2], fa)];
}
// the part of the photo with the numbers, each number framed in its colour with its letter beside it, and its
// name framed with a dashed line; the rest a little darker. A JPEG data URL, or null when nothing can be marked.
function labelShot(cv, r) {
  const marks = [];
  for (const [k] of LB_ITEMS) {
    const w = r.where?.[k]; if (!w) continue;
    const v = lbQuad(w.v), nm = lbQuad(w.nm);
    if (v) marks.push({ k, q: v, val: true });
    if (nm) marks.push({ k, q: nm });
  }
  if (!marks.some(m => m.val)) return null;
  const W = cv.width, H = cv.height, xs = marks.flatMap(m => m.q.map(p => p[0])), ys = marks.flatMap(m => m.q.map(p => p[1]));
  const pad = 24 + 0.04 * Math.max(W, H);
  let x0 = Math.max(0, Math.min(...xs) - pad), x1 = Math.min(W, Math.max(...xs) + pad), y0 = Math.max(0, Math.min(...ys) - pad), y1 = Math.min(H, Math.max(...ys) + pad);
  // never a thin strip on a phone screen
  const grow = (a, b, want, max) => { const d = want - (b - a); if (d <= 0) return [a, b]; a -= d / 2; b += d / 2; if (a < 0) { b -= a; a = 0; } if (b > max) { a -= b - max; b = max; } return [Math.max(0, a), Math.min(max, b)]; };
  [y0, y1] = grow(y0, y1, (x1 - x0) * 0.5, H); [x0, x1] = grow(x0, x1, (y1 - y0) * 0.6, W);
  const k = Math.min(1.5, 1400 / (x1 - x0), 2000 / (y1 - y0)), ow = Math.round((x1 - x0) * k), oh = Math.round((y1 - y0) * k);
  const out = document.createElement('canvas'); out.width = ow; out.height = oh;
  const x = out.getContext('2d'), P = p => [(p[0] - x0) * k, (p[1] - y0) * k];
  const path = q => { x.beginPath(); q.map(P).forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); };
  const photo = () => x.drawImage(cv, x0, y0, x1 - x0, y1 - y0, 0, 0, ow, oh);
  // dim the rest less on a dark photo, so its text stays readable
  const t = document.createElement('canvas'); t.width = t.height = 24;
  const tx = t.getContext('2d', { willReadFrequently: true }); tx.drawImage(cv, x0, y0, x1 - x0, y1 - y0, 0, 0, 24, 24);
  const d = tx.getImageData(0, 0, 24, 24).data; let lum = 0; for (let i = 0; i < d.length; i += 4) lum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
  lum /= d.length / 4;
  photo(); x.fillStyle = `rgba(0,0,0,${(0.38 * Math.min(1, Math.max(0.25, (lum - 40) / 110))).toFixed(2)})`; x.fillRect(0, 0, ow, oh);
  for (const m of marks) { x.save(); path(m.q); x.clip(); photo(); x.restore(); }
  // sizes in screen points: the picture is shown about 360 wide and at most about 470 tall
  const u = Math.max(ow / 360, oh / 470), lw = 2 * u;
  x.lineJoin = 'round';
  for (const m of marks) {
    const w = m.val ? lw : lw * 0.75;
    path(m.q); x.setLineDash(m.val ? [] : [w * 2.5, w * 1.8]);
    x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = w + 2 * u; x.stroke();
    x.strokeStyle = lbClr(m.k); x.lineWidth = w; x.stroke();
  }
  x.setLineDash([]); x.textAlign = 'center'; x.textBaseline = 'middle';
  for (const m of marks.filter(m => m.val)) {
    const q = m.q.map(P), hgt = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]), rad = Math.min(12 * u, Math.max(7 * u, hgt * 0.55));
    const ly = (q[0][1] + q[3][1]) / 2, lx = (q[0][0] + q[3][0]) / 2, rx = (q[1][0] + q[2][0]) / 2, gap = rad + 3 * u;
    let cx = lx - gap; if (cx - rad < 0) cx = Math.min(ow - rad, rx + gap);
    const cy = Math.min(oh - rad, Math.max(rad, ly));
    x.beginPath(); x.arc(cx, cy, rad, 0, 2 * Math.PI); x.fillStyle = lbClr(m.k); x.fill();
    x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 1.5 * u; x.stroke();
    const l = _t(LB_ITEMS.find(i => i[0] === m.k)[3]);
    x.fillStyle = '#000'; x.font = `800 ${Math.round(rad * (l.length > 1 ? 0.95 : 1.2))}px "Inter Tight", system-ui, sans-serif`; x.fillText(l, cx, cy + rad * 0.05);
  }
  return out.toDataURL('image/jpeg', 0.85);
}

// ---------- the sheet: take or choose a photo, read it, check where each number was read, hand them on ----------
let LBS = null;
// onDone(result, marked photo as a data URL)
function openLabel(onDone) {
  LBS = { onDone, busy: false, msg: '', pct: 0 };
  ocrInit().catch(() => {}); // start loading the reader while the camera is up
  openSheet({ id: 'label', title: _t('Read nutrition label'), live: true, render: labelBody, cleanup: () => { LBS = null; } });
}
const lbPer = r => r.per === 'serving' ? _t`Per serving (${fmtG(r.serving)})` : r.per === '100ml' ? 'Per 100 ml' : 'Per 100 g';
// what was read, with the photo marked, before it goes into the food editor
function labelCheck(r) {
  const row = ([k, name, unit, l]) => {
    name = _t(name); l = _t(l);
    const v = r[k], note = v == null ? (r.hint?.k === k ? _t`About ${nstr(r.hint.v, 1)} g, from the calories. Type it in.` : '')
      : k === 'kcal' && r.fromKj ? _t`Worked out from ${Math.round(r.kj)} kJ` : r.read[k] != null ? _t`Read as “${esc(r.read[k])}”` : r.guessed === k ? _t('Its name was not found: the number that fits the calories') : '';
    return `<div class="lb-r"><i style="--c:${lbClr(k)}" aria-hidden="true">${l}</i><span class="grow">${name}${note ? `<span class="d">${note}</span>` : ''}</span><b class="num">${v != null ? `${nstr(v, 1)} ${unit}` : `<span class="muted">${_t`Not found`}</span>`}</b></div>`;
  };
  return `${LBS.shot ? `<div class="lb-shot" data-a="lbPan"><img src="${LBS.shot}" alt="${_t`Your photo, with each number marked where it was read`}"></div>
      <div class="muted xs mt8">${_t`Each number is framed where it was read, its name with a dashed line. Tap the photo to zoom.`}</div>`
      : `<div class="lb-prev"><img src="${LBS.thumb}" alt=""></div>`}
    <div class="lbl mt12">${lbPer(r)}</div>
    <div class="lb-read">${LB_ITEMS.filter(([k]) => k !== 'fib' || r.fib != null).map(row).join('')}</div>
    ${r.mismatch ? `<div class="warnline">${ic('warn', 'sm')}<span>${_t`The macros add up to ${r.est} kcal, not ${r.kcal}. One number may be misread.`}</span></div>` : ''}
    <button class="btn pri block mt16" data-a="lbUse">${_t`Use these numbers`}</button>
    <label class="btn block mt8">${ic('camera', 'sm')}${_t`Take a new photo`}<input type="file" accept="image/*" capture="environment" class="hide" data-ch="lbFile"></label>`;
}
function labelBody() {
  if (LBS?.res && !LBS.busy) return labelCheck(LBS.res);
  // the ring goes round until the reader starts, then follows how far it has read
  if (LBS?.busy) return `<div class="lb-prev ld-ph">${LBS.thumb ? `<img src="${LBS.thumb}" alt="">` : ''}${ldRing({ id: 'lb-ld', t0: LBS.t0, p: LBS.pct > 0 ? LBS.pct : null, label: _t('Reading the label') })}</div>
    <div class="lb-st" role="status"><span id="lb-msg">${esc(LBS.msg)}</span></div>`;
  return `<p class="muted sm" style="margin-top:0">${_t`Take a photo of the nutrition table. Fill the frame with it, keep the text level and avoid glare.`}</p>
    <label class="btn pri block">${ic('camera', 'sm')}${_t`Take photo`}<input type="file" accept="image/*" capture="environment" class="hide" data-ch="lbFile"></label>
    <label class="btn block mt8">${ic('image', 'sm')}${_t`Choose a photo`}<input type="file" accept="image/*" class="hide" data-ch="lbFile"></label>
    ${LBS?.err ? `<div class="warnline mt12">${ic('warn', 'sm')}<span>${esc(LBS.err)}</span></div>` : ''}
    <div class="muted xs mt12">${_t`Read on this device. The photo is not uploaded or saved.`}</div>`;
}
function lbShow(msg, pct) {
  if (!LBS) return; LBS.msg = msg; if (pct != null) LBS.pct = pct;
  const m = $('#lb-msg'); if (m) m.textContent = msg; if (LBS.pct > 0) ldSet($('#lb-ld'), LBS.pct);
}
C.lbFile = async el => {
  const file = el.files?.[0], st = LBS; el.value = ''; if (!file || !st || st.busy) return;
  st.busy = true; st.err = ''; st.res = null; st.shot = null; st.msg = _t('Getting the photo ready'); st.pct = 0; st.t0 = performance.now(); refreshSheet('label');
  try {
    const cv = await labelCanvas(file);
    const th = document.createElement('canvas'), k = Math.min(1, 900 / cv.width); th.width = Math.round(cv.width * k); th.height = Math.round(cv.height * k);
    th.getContext('2d').drawImage(cv, 0, 0, th.width, th.height); st.thumb = th.toDataURL('image/jpeg', 0.8);
    if (LBS !== st) return; refreshSheet('label');
    lbShow(_t('Loading the text reader…'));
    const lines = await ocrRead(cv, f => { if (LBS === st) lbShow(_t('Reading the label…'), f); });
    if (LBS !== st) return;
    const res = labelParse(labelLayout(lines));
    if (!res.found.length) { st.busy = false; st.err = _t('No calories or macros found. Try again closer, with the table filling the photo and the text level.'); refreshSheet('label'); return; }
    try { st.shot = labelShot(cv, res); } catch (e) { console.warn('label marks', e); }
    st.res = res; st.busy = false; refreshSheet('label');
  } catch (e) {
    console.warn('label', e);
    if (LBS !== st) return;
    st.busy = false;
    st.err = e?.old ? _t('This phone is too old for the text reader (it needs iOS 16.4 or newer). Type the numbers in instead.')
      : navigator.onLine === false ? _t('The text reader is not on this device yet. Connect to the internet once, then try again.') : _t('Could not read the photo. Try again.');
    refreshSheet('label');
  }
};
A.lbUse = () => {
  const st = LBS; if (!st?.res || st.busy) return;
  closeSheet(sheetById('label'), true);
  st.res.marked = !!st.shot; st.onDone(st.res, st.shot || st.thumb);
};
// zoom in on the place tapped, and pan with a finger; tap again to see all of it
A.lbPan = (el, e) => {
  const img = el.querySelector('img'); if (!img) return;
  const b = img.getBoundingClientRect(), fx = e?.clientX ? (e.clientX - b.left) / b.width : 0.5, fy = e?.clientY ? (e.clientY - b.top) / b.height : 0.5;
  if (el.classList.toggle('zoom')) { el.scrollLeft = fx * img.offsetWidth - el.clientWidth / 2; el.scrollTop = fy * img.offsetHeight - el.clientHeight / 2; }
};
A.lbZoom = el => el.classList.toggle('big');

// the note on top of the food editor: the photo next to what was read, and what to check
function labelNote(r, thumb) {
  const miss = ['kcal', 'p', 'c', 'fat'].filter(k => r[k] == null).map(k => _t({ kcal: 'calories', p: 'protein', c: 'carbs', fat: 'fat' }[k]));
  const per = r.per === 'serving' ? _t`per serving (${fmtG(r.serving)})` : r.per === '100ml' ? _t('per 100 ml, saved as 100 g') : 'per 100 g';
  return `${thumb ? `<img class="lb-thumb" src="${thumb}" alt="${_t`Your photo of the label, marked where each number was read`}" data-a="lbZoom" title="${_t`Tap to enlarge`}">` : ''}<b>${_t`Read from your photo, ${per}.`}</b> ${r.marked ? _t('Tap the photo to see where each number was read.') : _t('Check each number against the label before saving.')}`
    + (miss.length ? `<br>${_t`Not found: ${miss.join(', ')}. Type ${miss.length > 1 ? _t('them') : _t('it')} in.`}` : '')
    + (r.mismatch ? `<br><span class="red">${_t`The macros add up to ${r.est} kcal, not ${r.kcal}. One number may be misread.`}</span>` : '')
    + (r.fromKj ? `<br>${_t`Calories worked out from kJ.`}` : '');
}
// a new food from the photo (picker chip), ending in the amount sheet like a scan
A.labelFood = () => openLabel((r, thumb) => openFoodEd(null, { pre: { serving: r.serving, servingName: r.per === 'serving' ? _t('serving') : '', kcal: r.kcal, p: r.p, c: r.c, fat: r.fat, fib: r.fib }, src: labelNote(r, thumb), log: true }));
// fill in the food editor that is open (a new food, or a barcode Open Food Facts did not know)
A.feLabel = () => openLabel((r, thumb) => {
  if (!FE) return;
  const n1 = v => v != null ? nstr(v, 1) : '';
  Object.assign(FE, { unit: 'g', _serv: nstr(gOut(r.serving), 1), servingName: r.per === 'serving' ? _t('serving') : '', _kcal: n1(r.kcal), _p: n1(r.p), _c: n1(r.c), _fat: n1(r.fat), _fib: n1(r.fib), _src: labelNote(r, thumb) });
  feBase(); refreshSheet('foodEd');
});
