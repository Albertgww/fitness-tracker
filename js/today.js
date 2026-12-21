'use strict';
/* Fitness tracker · Macros tab: the day (week strip, summary, meals, weigh-in) and nutrition and bodyweight trends */

VIEWS.macros = () => `${demoNote()}${banner()}${UI.mac === 'trends' ? macTrends() : macDay()}`;
A.macView = el => { UI.mac = el.dataset.v; render(); toTop(); };

function macDay() {
  const d = selDate(), t = dayTargets(d), tot = dayTotals(d);
  return `<header class="top dh">
    <div class="dpick grow"><h1 class="h1">${dayLabel(d)}</h1><div class="sub">${DOWL[dow(d)]} · ${fmtD(d)}</div><input type="date" id="dpick" value="${d}" data-ch="pickDate" aria-label="${_t`Choose a date`}"></div>
    <button class="circ" data-a="macView" data-v="trends" aria-label="${_t`Trends`}">${ic('chart')}</button>
  </header>
  ${weekStrip(d)}
  ${sumCard(d, t, tot)}
  ${checkInCard(d)}
  <div class="sec-h"><span class="h2">${_t`Meals`}</span><button class="link muted sm" data-a="slotNew">${ic('plus', 'xs')}${_t`Add meal`}</button></div>
  ${mealsHtml(d)}
  <div class="sec-h"><span class="h2">${_t`Weight`}</span>${weightSub(d)}</div>
  ${weightCard(d)}`;
}

// the week of the day shown: tap a day to open it, a dot marks days with food logged
function weekStrip(d) {
  const ws = wkStart(d), t = today();
  return `<div class="wstrip"><button class="ws-nav" data-a="dayShift" data-v="-7" aria-label="${_t`Previous week`}">${ic('chevL', 'sm')}</button>${[0, 1, 2, 3, 4, 5, 6].map(i => {
    const x = addDays(ws, i), on = entriesOn(x).length > 0;
    return `<button class="ws-d ${x === d ? 'sel' : ''} ${x === t ? 'now' : ''}" data-a="daySel" data-v="${x}" aria-label="${DOWL[i]} ${fmtD(x)}"><small>${DOW[i][0]}</small><b class="num">${+x.slice(8)}</b><i class="${on ? 'on' : ''}"></i></button>`;
  }).join('')}<button class="ws-nav" data-a="dayShift" data-v="7" aria-label="${_t`Next week`}">${ic('chevR', 'sm')}</button></div>`;
}

