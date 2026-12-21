'use strict';
/* Fitness tracker · core: helpers, dates, units, icons, storage, state, seed data.
   All data lives on this device. Weights are stored in kg and food amounts in grams;
   units are converted only for display. */

const A = {}, I = {}, C = {}; // click actions, input handlers, change handlers (event delegation)

// ---------- helpers ----------
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sum = (arr, f = x => x) => arr.reduce((s, x) => s + (+f(x) || 0), 0);
const num = v => (v == null || String(v).trim() === '') ? NaN : parseFloat(String(v).replace(',', '.').replace(/\s/g, ''));
const rnd = (v, d = 0) => { const p = 10 ** d; return Math.round(v * p) / p; };
const r0 = v => Math.round(v || 0);
const r1 = v => rnd(v || 0, 1);
const nstr = (v, d = 2) => Number.isFinite(v) ? String(rnd(v, d)) : '';
const clone = o => JSON.parse(JSON.stringify(o));
const plural = (n, a, b = a + 's') => `${n} ${_t(n === 1 ? a : b)}`;

// ---------- dates (local, 'YYYY-MM-DD'; week starts Monday) ----------
const pad = n => String(n).padStart(2, '0');
const dstr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => dstr(new Date());
const dnum = s => { const [y, m, d] = s.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
const dfrom = n => { const d = new Date(n * 864e5); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const addDays = (s, n) => dfrom(dnum(s) + n);
const dow = s => ((dnum(s) + 3) % 7 + 7) % 7; // 0 = Monday
const wkStart = s => addDays(s, -dow(s));
const dparse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const minD = (a, b) => a < b ? a : b;
const maxD = (a, b) => a > b ? a : b;
const DOW = tl(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
const DOWL = tl(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);
const MONTHS = tl(['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']);
const fmtD = s => s ? `${s.slice(8, 10)}.${s.slice(5, 7)}.${s.slice(0, 4)}` : '';
const fmtDs = s => `${s.slice(8, 10)}.${s.slice(5, 7)}.`;
const fmtHM = ts => { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const fmtClock = sec => { sec = Math.max(0, Math.round(sec)); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`; };
const fmtMin = sec => { const m = Math.round(sec / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
const dayLabel = s => { const t = today(); if (s === t) return _t('Today'); if (s === addDays(t, -1)) return _t('Yesterday'); if (s === addDays(t, 1)) return _t('Tomorrow'); return `${DOW[dow(s)]} ${fmtDs(s)}`; };
const longDate = s => `${DOWL[dow(s)]}, ${fmtD(s)}`;
const parseDateIn = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : null;

// ---------- units ----------
const LB = 0.45359237, OZ = 28.349523125;
const bwU = () => S.set.bwUnit;
const liftU = () => S.set.splitUnits ? S.set.liftUnit : S.set.bwUnit;
const foodU = () => S.set.foodUnit;
const bwOut = kg => bwU() === 'lb' ? kg / LB : kg;
const bwIn = v => bwU() === 'lb' ? v * LB : v;
const fmtBw = kg => Number.isFinite(kg) ? bwOut(kg).toFixed(1) : '–';
// lifts: nearest 0.5 kg / 1 lb, but keep quarter steps people actually load (e.g. 81.25 kg, 47.5 lb)
function liftRound(v, u) { const q = Math.round(v * 4) / 4; if (Math.abs(v - q) < 0.006) return q; return u === 'kg' ? Math.round(v * 2) / 2 : Math.round(v); }
const liftOut = kg => liftRound(liftU() === 'lb' ? kg / LB : kg, liftU());
const liftIn = v => liftU() === 'lb' ? v * LB : v;
const fmtLift = kg => (kg == null || !Number.isFinite(kg)) ? '' : String(+liftOut(kg).toFixed(2));
const stepLift = () => liftU() === 'lb' ? (S.set.stepLb || 5) : (S.set.stepKg || 2.5);
function fmtVol(kg) { const u = liftU(), v = u === 'lb' ? kg / LB : kg; if (u === 'kg' && v >= 1000) return `${rnd(v / 1000, 1)} t`; if (u === 'lb' && v >= 10000) return `${rnd(v / 1000, 1)}k lb`; return `${Math.round(v)} ${u}`; }
// grams per bodyweight can be set per kg or per lb, whatever unit the scale uses; targets are stored per kg
const pbU = () => S.set.pbUnit === 'lb' || S.set.pbUnit === 'kg' ? S.set.pbUnit : bwU();
const perBwU = () => pbU() === 'lb' ? 'g/lb' : 'g/kg';
const perBwOut = gpk => pbU() === 'lb' ? gpk * LB : gpk; // g per kg -> g per lb
const perBwIn = v => pbU() === 'lb' ? v / LB : v;
const fmtPbW = kg => `${(pbU() === 'lb' ? kg / LB : kg).toFixed(1)} ${pbU()}`; // the weight a per-bodyweight target is multiplied by
const gOut = g => foodU() === 'oz' ? g / OZ : g;
const gIn = v => foodU() === 'oz' ? v * OZ : v;
const fmtG = g => foodU() === 'oz' ? `${rnd(g / OZ, 1)} oz` : `${Math.round(g)} g`;

// ---------- icons (inline SVG, 24px grid) ----------
const ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', check: '<path d="M20 6 9 17l-5-5"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>',
  spark: '<path d="M11 3c.7 4.4 2.6 6.3 7 7-4.4.7-6.3 2.6-7 7-.7-4.4-2.6-6.3-7-7 4.4-.7 6.3-2.6 7-7z"/><path d="M19 15c.3 1.6 1 2.3 2.6 2.6-1.6.3-2.3 1-2.6 2.6-.3-1.6-1-2.3-2.6-2.6 1.6-.3 2.3-1 2.6-2.6z"/>',
  chevL: '<path d="m15 18-6-6 6-6"/>', chevR: '<path d="m9 18 6-6-6-6"/>', chevD: '<path d="m6 9 6 6 6-6"/>', chevU: '<path d="m18 15-6-6-6 6"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  star: '<path d="M12 2.8l2.85 5.95 6.55.8-4.83 4.5 1.25 6.5L12 17.4l-5.82 3.15 1.25-6.5L2.6 9.55l6.55-.8z"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5"/><path d="M9 2h6"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  copy: '<rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  repeat: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  cycle: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/>',
  zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>', camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>', barcode: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7.5 8v8M11 8v8M14 8v8M16.5 8v8"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  scale: '<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M8.5 10a4 4 0 0 1 7 0"/><path d="m12 10 1.6-2.2"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  note: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 13h8M8 17h5"/>',
  chart: '<path d="M4 20h16"/><path d="m4 15 5-5 4 3 7-8"/>',
  up: '<path d="M12 19V5M5 12l7-7 7 7"/>', down: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
  download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>', upload: '<path d="M12 21V9"/><path d="m7 14 5-5 5 5"/><path d="M5 3h14"/>',
  share: '<path d="M12 3v13"/><path d="m7 8 5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>', help: '<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
  play: '<path d="M7 4v16l13-8z"/>', warn: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  dumbbell: '<rect x="5" y="6" width="3.2" height="12" rx="1"/><rect x="15.8" y="6" width="3.2" height="12" rx="1"/><path d="M2.5 9.5v5M21.5 9.5v5M8.2 12h7.6"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  checks: '<path d="M18 6 7 17l-5-5"/><path d="m22 10-7.5 7.5L13 16"/>', apple: '<path d="M12 20.94c1.5 0 2.75 1.06 4 1.06 3 0 6-8 6-12.22A4.91 4.91 0 0 0 17 5c-2.22 0-4 1.44-5 2-1-.56-2.78-2-5-2a4.9 4.9 0 0 0-5 4.78C2 14 5 22 8 22c1.25 0 2.5-1.06 4-1.06Z"/><path d="M10 2c1 .5 2 2 2 5"/>'
};
const ic = (n, c = '') => `<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;

// ---------- state ----------
const S = { set: null, active: null, timer: null, meta: {}, foods: [], entries: [], weights: [], exercises: [], templates: [], workouts: [], days: {} };
const ARR = ['foods', 'entries', 'weights', 'exercises', 'templates', 'workouts'];
const STORES = { kv: 'k', foods: 'id', entries: 'id', weights: 'date', exercises: 'id', templates: 'id', workouts: 'id', days: 'date' };
let VER = 1; // bumped on every data change; invalidates memoised calculations
function memo(fn) { let v = -1, val; return () => { if (v !== VER) { val = fn(); v = VER; } return val; }; }
function memoKey(fn) { let v = -1, m = new Map(); return k => { if (v !== VER) { m = new Map(); v = VER; } if (!m.has(k)) m.set(k, fn(k)); return m.get(k); }; }
const IN_FRAME = (() => { try { return window.self !== window.top; } catch { return true; } })();

// ---------- storage: IndexedDB, then localStorage, then memory ----------
function openIDB() {
  return new Promise((res, rej) => {
    if (!('indexedDB' in window) || !indexedDB) return rej(new Error('no indexedDB'));
    const rq = indexedDB.open('fitness-tracker', 1);
    rq.onupgradeneeded = () => { const db = rq.result; for (const s in STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: STORES[s] }); };
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => rej(rq.error);
    rq.onblocked = () => rej(new Error('blocked'));
  });
}
function collection(store) {
  if (store === 'kv') return [{ k: 'settings', v: S.set }, { k: 'active', v: S.active }, { k: 'timer', v: S.timer }, { k: 'meta', v: S.meta }];
  if (store === 'days') return Object.values(S.days);
  return S[store];
}
function storeErr(e) { console.warn('storage', e); if (!storeErr.shown) { storeErr.shown = 1; try { toast(_t('Could not save to this device’s storage')); } catch { /* ui not ready */ } } }
const Store = {
  kind: 'memory', db: null, lsT: {},
  async init() {
    try { this.db = await Promise.race([openIDB(), new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 3000))]); this.kind = 'idb'; return; } catch (e) { console.warn('IndexedDB unavailable', e); }
    try { localStorage.setItem('ft-test', '1'); localStorage.removeItem('ft-test'); this.kind = 'ls'; } catch { this.kind = 'memory'; }
  },
  async loadAll() {
    const out = {}; for (const s in STORES) out[s] = [];
    if (this.kind === 'idb') {
      await new Promise((res, rej) => {
        const tx = this.db.transaction(Object.keys(STORES), 'readonly');
        for (const s in STORES) { const rq = tx.objectStore(s).getAll(); rq.onsuccess = () => { out[s] = rq.result || []; }; }
        tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error);
      });
    } else if (this.kind === 'ls') {
      for (const s in STORES) { try { out[s] = JSON.parse(localStorage.getItem('ft-' + s) || '[]'); } catch { out[s] = []; } }
    }
    return out;
  },
  put(store, rec) {
    if (this.kind === 'idb') { try { const tx = this.db.transaction(store, 'readwrite'); tx.objectStore(store).put(rec); tx.onerror = () => storeErr(tx.error); } catch (e) { storeErr(e); } }
    else if (this.kind === 'ls') this.lsFlush(store);
  },
  del(store, key) {
    if (this.kind === 'idb') { try { const tx = this.db.transaction(store, 'readwrite'); tx.objectStore(store).delete(key); tx.onerror = () => storeErr(tx.error); } catch (e) { storeErr(e); } }
    else if (this.kind === 'ls') this.lsFlush(store);
  },
  lsFlush(store, now) {
    clearTimeout(this.lsT[store]);
    const go = () => { try { localStorage.setItem('ft-' + store, JSON.stringify(collection(store))); } catch (e) { storeErr(e); } };
    if (now) go(); else this.lsT[store] = setTimeout(go, 150);
  },
  flush() { if (this.kind === 'ls') for (const s in STORES) if (this.lsT[s]) this.lsFlush(s, true); },
  async replaceAll() {
    if (this.kind === 'idb') {
      await new Promise((res, rej) => {
        const tx = this.db.transaction(Object.keys(STORES), 'readwrite');
        for (const s in STORES) { const os = tx.objectStore(s); os.clear(); for (const r of collection(s)) os.put(r); }
        tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error);
      });
    } else if (this.kind === 'ls') for (const s in STORES) this.lsFlush(s, true);
  }
};
function hydrate(d) {
  for (const s of ARR) S[s] = Array.isArray(d[s]) ? d[s] : [];
  S.days = {}; for (const r of d.days || []) if (r && r.date) S.days[r.date] = r;
  const kv = Object.fromEntries((d.kv || []).map(r => [r.k, r.v]));
  S.set = kv.settings || null; S.active = kv.active || null; S.timer = kv.timer || null; S.meta = kv.meta || {};
  VER++;
}
function put(store, rec) {
  VER++;
  if (store === 'days') S.days[rec.date] = rec;
  else { const k = STORES[store], a = S[store], i = a.findIndex(x => x[k] === rec[k]); if (i >= 0) a[i] = rec; else a.push(rec); }
  Store.put(store, rec);
}
function del(store, key) {
  VER++;
  if (store === 'days') delete S.days[key];
  else { const k = STORES[store]; S[store] = S[store].filter(x => x[k] !== key); }
  Store.del(store, key);
}
const KVMAP = { settings: 'set', active: 'active', timer: 'timer', meta: 'meta' };
function putKV(k, v) { VER++; S[KVMAP[k]] = v; Store.put('kv', { k, v }); }
const saveSet = () => putKV('settings', S.set);
const saveMeta = () => putKV('meta', S.meta);
const exMap = memo(() => new Map(S.exercises.map(e => [e.id, e])));
const foodMap = memo(() => new Map(S.foods.map(f => [f.id, f])));
const exName = id => exMap().get(id)?.name || _t('Exercise');

