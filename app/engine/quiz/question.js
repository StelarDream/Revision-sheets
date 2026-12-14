// Une question : affichage, réponse, vérification, points (barème), indice, « Voir la réponse ».

import { S } from '../state.js';
import { $, arr, fmtPts, icon, short, shuffle } from '../core/format.js';
import { hintCostVal, hintLabel, qTier } from '../core/settings.js';
import { locked } from './guard.js';
import { CHEER, examLive, tick } from './live.js';
import { renderReady } from './ready.js';
import { renderResults } from './results.js';
import { TYPE_LABEL, askAbandon, runPts, syncClock } from './run.js';
import { reduce, zoomBody } from '../ui/zoom.js';

// Barème : vrai/faux 1 ou 0 · QCM (nb de faux choix − faux choix cliqués) / nb de faux choix
// · numérique et compléter : multiplié par (1 − decay) à chaque essai faux · indice : voir Réglages
export const CFG = { decay: 0.5 };

export function qInfo(node) {
  var type = node.dataset.type;
  var ans = node.dataset.answer;
  var info = { type: type, node: node };
  if (type === 'mcq') {
    info.options = arr(node.querySelectorAll('.q-options > li')).map(function (li) { return li.innerHTML; });
    info.answers = ans.split(',').map(function (s) { return parseInt(s, 10); });
  } else if (type === 'tf') info.answer = ans;
  else if (type === 'numeric') { info.answer = parseFloat(ans); info.tol = node.dataset.tolerance ? parseFloat(node.dataset.tolerance) : Math.max(1e-9, 1e-6 * Math.abs(info.answer)); }
  else info.answers = ans.split('|');
  return info;
}

export function part(node, cls) { var e = node.querySelector('.' + cls); return e ? e.innerHTML : ''; }

export function renderQ() {
  if (!S.run) return;
  if (S.run.started === false) { renderReady(); return; }
  syncClock(S.run);
  if (S.run.i >= S.run.qs.length) { examLive(false); renderResults(); return; }
  var node = S.run.qs[S.run.i], info = qInfo(node), st = S.run.st[S.run.i];
  var C = S.run.cfg || {};
  var h = '<div class="qz-head"><span>' + (C.hideProg ? '' : 'Question ' + (S.run.i + 1) + ' / ' + S.run.qs.length +
    ' · <span class="qz-live" id="qz-live">' + short(runPts(S.run)) + ' pt</span>') +
    '</span>' +
    '<span class="qz-head-right"><span class="qz-type">' + TYPE_LABEL[info.type] + '</span>' +
    '<button type="button" class="qz-abandon" id="qz-abandon">' + (S.run.noLook ? 'Abandonner (le reste compte 0)' : 'Quitter sans enregistrer') + '</button></span></div>' +
    (C.hideProg ? '' : '<div class="qz-track"><span style="width:' + Math.round(100 * S.run.i / S.run.qs.length) + '%"></span></div>');
  if (C.hideNames) $('zoom-title').textContent = CHEER[(S.run.i * 7 + S.run.qs.length) % CHEER.length];
  else $('zoom-title').innerHTML = node.closest('.concept').querySelector('.open').innerHTML;
  h += '<div class="qz-text">' + part(node, 'q-text') + '</div>';

  if (info.type === 'mcq') {
    if (!st.order) { var ids = info.options.map(function (_, k) { return k + 1; }); st.order = (C.shufOpts === false || node.dataset.fixed !== undefined) ? ids : shuffle(ids); }
    var multi = info.answers.length > 1;
    if (multi) h += '<div class="qz-need" id="qz-need"></div>';
    h += '<div class="qz-opts' + (multi ? ' multi' : '') + '" role="group">';
    st.order.forEach(function (k) {
      h += '<button type="button" class="qz-opt" data-k="' + k + '" aria-pressed="false">' + info.options[k - 1] + '</button>';
    });
    h += '</div>';
  } else if (info.type === 'tf') {
    h += '<div class="qz-opts qz-tf" role="group"><button type="button" class="qz-opt" data-k="true" aria-pressed="false">Vrai</button>' +
      '<button type="button" class="qz-opt" data-k="false" aria-pressed="false">Faux</button></div>';
  } else {
    h += '<div class="qz-input-row"><input class="qz-input" id="qz-input" type="text" autocomplete="off" spellcheck="false" aria-label="Ta réponse"' +
      ' placeholder="' + (info.type === 'numeric' ? 'Un nombre ou une expression : -2, 1/3, sqrt(2)…' : 'Ta réponse') + '"></div>';
    if (info.type === 'numeric') h += '<div class="qz-note">Accepté : <code>1/3</code>, <code>2*pi</code>, <code>sqrt(2)</code>, <code>3e-4</code>, virgule ou point.</div>';
  }
  var hint = part(node, 'q-hint');
  if (hint && st.hint) h += '<div class="qz-hint"><b class="lab">Indice (' + hintLabel() + ') · </b>' + hint + '</div>';
  h += '<div id="qz-fb"></div><div class="qz-actions" id="qz-actions"></div>';
  zoomBody.innerHTML = h;
  zoomBody.scrollTop = 0;

  $('qz-abandon').addEventListener('click', askAbandon);
  examLive(locked());
  tick();

  if (info.type === 'mcq' || info.type === 'tf') {
    arr(zoomBody.querySelectorAll('.qz-opt')).forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.disabled) return;
        var single = info.type === 'tf' || info.answers.length === 1;
        if (single) arr(zoomBody.querySelectorAll('.qz-opt')).forEach(function (o) { if (o !== b && !o.disabled) o.setAttribute('aria-pressed', 'false'); });
        b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
        updateSubmit(info, st);
      });
    });
    // rétablir les choix déjà verrouillés (après un indice)
    st.found.forEach(function (k) { lockOpt(k, 'ok'); });
    st.koOpts.forEach(function (k) { lockOpt(k, 'ko'); });
  } else {
    var inp = $('qz-input');
    inp.addEventListener('input', function () { inp.classList.remove('ko'); updateSubmit(info, st); });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); if (!$('qz-submit').disabled) submit(); } });
  }
  renderActions(info, st);
  if (st.done) showDone(info, st);
  else updateSubmit(info, st);
  var first = zoomBody.querySelector('.qz-opt:not(:disabled), .qz-input');
  if (first && document.activeElement !== $('zoom-close')) first.focus();
}

