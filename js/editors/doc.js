/* Fylunor — the document editor.
 *
 * What is on the page is the vocabulary in js/dochtml.js and nothing else, so
 * the PDF and Word writers can always reproduce it.
 *
 * THE TOOLBAR. The everyday buttons stay in one row; the rest open in a panel
 * attached to it. On a phone both sit at the bottom, under the thumb. A panel
 * is not a sheet: it leaves the page visible and the selection alive, so a
 * colour can be tried on the words it is for.
 *
 * UNDO IS OURS. The browser's own history knows nothing about a table row
 * added in script, and undoing past one corrupts the page. So every change
 * takes a snapshot, and the browser's undo is turned away.
 */

const DOC_COLOURS = [
  ['#111111', 'Black'], ['#5b6b69', 'Grey'], ['#0b6157', 'Teal'], ['#14532d', 'Green'], ['#1d4ed8', 'Blue'],
  ['#6d28d9', 'Purple'], ['#be185d', 'Pink'], ['#b42318', 'Red'], ['#b45309', 'Orange'], ['#8a6414', 'Gold']
];
const DOC_MARKS = [
  ['', 'None'], ['#fff3a3', 'Yellow'], ['#c9f7e6', 'Mint'], ['#cfe6ff', 'Blue'], ['#ffd9e6', 'Pink'], ['#ffe0bd', 'Orange'], ['#e6e9e8', 'Grey']
];
const DOC_FILLS = [
  ['', 'None'], ['#e3efec', 'Teal'], ['#dcfce7', 'Green'], ['#fef3c7', 'Yellow'], ['#ffe4d1', 'Orange'], ['#fee2e2', 'Red'],
  ['#fce7f3', 'Pink'], ['#ede9fe', 'Purple'], ['#dbeafe', 'Blue'], ['#eceff1', 'Grey']
];
const DOC_STYLES = [
  ['title', 'Title'], ['subtitle', 'Subtitle'], ['h1', 'Heading 1'], ['h2', 'Heading 2'], ['h3', 'Heading 3'],
  ['p', 'Body'], ['blockquote', 'Quote'], ['caption', 'Caption'], ['pre', 'Code']
];
const DOC_STARTERS = ['letter', 'report', 'meeting-notes', 'proposal', 'quotation'];

