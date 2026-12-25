/* Fylunor — putting an equation in a document.
 *
 * The sheet has one line to type in and a picture of what it means, redrawn at
 * every letter. Tapping a piece types it for you, with a small empty box where
 * something still goes; the next thing typed fills the first box.
 */
const DocMathTools = {
  /** Every equation drawn, larger when it is alone on its line. */
  syncEqs() {
    for (const n of this.el.querySelectorAll('.eq')) { if (n.contentEditable !== 'false') n.contentEditable = 'false'; DocMath.draw(n); }
  },

  async addEquation() {
    this.focus(); this.closePanel();
    if (this.here('pre')) return toast('Equations cannot go inside code');
    const range = this.range.cloneRange(), box = this.here(this.LEAF), empty = !box || !box.textContent.trim();
    const got = await EquationSheet.open({ own: empty });
    if (!got || !this.el?.isConnected) return;
    this.write(range);
    const el = DocMath.make(got.src);
    if (got.own && !this.here('td,th,li')) {
      const p = document.createElement('p'); p.style.textAlign = 'center'; p.append(el);
      this.putBlocks([p]);
      // Somewhere to carry on writing, under it.
      if (!p.nextElementSibling) { const n = document.createElement('p'); n.innerHTML = '<br>'; p.after(n); if (this.page.track) DocTrack.fresh([n]); }
      if (p.nextElementSibling.matches(this.LEAF)) this.caretIn(p.nextElementSibling);
    } else {
      const s = getSelection();
      if (!s.isCollapsed) { if (this.page.track) this.strike(s.getRangeAt(0), true); else s.getRangeAt(0).collapse(false); }
      const at = s.getRangeAt(0), out = this.up(at.startContainer, '.eq,.fn,.shp,.xr,.tb'); if (out) { at.setStartAfter(out); at.collapse(true); }
      at.insertNode(el); this.mine(el);
      const top = this.past(el), next = top.nextSibling;
      if (next?.nodeName === 'BR' && !next.nextSibling) next.remove();
      // A caret has nowhere to stand after the last thing in a line.
      const r = document.createRange(); r.setStartAfter(top); r.collapse(true); s.removeAllRanges(); s.addRange(r); this.keep();
    }
    this.syncEqs(); this.commit();
  },

  async editEquation(m) {
    const got = await EquationSheet.open({ src: m.getAttribute('data-m'), edit: true });
    if (!got || !this.el?.contains(m)) return;
    this.mark = m;
    if (got.off) return this.act('mark-del');
    if (got.src === m.getAttribute('data-m')) return;
    const mine = m.closest('.ti');
    if (this.page.track && !(mine && DocTrack.own(mine))) {       // the old one stays, crossed out
      const el = DocMath.make(got.src); m.after(el); DocTrack.gone([m]); DocTrack.added([el]);
      if (el.closest('.td')) { const td = el.closest('.td'); td.after(el.closest('.ti') || el); }
      this.mark = el;
    } else m.setAttribute('data-m', got.src);
    this.syncEqs(); this.commit();
  }
};