// eaten · kcal left · goal, then the three macros side by side
function sumCard(d, t, tot) {
  const pct = t.kcal ? tot.kcal / t.kcal : 0, over = tot.kcal > t.kcal + 0.5, left = Math.round(t.kcal - tot.kcal), ov = S.days[d]?.train;
  const n = String(Math.abs(left)), h = n.length <= 3 ? 32 : n.length === 4 ? 27 : 21, col = over ? CLR.bad : CLR.kcal;
  const cfg = cfgFor(d), b = cfg[t.split && !t.train ? 'rest' : 'train'] || cfg.train; // which macros are set per bodyweight
  const inner = `<span class="g-num" style="color:${over ? CLR.bad : '#fff'}">${bigNum(n, { h, label: `${n} kcal ${over ? _t('over target') : _t('left')}` })}</span><span class="clbl" style="color:${col}">${over ? _t('kcal over') : _t('kcal left')}</span>`;
  return `<section class="card glow sum" style="--g:${col}">
    <div class="sum-r"><div class="sum-s"><b class="num">${Math.round(tot.kcal)}</b><small>${_t`Eaten`}</small></div>
      ${gauge(pct, { size: 180, n: 60, w: 2.4, neon: true, colors: [CLR.kcalA, over ? CLR.bad : CLR.kcal], inner })}
      <div class="sum-s"><b class="num">${t.kcal}</b><small>${_t`Goal`}</small></div></div>
    <div class="sum-m">${['p', 'c', 'fat'].map(m => macCol(m, tot[m], t, b)).join('')}</div>
    ${t.split ? `<div class="sum-f"><button class="chip xs" data-a="trainMenu">${ic(t.train ? 'dumbbell' : 'calendar', 'xs')}${t.train ? _t('Training day') : _t('Rest day')}${ov === true || ov === false ? '' : ' · auto'}</button></div>` : ''}
    ${t.src === 'manual' ? `<div class="warnline">${ic('warn', 'sm')}<span>${_t`No weigh-in yet. Targets use ${fmtBw(t.refKg)} ${bwU()}.`}</span><button class="chip sm on" data-a="focusBw">${_t`Log`}</button></div>` : ''}
  </section>`;
}
function macCol(m, eaten, t, b) {
  const tg = t[m], over = eaten > tg + 0.5, bad = over && m !== 'p'; // extra protein is fine, extra carbs or fat is not
  const pb = b?.[m]?.mode === 'perkg' && t.refKg ? `${perBwOut(eaten / t.refKg).toFixed(2)} ${perBwU()}` : '';
  return `<div class="mcol"><span class="mcol-l" style="color:${MCLR[m]}">${MN[m]}</span>
    ${capBar(eaten, tg, MCLR[m], { label: _t`${MN[m]}: ${Math.round(eaten)} of ${tg} g`, flag: m !== 'p', cls: ' thin' })}
    <span class="mcol-v num"><b class="${bad ? 'red' : ''}">${Math.round(eaten)}</b> / ${tg} g</span>${pb ? `<span class="mcol-pb num">${pb}</span>` : ''}</div>`;
}
function entAmt(e) {
  if (e.mode === 'quick') return _t('Quick add');
  if (e.mode === 'g') return fmtG(e.amt);
  const f = foodMap().get(e.foodId);
  return `${nstr(e.amt)} × ${srvN(f?.servingName || 'serving')}`;
}
const entRow = e => `<div class="swipe" data-swipe="ent" data-id="${e.id}"><div class="swipe-del">${ic('trash', 'sm')}${_t`Delete`}</div>
  <div class="swipe-fg ent" data-a="editEnt" data-id="${e.id}" role="button" tabindex="0">
    <div class="grow"><div class="t">${esc(entN(e))}</div><div class="s">${_t`${esc(entAmt(e))} · P ${r0(e.p)} · C ${r0(e.c)} · F ${r0(e.fat)}`}</div></div>
    <div class="k num">${Math.round(e.kcal)}<small>kcal</small></div></div></div>`;
