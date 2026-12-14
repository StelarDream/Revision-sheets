// Pendant un test : chrono, bandeau du haut, cadre de l'examen, messages d'encouragement.

import { S } from '../state.js';
import { $, clock } from '../core/format.js';
import { abandonRun, budget, elapsed } from './run.js';
import { hideModal } from '../ui/modal.js';
import { backdrop, zoom } from '../ui/zoom.js';

// ── Chrono ──
export function tick() {
  if (!S.run || !S.run.started || S.run.i >= S.run.qs.length) return;
  var e = elapsed(S.run), b = budget(S.run), ic = S.run.t0 ? '⏱ ' : '⏸ ';
  if (S.run.noLook) {
    var left = b - e, ex = $('exam-timer');
    if (ex) { ex.textContent = ic + 'reste ' + clock(left); ex.classList.toggle('over', left <= 60); }
    if (left <= 0) { S.run.timeUp = true; hideModal(); abandonRun(); }
  } else {
    var el = $('exam-timer');
    if (el) { el.textContent = ic + clock(e) + ' / ' + clock(b); el.classList.toggle('over', e > b); }
  }
}

export const CHEER = ['Une question à la fois.', 'Tu gères !', 'Lis bien l\'énoncé, tout est dedans.', 'Pas à pas.', 'Respire, tu connais ça.',
  'Fais confiance à ton raisonnement.', 'Chaque question compte, mais pas plus qu\'une.', 'Tranquille, tu avances bien.',
  'Pose les choses avant de calculer.', 'Tu t\'es entraîné pour ça.'];

// Titre du bandeau : le chapitre (ou le test complet / sur mesure)
export function runTitle() {
  if (S.run.key === 'suite') return 'Test complet';
  if (S.run.key === 'custom') return 'Quiz sur mesure';
  var el = /^chap-/.test(S.run.key) ? document.querySelector('.chapter[data-chap="' + S.run.key + '"]') : document.querySelector('.concept[data-id="' + S.run.key + '"]');
  var ch = el && el.closest('.chapter'), t = ch && ch.querySelector('.chapter-title');
  return t ? t.textContent : '';
}

// Bandeau « quiz en cours » : bleu en mode normal, noir en mode examen
export function examLive() {
  var live = !!(S.run && S.run.started && S.run.i < S.run.qs.length);
  zoom.classList.toggle('quiz-live', live);
  zoom.classList.toggle('exam-live', live && !!S.run.noLook);
  backdrop.classList.toggle('blur', live);
  backdrop.classList.toggle('exam', live && !!S.run.noLook);
  document.body.classList.toggle('exam-on', live && !!S.run.noLook);
  if (live) $('strip-label').textContent = (S.run.noLook ? 'Examen' : 'Quiz') + ' · ' +
    ((S.run.cfg && S.run.cfg.hideNames && S.run.key !== 'suite') ? (S.run.noLook ? 'sans support' : 'support autorisé') : runTitle());
  zoom.classList.toggle('names-hidden', live && !!(S.run.cfg && S.run.cfg.hideNames));
  if (S.run && S.run.head && !live) { $('zoom-kicker').textContent = S.run.head.k; $('zoom-title').innerHTML = S.run.head.t; }
}
