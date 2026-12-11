'use strict';
/* Fitness tracker · Today: energy gauge, macros, meals, training week, weigh-in, streaks */

VIEWS.today = () => {
  const d = selDate(), t = dayTargets(d), tot = dayTotals(d);
  return `${demoNote()}${banner()}
  <header class="top">
    <div class="dpick"><div class="cap">${DOWL[dow(d)]} · ${fmtD(d)}</div><h1 class="h1">${dayLabel(d)}</h1><input type="date" id="dpick" value="${d}" data-ch="pickDate" aria-label="Choose a date"></div>
    <div class="row gap8"><button class="circ" data-a="dayShift" data-v="-1" aria-label="Previous day">${ic('chevL')}</button><button class="circ" data-a="dayShift" data-v="1" aria-label="Next day">${ic('chevR')}</button></div>
  </header>
  ${energyCard(d, t, tot)}
  ${quickRow()}
  ${mealsHtml(d)}
  ${todayWorkout(d)}
  ${weightCard(d)}
  ${streakCards()}`;
};

function energyCard(d, t, tot) {
  const pct = t.kcal ? tot.kcal / t.kcal : 0, over = tot.kcal > t.kcal + 0.5, left = Math.round(t.kcal - tot.kcal), ov = S.days[d]?.train;
  const n = String(Math.abs(left)), h = n.length <= 3 ? 46 : n.length === 4 ? 40 : 32, col = over ? CLR.bad : CLR.kcal;
  const inner = `<span class="clbl" style="color:${col}">${over ? 'kcal over' : 'kcal left'}</span><span class="g-num" style="color:${over ? CLR.bad : '#fff'}">${dotNum(n, { h, label: `${n} kcal ${over ? 'over target' : 'left'}` })}</span><span class="g-sub num"><b>${Math.round(tot.kcal)}</b> / ${t.kcal} kcal</span>`;
  return `<section class="card glow hero" style="--g:${col}">
    <div class="row between">${capLbl('Energy', CLR.kcal, ic('flame', 'xs fill'))}${t.split ? `<button class="chip xs" data-a="trainMenu">${ic(t.train ? 'dumbbell' : 'calendar', 'xs')}${t.train ? 'Training day' : 'Rest day'}${ov === true || ov === false ? '' : ' · auto'}</button>` : `<span class="muted xs num">${Math.round(pct * 100)}% eaten</span>`}</div>
    <div class="hero-g">${gauge(pct, { size: 214, n: 64, colors: [CLR.kcalA, over ? CLR.bad : CLR.kcal], inner })}</div>
    ${['p', 'c', 'fat'].map(m => macroRow(m, tot[m], t)).join('')}
    ${t.src === 'manual' ? `<div class="warnline">${ic('warn', 'sm')}<span>No weigh-in yet. Targets use your manual weight, ${fmtBw(t.refKg)} ${bwU()}.</span><button class="chip sm on" data-a="focusBw">Log weight</button></div>` : `<div class="refline">${ic('scale', 'xs')}${esc(refText(t.ref))}</div>`}
  </section>`;
}
function macroRow(m, eaten, t) {
  const tg = t[m], over = eaten > tg + 0.5, left = Math.round(tg - eaten), bad = over && m !== 'p'; // extra protein is fine, extra carbs or fat is not
  const pb = g => t.refKg ? perBwOut(g / t.refKg).toFixed(2) : '–';
  return `<div class="mrow"><div class="mrow-h">${capLbl(MN[m], MCLR[m])}<span class="val num"><b class="${bad ? 'red' : ''}">${Math.round(eaten)}</b> / ${tg} g</span></div>
    ${capBar(eaten, tg, MCLR[m], { label: `${MN[m]}: ${Math.round(eaten)} of ${tg} g`, flag: m !== 'p' })}
    <div class="mrow-f num"><span>${pb(eaten)} / ${pb(tg)} ${perBwU()}</span><span class="${bad ? 'red' : ''}">${over ? (bad ? `${-left} g over` : `${-left} g above target`) : `${left} g left`}</span></div></div>`;
}
function quickRow() {
  const last = lastEntry();
  return `<div class="chips">
    ${last ? `<button class="chip" data-a="repeatLast">${ic('repeat', 'sm')}<span class="t">Repeat ${esc(last.name)}</span></button>` : ''}
    <button class="chip" data-a="quickAdd">${ic('zap', 'sm')}Quick add</button>
    <button class="chip" data-a="focusBw">${ic('scale', 'sm')}Weigh in</button>
  </div>`;
}
function entAmt(e) {
  if (e.mode === 'quick') return 'Quick add';
  if (e.mode === 'g') return fmtG(e.amt);
  const f = foodMap().get(e.foodId);
  return `${nstr(e.amt)} × ${f?.servingName || 'serving'}`;
}
const entRow = e => `<div class="swipe" data-swipe="ent" data-id="${e.id}"><div class="swipe-del">${ic('trash', 'sm')}Delete</div>
  <div class="swipe-fg ent" data-a="editEnt" data-id="${e.id}" role="button" tabindex="0">
    <div class="grow"><div class="t">${esc(e.name)}</div><div class="s">${esc(entAmt(e))} · P ${r0(e.p)} · C ${r0(e.c)} · F ${r0(e.fat)}</div></div>
    <div class="k num">${Math.round(e.kcal)}<small>kcal</small></div></div></div>`;
