'use strict';
/* Fitness tracker · the goal (pace and goal weight), maintenance calories worked out from your own log,
   and the weekly check-in that suggests a calorie target */

const MINUS = '−';
// −0.35 kg a week; short: −0.35/wk
const fmtPace = (kg, short) => `${kg < 0 ? MINUS : kg > 0 ? '+' : ''}${Math.abs(bwOut(kg)).toFixed(2)}${short ? _t('/wk') : _t` ${bwU()} a week`}`;
const paceLabel = pace => pace < 0 ? _t`To lose ${fmtPace(-pace).slice(1)}` : pace > 0 ? _t`To gain ${fmtPace(pace).slice(1)}` : _t('To keep your weight');
const goalNowKg = () => weightRate(today())?.trendKg ?? avg7() ?? lastWeight()?.kg ?? S.set.manualKg;
function goalShort() {
  const g = S.set.goal; if (!g) return _t('Set a goal');
  const how = g.rate < 0 ? _t`Lose ${fmtPace(-g.rate).slice(1)}` : g.rate > 0 ? _t`Gain ${fmtPace(g.rate).slice(1)}` : _t('Keep weight');
  return g.kg ? _t`${how} to ${fmtBw(g.kg)} ${bwU()}` : how;
}
// "4.8 kg to go. About 12 weeks at your pace of −0.40 kg a week, around 14.03.2027."
function goalLine(p) {
  if (!p) return '';
  if (p.reached) return _t('Goal reached. The check-in now suggests the calories that keep it.');
  if (!p.g.kg || p.left == null) return p.g.kg ? _t('Weigh in to see how far you have to go.') : _t`No goal weight: keep going at ${fmtPace(p.g.rate)}.`;
  const to = _t`${Math.abs(bwOut(p.left)).toFixed(1)} ${bwU()} to go.`;
  if (!p.eta) return _t`${to} Your weight is not moving toward it yet.`;
  const wk = Math.max(1, Math.round(p.eta.weeks));
  return _t`${to} About ${plural(wk, 'week')} at ${p.eta.actual ? _t('your pace of') : _t('the planned')} ${fmtPace(p.eta.v)}, around ${fmtD(p.eta.date)}.`;
}

