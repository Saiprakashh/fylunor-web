/* Fylunor — keyboard shortcuts (§55).
 *
 * A shortcut nobody can discover is a shortcut nobody uses, so the list is a
 * screen in the app (? or Ctrl+/) rather than a line in a help page. Every
 * shortcut below appears there; adding one here adds it to the list, because
 * the list is generated from this table and cannot drift from it.
 *
 * TWO RULES DECIDE WHETHER A KEY IS HANDLED AT ALL:
 *
 *   1. A BARE key never fires while the person is typing — it would be eaten
 *      as a command instead of appearing as a character. `typing()` covers
 *      inputs, textareas, selects and contenteditable; the last of those is the
 *      document editor, and missing it would make Fylunor's main writing
 *      surface unusable.
 *
 *      A MODIFIED key still fires while typing, because mid-typing is exactly
 *      when Ctrl+S is pressed. Blocking it there would hand Ctrl+S back to the
 *      browser, which would offer to save the web page — the one moment the
 *      shortcut matters most is the one moment it would have failed.
 *
 *   2. Never take over a browser shortcut people rely on for something
 *      unrelated. Ctrl+S, Ctrl+P and Ctrl+D are claimed deliberately: Save,
 *      Print and Download mean here what they mean everywhere, and the
 *      browser's versions are wrong for a local-first app. Nothing else with a
 *      modifier is claimed.
 *
 * Bare keys can therefore be single letters without colliding with typing.
 */

const SHORTCUTS = [
  { keys: ['?'],            when: 'anywhere',  label: 'Keyboard shortcuts',       run: () => Shortcuts.show() },
  { keys: ['ctrl+/'],       when: 'anywhere',  label: 'Keyboard shortcuts',       run: () => Shortcuts.show(), hidden: true },

  { keys: ['ctrl+k', '/'],  when: 'workspace', label: 'Search',                   run: () => Shortcuts.focusSearch() },
  { keys: ['ctrl+n'],       when: 'workspace', label: 'Create something new',     run: () => Sheets.create() },
  { keys: ['ctrl+o'],       when: 'workspace', label: 'Import files',             run: () => importFiles() },

  { keys: ['g h'],          when: 'workspace', label: 'Go to Home',               run: () => App.showTab('home') },
  { keys: ['g f'],          when: 'workspace', label: 'Go to Files',              run: () => App.showTab('files') },
  { keys: ['g t'],          when: 'workspace', label: 'Go to Tools',              run: () => App.showTab('tools') },
  { keys: ['g p'],          when: 'workspace', label: 'Go to Profile',            run: () => App.showTab('profile') },

  { keys: ['ctrl+s'],       when: 'editor',    label: 'Save now',                 run: () => Editor.save({ quiet: false }) },
  { keys: ['ctrl+p'],       when: 'editor',    label: 'Print',                    run: () => Shortcuts.print() },
  { keys: ['ctrl+d'],       when: 'editor',    label: 'Download',                 run: () => Editor.download() },
  { keys: ['ctrl+i'],       when: 'editor',    label: 'Show or hide details',     run: () => Editor.toggleSide() },
  { keys: ['ctrl+\\'],      when: 'editor',    label: 'Open beside this',         run: () => SplitFlow.pick() },

  { keys: ['Escape'],       when: 'anywhere',  label: 'Close this / go back',     run: null }   // handled in app.js
];

