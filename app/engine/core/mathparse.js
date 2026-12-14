// Saisie mathématique : lire une réponse tapée en Unicode ou en LaTeX.
// texte → jetons → arbre ; l'arbre donne l'aperçu (tex), le texte Unicode (uni) et la valeur (evaluate).
// ctx.mode : 'num' (nombres, π, e, fonctions), 'free' (tout, mots compris), 'show' (aperçu seul),
// 'expr' (seulement les symboles déclarés dans ctx.names, pour le futur type expr).

// ── Caractères ──
const SUP = { '⁰':'0','¹':'1','²':'2','³':'3','⁴':'4','⁵':'5','⁶':'6','⁷':'7','⁸':'8','⁹':'9','⁺':'+','⁻':'-','ⁿ':'n' };
const SUB = { '₀':'0','₁':'1','₂':'2','₃':'3','₄':'4','₅':'5','₆':'6','₇':'7','₈':'8','₉':'9' };
const TOSUP = Object.fromEntries(Object.entries(SUP).map(([k, v]) => [v, k]));
const FRAC = { '½':'(1/2)','⅓':'(1/3)','¼':'(1/4)','¾':'(3/4)' };
const GREEK = { 'α':'alpha','β':'beta','γ':'gamma','δ':'delta','ε':'varepsilon','ζ':'zeta','η':'eta','θ':'theta','ι':'iota','κ':'kappa','λ':'lambda','μ':'mu','ν':'nu','ξ':'xi','π':'pi','ρ':'rho','σ':'sigma','τ':'tau','φ':'varphi','ϕ':'phi','χ':'chi','ψ':'psi','ω':'omega','Γ':'Gamma','Δ':'Delta','Θ':'Theta','Λ':'Lambda','Ξ':'Xi','Π':'Pi','Σ':'Sigma','Φ':'Phi','Ψ':'Psi','Ω':'Omega' };
const GREEK_BACK = Object.fromEntries(Object.entries(GREEK).map(([k, v]) => [v, k]));
GREEK_BACK.epsilon = 'ε'; GREEK_BACK.phi = 'φ';
// En Unicode, un mot qui est une commande LaTeX d'un seul caractère se lit comme ce caractère : hbar → ħ
const ALIAS = Object.assign({}, GREEK_BACK, { hbar: 'ħ', partial: '∂' });
const FUNCS = ['sin','cos','tan','exp','ln','log','sqrt'];
const MATHF = { sin: Math.sin, cos: Math.cos, tan: Math.tan, exp: Math.exp, ln: Math.log, log: Math.log10 };
const DOT = '̇', DDOT = '̈';
const isLetter = c => /[A-Za-z]/.test(c) || c in GREEK;

