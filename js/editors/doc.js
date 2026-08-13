/* Fylunor — rich text document editor */

EDITORS.doc = () => ({
  title: 'Document',
  ext: 'html',
  mime: 'text/html',
  el: null,

  toolbar() {
    const btn = (cmd, label, val = '') =>
      `<button class="etool" data-cmd="${cmd}" data-val="${val}" title="${label}" aria-label="${label}">${label}</button>`;
    const ico = (cmd, id, label, val = '') =>
      `<button class="etool" data-cmd="${cmd}" data-val="${val}" title="${label}" aria-label="${label}">${icon(id)}</button>`;

    return `
      <div class="etool-group">
        <select class="etool-select" data-cmd="formatBlock" aria-label="Text style">
          <option value="p">Body</option>
          <option value="h1">Heading 1</option>
          <option value="h2">Heading 2</option>
          <option value="h3">Heading 3</option>
          <option value="blockquote">Quote</option>
          <option value="pre">Code</option>
        </select>
      </div>
      <div class="etool-group">
        ${btn('bold', 'B')}${btn('italic', 'I')}${btn('underline', 'U')}${btn('strikeThrough', 'S')}
      </div>
      <div class="etool-group">
        ${ico('insertUnorderedList', 'i-summarise', 'Bulleted list')}
        ${ico('insertOrderedList', 'i-form', 'Numbered list')}
      </div>
      <div class="etool-group">
        ${btn('justifyLeft', '⯇')}${btn('justifyCenter', '≡')}${btn('justifyRight', '⯈')}
      </div>
      <div class="etool-group">
        ${ico('undo', 'i-convert', 'Undo')}${ico('redo', 'i-merge', 'Redo')}
      </div>
      <div class="etool-group">
        <button class="etool" data-doc="link" title="Insert link">${icon('i-convert')}</button>
        <button class="etool" data-doc="clear" title="Clear formatting">⌫</button>
      </div>`;
  },

  async mount(host, rec, content) {
    host.innerHTML = `
      <div class="doc-page">
        <div class="doc-surface" id="doc-surface" contenteditable="true" spellcheck="true"
             role="textbox" aria-multiline="true" aria-label="Document body"></div>
      </div>
      <div class="doc-status"><span id="doc-count">0 words</span></div>`;

    this.el = $('#doc-surface', host);
    const html = typeof content === 'string' ? content : (content ? await content.text() : '');
    this.el.innerHTML = html || '<p><br></p>';

    const onInput = () => { Editor.markDirty(); this.count(); };
    this.el.addEventListener('input', onInput);
    this.el.addEventListener('blur', () => Editor.queueSave());

    // Plain-text paste — pasted markup from other apps otherwise poisons the doc
    this.el.addEventListener('paste', e => {
      e.preventDefault();
      const text = (e.clipboardData || window.clipboardData).getData('text/plain');
      document.execCommand('insertText', false, text);
    });

    this.onKey = e => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 's') { e.preventDefault(); Editor.save({ quiet: false }); }
      if (['b', 'i', 'u'].includes(k)) setTimeout(onInput, 0);
    };
    document.addEventListener('keydown', this.onKey);

    this.onTool = e => {
      const t = e.target.closest('[data-cmd], [data-doc]');
      if (!t || !$('#editor-tools').contains(t)) return;
      e.preventDefault();
      this.el.focus();
      if (t.dataset.doc === 'link') {
        // The selection is lost when the sheet takes focus, so restore it first
        const sel = window.getSelection();
        const range = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
        Dialog.ask({ title: 'Insert link', placeholder: 'https://…', ok: 'Insert' }).then(url => {
          if (!url) return;
          this.el.focus();
          if (range) { sel.removeAllRanges(); sel.addRange(range); }
          document.execCommand('createLink', false, url);
          onInput();
        });
        return;
      } else if (t.dataset.doc === 'clear') {
        document.execCommand('removeFormat');
        document.execCommand('formatBlock', false, 'p');
      } else {
        const val = t.tagName === 'SELECT' ? t.value : t.dataset.val;
        document.execCommand(t.dataset.cmd, false, val || null);
      }
      onInput();
    };
    $('#editor-tools').addEventListener('click', this.onTool);
    $('#editor-tools').addEventListener('change', this.onTool);

    this.count();
  },

  count() {
    const words = (this.el.innerText.trim().match(/\S+/g) || []).length;
    const el = $('#doc-count');
    if (el) el.textContent = `${words} word${words === 1 ? '' : 's'}`;
  },

  serialize() { return this.el.innerHTML; },

  props() {
    return { words: (this.el.innerText.trim().match(/\S+/g) || []).length };
  },

  destroy() {
    document.removeEventListener('keydown', this.onKey);
    $('#editor-tools')?.removeEventListener('click', this.onTool);
    $('#editor-tools')?.removeEventListener('change', this.onTool);
  }
});
