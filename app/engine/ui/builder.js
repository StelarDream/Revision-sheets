// « Composer un quiz » : choix des concepts par chapitre et filtres (À revoir, Sous le seuil, Pas encore ★, Jamais testés).

import { S } from '../state.js';
import { $, arr, clock, icon, pct } from '../core/format.js';
import { goldMark, passMark, perQ, refName, refScore, setting, tier } from '../core/settings.js';
import { osave } from '../core/storage.js';
import { histBlock, wireHist } from '../quiz/history.js';
import { examLive } from '../quiz/live.js';
import { resumeRun, startQuiz } from '../quiz/run.js';
import { allConcepts, chapters } from './timeline.js';
import { animateIn, questionsOf, zoom, zoomBody } from './zoom.js';

export function reviewIds() {   // statut « À revoir »
  return allConcepts.filter(function (el) { return S.store[el.dataset.id] === 'review'; }).map(function (el) { return el.dataset.id; });
}

export function untestedIds() { return allConcepts.filter(function (el) { var r = S.qstore[el.dataset.id]; return !(r && r.attempts); }).map(function (el) { return el.dataset.id; }); }

export function notPerfectIds() {   // testés, mais pas encore ★
  return allConcepts.filter(function (el) { var r = S.qstore[el.dataset.id]; return r && r.attempts && refScore(r) < goldMark(); }).map(function (el) { return el.dataset.id; });
}

export const FILTERS = [
  { key: 'review', label: function () { return 'À revoir'; }, ids: function () { return reviewIds(); } },
  { key: 'below', label: function () { return 'Sous le seuil (✗ &lt; ' + pct(passMark()) + ')'; }, ids: function () { return belowIds(); } },
  { key: 'notperfect', label: function () { return 'Pas encore ★'; }, ids: function () { return notPerfectIds(); } },
  { key: 'untested', label: function () { return 'Jamais testés'; }, ids: function () { return untestedIds(); } }
];

export function belowIds() {    // score de référence sous le seuil de réussite
  return allConcepts.filter(function (el) {
    var rec = S.qstore[el.dataset.id];
    return rec && rec.attempts && refScore(rec) < passMark();
  }).map(function (el) { return el.dataset.id; });
}

export function openBuilder(btn) {
  S.opener = btn; S.originEl = btn; S.current = null; S.mode = 'builder';
  zoom.classList.add('chapter-mode');
  $('zoom-kicker').textContent = 'Quiz sur mesure';
  $('zoom-title').textContent = 'Composer un quiz';
  if (S.paused.custom) resumeRun('custom'); else renderBuilder();
  animateIn(btn);
}

