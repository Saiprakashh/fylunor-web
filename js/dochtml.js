/* Fylunor — what a document is allowed to contain.
 *
 * A document is stored as HTML, and three things now read that HTML and draw
 * it: the editor, the PDF writer and the Word writer. They can only agree if
 * the vocabulary is small and known, so everything that enters a document —
 * opened, pasted, restored — goes through clean() first.
 *
 * Blocks:  h1 h2 h3 p blockquote pre ul ol li table hr
 *          h1.title, p.subtitle, ul.todo > li[data-done], hr.pb (page break)
 *          ol.toc > li[data-lv][data-pg]   contents, always made from the headings
 *          ol.toc.refs > li[data-to][data-s]   the list of sources, always made from
 *                              the mentions of them (js/doccite.js)
 *          colgroup > col[width%], td[colspan][rowspan], td[data-sum] (a total)
 *          p.caption (under a picture), hr.two, hr.three and hr.one (columns start,
 *                              end), hr.cb (on to the next column)
 *          hr.turn and hr.back (pages turned sideways start, end)
 *          h1-h3[data-id]      a heading something in the text points at
 *          table.bx (a text box), p.free (holds a shape laid anywhere)
 *          table[data-sc]      copied from paper (js/scansheet.js): close cells; tr[data-h]
 *                              is how tall a row is in points, td[data-nb] has no lines
 *          js/docplus.js: table designs, bookmarks, lists of tables, dotted tabs
 * Inline:  b i u s sub sup a span br img
 *          sup.fn[data-note]   a footnote. Its words travel with its mark, so
 *                              moving or copying a sentence takes them along.
 *          span.cm[data-c][data-note]   a comment. Never printed.
 *          span.shp[data-k]…   a shape, a chart or a QR code, drawn from its settings
 *                              (js/docshape.js, docchart.js, docqr.js)
 *          span.xr[data-k]…    the number of a figure, or a mention of one, of a
 *                              heading or of a page (js/docrefs.js), or of a
 *                              source (js/doccite.js)
 *          span.eq[data-m]     an equation, drawn from its line (js/docmath.js)
 *          span.ti, span.td    words added and deleted, not yet accepted; on a
 *                              block, data-pi and data-pd (js/doctrack.js)
 * Styles:  only the ones in STYLES, because the writers know only those.
 *
 * Pictures are kept only when they are stored in the document. A picture on
 * somebody's server would be blank offline and in every export, and would tell
 * that server each time the document is opened.
 */
/* A family for each script rather than one for all three: a browser picks the
   weight before it looks for the letter, so one family that has a bold for
   English and none for Hindi would lose the Hindi altogether. */
const SANS = 'Arial, Roboto, Helvetica, sans-serif', SERIF = '"Noto Serif", Times, serif';
const own = (k, then) => `"Fy ${k}", "Fy ${k} hi", "Fy ${k} te", ${then}`;

