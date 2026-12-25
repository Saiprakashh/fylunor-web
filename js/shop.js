/* Fylunor: buying Pro.
 *
 * ONE PANEL, TWO SHOPS. In the Android app Pro is sold by Google Play and by
 * nobody else: Google's rules for apps in its store. On the web it is sold
 * through Razorpay. The panel looks the same; the price, the words about
 * renewing and the payment window come from whichever shop it is.
 *
 * ON ANDROID EVERY PRICE COMES FROM GOOGLE. Google sets the currency and can
 * charge a different amount than the web does, so nothing from PRICING may
 * appear there.
 *
 * NOTHING IS OFFERED THAT CANNOT BE HONOURED. Before showing a price the panel
 * asks our server whether it can check a purchase with Google, and before the
 * payment window opens it asks who this account is. If either fails nobody is
 * asked for money. After a payment, "failed" is never said: a purchase Google
 * has taken is offered to the server again at every launch until it is in.
 */
const PlayStore = {
  PAGE: 'https://play.google.com/store/account/subscriptions',
  plans: [],
  elsewhere: false,     // Google Play has Pro on this phone, for another account
  unpaid: false,        // a purchase whose payment Google is still waiting for
  _away: false,

  get plugin() { return Billing.onPlay ? window.Capacitor?.Plugins?.PlayBilling || null : null; },

  /** Listen for a purchase that finishes later, such as one paid in cash. */
  listen() {
    this.plugin?.addListener?.('purchases', () => this.news());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || !this._away) return;
      this._away = false;
      this.news({ fresh: true });
    });
  },

  async news({ fresh = false } = {}) {
    const was = State.isPro;
    const r = await Billing.refresh({ quiet: true, fresh }).catch(() => null);
    if (!r?.checked) return;
    if (App.screen === 'app') App.refresh();
    Ads.sync();
    if (document.querySelector('[data-pro-sheet]')) ProFlow.settings();
    if (!was && State.isPro) toast('Fylunor Pro is on. Thank you.');
  },

  /* ---------- what is for sale ---------- */

  /** The plans as Google sells them here. Throws with a sentence to show. */
  async load() {
    if (!this.plugin) throw new Error('Fylunor Pro cannot be bought in this version of the app.');
    const can = await fetch(`${Billing.base}/health`).then(r => r.json()).catch(() => null);
    if (!can) throw new Error('Could not reach Fylunor. Check your connection and try again.');
    if (!can.playConfigured) throw new Error('Fylunor Pro is not on sale in this app yet.');
    let got;
    try { got = await this.plugin.products({ ids: Object.values(BILLING_PRODUCTS) }); }
    catch (err) { throw new Error(this.words(err)); }
    this.plans = Object.entries(BILLING_PRODUCTS)
      .map(([plan, id]) => ({ plan, ...(got.products || []).find(p => p.id === id) })).filter(p => p.price);
    if (!this.plans.length) throw new Error('Fylunor Pro is not on sale in this app yet.');
    return this.plans;
  },

  words(err) {
    return {
      offline: 'Could not reach Google Play. Check your connection and try again.',
      'no-play': 'Google Play is not available on this phone, or nobody is signed in to it.',
      'not-sold': 'Google Play is not selling this plan here.',
      busy: 'Google Play is already open.'
    }[err?.code] || 'Google Play could not finish that. Nothing was charged. Please try again.';
  },

  /** "₹149.00" reads as "₹149". Google's own words otherwise. */
  tidy(price) { return String(price).replace(/[.,]00(?=\D*$)/, ''); },

  money(micros, currency) {
    try { return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(micros / 1e6); }
    catch { return ''; }
  },

  /** P7D is "7 days", P1M is "month". */
  span(iso) {
    const m = /^P(\d+)([DWMY])$/.exec(iso || ''); if (!m) return '';
    const n = Number(m[1]), unit = { D: 'day', W: 'week', M: 'month', Y: 'year' }[m[2]];
    return n === 1 ? unit : `${n} ${unit}s`;
  },

  /* ---------- buying ---------- */

  async buy(plan) {
    const id = BILLING_PRODUCTS[plan];
    if (!id || !this.plugin) throw new Error('Fylunor Pro cannot be bought in this version of the app.');
    if (!await Auth.accessToken().catch(() => null)) throw new Error('We could not confirm your account. Nothing was charged.');

    // Also picks up a purchase Google already has, so nobody buys it twice.
    const now = await Billing.refresh();
    if (!now.checked) throw new Error('Could not reach Fylunor, so nothing was charged. Check your connection and try again.');
    if (State.isPro) return { confirmed: true };
    if (this.elsewhere) throw new Error('Google Play already has Fylunor Pro on this phone, bought with a different Fylunor account. Sign in with that account to use it.');
    if (this.unpaid) throw new Error('Google Play is still waiting for your earlier payment. Pro turns on when it is paid.');

    let got;
    try { got = await this.plugin.buy({ id, account: now.account || '' }); }
    catch (err) {
      if (err?.code === 'cancelled') throw new Error('Purchase cancelled.');
      if (err?.code === 'owned') { await Billing.refresh(); if (State.isPro) return { confirmed: true }; }
      throw new Error(err?.code === 'owned' ? 'Google Play says this plan is already yours. Close Fylunor, open it again and it will be checked.' : this.words(err));
    }
    if (!got.paid) {
      this.unpaid = true;
      return { confirmed: false, unpaid: true, message: 'Google Play is waiting for your payment. Pro turns on by itself once it is paid.' };
    }
    for (let i = 0; i < 4; i++) {
      if (i) await new Promise(r => setTimeout(r, 1500 * i));
      try { Billing.apply(await this.link(got.token)); if (State.isPro) return { confirmed: true }; }
      catch (err) { console.warn('Not confirmed yet', err); if (err.status === 409) throw err; }
    }
    return { confirmed: false, message: 'Your payment went through. Confirming it is taking a moment. Pro turns on by itself, or the next time you open Fylunor.' };
  },

  async link(purchaseToken, token = null) {
    return Account.post('/v1/entitlement/play', { purchaseToken }, { token: token || await Auth.quietToken() });
  },

  /**
   * Hand the server anything Google Play has that it does not: a purchase made
   * just before the app closed, one paid for later, or one taken up again from
   * Google Play itself. Google gives the money back after three days when a
   * purchase is not acknowledged, and the server does that when it gets it.
   */
  async catchUp(ent, token) {
    if (!this.plugin) return;
    let owned;
    try { owned = (await this.plugin.owned()).purchases || []; } catch { return; }
    const mine = p => !p.account || !ent.account || p.account === ent.account;
    this.unpaid = owned.some(p => !p.paid && mine(p));
    this.elsewhere = owned.some(p => p.paid && !mine(p));
    for (const p of owned) {
      if (!p.paid || !mine(p) || (State.isPro && p.acknowledged)) continue;
      try { Billing.apply(await this.link(p.token, token)); }
      catch (err) { if (err.status === 409) this.elsewhere = true; console.warn('Google Play purchase not taken', err); }
    }
  },

  /** Google Play's page for this subscription, the only place to cancel it. */
  async manage() {
    this._away = true;
    if (this.plugin) {
      try { return await this.plugin.manage({ id: State.data.planProduct || '' }); } catch { /* the page below */ }
    }
    window.open(this.PAGE, '_blank', 'noopener');
  }
};