// ── Lecture : texte → jetons ──
// mode 'num' : nombres et fonctions connues ; 'expr' : symboles déclarés ; 'free' : tout (mots compris)
function tokenize(s, ctx) {
  const out = [];
  let i = 0;
  s = s.replace(/\*\*/g, '^').replace(/−/g, '-').replace(/[×∗]/g, '*').replace(/[·⋅]/g, '*').replace(/ℏ/g, 'ħ').replace(/[½⅓¼¾]/g, c => FRAC[c]);
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    let m = /^(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:[eE][+-]?\d+)?/.exec(s.slice(i));
    if (m) { out.push({ t: 'num', v: m[0].replace(',', '.') }); i += m[0].length; continue; }
    if (c in SUP) { let v = ''; while (i < s.length && s[i] in SUP) v += SUP[s[i++]]; out.push({ t: 'sup', v }); continue; }
    if (c in SUB) { let v = ''; while (i < s.length && s[i] in SUB) v += SUB[s[i++]]; out.push({ t: 'sub', v }); continue; }
    if (c === '_') {
      i++;
      if (s[i] === '(' || s[i] === '{') { const close = s[i] === '(' ? ')' : '}', j = s.indexOf(close, i); if (j < 0) throw err('Indice non fermé.'); out.push({ t: 'sub', v: s.slice(i + 1, j).trim() }); i = j + 1; }
      else { const mm = /^[A-Za-z0-9]+/.exec(s.slice(i)) || /^./.exec(s.slice(i)); if (!mm) throw err('Indice vide.'); out.push({ t: 'sub', v: mm[0] }); i += mm[0].length; }
      continue;
    }
    if (c === 'ħ') { out.push(sym('ħ', ctx)); i++; continue; }
    if (c === '∂') { out.push({ t: 'sym', name: '∂' }); i++; continue; }
    if (c === '√') { out.push({ t: 'sqrt' }); i++; continue; }
    if ('+-*/^()='.includes(c)) { out.push({ t: 'op', v: c }); i++; continue; }
    if (isLetter(c)) {
      const units = [];
      while (i < s.length && isLetter(s[i])) { let u = s[i++]; while (s[i] === DOT || s[i] === DDOT) u += s[i++]; units.push(u); }
      if (units.join('') in ALIAS) units.splice(0, units.length, ALIAS[units.join('')]);
      splitRun(units, ctx).forEach(t => out.push(t));
      continue;
    }
    throw err('Caractère non reconnu : « ' + c + ' »');
  }
  return out;
}
function err(msg, extra) { const e = new Error(msg); e.user = true; Object.assign(e, extra || {}); return e; }
function sym(name, ctx) {
  if (ctx.mode === 'expr' && !ctx.names.includes(name) && name !== 'π') throw err('Symbole inconnu', { unknown: name });
  return { t: 'sym', name };
}
function splitRun(units, ctx) {
  const word = units.join('');
  if (ctx.mode === 'show') {
    if (FUNCS.includes(word) || (ctx.funcs || []).includes(word)) return [{ t: 'fn', name: word }];
    return units.map(u => ({ t: 'sym', name: u }));
  }
  if (ctx.mode === 'free') {
    if (FUNCS.includes(word)) return [{ t: 'fn', name: word }];
    return units.length === 1 ? [{ t: 'sym', name: word }] : [{ t: 'word', v: word }];
  }
  const names = ctx.mode === 'expr' ? ctx.names.concat(FUNCS, ['π', 'pi']) : FUNCS.concat(['π', 'pi', 'e']);
  const out = [];
  let k = 0;
  while (k < units.length) {
    let best = 0;
    let nm = '';
    for (let n = units.length - k; n > 0; n--) {
      const w = units.slice(k, k + n).join(''), a = ALIAS[w];
      if (names.includes(w)) { best = n; nm = w; break; }
      if (a && names.includes(a)) { best = n; nm = a; break; }
    }
    if (!best) throw err('Symbole inconnu', { unknown: units.slice(k).join('') });
    out.push(FUNCS.includes(nm) || (ctx.funcs || []).includes(nm) ? { t: 'fn', name: nm } : { t: 'sym', name: nm });
    k += best;
  }
  return out;
}

