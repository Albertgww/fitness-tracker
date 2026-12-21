'use strict';
/* Fitness tracker · the training calendar on the Workout tab, and nutrition and bodyweight trends on the Macros tab */

const RANGES = [['4w', '4 wk'], ['3m', '3 mo'], ['1y', '1 yr'], ['all', 'All']];
const RANGE_TXT = { '4w': 'the last 4 weeks', '3m': 'the last 3 months', '1y': 'the last year', all: 'all time' };
const RANGE_SHORT = { '4w': '4 weeks', '3m': '3 months', '1y': '1 year', all: 'all time' };
const rangeSeg = () => `<div class="rseg">${seg('progRange', RANGES.map(([v, l]) => [v, _t(l)]), UI.prog.range, 'sm')}</div>`;
A.progRange = el => { UI.prog.range = el.dataset.v; render(); };

// ---------- training calendar: a month, workout days lit, a check for each week that reached the goal ----------
function weekMark(ws) {
  if (ws > today()) return '<span class="wk"></span>';
  const n = weekCount(ws), g = S.set.weeklyGoal;
  return `<span class="wk" title="${_t`${n} of ${g} workouts`}">${n >= g ? `<span class="chk">${ic('check')}</span>` : `${n}/${g}`}</span>`;
}
function calCard() {
  const t = today(), m = UI.prog.month || t.slice(0, 7), [y, mo] = m.split('-').map(Number), c = CLR.train;
  const first = `${m}-01`, last = `${m}-${pad(new Date(y, mo, 0).getDate())}`;
  const sel = UI.prog.sel && UI.prog.sel.slice(0, 7) === m ? UI.prog.sel : (t.slice(0, 7) === m ? t : null);
  let cells = DOW.map(d => `<span class="dh">${d[0]}</span>`).join('') + `<span class="dh" title="${_t`Weekly goal`}">${ic('target', 'xs')}</span>`, count = 0;
  for (let w = wkStart(first); w <= last; w = addDays(w, 7)) {
    for (let i = 0; i < 7; i++) {
      const d = addDays(w, i);
      if (d < first || d > last) { cells += '<span></span>'; continue; }
      const on = workoutDates().has(d), st = d > t ? 'fut' : on ? 'on' : '';
      count += (workoutDates().get(d) || []).length;
      cells += `<button class="c ${st} ${d === t ? 'today' : ''} ${d === sel ? 'sel' : ''}" data-a="calSel" data-v="${d}" aria-label="${fmtD(d)}${on ? _t(', workout') : ''}">${+d.slice(8)}</button>`;
    }
    cells += weekMark(w);
  }
  return `<section class="card glow calc" style="--g:${c}">
    <div class="row between"><div class="calnum"><b class="num">${count}</b><span>${_t(count === 1 ? 'workout' : 'workouts')} · ${MONTHS[mo - 1].slice(0, 3)} ${y}</span></div>
      <div class="row gap6"><button class="circ" data-a="calNav" data-v="-1" aria-label="${_t`Previous month`}">${ic('chevL', 'sm')}</button><button class="circ" data-a="calNav" data-v="1" aria-label="${_t`Next month`}" ${m >= t.slice(0, 7) ? 'disabled' : ''}>${ic('chevR', 'sm')}</button></div></div>
    <div class="cal" style="--c:${c}">${cells}</div>
    ${sel ? `<div class="selday">${selDay(sel)}</div>` : ''}
  </section>`;
}
function selDay(d) {
  const ws = workoutDates().get(d) || [], lab = `<span class="wd"><small>${DOW[dow(d)].toUpperCase()}</small><b>${+d.slice(8)}</b></span>`;
  return ws.length ? ws.map(wRow).join('') : `<div class="wrow">${lab}<span class="grow"><span class="t">${d === today() ? _t('No workout yet') : _t('Rest day')}</span><span class="s">${fmtD(d)}</span></span>${d > today() ? '' : `<button class="chip sm" data-a="gymDay" data-v="${d}">${ic('check', 'xs')}${_t`Gym day`}</button>`}</div>`;
}
A.calSel = el => { UI.prog.sel = el.dataset.v; render(); };
A.calNav = el => {
  const m = UI.prog.month || today().slice(0, 7), [y, mo] = m.split('-').map(Number), d = new Date(y, mo - 1 + +el.dataset.v, 1);
  UI.prog.month = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; UI.prog.sel = null; render();
};

