// Stockage dans le navigateur (localStorage), un espace par matière : rev:<id>:…
// progression (statuts des fiches) · tentatives (tous les tests) · reglages

import { S } from '../state.js';
import { buildViews } from './views.js';

// ---------------------------------------------------------------
//  Enregistrement : la progression (« Compris ») et les quiz sont
//  gardés séparément, chacun sous sa propre clé.
// ---------------------------------------------------------------
// Chaque matière a son propre espace de stockage : rev:<id>:…
export const SUBJ = window.SUBJECT;

// ---------------------------------------------------------------
//  Enregistrement : la progression (« Compris ») et les quiz sont
//  gardés séparément, chacun sous sa propre clé.
// ---------------------------------------------------------------
// Chaque matière a son propre espace de stockage : rev:<id>:…
export const NS = 'rev:' + SUBJ.id + ':';

export const KEY = NS + 'progression';

export const AKEY = NS + 'tentatives';


export function load(k) { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch (e) { return {}; } }

export function put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }

export const OKEY = NS + 'reglages';

export function osave() { put(OKEY, S.opts); try { localStorage.setItem('rev:theme', S.opts.theme || 'system'); } catch (e) { } }

export function save() { put(KEY, S.store); }

export function qsave() { put(AKEY, S.log); S.viewsDirty = true; buildViews(); }