export function lockOpt(k, cls) {
  var b = zoomBody.querySelector('.qz-opt[data-k="' + k + '"]');
  if (b) { b.classList.add(cls); b.disabled = true; b.setAttribute('aria-pressed', 'false'); }
}

export function renderActions(info, st) {
  var a = $('qz-actions'), h = '';
  if (!st.done) {
    var C2 = S.run.cfg || {};
    h += '<span class="qz-left">' + (part(info.node, 'q-hint') && !st.hint && !C2.noHint ? '<button type="button" class="qz-btn" id="qz-hintb">Indice (' + hintLabel() + ')</button>' : '') +
      '<button type="button" class="qz-btn" id="qz-giveup">' + (C2.noAns ? 'Passer (0 pt)' : 'Voir la réponse (0 pt)') + '</button></span>';
    h += '<button type="button" class="qz-btn primary" id="qz-submit" disabled>Valider</button>';
  } else {
    h += '<span class="qz-pts" id="qz-pts" data-tier="' + qTier(st) + '" role="status" aria-label="Points gagnés : ' + fmtPts(st.pts) + '">+' + fmtPts(0) + '</span>';
    h += '<button type="button" class="qz-btn primary" id="qz-next">' + (S.run.i + 1 < S.run.qs.length ? 'Suivant →' : 'Voir le résultat') + '</button>';
  }
  a.innerHTML = h;
  if ($('qz-submit')) $('qz-submit').addEventListener('click', submit);
  if ($('qz-giveup')) armConfirm($('qz-giveup'), (S.run.cfg && S.run.cfg.noAns) ? 'Passer ? Confirmer' : 'Tu peux l\'avoir ! Confirmer ?', giveUp);
  if ($('qz-hintb')) armConfirm($('qz-hintb'), 'Sûr ? ' + hintLabel() + ' · confirmer', function () { st.hint = true; renderQ(); });
  if ($('qz-next')) $('qz-next').addEventListener('click', function () { S.run.i++; renderQ(); });
}

// Bouton à confirmer : le 1er clic change son texte, le 2e clic agit. Il revient seul après 5 s.
export function armConfirm(btn, armedLabel, action) {
  if (!btn) return;
  var label = btn.textContent, timer = null;
  btn.addEventListener('click', function () {
    if (btn.classList.contains('armed')) { clearTimeout(timer); action(); return; }
    btn.classList.add('armed'); btn.textContent = armedLabel;
    timer = setTimeout(function () { btn.classList.remove('armed'); btn.textContent = label; }, 5000);
  });
}

