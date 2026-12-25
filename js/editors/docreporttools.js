/* Fylunor — tools for a report.
 *
 * Part of js/editors/doc.js. Sections come from a fixed list, written the way
 * js/starts.js reads them, and wear the colour and the table design the report
 * already has. The summary is gathered from the report's own first sentences:
 * nothing is made up and nothing leaves the device.
 */
const Report = {
  /* id: [name, what it is for, the section] */
  SECTIONS: {
    'Start': {
      summary: ['Summary', 'What it says, for someone who reads only this', '# Summary\n[The whole report in five lines]\n- [First main point]\n- [Second main point]\n- [What should happen next]'],
      background: ['Background', 'Why the report was written', '# Background\n[What led to this report]'],
      aim: ['Aim', 'The question it answers', '# Aim\nThis report looks at [What it looks at]. It does not cover [What is left out].'],
      method: ['How it was done', 'Where the facts come from', '# How it was done\n- What was looked at: [Papers, places or people]\n- When: [Dates of the work]\n- Who did it: [Names of the team]'],
      figures: ['Key figures', 'Three numbers, large', '% [First figure name]; [Second figure name]; [Third figure name]']
    },
    'Middle': {
      findings: ['Findings', 'What was found, one by one', '# Findings\n= No., What was found, Proof, How serious | 1; 2; 3; 4 | w 8 46 28 18'],
      status: ['Status table', 'Green, amber and red', 'STATUS'],
      timeline: ['Timeline', 'What happened, and when', '# Timeline\n= Date, What happened, Who | 5 | w 22 54 24'],
      money: ['Planned and spent', 'Budget next to real cost', '# Planned and spent\n= Item, Planned (₹), Spent (₹), Difference (₹) | 5 | w 40 20 20 20 | sum 2 3 4'],
      compare: ['Comparison', 'Two or three choices side by side', '# Comparison\n= What matters, [First choice], [Second choice], [Third choice] | Cost; Time needed; Quality; Risk'],
      score: ['Scores', 'Marks out of five', '# Scores\n= What was judged, Marks out of 5, Why | 5 | w 40 20 40'],
      proscons: ['For and against', 'Good and bad points', '# For and against\n= For, Against | 4 | w 50 50'],
      swot: ['Strengths and weaknesses', 'Also chances and dangers', '# Strengths and weaknesses\n= Strengths, Weaknesses | 1 | h 4\n= Chances, Dangers | 1 | h 4'],
      photos: ['Photos', 'Two, with a line under each', '# Photos\n? [What the first photo shows]; [What the second photo shows]'],
      before: ['Before and after', 'Two photos of one place', '# Before and after\n? Before, [Before date]; After, [After date]'],
      people: ['People involved', 'Names and what each does', '# People involved\n= Name, What they do, Phone | 4 | w 36 40 24']
    },
    'End': {
      conclusion: ['Conclusion', 'What it all means', '# Conclusion\n[What the facts show]'],
      recommend: ['Recommendations', 'What should be done', '# Recommendations\n1. [First thing to do]\n1. [Second thing to do]\n1. [Third thing to do]'],
      actions: ['Action plan', 'Who does what, by when', '# Action plan\n= What, Who, By when, Done | 5 | w 46 20 20 14'],
      risks: ['Risks', 'What could go wrong', '# Risks\n= What could go wrong, How likely, How bad, What we will do | 4 | w 32 14 14 40'],
      lessons: ['What we learned', 'For next time', '# What we learned\n= What went well, What to do differently | 3 | w 50 50'],
      next: ['Next steps', 'A short list', '# Next steps\n[] [First step]\n[] [Second step]\n[] [Third step]'],
      sign: ['Sign-off', 'Prepared, checked, approved', '# Sign-off\n^ Prepared by; Checked by; Approved by'],
      sources: ['Papers used', 'What was read', '# Papers used\n- [Name of the paper], [Paper date]\n- [Name of the paper], [Paper date]'],
      words: ['Words explained', 'Short forms and hard words', '# Words explained\n= Word, What it means | 4 | w 28 72'],
      appendix: ['Appendix', 'On a new page', '+\n# Appendix\n[Tables, letters or photos that support the report]'],
      changes: ['Record of changes', 'Version, date and who', '# Record of changes\n= Version, Date, What changed, By | 4 | w 14 20 44 22']
    }
  },
  STATUS: '<table data-ds="DS" data-dc="DC"><colgroup><col style="width:44%"><col style="width:20%"><col style="width:36%"></colgroup><tbody><tr><th>What</th><th>Status</th><th>Note</th></tr><tr><td>[First item]</td><td style="background-color:#dcfce7"><b>On track</b></td><td><br></td></tr><tr><td>[Second item]</td><td style="background-color:#fef3c7"><b>Needs care</b></td><td><br></td></tr><tr><td>[Third item]</td><td style="background-color:#fee2e2"><b>Late</b></td><td><br></td></tr></tbody></table>',

  /** The colour and table design this report wears. */
  dress(ed) {
    const t = [...ed.el.querySelectorAll('table[data-ds]')].find(x => x.dataset.dc !== 'grey' && !x.matches('.bx')), ink = DocHtml.type(ed.page).h2.color, by = Object.entries(DocDesign.COLOURS).find(c => c[1][1] === ink);
    const colour = t?.dataset.dc || by?.[0] || 'teal', grid = [...ed.el.querySelectorAll('table[data-ds]')].find(x => x.querySelector('th')), c = DocDesign.COLOURS[colour];
    return { colour, design: grid?.dataset.ds || 'soft', ink: c[1], tint: c[2] };
  },
  /** The headings that part it, whichever size it uses for that. */
  size(ed) { return ed.el.querySelector(':scope > h1:not(.title)') ? 'h1' : 'h2'; },
  build(ed, body) {
    const d = this.dress(ed), box = document.createElement('div'), h = this.size(ed);
    box.innerHTML = body === 'STATUS' ? `<h2>Status</h2>${this.STATUS.replace('DS', d.design).replace('DC', d.colour)}` : Starts.page({ label: '', group: 'Labels, covers and tags', flags: '', ...d }, body);
    if (h === 'h1') for (const x of [...box.querySelectorAll('h2')]) { const n = document.createElement('h1'); n.append(...x.childNodes); x.replaceWith(n); }
    return [...box.children];
  },

  /** Puts a section where it belongs: a start one before the first heading, the rest after this part. */
  add(ed, id) {
    const [group, all] = Object.entries(this.SECTIONS).find(([, l]) => l[id]), [name, , body] = all[id], h = this.size(ed);
    const heads = [...ed.el.querySelectorAll(`:scope > ${h}:not(.title)`)], same = id !== 'figures' && heads.find(x => DocHtml.headText(x).replace(/^[\d.]+\s*/, '').trim().toLowerCase() === name.toLowerCase());
    if (same) { ed.caretIn(same, true); same.scrollIntoView({ block: 'center' }); return toast(`${name} is there already`); }
    const nodes = this.build(ed, body), at = ed.range && ed.el.contains(ed.range.startContainer) ? ed.range.startContainer : null;
    if (ed.page.track) DocTrack.fresh(nodes);
    let part = null;
    if (group !== 'Start' && at) { let n = [...ed.el.children].find(c => c.contains(at)); while (n && n.tagName !== h.toUpperCase()) n = n.previousElementSibling; if (n && !n.matches('.title')) { part = n; while (part.nextElementSibling && part.nextElementSibling.tagName !== h.toUpperCase()) part = part.nextElementSibling; } }
    const toc = [...ed.el.children].findIndex(n => n.matches('.toc'));
    // The start has an order of its own: the summary before the background, and so on.
    const order = Object.values(this.SECTIONS.Start).map(x => x[0].toLowerCase()), mine = order.indexOf(name.toLowerCase());
    const next = group === 'Start' && heads.find(x => { const i = order.indexOf(DocHtml.headText(x).replace(this.NO, '').trim().toLowerCase().replace(/^in short$/, 'summary')); return id === 'figures' || i < 0 || i > mine; });
    if (next && toc < [...ed.el.children].indexOf(next)) next.before(...nodes);
    else if (part && group !== 'End') part.after(...nodes);
    else {
      // The end is before the signatures, not after them.
      const last = [...ed.el.children].findLast(n => n.textContent.trim() || n.querySelector('img') || n.matches('hr')), bare = ed.el.children.length === 1 && !ed.el.textContent.trim();
      if (bare) ed.el.replaceChildren(...nodes); else if (last) last.after(...nodes); else ed.el.append(...nodes);
    }
    if (/^(TABLE|UL|OL|HR)$/.test(nodes.at(-1).tagName) && !nodes.at(-1).nextElementSibling) { const p = document.createElement('p'); p.innerHTML = '<br>'; nodes.at(-1).after(p); }
    this.renumber(ed); ed.syncTotals?.(); ed.syncContents?.();
    const go = nodes.find(n => !n.matches('hr')); ed.caretIn(go.matches('table') ? go.querySelector('td,th') : go, true); ed.commit(); go.scrollIntoView({ block: 'center' });
    toast(`${name} added`);
  },

  /* ---------- numbers in front of headings ---------- */
  NO: /^\s*\d+(\.\d+)*[.)]?\s+/,
  tops(ed) { return [...ed.el.querySelectorAll(':scope > h1:not(.title), :scope > h2, :scope > h3')].filter(h => DocHtml.headText(h).trim()); },
  numbered(ed) { const l = this.tops(ed); return l.length > 0 && l.filter(h => this.NO.test(h.textContent)).length > l.length / 2; },
  number(ed, on = true) {
    const l = this.tops(ed), big = Math.min(...l.map(h => +h.tagName[1])), n = [0, 0, 0];
    for (const h of l) {
      const f = DocTrack.flat(h), m = this.NO.exec(f.text), lv = +h.tagName[1] - big;
      n[lv]++; n.fill(0, lv + 1); if (lv && !n[lv - 1]) n[lv - 1] = 1;
      const want = on ? `${n.slice(0, lv + 1).join('.')}${lv ? '' : '.'} ` : '', was = m?.[0] || '';
      if (want === was) continue;
      if (m) for (const x of DocTrack.pieces(h, 0, m[0].length)) DocTrack.drop(x);
      if (want) { const t = document.createTreeWalker(h, NodeFilter.SHOW_TEXT).nextNode(); if (t) t.insertData(0, want); else h.prepend(want); }
      h.normalize();
    }
    return l.length;
  },
  renumber(ed) { if (this.numbered(ed)) this.number(ed); },

  /* ---------- a summary out of its own words ---------- */
  /** The first full sentence under each heading: [{ head, text }]. */
  gather(ed) {
    const out = [], size = this.size(ed).toUpperCase();
    let head = null, got = false;
    for (const n of ed.el.children) {
      if (n.tagName === size && !n.matches('.title')) { head = DocHtml.headText(n).replace(this.NO, '').trim(); got = /^(summary|in short|executive summary|contents|sign-?off|appendix|papers used|words explained|record of changes)$/i.test(head); continue; }
      if (!head || got || !n.matches('p:not(.caption,.subtitle),ul,ol:not(.toc),blockquote')) continue;
      const box = n.matches('ul,ol') ? n.querySelector('li') : n, t = box ? DocTrack.flat(box).text.replace(/\s+/g, ' ').trim() : '';
      if (!t || /\[\p{L}[^\]]*\]/u.test(t)) continue;
      const s = ed.sentences(t)[0], said = s ? t.slice(...s).trim() : t;
      if ((said.match(/[\p{L}\p{N}]+/gu) || []).length < 4) continue;
      out.push({ head, text: said }); got = true;
    }
    return out;
  },
  summary(ed) {
    const got = this.gather(ed);
    LetterSheets.ticks(ed, { title: 'Gather a summary', sub: 'The first sentence of each section, in your own words. Leave out what is not needed, then smooth it by hand.', none: 'Write a sentence or two under your headings first', ok: 'Put it at the top',
      rows: got.map(g => ({ g, html: `<b>${esc(g.head)}</b><br>${esc(g.text)}` })),
      done: l => {
        const ul = document.createElement('ul'); for (const { g } of l) { const li = document.createElement('li'); li.textContent = g.text; ul.append(li); }
        const size = this.size(ed), heads = [...ed.el.querySelectorAll(`:scope > ${size}:not(.title)`)], have = heads.find(h => /^(executive )?summary$|^in short$/i.test(DocHtml.headText(h).replace(this.NO, '').trim()));
        if (ed.page.track) DocTrack.fresh([ul]);
        if (have) { const n = have.nextElementSibling; have.after(ul); if (n?.tagName === 'P' && (/^\s*(\[[^\]]*\])?\s*$/.test(n.textContent)) && !n.querySelector('img,.shp,.eq')) n.remove(); }
        else { const h = document.createElement(size); h.textContent = 'Summary'; if (ed.page.track) DocTrack.fresh([h]); if (heads[0]) heads[0].before(h, ul); else ed.el.prepend(h, ul); }
        this.renumber(ed); ed.syncContents?.(); ed.caretIn(ul.lastChild, true); ed.commit(); ul.scrollIntoView({ block: 'center' });
      } });
  },

  /* ---------- going over it ---------- */
  check(ed) {
    const out = [], add = (ok, good, bad, why = '', fix = '', go = null) => out.push(ok ? { ok, say: good } : { ok, say: bad, why, fix, go });
    const all = [...ed.el.children], heads = this.tops(ed), names = heads.map(h => DocHtml.headText(h).replace(this.NO, '').trim()), n = Letter.pages(ed.html(), ed.page), pages = Math.ceil(n - .001), has = re => names.some(t => re.test(t));
    add(ed.el.querySelector('h1.title, h1') || ed.page.cover, 'It has a title', 'There is no title', 'Give the first line the Title style.');
    const start = all.slice(0, all.indexOf(heads[0]) < 0 ? 6 : all.indexOf(heads[0])).map(x => x.textContent).join('\n') + (ed.page.cover ? JSON.stringify(ed.page.cover) : '');
    add(/\d{4}|\d{1,2}[./-]\d{1,2}|\[[^\]]*(date|month|week|year|period)/i.test(start), 'It says when it was written', 'There is no date near the top', 'A report is about a time. Say which.');
    add(heads.length > 1, `${heads.length} headings part it`, 'It has almost no headings', 'Headings let people find what they came for.', 'Add a section', () => ReportSheets.sections(ed));
    if (pages > 2) add(has(/summary|in short|key points/i), 'It has a summary', `It is ${pages} pages with no summary`, 'Many people read only that.', 'Gather one', () => this.summary(ed));
    if (pages > 4) add(ed.el.querySelector('.toc:not(.figs)'), 'It has a list of contents', `It is ${pages} pages with no contents`, '', 'Add it', () => { ed.caretIn(heads[0] || ed.el.firstElementChild); ed.act('contents'); });
    if (pages > 1) add(has(/conclusion|recommend|action|next|what (we|i|should)|decision|result/i), 'It ends with what should happen', 'It does not say what should happen next', 'End with a conclusion, an action plan or next steps.', 'Add an action plan', () => this.add(ed, 'actions'));
    const empty = heads.filter((h, i) => { for (let x = h.nextElementSibling; x && x !== heads[i + 1]; x = x.nextElementSibling) if (x.textContent.trim() || x.querySelector('img,.shp,.eq')) return false; return !(heads[i + 1] && +heads[i + 1].tagName[1] > +h.tagName[1]); });
    add(!empty.length, 'Every heading has something under it', `${empty.length} ${empty.length === 1 ? 'heading has' : 'headings have'} nothing under ${empty.length === 1 ? 'it' : 'them'}`, empty.slice(0, 3).map(h => DocHtml.headText(h)).join(', '), 'Go to it', () => { ed.caretIn(empty[0].nextElementSibling && empty[0].nextElementSibling !== heads[heads.indexOf(empty[0]) + 1] ? empty[0].nextElementSibling : empty[0], true); empty[0].scrollIntoView({ block: 'center' }); });
    const things = [...ed.el.querySelectorAll(':scope > table[data-ds]:not(.plain,.bx), :scope > p > img')].map(x => x.closest('p') || x), bare = things.filter(t => !t.previousElementSibling?.matches('.caption') && !t.nextElementSibling?.matches('.caption'));
    if (things.length > 1 && bare.length < things.length) add(!bare.length, 'Every table and picture has a caption', `${bare.length} without a caption, though the others have one`, '', 'Go to it', () => { ed.caretIn(bare[0].querySelector?.('td,th') || bare[0]); bare[0].scrollIntoView({ block: 'center' }); });
    const nums = [...ed.el.querySelectorAll('td')].filter(td => /^-?[\d,]+(\.\d+)?$/.test(td.textContent.trim()) && td.style.textAlign !== 'right' && td.cellIndex > 0);
    if (nums.length > 2) add(false, '', `${nums.length} numbers in tables are not lined up on the right`, 'Numbers are easier to compare when their ends line up.', 'Line them up', () => { for (const td of nums) td.style.textAlign = 'right'; });
    const asks = DocFill.asks(ed.el).length;
    add(!asks, 'Nothing is left to fill in', `${asks} ${asks === 1 ? 'blank' : 'blanks'} still to fill in`, '', 'Fill in', () => DocFill.ask(ed));
    return out;
  },

  /* ---------- the next one of a kind ---------- */
  next(ed, keep) {
    const doc = document.implementation.createHTMLDocument(''), b = doc.body; b.innerHTML = DocHtml.clean(ed.html());
    for (const x of b.querySelectorAll('.td')) x.remove(); for (const x of b.querySelectorAll('.ti,.cm')) x.replaceWith(...x.childNodes);
    const DATE = /\b\d{1,2}(st|nd|rd|th)?\s+\p{Lu}\p{L}{2,8},?\s+\d{4}\b|\b\p{Lu}\p{L}{2,8}\s+\d{1,2},\s+\d{4}\b|\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b/gu, walk = n => { const w = doc.createTreeWalker(n, NodeFilter.SHOW_TEXT), l = []; while (w.nextNode()) l.push(w.currentNode); return l; };
    for (const t of b.querySelectorAll('table')) {
      if (t.matches('.bx')) continue;
      const head = Boolean(t.querySelector('th')), big = t.matches('.plain') && t.querySelector('span[style*="font-size"]');
      for (const r of t.rows) [...r.cells].forEach((c, i) => {
        if (big) { const s = c.querySelector('span[style*="font-size"]'), l = c.lastElementChild; if (s && l && !/^\s*\[/.test(s.textContent)) s.textContent = `[${(l.textContent.trim() || 'Figure').slice(0, 50)}]`; return; }
        if (c.tagName === 'TH' || c.hasAttribute('data-sum') || c.querySelector('img')) return;
        const label = head ? i === 0 && !/^\s*[\d./-]+\s*$/.test(c.textContent) || /^\s*\d{1,2}\s*$/.test(c.textContent) && i === 0 : i % 2 === 0;
        if (label || t.matches('.plain')) return;
        c.innerHTML = '<br>';
      });
    }
    let under = false;
    for (const n of [...b.children]) {
      if (/^H[1-3]$/.test(n.tagName)) { under = !n.matches('.title'); continue; }
      if (n.matches('table,hr,.toc,.subtitle,.caption')) continue;
      if (under && !keep && n.matches('p,blockquote') && n.textContent.trim() && !/\[/.test(n.textContent) && !n.querySelector('img')) { if (n.previousElementSibling?.dataset.gone) n.remove(); else { n.innerHTML = '<br>'; n.dataset.gone = 1; } }
      if (under && !keep && n.matches('ul:not(.todo),ol')) { n.replaceChildren(doc.createElement('li')); n.firstChild.innerHTML = '<br>'; }
    }
    for (const n of b.querySelectorAll('[data-gone]')) n.removeAttribute('data-gone');
    for (const li of b.querySelectorAll('li.done,li[data-done]')) { li.classList.remove('done'); li.removeAttribute('data-done'); }
    for (const t of walk(b)) if (!t.parentElement.closest('.toc,.xr')) t.nodeValue = t.nodeValue.replace(DATE, '[Date]');
    const name = ($('#editor-title').value.trim() || 'Report'), page = structuredClone(ed.page); delete page.final; delete page.track;
    return { name: `${name.replace(/,? next$/i, '')}, next`, content: b.innerHTML, page };
  }
};

const ReportSheets = {
  sections(ed) {
    ed.closePanel();
    const pic = { summary: 'i-summarise', background: 'i-book', aim: 'i-marker', method: 'i-tools', figures: 'i-hash', findings: 'i-search', status: 'i-select', timeline: 'i-clock', money: 'i-budget', compare: 'i-compare', score: 'i-star', proscons: 'i-columns', swot: 'i-organise', photos: 'i-image', before: 'i-camera', people: 'i-people', conclusion: 'i-check', recommend: 'i-numbers', actions: 'i-todo', risks: 'i-warn', lessons: 'i-bookmark', next: 'i-chev', sign: 'i-sign', sources: 'i-link', words: 'i-type', appendix: 'i-files', changes: 'i-track' };
    Sheet.open(`<h2 id="sheet-title">Add a section</h2><p class="sheet-sub">Each comes with its heading and what usually goes under it.</p>
      <div id="rt-list">${Object.entries(Report.SECTIONS).map(([g, l]) => `<div class="lb-head"><h3>${{ Start: 'At the start', Middle: 'In the middle', End: 'At the end' }[g]}</h3></div><div class="rt-grid">${Object.entries(l).map(([k, [n, d]]) => `<button type="button" data-k="${k}">${icon(pic[k])}<span><b>${n}</b><small>${d}</small></span></button>`).join('')}</div>`).join('')}</div>`);
    $('#rt-list').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) { Sheet.close(); Report.add(ed, b.dataset.k); } });
  }
};