// one row per meal: what is in it, its kcal and a + button; tap the row for the foods
const MEAL_CLR = () => [CLR.kcal, MCLR.c, MCLR.p, MCLR.fat, CLR.body];
const slotEntries = (d, slot) => entriesOn(d).filter(e => slot ? e.slot === slot : !S.set.slots.some(s => s.id === e.slot));
function mealsHtml(d) {
  const groups = S.set.slots.map(s => ({ ...s, name: slotN(s), es: slotEntries(d, s.id) }));
  const orphan = slotEntries(d, ''); if (orphan.length) groups.push({ id: '', name: _t('Other'), es: orphan, other: true });
  const cl = MEAL_CLR();
  return `<section class="card pad0 meals">${groups.map((g, i) => {
    const tt = totals(g.es), names = g.es.slice().sort((a, b) => a.ts - b.ts).map(entN).join(', ');
    return `<div class="mealr"><button class="mealr-m" data-a="mealOpen" data-v="${esc(g.id)}"><span class="mealr-i" style="--c:${cl[i % cl.length]}">${esc(g.name.slice(0, 1).toUpperCase())}</span>
      <span class="grow mealr-t"><span class="t">${esc(g.name)}</span><span class="s">${g.es.length ? esc(names) : _t('Nothing yet')}</span></span>${g.es.length ? `<span class="k num">${Math.round(tt.kcal)}<small>kcal</small></span>` : ''}</button>
      ${g.other ? '' : `<button class="circ add" data-a="addTo" data-v="${esc(g.id)}" aria-label="${_t`Add food to ${esc(g.name)}`}">${ic('plus', 'sm')}</button>`}</div>`;
  }).join('')}</section>`;
}
// a meal's foods in a sheet: tap one to change it, swipe left to delete
function openMeal(slot) {
  openSheet({ id: 'meal', live: true, title: slotName(slot), slot, date: selDate(), render: s => {
    const es = slotEntries(s.date, s.slot).sort((a, b) => a.ts - b.ts), tt = totals(es), y = s.slot && !es.length ? slotEntries(addDays(s.date, -1), s.slot).length : 0;
    return `<div class="msum num"><b>${Math.round(tt.kcal)} kcal</b>${_t` · P ${r0(tt.p)} · C ${r0(tt.c)} · F ${r0(tt.fat)}`}</div>
      ${es.length ? `<div class="mlist">${es.map(entRow).join('')}</div>` : `<p class="muted sm">${_t`Nothing logged in ${esc(slotName(s.slot).toLowerCase())} yet.`}</p>`}
      ${s.slot ? `<div class="row gap8 mt12"><button class="btn pri grow" data-a="addTo" data-v="${esc(s.slot)}">${ic('plus', 'sm')}${_t`Add food`}</button>${y ? `<button class="btn" data-a="copyY" data-v="${esc(s.slot)}">${ic('copy', 'sm')}${_t`Yesterday`}</button>` : ''}<button class="btn" data-a="slotMenu" data-v="${esc(s.slot)}" aria-label="${_t`${esc(slotName(s.slot))} options`}">${ic('more', 'sm')}</button></div>` : ''}`;
  } });
}
A.mealOpen = el => openMeal(el.dataset.v);
const wRow = w => `<button class="wrow" data-a="openW" data-id="${w.id}"><span class="wd"><small>${DOW[dow(w.date)].toUpperCase()}</small><b>${+w.date.slice(8)}</b></span><span class="grow"><span class="t">${esc(wName(w))}</span><span class="s">${wStats(w)}</span></span>${prCount(w) ? `<span class="prb" title="${_t`Exercises with a PR`}">${ic('trophy', 'xs')}${prCount(w)}</span>` : ''}${ic('chevR', 'sm dim')}</button>`;
// how fast the weight moves (from the last 4 weeks of weigh-ins) and the 7-day average
function weightSub(d) {
  const r = weightRate(d), a = avg7(d);
  if (!r && !a) return '';
  const p = goalPlan(d), toward = r && p?.pace && Math.abs(r.kgWk) >= 0.05 && Math.sign(r.kgWk) === Math.sign(p.pace); // green when heading for the goal
  return `<span class="muted sm num">${r ? `<b class="${toward ? 'go' : ''}">${fmtPace(r.kgWk, true)}</b> · ` : ''}${a ? _t`avg ${fmtBw(a)} ${bwU()}` : ''}</span>`;
}
// weigh-in for the day shown: − and + step 0.1 and save at once, or type a value
function weightCard(d) {
  const w = S.weights.find(x => x.date === d), last = lastWeight(d), u = bwU();
  return `<section class="card wt-c" id="bw-card"><div class="wt"><div class="wt-l grow"><span class="t">${w ? (d === today() ? _t('Today') : _t('Logged')) : last ? _t`Last ${fmtDs(last.date)}` : _t('No weigh-in')}</span><small>${w ? _t('saved') : last ? _t('tap − or + to log') : _t('type it')}</small></div>
    <button class="circ" data-a="bwStep" data-v="-1" aria-label="${_t`0.1 ${u} less`}">${ic('minus', 'sm')}</button>
    <div class="wt-v">${numIn('bw-in', w ? fmtBw(w.kg) : '', { dec: 1, enter: 'saveBw', ph: last ? fmtBw(last.kg) : (u === 'kg' ? '80.0' : '176.0'), label: _t`Bodyweight in ${u}`, attrs: 'data-ch="bwCh"' })}<span class="u">${u}</span></div>
    <button class="circ" data-a="bwStep" data-v="1" aria-label="${_t`0.1 ${u} more`}">${ic('plus', 'sm')}</button></div>${goalStrip(d)}</section>`;
}

