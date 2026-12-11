'use strict';
/* Fitness tracker · Progress: consistency calendar, streaks, heatmap, body, nutrition, strength widgets, history */

const PV = {};
const RANGES = [['4w', '4 weeks'], ['3m', '3 months'], ['1y', '1 year'], ['all', 'All']];
const RANGE_TXT = { '4w': 'the last 4 weeks', '3m': 'the last 3 months', '1y': 'the last year', all: 'all time' };
const RANGE_SHORT = { '4w': '4 weeks', '3m': '3 months', '1y': '1 year', all: 'all time' };
VIEWS.progress = () => {
  const P = UI.prog;
  return `${demoNote()}${banner()}<header class="top"><div><div class="cap">${RANGE_SHORT[P.range]}</div><h1 class="h1">Progress</h1></div></header>
  <div class="chips">${[['consistency', 'Consistency'], ['body', 'Body'], ['nutrition', 'Nutrition'], ['strength', 'Strength'], ['history', 'History']].map(([v, l]) => `<button class="chip ${P.view === v ? 'on' : ''}" data-a="progView" data-v="${v}">${l}</button>`).join('')}</div>
  ${seg('progRange', RANGES, P.range)}
  <div class="mt16">${PV[P.view]()}</div>`;
};
A.progView = el => { UI.prog.view = el.dataset.v; render(); };
A.progRange = el => { UI.prog.range = el.dataset.v; render(); };