EDITORS.doc = () => ({
  ...DocShapeTools,
  ...DocTrackTools,
  ...DocMathTools,
  ...DocExtraTools,
  ...DocNumberTools,
  ...DocSourceTools,
  ...DocSortTools,
  ...DocPieceTools, ...DocAutoTools,
  ...DocWorkTools,
  ...DocLetterTools, ...DocReportTools,
  title: 'Document',
  ext: 'pdf',
  mime: 'application/pdf',
  el: null,
  panel: null,

  /* ================= toolbar ================= */
  toolbar() {
    const b = (act, id, label, extra = '') =>
      `<button class="etool" type="button" data-doc="${act}" title="${label}" aria-label="${label}" ${extra}>${icon(id)}</button>`;
    const t = (cmd, glyph, label) =>
      `<button class="etool is-${cmd}" type="button" data-cmd="${cmd}" title="${label}" aria-label="${label}" aria-pressed="false">${glyph}</button>`;
    const p = (name, id, label) => b('panel', id, label, `data-panel="${name}" aria-expanded="false"`);
    return `
      <div class="doc-panel" id="doc-panel" hidden></div>
      <div class="doc-ctx" id="doc-ctx" hidden></div>
      <div class="doc-bar" role="toolbar" aria-label="Formatting">
        <span class="doc-history">${b('undo', 'i-undo', 'Undo')}${b('redo', 'i-redo', 'Redo')}<span class="doc-sep"></span></span>
        <button class="etool doc-style" type="button" data-doc="panel" data-panel="text" aria-expanded="false"
                title="Text style" aria-label="Text style, font, size and colour"><span id="doc-style">Body</span>${icon('i-chev')}</button>
        ${t('bold', 'B', 'Bold')}${t('italic', 'I', 'Italic')}${t('underline', 'U', 'Underline')}
        ${p('colour', 'i-ink', 'Colour and highlight')}
        <span class="doc-sep"></span>
        ${p('para', 'i-align-l', 'Alignment, lists and spacing')}
        ${p('insert', 'i-plus', 'Insert')}
        ${p('more', 'i-more', 'More')}
      </div>`;
  },

  /** The letters after a font's name, in the language in use. */
  fontTaste() { return { 'hi-IN': '\u0905\u0906', 'te-IN': '\u0C05\u0C06' }[DocFill.localeAt(this.el)] || ''; },

  /** The last dot in a row of colours: every other one, or the one in use. */
  anyColour(kind, list, cur) {
    const own = cur && !list.some(([v]) => v === cur);
    return `<label class="dp-dot dp-any${own ? ' on' : ''}" data-any="${kind}" ${own ? `style="--c:${cur}"` : ''} aria-label="Any colour"><input type="color" data-pick="${kind}" value="${cur || (kind === 'ink' ? '#111111' : '#fff3a3')}"></label>`;
  },

  panels: {
    text() {
      const now = this.now();
      return `
        <p class="dp-label">Style</p>
        <div class="dp-row is-scroll">${DOC_STYLES.map(([v, l]) =>
          `<button type="button" class="dp-chip dp-${v}${now.block === v ? ' on' : ''}" data-doc="block" data-val="${v}" aria-pressed="${now.block === v}">${l}</button>`).join('')}</div>
        ${FontPick.row(now.font, 'data-doc="font" data-val', this.fontTaste(), 'data-doc="fonts"')}
        <div class="dp-two">
          <div><p class="dp-label">Size</p>
            <div class="dp-step"><button type="button" class="etool" data-doc="size" data-val="-1" aria-label="Smaller">${icon('i-minus')}</button>
              <input id="dp-size" type="text" inputmode="decimal" maxlength="5" autocomplete="off" enterkeyhint="done" value="${now.size}" aria-label="Text size, in points">
              <button type="button" class="etool" data-doc="size" data-val="1" aria-label="Larger">${icon('i-plus')}</button></div></div>
        </div>
        <div class="dp-row">
          ${[['strikeThrough', '<s>S</s>', 'Strikethrough'], ['superscript', 'x<sup>2</sup>', 'Superscript'], ['subscript', 'x<sub>2</sub>', 'Subscript']].map(([c, g, l]) =>
            `<button type="button" class="dp-chip" data-cmd="${c}" aria-label="${l}" aria-pressed="false"><span>${g}</span></button>`).join('')}
          <button type="button" class="dp-chip" data-doc="clear">${icon('i-erase')}Clear formatting</button>
          <button type="button" class="dp-chip" data-doc="copy-style">${icon('i-brush')}Copy style</button>
        </div>
        <div class="dp-row">
          <button type="button" class="dp-chip" data-doc="w-alike">${icon('i-copy')}Make every ${now.list ? 'list' : DOC_STYLES.find(x => x[0] === now.block)?.[1] || 'Body'} like this</button>
          <button type="button" class="dp-chip" data-doc="w-looks">${icon('i-type')}Look of the whole document</button>
        </div>`;
    },

    colour() {
      const now = this.now(), any = (kind, list) => this.anyColour(kind, list, now[kind]);
      const dot = (kind, v, l) => `<button type="button" class="dp-dot${v ? '' : ' is-none'}${now[kind] === v ? ' on' : ''}" ${v ? `style="--c:${v}"` : ''}
        data-doc="${kind}" data-val="${v}" aria-label="${l}" aria-pressed="${now[kind] === v}"></button>`;
      return `
        <p class="dp-label">Text colour</p><div class="dp-row">${DOC_COLOURS.map(([v, l]) => dot('ink', v, l)).join('')}${any('ink', DOC_COLOURS)}</div>
        <p class="dp-label">Highlight</p><div class="dp-row">${DOC_MARKS.map(([v, l]) => dot('mark', v, l)).join('')}${any('mark', DOC_MARKS)}</div>`;
    },

    para() {
      const now = this.now();
      const seg = (act, list, cur) => `<div class="dp-seg">${list.map(([v, body, l]) =>
        `<button type="button" class="${String(cur) === String(v) ? 'on' : ''}" data-doc="${act}" data-val="${v}" aria-label="${l}" aria-pressed="${String(cur) === String(v)}">${body}</button>`).join('')}</div>`;
      return `
        <div class="dp-two">
          <div><p class="dp-label">Align</p>${seg('align', [['left', icon('i-align-l'), 'Left'], ['center', icon('i-align-c'), 'Centre'], ['right', icon('i-align-r'), 'Right'], ['justify', icon('i-align-j'), 'Justify']], now.align)}</div>
          <div><p class="dp-label">Line spacing</p>${seg('spacing', [['1.15', '1.15', '1.15 lines'], ['1.45', '1.5', 'One and a half lines'], ['2', '2', 'Double']], now.spacing)}</div>
        </div>
        <div class="dp-two">
          <div><p class="dp-label">List</p>${seg('list', [['ul', icon('i-list'), 'Bullets'], ['ol', icon('i-numbers'), 'Numbers'], ['todo', icon('i-todo'), 'Checklist']], now.list)}${seg('numbers', [['dc', '1. 2.', 'One, two, three'], ['la', 'a. b.', 'Small letters'], ['ua', 'A. B.', 'Capital letters'], ['lr', 'i. ii.', 'Small Roman numbers'], ['ur', 'I. II.', 'Capital Roman numbers']], now.numbers)}</div>
          <div><p class="dp-label">Indent</p><div class="dp-seg"><button type="button" data-doc="indent" data-val="-1" aria-label="Move left">${icon('i-outdent')}</button><button type="button" data-doc="indent" data-val="1" aria-label="Move right">${icon('i-indent')}</button></div></div>
        </div>
        <div class="dp-two">
          ${[['top', 'Space above'], ['bottom', 'Space below']].map(([side, l]) => `<div><p class="dp-label">${l}</p>
            <div class="dp-step"><button type="button" class="etool" data-doc="gap" data-side="${side}" data-val="-1" aria-label="${l}, less">${icon('i-minus')}</button>
              <output id="dp-${side}">${now[side]}</output>
              <button type="button" class="etool" data-doc="gap" data-side="${side}" data-val="1" aria-label="${l}, more">${icon('i-plus')}</button></div></div>`).join('')}
        </div>`;
    },

    insert() {
      const it = (act, id, l) => `<button type="button" class="dp-tile" data-doc="${act}">${icon(id)}<span>${l}</span></button>`;
      return `
        <p class="dp-label">Things</p>
        <div class="dp-tiles">
          ${it('table-pick', 'i-sheet', 'Table')}${it('picture', 'i-image', 'Picture')}${it('scan', 'i-scan', 'Scan')}${it('shp-box', 'i-textbox', 'Text box')}
          ${it('notes', 'i-notebox', 'Tip or warning')}${it('shapes', 'i-shapes', 'Shapes')}${it('chart', 'i-chart', 'Chart')}
          ${it('qr', 'i-qr', 'QR code')}${it('equation', 'i-equation', 'Equation')}${it('symbols', 'i-smile', 'Symbols and emoji')}
          ${it('rule', 'i-minus', 'Line')}
        </div>
        <p class="dp-label">In the text</p>
        <div class="dp-tiles">
          ${it('quick', 'i-quick', 'Quick text')}${it('link', 'i-link', 'Link')}${it('date', 'i-clock', 'Date')}
          ${it('signature', 'i-sign', 'Signature')}${it('blank', 'i-blank', 'Blank to fill')}${it('tabs', 'i-tabdots', 'Dotted line')}
          ${it('footnote', 'i-footnote', 'Footnote')}${it('comment', 'i-comment', 'Comment')}${it('source', 'i-book', 'Source')}
          ${it('mention', 'i-mention', 'Point to…')}${it('x-spot', 'i-bookmark', 'Bookmark')}${it('x-to-table', 'i-convert', 'Text to table')}
          ${it('drop-cap', 'i-type', this.here('p.drop') ? 'Plain first letter' : 'Big first letter')}
        </div>
        <p class="dp-label">Page</p>
        <div class="dp-tiles">
          ${it('break', 'i-pagebreak', 'Page break')}${it('columns', 'i-columns', 'Columns')}
          ${it('turn-page', 'i-turnpage', (this.page.orient === 'landscape') === Boolean(this.inTurn()) ? 'Sideways page' : 'Upright page')}
          ${it('x-cover', 'i-cover', 'Cover page')}${it('letterhead', 'i-letterhead', 'Letterhead')}${it('x-edges', 'i-headfoot', 'Header and footer')}${it('page-no', 'i-hash', 'Page numbers')}${it('border', 'i-frame', 'Page border')}${it('watermark', 'i-watermark', 'Watermark')}
        </div>
        <p class="dp-label">Lists of what is here</p>
        <div class="dp-tiles">
          ${it('contents', 'i-contents', 'Contents')}${it('x-figs', 'i-list', 'Tables and pictures')}${it('caption-no', 'i-caption', 'Numbered caption')}
        </div>`;
    },

    table() {
      let cells = '';
      for (let r = 1; r <= 6; r++) for (let c = 1; c <= 6; c++) cells += `<button type="button" data-doc="table" data-r="${r}" data-c="${c}" aria-label="${r} rows, ${c} columns"></button>`;
      return `<p class="dp-label">Tap the size: down for rows, across for columns</p><div class="dp-grid">${cells}</div>`;
    },

    sort() { return this.sortPanel(); },
    design() { return this.designPanel(); },
    sums() { return this.sumPanel(); },
    columns() { return this.columnPanel(); },
    notes() { return this.notePanel(); },
    tabs() { return this.tabPanel(); },

    cells() {
      const it = (act, id, l, val = '') => `<button type="button" class="dp-tile" data-doc="${act}" data-val="${val}">${icon(id)}<span>${l}</span></button>`;
      return `
        <div class="dp-tiles">
          ${it('row', 'i-up', 'Row above', 'above')}${it('col', 'i-outdent', 'Column left', 'left')}
          ${it('width', 'i-minus', 'Narrower', -1)}${it('width', 'i-plus', 'Wider', 1)}
          ${it('width', 'i-sheet', 'Even columns', 0)}${it('head', 'i-board', 'Heading row')}
          ${it('join', 'i-indent', 'Join right', 'right')}${it('join', 'i-down', 'Join below', 'below')}
          ${it('split', 'i-organise', 'Split cell')}${it('row-del', 'i-erase', 'Delete row')}
          ${it('col-del', 'i-erase', 'Delete column')}${it('table-del', 'i-erase', 'Delete table')}
          ${it('lines', 'i-square', this.here('table')?.classList.contains('plain') ? 'Show lines' : 'Hide lines')}${it('x-to-text', 'i-align-l', 'Turn into text')}
        </div>`;
    },

    fill() {
      const now = this.now(), scope = this.fillFor ||= 'cell';
      return `
        <div class="dp-seg">${[['cell', 'Cell'], ['row', 'Row'], ['col', 'Column'], ['table', 'Table']].map(([v, l]) =>
          `<button type="button" class="${scope === v ? 'on' : ''}" data-doc="fill-for" data-val="${v}" aria-pressed="${scope === v}">${l}</button>`).join('')}</div>
        <p class="dp-label">Colour</p>
        <div class="dp-row">${DOC_FILLS.map(([v, l]) => `<button type="button" class="dp-dot${v ? '' : ' is-none'}${now.fill === v ? ' on' : ''}" ${v ? `style="--c:${v}"` : ''}
          data-doc="fill" data-val="${v}" aria-label="${l}" aria-pressed="${now.fill === v}"></button>`).join('')}${this.anyColour('fill', DOC_FILLS, now.fill)}</div>`;
    },

    shapes() { return this.shapeTiles(); },
    track() { return this.trackPanel(); },
    look() { return this.shapeLook(); },
    place() { return this.shapePlace(); },

    symbols() { return this.signsPanel(); },
    fonts() { return `<div class="dp-back"><button type="button" class="dp-chip" data-doc="panel" data-panel="text">${icon('i-chev')}Text</button><b>Fonts</b></div>${FontPick.all(this.now().font, 'data-doc="font" data-val', this.fontTaste())}`; },

    arrange() { return this.arrangePanel(); },
    letter() { return this.letterPanel(); },
    report() { return this.reportPanel(); },

    more() {
      const it = (act, id, l) => `<button type="button" class="dp-tile" data-doc="${act}">${icon(id)}<span>${l}</span></button>`;
      return `
        <p class="dp-label">Edit</p>
        <div class="dp-tiles">
          ${it('find', 'i-search', 'Find and replace')}${it('w-arrange', 'i-select', 'Select and move')}${it('outline', 'i-list', 'Sections')}
          ${it('w-looks', 'i-brush', 'Look')}${it('w-tidy', 'i-erase', 'Clean up')}${it('x-fix', 'i-autofix', 'Fix as you type')}${it('page', 'i-pagesetup', 'Page setup')}
          ${it('w-join', 'i-merge', 'Add a document')}${it('fill-in', 'i-blank', 'Fill in the blanks')}${it('many', 'i-people', 'One for each person')}
        </div>
        <p class="dp-label">Letters and reports</p>
        <div class="dp-tiles">
          ${it('lt-open', 'i-letterhead', 'Letter tools')}${it('rt-open', 'i-summarise', 'Report tools')}${it('lt-library', 'i-template', 'Ready-made pages')}
        </div>
        <p class="dp-label">Review</p>
        <div class="dp-tiles">
          ${it('w-check', 'i-check', 'Check document')}${it('track', 'i-track', 'Track changes')}${it('comments', 'i-comment', 'Comments')}
          ${it('w-compare', 'i-compare', 'Compare')}${it('w-history', 'i-clock', 'Earlier versions')}${it('stats', 'i-chart', 'Word count')}
          ${Speech.canRead ? it('w-read', 'i-speaker', 'Read aloud') : ''}${it('x-read', 'i-book', 'Reading view')}${it('quiet', 'i-quiet', 'Quiet writing')}${Speech.canDictate ? it('dictate', 'i-mic', 'Voice typing') : ''}
        </div>
        <p class="dp-label">Finish</p>
        <div class="dp-tiles">
          ${it('export', 'i-pdf', 'Preview and save')}${it('w-final', 'i-lock', 'Mark as final')}
        </div>`;
    },

    find() {
      return `
        <div class="dp-find">
          <input id="df-find" type="text" placeholder="Find" aria-label="Find" autocomplete="off" autocapitalize="off" spellcheck="false">
          <output id="df-count" aria-live="polite"></output>
          <button type="button" class="etool" data-doc="find-step" data-val="-1" aria-label="Previous match">${icon('i-up')}</button>
          <button type="button" class="etool" data-doc="find-step" data-val="1" aria-label="Next match">${icon('i-down')}</button>
          <input id="df-with" type="text" placeholder="Replace with" aria-label="Replace with" autocomplete="off" autocapitalize="off">
          <button type="button" class="dp-chip" data-doc="replace">Replace</button>
          <button type="button" class="dp-chip" data-doc="replace-all">All</button>
          <button type="button" class="etool" data-doc="panel" data-panel="find" aria-label="Close find">${icon('i-close')}</button>
        </div>${this.findRow()}`;
    }
  },

  /* ================= opening ================= */
  async mount(host, rec, content) {
    this.page = { ...(rec.props?.page || {}) };
    host.innerHTML = `
      <div class="doc-page">
        <button type="button" class="doc-cover" id="doc-cover" data-doc="x-cover" hidden></button>
        <div class="doc-paper" id="doc-paper">
          <div class="doc-frame" id="doc-frame" hidden></div>
          <button type="button" class="doc-head" id="doc-head" data-doc="letterhead" aria-label="Change the letterhead" hidden></button>
          <div class="doc-surface" id="doc-surface" contenteditable="true" spellcheck="true"
               role="textbox" aria-multiline="true" aria-label="Document body" data-hint="Start writing"></div>
          <div class="doc-notes" id="doc-notes" hidden></div>
          <div class="doc-cols" id="doc-cols"></div>
          <div class="doc-hold" id="doc-hold" hidden></div>
        </div>
        <div class="doc-start" id="doc-start" hidden>
          <p>Or start with</p>
          <div><button type="button" class="dp-chip" data-doc="open-word">${icon('i-import')}Open a file</button>${DOC_STARTERS.filter(id => TEMPLATES[id]).map(id => {
            const tpl = TEMPLATE_LIBRARY.find(x => x.id === id);
            return `<button type="button" class="dp-chip" data-doc="starter" data-val="${id}">${esc(tpl.label)}</button>`;
          }).join('')}<button type="button" class="dp-chip" data-doc="lt-library">${icon('i-template')}See them all</button></div>
        </div>
      </div>
      <div class="doc-status">
        <span class="doc-history"><button type="button" data-doc="undo" aria-label="Undo">${icon('i-undo')}</button><button type="button" data-doc="redo" aria-label="Redo">${icon('i-redo')}</button></span>
        <button type="button" data-doc="stats" id="doc-count">0 words</button>
        <button type="button" class="doc-blanks" data-doc="fill-in" id="doc-blanks" hidden></button>
        <button type="button" class="doc-near" data-doc="near" id="doc-fit" hidden></button>
        <button type="button" class="doc-track" data-doc="track" id="doc-track" hidden></button>
        <button type="button" class="doc-loud" data-doc="quiet">Done</button>
      </div><style id="doc-calm"></style>`;

    this.el = $('#doc-surface', host);
    const html = typeof content === 'string' ? content : (content ? await content.text() : '');
    this.el.innerHTML = DocHtml.clean(html) || '<p><br></p>';
    this.old = null; this.composing = false;
    this.applyPage(); this.pagesAt = null; this.syncRefs(); this.syncContents(); this.syncNotes(); this.syncShapes(); this.syncEqs();

    document.execCommand('defaultParagraphSeparator', false, 'p');
    this.pics = new Map();
    this.hist = [this.snap()]; this.at = 0;

    const on = (t, type, fn, opt) => { t.addEventListener(type, fn, opt); (this.off ||= []).push(() => t.removeEventListener(type, fn, opt)); };
    on(this.el, 'input', e => this.onInput(e));
    on(this.el, 'beforeinput', e => {
      // A phone keyboard says what it wants to delete, not which key was pressed.
      if (this.shp && /^deleteContent/.test(e.inputType)) { e.preventDefault(); return this.act('shp-del'); }
      if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') { e.preventDefault(); this.travel(e.inputType === 'historyUndo' ? -1 : 1); }
      else this.before(e);
    });
    /* A keyboard still working on a word must not have the page changed under
       it, so the marks wait until it says the word is finished. */
    on(this.el, 'compositionstart', () => { this.composing = true; });
    on(this.el, 'compositionend', () => { this.composing = false; setTimeout(() => { if (this.old && !this.composing && this.el?.isConnected) { this.reckon(this.ahead); this.commit(); } if (!this.composing && this.el?.isConnected && this.inside()) { const n = getSelection().focusNode, c = n?.nodeType === 3 ? n.nodeValue[getSelection().focusOffset - 1] : ''; if (/^[\s\u00A0,!?;]$/.test(c || '')) this.autoFix({ inputType: 'insertText', data: c }); } }, 80); });
    on(this.el, 'keydown', e => this.onKey(e));
    on(this.el, 'paste', e => this.onPaste(e));
    on(this.el, 'drop', e => { if (this.page.final) return e.preventDefault(); const f = [...(e.dataTransfer?.files || [])].filter(x => /^image\//.test(x.type)); if (f.length) { e.preventDefault(); this.addPicture(f[0]); } });
    on(this.el, 'click', e => this.onTap(e));
    /* Tapping the page means typing again: the keyboard comes back and the
       panel gets out of its way. */
    on(this.el, 'pointerdown', e => { this.el.inputMode = e.target.closest?.('.shp') ? 'none' : ''; if (this.panel && this.panel !== 'find') this.closePanel(); });
    on(this.el, 'blur', () => Editor.queueSave());
    on(document, 'selectionchange', () => { if (this.inside()) { this.keep(); this.refresh(); } });
    /* The keyboard coming back (after a sheet, say) takes half the page, and
       the browser leaves the line being written underneath it. It arrives in
       steps, so this waits for the last one. */
    const vv = window.visualViewport;
    if (vv) {
      let tall = vv.height;
      on(vv, 'resize', () => { clearTimeout(this.risen); this.risen = setTimeout(() => { const less = vv.height < tall - 120; tall = vv.height; if (less) this.seeLine(); }, 120); });
    }

    /* Pressing a tool must not take the selection away from the words. */
    const tools = $('#editor-tools');
    on(tools, 'pointerdown', e => { if (!e.target.closest('input')) e.preventDefault(); });
    on(tools, 'mousedown', e => { if (!e.target.closest('input')) e.preventDefault(); });
    on(tools, 'click', e => this.onTool(e));
    on(tools, 'input', e => { if (e.target.id === 'df-find') this.find(e.target.value); });
    on(tools, 'focusin', e => { if (e.target.id === 'dp-size') e.target.select(); });
    on(tools, 'change', e => {
      if (e.target.id === 'dp-size') this.setSize(e.target.value);
      if (e.target.dataset.pick) this.act(e.target.dataset.pick, e.target.value, e.target);
    });
    on(tools, 'keydown', e => {
      if (e.target.id === 'dp-size' && e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
      if (e.target.id === 'df-find' && e.key === 'Enter') { e.preventDefault(); this.step(e.shiftKey ? -1 : 1); }
      if (e.key === 'Escape' && this.panel) { e.preventDefault(); e.stopPropagation(); this.closePanel(); this.focus(); }
    });
    on(host, 'click', e => { if (e.target.closest('[data-doc]')) this.onTool(e); });
    on($('#doc-cols', host), 'pointerdown', e => this.dragCol(e));
    /* Android takes a drag over for scrolling after a few pixels, and the
       moves stop arriving. Refusing the touch is what keeps it ours. */
    on($('#doc-cols', host), 'touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    on($('#doc-hold', host), 'pointerdown', e => this.dragShape(e));
    on($('#doc-hold', host), 'touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    on(window, 'resize', () => { this.refresh(); this.fitPage(); });
    const grown = new ResizeObserver(() => { this.drawFrame(); this.hold(); }); grown.observe($('#doc-paper')); this.off.push(() => grown.disconnect());
    on($('.doc-status', host), 'pointerdown', e => e.preventDefault());
    on($('.doc-status', host), 'mousedown', e => e.preventDefault());

    this.count(); this.refresh();
    this.finding = { case: false, word: false, wild: false }; this.showFinal();
    this.rec = rec; DocEdit.offerPlace(this, rec);
  },

  /** Paper, margins and base font, as the page will print. */
  applyPage() {
    const paper = $('#doc-paper'), s = paper.style, p = DocHtml.paint(s, this.page);
    this.el.toggleAttribute('data-land', p.orient === 'landscape');
    this.type = DocHtml.type(this.page); this.fitPage();
    this.drawFrame(true); DocCover.card(this);
    const mark = DocHtml.mark(p);
    s.backgroundImage = mark ? `url(${mark})` : '';
    const l = p.letterhead, head = $('#doc-head');
    head.hidden = !(l?.name || l?.logo);
    paper.classList.toggle('has-head', !head.hidden);
    if (this.shapeFace) requestAnimationFrame(() => { if (this.el?.isConnected) { this.syncShapes(); this.syncTabs(); this.hold(); } });
    if (!head.hidden) {
      head.style.setProperty('--c', DocHtml.hex(l.colour) || '#0b6157');
      head.classList.toggle('is-mid', l.align === 'center');
      head.innerHTML = `${l.logo ? `<img src="${esc(l.logo)}" alt="">` : ''}<span>${l.name ? `<b>${esc(l.name)}</b>` : ''}${DocHtml.headLines(l).map(t => `<i>${esc(t)}</i>`).join('')}</span>`;
    }
  },

  /** A copied sheet is shown whole, with everything as large to the paper as it will be printed. */
  fitPage() {
    const paper = $('#doc-paper'), on = Boolean(this.page.fit), b = $('#doc-fit'); if (!paper) return; paper.classList.toggle('is-fit', on); if (b) { b.hidden = !on; b.textContent = this.near ? 'Whole page' : 'Larger'; }
    if (!on) { paper.style.zoom = ''; return; } const room = paper.parentElement.clientWidth - 16, wide = DocHtml.page(this.page).w * 96 / 72; paper.style.zoom = Math.min(1.5, Math.max(.2, room / wide)) * (this.near ? 2 : 1); DocHtml.rows(this.el);
  },

  /** Nothing was written yet. */
  blank() { return !this.el.textContent.trim() && !this.el.querySelector('img,table,hr,.shp,.eq'); },

  /** The border, round the whole of what is written rather than each page. */
  drawFrame(again = false) {
    const host = $('#doc-frame'), paper = $('#doc-paper');
    if (!host) return;
    const p = DocHtml.page(this.page), W = paper.offsetWidth, H = paper.offsetHeight, key = p.border && W ? `${W}x${H}` : '';
    if (!again && (host.dataset.key || '') === key) return;
    host.dataset.key = key; host.hidden = !key; paper.classList.toggle('has-frame', Boolean(key));
    if (!key) { host.textContent = ''; return; }
    const k = p.w / W;
    paper.style.setProperty('--frame', `${Math.round(DocFrame.inside(p.border) / k) + 8}px`);
    host.innerHTML = DocFrame.svg(p.border, p.w, paper.offsetHeight * k);
  },

  /* ---------- contents ----------
     Always made from the headings, so it cannot disagree with them. The page
     numbers come from the PDF's own layout, a moment after the typing stops. */
  syncContents() {
    const tocs = [...this.el.querySelectorAll('ol.toc:not(.refs)')];
    if (!tocs.length && !this.el.querySelector('.xr[data-as="page"]')) return;
    for (const t of tocs) {
      const figs = t.matches('.figs');
      t.contentEditable = 'false';
      const old = [...t.children].map(li => li.dataset.pg);
      const want = DocFigs.rows(this.el, t).map(r => [String(r.lv), r.text]);
      if (want.length === t.children.length && want.every(([lv, x], i) => t.children[i].textContent === x && t.children[i].dataset.lv === lv)) continue;
      t.replaceChildren(...want.map(([lv, x], i) => { const li = document.createElement('li'); li.dataset.lv = lv; if (old[i]) li.dataset.pg = old[i]; li.textContent = x; return li; }));
      if (!want.length) { const li = document.createElement('li'); li.dataset.lv = 1; li.textContent = figs ? `Every numbered ${t.dataset.l} will be listed here` : 'Your headings will be listed here'; t.append(li); }
    }
    clearTimeout(this.paging);
    this.paging = setTimeout(async () => {
      try {
        const { heads: at, ids, figs } = await DocPdf.places(this.serialize(), this.page);
        if (!this.el?.isConnected) return;
        this.pagesAt = ids; DocRefs.sync(this.el, ids);
        const all = DocFigs.all(this.el);
        for (const t of this.el.querySelectorAll('ol.toc:not(.refs)')) {
          const pages = t.matches('.figs') ? DocFigs.rows(this.el, t).map(r => figs[all.indexOf(r.el)]) : at;
          [...t.children].forEach((li, i) => { if (pages[i]) li.dataset.pg = pages[i]; });
        }
      } catch (err) { console.warn('Page numbers could not be worked out', err); }
    }, 700);
  },

  /* ---------- footnotes ----------
     The mark in the text carries its own words. The numbers, and the list at
     the foot of the page, are worked out from the marks each time. */
  syncNotes() {
    const all = [...this.el.querySelectorAll('sup.fn')], host = $('#doc-notes');
    all.forEach((n, i) => { const t = String(i + 1); if (n.textContent !== t) n.textContent = t; if (n.contentEditable !== 'false') n.contentEditable = 'false'; });
    host.hidden = !all.length;
    host.innerHTML = all.map((n, i) => `<button type="button" data-doc="fn-open" data-val="${i}"><b>${i + 1}</b><span>${esc(n.dataset.note)}</span></button>`).join('');
  },

  /** Every comment once, in the order they come: [{ id, note, by, at, els }]. */
  comments() {
    const out = new Map();
    for (const n of this.el.querySelectorAll('span.cm')) {
      const c = out.get(n.dataset.c) || { id: n.dataset.c, note: n.dataset.note, by: n.dataset.by || '', at: n.dataset.at || '', els: [] };
      c.els.push(n); out.set(c.id, c);
    }
    return [...out.values()];
  },

  /** The words a comment is about, with a space where a paragraph ends. */
  about(c) { return c.els.map((x, i) => (i && !x.closest(this.LEAF)?.contains(c.els[i - 1]) ? ' ' : '') + x.textContent).join(''); },

  /** The pieces of text inside a range, cut to its edges. */
  textIn(r) {
    const out = [], w = document.createTreeWalker(this.el, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (!r.intersectsNode(n) || n.parentElement.closest('.fn,.toc,pre,.shp,.eq,.xr,.td')) continue;
      const a = n === r.startContainer ? r.startOffset : 0, b = n === r.endContainer ? r.endOffset : n.length;
      if (b > a) out.push([n, a, b]);
    }
    return out;
  },

  /** What a comment is about: the words picked, or the word the caret is in. */
  target() {
    const r = this.range.cloneRange();
    if (!r.collapsed) return r;
    const n = r.startContainer;
    if (n.nodeType === 3) {
      const t = n.nodeValue; let a = r.startOffset, b = a;
      while (a > 0 && /\S/.test(t[a - 1])) a--;
      while (b < t.length && /\S/.test(t[b])) b++;
      if (b > a) { r.setStart(n, a); r.setEnd(n, b); return r; }
    }
    const box = this.up(n, this.LEAF);
    if (box) r.selectNodeContents(box);
    return r;
  },

  async addNote() {
    this.focus(); this.closePanel();
    if (this.here('pre')) return toast('Footnotes cannot go inside code');
    const r = this.range.cloneRange(); r.collapse(false);
    const text = await DocSheets.words({ title: 'Footnote', sub: 'Printed small at the foot of the page, with a number in the text.', label: 'What it says', ok: 'Add footnote', empty: 'Type the footnote first' });
    this.write(r);
    const at = getSelection().getRangeAt(0), sup = document.createElement('sup');
    sup.className = 'fn'; sup.dataset.note = text; sup.textContent = '1'; sup.contentEditable = 'false';
    at.insertNode(sup); this.mine(sup);
    if (sup.nextSibling?.nodeType === 3 && !sup.nextSibling.length) sup.nextSibling.remove();
    if (sup.nextSibling?.nodeName === 'BR' && sup.nextSibling === sup.parentElement.lastChild && sup.previousSibling) sup.nextSibling.remove();
    const s = getSelection(), after = document.createRange(); after.setStartAfter(this.past(sup)); after.collapse(true);
    s.removeAllRanges(); s.addRange(after); this.keep();
    this.commit();
  },

  async addComment() {
    this.focus(); this.closePanel();
    const r = this.target(), list = this.textIn(r), about = list.map(([n, a, b]) => n.nodeValue.slice(a, b)).join('').trim();
    if (!about) return toast('Pick the words your comment is about first');
    const text = await DocSheets.words({ title: 'Comment', quote: about, sub: 'Only for you and the people you send a Word file to. It is never in the PDF.', label: 'Your comment', ok: 'Add comment', empty: 'Type the comment first' });
    const id = `c${Date.now().toString(36)}`, at = `${new Date().toISOString().slice(0, 19)}Z`;
    let last = null;
    for (const [n, a, b] of list) {
      if (!this.el.contains(n)) continue;
      if (b < n.length) n.splitText(b);
      const t = a ? n.splitText(a) : n, w = document.createElement('span');
      w.className = 'cm'; Object.assign(w.dataset, { c: id, note: text, at });
      t.before(w); w.append(t); last = w;
    }
    if (last) this.caretIn(last, true);
    this.commit();
  },

  /* ---------- two columns ----------
     Marked where they start and where they end. A phone is too narrow to write
     in two columns, so the page says where they are and the preview shows them. */
  inTwo() {
    const s = getSelection(), node = this.inside() ? s.focusNode : this.range?.startContainer;
    const top = node && [...this.el.children].find(c => c.contains(node));
    for (let n = top; n; n = n.previousElementSibling) if (n.matches('hr.two,hr.three,hr.one')) return n.matches('.one') ? null : n;
    return null;
  },

  columns(n) {
    const start = this.inTwo(), name = DocHtml.COLS[n], mark = c => { const h = document.createElement('hr'); h.className = c; return h; };
    if (start && n > 1) { start.className = name; return toast(n === 3 ? 'Three columns now' : 'Two columns now'); }
    if (start) {
      const all = [...this.el.querySelectorAll('hr.two,hr.three,hr.one')], i = all.indexOf(start), was = all[i - 1];
      for (let n = start.nextElementSibling; n && n !== all[i + 1]; n = n.nextElementSibling) if (n.previousElementSibling.matches('hr.cb')) n.previousElementSibling.remove();
      if (all[i + 1]?.matches('.one')) all[i + 1].remove();
      if (was && !was.matches('.one')) start.className = 'one'; else start.remove();
      return toast('Back to one column');
    }
    if (n < 2) return;
    const r = getSelection().getRangeAt(0);
    let picked = [...this.el.children].filter(c => r.intersectsNode(c));
    if (r.collapsed) {
      // A title runs across the top; the columns start under it.
      while (picked[0]?.matches('h1.title,p.subtitle') && picked[0].nextElementSibling) picked = [picked[0].nextElementSibling];
    }
    if (!picked.length || this.isBlank()) return toast('Write something first, then choose the columns');
    picked[0].before(mark(name));
    if (!r.collapsed) picked[picked.length - 1].after(mark('one'));
    const say = n === 3 ? 'hree columns' : 'wo columns';
    toast(r.collapsed ? `T${say} from here on. Preview shows how it looks` : `Those paragraphs are in t${say}. Preview shows how they look`);
  },

  /* ---------- copy style ---------- */
  copyStyle() {
    this.focus(); this.closePanel();
    const r = this.range, first = r.collapsed ? r.startContainer : this.textIn(r)[0]?.[0] || r.startContainer;
    const box = this.up(first, this.LEAF), b = this.up(first, 'h1,h2,h3,blockquote,pre,p'), f = {};
    for (let n = first.nodeType === 1 ? first : first.parentElement; n && n !== box && n !== this.el; n = n.parentElement) {
      const k = { B: 'bold', I: 'italic', U: 'underline', S: 'strikeThrough', SUP: 'superscript', SUB: 'subscript' }[n.tagName];
      if (k) f[k] = true;
      f.color ||= DocHtml.hex(n.style.color); f.mark ||= DocHtml.hex(n.style.backgroundColor);
      f.size ||= DocHtml.pt(n.style.fontSize); f.font ||= DocHtml.fontKey(n.style.fontFamily);
    }
    const css = {};
    for (const k of ['textAlign', 'lineHeight', 'marginTop', 'marginBottom', 'marginLeft']) css[k] = box?.style[k] || '';
    this.brush = { inline: f, kind: b ? this.now().block : '', css };
    if (!r.collapsed) this.caretIn(r.endContainer.nodeType === 3 ? r.endContainer.parentElement : r.endContainer, true);
    this.refresh();
    toast('Style copied. Pick some words, or tap a paragraph, then Paste style');
  },

  pasteStyle() {
    const { inline: f, kind, css } = this.brush;
    this.focus();
    const lone = getSelection().isCollapsed, blocks = this.selected();
    const boxes = [], all = lone || blocks.length > 1 || getSelection().toString().trim() === blocks[0]?.textContent.trim();
    if (all) for (let b of blocks) {
      if (!/^(LI|TD|TH)$/.test(b.tagName) && kind) b = this.become(b, kind) || b;
      boxes.push(b);
    }
    /* Last, because clearing the old formatting also clears the alignment. */
    const dress = () => {
      for (const b of boxes) {
        for (const [k, v] of Object.entries(css)) if (!/^(LI|TD|TH)$/.test(b.tagName) || /^(textAlign|lineHeight)$/.test(k)) b.style[k] = v;
        if (!b.getAttribute('style')) b.removeAttribute('style');
      }
    };
    if (kind === 'pre' && all) return dress();
    if (lone) { const box = this.here(this.LEAF); if (!box) return dress(); const r = document.createRange(); r.selectNodeContents(box); const s = getSelection(); s.removeAllRanges(); s.addRange(r); this.keep(); }
    if (!getSelection().toString().trim()) return dress();
    const run = (c, v, withCss = false) => this.exec(c, v, withCss);
    run('removeFormat');
    for (const k of ['bold', 'italic', 'underline', 'strikeThrough', 'superscript', 'subscript']) if (f[k] && !document.queryCommandState(k)) run(k);
    if (f.color) run('foreColor', f.color, true);
    if (f.mark) run('hiliteColor', f.mark, true);
    if (f.font) run('fontName', DocHtml.FONTS[f.font].css, true);
    if (f.size) { this.size = f.size; run('fontSize', '7'); this.tidy(); }
    getSelection().collapseToEnd(); this.keep(); dress();
  },

  /* ---------- quiet writing ----------
     Only the page, with the paragraph being written at full strength. The rule
     that dims the others lives in a style sheet, so nothing is added to the
     document itself. */
  quiet(on = !this.quietOn) {
    this.quietOn = on;
    this.closePanel(); this.brush = null;
    $('#screen-editor').classList.toggle('is-quiet', on);
    this.calm();
    if (on) { this.focus(); this.level(); } else this.refresh();
  },

  calm() {
    const s = $('#doc-calm');
    if (!s) return;
    const node = this.inside() ? getSelection().focusNode : this.range?.startContainer;
    const i = [...this.el.children].findIndex(c => c.contains(node)) + 1;
    s.textContent = this.quietOn && i ? `#doc-surface > :not(:nth-child(${i})) { opacity: .3; }` : '';
  },

  /** Keeps the line being written near the middle, so the eye can stay still. */
  level() {
    if (!this.quietOn || !this.inside()) return;
    const r = getSelection().getRangeAt(0).cloneRange(); r.collapse(false);
    const box = r.getClientRects()[0] || this.here(this.LEAF)?.getBoundingClientRect(), view = $('#editor-body').getBoundingClientRect();
    if (box) { const by = box.top - (view.top + view.height * .42); if (Math.abs(by) > 8) $('#editor-body').scrollTop += by; }
  },

  /** The Back button closes what is open here before it leaves the document. */
  back() {
    if (this.readingOff()) return true;
    if (this.quietOn) { this.quiet(false); return true; }
    if (this.panel) { this.closePanel(); return true; }
    if (this.brush) { this.brush = null; this.refresh(); return true; }
    if (this.shp) { this.shp = null; this.refresh(); return true; }
    return false;
  },

  /* ================= selection ================= */
  inside() {
    const s = getSelection();
    return s.rangeCount > 0 && this.el.contains(s.getRangeAt(0).commonAncestorContainer);
  },
  keep() { this.range = getSelection().getRangeAt(0).cloneRange(); },

  /** Brings the line being written into view. The line, not its paragraph, which can be taller than the room left. */
  seeLine() {
    if (document.activeElement !== this.el || !this.inside()) return;
    let room = this.el.parentElement;
    while (room && !(/auto|scroll/.test(getComputedStyle(room).overflowY) && room.scrollHeight > room.clientHeight)) room = room.parentElement;
    const at = getSelection().getRangeAt(0), leaf = this.here(this.LEAF), line = at.getClientRects()[0] || leaf?.getBoundingClientRect();
    if (!room || !line) return;
    const box = room.getBoundingClientRect(), under = line.bottom + 56 - box.bottom, over = box.top + 12 - line.top;     // 56: the undo buttons float there
    if (under > 0) room.scrollTop += under; else if (over > 0) room.scrollTop -= over;
  },

  /** Back to where the person was, whatever has had the focus since. */
  focus(range = null) {
    const s = getSelection();
    if (!range && this.inside()) this.keep();        // where they are now beats where they were
    if (range) this.range = range;
    this.el.focus({ preventScroll: true });
    if (this.range && this.el.contains(this.range.startContainer)) { s.removeAllRanges(); s.addRange(this.range); }
    else if (!this.inside()) { const r = document.createRange(); r.selectNodeContents(this.el); r.collapse(false); s.removeAllRanges(); s.addRange(r); }
    if (this.inside()) this.keep();        // a new page has no place noted yet, and the browser says so only later
  },

  /** Back to typing: a panel sends the keyboard away, and only a fresh focus brings it back. */
  write(range = null) {
    if (!range && this.inside()) this.keep();
    this.el.inputMode = ''; this.el.blur(); this.focus(range);
  },

  caretIn(node, end = false) {
    const r = document.createRange();
    r.selectNodeContents(node); r.collapse(!end || node.innerHTML === '<br>');
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); this.keep();
  },

  up(node, sel) {
    const e = node?.nodeType === 1 ? node : node?.parentElement;
    const hit = e?.closest(sel);
    return hit && this.el.contains(hit) && hit !== this.el ? hit : null;
  },
  here(sel) { return this.inside() ? this.up(getSelection().focusNode, sel) : null; },

  LEAF: 'h1,h2,h3,p,blockquote,pre,li,td,th',
  /** The innermost blocks the selection touches. */
  selected() {
    if (!this.inside()) this.focus();
    const r = getSelection().getRangeAt(0);
    const all = [...this.el.querySelectorAll(this.LEAF)].filter(b => r.intersectsNode(b));
    /* An item holding a sub-list counts only when its own words are touched,
       not whenever something underneath it is. */
    const own = b => [...b.childNodes].some(n => !/^(UL|OL)$/.test(n.nodeName) && r.intersectsNode(n));
    const leaf = all.filter(b => !b.closest('.toc')).filter(b => b.tagName === 'LI' ? own(b) && !b.querySelector(':scope > :is(p, h1, h2, h3)') : !all.some(o => o !== b && b.contains(o)));
    if (leaf.length) return leaf;
    const one = this.here(this.LEAF);
    return one ? [one] : [];
  },

  /** What the toolbar should say about the place the caret is in. */
  now() {
    const s = getSelection(), node = this.inside() ? s.focusNode : this.range?.startContainer;
    const e = (node?.nodeType === 1 ? node : node?.parentElement) || this.el;
    const cs = getComputedStyle(this.el.contains(e) ? e : this.el);
    const b = this.up(e, 'h1,h2,h3,blockquote,pre,p'), li = this.up(e, 'li'), box = this.up(e, this.LEAF);
    const list = li?.parentElement;
    const k = Object.keys(DocHtml.FONTS).find(x => x === DocHtml.fontKey(cs.fontFamily)) || 'sans';
    const lh = parseFloat(box?.style.lineHeight) || (box ? this.type[box.tagName.toLowerCase()]?.lh : 0) || 1.45;
    let mark = '';
    for (let n = e; n && n !== this.el; n = n.parentElement) if (n.style?.backgroundColor) { mark = DocHtml.hex(n.style.backgroundColor); break; }
    const at = box ? getComputedStyle(box).textAlign : 'left';
    const kind = !b ? 'p' : b.classList.contains('title') ? 'title' : b.classList.contains('subtitle') ? 'subtitle' : b.classList.contains('caption') ? 'caption' : b.tagName.toLowerCase();
    const gap = (k, d) => Math.round(box?.style[k] ? DocHtml.pt(box.style[k]) : d);
    const cell = this.up(e, 'td,th');
    return {
      top: gap('marginTop', this.type[kind].before), bottom: gap('marginBottom', this.type[li ? 'li' : kind].after),
      fill: DocHtml.hex(cell?.style.backgroundColor),
      block: kind,
      numbers: list?.tagName === 'OL' ? DocHtml.numbers(list) : '',
      list: !list ? '' : list.classList.contains('todo') ? 'todo' : list.tagName.toLowerCase(),
      align: { center: 'center', right: 'right', end: 'right', justify: 'justify' }[at] || 'left',
      font: k, size: (at => at && this.el.contains(at) && DocHtml.pt(at.style.fontSize))(e.closest('[style*="font-size"]')) || (cell && !cell.closest('.bx') && kind === 'p' ? 10 : Math.round(parseFloat(cs.fontSize) * 1.5) / 2), spacing: lh,
      ink: DocHtml.hex(cs.color), mark, shape: this.shapeNow()
    };
  },

  refresh() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      if (!this.el?.isConnected) return;
      const tools = $('#editor-tools'), n = this.now(), here = this.inside();
      for (const b of tools.querySelectorAll('[data-cmd]')) {
        let on = false; try { on = here && document.queryCommandState(b.dataset.cmd); } catch { /* not a state */ }
        b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
      }
      $('#doc-style').textContent = n.list === 'todo' ? 'Checklist' : n.list ? 'List' : DOC_STYLES.find(x => x[0] === n.block)?.[1] || 'Body';
      for (const b of $$('#screen-editor [data-doc="undo"]')) b.disabled = this.at < 1 && !this.typing && !this.paged;
      for (const b of $$('#screen-editor [data-doc="redo"]')) b.disabled = this.at >= this.hist.length - 1;
      for (const b of tools.querySelectorAll('.doc-panel [data-val]')) {
        const v = { align: n.align, spacing: n.spacing, list: n.list, numbers: n.numbers, block: n.block, font: n.font, ink: n.ink, mark: n.mark, fill: n.fill, ...n.shape }[b.dataset.doc];
        if (v === undefined) continue;
        const on = String(v) === b.dataset.val; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
      }
      for (const [id, v] of [['top', n.top], ['bottom', n.bottom], ['shp-size', n.shape.size], ['shp-w', `${Math.round(n.shape.w)}%`]]) { const o = $(`#dp-${id}`); if (o) o.textContent = v; }
      const size = $('#dp-size'); if (size && size !== document.activeElement) size.value = n.size;
      for (const b of tools.querySelectorAll('[data-any]')) {
        const v = n[b.dataset.any] ?? n.shape[b.dataset.any], own = Boolean(v) && !b.parentElement.querySelector(`[data-val="${v}"]`);
        b.classList.toggle('on', own); if (own) { b.style.setProperty('--c', v); b.firstElementChild.value = v; } else b.style.removeProperty('--c');
      }
      this.context(); if (this.quietOn) this.calm();
    });
  },

  /** Table and picture tools, shown only while you are in one. */
  context() {
    const host = $('#doc-ctx');
    if (this.pic && !this.el.contains(this.pic)) this.pic = null;
    if (this.toc && !this.el.contains(this.toc)) this.toc = null;
    if (this.mark && !this.el.contains(this.mark)) this.mark = null;
    const obj = this.pic || this.toc || this.mark ? (this.shp = null) || (!this.pic && !this.toc && !this.mark.closest('.free') && this.here('table.bx')) : this.obj();
    const cell = !this.pic && !this.toc && !obj && this.here('td,th');
    const want = this.brush ? 'brush' : this.pic ? 'pic' : this.toc ? (this.toc.matches('.refs') ? 'refs' : 'toc') : this.mark ? (this.mark.matches('.fn') ? 'fn' : this.mark.matches('.eq') ? 'eq' : this.mark.matches('.xr') ? 'xr' : this.mark.matches('.tb') ? 'tb' : this.mark.matches('.cm') ? 'cm' : 'tc') : this.shp ? 'shp' : obj ? 'bx' : cell ? 'table' : '';
    const key = want === 'refs' ? `refs:${this.tocAt}:${this.toc.children[this.tocAt]?.textContent}` : want === 'tc' ? `tc:${this.changeOf(this.mark, DocTrack.groups(this.el))}:${this.at}` : want === 'eq' ? `eq:${this.mark.dataset.m}` : want === 'tb' ? `tb:${JSON.stringify(this.mark.dataset)}` : want === 'toc' ? `toc:${this.toc.className}` : want === 'xr' ? `xr:${JSON.stringify(this.mark.dataset)}${this.mark.textContent}` : /^(fn|cm)$/.test(want) ? `${want}:${this.mark.dataset.note}` : want === 'shp' ? `shp:${this.shp.dataset.k}${this.shp.closest('.free') ? ':free' : ''}` : want;
    if (host.dataset.key !== key) {
      host.dataset.key = key; host.dataset.for = want;
      host.hidden = !want;
      const b = (act, l, id, val = '') => `<button type="button" class="dp-chip" data-doc="${act}" data-val="${val}">${id ? icon(id) : ''}${l}</button>`;
      const tool = (name, l, id) => `<button type="button" class="dp-chip" data-doc="panel" data-panel="${name}" aria-expanded="${this.panel === name}">${icon(id)}${l}</button>`;
      host.innerHTML = want === 'pic'
        ? `${b('pic-words', 'Change words', 'i-type')}${b('x-pic', 'Adjust', 'i-adjust')}${b('crop', 'Crop', 'i-crop')}${b('caption', 'Caption', 'i-caption')}${b('caption-no', 'Numbered caption', 'i-caption')}<span class="doc-sep"></span>${b('pic-size', '25%', '', 25)}${b('pic-size', '50%', '', 50)}${b('pic-size', '75%', '', 75)}${b('pic-size', 'Full', '', 100)}<span class="doc-sep"></span>${b('pic-align', 'Left', 'i-align-l', 'left')}${b('pic-align', 'Centre', 'i-align-c', 'center')}${b('pic-align', 'Right', 'i-align-r', 'right')}<span class="doc-sep"></span>${b('pic-alt', 'Describe', 'i-write')}${b('pic-del', 'Remove', 'i-erase')}`
        : want === 'table'
          ? `${b('row', 'Row', 'i-plus', 'below')}${b('col', 'Column', 'i-plus', 'right')}${tool('design', 'Design', 'i-brush')}${tool('sums', 'Totals', 'i-sum')}${tool('sort', 'Sort', 'i-sort')}${b('chart-table', 'Chart', 'i-chart')}${b('caption-no', 'Caption', 'i-caption')}${tool('fill', 'Colour', 'i-ink')}${tool('cells', 'More', 'i-more')}`
          : want === 'shp' && DocShape.DATA.test(this.shp.dataset.k) ? `${b('shp-data', this.shp.dataset.k === 'chart' ? 'Edit chart' : 'Edit code', 'i-write')}${tool('place', 'Place', 'i-move')}${this.shp.closest('.free') ? '' : b('caption-no', 'Caption', 'i-caption')}${b('shp-copy', 'Copy', 'i-copy')}${b('shp-del', 'Remove', 'i-erase')}`
          : want === 'shp' ? `${DocShape.LINES.test(this.shp.dataset.k) ? '' : b('shp-text', 'Words', 'i-type')}${tool('look', 'Style', 'i-brush')}${tool('place', 'Place', 'i-move')}${DocShape.TURNS[this.shp.dataset.k] ? b('shp-turn', 'Turn', 'i-turn-r') : ''}${b('shp-copy', 'Copy', 'i-copy')}${b('shp-del', 'Remove', 'i-erase')}`
          : want === 'bx' ? `${tool('look', 'Box style', 'i-brush')}${tool('place', 'Place', 'i-move')}${b('shp-copy', 'Copy', 'i-copy')}${b('shp-del', 'Remove', 'i-erase')}`
          : want === 'brush' ? `${b('paste-style', 'Paste style', 'i-brush')}${b('brush-off', 'Finish', 'i-check')}`
          : want === 'fn' || want === 'cm' ? `<span class="doc-say">${this.mark.dataset.by ? `<b>${esc(this.mark.dataset.by)}</b> ` : ''}${esc(this.mark.dataset.note)}</span>${b('mark-edit', 'Edit', 'i-write')}${b('mark-del', 'Remove', 'i-erase')}`
          : want === 'tc' ? this.changeBar(b)
          : want === 'eq' ? `<span class="doc-say">${esc(this.mark.dataset.m)}</span>${b('mark-edit', 'Edit', 'i-write')}${b('eq-copy', 'Copy', 'i-copy')}${b('mark-del', 'Remove', 'i-erase')}`
          : want === 'xr' ? this.refBar(b)
          : want === 'tb' ? this.tabBar(b)
          : want === 'refs' ? this.listBar(b)
          : want === 'toc' ? `${b('toc-go', this.toc.matches('.figs') ? 'Go to it' : 'Go to heading', 'i-chev')}${b('toc-del', this.toc.matches('.figs') ? 'Remove list' : 'Remove contents', 'i-erase')}`
          : '';
    }
    if ((!cell && /^(cells|fill|sort|design|sums)$/.test(this.panel)) || (!obj && /^(look|place)$/.test(this.panel))) this.closePanel();
    this.hold(); this.lightChange();
    for (const q of this.el.querySelectorAll('.eq.is-picked,.xr.is-picked,.tb.is-picked')) if (q !== this.mark) q.classList.remove('is-picked');
    if (/^(eq|xr|tb)$/.test(want)) this.mark.classList.add('is-picked');
    this.handles(cell ? cell.closest('table') : null);
    for (const im of this.el.querySelectorAll('img.is-picked')) if (im !== this.pic) im.classList.remove('is-picked');
    this.pic?.classList.add('is-picked');
    if (this.pic) for (const b of host.querySelectorAll('[data-doc="pic-size"]')) b.classList.toggle('on', parseInt(this.pic.style.width, 10) === +b.dataset.val);
  },

  /* ================= history ================= */
  html() { return this.settled().innerHTML.replace(/(<span class="eq[^>]*>)<svg[^]*?<\/svg>/g, '$1').replace(/ class="is-picked"/g, '').replace(/ is-picked/g, '').replace(/ data-pg="\d+"/g, '').replace(/(<span class="xr[^>]*) data-lost=""/g, '$1').replace(/<span class="tb[^>]*>/g, t => t.replace(/ (style|contenteditable)="[^"]*"/g, '')); },

  /* Pictures are swapped for a short name, or a hundred steps would hold a
     hundred copies of every photo. */
  snap() {
    const pics = this.pics ||= new Map();
    // The page a mention is on comes later than what was typed, so it is no step of its own.
    const html = this.html().replace(/(<span class="xr"[^>]*data-as="page"[^>]*>)[^<]*/g, '$1\u00B7').replace(/data:image\/[^"]+/g, m => {
      if (!pics.has(m)) pics.set(m, `pic:${pics.size}`);
      return pics.get(m);
    });
    // Most steps leave the page alone, and a logo in it is long: one copy is enough.
    const last = this.hist?.[this.at], how = last?.page === this.page ? last.how : JSON.stringify({ ...this.page, track: undefined, final: undefined });
    return { html, sel: this.path(), page: this.page, how };
  },

  path() {
    if (!this.inside()) return null;
    const r = getSelection().getRangeAt(0);
    const walk = (n, o) => { const p = [o]; for (; n && n !== this.el; n = n.parentNode) p.unshift([...n.parentNode.childNodes].indexOf(n)); return p; };
    return [walk(r.startContainer, r.startOffset), walk(r.endContainer, r.endOffset)];
  },

  goto(sel) {
    if (!sel) return;
    const find = p => { let n = this.el; for (const i of p.slice(0, -1)) n = n?.childNodes[i] || n; return [n, Math.min(p[p.length - 1], n.nodeType === 3 ? n.length : n.childNodes.length)]; };
    try {
      const r = document.createRange(); r.setStart(...find(sel[0])); r.setEnd(...find(sel[1]));
      const s = getSelection(); s.removeAllRanges(); s.addRange(r); this.keep();
    } catch { /* the page changed shape; the caret stays where it is */ }
  },

  /** One finished change: remembered, saved and reflected in the toolbar. */
  commit() {
    clearTimeout(this.typing); clearTimeout(this.paged); this.typing = this.paged = null;
    if (this.old && !this.composing) this.reckon(this.ahead);
    DocHtml.tidyCols(this.el); DocSpot.tidy(this.el); this.syncRefs(); this.syncContents(); this.syncNotes(); this.syncTotals(); this.syncShapes(); this.syncEqs(); this.syncTabs();
    const s = this.snap();
    if (s.html !== this.hist[this.at]?.html || s.how !== this.hist[this.at].how) {
      this.hist = this.hist.slice(0, this.at + 1); this.hist.push(s);
      if (this.hist.length > 120) this.hist.shift();
      this.at = this.hist.length - 1;
      Editor.markDirty();
    } else this.hist[this.at].sel = s.sel;
    this.count(); this.refresh();
  },

  /** Paper, margins, header, border and the like: one step back undoes one. */
  setPage(change) {
    this.page = { ...this.page, ...change };
    this.applyPage(); this.syncContents(); Editor.markDirty();
    clearTimeout(this.paged);                            // a header is typed letter by letter
    this.paged = setTimeout(() => this.commit(), 600);
  },

  travel(by) {
    if (this.typing || this.paged) this.commit();
    const s = this.hist[this.at + by];
    if (!s) return;
    if (s.how !== this.hist[this.at].how) {
      this.page = { ...s.page, track: this.page.track, final: this.page.final }; this.applyPage();
      // A header or a margin is not something the screen always shows changing.
      toast(by < 0 ? 'Page change undone' : 'Page change put back');
    }
    if (by < 0) this.autoUndone(this.at);
    this.at += by;
    const back = new Map([...this.pics].map(([d, k]) => [k, d]));
    this.el.innerHTML = s.html.replace(/"(pic:\d+)"/g, (m, k) => `"${back.get(k)}"`);
    this.pic = null; this.toc = null; this.mark = null; this.shp = null; this.old = null;
    this.syncRefs(); this.syncContents(); this.syncNotes(); this.syncShapes(); this.syncEqs(); this.syncTabs();
    if (document.activeElement !== this.el) this.el.inputMode = 'none';      // not typing, so no keyboard
    this.el.focus({ preventScroll: true });
    this.goto(s.sel || this.hist[this.at - by]?.sel);
    this.here(this.LEAF)?.scrollIntoView({ block: 'nearest' });
    Editor.markDirty(); this.count(); this.refresh();
  },

  /* ================= typing ================= */
  onInput(e) {
    this.tidy(); this.toc = null; this.mark = null; this.shp = null;
    if (this.old && !this.composing && !e?.isComposing) this.reckon(this.ahead);
    if (this.split) this.parted();
    // Typing over a total makes it yours: it stops adding up.
    this.here('td[data-sum]')?.removeAttribute('data-sum');
    if (e?.data === ' ' || (e?.data || '').endsWith(' ')) this.shortcut();
    this.autoFix(e);
    if (e?.inputType === 'insertParagraph') this.newLine();
    this.syncTabs(this.here(this.LEAF));
    if (!this.el.firstElementChild) { this.el.innerHTML = '<p><br></p>'; this.caretIn(this.el.firstElementChild); }
    Editor.markDirty();
    clearTimeout(this.typing);
    // A word at a time is what undo should take back, not a letter or a page.
    this.typing = setTimeout(() => this.commit(), 450);
    if (e?.inputType === 'insertParagraph') this.commit();
    this.count(); this.refresh(); this.level();
  },

  /** A new item starts unticked, and writing after a heading is body text. */
  newLine() {
    const li = this.here('li');
    if (li && !li.textContent.trim()) li.removeAttribute('data-done');
    const h = this.here('h1,h2,h3,p.subtitle,p.caption');
    if (h && !h.textContent.trim() && !h.querySelector('img,.shp,.eq,.tb')) this.become(h, 'p');
    // The next line of a price list wants its gap, but not a second bookmark.
    this.here('[data-bk]')?.previousElementSibling?.matches('[data-bk]') && this.here('[data-bk]').removeAttribute('data-bk');
    // Only the paragraph that starts the page keeps its big first letter.
    const d = this.here('p.drop'), over = d?.previousElementSibling;
    if (over?.matches('p.drop')) (over.textContent.trim() ? d : over).removeAttribute('class');
    // Under an equation on its own line, writing starts at the side again.
    const p = this.here('p'), up = p?.previousElementSibling, eq = up?.querySelector('.eq');
    if (eq && !p.textContent.trim() && !p.querySelector('.eq,img,.shp') && DocMath.alone(eq)) p.style.textAlign = '';
  },

  /** The browser's size command only knows 1 to 7, so 7 stands in for the real one. */
  tidy() {
    for (const f of this.el.querySelectorAll('font[size="7"]')) {
      const s = document.createElement('span');
      s.style.fontSize = `${this.size || 11}pt`;
      if (f.color) s.style.color = f.color;
      if (f.face) s.style.fontFamily = f.face;
      for (const k of f.querySelectorAll('[style*="font-size"]')) k.style.fontSize = '';
      const sel = getSelection(), r = sel.rangeCount ? sel.getRangeAt(0) : null;
      const mark = r && [r.startContainer, r.startOffset, r.endContainer, r.endOffset].map(x => x === f ? s : x);
      while (f.firstChild) s.append(f.firstChild);
      f.replaceWith(s);
      if (mark) try { const n = document.createRange(); n.setStart(mark[0], mark[1]); n.setEnd(mark[2], mark[3]); sel.removeAllRanges(); sel.addRange(n); this.keep(); } catch { /* keep going */ }
    }
  },

  /** "# " makes a heading, "- " a list, "1. " numbers, "[] " a checklist, "> " a quote. */
  shortcut() {
    const p = this.here('p'); const s = getSelection();
    if (!p || this.here('li,td,th') || !s.isCollapsed) return;
    const r = document.createRange(); r.selectNodeContents(p); r.setEnd(s.focusNode, s.focusOffset);
    const t = r.toString().replace(/\u00A0/g, ' ');
    const m = t.match(/^(#{1,3}|[-*]|1[.)]|\[ ?\]|>) $/);
    if (!m) return;
    this.commit();                                   // so one undo gives back what was typed
    r.deleteContents();
    if (!p.childNodes.length || !p.textContent) p.innerHTML = '<br>';
    this.caretIn(p);
    const k = m[1];
    if (k[0] === '#') this.become(p, `h${k.length}`);
    else if (k === '>') this.become(p, 'blockquote');
    else this.list(k[0] === '1' ? 'ol' : k[0] === '[' ? 'todo' : 'ul');
  },

  onKey(e) {
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    const take = fn => { e.preventDefault(); e.stopPropagation(); fn(); };
    if (mod && !e.altKey) {
      if (k === 'z') return take(() => this.travel(e.shiftKey ? 1 : -1));
      if (k === 'y') return take(() => this.travel(1));
      if (k === 'b' || k === 'i' || k === 'u') return take(() => this.cmd({ b: 'bold', i: 'italic', u: 'underline' }[k]));
      if (k === 'k') return take(() => this.link());
      if (k === 'f' || k === 'h') return take(() => this.openPanel('find'));
      if (k === 'p') return take(() => this.download());
      if (e.shiftKey && (e.code === 'Digit7' || e.code === 'Digit8' || e.code === 'Digit9')) return take(() => { this.list({ Digit7: 'ol', Digit8: 'ul', Digit9: 'todo' }[e.code]); this.commit(); });
    }
    if (mod && e.altKey && /^Digit[0-3]$/.test(e.code)) return take(() => { this.block(e.code === 'Digit0' ? 'p' : `h${e.code[5]}`); this.commit(); });
    if (e.key === 'Tab') {
      const cell = this.here('td,th'), li = this.here('li');
      if (cell && !cell.closest('.bx')) return take(() => this.nextCell(cell, e.shiftKey ? -1 : 1));
      if (li) return take(() => { this.indent(e.shiftKey ? -1 : 1); this.commit(); });
      return take(() => this.say('\u2003'));
    }
    if (this.shp && (e.key === 'Backspace' || e.key === 'Delete')) return take(() => this.act('shp-del'));
    if (this.shp && !mod && this.nudge(e.key)) return take(() => {});
    if (this.pic && (e.key === 'Backspace' || e.key === 'Delete')) return take(() => this.act('pic-del'));
    if (this.mark?.matches('.eq') && (e.key === 'Backspace' || e.key === 'Delete')) return take(() => this.act('mark-del'));
    /* Enter inside a code block is a new line of code; a second one leaves it. */
    const pre = e.key === 'Enter' && !e.shiftKey && this.here('pre');
    if (pre) return take(() => {
      if (/\n$/.test(pre.textContent) && this.atEnd(pre)) {
        pre.textContent = pre.textContent.replace(/\n+$/, '');
        const p = document.createElement('p'); p.innerHTML = '<br>'; pre.after(p); this.caretIn(p);
      } else document.execCommand('insertText', false, '\n');
      this.commit();
    });
  },

  atEnd(node) {
    const s = getSelection(), r = document.createRange();
    r.selectNodeContents(node); r.setStart(s.focusNode, s.focusOffset);
    return !r.toString().trim();
  },

  /** A tap in a blank picks all of it, so what is typed takes its place. */
  pickBlank() {
    const s = getSelection();
    if (!s.isCollapsed || !this.inside()) return;
    const hit = (this.blanks || []).find(b => !b.range.collapsed && b.range.comparePoint(s.focusNode, s.focusOffset) === 0
      && (s.focusNode !== b.range.startContainer || s.focusOffset > b.range.startOffset) && (s.focusNode !== b.range.endContainer || s.focusOffset < b.range.endOffset));
    if (hit) { s.removeAllRanges(); s.addRange(hit.range.cloneRange()); this.keep(); }
  },

  onTap(e) {
    if (this.page.final) return;
    const li = e.target.closest?.('ul.todo > li');
    if (li && e.clientX < li.getBoundingClientRect().left) {      // the box sits in the margin
      li.toggleAttribute('data-done'); return this.commit();
    }
    this.toc = e.target.closest?.('ol.toc') || null;
    this.mark = e.target.closest?.('sup.fn,span.cm,span.eq,span.xr,span.tb') || e.target.closest?.('.ti,.td') || e.target.closest?.('tr[data-pi],tr[data-pd]') || (e.target.matches?.('hr[data-pi],hr[data-pd]') ? e.target : null);
    if (this.mark?.matches('.eq,.xr,.tb')) { const r = document.createRange(); r.setStartAfter(this.mark); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); this.keep(); }
    if (this.toc) {
      this.tocAt = [...this.toc.children].indexOf(e.target.closest('li'));
      const to = this.toc.nextElementSibling || this.toc.previousElementSibling;
      if (to) this.caretIn(to);
    }
    const shape = !this.toc && !this.mark && (e.target.closest?.('.shp') || this.under(e));
    if (shape) return this.pick(shape);
    this.shp = null;
    this.pickBlank();
    this.pic = e.target.tagName === 'IMG' ? e.target : null;
    if (this.pic) { const r = document.createRange(); r.selectNode(this.pic); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
    const a = e.target.closest?.('a[href]');
    if (a && (e.ctrlKey || e.metaKey)) window.open(a.href, '_blank', 'noopener');
    this.refresh();
  },

  /** Formatting survives a paste; scripts, web pictures and page clutter do not. */
  onPaste(e) {
    e.preventDefault();
    const d = e.clipboardData;
    const file = [...(d.files || [])].find(f => /^image\//.test(f.type));
    const html = d.getData('text/html');
    if (file && !html) return this.addPicture(file);
    if (this.page.track) return this.pasteFrom(d);
    if (html && !this.here('pre')) {
      const clean = DocTrack.clear(DocHtml.clean(html));
      const only = document.implementation.createHTMLDocument(''); only.body.innerHTML = clean;
      const one = only.body.children.length === 1 && only.body.firstElementChild;
      if (one && /^(P|H[1-3])$/.test(one.tagName)) document.execCommand('insertHTML', false, one.innerHTML);
      else this.putPaste([...only.body.children]);
    } else document.execCommand('insertText', false, d.getData('text/plain'));
    this.commit();
  },

  /* ================= doing things ================= */
  onTool(e) {
    const t = e.target.closest('[data-cmd],[data-doc]');
    if (!t || t.disabled) return;
    e.preventDefault(); e.stopPropagation();
    if (t.dataset.cmd) return this.cmd(t.dataset.cmd);
    this.act(t.dataset.doc, t.dataset.val, t);
  },

  /**
   * A command that restyles text. The browser would take a footnote for
   * ordinary raised text and flatten it, words and all, so each one in the
   * selection is set aside behind a picture while the command runs.
   */
  exec(name, value = null, css = false) {
    const go = () => { document.execCommand('styleWithCSS', false, css); document.execCommand(name, false, value); };
    const s = getSelection(), r = s.rangeCount && s.getRangeAt(0);
    const all = r && !r.collapsed ? [...this.el.querySelectorAll('sup.fn,.shp,.eq,.xr,.tb')].filter(n => r.intersectsNode(n) && !n.closest('.free')) : [];
    if (!all.length) return go();
    const swap = list => {
      const now = s.getRangeAt(0);
      for (const [a] of list) {                          // an edge inside a mark moves outside it
        if (a.contains(now.startContainer)) now.setStartBefore(a);
        if (a.contains(now.endContainer)) now.setEndAfter(a);
      }
      const { startContainer: sc, startOffset: so, endContainer: ec, endOffset: eo } = now;
      for (const [a, b] of list) a.replaceWith(b);
      s.setBaseAndExtent(sc, so, ec, eo);
    };
    const held = all.map((n, i) => { const im = document.createElement('img'); im.dataset.hold = i; return [n, im]; });
    swap(held);
    try { go(); } finally {
      swap(held.map(([n, im], i) => [im.isConnected ? im : this.el.querySelector(`img[data-hold="${i}"]`), n]).filter(([a]) => a));
    }
  },

  cmd(name) {
    this.focus(); this.reckon();
    this.exec(name);
    if (getSelection().isCollapsed) this.refresh(); else this.commit();
  },

  inline(name, value) {
    this.focus(); this.reckon();
    this.exec(name, value, name !== 'fontSize');
    this.tidy();
    if (getSelection().isCollapsed) this.refresh(); else this.commit();
  },

  /** Any size at all, to the half point, as Word has it. */
  setSize(v) {
    const n = parseFloat(String(v).replace(',', '.')), [lo, hi] = DocHtml.SIZE;
    if (!(n > 0)) return this.refresh();
    this.size = Math.max(lo, Math.min(hi, Math.round(n * 2) / 2));
    if (this.size !== n && (n < lo || n > hi)) toast(`Sizes go from ${lo} to ${hi}`);
    this.focus();
    this.sized = getSelection().isCollapsed;
    this.inline('fontSize', '7');
    requestAnimationFrame(() => { const o = $('#dp-size'); if (o) o.value = this.size; });
  },

  act(what, val, t) {
    if (this.page.final && !/^(w-(again|final|check|history|compare|read|rd-\w+)|x-spot|lt-(open|check|msg|env|next|library)|rt-(open|check|next)|stats|outline|export)$/.test(what)) return toast('Marked as final. Tap Edit again to change it');
    if (/^shp-/.test(what)) return this.shapeAct(what, val);
    if (/^w-/.test(what)) return this.workAct(what.slice(2), val);
    if (/^x-/.test(what)) return this.pieceAct(what.slice(2), val, t);
    if (/^lt-/.test(what)) return this.letterAct(what.slice(3), val);
    if (/^rt-/.test(what)) return this.reportAct(what.slice(3), val);
    const page = ['align', 'spacing', 'list', 'numbers', 'indent', 'block', 'clear', 'rule', 'break', 'date', 'symbol', 'table', 'row', 'col', 'row-del', 'col-del', 'head', 'table-del',
      'gap', 'contents', 'columns', 'notes', 'tabs', 'drop-cap', 'turn-page', 'caption-no', 'paste-style', 'join', 'split', 'width', 'sum', 'fill', 'lines', 'sort'];
    if (page.includes(what)) this.focus();
    switch (what) {
      case 'undo': return this.travel(-1);
      case 'redo': return this.travel(1);
      case 'panel': return this.panel === t.dataset.panel ? this.closePanel() : this.openPanel(t.dataset.panel);
      case 'table-pick': return this.openPanel('table');
      case 'symbols': return this.openPanel('symbols');
      case 'shapes': return this.openPanel('shapes');
      case 'find': return this.openPanel('find');

      case 'block': this.block(val); break;
      case 'fonts': return this.openPanel('fonts');
      case 'font': FontPick.used(val); return this.inline('fontName', DocHtml.FONTS[val].css);
      case 'size': {
        const steps = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 32, 40, 48, 60, 72, 96, 120, 150, 200];
        const cur = this.size && getSelection().isCollapsed && this.sized ? this.size : this.now().size;
        return this.setSize(+val > 0 ? steps.find(s => s > cur) || 200 : [...steps].reverse().find(s => s < cur) || 5);
      }
      case 'ink': return this.inline('foreColor', val);
      case 'mark': return this.inline('hiliteColor', val || 'transparent');
      case 'clear':
        this.exec('removeFormat');
        for (const b of this.selected()) { b.removeAttribute('style'); if (/^(H[1-3]|BLOCKQUOTE)$/.test(b.tagName) || b.matches('p.subtitle,p.caption')) this.become(b, 'p'); }
        break;

      case 'align': for (const b of this.selected()) b.style.textAlign = val === 'left' ? '' : val; break;
      case 'spacing': for (const b of this.selected()) b.style.lineHeight = val; break;
      case 'list': this.list(val); break;
      case 'numbers': {
        if (this.now().list !== 'ol') this.list('ol');
        const all = new Set(this.selected().map(b => b.closest('ol')).filter(o => o && this.el.contains(o)));
        for (const o of all) DocHtml.setNumbers(o, val);
        break;
      }
      case 'indent': this.indent(+val); break;
      case 'gap': {
        const side = t.dataset.side, key = side === 'top' ? 'marginTop' : 'marginBottom', steps = [0, 3, 6, 9, 12, 18, 24, 36, 48, 72];
        const cur = this.now()[side], to = +val > 0 ? steps.find(x => x > cur) ?? 72 : [...steps].reverse().find(x => x < cur) ?? 0;
        for (const b of this.selected()) if (!/^T[DH]$/.test(b.tagName)) b.style[key] = `${to}pt`;
        break;
      }
      case 'contents': {
        const have = this.el.querySelector('ol.toc:not(.refs,.figs)');
        if (have) { have.scrollIntoView({ block: 'center' }); this.closePanel(); return toast('The contents list is already here'); }
        if (!DocHtml.heads(this.el).length) return toast('Give your sections headings first. The contents list is made from them');
        const o = document.createElement('ol'); o.className = 'toc';
        this.putBlocks([o]); this.closePanel(); break;
      }
      case 'toc-go': { const h = DocFigs.rows(this.el, this.toc)[Math.max(0, this.tocAt)]?.el; this.toc = null; if (h) { this.caretIn(h, true); h.scrollIntoView({ block: 'start' }); } return this.refresh(); }
      case 'toc-del': this.toc?.remove(); this.toc = null; if (!this.el.firstElementChild) this.el.innerHTML = '<p><br></p>'; break;
      case 'letterhead': return DocSheets.letterhead(this);
      case 'watermark': return DocSheets.watermark(this);
      case 'open-word': return DocEdit.fromPhone();

      case 'equation': return this.addEquation();
      case 'chart': return this.addChart();
      case 'chart-table': return this.tableChart();
      case 'qr': return this.addCode();
      case 'quick': return this.quickText();
      case 'eq-copy': {
        const m = this.mark; if (!m) return;
        const n = DocMath.make(m.dataset.m); (m.closest('.ti,.td') || m).after(' ', n); this.mine(n); this.syncEqs(); this.mark = n; break;
      }
      case 'track': return this.panel === 'track' ? this.closePanel() : this.openPanel('track');
      case 'tc-on': return this.setTrack(Boolean(val));
      case 'tc-step': return this.stepChange(+val);
      case 'tc-yes': case 'tc-no': return this.decide(what === 'tc-yes');
      case 'tc-all': case 'tc-none': return this.decideAll(what === 'tc-all');
      case 'footnote': return this.addNote();
      case 'comment': return this.addComment();
      case 'comments': return DocSheets.comments(this);
      case 'fn-open': this.show(this.el.querySelectorAll('sup.fn')[+val] || null);
        // falls through: a note in the list opens the same way as its mark
      case 'mark-edit': {
        const m = this.mark;
        if (!m) return;
        if (m.matches('.eq')) return this.editEquation(m);
        const fn = m.matches('.fn');
        DocSheets.words({ title: fn ? `Footnote ${m.textContent}` : 'Comment', quote: fn ? '' : this.about(this.comments().find(c => c.id === m.dataset.c)),
          sub: !fn && m.dataset.by ? `From ${m.dataset.by}` : '', label: fn ? 'What it says' : 'Your comment', value: m.dataset.note, ok: 'Save', remove: fn ? 'Remove footnote' : 'Remove comment', empty: 'Type something, or use Remove' })
          .then(v => { this.mark = m; if (v === false) return this.act('mark-del'); for (const x of this.marks()) x.dataset.note = v; this.commit(); });
        return;
      }
      case 'mark-del': {
        const m = this.mark; this.mark = null;
        if (!m) return;
        const box = this.up(m, this.LEAF);
        for (const x of this.marks(m)) if (!x.matches('.fn,.eq,.xr,.tb')) x.replaceWith(...x.childNodes); else if (this.page.track) DocTrack.gone([x]); else DocTrack.drop(x);
        box?.normalize(); if (box && !box.childNodes.length) box.innerHTML = '<br>';
        break;
      }
      case 'columns': case 'notes': case 'tabs': return this.panel === what ? this.closePanel() : this.openPanel(what);
      case 'page-no': return DocSheets.page(this, 'pg-numbers');
      case 'drop-cap': {
        const p = this.selected().find(b => b.parentElement === this.el && b.matches('p:not(.subtitle,.caption,.free)'));
        if (!p) return toast('Tap in an ordinary paragraph first');
        if (p.matches('.drop')) p.removeAttribute('class');
        else if (DocHtml.initial(p)) p.className = 'drop'; else return toast('The paragraph has to start with a word');
        this.closePanel(); break;
      }
      case 'turn-page': this.turnPage(); this.closePanel(); break;
      case 'caption-no': this.closePanel(); return this.numberCaption();
      case 'mention': return this.mention();
      case 'source': return this.addSource();
      case 'sc-form': case 'sc-page': case 'sc-edit': case 'sc-go': case 'sc-out': case 'sc-add': case 'sc-style': case 'sc-list-del': return this.sourceAct(what, val);
      case 'sort': return this.sortRows(val);
      case 'xr-go': case 'xr-as': case 'xr-pick': case 'xr-label': return this.refAct(what, val);
      case 'copy-style': return this.copyStyle();
      case 'paste-style': this.pasteStyle(); break;
      case 'brush-off': this.brush = null; return this.refresh();
      case 'quiet': return this.quiet();
      case 'near': { this.near = !this.near; this.fitPage(); return this.refresh(); }
      case 'pic-words': return this.pic && ScanSheet.edit(this, this.pic);
      case 'crop': return this.pic && DocSheets.crop(this, this.pic);
      case 'caption': {
        const im = this.pic, cell = this.up(im, 'td,th');
        if (!im) return;
        if (this.up(im, 'li')) return toast('A picture in a list cannot have a caption');
        let p = this.up(im, 'p');
        if (!p && cell) { p = document.createElement('p'); p.append(...cell.childNodes); cell.append(p); }
        if (!p) return;
        let c = p.nextElementSibling;
        if (!c?.matches('p.caption')) {
          c = document.createElement('p'); c.className = 'caption'; c.innerHTML = '<br>'; c.style.textAlign = p.style.textAlign;
          p.style.marginBottom = '4pt'; p.after(c);
        }
        this.pic = null; this.write(); this.caretIn(c, true); break;
      }

      case 'table': this.addTable(+t.dataset.r, +t.dataset.c); this.closePanel(); break;
      case 'row': case 'col': case 'row-del': case 'col-del': case 'head': case 'table-del':
      case 'join': case 'split': case 'width': case 'sum': this.tableEdit(what, val); break;
      case 'fill-for': this.fillFor = val; this.openPanel('fill'); return;
      case 'fill': {
        const cell = this.here('td,th');
        if (!cell) return;
        const g = DocHtml.grid(cell.closest('table')), at = g.pos.get(cell), picked = this.cells();
        const want = [...g.pos].filter(([c, p]) => ({ cell: picked.includes(c), table: true,
          row: p.r < at.r + at.rs && p.r + p.rs > at.r, col: p.c < at.c + at.cs && p.c + p.cs > at.c })[this.fillFor || 'cell']).map(x => x[0]);
        for (const c of want) c.style.backgroundColor = val;
        break;
      }
      case 'picture': return this.pickPicture();
      case 'scan': return void ScanIn.into.doc(this).catch(err => { console.warn(err); toast('That scan could not be put in'); });
      case 'pic-size': if (this.pic) this.pic.style.width = `${val}%`; break;
      case 'pic-align': { const p = this.pic && this.up(this.pic, this.LEAF); if (p) p.style.textAlign = val === 'left' ? '' : val; break; }
      case 'pic-del': { const p = this.up(this.pic, 'p'); if (this.pic && this.page.track) DocTrack.gone([this.pic]); else this.pic?.remove(); this.pic = null; if (p && !p.childNodes.length) p.innerHTML = '<br>'; if (p) this.caretIn(p); break; }
      case 'pic-alt': {
        const im = this.pic;
        Dialog.ask({ title: 'Describe this picture', message: 'Read aloud to people who cannot see it. It does not show on the page.', value: im?.alt || '', ok: 'Save' })
          .then(v => { if (v !== null && im) { im.alt = v; this.commit(); } });
        return;
      }
      case 'link': return this.link();
      case 'rule': this.putBlocks([document.createElement('hr')]); this.closePanel(); break;
      case 'break': { const h = document.createElement('hr'); h.className = 'pb'; this.putBlocks([h]); this.closePanel(); break; }
      case 'date': this.say(new Date().toLocaleDateString(DocFill.localeAt(this.here(this.LEAF), this.el), { day: 'numeric', month: 'long', year: 'numeric' })); break;
      case 'symbol': this.signUsed(val); this.say(val); break;
      case 'signature': return this.signature();

      case 'find-step': return this.step(+val);
      case 'replace': return this.replace(false);
      case 'replace-all': return this.replace(true);
      case 'page': return DocSheets.page(this);
      case 'border': return DocSheets.border(this);
      case 'blank': return DocFill.add(this);
      case 'fill-in': return DocFill.ask(this);
      case 'many': return DocFill.many(this);
      case 'lines': this.here('table')?.classList.toggle('plain'); this.openPanel('cells'); break;
      case 'outline': return DocSheets.outline(this);
      case 'stats': return DocSheets.stats(this);
      case 'export': return this.download();
      case 'dictate': this.closePanel(); this.focus(); return SpeechFlow.dictateInto(this.el, { label: 'the document' });
      case 'starter': this.el.innerHTML = DocHtml.clean(TEMPLATES[val].content); if (TEMPLATES[val].page) { this.page = structuredClone(TEMPLATES[val].page); this.applyPage(); } if (/^Untitled/.test($('#editor-title').value)) $('#editor-title').value = TEMPLATES[val].name; this.caretIn(this.el.firstElementChild); this.commit(); DocFill.ask(this, { fresh: true }); return;
    }
    this.commit();
  },

  /** Puts a footnote or a comment in the bar above the tools. */
  show(m) { this.pic = null; this.shp = null; this.toc = null; this.mark = m; this.el.inputMode = ''; this.refresh(); },

  /** Every piece one comment lies over, or the one footnote. */
  marks(m = this.mark) { return m.matches('.fn,.eq,.xr,.tb') ? [m] : [...this.el.querySelectorAll('span.cm')].filter(x => x.dataset.c === m.dataset.c); },

  openPanel(name) {
    const host = $('#doc-panel'), fresh = host.hidden || host.dataset.name !== name;
    this.panel = name;
    host.innerHTML = this.panels[name].call(this);
    host.hidden = false; host.dataset.name = name; if (fresh) host.scrollTop = 0;
    for (const on of $$('.is-scroll > .on', host)) on.parentElement.scrollLeft = on.offsetLeft - on.parentElement.offsetLeft - 48;   // open at the one in use
    for (const b of $$('#editor-tools [data-panel]')) b.setAttribute('aria-expanded', b.dataset.panel === name);
    if (name === 'find') {
      const picked = this.inside() ? getSelection().toString().trim() : '';
      const f = $('#df-find'); if (picked && picked.length < 80) f.value = picked;
      f.focus(); f.select(); this.find(f.value);
      return;
    }
    this.clearFind();
    /* A panel and a keyboard together leave no page to look at. This puts the
       keyboard away and keeps the selection. */
    if (matchMedia('(pointer: coarse)').matches && document.activeElement === this.el) {
      this.el.inputMode = 'none'; this.el.blur(); this.focus();
    }
    this.refresh();
    const about = /^(look|place)$/.test(name) && this.obj();
    setTimeout(() => about ? about.scrollIntoView({ block: 'center' }) : this.here(this.LEAF)?.scrollIntoView({ block: 'nearest' }), 60);
  },

  closePanel() {
    if (this.panel === 'find') this.clearFind();
    this.panel = null;
    const host = $('#doc-panel');
    host.hidden = true; host.innerHTML = '';
    for (const b of $$('#editor-tools [data-panel]')) b.setAttribute('aria-expanded', false);
  },

  /* ---------- blocks ---------- */
  become(node, kind) {
    const tag = kind === 'title' ? 'h1' : /^(subtitle|caption)$/.test(kind) ? 'p' : kind;
    const n = document.createElement(tag);
    if (/^(title|subtitle|caption)$/.test(kind)) n.className = kind;
    if (node.style.textAlign) n.style.textAlign = node.style.textAlign;
    DocTrack.carry(node, n);
    if (node.dataset.id && /^H[1-3]$/.test(n.tagName)) n.dataset.id = node.dataset.id;      // still what is pointed at
    const sel = this.path();
    if (tag === 'pre') { node.querySelectorAll('.fn,.td').forEach(x => x.remove()); node.querySelectorAll('.eq').forEach(x => x.replaceWith(x.dataset.m)); for (const k of ['data-pi', 'data-pd']) n.removeAttribute(k); n.textContent = node.textContent; } else while (node.firstChild) n.append(node.firstChild);
    if (!n.childNodes.length) n.innerHTML = '<br>';
    node.replaceWith(n);
    this.goto(sel);
    return n;
  },

  block(kind) {
    for (const b of this.selected()) {
      if (b.tagName === 'LI') {
        if (kind === 'p') this.unlist(b);
      } else if (!/^T[DH]$/.test(b.tagName)) this.become(b, kind);
    }
  },

  list(kind) {
    const cur = this.now().list, sel = this.path();
    if (cur === kind) { this.selected().filter(b => b.tagName === 'LI').forEach(li => this.unlist(li)); return; }
    if (cur) {                                          // one kind of list to another
      const old = this.here('ul,ol');
      const n = document.createElement(kind === 'ol' ? 'ol' : 'ul');
      if (kind === 'todo') n.className = 'todo';
      while (old.firstChild) n.append(old.firstChild);
      old.replaceWith(n); this.goto(sel); return;
    }
    const blocks = this.selected().filter(b => !/^(LI|TD|TH)$/.test(b.tagName));
    if (!blocks.length) return;
    const n = document.createElement(kind === 'ol' ? 'ol' : 'ul');
    if (kind === 'todo') n.className = 'todo';
    const s = getSelection(), mark = [s.anchorNode, s.anchorOffset, s.focusNode, s.focusOffset];
    blocks[0].before(n);
    for (const b of blocks) {
      const li = document.createElement('li'); DocTrack.carry(b, li);
      while (b.firstChild) li.append(b.firstChild);
      if (!li.childNodes.length) li.innerHTML = '<br>';
      if (mark[0] === b) mark[0] = li; if (mark[2] === b) mark[2] = li;
      n.append(li); b.remove();
    }
    // Next to a list of the same kind it joins it, so numbers carry on.
    for (const [side, put] of [['previousElementSibling', 'prepend'], ['nextElementSibling', 'append']]) {
      const o = n[side];
      if (o && o.tagName === n.tagName && o.className === n.className) { n[put](...o.childNodes); o.remove(); }
    }
    try { s.setBaseAndExtent(...mark); this.keep(); } catch { this.caretIn(n.lastElementChild, true); }
  },

  /** Take one item out of its list, leaving the rest of the list whole. */
  unlist(li) {
    const list = li.parentElement;
    if (!list || !/^(UL|OL)$/.test(list.tagName)) return;
    const p = document.createElement('p'), sel = getSelection(); DocTrack.carry(li, p);
    const mark = [sel.anchorNode, sel.anchorOffset, sel.focusNode, sel.focusOffset].map(x => x === li ? p : x);
    const subs = [...li.children].filter(c => /^(UL|OL)$/.test(c.tagName));
    const rest = list.cloneNode(false); rest.removeAttribute('start');
    while (li.nextElementSibling) rest.append(li.nextElementSibling);
    subs.forEach(s => s.remove());
    while (li.firstChild) p.append(li.firstChild);
    if (!p.childNodes.length) p.innerHTML = '<br>';
    const outer = list.parentElement.closest('li');
    if (outer && this.el.contains(outer)) { const item = document.createElement('li'); while (p.firstChild) item.append(p.firstChild); outer.after(item); if (rest.children.length) item.append(rest); mark.forEach((x, i) => { if (x === p) mark[i] = item; }); }
    else { list.after(p); if (rest.children.length) p.after(rest); subs.reverse().forEach(s => p.after(s)); }
    li.remove();
    if (!list.children.length) list.remove();
    try { sel.setBaseAndExtent(...mark); this.keep(); } catch { /* caret gone */ }
  },

  indent(by) {
    for (const b of this.selected()) {
      if (b.tagName !== 'LI') {
        const v = Math.max(0, Math.min(144, DocHtml.pt(b.style.marginLeft) + by * 24));
        b.style.marginLeft = v ? `${v}pt` : '';
        continue;
      }
      const list = b.parentElement, sel = this.path(), node = getSelection().focusNode, at = getSelection().focusOffset;
      if (by > 0) {
        const prev = b.previousElementSibling;
        if (!prev) continue;                            // the first item has nothing to sit under
        let sub = [...prev.children].find(c => c.tagName === list.tagName);
        if (!sub) { sub = list.cloneNode(false); sub.removeAttribute('start'); prev.append(sub); if (sub.tagName === 'OL') DocHtml.setNumbers(sub, ''); }
        sub.append(b);
      } else if (list.parentElement.closest('li') && this.el.contains(list.parentElement.closest('li'))) {
        const outer = list.parentElement.closest('li');
        const rest = [...list.children].slice([...list.children].indexOf(b) + 1);
        if (rest.length) { const sub = list.cloneNode(false); sub.append(...rest); b.append(sub); }
        outer.after(b);
        if (!list.children.length) list.remove();
      } else { this.unlist(b); continue; }
      try { const r = document.createRange(); r.setStart(node, at); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); this.keep(); } catch { this.goto(sel); }
    }
  },

  /** Put whole blocks after the one the caret is in, and carry on below them. */
  putBlocks(nodes) {
    this.focus();
    if (!nodes.length) return;
    this.toc = this.mark = null;                        // the bar is for what goes in now
    let at = this.here(this.LEAF);
    const top = at && [...this.el.children].find(c => c.contains(at));
    const empty = top && top.tagName === 'P' && !top.textContent.trim() && !top.querySelector('img,.shp,.eq,.tb');
    if (this.page.track) DocTrack.fresh(nodes);
    if (top) top.after(...nodes); else this.el.append(...nodes);
    if (empty) top.remove();
    const last = nodes[nodes.length - 1];
    let next = last.nextElementSibling;
    if (!next || /^(HR|TABLE)$/.test(next.tagName) || next.classList.contains('toc')) { next = document.createElement('p'); next.innerHTML = '<br>'; last.after(next); }
    if (/^(HR|TABLE|OL)$/.test(last.tagName) && (last.tagName !== 'OL' || last.classList.contains('toc'))) this.caretIn(next); else this.caretIn(last, true);
    (this.here(this.LEAF) || last).scrollIntoView({ block: 'nearest' });
  },

  /**
   * Pasted paragraphs go where the caret is, as in any word processor: the first
   * joins the words before it and the last joins the words after it. Anything
   * picked is replaced.
   */
  putPaste(nodes) {
    this.focus();
    if (!nodes.length) return;
    const over = !getSelection().isCollapsed;
    if (over) document.execCommand('delete');
    const track = this.page.track;
    const inBox = this.here('table.bx'), cell = !inBox && this.here('td,th'), li = this.here('li'), box = cell || li || this.here(this.LEAF);
    const isText = n => /^(P|H[1-3])$/.test(n.tagName), full = n => n.textContent.trim() || n.querySelector('img,sup.fn,.shp,.eq,.tb');
    const isList = n => /^(UL|OL)$/.test(n.tagName) && !n.classList.contains('toc');
    if (!box || ((cell || li || inBox) && !nodes.every(n => isText(n) || isList(n) || n.tagName === 'BLOCKQUOTE'))) return this.putBlocks(nodes);
    if (cell) {                                         // a cell takes them as lines
      const lines = nodes.flatMap(n => isList(n) ? [...n.querySelectorAll('li')].map(x => { const c = x.cloneNode(true); c.querySelectorAll('ul,ol').forEach(s => s.remove()); return c; }) : [n]);
      this.note(); document.execCommand('insertHTML', false, lines.map(n => n.innerHTML).join('<br>')); return this.reckon();
    }
    if (li) nodes = nodes.flatMap(n => isList(n) ? [...n.children] : [n]).map(n => {
      if (n.tagName === 'LI') return n;
      const x = document.createElement('li'); x.append(...n.childNodes); return x;
    });
    if (track) DocTrack.fresh(nodes);
    const joins = n => n.tagName === 'LI' || isText(n), bare = n => { if (n.lastChild?.nodeName === 'BR') n.lastChild.remove(); };
    const at = getSelection().getRangeAt(0), cut = document.createRange();
    cut.selectNodeContents(box); cut.setStart(at.startContainer, at.startOffset);
    const rest = box.cloneNode(false); rest.append(cut.extractContents()); rest.removeAttribute('data-done');
    bare(box); if (full(rest)) bare(rest);
    // Deleting turns the space left at the end into one that never breaks.
    const tail = over && document.createTreeWalker(box, NodeFilter.SHOW_TEXT); let t = null;
    while (tail && tail.nextNode()) t = tail.currentNode;
    if (t) t.nodeValue = t.nodeValue.replace(/\u00A0$/, ' ');
    let last = box;
    for (const [i, n] of nodes.entries()) {
      if (!i && joins(n) && full(box)) { bare(n); box.append(...n.childNodes); continue; }
      last.after(n); last = n;
      if (!i && !full(box)) box.remove();
    }
    if (full(rest) || rest.querySelector('ul,ol')) {
      if (last.tagName === 'P' || last.tagName === 'LI') {
        bare(last); const end = last.lastChild; last.append(...rest.childNodes);
        const r = document.createRange(); if (end) r.setStartAfter(end); else r.setStart(last, 0);
        const s = getSelection(); s.removeAllRanges(); s.addRange(r); this.keep();
      } else { last.after(rest); this.caretIn(rest); }
    } else if (joins(last) || /^(BLOCKQUOTE|PRE|UL|OL)$/.test(last.tagName)) this.caretIn(isList(last) ? last.lastElementChild : last, true);
    else {
      let next = last.nextElementSibling;
      if (!next || /^(HR|TABLE)$/.test(next.tagName) || next.classList.contains('toc')) { next = document.createElement('p'); next.innerHTML = '<br>'; last.after(next); }
      this.caretIn(next);
    }
    if (track && last !== box) {
      // The last one pasted now ends where the old paragraph ended.
      const tail = isList(last) ? last.lastElementChild : last, put = (n, from) => { for (const k of ['data-pi', 'data-pd']) n.removeAttribute(k); if (from) DocTrack.carry(from, n); };
      if (!rest.isConnected && tail.matches(DocTrack.LEAF)) put(tail, rest);
      // After a table there is no paragraph of the box's own to have been parted from.
      if (box.isConnected && (rest.isConnected || tail.matches(DocTrack.LEAF))) { put(box); box.setAttribute('data-pi', DocTrack.when()); }
    }
    (this.here(this.LEAF) || last).scrollIntoView({ block: 'nearest' });
  },

  /* ---------- tables ---------- */
  addTable(rows, cols) {
    const t = document.createElement('table');
    t.innerHTML = `<tbody>${Array.from({ length: rows }, (_, r) => `<tr>${(r || rows === 1 ? '<td><br></td>' : '<th><br></th>').repeat(cols)}</tr>`).join('')}</tbody>`;
    this.putBlocks([t]);
    this.caretIn(t.querySelector('th,td'));
  },

  /** The cells the selection touches, all from one table. */
  cells() {
    const here = this.here('td,th'), table = here?.closest('table');
    if (!here) return [];
    const out = new Set(this.selected().map(b => this.up(b, 'td,th')).filter(c => c && c.closest('table') === table));
    return out.size ? [...out] : [here];
  },

  /* Everything goes by the squares of the table (DocHtml.grid), never by a
     cell's place in its row: once cells are joined the two are different. */
  tableEdit(what, val) {
    const cell = this.here('td,th');
    if (!cell) return;
    const table = cell.closest('table'), g = DocHtml.grid(table), at = g.pos.get(cell);
    const fresh = like => { const c = document.createElement(like?.tagName === 'TH' ? 'th' : 'td'); c.innerHTML = '<br>'; if (like?.style.textAlign) c.style.textAlign = like.style.textAlign; return c; };
    const seat = (r, c, n) => DocHtml.seat(g, r, c, n), track = this.page.track;
    const span = (c, k, v) => { if (v > 1) c[k] = v; else c.removeAttribute(k); };
    let go = cell;

    if (what === 'row') {
      // Above a heading row would push the headings into the middle, so it goes below.
      const to = val === 'above' && cell.tagName !== 'TH' ? at.r : at.r + at.rs;
      const tr = document.createElement('tr'), done = new Set();
      for (let c = 0; c < g.cols; c++) {
        const above = g.at[to - 1]?.[c], below = g.at[to]?.[c];
        if (above && above === below) { if (!done.has(above)) { done.add(above); above.rowSpan++; } continue; }
        const n = fresh(null), like = g.at[at.r][c]; if (like?.style.textAlign) n.style.textAlign = like.style.textAlign;
        if (c === at.c) go = n;
        tr.append(n);
      }
      if (to < g.rows) g.trs[to].before(tr); else g.trs[g.rows - 1].after(tr);
      if (track) tr.setAttribute('data-pi', DocTrack.when());
      if (go === cell) go = tr.firstElementChild || cell;
    } else if (what === 'col') {
      if (g.cols >= 12) return toast('That is as many columns as a page can hold');
      const to = val === 'left' ? at.c : at.c + at.cs, w = DocHtml.widths(table, g.cols), sized = table.querySelector(':scope > colgroup'), done = new Set();
      for (let r = 0; r < g.rows; r++) {
        const a = g.at[r][to - 1], b = g.at[r][to];
        if (a && a === b) { if (!done.has(a)) { done.add(a); a.colSpan++; } continue; }
        const n = fresh(g.at[r][at.c]);
        seat(r, to, n);
        if (r === at.r) go = n;
      }
      if (sized) { w.splice(to, 0, 1 / g.cols); this.setWidths(table, w); }
    } else if (what === 'row-del') {
      if (g.rows <= at.rs) return this.tableEdit('table-del');
      const from = at.r, n = at.rs;
      if (track && this.crossRows(g.trs.slice(from, from + n))) return this.caretIn(cell, true);
      DocHtml.dropRows(g, from, n);
      const h = DocHtml.grid(table); go = h.at[Math.min(from, h.rows - 1)][at.c] || h.at[0][0];
    } else if (what === 'col-del') {
      if (g.cols <= at.cs) return this.tableEdit('table-del');
      const w = DocHtml.widths(table, g.cols), sized = table.querySelector(':scope > colgroup');
      for (const [c, p] of g.pos) {
        const inside = Math.min(p.c + p.cs, at.c + at.cs) - Math.max(p.c, at.c);
        if (inside <= 0) continue;
        if (inside >= p.cs) c.remove(); else span(c, 'colSpan', p.cs - inside);
      }
      if (sized) { w.splice(at.c, at.cs); this.setWidths(table, w); }
      this.closeRows(table);
      const h = DocHtml.grid(table); go = h.at[Math.min(at.r, h.rows - 1)]?.[Math.max(0, at.c - 1)] || h.at[0][0];
    } else if (what === 'head') {
      const first = [...g.trs[0].children], on = first.every(c => c.tagName === 'TH');
      for (const c of first) {
        const n = document.createElement(on ? 'td' : 'th');
        for (const a of ['colspan', 'rowspan', 'style']) if (c.hasAttribute(a)) n.setAttribute(a, c.getAttribute(a));
        n.append(...c.childNodes); c.replaceWith(n); if (c === cell) go = n;
      }
    } else if (what === 'join') {
      const picked = this.cells();
      let box = picked.length > 1 ? picked.map(c => g.pos.get(c)) : null;
      if (!box) {
        const next = val === 'below' ? g.at[at.r + at.rs]?.[at.c] : g.at[at.r][at.c + at.cs];
        if (!next) return toast(val === 'below' ? 'There is no cell below this one' : 'There is no cell to the right of this one');
        box = [at, g.pos.get(next)];
      }
      let r0 = Math.min(...box.map(p => p.r)), c0 = Math.min(...box.map(p => p.c)), r1 = Math.max(...box.map(p => p.r + p.rs)), c1 = Math.max(...box.map(p => p.c + p.cs));
      // Grown until it cuts through no cell, so what is left is still a table.
      for (let grew = true; grew;) {
        grew = false;
        for (const p of g.pos.values()) {
          if (p.r >= r1 || p.r + p.rs <= r0 || p.c >= c1 || p.c + p.cs <= c0) continue;
          const n = [Math.min(r0, p.r), Math.min(c0, p.c), Math.max(r1, p.r + p.rs), Math.max(c1, p.c + p.cs)];
          if (n.join() !== [r0, c0, r1, c1].join()) { [r0, c0, r1, c1] = n; grew = true; }
        }
      }
      const all = [...g.pos].filter(([, p]) => p.r >= r0 && p.r < r1 && p.c >= c0 && p.c < c1).map(x => x[0]);
      go = all[0];
      const full = c => c.textContent.trim() || c.querySelector('img');
      for (const c of all.slice(1)) {
        if (full(c)) { if (full(go)) go.append(document.createElement('br')); else go.textContent = ''; go.append(...c.childNodes); }
        c.remove();
      }
      go.removeAttribute('data-sum');
      span(go, 'colSpan', c1 - c0); span(go, 'rowSpan', r1 - r0);
      this.closeRows(table);
    } else if (what === 'split') {
      if (at.cs < 2 && at.rs < 2) return toast('This cell has not been joined to another');
      cell.removeAttribute('colspan'); cell.removeAttribute('rowspan');
      for (let r = at.r; r < at.r + at.rs; r++) for (let c = at.c + at.cs - 1; c >= at.c; c--) {
        if (r === at.r && c === at.c) continue;
        const n = fresh(cell);
        if (r === at.r) cell.after(n); else seat(r, at.c, n);
        if (r !== at.r) g.pos.set(n, { r, c, rs: 1, cs: 1 });
      }
    } else if (what === 'width') {
      if (!+val) table.querySelector(':scope > colgroup')?.remove();
      else {
        if (g.cols < 2) return;
        const w = DocHtml.widths(table, g.cols), old = w.slice(at.c, at.c + at.cs).reduce((a, b) => a + b, 0);
        const now = Math.max(.06 * at.cs, Math.min(1 - .06 * (g.cols - at.cs), old + val * .04));
        this.setWidths(table, w.map((x, i) => i >= at.c && i < at.c + at.cs ? x / old * now : x / (1 - old) * (1 - now)));
      }
    } else if (what === 'sum') {
      const kind = Object.hasOwn(DocSums.KINDS, val || '') ? val || '' : '', c = at.c, nums = kind === 'count' ? this.filled(g, c, g.rows) : this.column(g, c, g.rows).length;
      const place = DocFill.localeAt(table, this.el), word = DocSums.word(kind, place), all = [...table.querySelectorAll('td[data-sum]')].filter(x => g.pos.has(x));
      const name = row => { const l = row.firstElementChild; if (l && !l.hasAttribute('data-sum') && (!l.textContent.trim() || DocSums.isWord(l.textContent))) l.innerHTML = `<b>${word}</b>`; };
      if (cell.hasAttribute('data-sum')) {               // this one, worked out another way
        cell.setAttribute('data-sum', kind);
        const row = cell.parentElement; if ([...row.querySelectorAll(':scope > td[data-sum]')].every(x => DocSums.of(x) === kind)) name(row);
        this.caretIn(cell, true); return;
      }
      const same = all.find(x => g.pos.get(x).c === c && DocSums.of(x) === kind);
      if (same) { this.caretIn(same, true); return toast('This column already has one'); }
      if (!nums) return toast(kind === 'count' ? 'Put something in this column first' : 'Put some numbers in this column first');
      const bare = x => x && !x.textContent.trim() && !x.querySelector('img') && g.pos.get(x).cs === 1;
      const kin = all.find(x => DocSums.of(x) === kind), next = kin && g.at[g.pos.get(kin).r][c], last = g.at[g.rows - 1][c], mixed = all.some(x => g.pos.get(x).r === g.rows - 1 && DocSums.of(x) !== kind);
      /* A total typed by hand, or brought in from Word, becomes the live one.
         Adding a second under it would count it as one of the numbers. */
      const typed = !kind && last && last.tagName === 'TD' && g.rows > 2 && last !== g.at[g.rows - 1][0] && /\btotals?\b|(?<![\p{L}\p{M}])(कुल|योग|మొత్తం)(?![\p{L}\p{M}])/iu.test(g.at[g.rows - 1][0]?.textContent || '') && this.number(last.textContent);
      if (bare(next)) go = next;
      else if (typed || (bare(last) && !mixed && last.tagName === 'TD')) go = last;
      else {
        const tr = document.createElement('tr');
        for (let i = 0; i < g.cols; i++) { const n = fresh(null); const like = g.at[g.rows - 1][i]; if (like?.style.textAlign) n.style.textAlign = like.style.textAlign; tr.append(n); }
        g.trs[g.rows - 1].after(tr);
        if (track) tr.setAttribute('data-pi', DocTrack.when());
        go = tr.children[c];
      }
      const label = go.parentElement.firstElementChild;
      if (label !== go && !label.textContent.trim()) name(go.parentElement);
      go.setAttribute('data-sum', kind);
      // The caret stays where it was, so an average can go under a total with one more tap.
      const to = go; go = cell; requestAnimationFrame(() => to.scrollIntoView({ block: 'nearest' }));
      toast(kind ? 'Worked out. It changes when the numbers do' : 'Added up. It changes when the numbers do');
    } else if (what === 'table-del') {
      if (track && this.crossRows(g.trs)) return this.caretIn(cell, true);
      const p = document.createElement('p'); p.innerHTML = '<br>';
      table.replaceWith(p); go = p;
      toast('Table deleted. Undo brings it back');
    }
    this.caretIn(go, true);
  },

  /** Rows crossed out while changes are tracked. False when they were only just added. */
  crossRows(trs) {
    if (trs.every(t => DocTrack.ownBlock(t, 'data-pi'))) return false;
    for (const t of trs) if (!t.hasAttribute('data-pd')) t.setAttribute('data-pd', DocTrack.when());
    toast(`Crossed out. ${trs.length === 1 ? 'It goes' : 'They go'} when you accept the change`);
    return true;
  },

  /** A row whose every cell was joined into another has nothing left to show. */
  closeRows(table) {
    for (let g = DocHtml.grid(table), r = g.rows - 1; r >= 0; r--) {
      if (g.trs[r].children.length) continue;
      for (const c of new Set(g.at[r])) { const p = c && g.pos.get(c); if (p && p.rs > 1) { if (p.rs - 1 > 1) c.rowSpan = p.rs - 1; else c.removeAttribute('rowspan'); } }
      g.trs[r].remove(); g = DocHtml.grid(table);
    }
  },

  setWidths(table, w) {
    let g = table.querySelector(':scope > colgroup');
    if (!g) { g = document.createElement('colgroup'); table.prepend(g); }
    const sum = w.reduce((a, b) => a + b, 0);
    g.replaceChildren(...w.map(x => { const c = document.createElement('col'); c.style.width = `${Math.round(x / sum * 1000) / 10}%`; return c; }));
  },

  /* ---------- totals ---------- */
  /** The numbers above row `end` in a column. Headings and other totals are not numbers. */
  column(g, c, end) {
    const out = [], seen = new Set();
    for (let r = 0; r < end; r++) {
      const x = g.at[r][c];
      if (!x || seen.has(x) || x.tagName === 'TH' || x.hasAttribute('data-sum')) continue;
      seen.add(x);
      const n = x.closest('tr[data-pd]') ? null : this.number(DocHtml.headText(x)); if (n) out.push({ ...n, size: x.querySelector('[style*="font-size"]')?.style.fontSize || '' });
    }
    return out;
  },

  /** "₹1,20,000.50", "(500)", "Rs. 40/-", "2 kg". A date or "Item 4" is not one. */
  number(text) {
    const t = String(text).replace(/[\u00A0\u202F]/g, ' ').trim(), m = t.match(/\d[\d.,]*/g);
    if (!m || m.length !== 1) return null;
    const i = t.indexOf(m[0]), pre = t.slice(0, i), post = t.slice(i + m[0].length);
    if ((pre.match(/\p{L}/gu) || []).length > 3 || (post.match(/\p{L}/gu) || []).length > 5) return null;
    let d = m[0].replace(/[.,]+$/, '');
    // 1.234,50 and 12,5 use the comma for the fraction; 1,20,000 does not.
    const euro = /,\d{1,2}$/.test(d) && (d.match(/,/g) || []).length === 1;
    const comma = !euro && d.includes(',');
    const indian = /\d,\d\d,\d{3}/.test(d) || /₹|rs|inr/i.test(pre);
    d = euro ? d.replace(/\./g, '').replace(',', '.') : d.replace(/,/g, '');
    if (!/^\d+(\.\d+)?$/.test(d)) return null;
    const minus = /[-\u2212(]\s*\D*$/.test(pre) && !/\p{L}\s*-\s*$/u.test(pre);
    return { v: (minus ? -1 : 1) * d, dp: (d.split('.')[1] || '').length, pre: pre.replace(/[-\u2212(]/g, ''), comma, euro, indian };
  },

  syncTotals() {
    for (const cell of this.el.querySelectorAll('td[data-sum]')) {
      const g = DocHtml.grid(cell.closest('table')), at = g.pos.get(cell), list = this.column(g, at.c, at.r), kind = DocSums.of(cell), all = list.map(n => n.v), whole = list.reduce((a, n) => a + n.v, 0);
      const worth = kind === 'avg' ? whole / (list.length || 1) : kind === 'max' ? Math.max(...all) : kind === 'min' ? Math.min(...all) : whole, most = Math.max(0, ...list.map(n => n.dp));
      const dp = Math.min(6, kind === 'avg' && Math.abs(worth - Number(worth.toFixed(most))) > 1e-9 ? Math.max(2, most) : most), sum = list.length ? Number(worth.toFixed(dp)) : 0;
      const pre = list.find(n => n.pre.trim())?.pre || '', any = k => list.some(n => n[k]);
      // In the first column there is no cell beside it to say what it is.
      const says = kind && !at.c ? `${DocSums.word(kind, DocFill.localeAt(cell.closest('table'), this.el))}: ` : '';
      const text = says + (kind === 'count' ? String(this.filled(g, at.c, at.r)) : (sum < 0 ? '-' : '') + pre + Math.abs(sum).toLocaleString(any('indian') ? 'en-IN' : any('euro') ? 'de-DE' : 'en-US',
        { minimumFractionDigits: dp, maximumFractionDigits: dp, useGrouping: any('comma') || any('euro') || Boolean(pre) }));
      if (cell.textContent === text) continue;
      const inside = this.inside() && cell.contains(getSelection().focusNode);
      cell.textContent = text;
      // It is written in the size of the numbers it adds up.
      if (list[0]?.size) { const w = document.createElement('span'); w.style.fontSize = list[0].size; w.append(...cell.childNodes); cell.append(w); }
      if (inside) this.caretIn(cell, true);
    }
  },

  /* ---------- column edges ----------
     Handles sit on the table's top edge, outside the page's text, so they are
     never saved, copied or exported. */
  handles(table) {
    const host = $('#doc-cols');
    if (!host || this.dragging) return;
    if (!table) { host.textContent = ''; return; }
    const g = DocHtml.grid(table), w = DocHtml.widths(table, g.cols), box = table.getBoundingClientRect(), paper = $('#doc-paper').getBoundingClientRect();
    if (g.cols < 2 || !paper.width) { host.textContent = ''; return; }
    while (host.children.length > g.cols - 1) host.lastChild.remove();
    while (host.children.length < g.cols - 1) host.append(document.createElement('span'));
    let x = 0;
    [...host.children].forEach((h, i) => {
      x += w[i];
      h.dataset.i = i;
      h.style.left = `${(box.left - paper.left + x * box.width) / paper.width * 100}%`;
      h.style.top = `${(box.top - paper.top) / paper.height * 100}%`;
      h.style.height = `${box.height / paper.height * 100}%`;
    });
  },

  dragCol(e) {
    const h = e.target.closest('span'), table = this.here('td,th')?.closest('table');
    if (!h || !table) return;
    e.preventDefault(); e.stopPropagation();
    const i = +h.dataset.i, w = DocHtml.widths(table), full = table.getBoundingClientRect().width, from = e.clientX, pair = w[i] + w[i + 1];
    this.dragging = true; h.classList.add('on');
    try { h.setPointerCapture(e.pointerId); } catch { /* moves still arrive while over it */ }
    const move = m => {
      const a = Math.max(.06, Math.min(pair - .06, w[i] + (m.clientX - from) / full));
      const n = [...w]; n[i] = a; n[i + 1] = pair - a;
      this.setWidths(table, n);
      this.dragging = false; this.handles(table); this.dragging = true;
    };
    const end = () => { h.removeEventListener('pointermove', move); this.dragging = false; h.classList.remove('on'); this.commit(); };
    h.addEventListener('pointermove', move);
    h.addEventListener('pointerup', end, { once: true }); h.addEventListener('pointercancel', end, { once: true });
  },

  nextCell(cell, by) {
    const cells = [...cell.closest('table').querySelectorAll('td,th')], to = cells[cells.indexOf(cell) + by];
    if (to) return this.caretIn(to, true);
    if (by > 0) { this.tableEdit('row', 'below'); this.caretIn(this.here('tr').firstElementChild); this.commit(); }
  },

  /* ---------- pictures, links, signatures ---------- */
  pickPicture() {
    const f = document.createElement('input');
    f.type = 'file'; f.accept = 'image/*';
    f.addEventListener('change', () => { if (f.files[0]) this.addPicture(f.files[0]); });
    f.click();
  },

  /** Stored in the document, no larger than a printed page can show. */
  async addPicture(file, width = 100) {
    this.closePanel();
    try {
      const src = await DocHtml.picture(file);
      const p = document.createElement('p'), im = document.createElement('img');
      im.src = src;
      im.alt = ''; im.style.width = `${width}%`;
      p.append(im);
      this.putBlocks([p]);
      this.pic = im;
      this.commit();
    } catch (err) {
      console.warn('Could not add the picture', err);
      toast('That picture could not be opened');
    }
  },

  async signature() {
    const list = await Signatures.list();
    if (!list.length) return toast('Save a signature first, in Tools, under Sign');
    const id = list.length === 1 ? list[0].id
      : await Dialog.choose({ title: 'Which signature?', options: list.map(s => ({ value: s.id, label: s.name, icon: 'i-sign' })) });
    const blob = id && await Signatures.blob(id);
    if (blob) this.addPicture(blob, 30);
  },

  async link() {
    this.focus();
    const a = this.here('a'), range = getSelection().getRangeAt(0).cloneRange();
    let url = await Dialog.ask({ title: a ? 'Change link' : 'Add a link', placeholder: 'https://…', value: a?.getAttribute('href') || '', ok: a ? 'Change' : 'Add' });
    if (!url) return;
    if (/^[^\s@/:]+@[^\s@]+\.\w+$/.test(url)) url = `mailto:${url}`;
    else if (!/^(https?:|mailto:|tel:)/i.test(url)) url = `https://${url}`;
    this.focus(range);
    if (a) a.setAttribute('href', url);
    else if (range.collapsed) this.note(), document.execCommand('insertHTML', false, `<a href="${esc(url)}">${esc(url.replace(/^(https?:\/\/|mailto:)/, ''))}</a>`);
    else document.execCommand('createLink', false, url);
    this.closePanel(); this.commit();
  },

  /* ---------- find and replace ---------- */
  matches(q) {
    const out = [];
    if (!q) return out;
    const re = this.seek(q);
    for (const b of this.el.querySelectorAll(this.LEAF)) {
      if (b.querySelector('p,h1,h2,h3,blockquote,pre') || b.closest('.toc')) continue;
      const nodes = [];
      const walk = n => { for (const c of n.childNodes) { if (c.nodeType === 3) nodes.push(c); else if (!/^(UL|OL|TABLE)$/.test(c.tagName) && !c.matches('.fn,.shp,.eq,.xr,.td')) walk(c); } };
      walk(b);
      const text = nodes.map(n => n.nodeValue).join('');
      for (const m of text.matchAll(re)) {
        const i = m.index, len = m[0].length; if (!len) continue;
        const pos = (o, end) => { for (const n of nodes) { if (o < n.length || (end && o === n.length)) return [n, o]; o -= n.length; } return [nodes[nodes.length - 1], nodes[nodes.length - 1].length]; };
        const r = document.createRange(); r.setStart(...pos(i)); r.setEnd(...pos(i + len, true)); out.push(r);
      }
    }
    return out;
  },

  find(q, at = 0) {
    this.hits = this.matches(q); this.hit = Math.max(0, Math.min(at, this.hits.length - 1));
    const n = $('#df-count');
    if (n) n.textContent = !q ? '' : this.hits.length ? `${this.hit + 1} of ${this.hits.length}` : 'None';
    if (window.Highlight && CSS.highlights) {
      CSS.highlights.set('doc-find', new Highlight(...this.hits));
      CSS.highlights.set('doc-find-now', new Highlight(...this.hits.slice(this.hit, this.hit + 1)));
    }
    const r = this.hits[this.hit];
    if (r) { this.range = r.cloneRange(); r.startContainer.parentElement.scrollIntoView({ block: 'center' }); }
  },
  step(by) { if (this.hits?.length) this.find($('#df-find').value, (this.hit + by + this.hits.length) % this.hits.length); },

  replace(all) {
    const q = $('#df-find').value, w = $('#df-with').value;
    this.find(q, this.hit || 0);
    const list = all ? [...this.hits].reverse() : this.hits.slice(this.hit, this.hit + 1);
    if (!list.length) return toast(q ? `"${q}" is not in this document` : 'Type what to find first');
    for (const r of list) {
      /* The new words take the style of the ones they replace. */
      if (this.page.track && this.swap(r, w)) continue;
      const n = r.startContainer, o = r.startOffset;
      r.deleteContents(); n.insertData(o, w);
    }
    this.commit(); this.find(q, all ? 0 : this.hit);
    if (all) toast(`Replaced ${list.length} ${list.length === 1 ? 'time' : 'times'}`);
  },
  clearFind() { this.hits = []; CSS.highlights?.delete('doc-find'); CSS.highlights?.delete('doc-find-now'); },

  /* ================= counting, saving, closing ================= */
  words() { return (DocHtml.text(this.html(), false).match(/\S+/g) || []).length; },

  count() {
    clearTimeout(this.counting);
    const blank = this.isBlank();
    this.el.classList.toggle('is-blank', blank);
    const start = $('#doc-start'); if (start) start.hidden = !blank;
    this.showBlanks(); this.trackChip();
    this.counting = setTimeout(() => {
      const n = this.words(), c = $('#doc-count');
      if (c) this.showCount(c, n);
    }, 200);
  },
  /** What is still to be filled in, marked on the page and counted below it. */
  showBlanks() {
    this.blanks = DocFill.spots(this.el);
    if (window.Highlight && CSS.highlights) CSS.highlights.set('doc-blank', new Highlight(...this.blanks.map(b => b.range)));
    const n = DocFill.asks(this.el, this.blanks).length, o = $('#doc-blanks');
    if (o) { o.hidden = !n; o.textContent = `Fill in ${n}`; o.setAttribute('aria-label', `Fill in ${n} ${n === 1 ? 'blank' : 'blanks'}`); }
  },

  isBlank() { return this.el.children.length <= 1 && !this.el.textContent.trim() && !this.el.querySelector('img,table,hr,li,.shp,.eq,.tb') && (this.el.firstElementChild?.tagName || 'P') === 'P'; },

  serialize() { return DocHtml.clean(this.html()); },

  props() { return { ...(Editor.rec?.props || {}), words: this.words(), page: { ...this.page } }; },

  /** The Download button: a document leaves as a PDF or a Word file. */
  download() {
    if (this.isBlank()) return toast('Write something first');
    return DocSheets.save({ name: $('#editor-title').value.trim(), html: this.serialize(), page: { ...this.page } });
  },

  destroy() {
    this.readStop(); DocEdit.keepPlace(this, Editor.rec); $('#screen-editor').classList.remove('is-final');
    clearTimeout(this.typing); clearTimeout(this.paged); clearTimeout(this.counting); clearTimeout(this.paging); clearTimeout(this.risen); cancelAnimationFrame(this.frame);
    this.clearFind(); CSS.highlights?.delete('doc-blank'); CSS.highlights?.delete('doc-change');
    $('#screen-editor').classList.remove('is-quiet', 'is-reading'); if ($('#doc-read')) { $('#doc-read').remove(); statusIcons(State.data.prefs.theme === 'light'); }
    (this.off || []).forEach(f => f());
  }
});

/* =========================================================
   The sheets a document opens
   ========================================================= */
const DocSheets = {
  /** Preview, then save or share. The preview IS the file, not a likeness of it. */
  async save({ name, html, page }) {
    name = (name || 'Document').replace(/\.(pdf|docx|html?|txt)$/i, '');
    Sheet.open(`
      <h2 id="sheet-title">Preview and save</h2>
      <p class="sheet-sub" id="ds-info">Laying out the pages…</p>
      <div class="ds-pages" id="ds-pages" aria-label="Preview"></div>
      <div class="ds-formats" role="radiogroup" aria-label="File type">
        ${[['pdf', 'PDF', 'Same on any device'], ['docx', 'Word', 'Can be edited'], ['txt', 'Text', 'Words only'], ...Object.entries(DocOut.TYPES).map(([k, [l, d]]) => [k, l, d])].map(([v, l, d], i) =>
          `<button type="button" role="radio" aria-checked="${!i}" data-fmt="${v}" ${i > 2 ? 'hidden' : ''}><b>${l}</b><span>${d}</span></button>`).join('')}
        <button type="button" id="ds-kinds"><b>More kinds</b><span>E-book, web page…</span></button>
      </div>
      ${PdfLock.html('If you forget it, nobody can open this PDF, not even Fylunor. Your document in the app stays unlocked.')}
      <div class="ds-said" id="ds-said" hidden></div>
      <div class="ds-said" id="ds-edits" hidden></div>
      <p class="tiny" id="ds-blanks" hidden></p>
      <p class="tiny" id="ds-lost" hidden></p>
      <div class="ds-go">
        <button type="button" class="btn btn-primary" id="ds-save">${icon('i-import')}Save to device</button>
        <button type="button" class="btn btn-ghost" id="ds-share">${icon('i-share')}Share</button>
      </div>`);

    const holder = document.implementation.createHTMLDocument(''); holder.body.innerHTML = html;
    const gaps = DocFill.asks(holder.body), left = $('#ds-blanks');
    if (gaps.length) {
      left.hidden = false;
      left.innerHTML = `Still to fill in: ${esc(gaps.slice(0, 4).map(a => a.label).join(', '))}${gaps.length > 4 ? ` and ${gaps.length - 4} more` : ''}. ${Editor.active?.showBlanks ? '<button type="button" class="fl-link">Fill in now</button>' : ''}`;
      left.querySelector('button')?.addEventListener('click', () => DocFill.ask(Editor.active));
    }

    const lost = DocRefs.sync(holder.body);
    if (lost) { $('#ds-lost').hidden = false; $('#ds-lost').textContent = lost === 1 ? 'One place points at something you have deleted. It keeps its old words, marked in amber in the document.' : `${lost} places point at things you have deleted. They keep their old words, marked in amber in the document.`; }

    /* Comments are private until someone sends them, so it is always said
       whether the file about to leave has them in it. */
    const said = new Set([...html.matchAll(/ data-c="([^"]*)"/g)].map(m => m[1])).size, many = `${said} ${said === 1 ? 'comment' : 'comments'}`;
    let withSaid = true;
    const tell = () => {
      const o = $('#ds-said');
      if (!o || !said) return;
      o.hidden = false;
      o.innerHTML = fmt !== 'docx' ? `<p class="tiny">Your ${many} will not be in this file.</p>`
        : `<div class="dp-seg">${[[true, `With ${many}`], [false, 'Without']].map(([v, l]) => `<button type="button" class="${withSaid === v ? 'on' : ''}" aria-pressed="${withSaid === v}">${l}</button>`).join('')}</div>`;
      [...o.querySelectorAll('button')].forEach((b, i) => b.addEventListener('click', () => { withSaid = !i; tell(); }));
    };
    /* A deleted price that reaches a customer is a disaster, so what happens to
       the marks is always said too. */
    const edits = DocTrack.IN.test(html) ? DocTrack.groups(holder.body).length : 0;
    let withEdits = true;
    const tellEdits = () => {
      const o = $('#ds-edits');
      if (!o || !edits) return;
      const n = `${edits} ${edits === 1 ? 'change' : 'changes'}`;
      o.hidden = false;
      o.innerHTML = fmt !== 'docx' ? `<p class="tiny">${n} not decided yet. This file shows the document as if ${edits === 1 ? 'it were' : 'all were'} accepted.</p>`
        : `<div class="dp-seg">${[[true, `Show ${n}`], [false, 'Finished words only']].map(([v, l]) => `<button type="button" class="${withEdits === v ? 'on' : ''}" aria-pressed="${withEdits === v}">${l}</button>`).join('')}</div>`;
      [...o.querySelectorAll('button')].forEach((b, i) => b.addEventListener('click', () => { withEdits = !i; tellEdits(); }));
    };

    let fmt = 'pdf', pdf = null;
    const lock = PdfLock.wire(), secret = () => fmt === 'pdf' ? lock.typed() : '';
    const alive = () => Sheet.isOpen && $('#ds-pages');
    const make = async () => {
      if (fmt === 'pdf') {
        const pw = secret(), bytes = pdf ||= await DocPdf.build(html, page, name);
        return pw ? PdfSec.protect(bytes, pw) : new Blob([bytes], { type: 'application/pdf' });
      }
      if (fmt === 'docx') return new Blob([await Office.docx(html, { title: name, page, comments: withSaid, changes: withEdits })], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
      return fmt === 'txt' ? new Blob([DocHtml.text(html)], { type: 'text/plain' }) : DocOut.make(fmt, html, { name, page });
    };
    $('#ds-kinds').addEventListener('click', e => { e.currentTarget.remove(); for (const b of $$('.ds-formats [data-fmt]')) b.hidden = false; });
    for (const b of $$('[data-fmt]')) b.addEventListener('click', () => {
      fmt = b.dataset.fmt;
      for (const o of $$('[data-fmt]')) o.setAttribute('aria-checked', o === b);
      lock.show(fmt === 'pdf');
      tell(); tellEdits();
    });
    tell(); tellEdits();
    const run = (id, go) => $(id).addEventListener('click', async e => {
      if (secret() === null) return;
      const btn = e.currentTarget; btn.disabled = true;
      try { await go(await make(), `${name}.${fmt}`); }
      catch (err) { console.error(err); toast('That file could not be made'); }
      finally { btn.disabled = false; }
    });
    run('#ds-save', downloadBlob);
    run('#ds-share', (blob, file) => Share.send(blob, file));

    try {
      pdf = await DocPdf.build(html, page, name);
      if (!alive()) return;
      const view = await PdfView.open(pdf);
      try {
        const p = DocHtml.page(page);
        const info = `${view.numPages} ${view.numPages === 1 ? 'page' : 'pages'} · ${PAPER_SIZES[p.size].label}${p.orient === 'landscape' ? ' landscape' : ''}${/<hr class="turn"/.test(html) ? (p.orient === 'landscape' ? ', some upright' : ', some sideways') : ''} · ${humanSize(pdf.length)}`;
        for (let i = 1; i <= Math.min(view.numPages, 12) && alive(); i++) {
          const { canvas } = await PdfView.renderPage(view, i, { targetWidth: 620, own: true });
          canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', `Page ${i}`);
          $('#ds-pages')?.append(canvas);
          if (i === 1 && alive()) $('#ds-info').textContent = info;   // not before there is a page to see
        }
        if (view.numPages > 12) $('#ds-pages')?.insertAdjacentHTML('beforeend', `<p class="tiny">and ${view.numPages - 12} more</p>`);
      } finally { PdfView.close(view); }
    } catch (err) {
      console.error('Preview failed', err);
      if (alive()) $('#ds-info').textContent = 'The preview could not be drawn. Saving still works.';
    }
  },

  /** A border round every page, seen on small copies of this very page. */
  border(ed) {
    const p = DocHtml.page(ed.page), k = Math.max(p.w / 88, p.h / 118);
    let b = p.border, ink = b?.colour || '#0b6157';
    Sheet.open(`
      <h2 id="sheet-title">Page border</h2>
      <p class="sheet-sub">It goes round every page, and prints with it.</p>
      <div class="fr-grid" role="radiogroup" aria-label="Design" id="fr-grid"></div>
      <p class="dp-label">Colour</p>
      <div class="dp-row" id="fr-ink">${DocFrame.COLOURS.map(([v, l]) => `<button type="button" class="dp-dot" style="--c:${v}" data-ink="${v}" aria-label="${l}"></button>`).join('')}</div>
      <button type="button" class="btn btn-primary" style="margin-top:var(--s5)" id="fr-ok">Done</button>`);
    const draw = () => {
      $('#fr-grid').innerHTML = [['', 'None'], ...Object.entries(DocFrame.KINDS).map(([v, x]) => [v, x.label])].map(([v, l]) =>
        `<button type="button" role="radio" aria-checked="${(b?.kind || '') === v}" data-kind="${v}"><i style="width:${Math.round(p.w / k)}px;height:${Math.round(p.h / k)}px">${v ? DocFrame.svg({ kind: v, colour: ink }, p.w, p.h) : ''}</i><span>${l}</span></button>`).join('');
      for (const d of $$('#fr-ink [data-ink]')) { d.classList.toggle('on', d.dataset.ink === ink); d.setAttribute('aria-pressed', d.dataset.ink === ink); }
    };
    const put = () => { ed.setPage({ border: b }); draw(); };
    draw();
    $('#fr-grid').addEventListener('click', e => {
      const kind = e.target.closest('[data-kind]')?.dataset.kind;
      if (kind === undefined) return;
      b = kind ? { kind, colour: ink } : null; put(); $(`#fr-grid [data-kind="${kind}"]`).focus({ preventScroll: true });
    });
    $('#fr-ink').addEventListener('click', e => {
      const v = e.target.closest('[data-ink]')?.dataset.ink;
      if (!v) return;
      ink = v; if (b) { b = { ...b, colour: ink }; put(); } else draw();
    });
    $('#fr-ok').addEventListener('click', () => { Sheet.close(); ed.closePanel(); });
  },

  page(ed, at = '') {
    const p = DocHtml.page(ed.page), indic = DocHtml.mostlyIndic(ed.el.textContent.replace(/</g, ' ')), like = k => DocHtml.pageSays({ ...p, numbers: true, numAs: k, numFrom: 1 }, 0, 5, indic);
    // Starting from the margins the page has now.
    const cm = p.sides || Object.fromEntries(['t', 'r', 'b', 'l'].map(k => [k, Math.round((DocHtml.MARGINS[p.margin] || 72) / DocHtml.CM * 10) / 10]));
    const seg = (key, list) => `<div class="dp-seg" role="radiogroup">${list.map(([v, l]) =>
      `<button type="button" role="radio" aria-checked="${p[key] === v}" class="${p[key] === v ? 'on' : ''}" data-key="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
    const pair = (k, l) => `<div id="pg-${k}"${p[`${k}As`] === 'own' ? '' : ' hidden'}>${[['header', 'Top', 90], ['footer', 'Bottom', 70]].map(([f, w, n]) => `<label class="dp-label" for="pg-${k}-${f}">${w} of ${l}</label><input class="ds-input" id="pg-${k}-${f}" data-edge="${k}" data-f="${f}" maxlength="${n}" value="${esc(p[k]?.[f] || '')}">`).join('')}</div>`;
    Sheet.open(`
      <h2 id="sheet-title">Page setup</h2>
      <div class="ds-form">
        <p class="dp-label">Paper</p>${seg('size', Object.entries(PAPER_SIZES).map(([k, s]) => [k, s.label]))}
        <p class="dp-label">Direction</p>${seg('orient', [['portrait', 'Portrait'], ['landscape', 'Landscape']])}
        <p class="dp-label">Margins</p>${seg('margin', [['narrow', 'Narrow'], ['normal', 'Normal'], ['wide', 'Wide'], ['custom', 'Exact']])}
        <div class="pg-sides" id="pg-sides"${p.margin === 'custom' ? '' : ' hidden'}>${[['t', 'Top'], ['b', 'Bottom'], ['l', 'Left'], ['r', 'Right']].map(([k, l]) =>
          `<label><span>${l}, cm</span><input class="ds-input" type="text" inputmode="decimal" maxlength="4" data-side="${k}" value="${cm[k]}"></label>`).join('')}</div>
        <p class="dp-label">Font for the whole document</p><div class="pg-fonts">${FontPick.all(p.font, 'data-key="font" data-v', ed.fontTaste())}</div>
        <p class="dp-label" id="pg-edges">Header and footer</p>
        <label class="dp-label" for="pg-h">Top of every page</label><input class="ds-input" id="pg-h" maxlength="90" placeholder="Your name or company" value="${esc(p.header)}">
        ${p.letterhead ? '<p class="tiny">The first page has your letterhead instead.</p>' : ''}
        <label class="dp-label" for="pg-f">Bottom of every page</label><input class="ds-input" id="pg-f" maxlength="70" placeholder="A phone number or a note" value="${esc(p.footer)}">
        <div class="ds-logo" id="pg-logo"></div>
        <p class="dp-label">First page</p>${seg('firstAs', [['same', 'The same'], ['own', 'Its own words'], ['none', 'Nothing']])}
        ${pair('first', 'the first page')}
        <p class="dp-label">Left-hand pages</p>${seg('evenAs', [['same', 'The same'], ['own', 'Their own words']])}
        ${pair('even', 'left-hand pages')}
        <p class="dp-label" id="pg-numbers">Page numbers</p>${seg('numbers', [[true, 'On'], [false, 'Off']])}
        <div class="pg-num" id="pg-num"${p.numbers ? '' : ' hidden'}>
          <p class="dp-label">How they look</p>${seg('numAs', ['of', 'page', 'n', 'dash'].filter(k => !indic || k !== 'page').map(k => [k, like(k)]))}
          <p class="dp-label">Where</p>${seg('numAt', [['right', 'Bottom right'], ['center', 'Middle'], ['outer', 'Outer edge'], ['top', 'Top right']])}
          <p class="dp-label">On the first page</p>${seg('numFirst', [[true, 'Show'], [false, 'Leave out']])}
          <div class="pg-start"><label class="dp-label" for="pg-from">The first page is number</label><input class="ds-input" id="pg-from" inputmode="numeric" maxlength="4" value="${p.numFrom}"></div>
        </div>
        <p class="dp-label">Line numbers in the margin</p>${seg('lines', [[0, 'Off'], [1, 'Every line'], [5, 'Every fifth']])}
        <p class="tiny">Counted from 1 on each page, as courts and reviewers ask for. They show in the preview, the PDF and Word.</p>
        <p class="dp-label">Notes</p>${seg('notesAt', [['foot', 'Under each page'], ['end', 'At the end']])}
      </div>
      <button type="button" class="btn btn-primary" style="margin-top:var(--s5)" id="pg-ok">Done</button>`);
    const set = (k, v) => ed.setPage({ [k]: v });
    const sides = () => Object.fromEntries($$('#pg-sides [data-side]').map(n => [n.dataset.side, Math.max(.5, Math.min(12, parseFloat(n.value.replace(',', '.')) || 0))]));
    $('#pg-sides').addEventListener('input', () => ed.setPage({ sides: sides(), margin: 'custom' }));
    $('#pg-sides').addEventListener('change', e => { const s = sides(); e.target.value = s[e.target.dataset.side]; });
    for (const b of $$('.ds-form [data-key]')) b.addEventListener('click', () => {
      const v = { true: true, false: false }[b.dataset.v] ?? (b.dataset.key === 'lines' ? +b.dataset.v : b.dataset.v);
      if (v === 'custom') ed.setPage({ sides: sides(), margin: v }); else set(b.dataset.key, v);
      if (b.dataset.key === 'margin') $('#pg-sides').hidden = v !== 'custom';
      if (b.dataset.key === 'numbers') $('#pg-num').hidden = !v;
      if (/As$/.test(b.dataset.key)) $(`#pg-${b.dataset.key.slice(0, -2)}`)?.toggleAttribute('hidden', v !== 'own');
      for (const o of b.parentElement.children) { o.classList.toggle('on', o === b); o.setAttribute(o.getAttribute('role') ? 'aria-checked' : 'aria-pressed', o === b); }
    });
    for (const i of $$('.ds-form [data-edge]')) i.addEventListener('input', () => set(i.dataset.edge, { ...(DocHtml.page(ed.page)[i.dataset.edge] || {}), [i.dataset.f]: i.value.trim() }));
    const badge = () => { const s = ed.page.headLogo, h = $('#pg-logo'); if (h) h.innerHTML = `${s ? `<img src="${esc(s)}" alt="Your logo">` : ''}<button type="button" class="dp-chip" data-badge="add">${icon('i-image')}${s ? 'Change logo' : 'Logo at the top'}</button>${s ? '<button type="button" class="dp-chip" data-badge="off">Remove logo</button>' : ''}`; };
    badge();
    $('#pg-logo').addEventListener('click', async e => {
      const w = e.target.closest('[data-badge]')?.dataset.badge; if (!w) return;
      if (w === 'off') { set('headLogo', ''); return badge(); }
      const file = await pickFile('image/*'); if (!file) return;
      try { set('headLogo', await DocHtml.picture(file, 420)); badge(); } catch { toast('That picture could not be opened'); }
    });
    $('#pg-h').addEventListener('input', e => set('header', e.target.value.trim()));
    $('#pg-f').addEventListener('input', e => set('footer', e.target.value.trim()));
    $('#pg-from').addEventListener('input', e => { if (/^\d+$/.test(e.target.value.trim())) set('numFrom', +e.target.value); });
    $('#pg-from').addEventListener('change', e => { e.target.value = DocHtml.page(ed.page).numFrom; });
    $('#pg-ok').addEventListener('click', () => { Sheet.close(); ed.closePanel(); });
    if (at) requestAnimationFrame(() => $(`#${at}`)?.scrollIntoView({ block: 'start' }));
  },

  /**
   * Letterhead: who the document is from, across the top of page one.
   *
   * Filled in from the last one used, or from a saved brand, so a second
   * letter takes one tap.
   */
  async letterhead(ed) {
    ed.closePanel();
    const had = Boolean(ed.page.letterhead), brands = await Brand.list().catch(() => []);
    let l = ed.page.letterhead;
    if (!l) {
      const files = (await Storage.list().catch(() => [])).filter(f => !f.vault && f.props?.page?.letterhead);
      l = files.sort((a, b) => b.updatedAt - a.updatedAt)[0]?.props.page.letterhead;
    }
    l = { name: '', address: '', phone: '', email: '', website: '', taxId: '', logo: null, colour: '#0b6157', align: 'left', ...(l || {}) };

    const draw = () => {
      const f = (k, label, extra = '') => `<label class="dp-label" for="lh-${k}">${label}</label><input class="ds-input" id="lh-${k}" data-f="${k}" value="${esc(l[k] || '')}" ${extra}>`;
      Sheet.open(`
        <h2 id="sheet-title">Letterhead</h2>
        <p class="sheet-sub">Your name and address across the top of the first page.</p>
        <div class="ds-form">
          ${brands.length ? `<p class="dp-label">Fill in from a saved brand</p><div class="dp-row">${brands.map(b => `<button type="button" class="dp-chip" data-brand="${esc(b.id)}">${esc(b.name)}</button>`).join('')}</div>` : ''}
          ${f('name', 'Name or business', 'maxlength="90" autocomplete="organization"')}
          <label class="dp-label" for="lh-address">Address</label><textarea class="ds-input" id="lh-address" data-f="address" rows="2" maxlength="240">${esc(l.address || '')}</textarea>
          <div class="dp-two"><div>${f('phone', 'Phone', 'type="tel" maxlength="40"')}</div><div>${f('email', 'Email', 'type="email" maxlength="80"')}</div></div>
          <div class="dp-two"><div>${f('website', 'Website', 'maxlength="80" autocapitalize="off"')}</div><div>${f('taxId', 'Tax or registration number', 'maxlength="60"')}</div></div>
          <div class="ds-logo">${l.logo ? `<img src="${esc(l.logo)}" alt="Your logo">` : ''}
            <button type="button" class="dp-chip" id="lh-logo">${icon('i-image')}${l.logo ? 'Change logo' : 'Add a logo'}</button>
            ${l.logo ? '<button type="button" class="dp-chip" id="lh-nologo">Remove logo</button>' : ''}</div>
          <p class="dp-label">Place</p><div class="dp-seg">${[['left', 'Left'], ['center', 'Centre']].map(([v, t]) => `<button type="button" data-al="${v}" class="${l.align === v ? 'on' : ''}" aria-pressed="${l.align === v}">${t}</button>`).join('')}</div>
          <p class="dp-label">Colour</p><div class="dp-row">${DOC_COLOURS.slice(0, 9).map(([v, t]) => `<button type="button" class="dp-dot${l.colour === v ? ' on' : ''}" style="--c:${v}" data-ink="${v}" aria-label="${t}" aria-pressed="${l.colour === v}"></button>`).join('')}</div>
        </div>
        <button type="button" class="btn btn-primary" style="margin-top:var(--s5)" id="lh-ok">${had ? 'Save' : 'Put on the page'}</button>
        ${had ? '<button type="button" class="btn btn-ghost" style="margin-top:var(--s2)" id="lh-off">Remove letterhead</button>' : ''}`);

      const take = () => { for (const i of $$('.ds-form [data-f]')) l[i.dataset.f] = i.value.trim(); };
      const again = () => { const y = $('#sheet-title')?.closest('[id]')?.parentElement?.scrollTop; draw(); const h = $('#sheet-title')?.closest('[id]')?.parentElement; if (h && y) h.scrollTop = y; };
      for (const b of $$('[data-al]')) b.addEventListener('click', () => { take(); l.align = b.dataset.al; again(); });
      for (const b of $$('[data-ink]')) b.addEventListener('click', () => { take(); l.colour = b.dataset.ink; again(); });
      for (const b of $$('[data-brand]')) b.addEventListener('click', async () => {
        const x = brands.find(o => o.id === b.dataset.brand), s = Brand.stamp(x);
        l = { ...l, ...Object.fromEntries(['name', 'address', 'phone', 'email', 'website', 'taxId'].map(k => [k, s.business[k] || ''])), colour: DocHtml.hex(s.colour) || l.colour, logo: null };
        if (!l.name) l.name = x.name;
        if (s.logo) try { l.logo = await DocHtml.picture(s.logo, 420); } catch { toast('That brand’s logo could not be opened'); }
        draw();
      });
      $('#lh-logo').addEventListener('click', async () => {
        const file = await pickFile('image/*');
        if (!file) return;
        take();
        try { l.logo = await DocHtml.picture(file, 420); } catch { return toast('That picture could not be opened'); }
        draw();
      });
      $('#lh-nologo')?.addEventListener('click', () => { take(); l.logo = null; draw(); });
      const put = v => { ed.setPage({ letterhead: v }); Editor.queueSave(); Sheet.close(); };
      $('#lh-ok').addEventListener('click', () => {
        take();
        if (!l.name && !l.logo) return toast('Add a name or a logo first');
        put({ ...l });
      });
      $('#lh-off')?.addEventListener('click', () => { put(null); toast('Letterhead removed'); });
    };
    draw();
  },

  /** Pale words across every page, behind the text. */
  watermark(ed) {
    ed.closePanel();
    const now = ed.page.watermark || '', ready = ['DRAFT', 'CONFIDENTIAL', 'COPY', 'SAMPLE', 'ORIGINAL', 'PAID'];
    Sheet.open(`
      <h2 id="sheet-title">Watermark</h2>
      <p class="sheet-sub">Pale words across every page, behind your writing.</p>
      <div class="ds-form">
        <div class="dp-row" style="margin-top:var(--s4)">${[['', 'None'], ...ready.map(x => [x, x])].map(([v, t]) => `<button type="button" class="dp-chip${v === now ? ' on' : ''}" data-wm="${v}" aria-pressed="${v === now}">${t}</button>`).join('')}</div>
        <label class="dp-label" for="wm-own">Or your own words</label><input class="ds-input" id="wm-own" maxlength="40" placeholder="Your company name" value="${esc(ready.includes(now) ? '' : now)}">
      </div>
      <button type="button" class="btn btn-primary" style="margin-top:var(--s5)" id="wm-ok">Done</button>`);
    const set = v => {
      ed.setPage({ watermark: v });
      for (const b of $$('[data-wm]')) { b.classList.toggle('on', b.dataset.wm === v); b.setAttribute('aria-pressed', b.dataset.wm === v); }
    };
    for (const b of $$('[data-wm]')) b.addEventListener('click', () => { $('#wm-own').value = ''; set(b.dataset.wm); });
    $('#wm-own').addEventListener('input', e => set(e.target.value.trim()));
    $('#wm-ok').addEventListener('click', () => { Editor.queueSave(); Sheet.close(); });
  },

  /** A few lines of plain writing. Gives the words, or false for Remove. */
  words({ title, sub = '', quote = '', label, value = '', ok, remove = '', empty }) {
    return new Promise(done => {
      Sheet.open(`
        <h2 id="sheet-title">${esc(title)}</h2>
        ${sub ? `<p class="sheet-sub">${esc(sub)}</p>` : ''}
        ${quote ? `<p class="ds-quote">${esc(quote.length > 160 ? `${quote.slice(0, 160)}\u2026` : quote)}</p>` : ''}
        <label class="dp-label" for="dw-text">${esc(label)}</label>
        <textarea class="ds-input" id="dw-text" rows="4" maxlength="3000">${esc(value)}</textarea>
        <button type="button" class="btn btn-primary" style="margin-top:var(--s4)" id="dw-ok">${esc(ok)}</button>
        ${remove ? `<button type="button" class="btn btn-ghost" style="margin-top:var(--s2)" id="dw-off">${esc(remove)}</button>` : ''}`);
      const box = $('#dw-text');
      box.focus(); box.setSelectionRange(value.length, value.length);
      $('#dw-ok').addEventListener('click', () => { const v = box.value.trim(); if (!v) return toast(empty); Sheet.close(); done(v); });
      $('#dw-off')?.addEventListener('click', () => { Sheet.close(); done(false); });
    });
  },

  comments(ed) {
    ed.closePanel();
    const list = ed.comments();
    Sheet.open(`
      <h2 id="sheet-title">Comments</h2>
      <p class="sheet-sub">${list.length ? 'Tap one to go to it. Comments are never in the PDF.' : 'Notes to yourself, or to someone checking your work. Pick some words, then Insert, Comment.'}</p>
      <div class="ds-comments">${list.map((c, i) => `<button type="button" data-n="${i}"><q>${esc(ed.about(c).slice(0, 90))}</q><span>${esc(c.note)}</span>
        ${c.by || c.at ? `<small>${esc([c.by, c.at && !Number.isNaN(Date.parse(c.at)) ? relativeTime(Date.parse(c.at)) : ''].filter(Boolean).join(' \u00B7 '))}</small>` : ''}</button>`).join('')}</div>
      <button type="button" class="btn btn-ghost" style="margin-top:var(--s4)" data-act="close-sheet">Close</button>`);
    for (const b of $$('.ds-comments [data-n]')) b.addEventListener('click', () => {
      const m = list[+b.dataset.n].els[0];
      Sheet.close(); ed.caretIn(m, true); ed.show(m); m.scrollIntoView({ block: 'center' });
    });
  },

  /**
   * Crop and turn. The picture in the document is replaced; the one on the
   * phone is never touched, and Undo brings the old one back.
   */
  async crop(ed, im) {
    const orig = im.src, got = await Cropper.open({ src: orig });
    if (!got || !ed.el?.contains(im)) return;
    const { sel, turn, size } = got, whole = sel.w > .995 && sel.h > .995;
    if (whole && !turn) return;
    try {
      const wide = parseFloat(im.style.width) || 100;
      im.src = await DocHtml.cut(orig, whole ? { turn } : { turn, ...sel });
      // It keeps its scale: half the picture takes half the room.
      im.style.width = `${Math.max(10, Math.min(100, Math.round(wide * (turn % 2 ? size[1] : size[0]) * sel.w / size[0])))}%`;
      ed.commit();
    } catch (err) { console.error(err); toast('That picture could not be cropped'); }
  },

  outline(ed) { return DocSections.open(ed); },

  async stats(ed) {
    const text = DocHtml.text(ed.html(), false), words = (text.match(/\S+/g) || []).length;
    const paras = text.split(/\n+/).filter(l => l.trim()).length;
    const row = (k, v, id = '') => `<div class="ds-stat"><b ${id ? `id="${id}"` : ''}>${v}</b><span>${k}</span></div>`;
    Sheet.open(`
      <h2 id="sheet-title">Word count</h2>
      <div class="ds-stats">
        ${row('Words', words.toLocaleString())}${row('Characters', [...text.replace(/\n/g, '')].length.toLocaleString())}
        ${row('Paragraphs', paras.toLocaleString())}${row('Pages', '…', 'ds-count')}
        ${row('To read', words < 200 ? 'Under a minute' : `${Math.round(words / 200)} min`)}
      </div>
      ${ed.goalRow(words)}
      <button type="button" class="btn btn-ghost" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    ed.wireGoal(words);
    try { const n = await DocPdf.count(ed.serialize(), ed.page); const o = $('#ds-count'); if (o) o.textContent = n; }
    catch { const o = $('#ds-count'); if (o) o.textContent = '—'; }
  }
};
