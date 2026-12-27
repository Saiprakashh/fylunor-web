/* Fylunor — right-click menus and drag-and-drop (§55).
 *
 * Both are desktop habits. Neither replaces anything: every action reachable
 * here is already reachable by tapping, because a phone has no right-click and
 * no drag from the desktop, and a feature only one kind of device can use must
 * not be the only way to do something.
 *
 * WHAT DRAG-AND-DROP DOES *NOT* DO: it never deletes, never overwrites, and
 * never moves a file anywhere the person cannot see it land. Dropping a file on
 * a folder moves it into that folder — one undoable, visible change. Dropping
 * files from the desktop imports them, which only ever adds.
 */

const Desktop = {
  dragging: null,        // id of the file being dragged inside the app
  depth: 0,              // dragenter/dragleave nesting over the window

  init() {
    /* ---- right-click ---- */
    document.addEventListener('contextmenu', e => {
      const card = e.target.closest('[data-act="file"], [data-act="sel-toggle"]');
      if (!card?.dataset.id) return;

      /* A right-click inside a text selection should still offer the browser's
         copy menu — taking that away would be worse than not having ours. */
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && card.contains(sel.anchorNode)) return;

      e.preventDefault();
      ACTIONS['file-menu']({ dataset: { id: card.dataset.id } });
    });

    /* ---- dragging a file onto a folder ---- */
    document.addEventListener('dragstart', e => {
      const card = e.target.closest('[data-act="file"]');
      if (!card?.dataset.id) return;
      this.dragging = card.dataset.id;
      card.classList.add('is-dragging');
      e.dataTransfer.effectAllowed = 'move';
      /* Something has to be set or Firefox refuses to start the drag. The id
         is deliberately not put on a public type: another page reading it would
         learn a file id for no benefit. */
      e.dataTransfer.setData('application/x-fylunor', card.dataset.id);
    });

    document.addEventListener('dragend', () => {
      document.querySelectorAll('.is-dragging').forEach(el => el.classList.remove('is-dragging'));
      document.querySelectorAll('.is-drop-target').forEach(el => el.classList.remove('is-drop-target'));
      this.dragging = null;
    });

    document.addEventListener('dragover', e => {
      const folder = this.folderUnder(e.target);
      if (folder && this.dragging) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        folder.classList.add('is-drop-target');
        return;
      }
      /* Files from the desktop. `types` is the only thing readable during a
         drag — the file list itself is withheld until the drop. */
      if (!this.dragging && e.dataTransfer?.types?.includes('Files')) e.preventDefault();
    });

    document.addEventListener('dragleave', e => {
      const folder = this.folderUnder(e.target);
      folder?.classList.remove('is-drop-target');
    });

    document.addEventListener('drop', async e => {
      const folder = this.folderUnder(e.target);

      if (this.dragging && folder) {
        e.preventDefault();
        const id = this.dragging;
        this.dragging = null;
        folder.classList.remove('is-drop-target');
        return this.moveTo(id, folder.dataset.id);
      }

      const files = [...(e.dataTransfer?.files || [])];
      if (!files.length) return;
      e.preventDefault();
      this.hideDropHint();
      if (ToolKit.waiting()) return ToolKit.bring(files.filter(f => f.type || f.size)).catch(err => toast(err.message || 'That file could not be used'));
      await this.importDropped(files);
    });
    /* A picture or a file copied somewhere else, pasted while a tool is waiting for one. */
    document.addEventListener('paste', e => {
      const files = [...(e.clipboardData?.files || [])]; if (!files.length || !ToolKit.waiting() || e.target.closest?.('input, textarea, [contenteditable="true"]')) return;
      e.preventDefault(); ToolKit.bring(files).catch(err => toast(err.message || 'That file could not be used'));
    });

    /* ---- the whole-window hint for files from the desktop ---- */
    window.addEventListener('dragenter', e => {
      if (this.dragging || !e.dataTransfer?.types?.includes('Files')) return;
      this.depth++;
      this.showDropHint();
    });
    window.addEventListener('dragleave', () => {
      /* dragenter and dragleave fire for every element crossed, so the hint is
         removed on a counter reaching zero rather than on the first leave —
         otherwise it flickers off the moment the pointer crosses a child. */
      if (this.depth > 0) this.depth--;
      if (this.depth === 0) this.hideDropHint();
    });
    window.addEventListener('drop', () => { this.depth = 0; this.hideDropHint(); });
  },

  /** The folder card under a drag, if any. */
  folderUnder(target) {
    if (!target?.closest) return null;
    /* folder-open is the only action a folder card carries. An earlier version
       also matched a bare `folder` action, which nothing in the app uses — a
       selector clause that could never match. Written without the literal
       attribute text: a sweep for actions with no handler reads these files as
       plain text, and a quoted example in a comment reads to it as a real
       control. */
    return target.closest('[data-act="folder-open"]');
  },

  async moveTo(id, folderId) {
    const rec = await Storage.get(id);
    if (!rec) return;
    if (rec.folderId === folderId) return;         // already there; say nothing

    const folder = State.folderById(folderId);
    await Storage.moveToFolder(id, folderId);
    await Workspace.reload();
    App.refresh();
    /* Undoable, and said so — a drag is easy to do by accident. */
    toast(`${rec.name} moved to ${folder?.name || 'the folder'}`);
  },

  async importDropped(files) {
    /* A directory dropped from the desktop arrives as an entry with no type and
       no size, and reading it as a file yields nothing. Saying so beats saving
       an empty record named after the folder. */
    const real = [];
    for (const f of files) {
      if (!f.type && f.size === 0) continue;
      real.push(f);
    }
    if (!real.length) {
      return toast('Folders cannot be dropped in — open it and drop the files');
    }
    await importFiles(real);
  },

  showDropHint() {
    if ($('#drop-hint')) return;
    const el = document.createElement('div');
    el.id = 'drop-hint';
    el.className = 'drop-hint';
    el.setAttribute('aria-hidden', 'true');       // decorative; the drop is the action
    el.innerHTML = `<div class="drop-hint-card">${icon('i-import')}<span>${ToolKit.waiting() ? 'Drop it to use it here' : 'Drop to import'}</span></div>`;
    document.body.append(el);
  },

  hideDropHint() { $('#drop-hint')?.remove(); }
};