// ---------- consistency ----------
const modeClr = mode => mode === 'train' ? CLR.train : CLR.kcal;
PV.consistency = () => {
  const mode = UI.prog.mode;
  return `${seg('progMode', [['train', 'Training'], ['nut', 'Nutrition']], mode, 'sm')}
    <div class="mt12">${calCard(mode)}</div>
    ${streakPair(mode)}
    ${consCard(mode)}`;
};
A.progMode = el => { UI.prog.mode = el.dataset.v; render(); };
const dayState = (d, mode) => mode === 'train' ? (workoutDates().has(d) ? 'on' : '') : ({ hit: 'on', logged: 'half' }[nutStatus(d)] || '');
function weekMark(ws, mode) {
  const t = today(); if (ws > t) return '<span class="wk"></span>';
  if (mode === 'train') { const n = weekCount(ws), g = S.set.weeklyGoal; return `<span class="wk" title="${n} of ${g} workouts">${n >= g ? `<span class="chk">${ic('check')}</span>` : `${n}/${g}`}</span>`; }
  let h = 0; for (let i = 0; i < 7; i++) if (nutStatus(addDays(ws, i)) === 'hit') h++;
  const g = S.set.nutWeekGoal; return `<span class="wk" title="${h} days on target">${h >= g ? `<span class="chk">${ic('check')}</span>` : `${h}/7`}</span>`;
}
function calCard(mode) {
  const t = today(), m = UI.prog.month || t.slice(0, 7), [y, mo] = m.split('-').map(Number), c = modeClr(mode);
  const first = `${m}-01`, last = `${m}-${pad(new Date(y, mo, 0).getDate())}`;
  const sel = UI.prog.sel && UI.prog.sel.slice(0, 7) === m ? UI.prog.sel : (t.slice(0, 7) === m ? t : null);
  let cells = DOW.map(d => `<span class="dh">${d[0]}</span>`).join('') + `<span class="dh" title="Weekly goal">${ic('target', 'xs')}</span>`, count = 0;
  for (let w = wkStart(first); w <= last; w = addDays(w, 7)) {
    for (let i = 0; i < 7; i++) {
      const d = addDays(w, i);
      if (d < first || d > last) { cells += '<span></span>'; continue; }
      const st = d > t ? 'fut' : dayState(d, mode);
      if (mode === 'train') count += (workoutDates().get(d) || []).length; else if (st === 'on') count++;
      cells += `<button class="c ${st} ${d === t ? 'today' : ''} ${d === sel ? 'sel' : ''}" data-a="calSel" data-v="${d}" aria-label="${fmtD(d)}${st === 'on' ? (mode === 'train' ? ', workout' : ', on target') : st === 'half' ? ', logged' : ''}">${+d.slice(8)}</button>`;
    }
    cells += weekMark(w, mode);
  }
  const lbl = mode === 'train' ? (count === 1 ? 'workout' : 'workouts') : (count === 1 ? 'day on target' : 'days on target');
  return `<section class="card glow" style="--g:${c}">
    <div class="cap">${MONTHS[mo - 1]} ${y}</div>
    <div class="row between"><div class="calnum"><b class="num">${count}</b><span>${lbl}</span></div>
      <div class="row gap8"><button class="circ" data-a="calNav" data-v="-1" aria-label="Previous month">${ic('chevL', 'sm')}</button><button class="circ" data-a="calNav" data-v="1" aria-label="Next month" ${m >= t.slice(0, 7) ? 'disabled' : ''}>${ic('chevR', 'sm')}</button></div></div>
    <div class="cal" style="--c:${c}">${cells}</div>
    ${mode === 'nut' ? `<div class="legend mt12" style="margin-bottom:0"><span><i style="background:${c}"></i>On target</span><span><i style="background:${mix(c, '#1d1d21', 0.68)}"></i>Logged</span><span><i style="background:#1d1d21"></i>Nothing logged</span></div>` : ''}
    ${sel ? `<div class="selday">${selDay(sel, mode)}</div>` : ''}
  </section>`;
}
function selDay(d, mode) {
  const lab = `<span class="wd"><small>${DOW[dow(d)].toUpperCase()}</small><b>${+d.slice(8)}</b></span>`;
  if (mode === 'train') {
    const ws = workoutDates().get(d) || [];
    return ws.length ? ws.map(wRow).join('') : `<div class="wrow">${lab}<span class="grow"><span class="t">${d === today() ? 'No workout yet' : 'Rest day'}</span><span class="s">${fmtD(d)}</span></span></div>`;
  }
  const tot = dayTotals(d), tg = dayTargets(d), st = nutStatus(d);
  return `<button class="wrow" data-a="openDay" data-v="${d}">${lab}<span class="grow"><span class="t">${st === 'hit' ? 'On target' : st === 'logged' ? 'Off target' : 'Nothing logged'}</span><span class="s num">${Math.round(tot.kcal)} / ${tg.kcal} kcal · P ${r0(tot.p)} / ${tg.p} g</span></span>${ic('chevR', 'sm dim')}</button>`;
}
A.calSel = el => { UI.prog.sel = el.dataset.v; render(); };
A.calNav = el => {
  const m = UI.prog.month || today().slice(0, 7), [y, mo] = m.split('-').map(Number), d = new Date(y, mo - 1 + +el.dataset.v, 1);
  UI.prog.month = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; UI.prog.sel = null; render();
};
A.openDay = el => { const d = el.dataset.v; UI.date = d === today() ? null : d; UI.tab = 'today'; render(); window.scrollTo(0, 0); };
function streakPair(mode) {
  const s = mode === 'train' ? trainStreaks() : nutStreaks(), unit = mode === 'train' ? 'week' : 'day', c = modeClr(mode);
  const cols = mode === 'train' ? weekCols(d => workoutDates().has(d) ? 1 : 0, c) : weekCols(d => { const st = nutStatus(d); if (st === 'none') return 0; const tg = dayTargets(d), k = dayTotals(d).kcal; return { v: tg.kcal ? Math.min(1, k / tg.kcal) : 0, c: st === 'hit' ? c : mix(c, '#1d1d21', 0.6) }; }, c);
  return `<div class="grid2">
    <div class="card stk" style="--c:${c}">${capLbl('Current streak', c)}<span class="stv">${ic('flame', 'fill')}<b class="num">${s.cur}</b>${s.cur === 1 ? unit : unit + 's'}</span>${cols}</div>
    <div class="card stk" style="--c:${c}">${capLbl('Longest streak', c)}<span class="stv">${ic('trophy', 'fill')}<b class="num">${s.best}</b>${s.best === 1 ? unit : unit + 's'}</span><span class="muted sm">${s.best ? `${fmtD(s.from)} –<br>${fmtD(s.to)}` : 'Not started yet'}</span></div>
  </div>
  <p class="muted xs" style="margin:-2px 4px 14px">${mode === 'train' ? `A week counts when you reach your goal of ${plural(S.set.weeklyGoal, 'workout')}. The current week does not break a streak until it ends.` : `A day counts when calories are within ±${S.set.nutTol}% of target and protein reaches ${S.set.protMin}% of target. The bars show how much of the calorie target you ate.`}</p>`;
}
function consCard(mode) {
  const from = rangeStart(UI.prog.range), pct = mode === 'train' ? trainPct(from) : nutPct(from), t = today(), cw = wkStart(t), c = modeClr(mode);
  // the grid follows the range, is always at least 13 weeks wide, and does not start long before your first entry
  const w13 = addDays(cw, -7 * 12), start = maxD(minD(wkStart(from), w13), minD(wkStart(firstDate() || t), w13));
  let cells = '', prevMonth = '', wkHit = 0, wkN = 0, cols = 0, dHit = 0, dN = 0;
  for (let w = start; w <= cw; w = addDays(w, 7)) {
    const mon = w.slice(5, 7); cols++;
    cells += mon !== prevMonth ? `<em>${MONTHS[+mon - 1].slice(0, 3)}</em>` : '<em></em>';
    prevMonth = mon;
    for (let i = 0; i < 7; i++) { const d = addDays(w, i); cells += `<i class="${d > t ? 'fut' : dayState(d, mode)}" title="${fmtD(d)}"></i>`; }
  }
  const dw = doneWorkouts(), ds = [...entriesByDate().keys()].sort();
  // same weeks and days as trainPct / nutPct, so the side numbers explain the gauge
  if (mode === 'train' && dw.length) for (let w = maxD(wkStart(from), wkStart(dw[dw.length - 1].date)); w <= cw; w = addDays(w, 7)) { if (w === cw && weekCount(w) < S.set.weeklyGoal) continue; wkN++; if (weekCount(w) >= S.set.weeklyGoal) wkHit++; }
  if (mode === 'nut' && ds.length) for (let d = maxD(from, ds[0]); d <= t; d = addDays(d, 1)) { const st = nutStatus(d); if (d === t && st !== 'hit') continue; dN++; if (st === 'hit') dHit++; }
  UI.after.push(() => { const h = $('#heat-wrap'); if (h) h.scrollLeft = h.scrollWidth; });
  const p = pct == null ? null : Math.round(pct * 100);
  const inner = `<span class="g-num">${dotNum(p == null ? '-' : String(p), { h: 32, label: p == null ? 'No data' : `${p} percent` })}</span><span class="clbl" style="color:${c}">${mode === 'train' ? '% of goal' : '% of days'}</span>`;
  return `<section class="card"><div class="row between">${capLbl('Consistency', c, ic('cycle', 'xs'))}<span class="muted xs">${RANGE_SHORT[UI.prog.range]}</span></div>
    <div class="cons-row">${gauge(pct || 0, { size: 140, n: 48, colors: [mix(c, '#ffffff', 0.35), c], glow: c, inner })}
      <div class="cons-side">${mode === 'train' ? `<div><b class="num">${wkHit}</b><span class="muted"> of ${plural(wkN, 'week')}</span></div><div class="muted sm">reached your goal of ${plural(S.set.weeklyGoal, 'workout')}</div>` : `<div><b class="num">${dHit}</b><span class="muted"> of ${plural(dN, 'day')}</span></div><div class="muted sm">on target since you started logging</div>`}</div></div>
    <div class="heat-wrap" id="heat-wrap"><div class="heat ${cols <= 18 ? 'fit' : ''}" style="--c:${c}" role="img" aria-label="${mode === 'train' ? 'Workout days' : 'Days on target'}, one square per day">${cells}</div></div>
    <div class="muted sm mt12">${mode === 'train' ? `Share of your weekly goal reached, ${RANGE_TXT[UI.prog.range]}.` : `Share of days on target since you started logging, ${RANGE_TXT[UI.prog.range]}. Today counts once it is on target.`}</div></section>`;
}

