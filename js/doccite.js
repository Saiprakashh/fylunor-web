/* Fylunor — sources, and the list of them.
 *
 * A mention of a source is one more span.xr, picked and deleted whole:
 *
 *   data-k="s" data-to="id" data-s="{…}" [data-p="45"] [data-w="in|y"]
 *        (Rao, 2020, p. 45)    in: Rao (2020, p. 45)    y: (2020, p. 45)
 *
 * and the list is ol.toc.refs[data-st] > li[data-to][data-s][data-keep], made
 * again from the mentions each time. It is an ol.toc so that everything which
 * leaves a contents list alone leaves this alone too.
 *
 * What is known about a source travels with every mention of it, as the words
 * of a footnote do. So a sentence copied to another document takes its source
 * along, and an older version of a file is never left without its sources.
 * The first copy in the document is the one that counts.
 *
 * What a mention and the list say is always worked out here, in one of five
 * styles. The words "and", "et al." and "p." follow the language of the source.
 */
const DocCite = {
  STYLES: {
    apa: { label: 'APA', note: 'Psychology, education, social science', word: ['\\APASixthEditionOfficeOnline.xsl', 'APA', '6'] },
    mla: { label: 'MLA', note: 'Languages and literature', word: ['\\MLASeventhEditionOfficeOnline.xsl', 'MLA', '7'] },
    harvard: { label: 'Harvard', note: 'Business and many universities', word: ['\\HarvardAnglia2008OfficeOnline.xsl', 'Harvard - Anglia', '2008'] },
    chicago: { label: 'Chicago', note: 'History and publishing', word: ['\\CHICAGO.XSL', 'Chicago', '16'] },
    ieee: { label: 'IEEE', note: 'Engineering and computing. Numbers, like [1]', word: ['\\IEEE2006OfficeOnline.xsl', 'IEEE', '2006'] }
  },
  /* What each kind of source has, in the order it is asked. */
  KINDS: {
    book: { label: 'Book', f: ['t', 'y', 'pb', 'pl', 'ed', 'url'], more: 3 },
    journal: { label: 'Journal article', f: ['t', 'j', 'y', 'v', 'n', 'pp', 'doi', 'url'], more: 6 },
    web: { label: 'Website', f: ['t', 'site', 'url', 'date', 'ac'], more: 5 },
    news: { label: 'News article', f: ['t', 'j', 'date', 'pp', 'url', 'ac'], more: 5 },
    chapter: { label: 'Chapter in a book', f: ['t', 'bt', 'e', 'y', 'pb', 'pp', 'pl', 'ed', 'doi', 'url'], more: 6 },
    report: { label: 'Report', f: ['t', 'y', 'pb', 'no', 'pl', 'url'], more: 4 },
    thesis: { label: 'Thesis', f: ['t', 'th', 'y', 'pb', 'pl', 'url'], more: 4 }
  },
  TEXT: { o: 300, t: 500, y: 12, m: 2, d: 2, ed: 40, pb: 200, pl: 120, bt: 500, j: 300, v: 40, n: 40, pp: 60, no: 60, site: 200, th: 6 },
  ID: /^[\p{L}\p{M}\w-]{1,80}$/u,
  HEAD: { en: 'References', hi: 'संदर्भ', te: 'మూలాలు' },
  WORDS: {
    en: { and: 'and', etal: 'et al.', p: 'p.', pp: 'pp.', nd: 'n.d.' },
    hi: { and: 'और', etal: 'एवं अन्य', p: 'पृ.', pp: 'पृ.', nd: 'n.d.' },
    te: { and: 'మరియు', etal: 'తదితరులు', p: 'పే.', pp: 'పే.', nd: 'n.d.' }
  },
  MONTHS: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  HANG: 24,                   // points: how far in the second line of an entry stands
  newId() { return `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`; },

  /* ================= one source ================= */
  /** One read from anywhere, or null when it says too little to be one. */
  tidy(x) {
    if (typeof x === 'string') try { x = JSON.parse(x); } catch { return null; }
    if (!x || typeof x !== 'object') return null;
    const s = { k: this.KINDS[x.k] ? x.k : 'book' }, line = (v, n) => String(v ?? '').replace(/[\u0000-\u001F\s]+/g, ' ').trim().slice(0, n);
    const people = v => (Array.isArray(v) ? v : []).slice(0, 60).map(p => Array.isArray(p) ? [line(p[0], 120), line(p[1], 120)] : ['', '']).filter(p => p[0] || p[1]);
    const a = people(x.a), e = people(x.e);
    if (a.length) s.a = a; if (e.length) s.e = e;
    for (const [k, n] of Object.entries(this.TEXT)) if (['string', 'number'].includes(typeof x[k]) && line(x[k], n)) s[k] = line(x[k], n);
    if (s.a) delete s.o;
    for (const [k, top] of [['m', 12], ['d', 31]]) if (s[k] && !(+s[k] >= 1 && +s[k] <= top)) delete s[k];
    if (!s.m) delete s.d;
    const url = this.url(x.url); if (url) s.url = url;
    const doi = line(x.doi, 300).replace(/^(https?:\/\/)?(dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, ''); if (/^10\.\S+$/.test(doi)) s.doi = doi;
    if (/^\d{4}-\d\d-\d\d$/.test(x.ac || '')) s.ac = x.ac;
    return s.t || s.a || s.o ? s : null;
  },
  /** A web address that can be opened, or ''. */
  url(v) {
    let t = String(v ?? '').trim().slice(0, 2000); if (!t || /\s/.test(t)) return '';
    if (!/^[a-z][a-z\d+.-]*:/i.test(t)) t = `https://${t}`;
    try { const u = new URL(t); return /^https?:$/.test(u.protocol) && /\.[^.]{2,}$/.test(u.hostname) ? t : ''; } catch { return ''; }
  },
  /** One in the text, read from anywhere. */
  from(n, doc) {
    const id = (n.getAttribute('data-to') || '').trim(), s = this.tidy(n.getAttribute('data-s')); if (!this.ID.test(id) || !s) return null;
    return this.make(id, s, { p: n.getAttribute('data-p'), w: n.getAttribute('data-w'), text: n.textContent }, doc);
  },
  make(id, s, { p = '', w = '', text = '' } = {}, doc = document) {
    const x = doc.createElement('span'); x.className = 'xr'; x.setAttribute('data-k', 's'); x.setAttribute('data-to', id); x.setAttribute('data-s', JSON.stringify(s));
    p = String(p || '').replace(/\s+/g, ' ').trim().slice(0, 40); if (p) x.setAttribute('data-p', p); if (/^(in|y)$/.test(w)) x.setAttribute('data-w', w);
    x.textContent = text.replace(/\s+/g, ' ').trim().slice(0, 600) || '(…)'; return x;
  },

  /* ================= names, dates and pages ================= */
  lang(s) { return DocRefs.lang([...(s.a || []).flat(), s.o, s.t].join(' ')); },
  w(s) { return this.WORDS[this.lang(s)]; },
  /** "Kavita S." as "K. S.". Indian letters have no such habit, so those names stay whole. */
  initials(given) {
    const g = given.trim(); if (/[\u0900-\u0D7F]/.test(g)) return g;
    const one = w => w.split('-').filter(Boolean).map(p => `${[...p][0].toUpperCase()}.`).join('-');
    return (/^[A-Z]{2,3}$/.test(g) ? [...g] : g.split(/[\s.]+/).filter(Boolean)).map(one).join(' ');
  },
  turned([f, g], short = true) { return f && g ? `${f}, ${short ? this.initials(g) : g}` : f || g; },   // Rao, K.
  plain([f, g], short = false) { return f && g ? `${short ? this.initials(g) : g} ${f}` : f || g; },    // K. Rao
  joined(list, and, comma = true) { return list.length < 2 ? list[0] || '' : `${list.slice(0, -1).join(', ')}${comma && list.length > 2 ? ',' : ''} ${and} ${list[list.length - 1]}`; },

  /** Who wrote it, as the list has it. '' when nobody is named. */
  authors(s, st) {
    if (!s.a) return s.o || '';
    const w = this.w(s), n = s.a.length, turn = st !== 'mla' && st !== 'chicago', t = s.a.map(p => this.turned(p, turn));
    if (st === 'apa') return n === 1 ? t[0] : n > 20 ? `${t.slice(0, 19).join(', ')}, . . . ${t[n - 1]}` : `${t.slice(0, -1).join(', ')}, & ${t[n - 1]}`;
    if (st === 'harvard') return this.joined(t, w.and, false);
    if (st === 'ieee') { const p = s.a.map(x => this.plain(x, true)); return n > 6 ? `${p[0]} ${w.etal}` : this.joined(p, w.and); }
    if (st === 'mla') return n === 1 ? t[0] : n > 2 ? `${t[0]}, ${w.etal}` : `${t[0]}, ${w.and} ${this.plain(s.a[1])}`;
    const all = [t[0], ...s.a.slice(1).map(p => this.plain(p))]; return n === 1 ? t[0] : n > 10 ? `${all.slice(0, 7).join(', ')}, ${w.etal}` : `${all.slice(0, -1).join(', ')}, ${w.and} ${all[n - 1]}`;
  },
  /** Who wrote it, as a sentence has it. */
  label(s, st, amp = false) {
    const w = this.w(s), f = (s.a || []).map(p => p[0] || p[1]);
    if (!f.length) return s.o || `“${this.shortTitle(s)}”`;
    if (f.length > ({ harvard: 3, chicago: 3 }[st] || 2)) return `${f[0]} ${w.etal}`;
    return this.joined(f, amp && st === 'apa' ? '&' : w.and, st === 'chicago');
  },
  shortTitle(s) { const w = (s.t || '').split(' '); return (w.length > 6 ? w.slice(0, 5).join(' ') : s.t || '').replace(/[\s:,;.–—-]+$/, ''); },
  range(p) { return p.replace(/(\S)\s*(?:--?|–|—)\s*(?=\S)/g, '$1–'); },
  /** "p. 5", "pp. 5–9"; what is no number is said as it is. */
  pages(s, p) { if (!p) return ''; const t = this.range(p.replace(/^(pp?|पृ|పే)\.\s*/i, '')), w = this.w(s); return /^[\divxlc]/i.test(t) && !/^[a-z]{3,}/i.test(t.replace(/^[ivxlc]+\b/i, '')) ? `${/[–,]/.test(t) ? w.pp : w.p} ${t}` : t; },
  when(s, y, m, d, how) {
    if (!m) return y || '';
    const l = this.lang(s); let name = this.MONTHS[m - 1];
    if (l !== 'en') { name = new Date(2024, m - 1, 1).toLocaleDateString(`${l}-IN`, { month: 'long' }); how = 'dmy'; }
    else if (/^(mla|ieee)$/.test(how) && name.length > 4) name = m === '9' || +m === 9 ? 'Sept.' : `${name.slice(0, 3)}.`;
    const day = d ? String(+d) : '';
    return (/^(dmy|mla)$/.test(how) ? [day, name, y] : [[name, day].filter(Boolean).join(' ') + (y && day ? ',' : ''), y]).filter(Boolean).join(' ');
  },
  seen(s, how) { const [y, m, d] = (s.ac || '').split('-'); return y ? this.when(s, y, +m, +d, how) : ''; },
  nth(v, tail) { const n = parseInt(v, 10); if (!/^\d+(st|nd|rd|th)?\.?$/i.test(v)) return v; return n === 1 ? '' : `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'} ${tail}`; },

  /* ================= how it is written ================= */
  /** One line of the list, as HTML. `x` = { yr, n, again }. */
  entry(s, st, x = {}) {
    const i = t => `<i>${esc(t)}</i>`, last = h => h.replace(/<[^>]+>/g, ''), dot = h => !h || /[.!?…।]["”’]?$/.test(last(h)) ? h : `${h}.`;
    const q = (t, end = '.') => t ? `“${esc(t)}${/[.!?…।]$/.test(t) ? '' : end}”` : '', q1 = t => t ? `‘${esc(t)}’` : '', list = (...v) => v.filter(Boolean).join(', '), say = (...v) => v.filter(Boolean).join(' ');
    const w = this.w(s), k = s.k, who = esc(x.again ? '---' : this.authors(s, st)), part = /^(journal|news|chapter)$/.test(k), link = s.doi ? `https://doi.org/${s.doi}` : s.url || '', at = link ? `<a href="${esc(link)}">${esc(link)}</a>` : '';
    const t = s.t || '', pp = s.pp ? this.range(s.pp) : '', eds = s.e || [], many = eds.length > 1, own = !s.o || s.o !== s.pb, pb = own ? s.pb || '' : '', yr = x.yr || s.y || '', place = esc([s.pl, pb].filter(Boolean).join(': '));
    const thesis = /^m/i.test(s.th || '') ? ['Master’s thesis', 'MA thesis', 'M.S. thesis'] : ['Doctoral dissertation', 'PhD diss.', 'Ph.D. dissertation'];

    if (st === 'apa') {
      const date = `(${s.y ? `${yr}${/^(web|news)$/.test(k) && s.m ? `, ${this.lang(s) === 'en' ? this.when(s, '', s.m, s.d, 'mdy') : this.when(s, '', s.m, s.d, 'dmy')}` : ''}` : yr || w.nd}).`;
      const notes = (...v) => { const b = v.filter(Boolean).join(', '); return b ? ` (${b})` : ''; }, ed = s.ed ? this.nth(s.ed, 'ed.') : '';
      const head = part ? esc(t) : i(t), title = !t ? '' : k === 'book' ? dot(head + notes(esc(ed))) : k === 'report' ? dot(head + notes(s.no ? `${/^\d/.test(s.no) ? 'Report No. ' : ''}${esc(s.no)}` : '')) : k === 'thesis' ? dot(`${head} ${link ? `[${thesis[0]}${s.pb ? `, ${esc(s.pb)}` : ''}]` : `[Unpublished ${thesis[0][0].toLowerCase()}${thesis[0].slice(1)}]`}`) : dot(head);
      let rest = '';
      if (k === 'book' || k === 'report') rest = dot(esc(pb));
      if (k === 'thesis') rest = link ? '' : dot(esc(s.pb || ''));
      if (k === 'journal') rest = dot(list(s.j && i(s.j), s.v || s.n ? `${s.v ? i(s.v) : ''}${s.n ? `(${esc(s.n)})` : ''}` : '', esc(pp)));
      if (k === 'news') rest = dot(list(s.j && i(s.j), pp && esc(this.pages(s, s.pp))));
      if (k === 'web') rest = s.site && s.site !== s.o ? dot(esc(s.site)) : '';
      if (k === 'chapter') rest = say(dot(`In ${eds.length ? `${esc(this.joined(eds.map(p => this.plain(p, true)), '&'))} (${many ? 'Eds.' : 'Ed.'}), ` : ''}${i(s.bt || '')}${notes(esc(ed), pp && esc(this.pages(s, s.pp)))}`), dot(esc(pb)));
      const got = at && k === 'web' && !s.y && s.ac ? `Retrieved ${this.seen(s, 'mdy')}, from ${at}` : at;
      return who ? say(dot(who), date, title, rest, got) : say(title, date, rest, got);
    }
    if (st === 'harvard') {
      const date = `(${yr || 'no date'})`, ed = s.ed ? this.nth(s.ed, 'edn.') : '', got = at ? `Available at: ${at}${s.ac ? ` (Accessed: ${this.seen(s, 'dmy')})` : ''}.` : '';
      const start = who ? `${who} ${date}` : '', name = part ? q1(t) : i(t), head = say(start, t && name, !who && date), page = pp && esc(this.pages(s, s.pp)), day = s.m ? this.when(s, '', s.m, s.d, 'dmy') : '';
      if (k === 'journal') return say(dot(list(head, s.j && i(s.j), s.v || s.n ? `${esc(s.v || '')}${s.n ? `(${esc(s.n)})` : ''}` : '', page)), got);
      if (k === 'news') return say(dot(list(head, s.j && i(s.j), day, page)), got);
      if (k === 'chapter') return say(dot(`${head}, in ${eds.length ? `${esc(this.joined(eds.map(p => this.turned(p)), w.and, false))} (${many ? 'eds' : 'ed.'}) ` : ''}${i(s.bt || '')}`), dot(esc(ed)), dot(list(place, page)), got);
      if (k === 'thesis') return say(dot(head), dot(/^m/i.test(s.th || '') ? 'Master’s thesis' : 'PhD thesis'), dot(esc(s.pb || '')), got);
      if (k === 'web') return say(dot(head), s.site && s.site !== s.o ? dot(esc(s.site)) : '', got);
      return say(dot(head), s.no ? dot(esc(/^\d/.test(s.no) ? `Report no. ${s.no}` : s.no)) : '', dot(esc(ed)), dot(place), got);
    }
    if (st === 'mla') {
      const ed = s.ed ? this.nth(s.ed, 'ed.') : '', page = pp && esc(this.pages(s, s.pp)), date = this.when(s, s.y, s.m, s.d, 'mla'), seen = k === 'web' && s.ac ? `Accessed ${this.seen(s, 'mla')}.` : '', start = who && dot(who);
      if (k === 'journal') return say(start, q(t), dot(list(s.j && i(s.j), s.v && `vol. ${esc(s.v)}`, s.n && `no. ${esc(s.n)}`, s.y, page, at)));
      if (k === 'news' || k === 'web') return say(start, q(t), dot(list((s.j || s.site) && i(s.j || s.site), date, page, at)), seen);
      if (k === 'chapter') return say(start, q(t), dot(list(s.bt && i(s.bt), eds.length && `edited by ${esc(eds.length > 2 ? `${this.plain(eds[0])} ${w.etal}` : this.joined(eds.map(p => this.plain(p)), w.and))}`, esc(ed), esc(pb), s.y, page, at)));
      if (k === 'thesis') return say(start, t && dot(i(t)), dot(s.y || ''), dot(list(esc(s.pb || ''), thesis[0] === 'Master’s thesis' ? 'MA thesis' : 'PhD dissertation', at)));
      return say(start, t && dot(i(t)), dot(list(esc(ed), s.no && esc(/^\d/.test(s.no) ? `Report no. ${s.no}` : s.no), esc(pb), s.y, at)));
    }
    if (st === 'chicago') {
      const ed = s.ed ? this.nth(s.ed, 'ed.') : '', start = who && dot(who), y = dot(yr || w.nd), name = k === 'book' || k === 'report' ? t && dot(i(t)) : q(t), day = s.m ? this.when(s, s.y, s.m, s.d, 'mdy') : '', web = at && dot(at);
      const head = who ? say(start, y, name) : say(name, y);
      if (k === 'journal') return say(head, dot(`${s.j ? i(s.j) : ''}${s.v ? ` ${esc(s.v)}` : ''}${s.n ? ` (${esc(s.n)})` : ''}${pp ? `: ${esc(pp)}` : ''}`), web);
      if (k === 'news') return say(head, dot(list(s.j && i(s.j), day)), web);
      if (k === 'web') return say(head, s.site && s.site !== s.o && dot(esc(s.site)), day ? dot(day) : s.ac && dot(`Accessed ${this.seen(s, 'mdy')}`), web);
      if (k === 'chapter') return say(head, dot(`In ${list(i(s.bt || ''), eds.length && `edited by ${esc(this.joined(eds.map(p => this.plain(p)), w.and))}`, esc(pp))}`), dot(esc(ed)), dot(place), web);
      if (k === 'thesis') return say(head, dot(list(thesis[1] === 'PhD diss.' ? 'PhD diss.' : 'Master’s thesis', esc(s.pb || ''))), web);
      return say(head, s.no && dot(esc(/^\d/.test(s.no) ? `Report no. ${s.no}` : s.no)), dot(esc(ed)), dot(place), web);
    }
    // IEEE
    const ed = s.ed ? this.nth(s.ed, 'ed.') : '', num = `[${x.n || 1}] `, date = this.when(s, s.y, s.m, s.d, 'ieee'), page = pp && `${/[–,]/.test(pp) ? 'pp.' : 'p.'} ${esc(pp)}`, web = s.doi ? `doi: <a href="${esc(link)}">${esc(s.doi)}</a>.` : at ? `${s.ac ? `Accessed: ${this.seen(s, 'ieee')}. ` : ''}[Online]. Available: ${at}` : '';
    const lead = who ? `${who}, ` : '', title = t ? q(t, ',') : '';
    if (k === 'journal') { const h = list(s.j && i(s.j), s.v && `vol. ${esc(s.v)}`, s.n && `no. ${esc(s.n)}`, page, s.y); return num + (s.doi ? say(`${lead}${title}`, list(h, web)) : say(`${lead}${title}`, dot(h), web)); }
    if (k === 'news') return num + say(`${lead}${title}`, dot(list(s.j && i(s.j), page, date)), web);
    if (k === 'web') return num + say(who && dot(who), q(t), s.site && s.site !== s.o && dot(esc(s.site)), !s.ac && date && dot(date), web);
    if (k === 'chapter') return num + say(`${lead}${title}`, dot(`in ${list(i(s.bt || ''), esc(ed), eds.length && `${esc(this.joined(eds.map(p => this.plain(p, true)), w.and))}, ${many ? 'Eds' : 'Ed'}`)}`), dot(list(place, s.y, page)), web);
    if (k === 'thesis') return num + say(`${lead}${title}`, dot(list(thesis[2], esc(s.pb || ''), esc(s.pl || ''), s.y)), web);
    if (k === 'report') return num + say(`${lead}${title}`, dot(list(esc(pb), esc(s.pl || ''), s.no && `${/^\d/.test(s.no) ? 'Rep. ' : ''}${esc(s.no)}`, s.y)), web);
    return num + say(dot(`${lead}${list(i(t), esc(ed))}`), dot(list(place, s.y)), web);
  },

  /** What a mention says: [opening, the middle, closing]. */
  said(s, st, { p = '', w = '' } = {}, x = {}) {
    const page = this.pages(s, p), year = x.yr || (s.y ? s.y : st === 'harvard' ? 'no date' : this.w(s).nd), bare = this.range(p), name = this.label(s, st), cut = (a, b) => a && b && st !== 'harvard' && /”$/.test(a) ? `${a.slice(0, -1)},” ${b}` : [a, b].filter(Boolean).join(', ');
    if (st === 'ieee') { const n = cut(x.n || 1, page); return w === 'in' ? [`${name} [`, n, ']'] : ['[', n, ']']; }
    if (st === 'mla') {
      const t = x.twin && (s.a || s.o) ? `, “${this.shortTitle(s)}”` : '';
      if (w === 'in') return bare || t ? [`${name} (`, [t.slice(2), bare].filter(Boolean).join(' '), ')'] : [name, '', ''];
      return ['(', w === 'y' && bare ? bare : [name + t, bare].filter(Boolean).join(' '), ')'];
    }
    const tail = st === 'chicago' ? cut(year, bare) : cut(year, page);
    if (w === 'in') return [`${name} (`, tail, ')'];
    if (w === 'y') return ['(', tail, ')'];
    return ['(', st === 'chicago' && s.y ? `${name} ${tail}` : cut(this.label(s, st, true), tail), ')'];
  },

  /* ================= the whole document ================= */
  HERE: '.xr[data-k="s"]',
  style(root, page) { const l = root.querySelector('ol.refs'); return [page?.cite, l?.getAttribute('data-st')].find(k => this.STYLES[k]) || 'apa'; },

  /** Every source in it, once: Map id -> { s, cited, keep }. Mentioned ones first, in the order they come. */
  sources(root) {
    const out = new Map(), read = n => { try { return JSON.parse(n.getAttribute('data-s')); } catch { return null; } };
    for (const n of root.querySelectorAll(this.HERE)) {
      const id = n.getAttribute('data-to'), gone = n.closest('.td'), have = out.get(id);
      if (have) { if (!gone && !have.cited) { out.delete(id); out.set(id, { ...have, cited: true }); } } else { const s = read(n); if (s) out.set(id, { s, cited: !gone, keep: false }); }
    }
    for (const n of root.querySelectorAll('ol.refs > li[data-to]')) {
      const id = n.getAttribute('data-to'), have = out.get(id), keep = n.hasAttribute('data-keep');
      if (have) have.keep ||= keep; else if (keep) { const s = read(n); if (s) out.set(id, { s, cited: false, keep }); }
    }
    return out;
  },

  /** The order of the list, with its numbers and letters: [{ id, s, x, keep, cited }]. */
  order(all, st) {
    const list = [...all].filter(([, v]) => v.cited || v.keep).map(([id, v]) => ({ id, ...v, x: {} }));
    if (st === 'ieee') { list.sort((a, b) => b.cited - a.cited); list.forEach((e, i) => { e.x.n = i + 1; }); return list; }
    this.by ||= new Intl.Collator('en', { sensitivity: 'base', numeric: true, ignorePunctuation: true });
    const bare = t => t.replace(/^(the|an?)\s+(?=\S)/i, '');
    for (const e of list) e.key = [this.authors(e.s, st) || bare(e.s.t || ''), e.s.y || '', bare(e.s.t || '')];
    list.sort((a, b) => this.by.compare(a.key[0], b.key[0]) || this.by.compare(a.key[1], b.key[1]) || this.by.compare(a.key[2], b.key[2]));
    const groups = new Map(), label = e => st === 'mla' ? this.label(e.s, st) : `${this.label(e.s, st)}|${e.s.y || ''}`;
    for (const e of list) groups.set(label(e), [...(groups.get(label(e)) || []), e]);
    for (const g of groups.values()) if (g.length > 1) g.forEach((e, i) => {
      if (st === 'mla') { e.x.twin = true; return; }
      const l = DocHtml.label(i + 1, 'la'), nd = st === 'harvard' ? 'no date' : this.w(e.s).nd; e.x.yr = e.s.y ? `${e.s.y}${l}` : `${nd}-${l}`;
    });
    if (st === 'mla') list.forEach((e, i) => { const was = list[i - 1]; if (was && e.s.a && this.authors(was.s, st) === this.authors(e.s, st)) e.x.again = true; });
    return list;
  },

  /** Every mention and the list made right. */
  sync(root, page = null) {
    const lists = [...root.querySelectorAll('ol.refs')], marks = [...root.querySelectorAll(this.HERE)];
    if (!lists.length && !marks.length) return [];
    const st = this.style(root, page), all = this.sources(root), list = this.order(all, st), by = new Map(list.map(e => [e.id, e])), put = (n, t) => { if (n.textContent !== t) n.textContent = t; };
    const live = marks.filter(n => !n.closest('.td')), text = new Map();
    for (const n of marks) {
      const id = n.getAttribute('data-to'), s = all.get(id)?.s; if (!s) continue;
      const j = JSON.stringify(s); if (n.getAttribute('data-s') !== j) n.setAttribute('data-s', j);
      text.set(n, this.said(s, st, { p: n.getAttribute('data-p') || '', w: n.getAttribute('data-w') || '' }, by.get(id)?.x));
    }
    // Side by side they share one pair of brackets: (Mehta, 2019; Rao, 2020).
    live.forEach((n, i) => {
      const was = live[i - 1], a = text.get(was), b = text.get(n); if (!a || !b || was.getAttribute('data-w') || n.getAttribute('data-w')) return;
      const gap = was.nextSibling === n ? '' : was.nextSibling?.nodeType === 3 && was.nextSibling.nextSibling === n ? was.nextSibling.nodeValue : null;
      if (gap === null || !/^[\s\u00A0]*$/.test(gap)) return;
      const sp = gap ? '' : ' ';
      if (st === 'ieee') a[2] = `],${sp}`; else { a[2] = `;${sp}`; b[0] = ''; }
    });
    for (const [n, t] of text) put(n, t.join(''));
    for (const o of lists) {
      if (o.getAttribute('data-st') !== st) o.setAttribute('data-st', st);
      const want = list.length ? list.map(e => [e, this.entry(e.s, st, e.x)]) : [[null, 'Sources you mention will be listed here']];
      const doc = o.ownerDocument;
      const made = want.map(([e, html]) => { const li = doc.createElement('li'); if (e) { li.setAttribute('data-to', e.id); li.setAttribute('data-s', JSON.stringify(e.s)); if (e.keep) li.setAttribute('data-keep', ''); } li.innerHTML = html; return li; });
      if (made.length !== o.children.length || made.some((li, i) => li.outerHTML !== o.children[i].outerHTML)) o.replaceChildren(...made);
    }
    return list;
  },

  /** A line of the list as words, for buttons and lists on the screen. */
  line(s, st) { const d = document.createElement('div'); d.innerHTML = this.entry(s, st, {}).replace(/^\[1\] /, ''); return d.textContent; },

  /* ================= kept to use again =================
     On this device, in the templates' store under a kind of their own, so they
     are in the backup with quick text. */
  async kept() { return ((await Storage.tx(['templates'], 'readonly', t => t.getAll())) || []).filter(t => t.kind === 'source').sort((a, b) => b.updatedAt - a.updatedAt).map(t => ({ id: t.id, s: this.tidy(t.content) })).filter(x => x.s); },
  async keep(id, s) {
    const was = await Storage.tx(['templates'], 'readonly', t => t.get(id)), now = Date.now();
    return Storage.tx(['templates'], 'readwrite', t => t.put({ id, kind: 'source', name: (s.t || s.o || this.label(s, 'apa')).slice(0, 200), content: JSON.stringify(s), createdAt: was?.createdAt || now, updatedAt: now }));
  },
  forget(id) { Saved.forgot(id); return Storage.tx(['templates'], 'readwrite', t => t.delete(id)); },

  /* ================= Word =================
     Word keeps its own sources in a small file inside the document, with a
     CITATION for each mention and a BIBLIOGRAPHY for the list. Written the same
     way, they go on working there: the style can be changed, the list updated. */
  NS: 'http://schemas.openxmlformats.org/officeDocument/2006/bibliography',
  TYPES: { book: 'Book', journal: 'JournalArticle', web: 'InternetSite', news: 'ArticleInAPeriodical', chapter: 'BookSection', report: 'Report', thesis: 'Report' },

  sourcesXml(list, st) {
    const x = t => Office.x(t), tag = (n, v) => v ? `<b:${n}>${x(v)}</b:${n}>` : '', people = l => `<b:NameList>${l.map(([f, g]) => `<b:Person>${tag('Last', f || g)}${f ? tag('First', g) : ''}</b:Person>`).join('')}</b:NameList>`;
    const guid = i => `{${[8, 4, 4, 4, 12].map((n, k) => [...Array(n)].map((_, j) => ((i * 7919 + k * 131 + j * 17 + 11) % 16).toString(16)).join('')).join('-').toUpperCase()}}`;
    const one = ({ id, s }, i) => {
      const [ay, am, ad] = (s.ac || '').split('-'), lone = s.k === 'web' || s.k === 'news';
      const who = (s.a ? `<b:Author>${people(s.a)}</b:Author>` : s.o ? `<b:Author><b:Corporate>${x(s.o)}</b:Corporate></b:Author>` : '') + (s.e ? `<b:Editor>${people(s.e)}</b:Editor>` : '');
      return `<b:Source><b:Tag>${x(id)}</b:Tag><b:SourceType>${this.TYPES[s.k]}</b:SourceType><b:Guid>${guid(i + 1)}</b:Guid>${who ? `<b:Author>${who}</b:Author>` : ''}${tag('Title', s.t)}` +
        `${tag('Year', s.y)}${lone && s.m ? tag('Month', this.MONTHS[s.m - 1]) + tag('Day', s.d) : ''}${tag('City', s.pl)}${tag('Publisher', s.pb)}${tag('Edition', s.ed)}${tag('BookTitle', s.bt)}` +
        `${s.k === 'journal' ? tag('JournalName', s.j) : tag('PeriodicalTitle', s.j)}${tag('Volume', s.v)}${tag('Issue', s.n)}${tag('Pages', s.pp)}${tag('InternetSiteTitle', s.site)}${tag('StandardNumber', s.no)}${tag('DOI', s.doi)}${tag('URL', s.url)}` +
        `${s.k === 'thesis' ? tag('ThesisType', /^m/i.test(s.th || '') ? 'Master’s thesis' : 'Doctoral dissertation') : ''}${ay ? tag('YearAccessed', ay) + tag('MonthAccessed', this.MONTHS[am - 1]) + tag('DayAccessed', String(+ad)) : ''}<b:RefOrder>${i + 1}</b:RefOrder></b:Source>`;
    };
    const [file, name, ver] = this.STYLES[st].word;
    return `<b:Sources SelectedStyle="${x(file)}" StyleName="${x(name)}" Version="${ver}" xmlns:b="${this.NS}" xmlns="${this.NS}">${list.map(one).join('')}</b:Sources>`;
  },

  /** Readies a copy of the document for Word: mentions that share brackets become one. Returns { list, st }, or null. */
  forWord(root, page) {
    const list = this.sync(root, page); if (!list.length) return null;
    const one = n => ({ id: n.getAttribute('data-to'), p: n.getAttribute('data-p') || '' });
    for (const n of [...root.querySelectorAll(this.HERE)]) {
      if (!n.isConnected && !n.parentNode) continue;
      const all = [one(n)]; let end = n;
      if (!n.getAttribute('data-w') && !n.closest('.td')) for (;;) {
        const gap = end.nextSibling?.nodeType === 3 && !end.nextSibling.nodeValue.replace(/[\s\u00A0]/g, '') ? end.nextSibling : null, next = (gap || end).nextSibling;
        if (next?.nodeType !== 1 || !next.matches(this.HERE) || next.getAttribute('data-w')) break;
        n.textContent += (gap ? ' ' : '') + next.textContent; all.push(one(next)); gap?.remove(); next.remove();
      }
      n.setAttribute('data-all', JSON.stringify(all));
    }
    return { list, st: this.style(root, page) };
  },
  /** { before, code, said } for one mention: "Rao " stays ordinary words, as Word has no way to say it. */
  wordField(n, st) {
    const all = JSON.parse(n.getAttribute('data-all') || '[]'), w = n.getAttribute('data-w'), t = n.textContent, num = st === 'ieee', q = p => /[\s"\\]/.test(p) ? `"${p.replace(/["\\]/g, '')}"` : p;
    const cut = w === 'in' ? t.search(num ? /\[[^[]*$/ : /\([^(]*$/) : 0;
    if (cut < 0) return { before: t };
    return { before: t.slice(0, cut), said: t.slice(cut), code: all.map((a, i) => `${i ? '\\m' : 'CITATION'} ${a.id}${a.p ? ` \\p ${q(a.p)}` : ''}${i ? '' : `${w && !num && !(st === 'mla' && !a.p) ? ' \\n \\t' : ''} \\l 1033`}`).join(' ') };
  },

  /** Word's own sources: { by: Map(tag -> source), st }, or null when they are in a style we do not write. */
  fromWord(root) {
    if (root?.localName !== 'Sources') return null;
    const file = `${root.getAttribute('SelectedStyle') || ''} ${root.getAttribute('StyleName') || ''}`, st = Object.keys(this.STYLES).find(k => new RegExp(`\\b${k}|\\\\${k}`, 'i').test(file)); if (!st) return null;
    const by = new Map(), kids = (e, n) => [...(e?.children || [])].filter(c => c.localName === n), kid = (e, n) => kids(e, n)[0], month = v => { const i = this.MONTHS.findIndex(m => m.slice(0, 3).toLowerCase() === String(v).trim().slice(0, 3).toLowerCase()); return i >= 0 ? i + 1 : +v || ''; };
    for (const e of kids(root, 'Source')) {
      const g = n => kid(e, n)?.textContent.trim() || '', type = g('SourceType'), id = g('Tag'); if (!this.ID.test(id)) continue;
      const people = n => kids(kid(kid(kid(e, 'Author'), n), 'NameList'), 'Person').map(p => [kid(p, 'Last')?.textContent || '', [kid(p, 'First')?.textContent, kid(p, 'Middle')?.textContent].filter(Boolean).join(' ')]);
      const k = type === 'Report' && g('ThesisType') ? 'thesis' : Object.keys(this.TYPES).find(x => this.TYPES[x] === type) || (/Internet/.test(type) ? 'web' : /Proceedings/.test(type) ? 'chapter' : 'book');
      const ya = g('YearAccessed'), ma = month(g('MonthAccessed')), da = g('DayAccessed'), two = v => String(v).padStart(2, '0');
      const s = this.tidy({ k, a: people('Author'), o: kid(kid(kid(e, 'Author'), 'Author'), 'Corporate')?.textContent, e: people(kid(kid(e, 'Author'), 'BookAuthor') && !kid(kid(e, 'Author'), 'Editor') ? 'BookAuthor' : 'Editor'), t: g('Title'), y: g('Year'), m: month(g('Month')), d: g('Day'), ed: g('Edition'), pb: g('Publisher') || g('Institution'), pl: g('City'),
        bt: g('BookTitle') || g('ConferenceName'), j: g('JournalName') || g('PeriodicalTitle'), v: g('Volume'), n: g('Issue'), pp: g('Pages'), no: g('StandardNumber'), site: g('InternetSiteTitle'), doi: g('DOI'), url: g('URL'), th: /master/i.test(g('ThesisType')) ? 'Master' : 'PhD', ac: ya && ma && da ? `${ya}-${two(ma)}-${two(da)}` : '' });
      if (s) { if (s.k !== 'thesis') delete s.th; by.set(id, s); }
    }
    return by.size ? { by, st } : null;
  },
  /** What a CITATION says, when all of it is something we can write: { cites: [{ id, p, w }] }. */
  readCode(code, src) {
    const t = code.match(/"[^"]*"|\S+/g) || []; if (!src || !/^citation$/i.test(t[0] || '')) return null;
    const out = []; let cur = null, w = '';
    for (let i = 1; i < t.length; i++) {
      const v = t[i], arg = () => (t[++i] || '').replace(/^"|"$/g, '');
      if (/^\\l$/i.test(v)) arg(); else if (/^\\p$/i.test(v) && cur) cur.p = arg(); else if (/^\\n$/i.test(v)) w = 'y'; else if (/^\\t$/i.test(v)) continue; else if (/^\\m$/i.test(v)) out.push(cur = { id: arg(), p: '' });
      else if (!cur && v[0] !== '\\') out.push(cur = { id: v, p: '' }); else return null;
    }
    return out.length && out.every(c => src.by.has(c.id)) && !(w && out.length > 1) ? { cites: out.map(c => ({ ...c, w })) } : null;
  },
  /** After a Word file is read: sources in its list that nothing mentions, and everything said our way. */
  arrive(html, src) {
    const d = document.implementation.createHTMLDocument(''); d.body.innerHTML = html;
    const list = d.body.querySelector('ol.refs'), used = new Set([...d.body.querySelectorAll(this.HERE)].map(n => n.getAttribute('data-to')));
    if (list) for (const [id, s] of src.by) if (!used.has(id)) { const li = d.createElement('li'); li.setAttribute('data-to', id); li.setAttribute('data-s', JSON.stringify(s)); li.setAttribute('data-keep', ''); list.append(li); }
    this.sync(d.body, { cite: src.st });
    return d.body.innerHTML;
  }
};
