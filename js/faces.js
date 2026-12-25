/* Fylunor — what a pop-up wears.
 *
 * There are about 260 pop-ups, written in many places, and each is a heading, a
 * line and a body. This dresses every one of them the same way as it appears:
 *
 *   - a header with a picture of what it is about, and a cross that closes it
 *   - in a list of files, each file's own picture instead of one icon for all
 *
 * The picture comes from what was tapped: a tool brings its own, a file brings
 * its kind, and the jobs in BY_ACT bring theirs. A pop-up that opens from inside
 * another keeps the first one's picture, so a job looks like one thing from
 * start to finish. Something deleted for good always wears the red sign.
 */
const Face = {
  now: null,        // 'tools/merge', or 'i-tag' for an icon
  once: null,       // for one pop-up only: { is, tone }

  BY_ACT: [
    [/^(projects$|pj-)/, 'intro/organise'], [/^(checklists$|ck-)/, 'kinds/form'],
    [/^wf-open$/, 'home/import'], [/^(workflows$|recipe|wf-)/, 'tools/board'],
    [/^(auto-filing$|fr-)/, 'home/storage'], [/^brand/, 'tools/template'],
    [/^(templates?$|template-|tpl-)/, 'tools/template'],
    [/^(backup|bk-|sync|restore|drive)/, 'home/backup'], [/^(vf-|ver-)/, 'home/backup'],
    [/^(storage|cl-|find-dupes|dupe)/, 'home/storage'], [/^(folder|move-to|sel-move)/, 'kinds/folder'],
    [/^exp-/, 'tools/export'], [/^(expiry|ar-)/, 'i-clock'], [/^vault/, 'tools/protect'], [/^pw-/, 'tools/protect'],
    [/^(activity|act-)/, 'tools/replace'], [/^(cmp|split)/, 'tools/compare'], [/^ocr-/, 'tools/ocr'],
    [/^(sg-|sig-)/, 'tools/sign'], [/^(pro-|upgrade|buy)/, 'i-sparkle'], [/^customise/, 'tools/nup'], [/^my-details/, 'tools/id'],
    [/^shortcuts/, 'i-quick'], [/^(convert)/, 'home/convert'], [/^rd-/, 'tools/redact'], [/^pt-/, 'tools/portal'],
    [/^(tag|file-tags|sel-tag)/, 'i-tag'], [/^sp-/, 'tools/read'], [/^voice/, 'i-mic'],
    [/^(trash|purged|sel-delete)/, 'i-trash'], [/^sel-/, 'i-select'], [/^setup-google/, 'i-user'], [/^perm/, 'i-shield']
  ],
  BY_JOB: {          // from a file's menu
    share: 'i-share', rename: 'i-write', move: 'kinds/folder', privacy: 'tools/privacy', history: 'i-clock', expiry: 'i-clock',
    activity: 'tools/replace', compare: 'tools/compare', project: 'intro/organise', vault: 'tools/protect', ocr: 'tools/ocr',
    redact: 'tools/redact', signing: 'tools/sign', read: 'tools/read', print: 'tools/print', brand: 'tools/template', merge: 'tools/letters', tags: 'i-tag', health: 'i-check'
  },
  KINDS: { 'i-doc': 1, 'i-pdf': 1, 'i-sheet': 1, 'i-image': 1, 'i-scan': 1, 'i-deck': 1, 'i-form': 1, 'i-type': 1, 'i-invoice': 1, 'i-receipt': 1, 'i-resume': 1, 'i-files': 1 },

  ofTool(id) {
    const t = TOOL_ART[id]?.at(-1) || ROW_ART[id];
    return t || TOOL_CATEGORIES.flatMap(c => c.tools).find(t => t.id === id)?.icon || null;
  },
  ofFile(f) { return !f ? null : KIND_ART[f.kind] || 'i-doc'; },

  STEPS: {
    'to-pdf': 'home/convert', 'extract-text': 'tools/ocr', compress: 'tools/compress', 'compress-to': 'tools/compress', rename: 'i-write',
    'shrink-image': 'tools/crop', grayscale: 'tools/grey', watermark: 'tools/water', tag: 'i-tag', move: 'kinds/folder', favourite: 'i-star'
  },

  /** Something was tapped. Decides what the next pop-up is about. */
  meet(target) {
    const inside = target.closest('#sheet'), el = target.closest('[data-act], [data-legal]');
    const { act = '', id = '', legal } = el?.dataset || {};
    if (legal) { this.now = legal === 'terms' ? 'i-doc' : 'i-shield'; return; }
    if (act === 'tool') { this.now = this.ofTool(id); return; }
    if (act === 'primary') { this.now = { import: 'home/import', convert: 'home/convert', scan: 'home/scan' }[id] || 'home/create'; return; }
    if (act === 'create-item') { this.now = CREATE_OPTIONS.find(o => o.id === id)?.art || null; return; }
    if (act === 'file-menu') { this.now = this.ofFile(State.files.find(f => f.id === id)); return; }
    if (act === 'file-do') { this.now = this.BY_JOB[el.dataset.do] || this.ofFile(State.files.find(f => f.id === id)); return; }
    if (el?.dataset.tk === 'with' || target.closest('[data-tk="with"]')) { this.now = this.ofTool(target.closest('[data-tk]').dataset.k); return; }
    const known = act && this.BY_ACT.find(([re]) => re.test(act));
    if (known) this.now = known[1];
    else if (!inside) this.now = null;
  },

  html(is, tone = '') {
    if (!is) return '';
    return is.startsWith('i-')
      ? `<span class="sh-art is-icon"${tone ? ` data-tone="${tone}"` : ''}>${icon(is)}</span>`
      : `<span class="sh-art${is.startsWith('intro/') ? ' is-scene' : ''}"><img src="assets/${is}.webp" alt="" draggable="false"></span>`;
  },

  /* ---------- dressing what has just been drawn ---------- */

  watch() {
    document.addEventListener('click', e => this.meet(e.target), true);
    new MutationObserver(() => this.dress()).observe($('#sheet-content'), { childList: true, subtree: true });
  },

  dress() {
    const box = $('#sheet-content'), h = box.querySelector('#sheet-title');
    if (h && !h.closest('.sh-head')) this.head(h);
    this.files(box);
  },

  head(h) {
    const wear = this.once || (this.now && { is: this.now });
    const sub = h.nextElementSibling?.matches('.sheet-sub') ? h.nextElementSibling : null;
    const head = document.createElement('div');
    head.className = 'sh-head';
    head.innerHTML = `${wear ? this.html(wear.is, wear.tone) : ''}<div class="sh-words"></div><button type="button" class="sh-x" aria-label="Close">${icon('i-close')}</button>`;
    h.before(head);
    head.querySelector('.sh-words').append(h);
    /* A line that says a lot reads better across the whole width than in a
       narrow column beside a picture. */
    if (sub && sub.textContent.trim().length <= 84) h.after(sub);
    /* The header stays in view, so the cross is always there and a second Close
       at the bottom only makes the sheet longer. */
    for (const b of $$('#sheet-content .btn-quiet[data-act="close-sheet"]')) if (b.textContent.trim() === 'Close') b.style.display = 'none';
    head.querySelector('.sh-x').addEventListener('click', () => { const no = $('#dlg-cancel'); if (no) no.click(); else Sheet.close(); });
  },

  files(box) {
    const rows = box.querySelectorAll('.rec:not([data-dressed]), .dupe-file:not([data-dressed])');
    if (!rows.length) return;
    const by = new Map(State.files.map(f => [f.id, f]));
    for (const r of rows) {
      r.dataset.dressed = '';
      const g = r.querySelector('.glyph'), name = g?.querySelector('use')?.getAttribute('href')?.slice(1);
      if (!g || !this.KINDS[name]) continue;
      const f = by.get([...Object.values(r.dataset), ...[...r.querySelectorAll('[data-id]')].map(x => x.dataset.id)].find(v => by.has(v)));
      if (f) { g.classList.add('is-file'); g.innerHTML = kindArt(f.kind); }
    }
  }
};
