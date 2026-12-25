/* Fylunor — equations in a document.
 *
 * An equation is stored as the line someone typed: `x = (-b +- sqrt(b^2-4ac))/(2a)`.
 * Everything else is worked out from that line: the picture on the page, the
 * one in the PDF, and the real, editable equation in Word. So the three cannot
 * disagree, and the words of an equation can be searched like any others.
 *
 *   tokens → parse → a tree      what was typed
 *   lay                          the tree as letters, lines and curves in place
 *   svg / pdf                    the same layout, drawn twice
 *   word / fromWord / say        to Word's own equations, and back to a line
 *
 * The line is close to how people already type maths. LaTeX is understood too,
 * because that is what gets copied from books and web pages.
 *
 * No font is needed. Letters come from the document's serif; brackets, roots,
 * sums and integrals are drawn here, since they have to grow.
 */
const DocMath = {
  GREEK: { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
    Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω' },
  /* Only after a backslash: `in` and `to` are ordinary letters when typed. */
  TEX: { times: '×', div: '÷', pm: '±', mp: '∓', cdot: '·', ast: '∗', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈', equiv: '≡', sim: '∼', cong: '≅', propto: '∝', to: '→', rightarrow: '→', leftarrow: '←', Rightarrow: '⇒', implies: '⇒', iff: '⇔', Leftrightarrow: '⇔', in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', supset: '⊃', cup: '∪', cap: '∩', emptyset: '∅', forall: '∀', exists: '∃', nabla: '∇', partial: '∂', infty: '∞', degree: '°', circ: '∘', perp: '⊥', parallel: '∥', angle: '∠', triangle: '△', therefore: '∴', because: '∵', ldots: '…', dots: '…', cdots: '⋯', vdots: '⋮', ddots: '⋱', prime: '′', land: '∧', lor: '∨', neg: '¬', oplus: '⊕', hbar: 'ℏ', ell: 'ℓ', mid: '∣', colon: ':', rightleftharpoons: '⇌' },
  PLAIN: { infinity: '∞', infty: '∞', degree: '°', therefore: '∴', because: '∵', partial: '∂', nabla: '∇' },
  BIG: { sum: '∑', prod: '∏', int: '∫', iint: '∬', oint: '∮' },
  FNS: new Set('sin cos tan cot sec csc cosec sinh cosh tanh arcsin arccos arctan log ln exp lim max min gcd lcm det mod'.split(' ')),
  UNDER: /^(lim|max|min)$/,
  ACC: { vec: 'vec', overrightarrow: 'vec', bar: 'bar', overline: 'bar', hat: 'hat', widehat: 'hat', dot: 'dot', ddot: 'ddot', tilde: 'tilde' },
  MATS: { matrix: '[]', bmatrix: '[]', pmatrix: '()', vmatrix: '||', cases: '{', grid: '' },
  PAIRS: { abs: '||', norm: '‖‖', floor: '⌊⌋', ceil: '⌈⌉' },
  CMDS: new Set('sqrt cbrt root frac dfrac tfrac binom choose below above underset overset'.split(' ')),
  REL: '=≠≤≥<>≈≡∼∝→←↔⇒⇔∈∉⊂⊆⊃⊇∣⊥∥≅≔∴∵⇌', OPS: '+−±∓×÷·∗∩∪∧∨∘⊕⊗',
  MULTI: [['<=>', '⇔'], ['...', '…'], ['<=', '≤'], ['>=', '≥'], ['!=', '≠'], ['=>', '⇒'], ['->', '→'], ['+-', '±'], ['-+', '∓'], ['~=', '≈'], ['~~', '≈'], [':=', '≔'], ['//', '∕'], ['*', '×'], ['-', '−'], ['~', '∼'], ['\'', '′']],
  UPS: { '⁰': 0, '¹': 1, '²': 2, '³': 3, '⁴': 4, '⁵': 5, '⁶': 6, '⁷': 7, '⁸': 8, '⁹': 9, 'ⁿ': 'n', '⁺': '+', '⁻': '−' }, DOWNS: '₀₁₂₃₄₅₆₇₈₉',
  MAX: 600,                    // letters in one equation

  /** A name this knows, so a word made of the same letters has to be spaced out. */
  known(w) { return w in this.GREEK || w in this.PLAIN || w in this.BIG || w in this.ACC || w in this.MATS || w in this.PAIRS || this.FNS.has(w) || this.CMDS.has(w); },
  cls(ch) { return this.REL.includes(ch) ? 'rel' : this.OPS.includes(ch) ? 'op' : /[,;:]/.test(ch) ? 'punct' : 'ord'; },
  sym(v, more) { return { t: 'sym', v, c: this.cls(v), it: /^[a-zα-ωA-Z]$/.test(v), ...more }; },

  /* ================= reading the line ================= */
  tokens(src) {
    const s = String(src || '').normalize('NFC').replace(/\$+/g, ' ').slice(0, this.MAX * 4), out = [];
    let i = 0, sp = false;
    const add = (k, v) => { out.push({ k, v, sp }); sp = false; };
    const eat = re => { re.lastIndex = i; const m = re.exec(s); if (m) i = re.lastIndex; return m; };
    const word = (w, tex) => {
      if (w in this.GREEK) return add('let', this.GREEK[w]);
      if (tex && w in this.TEX) return add('op', this.TEX[w]);
      if (w in this.PLAIN) return add('op', this.PLAIN[w]);
      if (w in this.BIG) return add('big', this.BIG[w]);
      if (this.FNS.has(w)) return add('fn', w);
      if (this.known(w) || (tex && /^(begin|end)$/.test(w))) return add('cmd', w);
      if (tex) return;                                      // a command that only changes the look
      const f = /^(sin|cos|tan|cot|sec|log|ln)([a-zA-Z]{1,2})$/.exec(w);
      if (f) { add('fn', f[1]); for (const c of f[2]) add('let', c); return; }
      for (const c of w) add('let', c);
    };
    while (i < s.length) {
      if (eat(/\s+/y)) { sp = true; continue; }
      let m;
      if ((m = eat(/"([^"]*)"?/y))) { if (m[1]) add('text', m[1]); continue; }
      if ((m = eat(/\\(?:text|mathrm|textrm|operatorname|mbox)\s*\{([^}]*)\}/y))) { if (this.FNS.has(m[1])) add('fn', m[1]); else if (m[1]) add('text', m[1]); continue; }
      if ((m = eat(/\\(left|right)\s*(\\[{}|]|\\[lr](?:floor|ceil|brace|vert|angle)|[^\s\\])/y))) {
        const d = { '.': '', '\\{': '{', '\\}': '}', '\\|': '‖', '\\lfloor': '⌊', '\\rfloor': '⌋', '\\lceil': '⌈', '\\rceil': '⌉', '\\lbrace': '{', '\\rbrace': '}', '\\lvert': '|', '\\rvert': '|' }[m[2]] ?? m[2];
        add(m[1] === 'left' ? 'open' : 'close', d); continue;
      }
      if ((m = eat(/\\\\/y))) { add('nl'); continue; }
      if ((m = eat(/\\([{}])/y))) { add(m[1] === '{' ? 'open' : 'close', m[1]); continue; }
      if ((m = eat(/\\([,;:! ]|q?quad\b)/y))) { sp = true; continue; }
      if ((m = eat(/\\([a-zA-Z]+)/y))) { word(m[1], true); continue; }
      if ((m = eat(/\d+(?:\.\d+)?|\.\d+/y))) { add('num', m[0]); continue; }
      if ((m = eat(/[a-zA-Z]+/y))) { word(m[0]); continue; }
      if ((m = eat(/[⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ⁺⁻]+/y))) {
        const t = [...m[0]].map(c => String(this.UPS[c])).join('');
        add('^'); add('{'); for (const p of t.match(/\d+|./g)) add(/\d/.test(p) ? 'num' : p === 'n' ? 'let' : 'op', p); add('}'); continue;
      }
      if ((m = eat(/[₀₁₂₃₄₅₆₇₈₉]+/y))) { add('_'); add('num', [...m[0]].map(c => this.DOWNS.indexOf(c)).join('')); continue; }
      const two = this.MULTI.find(([a]) => s.startsWith(a, i));
      if (two) { i += two[0].length; add('op', two[1]); continue; }
      const c = String.fromCodePoint(s.codePointAt(i));
      if (/[()\[\]⌊⌋⌈⌉]/.test(c)) { i++; add(/[(\[⌊⌈]/.test(c) ? 'open' : 'close', c); continue; }
      if (/[\^_/{}|,;&〖〗]/.test(c)) { i++; add(c, c); continue; }
      if (/[∑∏∫∬∮]/.test(c)) { i++; add('big', c); continue; }
      if (c === '√' || c === '∛') { i++; add('cmd', c === '√' ? 'sqrt' : 'cbrt'); continue; }
      if (c === '□') { i++; add('box'); continue; }
      if (/[α-ωΑ-Ωϕ]/.test(c)) { i++; add('let', c === 'ϕ' ? 'φ' : c); continue; }
      if ((m = eat(/[\p{L}\p{M}\u200c\u200d]+/uy))) { add('text', m[0]); continue; }      // Hindi, Telugu and the rest stay whole
      i += c.length;
      if (c !== '\\') add('op', c);
    }
    return out;
  },

  parse(src) {
    const T = this.tokens(src);
    let i = 0;
    const is = (t, k, v) => Boolean(t) && t.k === k && (v === undefined || t.v === v);
    const CLOSE = t => /^(close|\}|〗)$/.test(t.k);
    const run = x => x.t === 'sym' ? x.c === 'ord' : x.t === 'scr' ? x.b.length !== 1 || run(x.b[0]) : !/^(fn|big)$/.test(x.t);
    const bare = k => k.length === 1 && k[0].t === 'fence' && k[0].l === '(' && k[0].r === ')' ? k[0].k : k;

    const row = stop => {
      const out = [];
      while (i < T.length && !stop(T[i])) {
        const t = T[i], last = out[out.length - 1];
        if (t.k === '/') {
          i++;
          let j = out.length;
          while (j > 0 && run(out[j - 1])) { j--; if (out[j].sp) break; }
          const n = out.splice(j);
          out.push({ t: 'frac', n: bare(n), d: bare(under()), sp: n[0]?.sp });
          continue;
        }
        if (t.k === '|') {
          const opens = !last || (last.t === 'sym' && last.c !== 'ord') || /^(fn|big)$/.test(last.t) || (t.sp && T[i + 1] && !T[i + 1].sp && !run(last));
          const at = i++;
          if (opens) {
            const k = row(x => x.k === '|' || CLOSE(x) || stop(x));
            if (is(T[i], '|') && k.length) { i++; out.push(scripts({ t: 'fence', l: '|', r: '|', k, sp: t.sp })); continue; }
            i = at + 1;
          }
          out.push(this.sym('|', { c: 'rel', sp: t.sp })); continue;
        }
        if (t.k === '^' || t.k === '_') { out.push(scripts({ t: 'row', k: [] })); continue; }
        const x = scripts(one());
        if (x.t === 'row') { x.k.forEach((y, n) => { if (!n) y.sp = x.sp; out.push(y); }); } else out.push(x);
      }
      return out;
    };

    const scripts = x => {
      while (T[i] && (T[i].k === '^' || T[i].k === '_')) {
        const k = T[i++].k === '^' ? 'sup' : 'sub', v = arg();
        if (x.t !== 'scr' || x[k]) x = { t: 'scr', b: x.t === 'row' ? x.k : [x], sub: null, sup: null, sp: x.sp };
        x[k] = v;
      }
      return x;
    };

    /* What a power, a root or a bottom takes: a group, or the one thing next to it. */
    const arg = () => {
      const t = T[i];
      if (!t || CLOSE(t)) return [];
      if (t.k === '{' || t.k === '〖') return group();
      if (t.k === 'op' && /[+−±∓]/.test(t.v)) { i++; return [this.sym(t.v), ...(T[i] ? arg() : [])]; }
      const x = one();
      return x.t === 'row' ? x.k : bare([x]);
    };
    const group = () => { const end = T[i++].k === '{' ? '}' : '〗', k = row(t => t.k === end); i++; return k; };

    /** Under a line: one thing, but `dx` belongs together. */
    const under = () => {
      const t = T[i];
      if (!t) return [];
      if (t.k === '{' || t.k === '〖') return group();
      if (t.k === 'op' && /[+−±]/.test(t.v)) { i++; return [this.sym(t.v), ...under()]; }
      const a = scripts(one()), n = T[i], d = a.t === 'sym' && /^[d∂]$/.test(a.v);
      return d && n && !n.sp && n.k === 'let' ? [a, scripts(one())] : a.t === 'row' ? a.k : [a];
    };

    /** name(a, b; c, d) as rows of cells, or the same between braces. */
    const cells = () => {
      const end = T[i].k === '{' ? '}' : 'close', rows = [[]]; i++;
      for (;;) {
        rows[rows.length - 1].push(row(t => /^[,;]$/.test(t.k) || t.k === end));
        const t = T[i++];
        if (is(t, ';')) rows.push([]); else if (!is(t, ',')) return rows;
      }
    };
    const pair = () => {                                    // frac(a, b) or \frac{a}{b}
      if (is(T[i], 'open', '(')) { const c = cells().flat(); return [c[0] || [], c[1] || []]; }
      return [arg(), arg()];
    };
    const mat = (rows, how) => {
      const wide = Math.max(1, ...rows.map(r => r.length)), left = how === '{';
      const m = { t: 'mat', left, rows: rows.map(r => Array.from({ length: wide }, (_, c) => r[c] || [])) };
      return how ? { t: 'fence', l: how[0], r: how[1] || '', k: [m] } : m;
    };

    const one = () => {
      const t = T[i++], sp = t.sp, give = x => { x.sp = sp; return x; };
      switch (t.k) {
        case 'num': return give({ t: 'num', v: t.v });
        case 'let': return give(this.sym(t.v));
        case 'text': return give({ t: 'text', v: t.v });
        case 'fn': {
          if (t.v === 'det' && is(T[i], 'open', '(')) {
            const at = i, rows = cells();
            if (rows.length > 1) return give(mat(rows, '||'));
            i = at;
          }
          return give({ t: 'fn', v: t.v });
        }
        case 'big': return give({ t: 'big', v: t.v });
        case 'box': return give({ t: 'box' });
        case '〖': i--; return give({ t: 'row', k: group() });
        case 'open': case '{': {
          const l = t.k === '{' ? '{' : t.v, k = row(CLOSE), c = T[i];
          if (!c) return give({ t: 'row', k: [this.sym(l || ' ', { c: 'ord' }), ...k] });
          i++;
          return give({ t: 'fence', l, r: c.k === '}' ? '}' : c.v ?? '', k });
        }
        case ',': case ';': {
          const a = T[i - 2], b = T[i];                      // 1,20,000 is one number
          return give(this.sym(t.v, { tight: is(a, 'num') && is(b, 'num') && !b.sp && !sp }));
        }
        case 'cmd': {
          const w = t.v, next = T[i];
          if (w === 'begin' || w === 'end') {
            const name = []; if (is(next, '{')) { i++; while (T[i] && T[i].k !== '}') name.push(T[i++].v); i++; }
            const env = name.join('').replace('*', '');
            if (w === 'end') return give({ t: 'row', k: [] });
            const rows = [[]], end = t => is(t, 'cmd', 'end');
            for (;;) {
              rows[rows.length - 1].push(row(x => x.k === '&' || x.k === 'nl' || end(x)));
              const x = T[i++];
              if (is(x, 'nl')) { if (T[i] && !end(T[i])) rows.push([]); } else if (!is(x, '&')) { i--; break; }
            }
            if (T[i]) one();                                // \end{…}
            return give(mat(rows, this.MATS[env] ?? ''));
          }
          if (w === 'sqrt') {
            let deg = null;
            if (is(next, 'open', '[')) { i++; deg = row(x => is(x, 'close', ']')); i++; }
            return give({ t: 'root', deg, k: arg() });
          }
          if (w === 'cbrt') return give({ t: 'root', deg: [{ t: 'num', v: '3' }], k: arg() });
          if (w === 'root') { const [a, b] = pair(); return give({ t: 'root', deg: a, k: b }); }
          if (/frac$/.test(w)) { const [n, d] = pair(); return give({ t: 'frac', n, d }); }
          if (w === 'binom' || w === 'choose') { const [n, d] = pair(); return give({ t: 'fence', l: '(', r: ')', k: [{ t: 'frac', n, d, no: true }] }); }
          if (/^(below|above)$/.test(w)) { const [b, x] = pair(); return give({ t: 'stack', b, x, up: w === 'above' }); }
          if (/set$/.test(w)) { const [x, b] = pair(); return give({ t: 'stack', b, x, up: w === 'overset' }); }
          if (w in this.ACC) return give({ t: 'acc', v: this.ACC[w], k: arg() });
          if (w in this.PAIRS) return give({ t: 'fence', l: this.PAIRS[w][0], r: this.PAIRS[w][1], k: arg() });
          if (w in this.MATS) return give(next && (next.k === '{' || is(next, 'open')) ? mat(cells(), this.MATS[w]) : { t: 'text', v: w });
          return give({ t: 'text', v: w });
        }
        default: return give(this.sym(t.v || ' ', t.k === 'op' ? {} : { c: 'ord' }));
      }
    };

    const out = [];
    while (i < T.length) { out.push(...row(() => false)); if (i < T.length) i++; }
    // A close with nothing to close is still something that was typed.
    return out;
  },

  /** What is wrong with a line, in words, or nothing. */
  wrong(src) {
    if (!String(src || '').trim()) return 'Type an equation, or tap one below';
    if ([...src].length > this.MAX) return 'That is too long for one equation';
    if (/□/.test(src)) return 'Fill in the empty boxes first';
    let hole = false;
    const see = k => { for (const x of k || []) { if (x.t === 'frac' && (!x.n.length || !x.d.length)) hole = true; if (x.t === 'scr' && ((x.sup && !x.sup.length) || (x.sub && !x.sub.length))) hole = true; if (x.t === 'root' && !x.k.length) hole = true;
      for (const y of ['k', 'n', 'd', 'b', 'x', 'sup', 'sub', 'deg']) if (Array.isArray(x[y])) see(x[y]); x.rows?.flat().forEach(see); } };
    const tree = this.parse(src); see(tree);
    if (!tree.length) return 'Type an equation, or tap one below';
    const n = c => src.replace(/"[^"]*"/g, '').split(c).length;
    if (n('(') > n(')')) return 'A bracket is still open';
    return hole ? 'Something is missing in that equation' : '';
  },

  /* ================= laying it out =================
     A box is { w, u, d, ops }: wide, up from the writing line, down from it.
     An op is a word { s, t, i } or a curve { path, lw }, each at x, y with y
     going down, as in a picture. */
  AXIS: .25,

  lay(tree, size, big, measure) {
    const m = measure, AX = this.AXIS;
    const box = (w = 0, u = 0, d = 0, ops = []) => ({ w, u, d, ops });
    const put = (to, b, x, y = 0) => { for (const o of b.ops) to.ops.push({ ...o, x: o.x + x, y: o.y + y }); to.u = Math.max(to.u, b.u - y); to.d = Math.max(to.d, b.d + y); to.w = Math.max(to.w, x + b.w); return to; };
    const line = (to, path, x, y, lw) => to.ops.push({ path, lw, x, y });
    const f = n => Math.round(n * 1000) / 1000;

    const word = (t, s, i) => {
      const tall = /[A-Zb-dfhijklt0-9βδζθλξφψΑ-Ω()\[\]{}|/!?%∂∇∫ℏℓ\u0900-\u0D7F]/.test(t), deep = /[gjpqyβγζημξρφχψ()\[\]{}|,;ςQ\u0900-\u0D7F]/.test(t);
      const signs = /[\u0900-\u0D7F]/.test(t);           // Hindi and Telugu reach further, both ways
      return box(m(t, i) * s, (signs ? 1 : tall ? .72 : /^[a-zα-ω]+$/.test(t) ? .5 : .6) * s, (signs ? .4 : deep ? .22 : .02) * s, [{ s: t, t: s, i, x: 0, y: 0 }]);
    };

    /* Brackets that have to be taller than letters are drawn. */
    const fence = (c, H, s) => {
      if (!c) return box();
      const lw = .055 * s, b = box();
      const go = (w, path, l) => { b.w = w; b.ops.push({ path, lw: l, x: 0, y: 0 }); };
      if (c === '(' || c === ')') {
        const w = Math.min(.42, .24 + .035 * H / s) * s, X = c === '(' ? x => f(x) : x => f(w - x);
        go(w, `M${X(w)},0 C${X(.02 * s)},${f(H * .24)} ${X(.02 * s)},${f(H * .76)} ${X(w)},${f(H)} C${X(.13 * s)},${f(H * .75)} ${X(.13 * s)},${f(H * .25)} ${X(w)},0 Z`, 0);
      } else if (c === '{' || c === '}') {
        const w = .42 * s, q = Math.min(H / 4, .32 * s), X = c === '{' ? x => f(x) : x => f(w - x), mid = w / 2;
        go(w, `M${X(w)},0 Q${X(mid)},0 ${X(mid)},${f(q)} L${X(mid)},${f(H / 2 - q)} Q${X(mid)},${f(H / 2)} ${X(.04 * s)},${f(H / 2)} Q${X(mid)},${f(H / 2)} ${X(mid)},${f(H / 2 + q)} L${X(mid)},${f(H - q)} Q${X(mid)},${f(H)} ${X(w)},${f(H)}`, lw);
      } else if (c === '|') go(.18 * s, `M${f(.09 * s)},0 L${f(.09 * s)},${f(H)}`, lw);
      else if (c === '‖') go(.3 * s, `M${f(.08 * s)},0 L${f(.08 * s)},${f(H)} M${f(.22 * s)},0 L${f(.22 * s)},${f(H)}`, lw);
      else {
        const w = .28 * s, L = /[\[⌊⌈]/.test(c), X = L ? x => f(x) : x => f(w - x), a = .09 * s, h = lw / 2;
        go(w, `${/[\[\]⌈⌉]/.test(c) ? `M${X(w)},${f(h)} L${X(a)},${f(h)}` : `M${X(a)},0`} L${X(a)},${f(H - h)}${/[\[\]⌊⌋]/.test(c) ? ` L${X(w)},${f(H - h)}` : ''}`, lw);
      }
      return b;
    };

    const SUM = [[0, 0], [.74, 0], [.77, .2], [.73, .2], [.66, .09], [.55, .065], [.19, .065], [.5, .47], [.14, .905], [.58, .905], [.7, .88], [.77, .76], [.81, .76], [.76, 1], [0, 1], [0, .95], [.36, .52], [0, .05]];
    const PROD = [[0, 0], [.9, 0], [.9, .045], [.8, .08], [.8, .92], [.9, .955], [.9, 1], [.56, 1], [.56, .955], [.66, .92], [.66, .07], [.24, .07], [.24, .92], [.34, .955], [.34, 1], [0, 1], [0, .955], [.1, .92], [.1, .08], [0, .045]];
    const large = (v, s, big) => {
      const curl = /[∫∬∮]/.test(v), H = (curl ? big ? 2.15 : 1.45 : big ? 1.4 : 1) * s, b = box(0, H / 2 + AX * s, H / 2 - AX * s), top = -(H / 2 + AX * s);
      const pts = v === '∏' ? PROD : SUM;
      if (!curl) { b.w = (v === '∏' ? .9 : .81) * H; line(b, `M${pts.map(([x, y]) => `${f(x * H)},${f(y * H)}`).join(' L')} Z`, 0, top, 0); return b; }
      const w = .3 * H, X = x => f(x * w), Y = y => f(y * H);
      const one = `M${X(.98)},${Y(.05)} C${X(.86)},${Y(-.035)} ${X(.58)},${Y(-.02)} ${X(.5)},${Y(.25)} L${X(.36)},${Y(.76)} C${X(.3)},${Y(.95)} ${X(.2)},${Y(.99)} ${X(.08)},${Y(.945)} L${X(.02)},${Y(.965)} C${X(.2)},${Y(1.04)} ${X(.5)},${Y(1.01)} ${X(.58)},${Y(.75)} L${X(.72)},${Y(.24)} C${X(.77)},${Y(.05)} ${X(.84)},${Y(.015)} ${X(.92)},${Y(.07)} Z`;
      const n = v === '∬' ? 2 : 1;
      for (let k = 0; k < n; k++) line(b, one, k * w * .72, top, 0);
      b.w = w * (n === 2 ? 1.72 : 1);
      if (v === '∮') { const r = .15 * H, cx = w * .54, cy = -AX * s; line(b, `M${f(-r)},0 C${f(-r)},${f(-r * 1.33)} ${f(r)},${f(-r * 1.33)} ${f(r)},0 C${f(r)},${f(r * 1.33)} ${f(-r)},${f(r * 1.33)} ${f(-r)},0`, cx, cy, .045 * s); b.w = Math.max(b.w, cx + r); }
      return b;
    };

    const over = (b, x, up, s, gap = .12) => {              // one thing centred over or under another
      const w = Math.max(b.w, x.w), out = box();
      put(out, b, (w - b.w) / 2);
      put(out, x, (w - x.w) / 2, up ? -(b.u + gap * s + x.d) : b.d + gap * s + x.u);
      out.w = w; return out;
    };

    const slanted = k => { const x = k[k.length - 1]; return k.length === 1 && x.t === 'sym' && x.it; };
    const kind = x => x.t === 'sym' ? x.c : x.t === 'scr' && x.b.length === 1 ? kind(x.b[0]) : /^(fn|big)$/.test(x.t) ? x.t : 'ord';
    const small = s => s * (s > size * .8 ? .72 : s > size * .6 ? .82 : 1);

    const item = (x, s, big) => {
      switch (x.t) {
        case 'sym': return word(x.v, s, x.it);
        case 'num': case 'fn': case 'text': return word(x.v, s, false);
        case 'row': return row(x.k, s, big);
        case 'big': return large(x.v, s, big);
        case 'box': { const b = box(.62 * s, .62 * s, .1 * s), w = .54 * s; b.hole = true; line(b, `M0,0 L${f(w)},0 L${f(w)},${f(w * 1.2)} L0,${f(w * 1.2)} Z`, .04 * s, -.58 * s, .035 * s); b.ops[0].hole = true; return b; }
        case 'frac': {
          const t = big ? s : small(s), n = row(x.n, t), d = row(x.d, t), gap = (big ? .16 : .1) * s, w = Math.max(n.w, d.w, .3 * s) + .1 * s, b = box();
          if (x.no) { put(b, n, .05 * s + (w - n.w) / 2, -(AX * s + gap + n.d)); put(b, d, .05 * s + (w - d.w) / 2, -AX * s + gap + d.u); b.w = w + .1 * s; return b; }
          put(b, n, .06 * s + (w - n.w) / 2, -(AX * s + gap + n.d));
          put(b, d, .06 * s + (w - d.w) / 2, -AX * s + gap + d.u);
          line(b, `M0,0 L${f(w)},0`, .06 * s, -AX * s, .05 * s);
          b.w = w + .12 * s; return b;
        }
        case 'root': {
          const k = row(x.k, s, big), lw = .05 * s, gap = .12 * s, b = box(), up = Math.max(k.u, .55 * s) + gap, dn = Math.max(k.d, .04 * s) + .02 * s, H = up + dn;
          const g = x.deg?.length ? row(x.deg, Math.max(size * .5, s * .55)) : null, tick = .52 * s, x0 = g ? Math.max(0, g.w - .2 * s) : 0;
          if (g) put(b, g, 0, -(up - H * .46) - g.d - .06 * s);
          line(b, `M0,${f(H - .34 * s)} L${f(.13 * s)},${f(H - .42 * s)}`, x0, -up, lw * .9);
          line(b, `M${f(.12 * s)},${f(H - .42 * s)} L${f(.29 * s)},${f(H)}`, x0, -up, lw * 1.9);
          line(b, `M${f(.29 * s)},${f(H)} L${f(tick)},${f(lw / 2)} L${f(tick + k.w + .08 * s)},${f(lw / 2)}`, x0, -up, lw);
          put(b, k, x0 + tick + .03 * s);
          b.u = Math.max(b.u, up + .02 * s); b.d = Math.max(b.d, dn); b.w = x0 + tick + k.w + .1 * s; return b;
        }
        case 'fence': {
          const k = row(x.k, s, big && x.k[0]?.t !== 'mat'), half = Math.max(k.u - AX * s, k.d + AX * s), b = box();
          const tall = half > .62 * s || /[⌊⌋⌈⌉‖]/.test(x.l + x.r), H = Math.max(half * 2.06, 1.05 * s);
          const side = c => { if (!c) return box(); if (!tall) return word(c, s, false); const g = fence(c, H, s), y = -(H / 2 + AX * s); for (const o of g.ops) o.y = y; g.u = H / 2 + AX * s; g.d = H / 2 - AX * s; return g; };
          const l = side(x.l), r = side(x.r), pad = tall ? .05 * s : 0;
          put(b, l, 0); put(b, k, l.w + pad); put(b, r, l.w + k.w + pad * 2 + (slanted(x.k) && !tall ? .05 * s : 0));
          return b;
        }
        case 'acc': {
          const k = row(x.k, s, false), b = put(box(), k, 0), y = -(k.u + .1 * s), lean = slanted(x.k) ? .06 * s : 0, w = k.w, lw = .05 * s;
          if (x.v === 'bar') line(b, `M0,0 L${f(Math.max(w - lean, .2 * s))},0`, lean, y, lw);
          if (x.v === 'vec') { const W = Math.max(w, .42 * s), h = .1 * s; line(b, `M0,0 L${f(W)},0 M${f(W - h)},${f(-h * .75)} L${f(W)},0 L${f(W - h)},${f(h * .75)}`, (w - W) / 2 + lean, y - .03 * s, lw * .9); b.u += .06 * s; }
          if (x.v === 'hat' || x.v === 'tilde') { const W = Math.min(Math.max(w * .8, .3 * s), 1.2 * s), h = .15 * s; line(b, x.v === 'hat' ? `M0,0 L${f(W / 2)},${f(-h)} L${f(W)},0` : `M0,0 C${f(W * .3)},${f(-h * 1.2)} ${f(W * .7)},${f(h * .8)} ${f(W)},${f(-h * .5)}`, (w - W) / 2 + lean, y + .04 * s, lw); b.u += .1 * s; }
          if (/dot$/.test(x.v)) { const r = .055 * s, dot = `M${f(-r)},0 C${f(-r)},${f(-r * 1.33)} ${f(r)},${f(-r * 1.33)} ${f(r)},0 C${f(r)},${f(r * 1.33)} ${f(-r)},${f(r * 1.33)} ${f(-r)},0 Z`; for (const dx of x.v === 'dot' ? [0] : [-.12, .12]) line(b, dot, w / 2 + lean + dx * s, y, 0); }
          b.u += .14 * s; return b;
        }
        case 'stack': return over(row(x.b, s, big), row(x.x, small(s)), x.up, s, .08);
        case 'mat': {
          const C = x.rows.map(r => r.map(c => row(c, s, false))), n = C[0].length, b = box();
          const W = Array.from({ length: n }, (_, c) => Math.max(...C.map(r => r[c].w))), U = C.map(r => Math.max(.62 * s, ...r.map(c => c.u))), D = C.map(r => Math.max(.2 * s, ...r.map(c => c.d)));
          const gx = (x.left ? .9 : .75) * s, gy = .3 * s, H = U.reduce((a, v, r) => a + v + D[r], 0) + gy * (C.length - 1);
          let y = -(H / 2 + AX * s);
          C.forEach((r, ri) => { y += U[ri]; let cx = .06 * s; r.forEach((c, ci) => { put(b, c, cx + (x.left ? 0 : (W[ci] - c.w) / 2), y); cx += W[ci] + gx; }); y += D[ri] + gy; });
          b.u = H / 2 + AX * s; b.d = H / 2 - AX * s; b.w = W.reduce((a, v) => a + v, 0) + gx * (n - 1) + .12 * s; return b;
        }
        case 'scr': {
          const only = x.b.length === 1 ? x.b[0] : null, t = small(s);
          if (only && ((only.t === 'big' && big && !/[∫∬∮]/.test(only.v)) || (only.t === 'fn' && this.UNDER.test(only.v)))) {
            let b = item(only, s, big);
            if (x.sub) b = over(b, row(x.sub, t), false, s);
            if (x.sup) b = over(b, row(x.sup, t), true, s);
            return b;
          }
          const k = row(x.b, s, big), b = put(box(), k, 0), int = only?.t === 'big', up = x.sup && row(x.sup, t), dn = x.sub && row(x.sub, t);
          const tall = k.u > .8 * s || k.d > .3 * s;
          let ys = -Math.max(.36 * s, tall ? k.u - .42 * t : 0), yd = Math.max(.17 * s, tall ? k.d + .12 * t : 0);
          if (up) ys = Math.min(ys, -(up.d + .24 * s));
          if (dn) yd = Math.max(yd, dn.u - .42 * s);
          if (up && dn) { const gap = -ys - up.d + yd - dn.u; if (gap < .08 * s) yd += .08 * s - gap; }
          const lean = slanted(x.b) ? /[fdVTFJPUWYNMHK]/.test(only.v) ? .1 : .04 : .02;
          if (up) put(b, up, k.w + (int ? .06 : lean) * s, ys);
          if (dn) put(b, dn, k.w + (int ? -.12 * (big ? 1.5 : 1) : slanted(x.b) && /[fVTFPYWU]/.test(only.v) ? -.08 : .02) * s, yd);
          b.w += .03 * s; return b;
        }
      }
      return box();
    };

    const row = (k, s, big = false) => {
      const out = box(0, 0, 0), tight = s < size * .8;
      let prev = '', last = null;
      for (const x of k) {
        let c = kind(x), gap = 0;
        if (c === 'op' && (!prev || /^(op|rel|punct|fn|big)$/.test(prev))) c = 'ord';      // a sign, not a sum
        if (prev) {
          if (c === 'rel' || prev === 'rel') gap = tight ? .1 : .27;
          else if (c === 'op' || prev === 'op') gap = tight ? .06 : .21;
          else if (prev === 'punct') gap = last.tight ? 0 : .18;
          else if (c === 'big') gap = .16;
          else if (prev === 'big') gap = .13;
          else if (prev === 'fn') gap = x.t === 'fence' && x.k[0]?.t !== 'mat' ? .02 : .16;
          else if (c === 'fn') gap = .16;
          else if (x.t === 'text' || last.t === 'text') gap = x.sp ? .26 : .04;
          else if (last.t === 'sym' && last.it && !(x.t === 'sym' && x.it)) gap = .03;
        }
        put(out, item(x, s, big), out.w + gap * s);
        prev = c; last = x;
      }
      if (slanted(k.slice(-1)) && k.length) out.w += .04 * s;
      return out;
    };

    return row(tree, size, big);
  },

  /* ================= on the page ================= */
  FACE: null,
  wide(t, i) {
    this.seen ||= new Map();
    const key = (i ? 'i' : 'r') + t;
    let w = this.seen.get(key);
    if (w === undefined) {
      this.pen ||= document.createElement('canvas').getContext('2d');
      this.pen.font = `${i ? 'italic ' : ''}100px ${DocHtml.FONTS.serif.css}`;
      this.seen.set(key, w = this.pen.measureText(t).width / 100);
    }
    return w;
  },

  svg(src, big = false, label = true) {
    const S = 100, b = this.lay(this.parse(src), S, big, (t, i) => this.wide(t, i)), n = v => Math.round(v * 10) / 10;
    const u = b.u + 6, d = b.d + 6, W = Math.max(b.w, 10) + 6, face = DocHtml.FONTS.serif.css.replace(/"/g, "'");
    const ops = b.ops.map(o => o.path
      ? `<path transform="translate(${n(o.x)} ${n(o.y)})" d="${o.path}" ${o.lw ? `fill="none" stroke="currentColor" stroke-width="${n(o.lw)}"` : 'fill="currentColor"'}${o.hole ? ' class="hole"' : ''}/>`
      : `<text x="${n(o.x)}" y="${n(o.y)}" font-size="${n(o.t)}"${o.i ? ' font-style="italic"' : ''}>${esc(o.s)}</text>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-3 ${n(-u)} ${n(W)} ${n(u + d)}" style="width:${n(W) / S}em;height:${n(u + d) / S}em;vertical-align:${-n(d) / S}em" font-family="${face}" font-weight="400" font-style="normal" fill="currentColor" ${label ? `role="img" aria-label="${esc(src)}"` : 'aria-hidden="true"'}>${ops}</svg>`;
  },

  /** By itself in its paragraph, where it is set larger, as in a book and in Word. */
  alone(el) {
    const box = el.closest('p,h1,h2,h3,blockquote,li,td,th');
    if (!box || box.querySelectorAll('.eq').length !== 1 || box.querySelector('img,.shp,.fn,.xr,.tb')) return false;
    const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) if (/\S/.test(n.nodeValue) && !el.contains(n) && !n.parentElement.closest('ul ul,ol ol,ul ol,ol ul,.td')) return false;
    return true;
  },

  draw(el) {
    const src = el.getAttribute('data-m') || '', big = this.alone(el), key = `${big}|${src}`;
    if (el.eqKey === key && el.firstElementChild) return;
    el.innerHTML = this.svg(src, big); el.eqKey = key;
  },

  /** What a stored or pasted one keeps: its line, and nothing else. */
  from(n, doc) {
    const src = (n.getAttribute('data-m') || '').replace(/\s+/g, ' ').trim().slice(0, this.MAX * 2);
    if (!src) return null;
    const el = doc.createElement('span'); el.className = 'eq'; el.setAttribute('data-m', src);
    return el;
  },
  make(src, doc = document) { const el = doc.createElement('span'); el.className = 'eq'; el.setAttribute('data-m', src.replace(/\s+/g, ' ').trim()); return el; },

  /* ================= in the PDF ================= */
  /** Laid out for a line of text; made smaller only when the page is too narrow. */
  fit(job, r, src, big, width) {
    const face = { ...r, font: 'serif', b: false, i: false, rise: 0 }, style = i => ({ ...face, i, size: 100 });
    const m = (t, i) => { const q = style(i); return DocPdf.parts(t, DocPdf.font(job, q)).reduce((a, p) => a + DocPdf.width(job, q, p), 0) / 100; };
    const tree = this.parse(src);
    let b = this.lay(tree, r.size, big, m);
    if (b.w > width) b = this.lay(tree, r.size * width / b.w * .995, big, m);
    // Letters the PDF's fonts do not have are drawn ones, and those are asked for now.
    b.ops = b.ops.flatMap(o => {
      if (o.path) return [o];
      const q = { ...face, i: o.i, size: o.t };
      let x = o.x;
      return DocPdf.parts(o.s, DocPdf.font(job, q)).map(p => { const w = DocPdf.width(job, q, p), at = { r: q, s: p.t, latin: p.latin, w, x, y: o.y }; x += w; if (!p.latin) DocPdf.glyph(job, q, p.t); return at; });
    });
    return b;
  },

  pdf(job, p, b, x, y, colour) {
    const ink = DocPdf.colour(colour);
    for (const o of b.ops) {
      if (o.path) p.drawSvgPath(o.path, { x: x + o.x, y: y - o.y, ...(o.lw ? { borderColor: ink, borderWidth: o.lw } : { color: ink }) });
      else if (o.latin) DocPdf.say(job, p, o.r, o.s, x + o.x, y - o.y);
      else DocPdf.stamp(job, p, o.r, o.s, x + o.x, y - o.y, o.w);
    }
  },

  /* ================= Word ================= */
  NS: 'http://schemas.openxmlformats.org/officeDocument/2006/math',
  MARKS: { vec: '\u20D7', hat: '\u0302', dot: '\u0307', ddot: '\u0308', tilde: '\u0303' },

  /** A real Word equation. `f` is the size and colour of the words around it. */
  word(src, f = {}) {
    const X = s => Office.x(s), indic = /[\u0900-\u0D7F]/.test(src);
    const rp = `<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"${indic ? ' w:cs="Nirmala UI"' : ''}/><w:b w:val="0"/>${f.color ? `<w:color w:val="${f.color.slice(1).toUpperCase()}"/>` : ''}${f.size ? `<w:sz w:val="${Math.round(f.size * 2)}"/><w:szCs w:val="${Math.round(f.size * 2)}"/>` : ''}</w:rPr>`;
    const ctrl = `<m:ctrlPr>${rp}</m:ctrlPr>`;
    const r = (t, sty = '') => `<m:r>${sty ? `<m:rPr>${sty === 'nor' ? '<m:nor/>' : `<m:sty m:val="${sty}"/>`}</m:rPr>` : ''}${rp}<m:t xml:space="preserve">${X(t)}</m:t></m:r>`;
    const e = (k, tag = 'e') => `<m:${tag}>${go(k)}</m:${tag}>`;
    const fill = k => k.length ? k : [{ t: 'sym', v: '\u200B', c: 'ord' }];
    const nary = (v, sub, sup, k) => {
      const side = /[∫∬∮]/.test(v);
      return `<m:nary><m:naryPr><m:chr m:val="${v}"/><m:limLoc m:val="${side ? 'subSup' : 'undOvr'}"/><m:subHide m:val="${sub ? 0 : 1}"/><m:supHide m:val="${sup ? 0 : 1}"/>${ctrl}</m:naryPr>${e(sub || [], 'sub')}${e(sup || [], 'sup')}${e(fill(k))}</m:nary>`;
    };
    const go = k => {
      let out = '', plain = '', sty = '';
      const flush = () => { if (plain) out += r(plain, sty); plain = ''; };
      const say = (t, s = '') => { if (s !== sty) flush(); sty = s; plain += t; };
      for (let i = 0; i < k.length; i++) {
        const x = k[i], only = x.t === 'scr' && x.b.length === 1 ? x.b[0] : null;
        if (x.t === 'num') { say(x.v); continue; }
        if (x.t === 'sym') { say(x.v, /^[Α-Ω]$/.test(x.v) ? 'p' : ''); continue; }
        if (x.t === 'text') { say(`${x.sp && i ? ' ' : ''}${x.v}${k[i + 1]?.sp ? ' ' : ''}`, 'nor'); continue; }
        flush();
        if (x.t === 'big' || only?.t === 'big') {
          // What is being added up: everything as far as the next equals sign.
          let j = i + 1; while (j < k.length && !(k[j].t === 'sym' && k[j].c === 'rel')) j++;
          out += nary((only || x).v, x.sub, x.sup, k.slice(i + 1, j)); i = j - 1; continue;
        }
        if (x.t === 'fn' || only?.t === 'fn') {
          const v = r((only || x).v, 'p'), next = k[i + 1], takes = next && !(next.t === 'sym' && next.c !== 'ord') && next.t !== 'fn';
          const low = only && this.UNDER.test(only.v), name = !only ? v
            : low ? `${x.sub ? `<m:limLow><m:limLowPr>${ctrl}</m:limLowPr><m:e>${v}</m:e>${e(x.sub, 'lim')}</m:limLow>` : v}`
              : x.sub && x.sup ? `<m:sSubSup><m:sSubSupPr>${ctrl}</m:sSubSupPr><m:e>${v}</m:e>${e(x.sub, 'sub')}${e(x.sup, 'sup')}</m:sSubSup>`
                : x.sub ? `<m:sSub><m:sSubPr>${ctrl}</m:sSubPr><m:e>${v}</m:e>${e(x.sub, 'sub')}</m:sSub>` : `<m:sSup><m:sSupPr>${ctrl}</m:sSupPr><m:e>${v}</m:e>${e(x.sup, 'sup')}</m:sSup>`;
          out += `<m:func><m:funcPr>${ctrl}</m:funcPr><m:fName>${name}</m:fName>${e(takes ? [{ ...next, sp: false }] : fill([]))}</m:func>`;
          if (takes) i++;
          continue;
        }
        out += one(x);
      }
      flush();
      return out;
    };
    const one = x => {
      switch (x.t) {
        case 'row': return go(x.k);
        case 'frac': return `<m:f><m:fPr>${x.no ? '<m:type m:val="noBar"/>' : ''}${ctrl}</m:fPr>${e(x.n, 'num')}${e(x.d, 'den')}</m:f>`;
        case 'root': return `<m:rad><m:radPr>${x.deg?.length ? '' : '<m:degHide m:val="1"/>'}${ctrl}</m:radPr>${e(x.deg || [], 'deg')}${e(x.k)}</m:rad>`;
        case 'scr': { const b = e(fill(x.b)); return x.sub && x.sup ? `<m:sSubSup><m:sSubSupPr>${ctrl}</m:sSubSupPr>${b}${e(x.sub, 'sub')}${e(x.sup, 'sup')}</m:sSubSup>` : x.sub ? `<m:sSub><m:sSubPr>${ctrl}</m:sSubPr>${b}${e(x.sub, 'sub')}</m:sSub>` : `<m:sSup><m:sSupPr>${ctrl}</m:sSupPr>${b}${e(x.sup || [], 'sup')}</m:sSup>`; }
        case 'fence': return `<m:d><m:dPr><m:begChr m:val="${X(x.l)}"/><m:endChr m:val="${X(x.r)}"/>${ctrl}</m:dPr>${e(fill(x.k))}</m:d>`;
        case 'acc': return x.v === 'bar' ? `<m:bar><m:barPr><m:pos m:val="top"/>${ctrl}</m:barPr>${e(x.k)}</m:bar>` : `<m:acc><m:accPr><m:chr m:val="${this.MARKS[x.v]}"/>${ctrl}</m:accPr>${e(x.k)}</m:acc>`;
        case 'stack': return x.up ? `<m:limUpp><m:limUppPr>${ctrl}</m:limUppPr>${e(x.b)}${e(x.x, 'lim')}</m:limUpp>` : `<m:limLow><m:limLowPr>${ctrl}</m:limLowPr>${e(x.b)}${e(x.x, 'lim')}</m:limLow>`;
        case 'mat': return `<m:m><m:mPr><m:mcs><m:mc><m:mcPr><m:count m:val="${x.rows[0].length}"/><m:mcJc m:val="${x.left ? 'left' : 'center'}"/></m:mcPr></m:mc></m:mcs>${ctrl}</m:mPr>${x.rows.map(q => `<m:mr>${q.map(c => e(fill(c))).join('')}</m:mr>`).join('')}</m:m>`;
        case 'box': return r('□');
      }
      return '';
    };
    return `<m:oMath>${go(this.parse(src))}</m:oMath>`;
  },

  /** Word's equation as the tree it stands for. `R` is DocxRead, for its helpers. */
  /** Word marks a change on every letter of an equation. This is the change when
   *  the whole of it was added or deleted, else null. */
  changedInWord(el) {
    const marks = [...el.getElementsByTagName('*')].filter(e => e.localName === 't').map(e => { for (let p = e.parentElement; p && p !== el; p = p.parentElement) if (/^(ins|del|moveTo|moveFrom)$/.test(p.localName)) return p; return null; });
    return marks.length && marks.every(m => m && m.localName === marks[0].localName) ? marks[0] : null;
  },

  fromWord(R, el) {
    const whole = /^(del|moveFrom)$/.test(this.changedInWord(el)?.localName || '');        // deleted, but still to be read
    const words = e => [...e.children].map(c => c.localName === 't' ? c.textContent : /^(ins|moveTo)$/.test(c.localName) || (whole && /^(del|moveFrom)$/.test(c.localName)) ? words(c) : '').join('');
    const kid = (e, n) => R.kid(e, n), val = (e, n) => R.val(e, n), inner = (e, n = 'e') => { const k = kid(e, n); return k ? all(k) : []; };
    const off = (e, n) => { const k = kid(e, n); return Boolean(k) && !/^(0|off|false)$/.test(R.a(k, 'val') ?? '1'); };
    const back = (o, d) => Object.keys(o).find(k => o[k] === d);
    const letters = (t, how) => {
      t = t.replace(/[\u200B\u2061-\u2064]/g, '');
      if (how === 'nor') return t.trim() ? [{ t: 'text', v: t.trim().replace(/"/g, "''"), sp: /^\s/.test(t) }] : [];
      const out = [];
      for (const m of t.matchAll(/\d+(?:\.\d+)?|[A-Za-z]+|[\p{L}\p{M}]{2,}|\s+|[^]/gu)) {
        let s = m[0];
        if (/^\s+$/.test(s)) continue;
        // Letters out of the maths alphabets are the plain ones, slanted.
        if (s.codePointAt(0) > 0x1D3FF) s = s.normalize('NFKC');
        if (/^\d/.test(s)) out.push({ t: 'num', v: s });
        else if (this.FNS.has(s)) out.push({ t: 'fn', v: s });
        else if (how === 'p' && /^[A-Za-z]/.test(s)) out.push({ t: 'text', v: s });
        else if (/^[∑∏∫∬∮]$/.test(s)) out.push({ t: 'big', v: s });
        else if (/^[\p{L}\p{M}]{2,}$/u.test(s) && !/^[A-Za-z]/.test(s)) out.push({ t: 'text', v: s });
        else for (const c of s) out.push(this.sym(({ '-': '−', '*': '×', '\'': '′', '/': '∕', 'ϕ': 'φ', 'ϵ': 'ε', '⋅': '·' })[c] || c));
      }
      return out;
    };
    const all = host => [...host.children].flatMap(node);
    const node = e => {
      switch (e.localName) {
        case 'r': { const p = kid(e, 'rPr'), t = words(e); return letters(t, off(p, 'nor') ? 'nor' : val(p, 'sty') || ''); }
        case 'f': { const how = val(kid(e, 'fPr'), 'type'), n = inner(e, 'num'), d = inner(e, 'den'); return how === 'lin' ? [...n, this.sym('∕'), ...d] : [{ t: 'frac', n, d, no: how === 'noBar' }]; }
        case 'sSup': return [{ t: 'scr', b: inner(e), sup: inner(e, 'sup'), sub: null }];
        case 'sSub': return [{ t: 'scr', b: inner(e), sub: inner(e, 'sub'), sup: null }];
        case 'sSubSup': return [{ t: 'scr', b: inner(e), sub: inner(e, 'sub'), sup: inner(e, 'sup') }];
        case 'sPre': return [{ t: 'scr', b: [], sub: inner(e, 'sub'), sup: inner(e, 'sup') }, ...inner(e)];
        case 'rad': { const d = off(kid(e, 'radPr'), 'degHide') ? [] : inner(e, 'deg'); return [{ t: 'root', deg: d.length ? d : null, k: inner(e) }]; }
        case 'nary': {
          const p = kid(e, 'naryPr'), v = val(p, 'chr') || '∫', sub = off(p, 'subHide') ? [] : inner(e, 'sub'), sup = off(p, 'supHide') ? [] : inner(e, 'sup');
          const b = /[∑∏∫∬∮]/.test(v) ? { t: 'big', v } : this.sym(v);
          return [sub.length || sup.length ? { t: 'scr', b: [b], sub: sub.length ? sub : null, sup: sup.length ? sup : null } : b, ...inner(e)];
        }
        case 'd': {
          const p = kid(e, 'dPr'), l = kid(p, 'begChr') ? val(p, 'begChr') || '' : '(', r = kid(p, 'endChr') ? val(p, 'endChr') || '' : ')', sep = kid(p, 'sepChr') ? val(p, 'sepChr') || '' : '|';
          const parts = R.kids(e, 'e').map(all), k = parts.flatMap((q, i) => i && sep ? [this.sym(sep, sep === '|' ? { c: 'rel' } : {}), ...q] : q);
          return [{ t: 'fence', l, r, k }];
        }
        case 'func': return [...inner(e, 'fName'), ...inner(e)];
        case 'limLow': case 'limUpp': {
          const b = inner(e), x = inner(e, 'lim'), up = e.localName === 'limUpp';
          return b.length === 1 && /^(fn|big)$/.test(b[0].t) && (b[0].t === 'big' || this.UNDER.test(b[0].v)) ? [{ t: 'scr', b, sub: up ? null : x, sup: up ? x : null }] : [{ t: 'stack', b, x, up }];
        }
        case 'acc': { const v = kid(kid(e, 'accPr'), 'chr') ? val(kid(e, 'accPr'), 'chr') : '\u0302'; return [{ t: 'acc', v: back(this.MARKS, v) || (/[\u0304\u0305\u00AF]/.test(v) ? 'bar' : 'hat'), k: inner(e) }]; }
        case 'bar': return val(kid(e, 'barPr'), 'pos') === 'top' ? [{ t: 'acc', v: 'bar', k: inner(e) }] : inner(e);
        case 'm': return [{ t: 'mat', rows: R.kids(e, 'mr').map(q => R.kids(q, 'e').map(all)), left: [...e.getElementsByTagName('*')].some(c => c.localName === 'mcJc' && R.a(c, 'val') === 'left') }];
        case 'eqArr': return [{ t: 'mat', left: true, rows: R.kids(e, 'e').map(q => [all(q).filter(x => x.v !== '&')]) }];
        case 'groupChr': { const v = val(kid(e, 'groupChrPr'), 'chr'); return v === '→' ? [{ t: 'acc', v: 'vec', k: inner(e) }] : inner(e); }
        case 'del': case 'moveFrom': return whole ? all(e) : [];
        case 'ctrlPr': return [];
        default: return /Pr$/.test(e.localName) ? [] : all(e);
      }
    };
    return this.say(all(el));
  },

  /** A tree as the line someone could have typed for it. */
  say(k) {
    const flat = q => this.say(q), simple = q => q.length === 1 && (q[0].t === 'num' || (q[0].t === 'sym' && q[0].c === 'ord' && !/[|/∕]/.test(q[0].v)));
    const grp = q => simple(q) ? flat(q) : `(${flat(q)})`;
    const cell = q => q.some(x => x.t === 'sym' && /[,;]/.test(x.v)) ? `〖${flat(q)}〗` : flat(q);
    const grid = m => m.rows.map(r => r.map(cell).join(', ')).join('; ');
    const one = x => {
      switch (x.t) {
        case 'text': return `"${x.v}"`;
        case 'fn': return x.v;
        case 'row': return `〖${flat(x.k)}〗`;
        case 'box': return '□';
        case 'frac': return x.no ? `〖${flat(x.n)}〗/〖${flat(x.d)}〗` : `${grp(x.n)}/${grp(x.d)}`;
        case 'root': return x.deg?.length ? `root(${cell(x.deg)}, ${cell(x.k)})` : `sqrt(${flat(x.k)})`;
        case 'scr': { const b = x.b.length === 1 && !/^(frac|scr|row)$/.test(x.b[0].t) ? one(x.b[0]) : x.b.length ? `〖${flat(x.b)}〗` : ''; return b + (x.sub ? `_${grp(x.sub)}` : '') + (x.sup ? `^${grp(x.sup)}` : ''); }
        case 'acc': return `${x.v}(${flat(x.k)})`;
        case 'stack': return `${x.up ? 'above' : 'below'}(${cell(x.b)}, ${cell(x.x)})`;
        case 'mat': return `grid(${grid(x)})`;
        case 'fence': {
          const p = x.l + x.r, m = x.k.length === 1 && x.k[0];
          if (m && m.t === 'mat' && p in { '[]': 1, '()': 1, '||': 1, '{': 1 }) return `${{ '[]': 'matrix', '()': 'pmatrix', '||': 'vmatrix', '{': 'cases' }[p]}(${grid(m)})`;
          if (m && m.t === 'frac' && m.no && p === '()') return `binom(${cell(m.n)}, ${cell(m.d)})`;
          const named = Object.keys(this.PAIRS).find(n => this.PAIRS[n] === p);
          if (named) return `${named}(${flat(x.k)})`;
          if (/^[(\[]$/.test(x.l) && /^[)\]]$/.test(x.r)) return `${x.l}${flat(x.k)}${x.r}`;
          const d = c => !c ? '.' : /[{}]/.test(c) ? `\\${c}` : c;
          return `\\left${d(x.l)} ${flat(x.k)} \\right${d(x.r)}`;
        }
      }
      return x.v;
    };
    let out = '', word = [], was = null;
    // Letters side by side must not turn into a name: p times i is not pi.
    const flush = () => { const w = word.join(''); out += word.length > 1 && (this.known(w) || /^(sin|cos|tan|cot|sec|log|ln)[a-zA-Z]{1,2}$/.test(w)) ? word.join(' ') : w; word = []; };
    for (const x of k) {
      const letter = x.t === 'sym' && /^[A-Za-z]$/.test(x.v);
      if (letter) { if (was && /^(fn|frac|text)$/.test(was.t)) out += ' '; word.push(x.v); was = x; continue; }
      flush();
      const s = one(x), wide = x.t === 'sym' && /^(rel|op)$/.test(x.c), near = was && was.t === 'sym' && /^(rel|op)$/.test(was.c);
      const gap = was && !near && (wide || /^(fn|frac|text)$/.test(x.t) || /^(fn|frac|text)$/.test(was.t) || (/^[A-Za-z]/.test(s) && /[A-Za-z]$/.test(out)) || (x.t === 'num' && /\d$/.test(out)) || (x.t === 'scr' && !x.b.length));
      out += (gap ? ' ' : '') + s + (wide && was ? ' ' : x.t === 'sym' && x.v === ',' && !x.tight ? ' ' : '');
      was = x;
    }
    flush();
    return out.replace(/ {2,}/g, ' ').trim();
  }
};
