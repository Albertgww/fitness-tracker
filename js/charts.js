'use strict';
/* Fitness tracker · SVG time charts, drawn at their container's width.
   Hover (mouse) or touch-and-slide (finger) shows a crosshair and the values. */

function niceTicks(lo, hi, n = 4) {
  if (!(hi > lo)) hi = lo + 1;
  const raw = (hi - lo) / n, mag = 10 ** Math.floor(Math.log10(raw)), f = raw / mag;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
  const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step, t = [];
  for (let v = a; v <= b + step * 1e-6; v += step) t.push(rnd(v, 6));
  return t.length > 1 ? t : [a, a + step];
}
function xLabel(x, span) {
  const d = dfrom(x), m = MONTHS[+d.slice(5, 7) - 1].slice(0, 3);
  if (span <= 120) return fmtDs(d);
  return span <= 400 ? m : `${m} ${d.slice(0, 4)}`;
}
// bar anchored to the baseline with a rounded data end
function barPath(x, y, w, y0, fill, rad = 4) {
  const h = y0 - y; if (h <= 0.5) return '';
  const r = Math.min(rad, w / 2, h);
  return `<path d="M${x.toFixed(1)} ${y0.toFixed(1)}V${(y + r).toFixed(1)}Q${x.toFixed(1)} ${y.toFixed(1)} ${(x + r).toFixed(1)} ${y.toFixed(1)}H${(x + w - r).toFixed(1)}Q${(x + w).toFixed(1)} ${y.toFixed(1)} ${(x + w).toFixed(1)} ${(y + r).toFixed(1)}V${y0.toFixed(1)}Z" fill="${fill}"/>`;
}
// spec: { x0, x1 (day numbers), bin (days per slot), bars:[{x,y,color}], stacks:[{x,parts:[{y,color}]}],
//         areas:[{pts:[{x,y}],color}], lines:[{pts,color,end}], dots:[{pts,color,r}], ref:[{x,y}], zero, yFmt, xs:[x...], tip(x)->html, label, empty }
function mountChart(id, spec) { UI.after.push(() => attachChart(document.getElementById(id), spec, UI.ros)); }
function attachChart(el, spec, bag) {
  if (!el) return;
  el._spec = spec;
  const ro = new ResizeObserver(() => drawChart(el)); ro.observe(el); if (bag) bag.push(ro);
  if (!el._bound) bindChart(el);
}
let CHID = 0;
function drawChart(el) {
  const sp = el._spec, W = el.clientWidth, H = el.clientHeight || 190; if (!sp || !W) return;
  const vals = [];
  (sp.bars || []).forEach(b => vals.push(b.y));
  (sp.stacks || []).forEach(s => vals.push(sum(s.parts, p => p.y)));
  (sp.lines || []).forEach(l => l.pts.forEach(p => vals.push(p.y)));
  (sp.areas || []).forEach(l => l.pts.forEach(p => vals.push(p.y)));
  (sp.dots || []).forEach(d => d.pts.forEach(p => vals.push(p.y)));
  (sp.ref || []).forEach(r => vals.push(r.y));
  if (!vals.length) { el.innerHTML = `<div class="empty-state">${sp.empty || 'Nothing logged in this range yet'}</div>`; el._geo = null; return; }
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (sp.zero) lo = 0; else { const p = (hi - lo) * 0.2 || Math.max(1, Math.abs(hi) * 0.02); lo -= p; hi += p; }
  const ticks = niceTicks(lo, hi, 4); lo = ticks[0]; hi = ticks[ticks.length - 1];
  const fy = sp.yFmt || (v => String(v));
  const L = Math.max(...ticks.map(t => fy(t).length)) * 6.6 + 12, R = 8, T = 10, B = 24;
  const pw = Math.max(10, W - L - R), ph = H - T - B, bin = sp.bin || 1, span = sp.x1 - sp.x0 + 1;
  const X = x => L + ((x - sp.x0) + bin / 2) / span * pw;
  const Y = v => T + ph - (v - lo) / (hi - lo) * ph;
  const slotW = pw * bin / span, bw = Math.max(2, Math.min(22, slotW * 0.6)), y0 = Y(lo), uid0 = 'c' + (++CHID);
  let defs = '', g = '';
  const grads = new Map();
  const grad = (c, a = 1, b = 0.35) => { const k = `${c}|${a}|${b}`; if (!grads.has(k)) { const id = `${uid0}g${grads.size}`; grads.set(k, id); defs += `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity="${a}"/><stop offset="1" stop-color="${c}" stop-opacity="${b}"/></linearGradient>`; } return `url(#${grads.get(k)})`; };
  for (const t of ticks) g += `<line x1="${L}" x2="${W - R}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}" stroke="#fff" stroke-opacity="${t === lo && sp.zero ? '.14' : '.07'}" ${t === lo && sp.zero ? '' : 'stroke-dasharray="2 5"'}/><text x="${L - 8}" y="${(Y(t) + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="var(--ink3)">${fy(t)}</text>`;
  const nx = Math.max(2, Math.min(5, Math.floor(pw / 72)));
  for (let i = 0; i < nx; i++) {
    const x = Math.round(sp.x0 + (span - 1) * i / (nx - 1)), px = L + ((x - sp.x0) + 0.5) / span * pw;
    g += `<text x="${px.toFixed(1)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === nx - 1 ? 'end' : 'middle'}" font-size="11" fill="var(--ink3)">${xLabel(x, span)}</text>`;
  }
  for (const b of sp.bars || []) g += barPath(X(b.x) - bw / 2, Y(b.y), bw, y0, grad(b.color || '#fff'), Math.min(6, bw / 2));
  for (const s of sp.stacks || []) {
    let yb = y0; const parts = s.parts.filter(p => p.y > 0);
    parts.forEach((p, i) => {
      const h = p.y / (hi - lo) * ph, top = yb - h, x = X(s.x) - bw / 2;
      if (i === parts.length - 1) g += barPath(x, top, bw, yb, p.color);
      else if (h > 2.5) g += `<rect x="${x.toFixed(1)}" y="${(top + 2).toFixed(1)}" width="${bw.toFixed(1)}" height="${(h - 2).toFixed(1)}" fill="${p.color}"/>`;
      yb = top;
    });
  }
  if (sp.ref && sp.ref.length) {
    let d = '', prev = null;
    for (const r of sp.ref) {
      const a = X(r.x) - slotW / 2, b = X(r.x) + slotW / 2, y = Y(r.y).toFixed(1);
      d += (prev && prev.x === r.x - bin) ? `L${a.toFixed(1)} ${y}H${b.toFixed(1)}` : `M${a.toFixed(1)} ${y}H${b.toFixed(1)}`;
      prev = r;
    }
    g += `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.5" stroke-dasharray="5 4" stroke-linejoin="round"/>`;
  }
  let focus = null;
  for (const a of sp.areas || []) {
    if (!a.pts.length) continue;
    const P = a.pts.map(p => [X(p.x), Y(p.y)]), line = monoPath(P), c = a.color;
    if (P.length > 1) g += `<path d="${line}L${P[P.length - 1][0].toFixed(1)} ${y0.toFixed(1)}L${P[0][0].toFixed(1)} ${y0.toFixed(1)}Z" fill="${grad(c, 0.34, 0)}"/><path d="${line}" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (a.dots !== false && P.length <= 40) g += P.slice(0, -1).map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2" fill="#0d0d0f" stroke="${c}" stroke-width="1.8"/>`).join('');
    const [lx, ly] = P[P.length - 1];
    g += `<circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="10" fill="${c}" opacity=".2"/><circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="4.6" fill="${c}" stroke="#0d0d0f" stroke-width="2"/>`;
    if (!focus) focus = { m: new Map(a.pts.map((p, i) => [p.x, P[i][1]])), c };
  }
  for (const l of sp.lines || []) {
    if (!l.pts.length) continue;
    const P = l.pts.map(p => [X(p.x), Y(p.y)]);
    g += `<path d="${l.smooth ? monoPath(P) : P.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')}" fill="none" stroke="${l.color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`;
    if (l.end) { const [x, y] = P[P.length - 1]; g += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="10" fill="${l.color}" opacity=".2"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.6" fill="${l.color}" stroke="#0d0d0f" stroke-width="2"/>`; }
    if (!focus) focus = { m: new Map(l.pts.map((p, i) => [p.x, P[i][1]])), c: l.color };
  }
  for (const d of sp.dots || []) for (const p of d.pts) g += `<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="${d.r || 4}" fill="${d.color}" ${d.ring === false ? '' : 'stroke="#0d0d0f" stroke-width="1.5"'}/>`;
  el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(sp.label || 'Chart')}"><defs>${defs}</defs>${g}<line class="xh" x1="0" x2="0" y1="${T}" y2="${T + ph}" stroke="#fff" stroke-opacity=".45" stroke-dasharray="3 3" visibility="hidden"/><circle class="hl" r="6" fill="#0d0d0f" stroke="#fff" stroke-width="2.5" visibility="hidden"/></svg><div class="tip" hidden></div>`;
  el._geo = { X, L, W, pw, span, bin, focus };
}
function bindChart(el) {
  el._bound = 1;
  const show = e => {
    const sp = el._spec, g = el._geo; if (!sp || !g || !sp.xs || !sp.xs.length || !sp.tip) return;
    const r = el.getBoundingClientRect(), xv = sp.x0 + (e.clientX - r.left - g.L) / g.pw * g.span - g.bin / 2;
    let best = null, bd = Infinity; for (const x of sp.xs) { const d = Math.abs(x - xv); if (d < bd) { bd = d; best = x; } }
    if (best == null) return;
    const cx = g.X(best), xh = el.querySelector('.xh'), tip = el.querySelector('.tip'), hl = el.querySelector('.hl');
    if (!xh || !tip) return;
    xh.setAttribute('x1', cx); xh.setAttribute('x2', cx); xh.setAttribute('visibility', 'visible');
    const fy = g.focus?.m.get(best);
    if (hl && fy != null) { hl.setAttribute('cx', cx); hl.setAttribute('cy', fy); hl.setAttribute('stroke', g.focus.c); hl.setAttribute('visibility', 'visible'); } else hl?.setAttribute('visibility', 'hidden');
    tip.innerHTML = sp.tip(best); tip.hidden = false;
    const tw = tip.offsetWidth; tip.style.left = clamp(cx - tw / 2, 0, Math.max(0, g.W - tw)) + 'px';
  };
  const hide = () => { el.querySelector('.tip')?.setAttribute('hidden', ''); el.querySelector('.xh')?.setAttribute('visibility', 'hidden'); el.querySelector('.hl')?.setAttribute('visibility', 'hidden'); };
  el._hide = hide;
  el.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.buttons) show(e); });
  el.addEventListener('pointerdown', show);
  el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hide(); });
}
document.addEventListener('pointerdown', e => { if (!e.target.closest('.chart')) $$('.chart').forEach(c => c._hide && c._hide()); });
const tipRow = (label, val, sw = '') => `<div>${sw ? `<i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${sw};margin-right:6px"></i>` : ''}${label} <b>${val}</b></div>`;
