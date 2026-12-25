/* Fylunor — email-and-password accounts.
 *
 * The second way in, beside Google (js/auth.js). It talks to the same server
 * that answers the entitlement question — projects/fylunor-server, `/v1/auth/*`
 * — and ends in the same place Google sign-in does: a session the rest of the
 * app can use without knowing which route produced it.
 *
 * WHAT AN EMAIL ACCOUNT DOES AND DOES NOT GET. It signs you in and it carries
 * your Pro entitlement across devices. It does NOT back up to Drive, because
 * Drive is Google and there is nothing to sign in to without a Google account.
 * The screens say this in words rather than letting someone discover it after
 * losing a phone — see the note under the email form.
 *
 * TOKENS. The server hands back an opaque `fyl_…` session token. It is stored
 * the same way a Google token is, and `Auth.token` ends up holding it, so Drive
 * code, backup code and the entitlement check never branch on which it is.
 *
 * 🔴 A 2xx THAT WILL NOT PARSE IS A FAILURE, not a success. Every endpoint here
 * answers JSON; a 200 carrying an HTML proxy error page means the request never
 * reached the app. Treating that as success is how an app ends up announcing
 * "Password changed." over a password that had not changed.
 */

const Account = {

  get base() {
    const url = FYLUNOR_CONFIG.billing?.entitlementUrl;
    return url ? url.replace(/\/$/, '') : '';
  },

  get isConfigured() { return Boolean(this.base); },

  /* ---------- transport ---------- */

  /** POSTs JSON and turns every failure into one Error carrying a message that
   * is safe to show. The server writes user-facing wording, so its message is
   * preferred over anything invented here. */
  async post(path, body, { token = null } = {}) {
    if (!this.isConfigured) {
      throw new Error('Accounts are not available in this build.');
    }

    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    let resp;
    try {
      resp = await fetch(`${this.base}${path}`, {
        method: 'POST', headers, body: JSON.stringify(body || {})
      });
    } catch {
      throw new Error('Could not reach Fylunor. Check your connection and try again.');
    }

    let data = {};
    let parsed = true;
    try { data = await resp.json(); } catch { parsed = false; }

    if (resp.ok && !parsed) throw new Error('Something went wrong. Please try again.');

    if (!resp.ok) {
      const err = new Error(data.error || 'Something went wrong. Please try again.');
      // Carried so callers branch on a flag rather than on message text: login
      // returns this when the address exists but was never verified, and the
      // screen uses it to go to the code step instead of showing an error.
      err.needsVerification = Boolean(data.needsVerification);
      err.status = resp.status;
      throw err;
    }
    return data;
  },

  /* ---------- flows ---------- */

  /** Start a signup. Resolves when the code has been sent, NOT when the
   * account is usable — verify() is what finishes it. */
  async signUp({ name, email, password }) {
    return this.post('/v1/auth/signup', { name, email, password });
  },

  /** Spend a verification code. Resolves to a signed-in session. */
  async verify({ email, code }) {
    return this.toSession(await this.post('/v1/auth/verify-otp', { email, code }));
  },

  async resend({ email }) {
    return this.post('/v1/auth/resend-otp', { email });
  },

  async signIn({ email, password }) {
    return this.toSession(await this.post('/v1/auth/login', { email, password }));
  },

  async forgot({ email }) {
    return this.post('/v1/auth/forgot-password', { email });
  },

  async resetPassword({ email, code, password }) {
    return this.toSession(await this.post('/v1/auth/reset-password', { email, code, password }));
  },

  /** Best-effort. A sign-out that fails at the network must still sign the
   * person out locally — refusing to would trap them in an account they have
   * asked to leave. */
  async signOut(token) {
    if (!token || !String(token).startsWith('fyl_')) return;
    try { await this.post('/v1/auth/logout', {}, { token }); } catch { /* local sign-out stands */ }
  },

  /* ---------- shaping ---------- */

  /** The one place a server reply becomes the session object the app uses.
   *
   * `mode: 'email'` is what tells the rest of the app not to offer Drive
   * backup for this session. `expiresAt` is set far out because the server
   * token is long-lived and revocable server-side; the app re-checks by using
   * it, not by watching a clock.
   */
  toSession(data) {
    const u = data.user || {};
    return {
      name: u.name || (u.email || '').split('@')[0],
      email: u.email || '',
      sub: u.sub || '',
      picture: '',
      mode: 'email',
      token: { access_token: data.token, expiresAt: Date.now() + 89 * 24 * 60 * 60 * 1000 }
    };
  }
};
