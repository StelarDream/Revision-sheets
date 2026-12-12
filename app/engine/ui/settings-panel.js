// Le panneau ⚙ Réglages : thème, seuils, temps, indice, historique, sauvegarde (export / import), remises à zéro.

import { S } from '../state.js';
import { $, arr, clock } from '../core/format.js';
import { goldMark, hintCostVal, passMark, perQ, setting } from '../core/settings.js';
import { SUBJ, osave, qsave, save } from '../core/storage.js';
import { pruneList } from '../core/views.js';
import { pauseRun } from '../quiz/run.js';
import { showModal } from './modal.js';
import { refresh } from './timeline.js';
import { animateIn, zoom, zoomBody } from './zoom.js';

// ── Réglages ──
export function openSettings(btn) {
  S.opener = btn; S.originEl = btn; S.current = null; S.mode = 'settings';
  pauseRun();
  zoom.classList.add('chapter-mode'); zoom.classList.remove('tab-quiz');
  $('zoom-kicker').textContent = 'Réglages';
  $('zoom-title').textContent = 'Préférences';
  renderSettings();
  animateIn(btn);
}

export function renderSettings() {
  var th = setting('theme', 'system'), ref = setting('ref', 'best');
  function seg(name, val, choices) {
    return '<div class="seg" role="group">' + choices.map(function (c) {
      return '<button type="button" data-set="' + name + '" data-val="' + c[0] + '" aria-pressed="' + (String(val) === String(c[0])) + '">' + c[1] + '</button>';
    }).join('') + '</div>';
  }
  zoomBody.innerHTML =
    '<div class="set-row"><span class="lbl">Thème</span>' + seg('theme', th, [['system', 'Système'], ['light', 'Clair'], ['dark', 'Sombre']]) + '</div>' +
    '<div class="set-row"><span class="lbl">Seuil de réussite<span class="sub">En dessous : ✗.</span></span>' +
    '<span class="rng"><input type="range" id="set-pass" min="10" max="85" step="5" value="' + Math.round(100 * passMark()) + '" aria-label="Seuil de réussite"> <output id="out-pass"></output></span></div>' +
    '<div class="set-row"><span class="lbl">Seuil de perfectionnement<span class="sub">À partir de : ★.</span></span>' +
    '<span class="rng"><input type="range" id="set-gold" min="60" max="100" step="5" value="' + Math.round(100 * goldMark()) + '" aria-label="Seuil de perfectionnement"> <output id="out-gold"></output></span></div>' +
    '<div class="set-row"><span class="lbl">Score de référence<span class="sub">Utilisé sur les cartes, les barres et dans « Composer un quiz ».</span></span>' +
    seg('ref', ref, [['best', 'Meilleur'], ['last', 'Dernier']]) + '</div>' +
    '<div class="set-row"><span class="lbl">Historique gardé<span class="sub">Tentatives gardées par concept, chapitre ou test.</span></span>' +
    '<div class="seg" role="group">' + [[10, '10'], [20, '20'], [50, '50'], [100, '100'], [0, '∞']].map(function (c) {
      return '<button type="button" data-hmax="' + c[0] + '" aria-pressed="' + (+setting('histMax', 0) === c[0]) + '">' + c[1] + '</button>';
    }).join('') + '</div></div>' +
    '<div class="set-row"><span class="lbl">Temps par question<span class="sub">Base du chrono (conseillé, ou limite en mode examen).</span></span>' +
    '<span class="rng"><input type="range" id="set-perq" min="30" max="300" step="15" value="' + perQ() + '" aria-label="Temps par question"> <output id="out-perq"></output></span></div>' +
    '<div class="set-row"><span class="lbl">Pénalité d\'indice<span class="sub">Points retirés à la question quand on prend l\'indice.</span></span>' +
    '<span class="rng"><input type="range" id="set-hint" min="0" max="50" step="5" value="' + Math.round(100 * hintCostVal()) + '" aria-label="Pénalité d\'indice"> <output id="out-hint"></output></span></div>' +
    '<div class="set-row"><span class="lbl">Sauvegarde<span class="sub">Progression, scores, historique et réglages, pour changer d\'ordinateur ou de navigateur.</span></span><span class="set-danger" style="gap: 8px">' +
    '<button type="button" class="qz-btn" id="set-export" style="color: var(--ink); border-color: var(--line)">Exporter (.json)</button>' +
    '<button type="button" class="qz-btn" id="set-import" style="color: var(--ink); border-color: var(--line)">Importer…</button>' +
    '<input type="file" id="set-file" accept="application/json,.json" hidden></span></div>' +
    '<div class="set-row"><span class="lbl">Données<span class="sub">Gardées dans ce navigateur.</span></span><span class="set-danger">' +
    '<button type="button" class="qz-btn" id="set-reset">Remettre « Compris » à zéro</button>' +
    '<button type="button" class="qz-btn" id="set-reset-quiz">Effacer les quiz</button>' +
    '<button type="button" class="qz-btn" id="set-reset-opts">Réglages par défaut</button></span></div>';
  function outs() {
    $('out-pass').textContent = $('set-pass').value + ' %';
    $('out-gold').textContent = $('set-gold').value + ' %';
    $('out-perq').textContent = clock(+$('set-perq').value);
    var hv = +$('set-hint').value; $('out-hint').textContent = hv ? '−' + (hv / 100).toFixed(2).replace('.', ',') + ' pt' : 'aucune';
  }
  outs();
  arr(zoomBody.querySelectorAll('[data-hmax]')).forEach(function (b) {
    b.addEventListener('click', function () {
      var v = +b.dataset.hmax, kept = v ? pruneList(v) : S.log.attempts, lost = S.log.attempts.length - kept.length;
      function apply() { S.opts.histMax = v; osave(); if (lost) { S.log.attempts = kept; qsave(); } refresh(); renderSettings(); var f = zoomBody.querySelector('[data-hmax="' + v + '"]'); if (f) f.focus(); }
      if (!lost) { apply(); return; }
      showModal({
        title: 'Effacer ' + lost + ' tentative' + (lost > 1 ? 's' : '') + ' ?', html: '<p>Avec cette limite, les plus anciennes ne sont plus gardées.</p>',
        buttons: [{ label: 'Annuler', cls: 'primary' }, { label: 'Effacer', cls: 'danger', onClick: apply }]
      });
    });
  });
  arr(zoomBody.querySelectorAll('[data-set]')).forEach(function (b) {
    b.addEventListener('click', function () {
      var v = b.dataset.val; S.opts[b.dataset.set] = v === 'true' ? true : v === 'false' ? false : v;
      osave(); refresh(); renderSettings();
      zoomBody.querySelector('[data-set="' + b.dataset.set + '"][data-val="' + v + '"]').focus();
    });
  });
  $('set-pass').addEventListener('input', function () {
    S.opts.pass = +this.value / 100;
    if (goldMark() < S.opts.pass + 0.05) { S.opts.gold = Math.min(1, S.opts.pass + 0.05); $('set-gold').value = Math.round(100 * S.opts.gold); }
    outs(); osave(); refresh();
  });
  $('set-gold').addEventListener('input', function () {
    S.opts.gold = +this.value / 100;
    if (passMark() > S.opts.gold - 0.05) { S.opts.pass = Math.max(0.1, S.opts.gold - 0.05); $('set-pass').value = Math.round(100 * S.opts.pass); }
    outs(); osave(); refresh();
  });
  $('set-perq').addEventListener('input', function () { S.opts.perQ = +this.value; outs(); osave(); });
  $('set-hint').addEventListener('input', function () { S.opts.hint = +this.value / 100; outs(); osave(); });
  $('set-export').addEventListener('click', function () {
    var data = { app: 'revision', matiere: SUBJ.id, version: 2, date: new Date().toISOString(), progression: S.store, tentatives: S.log.attempts, reglages: S.opts };
    var blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = SUBJ.id + '-progression-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  });
  $('set-import').addEventListener('click', function () { $('set-file').click(); });
  $('set-file').addEventListener('change', function () {
    var f = this.files[0]; if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      var d;
      try { d = JSON.parse(rd.result); } catch (e) { d = null; }
      var okApp = d && (d.app === 'revision' ? d.matiere === SUBJ.id : (d.app === 'meca-analytique' && SUBJ.id === 'meca-analytique'));
      if (!okApp || typeof d.progression !== 'object' || !Array.isArray(d.tentatives)) {
        showModal({ title: 'Format inconnu', html: '<p>Format inconnu : ce fichier n\'est pas une sauvegarde lisible par cette page.</p>', buttons: [{ label: 'OK', cls: 'primary' }] });
        return;
      }
      var nQuiz = d.tentatives.length, nProg = Object.keys(d.progression).length;
      showModal({
        title: 'Importer cette sauvegarde ?',
        html: '<p>Sauvegarde du ' + new Date(d.date).toLocaleDateString('fr-FR') + ' : ' + nProg + ' statut(s), ' + nQuiz + ' tentative(s).</p>' +
          '<p>Elle <b>remplace</b> ta progression actuelle dans ce navigateur.</p>',
        buttons: [{ label: 'Annuler', cls: 'primary' }, {
          label: 'Remplacer', cls: 'danger', onClick: function () {
            S.store = d.progression; S.log = { attempts: d.tentatives }; S.paused = {};
            if (d.reglages && typeof d.reglages === 'object') { S.opts = d.reglages; osave(); }
            save(); qsave(); refresh(); renderSettings();
          }
        }]
      });
    };
    rd.readAsText(f);
    this.value = '';
  });
  $('set-reset').addEventListener('click', function () {
    showModal({
      title: 'Remettre « Compris » à zéro ?', html: '<p>Les scores de quiz restent.</p>',
      buttons: [{ label: 'Annuler', cls: 'primary' }, { label: 'Remettre à zéro', cls: 'danger', onClick: function () { S.store = {}; save(); refresh(); } }]
    });
  });
  $('set-reset-opts').addEventListener('click', resetOpts);
  $('set-reset-quiz').addEventListener('click', function () {
    showModal({
      title: 'Effacer tous les quiz ?', html: '<p>Scores, historique et quiz en cours. La progression « Compris » reste.</p>',
      buttons: [{ label: 'Annuler', cls: 'primary' }, { label: 'Tout effacer', cls: 'danger', onClick: function () { S.log = { attempts: [] }; S.paused = {}; qsave(); refresh(); } }]
    });
  });
}

// ── Composer un quiz (sur mesure) ──
export function resetOpts() {
  showModal({
    title: 'Remettre les réglages par défaut ?', html: '<p>Thème, mode examen, seuils, temps et pénalité d\'indice. Ta progression et tes scores restent.</p>',
    buttons: [{ label: 'Annuler', cls: 'primary' }, {
      label: 'Réinitialiser', cls: 'danger', onClick: function () {
        S.opts = { builder: S.opts.builder }; osave(); refresh(); renderSettings();
      }
    }]
  });
}
