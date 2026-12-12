// La frise : statut et pastilles de chaque carte, barres des chapitres, compteurs de l'en-tête.
// refresh() redessine tout cela à partir de l'état.

import { S } from '../state.js';
import { $, arr, icon, pct, short } from '../core/format.js';
import { goldMark, refScore, tier } from '../core/settings.js';
import { buildViews } from '../core/views.js';
import { liveRun, runPts } from '../quiz/run.js';
import { openChapterQuiz, reduce } from './zoom.js';

export const chapters = arr(document.querySelectorAll('.chapter'));

export const allConcepts = arr(document.querySelectorAll('.concept'));

// Icônes d'examen : couronne (★), diplôme (✓), diplôme déchiré (✗)
export const EX_ICON = {
  gold: '<svg viewBox="0 0 16 12" width="13" height="10" aria-hidden="true"><path fill="currentColor" d="M1 3.5 4.5 6 8 1l3.5 5L15 3.5 13.6 10H2.4z"/><rect fill="currentColor" x="2.4" y="10.4" width="11.2" height="1.6" rx=".5"/></svg>',
  mid: '<svg viewBox="0 0 16 12" width="14" height="11" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><rect x="1" y="1.2" width="14" height="9.6" rx="1.2"/><path d="M3.6 4.2h6.4M3.6 6.8h3.6"/><circle cx="11.8" cy="7.6" r="1.7" fill="currentColor" stroke="none"/></svg>',
  low: '<svg viewBox="0 0 16 12" width="14" height="11" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path transform="rotate(-9 4 6)" d="M7.2 1.4H2.2C1.5 1.4 1 1.9 1 2.6v6.8c0 .7.5 1.2 1.2 1.2h4.4l1-2.2-1.3-2 1.4-2.4z"/><path transform="rotate(9 12 6)" d="M9.6 1.4h4.2c.7 0 1.2.5 1.2 1.2v6.8c0 .7-.5 1.2-1.2 1.2H8.8l1-2.2-1.3-2 1.4-2.4z"/></svg>'
};

export function exIcon(t) { return EX_ICON[t]; }

// Pastilles : [examen] [quiz] ; le quiz n'apparaît que s'il fait mieux que l'examen
export function badgesHTML(key, big) {
  var lr = liveRun(key);
  if (lr) return '<span class="qbadge' + (big ? ' big' : '') + '" data-tier="live">… ' + short(runPts(lr)) + '/' + lr.qs.length + '</span>';
  var all = S.qstore[key], ex = S.estore[key], h = '';
  var es = ex ? refScore(ex) : null;
  if (ex) h += '<span class="qbadge ex' + (big ? ' big' : '') + '" data-tier="' + tier(es) + '" title="Examen">' + exIcon(tier(es)) + ' ' + Math.round(100 * es) + '</span>';
  if (all) {
    var quizOnly = all.history.filter(function (e) { return !e.x; });
    var qs = refScore(all);
    if (quizOnly.length && (es === null || qs > es))
      h += '<span class="qbadge' + (big ? ' big' : '') + '" data-tier="' + tier(qs) + '" title="Quiz">' + icon(tier(qs)) + ' ' + Math.round(100 * qs) + '</span>';
  }
  return h;
}

export function applyStatus(el) {
  var s = S.store[el.dataset.id];
  if (s === 'review' || s === 'done') el.dataset.status = s; else delete el.dataset.status;
  el.querySelector('.qbadges').innerHTML = badgesHTML(el.dataset.id, false);
}

export function refresh() {
  buildViews();
  var totalDone = 0, quizSum = 0, golds = 0;
  chapters.forEach(function (ch) {
    var items = arr(ch.querySelectorAll('.concept'));
    var done = 0, review = 0, qsum = 0;
    items.forEach(function (el) {
      applyStatus(el);
      var id = el.dataset.id;
      if (S.store[id] === 'done') done++;
      if (S.store[id] === 'review') review++;
      var rec = S.qstore[id];
      if (rec && rec.attempts) { var r2 = refScore(rec); qsum += r2; if (r2 >= goldMark()) golds++; }
    });
    totalDone += done; quizSum += qsum;
    var bars = ch.querySelectorAll('.chapter-progress');
    bars[0].querySelector('.bar > span').style.width = (items.length ? Math.round(100 * done / items.length) : 0) + '%';
    bars[0].querySelector('.count').textContent = done + ' / ' + items.length + (review ? ' · ' + review + ' à revoir' : '');
    var avg = items.length ? qsum / items.length : 0;
    bars[1].querySelector('.bar > span').style.width = Math.round(100 * avg) + '%';
    bars[1].querySelector('.count').textContent = 'Quiz ' + pct(avg);
    var crec = S.qstore[ch.dataset.chap];
    var clr = liveRun(ch.dataset.chap);
    ch.querySelector('.chap-quiz').innerHTML = 'Quiz du chapitre<span class="qbadges big">' + badgesHTML(ch.dataset.chap, true) + '</span>';
  });
  var nrev = allConcepts.filter(function (el) { return S.store[el.dataset.id] === 'review'; }).length;
  $('overall-review').innerHTML = '<b class="lg rev">!</b> ' + nrev + ' à revoir';
  $('overall-count').textContent = totalDone + ' / ' + allConcepts.length;
  $('overall-bar').style.width = (allConcepts.length ? Math.round(100 * totalDone / allConcepts.length) : 0) + '%';
  var qavg = allConcepts.length ? quizSum / allConcepts.length : 0;
  $('overall-avg').textContent = pct(qavg);
  $('overall-qbar').style.width = Math.round(100 * qavg) + '%';
  $('overall-quiz').innerHTML = '<b class="lg gold">★</b> ' + golds + ' en or';
  var th = S.opts.theme || 'system';
  if (th === 'system') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = th;
  var blr = liveRun('custom');
  $('builder-live').hidden = !blr; $('builder-live').textContent = blr ? '… ' + short(runPts(blr)) + '/' + blr.qs.length : '';
  $('builder').setAttribute('aria-label', 'Composer un quiz' + (blr ? ', en cours ' + short(runPts(blr)) + ' sur ' + blr.qs.length : ''));
  var srun = liveRun('suite');
  $('suite-live').hidden = false; $('suite-live').innerHTML = badgesHTML('suite', true);

}

