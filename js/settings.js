'use strict';
/* Fitness tracker · Settings: units, macro targets, consistency, training, meal slots, data */

const MODES = [['perkg', 'Bodyweight'], ['g', 'Grams'], ['pct', '% of kcal'], ['rem', 'Remainder']];
const fmtPb = v => { const x = rnd(v, 2); return x.toFixed(Math.abs(x * 10 - Math.round(x * 10)) < 1e-6 ? 1 : 2); };
const curCfg = () => clone(cfgFor(today()));
function commitCfg(cfg) {
  const h = S.set.targetHistory, t = today(), last = h[h.length - 1];
  if (last.from === t) last.cfg = cfg; else h.push({ from: t, cfg });
  saveSet();
}
VIEWS.settings = () => `<header class="top"><h1 class="h1">Settings</h1></header>
  <div class="sec-h"><span class="h2">Units</span></div>
  <section class="card">
    <div class="lbl">${S.set.splitUnits ? 'Bodyweight' : 'Bodyweight and lifting'}</div>${seg('setBwU', [['kg', 'kg'], ['lb', 'lb']], S.set.bwUnit)}
    <div class="li-in"><span class="grow">Separate unit for gym weights<span class="d">For example bodyweight in kg, plates in lb</span></span>${sw('sw-split', S.set.splitUnits, 'splitUnits')}</div>
    ${S.set.splitUnits ? `<div class="lbl">Lifting</div>${seg('setLiftU', [['kg', 'kg'], ['lb', 'lb']], S.set.liftUnit)}` : ''}
    <div class="lbl mt12">Food amounts</div>${seg('setFoodU', [['g', 'grams'], ['oz', 'ounces']], S.set.foodUnit)}
    <div class="muted sm mt12">Energy is always kcal. Everything is stored in kg and grams, so switching units never changes your history.</div>
  </section>
  <div class="sec-h"><span class="h2">Daily targets</span></div>
  ${targetsCard()}
  <div class="sec-h"><span class="h2">Consistency</span></div>
  <section class="card">
    <div class="li-in" style="border:0;margin:0"><span class="grow">Weekly workout goal<span class="d">Sets the calendar check and the training streak</span></span><div class="stepper"><button class="circ" data-a="goalAdj" data-v="-1" aria-label="Fewer">${ic('minus', 'sm')}</button><b class="num">${S.set.weeklyGoal}</b><button class="circ" data-a="goalAdj" data-v="1" aria-label="More">${ic('plus', 'sm')}</button></div></div>
    <div class="lbl mt12">A nutrition day is on target when</div>
    <div class="f2"><label class="fld"><span>Calories within ±</span>${unitIn('s-tol', S.set.nutTol, '%', { on: 'setNum', attrs: 'data-k="nutTol" data-min="1" data-max="50"', label: 'Calorie tolerance percent' })}</label>
      <label class="fld"><span>Protein at least</span>${unitIn('s-pmin', S.set.protMin, '%', { on: 'setNum', attrs: 'data-k="protMin" data-min="50" data-max="150"', label: 'Protein minimum percent' })}</label></div>
    <label class="fld"><span>Nutrition week gets a check at</span>${unitIn('s-nwg', S.set.nutWeekGoal, 'days', { on: 'setNum', attrs: 'data-k="nutWeekGoal" data-min="1" data-max="7"', label: 'Days on target for a weekly check' })}</label>
  </section>
  <div class="sec-h"><span class="h2">Training</span></div>
  <section class="card">
    <div class="f2"><label class="fld"><span>Weight step in kg</span>${unitIn('s-stepkg', S.set.stepKg, 'kg', { dec: 1, on: 'setNum', attrs: 'data-k="stepKg" data-min="0.25" data-max="50"', label: 'Weight step kg' })}</label>
      <label class="fld"><span>Weight step in lb</span>${unitIn('s-steplb', S.set.stepLb, 'lb', { dec: 1, on: 'setNum', attrs: 'data-k="stepLb" data-min="0.5" data-max="100"', label: 'Weight step lb' })}</label></div>
    <label class="fld"><span>Default rest between sets</span>${unitIn('s-rest', S.set.restDefault, 'sec', { on: 'setNum', attrs: 'data-k="restDefault" data-min="5" data-max="3600"', label: 'Default rest seconds' })}</label>
    <div class="li-in"><span class="grow">RPE column<span class="d">Rate of perceived exertion per set</span></span>${sw('sw-rpe', S.set.showRpe, 'setBool', 'data-k="showRpe"')}</div>
    <div class="li-in"><span class="grow">Rest timer sound</span>${sw('sw-snd', S.set.restSound, 'setBool', 'data-k="restSound"')}</div>
    <div class="li-in"><span class="grow">Rest timer vibration<span class="d">Where the phone supports it</span></span>${sw('sw-vib', S.set.restVibrate, 'setBool', 'data-k="restVibrate"')}</div>
    <div class="li-in"><span class="grow">Keep screen on during workouts</span>${sw('sw-wake', S.set.keepAwake, 'setBool', 'data-k="keepAwake"')}</div>
    <div class="muted sm mt8">The app never sends notifications.</div>
  </section>
  <div class="list"><button class="li" data-a="exLib">${ic('list')}<span class="t">Exercise library</span>${ic('chevR', 'sm dim')}</button></div>
  <div class="sec-h"><span class="h2">Meal slots</span><button class="chip" data-a="slotAdd">${ic('plus', 'sm')}Add</button></div>
  <section class="card">${S.set.slots.map((s, i) => `<div class="row" style="margin-bottom:8px"><input id="slot-${i}" class="in grow" value="${esc(s.name)}" data-on="slotName" data-i="${i}" aria-label="Meal slot name" autocomplete="off"><button class="icon-btn" data-a="slotMove" data-i="${i}" data-v="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move up">${ic('up', 'sm')}</button><button class="icon-btn" data-a="slotDel" data-i="${i}" ${S.set.slots.length < 2 ? 'disabled' : ''} aria-label="Delete ${esc(s.name)}">${ic('trash', 'sm')}</button></div>`).join('')}</section>
  <div class="sec-h"><span class="h2">Data</span></div>
  <div class="list">
    <button class="li" data-a="expJson">${ic('download')}<span class="t">Back up all data<span class="d">One JSON file with everything</span></span></button>
    <button class="li" data-a="impJson">${ic('upload')}<span class="t">Restore from backup</span></button>
    <button class="li" data-a="expCsvFood">${ic('apple')}<span class="t">Export food log (CSV)</span></button>
    <button class="li" data-a="expCsvW">${ic('dumbbell')}<span class="t">Export workouts (CSV)</span></button>
    ${S.meta.demo ? `<button class="li" data-a="clearDemo">${ic('trash')}<span class="t">Remove sample history</span></button>` : `<button class="li" data-a="addDemo">${ic('calendar')}<span class="t">Add sample history<span class="d">8 weeks of tagged examples to try the charts; removable</span></span></button>`}
    ${S.foods.some(f => f.seed) || S.templates.some(t => t.seed) ? `<button class="li" data-a="clearSeed">${ic('trash')}<span class="t">Remove example foods and template</span></button>` : ''}
    <button class="li red" data-a="resetAll">${ic('warn')}<span class="t">Reset all data</span></button>
  </div>
  <p class="muted xs" style="margin:6px 4px 0">${Store.kind === 'idb' ? 'Saved on this device only (IndexedDB). Back up now and then.' : Store.kind === 'ls' ? 'Saved on this device only (local storage). Back up now and then.' : 'This browser blocks storage here, so data is lost when the page closes. Open the installed app instead.'} ${S.foods.length} foods · ${S.entries.length} food entries · ${doneWorkouts().length} workouts · ${S.weights.length} weigh-ins.</p>`;

