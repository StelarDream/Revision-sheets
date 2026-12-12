// Le panneau qui s'ouvre sur une carte (ou sur un quiz de chapitre, le test complet…) :
// remplissage, onglets Fiche / Quiz / Annexe, animation, flèches, fermeture.

import { S } from '../state.js';
import { $, arr } from '../core/format.js';
import { save } from '../core/storage.js';
import { liveRun, pauseRun, resumeRun, startQuiz } from '../quiz/run.js';
import { refresh } from './timeline.js';

// ---------------------------------------------------------------
//  Panneau de zoom
// ---------------------------------------------------------------
export const zoom = $('zoom');

// ---------------------------------------------------------------
//  Panneau de zoom
// ---------------------------------------------------------------
export const backdrop = $('backdrop');

// ---------------------------------------------------------------
//  Panneau de zoom
// ---------------------------------------------------------------
export const zoomBody = $('zoom-body');

export const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function chapterOf(el) { return el.closest('.chapter'); }

export function siblings(el) { return arr(chapterOf(el).querySelectorAll('.concept')); }

export function questionsOf(el) { return arr(el.querySelectorAll('.quiz .q')); }

export function fill(el) {
  S.current = el; S.mode = 'concept';
  zoom.classList.remove('chapter-mode');
  var ch = chapterOf(el);
  $('zoom-kicker').textContent = ch.querySelector('.kicker').textContent + ' · ' + ch.querySelector('.chapter-title').textContent;
  $('zoom-title').innerHTML = el.querySelector('.open').innerHTML;
  var list = siblings(el), i = list.indexOf(el);
  $('zoom-pos').textContent = (i + 1) + ' / ' + list.length;
  $('zoom-prev').disabled = i === 0;
  $('zoom-next').disabled = i === list.length - 1;
  pauseRun();
  var n = questionsOf(el).length;
  $('tab-quiz').disabled = !n;
  if (!n && S.tab === 'quiz') S.tab = 'fiche';
  var hasAnnexe = !!el.querySelector('.annexe');
  $('tab-annexe').hidden = !hasAnnexe;
  if (!hasAnnexe && S.tab === 'annexe') S.tab = 'fiche';
  syncStatus();
  showTab(S.tab);
}

export function labelQuizTab() {
  if (!S.current) return;
  var n = questionsOf(S.current).length, live = liveRun(S.current.dataset.id);
  $('tab-quiz').textContent = 'Quiz' + (n ? ' (' + n + ')' : '') + (live && S.tab !== 'quiz' ? ' · en cours' : '');
}

export function syncStatus() {
  var s = (S.current && S.store[S.current.dataset.id]) || 'none';
  arr(zoom.querySelectorAll('.status button')).forEach(function (b) {
    b.setAttribute('aria-pressed', b.dataset.value === s ? 'true' : 'false');
  });
}

export function showTab(t) {
  if (S.tab === 'quiz' && t !== 'quiz') pauseRun();
  S.tab = t;
  zoom.classList.toggle('tab-quiz', t === 'quiz');
  $('tab-fiche').setAttribute('aria-selected', t === 'fiche' ? 'true' : 'false');
  $('tab-quiz').setAttribute('aria-selected', t === 'quiz' ? 'true' : 'false');
  $('tab-annexe').setAttribute('aria-selected', t === 'annexe' ? 'true' : 'false');
  zoomBody.scrollTop = 0;
  if (t === 'fiche') zoomBody.innerHTML = S.current.querySelector('.detail').innerHTML;
  else if (t === 'annexe') zoomBody.innerHTML = S.current.querySelector('.annexe').innerHTML;
  else if (S.paused[S.current.dataset.id]) resumeRun(S.current.dataset.id);
  else startQuiz(S.current.dataset.id, questionsOf(S.current), false);
  labelQuizTab();
}

export function fromTransform(el) {
  var c = el.getBoundingClientRect(), z = zoom.getBoundingClientRect();
  return 'translate(' + (c.left - z.left) + 'px,' + (c.top - z.top) + 'px) scale(' + (c.width / z.width) + ',' + (c.height / z.height) + ')';
}

export function animateIn(el) {
  zoom.classList.add('on'); backdrop.classList.add('on');
  if (!reduce) {
    zoom.classList.remove('animating');
    zoom.style.transform = fromTransform(el); zoom.style.opacity = '0.4';
    zoom.getBoundingClientRect();
    zoom.classList.add('animating');
    zoom.style.transform = 'none'; zoom.style.opacity = '1';
  }
  $('zoom-close').focus();
}

export function open(el) { S.opener = el.querySelector('.open'); S.originEl = el; S.tab = S.paused[el.dataset.id] ? 'quiz' : 'fiche'; fill(el); animateIn(el); }

export function openChapterQuiz(ch, btn) {
  loadChapterQuiz(ch, btn);
  animateIn(S.originEl);
}

export function loadChapterQuiz(ch, btn) {
  S.opener = btn; S.originEl = ch.querySelector('.chapter-card'); S.current = null; S.mode = 'chapter';
  zoom.classList.remove('tab-quiz');
  zoom.classList.add('chapter-mode');
  $('zoom-kicker').textContent = ch.querySelector('.kicker').textContent + ' · quiz du chapitre';
  $('zoom-title').textContent = ch.querySelector('.chapter-title').textContent;
  if (S.paused[ch.dataset.chap]) resumeRun(ch.dataset.chap);
  else {
    var qs = [];
    arr(ch.querySelectorAll('.concept')).forEach(function (el) { qs = qs.concat(questionsOf(el)); });
    startQuiz(ch.dataset.chap, qs, true);
  }
}

export function close() {
  if (!zoom.classList.contains('on')) return;
  var el = S.originEl;
  backdrop.classList.remove('on');
  pauseRun(); refresh();
  zoom.classList.remove('names-hidden', 'quiz-live', 'exam-live'); document.body.classList.remove('exam-on');
  function done() {
    zoom.classList.remove('on', 'animating');
    zoom.style.transform = ''; zoom.style.opacity = '';
    if (S.opener) S.opener.focus();
  }
  if (reduce || !el) done();
  else {
    zoom.classList.add('animating');
    zoom.style.transform = fromTransform(el); zoom.style.opacity = '0';
    setTimeout(done, 320);
  }
}

export function step(d) {
  if (!S.current || S.mode !== 'concept') return;
  var list = siblings(S.current), i = list.indexOf(S.current) + d;
  if (i >= 0 && i < list.length) { S.originEl = list[i]; S.opener = list[i].querySelector('.open'); fill(list[i]); }
}

export function allNodes() { var a = []; arr(document.querySelectorAll('.chapter')).forEach(function (ch) { arr(ch.querySelectorAll('.concept')).forEach(function (el) { a = a.concat(questionsOf(el)); }); }); return a; }

export function openSuite(btn) {
  S.opener = btn; S.originEl = btn; S.current = null; S.mode = 'chapter';
  zoom.classList.remove('tab-quiz'); zoom.classList.add('chapter-mode');
  $('zoom-kicker').textContent = 'Tout le cours';
  $('zoom-title').textContent = 'Test complet';
  if (S.paused.suite) resumeRun('suite'); else startQuiz('suite', allNodes(), true);
  animateIn(btn);
}

export function setStatus(v) {
  if (!S.current) return;
  if (v === 'none') delete S.store[S.current.dataset.id]; else S.store[S.current.dataset.id] = v;
  save(); refresh(); syncStatus();
}
