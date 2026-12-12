// Vues calculées à partir de la liste des tentatives.
// Un concept, un chapitre ou le test complet reçoit une entrée si UNE tentative contient toutes ses questions.
// Aussi : limite de l'historique (prune).

import { S } from '../state.js';
import { arr } from './format.js';
import { setting } from './settings.js';

export function groups() {
  if (S.GROUPS) return S.GROUPS;
  S.GROUPS = {}; var all = [];
  arr(document.querySelectorAll('.chapter')).forEach(function (ch, ci) {
    var cq = [];
    arr(ch.querySelectorAll('.concept')).forEach(function (el) {
      var ids = arr(el.querySelectorAll('.quiz .q')).map(function (q) { return q.dataset.qid; });
      S.GROUPS[el.dataset.id] = ids; cq = cq.concat(ids);
    });
    S.GROUPS[ch.dataset.chap] = cq; all = all.concat(cq);
  });
  S.GROUPS.suite = all;
  return S.GROUPS;
}

export function recOf(list) {
  if (!list.length) return null;
  var best = 0; list.forEach(function (e) { best = Math.max(best, e.s); });
  var L = list[list.length - 1];
  return { best: best, last: L.s, attempts: list.length, date: L.d, lastTime: L.t, history: list };
}

export function buildViews() {
  if (!S.viewsDirty) return;
  var G = groups(), all = {}, ex = {};
  S.log.attempts.forEach(function (a) {
    var by = {}; a.qs.forEach(function (q) { by[q.id] = q; });
    function add(key, ids, own) {
      var sum = 0;
      for (var i = 0; i < ids.length; i++) { var q = by[ids[i]]; if (!q || (!own && !q.f)) return; sum += q.p; }
      var e = { s: ids.length ? sum / ids.length : 0, t: Math.round(a.t * ids.length / a.qs.length), d: a.d, x: a.mode === 'exam', a: a.id };
      (all[key] = all[key] || []).push(e);
      if (e.x) (ex[key] = ex[key] || []).push(e);
    }
    Object.keys(G).forEach(function (k) { if (k !== a.key) add(k, G[k], false); });
    if (G[a.key]) add(a.key, G[a.key], true);
    else add(a.key, a.qs.map(function (q) { return q.id; }), true);   // quiz sur mesure
  });
  S.qstore = {}; S.estore = {};
  Object.keys(all).forEach(function (k) { S.qstore[k] = recOf(all[k]); });
  Object.keys(ex).forEach(function (k) { S.estore[k] = recOf(ex[k]); });
  S.viewsDirty = false;
}

export function histMax() { return +setting('histMax', 0) || Infinity; }

// Garder une tentative tant qu'au moins une vue (concept, chapitre, test…) la montre encore
export function pruneList(max) {
  S.viewsDirty = true; buildViews();
  var keep = {};
  Object.keys(S.qstore).forEach(function (k) { S.qstore[k].history.slice(-max).forEach(function (e) { keep[e.a] = 1; }); });
  return S.log.attempts.filter(function (a) { return keep[a.id]; });
}

export function prune() { if (histMax() < Infinity) S.log.attempts = pruneList(histMax()); }

export function attemptById(id) { for (var i = 0; i < S.log.attempts.length; i++) if (S.log.attempts[i].id === id) return S.log.attempts[i]; return null; }