// ---------- goal sheet: lose, keep or gain, at what pace, and to which weight ----------
function openGoal() {
  const g = S.set.goal, now = goalNowKg(), lb = bwU() === 'lb';
  const dir = g ? (g.rate < 0 ? 'lose' : g.rate > 0 ? 'gain' : 'keep') : 'lose';
  openSheet({ id: 'goal', title: _t('Goal'), live: true, render: goalBody,
    G: { dir, pace: g?.rate ? nstr(Math.abs(bwOut(g.rate)), 2) : (lb ? '1' : '0.5'), kg: g?.kg ? fmtBw(g.kg) : '', now } });
}
A.goalOpen = () => openGoal();
function goalBody(s) {
  const G = s.G, u = bwU();
  return `${seg('goalDir', [['lose', _t('Lose')], ['keep', _t('Keep')], ['gain', _t('Gain')]], G.dir)}
    ${G.dir === 'keep' ? `<p class="muted sm mt12">${_t`The weekly check-in suggests the calories that keep your weight where it is.`}</p>` : `
    <label class="fld mt12"><span>${_t`Pace`}</span>${unitIn('g-pace', G.pace, _t`${u}/wk`, { dec: 1, on: 'goalIn', attrs: 'data-k="pace"', label: _t`Pace in ${u} a week` })}</label>
    <div class="muted sm" id="g-hint">${paceHint(G)}</div>
    <label class="fld mt12"><span>${_t`Goal weight (optional)`}</span>${unitIn('g-kg', G.kg, u, { dec: 1, on: 'goalIn', attrs: 'data-k="kg"', label: _t`Goal weight in ${u}`, ph: fmtBw(G.now) })}</label>
    <div class="muted sm" id="g-eta">${goalHint(G)}</div>`}
    <button class="btn pri block mt16" data-a="goalSave">${_t`Save goal`}</button>
    ${S.set.goal ? `<button class="btn ghost block mt8" data-a="goalDel">${_t`Remove goal`}</button>` : ''}
    <div class="muted xs mt12">${_t`Your weight now: ${fmtBw(G.now)} ${u}, from the trend of your weigh-ins.`}</div>`;
}
const goalKgOf = G => { const v = num(G.kg); return G.kg.trim() && v > 0 ? bwIn(v) : null; };
const goalPaceOf = G => { const v = num(G.pace); return v > 0 ? bwIn(v) * (G.dir === 'lose' ? -1 : 1) : null; };
function paceHint(G) {
  const kg = goalPaceOf(G); if (kg == null) return _t('Type how much a week, for example 0.5.');
  const pct = Math.abs(kg) / G.now * 100, fast = G.dir === 'lose' ? pct > 1 : pct > 0.5;
  const tip = G.dir === 'lose' ? _t('0.5–1 % a week is a common pace. Faster risks losing muscle.') : _t('0.25–0.5 % a week keeps most of the gain as muscle.');
  return `<span class="${fast ? 'red' : ''}">${_t`That is ${pct.toFixed(1)} % of your weight a week.`}</span> ${tip}`;
}
function goalHint(G) {
  const kg = goalKgOf(G), pace = goalPaceOf(G);
  if (kg == null) return G.kg.trim() ? `<span class="red">${_t`Type a weight, for example 78.`}</span>` : _t('Leave it empty to keep going at this pace.');
  const left = kg - G.now;
  if (Math.abs(left) < 0.1) return _t('That is about your weight now. Choose Keep instead.');
  if (G.dir === 'lose' && left > 0) return `<span class="red">${_t`That is above your weight now. Choose Gain, or a lower goal.`}</span>`;
  if (G.dir === 'gain' && left < 0) return `<span class="red">${_t`That is below your weight now. Choose Lose, or a higher goal.`}</span>`;
  if (!pace) return _t`${Math.abs(bwOut(left)).toFixed(1)} ${bwU()} to go.`;
  const wk = Math.max(1, Math.round(left / pace));
  return _t`${Math.abs(bwOut(left)).toFixed(1)} ${bwU()} to go: about ${plural(wk, 'week')} at this pace, around ${fmtD(addDays(today(), wk * 7))}.`;
}
A.goalDir = el => { const s = sheetById('goal'); if (!s) return; s.G.dir = el.dataset.v; refreshSheet('goal'); };
I.goalIn = el => {
  const s = sheetById('goal'); if (!s) return; s.G[el.dataset.k] = el.value;
  const h = $('#g-hint'), e = $('#g-eta'); if (h) h.innerHTML = paceHint(s.G); if (e) e.innerHTML = goalHint(s.G);
};
A.goalSave = () => {
  const s = sheetById('goal'); if (!s) return; const G = s.G, old = S.set.goal;
  let rate = 0, kg = null;
  if (G.dir !== 'keep') {
    rate = goalPaceOf(G);
    if (rate == null || Math.abs(rate) > 2) { shake($('#g-pace')); toast(_t`Type a pace between 0.05 and ${bwU() === 'lb' ? '4.4 lb' : '2 kg'} a week`); return; }
    kg = goalKgOf(G);
    if (G.kg.trim() && !(kg >= 20 && kg <= 400)) { shake($('#g-kg')); toast(_t('Type a goal weight, or leave it empty')); return; }
    if (kg != null && (G.dir === 'lose' ? kg >= G.now - 0.05 : kg <= G.now + 0.05)) { shake($('#g-kg')); toast(G.dir === 'lose' ? _t('The goal weight is not below your weight now') : _t('The goal weight is not above your weight now')); return; }
  }
  // progress counts from the weight when the goal weight was set
  const same = old && old.kg === kg && Math.sign(old.rate) === Math.sign(rate);
  S.set.goal = { rate, kg, startKg: same ? old.startKg : G.now, from: same ? old.from : today() };
  saveSet();
  // a new goal gets a check-in at once, instead of waiting for the next week
  if (S.meta.checkIn) { delete S.meta.checkIn; saveMeta(); }
  closeSheet(s, true); refreshAll(); toast(_t('Goal saved'));
};
A.goalDel = () => {
  const s = sheetById('goal'), old = S.set.goal; if (s) closeSheet(s, true);
  undoable(_t('Goal removed'), () => { S.set.goal = null; saveSet(); }, () => { S.set.goal = old; saveSet(); refreshAll(); });
};