// ---------- body ----------
PV.body = () => {
  const from = rangeStart(UI.prog.range), t = today(), all = weightsAsc(), ws = all.filter(w => w.date >= from), u = bwU();
  const a7 = avg7(t), first7 = ws.length ? avg7(ws[0].date) : null, last = all[all.length - 1];
  const ch = a7 != null && first7 != null && ws.length > 1 ? bwOut(a7) - bwOut(first7) : null;
  const pts = ws.map(w => ({ x: dnum(w.date), y: bwOut(w.kg), d: w.date })), avg = ws.map(w => ({ x: dnum(w.date), y: bwOut(avg7(w.date)) }));
  const byX = new Map(pts.map((p, i) => [p.x, { p, a: avg[i] }]));
  mountChart('ch-bw', {
    x0: dnum(from), x1: dnum(t), areas: [{ pts: avg, color: CLR.body, dots: false }], dots: [{ pts, color: '#6f6f76', r: 2.6, ring: false }], xs: pts.map(p => p.x), label: 'Bodyweight with 7-day average',
    yFmt: v => String(rnd(v, 1)), empty: 'Log your weight on the Today tab to see the trend.',
    tip: x => { const o = byX.get(x); return `${DOW[dow(o.p.d)]} ${fmtD(o.p.d)}${tipRow('Weigh-in', `${o.p.y.toFixed(1)} ${u}`, '#6f6f76')}${tipRow('7-day avg', `${o.a.y.toFixed(1)} ${u}`, CLR.body)}`; }
  });
  const list = all.slice().reverse(), shown = UI.prog.bwAll ? list : list.slice(0, 14), vals = ws.map(w => bwOut(w.kg));
  const hero = last ? `<section class="card glow hero-b" style="--g:${CLR.body}">
      <div class="row between">${capLbl('Bodyweight', CLR.body, ic('scale', 'xs'))}<span class="muted xs">${fmtD(last.date)}</span></div>
      <div class="hb-v">${dotNum(fmtBw(last.kg), { h: 50 })}<small>${u}</small></div>
      <div class="row wrap gap8">${a7 ? `<span class="pilltag">7-day avg <b class="num">${fmtBw(a7)} ${u}</b></span>` : ''}${ch != null ? `<span class="dpill flat">${ic(ch > 0.05 ? 'up' : ch < -0.05 ? 'down' : 'minus', 'xs')}${Math.abs(ch).toFixed(1)} ${u} <span class="muted">in ${RANGE_SHORT[UI.prog.range]}</span></span>` : ''}</div>
      ${vals.length > 1 ? `<div class="mt16">${rangeBand(Math.min(...vals), Math.max(...vals), bwOut(last.kg), { color: CLR.body, fmt: v => v.toFixed(1), mid: `range, ${plural(vals.length, 'weigh-in')}` })}</div>` : ''}
    </section>` : `<div class="card empty-state">Log your weight on the Today tab to see the trend.</div>`;
  return `${hero}
    <section class="card"><div class="card-h"><span class="h3">Trend</span><span class="muted xs">${u}</span></div>
      <div class="legend"><span><i class="dt" style="background:#6f6f76"></i>Daily weigh-in</span><span><i class="ln" style="background:${CLR.body}"></i>7-day average</span></div>
      <div class="chart" id="ch-bw" style="height:220px"></div></section>
    <section class="card"><div class="h3" style="margin-bottom:10px">Add a weigh-in</div>
      <div class="row"><input id="bw-date" class="in" type="date" value="${t}" max="${t}" aria-label="Date" style="flex:1.1"><div class="unit-in" style="flex:1">${numIn('bw-v', '', { dec: 1, enter: 'addBw', ph: last ? fmtBw(last.kg) : '', label: `Weight in ${u}` })}<span class="u">${u}</span></div></div>
      <button class="btn pri block mt12" data-a="addBw">Save weigh-in</button></section>
    ${list.length ? `<section class="card pad0">${shown.map(w => `<div class="swipe" data-swipe="wt" data-id="${w.date}"><div class="swipe-del">${ic('trash', 'sm')}Delete</div><div class="swipe-fg ent" data-a="editBw" data-id="${w.date}" role="button" tabindex="0"><div class="grow"><div class="t">${DOW[dow(w.date)]} ${fmtD(w.date)}</div><div class="s">${w.ts ? 'at ' + fmtHM(w.ts) : ''}</div></div><div class="k num">${fmtBw(w.kg)}<small>${u}</small></div></div></div>`).join('')}</section>
      ${list.length > 14 ? `<button class="btn block ghost" data-a="bwAll">${UI.prog.bwAll ? 'Show fewer' : `Show all ${list.length}`}</button>` : ''}` : ''}`;
};
A.bwAll = () => { UI.prog.bwAll = !UI.prog.bwAll; render(); };
A.addBw = () => {
  const d = parseDateIn($('#bw-date').value), kg = bwIn(num($('#bw-v').value));
  if (!d || d > today()) { shake($('#bw-date')); toast('Pick a date up to today'); return; }
  if (!(kg >= 20 && kg <= 400)) { shake($('#bw-v')); toast('Enter a realistic weight'); return; }
  const old = S.weights.find(w => w.date === d);
  put('weights', { date: d, kg, ts: d === today() ? Date.now() : (old?.ts || dparse(d).getTime() + 8 * 36e5) }); render(); toast(`Saved ${fmtBw(kg)} ${bwU()} for ${fmtD(d)}`);
};
A.editBw = el => {
  const w = S.weights.find(x => x.date === el.dataset.id); if (!w) return;
  openSheet({
    id: 'bwEd', title: `Weigh-in ${fmtD(w.date)}`, render: () => `<div class="unit-in">${numIn('bwe', fmtBw(w.kg), { dec: 1, cls: 'xl', enter: 'bwEdSave', label: `Weight in ${bwU()}` })}<span class="u">${bwU()}</span></div>
      <div class="row mt16"><button class="btn danger" data-a="bwEdDel" aria-label="Delete weigh-in">${ic('trash', 'sm')}</button><button class="btn pri grow" data-a="bwEdSave">Save</button></div>`, w
  });
};
A.bwEdSave = el => { const s = sheetById('bwEd'), kg = bwIn(num($('#bwe').value)); if (!(kg >= 20 && kg <= 400)) { shake($('#bwe')); return; } put('weights', { ...s.w, kg }); closeSheet(s, true); render(); toast('Weigh-in updated'); };
A.bwEdDel = () => { const s = sheetById('bwEd'), w = s.w; closeSheet(s, true); undoable(`Deleted weigh-in ${fmtD(w.date)}`, () => del('weights', w.date), () => put('weights', w)); };
A.wtDel = host => { const w = S.weights.find(x => x.date === host.dataset.id); if (!w) return; undoable(`Deleted weigh-in ${fmtD(w.date)}`, () => del('weights', w.date), () => put('weights', w)); };

