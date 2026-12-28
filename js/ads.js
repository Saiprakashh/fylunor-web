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
  privacyOptions: false,     // true where the law gives people a way back to their choice
  _state: 'none',            // what the SDK holds: none | shown | hidden
  _retryAt: 0,
  _full: {},                 // tallest viewport seen per width, to tell a keyboard from a rotation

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
    if (Dashboard.selecting) return false;            // the selection bar owns the bottom
    return true;
  },

  /** Something is over the page for a moment. The banner is an OS view drawn
   * above the whole WebView, so it would sit on top of all of these. Its space is
   * kept, or the page behind would jump each time a sheet opened. The keyboard is
   * the exception: it has already moved everything and the room is needed. */
  covered() { return Sheet.isOpen || Boolean(FormHand.el) || Boolean(ScanIn.on || ScanSheet.on) || Tour.running || this.keyboardUp(); },

  keyboardUp() {
    const vv = window.visualViewport;
    if (!vv) return false;
    const full = this._full[innerWidth] = Math.max(this._full[innerWidth] || 0, vv.height);
    return vv.height < full - 120;
  },

  /* ---------- native ----------
     🔴 Capacitor.Plugins.AdMob, not a global AdMob. There is no bundler here to
     create that global, and while this looked for it the banner never appeared
     and the installed app showed the web placeholder to every free user. */
  get onPhone() { return Boolean(globalThis.Capacitor?.isNativePlatform?.()); },
  get plugin() { return (this.onPhone && globalThis.Capacitor.Plugins?.AdMob) || null; },
  get isNative() { return Boolean(this.plugin); },

  /* sync() is called from navigation, tab changes, sheet open/close and plan
     changes, so several can be in flight at once. Both the init promise and the
     sync queue are memoised: without them, flags set only after an await let
     concurrent calls slip past the guards and fire duplicates at the SDK. */
  _initPromise: null,
  _queue: Promise.resolve(),

  init() {
    if (!this._initPromise) {
      this._initPromise = this._start().catch(err => {
        console.warn('AdMob unavailable', err);
        this._initPromise = null;        // let a later attempt retry
        this._retryAt = Date.now() + 60000;
      });
    }
    return this._initPromise;
  },

  async _start() {
    if (!await this.consent()) {
      this._initPromise = null;
      this._retryAt = Date.now() + 60000;
      return;
    }
    await this.plugin.initialize({ initializeForTesting: FYLUNOR_CONFIG.admob.testMode });
    await this.plugin.addListener('bannerAdSizeChanged', ({ height }) => {
      // Hiding reports 0 as well. That is not a new size, so it is ignored.
      if (height > 0) { localStorage.setItem('fylunor.adHeight', height); this.reserve(); }
    });
    await this.plugin.addListener('bannerAdFailedToLoad', () => {
      // The SDK has already destroyed its view. Give the space back.
      this._state = 'none';
      this._retryAt = Date.now() + 60000;
      this.reserve();
    });
    this.ready = true;
  },

  /** Google's consent check, which must come before any ad request. It only
   * shows a form where the law asks for one (EEA, UK, Switzerland), using the
   * message published in the AdMob console.
   *
   * No answer means no ads. The exception is test mode, where the public test
   * app has no message to find and the ads are not real. */
  async consent() {
    const test = FYLUNOR_CONFIG.admob.testMode;
    try {
      let info = await this.plugin.requestConsentInfo();
      if (info.status === 'REQUIRED' && info.isConsentFormAvailable) info = await this.plugin.showConsentForm();
      this.privacyOptions = info.privacyOptionsRequirementStatus === 'REQUIRED';
      if (this.privacyOptions) App.refresh();
      return info.canRequestAds || test;
    } catch (err) {
      console.warn('Ad consent could not be checked', err);
      return test;
    }
  },

  async changePrivacy() {
    try { await this.plugin.showPrivacyOptionsForm(); }
    catch { toast('Ad choices could not be opened. Try again when you are online.'); }
  },

  /** Lift the navigation bar clear of the banner. Done when the ad is asked for,
   * not when it lands: a bar that moves later moves the ad under a finger that
   * was aiming at a tab. */
  reserve() {
    const on = this.isNative && this.ready && this._state !== 'none' && this.allowed() && !this.keyboardUp();
    const root = document.documentElement;
    root.classList.toggle('has-ad', on);
    root.style.setProperty('--ad-h', `${on ? Number(localStorage.getItem('fylunor.adHeight')) || 60 : 0}px`);
  },

  /** Bring the banner in line with the current screen and plan. */
  sync() {
    if (!this.isNative) return Promise.resolve();
    this.reserve();
    // Queue rather than run: the last state asked for is the one that sticks.
    this._queue = this._queue.then(() => this._apply()).catch(err => console.warn('Banner failed', err));
    return this._queue;
  },

  async _apply() {
    const want = () => this.allowed() && !this.covered();

    if (State.isPro) {
      if (this._state !== 'none') { this._state = 'none'; await this.plugin.removeBanner(); }
      return this.reserve();
    }
    if (!want()) {
      // Hidden, not removed: removing would request a fresh ad after every sheet.
      if (this._state === 'shown') { this._state = 'hidden'; await this.plugin.hideBanner(); }
      return;
    }
    if (this._state === 'hidden') { this._state = 'shown'; return this.plugin.resumeBanner(); }
    if (this._state === 'shown' || Date.now() < this._retryAt) return;

    if (!this.ready) {
      await this.init();
      if (!this.ready || !want()) return;     // the consent form may have taken a while
    }
    this._state = 'shown';
    this.reserve();
    await this.plugin.showBanner({
      adId: FYLUNOR_CONFIG.admob.bannerId,
      adSize: 'ADAPTIVE_BANNER',
      position: 'BOTTOM_CENTER',
      margin: 0,
      isTesting: FYLUNOR_CONFIG.admob.testMode
    }).catch(err => { this._state = 'none'; this._retryAt = Date.now() + 60000; this.reserve(); throw err; });
  },

  watch() {
    if (!this.isNative) return;
    window.visualViewport?.addEventListener('resize', () => this.sync());
    // A banner is as wide as the phone was when it was asked for. Turned, it is asked for again.
    let wide = innerWidth, wait; addEventListener('resize', () => {
      if (Math.abs(innerWidth - wide) < 80) return; wide = innerWidth; clearTimeout(wait);
      wait = setTimeout(() => { this._queue = this._queue.then(async () => { if (this._state === 'none') return; this._state = 'none'; await this.plugin.removeBanner(); }).catch(err => console.warn('Banner failed', err)); this.sync(); }, 500);
    });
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
    if (State.isPro || this.onPhone) return '';
    return `
      <div class="ad-slot" role="note">
        <span class="ad-tag">Ad placeholder</span>
        <span class="ad-note">A real banner appears here in the Android and iOS builds.
          Never inside an editor, and never for Pro.</span>
      </div>`;
  }
};