const DocHtml = {
  KEEP: new Set(('h1 h2 h3 p blockquote pre ul ol li table colgroup col thead tbody tr td th hr ' +
                 'b i u s sub sup a span br img').split(' ')),
  RENAME: { strong: 'b', em: 'i', ins: 'u', strike: 's', del: 's', h4: 'h3', h5: 'h3', h6: 'h3',
            div: 'p', section: 'p', article: 'p', main: 'p', header: 'p', footer: 'p', figure: 'p',
            figcaption: 'p', address: 'p', dt: 'p', dd: 'p', font: 'span', code: 'span', mark: 'span',
            dl: null, tfoot: 'tbody', caption: 'p' },
  DROP: 'script,style,iframe,object,embed,link,meta,title,template,noscript,svg,video,audio,form,input,button,select,textarea',
  BLOCK: 'h1,h2,h3,p,blockquote,pre,ul,ol,li,table,hr,td,th',
  CLASSES: { h1: ['title'], p: ['subtitle', 'caption', 'drop'], table: ['plain'], ul: ['todo'], ol: ['toc', 'dc', 'la', 'ua', 'lr', 'ur'], hr: ['pb', 'two', 'three', 'one', 'cb', 'turn', 'back'] },
  MARKS: 'hr.two,hr.three,hr.one,hr.cb,hr.turn,hr.back',   // where the page changes, which is not a line anyone drew

  SIZE: [5, 200],             // points: the smallest and largest words can be

  /* ---------- how a list is numbered ----------
     Said on the list, and only when it is not what its place would give it:
     1 2 3, then a b c inside that, then i ii iii. [CSS and Google, HTML, Word] */
  NUMBERS: { dc: ['decimal', '1', 'decimal'], la: ['lower-alpha', 'a', 'lowerLetter'], ua: ['upper-alpha', 'A', 'upperLetter'], lr: ['lower-roman', 'i', 'lowerRoman'], ur: ['upper-roman', 'I', 'upperRoman'] },
  usual(ol) { let n = 0; for (let p = ol.parentElement?.closest('ol'); p; p = p.parentElement?.closest('ol')) n++; return ['dc', 'la', 'lr'][n % 3]; },
  numbers(ol) { return Object.keys(this.NUMBERS).find(k => ol.classList.contains(k)) || this.usual(ol); },
  setNumbers(ol, k) { ol.classList.remove(...Object.keys(this.NUMBERS)); if (k && k !== this.usual(ol)) ol.classList.add(k); if (!ol.className) ol.removeAttribute('class'); },
  /** What a list from somewhere else says of itself. */
  saysNumbers(ol) {
    const css = (ol.style.listStyleType || ol.querySelector(':scope > li')?.style.listStyleType || '').replace('latin', 'alpha'), type = ol.getAttribute('type');
    return Object.keys(this.NUMBERS).find(k => ol.classList.contains(k)) || Object.keys(this.NUMBERS).find(k => this.NUMBERS[k][0] === css) || Object.keys(this.NUMBERS).find(k => this.NUMBERS[k][1] === type);
  },
  label(n, k) {
    let s = '';
    if (/a$/.test(k)) for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(97 + (n - 1) % 26) + s;
    else if (/r$/.test(k)) for (const [v, r] of [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]) while (n >= v) { s += r; n -= v; }
    else return String(n);
    return k[0] === 'u' ? s.toUpperCase() : s;
  },

  /* Fonts the PDF and Word writers can both produce. The first name is what
     Word is told; the rest are what a phone has that looks closest. */
  FONTS: {
    sans:     { label: 'Arial',       word: 'Arial',                css: SANS },
    calibri:  { label: 'Calibri',     word: 'Calibri',              css: own('calibri', SANS) },
    serif:    { label: 'Times',       word: 'Times New Roman',      css: `"Times New Roman", ${SERIF}` },
    cambria:  { label: 'Cambria',     word: 'Cambria',              css: own('cambria', SERIF) },
    georgia:  { label: 'Georgia',     word: 'Georgia',              css: own('georgia', SERIF) },
    garamond: { label: 'Garamond',    word: 'Garamond',             css: own('garamond', SERIF) },
    poppins:  { label: 'Poppins',     word: 'Poppins',              css: own('poppins', SANS) },
    playfair: { label: 'Playfair',    word: 'Playfair Display',     css: own('playfair', SERIF) },
    oswald:   { label: 'Oswald',      word: 'Oswald',               css: own('oswald', SANS) },
    comic:    { label: 'Comic',       word: 'Comic Sans MS',        css: own('comic', SANS) },
    hand:     { label: 'Handwriting', word: 'Segoe Print',          css: own('hand', SANS) },
    script:   { label: 'Fancy',       word: 'Edwardian Script ITC', css: own('script', SERIF) },
    mono:     { label: 'Courier',     word: 'Courier New',          css: '"Courier New", "Cutive Mono", Courier, monospace' },
    montserrat:   { label: 'Montserrat',   word: 'Montserrat',        css: own('montserrat', SANS) },
    opensans:     { label: 'Open Sans',    word: 'Open Sans',         css: own('opensans', SANS) },
    roboto:       { label: 'Roboto',       word: 'Roboto',            css: own('roboto', SANS) },
    lato:         { label: 'Lato',         word: 'Lato',              css: own('lato', SANS) },
    raleway:      { label: 'Raleway',      word: 'Raleway',           css: own('raleway', SANS) },
    nunito:       { label: 'Nunito',       word: 'Nunito',            css: own('nunito', SANS) },
    quicksand:    { label: 'Quicksand',    word: 'Quicksand',         css: own('quicksand', SANS) },
    josefin:      { label: 'Josefin',      word: 'Josefin Sans',      css: own('josefin', SANS) },
    lora:         { label: 'Lora',         word: 'Lora',              css: own('lora', SERIF) },
    merriweather: { label: 'Merriweather', word: 'Merriweather',      css: own('merriweather', SERIF) },
    baskerville:  { label: 'Baskerville',  word: 'Libre Baskerville', css: own('baskerville', SERIF) },
    crimson:      { label: 'Crimson',      word: 'Crimson Text',      css: own('crimson', SERIF) },
    slab:         { label: 'Slab',         word: 'Zilla Slab',        css: own('slab', SERIF) },
    cinzel:       { label: 'Cinzel',       word: 'Cinzel',            css: own('cinzel', SERIF) },
    bebas:        { label: 'Bebas',        word: 'Bebas Neue',        css: own('bebas', SANS) },
    lobster:      { label: 'Lobster',      word: 'Lobster',           css: own('lobster', SERIF) },
    dancing:      { label: 'Dancing',      word: 'Dancing Script',    css: own('dancing', SERIF) },
    caveat:       { label: 'Caveat',       word: 'Caveat',            css: own('caveat', SANS) },
    typewriter:   { label: 'Typewriter',   word: 'Courier Prime',     css: own('typewriter', '"Courier New", Courier, monospace') },
    fredoka:      { label: 'Fredoka',      word: 'Fredoka',           css: own('fredoka', SANS) },
    jetbrains:    { label: 'JetBrains Mono', word: 'JetBrains Mono', css: own('jetbrains', 'Consolas, monospace') },
    firacode:     { label: 'Fira Code', word: 'Fira Code', css: own('firacode', 'Consolas, monospace') },
    sourcecode:   { label: 'Source Code', word: 'Source Code Pro', css: own('sourcecode', 'Consolas, monospace') },
    robotomono:   { label: 'Roboto Mono', word: 'Roboto Mono', css: own('robotomono', 'Consolas, monospace') },
    plexmono:     { label: 'Plex Mono', word: 'IBM Plex Mono', css: own('plexmono', 'Consolas, monospace') },
    inconsolata:  { label: 'Inconsolata', word: 'Inconsolata', css: own('inconsolata', 'Consolas, monospace') },
    spacemono:    { label: 'Space Mono', word: 'Space Mono', css: own('spacemono', 'Consolas, monospace') },
    anonymous:    { label: 'Anonymous', word: 'Anonymous Pro', css: own('anonymous', 'Consolas, monospace') },
    atkinson:     { label: 'Atkinson', word: 'Atkinson Hyperlegible', css: own('atkinson', SANS) }
  },

  /* What other programs call each of them. The first name in a list that means
     something is the one that counts: the rest are only there in case. */
  NAMES: [
    ['montserrat', /^montserrat/], ['opensans', /^open sans/], ['roboto', /^roboto$/], ['lato', /^lato/], ['raleway', /^raleway/], ['nunito', /^nunito/], ['quicksand', /^quicksand/], ['josefin', /^josefin/],
    ['lora', /^lora\b/], ['merriweather', /^merriweather(?! sans)/], ['baskerville', /baskerville/], ['crimson', /^crimson/], ['slab', /^(zilla slab|rockwell|roboto slab)/], ['cinzel', /^(cinzel|trajan)/],
    ['bebas', /^bebas/], ['lobster', /^lobster/], ['dancing', /^dancing script/], ['caveat', /^caveat/], ['typewriter', /^(courier prime|american typewriter|special elite)/], ['fredoka', /^fredoka/],
    ['jetbrains', /^jetbrains/], ['firacode', /^fira (code|mono)/], ['sourcecode', /^source code/], ['robotomono', /^roboto mono/], ['plexmono', /^ibm plex mono/], ['inconsolata', /^inconsolata/], ['spacemono', /^space mono/], ['anonymous', /^anonymous pro/], ['atkinson', /^atkinson/],
    ['calibri', /^(calibri|carlito)/], ['cambria', /^(cambria|caladea)/], ['georgia', /^(georgia|gelasio)/], ['garamond', /garamond/], ['poppins', /^poppins/],
    ['playfair', /^(playfair|bodoni|didot)/], ['oswald', /^(oswald|impact|anton\b)/], ['comic', /^comic/], ['hand', /^(kalam|segoe print|ink free|bradley hand)/],
    ['script', /^(great vibes|edwardian script|brush script|monotype corsiva|lucida (calligraphy|handwriting)|segoe script)/],
    ['mono', /courier|mono|consol|menlo/], ['serif', /times|(^|\s)serif/], ['sans', /arial|roboto|helvetica|sans|segoe|verdana|tahoma/]
  ],

  /** Which of ours a CSS font list is, or '' when it names none. */
  fontKey(css) {
    for (const x of String(css || '').toLowerCase().split(',')) {
      const s = x.replace(/["']/g, '').trim(), own = s.startsWith('fy ') && this.FONTS[s.slice(3)] ? s.slice(3) : '';
      const hit = own || this.NAMES.find(([, re]) => re.test(s))?.[0];
      if (hit) return hit;
    }
    return '';
  },

  /** '#rrggbb' from any colour a style can hold; '' for none or see-through. */
  hex(c) {
    const s = String(c || '').trim().toLowerCase();
    let m = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
    if (m) return '#' + (m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1]);
    m = s.match(/^rgba?\(([^)]+)\)$/);
    if (m) {
      const v = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
      if (v.length > 3 && v[3] < .1) return '';
      return '#' + v.slice(0, 3).map(n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')).join('');
    }
    return { black: '#000000', white: '#ffffff', red: '#ff0000', blue: '#0000ff', green: '#008000', yellow: '#ffff00' }[s] || '';
  },

  /** A length in points; 0 when it is not one we understand. */
  pt(v) {
    const m = String(v || '').match(/^(-?[\d.]+)(pt|px)$/);
    return m ? (m[2] === 'px' ? m[1] * .75 : +m[1]) : 0;
  },

  /** The styles that survive, normalised. Everything else is dropped. */
  styleOf(el, tag) {
    const s = el.style, out = [];
    const put = (k, v) => { if (v) out.push(`${k}:${v}`); };
    const block = /^(h1|h2|h3|p|blockquote|pre|li|td|th)$/.test(tag);
    if (block) {
      put('text-align', { center: 'center', right: 'right', end: 'right', justify: 'justify' }[s.textAlign || el.getAttribute('align')]);
      const lh = parseFloat(s.lineHeight);
      if (lh >= .8 && lh <= 4 && /^[\d.]+$/.test(s.lineHeight)) put('line-height', String(lh));
      const ind = this.pt(s.marginLeft);
      if (ind > 0) put('margin-left', `${Math.min(216, Math.round(ind))}pt`);
      // Space above and below, where someone chose it. Zero is a choice too.
      if (!/^t[dh]$/.test(tag)) {
        for (const k of ['margin-top', 'margin-bottom']) {
          const v = s.getPropertyValue(k);
          if (/^-?[\d.]+(pt|px)?$/.test(v)) put(k, `${Math.max(0, Math.min(144, Math.round(this.pt(v))))}pt`);
        }
      } else {
        const fill = this.hex(s.backgroundColor || el.getAttribute('bgcolor'));
        if (fill) put('background-color', fill);
      }
    }
    if (tag === 'col') {
      const w = String(s.width || '').match(/^([\d.]+)%$/);
      if (w) put('width', `${Math.max(3, Math.min(100, Math.round(w[1] * 10) / 10))}%`);
    }
    if (tag === 'img') {
      const w = String(s.width || '').match(/^([\d.]+)%$/);
      put('width', `${w ? Math.max(3, Math.min(100, Math.round(w[1] * 10) / 10)) : 100}%`);
    }
    if (tag === 'span' || tag === 'a') {
      const colour = this.hex(s.color || el.getAttribute('color'));
      if (colour) put('color', colour);
      const bg = this.hex(s.backgroundColor);
      if (bg && bg !== '#ffffff') put('background-color', bg);
      const size = this.pt(s.fontSize);
      if (size) put('font-size', `${Math.max(this.SIZE[0], Math.min(this.SIZE[1], Math.round(size * 2) / 2))}pt`);
      const f = this.fontKey(s.fontFamily || el.getAttribute('face'));
      if (f) put('font-family', this.FONTS[f].css.replace(/"/g, "'"));
    }
    return out.join(';');
  },

  clean(html) {
    const src = document.implementation.createHTMLDocument('');
    src.body.innerHTML = String(html ?? '').replace(/<!--[\s\S]*?-->/g, '');
    for (const el of src.body.querySelectorAll(this.DROP)) el.remove();
    const out = document.implementation.createHTMLDocument('');

    const inline = n => n.nodeType === 3 || (n.nodeType === 1 && !n.matches(this.BLOCK));

    const copy = (from, to, pre) => {
      for (const n of [...from.childNodes]) {
        if (n.nodeType === 3) {
          to.append(out.createTextNode(pre ? n.nodeValue : n.nodeValue.replace(/[\t\n\r ]+/g, ' ')));
          continue;
        }
        if (n.nodeType !== 1) continue;
        let tag = n.tagName.toLowerCase();
        if (tag in this.RENAME) tag = this.RENAME[tag];
        // Google Docs wraps a whole paste in a <b> that says it is not bold.
        if (tag === 'b' && /^(normal|400)$/.test(n.style.fontWeight)) { copy(n, to, pre); continue; }
        if (!tag || !this.KEEP.has(tag)) { copy(n, to, pre); continue; }

        /* A container of blocks is not itself a paragraph: unwrap it, or the
           page would hold paragraphs inside paragraphs. */
        if (/^(p|blockquote|h1|h2|h3|span|a|b|i|u|s)$/.test(tag) &&
            n.querySelector('p,div,h1,h2,h3,h4,ul,ol,table,blockquote,pre,hr')) { copy(n, to, pre); continue; }

        /* A table inside a table cell is not something a phone page or either
           writer can show, so its words come out as lines of the cell. */
        if (/^(table|thead|tbody|tr|td|th|colgroup|col)$/.test(tag) && to.closest('td,th,li') &&
            !(tag === 'td' || tag === 'th' ? to.tagName === 'TR' : false)) {
          if (/^col/.test(tag)) continue;
          if (/^t[dh]$/.test(tag) && !n.querySelector('p,div,h1,h2,h3,ul,ol,table,blockquote,pre')) {
            const line = out.createElement('p'); to.append(line); copy(n, line, pre);
          } else copy(n, to, pre);
          continue;
        }

        if (tag === 'span' && n.classList.contains('eq')) {
          const eq = DocMath.from(n, out);
          if (eq) to.append(pre ? out.createTextNode(eq.getAttribute('data-m')) : eq);
          continue;
        }
        if (tag === 'span' && n.classList.contains('tb')) { to.append(pre ? out.createTextNode('\u2003') : DocTab.from(n, out)); continue; }
        if (tag === 'span' && n.classList.contains('xr')) {
          const x = DocRefs.from(n, out);
          if (x && !to.closest('.xr')) to.append(pre ? out.createTextNode(x.textContent) : x); else copy(n, to, pre);
          continue;
        }
        if (/^(SPAN)$/.test(n.tagName) && (n.classList.contains('ti') || n.classList.contains('td')) && !pre) {
          const k = n.classList.contains('td') ? 'td' : 'ti';
          const m = DocTrack.mark(k, out, { by: (n.getAttribute('data-by') || '').slice(0, 80), at: (n.getAttribute('data-at') || '').slice(0, 30) });
          to.append(m); copy(n, m, pre);
          if (!m.childNodes.length) m.remove();
          continue;
        }
        if (tag === 'span' && n.classList.contains('shp')) {
          if (!pre) to.append(DocShape.from(n, out));
          continue;
        }
        // Laid anywhere on the page, which only something at the top level can be.
        if (tag === 'p' && to === out.body && n.classList.contains('free') && n.querySelector('.shp')) { to.append(DocShape.holderFrom(n, out)); continue; }

        if (tag === 'img') {
          const s = n.getAttribute('src') || '';
          if (!/^data:image\/(png|jpe?g|webp|gif)/i.test(s)) continue;
          const img = out.createElement('img');
          img.setAttribute('src', s);
          img.setAttribute('alt', n.getAttribute('alt') || '');
          img.setAttribute('style', this.styleOf(n, 'img'));
          to.append(img);
          continue;
        }

        // A footnote is one thing, not text: its number is worked out below.
        if (tag === 'sup' && n.classList.contains('fn')) {
          const note = (n.getAttribute('data-note') || '').trim();
          if (!note || pre || to.closest('.fn,.toc')) continue;
          const fn = out.createElement('sup');
          fn.className = 'fn'; fn.setAttribute('data-note', note.slice(0, 4000)); fn.textContent = '1';
          to.append(fn);
          continue;
        }

        const st = this.styleOf(n, tag);
        if (tag === 'span' && n.classList.contains('cm') && n.getAttribute('data-note')?.trim() && !pre) {
          const cm = out.createElement('span');
          cm.className = 'cm';
          if (st) cm.setAttribute('style', st);
          for (const [k, max] of [['data-c', 40], ['data-note', 4000], ['data-by', 80], ['data-at', 30]]) {
            const v = (n.getAttribute(k) || '').trim().slice(0, max);
            if (v || k === 'data-c') cm.setAttribute(k, v || 'c');
          }
          to.append(cm);
          copy(n, cm, pre);
          if (!cm.textContent && !cm.querySelector('img,.shp,.eq,.tb')) cm.remove();
          continue;
        }
        /* A span carrying nothing is only a wrapper left behind by an edit. Bold
           and the like may be written as its style, which is how Google Docs does it. */
        if (tag === 'span') {
          const fs = n.style.fontStyle === 'italic', fw = /bold|[6-9]00/.test(n.style.fontWeight);
          const deco = n.style.textDecorationLine || n.style.textDecoration || '';
          let host = to;
          if (st) { host = out.createElement('span'); host.setAttribute('style', st); to.append(host); }
          for (const [on, t] of [[fw, 'b'], [fs, 'i'], [/underline/.test(deco), 'u'], [/line-through/.test(deco), 's']]) {
            if (on) { const w = out.createElement(t); host.append(w); host = w; }
          }
          copy(n, host, pre);
          continue;
        }

        const el = out.createElement(tag);
        if (st) el.setAttribute('style', st);
        if (tag === 'a') {
          const href = (n.getAttribute('href') || '').trim();
          if (/^(https?:|mailto:|tel:)/i.test(href)) el.setAttribute('href', href);
        }
        const cls = (this.CLASSES[tag] || []).filter(c => n.classList.contains(c));
        if (tag === 'p' && /^(FIGCAPTION|CAPTION)$/.test(n.tagName)) cls.push('caption');
        if (cls.length) el.className = cls[0];
        if (cls[0] === 'toc' && n.classList.contains('refs')) { el.className = 'toc refs'; if (DocCite.STYLES[n.getAttribute('data-st')]) el.setAttribute('data-st', n.getAttribute('data-st')); }
        if (cls[0] === 'toc' && n.classList.contains('figs') && DocRefs.LABEL.test(n.getAttribute('data-l') || '')) { el.className = 'toc figs'; el.setAttribute('data-l', n.getAttribute('data-l')); }
        if (tag === 'table' && n.hasAttribute('data-sc') && !n.classList.contains('bx')) el.setAttribute('data-sc', '');
        if (tag === 'tr' && /^\d{1,3}(\.\d)?$/.test(n.getAttribute('data-h') || '')) el.setAttribute('data-h', n.getAttribute('data-h'));
        if (tag === 'table' && !cls.length) DocDesign.set(el, n.getAttribute('data-ds'), n.getAttribute('data-dc'));
        if (n.hasAttribute('data-bk') && DocSpot.ON.test(tag) && !to.closest('.toc')) { const k = DocSpot.name(n.getAttribute('data-bk')); if (k) el.setAttribute('data-bk', k); }
        if (/^h[1-3]$/.test(tag) && DocRefs.ID.test(n.getAttribute('data-id') || '')) el.setAttribute('data-id', n.getAttribute('data-id'));
        if (tag === 'table' && to === out.body && n.classList.contains('bx') && n.querySelectorAll('td,th').length === 1) DocShape.boxFrom(n, el);
        if (tag === 'li' && n.hasAttribute('data-done')) el.setAttribute('data-done', '');
        if (/^(p|h1|h2|h3|li|blockquote|tr|hr)$/.test(tag) && !to.closest('.toc') && (tag === 'tr' || !to.closest('td,th') || to.closest('.bx'))) {
          for (const k of ['data-pi', 'data-pd']) if (n.hasAttribute(k)) el.setAttribute(k, n.getAttribute(k).slice(0, 110));
        }
        if (tag === 'li' && to.classList.contains('refs')) {
          const s = DocCite.tidy(n.getAttribute('data-s')), id = n.getAttribute('data-to') || '';
          if (s && DocCite.ID.test(id)) { el.setAttribute('data-to', id); el.setAttribute('data-s', JSON.stringify(s)); if (n.hasAttribute('data-keep')) el.setAttribute('data-keep', ''); }
        } else if (tag === 'li' && to.classList.contains('toc')) {
          el.setAttribute('data-lv', { 2: 2, 3: 3 }[n.getAttribute('data-lv')] || 1);
          if (+n.getAttribute('data-pg')) el.setAttribute('data-pg', +n.getAttribute('data-pg'));
        }
        if (/^t[dh]$/.test(tag)) {
          for (const a of ['colspan', 'rowspan']) {
            const v = parseInt(n.getAttribute(a), 10);
            if (v > 1 && v < 100) el.setAttribute(a, v);
          }
          if (n.hasAttribute('data-sum')) el.setAttribute('data-sum', DocSums.of(n));
          if (n.hasAttribute('data-nb')) el.setAttribute('data-nb', '');
        }
        if (tag === 'ol' && parseInt(n.getAttribute('start'), 10) > 1) el.setAttribute('start', parseInt(n.getAttribute('start'), 10));
        to.append(el);
        if (tag === 'ol' && !el.classList.contains('toc')) this.setNumbers(el, this.saysNumbers(n));
        copy(n, el, pre || tag === 'pre');
      }
    };
    copy(src.body, out.body, false);

    // Loose text at the top level becomes a paragraph, so every line is a block.
    let run = null;
    for (const n of [...out.body.childNodes]) {
      if (!inline(n)) { run = null; continue; }
      if (n.nodeType === 3 && !n.nodeValue.trim() && !run) { n.remove(); continue; }
      if (!run) { run = out.createElement('p'); n.before(run); }
      run.append(n);
    }
    for (const el of out.body.querySelectorAll('ul,ol,table,colgroup,thead,tbody,tr')) {
      for (const n of [...el.childNodes]) if (n.nodeType === 3) n.remove();
    }
    // Widths that no longer match the columns would bend the table out of shape.
    for (const g of out.body.querySelectorAll('colgroup')) {
      const n = this.grid(g.parentElement).cols;
      if (g.children.length !== n || [...g.children].some(c => !c.style.width)) g.remove();
    }
    out.body.querySelectorAll('.fn').forEach((n, i) => { n.textContent = i + 1; });
    for (const c of out.body.querySelectorAll('p.caption')) if (!c.textContent.trim() && !c.querySelector('img')) c.remove();
    this.tidyCols(out.body); DocRefs.sync(out.body); DocSpot.tidy(out.body); out.body.querySelectorAll('table[data-ds]').forEach(t => DocDesign.flat(t));
    for (const b of out.body.querySelectorAll('table.bx')) DocShape.set(b);
    // Somewhere to type, and something for a loose shape to belong to.
    if (out.body.children.length && out.body.lastElementChild.classList.contains('free')) out.body.append(out.createElement('p'));
    // An empty block has no height in the editor and cannot be clicked into.
    for (const el of out.body.querySelectorAll('p,h1,h2,h3,blockquote,li,td,th')) {
      if (!el.childNodes.length || (el.textContent === '' && !el.querySelector('br,img,.shp,.eq,.tb'))) el.append(out.createElement('br'));
    }
    return out.body.innerHTML;
  },

  /**
   * A table as the squares it covers, so merged cells can be reasoned about.
   * @returns { at: [row][col] -> cell, pos: Map(cell -> {r,c,rs,cs}), rows, cols, trs }
   */
  grid(table) {
    const trs = [...table.querySelectorAll('tr')].filter(tr => tr.closest('table') === table);
    const at = trs.map(() => []), pos = new Map();
    trs.forEach((tr, r) => {
      let c = 0;
      for (const cell of tr.children) {
        while (at[r][c]) c++;
        const cs = Math.max(1, cell.colSpan || 1), rs = Math.min(trs.length - r, Math.max(1, cell.rowSpan || 1));
        pos.set(cell, { r, c, rs, cs });
        for (let y = r; y < r + rs; y++) for (let x = c; x < c + cs; x++) at[y][x] = at[y][x] || cell;
        c += cs;
      }
    });
    return { at, pos, trs, rows: trs.length, cols: Math.max(1, ...at.map(r => r.length)) };
  },

  /** Into row r of a grid, before whatever starts at or after column c. */
  seat(g, r, c, n) { const to = [...g.trs[r].children].find(x => g.pos.has(x) && g.pos.get(x).c >= c); if (to) to.before(n); else g.trs[r].append(n); },

  /** Rows taken out, with cells that reach across them made to fit. */
  dropRows(g, from, n) {
    for (const [c, p] of g.pos) {
      const inside = Math.min(p.r + p.rs, from + n) - Math.max(p.r, from), left = p.rs - inside;
      if (inside <= 0 || inside >= p.rs) continue;
      if (left > 1) c.rowSpan = left; else c.removeAttribute('rowspan');
      if (p.r >= from) this.seat(g, from + n, p.c, c);       // it began in a row that is going
    }
    for (let r = from; r < from + n; r++) g.trs[r].remove();
  },

  /** Column widths as shares of 1. Even when the table has none of its own. */
  widths(table, cols = this.grid(table).cols) {
    const w = [...table.querySelectorAll(':scope > colgroup > col')].map(c => parseFloat(c.style.width) || 0);
    if (w.length !== cols || w.some(x => !x)) return Array(cols).fill(1 / cols);
    const sum = w.reduce((a, b) => a + b, 0);
    return w.map(x => x / sum);
  },

  /** Column marks that say nothing new, or that stand where they cannot work. */
  tidyCols(root) {
    const tidy = (sel, of, usual) => {
      let now = usual, last = null, was = usual;
      for (const h of root.querySelectorAll(sel)) {
        if (h.parentElement !== root) { h.remove(); continue; }
        if (h.classList.contains('cb')) { if (now === 1) h.remove(); continue; }
        // One that is followed at once by another never had anything in it.
        if (last && last.nextElementSibling === h) { last.remove(); now = was; }
        const to = of(h);
        if (to === now) { h.remove(); last = null; continue; }
        was = now; now = to; last = h;
      }
      if (last && now !== usual && !last.nextElementSibling) last.remove();
    };
    tidy('hr.two,hr.three,hr.one,hr.cb', h => this.colsOf(h), 1);
    tidy('hr.turn,hr.back', h => h.classList.contains('turn'), false);
  },

  colsOf(h) { return h.classList.contains('three') ? 3 : h.classList.contains('two') ? 2 : 1; },
  COLS: { 1: 'one', 2: 'two', 3: 'three' },
  /** How wide each of `n` columns is in `full` points. */
  colWidth(full, n) { return (full - this.GUTTER * (n - 1)) / n; },

  /** The document cut where its columns or its paper change: [{ cols, turn, kids }]. */
  sections(root) {
    const out = [{ cols: 1, turn: false, kids: [] }];
    for (const n of root.children) {
      const last = out[out.length - 1];
      if (n.matches('hr.two,hr.three,hr.one')) out.push({ ...last, cols: this.colsOf(n), kids: [] });
      else if (n.matches('hr.turn,hr.back')) out.push({ ...last, turn: n.classList.contains('turn'), kids: [] });
      else last.kids.push(n);
    }
    const full = out.filter(s => s.kids.length), brk = n => n?.matches('hr.pb:not([data-pi]):not([data-pd])');
    // Turning the paper starts a new page by itself: a page break there would leave one empty.
    full.forEach((s, i) => { const was = full[i - 1]; if (was && was.turn !== s.turn) { if (brk(was.kids[was.kids.length - 1])) was.kids.pop(); if (brk(s.kids[0])) s.kids.shift(); } });
    // Nor is the empty line kept for writing after a sideways page a page of its own.
    const end = full[full.length - 1], blank = n => n.tagName === 'P' && !n.matches('.free') && !n.textContent.trim() && !n.querySelector('img,.shp,.eq,.tb');
    if (full.length > 1 && end.turn !== full[full.length - 2].turn && end.kids.every(blank)) full.pop();
    const kept = full.filter(s => s.kids.length);
    return kept.length ? kept : [out[0]];
  },
  GUTTER: 24,                 // points between two columns

  /** A heading's words, without the number of a footnote standing in it. */
  headText(h) {
    let el = h;
    if (h.querySelector('.fn,.shp,.eq,.td,.tb')) { el = h.cloneNode(true); el.querySelectorAll('.fn,.shp,.td').forEach(n => n.remove()); el.querySelectorAll('.tb').forEach(n => n.replaceWith(' ')); el.querySelectorAll('.eq').forEach(n => { n.textContent = n.getAttribute('data-m'); }); }
    return el.textContent.trim().replace(/\s+/g, ' ');
  },

  /** The headings a table of contents lists. The title is not one of them. */
  heads(root) {
    return [...root.children].filter(h => /^H[1-3]$/.test(h.tagName) && !h.classList.contains('title') && this.headText(h));
  },

  /** The words only: search, counting and reading aloud. Footnotes come last. */
  text(html, withNotes = true) {
    const d = document.implementation.createHTMLDocument(''), notes = [];
    d.body.innerHTML = DocTrack.clear(String(html ?? ''))
      .replace(/<img\b[^>]*>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|h[1-6]|li|blockquote|pre|tr|div)>/gi, '\n')
      .replace(/<\/t[dh]>/gi, '\t');
    d.body.querySelectorAll('.eq').forEach(n => { n.textContent = withNotes ? n.getAttribute('data-m') || '' : ''; });      // an equation is no words, when they are counted
    d.body.querySelectorAll('.tb').forEach(n => n.replaceWith('\t'));
    d.body.querySelectorAll('.shp').forEach(n => {
      const k = n.getAttribute('data-k'), t = n.getAttribute('data-t') || '', s = withNotes && DocShape.DATA.test(k) && n.getAttribute('data-d') ? DocShape.read(n).data : '';
      // A chart and a code are read out by what they hold, and are no words when words are counted.
      n.replaceWith(s ? `\n${k === 'chart' ? DocChart.words(s) : `${t ? `${t}: ` : ''}${s}`}\n` : t ? ` ${t} ` : ' ');
    });
    d.body.querySelectorAll('sup.fn').forEach((n, i) => {
      notes.push(`${i + 1}. ${n.getAttribute('data-note') || ''}`);
      n.textContent = withNotes ? `[${i + 1}]` : '';
    });
    if (withNotes && notes.length) d.body.append(`\n\n${notes.join('\n')}`);
    return d.body.textContent.replace(/\u00A0/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  },

  /* ---------- the page ---------- */
  MARGINS: { narrow: 36, normal: 72, wide: 100 },      // points
  page(p) {
    const d = { size: 'a4', orient: 'portrait', margin: 'normal', sides: null, border: null, font: 'sans', header: '', footer: '', numbers: true, numAs: 'of', numAt: 'right', numFrom: 1, numFirst: true, lines: 0, notesAt: 'foot', headLogo: '', firstAs: 'same', first: {}, evenAs: 'same', even: {}, cover: null, goal: 0, watermark: '', letterhead: null, ...(p || {}) };
    d.numFrom = Math.max(0, Math.min(9999, Math.round(+d.numFrom)));
    if (!Number.isFinite(d.numFrom)) d.numFrom = 1;
    if (!PAPER_SIZES[d.size]) d.size = 'a4';
    if (!this.MARGINS[d.margin] && !(d.margin === 'custom' && d.sides)) d.margin = 'normal';
    if (!this.FONTS[d.font]) d.font = 'sans';
    const s = PAPER_SIZES[d.size], land = d.orient === 'landscape';
    const w = land ? s.h : s.w, h = land ? s.w : s.h;
    let [mt, mr, mb, ml] = ['t', 'r', 'b', 'l'].map(k => d.margin === 'custom'
      ? Math.max(d.bare ? 0 : .5, Math.min(12, Number(d.sides[k]) || 0)) * this.CM : this.MARGINS[d.margin]);
    d.border = DocFrame.of(d.border);
    if (d.border) {                                     // the words stay inside it
      const i = DocFrame.inside(d.border);
      mt = Math.max(mt, i + (d.header || d.headLogo || d.first?.header || d.even?.header ? 24 : 12)); mb = Math.max(mb, i + (d.footer || d.numbers || d.first?.footer || d.even?.footer ? 26 : 12));
      ml = Math.max(ml, i + 8); mr = Math.max(mr, i + 8);
    }
    // There is always room left to write in.
    const fit = (a, b, all) => { const k = Math.min(1, (all - 140) / (a + b)); return [a * k, b * k]; };
    [ml, mr] = fit(ml, mr, w); [mt, mb] = fit(mt, mb, h);
    return { ...d, w, h, mt, mr, mb, ml, tw: w - ml - mr, th: h - mt - mb };
  },
  /** Rows copied from paper are as tall on the screen as they are there. */
  rows(root) { for (const r of root.querySelectorAll('table[data-sc] tr')) r.style.height = r.dataset.h ? `${r.dataset.h}pt` : ''; },
  /** The size of the paper and every style, written where css/doc.css looks for them. */
  paint(s, page) {
    const p = this.page(page), type = this.type(page);
    s.setProperty('--page-w', `${p.w}pt`); s.setProperty('--page-m', `${p.mt}pt ${p.mr}pt ${p.mb}pt ${p.ml}pt`);
    s.setProperty('--page-mt', `${p.mt}pt`); s.setProperty('--page-mr', `${p.mr}pt`); s.setProperty('--page-ml', `${p.ml}pt`); s.setProperty('--page-h', `${p.h}pt`);
    s.fontFamily = this.FONTS[p.font].css;
    for (const [k, t] of Object.entries(type)) {
      s.setProperty(`--${k}-size`, `${t.size}pt`); s.setProperty(`--${k}-lh`, t.lh);
      for (const [n, v] of [['ink', t.color], ['font', t.font && k !== 'pre' && this.FONTS[t.font].css], ['side', t.align]]) if (v) s.setProperty(`--${k}-${n}`, v); else s.removeProperty(`--${k}-${n}`);
      s.setProperty(`--${k}-weight`, t.bold ? 700 : 400); s.setProperty(`--${k}-slant`, t.italic ? 'italic' : 'normal');
      s.setProperty(`--${k}-gap`, `${t.before}pt 0 ${t.after}pt`);
    }
    return p;
  },
  /**
   * What stands at the top and the bottom of page i. `own` when the letterhead
   * is already there. Left-hand pages are the ones with an even number.
   */
  edges(page, i, own = false) {
    const none = !i && page.firstAs === 'none', from = !i && page.firstAs === 'own' ? page.first : this.isLeft(page, i) && page.evenAs === 'own' ? page.even : page, t = v => String(v || '').trim();
    return { header: own || none ? '' : t(from?.header), footer: none ? '' : t(from?.footer), logo: own || none ? '' : page.headLogo || '' };
  },
  isLeft(page, i) { return this.pageNo(page, i) % 2 === 0; },
  /** The number on a page, counted from where the page setup says to start. */
  pageNo(page, i) { return i + (page.numFrom ?? 1); },
  /** Which of the four ways it is said. "Of 5" only makes sense counting from one. */
  numbered(page) { return page.numAs === 'of' && page.numFrom !== 1 ? 'page' : ['of', 'page', 'n', 'dash'].includes(page.numAs) ? page.numAs : 'of'; },
  /** Is most of it written in Hindi or Telugu? One name in Telugu does not turn an English letter into a Telugu one. */
  mostlyIndic(html) { const s = String(html || '').replace(/<[^>]*>|&[a-z#0-9]+;/gi, ' ').match(/[A-Za-z]+|[\u0900-\u0D7F]+/g) || []; return s.filter(w => w > '\u08FF').length * 2 > s.length; },
  /** What is written on page i: "Page 2 of 5", or with no English in it for Hindi and Telugu. */
  pageSays(page, i, total, indic) {
    if (!page.numbers || (!i && !page.numFirst)) return '';
    const n = this.pageNo(page, i);
    return { of: indic ? `${n} / ${total}` : `Page ${n} of ${total}`, page: indic ? `${n}` : `Page ${n}`, n: `${n}`, dash: `\u2013 ${n} \u2013` }[this.numbered(page)];
  },

  /**
   * The first letter of a paragraph that is drawn three lines tall, and the
   * paragraph without it. Nothing if it does not start with a word.
   */
  initial(node) {
    const rest = node.cloneNode(true), w = document.createTreeWalker(rest, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (n.nodeType === 1) { if (n.matches('br,img,.fn,.xr,.eq,.shp,.tb,.ti,.td')) return null; continue; }
      if (!n.data.trim()) continue;
      const t = n.data.trimStart(), open = /^["'\u2018\u201C(\[]*/.exec(t)[0], word = t.slice(open.length);
      const first = typeof Intl !== 'undefined' && Intl.Segmenter ? [...new Intl.Segmenter().segment(word)][0]?.segment : [...word][0];
      if (!first?.trim()) return null;
      n.data = t.slice(open.length + first.length);
      return { text: open + first, rest, cap: /[\u0900-\u0D7F]/.test(first) ? .98 : .72 };       // letters with signs over them stand taller
    }
    return null;
  },

  /**
   * How each kind of paragraph looks in this document: the usual, with whatever
   * `page.type` changes. The screen, the PDF and Word all ask here, so one
   * change to "Heading 2" changes every one of them.
   */
  type(p) {
    const own = p?.type;
    if (!own || typeof own !== 'object') return DOC_TYPE;
    const out = {};
    for (const [k, t] of Object.entries(DOC_TYPE)) out[k] = { ...t, ...this.typeOf(own[k], k) };
    return out;
  },
  /** Only what a style can say, and only values the page can show. */
  typeOf(o, k = '') {
    const out = {};
    if (!o || typeof o !== 'object') return out;
    const num = (n, lo, hi, d) => { if (o[n] !== undefined && Number.isFinite(+o[n])) out[n] = Math.max(lo, Math.min(hi, Math.round(o[n] * d) / d)); };
    num('size', 5, 200, 2); num('lh', .8, 4, 100); num('before', 0, 144, 1); num('after', 0, 144, 1);
    for (const n of ['bold', 'italic']) if (typeof o[n] === 'boolean') out[n] = o[n];
    if (o.color !== undefined) out.color = this.hex(o.color);
    if (this.FONTS[o.font]) out.font = o.font;
    if (/^(left|center|right|justify)$/.test(o.align) && !/^(p|li|pre)$/.test(k)) out.align = o.align;
    return out;
  },
  /** The same said as briefly as it can be: nothing that is as usual anyway. */
  typeDiff(all) {
    const out = {};
    for (const [k, t] of Object.entries(DOC_TYPE)) {
      const o = Object.fromEntries(Object.entries(this.typeOf(all?.[k], k)).filter(([n, v]) => (v || (n === 'color' ? '' : false)) !== (t[n] || (n === 'color' ? '' : false)) && !(n === 'align' && v === 'left')));
      if (Object.keys(o).length) out[k] = o;
    }
    return Object.keys(out).length ? out : undefined;
  },
  /** The same paper turned: what a sideways page in this document looks like. */
  turned(p) { return this.page({ ...(p || {}), orient: p?.orient === 'landscape' ? 'portrait' : 'landscape' }); },
  CM: 28.3465,                // points in a centimetre

  /**
   * The watermark as one see-through picture the size of the page.
   *
   * A picture rather than text, so the screen, the PDF and Word all lay down
   * exactly the same thing, any script works, and copying a paragraph out of
   * the PDF does not pick up "DRAFT" in the middle of it.
   */
  mark(p) {
    const text = String(p.watermark || '').trim();
    if (!text) return '';
    const key = [text, p.w, p.h].join('|');
    if (this._mark?.key === key) return this._mark.url;
    const c = document.createElement('canvas'), k = 1.6;
    c.width = Math.round(p.w * k); c.height = Math.round(p.h * k);
    const x = c.getContext('2d'), diag = Math.hypot(p.w, p.h) * k;
    x.font = `700 100px ${this.FONTS.sans.css}`;
    const size = Math.min(150 * k, 100 * diag * .66 / x.measureText(text).width);
    x.font = `700 ${size}px ${this.FONTS.sans.css}`;
    x.translate(c.width / 2, c.height / 2); x.rotate(-Math.atan2(p.h, p.w) * .82);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = 'rgba(40, 66, 62, .11)';
    x.fillText(text, 0, 0);
    this._mark = { key, url: c.toDataURL('image/png') };
    return this._mark.url;
  },

  /** Not decode(): that waits for the screen, and stops if the app is left meanwhile. */
  loaded(src) { return new Promise((done, no) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => no(new Error('That picture could not be read')); i.src = src; }); },

  /** A picture as it is stored in a document: no larger than a page can show. */
  async picture(source, max = 1600) {
    const url = typeof source === 'string' ? source : URL.createObjectURL(source);
    let img;
    try { img = await this.loaded(url); } finally { if (url !== source) URL.revokeObjectURL(url); }
    const iw = img.naturalWidth || 300, ih = img.naturalHeight || 150, k = Math.min(1, max / Math.max(iw, ih));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(iw * k)); c.height = Math.max(1, Math.round(ih * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return this.encode(c, .84);
  },

  /** See-through pictures stay PNG; a photograph is far smaller as a JPEG. */
  encode(c, quality) {
    const px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let clear = false;
    for (let i = 3; i < px.length; i += 4 * 97) if (px[i] < 250) { clear = true; break; }
    return clear ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', quality);
  },

  /**
   * Part of a picture. Turned first, in quarter turns clockwise, then cut;
   * x, y, w and h are shares of the turned picture.
   */
  async cut(source, { turn = 0, x = 0, y = 0, w = 1, h = 1 } = {}) {
    const img = await this.loaded(source);
    const iw = img.naturalWidth || 300, ih = img.naturalHeight || 150, q = ((turn % 4) + 4) % 4;
    const tw = q % 2 ? ih : iw, th = q % 2 ? iw : ih;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(tw * w)); c.height = Math.max(1, Math.round(th * h));
    const g = c.getContext('2d');
    g.translate(-Math.round(tw * x), -Math.round(th * y));
    g.translate(tw / 2, th / 2); g.rotate(q * Math.PI / 2);
    g.drawImage(img, -iw / 2, -ih / 2);
    return this.encode(c, .9);
  },

  /** What a letterhead says, in the order it is said. */
  headLines(l) {
    return [l.address, [l.phone, l.email, l.website].filter(Boolean).join('  \u00B7  '), l.taxId]
      .map(s => String(s || '').replace(/\s*\n\s*/g, ', ').trim()).filter(Boolean);
  }
};

/* One table of sizes for the screen, the PDF and Word, in points. The editor
   reads it as CSS variables, so a heading cannot be one size while it is being
   written and another once it is printed. */
const DOC_TYPE = {
  title:      { size: 26, bold: true,  before: 0,  after: 4,  lh: 1.2 },
  subtitle:   { size: 13, bold: false, before: 0,  after: 14, lh: 1.35, color: '#5b6b69' },
  h1:         { size: 20, bold: true,  before: 18, after: 6,  lh: 1.25 },
  h2:         { size: 15, bold: true,  before: 14, after: 5,  lh: 1.3 },
  h3:         { size: 12, bold: true,  before: 12, after: 4,  lh: 1.35 },
  p:          { size: 11, bold: false, before: 0,  after: 8,  lh: 1.45 },
  caption:    { size: 9.5, bold: false, before: 0, after: 12, lh: 1.35, color: '#5b6b69' },
  blockquote: { size: 11, bold: false, before: 4,  after: 10, lh: 1.45, color: '#44524f', italic: true },
  pre:        { size: 9.5, bold: false, before: 4, after: 10, lh: 1.4, font: 'mono' },
  li:         { size: 11, bold: false, before: 0,  after: 3,  lh: 1.45 }
};