// ============ Macros tab: trends ============
function macTrends() {
  const from = rangeStart(UI.prog.range);
  return `<header class="top dh"><button class="circ" data-a="macView" data-v="day" aria-label="${_t`Back to the day`}">${ic('chevL')}</button><h1 class="h1 grow">${_t`Trends`}</h1></header>${rangeSeg()}${nutHtml(from)}${maintHtml(from)}${bodyHtml(from)}`;
}
function nutHtml(from) {
  const t = today(), x0 = dnum(from), x1 = dnum(t), days = x1 - x0 + 1, weekly = days > 100;
  const logged = []; for (let d = from; d <= t; d = addDays(d, 1)) if (entriesOn(d).length) logged.push(d);
  const avgOf = k => logged.length ? sum(logged, d => dayTotals(d)[k]) / logged.length : null;
  const avgT = k => logged.length ? sum(logged, d => dayTargets(d)[k]) / logged.length : null;
  const bins = new Map();
  for (let d = from; d <= t; d = addDays(d, 1)) {
    const key = weekly ? dnum(wkStart(d)) : dnum(d), b = bins.get(key) || { x: key, n: 0, kcal: 0, p: 0, c: 0, fat: 0, tk: 0, tp: 0, td: 0 };
    const tg = dayTargets(d); b.tk += tg.kcal; b.tp += tg.p; b.td++;
    if (entriesOn(d).length) { const tt = dayTotals(d); b.n++; b.kcal += tt.kcal; b.p += tt.p; b.c += tt.c; b.fat += tt.fat; }
    bins.set(key, b);
  }
  const B = [...bins.values()], withData = B.filter(b => b.n), bin = weekly ? 7 : 1, bx0 = weekly ? dnum(wkStart(from)) : x0, bx1 = weekly ? dnum(wkStart(t)) + 6 : x1;
  const per = (b, k) => b[k] / b.n, lab = x => weekly ? _t`Week of ${fmtD(dfrom(x))}` : `${DOW[dow(dfrom(x))]} ${fmtD(dfrom(x))}`;
  const by = new Map(B.map(b => [b.x, b])), firstX = withData.length ? withData[0].x : Infinity;
  const barSpec = (k, tk, name, unit, color, flagOver) => ({
    x0: bx0, x1: bx1, bin, zero: true, bars: withData.map(b => ({ x: b.x, y: per(b, k), color: flagOver && per(b, k) > b[tk] / b.td * (1 + S.set.nutTol / 100) ? CLR.bad : color })), ref: B.filter(b => b.x >= firstX).map(b => ({ x: b.x, y: b[tk] / b.td })), xs: withData.map(b => b.x), label: _t`${name} per ${weekly ? _t('week (daily average)') : _t('day')} with target`,
    yFmt: v => String(Math.round(v)), empty: _t('Nothing logged in this range'), tip: x => { const b = by.get(x); return `${lab(x)}${tipRow(name + (weekly ? _t(' (avg)') : ''), `${Math.round(per(b, k))} ${unit}`, color)}${tipRow(_t('Target'), `${Math.round(b[tk] / b.td)} ${unit}`)}`; }
  });
  mountChart('ch-kcal', barSpec('kcal', 'tk', _t('Calories'), 'kcal', CLR.kcal, true));
  mountChart('ch-prot', barSpec('p', 'tp', 'Protein', 'g', CLR.p, false));
  // weekly average macros as energy share
  const W = new Map();
  for (const d of logged) { const k = dnum(wkStart(d)), w = W.get(k) || { x: k, n: 0, p: 0, c: 0, fat: 0 }, tt = dayTotals(d); w.n++; w.p += tt.p; w.c += tt.c; w.fat += tt.fat; W.set(k, w); }
  const WK = [...W.values()].sort((a, b) => a.x - b.x), wby = new Map(WK.map(w => [w.x, w]));
  mountChart('ch-mac', {
    x0: dnum(wkStart(from)), x1: dnum(wkStart(t)) + 6, bin: 7, zero: true, xs: WK.map(w => w.x), label: _t('Average daily calories from protein, carbs and fat per week'), empty: _t('Nothing logged in this range'),
    stacks: WK.map(w => ({ x: w.x, parts: [{ y: w.p / w.n * 4, color: CLR.p }, { y: w.c / w.n * 4, color: CLR.c }, { y: w.fat / w.n * 9, color: CLR.fat }] })),
    yFmt: v => String(Math.round(v)), tip: x => { const w = wby.get(x); return `${_t`Week of ${fmtD(dfrom(x))}`}${tipRow('Protein', `${r0(w.p / w.n)} g`, CLR.p)}${tipRow(_t('Carbs'), `${r0(w.c / w.n)} g`, CLR.c)}${tipRow(_t('Fat'), `${r0(w.fat / w.n)} g`, CLR.fat)}${tipRow(_t('Total'), `${Math.round((w.p * 4 + w.c * 4 + w.fat * 9) / w.n)} kcal`)}`; }
  });
  const ak = avgOf('kcal'), at = avgT('kcal'), ap = avgOf('p'), apt = avgT('p'), st = nutStreaks(), pct = nutPct(from);
  const sub = (v, tg, u) => v == null ? '–' : `${Math.round(v)}<small> / ${Math.round(tg)} ${u}</small>`;
  return `<div class="tiles">${tile(_t('Avg kcal a day'), sub(ak, at, ''), CLR.kcal)}${tile(_t('Avg protein'), sub(ap, apt, 'g'), CLR.p)}${tile(_t('On target'), pct == null ? '–' : `${Math.round(pct * 100)}<small>${_t`% of days`}</small>`)}${tile(_t('Streak'), `${st.cur}<small>${_t` ${_t(st.cur === 1 ? 'day' : 'days')} · best ${st.best}`}</small>`)}</div>
    <section class="card"><div class="card-h"><span class="h3">${_t`Calories${weekly ? _t(' · weekly avg') : ''}`}</span><span class="legend"><span><i style="background:${CLR.bad}"></i>Over</span><span><i class="ln dash"></i>${_t`Target`}</span></span></div><div class="chart sm" id="ch-kcal"></div></section>
    <section class="card"><div class="card-h"><span class="h3">Protein${weekly ? _t(' · weekly avg') : ''}</span><span class="legend"><span><i class="ln dash"></i>${_t`Target`}</span></span></div><div class="chart sm" id="ch-prot"></div></section>
    <section class="card"><div class="card-h"><span class="h3">${_t`Macros by week`}</span><span class="legend"><span><i style="background:${CLR.p}"></i>P</span><span><i style="background:${CLR.c}"></i>${_t`C`}</span><span><i style="background:${CLR.fat}"></i>F</span></span></div><div class="chart sm" id="ch-mac"></div></section>`;
}

