/* Fylunor: cancelling Pro, and deleting an account.
 *
 * Both are things a person must be able to do alone, without writing to
 * anybody, and both must never SAY they happened when they did not. So the
 * server does the work, and nothing here changes until it has answered.
 *
 * NEITHER TOUCHES A FILE. Files live on the device, not in the account. After
 * deleting, the person goes on as a guest, looking at the same files.
 *
 * The same deletion can be done without the app, from delete-account.html.
 */
const Leaving = {

  /* ---------- who is asking ---------- */

  /**
   * A token for the account on screen, and only that one.
   *
   * Google may show its account chooser here, and picking another account in it
   * would cancel or delete the wrong one. So whoever comes back is compared
   * with whoever is signed in.
   */
  async token() {
    const me = State.user;
    if (!State.hasAccount) throw new Error('Sign in first.');
    const token = await Auth.accessToken();
    if (!token) throw new Error(me.mode === 'email' ? 'You have been signed out. Sign in again, then try once more.' : 'Google did not confirm it is you. Nothing was changed.');
    if (me.mode === 'google') {
      const who = await Auth.fetchProfile(token);
      if ((me.sub && who.sub !== me.sub) || (!me.sub && who.email !== me.email)) {
        Auth.token = null;
        State.set({ session: me });
        throw new Error(`That is a different account. Choose ${me.email}. Nothing was changed.`);
      }
    }
    return token;
  },

  /** Run one button's work. The button says what is happening, comes back
   *  however it ends, and a failure is written above it. */
  async run(btn, label, work) {
    const was = btn.textContent, note = $('#lv-error');
    btn.disabled = true; btn.textContent = label;
    if (note) note.hidden = true;
    try { await work(); }
    catch (err) {
      const words = err.message || 'That did not work. Nothing was changed.';
      if (note?.isConnected) { note.textContent = words; note.hidden = false; } else toast(words);
    } finally { btn.disabled = false; btn.textContent = was; }
  },

  row(glyph, title, say = '') {
    return `<div class="rec" style="cursor:default"><span class="glyph">${icon(glyph)}</span>
      <span class="rec-body"><span class="t">${esc(title)}</span>${say ? `<span class="d">${esc(say)}</span>` : ''}</span></div>`;
  },

  error: '<p class="auth-error" id="lv-error" role="alert" style="margin-top:var(--s4)" hidden></p>',

  /* ---------- cancel Pro ---------- */

  cancelPro() {
    const until = Billing.endsOn();
    Sheet.open(`
      <h2 id="sheet-title">Cancel Pro?</h2>
      <p class="sheet-sub">${until ? `You keep Pro until ${esc(until)}, and no more payments are taken.` : 'No more payments will be taken.'}</p>
      <div class="section" style="margin-top:var(--s4)">
        ${this.row('i-check', 'Every file stays', 'You can still open, share and save them')}
        ${this.row('i-clock', 'No money is returned', 'What you paid covers the time until Pro ends')}
      </div>
      ${this.error}
      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-danger" data-act="pro-cancel-go">Cancel Pro</button>
        <button class="btn btn-quiet" data-act="close-sheet">Keep Pro</button>
      </div>`, { is: 'i-warn', tone: 'danger' });
  },

  cancelGo(btn) {
    return this.run(btn, 'Cancelling…', async () => {
      Billing.apply(await Account.post('/v1/subscription/cancel', {}, { token: await this.token() }));
      App.refresh(); Ads.sync();
      const until = State.isPro && Billing.endsOn();
      Sheet.open(`
        <h2 id="sheet-title">Pro is cancelled</h2>
        <p class="sheet-sub">${until ? `No more payments will be taken. You have Pro until ${esc(until)}.` : 'No more payments will be taken, and Pro is now off.'}</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Done</button>`);
    });
  },

  /* ---------- delete the account ---------- */

  deleteAccount() {
    const me = State.user, email = me?.mode === 'email';
    if (!State.hasAccount) return;
    /* Only Google can stop a payment Google takes. Deleting first would leave
       somebody paying for an account that is gone. The server says so too. */
    if (State.isPro && Billing.source() === 'play' && State.data.planRenews !== false) return Sheet.open(`
      <h2 id="sheet-title">Cancel Pro first</h2>
      <p class="sheet-sub">Google Play takes the payment for your Pro, so only Google Play can stop it. Cancel it there, then come back and delete your account.</p>
      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="play-manage">Open Google Play</button>
        <button class="btn btn-quiet" data-act="close-sheet">Not now</button>
      </div>`, { is: 'i-warn', tone: 'danger' });
    const pays = State.isPro && ['razorpay', 'play'].includes(Billing.source()), until = pays && Billing.endsOn();
    Sheet.open(`
      <h2 id="sheet-title">Delete your account?</h2>
      <p class="sheet-sub">${esc(me.email || '')}. This cannot be undone.</p>
      <div class="section" style="margin-top:var(--s4)">
        <div class="section-head"><h2 style="font-size:var(--fs-h3)">Deleted</h2></div>
        ${email ? this.row('i-trash', 'Your name, email and password', 'You are signed out on every device')
          : this.row('i-trash', 'What our server keeps about you', 'And Fylunor can no longer reach your Google account')}
        ${pays ? this.row('i-trash', 'Fylunor Pro', `${Billing.source() === 'play' ? '' : 'Payments stop. '}Pro ends today${until ? `, not on ${until}` : ''}, and no money is returned`) : ''}
      </div>
      <div class="section" style="margin-top:var(--s4)">
        <div class="section-head"><h2 style="font-size:var(--fs-h3)">Stays</h2></div>
        ${this.row('i-check', 'Every file on this device', 'You go on as a guest')}
        ${email ? '' : this.row('i-check', 'Any backup in your Google Drive', `It is yours. Delete the ${FYLUNOR_CONFIG.driveFolderName} folder there if you do not want it`)}
        ${pays ? this.row('i-check', 'Payment records', 'The payment company keeps these for as long as the law asks') : ''}
      </div>
      ${this.error}
      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        ${email ? '<button class="btn btn-primary" data-act="account-code">Email me a code</button>'
          : '<button class="btn btn-danger" data-act="account-delete-go">Delete account</button>'}
        <button class="btn btn-quiet" data-act="close-sheet">Keep my account</button>
      </div>`, { is: 'i-trash', tone: 'danger' });
  },

  /** An email account is proved by a code, not by being signed in: that would
   *  let anyone holding an unlocked phone delete it. */
  sendCode(btn) {
    const { email } = State.user;
    return this.run(btn, 'Sending…', async () => {
      await Account.post('/v1/account/delete-code', { email });
      Sheet.open(`
        <h2 id="sheet-title">Check your email</h2>
        <p class="sheet-sub">We sent a 6-digit code to ${esc(email)}. It is good for 10 minutes.</p>
        <div class="field" style="margin-top:var(--s5)">
          <label class="field-label" for="lv-code">6-digit code</label>
          <div class="field-box"><input class="field-input field-code" id="lv-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="Enter code"></div>
        </div>
        ${this.error}
        <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
          <button class="btn btn-danger" data-act="account-delete-go">Delete account</button>
          <button class="btn btn-ghost" id="lv-again" data-act="account-code" disabled style="opacity:.55">Send again in a minute</button>
          <button class="btn btn-quiet" data-act="close-sheet">Keep my account</button>
        </div>`, { is: 'i-trash', tone: 'danger' });
      const code = $('#lv-code'), again = $('#lv-again');
      code.addEventListener('input', () => { code.value = code.value.replace(/\D/g, '').slice(0, 6); });
      // The server sends one a minute, and says nothing when it did not.
      setTimeout(() => { if (again.isConnected) { again.disabled = false; again.style.opacity = ''; again.textContent = 'Send it again'; } }, 61000);
    });
  },

  deleteGo(btn) {
    return this.run(btn, 'Deleting…', async () => {
      const box = $('#lv-code');
      if (box) {
        if (box.value.length !== 6) throw new Error('Enter the 6-digit code from your email.');
        await Account.post('/v1/account/delete', { email: State.user.email, code: box.value });
      } else {
        const token = await this.token();
        await Account.post('/v1/account/delete', {}, { token });
        await Auth.giveBack(token);
      }
      await this.gone();
    });
  },

  /** The server has deleted it. Everything after this is local. */
  async gone() {
    if (PURCHASED_SOURCES.includes(Billing.source())) Billing.setPlan('free');
    await Auth.signOut();
    Auth.guest();
    App.refresh(); Ads.sync();
    Sheet.open(`
      <h2 id="sheet-title">Your account is deleted</h2>
      <p class="sheet-sub">Every file is still on this device. You are now using Fylunor as a guest.</p>
      <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Done</button>`);
  }
};
