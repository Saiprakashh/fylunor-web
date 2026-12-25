/* Fylunor — the sign-in screen's own logic.
 *
 * One route, six steps: choose, signin, signup, verify, forgot, reset. This file owns
 * which step is showing, what the card says, and what the submit button does;
 * js/account.js owns the network and knows nothing about the DOM.
 *
 * WHY STEPS AND NOT SCREENS. People cross between these constantly — "this
 * address already has an account", "I never got the code", "I've forgotten it"
 * — and five separate screens throws away what was typed on every crossing.
 * Here the fields persist, so landing on `verify` from a signup and coming back
 * does not cost anyone their password.
 *
 * 🔴 EVERY SUBMIT IS GUARDED. An unguarded `await` on a rejected request skips
 * every line after it, which includes the one that re-enables the button — the
 * screen then looks frozen and reports nothing. Each handler below runs inside
 * try/catch/finally for that reason, and `finally` is what restores the button.
 */

const LoginUI = {

  step: 'choose',
  /* Remembered across steps because verify and reset are reached from an email
     and must not ask for the address a second time. */
  pendingEmail: '',
  busy: false,

  COPY: {
    choose: {
      title: 'Every file. One workspace.',
      lede: '',
      submit: ''
    },
    signin: {
      title: 'Sign in',
      lede: '',
      submit: 'Sign in'
    },
    signup: {
      title: 'Create your account',
      lede: '',
      submit: 'Create account'
    },
    verify: {
      title: 'Check your email',
      lede: 'We sent a 6-digit code to confirm it is you.',
      submit: 'Confirm email'
    },
    forgot: {
      title: 'Reset your password',
      lede: 'Tell us your email and we will send a code.',
      submit: 'Send reset code'
    },
    reset: {
      title: 'Choose a new password',
      lede: 'Enter the code we emailed, then your new password.',
      submit: 'Save new password'
    }
  },

  /* ---------- wiring ---------- */

  init() {
    const form = document.getElementById('auth-form');
    if (!form) return;

    form.addEventListener('submit', e => { e.preventDefault(); this.submit(); });

    document.querySelectorAll('[data-auth-go]').forEach(btn => {
      btn.addEventListener('click', () => this.go(btn.dataset.authGo));
    });

    document.querySelectorAll('.field-reveal').forEach(btn => {
      btn.addEventListener('click', () => this.toggleReveal(btn));
    });

    const resend = document.getElementById('auth-resend');
    if (resend) resend.addEventListener('click', () => this.resend());

    /* Digits only, and submit as soon as six are in. Someone reading a code off
       another device should not also have to find the button. */
    const code = document.getElementById('auth-code');
    if (code) {
      code.addEventListener('input', () => {
        code.value = code.value.replace(/\D/g, '').slice(0, 6);
        if (code.value.length === 6 && !this.busy) this.submit();
      });
    }

    LivePaper.init();

    /* The keyboard takes half the screen, and the page has to give up its brand
       row and headline for the paper to stay in view above the fields. Read from
       the visual viewport because Android may shrink only that one. */
    const vv = window.visualViewport;
    const fit = () => document.getElementById('screen-login')
      .toggleAttribute('data-compact', (vv ? vv.height : innerHeight) < 700);
    (vv || window).addEventListener('resize', fit);
    fit();

    this.go('choose');
  },

  /** Called each time the screen is shown. What was typed is cleared: this
   * screen comes back after a sign-out, when whoever is holding the device may
   * not be the person whose password is still in the box. */
  open() {
    document.getElementById('auth-form').reset();
    document.querySelectorAll('.field-reveal[aria-pressed="true"]').forEach(b => this.toggleReveal(b));
    this.pendingEmail = '';
    this.go('choose');
  },

  /** One step back, for Android's own back button. */
  back() { this.go(this.step === 'signin' || this.step === 'signup' ? 'choose' : 'signin'); },

  /* ---------- step switching ---------- */

  go(step) {
    if (!this.COPY[step]) return;
    this.step = step;
    this.clearError();

    document.querySelectorAll('[data-auth-on]').forEach(el => {
      el.hidden = !el.dataset.authOn.split(/\s+/).includes(step);
    });

    /* The two tabs are the same data-auth-go buttons; this only says which one
       you are on, to the eye and to a screen reader alike. */
    document.querySelectorAll('.auth-tabs [data-auth-go]').forEach(b =>
      b.setAttribute('aria-pressed', String(b.dataset.authGo === step)));
    /* The layout differs by step: signup needs the height the documents use. */
    document.getElementById('screen-login').dataset.step = step;

    const copy = this.COPY[step];
    this.text('auth-title', copy.title);
    this.text('auth-lede', step === 'verify' || step === 'reset'
      ? `${copy.lede} Sent to ${this.pendingEmail}.`
      : copy.lede);
    document.getElementById('auth-lede').hidden = !copy.lede;
    this.text('auth-submit', copy.submit);

    /* The password field means a different thing per step, and so does the
       autocomplete token — getting it wrong is how a password manager offers
       to fill a NEW password box with the old one. */
    const pw = document.getElementById('auth-password');
    const label = document.getElementById('auth-password-label');
    if (pw && label) {
      const making = step === 'signup' || step === 'reset';
      pw.autocomplete = making ? 'new-password' : 'current-password';
      pw.placeholder = making ? 'Choose a password' : 'Your password';
      /* The rule lives in the label because a placeholder vanishes on the first
         keystroke, which is exactly when the rule starts to matter. */
      label.textContent = making ? 'New password (8 characters or more)' : 'Password';
    }

    LivePaper.show(step);
    this.focusFirst();
  },

  focusFirst() {
    // Not on a touch screen: the keyboard would cover the step as it arrives.
    if (window.matchMedia('(hover: none)').matches) return;
    const first = document.querySelector('#auth-form .field:not([hidden]) .field-input');
    if (first) first.focus();
  },

  toggleReveal(btn) {
    const input = document.getElementById(btn.dataset.revealFor);
    if (!input) return;
    const showing = btn.getAttribute('aria-pressed') === 'true';
    btn.setAttribute('aria-pressed', String(!showing));
    btn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
    input.type = showing ? 'password' : 'text';
  },

  /* ---------- helpers ---------- */

  text(id, value) { const el = document.getElementById(id); if (el) el.textContent = value; },

  val(id) { const el = document.getElementById(id); return el ? el.value.trim() : ''; },

  /* tone 'info' is for news that is not a failure. "A new code is on its way"
     used to arrive in the red box, which reads as something having gone wrong. */
  showError(message, tone = 'error') {
    const el = document.getElementById('auth-error');
    if (!el) return;
    el.dataset.tone = tone;
    if (tone === 'error') LivePaper.refuse();
    el.textContent = message;
    el.hidden = false;
  },

  clearError() {
    const el = document.getElementById('auth-error');
    if (el) { el.hidden = true; el.textContent = ''; }
  },

  /** Runs `work` with the submit button disabled and labelled, and restores it
   * however that ends. The restore is in `finally` on purpose — see the file
   * header. */
  async withBusy(label, work) {
    const btn = document.getElementById('auth-submit');
    this.busy = true;
    LivePaper.busy(true);
    if (btn) { btn.disabled = true; btn.textContent = label; }
    try {
      await work();
    } catch (err) {
      this.showError(err.message || 'Something went wrong. Please try again.');
      // A failed verification is almost always a mistyped code, and leaving it
      // in place means correcting it is a select-all away rather than obvious.
      if (this.step === 'verify' || this.step === 'reset') {
        const code = document.getElementById('auth-code');
        if (code) { code.value = ''; code.focus(); LivePaper.typed('code'); }
      }
      throw err;
    } finally {
      this.busy = false;
      LivePaper.busy(false);
      /* Restored from the step we are on NOW, not from a label captured before
         the work ran. `work` is allowed to change step — signup ends on
         'verify' — and restoring the remembered text put "Create account" on a
         button whose job had become "Confirm email". */
      if (btn) {
        btn.disabled = false;
        btn.textContent = (this.COPY[this.step] || {}).submit || btn.textContent;
      }
    }
  },

  /* ---------- submit ---------- */

  async submit() {
    if (this.busy) return;
    this.clearError();
    try {
      if (this.step === 'signin') return await this.doSignIn();
      if (this.step === 'signup') return await this.doSignUp();
      if (this.step === 'verify') return await this.doVerify();
      if (this.step === 'forgot') return await this.doForgot();
      if (this.step === 'reset')  return await this.doReset();
    } catch {
      /* withBusy has already put the reason on screen. Swallowed here so a
         rejected promise does not reach the console as an unhandled error. */
    }
  },

  async doSignIn() {
    const email = this.val('auth-email');
    const password = this.val('auth-password');
    if (!email || !password) return this.showError('Enter your email and password.');

    await this.withBusy('Signing in…', async () => {
      try {
        const session = await Account.signIn({ email, password });
        await this.adopt(session);
      } catch (err) {
        /* The address exists but was never confirmed. That is not a wrong
           password and must not be reported as one — the code screen is where
           this person actually needs to be. */
        if (err.needsVerification) {
          this.pendingEmail = email;
          await Account.resend({ email }).catch(() => {});
          this.go('verify');
          this.showError('Confirm your email first. We have sent you a new code.', 'info');
          return;
        }
        throw err;
      }
    });
  },

  async doSignUp() {
    const name = this.val('auth-name');
    const email = this.val('auth-email');
    const password = this.val('auth-password');
    const confirm = this.val('auth-password2');

    if (!name) return this.showError('Tell us what to call you.');
    if (!email) return this.showError('Enter your email address.');
    if (password.length < 8) return this.showError('Use at least 8 characters for your password.');
    // Checked here as well as on the server because the server never sees the
    // second field — it is only ever a check against a typo on this device.
    if (password !== confirm) return this.showError('Those two passwords are not the same.');

    await this.withBusy('Creating account…', async () => {
      await Account.signUp({ name, email, password });
      this.pendingEmail = email;
      this.go('verify');
    });
  },

  async doVerify() {
    const code = this.val('auth-code');
    if (code.length !== 6) return this.showError('Enter the 6-digit code from your email.');

    await this.withBusy('Confirming…', async () => {
      const session = await Account.verify({ email: this.pendingEmail, code });
      await this.adopt(session);
    });
  },

  async doForgot() {
    const email = this.val('auth-email');
    if (!email) return this.showError('Enter your email address.');

    await this.withBusy('Sending…', async () => {
      await Account.forgot({ email });
      this.pendingEmail = email;
      this.go('reset');
      /* Said the same way whether or not that address has an account: the
         server answers identically so the screen cannot leak the difference. */
      this.showError('If that address has an account, a code is on its way.', 'info');
    });
  },

  async doReset() {
    const code = this.val('auth-code');
    const password = this.val('auth-password');
    const confirm = this.val('auth-password2');

    if (code.length !== 6) return this.showError('Enter the 6-digit code from your email.');
    if (password.length < 8) return this.showError('Use at least 8 characters for your password.');
    if (password !== confirm) return this.showError('Those two passwords are not the same.');

    await this.withBusy('Saving…', async () => {
      const session = await Account.resetPassword({ email: this.pendingEmail, code, password });
      await this.adopt(session);
    });
  },

  async resend() {
    if (!this.pendingEmail) return;
    const btn = document.getElementById('auth-resend');
    if (btn) btn.disabled = true;
    try {
      await Account.resend({ email: this.pendingEmail });
      this.showError('A new code is on its way.', 'info');
    } catch (err) {
      this.showError(err.message || 'Could not send a new code.');
    } finally {
      if (btn) btn.disabled = false;
    }
  },

  /* ---------- entering the app ---------- */

  /** Take a session from Account and put the app in the same state a Google
   * sign-in leaves it in. Everything downstream reads State and Auth.token, so
   * this is the whole of the difference between the two routes. */
  async adopt(session) {
    Auth.keep(session.token);
    State.set({
      session: {
        mode: 'email',
        name: session.name,
        fullName: session.name,
        email: session.email,
        picture: null,
        sub: session.sub
      }
    });

    await Promise.all([Workspace.reload(), LivePaper.accept()]);

    /* An email account has no Drive, so backup stays off rather than sitting
       in 'waiting' forever waiting for a Google token that cannot arrive. */
    State.set({ backup: 'disabled' });

    toast(`Signed in as ${session.email}`);

    /* Not awaited: a slow entitlement server must not hold up getting into the
       app, and Billing.refresh leaves the plan untouched when it cannot get an
       answer. */
    Billing.refresh().then(r => { if (r.checked) App.refresh(); })
      .catch(err => console.warn('Could not check the plan', err));

    App.enterApp();
  }
};
