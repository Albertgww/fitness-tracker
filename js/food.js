'use strict';
/* Fitness tracker · Food: the picker (search, favorites, meals), logging sheets, food and meal editors */

function srvLabel(f) {
  if (f.kind === 'recipe') return f.portions > 1 ? _t`1 portion (${fmtG(f.serving)})` : _t`whole (${fmtG(f.serving)})`;
  if (f.unit === 'unit') return `1 ${srvN(f.servingName || 'unit')}${f.gPerUnit ? ` (${fmtG(f.gPerUnit)})` : ''}`;
  return f.servingName ? `1 ${srvN(f.servingName)} (${fmtG(f.serving)})` : fmtG(f.serving);
}
// plural for serving names: 2 eggs, 2 slices, but 2 tbsp. Norwegian has no such rule: 2 porsjoner, and 2 egg.
const srvPl = (n, name) => LANG !== 'en' ? (n > 1 && name === _t('serving') ? _t('servings') : name) : n <= 1 || /s$|(^|\s)(tbsp|tsp|whole|ml|oz|g)$/i.test(name) ? name : name + 's';
const srvShort = f => srvN(f.kind === 'recipe' ? (f.portions > 1 ? 'portion' : 'whole') : (f.servingName || 'serving'));
// ---------- checked by you ----------
// A food saved in the food editor gets a check (chk): you typed or checked its numbers yourself. A meal has one
// when every ingredient has. None for examples, food logged before, or a product a meal photo saved straight
// from Open Food Facts: open it and save it to check it. Foods from before the check got it once, in migrate().
function foodChk(f) {
  if (!f || f.logged) return false;
  if (f.kind === 'recipe') { const fm = foodMap(); return !!f.items?.length && f.items.every(it => it.foodId && fm.get(it.foodId)?.chk); }
  return !!f.chk;
}
const CHK = () => `<span class="okc" role="img" aria-label="${_t`Checked by you`}" title="${_t`Checked by you`}">${ic('check')}</span>`;
const foodItem = (f, ctx) => `<div class="fi"><button class="main" data-a="pickFood" data-id="${esc(f.id)}" data-ctx="${ctx}"><span class="t">${esc(f.name)}${foodChk(f) ? CHK() : ''}${f.kind === 'recipe' ? `<span class="tag">${_t`Meal`}</span>` : ''}${f.seed ? `<span class="tag">${_t`Example`}</span>` : ''}${f.logged ? `<span class="tag">${_t`Logged`}</span>` : ''}</span><span class="s num">${_t`${esc(srvLabel(f))} · ${Math.round(f.kcal)} kcal · P ${r0(f.p)} C ${r0(f.c)} F ${r0(f.fat)}`}</span></button>${f.logged ? '' : `<button class="star ${f.fav ? 'on' : ''}" data-a="favFood" data-id="${f.id}" aria-label="${_t`Favorite ${esc(f.name)}`}" aria-pressed="${!!f.fav}">${ic('star', f.fav ? 'fill' : '')}</button>`}</div>`;

