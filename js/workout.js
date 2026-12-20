'use strict';
/* Fitness tracker · Workout: templates, live session, rest timer, exercise library, history sheets */

VIEWS.workout = () => S.active ? sessionView() : `${demoNote()}${workoutHome()}`;

// ---------- home: everything on one page ----------
function workoutHome() {
  const { tpls, next, restToday } = tplOrder(), t = today();
  const n = weekCount(wkStart(t)), g = S.set.weeklyGoal, tr = trainStreaks(), doneToday = workoutDates().has(t);
  const others = tpls.filter(x => x !== next);
  return `<header class="top"><div class="grow"><h1 class="h1">Workout</h1><div class="wk-sub"><button class="sub num goal-b" data-a="goalOpen" aria-label="${n} of ${g} workouts this week. Change the weekly goal">${n} of ${g} this week ${ic('edit', 'xs')}</button><span class="streak-s">${ic('flame', 'xs fill')}<span class="num">${plural(tr.cur, 'week')}</span> streak</span></div></div></header>
  <section class="card glow hero-w" style="--g:${CLR.train}">
    ${next ? `<div class="next first"><div class="grow"><div class="next-h">${restToday ? 'Hviledag i dag · neste' : 'Neste'}</div><div class="next-n">${esc(next.name)}</div></div><button class="icon-btn" data-a="tplMenu" data-id="${next.id}" aria-label="${esc(next.name)} options">${ic('more')}</button></div>
      <details class="next-ex"><summary>${plural(next.items.length, 'exercise')} · ${plural(sum(next.items, x => x.sets), 'set')}</summary>${tplEx(next)}</details>
      <button class="btn pri block" data-a="startW" data-id="${next.id}">${ic('play', 'sm')}Start ${esc(next.name)}</button>`
    : `<button class="btn pri block" data-a="startW">${ic('play', 'sm')}Start workout</button>`}
    <div class="row gap8 mt8">${next ? `<button class="btn grow" data-a="startW">${ic('plus', 'sm')}Empty</button>` : ''}<button class="btn grow" data-a="gymDay" ${doneToday ? 'disabled' : ''}>${ic('check', 'sm')}${doneToday ? 'Trained today' : 'Gym day'}</button></div>
  </section>
  ${calCard()}
  <div class="sec-h"><span class="h2">${next ? 'Other days' : 'Templates'}</span><button class="chip sm" data-a="newTpl">${ic('plus', 'sm')}New</button></div>
  ${others.length ? `<div class="card pad0">${others.map(tplRow).join('')}</div>` : next ? '' : `<div class="card empty-state">Save a routine like Push, Pull or Legs to start it in one tap.</div>`}
  <div class="list"><button class="li" data-a="restOpen">${ic('timer')}<span class="t">Rest timer<span class="d">${fmtClock(S.set.restDefault)} between sets</span></span>${ic('chevR', 'sm dim')}</button>
    <button class="li" data-a="exLib">${ic('list')}<span class="t">Exercise library</span>${ic('chevR', 'sm dim')}</button></div>`;
}
// the plan's days in order, starting with the day after the last finished plan workout
function tplOrder() {
  const plan = S.templates.filter(t => t.plan).sort((a, b) => a.plan - b.plan);
  const other = S.templates.filter(t => !t.plan).sort((a, b) => (b.lastUsed || 0) - (a.lastUsed || 0) || a.name.localeCompare(b.name));
  if (!plan.length) return { tpls: other, next: null, restToday: false };
  const lastW = doneWorkouts().find(w => plan.some(t => t.id === w.tplId)), lastT = lastW && plan.find(t => t.id === lastW.tplId);
  const k = lastT ? (plan.indexOf(lastT) + 1) % plan.length : 0, rot = plan.slice(k).concat(plan.slice(0, k));
  return { tpls: rot.concat(other), next: rot[0], restToday: !!(lastT?.restAfter && lastW.date === addDays(today(), -1)) };
}
const tplEx = t => `<div class="tpl-ex">${t.items.map(x => `<span>${mdot(muscleClr(exMap().get(x.exId)?.muscle))}${esc(exName(x.exId))}<b class="num">${x.sets}×${repTxt(x.reps, x.hi)}</b></span>`).join('') || '<span class="muted">No exercises</span>'}</div>`;
// one line per template: tap it for its options, or the play button to start it
const tplRow = t => `<div class="tplrow"><button class="tr-main" data-a="tplMenu" data-id="${t.id}"><span class="t">${esc(t.name)}${t.seed ? '<span class="tag">Example</span>' : ''}${t.demo ? '<span class="tag">Sample</span>' : ''}</span><span class="s">${plural(t.items.length, 'exercise')} · ${plural(sum(t.items, x => x.sets), 'set')}</span></button><button class="circ" data-a="startW" data-id="${t.id}" aria-label="Start ${esc(t.name)}">${ic('play', 'sm')}</button></div>`;
const REST_PRESETS = [60, 90, 120, 150, 180, 240];

// ---------- gym day: counts for the week and the streak without logging any sets ----------
function gymDay(d, tpl) {
  if (!d || d > today()) return;
  const ts = d === today() ? Date.now() : dparse(d).getTime() + 12 * 36e5;
  const w = { id: 'w-' + uid(), date: d, start: ts, end: ts, name: tpl ? tpl.name : 'Gym day', tplId: tpl?.id || null, notes: '', items: [], quick: true, sum: { dur: 0, vol: 0, sets: 0, prs: [] } };
  undoable(`Gym day saved${d === today() ? '' : ' · ' + dayLabel(d)}`, () => put('workouts', w), () => del('workouts', w.id));
}
A.gymDay = el => gymDay(el?.dataset?.v || today());

