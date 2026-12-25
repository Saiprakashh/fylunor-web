/* Fylunor — going over a document before it is sent.
 *
 * Rules, not opinions: each one finds something definite that a careful reader
 * would stop at, shows where, and where there is one right answer can put it
 * right. No score, because a number would say nothing about whether the
 * document is good. Spelling is the keyboard's and the browser's own.
 *
 * Works on the page as it is on the screen. Words crossed out by change
 * tracking are passed over: they are on their way out already.
 */
const DocCheck = {
  PAIRS: 'colour color,favour favor,favourite favorite,honour honor,labour labor,behaviour behavior,neighbour neighbor,organise organize,organisation organization,realise realize,recognise recognize,apologise apologize,summarise summarize,minimise minimize,maximise maximize,finalise finalize,authorise authorize,authorised authorized,specialise specialize,utilise utilize,analyse analyze,centre center,theatre theater,grey gray,travelling traveling,travelled traveled,cancelled canceled,cancelling canceling,fulfil fulfill,enrol enroll,catalogue catalog,judgement judgment,jewellery jewelry,defence defense,offence offense'.split(',').map(p => p.split(' ')),
  KNOWN: new Set('PDF GST GSTIN PAN INR UPI USA UK UAE EU UN OK ID AM PM CEO CFO CTO MD HR IT TV PC CD DVD GPS SMS OTP PIN ATM SIM QR URL HTML CSS API USB WIFI AC DC KM KG CM MM ML LLP LTD PVT INC CO NO RS USD EUR GBP IFSC MICR NEFT RTGS IMPS EMI KYC CV FAQ ASAP RSVP DOB TBD NA PO PS II III IV VI VII VIII IX XI XII BC AD NGO MBA BBA BA BSC MSC PHD BTECH MTECH CGST SGST IGST HSN SAC TDS CIN DIN AADHAAR SECTION WHEREAS'.split(' ')),

  /** The paragraphs to look at, with their letters. */
  read(root) {
    const out = [];
    for (const b of root.querySelectorAll('h1,h2,h3,p,blockquote,li,td,th')) {
      if (b.closest('.toc,pre') || b.querySelector('p,h1,h2,h3,blockquote')) continue;
      const f = DocTrack.flat(b), gone = [];
      for (const p of f.at) if (p.n.parentElement.closest('.td')) gone.push([p.s, p.s + p.len]);
      out.push({ b, f, text: f.text, gone, box: Boolean(b.closest('table')), head: /^H[1-3]$/.test(b.tagName) });
    }
    return out;
  },

  /**
   * Everything found: [{ id, label, why, hits: [{ b, s, e, put?, go? }], fix }].
   * `put` is what the letters from s to e become. `go` does it another way.
   */
  run(ed) {
    const list = this.read(ed.el), out = [], all = list.map(x => x.text).join('\n'), lang = DocRefs.lang(all);
    const add = (id, label, why, hits, fix = '') => { if (hits.length) out.push({ id, label, why, hits, fix }); };
    const each = (re, put, when = () => true) => list.flatMap(x => [...x.text.matchAll(re)].filter(m => !x.gone.some(([s, e]) => m.index < e && m.index + m[0].length > s) && !this.linked(x, m.index) && when(m, x)).map(m => ({ b: x.b, s: m.index, e: m.index + m[0].length, put: typeof put === 'function' ? put(m, x) : put })));

    /* ---------- not finished ---------- */
    const blanks = DocFill.asks(ed.el).length;
    if (blanks) out.push({ id: 'blanks', label: `${blanks} ${blanks === 1 ? 'blank' : 'blanks'} to fill in`, why: 'Places still waiting for a name, a date or an amount.', hits: [], open: 'Fill in', run: () => DocFill.ask(ed) });
    const lost = [...ed.el.querySelectorAll('.xr[data-lost]')];
    add('lost', 'Points at something deleted', 'These keep old words, because what they pointed at is gone.', lost.map(n => ({ b: n.closest(ed.LEAF), n })));
    const bare = list.filter(x => x.head && !x.text.trim() && !x.b.querySelector('img,.shp,.eq,.tb'));
    add('nohead', 'Headings with nothing in them', 'They leave a gap, and an empty line in the contents.', bare.map(x => ({ b: x.b, s: 0, e: 0, go: () => ed.become(x.b, 'p') })), 'Make them body text');

    /* ---------- typing slips ---------- */
    add('start', 'Spaces at the start of a line', 'Use Indent or Centre instead, so it stays in place in every file.', each(/^ +(?=\S)/g, '', (m, x) => !x.box && /^[\u00A0\u2003]/.test(x.f.at[0]?.n.nodeValue || '')), 'Remove');
    add('spaces', 'Double spaces', 'More than one space between words.', each(/(?<=\S) {2,}(?=\S)/g, ' ', (m, x) => !/_ *$/.test(x.text.slice(0, m.index)) && !/^ *_/.test(x.text.slice(m.index)) && m[0].length < 9), 'Fix all');
    add('before', 'Space before a comma or full stop', '', each(/(?<=[\p{L}\p{M}\p{N})%]) +(?=[,.;:!?\u0964](?:\s|$))/gu, ''), 'Fix all');
    add('after', 'No space after a comma or full stop', '', [...each(/(?<=[\p{L}\p{M}]{2}),(?=[\p{L}])/gu, ', '), ...each(/(?<=\p{Ll}{3})\.(?=\p{Lu}\p{Ll})/gu, '. ')], 'Fix all');
    add('twice', 'The same word twice', '', each(/(?<![\p{L}\p{M}'’-])([A-Za-z]{2,})(?: +\1)+(?![\p{L}\p{M}'’-])/giu, m => m[1], m => !/^(that|had|bye|ha|no|so|very|now|knock|tut|blah|ltd|do)$/i.test(m[1])), 'Remove one');
    if (lang === 'en') add('i', 'Small i for I', '', each(/(?<=^|[\s(“"])i(?=\s|['’](?:m|ve|ll|d)\b)/g, 'I', (m, x) => !/^\s*$/.test(x.text.slice(0, m.index)) || /^ [a-z]/.test(x.text.slice(m.index + 1))), 'Fix all');
    add('marks', 'Repeated punctuation', '', each(/,{2,}|;{2,}|(?<!\.)\.\.(?!\.)|!{2,}|\?{2,}/g, m => m[0][0]), 'Fix all');
    const open = list.flatMap(x => { const t = x.text.replace(/(^|[\s(])\(?[\p{L}\p{N}]{1,4}\)/gu, m => ' '.repeat(m.length)).replace(/[:;]-?[()]/g, '  '), hits = []; for (const [a, z] of ['()', '[]', '“”']) { const st = []; for (let i = 0; i < t.length; i++) { if (t[i] === a) st.push(i); else if (t[i] === z && !st.pop()?.toFixed) hits.push(i); } hits.push(...st); } if ((t.match(/"/g) || []).length % 2 && !/\d"/.test(t)) hits.push(t.lastIndexOf('"')); return hits.map(i => ({ b: x.b, s: i, e: i + 1 })); });
    add('open', 'Bracket or quote with no partner', 'One half is missing.', open.filter(h => !this.isGone(list, h)));

    /* ---------- one way of writing ---------- */
    const curly = each(/[“”‘’]/g, ''), plain = each(/["']/g, (m, x) => this.quote(x.text, m.index), (m, x) => !/\d$/.test(x.text.slice(0, m.index)));
    if (curly.length && plain.length) add('quotes', 'Two kinds of quote marks', 'Some are curly and some are straight.', plain, 'Make them all curly');
    const count = new Map(); for (const m of all.matchAll(/[A-Za-z]+(?:-[A-Za-z]+)+|[A-Za-z]{3,}/g)) { const w = m[0].toLowerCase(); count.set(w, (count.get(w) || 0) + 1); }
    const like = (w, was) => was === was.toUpperCase() && was.length > 1 ? w.toUpperCase() : /^\p{Lu}/u.test(was) ? w[0].toUpperCase() + w.slice(1) : w;
    const swap = (a, b) => each(new RegExp(`(?<![\\p{L}\\p{M}-])${a}(?![\\p{L}\\p{M}-])`, 'giu'), m => like(b, m[0]));
    const mixed = (a, b) => { const [x, y] = (count.get(a) || 0) >= (count.get(b) || 0) ? [a, b] : [b, a]; return { hits: swap(y, x), say: `“${x}” and “${y}”` }; };
    const hy = [...count.keys()].filter(w => w.includes('-') && count.has(w.replace(/-/g, ''))).map(w => mixed(w, w.replace(/-/g, '')));
    add('hyphen', 'Written with and without a hyphen', `${hy.slice(0, 3).map(h => h.say).join(', ')}. The one used most is kept.`, hy.flatMap(h => h.hits), 'Make them alike');
    const has = this.PAIRS.map(([uk, us]) => [uk, us, count.get(uk) || 0, count.get(us) || 0]), uk = has.reduce((s, h) => s + h[2], 0), us = has.reduce((s, h) => s + h[3], 0);
    if (uk && us) { const [to, from] = uk >= us ? [0, 1] : [1, 0]; add('uk', 'British and American spelling mixed', `Most are ${to ? 'American' : 'British'}, so the others become that too.`, has.filter(h => h[2 + from]).flatMap(h => swap(h[from], h[to])), 'Make them alike'); }

    /* ---------- how it is built ---------- */
    const tops = [...ed.el.children].filter(h => /^H[1-3]$/.test(h.tagName) && !h.classList.contains('title') && DocHtml.headText(h)), jump = []; let lv = 0;
    for (const h of tops) { const n = +h.tagName[1]; if (n > lv + 1 && lv) jump.push({ b: h, to: lv + 1 }); lv = n > lv + 1 && lv ? lv + 1 : n; }
    add('jump', 'Heading size skipped', 'A heading 3 straight under a heading 1. The contents list looks odd.', jump.map(j => ({ b: j.b, s: 0, e: 1e9, go: () => ed.become(j.b, `h${j.to}`) })), 'Fix all');
    add('stop', 'Full stop after a heading', '', each(/(?<=[\p{L}\p{M})])\.\s*$/gu, '', (m, x) => x.head && !/[.!?]\s/.test(x.text.slice(0, m.index))), 'Remove');
    const empty = []; let run = [];
    for (const n of [...ed.el.children, null]) { if (n?.tagName === 'P' && !n.matches('.free,[data-pd]') && DocTrack.bare(n)) run.push(n); else { if (run.length > 1) for (const x of run.slice(1)) empty.push({ b: x, s: 0, e: 0, go: () => ed.away([x]) }); run = []; } }
    add('empty', 'Empty lines in a row', 'Use Space below, or a page break, so pages end where you want them.', empty, 'Leave one of each');
    const pics = [...ed.el.querySelectorAll('img')].filter(i => !i.alt.trim() && !i.closest('.td')).map(n => ({ b: n.closest(ed.LEAF), n }));
    add('alt', 'Pictures with no description', 'People who cannot see them hear the description instead. Tap the picture, then Describe.', pics);

    /* ---------- easier to follow ---------- */
    const long = list.filter(x => !x.box && !x.head).flatMap(x => ed.sentences(x.text).map(([s, e]) => [s, e, (x.text.slice(s, e).match(/[\p{L}\p{N}]\S*/gu) || []).length]).filter(([, , n]) => n > 40).map(([s, e, n]) => ({ b: x.b, s, e, say: `${n} words` })));
    add('long', 'Very long sentences', 'More than 40 words. Two shorter ones are easier to follow.', long.filter(h => !this.isGone(list, h)));
    const abbr = new Map(); for (const x of list) if (/\p{Ll}/u.test(x.text)) for (const m of x.text.matchAll(/(?<![\p{L}\p{N}&/-])[A-Z]{3,6}(?![\p{L}\p{N}&/-])/gu)) if (!this.KNOWN.has(m[0])) { const a = abbr.get(m[0]) || abbr.set(m[0], []).get(m[0]); a.push({ b: x.b, s: m.index, e: m.index + m[0].length }); }
    add('abbr', 'Short forms never explained', 'Write the full words once, with the short form in brackets after them.', [...abbr].filter(([w, h]) => h.length > 1 && !all.includes(`(${w})`) && !new RegExp(`\\b${w}\\s*\\(`).test(all)).map(([, h]) => h[0]));
    return out;
  },

  isGone(list, h) { const x = list.find(l => l.b === h.b); return Boolean(x?.gone.some(([s, e]) => h.s >= s && h.s < e)); },
  linked(x, o) { const p = x.f.at.find(q => o >= q.s && o < q.s + q.len), t = x.text; if (p?.n.parentElement?.closest('a,.xr')) return true; const s = t.lastIndexOf(' ', o) + 1, e = (t.indexOf(' ', o) + 1 || t.length + 1) - 1; return /@|:\/\/|www\.|\.(com|in|org|net|co|pdf|docx?)\b/i.test(t.slice(s, e)); },
  /** Which way a straight quote curls, from what stands before it. */
  quote(t, i) { const open = !i || /[\s([{\u2014\u2013-]/.test(t[i - 1]); return t[i] === '"' ? (open ? '“' : '”') : open && !/^\d0s/.test(t.slice(i + 1)) ? '‘' : '’'; },

  /** Puts some of them right: the last first, so the places of the others hold. */
  fix(ed, hits) {
    const by = new Map(); let n = 0;
    for (const h of hits) if (h.go || h.put !== undefined) { if (!by.has(h.b)) by.set(h.b, []); by.get(h.b).push(h); }
    for (const [b, l] of by) for (const h of l.sort((x, y) => (y.s || 0) - (x.s || 0))) {
      if (!ed.el.contains(b)) continue;
      if (h.go) { h.go(); n++; continue; }
      if (ed.page.track) { DocTrack.gone(DocTrack.pieces(b, h.s, h.e)); if (h.put) { const at = DocTrack.cut(b, ...DocTrack.place(b, h.e)), m = DocTrack.mark('ti', document); m.append(h.put); b.insertBefore(m, at); } DocTrack.tidy(b); }
      else { const nodes = DocTrack.pieces(b, h.s, h.e); if (!nodes.length) continue; nodes[0].nodeValue = h.put; for (const x of nodes.slice(1)) DocTrack.drop(x); if (!h.put && nodes[0].parentNode) DocTrack.drop(nodes[0]); b.normalize(); if (!b.childNodes.length) b.append(document.createElement('br')); }
      n++;
    }
    return n;
  },

  /* ================= tidying up ================= */
  /** Whole-document clean-ups. Each says how many places it would touch. */
  CHORES: [
    ['spaces', 'Extra spaces', 'Double spaces, and spaces at the ends of lines', true],
    ['empty', 'Empty lines', 'Every empty line. Space between paragraphs stays', true],
    ['wrap', 'Lines broken in the middle', 'Joined into whole paragraphs. Common in text from a PDF or an e-mail', false],
    ['breaks', 'Line breaks inside paragraphs', 'Each becomes a paragraph of its own', false],
    ['hand', 'Own sizes, fonts and colours', 'So the whole document has one look. Bold and italic stay', false],
    ['marks', 'Highlighting', '', false],
    ['links', 'Links', 'The words stay', false],
    ['pages', 'Page breaks put in by hand', '', false],
    ['quotes', 'Straight quote marks', 'Made curly', false]
  ],
  chore(ed, id, go) {
    const tops = [...ed.el.children], free = n => !n.matches('.free,.toc'), list = () => this.read(ed.el).filter(x => !x.b.closest('.free'));
    const swap = (re, put) => { const hits = list().flatMap(x => [...x.text.matchAll(re)].filter(m => !x.gone.some(([s, e]) => m.index < e && m.index + m[0].length > s) && !/_/.test(x.text.slice(Math.max(0, m.index - 1), m.index + m[0].length + 1))).map(m => ({ b: x.b, s: m.index, e: m.index + m[0].length, put: typeof put === 'function' ? put(m, x) : put }))); return go ? this.fix(ed, hits) : hits.length; };
    if (id === 'spaces') return swap(/(?<=\S) {2,}(?=\S)|^ +| +$/g, m => m.index && m.index + m[0].length < m.input.length ? ' ' : '');
    if (id === 'quotes') return swap(/["']/g, (m, x) => this.quote(x.text, m.index));
    if (id === 'empty') { const l = tops.filter(n => n.tagName === 'P' && free(n) && !n.hasAttribute('data-pd') && DocTrack.bare(n)); if (go) for (const n of l) ed.away([n]); return l.length; }
    if (id === 'pages') { const l = tops.filter(n => n.matches('hr.pb:not([data-pd])')); if (go) for (const n of l) ed.away([n]); return l.length; }
    if (id === 'links') { const l = [...ed.el.querySelectorAll('a[href]')]; if (go) for (const n of l) n.replaceWith(...n.childNodes); return l.length; }
    if (id === 'marks') { const l = [...ed.el.querySelectorAll('span')].filter(n => n.style.backgroundColor); if (go) for (const n of l) { n.style.backgroundColor = ''; if (!n.getAttribute('style')) n.removeAttribute('style'); if (!n.attributes.length) n.replaceWith(...n.childNodes); } return l.length; }
    if (id === 'hand') { const l = [...ed.el.querySelectorAll('h1,h2,h3,p,li,blockquote')].filter(n => !n.closest('.free') && (/font-|color|line-height|margin/.test(n.getAttribute('style') || '') || [...n.querySelectorAll('span[style]')].some(s => (s.style.fontSize || s.style.fontFamily || s.style.color) && !s.closest('.shp,.eq')))); if (go) ed.plainly(l); return l.length; }
    // The next two change where paragraphs end, which is not something to mark word by word.
    if (id === 'breaks') {
      const l = tops.filter(n => n.tagName === 'P' && free(n) && !n.querySelector('.ti,.td') && /\n/.test(DocTrack.flat(n).text));
      if (go) for (const p of l) { for (let k = 0; k < 400; k++) { const f = DocTrack.flat(p), i = f.text.indexOf('\n'); if (i < 0) break; const q = p.cloneNode(false), after = DocTrack.cut(p, ...DocTrack.place(p, i, f)); const head = []; for (let c = p.firstChild; c && c !== after; c = c.nextSibling) head.push(c); q.append(...head); p.before(q); if (DocTrack.bare(q)) q.innerHTML = '<br>'; const br = DocTrack.flat(p).at[0]?.n; if (br?.nodeName === 'BR') DocTrack.drop(br); else break; } if (!p.childNodes.length) p.innerHTML = '<br>'; }
      return l.length;
    }
    if (id === 'wrap') {
      const text = tops.filter(n => n.tagName === 'P' && free(n) && !n.matches('.subtitle,.caption')).map(n => DocTrack.flat(n).text.trim().length).filter(Boolean).sort((a, b) => a - b), full = (text[Math.floor(text.length * .8)] || 0) * .7;
      let n = 0;
      for (let p = ed.el.firstElementChild; p; p = p.nextElementSibling) {
        if (p.tagName !== 'P' || !free(p) || p.matches('.subtitle,.caption') || p.querySelector('.ti,.td')) continue;
        for (let q = p.nextElementSibling; q?.tagName === 'P' && free(q) && !q.matches('.subtitle,.caption') && !q.querySelector('.ti,.td'); q = p.nextElementSibling) {
          const a = DocTrack.flat(p).text.trimEnd(), b = DocTrack.flat(q).text.trim(), tail = a.split('\n').pop();
          if (!a || !b || /[.!?:;\u0964\u0965"”)]$/.test(a) || !/^[\p{Ll}\p{Lo}(,\d]/u.test(b) || tail.length < Math.min(full, 90) * .8 || p.style.textAlign !== q.style.textAlign) { if (!go) { p = q.previousElementSibling; } break; }
          n++; if (!go) { p = q; continue; }
          if (p.lastChild?.nodeName === 'BR') p.lastChild.remove();
          if (/[\p{Ll}]-$/u.test(a) && /^\p{Ll}/u.test(b)) { const h = DocTrack.pieces(p, a.length - 1, a.length)[0]; if (h) DocTrack.drop(h); } else if (!/\s$/.test(DocTrack.flat(p).text)) p.append(' ');
          p.append(...q.childNodes); q.remove(); p.normalize();
        }
      }
      return n;
    }
    return 0;
  }
};

const DocCheckSheet = {
  quiet: new WeakMap(),

  open(ed) {
    ed.closePanel();
    const skip = this.quiet.get(ed.el) || new Set(), found = DocCheck.run(ed).filter(f => !skip.has(f.id));
    const said = ed.comments().length, edits = DocTrack.groups(ed.el).length, n = found.reduce((s, f) => s + Math.max(1, f.hits.length), 0);
    const cut = h => { if (h.n) return h.n.tagName === 'IMG' ? 'A picture' : esc(h.n.textContent); const t = DocTrack.flat(h.b).text, s = Math.max(0, h.s - 26), e = Math.min(h.e, h.s + 46); return `${s ? '…' : ''}${esc(t.slice(s, h.s))}<mark>${esc(t.slice(h.s, e).replace(/^ +$/, m => '\u00B7'.repeat(m.length))) || '&nbsp;'}</mark>${h.e > e ? '…' : esc(t.slice(e, e + 30))}`; };
    Sheet.open(`
      <h2 id="sheet-title">Check document</h2>
      <p class="sheet-sub">${n ? `${n} ${n === 1 ? 'place' : 'places'} worth a look.` : 'Nothing found. It was checked for blanks, slips in typing, mixed spelling, headings and long sentences.'}</p>
      <div class="ck-list">${found.map((f, i) => `
        <section class="ck" data-i="${i}"><header><b>${f.label}</b>${f.hits.length > 1 ? `<span>${f.hits.length}</span>` : ''}</header>${f.why ? `<p class="tiny">${esc(f.why)}</p>` : ''}
          <div class="ck-hits">${f.hits.slice(0, 3).map((h, k) => `<button type="button" data-k="${k}">${cut(h)}${h.say ? `<small>${h.say}</small>` : ''}</button>`).join('')}${f.hits.length > 3 ? `<button type="button" class="fl-link" data-all>Show all ${f.hits.length}</button>` : ''}</div>
          <div class="dp-row">${f.fix ? `<button type="button" class="dp-chip on" data-fix>${icon('i-check')}${f.fix}</button>` : ''}${f.open ? `<button type="button" class="dp-chip on" data-open>${f.open}</button>` : ''}<button type="button" class="dp-chip" data-skip>Ignore</button></div></section>`).join('')}</div>
      <p class="dp-label">Before you send it</p>
      <div class="ck-send">
        ${edits ? `<p class="tiny">${edits} tracked ${edits === 1 ? 'change is' : 'changes are'} still open. The PDF shows them as accepted; a Word file can show them.</p>` : ''}
        ${said ? `<p class="tiny">${said} ${said === 1 ? 'comment is' : 'comments are'} in this document. They are never in the PDF; a Word file can carry them.</p>` : ''}
        ${edits || said ? '' : '<p class="tiny">No comments and no open changes in it. Pictures carry no place or camera details.</p>'}
        <div class="ds-go">${edits || said ? '<button type="button" class="btn btn-ghost" id="ck-clean">Save a clean copy</button>' : ''}<button type="button" class="btn btn-primary" id="ck-send">Preview and save</button></div>
      </div>`);
    $('.ck-list').addEventListener('click', e => {
      const box = e.target.closest('.ck'), f = box && found[+box.dataset.i]; if (!f) return;
      if (e.target.closest('[data-all]')) { box.querySelector('.ck-hits').innerHTML = f.hits.slice(0, 200).map((h, k) => `<button type="button" data-k="${k}">${cut(h)}${h.say ? `<small>${h.say}</small>` : ''}</button>`).join(''); return; }
      if (e.target.closest('[data-skip]')) { skip.add(f.id); this.quiet.set(ed.el, skip); return this.again(ed); }
      if (e.target.closest('[data-open]')) { Sheet.close(); return f.run(); }
      if (e.target.closest('[data-fix]')) { const k = DocCheck.fix(ed, f.hits); ed.range = null; ed.commit(); toast(`${k} put right. Undo brings ${k === 1 ? 'it' : 'them'} back`); return this.again(ed); }
      const b = e.target.closest('[data-k]'); if (b) this.show(ed, f.hits[+b.dataset.k]);
    });
    $('#ck-clean')?.addEventListener('click', () => this.cleanCopy(ed));
    $('#ck-send').addEventListener('click', () => ed.download());
  },
  again(ed) { const y = $('#sheet').scrollTop; this.open(ed); $('#sheet').scrollTop = y; },

  show(ed, h) {
    Sheet.close();
    if (!ed.el.contains(h.b || h.n)) return;
    const r = document.createRange();
    if (h.n) r.selectNode(h.n); else { const f = DocTrack.flat(h.b), end = Math.min(h.e, f.text.length); r.setStart(...DocTrack.place(h.b, h.s, f)); r.setEnd(...DocTrack.place(h.b, end, f)); if (r.collapsed) r.selectNodeContents(h.b); }
    ed.el.inputMode = 'none'; ed.focus(r); if (h.n?.tagName === 'IMG') { ed.pic = h.n; } ed.refresh();
    (h.n || h.b).scrollIntoView({ block: 'center' });
    $('.doc-resume')?.remove();
    const chip = document.createElement('button'); chip.type = 'button'; chip.className = 'doc-resume'; chip.innerHTML = `${icon('i-check')}Back to the check`;
    chip.addEventListener('click', () => { chip.remove(); this.open(ed); }); $('#editor-body .doc-status').before(chip);
  },

  async cleanCopy(ed) {
    const d = document.implementation.createHTMLDocument(''); d.body.innerHTML = ed.serialize(); DocTrack.final(d.body);
    for (const c of d.querySelectorAll('span.cm')) c.replaceWith(...c.childNodes);
    const name = `${$('#editor-title').value.trim() || 'Document'} (clean)`;
    await Storage.save({ name, kind: 'doc', bucket: 'recent', props: { page: { ...ed.page, track: false, final: undefined } } }, DocHtml.clean(d.body.innerHTML));
    await Workspace.reload(); App.refresh(); Sheet.close(); toast(`Saved "${name}", with no comments or marks`);
  },

  tidy(ed) {
    ed.closePanel();
    const n = Object.fromEntries(DocCheck.CHORES.map(([id]) => [id, DocCheck.chore(ed, id, false)])), on = new Set(DocCheck.CHORES.filter(([id, , , yes]) => yes && n[id]).map(c => c[0])), have = DocCheck.CHORES.filter(([id]) => n[id]);
    Sheet.open(`
      <h2 id="sheet-title">Clean up</h2>
      <p class="sheet-sub">${have.length ? 'Choose what to take out. It is one step, so one Undo brings it all back.' : 'There is nothing to clean up in this document.'}</p>
      <div class="cl-list">${have.map(([id, l, d]) => `<button type="button" class="rec" role="switch" aria-checked="${on.has(id)}" data-id="${id}"><span class="rec-body"><span class="t">${l} <em>${n[id]}</em></span>${d ? `<span class="d">${d}</span>` : ''}</span><span class="switch${on.has(id) ? ' on' : ''}"><i></i></span></button>`).join('')}</div>
      <div class="ds-go">${have.length ? '<button type="button" class="btn btn-primary" id="cl-go">Clean up</button>' : ''}<button type="button" class="btn btn-ghost" data-act="close-sheet">Close</button></div>`);
    $('.cl-list').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (!b) return; const id = b.dataset.id, yes = !on.has(id); if (yes) on.add(id); else on.delete(id); b.setAttribute('aria-checked', yes); b.querySelector('.switch').classList.toggle('on', yes); $('#cl-go').disabled = !on.size; });
    $('#cl-go')?.addEventListener('click', () => { let k = 0; for (const id of ['breaks', 'spaces', 'empty', 'wrap', 'hand', 'marks', 'links', 'pages', 'quotes']) if (on.has(id)) k += DocCheck.chore(ed, id, true); ed.range = null; Sheet.close(); ed.commit(); toast(`Cleaned up ${k} ${k === 1 ? 'place' : 'places'}. Undo brings ${k === 1 ? 'it' : 'them'} back`); });
  }
};
