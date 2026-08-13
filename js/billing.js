/* Fylunor — billing.
 *
 * Nothing here can take money, and it says so rather than pretending. What it
 * does do is make sure that when billing DOES arrive, it slots into one place
 * instead of being retrofitted across a dozen `State.isPro` checks.
 *
 * The important thing it fixes today: until now the app knew *that* it was Pro
 * and not *why*. A local switch meant for testing set exactly the same flag a
 * real purchase eventually would, so there was no way to tell a tester from a
 * subscriber — and no way for a future entitlement check to know what it may
 * safely overwrite. Every plan change now records its provenance:
 *
 *   'testing'  — the local switch. Free, local to this device, never a purchase.
 *   'play'     — a subscription the entitlement server confirmed with Play.
 *   'razorpay' — a subscription the server confirmed with Razorpay, bought on
 *                the web. Both are set from what the SERVER reports, never from
 *                which code path happened to run — a web subscriber told they
 *                hold a Play subscription would look for it in the wrong place.
 *
 * Two of the four original blockers are gone. The Android shell exists, and the
 * entitlement server is written, tested and deployed — so the verification path
 * is now real code rather than a promise: grantFrom() posts the purchase token
 * to POST /v1/entitlement/play, and the server asks Play whether it is genuine.
 *
 * The plugin is in now too: cordova-plugin-purchase 13 in
 * projects/fylunor-android, which brings com.android.billingclient 9. It is a
 * Cordova plugin bridged by Capacitor, so it exposes a global `CdvPurchase` and
 * NOT a Capacitor plugin object — detection that looked for
 * `Capacitor.Plugins.Purchases` would have reported "not installed" forever.
 *
 * What is still missing:
 *
 *   1. The app and its two subscription products do not exist in Play Console.
 *      Their IDs are fixed below and are load-bearing strings — the store is
 *      asked for them by exact value, so the console must match them letter for
 *      letter. Until they exist, Play returns no product and purchase() says so.
 *
 * There are two stores, because there have to be. Google Play cannot sell to a
 * browser, and Play's rules stop us selling anything else inside the Android
 * app — so it is Play on Android, Razorpay on the web, and the entitlement
 * server is the one place that knows which of them was actually paid. Both end
 * at the same question: does the server say this account is Pro?
 *
 * Neither purchase path has been run for real. Play needs a device, a licence
 * tester account and console products; Razorpay needs live keys. What has been
 * checked is every branch around both, against stubs.
 *
 * The client never decides an entitlement, on either path. It hands over a
 * purchase token or a subscription id and the server decides, because an
 * entitlement the client grants itself is a suggestion, not a fact. Anything
 * still missing is refused by name — the same way Drive, AdMob and the Vault
 * behave when their prerequisites are absent: refuse plainly, explain, change
 * nothing.
 */

/* Provenances that mean somebody actually paid — as opposed to the local
   testing switch, which the server must never overwrite. */
const PURCHASED_SOURCES = ['play', 'razorpay'];

const BILLING_PRODUCTS = {
  monthly: 'fylunor.pro.monthly',
  yearly: 'fylunor.pro.yearly'
};

