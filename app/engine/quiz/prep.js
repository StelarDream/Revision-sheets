// Réglages de l'écran « Prêt ? », gardés par type de test (concept, chapitre, sur mesure, complet),
// et la matrice de mélange (questions / concepts / chapitres).

import { S } from '../state.js';
import { flat, shuffle } from '../core/format.js';

// ── Réglages du test (gardés par type de quiz) ──
export function prepType(key) { return key === 'suite' ? 'suite' : key === 'custom' ? 'custom' : /^chap-/.test(key) ? 'chapter' : 'concept'; }

export const PREP_DEF = { mode: 'quiz', q: 0, c: 0, h: 0, hideNames: false, hideProg: false, shufOpts: true, noAns: false, noHint: false };

export const PREP_SHUF = { concept: { q: 0 }, chapter: { q: 2 }, custom: { q: 3 }, suite: { q: 3 } };

export function prep() {
  if (S.run.preset) return S.run.preset;   // réglages chargés depuis une tentative (non enregistrés)
  var t = prepType(S.run.key); S.opts.prep = S.opts.prep || {};
  if (!S.opts.prep[t]) { S.opts.prep[t] = Object.assign({}, PREP_DEF, PREP_SHUF[t]); }
  return S.opts.prep[t];
}

// forme : [chapitre][concept] = liste des questions
export function shapeOf(nodes) {
  var chs = [], chIdx = new Map(), cIdx = new Map();
  nodes.forEach(function (n) {
    var ch = n.closest('.chapter'), c = n.closest('.concept');
    if (!chIdx.has(ch)) { chIdx.set(ch, chs.length); chs.push([]); }
    var H = chs[chIdx.get(ch)];
    if (!cIdx.has(c)) { cIdx.set(c, H.length); H.push([]); }
    H[cIdx.get(c)].push(n);
  });
  return chs;
}

export const SH_COLS = ['Dans l\'ordre', 'Dans le concept', 'Dans le chapitre', 'Tout le test'];

// valeurs : q 1 = dans le concept, 2 = dans le chapitre, 3 = partout ; c 1 = dans le chapitre, 2 = partout ; h 1 = partout
export function shuffleOptions(shp) {
  var mQ = shp.some(function (h) { return h.some(function (a) { return a.length > 1; }); }),
      mC = shp.some(function (h) { return h.length > 1; }), mH = shp.length > 1;
  var o = { q: { 0: 0 }, c: { 0: 0 }, h: { 0: 0 } };
  if (mQ) o.q[1] = (!mH && !mC) ? 3 : 1;
  if (mC) { o.q[2] = mH ? 2 : 3; o.c[1] = mH ? 2 : 3; }
  if (mH) { o.q[3] = 3; o.h[1] = 3; if (mC) o.c[2] = 3; }
  return o;
}

export function effective(o, pick) {
  function fit(k) { return Math.max.apply(null, Object.keys(o[k]).map(Number).filter(function (v) { return v <= (pick[k] || 0); })); }
  var e = { q: fit('q'), c: fit('c'), h: fit('h') }, why = {};
  if (e.q >= 2) { why.c = 'Mélangés avec les questions'; e.c = 0; }
  if (e.q === 3) { why.h = 'Mélangés avec les questions'; e.h = 0; }
  else if (e.c === 2) { why.h = 'Mélangés avec les concepts'; e.h = 0; }
  return { e: e, why: why };
}

export function orderNodes(shp, e) {
  var t = shp.map(function (h) { return h.map(function (a) { return e.q === 1 ? shuffle(a) : a; }); });
  if (e.q === 3) return shuffle(flat(flat(t)));
  if (e.c === 2) return flat(shuffle(flat(t)));
  var ch = t.map(function (h) { return e.q === 2 ? shuffle(flat(h)) : flat(e.c === 1 ? shuffle(h) : h); });
  return flat(e.h ? shuffle(ch) : ch);
}
