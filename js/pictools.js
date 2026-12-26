/* Fylunor — the picture tools that are set up with choices: size, kind, weight,
 * light, words, frames, joining, cutting, printing and moving pictures.
 *
 * Most are one `draw(src, f, v, ctx)` that gives a canvas. It draws the small
 * picture shown while setting up and the full one that is made, so everything in
 * it is counted in shares of the picture and never in fixed dots.
 */

/** @param d { title, sub, go, fields, tail, draw(src, f, v, ctx), info(f, v, c), keep(c, f, v), none(f, v) } */
const PicTool = d => ({
  takes: 'image', each: true, sample: 1, views: job => job.files.length,
  named(job) { const n = job.files.length, f = job.files[job.at || 0], say = job.info || (f ? `${f.w} × ${f.h}` : ''); return n > 1 ? `${(job.at || 0) + 1} of ${n} · ${say}` : say; },
  async show(job) { const f = job.files[job.at || 0], ctx = { sample: true, nth: job.at || 0, say() {} }, no = this.none?.(f, job.v); if (no) return no; const c = await this.draw(await PicSmall(f), f, job.v, ctx); job.info = await this.info?.(f, job.v, c); job.see = c.width ? Pix.clear(c) : false; return c; },
  over(job, box) { box.classList.toggle('is-see', Boolean(job.see)); },
  async run([f], v, ctx) {
    const no = this.none?.(f, v); if (no) return { files: [], note: no }; let im = await Pix.img(f); const k = Pix.room(f.w, f.h); if (k < 1) im = Pix.size(im, f.w * k, f.h * k);
    const c = await this.draw(im, f, v, { ...ctx, sample: false, nth: f.nth || 0 }), made = this.keep ? await this.keep(c, f, v) : await Pix.save(c, f, v.type, this.tail); return { files: [made].flat(), note: this.note?.(f, v) || '' };
  }, ...d
});
/** A copy of a picture small enough to change while a finger is on a slider. */
async function PicSmall(f, side = 760) { if (f.tiny?.side === side) return f.tiny; const k = Math.min(1, side / Math.max(f.w, f.h)); f.tiny = Pix.size(await Pix.img(f), f.w * k, f.h * k); f.tiny.side = side; return f.tiny; }
const PicBack = [['#FFFFFF', 'White'], ['#111827', 'Black'], ['#E5E7EB', 'Grey'], ['#DDEBE8', 'Pale green'], ['#D6E8FF', 'Light blue']];
const PicKind = { id: 'type', type: 'pick', label: 'Save as', options: Pix.TYPES };
const PicFace = '"Manrope","Noto Sans Devanagari","Noto Sans Telugu","Nirmala UI",sans-serif';
const PicFonts = [['', 'Plain'], ...['serif', 'poppins', 'oswald', 'bebas', 'playfair', 'hand', 'script', 'lobster', 'typewriter'].map(k => [k, DocHtml.FONTS[k].label])];
const picFont = k => DocHtml.FONTS[k]?.css || PicFace;

/* =========================================================
   Size, weight and kind
   ========================================================= */