const Billing = {
  PRODUCTS: BILLING_PRODUCTS,
  _ready: null,
  _settle: null,
  _checkoutJs: null,

  /** Where we are running. Play Billing exists only in the native shell. */
  get platform() {
    return (window.Capacitor?.isNativePlatform?.()) ? 'android' : 'web';
  },

  /**
   * The store, if the Play Billing plugin is in this build.
   *
   * cordova-plugin-purchase exposes a global `CdvPurchase`, not a Capacitor
   * plugin object — it is a Cordova plugin bridged by Capacitor. Detection used
   * to look for `Capacitor.Plugins.Purchases`, which this plugin never defines,
   * so it would have reported "not installed" forever.
   */
  get plugin() { return window.CdvPurchase?.store || null; },

  get api() { return window.CdvPurchase || null; },

  /**
   * Everything that would have to be true to sell something, each with the
   * reason it is not. Returned as a list rather than a boolean so the screen can
   * say which step is missing instead of a shrug.
   */
  blockers() {
    const out = [];
    if (this.platform !== 'android') {
      out.push('Fylunor is running as a web app, and Google Play only sells from the Android app — buy on the web instead');
    } else if (!this.plugin) {
      out.push('the Play Billing plugin is not installed in this build');
    }
    if (!FYLUNOR_CONFIG.billing?.entitlementUrl) {
      out.push('there is no entitlement server configured, so no purchase can be verified');
    }
    return out;
  },

  get available() { return this.blockers().length === 0; },

  /**
   * Register the products and connect to Play. Once only — initialize() is not
   * idempotent, and a second call while the first is in flight double-registers
   * the listeners, which would send every purchase to the server twice.
   */
  ready() {
    if (this._ready) return this._ready;
    const store = this.plugin;
    if (!store) return Promise.reject(new Error('the Play Billing plugin is not installed in this build'));

    this._ready = (async () => {
      const { ProductType, Platform } = this.api;
      store.register(Object.values(BILLING_PRODUCTS).map(id => ({
        id, type: ProductType.PAID_SUBSCRIPTION, platform: Platform.GOOGLE_PLAY
      })));

      /* Approval is where a purchase actually lands — including one that
         completed while the app was closed, or was made on another device. It
         is deliberately NOT handled only inside purchase(). */
      store.when().approved(t => this.onApproved(t));

      const errs = await store.initialize([Platform.GOOGLE_PLAY]);
      if (errs?.length) console.warn('Play Billing reported problems on connect', errs);
      return store;
    })().catch(err => { this._ready = null; throw err; });

    return this._ready;
  },

  /**
   * A purchase Play considers approved. Verify it with the server, and only
   * finish it once the server has recorded the grant — finishing first would
   * tell Play we are done with a purchase we might never have banked.
   */
  async onApproved(transaction) {
    try {
      const out = await this.grantFrom(transaction);
      await transaction.finish();
      this._settle?.resolve?.(out);
    } catch (err) {
      this._settle?.reject?.(err);
      console.warn('Could not bank an approved purchase', err);
    } finally {
      this._settle = null;
    }
  },

  /** Prices always come from the store. A price computed locally is a guess. */
  async products() {
    if (!this.available) return [];
    try {
      const store = await this.ready();
      await store.update();
      const { Platform } = this.api;
      return Object.values(BILLING_PRODUCTS)
        .map(id => store.get(id, Platform.GOOGLE_PLAY))
        .filter(Boolean);
    } catch (err) {
      console.warn('Could not read products from the store', err);
      return [];
    }
  },

  /**
   * Refuses while anything above is unresolved. Deliberately does NOT fall back
   * to setting the plan locally — a purchase that cannot be verified must not
   * become an entitlement, or the paid tier is decoration.
   *
   * Ordering is asynchronous in two stages: order() returns once Play's sheet is
   * done with, and the purchase itself arrives later on the approved event. The
   * promise below is what joins them, so a caller can await one thing.
   */
  async purchase(productId) {
    const blockers = this.blockers();
    if (blockers.length) {
      throw new Error(`Purchases are not available yet: ${blockers.join('; ')}.`);
    }
    if (!Object.values(BILLING_PRODUCTS).includes(productId)) {
      throw new Error('unknown product');
    }

    const store = await this.ready();
    await store.update();
    const { Platform } = this.api;
    const product = store.get(productId, Platform.GOOGLE_PLAY);
    if (!product) throw new Error('Google Play does not have that subscription yet.');
    const offer = product.getOffer();
    if (!offer) throw new Error('That subscription has no price set in Google Play yet.');

    const settled = new Promise((resolve, reject) => { this._settle = { resolve, reject }; });
    const err = await store.order(offer);
    if (err) {
      this._settle = null;
      // Cancelling is not a failure worth an alarming message.
      throw new Error(/cancel/i.test(err.message || '') ? 'Purchase cancelled.' : (err.message || 'the purchase did not complete'));
    }
    return settled;
  },

  /**
   * Ask Play what this account already owns. Anything it returns arrives on the
   * approved event and is verified the same way a fresh purchase is.
   */
  async restore() {
    if (!this.available) throw new Error(this.blockers().join('; '));
    const store = await this.ready();
    const err = await store.restorePurchases();
    if (err) throw new Error(err.message || 'could not reach Google Play');
    return { restored: true };
  },

  /**
   * The purchase token out of whatever shape the plugin returned.
   *
   * Written defensively on purpose: no Play Billing plugin is installed yet, so
   * the exact field name is not yet a settled fact. Guessing wrong must fail
   * loudly here rather than silently posting `undefined` and having the server
   * reject it with a message about a missing field the user cannot act on.
   */
  tokenOf(receipt) {
    const r = receipt || {};
    const t = r.purchaseToken || r.token
           // cordova-plugin-purchase: the Play token lives on the native purchase
           || r.nativePurchase?.purchaseToken
           || r.parentReceipt?.purchaseToken
           || r.transaction?.purchaseToken || r.purchase?.purchaseToken
           || (Array.isArray(r.purchases) ? r.purchases.find(p => p?.purchaseToken)?.purchaseToken : null);
    return typeof t === 'string' && t.trim() ? t.trim() : null;
  },

  /**
   * Turn a store receipt into an entitlement, by asking the server to check it.
   *
   * The client never decides this. It sends the purchase token and nothing
   * else — not the product, not the price, not who it thinks it is. Identity
   * comes from the bearer token the server verifies for itself, because a body
   * that named its own account would let anyone entitle anyone.
   *
   * Anything short of the server agreeing leaves the plan exactly as it was.
   */
  async grantFrom(receipt) {
    const base = FYLUNOR_CONFIG.billing?.entitlementUrl;
    if (!base) throw new Error('Purchase verification is not configured, so this purchase was not accepted.');

    const purchaseToken = this.tokenOf(receipt);
    if (!purchaseToken) {
      throw new Error('The store did not return a purchase token, so nothing could be verified.');
    }

    let token = null;
    try { token = await Auth.accessToken(); } catch { /* handled below */ }
    if (!token) {
      /* Deliberately not a local grant. The subscription belongs to an account,
         and without knowing which one there is nothing to attach it to. */
      throw new Error('Sign in to Google to finish this purchase — a subscription is tied to your account, not to this device.');
    }

    let res, ent;
    try {
      res = await fetch(`${base.replace(/\/$/, '')}/v1/entitlement/play`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ purchaseToken })
      });
      ent = await res.json().catch(() => null);
    } catch (err) {
      throw new Error(`Could not reach the server to confirm the purchase (${err.message || 'network error'}). If you were charged, it will appear once you are back online.`);
    }

    if (!res.ok) {
      throw new Error(ent?.error
        ? `The purchase was not accepted: ${ent.error}`
        : `The purchase could not be confirmed (server returned ${res.status}).`);
    }

    this.apply(ent);
    return { plan: State.data.plan, expiresAt: ent?.expiresAt ?? null, productId: ent?.productId ?? null };
  },

  /**
   * Apply an entitlement the server returned.
   *
   * Shared by the purchase path and the periodic check so both agree on two
   * rules: the server may only take back what the server granted, and a plan
   * switched on for testing is never overwritten — that affordance has to keep
   * working after billing exists, or Pro cannot be exercised without buying it.
   */
  apply(ent) {
    if (ent?.plan === 'pro') {
      /* Take the provenance from the server, not from which code path we are
         standing in. A web subscriber told they hold a Google Play subscription
         would be sent to the wrong place to cancel it. */
      const from = PURCHASED_SOURCES.includes(ent.source) ? ent.source : 'play';
      this.setPlan('pro', from);
    } else if (PURCHASED_SOURCES.includes(this.source())) {
      // Only a subscription the server granted may be taken back by the server.
      this.setPlan('free');
    }
    return State.data.plan;
  },

  /* ---------- the web store (Razorpay) ----------
   *
   * Google Play cannot sell to a browser, and Play's own rules stop us selling
   * anything but Play Billing inside the Android app. So the web has its own
   * store, and the server is the single place that knows which of the two — if
   * either — has actually been paid.
   *
   * The client's part is deliberately small: ask the server to start a
   * subscription, hand the id to Razorpay's widget, then wait for the server to
   * say it happened. The grant arrives by webhook, never from this page.
   */

  get webStore() {
    return this.platform === 'web' && Boolean(FYLUNOR_CONFIG.billing?.entitlementUrl);
  },

  /** Load Razorpay's widget, once, and only when someone actually buys. */
  loadCheckout() {
    if (window.Razorpay) return Promise.resolve(window.Razorpay);
    if (this._checkoutJs) return this._checkoutJs;

    this._checkoutJs = new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = 'https://checkout.razorpay.com/v1/checkout.js';
      el.async = true;
      el.onload = () => window.Razorpay ? resolve(window.Razorpay) : reject(new Error('the payment window did not load'));
      el.onerror = () => reject(new Error('could not load the payment window — check your connection'));
      document.head.appendChild(el);
    }).catch(err => { this._checkoutJs = null; throw err; });

    return this._checkoutJs;
  },

  /**
   * Buy Pro in a browser.
   *
   * Resolves once the server confirms, which is a moment behind the payment
   * because the grant comes from Razorpay's webhook. If the payment succeeded
   * and the confirmation has not landed yet, that is reported as pending — NOT
   * as a failure. Telling someone their payment failed when it did not is the
   * worst thing this function could do.
   */
  async purchaseWeb(plan) {
    if (!this.webStore) throw new Error('Buying on the web is not configured.');
    if (!['monthly', 'yearly'].includes(plan)) throw new Error('unknown plan');

    let token = null;
    try { token = await Auth.accessToken(); } catch { /* handled below */ }
    if (!token) throw new Error('Sign in with Google first — a subscription is tied to your account, not to this browser.');

    const base = FYLUNOR_CONFIG.billing.entitlementUrl.replace(/\/$/, '');
    const res = await fetch(`${base}/v1/checkout/razorpay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ plan })
    });
    const started = await res.json().catch(() => null);
    if (!res.ok) throw new Error(started?.error || `Could not start the purchase (server returned ${res.status}).`);

    const Razorpay = await this.loadCheckout();

    const paid = await new Promise((resolve, reject) => {
      const rzp = new Razorpay({
        key: started.keyId,                 // public key id; the secret stays on the server
        subscription_id: started.subscriptionId,
        name: 'Fylunor',
        description: plan === 'yearly' ? 'Fylunor Pro — yearly' : 'Fylunor Pro — monthly',
        prefill: { email: State.data.session?.email || '' },
        theme: { color: '#6A625A' },
        handler: () => resolve(true),
        modal: { ondismiss: () => reject(new Error('Purchase cancelled.')) }
      });
      rzp.on?.('payment.failed', r => reject(new Error(r?.error?.description || 'The payment did not go through.')));
      rzp.open();
    });
    if (!paid) throw new Error('The payment did not complete.');

    return this.awaitEntitlement();
  },

  /**
   * Wait for the webhook to catch up.
   *
   * Bounded, because a page cannot wait forever — and running out of patience
   * is reported as "not confirmed yet", which is what it is. The subscription
   * is real either way; the next launch will pick it up.
   */
  async awaitEntitlement({ tries = 10, gap = 2000 } = {}) {
    for (let i = 0; i < tries; i++) {
      const r = await this.refresh();
      if (r.checked && State.isPro) return { plan: 'pro', confirmed: true, expiresAt: r.expiresAt ?? null };
      await new Promise(done => setTimeout(done, gap));
    }
    return {
      plan: State.data.plan,
      confirmed: false,
      message: 'Your payment went through. Confirmation is taking a moment — Pro will be on next time you open Fylunor.'
    };
  },

  /* ---------- the server ---------- */

  /**
   * Ask the entitlement server what this account is entitled to.
   *
   * The server is the authority for a real subscription, and this deliberately
   * does NOT overwrite a plan that was switched on for testing: the testing
   * affordance has to keep working after the server exists, or there is no way
   * to exercise Pro without buying it. A 'play' plan tracks the server exactly,
   * including downgrades; a 'testing' one is left alone.
   */
  async refresh() {
    const base = FYLUNOR_CONFIG.billing?.entitlementUrl;
    if (!base) return { checked: false, reason: 'no entitlement server configured' };

    let token = null;
    try { token = await Auth.accessToken(); } catch { /* not signed in */ }
    if (!token) return { checked: false, reason: 'not signed in to Google' };

    let ent;
    try {
      const res = await fetch(`${base.replace(/\/$/, '')}/v1/entitlement`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) return { checked: false, reason: `the entitlement server returned ${res.status}` };
      ent = await res.json();
    } catch (err) {
      /* Offline, or the server is down. Leave the plan exactly as it is —
         taking Pro away because we could not reach a server would punish a
         subscriber for our outage. */
      return { checked: false, reason: err.message || 'could not reach the entitlement server' };
    }

    // Same rule as a fresh purchase — see apply().
    this.apply(ent);
    return { checked: true, plan: State.data.plan, expiresAt: ent.expiresAt ?? null };
  },

  /* ---------- provenance ---------- */

  /** How this device came to think it is Pro. */
  source() { return State.data.planSource || (State.isPro ? 'testing' : null); },

  isTesting() { return State.isPro && this.source() === 'testing'; },

  /**
   * The only place the plan is set. Provenance is required, so a caller cannot
   * quietly grant Pro without saying where it came from.
   */
  setPlan(plan, source) {
    if (plan === 'pro' && source !== 'testing' && !PURCHASED_SOURCES.includes(source)) {
      throw new Error('a Pro plan needs a provenance');
    }
    State.set({ plan, planSource: plan === 'pro' ? source : null });
    return State.data.plan;
  },

  /** One line for the Pro screen, honest about which of the two this is. */
  describe() {
    if (!State.isPro) return 'Free plan';
    // Where to cancel differs by store, so saying which one is not cosmetic.
    if (this.source() === 'play') return 'Fylunor Pro — active Google Play subscription';
    if (this.source() === 'razorpay') return 'Fylunor Pro — active subscription, bought on the web';
    return 'Fylunor Pro — switched on for testing on this device. Not a purchase, and nothing has been charged.';
  }
};
