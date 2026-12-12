// Verrou de l'examen : quitter un examen commencé demande confirmation.

import { S } from '../state.js';
import { examLive } from './live.js';
import { recordRun } from './run.js';
import { showModal } from '../ui/modal.js';
import { refresh } from '../ui/timeline.js';

// Mode examen : quitter un quiz lancé demande confirmation, puis compte le reste à 0
export function locked() { return S.run && S.run.noLook && S.run.started && S.run.i < S.run.qs.length; }

export function guard(action) {
  if (!locked()) { action(); return; }
  if (S.modalState && S.modalState.kind === 'leave') { S.modalState.pending = action; return; }   // garder la dernière action demandée
  showModal({
    kind: 'leave', pending: action, title: 'Quitter l\'examen ?',
    html: '<p>En mode examen, les questions restantes comptent 0.</p>',
    buttons: [
      { label: 'Rester', cls: 'primary' },
      {
        label: 'Quitter', cls: 'danger', onClick: function (st) {
          S.run.abandoned = true; S.run.i = S.run.qs.length; recordRun(S.run); S.run = null; examLive(false); refresh();
          st.pending();
        }
      }
    ]
  });
}