// ---------- bodyweight: trend with 7-day average, then the weigh-ins ----------
function bodyHtml(from) {
  const t = today(), all = weightsAsc(), ws = all.filter(w => w.date >= from), u = bwU();
  const a7 = avg7(t), first7 = ws.length ? avg7(ws[0].date) : null, last = all[all.length - 1];
  const ch = a7 != null && first7 != null && ws.length > 1 ? bwOut(a7) - bwOut(first7) : null;
  const pts = ws.map(w => ({ x: dnum(w.date), y: bwOut(w.kg), d: w.date })), avg = ws.map(w => ({ x: dnum(w.date), y: bwOut(avg7(w.date)) }));
  const byX = new Map(pts.map((p, i) => [p.x, { p, a: avg[i] }]));
  mountChart('ch-bw', {
    x0: dnum(from), x1: dnum(t), areas: [{ pts: avg, color: CLR.body, dots: false }], dots: [{ pts, color: '#6f6f76', r: 2.6, ring: false }], xs: pts.map(p => p.x), label: _t('Bodyweight with 7-day average'),
    yFmt: v => String(rnd(v, 1)), empty: _t('Log your weight on the Day view to see the trend.'),
    tip: x => { const o = byX.get(x); return `${DOW[dow(o.p.d)]} ${fmtD(o.p.d)}${tipRow(_t('Weigh-in'), `${o.p.y.toFixed(1)} ${u}`, '#6f6f76')}${tipRow(_t('7-day avg'), `${o.a.y.toFixed(1)} ${u}`, CLR.body)}`; }
  });
  const list = all.slice().reverse(), shown = UI.prog.bwAll ? list : list.slice(0, 5);
  return `<div class="sec-h"><span class="h2">${_t`Weight`}</span>${weightSub(t)}</div>
    <section class="card"><div class="card-h"><span class="legend"><span><i class="dt" style="background:#6f6f76"></i>${_t`Weigh-in`}</span><span><i class="ln" style="background:${CLR.body}"></i>${_t`7-day avg`}</span></span>${ch != null ? `<span class="dpill flat">${ic(ch > 0.05 ? 'up' : ch < -0.05 ? 'down' : 'minus', 'xs')}${Math.abs(ch).toFixed(1)} ${u}</span>` : ''}</div>
      <div class="chart sm" id="ch-bw"></div></section>
    ${goalCard()}
    ${list.length ? `<section class="card pad0">${shown.map(w => `<div class="swipe" data-swipe="wt" data-id="${w.date}"><div class="swipe-del">${ic('trash', 'sm')}${_t`Delete`}</div><div class="swipe-fg ent wl" data-a="editBw" data-id="${w.date}" role="button" tabindex="0"><div class="grow"><div class="t">${DOW[dow(w.date)]} ${fmtD(w.date)}</div></div><div class="k num">${fmtBw(w.kg)} <small>${u}</small></div></div></div>`).join('')}</section>
      ${list.length > 5 ? `<button class="btn block ghost" data-a="bwAll">${UI.prog.bwAll ? _t('Show fewer') : _t`Show all ${list.length}`}</button>` : ''}` : ''}`;
}
A.bwAll = () => { UI.prog.bwAll = !UI.prog.bwAll; render(); };
A.editBw = el => {
  const w = S.weights.find(x => x.date === el.dataset.id); if (!w) return;
  openSheet({
    id: 'bwEd', title: _t`Weigh-in ${fmtD(w.date)}`, render: () => `<div class="unit-in">${numIn('bwe', fmtBw(w.kg), { dec: 1, cls: 'xl', enter: 'bwEdSave', label: _t`Weight in ${bwU()}` })}<span class="u">${bwU()}</span></div>
      <div class="row mt16"><button class="btn danger" data-a="bwEdDel" aria-label="${_t`Delete weigh-in`}">${ic('trash', 'sm')}</button><button class="btn pri grow" data-a="bwEdSave">${_t`Save`}</button></div>`, w
  });
};
A.bwEdSave = el => { const s = sheetById('bwEd'), kg = bwIn(num($('#bwe').value)); if (!(kg >= 20 && kg <= 400)) { shake($('#bwe')); return; } put('weights', { ...s.w, kg }); closeSheet(s, true); render(); toast(_t('Weigh-in updated')); };
A.bwEdDel = () => { const s = sheetById('bwEd'), w = s.w; closeSheet(s, true); undoable(_t`Deleted weigh-in ${fmtD(w.date)}`, () => del('weights', w.date), () => put('weights', w)); };
A.wtDel = host => { const w = S.weights.find(x => x.date === host.dataset.id); if (!w) return; undoable(_t`Deleted weigh-in ${fmtD(w.date)}`, () => del('weights', w.date), () => put('weights', w)); };
