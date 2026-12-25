/* Fylunor — a chart from the cells, kept as a picture.
 *
 * Drawn here on a canvas, so it needs no library and works offline. The picture
 * is saved with the other files, ready to go into a document or a slide.
 */

const SheetChart = {
  INKS: ['#0B7A6B', '#E08A1E', '#3B6FD4', '#C2476B', '#7A5BC0', '#5E8C31'],

  open(ed) {
    this.ed = ed; this.kind ||= 'bar';
    this.data = this.read(ed);
    if (!this.data) return toast('Choose cells with numbers in them first');
    Sheet.open(`<div id="sc-all"><h2 id="sheet-title">Chart</h2><p class="sheet-sub">From ${esc(this.data.from)}. Choose other cells first to chart those.</p>
      <div class="dp-seg" style="margin-top:var(--s4)">${[['bar', 'Bars'], ['line', 'Line'], ['pie', 'Pie']].map(([v, l]) => `<button type="button" data-sc="${v}">${l}</button>`).join('')}</div>
      <input class="ds-input" id="sc-name" aria-label="Chart title" placeholder="Title" value="${esc(this.data.title)}" style="margin-top:var(--s3)">
      <canvas id="sc-pic" class="sc-pic" width="1600" height="1100" role="img" aria-label="Chart preview"></canvas>
      <p class="tiny" id="sc-note" hidden></p>
      <button class="btn btn-primary" data-sc="save" style="width:100%;margin-top:var(--s4)">Save as a picture</button></div>`);
    $('#sc-all').onclick = e => { const v = e.target.closest('[data-sc]')?.dataset.sc; if (v === 'save') this.save(); else if (v) { this.kind = v; this.paint(); } };
    $('#sc-name').addEventListener('input', () => this.paint());
    this.paint();
  },

  /** The chosen cells, or the table round the one that is chosen. */
  read(ed) {
    const t = ed.block(), S = ed.sheet, val = (c, r) => S.cells[refOf(c, r)] === undefined ? null : SheetCalc.value(refOf(c, r));
    const last = t.r1 - t.total, rows = [];
    for (let r = t.r0 + (t.head ? 1 : 0); r <= last; r++) if (ed.line(r) >= 0) rows.push(r);
    const nums = [], words = [];
    for (let c = t.c0; c <= t.c1; c++) { const v = rows.map(r => val(c, r)).filter(x => x !== null && x !== ''); if (!v.length) continue; (v.every(x => typeof x === 'number') ? nums : words).push(c); }
    if (!nums.length) return null;
    const label = words[0], use = rows.filter(r => nums.some(c => val(c, r) !== null));
    if (!use.length) return null;
    const name = c => t.head ? SheetCalc.show(refOf(c, t.r0)) || colName(c) : `Column ${colName(c)}`;
    return {
      from: `${refOf(t.c0, t.r0)} to ${refOf(t.c1, last)}`, title: nums.length === 1 && t.head ? name(nums[0]) : '',
      labels: use.slice(0, 60).map(r => label === undefined ? String(r + 1) : String(SheetCalc.show(refOf(label, r)) || `Row ${r + 1}`)), more: Math.max(0, use.length - 60),
      sets: nums.slice(0, 6).map(c => ({ name: name(c), list: use.slice(0, 60).map(r => Number(val(c, r)) || 0) })), over: Math.max(0, nums.length - 6)
    };
  },

  paint() {
    const c = $('#sc-pic'), g = c.getContext('2d'), d = this.data, W = 800, H = 550, font = (s, w = 500) => { g.font = `${w} ${s}px Manrope, sans-serif`; };
    $$('#sc-all .dp-seg button').forEach(b => { b.classList.toggle('on', b.dataset.sc === this.kind); b.setAttribute('aria-pressed', b.dataset.sc === this.kind); });
    // Drawn at twice this size, so it is still sharp in print.
    g.setTransform(2, 0, 0, 2, 0, 0); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    const title = $('#sc-name').value.trim(), cut = (t, w) => { if (g.measureText(t).width <= w) return t; while (t.length > 1 && g.measureText(t + '…').width > w) t = t.slice(0, -1); return t + '…'; };
    g.textBaseline = 'middle'; g.textAlign = 'left';
    let top = 30;
    if (title) { font(30, 700); g.fillStyle = '#12302C'; g.fillText(cut(title, W - 70), 34, 42); top = 78; }
    const said = [d.more && `the first 60 of ${d.more + 60} rows`, d.over && 'the first 6 columns'];
    if (this.kind === 'pie') this.pie(g, W, H, top, font, cut, said); else this.axes(g, W, H, top, font, cut);
    const note = $('#sc-note'), t = said.filter(Boolean).join(' and '); note.hidden = !t; note.textContent = t ? `Showing ${t}.` : '';
  },
  key(g, W, top, font, cut) {
    if (this.data.sets.length < 2) return top;
    let x = 34; font(20, 600);
    this.data.sets.forEach((s, i) => { const t = cut(s.name, 260), w = g.measureText(t).width + 64; if (x + w > W - 40) { x = 34; top += 32; } g.fillStyle = this.INKS[i]; g.beginPath(); g.roundRect(x, top - 10, 22, 20, 5); g.fill(); g.fillStyle = '#35534E'; g.fillText(t, x + 32, top + 1); x += w; });
    return top + 34;
  },
  short(v) { const a = Math.abs(v), s = v < 0 ? '-' : '', f = (n, u) => s + +n.toFixed(n < 10 ? 1 : 0) + u; return a >= 1e7 ? f(a / 1e7, ' cr') : a >= 1e5 ? f(a / 1e5, ' lakh') : a >= 1e4 ? f(a / 1e3, 'k') : String(+v.toFixed(2)); },
  axes(g, W, H, top, font, cut) {
    const d = this.data, all = d.sets.flatMap(s => s.list), hi0 = Math.max(0, ...all), lo0 = Math.min(0, ...all), raw = (hi0 - lo0 || 1) / 5, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].find(k => k * p >= raw) * p;
    const hi = Math.ceil(hi0 / step - 1e-9) * step || step, lo = Math.floor(lo0 / step + 1e-9) * step; top = this.key(g, W, top, font, cut) + 10;
    font(20); let left = 24; const ticks = []; for (let v = lo; v <= hi + step / 2; v += step) ticks.push(+v.toPrecision(12));
    left += Math.max(...ticks.map(v => g.measureText(this.short(v)).width)) + 18;
    const n = d.labels.length, right = W - 24, slot = (right - left) / n, lean = slot < 90 && n > 4, bottom = H - (lean ? 112 : 56), y = v => bottom - (v - lo) / (hi - lo) * (bottom - top);
    g.lineWidth = 1.5;
    for (const v of ticks) { g.strokeStyle = v === 0 ? '#8FA5A1' : '#E1EAE8'; g.beginPath(); g.moveTo(left, y(v)); g.lineTo(right, y(v)); g.stroke(); g.fillStyle = '#5B6B69'; g.textAlign = 'right'; g.fillText(this.short(v), left - 14, y(v)); }
    const every = Math.ceil(n / (lean ? 30 : 12));
    d.labels.forEach((t, i) => { if (i % every) return; const x = left + slot * (i + .5); g.fillStyle = '#35534E'; g.save(); if (lean) { g.translate(x + 6, bottom + 18); g.rotate(-Math.PI / 4.5); g.textAlign = 'right'; g.fillText(cut(t, 150), 0, 0); } else { g.textAlign = 'center'; g.fillText(cut(t, slot - 10), x, bottom + 30); } g.restore(); });
    const k = d.sets.length;
    if (this.kind === 'bar') {
      const w = Math.min(84, slot * .76 / k);
      d.sets.forEach((s, j) => s.list.forEach((v, i) => { const x = left + slot * (i + .5) + (j - k / 2) * w, a = y(Math.max(v, 0)), b = y(Math.min(v, 0)); g.fillStyle = this.INKS[j]; const r = Math.min(8, w / 3, Math.max(0, b - a)); g.beginPath(); g.roundRect(x + 1.5, a, Math.max(1, w - 3), Math.max(1, b - a), v >= 0 ? [r, r, 0, 0] : [0, 0, r, r]); g.fill(); if (k === 1 && n <= 9) { g.fillStyle = '#12302C'; g.textAlign = 'center'; font(20, 650); g.fillText(this.short(v), x + w / 2, v >= 0 ? a - 14 : b + 14); font(20); } }));
    } else d.sets.forEach((s, j) => {
      g.strokeStyle = g.fillStyle = this.INKS[j]; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath();
      s.list.forEach((v, i) => g[i ? 'lineTo' : 'moveTo'](left + slot * (i + .5), y(v))); g.stroke();
      if (n <= 30) s.list.forEach((v, i) => { g.beginPath(); g.arc(left + slot * (i + .5), y(v), 7, 0, 7); g.fill(); });
    });
  },
  pie(g, W, H, top, font, cut, said) {
    const d = this.data, s = d.sets[0]; if (d.sets.length > 1) said.push(`only ${s.name}`);
    let list = d.labels.map((l, i) => [l, s.list[i]]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
    if (s.list.some(v => v < 0)) said.push('only the amounts above zero');
    if (list.length > 6) list = [...list.slice(0, 5), ['Others', list.slice(5).reduce((a, x) => a + x[1], 0)]];
    const all = list.reduce((a, x) => a + x[1], 0), R = Math.min(205, (H - top - 40) / 2), cx = 34 + R, cy = top + (H - top - 24) / 2; let a = -Math.PI / 2;
    list.forEach(([l, v], i) => { const z = a + v / all * Math.PI * 2; g.fillStyle = this.INKS[i]; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R, a, z); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 4; g.stroke(); a = z; const y = cy - (list.length - 1) * 30 + i * 60, x = cx + R + 40; g.fillStyle = this.INKS[i]; g.beginPath(); g.roundRect(x, y - 12, 24, 24, 6); g.fill(); g.textAlign = 'left'; font(23, 650); g.fillStyle = '#12302C'; g.fillText(cut(l, W - x - 60), x + 38, y - 12); font(20); g.fillStyle = '#5B6B69'; g.fillText(`${(v / all * 100).toFixed(1)}% · ${this.short(v)}`, x + 38, y + 15); });
  },
  async save() {
    const name = `${$('#sc-name').value.trim() || $('#editor-title').value.trim() || 'Sheet'} (chart)`, blob = await canvasBlob($('#sc-pic'), 'image/png');
    await Storage.save({ name, kind: 'image', bucket: 'recent', props: {} }, blob); await Workspace.reload(); Sheet.close(); toast(`Saved to your files as “${name}”`);
  }
};
