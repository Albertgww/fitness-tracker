'use strict';
/* Fitness tracker · calculations: targets, totals, streaks, consistency, workout stats, PRs */

const KC = { p: 4, c: 4, fat: 9 };
const MN = tl({ p: 'Protein', c: 'Carbs', fat: 'Fat' });

// ---------- indexes ----------
const weightsAsc = memo(() => S.weights.slice().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
const entriesByDate = memo(() => { const m = new Map(); for (const e of S.entries) { if (!m.has(e.date)) m.set(e.date, []); m.get(e.date).push(e); } return m; });
const entriesOn = d => entriesByDate().get(d) || [];
function totals(es) { const t = { kcal: 0, p: 0, c: 0, fat: 0, fib: 0 }; for (const e of es) for (const k in t) t[k] += e[k] || 0; return t; }
const dayTotals = d => totals(entriesOn(d));
const doneWorkouts = memo(() => S.workouts.filter(w => w.end).sort((a, b) => b.start - a.start));
const workoutDates = memo(() => { const m = new Map(); for (const w of doneWorkouts()) { if (!m.has(w.date)) m.set(w.date, []); m.get(w.date).push(w); } return m; });
const weekCounts = memo(() => { const m = new Map(); for (const w of doneWorkouts()) { const k = wkStart(w.date); m.set(k, (m.get(k) || 0) + 1); } return m; });
const weekCount = ws => weekCounts().get(ws) || 0;
const lastEntry = memo(() => S.entries.reduce((b, e) => !b || e.ts > b.ts ? e : b, null));
const firstDate = memo(() => { let f = null; for (const a of [S.entries, S.weights, doneWorkouts()]) for (const r of a) if (!f || r.date < f) f = r.date; return f; });
const exUse = memo(() => { const m = new Map(); for (const w of doneWorkouts()) for (const id of new Set(w.items.map(i => i.exId))) m.set(id, (m.get(id) || 0) + 1); return m; });

// ---------- bodyweight ----------
function weightsUpTo(d) { const a = weightsAsc(); let lo = 0, hi = a.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (a[mid].date <= d) lo = mid + 1; else hi = mid; } return lo; }
function lastWeight(d = today()) { const n = weightsUpTo(d); return n ? weightsAsc()[n - 1] : null; }
function avg7(d = today()) { const a = weightsAsc(), from = addDays(d, -6); let s = 0, c = 0; for (let i = weightsUpTo(d) - 1; i >= 0 && a[i].date >= from; i--) { s += a[i].kg; c++; } return c ? s / c : null; }
function refWeight(d, cfg) {
  if (cfg.ref === 'fixed' && cfg.fixedKg > 0) return { kg: cfg.fixedKg, src: 'fixed' };
  const last = lastWeight(d);
  if (!last) return { kg: S.set.manualKg || 80, src: 'manual' };
  if (cfg.ref === 'latest') return { kg: last.kg, src: 'latest', date: last.date };
  const a = avg7(d);
  if (a == null) return { kg: last.kg, src: 'latest', date: last.date, stale: true };
  return { kg: a, src: 'avg7' };
}
function refText(ref) {
  const w = `${fmtBw(ref.kg)} ${bwU()}`;
  if (ref.src === 'fixed') return _t`Based on your fixed weight, ${w}`;
  if (ref.src === 'manual') return _t`No weigh-in yet. Using the manual weight, ${w}`;
  if (ref.src === 'latest') return ref.stale ? _t`No weigh-in in the last 7 days. Using the latest, ${w} (${fmtD(ref.date)})` : _t`Based on your latest weigh-in, ${w}`;
  return _t`Based on your 7-day average, ${w}`;
}

