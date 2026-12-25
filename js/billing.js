/* Fylunor — billing.
 *
 * ONE STORE, BOTH PLATFORMS: Razorpay, on the web and inside the Android app.
 *
 * Play Billing was implemented and then deliberately removed. The reasoning,
 * recorded so it is not quietly reversed by someone assuming an oversight:
 * India's Competition Commission barred Google in 2022 from requiring Play's
 * billing system, and from imposing anti-steering terms, on developers serving
 * Indian users. Fylunor's market is India. Play takes 15%, Razorpay about 2%,
 * and on a Rs 149 subscription that gap is most of the margin.
 *
 * THE EXEMPTION IS JURISDICTIONAL, NOT UNIVERSAL. If Fylunor is ever sold to
 * users outside India through Play, this has to be revisited rather than
 * inherited — selling digital goods in a Play-distributed app by other means is
 * a policy violation elsewhere, and the penalty is removal, not a warning.
 *
 * Every plan change records its provenance, because the app used to know *that*
 * it was Pro and not *why* — a local testing switch set the same flag a real
 * purchase would:
 *
 *   'testing'  — the local switch. Free, local to this device, never a purchase.
 *   'razorpay' — a subscription the entitlement server confirmed with Razorpay.
 *   'play'     — a legacy Play subscription. No longer sold, still honoured:
 *                the server can still report one, and refusing to recognise an
 *                entitlement somebody paid for would be theft by tidiness.
 *
 * The provenance comes from what the SERVER reports, never from which code path
 * happened to run.
 *
 * THE CLIENT NEVER DECIDES AN ENTITLEMENT. It asks the server to start a
 * subscription, hands the id to Razorpay's widget, and then asks the server
 * whether the account is Pro. The grant arrives by webhook. An entitlement the
 * client grants itself is a suggestion, not a fact.
 *
 * Anything missing is refused by name — the same way Drive, AdMob and the Vault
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
  _settle: null,
  _checkoutJs: null,

  /** Where we are running. Kept for diagnostics and copy, not for gating. */
  get platform() {
    return (window.Capacitor?.isNativePlatform?.()) ? 'android' : 'web';
  },

  /**
   * Everything that would have to be true to sell something, each with the
   * reason it is not. A list rather than a boolean so the screen can say which
   * step is missing instead of shrugging.
   */
  blockers() {
    const out = [];
    if (!FYLUNOR_CONFIG.billing?.entitlementUrl) {
      out.push('there is no entitlement server configured, so no purchase can be verified');
    }
    return out;
  },

  get available() { return this.blockers().length === 0; },

  /* ---------- the store (Razorpay) ----------
   *
   * ONE STORE, BOTH PLATFORMS. Play Billing was removed deliberately: the CCI's
   * 2022 order bars Google from requiring Play's billing system, or from
   * imposing anti-steering terms, on developers serving users in India — which
   * is this app's market. Razorpay costs about 2% where Play costs 15%, and on
   * a Rs 149 subscription that difference is most of the margin.
   *
   * If Fylunor is ever sold outside India, this decision has to be revisited
   * rather than inherited: the exemption is jurisdictional, not universal.
   *
   * The client's part is deliberately small: ask the server to start a
   * subscription, hand the id to Razorpay's widget, then wait for the server to
   * say it happened. The grant arrives by webhook, never from this page.
   */

  get webStore() {
    return Boolean(FYLUNOR_CONFIG.billing?.entitlementUrl);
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
  /* What may be offered, as the SERVER sees it.
   *
   * Cached for this run only. Never persisted: a promo read back from a
   * previous session would go on advertising a price that has since ended, and
   * a launch offer is exactly the thing that ends. Null means "no offers", and
   * so does any failure — an offer that cannot be confirmed is not shown. */
  _offers: null,

  async offers() {
    if (this._offers) return this._offers;
    if (!this.webStore) return { trialDays: 0, promo: null };
    try {
      const base = FYLUNOR_CONFIG.billing.entitlementUrl.replace(/\/$/, '');
      const res = await fetch(`${base}/v1/offers`);
      if (!res.ok) throw new Error(String(res.status));
      const body = await res.json();
      this._offers = {
        trialDays: Number(body?.trialDays) > 0 ? Number(body.trialDays) : 0,
        /* A promo needs BOTH a price and something to sell. Half of one is not
           an offer, it is a blank space where a price should be. */
        promo: body?.promo?.amount > 0 && body?.promo?.plan
          ? { amount: Number(body.promo.amount), endsAt: body.promo.endsAt || null }
          : null
      };
    } catch {
      this._offers = { trialDays: 0, promo: null };
    }
    return this._offers;
  },

  /** The date the first charge lands, given a trial that starts today. */
  firstChargeOn(days) {
    const d = new Date();
    d.setDate(d.getDate() + Number(days || 0));
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  },

  async purchaseWeb(plan) {
    if (!this.webStore) throw new Error('Buying on the web is not configured.');
    if (!['monthly', 'yearly', 'promo'].includes(plan)) throw new Error('unknown plan');

    let token = null;
    try { token = await Auth.accessToken(); } catch { /* handled below */ }
    if (!token) throw new Error('Sign in first. A subscription is tied to your account, not to this device.');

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
        description: plan === 'monthly' ? 'Fylunor Pro — monthly' : 'Fylunor Pro — yearly',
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
  async refresh({ quiet = false } = {}) {
    const base = FYLUNOR_CONFIG.billing?.entitlementUrl;
    if (!base) return { checked: false, reason: 'no entitlement server configured' };

    let token = null;
    try { token = await (quiet ? Auth.quietToken() : Auth.accessToken()); } catch { /* not signed in */ }
    if (!token) return { checked: false, reason: 'not signed in' };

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

  /**
   * Apply an entitlement the server returned.
   *
   * Two rules: the server may only take back what the server granted, and a plan
   * switched on for testing is never overwritten. Where it was bought comes from
   * the server too, because that decides where it can be cancelled.
   */
  apply(ent) {
    if (ent?.plan === 'pro') {
      this.setPlan('pro', PURCHASED_SOURCES.includes(ent.source) ? ent.source : 'play');
      State.set({ planEnds: ent.expiresAt || null, planRenews: ent.autoRenewing !== false });
    } else if (PURCHASED_SOURCES.includes(this.source())) {
      this.setPlan('free');
    }
    return State.data.plan;
  },

  /**
   * On opening the app. A cancelled Pro whose paid time is over ends here, with
   * or without a connection, because its last day was already known. One that
   * renews is left to the server: being offline must not end it.
   */
  launch() {
    if (PURCHASED_SOURCES.includes(this.source()) && State.data.planRenews === false
        && State.data.planEnds && State.data.planEnds < Date.now()) this.setPlan('free');
    this.refresh({ quiet: true }).then(r => { if (r.checked && App.screen === 'app') App.refresh(); })
      .catch(err => console.warn('Could not check the plan', err));
  },

  /** Asked once in a sitting, when a token turns up for some other reason. */
  once() {
    if (this._asked) return;
    this._asked = true;
    this.refresh({ quiet: true }).then(r => { if (r.checked && App.screen === 'app') App.refresh(); }).catch(() => {});
  },

  /** The last day already paid for, in words, or ''. */
  endsOn() {
    return State.data.planEnds ? new Date(State.data.planEnds).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  },

  /** Can it be cancelled here? Not when it was bought in Google Play, and not
   *  when nothing more will be charged. */
  get canCancel() { return State.isPro && this.source() === 'razorpay' && State.data.planRenews !== false; },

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
    State.set({ plan, planSource: plan === 'pro' ? source : null, planEnds: null, planRenews: null });
    return State.data.plan;
  },

  /** One line for the Pro screen, honest about which of the two this is. */
  describe() {
    if (!State.isPro) return 'Free plan';
    // Where to cancel differs by store, so saying which one is not cosmetic.
    if (this.source() === 'play') return 'Fylunor Pro — active Google Play subscription';
    const on = this.endsOn();
    if (this.source() === 'razorpay') return State.data.planRenews === false
      ? `Fylunor Pro${on ? ` until ${on}` : ''}. It will not renew, and nothing more is charged.`
      : `Fylunor Pro is active.${on ? ` The next payment is on ${on}.` : ''}`;
    return 'Fylunor Pro — switched on for testing on this device. Not a purchase, and nothing has been charged.';
  }
};
