// L'écran « Prêt ? » : Quiz ou Examen, historique, mélange, aides, révision à l'aveugle.

import { S } from '../state.js';
import { $, arr, clock, icon, pct } from '../core/format.js';
import { perQ, tier } from '../core/settings.js';
import { osave } from '../core/storage.js';
import { histBlock, wireHist } from './history.js';
import { examLive } from './live.js';
import { SH_COLS, effective, orderNodes, prep, shapeOf, shuffleOptions } from './prep.js';
import { beginRun, startQuiz } from './run.js';
import { renderBuilder, renderCustomHistory } from '../ui/builder.js';
import { zoomBody } from '../ui/zoom.js';

export function renderReady() {
  examLive(false);
  var p = prep(), exam = p.mode === 'exam', n = S.run.base.length;
  var shp = shapeOf(S.run.base), o = shuffleOptions(shp), ef = effective(o, p);
  var rrec = S.qstore[S.run.key], rh = rrec && rrec.history ? rrec.history : [];
  var pf = S.run.presetFrom;
  var h = '<div class="qz-ready">' + (pf ? '<div class="rd-preset"><span>Chargé depuis la tentative du <b>' +
    new Date(pf.d).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }) + '</b> · ' + n + ' question' + (n > 1 ? 's' : '') + ', mêmes réglages</span>' +
    (S.run.back ? '<button type="button" class="qz-btn small" id="rd-back">← Retour</button>' : '') + '</div>' : '') + '<h3>Prêt ?</h3>' +
    '<div class="mode-sw" role="radiogroup" aria-label="Type de test" data-mode="' + p.mode + '">' +
    '<button type="button" role="radio" data-mode="quiz" aria-checked="' + !exam + '">Quiz<small>support autorisé</small></button>' +
    '<button type="button" role="radio" data-mode="exam" aria-checked="' + exam + '">Examen<small>sans support</small></button><i aria-hidden="true"></i></div>' +
    '<p class="rd-info">' + (exam ? 'Pas de fiche ni d\'annexe. Si tu quittes avant la fin, le reste compte 0.' :
      (S.run.chapter ? 'Tu peux fermer et reprendre plus tard : le test t\'attend.' : 'Tu peux aller voir la fiche en cours de route.')) + '</p>' +
    '<p class="rd-info">' + n + ' question' + (n > 1 ? 's' : '') + ' · ' + (exam ? 'temps limite' : 'temps conseillé') + ' : ' + clock(perQ() * n) + '</p>';
  // historique, toujours visible
  h += '<div class="rd-sec" id="rd-hist"><div class="qz-h4">Historique</div>' + (rh.length
    ? '<div class="hist-note">' + rrec.attempts + ' tentative' + (rrec.attempts > 1 ? 's' : '') + ' · meilleur ' + icon(tier(rrec.best)) + ' ' + pct(rrec.best) +
    ' · dernier ' + icon(tier(rrec.last)) + ' ' + pct(rrec.last) + '</div>' + histBlock(S.run.key, rh, false)
    : '<p class="rd-empty">Pas encore de tentative.</p>') + '</div>';
  // matrice de mélange
  var rows = [['q', 'Questions'], ['c', 'Concepts'], ['h', 'Chapitres']].filter(function (r) { return Object.keys(o[r[0]]).length > 1; });
  if (rows.length) {
    var cols = [];['q', 'c', 'h'].forEach(function (k) { Object.keys(o[k]).forEach(function (v) { var c = o[k][v]; if (cols.indexOf(c) < 0) cols.push(c); }); });
    cols.sort();
    h += '<div class="rd-sec"><div class="qz-h4">Mélanger</div><div class="shm" style="grid-template-columns:minmax(90px,1.1fr) repeat(' + cols.length + ',minmax(0,1fr))">' +
      '<span></span>' + cols.map(function (c) { return '<span class="shm-col">' + SH_COLS[c] + '</span>'; }).join('');
    rows.forEach(function (r) {
      var k = r[0], why = ef.why[k];
      h += '<div class="shm-row">' + r[1] + (why ? '<small>' + why + '</small>' : '') + '</div>';
      cols.forEach(function (c) {
        var v = Object.keys(o[k]).filter(function (vv) { return o[k][vv] === c; })[0];
        if (v === undefined) { h += '<span class="shm-none" aria-hidden="true">–</span>'; return; }
        var on = !why && ef.e[k] === +v;
        h += '<button type="button" class="shm-cell" data-k="' + k + '" data-v="' + v + '" aria-pressed="' + on + '"' + (why ? ' disabled' : '') +
          ' aria-label="' + r[1] + ' : ' + SH_COLS[c] + '">' + (why ? LOCK : (on ? '✓' : '')) + '</button>';
      });
    });
    h += '</div></div>';
  }
  // interrupteurs : [clé, libellé, inversé ?]
  function tg(k, label, inv) {
    var on = inv ? !p[k] : !!p[k];
    return '<div class="tg-row"><span>' + label + '</span><button type="button" class="tgl" role="switch" data-opt="' + k + '"' + (inv ? ' data-inv="1"' : '') +
      ' aria-checked="' + on + '" aria-label="' + label + '"><i></i></button></div>';
  }
  if (rows.length) h = h.replace(/<\/div>$/, '') + tg('shufOpts', 'Mélanger les choix des QCM') + '</div>';
  else h += '<div class="rd-sec"><div class="qz-h4">Mélanger</div>' + tg('shufOpts', 'Mélanger les choix des QCM') + '</div>';
  h += '<div class="rd-sec"><div class="qz-h4">Aide à la révision</div>' + tg('noHint', 'Autoriser les indices', true) + tg('noAns', 'Afficher le bouton « Voir la réponse »', true) + '</div>';
  h += '<div class="rd-sec"><div class="qz-h4">Révision à l\'aveugle</div>' + tg('hideNames', 'Masquer les chapitres et concepts') + tg('hideProg', 'Masquer la progression') + '</div>';
  h += '<div class="rd-go">' + (S.run.key === 'custom' ? '<button type="button" class="qz-btn" id="qz-edit">Modifier la sélection</button> ' : '') +
    '<button type="button" class="qz-btn primary go-' + p.mode + '" id="qz-go">' + (exam ? 'Commencer l\'examen' : 'Commencer le quiz') + '</button></div></div>';
  zoomBody.innerHTML = h;
  function redraw(focusSel) { osave(); renderReady(); var f = focusSel && zoomBody.querySelector(focusSel); if (f) f.focus(); }
  arr(zoomBody.querySelectorAll('.mode-sw button')).forEach(function (b) {
    b.addEventListener('click', function () { p.mode = b.dataset.mode; redraw('.mode-sw button[data-mode="' + p.mode + '"]'); });
  });
  arr(zoomBody.querySelectorAll('.shm-cell')).forEach(function (b) {
    b.addEventListener('click', function () { p[b.dataset.k] = +b.dataset.v; redraw('.shm-cell[data-k="' + b.dataset.k + '"][data-v="' + b.dataset.v + '"]'); });
  });
  arr(zoomBody.querySelectorAll('.tgl')).forEach(function (b) {
    b.addEventListener('click', function () {
      var on = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', on);
      p[b.dataset.opt] = b.dataset.inv ? !on : on; osave();
    });
  });
  function tiles() {
    var box = $('rd-tiles'); if (!box) return;
    var letters = new Map(), chi = new Map();
    shp.forEach(function (hh, i) { hh.forEach(function (a, j) { a.forEach(function (nd, k) { letters.set(nd, String.fromCharCode(65 + j) + (k + 1)); chi.set(nd, i); }); }); });
    box.innerHTML = orderNodes(shp, ef.e).map(function (nd) { return '<span class="tile c' + (chi.get(nd) % 7) + '">' + (shp.length > 1 ? (chi.get(nd) + 1) + '·' : '') + letters.get(nd) + '</span>'; }).join('');
  }
  $('qz-go').addEventListener('click', function () { beginRun(); });
  if ($('rd-hist')) wireHist($('rd-hist'), S.run.key, rh);
  if ($('rd-back')) $('rd-back').addEventListener('click', function () {
    var b = S.run.back; $('zoom-kicker').textContent = b.head.k; $('zoom-title').innerHTML = b.head.t;
    if (b.builder) { S.run = null; if (b.builder === 'history') renderCustomHistory(); else renderBuilder(); return; }
    startQuiz(b.key, b.base, b.chapter);
  });
  if ($('qz-edit')) $('qz-edit').addEventListener('click', function () { S.run = null; renderBuilder(); });
  if (!document.activeElement || !zoomBody.contains(document.activeElement)) $('qz-go').focus();
}

export const LOCK = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
