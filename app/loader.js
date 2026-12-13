// Chargeur : lit les fichiers TOML d'une matière, vérifie les données,
// construit la frise, puis lance le moteur (app/engine/main.js).
// Sans paramètre dans l'adresse : affiche la liste des matières.
import { parse as parseToml } from './vendor/smol-toml/index.js';
import { marked } from './vendor/marked.esm.js';

const ROOT = 'matieres/';

// ───────────── Lecture des fichiers ─────────────
async function readToml(path) {
  let res;
  try { res = await fetch(path, { cache: 'no-cache' }); } catch (e) { throw new DataError(path, 'fichier introuvable (le site est-il lancé avec un serveur, par ex. Live Server ?)'); }
  if (!res.ok) throw new DataError(path, 'fichier introuvable (' + res.status + ')');
  const text = await res.text();
  try { return parseToml(text); } catch (e) { throw new DataError(path, 'TOML invalide : ' + e.message); }
}
class DataError extends Error {
  constructor(file, msg) { super(msg); this.file = file; }
}

// ───────────── Markdown + LaTeX ─────────────
// Les maths sont mises de côté avant Markdown (sinon _ et * seraient lus comme de la mise en forme),
// puis remises telles quelles pour KaTeX.
const MATH = /\$\$[\s\S]+?\$\$|\$(?:\\.|[^$\\\n])+?\$/g;
function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function protect(src) {
  const bits = [];
  const text = src.replace(MATH, m => { bits.push(m); return 'MATHPH' + (bits.length - 1) + 'X'; });
  return { text, put: html => html.replace(/MATHPH(\d+)X/g, (_, i) => esc(bits[+i])) };
}
// Encadrés : > [!retenir] … et > [!piege] … ; lien (#annexe) : bouton vers l'onglet Annexe
const CALLOUTS = ['retenir', 'piege'];
function finish(html) {
  const box = document.createElement('div');
  box.innerHTML = html;
  box.querySelectorAll('blockquote').forEach(bq => {
    const p = bq.querySelector('p');
    const m = p && p.innerHTML.match(/^\s*\[!(\w+)\]\s*(?:<br>)?\s*/);
    if (!m || !CALLOUTS.includes(m[1])) return;
    p.innerHTML = p.innerHTML.slice(m[0].length);
    p.className = m[1];
    bq.replaceWith(...bq.children);
  });
  box.querySelectorAll('a[href="#annexe"]').forEach(a => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'goto-annexe'; b.innerHTML = a.innerHTML;
    a.replaceWith(b);
  });
  return box.innerHTML;
}
function mdBlock(src) { const p = protect(src || ''); return finish(p.put(marked.parse(p.text))); }
function mdInline(src) { const p = protect(String(src ?? '')); return finish(p.put(marked.parseInline(p.text))); }

// ───────────── Vérification des données ─────────────
// Les erreurs sont listées à l'écran, avec le fichier et l'endroit.
function check(subject, chapters) {
  const errs = [], ids = new Set(), chIds = new Set();
  const need = (cond, file, where, msg) => { if (!cond) errs.push({ file, msg: where + ' : ' + msg }); };
  need(typeof subject.id === 'string' && /^[a-z0-9-]+$/.test(subject.id), subject._file, 'id', 'lettres minuscules, chiffres et tirets seulement');
  need(typeof subject.title === 'string', subject._file, 'title', 'manquant');
  for (const ch of chapters) {
    const f = ch._file;
    need(ch.id !== undefined, f, 'id', 'manquant');
    need(!chIds.has(String(ch.id)), f, 'id « ' + ch.id + ' »', 'déjà utilisé par un autre chapitre');
    chIds.add(String(ch.id));
    need(typeof ch.title === 'string', f, 'title', 'manquant');
    for (const c of ch.concept || []) {
      const w = 'concept « ' + (c.id || '?') + ' »';
      need(typeof c.id === 'string' && c.id, f, w, 'id manquant');
      need(!ids.has(c.id), f, w, 'id déjà utilisé');
      ids.add(c.id);
      need(typeof c.label === 'string', f, w, 'label manquant');
      const qids = new Set();
      for (const q of c.question || []) {
        const wq = w + ', question « ' + (q.id || '?') + ' »';
        need(typeof q.id === 'string' && q.id && !q.id.includes('.'), f, wq, 'id manquant (sans point)');
        need(!qids.has(q.id), f, wq, 'id déjà utilisé dans ce concept');
        if (q.after !== undefined) need(typeof q.after === 'string' && qids.has(q.after), f, wq,
          'after = l\'id d\'une question placée AVANT elle, dans le même concept (ex. after = \'a\')');
        qids.add(q.id);
        need(typeof q.text === 'string', f, wq, 'text manquant');
        need(['mcq', 'tf', 'numeric', 'fill'].includes(q.type), f, wq, 'type doit être mcq, tf, numeric ou fill');
        if (q.type === 'mcq') {
          const n = Array.isArray(q.options) ? q.options.length : 0;
          need(n >= 2, f, wq, 'il faut au moins 2 options');
          need(Array.isArray(q.answer) && q.answer.length && q.answer.every(a => Number.isInteger(a) && a >= 1 && a <= n), f, wq,
            'answer = liste des bonnes options, numérotées à partir de 1 (ex. [2] ou [1, 3])');
        }
        if (q.type === 'tf') need(typeof q.answer === 'boolean', f, wq, 'answer = true ou false');
        if (q.type === 'numeric') need(typeof q.answer === 'number', f, wq, 'answer = un nombre');
        if (q.type === 'fill') need(Array.isArray(q.answer) && q.answer.length && q.answer.every(a => typeof a === 'string'), f, wq, 'answer = liste de réponses acceptées (ex. [\'holonome\'])');
      }
    }
  }
  return errs;
}