// ---------- using a suggestion: the average day moves to the new number ----------
// Protein and fat stay as set and carbs fill the rest, so the gap between training and rest days stays.
function applyKcal(kcal) {
  const d = today(), cfg = clone(cfgFor(d)), kg = refWeight(d, cfg).kg, delta = kcal - curAvgTarget(d);
  for (const k of cfg.split ? ['train', 'rest'] : ['train']) {
    const b = cfg[k], now = calcTargets(b, kg).kcal;
    if (!['p', 'fat', 'c'].some(m => b[m].mode === 'rem')) b.c = { mode: 'rem', v: null };
    b.kcalMode = 'fixed'; b.kcal = Math.max(1200, Math.round((now + delta) / 10) * 10);
  }
  commitCfg(cfg);
}
A.ciUse = () => {
  const s = suggestKcal(); if (!s.kcal) return;
  const oldH = clone(S.set.targetHistory), oldC = S.meta.checkIn ? clone(S.meta.checkIn) : null;
  undoable(_t`Target set to about ${s.kcal} kcal a day`, () => { applyKcal(s.kcal); S.meta.checkIn = { date: today(), kcal: s.kcal, used: true }; saveMeta(); },
    () => { S.set.targetHistory = oldH; saveSet(); if (oldC) S.meta.checkIn = oldC; else delete S.meta.checkIn; saveMeta(); refreshAll(); });
};
A.ciLater = () => { S.meta.checkIn = { date: today(), used: false }; saveMeta(); render(); };
A.ciGoal = () => { S.meta.checkIn = { date: today(), used: false }; saveMeta(); render(); openGoal(); };

// "From 26 days of food and 24 weigh-ins: you ate 2301 kcal a day, and your weight went down 0.35 kg a week."
function maintWhy(m) {
  const mv = Math.abs(m.kgWk) < 0.05 ? _t('your weight stayed about the same') : m.kgWk < 0 ? _t`your weight went down ${fmtPace(Math.abs(m.kgWk)).slice(1)}` : _t`your weight went up ${fmtPace(Math.abs(m.kgWk)).slice(1)}`;
  return _t`From ${plural(m.days, 'day')} of food and ${plural(m.weighIns, 'weigh-in')} in the last ${m.span >= 28 ? _t('4 weeks') : plural(m.span, 'day')}: you ate ${Math.round(m.intake)} kcal a day, and ${mv}.`;
}

// ---------- weekly check-in on today's page: once a week, when there is enough data ----------
function checkInCard(d) {
  if (d !== today()) return '';
  const last = S.meta.checkIn?.date; if (last && dnum(d) - dnum(last) < 7) return '';
  const s = suggestKcal(d), m = s.m; if (m.need || m.odd) return '';
  const head = `<div class="ci-h"><span class="clbl">${ic('target', 'xs')}${_t`Weekly check-in`}</span><button class="circ sm-c" data-a="ciLater" aria-label="${_t`Close the check-in`}">${ic('x', 'sm')}</button></div>
    <div class="ci-m"><b class="num">${Math.round(m.kcal)}</b><span>${_t`kcal a day keeps your weight steady`}${m.sure ? '' : `<small>${_t`A first estimate: it gets better with more days`}</small>`}</span></div>
    <p class="muted sm ci-p">${maintWhy(m)}</p>`;
  if (!s.p) return `<section class="card ci">${head}<div class="row gap8 mt12"><button class="btn pri grow" data-a="ciGoal">${ic('target', 'sm')}${_t`Set a goal`}</button><button class="btn" data-a="ciLater">${_t`Not now`}</button></div></section>`;
  const fits = Math.abs(s.kcal - s.now) < 50;
  return `<section class="card ci">${head}
    <div class="ci-s">${s.p.reached ? _t('You reached your goal weight. ') : ''}${paceLabel(s.p.pace)}: <b class="num">${s.kcal} kcal</b>${_t` a day.${fits ? _t(' That is your target already.') : _t` Your target is ${s.now} now.`}`}</div>
    ${s.floor ? `<div class="muted xs mt8">${_t`Held at 1200 kcal, the lowest the app suggests. A slower pace may suit you better.`}</div>` : ''}
    ${fits ? '<button class="btn block mt12" data-a="ciLater">OK</button>' : `<div class="row gap8 mt12"><button class="btn pri grow" data-a="ciUse">${_t`Use ${s.kcal} kcal`}</button><button class="btn" data-a="ciLater">${_t`Keep ${s.now}`}</button></div>
    <div class="muted xs mt8">${_t`Protein and fat stay as set; carbs make up the difference. You can undo it.`}</div>`}
  </section>`;
}

