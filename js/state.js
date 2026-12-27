/* Fylunor — persisted app state */

const STORE_KEY = 'fylunor.state.v1';

const DEFAULT_STATE = {
  onboarded: false,
  session: null,            // null | { mode:'google'|'guest', name, email, picture }
  plan: 'free',             // 'free' | 'pro'
  planSource: null,         // 'testing' | 'play' | 'razorpay' — how it came to be Pro (see billing.js)
  planProduct: null,        // which plan it is, for Google Play's own page
  planEnds: null,           // when the paid period ends, in milliseconds
  planRenews: null,         // false once it is cancelled, or for a plan paid once
  backup: 'disabled',       // synced | syncing | waiting | failed | disabled
  lastBackupAt: null,
  lastSyncAt: null,       // last multi-device sync — see sync.js
  files: [],                // live files only — see Workspace.reload
  trash: [],                // soft-deleted files, newest first
  folders: [],
  pinnedTools: ['scan-doc', 'pdf-merge', 'scan-ocr'],
  hiddenCategories: [],
  recentSearches: [],
  tourSeen: false,          // the first-run walkthrough has been finished or skipped
  usedTools: [],            // tool ids that have actually been run — see noteToolUsed
  lateTools: [],            // the same, newest first: the row at the top of Tools
  /* What the trash retention sweep last erased, until the person has seen it.
     null once acknowledged. See State.notePurge. */
  lastPurge: null,
  /* 'granted' | 'refused' | 'unsupported' | null (not asked yet). Re-decided
     on every launch, so it is a cache for rendering and never a verdict. */
  storagePersist: null,
  folderMade: false,        // Documents/Fylunor on a phone, made once. See NativeFiles.makeFolder
  prefs: {
    theme: 'dark',
    density: 'comfortable',   // spacing only — text size is its own axis
    motion: 'full',
    textSize: 'normal',       // normal | large | larger
    contrast: 'normal',       // normal | high
    editorSide: 'shown',      // §55 details panel — only visible above 1200px
    /* §56. Set once the person has been told that dictation sends their speech
       to their browser maker. Declared here so it survives the merge in load()
       and is not an undeclared key appearing out of nowhere. */
    dictationAccepted: false,
    keepDetails: true         // a name and address typed in a form are remembered for the next one
  }
};

