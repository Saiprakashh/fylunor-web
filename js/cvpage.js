/* Fylunor — a resume as a page.
 *
 * A design is a few choices put together: how the page is divided, what stands
 * at the top, how headings, jobs and skills are shown, the letters and the
 * colour. Cv.page() turns what somebody typed and those choices into a Leaf.
 *
 * Nothing here rates a person: no bars for skills and no stars. A bar at 80%
 * means nothing to anybody, and the programs companies use cannot read it.
 */
const Cv = {
  /* What a resume can hold. kind: text, list (entries), tags, pairs. [English, Hindi, Telugu] */
  PARTS: {
    summary:    { kind: 'text',  icon: 'user', name: ['Summary', 'मेरे बारे में', 'నా గురించి'], say: 'A few lines about you' },
    experience: { kind: 'list',  icon: 'work', name: ['Experience', 'अनुभव', 'అనుభవం'], add: 'Add a job', a: ['role', 'Job'], b: ['org', 'Company and place'], say: 'What you did, one point on each line' },
    education:  { kind: 'list',  icon: 'book', name: ['Education', 'शिक्षा', 'విద్య'], add: 'Add a course', a: ['qualification', 'Course or class'], b: ['org', 'School, college or board'], say: 'Marks, subjects (you can leave this empty)' },
    skills:     { kind: 'tags',  icon: 'star', name: ['Skills', 'कौशल', 'నైపుణ్యాలు'], say: 'With commas between. For groups, one on each line: Tools: Excel, Tally' },
    projects:   { kind: 'list',  icon: 'pen',  name: ['Projects', 'प्रोजेक्ट', 'ప్రాజెక్టులు'], add: 'Add a project', a: ['title', 'Project'], b: ['org', 'For whom, or a link'], say: 'What it does and what you did, one point on each line' },
    certificates: { kind: 'list', icon: 'tick', name: ['Certificates', 'सर्टिफ़िकेट', 'సర్టిఫికెట్లు'], add: 'Add a certificate', a: ['title', 'Certificate'], b: ['org', 'Given by'], say: 'Number or detail (you can leave this empty)' },
    courses:    { kind: 'list',  icon: 'book', name: ['Training', 'प्रशिक्षण', 'శిక్షణ'], add: 'Add a training', a: ['title', 'Training or course'], b: ['org', 'Given by'], say: 'What it covered (you can leave this empty)' },
    languages:  { kind: 'pairs', icon: 'globe', name: ['Languages', 'भाषाएँ', 'భాషలు'], add: 'Add a language', a: ['name', 'Language'], b: ['level', 'How well'] },
    awards:     { kind: 'list',  icon: 'star', name: ['Awards', 'पुरस्कार', 'అవార్డులు'], add: 'Add an award', a: ['title', 'Award'], b: ['org', 'Given by'], say: 'What it was for (you can leave this empty)' },
    volunteering: { kind: 'list', icon: 'flag', name: ['Volunteering', 'सामाजिक कार्य', 'స్వచ్ఛంద సేవ'], add: 'Add volunteering', a: ['title', 'What you did'], b: ['org', 'With whom'], say: 'Points, one on each line' },
    publications: { kind: 'list', icon: 'book', name: ['Publications', 'प्रकाशन', 'ప్రచురణలు'], add: 'Add a publication', a: ['title', 'Title'], b: ['org', 'Journal, publisher or event'], say: 'Authors, link (you can leave this empty)' },
    interests:  { kind: 'tags',  icon: 'star', name: ['Interests', 'रुचियाँ', 'ఆసక్తులు'], say: 'With commas between' },
    personal:   { kind: 'pairs', icon: 'user', name: ['Personal details', 'व्यक्तिगत विवरण', 'వ్యక్తిగత వివరాలు'], add: 'Add a detail', a: ['name', 'What'], b: ['level', 'Detail'] },
    references: { kind: 'list',  icon: 'user', name: ['References', 'संदर्भ', 'రిఫరెన్సులు'], add: 'Add a person', a: ['title', 'Name'], b: ['org', 'Position and company'], say: 'Phone, email' },
    extra:      { kind: 'text',  icon: 'dot',  name: ['More', 'अन्य', 'ఇతర వివరాలు'], say: 'Anything else. Change the heading to what you need.' },
    declaration: { kind: 'text', icon: 'pen',  name: ['Declaration', 'घोषणा', 'ప్రకటన'], say: 'A line that what you wrote is true' }
  },
  ORDER: ['summary', 'experience', 'projects', 'education', 'skills', 'certificates', 'courses', 'awards', 'languages', 'volunteering', 'publications', 'interests', 'personal', 'references', 'extra', 'declaration'],
  /* What stands in the narrow column when a design has one. */
  NARROW: ['skills', 'languages', 'certificates', 'interests', 'personal', 'awards', 'references'],
  LANG: { en: 0, hi: 1, te: 2 },
  WORDS: { place: ['Place', 'स्थान', 'స్థలం'], date: ['Date', 'दिनांक', 'తేదీ'], sign: ['Signature', 'हस्ताक्षर', 'సంతకం'] },
  DECLARE: ['I declare that the information given above is true to the best of my knowledge.', 'मैं घोषणा करता/करती हूँ कि ऊपर दी गई जानकारी मेरी जानकारी के अनुसार सही है।', 'పైన ఇచ్చిన సమాచారం నాకు తెలిసినంతవరకు నిజమని ప్రకటిస్తున్నాను.'],

  blank(key) { const p = this.PARTS[key]; return p.kind === 'pairs' ? { name: '', level: '' } : { [p.a[0]]: '', org: '', period: '', detail: '' }; },
  empty() {
    return { v: 2, design: 'cv-plain', look: {}, lang: 'en', paper: 'a4', name: '', headline: '', email: '', phone: '', location: '', links: [], photo: '', summary: '', experience: [this.blank('experience')], education: [this.blank('education')], skills: '',
      projects: [], certificates: [], courses: [], languages: [], awards: [], volunteering: [], publications: [], interests: '', personal: [], references: [], extra: '', declaration: '', order: ['summary', 'experience', 'education', 'skills'], titles: {} };
  },

  /** Anything ever saved, in today's shape. */
  read(raw) {
    const base = this.empty(); if (!raw) return base;
    let d; try { d = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return base; }
    if (!d || typeof d !== 'object') return base;
    const out = { ...base, ...d }, str = v => typeof v === 'string' ? v : v === undefined || v === null ? '' : String(v);
    for (const k of ['name', 'headline', 'email', 'phone', 'location', 'photo', 'summary', 'skills', 'interests', 'extra', 'declaration']) out[k] = Array.isArray(out[k]) ? out[k].map(str).join(', ') : str(out[k]);
    out.links = (Array.isArray(d.links) ? d.links : []).map(l => ({ label: str(l?.label), url: str(l?.url) }));
    for (const [k, p] of Object.entries(this.PARTS)) if (p.kind === 'list' || p.kind === 'pairs') out[k] = (Array.isArray(d[k]) ? d[k] : base[k]).map(e => { const b = this.blank(k), o = { ...b, ...e }; for (const f in b) o[f] = str(o[f]); return o; });
    if (!/^data:image\/(png|jpe?g|webp);/i.test(out.photo)) out.photo = '';
    // Resumes made before there were designs had two layouts, and always these parts.
    if (d.v !== 2) { out.v = 2; out.design = 'cv-plain'; out.look = d.layout === 'compact' ? { gap: 'tight' } : {}; if (d.brand?.colour) out.look.own = d.brand.colour; delete out.layout; }
    out.order = [...new Set((Array.isArray(d.order) ? d.order : base.order).filter(k => this.PARTS[k]))];
    if (!Array.isArray(d.order)) for (const k of this.ORDER) if (!out.order.includes(k) && this.has(out, k)) out.order.push(k);
    out.look = out.look && typeof out.look === 'object' ? out.look : {}; out.titles = out.titles && typeof out.titles === 'object' ? out.titles : {};
    if (!(out.lang in this.LANG)) out.lang = 'en'; if (!Leaf.PAPERS[out.paper]) out.paper = 'a4';
    return out;
  },
  has(cv, k) { const v = cv[k]; return Array.isArray(v) ? v.some(e => Object.values(e).some(x => String(x).trim())) : Boolean(String(v || '').trim()); },
  title(cv, k) { return String(cv.titles?.[k] || '').trim() || this.PARTS[k].name[this.LANG[cv.lang] || 0]; },

  /* ================= the choices a design is made of ================= */
  LAYS: { one: 'One column', left: 'Narrow column on the left', right: 'Narrow column on the right', fill: 'Coloured column on the left', fillr: 'Coloured column on the right', rail: 'Headings on the left', card: 'In boxes' },
  HEADS: { left: 'On the left', center: 'In the middle', split: 'Name left, details right', band: 'Colour band', bandc: 'Colour band, middle', tint: 'Soft band', line: 'Thick line on top', frame: 'Name in a frame', mono: 'Your initials', rules: 'Between two lines', two: 'Two-colour name', corner: 'Coloured corner', wave: 'Curve on top', side: 'In the coloured column' },
  HDS: { rule: 'Line under', caps: 'Wide capitals', bar: 'Bar beside', fill: 'Filled', tint: 'Soft strip', mid: 'Line on both sides', over: 'Line above', icon: 'With an icon', plain: 'Large and plain', short: 'Short line under' },
  ENS: { right: 'Dates on the right', under: 'Dates under', left: 'Dates on the left', time: 'Timeline' },
  SKS: { text: 'In a line', chips: 'In outlines', soft: 'In soft boxes', cols: 'In columns' },
  GAPS: { tight: ['Tight', .8], normal: ['Normal', 1], loose: ['Roomy', 1.22] },
  SIZES: { s: ['Small', .92], m: ['Normal', 1], l: ['Large', 1.09] },
  MARGINS: { s: ['Narrow', .72], m: ['Normal', 1], l: ['Wide', 1.2] },
  SHAPES: { round: 'Round', soft: 'Soft corners', square: 'Square' },

  DESIGNS: [],                    // { id, name, lay, head, hd, en, sk, font, top (font of name and headings), col, photo }
  design(id) { return this.byId?.get(id) || (this.byId = new Map(this.DESIGNS.map(d => [d.id, d]))).get(id) || this.DESIGNS[0]; },
  /** The design with this person's own changes on it. */
  dress(cv) {
    const d = this.design(cv.design), l = cv.look || {}, pick = (k, set) => l[k] in set ? l[k] : d[k];
    const c = Leaf.COLOURS[l.col] || Leaf.COLOURS[d.col] || Leaf.COLOURS.teal, own = DocHtml.hex(l.own);
    return { ...d, lay: pick('lay', this.LAYS), head: pick('head', this.HEADS), hd: pick('hd', this.HDS), en: pick('en', this.ENS), sk: pick('sk', this.SKS), font: DocHtml.FONTS[l.font] ? l.font : d.font, top: DocHtml.FONTS[l.top] ? l.top : l.font && DocHtml.FONTS[l.font] && !l.top ? (d.top === d.font ? l.font : d.top) : d.top,
      ink: own || c[1], tint: own ? this.mix(own, .1) : c[2], gap: (this.GAPS[l.gap] || this.GAPS.normal)[1], z: (this.SIZES[l.size] || this.SIZES.m)[1], margin: (this.MARGINS[l.margin] || this.MARGINS.m)[1], shape: this.SHAPES[l.shape] ? l.shape : d.shape || 'round' };
  },
  /** A colour let down with white. */
  mix(hex, k) { const n = parseInt(hex.slice(1), 16); return `#${[n >> 16, n >> 8 & 255, n & 255].map(v => Math.round(255 - (255 - v) * k).toString(16).padStart(2, '0')).join('')}`; },
  /** White or black, whichever reads on it. */
  on(hex) { const n = parseInt(hex.slice(1), 16), l = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, y = .2126 * l(n >> 16) + .7152 * l(n >> 8 & 255) + .0722 * l(n & 255); return 1.05 / (y + .05) >= (y + .05) / .05 ? '#ffffff' : '#111111'; },

  /* Words with a [blank] in them. On screen a blank is marked, so none is sent by mistake. */
  t(s, seen) { const x = esc(String(s ?? '')); return seen === 'mark' ? x.replace(/\[([^\]\n]{1,60})\]/g, '<span data-blank="$1">[$1]</span>') : seen === 'clean' ? x.replace(/\[([^\]\n]{1,60})\]/g, '$1') : x; },
  href(url) { const u = String(url || '').trim(); return /^(https?:\/\/|mailto:|tel:)/i.test(u) ? u : /^[\w-]+(\.[\w-]+)+/.test(u) ? `https://${u}` : ''; },

  /**
   * The Leaf for a resume. seen: 'mark' colours the blanks (while writing),
   * 'clean' takes their brackets off (a small picture), '' leaves them.
   */
  page(cv, { seen = '', one = false, zoom = 0 } = {}) {
    const d = this.dress(cv), T = s => this.t(s, seen), W = Leaf.PAPERS[cv.paper]?.[1] || 595, inSide = d.head === 'side' && /fill/.test(d.lay);
    if (d.head === 'side' && !inSide) d.head = 'left';
    const split = ['left', 'right', 'fill', 'fillr'].includes(d.lay), keys = cv.order.filter(k => this.PARTS[k] && this.has(cv, k)), narrow = split ? keys.filter(k => this.NARROW.includes(k)) : [];
    const mx = Math.round((d.lay === 'card' ? 36 : 46) * d.margin), hasPhoto = cv.photo || seen === 'clean' && d.photo;
    const photo = hasPhoto ? cv.photo ? `<img class="ph ${d.shape}" src="${esc(cv.photo)}" alt="">` : `<div class="ph ${d.shape} none"><svg viewBox="0 0 60 60" preserveAspectRatio="none"><path d="M30 13a11 11 0 1 0 .01 0zM9 60a21 21 0 0 1 42 0z"/></svg></div>` : '';

    /* ---------- parts ---------- */
    const head = (k, first) => {
      const w = T(this.title(cv, k)), ic = d.hd === 'icon' ? `<i class="hi">${Leaf.icon(this.PARTS[k].icon)}</i>` : '';
      return `<div class="h h-${d.hd}${first ? ' h0' : ''}" data-k data-part="${k}">${d.hd === 'mid' ? `<i class="ln"></i><b>${w}</b><i class="ln"></i>` : `${ic}<b>${w}</b>${d.hd === 'short' ? '<i class="sh"></i>' : ''}`}</div>`;
    };
    const lines = s => String(s || '').split('\n').map(x => x.trim().replace(/^[•*–-]\s+/, '')).filter(Boolean);
    const entry = (k, e, thin, i) => {
      const p = this.PARTS[k], title = String(e[p.a[0]]).trim(), org = String(e.org).trim(), when = String(e.period).trim(), pts = lines(e.detail), en = thin ? 'under' : d.en, out = [];
      if (!title && !org && !when && !pts.length) return out;
      const dt = when ? `<span class="dt">${T(when)}</span>` : '', attrs = `data-part="${k}" data-i="${i}"`, name = title || org, sub = title ? org : '';
      const orgx = sub ? (/^https?:|^www\./i.test(sub) ? `<a href="${esc(this.href(sub))}">${T(sub)}</a>` : T(sub)) : '', hold = pts.length ? ' data-k' : '';
      if (en === 'left') out.push(`<div class="e el"${hold} ${attrs}><div class="dc">${dt}</div><div class="ec"><b class="ti">${T(name)}</b>${sub ? `<div class="og">${orgx}</div>` : ''}</div></div>`);
      else if (en === 'time') out.push(`<div class="e et"${hold} ${attrs}><i class="nd"></i><div class="e1"><b class="ti">${T(name)}</b>${dt}</div>${sub ? `<div class="og">${orgx}</div>` : ''}</div>`);
      else if (en === 'under') out.push(`<div class="e"${hold} ${attrs}><b class="ti">${T(name)}</b>${sub || when ? `<div class="og">${orgx}${sub && when ? '<span class="sp">·</span>' : ''}${dt}</div>` : ''}</div>`);
      else out.push(`<div class="e"${hold} ${attrs}><div class="e1"><b class="ti">${T(name)}</b>${dt}</div>${sub ? `<div class="og">${orgx}</div>` : ''}</div>`);
      const plain = k === 'references' || pts.length === 1 && k !== 'experience' && k !== 'projects', cls = en === 'left' ? ' el' : en === 'time' ? ' et' : '';
      pts.forEach((x, n) => out.push(plain ? `<div class="li no${cls}" ${attrs}>${en === 'left' ? '<div class="dc"></div>' : ''}<div class="ec">${T(x)}</div></div>` : `<div class="li${cls}${n === pts.length - 1 ? ' z' : ''}"${pts.length > 2 && n === pts.length - 2 ? ' data-k' : ''} ${attrs}>${en === 'left' ? '<div class="dc"></div>' : ''}<i class="bu"></i><div class="ec">${T(x)}</div></div>`));
      return out;
    };
    const tags = (k, thin) => {
      const at = `data-part="${k}"`, rows = String(cv[k]).split('\n').map(x => x.trim()).filter(Boolean), group = rows.filter(r => /^[^,:]{2,34}:\s*\S/.test(r)), cut = s => s.split(/[,;•]/).map(x => x.trim()).filter(Boolean);
      const show = list => d.sk === 'text' ? thin ? list.map(x => `<div class="sl">${T(x)}</div>`).join('') : `<div class="st">${list.map(T).join('<span class="sp">·</span>')}</div>`
        : d.sk === 'cols' ? `<div class="sc${thin ? ' thin' : ''}">${list.map(x => `<div class="sl"><i class="bu"></i><span>${T(x)}</span></div>`).join('')}</div>` : `<div class="ch ch-${d.sk}">${list.map(x => `<span>${T(x)}</span>`).join('')}</div>`;
      if (group.length && group.length >= rows.length / 2) return rows.map(r => { const m = /^([^,:]{2,34}):\s*(.+)$/.exec(r); return m ? `<div class="sg" ${at}>${thin || d.sk !== 'text' ? `<b>${T(m[1])}</b>${show(cut(m[2]))}` : `<div><b>${T(m[1])}:</b> ${T(m[2])}</div>`}</div>` : `<div class="sg" ${at}>${show(cut(r))}</div>`; });
      return [`<div class="sg" ${at}>${show(rows.flatMap(cut))}</div>`];
    };
    const part = (k, thin, first) => {
      const p = this.PARTS[k], out = []; let body;
      if (p.kind === 'text') {
        const ps = String(cv[k]).split('\n').map(x => x.trim()).filter(Boolean), pts = ps.length > 1 && ps.every(x => /^[•*–-]\s+/.test(x));
        body = ps.flatMap(x => this.chunks(x)).map(x => pts ? `<div class="li" data-part="${k}"><i class="bu"></i><div class="ec">${T(x.replace(/^[•*–-]\s+/, ''))}</div></div>` : `<div class="p" data-part="${k}">${T(x)}</div>`);
        if (k === 'declaration') { const w = n => this.WORDS[n][this.LANG[cv.lang] || 0]; body[body.length - 1] = body.at(-1).replace('data-part', 'data-k data-part'); body.push(`<div class="sn" data-part="${k}"><div><div>${w('place')}:</div><div>${w('date')}:</div></div><div class="sr"><i class="ln"></i><div>${T(cv.name) || w('sign')}</div></div></div>`); }
      } else if (p.kind === 'tags') body = tags(k, thin);
      else if (p.kind === 'pairs') { const list = cv[k].filter(e => e.name.trim() || e.level.trim()); body = [`<div class="pr${thin ? ' thin' : k === 'personal' ? ' two' : ' run'}" data-part="${k}">${list.map(e => `<div><b>${T(e.name)}</b>${e.level ? `<span>${T(e.level)}</span>` : ''}</div>`).join('')}</div>`]; }
      else body = cv[k].flatMap((e, i) => entry(k, e, thin, i));
      if (d.lay === 'rail' && !thin) return body.map((b, i) => `<div class="rl${i ? '' : ' r0'}${first && !i ? ' h0' : ''}"${/^<div class="[^"]*" data-k/.test(b) ? ' data-k' : ''} data-part="${k}"><div class="rh">${i ? '' : `<div class="h h-${d.hd}">${d.hd === 'icon' ? `<i class="hi">${Leaf.icon(p.icon)}</i>` : ''}<b>${T(this.title(cv, k))}</b></div>`}</div><div class="rb">${b}</div></div>`);
      if (d.lay === 'card') return [`<div class="cd" data-part="${k}">${head(k, true)}${body.join('')}</div>`];
      out.push(head(k, first), ...body); return out;
    };
    const all = (list, thin) => list.flatMap((k, i) => part(k, thin, !i));

    /* ---------- the top ---------- */
    const contact = [cv.phone && ['phone', cv.phone, `tel:${cv.phone.replace(/[^\d+]/g, '')}`], cv.email && ['mail', cv.email, `mailto:${cv.email.trim()}`], cv.location && ['pin', cv.location, ''], ...cv.links.filter(l => l.url || l.label).map(l => ['link', l.label || l.url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''), this.href(l.url)])].filter(Boolean);
    const item = ([ic, w, to], icons) => { const x = `${icons ? Leaf.icon(ic) : ''}<span>${T(w)}</span>`; return to && !/[[\]"<>\s]/.test(to) ? `<a class="ci" href="${esc(to)}">${x}</a>` : `<span class="ci">${x}</span>`; };
    const icons = d.icons !== false, row = contact.length ? `<div class="ct" data-part="about">${contact.map(c => item(c, icons)).join(icons ? '' : '<span class="sp">·</span>')}</div>` : '', stack = contact.length ? `<div class="ct up" data-part="about">${contact.map(c => item(c, icons)).join('')}</div>` : '';
    const nm = String(cv.name).trim(), parts = nm.split(/\s+/), initials = parts.filter(Boolean).map(x => [...x.replace(/^\[/, '')][0]).filter((x, i, a) => !i || i === a.length - 1).join('').toUpperCase();
    const hole = /^\[[^\]]*\]$/.test(nm), two = s => hole ? T(`[${s.replace(/[[\]]/g, '')}]`) : T(s);
    const name = nm ? `<h1 class="nm" data-part="about">${d.head === 'two' && parts.length > 1 ? `<span class="n1">${two(parts.slice(0, -1).join(' '))}</span> <span class="n2">${two(parts.at(-1))}</span>` : T(nm)}</h1>` : '', line = cv.headline.trim() ? `<div class="hl" data-part="about">${T(cv.headline)}</div>` : '';
    let first = '', sideTop = [];
    if (inSide) { sideTop = [`<div class="st0">${photo || (d.mono && initials ? `<div class="mg"><b>${esc(initials)}</b></div>` : '')}${name}${line}</div>`, stack ? `<div class="sc0">${stack}</div>` : ''].filter(Boolean); }
    else {
      const names = `<div class="ns">${name}${line}${d.head === 'split' ? '' : row}</div>`, mono = d.head === 'mono' && initials ? `<div class="mg"><b>${esc(initials)}</b></div>` : '';
      first = d.head === 'split' ? `${photo}${names}${stack}` : d.head === 'frame' ? `${photo}<div class="ns"><div class="fr">${name}${line}</div>${row}</div>` : `${mono}${names}${photo}`;
    }
    const deco = {
      corner: '<svg class="co" viewBox="0 0 100 100" preserveAspectRatio="none"><path class="c2" d="M20 0H100V78Z"/><path class="c1" d="M52 0H100V48Z"/></svg>',
      wave: '<svg class="wv" viewBox="0 0 600 40" preserveAspectRatio="none"><path class="c2" d="M0 0H600V22C480 44 380 2 220 24C120 38 50 34 0 26Z"/><path class="c1" d="M0 0H600V12C470 34 370 -6 210 15C110 28 50 24 0 16Z"/></svg>',
      line: '<i class="tl"></i>'
    }[d.head] || '';
    const side = split ? [...sideTop, ...all(narrow, true)] : null, wideSide = d.lay.startsWith('fill');
    const used = split && !narrow.length && !sideTop.length;
    return {
      paper: cv.paper, cls: `cv l-${used ? 'one' : d.lay} t-${d.head} s-${d.sk} n-${d.en}${photo ? ' has-ph' : ''}`, one, zoom, mb: 34, grow: (cv.look?.fill ?? true) && !cv.look?.gap ? [1.12, 2.3] : null, mt2: d.lay === 'card' ? 34 : 40, fonts: [d.font, d.top], page: d,
      vars: { '--f': DocHtml.FONTS[d.font].css.replace(/"/g, "'"), '--ft': DocHtml.FONTS[d.top].css.replace(/"/g, "'"), '--a': d.ink, '--s': d.tint, '--on': this.on(d.ink), '--ink': '#1b2224', '--q': '#525d60', '--rule': this.mix(d.ink, .34), '--z': d.z, '--g': d.gap, '--mx': `calc(${mx}*var(--u))`, '--sw': `calc(${Math.round(W * (wideSide ? .335 : .3))}*var(--u))` },
      first, main: all(keys.filter(k => !narrow.includes(k)), false), side: used ? null : side, over: page1 => `${wideSide && !used ? '<i class="sb"></i>' : ''}${page1 ? deco : ''}`,
      foot: (n, of) => of > 1 && n > 1 ? `<span>${T(nm)}</span><span>${n} / ${of}</span>` : ''
    };
  },
  /** A very long paragraph in pieces that can fall on two pages. */
  chunks(s) { if (s.length < 1400) return [s]; const out = ['']; for (const x of s.match(/[^.।!?]+[.।!?]*\s*/g) || [s]) { if (out.at(-1).length + x.length > 700 && out.at(-1)) out.push(''); out[out.length - 1] += x; } return out; },

  /** The same words as a document, for Word and for changing anything by hand. */
  html(cv) {
    const d = this.dress(cv), e = s => esc(String(s ?? '').trim()), ink = d.ink, out = [];
    out.push(`<h1 class="title">${e(cv.name) || 'Resume'}</h1>`); if (cv.headline.trim()) out.push(`<p class="subtitle">${e(cv.headline)}</p>`);
    const c = [cv.phone, cv.email, cv.location, ...cv.links.map(l => l.label && l.url ? `${l.label}: ${l.url}` : l.url || l.label)].filter(x => String(x).trim()); if (c.length) out.push(`<p>${c.map(e).join(' &nbsp;|&nbsp; ')}</p>`);
    for (const k of cv.order) {
      if (!this.has(cv, k)) continue; const p = this.PARTS[k]; out.push(`<h2>${e(this.title(cv, k))}</h2>`);
      if (p.kind === 'text' || p.kind === 'tags') for (const x of String(cv[k]).split('\n').filter(x => x.trim())) out.push(`<p>${e(x)}</p>`);
      else if (p.kind === 'pairs') out.push(...cv[k].filter(x => x.name || x.level).map(x => `<p><b>${e(x.name)}</b>${x.level ? `: ${e(x.level)}` : ''}</p>`));
      else for (const x of cv[k]) { const t = [x[p.a[0]], x.org].filter(v => String(v).trim()).map(e); if (!t.length && !x.detail.trim()) continue; out.push(`<p><b>${t[0] || ''}</b>${t[1] ? `, ${t[1]}` : ''}${x.period.trim() ? ` <span style="color:#5b6b69">(${e(x.period)})</span>` : ''}</p>`); const pts = x.detail.split('\n').map(v => v.trim().replace(/^[•*–-]\s+/, '')).filter(Boolean); if (pts.length) out.push(`<ul>${pts.map(v => `<li>${e(v)}</li>`).join('')}</ul>`); }
    }
    return { content: DocHtml.clean(out.join('')), page: { font: d.font, size: cv.paper === 'letter' ? 'letter' : 'a4', margin: 'narrow', type: { title: { size: 24, color: ink, font: d.top }, h2: { size: 13.5, color: ink, font: d.top }, p: { size: 10.5 }, li: { size: 10.5 } } } };
  },

  /** Only the words, for an application form or a message. */
  plain(cv) {
    const out = [cv.name, cv.headline, [cv.phone, cv.email, cv.location].filter(Boolean).join(' | '), ...cv.links.map(l => [l.label, l.url].filter(Boolean).join(': '))].filter(x => String(x).trim());
    for (const k of cv.order) {
      if (!this.has(cv, k)) continue; const p = this.PARTS[k]; out.push('', this.title(cv, k).toUpperCase());
      if (typeof cv[k] === 'string') out.push(cv[k].trim());
      else for (const x of cv[k]) if (p.kind === 'pairs') { if (x.name || x.level) out.push([x.name, x.level].filter(Boolean).join(': ')); } else { const h = [x[p.a[0]], x.org, x.period].filter(v => String(v).trim()).join(', '); if (h) out.push(h); out.push(...x.detail.split('\n').filter(v => v.trim()).map(v => `- ${v.trim().replace(/^[•*–-]\s+/, '')}`)); }
    }
    return out.join('\n');
  }
};

Leaf.add(`
.cv .lf-top { display: flex; align-items: center; gap: 16u; padding: calc(38*var(--u)*var(--g)) var(--mx) 0; }
.cv .ns { flex: 1; min-width: 0; }
.cv .nm { font-family: var(--ft); font-weight: 700; font-size: calc(25t*var(--z)); line-height: 1.16; color: var(--a); }
.cv .hl { font-size: calc(11.5t*var(--z)); color: var(--q); margin-top: 2u; }
.cv .ct { display: flex; flex-wrap: wrap; gap: 2.5u 11u; margin-top: 6u; font-size: calc(8.8t*var(--z)); color: var(--q); }
.cv .ct.up { flex-direction: column; margin: 0; gap: 4u; }
.cv .ci { display: flex; align-items: center; gap: 4u; min-width: 0; }
.cv .ci span { min-width: 0; overflow-wrap: anywhere; }
.cv .ic { width: 9u; height: 9u; flex: none; color: var(--a); }
.cv .sp { padding: 0 4u; color: var(--q); }
.cv .ph { flex: none; width: 74u; height: 74u; object-fit: cover; object-position: 50% 25%; background: var(--s); }
.cv .ph.round { border-radius: 50%; } .cv .ph.soft { border-radius: 9u; }
.cv .ph.none { overflow: hidden; } .cv .ph.none svg { width: 100%; height: 100%; } .cv .ph.none path { fill: var(--rule); }
.cv .mg { flex: none; width: 54u; height: 54u; border-radius: 50%; background: var(--a); color: var(--on); display: grid; place-items: center; font-family: var(--ft); font-size: 20t; line-height: 1; }
.cv .lf-main { padding: calc(14*var(--u)*var(--g)) var(--mx) 0; }

/* headings */
.cv .h { padding: calc(13*var(--u)*var(--g)) 0 calc(5*var(--u)*var(--g)); display: flex; align-items: center; gap: 7u; font-family: var(--ft); font-size: calc(11.5t*var(--z)); line-height: 1.25; color: var(--a); }
.cv .h.h0 { padding-top: 0; }
.cv .h b { font-weight: 700; }
.cv .h-rule b { flex: 1; border-bottom: .9u solid var(--rule); padding-bottom: 3u; }
.cv .h-caps b { text-transform: uppercase; letter-spacing: .085em; font-size: calc(9.6t*var(--z)); }
.cv .h-bar b { border-left: 3.2u solid var(--a); padding-left: 7u; }
.cv .h-fill b { flex: 1; background: var(--a); color: var(--on); padding: 3u 8u; font-size: calc(10.5t*var(--z)); }
.cv .h-tint b { flex: 1; background: var(--s); padding: 3.5u 8u; border-radius: 3u; }
.cv .h-mid b { text-transform: uppercase; letter-spacing: .08em; font-size: calc(9.8t*var(--z)); } .cv .ln { flex: 1; height: .8u; background: var(--rule); }
.cv .h-over b { flex: 1; border-top: 1.5u solid var(--a); padding-top: 4u; }
.cv .h-plain b { font-size: calc(14t*var(--z)); }
.cv .h-short { flex-direction: column; align-items: flex-start; gap: 3u; } .cv .sh { width: 26u; height: 2u; background: var(--a); }
.cv .hi { flex: none; width: 17u; height: 17u; border-radius: 50%; background: var(--a); display: grid; place-items: center; } .cv .hi .ic { width: 9.5u; height: 9.5u; color: var(--on); }

/* entries */
.cv .e { padding-top: calc(3*var(--u)*var(--g)); } .cv .li + .e, .cv .e + .e { padding-top: calc(8*var(--u)*var(--g)); }
.cv .h + .e { padding-top: 0; }
.cv .e1 { display: flex; justify-content: space-between; align-items: baseline; gap: 12u; }
.cv .ti { font-weight: 700; font-size: calc(10.6t*var(--z)); min-width: 0; }
.cv .dt { flex: none; font-size: calc(8.9t*var(--z)); color: var(--q); max-width: 48%; }
.cv .og { color: var(--a); font-size: calc(9.8t*var(--z)); } .cv .og .dt { color: var(--q); }
.cv .li { display: flex; gap: 7u; padding: calc(1.8*var(--u)*var(--g)) 0 0 2u; } .cv .li.no { padding-left: 0; }
.cv .bu { flex: none; width: 3u; height: 3u; border-radius: 50%; background: var(--a); margin-top: 5.5u; }
.cv .ec { flex: 1; min-width: 0; }
.cv .el { display: flex; gap: 12u; } .cv .dc { flex: none; width: 84u; } .cv .el .dt { max-width: none; } .cv .li.el { gap: 7u; padding-left: 0; } .cv .li.el .dc { width: 89u; } .cv .li.el.no .dc { width: 89u; }
.cv .et { position: relative; padding-left: 16u; border-left: 1.2u solid var(--rule); margin-left: 4u; } .cv .li.et { padding-left: 16u; }
.cv .nd { position: absolute; left: -4.2u; top: calc(4*var(--u) + 3*var(--u)*var(--g)); width: 7.2u; height: 7.2u; border-radius: 50%; background: var(--a); }
.cv .li + .e.et .nd, .cv .e + .e.et .nd { top: calc(4*var(--u) + 8*var(--u)*var(--g)); } .cv .h + .e.et .nd { top: 4u; }
.cv .p + .p { padding-top: 4u; }

/* skills, languages, details */
.cv .sg + .sg { padding-top: 5u; } .cv .sg b { font-weight: 700; }
.cv .ch { display: flex; flex-wrap: wrap; gap: 4.5u; padding-top: 1u; } .cv .ch span { padding: 1.6u 7u; border-radius: 9u; font-size: calc(9t*var(--z)); }
.cv .ch-chips span { border: .8u solid var(--rule); } .cv .ch-soft span { background: var(--s); border-radius: 3u; color: var(--ink); }
.cv .sc { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1u 12u; } .cv .sc.thin { grid-template-columns: minmax(0, 1fr); } .cv .sc .sl { display: flex; gap: 6u; }
.cv .sl { padding: .8u 0; }
.cv .pr > div { display: flex; gap: 8u; padding: .8u 0; } .cv .pr b { font-weight: 700; } .cv .pr span { color: var(--q); }
.cv .pr.run { display: flex; flex-wrap: wrap; gap: 1u 22u; } .cv .pr.two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 18u; } .cv .pr.two b { width: 40%; flex: none; }
.cv .pr.thin > div { flex-direction: column; gap: 0; padding: 1.4u 0; } .cv .pr.thin span { font-size: calc(9t*var(--z)); }
.cv .sn { display: flex; justify-content: space-between; align-items: flex-end; padding-top: 22u; } .cv .sr { width: 150u; text-align: center; } .cv .sr .ln { display: block; height: .8u; margin-bottom: 3u; background: var(--q); }

/* how the page is divided */
.cv:is(.l-left, .l-right, .l-fill, .l-fillr) .lf-cols { display: flex; align-items: flex-start; }
.cv:is(.l-left, .l-right, .l-fill, .l-fillr) .lf-main { flex: 1; min-width: 0; }
.cv .lf-side { flex: none; width: var(--sw); font-size: calc(9.4t*var(--z)); padding-top: calc(14*var(--u)*var(--g)); }
.cv.is-next :is(.lf-main, .lf-side) { padding-top: 38u; }
.cv.l-left .lf-side { order: -1; padding-left: var(--mx); } .cv.l-left .lf-main { padding-left: 24u; }
.cv.l-right .lf-side { padding-right: var(--mx); } .cv.l-right .lf-main { padding-right: 24u; }
.cv.l-fill .lf-side { order: -1; padding-left: 22u; padding-right: 18u; } .cv.l-fill .lf-main { padding-left: 24u; padding-right: calc(var(--mx)*.72); }
.cv.l-fillr .lf-side { padding-left: 18u; padding-right: 22u; } .cv.l-fillr .lf-main { padding-right: 24u; padding-left: calc(var(--mx)*.86); }
.cv .sb { position: absolute; top: 0; bottom: 0; left: 0; width: var(--sw); background: var(--s); } .cv.l-fillr .sb { left: auto; right: 0; }
.cv .lf-side .h-rule b { padding-bottom: 2u; } .cv .lf-side .e1 { display: block; } .cv .lf-side .e1 .dt { display: block; } .cv .lf-side .h-plain b { font-size: calc(12.5t*var(--z)); }
.cv.l-rail .rl { display: flex; gap: 16u; } .cv.l-rail .rh { flex: none; width: 104u; } .cv.l-rail .rb { flex: 1; min-width: 0; }
.cv.l-rail .rl.r0 { padding-top: calc(12*var(--u)*var(--g)); } .cv.l-rail .rl.h0 { padding-top: 0; } .cv.l-rail .rh .h { padding: 0; } .cv.l-rail .rl.r0 .e { padding-top: 0; } .cv.l-rail .rl:not(.r0) .e { padding-top: calc(8*var(--u)*var(--g)); }
.cv.l-rail .rl.r0 .rb { border-top: .8u solid var(--rule); padding-top: 5u; } .cv.l-rail .rl.r0 .rh { border-top: .8u solid var(--a); padding-top: 5u; } .cv.l-rail .nd { top: 4u !important; } .cv.l-rail .rl:not(.r0) .e .nd { top: calc(4*var(--u) + 8*var(--u)*var(--g)) !important; }
.cv.l-card .cd { border: .8u solid var(--rule); border-radius: 7u; padding: calc(10*var(--u)*var(--g)) 13u; margin-bottom: calc(9*var(--u)*var(--g)); } .cv.l-card .cd .h + .e { padding-top: 0; }

/* the coloured column carries the name */
.cv.t-side .lf-side { padding-top: 0; } .cv.t-side .lf-main { padding-top: 38u; }
.cv.t-side .sb { background: var(--a); } .cv.t-side .lf-side { color: var(--on); --q: var(--on); }
.cv.t-side .lf-side :is(.nm, .h, .og, .ic, .og .dt) { color: var(--on); } .cv.t-side .lf-side .bu, .cv.t-side .lf-side .sh { background: var(--on); }
.cv.t-side .lf-side { --rule: var(--on); } .cv.t-side .lf-side .h-tint b, .cv.t-side .lf-side .h-fill b { background: rgba(255,255,255,.16); color: var(--on); } .cv.t-side .lf-side .h-bar b { border-color: var(--on); } .cv.t-side .lf-side .h-over b { border-color: var(--on); }
.cv.t-side .lf-side .hi { background: var(--on); } .cv.t-side .lf-side .hi .ic { color: var(--a); } .cv.t-side .lf-side .ch-soft span { background: rgba(255,255,255,.16); color: var(--on); }
.cv.t-side .st0 { padding-top: 34u; } .cv.t-side .st0 .ph { width: 92u; height: 92u; margin-bottom: 12u; } .cv.t-side .st0 .ph.none { background: rgba(255,255,255,.18); } .cv.t-side .st0 .mg { background: var(--on); color: var(--a); margin-bottom: 12u; }
.cv.t-side .nm { font-size: calc(21t*var(--z)); } .cv.t-side .sc0 { padding: 10u 0 14u; } .cv.t-side .ph.none path { fill: rgba(255,255,255,.55); }

/* tops */
.cv.t-center .lf-top { text-align: center; flex-direction: column-reverse; gap: 9u; } .cv:is(.t-center, .t-rules, .t-bandc, .t-frame) .ct { justify-content: center; } .cv.t-center .ns { width: 100%; }
.cv.t-split .lf-top { align-items: center; } .cv.t-split .ct.up { flex: none; max-width: 42%; padding-left: 14u; border-left: 1.4u solid var(--rule); }
.cv:is(.t-band, .t-bandc, .t-tint) .lf-top { padding-top: 28u; padding-bottom: 22u; }
.cv:is(.t-band, .t-bandc) .lf-top { background: var(--a); color: var(--on); --q: var(--on); } .cv:is(.t-band, .t-bandc) .lf-top :is(.nm, .ic) { color: var(--on); } .cv:is(.t-band, .t-bandc) .ph.none { background: rgba(255,255,255,.2); } .cv:is(.t-band, .t-bandc) .ph.none path { fill: rgba(255,255,255,.6); }
.cv.t-bandc .lf-top { text-align: center; flex-direction: column-reverse; gap: 9u; } .cv.t-bandc .ns { width: 100%; }
.cv:is(.l-fill, .l-fillr):is(.t-left, .t-two, .t-mono, .t-center) .lf-top { background: #fff; padding-bottom: 16u; } .cv.t-tint .lf-top { background: var(--s); } .cv.t-tint .ph.none { background: #fff; }
.cv.t-line .tl { position: absolute; left: 0; right: 0; top: 0; height: 10u; background: var(--a); }
.cv.t-frame .lf-top { text-align: center; flex-direction: column; gap: 9u; } .cv.t-frame .ns { width: 100%; } .cv.t-frame .fr { border: 1.3u solid var(--a); padding: 11u 14u 12u; }
.cv.t-rules .lf-top { text-align: center; flex-direction: column-reverse; gap: 9u; } .cv.t-rules .ns { width: 100%; } .cv.t-rules .nm { border-top: 1.3u solid var(--a); border-bottom: 1.3u solid var(--a); padding: 6u 0 7u; } .cv.t-rules .hl { margin-top: 6u; }
.cv.t-two .n1 { font-weight: 400; color: var(--ink); } .cv.t-two .n2 { color: var(--a); } .cv.t-two .nm { font-size: calc(29t*var(--z)); }
.cv .co { position: absolute; right: 0; top: 0; width: 150u; height: 104u; } .cv .wv { position: absolute; left: 0; top: 0; width: 100%; height: 38u; } .cv .c1 { fill: var(--a); } .cv .c2 { fill: var(--rule); }
.cv:is(.l-fill, .l-fillr):not(.t-side) .lf-side .ch-soft span { background: #fff; } .cv.l-fill .lf-foot { left: calc(var(--sw) + 24*var(--u)); } .cv.l-fillr .lf-foot { right: calc(var(--sw) + 24*var(--u)); }
.cv.t-corner .lf-top { padding-right: 150u; } .cv.t-corner .ph { order: -1; } .cv.t-wave .lf-top { padding-top: 54u; }
.cv.l-card .lf-top { padding-bottom: 2u; } .cv:is(.t-band, .t-bandc, .t-tint).l-card .lf-top { padding-bottom: 22u; }
`);