// ---------- rest timer ----------
const Timer = {
  left() { return S.timer ? (S.timer.end - Date.now()) / 1000 : 0; },
  // setAt: the done-time of the set that started this rest, so the countdown can sit under that set
  start(sec, label = '', setAt = null) { unlockAudio(); S.timer = { end: Date.now() + sec * 1000, dur: sec, label, done: false, setAt }; putKV('timer', S.timer); this.changed(); },
  add(d) {
    if (!S.timer) return;
    if (S.timer.done) return this.start(Math.max(15, d), S.timer.label, S.timer.setAt);
    if (this.left() + d <= 0) return this.stop();
    S.timer.end += d * 1000; S.timer.dur = Math.max(1, S.timer.dur + d); putKV('timer', S.timer); this.changed();
  },
  stop() { S.timer = null; putKV('timer', null); this.changed(); },
  changed() {
    renderPill(); refreshSheet('rest');
    if (UI.tab !== 'workout') return;
    const ae = document.activeElement;
    if (S.active && ae && ae.tagName === 'INPUT' && $('#main').contains(ae)) patchRest(); // don't rebuild the page under the keyboard
    else render();
  },
  tick() {
    const t = S.timer; if (!t) return;
    if (!t.done && this.left() <= 0) { t.done = true; t.doneAt = Date.now(); putKV('timer', t); alarm(); this.changed(); }
    else if (t.done && Date.now() - (t.doneAt || 0) > 30000) this.stop();
  }
};
let AC = null;
function unlockAudio() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch { AC = null; } }
function beep() {
  if (!AC) return;
  try {
    const t0 = AC.currentTime;
    [0, 0.28, 0.56].forEach((dt, i) => {
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = 'sine'; o.frequency.value = i === 2 ? 1175 : 880;
      g.gain.setValueAtTime(0.0001, t0 + dt); g.gain.exponentialRampToValueAtTime(0.4, t0 + dt + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.2);
      o.connect(g).connect(AC.destination); o.start(t0 + dt); o.stop(t0 + dt + 0.22);
    });
  } catch { /* audio unavailable */ }
}
function alarm() { if (S.set.restVibrate) try { navigator.vibrate?.([220, 120, 220, 120, 340]); } catch { /* ignore */ } if (S.set.restSound) beep(); }
function renderPill() {
  const p = $('#pill'), t = S.timer;
  // during a workout the countdown lives in the set list and the header, so the floating pill is only for other screens
  if (!t || (UI.tab === 'workout' && S.active)) { p.innerHTML = ''; document.body.classList.remove('pill-on'); return; }
  document.body.classList.add('pill-on');
  const left = Math.max(0, Timer.left());
  p.innerHTML = `<div class="restpill ${t.done ? 'done' : ''}">${frameSvg('rp-frame', t.done ? 'lime' : 'orange')}<button class="rp-main" data-a="restOpen" aria-label="Open rest timer"><span class="rp-l">${t.done ? 'Rest over' : 'Rest'}</span><span class="rp-t num" id="rp-t">${t.done ? 'Go' : fmtClock(left)}</span></button>${t.done ? '' : `<button class="rp-b" data-a="restAdd" data-v="-15" aria-label="15 seconds less">−15</button><button class="rp-b" data-a="restAdd" data-v="15" aria-label="15 seconds more">+15</button>`}<button class="rp-b" data-a="restStop" aria-label="Stop rest timer">${ic('x', 'sm')}</button></div>`;
  fitFrame($('#rp-frame'), t.done ? 1 : left / t.dur);
}
function tickTimerUI() {
  const t = S.timer; if (!t || t.done) return;
  const left = Math.max(0, Timer.left()), f = left / t.dur, s = fmtClock(left);
  for (const id of ['#rp-t', '#rr-t', '#sh-rest-t']) { const a = $(id); if (a && a.textContent !== s) a.textContent = s; }
  setFrame($('#rp-frame'), f); setFrame($('#rr-frame'), f);
  paintGauge($('#rs-g'), f);
  const b = $('#rs-t'); if (b && b.dataset.v !== s) { b.dataset.v = s; b.innerHTML = bigNum(s, { h: 40 }); }
}
function openRest() {
  openSheet({
    id: 'rest', title: 'Rest timer', render: () => {
      const t = S.timer, run = t && !t.done, left = run ? Math.max(0, Timer.left()) : 0, dur = t ? t.dur : S.set.restDefault;
      const s = t?.done ? '0:00' : fmtClock(run ? left : dur), col = t?.done ? [CLR.train, CLR.train] : [CLR.restA, CLR.rest];
      const inner = `<span class="clbl" style="color:${col[1]}">${run ? 'Resting' : t?.done ? 'Rest over' : 'Ready'}</span><span class="g-num" id="rs-t" data-v="${s}">${bigNum(s, { h: 40 })}</span><span class="g-sub">${run ? `of ${fmtClock(dur)}${t.label ? ' · ' + esc(t.label) : ''}` : t?.done ? 'Time for the next set' : `Default ${fmtClock(S.set.restDefault)}`}</span>`;
      return `<div class="rest-big glow" style="--g:${col[1]}">${gauge(run ? left / dur : 1, { size: 250, n: 60, major: 5, colors: col, id: 'rs-g', inner })}</div>
        ${run ? `<div class="row center gap8"><button class="btn" data-a="restAdd" data-v="-15">−15 s</button><button class="btn" data-a="restAdd" data-v="15">+15 s</button><button class="btn" data-a="restStop">Skip</button></div>` : ''}
        <div class="lbl mt16">${run ? 'Restart with' : 'Start a countdown'}</div>
        <div class="chips">${REST_PRESETS.map(x => `<button class="chip ${x === dur ? 'on' : ''}" data-a="restGo" data-v="${x}">${fmtClock(x)}</button>`).join('')}</div>
        <div class="row"><div class="grow">${unitIn('rest-cust', '', 'sec', { enter: 'restGoCustom', ph: 'Custom length', label: 'Custom rest in seconds' })}</div><button class="btn pri" data-a="restGoCustom">Start</button></div>
        <label class="fld mt12"><span>Default rest between sets</span>${unitIn('rest-def', S.set.restDefault, 'sec', { on: 'setNum', attrs: 'data-k="restDefault" data-min="5" data-max="3600"', label: 'Default rest in seconds' })}</label>
        <div class="muted sm mt8">No notifications: the timer beeps or vibrates only while the app is open.</div>`;
    }
  });
}
A.restOpen = () => openRest();
// the weekly goal sets what counts toward the training streak
A.goalOpen = () => openSheet({ id: 'goal', live: true, title: 'Weekly goal', render: () => `<div class="li-in" style="border:0;margin:0"><span class="grow">Workouts a week<span class="d">A week that reaches it keeps your streak going</span></span><div class="stepper"><button class="circ" data-a="goalAdj" data-v="-1" aria-label="Fewer" ${S.set.weeklyGoal <= 1 ? 'disabled' : ''}>${ic('minus', 'sm')}</button><b class="num">${S.set.weeklyGoal}</b><button class="circ" data-a="goalAdj" data-v="1" aria-label="More" ${S.set.weeklyGoal >= 7 ? 'disabled' : ''}>${ic('plus', 'sm')}</button></div></div>` });
A.restGo = el => Timer.start(+el.dataset.v);
A.restGoCustom = () => { const v = Math.round(num($('#rest-cust')?.value)); if (!(v >= 5 && v <= 3600)) { shake($('#rest-cust')); toast('Enter 5 to 3600 seconds'); return; } Timer.start(v); };
A.restAdd = el => Timer.add(+el.dataset.v);
A.restStop = () => Timer.stop();

// ---------- live session ----------
// h: short column name (aria, sheets); l: label above the stepper in the open set
const FIELDS = {
  wr: { cols: [{ k: 'kg', h: () => liftU(), l: () => `Weight · ${liftU()}` }, { k: 'reps', h: () => 'Reps', l: () => 'Reps' }], rpe: 1 },
  bw: { cols: [{ k: 'kg', h: () => '+' + liftU(), l: () => `Added weight · ${liftU()}` }, { k: 'reps', h: () => 'Reps', l: () => 'Reps' }], rpe: 1 },
  time: { cols: [{ k: 'sec', h: () => 'Sec', l: () => 'Seconds' }] },
  dist: { cols: [{ k: 'km', h: () => 'km', l: () => 'Distance · km' }, { k: 'min', h: () => 'Min', l: () => 'Minutes' }] }
};
const DEC = { kg: 1, km: 1, min: 1, rpe: 1 };
const STEP = { reps: 1, sec: 5, km: 0.1, min: 1 };
const stepNum = k => k === 'kg' ? nstr(stepLift(), 2) : nstr(STEP[k], 1);
const KIND = { n: 'Working set', w: 'Warm-up', d: 'Drop set' };
const fv = (s, k) => { const v = s?.[k]; if (v == null || v === '') return ''; return k === 'kg' ? fmtLift(v) : nstr(v, 2); };
function fset(s, k, str) { const v = num(str); s[k] = Number.isFinite(v) && v >= 0 ? (k === 'kg' ? liftIn(v) : (k === 'reps' || k === 'sec') ? Math.round(v) : v) : null; }
function prevTxt(s, type) {
  if (!s) return '–';
  if (type === 'time') return s.sec ? fmtClock(s.sec) : '–';
  if (type === 'dist') return `${nstr(s.km || 0, 2)} km${s.min ? ' · ' + nstr(s.min, 1) + ' min' : ''}`;
  const kg = s.kg > 0 ? fmtLift(s.kg) : '';
  if (type === 'bw') return kg ? `+${kg} × ${s.reps ?? '–'}` : `${s.reps ?? '–'} reps`;
  return `${kg || '0'} × ${s.reps ?? '–'}`;
}
// one set as words with units: "100 kg × 5", "+10 kg × 8", "8 reps", "1:20", "5.2 km · 31 min"; '' when empty
function setTxt(s, type) {
  const has = k => s && s[k] != null && s[k] !== '';
  if (type === 'time') return has('sec') ? fmtClock(s.sec) : '';
  if (type === 'dist') return has('km') ? `${nstr(s.km, 2)} km${has('min') ? ` · ${nstr(s.min, 1)} min` : ''}` : '';
  const kg = has('kg') && s.kg > 0 ? `${fmtLift(s.kg)} ${liftU()}` : '';
  if (type === 'bw') return has('reps') ? (kg ? `+${kg} × ${s.reps}` : `${s.reps} reps`) : kg ? `+${kg}` : '';
  return has('reps') ? `${kg || '– ' + liftU()} × ${s.reps}` : kg;
}
let saveAT = null;
function saveActive(now) { VER++; clearTimeout(saveAT); if (now) putKV('active', S.active); else saveAT = setTimeout(() => S.active && putKV('active', S.active), 300); }
function makeItem(exId, tSets, tReps, tHi, cue) {
  const ex = exMap().get(exId), prev = prevSets(exId);
  const base = s => ({ k: s?.k || 'n', kg: s?.kg ?? null, reps: s?.reps ?? (tReps || null), rpe: null, sec: s?.sec ?? null, km: s?.km ?? null, min: s?.min ?? null, done: false, pr: null });
  let sets = prev.map(base);
  if (!sets.length) sets = Array.from({ length: tSets || 3 }, () => base(null));
  else if (tSets) { let n = sets.filter(s => s.k === 'n').length; while (n < tSets) { const last = sets.filter(s => s.k === 'n').pop() || base(null); sets.push({ ...last, k: 'n', done: false, pr: null }); n++; } }
  return { exId, name: ex?.name || 'Exercise', rest: ex?.rest || S.set.restDefault, tSets: tSets || null, tReps: tReps || null, ...(tHi > tReps ? { tHi } : {}), ...(cue ? { cue } : {}), notes: '', sets, act: null };
}
function startWorkout(items, name, tplId) {
  if (S.active) { UI.tab = 'workout'; render(); toast('Finish or discard the current workout first'); return; }
  S.active = { id: 'w-' + uid(), date: today(), start: Date.now(), end: null, name, tplId: tplId || null, notes: '', items };
  saveActive(true); UI.tab = 'workout'; render(); window.scrollTo(0, 0); wake(true);
}
A.startW = el => {
  const t = S.templates.find(x => x.id === el?.dataset?.id);
  if (!t) return startWorkout([], `${DOWL[dow(today())]} workout`);
  put('templates', { ...t, lastUsed: Date.now() });
  startWorkout(t.items.filter(x => exMap().has(x.exId)).map(x => makeItem(x.exId, x.sets, x.reps, x.hi, x.cue)), t.name, t.id);
};
const actIdx = it => (it.act != null && it.act < it.sets.length) ? it.act : it.sets.findIndex(s => !s.done);
// the exercise you are on: the one you last touched while it still has an open set, else the first with sets left
function curIdx(w) {
  const ok = it => it && !it.skip && (actIdx(it) >= 0 || !it.sets.length);
  if (w.cur != null && ok(w.items[w.cur])) return w.cur;
  return w.items.findIndex(it => !it.skip && it.sets.some(s => !s.done));
}
const restChip = () => { const t = S.timer; return t ? `<button class="sh-rest ${t.done ? 'done' : ''}" id="sh-rest" data-a="restJump" aria-label="Rest timer">${ic('timer', 'xs')}<span id="sh-rest-t" class="num">${t.done ? 'Go' : fmtClock(Math.max(0, Timer.left()))}</span></button>` : ''; };
// sets that still count: a skipped exercise keeps only what was already logged
const liveSets = it => it.skip ? it.sets.filter(s => s.done) : it.sets;
function sessionView() {
  const w = S.active, all = sum(w.items, it => liveSets(it).length), done = sum(w.items, it => it.sets.filter(s => s.done).length), cur = curIdx(w);
  UI.after.push(fitRest);
  return `<div class="sess-top"><div class="grow"><input id="w-name" class="sess-name" value="${esc(w.name)}" data-on="wName" aria-label="Workout name" autocomplete="off" enterkeyhint="done">
      <div class="sess-meta num">${w.editOf ? `Editing ${fmtD(w.date)}` : `<i class="live-dot"></i><span data-elapsed>${fmtClock((Date.now() - w.start) / 1000)}</span>`}<span class="muted"> · ${done}/${all} sets</span>${restChip()}</div></div>
    <button class="btn pri" data-a="finishW">${w.editOf ? 'Save' : 'Finish'}</button>
    <div class="sess-prog" aria-hidden="true"><i style="width:${all ? (done / all * 100).toFixed(1) : 0}%"></i></div></div>
  ${w.items.map((it, i) => itemCard(it, i, i === cur)).join('')}
  ${w.items.length ? '' : `<div class="card empty-state">Add your first exercise.</div>`}
  <button class="btn block lg" data-a="addExW">${ic('plus')}Add exercise</button>
  ${w.notes || w.showNotes ? `<label class="fld mt16"><span>Workout notes</span><textarea id="w-notes" class="in" data-on="wNotes" rows="2" placeholder="How did it feel?">${esc(w.notes || '')}</textarea></label>` : ''}
  <div class="row center gap8 mt8">${w.notes || w.showNotes ? '' : `<button class="btn ghost" data-a="wNote">${ic('note', 'sm')}Note</button>`}<button class="btn ghost" data-a="discardW">${ic('trash', 'sm')}${w.editOf ? 'Discard changes' : 'Discard'}</button></div>`;
}
// a set you are not on: one line, tap it to open it, tap the circle to log it as shown
function setRow(i, j, s, lab, ex) {
  const txt = setTxt(s, ex.type), kind = s.k === 'w' ? '<small>Warm-up</small>' : s.k === 'd' ? '<small>Drop</small>' : '';
  return `<div class="srow2 ${s.done ? 'done' : ''}">
    <button class="sr-main" data-a="setAct" data-it="${i}" data-s="${j}" aria-label="Set ${lab}${txt ? ', ' + txt : ''}. Tap to change">
      <span class="sr-n k-${s.k}">${lab}</span><span class="sr-v num">${kind}${txt || '<span class="dim">Tap to fill in</span>'}</span>${s.pr ? `<span class="sr-pr">${ic('trophy', 'xs fill')}PR</span>` : ''}</button>
    <button class="ok" data-a="setDone" data-it="${i}" data-s="${j}" aria-pressed="${!!s.done}" aria-label="${s.done ? `Undo set ${lab}` : `Log set ${lab}`}">${ic('check')}</button></div>`;
}
const stepper = (c, s, ps, i, j) => `<div class="stp2"><span class="stp2-l">${c.l()}<small>± ${stepNum(c.k)}</small></span>
  <div class="stp2-r"><button class="stp2-b" data-a="step" data-k="${c.k}" data-d="-1" aria-label="Less ${c.h()}">${ic('minus')}</button>
    <input id="f-${c.k}-${i}-${j}" class="in" type="text" inputmode="${DEC[c.k] ? 'decimal' : 'numeric'}" ${DEC[c.k] ? '' : 'pattern="[0-9]*"'} autocomplete="off" enterkeyhint="done" value="${fv(s, c.k)}" placeholder="${fv(ps, c.k) || '0'}" data-on="setF" data-k="${c.k}" data-it="${i}" data-s="${j}" aria-label="${c.l()}">
    <button class="stp2-b" data-a="step" data-k="${c.k}" data-d="1" aria-label="More ${c.h()}">${ic('plus')}</button></div></div>`;
