/* Fylunor — work on pictures that more than one tool needs.
 *
 * Everything happens on this device. Taking a background away is done by colour,
 * not by recognising people: it works on a plain wall or a sheet of paper, and
 * the wording in the app says so.
 */

const Pic = {
  canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; },

  /** One from the files here, or one from the phone. */
  choose(title = 'Which picture?') {
    const list = State.files.filter(f => f.kind === 'image' && !f.vault && !f.deletedAt).slice(0, 40);
    return new Promise(resolve => {
      Sheet.open(`<div id="pc-all"><h2 id="sheet-title">${esc(title)}</h2>
        <button type="button" class="btn btn-primary" data-pc="new" style="width:100%;margin-top:var(--s4)">Choose from this device</button>
        ${list.length ? `<p class="dp-label" style="margin-top:var(--s5)">Kept here</p>${list.map(f => `<button type="button" class="rec" data-pc="${f.id}"><span class="glyph">${icon('i-image')}</span>
          <span class="rec-body"><span class="t">${esc(f.name)}</span><span class="d">${esc(f.edited)} · ${humanSize(f.size)}</span></span><span class="go">${icon('i-chev')}</span></button>`).join('')}` : ''}</div>`);
      $('#pc-all').onclick = async e => {
        const v = e.target.closest('[data-pc]')?.dataset.pc;
        if (!v) return;
        if (v === 'new') {
          const f = await pickFile('image/*');
          if (!f) return;
          Sheet.close(); return resolve({ blob: f, name: f.name.replace(/\.[^.]+$/, '') });
        }
        Sheet.close();
        const rec = await Storage.get(v), blob = await Storage.blob(v);
        resolve(blob ? { rec, blob, name: rec.name.replace(/\.[a-z0-9]{2,5}$/i, '') } : null);
      };
    });
  },

  async encode(c, type, q) { const b = await canvasBlob(c, type, q); if (!b) throw new Error('This picture is too large to save here'); return b; },

  /**
   * The best-looking file between two sizes, in KB. A KB is counted as 1,000 for
   * the most and 1,024 for the least, so it passes whichever way a site counts.
   * @returns { blob, ok } — `ok` is false when it cannot be made small enough
   */
  async fit(canvas, { min = 0, max = 0, type = 'image/jpeg', dpi = 0, quality = .92 } = {}) {
    const top = max * 1000, least = min * 1024;
    let blob = await this.encode(canvas, type, max ? .98 : quality), ok = true;
    if (max && blob.size > top) {
      let lo = .02, hi = .98, best = null;
      for (let i = 0; i < 8; i++) { const q = (lo + hi) / 2, b = await this.encode(canvas, type, q); if (b.size <= top) { best = b; lo = q; } else hi = q; }
      if (best) blob = best; else { blob = await this.encode(canvas, type, .02); ok = blob.size <= top; }
    }
    if (type !== 'image/jpeg') return { blob, ok };
    let bytes = new Uint8Array(await blob.arrayBuffer());
    if (dpi && bytes[2] === 0xFF && bytes[3] === 0xE0 && bytes[6] === 0x4A) { bytes[13] = 1; bytes[14] = bytes[16] = dpi >> 8; bytes[15] = bytes[17] = dpi & 255; }
    if (least && bytes.length < least && (!max || least <= top)) {
      /* Already at its best and still under the least allowed: the rest is a
         comment inside the file, which every program skips. */
      const head = bytes[3] === 0xE0 ? 4 + (bytes[4] << 8) + bytes[5] : 2, parts = [bytes.slice(0, head)]; let need = least - bytes.length;
      while (need > 0) { const n = Math.max(4, Math.min(65000, need)), seg = new Uint8Array(n); seg.set([0xFF, 0xFE, (n - 2) >> 8, (n - 2) & 255]); parts.push(seg); need -= n; }
      parts.push(bytes.slice(head)); bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
    }
    return { blob: new Blob([bytes], { type }), ok };
  },

  /**
   * Where a plain background is, as a canvas that is solid over the subject.
   * It spreads from the edges and stops at any sudden change. A wall is rarely
   * lit evenly, so what counts as the wall's colour is worked out for each
   * place from how it changes along the edges: a white shirt against a wall
   * that is nearly white is told apart by that.
   *
   * @param taps  extra places to spread from, in shares of the picture
   * @param side  how closely it looks, in dots along the longer side
   * @param power 1–100, how different a colour may be and still go
   */
  mask(src, { taps = [], power = 35, side = 1400 } = {}) {
    const k = Math.min(1, side / Math.max(src.width, src.height)), c = this.canvas(src.width * k, src.height * k), w = c.width, h = c.height;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.filter = 'blur(.8px)'; g.drawImage(src, 0, 0, w, h); g.filter = 'none';
    const img = g.getImageData(0, 0, w, h), d = img.data, n = w * h, Y = new Float32Array(n), U = new Float32Array(n), V = new Float32Array(n);
    // Light and shade count for less than colour, so a shadow on the wall still goes.
    for (let i = 0, p = 0; i < n; i++, p += 4) { const y = .299 * d[p] + .587 * d[p + 1] + .114 * d[p + 2]; Y[i] = y * .55; U[i] = (d[p + 2] - y) * .9; V[i] = (d[p] - y) * .9; }
    const far = 3 + power * .45, step = 1.4 + power * .06, gone = new Uint8Array(n), queue = new Int32Array(n);
    // Darker than the wall may be its shadow. Lighter than the wall is something else.
    const spread = (starts, wall) => {
      let head = 0, tail = 0;
      const [[ya, yx, yy], [ua, ux, uy], [va, vx, vy]] = wall, far2 = far * far, step2 = step * step, last = w - 1, under = n - w;
      const near = i => {
        const row = (i / w) | 0, x = (i - row * w) / w, y = row / h;
        let dy = Y[i] - ya - yx * x - yy * y; if (dy > 0) dy *= 2.4;
        const du = U[i] - ua - ux * x - uy * y, dv = V[i] - va - vx * x - vy * y;
        return dy * dy + du * du + dv * dv < far2;
      };
      const reach = (i, j) => {
        if (gone[j]) return;
        const dy = Y[i] - Y[j], du = U[i] - U[j], dv = V[i] - V[j];
        if (dy * dy + du * du + dv * dv > step2 || !near(j)) return;
        gone[j] = 1; queue[tail++] = j;
      };
      for (const i of starts) if (!gone[i] && near(i)) { gone[i] = 1; queue[tail++] = i; }
      while (head < tail) {
        const i = queue[head++], x = i % w;
        if (x) reach(i, i - 1);
        if (x < last) reach(i, i + 1);
        if (i >= w) reach(i, i - w);
        if (i < under) reach(i, i + w);
      }
    };
    const edge = [];
    for (let x = 0; x < w; x++) edge.push(x);
    for (let y = 0; y < h * .7; y++) edge.push(y * w, y * w + w - 1);
    const mid = l => { l = [...l].sort((p, q) => p - q); return l[l.length >> 1] || 0; };
    /* A flat slope through the edge's colours, leaving out what does not belong
       (a shoulder or a door frame that touches the edge) and trying again. */
    const slope = a => {
      let use = edge, m0 = mid(edge.map(i => a[i])), f = [m0, 0, 0];
      for (let pass = 0; pass < 4; pass++) {
        const off = i => Math.abs(a[i] - f[0] - f[1] * (i % w) / w - f[2] * Math.floor(i / w) / h), lim = Math.max(3, mid(edge.map(off)) * 2.5);
        use = edge.filter(i => off(i) < lim);
        const s = [0, 0, 0, 0, 0, 0, 0, 0, 0];
        for (const i of use) { const x = i % w / w, y = Math.floor(i / w) / h, v = a[i]; s[0]++; s[1] += x; s[2] += y; s[3] += x * x; s[4] += x * y; s[5] += y * y; s[6] += v; s[7] += v * x; s[8] += v * y; }
        const D = s[0] * (s[3] * s[5] - s[4] ** 2) - s[1] * (s[1] * s[5] - s[4] * s[2]) + s[2] * (s[1] * s[4] - s[3] * s[2]);
        if (Math.abs(D) < 1e-3 || use.length < 40) return [m0, 0, 0];
        f = [(s[6] * (s[3] * s[5] - s[4] ** 2) - s[1] * (s[7] * s[5] - s[4] * s[8]) + s[2] * (s[7] * s[4] - s[3] * s[8])) / D,
          (s[0] * (s[7] * s[5] - s[4] * s[8]) - s[6] * (s[1] * s[5] - s[4] * s[2]) + s[2] * (s[1] * s[8] - s[7] * s[2])) / D,
          (s[0] * (s[3] * s[8] - s[7] * s[4]) - s[1] * (s[1] * s[8] - s[7] * s[2]) + s[6] * (s[1] * s[4] - s[3] * s[2])) / D];
      }
      return f;
    };
    const wall = [slope(Y), slope(U), slope(V)];
    // Never from the bottom, where the shoulders are.
    for (let y = Math.ceil(h * .7); y < h; y++) edge.push(y * w, y * w + w - 1);
    spread(edge, wall);
    for (const t of taps) { const i = Math.min(h - 1, Math.max(0, Math.round(t.y * h))) * w + Math.min(w - 1, Math.max(0, Math.round(t.x * w))); spread([i], [Y, U, V].map((a, k) => [a[i] - wall[k][1] * t.x - wall[k][2] * t.y, wall[k][1], wall[k][2]])); }
    // Specks left alone inside the background go with it.
    const seen = new Uint8Array(gone);
    for (let s = 0; s < n; s++) {
      if (seen[s]) continue;
      let head = 0, tail = 0; queue[tail++] = s; seen[s] = 1;
      while (head < tail) {
        const i = queue[head++], x = i % w;
        if (x && !seen[i - 1]) { seen[i - 1] = 1; queue[tail++] = i - 1; }
        if (x < w - 1 && !seen[i + 1]) { seen[i + 1] = 1; queue[tail++] = i + 1; }
        if (i >= w && !seen[i - w]) { seen[i - w] = 1; queue[tail++] = i - w; }
        if (i < n - w && !seen[i + w]) { seen[i + w] = 1; queue[tail++] = i + w; }
      }
      if (tail < n * .0008) for (let i = 0; i < tail; i++) gone[queue[i]] = 1;
    }
    let left = 0;
    for (let i = 0, p = 3; i < n; i++, p += 4) { d[p] = gone[i] ? 0 : 255; left += !gone[i]; }
    /* Little left is right for a signature: what went was plain paper. It is wrong
       when a part of what went did not look like the background it was taken for. */
    let odd = 0; if (left < n * .04) for (let i = 0; i < n; i++) if (gone[i]) { const x = i % w / w, y = ((i / w) | 0) / h, o = (a, f) => a[i] - f[0] - f[1] * x - f[2] * y; odd += o(Y, wall[0]) ** 2 + o(U, wall[1]) ** 2 + o(V, wall[2]) ** 2 > 30; }
    g.clearRect(0, 0, w, h); g.putImageData(img, 0, 0);
    // A soft edge that sits just inside the old one, so no wall shows round it.
    const soft = this.canvas(w, h), q = soft.getContext('2d', { willReadFrequently: true });
    q.filter = 'blur(1.4px)'; q.drawImage(c, 0, 0); q.filter = 'none';
    const m = q.getImageData(0, 0, w, h);
    for (let p = 3; p < m.data.length; p += 4) m.data[p] = Math.max(0, Math.min(255, (m.data[p] - 118) * 2.1));
    q.putImageData(m, 0, 0);
    soft.left = left / n; soft.odd = odd / n;
    return soft;
  },
  cut(src, mask) { const c = this.canvas(src.width, src.height), g = c.getContext('2d'); g.drawImage(src, 0, 0); g.globalCompositeOperation = 'destination-in'; g.imageSmoothingQuality = 'high'; g.drawImage(mask, 0, 0, c.width, c.height); return c; },

  /** Ink on paper: the paper to clean white, however it was lit, the ink darker. */
  ink(c) {
    const w = c.width, h = c.height, g = c.getContext('2d', { willReadFrequently: true }), img = g.getImageData(0, 0, w, h), d = img.data;
    // The paper's own brightness round each spot: the lightest of a small patch, blurred.
    const s = Math.max(4, Math.round(Math.max(w, h) / 40)), pw = Math.ceil(w / s), ph = Math.ceil(h / s), a = this.canvas(pw, ph), ag = a.getContext('2d'), ai = ag.createImageData(pw, ph);
    for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
      const l = []; for (let j = y * s; j < Math.min(h, (y + 1) * s); j += 2) for (let i = x * s; i < Math.min(w, (x + 1) * s); i += 2) { const p = (j * w + i) * 4; l.push(.299 * d[p] + .587 * d[p + 1] + .114 * d[p + 2]); }
      l.sort((m, n) => m - n); const v = l[Math.floor(l.length * .9)] || 0, p = (y * pw + x) * 4; ai.data[p] = ai.data[p + 1] = ai.data[p + 2] = v; ai.data[p + 3] = 255;
    }
    ag.putImageData(ai, 0, 0);
    const b = this.canvas(w, h), bg = b.getContext('2d', { willReadFrequently: true }); bg.imageSmoothingQuality = 'high'; bg.filter = `blur(${s}px)`; bg.drawImage(a, -s, -s, w + 2 * s, h + 2 * s);
    const paper = bg.getImageData(0, 0, w, h).data;
    for (let p = 0; p < d.length; p += 4) {
      const y = .299 * d[p] + .587 * d[p + 1] + .114 * d[p + 2], k = y / Math.max(40, paper[p]), t = Math.max(0, Math.min(1, (k - .58) / .3)), m = t * t * (3 - 2 * t);
      for (let i = 0; i < 3; i++) d[p + i] = d[p + i] * .55 * (1 - m) + 255 * m;
    }
    g.putImageData(img, 0, 0);
    return c;
  }
};