ToolKit.add({
  'img-resize': PicTool({
    title: 'Resize', sub: 'By dots, by per cent, in centimetres, or to a ready size.', go: 'Resize it', tail: 'resized',
    READY: [['1080x1080', 'Square post'], ['1080x1350', 'Tall post'], ['1080x1920', 'Full phone screen'], ['1280x720', 'Video cover'], ['1200x630', 'Link picture'], ['1920x1080', 'Wide screen'], ['3840x2160', '4K screen'], ['1600x400', 'Wide banner'], ['512x512', 'App picture'], ['2480x3508', 'A4 page, sharp']],
    fields() {
      const both = v => v.by === 'ready' || (v.by === 'dots' && v.w > 0 && v.h > 0) || (v.by === 'paper' && v.pw > 0 && v.ph > 0); return [
        { id: 'by', type: 'pick', label: 'Set the size by', options: [['side', 'Longest side'], ['pc', 'Per cent'], ['dots', 'Width and height'], ['paper', 'Size on paper'], ['ready', 'Ready sizes']] },
        { id: 'side', type: 'number', label: 'Longest side, in dots', min: 8, max: 12000, value: 1600, when: v => v.by === 'side' }, { id: 'pc', type: 'range', label: 'Of the size it is now', min: 5, max: 400, step: 5, value: 50, say: n => `${n}%`, when: v => v.by === 'pc' },
        { id: 'w', type: 'number', label: 'Width, in dots', min: 0, max: 12000, value: 1200, when: v => v.by === 'dots' }, { id: 'h', type: 'number', label: 'Height, in dots', hint: 'Put 0 in one, and it is worked out from the other', min: 0, max: 12000, value: 0, when: v => v.by === 'dots' },
        { id: 'unit', type: 'pick', label: 'In', options: [['cm', 'Centimetres'], ['mm', 'Millimetres'], ['in', 'Inches']], when: v => v.by === 'paper' }, { id: 'pw', type: 'number', label: 'Width', min: 0, max: 5000, step: .1, value: 10, when: v => v.by === 'paper' }, { id: 'ph', type: 'number', label: 'Height', hint: 'Put 0 in one, and it is worked out from the other', min: 0, max: 5000, step: .1, value: 0, when: v => v.by === 'paper' }, { id: 'dpi', type: 'pick', label: 'Dots to an inch', options: [[300, '300, for print'], [200, '200'], [150, '150'], [96, '96, for a screen'], [600, '600']], when: v => v.by === 'paper' },
        { id: 'ready', type: 'pick', label: 'Which one', options: this.READY.map(([k, l]) => [k, l]), when: v => v.by === 'ready', hint: v => (v.ready || '').replace('x', ' × ') },
        { id: 'how', type: 'pick', label: 'When the shape is different', options: [['pad', 'Add edges'], ['fill', 'Cut the edges'], ['fit', 'Fit inside'], ['stretch', 'Stretch']], when: both }, { id: 'ink', type: 'colour', label: 'The edges', any: true, options: PicBack, when: v => both(v) && v.how === 'pad' },
        { id: 'crisp', type: 'switch', label: 'Keep it sharp', value: true }, { id: 'noup', type: 'switch', label: 'Never make a picture larger' }, PicKind];
    },
    /** @returns [width, height, both were given] */
    aim(f, v) {
      const num = x => Math.max(0, +x || 0), one = (w, h) => w && h ? [w, h, true] : w ? [w, w * f.h / f.w] : h ? [h * f.w / f.h, h] : [f.w, f.h]; let r;
      if (v.by === 'pc') r = [f.w * v.pc / 100, f.h * v.pc / 100]; else if (v.by === 'dots') r = one(num(v.w), num(v.h)); else if (v.by === 'ready') r = [...v.ready.split('x').map(Number), true]; else if (v.by === 'paper') { const k = { cm: 1 / 2.54, mm: 1 / 25.4, in: 1 }[v.unit] * v.dpi; r = one(num(v.pw) * k, num(v.ph) * k); } else { const k = Math.max(1, num(v.side)) / Math.max(f.w, f.h); r = [f.w * k, f.h * k]; }
      if (r[2] && v.how === 'fit') { const k = Math.min(r[0] / f.w, r[1] / f.h); r = [f.w * k, f.h * k]; } if (v.noup && !r[2] && r[0] > f.w) r = [f.w, f.h]; const k = Pix.room(r[0], r[1]); return [Math.max(1, Math.round(r[0] * k)), Math.max(1, Math.round(r[1] * k)), r[2]];
    },
    draw(src, f, v, { sample }) {
      const [W, H, both] = this.aim(f, v), k = sample ? Math.min(1, 760 / Math.max(W, H)) : 1, w = W * k, h = H * k; if (!both || v.how === 'stretch') return Pix.size(src, w, h, v.crisp && !sample);
      let z = Math[v.how === 'fill' ? 'max' : 'min'](w / f.w, h / f.h); if (v.noup) z = Math.min(z, k); const p = Pix.size(src, f.w * z, f.h * z, v.crisp && !sample), c = Pic.canvas(w, h), g = Pix.ctx(c); if (v.how === 'pad' || p.width < c.width - 1 || p.height < c.height - 1) { g.fillStyle = v.ink; g.fillRect(0, 0, c.width, c.height); } g.drawImage(p, Math.round((c.width - p.width) / 2), Math.round((c.height - p.height) / 2)); return c;
    },
    info(f, v) { const [w, h] = this.aim(f, v); return `${f.w} × ${f.h}, now ${w} × ${h}`; },
    keep(c, f, v) { return Pix.save(c, f, v.type, 'resized', { dpi: v.by === 'paper' ? +v.dpi : 0, back: v.ink }); },
    note(f, v) { const [w, h] = this.aim(f, v); return w > f.w * 1.05 && h > f.h * 1.05 ? 'It is larger now. That gives it more dots, but no detail that was not there.' : v.by === 'paper' ? 'It has its size on paper written in it. Print it at 100%.' : ''; }
  }),

  'img-compress': PicTool({
    title: 'Compress', sub: 'A smaller file that still looks right.', go: 'Make it smaller', tail: 'small',
    fields: [{ id: 'how', type: 'pick', label: 'How small', options: [['good', 'Smaller, looks the same'], ['small', 'Much smaller'], ['least', 'As small as it goes'], ['kb', 'Under a size']], hint: v => v.how === 'least' ? 'Look closely at the picture: some detail goes.' : '' }, { id: 'top', type: 'pick', label: 'At most', options: [[20, '20 KB'], [50, '50 KB'], [100, '100 KB'], [200, '200 KB'], [500, '500 KB'], [1000, '1 MB'], [2000, '2 MB'], ['own', 'My own']], value: 200, when: v => v.how === 'kb' }, { id: 'kb', type: 'number', label: 'At most, in KB', min: 3, max: 50000, value: 150, when: v => v.how === 'kb' && v.top === 'own' },
      { id: 'side', type: 'pick', label: 'Longest side', options: [['', 'As it is'], [2400, '2400 dots'], [1600, '1600 dots'], [1080, '1080 dots']], when: v => v.how !== 'least' }, { id: 'less', type: 'switch', label: 'It may have fewer dots', hint: 'Looks better than keeping every dot when the size is very small', value: true, when: v => v.how === 'kb' }, { id: 'type', type: 'pick', label: 'Save as', options: Pix.TYPES, hint: v => v.type === 'webp' ? 'The smallest, but some upload forms do not take it.' : v.type === 'png' ? 'Good for drawings and screenshots. Photos are much smaller as JPG.' : '' }],
    top: v => (v.top === 'own' ? Math.max(3, +v.kb || 0) : +v.top) * 1000,
    async pack(f, v) {
      const im = await Pix.img(f), side = v.how === 'least' ? Math.min(1400, Math.max(f.w, f.h)) : +v.side || 1e9, k = Math.min(Pix.room(f.w, f.h), side / Math.max(f.w, f.h), 1); let c = Pix.size(im, f.w * k, f.h * k), t = v.type || Pix.kind(f); if (t !== 'png' && !v.type && Pix.clear(c)) t = 'png'; if (t === 'jpeg') c = Pix.flat(c); const tell = () => new Promise(r => setTimeout(r)); await tell();
      if (v.how === 'kb') return { t, c, ...await Pix.fit(c, { top: this.top(v), type: t, shrink: v.less, tell }) }; const blob = t === 'png' ? await Pix.png8(c, { good: 256, small: 96, least: 32 }[v.how]) : await Pix.encode(c, t, { good: .8, small: .6, least: .42 }[v.how]); return { t, c, blob, ok: true, w: c.width, h: c.height };
    },
    async show(job) { const f = job.files[job.at || 0], v = job.v, turn = job.turn; if (v.how === 'kb' && f.blob.size <= this.top(v) && !v.type) { job.info = `${humanSize(f.blob.size)}, small enough already`; return PicSmall(f); } await new Promise(r => setTimeout(r, 60)); if (turn !== job.turn) return PicSmall(f); const r = await this.pack(f, v), less = Math.round((1 - r.blob.size / f.blob.size) * 100); job.info = `${humanSize(f.blob.size)}, now ${humanSize(r.blob.size)}${r.ok ? less > 0 ? `, ${less}% less` : ', not smaller' : '. It does not go lower'}`; job.see = false; return ToolKit.picture(r.blob); },
    async run([f], v) {
      if (v.how === 'kb' && f.blob.size <= this.top(v) && !v.type) return { files: [], note: `It is ${humanSize(f.blob.size)}, which is small enough already.` };
      const r = await this.pack(f, v); if (r.blob.size >= f.blob.size && !v.type) return { files: [], note: 'It is as small as this can make it already.' }; f.did = r.blob.size;
      return { files: [{ name: Pix.name(f, 'small', Pix.EXT[r.t]), kind: 'image', blob: r.blob }], note: `${humanSize(f.blob.size)} before, ${humanSize(r.blob.size)} now${r.w < f.w ? `, at ${r.w} × ${r.h} dots` : ''}.${r.ok ? '' : ' It could not be made as small as you asked. Let it have fewer dots.'}` };
    },
    total(job, out) { const l = job.files.filter(f => f.did), a = l.reduce((n, f) => n + f.blob.size, 0), b = out.reduce((n, f) => n + f.blob.size, 0); return `They were ${humanSize(a)} together and are ${humanSize(b)} now.`; }
  }),

  'img-convert': PicTool({
    title: 'Convert', sub: 'JPG, PNG, WebP, PDF, GIF, BMP, TIFF or an icon. iPhone photos too.', go: 'Convert it',
    fields: job => [{ id: 'to', type: 'pick', label: 'Into', options: job.inside ? Pix.TYPES.slice(1) : [...Pix.TYPES.slice(1), ['pdf', 'PDF'], ['gif', 'GIF'], ['bmp', 'BMP'], ['tiff', 'TIFF'], ['ico', 'ICO']], hint: v => ({ jpeg: 'Opens everywhere. Best for photos.', png: 'Nothing is lost, and see-through parts stay. Best for drawings and screenshots.', webp: 'Small and sharp. Some older programs do not open it.', pdf: 'One page, the shape of the picture.', gif: 'Up to 256 colours.', bmp: 'Old, large and plain, for programs that ask for it.', tiff: 'For print shops and archives. Nothing is lost.', ico: 'The small picture of a website or a program, in six sizes.' })[v.to] || '' }, { id: 'q', type: 'range', label: 'Quality', min: 30, max: 100, value: 92, say: n => `${n}%`, when: v => /jpeg|webp/.test(v.to) }, { id: 'ink', type: 'colour', label: 'Behind see-through parts', any: true, options: PicBack, when: v => /jpeg|bmp|tiff|pdf/.test(v.to) }, { id: 'dpi', type: 'pick', label: 'Dots to an inch', options: [[300, '300'], [600, '600'], [200, '200'], [150, '150']], when: v => v.to === 'tiff' }],
    draw: (src, f, v) => /jpeg|bmp|tiff|pdf/.test(v.to) ? Pix.flat(src, v.ink) : Pix.size(src, src.width, src.height),
    info: f => `${f.w} × ${f.h}, ${humanSize(f.blob.size)}`,
    async keep(c, f, v) {
      const t = v.to, name = ext => Pix.name(f, '', ext), q = v.q / 100; if (/jpeg|png|webp/.test(t)) return { name: name(Pix.EXT[t]), kind: 'image', blob: await Pix.encode(c, t, q) };
      if (t === 'gif') return { name: name('gif'), kind: 'image', blob: await Pix.gif([{ c, ms: 100 }], { loop: false }) }; if (t === 'bmp') return { name: name('bmp'), kind: 'image', blob: Pix.bmp(c) }; if (t === 'tiff') return { name: name('tif'), kind: null, blob: await Pix.tiff(c, +v.dpi) }; if (t === 'ico') return { name: name('ico'), kind: null, blob: await Pix.ico(c) };
      const doc = await PdfDraw.L.PDFDocument.create(), k = Math.min(1, 842 / Math.max(c.width, c.height)), p = doc.addPage([c.width * k, c.height * k]); p.drawImage(await doc.embedJpg(await (await Pix.encode(c, 'jpeg', .93)).arrayBuffer()), { x: 0, y: 0, width: c.width * k, height: c.height * k }); return PdfDraw.pdf(await doc.save(), name('pdf'));
    },
    note: (f, v) => /gif|webp/.test(f.blob.type) && f.moves ? 'Only the first picture of a moving one is used.' : ''
  }),

  /* =========================================================
     Light and colour
     ========================================================= */
  'pic-light': PicTool({
    title: 'Light and colour', sub: 'Put a dark, pale or yellow photo right, or give it a look.', go: 'Keep it like this', tail: 'better',
    KEYS: ['bright', 'contrast', 'dark', 'high', 'warm', 'tint', 'colour', 'crisp', 'fade', 'edge'],
    LOOKS: { '': {}, auto: { auto: true, crisp: 15 }, lift: { bright: 22, dark: 35, contrast: 8 }, bold: { contrast: 26, colour: 30, crisp: 20 }, soft: { contrast: -14, fade: 28, high: -10, warm: 6 }, warm: { warm: 42, colour: 8 }, cool: { warm: -40, contrast: 6 }, old: { look: 'sepia', fade: 30, edge: 40 }, grey: { look: 'grey', contrast: 12 }, night: { bright: 38, dark: 70, contrast: 10, crisp: -8 }, page: { look: 'page', crisp: 25 }, two: { look: 'two', contrast: 30 }, pencil: { look: 'pencil' } },
    fields() {
      const r = (id, label, min = -100) => ({ id, type: 'range', label, min, max: 100, value: 0, say: n => n > 0 && min < 0 ? `+${n}` : String(n) }); return [
        { id: 'ready', type: 'pick', label: 'Start with', options: [['', 'As it is'], ['auto', 'Put it right'], ['lift', 'Lighter'], ['night', 'Taken in the dark'], ['bold', 'Stronger'], ['soft', 'Softer'], ['warm', 'Warmer'], ['cool', 'Cooler'], ['grey', 'Black and white'], ['old', 'Old photo'], ['page', 'Clean page'], ['two', 'Only black and white'], ['pencil', 'Pencil drawing']] },
        { type: 'html', html: job => job.inside || !job.def.sample ? '' : PicHand.row('', PicHand.btn('peek', 'i-compare', 'See it as it was', job.peek)) },
        r('bright', 'Light'), r('contrast', 'Contrast'), r('dark', 'Dark parts'), r('high', 'Bright parts'), r('warm', 'Warmth'), r('tint', 'Green or pink'), r('colour', 'Colour'), r('crisp', 'Sharpness'), r('fade', 'Faded', 0), r('edge', 'Darker corners', 0), PicKind];
    },
    changed(job, k) { if (k !== 'ready') return; for (const x of this.KEYS) job.v[x] = 0; const { look, auto, ...n } = this.LOOKS[job.v.ready] || {}; Object.assign(job.v, n); job.peek = false; },
    act(job) { job.peek = !job.peek; ToolKit.redraw(); ToolKit.look(0); },
    draw(src, f, v, { sample }) { const c = Pix.size(src, src.width, src.height); if (sample && ToolKit.job.peek) return c; const { look, auto } = this.LOOKS[v.ready] || {}; return Pix.light(c, { ...v, look, auto }); },
    info: f => `${f.w} × ${f.h}`
  }),

  /* =========================================================
     Words, frames and shapes
     ========================================================= */
  'pic-words': PicTool({
    title: 'Words on pictures', sub: 'Your name, a date, a note or a logo, on one picture or many.', go: 'Put it on', tail: 'marked',
    fields: [{ id: 'what', type: 'pick', label: 'Put on', options: [['words', 'Words'], ['logo', 'A logo or a picture']] }, { id: 'text', type: 'area', rows: 2, label: 'Words', placeholder: '© Your name', hint: '{date} is today, {taken} the day the photo was taken, {n} counts the pictures and {name} is the name of the file.', when: v => v.what === 'words' }, { id: 'logo', type: 'file', label: 'Logo', hint: 'A PNG with nothing behind it looks best.', when: v => v.what === 'logo' }, { id: 'font', type: 'pick', label: 'Letters', options: PicFonts, when: v => v.what === 'words' },
      { id: 'way', type: 'pick', label: 'How', options: [['one', 'In one place'], ['all', 'All over it'], ['under', 'On a strip below']], hint: v => v.way === 'all' ? 'Hard to cut off or paint out.' : '' }, { id: 'at', type: 'place', label: 'Where', options: [['tl', 'Top left'], ['tc', 'Top middle'], ['tr', 'Top right'], ['ml', 'Middle left'], ['mc', 'Middle'], ['mr', 'Middle right'], ['bl', 'Bottom left'], ['bc', 'Bottom middle'], ['br', 'Bottom right']], value: 'br', when: v => v.way === 'one' }, { type: 'note', label: 'Or drag it to its place in the picture.', when: v => v.way === 'one' },
      { id: 'size', type: 'range', label: 'Size', min: 1, max: 40, value: 6, say: n => String(n) }, { id: 'angle', type: 'range', label: 'Lean', min: -90, max: 90, step: 5, value: 0, say: n => `${n}°`, when: v => v.way === 'one' }, { id: 'op', type: 'range', label: 'How strong', min: 5, max: 100, value: 90, say: n => `${n}%`, when: v => v.way !== 'under' }, { id: 'ink', type: 'colour', label: 'Colour', any: true, options: [['#FFFFFF', 'White'], ['#111827', 'Black'], ['#FACC15', 'Yellow'], ['#DC2626', 'Red'], ['#14B892', 'Green']], when: v => v.what === 'words' }, { id: 'side', type: 'pick', label: 'Behind the words', options: [['shade', 'A soft shadow'], ['line', 'An outline'], ['strip', 'A strip'], ['', 'Nothing']], when: v => v.what === 'words' && v.way !== 'under' }, PicKind],
    info: (f, v) => v.what === 'words' && /\{taken\}/i.test(v.text) && f.taken === null ? 'This photo does not say when it was taken' : `${f.w} × ${f.h}`,
    changed(job, k) { if (k === 'at') job.v.px = job.v.py = null; if (k === 'way' && job.v.way === 'under' && job.v.ink === '#FFFFFF') job.v.ink = '#111827'; },
    none: (f, v) => v.what === 'logo' ? !v.logo?.bytes && 'Choose the logo to see it here.' : !v.text.trim() && 'Type the words to see them here.',
    async draw(src, f, v, { nth, sample }) {
      const W = src.width, H = src.height, u = Math.min(W, H) / 100, strip = v.way === 'under'; let s = u * v.size * .9, L = [], logo = null, c = Pic.canvas(W, H), g = Pix.ctx(c), w, h; const dark = PicMark.dark(v.ink), face = () => { g.font = `700 ${s}px ${picFont(v.font)}`; };
      if (v.what === 'logo') { logo = v.logo.im ||= await createImageBitmap(new Blob([v.logo.bytes])); h = u * v.size * 2.4; w = h * logo.width / logo.height; const z = Math.min(1, W * .96 / w); w *= z; h *= z; }
      else {
        if (/\{taken\}/i.test(v.text) && f.taken === undefined) f.taken = PicFacts.read(new Uint8Array(await f.blob.arrayBuffer())).when || null; if (v.font) await DocFonts.ready(v.font, v.text);
        L = v.text.trim().replace(/\{date\}/gi, PdfDraw.day()).replace(/\{taken\}/gi, () => f.taken ? PdfDraw.day(f.taken) : '').replace(/\{n\}/gi, nth + 1).replace(/\{name\}/gi, () => ToolKit.base(f.name)).split('\n'); face(); w = Math.max(1, ...L.map(t => g.measureText(t).width)); if (v.way !== 'all' && w > W * .95) { s *= W * .95 / w; face(); w = Math.max(1, ...L.map(t => g.measureText(t).width)); } h = s * 1.26 * L.length;
      }
      if (strip) { const b = h + u * 5; c = Pic.canvas(W, H + b); g = Pix.ctx(c); g.fillStyle = dark ? '#fff' : '#111827'; g.fillRect(0, 0, c.width, c.height); } g.drawImage(src, 0, 0);
      const put = (x, y) => {                                     // x, y are the middle of it
        if (logo) return void g.drawImage(logo, x - w / 2, y - h / 2, w, h); face(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
        if (v.side === 'strip' && !strip && v.way === 'one') { g.save(); g.globalAlpha *= .62; g.fillStyle = dark ? '#fff' : '#000'; Pix.round(g, x - w / 2 - s * .45, y - h / 2 - s * .2, w + s * .9, h + s * .4, s * .25); g.fill(); g.restore(); }
        L.forEach((t, i) => { const Y = y - h / 2 + s * 1.26 * (i + .54); g.save(); if (!strip && v.side === 'shade') { g.shadowColor = dark ? 'rgba(255,255,255,.7)' : 'rgba(0,0,0,.65)'; g.shadowBlur = s * .16; } if (!strip && v.side === 'line') { g.strokeStyle = dark ? '#fff' : '#111827'; g.lineWidth = s * .14; g.strokeText(t, x, Y); } g.fillStyle = v.ink; g.fillText(t, x, Y); g.restore(); });
      };
      if (strip) { put(W / 2, H + (c.height - H) / 2); return c; } g.globalAlpha = v.op / 100;
      if (v.way === 'all') { g.translate(W / 2, H / 2); g.rotate(-Math.PI / 6); const far = Math.hypot(W, H) / 2, dx = w + Math.max(s, h) * 1.6, dy = h * (logo ? 1.9 : 2.6); for (let y = -far, r = 0; y < far + dy; y += dy, r++) for (let x = -far - (r % 2 ? dx / 2 : 0); x < far + dx; x += dx) put(x, y); return c; }
      const e = u * 3.5, a = v.angle * Math.PI / 180, bw = Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a)), bh = Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a)); let x = v.px != null ? v.px * W : { l: e + bw / 2, c: W / 2, r: W - e - bw / 2 }[v.at[1]], y = v.py != null ? v.py * H : { t: e + bh / 2, m: H / 2, b: H - e - bh / 2 }[v.at[0]];
      g.translate(x, y); g.rotate(a); put(0, 0); return c;
    },
    over(job, box, c) { box.classList.toggle('is-see', Boolean(job.see)); if (job.v.way !== 'one') return; PicDrag(c, { move: (x, y) => { job.v.px = Math.max(0, Math.min(1, x)); job.v.py = Math.max(0, Math.min(1, y)); ToolKit.look(0); } }); }
  }),

  'pic-frame': PicTool({
    title: 'Frames and corners', sub: 'A line, a mount, round corners, a shadow or an instant photo.', go: 'Put it in the frame', tail: 'framed',
    INK: { line: '#FFFFFF', double: '#FFFFFF', mat: '#5B4636', card: '#FFFFFF', film: '#111827', stamp: '#FFFFFF' },
    fields: [{ id: 'kind', type: 'pick', label: 'Kind', options: [['line', 'A line'], ['double', 'Two lines'], ['mat', 'Frame with a mount'], ['card', 'Instant photo'], ['round', 'Round corners'], ['circle', 'A circle'], ['shade', 'Soft shadow'], ['film', 'Film strip'], ['stamp', 'Postage stamp']] }, { id: 'size', type: 'range', label: 'Size', min: 1, max: 20, value: 6, say: n => String(n), when: v => v.kind !== 'circle' }, { id: 'ink', type: 'colour', label: 'Colour', any: true, options: [['#FFFFFF', 'White'], ['#111827', 'Black'], ['#5B4636', 'Wood'], ['#C9A227', 'Gold'], ['#14B892', 'Green'], ['#DC2626', 'Red']], when: v => !/round|circle|shade/.test(v.kind) }, { id: 'words', type: 'text', label: 'Written under it', placeholder: 'A summer day', when: v => v.kind === 'card' }, { id: 'font', type: 'pick', label: 'Letters', options: [['hand', 'Handwriting'], ['script', 'Fancy'], ['', 'Plain'], ['typewriter', 'Typewriter']], when: v => v.kind === 'card' }, { id: 'back', type: 'pick', label: 'Round the outside', options: [['', 'See-through'], ['#FFFFFF', 'White'], ['#111827', 'Black']], when: v => /round|circle|shade|stamp/.test(v.kind) }, PicKind],
    changed(job, k) { if (k === 'kind' && this.INK[job.v.kind]) job.v.ink = this.INK[job.v.kind]; },
    async draw(src, f, v) {
      const w = src.width, h = src.height, u = Math.min(w, h) / 100, z = v.size, mk = (l, t = l, r = l, b = t) => { const c = Pic.canvas(w + l + r, h + t + b); return [c, Pix.ctx(c)]; };
      if (v.kind === 'line') { const e = u * z * .8, [c, g] = mk(e); g.fillStyle = v.ink; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, e, e); return c; }
      if (v.kind === 'double') { const [c, g] = mk(0); g.drawImage(src, 0, 0); g.strokeStyle = v.ink; g.lineWidth = u * z * .22; let i = u * z * .7; g.strokeRect(i, i, w - 2 * i, h - 2 * i); g.lineWidth = Math.max(1, u * z * .07); i = u * z * 1; g.strokeRect(i, i, w - 2 * i, h - 2 * i); return c; }
      if (v.kind === 'mat') { const a = u * z * .75, m = u * z * 1.5, e = a + m, [c, g] = mk(e), W = c.width, H = c.height, side = (pts, light) => { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.closePath(); g.fillStyle = v.ink; g.fill(); g.fillStyle = light > 0 ? `rgba(255,255,255,${light})` : `rgba(0,0,0,${-light})`; g.fill(); }; side([[0, 0], [W, 0], [W - a, a], [a, a]], .2); side([[W, 0], [W, H], [W - a, H - a], [W - a, a]], -.14); side([[0, H], [W, H], [W - a, H - a], [a, H - a]], -.24); side([[0, 0], [0, H], [a, H - a], [a, a]], .06); g.fillStyle = '#FBFAF5'; g.fillRect(a, a, W - 2 * a, H - 2 * a); g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = m * .3; g.fillRect(e - u * .3, e - u * .3, w + u * .6, h + u * .6); g.restore(); g.drawImage(src, e, e); return c; }
      if (v.kind === 'card') { const e = u * (2 + z * .6), b = Math.max(e * 3, u * 17), [c, g] = mk(e, e, e, b); g.fillStyle = v.ink; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, e, e); const t = v.words.trim(); if (t) { if (v.font) await DocFonts.ready(v.font, t); let s = b * .42; const face = () => { g.font = `${v.font === 'hand' ? 700 : 400} ${s}px ${picFont(v.font)}`; }; face(); s *= Math.min(1, w * .96 / g.measureText(t).width); face(); g.fillStyle = PicMark.dark(v.ink) ? '#fff' : '#1F2937'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, c.width / 2, e + h + b * .5); } return c; }
      if (v.kind === 'round' || v.kind === 'circle') { const s = v.kind === 'circle' ? Math.min(w, h) : 0, c = s ? Pic.canvas(s, s) : Pic.canvas(w, h), g = Pix.ctx(c); if (v.back) { g.fillStyle = v.back; g.fillRect(0, 0, c.width, c.height); } if (s) { g.beginPath(); g.arc(s / 2, s / 2, s / 2, 0, 7); } else Pix.round(g, 0, 0, w, h, u * z * 2.5); g.clip(); g.drawImage(src, (c.width - w) / 2, (c.height - h) / 2); return c; }
      if (v.kind === 'shade') { const e = u * z * 1.3, [c, g] = mk(e); if (v.back) { g.fillStyle = v.back; g.fillRect(0, 0, c.width, c.height); } g.save(); g.shadowColor = v.back === '#111827' ? 'rgba(255,255,255,.4)' : 'rgba(0,0,0,.5)'; g.shadowBlur = e * .7; g.shadowOffsetY = e * .2; g.fillStyle = '#fff'; g.fillRect(e, e, w, h); g.restore(); g.drawImage(src, e, e); return c; }
      if (v.kind === 'film') { const e = u * (z * .9 + 4), side = u * 1.6, [c, g] = mk(side, e); g.fillStyle = v.ink; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, side, e); g.fillStyle = PicMark.dark(v.ink) ? '#F3F4F6' : '#111827'; const hw = e * .42, n = Math.max(3, Math.round(c.width / (hw * 1.9))), d = c.width / n; for (let i = 0; i < n; i++) for (const y of [e * .22, c.height - e * .78]) { Pix.round(g, d * (i + .5) - hw / 2, y, hw, e * .56, hw * .2); g.fill(); } return c; }
      const e = u * (z * .8 + 3), [c, g] = mk(e), W = c.width, H = c.height, r = e * .3, nx = Math.round(W / (r * 3)), ny = Math.round(H / (r * 3)); g.fillStyle = v.ink; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'destination-out'; const hole = (x, y) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }; for (let i = 0; i <= nx; i++) { hole(W * i / nx, 0); hole(W * i / nx, H); } for (let i = 0; i <= ny; i++) { hole(0, H * i / ny); hole(W, H * i / ny); } if (v.back) { g.globalCompositeOperation = 'destination-over'; g.fillStyle = v.back; g.fillRect(0, 0, W, H); } g.globalCompositeOperation = 'source-over'; g.drawImage(src, e, e); return c;
    }
  }),

  'pic-pad': PicTool({
    title: 'Fit to a shape', sub: 'Square, tall or wide. Nothing cut off, unless you want it to be.', go: 'Fit it', tail: 'fitted',
    fields: [{ id: 'shape', type: 'pick', label: 'Shape', options: [['1:1', 'Square'], ['4:5', '4 : 5'], ['3:4', '3 : 4'], ['9:16', 'Phone screen'], ['16:9', 'Wide'], ['4:3', '4 : 3'], ['3:2', '3 : 2'], ['2:3', '2 : 3'], ['210:297', 'A4 page'], ['own', 'My own']] }, { id: 'a', type: 'number', label: 'Width', min: 1, max: 100, value: 5, when: v => v.shape === 'own' }, { id: 'b', type: 'number', label: 'Height', min: 1, max: 100, value: 7, when: v => v.shape === 'own' }, { id: 'fill', type: 'pick', label: 'Round the picture', options: [['blur', 'The same, blurred'], ['ink', 'A colour'], ['pic', 'Colours of the picture'], ['two', 'Two colours'], ['cut', 'Nothing: cut the edges']] }, { id: 'ink', type: 'colour', label: 'Colour', any: true, options: PicBack, when: v => /ink|two/.test(v.fill) }, { id: 'ink2', type: 'colour', label: 'Second colour', any: true, options: [['#14B892', 'Green'], ['#2457C5', 'Blue'], ['#DC2626', 'Red'], ['#111827', 'Black'], ['#FFFFFF', 'White']], when: v => v.fill === 'two' }, { id: 'edge', type: 'range', label: 'Space round it', min: 0, max: 30, value: 0, say: n => n ? `${n}%` : 'None', when: v => v.fill !== 'cut' }, { id: 'rnd', type: 'range', label: 'Round corners', min: 0, max: 30, value: 0, say: n => n ? String(n) : 'No', when: v => v.fill !== 'cut' }, { id: 'shade', type: 'switch', label: 'A soft shadow', when: v => v.fill !== 'cut' }, PicKind],
    draw(src, f, v) {
      const [a, b] = v.shape === 'own' ? [+v.a || 1, +v.b || 1] : v.shape.split(':').map(Number), w = src.width, h = src.height, cut = v.fill === 'cut'; let W = Math[cut ? 'min' : 'max'](w, h * a / b), H = W * b / a; const k = Pix.room(W, H); W *= k; H *= k; const c = Pic.canvas(W, H), g = Pix.ctx(c), z = cut ? k : Math.min(W / w, H / h) * (1 - v.edge / 100), pw = w * z, ph = h * z, x = (W - pw) / 2, y = (H - ph) / 2;
      if (v.fill === 'blur') { const s = Pix.soften(Pix.size(src, Math.min(400, w), Math.min(400, w) * h / w), 14), q = Math.max(W / w, H / h) * 1.12; g.drawImage(s, (W - w * q) / 2, (H - h * q) / 2, w * q, h * q); g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(0, 0, W, H); }
      else if (!cut) { let p = [v.ink, v.fill === 'two' ? v.ink2 : v.ink]; const tall = H * w > W * h; if (v.fill === 'pic') { const s = Pix.size(src, tall ? 1 : 40, tall ? 40 : 1), d = s.getContext('2d').getImageData(0, 0, s.width, s.height).data, at = i => `rgb(${d[i]},${d[i + 1]},${d[i + 2]})`; p = [at(0), at(d.length - 4)]; } const G = tall ? g.createLinearGradient(0, 0, 0, H) : g.createLinearGradient(0, 0, W, 0); G.addColorStop(0, p[0]); G.addColorStop(1, p[1]); g.fillStyle = G; g.fillRect(0, 0, W, H); }
      const r = cut ? 0 : v.rnd / 100 * Math.min(pw, ph); if (v.shade && !cut) { g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = Math.max(W, H) * .03; g.shadowOffsetY = Math.max(W, H) * .01; g.fillStyle = '#888'; Pix.round(g, x + 1, y + 1, pw - 2, ph - 2, r); g.fill(); g.restore(); } g.save(); if (r) { Pix.round(g, x, y, pw, ph, r); g.clip(); } g.drawImage(src, x, y, pw, ph); g.restore(); return c;
    },
    info: (f, v, c) => `${f.w} × ${f.h}, now ${v.shape === 'own' ? `${v.a} : ${v.b}` : v.shape === '210:297' ? 'A4' : v.shape.replace(':', ' : ')}`
  }),

  'pic-tiles': {
    title: 'Cut into pieces', sub: 'A grid, slides that run on, or a long screenshot page by page.', takes: 'image', sample: 1, go: 'Cut it',
    fields: [{ id: 'way', type: 'pick', label: 'How', options: [['grid', 'A grid'], ['slides', 'Slides side by side'], ['long', 'A long picture, page by page']], hint: v => ({ slides: 'Swiping from one to the next, the picture runs on.', long: 'It is cut where there is a gap between the lines, when there is one near.' })[v.way] || '' }, { id: 'c', type: 'range', label: 'Across', min: 1, max: 10, value: 3, say: n => String(n), when: v => v.way === 'grid' }, { id: 'r', type: 'range', label: 'Down', min: 1, max: 10, value: 3, say: n => String(n), when: v => v.way === 'grid' }, { id: 'sq', type: 'switch', label: 'Make every piece square', hint: 'Cuts a little from the edges first', when: v => v.way === 'grid' }, { id: 'n', type: 'range', label: 'Slides', min: 2, max: 10, value: 3, say: n => String(n), when: v => v.way === 'slides' }, { id: 'shape', type: 'pick', label: 'Shape of a slide', options: [['4:5', '4 : 5'], ['1:1', 'Square'], ['9:16', 'Phone screen'], ['3:4', '3 : 4']], when: v => v.way === 'slides' }, { id: 'page', type: 'pick', label: 'Shape of a page', options: [['210:297', 'A4'], ['9:16', 'Phone screen'], ['1:1', 'Square']], when: v => v.way === 'long' }, { id: 'back', type: 'switch', label: 'Number them from the end', hint: 'For a profile page, where the last one posted comes first', when: v => v.way !== 'long' }, { ...PicKind }],
    /** The pieces, as [x, y, width, height] in the picture's own dots. */
    async parts(f, v) {
      if (v.way === 'grid') { const C = +v.c, R = +v.r, s = Math.min(f.w / C, f.h / R), [w, h] = v.sq ? [s, s] : [f.w / C, f.h / R], x = (f.w - w * C) / 2, y = (f.h - h * R) / 2; return Array.from({ length: C * R }, (_, i) => [x + i % C * w, y + Math.floor(i / C) * h, w, h]); }
      if (v.way === 'slides') { const n = +v.n, [a, b] = v.shape.split(':').map(Number), k = Math.min(f.w / (a * n), f.h / b), w = a * k, h = b * k, x = (f.w - w * n) / 2, y = (f.h - h) / 2; return Array.from({ length: n }, (_, i) => [x + i * w, y, w, h]); }
      const [a, b] = v.page.split(':').map(Number), H = f.w * b / a, out = []; if (f.h <= H * 1.02) return [[0, 0, f.w, f.h]]; if (!f.rows) { const z = Math.min(1, 6000 / f.h), c = Pic.canvas(90, f.h * z), g = Pix.ctx(c); g.drawImage(await Pix.img(f), 0, 0, 90, c.height); const d = g.getImageData(0, 0, 90, c.height).data; f.rows = Array.from({ length: c.height }, (_, y) => { let lo = 255, hi = 0; for (let x = 0; x < 90; x++) { const p = (y * 90 + x) * 4, l = d[p] + d[p + 1] + d[p + 2]; lo = Math.min(lo, l / 3); hi = Math.max(hi, l / 3); } return hi - lo; }); f.rowk = z; }
      let y = 0; while (y < f.h - 1) { let e = Math.min(f.h, y + H); if (f.h - e < H * .06 && f.h - y < H * 1.06) e = f.h; if (e < f.h) { const from = Math.round((y + H * .72) * f.rowk), to = Math.round(e * f.rowk); let run = 0; for (let i = to; i > from; i--) { if (f.rows[i] < 10) { if (++run >= 5 * Math.max(.4, f.rowk)) { e = (i + run / 2) / f.rowk; break; } } else run = 0; } } out.push([0, y, f.w, e - y]); y = e; } return out;
    },
    async show({ files: [f], v }) { const src = await PicSmall(f, f.h > f.w * 4 ? 1600 : 760), k = src.width / f.w, c = Pic.canvas(src.width, src.height), g = Pix.ctx(c), all = await this.parts(f, v); g.globalAlpha = .28; g.drawImage(src, 0, 0); g.globalAlpha = 1; const t = Math.max(1.5, c.width / 260); all.forEach(([x, y, w, h], i) => { g.drawImage(src, x * k, y * k, w * k, h * k, x * k, y * k, w * k, h * k); }); g.lineWidth = t * 2; g.strokeStyle = '#fff'; for (const [x, y, w, h] of all) g.strokeRect(x * k, y * k, w * k, h * k); g.lineWidth = t; g.strokeStyle = '#14B892'; for (const [x, y, w, h] of all) g.strokeRect(x * k, y * k, w * k, h * k); const s = Math.max(12, Math.min(34, all[0][2] * k * .22)); g.font = `700 ${s * .7}px ${PicFace}`; g.textAlign = 'center'; g.textBaseline = 'middle'; all.forEach(([x, y], i) => { g.fillStyle = '#0C9A7A'; g.beginPath(); g.arc(x * k + s * .8, y * k + s * .8, s * .6, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillText(v.back && v.way !== 'long' ? all.length - i : i + 1, x * k + s * .8, y * k + s * .84); }); return c; },
    async run([f], v, { say }) {
      const all = await this.parts(f, v), out = []; if (all.length < 2) return { files: [], note: v.way === 'long' ? 'It fits on one page already.' : 'One piece is the whole picture. Choose more across or down.' }; const im = await Pix.img(f);
      for (const [i, [x, y, w, h]] of all.entries()) { await say(`Piece ${i + 1} of ${all.length}`, i / all.length); const X = Math.round(x), Y = Math.round(y), c = Pic.canvas(Math.round(x + w) - X, Math.round(y + h) - Y); c.getContext('2d').drawImage(im, -X, -Y); const n = v.back && v.way !== 'long' ? all.length - i : i + 1; out.push(await Pix.save(c, f, v.type, String(n).padStart(2, '0'), { q: .95 })); } out.sort((a, b) => a.name.localeCompare(b.name)); return { files: out, note: v.back && v.way !== 'long' ? 'Post them in the order of their numbers.' : v.way === 'grid' ? 'Numbered from the top left, row by row.' : 'Numbered from the start.' };
    }
  }
});

