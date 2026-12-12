// Petits outils sans état : affichage (%, points, temps), DOM ($, arr), mélange, échappement HTML.

export function clock(sec) {
  sec = Math.max(0, Math.round(sec));
  var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), x = ('0' + (sec % 60)).slice(-2);
  return h ? h + ' h ' + ('0' + m).slice(-2) + ':' + x : m + ':' + x;
}

export function icon(t) { return { gold: '★', mid: '✓', low: '✗' }[t]; }

export function short(p) { return (Math.round(p * 100) / 100).toString().replace('.', ','); }

export function pct(s) { return Math.round(100 * s) + ' %'; }

export function fmtPts(p) { return (Math.round(p * 100) / 100).toString().replace('.', ',') + ' pt'; }

export function $(id) { return document.getElementById(id); }

export function arr(x) { return Array.prototype.slice.call(x); }

export function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

export function flat(a) { return [].concat.apply([], a); }

export function esc(x) { return String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

export function escapeHtml(s) { return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