// ── Lecture : jetons → arbre ──
// La multiplication implicite (2m, ħω) passe avant / : p²/2m = p² / (2m).
function parse(s, ctx) {
  const tk = tokenize(s, ctx);
  if (!tk.length) return null;
  let p = 0;
  const peek = () => tk[p], isOp = v => tk[p] && tk[p].t === 'op' && tk[p].v === v;
  const startsAtom = t => t && (t.t === 'num' || t.t === 'sym' || t.t === 'fn' || t.t === 'sqrt' || t.t === 'word' || (t.t === 'op' && t.v === '('));
  function equation() { const l = expr(); if (isOp('=')) { p++; return { k: 'eq', l, r: expr() }; } return l; }
  function expr() {
    const terms = [];
    let sign = '+';
    if (isOp('-') || isOp('+')) sign = tk[p++].v;
    terms.push({ sign, n: term() });
    while (isOp('+') || isOp('-')) { const sg = tk[p++].v; terms.push({ sign: sg, n: term() }); }
    return terms.length === 1 && terms[0].sign === '+' ? terms[0].n : { k: 'add', terms };
  }
  function term() {
    let left = imp();
    while (isOp('*') || isOp('/')) {
      const op = tk[p++].v;
      if (!startsAtom(peek()) && !isOp('-')) throw err(op === '/' ? 'Il manque le dénominateur.' : 'Il manque un facteur après ×.');
      const right = isOp('-') ? (p++, { k: 'neg', a: imp() }) : imp();
      left = op === '/' ? { k: 'div', n: left, d: right } : mul(left, right, true);
    }
    return left;
  }
  function mul(a, b, explicit) {
    const items = a.k === 'mul' && !a.closed ? a.items.slice() : [a], ex = a.k === 'mul' && !a.closed ? a.ex.slice() : [];
    items.push(b); ex.push(explicit);
    return { k: 'mul', items, ex };
  }
  function imp() {
    let n = post();
    while (startsAtom(peek())) n = mul(n, post(), false);
    if (n.k === 'mul') n.closed = true;
    return n;
  }
  function post(noSub) {
    let n = atom();
    for (;;) {
      const t = peek();
      if (t && t.t === 'sup') { p++; n = { k: 'pow', b: n, e: t.v === '-' ? null : supNode(t.v) }; if (!n.e) throw err('Exposant incomplet.'); continue; }
      if (t && t.t === 'sub') {
        if (noSub) return n;
        p++;
        // p^2_i ou p²_i : l'indice va sur la base de la puissance
        const b = n.k === 'pow' ? n.b : n;
        if (b.k !== 'sym') throw err('Un indice va sur un symbole.');
        const s = { k: 'sym', name: b.name + '_' + t.v };
        checkSym(s.name);
        n = n.k === 'pow' ? { k: 'pow', b: s, e: n.e } : s;
        continue;
      }
      if (isOp('^')) {
        p++;
        let neg = false;
        if (isOp('-')) { p++; neg = true; }
        if (!startsAtom(peek())) throw err("Il manque l'exposant.");
        const e = post(true);
        n = { k: 'pow', b: n, e: neg ? { k: 'neg', a: e } : e };
        continue;
      }
      return n;
    }
  }
  function supNode(v) {
    if (/^-?\d+$/.test(v)) return v[0] === '-' ? { k: 'neg', a: { k: 'num', v: v.slice(1) } } : { k: 'num', v };
    try { return parse(v, ctx); } catch (e) { return null; }
  }
  function checkSym(name) { if (ctx.mode === 'expr' && !ctx.names.includes(name)) throw err('Symbole inconnu', { unknown: name }); }
  function atom() {
    const t = tk[p];
    if (!t) throw err('Expression incomplète.');
    if (t.t === 'num') { p++; return { k: 'num', v: t.v }; }
    if (t.t === 'word') { p++; return { k: 'word', v: t.v }; }
    if (t.t === 'sym') {
      p++;
      if (ctx.mode === 'expr' && !ctx.names.includes(t.name) && t.name !== 'π' && t.name !== 'pi' && !/_/.test(t.name)) throw err('Symbole inconnu', { unknown: t.name });
      return { k: 'sym', name: t.name };
    }
    if (t.t === 'sqrt') { p++; if (!startsAtom(peek())) throw err('Il manque ce qui est sous la racine.'); return { k: 'sqrt', a: post() }; }
    if (t.t === 'fn') {
      p++;
      if (t.name === 'sqrt') { if (!startsAtom(peek())) throw err('Il manque ce qui est sous la racine.'); return { k: 'sqrt', a: isOp('(') ? paren() : post() }; }
      if (!startsAtom(peek())) throw err('Il manque l\'argument de ' + t.name + '.');
      return { k: 'call', f: t.name, a: isOp('(') ? paren() : post() };
    }
    if (isOp('(')) return paren();
    throw err('« ' + (t.v || '?') + ' » inattendu.');
  }
  function paren() {
    p++;
    const a = expr();
    if (!isOp(')')) throw err('Parenthèse non fermée.');
    p++;
    return { k: 'par', a };
  }
  const tree = equation();
  if (p < tk.length) throw err(tk[p].t === 'op' && tk[p].v === ')' ? 'Parenthèse en trop.' : '« ' + (tk[p].v || tk[p].name || '?') + ' » inattendu.');
  return tree;
}

