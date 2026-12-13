// L'historique : graphique des tentatives, détail d'une tentative, « Refaire ».

import { S } from '../state.js';
import { $, arr, clock, icon, pct } from '../core/format.js';
import { tier } from '../core/settings.js';
import { attemptById, groups } from '../core/views.js';
import { PREP_DEF } from './prep.js';
import { renderReady } from './ready.js';
import { conceptTree, qList, qnode, wireMarks } from './recap.js';
import { startQuiz } from './run.js';
import { allNodes } from '../ui/zoom.js';

// Historique : une barre par tentative (score au-dessus, temps dessous). Clic : détail.
export function histChart(hist, markLast) {
  var h = '<div class="hist-scroll"><div class="hist" role="group" aria-label="' + hist.length + ' tentative' + (hist.length > 1 ? 's' : '') + '">';
  hist.forEach(function (x, k) {
    var d = new Date(x.d).toLocaleDateString('fr-FR');
    h += '<button type="button" class="hcol" data-i="' + k + '" aria-pressed="false" aria-label="' + d + ', ' + pct(x.s) + ', ' + clock(x.t) + (x.x ? ', examen' : '') + '">' +
      '<span class="hb' + (markLast && k === hist.length - 1 ? ' now' : '') + (x.x ? ' ex' : '') + '" data-tier="' + tier(x.s) + '" style="height:' + Math.max(3, Math.round(100 * x.s)) + '%">' +
      '<span class="hp">' + Math.round(100 * x.s) + '</span></span>' +
      '<span class="ht">' + clock(x.t) + '</span><span class="hx">' + (x.x ? CAP_ICON : '') + '</span></button>';
  });
  return h + '</div></div><div class="hist-legend">' + CAP_ICON + ' Mode examen · clique une barre pour voir le détail</div><div class="hist-detail" hidden></div>';
}

// Un seul essai : même bloc que la fin d'un quiz
export function histBlock(key, hist, markLast) {
  if (hist.length === 1 && !markLast) {
    var x = hist[0];
    return '<div class="qz-result small"><div class="qz-score" data-tier="' + tier(x.s) + '">' + icon(tier(x.s)) + ' ' + pct(x.s) + '</div>' +
      '<div class="qz-sub">' + new Date(x.d).toLocaleDateString('fr-FR') + ' · ⏱ ' + clock(x.t) + (x.x ? ' · examen' : '') + '</div>' +
      '<button type="button" class="qz-btn small hist-one" data-i="0">Voir le détail</button></div><div class="hist-detail" hidden></div>';
  }
  return histChart(hist, markLast);
}

export function wireHist(root, key, hist) {
  var det = root.querySelector('.hist-detail'); if (!det) return;
  var sc = root.querySelector('.hist-scroll'); if (sc) sc.scrollLeft = sc.scrollWidth;
  arr(root.querySelectorAll('.hcol, .hist-one')).forEach(function (b) {
    b.addEventListener('click', function () {
      var on = b.getAttribute('aria-pressed') === 'true';
      arr(root.querySelectorAll('.hcol')).forEach(function (o) { o.setAttribute('aria-pressed', 'false'); });
      if (on) { det.hidden = true; det.innerHTML = ''; return; }
      b.setAttribute('aria-pressed', 'true');
      det.innerHTML = attemptView(key, hist[+b.dataset.i]); det.hidden = false;
      wireMarks(det);
      var rd = det.querySelector('.redo'); if (rd) rd.addEventListener('click', function () { redo(attemptById(rd.dataset.a), rd.dataset.k); });
    });
  });
}

export const CAP_ICON = '<svg class="cap" viewBox="0 0 24 18" width="16" height="12" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="M12 2 1.5 7 12 12l10.5-5z"/><path d="M5.5 9v4.2c0 1.4 2.9 2.8 6.5 2.8s6.5-1.4 6.5-2.8V9"/><path d="M22.5 7v5"/></svg>';

export const CFG_LABEL = { hideNames: 'noms masqués', hideProg: 'progression masquée', noHint: 'sans indice', noAns: 'sans « Voir la réponse »' };

export function attemptView(key, e) {
  var a = attemptById(e.a); if (!a) return '<p class="rd-empty">Tentative introuvable.</p>';
  var G = groups(), ids = G[key] || null, own = a.key === key;
  var qs = ids ? a.qs.filter(function (q) { return ids.indexOf(q.id) >= 0; }) : a.qs;
  var c = a.cfg || {}, flags = Object.keys(CFG_LABEL).filter(function (k) { return c[k]; }).map(function (k) { return CFG_LABEL[k]; });
  var from = own ? '' : ' · extrait de : ' + attemptName(a.key);
  var h = '<div class="hd-head"><b>' + new Date(a.d).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }) + '</b> · ' + (a.mode === 'exam' ? 'Examen' : 'Quiz') +
    ' · ' + icon(tier(e.s)) + ' ' + pct(e.s) + ' · ⏱ ' + clock(e.t) + (a.ab ? ' · abandonné' : '') + from +
    (flags.length ? '<div class="hd-flags">' + flags.join(' · ') + '</div>' : '') + '</div>';
  var multi = qs.some(function (q) { var n = qnode(q.id); return n && n.closest('.concept') !== qnode(qs[0].id).closest('.concept'); });
  h += multi ? conceptTree({ qs: qs }, 'course', true) : qList(qs);
  h += '<div class="hd-go"><button type="button" class="qz-btn primary redo" data-a="' + a.id + '" data-k="' + key + '">' + (own ? 'Refaire ce test' : 'Refaire ces questions') + '</button></div>';
  return h;
}

export function attemptName(k) {
  if (k === 'suite') return 'Test complet'; if (k === 'custom') return 'Quiz sur mesure';
  if (/^chap-/.test(k)) { var ch = document.querySelector('.chapter[data-chap="' + k + '"]'); return ch ? ch.querySelector('.chapter-title').textContent : k; }
  var el = document.querySelector('.concept[data-id="' + k + '"]'); return el ? el.querySelector('.open').textContent : k;
}

// Refaire : mêmes questions, mêmes réglages
export function redo(a, key) {
  if (!a) return;
  key = key || a.key;
  var ids = groups()[key] || null;
  var nodes = a.qs.filter(function (q) { return !ids || ids.indexOf(q.id) >= 0; }).map(function (q) { return qnode(q.id); }).filter(Boolean);
  var byCourse = allNodes(); nodes.sort(function (x, y) { return byCourse.indexOf(x) - byCourse.indexOf(y); });
  var cfg = Object.assign({}, PREP_DEF, a.cfg || {}, { mode: a.mode });
  var head = { k: $('zoom-kicker').textContent, t: $('zoom-title').innerHTML };
  // « ← Retour » : vers l'écran d'où vient la tentative (« Prêt ? » d'un test, ou « Composer un quiz »)
  var back = S.run ? { key: S.run.key, base: S.run.base, chapter: S.run.chapter, head: head } : (S.mode === 'builder' ? { builder: $('bld-histview') ? 'history' : 'builder', head: head } : null);
  if (key === 'custom') $('zoom-title').textContent = 'Quiz sur mesure';
  startQuiz(key, nodes, key !== nodes[0].closest('.concept').dataset.id);
  S.run.preset = cfg; S.run.presetFrom = a; S.run.back = back;
  renderReady();
}