// ---------- units ----------
A.setBwU = el => { S.set.bwUnit = el.dataset.v; saveSet(); render(); };
A.setLiftU = el => { S.set.liftUnit = el.dataset.v; saveSet(); render(); };
A.setFoodU = el => { S.set.foodUnit = el.dataset.v; saveSet(); render(); };
C.splitUnits = el => { S.set.splitUnits = el.checked; if (el.checked) S.set.liftUnit = S.set.bwUnit; saveSet(); render(); };
C.setBool = el => { S.set[el.dataset.k] = el.checked; saveSet(); if (el.dataset.k === 'keepAwake') wake(el.checked); };
I.setNum = el => { const v = num(el.value), lo = +el.dataset.min, hi = +el.dataset.max; if (Number.isFinite(v) && v >= lo && v <= hi) { S.set[el.dataset.k] = v; saveSet(); } };
A.goalAdj = el => { S.set.weeklyGoal = clamp(S.set.weeklyGoal + +el.dataset.v, 1, 7); saveSet(); render(); };

// ---------- targets ----------
function targetsCard() {
  const cfg = curCfg(), ref = refWeight(today(), cfg), tab = cfg.split ? UI.setTab : 'train', b = cfg[tab];
  return `<section class="card">
    <div class="lbl">Reference bodyweight</div>${seg('tgtRef', [['latest', 'Latest'], ['avg7', '7-day avg'], ['fixed', 'Fixed']], cfg.ref)}
    ${cfg.ref === 'fixed' ? `<label class="fld mt12"><span>Fixed or goal weight</span>${unitIn('t-fixed', fmtBw(cfg.fixedKg), bwU(), { dec: 1, on: 'tgtFixed', label: 'Fixed weight' })}</label>` : ''}
    <div class="refline ${ref.src === 'manual' ? 'red' : ''}" id="t-ref">${ic(ref.src === 'manual' ? 'warn' : 'scale', 'xs')}${esc(refText(ref))}</div>
    ${!S.weights.length ? `<label class="fld mt12"><span>Manual weight until you log a weigh-in</span>${unitIn('t-manual', fmtBw(S.set.manualKg), bwU(), { dec: 1, on: 'tgtManual', label: 'Manual weight' })}</label>` : ''}
    <div class="li-in"><span class="grow">Separate training and rest days<span class="d">A day with a logged workout counts as training; you can also switch it on Today</span></span>${sw('sw-tsplit', cfg.split, 'tgtSplit')}</div>
    ${cfg.split ? `<div class="mt8">${seg('tgtTab', [['train', 'Training day'], ['rest', 'Rest day']], tab)}</div>` : ''}
    <div class="lbl mt16">Calories</div>${seg('tgtKm', [['macros', 'From macros'], ['fixed', 'Fixed']], b.kcalMode)}
    ${b.kcalMode === 'fixed' ? `<div class="mt12">${unitIn('t-kcal', b.kcal, 'kcal', { on: 'tgtKcal', label: 'Calorie target' })}</div>` : ''}
    ${['p', 'fat', 'c'].map(m => macroCfgRow(m, b)).join('')}
    <div id="t-prev">${tgtPreview(b, ref)}</div>
    ${cfg.split ? `<button class="link muted" data-a="tgtCopy">${ic('copy', 'xs')}Copy these to ${tab === 'train' ? 'rest' : 'training'} days</button>` : ''}
    <div class="muted sm mt8">Changes apply from today. Past days keep the targets they had.</div>
  </section>`;
}
function macroCfgRow(m, b) {
  const x = b[m], unit = x.mode === 'perkg' ? perBwU() : x.mode === 'g' ? 'g' : '%';
  const val = x.mode === 'perkg' ? fmtPb(perBwOut(x.v)) : nstr(x.v, 1);
  return `<div class="lbl mt16">${MN[m]}</div><div class="f2"><select id="tm-${m}" class="in" data-ch="tgtMode" data-k="${m}" aria-label="${MN[m]} mode">${MODES.map(([v, l]) => `<option value="${v}" ${x.mode === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    ${x.mode === 'rem' ? `<div class="muted sm" style="align-self:center">Fills the calories left</div>` : unitIn(`tv-${m}`, val, unit, { dec: 1, on: 'tgtVal', attrs: `data-k="${m}"`, label: `${MN[m]} value` })}</div>`;
}
function tgtPreview(b, ref) {
  const r = calcTargets(b, ref.kg), w = `${fmtBw(ref.kg)} ${bwU()}`;
  const line = m => {
    const x = b[m], g = `<b>${r[m]} g</b>`;
    if (x.mode === 'perkg') return `${MN[m]} ${fmtPb(perBwOut(x.v))} ${perBwU()} × ${w} = ${g}`;
    if (x.mode === 'pct') return `${MN[m]} ${nstr(x.v, 1)}% of ${r.kcal} kcal = ${g}`;
    if (x.mode === 'rem') return `${MN[m]}, what is left = ${g}`;
    return `${MN[m]} fixed = ${g}`;
  };
  const fromM = r.p * 4 + r.c * 4 + r.fat * 9;
  return `<div class="card" style="margin:16px 0 8px;background:#0d0d0e"><div class="stack" style="gap:6px;font-size:15px">${['p', 'fat', 'c'].map(line).map(l => `<div class="num">${l}</div>`).join('')}</div>
    <div class="row between mt12" style="border-top:1px solid var(--line);padding-top:10px"><span class="muted">Total</span><span class="h3 num">${r.kcal} kcal</span></div>
    ${b.kcalMode === 'fixed' && Math.abs(fromM - r.kcal) > 25 ? `<div class="muted sm num">Macros add up to ${Math.round(fromM)} kcal</div>` : ''}
    ${r.warn.map(x => `<div class="refline red">${ic('warn', 'xs')}${esc(x)}</div>`).join('')}</div>`;
}
function editCfg(fn, full) {
  const cfg = curCfg(), tab = cfg.split ? UI.setTab : 'train';
  fn(cfg, cfg[tab], tab); commitCfg(cfg);
  if (full) render();
  else { const c2 = curCfg(), ref = refWeight(today(), c2), p = $('#t-prev'); if (p) p.innerHTML = tgtPreview(c2[tab], ref); const rl = $('#t-ref'); if (rl) rl.innerHTML = `${ic(ref.src === 'manual' ? 'warn' : 'scale', 'xs')}${esc(refText(ref))}`; }
}
A.tgtRef = el => editCfg(c => { c.ref = el.dataset.v; if (c.ref === 'fixed' && !(c.fixedKg > 0)) c.fixedKg = lastWeight()?.kg || S.set.manualKg; }, true);
I.tgtFixed = el => { const kg = bwIn(num(el.value)); if (kg >= 20 && kg <= 400) editCfg(c => { c.fixedKg = kg; }); };
I.tgtManual = el => { const kg = bwIn(num(el.value)); if (kg >= 20 && kg <= 400) { S.set.manualKg = kg; saveSet(); editCfg(() => {}); } };
C.tgtSplit = el => editCfg(c => { c.split = el.checked; if (el.checked && !c.rest) c.rest = clone(c.train); UI.setTab = 'train'; }, true);
A.tgtTab = el => { UI.setTab = el.dataset.v; render(); };
A.tgtKm = el => editCfg((c, b) => { b.kcalMode = el.dataset.v; if (b.kcalMode === 'fixed' && !(b.kcal > 0)) b.kcal = calcTargets(b, refWeight(today(), c).kg).kcal || 2500; }, true);
I.tgtKcal = el => { const v = Math.round(num(el.value)); if (v >= 500 && v <= 10000) editCfg((c, b) => { b.kcal = v; }); };
C.tgtMode = el => editCfg((c, b) => {
  const m = el.dataset.k, mode = el.value, kg = refWeight(today(), c).kg, now = calcTargets(b, kg);
  if (mode === 'rem') for (const o of ['p', 'fat', 'c']) if (o !== m && b[o].mode === 'rem') b[o] = { mode: 'g', v: now[o] };
  const grams = now[m] || 0;
  b[m] = { mode, v: mode === 'perkg' ? rnd(grams / kg, 2) || { p: 2, fat: 0.9, c: 3.5 }[m] : mode === 'g' ? grams || 100 : mode === 'pct' ? (now.kcal ? Math.round(grams * KC[m] / now.kcal * 100) : 30) || 30 : null };
  if (mode === 'rem' && b.kcalMode !== 'fixed') { b.kcalMode = 'fixed'; b.kcal = now.kcal || 2500; }
}, true);
I.tgtVal = el => {
  const v = num(el.value); if (!Number.isFinite(v) || v < 0) return;
  editCfg((c, b) => { const x = b[el.dataset.k]; x.v = x.mode === 'perkg' ? perBwIn(v) : v; });
};
A.tgtCopy = () => editCfg((c, b, tab) => { c[tab === 'train' ? 'rest' : 'train'] = clone(b); toast(`Copied to ${tab === 'train' ? 'rest' : 'training'} days`); }, true);

// ---------- meal slots ----------
I.slotName = el => { const s = S.set.slots[+el.dataset.i]; if (s && el.value.trim()) { s.name = el.value.trim(); saveSet(); } };
A.slotAdd = () => { S.set.slots.push({ id: 's-' + uid(), name: 'New meal' }); saveSet(); render(); const i = S.set.slots.length - 1; const el = $(`#slot-${i}`); if (el) { el.focus(); el.select(); } };
A.slotMove = el => { const i = +el.dataset.i, a = S.set.slots; if (i < 1) return; [a[i - 1], a[i]] = [a[i], a[i - 1]]; saveSet(); render(); };
A.slotDel = el => {
  const i = +el.dataset.i, s = S.set.slots[i]; if (!s || S.set.slots.length < 2) return;
  const n = S.entries.filter(e => e.slot === s.id).length;
  undoable(`Removed ${esc(s.name)}${n ? `. Its ${n} entries show under Other` : ''}`, () => { S.set.slots.splice(i, 1); saveSet(); }, () => { S.set.slots.splice(i, 0, s); saveSet(); });
};

// ---------- data ----------
const stamp = () => today();
const snapshotAll = () => ({ settings: S.set, meta: S.meta, active: S.active, foods: S.foods, entries: S.entries, weights: S.weights, exercises: S.exercises, templates: S.templates, workouts: S.workouts, days: Object.values(S.days) });
async function restoreAll(d) {
  S.set = d.settings || null; S.meta = d.meta || {}; S.active = d.active || null; S.timer = null;
  for (const k of ARR) S[k] = Array.isArray(d[k]) ? d[k] : [];
  S.days = {}; for (const r of d.days || []) if (r && r.date) S.days[r.date] = r;
  migrate(); VER++;
  await Store.replaceAll();
}
function exportSheet(title, name, text, type) {
  const canShare = (() => { try { return !!(navigator.canShare && navigator.canShare({ files: [new File([text], name, { type })] })); } catch { return false; } })();
  const s = openSheet({
    id: 'export', title, render: () => `<p class="muted" style="margin-bottom:14px">${esc(name)} · ${Math.max(1, Math.round(text.length / 1024))} KB</p>
      <div class="stack"><button class="btn pri" data-a="exDl">${ic('download', 'sm')}Download file</button>${canShare ? `<button class="btn" data-a="exShare">${ic('share', 'sm')}Share or save to Files</button>` : ''}<button class="btn" data-a="exCopy">${ic('copy', 'sm')}Copy to clipboard</button></div>`
  });
  Object.assign(s, { name, text, type });
}
A.exDl = el => { const s = sheetOf(el); if (download(s.name, s.text, s.type)) toast('Download started'); else toast('Downloads are blocked here. Use Copy instead.'); };
A.exShare = async el => { const s = sheetOf(el); try { await navigator.share({ files: [new File([s.text], s.name, { type: s.type })], title: s.name }); } catch { /* cancelled */ } };
A.exCopy = async el => { const s = sheetOf(el); try { await navigator.clipboard.writeText(s.text); toast('Copied'); } catch { toast('Copy is blocked here'); } };
A.expJson = () => exportSheet('Back up all data', `fitness-backup-${stamp()}.json`, JSON.stringify({ app: 'fitness-tracker', version: 1, exported: new Date().toISOString(), data: snapshotAll() }), 'application/json');
const csv = rows => rows.map(r => r.map(v => { const s = v == null ? '' : String(v); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\n');
A.expCsvFood = () => {
  const rows = [['date', 'time', 'meal', 'food', 'amount', 'unit', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'fiber_g']];
  for (const e of S.entries.slice().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.ts - b.ts)) {
    const amt = e.mode === 'g' ? nstr(gOut(e.amt), 1) : e.mode === 'quick' ? '' : nstr(e.amt, 2), unit = e.mode === 'g' ? foodU() : e.mode === 'quick' ? 'quick add' : (foodMap().get(e.foodId)?.servingName || 'serving');
    rows.push([fmtD(e.date), fmtHM(e.ts), slotName(e.slot), e.name, amt, unit, r0(e.kcal), r1(e.p), r1(e.c), r1(e.fat), r1(e.fib)]);
  }
  exportSheet('Export food log', `food-log-${stamp()}.csv`, csv(rows), 'text/csv');
};
A.expCsvW = () => {
  const u = liftU(), rows = [['date', 'start', 'workout', 'exercise', 'set', 'type', `weight_${u}`, 'reps', 'rpe', 'seconds', 'km', 'minutes', `e1rm_${u}`, 'duration_min', 'notes']];
  for (const w of doneWorkouts().slice().reverse()) for (const it of w.items) {
    let n = 0;
    for (const s of it.sets) { const k = s.k === 'w' ? 'warm-up' : s.k === 'd' ? 'drop' : 'working'; n++; rows.push([fmtD(w.date), fmtHM(w.start), w.name, exName(it.exId), n, k, s.kg != null ? fmtLift(s.kg) : '', s.reps ?? '', s.rpe ?? '', s.sec ?? '', s.km ?? '', s.min ?? '', s.kg > 0 && s.reps > 0 ? fmtLift(e1rm(s.kg, s.reps)) : '', Math.round((w.sum?.dur || 0) / 60), it.notes || '']); }
  }
  exportSheet('Export workouts', `workouts-${stamp()}.csv`, csv(rows), 'text/csv');
};
A.impJson = () => openSheet({
  id: 'import', title: 'Restore from backup', render: () => `<p class="muted" style="margin-bottom:14px">Restoring replaces everything in the app with the backup. You can undo right after.</p>
    <label class="btn pri block" style="cursor:pointer">${ic('upload', 'sm')}Choose backup file<input type="file" accept=".json,application/json" data-ch="impFile" style="display:none"></label>
    <details class="mt12"><summary>Or paste the backup text</summary><textarea id="imp-txt" class="in" rows="5" placeholder="{ &quot;app&quot;: &quot;fitness-tracker&quot;, … }"></textarea><button class="btn block mt12" data-a="impPaste">Restore pasted backup</button></details>`
});
C.impFile = el => { const f = el.files && el.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => doImport(String(r.result)); r.onerror = () => toast('Could not read that file'); r.readAsText(f); };
A.impPaste = () => doImport($('#imp-txt').value);
async function doImport(text) {
  let j; try { j = JSON.parse(text); } catch { toast('That is not a valid backup file'); return; }
  const d = j && j.app === 'fitness-tracker' ? j.data : null;
  if (!d || !Array.isArray(d.entries) || !Array.isArray(d.workouts)) { toast('That file is not a backup from this app'); return; }
  const bak = clone(snapshotAll());
  await restoreAll(d); SHEETS.slice().forEach(s => closeSheet(s, true)); UI.date = null; render();
  toast(`Restored ${plural(d.entries.length, 'food entry', 'food entries')} and ${plural(d.workouts.length, 'workout')}`, { undo: () => restoreAll(bak).then(refreshAll) });
}
A.addDemo = () => { makeDemo(); render(); toast('Sample history added. Remove it from Settings or the note at the top.'); };
A.clearSeed = async () => {
  if (!(await ask({ title: 'Remove examples?', text: 'Deletes the example foods, the Overnight oats meal and the Full body A template. Exercises and your own items stay.', ok: 'Remove', danger: true }))) return;
  const fs = S.foods.filter(f => f.seed), ts = S.templates.filter(t => t.seed);
  undoable('Examples removed', () => { fs.forEach(f => del('foods', f.id)); ts.forEach(t => del('templates', t.id)); }, () => { fs.forEach(f => put('foods', f)); ts.forEach(t => put('templates', t)); });
};
A.resetAll = async () => {
  if (!(await ask({ title: 'Reset all data?', text: 'This deletes every food, entry, weigh-in, workout, template and setting on this device and starts fresh. Back up first if you might want it later.', ok: 'Delete everything', danger: true }))) return;
  const bak = clone(snapshotAll());
  for (const k of ARR) S[k] = []; S.days = {}; S.active = null; S.timer = null; S.set = null; S.meta = {};
  await Store.replaceAll(); seedBase(); migrate(); await Store.replaceAll(); wake(false);
  UI.date = null; UI.tab = 'today'; render(); window.scrollTo(0, 0);
  toast('All data deleted', { undo: () => restoreAll(bak).then(refreshAll), ms: 8000 });
};
