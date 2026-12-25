/* Fylunor — a PowerPoint file made from nothing.
 *
 * What a new presentation starts as: one master, nine arrangements, and a design.
 * A design is a set of colours, two fonts and a few shapes behind the words. The
 * shapes take their colour from the design, and their names begin with "Design",
 * which is how another design knows what to take away.
 */

const PptxNew = {
  W: 12192000, H: 6858000,

  /* dk is ink, lt is paper; `dark` turns them round. `art` is what is drawn behind. */
  DESIGNS: {
    teal:     { label: 'Teal',      c: ['12302E', 'FFFFFF', '0B5D55', 'EAF6F3', '0E8C7F', '14B892', 'F2A541', '2F6DB5', 'D9574A', '7A5BA6'], f: ['Poppins', 'Calibri'], art: 'side' },
    white:    { label: 'Plain',     c: ['1F2328', 'FFFFFF', '44546A', 'F2F4F7', '2F6DB5', 'E07B39', '6B7280', 'E0A800', '3C8D5A', '8E5BA6'], f: ['Calibri', 'Calibri'], art: 'none' },
    night:    { label: 'Midnight',  c: ['0D1B2A', 'F4F7FB', '14283D', 'C9D6E5', '3FA7F0', 'F6B73C', '5ED3A6', 'EF6F6C', 'A78BFA', '7DD3FC'], f: ['Poppins', 'Calibri'], art: 'line', dark: true },
    ink:      { label: 'Classic',   c: ['23211E', 'FFFDF8', '5B2333', 'F3ECE0', '7A2E3A', 'B08D57', '3D5A6C', '6B7F59', 'A65E2E', '55434E'], f: ['Playfair Display', 'Georgia'], art: 'frame' },
    sun:      { label: 'Sunrise',   c: ['3B1F1A', 'FFFFFF', 'B4432B', 'FFF1E8', 'E4572E', 'F3A712', '29335C', 'A8C686', '669BBC', 'DB7F8E'], f: ['Poppins', 'Calibri'], art: 'top' },
    leaf:     { label: 'Forest',    c: ['1C2B1F', 'FFFFFF', '2F5D3A', 'EDF5EC', '3E8E4E', '9BC53D', 'E09F3E', '4F7CAC', 'A14A3B', '6D597A'], f: ['Cambria', 'Calibri'], art: 'corner' },
    plum:     { label: 'Plum',      c: ['2B1B34', 'FFFFFF', '5B2A6E', 'F5EEF8', '8E44AD', 'E667A5', 'F2B134', '3B82C4', '2FA88A', 'C0504D'], f: ['Poppins', 'Calibri'], art: 'side' },
    bold:     { label: 'Bold',      c: ['111111', 'FFFFFF', '111111', 'FFD400', 'FFB300', '111111', 'E53935', '1E88E5', '43A047', '8E24AA'], f: ['Oswald', 'Calibri'], art: 'block' },
    slate:    { label: 'Business',  c: ['1B2A3A', 'FFFFFF', '22384F', 'EDF1F5', '2C5F8A', '5FA8D3', 'F4A259', '5B8E7D', 'BC4B51', '8CB369'], f: ['Calibri', 'Calibri'], art: 'foot' },
    school:   { label: 'Classroom', c: ['21372B', 'FFFFFF', '2D6A4F', 'FFF9E6', 'E76F51', 'F4C430', '2A9D8F', '457B9D', 'E63973', '7B5EA7'], f: ['Comic Sans MS', 'Comic Sans MS'], art: 'dots' },
    ocean:    { label: 'Ocean',     c: ['0F2A3D', 'FFFFFF', '0B4F6C', 'E8F4F8', '0A7EA4', '3BB3C3', 'F7B267', '145C9E', 'E4695A', '6C7FB5'], f: ['Montserrat', 'Open Sans'], art: 'hills' },
    rose:     { label: 'Rose',      c: ['3A1F2B', 'FFFFFF', '8C2F51', 'FCEEF2', 'C2185B', 'F497B0', 'E8A33D', '6A6FB3', '3E9C8F', '9C6B4E'], f: ['Playfair Display', 'Lato'], art: 'rings' },
    festival: { label: 'Festival',  c: ['3B1408', 'FFFDF6', '9A1B1E', 'FFF2D6', 'C0341D', 'F2A71B', '1F7A4D', '7B2D8B', '1C6FA8', 'D9638A'], f: ['Lora', 'Open Sans'], art: 'arch' },
    mint:     { label: 'Mint',      c: ['17332C', 'FFFFFF', '1F6F5C', 'E9F8F2', '1E8E72', '7AD3B1', 'FFB55A', '3C78B4', 'E0675B', '8A6BBE'], f: ['Nunito', 'Nunito'], art: 'bars' },
    graphite: { label: 'Graphite',  c: ['17191C', 'F5F6F7', '2A2E33', 'D3D7DC', '9AA4B1', 'FF7A45', '4FC3B0', 'F7C948', '7C9CF5', 'E879A6'], f: ['Montserrat', 'Roboto'], art: 'slant', dark: true },
    royal:    { label: 'Royal',     c: ['1D1238', 'F8F5FF', '34205F', 'DCD0F5', 'B08CFF', 'FFC94D', '5AD0C5', 'FF7FA3', '6FA8FF', 'C0E06A'], f: ['Josefin Sans', 'Open Sans'], art: 'rings', dark: true },
    paper:    { label: 'Paper',     c: ['2C2A26', 'FFFFFF', '3D4F5C', 'F4F1EA', '3D6B7D', 'D98E4A', '7F9C5D', 'B5534B', '6C6A9A', '9B7B4F'], f: ['Merriweather', 'Open Sans'], art: 'band' },
    sky:      { label: 'Sky',       c: ['14294B', 'FFFFFF', '1D4E9E', 'EBF2FD', '2267D8', '66B2FF', 'FFB020', '12A594', 'E5484D', '8E4EC6'], f: ['Quicksand', 'Open Sans'], art: 'half' },
    berry:    { label: 'Berry',     c: ['2A1030', 'FFFFFF', '6C1D5F', 'F9ECF6', '9B2C86', 'FF6F61', 'F5B700', '3A7CA5', '2BA84A', '5C4B99'], f: ['Montserrat', 'Lato'], art: 'slant' },
    gold:     { label: 'Black and gold', c: ['14110B', 'FBF6E9', '2B2415', 'E9DCB8', 'D4AF37', 'F3DFA2', 'B5763A', '8FA98F', 'C96A5B', '8FA3BF'], f: ['Cinzel', 'Lato'], art: 'frame', dark: true },
    candy:    { label: 'Candy',     c: ['3B2347', 'FFFFFF', '7A3E9D', 'FFF0F7', 'D6418B', '4CC9F0', 'FFC93C', '6BCB77', 'FF7B54', '7B61FF'], f: ['Fredoka', 'Nunito'], art: 'hills' },
    coffee:   { label: 'Coffee',    c: ['2E1F17', 'FFFDF9', '5A3A28', 'F5ECE3', '8A5A3B', 'C99A6B', '5F7A61', 'B5483A', '3F6C8A', 'D6A62C'], f: ['Libre Baskerville', 'Lato'], art: 'half' },
    neon:     { label: 'Neon',      c: ['0B0F1A', 'F2FBFF', '141C30', 'BFD7EA', '00D1B2', 'FF4D9D', 'FFE14D', '4DA3FF', 'A56BFF', '7CFF6B'], f: ['Bebas Neue', 'Roboto'], art: 'bars', dark: true },
    news:     { label: 'Newspaper', c: ['1A1A1A', 'FFFFFF', '333333', 'F0EEE8', 'B3261E', '6E6E6E', 'C98B2B', '2F5D8A', '4F7A4A', '7A4E7E'], f: ['Zilla Slab', 'Merriweather'], art: 'rules' }
  },

  /* ---------- the pieces ---------- */
  NS: `xmlns:a="${PtNS.a}" xmlns:r="${PtNS.r}" xmlns:p="${PtNS.p}"`,
  HEAD: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n',
  tree: inner => `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${inner}</p:spTree>`,
  /** A colour set, in the order the file wants it. */
  colours(d) {
    const c = d.c, one = (n, v) => `<a:${n}><a:srgbClr val="${v}"/></a:${n}>`;
    return `<a:clrScheme xmlns:a="${PtNS.a}" name="${d.label}">${one('dk1', c[0])}${one('lt1', c[1])}${one('dk2', c[2])}${one('lt2', c[3])}${c.slice(4).map((v, i) => one(`accent${i + 1}`, v)).join('')}${one('hlink', d.dark ? '7DD3FC' : c[4])}${one('folHlink', c[9])}</a:clrScheme>`;
  },
  fonts(d) { const f = (n, t) => `<a:${n}><a:latin typeface="${t}"/><a:ea typeface=""/><a:cs typeface=""/><a:font script="Deva" typeface="Nirmala UI"/><a:font script="Telu" typeface="Nirmala UI"/></a:${n}>`; return `<a:fontScheme xmlns:a="${PtNS.a}" name="${d.label}">${f('majorFont', d.f[0])}${f('minorFont', d.f[1])}</a:fontScheme>`; },
  theme(d) {
    const ph = (extra = '') => `<a:solidFill><a:schemeClr val="phClr">${extra}</a:schemeClr></a:solidFill>`, grad = (a, b) => `<a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:schemeClr val="phClr">${a}</a:schemeClr></a:gs><a:gs pos="100000"><a:schemeClr val="phClr">${b}</a:schemeClr></a:gs></a:gsLst><a:lin ang="5400000" scaled="0"/></a:gradFill>`, ln = w => `<a:ln w="${w}" cap="flat" cmpd="sng" algn="ctr">${ph()}<a:prstDash val="solid"/></a:ln>`, none = '<a:effectStyle><a:effectLst/></a:effectStyle>';
    return `${this.HEAD}<a:theme xmlns:a="${PtNS.a}" name="Fylunor"><a:themeElements>${this.colours(d)}${this.fonts(d)}<a:fmtScheme name="Office"><a:fillStyleLst>${ph()}${grad('<a:tint val="67000"/>', '<a:tint val="81000"/>')}${grad('<a:tint val="94000"/>', '<a:shade val="78000"/>')}</a:fillStyleLst><a:lnStyleLst>${ln(6350)}${ln(12700)}${ln(19050)}</a:lnStyleLst><a:effectStyleLst>${none.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${ph()}${ph('<a:tint val="95000"/>')}${grad('<a:tint val="93000"/>', '<a:shade val="98000"/>')}</a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`.replace(new RegExp(` xmlns:a="${PtNS.a}" name="${d.label}"`, 'g'), ` name="${d.label}"`);
  },

  /** What a design draws behind the words. `big` is the opening slide and the dividers. */
  art(d, big) {
    const W = this.W, H = this.H, s = (n, x, y, w, h, clr, geo = 'rect', more = '') => `<p:sp><p:nvSpPr><p:cNvPr id="${90 + n}" name="Design ${n}"/><p:cNvSpPr/><p:nvPr userDrawn="1"/></p:nvSpPr><p:spPr><a:xfrm${more}><a:off x="${Math.round(x)}" y="${Math.round(y)}"/><a:ext cx="${Math.round(w)}" cy="${Math.round(h)}"/></a:xfrm><a:prstGeom prst="${geo}"><a:avLst/></a:prstGeom>${clr.startsWith('~') ? `<a:noFill/><a:ln w="${clr.split(' ')[1]}"><a:solidFill><a:schemeClr val="${clr.slice(1).split(' ')[0]}"/></a:solidFill></a:ln>` : `<a:solidFill><a:schemeClr val="${clr.split('/')[0]}">${clr.includes('/') ? `<a:alpha val="${clr.split('/')[1]}000"/>` : ''}</a:schemeClr></a:solidFill><a:ln><a:noFill/></a:ln>`}</p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-IN"/></a:p></p:txBody></p:sp>`;
    switch (d.art) {
      case 'hills': return big ? s(1, W * .42, H * .74, W * .8, H * .9, 'accent2', 'ellipse') + s(2, -W * .2, H * .72, W * .85, H * .9, 'accent1', 'ellipse') + s(3, W * .2, H * .87, W * .7, H * .6, 'accent3', 'ellipse') : s(1, W * .5, H * .982, W * .6, H * .1, 'accent2', 'ellipse') + s(2, -W * .1, H * .978, W * .7, H * .1, 'accent1', 'ellipse');
      case 'slant': return big ? s(1, W * .6, 0, W * .26, H, 'accent1', 'parallelogram') + s(2, W * .76, 0, W * .2, H, 'accent2', 'parallelogram') + s(3, W * .87, 0, W * .3, H, 'accent1/45', 'parallelogram') : s(1, W * .9, 0, W * .05, H * .06, 'accent1', 'parallelogram') + s(2, W * .945, 0, W * .05, H * .06, 'accent2', 'parallelogram');
      case 'half': return big ? s(1, W * .6, 0, W * .4, H, 'accent1') + s(2, W * .49, H * .3, W * .225, W * .225, 'bg1', 'ellipse') + s(3, W * .505, H * .3267, W * .195, W * .195, 'accent2', 'ellipse') : s(1, W * .982, 0, W * .018, H, 'accent1') + s(2, W * .982, H * .4, W * .018, H * .2, 'accent2');
      case 'rings': return big ? s(1, W * .76, -H * .24, W * .36, W * .36, 'accent1', 'donut') + s(2, W * .86, H * .56, W * .2, W * .2, 'accent2', 'donut') + s(3, -W * .08, H * .78, W * .2, W * .2, 'accent3/70', 'donut') : s(1, W * .93, -H * .09, W * .11, W * .11, 'accent1', 'donut') + s(2, W * .975, H * .1, W * .045, W * .045, 'accent2', 'donut');
      case 'bars': return big ? [[.68, .3, 1], [.74, .48, 2], [.8, .4, 3], [.86, .66, 1], [.92, .84, 2]].map(([x, h, n], i) => s(i + 1, W * x, H * (1 - h), W * .046, H * (h + .05), `accent${n}`, 'roundRect')).join('') : [[.93, .035, 1], [.947, .06, 2], [.964, .085, 3]].map(([x, h, n], i) => s(i + 1, W * x, H * (.1 - h), W * .012, H * h, `accent${n}`)).join('');
      case 'band': return big ? s(1, 0, H * .17, W * .84, H * .35, 'tx2', 'homePlate') + s(2, 0, H * .53, W * .3, H * .014, 'accent2') : s(1, 0, H * .105, W * .05, H * .09, 'accent1', 'homePlate');
      case 'arch': return big ? s(1, 0, 0, W, H * .07, 'accent1') + s(2, 0, H * .93, W, H * .07, 'accent1') + s(3, 0, H * .07, W, H * .02, 'accent2') + s(4, 0, H * .91, W, H * .02, 'accent2') + [[-.07, -.1], [.93, -.1], [-.07, .85], [.93, .85]].map(([x, y], i) => s(5 + i, W * x, H * y, W * .14, W * .14, 'accent2', 'star8')).join('') : s(1, 0, 0, W, H * .028, 'accent1') + s(2, 0, H * .028, W, H * .01, 'accent2') + s(3, 0, H * .985, W, H * .015, 'accent1');
      case 'rules': return big ? s(1, W * .06, H * .1, W * .88, H * .012, 'tx1') + s(2, W * .06, H * .125, W * .88, H * .003, 'tx1') + s(3, W * .06, H * .875, W * .88, H * .003, 'tx1') + s(4, W * .06, H * .888, W * .88, H * .012, 'accent1') : s(1, W * .069, H * .06, W * .862, H * .006, 'tx1') + s(2, W * .069, H * .232, W * .862, H * .002, 'tx1');
      case 'side': return big ? s(1, 0, 0, W * .36, H, 'tx2') + s(2, W * .36, 0, W * .012, H, 'accent2') + s(3, W * .05, H * .62, W * .42, W * .42, 'accent1/35', 'ellipse') : s(1, 0, 0, W * .014, H, 'accent1') + s(2, 0, 0, W * .014, H * .22, 'accent2');
      case 'line': return big ? s(1, W * .088, H * .578, W * .16, H * .01, 'accent2') + s(2, W * .72, -H * .3, W * .46, W * .46, 'accent1/14', 'ellipse') + s(3, W * .82, H * .55, W * .3, W * .3, 'accent2/12', 'ellipse') : s(1, W * .069, H * .232, W * .07, H * .008, 'accent2');
      case 'frame': return s(1, W * .02, H * .035, W * .96, H * .93, '~accent2 19050') + (big ? s(2, W * .028, H * .049, W * .944, H * .902, '~accent2 6350') + s(3, W * .42, H * .58, W * .16, H * .005, 'accent1') : '');
      case 'top': return big ? s(1, 0, 0, W, H * .3, 'accent1') + s(2, 0, H * .3, W, H * .025, 'accent2') : s(1, 0, 0, W, H * .03, 'accent1') + s(2, 0, H * .03, W * .3, H * .012, 'accent2');
      case 'corner': return big ? s(1, W * .66, 0, W * .34, H, 'bg2') + s(2, W * .7, H * .4, W * .3, H * .6, 'accent1', 'rtTriangle', ' flipH="1"') + s(3, W * .82, H * .62, W * .18, H * .38, 'accent2', 'rtTriangle', ' flipH="1"') : s(1, W * .9, H * .82, W * .1, H * .18, 'accent1', 'rtTriangle', ' flipH="1"') + s(2, W * .95, H * .91, W * .05, H * .09, 'accent2', 'rtTriangle', ' flipH="1"');
      case 'block': return big ? s(1, 0, 0, W, H, 'bg2') + s(2, 0, H * .84, W, H * .16, 'tx1') : s(1, 0, 0, W * .035, H * .24, 'bg2') + s(2, 0, H * .97, W, H * .03, 'tx1');
      case 'foot': return big ? s(1, 0, H * .72, W, H * .28, 'tx2') + s(2, 0, H * .7, W, H * .02, 'accent2') : s(1, 0, H * .975, W, H * .025, 'tx2') + s(2, 0, H * .975, W * .2, H * .025, 'accent2');
      case 'dots': return (big ? s(1, 0, 0, W, H, 'bg2') : '') + s(2, W * .9, -H * .06, W * .11, W * .11, 'accent2', 'ellipse') + s(3, W * .955, H * .1, W * .07, W * .07, 'accent1', 'ellipse') + s(4, W * .86, -H * .03, W * .05, W * .05, 'accent3', 'ellipse') + (big ? s(5, -W * .04, H * .78, W * .16, W * .16, 'accent3', 'ellipse') + s(6, W * .08, H * .88, W * .1, W * .1, 'accent2', 'ellipse') : '');
    }
    return '';
  },
  /* Where a design leaves room on its big slides, as shares of the slide, and the ink to use there. */
  ROOM: { hills: { x: .1, w: .8, y: .13, ink: 'tx1', mid: true }, slant: { x: .06, w: .5, ink: 'tx1' }, half: { x: .06, w: .4, ink: 'tx1' }, rings: { x: .1, w: .66, ink: 'tx1' }, bars: { x: .07, w: .56, ink: 'tx1' }, band: { x: .07, w: .7, y: .2, ink: 'bg1' }, arch: { x: .16, w: .68, ink: 'tx1', mid: true }, rules: { x: .08, w: .84, ink: 'tx1', mid: true }, side: { x: .41, w: .53, ink: 'tx1' }, line: { x: .08, w: .74, ink: 'tx1' }, frame: { x: .1, w: .8, ink: 'tx1', mid: true }, top: { x: .08, w: .84, y: .4, ink: 'tx1' }, corner: { x: .06, w: .58, ink: 'tx1' }, block: { x: .06, w: .88, ink: 'tx1' }, foot: { x: .07, w: .86, y: .2, ink: 'tx1' }, dots: { x: .1, w: .8, ink: 'tx1', mid: true }, none: { x: .1, w: .8, ink: 'tx1', mid: true } },

  LAYOUTS: [['title', 'Opening'], ['obj', 'Title and points'], ['twoObj', 'Two columns'], ['twoTxTwoObj', 'Compare two'], ['secHead', 'New section'], ['titleOnly', 'Title only'], ['picTx', 'Picture and words'], ['cust', 'Quote'], ['blank', 'Blank']],
  ph(n, name, type, idx, b, o = {}) {
    const W = this.W, H = this.H, at = b ? `<a:xfrm><a:off x="${Math.round(b[0] * W)}" y="${Math.round(b[1] * H)}"/><a:ext cx="${Math.round(b[2] * W)}" cy="${Math.round(b[3] * H)}"/></a:xfrm>` : '';
    const rp = `<a:defRPr${o.sz ? ` sz="${o.sz * 100}"` : ''}${o.b !== undefined ? ` b="${o.b ? 1 : 0}"` : ''}${o.i ? ' i="1"' : ''}>${o.ink ? `<a:solidFill><a:schemeClr val="${o.ink}"/></a:solidFill>` : ''}</a:defRPr>`;
    const lst = o.sz || o.algn || o.ink || o.flat ? `<a:lstStyle><a:lvl1pPr${o.flat ? ' marL="0" indent="0"' : ''}${o.algn ? ` algn="${o.algn}"` : ''}>${o.flat ? '<a:buNone/>' : ''}${rp}</a:lvl1pPr></a:lstStyle>` : '<a:lstStyle/>';
    const words = o.lines ? o.lines.map((t, i) => `<a:p><a:pPr${i ? ` lvl="${i}"` : ''}/><a:r><a:rPr lang="en-IN"/><a:t>${t}</a:t></a:r></a:p>`).join('') : `<a:p>${type === 'sldNum' ? '<a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum"><a:rPr lang="en-IN"/><a:t>‹#›</a:t></a:fld>' : ''}<a:endParaRPr lang="en-IN"/></a:p>`;
    return `<p:sp><p:nvSpPr><p:cNvPr id="${n}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph${type ? ` type="${type}"` : ''}${idx ? ` idx="${idx}"` : ''}/></p:nvPr></p:nvSpPr><p:spPr>${at}</p:spPr><p:txBody><a:bodyPr${o.anchor ? ` anchor="${o.anchor}"` : ''}>${o.fit ? '<a:normAutofit/>' : ''}</a:bodyPr>${lst}${words}</p:txBody></p:sp>`;
  },
  FIVE: ['Tap to add text', 'Second level', 'Third level', 'Fourth level', 'Fifth level'],
  small(from = 20) { return this.ph(from, 'Date', 'dt', 10, [.069, .927, .22, .053]) + this.ph(from + 1, 'Footer', 'ftr', 11, [.33, .927, .34, .053]) + this.ph(from + 2, 'Slide number', 'sldNum', 12, [.71, .927, .22, .053]); },
  layout(type, d) {
    const r = this.ROOM[d.art] || this.ROOM.none, ph = this.ph.bind(this), five = { lines: this.FIVE }, big = type === 'title' || type === 'secHead', y = r.y ?? .27, mid = r.mid ? 'ctr' : 'l', left = .069, wide = .862;
    const T = (o = {}) => ph(2, 'Title', 'title', 0, null, { lines: ['Tap to add a title'], ...o });
    const inside = {
      title: () => this.art(d, true) + ph(2, 'Title', 'ctrTitle', 0, [r.x, y, r.w, .3], { sz: 48, b: true, algn: mid, anchor: 'b', ink: r.ink, fit: true, lines: ['Tap to add a title'] }) + ph(3, 'Subtitle', 'subTitle', 1, [r.x, y + .32, r.w, d.art === 'foot' ? .15 : .18], { sz: 22, algn: mid, flat: true, ink: 'tx1', lines: ['Tap to add a subtitle'] }),
      secHead: () => this.art(d, true) + ph(2, 'Title', 'title', 0, [r.x, y, r.w, .3], { sz: 40, b: true, algn: mid, anchor: 'b', ink: r.ink, fit: true, lines: ['Tap to add a title'] }) + ph(3, 'Text', 'body', 1, [r.x, y + .32, r.w, d.art === 'foot' ? .15 : .18], { sz: 20, algn: mid, flat: true, ink: 'tx1', lines: ['Tap to add text'] }),
      obj: () => T() + ph(3, 'Content', '', 1, null, five),
      twoObj: () => T() + ph(3, 'Content 1', '', 1, [left, .27, .42, .63], five) + ph(4, 'Content 2', '', 2, [.511, .27, .42, .63], five),
      twoTxTwoObj: () => T() + ph(3, 'Heading 1', 'body', 1, [left, .26, .42, .1], { sz: 22, b: true, flat: true, ink: 'accent1', anchor: 'b', lines: ['Heading'] }) + ph(4, 'Content 1', '', 2, [left, .37, .42, .53], five) + ph(5, 'Heading 2', 'body', 3, [.511, .26, .42, .1], { sz: 22, b: true, flat: true, ink: 'accent1', anchor: 'b', lines: ['Heading'] }) + ph(6, 'Content 2', '', 4, [.511, .37, .42, .53], five),
      titleOnly: () => T(),
      picTx: () => ph(2, 'Title', 'title', 0, [.55, .14, .381, .2], { sz: 30, b: true, anchor: 'b', fit: true, lines: ['Tap to add a title'] }) + ph(3, 'Picture', 'pic', 1, [left, .1, .44, .78], { flat: true, sz: 18, lines: ['Tap to add a picture'] }) + ph(4, 'Text', 'body', 2, [.55, .36, .381, .5], { sz: 18, flat: true, lines: ['Tap to add text'] }),
      cust: () => ph(2, 'Quote', 'title', 0, [.12, .2, .76, .42], { sz: 34, i: true, b: false, algn: 'ctr', anchor: 'ctr', ink: 'tx2', fit: true, lines: ['Tap to add the quote'] }) + ph(3, 'Who said it', 'body', 1, [.12, .65, .76, .12], { sz: 20, algn: 'ctr', flat: true, ink: 'accent1', lines: ['Who said it'] }),
      blank: () => ''
    }[type]();
    const name = this.LAYOUTS.find(l => l[0] === type)[1];
    return `${this.HEAD}<p:sldLayout ${this.NS}${type === 'cust' ? ' userDrawn="1"' : ` type="${type}"`} preserve="1"${big ? ' showMasterSp="0"' : ''}><p:cSld name="${name}">${this.tree(inside + this.small())}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;
  },
  map: d => `<p:clrMap xmlns:p="${PtNS.p}" ${d.dark ? 'bg1="dk1" tx1="lt1" bg2="dk2" tx2="lt2"' : 'bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2"'} ${[1, 2, 3, 4, 5, 6].map(i => `accent${i}="accent${i}"`).join(' ')} hlink="hlink" folHlink="folHlink"/>`,
  master(d) {
    const fill = v => `<a:solidFill><a:schemeClr val="${v}"/></a:solidFill>`, face = k => `<a:latin typeface="+${k}-lt"/><a:ea typeface="+${k}-ea"/><a:cs typeface="+${k}-cs"/>`;
    const lvl = (i, sz) => `<a:lvl${i + 1}pPr marL="${285750 + i * 400050}" indent="-285750" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:lnSpc><a:spcPct val="100000"/></a:lnSpc><a:spcBef><a:spcPts val="${i ? 500 : 1000}"/></a:spcBef><a:buClr><a:schemeClr val="accent1"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="•"/><a:defRPr sz="${sz * 100}" kern="1200">${fill('tx1')}${face('mn')}</a:defRPr></a:lvl${i + 1}pPr>`;
    const foot = (algn) => ({ sz: 12, algn, ink: 'tx1' });
    return `${this.HEAD}<p:sldMaster ${this.NS}><p:cSld><p:bg><p:bgPr>${fill('bg1')}<a:effectLst/></p:bgPr></p:bg>${this.tree(this.art(d, false)
      + this.ph(2, 'Title', 'title', 0, [.069, .075, .862, .15], { anchor: 'ctr', fit: true, lines: ['Tap to add a title'] }) + this.ph(3, 'Text', 'body', 1, [.069, .27, .862, .63], { fit: true, lines: this.FIVE })
      + this.ph(4, 'Date', 'dt', 2, [.069, .927, .22, .053], { ...foot('l'), anchor: 'ctr' }) + this.ph(5, 'Footer', 'ftr', 3, [.33, .927, .34, .053], { ...foot('ctr'), anchor: 'ctr' }) + this.ph(6, 'Slide number', 'sldNum', 4, [.71, .927, .22, .053], { ...foot('r'), anchor: 'ctr' }))}</p:cSld>${this.map(d).replace(` xmlns:p="${PtNS.p}"`, '')}<p:sldLayoutIdLst>${this.LAYOUTS.map((_, i) => `<p:sldLayoutId id="${2147483649 + i}" r:id="rId${i + 1}"/>`).join('')}</p:sldLayoutIdLst><p:txStyles><p:titleStyle><a:lvl1pPr algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:lnSpc><a:spcPct val="95000"/></a:lnSpc><a:spcBef><a:spcPct val="0"/></a:spcBef><a:buNone/><a:defRPr sz="3600" b="1" kern="1200">${fill('tx1')}${face('mj')}</a:defRPr></a:lvl1pPr></p:titleStyle><p:bodyStyle>${[24, 20, 18, 16, 16, 16, 16, 16, 16].map((z, i) => lvl(i, z)).join('')}</p:bodyStyle><p:otherStyle>${this.other()}</p:otherStyle></p:txStyles></p:sldMaster>`;
  },
  other() { return `<a:defPPr><a:defRPr lang="en-US"/></a:defPPr>${Array.from({ length: 9 }, (_, i) => `<a:lvl${i + 1}pPr marL="${i * 457200}" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:defRPr sz="1800" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl${i + 1}pPr>`).join('')}`; },
  rels: list => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([t, to], i) => `<Relationship Id="rId${i + 1}" Type="${/^http/.test(t) ? t : `${PtNS.r}/${t}`}" Target="${to}"/>`).join('')}</Relationships>`,

  /** An empty presentation in one of the designs. It has no slides yet. */
  make(key = 'teal') {
    const d = this.DESIGNS[key] || this.DESIGNS.teal, p = new Pptx(), n = this.LAYOUTS.length, T = 'application/vnd.openxmlformats-officedocument.', now = new Date().toISOString().slice(0, 19) + 'Z';
    const put = (name, xml) => p.parts.set(name, xml);
    put('[Content_Types].xml', `${this.HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="${T}presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="${T}presentationml.slideMaster+xml"/>${this.LAYOUTS.map((_, i) => `<Override PartName="/ppt/slideLayouts/slideLayout${i + 1}.xml" ContentType="${T}presentationml.slideLayout+xml"/>`).join('')}<Override PartName="/ppt/theme/theme1.xml" ContentType="${T}theme+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="${T}extended-properties+xml"/></Types>`);
    put('_rels/.rels', this.rels([['officeDocument', 'ppt/presentation.xml'], ['http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'], ['extended-properties', 'docProps/app.xml']]));
    put('docProps/core.xml', `${this.HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title></dc:title><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`);
    put('docProps/app.xml', `${this.HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Fylunor</Application></Properties>`);
    put('ppt/presentation.xml', `${this.HEAD}<p:presentation ${this.NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldSz cx="${this.W}" cy="${this.H}"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle>${this.other()}</p:defaultTextStyle></p:presentation>`);
    put('ppt/_rels/presentation.xml.rels', this.rels([['slideMaster', 'slideMasters/slideMaster1.xml'], ['theme', 'theme/theme1.xml']]));
    put('ppt/slideMasters/slideMaster1.xml', this.master(d));
    put('ppt/slideMasters/_rels/slideMaster1.xml.rels', this.rels([...this.LAYOUTS.map((_, i) => ['slideLayout', `../slideLayouts/slideLayout${i + 1}.xml`]), ['theme', '../theme/theme1.xml']]));
    this.LAYOUTS.forEach(([type], i) => { put(`ppt/slideLayouts/slideLayout${i + 1}.xml`, this.layout(type, d)); put(`ppt/slideLayouts/_rels/slideLayout${i + 1}.xml.rels`, this.rels([['slideMaster', '../slideMasters/slideMaster1.xml']])); });
    put('ppt/theme/theme1.xml', this.theme(d));
    p.start(); p.tableStyle(); void n;
    return p;
  },

  /** Which layout of the file to use for a kind of slide. */
  layoutFor(p, type) { const all = p.layouts(); return (all.find(l => l.type === type) || (type === 'cust' && all.find(l => l.name === 'Quote')) || all.find(l => l.type === 'obj') || all[Math.min(1, all.length - 1)])?.part; },
  /** One slide from plain words: { layout, title, body, notes, transition }. */
  slide(p, s, at = p.slides.length) {
    const type = { title: 'title', bullets: 'obj', only: 'titleOnly', section: 'secHead', quote: 'cust', blank: 'blank', two: 'twoObj', compare: 'twoTxTwoObj', picture: 'picTx' }[s.layout] || 'obj', part = p.addSlide(this.layoutFor(p, type), at);
    p.draw(part); const boxes = p.things.filter(t => t.canType), title = boxes.find(t => /itle/.test(t.ph) && t.ph !== 'subTitle'), rest = boxes.filter(t => t !== title && t.ph !== 'pic');
    const say = [s.title, s.body]; if (type === 'cust') say.reverse();
    if (title && say[0]) p.setWords(title, say[0]);
    const cols = Array.isArray(say[1]) ? say[1] : [say[1]];
    if (type === 'blank' && (s.title || s.body)) { const e = p.addText(part, { x: p.w * .07, y: p.h * .08, w: p.w * .86, h: p.h * .8 }, { sz: 24 }); p.setWords({ e, part }, [s.title, s.body].filter(Boolean).join('\n')); }
    else cols.forEach((t, i) => rest[i] && t && p.setWords(rest[i], t));
    if (s.notes?.trim()) p.setNotes(part, s.notes);
    if (s.transition && s.transition !== 'none') p.setTransition(part, s.transition === 'slide' ? 'push' : s.transition);
    if (s.diagram) { for (const t of rest) t.e.remove(); p.keep(part); p.addDiagram(part, ...s.diagram, { x: p.w * .069, y: p.h * .28, w: p.w * .862, h: p.h * .62 }); }
    if (s.sub) { p.draw(part); const w = p.w * .862, e = p.addText(part, { x: p.w * .069, y: p.h * .9, w, h: 30 }, { sz: 14, text: s.sub }); void e; }
    if (s.table) { const e = p.addTable(part, s.table.length, s.table[0].length, { x: p.w * .069, y: p.h * .29, w: p.w * .862, h: Math.min(p.h * .6, s.table.length * 44) }, s.table); void e; for (const t of rest) t.e.remove(); p.keep(part); }
    return part;
  },
  /** An older Fylunor presentation, made into a real one. */
  fromDeck(slides, key = 'teal') { const p = this.make(key); for (const s of slides) this.slide(p, s); return p; },

  /** Another design for a file: colours and fonts always, the shapes behind only where they are ours. */
  dress(p, key) {
    const d = typeof key === 'string' ? this.DESIGNS[key] : key, done = new Set();
    for (const l of p.layouts()) {
      const master = p.linked(l.part, 'slideMaster'); if (done.has(master)) continue; done.add(master);
      const theme = p.linked(master, 'theme'), tx = p.xml(theme), el = PtKid(tx.documentElement, 'themeElements'), ours = tx.documentElement.getAttribute('name') === 'Fylunor', swap = (n, xml) => PtKid(el, n).replaceWith(p.frag(tx, xml));
      swap('clrScheme', this.colours(d)); swap('fontScheme', this.fonts(d)); p.keep(theme);
      if (!ours) continue;
      const mine = p.layouts().filter(x => p.linked(x.part, 'slideMaster') === master);
      const art = (part, xml) => { const doc = p.xml(part), tree = Pptx.tree(doc); for (const s of PtKids(tree, 'sp')) if (/^Design /.test(p.nv(s)?.getAttribute('name') || '')) s.remove(); const box = new DOMParser().parseFromString(`<x ${this.NS}>${xml}</x>`, 'application/xml').documentElement, first = PtKid(tree, 'sp', 'pic', 'extLst'); for (const s of PtKids(box)) tree.insertBefore(doc.importNode(s, true), first); return doc; };
      const m = art(master, this.art(d, false)); PtDeep(m, 'clrMap')[0].replaceWith(p.frag(m, this.map(d))); p.keep(master);
      for (const x of mine) {
        if (!/^(title|secHead)$/.test(x.type)) continue;
        const doc = art(x.part, this.art(d, true)), fresh = new DOMParser().parseFromString(this.layout(x.type, d), 'application/xml');
        // The words sit where this design leaves room for them.
        for (const s of PtKids(Pptx.tree(doc), 'sp')) { const t = Pptx.ph(s)?.getAttribute('type'), n = t && !/^(dt|ftr|sldNum)$/.test(t) && PtKids(Pptx.tree(fresh), 'sp').find(q => Pptx.ph(q)?.getAttribute('type') === t); if (n) s.replaceWith(doc.importNode(n, true)); }
        if (p.cx !== this.W || p.cy !== this.H) for (const o of [...PtDeep(doc, 'off'), ...PtDeep(doc, 'ext')]) { if (o.parentNode.parentNode.localName === 'grpSpPr') continue; const s = o.parentNode.parentNode.parentNode, ph = Pptx.ph(s)?.getAttribute('type'); if (/^(dt|ftr|sldNum)$/.test(ph || '')) continue; for (const [k, r] of [['x', p.cx / this.W], ['cx', p.cx / this.W], ['y', p.cy / this.H], ['cy', p.cy / this.H]]) if (o.hasAttribute(k)) o.setAttribute(k, Math.round(PtNum(o, k) * r)); }
        p.keep(x.part);
      }
    }
    p.reink();
  },

  /** Every master's theme in the file, once. */
  themes(p) { return [...new Set(p.layouts().map(l => p.linked(p.linked(l.part, 'slideMaster'), 'theme')).filter(Boolean))]; },
  /** Only the two fonts, or only the colours, of the whole file. */
  swap(p, name, xml) { for (const t of this.themes(p)) { const x = p.xml(t), el = PtKid(x.documentElement, 'themeElements'); PtKid(el, name).replaceWith(p.frag(x, xml)); p.keep(t); } },
  refont(p, f) { this.swap(p, 'fontScheme', this.fonts({ label: `${f[0]} and ${f[1]}`, f })); },
  recolour(p, c, label = 'From a picture') { const dark = this.darkOf(p); this.swap(p, 'clrScheme', this.colours({ label, c, dark })); p.reink(); },
  darkOf(p) { const m = p.linked(p.layouts()[0].part, 'slideMaster'); return PtDeep(p.xml(m), 'clrMap')[0]?.getAttribute('bg1') === 'dk1'; },
  /** The design a file wears now, if it is one of ours. */
  keyOf(p) { const x = p.xml(this.themes(p)[0]).documentElement, l = PtPath(x, 'themeElements', 'clrScheme')?.getAttribute('name'); return x.getAttribute('name') === 'Fylunor' ? Object.keys(this.DESIGNS).find(k => this.DESIGNS[k].label === l) || '' : ''; },

  /** The page the notes are printed on. A file needs one before it can hold notes. */
  notesMaster(p) {
    const pres = 'ppt/presentation.xml', have = p.linked(pres, 'notesMaster'); if (have) return have;
    const part = 'ppt/notesMasters/notesMaster1.xml', theme = p.free('ppt/theme/theme', 'xml'), T = 'application/vnd.openxmlformats-officedocument.', box = (n, name, type, idx, x, y, w, h) => `<p:sp><p:nvSpPr><p:cNvPr id="${n}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"${type === 'sldImg' ? ' noRot="1" noChangeAspect="1"' : ''}/></p:cNvSpPr><p:nvPr><p:ph type="${type}" idx="${idx}"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${type === 'sldImg' ? '<a:noFill/><a:ln w="12700"><a:solidFill><a:prstClr val="black"/></a:solidFill></a:ln>' : ''}</p:spPr>${type === 'sldImg' ? '' : '<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-IN"/><a:t>Notes</a:t></a:r></a:p></p:txBody>'}</p:sp>`;
    p.parts.set(theme, this.theme(this.DESIGNS.white)); p.typed(theme, `${T}theme+xml`);
    p.parts.set(part, `${this.HEAD}<p:notesMaster ${this.NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>${this.tree(box(2, 'Slide', 'sldImg', 2, 685800, 1143000, 5486400, 3086100) + box(3, 'Notes', 'body', 3, 685800, 4400550, 5486400, 3600450))}</p:cSld>${this.map(this.DESIGNS.white).replace(` xmlns:p="${PtNS.p}"`, '')}<p:notesStyle>${this.other().replace(/<a:defPPr>.*?<\/a:defPPr>/, '').replace(/sz="1800"/g, 'sz="1200"')}</p:notesStyle></p:notesMaster>`);
    p.typed(part, `${T}presentationml.notesMaster+xml`); p.link(part, 'theme', theme);
    const id = p.link(pres, 'notesMaster', part), x = p.xml(pres);
    PtKid(x.documentElement, 'sldMasterIdLst').after(p.el(x, 'p:notesMasterIdLst', {}, p.el(x, 'p:notesMasterId', { 'r:id': id })));
    p.keep(pres);
    return part;
  },

  /* ---------- ready-made beginnings ----------
     What to say is asked for in the slide itself, so nothing here can be left
     in by mistake and pass for a fact. */
  STARTS: {
    pitch: { label: 'Business pitch', icon: 'i-chart', design: 'teal', slides: [
      { layout: 'title', title: 'Name of the business', body: 'What you do, in one line' },
      { layout: 'bullets', title: 'The problem', body: 'Who has this problem\nWhat it costs them today\nWhat they do about it now' },
      { layout: 'bullets', title: 'Our answer', body: 'What we make\nHow it works, in three steps\nWhy it is better' },
      { layout: 'compare', title: 'Before and after', body: ['Today', 'How it is done now\nWhat is slow or costly', 'With us', 'What changes\nWhat is saved'] },
      { layout: 'bullets', title: 'Who will buy it', body: 'The customers\nHow many there are\nHow we will reach them' },
      { layout: 'bullets', title: 'Money in and out', table: [['', 'Year 1', 'Year 2', 'Year 3'], ['Sales', '', '', ''], ['Costs', '', '', ''], ['Left over', '', '', '']] },
      { layout: 'bullets', title: 'The team', body: 'Name, and what they do\nName, and what they do' },
      { layout: 'section', title: 'What we are asking for', body: 'The amount, and what it will be used for' }] },
    report: { label: 'Monthly report', icon: 'i-doc', design: 'slate', slides: [
      { layout: 'title', title: 'Monthly report', body: 'Department and month' },
      { layout: 'bullets', title: 'In short', body: 'The most important result\nWhat went well\nWhat needs attention' },
      { layout: 'bullets', title: 'The numbers', table: [['Measure', 'Last month', 'This month', 'Target'], ['', '', '', ''], ['', '', '', ''], ['', '', '', '']] },
      { layout: 'two', title: 'Done and still to do', body: ['Finished this month', 'Moving to next month'] },
      { layout: 'bullets', title: 'Problems and help needed', body: 'The problem\nWhat we need, and from whom' },
      { layout: 'bullets', title: 'Next month', body: 'First goal\nSecond goal\nThird goal' }] },
    project: { label: 'Project plan', icon: 'i-organise', design: 'night', slides: [
      { layout: 'title', title: 'Name of the project', body: 'Who it is for, and the date' },
      { layout: 'bullets', title: 'Why we are doing this', body: 'The need\nWhat it will change' },
      { layout: 'two', title: 'What is in, what is out', body: ['Part of this project', 'Not part of this project'] },
      { layout: 'bullets', title: 'Dates', table: [['Step', 'Starts', 'Ends', 'Who'], ['Planning', '', '', ''], ['Work', '', '', ''], ['Checking', '', '', ''], ['Handing over', '', '', '']] },
      { layout: 'bullets', title: 'What could go wrong', body: 'The risk, and what we will do about it' },
      { layout: 'bullets', title: 'What we need to decide today', body: 'First decision\nSecond decision' }] },
    lesson: { label: 'School lesson', icon: 'i-book', design: 'school', slides: [
      { layout: 'title', title: 'Name of the lesson', body: 'Class and subject' },
      { layout: 'bullets', title: 'What we will learn', body: 'First thing\nSecond thing\nThird thing' },
      { layout: 'picture', title: 'Look at this', body: 'What do you see?' },
      { layout: 'bullets', title: 'New words', body: 'Word: what it means\nWord: what it means' },
      { layout: 'two', title: 'Try it yourself', body: ['Question 1\nQuestion 2', 'Question 3\nQuestion 4'] },
      { layout: 'bullets', title: 'Homework', body: 'What to do\nWhen to bring it' }] },
    seminar: { label: 'College seminar', icon: 'i-people', design: 'ink', slides: [
      { layout: 'title', title: 'Topic of the seminar', body: 'Your name, roll number and college' },
      { layout: 'bullets', title: 'Contents', body: 'Introduction\nHow it works\nWhere it is used\nGood and bad points\nConclusion' },
      { layout: 'bullets', title: 'Introduction', body: 'What it is\nWhere it began' },
      { layout: 'picture', title: 'How it works', body: 'Explain the picture' },
      { layout: 'two', title: 'Good and bad points', body: ['Good points', 'Bad points'] },
      { layout: 'bullets', title: 'Conclusion', body: 'What we have learnt\nWhat comes next' },
      { layout: 'bullets', title: 'References', body: 'Book or website, writer and year' },
      { layout: 'section', title: 'Thank you', body: 'Questions?' }] },
    product: { label: 'Product', icon: 'i-tag', design: 'sun', slides: [
      { layout: 'title', title: 'Name of the product', body: 'What it is for' },
      { layout: 'picture', title: 'Meet the product', body: 'What it does and who it is for' },
      { layout: 'bullets', title: 'Why people like it', body: 'First reason\nSecond reason\nThird reason' },
      { layout: 'bullets', title: 'Sizes and prices', table: [['Model', 'Size', 'Price'], ['', '', ''], ['', '', ''], ['', '', '']] },
      { layout: 'quote', title: 'Who said it', body: 'What a customer said' },
      { layout: 'section', title: 'How to order', body: 'Phone, address or website' }] },
    training: { label: 'Training', icon: 'i-check', design: 'leaf', slides: [
      { layout: 'title', title: 'Name of the training', body: 'Who it is for, and how long' },
      { layout: 'bullets', title: 'By the end you will', body: 'Know\nBe able to' },
      { layout: 'section', title: 'Part 1', body: 'What it covers' },
      { layout: 'bullets', title: 'Step by step', body: 'First step\nSecond step\nThird step' },
      { layout: 'compare', title: 'Do and do not', body: ['Do', 'The right way', 'Do not', 'The mistake to avoid'] },
      { layout: 'bullets', title: 'Check yourself', body: 'Question 1\nQuestion 2' }] },
    event: { label: 'Event or invitation', icon: 'i-star', design: 'plum', slides: [
      { layout: 'title', title: 'Name of the event', body: 'Date and place' },
      { layout: 'bullets', title: 'What will happen', table: [['Time', 'What', 'Where'], ['', '', ''], ['', '', ''], ['', '', '']] },
      { layout: 'picture', title: 'About the event', body: 'A few words about it' },
      { layout: 'section', title: 'We hope to see you', body: 'Phone number, and how to get there' }] },
    profile: { label: 'Company profile', icon: 'i-people', design: 'slate', slides: [
      { layout: 'title', title: 'Name of the company', body: 'What it does, and since when' },
      { layout: 'bullets', title: 'Who we are', body: 'Where we are\nWhat we are known for\nHow many of us there are' },
      { layout: 'bullets', title: 'Our way so far', diagram: ['timeline', 'Year: We began\nYear: First big step\nYear: Another step\nToday: Where we are now'] },
      { layout: 'bullets', title: 'What we do', diagram: ['quad', 'First service: What it includes\nSecond service: What it includes\nThird service: What it includes\nFourth service: What it includes'] },
      { layout: 'bullets', title: 'Our people', diagram: ['org', 'Owner\n  Head of work\n    Name\n    Name\n  Head of accounts\n    Name'] },
      { layout: 'picture', title: 'Our work', body: 'What this picture shows' },
      { layout: 'section', title: 'Talk to us', body: 'Phone, address and website' }] },
    proposal: { label: 'Proposal', icon: 'i-write', design: 'ink', slides: [
      { layout: 'title', title: 'Proposal for', body: 'Name of the customer, and the date' },
      { layout: 'bullets', title: 'What you need', body: 'The need, in your words\nWhat happens if nothing is done' },
      { layout: 'bullets', title: 'What we will do', diagram: ['steps', 'Meet\nPlan\nDo the work\nHand over'] },
      { layout: 'bullets', title: 'Dates', table: [['Step', 'Starts', 'Ends'], ['', '', ''], ['', '', ''], ['', '', '']] },
      { layout: 'bullets', title: 'Price', table: [['What', 'How many', 'Rate', 'Amount'], ['', '', '', ''], ['', '', '', ''], ['Total', '', '', '']] },
      { layout: 'bullets', title: 'Next step', body: 'What you decide\nWhom to call' }] },
    marketing: { label: 'Marketing plan', icon: 'i-brush', design: 'sun', slides: [
      { layout: 'title', title: 'Marketing plan', body: 'Product, and the months it covers' },
      { layout: 'bullets', title: 'Who we want to reach', body: 'Age and place\nWhat they care about\nWhere they spend their time' },
      { layout: 'bullets', title: 'From stranger to customer', diagram: ['funnel', 'They hear of us\nThey are interested\nThey ask\nThey buy'] },
      { layout: 'bullets', title: 'Where we will be seen', table: [['Where', 'What we post', 'How often', 'Cost'], ['', '', '', ''], ['', '', '', ''], ['', '', '', '']] },
      { layout: 'bullets', title: 'Month by month', diagram: ['timeline', 'Month 1: What happens\nMonth 2: What happens\nMonth 3: What happens'] },
      { layout: 'bullets', title: 'How we will know it worked', body: 'The number we watch\nWhat it is today\nWhat it should become' }] },
    swot: { label: 'Strong and weak points', icon: 'i-organise', design: 'teal', slides: [
      { layout: 'title', title: 'Where we stand', body: 'Name, and the date' },
      { layout: 'bullets', title: 'Strong and weak points', diagram: ['quad', 'Strengths: What we do well\nWeaknesses: What we lack\nOpportunities: What could help us\nThreats: What could hurt us'] },
      { layout: 'two', title: 'What we will do about it', body: ['Use our strengths\nTake the chances', 'Mend the weak points\nBe ready for the threats'] },
      { layout: 'bullets', title: 'First three steps', diagram: ['cards', 'First step: Who, and by when\nSecond step: Who, and by when\nThird step: Who, and by when'] }] },
    weekly: { label: 'Weekly meeting', icon: 'i-clock', design: 'white', slides: [
      { layout: 'title', title: 'Weekly meeting', body: 'Team and date' },
      { layout: 'bullets', title: 'Today', diagram: ['cards', 'Last week: Who speaks\nThis week: Who speaks\nProblems: Everyone'] },
      { layout: 'two', title: 'Last week and this week', body: ['Finished last week', 'To do this week'] },
      { layout: 'bullets', title: 'Who does what', table: [['What', 'Who', 'By when'], ['', '', ''], ['', '', ''], ['', '', '']] },
      { layout: 'bullets', title: 'Problems', body: 'What is stuck\nWho can help' }] },
    quiz: { label: 'Quiz', icon: 'i-smile', design: 'plum', slides: [
      { layout: 'title', title: 'Quiz', body: 'Subject, and how many questions' },
      { layout: 'bullets', title: 'How to play', body: 'One point for each right answer\nThirty seconds for each question' },
      { layout: 'bullets', title: 'Question 1', diagram: ['quad', 'A: Answer\nB: Answer\nC: Answer\nD: Answer'] }, { layout: 'section', title: 'The answer', body: 'And why' },
      { layout: 'bullets', title: 'Question 2', diagram: ['quad', 'A: Answer\nB: Answer\nC: Answer\nD: Answer'] }, { layout: 'section', title: 'The answer', body: 'And why' },
      { layout: 'bullets', title: 'Points', table: [['Team', 'Round 1', 'Round 2', 'Total'], ['', '', '', ''], ['', '', '', '']] }] },
    science: { label: 'Science project', icon: 'i-sun', design: 'leaf', slides: [
      { layout: 'title', title: 'Name of the project', body: 'Your name, class and school' },
      { layout: 'bullets', title: 'The question', body: 'What I wanted to find out\nWhat I thought would happen' },
      { layout: 'bullets', title: 'What I did', diagram: ['boxes', 'Got ready\nTried it\nMeasured\nCompared'] },
      { layout: 'picture', title: 'What it looked like', body: 'What this picture shows' },
      { layout: 'bullets', title: 'What I measured', table: [['Try', 'What I changed', 'What I measured'], ['1', '', ''], ['2', '', ''], ['3', '', '']] },
      { layout: 'bullets', title: 'What I learnt', body: 'Was I right?\nWhat I would do next' }] },
    study: { label: 'Customer story', icon: 'i-book', design: 'night', slides: [
      { layout: 'title', title: 'How we helped', body: 'Name of the customer' },
      { layout: 'bullets', title: 'Before', body: 'Who they are\nWhat was wrong' },
      { layout: 'bullets', title: 'What we did', diagram: ['steps', 'Looked\nPlanned\nBuilt\nChecked'] },
      { layout: 'compare', title: 'Before and after', body: ['Before', 'How it was', 'After', 'How it is now'] },
      { layout: 'quote', title: 'Who said it', body: 'What the customer said' }] },
    me: { label: 'About me', icon: 'i-user', design: 'school', slides: [
      { layout: 'title', title: 'Your name', body: 'What you do' },
      { layout: 'picture', title: 'About me', body: 'Where I am from\nWhat I like to do' },
      { layout: 'bullets', title: 'My way so far', diagram: ['timeline', 'Year: School\nYear: College\nYear: First work\nToday: Now'] },
      { layout: 'bullets', title: 'What I am good at', diagram: ['cards', 'First: An example of it\nSecond: An example of it\nThird: An example of it'] },
      { layout: 'section', title: 'Reach me', body: 'Phone and email' }] }
  }
};