const Shop = {
  /** Where the panel goes. Drawn empty first, so a slow answer holds nothing up. */
  slot() { return '<div data-shop aria-live="polite"></div>'; },

  async fill(plan = null) {
    const el = document.querySelector('[data-shop]');
    if (!el || State.isPro) return;
    el.innerHTML = '<p class="tiny shop-wait">Getting the price…</p>';
    let html;
    try { html = Billing.onPlay ? this.play(await PlayStore.load()) : this.web(await Billing.offers()); }
    catch (err) {
      html = `<div class="shop-no"><p>${esc(err.message)}</p>
        <button class="btn btn-ghost btn-sm" data-act="shop-again">Try again</button></div>`;
    }
    if (el.isConnected) el.innerHTML = html;
  },

  card({ plan, best, badge, period, price, per, note, save }) {
    return `<button class="glass pricing-card${best ? ' is-best' : ''}" data-act="buy" data-plan="${plan}">
      ${badge ? `<span class="pc-badge">${esc(badge)}</span>` : ''}
      <span class="pc-period">${period}</span>
      <span class="pc-price">${esc(price)}<span class="pc-per">/${per}</span></span>
      <span class="pc-note">${esc(note)}</span>
      ${save > 0 ? `<span class="pc-save">Save ${save}%</span>` : ''}
    </button>`;
  },

  small(lines) {
    return `${lines.filter(Boolean).map(t => `<p class="tiny shop-small">${esc(t)}</p>`).join('')}
      <p class="tiny shop-small"><button class="shop-link" data-act="legal" data-legal="terms">Terms</button>
        <button class="shop-link" data-act="legal" data-legal="privacy">Privacy</button></p>`;
  },

  play(plans) {
    const year = plans.find(p => p.plan === 'yearly'), month = plans.find(p => p.plan === 'monthly');
    const same = year && month && year.currency === month.currency;
    const trial = p => p.trial ? `Nothing to pay for the first ${PlayStore.span(p.trial)}` : '';
    const trials = plans.filter(p => p.trial);
    return `<div class="pricing-grid">
      ${year ? this.card({ plan: 'yearly', best: true, badge: month ? 'Best value' : '', period: 'Annual', price: PlayStore.tidy(year.price), per: 'year',
        note: trial(year) || (same ? `About ${PlayStore.money(year.micros / 12, year.currency)} a month` : 'Charged once a year'),
        save: same ? Math.round((1 - year.micros / (month.micros * 12)) * 100) : 0 }) : ''}
      ${month ? this.card({ plan: 'monthly', best: !year, period: 'Monthly', price: PlayStore.tidy(month.price), per: 'month', note: trial(month) || 'Charged every month' }) : ''}
    </div>
    ${this.small([
      trials.length ? 'When the trial ends, Google Play charges the price above, unless you cancel before then.' : '',
      'Google Play takes the payment, and takes it again every month or every year until you cancel. Cancel at any time in Google Play, under Payments and subscriptions. You keep Pro until the end of the time you paid for.',
      State.hasAccount ? '' : 'You need a Fylunor account first, so that Pro stays yours on every device.'
    ])}`;
  },

  web(offers) {
    const { promo, trialDays } = offers;
    return `<div class="pricing-grid">
      ${promo
        ? this.card({ plan: 'promo', best: true, badge: 'Launch price', period: 'Annual', price: rupees(promo.amount), per: 'year',
          note: `Normally ${PRICING.yearly.label}${promo.endsAt ? ` · until ${promo.endsAt}` : ''}`, save: promoSaving(promo.amount) })
        : this.card({ plan: 'yearly', best: true, badge: 'Best value', period: 'Annual', price: PRICING.yearly.label, per: 'year',
          note: `About ${PRICING_YEARLY_PER_MONTH_LABEL} a month, in one payment`, save: PRICING_SAVING })}
      ${this.card({ plan: 'monthly', period: 'Monthly', price: PRICING.monthly.label, per: 'month', note: 'Cancel at any time' })}
    </div>
    ${this.small([
      trialDays ? `Nothing to pay for the first ${trialDays} days. The first charge is on ${Billing.firstChargeOn(trialDays)}, unless you cancel before then.` : '',
      'The monthly plan is charged again every month until you cancel. The yearly plan is one payment and does not renew by itself.',
      State.hasAccount ? 'Pro follows your account, so it works on every device you sign in on.' : 'You need a Fylunor account first, so that Pro stays yours on every device.'
    ])}`;
  },

  /** Somebody using the app as a guest has nobody to give Pro to. */
  account() {
    Sheet.open(`
      <h2 id="sheet-title">Sign in to get Pro</h2>
      <p class="sheet-sub">Pro belongs to an account, so that you keep it on a new phone. Your files stay on this device.</p>
      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="shop-signin">Sign in or make an account</button>
        <button class="btn btn-quiet" data-act="close-sheet">Not now</button>
      </div>`);
  }
};
