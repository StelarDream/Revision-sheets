// Point d'entrée du moteur. Appelé par app/loader.js, une fois la frise construite à partir des fichiers TOML.
// Ordre : lire le stockage → préparer les cartes → brancher les événements → premier affichage.

import { S } from './state.js';
import { AKEY, KEY, OKEY, load } from './core/storage.js';
import { bindEvents } from './events.js';
import { tick } from './quiz/live.js';
import { refresh, setupTimeline } from './ui/timeline.js';

export function start() {
  // 1. État de départ (voir state.js) : lu dans le stockage, ou vide
  S.store = load(KEY);
  S.log = load(AKEY);
  if (!Array.isArray(S.log.attempts)) S.log = { attempts: [] };
  S.qstore = {};
  S.estore = {};
  S.viewsDirty = true;
  S.paused = {};
  S.opts = load(OKEY);
  try { S.opts.theme = localStorage.getItem('rev:theme') || S.opts.theme; } catch (e) { }
  S.GROUPS = null;
  S.current = null;
  S.opener = null;
  S.originEl = null;
  S.tab = 'fiche';
  S.mode = 'concept';
  S.run = null;
  S.modalState = null;

  // 2. Cartes, barres de chapitre, défilement de la frise
  setupTimeline();

  // 3. Chrono des tests, clics et clavier, premier affichage
  setInterval(tick, 1000);
  bindEvents();
  refresh();
}