// ---------- weight trend, maintenance calories and the goal ----------
// A kg of bodyweight lost or gained is mostly fat, with some water and muscle: about 7700 kcal.
const KCAL_PER_KG = 7700;
// the straight line through the weigh-ins between two dates: kg a day, and where the line is on the last date.
// Needs 5 weigh-ins over at least 10 days, the last one at most 10 days before the end.
function wLine(from, to) {
  const a = weightsAsc().slice(weightsUpTo(addDays(from, -1)), weightsUpTo(to)); if (a.length < 5) return null;
  const xs = a.map(w => dnum(w.date)), n = a.length; if (xs[n - 1] - xs[0] < 10 || dnum(to) - xs[n - 1] > 10) return null;
  const mx = sum(xs) / n, my = sum(a, w => w.kg) / n; let sxy = 0, sxx = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (a[i].kg - my); sxx += (xs[i] - mx) ** 2; }
  const k = sxy / sxx; return { perDay: k, at: my + k * (dnum(to) - mx), n };
}
// how fast the weight moves: the line through the last 4 weeks of weigh-ins, in kg a week
const weightRate = memoKey(d => { const l = wLine(addDays(d, -27), d); return l && { kgWk: l.perDay * 7, trendKg: l.at, n: l.n }; });
// What you burn in a day, from what you ate and how your weight moved in the 4 weeks up to `end` (yesterday,
// as today is not over). Days with no food logged, or far under their target (likely not all logged), are left out.
const maintenance = memoKey(end => {
  const f = firstDate(), span = f ? Math.min(28, dnum(end) - dnum(f) + 1) : 0, from = addDays(end, -(Math.max(span, 1) - 1));
  let kc = 0, days = 0;
  for (let d = from; d <= end && span > 0; d = addDays(d, 1)) {
    const es = entriesOn(d); if (!es.length) continue;
    const k = totals(es).kcal, t = dayTargets(d).kcal;
    if (t > 0 && k < t * 0.35) continue;
    kc += k; days++;
  }
  const l = span >= 14 ? wLine(from, end) : null, weighIns = span > 0 ? weightsUpTo(end) - weightsUpTo(addDays(from, -1)) : 0;
  if (days < 10 || !l) return { need: true, days, weighIns, span };
  const intake = kc / days, kcal = intake - l.perDay * KCAL_PER_KG;
  return { kcal, intake, kgWk: l.perDay * 7, days, weighIns: l.n, span, from, end, sure: days >= 21 && l.n >= 12, odd: kcal < 1200 || kcal > 5500 };
});
// the goal: a pace in kg a week (minus to lose, 0 to keep the weight), and maybe a goal weight to stop at
function goalPlan(d = today()) {
  const g = S.set.goal; if (!g) return null;
  const r = weightRate(d), now = r?.trendKg ?? avg7(d) ?? lastWeight(d)?.kg ?? null;
  const reached = !!(g.kg && now != null && g.rate && (g.rate < 0 ? now <= g.kg + 0.1 : now >= g.kg - 0.1));
  const left = g.kg && now != null && !reached ? g.kg - now : null;
  // when: at the pace you are going if it heads to the goal, else at the planned pace
  let eta = null;
  if (left && Math.abs(left) >= 0.1) {
    const act = r && Math.sign(r.kgWk) === Math.sign(left) && Math.abs(r.kgWk) >= 0.05 ? r.kgWk : null, v = act ?? (Math.sign(g.rate) === Math.sign(left) ? g.rate : null);
    if (v) { const wk = left / v; eta = { weeks: wk, date: addDays(d, Math.round(wk * 7)), actual: act != null, v }; }
  }
  const done = g.kg && g.startKg && now != null && g.startKg !== g.kg ? clamp((g.startKg - now) / (g.startKg - g.kg), 0, 1) : null;
  return { g, r, now, left, reached, pace: reached ? 0 : g.rate || 0, eta, done };
}
// today's targets as an average day: training and rest days mixed as they fell in the last 7 days
function curAvgTarget(d = today()) {
  const s = computeSnap(d); if (!s.split) return s.train.kcal;
  let tr = 0; for (let i = 0; i < 7; i++) if (isTrainDay(addDays(d, -i))) tr++;
  return (tr * s.train.kcal + (7 - tr) * s.rest.kcal) / 7;
}
// the calories that move you at the goal's pace, from your own maintenance
function suggestKcal(d = today()) {
  const m = maintenance(addDays(d, -1)), p = goalPlan(d);
  if (m.need || m.odd || !p) return { m, p };
  let kcal = Math.round((m.kcal + p.pace * KCAL_PER_KG / 7) / 10) * 10, floor = false;
  if (kcal < 1200) { kcal = 1200; floor = true; }
  return { m, p, kcal, floor, now: Math.round(curAvgTarget(d)) };
}