// ---------- defaults ----------
const MUSCLES = ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Forearms', 'Core', 'Quads', 'Hamstrings', 'Glutes', 'Adductors', 'Calves', 'Full body', 'Cardio'];
const LOWER = new Set(['Quads', 'Hamstrings', 'Glutes', 'Adductors', 'Calves']);
const EXTYPES = tl({ wr: 'Weight + reps', bw: 'Bodyweight + reps', time: 'Time', dist: 'Distance' });
// Names that are stored in English and shown in the chosen language: the four first meals while they keep their name,
// a quick add without a label, a gym-day check-in, and the usual serving names. Anything you typed yourself stays as it is.
const SLOT_DEF = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snacks: 'Snacks' };
const slotN = s => SLOT_DEF[s.id] === s.name ? _t(s.name) : s.name;
const QUICK = 'Quick add', GYM = 'Gym day';
const entN = e => e.name === QUICK ? _t(QUICK) : e.name;
const wName = w => w.quick && w.name === GYM ? _t(GYM) : w.name;
const SRV_KNOWN = new Set(['serving', 'portion', 'whole', 'unit', 'egg', 'banana', 'scoop', 'tbsp', '2 tbsp', 'slice']);
const srvN = n => SRV_KNOWN.has(n) ? _t(n) : n;
const defMacros = c => ({ kcalMode: 'macros', kcal: 2500, p: { mode: 'perkg', v: 2.0 }, fat: { mode: 'perkg', v: 0.9 }, c: { mode: 'perkg', v: c } });
const defTargetCfg = () => ({ ref: 'avg7', fixedKg: 80, split: false, train: defMacros(3.5), rest: defMacros(2.5) });
function defaultSettings() {
  return {
    v: 1, lang: 'en', bwUnit: 'kg', liftUnit: 'kg', splitUnits: false, foodUnit: 'g', pbUnit: null, stepKg: 2.5, stepLb: 5,
    restDefault: 180, restSound: true, restVibrate: true, showRpe: false, keepAwake: true,
    weeklyGoal: 5, nutTol: 10, protMin: 90, nutWeekGoal: 5, manualKg: 80,
    slots: Object.entries(SLOT_DEF).map(([id, name]) => ({ id, name })),
    targetHistory: [{ from: '2000-01-01', cfg: defTargetCfg() }]
  };
}
function migrate() {
  const d = defaultSettings();
  S.set = Object.assign(d, S.set || {});
  if (!Array.isArray(S.set.targetHistory) || !S.set.targetHistory.length) S.set.targetHistory = d.targetHistory;
  S.set.targetHistory.sort((a, b) => a.from < b.from ? -1 : 1);
  if (!Array.isArray(S.set.slots) || !S.set.slots.length) S.set.slots = d.slots;
  if (!S.meta) S.meta = {};
  // v2.1: the default rest became 3:00; move installs still on the old 2:00 default, once
  if (!S.meta.rest3) { if (S.set.restDefault === 120) { S.set.restDefault = 180; saveSet(); } S.meta.rest3 = 1; saveMeta(); }
  // v2.3: the 5-day plan becomes the default, once; a weekly goal still on the old default 3 follows the plan's 5 days
  if (!S.meta.plan5) { if (S.set.weeklyGoal === 3) { S.set.weeklyGoal = 5; saveSet(); } S.meta.plan5 = 1; saveMeta(); }
  if ((S.meta.planV || 0) < PLAN_V) { addPlan(); S.meta.planV = PLAN_V; saveMeta(); }
  // v35: foods saved in the food editor get a check (chk, see foodChk in js/food.js). Older foods do not say where
  // they came from, so once, each food of your own gets it, but no example, and no scanned product a meal photo
  // saved without the editor: one with a barcode whose first entry came from a meal photo, or that has no entry.
  if (!S.meta.chk) {
    const first = new Map();
    for (const e of S.entries) if (e.foodId) { const x = first.get(e.foodId); if (!x || (e.ts || 0) < (x.ts || 0)) first.set(e.foodId, e); }
    for (const f of S.foods) {
      if (f.kind === 'recipe' || f.seed || f.chk) continue;
      const e = first.get(f.id); if (f.barcode && (!e || e.src === 'photo')) continue;
      put('foods', { ...f, chk: 1 });
    }
    S.meta.chk = 1; saveMeta();
  }
}

