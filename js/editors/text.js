/* Fylunor — plain-text files, opened and saved as they are.
 *
 * Subtitles, settings, code, data, contacts, logs: files that are only letters.
 * Nothing is turned into anything. The same alphabet, line endings and marks at
 * the start go back that the file came with, so the program it belongs to still
 * reads it. A .txt or .md brought in to write with goes to the document editor.
 */

const TextFile = {
  /** Bytes into letters, and how they were written. */
  read(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), to = (enc, from) => new TextDecoder(enc).decode(b.subarray(from));
    let enc = 'utf-8', mark = false, text;
    if (b[0] === 0xEF && b[1] === 0xBB && b[2] === 0xBF) { mark = true; text = to('utf-8', 3); }
    else if (b[0] === 0xFF && b[1] === 0xFE) { enc = 'utf-16le'; mark = true; text = to('utf-16le', 2); }
    else if (b[0] === 0xFE && b[1] === 0xFF) { enc = 'utf-16be'; mark = true; text = to('utf-16be', 2); }
    else try { text = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { enc = 'windows-1252'; text = to('windows-1252', 0); }
    const crlf = (text.match(/\r\n/g) || []).length, lone = (text.match(/[^\r]\n/g) || []).length;
    return { text: text.replace(/\r\n?/g, '\n'), enc, mark, eol: crlf > lone ? '\r\n' : /\r(?!\n)/.test(text) && !lone ? '\r' : '\n' };
  },
  write(text, { enc = 'utf-8', mark = false, eol = '\n' } = {}) {
    const s = eol === '\n' ? text : text.replace(/\n/g, eol);
    if (/^utf-16/.test(enc)) { const o = new DataView(new ArrayBuffer(s.length * 2 + 2)), le = enc === 'utf-16le'; o.setUint16(0, 0xFEFF, le); for (let i = 0; i < s.length; i++) o.setUint16(i * 2 + 2, s.charCodeAt(i), le); return new Uint8Array(o.buffer); }
    if (enc === 'windows-1252') {
      const back = this.back ||= new Map(Array.from({ length: 256 }, (_, i) => [new TextDecoder('windows-1252').decode(new Uint8Array([i])), i])), out = new Uint8Array(s.length); let ok = true;
      for (let i = 0; i < s.length; i++) { const n = back.get(s[i]); if (n === undefined) { ok = false; break; } out[i] = n; }
      if (ok) return out;                      // a letter that alphabet does not have: the file becomes utf-8
    }
    const u = new TextEncoder().encode(s); if (!mark) return u;
    const o = new Uint8Array(u.length + 3); o.set([0xEF, 0xBB, 0xBF]); o.set(u, 3); return o;
  },
  /** Is this really letters? Looks at the start of the file only. */
  async is(blob) {
    const b = new Uint8Array(await blob.slice(0, 4096).arrayBuffer()); if (!b.length) return true;
    if ((b[0] === 0xFF && b[1] === 0xFE) || (b[0] === 0xFE && b[1] === 0xFF)) return true;
    let odd = 0; for (const c of b) { if (!c) return false; if (c < 32 && ![9, 10, 12, 13, 27].includes(c)) odd++; }
    return odd / b.length < .01;
  },

  /** On paper: the lines as they are, in the font it is written in. */
  pdf(text, name, font = State.data.prefs.text?.font || 'mono') {
    const f = DocHtml.FONTS[font] ? font : 'mono', lines = text.replace(/\f/g, '\n').split('\n').map(l => `<p>${esc(l).replace(/\t/g, '    ').replace(/^ +| {2,}/g, m => '\u00a0'.repeat(m.length)) || '<br>'}</p>`).join('');
    return DocPdf.build(lines, { font: f, type: { p: { size: 10.5, before: 0, after: 0, lh: 1.4 } } }, name);
  },

  /* ---------- tidying ---------- */
  json(text, small) { const d = JSON.parse(text); return small ? JSON.stringify(d) : `${JSON.stringify(d, null, 2)}\n`; },
  xml(text) {
    const d = new DOMParser().parseFromString(text, 'application/xml'), bad = d.querySelector('parsererror'); if (bad) throw new Error(bad.textContent.trim().split('\n')[0]);
    let deep = 0;
    // Only the space between marks is changed, never words.
    return text.replace(/>\s+</g, '><').replace(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<[^>]+>[^<]*/g, m => {
      const shut = /^<\//.test(m), alone = /^<[?!]/.test(m) || /\/>[^<]*$/.test(m); if (shut) deep = Math.max(0, deep - 1);
      const line = `\n${'  '.repeat(deep)}${m}`; if (!shut && !alone) deep++;
      return line;
    }).replace(/(<([\w:.-]+)(?:\s[^>]*)?>[^<]*)\n\s*(<\/\2>)/g, '$1$3').trim() + '\n';
  }
};

/* What can be done to lines and letters, with no screen in it. Every one takes
 * the words and gives words back, so Undo is one step whatever was done. */