// ---------- macro targets ----------
function calcTargets(b, kg) {
  const warn = [], g = {}, ms = ['p', 'fat', 'c'];
  for (const m of ms) { const x = b[m]; if (x.mode === 'perkg') g[m] = (x.v || 0) * kg; else if (x.mode === 'g') g[m] = x.v || 0; }
  const pct = ms.filter(m => b[m].mode === 'pct'), rem = ms.filter(m => b[m].mode === 'rem');
  const kOf = list => sum(list, m => (g[m] || 0) * KC[m]);
  let K;
  if (b.kcalMode === 'fixed') {
    K = b.kcal || 0;
    for (const m of pct) g[m] = K * (b[m].v || 0) / 100 / KC[m];
    const used = kOf(ms.filter(m => g[m] != null));
    if (rem.length) {
      const left = K - used;
      if (left < 0) warn.push(_t`The other macros already add up to ${Math.round(used)} kcal, more than the ${K} kcal target.`);
      for (const m of rem) g[m] = Math.max(0, left / rem.length / KC[m]);
    } else if (Math.abs(used - K) > 25) warn.push(_t`Macros add up to ${Math.round(used)} kcal, ${used > K ? _t('above') : _t('below')} the ${K} kcal target. Set one macro to Remainder to balance it.`);
    if (sum(pct, m => b[m].v || 0) > 100) warn.push(_t('Percentages add up to more than 100%.'));
  } else {
    for (const m of rem) { g[m] = 0; warn.push(_t`${MN[m]} is set to Remainder, which needs a fixed calorie target.`); }
    const base = kOf(ms.filter(m => !pct.includes(m)));
    const ps = sum(pct, m => b[m].v || 0);
    if (ps >= 100) { warn.push(_t('Percentages must add up to less than 100%.')); K = base; for (const m of pct) g[m] = 0; }
    else { K = ps ? base / (1 - ps / 100) : base; for (const m of pct) g[m] = K * (b[m].v || 0) / 100 / KC[m]; }
  }
  return { kcal: Math.round(K), p: Math.round(g.p || 0), c: Math.round(g.c || 0), fat: Math.round(g.fat || 0), g, warn };
}
function cfgFor(d) { let c = S.set.targetHistory[0].cfg; for (const e of S.set.targetHistory) if (e.from <= d) c = e.cfg; return c; }
function isTrainDay(d) { const o = S.days[d]?.train; if (o === true || o === false) return o; return workoutDates().has(d) || !!(S.active && !S.active.editOf && S.active.date === d); }
const strip = t => ({ kcal: t.kcal, p: t.p, c: t.c, fat: t.fat });
function computeSnap(d) { const cfg = cfgFor(d), ref = refWeight(d, cfg), tr = strip(calcTargets(cfg.train, ref.kg)); return { ref, split: !!cfg.split, train: tr, rest: cfg.split ? strip(calcTargets(cfg.rest, ref.kg)) : tr }; }
let snapQ = null;
// Today's targets are recomputed live and saved; a past day uses the targets saved on that day,
// or else the target settings that applied then with the weigh-ins logged up to then.
const dayTargets = memoKey(d => {
  const t = today(); let snap;
  if (d < t && S.days[d]?.snap) snap = S.days[d].snap;
  else {
    snap = computeSnap(d);
    if (d === t && JSON.stringify(S.days[d]?.snap) !== JSON.stringify(snap) && !snapQ) {
      snapQ = setTimeout(() => { snapQ = null; put('days', { ...(S.days[d] || {}), date: d, snap: computeSnap(d) }); }, 0);
    }
  }
  const train = isTrainDay(d);
  return { ...(snap.split && !train ? snap.rest : snap.train), train, split: snap.split, refKg: snap.ref.kg, src: snap.ref.src, ref: snap.ref };
});