// ---------- nutrition basics ----------
const gPerServ = f => f.unit === 'g' ? f.serving : (f.gPerUnit || null);
function scaleFood(f, amt, mode) {
  let k;
  if (mode === 'srv') k = amt;
  else { const g = gPerServ(f); if (!g) return null; k = amt / g; }
  if (!Number.isFinite(k)) return null;
  return { kcal: (f.kcal || 0) * k, p: (f.p || 0) * k, c: (f.c || 0) * k, fat: (f.fat || 0) * k, fib: (f.fib || 0) * k };
}
const amtGrams = (f, amt, mode) => mode === 'g' ? amt : (gPerServ(f) ? amt * gPerServ(f) : null);
function buildRecipe(r) {
  const t = { kcal: 0, p: 0, c: 0, fat: 0, fib: 0 }; let g = 0;
  for (const it of r.items) {
    const f = foodMap().get(it.foodId) || it.snap; if (!f) continue;
    const n = scaleFood(f, it.amt, it.mode); if (n) for (const k in t) t[k] += n[k];
    g += amtGrams(f, it.amt, it.mode) || 0;
  }
  const total = r.totalG > 0 ? r.totalG : (g || 1), portions = r.portions > 0 ? r.portions : 1;
  const out = { ...r, kind: 'recipe', unit: 'g', serving: total / portions, servingName: portions > 1 ? 'portion' : 'whole', totalG: total, rawG: g, portions, totals: t };
  for (const k in t) out[k] = t[k] / portions;
  return out;
}
function makeEntry(f, amt, mode, date, slot) {
  const n = scaleFood(f, amt, mode) || { kcal: 0, p: 0, c: 0, fat: 0, fib: 0 };
  return { id: uid(), date, slot, foodId: f.logged ? null : f.id || null, name: f.name, amt, mode, kcal: r1(n.kcal), p: r1(n.p), c: r1(n.c), fat: r1(n.fat), fib: r1(n.fib), ts: Date.now() };
}

