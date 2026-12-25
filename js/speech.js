/* Fylunor — reading aloud and voice typing (§56).
 *
 * Two separate browser features with very different reliability, kept apart
 * because pretending otherwise leads to a button that works on one device and
 * silently fails on another.
 *
 *   Reading aloud   speechSynthesis in a browser. The ANDROID WEBVIEW HAS NONE,
 *                   so in the app the phone's own voices are used, through the
 *                   small ReadAloud plugin in fylunor-android. Either way only
 *                   voices that work without the internet are used: the words
 *                   never leave the device.
 *   Voice typing    SpeechRecognition. Chrome has it; Firefox and Safari
 *                   largely do not. The ANDROID WEBVIEW DEFINES IT AND REFUSES
 *                   TO RUN IT, which is why `canDictate` checks for a WebView
 *                   as well as for the API — see `inWebView` below. It also
 *                   needs the microphone AND, in most implementations, a
 *                   network round trip: the audio goes to the browser vendor.
 *
 * THAT LAST POINT IS SAID OUT LOUD IN THE UI. This app's whole promise is that
 * documents stay on the device, and dictation is the one feature that quietly
 * breaks it: what you speak leaves the device even though what you type never
 * does. Someone dictating a medical letter deserves to know that before they
 * start, not in a privacy policy.
 *
 * §56 says "where supported" for both, and that is honoured literally: neither
 * is offered on a device that cannot do it, rather than offered and then
 * failing.
 */

