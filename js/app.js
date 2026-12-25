/* Fylunor — router, events, boot */

const App = {
  screen: null,
  tab: 'home',
  greetTimer: null,

  /* ---------- routing ---------- */
  show(id) {
    $$('.screen').forEach(s => s.classList.toggle('is-active', s.id === `screen-${id}`));
    $('#navbar').hidden = id !== 'app';
    this.screen = id;
    if (id === 'login') LoginUI.open();
    window.scrollTo(0, 0);
    Ads.sync();
    /* Leaving an editor is the moment a held-back update can be applied without
       interrupting anyone. See the service worker block at the end of this file. */
    this.applyUpdate?.();
  },

  showTab(tab) {
    // Selection belongs to the Files tab. Carrying it to another tab would keep
    // a hidden set of files armed for a bulk action.
    if (tab !== 'files' && Dashboard.selecting) {
      Dashboard.selection = null;
      Dashboard.renderSelectionBar();
    }
    const step = Swipes.TABS.indexOf(tab) - Swipes.TABS.indexOf(this.tab);
    this.tab = tab;
    $$('.tab-panel').forEach(p => {
      p.dataset.from = step > 0 ? 'right' : step < 0 ? 'left' : '';
      p.classList.toggle('is-active', p.id === `tab-${tab}`);
    });
    NavBar.mark(tab);
    window.scrollTo(0, 0);
    Ads.sync();
  },

  /* ---------- boot ---------- */
  async start() {
    State.load();
    Billing.launch();
    applyPrefs(State.data.prefs);
    NativeFiles.makeFolder();
    seedAmbient();
    Onboarding.render();
    $('#demo-note').hidden = Auth.isLive;
    this.show('splash');

    // The static screens carry a placeholder rather than a literal, so the
    // version only ever exists in config.js.

    Vault.watchVisibility();
    // Starts the interval only if automatic backup is actually on, and waits a
    // few seconds before its first check so it never competes with first paint.
    Backup.start();

    /* Asked before the workspace loads, and deliberately NOT part of the
       `storage` chain below: whether the device will keep our files has no
       bearing on whether we can read them now, and a browser that answers
       slowly must not hold up first paint. */
    Storage.requestPersistence().then(r => {
      if (r !== State.data.storagePersist) { State.set({ storagePersist: r }); this.refresh(); }
      else State.data.storagePersist = r;
    });

    const storage = Storage.open()
      // On a phone: if the files were cleared to free space, they come back here.
      .then(() => Keeper.start())
      .then(n => { if (n) setTimeout(() => toast(`Your phone had cleared the app’s files. ${n} ${n === 1 ? 'is' : 'are'} back from the safe copy`), 3200); })
      // Files that have sat in the trash past the retention window go now, while
      // the splash is still up — the workspace is then loaded without them.
      //
      // What went is KEPT rather than discarded. This is the only erasure the
      // app performs on its own, and it happens behind a splash screen where
      // nobody can see it; the home screen says so afterwards. Stored rather
      // than shown here because "here" is a splash nobody is reading yet.
      .then(() => Storage.purgeExpiredTrash()
        .then(r => { if (r.count) State.notePurge(r); })
        .catch(() => {}))
      // The Vault's salt, so the app knows whether one exists. The key is not
      // derived here: a reload always starts locked.
      .then(() => Vault.load().catch(() => null))
      /* Signatures saved before they had records are adopted rather than
         left for the storage cleaner to collect as stranded data. */
      .then(() => Signatures.adoptLegacy().catch(() => 0))
      .then(() => Workspace.reload());

    /* Storage must never be able to strand anyone on the splash screen. An
       IndexedDB upgrade blocked by another tab can leave open() pending
       indefinitely, and the 'blocked' event does not fire in every case, so the
       app boots anyway and picks the workspace up if it does arrive later. */
    const ready = Promise.race([
      storage.then(() => 'ok'),
      new Promise(r => setTimeout(() => r('slow'), 4000))
    ]).then(outcome => {
      if (outcome === 'ok') return;
      // What is on disk is unknown, so the cached list is not shown as fact.
      State.data.files = []; State.data.trash = []; State.data.folders = [];
      /* An empty list and a not-yet-loaded list look identical to the renderer,
         and the difference matters enormously: without this flag the dashboard
         tells someone with two hundred files "Let's create your first file".
         Not persisted — a reload always starts by loading again. */
      State.loading = true;
      toast('Files are still loading — Fylunor may be open in another tab');
      storage.then(() => { State.loading = false; this.refresh(); })
             .catch(() => { State.loading = false; });
    }).catch(err => {
      console.error('Storage unavailable', err);
      State.data.files = []; State.data.trash = []; State.data.folders = [];
      toast('Local storage is unavailable — files will not persist');
    });

    await Promise.all([
      ready,
      new Promise(r => setTimeout(r, State.data.prefs.motion === 'reduced' ? 350 : 1450))
    ]);
    this.route();
  },

  route() {
    if (!State.data.onboarded) return this.show('onboarding');
    if (!State.user) return this.show('login');
    if (State.hasAccount) return this.showReturning();
    return this.enterApp();
  },

  showReturning() {
    const session = State.data.session || {};
    const name = State.firstName;

    $('#ret-initial').textContent = (name || session.email || 'F').charAt(0).toUpperCase();
    /* The name is the headline. An account without one gets the greeting at that
       size instead, rather than a very large "there". */
    $('#ret-hello').hidden = !name;
    $('#ret-name').textContent = name || 'Welcome back';

    /* Rebuilt rather than reused: the photo belongs to whoever is signed in now,
       and this screen is shown again after switching accounts. */
    const avatar = $('#ret-avatar');
    avatar.querySelector('.avatar-photo')?.remove();
    if (session.picture) {
      const img = document.createElement('img');
      img.className = 'avatar-photo';
      img.alt = '';
      /* Google's avatar host 403s a request carrying this app's referrer, and a
         broken photo over the initial is worse than no photo at all. */
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', () => img.remove());
      img.src = session.picture;
      avatar.appendChild(img);
    }

    const email = $('#ret-email');
    /* A long address may break after a dot or before the @, not one letter from its end. */
    email.innerHTML = esc(session.email || '').replace(/([.@_-])/g, m => m === '@' ? '<wbr>@' : `${m}<wbr>`);
    email.hidden = !session.email;

    this.show('returning');
    this.fitName();
  },

  /** The name as large as its longest word allows, on two lines at most. */
  fitName() {
    const el = $('#ret-name'); if (this.screen !== 'returning' || !el.clientWidth) return;
    const pen = document.createElement('canvas').getContext('2d'), s = getComputedStyle(el);
    const fit = () => {
      pen.font = `${s.fontWeight} 100px ${s.fontFamily}`;
      const long = Math.max(...el.textContent.trim().split(/\s+/).map(t => pen.measureText(t).width));
      if (!long) return;
      el.style.removeProperty('--fit');
      let px = Math.min(parseFloat(s.fontSize), Math.max(18, Math.floor(el.clientWidth / long * 98)));
      const set = () => el.style.setProperty('--fit', `${px}px`); set();
      while (px > 22 && el.offsetHeight > px * 2.5) { px -= 2; set(); }
    };
    fit(); document.fonts?.ready.then(fit);
  },

  finishOnboarding() {
    State.set({ onboarded: true });
    /* Replayed from Profile by someone who is already in: back to where they were. */
    if (State.user) { this.show('app'); return this.showTab('profile'); }
    this.show('login');
  },

  enterApp() {
    Dashboard.renderAll();
    this.show('app');
    this.showTab('home');
    this.scheduleGreetingRefresh();
    /* First time in, and once only. The app is rendered and the Home tab shown
       first because the walkthrough points AT that app — it dims and highlights
       real elements, so they have to exist and be laid out before it starts. */
    if (!State.data.tourSeen) Tour.start(); else OpenFile.came();
  },

  /* Greeting must update on its own when the time period changes */
  scheduleGreetingRefresh() {
    clearTimeout(this.greetTimer);
    const wait = Math.min(msUntilNextPeriod(), 30 * 60 * 1000);
    this.greetTimer = setTimeout(() => {
      Dashboard.renderGreeting();
      if (!State.files.length) Dashboard.renderHomeBody();
      this.scheduleGreetingRefresh();
    }, wait + 500);
  },

  refresh() { Dashboard.renderAll(); }
};

/* =========================================================
   Event delegation
   ========================================================= */