const State = {
  data: null,

  load() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(STORE_KEY)); } catch { /* corrupt or unavailable */ }
    this.data = Object.assign(structuredClone(DEFAULT_STATE), saved || {});
    this.data.prefs = Object.assign(structuredClone(DEFAULT_STATE.prefs), this.data.prefs || {});
    /* A build between 2026-12-15 and 2026-12-16 wrote 'off', which is not one of
       the five backup states. Every `=== 'disabled'` test then read it as
       "backup is ON", and the document health report told email-account users
       that each of their files was waiting to reach a Drive they do not have. */
    if (this.data.backup === 'off') this.data.backup = 'disabled';
    return this.data;
  },

  save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(this.data)); } catch { /* private mode */ }
  },

  set(patch) { Object.assign(this.data, patch); this.save(); },

  reset() {
    try { localStorage.removeItem(STORE_KEY); } catch { /* ignore */ }
    for (const k of ['fylunor.tpl.lang', 'fylunor.session.v1', 'fylunor.gate']) try { localStorage.removeItem(k); } catch { /* ignore */ }
    DocFill.forget();                        // names and addresses kept for blanks
    Listen.forget();                         // where each file was being read
    this.load();
  },

  /* ---------- session ----------
     Files are never seeded here — the workspace is whatever IndexedDB holds
     (see Workspace.reload). Signing in changes who you are, not what you own. */
  signInGuest() {
    this.set({
      session: { mode: 'guest', name: null, email: null, picture: null },
      backup: 'disabled',
      lastBackupAt: null
    });
  },

  signOut() { this.set({ session: null }); },

  get user() { return this.data.session; },
  get isGuest() { return this.data.session?.mode === 'guest'; },
  /* 🔴 NOT "is there an account". This is "is there a Google Drive behind this
     session", and only Drive-backed features may ask it — backup, sync, verify.
     An email account is a real account with no Drive at all, so it answers
     false here on purpose and gets the "Sign in with Google" message rather
     than a Drive call that cannot work. See hasAccount for the other question. */
  get isSignedIn() { return ['google', 'demo'].includes(this.data.session?.mode); },

  /* Anyone who is not a guest. The welcome-back screen asks this, because it
     exists to confirm WHICH account is about to be opened, and an email account
     needs that as much as a Google one does. */
  get hasAccount() { return !!this.data.session && this.data.session.mode !== 'guest'; },
  get isPro() { return this.data.plan === 'pro'; },

  /* Which tools have actually been opened.
     The Get started checklist asks "has a tool been run", and the honest answer
     has to come from somewhere other than the checklist's own button - a flag
     set by tapping that button would make the question answer itself. Capped,
     because this is evidence that something happened, not a history anyone
     reads back. */
  noteToolUsed(id) {
    if (!id) return;
    const used = this.data.usedTools || [];
    this.set({ lateTools: [id, ...(this.data.lateTools || []).filter(x => x !== id)].slice(0, 8), ...(used.includes(id) ? {} : { usedTools: [...used, id].slice(-24) }) });
  },

  /* The single gate. Callers ask about a named capability rather than testing
     the plan directly, so every refusal can explain which limit was hit. */
  can(feature) { return this.isPro || !PRO_FEATURES[feature]; },

  /** Free ceilings. Pro is unlimited, represented as Infinity so call sites can
      compare without special-casing the plan. */
  limit(key) { return this.isPro ? Infinity : (FREE_LIMITS[key] ?? Infinity); },
  get firstName() { return this.data.session?.name || null; },

  /* ---------- derived ---------- */
  get files() { return this.data.files; },
  get trash() { return this.data.trash || []; },
  get folders() { return this.data.folders || []; },
  pendingBackup() { return this.data.files.filter(f => f.backup === 'pending').length; },
  folderById(id) { return this.folders.find(d => d.id === id) || null; },

  /* Files inside a folder, or — when folderId is null — the ones loose at the
     root. Never the whole workspace: an open folder has to mean something. */
  filesIn(folderId) {
    return this.data.files.filter(f => (f.folderId || null) === (folderId || null));
  },

  /* Tags are derived from the files that carry them, never stored separately,
     so a tag cannot outlive its last file. */
  get tags() {
    const counts = new Map();
    for (const f of this.data.files) for (const t of f.tags || []) counts.set(t, (counts.get(t) || 0) + 1);
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count }));
  },

  filesFor(filterId, folderId = null, tag = null) {
    let f = folderId ? this.filesIn(folderId) : this.data.files;
    if (tag) f = f.filter(x => (x.tags || []).includes(tag));
    const WEEK = 7 * 24 * 60 * 60 * 1000;
    switch (filterId) {
      case 'all':       return f;
      case 'recent':    return f.filter(x => Date.now() - x.updatedAt < WEEK);
      case 'favourite': return f.filter(x => x.favourite);
      case 'pending':   return f.filter(x => x.backup === 'pending');
      case 'failed':    return f.filter(x => x.backup === 'failed');
      default:          return f.filter(x => x.kind === filterId);
    }
  },

  recommendations() {
    return RECOMMENDATION_RULES
      .filter(r => { try { return Boolean(r.when(this)); } catch { return false; } })
      .map(r => {
        let title = r.title;
        if (r.id === 'r-backup') {
          const n = this.pendingBackup();
          title = `${n} file${n === 1 ? ' is' : 's are'} waiting for backup`;
        }
        let detail = '';
        try { detail = typeof r.detail === 'function' ? r.detail(this) : r.detail; } catch { detail = ''; }
        return { ...r, title, detail };
      })
      .slice(0, 4);
  },

  /* ---------- the retention sweep ----------
     What the trash sweep erased, held until the person has been shown it. Kept
     in saved state rather than in memory because the sweep runs behind the
     splash: if it were only in memory, closing the tab before reaching the home
     screen would lose the only notice that files were destroyed.

     At most 50 names. The point is to say what went, and a list longer than
     that is not read anyway — `count` still carries the true number. */
  notePurge({ count, files }) {
    this.data.lastPurge = {
      at: Date.now(),
      count,
      files: (files || []).slice(0, 50).map(f => ({ name: f.name, kind: f.kind }))
    };
    this.save();
  },

  clearPurge() {
    this.data.lastPurge = null;
    this.save();
  },

  toolById(id) {
    for (const c of TOOL_CATEGORIES) {
      const t = c.tools.find(t => t.id === id);
      if (t) return { ...t, category: c.id };
    }
    return null;
  },

  togglePin(id) {
    const p = this.data.pinnedTools;
    const i = p.indexOf(id);
    if (i >= 0) p.splice(i, 1); else p.push(id);
    this.save();
    return i < 0;
  },

  toggleCategory(id) {
    const h = this.data.hiddenCategories;
    const i = h.indexOf(id);
    if (i >= 0) h.splice(i, 1); else h.push(id);
    this.save();
    return i < 0;
  },

  /* ---------- prefs ---------- */
  setPref(key, value) {
    this.data.prefs[key] = value;
    this.save();
    applyPrefs(this.data.prefs);
  }
};

/** The clock and battery: dark ones over a light page, light ones over a dark one. */
function statusIcons(light) { window.Capacitor?.Plugins?.SystemBars?.setStyle?.({ style: light ? 'LIGHT' : 'DARK' })?.catch?.(() => {});
  /* The strip under the page, where the phone has its own line or buttons, is in the colour
     of the page. It used to be black whatever the page was. */
  window.Capacitor?.Plugins?.ScreenEdge?.paint?.({ color: light ? '#EFFFFA' : '#052F2E', light })?.catch?.(() => {}); }

function applyPrefs(prefs) {
  const root = document.documentElement;
  root.dataset.theme = prefs.theme;
  root.dataset.density = prefs.density;
  root.dataset.motion = prefs.motion;
  /* Only set the accessibility attributes when they are actually on. An
     attribute that is always present makes the "is anything overridden?" check
     in devtools and in CSS harder than it needs to be. */
  if (prefs.textSize && prefs.textSize !== 'normal') root.dataset.text = prefs.textSize;
  else delete root.dataset.text;
  if (prefs.contrast === 'high') root.dataset.contrast = 'high';
  else delete root.dataset.contrast;

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = prefs.theme === 'light' ? '#EFFFFA' : '#052F2E';

  /* The phone's clock and battery are drawn over the page. White ones could not be
     seen on the light theme. Named for the background: LIGHT means dark icons. */
  statusIcons(prefs.theme === 'light');
}