// ---------- nutrition ----------
PV.nutrition = () => {
  const from = rangeStart(UI.prog.range), t = today(), x0 = dnum(from), x1 = dnum(t), days = x1 - x0 + 1, weekly = days > 100;
  const logged = []; for (let d = from; d <= t; d = addDays(d, 1)) if (entriesOn(d).length) logged.push(d);
  const avgOf = k => logged.length ? sum(logged, d => dayTotals(d)[k]) / logged.length : null;
  const avgT = k => logged.length ? sum(logged, d => dayTargets(d)[k]) / logged.length : null;
  const hits = logged.filter(d => nutStatus(d) === 'hit').length;
  const bins = new Map();
  for (let d = from; d <= t; d = addDays(d, 1)) {
    const key = weekly ? dnum(wkStart(d)) : dnum(d), b = bins.get(key) || { x: key, n: 0, kcal: 0, p: 0, c: 0, fat: 0, tk: 0, tp: 0, td: 0 };
    const tg = dayTargets(d); b.tk += tg.kcal; b.tp += tg.p; b.td++;
    if (entriesOn(d).length) { const tt = dayTotals(d); b.n++; b.kcal += tt.kcal; b.p += tt.p; b.c += tt.c; b.fat += tt.fat; }
    bins.set(key, b);
  }
  const B = [...bins.values()], withData = B.filter(b => b.n), bin = weekly ? 7 : 1, bx0 = weekly ? dnum(wkStart(from)) : x0, bx1 = weekly ? dnum(wkStart(t)) + 6 : x1;
  const per = (b, k) => b[k] / b.n, lab = x => weekly ? `Week of ${fmtD(dfrom(x))}` : `${DOW[dow(dfrom(x))]} ${fmtD(dfrom(x))}`;
  const by = new Map(B.map(b => [b.x, b]));
  const firstX = withData.length ? withData[0].x : Infinity;
  const barSpec = (k, tk, name, unit, color, flagOver) => ({
    x0: bx0, x1: bx1, bin, zero: true, bars: withData.map(b => ({ x: b.x, y: per(b, k), color: flagOver && per(b, k) > b[tk] / b.td * (1 + S.set.nutTol / 100) ? CLR.bad : color })), ref: B.filter(b => b.x >= firstX).map(b => ({ x: b.x, y: b[tk] / b.td })), xs: withData.map(b => b.x), label: `${name} per ${weekly ? 'week (daily average)' : 'day'} with target`,
    yFmt: v => String(Math.round(v)), tip: x => { const b = by.get(x); return `${lab(x)}${tipRow(name + (weekly ? ' (avg)' : ''), `${Math.round(per(b, k))} ${unit}`, color)}${tipRow('Target', `${Math.round(b[tk] / b.td)} ${unit}`)}`; }
  });
  mountChart('ch-kcal', barSpec('kcal', 'tk', 'Calories', 'kcal', CLR.kcal, true));
  mountChart('ch-prot', barSpec('p', 'tp', 'Protein', 'g', CLR.p, false));
  // weekly average macros as energy share
  const W = new Map();
  for (const d of logged) { const k = dnum(wkStart(d)), w = W.get(k) || { x: k, n: 0, p: 0, c: 0, fat: 0 }, tt = dayTotals(d); w.n++; w.p += tt.p; w.c += tt.c; w.fat += tt.fat; W.set(k, w); }
  const WK = [...W.values()].sort((a, b) => a.x - b.x), wby = new Map(WK.map(w => [w.x, w]));
  mountChart('ch-mac', {
    x0: dnum(wkStart(from)), x1: dnum(wkStart(t)) + 6, bin: 7, zero: true, xs: WK.map(w => w.x), label: 'Average daily calories from protein, carbs and fat per week',
    stacks: WK.map(w => ({ x: w.x, parts: [{ y: w.p / w.n * 4, color: CLR.p }, { y: w.c / w.n * 4, color: CLR.c }, { y: w.fat / w.n * 9, color: CLR.fat }] })),
    yFmt: v => String(Math.round(v)), tip: x => { const w = wby.get(x); return `Week of ${fmtD(dfrom(x))}${tipRow('Protein', `${r0(w.p / w.n)} g`, CLR.p)}${tipRow('Carbs', `${r0(w.c / w.n)} g`, CLR.c)}${tipRow('Fat', `${r0(w.fat / w.n)} g`, CLR.fat)}${tipRow('Total', `${Math.round((w.p * 4 + w.c * 4 + w.fat * 9) / w.n)} kcal`)}`; }
  });
  const ak = avgOf('kcal'), at = avgT('kcal'), ratio = ak != null && at ? ak / at : null, ap = avgOf('p'), apt = avgT('p');
  const inner = ratio == null ? '<span class="muted">No food logged in this range</span>' : `<span class="zg-v num">${Math.round(ak)}</span><span class="clbl" style="color:${CLR.kcal}">kcal a day</span>`;
  return `<section class="card glow" style="--g:${CLR.kcal}"><div class="row between">${capLbl('Average intake', CLR.kcal, ic('flame', 'xs fill'))}<span class="muted xs">${RANGE_SHORT[UI.prog.range]}</span></div>
      ${zoneGauge(ratio, S.set.nutTol / 100, { inner, label: ratio == null ? 'No data' : `Average ${Math.round(ak)} kcal a day, ${Math.round(ratio * 100)} percent of target`, tick: v => Math.round(v * 100) + '%' })}
      ${ratio != null ? `<div class="row center mt8"><span class="pilltag">${Math.round(ratio * 100)}% of target · <b class="num">${Math.round(at)}</b> kcal</span></div>` : ''}
      ${ap != null ? `<div class="mrow" style="margin-top:6px"><div class="mrow-h">${capLbl('Protein', CLR.p)}<span class="val num"><b>${Math.round(ap)}</b> / ${Math.round(apt)} g a day</span></div>${capBar(ap, apt, CLR.p, { label: 'Average protein against target', flag: false })}</div>` : ''}
    </section>
    <div class="tiles">${tile('Days logged', `${logged.length}<small> / ${days}</small>`)}${tile('On target', `${hits}<small> days</small>`, CLR.kcal)}</div>
    <section class="card"><div class="card-h"><span class="h3">Calories${weekly ? ', weekly average' : ''}</span></div><div class="legend"><span><i style="background:${CLR.kcal}"></i>Eaten</span><span><i style="background:${CLR.bad}"></i>Over target</span><span><i class="ln dash"></i>Target</span></div><div class="chart" id="ch-kcal"></div></section>
    <section class="card"><div class="card-h"><span class="h3">Protein${weekly ? ', weekly average' : ''}</span></div><div class="legend"><span><i style="background:${CLR.p}"></i>Eaten</span><span><i class="ln dash"></i>Target</span></div><div class="chart" id="ch-prot"></div></section>
    <section class="card"><div class="card-h"><span class="h3">Weekly average macros</span></div><div class="legend"><span><i style="background:${CLR.p}"></i>Protein</span><span><i style="background:${CLR.c}"></i>Carbs</span><span><i style="background:${CLR.fat}"></i>Fat</span></div><div class="chart" id="ch-mac"></div>
      ${WK.length ? `<details><summary>Show as a table</summary><div class="tbl-wrap"><table><thead><tr><th>Week of</th><th>kcal</th><th>Protein</th><th>Carbs</th><th>Fat</th></tr></thead><tbody>${WK.slice().reverse().map(w => `<tr><td>${fmtD(dfrom(w.x))}</td><td>${Math.round((w.p * 4 + w.c * 4 + w.fat * 9) / w.n)}</td><td>${r0(w.p / w.n)} g</td><td>${r0(w.c / w.n)} g</td><td>${r0(w.fat / w.n)} g</td></tr>`).join('')}</tbody></table></div></details>` : ''}</section>`;
};