const ACTIONS = {
  /* auth */
  async google(el) {
    const btn = el || $('#btn-google');
    btn.disabled = true;
    const label = btn.innerHTML;
    btn.innerHTML = 'Connecting to Google…';
    try {
      const s = await Auth.signIn();
      await Workspace.reload();
      if (s.mode === 'demo') {
        toast('Demo sign-in — add a Google client ID for the real thing');
      } else {
        State.set({ backup: 'waiting' });
        toast(`Signed in as ${s.email || s.name}`);
        /* Now that we know who they are, ask the entitlement server what they
           are entitled to. Deliberately not awaited: a slow or unreachable
           server must not hold up getting into the app, and refresh() already
           leaves the plan untouched when it cannot get an answer. */
        Billing.refresh().then(r => { if (r.checked) App.refresh(); })
          .catch(err => console.warn('Could not check the plan', err));
      }
      App.enterApp();
    } catch (err) {
      toast(err.message || 'Sign-in failed');
    } finally {
      btn.disabled = false;
      btn.innerHTML = label;
    }
  },
  async guest() { Auth.guest(); await Workspace.reload(); toast('Continuing as guest'); App.enterApp(); },

  /* dashboard */
  primary(el) {
    const id = el.dataset.id;
    if (id === 'create') return Sheets.create();
    if (id === 'scan')   return Editor.open('scan');
    if (id === 'import') return Sheets.importFrom();
    if (id === 'convert') return ConvertFlow.open();
  },
  tab(el) { App.showTab(el.dataset.tab); },
  'files-filter'(el) {
    Dashboard.filesFilter = el.dataset.id;
    // The trash spans the whole workspace, so leaving a folder open behind it
    // would make "Back to files" land somewhere unexpected.
    if (el.dataset.id === 'trash') Dashboard.openFolder = null;
    Dashboard.renderFilesTab();
  },

  /* ---------- batch selection ---------- */
  'sel-start'() { Dashboard.selection = new Set(); Dashboard.renderFilesTab(); },

  /** Ids a bulk action may touch. Free is capped; over the cap the user is
      told which files were used rather than silently getting a partial result. */
  _selScope() {
    const ids = [...Dashboard.selection];
    const cap = State.limit('batchFiles');
    if (ids.length <= cap) return ids;
    Sheets.upgrade('batch');
    return null;
  },
  'sel-cancel'() { Dashboard.selection = null; Dashboard.renderFilesTab(); },

  'sel-toggle'(el) {
    const s = Dashboard.selection;
    if (!s) return;
    const id = el.dataset.id;
    s.has(id) ? s.delete(id) : s.add(id);
    // Repaint the one card, not the grid: re-rendering every card on each tap
    // costs work proportional to the whole workspace and throws away the
    // element the user just touched.
    Dashboard.paintCard(el, s.has(id));
    Dashboard.renderSelectionBar();
  },

  'sel-all'() {
    const visible = Dashboard.visibleFiles();
    const s = Dashboard.selection;
    const allSelected = visible.length > 0 && visible.every(f => s.has(f.id));
    // "Select all" reaches only what is on screen; a hidden file is never
    // swept into an action the user cannot see.
    if (allSelected) visible.forEach(f => s.delete(f.id));
    else visible.forEach(f => s.add(f.id));
    $$('#files-grid .file-card').forEach(card => Dashboard.paintCard(card, s.has(card.dataset.id)));
    Dashboard.renderSelectionBar();
  },

  async 'sel-favourite'() {
    const ids = ACTIONS._selScope(); if (!ids) return;
    const chosen = State.files.filter(f => ids.includes(f.id));
    const value = chosen.some(f => !f.favourite);      // mixed → all on
    const n = await Storage.setFavouriteMany(ids, value);
    await Workspace.reload();
    Dashboard.renderFilesTab(); App.refresh();
    toast(n ? `${n} file${n === 1 ? '' : 's'} ${value ? 'added to' : 'removed from'} favourites` : 'No change');
  },

  /* Deliberately NOT _selScope. Every other bulk action refuses outright over
     the free cap; the batch screen instead runs the first few and says on screen
     how many were left out, with the upgrade beside it. Showing someone a
     preview of work they cannot start is worse than doing part of it. */
  'sel-batch'() {
    if (!Dashboard.selection?.size) return toast('Nothing selected');
    BatchFlow.start([...Dashboard.selection]);
  },

  /* Batch workspace */
  'batch-add'() { BatchFlow.addSheet(); },
  'batch-pick'(el) { BatchFlow.pick(el.dataset.id); },
  'batch-drop'(el) { BatchFlow.actions.splice(+el.dataset.i, 1); BatchFlow.render(); },
  'batch-output'(el) { BatchFlow.output = el.dataset.v; BatchFlow.render(); },
  'batch-preview'() { BatchFlow.preview(); },
  'batch-back'() { BatchFlow.render(); },
  'batch-run'() { BatchFlow.run(); },
  'batch-pause'(el) { BatchFlow.togglePause(el); },
  'batch-cancel'() { Batch.cancel(); },
  'batch-retry'() { BatchFlow.retry(); },
  'batch-continue'() { BatchFlow.carryOn(); },

  async 'sel-tag'() {
    const ids = ACTIONS._selScope(); if (!ids) return;
    const name = await Dialog.ask({
      title: `Tag ${ids.length} file${ids.length === 1 ? '' : 's'}`,
      message: 'Adds the tag. Nothing already on these files is removed.',
      placeholder: 'Tag name', ok: 'Add tag'
    });
    if (!name) return;
    const n = await Storage.addTagMany(ids, name);
    await Workspace.reload();
    Dashboard.renderFilesTab(); App.refresh();
    toast(n ? `Tagged ${n} file${n === 1 ? '' : 's'}` : 'They all had that tag already');
  },

  'sel-move'() {
    const ids = ACTIONS._selScope(); if (!ids) return;
    const rows = [
      ...State.folders.map(d => [d.id, d.name, `${d.count} file${d.count === 1 ? '' : 's'}`]),
      [null, 'All files', 'Not in any folder']
    ];
    Sheet.open(`
      <h2 id="sheet-title">Move ${ids.length} file${ids.length === 1 ? '' : 's'}</h2>
      <p class="sheet-sub">Pick where they should go.</p>
      <div class="section" style="margin-top:var(--s4)">
        ${State.folders.length ? rows.map(([id, label, sub]) => `
          <button class="rec" data-act="sel-move-to" ${id ? `data-folder="${id}"` : ''}>
            <span class="glyph${id ? ' is-file' : ''}">${id ? kindArt('folder') : icon('i-home')}</span>
            <span class="rec-body"><span class="t">${esc(label)}</span><span class="d">${esc(sub)}</span></span>
            <span class="go">${icon('i-chev')}</span>
          </button>`).join('')
        : `<p class="tiny">You have no folders yet. Create one from the Files tab.</p>`}
      </div>
      <button class="btn btn-quiet" style="margin-top:var(--s4)" data-act="close-sheet">Cancel</button>`);
  },

  async 'sel-move-to'(el) {
    Sheet.close();
    const folderId = el.dataset.folder || null;
    const n = await Storage.moveMany([...Dashboard.selection], folderId);
    await Workspace.reload();
    Dashboard.renderFilesTab(); App.refresh();
    toast(`Moved ${n} file${n === 1 ? '' : 's'} ${folderId ? `to ${State.folderById(folderId)?.name || 'the folder'}` : 'out of their folders'}`);
  },

  'sel-backup'() {
    // Scoped to the selection: backing up more than was chosen would make the
    // count reported afterwards untrue.
    const ids = ACTIONS._selScope(); if (!ids) return;
    Dashboard.selection = null;
    Dashboard.renderFilesTab();
    ACTIONS['backup-now'](ids);
  },

  async 'sel-delete'() {
    const ids = ACTIONS._selScope(); if (!ids) return;
    const yes = await Dialog.confirm({
      title: `Move ${ids.length} file${ids.length === 1 ? '' : 's'} to the trash?`,
      message: `You can restore ${ids.length === 1 ? 'it' : 'them'} from Files → Trash for ${TRASH_DAYS} days.`,
      ok: 'Move to trash', danger: true
    });
    if (!yes) return;
    const n = await Storage.trashMany(ids);
    Dashboard.selection = null;
    await Workspace.reload();
    Dashboard.renderFilesTab(); App.refresh();
    toast(`Moved ${n} file${n === 1 ? '' : 's'} to the trash`);
  },

  /* ---------- vault ---------- */
  vault() { Sheets.vault(); },
  'vault-lock'() {
    Vault.lock();
    Workspace.reload().then(() => { App.refresh(); Sheet.close(); toast('Vault locked'); });
  },

  async 'vault-create'() {
    const a = $('#vault-pass')?.value || '';
    const b = $('#vault-pass2')?.value || '';
    const msg = $('#vault-msg');
    const fail = text => { if (msg) { msg.textContent = text; msg.style.color = 'var(--danger)'; } };
    if (a.length < 8) return fail('Use at least 8 characters.');
    if (a !== b) return fail('The two passphrases do not match.');
    try {
      await Vault.setup(a);
      await Workspace.reload();
      App.refresh();
      Sheets.vault();
      toast('Vault ready');
    } catch (err) {
      console.error(err);
      fail('Could not set up the Vault on this device.');
    }
  },

  async 'vault-unlock'() {
    const pass = $('#vault-pass')?.value || '';
    if (!pass) return;
    const ok = await Vault.unlock(pass);
    if (!ok) return Sheets.vaultUnlock('That passphrase does not open this Vault.');
    await Workspace.reload();
    App.refresh();
    Sheets.vault();
    toast('Vault unlocked');
  },

  async 'vault-add'(el) {
    if (!Vault.supported) return Sheets.vault();
    if (!Vault.isConfigured) return Sheets.vaultSetup();
    if (Vault.isLocked) return Sheets.vaultUnlock();
    const rec = await Storage.get(el.dataset.id);
    if (!rec) return toast('File not found');
    const yes = await Dialog.confirm({
      title: `Move "${rec.name}" to the Vault?`,
      message: 'It gets encrypted on this device, drops out of search and backup, and needs the passphrase to open.' + (rec.driveId ? ' The copy already in your Google Drive stays there. Delete it in Drive if you do not want it.' : ''),
      ok: 'Move to Vault'
    });
    if (!yes) return;
    try {
      await Vault.add(rec.id);
      await Workspace.reload();
      App.refresh();
      toast('Sealed in the Vault');
    } catch (err) {
      console.error(err);
      toast(err.message || 'Could not encrypt that file');
    }
  },

  async 'vault-remove'(el) {
    try {
      const rec = await Vault.remove(el.dataset.id);
      await Workspace.reload();
      App.refresh();
      Sheets.vault();
      toast(rec ? `"${rec.name}" is back in your files` : 'Not in the Vault');
    } catch (err) {
      console.error(err);
      toast(err.message || 'Could not decrypt that file');
    }
  },

  /* ---------- workflows ---------- */
  workflows() { WorkflowFlow.list(); },
  'recipe-run'(el) { RecipeFlow.run(el.dataset.id); },
  'wf-list'() { WorkflowFlow.list(); },
  'wf-new'() { WorkflowFlow.blank(); },
  'wf-templates'() { WorkflowFlow.templates(); },
  'wf-import'() { WorkflowFlow.import(); },
  'wf-back'() { WorkflowFlow.builder(); },
  'wf-step-add'(el) { WorkflowFlow.addStep(el.dataset.id); },
  'wf-step-remove'(el) { WorkflowFlow.removeStep(+el.dataset.i); },
  'wf-up'(el) { WorkflowFlow.move(+el.dataset.i, -1); },
  'wf-down'(el) { WorkflowFlow.move(+el.dataset.i, 1); },
  'wf-when'(el) { WorkflowFlow.conditions(+el.dataset.i); },
  'wf-when-add'(el) { WorkflowFlow.addCondition(+el.dataset.i, el.dataset.id); },
  'wf-when-remove'(el) { WorkflowFlow.removeCondition(+el.dataset.i, +el.dataset.j); },
  'wf-dry'() { WorkflowFlow.dryRun(); },
  'wf-save'() { WorkflowFlow.save(); },
  'wf-menu'(el) { WorkflowFlow.menu(el.dataset.id); },
  'wf-do'(el) { WorkflowFlow.act(el.dataset.id, el.dataset.do); },

  /* ---------- templates ---------- */
  templates(el) { Library.open(el?.dataset?.kind || 'paper'); },

  async 'template-use'(el) {
    const id = el.dataset.id;
    Sheet.close();
    if (id.startsWith('own:')) {
      const t = (await Storage.listTemplates()).find(x => x.id === id.slice(4));
      if (!t) return toast('That template is gone');
      return openTemplate(t);
    }
    const t = TEMPLATE_LIBRARY.find(x => x.id === id);
    if (!t) return toast('That template is gone');
    openTemplate(t);
  },

  async 'template-save'(el) {
    const rec = await Storage.get(el.dataset.id);
    if (!rec) return toast('File not found');
    if (!Storage.TEMPLATABLE.includes(rec.kind)) {
      return toast('Only documents and spreadsheets can become templates');
    }
    if (!State.can('templates-own')) return Sheets.upgrade('templates-own');
    const name = await Dialog.ask({
      title: 'Save as template',
      message: 'Saves the contents as a starting point. The file itself is unchanged.',
      value: rec.name, ok: 'Save template'
    });
    if (!name) return;
    const content = await Storage.text(rec.id);
    await Storage.saveTemplate({ name, kind: rec.kind, content, page: rec.kind === 'doc' ? rec.props?.page : null });
    toast(`"${name}" saved to your templates`);
  },


  /* ---------- duplicates ---------- */
  /** A file kept before this app could read its kind. */
  async 'kept-more'(el) { const rec = await Storage.get(el.dataset.id); Sheet.close(); if (rec) OpenFile.again(rec).catch(err => { console.warn(err); toast(err.message || 'That could not be opened'); }); },
  async 'kept-open'(el) {
    const rec = await Storage.get(el.dataset.id), raw = rec && await Storage.content(rec.id);
    Sheet.close();
    if (!raw || !await Formats.adopt(rec, raw instanceof Blob ? raw : new Blob([raw]))) toast('That file could not be read');
  },

  'find-dupes'() { DuplicateFlow.run(); },
  'dupe-trash'(el) { DuplicateFlow.trashGroup(Number(el.dataset.id)); },
  'dupe-trash-all'() { DuplicateFlow.trashAll(); },

  /* ---------- favourites ----------
     The star sits inside the file card, which is itself a [data-act]. The
     delegated listener resolves the *nearest* one, so the star wins and the
     card does not also open. */
  async favourite(el) {
    const rec = await Storage.toggleFavourite(el.dataset.id);
    if (!rec) return toast('File not found');
    await Workspace.reload();
    App.refresh();
    toast(rec.favourite ? 'Added to favourites' : 'Removed from favourites');
  },

  /* ---------- tags ---------- */
  'tag-filter'(el) {
    Dashboard.tagFilter = el.dataset.id || null;
    Dashboard.renderFilesTab();
  },

  async 'file-tags'(el) {
    const rec = await Storage.get(el.dataset.id);
    if (!rec) return toast('File not found');
    Sheets.tags(rec);
  },

  async 'tag-toggle'(el) {
    const rec = await Storage.get(el.dataset.id);
    if (!rec) return;
    const tag = el.dataset.tag;
    const has = (rec.tags || []).includes(tag);
    const next = has ? rec.tags.filter(t => t !== tag) : [...(rec.tags || []), tag];
    await Storage.setTags(rec.id, next);
    await Workspace.reload();
    App.refresh();
    Sheets.tags(await Storage.get(rec.id));      // keep the sheet open on the same file
  },

  async 'tag-add'(el) {
    const rec = await Storage.get(el.dataset.id);
    if (!rec) return;
    const input = $('#tag-new');
    const name = (input?.value || '').trim();
    if (!name) return input?.focus();
    await Storage.setTags(rec.id, [...(rec.tags || []), name]);
    await Workspace.reload();
    App.refresh();
    Sheets.tags(await Storage.get(rec.id));
  },

  'tag-manage'(el) {
    const tag = el.dataset.id;
    const count = State.tags.find(t => t.name === tag)?.count || 0;
    Sheet.open(`
      <h2 id="sheet-title">${esc(tag)}</h2>
      <p class="sheet-sub">On ${count} file${count === 1 ? '' : 's'}</p>
      <div class="create-grid">
        <button class="create-item" data-act="tag-do" data-do="rename" data-id="${esc(tag)}">
          <span class="glyph">${icon('i-write')}</span><span>Rename everywhere</span></button>
        <button class="create-item" data-act="tag-do" data-do="remove" data-id="${esc(tag)}">
          <span class="glyph">${icon('i-erase')}</span><span>Remove from all files</span></button>
      </div>`);
  },

  async 'tag-do'(el) {
    const tag = el.dataset.id;
    Sheet.close();
    if (el.dataset.do === 'rename') {
      const name = await Dialog.ask({ title: 'Rename tag', value: tag, ok: 'Rename' });
      if (!name || name === tag) return;
      const n = await Storage.renameTag(tag, name);
      if (Dashboard.tagFilter === tag) Dashboard.tagFilter = name;
      toast(`Renamed on ${n} file${n === 1 ? '' : 's'}`);
    } else {
      const count = State.tags.find(t => t.name === tag)?.count || 0;
      const yes = await Dialog.confirm({
        title: `Remove “${tag}” from all files?`,
        message: `The tag comes off ${count} file${count === 1 ? '' : 's'}. No file is deleted.`,
        ok: 'Remove tag', danger: true
      });
      if (!yes) return;
      const n = await Storage.removeTag(tag);
      toast(`Removed from ${n} file${n === 1 ? '' : 's'}`);
    }
    await Workspace.reload();
    App.refresh();
  },

  /* ---------- folders ---------- */
  'folder-open'(el) { Dashboard.openFolder = el.dataset.id; Dashboard.filesFilter = 'all'; Dashboard.renderFilesTab(); },
  'folder-close'() { Dashboard.openFolder = null; Dashboard.renderFilesTab(); },

  async 'folder-new'() {
    const name = await Dialog.ask({
      title: 'New folder', placeholder: 'Folder name', ok: 'Create'
    });
    if (!name) return;
    const folder = await Storage.saveFolder({ name });
    await Workspace.reload();
    Dashboard.openFolder = folder.id;
    Dashboard.renderFilesTab();
    toast(`Created "${name}"`);
  },

  async 'folder-menu'(el) {
    const folder = State.folderById(el.dataset.id);
    if (!folder) return;
    Sheet.open(`
      <h2 id="sheet-title">${esc(folder.name)}</h2>
      <p class="sheet-sub">${folder.count} file${folder.count === 1 ? '' : 's'}</p>
      <div class="create-grid">
        <button class="create-item" data-act="folder-do" data-do="rename" data-id="${folder.id}">
          <span class="glyph">${icon('i-write')}</span><span>Rename</span></button>
        <button class="create-item" data-act="folder-do" data-do="delete" data-id="${folder.id}">
          <span class="glyph">${icon('i-erase')}</span><span>Delete folder</span></button>
      </div>`);
  },

  async 'folder-do'(el) {
    const folder = State.folderById(el.dataset.id);
    if (!folder) return;
    Sheet.close();
    if (el.dataset.do === 'rename') {
      const name = await Dialog.ask({ title: 'Rename folder', value: folder.name, ok: 'Rename' });
      if (!name) return;
      await Storage.saveFolder({ id: folder.id, name });
    } else {
      const yes = await Dialog.confirm({
        title: `Delete "${folder.name}"?`,
        message: folder.count
          ? `The ${folder.count} file${folder.count === 1 ? '' : 's'} inside will move back to All files. Nothing is deleted.`
          : 'This folder is empty.',
        ok: 'Delete folder', danger: true
      });
      if (!yes) return;
      const freed = await Storage.removeFolder(folder.id);
      Dashboard.openFolder = null;
      toast(freed ? `Folder deleted — ${freed} file${freed === 1 ? '' : 's'} moved to All files` : 'Folder deleted');
    }
    await Workspace.reload();
    App.refresh();
  },

  async 'move-to'(el) {
    Sheet.close();
    const folderId = el.dataset.folder || null;
    const rec = await Storage.moveToFolder(el.dataset.id, folderId);
    await Workspace.reload();
    App.refresh();
    if (!rec) return toast('File not found');
    toast(folderId ? `Moved to ${State.folderById(folderId)?.name || 'folder'}` : 'Moved out of the folder');
  },

  /* ---------- trash ---------- */
  async 'trash-restore'(el) {
    const rec = await Storage.restore(el.dataset.id);
    await Workspace.reload();
    App.refresh();
    toast(rec ? `"${rec.name}" restored` : 'File not found');
  },

  async 'trash-purge'(el) {
    const rec = await Storage.get(el.dataset.id);
    if (!rec) return;
    const yes = await Dialog.confirm({
      title: `Delete "${rec.name}" forever?`,
      message: 'This erases the file from this device. It cannot be undone.',
      ok: 'Delete forever', danger: true
    });
    if (!yes) return;
    await Storage.remove(rec.id);
    await Workspace.reload();
    App.refresh();
    toast('Deleted forever');
  },

  async 'trash-empty'() {
    const n = State.trash.length;
    if (!n) return;
    const yes = await Dialog.confirm({
      title: `Empty the trash?`,
      message: `This erases ${n} file${n === 1 ? '' : 's'} from this device. It cannot be undone.`,
      ok: 'Empty trash', danger: true
    });
    if (!yes) return;
    await Storage.emptyTrash();
    await Workspace.reload();
    App.refresh();
    toast(`Erased ${n} file${n === 1 ? '' : 's'}`);
  },
  'cat-jump'(el) {
    App.showTab('tools');
    setTimeout(() => $(`#cat-${el.dataset.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  },
  'tools-jump'(el) { Dashboard.jumpTool(el.dataset.id); },
  tool(el) { runTool(el.dataset.id); },

  /* ---- Get started ---- */
  'guide-open'() { Guide.open(); },
  'guide-close'() { Guide.close(); },
  'guide-do'(el) { Guide.run(el.dataset.id); },
  /* Its own entry rather than reusing `tab`: the guide has already left the
     screen by the time this runs, so there is no tab bar to keep in step. */
  'guide-tab'(el) { App.showTab(el.dataset.id); },

  /* ---- first-run walkthrough ---- */
  'tour-next'() { Tour.next(); },
  'tour-skip'() { Tour.finish(); },
  'tour-action'() { Tour.act(); },
  'tour-replay'() { Tour.start('replay'); },
  file(el) { if (Sheet.isOpen) Sheet.close(); Editor.open(State.files.find(f => f.id === el.dataset.id)?.kind || 'doc', el.dataset.id); },
  'file-menu'(el) {
    const f = State.files.find(x => x.id === el.dataset.id);
    if (!f) return;
    const folder = f.folderId ? State.folderById(f.folderId) : null;
    const opts = [
      ['Open', 'i-doc', 'open'],
      [f.favourite ? 'Unfavourite' : 'Favourite', 'i-star', 'favourite'],
      ['Tags', 'i-tag', 'tags'],
      ['Share', 'i-share', 'share'],
      ['Download', 'i-import', 'download'],
      /* Offered beside Download rather than replacing it. Download hands back
         exactly what is stored — the HTML or the CSV — and someone who wants
         that should keep being able to get it. A Vault file is excluded: its
         stored bytes are ciphertext, and converting those would write a Word
         file full of noise under the document's real name. */
      ...(!f.vault && f.kind === 'doc' ? [['Save as Word', 'i-doc', 'word']] : []),
      ...(!f.vault && f.kind === 'sheet' ? [['Save as Excel', 'i-sheet', 'excel']] : []),
      ['Back up now', 'i-cloud', 'backup'],
      ['Rename', 'i-write', 'rename'],
      ['Move', 'i-files', 'move'],
      ['Duplicate', 'i-organise', 'duplicate'],
      // Only text-backed kinds can seed an editor, so the option is absent
      // rather than present-and-refusing for PDFs, scans and images.
      ...(Storage.TEMPLATABLE.includes(f.kind) ? [['Save as template', 'i-template', 'template']] : []),
      // Placed above Privacy Share because it is the one-tap version of the
      // same intent; the full control is right underneath it for anyone who
      // wants to name a recipient.
      ...(Recipes.for(f).length ? [['Quick recipes', 'i-sparkle', 'recipes']] : []),
      ...(!f.vault && ToolKit.forFile(f).length ? [['More tools', 'i-settings', 'tools']] : []),
      ...(ExportCentre.supports(f.kind) ? [['Privacy Share', 'i-shield', 'privacy']] : []),
      ...(['invoice', 'resume'].includes(f.kind) ? [['Apply brand', 'i-user', 'brand']] : []),
      ...(ExportCentre.supports(f.kind) ? [['Print', 'i-print', 'print']] : []),
      ...(['scan', 'image'].includes(f.kind) ? [['Clean up', 'i-sparkle', 'cleanup']] : []),
      ...(f.hasOcr ? [['Review text', 'i-ocr', 'review']] : []),
      // Absent, not disabled, on a device with no voice — and absent for
      // spreadsheets, which have nothing worth reading a row at a time.
      ...(Speech.canRead && f.kind !== 'sheet' ? [['Read aloud', 'i-speaker', 'read']] : []),
      ...(Compare.can(f) ? [['Compare with…', 'i-compare', 'compare']] : []),
      ...(['pdf', 'scan'].includes(f.kind) ? [['Redact', 'i-erase', 'redact']] : []),
      ...(['pdf', 'scan'].includes(f.kind) ? [['Signing sequence', 'i-write', 'signing']] : []),
      // A Vault file is deliberately absent from projects: a project exists to
      // be bundled, backed up and exported in bulk, which is the opposite of
      // what putting a document in the Vault asked for.
      ...(f.vault ? [] : [['Add to project', 'i-board', 'project']]),
      ...(f.kind === 'doc' ? [['Make one per row', 'i-organise', 'merge']] : []),
      ['Check this document', 'i-check', 'health'],
      ['Expiry date', 'i-clock', 'expiry'],
      ...(f.vault ? [] : [['History', 'i-clock', 'history'], ['Activity', 'i-organise', 'activity']]),
      [f.vault ? 'Take out of Vault' : 'Move to Vault', 'i-lock', 'vault'],
      ...(['scan', 'image', 'pdf'].includes(f.kind) ? [['Extract', 'i-ocr', 'ocr']] : []),
      ['Delete', 'i-erase', 'delete']
    ];
    /* An original kept as it arrived is not a document to the tools below. */
    if (f.kept) opts.splice(0, opts.length, ...opts.filter(o => ['open', 'favourite', 'tags', 'share', 'download', 'backup', 'rename', 'move', 'duplicate', 'project', 'expiry', 'activity', 'delete'].includes(o[2])));
    /* The four people come for, then the rest by what it is for. Anything not named
       here still shows, under More, so a new option cannot go missing. */
    const btn = ([l, i, a], cls) => `<button class="${cls}" data-act="file-do" data-do="${a}" data-id="${f.id}"><span class="glyph">${icon(i)}</span><span>${l}</span></button>`;
    const left = new Map(opts.map(o => [o[2], o])), take = ids => ids.map(i => { const o = left.get(i); left.delete(i); return o; }).filter(Boolean);
    const first = take(['open', 'share', 'download', 'favourite']), last = take(['delete']);
    const groups = [
      ['Organise', take(['rename', 'move', 'tags', 'duplicate', 'project', 'expiry'])],
      ['Change', take(['tools', 'recipes', 'word', 'excel', 'template', 'merge', 'brand', 'cleanup', 'ocr', 'review', 'redact', 'signing'])],
      ['Read and check', take(['read', 'print', 'compare', 'health', 'history', 'activity'])],
      ['Keep safe', take(['backup', 'privacy', 'vault'])]
    ];
    groups.push(['More', [...left.values()]]);
    Face.now = Face.ofFile(f);
    Sheet.open(`
      <h2 id="sheet-title">${esc(f.name)}</h2>
      <p class="sheet-sub">${esc(f.type)} · ${humanSize(f.size)} · ${esc(f.edited)}${folder ? ` · in ${esc(folder.name)}` : ''}</p>
      <div class="fm-first">${first.map(o => btn(o, 'fm-quick')).join('')}</div>
      ${groups.filter(g => g[1].length).map(([t, list]) => `<h3 class="st-h">${t}</h3><div class="create-grid">${list.map(o => btn(o, 'create-item')).join('')}</div>`).join('')}
      ${last.map(([l, i, a]) => `<button class="btn fm-delete" data-act="file-do" data-do="${a}" data-id="${f.id}">${icon('i-trash')} ${l}</button>`).join('')}`);
  },
  async 'file-do'(el) {
    const id = el.dataset.id;
    const rec = await Storage.get(id);
    if (!rec) return toast('File not found');
    Sheet.close();
    switch (el.dataset.do) {
      case 'open': return Editor.open(rec.kind, id);
      case 'ocr': return OcrFlow.runOnFile(id);
      case 'read': return SpeechFlow.readAloud(rec);
      case 'compare': return CompareFlow.start(rec);
      case 'tools': return ToolKit.offer(rec);
      case 'share': return Share.file(rec);
      case 'history': return VersionsFlow.open(rec);
      case 'activity': return ActivityFlow.open(rec.id);
      case 'project': return ProjectFlow.addTo(rec.id);
      case 'print': return PrintFlow.start(rec);
      case 'privacy': return PrivacyFlow.start(rec);
      case 'recipes': return RecipeFlow.start(rec);
      case 'expiry': return ExpiryFlow.set(rec);
      case 'health': return HealthFlow.start(rec);
      case 'signing': return SigningFlow.open(rec);
      case 'merge': return MergeFlow.start(rec);
      case 'redact': return RedactFlow.start(rec);
      case 'cleanup': return CleanupFlow.start(rec);
      case 'review': return ReviewFlow.start(rec);
      case 'brand': return BrandFlow.applyTo(rec);
      case 'download': {
        if (rec.kind === 'doc' && !rec.props?.preservedOriginal) {
          const raw = await Share.contentOf(rec);
          if (!raw) return toast('Nothing to download');
          return DocSheets.save({ name: rec.name, page: rec.props?.page, html: DocHtml.clean(raw instanceof Blob ? await raw.text() : raw) });
        }
        if (rec.kind === 'sheet' && !rec.props?.preservedOriginal) {
          const raw = await Share.contentOf(rec);
          return raw ? SheetOut.ask(rec.name, raw instanceof Blob ? await raw.text() : raw, rec.props?.formulas) : toast('Nothing to download');
        }
        let blob = await Storage.blob(id, MIME[rec.kind]);
        // One made before slides were PowerPoint files leaves as one.
        if (blob && rec.kind === 'deck' && !rec.props?.preservedOriginal && !rec.vault) { const p = await PptxOut.open(blob); blob = await p.save(); p.close(); }
        return blob ? downloadBlob(blob, fileNameFor(rec)) : toast('Nothing to download');
      }
      case 'word': {
        const html = await Storage.text(id);
        if (!html) return toast('There is nothing in this document to save');
        const said = [/class="cm"/.test(html) && 'without your comments', DocTrack.IN.test(html) && 'with every change accepted'].filter(Boolean).join(' and ');
        const blob = await Office.docx(html, { title: rec.name, page: rec.props?.page, comments: false });
        downloadBlob(blob, `${rec.name.replace(/\.[a-z0-9]{2,5}$/i, '')}.docx`);
        return toast(said ? `Saved as a Word file, ${said}` : 'Saved as a Word file');
      }
      case 'excel': {
        const csv = await Storage.text(id);
        if (!csv) return toast('There is nothing in this spreadsheet to save');
        const out = await Office.xlsx(csv, {
          formulas: rec.props?.formulas, sheetName: rec.name
        });
        downloadBlob(out.blob, `${rec.name.replace(/\.[a-z0-9]{2,5}$/i, '')}.xlsx`);
        return toast(out.formulasKept
          ? `Saved as Excel with ${out.formulasKept} formula${out.formulasKept === 1 ? '' : 's'}`
          : 'Saved as an Excel file');
      }
      case 'backup': return ACTIONS['backup-now']();
      case 'rename': {
        const name = await Dialog.ask({ title: 'Rename file', value: rec.name, ok: 'Rename' });
        if (!name) return;
        await Storage.patch(id, { name, backup: 'pending' });
        break;
      }
      case 'move': return moveToFolder(rec);
      case 'favourite': return ACTIONS.favourite(el);
      case 'tags': return Sheets.tags(rec);
      case 'template': return ACTIONS['template-save'](el);
      case 'vault': return rec.vault ? ACTIONS['vault-remove'](el) : ACTIONS['vault-add'](el);
      case 'duplicate': {
        const content = await Storage.content(id);
        await Storage.save({ ...rec, id: null, driveId: null, name: `${rec.name} (copy)` }, content);
        break;
      }
      case 'delete': {
        // Soft delete. Nothing is erased until the trash is emptied or the file
        // ages out, so the confirmation promises recovery rather than warning
        // about permanence.
        const yes = await Dialog.confirm({
          title: `Move "${rec.name}" to the trash?`,
          message: `You can restore it from Files → Trash for ${TRASH_DAYS} days.`,
          ok: 'Move to trash', danger: true
        });
        if (!yes) return;
        await Storage.trash(id);
        toast('Moved to trash');
        break;
      }
    }
    await Workspace.reload();
    App.refresh();
  },
  rec(el) {
    const map = {
      'r-backup': () => ACTIONS['backup-now'](),
      'r-ocr': () => Editor.open('scan'),
      'r-resume': () => { const f = State.files.find(x => x.bucket === 'drafts'); f ? Editor.open(f.kind, f.id) : Editor.open('doc'); },
      'r-sign': () => { const f = State.files.find(x => x.kind === 'pdf'); f ? Editor.open('pdf', f.id) : Editor.open('pdf'); },
      'r-compress': () => Editor.open('pdf'),
      'r-expense': () => Editor.open('sheet'),
      'r-failed': () => ACTIONS['backup-now']()
    };
    (map[el.dataset.id] || (() => toast('Opening suggestion…')))();
  },
  search(el) { $('#search-input').value = el.dataset.q; runSearch(el.dataset.q); },
  'clear-search'() { FileSearch.clear(); },
  /* The permission sheet explains what the microphone is for, once. After the
     person has read it, going through it again on every dictation is a wall
     between them and the feature, so it is shown only until it is accepted. */
  voice() {
    if (State.data.prefs.dictationAccepted) return SpeechFlow.voiceSearch();
    Sheets.permission('microphone');
  },

  /* split view, compare, shortcuts (§55) */
  'split-open'(el) { Sheet.close(); Split.show(el.dataset.id); },
  'split-close'() { Split.close(); },
  'split-swap'() { Split.swap(); },
  'cmp-with'(el) { CompareFlow.with(el.dataset.id); },
  shortcuts() { Shortcuts.show(); },

  /* read aloud + voice typing (§56) */
  'sp-play'() { SpeechFlow.play(); },
  'sp-pause'() { SpeechFlow.pause(); },
  'sp-stop'() { SpeechFlow.stop(); },
  'sp-listen-stop'() { SpeechFlow.stopListening(); },

  /* Cleared only once the person has actually opened the list and closed it —
     not on render, or the notice would vanish for anyone who saw the card
     without reading what was on it. */
  'purged-open'() { Sheets.purged(); },
  'purged-ok'() { State.clearPurge(); Sheet.close(); App.refresh(); },

  'backup-info'() { Sheets.backupInfo(); },
  /* create + import */
  'create-item'(el) {
    const id = el.dataset.id;
    // "From template" is a doorway to the library, not a blank document.
    if (id === 'template') return Library.open('paper');
    if (Gallery.SETS[id]) return Gallery.open(id);         // resumes and invoices start from a design
    Sheet.close();
    const map = {
      document: 'doc', spreadsheet: 'sheet', pdf: 'pdf', scan: 'scan', image: 'image',
      presentation: 'deck', form: 'form', invoice: 'invoice', resume: 'resume'
    };
    // These four have their own editors now, so they start from their own empty
    // structure rather than a document template shaped like one.
    const kind = map[id];
    const own = ['deck', 'form', 'invoice', 'resume'].includes(kind);
    Editor.open(kind, null, own ? null : TEMPLATES[id]);
  },
  async 'import-src'(el) {
    const src = el.dataset.id;
    if (src === 'camera') { Sheet.close(); return Editor.open('scan'); }
    if (src === 'drive') { Sheet.close(); return ACTIONS.restore(); }
    if (src === 'clipboard') { Sheet.close(); return importClipboard(); }
    Sheet.close();
    await importFiles();
  },

  /* permissions */
  async 'perm-allow'(el) {
    const k = el.dataset.id;
    Sheet.close();
    if (k === 'drive') return ACTIONS['backup-now']();
    if (k === 'camera') return Editor.open('scan');
    if (k === 'storage') return importFiles();
    if (k === 'microphone') { State.setPref('dictationAccepted', true); return SpeechFlow.voiceSearch(); }
    if (k === 'notifications') {
      try {
        const res = await Notification.requestPermission();
        toast(res === 'granted' ? 'Notifications on' : 'Notifications stay off');
      } catch { toast('Notifications are not supported here'); }
      return;
    }
    toast('Permission granted');
  },
  'perm-deny'() { Sheet.close(); toast('No problem — you can enable it later in Settings'); },
  perm(el) { Sheets.permission(el.dataset.id); },

  /* Drive */
  /** The delegated click handler passes the clicked element, so a scope is only
      a scope when it is actually an array of ids — see the batch Back up action. */
  async 'backup-now'(arg = null) {
    const ids = Array.isArray(arg) ? arg : null;
    Sheet.close();
    if (State.isGuest || !State.user) return toast('Sign in with Google to back up');
    if (!Auth.isLive) {
      State.set({ backup: 'syncing' });
      App.refresh();
      setTimeout(async () => {
        const scope = ids ? new Set(ids) : null;
        for (const f of await Storage.list()) {
          if (!scope || scope.has(f.id)) await Storage.patch(f.id, { backup: 'synced', updatedAt: f.updatedAt });
        }
        await Workspace.reload();
        // Reload first: whether anything is still waiting has to be read from
        // the refreshed list, not the one from before the run.
        State.set({ backup: State.pendingBackup() ? 'waiting' : 'synced', lastBackupAt: Date.now() });
        App.refresh();
        toast('Demo backup complete — add a Google client ID for real Drive sync');
      }, 1200);
      return;
    }
    toast('Backing up to your Drive…');
    try {
      const { uploaded, failed, both, saved, savedError } = await Drive.backupAll(null, ids);
      await Workspace.reload(); App.refresh();
      const files = `${uploaded} file${uploaded === 1 ? '' : 's'}`;
      toast(savedError ? `${files} backed up, but not your templates and quick text: ${savedError}`
        : failed ? `${uploaded} backed up, ${failed} failed`
        : both ? `${both === 1 ? 'One file was' : `${both} files were`} changed on another device too. Both copies are kept`
        : saved ? (uploaded ? `${files} backed up, with your templates and quick text` : 'Templates and quick text backed up') : uploaded ? `${files} backed up` : 'Everything is already backed up');
    } catch (err) {
      State.set({ backup: 'failed' });
      App.refresh();
      toast('Backup failed: ' + err.message);
    }
  },
  async restore() {
    if (!Auth.isLive) return toast('Add a Google client ID to restore from Drive');
    toast('Checking your Drive…');
    try {
      const { files: n, saved } = await Drive.restore();
      await Workspace.reload(); App.refresh();
      const got = [n && `${n} file${n === 1 ? '' : 's'}`, Saved.says(saved)].filter(Boolean).join(', ');
      toast(got ? `Restored ${got}` : 'Nothing new in Drive');
    } catch (err) { toast('Restore failed: ' + err.message); }
  },

  /* Signing */
  'sig-mode'(el) { SignFlow.mode = el.dataset.id; SignFlow.capture(); },
  'sig-clear'() { SignFlow.clearPad(); },
  'sig-font'(el) { SignFlow.setFont(+el.dataset.i); },
  'sig-pick'() { SignFlow.pickImage(); },
  'sig-next'() { SignFlow.next(); },
  'sig-use'(el) { SignFlow.useSaved(+el.dataset.i); },
  'sig-new'() { SignFlow.capture(); },
  'sig-forget'() { SignFlow.forgetSaved(); },
  'sig-toggle-remember'(el) { el.classList.toggle('on'); },

  async 'pdf-pick'(el) {
    Sheet.close();
    if (el.dataset.do in PDF_OPEN) {
      await Editor.open('pdf', el.dataset.id || null);
      if (!el.dataset.id) await Editor.active.openFile();
      const [act, val] = PDF_OPEN[el.dataset.do].split(':');
      return act && Editor.active?.bytes ? Editor.active.act(act, val) : undefined;
    }
    const rec = await Storage.get(el.dataset.id);
    const bytes = await Storage.bytes(el.dataset.id);
    if (!bytes) return toast('Could not read that file');
    if (el.dataset.do === 'sign') return SignFlow.start(bytes, rec);
    if (el.dataset.do === 'portal') return PortalFlow.start(rec);
    if (el.dataset.do === 'privacy') return PrivacyFlow.start(rec);
    if (el.dataset.do === 'export') return ExportFlow.start(rec);
    if (el.dataset.do === 'compress') return CompressFlow.start(bytes, rec);
    return ProtectFlow.start(bytes, rec);
  },

  'convert-run'(el) { ConvertFlow.run(el.dataset.id); },

  /* Template Studio */
  'tpl-list'() { TemplateStudio.list(); },
  'tpl-menu'(el) { TemplateStudio.menu(el.dataset.id); },
  'tpl-do'(el) { TemplateStudio.act(el.dataset.id, el.dataset.do); },
  'tpl-import'() { TemplateStudio.import(); },
  'tpl-export-all'() { Saved.toFile(); },

  'buy'(el) { ProFlow.buy(el.dataset.plan); },
  'pro-recheck'() { ProFlow.recheck(); },
  'shop-again'() { return Shop.fill(); },
  'shop-signin'() { Sheet.close(); App.show('login'); },
  'play-manage'() { return PlayStore.manage(); },

  /* Auto filing */
  'auto-filing'() { FilingFlow.open(); },
  'fr-list'() { FilingFlow.open(); },
  'fr-new'() { FilingFlow.create(); },
  'fr-open'(el) { FilingFlow.edit(el.dataset.id); },
  'fr-back'() { FilingFlow.editor(); },
  'fr-when-add'() { FilingFlow.addCondition(); },
  'fr-when-remove'(el) { FilingFlow.removeCondition(+el.dataset.i); },
  'fr-act-add'() { FilingFlow.addAction(); },
  'fr-act-remove'(el) { FilingFlow.removeAction(+el.dataset.i); },
  'fr-match'() { FilingFlow.toggleMatch(); },
  'fr-save'() { FilingFlow.save(); },
  'fr-preview'() { FilingFlow.preview(); },
  'fr-enable'() { FilingFlow.enable(); },
  'fr-disable'() { FilingFlow.disable(); },
  'fr-history'() { FilingFlow.history(); },
  'fr-delete'() { FilingFlow.remove(); },

  /* Projects */
  'projects'() { ProjectFlow.open(); },
  'pj-list'() { ProjectFlow.open(); },
  'pj-new'() { ProjectFlow.create(); },
  'pj-open'(el) { ProjectFlow.detail(el.dataset.id); },
  'pj-back'() { ProjectFlow.detail(ProjectFlow.current); },
  'pj-add-files'() { ProjectFlow.addFiles(); },
  'pj-drop'(el) { ProjectFlow.dropFile(el.dataset.fid); },
  'pj-add-checklist'() { ProjectFlow.addChecklist(); },
  'pj-checklist'(el) { ProjectFlow.openChecklist(el.dataset.id); },
  'pj-task-add'() { ProjectFlow.taskAdd(); },
  'pj-task-toggle'(el) { ProjectFlow.taskToggle(+el.dataset.i); },
  'pj-task-remove'(el) { ProjectFlow.taskRemove(+el.dataset.i); },
  'pj-menu'() { ProjectFlow.menu(); },
  'pj-do'(el) { ProjectFlow.act(el.dataset.do); },
  'pj-bundle'() { ProjectFlow.toBundle(); },
  'pj-add-to'(el) { ProjectFlow.addTo(el.dataset.id); },
  'sel-project'() {
    if (!Dashboard.selection?.size) return toast('Nothing selected');
    ProjectFlow.addTo([...Dashboard.selection]);
  },

  /* Checklists */
  'checklists'() { ChecklistFlow.open(); },
  'ck-list'() { ChecklistFlow.open(); },
  'ck-template'() { ChecklistFlow.fromTemplate(); },
  'ck-new'() { ChecklistFlow.create(); },
  'ck-open'(el) { ChecklistFlow.detail(el.dataset.id); },
  'ck-back'() { ChecklistFlow.detail(ChecklistFlow.current); },
  'ck-add'() { ChecklistFlow.add(); },
  'ck-item'(el) { ChecklistFlow.item(+el.dataset.i); },
  'ck-do'(el) { ChecklistFlow.act(+el.dataset.i, el.dataset.do); },
  'ck-menu'() { ChecklistFlow.menu(); },
  'ck-list-do'(el) { ChecklistFlow.listAct(el.dataset.do); },
  'ck-bundle'() { ChecklistFlow.toBundle(); },

  /* Document Bundle */
  'sel-bundle'() {
    if (!Dashboard.selection?.size) return toast('Nothing selected');
    BundleFlow.start([...Dashboard.selection]);
  },
  'merge-sheet'(el) { MergeFlow.useSheet(el.dataset.id); },
  'merge-run'() { MergeFlow.run(); },
  'merge-folder'(el) { MergeFlow.openFolder(el.dataset.id); },

  'health'(el) { ACTIONS['file-do']({ dataset: { do: 'health', id: el.dataset.id } }); },
  'health-fix'(el) { HealthFlow.fix(el.dataset.i); },

  'sg-add'() { SigningFlow.add(); },
  'sg-drop'(el) { SigningFlow.drop(+el.dataset.i); },
  'sg-order'(el) { SigningFlow.setOrder(el.dataset.v); },
  'sg-create'() { SigningFlow.create(); },
  'sg-sign'(el) { SigningFlow.sign(el.dataset.seq, el.dataset.signer); },
  'sg-audit'(el) { SigningFlow.audit(el.dataset.seq); },
  'sg-back'(el) { SigningFlow.status(el.dataset.seq); },
  'sg-cert'(el) { SigningFlow.certificate(el.dataset.seq); },
  'sg-stop'(el) { SigningFlow.stop(el.dataset.seq); },

  'vf-open'() { VerifyFlow.open(); },
  'vf-run'(el) { VerifyFlow.run(el.dataset.deep === '1'); },
  'vf-test'() { VerifyFlow.test(); },
  'vf-restore'() { VerifyFlow.restore(); },

  'sync-open'() { SyncFlow.open(); },
  'sync-run'() { SyncFlow.run(); },
  /* The trash is a filter on the files tab, not a screen of its own. */
  'show-trash'() {
    Sheet.close();
    Dashboard.openFolder = null;
    Dashboard.filesFilter = 'trash';
    App.showTab('files');
    Dashboard.renderFilesTab();
  },

  'expiry-open'() { ExpiryFlow.open(); },
  'expiry-menu'(el) { ExpiryFlow.menu(el.dataset.id); },
  'expiry-do'(el) { ExpiryFlow.act(el.dataset.id, el.dataset.do); },

  'sel-archive'() {
    if (!Dashboard.selection?.size) return toast('Nothing selected');
    ArchiveFlow.start([...Dashboard.selection]);
  },
  'ar-build'() { ArchiveFlow.build(); },
  'ar-download'() { ArchiveFlow.download(); },

  'bd-toggle'(el) { BundleFlow.toggle(el.dataset.k); },
  'bd-output'(el) { BundleFlow.setOutput(el.dataset.v); },
  'bd-up'(el) { BundleFlow.move(+el.dataset.i, -1); },
  'bd-down'(el) { BundleFlow.move(+el.dataset.i, 1); },
  'bd-remove'(el) { BundleFlow.remove(+el.dataset.i); },
  'bd-section'() { BundleFlow.addSection(); },
  'bd-build'() { BundleFlow.build(); },
  'bd-back'() { BundleFlow.render(); },
  'bd-save'() { BundleFlow.save(); },
  'bd-download'() { BundleFlow.download(); },

  /* Privacy Share */
  'pv-toggle'(el) { PrivacyFlow.toggle(el.dataset.k); },
  'pv-run'() { PrivacyFlow.run(); },
  'pv-back'() { PrivacyFlow.render(); },
  'pv-save'() { PrivacyFlow.save(); },
  'pv-share'() { PrivacyFlow.share(); },

  /* Portal Submission */
  'pt-use'(el) { PortalFlow.use(el.dataset.id); },
  'pt-fix'() { PortalFlow.fix(); },
  'pt-save'() { PortalFlow.save(); },

  /* Activity & Undo */
  'activity'() { ActivityFlow.open(); },
  'act-undo'(el) { ActivityFlow.undo(el.dataset.id); },
  'act-redo'(el) { ActivityFlow.redo(el.dataset.id); },
  'act-clear'() { ActivityFlow.clear(); },

  /* Brand Kit */
  'brand-list'() { BrandFlow.list(); },
  'brand-new'() { BrandFlow.edit(null); },
  'brand-logo'() { BrandFlow.pickLogo(); },
  'brand-logo-clear'() { BrandFlow.clearLogo(); },
  'brand-toggle-default'(el) { el.classList.toggle('on'); },
  'brand-save'() { BrandFlow.save(); },
  'brand-menu'(el) { BrandFlow.menu(el.dataset.id); },
  'brand-do'(el) { BrandFlow.act(el.dataset.id, el.dataset.do); },

  /* OCR review */
  'ocr-word'(el) { ReviewFlow.edit(+el.dataset.i); },
  'ocr-prev'() { ReviewFlow.go(-1); },
  'ocr-next'() { ReviewFlow.go(1); },
  'ocr-save'() { ReviewFlow.save(); },
  'ocr-pdf'() { ReviewFlow.exportPdf(); },
  'ocr-txt'() { ReviewFlow.exportText(); },
  'ocr-close'() { ReviewFlow.close(); },
  'ocr-review'() { ReviewFlow.start(OcrFlow.rec, OcrFlow.results); },

  /* Scanner cleanup */
  'cu-toggle'(el) { CleanupFlow.toggle(el.dataset.k); },
  'cu-apply'() { CleanupFlow.apply(); },
  'cu-back'() { CleanupFlow.render(); },

  /* Redaction */
  'rd-find'() { RedactFlow.find(); },
  'rd-mode'(el) { RedactFlow.mode = el.dataset.v; RedactFlow.preview(); },
  'rd-apply'() { RedactFlow.apply(); },
  'rd-back'() { RedactFlow.render(); },

  /* Print centre */
  'pr-per'(el) { PrintFlow.set('perSheet', el.dataset.v); },
  'pr-paper'(el) { PrintFlow.set('paper', el.dataset.v); },
  'pr-orient'(el) { PrintFlow.set('orientation', el.dataset.v); },
  'pr-go'() { PrintFlow.go(); },
  'pr-save'() { PrintFlow.save(); },

  /* Storage cleaner */
  'cl-open'() { CleanerFlow.open(); },
  'dupe-keep'(el) { DuplicateFlow.keep = el.dataset.v; DuplicateFlow.render(); },
  'cl-trash'() { CleanerFlow.emptyTrash(); },
  'cl-orphans'() { CleanerFlow.orphans(); },
  'cl-versions'() { CleanerFlow.trimVersions(); },

  /* Backup */
  'bk-settings'() { BackupFlow.settings(); },
  'bk-toggle'(el) { BackupFlow.toggle(el.dataset.k); },
  'bk-every'(el) { BackupFlow.setEvery(el.dataset.v); },
  'bk-folder'(el) { BackupFlow.toggleFolder(el.dataset.id); },
  'bk-failures'() { BackupFlow.failures(); },
  'bk-retry'() { BackupFlow.retry(); },
  'bk-back'() { BackupFlow.settings(); },
  'bk-restore'() { BackupFlow.restore(); },
  'bk-pull'() { BackupFlow.pull(); },
  'bk-saved'() { BackupFlow.bringSaved(); },
  'bk-keep'(el) { BackupFlow.resolve(+el.dataset.i, 'keep'); },
  'bk-take'(el) { BackupFlow.resolve(+el.dataset.i, 'take'); },

  /* Version history */
  'ver-menu'(el) { VersionsFlow.menu(el.dataset.id); },
  'ver-do'(el) { VersionsFlow.act(el.dataset.id, el.dataset.do); },
  'ver-back'() { VersionsFlow.refresh(); },
  'ver-mark'() { VersionsFlow.mark(); },

  /* Export Centre */
  'exp-preset'(el) { ExportFlow.runPreset(el.dataset.id); },
  'exp-custom'() { ExportFlow.custom(); },
  'exp-format'(el) { ExportFlow.setFormat(el.dataset.v); },
  'exp-quality'(el) { ExportFlow.setQuality(el.dataset.v); },
  'exp-toggle'(el) { el.classList.toggle('on'); },
  'exp-run'() { ExportFlow.runCustom(); },
  'exp-back'() { ExportFlow.render(); },
  'exp-save'() { ExportFlow.save(); },
  'exp-download'() { ExportFlow.download(); },
  'exp-share'() { ExportFlow.share(); },

  /* Compress */
  'cmp-preset'(el) { CompressFlow.setPreset(el.dataset.id); },
  'cmp-size'(el) { CompressFlow.setSize(Number(el.dataset.bytes)); },
  'cmp-toggle-text'(el) { el.classList.toggle('on'); },
  'cmp-run'() { CompressFlow.run(); },
  'cmp-save'() { CompressFlow.save(); },
  'cmp-again'() { CompressFlow.render(); },

  /* Protect */
  'pw-apply'() { ProtectFlow.apply(); },
  'pw-unlock'() { ProtectFlow.unlock(); },
  'pw-print'(el) { ProtectFlow.setPerm('print', el.dataset.v); },
  'pw-modify'(el) { ProtectFlow.setPerm('modify', el.dataset.v); },
  'pw-toggle-extract'(el) { el.classList.toggle('on'); ProtectFlow.perms.extract = el.classList.contains('on'); },

  /* OCR */
  ocr(el) { OcrFlow.runOnFile(el.dataset.id, { straightTo: el.dataset.to || null }); },
  'ocr-cancel'() { Sheet.close(); toast('Stopped. Nothing was changed'); },
  'ocr-save-doc'() { OcrFlow.saveAsDocument(); },
  'ocr-searchable'() { OcrFlow.saveSearchablePdf(); },
  'ocr-copy'() { OcrFlow.copyText(); },
  'wf-open'(el) { el?.dataset?.id ? WatchedFlow.detail(el.dataset.id) : WatchedFlow.open(); },
  'wf-add'() { WatchedFlow.add(); },
  'wf-import'(el) { WatchedFlow.importNow(el.dataset.id); },
  'wf-skip'(el) { WatchedFlow.startFromToday(el.dataset.id); },
  'wf-forget'(el) { WatchedFlow.forget(el.dataset.id); },

  'cu-split'() { CleanupFlow.split(); },
  'ocr-table'() { OcrFlow.saveTable(); },
  'ocr-fields'() { OcrFlow.fieldsFound(); },
  'ocr-copy-field'(el) {
    navigator.clipboard?.writeText(el.dataset.v).then(
      () => toast('Copied'), () => toast('Could not copy'));
  },

  /* prefs + profile */
  pref(el) { State.setPref(el.dataset.k, el.dataset.v); App.refresh(); },
  'toggle-motion'() {
    const on = State.data.prefs.motion !== 'reduced';
    State.setPref('motion', on ? 'reduced' : 'full');
    App.refresh();
    toast(on ? 'Animation minimised' : 'Animation restored');
  },
  'toggle-contrast'() {
    const on = State.data.prefs.contrast !== 'high';
    State.setPref('contrast', on ? 'high' : 'normal');
    App.refresh();
    toast(on ? 'High contrast on' : 'High contrast off');
  },

  async 'storage-info'() {
    const live = State.files, size = f => f.size || 0, all = live.reduce((n, f) => n + size(f), 0), trashed = State.trash.reduce((n, f) => n + size(f), 0);
    let est = null;
    try { est = await navigator.storage?.estimate?.(); } catch { /* unsupported */ }
    const copy = Keeper.on ? await Keeper.size() : 0, kept = Keeper.on ? Keeper.says() : null;
    const show = n => n ? humanSize(n) : '0 B', files = n => `${n} file${n === 1 ? '' : 's'}`;
    const row = (is, t, d, end = '') => `<div class="st-row"><span class="b-icon">${icon(is)}</span><div class="st-words"><div class="t">${t}</div><div class="d">${d}</div></div>${end}</div>`;
    const browser = { granted: 'This device has agreed to keep them', refused: 'If this device runs very short of space, the browser may clear them. Turn on backup to be safe' };

    Face.now = 'home/storage';
    Sheet.open(`
      <h2 id="sheet-title">Storage</h2>
      <p class="sheet-sub">Everything Fylunor holds is on this device.</p>
      <div class="st-top"><div><b>${show(all)}</b><span>${files(live.length)}</span></div>
        ${est?.usage != null || copy ? `<div><b>${show((est?.usage || 0) + copy)}</b><span>with the app’s own files${copy ? ' and safe copy' : ''}</span></div>` : ''}</div>
      ${live.length ? `<h3 class="st-h">What takes the space</h3>${Sheets.kindBars(live)}` : ''}
      <h3 class="st-h">Kept safe</h3>
      <div class="st-list">
        ${kept ? row('i-shield', 'Safe copy', kept.d, `<span class="chip"${kept.ok ? ' data-tone="ok"' : ''}>${kept.ok ? 'On' : Keeper.halted || Keeper.failed ? 'Not made' : 'Working'}</span>`)
          : browser[State.data.storagePersist] ? row('i-shield', 'In this browser', browser[State.data.storagePersist]) : ''}
        ${NativeFiles.fs ? row('i-files', 'Files you save to the phone', 'In your file manager: Documents, then Fylunor') : ''}
        ${trashed || State.trash.length ? row('i-trash', 'In the trash', `${files(State.trash.length)}, ${show(trashed)}. Erased ${TRASH_DAYS} days after deletion`) : ''}
        ${row('i-brush', 'Clean up', 'Old versions, copies and leftovers', '<button class="btn btn-ghost btn-sm" data-act="cl-open">Open</button>')}
      </div>`);
  },
  customise() { Sheets.customise(); },
  pin(el) {
    const on = State.togglePin(el.dataset.id);
    el.classList.toggle('is-pinned', on);
    Dashboard.renderHomeBody(); Dashboard.renderToolsTab();
  },
  'cat-toggle'(el) {
    const hidden = State.toggleCategory(el.dataset.id);
    el.classList.toggle('on', !hidden);
    Dashboard.renderHomeBody(); Dashboard.renderToolsTab();
  },
  /* Routed through ProFlow so that turning Pro OFF states what stops first —
     the specification asks for the warning before the first limitation bites. */
  'toggle-plan'() { ProFlow.toggle(); },
  'pro-settings'() { ProFlow.settings(); },
  'pro-expiry'() { ProFlow.expiry(); },
  'pro-cancel'() { Leaving.cancelPro(); },
  'pro-cancel-go'(el) { return Leaving.cancelGo(el); },
  'account-delete'() { Leaving.deleteAccount(); },
  'account-code'(el) { return Leaving.sendCode(el); },
  'account-delete-go'(el) { return Leaving.deleteGo(el); },
  upgrade(el) { Sheets.upgrade(el?.dataset?.id || null); },
  'replay-onboarding'() { Onboarding.go(0); App.show('onboarding'); },
  async signout() { await Auth.signOut(); toast('Signed out'); App.show('login'); },
  tour() { toast('Tap Create, Scan, Import or Convert to get started'); },

  /* misc */
  'setup-google'() { Sheets.setupGoogle(); },
  'close-sheet'() { Sheet.close(); },
  'ad-privacy'() { Ads.changePrivacy(); },
  legal(el) { Sheets.legal(el.dataset.legal); }
};

/* =========================================================
   Tool routing — every tool button lands in a real editor
   ========================================================= */
const TOOL_ROUTES = {
  doc: ['doc-new', 'doc-edit', 'letter', 'report', 'templates'],
  deck: ['deck-new'],
  form: ['form-new'],
  invoice: ['invoice-new'],
  resume: ['resume'],
  sheet: ['sheet-new', 'sheet-csv', 'sheet-expense', 'sheet-budget', 'sheet-charts'],
  pdf: ['pdf-markup', 'pdf-fill', 'pdf-merge', 'pdf-split', 'pdf-compress', 'pdf-convert', 'pdf-export', 'portal', 'privacy', 'pdf-sign', 'pdf-protect', 'pdf-organise', 'img-pdf'],
  image: ['img-resize', 'img-compress', 'img-convert', 'img-bg', 'img-passport'],
  scan: ['scan-doc', 'scan-receipt', 'scan-id', 'scan-book', 'scan-board', 'scan-ocr', 'scan-table']
};

/** A template in its editor, asking for whatever it has left blank. */
async function openTemplate(t) {
  await Editor.open(t.kind, null, { name: t.name, content: t.content, page: t.page });
  if (t.kind === 'doc' && Editor.active?.showBlanks) DocFill.ask(Editor.active, { fresh: true });
}

function runTool(id) {
  if (ToolKit.has(id)) { State.noteToolUsed(id); return ToolKit.start(id).catch(err => { console.warn(err); toast(err.message || 'That did not work'); }); }
  const kind = Object.keys(TOOL_ROUTES).find(k => TOOL_ROUTES[k].includes(id));
  if (!kind) return toast('That tool is not available yet');
  State.noteToolUsed(id);

  // A few tools are the same editor opened with a starting point. The resume
  // and invoice tools now route to their own editors, so neither seeds a
  // document template any more.
  const seeds = {
    'sheet-expense': TEMPLATES.expense, 'sheet-budget': TEMPLATES.budget
  };
  // OCR runs over an existing scan or image rather than opening the scanner
  if (id === 'scan-ocr') return pickForOcr();
  // The same reading, taken straight through to the spreadsheet
  if (id === 'scan-table') return pickForOcr('table');
  // Templates open the library rather than one fixed starting point
  if (id === 'templates') return Library.open('paper');
  if (id === 'letter' || id === 'report') return Library.open(id);
  if (Gallery.SETS[kind]) return Gallery.open(kind);
  // Conversion tools share the one Convert panel
  if (id === 'pdf-convert' || id === 'img-convert' || id === 'img-pdf') return ConvertFlow.open();
  if (id === 'sheet-csv') return openSheetFile();
  if (id === 'sheet-charts') return openChart();
  if (id === 'img-passport') return PhotoMaker.start();
  if (IMAGE_PANELS[id]) return openImageAt(IMAGE_PANELS[id]);
  // Sign, protect and compress act on an existing PDF
  if (id === 'doc-edit') return DocEdit.start();
  if (id === 'pdf-markup') return pickPdf('markup');
  if (id === 'pdf-fill') return pickPdf('fill');
  if (id === 'pdf-merge') return pickPdf('merge');
  if (id === 'pdf-split') return pickPdf('split');
  if (id === 'pdf-organise') return pickPdf('pages');
  if (id === 'pdf-sign') return pickPdf('sign');
  if (id === 'pdf-protect') return pickPdf('protect');
  if (id === 'pdf-compress') return pickPdf('compress');
  if (id === 'pdf-export') return pickPdf('export');
  if (id === 'portal') return pickPdf('portal');
  if (id === 'privacy') return pickPdf('privacy');

  Editor.open(kind, null, seeds[id] || null);
}

/** The image editor, with a picture in it and the right tools showing. */
const IMAGE_PANELS = { 'img-resize': 'size', 'img-compress': 'save', 'img-bg': 'back' };
async function openImageAt(panel) {
  const got = await Pic.choose(panel === 'back' ? 'Remove the background of which picture?' : 'Which picture?');
  if (!got) return;
  await Editor.open('image', got.rec?.id || null, got.rec ? null : { name: got.name, content: got.blob });
  Editor.active?.start?.(panel);
}

/** These open the PDF editor, straight at the part that was asked for. */
const PDF_OPEN = { open: '', markup: 'tool:mark', fill: '', merge: 'merge', split: 'pages', pages: 'pages' };

/** Choose which stored PDF to sign or protect. */
function pickPdf(what) {
  /* Export renders more than PDFs — images and the four JSON-backed editors all
     have a PDF exporter, so offering only PDFs here would hide most of them. */
  const pdfs = ['export', 'portal', 'privacy'].includes(what)
    ? State.files.filter(f => ExportCentre.supports(f.kind) || f.kind === 'scan')
    : State.files.filter(f => f.kind === 'pdf' || f.kind === 'scan');
  if (!pdfs.length) {
    toast(what === 'export' ? 'Nothing to export yet — create or import a file first' : 'No PDFs yet — import one or make a scan first');
    return Editor.open('pdf');
  }
  const copy = {
    open: ['Open which PDF?', 'From the files kept here.'],
    markup: ['Write on which PDF?', 'Highlight, draw, type and tick.'],
    fill: ['Fill in which form?', 'Tap a box to fill it. On a form without boxes, type anywhere with Text.'],
    merge: ['Which PDF comes first?', 'Then choose the PDFs to add after it.'],
    split: ['Take pages from which PDF?', 'Choose pages and keep them as a new file.'],
    pages: ['Sort the pages of which PDF?', 'Move, turn, copy or delete pages.'],
    sign: ['Sign which PDF?', 'A visible signature drawn onto the page.'],
    protect: ['Protect which PDF?', 'AES-256 password protection, applied on this device.'],
    compress: ['Compress which PDF?', 'Make the file smaller without uploading it anywhere.'],
    export: ['Export which file?', 'Presets for upload limits, print, grayscale and page images.'],
    portal: ['Prepare which file?', 'Check it against what an upload form requires, and fix what can be fixed.'],
    privacy: ['Share which file safely?', 'Make a copy with information removed, watermarked for one recipient.']
  }[what];
  Sheet.open(`
    <h2 id="sheet-title">${copy[0]}</h2>
    <p class="sheet-sub">${copy[1]}</p>
    <div class="section" style="margin-top:var(--s4)">
      ${pdfs.map(f => `
        <button class="rec" data-act="pdf-pick" data-do="${what}" data-id="${f.id}">
          <span class="glyph">${icon('i-pdf')}</span>
          <span class="rec-body"><span class="t">${esc(f.name)}</span><span class="d">${esc(f.edited)} · ${humanSize(f.size)}</span></span>
          <span class="go">${icon('i-chev')}</span>
        </button>`).join('')}
    </div>
    ${PDF_OPEN[what] !== undefined ? `<button class="btn btn-ghost" style="width:100%;margin-top:var(--s4)" data-act="pdf-pick" data-do="${what}">Choose another file</button>` : ''}`);
}

/** Choose which stored file to run OCR on. */
/**
 * @param straightTo 'table' for the photo-to-spreadsheet tool, which reads the
 *                   picture and opens the spreadsheet without the stop in
 *                   between. Null for plain Extract.
 */
function pickForOcr(straightTo = null) {
  const candidates = State.files.filter(f => f.kind === 'scan' || f.kind === 'image');
  if (!candidates.length) {
    toast('Scan a document or import an image first');
    return Editor.open('scan');
  }
  Sheet.open(`
    <h2 id="sheet-title">${straightTo === 'table' ? 'Photo to spreadsheet' : 'Extract text'}</h2>
    <p class="sheet-sub">${straightTo === 'table'
      ? 'Pick the picture with the table in it. A table running over several pages comes across as one sheet.'
      : 'OCR works on Fylunor scans and images.'}</p>
    <div class="section" style="margin-top:var(--s4)">
      ${candidates.map(f => `
        <button class="rec" data-act="ocr" data-id="${f.id}"${straightTo ? ` data-to="${straightTo}"` : ''}>
          <span class="glyph">${icon(f.kind === 'scan' ? 'i-scan' : 'i-image')}</span>
          <span class="rec-body"><span class="t">${esc(f.name)}</span><span class="d">${esc(f.edited)}</span></span>
          <span class="go">${icon('i-chev')}</span>
        </button>`).join('')}
    </div>`);
}

/* =========================================================
   Move a file into a folder — or out of one
   ========================================================= */
function moveToFolder(rec) {
  const current = rec.folderId || null;
  const rows = [
    ...State.folders.map(d => [d.id, d.name, `${d.count} file${d.count === 1 ? '' : 's'}`]),
    [null, 'All files', 'Not in any folder']
  ].filter(([id]) => id !== current);   // moving somewhere it already is does nothing

  Sheet.open(`
    <h2 id="sheet-title">Move "${esc(rec.name)}"</h2>
    <p class="sheet-sub">${current ? `Currently in ${esc(State.folderById(current)?.name || 'a folder')}.` : 'Currently not in a folder.'}</p>
    <div class="section" style="margin-top:var(--s4)">
      ${rows.length ? rows.map(([id, label, sub]) => `
        <button class="rec" data-act="move-to" data-id="${rec.id}" ${id ? `data-folder="${id}"` : ''}>
          <span class="glyph${id ? ' is-file' : ''}">${id ? kindArt('folder') : icon('i-home')}</span>
          <span class="rec-body"><span class="t">${esc(label)}</span><span class="d">${esc(sub)}</span></span>
          <span class="go">${icon('i-chev')}</span>
        </button>`).join('')
      : `<p class="tiny">You have no folders yet. Create one from the Files tab.</p>`}
    </div>
    <button class="btn btn-quiet" style="margin-top:var(--s4)" data-act="close-sheet">Cancel</button>`);
}

/** The words a form or an invoice actually contains, with the JSON scaffolding left
    out. Used by search; a parse failure just yields nothing to match. */
function plainTextOf(kind, raw) {
  try {
    const d = JSON.parse(raw);
    if (kind === 'invoice') {
      return Bill.plain(Bill.read(d));
    }
    if (kind === 'resume') {
      return Cv.plain(Cv.read(d));
    }
    const form = FormKit.read(raw), sets = [form.answers, ...form.entries.map(e => e.answers)];
    return [form.look.about, ...form.fields.map(f => [f.label, f.hint, ...(f.options || []), ...(f.rows || [])].filter(Boolean).join(' ')),
            ...sets.flatMap(a => form.fields.map(f => FormKit.words(form, f, a)))].filter(Boolean).join('\n');
  } catch {
    return '';
  }
}

/* =========================================================
   Search — names plus the text inside documents and sheets
   ========================================================= */
const FileSearch = {
  run: 0, kept: new Map(),                       // what each file says, until it is changed
  pdfs: new Map(),                               // the same for PDFs, page by page
  MOST: 80, HEAVY: 40 * 1048576,                 // pages read, and the largest PDF opened for it

  /** The words on each page of a PDF. One that is locked or broken has none, and is not tried again. */
  async pages(f) {
    const had = this.pdfs.get(f.id); if (had?.at === f.updatedAt) return had.pages;
    let pages = [];
    if (!((f.size || 0) > this.HEAVY)) try { pages = (await PdfView.textPages(new Uint8Array(await Storage.bytes(f.id)), undefined, this.MOST)).map(p => p.replace(/\s+/g, ' ').toLowerCase()); } catch { /* locked, or not really a PDF */ }
    this.pdfs.set(f.id, { at: f.updatedAt, pages }); return pages;
  },

  /** The words inside one file, and what to call the place. Null where there are none to read. */
  async inside(f) {
    const had = this.kept.get(f.id); if (had && had.at === f.updatedAt && f.kind !== 'pdf' && f.kind !== 'image' && f.kind !== 'scan') return had;
    let where = null, text = '';
    if (f.kept && f.kind !== 'pdf') { /* kept as it came: nothing here can read it */ }
    else if (f.kind === 'doc') { where = 'the text'; text = DocHtml.text(await Storage.text(f.id)); }
    else if (f.kind === 'sheet') { where = 'a cell'; text = SheetBook.words(await Storage.text(f.id)); }
    else if (f.kind === 'deck') { where = 'a slide'; text = (await PptxOut.words(await Storage.blob(f.id)).catch(() => [])).flatMap(s => [s.title, ...s.body]).join('\n'); }
    else if (f.kind === 'text') { where = 'the text'; const b = await Storage.bytes(f.id); text = b ? TextFile.read(new Uint8Array(b)).text : ''; }
    // The words, not the JSON: a match on "options" or "layout" because they are keys would be noise.
    else if (['form', 'invoice', 'resume'].includes(f.kind)) { where = { form: 'the form', invoice: 'the invoice', resume: 'the resume' }[f.kind]; text = plainTextOf(f.kind, await Storage.text(f.id)); }
    else { where = 'scanned text'; text = (await Storage.get(f.id))?.props?.ocrText || ''; }       // once OCR has read it
    const out = { at: f.updatedAt, where, text: String(text || '').toLowerCase() }; this.kept.set(f.id, out); return out;
  },

  /** Names, tags and folders at once; what is inside the files follows. A newer search ends an older one. */
  async look(query) {
    const me = ++this.run, q = query.trim(), want = q.toLowerCase().split(/\s+/).filter(Boolean);
    Dashboard.selection = null;
    if (!want.length) { Dashboard.searchResults = null; Dashboard.renderFilesTab(); return null; }
    const has = t => want.every(w => t.includes(w)), found = new Map(), rest = [], files = [...State.files], ids = new Set(files.map(f => f.id));
    for (const m of [this.kept, this.pdfs]) for (const id of m.keys()) if (!ids.has(id)) m.delete(id);        // deleted, or moved to the Vault: not held on to
    for (const f of files) {
      const name = f.name.toLowerCase(), tags = (f.tags || []).join(' ').toLowerCase(), folder = (f.folderId && State.folderById(f.folderId)?.name || '').toLowerCase();
      if (has(name)) found.set(f.id, ''); else if (has(`${name} ${tags}`)) found.set(f.id, 'a tag'); else if (has(`${name} ${tags} ${folder}`)) found.set(f.id, 'the folder'); else rest.push(f);
    }
    const show = busy => {
      const by = [...found].map(([id, where]) => ({ id, where }));
      Dashboard.searchResults = { query: q, busy, hits: [...by.filter(h => !h.where), ...by.filter(h => h.where)] }; Dashboard.renderFilesTab();
    };
    show(rest.length > 0); let last = performance.now(), n = found.size;
    for (const f of rest.sort((a, b) => (a.kind === 'pdf') - (b.kind === 'pdf'))) {              // PDFs take longest, so they come last
      const t = await this.inside(f).catch(() => null); if (me !== this.run) return null;
      if (t && has(`${f.name.toLowerCase()} ${t.text}`)) found.set(f.id, t.where);
      else if (f.kind === 'pdf' && q.length > 1) {
        const pages = await this.pages(f); if (me !== this.run) return null;
        const at = pages.findIndex(has); if (at >= 0) found.set(f.id, `page ${at + 1}`); else if (has(`${f.name.toLowerCase()} ${pages.join(' ')}`)) found.set(f.id, 'the PDF');
      }
      if (found.size > n && performance.now() - last > 350) { n = found.size; show(true); last = performance.now(); }
    }
    if (rest.length) show(false);
    return found.size;
  },

  remember(q) {
    q = q.trim().toLowerCase(); if (!q) return;
    State.set({ recentSearches: [q, ...State.data.recentSearches.filter(r => r !== q)].slice(0, 6) }); Dashboard.renderRecents();
  },
  clear() { this.run++; $('#tab-files .search input').value = ''; Dashboard.selection = null; Dashboard.searchResults = null; Dashboard.renderFilesTab(); }
};

/** A search asked for elsewhere: Home, a recent one, the voice. */
async function runSearch(query) {
  if (!query.trim()) return;
  FileSearch.remember(query); $('#tab-files .search input').value = query.trim();
  App.showTab('files');
  const n = await FileSearch.look(query);
  if (n !== null) toast(n ? `${n} result${n === 1 ? '' : 's'}` : 'Nothing matched');
}

/* =========================================================
   Import
   ========================================================= */
/**
 * Import files into the workspace.
 *
 * @param dropped files already in hand — from a drag from the desktop (§55).
 *                Omitted, it asks for them. Everything after this point is the
 *                same either way, so a dropped file gets the same conversion,
 *                original-preservation and reporting as a picked one.
 */
async function importFiles(dropped = null) {
  const files = dropped?.length ? dropped : await pickFile('*/*', true);
  if (!files?.length) return;
  let n = 0;
  const said = [];
  for (const f of files) {
    const got = await bringIn(f);
    n += got.n;
    if (got.note) said.push({ name: f.name, note: got.note, id: got.rec && got.n > 1 ? got.rec.id : undefined });
  }
  await Workspace.reload();
  App.refresh();
  if (said.length) return Sheets.imported(said, n);
  toast(`Imported ${n} file${n === 1 ? '' : 's'}`);
}

/**
 * One file, into the workspace.
 *
 * Kinds that are edited as they are (PowerPoint, PDF, pictures, plain text) go in
 * whole. The rest are read into something editable, and the ORIGINAL is kept beside
 * it. §4: preserve the original, say why it cannot be edited, and offer conversion.
 * Losing the .odt someone imported would be the single worst outcome here.
 * @param wait for a file with a pop-up that can be closed: `still` is asked before the first
 *             save, and OpenFile.STOP thrown when it says no; `again()` shows the pop-up anew.
 *             Once one file of a pair is saved, the other always follows.
 * @returns {{rec, note, n}} `rec` is the one to open, none when there is nothing to edit
 */
async function bringIn(f, old = null, reader = null, wait = null) {
  let begun = false;
  const go = async () => { if (!begun && wait && !await wait.still.settled()) throw OpenFile.STOP; begun = true; };
  f = await OpenFile.right(f);
  /* Read by way of another file: a locked one opened, a scan as pages, a photo the
     browser cannot show. What came is kept beside what was made from it. */
  const via = async (g, note, more = {}) => {
    const got = await bringIn(g, null, null, wait), props = { ...(old?.props || {}), preservedOriginal: true, convertedTo: got.rec?.id, format: Formats.ext(f.name), ...more };
    await Storage.save(old ? { ...old, props } : { name: f.name, kind: kindFromName(f.name), bucket: 'recent', props }, f); return { rec: got.rec, note: note || got.note, n: got.n + (old ? 0 : 1) };
  };
  const save = async (more, body) => { await go(); return Storage.save({ name: f.name, kind: kindFromName(f.name), bucket: 'recent', ...more }, body); };
  const keep = async why => ({ kept: await save({ props: { preservedOriginal: true, format: Formats.ext(f.name), why } }, f), note: why, n: 1 });
  try {
    if (OpenFile.HEIC.test(f.name)) { const g = await OpenFile.heic(f); return g ? via(g, 'Opened as a JPG copy. The original is kept too.') : keep('This is an iPhone photo (HEIC). It opens in the Fylunor app on an Android phone, but not in this browser.'); }
    if (OpenFile.TIFF.test(f.name)) { const g = await TiffRead.pdf(f); return via(new File([g.blob], f.name.replace(/\.tiff?$/i, '.pdf')), `Opened as a PDF with ${g.pages} page${g.pages === 1 ? '' : 's'}. The original is kept too.`); }
    if (/\.svg$/i.test(f.name)) { const g = await OpenFile.svg(f); if (g) return via(g, 'Opened as a PNG copy. The original is kept too.'); }
    if (/\.psd$/i.test(f.name)) return await via(await OpenMore.photoshop(f), 'Opened as a PNG copy, flat, without its layers. The original is kept too.');
    if (OpenMore.RAW.test(f.name)) { const g = await OpenMore.camera(f); return await via(g.file, `Opened as a JPG, ${g.w} × ${g.h}. The original is kept too.`); }
    if (OpenFile.APPLE.test(f.name)) { const g = await OpenFile.apple(f); if (g) return via(g.file, g.note); }
    const lock = /\.(doc|dot|xls|xlt|ppt|pps|pot)[xm]?$/i.test(f.name) && await OfficeLock.of(f);
    if (lock) { const g = await OpenFile.unlock(f, lock).catch(err => { if (err !== OpenFile.STOP || wait) throw err; return null; }); wait?.again(); if (g) return via(g, 'Opened as a copy without its password. The locked original is kept too.', { locked: true }); if (old) return { note: 'It is still locked.', n: 0 }; const why = 'This file has a password. Open it again and type the password to use it.'; await save({ props: { preservedOriginal: true, format: Formats.ext(f.name), locked: true, why } }, f); return { note: why, n: 1 }; }
  } catch (err) { if (err === OpenFile.STOP) throw err; console.warn(err); return old ? { note: err.message, n: 0 } : keep(err.message || 'It could not be read, so it was kept as it is.'); }
  if (reader || Formats.canRead(f.name)) {
    let out;
    try { out = await (reader ? reader(f) : Formats.read(f)); }
    catch (err) { console.warn(err); return keep(err.message || 'It could not be read, so it was kept as it is.'); }
    // The editable copy first, so the original can point at it.
    const rec = await save({ name: f.name.replace(/\.[^.]+$/, ''), kind: out.kind, props: out.page ? { page: out.page } : {} }, out.content);
    await save({ props: { preservedOriginal: true, convertedTo: rec.id, format: Formats.ext(f.name) } }, f);
    return { rec, note: out.note, n: 2 };
  }
  if (Formats.NATIVE.test(f.name)) {
    let plain = null, macros = false;
    try { const p = await Pptx.open(f); if (!/\.pptx$/i.test(f.name)) { macros = p.ordinary(); plain = await p.save(); } p.close(); }
    catch (err) { console.warn(err); return keep(new Uint8Array(await f.slice(0, 1).arrayBuffer())[0] === 0xD0 ? 'This presentation is locked with a password. Take the password off in PowerPoint, then bring it in again.' : err.message); }
    if (!plain) return { rec: await save({}, f), n: 1 };
    const rec = await save({ name: f.name.replace(/\.[^.]+$/, '.pptx'), kind: 'deck' }, plain);
    if (!macros) return { rec, n: 1 };
    await save({ props: { preservedOriginal: true, convertedTo: rec.id, format: 'pptm' } }, f);
    return { rec, note: 'Opened as a copy without its macros. The original is kept too.', n: 2 };
  }
  const kind = kindFromName(f.name), sure = kind !== 'doc' || /^image\/|\/pdf$/.test(f.type);
  if (sure) return { rec: await save(kind === 'doc' ? { kind: /pdf$/.test(f.type) ? 'pdf' : 'image' } : {}, f), n: 1 };
  // A name that says nothing. If what is inside is letters, it can be edited as letters.
  if (!Formats.KEPT[Formats.ext(f.name)] && await TextFile.is(f)) return { rec: await save({ kind: 'text' }, f), n: 1 };
  return keep(Formats.why(f.name));
}

/** Any file at all, opened in the editor that suits it. */
async function openAny(accept = '*/*', given = null, old = null) {
  let f = given || await pickFile(accept);
  if (!f) return;
  if (!f.size) return toast('That file is empty');
  Face.now ||= 'home/import';                              // sent here by another app, so nothing was tapped
  f = await OpenFile.right(f);
  if (Packs.is(f.name)) return OpenFile.inside(f);
  if (OpenFile.MEDIA.test(f.name)) return OpenFile.play(f, !old);
  if (OpenMore.FONT.test(f.name)) return OpenMore.font(f).catch(err => toast(err.message));
  const how = old ? undefined : await OpenMore.ask(f);
  if (how === null) return;
  const wait = { again() { DocEdit.busy('Opening', f.name); this.still = OpenFile.alive = Sheet.still(); } };
  wait.again();
  let got;
  try { got = await bringIn(f, old, how, wait); }
  catch (err) { if (err === OpenFile.STOP) return toast(err.message); if (wait.still()) Sheet.close(); throw err; }
  finally { OpenFile.alive = null; }
  await Workspace.reload(); App.refresh();
  if (!wait.still()) return toast('Stopped. The file is in Files');       // closed in the moment it was being saved
  Sheet.close();
  if (!got.rec && old) return toast(got.note);
  if (!got.rec) return got.kept ? Sheets.preservedOriginal(got.kept) : Sheets.imported([{ name: f.name, note: got.note }], 1);
  await Editor.open(got.rec.kind, got.rec.id);
  if (got.note) toast(got.note.split('. ')[0].replace(/\.$/, ''));
}

/** The same for a spreadsheet, whichever program made it. */
async function openSheetFile() {
  const f = await pickFile('.xlsx,.xlsm,.xls,.csv,.tsv,.ods,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.oasis.opendocument.spreadsheet');
  if (!f) return;
  const ext = Formats.ext(f.name);
  if (Formats.READABLE[ext] !== 'sheet' && ext !== 'csv' && ext !== 'tsv') return toast('Choose an Excel, OpenDocument or CSV file');
  return importFiles([f]);
}

/** Charts are drawn from a sheet, so ask which one. */
async function openChart() {
  const EXAMPLE = { name: 'Chart', content: 'Month,Amount\r\nMonth 1,40\r\nMonth 2,65\r\nMonth 3,52\r\nMonth 4,80' };
  const list = State.files.filter(f => f.kind === 'sheet' && !f.vault && !f.kept && !f.deletedAt).slice(0, 30);
  const id = !list.length ? 'new' : await Dialog.choose({ title: 'Which spreadsheet?', options: [...list.map(f => ({ value: f.id, label: f.name, icon: 'i-sheet' })), { value: 'new', label: 'A new one', detail: 'With example numbers to change', icon: 'i-plus' }] });
  if (!id) return;
  await Editor.open('sheet', id === 'new' ? null : id, id === 'new' ? EXAMPLE : null);
  if (Editor.active?.block) SheetChart.open(Editor.active);
}

async function importClipboard() {
  try {
    const text = await navigator.clipboard.readText();
    if (!text.trim()) return toast('Clipboard is empty');
    Editor.open('doc', null, { name: 'Pasted note', content: `<p>${esc(text).replace(/\n/g, '</p><p>')}</p>` });
  } catch {
    toast('Clipboard access was declined');
  }
}

function fileNameFor(rec) {
  const ext = { doc: 'html', sheet: 'csv', pdf: 'pdf', image: 'png', scan: 'pdf',
                deck: 'pptx', text: 'txt', form: 'json', invoice: 'json', resume: 'json' }[rec.kind] || 'bin';
  return /\.[a-z0-9]{1,12}$/i.test(rec.name) ? rec.name : `${rec.name}.${ext}`;
}

document.addEventListener('click', e => {
  const legal = e.target.closest('[data-legal]');
  if (legal) { e.preventDefault(); Sheets.legal(legal.dataset.legal); return; }

  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = ACTIONS[el.dataset.act];
  if (!fn) return;
  e.preventDefault();
  /* Most of these are async. Called bare, a rejection skipped the rest of the
     handler and nothing said so — the toast that would have confirmed the work
     simply never ran, leaving a button that looked broken. Promise.resolve
     wraps the synchronous ones too, so every action has the same safety net. */
  try {
    Promise.resolve(fn(el)).catch(err => Failures.say(err, el.dataset.act));
  } catch (err) {
    // A handler that throws before returning a promise never reaches .catch.
    Failures.say(err, el.dataset.act);
  }
});

/* The backstop, for everything that does not come through the dispatcher:
   static button listeners, the autosave timer, and any call started inside a
   handler without being awaited. Without this, a failing autosave is completely
   silent — the state line goes on saying "Unsaved changes" and the person has
   no way to learn why it never becomes "Saved". */
window.addEventListener('unhandledrejection', e => {
  if (Failures.quiet(e.reason)) { e.preventDefault(); return; }
  Failures.say(e.reason, 'background task');
  e.preventDefault();
});

/* Static buttons */
document.addEventListener('DOMContentLoaded', () => {
  Face.watch();
  const fade = $('#status-fade');
  addEventListener('scroll', () => fade.classList.toggle('on', scrollY > 6), { passive: true });

  $('#ob-next').addEventListener('click', () => Onboarding.next());
  $('#ob-back').addEventListener('click', () => Onboarding.back());
  $('#ob-skip').addEventListener('click', () => App.finishOnboarding());

  $('#btn-google').addEventListener('click', () => ACTIONS.google($('#btn-google')));
  $('#btn-guest').addEventListener('click', () => ACTIONS.guest());
  /* The email form on the same screen — steps, validation and submit all live
     in js/loginui.js so this file stays the app's wiring and not a second
     place sign-in is implemented. */
  LoginUI.init();
  Ads.watch();

  $('#ret-continue').addEventListener('click', () => App.enterApp());
  $('#ret-switch').addEventListener('click', async () => {
    await Auth.signOut();
    App.show('login');
  });
  $('#ret-offline').addEventListener('click', () => { State.set({ backup: 'waiting' }); App.enterApp(); });

  NavBar.init();
  $('#btn-profile').addEventListener('click', () => App.showTab('profile'));
  $('#btn-notify').addEventListener('click', () => Sheets.permission('notifications'));
  /* §56. The microphone is removed outright where the browser has no speech
     recognition — Firefox and Safari — rather than left there to be tapped and
     apologise. `remove()` and not `hidden`, so no author style can bring it
     back and no screen reader announces a control that cannot work. */
  if (Speech.canDictate) $('#btn-voice').addEventListener('click', () => ACTIONS.voice());
  else $('#btn-voice').remove();
  $('#btn-search-filter').addEventListener('click', () => { App.showTab('files'); FileSearch.clear(); });
  $('#search-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') runSearch(e.target.value);
    if (e.key === 'Escape') { e.target.value = ''; ACTIONS['clear-search'](); }
  });
  // The keyboard needs the room the bar takes.
  Ads.keyboardUp();                              // learns the full height before any keyboard comes
  addEventListener('resize', () => App.fitName());
  window.visualViewport?.addEventListener('resize', () => document.documentElement.classList.toggle('kb-up', Ads.keyboardUp() && Boolean(document.activeElement?.matches('input, textarea, [contenteditable]'))));
  const find = $('#tab-files .search input'); let findSoon = 0;
  find.addEventListener('input', () => { clearTimeout(findSoon); findSoon = setTimeout(() => FileSearch.look(find.value), find.value.trim() ? 140 : 0); });
  find.addEventListener('keydown', e => {
    if (e.key === 'Enter') { FileSearch.remember(find.value); find.blur(); }
    if (e.key === 'Escape') { clearTimeout(findSoon); FileSearch.clear(); }
  });

  /* editor top bar */
  $('#editor-back').addEventListener('click', () => Editor.close());
  $('#editor-save').addEventListener('click', () => Editor.save({ quiet: false }));
  $('#editor-download').addEventListener('click', () => Editor.download());
  // Save first: sharing the last-saved bytes when the screen shows newer ones
  // would send the wrong document.
  const send = async () => {
    await Editor.save();
    const rec = Editor.rec?.id ? await Storage.get(Editor.rec.id) : null;
    rec ? Share.file(rec) : toast('Nothing to share yet');
  };
  const backUp = async () => { await Editor.save(); ACTIONS['backup-now'](); };
  /* A phone's top bar has room for the name or for four buttons, not both. There
     the three ways a file leaves are behind one. */
  $('#editor-share').addEventListener('click', async () => {
    if (Editor.active?.outs) return Editor.active.out();        // resumes and bills ask how to send, and about blanks
    if (!matchMedia('(max-width: 520px)').matches) return send();
    Face.now = 'i-share';
    const pick = await Dialog.choose({ title: 'Share or save', message: $('#editor-title').value, options: [
      { value: send, label: 'Send it', detail: 'To another app or person', icon: 'i-share' },
      { value: () => Editor.download(), label: 'Save to this device', detail: NativeFiles.fs ? 'In Documents, then Fylunor' : 'As a file you can keep', icon: 'i-import' },
      { value: backUp, label: 'Back up now', detail: 'To your own Google Drive', icon: 'i-cloud' }] });
    pick?.();
  });
  $('#editor-backup').addEventListener('click', backUp);
  $('#editor-side-toggle')?.addEventListener('click', () => Editor.toggleSide());
  /* Opens the picker, or closes the pane if one is already open — one button
     for one idea, rather than a second that does nothing most of the time. */
  $('#editor-split-open')?.addEventListener('click', () => Split.open ? Split.close() : SplitFlow.pick());
  $('#editor-title').addEventListener('input', () => Editor.markDirty());

  /* signature placement screen */
  $('#sign-back').addEventListener('click', () => SignFlow.exit());
  $('#sign-apply').addEventListener('click', () => SignFlow.apply());
  $('#sign-prev').addEventListener('click', () => SignFlow.gotoPage(-1));
  $('#sign-next').addEventListener('click', () => SignFlow.gotoPage(1));
  SignFlow.initDrag();

  $('#scrim').addEventListener('click', () => Sheet.close());
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (Sheet.isOpen) return Sheet.close();
    if (Dashboard.selecting) return ACTIONS['sel-cancel']();
    if (App.screen === 'sign') return SignFlow.exit();
    /* §55. Escape peels one layer at a time: the second pane before the editor
       itself, so closing a companion never also throws away the document. */
    if (App.screen === 'editor' && Split.open) return Split.close();
    if (App.screen === 'editor') Editor.active?.back?.() || Editor.close();
  });

  /* §55. Everything else on the keyboard. Registered after the Escape handler
     above, which owns Escape on its own, and it declines to act while the
     person is typing. */
  document.addEventListener('keydown', e => Shortcuts.handle(e));
  Desktop.init();

  /* A tab close mid-edit should not lose the last keystrokes */
  window.addEventListener('beforeunload', e => {
    if (App.screen === 'editor' && Editor.dirty) { Editor.save(); e.preventDefault(); e.returnValue = ''; }
  });

  Onboarding.listen();

  Swipes.init();
  OpenFile.listen();
  App.start();
});

/* Greeting stays correct if the device sleeps through a boundary */
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && App.screen === 'app') {
    Dashboard.renderGreeting();
    App.scheduleGreetingRefresh();
  }
});

/* updateViaCache:'none' matters on static hosts that send no cache headers —
   without it the browser can keep running a stale worker indefinitely.

   The dev server (tool/devserver.py, port 8141) is exempt, and tears down any
   worker already registered there. The worker serves assets cache-first, which
   during development means an edit silently has no effect — and then hours go
   into debugging code the browser never loaded. */
/* Any localhost origin WITH a port is a dev server. Keying this to one
   hardcoded port meant a second dev server on any other port silently served
   stale JS from the worker cache — the exact failure this guard exists to
   prevent, reintroduced by the guard's own narrowness.
const isDevServer = () =>
  ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && location.port !== '';

/* 🔴 No worker in the phone app. Every file is already inside it, so it opens
   offline without one, and the worker answered the first launch after an update
   with the PREVIOUS version's files: an update looked as if it had done nothing. */
const inPhoneApp = () => Boolean(window.Capacitor?.isNativePlatform?.());

if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      if (isDevServer() || inPhoneApp()) {
        for (const reg of await navigator.serviceWorker.getRegistrations()) await reg.unregister();
        for (const key of await caches.keys()) await caches.delete(key);
        return;
      }
      const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
      reg.update();
    } catch { /* offline, or SW unsupported — the app works either way */ }
  });

  /* ---------- applying an update on THIS launch, not the next one ----------
   *
   * A new worker installs while the page that triggered it is still running the
   * OLD code, so the new version used to appear only on the launch AFTER the
   * one that downloaded it. On a phone that reads as "the update did nothing":
   * verified on the S10+, where a build carrying 54 templates showed the old 15
   * until the app was force-stopped and reopened.
   *
   * `controllerchange` fires when the new worker takes over. Reloading then puts
   * the person on the new version immediately.
   *
   * BUT NOT MID-SENTENCE. Yanking the page out from under someone who is typing
   * is a worse bug than the one being fixed — the editor would save on
   * beforeunload, so nothing is lost, but their place and their scroll position
   * are. So a reload waits while an editor, a sheet or unsaved work is open, and
   * `App.show` applies it the moment they step back to the workspace.
   */
  const hadController = Boolean(navigator.serviceWorker.controller);
  let updateWaiting = false;

  App.applyUpdate = () => {
    if (!updateWaiting) return;
    // Anything in progress: leave them alone and try again on the way out.
    if (App.screen === 'editor' || App.screen === 'sign') return;
    if (typeof Editor !== 'undefined' && Editor.dirty) return;
    if (typeof Sheet !== 'undefined' && Sheet.isOpen) return;
    updateWaiting = false;
    location.reload();
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    /* No previous controller means this is the FIRST install, not an update —
       nothing was replaced, and reloading would be a pointless flash on a first
       run. Without this guard it also loops, because the reload re-registers. */
    if (!hadController) return;
    updateWaiting = true;
    App.applyUpdate();
  });
}
