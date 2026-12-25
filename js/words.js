/* Fylunor — the words of the ready-made pages in Hindi and Telugu.
 *
 * assets/lang/<what>.<language>.txt holds one line for each sentence, the
 * English and then the other language with a tab between. They are read only
 * when somebody asks for that language, so nobody else waits for them.
 *
 * A page is offered in a language only when every line of it is there: half a
 * page in English would be worse than none. `gaps` holds what was not found.
 */
const Words = {
  ready: new Map(), wait: new Map(), gaps: new Set(),

  /** The words, or null when they cannot be read. */
  async load(what, lang) {
    const key = `${what}.${lang}`; if (lang === 'en') return null; if (this.ready.has(key)) return this.ready.get(key);
    if (!this.wait.has(key)) this.wait.set(key, (async () => {
      const r = await fetch(`assets/lang/${key}.txt`); if (!r.ok) throw new Error(`No words: ${key}`);
      const map = new Map(), open = s => s.replaceAll('\\n', '\n'); for (const line of (await r.text()).split('\n')) { const at = line.indexOf('\t'); if (at > 0) map.set(open(line.slice(0, at)), open(line.slice(at + 1).trimEnd())); }
      this.ready.set(key, map); return map;
    })().finally(() => this.wait.delete(key)));
    return this.wait.get(key);
  },
  has(what, lang) { return this.ready.get(`${what}.${lang}`) || null; },

  /** One sentence. What has no letters is the same in every language. */
  say(map, s) {
    const k = s.trim(); if (!k || !/\p{L}/u.test(k)) return s;
    const got = map.get(k); if (got === undefined) { this.gaps.add(k); return s; }
    return got;
  }
};
