// La fenêtre « Légende » : statuts des fiches, paliers des quiz et des examens.

import { pct } from '../core/format.js';
import { goldMark, passMark } from '../core/settings.js';
import { CAP_ICON } from '../quiz/history.js';
import { showModal } from './modal.js';
import { exIcon } from './timeline.js';

export function openLegend() {
  var g = pct(goldMark()), m = pct(passMark());
  function row(a, b) { return '<div class="lgd-row"><span class="lgd-k">' + a + '</span><span>' + b + '</span></div>'; }
  showModal({
    title: 'Légende', html:
      '<div class="lgd"><div class="lgd-h">Fiches (ton avis)</div>' +
      row('<i class="swatch"></i>', 'Pas vu') + row('<i class="swatch review"></i>', 'À revoir') + row('<i class="swatch done"></i>', 'Compris') +
      '<div class="lgd-h">Quiz</div>' +
      row('<b class="lg gold">★</b>', 'Perfectionné : ' + g + ' ou plus') + row('<b class="lg mid">✓</b>', 'Réussi : ' + m + ' ou plus') + row('<b class="lg low">✗</b>', 'Raté : moins de ' + m) +
      '<div class="lgd-h">Examen</div>' +
      row('<b class="lg gold">' + exIcon('gold') + '</b>', 'Perfectionné : ' + g + ' ou plus') + row('<b class="lg mid">' + exIcon('mid') + '</b>', 'Réussi : ' + m + ' ou plus') +
      row('<b class="lg low">' + exIcon('low') + '</b>', 'Raté : moins de ' + m) +
      '<div class="lgd-h">Autres</div>' +
      row('<b class="lg live">…</b>', 'Test en cours (points / questions)') +
      row(CAP_ICON, 'Dans l\'historique : tentative en mode examen') +
      '<p class="lgd-note">Sur une carte : [examen] [quiz]. La pastille quiz n\'apparaît que si elle fait mieux que l\'examen. Les seuils se règlent dans ⚙.</p></div>',
    buttons: [{ label: 'Fermer', cls: 'primary' }]
  });
}
