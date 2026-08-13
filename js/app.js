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
    window.scrollTo(0, 0);
    Ads.sync();
  },

  showTab(tab) {
    // Selection belongs to the Files tab. Carrying it to another tab would keep
    // a hidden set of files armed for a bulk action.
    if (tab !== 'files' && Dashboard.selecting) {
      Dashboard.selection = null;
      Dashboard.renderSelectionBar();
    }
    this.tab = tab;
    $$('.tab-panel').forEach(p => p.classList.toggle('is-active', p.id === `tab-${tab}`));
    $$('.nav-item[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    window.scrollTo(0, 0);
    Ads.sync();
  },

  /* ---------- boot ---------- */
  async start() {
    State.load();
    applyPrefs(State.data.prefs);
    seedAmbient();
    Onboarding.render();
    $('#demo-note').hidden = Auth.isLive;
    this.show('splash');

    // The static screens carry a placeholder rather than a literal, so the
    // version only ever exists in config.js.
    $$('[data-ver]').forEach(el => { el.textContent = FYLUNOR_CONFIG.version; });

    Vault.watchVisibility();
    // Starts the interval only if automatic backup is actually on, and waits a
    // few seconds before its first check so it never competes with first paint.
    Backup.start();

    const storage = Storage.open()
      // Files that have sat in the trash past the retention window go now, while
      // the splash is still up — the workspace is then loaded without them.
      .then(() => Storage.purgeExpiredTrash().catch(() => 0))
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
      toast('Files are still loading — Fylunor may be open in another tab');
      storage.then(() => this.refresh()).catch(() => {});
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
    if (State.isSignedIn) return this.showReturning();
    return this.enterApp();
  },

  showReturning() {
    const name = State.firstName || 'there';
    $('#ret-avatar').textContent = name.charAt(0).toUpperCase();
    $('#ret-greet').textContent = `Welcome back, ${name}`;
    $('#ret-backup').textContent = State.data.lastBackupAt
      ? `Last backup completed ${relativeDay(State.data.lastBackupAt)} at ${formatTime(State.data.lastBackupAt)}.`
      : 'No backup yet — turn it on to protect your files.';
    this.show('returning');
  },

  finishOnboarding() {
    State.set({ onboarded: true });
    this.show('login');
  },

  enterApp() {
    Dashboard.renderAll();
    this.show('app');
    this.showTab('home');
    this.scheduleGreetingRefresh();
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
            <span class="glyph">${icon(id ? 'i-files' : 'i-home')}</span>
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
      message: 'It gets encrypted on this device, drops out of search and backup, and needs the passphrase to open.',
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
  templates() { Sheets.templates(); },

  async 'template-use'(el) {
    const id = el.dataset.id;
    Sheet.close();
    if (id.startsWith('own:')) {
      const t = (await Storage.listTemplates()).find(x => x.id === id.slice(4));
      if (!t) return toast('That template is gone');
      return Editor.open(t.kind, null, { name: t.name, content: t.content });
    }
    const t = TEMPLATE_LIBRARY.find(x => x.id === id);
    if (!t) return toast('That template is gone');
    Editor.open(t.kind, null, { name: t.name, content: t.content });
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
    await Storage.saveTemplate({ name, kind: rec.kind, content });
    toast(`"${name}" saved to your templates`);
  },


  /* ---------- duplicates ---------- */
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
  tool(el) { runTool(el.dataset.id); },
  file(el) { Editor.open(State.files.find(f => f.id === el.dataset.id)?.kind || 'doc', el.dataset.id); },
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
      ['Back up now', 'i-cloud', 'backup'],
      ['Rename', 'i-write', 'rename'],
      ['Move', 'i-files', 'move'],
      ['Duplicate', 'i-organise', 'duplicate'],
      // Only text-backed kinds can seed an editor, so the option is absent
      // rather than present-and-refusing for PDFs, scans and images.
      ...(Storage.TEMPLATABLE.includes(f.kind) ? [['Save as template', 'i-template', 'template']] : []),
      ...(ExportCentre.supports(f.kind) ? [['Privacy Share', 'i-shield', 'privacy']] : []),
      ...(['invoice', 'resume'].includes(f.kind) ? [['Apply brand', 'i-user', 'brand']] : []),
      ...(ExportCentre.supports(f.kind) ? [['Print', 'i-organise', 'print']] : []),
      ...(['scan', 'image'].includes(f.kind) ? [['Clean up', 'i-sparkle', 'cleanup']] : []),
      ...(f.hasOcr ? [['Review text', 'i-ocr', 'review']] : []),
      ...(['pdf', 'scan'].includes(f.kind) ? [['Redact', 'i-erase', 'redact']] : []),
      // A Vault file is deliberately absent from projects: a project exists to
      // be bundled, backed up and exported in bulk, which is the opposite of
      // what putting a document in the Vault asked for.
      ...(f.vault ? [] : [['Add to project', 'i-board', 'project']]),
      ...(f.vault ? [] : [['History', 'i-clock', 'history'], ['Activity', 'i-organise', 'activity']]),
      [f.vault ? 'Take out of Vault' : 'Move to Vault', 'i-lock', 'vault'],
      ...(['scan', 'image', 'pdf'].includes(f.kind) ? [['Extract', 'i-ocr', 'ocr']] : []),
      ['Delete', 'i-erase', 'delete']
    ];
    Sheet.open(`
      <h2 id="sheet-title">${esc(f.name)}</h2>
      <p class="sheet-sub">${esc(f.type)} · ${humanSize(f.size)} · ${esc(f.edited)}${folder ? ` · in ${esc(folder.name)}` : ''}</p>
      <div class="create-grid">
        ${opts.map(([l, i, a]) => `<button class="create-item" data-act="file-do" data-do="${a}" data-id="${f.id}">
          <span class="glyph">${icon(i)}</span><span>${l}</span></button>`).join('')}
      </div>`);
  },
  async 'file-do'(el) {
    const id = el.dataset.id;
    const rec = await Storage.get(id);
    if (!rec) return toast('File not found');
    Sheet.close();
    switch (el.dataset.do) {
      case 'open': return Editor.open(rec.kind, id);
      case 'ocr': return OcrFlow.runOnFile(id);
      case 'share': return Share.file(rec);
      case 'history': return VersionsFlow.open(rec);
      case 'activity': return ActivityFlow.open(rec.id);
      case 'project': return ProjectFlow.addTo(rec.id);
      case 'print': return PrintFlow.start(rec);
      case 'privacy': return PrivacyFlow.start(rec);
      case 'redact': return RedactFlow.start(rec);
      case 'cleanup': return CleanupFlow.start(rec);
      case 'review': return ReviewFlow.start(rec);
      case 'brand': return BrandFlow.applyTo(rec);
      case 'download': {
        const blob = await Storage.blob(id, MIME[rec.kind]);
        return blob ? downloadBlob(blob, fileNameFor(rec)) : toast('Nothing to download');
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
  'clear-search'() { Dashboard.searchResults = null; Dashboard.renderFilesTab(); },
  voice() { Sheets.permission('microphone'); },
  'backup-info'() { Sheets.backupInfo(); },
  'set-backup'(el) {
    State.set({ backup: el.dataset.id, lastBackupAt: el.dataset.id === 'synced' ? Date.now() : State.data.lastBackupAt });
    Sheet.close(); App.refresh(); toast(`Backup status: ${BACKUP_STATUS[el.dataset.id].label}`);
  },

  /* create + import */
  'create-item'(el) {
    const id = el.dataset.id;
    // "From template" is a doorway to the library, not a blank document.
    if (id === 'template') return Sheets.templates();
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
      const { uploaded, failed } = await Drive.backupAll(null, ids);
      await Workspace.reload(); App.refresh();
      toast(failed ? `${uploaded} backed up, ${failed} failed` : `${uploaded} file${uploaded === 1 ? '' : 's'} backed up`);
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
      const n = await Drive.restore();
      await Workspace.reload(); App.refresh();
      toast(n ? `Restored ${n} file${n === 1 ? '' : 's'}` : 'Nothing new in Drive');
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

  'buy'(el) { ProFlow.buy(el.dataset.plan); },
  'pro-recheck'() { ProFlow.recheck(); },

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
  ocr(el) { OcrFlow.runOnFile(el.dataset.id); },
  'ocr-cancel'() { OcrFlow.cancelled = true; Sheet.close(); toast('OCR cancelled'); },
  'ocr-save-doc'() { OcrFlow.saveAsDocument(); },
  'ocr-searchable'() { OcrFlow.saveSearchablePdf(); },
  'ocr-copy'() { OcrFlow.copyText(); },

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
    const own = [...State.files, ...State.trash].reduce((n, f) => n + (f.size || 0), 0);
    const trashed = State.trash.reduce((n, f) => n + (f.size || 0), 0);
    let est = null;
    try { est = await navigator.storage?.estimate?.(); } catch { /* unsupported */ }

    Sheet.open(`
      <h2 id="sheet-title">Storage</h2>
      <p class="sheet-sub">Everything Fylunor holds is on this device.</p>
      <div class="card" style="padding:var(--s4) var(--s5);margin-top:var(--s4)">
        <div class="opt-row">
          <div style="flex:1"><div class="t">Your files</div><div class="d">${State.files.length} file${State.files.length === 1 ? '' : 's'}</div></div>
          <span class="chip">${humanSize(own - trashed) === '—' ? '0 B' : humanSize(own - trashed)}</span>
        </div>
        ${State.trash.length ? `
        <div class="opt-row">
          <div style="flex:1"><div class="t">In the trash</div><div class="d">Erased ${TRASH_DAYS} days after deletion</div></div>
          <span class="chip">${humanSize(trashed)}</span>
        </div>` : ''}
        ${est?.usage != null ? `
        <div class="opt-row">
          <div style="flex:1"><div class="t">Total on device</div><div class="d">Includes the offline app and its engines</div></div>
          <span class="chip">${humanSize(est.usage)}</span>
        </div>` : ''}
        <div class="opt-row">
          <div style="flex:1"><div class="t">Deep clean</div><div class="d">Find what is reclaimable, including history and stranded data</div></div>
          <button class="btn btn-ghost btn-sm" data-act="cl-open">Open</button>
        </div>
        ${est?.quota ? `
        <div class="opt-row">
          <div style="flex:1"><div class="t">Browser allowance</div><div class="d">Set by your browser, not by Fylunor</div></div>
          <span class="chip">${humanSize(est.quota)}</span>
        </div>` : ''}
      </div>
      ${est ? '' : `<p class="tiny" style="margin-top:var(--s4)">This browser does not report a storage allowance.</p>`}
      <button class="btn btn-quiet" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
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
  upgrade(el) { Sheets.upgrade(el?.dataset?.id || null); },
  'replay-onboarding'() { Onboarding.go(0); App.show('onboarding'); },
  async signout() { await Auth.signOut(); toast('Signed out'); App.show('login'); },
  tour() { toast('Tap Create, Scan, Import or Convert to get started'); },

  /* misc */
  'setup-google'() { Sheets.setupGoogle(); },
  'close-sheet'() { Sheet.close(); },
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
  pdf: ['pdf-merge', 'pdf-split', 'pdf-compress', 'pdf-convert', 'pdf-export', 'portal', 'privacy', 'pdf-sign', 'pdf-protect', 'pdf-organise', 'img-pdf'],
  image: ['img-resize', 'img-compress', 'img-convert', 'img-bg', 'img-passport'],
  scan: ['scan-doc', 'scan-receipt', 'scan-id', 'scan-book', 'scan-board', 'scan-ocr']
};

function runTool(id) {
  const kind = Object.keys(TOOL_ROUTES).find(k => TOOL_ROUTES[k].includes(id));
  if (!kind) return toast('That tool is not available yet');

  // A few tools are the same editor opened with a starting point. The resume
  // and invoice tools now route to their own editors, so neither seeds a
  // document template any more.
  const seeds = {
    letter: TEMPLATES.letter, report: TEMPLATES.report,
    'sheet-expense': TEMPLATES.expense, 'sheet-budget': TEMPLATES.budget
  };
  // OCR runs over an existing scan or image rather than opening the scanner
  if (id === 'scan-ocr') return pickForOcr();
  // Templates open the library rather than one fixed starting point
  if (id === 'templates') return Sheets.templates();
  // Conversion tools share the one Convert panel
  if (id === 'pdf-convert' || id === 'img-convert' || id === 'img-pdf' || id === 'sheet-csv') return ConvertFlow.open();
  // Sign, protect and compress act on an existing PDF
  if (id === 'pdf-sign') return pickPdf('sign');
  if (id === 'pdf-protect') return pickPdf('protect');
  if (id === 'pdf-compress') return pickPdf('compress');
  if (id === 'pdf-export') return pickPdf('export');
  if (id === 'portal') return pickPdf('portal');
  if (id === 'privacy') return pickPdf('privacy');

  Editor.open(kind, null, seeds[id] || null);
}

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
    </div>`);
}

/** Choose which stored file to run OCR on. */
function pickForOcr() {
  const candidates = State.files.filter(f => f.kind === 'scan' || f.kind === 'image');
  if (!candidates.length) {
    toast('Scan a document or import an image first');
    return Editor.open('scan');
  }
  Sheet.open(`
    <h2 id="sheet-title">Extract text</h2>
    <p class="sheet-sub">OCR works on Fylunor scans and images.</p>
    <div class="section" style="margin-top:var(--s4)">
      ${candidates.map(f => `
        <button class="rec" data-act="ocr" data-id="${f.id}">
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
          <span class="glyph">${icon(id ? 'i-files' : 'i-home')}</span>
          <span class="rec-body"><span class="t">${esc(label)}</span><span class="d">${esc(sub)}</span></span>
          <span class="go">${icon('i-chev')}</span>
        </button>`).join('')
      : `<p class="tiny">You have no folders yet. Create one from the Files tab.</p>`}
    </div>
    <button class="btn btn-quiet" style="margin-top:var(--s4)" data-act="close-sheet">Cancel</button>`);
}

/** The words a deck or form actually contains, with the JSON scaffolding left
    out. Used by search; a parse failure just yields nothing to match. */
function plainTextOf(kind, raw) {
  try {
    const d = JSON.parse(raw);
    if (kind === 'deck') {
      return (d.slides || []).map(s => `${s.title || ''}\n${s.body || ''}`).join('\n');
    }
    if (kind === 'invoice') {
      return [d.number, d.from?.name, d.to?.name, d.notes, d.payment,
              ...(d.items || []).map(i => i.description)].filter(Boolean).join('\n');
    }
    if (kind === 'resume') {
      const entries = [...(d.experience || []), ...(d.education || [])]
        .map(e => [e.role, e.qualification, e.org, e.period, e.detail].filter(Boolean).join(' '));
      return [d.name, d.headline, d.summary, d.skills,
              ...entries, ...(d.links || []).map(l => `${l.label} ${l.url}`)].filter(Boolean).join('\n');
    }
    const labels = (d.fields || []).map(f => `${f.label || ''} ${(f.options || []).join(' ')}`);
    const answers = Object.values(d.answers || {}).filter(v => typeof v === 'string');
    return [...labels, ...answers].join('\n');
  } catch {
    return '';
  }
}

/* =========================================================
   Search — names plus the text inside documents and sheets
   ========================================================= */
async function runSearch(query) {
  const q = query.trim().toLowerCase();
  if (!q) return;

  const recents = State.data.recentSearches.filter(r => r !== q);
  recents.unshift(q);
  State.set({ recentSearches: recents.slice(0, 6) });

  const hits = [];
  for (const f of State.files) {
    let where = null;
    if (f.name.toLowerCase().includes(q)) where = 'name';
    else if ((f.tags || []).some(t => t.toLowerCase().includes(q))) where = 'a tag';
    else if (f.kind === 'doc' || f.kind === 'sheet') {
      const text = (await Storage.text(f.id)).toLowerCase();
      if (text.includes(q)) where = f.kind === 'doc' ? 'text inside the document' : 'a cell';
    } else if (['deck', 'form', 'invoice', 'resume'].includes(f.kind)) {
      // Search the words, not the JSON: matching on "options" or "layout"
      // because they are keys would be noise, not a result.
      const text = plainTextOf(f.kind, await Storage.text(f.id)).toLowerCase();
      if (text.includes(q)) where = { deck: 'a slide', form: 'a question',
                                      invoice: 'the invoice', resume: 'the resume' }[f.kind];
    } else {
      // Scans and images are searchable once OCR has read them
      const rec = await Storage.get(f.id);
      const ocrText = (rec?.props?.ocrText || '').toLowerCase();
      if (ocrText.includes(q)) where = 'scanned text';
    }
    if (where) hits.push({ ...f, where });
  }

  Dashboard.searchResults = { query: query.trim(), hits };
  Dashboard.renderRecents();
  App.showTab('files');
  Dashboard.renderFilesTab();
  toast(hits.length ? `${hits.length} result${hits.length === 1 ? '' : 's'}` : 'Nothing matched');
}

/* =========================================================
   Import
   ========================================================= */
async function importFiles() {
  const files = await pickFile('*/*', true);
  if (!files?.length) return;
  let n = 0;
  for (const f of files) {
    const kind = kindFromName(f.name);
    await Storage.save({ name: f.name, kind, bucket: 'recent' }, f);
    n++;
  }
  await Workspace.reload();
  App.refresh();
  toast(`Imported ${n} file${n === 1 ? '' : 's'}`);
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
                deck: 'json', form: 'json', invoice: 'json', resume: 'json' }[rec.kind] || 'bin';
  return /\.[a-z0-9]{2,5}$/i.test(rec.name) ? rec.name : `${rec.name}.${ext}`;
}

document.addEventListener('click', e => {
  const legal = e.target.closest('[data-legal]');
  if (legal) { e.preventDefault(); Sheets.legal(legal.dataset.legal); return; }

  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = ACTIONS[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el); }
});

/* Static buttons */
document.addEventListener('DOMContentLoaded', () => {
  $('#ob-next').addEventListener('click', () => Onboarding.next());
  $('#ob-back').addEventListener('click', () => Onboarding.back());
  $('#ob-skip').addEventListener('click', () => App.finishOnboarding());

  $('#btn-google').addEventListener('click', () => ACTIONS.google($('#btn-google')));
  $('#btn-guest').addEventListener('click', () => ACTIONS.guest());

  $('#ret-continue').addEventListener('click', () => App.enterApp());
  $('#ret-switch').addEventListener('click', async () => { await Auth.signOut(); App.show('login'); });
  $('#ret-offline').addEventListener('click', () => { State.set({ backup: 'waiting' }); App.enterApp(); });

  $('#nav-create').addEventListener('click', () => Sheets.create());
  $$('.nav-item[data-tab]').forEach(b => b.addEventListener('click', () => App.showTab(b.dataset.tab)));
  $('#btn-profile').addEventListener('click', () => App.showTab('profile'));
  $('#btn-notify').addEventListener('click', () => Sheets.permission('notifications'));
  $('#btn-voice').addEventListener('click', () => Sheets.permission('microphone'));
  $('#btn-search-filter').addEventListener('click', () => { Dashboard.searchResults = null; App.showTab('files'); Dashboard.renderFilesTab(); });
  $('#search-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') runSearch(e.target.value);
    if (e.key === 'Escape') { e.target.value = ''; ACTIONS['clear-search'](); }
  });
  $('#tab-files .search input').addEventListener('keydown', e => { if (e.key === 'Enter') runSearch(e.target.value); });

  /* editor top bar */
  $('#editor-back').addEventListener('click', () => Editor.close());
  $('#editor-save').addEventListener('click', () => Editor.save({ quiet: false }));
  $('#editor-download').addEventListener('click', () => Editor.download());
  // Save first: sharing the last-saved bytes when the screen shows newer ones
  // would send the wrong document.
  $('#editor-share').addEventListener('click', async () => {
    await Editor.save();
    const rec = Editor.rec?.id ? await Storage.get(Editor.rec.id) : null;
    rec ? Share.file(rec) : toast('Nothing to share yet');
  });
  $('#editor-backup').addEventListener('click', async () => { await Editor.save(); ACTIONS['backup-now'](); });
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
    if (App.screen === 'editor') Editor.close();
  });

  /* A tab close mid-edit should not lose the last keystrokes */
  window.addEventListener('beforeunload', e => {
    if (App.screen === 'editor' && Editor.dirty) { Editor.save(); e.preventDefault(); e.returnValue = ''; }
  });

  /* onboarding swipe */
  let x0 = null;
  $('#ob-rail').addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  $('#ob-rail').addEventListener('touchend', e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 55) dx < 0 ? Onboarding.next() : Onboarding.back();
    x0 = null;
  });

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
const SW_DEV_PORT = '8141';

if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      if (location.port === SW_DEV_PORT) {
        for (const reg of await navigator.serviceWorker.getRegistrations()) await reg.unregister();
        for (const key of await caches.keys()) await caches.delete(key);
        return;
      }
      const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
      reg.update();
    } catch { /* offline, or SW unsupported — the app works either way */ }
  });
}