export function updateSubmit(info, st) {
  var btn = $('qz-submit'); if (!btn) return;
  if (info.type === 'mcq') {
    var remaining = info.answers.length - st.found.length;
    var sel = zoomBody.querySelectorAll('.qz-opt[aria-pressed="true"]').length;
    var need = $('qz-need');
    if (need) need.textContent = 'Sélectionne ' + remaining + ' réponse' + (remaining > 1 ? 's' : '') + (st.found.length ? ' de plus' : '') + '.';
    btn.disabled = sel !== remaining;
  } else if (info.type === 'tf') btn.disabled = !zoomBody.querySelector('.qz-opt[aria-pressed="true"]');
  else btn.disabled = !$('qz-input').value.trim();
}

// Normalisation d'une réponse écrite : minuscules, sans accents, sans espaces ni LaTeX
export function norm(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[\s{}$\\]/g, '');
}

// Évaluation sûre d'une expression numérique
export function evalNum(raw) {
  var s = raw.replace(/,/g, '.').replace(/π/g, 'pi').replace(/−/g, '-').replace(/×/g, '*').replace(/\^/g, '**');
  var NAMES = { pi: 'Math.PI', e: 'Math.E', sqrt: 'Math.sqrt', sin: 'Math.sin', cos: 'Math.cos', tan: 'Math.tan', exp: 'Math.exp', ln: 'Math.log', log: 'Math.log10' };
  var re = /\s*(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+|[a-zA-Z]+|\*\*|[-+*\/()])\s*/y, out = '', m;
  re.lastIndex = 0;
  while (re.lastIndex < s.length) {
    m = re.exec(s);
    if (!m) return NaN;
    var t = m[1];
    if (/^[a-zA-Z]+$/.test(t)) { if (!NAMES[t.toLowerCase()]) return NaN; t = NAMES[t.toLowerCase()]; }
    out += t;
  }
  try { var v = Function('"use strict"; return (' + out + ');')(); return typeof v === 'number' ? v : NaN; } catch (e) { return NaN; }
}

export function feedback(cls, verdict, html) {
  $('qz-fb').innerHTML = '<div class="qz-fb ' + cls + '" role="status"><b class="verdict">' + verdict + '</b>' + (html || '') + '</div>';
}

export function submit() {
  var node = S.run.qs[S.run.i], info = qInfo(node), st = S.run.st[S.run.i];
  var hintCost = st.hint ? hintCostVal() : 0;

  if (info.type === 'tf') {
    var given = zoomBody.querySelector('.qz-opt[aria-pressed="true"]').dataset.k;
    st.done = true; st.correct = given === info.answer;
    st.pts = st.correct ? Math.max(0, 1 - hintCost) : 0;
    st.given = given;
    return showDone(info, st);
  }

  if (info.type === 'mcq') {
    var picked = arr(zoomBody.querySelectorAll('.qz-opt[aria-pressed="true"]')).map(function (b) { return parseInt(b.dataset.k, 10); });
    picked.forEach(function (k) {
      if (info.answers.indexOf(k) >= 0) { st.found.push(k); lockOpt(k, 'ok'); }
      else { st.koOpts.push(k); lockOpt(k, 'ko'); }
    });
    if (st.found.length === info.answers.length) {
      var nWrong = info.options.length - info.answers.length;
      st.done = true; st.correct = true;
      st.pts = Math.max(0, (nWrong ? (nWrong - st.koOpts.length) / nWrong : 1) - hintCost);
      return showDone(info, st);
    }
    var left = info.answers.length - st.found.length;
    feedback('part', 'Pas encore.', '<p>Il reste ' + left + ' bonne' + (left > 1 ? 's' : '') + ' réponse' + (left > 1 ? 's' : '') + ' à trouver. Chaque mauvais choix coûte des points.</p>');
    return updateSubmit(info, st);
  }

  // numeric / fill
  var inp = $('qz-input'), raw = inp.value.trim(), ok, key;
  if (info.type === 'numeric') {
    var v = evalNum(raw);
    if (isNaN(v)) { feedback('part', 'Je ne comprends pas cette expression.', '<p>Essaie par exemple <code>-2</code>, <code>1/3</code> ou <code>sqrt(2)</code>.</p>'); return; }
    ok = Math.abs(v - info.answer) <= info.tol; key = v;
    var dup = st.wrong.some(function (w) { return Math.abs(w - v) <= info.tol; });
  } else {
    key = norm(raw);
    ok = info.answers.some(function (a) { return norm(a) === key; });
    var dup = st.wrong.indexOf(key) >= 0;
  }
  if (ok) {
    st.done = true; st.correct = true; st.given = raw;
    st.pts = Math.max(0, Math.pow(1 - CFG.decay, st.wrong.length) - hintCost);
    inp.classList.add('ok'); inp.disabled = true;
    return showDone(info, st);
  }
  if (!dup) st.wrong.push(key);
  inp.classList.add('ko'); inp.select();
  feedback('ko', dup ? 'Tu as déjà essayé cette réponse.' : 'Faux.', ((S.run.cfg && S.run.cfg.noAns) ? '<p>Réessaie, ou passe la question (0 point).</p>' : '<p>Réessaie, ou regarde la réponse (0 point pour cette question).</p>'));
  renderActions(info, st); updateSubmit(info, st);
}

