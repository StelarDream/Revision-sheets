(function () {
  // ---------------------------------------------------------------
  //  Enregistrement : la progression (« Compris ») et les quiz sont
  //  gardés séparément, chacun sous sa propre clé.
  // ---------------------------------------------------------------
  // Chaque matière a son propre espace de stockage : rev:<id>:…
  var SUBJ = window.SUBJECT, NS = 'rev:' + SUBJ.id + ':';
  var KEY = NS + 'progression';
  var AKEY = NS + 'tentatives';   // une seule liste de tentatives ; tout le reste en est calculé
  var CFG = { decay: 0.5 };   // barème repris de l'ancien QuizEngine (pénalité d'indice : voir Réglages)

  function load(k) { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch (e) { return {}; } }
  function put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var store = load(KEY);
  var log = load(AKEY); if (!Array.isArray(log.attempts)) log = { attempts: [] };
  var qstore = {}, estore = {}, viewsDirty = true;   // vues calculées (quiz + examens / examens seuls)
  var paused = {};   // quiz en cours, voir pauseRun()
  var OKEY = NS + 'reglages';
  var opts = load(OKEY);
  try { opts.theme = localStorage.getItem('rev:theme') || opts.theme; } catch (e) {}   // le thème est commun à toutes les matières
  function osave() { put(OKEY, opts); try { localStorage.setItem('rev:theme', opts.theme || 'system'); } catch (e) {} }
  function save() { put(KEY, store); }
  function qsave() { put(AKEY, log); viewsDirty = true; buildViews(); }

  // ── Vues calculées depuis les tentatives ──
  // Un groupe (concept, chapitre, suite) reçoit une entrée si UNE tentative contient toutes ses questions.
  var GROUPS = null;
  function groups() {
    if (GROUPS) return GROUPS;
    GROUPS = {}; var all = [];
    arr(document.querySelectorAll('.chapter')).forEach(function (ch, ci) {
      var cq = [];
      arr(ch.querySelectorAll('.concept')).forEach(function (el) {
        var ids = arr(el.querySelectorAll('.quiz .q')).map(function (q) { return q.dataset.qid; });
        GROUPS[el.dataset.id] = ids; cq = cq.concat(ids);
      });
      GROUPS[ch.dataset.chap] = cq; all = all.concat(cq);
    });
    GROUPS.suite = all;
    return GROUPS;
  }
  function recOf(list) {
    if (!list.length) return null;
    var best = 0; list.forEach(function (e) { best = Math.max(best, e.s); });
    var L = list[list.length - 1];
    return { best: best, last: L.s, attempts: list.length, date: L.d, lastTime: L.t, history: list };
  }
  function buildViews() {
    if (!viewsDirty) return;
    var G = groups(), all = {}, ex = {};
    log.attempts.forEach(function (a) {
      var by = {}; a.qs.forEach(function (q) { by[q.id] = q; });
      function add(key, ids, own) {
        var sum = 0;
        for (var i = 0; i < ids.length; i++) { var q = by[ids[i]]; if (!q || (!own && !q.f)) return; sum += q.p; }
        var e = { s: ids.length ? sum / ids.length : 0, t: Math.round(a.t * ids.length / a.qs.length), d: a.d, x: a.mode === 'exam', a: a.id };
        (all[key] = all[key] || []).push(e);
        if (e.x) (ex[key] = ex[key] || []).push(e);
      }
      Object.keys(G).forEach(function (k) { if (k !== a.key) add(k, G[k], false); });
      if (G[a.key]) add(a.key, G[a.key], true);
      else add(a.key, a.qs.map(function (q) { return q.id; }), true);   // quiz sur mesure
    });
    qstore = {}; estore = {};
    Object.keys(all).forEach(function (k) { qstore[k] = recOf(all[k]); });
    Object.keys(ex).forEach(function (k) { estore[k] = recOf(ex[k]); });
    viewsDirty = false;
  }
  function histMax() { return +setting('histMax', 0) || Infinity; }   // 0 = sans limite
  // Garder une tentative tant qu'au moins une vue (concept, chapitre, test…) la montre encore
  function pruneList(max) {
    viewsDirty = true; buildViews();
    var keep = {};
    Object.keys(qstore).forEach(function (k) { qstore[k].history.slice(-max).forEach(function (e) { keep[e.a] = 1; }); });
    return log.attempts.filter(function (a) { return keep[a.id]; });
  }
  function prune() { if (histMax() < Infinity) log.attempts = pruneList(histMax()); }
  function attemptById(id) { for (var i = 0; i < log.attempts.length; i++) if (log.attempts[i].id === id) return log.attempts[i]; return null; }

  // Réglages (avec valeurs par défaut)
  function setting(k, d) { return opts[k] === undefined ? d : opts[k]; }
  function passMark() { return setting('pass', 0.5); }     // en dessous : ✗
  function goldMark() { return setting('gold', 0.9); }     // à partir de : ★
  function perQ() { return setting('perQ', 90); }          // secondes par question
  function hintCostVal() { return setting('hint', 0.25); }  // points retirés par indice
  function hintLabel() { return '−' + short(hintCostVal()) + ' pt'; }
  function refScore(rec) { return setting('ref', 'best') === 'last' && rec.last !== undefined ? rec.last : rec.best; }
  function refName() { return setting('ref', 'best') === 'last' ? 'dernier' : 'meilleur'; }
  function tier(s) { return s >= goldMark() ? 'gold' : (s >= passMark() ? 'mid' : 'low'); }
  function qTier(st) { return st.correct ? (st.pts >= 0.999 ? 'gold' : 'mid') : 'low'; }  // une question : juste ou faux
  function clock(sec) {
    sec = Math.max(0, Math.round(sec));
    var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), x = ('0' + (sec % 60)).slice(-2);
    return h ? h + ' h ' + ('0' + m).slice(-2) + ':' + x : m + ':' + x;
  }
  function elapsed(r) { return (r.elapsed || 0) + (r.t0 ? (Date.now() - r.t0) / 1000 : 0); }
  function budget(r) { return perQ() * r.qs.length; }
  function icon(t) { return { gold: '★', mid: '✓', low: '✗' }[t]; }
  function runPts(r) { var t = 0; r.st.forEach(function (x) { t += x.pts; }); return t; }
  function short(p) { return (Math.round(p * 100) / 100).toString().replace('.', ','); }
  function liveRun(id) { return paused[id] || (run && run.key === id && run.started !== false && run.i < run.qs.length ? run : null); }
  function pct(s) { return Math.round(100 * s) + ' %'; }
  function fmtPts(p) { return (Math.round(p * 100) / 100).toString().replace('.', ',') + ' pt'; }
  function $(id) { return document.getElementById(id); }
  function arr(x) { return Array.prototype.slice.call(x); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  // Le texte de chaque carte dans un seul <span>, pour garder texte et maths sur la même ligne
  arr(document.querySelectorAll('.concept .open')).forEach(function (btn) {
    var wrap = document.createElement('span');
    while (btn.firstChild) wrap.appendChild(btn.firstChild);
    btn.appendChild(wrap);
  });

  var chapters = arr(document.querySelectorAll('.chapter'));
  var allConcepts = arr(document.querySelectorAll('.concept'));
  (function () {
    var sc = document.getElementById('tl-scroll');
    function f() { var max = sc.scrollWidth - sc.clientWidth; sc.classList.toggle('fl', sc.scrollLeft > 2); sc.classList.toggle('fr', sc.scrollLeft < max - 2); }
    sc.addEventListener('scroll', f, { passive: true }); window.addEventListener('resize', f); f();
    // clavier seulement : faire glisser la frise (horizontalement) pour montrer l'élément
    sc.addEventListener('focusin', function (e) {
      if (!e.target.matches(':focus-visible')) return;
      var r = e.target.getBoundingClientRect(), v = sc.getBoundingClientRect(), pad = 72;
      if (r.left < v.left + pad) sc.scrollLeft -= (v.left + pad - r.left);
      else if (r.right > v.right - pad) sc.scrollLeft += (r.right - (v.right - pad));
    });
  })();

  // Barres de progression, bouton « Quiz du chapitre », badges de quiz
  chapters.forEach(function (ch, ci) {
    ch.dataset.chap = 'chap-' + ch.dataset.chapId;
    var card = ch.querySelector('.chapter-card');
    var p = document.createElement('div');
    p.className = 'chapter-progress';
    p.innerHTML = '<div class="bar" aria-hidden="true"><span></span></div><span class="count"></span>';
    card.appendChild(p);
    var q = document.createElement('div');
    q.className = 'chapter-progress quizbar';
    q.innerHTML = '<div class="bar" aria-hidden="true"><span></span></div><span class="count"></span>';
    card.appendChild(q);
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'chap-quiz';
    b.addEventListener('click', function () { openChapterQuiz(ch, b); });
    card.appendChild(b);
  });
  allConcepts.forEach(function (el) {
    var badge = document.createElement('span');
    badge.className = 'qbadges';
    badge.setAttribute('aria-hidden', 'true');
    el.appendChild(badge);
  });

  // Icônes d'examen : couronne (★), diplôme (✓), diplôme déchiré (✗)
  var EX_ICON = {
    gold: '<svg viewBox="0 0 16 12" width="13" height="10" aria-hidden="true"><path fill="currentColor" d="M1 3.5 4.5 6 8 1l3.5 5L15 3.5 13.6 10H2.4z"/><rect fill="currentColor" x="2.4" y="10.4" width="11.2" height="1.6" rx=".5"/></svg>',
    mid: '<svg viewBox="0 0 16 12" width="14" height="11" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><rect x="1" y="1.2" width="14" height="9.6" rx="1.2"/><path d="M3.6 4.2h6.4M3.6 6.8h3.6"/><circle cx="11.8" cy="7.6" r="1.7" fill="currentColor" stroke="none"/></svg>',
    low: '<svg viewBox="0 0 16 12" width="14" height="11" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path transform="rotate(-9 4 6)" d="M7.2 1.4H2.2C1.5 1.4 1 1.9 1 2.6v6.8c0 .7.5 1.2 1.2 1.2h4.4l1-2.2-1.3-2 1.4-2.4z"/><path transform="rotate(9 12 6)" d="M9.6 1.4h4.2c.7 0 1.2.5 1.2 1.2v6.8c0 .7-.5 1.2-1.2 1.2H8.8l1-2.2-1.3-2 1.4-2.4z"/></svg>'
  };
  function exIcon(t) { return EX_ICON[t]; }
  // Pastilles : [examen] [quiz] ; le quiz n'apparaît que s'il fait mieux que l'examen
  function badgesHTML(key, big) {
    var lr = liveRun(key);
    if (lr) return '<span class="qbadge' + (big ? ' big' : '') + '" data-tier="live">… ' + short(runPts(lr)) + '/' + lr.qs.length + '</span>';
    var all = qstore[key], ex = estore[key], h = '';
    var es = ex ? refScore(ex) : null;
    if (ex) h += '<span class="qbadge ex' + (big ? ' big' : '') + '" data-tier="' + tier(es) + '" title="Examen">' + exIcon(tier(es)) + ' ' + Math.round(100 * es) + '</span>';
    if (all) {
      var quizOnly = all.history.filter(function (e) { return !e.x; });
      var qs = refScore(all);
      if (quizOnly.length && (es === null || qs > es))
        h += '<span class="qbadge' + (big ? ' big' : '') + '" data-tier="' + tier(qs) + '" title="Quiz">' + icon(tier(qs)) + ' ' + Math.round(100 * qs) + '</span>';
    }
    return h;
  }
  function applyStatus(el) {
    var s = store[el.dataset.id];
    if (s === 'review' || s === 'done') el.dataset.status = s; else delete el.dataset.status;
    el.querySelector('.qbadges').innerHTML = badgesHTML(el.dataset.id, false);
  }

  function refresh() {
    buildViews();
    var totalDone = 0, quizSum = 0, golds = 0;
    chapters.forEach(function (ch) {
      var items = arr(ch.querySelectorAll('.concept'));
      var done = 0, review = 0, qsum = 0;
      items.forEach(function (el) {
        applyStatus(el);
        var id = el.dataset.id;
        if (store[id] === 'done') done++;
        if (store[id] === 'review') review++;
        var rec = qstore[id];
        if (rec && rec.attempts) { var r2 = refScore(rec); qsum += r2; if (r2 >= goldMark()) golds++; }
      });
      totalDone += done; quizSum += qsum;
      var bars = ch.querySelectorAll('.chapter-progress');
      bars[0].querySelector('.bar > span').style.width = (items.length ? Math.round(100 * done / items.length) : 0) + '%';
      bars[0].querySelector('.count').textContent = done + ' / ' + items.length + (review ? ' · ' + review + ' à revoir' : '');
      var avg = items.length ? qsum / items.length : 0;
      bars[1].querySelector('.bar > span').style.width = Math.round(100 * avg) + '%';
      bars[1].querySelector('.count').textContent = 'Quiz ' + pct(avg);
      var crec = qstore[ch.dataset.chap];
      var clr = liveRun(ch.dataset.chap);
      ch.querySelector('.chap-quiz').innerHTML = 'Quiz du chapitre<span class="qbadges big">' + badgesHTML(ch.dataset.chap, true) + '</span>';
    });
    var nrev = allConcepts.filter(function (el) { return store[el.dataset.id] === 'review'; }).length;
    $('overall-review').innerHTML = '<b class="lg rev">!</b> ' + nrev + ' à revoir';
    $('overall-count').textContent = totalDone + ' / ' + allConcepts.length;
    $('overall-bar').style.width = (allConcepts.length ? Math.round(100 * totalDone / allConcepts.length) : 0) + '%';
    var qavg = allConcepts.length ? quizSum / allConcepts.length : 0;
    $('overall-avg').textContent = pct(qavg);
    $('overall-qbar').style.width = Math.round(100 * qavg) + '%';
    $('overall-quiz').innerHTML = '<b class="lg gold">★</b> ' + golds + ' en or';
    var th = opts.theme || 'system';
    if (th === 'system') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = th;
    var blr = liveRun('custom');
    $('builder-live').hidden = !blr; $('builder-live').textContent = blr ? '… ' + short(runPts(blr)) + '/' + blr.qs.length : '';
    $('builder').setAttribute('aria-label', 'Composer un quiz' + (blr ? ', en cours ' + short(runPts(blr)) + ' sur ' + blr.qs.length : ''));
    var srun = liveRun('suite');
    $('suite-live').hidden = false; $('suite-live').innerHTML = badgesHTML('suite', true);

  }

  // ---------------------------------------------------------------
  //  Panneau de zoom
  // ---------------------------------------------------------------
  var zoom = $('zoom'), backdrop = $('backdrop'), body = $('zoom-body');
  var current = null, opener = null, originEl = null, tab = 'fiche', mode = 'concept';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function chapterOf(el) { return el.closest('.chapter'); }
  function siblings(el) { return arr(chapterOf(el).querySelectorAll('.concept')); }
  function questionsOf(el) { return arr(el.querySelectorAll('.quiz .q')); }

  function fill(el) {
    current = el; mode = 'concept';
    zoom.classList.remove('chapter-mode');
    var ch = chapterOf(el);
    $('zoom-kicker').textContent = ch.querySelector('.kicker').textContent + ' · ' + ch.querySelector('.chapter-title').textContent;
    $('zoom-title').innerHTML = el.querySelector('.open').innerHTML;
    var list = siblings(el), i = list.indexOf(el);
    $('zoom-pos').textContent = (i + 1) + ' / ' + list.length;
    $('zoom-prev').disabled = i === 0;
    $('zoom-next').disabled = i === list.length - 1;
    pauseRun();
    var n = questionsOf(el).length;
    $('tab-quiz').disabled = !n;
    if (!n && tab === 'quiz') tab = 'fiche';
    var hasAnnexe = !!el.querySelector('.annexe');
    $('tab-annexe').hidden = !hasAnnexe;
    if (!hasAnnexe && tab === 'annexe') tab = 'fiche';
    syncStatus();
    showTab(tab);
  }

  function labelQuizTab() {
    if (!current) return;
    var n = questionsOf(current).length, live = liveRun(current.dataset.id);
    $('tab-quiz').textContent = 'Quiz' + (n ? ' (' + n + ')' : '') + (live && tab !== 'quiz' ? ' · en cours' : '');
  }

  function syncStatus() {
    var s = (current && store[current.dataset.id]) || 'none';
    arr(zoom.querySelectorAll('.status button')).forEach(function (b) {
      b.setAttribute('aria-pressed', b.dataset.value === s ? 'true' : 'false');
    });
  }

  // Quiz en cours : gardé (un par concept et un par chapitre) jusqu'à l'écran de résultat,
  // même si on change d'onglet, de concept, ou si on ferme le panneau.
  function pauseRun() {
    if (run && run.t0) { run.elapsed = elapsed(run); run.t0 = null; }
    if (run && run.started !== false && run.i < run.qs.length) paused[run.key] = run;
    run = null;
    examLive(false);
  }
  function resumeRun(key) {
    run = paused[key]; delete paused[key];
    if (run.started && run.i < run.qs.length) run.t0 = Date.now();
    renderQ();
  }
  function showTab(t) {
    if (tab === 'quiz' && t !== 'quiz') pauseRun();
    tab = t;
    zoom.classList.toggle('tab-quiz', t === 'quiz');
    $('tab-fiche').setAttribute('aria-selected', t === 'fiche' ? 'true' : 'false');
    $('tab-quiz').setAttribute('aria-selected', t === 'quiz' ? 'true' : 'false');
    $('tab-annexe').setAttribute('aria-selected', t === 'annexe' ? 'true' : 'false');
    body.scrollTop = 0;
    if (t === 'fiche') body.innerHTML = current.querySelector('.detail').innerHTML;
    else if (t === 'annexe') body.innerHTML = current.querySelector('.annexe').innerHTML;
    else if (paused[current.dataset.id]) resumeRun(current.dataset.id);
    else startQuiz(current.dataset.id, questionsOf(current), false);
    labelQuizTab();
  }

  function fromTransform(el) {
    var c = el.getBoundingClientRect(), z = zoom.getBoundingClientRect();
    return 'translate(' + (c.left - z.left) + 'px,' + (c.top - z.top) + 'px) scale(' + (c.width / z.width) + ',' + (c.height / z.height) + ')';
  }
  function animateIn(el) {
    zoom.classList.add('on'); backdrop.classList.add('on');
    if (!reduce) {
      zoom.classList.remove('animating');
      zoom.style.transform = fromTransform(el); zoom.style.opacity = '0.4';
      zoom.getBoundingClientRect();
      zoom.classList.add('animating');
      zoom.style.transform = 'none'; zoom.style.opacity = '1';
    }
    $('zoom-close').focus();
  }

  function open(el) { opener = el.querySelector('.open'); originEl = el; tab = paused[el.dataset.id] ? 'quiz' : 'fiche'; fill(el); animateIn(el); }

  function openChapterQuiz(ch, btn) {
    loadChapterQuiz(ch, btn);
    animateIn(originEl);
  }
  function loadChapterQuiz(ch, btn) {
    opener = btn; originEl = ch.querySelector('.chapter-card'); current = null; mode = 'chapter';
    zoom.classList.remove('tab-quiz');
    zoom.classList.add('chapter-mode');
    $('zoom-kicker').textContent = ch.querySelector('.kicker').textContent + ' · quiz du chapitre';
    $('zoom-title').textContent = ch.querySelector('.chapter-title').textContent;
    if (paused[ch.dataset.chap]) resumeRun(ch.dataset.chap);
    else {
      var qs = [];
      arr(ch.querySelectorAll('.concept')).forEach(function (el) { qs = qs.concat(questionsOf(el)); });
      startQuiz(ch.dataset.chap, qs, true);
    }
  }

  function close() {
    if (!zoom.classList.contains('on')) return;
    var el = originEl;
    backdrop.classList.remove('on');
    pauseRun(); refresh();
    zoom.classList.remove('names-hidden', 'quiz-live', 'exam-live'); document.body.classList.remove('exam-on');
    function done() {
      zoom.classList.remove('on', 'animating');
      zoom.style.transform = ''; zoom.style.opacity = '';
      if (opener) opener.focus();
    }
    if (reduce || !el) done();
    else {
      zoom.classList.add('animating');
      zoom.style.transform = fromTransform(el); zoom.style.opacity = '0';
      setTimeout(done, 320);
    }
  }

  function step(d) {
    if (!current || mode !== 'concept') return;
    var list = siblings(current), i = list.indexOf(current) + d;
    if (i >= 0 && i < list.length) { originEl = list[i]; opener = list[i].querySelector('.open'); fill(list[i]); }
  }

  // ---------------------------------------------------------------
  //  Moteur de quiz (types : mcq, tf, numeric, fill)
  //  Barème : tf 1 ou 0 · mcq (N_faux − choix_faux) / N_faux
  //           numeric/fill (1 − decay)^essais_faux · indice −0,25
  // ---------------------------------------------------------------
  var run = null;
  var TYPE_LABEL = { mcq: 'QCM', tf: 'Vrai / Faux', numeric: 'Numérique', fill: 'Compléter' };

  // skipReady : vrai pour « Recommencer » (on vient de finir, pas besoin de redemander)
  function freshState(n) { return n.map(function () { return { wrong: [], found: [], koOpts: [], hint: false, done: false, pts: 0, order: null }; }); }
  function startQuiz(key, nodes, chapterMode, skipReady, cfgOver) {
    var prevHead = run && run.key === key ? run.head : null;
    if (prevHead) { $('zoom-kicker').textContent = prevHead.k; $('zoom-title').innerHTML = prevHead.t; }
    run = { key: key, base: nodes, qs: nodes, i: 0, chapter: chapterMode, noLook: false, started: false,
            elapsed: 0, t0: null, st: freshState(nodes) };
    if (skipReady) beginRun(cfgOver); else renderQ();
  }
  // Lance le test avec les réglages de l'écran « Prêt ? »
  function beginRun(cfgOver) {
    var p = (cfgOver && cfgOver.mode) ? cfgOver : prep();
    run.cfg = JSON.parse(JSON.stringify(p));
    run.head = { k: $('zoom-kicker').textContent, t: $('zoom-title').innerHTML };
    run.noLook = p.mode === 'exam';
    run.qs = orderNodes(shapeOf(run.base), effective(shuffleOptions(shapeOf(run.base)), p).e);
    run.st = freshState(run.qs); run.i = 0;
    run.started = true; run.t0 = Date.now(); run.elapsed = 0;
    renderQ();
  }

  // ── Réglages du test (gardés par type de quiz) ──
  function prepType(key) { return key === 'suite' ? 'suite' : key === 'custom' ? 'custom' : /^chap-/.test(key) ? 'chapter' : 'concept'; }
  var PREP_DEF = { mode: 'quiz', q: 0, c: 0, h: 0, hideNames: false, hideProg: false, shufOpts: true, noAns: false, noHint: false };
  var PREP_SHUF = { concept: { q: 0 }, chapter: { q: 2 }, custom: { q: 3 }, suite: { q: 3 } };
  function prep() {
    if (run.preset) return run.preset;   // réglages chargés depuis une tentative (non enregistrés)
    var t = prepType(run.key); opts.prep = opts.prep || {};
    if (!opts.prep[t]) { opts.prep[t] = Object.assign({}, PREP_DEF, PREP_SHUF[t]); }
    return opts.prep[t];
  }
  // forme : [chapitre][concept] = liste des questions
  function shapeOf(nodes) {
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
  var SH_COLS = ['Dans l\'ordre', 'Dans le concept', 'Dans le chapitre', 'Tout le test'];
  // valeurs : q 1 = dans le concept, 2 = dans le chapitre, 3 = partout ; c 1 = dans le chapitre, 2 = partout ; h 1 = partout
  function shuffleOptions(shp) {
    var mQ = shp.some(function (h) { return h.some(function (a) { return a.length > 1; }); }),
        mC = shp.some(function (h) { return h.length > 1; }), mH = shp.length > 1;
    var o = { q: { 0: 0 }, c: { 0: 0 }, h: { 0: 0 } };
    if (mQ) o.q[1] = (!mH && !mC) ? 3 : 1;
    if (mC) { o.q[2] = mH ? 2 : 3; o.c[1] = mH ? 2 : 3; }
    if (mH) { o.q[3] = 3; o.h[1] = 3; if (mC) o.c[2] = 3; }
    return o;
  }
  function effective(o, pick) {
    function fit(k) { return Math.max.apply(null, Object.keys(o[k]).map(Number).filter(function (v) { return v <= (pick[k] || 0); })); }
    var e = { q: fit('q'), c: fit('c'), h: fit('h') }, why = {};
    if (e.q >= 2) { why.c = 'Mélangés avec les questions'; e.c = 0; }
    if (e.q === 3) { why.h = 'Mélangés avec les questions'; e.h = 0; }
    else if (e.c === 2) { why.h = 'Mélangés avec les concepts'; e.h = 0; }
    return { e: e, why: why };
  }
  function flat(a) { return [].concat.apply([], a); }
  function orderNodes(shp, e) {
    var t = shp.map(function (h) { return h.map(function (a) { return e.q === 1 ? shuffle(a) : a; }); });
    if (e.q === 3) return shuffle(flat(flat(t)));
    if (e.c === 2) return flat(shuffle(flat(t)));
    var ch = t.map(function (h) { return e.q === 2 ? shuffle(flat(h)) : flat(e.c === 1 ? shuffle(h) : h); });
    return flat(e.h ? shuffle(ch) : ch);
  }

  function qInfo(node) {
    var type = node.dataset.type;
    var ans = node.dataset.answer;
    var info = { type: type, node: node };
    if (type === 'mcq') {
      info.options = arr(node.querySelectorAll('.q-options > li')).map(function (li) { return li.innerHTML; });
      info.answers = ans.split(',').map(function (s) { return parseInt(s, 10); });
    } else if (type === 'tf') info.answer = ans;
    else if (type === 'numeric') { info.answer = parseFloat(ans); info.tol = node.dataset.tolerance ? parseFloat(node.dataset.tolerance) : Math.max(1e-9, 1e-6 * Math.abs(info.answer)); }
    else info.answers = ans.split('|');
    return info;
  }
  function part(node, cls) { var e = node.querySelector('.' + cls); return e ? e.innerHTML : ''; }

  function renderReady() {
    examLive(false);
    var p = prep(), exam = p.mode === 'exam', n = run.base.length;
    var shp = shapeOf(run.base), o = shuffleOptions(shp), ef = effective(o, p);
    var rrec = qstore[run.key], rh = rrec && rrec.history ? rrec.history : [];
    var pf = run.presetFrom;
    var h = '<div class="qz-ready">' + (pf ? '<div class="rd-preset"><span>Chargé depuis la tentative du <b>' +
        new Date(pf.d).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }) + '</b> · ' + n + ' question' + (n > 1 ? 's' : '') + ', mêmes réglages</span>' +
        (run.back ? '<button type="button" class="qz-btn small" id="rd-back">← Retour</button>' : '') + '</div>' : '') + '<h3>Prêt ?</h3>' +
      '<div class="mode-sw" role="radiogroup" aria-label="Type de test" data-mode="' + p.mode + '">' +
        '<button type="button" role="radio" data-mode="quiz" aria-checked="' + !exam + '">Quiz<small>support autorisé</small></button>' +
        '<button type="button" role="radio" data-mode="exam" aria-checked="' + exam + '">Examen<small>sans support</small></button><i aria-hidden="true"></i></div>' +
      '<p class="rd-info">' + (exam ? 'Pas de fiche ni d\'annexe. Si tu quittes avant la fin, le reste compte 0.' :
        (run.chapter ? 'Tu peux fermer et reprendre plus tard : le test t\'attend.' : 'Tu peux aller voir la fiche en cours de route.')) + '</p>' +
      '<p class="rd-info">' + n + ' question' + (n > 1 ? 's' : '') + ' · ' + (exam ? 'temps limite' : 'temps conseillé') + ' : ' + clock(perQ() * n) + '</p>';
    // historique, toujours visible
    h += '<div class="rd-sec" id="rd-hist"><div class="qz-h4">Historique</div>' + (rh.length
      ? '<div class="hist-note">' + rrec.attempts + ' tentative' + (rrec.attempts > 1 ? 's' : '') + ' · meilleur ' + icon(tier(rrec.best)) + ' ' + pct(rrec.best) +
        ' · dernier ' + icon(tier(rrec.last)) + ' ' + pct(rrec.last) + '</div>' + histBlock(run.key, rh, false)
      : '<p class="rd-empty">Pas encore de tentative.</p>') + '</div>';
    // matrice de mélange
    var rows = [['q', 'Questions'], ['c', 'Concepts'], ['h', 'Chapitres']].filter(function (r) { return Object.keys(o[r[0]]).length > 1; });
    if (rows.length) {
      var cols = []; ['q', 'c', 'h'].forEach(function (k) { Object.keys(o[k]).forEach(function (v) { var c = o[k][v]; if (cols.indexOf(c) < 0) cols.push(c); }); });
      cols.sort();
      h += '<div class="rd-sec"><div class="qz-h4">Mélanger</div><div class="shm" style="grid-template-columns:minmax(90px,1.1fr) repeat(' + cols.length + ',minmax(0,1fr))">' +
           '<span></span>' + cols.map(function (c) { return '<span class="shm-col">' + SH_COLS[c] + '</span>'; }).join('');
      rows.forEach(function (r) {
        var k = r[0], why = ef.why[k];
        h += '<div class="shm-row">' + r[1] + (why ? '<small>' + why + '</small>' : '') + '</div>';
        cols.forEach(function (c) {
          var v = Object.keys(o[k]).filter(function (vv) { return o[k][vv] === c; })[0];
          if (v === undefined) { h += '<span class="shm-none" aria-hidden="true">–</span>'; return; }
          var on = !why && ef.e[k] === +v;
          h += '<button type="button" class="shm-cell" data-k="' + k + '" data-v="' + v + '" aria-pressed="' + on + '"' + (why ? ' disabled' : '') +
               ' aria-label="' + r[1] + ' : ' + SH_COLS[c] + '">' + (why ? LOCK : (on ? '✓' : '')) + '</button>';
        });
      });
      h += '</div></div>';
    }
    // interrupteurs : [clé, libellé, inversé ?]
    function tg(k, label, inv) { var on = inv ? !p[k] : !!p[k];
      return '<div class="tg-row"><span>' + label + '</span><button type="button" class="tgl" role="switch" data-opt="' + k + '"' + (inv ? ' data-inv="1"' : '') +
             ' aria-checked="' + on + '" aria-label="' + label + '"><i></i></button></div>'; }
    if (rows.length) h = h.replace(/<\/div>$/, '') + tg('shufOpts', 'Mélanger les choix des QCM') + '</div>';
    else h += '<div class="rd-sec"><div class="qz-h4">Mélanger</div>' + tg('shufOpts', 'Mélanger les choix des QCM') + '</div>';
    h += '<div class="rd-sec"><div class="qz-h4">Aide à la révision</div>' + tg('noHint', 'Autoriser les indices', true) + tg('noAns', 'Afficher le bouton « Voir la réponse »', true) + '</div>';
    h += '<div class="rd-sec"><div class="qz-h4">Révision à l\'aveugle</div>' + tg('hideNames', 'Masquer les chapitres et concepts') + tg('hideProg', 'Masquer la progression') + '</div>';
    h += '<div class="rd-go">' + (run.key === 'custom' ? '<button type="button" class="qz-btn" id="qz-edit">Modifier la sélection</button> ' : '') +
         '<button type="button" class="qz-btn primary go-' + p.mode + '" id="qz-go">' + (exam ? 'Commencer l\'examen' : 'Commencer le quiz') + '</button></div></div>';
    body.innerHTML = h;
    function redraw(focusSel) { osave(); renderReady(); var f = focusSel && body.querySelector(focusSel); if (f) f.focus(); }
    arr(body.querySelectorAll('.mode-sw button')).forEach(function (b) {
      b.addEventListener('click', function () { p.mode = b.dataset.mode; redraw('.mode-sw button[data-mode="' + p.mode + '"]'); });
    });
    arr(body.querySelectorAll('.shm-cell')).forEach(function (b) {
      b.addEventListener('click', function () { p[b.dataset.k] = +b.dataset.v; redraw('.shm-cell[data-k="' + b.dataset.k + '"][data-v="' + b.dataset.v + '"]'); });
    });
    arr(body.querySelectorAll('.tgl')).forEach(function (b) {
      b.addEventListener('click', function () {
        var on = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', on);
        p[b.dataset.opt] = b.dataset.inv ? !on : on; osave();
      });
    });
    function tiles() {
      var box = $('rd-tiles'); if (!box) return;
      var letters = new Map(), chi = new Map();
      shp.forEach(function (hh, i) { hh.forEach(function (a, j) { a.forEach(function (nd, k) { letters.set(nd, String.fromCharCode(65 + j) + (k + 1)); chi.set(nd, i); }); }); });
      box.innerHTML = orderNodes(shp, ef.e).map(function (nd) { return '<span class="tile c' + (chi.get(nd) % 7) + '">' + (shp.length > 1 ? (chi.get(nd) + 1) + '·' : '') + letters.get(nd) + '</span>'; }).join('');
    }
    $('qz-go').addEventListener('click', function () { beginRun(); });
    if ($('rd-hist')) wireHist($('rd-hist'), run.key, rh);
    if ($('rd-back')) $('rd-back').addEventListener('click', function () {
      var b = run.back; $('zoom-kicker').textContent = b.head.k; $('zoom-title').innerHTML = b.head.t;
      startQuiz(b.key, b.base, b.chapter);
    });
    if ($('qz-edit')) $('qz-edit').addEventListener('click', function () { run = null; renderBuilder(); });
    if (!document.activeElement || !body.contains(document.activeElement)) $('qz-go').focus();
  }
  var LOCK = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

  function renderQ() {
    if (!run) return;
    if (run.started === false) { renderReady(); return; }
    if (run.i >= run.qs.length) { examLive(false); renderResults(); return; }
    var node = run.qs[run.i], info = qInfo(node), st = run.st[run.i];
    var C = run.cfg || {};
    var h = '<div class="qz-head"><span>' + (C.hideProg ? '' : 'Question ' + (run.i + 1) + ' / ' + run.qs.length +
            ' · <span class="qz-live" id="qz-live">' + short(runPts(run)) + ' pt</span>') +
            '</span>' +
            '<span class="qz-head-right"><span class="qz-type">' + TYPE_LABEL[info.type] + '</span>' +
            '<button type="button" class="qz-abandon" id="qz-abandon">' + (run.noLook ? 'Abandonner (le reste compte 0)' : 'Quitter sans enregistrer') + '</button></span></div>' +
            (C.hideProg ? '' : '<div class="qz-track"><span style="width:' + Math.round(100 * run.i / run.qs.length) + '%"></span></div>');
    if (C.hideNames) $('zoom-title').textContent = CHEER[(run.i * 7 + run.qs.length) % CHEER.length];
    else $('zoom-title').innerHTML = node.closest('.concept').querySelector('.open').innerHTML;
    h += '<div class="qz-text">' + part(node, 'q-text') + '</div>';

    if (info.type === 'mcq') {
      if (!st.order) { var ids = info.options.map(function (_, k) { return k + 1; }); st.order = (C.shufOpts === false || node.dataset.fixed !== undefined) ? ids : shuffle(ids); }
      var multi = info.answers.length > 1;
      if (multi) h += '<div class="qz-need" id="qz-need"></div>';
      h += '<div class="qz-opts' + (multi ? ' multi' : '') + '" role="group">';
      st.order.forEach(function (k) {
        h += '<button type="button" class="qz-opt" data-k="' + k + '" aria-pressed="false">' + info.options[k - 1] + '</button>';
      });
      h += '</div>';
    } else if (info.type === 'tf') {
      h += '<div class="qz-opts qz-tf" role="group"><button type="button" class="qz-opt" data-k="true" aria-pressed="false">Vrai</button>' +
           '<button type="button" class="qz-opt" data-k="false" aria-pressed="false">Faux</button></div>';
    } else {
      h += '<div class="qz-input-row"><input class="qz-input" id="qz-input" type="text" autocomplete="off" spellcheck="false" aria-label="Ta réponse"' +
           ' placeholder="' + (info.type === 'numeric' ? 'Un nombre ou une expression : -2, 1/3, sqrt(2)…' : 'Ta réponse') + '"></div>';
      if (info.type === 'numeric') h += '<div class="qz-note">Accepté : <code>1/3</code>, <code>2*pi</code>, <code>sqrt(2)</code>, <code>3e-4</code>, virgule ou point.</div>';
    }
    var hint = part(node, 'q-hint');
    if (hint && st.hint) h += '<div class="qz-hint"><b class="lab">Indice (' + hintLabel() + ') · </b>' + hint + '</div>';
    h += '<div id="qz-fb"></div><div class="qz-actions" id="qz-actions"></div>';
    body.innerHTML = h;
    body.scrollTop = 0;

    $('qz-abandon').addEventListener('click', askAbandon);
    examLive(locked());
    tick();

    if (info.type === 'mcq' || info.type === 'tf') {
      arr(body.querySelectorAll('.qz-opt')).forEach(function (b) {
        b.addEventListener('click', function () {
          if (b.disabled) return;
          var single = info.type === 'tf' || info.answers.length === 1;
          if (single) arr(body.querySelectorAll('.qz-opt')).forEach(function (o) { if (o !== b && !o.disabled) o.setAttribute('aria-pressed', 'false'); });
          b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
          updateSubmit(info, st);
        });
      });
      // rétablir les choix déjà verrouillés (après un indice)
      st.found.forEach(function (k) { lockOpt(k, 'ok'); });
      st.koOpts.forEach(function (k) { lockOpt(k, 'ko'); });
    } else {
      var inp = $('qz-input');
      inp.addEventListener('input', function () { inp.classList.remove('ko'); updateSubmit(info, st); });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); if (!$('qz-submit').disabled) submit(); } });
    }
    renderActions(info, st);
    if (st.done) showDone(info, st);
    else updateSubmit(info, st);
    var first = body.querySelector('.qz-opt:not(:disabled), .qz-input');
    if (first && document.activeElement !== $('zoom-close')) first.focus();
  }

  function lockOpt(k, cls) {
    var b = body.querySelector('.qz-opt[data-k="' + k + '"]');
    if (b) { b.classList.add(cls); b.disabled = true; b.setAttribute('aria-pressed', 'false'); }
  }

  function renderActions(info, st) {
    var a = $('qz-actions'), h = '';
    if (!st.done) {
      var C2 = run.cfg || {};
      h += '<span class="qz-left">' + (part(info.node, 'q-hint') && !st.hint && !C2.noHint ? '<button type="button" class="qz-btn" id="qz-hintb">Indice (' + hintLabel() + ')</button>' : '') +
           '<button type="button" class="qz-btn" id="qz-giveup">' + (C2.noAns ? 'Passer (0 pt)' : 'Voir la réponse (0 pt)') + '</button></span>';
      h += '<button type="button" class="qz-btn primary" id="qz-submit" disabled>Valider</button>';
    } else {
      h += '<span class="qz-pts" id="qz-pts" data-tier="' + qTier(st) + '" role="status" aria-label="Points gagnés : ' + fmtPts(st.pts) + '">+' + fmtPts(0) + '</span>';
      h += '<button type="button" class="qz-btn primary" id="qz-next">' + (run.i + 1 < run.qs.length ? 'Suivant →' : 'Voir le résultat') + '</button>';
    }
    a.innerHTML = h;
    if ($('qz-submit')) $('qz-submit').addEventListener('click', submit);
    if ($('qz-giveup')) armConfirm($('qz-giveup'), (run.cfg && run.cfg.noAns) ? 'Passer ? Confirmer' : 'Tu peux l\'avoir ! Confirmer ?', giveUp);
    if ($('qz-hintb')) armConfirm($('qz-hintb'), 'Sûr ? ' + hintLabel() + ' · confirmer', function () { st.hint = true; renderQ(); });
    if ($('qz-next')) $('qz-next').addEventListener('click', function () { run.i++; renderQ(); });
  }

  // Bouton à confirmer : le 1er clic change son texte, le 2e clic agit. Il revient seul après 5 s.
  function armConfirm(btn, armedLabel, action) {
    if (!btn) return;
    var label = btn.textContent, timer = null;
    btn.addEventListener('click', function () {
      if (btn.classList.contains('armed')) { clearTimeout(timer); action(); return; }
      btn.classList.add('armed'); btn.textContent = armedLabel;
      timer = setTimeout(function () { btn.classList.remove('armed'); btn.textContent = label; }, 5000);
    });
  }

  function updateSubmit(info, st) {
    var btn = $('qz-submit'); if (!btn) return;
    if (info.type === 'mcq') {
      var remaining = info.answers.length - st.found.length;
      var sel = body.querySelectorAll('.qz-opt[aria-pressed="true"]').length;
      var need = $('qz-need');
      if (need) need.textContent = 'Sélectionne ' + remaining + ' réponse' + (remaining > 1 ? 's' : '') + (st.found.length ? ' de plus' : '') + '.';
      btn.disabled = sel !== remaining;
    } else if (info.type === 'tf') btn.disabled = !body.querySelector('.qz-opt[aria-pressed="true"]');
    else btn.disabled = !$('qz-input').value.trim();
  }

  // Normalisation d'une réponse écrite : minuscules, sans accents, sans espaces ni LaTeX
  function norm(s) {
    return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[\s{}$\\]/g, '');
  }

  // Évaluation sûre d'une expression numérique
  function evalNum(raw) {
    var s = raw.replace(/,/g, '.').replace(/π/g, 'pi').replace(/−/g, '-').replace(/×/g, '*').replace(/\^/g, '**');
    var NAMES = { pi: 'Math.PI', e: 'Math.E', sqrt: 'Math.sqrt', sin: 'Math.sin', cos: 'Math.cos', tan: 'Math.tan', exp: 'Math.exp', ln: 'Math.log', log: 'Math.log10' };
    var re = /\s*(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+|[a-zA-Z]+|\*\*|[-+*\/()])\s*/y, out = '', m;
    re.lastIndex = 0;
    while (re.lastIndex < s.length) {
      m = re.exec(s);
      if (!m) return NaN;
      var t = m[1];
      if (/^[a-zA-Z]+$/.test(t)) { if (!NAMES[t.toLowerCase()]) return NaN; t = NAMES[t.toLowerCase()]; }
      out += t;
    }
    try { var v = Function('"use strict"; return (' + out + ');')(); return typeof v === 'number' ? v : NaN; } catch (e) { return NaN; }
  }

  function feedback(cls, verdict, html) {
    $('qz-fb').innerHTML = '<div class="qz-fb ' + cls + '" role="status"><b class="verdict">' + verdict + '</b>' + (html || '') + '</div>';
  }

  function submit() {
    var node = run.qs[run.i], info = qInfo(node), st = run.st[run.i];
    var hintCost = st.hint ? hintCostVal() : 0;

    if (info.type === 'tf') {
      var given = body.querySelector('.qz-opt[aria-pressed="true"]').dataset.k;
      st.done = true; st.correct = given === info.answer;
      st.pts = st.correct ? Math.max(0, 1 - hintCost) : 0;
      st.given = given;
      return showDone(info, st);
    }

    if (info.type === 'mcq') {
      var picked = arr(body.querySelectorAll('.qz-opt[aria-pressed="true"]')).map(function (b) { return parseInt(b.dataset.k, 10); });
      picked.forEach(function (k) {
        if (info.answers.indexOf(k) >= 0) { st.found.push(k); lockOpt(k, 'ok'); }
        else { st.koOpts.push(k); lockOpt(k, 'ko'); }
      });
      if (st.found.length === info.answers.length) {
        var nWrong = info.options.length - info.answers.length;
        st.done = true; st.correct = true;
        st.pts = Math.max(0, (nWrong ? (nWrong - st.koOpts.length) / nWrong : 1) - hintCost);
        return showDone(info, st);
      }
      var left = info.answers.length - st.found.length;
      feedback('part', 'Pas encore.', '<p>Il reste ' + left + ' bonne' + (left > 1 ? 's' : '') + ' réponse' + (left > 1 ? 's' : '') + ' à trouver. Chaque mauvais choix coûte des points.</p>');
      return updateSubmit(info, st);
    }

    // numeric / fill
    var inp = $('qz-input'), raw = inp.value.trim(), ok, key;
    if (info.type === 'numeric') {
      var v = evalNum(raw);
      if (isNaN(v)) { feedback('part', 'Je ne comprends pas cette expression.', '<p>Essaie par exemple <code>-2</code>, <code>1/3</code> ou <code>sqrt(2)</code>.</p>'); return; }
      ok = Math.abs(v - info.answer) <= info.tol; key = v;
      var dup = st.wrong.some(function (w) { return Math.abs(w - v) <= info.tol; });
    } else {
      key = norm(raw);
      ok = info.answers.some(function (a) { return norm(a) === key; });
      var dup = st.wrong.indexOf(key) >= 0;
    }
    if (ok) {
      st.done = true; st.correct = true; st.given = raw;
      st.pts = Math.max(0, Math.pow(1 - CFG.decay, st.wrong.length) - hintCost);
      inp.classList.add('ok'); inp.disabled = true;
      return showDone(info, st);
    }
    if (!dup) st.wrong.push(key);
    inp.classList.add('ko'); inp.select();
    feedback('ko', dup ? 'Tu as déjà essayé cette réponse.' : 'Faux.', ((run.cfg && run.cfg.noAns) ? '<p>Réessaie, ou passe la question (0 point).</p>' : '<p>Réessaie, ou regarde la réponse (0 point pour cette question).</p>'));
    renderActions(info, st); updateSubmit(info, st);
  }

  function giveUp() {
    var node = run.qs[run.i], info = qInfo(node), st = run.st[run.i];
    st.done = true; st.correct = false; st.pts = 0; st.gaveUp = true; st.skipped = !!(run.cfg && run.cfg.noAns);
    var inp = $('qz-input'); if (inp) inp.disabled = true;
    showDone(info, st);
  }

  function showDone(info, st) {
    var node = run.qs[run.i];
    if (st.skipped) {
      arr(body.querySelectorAll('.qz-opt')).forEach(function (b) { b.disabled = true; b.setAttribute('aria-pressed', 'false'); });
      var ip = $('qz-input'); if (ip) ip.disabled = true;
      feedback('ko', 'Question passée.', '<p>La réponse reste cachée : tu la verras plus tard, dans le détail de la tentative.</p>');
      renderActions(info, st); animatePoints(0, qTier(st));
      var nx0 = $('qz-next'); if (nx0) nx0.focus();
      return;
    }
    if (info.type === 'mcq') {
      info.answers.forEach(function (k) { if (st.found.indexOf(k) < 0) lockOpt(k, 'ok'); });
      arr(body.querySelectorAll('.qz-opt')).forEach(function (b) { b.disabled = true; });
    }
    if (info.type === 'tf') {
      arr(body.querySelectorAll('.qz-opt')).forEach(function (b) {
        b.disabled = true; b.setAttribute('aria-pressed', 'false');
        if (b.dataset.k === info.answer) b.classList.add('ok');
        else if (b.dataset.k === st.given) b.classList.add('ko');
      });
    }
    if ((info.type === 'numeric' || info.type === 'fill')) {
      var inp = $('qz-input');
      if (inp) { inp.disabled = true; if (st.given) inp.value = st.given; }
    }
    var answerLine = '';
    if (st.gaveUp && (info.type === 'numeric' || info.type === 'fill')) answerLine = '<p>Réponse attendue : <b>' + (info.type === 'numeric' ? String(info.answer).replace('.', ',') : info.answers[0]) + '</b></p>';
    var verdict = st.correct ? (st.pts >= 0.999 ? 'Juste !' : (st.pts > 0.1 ? 'Juste, après quelques essais.' : 'Trouvé, mais avec trop d\'erreurs.')) : (st.gaveUp ? 'Réponse affichée.' : 'Faux.');
    feedback(st.correct ? 'ok' : 'ko', verdict, answerLine + '<p>' + part(node, 'q-explain') + '</p>');
    renderActions(info, st);
    animatePoints(st.pts, qTier(st));
    var lv = $('qz-live'); if (lv) lv.textContent = short(runPts(run)) + ' pt';
    var nx = $('qz-next'); if (nx) nx.focus();
  }

  // Petite animation des points : le badge « saute » et le nombre monte de 0 au score
  function animatePoints(pts, t) {
    var el = $('qz-pts'); if (!el) return;
    var ic = icon(t) + ' ';
    if (reduce) { el.textContent = ic + '+' + fmtPts(pts); return; }
    el.classList.add('pop');
    var t0 = null, dur = 550;
    function frame(t) {
      if (!t0) t0 = t;
      var k = Math.min(1, (t - t0) / dur), ease = 1 - Math.pow(1 - k, 3);
      el.textContent = ic + '+' + fmtPts(Math.round(100 * pts * ease) / 100);
      if (k < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  // Enregistre le score une seule fois par tentative
  function recordRun(r) {
    if (r.recorded) return r.recorded;
    if (r.t0) { r.elapsed = elapsed(r); r.t0 = null; }
    var total = runPts(r), score = r.qs.length ? total / r.qs.length : 0;
    buildViews();
    var prev = qstore[r.key], wasBest = prev ? prev.best : null;
    var a = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), d: Date.now(), key: r.key,
      mode: r.noLook ? 'exam' : 'quiz', t: Math.round(r.elapsed || 0), ab: r.abandoned ? 1 : 0, cfg: r.cfg || null,
      qs: r.qs.map(function (n, k) { var x = r.st[k];
        return { id: n.dataset.qid, wr: (x.koOpts.length ? x.koOpts : x.wrong).slice(), gv: x.given === undefined ? null : x.given, s: x.skipped ? 1 : 0, p: Math.round(x.pts * 1e4) / 1e4, h: x.hint ? 1 : 0, w: x.wrong.length + x.koOpts.length, g: x.gaveUp ? 1 : 0, f: x.done ? 1 : 0 }; }) };
    log.attempts.push(a); prune(); qsave();
    r.recorded = { total: total, score: score, rec: qstore[r.key], wasBest: wasBest, attempt: a };
    return r.recorded;
  }

  // Abandonner : les questions pas encore faites comptent 0
  function abandonRun() {
    if (!run) return;
    run.abandoned = true;
    run.i = run.qs.length;
    examLive(false);
    renderResults();
  }

  // Hors mode examen : quitter sans enregistrer, retour à l'écran « Prêt ? »
  function discardRun() {
    if (!run) return;
    var key = run.key, nodes = run.base, chap = run.chapter;
    delete paused[key];
    startQuiz(key, nodes, chap);
    refresh();
  }

  function askAbandon() {
    if (run.noLook) {
      showModal({ title: 'Abandonner l\'examen ?',
        html: '<p>Les questions restantes comptent 0.</p><p>Ton score sera enregistré.</p>',
        buttons: [{ label: 'Continuer', cls: 'primary' }, { label: 'Abandonner', cls: 'danger', onClick: abandonRun }] });
    } else {
      showModal({ title: 'Quitter sans enregistrer ?',
        html: '<p>Cette tentative ne sera pas gardée.</p><p>Tu reviendras à l\'écran « Prêt ? ».</p>',
        buttons: [{ label: 'Continuer', cls: 'primary' }, { label: 'Quitter sans enregistrer', cls: 'danger', onClick: discardRun }] });
    }
  }

  // ── Modale ──
  var modalState = null;
  function showModal(o) {
    modalState = o; o.back = document.activeElement;
    $('modal-title').textContent = o.title;
    $('modal-text').innerHTML = o.html || '';
    var a = $('modal-actions'); a.innerHTML = '';
    o.buttons.forEach(function (bt) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'qz-btn' + (bt.cls ? ' ' + bt.cls : ''); b.textContent = bt.label;
      b.addEventListener('click', function () { var st = modalState; hideModal(); if (bt.onClick) bt.onClick(st); });
      a.appendChild(b);
    });
    $('modal-back').hidden = false; $('modal').hidden = false;
    (a.querySelector('.primary') || a.querySelector('button')).focus();
  }
  function hideModal() {
    var st = modalState; modalState = null;
    $('modal-back').hidden = true; $('modal').hidden = true;
    if (st && st.back && st.back.isConnected) st.back.focus();
  }
  function cancelModal() { var st = modalState; hideModal(); if (st && st.onCancel) st.onCancel(); }

  // ── Chrono ──
  function tick() {
    if (!run || !run.started || run.i >= run.qs.length) return;
    var e = elapsed(run), b = budget(run);
    if (run.noLook) {
      var left = b - e, ex = $('exam-timer');
      if (ex) { ex.textContent = '⏱ reste ' + clock(left); ex.classList.toggle('over', left <= 60); }
      if (left <= 0) { run.timeUp = true; hideModal(); abandonRun(); }
    } else {
      var el = $('exam-timer');
      if (el) { el.textContent = '⏱ ' + clock(e) + ' / ' + clock(b); el.classList.toggle('over', e > b); }
    }
  }
  setInterval(tick, 1000);

  var CHEER = ['Une question à la fois.', 'Tu gères !', 'Lis bien l\'énoncé, tout est dedans.', 'Pas à pas.', 'Respire, tu connais ça.',
               'Fais confiance à ton raisonnement.', 'Chaque question compte, mais pas plus qu\'une.', 'Tranquille, tu avances bien.',
               'Pose les choses avant de calculer.', 'Tu t\'es entraîné pour ça.'];
  // Titre du bandeau : le chapitre (ou le test complet / sur mesure)
  function runTitle() {
    if (run.key === 'suite') return 'Test complet';
    if (run.key === 'custom') return 'Quiz sur mesure';
    var el = /^chap-/.test(run.key) ? document.querySelector('.chapter[data-chap="' + run.key + '"]') : document.querySelector('.concept[data-id="' + run.key + '"]');
    var ch = el && el.closest('.chapter'), t = ch && ch.querySelector('.chapter-title');
    return t ? t.textContent : '';
  }
  // Bandeau « quiz en cours » : bleu en mode normal, noir en mode examen
  function examLive() {
    var live = !!(run && run.started && run.i < run.qs.length);
    zoom.classList.toggle('quiz-live', live);
    zoom.classList.toggle('exam-live', live && !!run.noLook);
    backdrop.classList.toggle('blur', live);
    backdrop.classList.toggle('exam', live && !!run.noLook);
    document.body.classList.toggle('exam-on', live && !!run.noLook);
    if (live) $('strip-label').textContent = (run.noLook ? 'Examen' : 'Quiz') + ' · ' +
      ((run.cfg && run.cfg.hideNames && run.key !== 'suite') ? (run.noLook ? 'sans support' : 'support autorisé') : runTitle());
    zoom.classList.toggle('names-hidden', live && !!(run.cfg && run.cfg.hideNames));
    if (run && run.head && !live) { $('zoom-kicker').textContent = run.head.k; $('zoom-title').innerHTML = run.head.t; }
  }

  // Historique : une barre par tentative (score au-dessus, temps dessous). Clic : détail.
  function histChart(hist, markLast) {
    var h = '<div class="hist-scroll"><div class="hist" role="group" aria-label="' + hist.length + ' tentative' + (hist.length > 1 ? 's' : '') + '">';
    hist.forEach(function (x, k) {
      var d = new Date(x.d).toLocaleDateString('fr-FR');
      h += '<button type="button" class="hcol" data-i="' + k + '" aria-pressed="false" aria-label="' + d + ', ' + pct(x.s) + ', ' + clock(x.t) + (x.x ? ', examen' : '') + '">' +
           '<span class="hb' + (markLast && k === hist.length - 1 ? ' now' : '') + (x.x ? ' ex' : '') + '" data-tier="' + tier(x.s) + '" style="height:' + Math.max(3, Math.round(100 * x.s)) + '%">' +
           '<span class="hp">' + Math.round(100 * x.s) + '</span></span>' +
           '<span class="ht">' + clock(x.t) + '</span><span class="hx">' + (x.x ? CAP_ICON : '') + '</span></button>';
    });
    return h + '</div></div><div class="hist-legend">' + CAP_ICON + ' Mode examen · clique une barre pour voir le détail</div><div class="hist-detail" hidden></div>';
  }
  // Un seul essai : même bloc que la fin d'un quiz
  function histBlock(key, hist, markLast) {
    if (hist.length === 1 && !markLast) {
      var x = hist[0];
      return '<div class="qz-result small"><div class="qz-score" data-tier="' + tier(x.s) + '">' + icon(tier(x.s)) + ' ' + pct(x.s) + '</div>' +
             '<div class="qz-sub">' + new Date(x.d).toLocaleDateString('fr-FR') + ' · ⏱ ' + clock(x.t) + (x.x ? ' · examen' : '') + '</div>' +
             '<button type="button" class="qz-btn small hist-one" data-i="0">Voir le détail</button></div><div class="hist-detail" hidden></div>';
    }
    return histChart(hist, markLast);
  }
  function wireHist(root, key, hist) {
    var det = root.querySelector('.hist-detail'); if (!det) return;
    var sc = root.querySelector('.hist-scroll'); if (sc) sc.scrollLeft = sc.scrollWidth;
    arr(root.querySelectorAll('.hcol, .hist-one')).forEach(function (b) {
      b.addEventListener('click', function () {
        var on = b.getAttribute('aria-pressed') === 'true';
        arr(root.querySelectorAll('.hcol')).forEach(function (o) { o.setAttribute('aria-pressed', 'false'); });
        if (on) { det.hidden = true; det.innerHTML = ''; return; }
        b.setAttribute('aria-pressed', 'true');
        det.innerHTML = attemptView(key, hist[+b.dataset.i]); det.hidden = false;
        wireMarks(det);
        var rd = det.querySelector('.redo'); if (rd) rd.addEventListener('click', function () { redo(attemptById(rd.dataset.a), rd.dataset.k); });
      });
    });
  }
  var CAP_ICON = '<svg class="cap" viewBox="0 0 24 18" width="16" height="12" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="M12 2 1.5 7 12 12l10.5-5z"/><path d="M5.5 9v4.2c0 1.4 2.9 2.8 6.5 2.8s6.5-1.4 6.5-2.8V9"/><path d="M22.5 7v5"/></svg>';
  var CFG_LABEL = { hideNames: 'noms masqués', hideProg: 'progression masquée', noHint: 'sans indice', noAns: 'sans « Voir la réponse »' };
  function attemptView(key, e) {
    var a = attemptById(e.a); if (!a) return '<p class="rd-empty">Tentative introuvable.</p>';
    var G = groups(), ids = G[key] || null, own = a.key === key;
    var qs = ids ? a.qs.filter(function (q) { return ids.indexOf(q.id) >= 0; }) : a.qs;
    var c = a.cfg || {}, flags = Object.keys(CFG_LABEL).filter(function (k) { return c[k]; }).map(function (k) { return CFG_LABEL[k]; });
    var from = own ? '' : ' · extrait de : ' + attemptName(a.key);
    var h = '<div class="hd-head"><b>' + new Date(a.d).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }) + '</b> · ' + (a.mode === 'exam' ? 'Examen' : 'Quiz') +
            ' · ' + icon(tier(e.s)) + ' ' + pct(e.s) + ' · ⏱ ' + clock(e.t) + (a.ab ? ' · abandonné' : '') + from +
            (flags.length ? '<div class="hd-flags">' + flags.join(' · ') + '</div>' : '') + '</div>';
    var multi = qs.some(function (q) { var n = qnode(q.id); return n && n.closest('.concept') !== qnode(qs[0].id).closest('.concept'); });
    h += multi ? conceptTree({ qs: qs }, 'course') : qList(qs);
    h += '<div class="hd-go"><button type="button" class="qz-btn primary redo" data-a="' + a.id + '" data-k="' + key + '">' + (own ? 'Refaire ce test' : 'Refaire ces questions') + '</button></div>';
    return h;
  }
  function attemptName(k) {
    if (k === 'suite') return 'Test complet'; if (k === 'custom') return 'Quiz sur mesure';
    if (/^chap-/.test(k)) { var ch = document.querySelector('.chapter[data-chap="' + k + '"]'); return ch ? ch.querySelector('.chapter-title').textContent : k; }
    var el = document.querySelector('.concept[data-id="' + k + '"]'); return el ? el.querySelector('.open').textContent : k;
  }
  // Refaire : mêmes questions, mêmes réglages
  function redo(a, key) {
    if (!a) return;
    key = key || a.key;
    var ids = groups()[key] || null;
    var nodes = a.qs.filter(function (q) { return !ids || ids.indexOf(q.id) >= 0; }).map(function (q) { return qnode(q.id); }).filter(Boolean);
    var byCourse = allNodes(); nodes.sort(function (x, y) { return byCourse.indexOf(x) - byCourse.indexOf(y); });
    var cfg = Object.assign({}, PREP_DEF, a.cfg || {}, { mode: a.mode });
    var back = run ? { key: run.key, base: run.base, chapter: run.chapter, head: { k: $('zoom-kicker').textContent, t: $('zoom-title').innerHTML } } : null;
    startQuiz(key, nodes, key !== nodes[0].closest('.concept').dataset.id);
    run.preset = cfg; run.presetFrom = a; run.back = back;
    renderReady();
  }
  // ── Détail d'une tentative : concepts › questions › détails ──
  function qnode(id) { return document.querySelector('.q[data-qid="' + id + '"]'); }
  function esc(x) { return String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  function qDetail(q, node) {
    var info = qInfo(node), h = '';
    var show = function (lab, v) { h += '<div class="qd-row"><span class="qd-lab">' + lab + '</span><span>' + v + '</span></div>'; };
    if (!q.f) show('État', 'Pas faite');
    else if (q.s) show('État', 'Passée (0 pt)');
    else if (q.g) show('État', 'Réponse affichée (0 pt)');
    if (q.h) show('Indice', 'utilisé');
    if (info.type === 'mcq') {
      if (q.wr && q.wr.length) show('Choix faux', q.wr.map(function (k) { return info.options[k - 1]; }).join(' · '));
      show('Bonne réponse', info.answers.map(function (k) { return info.options[k - 1]; }).join(' · '));
    } else if (info.type === 'tf') {
      if (q.gv !== null && q.gv !== undefined) show('Ta réponse', q.gv === 'true' ? 'Vrai' : 'Faux');
      show('Bonne réponse', info.answer === 'true' ? 'Vrai' : 'Faux');
    } else {
      if (q.wr && q.wr.length) show('Essais faux', q.wr.map(esc).join(' · '));
      if (q.gv) show('Ta réponse', esc(q.gv));
      show('Réponse attendue', info.type === 'numeric' ? String(info.answer).replace('.', ',') : esc(info.answers[0]));
    }
    var ex = part(node, 'q-explain'); if (ex) h += '<div class="qd-explain">' + ex + '</div>';
    return h;
  }
  function qList(qs) {
    return '<div class="qt-list">' + qs.map(function (q, k) {
      var node = qnode(q.id); if (!node) return '';
      var qt = q.f ? (q.p >= 0.999 ? 'gold' : (q.p > 0 ? 'mid' : 'low')) : 'low';
      return '<details class="qt-q"><summary><span class="qt-n">' + (k + 1) + '.</span><span class="qt-txt">' + part(node, 'q-text') + '</span>' +
             '<span class="pts" data-tier="' + qt + '">' + (q.f ? fmtPts(q.p) : '—') + '</span></summary><div class="qt-body">' + qDetail(q, node) + '</div></details>';
    }).join('') + '</div>';
  }
  // Proposer un statut : « Pas vu », ou statut en désaccord avec le score
  function suggestion(id, sc) {
    var st = store[id];
    if (!st) return { pick: sc >= 0.75 ? 'done' : 'review', text: 'Tu n\'as pas encore noté ce concept. Où en es-tu ?', small: 'Pas encore noté' };
    if (st === 'done' && sc < passMark()) return { pick: 'review', text: 'Noté « Compris », mais ' + pct(sc) + ' ici. À revoir ?', small: 'Noté Compris · ' + pct(sc) };
    if (st === 'review' && sc >= goldMark()) return { pick: 'done', text: 'Noté « À revoir », mais ' + pct(sc) + ' ici. Compris ?', small: 'Noté À revoir · ' + pct(sc) };
    return null;
  }
  function suggLine(id, sc) {
    var sg = suggestion(id, sc); if (!sg) return '';
    return '<div class="qt-sugg"><span>' + sg.small + '</span><span class="qt-sb">' +
      '<button type="button" class="mini' + (sg.pick === 'done' ? ' on-done' : '') + '" data-mark="done" data-id="' + id + '">Compris</button>' +
      '<button type="button" class="mini' + (sg.pick === 'review' ? ' on-review' : '') + '" data-mark="review" data-id="' + id + '">À revoir</button>' +
      '<button type="button" class="mini x" data-mark="skip" data-id="' + id + '" aria-label="Ignorer">✕</button></span></div>';
  }
  function markId(id, v) {
    if (current && current.dataset.id === id) { setStatus(v); return; }
    store[id] = v; save(); refresh();
  }
  function wireMarks(root) {
    arr(root.querySelectorAll('[data-mark]')).forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.preventDefault();
        var box = b.closest('.qz-mark, .qt-sugg'), v = b.dataset.mark;
        if (v !== 'skip') markId(b.dataset.id, v);
        if (box.classList.contains('qt-sugg')) box.innerHTML = v === 'skip' ? '' : '<span class="done-note">Noté : <b>' + (v === 'done' ? 'Compris' : 'À revoir') + '</b></span>';
        else box.innerHTML = '<span class="done-note">Noté : <b>' + (v === 'done' ? 'Compris' : 'À revoir') + '</b>. Tu peux le changer en haut du panneau.</span>';
      });
    });
  }
  function conceptTree(A, so) {
    var by = {}, order = [];
    A.qs.forEach(function (q) {
      var node = qnode(q.id); if (!node) return;
      var c = node.closest('.concept'), id = c.dataset.id;
      if (!by[id]) { by[id] = { el: c, id: id, qs: [], pts: 0, idx: allConcepts.indexOf(c) }; order.push(id); }
      by[id].qs.push(q); by[id].pts += q.p;
    });
    var rows = order.map(function (id) { var r = by[id]; r.sc = r.pts / r.qs.length; return r; });
    rows.sort(function (a, b) { if (so === 'course') return a.idx - b.idx; var d = a.sc - b.sc; return so === 'strong' ? -d : d; });
    return rows.map(function (r) {
      var sg = suggestion(r.id, r.sc);
      return '<details class="qt-c"><summary><span class="qt-txt">' + r.el.querySelector('.open').innerHTML + '</span>' +
             '<span class="pts" data-tier="' + tier(r.sc) + '">' + icon(tier(r.sc)) + ' ' + pct(r.sc) + '</span></summary>' +
             suggLine(r.id, r.sc) +
             qList(r.qs) + '</details>';
    }).join('');
  }
  function renderResults() {
    var R = recordRun(run), total = R.total, score = R.score, rec = R.rec, wasBest = R.wasBest;
    refresh();

    var h = '<div class="qz-result"><div class="qz-score" data-tier="' + tier(score) + '">' + icon(tier(score)) + ' ' + pct(score) + '</div>' +
            '<div class="qz-sub">' + short(total) + ' / ' + run.qs.length + ' pts · tentative n°' + rec.attempts +
            (wasBest !== null ? ' · meilleur avant : ' + pct(wasBest) : '') + ' · ⏱ ' + clock(run.elapsed || 0) +
            (run.timeUp ? ' · temps écoulé' : (run.abandoned ? ' · quiz abandonné' : '')) + '</div></div>';

    // Progression : les dernières tentatives (score en barres, temps dessous)
    var hist = rec.history || [];
    if (hist.length > 1) {
      h += '<details class="qz-sec" open id="qz-prog"><summary class="qz-h4">Progression</summary>' + histChart(hist, true);
      var prev = hist[hist.length - 2];
      var dt = Math.round((run.elapsed || 0) - prev.t);
      h += '<div class="hist-note">Par rapport à la fois précédente : ' + (score >= prev.s ? '+' : '') + Math.round(100 * (score - prev.s)) + ' points de %' +
           (Math.abs(dt) >= 1 ? ', ' + clock(Math.abs(dt)) + (dt < 0 ? ' plus vite' : ' plus lent') : '') + '.</div></details>';
    }

    var A = R.attempt;
    if (run.chapter) {
      var so = setting('sortBy', 'weak');
      h += '<details class="qz-sec" open><summary class="qz-h4">Par concept</summary><div class="qz-sortrow"><span>Trier :</span><div class="seg small" role="group" aria-label="Trier">' +
           '<button type="button" data-sort="weak" aria-pressed="' + (so === 'weak') + '">Plus faible d\'abord</button>' +
           '<button type="button" data-sort="strong" aria-pressed="' + (so === 'strong') + '">Plus fort d\'abord</button>' +
           '<button type="button" data-sort="course" aria-pressed="' + (so === 'course') + '">Ordre du cours</button></div></div>' +
           '<div id="qz-tree"></div></details>';
    } else {
      h += '<details class="qz-sec" open><summary class="qz-h4">Par question (' + run.qs.length + ')</summary>' +
           suggLine(current.dataset.id, score) + qList(A.qs) + '</details>';
    }

    // « Suivant » : concept suivant sur la frise, ou chapitre suivant pour un quiz de chapitre
    var nextEl = null, nextCh = null, isCustom = run.key === 'custom';
    if (isCustom) { /* pas de suite pour un quiz sur mesure */ }
    else if (run.chapter && run.key !== 'suite') { var ci = chapters.findIndex(function (c) { return c.dataset.chap === run.key; }); nextCh = chapters[ci + 1] || null; }
    else { nextEl = allConcepts[allConcepts.indexOf(current) + 1] || null; }
    var hasNext = !!(nextEl || nextCh);
    h += '<div class="qz-actions">' + (!run.chapter ? '<button type="button" class="qz-btn" id="qz-back">Revoir la fiche</button>' : '') +
         (isCustom ? '<button type="button" class="qz-btn" id="qz-edit2">Modifier la sélection</button>' : '') +
         '<button type="button" class="qz-btn' + (hasNext ? '' : ' primary') + '" id="qz-again">Recommencer</button>' +
         (hasNext ? '<button type="button" class="qz-btn primary" id="qz-nextq">' + (nextCh ? 'Chapitre suivant →' : 'Suivant →') + '</button>' : '') +
         '</div>';
    if (nextEl) h += '<div class="qz-nextinfo">Ensuite : ' + nextEl.querySelector('.open').innerHTML + '</div>';
    else if (nextCh) h += '<div class="qz-nextinfo">Ensuite : ' + nextCh.querySelector('.chapter-title').textContent + '</div>';
    body.innerHTML = h;
    body.scrollTop = 0;

    var key = run.key, nodes = run.base, chap = run.chapter;
    $('qz-again').addEventListener('click', function () { startQuiz(key, nodes, chap, true); });
    if ($('qz-back')) $('qz-back').addEventListener('click', function () { showTab('fiche'); });
    if ($('qz-edit2')) $('qz-edit2').addEventListener('click', function () { run = null; renderBuilder(); });
    if ($('qz-prog')) wireHist($('qz-prog'), run.key, hist);
    wireMarks(body);
    if ($('qz-mark-x')) $('qz-mark-x').addEventListener('click', function () { $('qz-mark').remove(); });
    if ($('qz-tree')) {
      var drawTree = function () {
        $('qz-tree').innerHTML = conceptTree(A, setting('sortBy', 'weak'));
        wireMarks($('qz-tree'));
        arr(body.querySelectorAll('[data-sort]')).forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.sort === setting('sortBy', 'weak') ? 'true' : 'false'); });
      };
      arr(body.querySelectorAll('[data-sort]')).forEach(function (b) {
        b.addEventListener('click', function () { opts.sortBy = b.dataset.sort; osave(); drawTree(); });
      });
      drawTree();
    }
    if ($('qz-nextq')) $('qz-nextq').addEventListener('click', function () {
      if (nextEl) { originEl = nextEl; opener = nextEl.querySelector('.open'); tab = 'quiz'; fill(nextEl); }
      else if (nextCh) loadChapterQuiz(nextCh, nextCh.querySelector('.chap-quiz'));
    });
    ($('qz-nextq') || $('qz-again')).focus();
  }

  // Mode examen : quitter un quiz lancé demande confirmation, puis compte le reste à 0
  function locked() { return run && run.noLook && run.started && run.i < run.qs.length; }
  function guard(action) {
    if (!locked()) { action(); return; }
    if (modalState && modalState.kind === 'leave') { modalState.pending = action; return; }   // garder la dernière action demandée
    showModal({ kind: 'leave', pending: action, title: 'Quitter l\'examen ?',
      html: '<p>En mode examen, les questions restantes comptent 0.</p>',
      buttons: [
        { label: 'Rester', cls: 'primary' },
        { label: 'Quitter', cls: 'danger', onClick: function (st) {
            run.abandoned = true; run.i = run.qs.length; recordRun(run); run = null; examLive(false); refresh();
            st.pending();
          } }
      ] });
  }

  // ── Réglages ──
  function openSettings(btn) {
    opener = btn; originEl = btn; current = null; mode = 'settings';
    pauseRun();
    zoom.classList.add('chapter-mode'); zoom.classList.remove('tab-quiz');
    $('zoom-kicker').textContent = 'Réglages';
    $('zoom-title').textContent = 'Préférences';
    renderSettings();
    animateIn(btn);
  }
  function renderSettings() {
    var th = setting('theme', 'system'), ref = setting('ref', 'best');
    function seg(name, val, choices) {
      return '<div class="seg" role="group">' + choices.map(function (c) {
        return '<button type="button" data-set="' + name + '" data-val="' + c[0] + '" aria-pressed="' + (String(val) === String(c[0])) + '">' + c[1] + '</button>';
      }).join('') + '</div>';
    }
    body.innerHTML =
      '<div class="set-row"><span class="lbl">Thème</span>' + seg('theme', th, [['system', 'Système'], ['light', 'Clair'], ['dark', 'Sombre']]) + '</div>' +
      '<div class="set-row"><span class="lbl">Seuil de réussite<span class="sub">En dessous : ✗.</span></span>' +
        '<span class="rng"><input type="range" id="set-pass" min="10" max="85" step="5" value="' + Math.round(100 * passMark()) + '" aria-label="Seuil de réussite"> <output id="out-pass"></output></span></div>' +
      '<div class="set-row"><span class="lbl">Seuil de perfectionnement<span class="sub">À partir de : ★.</span></span>' +
        '<span class="rng"><input type="range" id="set-gold" min="60" max="100" step="5" value="' + Math.round(100 * goldMark()) + '" aria-label="Seuil de perfectionnement"> <output id="out-gold"></output></span></div>' +
      '<div class="set-row"><span class="lbl">Score de référence<span class="sub">Utilisé sur les cartes, les barres et dans « Composer un quiz ».</span></span>' +
        seg('ref', ref, [['best', 'Meilleur'], ['last', 'Dernier']]) + '</div>' +
      '<div class="set-row"><span class="lbl">Historique gardé<span class="sub">Tentatives gardées par concept, chapitre ou test.</span></span>' +
        '<div class="seg" role="group">' + [[10, '10'], [20, '20'], [50, '50'], [100, '100'], [0, '∞']].map(function (c) {
          return '<button type="button" data-hmax="' + c[0] + '" aria-pressed="' + (+setting('histMax', 0) === c[0]) + '">' + c[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="set-row"><span class="lbl">Temps par question<span class="sub">Base du chrono (conseillé, ou limite en mode examen).</span></span>' +
        '<span class="rng"><input type="range" id="set-perq" min="30" max="300" step="15" value="' + perQ() + '" aria-label="Temps par question"> <output id="out-perq"></output></span></div>' +
      '<div class="set-row"><span class="lbl">Pénalité d\'indice<span class="sub">Points retirés à la question quand on prend l\'indice.</span></span>' +
        '<span class="rng"><input type="range" id="set-hint" min="0" max="50" step="5" value="' + Math.round(100 * hintCostVal()) + '" aria-label="Pénalité d\'indice"> <output id="out-hint"></output></span></div>' +
      '<div class="set-row"><span class="lbl">Sauvegarde<span class="sub">Progression, scores, historique et réglages, pour changer d\'ordinateur ou de navigateur.</span></span><span class="set-danger" style="gap: 8px">' +
        '<button type="button" class="qz-btn" id="set-export" style="color: var(--ink); border-color: var(--line)">Exporter (.json)</button>' +
        '<button type="button" class="qz-btn" id="set-import" style="color: var(--ink); border-color: var(--line)">Importer…</button>' +
        '<input type="file" id="set-file" accept="application/json,.json" hidden></span></div>' +
      '<div class="set-row"><span class="lbl">Données<span class="sub">Gardées dans ce navigateur.</span></span><span class="set-danger">' +
        '<button type="button" class="qz-btn" id="set-reset">Remettre « Compris » à zéro</button>' +
        '<button type="button" class="qz-btn" id="set-reset-quiz">Effacer les quiz</button>' +
        '<button type="button" class="qz-btn" id="set-reset-opts">Réglages par défaut</button></span></div>';
    function outs() {
      $('out-pass').textContent = $('set-pass').value + ' %';
      $('out-gold').textContent = $('set-gold').value + ' %';
      $('out-perq').textContent = clock(+$('set-perq').value);
      var hv = +$('set-hint').value; $('out-hint').textContent = hv ? '−' + (hv / 100).toFixed(2).replace('.', ',') + ' pt' : 'aucune';
    }
    outs();
    arr(body.querySelectorAll('[data-hmax]')).forEach(function (b) {
      b.addEventListener('click', function () {
        var v = +b.dataset.hmax, kept = v ? pruneList(v) : log.attempts, lost = log.attempts.length - kept.length;
        function apply() { opts.histMax = v; osave(); if (lost) { log.attempts = kept; qsave(); } refresh(); renderSettings(); var f = body.querySelector('[data-hmax="' + v + '"]'); if (f) f.focus(); }
        if (!lost) { apply(); return; }
        showModal({ title: 'Effacer ' + lost + ' tentative' + (lost > 1 ? 's' : '') + ' ?', html: '<p>Avec cette limite, les plus anciennes ne sont plus gardées.</p>',
          buttons: [{ label: 'Annuler', cls: 'primary' }, { label: 'Effacer', cls: 'danger', onClick: apply }] });
      });
    });
    arr(body.querySelectorAll('[data-set]')).forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.dataset.val; opts[b.dataset.set] = v === 'true' ? true : v === 'false' ? false : v;
        osave(); refresh(); renderSettings();
        body.querySelector('[data-set="' + b.dataset.set + '"][data-val="' + v + '"]').focus();
      });
    });
    $('set-pass').addEventListener('input', function () {
      opts.pass = +this.value / 100;
      if (goldMark() < opts.pass + 0.05) { opts.gold = Math.min(1, opts.pass + 0.05); $('set-gold').value = Math.round(100 * opts.gold); }
      outs(); osave(); refresh();
    });
    $('set-gold').addEventListener('input', function () {
      opts.gold = +this.value / 100;
      if (passMark() > opts.gold - 0.05) { opts.pass = Math.max(0.1, opts.gold - 0.05); $('set-pass').value = Math.round(100 * opts.pass); }
      outs(); osave(); refresh();
    });
    $('set-perq').addEventListener('input', function () { opts.perQ = +this.value; outs(); osave(); });
    $('set-hint').addEventListener('input', function () { opts.hint = +this.value / 100; outs(); osave(); });
    $('set-export').addEventListener('click', function () {
      var data = { app: 'revision', matiere: SUBJ.id, version: 2, date: new Date().toISOString(), progression: store, tentatives: log.attempts, reglages: opts };
      var blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = SUBJ.id + '-progression-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    });
    $('set-import').addEventListener('click', function () { $('set-file').click(); });
    $('set-file').addEventListener('change', function () {
      var f = this.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var d;
        try { d = JSON.parse(rd.result); } catch (e) { d = null; }
        var okApp = d && (d.app === 'revision' ? d.matiere === SUBJ.id : (d.app === 'meca-analytique' && SUBJ.id === 'meca-analytique'));
        if (!okApp || typeof d.progression !== 'object' || !Array.isArray(d.tentatives)) {
          showModal({ title: 'Format inconnu', html: '<p>Format inconnu : ce fichier n\'est pas une sauvegarde lisible par cette page.</p>', buttons: [{ label: 'OK', cls: 'primary' }] });
          return;
        }
        var nQuiz = d.tentatives.length, nProg = Object.keys(d.progression).length;
        showModal({ title: 'Importer cette sauvegarde ?',
          html: '<p>Sauvegarde du ' + new Date(d.date).toLocaleDateString('fr-FR') + ' : ' + nProg + ' statut(s), ' + nQuiz + ' tentative(s).</p>' +
                '<p>Elle <b>remplace</b> ta progression actuelle dans ce navigateur.</p>',
          buttons: [{ label: 'Annuler', cls: 'primary' }, { label: 'Remplacer', cls: 'danger', onClick: function () {
            store = d.progression; log = { attempts: d.tentatives }; paused = {};
            if (d.reglages && typeof d.reglages === 'object') { opts = d.reglages; osave(); }
            save(); qsave(); refresh(); renderSettings();
          } }] });
      };
      rd.readAsText(f);
      this.value = '';
    });
    $('set-reset').addEventListener('click', function () {
      showModal({ title: 'Remettre « Compris » à zéro ?', html: '<p>Les scores de quiz restent.</p>',
        buttons: [{ label: 'Annuler', cls: 'primary' }, { label: 'Remettre à zéro', cls: 'danger', onClick: function () { store = {}; save(); refresh(); } }] });
    });
    $('set-reset-opts').addEventListener('click', resetOpts);
    $('set-reset-quiz').addEventListener('click', function () {
      showModal({ title: 'Effacer tous les quiz ?', html: '<p>Scores, historique et quiz en cours. La progression « Compris » reste.</p>',
        buttons: [{ label: 'Annuler', cls: 'primary' }, { label: 'Tout effacer', cls: 'danger', onClick: function () { log = { attempts: [] }; paused = {}; qsave(); refresh(); } }] });
    });
  }

  // ── Composer un quiz (sur mesure) ──
  function resetOpts() {
    showModal({ title: 'Remettre les réglages par défaut ?', html: '<p>Thème, mode examen, seuils, temps et pénalité d\'indice. Ta progression et tes scores restent.</p>',
      buttons: [{ label: 'Annuler', cls: 'primary' }, { label: 'Réinitialiser', cls: 'danger', onClick: function () {
        opts = { builder: opts.builder }; osave(); refresh(); renderSettings();
      } }] });
  }
  function reviewIds() {   // statut « À revoir »
    return allConcepts.filter(function (el) { return store[el.dataset.id] === 'review'; }).map(function (el) { return el.dataset.id; });
  }
  function untestedIds() { return allConcepts.filter(function (el) { var r = qstore[el.dataset.id]; return !(r && r.attempts); }).map(function (el) { return el.dataset.id; }); }
  function notPerfectIds() {   // testés, mais pas encore ★
    return allConcepts.filter(function (el) { var r = qstore[el.dataset.id]; return r && r.attempts && refScore(r) < goldMark(); }).map(function (el) { return el.dataset.id; });
  }
  var FILTERS = [
    { key: 'review', label: function () { return 'À revoir'; }, ids: function () { return reviewIds(); } },
    { key: 'below', label: function () { return 'Sous le seuil (✗ &lt; ' + pct(passMark()) + ')'; }, ids: function () { return belowIds(); } },
    { key: 'notperfect', label: function () { return 'Pas encore ★'; }, ids: function () { return notPerfectIds(); } },
    { key: 'untested', label: function () { return 'Jamais testés'; }, ids: function () { return untestedIds(); } }
  ];
  function belowIds() {    // score de référence sous le seuil de réussite
    return allConcepts.filter(function (el) {
      var rec = qstore[el.dataset.id];
      return rec && rec.attempts && refScore(rec) < passMark();
    }).map(function (el) { return el.dataset.id; });
  }
  function allNodes() { var a = []; arr(document.querySelectorAll('.chapter')).forEach(function (ch) { arr(ch.querySelectorAll('.concept')).forEach(function (el) { a = a.concat(questionsOf(el)); }); }); return a; }
  function openSuite(btn) {
    opener = btn; originEl = btn; current = null; mode = 'chapter';
    zoom.classList.remove('tab-quiz'); zoom.classList.add('chapter-mode');
    $('zoom-kicker').textContent = 'Tout le cours';
    $('zoom-title').textContent = 'Test complet';
    if (paused.suite) resumeRun('suite'); else startQuiz('suite', allNodes(), true);
    animateIn(btn);
  }
  function openBuilder(btn) {
    opener = btn; originEl = btn; current = null; mode = 'builder';
    zoom.classList.add('chapter-mode');
    $('zoom-kicker').textContent = 'Quiz sur mesure';
    $('zoom-title').textContent = 'Composer un quiz';
    if (paused.custom) resumeRun('custom'); else renderBuilder();
    animateIn(btn);
  }
  function renderBuilder() {
    examLive(false);
    $('zoom-kicker').textContent = 'Quiz sur mesure';
    $('zoom-title').textContent = 'Composer un quiz';
    var sel = opts.builder || reviewIds();
    var crec = qstore.custom;
    var open = setting('bldMore', true);
    var h = '<div class="bld-bar' + (open ? '' : ' shut') + '"><div class="bld-fixed" role="group" aria-label="Sélection">' +
      '<button type="button" class="qz-btn" data-preset="all">Tout</button>' +
      '<button type="button" class="qz-btn" data-preset="none">Aucun</button>' +
      '<button type="button" class="qz-btn bld-more" id="bld-more" aria-expanded="' + open + '" aria-controls="bld-strip" aria-label="' + (open ? 'Masquer les filtres' : 'Afficher les filtres') + '">' + (open ? '›' : '‹ Filtres') + '</button></div>' +
      '<div class="bld-strip" id="bld-strip"' + (open ? '' : ' hidden') + ' role="group" aria-label="Filtres">' +
      FILTERS.map(function (f) {
        return '<label class="chip" data-filter="' + f.key + '"><input type="checkbox"> <span>' + f.label() + '</span> <span class="n"></span></label>';
      }).join('') + '</div></div>';
    if (crec && crec.attempts) h += '<div class="bld-last">Dernier quiz sur mesure : ' + icon(tier(crec.last)) + ' ' + pct(crec.last) + '</div>';
    chapters.forEach(function (ch) {
      h += '<fieldset class="bld-ch"><legend><label class="bld-row"><input type="checkbox" data-ch="' + ch.dataset.chap + '"> ' +
           ch.querySelector('.kicker').textContent + ' · ' + ch.querySelector('.chapter-title').textContent + '</label></legend>';
      arr(ch.querySelectorAll('.concept')).forEach(function (el) {
        var id = el.dataset.id, rec = qstore[id], st = store[id];
        var meta = (st === 'done' ? 'Compris' : st === 'review' ? 'À revoir' : '') +
                   (rec && rec.attempts ? (st ? ' · ' : '') + refName() + ' ' + icon(tier(refScore(rec))) + ' ' + pct(refScore(rec)) : '');
        h += '<label class="bld-row"><input type="checkbox" value="' + id + '"' + (sel.indexOf(id) >= 0 ? ' checked' : '') + '> <span>' +
             el.querySelector('.open').innerHTML + '</span><span class="meta">' + meta + '</span></label>';
      });
      h += '</fieldset>';
    });
    h += '<div class="bld-foot"><span id="bld-count"></span><button type="button" class="qz-btn primary" id="bld-go">Préparer le quiz</button></div>';
    body.innerHTML = h; body.scrollTop = 0;

    function boxes() { return arr(body.querySelectorAll('input[value]')); }
    function sync() {
      var ids = boxes().filter(function (b) { return b.checked; }).map(function (b) { return b.value; });
      opts.builder = ids; osave();
      // chaque filtre : coché si tous ses concepts sont choisis, trait si une partie, vide sinon
      FILTERS.forEach(function (f) {
        var chip = body.querySelector('[data-filter="' + f.key + '"]'), cb = chip.querySelector('input');
        var m = f.ids(), on = m.filter(function (id) { return ids.indexOf(id) >= 0; }).length;
        chip.querySelector('.n').textContent = '(' + m.length + ')';
        cb.disabled = !m.length; chip.classList.toggle('off', !m.length);
        cb.checked = m.length > 0 && on === m.length; cb.indeterminate = on > 0 && on < m.length;
      });
      arr(body.querySelectorAll('input[data-ch]')).forEach(function (cb) {
        var inner = arr(body.querySelectorAll('.bld-ch')).filter(function (f) { return f.contains(cb); })[0].querySelectorAll('input[value]');
        var on = arr(inner).filter(function (b) { return b.checked; }).length;
        cb.checked = on === inner.length; cb.indeterminate = on > 0 && on < inner.length;
      });
      var nq = 0; ids.forEach(function (id) { nq += questionsOf(document.querySelector('.concept[data-id="' + id + '"]')).length; });
      $('bld-count').textContent = ids.length + ' concept' + (ids.length > 1 ? 's' : '') + ' · ' + nq + ' questions · ⏱ ' + clock(nq * perQ());
      $('bld-go').disabled = !nq;
    }
    function fades() {
      var st = $('bld-strip'); if (!st || st.hidden) return;
      var max = st.scrollWidth - st.clientWidth;
      st.classList.toggle('fl', st.scrollLeft > 2);
      st.classList.toggle('fr', st.scrollLeft < max - 2);
    }
    $('bld-strip').addEventListener('scroll', fades, { passive: true });
    $('bld-strip').addEventListener('wheel', function (e) {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && this.scrollWidth > this.clientWidth) { this.scrollLeft += e.deltaY; e.preventDefault(); }
    }, { passive: false });
    $('bld-strip').addEventListener('focusin', function (e) { var c = e.target.closest('.chip'); if (c) c.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
    window.addEventListener('resize', fades);
    requestAnimationFrame(fades);
    boxes().forEach(function (b) { b.addEventListener('change', sync); });
    arr(body.querySelectorAll('input[data-ch]')).forEach(function (cb) {
      cb.addEventListener('change', function () {
        var f = cb.closest('.bld-ch');
        arr(f.querySelectorAll('input[value]')).forEach(function (b) { b.checked = cb.checked; });
        sync();
      });
    });
    arr(body.querySelectorAll('[data-preset]')).forEach(function (b) {
      b.addEventListener('click', function () {
        var all = b.dataset.preset === 'all';
        boxes().forEach(function (x) { x.checked = all; });
        sync();
      });
    });
    // un filtre ajoute ses concepts (ou les retire s'ils sont déjà tous choisis)
    FILTERS.forEach(function (f) {
      var chip = body.querySelector('[data-filter="' + f.key + '"]'), cb = chip.querySelector('input');
      cb.addEventListener('change', function () {
        var m = f.ids(), add = cb.checked;
        boxes().forEach(function (x) { if (m.indexOf(x.value) >= 0) x.checked = add; });
        sync();
      });
    });
    $('bld-more').addEventListener('click', function () {
      var strip = $('bld-strip'), show = strip.hidden;
      strip.hidden = !show; this.setAttribute('aria-expanded', show); this.textContent = show ? '›' : '‹ Filtres';
      this.setAttribute('aria-label', show ? 'Masquer les filtres' : 'Afficher les filtres');
      this.closest('.bld-bar').classList.toggle('shut', !show);
      opts.bldMore = show; osave(); fades();
    });
    $('bld-go').addEventListener('click', function () {
      var nodes = [];
      (opts.builder || []).forEach(function (id) { nodes = nodes.concat(questionsOf(document.querySelector('.concept[data-id="' + id + '"]'))); });
      startQuiz('custom', nodes, true);
    });
    sync();
  }

  function escapeHtml(s) { return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function setStatus(v) {
    if (!current) return;
    if (v === 'none') delete store[current.dataset.id]; else store[current.dataset.id] = v;
    save(); refresh(); syncStatus();
  }

  // ---------------------------------------------------------------
  //  Événements
  // ---------------------------------------------------------------
  allConcepts.forEach(function (el) { el.querySelector('.open').addEventListener('click', function () { open(el); }); });
  $('zoom-close').addEventListener('click', function () { guard(close); });
  backdrop.addEventListener('click', function () { if (!locked()) close(); });   // pendant un examen : clic dehors = rien
  $('zoom-prev').addEventListener('click', function () { guard(function () { step(-1); }); });
  $('zoom-next').addEventListener('click', function () { guard(function () { step(1); }); });
  $('tab-fiche').addEventListener('click', function () { if (tab !== 'fiche') guard(function () { showTab('fiche'); }); });
  $('tab-quiz').addEventListener('click', function () { if (tab !== 'quiz') showTab('quiz'); });
  $('tab-annexe').addEventListener('click', function () { if (tab !== 'annexe') guard(function () { showTab('annexe'); }); });
  body.addEventListener('click', function (e) {
    var b = e.target.closest('.goto-annexe');
    if (b && current && current.querySelector('.annexe')) guard(function () { showTab('annexe'); });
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
    if (modalState) {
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
  $('legend-btn').addEventListener('click', function () {
    var g = pct(goldMark()), m = pct(passMark());
    function row(a, b) { return '<div class="lgd-row"><span class="lgd-k">' + a + '</span><span>' + b + '</span></div>'; }
    showModal({ title: 'Légende', html:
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
      buttons: [{ label: 'Fermer', cls: 'primary' }] });
  });

  refresh();
})();