// Préparation de la frise, une fois au démarrage : texte des cartes, défilement,
// barres et bouton « Quiz du chapitre », emplacement des pastilles.
export function setupTimeline() {
  // Le texte de chaque carte dans un seul <span>, pour garder texte et maths sur la même ligne
  arr(document.querySelectorAll('.concept .open')).forEach(function (btn) {
    var wrap = document.createElement('span');
    while (btn.firstChild) wrap.appendChild(btn.firstChild);
    btn.appendChild(wrap);
  });
  (function () {
    var sc = document.getElementById('tl-scroll');
    function f() { var max = sc.scrollWidth - sc.clientWidth; sc.classList.toggle('fl', sc.scrollLeft > 2); sc.classList.toggle('fr', sc.scrollLeft < max - 2); }
    sc.addEventListener('scroll', f, { passive: true }); window.addEventListener('resize', f); f();
    // clavier seulement : faire glisser la frise (horizontalement) pour montrer l'élément
    sc.addEventListener('focusin', function (e) {
      if (!e.target.matches(':focus-visible')) return;
      var r = e.target.getBoundingClientRect(), v = sc.getBoundingClientRect(), pad = 72;
      if (r.left < v.left + pad) sc.scrollLeft -= (v.left + pad - r.left);
      else if (r.right > v.right - pad) sc.scrollLeft += (r.right - (v.right - pad));
    });

    // Téléphone : un point par chapitre sous la frise (où on est, et aller à un chapitre)
    var dots = document.createElement('div');
    dots.className = 'tl-dots';
    dots.setAttribute('aria-label', 'Chapitres');
    chapters.forEach(function (ch, k) {
      var d = document.createElement('button');
      d.type = 'button';
      d.setAttribute('aria-label', ch.querySelector('.kicker').textContent + ' : ' + ch.querySelector('.chapter-title').textContent);
      d.addEventListener('click', function () { ch.scrollIntoView({ inline: 'center', block: 'nearest', behavior: reduce ? 'auto' : 'smooth' }); });
      dots.appendChild(d);
    });
    sc.before(dots);
    function cur() {
      var mid = sc.getBoundingClientRect().left + sc.clientWidth / 2, best = 0, bd = Infinity;
      chapters.forEach(function (ch, k) { var r = ch.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - mid); if (d < bd) { bd = d; best = k; } });
      Array.prototype.forEach.call(dots.children, function (b, k) { b.setAttribute('aria-current', k === best ? 'true' : 'false'); });
    }
    sc.addEventListener('scroll', cur, { passive: true }); cur();
  })();

  // Barres de progression, bouton « Quiz du chapitre », badges de quiz
  chapters.forEach(function (ch, ci) {
    ch.dataset.chap = 'chap-' + ch.dataset.chapId;
    var card = ch.querySelector('.chapter-card');
    var p = document.createElement('div');
    p.className = 'chapter-progress';
    p.innerHTML = '<div class="bar" aria-hidden="true"><span></span></div><span class="count"></span>';
    card.appendChild(p);
    var q = document.createElement('div');
    q.className = 'chapter-progress quizbar';
    q.innerHTML = '<div class="bar" aria-hidden="true"><span></span></div><span class="count"></span>';
    card.appendChild(q);
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'chap-quiz';
    b.addEventListener('click', function () { openChapterQuiz(ch, b); });
    card.appendChild(b);
  });
  allConcepts.forEach(function (el) {
    var badge = document.createElement('span');
    badge.className = 'qbadges';
    badge.setAttribute('aria-hidden', 'true');
    el.appendChild(badge);
  });
}