/** A finger on the picture shown: where it is, in shares of the picture. */
function PicDrag(c, { down, move, up, tap }) {
  c.classList.add('no-swipe'); c.style.touchAction = 'none'; let from = null, far = false; const at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  // The picture is drawn again while it is dragged, so the finger is followed on the box round it.
  const box = c.parentElement; box.classList.add('no-swipe'); box.style.touchAction = 'none';
  c.onpointerdown = e => { e.preventDefault(); from = at(e); far = false; const r = c.getBoundingClientRect(), where = q => [(q.clientX - r.left) / r.width, (q.clientY - r.top) / r.height]; down?.(...from); const go = q => { if (Math.hypot(q.clientX - e.clientX, q.clientY - e.clientY) > 6) far = true; if (far) move?.(...where(q), from); }, end = q => { removeEventListener('pointermove', go); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); if (!far && q.type === 'pointerup') tap?.(...from); up?.(far); }; addEventListener('pointermove', go); addEventListener('pointerup', end); addEventListener('pointercancel', end); };
}

/* =========================================================
   Joining
   ========================================================= */
const PicLay = {
  /* 'r:1,2' is one picture on top and two below it; 'c:' is the same in columns. A
     longer first part gets more room. */
  SETS: { 2: ['c:1,1', 'r:1,1', 'c2:1,1', 'r2:1,1'], 3: ['r2:1,2', 'c2:1,2', 'c:1,1,1', 'r:1,1,1', 'r:2,1'], 4: ['r:2,2', 'r2:1,3', 'c2:1,3', 'r:1,2,1', 'c:1,1,1,1'], 5: ['r:2,3', 'r:3,2', 'c:2,3', 'r2:1,4', 'r:1,2,2'], 6: ['r:3,3', 'r:2,2,2', 'r:1,2,3', 'r2:1,5', 'c:1,3,2'], 7: ['r:2,3,2', 'r:3,4', 'r2:1,3,3', 'c:2,3,2'], 8: ['r:2,2,2,2', 'r:4,4', 'r:3,2,3', 'r2:2,3,3'], 9: ['r:3,3,3', 'r:4,5', 'r2:1,4,4', 'r:2,3,4'] },
  /** @returns [[x, y, w, h]] in shares of the whole */
  cells(lay) { const [k, l] = lay.split(':'), n = l.split(',').map(Number), big = k[1] === '2', all = n.length + (big ? .7 : 0), out = []; let at = 0; n.forEach((m, i) => { const t = (i || !big ? 1 : 1.7) / all; for (let j = 0; j < m; j++) out.push(k[0] === 'r' ? [j / m, at, 1 / m, t] : [at, j / m, t, 1 / m]); at += t; }); return out; },
  /**
   * How far the second screenshot runs on from the first: rows of the second that the
   * first already shows, looked for as the same rows at another height.
   * @returns { a, b } keep the first down to a, and the second from b on; or null
   */
  overlap(A, B) {
    const W = 40, row = c => { const s = Pic.canvas(W, c.height), g = Pix.ctx(s); g.drawImage(c, 0, 0, W, c.height); const d = g.getImageData(0, 0, W, c.height).data, o = new Uint8Array(W * c.height); for (let i = 0; i < o.length; i++) o[i] = (d[i * 4] * 3 + d[i * 4 + 1] * 6 + d[i * 4 + 2]) / 10; return o; }, a = row(A), b = row(B), h = A.height, m = B.height, diff = (y, z) => { let s = 0; for (let x = 0; x < W; x++) s += Math.abs(a[y * W + x] - b[z * W + x]); return s / W; }, busy = y => { let lo = 255, hi = 0; for (let x = 0; x < W; x++) { const v = a[y * W + x]; if (v < lo) lo = v; if (v > hi) hi = v; } return hi - lo; };
    // Bars that stand still at the top and the bottom of the screen are the same in both.
    let foot = 0; while (foot < h * .22 && foot < m && diff(h - 1 - foot, m - 1 - foot) < 3) foot++; let head = 0, bad = 0; for (let y = 0; y < Math.min(h, m) * .25 && bad < h * .03; y++) if (diff(y, y) < 3) { head = y + 1; bad = 0; } else bad++;
    const end = h - foot, least = Math.max(24, h * .04), score = (off, step) => { let s = 0, n = 0, t = 0; for (let y = Math.max(off + head, head); y < end; y += step) { const z = y - off; if (z >= m - foot) break; const u = busy(y); if (u > 14) { t++; s += Math.min(60, diff(y, z)) * 1.0; n++; } else { s += Math.min(60, diff(y, z)) * .25; n += .25; } } return n && t * step >= least * .35 && (end - off - head) >= least ? s / n : 1e9; };
    let best = null, v = 1e9; for (let off = 4; off < end - head - least; off += 2) { const s = score(off, 5); if (s < v) { v = s; best = off; } } if (best === null) return null; for (let off = Math.max(1, best - 3), o = best; off <= o + 3; off++) { const s = score(off, 1); if (s < v || off === o - 3) { v = s; best = off; } }
    return v < 7 ? { a: end, b: end - best } : null;
  }
};
ToolKit.add({
  'pic-join': {
    title: 'Join pictures', sub: 'A collage, a row, one under another, or screenshots that run on.', takes: 'image', many: true, min: 2, sample: 1, go: 'Join them',
    fields: job => {
      const n = job.files.length, sets = PicLay.SETS[n], v = job.v; if (!sets && v.way === 'lay') v.way = 'grid'; if (sets && !sets.includes(v.lay)) v.lay = sets[0]; return [
        { id: 'way', type: 'pick', label: 'Arrange', options: [...(sets ? [['lay', 'Collage']] : []), ['grid', 'Grid'], ['neat', 'Neat rows'], ['col', 'One under another'], ['row', 'Side by side'], ['long', 'Screenshots that run on']], hint: v => ({ neat: 'Every picture whole, in rows of the same width.', long: 'What two screenshots both show is kept once. Choose them in order, from the top.' })[v.way] || '' },
        ...(sets ? [{ type: 'html', when: v => v.way === 'lay', html: () => `<div class="tk-row"><span class="tk-label">Layout</span><div class="px-lays">${sets.map((l, i) => `<button type="button" class="${v.lay === l ? 'on' : ''}" data-tk="set" data-k="lay" data-v="${l}" aria-label="Layout ${i + 1}" aria-pressed="${v.lay === l}"><svg viewBox="0 0 40 40">${PicLay.cells(l).map(([x, y, w, h]) => `<rect x="${x * 40 + 1.2}" y="${y * 40 + 1.2}" width="${w * 40 - 2.4}" height="${h * 40 - 2.4}" rx="2"/>`).join('')}</svg></button>`).join('')}</div><p class="tk-hint">Drag a picture inside its place. Tap one and then another to swap them.</p></div>` }] : []),
        { id: 'shape', type: 'pick', label: 'Shape of the whole', options: [['1:1', 'Square'], ['4:5', '4 : 5'], ['3:4', '3 : 4'], ['9:16', 'Phone screen'], ['4:3', '4 : 3'], ['16:9', 'Wide'], ['210:297', 'A4']], when: v => v.way === 'lay' }, { id: 'per', type: 'range', label: 'In each row', min: 2, max: 8, value: 3, say: n => String(n), when: v => /grid|neat/.test(v.way) }, { id: 'crop', type: 'switch', label: 'Fill every square', hint: 'Cuts a little from the edges', value: true, when: v => v.way === 'grid' },
        { id: 'gap', type: 'range', label: 'Space between', min: 0, max: 60, value: 8, say: n => n ? String(n) : 'None', when: v => v.way !== 'long' }, { id: 'edge', type: 'switch', label: 'The same space round the outside', value: true, when: v => v.way !== 'long' }, { id: 'rnd', type: 'range', label: 'Round corners', min: 0, max: 40, value: 0, say: n => n ? String(n) : 'No', when: v => v.way !== 'long' }, { id: 'back', type: 'colour', label: 'Behind them', any: true, options: PicBack, when: v => v.way !== 'long' }, { type: 'order', label: 'Order' }, { id: 'side', type: 'pick', label: 'Longest side', options: [[2400, '2400 dots'], [1600, '1600 dots'], [4000, '4000 dots'], [6000, '6000 dots']], when: v => /lay|grid|neat/.test(v.way) }, { id: 'type', type: 'pick', label: 'Save as', options: Pix.TYPES.slice(1) }];
    },
    /** Where each picture goes: [{ x, y, w, h, cut }], on a sheet of W × H. */
    plan(fs, v) {
      const n = fs.length, mid = l => [...l].sort((a, b) => a - b)[l.length >> 1], box = []; let W, H;
      if (v.way === 'lay') { const [a, b] = v.shape.split(':').map(Number), k = v.side / Math.max(a, b); W = a * k; H = b * k; const g = v.gap * Math.min(W, H) / 1000, e = v.edge ? g : 0, iw = W - 2 * e + g, ih = H - 2 * e + g; for (const [x, y, w, h] of PicLay.cells(v.lay)) box.push({ x: e + x * iw, y: e + y * ih, w: w * iw - g, h: h * ih - g, cut: true }); return { W, H, box }; }
      if (v.way === 'neat' || v.way === 'grid') {
        const per = Math.min(n, +v.per), g = v.gap * 1.2, e = v.edge ? g : 0; W = 1000; let y = e;
        if (v.way === 'grid') { const w = (W - 2 * e - g * (per - 1)) / per, h = w * mid(fs.map(f => f.h / f.w)); fs.forEach((_, i) => box.push({ x: e + i % per * (w + g), y: e + Math.floor(i / per) * (h + g), w, h, cut: v.crop })); H = 2 * e + Math.ceil(n / per) * (h + g) - g; }
        else { const usual = mid(fs.map(f => f.w / f.h)) * per; for (let i = 0; i < n;) { let r = [], sum = 0; while (i < n && (!r.length || sum + fs[i].w / fs[i].h / 2 < usual)) { r.push(fs[i]); sum += fs[i].w / fs[i].h; i++; } const last = i >= n && sum < usual * .6, h = (W - 2 * e - g * (r.length - 1)) / (last ? Math.max(sum, usual * .8) : sum); let x = e; for (const f of r) { const w = h * f.w / f.h; box.push({ x, y, w, h }); x += w + g; } y += h + g; } H = y - g + e; }
        const k = v.side / Math.max(W, H); for (const b of box) for (const q of ['x', 'y', 'w', 'h']) b[q] *= k; return { W: W * k, H: H * k, box };
      }
      const row = v.way === 'row', s = mid(fs.map(f => row ? f.h : f.w)), g = v.gap * s / 700, e = v.edge ? g : 0; let at = e; for (const f of fs) { const l = s * (row ? f.w / f.h : f.h / f.w); box.push(row ? { x: at, y: e, w: l, h: s } : { x: e, y: at, w: s, h: l }); at += l + g; } return { W: row ? at - g + e : s + 2 * e, H: row ? s + 2 * e : at - g + e, box };
    },
    one(g, im, f, b, v, k, W, H) { const x = b.x * k, y = b.y * k, w = b.w * k, h = b.h * k, z = Math[b.cut ? 'max' : 'min'](w / im.width, h / im.height), pw = im.width * z, ph = im.height * z, [sx, sy] = f.shift || [.5, .5]; g.save(); const r = v.rnd / 100 * Math.min(w, h), ex = b.cut ? 0 : (w - pw) / 2, ey = b.cut ? 0 : (h - ph) / 2; Pix.round(g, x + ex, y + ey, w - 2 * ex, h - 2 * ey, r); g.clip(); g.drawImage(im, x + (w - pw) * (b.cut ? sx : .5), y + (h - ph) * (b.cut ? sy : .5), pw, ph); g.restore(); },
    async draw(fs, v, sample, say = () => {}) {
      if (v.way === 'long') return this.long(fs, v, sample, say);
      const { W, H, box } = this.plan(fs, v), k = sample ? Math.min(1, 900 / Math.max(W, H)) : Pix.room(W, H), c = Pic.canvas(W * k, H * k), g = Pix.ctx(c); g.fillStyle = v.back; g.fillRect(0, 0, c.width, c.height);
      for (const [i, f] of fs.entries()) { await say(f.name, i / fs.length); const im = sample ? await PicSmall(f, 500) : await Pix.img(f); this.one(g, im, f, box[i], v, k, W, H); if (!sample) Pix.free(f, fs.length); } c.small = k < 1; return c;
    },
    /** Screenshots under one another, each from where the one before stops. */
    async long(fs, v, sample, say) {
      const w = Math.min(...fs.map(f => f.w), 2000), key = fs.map(f => f.id || f.name).join('|') + w; let cuts = this.cuts?.key === key ? this.cuts : null; const at = async f => Pix.size(await Pix.img(f), w, f.h * w / f.w);
      if (!cuts) { cuts = { key, list: [], miss: 0 }; let A = await at(fs[0]); for (let i = 1; i < fs.length; i++) { await say(`Looking where ${fs[i].name} goes on`, i / fs.length / 2); await new Promise(r => setTimeout(r)); const B = await at(fs[i]), o = PicLay.overlap(A, B); if (!o) cuts.miss++; cuts.list.push(o || { a: A.height, b: 0 }); A = B; Pix.free(fs[i], fs.length); } this.cuts = cuts; }
      const hs = fs.map(f => Math.round(f.h * w / f.w)), part = fs.map((_, i) => [i ? cuts.list[i - 1].b : 0, i < fs.length - 1 ? cuts.list[i].a : hs[i]]).map(([a, b]) => [a, Math.max(a, b)]), H = part.reduce((n, [a, b]) => n + b - a, 0), k = sample ? Math.min(1, 1500 / H, 500 / w) : Pix.room(w, H), c = Pic.canvas(w * k, H * k), g = Pix.ctx(c); let y = 0;
      for (const [i, [a, b]] of part.entries()) { if (b > a) { const im = await at(fs[i]); g.drawImage(im, 0, a, w, b - a, 0, y * k, w * k, (b - a) * k); } y += b - a; Pix.free(fs[i], fs.length); } c.miss = cuts.miss; c.small = k < 1 && !sample; return c;
    },
    async show(job) { const c = await this.draw(job.files, job.v, true); job.look = c; if (job.picked != null && job.v.way === 'lay') { const { W, box } = this.plan(job.files, job.v), k = c.width / W, b = box[job.picked], g = c.getContext('2d'); if (b) { g.lineWidth = 6; g.strokeStyle = '#14B892'; g.strokeRect(b.x * k + 3, b.y * k + 3, b.w * k - 6, b.h * k - 6); } } return c; },
    over(job, box, c) {
      const { v, files } = job; if (!/lay|grid/.test(v.way)) return; const { W, H, box: cells } = this.plan(files, v), find = (x, y) => cells.findIndex(b => x * W >= b.x && x * W <= b.x + b.w && y * H >= b.y && y * H <= b.y + b.h); let on = -1, was = null;
      PicDrag(c, { down: (x, y) => { on = find(x, y); was = files[on]?.shift || [.5, .5]; }, move: (x, y, from) => { const b = cells[on], f = files[on]; if (!f || !b.cut) return; const z = Math.max(b.w / f.w, b.h / f.h), ox = f.w * z - b.w, oy = f.h * z - b.h, lim = n => Math.max(0, Math.min(1, n)); f.shift = [ox > 1 ? lim(was[0] - (x - from[0]) * W / ox) : .5, oy > 1 ? lim(was[1] - (y - from[1]) * H / oy) : .5]; const g = c.getContext('2d'), k = c.width / W; if (f.tiny) { g.fillStyle = v.back; g.fillRect(b.x * k, b.y * k, b.w * k, b.h * k); this.one(g, f.tiny, f, b, v, k, W, H); } },
        tap: (x, y) => { const i = find(x, y); if (i < 0) return; if (job.picked == null || v.way !== 'lay' && job.picked === i) job.picked = i; else if (job.picked === i) job.picked = null; else { [files[i], files[job.picked]] = [files[job.picked], files[i]]; job.picked = null; ToolKit.redraw(); } ToolKit.look(0); } });
    },
    async run(files, v, { say }) { const c = await this.draw(files, v, false, say); return { files: [{ name: `${ToolKit.base(files[0].name)} joined.${Pix.EXT[v.type]}`, kind: 'image', blob: await Pix.encode(v.type === 'jpeg' ? Pix.flat(c, v.back) : c, v.type, .93) }], note: [c.small ? 'Made a little smaller, because a picture that large would not open on most phones.' : '', c.miss ? `${c.miss === 1 ? 'One screenshot does' : `${c.miss} screenshots do`} not run on from the one before, so ${c.miss === 1 ? 'it was' : 'they were'} put under it whole.` : ''].filter(Boolean).join(' ') }; }
  },

  'pic-id': {
    title: 'ID card on one page', sub: 'Both sides, straightened, at their real size and ready to print.', takes: 'image', two: ['First, the front of the card.', 'Now the back of it.'], min: 2, sample: 1, go: 'Make the page',
    fields: [{ id: 'size', type: 'pick', label: 'Size', options: [['card', 'Card, 8.6 × 5.4 cm'], ['pass', 'Passport page, 12.5 × 8.8 cm'], ['wide', 'Large']] }, { id: 'way', type: 'pick', label: 'Arrange', options: [['', 'One under another'], ['1', 'Side by side']], when: v => v.size === 'card' }, { id: 'find', type: 'switch', label: 'Find the card and straighten it', hint: 'Takes away the table round it', value: true }, { id: 'round', type: 'switch', label: 'Round corners, like the card', when: v => v.size === 'card' }, { id: 'copies', type: 'pick', label: 'Copies on the page', options: [[1, '1'], [2, '2'], [3, '3'], [4, '4']], when: v => v.size === 'card' }, { id: 'line', type: 'switch', label: 'A thin line round each', value: true }, { id: 'look', type: 'pick', label: 'Colour', options: [['', 'As it is'], ['auto', 'Clearer'], ['grey', 'Grey, like a photocopy']] }, { id: 'say', type: 'text', label: 'Write across it', placeholder: 'Given to ABC Bank for KYC only', hint: 'So this copy cannot easily be used for something else.' }, { id: 'as', type: 'pick', label: 'Save as', options: [['pdf', 'PDF'], ['jpg', 'JPG']] }],
    async side(f, v, sample) {
      const key = [v.find, v.look, sample].join(); if (f.sided?.key === key) return f.sided.c; const src = sample ? await PicSmall(f, 900) : await Pix.img(f); let c = null, sure = true; if (v.find) { if (f.quad === undefined) f.quad = Pix.paper(await PicSmall(f, 900)); if (f.quad) c = Pix.warp(src, f.quad, sample ? 900 : 2600); else sure = false; }
      c ||= Pix.size(src, src.width * Math.min(1, 2200 / Math.max(src.width, src.height)), src.height * Math.min(1, 2200 / Math.max(src.width, src.height))); if (c.height > c.width * 1.1) { const t = Pic.canvas(c.height, c.width), g = Pix.ctx(t); g.translate(0, t.height); g.rotate(-Math.PI / 2); g.drawImage(c, 0, 0); c = t; } if (v.look) Pix.light(c, v.look === 'auto' ? { auto: true, crisp: 20 } : { look: 'grey' }); c.sure = sure; f.sided = { key, c }; return c;
    },
    async page(files, v, sample) {
      const doc = await PdfDraw.L.PDFDocument.create(), p = doc.addPage(PdfDraw.A4), [W, H] = PdfDraw.A4, cm = PdfDraw.cm, card = v.size === 'card', [w, h] = { card: [cm(8.56), cm(5.398)], pass: [cm(12.5), cm(8.8)], wide: [cm(16), cm(10.1)] }[v.size], n = card ? +v.copies : 1, side = card && (v.way || n > 2), gap = cm(.7); let miss = 0;
      const ims = []; for (const f of files.slice(0, 2)) { let c = await this.side(f, v, sample); if (!c.sure) miss++; if (v.round && card) { const d = Pic.canvas(c.width, c.height), g = Pix.ctx(d); Pix.round(g, 0, 0, d.width, d.height, d.width * .037); g.clip(); g.drawImage(c, 0, 0); c = d; ims.push([c, await doc.embedPng(await (await canvasBlob(c, 'image/png')).arrayBuffer())]); } else ims.push([c, await doc.embedJpg(await (await canvasBlob(Pix.flat(c), 'image/jpeg', .93)).arrayBuffer())]); }
      for (let k = 0; k < n; k++) for (const [i, [c, im]] of ims.entries()) {
        const z = Math.min(w / c.width, h / c.height), two = n === 2 && !side, x = side ? W / 2 + (i ? gap / 2 : -gap / 2 - w) : two ? W / 2 + (k ? gap / 2 : -gap / 2 - w) : (W - w) / 2, y = cm(2) + (side ? k : i) * (h + gap), bw = c.width * z, bh = c.height * z, X = x + (w - bw) / 2, Y = y + (h - bh) / 2; p.drawImage(im, { x: X, y: H - Y - bh, width: bw, height: bh }); if (v.line && !v.round) PdfDraw.line(p, X, Y, bw, bh, .55);
        const t = v.say.trim(); if (t) { const a = Math.atan2(h, w) * .75, size = Math.min(16, w * .92 / Math.max(6, t.length * .52)); await PdfDraw.words(doc, p, t, { x: x + w / 2, y: y + h / 2, size, colour: '#1D4ED8', opacity: .62, angle: -a * 180 / Math.PI, bold: true }); }
      }
      return { bytes: await doc.save(), miss };
    },
    async show(job) { const { bytes, miss } = await this.page(job.files, job.v, true); job.info = miss; return ToolKit.picture(new Blob([bytes], { type: 'application/pdf' })); },
    async run(files, v) {
      const { bytes, miss } = await this.page(files, v, false), name = `${ToolKit.base(files[0].name)} both sides`, note = miss ? `The corners of ${miss === 2 ? 'both cards' : 'one card'} were not clear, so the whole photo was used. “Crop and straighten” lets you mark the corners by hand first.` : ''; if (v.as !== 'jpg') return { files: [PdfDraw.pdf(bytes, `${name}.pdf`)], note };
      const pdf = await PdfView.open(new Uint8Array(bytes)); try { return { files: [{ name: `${name}.jpg`, kind: 'image', blob: await Pix.dpi(await Pix.encode((await PdfView.renderPage(pdf, 1, { targetWidth: 2480 })).canvas, 'jpeg', .92), 300) }], note }; } finally { PdfView.close(pdf); }
    }
  },

  /* =========================================================
     Hidden details
     ========================================================= */
  'pic-private': {
    title: 'Hidden details', sub: 'See what a photo says about you, and take it out.', takes: 'image', many: true, sample: 0, go: 'Take them out',
    async look(f) { if (f.facts) return f; const b = f.raw = new Uint8Array(await f.blob.arrayBuffer()); f.facts = PicFacts.read(b); f.clean = FileTools.strip(b); return f; },
    async prepare(job) { for (const f of job.files) { await this.look(f); Pix.free(f); } },
    fields(job) {
      const fs = job.files, place = fs.some(f => f.facts?.place), hid = fs.filter(f => f.facts?.hid).length, any = fs.some(f => f.clean?.found.length), one = f => { const l = f.facts.list, more = (f.clean?.found || []).includes('editing notes') && !l.some(x => x[0] === 'notes'); return `<div class="px-facts"><b>${esc(f.name)}</b>${l.length || more || f.facts.hid ? `<dl>${f.facts.hid ? '<div class="is-place"><dt>The place</dt><dd>In the photo, but hidden by Android</dd></div>' : ''}${l.map(([k, a, b]) => `<div${k === 'place' ? ' class="is-place"' : ''}><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}${more ? '<div><dt>Also</dt><dd>Notes left by an editing program</dd></div>' : ''}</dl>` : `<p>${f.clean ? 'Nothing about the place, the time or the phone.' : 'This kind of picture is made again, so nothing hidden is left in it.'}</p>`}</div>`; };
      return [{ type: 'html', html: () => fs.slice(0, 8).map(one).join('') + (fs.length > 8 ? `<p class="tk-hint">And ${fs.length - 8} more pictures.</p>` : '') }, ...(hid ? [{ type: 'note', label: `Android does not let apps see where a photo was taken, so it cannot be shown here. The ${hid === 1 ? 'photo' : 'photos'} in your gallery still ${hid === 1 ? 'has' : 'have'} it. The cleaned ${hid === 1 ? 'copy does' : 'copies do'} not.` }] : []), ...(any ? [{ id: 'how', type: 'pick', label: 'Take out', options: [['', 'Everything'], ...(place ? [['place', 'Only the place']] : [])] }] : []), { id: 'who', type: 'text', label: 'Write your own name in it', placeholder: 'Not needed', hint: 'It says who made the photo. Programs show it, but it is not seen in the picture. JPG only.', when: v => !v.how }, { type: 'note', label: 'The picture itself stays exactly the same.' }];
    },
    async run(files, v) {
      const out = [], who = (v.who || '').trim().slice(0, 80); let n = 0, same = 0, odd = 0;
      for (const f of files) {
        await this.look(f); let bytes = null, type = f.blob.type, ext = (/\.[a-z0-9]+$/i.exec(f.name) || [''])[0];
        if (v.how === 'place') { if (!f.facts.place) { same++; continue; } bytes = PicFacts.noPlace(f.raw); if (!bytes) { bytes = f.clean?.bytes; odd++; } }
        else if (f.clean) { if (!f.clean.found.length && !who) { same++; continue; } bytes = f.clean.bytes; } if (!bytes) { const c = Pix.flat(await Pix.img(f)), b = await Pix.encode(c, 'jpeg', .95); bytes = new Uint8Array(await b.arrayBuffer()); type = 'image/jpeg'; ext = '.jpg'; Pix.free(f, files.length); }
        if (who && !v.how) bytes = PicFacts.sign(bytes, who); n++; out.push({ name: `${ToolKit.base(f.name)} clean${ext}`, kind: 'image', blob: new Blob([bytes], { type }) });
      }
      return { files: out, note: n ? `${Pix.s(n, 'picture')} cleaned.${same ? ` ${same} had nothing to take out.` : ''}${odd ? ` In ${odd === 1 ? 'one' : odd} the place could not be taken out alone, so everything was.` : ''}` : 'There was nothing to take out.' };
    }
  }
});

/* =========================================================
   Moving pictures, comparing, printing
   ========================================================= */
const PicGif = {
  /** How many pictures a moving picture has, or 0 when this phone cannot say. */
  async open(f) { if (!('ImageDecoder' in window) || !/gif|webp|png|avif/.test(f.blob.type)) return null; try { const d = new ImageDecoder({ data: await f.blob.arrayBuffer(), type: f.blob.type }); await d.tracks.ready; await d.completed; if (d.tracks.selectedTrack.frameCount > 1) return d; d.close(); } catch (err) { console.warn('It could not be taken apart', err); } return null; },
  async frame(d, i) { const { image } = await d.decode({ frameIndex: i }), c = Pic.canvas(image.displayWidth, image.displayHeight); c.getContext('2d').drawImage(image, 0, 0); c.ms = (image.duration || 1e5) / 1000; image.close(); return c; }
};
ToolKit.add({
  'pic-gif': {
    title: 'Moving picture', sub: 'Photos that change by themselves, as a GIF. Or take a GIF apart.', takes: 'image', many: true, sample: 1, go: 'Make it', MOST: 80,
    async prepare(job) { job.apart = null; const f = job.files[0]; if (job.files.length === 1) { const d = f.moving === undefined ? f.moving = await PicGif.open(f) : f.moving; if (d) { job.apart = d; job.n = d.tracks.selectedTrack.frameCount; } } },
    fields: job => job.apart ? [{ type: 'note', label: `This moving picture has ${job.n} pictures in it.` }, { id: 'step', type: 'pick', label: 'Take out', options: [[1, 'Every one'], [2, 'Every second'], [5, 'Every fifth'], [10, 'Every tenth']] }, { ...PicKind, options: [['png', 'PNG'], ['jpeg', 'JPG']], id: 'to' }]
      : [...(job.files.length < 2 ? [{ type: 'note', label: 'Add more pictures: one alone does not move.' }] : []), { id: 'secs', type: 'range', label: 'Each one for', min: .1, max: 4, step: .1, value: .8, say: n => `${(+n).toFixed(1)} seconds` }, { id: 'soft', type: 'switch', label: 'Change softly from one to the next', hint: 'A larger file' }, { id: 'size', type: 'pick', label: 'Size', options: [[480, '480 dots'], [320, '320 dots'], [640, '640 dots'], [800, '800 dots']] }, { id: 'shape', type: 'pick', label: 'Shape', options: [['', 'As the first one'], ['1:1', 'Square'], ['4:5', '4 : 5'], ['9:16', 'Phone screen'], ['16:9', 'Wide']] }, { id: 'fit', type: 'pick', label: 'When a picture has another shape', options: [['fill', 'Cut the edges'], ['fit', 'Show all of it']] }, { id: 'ink', type: 'colour', label: 'Behind them', any: true, options: PicBack, when: v => v.fit === 'fit' }, { id: 'back', type: 'switch', label: 'There and back again' }, { id: 'loop', type: 'switch', label: 'Start again at the end', value: true }, { type: 'order', label: 'Order' }],
    async list(files, v, sample) {
      const a = files[0], [p, q] = v.shape ? v.shape.split(':').map(Number) : [a.w, a.h], k = (sample ? Math.min(420, v.size) : v.size) / Math.max(p, q), W = Math.round(p * k), H = Math.round(q * k), one = []; for (const f of files) { const im = await PicSmall(f, 900), c = Pic.canvas(W, H), g = Pix.ctx(c), z = Math[v.fit === 'fit' ? 'min' : 'max'](W / im.width, H / im.height); g.fillStyle = v.ink; g.fillRect(0, 0, W, H); const s = Pix.size(im, im.width * z, im.height * z); g.drawImage(s, (W - s.width) / 2, (H - s.height) / 2); one.push(c); Pix.free(f, files.length); }
      const go = v.back && one.length > 2 ? [...one, ...one.slice(1, -1).reverse()] : one; if (!v.soft || go.length < 2) return go.map(c => ({ c, ms: v.secs * 1000 })); const out = []; for (const [i, c] of go.entries()) { out.push({ c, ms: Math.max(100, v.secs * 1000 - 240) }); if (i === go.length - 1 && !v.loop) break; const next = go[(i + 1) % go.length]; for (let j = 1; j < 5; j++) { const m = Pic.canvas(W, H), g = m.getContext('2d'); g.drawImage(c, 0, 0); g.globalAlpha = j / 5; g.drawImage(next, 0, 0); out.push({ c: m, ms: 60 }); } } return out;
    },
    async show(job) {
      const c = Pic.canvas(8, 8), g = c.getContext('2d'); let list; if (job.apart) { list = []; for (let i = 0; i < Math.min(job.n, 24); i++) { const x = await PicGif.frame(job.apart, i); list.push({ c: x, ms: x.ms }); } } else list = await this.list(job.files, job.v, true); c.width = list[0].c.width; c.height = list[0].c.height; let i = 0; const turn = job.turn, next = () => { if (turn !== job.turn || job !== ToolKit.job || (i && !c.isConnected)) return; g.clearRect(0, 0, c.width, c.height); g.drawImage(list[i % list.length].c, 0, 0); if (i === list.length - 1 && !job.apart && !job.v.loop) return; setTimeout(next, Math.max(20, list[i++ % list.length].ms)); }; next(); return c;
    },
    async run(files, v, { say }) {
      const job = ToolKit.job; if (job.apart) { const out = [], step = +v.step, name = ToolKit.base(files[0].name); for (let i = 0; i < job.n && out.length < 300; i += step) { await say(`Picture ${i + 1} of ${job.n}`, i / job.n); const c = await PicGif.frame(job.apart, i); out.push({ name: `${name} ${String(out.length + 1).padStart(3, '0')}.${v.to === 'jpeg' ? 'jpg' : 'png'}`, kind: 'image', blob: await Pix.encode(v.to === 'jpeg' ? Pix.flat(c) : c, v.to, .92) }); } return { files: out, note: out.length >= 300 ? 'The first 300 were taken out.' : '' }; }
      if (files.length < 2) return { files: [], note: 'Choose two pictures or more. “Add more” is above the list.' }; if (files.length > this.MOST) throw new Error(`Choose ${this.MOST} pictures or fewer: more would not open on most phones.`); const list = await this.list(files, v), blob = await Pix.gif(list, { loop: v.loop, tell: (i, n) => say(`Picture ${i + 1} of ${n}`, i / n) }); return { files: [{ name: `${ToolKit.base(files[0].name)} moving.gif`, kind: 'image', blob }], note: blob.size > 8e6 ? 'This is a large file. A smaller size or fewer pictures make it lighter to send.' : '' };
    }
  },

  'pic-compare': {
    title: 'Compare two pictures', sub: 'Slide from one to the other, or mark what is different.', takes: 'image', two: ['First, the picture from before.', 'Now the other one.'], min: 2, sample: 1, go: 'Save it as a picture',
    fields: [{ id: 'way', type: 'pick', label: 'Show', options: [['slide', 'One over the other'], ['side', 'Side by side'], ['diff', 'What is different']] }, { id: 'at', type: 'range', label: 'Slide', min: 0, max: 100, value: 50, say: n => `${n}%`, when: v => v.way === 'slide' }, { id: 'tol', type: 'range', label: 'How small a change counts', min: 1, max: 100, value: 60, say: n => n > 75 ? 'Very small' : n > 40 ? 'Small' : 'Only large', when: v => v.way === 'diff' }, { id: 'names', type: 'switch', label: 'Write “Before” and “After” on them', when: v => v.way !== 'diff' }, { id: 'type', type: 'pick', label: 'Save as', options: Pix.TYPES.slice(1) }],
    label(g, t, x, y, u, right) { g.font = `700 ${u}px ${PicFace}`; const w = g.measureText(t).width; g.fillStyle = 'rgba(2,18,17,.72)'; const X = right ? x - w - u * 1.2 : x; Pix.round(g, X, y, w + u * 1.2, u * 1.7, u * .4); g.fill(); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(t, X + u * .6, y + u * .9); },
    async draw([a, b], v, side) {
      const k = Math.min(1, side / Math.max(a.w, a.h)), W = Math.round(a.w * k), H = Math.round(a.h * k), A = Pix.size(side > 1000 ? await Pix.img(a) : await PicSmall(a, 900), W, H), im = side > 1000 ? await Pix.img(b) : await PicSmall(b, 900); let c, g; const u = Math.max(12, Math.min(W, H) * .045);
      if (v.way === 'side') { const tall = W < H * 1.25, bw = tall ? Math.round(b.w * H / b.h) : W, bh = tall ? H : Math.round(b.h * W / b.w), gap = Math.round(Math.max(W, H) * .012); c = tall ? Pic.canvas(W + gap + bw, H) : Pic.canvas(W, H + gap + bh); g = Pix.ctx(c); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(A, 0, 0); const x = tall ? W + gap : 0, y = tall ? 0 : H + gap; g.drawImage(Pix.size(im, bw, bh), x, y); if (v.names) { this.label(g, 'Before', u * .5, u * .5, u); this.label(g, 'After', x + u * .5, y + u * .5, u); } return c; }
      const z = Math.max(W / b.w, H / b.h), B = Pic.canvas(W, H); Pix.ctx(B).drawImage(Pix.size(im, b.w * z, b.h * z), (W - b.w * z) / 2, (H - b.h * z) / 2); c = Pic.canvas(W, H); g = Pix.ctx(c);
      if (v.way === 'slide') { const x = Math.round(W * v.at / 100); g.drawImage(A, 0, 0); if (x < W) g.drawImage(B, x, 0, W - x, H, x, 0, W - x, H); g.fillStyle = '#fff'; g.fillRect(x - Math.max(1, u * .06), 0, Math.max(2, u * .12), H); g.beginPath(); g.arc(x, H / 2, u * .75, 0, 7); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 6; g.fill(); g.shadowBlur = 0; g.strokeStyle = '#0C9A7A'; g.lineWidth = u * .12; g.lineCap = 'round'; g.beginPath(); for (const s of [-1, 1]) { g.moveTo(x + s * u * .22, H / 2 - u * .22); g.lineTo(x + s * u * .44, H / 2); g.lineTo(x + s * u * .22, H / 2 + u * .22); } g.stroke(); if (v.names) { if (x > u * 5) this.label(g, 'Before', u * .5, u * .5, u); if (W - x > u * 5) this.label(g, 'After', W - u * .5, u * .5, u, true); } return c; }
      // Looked at in the same small copy every time, so what is saved is what was shown.
      const q = Math.min(1, 760 / Math.max(W, H)), { boxes, share } = this.diff(q < 1 ? Pix.size(A, W * q, H * q) : A, q < 1 ? Pix.size(B, W * q, H * q) : B, v.tol); g.drawImage(B, 0, 0); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(0, 0, W, H); for (const [x, y, w, h] of boxes) g.drawImage(B, x * W, y * H, w * W, h * H, x * W, y * H, w * W, h * H); g.strokeStyle = '#DC2626'; g.lineWidth = Math.max(2, u * .12); for (const [x, y, w, h] of boxes) { Pix.round(g, x * W, y * H, w * W, h * H, u * .2); g.stroke(); } c.boxes = boxes.length; c.share = share; return c;
    },
    /** Places that differ, in shares. A photo of the same thing is never dot for dot the same, so it is looked at a little softened. */
    diff(A, B, tol) {
      const w = 240, h = Math.max(1, Math.round(240 * A.height / A.width)), get = c => { const s = Pix.size(c, w, h); return s.getContext('2d').getImageData(0, 0, w, h).data; }, a = get(A), b = get(B), at = (dx, dy, step) => { let s = 0, n = 0; for (let y = 6; y < h - 6; y += step) for (let x = 6; x < w - 6; x += step) { const p = (y * w + x) * 4, q = ((y + dy) * w + x + dx) * 4; s += Math.min(90, Math.abs(a[p] - b[q]) + Math.abs(a[p + 1] - b[q + 1]) + Math.abs(a[p + 2] - b[q + 2])); n++; } return s / (n || 1); };
      let dx = 0, dy = 0, best = at(0, 0, 2) * .97; if (best > 1 && h > 20) for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) { const s = at(x, y, 2); if (s < best) { best = s; dx = x; dy = y; } } let ma = 0, mb = 0; for (let i = 0; i < a.length; i += 16) { ma += a[i] + a[i + 1] + a[i + 2]; mb += b[i] + b[i + 1] + b[i + 2]; } const lift = Math.max(-60, Math.min(60, (mb - ma) / (a.length / 16))), same = Math.abs(lift) > 24 ? 0 : lift, lim = 24 + (100 - tol) * 2.2, M = 6, cw = Math.ceil(w / M), ch = Math.ceil(h / M), on = new Uint8Array(cw * ch); let bad = 0, all = 0;
      for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) { let n = 0; for (let y = cy * M; y < Math.min(h, cy * M + M); y++) for (let x = cx * M; x < Math.min(w, cx * M + M); x++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const p = (y * w + x) * 4, q = (Y * w + X) * 4; all++; if (Math.abs(b[q] - a[p] - same / 3) + Math.abs(b[q + 1] - a[p + 1] - same / 3) + Math.abs(b[q + 2] - a[p + 2] - same / 3) > lim) n++; } bad += n; if (n > 9 - tol / 12) on[cy * cw + cx] = 1; }
      const seen = new Uint8Array(on.length), boxes = []; for (let i = 0; i < on.length; i++) { if (!on[i] || seen[i]) continue; const st = [i]; seen[i] = 1; let x0 = cw, y0 = ch, x1 = 0, y1 = 0; while (st.length) { const j = st.pop(), x = j % cw, y = j / cw | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const X = x + u, Y = y + v, q = Y * cw + X; if (X >= 0 && Y >= 0 && X < cw && Y < ch && on[q] && !seen[q]) { seen[q] = 1; st.push(q); } } } const lim1 = n => Math.max(0, Math.min(1, n)), l = lim1((x0 * M - 2) / w), t = lim1((y0 * M - 2) / h); boxes.push([l, t, lim1(((x1 + 1) * M + 2) / w) - l, lim1(((y1 + 1) * M + 2) / h) - t]); } return { boxes, share: all ? bad / all : 0 };
    },
    views: () => 1, named: job => job.v.way === 'diff' ? job.info || 'Looking' : '',
    async show(job) { const c = await this.draw(job.files, job.v, 760); job.info = job.v.way === 'diff' ? c.boxes ? `${Pix.s(c.boxes, 'place')} different, ${c.share < .01 ? 'under 1' : Math.round(c.share * 100)}% of the picture` : 'No difference was found' : ''; return c; },
    over(job, box, c) { if (job.v.way !== 'slide') return; const go = x => { job.v.at = Math.round(Math.max(0, Math.min(1, x)) * 100); const r = $('#tk-at'), o = $('#tk-at-o'); if (r) { r.value = job.v.at; o.textContent = `${job.v.at}%`; } ToolKit.look(0); }; PicDrag(c, { move: go, tap: go }); },
    async run(files, v) { const c = await this.draw(files, v, 3000); return { files: [{ name: `${ToolKit.base(files[0].name)} compared.${Pix.EXT[v.type]}`, kind: 'image', blob: await Pix.encode(c, v.type, .92) }], note: v.way === 'diff' ? c.boxes ? `${Pix.s(c.boxes, 'place')} marked. A shadow or a photo taken from another place counts as different too.` : 'No difference was found.' : '' }; }
  },

  'pic-print': {
    title: 'Print photos at real size', sub: 'Any size in centimetres, as many as fit on a sheet.', takes: 'image', many: true, sample: 1, go: 'Make the sheets',
    PAPER: { a4: ['A4', 210, 297], photo: ['4 × 6 inch photo paper', 101.6, 152.4], five: ['5 × 7 inch photo paper', 127, 177.8], a5: ['A5', 148, 210], a6: ['A6', 105, 148], letter: ['Letter', 215.9, 279.4] },
    SIZE: { '35x45': '3.5 × 4.5 cm', '51x51': '5.1 × 5.1 cm', '25x30': '2.5 × 3 cm', '50x70': '5 × 7 cm', '64x89': 'Wallet, 6.4 × 8.9 cm', '89x127': '9 × 13 cm', '102x152': '10 × 15 cm', '127x178': '13 × 18 cm', own: 'My own' },
    fields() { return [{ id: 'size', type: 'pick', label: 'Size of a photo', options: Object.entries(this.SIZE) }, { id: 'w', type: 'number', label: 'Width, in cm', min: .5, max: 40, step: .1, value: 6, when: v => v.size === 'own' }, { id: 'h', type: 'number', label: 'Height, in cm', min: .5, max: 40, step: .1, value: 8, when: v => v.size === 'own' }, { id: 'paper', type: 'pick', label: 'Paper', options: Object.entries(this.PAPER).map(([k, [l]]) => [k, l]) }, { id: 'n', type: 'pick', label: 'Copies of each', options: [['fill', 'Fill the sheet'], [1, '1'], [2, '2'], [4, '4'], [6, '6'], [8, '8'], [12, '12']] }, { id: 'fit', type: 'pick', label: 'When the shape is different', options: [['fill', 'Cut the edges'], ['fit', 'Show all of it']] }, { id: 'gap', type: 'range', label: 'Space between', min: 0, max: 15, value: 3, say: n => n ? `${n} mm` : 'None' }, { id: 'edge', type: 'range', label: 'Empty edge of the paper', min: 0, max: 20, value: 5, say: n => n ? `${n} mm` : 'None' }, { id: 'line', type: 'switch', label: 'Thin lines to cut along', value: true }, ...(ToolKit.job.files.length > 1 ? [{ type: 'order', label: 'Order' }] : [])]; },
    mm(v) { return v.size === 'own' ? [Math.max(5, v.w * 10), Math.max(5, v.h * 10)] : v.size.split('x').map(Number); },
    /** Whichever way round of the paper and the photo holds more. */
    lay(v) {
      const [w0, h0] = this.mm(v), [, p, q] = this.PAPER[v.paper], g = v.gap, e = v.edge; let best = null; for (const [W, H] of [[p, q], [q, p]]) { const w = w0, h = h0, nx = Math.max(0, Math.floor((W - 2 * e + g + .05) / (w + g))), ny = Math.max(0, Math.floor((H - 2 * e + g + .05) / (h + g))); if (nx * ny > (best?.at.length || 0)) { const x0 = (W - nx * w - (nx - 1) * g) / 2, y0 = (H - ny * h - (ny - 1) * g) / 2; best = { W, H, w, h, at: Array.from({ length: nx * ny }, (_, i) => [x0 + i % nx * (w + g), y0 + Math.floor(i / nx) * (h + g)]) }; } } return best;
    },
    views: () => 1, named: job => job.info || '',
    async build(files, v, sample, say = () => {}) {
      const L = this.lay(v); if (!L) return null; const doc = await PdfDraw.L.PDFDocument.create(), lib = PdfDraw.L, k = 72 / 25.4, per = L.at.length, list = v.n === 'fill' ? (files.length === 1 ? Array(per).fill(files[0]) : files.flatMap(f => Array(Math.max(1, Math.floor(per / files.length))).fill(f))) : files.flatMap(f => Array(+v.n).fill(f)), pages = Math.ceil(list.length / per), use = sample ? list.slice(0, per) : list, made = new Map();
      for (const [i, f] of use.entries()) {
        if (!made.has(f)) { await say(f.name, i / use.length); const im = sample ? await PicSmall(f, 420) : await Pix.img(f), W = Math.round(L.w / 25.4 * (sample ? 90 : 300)), H = Math.round(L.h / 25.4 * (sample ? 90 : 300)), c = Pic.canvas(W, H), g = Pix.ctx(c), z = Math[v.fit === 'fit' ? 'min' : 'max'](W / im.width, H / im.height); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(Pix.size(im, im.width * z, im.height * z, !sample), Math.round((W - im.width * z) / 2), Math.round((H - im.height * z) / 2)); made.set(f, await doc.embedJpg(await (await canvasBlob(c, 'image/jpeg', .94)).arrayBuffer())); if (!sample) Pix.free(f, files.length); }
        const [x, y] = L.at[i % per], page = i % per ? doc.getPage(doc.getPageCount() - 1) : doc.addPage([L.W * k, L.H * k]), at = { x: x * k, y: (L.H - y - L.h) * k, width: L.w * k, height: L.h * k }; page.drawImage(made.get(f), at); if (v.line) page.drawRectangle({ ...at, borderWidth: .3, borderColor: lib.rgb(.65, .65, .65) });
      }
      return { bytes: await doc.save(), pages, n: list.length, per };
    },
    async show(job) { const r = await this.build(job.files, job.v, true); if (!r) { job.info = ''; return 'A photo of that size does not fit on this paper.'; } job.info = `${Pix.s(r.n, 'photo')} on ${Pix.s(r.pages, 'sheet')}`; return ToolKit.picture(new Blob([r.bytes], { type: 'application/pdf' })); },
    async run(files, v, { say }) { const r = await this.build(files, v, false, say); if (!r) return { files: [], note: 'A photo of that size does not fit on this paper. Choose larger paper or a smaller edge.' }; return { files: [PdfDraw.pdf(r.bytes, `${ToolKit.base(files[0].name)} to print.pdf`)], note: 'Print it at 100% or “actual size”, or the photos come out smaller.' }; }
  }
});

/* =========================================================
   Several jobs at once, for pictures
   ========================================================= */
const PicSteps = {
  ...PdfSteps, KEY: 'picSteps', LOCK: '', END: /^(img-compress|img-convert|pic-private)$/, NUMS: '',
  CAN: ['pic-crop', 'img-bg', 'pic-light', 'pic-hide', 'img-resize', 'pic-pad', 'pic-frame', 'pic-words', 'img-convert', 'img-compress', 'pic-private'],
  SKIP: /^(img-compress|img-convert|pic-private|pic-hide|pic-words)$/,
  READY: [
    { name: 'Ready to send', steps: [{ id: 'img-resize', v: { by: 'side', side: 1600, noup: true } }, { id: 'img-compress', v: { how: 'good', type: 'jpeg' } }] },
    { name: 'For a post', steps: [{ id: 'pic-light', v: { ready: 'auto', crisp: 15 } }, { id: 'pic-pad', v: { shape: '4:5', fill: 'blur' } }, { id: 'img-resize', v: { by: 'side', side: 1350 } }] },
    { name: 'For a shop', steps: [{ id: 'img-bg', v: { back: 'ink', ink: '#FFFFFF', close: true } }, { id: 'pic-pad', v: { shape: '1:1', fill: 'ink', ink: '#FFFFFF', edge: 8 } }, { id: 'img-resize', v: { by: 'side', side: 1200 } }] },
    { name: 'Photos of paper', steps: [{ id: 'pic-crop', v: { how: 'page' } }, { id: 'pic-light', v: { ready: 'page', crisp: 25 } }, { id: 'img-compress', v: { how: 'good', type: 'jpeg' } }] },
    { name: 'Everything to JPG', steps: [{ id: 'img-convert', v: { to: 'jpeg' } }] }
  ],
  last: x => ({ name: `${ToolKit.base(x.was.name)} done.${(/\.([a-z0-9]+)$/i.exec(x.made.name) || [, 'jpg'])[1]}`, kind: 'image', blob: x.made.blob }),
  /** The jobs keep the name the picture came with, so words that use it stay right. */
  async next(made, was) { const img = await ToolKit.decode(made.blob), f = { name: was?.name || made.name, blob: made.blob, img, w: img.width, h: img.height, kind: 'image', id: null }; Pix.free(f, ToolKit.job?.files.length || 1); return f; },
  fine(on) { Pix.fine = on; },
  async run(files, ctx) { try { return await PdfSteps.run.call(this, files, ctx); } finally { Pix.fine = false; } }
};
ToolKit.add({
  'pic-many': {
    title: 'Several jobs at once', sub: 'Make a list of jobs, and do them all to one picture or to many.', takes: 'image', many: true, sample: 0, one: true, steps: PicSteps,
    own: job => PicSteps.draw(job), act: (job, o, b) => PicSteps.act(job, o, b), run: (files, v, ctx) => PicSteps.run(files, ctx)
  }
});
