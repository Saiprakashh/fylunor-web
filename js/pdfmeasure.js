/* Fylunor — measuring on a drawing: lengths, ways round and areas, on a house
 * plan, a site plan or a map. The scale comes from the drawing ("1 : 100") or
 * from one line whose real length is known, which is right for scans and photos
 * too. What was measured is drawn on a copy of the PDF as marks that can be
 * moved or taken off later, and listed in a sheet.
 */
const Gauge = {
  UNITS: { m: ['Metres', 1000, 2], cm: ['Centimetres', 10, 1], mm: ['Millimetres', 1, 0], ft: ['Feet and inches', 304.8, 2], in: ['Inches', 25.4, 1] },
  /** A length in millimetres, as people write it. */
  len(mm, u) { if (u === 'ft') { let i = Math.round(mm / 25.4); const f = Math.floor(i / 12); i -= f * 12; return `${f}′ ${i}″`; } const [, k, d] = this.UNITS[u]; return `${(mm / k).toFixed(d)} ${u}`; },
  area(mm2, u) { return /ft|in/.test(u) ? `${(mm2 / 92903.04).toFixed(1)} sq ft` : `${(mm2 / 1e6).toFixed(2)} m²`; },
  /** What is typed for a known length: 3.5, 12' 6", 12-6 */
  read(s, u) { const t = String(s).trim().replace(/[′’]/g, "'").replace(/[″”]/g, '"'), m = /^(\d+(?:\.\d+)?)\s*(?:'|ft|-)\s*(\d+(?:\.\d+)?)?\s*(?:"|in)?$/i.exec(t); if (u === 'ft' && m) return (+m[1] * 12 + +(m[2] || 0)) * 25.4; const n = parseFloat(t); return n > 0 ? n * this.UNITS[u][1] : 0; },
  long: p => p.slice(1).reduce((n, q, i) => n + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0),
  size: p => Math.abs(p.reduce((n, q, i) => { const r = p[(i + 1) % p.length]; return n + q[0] * r[1] - r[0] * q[1]; }, 0)) / 2,
  /** What one measure says. `k` is how many real millimetres one point of the page stands for. */
  say(m, k, u) { if (m.t === 'area') { const p = [...m.p, m.p[0]]; return [this.area(this.size(m.p) * k * k, u), `round it ${this.len(this.long(p) * k, u)}`]; } return [this.len(this.long(m.p) * k, u)]; },
  mid(m) { if (m.t === 'area') { const n = m.p.length; return [m.p.reduce((s, q) => s + q[0], 0) / n, m.p.reduce((s, q) => s + q[1], 0) / n]; } const half = this.long(m.p) / 2; let go = 0; for (let i = 1; i < m.p.length; i++) { const [a, b] = [m.p[i - 1], m.p[i]], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (go + d >= half && d) { const f = (half - go) / d; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; } go += d; } return m.p[0]; },
  /** The scale printed on the drawing, if its words can be read. */
  printed(text) { const m = /(?:scale|sc\.?)\s*[:=-]?\s*1\s*[:/]\s*(\d{1,6})/i.exec(text) || /\b1\s*:\s*(50|75|100|125|150|200|250|300|400|500|1000|2000|5000)\b/.exec(text); return m ? +m[1] : 0; }
};

ToolKit.add({
  'pdf-measure': {
    title: 'Measure on a plan', sub: 'Lengths and areas on a house plan, site plan or map.', takes: 'pdf', sample: 0, go: 'Save the measures', slow: 'Opening the drawing',
    fields: () => [
      { id: 'by', type: 'pick', label: 'Scale', options: [['ratio', 'As printed, 1 : …'], ['line', 'From a line I know']], hint: v => v.by === 'line' ? 'Draw along a line whose real length you know, then type that length. Best for scans and photos.' : 'Right only when the PDF still has the size it was drawn for.' }, { id: 'ratio', type: 'number', label: '1 :', min: 1, max: 1000000, value: 100, when: v => v.by === 'ratio' },
      { id: 'u', type: 'pick', label: 'Units', options: [['ft', 'Feet, inches'], ['m', 'm'], ['cm', 'cm'], ['mm', 'mm'], ['in', 'Inches']], value: 'ft' }, { id: 'ink', type: 'colour', label: 'Colour', options: [['#C62828', 'Red'], ['#1D4ED8', 'Blue'], ['#0F766E', 'Green'], ['#111827', 'Black']] }, { id: 'list', type: 'switch', label: 'Give me a list as a sheet too', value: true }
    ],
    async prepare(job) { const f = job.files[0]; job.at ||= 0; job.s ||= { m: [], known: 0 }; job.mode ||= 'line'; if (!job.pdf) { job.pdf = await PdfView.open(f.bytes.slice()); const w = (await PdfJobs.words(f.bytes)).join('\n'), r = Gauge.printed(w); if (r) { job.v.ratio = r; job.found = r; } } await this.turn(job); },
    rest(job) { if (job.pdf) { PdfView.close(job.pdf); job.pdf = null; } },
    async turn(job) { const big = await PdfView.renderPage(job.pdf, job.at + 1, { dpi: 72 }), k = Math.min(4, 3000 / Math.max(big.width, big.height)); const r = await PdfView.renderPage(job.pdf, job.at + 1, { scale: k }); job.pic = r.canvas; job.w = r.width; job.h = r.height; },
    k(job) { return job.v.by === 'line' ? job.s.known || 0 : 25.4 / 72 * (+job.v.ratio || 1); },
    own(job) {
      const def = this, f = job.files[0]; for (const x of ToolKit.every(job)) if (x.id && !(x.id in job.v)) job.v[x.id] = x.value ?? (x.type === 'switch' ? false : x.options ? x.options[0][0] : ''); job.past ||= []; job.ahead ||= []; const ask = job.v.by === 'line' && !job.s.known; if (ask) job.mode = 'known'; else if (job.mode === 'known') job.mode = 'line';
      const btn = (o, l, on, off) => `<button type="button" class="chip${on ? ' on' : ''}" data-tk="own" data-o="${o}" aria-pressed="${Boolean(on)}"${off ? ' disabled' : ''}>${esc(l)}</button>`;
      ToolKit.show(`${ToolKit.head(this.title, `${f.name}${f.pages > 1 ? ` · page ${job.at + 1} of ${f.pages}` : ''}`)}${PicStage.html('The drawing')}
        <div class="tk-chips" role="group" aria-label="What to measure">${ask ? '' : btn('line', 'Length', job.mode === 'line') + btn('path', 'Many lines', job.mode === 'path') + btn('area', 'Area', job.mode === 'area')}${job.now ? btn('end', job.now.t === 'area' ? 'Close the area' : 'End here', false, job.now.p.length < (job.now.t === 'area' ? 3 : 2)) : ''}${job.v.by === 'line' && job.s.known ? btn('again', 'Set the scale again') : ''}${f.pages > 1 ? btn('back', 'Page before', false, !job.at) + btn('next', 'Next page', false, job.at >= f.pages - 1) : ''}</div>
        <p class="tk-hint" id="gg-say">${esc(ask ? 'Draw along a line whose real length you know.' : { line: 'Draw from one end to the other. Use two fingers to move and enlarge.', path: 'Tap each corner, then “End here”.', area: 'Tap each corner, then “Close the area”.' }[job.mode])}</p>
        ${job.found && job.v.by === 'ratio' && +job.v.ratio === job.found ? `<p class="tk-hint">The drawing says 1 : ${job.found}.</p>` : ''}<div class="pi-list" id="gg-list">${this.list(job)}</div><div id="tk-fields">${ToolKit.form()}</div><div class="tk-foot is-held"><button class="btn btn-primary" data-tk="make"${job.s.m.length ? '' : ' disabled'}>${esc(this.go)}</button></div>`);
      const near = (p, all) => { let best = null, d0 = p.near * .7; for (const m of job.s.m) if (m.at === job.at) for (const q of m.p) { const d = Math.hypot(q[0] - p.x, q[1] - p.y); if (d < d0) { d0 = d; best = q; } } if (best) return [...best]; if (all) { const [a, b] = [Math.abs(p.x - all[0]), Math.abs(p.y - all[1])]; if (b < a * .02) return [p.x, all[1]]; if (a < b * .02) return [all[0], p.y]; } return [p.x, p.y]; };
      PicStage.open({
        size: () => [job.w, job.h], can: () => [job.past.length || job.now, job.ahead.length], undo: () => { if (job.now) { job.now.p.pop(); if (!job.now.p.length) job.now = null; this.own(job); } else PicHand.step(job, job.past, job.ahead); }, redo: () => PicHand.step(job, job.ahead, job.past),
        paint: (g, k, u) => def.paint(g, job, u),
        down: p => { if (!/line|known/.test(job.mode)) return false; job.drag = { t: job.mode, p: [near(p), [p.x, p.y]] }; },
        move: p => { if (job.drag) { job.drag.p[1] = near(p, job.drag.p[0]); PicStage.say(job.mode === 'known' ? '' : Gauge.say({ t: 'line', p: job.drag.p }, def.k(job), job.v.u)[0]); } }, stop: () => { job.drag = null; },
        up: (p, far) => { const d = job.drag; job.drag = null; if (!d || !far || Gauge.long(d.p) < 3) return; if (d.t === 'known') return def.known(job, d.p); PicHand.keep(job); job.s.m.push({ t: 'line', at: job.at, p: d.p }); def.own(job); },
        tap: p => { if (/line|known/.test(job.mode)) return; const q = near(p, job.now?.p.at(-1)); if (!job.now) job.now = { t: job.mode, at: job.at, p: [q] }; else job.now.p.push(q); const z = PicStage.now, keep = [z.z, z.x, z.y]; def.own(job); this.look(keep); }
      });
    },
    look([z, x, y]) { const s = PicStage.now; if (!s) return; s.z = z; s.x = x; s.y = y; PicStage.hold(); PicStage.draw(); },
    async known(job, p) { const u = job.v.u, t = await Dialog.ask({ title: 'How long is this line really?', message: u === 'ft' ? 'In feet and inches, for example 12\' 6" or 12-6.' : `In ${Gauge.UNITS[u][0].toLowerCase()}.`, value: '', ok: 'Set the scale' }); if (ToolKit.job !== job) return; const mm = t ? Gauge.read(t, u) : 0; if (!mm) { if (t) toast('Type a length, for example 3.5'); return this.own(job); } PicHand.keep(job); job.s.known = mm / Gauge.long(p); job.mode = 'line'; this.own(job); toast('The scale is set'); },
    list(job) { const k = this.k(job); return job.s.m.map((m, i) => `<div class="rec is-plain"><span class="rec-body"><span class="rec-name">${esc(m.name || `${{ line: 'Length', path: 'Many lines', area: 'Area' }[m.t]} ${i + 1}`)}</span><span class="rec-meta">${esc(Gauge.say(m, k, job.v.u).join(' · '))}${job.files[0].pages > 1 ? ` · page ${m.at + 1}` : ''}</span></span><button type="button" class="icon-btn" data-tk="own" data-o="name" data-i="${i}" aria-label="Name this measure">${icon('i-pencil')}</button><button type="button" class="icon-btn" data-tk="own" data-o="drop" data-i="${i}" aria-label="Take this measure out">${icon('i-close')}</button></div>`).join(''); },
    paint(g, job, u) {
      g.imageSmoothingQuality = 'high'; g.drawImage(job.pic, 0, 0, job.w, job.h); const k = this.k(job), ink = job.v.ink, all = job.s.m.filter(m => m.at === job.at).map(m => [m, true]); if (job.now?.at === job.at) all.push([job.now, false]); if (job.drag) all.push([job.drag, false]);
      for (const [m, done] of all) { g.lineWidth = 2.4 * u; g.strokeStyle = g.fillStyle = ink; g.lineJoin = g.lineCap = 'round'; g.beginPath(); m.p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); if (m.t === 'area' && done) { g.closePath(); g.globalAlpha = .14; g.fill(); g.globalAlpha = 1; } g.stroke(); for (const [x, y] of m.p) PicHand.handle(g, x, y, u, 4.5); if (!done) continue; const [x, y] = Gauge.mid(m), t = Gauge.say(m, k, job.v.u)[0], s = 13 * u; g.font = `700 ${s}px Manrope, sans-serif`; const w = g.measureText(t).width; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x - w / 2 - 5 * u, y - s * .8, w + 10 * u, s * 1.6, 5 * u); g.fill(); g.lineWidth = 1.2 * u; g.stroke(); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y); }
    },
    changed(job, k) { if (/^(by|u|ratio|ink)$/.test(k)) { const z = PicStage.now, keep = z && [z.z, z.x, z.y]; if (k === 'ratio') { $('#gg-list').innerHTML = this.list(job); PicStage.draw(); } else { this.own(job); if (keep) this.look(keep); } } },
    async act(job, o, el) {
      if (o === 'end') { if (!job.now) return; PicHand.keep(job); job.s.m.push(job.now); job.now = null; } else if (o === 'drop') { PicHand.keep(job); job.s.m.splice(+el.dataset.i, 1); } else if (o === 'name') { const m = job.s.m[+el.dataset.i], t = await Dialog.ask({ title: 'Name', message: 'For example: Kitchen', value: m.name || '', ok: 'Keep' }); if (ToolKit.job !== job) return; if (typeof t === 'string') { PicHand.keep(job); m.name = t.trim(); } }
      else if (o === 'again') { PicHand.keep(job); job.s.known = 0; } else if (o === 'back' || o === 'next') { job.at = Math.max(0, Math.min(job.files[0].pages - 1, job.at + (o === 'next' ? 1 : -1))); job.now = null; await this.turn(job); } else { job.mode = o; job.now = null; } this.own(job);
    },
    async run([f], v) {
      const job = ToolKit.job, k = this.k(job), doc = await PdfMark.load(f.bytes), marks = Array.from({ length: doc.getPageCount() }, () => []); if (!k) throw new Error('Set the scale first.'); if (!job.s.m.length) throw new Error('Measure something first.');
      for (const m of job.s.m) { const L = marks[m.at], p = m.t === 'area' ? [...m.p, m.p[0]] : m.p, tall = Math.max(9, Math.min(40, Math.max(job.w, job.h) / 70)); for (let i = 1; i < p.length; i++) L.push({ t: 'line', x: p[i - 1][0], y: p[i - 1][1], x2: p[i][0], y2: p[i][1], c: v.ink, w: Math.max(1, tall / 8) }); const text = `${m.name ? `${m.name} ` : ''}${Gauge.say(m, k, v.u)[0]}`.replace(/′/g, "'").replace(/″/g, '"').replace('²', '²'), box = PdfMark.measure({ text, size: tall }), [x, y] = Gauge.mid(m); L.push({ t: 'cover', x: x - box.w / 2 - 2, y: y - box.h / 2 - 1, bw: box.w + 4, bh: box.h + 2, c: '#FFFFFF' }, { t: 'text', x: x - box.w / 2, y: y - box.h / 2, text, size: tall, c: v.ink }); }
      await PdfMark.write(doc, marks); const out = [PdfDraw.pdf(new Uint8Array(await PdfMark.bytes(doc)), PdfDraw.name(f, 'measured'))]; if (v.list) { const [, by, d] = Gauge.UNITS[v.u], name = `${ToolKit.base(f.name)}, measures`, sq = /ft|in/.test(v.u) ? 92903.04 : 1e6, rows = [['What', 'Page', `Length, ${v.u}`, `Area, ${/ft|in/.test(v.u) ? 'sq ft' : 'm²'}`], ...job.s.m.map((m, i) => [m.name || `${m.t === 'area' ? 'Area' : 'Length'} ${i + 1}`, m.at + 1, +(Gauge.long(m.t === 'area' ? [...m.p, m.p[0]] : m.p) * k / by).toFixed(d + 1), m.t === 'area' ? +(Gauge.size(m.p) * k * k / sq).toFixed(2) : ''])]; out.push(FileTools.sheet(name, Work.grid(rows, 'Measures'))); }
      return { files: out, note: `${PdfJobs.s(job.s.m.length, 'measure')}. ${v.by === 'ratio' ? `Read at 1 : ${v.ratio}, which is right only if the PDF still has the size it was drawn for.` : 'The scale comes from the line you know.'} For building work, use the numbers written on the drawing.` };
    }
  }
});
