/* Fylunor — reads the short way the ready-made pages are written in.
 *
 * js/libletters*.js, js/libreports*.js and js/libpapers*.js hold six hundred of
 * them. Each file says at its top how a page is written. Here a page becomes
 * the same HTML the editor makes, but only when somebody looks at it: building
 * all of them at the start would make the app slow to open.
 */
const Starts = {
  ALL: [],
  /* Shelves take turns with colours and table designs, so that a screen full of
     them can be told apart. A card, a sign or a certificate has its own. */
  COLOURS: ['teal', 'navy', 'purple', 'blue', 'red', 'orange', 'grey'],
  DESIGNS: ['soft', 'head', 'bands', 'lines'],
  OWN: {
    'Certificates': ['georgia', ['band', 'notch', 'ribbon', 'leaf', 'double', 'bold'], ['navy', 'teal', 'red', 'orange', 'purple']],
    'Cards and invitations': ['garamond', ['leaf', 'notch', 'double', 'ribbon'], ['red', 'purple', 'teal', 'orange', 'navy']],
    'Signs, posters and notices': ['poppins', ['bold', 'line'], ['red', 'navy', 'teal', 'purple', 'orange']]
  },

  /* Who a letter goes to: [the address, how it begins]. A named person is
     "sincerely", an office is "faithfully". */
  TO: {
    bank: ['The Branch Manager<br>[Bank name]<br>[Branch address]'],
    head: ['The Principal<br>[School or college name]'],
    boss: ['[Manager name]<br>[Company name]', '[Manager name]'],
    hr: ['The HR Manager<br>[Company name]'],
    office: ['The Officer in Charge<br>[Office name]<br>[Office address]'],
    care: ['The Customer Care Manager<br>[Company complained about]<br>[Their address]'],
    society: ['The Secretary<br>[Society name]'],
    owner: ['[Landlord name]<br>[Landlord address]', '[Landlord name]'],
    staff: ['[Employee name]<br>[Employee position]', '[Employee name]'],
    client: ['[Customer name]<br>[Customer address]', '[Customer name]'],
    vendor: ['[Supplier name]<br>[Supplier address]', '[Supplier name]'],
    ins: ['The Claims Manager<br>[Insurance company]<br>[Their address]'],
    police: ['The Station House Officer<br>[Police station]'],
    who: ['', 'To whomsoever it may concern,'],
    friend: ['', '[Their name]']
  },

  /* The same as DocDesign.COLOURS, which is read later than this is. */
  PAINTS: {
    teal: ['', '#0b6157', '#e6f2ef'], navy: ['', '#1f3a5f', '#e8eef6'], blue: ['', '#1d5fa8', '#e6f0fa'], purple: ['', '#5b3a9e', '#f0ebfa'],
    red: ['', '#9f2a2a', '#fbebea'], orange: ['', '#a85a0a', '#fdf0e1'], grey: ['', '#3f4b49', '#eef1f0']
  },

  letters(shelf, text) { this.read('letter', shelf, text); },
  reports(shelf, text) { this.read('report', shelf, text); },
  papers(shelf, text) { this.read('paper', shelf, text); },

  read(kind, shelf, text) {
    const mark = { letter: 'l', report: 'r', paper: 't' }[kind];
    for (const part of text.split(/^@@ /m).slice(1)) {
      const nl = part.indexOf('\n'), head = part.slice(0, nl).split('|').map(s => s.trim()), body = part.slice(nl + 1).trimEnd();
      const [id, icon, label, detail, ...rest] = head;
      const e = { id: `${mark}-${id}`, kind: 'doc', shelf, group: shelf, of: kind, icon, label, detail, name: label };
      if (kind === 'letter') Object.assign(e, { to: rest[0], subject: rest[1] || '', flags: rest[2] || '' });
      else e.flags = rest[0] || '';
      let made = null;
      Object.defineProperty(e, 'content', { enumerable: true, get() { return made ??= kind === 'letter' ? Starts.letter(e, body) : Starts.page(e, body); } });
      if (kind !== 'letter') {
        const own = this.OWN[shelf], n = this.ALL.filter(x => x.shelf === shelf).length, nth = (this.SHELVES ||= []).includes(shelf) ? this.SHELVES.indexOf(shelf) : this.SHELVES.push(shelf) - 1;
        e.colour = own ? own[2][n % own[2].length] : this.COLOURS[nth % this.COLOURS.length];
        e.design = this.DESIGNS[nth % this.DESIGNS.length];
        [, e.ink, e.tint] = this.PAINTS[e.colour];
        e.page = this.paper(e, own, n);
      }
      e.text = body;                             // for the search box
      this.ALL.push(e);
    }
  },

  esc(t) { return t.replace(/&(?!\w+;)/g, '&amp;').replace(/</g, '&lt;'); },

  /* ================= letters ================= */
  letter(e, body) {
    const { p, list, LEGAL } = DOC_KIT, f = e.flags, x = t => this.esc(t);
    const known = this.TO[e.to], lines = known ? null : e.to.split(' / ').map(x);
    let to = known ? known[0] : lines.join('<br>'), hello = 'Dear Sir or Madam,', named = false;
    if (known?.[1]) { named = known[1][0] === '['; hello = named ? `Dear ${known[1]},` : known[1]; }
    else if (lines) {
      const one = lines[0];
      if (/^\[(Name of [^\]]*|[^\]]* name)\]$/.test(one)) { named = true; hello = `Dear ${one},`; }
      else if (/^Dear /.test(one)) { hello = `${one},`; to = ''; }
      else if (/^Parents of /.test(one)) hello = 'Dear parents,';
      else if (/^Parent of /.test(one)) hello = 'Dear parent,';
      else if (/^All /.test(one)) hello = 'Dear all,';
      else if (/^To /.test(one)) { hello = `${one},`; to = ''; }
    }
    const own = e.to === 'friend', firm = f.includes('f'), group = f.includes('g');
    const from = own ? '' : firm ? '[Company name]<br>[Company address]' : group ? '[Name of your group]<br>[Group address]' : '[Your name]<br>[Your address]';
    const bye = own ? (f.includes('l') ? 'With love,' : 'With best wishes,') : named || /^Dear (?!Sir)/.test(hello) ? 'Yours sincerely,' : 'Yours faithfully,';
    const sign = firm ? 'For [Company name]<br>[Signed by]<br>[Their position]' : group ? '[Signed by]<br>[Their position]' : own ? '[Your name]' : '[Your name]<br>[Your phone]';
    let out = (from ? p(from) : '') + p('[Date]') + (to ? p(to) : '') + (e.subject ? `<p><b>Subject: ${x(e.subject)}</b></p>` : '') + p(hello), points = [];
    const flush = () => { if (points.length) out += list('ul', points); points = []; };
    for (const line of body.split('\n')) {
      if (line.startsWith('- ')) points.push(x(line.slice(2)));
      else if (line.trim()) { flush(); out += p(x(line)); }
    }
    flush();
    return out + p(bye) + '<p><br></p>' + p(sign) + (f.includes('L') ? LEGAL : '');
  },

  /* ================= reports and templates ================= */
  /** The colour and the paper, the same every time for one shelf. */
  paper(e, own, n) {
    const f = e.flags, land = /\bland\b/.test(f), page = {};
    if (land) page.orient = 'landscape';
    if (own) page.font = own[0];
    if (/\bframe\b/.test(f)) page.border = { kind: own ? own[1][n % own[1].length] : 'double', colour: e.ink };
    if (e.of === 'paper') page.numbers = false;
    page.type = { title: { color: e.ink, size: 24 }, h2: { color: e.ink } };
    return page;
  },

  page(e, body) {
    const { list, signs, note, LEGAL } = DOC_KIT, say = e.say || (t => t), x = t => this.esc(say(t.trim())), out = [];
    // "Name = [Your name]" is two things to say, not one.
    const pair = t => { const s = t.trim(), end = / =$/.test(s) ? ' =' : ''; return s.slice(0, s.length - end.length).split(' = ').map(x).join(' = ') + end; };
    const lines = body.split('\n'), first = lines.find(l => l.trim()) || '';
    const parts = s => s.split(';').map(pair), empty = '<p><br></p>';
    let run = null;                              // a list still going on
    const flush = () => { if (run) { out.push(run.tag === 'todo' ? `<ul class="todo">${run.items.map(t => `<li>${t || '<br>'}</li>`).join('')}</ul>` : list(run.tag, run.items.map(t => t || '<br>'))); run = null; } };
    const item = (tag, t) => { if (run?.tag !== tag) { flush(); run = { tag, items: [] }; } run.items.push(t); };
    const title = t => `<h1 class="title">${t}</h1>`;
    const wants = !lines.some(l => /^T /.test(l)) && !/^(:|gap )/.test(first) && e.group !== 'Labels, covers and tags';
    if (wants) out.push(title(this.esc(e.label.trim())));

    for (const raw of lines) {
      const l = raw.trimEnd();
      if (!l.trim()) continue;
      let m;
      if (/^-( |$)/.test(l)) { item('ul', x(l.slice(1))); continue; }
      if (/^1\.( |$)/.test(l)) { item('ol', x(l.slice(2))); continue; }
      if ((m = /^\[\] ?(.*)$/.exec(l))) { item('todo', x(m[1])); continue; }
      flush();
      if (l.startsWith('T ')) out.push(title(x(l.slice(2))));
      else if (l.startsWith('S ')) out.push(`<p class="subtitle">${x(l.slice(2))}</p>`);
      else if (l.startsWith('## ')) out.push(...parts(l.slice(3)).map(h => `<h2>${h}</h2>${empty}`));
      else if (l.startsWith('# ')) out.push(`<h2>${x(l.slice(2))}</h2>`);
      else if (l.startsWith('~ ')) out.push(this.facts(parts(l.slice(2)), e));
      else if (l.startsWith('% ')) out.push(this.numbers(parts(l.slice(2)), e));
      else if (/^=/.test(l)) out.push(this.grid(l.slice(1), x, e));
      else if ((m = /^!(\w+) (.*)$/.exec(l))) out.push(this.tip(m[1], x(m[2]), e.lang));
      else if (l.startsWith('? ')) out.push(this.photos(parts(l.slice(2))));
      else if (l.startsWith('^ ')) out.push(signs(...parts(l.slice(2))));
      else if ((m = /^_ (\d+)$/.exec(l))) out.push(`<table data-ds="lines" data-dc="grey"><tbody>${'<tr><td><br></td></tr>'.repeat(+m[1])}</tbody></table>`);
      else if ((m = /^:([bc]?) (\d+) (.*)$/.exec(l))) {
        const t = `<span style="font-size:${m[2]}pt${m[1] === 'c' ? `;color:${e.ink}` : ''}">${x(m[3])}</span>`;
        out.push(`<p style="text-align:center;line-height:${{ hi: 1.35, te: 1.42 }[e.lang] || 1.2}">${m[1] ? `<b>${t}</b>` : t}</p>`);
      }
      else if ((m = /^gap (\d+)$/.exec(l))) out.push(`<p style="text-align:center;line-height:1;margin-bottom:0pt"><span style="font-size:${Math.max(5, Math.round(+m[1] * (e.lang === 'te' ? .55 : .8)))}pt">&nbsp;</span></p>`);
      else if (l === '+') out.push('<hr class="pb">');
      else if (l === 'hr') out.push('<hr>');
      else if (l === 'toc') out.push('<ol class="toc"></ol>');
      else if (l.startsWith('> ')) out.push(`<blockquote>${x(l.slice(2))}</blockquote>`);
      else out.push(`<p>${x(l)}</p>`);
    }
    flush();
    // A heading with nothing under it still needs a line to write on.
    let html = out.join('').replace(/(<h2>(?:(?!<\/h2>).)*<\/h2>)(?=<h2>|$)/g, `$1${empty}`);
    if (/\bL\b/.test(e.flags)) html += e.lang ? note(e.lang === 'hi' ? DOC_KIT.legalHi : DOC_KIT.legalTe) : LEGAL;
    return html;
  },

  /** Two by two when there are many, so a page is not spent on them. */
  facts(all, e) {
    const rows = all.map(s => { const i = s.indexOf(' = '); return i < 0 ? [s.replace(/ =$/, ''), ''] : [s.slice(0, i), s.slice(i + 3)]; });
    const four = rows.length > 3, use = [];
    if (four) for (let i = 0; i < rows.length; i += 2) use.push([...rows[i], ...(rows[i + 1] || ['', ''])]); else use.push(...rows);
    return `<table data-ds="lines" data-dc="${e.colour}"><colgroup>${(four ? e.lang === 'te' ? [25, 25, 25, 25] : [21, 29, 21, 29] : [32, 68]).map(w => `<col style="width:${w}%">`).join('')}</colgroup><tbody>${use.map(r =>
      `<tr>${r.map((c, i) => `<td>${i % 2 ? c || '<br>' : c ? `<b>${c}</b>` : '<br>'}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  },

  /** The few numbers that matter, large, over what they are. */
  numbers(all, e) {
    const cell = s => {
      const i = s.indexOf(' = '), label = i < 0 ? s : s.slice(0, i), v = i < 0 ? (/^\[/.test(s) ? '0' : `[${s}]`) : s.slice(i + 3);
      return `<td style="text-align:center;background-color:${e.tint}"><p style="text-align:center;margin-bottom:0pt"><b><span style="font-size:${e.lang === 'te' ? 12 : 15}pt;color:${e.ink}">${v}</span></b></p><p style="text-align:center">${label}</p></td>`;
    };
    return `<table class="plain"><tbody><tr>${all.map(cell).join('')}</tr></tbody></table>`;
  },

  /** Heads | rows | w widths | sum columns | h lines in an empty row */
  grid(spec, x, e) {
    const [heads, rows, ...more] = spec.split('|'), plain = heads.split(','), h = plain.map(x), said = rows.trim(), count = /^\d+$/.test(said);
    const opt = k => { const o = more.map(s => s.trim()).find(s => s.startsWith(`${k} `)); return o ? o.slice(k.length + 1).split(' ').map(Number) : []; };
    let w = opt('w'); const sum = opt('sum').map(n => n - 1), tall = opt('h')[0] || (count && said === '1' ? 3 : 1);
    const num = plain.map((t, i) => sum.includes(i) || /\(₹\)|\(%\)/.test(t) ? i : -1).filter(i => i > 0), gap = '<br>'.repeat(tall);
    const all = count ? Array.from({ length: +said }, () => h.map(() => '')) : said.split(';').map(r => { const two = r.split(' & '); return h.map((_, i) => !i ? x(two[0]) : two[1] && i === h.length / 2 ? x(two[1]) : ''); });   // "1 & 17": two halves side by side
    if (sum.length) all.push(h.map((_, i) => i ? '' : e.lang ? this.TONGUES[e.lang].total : 'Total'));
    if (e.lang) { const was = w.length ? w : h.map(() => 100 / h.length), now = this.roomy(was, h.map((t, i) => i ? t : [t, ...(e.lang === 'te' ? all.map(r => r[0]) : [])].join(' ')), e.page); if (now !== was) w = now; }
    const bare = h.every(t => !t);               // boxes to write in, with no headings
    const row = (r, tag, last) => `<tr>${r.map((c, i) => `<${tag}${num.includes(i) ? ' style="text-align:right"' : ''}${last && sum.includes(i) ? ' data-sum' : ''}>${c || (tag === 'td' && !last ? gap : '<br>')}</${tag}>`).join('')}</tr>`;
    return `<table data-ds="${e.design}" data-dc="${e.colour}">${w.length ? `<colgroup>${w.map(n => `<col style="width:${n}%">`).join('')}</colgroup>` : ''}<tbody>${bare ? '' : row(h, 'th')}${all.map((r, i) => row(r, 'td', sum.length && i === all.length - 1)).join('')}</tbody></table>`;
  },

  tip(kind, words, lang = 'en') {
    this.spare ||= document.implementation.createHTMLDocument('');
    const t = DocNote.make(kind, 'en', this.spare), td = t.querySelector('td');
    td.innerHTML = `<p><b>${DocNote.KINDS[kind][0]} ${DocNote.word(kind, lang)}:</b> ${words}</p>`;
    return t.outerHTML;
  },

  photos(names) {
    return `<table data-ds="frame" data-dc="grey"><tbody><tr>${names.map(() => `<td>${'<p style="text-align:center"><br></p>'.repeat(5)}</td>`).join('')}</tr><tr>${names.map(n =>
      `<td style="text-align:center">${n}</td>`).join('')}</tr></tbody></table>`;
  }
};
