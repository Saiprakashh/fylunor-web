/* Fylunor — resume studio.
 *
 * What is kept is the person's own words, in parts (see Cv.PARTS), and the
 * name of a design. Changing the design never touches a word.
 *
 * There is no score. Fylunor cannot see how a company sorts resumes, so a
 * number out of a hundred would be invented. The check names real things to
 * mend, and the comparison with a job advert only says which of its words are
 * not in the resume.
 */
const emptyResume = () => Cv.empty();
const parseResume = raw => Cv.read(raw);
async function resumeToPdf(cv) { return Leaf.pdf(Cv.page(Cv.read(cv)), { title: [cv.name, 'Resume'].filter(Boolean).join(', '), author: cv.name || '' }); }

EDITORS.resume = () => ({
  ...Studio.kit,
  title: 'Resume', kind: 'resume', ext: 'json', mime: 'application/json', firstSec: 'about',

  toolbar() {
    const t = (act, ic, label, v = '') => `<button class="etool pe-tool" type="button" data-sd="${act}"${v ? ` data-v="${v}" aria-expanded="false"` : ''}>${icon(ic)}<span>${label}</span></button>`, b = (act, ic, label) => `<button class="etool" type="button" data-sd="${act}" title="${label}" aria-label="${label}" disabled>${icon(ic)}</button>`;
    return `<div class="doc-panel" id="sd-panel" hidden></div><div class="doc-bar pe-bar sd-bar" role="toolbar" aria-label="Resume tools">
      <div class="dp-seg sd-views" role="tablist">${[['write', 'Write'], ['page', 'Page']].map(([v, l]) => `<button type="button" role="tab" data-sd="view" data-v="${v}">${l}</button>`).join('')}</div>
      ${b('undo', 'i-undo', 'Undo')}${b('redo', 'i-redo', 'Redo')}${t('gallery', 'i-template', 'Designs')}${t('panel', 'i-sparkle', 'Look', 'design')}${t('panel', 'i-tools', 'Help', 'help')}</div>`;
  },
  async mount(host, rec, content) {
    const raw = typeof content === 'string' ? content : content ? await content.text() : '';
    this.fresh = !raw; if (raw || !rec.id && content) this.view = 'page';
    this.begin(host, Cv.read(raw)); if (this.view === 'page') this.look2('page');
  },
  read: d => Cv.read(d),
  spec(seen) { return Cv.page(this.data, { seen }); },
  blank: k => k === 'links' ? { label: '', url: '' } : Cv.blank(k),
  author() { return this.data.name; },
  secOf(k) { return ['name', 'headline', 'email', 'phone', 'location', 'links', 'photo'].includes(k) ? 'about' : k; },
  firstOf(k) { return Cv.PARTS[k]?.a?.[0] || 'label'; },
  stripWords() { return !this.data.name?.trim() ? 'Start with your name' : this.pages > 1 ? `${this.pages} pages` : ''; },

  sections() {
    const d = this.data, f = Studio.f, out = [{ k: 'about', icon: 'i-user', title: 'Name and contact', note: d.name, html: () => `
      <div class="sd-photo">${d.photo ? `<img src="${esc(d.photo)}" alt="Your photo">` : `<span>${icon('i-user')}</span>`}<div>${Studio.btn('photo', 'i-image', d.photo ? 'Another photo' : 'Add a photo')}${d.photo ? Studio.btn('nophoto', '', 'Take it off') : '<small>Only if the job asks for one.</small>'}</div></div>
      <div class="inv-grid">${f('Full name', 'name', d.name, { wide: 1 })}${f('Job, in a few words', 'headline', d.headline, { wide: 1, list: 'cv-jobs' })}${f('Phone', 'phone', d.phone, { mode: 'tel' })}${f('Email', 'email', d.email, { mode: 'email' })}${f('City', 'location', d.location)}</div>
      ${d.links.map((l, i) => `<div class="inv-grid sd-pair">${f('Name of the link', `links.${i}.label`, l.label, { ph: 'My site' })}${f('Address', `links.${i}.url`, l.url, { mode: 'url' })}<button type="button" class="icon-btn" data-sd="cut" data-v="links.${i}" aria-label="Remove link">${icon('i-trash')}</button></div>`).join('')}
      ${Studio.btn('add', 'i-link', 'Add a link', 'links')}<datalist id="cv-jobs">${CvJobs.LIST.map(j => `<option value="${esc(j.job)}">`).join('')}</datalist>` }];
    for (const k of d.order) {
      const p = Cv.PARTS[k], title = Cv.title(d, k); let note = '', html;
      if (p.kind === 'text') html = () => f(p.say, k, d[k], { area: 5 }) + (k === 'summary' ? Studio.btn('lines', 'i-write', 'Ready sentences', 'summary') : k === 'declaration' ? Studio.btn('declare', 'i-write', 'Usual words') : '');
      else if (p.kind === 'tags') html = () => f(p.say, k, d[k], { area: 4 }) + (k === 'skills' ? Studio.btn('lines', 'i-write', 'Ideas for skills', 'skills') : '');
      else {
        note = d[k].length ? String(d[k].filter(e => Object.values(e).some(Boolean)).length || '') : '';
        html = () => d[k].map((e, i) => {
          const inner = p.kind === 'pairs' ? f(p.a[1], `${k}.${i}.${p.a[0]}`, e[p.a[0]], { list: k === 'personal' ? 'cv-what' : 'cv-lang' }) + f(p.b[1], `${k}.${i}.${p.b[0]}`, e[p.b[0]], { list: k === 'languages' ? 'cv-well' : '' })
            : f(p.a[1], `${k}.${i}.${p.a[0]}`, e[p.a[0]], { list: k === 'experience' ? 'cv-jobs' : '' }) + f(p.b[1], `${k}.${i}.org`, e.org) + (k === 'references' ? '' : f('When', `${k}.${i}.period`, e.period, { ph: k === 'experience' ? 'June 2022 – Now' : '2022' })) + f(p.say, `${k}.${i}.detail`, e.detail, { area: k === 'experience' || k === 'projects' ? 5 : 2 });
          return this.row(k, i, e[p.a[0]] || e[p.b[0]] || 'New', p.kind === 'pairs' ? e.level : [e.org, e.period].filter(Boolean).join(', '), inner + (k === 'experience' ? `<div class="is-wide">${Studio.btn('lines', 'i-write', 'Ready sentences for this job', `experience.${i}`)}</div>` : ''), d[k].length);
        }).join('') + Studio.btn('add', 'i-plus', p.add, k) + (k === 'languages' ? '<datalist id="cv-lang">' + ['English', 'Hindi', 'Telugu', 'Tamil', 'Kannada', 'Malayalam', 'Marathi', 'Bengali', 'Gujarati', 'Punjabi', 'Odia', 'Urdu', 'Arabic', 'French', 'German'].map(x => `<option value="${x}">`).join('') + '</datalist><datalist id="cv-well">' + ['First language', 'Very good', 'Good', 'Can manage', 'Read and write', 'Speak only'].map(x => `<option value="${x}">`).join('') + '</datalist>' : '') + (k === 'personal' ? '<datalist id="cv-what">' + ['Date of birth', 'Nationality', 'Marital status', 'Father’s name', 'Address', 'Passport valid until', 'Driving licence', 'Can join'].map(x => `<option value="${x}">`).join('') + '</datalist>' : '');
      }
      out.push({ k, icon: { user: 'i-smile', work: 'i-organise', book: 'i-book', star: 'i-star', tick: 'i-check', flag: 'i-people', globe: 'i-translate', pen: 'i-pencil', dot: 'i-notebox' }[p.icon], title, note, html });
    }
    return out;
  },
  under() { return `<div class="sd-under">${Studio.btn('parts', 'i-plus', 'Add or arrange parts', '', 'btn btn-ghost')}</div>`; },

  panels: {
    design() {
      const d = Cv.dress(this.data), l = this.data.look, pick = (o, set) => Object.keys(set).find(k => k === o) || 'normal', tab = this.tab || 'colour';
      const head = `<div class="dp-seg">${[['colour', 'Colour'], ['page', 'Page'], ['letters', 'Letters'], ['space', 'Space']].map(([k, n]) => `<button type="button" data-sd="tab" data-v="${k}" class="${tab === k ? 'on' : ''}" aria-pressed="${tab === k}">${n}</button>`).join('')}</div>`;
      return head + ({
        colour: () => this.colours(d.col) + this.choose('Headings', 'hd', Cv.HDS, d.hd) + this.choose('Skills', 'sk', Cv.SKS, d.sk),
        page: () => this.choose('Columns', 'lay', Cv.LAYS, d.lay) + this.choose('Name', 'head', Cv.HEADS, d.head) + this.choose('Jobs and courses', 'en', Cv.ENS, d.en) + (this.data.photo ? this.choose('Photo', 'shape', Cv.SHAPES, d.shape) : ''),
        letters: () => this.letters('Words', 'font', d.font) + this.letters('Name and headings', 'top', d.top) + this.choose('Size', 'size', Cv.SIZES, pick(l.size, Cv.SIZES) === 'normal' ? 'm' : l.size),
        space: () => this.choose('Between things', 'gap', { '': 'Fills the page', ...Cv.GAPS }, l.gap || '') + this.choose('White edge', 'margin', Cv.MARGINS, l.margin || 'm') + `<p class="dp-label">Paper and headings in</p><div class="dp-row is-scroll">${Object.entries(Leaf.PAPERS).filter(([k]) => k !== 'a5').map(([k, p]) => `<button type="button" class="dp-chip${this.data.paper === k ? ' on' : ''}" data-sd="paper" data-v="${k}">${p[0]}</button>`).join('')}${[['en', 'English'], ['hi', 'हिंदी'], ['te', 'తెలుగు']].map(([k, n]) => `<button type="button" class="dp-chip${this.data.lang === k ? ' on' : ''}" data-sd="lang" data-v="${k}" lang="${k}">${n}</button>`).join('')}</div>`
      }[tab])() + `<div class="dp-row sd-plain">${Studio.btn('plainlook', 'i-undo', 'Back to the design as made', '', 'dp-chip')}</div>`;
    },
    help() {
      const t = (a, ic, l, v = '') => `<button type="button" class="dp-tile" data-sd="${a}"${v ? ` data-v="${v}"` : ''}>${icon(ic)}${l}</button>`;
      return `<div class="dp-tiles">${t('parts', 'i-organise', 'Parts')}${t('check', 'i-check', 'Check it')}${t('advert', 'i-compare', 'Match a job advert')}${t('lines', 'i-write', 'Ready sentences', 'experience.0')}${t('fit', 'i-compress', 'Fit on one page')}${t('letter', 'i-letterhead', 'Cover letter')}${t('import', 'i-import', 'Bring in an old one')}${t('safe', 'i-shield', 'Safest for online forms')}${t('near', 'i-plus', 'Larger view', '+')}${t('near', 'i-minus', 'Smaller view', '-')}</div>`;
    }
  },

  async act(a, v) {
    const d = this.data;
    switch (a) {
      case 'tab': this.tab = v; return this.panel('design', true);
      case 'photo': { const p = await Studio.picture(700); if (p) this.change(() => { d.photo = p; }); return; }
      case 'nophoto': return this.change(() => { d.photo = ''; });
      case 'paper': this.change(() => { d.paper = v; }); return this.panel('design', true);
      case 'lang': this.change(() => { if (d.declaration.trim() && Cv.DECLARE.includes(d.declaration.trim())) d.declaration = Cv.DECLARE[Cv.LANG[v]]; d.lang = v; }); return this.panel('design', true);
      case 'declare': return this.change(() => { d.declaration = Cv.DECLARE[Cv.LANG[d.lang]]; });
      case 'parts': return this.parts();
      case 'lines': return this.lines(v);
      case 'check': return this.check();
      case 'advert': return this.advert();
      case 'import': return this.bring();
      case 'letter': return this.letter();
      case 'safe': this.panel(); this.change(() => { d.look = { ...d.look, lay: 'one', head: 'left', hd: 'rule', en: 'under', sk: 'text', font: 'calibri', top: 'calibri' }; }); this.look2('page'); return toast('One column and plain headings. Your words are the same.');
      case 'fit': {
        this.panel(); const was = this.count(); if (was < 2) return toast('It is on one page already');
        for (const l of [{ gap: 'normal' }, { gap: 'tight' }, { gap: 'tight', size: 's' }, { gap: 'tight', size: 's', margin: 's' }]) if (this.count({ ...d, look: { ...d.look, ...l } }) === 1) { this.change(() => { d.look = { ...d.look, ...l }; }); this.look2('page'); return toast('Now on one page'); }
        return toast(`Too much for one page. Take out about ${Math.ceil((was - 1) * 10) * 5} words, oldest jobs first.`);
      }
    }
  },

  /* ---------- parts of the page ---------- */
  parts() {
    const draw = () => {
      const d = this.data, off = Cv.ORDER.filter(k => !d.order.includes(k));
      Sheet.open(`<h2 id="sheet-title">Parts</h2><p class="sheet-sub">In this order on the page. Taking one off keeps its words.</p>
        <div class="sd-parts">${d.order.map((k, i) => `<div><button type="button" class="sd-pn" data-p="name" data-k="${k}"><b>${esc(Cv.title(d, k))}</b><small>${Cv.has(d, k) ? 'Tap to rename' : 'Empty, so not shown yet'}</small></button><button type="button" class="icon-btn" data-p="up" data-k="${k}" aria-label="Move ${esc(Cv.title(d, k))} up"${i ? '' : ' disabled'}>${icon('i-up')}</button><button type="button" class="icon-btn" data-p="down" data-k="${k}" aria-label="Move ${esc(Cv.title(d, k))} down"${i < d.order.length - 1 ? '' : ' disabled'}>${icon('i-down')}</button><button type="button" class="icon-btn" data-p="off" data-k="${k}" aria-label="Take ${esc(Cv.title(d, k))} off">${icon('i-close')}</button></div>`).join('')}</div>
        ${off.length ? `<p class="dp-label">Add</p><div class="dp-row">${off.map(k => `<button type="button" class="dp-chip" data-p="on" data-k="${k}">${icon('i-plus')}${esc(Cv.title(d, k))}</button>`).join('')}</div>` : ''}
        <button type="button" class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Done</button>`);
      $('.sd-parts').parentElement.onclick = async e => {
        const b = e.target.closest('[data-p]'); if (!b) return; const k = b.dataset.k, i = d.order.indexOf(k), at = $('#sheet').scrollTop;
        if (b.dataset.p === 'name') { const n = await Dialog.ask({ title: 'Heading', value: Cv.title(d, k), message: `Leave it empty for "${Cv.PARTS[k].name[Cv.LANG[d.lang]]}".` }); if (n !== null && n !== undefined) this.change(() => { d.titles = { ...d.titles, [k]: n.trim() }; }); return draw(); }
        this.change(() => { if (b.dataset.p === 'off') d.order.splice(i, 1); else if (b.dataset.p === 'on') { d.order.push(k); this.openSec.add(k); if (Array.isArray(d[k]) && !d[k].length) d[k].push(Cv.blank(k)); } else { const j = i + (b.dataset.p === 'up' ? -1 : 1); [d.order[i], d.order[j]] = [d.order[j], d.order[i]]; } });
        draw(); $('#sheet').scrollTop = at;
      };
    };
    this.panel(); draw();
  },

  /* ---------- ready sentences ---------- */
  lines(where) {
    this.panel(); const [k, i = 0] = where.split('.'), job = String(this.data.experience[i]?.role || this.data.headline || '').replace(/[[\]]/g, '');
    if (k === 'experience' && !this.data.experience[i]) this.data.experience[i] = Cv.blank('experience');
    Sheet.open(`<h2 id="sheet-title">${k === 'skills' ? 'Ideas for skills' : 'Ready sentences'}</h2><p class="sheet-sub">Tap the ones that are true for you. Fill in the [blanks] after.</p>
      <div class="search tp-find"><svg><use href="#i-search"/></svg><input id="cv-q" type="search" placeholder="Search a job, such as nurse" aria-label="Search a job" autocomplete="off" value="${esc(job)}"></div><div id="cv-lines"></div><button type="button" class="btn btn-primary" style="margin-top:var(--s4)" data-act="close-sheet">Done</button>`);
    const has = () => k === 'summary' ? this.data.summary : k === 'skills' ? this.data.skills : this.data.experience[i].detail;
    const fill = () => {
      const want = Library.words($('#cv-q').value).split(' ').filter(w => w.length > 1), rank = j => { const n = ` ${Library.words(j.job)}`, m = ` ${Library.words(`${j.shelf} ${j.skills}`)}`; return want.reduce((s, w) => s + (n.includes(` ${w}`) ? 10 : m.includes(` ${w}`) ? 2 : 0), 0); };
      const got = CvJobs.LIST.map(j => [rank(j), j]).filter(x => !want.length || x[0]).sort((a, b) => b[0] - a[0]).slice(0, 14).map(x => x[1]), now = has();
      $('#cv-lines').innerHTML = got.length ? got.map(j => `<p class="dp-label">${esc(j.job)}</p>${k === 'skills' ? `<div class="dp-row">${j.skills.split(',').map(s => s.trim()).map(s => `<button type="button" class="dp-chip${now.includes(s) ? ' on' : ''}" data-line="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : `<div class="sd-lines">${(k === 'summary' ? [j.about] : j.points).map(s => `<button type="button" class="${now.includes(s) ? 'on' : ''}" data-line="${esc(s)}">${icon(now.includes(s) ? 'i-check' : 'i-plus')}<span>${esc(s)}</span></button>`).join('')}</div>`}`).join('') : '<p class="tiny lb-none">No job answers to that. Try a simpler word.</p>';
    };
    $('#cv-q').addEventListener('input', fill); fill();
    $('#cv-lines').addEventListener('click', e => {
      const b = e.target.closest('[data-line]'); if (!b) return; const s = b.dataset.line, now = has(), on = now.includes(s), cut = k === 'skills' ? /[,\n]/ : '\n';
      const next = on ? (k === 'summary' ? now.replace(s, '').trim() : now.split(cut).map(x => x.trim()).filter(x => x && x !== s).join(k === 'skills' ? ', ' : '\n')) : [now.trim(), s].filter(Boolean).join(k === 'skills' ? ', ' : k === 'summary' ? ' ' : '\n');
      this.change(() => { if (k === 'summary') this.data.summary = next; else if (k === 'skills') this.data.skills = next; else { this.data.experience[i].detail = next; this.data.experience[i].role ||= $('#cv-q').value; } if (!this.data.order.includes(k)) this.data.order.push(k); }); fill();
    });
  },

  /* ---------- a check ---------- */
  findings() {
    const d = this.data, out = [], say = (text, go = '', note = '') => out.push({ text, go, note }), pts = k => d[k].flatMap((e, i) => e.detail.split('\n').map(x => x.trim().replace(/^[•*–-]\s+/, '')).filter(Boolean).map(t => ({ t, go: `${k}.${i}.detail` }))), all = [...pts('experience'), ...pts('projects')], show = k => d.order.includes(k);
    const n = Studio.blanks(d); if (n.length) say(`${n.length} ${n.length === 1 ? 'place is' : 'places are'} not filled in`, n[0]);
    if (!d.name.trim()) say('Your name is missing', 'name');
    if (!d.phone.trim()) say('No phone number', 'phone'); else if (!/\[/.test(d.phone) && d.phone.replace(/\D/g, '').length < 8) say('The phone number looks too short', 'phone');
    if (!d.email.trim()) say('No email address', 'email'); else if (!/\[/.test(d.email) && !/^\S+@\S+\.\S+$/.test(d.email.trim())) say('The email address is not complete', 'email');
    if (!d.headline.trim()) say('Say which job you do or want, under your name', 'headline');
    if (show('summary')) { const w = (d.summary.match(/\S+/g) || []).length; if (!w) say('A summary of two or three lines helps', 'summary'); else if (w > 70) say(`The summary has ${w} words`, 'summary', 'Two or three lines are read. More is skipped.'); }
    if (show('experience')) d.experience.forEach((e, i) => { const nm = e.role || e.org; if (!nm) return; if (!e.period.trim()) say(`"${nm}" has no dates`, `experience.${i}.period`); if (!e.detail.trim()) say(`"${nm}" does not say what you did`, `experience.${i}.detail`); });
    const SWAP = [[/^(was )?responsible for\b/i, 'Start with what you did: "Ran", "Kept", "Led".'], [/^(helped|assisted)( with| in| to)?\b/i, 'Say your own part in it.'], [/^(worked on|involved in|participated in|did)\b/i, 'Say what you made or changed.'], [/^(i|my|we)\b/i, 'Leave out "I" and start with the action.']];
    for (const { t, go } of all) { const hit = SWAP.find(([re]) => re.test(t)); if (hit) say(`"${t.slice(0, 48)}${t.length > 48 ? '…' : ''}"`, go, hit[1]); else if (t.length > 190) say(`A long point: "${t.slice(0, 40)}…"`, go, 'Two short points are read more easily than one long one.'); }
    const start = {}; for (const { t } of all) { const w = t.split(/\s/)[0]?.toLowerCase(); if (/^[a-z]{3,}$/.test(w)) start[w] = (start[w] || 0) + 1; } for (const [w, c] of Object.entries(start)) if (c > 3) say(`${c} points begin with "${w}"`, all.find(x => x.t.toLowerCase().startsWith(w)).go, 'Try another word in some of them.');
    if (all.length > 3 && !all.some(({ t }) => /\d/.test(t))) say('No number anywhere in your work', all[0].go, 'How many, how much or how often makes a point believable.');
    if (show('education') && !d.education.some(e => e.qualification.trim())) say('No education yet', 'education.0.qualification');
    const words = JSON.stringify({ ...d, photo: '' }); if (/\b\d{4}\s?\d{4}\s?\d{4}\b/.test(words) || /\b[A-Z]{5}\d{4}[A-Z]\b/.test(words)) say('There seems to be an Aadhaar or PAN number in it', '', 'A resume goes to many people. Give those numbers only when you are hired.');
    if (this.count() > 2) say(`It takes ${this.count()} pages`, '', 'One page is usual for a first job, two for long experience.');
    if (d.photo && d.paper === 'letter') say('It has a photo and US paper', 'photo', 'Employers in the USA, Canada and the UK mostly ask for no photo.');
    const look = Cv.dress(d); if (look.lay !== 'one' && look.lay !== 'rail') out.push({ text: 'This design has columns or boxes', note: 'Fine by email or on paper. Some job sites read one plain column better.', safe: true });
    return out;
  },
  check() {
    this.panel(); const got = this.findings();
    Sheet.open(`<h2 id="sheet-title">Check</h2><p class="sheet-sub">${got.length ? 'Things worth a look. You decide.' : 'Nothing to mend. Read it once aloud, then send it.'}</p><div class="sd-finds">${got.map(g => `<button type="button" ${g.safe ? 'data-safe="1"' : g.go ? `data-go="${g.go}"` : 'disabled'}><b>${esc(g.text)}</b>${g.note ? `<small>${esc(g.note)}</small>` : ''}${g.go || g.safe ? icon('i-chev') : ''}</button>`).join('')}</div><p class="tiny">This is not a score. Nobody can promise what a company's program will think of a resume.</p><button type="button" class="btn btn-quiet" data-act="close-sheet">Close</button>`);
    $('.sd-finds').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; Sheet.close(); if (b.dataset.safe) return this.act('safe'); if (b.dataset.go) this.reach(b.dataset.go === 'photo' ? 'name' : b.dataset.go); });
  },

  /* ---------- a job advert beside it ---------- */
  /** Words of an advert that a resume does or does not have. */
  match(ad) {
    const norm = s => ` ${Library.words(s)} `, mine = norm(Cv.plain(this.data)), text = norm(ad), out = new Map(), add = (w, n) => { const k = Library.words(w); if (k && !out.has(k)) out.set(k, { w, n, have: mine.includes(` ${k} `) || k.length > 4 && mine.includes(` ${k.replace(/(ing|ed|es|s)$/, '')}`) }); };
    const known = this.known ||= [...new Set(CvJobs.LIST.flatMap(j => j.skills.split(',').map(s => s.trim())).filter(s => !/\[/.test(s)))];
    for (const s of known) { const k = Library.words(s); if (k.length > 1 && text.includes(` ${k} `)) add(s, 3); }
    const STOP = new Set('a an and any are as at be been being but by can could do does for from get give good great had has have having he her here his how i if in into is it its job just looking make may more most must need new no not of on one only or other our out over own per please position role same she should so some such team than that the their them then there these they this those to too under up us use using want was we well were what when where which while who will with within without work working would year years you your experience required requirement requirements candidate candidates ability able strong knowledge including based etc company business preferred responsibilities responsible skills skill ensure plus minimum degree time full salary location apply join india day days'.split(' ')), count = {};
    for (const w of ad.match(/[\p{L}][\p{L}\p{M}+#.]*[\p{L}\p{M}+#]|\b[CR]\b/gu) || []) { const k = w.toLowerCase(); if (k.length > 2 && !STOP.has(k)) (count[k] ||= { w, n: 0 }).n++; }
    for (const { w, n } of Object.values(count).sort((a, b) => b.n - a.n)) if ((n > 1 || /^[A-Z][A-Za-z]*[A-Z+#]/.test(w)) && ![...out.keys()].some(k => ` ${k} `.includes(` ${w.toLowerCase()} `))) add(w, n);
    return [...out.values()].slice(0, 50);
  },
  advert() {
    this.panel(); Sheet.open(`<h2 id="sheet-title">Match a job advert</h2><p class="sheet-sub">Paste the advert. It stays on this phone.</p><label class="fld"><span>The advert</span><textarea id="cv-ad" rows="6">${esc(this.ad || '')}</textarea></label><div id="cv-ad-out"></div><button type="button" class="btn btn-primary" id="cv-ad-go" style="margin-top:var(--s4)">Compare</button><button type="button" class="btn btn-quiet" data-act="close-sheet">Close</button>`);
    const run = () => {
      this.ad = $('#cv-ad').value; const got = this.match(this.ad), miss = got.filter(x => !x.have), have = got.filter(x => x.have), chip = (x, on) => `<button type="button" class="dp-chip${on ? ' on' : ''}" ${on ? 'disabled' : `data-add="${esc(x.w)}"`}>${icon(on ? 'i-check' : 'i-plus')}${esc(x.w)}</button>`;
      $('#cv-ad-out').innerHTML = !got.length ? '<p class="tiny">No clear words to compare. Paste the whole advert.</p>' : `${miss.length ? `<p class="dp-label">In the advert, not in your resume</p><div class="dp-row">${miss.map(x => chip(x)).join('')}</div><p class="tiny">Tap one to add it to your skills, only if it is true.</p>` : ''}${have.length ? `<p class="dp-label">In both</p><div class="dp-row">${have.map(x => chip(x, true)).join('')}</div>` : ''}`;
    };
    $('#cv-ad-go').addEventListener('click', run); if (this.ad) run();
    $('#cv-ad-out').addEventListener('click', e => { const b = e.target.closest('[data-add]'); if (!b) return; this.change(() => { this.data.skills = [this.data.skills.trim(), b.dataset.add].filter(Boolean).join(', '); if (!this.data.order.includes('skills')) this.data.order.push('skills'); }); run(); });
  },

  /* ---------- an old resume ---------- */
  bring() {
    this.panel(); Sheet.open(`<h2 id="sheet-title">Bring in an old resume</h2><p class="sheet-sub">From a PDF, Word or text file, or pasted words. It is read on this phone and sorted into parts as well as can be. Check it after.</p>
      <button type="button" class="btn btn-ghost" id="cv-file" style="margin-top:var(--s3)">${icon('i-import')} Choose a file</button><button type="button" class="btn btn-ghost" id="cv-scan" style="margin-top:var(--s2)">${icon('i-scan')} Scan one on paper</button><label class="fld" style="margin-top:var(--s4)"><span>Or paste it here</span><textarea id="cv-paste" rows="6"></textarea></label><button type="button" class="btn btn-primary" id="cv-go" style="margin-top:var(--s4)">Sort it into parts</button><button type="button" class="btn btn-quiet" data-act="close-sheet">Cancel</button>`);
    const take = text => { if (text.trim().length < 20) return toast('There are no words in it to read. It may be a picture.'); const got = CvRead.sort(text); Sheet.close(); this.change(() => { const { design, look, paper, lang, photo } = this.data; this.data = Cv.read({ ...got, v: 2, design, look, paper, lang, photo }); this.openSec = new Set(['about', 'experience']); }); this.look2('page'); toast('Sorted into parts. Please check each one; Undo brings the old page back.'); };
    $('#cv-scan').addEventListener('click', async () => { const r = await ScanIn.open({ title: 'Scan a resume', say: 'Read it', only: ['doc', 'photo'], ways: [{ k: 'words', read: true }] }); if (r) take(ScanIn.lines(r.pages).join('\n')); });
    $('#cv-go').addEventListener('click', () => take($('#cv-paste').value));
    $('#cv-file').addEventListener('click', () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.pdf,.docx,.doc,.odt,.rtf,.txt'; i.addEventListener('change', async () => { try { toast('Reading…'); take(await CvRead.file(i.files[0])); } catch (err) { console.warn(err); toast(err.message || 'That file could not be read'); } }); i.click(); });
  },

  /* ---------- a cover letter from it ---------- */
  letter() {
    this.panel(); const d = this.data, e = s => esc(String(s || '').trim()), job = d.headline || '[Job]', pts = d.experience.flatMap(x => x.detail.split('\n')).map(x => x.trim()).filter(Boolean).slice(0, 3), last = d.experience.find(x => x.role || x.org) || {}, date = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
    const html = `<p>${[d.name || '[Your name]', d.location, d.phone, d.email].filter(Boolean).map(e).join('<br>')}</p><p>${date}</p><p>[Name of the manager]<br>[Company]<br>[City]</p><p><b>Subject: Application for the position of ${e(job)}</b></p><p>Dear [Name of the manager],</p><p>I am writing to apply for the position of ${e(job)} at [Company], which I saw [where you saw it].</p>${d.summary ? `<p>${e(d.summary)}</p>` : ''}${last.role ? `<p>As ${e(last.role)}${last.org ? ` at ${e(last.org)}` : ''}, I have done work that is close to what you ask for:</p>` : ''}${pts.length ? `<ul>${pts.map(p => `<li>${e(p)}</li>`).join('')}</ul>` : ''}<p>What draws me to [Company] is [a true reason]. I would be glad to meet you and can start from [date].</p><p>My resume is with this letter. Thank you for reading it.</p><p>Yours sincerely,</p><p><br></p><p>${e(d.name) || '[Your name]'}</p>`;
    return openTemplate({ kind: 'doc', name: `Cover letter, ${job.replace(/[[\]]/g, '')}`, content: html, page: { font: Cv.dress(d).font, type: { p: { size: 11.5, lh: 1.5 } } } });
  },

  /* ---------- other ways out ---------- */
  outs(t) { return t('word', 'i-doc', 'Word file') + t('doc', 'i-pencil', 'Open as a document') + t('text', 'i-copy', 'Copy the words'); },
  async giveMore(a, skip, name) {
    const d = skip ? Cv.read(Studio.without(this.data)) : this.data;
    if (a === 'text') { await navigator.clipboard.writeText(Cv.plain(d)); Sheet.close(); return toast('Copied. Paste it into the form.'); }
    const h = Cv.html(d); if (a === 'word') { const b = await Office.docx(h.content, { title: name, page: h.page }); return Share.send(b instanceof Blob ? b : new Blob([b], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), `${name}.docx`); }
    Sheet.close(); return Editor.open('doc', null, { name, content: h.content, page: h.page });
  },

  serialize() { return this.fresh && !Editor.rec?.id && !this.edits && !this.past.length ? '' : JSON.stringify(this.data); },
  props() { return { ...(Editor.rec?.props || {}), roles: this.data.experience.length }; },
  download() { return this.out(); },
  sidePanel() { const d = this.data, r = (k, x) => `<div class="eside-row"><span class="k">${k}</span><span class="v">${esc(String(x))}</span></div>`; return d ? `<h3>Resume</h3>${r('Design', Cv.design(d.design).name)}${r('Pages', this.pages || 1)}${r('To fill in', Studio.blanks(d).length)}` : ''; },
  destroy() { this.end(); }
});

/* Reading a resume somebody already has. It is a careful guess: headings say
 * which part, dates begin a new job, bullets are points. */
const CvRead = {
  async file(f) {
    const ext = f.name.split('.').pop().toLowerCase();
    if (ext === 'pdf') return PdfView.extractText(new Uint8Array(await f.arrayBuffer()));
    if (ext === 'txt') return TextFile.read(new Uint8Array(await f.arrayBuffer())).text;
    const { content } = await Formats.read(f), b = document.implementation.createHTMLDocument('').body; b.innerHTML = content;
    for (const x of b.querySelectorAll('li')) x.prepend('• '); for (const x of b.querySelectorAll('p, li, h1, h2, h3, h4, tr, br, div')) x.append('\n'); for (const x of b.querySelectorAll('td')) x.append('  '); return b.textContent;
  },
  HEAD: [['summary', /^(career |professional |personal |executive )?(summary|profile|objective|about( me)?|career objective)$|मेरे बारे में|उद्देश्य|నా గురించి|లక్ష్యం/i], ['experience', /^(work |professional |employment |job |relevant )?(experience|history|employment|work)( details| history)?$|^internships?$|^अनुभव|^కార్యానుభవం|^అనుభవం/i], ['education', /^(academic |educational )?(education|qualifications?|details|background|academics)( details| qualifications?| background)?$|^शिक्षा|^शैक्षणिक|^విద్య/i],
    ['skills', /^(key |technical |core |professional |computer |soft )?(skills?|competenc(ies|e)|expertise|strengths?|technologies|tools)( set| summary| and .+)?$|^कौशल|^నైపుణ్యాలు/i], ['projects', /^(academic |personal |key |major )?projects?( details| work)?$|^प्रोजेक्ट|^ప్రాజెక్టు/i], ['certificates', /^(licen[cs]es? (and|&) )?certificat(es?|ions?)( (and|&) .+)?$/i], ['courses', /^(training|courses?|workshops?)( attended| (and|&) .+)?$/i], ['languages', /^languages?( known)?$|^भाषाएँ|^भाषाएं|^భాషలు/i],
    ['awards', /^(awards?|achievements?|honou?rs?|accomplishments?)( (and|&) .+)?$/i], ['volunteering', /^(volunteer(ing)?( (work|experience))?|social work|extra.?curricular.*)$/i], ['publications', /^(publications?|papers?|research)$/i], ['interests', /^(hobbies|interests?)( (and|&) .+)?$|^रुचियाँ/i], ['personal', /^(personal|bio)[ -]?(details?|information|data|profile)$|^व्यक्तिगत|^వ్యక్తిగత/i], ['references', /^references?$|^संदर्भ/i], ['declaration', /^declaration$|^घोषणा|^ప్రకటన/i]],
  DATE: /((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s*)?(?:\d{1,2}\/)?(?:19|20)\d{2}(\s*(?:–|—|-|to|until|till)\s*(?:present|now|current|today|till date|date|((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s*)?(?:\d{1,2}\/)?(?:19|20)\d{2}))?/i,
  sort(text) {
    const cv = Cv.empty(), rows = text.replace(/\r/g, '').split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean), parts = { top: [] }; let now = 'top';
    cv.experience = []; cv.education = []; cv.order = [];
    for (const r of rows) { const t = r.replace(/[:：\-–_•\s]+$/, '').trim(), hit = t.length < 42 && this.HEAD.find(([, re]) => re.test(t)); if (hit) { now = hit[0]; parts[now] ||= []; if (!cv.order.includes(now)) cv.order.push(now); } else parts[now].push(r); }
    const all = rows.join('\n'), mail = /[\w.+-]+@[\w-]+(\.[\w-]+)+/.exec(all)?.[0] || '', phone = /(?:\+?\d[\d ()-]{8,16}\d)/.exec(parts.top.join('\n'))?.[0] || /(?:\+\d{1,3}[ -]?)?\b\d{5}[ -]?\d{5}\b/.exec(all)?.[0] || '';
    cv.email = mail; cv.phone = phone.trim(); cv.links = [...new Set(all.match(/\b(?:https?:\/\/|www\.)[^\s|,;)]+|\b(?:linkedin\.com|github\.com)\/[^\s|,;)]+/gi) || [])].slice(0, 4).map(url => ({ label: '', url }));
    const left = parts.top.flatMap(r => r.split(/\s*[|·•]\s*/)).map(r => { for (const x of [mail, phone, ...cv.links.map(l => l.url)]) if (x) r = r.replace(x, ''); return r.replace(/^(e-?mail|phone|mobile|contact|tel|name|address|resume|curriculum vitae|cv|linkedin|github)\b\s*(no\.?|number|id)?\s*[:.-]*\s*/i, '').replace(/^[\s,:;-]+|[\s,:;-]+$/g, ''); }).filter(r => r.length > 1);
    cv.name = left.find(r => !/\d/.test(r) && r.split(' ').length < 6) || ''; const rest = left.filter(r => r !== cv.name); cv.headline = rest.find(r => !/\d{3}/.test(r) && r.length < 70 && !/,/.test(r)) || ''; cv.location = rest.find(r => r !== cv.headline && /,/.test(r) && r.length < 90) || '';
    const over = rest.filter(r => r !== cv.headline && r !== cv.location && r.length > 60); if (over.length && !parts.summary) { parts.summary = over; cv.order.unshift('summary'); }
    for (const k of cv.order) {
      const p = Cv.PARTS[k], list = parts[k], clean = x => x.replace(/^[•●▪◦‣⁃*➢✓–-]\s*/, '');
      if (p.kind === 'text') cv[k] = list.map(clean).join(k === 'summary' ? ' ' : '\n');
      else if (p.kind === 'tags') cv[k] = list.map(clean).join(list.every(x => x.length < 40 && !/[:,]/.test(x)) ? ', ' : '\n');
      else if (p.kind === 'pairs') cv[k] = list.flatMap(x => k === 'languages' && !/:/.test(x) ? x.split(/[,;]/) : [x]).map(clean).map(x => { const m = /^(.{2,40}?)\s*[:–-]\s*(.*)$/.exec(x) || /^(\S+)\s*\((.+)\)$/.exec(x); return m ? { name: m[1].trim(), level: m[2].trim() } : { name: x.trim(), level: '' }; }).filter(x => x.name);
      else {
        const out = []; let e = null;
        for (const x of list) {
          const said = !!e?.[p.a[0]] && x.split(' ').length > 3 && /[.।]$/.test(x) && !/\b(ltd|inc|co|corp|pvt|llp|dept|govt|etc)\.$/i.test(x) && (e.period || !this.DATE.test(x)), point = said || /^[•●▪◦‣⁃*➢✓–-]\s*/.test(x), d = !point && this.DATE.exec(x)?.[0], bare = clean(d ? x.replace(d, '').replace(/[\s,|()–-]+$/, '').replace(/^[\s,|()–-]+/, '') : x);
          if (!point && (!e || e.detail || (e[p.a[0]] && e.org && (d ? e.period : x.length < 60)) || d && e.period)) { if (!e || !(d && !e.period && !e.detail)) { if (e?.detail && !d && x.length > 60) { e.detail += `\n${bare}`; continue; } e = Cv.blank(k); out.push(e); } }
          if (!e) { e = Cv.blank(k); out.push(e); }
          if (d) e.period ||= d.trim(); if (point) { e.detail += `${e.detail ? '\n' : ''}${bare}`; continue; } if (!bare) continue;
          if (!e[p.a[0]]) { const m = /^(.{3,60}?)\s*(?:,| at | \| | – | - )\s*(.{3,})$/.exec(bare); if (m) { e[p.a[0]] = m[1]; e.org = m[2]; } else e[p.a[0]] = bare; } else if (!e.org) e.org = bare; else e.detail += `${e.detail ? '\n' : ''}${bare}`;
        }
        cv[k] = out;
      }
    }
    if (!cv.order.length) { cv.order = ['summary', 'experience', 'education', 'skills']; }
    return cv;
  }
};

Studio.print = async (blob, name) => {
  try { if (await printNative(blob, name)) return; } catch (err) { console.warn(err); toast('The print screen did not open'); return Share.send(blob, `${name}.pdf`); }
  const url = URL.createObjectURL(blob), f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:1px;height:1px;left:-9px;border:0'; f.src = url; document.body.append(f);
  f.onload = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch { downloadBlob(blob, `${name}.pdf`); } setTimeout(() => { f.remove(); URL.revokeObjectURL(url); }, 120000); };
};

Gallery.SETS.resume = {
  title: 'Resumes', hint: 'Search, such as nurse or fresher', empty: 'A plain page', first: ['Fresher, engineering', 'Accountant', 'Sales executive', 'For online forms', 'Biodata for a job'],
  langs: 'resume', all: lang => CvLib.in(lang), make: t => CvLib.make(t), wear: (t, cv) => CvLib.wear(t, cv), page: (cv, o) => Cv.page(cv, o),
  name: t => /^Any job/.test(t.base || t.shelf) ? { en: 'Resume', hi: 'रिज़्यूमे', te: 'రెజ్యూమె' }[t.lang] : t.lang !== 'en' ? t.name : `Resume, ${t.name.toLowerCase().replace(/^(ui ux|it|hr|icu|ac|cv|uk|us|mba|gulf|european)\b/, x => x.toUpperCase())}`,
  start(d) { const u = State.data?.session; if (u?.name && !u.guest && !/^guest/i.test(u.name) && !d.titles?.extra && d.lang === 'en') d.name = u.name; if (u?.email && /^\[/.test(d.email)) d.email = u.email; }
};