// ---------- seed data (examples are tagged and easy to delete) ----------
const SEED_EX = [
  ['squat', 'Squat', 'Quads', 'wr', 'lower'], ['front-squat', 'Front squat', 'Quads', 'wr', 'lower'],
  ['bench', 'Bench press', 'Chest', 'wr', 'upper'], ['incline-bench', 'Incline bench press', 'Chest', 'wr', 'upper'],
  ['db-bench', 'Dumbbell bench press', 'Chest', 'wr', 'upper'], ['deadlift', 'Deadlift', 'Back', 'wr', 'lower'],
  ['rdl', 'Romanian deadlift', 'Hamstrings', 'wr', 'lower'], ['ohp', 'Overhead press', 'Shoulders', 'wr', 'upper'],
  ['row', 'Barbell row', 'Back', 'wr', 'upper'], ['pullup', 'Pull-up', 'Back', 'bw', 'upper'], ['chinup', 'Chin-up', 'Back', 'bw', 'upper'],
  ['lat-pulldown', 'Lat pulldown', 'Back', 'wr', 'upper'], ['cable-row', 'Seated cable row', 'Back', 'wr', 'upper'],
  ['dip', 'Dip', 'Triceps', 'bw', 'upper'], ['pushup', 'Push-up', 'Chest', 'bw', 'upper'], ['leg-press', 'Leg press', 'Quads', 'wr', 'lower'],
  ['lunge', 'Walking lunge', 'Quads', 'wr', 'lower'], ['leg-curl', 'Leg curl', 'Hamstrings', 'wr', 'lower'],
  ['leg-ext', 'Leg extension', 'Quads', 'wr', 'lower'], ['hip-thrust', 'Hip thrust', 'Glutes', 'wr', 'lower'],
  ['calf-raise', 'Calf raise', 'Calves', 'wr', 'lower'], ['lat-raise', 'Lateral raise', 'Shoulders', 'wr', 'upper'],
  ['face-pull', 'Face pull', 'Shoulders', 'wr', 'upper'], ['curl', 'Biceps curl', 'Biceps', 'wr', 'upper'],
  ['hammer-curl', 'Hammer curl', 'Biceps', 'wr', 'upper'], ['pushdown', 'Triceps pushdown', 'Triceps', 'wr', 'upper'],
  ['skull', 'Skull crusher', 'Triceps', 'wr', 'upper'], ['plank', 'Plank', 'Core', 'time', 'upper'],
  ['hlr', 'Hanging leg raise', 'Core', 'bw', 'upper'], ['run', 'Running', 'Cardio', 'dist', 'lower'], ['rower', 'Rowing machine', 'Cardio', 'dist', 'upper'],
  // added with the 5-day plan (v2.3)
  ['incline-smith', 'Incline Smith press', 'Chest', 'wr', 'upper'], ['chest-press', 'Chest press', 'Chest', 'wr', 'upper'], ['pec-fly', 'Pec fly', 'Chest', 'wr', 'upper'],
  ['shoulder-press', 'Shoulder press', 'Shoulders', 'wr', 'upper'], ['rear-delt-fly', 'Rear delt fly', 'Shoulders', 'wr', 'upper'],
  ['skull-rope', 'Skull crusher (rope)', 'Triceps', 'wr', 'upper'], ['oh-cable-ext', 'Overhead cable extension (rope)', 'Triceps', 'wr', 'upper'],
  ['machine-row', 'Machine row', 'Back', 'wr', 'upper'], ['close-cable-row', 'Seated close-grip cable row', 'Back', 'wr', 'upper'],
  ['preacher-curl', 'Preacher curl', 'Biceps', 'wr', 'upper'], ['rev-wrist-curl', 'Reverse cable wrist curl', 'Forearms', 'wr', 'upper'], ['wrist-curl', 'Cable wrist curl', 'Forearms', 'wr', 'upper'],
  ['seated-leg-curl', 'Seated hamstring curl', 'Hamstrings', 'wr', 'lower'], ['hip-adductor', 'Hip adductor', 'Adductors', 'wr', 'lower'], ['cable-crunch', 'Cable crunch', 'Core', 'wr', 'upper']
];
// The user's 5-day plan, the default templates: [exercise, sets, reps low, reps high, cue]. Rest after day 3 and day 5.
// Bump PLAN_V when the plan changes: installs then get the new days (their own other templates stay).
const PLAN_V = 2;
const PLAN = [
  ['Dag 1 – Push', '', [['incline-smith', 3, 6, 9], ['chest-press', 3, 6, 9], ['pec-fly', 3, 8, 12], ['shoulder-press', 2, 6, 9], ['lat-raise', 4, 10, 15], ['skull-rope', 3, 8, 12, 'Albuene vinklet bakover'], ['pushdown', 2, 8, 12]]],
  ['Dag 2 – Pull', '', [['lat-pulldown', 3, 6, 9], ['machine-row', 3, 6, 9, 'Bredt grep'], ['close-cable-row', 3, 6, 9, 'Albuene inntil'], ['rear-delt-fly', 3, 10, 15], ['preacher-curl', 3, 6, 10], ['hammer-curl', 2, 8, 12], ['rev-wrist-curl', 2, 12, 20], ['wrist-curl', 2, 12, 20]]],
  ['Dag 3 – Legs + Abs', 'Hvile dagen etter', [['leg-press', 3, 6, 10, 'Føttene litt lavt'], ['leg-ext', 3, 8, 12, 'Len deg bakover'], ['rdl', 2, 6, 10], ['seated-leg-curl', 3, 8, 12], ['hip-adductor', 2, 8, 12], ['calf-raise', 4, 10, 15, 'Stående'], ['cable-crunch', 2, 10, 15], ['hlr', 2, 8, 12]]],
  ['Dag 4 – Upper', '', [['incline-smith', 2, 6, 9], ['pec-fly', 2, 8, 12], ['lat-pulldown', 2, 6, 9], ['machine-row', 2, 6, 9], ['shoulder-press', 2, 6, 9], ['lat-raise', 3, 10, 15], ['preacher-curl', 2, 6, 10], ['oh-cable-ext', 2, 8, 12], ['rear-delt-fly', 2, 10, 15], ['wrist-curl', 2, 12, 20]]],
  ['Dag 5 – Lower', 'Hvile dagen etter', [['rdl', 3, 6, 10], ['leg-press', 3, 6, 10, 'Føttene høyt og bredt'], ['seated-leg-curl', 3, 8, 12], ['leg-ext', 2, 8, 12], ['hip-adductor', 2, 8, 12], ['calf-raise', 4, 10, 15, 'Stående'], ['cable-crunch', 2, 10, 15], ['hlr', 2, 8, 12]]]
];
const repTxt = (lo, hi) => lo ? (hi > lo ? `${lo}–${hi}` : `${lo}`) : '';
// adds any missing exercises and writes the plan's templates; an untouched Full body A example makes way for it
function addPlan() {
  for (const [id, name, muscle, type, region] of SEED_EX) if (!exMap().has('x-' + id)) put('exercises', { id: 'x-' + id, name, muscle, type, region, rest: null, seed: 1 });
  PLAN.forEach(([name, note, items], i) => {
    const id = 't-plan-' + (i + 1), had = S.templates.find(t => t.id === id); // a newer plan replaces the day; when it was last used is kept
    put('templates', { id, name, plan: i + 1, note, restAfter: !!note, ...(had?.lastUsed ? { lastUsed: had.lastUsed } : {}), items: items.map(([ex, sets, reps, hi, cue]) => ({ exId: 'x-' + ex, sets, reps, hi, ...(cue ? { cue } : {}) })) });
  });
  const ex = S.templates.find(t => t.id === 't-full-a');
  if (ex && ex.seed && !ex.lastUsed && !S.workouts.some(w => w.tplId === ex.id)) del('templates', ex.id);
}
// [id, name, unit, serving, servingName, gPerUnit, kcal, protein, carbs, fat, fiber] per serving
const SEED_FOODS = [
  ['chicken', 'Chicken breast, raw', 'g', 100, '', null, 120, 22.5, 0, 2.6, 0],
  ['rice', 'White rice, cooked', 'g', 100, '', null, 130, 2.7, 28.2, 0.3, 0.4],
  ['oats', 'Rolled oats', 'g', 100, '', null, 379, 13.2, 67.7, 6.5, 10.1],
  ['egg', 'Egg', 'unit', 1, 'egg', 50, 72, 6.3, 0.4, 4.8, 0],
  ['yogurt', 'Greek yogurt 0%', 'g', 100, '', null, 59, 10.3, 3.6, 0.4, 0],
  ['banana', 'Banana', 'unit', 1, 'banana', 118, 105, 1.3, 27, 0.4, 3.1],
  ['whey', 'Whey protein', 'g', 30, 'scoop', null, 120, 24, 3, 1.5, 0],
  ['oil', 'Olive oil', 'g', 13.5, 'tbsp', null, 119, 0, 0, 13.5, 0],
  ['milk', 'Milk 1.5%', 'g', 100, '', null, 46, 3.5, 4.8, 1.5, 0],
  ['pb', 'Peanut butter', 'g', 32, '2 tbsp', null, 190, 7, 7, 16, 2],
  ['bread', 'Whole-grain bread', 'unit', 1, 'slice', 40, 100, 4, 17, 1.5, 2.8],
  ['salmon', 'Salmon, raw', 'g', 100, '', null, 208, 20, 0, 13, 0]
];
function seedBase() {
  S.set = defaultSettings(); saveSet();
  for (const [id, name, muscle, type, region] of SEED_EX) put('exercises', { id: 'x-' + id, name, muscle, type, region, rest: null, seed: 1 });
  for (const [id, name, unit, serving, servingName, gPerUnit, kcal, p, c, fat, fib] of SEED_FOODS)
    put('foods', { id: 'f-' + id, kind: 'food', name, unit, serving, servingName, gPerUnit, kcal, p, c, fat, fib, fav: false, seed: 1 });
  put('foods', { ...buildRecipe({ id: 'f-r-oats', name: 'Overnight oats', items: [{ foodId: 'f-oats', amt: 60, mode: 'g' }, { foodId: 'f-yogurt', amt: 150, mode: 'g' }, { foodId: 'f-milk', amt: 100, mode: 'g' }, { foodId: 'f-banana', amt: 1, mode: 'srv' }], totalG: 0, portions: 1 }), fav: false, seed: 1 });
  S.meta = { seeded: 1 }; saveMeta();
}