// ---------- Trends: maintenance by week, with what you ate ----------
function maintHtml(from) {
  const t = today(), y = addDays(t, -1), m = maintenance(y), s = suggestKcal(t);
  const head = `<div class="sec-h"><span class="h2">${_t`Maintenance`}</span><button class="link muted sm" data-a="goalOpen">${ic('target', 'xs')}${S.set.goal ? _t('Goal') : _t('Set a goal')}</button></div>`;
  if (m.need) return `${head}<section class="card"><p class="muted sm" style="margin:0">${_t`Log your food and weigh in for about 2 weeks, and the app works out how many calories keep your weight steady.`}</p>
    <div class="ci-need num"><span>${Math.min(m.days, 10)}/10 <small>${_t`days of food`}</small></span><span>${Math.min(m.weighIns, 5)}/5 <small>${_t`weigh-ins`}</small></span></div></section>`;
  const W = [];
  for (let w = wkStart(from); w <= y; w = addDays(w, 7)) {
    const end = minD(addDays(w, 6), y), mm = maintenance(end);
    let k = 0, n = 0; for (let d = w; d <= end; d = addDays(d, 1)) if (entriesOn(d).length) { k += dayTotals(d).kcal; n++; }
    W.push({ x: dnum(w), m: mm.need || mm.odd ? null : mm.kcal, eat: n ? k / n : null });
  }
  const by = new Map(W.map(w => [w.x, w])), bars = W.filter(w => w.eat != null), line = W.filter(w => w.m != null);
  mountChart('ch-maint', {
    x0: dnum(wkStart(from)), x1: dnum(wkStart(t)) + 6, bin: 7, zero: true, label: _t('Maintenance calories and what you ate, by week'), empty: _t('Nothing logged in this range'),
    bars: bars.map(w => ({ x: w.x, y: w.eat, color: '#3a3a3a' })), lines: [{ pts: line.map(w => ({ x: w.x, y: w.m })), color: CLR.kcal, end: true }], xs: W.filter(w => w.eat != null || w.m != null).map(w => w.x),
    yFmt: v => String(Math.round(v)), tip: x => { const w = by.get(x); return `${_t`Week of ${fmtD(dfrom(x))}`}${w.m != null ? tipRow(_t('Maintenance'), `${Math.round(w.m)} kcal`, CLR.kcal) : ''}${w.eat != null ? tipRow(_t('Ate'), _t`${Math.round(w.eat)} kcal a day`, '#5a5a5a') : ''}`; }
  });
  const sug = s.kcal ? `<div class="sug"><span class="grow">${paceLabel(s.p.pace)}<b class="num">${s.kcal} kcal</b><small>${_t`a day · your target now ${s.now}`}</small></span>${Math.abs(s.kcal - s.now) >= 50 ? `<button class="btn pri" data-a="ciUse">${_t`Use`}</button>` : `<span class="dpill flat">${ic('check', 'xs')}${_t`Fits`}</span>`}</div>` : '';
  return `${head}<section class="card">
    <div class="ci-m"><b class="num ${m.odd ? 'red' : ''}">${Math.round(m.kcal)}</b><span>${_t`kcal a day keeps your weight steady`}${m.sure ? '' : `<small>${_t`A first estimate: it gets better with more days`}</small>`}</span></div>
    <p class="muted sm ci-p">${maintWhy(m)}</p>
    ${m.odd ? `<div class="refline red">${ic('warn', 'xs')}${_t`This looks off. Check that every day is fully logged and the weigh-ins are right.`}</div>` : ''}
    <div class="legend mt12"><span><i class="ln" style="background:${CLR.kcal}"></i>${_t`Maintenance`}</span><span><i style="background:#3a3a3a"></i>${_t`Ate (daily avg)`}</span></div>
    <div class="chart sm" id="ch-maint"></div>${m.odd ? '' : sug}</section>`;
}

// ---------- the goal under the weight: progress, and when you get there ----------
function goalCard() {
  const p = goalPlan(); if (!p?.g.kg) return '';
  return `<section class="card goal-c"><div class="row between"><span class="h3">${_t`Goal ${fmtBw(p.g.kg)} ${bwU()}`}</span><button class="link muted sm" data-a="goalOpen">${_t`Edit`}</button></div>
    ${p.done != null ? `<div class="gbar" role="img" aria-label="${_t`${Math.round(p.done * 100)} % of the way`}"><i style="width:${(p.done * 100).toFixed(1)}%"></i></div>` : ''}
    <div class="muted sm">${goalLine(p)}</div></section>`;
}
// one line under today's weigh-in
function goalStrip(d) {
  const p = goalPlan(d); if (!p?.g.kg) return '';
  const line = p.reached ? _t('Goal reached') : p.left == null ? _t`Goal ${fmtBw(p.g.kg)} ${bwU()}` : _t`${Math.abs(bwOut(p.left)).toFixed(1)} ${bwU()} to ${fmtBw(p.g.kg)}${p.eta ? _t` · about ${plural(Math.max(1, Math.round(p.eta.weeks)), 'week')}` : ''}`;
  return `<button class="wt-goal" data-a="goalOpen">${p.done != null ? `<span class="gbar"><i style="width:${(p.done * 100).toFixed(1)}%"></i></span>` : ''}<span class="num">${line}</span></button>`;
}