export function giveUp() {
  var node = S.run.qs[S.run.i], info = qInfo(node), st = S.run.st[S.run.i];
  st.done = true; st.correct = false; st.pts = 0; st.gaveUp = true; st.skipped = !!(S.run.cfg && S.run.cfg.noAns);
  var inp = $('qz-input'); if (inp) inp.disabled = true;
  showDone(info, st);
}

export function showDone(info, st) {
  var node = S.run.qs[S.run.i];
  syncClock(S.run); tick();
  if (st.skipped) {
    arr(zoomBody.querySelectorAll('.qz-opt')).forEach(function (b) { b.disabled = true; b.setAttribute('aria-pressed', 'false'); });
    var ip = $('qz-input'); if (ip) ip.disabled = true;
    feedback('ko', 'Question passée.', '<p>La réponse reste cachée : tu la verras plus tard, dans le détail de la tentative.</p>');
    renderActions(info, st); animatePoints(0, qTier(st));
    var nx0 = $('qz-next'); if (nx0) nx0.focus();
    return;
  }
  if (info.type === 'mcq') {
    info.answers.forEach(function (k) { if (st.found.indexOf(k) < 0) lockOpt(k, 'ok'); });
    arr(zoomBody.querySelectorAll('.qz-opt')).forEach(function (b) { b.disabled = true; });
  }
  if (info.type === 'tf') {
    arr(zoomBody.querySelectorAll('.qz-opt')).forEach(function (b) {
      b.disabled = true; b.setAttribute('aria-pressed', 'false');
      if (b.dataset.k === info.answer) b.classList.add('ok');
      else if (b.dataset.k === st.given) b.classList.add('ko');
    });
  }
  if ((info.type === 'numeric' || info.type === 'fill')) {
    var inp = $('qz-input');
    if (inp) { inp.disabled = true; if (st.given) inp.value = st.given; }
  }
  var answerLine = '';
  if (st.gaveUp && (info.type === 'numeric' || info.type === 'fill')) answerLine = '<p>Réponse attendue : <b>' + (info.type === 'numeric' ? String(info.answer).replace('.', ',') : info.answers[0]) + '</b></p>';
  var verdict = st.correct ? (st.pts >= 0.999 ? 'Juste !' : (st.pts > 0.1 ? 'Juste, après quelques essais.' : 'Trouvé, mais avec trop d\'erreurs.')) : (st.gaveUp ? 'Réponse affichée.' : 'Faux.');
  feedback(st.correct ? 'ok' : 'ko', verdict, answerLine + '<p>' + part(node, 'q-explain') + '</p>');
  renderActions(info, st);
  animatePoints(st.pts, qTier(st));
  var lv = $('qz-live'); if (lv) lv.textContent = short(runPts(S.run)) + ' pt';
  var nx = $('qz-next'); if (nx) nx.focus();
}

// Petite animation des points : le badge « saute » et le nombre monte de 0 au score
export function animatePoints(pts, t) {
  var el = $('qz-pts'); if (!el) return;
  var ic = icon(t) + ' ';
  if (reduce) { el.textContent = ic + '+' + fmtPts(pts); return; }
  el.classList.add('pop');
  var t0 = null, dur = 550;
  function frame(t) {
    if (!t0) t0 = t;
    var k = Math.min(1, (t - t0) / dur), ease = 1 - Math.pow(1 - k, 3);
    el.textContent = ic + '+' + fmtPts(Math.round(100 * pts * ease) / 100);
    if (k < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
