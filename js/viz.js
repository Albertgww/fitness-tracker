'use strict';
/* Fitness tracker · visual pieces in the style of the reference screens:
   dot-matrix numbers, tick gauges, capsule bars, week columns, a range band, a zone gauge,
   rounded-frame progress and sparklines. Everything is a plain SVG/HTML string. */

// colours: one per job. Macros are a validated categorical set (dark surface, CVD-checked).
const CLR = { kcal: '#ff7a3d', kcalA: '#ffb340', p: '#4a90f0', c: '#14b48c', fat: '#c86cf0', train: '#b8f53a', body: '#5ac8fa', gold: '#ffd60a', bad: '#ff453a', off: '#2a2a2f', rest: '#ff9f0a', restA: '#ffd23f' };
const MCLR = { p: CLR.p, c: CLR.c, fat: CLR.fat };
const MUSCLE_CLR = { Chest: '#ff5c8a', Back: '#4a90f0', Shoulders: '#ffb340', Biceps: '#c86cf0', Triceps: '#c86cf0', Forearms: '#c86cf0', Core: '#2fd5e6', Quads: '#b8f53a', Hamstrings: '#b8f53a', Glutes: '#b8f53a', Adductors: '#b8f53a', Calves: '#b8f53a', 'Full body': '#ff7a3d', Cardio: '#ff453a' };
const muscleClr = m => MUSCLE_CLR[m] || '#a5a5ab';
function mix(a, b, t) {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * clamp(t, 0, 1)).toString(16).padStart(2, '0')).join('');
}
const f1 = v => (Math.round(v * 10) / 10).toString();

// ---------- dot-matrix numbers (5×7 cells, like an LED panel) ----------
const DMF = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'], '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'], '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'], '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'], '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'], '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ':': ['0', '0', '1', '0', '1', '0', '0'], '.': ['0', '0', '0', '0', '0', '0', '1'], ',': ['0', '0', '0', '0', '0', '0', '1'],
  '-': ['000', '000', '000', '111', '000', '000', '000'], '−': ['000', '000', '000', '111', '000', '000', '000'], '+': ['000', '000', '010', '111', '010', '000', '000'],
  '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'], '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  ' ': ['00', '00', '00', '00', '00', '00', '00']
};
function dotNum(str, o = {}) {
  const h = o.h || 44, c = h / 7, r = c * 0.39, s = String(str), gs = [...s].map(ch => [ch, DMF[ch] || DMF[' ']]);
  const dot = (x, y, rr) => `M${(x - rr).toFixed(2)} ${y.toFixed(2)}a${rr.toFixed(2)} ${rr.toFixed(2)} 0 1 0 ${(2 * rr).toFixed(2)} 0a${rr.toFixed(2)} ${rr.toFixed(2)} 0 1 0 ${(-2 * rr).toFixed(2)} 0`;
  let x = 0, on = '', off = '';
  gs.forEach(([ch, g], i) => {
    const w = g[0].length;
    for (let y = 0; y < 7; y++) for (let k = 0; k < w; k++) {
      const cx = (x + k + 0.5) * c, cy = (y + 0.5) * c;
      if (g[y][k] === '1') on += dot(cx, cy, r); else if (o.grid !== false && ch !== ' ' && w > 1) off += dot(cx, cy, r * 0.78);
    }
    x += w + (i < gs.length - 1 ? 1 : 0);
  });
  const W = Math.max(1, x) * c;
  return `<svg class="dm ${o.cls || ''}" width="${W.toFixed(1)}" height="${h}" viewBox="0 0 ${W.toFixed(1)} ${h}" role="img" aria-label="${esc(o.label ?? s)}">${off ? `<path d="${off}" fill="currentColor" opacity=".08"/>` : ''}<path class="dm-on" d="${on}" fill="currentColor"/></svg>`;
}