// ── Arbre → LaTeX (aperçu) ──
const strip = n => n.k === 'par' ? n.a : n;
function symTex(name) {
  let base = name, sub = '';
  const u = name.indexOf('_');
  if (u > 0) { base = name.slice(0, u); sub = name.slice(u + 1); }
  let dots = '';
  while (base.endsWith(DOT) || base.endsWith(DDOT)) { dots = (base.endsWith(DDOT) ? 'dd' : 'd') + dots; base = base.slice(0, -1); }
  let t = base === 'ħ' ? '\\hbar' : base === 'pi' ? '\\pi' : base === '∂' ? '\\partial' : base in GREEK ? '\\' + GREEK[base] : base.length > 1 ? '\\mathrm{' + base + '}' : base;
  if (dots === 'd') t = '\\dot{' + t + '}'; else if (dots === 'dd') t = '\\ddot{' + t + '}';
  return t + (sub ? '_{' + sub + '}' : '');
}
function tex(n, flat) {
  const L = flat ? '(' : '\\left(', R = flat ? ')' : '\\right)';
  switch (n.k) {
    case 'num': {
      if (flat) return n.v;
      const m = /^(.*?)[eE]([+-]?\d+)$/.exec(n.v), d = x => x.replace('.', '{,}');
      return m ? d(m[1]) + ' \\cdot 10^{' + m[2].replace('+', '') + '}' : d(n.v);
    }
    case 'sym': return symTex(n.name);
    case 'word': return '\\text{' + n.v + '}';
    case 'par': return n.a.k === 'div' && !flat ? tex(n.a, flat) : L + tex(n.a, flat) + R;
    case 'neg': return '-' + tex(n.a, flat);
    case 'eq': return tex(n.l, flat) + ' = ' + tex(n.r, flat);
    case 'add': return n.terms.map((t, i) => (i || t.sign === '-' ? (t.sign === '-' ? ' - ' : ' + ') : '') + tex(t.n, flat)).join('').trim();
    case 'mul': return n.items.map((x, i) => {
      if (!i) return tex(x, flat);
      const prev = n.items[i - 1], a = tex(prev, flat), b = tex(x, flat);
      return (n.ex[i - 1] || (/[\d}]$/.test(a) && /^\d/.test(b)) ? ' \\cdot ' : ' ') + b;
    }).join('');
    case 'div': return '\\frac{' + tex(strip(n.n), flat) + '}{' + tex(strip(n.d), flat) + '}';
    case 'pow': {
      const b = ['add', 'mul', 'div', 'neg', 'pow'].includes(n.b.k) ? L + tex(n.b, flat) + R : tex(n.b, flat);
      return b + '^{' + tex(strip(n.e), flat) + '}';
    }
    case 'sqrt': return '\\sqrt{' + tex(strip(n.a), flat) + '}';
    case 'call': { const a = strip(n.a), simple = a.k === 'sym' || a.k === 'num'; return (FUNCS.includes(n.f) ? '\\' + n.f : symTex(n.f)) + (simple ? '(' : L) + tex(a, flat) + (simple ? ')' : R); }
  }
  return '';
}

// ── Arbre → Unicode lisible (pour repasser de LaTeX à Unicode) ──
function uni(n) {
  const atomic = x => ['num', 'sym', 'par', 'call', 'word'].includes(x.k) || (x.k === 'pow' && atomic(x.b));
  const w = x => atomic(x) ? uni(x) : '(' + uni(strip(x)) + ')';
  switch (n.k) {
    case 'num': return n.v.replace('.', ',');
    case 'sym': { const u = n.name.indexOf('_'); return u > 0 ? n.name.slice(0, u) + (/^\d+$/.test(n.name.slice(u + 1)) ? [...n.name.slice(u + 1)].map(d => Object.keys(SUB)[+d]).join('') : '_' + n.name.slice(u + 1)) : n.name === 'pi' ? 'π' : n.name; }
    case 'word': return n.v;
    case 'par': return '(' + uni(n.a) + ')';
    case 'neg': return '-' + (n.a.k === 'add' ? '(' + uni(n.a) + ')' : uni(n.a));
    case 'eq': return uni(n.l) + ' = ' + uni(n.r);
    case 'add': return n.terms.map((t, i) => (i ? ' ' + t.sign + ' ' : (t.sign === '-' ? '-' : '')) + (t.sign === '-' && t.n.k === 'add' ? '(' + uni(t.n) + ')' : uni(t.n))).join('');
    case 'mul': return n.items.map((x, i) => {
      const s = ['add', 'neg', 'div'].includes(x.k) ? '(' + uni(strip(x)) + ')' : uni(x);
      if (!i) return s;
      const prev = uni(n.items[i - 1]);
      return (/\d$/.test(prev) && /^\d/.test(s) ? '·' : (/[A-Za-zα-ωΑ-Ω]$/.test(prev) && /^[A-Za-z]/.test(s) ? ' ' : '')) + s;
    }).join('');
    case 'div': {
      const nn = strip(n.n), num = ['add', 'neg', 'div'].includes(nn.k) || (nn.k === 'mul' && nn.ex.some(Boolean)) ? '(' + uni(nn) + ')' : uni(nn);
      const d = strip(n.d), den = ['add', 'neg', 'div'].includes(d.k) || (d.k === 'mul' && d.ex.some(Boolean)) ? '(' + uni(d) + ')' : uni(d);
      return num + '/' + den;
    }
    case 'pow': {
      const e = strip(n.e), es = e.k === 'num' ? e.v : e.k === 'neg' && e.a.k === 'num' ? '-' + e.a.v : null;
      const b = atomic(n.b) && n.b.k !== 'pow' ? uni(n.b) : '(' + uni(strip(n.b)) + ')';
      return es !== null && /^-?\d+$/.test(es) ? b + [...es].map(c => TOSUP[c]).join('') : b + '^' + w(e);
    }
    case 'sqrt': return '√' + (atomic(n.a) && n.a.k !== 'pow' ? uni(n.a) : '(' + uni(strip(n.a)) + ')');
    case 'call': return n.f + '(' + uni(strip(n.a)) + ')';
  }
  return '';
}