function mealsHtml(d) {
  const es = entriesOn(d), ids = new Set(S.set.slots.map(s => s.id)), y = entriesOn(addDays(d, -1));
  const groups = S.set.slots.map(s => ({ ...s, es: es.filter(e => e.slot === s.id) }));
  const orphan = es.filter(e => !ids.has(e.slot)); if (orphan.length) groups.push({ id: '', name: 'Other', es: orphan, other: true });
  return groups.map(g => {
    const tt = totals(g.es), yc = g.other ? 0 : y.filter(e => e.slot === g.id).length;
    return `<section class="card meal">
      <div class="meal-h"><span class="nm">${esc(g.name)}</span><span class="kc num">${g.es.length ? Math.round(tt.kcal) + ' kcal' : ''}</span><span class="sp"></span>
        ${g.other ? '' : `<button class="icon-btn" data-a="slotMenu" data-v="${esc(g.id)}" aria-label="${esc(g.name)} options">${ic('more')}</button><button class="circ add" data-a="addTo" data-v="${esc(g.id)}" aria-label="Add food to ${esc(g.name)}">${ic('plus')}</button>`}</div>
      ${g.es.length ? `<div>${g.es.slice().sort((a, b) => a.ts - b.ts).map(entRow).join('')}</div><div class="mline">${macroTxt(tt.p, tt.c, tt.fat)}${macroSplit(tt.p, tt.c, tt.fat)}</div>`
        : `<div class="empty">${yc ? `<button class="link muted" data-a="copyY" data-v="${esc(g.id)}">${ic('copy', 'xs')}Copy yesterday’s ${esc(g.name.toLowerCase())} (${yc})</button>` : 'Nothing logged'}</div>`}
    </section>`;
  }).join('') + `<button class="btn block ghost-b" data-a="slotNew">${ic('plus', 'sm')}Add meal</button>`;
}
const wRow = w => `<button class="wrow" data-a="openW" data-id="${w.id}"><span class="wd"><small>${DOW[dow(w.date)].toUpperCase()}</small><b>${+w.date.slice(8)}</b></span><span class="grow"><span class="t">${esc(w.name)}</span><span class="s">${wStats(w)}</span></span>${prCount(w) ? `<span class="prb" title="Exercises with a PR">${ic('trophy', 'xs')}${prCount(w)}</span>` : ''}${ic('chevR', 'sm dim')}</button>`;
function todayWorkout(d) {
  const ws = workoutDates().get(d) || [], act = S.active && !S.active.editOf && S.active.date === d ? S.active : null, wk = wkStart(d);
  let h = '';
  if (act) h += `<button class="wrow" data-a="tab" data-v="workout"><span class="wd live"><small>NOW</small><b>${ic('timer')}</b></span><span class="grow"><span class="t">${esc(act.name)}</span><span class="s">In progress · <span class="num" data-elapsed>${fmtClock((Date.now() - act.start) / 1000)}</span></span></span>${ic('chevR', 'sm dim')}</button>`;
  h += ws.map(wRow).join('');
  if (!h) h = d === today() && !S.active ? `<button class="btn pri block" data-a="tab" data-v="workout">${ic('dumbbell')}Start workout</button>` : `<div class="empty">No workout logged</div>`;
  const n = weekCount(wk), g = S.set.weeklyGoal;
  return `<section class="card"><div class="row between">${capLbl('Training', CLR.train, ic('dumbbell', 'xs'))}<span class="wk-n num"><b>${n}</b>/${g}<small> this week</small></span></div>
    ${weekCols(x => workoutDates().has(x) ? 1 : 0, CLR.train, { ws: wk })}
    <div class="mt12">${h}</div></section>`;
}
function weightCard(d) {
  const w = S.weights.find(x => x.date === d), last = lastWeight(d), a = avg7(d), a0 = avg7(addDays(d, -7));
  const pts = weightsAsc().filter(x => x.date <= d && x.date > addDays(d, -42)).map(x => ({ x: dnum(x.date), y: bwOut(x.kg) }));
  const ch = a != null && a0 != null ? bwOut(a) - bwOut(a0) : null;
  return `<section class="card" id="bw-card"><div class="row between">${capLbl('Bodyweight', CLR.body, ic('scale', 'xs'))}${a ? `<span class="muted sm num">7-day avg ${fmtBw(a)} ${bwU()}</span>` : ''}</div>
    <div class="bw-row"><div class="bw-v"><span><b class="num">${last ? fmtBw(last.kg) : '–'}</b><small>${bwU()}</small></span>${ch != null ? `<span class="dpill flat">${ic(ch > 0.05 ? 'up' : ch < -0.05 ? 'down' : 'minus', 'xs')}${Math.abs(ch).toFixed(1)} ${bwU()} <span class="muted">vs last week</span></span>` : ''}</div>
      <div class="bw-sp">${pts.length > 1 ? spark(pts, { color: CLR.body, w: 132, h: 52, dots: false }) : ''}</div></div>
    <div class="row mt12"><div class="unit-in grow">${numIn('bw-in', w ? fmtBw(w.kg) : '', { dec: 1, cls: 'big', enter: 'saveBw', ph: last ? fmtBw(last.kg) : (bwU() === 'kg' ? '80.0' : '176.0'), label: `Bodyweight in ${bwU()}` })}<span class="u">${bwU()}</span></div><button class="btn pri" data-a="saveBw">${w ? 'Update' : 'Save'}</button></div>
    ${w ? `<div class="muted sm mt8">Logged ${fmtD(d)}${w.ts ? ' at ' + fmtHM(w.ts) : ''}</div>` : ''}</section>`;
}
const weekDots = (f, color, big) => { const t = today(), ws = wkStart(t); return `<div class="dots ${big ? 'lg' : ''}" style="--c:${color}">${[0, 1, 2, 3, 4, 5, 6].map(i => { const d = addDays(ws, i); return `<i class="${f(d) ? 'on' : ''} ${d === t ? 'now' : ''} ${d > t ? 'fut' : ''}" title="${DOWL[i]}"></i>`; }).join('')}</div>`; };
function streakCards() {
  const tr = trainStreaks(), nu = nutStreaks(), ws = wkStart(today());
  return `<div class="grid2">
    <button class="card stk" data-a="goStreaks" data-v="train" style="--c:${CLR.train}">${capLbl('Training streak', CLR.train)}<span class="stv">${ic('flame', 'fill')}<b class="num">${tr.cur}</b>${tr.cur === 1 ? 'week' : 'weeks'}</span>${weekDots(d => workoutDates().has(d), CLR.train)}<span class="muted xs">${weekCount(ws)}/${S.set.weeklyGoal} this week</span></button>
    <button class="card stk" data-a="goStreaks" data-v="nut" style="--c:${CLR.kcal}">${capLbl('On-target streak', CLR.kcal)}<span class="stv">${ic('flame', 'fill')}<b class="num">${nu.cur}</b>${nu.cur === 1 ? 'day' : 'days'}</span>${weekDots(d => nutStatus(d) === 'hit', CLR.kcal)}<span class="muted xs">Best ${plural(nu.best || 0, 'day')}</span></button>
  </div>`;
}

