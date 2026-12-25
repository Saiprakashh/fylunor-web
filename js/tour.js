/* Fylunor — the first-run walkthrough.
 *
 * A spotlight tour over the REAL app, not a slideshow about it. Each step
 * highlights something that is actually on screen and says what it is for, so
 * the first thing anyone learns is where the buttons are rather than a list of
 * features they have to go and find afterwards.
 *
 * Deliberately NOT a floating coach-mark library:
 *
 *   * Every step targets either the tab bar, which is fixed, or one element on
 *     Home, so positions are stable and there is no scroll-into-view dance to
 *     get wrong.
 *   * The dimmer and the highlight are one element — a small box with a huge
 *     shadow spread, so the "spotlight" is a hole in a shadow. Four panels leak
 *     at the corners and clip-path costs a repaint on every step.
 *   * Taps are captured by the overlay, so the tour cannot be half-completed by
 *     wandering off. The one exception is the step that opens the real Create
 *     sheet, which is the point of that step.
 *
 * Fixed steps, fixed copy, fixed order. Nothing here is generated.
 */
const Tour = {

  /* `target` is resolved at display time — an element that is missing yields a
     centred step rather than a broken tour. */
  STEPS: [
    {
      key: 'welcome', target: null, tab: 'home',
      title: 'Welcome to Fylunor',
      body: 'Six quick stops and you will know where everything lives. It takes about a minute, and you can leave at any point.'
    },
    {
      /* 🔴 The FAB, not #primary-actions. The Create card on Home scrolls away;
         this button is on screen on every tab, which is what makes it the thing
         worth pointing at.
         🔴 And .fab, not #nav-create: the nav item is icon AND label, so a hole
         round it drew a loose rectangle with the word "Create" floating inside.
         The thing worth ringing is the round button. */
      key: 'create', target: '#nav-create .fab', tab: 'home',
      title: 'Start anything here',
      body: 'Documents, spreadsheets, scans, PDFs, invoices — all of it starts from this button, on whichever tab you happen to be on.',
      action: 'create', actionLabel: 'Try it'
    },
    {
      /* 🔴 Scoped to #tab-home. There is a second .search in the Files tab and
         it comes later in the DOM, but a bare .search would still be a coin
         toss the day someone reorders the panels. */
      key: 'search', target: '#tab-home .search', tab: 'home',
      title: 'Search reads inside your files',
      body: 'Not just names. It looks through the text of a document, the cells of a spreadsheet, and the words read off a scan — and every result tells you where it matched.'
    },
    {
      key: 'files', target: '.navbar [data-tab="files"]', tab: 'files',
      title: 'Everything you have made',
      body: 'Folders, tags and favourites live here. Nothing is ever deleted without you saying so, and anything you remove waits in the trash first.'
    },
    {
      key: 'tools', target: '.navbar [data-tab="tools"]', tab: 'tools',
      title: 'Every tool, by job',
      body: 'Scanning, OCR, PDF merging and splitting, image work, spreadsheets. They run on this device — nothing is uploaded to be processed.'
    },
    {
      key: 'profile', target: '.navbar [data-tab="profile"]', tab: 'profile',
      title: 'Backup, privacy and the full guide',
      body: 'Drive backup, the Vault, appearance and text size are here — and so is the written how-to, whenever you want the detail.',
      action: 'guide', actionLabel: 'Open the full how-to'
    }
  ],

  index: 0,
  running: false,

  /* ---------- running ---------- */

  start(from = 'first-run') {
    if (this.running) return;
    this.running = true;
    this.from = from;
    this.index = 0;
    Ads.sync();

    const el = $('#fy-tour');
    el.hidden = false;
    document.body.classList.add('tour-open');
    /* Two frames: the first makes it displayable, the second gives the opacity
       transition a start value to move from.
       🔴 With a TIMER BESIDE THEM, not instead of them. requestAnimationFrame
       does not fire at all while nothing is compositing, and on this very
       screen - a page that has just loaded - the class arrived hundreds of
       milliseconds late, leaving the walkthrough sitting at opacity 0 over an
       app nobody could touch. Whichever lands first wins; the second is a
       no-op. */
    const reveal = () => el.classList.add('is-visible');
    requestAnimationFrame(() => requestAnimationFrame(reveal));
    setTimeout(reveal, 80);

    this.render();
  },

  /* Marked seen on finishing OR skipping — both are the person saying they are
     done with it. It stays replayable from Profile either way. */
  finish() {
    if (!this.running) return;
    this.running = false;

    const el = $('#fy-tour');
    el.classList.remove('is-visible');
    document.body.classList.remove('tour-open');
    /* Hidden only after the fade, or it vanishes rather than fades. */
    setTimeout(() => { el.hidden = true; }, 240);

    if (!State.data.tourSeen) State.set({ tourSeen: true });
    Ads.sync();
    OpenFile.came();
  },

  next() {
    if (this.index >= this.STEPS.length - 1) return this.finish();
    this.index += 1;
    this.render();
  },

  /* The one step that hands control back to the app. The tour steps out of the
     way rather than dimming a sheet someone is trying to use, and comes back
     when that sheet closes. */
  act() {
    const step = this.STEPS[this.index];
    if (!step) return;

    if (step.action === 'guide') { this.finish(); return Guide.open(); }

    if (step.action === 'create') {
      const el = $('#fy-tour');
      el.classList.add('is-paused');
      Sheets.create();
      /* Resumes on the sheet closing rather than after a guessed delay: a
         timer either returns while the sheet is still open or leaves the
         screen dimmed-but-empty for however long the guess was wrong by. */
      const scrim = $('#scrim');
      const watch = new MutationObserver(() => {
        if (!$('#sheet').classList.contains('on')) {
          watch.disconnect();
          if (this.running) el.classList.remove('is-paused');
          this.measure();
        }
      });
      watch.observe($('#sheet'), { attributes: true, attributeFilter: ['class'] });
      void scrim;
    }
  },

  /* ---------- drawing ---------- */

  render() {
    const step = this.STEPS[this.index];
    if (!step) return this.finish();

    /* The step's own tab, every time, including the ones that obviously start
       on Home: the tour is replayable from Profile, so assuming the current tab
       would leave the early steps pointing at elements that are not on screen. */
    if (step.tab) App.showTab(step.tab);

    const n = this.index + 1, total = this.STEPS.length;
    $('#tour-count').textContent = `${n} of ${total}`;
    /* Drives the thin progress track along the top of the card. Decoration, so
       it must never be what stops a step rendering. */
    $('#tour-card').style.setProperty('--tour-progress', String(n / total));

    /* Retriggers the staggered entrance. The class has to come OFF, the layout
       has to be read, and only then does it go back on — without the forced
       reflow the browser coalesces both changes into no change at all and the
       animation never replays after the first step. */
    const card = $('#tour-card');
    card.classList.remove('is-stepping');
    void card.offsetWidth;
    card.classList.add('is-stepping');

    this.renderDots();
    this.renderTitle(step.title);
    $('#tour-body').textContent = step.body;

    const action = $('#tour-action');
    action.hidden = !step.action;
    if (step.action) action.textContent = step.actionLabel;

    /* 🔴 Into the SPAN, not the button. Next carries an arrow beside its label,
       and `button.textContent = '…'` replaces every child — relabelling would
       delete the arrow on the last step and it would never come back. */
    const next = $('#tour-next');
    (next.querySelector('span') || next).textContent =
      this.index === total - 1 ? 'Finish' : 'Next';

    /* Positioned twice, on purpose. The immediate call is the one that must not
       be skipped: requestAnimationFrame does not fire at all while nothing is
       compositing, so depending on it alone means a slow-to-composite WebView
       shows the card with no highlight, pointing at nothing. The rAF pass then
       corrects the position once the tab swap above has actually been laid out. */
    this.measure();
    requestAnimationFrame(() => this.measure());
  },

  renderDots() {
    const dots = $('#tour-dots');
    if (!dots) return;
    /* Wrapped because it is decoration, and decoration is never worth a broken
       step. Rebuilt rather than toggled so the count always matches STEPS. */
    try {
      dots.replaceChildren(...this.STEPS.map((_, i) => {
        const d = document.createElement('i');
        if (i === this.index) d.className = 'is-current';
        return d;
      }));
    } catch { /* no dots is survivable; no step is not */ }
  },

  /* The app's name in mint. Split on the NAME rather than on a position in the
     string, so a title that does not contain it simply has no accent. */
  renderTitle(text) {
    const el = $('#tour-title');
    const BRAND = 'Fylunor';
    const cut = text.indexOf(BRAND);
    if (cut < 0) { el.textContent = text; return; }
    el.replaceChildren();
    if (cut > 0) el.append(text.slice(0, cut));
    const em = document.createElement('span');
    em.className = 'tour-brand';
    em.textContent = BRAND;
    el.append(em);
    const tail = text.slice(cut + BRAND.length);
    if (tail) el.append(tail);
  },

  measure() {
    const step = this.STEPS[this.index];
    const el = step && step.target ? document.querySelector(step.target) : null;
    this.spotlight(el);
    this.placeCard(el);
  },

  /** Moves the cut-out over `el`. With no element the spotlight collapses and
   *  the step reads as a plain centred message over a dimmed app. */
  spotlight(el) {
    const hole = $('#tour-hole');
    if (!hole) return;
    const r = el && el.getBoundingClientRect();
    /* A hidden element measures 0x0 — there is no ring worth drawing, and one
       drawn anyway would sit in the top-left corner pointing at nothing. */
    if (!r || (r.width === 0 && r.height === 0)) { hole.hidden = true; return; }

    const pad = 8;

    /* The hole takes the TARGET's corner radius rather than one fixed value.
       A 19px squircle sitting inside a sharp rectangle reads as a mistake, and
       a round avatar inside one reads as a worse mistake. A percentage radius
       means the target is a circle, and computed styles report those as a
       percentage rather than resolving them. */
    const raw = getComputedStyle(el).borderTopLeftRadius || '0px';
    hole.style.borderRadius = raw.includes('%')
      ? '50%'
      : Math.min(Math.max((parseFloat(raw) || 0) + pad, 12), 28) + 'px';

    hole.hidden = false;
    hole.style.left = Math.max(0, r.left - pad) + 'px';
    hole.style.top = Math.max(0, r.top - pad) + 'px';
    hole.style.width = (r.width + pad * 2) + 'px';
    hole.style.height = (r.height + pad * 2) + 'px';
  },

  /** Keeps the card clear of the thing it is describing. */
  placeCard(el) {
    const card = $('#tour-card');
    if (!card) return;
    card.classList.remove('is-top');
    if (!el) return;
    const r = el.getBoundingClientRect();
    /* Four of the six steps point at the tab bar, which is as low as a thing
       can be — so the card goes up top rather than covering it. */
    if (r.top > window.innerHeight * 0.55) card.classList.add('is-top');
  }
};