// ---------- strength: one progress widget per exercise ----------
function exWidget(ex, from) {
  const m = defM(ex), all = exSeries(ex.id, m); if (!all.length) return '';
  const M = EXM[m], c = muscleClr(ex.muscle), pts = all.filter(p => p.x >= dnum(from)), last = all[all.length - 1], sh = mShow(m, last.v);
  const prev = all.slice(0, -1).map(p => p.v), atBest = prev.length > 0 && (M.low ? last.v < Math.min(...prev) : last.v > Math.max(...prev)); // trophy: the latest session beat every earlier one
  const d = pts.length > 1 ? last.v - pts[0].v : null;
  return `<button class="exw" data-a="exDetail" data-id="${ex.id}" style="--c:${c}" aria-label="${esc(ex.name)}: ${M.l} ${sh.n} ${sh.u}">
    <span class="exw-top">${capLbl(ex.muscle, c)}${atBest ? `<span class="exw-pr" title="New best in the latest session" role="img" aria-label="New best in the latest session">${ic('trophy', 'xs fill')}</span>` : ''}</span>
    <span class="exw-n">${esc(ex.name)}</span>
    <span class="exw-v"><b class="num">${sh.n}</b>${sh.u ? `<small>${sh.u}</small>` : ''}</span>
    <span class="exw-d">${d == null ? `<span class="muted xs">${pts.length ? 'First session in range' : 'None in range'}</span>` : deltaPill(d, m)}</span>
    ${spark(pts.length ? pts : all.slice(-6), { color: pts.length ? c : '#6f6f76', w: 160, h: 54 })}
    <span class="exw-f">${M.l} · ${plural(all.length, 'session')}</span>
  </button>`;
}
PV.strength = () => {
  const from = rangeStart(UI.prog.range), use = exUse(), lastD = new Map();
  for (const w of doneWorkouts()) for (const it of w.items) if (!lastD.has(it.exId)) lastD.set(it.exId, w.date);
  const exs = S.exercises.filter(e => use.get(e.id)).sort((a, b) => (lastD.get(b.id) || '').localeCompare(lastD.get(a.id) || '') || use.get(b.id) - use.get(a.id) || a.name.localeCompare(b.name));
  const ws = doneWorkouts().filter(w => w.date >= from);
  const mv = [...muscleVolume(from).entries()].filter(([, r]) => r.sets).sort((a, b) => b[1].sets - a[1].sets);
  const weeks = Math.max(1, Math.round((dnum(today()) - dnum(from) + 1) / 7)), maxS = Math.max(1, ...mv.map(([, r]) => r.sets / weeks));
  if (!exs.length) return '<div class="card empty-state">Finish a workout to see a progress graph for every exercise.</div>';
  return `<div class="tiles t3">${tile('Sessions', ws.length)}${tile('Volume', fmtVol(sum(ws, w => w.sum?.vol || 0)))}${tile('PRs', sum(ws, prCount), CLR.gold)}</div>
    <div class="sec-h"><span class="h2">Every exercise</span><span class="muted sm">Tap for the full graph</span></div>
    <div class="exgrid">${exs.map(e => exWidget(e, from)).join('')}</div>
    <section class="card mt12"><div class="h3">Weekly volume by muscle group</div><div class="muted sm" style="margin:2px 0 12px">Working sets per week on average, ${RANGE_TXT[UI.prog.range]}. Tap a row for the weight moved.</div>
      ${mv.length ? mv.map(([m, r]) => `<button class="mbar" style="width:100%;--c:${muscleClr(m)}" data-a="mvTip" data-v="${esc(m)}: ${rnd(r.sets / weeks, 1)} sets a week, ${r.sets} in total, ${fmtVol(r.vol)} moved"><span class="sm">${mdot(muscleClr(m))}${esc(m)}</span><span class="tr"><i style="width:${r.sets / weeks / maxS * 100}%"></i></span><span class="v">${rnd(r.sets / weeks, 1)}</span></button>`).join('') : '<div class="empty">No sets in this range.</div>'}
    </section>`;
};
A.mvTip = el => toast(esc(el.dataset.v));

// ---------- history ----------
PV.history = () => {
  const from = rangeStart(UI.prog.range), ws = doneWorkouts().filter(w => w.date >= from);
  if (!ws.length) return '<div class="card empty-state">No workouts in this range.</div>';
  const groups = []; for (const w of ws) { const k = w.date.slice(0, 7); if (!groups.length || groups[groups.length - 1].k !== k) groups.push({ k, ws: [] }); groups[groups.length - 1].ws.push(w); }
  return `<div class="tiles">${tile('Workouts', ws.length, CLR.train)}${tile('Total volume', fmtVol(sum(ws, w => w.sum?.vol || 0)))}${tile('Avg duration', fmtMin(sum(ws, w => w.sum?.dur || 0) / ws.length))}${tile('Lifts with PRs', sum(ws, prCount), CLR.gold)}</div>`
    + groups.map(g => `<div class="sec-h" style="margin-top:18px"><span class="cap">${MONTHS[+g.k.slice(5) - 1]} ${g.k.slice(0, 4)}</span><span class="muted sm">${plural(g.ws.length, 'workout')}</span></div><div class="card pad0">${g.ws.map(wRow).join('')}</div>`).join('');
};
