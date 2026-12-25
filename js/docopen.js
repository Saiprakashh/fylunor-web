/* Fylunor — OpenDocument (.odt, .fodt, .ods) and Rich Text (.rtf) files, opened
 * so they can be edited: headings, lists, tables, pictures, notes and colours.
 *
 * Both readers turn a file into the same plain list of blocks, with every piece
 * of text saying exactly how it looks. DocOpen.finish then works out what most
 * of the body text and each kind of heading look like, makes those this
 * document's own styles, and writes down only what differs from them. So a
 * heading added later looks like the ones already there.
 *
 *   run    { text, b, i, u, s, va, size, color, bg, font, href } | { br } |
 *          { img, pct, alt } | { fn: 'words' }
 *   block  { kind, align, ml, lh, before, after, runs, list } | { rows, widths, plain } | { html }
 */
'use strict';

const DocOpen = {
  blank: r => !r.br && !r.img && !r.fn && !(r.text || '').trim(),

  finish(blocks, page, note) {
    // A tall first letter in a paragraph of its own goes back to the words it starts.
    blocks = blocks.filter((b, i) => {
      const next = blocks[i + 1], t = b.drop && b.runs.map(r => r.text || '').join('').trim();
      if (!t || [...t].length > 4 || !next?.runs?.length) return true;
      const r = next.runs.find(x => x.text); if (!r) return true;
      next.runs.unshift({ ...r, text: t, color: b.runs.find(x => x.text)?.color || r.color }); next.cap = next.kind === 'p' && !next.list; next.before = b.before; return false;
    });
    const most = (list, pick) => {                       // what most of the letters say
      const n = new Map();
      for (const b of list) for (const r of b.runs) if (r.text?.trim()) { const v = pick(r, b); n.set(v, (n.get(v) || 0) + r.text.length); }
      return [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
    };
    const each = (list, k) => { const n = new Map(); for (const b of list) if (b[k] !== undefined) n.set(b[k], (n.get(b[k]) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1])[0]?.[0]; };
    const paras = blocks.filter(b => b.runs), body = paras.filter(b => b.kind === 'p' && !b.list), type = structuredClone(DOC_TYPE);
    page.font = most(body.length ? body : paras, r => r.font || '') || 'sans';
    for (const k of Object.keys(DOC_TYPE)) {
      const list = k === 'li' ? paras.filter(b => b.list) : k === 'p' ? body : paras.filter(b => b.kind === k && !b.list), t = type[k];
      if (!list.some(b => b.runs.some(r => r.text?.trim()))) continue;
      const near = (v, d, by) => v === undefined ? d : Math.abs(v - d) < by ? d : Math.round(v * 100) / 100;
      t.size = most(list, r => r.size || 0) || t.size;
      const ink = most(list, r => r.color || ''); t.color = /^#(000000|111111)?$/.test(ink || '#') ? '' : ink;
      t.bold = Boolean(most(list, r => Boolean(r.b))); t.italic = Boolean(most(list, r => Boolean(r.i)));
      const f = most(list, r => r.font || ''); t.font = f && f !== page.font ? f : k === 'pre' ? 'mono' : undefined;
      t.lh = near(each(list, 'lh'), t.lh, .1); t.before = near(each(list, 'before'), t.before, 1); t.after = near(each(list, 'after'), t.after, 1);
      const side = each(list, 'align'); if (side && side !== 'left' && k !== 'p' && k !== 'li') t.align = side;
    }
    if (!paras.some(b => b.list)) Object.assign(type.li, { size: type.p.size, color: type.p.color, font: type.p.font });
    const own = DocHtml.typeDiff(type); if (own) page.type = own;
    this.type = DocHtml.type(page); this.font = page.font;

    let html = DocxRead.html(blocks.map(b => this.block(b)));
    if (/<ol class="toc"/.test(html) && !/<h[1-3](?! class="title")/.test(html)) html = html.replace(/<ol class="toc">.*?<\/ol>/, '');
    return { kind: 'doc', content: DocHtml.clean(html) || '<p><br></p>', page, note };
  },

  block(b, cell = false) {
    if (b.html !== undefined) return { html: b.html };
    if (b.rows) return { html: this.table(b) };
    const kind = b.list ? 'p' : b.kind, t = this.type[b.list ? 'li' : kind], css = {};
    if ((b.align || 'left') !== (t.align || 'left')) css['text-align'] = b.align || 'left';
    if (b.lh && Math.abs(b.lh - t.lh) > .06) css['line-height'] = Math.max(.8, Math.min(4, b.lh));
    if (b.ml > 0 && !b.list && kind !== 'blockquote') css['margin-left'] = `${Math.min(216, Math.round(b.ml))}pt`;
    if (!b.list && !cell) for (const [k, p] of [['before', 'margin-top'], ['after', 'margin-bottom']]) if (b[k] !== undefined && Math.abs(b[k] - t[k]) >= 1) css[p] = `${Math.round(b[k])}pt`;
    return { kind, css, inner: this.inline(b.runs, t, kind, cell) || '<br>', list: b.list, drop: Boolean(b.cap && !cell), mark: {} };
  },

  inline(runs, t, kind, cell) {
    let out = '', i = 0;
    const same = (a, b) => ['b', 'i', 'u', 's', 'va', 'size', 'color', 'bg', 'font', 'href'].every(k => (a[k] || '') === (b[k] || ''));
    while (i < runs.length) {
      let r = runs[i++];
      if (r.br) { out += '<br>'; continue; }
      if (r.img) { out += `<img src="${r.img}" alt="${esc(r.alt || '')}" style="width:${Math.max(3, Math.min(100, Math.round(r.pct || 100)))}%">`; continue; }
      if (r.fn) { out += `<sup class="fn" data-note="${esc(r.fn)}">1</sup>`; continue; }
      if (!r.text) continue;
      while (runs[i]?.text && same(r, runs[i])) r = { ...r, text: r.text + runs[i++].text };
      let s = esc(r.text).replace(/ {2,}/g, m => `${' \u00A0'.repeat(Math.ceil(m.length / 2)).slice(0, m.length)}`);
      if (kind === 'pre') { out += s; continue; }
      const css = [], ink = /^#(000000|111111)$/.test(r.color || '') ? '' : r.color || '', size = cell && kind === 'p' && !r.size ? 0 : r.size;
      if (ink !== (t.color || '') && !(r.href && /^#(0000ff|0563c1|0000ee|000080|467886|0b6157)$/.test(ink))) css.push(`color:${ink || '#111111'}`);
      if (r.bg && r.bg !== '#ffffff') css.push(`background-color:${r.bg}`);
      if (size && Math.abs(size - (cell && kind === 'p' ? 10 : t.size)) > .3) css.push(`font-size:${size}pt`);
      if (r.font && r.font !== (t.font || this.font)) css.push(`font-family:${DocHtml.FONTS[r.font].css.replace(/"/g, "'")}`);
      if (css.length) s = `<span style="${css.join(';')}">${s}</span>`;
      if (r.va) s = r.va > 0 ? `<sup>${s}</sup>` : `<sub>${s}</sub>`;
      if (r.s) s = `<s>${s}</s>`;
      if (r.u && !r.href) s = `<u>${s}</u>`;
      if (r.i && !t.italic) s = `<i>${s}</i>`;
      if (r.b && !t.bold) s = `<b>${s}</b>`;
      out += r.href ? `<a href="${esc(r.href)}">${s}</a>` : s;
    }
    return out.replace(/<br>$/, '');
  },

  table(t) {
    const sum = t.widths?.reduce((a, b) => a + b, 0);
    const cell = c => {
      const tag = c.th ? 'th' : 'td', css = [c.bg && c.bg !== '#ffffff' ? `background-color:${c.bg}` : '', c.va && c.va !== 'top' ? `vertical-align:${c.va}` : ''].filter(Boolean).join(';');
      const list = c.blocks.filter((b, i) => b.rows || b.html !== undefined || i === 0 || c.blocks.length === 1 || b.runs.some(r => !this.blank(r)));
      const one = list.length === 1 && list[0].runs && !list[0].list && list[0].kind === 'p' ? list[0] : null, side = one?.align && one.align !== 'left' ? `text-align:${one.align}` : '';
      const style = [css, side].filter(Boolean).join(';');
      // A heading cell is bold already, so only what is not has to say so.
      const say = b => this.block(c.th && b.runs ? { ...b, runs: b.runs.map(r => ({ ...r, b: false })) } : b, true);
      const inner = one ? say(one).inner : DocxRead.html(list.map(say));
      return `<${tag}${c.cs > 1 ? ` colspan="${c.cs}"` : ''}${c.rs > 1 ? ` rowspan="${c.rs}"` : ''}${style ? ` style="${style}"` : ''}>${inner}</${tag}>`;
    };
    return `<table${t.plain ? ' class="plain"' : ''}>${sum ? `<colgroup>${t.widths.map(w => `<col style="width:${(w / sum * 100).toFixed(1)}%">`).join('')}</colgroup>` : ''}<tbody>${t.rows.map(r => `<tr>${r.map(cell).join('')}</tr>`).join('')}</tbody></table>`;
  },

  /** The nearest of our papers and margins to the ones the file has, in points. */
  paper(w, h, mt, mr, mb, ml) {
    const near = Object.keys(PAPER_SIZES).reduce((a, k) => { const d = Math.abs(PAPER_SIZES[k].w - Math.min(w, h)) + Math.abs(PAPER_SIZES[k].h - Math.max(w, h)); return d < a[1] ? [k, d] : a; }, ['a4', 1e9])[0];
    const all = [mt, mr, mb, ml], same = Object.keys(DocHtml.MARGINS).find(k => all.every(v => Math.abs(v - DocHtml.MARGINS[k]) < 3));
    return {
      size: near, orient: w > h ? 'landscape' : 'portrait', margin: same || 'custom',
      sides: same ? null : Object.fromEntries(['t', 'r', 'b', 'l'].map((k, i) => [k, Math.max(.5, Math.round(all[i] / DocHtml.CM * 10) / 10)])),
      border: null, header: '', footer: '', numbers: false, watermark: '', letterhead: null
    };
  },

  /** "Kept: ...", in words, for whatever could not come along. */
  note(lost) {
    const l = [...lost];
    return `Opened as a copy you can edit.${l.length ? ` Not brought across: ${l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0]}.` : ''} A complicated layout can look a little different.`;
  },

  async image(bytes, type, lost) {
    try { return await DocHtml.picture(new Blob([bytes], { type }), 1600); } catch { lost.add('a picture of a kind that cannot be shown here'); return ''; }
  }
};

/* ================= OpenDocument text ================= */
const OdtRead = {
  a(el, name) { if (!el) return ''; for (const x of el.attributes) if (x.localName === name) return x.value; return ''; },
  kid(el, name) { return el && [...el.children].find(c => c.localName === name); },
  /** A length in points. */
  pt(v) { const m = /^(-?[\d.]+)\s*(cm|mm|in|pt|pc|px)?$/.exec(v || ''); return m ? +m[1] * ({ cm: 28.3465, mm: 2.83465, in: 72, pt: 1, pc: 12, px: .75 }[m[2]] || 1) : undefined; },

  async read(file) {
    const zip = new Uint8Array(await file.slice(0, 2).arrayBuffer())[0] === 0x50;
    const parts = zip ? new Map((await Unzip.read(file)).map(e => [e.name, e.bytes])) : null, say = b => b && new TextDecoder().decode(b);
    const main = zip ? say(parts.get('content.xml')) : await file.text();
    if (!main) throw new Error('That file could not be opened. It may be damaged, or not really an OpenDocument file.');
    if (parts?.has('META-INF/manifest.xml') && /encryption-data/.test(say(parts.get('META-INF/manifest.xml')))) throw new Error('This document is locked with a password. Take the password off where it was made, then bring it in again.');
    const doc = Formats._doc(main), looks = zip && parts.has('styles.xml') ? Formats._doc(say(parts.get('styles.xml'))) : doc;
    const j = { parts, styles: new Map(), lists: new Map(), faces: new Map(), layouts: new Map(), masters: [], lost: new Set(), out: [], brk: false, runs: 0, two: false };
    for (const d of new Set([looks, doc])) this.readStyles(j, d);
    const text = [...doc.getElementsByTagName('*')].find(e => e.localName === 'text' && e.parentElement?.localName === 'body');
    if (!text) throw new Error('That file has no document in it.');
    const page = this.page(j); j.wide = DocHtml.page(page).tw;
    await this.blocks(j, text, j.out);
    if (j.two) j.out.push({ html: '<hr class="one">' });
    if (!j.out.some(b => b.html || b.rows || b.runs?.some(r => !DocOpen.blank(r)))) throw new Error('That document has nothing in it that can be read here.');
    return DocOpen.finish(j.out, page, DocOpen.note(j.lost));
  },

  readStyles(j, d) {
    for (const e of d.getElementsByTagName('*')) {
      const n = e.localName, name = this.a(e, 'name');
      if (n === 'font-face') j.faces.set(name, this.a(e, 'font-family'));
      else if (n === 'style' || n === 'default-style') j.styles.set(`${this.a(e, 'family')}|${n === 'style' ? name : ''}`, e);
      else if (n === 'list-style') j.lists.set(name, e);
      else if (n === 'outline-style') j.outline = e;
      else if (n === 'page-layout') j.layouts.set(name, e);
      else if (n === 'master-page') j.masters.push(e);
    }
  },

  /** What a style says, with everything it stands on already in it. */
  style(j, family, name, deep = 0) {
    j.known ||= new Map(); const key = `${family}|${name}`;
    if (j.known.has(key)) return j.known.get(key);
    const e = j.styles.get(key), base = !e || deep > 20 ? {} : name ? this.style(j, family, this.a(e, 'parent-style-name'), deep + 1) : {};
    const s = { ...base, names: e && name ? [name, this.a(e, 'display-name'), ...(base.names || [])].filter(Boolean) : base.names || [], breakBefore: false, breakAfter: false };
    const t = this.kid(e, 'text-properties'), p = this.kid(e, 'paragraph-properties');
    const set = (k, v) => { if (v !== undefined && v !== '') s[k] = v; };
    if (this.a(e, 'list-style-name')) s.list = this.a(e, 'list-style-name');
    if (this.a(e, 'default-outline-level')) s.level = +this.a(e, 'default-outline-level');
    if (this.a(e, 'master-page-name')) s.master = this.a(e, 'master-page-name');
    if (t) {
      const w = this.a(t, 'font-weight'), size = this.a(t, 'font-size'), line = this.a(t, 'text-underline-style'), out = this.a(t, 'text-line-through-style') || (this.a(t, 'text-line-through-type') === 'single' ? 'solid' : ''), pos = this.a(t, 'text-position');
      if (w) s.b = /bold|[6-9]00/.test(w); if (this.a(t, 'font-style')) s.i = /italic|oblique/.test(this.a(t, 'font-style'));
      if (line) s.u = line !== 'none'; if (out) s.s = out !== 'none';
      if (pos) s.va = /^(super|[1-9])/.test(pos) ? 1 : /^(sub|-)/.test(pos) ? -1 : 0;
      if (size) s.size = /%/.test(size) ? Math.round((s.size || 12) * parseFloat(size) / 50) / 2 : Math.round(this.pt(size) * 2) / 2;
      set('color', DocHtml.hex(this.a(t, 'color'))); if (this.a(t, 'use-window-font-color') === 'true') s.color = '';
      const bg = this.a(t, 'background-color'); if (bg) s.bg = bg === 'transparent' ? '' : DocHtml.hex(bg);
      const f = this.a(t, 'font-name') ? j.faces.get(this.a(t, 'font-name')) || this.a(t, 'font-name') : this.a(t, 'font-family'); set('font', DocHtml.fontKey(f));
      if (this.a(t, 'display') === 'none') s.hidden = true;
    }
    if (p) {
      const al = this.a(p, 'text-align'), lh = this.a(p, 'line-height'), side = k => this.pt(this.a(p, k) || this.a(p, 'margin'));
      if (al) s.align = { start: 'left', left: 'left', center: 'center', end: 'right', right: 'right', justify: 'justify' }[al] || 'left';
      if (/%$/.test(lh)) s.lh = Math.round(parseFloat(lh) * 240 / 220) / 100; else if (lh === 'normal') s.lh = 1.09;
      set('ml', side('margin-left')); const fi = this.pt(this.a(p, 'text-indent')); if (fi !== undefined) s.fi = fi;
      const cap = this.kid(p, 'drop-cap'); if (cap) s.drop = +this.a(cap, 'lines') > 1; set('before', side('margin-top')); set('after', side('margin-bottom'));
      s.breakBefore = this.a(p, 'break-before') === 'page'; s.breakAfter = this.a(p, 'break-after') === 'page';
      const line = this.a(p, 'border-bottom'); if (line) s.rule = line !== 'none';
    }
    if (family === 'section') s.cols = +this.a(this.kid(this.kid(e, 'section-properties'), 'columns'), 'column-count') || 1;
    j.known.set(key, s);
    return s;
  },

  page(j) {
    const m = j.masters.find(e => this.a(e, 'name') === 'Standard') || j.masters[0], p = this.kid(j.layouts.get(this.a(m, 'page-layout-name')), 'page-layout-properties');
    const g = k => this.pt(this.a(p, k)), side = k => g(`margin-${k}`) ?? g('margin') ?? 56.7;
    // The band a header stands in is kept apart from the margin there; here it is part of it.
    // Word counts the band whether or not anything stands in it.
    const band = k => { const q = this.kid(this.kid(j.layouts.get(this.a(m, 'page-layout-name')), `${k}-style`), 'header-footer-properties'); return this.kid(m, k) || this.a(q, 'dynamic-spacing') === 'true' ? this.pt(this.a(q, 'min-height')) || 0 : 0; };
    const page = DocOpen.paper(g('page-width') || 595.3, g('page-height') || 841.9, side('top') + band('header'), side('right'), side('bottom') + band('footer'), side('left'));
    for (const [where, max] of [['header', 90], ['footer', 70]]) {
      const e = this.kid(m, where); if (!e) continue;
      const no = [...e.getElementsByTagName('*')].find(x => x.localName === 'page-number');
      const words = [...e.children].map(x => { const c = x.cloneNode(true); for (const k of [...c.getElementsByTagName('*')]) if (/^(page-number|page-count|annotation|frame)$/.test(k.localName)) k.remove(); return c.textContent.trim(); }).filter(Boolean).join('  \u00B7  ');
      if (no) {
        const count = [...e.getElementsByTagName('*')].some(x => x.localName === 'page-count'), st = this.style(j, 'paragraph', this.a(no.closest?.('*') && this.up(no, 'p'), 'style-name'));
        Object.assign(page, { numbers: true, numAt: where === 'header' ? 'top' : st.align === 'center' ? 'center' : 'right', numAs: count ? 'of' : /page/i.test(words) ? 'page' : 'n' });
      }
      page[where] = (no ? words.replace(/\s*\b(page|of)\b(\s*(of|\/))?\s*$/i, '').replace(/[\s\u00B7|\u2013\/-]+$/, '') : words).replace(/\s+/g, ' ').slice(0, max);
    }
    return page;
  },
  up(el, name) { while (el && el.localName !== name) el = el.parentElement; return el; },

  KINDS: [[/^title$/i, 'title'], [/^subtitle$/i, 'subtitle'], [/^(caption|illustration|figure|table)$/i, 'caption'], [/^(quotations|quote|block quotation)$/i, 'blockquote'], [/^(preformatted.text|source.?code|code)$/i, 'pre']],

  async blocks(j, from, out, ctx = {}) {
    for (const e of from.children) {
      const n = e.localName;
      if (n === 'p' || n === 'h') await this.para(j, e, out, ctx);
      else if (n === 'list') await this.list(j, e, out, ctx, 0, '', { n: 0 });
      else if (n === 'numbered-paragraph') await this.blocks(j, e, out, ctx);
      else if (n === 'table') out.push(await this.table(j, e, ctx));
      else if (/^(table-of-content|illustration-index|table-index|alphabetical-index|user-index|object-index|bibliography)$/.test(n)) {
        if (n === 'table-of-content') out.push({ html: '<ol class="toc"><li>\u00A0</li></ol>' }); else await this.blocks(j, this.kid(e, 'index-body') || e, out, ctx);
      } else if (n === 'section') {
        const two = !ctx.cell && this.style(j, 'section', this.a(e, 'style-name')).cols > 1;
        if (two !== j.two && !ctx.cell) { if (two) out.push({ html: '<hr class="two">' }); j.two = two; }
        await this.blocks(j, e, out, ctx);
        if (two) { out.push({ html: '<hr class="one">' }); j.two = false; }
      } else if (n === 'index-title' || n === 'index-body') await this.blocks(j, e, out, ctx);
      else if (n === 'frame' || n === 'custom-shape' || n === 'g' || n === 'a') { const got = { runs: [], after: [] }; await this.piece(j, e, {}, got, ctx); if (got.runs.length) out.push({ kind: 'p', runs: got.runs }); out.push(...got.after); }
    }
  },

  async para(j, e, out, ctx, list = null) {
    const st = this.style(j, 'paragraph', this.a(e, 'style-name')), base = j.styles.has('paragraph|') ? this.style(j, 'paragraph', '') : {};
    const level = e.localName === 'h' ? +this.a(e, 'outline-level') || st.level || 1 : 0, clean = st.names.map(x => x.replace(/_20_/g, ' '));
    const kind = this.KINDS.find(([re]) => clean.some(x => re.test(x)))?.[1] || (level ? `h${Math.min(3, level)}` : 'p');
    if ((st.breakBefore || (st.master && out === j.out && out.length)) && !ctx.cell && out.some(b => b.html || b.rows || b.runs?.length)) out.push({ html: '<hr class="pb">' });
    const got = { runs: [], after: [] }, f = Object.fromEntries(['b', 'i', 'u', 's', 'va', 'size', 'color', 'bg', 'font'].map(k => [k, st[k] ?? base[k]])); f.size ||= 12;
    for (const c of e.childNodes) await this.piece(j, c, f, got, ctx, '');
    while (got.runs.length && got.runs[got.runs.length - 1].br) got.runs.pop();
    // Headings the program numbers by itself: the number is worked out and written in.
    const mark = level && this.a(e, 'is-list-header') !== 'true' && !ctx.listed && got.runs.some(r => r.text?.trim()) ? this.number(j, level) : '';
    if (mark) got.runs.unshift({ ...got.runs.find(r => r.text), text: `${mark}\u2003`, href: '' });
    const bare = got.runs.every(DocOpen.blank);
    if (bare && st.rule) out.push({ html: '<hr>' });
    else if (!(bare && got.after.length)) out.push({ kind, align: st.align, ml: list ? 0 : Math.max(0, (st.ml || 0) + Math.min(0, st.fi || 0)), cap: kind === 'p' && !list && st.drop, lh: st.lh, before: st.before ?? 0, after: st.after ?? 0, runs: bare ? [] : got.runs, ...(list ? { list } : {}) });
    out.push(...got.after);
    if (st.breakAfter && !ctx.cell) out.push({ html: '<hr class="pb">' });
  },

  number(j, level) {
    const at = [...(j.outline?.children || [])], one = n => at.find(x => +this.a(x, 'level') === n), as = n => ({ 1: 'dc', a: 'la', A: 'ua', i: 'lr', I: 'ur' }[this.a(one(n), 'num-format')]);
    if (!as(level)) return '';
    const c = j.heads ||= []; c.length = Math.min(c.length, level); for (let i = 0; i < level; i++) c[i] ??= i < level - 1 ? 1 : 0;
    c[level - 1] = c[level - 1] ? c[level - 1] + 1 : +this.a(one(level), 'start-value') || 1;
    const show = Math.max(+this.a(one(level), 'display-levels') || 1, 1), list = []; for (let i = Math.max(1, level - show + 1); i <= level; i++) if (as(i)) list.push(DocHtml.label(c[i - 1], as(i)));
    return `${this.a(one(level), 'num-prefix')}${list.join('.')}${this.a(one(level), 'num-suffix')}`;
  },

  async list(j, e, out, ctx, lv, name, count) {
    name = this.a(e, 'style-name') || name;
    const level = [...(j.lists.get(name)?.children || [])].find(x => +this.a(x, 'level') === lv + 1), bullet = !level || level.localName === 'list-level-style-bullet' || level.localName === 'list-level-style-image';
    const as = { 1: 'dc', a: 'la', A: 'ua', i: 'lr', I: 'ur' }[this.a(level, 'num-format')], plain = level && !bullet && !as;
    j.counts ||= new Map(); const on = this.a(e, 'continue-numbering') === 'true' || this.a(e, 'continue-list');
    let n = lv ? 0 : on ? j.counts.get(name) || 0 : 0;
    n += (+this.a(level, 'start-value') || 1) - 1;
    const id = `${j.runs++}`;
    for (const li of e.children) {
      if (!/^list-(item|header)$/.test(li.localName)) continue;
      const own = this.a(li, 'start-value'); if (own) n = +own - 1;
      let first = li.localName === 'list-item';
      if (first) n++;
      for (const c of li.children) {
        if (c.localName === 'list') { await this.list(j, c, out, ctx, lv + 1, name, count); continue; }
        if (c.localName !== 'p' && c.localName !== 'h') { await this.blocks(j, { children: [c] }, out, ctx); continue; }
        if (c.localName === 'h' || plain) {              // a numbered heading is a heading; a list with no marks is not one
          const at = out.length; await this.para(j, c, out, { ...ctx, listed: true });
          const b = out[at]; if (b?.runs?.length && first && c.localName === 'h' && as) b.runs.unshift({ ...b.runs[0], text: `${DocHtml.label(n, as)}${this.a(level, 'num-suffix') || ''}\u2003`, href: '' });
          first = false; continue;
        }
        const at = out.length, st = this.style(j, 'paragraph', this.a(c, 'style-name')), near = !lv && st.ml !== undefined && j.listMl?.of === e ? Math.max(0, Math.round((st.ml - j.listMl.ml) / 36 + .2)) : 0;
        if (!lv && j.listMl?.of !== e) j.listMl = { of: e, ml: st.ml || 0 };
        await this.para(j, c, out, ctx, { lv: Math.min(8, lv + near), kind: bullet ? 'ul' : 'ol', key: bullet ? 'ul' : `${name}${lv + near}${lv ? '' : id}`, n, as });
        const b = out[at], t = b?.runs?.find(r => r.text), box = t && /^\s*([\u2610\u2611\u2612])\s*/.exec(t.text);
        if (box && b.list) { t.text = t.text.slice(box[0].length); b.list = { lv, kind: 'todo', key: 'todo', done: box[1] !== '\u2610' }; }
        // A second paragraph in one item has no mark of its own.
        if (!first && b?.list) { delete b.list; b.ml = 20 * (lv + 1); }
        first = false;
      }
    }
    if (!lv) j.counts.set(name, n);
  },

  async piece(j, n, f, got, ctx, href = '') {
    const add = r => got.runs.push(href ? { ...r, href } : r);
    if (n.nodeType === 3) {
      let t = n.data.replace(/[ \t\r\n]+/g, ' ');
      const last = got.runs[got.runs.length - 1]; if (/^ /.test(t) && (!last || last.br || /\s$/.test(last.text || 'x'))) t = t.slice(1);
      if (t && !f.hidden) add({ ...f, text: t });
      return;
    }
    if (n.nodeType !== 1) return;
    const k = n.localName, inside = async (g = f, h = href) => { for (const c of n.childNodes) await this.piece(j, c, g, got, ctx, h); };
    if (k === 'span') {
      const st = this.style(j, 'text', this.a(n, 'style-name')), g = { ...f };
      for (const x of ['b', 'i', 'u', 's', 'va', 'size', 'color', 'bg', 'font', 'hidden']) if (st[x] !== undefined) g[x] = st[x];
      return inside(g);
    }
    if (k === 's') return add({ ...f, text: ' '.repeat(Math.min(80, +this.a(n, 'c') || 1)) });
    if (k === 'tab') return add({ ...f, text: '\u2003' });
    if (k === 'line-break') return add({ br: true });
    if (k === 'a') { const to = this.a(n, 'href'); return inside(f, /^(https?|mailto|tel):/i.test(to) ? to : href); }
    if (k === 'note') {
      const b = this.kid(n, 'note-body'), t = b && [...b.children].map(x => x.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
      return t ? add({ fn: t }) : undefined;
    }
    if (k === 'annotation') { j.lost.add('comments'); return; }
    if (/^(tracked-changes|annotation-end|soft-page-break|bookmark|bookmark-start|bookmark-end|change|change-start|change-end|reference-mark|reference-mark-start|reference-mark-end|forms|sequence-decls|desc|title|event-listeners|glue-point)$/.test(k)) return;
    if (k === 'frame') {
      const box = this.kid(n, 'text-box'), im = [...n.children].filter(c => c.localName === 'image');
      if (box) { const list = []; await this.blocks(j, box, list, { ...ctx, cell: true }); got.after.push(...list); return; }
      if (this.kid(n, 'table')) { got.after.push(await this.table(j, this.kid(n, 'table'), ctx)); return; }
      for (const x of im) {
        const path = this.a(x, 'href').replace(/^\.\//, ''), raw = this.kid(x, 'binary-data')?.textContent.replace(/\s/g, ''), bytes = raw ? Uint8Array.from(atob(raw), c => c.charCodeAt(0)) : j.parts?.get(path);
        if (!bytes || /^VCLMTF|\.(wmf|emf|svm)$/i.test(path)) continue;
        const url = await DocOpen.image(bytes, /\.svg$/i.test(path) ? 'image/svg+xml' : '', j.lost); if (!url) continue;
        const w = this.pt(this.a(n, 'width')), rel = /%/.test(this.a(n, 'rel-width')) && parseFloat(this.a(n, 'rel-width'));
        add({ img: url, pct: rel || (w ? w / j.wide * 100 : 50), alt: this.kid(n, 'title')?.textContent || this.kid(n, 'desc')?.textContent || '' }); return;
      }
      j.lost.add(this.kid(n, 'object') ? 'a chart or an equation' : 'a picture of a kind that cannot be shown here');
      return;
    }
    if (/^(custom-shape|rect|ellipse|line|connector|polygon|polyline|path|g|circle)$/.test(k)) {
      const list = []; await this.blocks(j, n, list, { ...ctx, cell: true });
      const words = list.filter(b => b.rows || b.runs?.some(r => !DocOpen.blank(r))); got.after.push(...words); j.lost.add('drawn shapes'); return;
    }
    return inside();                                        // dates, numbers, marks and anything new: the words in them
  },

  async table(j, e, ctx) {
    const widths = [], rows = [], all = [];
    const scan = x => { for (const c of x.children) {
      const n = c.localName;
      if (n === 'table-column') { const s = j.styles.get(`table-column|${this.a(c, 'style-name')}`), p = this.kid(s, 'table-column-properties'), w = this.pt(this.a(p, 'column-width')) || parseFloat(this.a(p, 'rel-column-width')) || 0; for (let i = 0; i < Math.min(60, +this.a(c, 'number-columns-repeated') || 1); i++) widths.push(w); }
      else if (n === 'table-row') all.push([c, x.localName === 'table-header-rows']);
      else if (/^table-(header-rows|row-group|rows|columns|column-group|header-columns)$/.test(n)) scan(c);
    } };
    scan(e);
    let lines = 0, bare = 0;
    for (const [r, head] of all) {
      const row = [];
      for (const c of r.children) {
        if (c.localName !== 'table-cell') continue;
        const p = this.kid(j.styles.get(`table-cell|${this.a(c, 'style-name')}`), 'table-cell-properties'), bg = this.a(p, 'background-color'), blocks = [];
        await this.blocks(j, c, blocks, { cell: true });
        ['border', 'border-top', 'border-bottom', 'border-left'].some(k => this.a(p, k) && this.a(p, k) !== 'none') ? lines++ : bare++;
        for (let i = 0; i < Math.min(60, +this.a(c, 'number-columns-repeated') || 1); i++) row.push({ blocks: blocks.length ? blocks : [{ kind: 'p', runs: [] }], cs: +this.a(c, 'number-columns-spanned') || 1, rs: +this.a(c, 'number-rows-spanned') || 1, bg: bg && bg !== 'transparent' ? DocHtml.hex(bg) : '', va: { middle: 'middle', bottom: 'bottom' }[this.a(p, 'vertical-align')], th: head });
      }
      rows.push(row);
    }
    return { rows, widths: widths.every(w => w > 0) ? widths : null, plain: !lines && bare > 0 };
  }
};

/* ================= Rich Text ================= */
const RtfRead = {
  CP: { 0: 1252, 77: 10000, 128: 932, 129: 949, 134: 936, 136: 950, 161: 1253, 162: 1254, 163: 1258, 177: 1255, 178: 1256, 186: 1257, 204: 1251, 222: 874, 238: 1250 },
  decoder(cp) { const n = { 10000: 'macintosh', 65001: 'utf-8', 932: 'shift_jis', 936: 'gbk', 949: 'euc-kr', 950: 'big5', 874: 'windows-874' }[cp] || `windows-${cp}`; try { return new TextDecoder(n); } catch { return new TextDecoder('windows-1252'); } },
  /* Groups that say something about the file, not in it. */
  SKIP: new Set('info pgdsctbl revtbl rsidtbl generator themedata colorschememapping latentstyles datastore xmlnstbl filetbl nonshppict objdata annotation atnid atnauthor atndate atnref atnicn bkmkstart bkmkend fldtype pntxta pntxtb wgrffmtfilter mmathPr ftnsep ftnsepc ftncn aftnsep aftnsepc aftncn listpicture passwordhash userprops docvar factoidname sn sv do'.split(' ')),

  async read(file) {
    const raw = new Uint8Array(await file.arrayBuffer()); let src = '';
    for (let i = 0; i < raw.length; i += 32768) src += String.fromCharCode.apply(null, raw.subarray(i, i + 32768));
    if (!/^[\s\u00EF\u00BB\u00BF]*\{\\rtf/.test(src)) throw new Error('That is not really a Rich Text file.');
    const j = {
      fonts: new Map(), inks: [], names: new Map(), abs: new Map(), over: new Map(), cp: 1252, deff: null, lost: new Set(), pics: [],
      w: 12240, h: 15840, ml: 1800, mr: 1800, mt: 1440, mb: 1440, land: false, head: [], foot: [], out: [], start: undefined
    };
    this.parse(j, src);
    const tw = v => v / 20, turn = j.land && j.w < j.h, page = DocOpen.paper(tw(turn ? j.h : j.w), tw(turn ? j.w : j.h), tw(Math.abs(j.mt)), tw(j.mr), tw(Math.abs(j.mb)), tw(j.ml));
    const wide = DocHtml.page(page).tw;
    for (const [where, list, max] of [['header', j.head, 90], ['footer', j.foot, 70]]) {
      const words = list.map(b => (b.runs || []).map(r => r.text || '').join('').trim()).filter(Boolean).join('  \u00B7  '), no = list.find(b => b.no);
      if (no) Object.assign(page, { numbers: true, numAt: where === 'header' ? 'top' : no.align === 'center' ? 'center' : 'right', numAs: no.of ? 'of' : /page/i.test(words) ? 'page' : 'n' });
      page[where] = (no ? words.replace(/\s*\b(page|of)\b(\s*(of|\/))?\s*$/i, '').replace(/[\s\u00B7|\u2013\/-]+$/, '') : words).replace(/\s+/g, ' ').slice(0, max);
    }
    if (j.start > 1 && page.numbers) page.numFrom = j.start;
    // Pictures last, once: each has to be opened and made a size the page can hold.
    for (const p of j.pics) {
      const url = p.bytes?.length ? await DocOpen.image(p.bytes, '', j.lost) : '';
      if (url) { p.run.img = url; p.run.pct = p.w ? p.w / wide * 100 : 50; } else { p.run.img = ''; if (!p.bytes) j.lost.add('a picture of a kind that cannot be shown here'); }
    }
    const some = b => b.html || b.rows || b.runs?.some(r => !DocOpen.blank(r));
    while (j.out.length && !some(j.out[j.out.length - 1])) j.out.pop();
    if (!j.out.length) throw new Error('No readable text was found in that file.');
    return DocOpen.finish(j.out, page, DocOpen.note(j.lost));
  },

  parse(j, s) {
    const CH = () => ({ b: false, i: false, u: false, s: false, va: 0, size: 12, cf: 0, bg: 0, f: j.deff, v: false }), PA = () => ({ align: 'left', li: 0, fi: 0, before: 0, after: 0, sl: 0, mult: true, style: 0, level: -1, tbl: false, ls: 0, lv: 0, pn: '' });
    let st = { ch: CH(), pa: PA(), dest: 'body', uc: 1 }, i = 0, skip = 0;
    const stack = [];
    /* Where paragraphs go: the page, a footer, a note, a cell. */
    const flowOf = out => ({ out, runs: [], label: '', cells: [], cell: [], row: null, rows: [], no: false, of: false });
    let flow = flowOf(j.out);
    const bytes = []; let from = null;
    const decode = () => { if (!bytes.length) return; const cs = j.fonts.get(from)?.cs, t = this.decoder(cs === undefined || cs === 1 || cs === 0 ? j.cp : this.CP[cs] || j.cp).decode(new Uint8Array(bytes)); bytes.length = 0; text(t); };
    const text = t => {
      if (!t) return; const d = st.dest;
      if (d === 'body') {
        if (st.ch.v) return; const c = st.ch, last = flow.runs[flow.runs.length - 1], r = { text: t, b: c.b, i: c.i, u: c.u, s: c.s, va: c.va, size: c.size, color: j.inks[c.cf] || '', bg: c.bg ? j.inks[c.bg] || '' : '', font: DocHtml.fontKey(j.fonts.get(c.f)?.name), href: st.href || '' };
        if (last?.text && last.key === (r.key = JSON.stringify({ ...r, text: '' }))) last.text += t; else flow.runs.push(r);
      } else if (d === 'label') flow.label += t;
      else if (d === 'fonttbl') { if (st.font !== undefined) { const f = j.fonts.get(st.font); f.name += t; } }
      else if (d === 'colortbl') { for (const c of t) if (c === ';') { j.inks.push(st.ink?.some(v => v !== undefined) ? `#${st.ink.map(v => (v || 0).toString(16).padStart(2, '0')).join('')}` : ''); st.ink = [undefined, undefined, undefined]; } }
      else if (d === 'stylesheet') st.said = (st.said || '') + t;
      else if (d === 'fldinst') st.field.code += t;
      else if (d === 'pict') st.pic.hex += t.replace(/[^0-9a-fA-F]/g, '');
      else if (d === 'listtext') st.level && (st.level.words = (st.level.words || '') + t);
    };
    const para = (end = true) => {
      decode(); const p = st.pa, name = (j.names.get(p.style) || '').toLowerCase(), h = /^heading ([1-9])/.exec(name)?.[1] || (p.level >= 0 && p.level < 9 ? p.level + 1 : 0);
      const kind = name === 'title' ? 'title' : name === 'subtitle' ? 'subtitle' : /^caption/.test(name) ? 'caption' : h ? `h${Math.min(3, h)}` : /quote/.test(name) ? 'blockquote' : /^(html preformatted|macro text|source code|code)$/.test(name) ? 'pre' : 'p';
      const runs = flow.runs, b = { kind, align: p.align, ml: Math.max(0, (p.li + Math.min(0, p.fi)) / 20), before: p.before / 20, after: p.after / 20, lh: p.sl > 0 && p.mult ? Math.round(p.sl / 2.2) / 100 : 1.09, drop: p.drop, runs, no: flow.no, of: flow.of };
      const words = runs.map(r => r.text || '').join(''), bare = runs.every(DocOpen.blank), typed = !p.ls && !flow.label && /^\s*([\u2022\u25E6\u25AA\u00B7\u2610\u2611\u2612]|\d{1,3}[.)]|[a-zA-Z][.)]|[ivx]{1,5}[.)])\u2003/.exec(words);
      let mark = flow.label.replace(/[\s\u2003]+$/, '').trim();
      if (typed && p.fi < 0) { mark = typed[1]; let cut = typed[0].length; for (const r of runs) { if (!r.text || !cut) continue; const k = Math.min(cut, r.text.length); r.text = r.text.slice(k); cut -= k; } }
      const lvl = j.over.get(p.ls)?.[p.lv];
      if (!bare && kind === 'p' && (lvl || mark || p.pn) && lvl?.nfc !== 255) {
        const num = lvl ? lvl.nfc !== 23 : p.pn ? p.pn !== 'blt' : /^[\d(]*\d+[.)]*$|^\(?[a-zA-Z]{1,5}[.)]$/.test(mark), as = (lvl ? { 0: 'dc', 1: 'ur', 2: 'lr', 3: 'ua', 4: 'la' }[lvl.nfc] : p.pn && p.pn !== 'blt' ? p.pn : /^\(?\d/.test(mark) ? 'dc' : /^[ivx]+[.)]$/.test(mark) ? 'lr' : /^[A-Z]/.test(mark) ? 'ua' : 'la') || 'dc';
        // Pushed in by hand rather than given a level: how far in says how deep.
        const before = flow.out[flow.out.length - 1], base = (p.tbl ? flow.cell : flow.out).length && before?.list ? j.listAt : (j.listAt = { li: p.li, lv: p.lv }), push = p.lv > base.lv ? 0 : Math.max(0, p.li - base.li);
        const lv = Math.min(8, p.ls ? p.lv + (push < 240 ? 0 : Math.max(1, Math.round(push / 720))) : Math.max(0, Math.round((p.li || 360) / 360) - 1)), box = /^[\u2610\u2611\u2612]$/.test(mark);
        j.count ||= {}; const key = `${p.ls || 'x'}`, c = j.count[key] ||= []; c.length = lv + 1; const seen = parseInt(mark.replace(/^.*?(\d+)[.)]*$/, '$1'), 10); c[lv] = as === 'dc' && seen ? seen : (c[lv] || (lvl?.start ?? 1) - 1) + 1;
        b.list = box ? { lv, kind: 'todo', key: 'todo', done: mark !== '\u2610' } : { lv, kind: num ? 'ol' : 'ul', key: num ? `${key}|${lv}|${as}` : 'ul', n: c[lv], as }; b.ml = 0;
      } else if (!bare && mark && !(p.li && kind === 'p')) runs.unshift({ ...runs.find(r => r.text), text: `${mark}\u2003`, href: '' });
      while (runs.length && runs[runs.length - 1].br) runs.pop();
      const after = flow.after || []; flow.runs = []; flow.label = ''; flow.no = flow.of = false; flow.after = [];
      if (p.tbl) { if (end || !bare) flow.cell.push(b); flow.cell.push(...after); return; }
      closeTable();
      if (p.brk && flow.out.some(x => x.runs?.length || x.html || x.rows)) { flow.out.push({ html: '<hr class="pb">' }); }
      if (end || !bare) { if (!(bare && after.length)) flow.out.push(bare ? { ...b, runs: [] } : b); }
      flow.out.push(...after);
    };
    const endCell = () => { para(false); flow.cells.push(flow.cell.length ? flow.cell : [{ kind: 'p', runs: [] }]); flow.cell = []; };
    const endRow = () => { decode(); if (flow.runs.some(r => !DocOpen.blank(r))) endCell(); if (flow.cells.length) flow.rows.push({ cells: flow.cells, defs: flow.row || [], head: flow.head }); flow.cells = []; flow.cell = []; };
    const closeTable = () => { if (flow.cells.length) endRow(); if (!flow.rows.length) return; const rows = flow.rows; flow.rows = []; flow.out.push(this.table(rows)); };
    const breakPage = () => { decode(); if (flow.runs.some(r => !DocOpen.blank(r))) para(); if (!st.pa.tbl) { closeTable(); if (flow.out.length) flow.out.push({ html: '<hr class="pb">' }); } };

    const word = (w, n) => {
      const c = st.ch, p = st.pa, on = n !== 0, d = st.dest;
      if (d === 'skip') return;
      if (d === 'fonttbl') { if (w === 'f') { st.font = n; j.fonts.set(n, { name: '', cs: undefined }); } else if (w === 'fcharset' && st.font !== undefined) j.fonts.get(st.font).cs = n; else if (w === 'falt' || w === 'panose') st.dest = 'skip'; return; }
      if (d === 'colortbl') { const k = ['red', 'green', 'blue'].indexOf(w); st.ink ||= [undefined, undefined, undefined]; if (k >= 0) st.ink[k] = n; return; }
      if (d === 'stylesheet') { if (/^(s|ds|cs|ts)$/.test(w)) st.sid = w === 's' ? n : -1; return; }
      if (d === 'listtable') { const a = st.abs; if (!a) return; if (w === 'listid') a.id = n; else if (w === 'listlevel') { a.levels.push(st.level = { nfc: 0, start: 1 }); } else if ((w === 'levelnfc' || w === 'levelnfcn') && st.level) st.level.nfc = n; else if (w === 'levelstartat' && st.level) st.level.start = n; return; }
      if (d === 'overs') { const o = st.ov; if (!o) return; if (w === 'listid') o.id = n; else if (w === 'ls') j.over.set(n, j.abs.get(o.id)?.levels || []); return; }
      if (d === 'pict') { const q = st.pic; if (w === 'picwgoal') q.w = n / 20; else if (w === 'pichgoal') q.h = n / 20; else if (w === 'picscalex') q.k = n / 100; else if (/^(wmetafile|emfblip|macpict|pmmetafile|dibitmap|wbitmap)$/.test(w)) q.bad = true; return; }
      switch (w) {
        case 'ansicpg': j.cp = n || 1252; break; case 'mac': j.cp = 10000; break; case 'deff': j.deff = n; st.ch.f = n; break;
        case 'uc': st.uc = n; break;
        case 'paperw': j.w = n; break; case 'paperh': j.h = n; break; case 'landscape': j.land = true; break;
        case 'margl': j.ml = n; break; case 'margr': j.mr = n; break; case 'margt': j.mt = n; break; case 'margb': j.mb = n; break;
        case 'pgnstart': case 'pgnstarts': j.start = n; break; case 'lndscpsxn': j.land = true; break;
        case 'pgwsxn': if (!j.sized) j.w = n; break; case 'pghsxn': if (!j.sized) { j.h = n; j.sized = true; } break;
        case 'marglsxn': j.ml = n; break; case 'margrsxn': j.mr = n; break; case 'margtsxn': j.mt = n; break; case 'margbsxn': j.mb = n; break;
        case 'cols': if (d === 'body' && flow.out === j.out) j.cols = n; break;
        case 'par': para(); break; case 'line': case 'lbr': decode(); flow.runs.push({ br: true }); break;
        case 'page': breakPage(); break;
        case 'sect': { decode(); if (flow.runs.length) para(); closeTable(); if (!st.flowing) flow.out.push({ html: '<hr class="pb">' }); break; }
        case 'sbknone': st.flowing = true; break; case 'sectd': j.cols = 1; st.flowing = false; break;
        case 'tab': decode(); text(st.dest === 'label' ? ' ' : '\u2003'); break;
        case 'emdash': decode(); text('\u2014'); break; case 'endash': decode(); text('\u2013'); break; case 'bullet': decode(); text('\u2022'); break;
        case 'lquote': decode(); text('\u2018'); break; case 'rquote': decode(); text('\u2019'); break; case 'ldblquote': decode(); text('\u201C'); break; case 'rdblquote': decode(); text('\u201D'); break;
        case 'emspace': case 'enspace': case 'qmspace': decode(); text(' '); break; case 'zwj': decode(); text('\u200D'); break; case 'zwnj': decode(); text('\u200C'); break;
        case 'plain': decode(); st.ch = { ...CH(), f: j.deff }; break;
        case 'b': decode(); c.b = on; break; case 'i': decode(); c.i = on; break; case 'strike': case 'striked': decode(); c.s = on; break;
        case 'ul': case 'uld': case 'uldb': case 'ulw': case 'uldash': case 'ulwave': case 'ulth': decode(); c.u = on; break; case 'ulnone': decode(); c.u = false; break;
        case 'super': decode(); c.va = on ? 1 : 0; break; case 'sub': decode(); c.va = on ? -1 : 0; break; case 'nosupersub': decode(); c.va = 0; break;
        case 'fs': decode(); c.size = n / 2; break; case 'cf': decode(); c.cf = n; break; case 'highlight': case 'chcbpat': case 'cb': decode(); c.bg = n; break; case 'chshdng': break;
        case 'f': decode(); c.f = n; break; case 'v': decode(); c.v = on; break; case 'deleted': decode(); c.v = on; break;
        case 'pard': st.pa = PA(); break; case 's': p.style = n; break; case 'outlinelevel': p.level = n; break; case 'intbl': p.tbl = true; break; case 'pagebb': p.brk = on; break;
        case 'ql': p.align = 'left'; break; case 'qr': p.align = 'right'; break; case 'qc': p.align = 'center'; break; case 'qj': case 'qd': p.align = 'justify'; break;
        case 'li': case 'lin': p.li = n; break; case 'fi': p.fi = n; break; case 'sb': p.before = n; break; case 'sa': p.after = n; break; case 'sl': p.sl = n; break; case 'slmult': p.mult = on; break;
        case 'dropcapli': p.drop = true; break; case 'ls': p.ls = n; break; case 'ilvl': p.lv = n; break;
        case 'pnlvlblt': p.pn = 'blt'; break; case 'pndec': p.pn = 'dc'; break; case 'pnlcltr': p.pn = 'la'; break; case 'pnucltr': p.pn = 'ua'; break; case 'pnlcrm': p.pn = 'lr'; break; case 'pnucrm': p.pn = 'ur'; break;
        case 'trowd': flow.row = []; flow.def = {}; flow.head = false; break; case 'trhdr': flow.head = true; break;
        case 'clvmgf': (flow.def ||= {}).down = 1; break; case 'clvmrg': (flow.def ||= {}).up = 1; break; case 'clmgf': (flow.def ||= {}).wide = 1; break; case 'clmrg': (flow.def ||= {}).left = 1; break;
        case 'clcbpat': (flow.def ||= {}).bg = j.inks[n]; break; case 'clvertalc': (flow.def ||= {}).va = 'middle'; break; case 'clvertalb': (flow.def ||= {}).va = 'bottom'; break;
        case 'brdrs': case 'brdrth': case 'brdrdb': case 'brdrdot': case 'brdrdash': (flow.def ||= {}).line = 1; break;
        case 'cellx': (flow.row ||= []).push({ ...(flow.def || {}), x: n }); flow.def = {}; break;
        case 'cell': endCell(); break; case 'row': endRow(); break; case 'nestcell': decode(); text('\u2003'); break; case 'nestrow': decode(); flow.runs.push({ br: true }); break;
        case 'chpgn': decode(); flow.no = true; break; case 'chdate': case 'chtime': break; case 'chftn': break;
        case 'bin': skip = n; break;
        default: break;
      }
    };

    /** A group begins with the word that says what it is. */
    const enter = (w, star) => {
      if (st.dest === 'skip') return true;
      if (/^(fonttbl|colortbl|stylesheet)$/.test(w)) { st.dest = w; return true; }
      if (w === 'listtable') { st.dest = 'listtable'; return true; } if (w === 'listoverridetable') { st.dest = 'overs'; return true; }
      if (w === 'list' && st.dest === 'listtable') { st.abs = { levels: [] }; j.lastAbs = st.abs; st.isList = true; return true; }
      if (w === 'listlevel') { word(w); return true; }
      if (w === 'leveltext' || w === 'levelnumbers' || w === 'listname' || w === 'liststylename') { st.dest = 'skip'; return true; }
      if (w === 'listoverride') { st.ov = {}; return true; }
      if (this.SKIP.has(w)) { if (w === 'annotation') j.lost.add('comments'); st.dest = 'skip'; return true; }
      if (/^(headerl|headerf|footerl|footerf)$/.test(w)) { st.dest = 'skip'; return true; }
      if (/^(header|headerr|footer|footerr)$/.test(w)) { decode(); const out = w[0] === 'h' ? j.head : j.foot; out.length = 0; st.back = flow; flow = flowOf(out); st.pa = PA(); return true; }
      if (w === 'footnote') { decode(); st.back = flow; st.isNote = true; flow = flowOf([]); st.pa = PA(); return true; }
      if (w === 'shptxt' || w === 'dptxbxtext') { decode(); st.back = flow; st.isBox = true; flow = flowOf([]); st.pa = PA(); st.dest = 'body'; return true; }
      if (w === 'field') { st.field = { code: '' }; return true; }
      if (w === 'fldinst') { st.dest = 'fldinst'; st.field ||= { code: '' }; return true; }
      if (w === 'fldrslt') {
        const code = st.field?.code || '', to = /^\s*HYPERLINK\s+(?:\\l\s+)?"([^"]+)"/i.exec(code)?.[1];
        if (/^\s*PAGE\b/i.test(code)) { flow.no = true; st.dest = 'skip'; } else if (/^\s*(NUMPAGES|SECTIONPAGES)\b/i.test(code)) { flow.of = true; st.dest = 'skip'; }
        else { st.dest = 'body'; if (/^(https?|mailto|tel):/i.test(to || '')) st.href = to; if (/^\s*TOC\b/i.test(code)) { flow.out.push({ html: '<ol class="toc"><li>\u00A0</li></ol>' }); st.dest = 'skip'; } }
        return true;
      }
      if (w === 'pict') { decode(); st.dest = 'pict'; st.pic = { hex: '', k: 1 }; st.isPic = true; return true; }
      if (w === 'listtext' || w === 'pntext') { st.dest = 'label'; return true; }
      if (w === 'pn' || w === 'shppict' || w === 'shpinst' || w === 'shp' || w === 'object' || w === 'result' || w === 'ud' || w === 'upr') return true;
      if (star) { st.dest = 'skip'; return true; }
      return false;
    };
    const leave = was => {
      if (was.isPic && was.pic) {
        const { hex, bin, bad, w, k } = was.pic, run = { text: '', img: 'wait' }, b = bin || Uint8Array.from({ length: hex.length >> 1 }, (_, x) => parseInt(hex.substr(x * 2, 2), 16));
        flow.runs.push(run); j.pics.push({ run, w: w ? w * k : 0, bytes: bad ? null : b });
      }
      if (was.isList && was.abs?.id !== undefined) j.abs.set(was.abs.id, was.abs);
      if (was.dest === 'stylesheet' && was.said && was.sid !== undefined && was.sid !== -1) { j.names.set(was.sid, was.said.replace(/;.*$/, '').trim()); }
      if (was.dest === 'stylesheet' && was.said && was.sid === undefined && stack.length > 1) j.names.set(0, was.said.replace(/;.*$/, '').trim());
      if (was.back) {
        const mine = flow; if (mine.runs.some(r => !DocOpen.blank(r)) || mine.no) { const keep = st; st = was; para(false); st = keep; if (mine.no) mine.out.push({ kind: 'p', align: was.pa.align, runs: [], no: true, of: mine.of }); }
        { const keep = st; st = was; closeTable(); st = keep; }
        flow = was.back;
        if (was.isNote) { const t = mine.out.map(b => (b.runs || []).map(r => r.text || '').join('').replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n'); if (t) flow.runs.push({ fn: t }); }
        if (was.isBox) (flow.after ||= []).push(...mine.out.filter(b => b.rows || b.runs?.some(r => !DocOpen.blank(r))));
      }
    };

    while (i < s.length) {
      const ch = s[i];
      if (ch === '{') {
        decode(); stack.push(st); st = { ...st, ch: { ...st.ch }, pa: { ...st.pa }, back: null, isNote: false, isBox: false, isPic: false, isList: false, said: st.dest === 'stylesheet' ? '' : undefined, sid: undefined }; i++; skip = 0;
        // What kind of group it is, said by its first word.
        const m = /^\s*(\\\*)?\s*\\([a-zA-Z]+)(-?\d+)?[ ]?/.exec(s.slice(i, i + 60));
        if (m && enter(m[2], Boolean(m[1]))) i += m[0].length;
        continue;
      }
      if (ch === '}') {
        decode(); const was = st, up = stack.pop(); i++; if (!up) break;
        if (was.dest === 'fldinst' && up.field) up.field.code = was.field.code;
        if (was.dest === 'pict' && !was.isPic) { st = up; continue; }
        st = up; leave(was); skip = 0; continue;
      }
      if (ch === '\\') {
        const m = /^\\([a-zA-Z]+)(-?\d+)? ?/.exec(s.substr(i, 48));
        if (m) {
          i += m[0].length; const n = m[2] === undefined ? undefined : +m[2];
          if (m[1] === 'u' && n !== undefined) { decode(); text(String.fromCharCode(n < 0 ? n + 65536 : n)); skip = st.uc; continue; }
          if (m[1] === 'bin') { if (st.dest === 'pict') { const b = new Uint8Array(n); for (let k = 0; k < n; k++) b[k] = s.charCodeAt(i + k); st.pic.bin = b; } i += n || 0; continue; }
          skip = 0; word(m[1], n); continue;
        }
        const x = s[i + 1];
        if (x === "'") { if (skip > 0) skip--; else if (st.dest !== 'skip') { if (from !== st.ch.f) decode(); from = st.dest === 'fonttbl' ? st.font : st.ch.f; bytes.push(parseInt(s.substr(i + 2, 2), 16) || 63); } i += 4; continue; }
        i += 2;
        if (skip > 0 && x !== '\n' && x !== '\r') { skip--; continue; }
        if (x === '~') { decode(); text('\u00A0'); } else if (x === '_') { decode(); text('\u2011'); } else if (x === '\\' || x === '{' || x === '}') { decode(); text(x); } else if (x === '\n' || x === '\r') { if (st.dest === 'body') para(); }
        continue;
      }
      if (ch === '\r' || ch === '\n') { i++; continue; }
      if (skip > 0) { skip--; i++; continue; }
      let k = i + 1; while (k < s.length && !/[\\{}\r\n]/.test(s[k])) k++;
      const plain = s.slice(i, k); i = k;
      if (st.dest === 'skip') continue;
      if (st.dest === 'body' && /[\x80-\xFF]/.test(plain)) { decode(); from = st.ch.f; for (const c of plain) bytes.push(c.charCodeAt(0)); decode(); } else { decode(); text(plain); }
    }
    decode(); if (flow.runs.length) para(false); closeTable();
  },

  /** Rows whose edges are said in twips, onto one grid. */
  table(rows) {
    const near = (list, v) => list.find(x => Math.abs(x - v) < 40), edges = [];
    for (const r of rows) for (const d of r.defs) if (near(edges, d.x) === undefined) edges.push(d.x);
    edges.sort((a, b) => a - b);
    const at = v => edges.findIndex(x => Math.abs(x - v) < 40), out = [], open = new Map(); let lines = 0;
    for (const r of rows) {
      const row = []; let x = 0;
      const defs = r.defs.length ? r.defs : r.cells.map((_, i) => ({ x: edges[i] }));
      for (let i = 0; i < defs.length; i++) {
        const d = defs[i], end = Math.max(x + 1, at(d.x) + 1), cs = end - x; if (d.line) lines++;
        if (d.left && row.length) { const last = row[row.length - 1]; last.cs += cs; last.blocks.push(...(r.cells[i] || []).filter(b => b.runs?.some(q => !DocOpen.blank(q)))); x = end; continue; }
        if (d.up && open.has(x)) { open.get(x).rs++; x = end; continue; }
        const c = { blocks: r.cells[i] || [{ kind: 'p', runs: [] }], cs, rs: 1, bg: DocHtml.hex(d.bg || ''), va: d.va, th: r.head };
        row.push(c); if (d.down) open.set(x, c); else open.delete(x);
        x = end;
      }
      out.push(row);
    }
    const left = Math.min(0, ...edges);
    return { rows: out, widths: edges.map((e, i) => Math.max(1, e - (i ? edges[i - 1] : left))), plain: !lines };
  }
};

/* ================= OpenDocument spreadsheets ================= */
const OdsRead = {
  async read(file) {
    const zip = new Uint8Array(await file.slice(0, 2).arrayBuffer())[0] === 0x50, say = b => b && new TextDecoder().decode(b);
    const parts = zip ? new Map((await Unzip.read(file)).map(e => [e.name, e.bytes])) : null, main = zip ? say(parts.get('content.xml')) : await file.text();
    if (!main) throw new Error('That spreadsheet could not be opened. It may be damaged.');
    if (/encryption-data/.test(say(parts?.get('META-INF/manifest.xml')) || '')) throw new Error('This spreadsheet is locked with a password. Take the password off where it was made, then bring it in again.');
    const doc = Formats._doc(main), looks = zip && parts.has('styles.xml') ? Formats._doc(say(parts.get('styles.xml'))) : doc, A = OdtRead.a;
    const j = { styles: new Map(), lists: new Map(), faces: new Map(), layouts: new Map(), masters: [], nums: new Map(), cells: 0, cut: 0, lost: 0, merged: 0, more: 0, known2: new Map() };
    for (const d of new Set([looks, doc])) { OdtRead.readStyles(j, d); for (const e of d.getElementsByTagName('*')) if (/^(number|currency|percentage|date|text|time)-style$/.test(e.localName)) j.nums.set(A(e, 'name'), e); }
    const body = [...doc.getElementsByTagName('*')].find(e => e.localName === 'spreadsheet'), tabs = [...(body?.children || [])].filter(e => e.localName === 'table' && e.children.length);
    if (!tabs.length) throw new Error('That spreadsheet has no sheets in it.');
    const sheets = tabs.map((t, i) => this.sheet(t, A(t, 'name') || `Sheet ${i + 1}`, j)), book = { sheets, at: this.view(say(parts?.get('settings.xml')), sheets) };
    SheetCalc.use(book);
    // A formula this app cannot work out gives way to the answer the file had.
    sheets.forEach((s, i) => {
      for (const [ref, was] of Object.entries(s.kept)) { const now = SheetCalc.value(ref, i); if (now instanceof XErr && !/^#|^Err:/.test(was)) { if (was === '') delete s.cells[ref]; else s.cells[ref] = was; j.lost++; } }
      delete s.kept;
    });
    SheetCalc.use(book);
    const n = sheets.length, rows = sheets.map(s => SheetCalc.size(s)[1]).reduce((a, b) => a + b, 0), left = [j.more && 'charts and pictures', j.merged && 'joined cells'].filter(Boolean);
    return { kind: 'sheet', content: SheetBook.save(book), note: `${n === 1 ? `${rows} row${rows === 1 ? '' : 's'}` : `${n} sheets`} opened, with formulas, dates and colours.${j.lost ? ` ${j.lost} formula${j.lost === 1 ? ' was' : 's were'} kept as the answer the file had.` : ''}${left.length ? ` Not brought across: ${left.join(', ')}.` : ''}${j.cut ? ` This file is very large: ${j.cut.toLocaleString('en-IN')} cells at the end were left out.` : ''}` };
  },

  /** Rows and columns held still, and the sheet that was open. */
  view(xml, sheets) {
    if (!xml) return 0;
    try {
      const d = Formats._doc(xml), A = OdtRead.a, say = (e, n) => [...e.children].find(c => A(c, 'name') === n)?.textContent || '';
      for (const e of d.getElementsByTagName('*')) {
        const s = e.localName === 'config-item-map-entry' && sheets.find(x => x.name === A(e, 'name')); if (!s) continue;
        const r = say(e, 'VerticalSplitMode') === '2' ? +say(e, 'VerticalSplitPosition') || 0 : 0, c = say(e, 'HorizontalSplitMode') === '2' ? +say(e, 'HorizontalSplitPosition') || 0 : 0;
        if (r || c) s.frozen = [Math.min(5, r), Math.min(2, c)];
      }
      const on = [...d.getElementsByTagName('*')].find(e => A(e, 'name') === 'ActiveTable')?.textContent;
      return Math.max(0, sheets.findIndex(s => s.name === on));
    } catch { return 0; }
  },

  look(j, name, deep = 0) {
    if (!name || deep > 12) return {};
    if (j.known2.has(name)) return j.known2.get(name);
    const e = j.styles.get(`table-cell|${name}`), A = OdtRead.a, kid = OdtRead.kid; if (!e) return {};
    const o = { ...this.look(j, A(e, 'parent-style-name'), deep + 1) }, set = (k, v) => { if (v) o[k] = v; else delete o[k]; };
    const t = kid(e, 'text-properties'), c = kid(e, 'table-cell-properties'), p = kid(e, 'paragraph-properties'), col = v => { const x = DocHtml.hex(v || ''); return x ? x.toUpperCase() : ''; };
    if (A(t, 'font-weight')) set('b', /bold|[6-9]00/.test(A(t, 'font-weight')) ? 1 : 0);
    if (A(t, 'font-style')) set('i', A(t, 'font-style') === 'normal' ? 0 : 1);
    if (A(t, 'text-underline-style')) set('u', A(t, 'text-underline-style') === 'none' ? 0 : 1);
    if (A(t, 'color')) { const x = col(A(t, 'color')); set('c', x === '#000000' ? '' : x); }
    if (A(c, 'background-color')) { const x = A(c, 'background-color') === 'transparent' ? '' : col(A(c, 'background-color')); set('bg', x === '#FFFFFF' ? '' : x); }
    if (A(p, 'text-align')) set('al', { center: 'c', end: 'r', right: 'r' }[A(p, 'text-align')]);
    const n = A(e, 'data-style-name') && j.nums.get(A(e, 'data-style-name')); if (n) { delete o.nf; delete o.dp; Object.assign(o, this.number(n)); }
    j.known2.set(name, o);
    return o;
  },
  number(e) {
    const A = OdtRead.a, all = [...e.getElementsByTagName('*')], n = all.find(x => x.localName === 'number'), dp = +A(n, 'decimal-places') || 0, k = e.localName;
    if (k === 'date-style') return { nf: 'date' }; if (k === 'percentage-style') return { nf: 'pct', dp }; if (k === 'text-style') return n || !all.some(x => x.localName === 'text-content') ? {} : { nf: 'text' };
    if (k === 'time-style') return {};
    const words = all.map(x => /^(currency-symbol|text)$/.test(x.localName) ? x.textContent : '').join(''), sign = /[\u20B9$\u20AC\u00A3]/.exec(words)?.[0] || (/\bRs\b|INR/i.test(words) ? '\u20B9' : '');
    return sign ? { nf: sign, dp } : n && (A(n, 'grouping') === 'true' || dp) ? { nf: 'num', dp } : {};
  },

  sheet(el, name, j) {
    const s = { ...SheetBook.blank(name), kept: {} }, A = OdtRead.a, kid = OdtRead.kid, base = []; let c = 0, r = 0;
    const times = (e, k) => Math.max(1, +A(e, k) || 1);
    const walk = (x, columns) => {
      for (const e of x.children) {
        const k = e.localName;
        if (k === 'table-column' && columns) {
          const n = times(e, 'number-columns-repeated'), w = OdtRead.pt(A(kid(j.styles.get(`table-column|${A(e, 'style-name')}`), 'table-column-properties'), 'column-width')), def = A(e, 'default-cell-style-name');
          for (let i = 0; i < Math.min(60, n) && c + i < 256; i++) { if (w && n < 60) s.width[colName(c + i)] = Math.min(420, Math.max(36, Math.round(w * 4 / 3))); base[c + i] = def; }
          c += n;
        } else if (k === 'table-row' && !columns) {
          const n = times(e, 'number-rows-repeated'), some = [...e.children].some(q => A(q, 'value-type') || A(q, 'formula') || q.textContent.trim());
          // A long run of the same empty row is only the rest of the sheet.
          for (let i = 0; i < (some ? Math.min(n, 1000) : n < 40 ? n : 0); i++) this.row(e, r + i, s, base, j);
          r += n;
        } else if (/^table-(header-rows|row-group|rows|columns|column-group|header-columns)$/.test(k)) walk(e, columns);
        else if (k === 'shapes' && !columns) j.more++;
      }
    };
    walk(el, true); walk(el, false);
    return s;
  },

  row(e, r, s, base, j) {
    const A = OdtRead.a; let c = 0; const back = A(e, 'default-cell-style-name');
    for (const x of e.children) {
      if (!/^(covered-)?table-cell$/.test(x.localName)) continue;
      const n = Math.max(1, +A(x, 'number-columns-repeated') || 1), kind = A(x, 'value-type'), f = A(x, 'formula'), own = A(x, 'style-name');
      if (+A(x, 'number-columns-spanned') > 1 || +A(x, 'number-rows-spanned') > 1) j.merged++;
      if ([...x.children].some(q => /^(frame|custom-shape|g)$/.test(q.localName))) j.more++;
      const words = [...x.children].filter(q => q.localName === 'p').map(q => [...q.childNodes].map(function say(t) { return t.nodeType === 3 ? t.data : t.localName === 's' ? ' '.repeat(+A(t, 'c') || 1) : t.localName === 'line-break' ? '\n' : t.localName === 'annotation' ? '' : [...t.childNodes].map(say).join(''); }).join('')).join('\n');
      const value = A(x, 'value'), look0 = this.look(j, own || back || base[c]);
      let raw = '', date = false;
      if (kind === 'date') { const m = /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d))?/.exec(A(x, 'date-value')); if (m) { raw = SheetDate.show(SheetDate.serial(+m[1], +m[2], +m[3]) + (m[4] ? (+m[4] * 60 + +m[5]) / 1440 : 0)); date = true; } }
      else if (kind === 'boolean') raw = A(x, 'boolean-value') === 'true' ? 'TRUE' : 'FALSE';
      else if (/^(float|percentage|currency)$/.test(kind)) raw = value === '' ? words : String(+(+value).toPrecision(15));
      else if (kind === 'error') raw = words || '#ERR';
      else if (words) raw = f || !(words[0] === '=' || words[0] === "'" || readNumber(words) !== null) ? words : `'${words}`;
      const src = f ? this.say(f) : '';
      if (raw || src || (n < 60 && Object.keys(look0).length)) {
        for (let i = 0; i < Math.min(n, 256 - c); i++) {
          const ref = refOf(c + i, r), look = own || back ? look0 : this.look(j, base[c + i]);
          if (Object.keys(look).length) s.style[ref] = date && !look.nf ? { ...look, nf: 'date' } : look; else if (date) s.style[ref] = { nf: 'date' };
          if (!raw && !src) continue;
          if (++j.cells > XlsxRead.MAX_CELLS) { j.cut++; continue; }
          if (src) { s.kept[ref] = raw; s.cells[ref] = `=${i ? SheetParse.slide(src, i, 0) : src}`; } else s.cells[ref] = raw;
        }
      }
      c += n;
    }
  },

  /** "of:=SUM([.B2:.B5];2)" as it would be typed here: "SUM(B2:B5,2)". Words in quotes are left alone. */
  say(f) {
    const tab = t => { const n = t.replace(/^\$/, '').replace(/^'(.*)'$/, '$1').replace(/''/g, "'"); return n ? `${/^[A-Za-z_][\w.]*$/.test(n) ? n : `'${n.replace(/'/g, "''")}'`}!` : ''; };
    return f.replace(/^[a-z]+:=?|^=/i, '').replace(/^=/, '').split(/("(?:[^"]|"")*")/).map((p, i) => i % 2 ? p : p
      .replace(/\[((?:\$?(?:'(?:[^']|'')*'|[^\].:']*))?)\.([$A-Z0-9]+)(?::((?:\$?(?:'(?:[^']|'')*'|[^\].:']*))?)\.([$A-Z0-9]+))?\]/g, (_, t, a, _t, b) => `${tab(t)}${a}${b ? `:${b}` : ''}`)
      .replace(/;/g, ',')).join('').replace(/\b(?:COM\.MICROSOFT|_xlfn)\./g, '');
  }
};
