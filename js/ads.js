/* Fylunor — advertising.
 *
 * AdMob is a native SDK. It does not exist in a browser, and there is no way to
 * make it exist in one. So this module has two halves:
 *
 *   native  — when running inside Capacitor with @capacitor-community/admob
 *             installed, it drives a real AdMob banner.
 *   web     — everywhere else it reserves the same space and draws a labelled
 *             placeholder, so the layout can be checked honestly. The
 *             placeholder always says what it is; it is never dressed up as a
 *             real ad, and no impression or revenue is implied.
 *
 * Placement rules live here rather than at each call site, because "where an ad
 * may appear" is a policy, not a detail of whichever screen is rendering.
 */

const Ads = {
  ready: false,
  visible: false,
  plugin: null,

  /* ---------- policy ----------
     Screens where a banner is allowed at all. Everything else — editors, the
     signature canvas, splash, onboarding, sign-in, permission prompts — is off
     limits: an ad next to someone's document or over a consent decision is not
     a placement, it is an ambush. */
  ALLOWED_TABS: ['home', 'files', 'tools', 'profile'],

  allowed() {
    if (State.isPro) return false;                    // Pro is the whole point
    if (App.screen !== 'app') return false;           // editors, splash, auth, signing
    if (!this.ALLOWED_TABS.includes(App.tab)) return false;
    if (Sheet.isOpen) return false;                   // never behind or over a sheet
    if (Dashboard.selecting) return false;            // the selection bar owns the bottom
    return true;
  },

  /* ---------- native ---------- */
  get isNative() {
    return Boolean(globalThis.Capacitor?.isNativePlatform?.() && globalThis.AdMob);
  },

  /* sync() is called from navigation, tab changes, sheet open/close and plan
     changes, so several can be in flight at once. Both the init promise and the
     sync queue are memoised: without them the `ready` and `visible` flags — set
     only after their awaits — let concurrent calls slip past the guards and fire
     duplicate initialize/showBanner calls at the SDK. */
  _initPromise: null,
  _queue: Promise.resolve(),

  init() {
    if (!this.isNative) return Promise.resolve();
    if (!this._initPromise) {
      this.plugin = globalThis.AdMob;
      this._initPromise = this.plugin.initialize({
        // Consent and tracking prompts are the app's responsibility, not the
        // ad SDK's to spring unannounced.
        initializeForTesting: FYLUNOR_CONFIG.admob.testMode
      }).then(() => { this.ready = true; })
        .catch(err => {
          console.warn('AdMob unavailable', err);
          this.ready = false;
          this._initPromise = null;      // let a later attempt retry
        });
    }
    return this._initPromise;
  },

  /** Bring the banner in line with the current screen and plan. */
  sync() {
    const want = this.allowed();
    // Only the native banner needs page padding: it is an OS overlay floating
    // above the content. The web placeholder is in the page and takes its own
    // space already.
    document.documentElement.classList.toggle('has-ad', want && this.isNative);

    if (!this.isNative) { this.visible = want; return Promise.resolve(); }

    // Queue rather than run: the last state asked for is the one that sticks.
    this._queue = this._queue.then(() => this._apply(this.allowed())).catch(() => {});
    return this._queue;
  },

  async _apply(want) {
    await this.init();
    if (!this.ready) return;
    try {
      if (want && !this.visible) {
        await this.plugin.showBanner({
          adId: FYLUNOR_CONFIG.admob.bannerId,
          adSize: 'ADAPTIVE_BANNER',
          position: 'BOTTOM_CENTER',
          margin: 0,
          isTesting: FYLUNOR_CONFIG.admob.testMode
        });
        this.visible = true;
      } else if (!want && this.visible) {
        await this.plugin.removeBanner();
        this.visible = false;
      }
    } catch (err) {
      // A failed ad must never break the app around it.
      console.warn('Banner failed', err);
      this.visible = false;
      document.documentElement.classList.remove('has-ad');
    }
  },

  /**
   * Markup for the in-page slot.
   *
   * Deliberately does NOT consult allowed(): this runs while the home body is
   * being built, which happens before the screen is switched, so App.screen
   * still names the previous screen and the slot would never be emitted. The
   * only questions answerable at render time are the plan and the platform —
   * and they are the only ones that matter, because this markup lives inside
   * the home body, which is only ever shown on the app screen anyway.
   *
   * Native builds get nothing here: the real banner is an OS overlay, and the
   * space for it is reserved by the `has-ad` class instead.
   */
  slot() {
    if (State.isPro || this.isNative) return '';
    return `
      <div class="ad-slot" role="note">
        <span class="ad-tag">Ad placeholder</span>
        <span class="ad-note">A real banner appears here in the Android and iOS builds.
          Never inside an editor, and never for Pro.</span>
      </div>`;
  }
};