export function renderBuilder() {
  examLive(false);
  $('zoom-kicker').textContent = 'Quiz sur mesure';
  $('zoom-title').textContent = 'Composer un quiz';
  var sel = S.opts.builder || reviewIds();
  var crec = S.qstore.custom;
  var open = setting('bldMore', true);
  var h = '<div class="bld-bar' + (open ? '' : ' shut') + '"><div class="bld-fixed" role="group" aria-label="Sélection">' +
    '<button type="button" class="qz-btn" data-preset="all">Tout</button>' +
    '<button type="button" class="qz-btn" data-preset="none">Aucun</button>' +
    '<button type="button" class="qz-btn bld-more" id="bld-more" aria-expanded="' + open + '" aria-controls="bld-strip" aria-label="' + (open ? 'Masquer les filtres' : 'Afficher les filtres') + '">' + (open ? '›' : '‹ Filtres') + '</button></div>' +
    '<div class="bld-strip" id="bld-strip"' + (open ? '' : ' hidden') + ' role="group" aria-label="Filtres">' +
    FILTERS.map(function (f) {
      return '<label class="chip" data-filter="' + f.key + '"><input type="checkbox"> <span>' + f.label() + '</span> <span class="n"></span></label>';
    }).join('') + '</div></div>';
  chapters.forEach(function (ch) {
    h += '<fieldset class="bld-ch"><legend><label class="bld-row"><input type="checkbox" data-ch="' + ch.dataset.chap + '"> ' +
      ch.querySelector('.kicker').textContent + ' · ' + ch.querySelector('.chapter-title').textContent + '</label></legend>';
    arr(ch.querySelectorAll('.concept')).forEach(function (el) {
      var id = el.dataset.id, rec = S.qstore[id], st = S.store[id];
      var meta = (st === 'done' ? 'Compris' : st === 'review' ? 'À revoir' : '') +
        (rec && rec.attempts ? (st ? ' · ' : '') + refName() + ' ' + icon(tier(refScore(rec))) + ' ' + pct(refScore(rec)) : '');
      h += '<label class="bld-row"><input type="checkbox" value="' + id + '"' + (sel.indexOf(id) >= 0 ? ' checked' : '') + '> <span>' +
        el.querySelector('.open').innerHTML + '</span><span class="meta">' + meta + '</span></label>';
    });
    h += '</fieldset>';
  });
  h += '<div class="bld-foot"><span id="bld-count"></span><div class="bld-acts">' +
    (crec && crec.attempts ? '<button type="button" class="qz-btn" id="bld-hist">Historique (' + crec.attempts + ')</button>' : '') +
    '<button type="button" class="qz-btn primary" id="bld-go">Préparer le quiz</button></div></div>';
  zoomBody.innerHTML = h; zoomBody.scrollTop = 0;
  if ($('bld-hist')) $('bld-hist').addEventListener('click', renderCustomHistory);

  function boxes() { return arr(zoomBody.querySelectorAll('input[value]')); }
  function sync() {
    var ids = boxes().filter(function (b) { return b.checked; }).map(function (b) { return b.value; });
    S.opts.builder = ids; osave();
    // chaque filtre : coché si tous ses concepts sont choisis, trait si une partie, vide sinon
    FILTERS.forEach(function (f) {
      var chip = zoomBody.querySelector('[data-filter="' + f.key + '"]'), cb = chip.querySelector('input');
      var m = f.ids(), on = m.filter(function (id) { return ids.indexOf(id) >= 0; }).length;
      chip.querySelector('.n').textContent = '(' + m.length + ')';
      cb.disabled = !m.length; chip.classList.toggle('off', !m.length);
      cb.checked = m.length > 0 && on === m.length; cb.indeterminate = on > 0 && on < m.length;
    });
    arr(zoomBody.querySelectorAll('input[data-ch]')).forEach(function (cb) {
      var inner = arr(zoomBody.querySelectorAll('.bld-ch')).filter(function (f) { return f.contains(cb); })[0].querySelectorAll('input[value]');
      var on = arr(inner).filter(function (b) { return b.checked; }).length;
      cb.checked = on === inner.length; cb.indeterminate = on > 0 && on < inner.length;
    });
    var nq = 0; ids.forEach(function (id) { nq += questionsOf(document.querySelector('.concept[data-id="' + id + '"]')).length; });
    $('bld-count').textContent = ids.length + ' concept' + (ids.length > 1 ? 's' : '') + ' · ' + nq + ' questions · ⏱ ' + clock(nq * perQ());
    $('bld-go').disabled = !nq;
  }
  function fades() {
    var st = $('bld-strip'); if (!st || st.hidden) return;
    var max = st.scrollWidth - st.clientWidth;
    st.classList.toggle('fl', st.scrollLeft > 2);
    st.classList.toggle('fr', st.scrollLeft < max - 2);
  }
  $('bld-strip').addEventListener('scroll', fades, { passive: true });
  $('bld-strip').addEventListener('wheel', function (e) {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && this.scrollWidth > this.clientWidth) { this.scrollLeft += e.deltaY; e.preventDefault(); }
  }, { passive: false });
  $('bld-strip').addEventListener('focusin', function (e) { var c = e.target.closest('.chip'); if (c) c.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
  window.addEventListener('resize', fades);
  requestAnimationFrame(fades);
  boxes().forEach(function (b) { b.addEventListener('change', sync); });
  arr(zoomBody.querySelectorAll('input[data-ch]')).forEach(function (cb) {
    cb.addEventListener('change', function () {
      var f = cb.closest('.bld-ch');
      arr(f.querySelectorAll('input[value]')).forEach(function (b) { b.checked = cb.checked; });
      sync();
    });
  });
  arr(zoomBody.querySelectorAll('[data-preset]')).forEach(function (b) {
    b.addEventListener('click', function () {
      var all = b.dataset.preset === 'all';
      boxes().forEach(function (x) { x.checked = all; });
      sync();
    });
  });
  // un filtre ajoute ses concepts (ou les retire s'ils sont déjà tous choisis)
  FILTERS.forEach(function (f) {
    var chip = zoomBody.querySelector('[data-filter="' + f.key + '"]'), cb = chip.querySelector('input');
    cb.addEventListener('change', function () {
      var m = f.ids(), add = cb.checked;
      boxes().forEach(function (x) { if (m.indexOf(x.value) >= 0) x.checked = add; });
      sync();
    });
  });
  $('bld-more').addEventListener('click', function () {
    var strip = $('bld-strip'), show = strip.hidden;
    strip.hidden = !show; this.setAttribute('aria-expanded', show); this.textContent = show ? '›' : '‹ Filtres';
    this.setAttribute('aria-label', show ? 'Masquer les filtres' : 'Afficher les filtres');
    this.closest('.bld-bar').classList.toggle('shut', !show);
    S.opts.bldMore = show; osave(); fades();
  });
  $('bld-go').addEventListener('click', function () {
    var nodes = [];
    (S.opts.builder || []).forEach(function (id) { nodes = nodes.concat(questionsOf(document.querySelector('.concept[data-id="' + id + '"]'))); });
    startQuiz('custom', nodes, true);
  });
  sync();
}

// Historique des quiz sur mesure, dans le panneau (comme « Prêt ? ») :
// clic sur une barre → détail → « Refaire ce test » ; « ← Composer » revient au composeur.
export function renderCustomHistory() {
  var crec = S.qstore.custom;
  $('zoom-kicker').textContent = 'Quiz sur mesure';
  $('zoom-title').textContent = 'Historique';
  zoomBody.innerHTML = '<div id="bld-histview"><button type="button" class="qz-btn small" id="bh-back">← Composer</button>' +
    '<p class="hist-note bh-sum">' + crec.attempts + ' quiz sur mesure · meilleur ' + icon(tier(crec.best)) + ' ' + pct(crec.best) +
    ' · dernier ' + icon(tier(crec.last)) + ' ' + pct(crec.last) + '</p>' + histBlock('custom', crec.history, false) + '</div>';
  zoomBody.scrollTop = 0;
  wireHist($('bld-histview'), 'custom', crec.history);
  $('bh-back').addEventListener('click', renderBuilder);
  $('bh-back').focus();
}