// ---------- actions ----------
A.tab = el => {
  const v = el.dataset.v;
  if (v === UI.tab) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  UI.tab = v; render(); window.scrollTo(0, 0);
  if (v === 'workout' && S.active) wake(true);
};
A.dayShift = el => { const d = addDays(selDate(), +el.dataset.v); UI.date = d === today() ? null : d; render(); };
C.pickDate = el => { const v = parseDateIn(el.value); if (!v) return; UI.date = v === today() ? null : v; render(); };
A.addTo = el => openPicker({ slot: el.dataset.v, date: selDate() });
A.copyY = el => copyYesterday(el.dataset.v);
function copyYesterday(slot) {
  const d = selDate(), src = entriesOn(addDays(d, -1)).filter(e => e.slot === slot);
  if (!src.length) { toast(`Nothing in yesterday’s ${esc(slotName(slot).toLowerCase())}`); return; }
  const made = src.map(e => ({ ...e, id: uid(), date: d, ts: Date.now(), demo: undefined }));
  undoable(`Copied ${plural(made.length, 'item')} to ${esc(slotName(slot))}`, () => made.forEach(e => put('entries', e)), () => made.forEach(e => del('entries', e.id)));
}
A.slotMenu = el => {
  const slot = el.dataset.v, d = selDate(), mine = entriesOn(d).filter(e => e.slot === slot);
  menu(slotName(slot), [
    { icon: 'plus', label: 'Add food', fn: () => openPicker({ slot, date: d }) },
    { icon: 'zap', label: 'Quick add', fn: () => openQuick({ slot, date: d }) },
    { icon: 'copy', label: `Copy yesterday’s ${slotName(slot).toLowerCase()}`, fn: () => copyYesterday(slot) },
    { icon: 'edit', label: 'Rename meal', fn: () => openSlotName(slot) },
    { icon: 'trash', label: `Clear ${slotName(slot).toLowerCase()}`, danger: true, hide: !mine.length, fn: () => undoable(`Cleared ${esc(slotName(slot))}`, () => mine.forEach(e => del('entries', e.id)), () => mine.forEach(e => put('entries', e))) },
    { icon: 'trash', label: 'Delete meal', danger: true, hide: S.set.slots.length < 2, fn: () => delSlot(slot) }
  ]);
};
// ---------- add, rename or delete a meal (also in Settings) ----------
function openSlotName(id) {
  const s = S.set.slots.find(x => x.id === id);
  openSheet({ id: 'slotName', title: s ? 'Rename meal' : 'Add meal', render: () => `<label class="fld"><span>Name</span><input id="sn-name" class="in" value="${esc(s?.name || '')}" placeholder="e.g. Pre-workout" autocomplete="off" enterkeyhint="done" data-enter="slotNameSave" data-id="${esc(id || '')}"></label>
    <button class="btn pri block mt8" data-a="slotNameSave" data-id="${esc(id || '')}">${s ? 'Save' : 'Add meal'}</button>`, focus: '#sn-name' });
}
A.slotNew = () => openSlotName(null);
A.slotNameSave = el => {
  const inp = $('#sn-name', sheetById('slotName')?.el), name = inp?.value.trim(); if (!name) { shake(inp); toast('Give the meal a name'); return; }
  const s = S.set.slots.find(x => x.id === el.dataset.id);
  if (s) s.name = name; else S.set.slots.push({ id: 's-' + uid(), name });
  saveSet(); closeSheet(sheetById('slotName'), true); render(); toast(s ? 'Meal renamed' : `Added ${esc(name)}`);
};
// entries of a deleted meal stay and show under Other; Undo brings the meal back in its place
function delSlot(id) {
  const i = S.set.slots.findIndex(x => x.id === id), s = S.set.slots[i]; if (!s || S.set.slots.length < 2) return;
  const n = S.entries.filter(e => e.slot === s.id).length;
  undoable(`Deleted ${esc(s.name)}${n ? `. Its ${n} entries show under Other` : ''}`, () => { S.set.slots.splice(i, 1); saveSet(); }, () => { S.set.slots.splice(i, 0, s); saveSet(); });
}
A.editEnt = el => {
  const e = S.entries.find(x => x.id === el.dataset.id); if (!e) return;
  if (e.mode === 'quick') return openQuick({ entry: e });
  openAmount({ food: foodMap().get(e.foodId) || entryFood(e), entry: e });
};
// a stand-in food when the original was deleted, so the entry can still be rescaled
function entryFood(e) { const per = e.mode === 'g' ? e.amt : (e.amt || 1); return { id: null, name: e.name, unit: e.mode === 'g' ? 'g' : 'unit', serving: e.mode === 'g' ? e.amt : 1, servingName: 'serving', gPerUnit: null, kcal: e.kcal / (e.mode === 'g' ? 1 : per), p: e.p / (e.mode === 'g' ? 1 : per), c: e.c / (e.mode === 'g' ? 1 : per), fat: e.fat / (e.mode === 'g' ? 1 : per), fib: (e.fib || 0) / (e.mode === 'g' ? 1 : per) }; }
A.entDel = host => { const e = S.entries.find(x => x.id === host.dataset.id); if (!e) return; undoable(`Deleted ${esc(e.name)}`, () => del('entries', e.id), () => put('entries', e)); };
A.repeatLast = () => {
  const l = lastEntry(); if (!l) return;
  const e = { ...l, id: uid(), date: selDate(), ts: Date.now() }; delete e.demo;
  undoable(`Added ${esc(e.name)} to ${esc(slotName(e.slot))}`, () => put('entries', e), () => del('entries', e.id));
};
A.quickAdd = el => openQuick({ slot: el?.dataset?.v || guessSlot(), date: selDate() });
A.focusBw = () => { const i = $('#bw-in'); if (!i) return; $('#bw-card').scrollIntoView({ behavior: 'smooth', block: 'center' }); i.focus({ preventScroll: true }); };
A.saveBw = () => {
  const i = $('#bw-in'), v = num(i.value), kg = bwIn(v);
  if (!(kg >= 20 && kg <= 400)) { shake(i); toast('Enter a weight between ' + (bwU() === 'kg' ? '20 and 400 kg' : '44 and 880 lb')); return; }
  const d = selDate(), old = S.weights.find(x => x.date === d);
  put('weights', { date: d, kg, ts: d === today() ? Date.now() : (old?.ts || dparse(d).getTime() + 8 * 36e5) });
  i.blur(); render(); toast(`Weigh-in saved: ${fmtBw(kg)} ${bwU()}`);
};
A.trainMenu = () => {
  const d = selDate(), set = v => { put('days', { ...(S.days[d] || {}), date: d, train: v }); render(); };
  menu('Targets for this day', [
    { icon: 'cycle', label: 'Automatic (training if a workout is logged)', fn: () => set(null) },
    { icon: 'dumbbell', label: 'Training day', fn: () => set(true) },
    { icon: 'calendar', label: 'Rest day', fn: () => set(false) }
  ]);
};
A.goStreaks = el => { UI.tab = 'progress'; UI.prog.view = 'consistency'; UI.prog.mode = el.dataset.v; render(); window.scrollTo(0, 0); };
