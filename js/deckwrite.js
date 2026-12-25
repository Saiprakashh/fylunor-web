/* Fylunor — writing on slides.
 *
 * Ready-made looks for words, capitals and spacing, columns, exact sizes, the
 * words of every slide on one page, fonts and colours for the whole file, and
 * slides and presentations chosen by looking at them.
 */

const DeckWrite = {
  /* ================= ready-made looks ================= */
  /** Each is written the way the file wants it, with the design's own colours, so another design recolours it. */
  ARTS: (() => {
    const c = (n, more = '') => (/^[0-9A-F]{6}$/.test(n) ? `<a:srgbClr val="${n}">${more}</a:srgbClr>` : `<a:schemeClr val="${n}">${more}</a:schemeClr>`), fill = n => `<a:solidFill>${c(n)}</a:solidFill>`, edge = (n, w) => `<a:ln w="${Math.round(w * 12700)}">${fill(n)}</a:ln>`, clear = '<a:noFill/>';
    const mix = (list, ang = 90) => `<a:gradFill><a:gsLst>${list.map((n, i) => `<a:gs pos="${Math.round(i / (list.length - 1) * 100000)}">${c(n)}</a:gs>`).join('')}</a:gsLst><a:lin ang="${ang * 60000}" scaled="0"/></a:gradFill>`;
    const fx = (...x) => `<a:effectLst>${x.join('')}</a:effectLst>`, shade = (n, a, d, b, dir = 45) => `<a:outerShdw blurRad="${Math.round(b * 12700)}" dist="${Math.round(d * 12700)}" dir="${dir * 60000}" algn="tl" rotWithShape="0">${c(n, `<a:alpha val="${a * 1000}"/>`)}</a:outerShdw>`, glow = (n, r, a) => `<a:glow rad="${Math.round(r * 12700)}">${c(n, `<a:alpha val="${a * 1000}"/>`)}</a:glow>`;
    return {
      soft: ['Soft shadow', [fill('accent1'), fx(shade('000000', 38, 2.5, 4))]], hard: ['Hard shadow', [fill('accent1'), fx(shade('accent2', 100, 2.6, 0))]], hollow: ['Only the edge', [clear, edge('accent1', 1.5)]], outline: ['Dark edge', [fill('accent2'), edge('tx1', 1.25)]],
      sticker: ['Sticker', [fill('accent1'), edge('bg1', 2), fx(shade('000000', 55, 1.5, 4))]], glow: ['Glow', [fill('accent1'), fx(glow('accent2', 9, 60))]], neon: ['Neon', [fill('FFFFFF'), edge('accent2', .75), fx(glow('accent2', 12, 85))]], two: ['Two colours', [mix(['accent1', 'accent2'])]],
      side: ['Left to right', [mix(['accent1', 'accent5'], 0)]], sunset: ['Sunset', [mix(['FFC93C', 'FF7B54', 'C2185B'])]], rainbow: ['Rainbow', [mix(['E5484D', 'F2A71B', '2BA84A', '2267D8', '8E44AD'], 0)]], gold: ['Gold', [mix(['F7E49A', 'D4A22B', '8C5E12']), edge('7A5410', .5), fx(shade('000000', 40, 1.5, 2))]],
      silver: ['Silver', [mix(['F4F6F8', 'A9B4BF', '5D6873']), edge('55606B', .5), fx(shade('000000', 40, 1.5, 2))]], fire: ['Two and shadow', [mix(['accent2', 'accent1'], 0), fx(shade('000000', 45, 2, 3))]]
    };
  })(),
  /* What the words are, rather than how they look. */
  KINDS: { huge: ['Very large', { sz: 66, b: true }], title: ['Title', { sz: 40, b: true }], head: ['Heading', { sz: 28, b: true }], body: ['Words', { sz: 20, b: false }], small: ['Small', { sz: 14, b: false }], quote: ['Quote', { sz: 28, b: false, i: true }] },
  PAIRS: [['Poppins', 'Calibri'], ['Montserrat', 'Open Sans'], ['Playfair Display', 'Lato'], ['Lora', 'Open Sans'], ['Oswald', 'Roboto'], ['Bebas Neue', 'Montserrat'], ['Merriweather', 'Open Sans'], ['Raleway', 'Lato'], ['Nunito', 'Nunito'], ['Quicksand', 'Quicksand'], ['Josefin Sans', 'Open Sans'], ['Cinzel', 'Lato'], ['Lobster', 'Nunito'], ['Dancing Script', 'Lato'], ['Fredoka', 'Nunito'], ['Caveat', 'Nunito'], ['Libre Baskerville', 'Lato'], ['Zilla Slab', 'Open Sans'], ['Courier Prime', 'Courier Prime'], ['Calibri', 'Calibri'], ['Arial', 'Arial'], ['Georgia', 'Georgia']],

  async writeAct(a, val) {
    const p = this.p, t = this.picked, done = all => { this.changed(all); this.again(); }, cell = t?.kind === 'table';
    switch (a) {
      /* the words */
      case 'art': { const s = this.ARTS[val]; this.words((x, g, c) => p.style(x, s ? { art: s[1], ...(val === 'hollow' || val === 'sticker' ? { b: true } : {}) } : { art: [] }, g, c)); return this.again(); }
      case 'kindof': { const s = this.KINDS[val]; this.words((x, g, c) => p.style(x, s[1], g, c)); return this.again(); }
      case 'case': this.words((x, g, c) => p.recase(x, val, g, c)); return this.again();
      case 'smallcaps': { const on = t && PtDeep(PtKid(t.e, 'txBody') || t.e, 'rPr').some(r => r.getAttribute('cap') === 'small'); this.words((x, g, c) => p.style(x, { cap: on ? 'none' : 'small' }, g, c)); return this.again(); }
      case 'gap': this.words((x, g, c) => p.style(x, { sp: +val }, g, c)); return this.again();
      case 'before': case 'after': this.words((x, g, c) => p.paras(x, { [a]: +val }, g, c)); return this.again();
      case 'bare': this.words((x, g, c) => { p.style(x, { plain: true }, g, c); p.paras(x, { plain: true }, g, c); }); this.again(); return toast('Back to the look of the design');

      /* their box */
      case 'cols': {
        if (!t?.canType || cell) return; this.stopTyping(); const x = this.picked, n = +val; p.bodyPr(x, { numCol: n, spcCol: n > 1 ? 274320 : 0 }, n > 1 ? 'normAutofit' : undefined); this.show();
        // The first column fills up before the second begins, so the box is only as tall as an even share.
        const now = this.picked, box = now?.in; if (n > 1 && box) { box.style.height = 'auto'; box.style.columnFill = 'balance'; const s = getComputedStyle(box.parentElement), h = box.offsetHeight + parseFloat(s.paddingTop) + parseFloat(s.paddingBottom) + 2; if (h < now.h && !now.empty) p.place(now, { h }); } return done();
      }
      case 'inside': { if (!t?.canType || cell) return; this.stopTyping(); const [x, y] = { none: [0, 0], thin: [45720, 22860], usual: [91440, 45720], wide: [228600, 160020] }[val]; p.bodyPr(this.picked, { lIns: x, rIns: x, tIns: y, bIns: y }); return done(); }
      case 'way': if (!t?.canType || cell) return; this.stopTyping(); p.bodyPr(this.picked, { vert: val }); return done();
      case 'fit': if (!t?.canType || cell) return; this.stopTyping(); p.bodyPr(this.picked, {}, val); return done();
      case 'exact': {
        const b = t, v = Math.max(val === 'x' || val === 'y' ? -200 : .1, Math.min(200, parseFloat(arguments[2]) || 0)) * 96 / 2.54, o = { [val]: v }; if (!b) return;
        if (b.kind === 'pic' && /^[wh]$/.test(val)) o[val === 'w' ? 'h' : 'w'] = v * (val === 'w' ? b.h / b.w : b.w / b.h); p.place(b, o); return done();
      }

      /* the whole file */
      case 'pair': { const f = this.PAIRS[+val]; PptxNew.refont(p, f); return done(true); }
      case 'fromPic': { const got = await Pic.choose('Colours from a picture'); if (!got) return; const c = await this.coloursOf(got.blob, PptxNew.darkOf(p)); PptxNew.recolour(p, c); done(true); return toast('The slides wear its colours now'); }
      case 'ready': return this.putReady(val);
      case 'script': return this.script();
      case 'tongue': try { localStorage.setItem('fylunor.tpl.lang', val); } catch { /* private mode */ } await DeckLang.load(val); return this.again();
      case 'shelf': this.shelf = +val; return this.again();
      case 'oneshelf': this.oneShelf = +val; return this.again();
    }
  },

  /* ================= colours out of a picture ================= */
  /** Ten colours for a design: ink and paper that can be read, and six from the picture. */
  async coloursOf(blob, dark) {
    const s = await this.sized(blob), k = Math.min(1, 120 / Math.max(s.w, s.h)), c = Pic.canvas(Math.max(1, s.w * k), Math.max(1, s.h * k)), g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(s.im, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height).data, bins = new Map();
    const hsl = (r, g, b) => { r /= 255; g /= 255; b /= 255; const x = Math.max(r, g, b), n = Math.min(r, g, b), l = (x + n) / 2, q = x - n; if (!q) return [0, 0, l]; const h = x === r ? (g - b) / q % 6 : x === g ? (b - r) / q + 2 : (r - g) / q + 4; return [(h * 60 + 360) % 360, q / (1 - Math.abs(2 * l - 1)), l]; };
    const hex = (h, s, l) => { const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return `${f(0)}${f(8)}${f(4)}`.toUpperCase(); };
    for (let i = 0; i < d.length; i += 4) { const [h, s, l] = hsl(d[i], d[i + 1], d[i + 2]); if (s < .18 || l < .1 || l > .93) continue; const key = Math.floor(h / 20), b = bins.get(key) || { n: 0, h: 0, s: 0, l: 0 }, w = s; b.n += w; b.h += h * w; b.s += s * w; b.l += l * w; bins.set(key, b); }
    const all = [...bins.values()].sort((a, b) => b.n - a.n).map(b => [b.h / b.n, b.s / b.n, b.l / b.n]), out = [];
    for (const q of all) if (out.length < 6 && !out.some(o => Math.min(Math.abs(o[0] - q[0]), 360 - Math.abs(o[0] - q[0])) < 22)) out.push(q);
    const h0 = out[0]?.[0] ?? 210, s0 = out[0]?.[1] ?? .08; for (let i = 0; out.length < 6; i++) out.push([(h0 + [30, 180, 210, 330, 150, 60][i]) % 360, Math.max(.35, s0 * .8), .5]);
    // Strong enough to stand on paper, or bright enough to stand on dark.
    const ac = out.map(([h, s, l]) => hex(h, Math.min(.85, Math.max(.3, s)), dark ? Math.min(.75, Math.max(.6, l)) : Math.min(h > 40 && h < 75 ? .42 : .47, Math.max(.3, l))));
    return [hex(h0, Math.min(.35, s0), .12), dark ? hex(h0, .3, .97) : 'FFFFFF', hex(h0, Math.min(.6, Math.max(.25, s0)), .24), hex(h0, Math.min(.5, Math.max(.2, s0)), .945), ...ac];
  },

  /* ================= looking before choosing ================= */
  /** A small deck in a design, only for pictures of slides. */
  mould(key, like) {
    const all = (this.moulds ||= new Map()), name = key || 'own'; if (all.has(name)) return all.get(name);
    const k = key || PptxNew.keyOf(like), m = PptxNew.make(k || 'white');
    if (!key) { const from = like.xml(PptxNew.themes(like)[0]).documentElement, take = n => new XMLSerializer().serializeToString(PtPath(from, 'themeElements', n)); for (const n of ['clrScheme', 'fontScheme']) PptxNew.swap(m, n, take(n)); if (!k && Math.abs(like.w / like.h - 16 / 9) > .02) m.resizeTo(like.w, like.h); }
    all.set(name, m); return m;
  },
  noMoulds() { for (const m of this.moulds?.values() || []) m.close(); this.moulds = null; this.peek?.disconnect(); },
  /** Slides are drawn when they come into sight. */
  peeks(el) {
    this.moulds?.get('own')?.close(); this.moulds?.delete('own'); this.peek?.disconnect(); const list = $$('[data-see]', el); if (!list.length) return;
    this.peek = new IntersectionObserver(l => { for (const x of l) if (x.isIntersecting) { this.peek.unobserve(x.target); this.draws(x.target); } }, { root: $('#sl-panel'), rootMargin: '200px' }); for (const i of list) this.peek.observe(i);
  },
  draws(i) {
    try {
      const [kind, a, b] = i.dataset.see.split('|'), start = kind === 'start' ? DeckLang.start(a, b) : null, m = this.mould(start?.design, this.p), s = start ? start.slides[0] : DeckLang.one(a, b)[1], part = PptxNew.slide(m, s); m.now = part; const e = m.draw(part);
      e.style.transform = `scale(${i.clientWidth / m.w})`; e.style.transformOrigin = '0 0'; i.replaceChildren(e); m.dropSlide(m.slides.length - 1);
    } catch (err) { console.error(err); }
  },
  async putReady(val) {
    const [g, i] = val.split('|'), s = DeckLang.one(g, i)[1], p = this.p; this.stopTyping(); this.picked = null; const part = PptxNew.slide(p, s, this.at + 1); void part; this.at++; this.closePanel(true); this.changed(true); this.rail.children[this.at]?.scrollIntoView({ inline: 'center', block: 'nearest' });
  },
  startsFor(q) {
    return q.trim() ? DeckLang.find(q) : Object.values(DECK_GROUPS)[this.shelf || 0];
  },
  startTiles(q = '') {
    const l = this.startsFor(q), lang = DeckLang.now(q); return l.length ? l.map(k => `<button type="button" data-sl="start" data-val="${k}"><i data-see="start|${k}|${lang}" style="aspect-ratio:16 / 9"></i><span lang="${lang}">${DeckLang.start(k, lang).label}</span></button>`).join('') : '<p class="fq-none">Nothing by that name. Try another word, or begin with an empty one.</p>';
  },
  /** What a panel needs once it is on the page. */
  wired(el) {
    this.peeks(el); const f = $('#ds-find', el); if (f) {
      const list = () => { $('#ds-shelves').hidden = Boolean(f.value.trim()); $('#ds-list').innerHTML = this.startTiles(f.value); this.peeks(el); };
      f.oninput = () => { list(); const l = DeckLang.asked(f.value); if (l !== DeckLang.now(f.value)) DeckLang.load(l).then(ok => { if (ok && f.isConnected && DeckLang.asked(f.value) === l) list(); }); };
    }
    const l = Library.lang(); if ($('.sl-langs', el) && l !== DeckLang.now()) DeckLang.load(l).then(ok => { if (ok && el.isConnected && $('.sl-langs', el) && !$('#ds-find', el)?.value) this.again(); });
    for (const n of $$('[data-exact]', el)) n.onchange = () => { if (n.value !== '') this.writeAct('exact', n.dataset.exact, n.value).catch(err => { console.error(err); toast(err.message); }); };
  },

  /* ================= the words of every slide ================= */
  /** Spoken aloud, people manage about 130 words in a minute. */
  PACE: 130,
  tally() {
    const p = this.p, n = s => (String(s).match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’.-]*/gu) || []).length; let words = 0, say = 0;
    for (const s of p.slides) { const r = p.readSlide(s), w = n([r.title, ...r.body].join(' ')), k = n(p.notes(s)); words += w; if (!p.hidden(s)) say += k || w; } return { slides: p.slides.length, words, minutes: Math.max(1, Math.round(say / this.PACE)) };
  },
  script() {
    this.stopTyping(); this.closePanel(true); const p = this.p, c = this.tally(), keep = p.now, rows = p.slides.map((s, i) => {
      p.now = s; p.draw(s); const boxes = p.things.filter(t => t.canType && !t.group && t.kind === 'sp' && !/^(dt|ftr|sldNum|pic)$/.test(t.ph || '') && (t.ph || !t.empty)).map(t => ({ t: { e: t.e, part: t.part }, was: p.lines(PtKid(t.e, 'txBody')).map(l => l.replace(/\n/g, ' ')).join('\n'), title: /^(title|ctrTitle)$/.test(t.ph) })); boxes.sort((a, b) => b.title - a.title); return { s, i, boxes, notes: p.notes(s) };
    }); p.now = keep; p.draw(this.slide);
    const tall = s => Math.min(8, Math.max(1, s.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 42)), 0)));
    Sheet.open(`<div id="sw-all"><h2 id="sheet-title">Words of every slide</h2><p class="sheet-sub">${c.slides} slide${c.slides === 1 ? '' : 's'}, ${c.words} word${c.words === 1 ? '' : 's'}, about ${c.minutes} minute${c.minutes === 1 ? '' : 's'} to say. Every line is a point of its own.</p>
      ${rows.map(r => `<section class="sw-one"><b>${r.i + 1}</b><div>${r.boxes.map((b, k) => `<textarea class="${b.title ? 'is-title' : ''}" data-at="${r.i}" data-box="${k}" rows="${tall(b.was)}" placeholder="${b.title ? 'Title' : 'Words'}" aria-label="${b.title ? 'Title' : 'Words'} of slide ${r.i + 1}">${esc(b.was)}</textarea>`).join('')}<textarea class="is-note" data-at="${r.i}" data-box="note" rows="${tall(r.notes)}" placeholder="What you say here. Only you see it" aria-label="Notes for slide ${r.i + 1}">${esc(r.notes)}</textarea></div></section>`).join('')}
      <div class="sw-foot"><button type="button" class="btn btn-primary" id="sw-ok">Save the words</button></div></div>`);
    const all = $('#sw-all'); all.addEventListener('input', e => { if (e.target.matches('textarea')) e.target.rows = tall(e.target.value); });
    $('#sw-ok').onclick = () => {
      let n = 0; for (const x of $$('textarea', all)) { const r = rows[+x.dataset.at], v = x.value.replace(/\r/g, ''); if (x.dataset.box === 'note') { if (v !== r.notes) { p.setNotes(r.s, v); n++; } } else { const b = r.boxes[+x.dataset.box]; if (v !== b.was) { p.reword(b.t, v); n++; } } }
      Sheet.close(); if (!n) return; this.picked = null; this.changed(true); toast('Saved. Undo brings the old words back.');
    };
  }
};

