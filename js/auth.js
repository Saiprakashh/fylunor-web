/* Fylunor — Google sign-in, by two different routes to the same place.
 *
 * WEB — Google Identity Services, implicit token client. The browser never sees
 *   a client secret, and the access token lives in memory only; a refresh is a
 *   silent re-request, not a stored long-lived credential.
 *
 * ANDROID SHELL — the native identity services, via a Capacitor plugin. Not a
 *   preference: Google refuses OAuth inside an embedded WebView and returns
 *   `disallowed_useragent`, because an app hosting a WebView can read what is
 *   typed into it. The GIS popup cannot work there whatever origin is
 *   authorised, so there is nothing to configure — it needs the other route.
 *
 * Both produce the same session object and the same `{ access_token, expiresAt }`
 * shape, so Drive, backup and the entitlement check never learn which ran. Every
 * difference between the two is contained in this file.
 *
 * Falls back to a clearly-labelled demo session when no client ID is configured,
 * so the app is still fully explorable before Google Cloud is set up.
 */

const GIS_SRC = 'https://accounts.google.com/gsi/client';

const Auth = {
  token: null,          // { access_token, expiresAt }
  tokenClient: null,
  gisReady: null,

  /* ---------- GIS script ---------- */
  loadGis() {
    if (this.gisReady) return this.gisReady;
    this.gisReady = new Promise((resolve, reject) => {
      if (window.google?.accounts?.oauth2) return resolve();
      const s = document.createElement('script');
      s.src = GIS_SRC;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('Could not reach Google. Check your connection.'));
      document.head.appendChild(s);
    });
    return this.gisReady;
  },

  get isLive() { return isConfigured(); },

  /** Inside the Capacitor shell, where Google will not allow OAuth at all. */
  get isNativeShell() { return Boolean(window.Capacitor?.isNativePlatform?.()); },

  get hasValidToken() {
    return Boolean(this.token && this.token.expiresAt > Date.now() + 30_000);
  },

  /* ---------- sign in ---------- */

  /**
   * Interactive sign-in. Resolves with { name, email, picture, mode }.
   * Rejects if the user closes the Google dialog or Google is unreachable.
   */
  async signIn({ silent = false } = {}) {
    if (!this.isLive) return this.demoSignIn();

    /* Google refuses OAuth inside an embedded WebView — "disallowed_useragent"
       — as a deliberate security policy, because an app hosting the WebView can
       read what is typed into it. So the shell cannot use the GIS popup at all,
       whatever origin is authorised, and goes through the native identity
       services instead. See docs/GOOGLE_SETUP.md. */
    if (this.isNativeShell) return this.nativeSignIn();

    await this.loadGis();
    const token = await this.requestToken({ silent });
    this.token = token;
    const profile = await this.fetchProfile(token.access_token);

    const session = {
      mode: 'google',
      name: (profile.given_name || profile.name || 'there').split(' ')[0],
      fullName: profile.name || null,
      email: profile.email || null,
      picture: profile.picture || null,
      sub: profile.sub || null
    };
    State.set({ session });
    return session;
  },

  /* ---------- native sign-in (Capacitor shell) ---------- */

  /** The plugin, or null when the shell was built without it. */
  get socialLogin() { return globalThis.Capacitor?.Plugins?.SocialLogin || null; },

  /**
   * Sign in through Android's own identity services.
   *
   * Produces exactly the same session and the same `{ access_token, expiresAt }`
   * token shape as the web path, so Drive, backup and the entitlement check
   * cannot tell which one ran — the difference stops here.
   *
   * The one that bites: on Android this returns a null accessToken unless API
   * scopes are asked for. Credential Manager will happily authenticate the user
   * and hand back an ID token alone, which is enough to know who they are and
   * useless for calling Drive. Drive scope is requested explicitly for that
   * reason, and a null token is reported rather than stored as if it worked.
   */
  async nativeSignIn() {
    const plugin = this.socialLogin;
    if (!plugin) {
      throw new Error(
        'This build of the Android app has no sign-in plugin. Sign in on the web, ' +
        'or install a build that includes it — everything else works offline here.'
      );
    }

    const scopes = `${FYLUNOR_CONFIG.profileScope} ${FYLUNOR_CONFIG.driveScope}`.split(/\s+/).filter(Boolean);

    try {
      /* Safe to call more than once; the plugin treats it as configuration.
         The web client id is correct here — Android passes it as the *server*
         client, and identifies the app itself by package name and signing
         certificate, which is why an Android OAuth client has to exist even
         though its id is never typed anywhere. */
      await plugin.initialize({ google: { webClientId: FYLUNOR_CONFIG.googleClientId } });

      /* `style: 'bottom'` picks Google's One Tap bottom sheet over the older
         full-screen "Choose an account" dialog. Both are drawn by Play
         Services and neither can be themed by us — this is the only say we
         have in how sign-in looks, and the sheet is the current treatment.
         `forcePrompt` keeps the chooser showing rather than silently
         auto-selecting the last account, which on a shared device would sign
         someone into the wrong workspace.

         The sheet has one failure the old dialog does not: with no Google
         account on the device it returns no credential instead of offering
         "Add another account". So a failure falls back to the standard UI
         rather than leaving the user with a button that does nothing. */
      const attempt = opts =>
        plugin.login({ provider: 'google', options: { scopes, forceRefreshToken: true, ...opts } });

      let res;
      try {
        res = await attempt({ style: 'bottom', forcePrompt: true });
      } catch (sheetErr) {
        console.warn('Google bottom sheet unavailable, falling back to the standard chooser', sheetErr);
        res = await attempt({});
      }
      const result = res?.result ?? res;
      const token = result?.accessToken?.token || null;

      if (!token) {
        throw new Error(
          'Google signed you in but did not grant access to Drive. Sign in again and ' +
          'allow Drive access, or use Fylunor in a browser to back up.'
        );
      }

      const expiresIn = Number(result.accessToken?.expires_in || result.accessToken?.expiresIn) || 3600;
      this.token = { access_token: token, expiresAt: Date.now() + expiresIn * 1000 };

      /* Prefer the profile the plugin already has; fall back to asking Google.
         One less round trip on a cold start, and it still works if the plugin
         returns only a token. */
      const p = result.profile || {};
      const profile = (p.email || p.name)
        ? { name: p.name, given_name: p.givenName, email: p.email, picture: p.imageUrl, sub: p.id }
        : await this.fetchProfile(token);

      const session = {
        mode: 'google',
        name: (profile.given_name || profile.name || 'there').split(' ')[0],
        fullName: profile.name || null,
        email: profile.email || null,
        picture: profile.picture || null,
        sub: profile.sub || null
      };
      State.set({ session });
      return session;
    } catch (err) {
      /* Cancelling is not a failure, and the plugin words it several ways. */
      const m = String(err?.message || err);
      if (/cancel|closed|abort|12501/i.test(m)) throw new Error('Sign-in cancelled');
      /* 10 is DEVELOPER_ERROR: the signing certificate does not match any
         Android OAuth client. It is the single most likely thing to be wrong
         here, and its default message says nothing at all. */
      if (/DEVELOPER_ERROR|\b10\b/.test(m)) {
        throw new Error(
          'Google rejected this build. Its signing certificate is not registered — ' +
          'add an Android OAuth client for com.lyvorianstudio.fylunor with this ' +
          "build's SHA-1. See docs/GOOGLE_SETUP.md."
        );
      }
      throw new Error(m || 'Sign-in failed');
    }
  },

  requestToken({ silent = false } = {}) {
    return new Promise((resolve, reject) => {
      this.tokenClient = google.accounts.oauth2.initTokenClient({
        client_id: FYLUNOR_CONFIG.googleClientId,
        scope: `${FYLUNOR_CONFIG.profileScope} ${FYLUNOR_CONFIG.driveScope}`,
        prompt: silent ? '' : 'consent',
        callback: res => {
          if (res.error) return reject(new Error(res.error_description || res.error));
          resolve({ access_token: res.access_token, expiresAt: Date.now() + (Number(res.expires_in) || 3600) * 1000 });
        },
        error_callback: err => reject(new Error(err?.type === 'popup_closed' ? 'Sign-in cancelled' : (err?.message || 'Sign-in failed')))
      });
      this.tokenClient.requestAccessToken();
    });
  },

  async fetchProfile(accessToken) {
    const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!r.ok) throw new Error('Could not read your Google profile.');
    return r.json();
  },

  /** A valid access token, re-requesting silently when the old one expired. */
  async accessToken() {
    /* An email account has nothing to do with Google. It used to fall through
       to Google's sign-in once the app had been closed and opened again. */
    if (State.user?.mode === 'email') {
      if (!this.hasValidToken) this.token = this.kept();
      return this.hasValidToken ? this.token.access_token : null;
    }
    if (!this.isLive) return null;
    if (this.hasValidToken) return this.token.access_token;

    /* An access token lasts about an hour, so this path runs far more often
       than sign-in does. Without a native branch, Drive backup in the shell
       would work until the first expiry and then fail for good. */
    /* The first token of a sitting is also the first chance to ask about Pro:
       at launch there is none, and getting one could put a chooser on screen. */
    if (this.isNativeShell) {
      const token = await this.nativeRefresh();
      if (token) Billing.once();
      return token;
    }

    await this.loadGis();
    this.token = await this.requestToken({ silent: true });
    Billing.once();
    return this.token.access_token;
  },

  /**
   * A fresh token in the shell, without another consent screen if avoidable.
   *
   * The plugin's own refresh is tried first; where it cannot (it rejects in
   * offline mode, and can simply have nothing cached) the fallback is a full
   * login, which Android usually completes silently for an account that has
   * already granted consent.
   */
  async nativeRefresh() {
    const plugin = this.socialLogin;
    if (!plugin) return null;
    try {
      const res = await plugin.refresh({ provider: 'google' });
      const token = (res?.result ?? res)?.accessToken?.token;
      if (token) {
        const expiresIn = Number((res?.result ?? res)?.accessToken?.expires_in) || 3600;
        this.token = { access_token: token, expiresAt: Date.now() + expiresIn * 1000 };
        return token;
      }
    } catch { /* fall through — a refusal here is expected, not exceptional */ }

    try {
      await this.nativeSignIn();
      return this.token?.access_token || null;
    } catch {
      /* Returning null rather than throwing: callers treat a missing token as
         "not signed in", and Backup already leaves the plan and the queue alone
         in that case. Throwing here would surface a sign-in dialog in the
         middle of an automatic backup. */
      return null;
    }
  },

  /* ---------- an email account's own token ----------
   *
   * Kept on the device, or closing the app would sign somebody out of the server
   * while the screen still showed them signed in. It opens no file and no Drive,
   * it can be ended from the server, and signing out removes it. */
  KEPT: 'fylunor.session.v1',
  keep(token) { this.token = token; try { localStorage.setItem(this.KEPT, JSON.stringify(token)); } catch { /* private mode: held until closed */ } },
  kept() { try { return JSON.parse(localStorage.getItem(this.KEPT)); } catch { return null; } },

  /** A token that can be had without putting anything on screen, or null. */
  async quietToken() {
    if (this.hasValidToken || State.user?.mode === 'email') return this.accessToken();
    return null;
  },

  /** Ask Google to forget that this account ever allowed Fylunor. Best effort:
   *  the account itself is already deleted by the time this is asked. */
  async giveBack(token) {
    try { await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', body: new URLSearchParams({ token }) }); } catch { /* offline, or already gone */ }
  },

  /* ---------- demo ---------- */
  demoSignIn() {
    const session = { mode: 'demo', name: 'Nani', fullName: 'Nani', email: 'demo@fylunor.local', picture: null };
    State.set({ session });
    return Promise.resolve(session);
  },

  guest() {
    State.signInGuest();
    return State.user;
  },

  async signOut() {
    if (this.token?.access_token && window.google?.accounts?.oauth2) {
      try { google.accounts.oauth2.revoke(this.token.access_token); } catch { /* already gone */ }
    }
    /* The shell keeps its own session in Android's account state; clearing ours
       alone would leave the next sign-in silently reusing the old account. */
    if (this.isNativeShell && this.socialLogin) {
      try { await this.socialLogin.logout({ provider: 'google' }); } catch { /* already out */ }
    }
    /* An email session is a row on the server. Not awaited: no connection must
       not keep somebody in an account they asked to leave. */
    Account.signOut((this.token || this.kept())?.access_token);
    this.token = null;
    try { localStorage.removeItem(this.KEPT); } catch { /* nothing kept */ }
    State.signOut();
  }
};