// ---------- sample history (preview only, or on request; every record is tagged demo) ----------
function makeDemo() {
  let sd = 20261211; const R = () => (sd = (sd * 48271) % 2147483647) / 2147483647;
  const t = today(), start = addDays(wkStart(t), -56);
  const at = (d, h) => dparse(d).getTime() + h * 36e5;
  const r5 = v => Math.max(5, Math.round(v / 5) * 5);
  const add = (d, slot, id, amt, mode, h) => { const f = foodMap().get(id); if (!f) return; const e = makeEntry(f, amt, mode, d, slot); e.ts = at(d, h); e.demo = 1; put('entries', e); };
  put('templates', { id: 't-demo-b', name: 'Full body B', items: [{ exId: 'x-deadlift', sets: 3, reps: 5 }, { exId: 'x-ohp', sets: 3, reps: 5 }, { exId: 'x-lat-pulldown', sets: 3, reps: 10 }, { exId: 'x-lunge', sets: 3, reps: 10 }], demo: 1 });
  const plans = { A: [['x-squat', 3, 5], ['x-bench', 3, 5], ['x-row', 3, 8], ['x-pullup', 3, 8]], B: [['x-deadlift', 3, 5], ['x-ohp', 3, 5], ['x-lat-pulldown', 3, 10], ['x-lunge', 3, 10]] };
  const kg = { 'x-squat': 80, 'x-bench': 62.5, 'x-row': 55, 'x-pullup': 0, 'x-deadlift': 110, 'x-ohp': 42.5, 'x-lat-pulldown': 52.5, 'x-lunge': 20 };
  let pull = 6, plank = 40, km = 4.2, pace = 6.4, nextA = true, bw = 84.6;
  for (let i = 0; ; i++) {
    const d = addDays(start, i); if (d > t) break;
    const isT = d === t, wd = dow(d), week = Math.floor(i / 7);
    bw += -0.032 + (R() - 0.5) * 0.05;
    if (isT || R() < 0.85) put('weights', { date: d, kg: r1(bw + (R() - 0.5) * 0.9), ts: at(d, 7), demo: 1 });
    let train = (wd === 0 || wd === 2 || wd === 4) && R() > 0.12;
    if (week === 3 && wd === 4) train = false;
    if (wd === 5 && !isT && R() < 0.6) { // Saturday easy run: a little further and a little faster over time
      km = Math.min(8, km + R() * 0.35); pace = Math.max(5.3, pace - R() * 0.06);
      const k = Math.round((km + (R() - 0.5) * 0.4) * 10) / 10, mn = Math.round(k * (pace + (R() - 0.5) * 0.2)), st = at(d, 9.5);
      const w = { id: 'w-demo-run-' + i, date: d, start: st, end: st + (mn + 6) * 60000, name: 'Easy run', tplId: null, notes: '', items: [{ exId: 'x-run', name: 'Running', rest: null, tSets: 1, tReps: null, notes: '', sets: [{ k: 'n', kg: null, reps: null, rpe: null, sec: null, km: k, min: mn, done: true, pr: null }] }], demo: 1 };
      w.sum = summarize(w); put('workouts', w);
    }
    if (train && !isT) {
      const key = nextA ? 'A' : 'B'; nextA = !nextA;
      const st = at(d, 17 + R() * 2);
      const items = plans[key].map(([exId, n, reps]) => {
        const ex = exMap().get(exId), w = kg[exId], sets = [];
        if (ex.type === 'wr' && w >= 40) sets.push({ k: 'w', kg: Math.round(w * 0.5 / 2.5) * 2.5, reps: 5, done: true });
        let ok = true;
        for (let j = 0; j < n; j++) {
          let r = exId === 'x-pullup' ? pull : reps;
          if (j === n - 1 && R() < 0.18) { r -= 1 + Math.floor(R() * 2); ok = false; }
          sets.push({ k: 'n', kg: ex.type === 'wr' ? w : 0, reps: r, done: true });
        }
        if (ok) { if (exId === 'x-pullup') pull = Math.min(12, pull + (R() < 0.5 ? 1 : 0)); else if (R() < 0.75) kg[exId] = w + (ex.region === 'lower' ? 5 : 2.5); }
        return { exId, name: ex.name, rest: 150, tSets: n, tReps: reps, notes: '', sets: sets.map(s => ({ rpe: null, sec: null, km: null, min: null, pr: null, ...s })) };
      });
      if (key === 'A') { // finish A days with planks, held a little longer over the weeks
        if (R() < 0.6) plank = Math.min(120, plank + 5);
        items.push({ exId: 'x-plank', name: 'Plank', rest: 60, tSets: 2, tReps: null, notes: '', sets: [0, 1].map(j => ({ k: 'n', kg: null, reps: null, rpe: null, sec: j ? Math.max(20, plank - 5 * Math.floor(R() * 3)) : plank, km: null, min: null, done: true, pr: null })) });
      }
      const w = { id: 'w-demo-' + i, date: d, start: st, end: st + (48 + R() * 25) * 60000, name: key === 'A' ? 'Full body A' : 'Full body B', tplId: key === 'A' ? 't-full-a' : 't-demo-b', notes: '', items, demo: 1 };
      w.sum = summarize(w); put('workouts', w);
    }
    if (!isT && R() < 0.07) continue; // a day with nothing logged
    const v = () => 0.85 + R() * 0.3;
    add(d, 'breakfast', 'f-r-oats', r5(428 * v()), 'g', 7.5);
    if (R() < 0.6) add(d, 'breakfast', 'f-egg', 2, 'srv', 7.6);
    add(d, 'lunch', 'f-chicken', r5(180 * v()), 'g', 12);
    add(d, 'lunch', 'f-rice', r5(290 * v()), 'g', 12);
    add(d, 'lunch', 'f-oil', R() < 0.5 ? 1 : 0.5, 'srv', 12);
    if (isT) { add(d, 'snacks', 'f-whey', 1, 'srv', 10); continue; }
    const fish = R() < 0.45;
    add(d, 'dinner', fish ? 'f-salmon' : 'f-chicken', r5((fish ? 150 : 190) * v()), 'g', 18.5);
    add(d, 'dinner', 'f-rice', r5(240 * v()), 'g', 18.5);
    if (R() < 0.75) add(d, 'dinner', 'f-bread', R() < 0.4 ? 1 : 2, 'srv', 18.5);
    add(d, 'snacks', 'f-whey', 1, 'srv', 15);
    if (R() < 0.7) add(d, 'snacks', 'f-banana', 1, 'srv', 15.5);
    if (R() < 0.65) add(d, 'snacks', 'f-pb', 1, 'srv', 21);
    if (R() < 0.6) add(d, 'snacks', 'f-yogurt', r5(200 * v()), 'g', 21);
  }
  S.meta.demo = 1; saveMeta();
}
function removeDemo() {
  for (const s of ['entries', 'weights', 'workouts', 'templates']) for (const r of S[s].filter(x => x.demo)) del(s, r[STORES[s]]);
  S.meta.demo = 0; saveMeta();
}
