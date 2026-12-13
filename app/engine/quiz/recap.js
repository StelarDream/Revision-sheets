// Le récapitulatif d'une tentative : arbre concepts › questions › détails,
// et la petite ligne qui propose un statut (Compris / À revoir).

import { S } from '../state.js';
import { arr, esc, fmtPts, icon, pct } from '../core/format.js';
import { goldMark, passMark, tier } from '../core/settings.js';
import { save } from '../core/storage.js';
import { part, qInfo } from './question.js';
import { allConcepts, refresh } from '../ui/timeline.js';
import { setStatus } from '../ui/zoom.js';

// ── Détail d'une tentative : concepts › questions › détails ──
export function qnode(id) { return document.querySelector('.q[data-qid="' + id + '"]'); }

export function qDetail(q, node) {
  var info = qInfo(node), h = '';
  var show = function (lab, v) { h += '<div class="qd-row"><span class="qd-lab">' + lab + '</span><span>' + v + '</span></div>'; };
  if (!q.f) show('État', 'Pas faite');
  else if (q.s) show('État', 'Passée (0 pt)');
  else if (q.g) show('État', 'Réponse affichée (0 pt)');
  if (q.h) show('Indice', 'utilisé');
  if (info.type === 'mcq') {
    if (q.wr && q.wr.length) show('Choix faux', q.wr.map(function (k) { return info.options[k - 1]; }).join(' · '));
    show('Bonne réponse', info.answers.map(function (k) { return info.options[k - 1]; }).join(' · '));
  } else if (info.type === 'tf') {
    if (q.gv !== null && q.gv !== undefined) show('Ta réponse', q.gv === 'true' ? 'Vrai' : 'Faux');
    show('Bonne réponse', info.answer === 'true' ? 'Vrai' : 'Faux');
  } else {
    if (q.wr && q.wr.length) show('Essais faux', q.wr.map(esc).join(' · '));
    if (q.gv) show('Ta réponse', esc(q.gv));
    show('Réponse attendue', info.type === 'numeric' ? String(info.answer).replace('.', ',') : esc(info.answers[0]));
  }
  var ex = part(node, 'q-explain'); if (ex) h += '<div class="qd-explain">' + ex + '</div>';
  return h;
}

export function qList(qs) {
  return '<div class="qt-list">' + qs.map(function (q, k) {
    var node = qnode(q.id); if (!node) return '';
    var qt = q.f ? (q.p >= 0.999 ? 'gold' : (q.p > 0 ? 'mid' : 'low')) : 'low';
    return '<details class="qt-q"><summary><span class="qt-n">' + (k + 1) + '.</span><span class="qt-txt">' + part(node, 'q-text') + '</span>' +
      '<span class="pts" data-tier="' + qt + '">' + (q.f ? fmtPts(q.p) : '—') + '</span></summary><div class="qt-body">' + qDetail(q, node) + '</div></details>';
  }).join('') + '</div>';
}

// Proposer un statut : « Pas vu », ou statut en désaccord avec le score
export function suggestion(id, sc) {
  var st = S.store[id];
  if (!st) return { pick: sc >= 0.75 ? 'done' : 'review', text: 'Tu n\'as pas encore noté ce concept. Où en es-tu ?', small: 'Pas encore noté' };
  if (st === 'done' && sc < passMark()) return { pick: 'review', text: 'Noté « Compris », mais ' + pct(sc) + ' ici. À revoir ?', small: 'Noté Compris · ' + pct(sc) };
  if (st === 'review' && sc >= goldMark()) return { pick: 'done', text: 'Noté « À revoir », mais ' + pct(sc) + ' ici. Compris ?', small: 'Noté À revoir · ' + pct(sc) };
  return null;
}

export function suggLine(id, sc) {
  var sg = suggestion(id, sc); if (!sg) return '';
  return '<div class="qt-sugg"><span>' + sg.small + '</span><span class="qt-sb">' +
    '<button type="button" class="mini' + (sg.pick === 'done' ? ' on-done' : '') + '" data-mark="done" data-id="' + id + '">Compris</button>' +
    '<button type="button" class="mini' + (sg.pick === 'review' ? ' on-review' : '') + '" data-mark="review" data-id="' + id + '">À revoir</button>' +
    '<button type="button" class="mini x" data-mark="skip" data-id="' + id + '" aria-label="Ignorer">✕</button></span></div>';
}

export function markId(id, v) {
  if (S.current && S.current.dataset.id === id) { setStatus(v); return; }
  S.store[id] = v; save(); refresh();
}

export function wireMarks(root) {
  arr(root.querySelectorAll('[data-mark]')).forEach(function (b) {
    b.addEventListener('click', function (e) {
      e.preventDefault();
      var box = b.closest('.qz-mark, .qt-sugg'), v = b.dataset.mark;
      if (v !== 'skip') markId(b.dataset.id, v);
      if (v === 'skip') { box.remove(); return; }
      box.innerHTML = '<span class="done-note">Noté : <b>' + (v === 'done' ? 'Compris' : 'À revoir') + '</b></span>';
      // La confirmation reste un instant, puis s'efface
      setTimeout(function () { box.classList.add('gone'); setTimeout(function () { box.remove(); }, 400); }, 1400);
    });
  });
}

export function conceptTree(A, so, noSugg) {   // noSugg : pas de suggestion de statut (vue Historique)
  var by = {}, order = [];
  A.qs.forEach(function (q) {
    var node = qnode(q.id); if (!node) return;
    var c = node.closest('.concept'), id = c.dataset.id;
    if (!by[id]) { by[id] = { el: c, id: id, qs: [], pts: 0, idx: allConcepts.indexOf(c) }; order.push(id); }
    by[id].qs.push(q); by[id].pts += q.p;
  });
  var rows = order.map(function (id) { var r = by[id]; r.sc = r.pts / r.qs.length; return r; });
  rows.sort(function (a, b) { if (so === 'course') return a.idx - b.idx; var d = a.sc - b.sc; return so === 'strong' ? -d : d; });
  return rows.map(function (r) {
    var sg = suggestion(r.id, r.sc);
    return '<details class="qt-c"><summary><span class="qt-txt">' + r.el.querySelector('.open').innerHTML + '</span>' +
      '<span class="pts" data-tier="' + tier(r.sc) + '">' + icon(tier(r.sc)) + ' ' + pct(r.sc) + '</span></summary>' +
      (noSugg ? '' : suggLine(r.id, r.sc)) +
      qList(r.qs) + '</details>';
  }).join('');
}
