/* Fylunor — the form on the sign-in screen that fills itself in as you type.
 *
 * Decoration that answers the person: each character typed into a real field is
 * written on the paper by a pen, and the seal closes as the fields become
 * complete. It reads the inputs and never writes to them, so sign-in works the
 * same with this file missing.
 *
 * 🔴 A PASSWORD IS ONLY EVER DOTS HERE, including while the eye button is
 * showing it in the field. The paper is large and faces the room.
 */

const LivePaper = {

  /* Field on screen → line on the paper. */
  INPUTS: { name: 'auth-name', email: 'auth-email', code: 'auth-code', password: 'auth-password', password2: 'auth-password2' },
  ROWS: {
    choose: ['name', 'email', 'password'],
    signin: ['email', 'password'],
    signup: ['name', 'email', 'password', 'password2'],
    verify: ['email', 'code'],
    forgot: ['email'],
    reset:  ['code', 'password', 'password2']
  },
  TITLE: {
    choose: 'Account form', signin: 'Sign in', signup: 'New account',
    verify: 'Email check', forgot: 'Password reset', reset: 'Password reset'
  },
  SAMPLE: [['name', 'Priya Sharma'], ['email', 'priya@example.com'], ['password', 'sample-only']],

  step: 'choose',
  run: 0,              // bumped to abandon a sample that is part-written
  values: {},

  get el() { return document.getElementById('live-paper'); },
  get still() {
    const pref = State.data?.prefs?.motion;
    return pref === 'reduced' || (pref !== 'full' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  },

  init() {
    if (!this.el) return;
    for (const [key, id] of Object.entries(this.INPUTS)) {
      const input = document.getElementById(id);
      // change as well as input: some password managers only send the former.
      ['input', 'change'].forEach(type => input.addEventListener(type, () => this.typed(key)));
      input.addEventListener('focus', () => this.pen(key));
    }
    // The pen is placed by measuring, so it has to be placed again on a resize.
    addEventListener('resize', () => this.pen(this.active));
  },

  show(step) {
    this.run++;
    this.step = step;
    this.values = {};
    const el = this.el;
    if (!el) return;
    el.dataset.step = step;
    el.removeAttribute('data-signed');
    el.querySelector('.lp-title').textContent = this.TITLE[step];
    el.querySelectorAll('.lp-row').forEach(r => { r.hidden = !this.ROWS[step].includes(r.dataset.row); });
    Object.keys(this.INPUTS).forEach(k => this.write(k, ''));   // nothing stays behind on a hidden line

    if (step === 'choose') {
      this.seal(0);
      if (App.screen === 'login') this.sample();
      return;
    }
    this.ROWS[step].forEach(k => this.write(k, this.read(k)));
    this.check();
    this.pen(this.next());
  },

  /* On verify the address came from the step before and has no field of its own. */
  read(key) {
    if (key === 'email' && this.step === 'verify') return LoginUI.pendingEmail;
    return document.getElementById(this.INPUTS[key]).value;
  },

  typed(key) {
    if (!this.ROWS[this.step].includes(key)) return;
    this.write(key, this.read(key));
    this.check();
    this.pen(key, true);
  },

  write(key, value) {
    const out = this.el.querySelector(`[data-row="${key}"] .lp-value`);
    const text = key.startsWith('password') ? '•'.repeat(Math.min(value.length, 12)) : value;
    const grew = text.length > (this.values[key] || '').length;
    this.values[key] = text;
    out.textContent = grew ? text.slice(0, -1) : text;
    if (!grew) return;
    const last = document.createElement('span');   // the newest character lands
    last.className = 'lp-ink';
    last.textContent = text.slice(-1);
    out.appendChild(last);
  },

  /* ---------- completeness ---------- */

  ok(key) {
    const v = this.read(key);
    const making = this.step === 'signup' || this.step === 'reset';
    switch (key) {
      case 'name':      return Boolean(v.trim());
      case 'email':     return /^\S+@\S+\.\S+$/.test(v.trim());
      case 'code':      return /^\d{6}$/.test(v);
      case 'password':  return making ? v.length >= 8 : Boolean(v);
      case 'password2': return Boolean(v) && v === this.read('password');
    }
    return false;
  },

  next() { return this.ROWS[this.step].find(k => !this.ok(k)) || this.ROWS[this.step].at(-1); },

  check() {
    const keys = this.ROWS[this.step].filter(k => !(k === 'email' && this.step === 'verify'));
    const done = keys.filter(k => this.ok(k));
    for (const [key, id] of Object.entries(this.INPUTS)) {
      /* No tick on an existing password: this screen cannot know it is right,
         and a tick beside it would say so. */
      const claim = done.includes(key) && !(key === 'password' && this.step === 'signin');
      document.getElementById(id).closest('.field').toggleAttribute('data-ok', claim);
    }
    this.seal(done.length / keys.length, this.step !== 'signin');
  },

  /* Signing in, a full ring is not a yes: only the server can say the password is
     right, so the stamp waits for accept(). */
  seal(part, stamp = true) {
    const s = this.el.querySelector('.lp-seal');
    s.style.setProperty('--left', 100 - part * 100);
    s.toggleAttribute('data-done', part === 1 && stamp);
  },

  /* ---------- the pen ---------- */

  pen(key, writing) {
    this.active = key;
    const row = this.el?.querySelector(`[data-row="${key}"]`);
    if (!row || row.hidden) return;
    const value = row.querySelector('.lp-value');
    const end = value.firstChild ? value.lastChild : null;
    const box = value.offsetLeft;
    const range = document.createRange();
    range.selectNodeContents(value);
    const width = end ? Math.min(range.getBoundingClientRect().width, value.clientWidth) : 0;
    const pen = this.el.querySelector('.lp-pen');
    pen.style.transform = `translate(${box + width + 2}px, ${value.offsetTop + value.offsetHeight - 7}px)`;
    if (writing) this.replay(pen.firstElementChild, 'is-writing');
  },

  replay(el, cls) {
    el.classList.remove(cls);
    void el.getBoundingClientRect();     // or the browser merges the two changes
    el.classList.add(cls);
  },

  busy(on) { this.el?.toggleAttribute('data-busy', on); },
  /** The server said yes. Resolves once the stamp has been seen. */
  accept() {
    if (!this.el) return;
    this.busy(false);
    this.seal(1);
    return this.still ? undefined : new Promise(r => setTimeout(r, 650));
  },
  refuse() { if (this.el) this.replay(this.el, 'is-refused'); },

  /* ---------- the sample on the first step ---------- */

  async sample() {
    const run = this.run;
    const wait = ms => new Promise(r => setTimeout(r, ms));
    if (!this.still) await wait(650);
    for (const [i, [key, text]] of this.SAMPLE.entries()) {
      for (let n = this.still ? text.length : 1; n <= text.length; n++) {
        if (run !== this.run) return;
        this.write(key, text.slice(0, n));
        this.pen(key, !this.still);
        if (!this.still) await wait(58);
      }
      if (run !== this.run) return;
      this.seal((i + 1) / this.SAMPLE.length);
      if (!this.still) await wait(180);
    }
    if (run === this.run) this.el.setAttribute('data-signed', '');
  }
};