const EquationSheet = {
  /* What each tile types. A box is somewhere still to fill. */
  SETS: {
    basic: ['Basic', ['(□)/(□)', '□^(□)', '□_(□)', '□_(□)^(□)', 'sqrt(□)', 'root(□, □)', '(□)', 'abs(□)', '+', '−', '×', '÷', '=', '≠', '±', '<', '>', '≤', '≥', '≈', 'π', '°', '∞', '%']],
    known: ['Formulas', [
      ['Quadratic formula', 'x = (-b +- sqrt(b^2 - 4ac))/(2a)'], ['Pythagoras', 'a^2 + b^2 = c^2'], ['Area of a circle', 'A = πr^2'], ['Volume of a sphere', 'V = 4/3 πr^3'],
      ['Simple interest', 'SI = (P × R × T)/100'], ['Compound interest', 'A = P(1 + r/n)^(nt)'], ['Percentage change', '"change" = ("new" - "old")/"old" × 100%'], ['Monthly instalment', 'EMI = (P r(1 + r)^n)/((1 + r)^n - 1)'],
      ['Mean', 'bar(x) = 1/n sum_(i=1)^n x_i'], ['Standard deviation', 'σ = sqrt(1/n sum_(i=1)^n (x_i - bar(x))^2)'], ['Slope of a line', 'm = (y_2 - y_1)/(x_2 - x_1)'], ['Distance between points', 'd = sqrt((x_2 - x_1)^2 + (y_2 - y_1)^2)'],
      ['Square of a sum', '(a + b)^2 = a^2 + 2ab + b^2'], ['Binomial theorem', '(a + b)^n = sum_(k=0)^n binom(n, k) a^(n-k) b^k'], ['Sum of a series', 'S_n = n/2 (2a + (n - 1)d)'], ['Sine and cosine', 'sin^2 θ + cos^2 θ = 1'],
      ['Derivative', 'f′(x) = lim_(h->0) (f(x+h) - f(x))/h'], ['Definite integral', 'int_a^b f(x) dx = F(b) - F(a)'], ['Second law of motion', 'F = ma'], ['Equation of motion', 's = ut + 1/2 at^2'],
      ['Mass and energy', 'E = mc^2'], ['Ohm’s law', 'V = IR'], ['Gravitation', 'F = G (m_1 m_2)/r^2'], ['Ideal gas', 'PV = nRT'], ['Making water', '2H_2 + O_2 -> 2H_2 O']]],
    more: ['Calculus', ['sum_(□)^(□) □', 'prod_(□)^(□) □', 'int □', 'int_(□)^(□) □', 'iint □', 'lim_(□ -> □) □', '(d□)/(d□)', '(∂□)/(∂□)', 'log_(□) □', 'ln □', 'e^(□)', 'sin □', 'cos □', 'tan □', '□′', '∇', '∂', '→']],
    mats: ['Tables', ['matrix(□, □; □, □)', 'matrix(□, □, □; □, □, □; □, □, □)', 'matrix(□; □)', 'pmatrix(□, □; □, □)', 'det(□, □; □, □)', 'cases(□, □; □, □)', 'binom(□, □)', 'vec(□)', 'bar(□)', 'hat(□)', '"□"']],
    greek: ['Greek', [...'αβγδεζηθκλμνξπρστφχψωΓΔΘΛΣΦΨΩ']],
    signs: ['Signs', [...'∈∉⊂⊆∪∩∅∀∃∴∵∠△⊥∥≅∼≡∝→⇒⇔⇌·∘…⋯∧∨¬ℏ']]
  },
  SAY: { '(□)/(□)': 'Fraction', '□^(□)': 'Power', '□_(□)': 'Small number below', '□_(□)^(□)': 'Below and above', 'sqrt(□)': 'Square root', 'root(□, □)': 'Other root', '(□)': 'Brackets', 'abs(□)': 'Absolute value', '"□"': 'Plain words' },

  open({ src = '', own = false, edit = false } = {}) {
    return new Promise(done => {
      let set = 'basic', said = false;
      const finish = v => { if (!said) { said = true; done(v); } };
      Sheet.open(`
        <h2 id="sheet-title">${edit ? 'Change equation' : 'Equation'}</h2>
        <div class="eq-see" id="eq-see"></div>
        <div class="eq-line"><input class="ds-input" id="eq-text" type="text" value="${esc(src)}" placeholder="x^2 + 1/2" aria-label="The equation, typed" maxlength="${DocMath.MAX}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="next">
          <button type="button" class="dp-chip" id="eq-next" hidden>Next box</button></div>
        <p class="tiny" id="eq-why">Type it: x^2 is a power, x_1 goes below, a/b is a fraction. Or tap the pieces.</p>
        <div class="dp-row is-scroll eq-sets" role="tablist">${Object.entries(this.SETS).map(([k, [l]]) => `<button type="button" class="dp-chip" role="tab" data-set="${k}">${l}</button>`).join('')}</div>
        <div class="eq-keys" id="eq-keys"></div>
        ${edit ? '' : `<div class="dp-seg eq-where">${[['', 'In the sentence'], ['1', 'On its own line']].map(([v, l]) => `<button type="button" data-own="${v}">${l}</button>`).join('')}</div>`}
        <div class="ds-go"><button type="button" class="btn btn-primary" id="eq-ok">${edit ? 'Save' : 'Add equation'}</button>
          <button type="button" class="btn btn-ghost" id="eq-off">${edit ? 'Remove' : 'Cancel'}</button></div>`);
      const box = $('#eq-text'), see = $('#eq-see'), keys = $('#eq-keys'), next = $('#eq-next'), why = $('#eq-why'), hint = why.textContent;

      const draw = () => {
        const v = box.value;
        see.innerHTML = v.trim() ? DocMath.svg(v, true) : '<span>Your equation shows here</span>';
        const picked = box.selectionStart !== box.selectionEnd && v.slice(box.selectionStart, box.selectionEnd) === '□';
        next.hidden = !v.includes('□') || (picked && v.indexOf('□') === v.lastIndexOf('□'));
        if (v !== told) { why.textContent = hint; why.classList.remove('is-bad'); }
      };
      let told = null;                                     // the line a complaint was about; it stays until that changes
      const hop = (from = box.selectionEnd) => { const v = box.value; let i = v.indexOf('□', from); if (i < 0) i = v.indexOf('□'); if (i < 0) return false; box.focus(); box.setSelectionRange(i, i + 1); draw(); return true; };
      const type = t => {
        const v = box.value, a = box.selectionStart ?? v.length, b = box.selectionEnd ?? a, held = v.slice(a, b), before = v.slice(0, a);
        // After a letter, "power" is a power OF that letter.
        if (/^□[_^]/.test(t) && !held && /[\p{L}\p{N})\]′]$/u.test(before)) t = t.slice(1);
        if (t === '(□)/(□)' && !held) { const m = /([\p{L}\p{N}.]+)$/u.exec(before); if (m) { box.setSelectionRange(a - m[1].length, b); return type(t); } }
        if (held && held !== '□' && t.includes('□')) t = t.replace('□', () => held);
        const glue = /[a-zA-Z]$/.test(before) && /^[a-zA-Z]/.test(t) ? ' ' : /^[=≠≤≥≈<>±×÷+−]$/.test(t) ? ' ' : '';
        t = glue + t + (glue && /^\W/.test(t) ? ' ' : '');
        box.setRangeText(t, a, b, 'end');
        const i = t.indexOf('□');
        if (i >= 0) box.setSelectionRange(a + i, a + i + 1);
        else if (held === '□' && box.value.includes('□')) { /* stays, so a longer thing can be typed in the box */ }
        box.focus(); draw();
      };
      const show = k => {
        set = k;
        for (const b of $$('.eq-sets [data-set]')) { const on = b.dataset.set === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); if (on && k !== 'basic') b.scrollIntoView({ block: 'nearest', inline: 'center' }); }
        keys.className = `eq-keys is-${k}`;
        keys.innerHTML = this.SETS[k][1].map(x => Array.isArray(x)
          ? `<button type="button" class="eq-known" data-put="${esc(x[1])}"><small>${esc(x[0])}</small><span>${DocMath.svg(x[1], false, false)}</span></button>`
          : `<button type="button" class="eq-key" data-type="${esc(x)}" aria-label="${esc(this.SAY[x] || x.replace(/□/g, 'box'))}">${DocMath.svg(x === '"□"' ? '"abc"' : x, true, false)}</button>`).join('');
        keys.scrollTop = 0;
      };
      const where = () => { for (const b of $$('.eq-where [data-own]')) { const on = Boolean(b.dataset.own) === own; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } };
      const ok = () => {
        const bad = DocMath.wrong(box.value);
        if (bad) { if (!hop(0)) box.focus(); told = box.value; why.textContent = bad; why.classList.add('is-bad'); return; }
        const v = box.value.replace(/\s+/g, ' ').trim(); finish({ src: v, own }); Sheet.close();
      };

      // Tapping a piece must not take the keyboard away from the line.
      for (const h of [keys, next, $('.eq-sets')]) h.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') e.preventDefault(); });
      for (const h of [keys, next, $('.eq-sets')]) h.addEventListener('mousedown', e => e.preventDefault());
      keys.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.type) return type(b.dataset.type);
        box.value = b.dataset.put; box.focus(); box.setSelectionRange(box.value.length, box.value.length); draw(); see.scrollIntoView({ block: 'nearest' });
      });
      $('.eq-sets').addEventListener('click', e => { const b = e.target.closest('[data-set]'); if (b) show(b.dataset.set); });
      $('.eq-where')?.addEventListener('click', e => { const b = e.target.closest('[data-own]'); if (b) { own = Boolean(b.dataset.own); where(); } });
      next.addEventListener('click', () => hop());
      box.addEventListener('input', draw); box.addEventListener('select', draw);
      box.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (!hop()) ok(); } });
      $('#eq-ok').addEventListener('click', ok);
      $('#eq-off').addEventListener('click', () => { finish(edit ? { off: true } : null); Sheet.close(); });
      show(set); where(); draw(); box.focus(); box.setSelectionRange(box.value.length, box.value.length);
    });
  }
};