const TextWork = {
  LINES: {
    sort: l => [...l].sort((x, y) => x.localeCompare(y, undefined, { numeric: true, sensitivity: 'base' })),
    sortdown: l => [...l].sort((x, y) => y.localeCompare(x, undefined, { numeric: true, sensitivity: 'base' })),
    bylength: l => [...l].sort((x, y) => [...x].length - [...y].length),
    turn: l => [...l].reverse(),
    twice: l => [...new Set(l)],
    empty: l => l.filter(x => x.trim()),
    trim: l => l.map(x => x.replace(/[ \t]+$/, '')),
    spaces: l => l.map(x => x.replace(/^([ \t]*)(.*)$/, (m, a, b) => a + b.replace(/[ \t]{2,}/g, ' '))),
    join: l => [l.map(x => x.trim()).filter(Boolean).join(' ')],
    number: l => { let n = 0; return l.map(x => x.trim() ? x.replace(/^(\s*)(?:\d+[.)]\s+)?/, (m, a) => `${a}${++n}. `) : x); },
    dot: l => l.map(x => x.trim() ? x.replace(/^(\s*)(?:[•*☐☑-]\s+)?/, '$1• ') : x),
    box: l => l.map(x => x.trim() ? x.replace(/^(\s*)(?:[•*☐☑-]\s+)?/, '$1☐ ') : x),
    tick: l => l.map(x => /^\s*☐/.test(x) ? x.replace('☐', '☑') : /^\s*☑/.test(x) ? x.replace('☑', '☐') : x),
    plain: l => l.map(x => x.replace(/^(\s*)(?:[•*☐☑-]|\d+[.)])\s+/, '$1')),
    in: l => l.map(x => x ? `  ${x}` : x),
    out: l => l.map(x => x.replace(/^(\t| {1,2})/, ''))
  },
  CASE: {
    upper: s => s.toUpperCase(), lower: s => s.toLowerCase(),
    title: s => s.toLowerCase().replace(/(^|[^\p{L}\p{M}\p{N}'’])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()),
    sentence: s => s.toLowerCase().replace(/(^|[.!?]\s+|\n\s*)([^\p{L}\n]*)(\p{L})/gu, (m, a, b, c) => a + b + c.toUpperCase()).replace(/\bi\b/g, 'I'),
    curly: s => s.replace(/(^|[\s([{])"/g, '$1“').replace(/"/g, '”').replace(/(^|[\s([{])'/g, '$1‘').replace(/'/g, '’'),
    straight: s => s.replace(/[“”„]/g, '"').replace(/[‘’‚]/g, "'"),
    tabs: s => s.replace(/\t/g, '    ')
  },
  PULL: {
    email: ['Email addresses', /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g],
    link: ['Links', /\bhttps?:\/\/[^\s<>"')\]]+|\bwww\.[^\s<>"')\]]+/gi],
    phone: ['Phone numbers', /(?<![\d.])\+?\d[\d ()-]{7,16}\d(?![\d.])/g],
    number: ['Numbers', /(?<![\w.])-?\d[\d,]*(?:\.\d+)?(?![\w])/g],
    date: ['Dates', /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? \d{4}\b/gi]
  },
  pull(text, k) { return [...new Set((text.match(this.PULL[k][1]) || []).map(x => x.trim().replace(/[.,;:]+$/, '')))].filter(x => k !== 'phone' || x.replace(/\D/g, '').length >= 8); },
  count(v) {
    const words = v.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’-]*/gu) || [], seen = new Map(); for (const w of words) { const k = w.toLowerCase(); if ([...k].length > 3) seen.set(k, (seen.get(k) || 0) + 1); }
    return { words: words.length, letters: [...v].length, bare: [...v.replace(/\s/g, '')].length, lines: v.split('\n').length, sentences: (v.match(/[^.!?।\n]*\p{L}[^.!?।\n]*(?:[.!?।]+|\n|$)/gu) || []).length, paras: v.split(/\n\s*\n/).filter(x => x.trim()).length, minutes: Math.max(1, Math.round(words.length / 200)), most: [...seen].filter(x => x[1] > 1).sort((a, b) => b[1] - a[1]).slice(0, 10) };
  },
  /** What to look for, from what was typed. Throws on a pattern that is not one. */
  pattern(q, { exact, whole, pattern }) {
    const s = pattern ? q : q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(whole ? `(?<![\\p{L}\\p{M}\\p{N}_])(?:${s})(?![\\p{L}\\p{M}\\p{N}_])` : s, `gmu${exact ? '' : 'i'}`);
  },
  STARTS: {
    'To-do list': 'To do, {date}\n\n☐ \n☐ \n☐ \n', 'Shopping list': 'Shopping\n\n☐ Rice\n☐ Milk\n☐ Vegetables\n☐ \n', 'Meeting notes': 'Meeting: \nDate: {date}, {time}\nPeople: \n\nTalked about\n• \n\nDecided\n• \n\nTo do, by whom, by when\n☐ \n',
    'Diary page': '{date}\n\nWhat happened\n\n\nWhat I am glad about\n\n\nTomorrow\n\n', 'Phone call notes': 'Call with: \nDate: {date}, {time}\nNumber: \n\nThey said\n• \n\nI promised\n☐ \n', 'Class notes': 'Subject: \nTopic: \nDate: {date}\n\nMain points\n1. \n\nWords to learn\n• \n\nQuestions\n• \n',
    Recipe: 'Name: \nFor how many: \nTime: \n\nYou need\n• \n\nHow to make it\n1. \n', 'Travel list': 'Trip to: \nFrom: {date}\n\n☐ Tickets\n☐ ID card\n☐ Medicines\n☐ Charger\n☐ Clothes\n☐ \n', 'Read me, for a project': '# Name\n\nWhat it does, in one line.\n\n## Setting up\n\n1. \n\n## Using it\n\n\n## Changes\n\n- {iso} First version\n',
    'Table for a spreadsheet': 'Date,Item,Amount\n{iso},,\n', 'Web page': '<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width">\n  <title>Title</title>\n</head>\n<body>\n  <h1>Title</h1>\n  <p>Words.</p>\n</body>\n</html>\n', 'Settings file': '{\n  "name": "",\n  "version": 1\n}\n'
  },
  now(s) { const d = new Date(), p = n => String(n).padStart(2, '0'); return s.replace(/\{date\}/g, d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })).replace(/\{time\}/g, d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })).replace(/\{iso\}/g, `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`); }
};

EDITORS.text = () => ({
  title: 'Text', ext: 'txt', mime: 'text/plain', wrap: true,
  CODE: ['mono', 'jetbrains', 'firacode', 'sourcecode', 'robotomono', 'plexmono', 'inconsolata', 'spacemono', 'anonymous', 'typewriter'],
  EASY: ['atkinson', 'sans', 'opensans', 'roboto', 'calibri', 'lato', 'nunito', 'poppins', 'serif', 'georgia', 'cambria', 'lora', 'merriweather', 'garamond', 'comic', 'hand', 'caveat'],
  PAPER: { '': ['App', '', ''], white: ['White', '#FFFFFF', '#1B2224'], cream: ['Cream', '#FBF4E4', '#3B3226'], mint: ['Mint', '#E6F4EE', '#12332B'], grey: ['Grey', '#E4E7E9', '#23292C'], night: ['Night', '#101314', '#D8DEDF'], ink: ['Ink', '#0E1B33', '#DCE6F7'], board: ['Board', '#17301F', '#E4F0E4'] },
  get like() { return { font: 'mono', size: 14, lh: 1.55, paper: '', nums: true, ...State.data.prefs.text }; },
  set like(x) { State.data.prefs.text = { ...this.like, ...x }; State.save(); this.dress(); },

  toolbar() {
    const t = (a, ic, l, v = '') => `<button class="etool pe-tool" type="button" data-tx="${a}"${v ? ` data-val="${v}" aria-expanded="false"` : ''}>${icon(ic)}<span>${l}</span></button>`;
    return `<div class="doc-panel" id="tx-panel" hidden></div><div class="doc-bar pe-bar tx-bar" role="toolbar" aria-label="Text tools">
      ${t('undo', 'i-undo', 'Undo')}${t('redo', 'i-redo', 'Redo')}${t('panel', 'i-type', 'Font', 'look')}${t('panel', 'i-list', 'Lines', 'lines')}${t('panel', 'i-write', 'Letters', 'letters')}${t('panel', 'i-plus', 'Insert', 'insert')}${t('panel', 'i-search', 'Find', 'find')}${t('panel', 'i-more', 'More', 'more')}</div>`;
  },

  async mount(host, rec, content) {
    const got = content === null || content === undefined ? { text: '', enc: 'utf-8', mark: false, eol: '\n' } : TextFile.read(typeof content === 'string' ? new TextEncoder().encode(content) : new Uint8Array(await new Blob([content]).arrayBuffer()));
    this.how = got; this.ext = Formats.ext(rec.name); this.code = /^(csv|tsv|log|js|ts|css|py|java|c|cpp|h|cs|go|rs|sql|kt|php|rb|sh|bat|ps1)$/.test(this.ext); this.wrap = !this.code; this.opt = {};
    host.innerHTML = `<div class="tx-room"><pre class="tx-nums" id="tx-nums" aria-hidden="true"></pre><textarea class="tx-area" id="tx-area" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" placeholder="Write or paste here" aria-label="${esc(rec.name)}"></textarea></div><div class="doc-status pe-status"><button type="button" data-tx="count" id="tx-at" aria-label="Counts"></button></div>`;
    const a = this.area = $('#tx-area'); a.value = got.text; a.setSelectionRange(0, 0);
    a.addEventListener('input', () => { this.numbers(); this.where(); Editor.markDirty(); });
    a.addEventListener('scroll', () => { $('#tx-nums').scrollTop = a.scrollTop; });
    // A panel takes the keyboard's place; a tap on the words brings it back.
    a.addEventListener('click', () => { if (!this.now || this.now === 'find' || a.selectionStart !== a.selectionEnd || !matchMedia('(pointer: coarse)').matches) return; const at = a.selectionStart, top = a.scrollTop; this.open(''); a.blur(); a.focus({ preventScroll: true }); a.setSelectionRange(at, at); a.scrollTop = top; });
    // A list goes on by itself; Enter on an empty point ends it. Not in code, where nothing may be added.
    a.addEventListener('beforeinput', e => {
      if (this.code || e.inputType !== 'insertLineBreak' || a.selectionStart !== a.selectionEnd) return; const at = a.selectionStart, from = a.value.lastIndexOf('\n', at - 1) + 1, m = /^(\s*)(•|-|\*|☐|☑|(\d+)([.)]))(\s+)(.*)$/.exec(a.value.slice(from, at)); if (!m) return;
      e.preventDefault(); if (!m[6].trim()) { a.setSelectionRange(from, at); return document.execCommand('delete'); } this.put(`\n${m[1]}${m[3] ? `${+m[3] + 1}${m[4]}` : m[2] === '☑' ? '☐' : m[2]}${m[5]}`);
    });
    a.addEventListener('keydown', e => {
      const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (e.key === 'Tab' && !c) { e.preventDefault(); if (e.shiftKey) this.act('do', 'out'); else if (a.value.slice(a.selectionStart, a.selectionEnd).includes('\n')) this.act('do', 'in'); else this.put('  '); }
      if (e.altKey && /^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); this.act('move', e.key === 'ArrowUp' ? '-1' : '1'); }
      if (c && k === 's') { e.preventDefault(); Editor.save({ quiet: false }); } if (c && k === 'f') { e.preventDefault(); this.open('find', true); } if (c && k === 'd') { e.preventDefault(); this.act('twin'); } if (c && k === 'g') { e.preventDefault(); this.act('line'); } if (c && k === 'p') { e.preventDefault(); this.act('print'); }
    });
    this.onSel = () => { if (document.activeElement === a) this.where(); }; document.addEventListener('selectionchange', this.onSel);
    this.onTool = e => { const b = e.target.closest('[data-tx]'); if (b && !b.disabled) this.act(b.dataset.tx, b.dataset.val); }; $('#screen-editor').addEventListener('click', this.onTool);
    this.keepKeys = e => { if (e.target.closest('[data-tx]')) e.preventDefault(); }; $('#editor-tools').addEventListener('mousedown', this.keepKeys);
    this.dress(); this.where();
  },

  /* ---------- how it looks ---------- */
  dress() {
    const r = $('.tx-room'), l = this.like, p = this.PAPER[l.paper] || this.PAPER[''], f = DocHtml.FONTS[l.font] || DocHtml.FONTS.mono; if (!r) return;
    for (const [k, v] of Object.entries({ '--tx': `${l.size}px`, '--lh': l.lh, '--tb': p[1], '--tc': p[2], '--tf': l.font === 'mono' ? '' : f.css })) v ? r.style.setProperty(k, v) : r.style.removeProperty(k);
    r.classList.toggle('is-long', !this.wrap); r.classList.toggle('is-paper', Boolean(p[1])); this.numbers(true);
  },
  /** Line numbers, only while each line is one row of the screen. */
  numbers(force) { const n = this.area.value.split('\n').length; if (!force && n === this.count) return; this.count = n; $('#tx-nums').textContent = this.wrap || !this.like.nums || n > 60000 ? '' : Array.from({ length: n }, (_, i) => i + 1).join('\n'); },
  where() {
    const a = this.area, l = a.value.slice(0, a.selectionStart).split('\n').length, sel = a.selectionEnd - a.selectionStart, big = a.value.length > 400000; clearTimeout(this.t);
    this.t = setTimeout(() => { const at = $('#tx-at'); if (!at) return; const n = big && !sel ? 0 : (sel ? a.value.slice(a.selectionStart, a.selectionEnd) : a.value).match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’-]*/gu)?.length || 0; at.textContent = `Line ${l} of ${this.count}${big && !sel ? '' : ` · ${n.toLocaleString()} ${n === 1 ? 'word' : 'words'}${sel ? ' picked' : ''}`}`; }, 90);
  },
  /** Show and pick the letters from a to b. */
  show(a, b = a) {
    const el = this.area, line = el.value.slice(0, a).split('\n').length; el.focus(); el.setSelectionRange(a, b);
    el.scrollTop = Math.max(0, (line - 4) * this.like.size * this.like.lh); if (this.wrap) { el.blur(); el.focus(); } this.where();
  },

  /* ---------- changing words, always so that Undo works ---------- */
  put(t) { this.area.focus(); document.execCommand('insertText', false, t); },
  over(from, to, text, keep = true) {
    const el = this.area, top = el.scrollTop; if (el.value.slice(from, to) === text) return false; el.focus(); el.setSelectionRange(from, to);
    if (!(text ? document.execCommand('insertText', false, text) : document.execCommand('delete'))) { el.setRangeText(text, from, to, 'end'); el.dispatchEvent(new Event('input')); }
    if (keep) el.setSelectionRange(from, from + text.length); el.scrollTop = top; this.where(); return true;
  },
  /** The whole lines that are picked, or the line the cursor is on. */
  picked() { const { value: v, selectionStart: a, selectionEnd: b } = this.area, end = b > a && v[b - 1] === '\n' ? b - 1 : b, to = v.indexOf('\n', end); return [v.lastIndexOf('\n', a - 1) + 1, to < 0 ? v.length : to]; },
  many() { const { value: v, selectionStart: a, selectionEnd: b } = this.area; return v.slice(a, b).trim().includes('\n'); },
  lines(k) {
    const held = this.area.selectionEnd > this.area.selectionStart, own = ['in', 'out', 'tick', 'dot', 'box', 'number', 'plain'].includes(k), v = this.area.value, [a, b] = own || this.many() ? this.picked() : [0, v.endsWith('\n') ? v.length - 1 : v.length], was = v.slice(a, b).split('\n'), now = TextWork.LINES[k](was);
    if (!this.over(a, b, now.join('\n'), held)) return toast('Nothing to change'); if (!own) toast(now.length < was.length && k !== 'join' ? `${was.length - now.length} removed` : 'Done. Undo brings it back.');
  },
  whole(t) { this.over(0, this.area.value.length, t, false); this.show(0); },

  /* ---------- panels ---------- */
  open(k, again = false) {
    const p = $('#tx-panel'); if (!p) return; const shut = !again && this.now === k; this.now = shut ? '' : k; const at = again ? p.scrollTop : 0; p.innerHTML = shut || !k ? '' : this.panels[k].call(this); p.hidden = !p.innerHTML; p.scrollTop = at; this.area.inputMode = this.now && this.now !== 'find' ? 'none' : ''; for (const b of $$('.tx-bar [data-tx="panel"]')) { const on = b.dataset.val === this.now; b.classList.toggle('on', on); b.setAttribute('aria-expanded', on); }
    if (this.now === 'find') { const f = $('#tx-find'); f.focus(); f.oninput = () => { clearTimeout(this.t4); this.t4 = setTimeout(() => $('#tx-find') && this.step(2), this.area.value.length > 60000 ? 450 : 0); }; f.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); this.step(e.shiftKey ? -1 : 1); } }; const a = this.area, s = a.value.slice(a.selectionStart, a.selectionEnd); if (s && s.length < 80 && !s.includes('\n') && !again) { f.value = s; this.step(2); } }
  },
  tile(a, ic, l, v = '') { return `<button type="button" class="dp-tile" data-tx="${a}"${v ? ` data-val="${v}"` : ''}>${icon(ic)}${l}</button>`; },
  chip(a, v, l, on, more = '') { return `<button type="button" class="dp-chip${on ? ' on' : ''}" data-tx="${a}" data-val="${esc(v)}"${on === undefined ? '' : ` aria-pressed="${Boolean(on)}"`}${more}>${l}</button>`; },
  panels: {
    look() {
      const l = this.like, fonts = (name, list) => `<p class="dp-label">${name}</p><div class="dp-row is-scroll dp-fonts" role="group" aria-label="${name}">${list.map(k => this.chip('font', k, esc(DocHtml.FONTS[k].label), l.font === k, ` style="font-family:${esc(DocHtml.FONTS[k].css)}"`)).join('')}</div>`;
      return fonts('Even letters, for code and lists', this.CODE) + fonts('For reading and writing', this.EASY) + `<div class="tx-two"><div><p class="dp-label">Size</p><div class="dp-row">${this.chip('size', '-1', icon('i-minus'), undefined, ' aria-label="Smaller"')}<output class="tx-size">${l.size}</output>${this.chip('size', '1', icon('i-plus'), undefined, ' aria-label="Larger"')}</div></div><div><p class="dp-label">Lines</p><div class="dp-row">${[[1.3, 'Close'], [1.55, 'Normal'], [1.9, 'Wide']].map(([v, n]) => this.chip('lh', v, n, l.lh === v)).join('')}</div></div></div>
        <p class="dp-label">Paper</p><div class="dp-row is-scroll">${Object.entries(this.PAPER).map(([k, [n, b, c]]) => this.chip('paper', k, n, l.paper === k, b ? ` style="background:${b};color:${c}"` : '')).join('')}</div><div class="dp-row tx-gap">${this.chip('wrap', '', 'Fold long lines', this.wrap)}${this.chip('nums', '', 'Line numbers', l.nums && !this.wrap)}</div>`;
    },
    lines() {
      const t = (k, ic, l) => this.tile('do', ic, l, k); return `<p class="dp-label">The line you are on, or the ones picked</p><div class="dp-tiles">${this.tile('move', 'i-up', 'Move up', '-1')}${this.tile('move', 'i-down', 'Move down', '1')}${this.tile('twin', 'i-copy', 'Copy below')}${this.tile('drop', 'i-trash', 'Remove line')}${t('dot', 'i-list', 'Bullets')}${t('number', 'i-numbers', 'Numbers')}${t('box', 'i-todo', 'Tick boxes')}${t('tick', 'i-check', 'Tick or untick')}${t('in', 'i-indent', 'Further in')}${t('out', 'i-outdent', 'Further out')}${t('plain', 'i-erase', 'Take marks off')}${t('join', 'i-compress', 'Join into one')}</div>
        <p class="dp-label">All lines, or the ones picked</p><div class="dp-tiles">${t('sort', 'i-sort', 'A to Z')}${t('sortdown', 'i-sort', 'Z to A')}${t('bylength', 'i-sort', 'Short to long')}${t('turn', 'i-compare', 'Turn round')}${t('twice', 'i-erase', 'Remove repeats')}${t('empty', 'i-erase', 'Remove empty')}${t('trim', 'i-outdent', 'Trim ends')}${t('spaces', 'i-compress', 'Single spaces')}</div>`;
    },
    letters() { const c = (k, l) => this.chip('case', k, l); return `<p class="dp-label">Everything, or what is picked</p><div class="dp-row">${c('upper', 'CAPITALS')}${c('lower', 'small letters')}${c('title', 'Every Word')}${c('sentence', 'Start of sentence')}${c('curly', '“Curly quotes”')}${c('straight', '"Straight quotes"')}${c('tabs', 'Tabs to spaces')}</div><p class="dp-label">Collect from the text</p><div class="dp-row">${Object.entries(TextWork.PULL).map(([k, [n]]) => this.chip('pull', k, n)).join('')}</div>`; },
    insert() { return `<div class="dp-tiles">${this.tile('scan', 'i-scan', 'Words from paper, with the camera')}</div><p class="dp-label">Now</p><div class="dp-row">${[['{date}', 'Date'], ['{time}', 'Time'], ['{date}, {time}', 'Both'], ['{iso}', '2026-01-31']].map(([v, l]) => this.chip('stamp', v, l === '2026-01-31' ? TextWork.now(v) : l)).join('')}${this.chip('stamp', `\n${'-'.repeat(30)}\n`, 'A line across')}</div><p class="dp-label">Signs</p><div class="dp-row is-scroll tx-signs">${[...'₹•–—…→←↑↓✓✗★☐☑°×÷±≈≠≤≥½¼€£$¥©®™§¶“”‘’«»{}[]<>|\\~^#@&'].map(s => this.chip('sign', s, esc(s))).join('')}</div><p class="dp-label">Start with</p><div class="dp-row is-scroll">${Object.keys(TextWork.STARTS).map(k => this.chip('start', k, k)).join('')}</div>`; },
    find() { const o = this.opt; return `<div class="dp-find"><input id="tx-find" type="search" placeholder="Find" aria-label="Find" autocomplete="off" autocapitalize="off" value="${esc(this.last || '')}"><output id="tx-hits" role="status"></output><button type="button" class="etool" data-tx="prev" aria-label="Previous">${icon('i-up')}</button><button type="button" class="etool" data-tx="next" aria-label="Next">${icon('i-down')}</button></div><div class="tx-with"><input id="tx-with" type="text" placeholder="Change to" aria-label="Change to" autocomplete="off" autocapitalize="off" value="${esc(this.lastWith || '')}">${this.chip('one', '', 'Change')}${this.chip('all', '', 'Change all')}</div><div class="dp-row tx-gap">${this.chip('opt', 'exact', 'Same capitals', Boolean(o.exact))}${this.chip('opt', 'whole', 'Whole words', Boolean(o.whole))}${this.chip('opt', 'pattern', 'Pattern', Boolean(o.pattern))}</div>`; },
    more() {
      const t = this.tile, x = this.ext; return `<div class="dp-tiles">${/^(json|geojson|webmanifest)$/.test(x) ? t('tidy', 'i-brush', 'Tidy up') + t('pack', 'i-compress', 'Make small') : /^(xml|gpx|kml|plist|opml|xsd|xsl|rss)$/.test(x) ? t('tidy', 'i-brush', 'Tidy up') : ''}${t('scan', 'i-scan', 'Scan paper')}${t('count', 'i-sum', 'Count')}${t('line', 'i-hash', 'Go to line')}${t('copy', 'i-copy', 'Copy it all')}${t('pdf', 'i-pdf', 'Save as PDF')}${t('print', 'i-print', 'Print')}${t('doc', 'i-doc', 'Make a document')}${t('how', 'i-adjust', 'How it is saved')}${t('top', 'i-up', 'To the start')}${t('end', 'i-down', 'To the end')}</div>`;
    }
  },

  /* ---------- finding ---------- */
  hits(q) { this.last = q; if (!q) return []; try { const out = []; for (const m of this.area.value.matchAll(TextWork.pattern(q, this.opt))) { if (m[0]) out.push([m.index, m[0].length]); if (out.length > 99999) break; } return out; } catch { return null; } },
  step(by) {
    const q = $('#tx-find').value, all = this.hits(q), a = this.area, at = a.selectionStart, say = t => { $('#tx-hits').textContent = t; }; if (!all) return say('Not a pattern'); if (!all.length) return say(q ? '0' : '');
    const n = by > 0 ? all.findIndex(([i]) => i > at || (by === 2 && i >= at)) : all.findLastIndex(([i]) => i < at), i = n < 0 ? (by > 0 ? 0 : all.length - 1) : n; say(`${i + 1}/${all.length}`);
    const f = document.activeElement; this.show(all[i][0], all[i][0] + all[i][1]); if (/^tx-/.test(f?.id) && f !== a) f.focus();
  },
  swap(all) {
    const q = $('#tx-find').value, el = this.area, v = el.value, got = this.hits(q); this.lastWith = $('#tx-with').value; if (!got) return toast('That is not a pattern'); if (!got.length) return toast('Not found');
    const re = TextWork.pattern(q, this.opt), to = this.opt.pattern ? this.lastWith.replace(/\\n/g, '\n').replace(/\\t/g, '\t') : this.lastWith.replace(/\$/g, '$$$$');
    if (all) { this.over(0, v.length, v.replace(re, to), false); return toast(`Changed ${got.length}`); }
    const hit = got.find(([i, n]) => i === el.selectionStart && i + n === el.selectionEnd); if (!hit) return this.step(2);
    let k = -1; const at = got.indexOf(hit); let put = ''; v.replace(re, (...m) => { const s = m[0]; if (s && ++k === at) put = s.replace(new RegExp(re.source, re.flags.replace('g', '')), to); return s; }); this.over(hit[0], hit[0] + hit[1], put, false); el.setSelectionRange(hit[0] + put.length, hit[0] + put.length); this.step(2);
  },

  async act(a, val) {
    const el = this.area, v = el?.value; if (!el) return;
    switch (a) {
      case 'undo': case 'redo': el.focus(); return document.execCommand(a);
      case 'panel': return this.open(val);
      case 'scan': this.open(''); return ScanIn.into.text(this).catch(err => { console.warn(err); toast('That scan could not be put in'); });
      case 'font': this.like = { font: val }; DocFonts.ready(val, v.slice(0, 4000)).then(() => this.numbers(true)).catch(() => {}); return this.open('look', true);
      case 'size': this.like = { size: Math.min(32, Math.max(9, this.like.size + 1 * +val)) }; return this.open('look', true);
      case 'lh': this.like = { lh: +val }; return this.open('look', true);
      case 'paper': this.like = { paper: val }; return this.open('look', true);
      case 'wrap': this.wrap = !this.wrap; this.dress(); return this.open('look', true);
      case 'nums': if (this.wrap) { this.wrap = false; this.like = { nums: true }; } else this.like = { nums: !this.like.nums }; return this.open('look', true);
      case 'do': return this.lines(val);
      case 'move': { const held = el.selectionEnd > el.selectionStart, off = el.selectionStart, pick = (p, n, x) => held ? el.setSelectionRange(p, p + n) : el.setSelectionRange(p + off - x, p + off - x); const [x, y] = this.picked(), up = val === '-1', block = v.slice(x, y); if (up ? !x : y >= v.length) return; if (up) { const p = v.lastIndexOf('\n', x - 2) + 1; this.over(p, y, `${block}\n${v.slice(p, x - 1)}`); pick(p, block.length, x); } else { const e = v.indexOf('\n', y + 1), z = e < 0 ? v.length : e, next = v.slice(y + 1, z); this.over(x, z, `${next}\n${block}`); pick(x + next.length + 1, block.length, x); } return this.where(); }
      case 'twin': { const held = el.selectionEnd > el.selectionStart, [x, y] = this.picked(), block = v.slice(x, y); el.focus(); el.setSelectionRange(y, y); this.put(`\n${block}`); return el.setSelectionRange(held ? y + 1 : y + 1 + block.length, y + 1 + block.length); }
      case 'drop': { const [x, y] = this.picked(); return this.over(y < v.length ? x : Math.max(0, x - 1), Math.min(v.length, y + (y < v.length ? 1 : 0)), '', false); }
      case 'case': { const some = el.selectionEnd > el.selectionStart, x = some ? el.selectionStart : 0, y = some ? el.selectionEnd : v.length; if (!this.over(x, y, TextWork.CASE[val](v.slice(x, y)), some)) toast('Nothing to change'); return; }
      case 'pull': return this.pull(val);
      case 'stamp': return this.put(TextWork.now(val));
      case 'sign': return this.put(val);
      case 'start': { const t = TextWork.now(TextWork.STARTS[val]); this.open(''); const at = el.selectionStart, gap = at && v[at - 1] !== '\n' ? '\n\n' : ''; this.put(gap + t); return this.where(); }
      case 'next': return this.step(1);
      case 'prev': return this.step(-1);
      case 'one': return this.swap(false);
      case 'all': return this.swap(true);
      case 'opt': this.last = $('#tx-find').value; this.lastWith = $('#tx-with').value; this.opt[val] = !this.opt[val]; this.open('find', true); return this.step(2);
      case 'top': return this.show(0);
      case 'end': return this.show(v.length);
      case 'line': { const n = +(await Dialog.ask({ title: 'Go to line', message: `1 to ${this.count}`, type: 'number', ok: 'Go' })); if (!n) return; const l = v.split('\n'), i = Math.min(Math.max(1, n), l.length), at = l.slice(0, i - 1).join('\n').length + (i > 1 ? 1 : 0); return this.show(at, at + l[i - 1].length); }
      case 'count': return this.tally();
      case 'copy': await navigator.clipboard.writeText(v); return toast('Copied');
      case 'how': return this.saved();
      case 'pdf': case 'print': { if (!v.trim()) return toast('There is nothing in it yet'); toast('Making it…'); const name = $('#editor-title').value.replace(/\.[a-z0-9]{1,12}$/i, '') || 'Text', blob = new Blob([await this.paperOf(v)], { type: 'application/pdf' }); if (a === 'print') return Studio.print(blob, name); const rec = await Storage.save({ name: `${name}.pdf`, kind: 'pdf', bucket: 'recent' }, blob); await Workspace.reload(); this.open(''); return toast(`Saved "${rec.name}" in Files`); }
      case 'tidy': case 'pack': try { this.whole(/json|manifest/.test(this.ext) ? TextFile.json(v, a === 'pack') : TextFile.xml(v)); toast('Done. Undo brings the old one back.'); } catch (err) { const m = String(err.message).match(/position (\d+)/); toast(`There is a mistake in this file${m ? `, near line ${v.slice(0, +m[1]).split('\n').length}` : ''}`); if (m) this.show(+m[1]); } return;
      case 'doc': { const rec = await Storage.save({ name: Editor.rec.name.replace(/\.[^.]+$/, ''), kind: 'doc', bucket: 'recent', ...(this.like.font === 'mono' ? {} : { props: { page: { font: this.like.font } } }) }, v.split(/\n/).map(l => `<p>${esc(l) || '<br>'}</p>`).join('')); await Workspace.reload(); return Editor.open('doc', rec.id); }
    }
  },
  paperOf(v) { return TextFile.pdf(v, $('#editor-title').value, this.like.font); },

  /* ---------- sheets ---------- */
  pull(k) {
    const el = this.area, some = el.selectionEnd > el.selectionStart, got = TextWork.pull(some ? el.value.slice(el.selectionStart, el.selectionEnd) : el.value, k), name = TextWork.PULL[k][0]; if (!got.length) return toast(`No ${name.toLowerCase()} in it`);
    Sheet.open(`<h2 id="sheet-title">${name}</h2><p class="sheet-sub">${got.length} found, each once.</p><label class="fld"><span>One on each line</span><textarea id="tx-got" rows="10" readonly>${esc(got.join('\n'))}</textarea></label><button type="button" class="btn btn-primary" id="tx-got-copy" style="margin-top:var(--s4)">Copy</button><button type="button" class="btn btn-ghost" id="tx-got-file">Keep as a new file</button><button type="button" class="btn btn-quiet" data-act="close-sheet">Close</button>`);
    $('#tx-got-copy').addEventListener('click', async () => { await navigator.clipboard.writeText(got.join('\n')); toast('Copied'); });
    $('#tx-got-file').addEventListener('click', async () => { const rec = await Storage.save({ name: `${name}.txt`, kind: 'text', bucket: 'recent' }, new Blob([`${got.join('\n')}\n`], { type: 'text/plain' })); await Workspace.reload(); Sheet.close(); toast(`Saved "${rec.name}" in Files`); });
  },
  tally() {
    const el = this.area, some = el.selectionEnd > el.selectionStart, c = TextWork.count(some ? el.value.slice(el.selectionStart, el.selectionEnd) : el.value), r = (l, n) => `<div><span>${l}</span><b>${typeof n === 'number' ? n.toLocaleString() : n}</b></div>`;
    Sheet.open(`<h2 id="sheet-title">Count</h2><p class="sheet-sub">${some ? 'Of what is picked' : 'Of the whole text'}</p><div class="sd-sum">${r('Words', c.words)}${r('Letters and signs', c.letters)}${r('Without spaces', c.bare)}${r('Lines', c.lines)}${r('Sentences', c.sentences)}${r('Paragraphs', c.paras)}${r('To read it', `about ${c.minutes} min`)}</div>${c.most.length ? `<p class="dp-label">Used most</p><div class="dp-row">${c.most.map(([w, n]) => `<span class="dp-chip">${esc(w)} ${n}</span>`).join('')}</div>` : ''}<button type="button" class="btn btn-quiet" data-act="close-sheet">Close</button>`);
  },
  saved() {
    const h = this.how, ch = (g, v, l, on) => `<button type="button" class="dp-chip${on ? ' on' : ''}" data-${g}="${v}" aria-pressed="${on}">${l}</button>`;
    Sheet.open(`<h2 id="sheet-title">How it is saved</h2><p class="sheet-sub">It goes back the way it came unless you change it here.</p><p class="dp-label">Letters</p><div class="dp-row" id="tx-enc">${[['utf-8', 'Usual (UTF-8)'], ['utf-8+', 'UTF-8 with a mark, for old Excel'], ['utf-16le', 'UTF-16'], ['windows-1252', 'Old Windows']].map(([v, l]) => ch('enc', v, l, v === (h.enc === 'utf-8' && h.mark ? 'utf-8+' : h.enc))).join('')}</div><p class="dp-label">End of each line</p><div class="dp-row" id="tx-eol">${[['n', 'Phones, Mac, Linux'], ['rn', 'Windows']].map(([v, l]) => ch('eol', v, l, v === (h.eol === '\r\n' ? 'rn' : 'n'))).join('')}</div><p class="tiny">Old Windows letters have no Hindi or Telugu. If the text has any, it is kept as UTF-8 so that nothing is lost.</p><button type="button" class="btn btn-primary" style="margin-top:var(--s4)" data-act="close-sheet">Done</button>`);
    $('#sheet-content').addEventListener('click', e => { const b = e.target.closest('[data-enc], [data-eol]'); if (!b) return; if (b.dataset.enc) { this.how.enc = b.dataset.enc.replace('+', ''); this.how.mark = b.dataset.enc !== 'utf-8' && b.dataset.enc !== 'windows-1252'; } else this.how.eol = b.dataset.eol === 'rn' ? '\r\n' : '\n'; for (const x of b.parentElement.children) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); } Editor.markDirty(); });
  },

  back() { if (this.now) { this.open(''); return true; } return false; },
  async serialize() { const v = this.area.value; if (!v && !Editor.rec?.id) return ''; return new Blob([TextFile.write(v, this.how)], { type: 'text/plain' }); },
  props() { return { ...(Editor.rec?.props || {}) }; },
  download() { return serializeNow().then(b => downloadBlob(b, /\.[a-z0-9]{1,12}$/i.test($('#editor-title').value) ? $('#editor-title').value : `${$('#editor-title').value || 'Text'}.txt`)); },
  sidePanel() { const v = this.area?.value || '', row = (k, x) => `<div class="eside-row"><span class="k">${k}</span><span class="v">${esc(String(x))}</span></div>`; return `<h3>Text</h3>${row('Lines', (v.match(/\n/g) || []).length + 1)}${row('Words', (v.match(/\S+/g) || []).length.toLocaleString())}${row('Letters', v.length.toLocaleString())}${row('Written as', this.how?.enc?.toUpperCase() || '')}`; },
  destroy() { clearTimeout(this.t); document.removeEventListener('selectionchange', this.onSel); $('#screen-editor').removeEventListener('click', this.onTool); $('#editor-tools').removeEventListener('mousedown', this.keepKeys); }
});
const serializeNow = () => Editor.active.serialize();