// ---------- food logged before that is not a saved food ----------
// Quick adds with a name, AI estimates ("Cooked rice · 190 g") and entries of a food since deleted. Each one can
// be found by search and logged again, from its newest entry. Keyed "L:" + its name; never saved as a food.
const LOG_G = /^(.*\S)\s*·\s*(\d+(?:[.,]\d+)?)\s*(g|oz)$/;
const loggedFoods = memo(() => {
  const fm = foodMap(), saved = new Set(S.foods.filter(f => !f.hidden).map(f => f.name.trim().toLowerCase())), out = new Map();
  for (const e of [...S.entries].sort((a, b) => (b.ts || 0) - (a.ts || 0))) {
    const f0 = e.foodId && fm.get(e.foodId); if (f0 && !f0.hidden) continue;
    let name = String(e.name || '').trim(), f = null;
    if (e.mode === 'quick') {
      const m = name.match(LOG_G), g = m ? parseFloat(m[2].replace(',', '.')) * (m[3] === 'oz' ? OZ : 1) : 0;
      if (m) name = m[1];
      if (g > 0) f = { ...entryFood({ ...e, mode: 'g', amt: g }), servingName: '', lastMode: 'g', lastAmt: g };
      else if (!m && name && name !== QUICK) f = { ...entryFood({ ...e, mode: 'srv', amt: 1 }), lastMode: 'srv', lastAmt: 1 };
    } else if (e.amt > 0) f = { ...entryFood(e), ...(e.mode === 'g' ? { servingName: '' } : {}), lastMode: e.mode === 'g' ? 'g' : 'srv', lastAmt: e.amt };
    const key = 'L:' + name.toLowerCase();
    if (!f || !(f.kcal > 0) || saved.has(name.toLowerCase()) || out.has(key)) continue;
    out.set(key, { ...f, id: key, name, kind: 'food', logged: true, last: e.ts || 0 });
  }
  return out;
});
const nameHas = toks => f => { const n = f.name.toLowerCase(); return toks.every(t => n.includes(t)); };
const listCard = (h, l, ctx) => `<div class="sec-h" style="margin-top:18px"><span class="cap">${h}</span></div><div class="card list-card">${l.map(f => foodItem(f, ctx)).join('')}</div>`;
// ctx: pick (log it), ing (a meal's ingredient), mp (what went in, for AI: only food with a weight)
function foodList(q, segv, ctx) {
  let fs = S.foods.filter(f => !f.hidden);
  if (ctx === 'ing') fs = fs.filter(f => f.kind !== 'recipe');
  if (ctx === 'mp') fs = fs.filter(f => gPerServ(f) > 0);
  if (segv === 'fav') fs = fs.filter(f => f.fav);
  if (segv === 'meals') fs = fs.filter(f => f.kind === 'recipe');
  const toks = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (toks.length) fs = fs.filter(nameHas(toks));
  // a search also finds food logged before, newest first; for AI, the newest also show without a search
  let logged = segv === 'all' && (toks.length || ctx === 'mp') ? [...loggedFoods().values()].filter(nameHas(toks)) : [];
  if (ctx === 'mp') logged = logged.filter(f => gPerServ(f) > 0);
  logged = logged.sort((a, b) => b.last - a.last).slice(0, toks.length ? 20 : 8);
  const rank = (a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || (b.last || 0) - (a.last || 0) || a.name.localeCompare(b.name);
  const create = `<button class="btn" data-a="${segv === 'meals' ? 'newRecipe' : 'newFood'}" data-v="${esc(q)}">${ic('plus', 'sm')}${segv === 'meals' ? _t('New meal') : q ? _t`Create “${esc(q)}”` : _t('New food')}</button>`;
  if (!fs.length && !logged.length) return `<div class="card empty-state">${q ? _t`No food matches “${esc(q)}”.` : segv === 'fav' ? _t('Tap the star on a food to make it a favorite.') : segv === 'meals' ? _t('Combine foods into a reusable meal.') : _t('No foods yet.')}${ctx === 'mp' ? '' : `<div class="mt12">${create}</div>`}</div>`;
  const old = logged.length ? listCard(_t('Logged before'), logged, ctx) : '';
  if (toks.length || segv !== 'all') return (fs.length ? `<div class="card list-card">${fs.sort(rank).map(f => foodItem(f, ctx)).join('')}</div>` : '') + old
    + (!fs.length && ctx !== 'mp' ? `<div class="mt12">${create}</div>` : '');
  const recent = fs.filter(f => f.last).sort((a, b) => b.last - a.last).slice(0, 6), seen = new Set(recent.map(f => f.id));
  const favs = fs.filter(f => f.fav && !seen.has(f.id)).sort(rank); favs.forEach(f => seen.add(f.id));
  const rest = fs.filter(f => !seen.has(f.id)).sort((a, b) => a.name.localeCompare(b.name));
  return [[_t('Recent'), recent], [_t('Favorites'), favs]].filter(x => x[1].length).map(([h, l]) => listCard(h, l, ctx)).join('') + old + (rest.length ? listCard(_t('All foods'), rest, ctx) : '');
}
A.favFood = el => {
  const f = foodMap().get(el.dataset.id); if (!f) return;
  put('foods', { ...f, fav: !f.fav });
  const on = !f.fav; el.classList.toggle('on', on); el.setAttribute('aria-pressed', on); el.innerHTML = ic('star', on ? 'fill' : '');
};
A.pickFood = el => {
  const f = foodMap().get(el.dataset.id) || loggedFoods().get(el.dataset.id); if (!f) return;
  const ctx = el.dataset.ctx, pk = sheetById('picker');
  if (ctx === 'mp') return mpPick(f);
  if (ctx === 'ing') return openAmount({ food: f, ing: pk?.P?.ing });
  if (ctx === 'pick' && pk) return openAmount({ food: f, date: pk.P.date, slot: pk.P.slot, picker: true });
  openAmount({ food: f, date: selDate(), slot: guessSlot() });
};

// ---------- picker (Add to a meal slot, pick a recipe ingredient, or pick what went in for AI) ----------
function openPicker(o) {
  const ctx = o.ing ? 'ing' : o.mp ? 'mp' : 'pick';
  openSheet({
    id: 'picker', full: true, title: o.ing ? _t('Add ingredient') : o.mp ? _t('What went in') : _t`Add to ${slotName(o.slot)}`, live: true, P: { q: '', seg: 'all', ...o, ctx },
    render: s => `<div class="search"><input id="pk-q" class="in" type="search" placeholder="${ctx === 'mp' ? _t('Search what you have eaten before') : _t('Search foods')}" data-on="pickQ" autocomplete="off" enterkeyhint="search" aria-label="${_t`Search foods`}" value="${esc(s.P.q)}">${ic('search', 'sm')}</div>
      ${ctx === 'mp' ? '' : `<div class="pk-add">${(o.ing ? [['scanFood', 'barcode', _t('Barcode')], ['labelFood', 'camera', _t('Label')], ['newFood', 'plus', _t('New food')]]
        : [['scanFood', 'barcode', _t('Barcode')], ['labelFood', 'camera', _t('Label')], ['mealPhoto', 'spark', _t('AI')], ['quickAdd', 'zap', _t('Quick add')], ['newFood', 'plus', _t('New food')], ['newRecipe', 'plus', _t('New meal')]])
        .map(([a, i, l]) => `<button data-a="${a}"${a === 'mealPhoto' || a === 'quickAdd' ? ` data-v="${esc(o.slot)}"` : ''}>${ic(i, 'sm')}<span>${l}</span></button>`).join('')}</div>`}
      ${o.ing ? '' : seg('pickSeg', [['all', _t('All')], ['fav', _t('Favorites')], ['meals', _t('Meals')]], s.P.seg, 'sm')}
      <div id="pk-list" class="mt8">${foodList(s.P.q, s.P.seg, ctx)}</div>`,
    focus: finePointer() ? '#pk-q' : null
  });
}
I.pickQ = el => { const s = sheetById('picker'); if (!s) return; s.P.q = el.value; $('#pk-list').innerHTML = foodList(el.value, s.P.seg, s.P.ctx); };
A.pickSeg = el => { const s = sheetById('picker'); if (!s) return; s.P.seg = el.dataset.v; refreshSheet('picker'); };

// ---------- amount sheet: log, edit an entry, or add an ingredient ----------
let AM = null;
function openAmount(o) {
  const f = o.food, canG = !!gPerServ(f);
  let mode, amt;
  if (o.entry) { mode = o.entry.mode; amt = o.entry.amt; }
  else if (o.ing) { mode = canG ? 'g' : 'srv'; amt = mode === 'g' ? (f.unit === 'g' ? f.serving : f.gPerUnit) : 1; }
  else if (f.lastMode && f.lastAmt > 0 && (f.lastMode === 'srv' || canG)) { mode = f.lastMode; amt = f.lastAmt; }
  else { mode = canG && f.unit === 'g' ? 'g' : 'srv'; amt = mode === 'g' ? f.serving : 1; }
  if (mode === 'g' && !canG) { mode = 'srv'; amt = 1; }
  AM = { ...o, mode, amt, slot: o.slot || o.entry?.slot || guessSlot(), date: o.date || o.entry?.date || selDate() };
  openSheet({ id: 'amount', title: f.name, render: amountBody, focus: finePointer() ? '#am-in' : null });
}
function amShown() { return AM.mode === 'g' ? nstr(gOut(AM.amt), foodU() === 'oz' ? 2 : 0) : nstr(AM.amt, 2); }
function amPresets(f) {
  const out = [], canG = !!gPerServ(f), name = srvShort(f);
  if (f.lastAmt > 0 && !AM.entry && (f.lastMode === 'srv' || canG)) out.push([_t`Last ${f.lastMode === 'g' ? fmtG(f.lastAmt) : nstr(f.lastAmt) + ' ' + srvPl(f.lastAmt, name)}`, f.lastAmt, f.lastMode]);
  for (const k of [0.5, 1, 2]) out.push([`${k === 0.5 ? '½' : k} ${srvPl(k, name)}`, k, 'srv']);
  if (canG) for (const g of (foodU() === 'oz' ? [2, 4, 8].map(x => x * OZ) : [100, 150, 200])) out.push([fmtG(g), g, 'g']);
  return out;
}
function amPrev() {
  const n = scaleFood(AM.food, AM.amt || 0, AM.mode) || { kcal: 0, p: 0, c: 0, fat: 0 };
  const g = amtGrams(AM.food, AM.amt || 0, AM.mode);
  return `<div class="macro4 num"><div><b>${Math.round(n.kcal)}</b><span>kcal</span></div><div style="--c:${CLR.p}"><b>${r1(n.p)}</b><span>protein</span></div><div style="--c:${CLR.c}"><b>${r1(n.c)}</b><span>${_t`carbs`}</span></div><div style="--c:${CLR.fat}"><b>${r1(n.fat)}</b><span>${_t`fat`}</span></div></div>${AM.mode === 'srv' && g ? `<div class="muted sm mt8">≈ ${fmtG(g)}</div>` : ''}`;
}
function amountBody() {
  const f = AM.food, canG = !!gPerServ(f);
  return `<div class="muted sm mb12">${_t`${esc(srvLabel(f))} · ${Math.round(f.kcal)} kcal per serving`}${foodChk(f) ? ` · <span class="okc-t">${ic('check')}${_t`Checked by you`}</span>` : ''}</div>
    ${AM.ing ? '' : slotChips(AM.slot, 'amSlot')}
    <div class="am-row"><div class="unit-in grow">${numIn('am-in', amShown(), { dec: 1, cls: 'xl', on: 'amIn', enter: 'amSave', label: _t('Amount') })}<span class="u">${AM.mode === 'g' ? foodU() : esc(srvShort(f))}</span></div>
    ${canG ? seg('amMode', [['g', foodU()], ['srv', _t('srv')]], AM.mode, 'w-auto') : ''}</div>
    <div class="chips">${amPresets(f).map(([l, v, m]) => `<button class="chip" data-a="amPreset" data-v="${v}" data-m="${m}">${esc(l)}</button>`).join('')}</div>
    <div id="am-prev">${amPrev()}</div>
    <div class="row am-go">${AM.entry ? `<button class="btn danger" data-a="amDel" aria-label="${_t`Delete entry`}">${ic('trash', 'sm')}</button>` : ''}<button class="btn pri grow" data-a="amSave">${AM.entry ? _t('Save') : AM.ing ? _t('Add ingredient') : _t`Add to ${esc(slotName(AM.slot))}`}</button></div>
    ${!AM.ing && f.id && !f.logged ? `<div class="row center"><button class="link muted mt8" data-a="editFood" data-id="${f.id}">${ic('edit', 'xs')}${f.kind === 'recipe' ? _t('Edit meal') : _t('Edit food')}</button></div>` : ''}`;
}
I.amIn = el => { const v = num(el.value); AM.amt = Number.isFinite(v) && v > 0 ? (AM.mode === 'g' ? gIn(v) : v) : 0; $('#am-prev').innerHTML = amPrev(); };
A.amSlot = el => { AM.slot = el.dataset.v; pickChip(el); const b = $('[data-a="amSave"]', sheetById('amount')?.el); if (b && !AM.entry) b.textContent = _t`Add to ${slotName(AM.slot)}`; };
A.amMode = el => {
  const m = el.dataset.v, g = gPerServ(AM.food); if (m === AM.mode || !g) return;
  AM.amt = m === 'srv' ? AM.amt / g : AM.amt * g; AM.mode = m; refreshSheet('amount');
};
A.amPreset = el => { AM.mode = el.dataset.m; AM.amt = +el.dataset.v; refreshSheet('amount'); };
A.amSave = () => {
  if (!(AM.amt > 0)) { shake($('#am-in')); return; }
  const f = AM.food;
  if (AM.ing) { const cb = AM.ing; closeSheet(sheetById('amount'), true); closeSheet(sheetById('picker'), true); cb({ foodId: f.logged ? null : f.id, amt: AM.amt, mode: AM.mode, snap: { ...f } }); return; }
  if (AM.entry) {
    const old = AM.entry, n = makeEntry(f, AM.amt, AM.mode, old.date, AM.slot);
    put('entries', { ...old, ...n, id: old.id, ts: old.ts, foodId: old.foodId, name: old.name });
    closeSheet(sheetById('amount'), true); refreshAll(); toast(_t('Entry updated')); return;
  }
  const e = makeEntry(f, AM.amt, AM.mode, AM.date, AM.slot);
  if (f.id && !f.logged) put('foods', { ...f, last: Date.now(), lastAmt: AM.amt, lastMode: AM.mode, used: (f.used || 0) + 1 });
  closeSheet(sheetById('amount'), true); closeSheet(sheetById('picker'), true);
  undoable(_t`Added ${esc(f.name)} to ${esc(slotName(AM.slot))}${AM.date !== today() ? ' · ' + dayLabel(AM.date) : ''}`, () => put('entries', e), () => del('entries', e.id));
};
A.amDel = () => { const e = AM.entry; closeSheet(sheetById('amount'), true); undoable(_t`Deleted ${esc(entN(e))}`, () => del('entries', e.id), () => put('entries', e)); };

// ---------- quick add (raw macros) ----------
let QA = null;
function openQuick(o = {}) {
  const e = o.entry;
  QA = { slot: e?.slot || o.slot || guessSlot(), date: e?.date || o.date || selDate(), entry: e };
  const v = k => e ? nstr(e[k], 1) : '';
  openSheet({
    id: 'quick', title: e ? _t('Edit quick add') : _t('Quick add'), render: () => `${slotChips(QA.slot, 'qaSlot')}
    <label class="fld"><span>${_t`Label (optional)`}</span><input id="qa-name" class="in" value="${esc(e && e.name !== QUICK ? e.name : '')}" placeholder="${_t`Quick add`}" autocomplete="off" enterkeyhint="next"></label>
    <div class="f3">
      <label class="fld"><span>Protein</span>${unitIn('qa-p', v('p'), 'g', { dec: 1, on: 'qaIn', label: _t('Protein grams') })}</label>
      <label class="fld"><span>${_t`Carbs`}</span>${unitIn('qa-c', v('c'), 'g', { dec: 1, on: 'qaIn', label: _t('Carb grams') })}</label>
      <label class="fld"><span>${_t`Fat`}</span>${unitIn('qa-f', v('fat'), 'g', { dec: 1, on: 'qaIn', label: _t('Fat grams') })}</label>
    </div>
    <label class="fld"><span>${_t`Calories (blank = from macros)`}</span>${unitIn('qa-k', e ? Math.round(e.kcal) : '', 'kcal', { on: 'qaIn', enter: 'qaSave', ph: 'auto', label: _t('Calories') })}</label>
    <div id="qa-prev" class="muted sm">${qaPrev()}</div>
    <div class="row mt16">${e ? `<button class="btn danger" data-a="amDelQ" aria-label="${_t`Delete entry`}">${ic('trash', 'sm')}</button>` : ''}<button class="btn pri grow" data-a="qaSave">${e ? _t('Save') : _t('Add')}</button></div>`,
    focus: finePointer() ? '#qa-p' : null
  });
}
function qaVals() {
  const g = id => { const v = num($(id)?.value); return Number.isFinite(v) && v > 0 ? v : 0; };
  const p = g('#qa-p'), c = g('#qa-c'), f = g('#qa-f'), k = num($('#qa-k')?.value);
  return { p, c, fat: f, kcal: Number.isFinite(k) && k > 0 ? k : p * 4 + c * 4 + f * 9, auto: !(Number.isFinite(k) && k > 0) };
}
function qaPrev() { if (!$('#qa-p')) return QA.entry ? '' : _t('Calories are worked out from the macros (4 / 4 / 9 kcal per gram) when left blank.'); const v = qaVals(); return v.auto ? _t`= ${Math.round(v.kcal)} kcal from macros` : ''; }
I.qaIn = () => { $('#qa-prev').textContent = qaPrev(); };
A.qaSlot = el => { QA.slot = el.dataset.v; pickChip(el); };
A.qaSave = () => {
  const v = qaVals(); if (!(v.kcal > 0)) { shake($('#qa-k')); toast(_t('Enter calories or macros')); return; }
  const name = $('#qa-name').value.trim() || QUICK;
  const rec = { id: QA.entry?.id || uid(), date: QA.date, slot: QA.slot, foodId: null, name, amt: 1, mode: 'quick', kcal: r1(v.kcal), p: r1(v.p), c: r1(v.c), fat: r1(v.fat), fib: 0, ts: QA.entry?.ts || Date.now() };
  closeSheet(sheetById('quick'), true); closeSheet(sheetById('picker'), true);
  if (QA.entry) { put('entries', rec); refreshAll(); toast(_t('Entry updated')); }
  else undoable(_t`Added ${Math.round(rec.kcal)} kcal to ${esc(slotName(rec.slot))}`, () => put('entries', rec), () => del('entries', rec.id));
};
A.amDelQ = () => { const e = QA.entry; closeSheet(sheetById('quick'), true); undoable(_t`Deleted ${esc(entN(e))}`, () => del('entries', e.id), () => put('entries', e)); };

// ---------- food editor ----------
let FE = null;
A.newFood = el => openFoodEd(null, { name: el?.dataset?.v || '' });
A.editFood = el => { const f = foodMap().get(el.dataset.id); if (!f) return; closeSheet(sheetById('amount'), true); f.kind === 'recipe' ? openRecipe(f) : openFoodEd(f); };
// o.pre fills in a new food (from a scan), o.src is a note shown on top, o.log opens the amount sheet after saving
function openFoodEd(f, o = {}) {
  const shownServ = x => x.unit === 'g' ? nstr(gOut(x.serving), 1) : nstr(x.serving, 2), n1 = v => v != null ? nstr(v, 1) : '';
  const b = f || { id: 'f-' + uid(), kind: 'food', name: o.name || '', unit: 'g', serving: 100, servingName: '', gPerUnit: null, fav: false, ...o.pre };
  FE = { ...b, _serv: shownServ(b), _gpu: b.gPerUnit ? nstr(gOut(b.gPerUnit), 1) : '', _kcal: n1(b.kcal), _p: n1(b.p), _c: n1(b.c), _fat: n1(b.fat), _fib: b.fib ? nstr(b.fib, 1) : '', _bc: b.barcode || '', _src: o.src || '', _log: !!o.log };
  feBase();
  openSheet({ id: 'foodEd', title: f ? _t('Edit food') : _t('New food'), render: foodEdBody, focus: f || b.name || !finePointer() ? null : '#fe-name' });
}
// ---------- the macros follow the serving size ----------
// A new serving scales the macros that were set for the old one (80 g to 100 g: × 1.25). It always scales from the
// numbers as they were before the serving changed, so typing 1, 10, 100 ends right. "Keep the old numbers" undoes
// it, for a serving that was only mistyped. Typing a macro, Read label, a barcode fill or a unit switch starts again
// from what is there then.
const FE_M = [['_kcal', 'fe-k'], ['_p', 'fe-p'], ['_c', 'fe-c'], ['_fat', 'fe-f'], ['_fib', 'fe-fib']];
function feBase() {
  if (!FE) return;
  FE._base = { serv: num(FE._serv), raw: Object.fromEntries(FE_M.map(([k]) => [k, FE[k] ?? ''])) }; FE._scl = null;
  const n = $('#fe-scl'); if (n) n.innerHTML = '';
}
function feScale() {
  const b = FE._base, s = num(FE._serv); if (!b || !(b.serv > 0) || !(s > 0)) return;
  if (!FE_M.some(([k]) => num(b.raw[k]) > 0)) return; // no macros yet
  for (const [k, id] of FE_M) {
    const v = num(b.raw[k]); if (!Number.isFinite(v)) continue; // a blank stays blank: calories then come from the macros
    FE[k] = s === b.serv ? b.raw[k] : nstr(v * s / b.serv, 1);
    const el = $('#' + id); if (el) el.value = FE[k];
  }
  FE._scl = s === b.serv ? null : { from: b.serv, to: s };
  const n = $('#fe-scl'); if (n) n.innerHTML = feSclHtml();
}
const feAmt = x => FE.unit === 'g' ? `${nstr(x, 1)} ${foodU()}` : `${nstr(x, 2)} ${esc(srvPl(x, srvN(FE.servingName || 'unit')))}`;
const feSclHtml = () => FE?._scl ? `<span>${_t`Macros changed to match ${feAmt(FE._scl.to)}. They were for ${feAmt(FE._scl.from)}.`}</span><button class="link" data-a="feKeep">${_t`Keep the old numbers`}</button>` : '';
A.feKeep = () => {
  const b = FE?._base; if (!b) return;
  for (const [k] of FE_M) FE[k] = b.raw[k];
  feBase(); refreshSheet('foodEd'); toast(_t('Macros kept as they were'));
};
function foodEdBody() {
  const u = FE.unit === 'g' ? foodU() : (FE.servingName || 'unit');
  return `${FE._src ? `<div class="src-note">${FE._src}</div>` : ''}<label class="fld"><span>${_t`Name`}</span><input id="fe-name" class="in" value="${esc(FE.name)}" data-on="fe" data-k="name" autocomplete="off" placeholder="${_t`e.g. Cottage cheese`}"></label>
    <div class="lbl">${_t`Serving`}</div>
    <div class="row"><div class="grow">${unitIn('fe-serv', FE._serv, FE.unit === 'g' ? foodU() : _t('unit'), { dec: 1, on: 'fe', attrs: 'data-k="_serv"', label: _t('Serving size') })}</div>${seg('feUnit', [['g', foodU()], ['unit', _t('unit')]], FE.unit, 'w-auto')}</div>
    <div class="fe-scl" id="fe-scl" role="status">${feSclHtml()}</div>
    <div class="f2 mt12">
      <label class="fld"><span>${_t`Serving name (optional)`}</span><input id="fe-sn" class="in" value="${esc(FE.servingName || '')}" data-on="fe" data-k="servingName" placeholder="${FE.unit === 'g' ? _t('scoop, tbsp') : _t('egg, slice')}" autocomplete="off"></label>
      ${FE.unit === 'unit' ? `<label class="fld"><span>${_t`Weight of one (optional)`}</span>${unitIn('fe-gpu', FE._gpu, foodU(), { dec: 1, on: 'fe', attrs: 'data-k="_gpu"', label: _t('Weight of one unit') })}</label>` : '<span></span>'}
    </div>
    <div class="row between lbl-row"><div class="lbl">${_t`Per serving`}</div><button class="chip sm" data-a="feLabel">${ic('camera', 'sm')}${_t`Read label`}</button></div>
    <div class="f3">
      <label class="fld"><span>Protein</span>${unitIn('fe-p', FE._p, 'g', { dec: 1, on: 'fe', attrs: 'data-k="_p"', label: 'Protein' })}</label>
      <label class="fld"><span>${_t`Carbs`}</span>${unitIn('fe-c', FE._c, 'g', { dec: 1, on: 'fe', attrs: 'data-k="_c"', label: _t('Carbs') })}</label>
      <label class="fld"><span>${_t`Fat`}</span>${unitIn('fe-f', FE._fat, 'g', { dec: 1, on: 'fe', attrs: 'data-k="_fat"', label: _t('Fat') })}</label>
    </div>
    <div class="f2">
      <label class="fld"><span>${_t`Calories`}</span>${unitIn('fe-k', FE._kcal, 'kcal', { dec: 1, on: 'fe', attrs: 'data-k="_kcal"', ph: 'auto', label: _t('Calories') })}</label>
      <label class="fld"><span>${_t`Fiber (optional)`}</span>${unitIn('fe-fib', FE._fib, 'g', { dec: 1, on: 'fe', attrs: 'data-k="_fib"', label: 'Fiber' })}</label>
    </div>
    <div class="muted sm" id="fe-auto">${feAuto()}</div>
    <div class="fld mt12"><span>${_t`Barcode (optional)`}</span><div class="row"><input id="fe-bc" class="in num grow" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" value="${esc(FE._bc)}" data-on="fe" data-k="_bc" placeholder="${_t`Scan it to find this food in one step`}" aria-label="${_t`Barcode`}"><button class="btn sq" data-a="feScan" aria-label="${_t`Scan barcode`}">${ic('barcode')}</button></div>${FE._bcLook ? `<div class="muted xs mt8" id="fe-bcst" role="status">${_t`Looking up the name on Open Food Facts…`}</div>` : ''}</div>
    <div class="li-in"><span class="grow">${_t`Favorite`}<span class="d">${_t`Shown near the top of search`}</span></span>${sw('fe-fav', FE.fav, 'feFav')}</div>
    <div class="muted xs mt12">${_t`Saving marks the numbers as checked by you: the food gets a${CHK()} in your lists.`}</div>
    <div class="row mt16">${foodMap().has(FE.id) ? `<button class="btn danger" data-a="feDel" aria-label="${_t`Delete food`}">${ic('trash', 'sm')}</button>` : ''}<button class="btn pri grow" data-a="feSave">${_t`Save`}</button></div>`;
}
const feNum = k => { const v = num(FE[k]); return Number.isFinite(v) && v >= 0 ? v : 0; };
function feAuto() { const k = num(FE._kcal); if (Number.isFinite(k) && k > 0) return ''; const a = feNum('_p') * 4 + feNum('_c') * 4 + feNum('_fat') * 9; return a ? _t`Calories from macros: ${Math.round(a)} kcal` : _t('Leave calories blank to work them out from the macros (4 / 4 / 9).'); }
I.fe = el => {
  const k = el.dataset.k; FE[k] = el.value;
  if (k === '_serv') feScale(); else if (FE_M.some(m => m[0] === k)) feBase();
  const a = $('#fe-auto'); if (a) a.textContent = feAuto();
};
C.feFav = el => { FE.fav = el.checked; };
// A barcode scanned in the editor: the macros typed in stay as they are, and only the name comes from Open Food
// Facts. A new food with no macros yet takes all of the database's values, as when a food starts from a scan.
A.feScan = () => openScan(code => {
  const fe = FE; if (!fe) return;
  fe._bc = code;
  if (navigator.onLine === false) { refreshSheet('foodEd'); toast(_t('Barcode added. Offline, so the name was not looked up.')); return; }
  const blank = !foodMap().has(fe.id) && ['_kcal', '_p', '_c', '_fat'].every(k => !String(fe[k] ?? '').trim());
  fe._bcLook = true; refreshSheet('foodEd');
  feFromCode(fe, code, blank);
});
async function feFromCode(fe, code, blank) {
  let p;
  try { p = await offProduct(code); } catch (e) { console.warn('lookup', e); p = undefined; }
  if (FE !== fe || fe._bc !== code) return; // the editor closed, or the barcode was changed meanwhile
  fe._bcLook = false; $('#fe-bcst')?.remove();
  if (p === undefined) { toast(_t('Barcode added. Could not reach Open Food Facts for the name.')); return; }
  if (p === null) { toast(_t('Barcode added. Open Food Facts does not know it yet.')); return; }
  const o = offToFood(p, code), x = o.pre;
  if (blank && o.has) {
    const n1 = v => v != null ? nstr(v, 1) : '';
    Object.assign(fe, { name: x.name || fe.name, unit: 'g', _serv: nstr(gOut(x.serving), 1), servingName: x.servingName, _gpu: '', _kcal: n1(x.kcal), _p: n1(x.p), _c: n1(x.c), _fat: n1(x.fat), _fib: x.fib ? nstr(x.fib, 1) : '', _src: offNote(o) });
    feBase(); refreshSheet('foodEd'); toast(_t('Filled in from Open Food Facts')); return;
  }
  const old = fe.name || '';
  if (!x.name) { toast(_t('Barcode added. Open Food Facts has no name for it.')); return; }
  if (x.name === old.trim()) return;
  const setName = n => { fe.name = n; const i = $('#fe-name'); if (i && FE === fe) i.value = n; };
  setName(x.name);
  toast(_t`Name from the barcode: ${esc(x.name)}. Your macros are kept.`, old.trim() ? { undo: () => setName(old) } : {});
}
A.feUnit = el => {
  const u = el.dataset.v; if (u === FE.unit) return;
  if (u === 'unit') { FE._gpu = FE._serv; FE._serv = '1'; } else { FE._serv = FE._gpu || nstr(gOut(100), 1); }
  FE.unit = u; feBase(); refreshSheet('foodEd');
};
A.feSave = () => {
  const name = (FE.name || '').trim(); if (!name) { shake($('#fe-name')); toast(_t('Give the food a name')); return; }
  const sv = num(FE._serv); if (!(sv > 0)) { shake($('#fe-serv')); toast(_t('Enter a serving size')); return; }
  const p = feNum('_p'), c = feNum('_c'), fat = feNum('_fat'), k = num(FE._kcal), kcal = Number.isFinite(k) && k > 0 ? k : p * 4 + c * 4 + fat * 9;
  if (!(kcal > 0)) { shake($('#fe-k')); toast(_t('Enter calories or macros')); return; }
  const bc = bcNorm(FE._bc); if (bc && !bcValid(bc)) { shake($('#fe-bc')); toast(_t('Check the barcode number')); return; }
  const gpu = num(FE._gpu);
  const rec = { ...FE, name, serving: FE.unit === 'g' ? gIn(sv) : sv, gPerUnit: FE.unit === 'unit' && gpu > 0 ? gIn(gpu) : null, kcal, p, c, fat, fib: feNum('_fib'), barcode: bc || undefined };
  for (const key of Object.keys(rec)) if (key.startsWith('_') || rec[key] === undefined) delete rec[key];
  rec.chk = 1; delete rec.seed; // checked by you; an example you saved is yours now, and Remove examples keeps it
  const isNew = !foodMap().has(rec.id), log = FE._log;
  // one food per barcode: the barcode moves off any other food that had it
  const had = bc ? S.foods.filter(x => x.barcode === bc && x.id !== rec.id) : [];
  had.forEach(x => { const y = { ...x }; delete y.barcode; put('foods', y); });
  put('foods', rec); closeSheet(sheetById('foodEd'), true); refreshAll();
  toast((isNew ? _t`Saved ${esc(name)}` : _t('Food updated')) + (had.length ? _t` · barcode moved from ${esc(had[0].name)}` : ''));
  const pk = sheetById('picker');
  if (isNew && pk) pk.P.ing ? openAmount({ food: rec, ing: pk.P.ing }) : openAmount({ food: rec, date: pk.P.date, slot: pk.P.slot, picker: true });
  else if (isNew && log) openAmount({ food: rec, date: selDate(), slot: guessSlot() });
};
A.feDel = () => {
  const f = foodMap().get(FE.id); if (!f) return; closeSheet(sheetById('foodEd'), true);
  undoable(_t`Deleted ${esc(f.name)}`, () => del('foods', f.id), () => put('foods', f));
};

// ---------- meals / recipes ----------
let RE = null;
A.newRecipe = el => openRecipe(null, el?.dataset?.v || '');
function openRecipe(r, name = '') {
  RE = r ? { id: r.id, name: r.name, items: clone(r.items || []), totalG: r.totalG !== r.rawG ? r.totalG : null, portions: r.portions || 1, fav: !!r.fav, seed: r.seed, last: r.last, lastAmt: r.lastAmt, lastMode: r.lastMode, used: r.used }
    : { id: 'f-r-' + uid(), name, items: [], totalG: null, portions: 1, fav: false };
  openSheet({ id: 'recipe', full: true, title: r ? _t('Edit meal') : _t('New meal'), render: recipeBody });
}
function recipeBody() {
  const b = buildRecipe(RE), t = b.totals;
  return `<label class="fld"><span>${_t`Name`}</span><input id="re-name" class="in" value="${esc(RE.name)}" data-on="reName" autocomplete="off" placeholder="${_t`e.g. Chicken rice bowl`}"></label>
    <div class="card-h mt12"><span class="h3">${_t`Ingredients`}</span><button class="chip" data-a="reAdd">${ic('plus', 'sm')}${_t`Add`}</button></div>
    <div class="card pad0">${RE.items.length ? RE.items.map((it, i) => { const f = foodMap().get(it.foodId) || it.snap || { name: _t('Deleted food') }; const n = scaleFood(f, it.amt, it.mode); return `<div class="ing"><span class="t">${esc(f.name)}<span class="s num">${it.mode === 'g' ? fmtG(it.amt) : nstr(it.amt) + ' × ' + esc(srvShort(f))} · ${Math.round(n?.kcal || 0)} kcal</span></span><button class="icon-btn" data-a="reDelIt" data-i="${i}" aria-label="${_t`Remove ${esc(f.name)}`}">${ic('x', 'sm')}</button></div>`; }).join('') : `<div class="empty" style="padding:14px 0">${_t`No ingredients yet`}</div>`}</div>
    <div class="f2">
      <label class="fld"><span>${_t`Total weight when done`}</span>${unitIn('re-total', RE.totalG ? nstr(gOut(RE.totalG), 0) : '', foodU(), { dec: 1, on: 'reTotal', ph: nstr(gOut(b.rawG || 0), 0), label: _t('Total weight') })}</label>
      <label class="fld"><span>${_t`Portions`}</span>${numIn('re-port', RE.portions, { on: 'rePort', label: _t('Portions') })}</label>
    </div>
    <div class="muted sm" style="margin-top:-4px">${_t`Weigh the finished dish if cooking changes its weight; then log portions in grams.`}</div>
    <div id="re-sum">${reSum(b)}</div>
    <div class="row mt16">${foodMap().has(RE.id) ? `<button class="btn danger" data-a="reDel" aria-label="${_t`Delete meal`}">${ic('trash', 'sm')}</button>` : ''}<button class="btn pri grow" data-a="reSave">${_t`Save meal`}</button></div>`;
}
function reSum(b) {
  const t = b.totals, per = b.totalG > 0 ? 100 / b.totalG : 0;
  return `<div class="macro4 num"><div><b>${Math.round(t.kcal)}</b><span>${_t`kcal total`}</span></div><div style="--c:${CLR.p}"><b>${r0(t.p)}</b><span>protein</span></div><div style="--c:${CLR.c}"><b>${r0(t.c)}</b><span>${_t`carbs`}</span></div><div style="--c:${CLR.fat}"><b>${r0(t.fat)}</b><span>${_t`fat`}</span></div></div>
    <div class="muted sm mt8 num">${_t`Per 100 g: ${Math.round(t.kcal * per)} kcal · P ${r1(t.p * per)} · C ${r1(t.c * per)} · F ${r1(t.fat * per)}${b.portions > 1 ? _t` · per portion ${Math.round(t.kcal / b.portions)} kcal (${fmtG(b.serving)})` : ''}`}</div>`;
}
I.reName = el => { RE.name = el.value; };
I.reTotal = el => { const v = num(el.value); RE.totalG = v > 0 ? gIn(v) : null; $('#re-sum').innerHTML = reSum(buildRecipe(RE)); };
I.rePort = el => { const v = Math.round(num(el.value)); RE.portions = v > 0 ? v : 1; $('#re-sum').innerHTML = reSum(buildRecipe(RE)); };
A.reAdd = () => openPicker({ ing: it => { RE.items.push(it); refreshSheet('recipe'); } });
A.reDelIt = el => { RE.items.splice(+el.dataset.i, 1); refreshSheet('recipe'); };
A.reSave = () => {
  const name = (RE.name || '').trim(); if (!name) { shake($('#re-name')); toast(_t('Give the meal a name')); return; }
  if (!RE.items.length) { toast(_t('Add at least one ingredient')); return; }
  const rec = buildRecipe({ ...RE, name, totalG: RE.totalG || 0 });
  delete rec.totals;
  const isNew = !foodMap().has(rec.id);
  put('foods', rec); closeSheet(sheetById('recipe'), true); refreshAll(); toast(isNew ? _t`Saved meal ${esc(name)}` : _t('Meal updated'));
};
A.reDel = () => { const f = foodMap().get(RE.id); if (!f) return; closeSheet(sheetById('recipe'), true); undoable(_t`Deleted ${esc(f.name)}`, () => del('foods', f.id), () => put('foods', f)); };