// ── LaTeX → texte (pour vérifier une réponse tapée en LaTeX) ──
const TEXCMD = { cdot: '·', times: '·', hbar: 'ħ', partial: '∂', infty: '∞' };
function latexToText(s) {
  let i = 0;
  function group() {
    while (s[i] === ' ') i++;
    if (s[i] === '{') {
      let d = 1, j = i + 1;
      while (j < s.length && d) { if (s[j] === '{') d++; else if (s[j] === '}') d--; j++; }
      if (d) throw err('Accolade non fermée.');
      const inner = s.slice(i + 1, j - 1); i = j;
      return latexToText(inner);
    }
    if (s[i] === '\\') return command();
    if (i >= s.length) throw err('Il manque un argument.');
    return s[i++];
  }
  const wrap = g => /^[A-Za-z0-9ħπα-ωΑ-Ω.,]$|^\d+(?:[.,]\d+)?$/.test(g) ? g : '(' + g + ')';
  function command() {
    const m = /^\\([A-Za-z]+|.)/.exec(s.slice(i));
    i += m[0].length;
    const c = m[1];
    if (c === 'frac' || c === 'dfrac' || c === 'tfrac') { const a = group(), b = group(); return wrap(a) + '/' + wrap(b); }
    if (c === 'sqrt') return '√(' + group() + ')';
    if (c === 'dot') return group() + DOT;
    if (c === 'ddot') return group() + DDOT;
    if (c === 'left' || c === 'right') { while (s[i] === ' ') i++; if (s[i] === '.') { i++; return ''; } return ''; }
    if (c === 'mathrm' || c === 'text' || c === 'mathit') return group();
    if (c === ',' || c === ';' || c === '!' || c === ' ' || c === 'quad') return ' ';
    if (c in TEXCMD) return TEXCMD[c];
    if (c in GREEK_BACK) return GREEK_BACK[c];
    if (FUNCS.includes(c)) return c + ' ';
    throw err('Commande LaTeX inconnue : \\' + c);
  }
  let out = '';
  while (i < s.length) {
    const ch = s[i];
    if (ch === '\\') { out += command(); continue; }
    if (ch === '{') { const g = group(); out += g === ',' ? ',' : '(' + g + ')'; continue; }
    if (ch === '}') throw err('Accolade en trop.');
    if (ch === '^') { i++; out += '^' + wrap(group()); continue; }
    if (ch === '_') { i++; out += '_(' + group() + ')'; continue; }
    out += ch; i++;
  }
  return out;
}

// ── Calcul ──
function evaluate(n, env) {
  switch (n.k) {
    case 'num': return parseFloat(n.v);
    case 'sym':
      if (n.name in env.v) return env.v[n.name];
      if (n.name === 'π' || n.name === 'pi') return Math.PI;
      if (n.name === 'e' && env.mode === 'num') return Math.E;
      throw err('Symbole inconnu', { unknown: n.name });
    case 'par': return evaluate(n.a, env);
    case 'neg': return -evaluate(n.a, env);
    case 'add': return n.terms.reduce((s, t) => s + (t.sign === '-' ? -1 : 1) * evaluate(t.n, env), 0);
    case 'mul': return n.items.reduce((s, x) => s * evaluate(x, env), 1);
    case 'div': return evaluate(n.n, env) / evaluate(n.d, env);
    case 'pow': return Math.pow(evaluate(n.b, env), evaluate(n.e, env));
    case 'sqrt': return Math.sqrt(evaluate(n.a, env));
    case 'call': {
      const f = MATHF[n.f] || (env.f && env.f[n.f]);
      if (!f) throw err('Fonction inconnue', { unknown: n.f });
      return f(evaluate(n.a, env));
    }
  }
  throw err('Ce n’est pas une expression qu’on peut calculer.');
}

export { DOT, GREEK, FUNCS, parse, tex, uni, symTex, latexToText, evaluate };
