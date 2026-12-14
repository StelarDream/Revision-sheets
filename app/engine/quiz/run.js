// La vie d'un test : démarrer, mettre en pause, reprendre, enregistrer la tentative, abandonner.

import { S } from '../state.js';
import { $ } from '../core/format.js';
import { perQ } from '../core/settings.js';
import { qsave } from '../core/storage.js';
import { buildViews, prune } from '../core/views.js';
import { examLive } from './live.js';
import { effective, orderNodes, prep, shapeOf, shuffleOptions } from './prep.js';
import { renderQ } from './question.js';
import { renderResults } from './results.js';
import { showModal } from '../ui/modal.js';
import { refresh } from '../ui/timeline.js';

export function elapsed(r) { return (r.elapsed || 0) + (r.t0 ? (Date.now() - r.t0) / 1000 : 0); }

export function budget(r) { return perQ() * r.qs.length; }

export function runPts(r) { var t = 0; r.st.forEach(function (x) { t += x.pts; }); return t; }

export function liveRun(id) { return S.paused[id] || (S.run && S.run.key === id && S.run.started !== false && S.run.i < S.run.qs.length ? S.run : null); }

// Quiz en cours : gardé (un par concept et un par chapitre) jusqu'à l'écran de résultat,
// même si on change d'onglet, de concept, ou si on ferme le panneau.
export function pauseRun() {
  if (S.run && S.run.t0) { S.run.elapsed = elapsed(S.run); S.run.t0 = null; }
  if (S.run && S.run.started !== false && S.run.i < S.run.qs.length) S.paused[S.run.key] = S.run;
  S.run = null;
  examLive(false);
}

export function resumeRun(key) {
  S.run = S.paused[key]; delete S.paused[key];
  syncClock(S.run);
  renderQ();
}

// Le chrono tourne seulement pendant qu'une question attend sa réponse.
// Après « Valider » (ou « Voir la réponse »), il s'arrête jusqu'à « Suivant ».
export function syncClock(r) {
  var on = !!(r && r.started && r.i < r.qs.length && !r.st[r.i].done);
  if (on && !r.t0) r.t0 = Date.now();
  if (!on && r && r.t0) { r.elapsed = elapsed(r); r.t0 = null; }
}

export const TYPE_LABEL = { mcq: 'QCM', tf: 'Vrai / Faux', numeric: 'Numérique', fill: 'Compléter' };

// skipReady : vrai pour « Recommencer » (on vient de finir, pas besoin de redemander)
export function freshState(n) { return n.map(function () { return { wrong: [], found: [], koOpts: [], hint: false, done: false, pts: 0, order: null }; }); }

export function startQuiz(key, nodes, chapterMode, skipReady, cfgOver) {
  var prevHead = S.run && S.run.key === key ? S.run.head : null;
  if (prevHead) { $('zoom-kicker').textContent = prevHead.k; $('zoom-title').innerHTML = prevHead.t; }
  S.run = {
    key: key, base: nodes, qs: nodes, i: 0, chapter: chapterMode, noLook: false, started: false,
    elapsed: 0, t0: null, st: freshState(nodes)
  };
  if (skipReady) beginRun(cfgOver); else renderQ();
}

// Lance le test avec les réglages de l'écran « Prêt ? »
export function beginRun(cfgOver) {
  var p = (cfgOver && cfgOver.mode) ? cfgOver : prep();
  S.run.cfg = JSON.parse(JSON.stringify(p));
  S.run.head = { k: $('zoom-kicker').textContent, t: $('zoom-title').innerHTML };
  S.run.noLook = p.mode === 'exam';
  S.run.qs = orderNodes(shapeOf(S.run.base), effective(shuffleOptions(shapeOf(S.run.base)), p).e);
  S.run.st = freshState(S.run.qs); S.run.i = 0;
  S.run.started = true; S.run.t0 = Date.now(); S.run.elapsed = 0;
  renderQ();
}

// Enregistre le score une seule fois par tentative
export function recordRun(r) {
  if (r.recorded) return r.recorded;
  if (r.t0) { r.elapsed = elapsed(r); r.t0 = null; }
  var total = runPts(r), score = r.qs.length ? total / r.qs.length : 0;
  buildViews();
  var prev = S.qstore[r.key], wasBest = prev ? prev.best : null;
  var a = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), d: Date.now(), key: r.key,
    mode: r.noLook ? 'exam' : 'quiz', t: Math.round(r.elapsed || 0), ab: r.abandoned ? 1 : 0, cfg: r.cfg || null,
    qs: r.qs.map(function (n, k) {
      var x = r.st[k];
      return { id: n.dataset.qid, wr: (x.koOpts.length ? x.koOpts : x.wrong).slice(), gv: x.given === undefined ? null : x.given, s: x.skipped ? 1 : 0, p: Math.round(x.pts * 1e4) / 1e4, h: x.hint ? 1 : 0, w: x.wrong.length + x.koOpts.length, g: x.gaveUp ? 1 : 0, f: x.done ? 1 : 0 };
    })
  };
  S.log.attempts.push(a); prune(); qsave();
  r.recorded = { total: total, score: score, rec: S.qstore[r.key], wasBest: wasBest, attempt: a };
  return r.recorded;
}

// Abandonner : les questions pas encore faites comptent 0
export function abandonRun() {
  if (!S.run) return;
  S.run.abandoned = true;
  S.run.i = S.run.qs.length;
  examLive(false);
  renderResults();
}

// Hors mode examen : quitter sans enregistrer, retour à l'écran « Prêt ? »
export function discardRun() {
  if (!S.run) return;
  var key = S.run.key, nodes = S.run.base, chap = S.run.chapter;
  delete S.paused[key];
  startQuiz(key, nodes, chap);
  refresh();
}

export function askAbandon() {
  if (S.run.noLook) {
    showModal({
      title: 'Abandonner l\'examen ?',
      html: '<p>Les questions restantes comptent 0.</p><p>Ton score sera enregistré.</p>',
      buttons: [{ label: 'Continuer', cls: 'primary' }, { label: 'Abandonner', cls: 'danger', onClick: abandonRun }]
    });
  } else {
    showModal({
      title: 'Quitter sans enregistrer ?',
      html: '<p>Cette tentative ne sera pas gardée.</p><p>Tu reviendras à l\'écran « Prêt ? ».</p>',
      buttons: [{ label: 'Continuer', cls: 'primary' }, { label: 'Quitter sans enregistrer', cls: 'danger', onClick: discardRun }]
    });
  }
}