// ───────────── Construction de la frise ─────────────
function attr(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;'); }
function questionHTML(c, q) {
  let a = '';
  if (q.type === 'mcq') a = q.answer.join(',');
  else if (q.type === 'tf') a = q.answer ? 'true' : 'false';
  else if (q.type === 'numeric') a = String(q.answer);
  else a = q.answer.join('|');
  let h = '<div class="q" data-qid="' + attr(c.id + '.' + q.id) + '" data-type="' + q.type + '" data-answer="' + attr(a) + '"' +
    (q.tolerance !== undefined ? ' data-tolerance="' + q.tolerance + '"' : '') + (q.fixed_order ? ' data-fixed' : '') +
    (q.after ? ' data-after="' + attr(c.id + '.' + q.after) + '"' : '') + '>';
  h += '<p class="q-text">' + mdInline(q.text) + '</p>';
  if (q.type === 'mcq') h += '<ol class="q-options">' + q.options.map(o => '<li>' + mdInline(o) + '</li>').join('') + '</ol>';
  if (q.hint) h += '<p class="q-hint">' + mdInline(q.hint) + '</p>';
  if (q.explain) h += '<p class="q-explain">' + mdInline(q.explain) + '</p>';
  return h + '</div>';
}
function timelineHTML(chapters) {
  let n = 0;
  return chapters.map(ch => {
    const dot = ch.extra ? '+' : String(++n);
    return '<section class="chapter' + (ch.extra ? ' extra' : '') + '" data-chap-id="' + attr(ch.id) + '" data-chap="chap-' + attr(ch.id) + '">' +
      '<div class="dot">' + dot + '</div><div class="stem"></div>' +
      '<div class="chapter-card"><span class="kicker">' + esc(ch.kicker || (ch.extra ? 'Complément' : 'Chapitre ' + dot)) + '</span>' +
      '<span class="chapter-title">' + mdInline(ch.title) + '</span></div>' +
      '<div class="stem short"></div><div class="concepts">' +
      (ch.concept || []).map(c =>
        '<article class="concept" data-id="' + attr(c.id) + '">' +
        '<button class="open" type="button">' + mdInline(c.label) + '</button>' +
        '<div class="detail">' + mdBlock(c.sheet) + '</div>' +
        (c.annexe ? '<div class="annexe">' + mdBlock(c.annexe) + '</div>' : '') +
        '<div class="quiz">' + (c.question || []).map(q => questionHTML(c, q)).join('') + '</div>' +
        '</article>').join('') +
      '</div></section>';
  }).join('');
}

// ───────────── Affichage des erreurs ─────────────
function showErrors(list) {
  const main = document.querySelector('main');
  main.innerHTML = '<div class="data-errors"><h2>Les données de la matière ont un problème</h2><ul>' +
    list.map(e => '<li><code>' + esc(e.file || '') + '</code> — ' + esc(e.msg) + '</li>').join('') +
    '</ul><p>Corrige le fichier, puis recharge la page.</p><p><a href="./">← Retour aux matières</a></p></div>';
  document.body.classList.remove('loading');
}

// ───────────── Page d'une matière ─────────────
async function loadSubject(dir) {
  const base = ROOT + dir + '/';
  const subject = await readToml(base + 'matiere.toml');
  subject._file = base + 'matiere.toml';
  if (!Array.isArray(subject.chapters) || !subject.chapters.length) throw new DataError(subject._file, 'chapters = liste des fichiers de chapitres, manquante ou vide');
  const chapters = await Promise.all(subject.chapters.map(async f => {
    const d = await readToml(base + f); d._file = base + f; return d;
  }));
  return { subject, chapters };
}
function mathRender(el) {
  return new Promise(ok => {
    const go = () => {
      window.renderMathInElement(el, { delimiters: [{ left: '$$', right: '$$', display: true }, { left: '$', right: '$', display: false }], throwOnError: false });
      ok();
    };
    if (window.renderMathInElement) go(); else window.addEventListener('katex-ready', go, { once: true });
  });
}
async function subjectPage(dir) {
  const { subject, chapters } = await loadSubject(dir);
  const errs = check(subject, chapters);
  if (errs.length) { showErrors(errs); return; }
  document.title = subject.title + ' — le fil du cours';
  document.getElementById('subj-title').textContent = subject.title + ' — le fil du cours';
  document.getElementById('subj-sub').innerHTML = (subject.subtitle ? esc(subject.subtitle) + ' · ' : '') +
    'un chapitre par colonne · cliquer sur une carte pour zoomer dessus, puis tester avec le quiz';
  const tl = document.getElementById('timeline');
  tl.innerHTML = timelineHTML(chapters);
  document.querySelector('main').style.setProperty('--nch', chapters.length);   // nombre de colonnes de la frise
  await mathRender(document.querySelector('main'));
  window.SUBJECT = { id: subject.id, title: subject.title, dir };
  const engine = await import('./engine/main.js');   // le moteur : voir app/engine/
  engine.start();
  document.body.classList.remove('loading');
}

// ───────────── Liste des matières ─────────────
async function pickerPage() {
  document.body.classList.add('picker');
  const list = await readToml(ROOT + 'index.toml');
  const dirs = Array.isArray(list.matieres) ? list.matieres : [];
  const cards = await Promise.all(dirs.map(async dir => {
    try {
      const { subject, chapters } = await loadSubject(dir);
      const concepts = chapters.flatMap(c => c.concept || []);
      const nq = concepts.reduce((n, c) => n + (c.question || []).length, 0);
      let prog = {}, att = [];
      try { prog = JSON.parse(localStorage.getItem('rev:' + subject.id + ':progression') || '{}') || {}; } catch (e) { }
      try { att = (JSON.parse(localStorage.getItem('rev:' + subject.id + ':tentatives') || '{}') || {}).attempts || []; } catch (e) { }
      const done = concepts.filter(c => prog[c.id] === 'done').length;
      const review = concepts.filter(c => prog[c.id] === 'review').length;
      const last = att.length ? new Date(att[att.length - 1].d).toLocaleDateString('fr-FR') : null;
      const pctDone = concepts.length ? Math.round(100 * done / concepts.length) : 0;
      return '<a class="subj-card" href="?m=' + encodeURIComponent(dir) + '">' +
        '<span class="subj-k">' + esc(subject.subtitle || '') + '</span>' +
        '<span class="subj-t">' + esc(subject.title) + '</span>' +
        '<span class="subj-meta">' + chapters.length + ' chapitres · ' + concepts.length + ' concepts · ' + nq + ' questions</span>' +
        '<span class="bar" aria-hidden="true"><span style="width:' + pctDone + '%"></span></span>' +
        '<span class="subj-meta"><b>' + done + ' / ' + concepts.length + '</b> compris' + (review ? ' · ' + review + ' à revoir' : '') +
        ' · ' + (att.length ? att.length + ' tentative' + (att.length > 1 ? 's' : '') + ' · dernière le ' + last : 'pas encore de quiz') + '</span></a>';
    } catch (e) {
      return '<div class="subj-card bad"><span class="subj-t">' + esc(dir) + '</span><span class="subj-meta">' + esc((e.file ? e.file + ' — ' : '') + e.message) + '</span></div>';
    }
  }));
  document.querySelector('main').innerHTML = '<header class="picker-head"><div><h1>Fiches de révision</h1>' +
    '<p class="subtitle">Choisis une matière.</p></div></header><div class="subj-grid">' + cards.join('') + '</div>';
  document.body.classList.remove('loading');
}

// ───────────── Démarrage ─────────────
const dir = new URLSearchParams(location.search).get('m');
(dir ? subjectPage(dir) : pickerPage()).catch(e => {
  console.error(e);
  showErrors([{ file: e.file, msg: e.message }]);
  document.body.classList.remove('loading');
});