// ---------- consistency & streaks ----------
const nutStatus = memoKey(d => {
  const es = entriesOn(d); if (!es.length) return 'none';
  const t = dayTargets(d), tot = totals(es);
  const kOk = t.kcal > 0 && Math.abs(tot.kcal - t.kcal) <= t.kcal * S.set.nutTol / 100;
  const pOk = tot.p >= t.p * S.set.protMin / 100;
  return kOk && pOk ? 'hit' : 'logged';
});
const trainStreaks = memo(() => {
  const t = today(), cw = wkStart(t), goal = S.set.weeklyGoal, keys = [...weekCounts().keys()].sort();
  if (!keys.length) return { cur: 0, best: 0 };
  let best = 0, bestEnd = null, run = 0;
  for (let w = keys[0]; w <= cw; w = addDays(w, 7)) { if (weekCount(w) >= goal) { run++; if (run > best) { best = run; bestEnd = w; } } else run = 0; }
  let cur = 0, w = weekCount(cw) >= goal ? cw : addDays(cw, -7);
  while (weekCount(w) >= goal) { cur++; w = addDays(w, -7); }
  let from = null, to = null;
  if (best) {
    const a = addDays(bestEnd, -7 * (best - 1)), b = addDays(bestEnd, 6);
    const ds = [...workoutDates().keys()].filter(d => d >= a && d <= b).sort();
    from = ds[0]; to = ds[ds.length - 1];
  }
  return { cur, best, from, to };
});
const nutStreaks = memo(() => {
  const t = today(), ds = [...entriesByDate().keys()].sort();
  if (!ds.length) return { cur: 0, best: 0 };
  let best = 0, bestEnd = null, run = 0;
  for (let d = ds[0]; d <= t; d = addDays(d, 1)) { if (nutStatus(d) === 'hit') { run++; if (run > best) { best = run; bestEnd = d; } } else if (d !== t) run = 0; }
  let cur = 0, d = nutStatus(t) === 'hit' ? t : addDays(t, -1);
  while (nutStatus(d) === 'hit') { cur++; d = addDays(d, -1); }
  return { cur, best, from: best ? addDays(bestEnd, -(best - 1)) : null, to: bestEnd };
});
function rangeStart(r) {
  const ws = wkStart(today());
  if (r === '4w') return addDays(ws, -21);
  if (r === '3m') return addDays(ws, -84);
  if (r === '1y') return addDays(ws, -357);
  const f = firstDate(); return f ? minD(wkStart(f), addDays(ws, -21)) : addDays(ws, -21);
}
// share of the weekly goal reached, averaged over full weeks (the current week counts once it is reached)
function trainPct(from) {
  const f = firstDate(); if (!f || !doneWorkouts().length) return null;
  const cw = wkStart(today()), goal = S.set.weeklyGoal; let s = 0, n = 0;
  const first = wkStart(doneWorkouts()[doneWorkouts().length - 1].date);
  for (let w = maxD(wkStart(from), first); w <= cw; w = addDays(w, 7)) { const c = weekCount(w); if (w === cw && c < goal) continue; s += Math.min(1, c / goal); n++; }
  return n ? s / n : null;
}
function nutPct(from) {
  const t = today(), ds = [...entriesByDate().keys()].sort(); if (!ds.length) return null;
  let h = 0, n = 0;
  for (let d = maxD(from, ds[0]); d <= t; d = addDays(d, 1)) { const st = nutStatus(d); if (d === t && st !== 'hit') continue; n++; if (st === 'hit') h++; }
  return n ? h / n : null;
}