// ---------- tick gauge: a ring of radial ticks, lit up to pct (over 100% wraps in red) ----------
function tickClr(i, n, pct, cols) {
  const f = (i + 0.5) / n;
  if (pct > 1 && f <= pct - 1) return CLR.bad;
  if (f <= Math.min(1, pct)) return cols[1] ? mix(cols[0], cols[1], f) : cols[0];
  return CLR.off;
}
function gauge(pct, o = {}) {
  const sz = o.size || 220, n = o.n || 60, c = sz / 2, len = o.len || Math.round(sz * 0.09), w = o.w || Math.max(2.4, sz * 0.017);
  const sweep = o.sweep || 360, start = o.start ?? (sweep === 360 ? -90 : 90 + (360 - sweep) / 2), cols = o.colors || [CLR.kcalA, CLR.kcal];
  const r1 = c - w, r0 = r1 - len; let ln = '';
  for (let i = 0; i < n; i++) {
    const a = (start + (sweep === 360 ? i / n : i / (n - 1)) * sweep) * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a), major = o.major && i % o.major === 0;
    const rr0 = major ? r0 - len * 0.35 : r0;
    ln += `<line x1="${(c + rr0 * cs).toFixed(1)}" y1="${(c + rr0 * sn).toFixed(1)}" x2="${(c + r1 * cs).toFixed(1)}" y2="${(c + r1 * sn).toFixed(1)}" stroke="${tickClr(i, n, pct, cols)}"/>`;
  }
  return `<div class="gauge" style="width:${sz}px;height:${sz}px;--gc:${(o.glow || cols[cols.length - 1])}66"><svg ${o.id ? `id="${o.id}"` : ''} width="${sz}" height="${sz}" viewBox="0 0 ${sz} ${sz}" aria-hidden="true" stroke-width="${w.toFixed(1)}" stroke-linecap="round" data-c="${cols.join(',')}">${ln}</svg><div class="gauge-in">${o.inner || ''}</div></div>`;
}
function paintGauge(svg, pct) {
  if (!svg) return; const cols = svg.dataset.c.split(','), ls = svg.querySelectorAll('line'), n = ls.length;
  ls.forEach((l, i) => { const v = tickClr(i, n, pct, cols); if (l.getAttribute('stroke') !== v) l.setAttribute('stroke', v); });
}

// ---------- capsule progress bar with a glowing knob; past the target turns red after a white mark ----------
function capBar(val, target, color, o = {}) {
  const t = target > 0 ? target : 0, v = Math.max(0, val || 0), scale = Math.max(t, v) || 1;
  const fill = Math.min(v, t || v) / scale, over = t && v > t ? (v - t) / scale : 0, tm = t / scale, end = fill + over, flag = o.flag !== false; // flag: false = going past the target is fine
  return `<div class="capbar ${over && flag ? 'over' : ''}${o.cls || ''}" style="--c:${color}" role="img" aria-label="${esc(o.label || '')}"><i class="f" style="width:${(fill * 100).toFixed(2)}%"></i>${over ? `<i class="o ${flag ? '' : 'ok'}" style="left:${(tm * 100).toFixed(2)}%;width:${(over * 100).toFixed(2)}%"></i><i class="tm" style="left:${(tm * 100).toFixed(2)}%"></i>` : ''}${v > 0 ? `<i class="k" style="left:clamp(9px,${(end * 100).toFixed(2)}%,calc(100% - 9px))"></i>` : ''}</div>`;
}

// ---------- seven capsule columns for a week (Mon–Sun); fn(date) -> 0..1, or {v, c} ----------
function weekCols(fn, color, o = {}) {
  const t = today(), ws = o.ws || wkStart(t);
  return `<div class="wcols ${o.cls || ''}" style="--c:${color}">${[0, 1, 2, 3, 4, 5, 6].map(i => {
    const d = addDays(ws, i), r = d > t ? 0 : fn(d), v = typeof r === 'object' ? r.v : r, c = typeof r === 'object' && r.c ? `style="--c:${r.c}"` : '';
    return `<div class="wc ${d === t ? 'now' : ''} ${d > t ? 'fut' : ''}" ${c} title="${DOWL[i]} ${fmtD(d)}"><span class="tr"><i style="height:${(clamp(v || 0, 0, 1) * 100).toFixed(1)}%"></i></span><small>${DOW[i][0]}</small></div>`;
  }).join('')}</div>`;
}

// ---------- range band: lowest to highest in a period, the latest value as a glowing pill ----------
function rangeBand(lo, hi, cur, o = {}) {
  const fmt = o.fmt || (v => f1(v)), span = hi - lo, p = span > 0 ? (cur - lo) / span : 0.5;
  return `<div class="band" style="--c:${o.color || '#fff'}"><div class="band-tr"><span class="band-pill" style="left:clamp(34px,${(p * 100).toFixed(1)}%,calc(100% - 34px))">${o.icon ? ic(o.icon, 'xs fill') : ''}<b class="num">${fmt(cur)}</b></span></div>
    <div class="band-ax num"><span>${ic('down', 'xs')}${fmt(lo)}</span><span class="muted">${esc(o.mid || '')}</span><span>${fmt(hi)}${ic('up', 'xs')}</span></div></div>`;
}

