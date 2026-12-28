/* Where the app swipes.
   ------------------------------------------------------------------
   Gesture.swipe is the recogniser; this file is the list of places it
   is used. Kept together so the gestures can be read as a set — five
   swipes that have to agree with each other about direction, or the
   app feels arbitrary:

     down      dismiss (sheet)
     left      forward through tabs and slides
     right     back through tabs and slides
     right     from the screen edge, go back a level
     sideways  on a file card, reveal that file's actions

   The file card is wired in screens.js instead, because its rows are
   re-rendered constantly and a gesture bound here would be attached to
   nodes that no longer exist. */

const Swipes = {
  TABS: ['home', 'files', 'tools', 'profile'],

  init() {
    this.sheet();
    this.tabs();
    this.backEdge();
    this.systemBack();
    this.fileRows();
  },

  /* ---------- a file card slides aside to show its actions ---------- */
  open: null,          // the one row currently showing its actions

  fileRows() {
    const grid = document.getElementById('files-grid');
    if (!grid) return;

    const cardOf = row => row?.querySelector('.file-card');
    const width  = row => row?.querySelector('.swipe-acts')?.offsetWidth || 150;

    const settle = (row, x, animate = true) => {
      const card = cardOf(row);
      if (!card) return;
      card.style.transition = (animate && !Gesture.reduced())
        ? 'transform var(--t-med) var(--ease-out)' : 'none';
      card.style.transform = x ? `translateX(${x}px)` : '';
      row.classList.toggle('is-open', !!x);
    };

    this.closeRow = (animate = true) => {
      if (!this.open) return;
      settle(this.open, 0, animate);
      this.open = null;
    };

    let row = null;

    Gesture.swipe(grid, {
      axis: 'x',
      guard: ev => {
        row = ev.target.closest?.('.swipe-row');
        if (!row) return false;
        /* A second row opening while one is already out would leave two
           cards adrift with no way to tell which the buttons belong to. */
        if (this.open && this.open !== row) this.closeRow();
        return true;
      },
      onMove: dx => {
        const card = cardOf(row);
        if (!card) return;
        const base = this.open === row ? -width(row) : 0;
        const x = Math.max(-width(row), Math.min(0, base + dx));
        card.style.transition = 'none';
        card.style.transform = `translateX(${x}px)`;
      },
      onEnd: dir => {
        if (!row) return;
        /* Left opens, right closes. A release that went nowhere returns to
           whichever state the row was already in. */
        const openIt = dir < 0 || (dir === 0 && this.open === row);
        settle(row, openIt ? -width(row) : 0);
        this.open = openIt ? row : null;
        row = null;
      }
    });

    /* While a row is open the card is a lid, not a button: the first tap
       shuts it. Capture phase, so it lands before the file opens. */
    grid.addEventListener('click', ev => {
      if (!this.open) return;
      if (ev.target.closest('.swipe-act')) return;      // tapping an action is the point
      if (ev.target.closest('.swipe-row') !== this.open) return this.closeRow();
      ev.preventDefault(); ev.stopPropagation();
      this.closeRow();
    }, true);
  },

  /* ---------- the sheet dismisses downward ---------- */
  sheet() {
    const el = document.getElementById('sheet');
    if (!el) return;

    const settle = () => {
      el.style.transition = '';
      el.style.transform = '';
    };

    Gesture.swipe(el, {
      axis: 'y',
      /* A sheet taller than the screen scrolls. Pulling down from halfway
         through its text means "scroll up", not "close", so the drag only
         starts once the content is already at the top. */
      guard: () => el.scrollTop <= 0,
      onMove: dy => {
        if (dy <= 0) return;                       // no rubber-banding upward
        el.style.transition = 'none';
        el.style.transform = `translateY(${dy}px)`;
      },
      onEnd: dir => {
        if (dir > 0) {
          /* Let it finish falling before the class change takes over, so
             the sheet does not jump back up and then slide away. */
          el.style.transition = '';
          el.style.transform = '';
          Sheet.close();
        } else {
          if (Gesture.reduced()) return settle();
          el.style.transition = 'transform var(--t-med) var(--ease-out)';
          el.style.transform = '';
          setTimeout(settle, 260);
        }
      }
    });
  },

  /* ---------- sideways moves between tabs ---------- */
  tabs() {
    const host = document.getElementById('screen-app');
    if (!host) return;

    Gesture.swipe(host, {
      axis: 'x',
      /* Not while a sheet is up (it owns the screen), and not mid-selection:
         changing tabs would drop a set of files the person had armed.
         A swipe that began on a file card belongs to that card — without
         this the same drag both opened the card's actions and moved to the
         next tab, so the actions appeared on a screen you had just left. */
      guard: ev => !Sheet.isOpen && !Dashboard.selecting && !ev.target.closest?.('.swipe-row'),
      onEnd: dir => {
        if (!dir) return;
        const at = this.TABS.indexOf(App.tab);
        if (at < 0) return;
        const to = at - dir;                        // swipe left (-1) goes forward
        if (to < 0 || to >= this.TABS.length) return;
        App.showTab(this.TABS[to]);
      }
    });
  },

  /* ---------- a pull from the left edge goes back ---------- */
  backEdge() {
    Gesture.swipe(document.body, {
      axis: 'x',
      edge: 24,
      onEnd: dir => { if (dir > 0) this.back(); }
    });
  },

  /* The same ladder the hardware back button climbs, innermost first. */
  /* Android owns the left screen edge on gesture navigation: the log from an
     S10+ shows the system taking the touch after 14px, so the in-app edge
     swipe never completes there (it still serves 3-button navigation, the
     browser and the PWA). The real Android back gesture is the system one,
     and the app was not listening for it at all — pressing back anywhere,
     mid-edit included, simply quit. It now walks the same ladder as the
     swipe, and only leaves the app from the home tab. */
  systemBack() {
    const App_ = globalThis.Capacitor?.Plugins?.App;
    if (!App_?.addListener) return;
    App_.addListener('backButton', () => {
      if (this.atRoot()) { App_.exitApp?.(); return; }
      this.back();
    });
  },

  /* Nothing left to go back to: the home tab with no sheet or editor over it. */
  atRoot() {
    if (ScanIn.on || ScanSheet.on) return false;
    if (App.screen === 'login') return !Sheet.isOpen && LoginUI.step === 'choose';
    return !Sheet.isOpen
      && App.screen !== 'editor'
      && !Dashboard.selecting
      && !Dashboard.openFolder
      && (!Dashboard.filesFilter || Dashboard.filesFilter === 'all')
      && App.tab === 'home';
  },

  back() {
    if (ScanSheet.on) return ScanSheet.back();
    if (ScanIn.on) return ScanIn.back();
    if (Sheet.isOpen) return Sheet.close();
    if (App.screen === 'login') return LoginUI.back();
    if (App.screen === 'editor') return Editor.active?.back?.() || Editor.close();
    if (Dashboard.selecting) { Dashboard.selection = null; return Dashboard.renderFilesTab(); }
    if (App.tab === 'files' && Dashboard.searchResults) return FileSearch.clear();
    if (Dashboard.openFolder) {
      Dashboard.openFolder = null;
      return Dashboard.renderFilesTab();
    }
    if (Dashboard.filesFilter && Dashboard.filesFilter !== 'all') {
      Dashboard.filesFilter = 'all';
      return Dashboard.renderFilesTab();
    }
    const find = $('#tools-find');                       // a searched word is the last thing opened in Tools, so it goes first
    if (App.tab === 'tools' && find?.value) { find.value = ''; find.blur(); return Dashboard.findTool(''); }
    if (App.tab !== 'home') App.showTab('home');
  }
};
