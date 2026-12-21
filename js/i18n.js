'use strict';
/* Fitness tracker · languages. The text in the code is English, and it is also the key into the other languages:
   _t`Added ${name} to ${meal}` looks up "Added {0} to {1}" in DICT[LANG]. A text with no translation shows in English.
   To add a language: a file like js/nb.js that fills DICT.xx, a row in LANGS, and the file in index.html and sw.js. */

const LANGS = [['en', 'English'], ['nb', 'Norsk']];
const DICT = {};
let LANG = 'en';
const TKEY = new WeakMap(); // the key of each tagged template, worked out once
function _t(s, ...v) {
  let k = s;
  if (typeof s !== 'string') {
    if (!s) return '';
    k = TKEY.get(s);
    if (k == null) { k = s.reduce((a, x, i) => `${a}{${i - 1}}${x}`); TKEY.set(s, k); }
  }
  const d = DICT[LANG]?.[k], out = typeof d === 'string' ? d : k;
  return v.length ? out.replace(/\{(\d)\}/g, (_, i) => String(v[i])) : out;
}
// a table of texts made while the scripts load, before the language is known: each one is looked up when it is read
function tl(o) {
  const out = Array.isArray(o) ? [] : {};
  for (const k of Object.keys(o)) Object.defineProperty(out, k, { enumerable: true, get: () => typeof o[k] === 'string' ? _t(o[k]) : o[k] });
  return out;
}
// follows the setting; called at the start of every render, so a restored backup or a reset also ends up right
function applyLang() {
  const l = DICT[S.set?.lang] ? S.set.lang : 'en'; if (l === LANG) return;
  LANG = l; document.documentElement.lang = l;
  // the tab bar is in index.html, in English
  const nav = document.getElementById('tabs'); nav.dataset.en ||= nav.getAttribute('aria-label'); nav.setAttribute('aria-label', _t(nav.dataset.en));
  nav.querySelectorAll('span').forEach(x => { x.dataset.en ||= x.textContent; x.textContent = _t(x.dataset.en); });
}