// ---------- half-circle zone gauge (under / on target / over) with a marker ----------
function zoneGauge(ratio, tol, o = {}) {
  const W = o.w || 300, H = W * 0.5, cx = W / 2, cy = H - 6, r = W / 2 - 34, sw = 20, lo = 0.5, hi = 1.5;
  const ang = v => Math.PI + (clamp(v, lo, hi) - lo) / (hi - lo) * Math.PI;
  const pt = (v, rr) => [cx + rr * Math.cos(ang(v)), cy + rr * Math.sin(ang(v))];
  const arc = (a, b, col) => { const [x1, y1] = pt(a, r), [x2, y2] = pt(b, r); return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}A${r} ${r} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${col}" stroke-width="${sw}" fill="none"/>`; };
  const t1 = 1 - tol, t2 = 1 + tol, gap = 0.012;
  let g = arc(lo, t1 - gap, '#16505a') + arc(t1 + gap, t2 - gap, '#38d26a') + arc(t2 + gap, 1.25 - gap, '#7c6a16') + arc(1.25 + gap, hi, '#7a2533');
  // zone edges labelled outside the arc, upright, so they never meet the marker or the centre text
  for (const v of [t1, t2]) { const [x, y] = pt(v, r + sw / 2 + 8), cs = Math.cos(ang(v)); g += `<text x="${x.toFixed(1)}" y="${(y + 2).toFixed(1)}" text-anchor="${cs < -0.15 ? 'end' : cs > 0.15 ? 'start' : 'middle'}" font-size="12" font-weight="600" fill="var(--ink2)">${o.tick ? o.tick(v) : Math.round(v * 100) + '%'}</text>`; }
  if (ratio != null) {
    const a = ang(ratio), [x, y] = pt(ratio, r), dx = Math.cos(a), dy = Math.sin(a);
    g += `<line x1="${(x - dx * (sw / 2 + 5)).toFixed(1)}" y1="${(y - dy * (sw / 2 + 5)).toFixed(1)}" x2="${(x + dx * (sw / 2 + 5)).toFixed(1)}" y2="${(y + dy * (sw / 2 + 5)).toFixed(1)}" stroke="#000" stroke-width="10" stroke-linecap="round"/><line x1="${(x - dx * (sw / 2 + 3)).toFixed(1)}" y1="${(y - dy * (sw / 2 + 3)).toFixed(1)}" x2="${(x + dx * (sw / 2 + 3)).toFixed(1)}" y2="${(y + dy * (sw / 2 + 3)).toFixed(1)}" stroke="#fff" stroke-width="6" stroke-linecap="round"/>`;
  }
  return `<div class="zg"><svg viewBox="0 0 ${W} ${H.toFixed(0)}" width="100%" role="img" aria-label="${esc(o.label || '')}">${g}</svg><div class="zg-in">${o.inner || ''}</div></div>`;
}

// ---------- rounded-rectangle frame whose outline shows progress (starts top centre, clockwise) ----------
function rrPath(W, H, r, i) {
  const x0 = i, y0 = i, x1 = W - i, y1 = H - i; r = Math.max(0, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2));
  return `M${W / 2} ${y0}H${x1 - r}A${r} ${r} 0 0 1 ${x1} ${y0 + r}V${y1 - r}A${r} ${r} 0 0 1 ${x1 - r} ${y1}H${x0 + r}A${r} ${r} 0 0 1 ${x0} ${y1 - r}V${y0 + r}A${r} ${r} 0 0 1 ${x0 + r} ${y0}Z`;
}
const frameSvg = (id, cls = '', r = '') => `<svg class="frame ${cls}" ${id ? `id="${id}"` : ''} ${r ? `data-r="${r}"` : ''} aria-hidden="true"><path class="bg"/><path class="fg" pathLength="100"/></svg>`;
function fitFrame(svg, pct, r) {
  if (!svg) return; const p = svg.parentElement, W = p.offsetWidth, H = p.offsetHeight; if (!W || !H) return;
  const sw = parseFloat(getComputedStyle(svg).getPropertyValue('--fw')) || 3, d = rrPath(W, H, r ?? (svg.dataset.r ? +svg.dataset.r : H / 2), sw / 2);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', W); svg.setAttribute('height', H);
  svg.querySelectorAll('path').forEach(x => x.setAttribute('d', d));
  if (pct != null) setFrame(svg, pct);
}
function setFrame(svg, pct) { const fg = svg?.querySelector('.fg'); if (fg) fg.setAttribute('stroke-dasharray', `${(clamp(pct, 0, 1) * 100).toFixed(2)} 200`); }