const Speech = {
  /* ---------- reading aloud ---------- */

  /** The phone's voices, when this is the Android app. */
  get phone() { return window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.ReadAloud || null : null; },
  get canRead() { return Boolean(this.phone) || (typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance === 'function'); },

  SCRIPTS: [['hi', 'Devanagari', 'Hindi'], ['te', 'Telugu', 'Telugu'], ['ta', 'Tamil', 'Tamil'], ['kn', 'Kannada', 'Kannada'], ['ml', 'Malayalam', 'Malayalam'], ['bn', 'Bengali', 'Bengali'], ['gu', 'Gujarati', 'Gujarati'], ['pa', 'Gurmukhi', 'Punjabi'], ['or', 'Oriya', 'Odia'], ['ur', 'Arabic', 'Urdu']],
  nameOf(lang) { return this.SCRIPTS.find(s => s[0] === lang)?.[2] || 'English'; },

  /**
   * One sentence, cut where the script changes: [{ t, lang }].
   *
   * An English voice passes over Telugu letters in silence, so each script goes
   * to a voice that knows it. The other way round is fine: Indian voices read
   * English words, so a few of them inside a Hindi sentence stay in it.
   */
  pieces(text, main = 'en') {
    const letters = new Map(), of = w => { for (const [l, s] of this.SCRIPTS) if (new RegExp(`\\p{Script=${s}}`, 'u').test(w)) return l; return /\p{L}/u.test(w) ? 'en' : ''; };
    const words = (String(text).match(/\s*\S+/gu) || []).map(t => { const lang = of(t); if (lang) letters.set(lang, (letters.get(lang) || 0) + t.trim().length); return { t, lang }; });
    const top = [...letters].filter(([l]) => l !== 'en').sort((a, b) => b[1] - a[1])[0], stay = top && top[1] >= (letters.get('en') || 0) ? top[0] : 'en';
    const out = [];
    for (const w of words) {
      const last = out[out.length - 1], lang = w.lang === 'en' ? stay : w.lang || last?.lang || '';
      if (last && (last.lang === lang || !last.lang)) { last.t += w.t; last.lang = lang; } else out.push({ t: w.t, lang });
    }
    for (const p of out) { p.t = p.t.trim(); p.lang ||= main; }
    // An engine refuses one very long piece, so it is given in parts.
    return out.flatMap(p => p.t.length < 1500 ? [p] : p.t.match(/[\s\S]{1,1400}(?:\s|$)|[\s\S]{1,1400}/g).map(t => ({ t: t.trim(), lang: p.lang })));
  },
  /** The language most of the words are in. */
  mainOf(parts) { const n = {}; for (const p of parts.slice(0, 60)) for (const x of this.pieces(p)) n[x.lang] = (n[x.lang] || 0) + x.t.length; return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] || 'en'; },

  _voices: {},
  /** Which languages in these sentences can be spoken here: { have, missing, silent }. */
  async ready(parts) {
    const main = this.mainOf(parts), langs = [...new Set(parts.flatMap(p => this.pieces(p, main).map(x => x.lang)))];
    let have = {}, silent = false;
    if (this.phone) { const r = await this.phone.langs({ langs }); have = r.have || {}; silent = Boolean(r.silent); }
    else {
      // A browser hands its voices over in stages, the ones on the device often
      // last, so one that seems to be missing is waited for, the first time.
      const find = l => { const v = speechSynthesis.getVoices().filter(x => x.localService && x.lang.toLowerCase().split(/[-_]/)[0] === l); return v.find(x => /in$/i.test(x.lang)) || v.find(x => x.default) || v[0]; };
      for (let n = 0; n < 15 && !this._looked && !langs.every(find); n++) await new Promise(r => setTimeout(r, 100));
      this._looked = true;
      this._voices = Object.fromEntries(langs.map(l => [l, find(l)]));
      // With no list at all, the browser may still have a voice for English.
      for (const l of langs) have[l] = Boolean(this._voices[l]) || (l === 'en' && !speechSynthesis.getVoices().length);
    }
    return { main, silent, have: langs.filter(l => have[l]), missing: langs.filter(l => !have[l]) };
  },
  /** The phone's page for adding voices. */
  settings() { return this.phone ? this.phone.settings().then(() => true, () => false) : Promise.resolve(false); },

  /** The voices here for some languages: [{ id, lang, label }]. None of them needs the internet. */
  async voices(langs) {
    const out = [];
    if (this.phone) {
      if (!this.knows('voices')) return out; const { voices } = await this.phone.voices({ langs }), n = {};
      // Some engines say GBR where others say United Kingdom.
      const LAND = { GBR: 'United Kingdom', USA: 'United States', IND: 'India', AUS: 'Australia', CAN: 'Canada', IRL: 'Ireland', NZL: 'New Zealand', ZAF: 'South Africa', NGA: 'Nigeria', KEN: 'Kenya', PHL: 'Philippines', SGP: 'Singapore' };
      for (const v of voices) v.land = LAND[v.land] || v.land;
      // The voices of India first, then the best of each country.
      const home = v => v.land === 'India' ? 0 : 1; for (const v of voices.sort((a, b) => home(a) - home(b) || String(a.land).localeCompare(b.land) || b.quality - a.quality).slice(0, 60)) { const k = `${v.lang} ${v.land}`; n[k] = (n[k] || 0) + 1; out.push({ id: v.id, lang: v.lang, label: `${v.land || 'Voice'} ${n[k]}` }); }
      return out;
    }
    for (const v of speechSynthesis.getVoices()) { const lang = v.lang.toLowerCase().split(/[-_]/)[0]; if (v.localService && langs.includes(lang)) out.push({ id: v.voiceURI, lang, label: v.name.replace(/^(Microsoft|Google|Apple) /, '').replace(/ - .*$/, '') }); }
    return out;
  },
  /** Whether the app around this page is new enough to do something. */
  knows(what) { return Boolean(window.Capacitor?.PluginHeaders?.find(h => h.name === 'ReadAloud')?.methods?.some(m => m.name === what)); },
  /** Only the phone's own voices can speak into a file. */
  get canSave() { return Boolean(this.phone) && this.knows('record'); },
  /** The sentences as one sound file, or null when it was stopped. */
  async record(parts, { rate = 1, pitch = 1, voice = {}, have = null, main = null, alive = () => true, onProgress } = {}) {
    this.stop(); main ||= this.mainOf(parts); let n = 0, bad = 0;
    for (const [i, t] of parts.entries()) {
      if (!alive()) return null; onProgress?.(i, parts.length);
      for (const p of this.pieces(t, main).filter(p => /[\p{L}\p{N}]/u.test(p.t) && (!have || have.includes(p.lang)))) {
        const got = await this.phone.record({ text: p.t, lang: p.lang, rate, pitch, voice: voice[p.lang] || '', n }); if (!alive()) return null;
        if (got.how === 'done') { n++; bad = 0; } else if (++bad > 2) throw new Error(got.why || 'voice');
      }
    }
    if (!n) return null; onProgress?.(parts.length, parts.length); const { path } = await this.phone.join({ count: n }); return new Blob([await fetch(window.Capacitor.convertFileSrc(path)).then(r => r.arrayBuffer())], { type: 'audio/mp4' });
  },

  reading: false,
  _utterance: null,
  _run: 0,

  /**
   * Plain sentences from a document's HTML, in reading order.
   *
   * Block boundaries END a sentence even without a full stop. A heading, a
   * list item and a table row are separate utterances in speech exactly as
   * they are separate lines on the page, and collapsing them produced
   * "Notice Your policy expires on 4 March" out of a heading followed by a
   * paragraph — two thoughts read as one.
   */
  sentences(html) {
    const el = document.createElement('div');
    el.innerHTML = String(html ?? '');
    for (const b of el.querySelectorAll('p,div,li,h1,h2,h3,h4,h5,h6,br,tr,td,th,blockquote,pre,section,article')) {
      b.append('\n');
    }
    /* Horizontal whitespace collapses; newlines survive, because they are the
       block boundaries just marked. */
    const text = el.textContent.replace(/[^\S\n]+/g, ' ').replace(/\n{2,}/g, '\n').trim();
    if (!text) return [];

    const out = [];
    for (const block of text.split('\n')) {
      const line = block.trim();
      if (!line) continue;
      /* Within a block, split on sentence punctuation. One long utterance
         cannot be paused reliably on several platforms, and a person stopping
         it wants it to stop now rather than at the end of the page. */
      // Only a stop with a space after it ends one: 12.50, a.in and Mr. Rao stay whole.
      const parts = line.split(/(?<=[.!?…]["'”’)]*)(?<!(?<![\p{L}\p{N}])(?:Mr|Mrs|Ms|Dr|Rs|No|Nos|St|Sri|Smt|Shri|vs|e\.g|i\.e|\p{Lu})\.)\s+|(?<=[\u0964\u0965])\s*/u);
      for (const p of parts) { const t = p.trim(); if (t) out.push(t); }
    }
    return out;
  },

  /**
   * Read text aloud.
   *
   * @param have       the languages to speak, from ready(); others are passed over
   * @param voice      { en: 'the id of a voice' }, from voices(); the usual one when there is none
   * @param onProgress ({ index, total, text }) as each sentence starts
   * @param onWord     ({ index, s, e }) as each word starts, where the voice says so
   * @returns { done } at the end, { stopped } by hand or because another read
   *          began, { paused, index } when the phone needed the sound or the app
   *          went out of sight, { error } when the voice failed
   */
  async read(text, { rate = 1, pitch = 1, voice = {}, have = null, main = null, onProgress, onWord } = {}) {
    if (!this.canRead) throw new Error('This device cannot read text aloud.');
    const parts = Array.isArray(text) ? text : this.sentences(text);
    if (!parts.length) throw new Error('There is nothing to read.');

    this.stop();
    // Each read has a number. Whatever an earlier one still has to say about
    // itself is about that one, and must not end this one.
    const run = ++this._run, mine = () => this._run === run && this.reading;
    this.reading = true;
    main ||= this.mainOf(parts);
    let failed = 0;

    for (let i = 0; i < parts.length; i++) {
      const say = this.pieces(parts[i], main).filter(p => /[\p{L}\p{N}]/u.test(p.t) && (!have || have.includes(p.lang)));
      if (!say.length) continue;
      onProgress?.({ index: i, total: parts.length, text: parts[i] });
      if (!mine()) return { done: false, stopped: true };
      let past = 0;
      for (const p of say) {
        const at = Math.max(past, parts[i].indexOf(p.t, past)); past = at + p.t.length;
        const got = await this._say(p, { rate, pitch, voice: voice[p.lang] || '', word: (s, e) => { if (mine()) onWord?.({ index: i, s: at + s, e: at + e }); } }, run);
        if (!mine()) return { done: false, stopped: true };
        if (got.how === 'paused') { this.stop(); return { done: false, paused: true, index: i }; }
        if (got.how === 'stopped') { this.stop(); return { done: false, stopped: true }; }
        // One sentence a voice trips over is passed. Three together is a voice that has gone.
        if (got.how === 'error' && ++failed > 2) { this.stop(); return { done: false, error: got.why || 'unknown' }; }
        if (got.how === 'done') failed = 0;
      }
    }
    if (failed) { this.stop(); return { done: false, error: 'voice' }; }
    this.stop();
    return { done: true, stopped: false };
  },

  /**
   * One piece in one language. An engine can go quiet without ever saying it has
   * finished, so each piece gets a deadline of about twice the time it should
   * need, and the read goes on past a silent one.
   */
  _say(p, { rate, pitch, voice, word }, run) {
    const budget = (8000 + p.t.length * 300) / (rate || 1);
    return new Promise(done => {
      const end = r => { clearTimeout(late); done(r); };
      const late = setTimeout(() => { if (this._run === run) { if (this.phone) this.phone.stop().catch(() => {}); else speechSynthesis.cancel(); } end({ how: 'error', why: 'silent' }); }, budget);
      this._word = word;
      if (this.phone) { if (!this._heard) { this._heard = true; try { this.phone.addListener('word', w => this._word?.(w.s, w.e)); } catch { /* an app from before words were told */ } } return void this.phone.speak({ text: p.t, lang: p.lang, rate, pitch, voice }).then(end, e => end({ how: 'error', why: e?.message })); }
      const u = new SpeechSynthesisUtterance(p.t), v = voice && speechSynthesis.getVoices().find(x => x.voiceURI === voice && x.localService) || this._voices[p.lang];
      u.rate = rate; u.pitch = pitch; u.onboundary = e => { if (e.name && e.name !== 'word') return; const n = e.charLength || /^\S*/.exec(p.t.slice(e.charIndex))[0].length; if (n) word(e.charIndex, e.charIndex + n); }; if (v) { u.voice = v; u.lang = v.lang; } else u.lang = p.lang;
      u.onend = () => end({ how: 'done' });
      u.onerror = e => end(['interrupted', 'canceled', 'cancelled'].includes(e?.error) ? { how: 'stopped' } : { how: 'error', why: e?.error });
      this._utterance = u;                       // kept, or some browsers drop it before it ends
      speechSynthesis.speak(u);
    });
  },

  stop() {
    this.reading = false;
    this._run++;
    if (this.phone) return void this.phone.stop().catch(() => {});
    if (!this.canRead) return;
    /* cancel() while paused leaves some engines stuck, so it is resumed first. */
    try { speechSynthesis.resume(); } catch { /* not paused */ }
    try { speechSynthesis.cancel(); } catch { /* nothing queued */ }
    this._utterance = null;
  },

  /* ---------- voice typing ---------- */

  get Recognition() {
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  },

  /**
   * Is this a WebView rather than a browser?
   *
   * THE REASON THIS EXISTS: Android's WebView DEFINES SpeechRecognition and
   * then refuses to run it. Capability detection alone therefore gets this
   * exactly backwards — it sees the constructor, concludes the device supports
   * dictation, and shows a microphone that answers a tap with
   * "Voice typing stopped: not-allowed". Verified on an S10+ in the Fylunor
   * app: the button appeared, the permission sheet promised voice typing, and
   * the WebView refused. There is no speech service behind the API there, with
   * or without the RECORD_AUDIO permission.
   *
   * Capacitor's own flag is the reliable signal for this app; the `wv` token is
   * the standard Android WebView marker, kept for any WebView that is not ours.
   */
  get inWebView() {
    try {
      if (window.Capacitor?.isNativePlatform?.()) return true;
    } catch { /* Capacitor absent — a browser */ }
    return / wv[);]/.test(navigator.userAgent || '');
  },

  /* Present AND willing. The second half is what the WebView fails. */
  get canDictate() { return Boolean(this.Recognition) && !this.inWebView; },

  listening: false,
  _recognition: null,

  /**
   * Listen and hand back text as it is recognised.
   *
   * @param onText ({ text, final }) — interim results arrive with final:false
   *               so the caller can show them greyed rather than committing
   *               words the engine may still revise.
   */
  dictate({ lang = 'en-IN', onText, onEnd } = {}) {
    if (!this.canDictate) throw new Error('This device cannot do voice typing.');
    this.stopDictation();

    const rec = new this.Recognition();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;

    rec.onresult = e => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        onText?.({ text: r[0].transcript, final: r.isFinal });
      }
    };
    rec.onerror = e => {
      this.listening = false;
      /* 'no-speech' and 'aborted' are ordinary, not faults: the first means
         nobody spoke, the second means it was stopped on purpose. */
      const ordinary = ['no-speech', 'aborted'].includes(e.error);
      onEnd?.({ error: ordinary ? null : (e.error || 'unknown'), reason: e.error });
    };
    rec.onend = () => {
      const was = this.listening;
      this.listening = false;
      if (was) onEnd?.({ error: null, reason: 'ended' });
    };

    this._recognition = rec;
    this.listening = true;
    rec.start();
    return rec;
  },

  stopDictation() {
    if (!this._recognition) return;
    this.listening = false;
    try { this._recognition.stop(); } catch { /* already stopped */ }
    this._recognition = null;
  }
};
