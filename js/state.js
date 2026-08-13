/* Fylunor — persisted app state */

const STORE_KEY = 'fylunor.state.v1';

const DEFAULT_STATE = {
  onboarded: false,
  session: null,            // null | { mode:'google'|'guest', name, email, picture }
  plan: 'free',             // 'free' | 'pro'
  planSource: null,         // 'testing' | 'play' — how it came to be Pro (see billing.js)
  backup: 'disabled',       // synced | syncing | waiting | failed | disabled
  lastBackupAt: null,
  files: [],                // live files only — see Workspace.reload
  trash: [],                // soft-deleted files, newest first
  folders: [],
  pinnedTools: ['scan-doc', 'pdf-merge', 'scan-ocr'],
  hiddenCategories: [],
  recentSearches: [],
  prefs: {
    theme: 'dark',
    density: 'comfortable',   // spacing only — text size is its own axis
    motion: 'full',
    textSize: 'normal',       // normal | large | larger
    contrast: 'normal'        // normal | high
  }
};

const State = {
  data: null,

  load() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(STORE_KEY)); } catch { /* corrupt or unavailable */ }
    this.data = Object.assign(structuredClone(DEFAULT_STATE), saved || {});
    this.data.prefs = Object.assign(structuredClone(DEFAULT_STATE.prefs), this.data.prefs || {});
    return this.data;
  },

  save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(this.data)); } catch { /* private mode */ }
  },

  set(patch) { Object.assign(this.data, patch); this.save(); },

  reset() {
    try { localStorage.removeItem(STORE_KEY); } catch { /* ignore */ }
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
  get isSignedIn() { return ['google', 'demo'].includes(this.data.session?.mode); },
  get isPro() { return this.data.plan === 'pro'; },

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
  if (meta) meta.content = prefs.theme === 'light' ? '#FAF8F6' : '#1A1918';
}