// ---------- smooth line through points without overshoot (monotone cubic) ----------
function monoPath(P) {
  const n = P.length, q = v => v.toFixed(1); if (!n) return '';
  if (n === 1) return `M${q(P[0][0])} ${q(P[0][1])}`;
  if (n === 2) return `M${q(P[0][0])} ${q(P[0][1])}L${q(P[1][0])} ${q(P[1][1])}`;
  const dx = [], m = [], t = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = P[i + 1][0] - P[i][0]; m[i] = dx[i] ? (P[i + 1][1] - P[i][1]) / dx[i] : 0; }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (!m[i]) { t[i] = 0; t[i + 1] = 0; continue; }
    const a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
  }
  let d = `M${q(P[0][0])} ${q(P[0][1])}`;
  for (let i = 0; i < n - 1; i++) { const h = dx[i] / 3; d += `C${q(P[i][0] + h)} ${q(P[i][1] + t[i] * h)} ${q(P[i + 1][0] - h)} ${q(P[i + 1][1] - t[i + 1] * h)} ${q(P[i + 1][0])} ${q(P[i + 1][1])}`; }
  return d;
}

// ---------- sparkline: area with a glow on the latest point ----------
let SPK = 0;
function spark(pts, o = {}) {
  const W = o.w || 160, H = o.h || 56, pad = o.pad ?? 6, color = o.color || '#fff', id = 'sp' + (++SPK);
  if (!pts.length) return `<svg class="spark" viewBox="0 0 ${W} ${H}" aria-hidden="true"><line x1="${pad}" x2="${W - pad}" y1="${H - pad}" y2="${H - pad}" stroke="#2a2a2f" stroke-dasharray="2 4"/></svg>`;
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs);
  let lo = Math.min(...ys), hi = Math.max(...ys); if (hi - lo < 1e-9) { lo -= 1; hi += 1; } const pd = (hi - lo) * 0.12; lo -= pd; hi += pd;
  const X = x => x1 > x0 ? pad + (x - x0) / (x1 - x0) * (W - pad * 2) : W / 2, Y = y => pad + (1 - (y - lo) / (hi - lo)) * (H - pad * 2);
  const P = pts.map(p => [X(p.x), Y(p.y)]), line = monoPath(P), last = P[P.length - 1];
  const area = P.length > 1 ? `<path d="${line}L${P[P.length - 1][0].toFixed(1)} ${H}L${P[0][0].toFixed(1)} ${H}Z" fill="url(#${id})"/>` : '';
  const dots = o.dots !== false && P.length <= 14 ? P.slice(0, -1).map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.2" fill="#0c0c0e" stroke="${color}" stroke-width="1.4"/>`).join('') : '';
  return `<svg class="spark ${o.cls || ''}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".38"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>${area}${P.length > 1 ? `<path d="${line}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` : ''}${dots}<circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="7" fill="${color}" opacity=".22"/><circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="3.4" fill="${color}"/></svg>`;
}

// small helpers for the look
const capLbl = (txt, color, extra = '') => `<span class="clbl" ${color ? `style="color:${color}"` : ''}>${extra}${esc(txt)}</span>`;
const mdot = color => `<i class="mdot" style="background:${color}"></i>`;
// P/C/F share of energy as a thin three-part bar
function macroSplit(p, c, fat) {
  const e = p * 4 + c * 4 + fat * 9; if (!(e > 0)) return '';
  return `<span class="msplit" aria-hidden="true"><i style="flex:${p * 4 / e};background:${CLR.p}"></i><i style="flex:${c * 4 / e};background:${CLR.c}"></i><i style="flex:${fat * 9 / e};background:${CLR.fat}"></i></span>`;
}
const macroTxt = (p, c, fat) => `<span class="mtx num">${mdot(CLR.p)}P ${r0(p)}<span class="sep"></span>${mdot(CLR.c)}C ${r0(c)}<span class="sep"></span>${mdot(CLR.fat)}F ${r0(fat)}</span>`;
