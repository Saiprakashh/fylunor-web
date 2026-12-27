/* Fylunor — Hindi typed in an old font, as Hindi that works everywhere.
 *
 * Before phones and computers knew Hindi letters, fonts like Kruti Dev drew them
 * on top of English ones: "fgUnh" looks like हिन्दी only while that font is
 * there. Many offices, courts and schools still have such files. Without the
 * font they are a jumble, they cannot be searched, and no screen reader can say
 * them. This knows which key drew which letter, puts back the marks that are
 * typed before or after the letter they belong to, and can go the other way for
 * an office that still asks for Kruti Dev.
 *
 * DevLys has the same keys. Other old fonts (Chanakya, Shusha, Shree) have keys
 * of their own and are left as they are.
 */
const OldHindi = {
  FONT: /kruti\s*-?dev|dev\s*-?lys/i, NEW: 'Nirmala UI', OLD: 'Kruti Dev 010',
  /* Letters that stand by themselves, one key each. */
  WHOLE: 'd क x ग p च N छ t ज > झ V ट B ठ M ड < ढ r त n द u न i प Q फ c ब e म ; य j र y ल G ळ o व l स g ह ³ ङ ¥ ञ K ज्ञ J श्र } द्व | द्य ) द्ध = त्र £ ख Ä घ Ò भ Dr क्त ä क्त – दृ — कृ Ñ कृ é न्न à ह्न á ह्य â हृ ã ह्म í द्द Ì द्द ô क्क ê ट्ट Í ट्ट ë ट्ठ Î ट्ठ ì ड्ड Ï ड्ड ï ड्ढ Ô ड्ढ Ø क्र Ý फ्र æ द्र ç प्र Á प्र # रु : रू v अ vk आ vks ओ vkS औ v‚ ऑ b इ bZ ई Ã ई m उ Å ऊ , ए ,s ऐ ,W ऍ _ ऋ',
  /* Letters without their upright line. With "k" (the line) after them they are whole. */
  HALF: 'D क [ ख X ग ? घ P च T ज ÷ झ Ö झ . ण R त F थ / ध è ध Ë ध U न I प ¶ फ C ब H भ E म ¸ य Y ल O व \' श Ü श " ष L स º ह { क्ष « त्र Ù त्त ™ न्न',
  MARKS: 'k ा h ी q ु w ू ` ृ s े S ै ks ो kS ौ ‚ ॉ W ॅ a ं ¡ ँ % ः ~ ् + ़ · ऽ • ऽ È ीं z ्र ª ्र î ्य Ó ्य Œ ॰ ñ ॰ A । AA ॥ - . & - ] , @ / \\ ? ( ; ¼ ( ½ ) ¿ { À } ¾ = ^ ‘ * ’ ^^ “ ** ” Þ “ ß ” $ + µ – å ० ƒ १ „ २ … ३ † ४ ‡ ५ ˆ ६ ‰ ७ Š ८ ‹ ९',
  /* Marks that wait for the letter after them (I: ि) or belong on the one before (R: र्). */
  LATE: 'f \uE001 Ç \uE002 Æ \uE003 É \uE004 Z \uE005 ± \uE005ं Ê ी\uE005',
  ready() {
    if (this.map) return; const pairs = s => { const w = s.split(' '), o = []; for (let i = 0; i < w.length; i += 2) o.push([w[i], w[i + 1]]); return o; }, m = this.map = new Map([...pairs(this.WHOLE), ...pairs(this.MARKS), ...pairs(this.LATE)]);
    for (const [k, l] of pairs(this.HALF)) { m.set(k, `${l}्`); m.set(`${k}k`, l); m.set(`${k}+`, `${l}़्`); m.set(`${k}+k`, `${l}़`); }
    this.most = Math.max(...[...m.keys()].map(k => k.length));
    // The other way: the longest pieces first, and of two keys for one letter the one that is usual.
    const out = this.out = new Map(), whole = pairs(this.WHOLE), half = pairs(this.HALF), odd = /^[£ÄÒäÑÌÍÎÏÔÁÃÖèËÜ–—â]$/; for (const [k, l] of whole) if (!odd.test(k) && !/[अ-औ]/.test(l) && !/^[#:]$/.test(k)) out.set(l, k); for (const [k, l] of half) if (!odd.test(k)) { out.set(`${l}्`, k); if (!out.has(l)) out.set(l, `${k}k`); }
    out.set('भ', 'Hk'); this.longest = [...out.keys()].sort((a, b) => b.length - a.length); this.vowel = new Map(whole.filter(([k, l]) => /^[अ-औऍऑ]$/.test(l) && k !== 'Ã').map(([k, l]) => [l, k])); const sign = this.sign = new Map(); for (const [k, l] of pairs(this.MARKS)) if (!/^[•ªîÓÈñz·]$/.test(k) && !sign.has(l)) sign.set(l, k); sign.set('ऽ', '·').set('"', 'Þ').set("'", '*').set(':', '%');
  },
  /** Word's own curly marks, and fonts kept in the private rows of Unicode, back to the keys that were pressed. */
  keys(t) { return t.replace(/[\uF020-\uF0FF]/g, c => new TextDecoder('windows-1252').decode(Uint8Array.of(c.charCodeAt(0) & 255))).replace(/[‘’]/g, '"').replace(/[“”]/g, "'").replace(/ñ/g, 'Œ').replace(/ZZ/g, 'Z').replace(/=kk/g, '=k').replace(/aa/g, 'a'); },
  WEB: /(?:https?:\/\/|www\.)\S+|[\w.+-]+@[\w-]+\.[a-z]{2,}(?:\.[a-z]{2,})?\b/gi,
  uni(text) {
    this.ready(); const keep = []; text = this.keys(text.replace(this.WEB, m => { keep.push(m); return `\uE010${String.fromCharCode(0xE100 + keep.length - 1)}`; })); let s = '';
    for (let i = 0; i < text.length;) { let n = Math.min(this.most, text.length - i); for (; n; n--) { const got = this.map.get(text.slice(i, i + n)); if (got !== undefined) { s += got; break; } } if (!n) { s += text[i]; n = 1; } i += n; }
    const C = '(?:[क-ह]़?्)*[क-ह]़?', V = '[ािीुूृेैोौॉॅ]*';
    s = s.replace(/([ािीुूृेैोौॉॅंँ]+)(्[रय])/g, '$2$1').replace(/([ािीुूृेैोौॉॅ])़/g, '़$1').replace(/््+/g, '्');
    s = s.replace(new RegExp(`([\uE001-\uE004])\\s?(${C})`, 'g'), (_, k, c) => (k > '\uE002' ? '\uE006' : '') + c + (k === '\uE001' || k === '\uE003' ? 'ि' : 'िं')).replace(new RegExp(`\uE006(${C})`, 'g'), 'र्$1');
    s = s.replace(new RegExp(`(${C}${V}[ंँ]?)\uE005`, 'g'), 'र्$1').replace(/([ंँ])([ािीुूृेैोौॉॅ]+)/g, '$2$1');
    s = s.replace(/ाॉ/g, 'ॉ').replace(/ाे/g, 'ो').replace(/ाै/g, 'ौ').replace(/ाॅ/g, 'ॉ').replace(/अा/g, 'आ').replace(/आे/g, 'ओ').replace(/आै/g, 'औ').replace(/एे/g, 'ऐ').replace(/इ\uE005/g, 'ई').replace(/आॅ|अॉ/g, 'ऑ').replace(/[\uE001-\uE006]/g, '').replace(/([ािीुूृेैोौंँः])\1+/g, '$1').replace(/्(?=[ािीुूृेैोौ])/g, '');
    // The key for ः is used for a colon as well. At the end of a word it is a colon, but for the few words that end so.
    s = s.replace(/([\p{L}\p{M}]*)ः(?![\p{L}\p{M}])/gu, (m, w) => /(त|श)$|^(पुन|छ|नम|प्राय|दु|नि)$/.test(w) ? m : `${w}:`).replace(/‘‘/g, '“').replace(/’’/g, '”');
    return s.replace(/\uE010([\uE100-\uE8FF])/g, (_, c) => keep[c.charCodeAt(0) - 0xE100]).normalize('NFC');
  },
  /** Letters joined in one place, as the keys that draw them. */
  joined(c) { let o = ''; for (let i = 0; i < c.length;) { const at = c.slice(i), before = c[i - 1] === '़' ? c[i - 2] : c[i - 1]; if (/^्र/.test(at)) { o += /[टठडढछ]/.test(before) ? 'ª' : 'z'; i += 2; continue; } if (/^्य/.test(at) && /[टठडढछ]/.test(before)) { o += 'î'; i += 2; continue; } if (at[0] === '्') { o += '~'; i++; continue; } if (at[0] === '़') { o += '+'; i++; continue; } const k = this.longest.find(k => at.startsWith(k) && !(k.length > 1 && at[k.length] === '़') && !(k.endsWith('्') && at[k.length] === 'र' && !/[टठडढ]्$/.test(k) && k.length === 2)); if (!k) { o += at[0]; i++; } else { o += this.out.get(k); i += k.length; } } return o; },
  old(text) {
    this.ready(); let open = false; return text.normalize('NFC').replace(/[\u200C\u200D]/g, '').replace(/"/g, () => (open = !open) ? '“' : '”')
      .replace(/(र्(?=[क-ह]))?((?:[क-ह]़?्)*[क-ह]़?)(्)?([ािीुूृेैोौॉॅ]?)([ंँः]*)|([अ-औऍऑ])([ंँः]*)|([०-९।॥॰ऽ“”‘’.,;:?/(){}=+–-])/gu, (m, reph, c, stop, v, end, vow, vend, sign) => {
        if (sign) return this.sign.get(sign) ?? sign; const tail = (e, r) => { let o = ''; if (r && e[0] === 'ं') { o = '±'; e = e.slice(1); } else if (r) o = 'Z'; for (const x of e) o += this.sign.get(x); return o; }; if (vow) return vow === 'ई' && vend[0] === 'ं' ? `b±${tail(vend.slice(1))}` : this.vowel.get(vow) + tail(vend);
        const two = { 'रु': '#', 'रू': ':', 'हृ': 'â', 'कृ': '—', 'दृ': '–' }[c + v]; return (v === 'ि' ? 'f' : '') + (two || this.joined(c) + (stop ? '~' : '') + (v && v !== 'ि' ? this.sign.get(v) : '')) + tail(end, reph);
      });
  },
  /** Whether plain words look like they were typed in such a font. */
  seems(t) { const s = t.slice(0, 6000), w = s.split(/\s+/).filter(x => x.length > 1); if (w.length < 3 || /[\u0900-\u097F]/.test(s)) return false; const hit = w.filter(x => /^(gS|gSa|dk|dh|ds|dks|esa|ls|vkSj|;g|og|fd|ij|fy,|rFkk|ugha|ftyk|jkT;|izfr|Jh|dks|bl|fnukad)[A\]%]?$/.test(x) || /[Zk][\]A]?$/.test(x) && /[;'"\[/{}|]/.test(x)).length; return hit / w.length > .12; },

  /* ================= Word, Excel and PowerPoint files ================= */
  /** Changes every run that has an old font, where it stands. @returns how many pieces were changed */
  docx(p, to = 'uni') {
    const S = OfficeHidden.of(p, p.main, 'styles')[0], sx = S && p.xml(S.target), W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main', at = (e, k) => e?.getAttribute(`w:${k}`) || '', styles = new Map(PtDeep(sx, 'style').map(e => [at(e, 'styleId'), e])), face = pr => { const f = PtKid(pr, 'rFonts'); return at(f, 'ascii') || at(f, 'hAnsi') || ''; };
    const up = (id, seen = 0) => { const s = id && styles.get(id); return !s || seen > 12 ? '' : face(PtKid(s, 'rPr')) || up(at(PtKid(s, 'basedOn'), 'val'), seen + 1); }, base = face(PtPath(PtDeep(sx, 'docDefaults')[0], 'rPrDefault', 'rPr')) || up([...styles.values()].find(e => at(e, 'type') === 'paragraph' && at(e, 'default') === '1') && at([...styles.values()].find(e => at(e, 'type') === 'paragraph' && at(e, 'default') === '1'), 'styleId'));
    const font = r => { const pr = PtKid(r, 'rPr'); let q = r.parentNode; while (q && q.localName !== 'p') q = q.parentNode; return face(pr) || up(at(PtKid(pr, 'rStyle'), 'val')) || up(at(PtKid(PtKid(q, 'pPr'), 'pStyle'), 'val')) || base; }; let n = 0;
    const same = r => { const pr = PtKid(r, 'rPr'); return pr ? new XMLSerializer().serializeToString(pr).replace(/ w:rsid\w*="[^"]*"/g, '') : ''; }, plain = r => PtKids(r).every(k => k.localName === 'rPr' || k.localName === 't');
    for (const name of OfficeHidden.body(p)) {
      const x = p.xml(name), put = (r, want) => { let pr = PtKid(r, 'rPr'); if (!pr) { pr = x.createElementNS(W, 'w:rPr'); r.prepend(pr); } PtKid(pr, 'rFonts')?.remove(); const f = x.createElementNS(W, 'w:rFonts'); for (const k of ['ascii', 'hAnsi', 'cs']) f.setAttributeNS(W, `w:${k}`, want); const st = PtKid(pr, 'rStyle'); if (st) st.after(f); else pr.prepend(f); if (to === 'uni') for (const [a, b] of [['sz', 'szCs'], ['b', 'bCs'], ['i', 'iCs']]) { const s = PtKid(pr, a); if (s && !PtKid(pr, b)) { const c = x.createElementNS(W, `w:${b}`); for (const q of s.attributes) c.setAttributeNS(q.namespaceURI, q.name, q.value); s.after(c); } } };
      for (const q of PtDeep(x, 'p')) {
        // Word cuts a line into pieces at every small change. Those that look the same are one again first.
        const runs = PtDeep(q, 'r').filter(r => PtKid(r, 't') && (to === 'uni' ? this.FONT.test(font(r)) : /[\u0900-\u097F]/.test(OfficeHidden.text(r)))); for (let i = 0; i < runs.length; i++) { const r = runs[i]; if (!plain(r)) continue; while (runs[i + 1]) { let b = r.nextElementSibling; while (b && /^(proofErr|bookmarkStart|bookmarkEnd)$/.test(b.localName)) b = b.nextElementSibling; if (b !== runs[i + 1] || !plain(b) || same(b) !== same(r)) break; r.append(...PtKids(b, 't')); b.remove(); runs.splice(i + 1, 1); } }
        for (const r of runs) {
          if (to === 'uni') { if (plain(r)) { const ts = PtKids(r, 't'), all = ts.map(t => t.textContent).join(''); ts.slice(1).forEach(t => t.remove()); ts[0].textContent = this.uni(all); ts[0].setAttribute('xml:space', 'preserve'); } else for (const t of PtKids(r, 't')) { t.textContent = this.uni(t.textContent); t.setAttribute('xml:space', 'preserve'); } put(r, this.NEW); n++; continue; }
          // The other way, only the Hindi words get the old font. English beside them stays readable.
          if (!plain(r)) { for (const t of PtKids(r, 't')) t.textContent = this.old(t.textContent); put(r, this.OLD); n++; continue; } const text = PtKids(r, 't').map(t => t.textContent).join(''), parts = text.match(/[\u0900-\u097F][^A-Za-z]*|[^\u0900-\u097F]+/gu) || []; let last = r; for (const [i, part] of parts.entries()) { const c = i ? r.cloneNode(true) : r; for (const t of PtKids(c, 't').slice(1)) t.remove(); const hindi = /[\u0900-\u097F]/.test(part), t = PtKid(c, 't'); t.textContent = hindi ? this.old(part) : part; t.setAttribute('xml:space', 'preserve'); if (hindi) { put(c, this.OLD); n++; } if (i) { last.after(c); last = c; } }
        }
      }
      if (n) p.keep(name);
    }
    if (n && sx && to === 'uni') { for (const f of PtDeep(sx, 'rFonts')) if (this.FONT.test(at(f, 'ascii') + at(f, 'hAnsi'))) for (const k of ['ascii', 'hAnsi', 'cs']) f.setAttributeNS(W, `w:${k}`, this.NEW); p.keep(S.target); } return n;
  },
  xlsx(p, to = 'uni') {
    const S = OfficeHidden.of(p, p.main, 'styles')[0], T = OfficeHidden.of(p, p.main, 'sharedStrings')[0]; if (!S || !T) return 0; const sx = p.xml(S.target), tx = p.xml(T.target), fonts = PtKids(PtDeep(sx, 'fonts')[0], 'font'), xfs = PtKids(PtDeep(sx, 'cellXfs')[0], 'xf'), name = f => PtKid(f, 'name'), si = PtKids(tx.documentElement, 'si'), made = new Map(); let n = 0;
    if (to !== 'uni') { for (const t of PtDeep(tx, 't')) if (/[\u0900-\u097F]/.test(t.textContent) && !/[A-Za-z]{2}/.test(t.textContent)) { t.textContent = this.old(t.textContent); n++; let s = t.closest?.('si') || t.parentNode; while (s && s.localName !== 'si') s = s.parentNode; made.set(si.indexOf(s), 1); } if (!n) return 0; const box = PtDeep(sx, 'fonts')[0], cx = PtDeep(sx, 'cellXfs')[0], done = new Map(); for (const s of OfficeHidden.body(p)) { const x = p.xml(s); for (const c of PtDeep(x, 'c')) if (c.getAttribute('t') === 's' && made.has(+PtKid(c, 'v')?.textContent)) { const was = +(c.getAttribute('s') || 0); if (!done.has(was)) { const f = fonts[PtNum(xfs[was], 'fontId')].cloneNode(true); let k = name(f); if (!k) { k = sx.createElementNS(f.namespaceURI, 'name'); f.append(k); } k.setAttribute('val', this.OLD); PtKid(f, 'scheme')?.remove(); box.append(f); const y = xfs[was].cloneNode(true); y.setAttribute('fontId', PtKids(box, 'font').length - 1); y.setAttribute('applyFont', '1'); cx.append(y); done.set(was, PtKids(cx, 'xf').length - 1); } c.setAttribute('s', done.get(was)); } p.keep(s); } box.setAttribute('count', PtKids(box, 'font').length); cx.setAttribute('count', PtKids(cx, 'xf').length); p.keep(S.target); p.keep(T.target); return n; }
    const old = new Set(fonts.map((f, i) => this.FONT.test(name(f)?.getAttribute('val') || '') ? i : -1).filter(i => i >= 0)), rich = PtDeep(tx, 'rFont').some(f => this.FONT.test(f.getAttribute('val') || '')); if (!old.size && !rich) return 0;
    for (const s of OfficeHidden.body(p)) { const x = p.xml(s); let some = false; for (const c of PtDeep(x, 'c')) { const own = old.has(PtNum(xfs[+(c.getAttribute('s') || 0)], 'fontId')), v = PtKid(c, 'v'); if (c.getAttribute('t') === 's' && v) { const i = +v.textContent, key = `${i}|${own}`; if (!made.has(key)) { const e = si[i], runs = PtKids(e, 'r'); let hit = false; const q = e.cloneNode(true); if (runs.length) { for (const r of PtKids(q, 'r')) { const f = PtPath(r, 'rPr', 'rFont'), k = f?.getAttribute('val'); if (k ? this.FONT.test(k) : own) { const t = PtKid(r, 't'); t.textContent = this.uni(t.textContent); f?.setAttribute('val', this.NEW); hit = true; } } } else if (own) { const t = PtKid(q, 't'); if (t) { t.textContent = this.uni(t.textContent); hit = true; } } if (hit) { tx.documentElement.append(q); made.set(key, PtKids(tx.documentElement, 'si').length - 1); n++; } else made.set(key, i); } if (made.get(key) !== i) { v.textContent = made.get(key); some = true; } } else if (own && c.getAttribute('t') === 'inlineStr') { for (const t of PtDeep(c, 't')) { t.textContent = this.uni(t.textContent); n++; some = true; } } } if (some) p.keep(s); }
    for (const i of old) name(fonts[i]).setAttribute('val', this.NEW); const all = PtKids(tx.documentElement, 'si').length; tx.documentElement.setAttribute('uniqueCount', all); if (n) { p.keep(S.target); p.keep(T.target); } return n;
  },
  pptx(p, to = 'uni') {
    let n = 0; const A = PtNS.a, face = r => PtPath(r, 'rPr', 'latin')?.getAttribute('typeface') || ''; for (const s of p.slides) { const x = p.xml(s); let some = false; for (const r of PtDeep(x, 'r')) { const t = PtKid(r, 't'); if (!t || r.namespaceURI !== A) continue; const hit = to === 'uni' ? this.FONT.test(face(r)) : /[\u0900-\u097F]/.test(t.textContent); if (!hit) continue; t.textContent = this[to === 'uni' ? 'uni' : 'old'](t.textContent); let pr = PtKid(r, 'rPr'); if (!pr) { pr = x.createElementNS(A, 'a:rPr'); r.prepend(pr); } for (const k of ['latin', 'cs']) { let f = PtKid(pr, k); if (!f) { f = x.createElementNS(A, `a:${k}`); const after = PtKid(pr, 'sym', 'hlinkClick', 'hlinkMouseOver', 'rtl', 'extLst'); pr.insertBefore(f, k === 'latin' ? PtKid(pr, 'ea', 'cs') || after : after); } f.setAttribute('typeface', to === 'uni' ? this.NEW : this.OLD); } n++; some = true; } if (some) p.keep(s); } return n;
  }
};

Object.assign(OldHindi, {
  /** A package that is being opened to read: old letters in it become Hindi first. @returns how many pieces */
  fresh(parts) {
    const dec = new TextDecoder(), say = n => { const b = parts.get(n); return b ? typeof b === 'string' ? b : dec.decode(b) : ''; }, names = [...parts.keys()].filter(n => /^(word|xl)\/(document|styles|sharedStrings)\.xml$/.test(n)); if (!names.some(n => /(?:val|ascii|hAnsi)="(?:kruti\s*-?dev|dev\s*-?lys)/i.test(say(n)))) return 0;
    try { const p = new Pptx(); p.parts = new Map(parts); p.main = [...p.rels('').values()].find(r => r.type === 'officeDocument')?.target; if (!p.main) return 0; p.kind = /^word\//.test(p.main) ? 'doc' : 'sheet'; const n = this[p.kind === 'doc' ? 'docx' : 'xlsx'](p); if (n) for (const [k, b] of p.parts) parts.set(k, typeof b === 'string' ? new TextEncoder().encode(b) : b); return n; } catch (err) { console.warn(err); return 0; }
  },
  TOLD: ' Hindi typed in an old font (Kruti Dev) was changed to normal Hindi.',
  /** One file of the tool, done. @returns { name, bytes or text, n, say } */
  async one(f, v) {
    if (f.kind === 'text' || /\.txt$/i.test(f.name)) { const t = f.raw ?? TextFile.read(await f.blob.arrayBuffer()).text; return { text: this[v.to === 'old' ? 'old' : 'uni'](t), n: 1 }; }
    f.file ||= (await OfficeLock.plain(f))?.file; if (!f.file) throw new Error('It is still locked.'); const p = await OfficeHidden.open(f.file), was = this.FONT; let n = 0;
    try { if (v.all) this.FONT = /^/; n = this[{ doc: 'docx', sheet: 'xlsx', deck: 'pptx' }[p.kind]](p, v.to === 'old' ? 'old' : 'uni'); } finally { this.FONT = was; }
    const say = OfficeHidden.body(p).map(b => PtDeep(p.xml(b), p.kind === 'sheet' ? 'v' : 'p').slice(0, 60).map(q => OfficeHidden.text(q)).join('\n')).join('\n'), tab = p.kind === 'sheet' ? OfficeHidden.of(p, p.main, 'sharedStrings').map(s => PtKids(p.xml(s.target).documentElement, 'si').map(q => OfficeHidden.text(q)).join('\n')).join('\n') : ''; return { p, n, say: (tab || say).trim() };
  }
});

ToolKit.add({
  'doc-oldhindi': {
    title: 'Old Hindi font to normal', sub: 'Kruti Dev and DevLys to Hindi that opens on every phone, and back.', takes: 'any', asis: true, kept: true, many: true, sample: 1, go: 'Change it', accept: '.docx,.docm,.xlsx,.xlsm,.pptx,.pptm,.txt', paste: 'Paste the words', wants: 'Choose a Word, Excel, PowerPoint or text file.', slow: 'Reading the file',
    of: f => /^(doc|sheet|deck|text)$/.test(f.kind) && !f.sealed,
    async prepare(job) { const bad = job.files.filter(f => !f.id && !f.pasted && !/\.(do[ct][xm]|xl[st][xm]|pp[ts][xm]|txt)$/i.test(f.name)); if (bad.length) { toast(`${bad[0].name} cannot be used here. Choose a Word, Excel, PowerPoint or text file.`); job.files = job.files.filter(f => !bad.includes(f)); if (!job.files.length) { await ToolKit.choose(); return false; } } },
    fields: job => [
      { id: 'to', type: 'pick', label: 'Change', options: [['uni', 'Old font to normal Hindi'], ['old', 'Normal Hindi to Kruti Dev']], hint: v => v.to === 'old' ? 'For an office that asks for Kruti Dev. The person who opens it needs that font.' : 'After this it can be searched, read aloud and opened anywhere.' },
      { id: 'all', type: 'switch', label: 'Change all the words, whatever the font', hint: 'Only if the whole file is in the old font. English words in it would come out wrong.', when: v => v.to !== 'old' && job.files.some(f => !f.pasted) },
      ...(job.files.every(f => f.pasted) ? [{ type: 'html', html: () => `<div class="tk-row"><button type="button" class="btn btn-quiet" data-tk="own" data-o="copy">${icon('i-copy')} Copy the words</button></div>` }] : []),
      { type: 'note', label: 'Only the keys of Kruti Dev and DevLys are known. Read it through before you send it.' }
    ],
    async act(job, o) { if (o === 'copy') { await navigator.clipboard.writeText((await Promise.all(job.files.map(f => OldHindi.one(f, job.v)))).map(r => r.text).join('\n\n')); toast('Copied'); } },
    async show(job) { const f = job.files[0], r = await OldHindi.one(f, job.v); if (!r.n) return OldHindi.seems(r.say) && job.v.to !== 'old' ? 'No words in Kruti Dev or DevLys were found, but the words look like it. Switch on “Change all the words” below.' : job.v.to === 'old' ? 'No Hindi words were found in this file.' : 'No words in Kruti Dev or DevLys were found in this file.'; const box = Work.pre(r.text ?? r.say); if (job.v.to !== 'old') { box.lang = 'hi'; box.classList.add('oh-hindi'); } return box; },
    async run(files, v, { say }) {
      const out = [], none = [], X = { doc: 'docx', sheet: 'xlsx', deck: 'pptx' };
      for (const [i, f] of files.entries()) {
        await say(f.name, i / files.length); const r = await OldHindi.one(f, v), base = `${ToolKit.base(f.name)} ${v.to === 'old' ? 'Kruti Dev' : 'Hindi'}`;
        if (r.text !== undefined) { if (v.to !== 'old') { out.push(FileTools.doc(base, Work.lines(r.text))); continue; } const made = await DocOut.file('docx', { name: base, html: Work.lines(f.raw ?? TextFile.read(await f.blob.arrayBuffer()).text), page: null }), p = await OfficeHidden.open(made.blob); OldHindi.docx(p, 'old'); r.p = p; r.n = 1; }
        if (!r.n) { none.push(f.name); continue; } const name = `${base}.${/\.(\w+)$/.exec(f.file?.name || '')?.[1] || X[r.p.kind]}`, bytes = await OfficeHidden.save(r.p);
        out.push(v.to === 'old' ? { name, kind: kindFromName(name), blob: new Blob([bytes], { type: FileTools.mime(name) }), locked: true, props: { preservedOriginal: true, format: Formats.ext(name), why: 'This file is written in Kruti Dev for an office that asks for it, so it is kept as it is.' } } : OfficeLock.kept(name, bytes, false));
      }
      if (!out.length) throw new Error(v.to === 'old' ? 'No Hindi words were found.' : 'No words in Kruti Dev or DevLys were found.'); return { files: out, note: `${v.to === 'old' ? 'The Hindi words are in Kruti Dev now.' : 'The Hindi words are normal Hindi now, with their look kept.'} Read it through before you send it.${none.length ? ` Nothing to change in ${none.slice(0, 3).join(', ')}.` : ''}` };
    }
  }
});