// ---------- actions ----------
A.tab = el => {
  const v = el.dataset.v;
  if (v === UI.tab) { toTop(true); return; }
  UI.tab = v; render(); toTop();
  if (v === 'workout' && S.active) wake(true);
};
A.daySel = el => { const d = el.dataset.v; UI.date = d === today() ? null : d; render(); };
A.dayShift = el => { const d = addDays(selDate(), +el.dataset.v); UI.date = d === today() ? null : d; render(); };
C.pickDate = el => { const v = parseDateIn(el.value); if (!v) return; UI.date = v === today() ? null : v; render(); };
A.addTo = el => openPicker({ slot: el.dataset.v, date: selDate() });
A.copyY = el => copyYesterday(el.dataset.v);
function copyYesterday(slot) {
  const d = selDate(), src = entriesOn(addDays(d, -1)).filter(e => e.slot === slot);
  if (!src.length) { toast(_t`Nothing in yesterday’s ${esc(slotName(slot).toLowerCase())}`); return; }
  const made = src.map(e => ({ ...e, id: uid(), date: d, ts: Date.now(), demo: undefined }));
  undoable(_t`Copied ${plural(made.length, 'item')} to ${esc(slotName(slot))}`, () => made.forEach(e => put('entries', e)), () => made.forEach(e => del('entries', e.id)));
}
A.slotMenu = el => {
  const slot = el.dataset.v, d = selDate(), mine = entriesOn(d).filter(e => e.slot === slot), idx = S.set.slots.findIndex(s => s.id === slot);
  menu(slotName(slot), [
    { icon: 'plus', label: _t('Add food'), fn: () => openPicker({ slot, date: d }) },
    { icon: 'zap', label: _t('Quick add'), fn: () => openQuick({ slot, date: d }) },
    { icon: 'spark', label: _t('AI'), fn: () => openMealPhoto({ slot, date: d }) },
    { icon: 'copy', label: _t`Copy yesterday’s ${slotName(slot).toLowerCase()}`, fn: () => copyYesterday(slot) },
    { icon: 'edit', label: _t('Rename meal'), fn: () => openSlotName(slot) },
    { icon: 'chevU', label: _t('Move up'), hide: idx < 1, fn: () => moveSlot(idx, -1) },
    { icon: 'chevD', label: _t('Move down'), hide: idx < 0 || idx >= S.set.slots.length - 1, fn: () => moveSlot(idx, 1) },
    { icon: 'trash', label: _t`Clear ${slotName(slot).toLowerCase()}`, danger: true, hide: !mine.length, fn: () => undoable(_t`Cleared ${esc(slotName(slot))}`, () => mine.forEach(e => del('entries', e.id)), () => mine.forEach(e => put('entries', e))) },
    { icon: 'trash', label: _t('Delete meal'), danger: true, hide: S.set.slots.length < 2, fn: () => delSlot(slot) }
  ]);
};
// ---------- add, rename or delete a meal (also in Settings) ----------
function openSlotName(id) {
  const s = S.set.slots.find(x => x.id === id);
  openSheet({ id: 'slotName', title: s ? _t('Rename meal') : _t('Add meal'), render: () => `<label class="fld"><span>${_t`Name`}</span><input id="sn-name" class="in" value="${esc(s ? slotN(s) : '')}" placeholder="${_t`e.g. Pre-workout`}" autocomplete="off" enterkeyhint="done" data-enter="slotNameSave" data-id="${esc(id || '')}"></label>
    <button class="btn pri block mt8" data-a="slotNameSave" data-id="${esc(id || '')}">${s ? _t('Save') : _t('Add meal')}</button>`, focus: '#sn-name' });
}
A.slotNew = () => openSlotName(null);
A.slotNameSave = el => {
  const inp = $('#sn-name', sheetById('slotName')?.el), name = inp?.value.trim(); if (!name) { shake(inp); toast(_t('Give the meal a name')); return; }
  const s = S.set.slots.find(x => x.id === el.dataset.id);
  if (s) { if (name !== slotN(s)) s.name = name; } else S.set.slots.push({ id: 's-' + uid(), name });
  const ms = sheetById('meal'); if (ms && s && ms.slot === s.id) ms.title = name;
  saveSet(); closeSheet(sheetById('slotName'), true); refreshAll(); toast(s ? _t('Meal renamed') : _t`Added ${esc(name)}`);
};
function moveSlot(i, dir) { const a = S.set.slots, j = i + dir; if (!a[i] || !a[j]) return; [a[i], a[j]] = [a[j], a[i]]; saveSet(); refreshAll(); }
// entries of a deleted meal stay and show under Other; Undo brings the meal back in its place
function delSlot(id) {
  const i = S.set.slots.findIndex(x => x.id === id), s = S.set.slots[i]; if (!s || S.set.slots.length < 2) return;
  const n = S.entries.filter(e => e.slot === s.id).length, ms = sheetById('meal'); if (ms) closeSheet(ms, true);
  undoable(_t`Deleted ${esc(slotN(s))}${n ? _t`. Its ${n} entries show under Other` : ''}`, () => { S.set.slots.splice(i, 1); saveSet(); }, () => { S.set.slots.splice(i, 0, s); saveSet(); });
}
A.editEnt = el => {
  const e = S.entries.find(x => x.id === el.dataset.id); if (!e) return;
  if (e.mode === 'quick') return openQuick({ entry: e });
  openAmount({ food: foodMap().get(e.foodId) || entryFood(e), entry: e });
};
// a stand-in food when the original was deleted, so the entry can still be rescaled
function entryFood(e) { const per = e.mode === 'g' ? e.amt : (e.amt || 1); return { id: null, name: e.name, unit: e.mode === 'g' ? 'g' : 'unit', serving: e.mode === 'g' ? e.amt : 1, servingName: 'serving', gPerUnit: null, kcal: e.kcal / (e.mode === 'g' ? 1 : per), p: e.p / (e.mode === 'g' ? 1 : per), c: e.c / (e.mode === 'g' ? 1 : per), fat: e.fat / (e.mode === 'g' ? 1 : per), fib: (e.fib || 0) / (e.mode === 'g' ? 1 : per) }; }
A.entDel = host => { const e = S.entries.find(x => x.id === host.dataset.id); if (!e) return; undoable(_t`Deleted ${esc(entN(e))}`, () => del('entries', e.id), () => put('entries', e)); };
A.repeatLast = () => {
  const l = lastEntry(); if (!l) return;
  const e = { ...l, id: uid(), date: selDate(), ts: Date.now() }; delete e.demo;
  undoable(_t`Added ${esc(entN(e))} to ${esc(slotName(e.slot))}`, () => put('entries', e), () => del('entries', e.id));
};
A.quickAdd = el => openQuick({ slot: el?.dataset?.v || guessSlot(), date: selDate() });
A.focusBw = () => { const i = $('#bw-in'); if (!i) return; $('#bw-card').scrollIntoView({ behavior: 'smooth', block: 'center' }); i.focus({ preventScroll: true }); };
A.saveBw = () => {
  const i = $('#bw-in'), v = num(i.value), kg = bwIn(v);
  if (!(kg >= 20 && kg <= 400)) { shake(i); toast(_t('Enter a weight between ') + (bwU() === 'kg' ? _t('20 and 400 kg') : _t('44 and 880 lb'))); return; }
  const d = selDate(), old = S.weights.find(x => x.date === d);
  put('weights', { date: d, kg, ts: d === today() ? Date.now() : (old?.ts || dparse(d).getTime() + 8 * 36e5) });
  i.blur(); render(); toast(_t`Weigh-in saved: ${fmtBw(kg)} ${bwU()}`);
};
// − / + start from the value shown, or the last weigh-in when the box is empty
A.bwStep = el => {
  const i = $('#bw-in'), base = num(i.value) || num(i.placeholder); if (!(base > 0)) return;
  i.value = (base + 0.1 * +el.dataset.v).toFixed(1); A.saveBw();
};
C.bwCh = el => { const w = S.weights.find(x => x.date === selDate()), v = el.value.trim(); if (v && v !== (w ? fmtBw(w.kg) : '')) A.saveBw(); }; // typed, then left the box
A.trainMenu = () => {
  const d = selDate(), set = v => { put('days', { ...(S.days[d] || {}), date: d, train: v }); render(); };
  menu(_t('Targets for this day'), [
    { icon: 'cycle', label: _t('Automatic (training if a workout is logged)'), fn: () => set(null) },
    { icon: 'dumbbell', label: _t('Training day'), fn: () => set(true) },
    { icon: 'calendar', label: _t('Rest day'), fn: () => set(false) }
  ]);
};