const DocReportTools = {
  reportPanel() {
    const it = (act, id, l, val = '') => `<button type="button" class="dp-tile" data-doc="${act}" data-val="${val}">${icon(id)}<span>${l}</span></button>`, no = Report.numbered(this);
    return `
      <div class="dp-tiles">
        ${it('rt-add', 'i-plus', 'Add a section')}${it('rt-sum', 'i-summarise', 'Gather a summary')}${it('rt-check', 'i-check', 'Check the report')}
        ${it('rt-no', 'i-numbers', no ? 'Take numbers off' : 'Number the headings', no ? 'off' : 'on')}${it('rt-next', 'i-redo', 'Next one like this')}${it('lt-blanks', 'i-blank', 'Turn into a template')}
      </div>
      <p class="dp-label">Quick pieces</p>
      <div class="dp-tiles">${[['figures', 'i-hash', 'Key figures'], ['status', 'i-select', 'Status table'], ['actions', 'i-todo', 'Action plan'], ['timeline', 'i-clock', 'Timeline'], ['before', 'i-camera', 'Before and after'], ['sign', 'i-sign', 'Sign-off']].map(([k, i, l]) => it('rt-put', i, l, k)).join('')}</div>
      <p class="dp-label">Around it</p>
      <div class="dp-tiles">
        ${it('x-cover', 'i-cover', 'Cover page')}${it('contents', 'i-contents', 'Contents')}${it('chart', 'i-chart', 'Chart')}
        ${it('x-figs', 'i-list', 'Tables and pictures')}${it('x-edges', 'i-headfoot', 'Header and footer')}${it('w-looks', 'i-brush', 'Look')}
      </div>`;
  },

  reportAct(what, val) {
    switch (what) {
      case 'open': return this.openPanel('report');
      case 'add': return ReportSheets.sections(this);
      case 'put': this.closePanel(); return Report.add(this, val);
      case 'sum': return Report.summary(this);
      case 'check': return LetterSheets.list(this, 'Check the report', Report.check(this));
      case 'no': { this.closePanel(); const n = Report.number(this, val === 'on'); if (!n) return toast('There are no headings yet'); this.syncContents(); this.commit(); return toast(val === 'on' ? 'Headings numbered' : 'Numbers taken off'); }
      case 'next': return LetterSheets.pick(this, 'Next one like this', 'It opens as a new document. This one stays as it is.', [['', 'Start it clean', 'Headings, tables and labels stay. Words, numbers and dates go'], ['keep', 'Keep my words', 'Only dates and what is in the tables goes']], async k => { const seed = Report.next(this, k === 'keep'); await Editor.open('doc', null, seed); toast('Ready to fill in'); });
    }
  }
};