const DeckWritePanels = {
  styles() {
    const p = this.p, fam = p.family(this.slide), doc = p.xml('ppt/presentation.xml'), bg = this.paper.firstChild ? getComputedStyle(this.paper.firstChild).backgroundColor : '#fff';
    const see = l => { const k = p.look([p.frag(doc, `<a:rPr b="1" sz="2600">${l.join('')}</a:rPr>`)], fam); return Pptx.lookCss({ ...k, font: this.lookNow().font && DocHtml.FONTS[this.lookNow().font]?.word || k.font }).replace(/"/g, "'"); };
    return `<div class="dp-back"><button type="button" class="dp-chip" data-sl="panel" data-val="text">${icon('i-chev')}Words</button><b>Ready-made looks</b></div>
      <p class="dp-label">What the words are</p><div class="dp-row">${Object.entries(this.KINDS).map(([k, [l]]) => `<button type="button" class="dp-chip" data-sl="kindof" data-val="${k}">${l}</button>`).join('')}</div>
      <p class="dp-label">How they look</p><div class="sl-arts"><button type="button" data-sl="art" data-val="plain" aria-label="Plain"><i style="background:${bg}"><span style="font-size:27px;font-weight:700;color:${this.p.color(p.frag(doc, '<a:solidFill><a:schemeClr val="tx1"/></a:solidFill>'), fam)?.hex || '#000'}">Aa</span></i><em>Plain</em></button>${Object.entries(this.ARTS).map(([k, [l, x]]) => `<button type="button" data-sl="art" data-val="${k}"><i style="background:${bg}"><span style="${see(x)}">Aa</span></i><em>${l}</em></button>`).join('')}</div>`;
  },
  spacing() {
    const t = this.picked, box = t?.canType && t.kind !== 'table', bp = box ? PtKid(PtKid(t.e, 'txBody'), 'bodyPr') : null, at = n => bp?.getAttribute(n), chip = (act, val, body, on) => `<button type="button" class="dp-chip${on ? ' on' : ''}" data-sl="${act}" data-val="${val}">${body}</button>`, r = PtDeep(PtKid(t?.e, 'txBody') || t?.e, 'rPr')[0], gap = r?.hasAttribute('spc') ? +r.getAttribute('spc') / 100 : 0, one = PtDeep(PtKid(t?.e, 'txBody') || t?.e, 'pPr')[0], sp = n => { const k = PtKid(PtKid(one, n), 'spcPts'); return k ? PtNum(k, 'val') / 100 : null; }, ins = at('lIns');
    return `<div class="dp-back"><button type="button" class="dp-chip" data-sl="panel" data-val="text">${icon('i-chev')}Words</button><b>Capitals, spacing and columns</b></div>
      <p class="dp-label">Capitals</p><div class="dp-row">${chip('case', 'up', 'ALL CAPITALS')}${chip('case', 'low', 'all small')}${chip('case', 'title', 'Each Word')}${chip('case', 'say', 'Like a sentence')}${chip('smallcaps', '', '<span style="font-variant-caps:small-caps">Small Capitals</span>', r?.getAttribute('cap') === 'small')}</div>
      <p class="dp-label">Between letters</p><div class="dp-row">${[[-1, 'Close'], [0, 'Usual'], [1.5, 'Loose'], [4, 'Wide'], [8, 'Very wide']].map(([v, n]) => chip('gap', v, n, gap === v)).join('')}</div>
      <p class="dp-label">Before each point</p><div class="dp-row">${[0, 6, 10, 18, 30].map(v => chip('before', v, v ? `${v}` : 'None', sp('spcBef') === v)).join('')}</div>
      <p class="dp-label">After each point</p><div class="dp-row">${[0, 6, 10, 18, 30].map(v => chip('after', v, v ? `${v}` : 'None', sp('spcAft') === v)).join('')}</div>
      ${box ? `<p class="dp-label">Columns</p><div class="dp-row">${[1, 2, 3, 4].map(v => chip('cols', v, v, (t.cols || 1) === v)).join('')}</div>
      <p class="dp-label">Room inside the box</p><div class="dp-row">${[['none', 'None', '0'], ['thin', 'A little', '45720'], ['usual', 'Usual', '91440'], ['wide', 'Wide', '228600']].map(([v, n, k]) => chip('inside', v, n, (ins ?? '91440') === k)).join('')}</div>
      <p class="dp-label">When there are too many words</p><div class="dp-row">${chip('fit', 'normAutofit', 'Make them smaller', t.fit === 'normAutofit')}${chip('fit', 'spAutoFit', 'Make the box taller', t.fit === 'spAutoFit')}${chip('fit', 'noAutofit', 'Leave it', !t.fit || t.fit === 'noAutofit')}</div>
      <p class="dp-label">Which way they run</p><div class="dp-row">${chip('way', 'horz', 'Across', !at('vert') || at('vert') === 'horz')}${chip('way', 'vert', 'Down', at('vert') === 'vert')}${chip('way', 'vert270', 'Up', at('vert') === 'vert270')}</div>` : ''}
      <div class="dp-row" style="margin-top:var(--s4)">${chip('bare', '', 'Take every look away')}</div>`;
  },
  ready() {
    const names = Object.keys(DECK_ONES), n = this.oneShelf || 0, g = names[n], lang = DeckLang.now();
    return `<div class="dp-back"><button type="button" class="dp-chip" data-sl="panel" data-val="new">${icon('i-chev')}New slide</button><b>Ready-made slides</b></div>${DeckLang.row()}<div class="dp-row is-scroll">${names.map((k, i) => `<button type="button" class="dp-chip${i === n ? ' on' : ''}" data-sl="oneshelf" data-val="${i}" lang="${lang}">${DeckLang.say(lang, '', k)}</button>`).join('')}</div>
      <div class="sl-picks is-wide">${DECK_ONES[g].map((_, i) => `<button type="button" data-sl="ready" data-val="${g}|${i}"><i data-see="one|${g}|${i}" style="aspect-ratio:${this.p.w} / ${this.p.h}"></i><span lang="${lang}">${DeckLang.one(g, i, lang)[0]}</span></button>`).join('')}</div>`;
  },
  pairs() {
    const now = PtDeep(this.p.xml(PptxNew.themes(this.p)[0]), 'latin').slice(0, 2).map(e => e.getAttribute('typeface')).join('|'), css = f => Pptx.family(f).replace(/"/g, "'");
    return `<div class="dp-back"><button type="button" class="dp-chip" data-sl="panel" data-val="design">${icon('i-chev')}Design</button><b>Fonts of all slides</b></div><p class="tiny">The first is for titles, the second for everything else. Words with a font of their own keep it.</p>
      <div class="sl-pairs">${this.PAIRS.map((f, i) => `<button type="button" class="${f.join('|') === now ? 'on' : ''}" data-sl="pair" data-val="${i}"><b style="font-family:${css(f[0])}">${f[0]}</b><span style="font-family:${css(f[1])}">${f[1]}</span></button>`).join('')}</div>`;
  }
};
