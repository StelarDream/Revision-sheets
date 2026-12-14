// Case de réponse mathématique (types numeric et fill) :
// aperçu KaTeX au-dessus, saisie Unicode ou LaTeX (bouton à droite), menu de symboles repliable.

import { $ } from '../core/format.js';
import { DOT, evaluate, latexToText, parse, tex, uni } from '../core/mathparse.js';

const KEY_MODE = 'rev:saisie', KEY_KB = 'rev:symboles';
function load(k, d) { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }
function save(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* stockage indisponible */ } }

// Touches : [étiquette, texte inséré, info-bulle, recul du curseur]
// La « forme » (bleu) d'abord, puis les symboles (gris).
const SHAPE = {
  unicode: ['(', ')', '^', '_', '/', '+', ['−', '-'], '²', '³', '⁻¹', '½', '√', '·', ['ẋ', DOT, 'Point au-dessus (dérivée)']],
  latex: ['(', ')', ['x₍ᵢ₎', '_{}', 'Indice', 1], '+', ['−', '-'], ['a/b', '\\frac{}{}', 'Fraction', 3], ['xⁿ', '^{}', 'Puissance', 1],
    ['√', '\\sqrt{}', 'Racine', 1], ['·', '\\cdot '], ['ẋ', '\\dot{}', 'Point au-dessus (dérivée)', 1]]
};
const SYMS = { 'π': 'pi', 'ħ': 'hbar', 'ω': 'omega', 'θ': 'theta', 'φ': 'varphi', 'α': 'alpha', '∂': 'partial' };

function keys(type, mode) {
  var shape = SHAPE[mode].map(function (k) { return typeof k === 'string' ? [k, k] : k; })
    .filter(function (k) { return type === 'fill' || k[0] !== 'ẋ'; });
  var syms = Object.keys(SYMS).filter(function (s) { return type === 'fill' || s === 'π'; })
    .map(function (s) { return [s, mode === 'latex' ? '\\' + SYMS[s] + ' ' : s]; });
  return { shape: shape, syms: syms };
}

const ALLOWED = {
  numeric: 'Permis : nombres (virgule ou point, <code>3e-4</code>), π, e, sin, cos, exp, ln, √ ou sqrt, + − × / ^',
  fill: 'Majuscules, accents et espaces ignorés.'
};
const ICON = {
  latex: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4H8a2 2 0 0 0-2 2v4a2 2 0 0 1-2 2 2 2 0 0 1 2 2v4a2 2 0 0 0 2 2h1"/><path d="M15 4h1a2 2 0 0 1 2 2v4a2 2 0 0 0 2 2 2 2 0 0 0-2 2v4a2 2 0 0 1-2 2h-1"/></svg>',
  unicode: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 6.5c-1 3.5-2.6 7-4.3 9.6C13.3 18.2 11.6 19 9.8 19 6.8 19 5 16.6 5 13.6 5 10 7.3 7 10.4 7c2.6 0 3.7 2.2 4.5 5.6.8 3.4 1.9 5.9 4.1 5.9"/></svg>'
};
const NAME = { unicode: 'Unicode', latex: 'LaTeX' };
const HOLDER = {
  numeric: { unicode: 'Un nombre ou une expression : -2, 1/3, √2…', latex: '-\\frac{1}{3}' },
  fill: { unicode: 'Ta réponse', latex: 'Ta réponse' }
};
const EMPTY = '<span class="mi-empty">L\'aperçu s\'affiche ici.</span>';

export function inputHTML(type) {
  return '<div class="mi-pv" id="mi-pv" aria-live="polite"' + (type === 'fill' ? ' hidden' : '') + '>' + EMPTY + '</div>' +
    '<div class="mi-msg" id="mi-msg"></div>' +
    '<div class="mi-mode" id="mi-mode"></div>' +
    '<div class="qz-input-row"><input class="qz-input" id="qz-input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Ta réponse">' +
    '<button type="button" class="mi-flip" id="mi-flip"></button></div>' +
    '<div class="mi-under"><div class="qz-note">' + ALLOWED[type] + '</div>' +
    '<button type="button" class="mi-kb" id="mi-kb" aria-controls="mi-bar">Symboles <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button></div>' +
    '<div class="mi-bar" id="mi-bar"></div>';
}