const Shortcuts = {
  /** Keys pressed so far in a two-key sequence like `g f`, and when. */
  _prefix: null,
  _prefixAt: 0,

  /**
   * Is the person typing? A shortcut must never fire here.
   *
   * `isContentEditable` covers the document editor. Checking only tag names
   * would leave the app's main writing surface swallowing every bare letter as
   * a command.
   */
  typing(target) {
    const el = target || document.activeElement;
    if (!el) return false;
    if (el.isContentEditable) return true;
    return ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
  },

  /** Where the shortcut would run, so `when` can be honoured. */
  context() {
    if (App.screen === 'editor') return 'editor';
    if (App.screen === 'app') return 'workspace';
    return 'other';                       // splash, login, onboarding, signing
  },

  /** A normalised name for the key that was pressed. */
  name(e) {
    const k = e.key;
    if (k === 'Escape') return 'Escape';
    const base = k.length === 1 ? k.toLowerCase() : k;
    return (e.ctrlKey || e.metaKey) ? `ctrl+${base}` : base;
  },

  handle(e) {
    /* Modifier-only presses arrive as their own events; ignoring them keeps a
       held Ctrl from clearing a `g` prefix that is still waiting. */
    if (['Control', 'Meta', 'Shift', 'Alt'].includes(e.key)) return;

    const ctx = this.context();
    if (ctx === 'other') return;

    const bare = !(e.ctrlKey || e.metaKey || e.altKey);
    const typing = this.typing(e.target);
    const key = this.name(e);

    /* A sequence in flight. `g` then `f` goes to Files; anything else cancels
       it rather than being silently swallowed. One second is long enough to be
       deliberate and short enough that a stray `g` does not lie in wait. */
    if (this._prefix && Date.now() - this._prefixAt < 1000) {
      const seq = `${this._prefix} ${key}`;
      this._prefix = null;
      const match = SHORTCUTS.find(s => s.keys.includes(seq) && this.allowed(s, ctx));
      if (match?.run) { e.preventDefault(); match.run(); return; }
      return;                              // an unfinished sequence eats nothing else
    }
    this._prefix = null;

    /* Rule 1: bare keys stay out of the way of typing; modified ones do not,
       because Ctrl+S while writing is the case that matters most. */
    if (typing && bare) return;
    if (bare && key === 'g') { this._prefix = 'g'; this._prefixAt = Date.now(); return; }

    const match = SHORTCUTS.find(s => s.keys.includes(key) && this.allowed(s, ctx));
    if (!match?.run) return;
    e.preventDefault();
    match.run();
  },

  allowed(s, ctx) { return s.when === 'anywhere' || s.when === ctx; },

  focusSearch() {
    /* The Files tab has its own search box; the dashboard's is the main one.
       Focusing the one that is not on screen would look like nothing happened. */
    const el = App.tab === 'files' ? $('#tab-files .search input') : $('#search-input');
    (el || $('#search-input'))?.focus();
  },

  print() {
    const rec = Editor.rec;
    if (!rec?.id) return toast('Save it first, then print');
    if (typeof ExportCentre !== 'undefined' && !ExportCentre.supports(rec.kind)) {
      return toast('This kind of file is not printed from here');
    }
    ToolKit.on('file-print', rec);
  },

  /** The list. Generated from SHORTCUTS, so it cannot fall out of step. */
  show() {
    const group = (when, title) => {
      const rows = SHORTCUTS.filter(s => s.when === when && !s.hidden);
      if (!rows.length) return '';
      return `<h3 style="margin-top:var(--s5)">${title}</h3>
        <div class="section">${rows.map(s => `
          <div class="eside-row">
            <span class="v">${esc(s.label)}</span>
            <span class="k" style="min-width:0;text-align:right">${
              s.keys.map(k => `<kbd class="kbd">${esc(this.pretty(k))}</kbd>`).join(' ')}</span>
          </div>`).join('')}</div>`;
    };

    Sheet.open(`
      <h2 id="sheet-title">Keyboard shortcuts</h2>
      <p class="sheet-sub">On a keyboard. Nothing here is needed to use Fylunor.</p>
      ${group('anywhere', 'Anywhere')}
      ${group('workspace', 'In the workspace')}
      ${group('editor', 'In an editor')}
      <p class="tiny muted" style="margin-top:var(--s5)">Shortcuts never fire while you are typing.</p>
      <button class="btn btn-quiet" style="margin-top:var(--s4)" data-act="close-sheet">Close</button>`);
  },

  /** `ctrl+k` → `Ctrl K`, `g f` → `G F`. */
  pretty(k) {
    const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
    return k.split(/[+ ]/).map(part => {
      if (part === 'ctrl') return mac ? '⌘' : 'Ctrl';
      if (part === 'Escape') return 'Esc';
      return part.length === 1 ? part.toUpperCase() : part;
    }).join(' ');
  }
};
