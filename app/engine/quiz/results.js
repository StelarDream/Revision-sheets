// L'écran de fin de test : score, progression, récapitulatif, boutons suivants.

import { S } from '../state.js';
import { $, arr, clock, icon, pct, short } from '../core/format.js';
import { setting, tier } from '../core/settings.js';
import { osave } from '../core/storage.js';
import { histChart, wireHist } from './history.js';
import { conceptTree, qList, suggLine, wireMarks } from './recap.js';
import { recordRun, startQuiz } from './run.js';
import { renderBuilder } from '../ui/builder.js';
import { allConcepts, chapters, refresh } from '../ui/timeline.js';
import { fill, loadChapterQuiz, showTab, zoomBody } from '../ui/zoom.js';

export function renderResults() {
  var R = recordRun(S.run), total = R.total, score = R.score, rec = R.rec, wasBest = R.wasBest;
  refresh();

  var h = '<div class="qz-result"><div class="qz-score" data-tier="' + tier(score) + '">' + icon(tier(score)) + ' ' + pct(score) + '</div>' +
          '<div class="qz-sub">' + short(total) + ' / ' + S.run.qs.length + ' pts · tentative n°' + rec.attempts +
          (wasBest !== null ? ' · meilleur avant : ' + pct(wasBest) : '') + ' · ⏱ ' + clock(S.run.elapsed || 0) +
          (S.run.timeUp ? ' · temps écoulé' : (S.run.abandoned ? ' · quiz abandonné' : '')) + '</div></div>';

  // Progression : les dernières tentatives (score en barres, temps dessous)
  var hist = rec.history || [];
  if (hist.length > 1) {
    h += '<details class="qz-sec" open id="qz-prog"><summary class="qz-h4">Progression</summary>' + histChart(hist, true);
    var prev = hist[hist.length - 2];
    var dt = Math.round((S.run.elapsed || 0) - prev.t);
    h += '<div class="hist-note">Par rapport à la fois précédente : ' + (score >= prev.s ? '+' : '') + Math.round(100 * (score - prev.s)) + ' points de %' +
         (Math.abs(dt) >= 1 ? ', ' + clock(Math.abs(dt)) + (dt < 0 ? ' plus vite' : ' plus lent') : '') + '.</div></details>';
  }

  var A = R.attempt;
  if (S.run.chapter) {
    var so = setting('sortBy', 'weak');
    h += '<details class="qz-sec" open><summary class="qz-h4">Par concept</summary><div class="qz-sortrow"><span>Trier :</span><div class="seg small" role="group" aria-label="Trier">' +
         '<button type="button" data-sort="weak" aria-pressed="' + (so === 'weak') + '">Plus faible d\'abord</button>' +
         '<button type="button" data-sort="strong" aria-pressed="' + (so === 'strong') + '">Plus fort d\'abord</button>' +
         '<button type="button" data-sort="course" aria-pressed="' + (so === 'course') + '">Ordre du cours</button></div></div>' +
         '<div id="qz-tree"></div></details>';
  } else {
    h += '<details class="qz-sec" open><summary class="qz-h4">Par question (' + S.run.qs.length + ')</summary>' +
         suggLine(S.current.dataset.id, score) + qList(A.qs) + '</details>';
  }

  // « Suivant » : concept suivant sur la frise, ou chapitre suivant pour un quiz de chapitre
  var nextEl = null, nextCh = null, isCustom = S.run.key === 'custom';
  if (isCustom) { /* pas de suite pour un quiz sur mesure */ }
  else if (S.run.chapter && S.run.key !== 'suite') { var ci = chapters.findIndex(function (c) { return c.dataset.chap === S.run.key; }); nextCh = chapters[ci + 1] || null; }
  else { nextEl = allConcepts[allConcepts.indexOf(S.current) + 1] || null; }
  var hasNext = !!(nextEl || nextCh);
  h += '<div class="qz-actions">' + (!S.run.chapter ? '<button type="button" class="qz-btn" id="qz-back">Revoir la fiche</button>' : '') +
       (isCustom ? '<button type="button" class="qz-btn" id="qz-edit2">Modifier la sélection</button>' : '') +
       '<button type="button" class="qz-btn' + (hasNext ? '' : ' primary') + '" id="qz-again">Recommencer</button>' +
       (hasNext ? '<button type="button" class="qz-btn primary" id="qz-nextq">' + (nextCh ? 'Chapitre suivant →' : 'Suivant →') + '</button>' : '') +
       '</div>';
  if (nextEl) h += '<div class="qz-nextinfo">Ensuite : ' + nextEl.querySelector('.open').innerHTML + '</div>';
  else if (nextCh) h += '<div class="qz-nextinfo">Ensuite : ' + nextCh.querySelector('.chapter-title').textContent + '</div>';
  zoomBody.innerHTML = h;
  zoomBody.scrollTop = 0;

  var key = S.run.key, nodes = S.run.base, chap = S.run.chapter;
  $('qz-again').addEventListener('click', function () { startQuiz(key, nodes, chap, true); });
  if ($('qz-back')) $('qz-back').addEventListener('click', function () { showTab('fiche'); });
  if ($('qz-edit2')) $('qz-edit2').addEventListener('click', function () { S.run = null; renderBuilder(); });
  if ($('qz-prog')) wireHist($('qz-prog'), S.run.key, hist);
  wireMarks(zoomBody);
  if ($('qz-mark-x')) $('qz-mark-x').addEventListener('click', function () { $('qz-mark').remove(); });
  if ($('qz-tree')) {
    var drawTree = function () {
      $('qz-tree').innerHTML = conceptTree(A, setting('sortBy', 'weak'));
      wireMarks($('qz-tree'));
      arr(zoomBody.querySelectorAll('[data-sort]')).forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.sort === setting('sortBy', 'weak') ? 'true' : 'false'); });
    };
    arr(zoomBody.querySelectorAll('[data-sort]')).forEach(function (b) {
      b.addEventListener('click', function () { S.opts.sortBy = b.dataset.sort; osave(); drawTree(); });
    });
    drawTree();
  }
  if ($('qz-nextq')) $('qz-nextq').addEventListener('click', function () {
    if (nextEl) { S.originEl = nextEl; S.opener = nextEl.querySelector('.open'); S.tab = 'quiz'; fill(nextEl); }
    else if (nextCh) loadChapterQuiz(nextCh, nextCh.querySelector('.chap-quiz'));
  });
  ($('qz-nextq') || $('qz-again')).focus();
}
