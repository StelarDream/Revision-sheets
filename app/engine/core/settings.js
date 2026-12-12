// Lecture des réglages, avec leurs valeurs par défaut, et paliers de score (★ ✓ ✗).

import { S } from '../state.js';
import { short } from './format.js';

// Réglages (avec valeurs par défaut)
export function setting(k, d) { return S.opts[k] === undefined ? d : S.opts[k]; }

export function passMark() { return setting('pass', 0.5); }

export function goldMark() { return setting('gold', 0.9); }

export function perQ() { return setting('perQ', 90); }

export function hintCostVal() { return setting('hint', 0.25); }

export function hintLabel() { return '−' + short(hintCostVal()) + ' pt'; }

export function refScore(rec) { return setting('ref', 'best') === 'last' && rec.last !== undefined ? rec.last : rec.best; }

export function refName() { return setting('ref', 'best') === 'last' ? 'dernier' : 'meilleur'; }

export function tier(s) { return s >= goldMark() ? 'gold' : (s >= passMark() ? 'mid' : 'low'); }

export function qTier(st) { return st.correct ? (st.pts >= 0.999 ? 'gold' : 'mid') : 'low'; }