// Branche la case déjà affichée. Renvoie de quoi lire la réponse à la validation.
export function mathInput(type) {
  var inp = $('qz-input'), pv = $('mi-pv'), msg = $('mi-msg'), flip = $('mi-flip'), bar = $('mi-bar'), kb = $('mi-kb');
  var ctx = { mode: type === 'numeric' ? 'num' : 'free' }, mode = load(KEY_MODE, 'unicode'), tree = null, shown = false, list = [];

  function read() {
    var raw = inp.value.trim();
    return raw ? parse(mode === 'latex' ? latexToText(raw) : raw, ctx) : null;
  }

  function show(t) {
    if (window.katex) try { window.katex.render(t, pv, { throwOnError: true }); return; } catch (e) { /* texte brut */ }
    pv.textContent = t;
  }

  // Aperçu : ce qui a été compris (Unicode) ou ce qui est tapé (LaTeX).
  // En fill, seulement si la réponse contient des maths (pas pour un simple mot).
  function update() {
    msg.textContent = '';
    pv.classList.remove('stale');
    try { tree = read(); } catch (e) {
      tree = null; shown = false;
      if (type === 'fill') { pv.hidden = true; return; }
      pv.classList.add('stale');
      msg.textContent = e.unknown ? 'Symbole inconnu : ' + e.unknown : e.message;
      return;
    }
    shown = !!tree && (type === 'numeric' || /[^A-Za-zÀ-ÿ'’\s-]/.test(inp.value));
    if (type === 'fill') pv.hidden = !shown;
    if (!tree) pv.innerHTML = EMPTY;
    else if (shown) show(mode === 'latex' ? inp.value : tex(tree));
  }

  function setMode(m) {
    mode = m;
    flip.innerHTML = ICON[m];
    flip.dataset.mode = m;
    flip.title = 'Passer en ' + NAME[m === 'latex' ? 'unicode' : 'latex'];
    flip.setAttribute('aria-label', 'Saisie ' + NAME[m] + '. ' + flip.title + '.');
    $('mi-mode').innerHTML = 'Saisie <b>' + NAME[m] + '</b>';
    inp.classList.toggle('tex', m === 'latex');
    inp.placeholder = HOLDER[type][m];
    var k = keys(type, m);
    list = k.shape.concat(k.syms);
    bar.innerHTML = list.map(function (x, i) {
      var cls = i < k.shape.length ? 'op' : 'sy';
      return '<button type="button" class="' + cls + '" data-k="' + i + '"' + (i === k.shape.length - 1 ? ' data-last' : '') +
        (x[2] ? ' title="' + x[2] + '" aria-label="' + x[2] + '"' : '') + '>' + x[0] + '</button>';
    }).join('');
  }

  function setKb(open) {
    kb.setAttribute('aria-expanded', String(open));
    bar.hidden = !open;
    save(KEY_KB, open ? '1' : '0');
  }

  flip.addEventListener('click', function () {
    if (inp.disabled) return;
    var next = mode === 'latex' ? 'unicode' : 'latex';
    if (tree && shown) inp.value = next === 'latex' ? tex(tree, true) : uni(tree);   // on convertit ce qui est lisible
    setMode(next); save(KEY_MODE, next);
    update(); inp.focus();
  });
  bar.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b || inp.disabled) return;
    var x = list[+b.dataset.k], s = inp.selectionStart == null ? inp.value.length : inp.selectionStart, end = inp.selectionEnd == null ? s : inp.selectionEnd;
    inp.value = inp.value.slice(0, s) + x[1] + inp.value.slice(end);
    var at = s + x[1].length - (x[3] || 0);
    inp.focus(); inp.setSelectionRange(at, at);
    inp.dispatchEvent(new Event('input'));
  });
  kb.addEventListener('click', function () { setKb(bar.hidden); });
  inp.addEventListener('input', update);
  setMode(mode); setKb(load(KEY_KB, '0') === '1'); update();

  return {
    // numeric : la valeur, ou NaN si on ne peut pas la calculer
    number: function () { try { var t = read(); return t ? evaluate(t, { v: {}, mode: 'num' }) : NaN; } catch (e) { return NaN; } },
    // fill : les textes à comparer (le texte tapé, sa traduction, sa forme lue : « i hbar » → « iħ »)
    texts: function () {
      var raw = inp.value.trim();
      var out = [raw];
      try { if (mode === 'latex') out.push(latexToText(raw)); var t = read(); if (t) out.push(uni(t)); } catch (e) { /* le texte brut suffit */ }
      return out;
    }
  };
}