// ---------- workouts ----------
const isWork = s => s.done && s.k !== 'w';
const e1rm = (kg, reps) => (!(kg > 0) || !(reps > 0)) ? 0 : reps === 1 ? kg : kg * (1 + reps / 30);
const setVol = (s, ex) => (ex && (ex.type === 'wr' || ex.type === 'bw') && isWork(s) && s.kg > 0 && s.reps > 0) ? s.kg * s.reps : 0;
const kgKey = kg => Math.round((kg || 0) * 100);
function lastItem(exId, before = Infinity) { for (const w of doneWorkouts()) { if (w.start >= before) continue; const it = w.items.find(x => x.exId === exId); if (it) return it; } return null; }
const prevSets = exId => (lastItem(exId, S.active ? S.active.start : Infinity)?.sets || []).filter(s => s.done);
function exBests(exId, before = Infinity) {
  const b = { n: 0, kg: 0, e1: 0, vol: 0, reps: new Map(), maxReps: 0, sec: 0, km: 0 };
  for (const w of doneWorkouts()) {
    if (w.start >= before) continue;
    for (const it of w.items) {
      if (it.exId !== exId) continue;
      let v = 0, any = false;
      for (const s of it.sets) {
        if (!isWork(s)) continue;
        if (s.sec > b.sec) b.sec = s.sec; if (s.km > b.km) b.km = s.km;
        if (!(s.reps > 0)) { if (s.sec > 0 || s.km > 0) any = true; continue; }
        any = true; const kg = s.kg || 0;
        b.kg = Math.max(b.kg, kg); b.e1 = Math.max(b.e1, e1rm(kg, s.reps)); b.maxReps = Math.max(b.maxReps, s.reps); v += kg * s.reps;
        const k = kgKey(kg); b.reps.set(k, Math.max(b.reps.get(k) || 0, s.reps));
      }
      if (any) { b.n++; b.vol = Math.max(b.vol, v); }
    }
  }
  return b;
}
function itemPRs(it, ex, before) {
  if (!ex || (ex.type !== 'wr' && ex.type !== 'bw')) return [];
  const b = exBests(it.exId, before); if (!b.n) return [];
  const ws = it.sets.filter(s => isWork(s) && s.reps > 0 && (ex.type === 'bw' || s.kg > 0)); if (!ws.length) return [];
  const out = [], id = it.exId;
  const mk = Math.max(...ws.map(s => s.kg || 0)); if (mk > 0 && mk > b.kg + 1e-6) out.push({ exId: id, t: 'kg', v: mk });
  if (ex.type === 'wr') {
    const me = Math.max(...ws.map(s => e1rm(s.kg, s.reps))); if (me > b.e1 + 0.05) out.push({ exId: id, t: 'e1', v: me });
    const vol = sum(ws, s => s.kg * s.reps); if (vol > b.vol + 1e-6) out.push({ exId: id, t: 'vol', v: vol });
  }
  const best = new Map();
  for (const s of ws) { const k = kgKey(s.kg); if (b.reps.has(k) && s.reps > b.reps.get(k)) best.set(k, Math.max(best.get(k) || 0, s.reps)); }
  for (const [k, r] of best) out.push({ exId: id, t: 'reps', v: r, kg: k / 100 });
  return out;
}
function livePR(it, s, before) {
  const ex = exMap().get(it.exId);
  if (!ex || (ex.type !== 'wr' && ex.type !== 'bw') || !(s.reps > 0)) return null;
  const b = exBests(it.exId, before); if (!b.n) return null;
  const others = it.sets.filter(x => x !== s && isWork(x) && x.reps > 0);
  const kg = s.kg || 0, out = [];
  if (kg > 0 && kg > Math.max(b.kg, ...others.map(x => x.kg || 0)) + 1e-6) out.push('kg');
  if (ex.type === 'wr' && e1rm(kg, s.reps) > Math.max(b.e1, ...others.map(x => e1rm(x.kg, x.reps))) + 0.05) out.push('e1');
  const k = kgKey(kg);
  if (b.reps.has(k) && s.reps > Math.max(b.reps.get(k), ...others.filter(x => kgKey(x.kg) === k).map(x => x.reps))) out.push('reps');
  return out.length ? out : null;
}
function prText(p) {
  const u = liftU(), n = exName(p.exId);
  if (p.t === 'kg') return _t`${n}: heaviest ${fmtLift(p.v)} ${u}`;
  if (p.t === 'e1') return _t`${n}: best est. 1RM ${fmtLift(p.v)} ${u}`;
  if (p.t === 'vol') return _t`${n}: most volume ${fmtVol(p.v)}`;
  return _t`${n}: ${p.v} reps at ${p.kg ? fmtLift(p.kg) + ' ' + u : _t('bodyweight')}`;
}
// PRs grouped per exercise, so one lift with several records counts once
function prGroups(prs) { const m = new Map(); for (const p of prs || []) { if (!m.has(p.exId)) m.set(p.exId, []); m.get(p.exId).push(p); } return m; }
const prCount = w => prGroups(w.sum?.prs).size;
function prLine(list) {
  const u = liftU();
  return `${exName(list[0].exId)}: ` + list.map(p => p.t === 'kg' ? _t`heaviest ${fmtLift(p.v)} ${u}` : p.t === 'e1' ? `est. 1RM ${fmtLift(p.v)} ${u}` : p.t === 'vol' ? _t`volume ${fmtVol(p.v)}` : _t`${p.v} reps at ${p.kg ? fmtLift(p.kg) + ' ' + u : _t('bodyweight')}`).join(', ');
}
const prList = prs => [...prGroups(prs).values()].map(l => `<div class="prl">${ic('trophy', 'sm')}<span>${esc(prLine(l))}</span></div>`).join('');
function summarize(w) {
  let vol = 0, sets = 0; const prs = [];
  for (const it of w.items) { const ex = exMap().get(it.exId); for (const s of it.sets) if (isWork(s)) { sets++; vol += setVol(s, ex); } prs.push(...itemPRs(it, ex, w.start)); }
  return { dur: Math.max(0, Math.round((w.end - w.start) / 1000)), vol, sets, prs };
}
const wStats = w => w.quick ? _t('Gym day · no sets logged') : `${plural(w.sum?.sets || 0, 'set')} · ${fmtVol(w.sum?.vol || 0)} · ${Math.round((w.sum?.dur || 0) / 60)} min`;
// "All target reps on all working sets last time" -> suggest the next loadable weight
function progHint(it, ex) {
  if (!ex || ex.type !== 'wr') return null;
  const last = lastItem(it.exId, S.active ? S.active.start : Infinity); if (!last) return null;
  // with a rep range, the weight goes up once every working set reached the top of it (double progression)
  const range = !!(last.tHi || (!last.tReps && it.tHi)), target = last.tHi || last.tReps || it.tHi || it.tReps; if (!target) return null;
  const ws = last.sets.filter(s => s.k === 'n'); if (!ws.length || !ws.every(s => s.done && s.reps >= target)) return null;
  const top = Math.max(...ws.map(s => s.kg || 0)); if (!(top > 0)) return null;
  const lb = liftU() === 'lb', lower = ex.region === 'lower', inc = lower ? (lb ? 10 : 5) : (lb ? 5 : 2.5), step = stepLift();
  const disp = Math.round((liftOut(top) + inc) / step) * step;
  const kg = liftIn(disp);
  const cur = it.sets.filter(s => s.k === 'n').map(s => s.kg || 0);
  if (cur.length && Math.min(...cur) >= kg - 0.01) return null;
  return { kg, inc, range };
}
function muscleVolume(from) {
  const m = new Map();
  for (const w of doneWorkouts()) {
    if (w.date < from) continue;
    for (const it of w.items) {
      const ex = exMap().get(it.exId), mu = ex?.muscle || 'Other', r = m.get(mu) || { sets: 0, vol: 0 };
      for (const s of it.sets) if (isWork(s)) { r.sets++; r.vol += setVol(s, ex); }
      m.set(mu, r);
    }
  }
  return m;
}
function exHist(exId) { // newest first; sets of every item of that exercise in a session
  const out = [];
  for (const w of doneWorkouts()) { const its = w.items.filter(i => i.exId === exId); if (its.length) out.push({ w, sets: its.flatMap(i => i.sets.filter(s => s.done)) }); }
  return out;
}
