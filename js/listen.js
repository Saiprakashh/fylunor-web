/* Fylunor — hearing a file read aloud (Tools → Read aloud).
 *
 * Every kind of file is read, a spreadsheet as "heading: value". The words are
 * shown while they are read: the sentence is marked, the word too where the
 * voice says which one it is on, and a tap on any sentence reads from there.
 *
 * Page numbers and the headings that repeat on every page are left out. Where
 * someone stopped is kept on this device, by the file's id and nothing else.
 *
 * The voice itself is js/speech.js. Sheet.close() stops it when #sp-now is there.
 */
const Listen = {
  KEPT: 'fylunor.listen.v1',
  now: null,
  prefs() { try { return JSON.parse(localStorage.getItem(this.KEPT)) || {}; } catch { return {}; } },
  save(patch) { try { localStorage.setItem(this.KEPT, JSON.stringify({ ...this.prefs(), ...patch })); } catch { /* private mode: it is only not remembered */ } },
  forget() { try { localStorage.removeItem(this.KEPT); } catch { /* nothing kept */ } },

  /**
   * The languages that can be read here, or nothing when the reading is off.
   * Someone is told before it starts, not left listening to gaps.
   */
  async voicesFor(parts) {
    let r;
    try { r = await Speech.ready(parts); } catch { toast('The voice on this device did not answer. Try again'); return null; }
    if (r.missing.length) {
      const names = r.missing.map(l => Speech.nameOf(l)), list = word => names.length > 1 ? `${names.slice(0, -1).join(', ')} ${word} ${names[names.length - 1]}` : names[0];
      const pick = await Dialog.choose({
        title: `No ${list('or')} voice yet`,
        message: Speech.phone ? 'Your phone can add one. In voice settings, tap the gear beside the engine, then Install voice data, and pick the language. Then come back here.' : 'This device has no voice of its own for it. One can be added in the settings of the device.',
        options: [
          ...(Speech.phone ? [{ value: 'add', label: 'Open voice settings', detail: 'Part of your phone, not of Fylunor', icon: 'i-speaker' }] : []),
          ...(r.have.length ? [{ value: 'rest', label: 'Read the rest', detail: `${list('and')} ${names.length > 1 ? 'are' : 'is'} passed over`, icon: 'i-down' }] : [])
        ]
      });
      if (pick === 'add') { if (!await Speech.settings()) toast('Open your phone settings and search for text to speech'); return null; }
      if (pick !== 'rest') return null;
    }
    if (r.silent) toast('Your media volume is off. Turn it up to hear this');
    return r;
  },

  /* ================= the words ================= */
  /** Blocks of a file: [{ t, head }], in reading order. */
  async blocks(f) {
    if (f.kind === 'sheet') {
      return f.book.sheets.flatMap((s, i) => {
        const rows = FileTools.values(f.book, i).filter(r => r.some(x => String(x).trim())), [top, ...rest] = rows; if (!rows.length) return [];
        const name = f.book.sheets.length > 1 ? [{ t: `${s.name}.`, head: true }] : [], heads = rest.length && top.filter(x => String(x).trim()).length > 1 && top.every(x => !/^-?[\d.,]+$/.test(String(x).trim()));
        return [...name, ...(heads ? rest.map(r => ({ t: r.map((x, c) => String(x).trim() && `${top[c] ? `${top[c]}: ` : ''}${x}`).filter(Boolean).join('. ') })) : rows.map(r => ({ t: r.filter(x => String(x).trim()).join(', ') })))].filter(b => b.t);
      });
    }
    if (f.kind === 'text' || f.words !== undefined || !/^(doc|pdf|scan)$/.test(f.kind)) return (await Work.text(f)).split(/\n+/).map(t => ({ t: t.trim() })).filter(b => b.t);
    const d = FileTools.dom(await Work.html(f)); for (const n of d.querySelectorAll('.toc,.td')) n.remove(); for (const n of d.querySelectorAll('.eq')) n.textContent = ` ${n.getAttribute('data-m') || ''} `; for (const b of d.querySelectorAll('br')) b.replaceWith(' ');
    const out = [], seen = n => { const t = n.textContent.replace(/\s+/g, ' ').trim(); if (t) out.push({ t, head: /^H[1-3]$/.test(n.tagName) }); };
    const walk = box => { for (const n of box.children) if (n.tagName === 'TR') { const c = [...n.children].map(x => x.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean); if (c.length) out.push({ t: c.join(', ') }); } else if (/^(P|H[1-3]|PRE)$/.test(n.tagName)) seen(n); else if (n.tagName === 'LI') { const c = n.cloneNode(true); c.querySelectorAll('ul,ol').forEach(x => x.remove()); seen(c); for (const u of n.querySelectorAll(':scope > ul, :scope > ol')) walk(u); } else if (n.children.length) walk(n); else seen(n); };
    walk(d.body);
    // In a PDF the page number and the title over every page are lines like any other.
    const times = new Map(), shape = t => t.replace(/\d+/g, '#').toLowerCase(); for (const b of out) times.set(shape(b.t), (times.get(shape(b.t)) || 0) + 1);
    return out.filter(b => !/^(page )?\d+( (of|\/) ?\d+)?$/i.test(b.t) && !(Work.paged(f) && b.t.length < 90 && times.get(shape(b.t)) >= Math.max(3, (f.pages || 0) * .5)));
  },
  /** Sentences: [{ t, say, b }]. A web address is shown, and said as "link". */
  parts(blocks) {
    return blocks.flatMap((b, i) => Speech.sentences(esc(b.t)).map(t => ({ t, say: t.replace(Work.shape('links'), 'link'), b: i }))).filter(p => /[\p{L}\p{N}]/u.test(p.t));
  },
  clock(s) { s = Math.max(0, Math.round(s)); return s < 3600 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 3600)}:${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; },
  /** About how long some words take, at 150 a minute. */
  long(parts, rate) { return parts.reduce((n, p) => n + Work.words(p.say).length, 0) / 150 * 60 / rate; },

  /* ================= the player ================= */
  async open(job) {
    const [f] = job.files;
    if (!Speech.canRead) return ToolKit.show(`${ToolKit.head('Read aloud', 'This device has no voice to read with.')}<p class="tiny" style="margin-top:var(--s4)">Your phone or browser provides the voice, and this one does not have any.</p><div class="tk-foot"><button class="btn btn-quiet" data-act="close-sheet">Close</button></div>`);
    if (!job.heard) {
      if (await Work.readable(job, 'Read aloud') === false) return;
      ToolKit.wait('Read aloud', 'Getting the words…'); const here = Sheet.still(), blocks = await this.blocks(job.files[0]), parts = this.parts(blocks); if (!here()) return;
      if (!parts.length) return ToolKit.show(`${ToolKit.head('Nothing to read', f.name)}<p class="tiny" style="margin-top:var(--s4)">There are no words in it.</p><div class="tk-foot"><button class="btn btn-quiet" data-act="close-sheet">Close</button></div>`);
      const voices = await this.voicesFor(parts.map(p => p.say)); if (!voices || ToolKit.job !== job) return; job.heard = { blocks, parts, voices };
    }
    const { blocks, parts, voices } = job.heard, kept = this.prefs(), at = f.id && kept.at?.[f.id], from = at && at[1] === parts.length && at[0] > 2 && at[0] < parts.length - 1 ? at[0] : 0;
    const L = this.now = { f, parts, voices, i: from, run: 0, on: false, rate: kept.rate || 1, pitch: kept.pitch || 1, voice: kept.voice || {}, again: false, sleep: 0, until: 0 };
    let n = 0; const say = blocks.map((b, i) => { const mine = []; while (parts[n]?.b === i) mine.push(`<span data-i="${n}">${esc(parts[n++].t)}</span>`); return mine.length ? `<p${b.head ? ' class="is-head"' : ''}>${mine.join(' ')}</p>` : ''; }).join('');
    ToolKit.show(`<div class="ls">${ToolKit.head('Read aloud', f.name)}
      <div class="ls-words no-swipe" id="ls-words" lang="${esc(voices.main)}">${say}</div>
      <p class="sr-only" id="sp-now" role="status"></p>
      <input class="range no-swipe" type="range" id="ls-at" min="0" max="${parts.length - 1}" value="${from}" aria-label="Where in the file">
      <div class="ls-time"><span id="ls-n"></span><span id="ls-left"></span></div>
      <div class="ls-keys"><button data-ls="back" aria-label="Sentence before">${icon('i-chev')}</button><button data-ls="play" class="is-main" id="ls-play" aria-label="Play">${icon('i-play')}</button><button data-ls="on" aria-label="Next sentence">${icon('i-chev')}</button></div>
      <div class="tk-chips ls-set"><button class="chip" data-ls="speed" aria-expanded="false">Speed <b id="ls-speed"></b></button><button class="chip" data-ls="voice" aria-expanded="false">Voice</button><button class="chip" data-ls="sleep" aria-expanded="false">Stop after<b id="ls-sleep"></b></button><button class="chip" data-ls="again" aria-pressed="false">Repeat</button></div>
      <div id="ls-more"></div>
      ${Speech.canSave ? `<button class="btn btn-ghost" data-ls="audio" style="width:100%;margin-top:var(--s4)">${icon('i-import')} Save as an audio file</button>` : ''}</div>`);
    const box = $('.ls'); box.addEventListener('click', e => { const b = e.target.closest('[data-ls]'), s = e.target.closest('#ls-words span'); if (b) this.act(b.dataset.ls, b); else if (s) this.go(+s.dataset.i, true); });
    $('#ls-at').addEventListener('input', e => { L.hold = true; this.show(+e.target.value, false); }); $('#ls-at').addEventListener('change', e => { L.hold = false; this.go(+e.target.value, L.on); });
    this.show(from); this.label();
    if (from) toast('Starting where you stopped last time');
  },
  here(L) { return this.now === L && Boolean($('#sp-now')) && Sheet.isOpen; },

  /** Marks sentence i, and brings it into view unless someone is looking somewhere else. */
  show(i, move = true) {
    const L = this.now, box = $('#ls-words'); if (!L || !box) return; L.i = i; L.over = false;
    box.querySelector('.on')?.classList.remove('on'); const s = box.querySelector(`[data-i="${i}"]`); if (s) { s.classList.add('on'); if (move || L.hold) box.scrollTo({ top: s.offsetTop - box.offsetTop - box.clientHeight * .35, behavior: L.hold ? 'auto' : 'smooth' }); }
    if (!L.hold) $('#ls-at').value = i; $('#ls-n').textContent = `${i + 1} of ${L.parts.length}`; $('#ls-left').textContent = `${this.clock(this.long(L.parts.slice(i), L.rate))} left`; globalThis.CSS?.highlights?.delete('spoken');
  },
  word(i, s, e) {
    const L = this.now; if (!L || typeof Highlight === 'undefined' || L.parts[i].t !== L.parts[i].say) return; const n = $(`#ls-words [data-i="${i}"]`)?.firstChild; if (!n || e > n.length) return;
    const r = document.createRange(); r.setStart(n, s); r.setEnd(n, e); CSS.highlights.set('spoken', new Highlight(r));
  },
  label() {
    const L = this.now, b = $('#ls-play'); if (!b) return; b.innerHTML = icon(L.on ? 'i-pause' : 'i-play'); b.setAttribute('aria-label', L.on ? 'Pause' : 'Play'); $('#ls-speed').textContent = `${L.rate}×`;
    $('#ls-sleep').textContent = L.sleep === 'part' ? ': this paragraph' : L.sleep ? `: ${L.sleep} min` : ''; $('.ls [data-ls="again"]').classList.toggle('on', L.again); $('.ls [data-ls="again"]').setAttribute('aria-pressed', L.again);
  },
  async go(i, play = this.now.on) {
    const L = this.now; if (!L) return; i = Math.max(0, Math.min(L.parts.length - 1, i)); this.show(i); const run = ++L.run; if (!play) { L.on = false; Speech.stop(); return this.label(); }
    if (typeof L.sleep === 'number' && L.sleep && !L.until) L.until = Date.now() + L.sleep * 60000;
    L.on = true; this.label(); const start = L.parts[i].b;
    const got = await Speech.read(L.parts.slice(i).map(p => p.say), {
      rate: L.rate, pitch: L.pitch, voice: L.voice, have: L.voices.have, main: L.voices.main,
      onProgress: p => {
        if (!this.here(L) || L.run !== run) return; const at = i + p.index;
        if ((L.until && Date.now() > L.until) || (L.sleep === 'part' && L.parts[at].b !== start)) { L.sleep = L.until = 0; this.show(at); this.mark(at); return void this.go(at, false); }
        this.show(at); $('#sp-now').textContent = ''; this.mark(at);
      },
      onWord: w => { if (this.here(L) && L.run === run) this.word(i + w.index, w.s, w.e); }
    }).catch(() => ({ error: 'none' }));
    if (!this.here(L) || L.run !== run) return;
    if (got.done) { this.mark(0); if (L.again) return this.go(0, true); L.on = false; this.show(L.parts.length - 1, false); L.over = true; this.label(); return void ($('#sp-now').textContent = 'That is the end'); }
    L.on = false; this.label(); if (got.error) toast('The voice on this device stopped. Try another voice');
  },
  mark(i) { const L = this.now; if (!L?.f.id || L.f.rec?.vault) return; const at = { ...(this.prefs().at || {}) }; delete at[L.f.id]; if (i > 2) at[L.f.id] = [i, L.parts.length]; this.save({ at: Object.fromEntries(Object.entries(at).slice(-100)) }); },

  async act(a, b) {
    const L = this.now, again = () => { this.label(); if (L.on) this.go(L.i, true); else this.show(L.i, false); };
    switch (a) {
      case 'play': return this.go(L.over ? 0 : L.i, !L.on);
      case 'back': return this.go(L.i - 1); case 'on': return this.go(L.i + 1);
      case 'again': L.again = !L.again; return this.label();
      case 'rate': L.rate = +b.dataset.v; this.save({ rate: L.rate }); this.more('speed', true); return again();
      case 'pitch': L.pitch = +b.dataset.v; this.save({ pitch: L.pitch }); this.more('speed', true); return again();
      case 'say': L.voice = { ...L.voice, [b.dataset.l]: b.dataset.v }; this.save({ voice: L.voice }); this.more('voice', true); if (L.on) return again(); { const p = L.parts.slice(L.i).find(p => Speech.pieces(p.say, L.voices.main).some(x => x.lang === b.dataset.l)); if (p) Speech.read([p.say.slice(0, 160)], { rate: L.rate, pitch: L.pitch, voice: L.voice, have: L.voices.have, main: L.voices.main }).catch(() => {}); } return;
      case 'nap': L.sleep = b.dataset.v === 'part' ? 'part' : +b.dataset.v; L.until = L.on && L.sleep > 0 ? Date.now() + L.sleep * 60000 : 0; this.more('sleep', true); return this.label();
      case 'audio': return this.audio();
      default: return this.more(a);
    }
  },
  /** The choices under the player, one kind at a time. */
  async more(what, stay = false) {
    const L = this.now, box = $('#ls-more'); if (!box) return; if (!stay && box.dataset.is === what) what = ''; box.dataset.is = what; for (const b of $$('.ls-set [aria-expanded]')) b.setAttribute('aria-expanded', b.dataset.ls === what);
    const chips = (act, list, on, name) => `<div class="tk-row"><span class="tk-label">${name}</span><div class="tk-chips">${list.map(([v, l]) => `<button class="chip${String(v) === String(on) ? ' on' : ''}" aria-pressed="${String(v) === String(on)}" data-ls="${act}" data-v="${v}">${l}</button>`).join('')}</div></div>`;
    if (what === 'speed') box.innerHTML = chips('rate', [.5, .75, 1, 1.25, 1.5, 1.75, 2, 2.5].map(v => [v, `${v}×`]), L.rate, 'Speed') + chips('pitch', [[.8, 'Lower'], [1, 'Normal'], [1.2, 'Higher']], L.pitch, 'Pitch');
    else if (what === 'sleep') box.innerHTML = chips('nap', [[0, 'Never'], ['part', 'This paragraph'], [5, '5 min'], [10, '10 min'], [15, '15 min'], [30, '30 min'], [60, '1 hour']], L.sleep, 'Stop reading after');
    else if (what === 'voice') {
      const all = await Speech.voices(L.voices.have).catch(() => []); if (box.dataset.is !== 'voice') return;
      box.innerHTML = L.voices.have.map(l => { const mine = all.filter(v => v.lang === l); return `<div class="tk-row"><span class="tk-label">${esc(Speech.nameOf(l))}</span><div class="tk-chips">${[{ id: '', label: 'The usual one' }, ...mine].map(v => `<button class="chip${(L.voice[l] || '') === v.id ? ' on' : ''}" aria-pressed="${(L.voice[l] || '') === v.id}" data-ls="say" data-l="${l}" data-v="${esc(v.id)}">${esc(v.label)}</button>`).join('')}</div></div>`; }).join('') + '<p class="tk-hint">These are the voices on this device. Nothing is sent anywhere to be read.</p>';
    } else box.innerHTML = '';
    // It opens under the buttons, which on a phone is below the edge.
    if (what && !stay) box.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  },

  /** The whole file as sound, to hear anywhere, with the screen off too. */
  async audio() {
    const L = this.now, { f, parts } = L; Speech.stop(); L.run++; L.on = false; const long = this.long(parts, L.rate);
    if (long > 3 * 3600) return toast('That is more than three hours of sound. Split the file first'), this.label();
    ToolKit.show(`${ToolKit.head('Making the audio file', `${f.name}, about ${this.clock(long)} long`)}<p class="tiny" id="tk-say" style="margin-top:var(--s5)" role="status">Starting</p><div class="ocr-bar" style="margin-top:var(--s2)"><i id="tk-bar" style="width:4%"></i></div><div class="tk-foot"><button class="btn btn-quiet" data-act="close-sheet">Stop</button></div>`);
    const here = Sheet.still(), job = ToolKit.job;
    try {
      const blob = await Speech.record(parts.map(p => p.say), { rate: L.rate, pitch: L.pitch, voice: L.voice, have: L.voices.have, main: L.voices.main, alive: here, onProgress: (i, n) => { const s = $('#tk-say'), b = $('#tk-bar'); if (s) s.textContent = i < n ? `Sentence ${i + 1} of ${n}` : 'Putting it together'; if (b) b.style.width = `${Math.round(4 + i / n * 92)}%`; } });
      if (!blob || !here()) return; job.out = { files: [{ name: `${ToolKit.base(f.name)}.m4a`, kind: null, blob }], note: 'It plays in any music app.' }; ToolKit.done();
    } catch (err) { console.warn(err); if (here()) { toast('The audio file could not be made'); this.open(job); } }
  }
};

ToolKit.add({
  'file-read': { title: 'Read aloud', sub: 'Listen to any file, with the voice of this device. Nothing is sent anywhere.', takes: 'work', paste: 'Paste words to hear', own: job => Listen.open(job) }
});
