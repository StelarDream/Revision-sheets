// Branchement des clics et du clavier (cartes, panneau, onglets, boutons de l'en-tête, Échap…).

import { S } from './state.js';
import { $, arr } from './core/format.js';
import { guard, locked } from './quiz/guard.js';
import { openBuilder } from './ui/builder.js';
import { openLegend } from './ui/legend.js';
import { cancelModal } from './ui/modal.js';
import { openSettings } from './ui/settings-panel.js';
import { allConcepts } from './ui/timeline.js';
import { backdrop, close, open, openSuite, setStatus, showTab, step, zoom, zoomBody } from './ui/zoom.js';

export function bindEvents() {
  
  // ---------------------------------------------------------------
  //  Événements
  // ---------------------------------------------------------------
  allConcepts.forEach(function (el) { el.querySelector('.open').addEventListener('click', function () { open(el); }); });
  $('zoom-close').addEventListener('click', function () { guard(close); });
  backdrop.addEventListener('click', function () { if (!locked()) close(); });
  $('zoom-prev').addEventListener('click', function () { guard(function () { step(-1); }); });
  $('zoom-next').addEventListener('click', function () { guard(function () { step(1); }); });
  $('tab-fiche').addEventListener('click', function () { if (S.tab !== 'fiche') guard(function () { showTab('fiche'); }); });
  $('tab-quiz').addEventListener('click', function () { if (S.tab !== 'quiz') showTab('quiz'); });
  $('tab-annexe').addEventListener('click', function () { if (S.tab !== 'annexe') guard(function () { showTab('annexe'); }); });
  zoomBody.addEventListener('click', function (e) {
    var b = e.target.closest('.goto-annexe');
    if (b && S.current && S.current.querySelector('.annexe')) guard(function () { showTab('annexe'); });
  });
  arr(zoom.querySelectorAll('.status button')).forEach(function (b) {
    b.addEventListener('click', function () { setStatus(b.dataset.value); });
  });
  zoom.addEventListener('keydown', function (e) {
    var typing = e.target.tagName === 'INPUT';
    var arrows = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
    if (e.key === 'Escape') return;   // géré au niveau du document, voir plus bas
    else if (!typing && arrows[e.key]) {
      // Flèches : passer d'un bouton à l'autre dans le même groupe (choix du quiz, onglets, statut)
      var group = e.target.closest('.qz-opts, .tabs, .status, .qz-actions, .nav, .seg, .qz-left, .bld-fixed');
      if (!group) return;
      var items = arr(group.querySelectorAll('button:not([disabled])')).filter(function (x) { return x.offsetParent !== null; });
      var i = items.indexOf(e.target);
      if (i < 0) return;
      e.preventDefault();
      items[(i + arrows[e.key] + items.length) % items.length].focus();
    }
    else if (e.key === 'Tab') { // garder le focus dans le panneau
      var f = arr(zoom.querySelectorAll('button:not([disabled]), input:not([disabled])')).filter(function (x) { return x.offsetParent !== null; });
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });
  document.addEventListener('keydown', function (e) {
    if (S.modalState) {
      if (e.key === 'Escape') { e.preventDefault(); cancelModal(); return; }
      if (e.key === 'Tab') {
        var f = arr($('modal').querySelectorAll('button'));
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
      var ar = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
      if (ar) { var bs = arr($('modal').querySelectorAll('button')), i = bs.indexOf(document.activeElement); if (i >= 0) { e.preventDefault(); bs[(i + ar + bs.length) % bs.length].focus(); } }
      return;
    }
    if (e.key === 'Escape' && zoom.classList.contains('on')) { e.preventDefault(); guard(close); }
  });
  $('modal-back').addEventListener('click', cancelModal);
  $('settings').addEventListener('click', function () { openSettings($('settings')); });
  $('builder').addEventListener('click', function () { openBuilder($('builder')); });
  $('suite').addEventListener('click', function () { openSuite($('suite')); });
  $('legend-btn').addEventListener('click', openLegend);
}