// the set you are on: big steppers inside the set, last time's numbers, and one clear Done button
function activeSet(it, i, j, s, lab, title, ex, ps) {
  const F = FIELDS[ex.type] || FIELDS.wr, rpe = S.set.showRpe && F.rpe, last = setTxt(ps, ex.type), rest = fmtClock(it.rest || S.set.restDefault);
  return `<div class="sset ${s.done ? 'done' : ''}" data-it="${i}" data-s="${j}">
    <div class="ss-h"><button class="ss-k" data-a="setKind" data-it="${i}" data-s="${j}" aria-label="${title}, ${KIND[s.k]}. Tap to change the set type"><span class="sr-n k-${s.k}">${lab}</span><span><b>${title}</b><small>${s.k === 'n' ? KIND.n : 'Set type'}${ic('chevD', 'xs')}</small></span></button>
      ${last ? `<button class="ss-last" data-a="usePrev" data-it="${i}" data-s="${j}" aria-label="Last time ${last}. Tap to copy"><small>Last time</small><b class="num">${last}</b></button>` : '<span class="ss-last"><small>Last time</small><b>First time</b></span>'}</div>
    <div class="ss-f ${F.cols.length === 1 ? 'one' : ''}">${F.cols.map(c => stepper(c, s, ps, i, j)).join('')}</div>
    ${rpe ? `<label class="ss-rpe"><span>RPE <small>how hard, 1–10</small></span><input id="f-rpe-${i}-${j}" class="in" type="text" inputmode="decimal" autocomplete="off" value="${s.rpe ?? ''}" placeholder="–" data-on="setF" data-k="rpe" data-it="${i}" data-s="${j}" aria-label="RPE"></label>` : ''}
    <button class="btn block ss-go ${s.done ? '' : 'go'}" data-a="setDone" data-it="${i}" data-s="${j}" aria-pressed="${!!s.done}">${s.done ? `${ic('check', 'sm')}Logged · tap to undo` : `${ic('check')}Done${S.active.editOf ? '' : `<small>then ${rest} rest</small>`}`}</button>
  </div>`;
}
// the rest countdown sits right under the set that started it
function restRow() {
  const t = S.timer; if (!t) return '';
  return t.done ? `<div class="rrow done" id="rrow">${frameSvg('rr-frame', 'lime', 6)}<span class="rr-i">${ic('check', 'sm')}</span><span class="rr-l grow"><small>Rest over</small><b>Next set</b></span><button class="rr-b" data-a="restStop" aria-label="Hide">${ic('x', 'sm')}</button></div>`
    : `<div class="rrow" id="rrow" role="timer" aria-label="Rest countdown">${frameSvg('rr-frame', 'orange', 6)}<span class="rr-i">${ic('timer', 'sm')}</span><span class="rr-l grow"><small>Rest</small><b id="rr-t" class="num">${fmtClock(Math.max(0, Timer.left()))}</b></span><button class="rr-b" data-a="restAdd" data-v="-15" aria-label="15 seconds less">−15s</button><button class="rr-b" data-a="restAdd" data-v="15" aria-label="15 seconds more">+15s</button><button class="rr-b" data-a="restStop">Skip</button></div>`;
}
function fitRest() { const t = S.timer; if (t) fitFrame($('#rr-frame'), t.done ? 1 : Math.max(0, Timer.left()) / t.dur); }
function patchRest() { // timer changed while you type: update the rest parts in place instead of rebuilding the page
  const r = $('#rrow'), h = $('#sh-rest'), m = $('.sess-meta');
  if (r) { if (S.timer) r.outerHTML = restRow(); else r.remove(); }
  if (h) { if (S.timer) h.outerHTML = restChip(); else h.remove(); } else if (S.timer && m) m.insertAdjacentHTML('beforeend', restChip());
  fitRest();
}
// only the exercise you are on is open; the others are one line each, tap one to open it
function itemCard(it, i, isCur) {
  const ex = exMap().get(it.exId) || { name: it.name, type: 'wr', muscle: '' }, c = muscleClr(ex.muscle);
  const nDone = it.sets.filter(s => s.done).length, allDone = it.sets.length > 0 && nDone === it.sets.length;
  const goal = it.tSets ? `${it.tSets} × ${repTxt(it.tReps, it.tHi) || '–'}` : plural(it.sets.length, 'set');
  const restHere = S.timer?.setAt && it.sets.some(s => s.done && s.at === S.timer.setAt) ? restRow() : '';
  if (it.skip) return `<section class="card ex mini skip" id="it-${i}" style="--c:${c}"><div class="ex-mini"><span class="grow"><span class="t">${esc(ex.name)}</span><span class="s">Skipped${nDone ? ` · ${plural(nDone, 'set')} logged` : ''}</span></span><button class="chip sm" data-a="unskipEx" data-it="${i}">Undo skip</button></div>${restHere}</section>`;
  if (!isCur) {
    const sub = allDone ? it.sets.map(s => prevTxt(s, ex.type)).join(' · ') : nDone ? `${nDone} of ${plural(it.sets.length, 'set')} done` : goal;
    return `<section class="card ex mini ${allDone ? 'fin' : ''}" id="it-${i}" style="--c:${c}"><button class="ex-mini" data-a="exOpen" data-it="${i}" aria-label="${esc(ex.name)}, ${esc(sub)}. Tap to open">${mdot(c)}<span class="grow"><span class="t">${esc(ex.name)}</span><span class="s num">${esc(sub)}</span></span>${allDone ? `<span class="ex-done">${ic('check', 'xs')}Done</span>` : ic('chevD', 'sm dim')}</button>${restHere}</section>`;
  }
  const prev = prevSets(it.exId), hint = progHint(it, ex), act = actIdx(it), nN = it.sets.filter(s => s.k === 'n').length;
  let rows = '', wn = 0;
  it.sets.forEach((s, j) => {
    const lab = s.k === 'w' ? 'W' : s.k === 'd' ? 'D' : String(++wn), title = s.k === 'w' ? 'Warm-up' : s.k === 'd' ? 'Drop set' : `Set ${wn} of ${nN}`;
    rows += j === act ? activeSet(it, i, j, s, lab, title, ex, prev[j]) : setRow(i, j, s, lab, ex);
    if (s.done && S.timer?.setAt && s.at === S.timer.setAt) rows += restRow();
  });
  return `<section class="card ex cur ${allDone ? 'fin' : ''}" id="it-${i}" style="--c:${c}">
    <div class="ex-h"><button class="ex-n" data-a="exDetail" data-id="${it.exId}"><span class="ex-m">${mdot(c)}${esc(ex.muscle || 'Exercise')}${it.tSets ? ` · ${goal}` : ''}</span><span class="t">${esc(ex.name)}</span>${it.cue ? `<span class="ex-cue">${esc(it.cue)}</span>` : ''}</button>
      <button class="chip sm" data-a="itRest" data-it="${i}" aria-label="Rest between sets ${fmtClock(it.rest)}. Tap to change">${ic('timer', 'xs')}${fmtClock(it.rest)}</button>
      <button class="icon-btn" data-a="itMenu" data-it="${i}" aria-label="${esc(ex.name)} options">${ic('more')}</button></div>
    ${hint && !allDone ? `<div class="hint">${ic('up', 'xs')}<span class="grow">${hint.range ? 'Top of the range last time' : 'Every rep last time'}. Try <b>${fmtLift(hint.kg)} ${liftU()}</b></span><button class="chip sm on" data-a="applyHint" data-it="${i}">Use</button></div>` : ''}
    <div class="sets">${rows}</div>
    <div class="ex-f"><button class="link" data-a="addSet" data-it="${i}">${ic('plus', 'xs')}Set</button>${it.sets.length ? `<button class="link" data-a="delSet" data-it="${i}">${ic('minus', 'xs')}Set</button>` : ''}<span class="grow"></span>${allDone ? '' : `<button class="link skip-l" data-a="skipEx" data-it="${i}">Skip exercise${ic('chevR', 'xs')}</button>`}</div>
    ${it.notes || it.showNote ? `<textarea id="nt-${i}" class="in sm" rows="2" data-on="itNotes" data-it="${i}" placeholder="Note for ${esc(ex.name)}">${esc(it.notes || '')}</textarea>` : ''}
  </section>`;
}
const itemAt = el => S.active?.items[+el.dataset.it];
A.exOpen = el => {
  const w = S.active, i = +el.dataset.it, it = w?.items[i]; if (!it) return;
  let j = it.sets.findIndex(s => !s.done); if (j < 0) j = it.sets.length - 1;
  it.act = j; w.cur = i; saveActive(); render();
  $(`#it-${i}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
};
// skip: the exercise closes and the next one opens; sets already logged are kept, the rest are not saved
A.skipEx = el => {
  const w = S.active, i = +el.dataset.it, it = w?.items[i]; if (!it || it.skip) return;
  const cur = w.cur;
  undoable(`Skipped ${esc(exName(it.exId))}`, () => { it.skip = true; if (w.cur === i) w.cur = null; saveActive(true); }, () => { if (S.active === w) { it.skip = false; w.cur = cur; saveActive(true); } });
  setTimeout(() => $('.ex.cur')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 30);
};
A.unskipEx = el => {
  const w = S.active, i = +el.dataset.it, it = w?.items[i]; if (!it) return;
  it.skip = false; it.act = null; w.cur = i; saveActive(true); render();
  $(`#it-${i}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
};
A.wNote = () => { S.active.showNotes = true; render(); $('#w-notes')?.focus(); };
const showOpenSet = () => { const a = $('.sset'); if (!a) return; const r = a.getBoundingClientRect(); if (r.top < 110 || r.bottom > innerHeight - 80) a.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
I.wName = el => { S.active.name = el.value; saveActive(); };
I.wNotes = el => { S.active.notes = el.value; saveActive(); };
I.itNotes = el => { const it = itemAt(el); if (it) { it.notes = el.value; saveActive(); } };
I.setF = el => { const it = itemAt(el), s = it?.sets[+el.dataset.s]; if (!s) return; fset(s, el.dataset.k, el.value); saveActive(); };
A.setAct = el => { const w = S.active, i = +el.dataset.it, it = w?.items[i]; if (!it) return; it.act = +el.dataset.s; w.cur = i; saveActive(); render(); showOpenSet(); };
A.restJump = () => { const r = $('#rrow'); if (r) r.scrollIntoView({ block: 'center', behavior: 'smooth' }); else openRest(); };
A.setDone = el => {
  const i = +el.dataset.it, j = +el.dataset.s, w = S.active, it = w?.items[i], s = it?.sets[j]; if (!s) return;
  const ex = exMap().get(it.exId) || { type: 'wr', name: it.name }, cols = (FIELDS[ex.type] || FIELDS.wr).cols;
  if (!s.done) {
    const ps = prevSets(it.exId)[j];
    for (const c of cols) if (s[c.k] == null && ps && ps[c.k] != null) s[c.k] = ps[c.k];
    const need = ex.type === 'time' ? 'sec' : ex.type === 'dist' ? 'km' : 'reps';
    if (!(s[need] > 0)) { // open this set so the missing number can be filled in
      it.act = j; w.cur = i; saveActive(); render(); showOpenSet(); shake($('.sset'));
      toast(`Enter ${need === 'reps' ? 'reps' : need === 'sec' ? 'seconds' : 'distance'} first`); return;
    }
    s.done = true; s.at = Date.now();
    s.pr = livePR(it, s, w.start);
    if (s.pr) toast(`New PR · ${esc(ex.name)} · ${prevTxt(s, ex.type)}`, { icon: 'trophy', ms: 3500 });
    // later sets of the same kind with no numbers yet start from what you just did
    for (const x of it.sets.slice(j + 1)) if (!x.done && x.k === s.k) for (const c of cols) if (x[c.k] == null && s[c.k] != null) x[c.k] = s[c.k];
    const nx = it.sets.findIndex((x, k) => k > j && !x.done);
    it.act = nx >= 0 ? nx : it.sets.findIndex(x => !x.done);
    w.cur = it.act >= 0 ? i : null;
    saveActive(true);
    if (!w.editOf) Timer.start(it.rest || S.set.restDefault, ex.name, s.at);
  } else {
    s.done = false; s.pr = null; it.act = j; w.cur = i; saveActive(true);
    if (S.timer?.setAt && S.timer.setAt === s.at) Timer.stop();
  }
  render(); // always: Safari keeps focus in a field after a button tap, so the timer alone may only patch the rest row
  showOpenSet();
};
A.setKind = el => {
  const it = itemAt(el), s = it?.sets[+el.dataset.s]; if (!s) return;
  const pick = k => { s.k = k; saveActive(); render(); };
  menu('Set type', [{ icon: 'dumbbell', label: 'Working set', fn: () => pick('n') }, { icon: 'flame', label: 'Warm-up (left out of PRs and volume)', fn: () => pick('w') }, { icon: 'down', label: 'Drop set', fn: () => pick('d') }]);
};
A.usePrev = el => { const it = itemAt(el), j = +el.dataset.s, s = it?.sets[j], ps = prevSets(it.exId)[j]; if (!s || !ps) return; for (const k of ['kg', 'reps', 'sec', 'km', 'min']) s[k] = ps[k] ?? null; saveActive(); render(); toast('Copied last time', { ms: 1200 }); };
A.addSet = el => {
  const w = S.active, it = itemAt(el); if (!it) return;
  const last = it.sets[it.sets.length - 1];
  it.sets.push(last ? { ...last, k: last.k === 'w' ? 'n' : last.k, done: false, pr: null, rpe: null, at: null } : { k: 'n', kg: null, reps: it.tReps || null, rpe: null, sec: null, km: null, min: null, done: false, pr: null });
  it.act = it.sets.length - 1; w.cur = w.items.indexOf(it); saveActive(); render(); showOpenSet();
};
A.delSet = el => {
  const it = itemAt(el); if (!it || !it.sets.length) return;
  let j = it.sets.map(s => !s.done).lastIndexOf(true); if (j < 0) j = it.sets.length - 1;
  const bak = it.sets[j], w = S.active;
  undoable('Set removed', () => { it.sets.splice(j, 1); it.act = null; saveActive(true); }, () => { if (S.active === w) { it.sets.splice(j, 0, bak); saveActive(true); } });
};
A.step = el => {
  const st = el.closest('.sset'), i = +st.dataset.it, j = +st.dataset.s, it = S.active?.items[i], s = it?.sets[j]; if (!s) return;
  const k = el.dataset.k, d = +el.dataset.d;
  if (k === 'kg') { const ps = prevSets(it.exId)[j], cur = s.kg != null ? liftOut(s.kg) : (ps?.kg != null ? liftOut(ps.kg) : 0); s.kg = liftIn(Math.max(0, rnd(cur + d * stepLift(), 3))); }
  else { const ps = prevSets(it.exId)[j], cur = s[k] != null ? s[k] : (ps?.[k] ?? 0); s[k] = Math.max(0, rnd(cur + d * STEP[k], 2)); }
  const inp = $(`#f-${k}-${i}-${j}`); if (inp) inp.value = fv(s, k);
  saveActive();
};
A.applyHint = el => { const it = itemAt(el), ex = exMap().get(it.exId), h = progHint(it, ex); if (!h) return; for (const s of it.sets) if (s.k === 'n' && !s.done) s.kg = h.kg; saveActive(); render(); toast(`${esc(ex.name)}: ${fmtLift(h.kg)} ${liftU()}`); };
A.itRest = el => {
  const it = itemAt(el), ex = exMap().get(it.exId);
  const s = openSheet({
    id: 'itRest', title: `Rest · ${ex?.name || it.name}`, v: it.rest || S.set.restDefault, render: sh => `<div class="rest-time num" style="text-align:center;margin:6px 0 16px" id="ir-v">${fmtClock(sh.v)}</div>
      <div class="row center gap8"><button class="btn" data-a="irAdj" data-v="-15">−15 s</button><button class="btn" data-a="irAdj" data-v="15">+15 s</button></div>
      <div class="chips mt12">${REST_PRESETS.map(x => `<button class="chip ${x === sh.v ? 'on' : ''}" data-a="irSet" data-v="${x}">${fmtClock(x)}</button>`).join('')}</div>
      <label class="fld"><span>Custom (seconds)</span>${numIn('ir-in', sh.v, { on: 'irIn', enter: 'irSave', label: 'Rest in seconds' })}</label>
      ${ex ? `<div class="li-in"><span class="grow">Keep for ${esc(ex.name)}<span class="d">Off: only this workout</span></span>${sw('ir-keep', true, 'noop')}</div>` : ''}
      <button class="btn pri block mt12" data-a="irSave">Save</button>`
  });
  s.it = it; s.ex = ex;
};
const irShow = s => { $('#ir-v').textContent = fmtClock(s.v); $('#ir-in').value = s.v; s.el.querySelectorAll('[data-a="irSet"]').forEach(c => c.classList.toggle('on', +c.dataset.v === s.v)); };
A.irAdj = el => { const s = sheetOf(el); s.v = clamp(s.v + +el.dataset.v, 5, 3600); irShow(s); };
A.irSet = el => { const s = sheetOf(el); s.v = +el.dataset.v; irShow(s); };
I.irIn = el => { const s = sheetOf(el), v = Math.round(num(el.value)); if (v >= 5 && v <= 3600) { s.v = v; $('#ir-v').textContent = fmtClock(v); } };
A.irSave = el => {
  const s = sheetById('itRest'); if (!s) return;
  s.it.rest = s.v; if (s.ex && $('#ir-keep')?.checked) put('exercises', { ...s.ex, rest: s.v });
  saveActive(true); closeSheet(s, true); render();
};
C.noop = () => {};
function moveItem(i, d) { const a = S.active.items, j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; saveActive(true); render(); $(`#it-${j}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
A.itMenu = el => {
  const i = +el.dataset.it, w = S.active, it = w.items[i];
  menu(exName(it.exId), [
    { icon: 'up', label: 'Move up', hide: i === 0, fn: () => moveItem(i, -1) },
    { icon: 'down', label: 'Move down', hide: i === w.items.length - 1, fn: () => moveItem(i, 1) },
    { icon: 'note', label: it.notes || it.showNote ? 'Edit note' : 'Add note', fn: () => { it.showNote = true; render(); $(`#nt-${i}`)?.focus(); } },
    { icon: 'repeat', label: 'Replace exercise', fn: () => openExPicker(id => { w.items[i] = makeItem(id, it.tSets, it.tReps, it.tHi); saveActive(true); render(); }, 'Replace with') },
    { icon: 'trophy', label: 'History & PRs', fn: () => openExDetail(it.exId) },
    { icon: 'chevR', label: 'Skip exercise', hide: it.skip || (it.sets.length > 0 && it.sets.every(s => s.done)), fn: () => A.skipEx({ dataset: { it: i } }) },
    { icon: 'trash', label: 'Remove exercise', danger: true, fn: () => undoable(`Removed ${esc(exName(it.exId))}`, () => { w.items.splice(w.items.indexOf(it), 1); saveActive(true); }, () => { if (S.active === w) { w.items.splice(i, 0, it); saveActive(true); } }) }
  ]);
};
A.addExW = () => openExPicker(id => {
  S.active.items.push(makeItem(id)); saveActive(true); render();
  const n = S.active.items.length - 1; setTimeout(() => $(`#it-${n}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 50);
});
A.finishW = async () => {
  const w = S.active; if (!w) return;
  const done = sum(w.items, it => it.sets.filter(s => s.done).length), undone = sum(w.items, it => it.skip ? 0 : it.sets.filter(s => !s.done).length);
  if (!done) { if (await ask({ title: 'No sets ticked', text: 'Tick at least one set to save this workout, or discard it.', ok: w.editOf ? 'Discard changes' : 'Discard workout', danger: true })) discardNow(); return; }
  if (undone && !(await ask({ title: w.editOf ? 'Save changes?' : 'Finish workout?', text: `${plural(undone, 'unticked set')} will not be saved.`, ok: w.editOf ? 'Save' : 'Finish' }))) return;
  const fin = clone(w); delete fin.showNotes; delete fin.cur;
  fin.items = fin.items.map(it => { delete it.act; delete it.showNote; delete it.skip; return { ...it, sets: it.sets.filter(s => s.done) }; }).filter(it => it.sets.length);
  if (fin.editOf) { fin.id = fin.editOf; delete fin.editOf; } else fin.end = Date.now();
  fin.sum = summarize(fin);
  put('workouts', fin);
  for (const q of S.workouts.filter(x => x.quick && x.date === fin.date)) del('workouts', q.id); // a real workout replaces a gym-day check-in
  S.active = null; putKV('active', null); clearTimeout(saveAT); if (!w.editOf) Timer.stop(); wake(false);
  render(); window.scrollTo(0, 0); showSummary(fin, !!w.editOf);
};
function discardNow() { const bak = S.active; S.active = null; putKV('active', null); clearTimeout(saveAT); wake(false); render(); toast(bak.editOf ? 'Changes discarded' : 'Workout discarded', { undo: () => { if (!S.active) { S.active = bak; putKV('active', bak); } } }); }
A.discardW = async () => { if (await ask({ title: S.active.editOf ? 'Discard changes?' : 'Discard workout?', text: S.active.editOf ? 'The saved workout stays as it was.' : 'Nothing from this session is saved.', ok: 'Discard', danger: true })) discardNow(); };
const tile = (k, v, color) => `<div class="tile" ${color ? `style="--c:${color}"` : ''}><div class="k">${color ? mdot(color) : ''}${k}</div><div class="v num">${v}</div></div>`;
function sumHero(w, title) {
  const m = Math.max(1, Math.round((w.sum?.dur || 0) / 60));
  return `<div class="card glow sum-hero" style="--g:${CLR.train}"><div class="row between">${capLbl(title, CLR.train)}<span class="muted xs">${fmtHM(w.start)}${w.end ? '–' + fmtHM(w.end) : ''}</span></div>
    <div class="sum-name">${esc(w.name)}</div><div class="muted sm">${longDate(w.date)}</div>
    <div class="sum-dm">${bigNum(String(m), { h: 54, label: `${m} minutes` })}<small>min</small></div></div>`;
}
function showSummary(w, edited) {
  openSheet({
    id: 'sum', title: edited ? 'Workout updated' : 'Workout complete', render: () => `${sumHero(w, edited ? 'Updated' : 'Done')}
      <div class="sum-grid">${tile('Volume', fmtVol(w.sum.vol))}${tile('Sets', w.sum.sets)}${tile('Exercises', w.items.length)}${tile('PRs', prCount(w), prCount(w) ? CLR.gold : '')}</div>
      ${w.sum.prs.length ? `<div class="lbl">Personal records</div><div class="card pad0">${prList(w.sum.prs)}</div>` : ''}
      <div class="stack mt12">${w.tplId && S.templates.some(t => t.id === w.tplId) ? '' : `<button class="btn" data-a="saveAsTpl" data-id="${w.id}">${ic('copy', 'sm')}Save as template</button>`}<button class="btn pri" data-a="closeSheet">Done</button></div>`
  });
}
A.saveAsTpl = el => {
  const w = S.workouts.find(x => x.id === el.dataset.id); if (!w) return;
  const t = { id: 't-' + uid(), name: w.name, items: w.items.map(it => { const ws = it.sets.filter(s => s.k === 'n'); return { exId: it.exId, sets: ws.length || it.sets.length, reps: it.tReps || ws[0]?.reps || it.sets[0]?.reps || 8, ...(it.tHi ? { hi: it.tHi } : {}), ...(it.cue ? { cue: it.cue } : {}) }; }) };
  put('templates', t); closeSheet(sheetOf(el)); render(); toast(`Template “${esc(t.name)}” saved`);
};

// ---------- finished workout sheet ----------
A.openW = el => openWorkout(el.dataset.id);
function openWorkout(id) {
  const w = S.workouts.find(x => x.id === id); if (!w) return;
  if (w.quick) return openSheet({ // a gym-day check-in: nothing to show but the day
    id: 'wd', title: w.name, render: () => `<div class="card glow sum-hero" style="--g:${CLR.train}">${capLbl('Gym day', CLR.train, ic('check', 'xs'))}<div class="sum-name">${esc(w.name)}</div><div class="muted sm">${longDate(w.date)} · counted for the week and the streak, no sets logged</div></div>
      <div class="stack mt12"><button class="btn danger" data-a="delW" data-id="${w.id}">${ic('trash', 'sm')}Remove gym day</button></div>`
  });
  openSheet({
    id: 'wd', full: true, title: w.name, render: () => `${sumHero(w, 'Workout')}
      <div class="sum-grid">${tile('Volume', fmtVol(w.sum.vol))}${tile('Sets', w.sum.sets)}${tile('Exercises', w.items.length)}${tile('PRs', prCount(w), prCount(w) ? CLR.gold : '')}</div>
      ${w.sum.prs.length ? `<div class="card pad0">${prList(w.sum.prs)}</div>` : ''}
      ${w.items.map(it => { const ex = exMap().get(it.exId), c = muscleClr(ex?.muscle); return `<div class="card"><button class="ex-n" data-a="exDetail" data-id="${it.exId}"><span class="ex-m">${mdot(c)}${esc(ex?.muscle || '')}</span><span class="t">${esc(ex?.name || it.name)}</span></button><div class="setchips">${it.sets.map(s => `<span class="${s.k === 'w' ? 'w' : ''} ${s.pr ? 'pr' : ''}">${s.k === 'w' ? 'W ' : s.k === 'd' ? 'D ' : ''}${prevTxt(s, ex?.type || 'wr')}${s.rpe ? ` @${s.rpe}` : ''}</span>`).join('')}</div>${it.notes ? `<div class="muted sm mt8" style="white-space:pre-wrap">${esc(it.notes)}</div>` : ''}</div>`; }).join('')}
      ${w.notes ? `<div class="card"><div class="lbl">Notes</div><div style="white-space:pre-wrap">${esc(w.notes)}</div></div>` : ''}
      <div class="stack mt12"><button class="btn" data-a="repeatW" data-id="${w.id}">${ic('repeat', 'sm')}Do this workout again</button><button class="btn" data-a="editW" data-id="${w.id}">${ic('edit', 'sm')}Edit</button><button class="btn danger" data-a="delW" data-id="${w.id}">${ic('trash', 'sm')}Delete</button></div>`
  });
}
A.repeatW = el => {
  const w = S.workouts.find(x => x.id === el.dataset.id); if (!w) return;
  if (S.active) { toast('Finish or discard the current workout first'); return; }
  closeSheet(sheetById('wd'), true);
  startWorkout(w.items.filter(it => exMap().has(it.exId)).map(it => { const ws = it.sets.filter(s => s.k === 'n'); return makeItem(it.exId, ws.length || it.sets.length, it.tReps || ws[0]?.reps, it.tHi, it.cue); }), w.name, w.tplId);
};
A.editW = el => {
  const w = S.workouts.find(x => x.id === el.dataset.id); if (!w) return;
  if (S.active) { toast('Finish or discard the current workout first'); return; }
  S.active = { ...clone(w), editOf: w.id, id: 'edit-' + uid() };
  S.active.items.forEach(it => { it.act = -1; });
  saveActive(true); SHEETS.slice().forEach(s => closeSheet(s, true)); UI.tab = 'workout'; render(); window.scrollTo(0, 0);
};
A.delW = el => {
  const w = S.workouts.find(x => x.id === el.dataset.id); if (!w) return;
  closeSheet(sheetById('wd'), true);
  undoable(`Deleted ${esc(w.name)}, ${fmtD(w.date)}`, () => del('workouts', w.id), () => put('workouts', w));
};

// ---------- exercise picker, library and editor ----------
let EXP = null;
function openExPicker(cb, title = 'Add exercise', manage = false) {
  EXP = { cb, q: '', m: '', manage };
  openSheet({
    id: 'expick', full: true, title, live: true, render: () => `<div class="search"><input id="ex-q" class="in" type="search" placeholder="Search exercises" data-on="exQ" value="${esc(EXP.q)}" autocomplete="off" enterkeyhint="search" aria-label="Search exercises">${ic('search', 'sm')}</div>
      <div class="chips">${['', ...MUSCLES].map(m => `<button class="chip sm ${m === EXP.m ? 'on' : ''}" data-a="exM" data-v="${m}">${m || 'All'}</button>`).join('')}</div>
      <div id="ex-list">${exList()}</div>
      <button class="btn block mt12" data-a="newEx">${ic('plus')}New exercise</button>`,
    focus: finePointer() ? '#ex-q' : null
  });
}
function exList() {
  const toks = EXP.q.toLowerCase().split(/\s+/).filter(Boolean), use = exUse();
  const xs = S.exercises.filter(e => !e.hidden && (!EXP.m || e.muscle === EXP.m) && toks.every(t => e.name.toLowerCase().includes(t)))
    .sort((a, b) => (use.get(b.id) || 0) - (use.get(a.id) || 0) || a.name.localeCompare(b.name));
  if (!xs.length) return `<div class="card empty-state">No exercise matches.<div class="mt12"><button class="btn" data-a="newEx">${ic('plus', 'sm')}Create “${esc(EXP.q || 'new exercise')}”</button></div></div>`;
  return `<div class="card list-card">${xs.map(e => `<div class="fi"><button class="main" data-a="exPick" data-id="${e.id}"><span class="t">${esc(e.name)}</span><span class="s">${esc(e.muscle)} · ${EXTYPES[e.type]}${use.get(e.id) ? ` · ${plural(use.get(e.id), 'session')}` : ''}</span></button>${EXP.manage ? ic('chevR', 'sm dim') : `<button class="star" data-a="exEdit" data-id="${e.id}" aria-label="Edit ${esc(e.name)}">${ic('edit', 'sm')}</button>`}</div>`).join('')}</div>`;
}
I.exQ = el => { EXP.q = el.value; $('#ex-list').innerHTML = exList(); };
A.exM = el => { EXP.m = el.dataset.v; pickChip(el); $('#ex-list').innerHTML = exList(); };
A.exPick = el => { const id = el.dataset.id; if (EXP.manage) return openExEd(exMap().get(id)); closeSheet(sheetById('expick'), true); EXP.cb(id); };
A.exEdit = el => openExEd(exMap().get(el.dataset.id));
A.exLib = () => openExPicker(null, 'Exercise library', true);
A.newEx = () => openExEd(null);
let EE = null;
function openExEd(ex) {
  EE = ex ? { ...ex } : { id: 'x-' + uid(), name: EXP?.q || '', muscle: EXP?.m || 'Chest', type: 'wr', region: LOWER.has(EXP?.m) ? 'lower' : 'upper', rest: null };
  openSheet({
    id: 'exEd', title: ex ? 'Edit exercise' : 'New exercise', render: () => `<label class="fld"><span>Name</span><input id="ee-name" class="in" value="${esc(EE.name)}" data-on="ee" data-k="name" autocomplete="off" placeholder="e.g. Cable fly"></label>
      <div class="f2"><label class="fld"><span>Muscle group</span><select id="ee-m" class="in" data-ch="eeMuscle">${MUSCLES.map(m => `<option ${m === EE.muscle ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
      <label class="fld"><span>Type</span><select id="ee-t" class="in" data-ch="eeType">${Object.entries(EXTYPES).map(([k, l]) => `<option value="${k}" ${k === EE.type ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <div class="lbl">Suggested weight jump</div>${seg('eeRegion', [['upper', `Upper +${liftU() === 'kg' ? '2.5 kg' : '5 lb'}`], ['lower', `Lower +${liftU() === 'kg' ? '5 kg' : '10 lb'}`]], EE.region)}
      <label class="fld mt12"><span>Rest between sets</span>${unitIn('ee-rest', EE.rest || '', 'sec', { on: 'ee', attrs: 'data-k="rest"', ph: `${S.set.restDefault} (default)`, label: 'Rest in seconds' })}</label>
      <div class="row mt16">${exMap().has(EE.id) ? `<button class="btn danger" data-a="eeDel" aria-label="Delete exercise">${ic('trash', 'sm')}</button>` : ''}<button class="btn pri grow" data-a="eeSave">Save</button></div>`,
    focus: !ex && finePointer() ? '#ee-name' : null
  });
}
I.ee = el => { EE[el.dataset.k] = el.value; };
C.eeMuscle = el => { EE.muscle = el.value; EE.region = LOWER.has(el.value) ? 'lower' : 'upper'; refreshSheet('exEd'); };
C.eeType = el => { EE.type = el.value; };
A.eeRegion = el => { EE.region = el.dataset.v; refreshSheet('exEd'); };
A.eeSave = () => {
  const name = String(EE.name || '').trim(); if (!name) { shake($('#ee-name')); toast('Give the exercise a name'); return; }
  const r = Math.round(num(EE.rest));
  const rec = { ...EE, name, rest: r >= 5 && r <= 3600 ? r : null };
  const isNew = !exMap().has(rec.id);
  put('exercises', rec); closeSheet(sheetById('exEd'), true);
  const pk = sheetById('expick');
  if (isNew && pk && !EXP.manage) { closeSheet(pk, true); EXP.cb(rec.id); }
  else refreshAll();
  toast(isNew ? `Added ${esc(name)}` : 'Exercise updated');
};
A.eeDel = () => {
  const ex = exMap().get(EE.id); if (!ex) return;
  const used = S.workouts.some(w => w.items.some(i => i.exId === ex.id)) || S.templates.some(t => t.items.some(i => i.exId === ex.id));
  closeSheet(sheetById('exEd'), true);
  if (used) undoable(`${esc(ex.name)} hidden (kept in your history)`, () => put('exercises', { ...ex, hidden: true }), () => put('exercises', ex));
  else undoable(`Deleted ${esc(ex.name)}`, () => del('exercises', ex.id), () => put('exercises', ex));
};

// ---------- exercise progress: one value per session for a chosen measure ----------
const EXM = {
  e1: { l: 'Est. 1RM', s: 'Est. 1RM', lift: 1 }, top: { l: 'Heaviest', s: 'Heaviest', lift: 1 }, vol: { l: 'Volume', s: 'Volume', vol: 1 },
  reps: { l: 'Most reps', s: 'Best set', u: 'reps' }, tot: { l: 'Total reps', s: 'Total reps', u: 'reps' }, add: { l: 'Added weight', s: 'Added', lift: 1 },
  sec: { l: 'Longest set', s: 'Longest', time: 1 }, tsec: { l: 'Total time', s: 'Total', time: 1 },
  km: { l: 'Distance', s: 'Distance', u: 'km' }, pace: { l: 'Pace', s: 'Pace', pace: 1, low: 1 }
};
const EX_MS = { wr: ['e1', 'top', 'vol'], bw: ['reps', 'tot', 'add'], time: ['sec', 'tsec'], dist: ['km', 'pace'] };
const defM = ex => EX_MS[ex?.type || 'wr'][0];
function sessVal(sets, m) {
  const ws = sets.filter(s => s.k !== 'w'), mx = f => Math.max(0, ...ws.map(f)), sm = f => sum(ws, f);
  switch (m) {
    case 'e1': return mx(s => e1rm(s.kg, s.reps));
    case 'top': case 'add': return mx(s => s.reps > 0 ? s.kg || 0 : 0);
    case 'vol': return sm(s => (s.kg || 0) * (s.reps || 0));
    case 'reps': return mx(s => s.reps || 0);
    case 'tot': return sm(s => s.reps || 0);
    case 'sec': return mx(s => s.sec || 0);
    case 'tsec': return sm(s => s.sec || 0);
    case 'km': return sm(s => s.km || 0);
    case 'pace': { const k = sm(s => s.km > 0 && s.min > 0 ? s.km : 0), mn = sm(s => s.km > 0 && s.min > 0 ? s.min : 0); return k > 0 ? mn / k : 0; }
  }
  return 0;
}
const mOut = (m, v) => EXM[m].lift || EXM[m].vol ? liftOut(v) : v;
function mShow(m, v) { // display number and unit for an internal value
  const M = EXM[m];
  if (M.lift) { if (m !== 'e1') return { n: fmtLift(v), u: liftU() }; const o = liftOut(v); return { n: String(liftU() === 'lb' ? Math.round(o) : Math.round(o * 2) / 2), u: liftU() }; } // an estimate: plain 0.5 kg / 1 lb steps
  if (M.vol) { const s = fmtVol(v), i = s.lastIndexOf(' '); return { n: s.slice(0, i), u: s.slice(i + 1) }; }
  if (M.time) return { n: fmtClock(v), u: '' };
  if (M.pace) return { n: fmtClock(v * 60), u: '/km' };
  if (m === 'km') return { n: nstr(v, 2), u: 'km' };
  return { n: String(Math.round(v)), u: M.u || '' };
}
const mYFmt = m => { const M = EXM[m]; return M.time ? v => fmtClock(v) : M.pace ? v => fmtClock(v * 60) : M.vol ? v => v >= 1000 ? f1(v / 1000) + 'k' : String(Math.round(v)) : v => String(rnd(v, 1)); };
const exSeriesK = memoKey(k => { const [exId, m] = k.split('|'); return exHist(exId).slice().reverse().map(({ w, sets }) => ({ x: dnum(w.date), v: sessVal(sets, m), w, sets })).filter(p => p.v > 0).map(p => ({ ...p, y: mOut(m, p.v) })); });
const exSeries = (exId, m) => exSeriesK(exId + '|' + m);
function deltaPill(d, m) {
  if (d == null) return '';
  const M = EXM[m], zero = Math.abs(d) < 1e-9, good = M.low ? d < 0 : d > 0, sh = mShow(m, Math.abs(d));
  return `<span class="dpill ${zero ? 'flat' : good ? 'up' : 'down'}">${ic(zero ? 'minus' : d > 0 ? 'up' : 'down', 'xs')}${zero ? 'same' : `${sh.n}${sh.u ? ' ' + sh.u : ''}`}</span>`;
}
function bestSet(sets, type) {
  const ws = sets.filter(s => s.k !== 'w'); if (!ws.length) return null;
  if (type === 'wr') return ws.reduce((a, s) => e1rm(s.kg, s.reps) > e1rm(a.kg, a.reps) ? s : a);
  if (type === 'bw') return ws.reduce((a, s) => (s.reps || 0) > (a.reps || 0) ? s : a);
  if (type === 'time') return ws.reduce((a, s) => (s.sec || 0) > (a.sec || 0) ? s : a);
  return ws.reduce((a, s) => (s.km || 0) > (a.km || 0) ? s : a);
}
function exChartSpec(ex, m, from) {
  const all = exSeries(ex.id, m), pts = all.filter(p => p.x >= dnum(from)), x1 = dnum(today()), x0 = Math.min(dnum(from), pts.length ? pts[0].x : x1);
  const byX = new Map(pts.map(p => [p.x, p])), c = muscleClr(ex.muscle), M = EXM[m];
  return {
    x0, x1, areas: [{ pts, color: c }], xs: pts.map(p => p.x), label: `${M.l} per session, ${ex.name}`, empty: 'No sessions in this range', yFmt: mYFmt(m),
    tip: x => { const p = byX.get(x), sh = mShow(m, p.v), b = bestSet(p.sets, ex.type); return `${DOW[dow(dfrom(x))]} ${fmtD(dfrom(x))}${tipRow(M.l, `${sh.n} ${sh.u}`, c)}${b ? tipRow('Best set', prevTxt(b, ex.type)) : ''}<div class="muted">${esc(p.w.name)}</div>`; }
  };
}
A.exDetail = el => openExDetail(el.dataset.id);
const EXD = { id: null, m: 'e1', r: 'all' };
function openExDetail(exId) {
  const ex = exMap().get(exId); if (!ex) return;
  if (EXD.id !== exId) { EXD.id = exId; EXD.m = defM(ex); EXD.r = 'all'; }
  openSheet({
    id: 'exd', full: true, title: ex.name, live: true, render: () => exDetailBody(exMap().get(exId) || ex),
    after: s => { const e = exMap().get(exId) || ex; attachChart(s.body.querySelector('#exd-ch'), exChartSpec(e, EXD.m, rangeStart(EXD.r))); }
  });
}
A.exdM = el => { EXD.m = el.dataset.v; refreshSheet('exd'); };
A.exdR = el => { EXD.r = el.dataset.v; refreshSheet('exd'); };
function exDetailBody(ex) {
  const h = exHist(ex.id), c = muscleClr(ex.muscle), u = liftU();
  const head = `<div class="row between" style="margin:-4px 0 12px">${capLbl(ex.muscle, c, mdot(c))}<span class="muted xs">${EXTYPES[ex.type]}${ex.rest ? ` · rest ${fmtClock(ex.rest)}` : ''}</span></div>`;
  if (!h.length) return `${head}<div class="card empty-state">No sets logged for this exercise yet.</div><button class="btn block mt12" data-a="exEdit" data-id="${ex.id}">${ic('edit', 'sm')}Edit exercise</button>`;
  const ms = EX_MS[ex.type].filter(k => k === defM(ex) || exSeries(ex.id, k).length); if (!ms.includes(EXD.m)) EXD.m = ms[0];
  const m = EXD.m, M = EXM[m], all = exSeries(ex.id, m), from = rangeStart(EXD.r), pts = all.filter(p => p.x >= dnum(from));
  const last = all[all.length - 1], vs = all.map(p => p.v), best = M.low ? Math.min(...vs) : Math.max(...vs), bp = all.find(p => p.v === best);
  const sh = mShow(m, last.v), bsh = mShow(m, best), d = pts.length > 1 ? last.v - pts[0].v : null;
  const b = exBests(ex.id);
  const tiles = ex.type === 'wr' ? tile('Heaviest', `${fmtLift(b.kg)}<small> ${u}</small>`) + tile('Best est. 1RM', `${fmtLift(b.e1)}<small> ${u}</small>`) + tile('Best session volume', fmtVol(b.vol)) + tile('Sessions', b.n)
    : ex.type === 'bw' ? tile('Most reps', b.maxReps) + tile('Most added', `${fmtLift(b.kg)}<small> ${u}</small>`) + tile('Sessions', b.n) + tile('Best volume', fmtVol(b.vol))
      : ex.type === 'time' ? tile('Longest', fmtClock(b.sec)) + tile('Sessions', b.n) : tile('Longest', `${nstr(b.km, 2)}<small> km</small>`) + tile('Sessions', b.n);
  const rlab = { '3m': '3 months', '1y': 'year', all: 'all time' }[EXD.r];
  return `${head}
    <section class="card glow exd-hero" style="--g:${c}">
      ${ms.length > 1 ? seg('exdM', ms.map(k => [k, EXM[k].l]), m, 'sm') : `<div class="clbl" style="color:${c}">${M.l}</div>`}
      <div class="exd-v"><b class="num">${sh.n}</b>${sh.u ? `<small>${sh.u}</small>` : ''}${deltaPill(d, m)}</div>
      <div class="muted sm">Latest ${fmtD(last.w.date)} · best ${bsh.n}${bsh.u ? ' ' + bsh.u : ''} on ${fmtD(bp.w.date)}${d != null ? ` · change over ${EXD.r === 'all' ? 'all time' : 'the last ' + rlab}` : ''}</div>
      <div class="chart" id="exd-ch" style="height:220px;margin-top:10px"></div>
      ${seg('exdR', [['3m', '3 months'], ['1y', '1 year'], ['all', 'All']], EXD.r, 'sm')}
    </section>
    <div class="sum-grid">${tiles}</div>
    <div class="sec-h"><span class="h2">All sets</span><span class="muted sm">${plural(h.length, 'session')}</span></div>
    <div class="card pad0">${h.map(({ w, sets }) => `<div class="wrow" style="align-items:flex-start"><span class="wd"><small>${DOW[dow(w.date)].toUpperCase()}</small><b>${+w.date.slice(8)}</b></span><span class="grow"><span class="s">${fmtD(w.date)} · ${esc(w.name)}</span><span class="setchips">${sets.map(s => `<span class="${s.k === 'w' ? 'w' : ''} ${s.pr ? 'pr' : ''}">${s.k === 'w' ? 'W ' : s.k === 'd' ? 'D ' : ''}${prevTxt(s, ex.type)}</span>`).join('')}</span></span></div>`).join('')}</div>
    <button class="btn block mt12" data-a="exEdit" data-id="${ex.id}">${ic('edit', 'sm')}Edit exercise</button>`;
}

// ---------- templates ----------
let TE = null;
A.newTpl = () => openTplEd(null);
A.tplMenu = el => {
  const t = S.templates.find(x => x.id === el.dataset.id); if (!t) return;
  menu(t.name, [
    { icon: 'play', label: 'Start', fn: () => A.startW({ dataset: { id: t.id } }) },
    { icon: 'check', label: 'Mark done today, no sets', hide: workoutDates().has(today()), fn: () => gymDay(today(), t) },
    { icon: 'edit', label: 'Edit', fn: () => openTplEd(t) },
    { icon: 'copy', label: 'Duplicate', fn: () => { const c = { ...clone(t), id: 't-' + uid(), name: t.name + ' copy', seed: undefined, demo: undefined, lastUsed: 0 }; put('templates', c); render(); toast('Template duplicated'); } },
    { icon: 'trash', label: 'Delete', danger: true, fn: () => undoable(`Deleted ${esc(t.name)}`, () => del('templates', t.id), () => put('templates', t)) }
  ]);
};
function openTplEd(t) {
  TE = t ? clone(t) : { id: 't-' + uid(), name: '', items: [] };
  openSheet({
    id: 'tpl', full: true, title: t ? 'Edit template' : 'New template', render: () => `<label class="fld"><span>Name</span><input id="te-name" class="in" value="${esc(TE.name)}" data-on="teName" placeholder="e.g. Push" autocomplete="off"></label>
      <div class="card-h mt12"><span class="h3">Exercises</span><button class="chip" data-a="teAdd">${ic('plus', 'sm')}Add</button></div>
      <div class="card pad0">${TE.items.length ? `<div class="te-row muted xs" style="border:0;padding-bottom:0"><span style="text-align:center">Sets</span><span></span><span style="text-align:center">Reps</span><span></span></div>` + TE.items.map((x, i) => `<div class="te-row"><span class="t">${esc(exName(x.exId))}${x.cue ? `<span class="muted"> · ${esc(x.cue)}</span>` : ''}</span>${numIn(`te-s-${i}`, x.sets, { on: 'teF', attrs: `data-i="${i}" data-k="sets"`, label: 'Sets' })}<span class="muted">×</span><input id="te-r-${i}" class="in" type="text" inputmode="text" autocomplete="off" value="${esc(repTxt(x.reps, x.hi))}" data-on="teF" data-i="${i}" data-k="reps" aria-label="Reps, or a range like 6-9"><button class="icon-btn" data-a="teMenu" data-i="${i}" aria-label="Options">${ic('more')}</button></div>`).join('') : '<div class="empty" style="padding:14px 0">No exercises yet</div>'}</div>
      <div class="row mt16">${S.templates.some(x => x.id === TE.id) ? `<button class="btn danger" data-a="teDel" aria-label="Delete template">${ic('trash', 'sm')}</button>` : ''}<button class="btn pri grow" data-a="teSave">Save template</button></div>`
  });
}
I.teName = el => { TE.name = el.value; };
I.teF = el => {
  const x = TE.items[+el.dataset.i];
  if (el.dataset.k === 'reps') { // "8" or a range such as "6-9" / "6–9"
    const m = el.value.match(/(\d+)\s*[-–—]\s*(\d+)/), lo = Math.round(num(m ? m[1] : el.value)), hi = m ? +m[2] : 0;
    x.reps = lo > 0 ? lo : 1; if (hi > x.reps) x.hi = hi; else delete x.hi; return;
  }
  const v = Math.round(num(el.value)); x[el.dataset.k] = v > 0 ? v : 1;
};
A.teAdd = () => openExPicker(id => { TE.items.push({ exId: id, sets: 3, reps: 8 }); refreshSheet('tpl'); });
A.teMenu = el => {
  const i = +el.dataset.i, a = TE.items, mv = d => { [a[i], a[i + d]] = [a[i + d], a[i]]; refreshSheet('tpl'); };
  menu(exName(a[i].exId), [
    { icon: 'up', label: 'Move up', hide: i === 0, fn: () => mv(-1) },
    { icon: 'down', label: 'Move down', hide: i === a.length - 1, fn: () => mv(1) },
    { icon: 'trash', label: 'Remove', danger: true, fn: () => { a.splice(i, 1); refreshSheet('tpl'); } }
  ]);
};
A.teSave = () => {
  const name = (TE.name || '').trim(); if (!name) { shake($('#te-name')); toast('Give the template a name'); return; }
  put('templates', { ...TE, name }); closeSheet(sheetById('tpl'), true); render(); toast('Template saved');
};
A.teDel = () => { const t = S.templates.find(x => x.id === TE.id); if (!t) return; closeSheet(sheetById('tpl'), true); undoable(`Deleted ${esc(t.name)}`, () => del('templates', t.id), () => put('templates', t)); };
