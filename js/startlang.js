/* Fylunor — the ready-made letters, reports and templates in Hindi and Telugu.
 *
 * The sentences are in assets/lang/library.<language>.txt, read by js/words.js.
 * Here is what holds a letter together in each language (who it goes to, how it
 * greets and ends) and the way the whole library is had in one of them.
 *
 * Nothing here runs until somebody chooses the language in the Library, or
 * types in it. A blank is written {in English} below, as in js/doclang.js.
 */
Object.assign(Starts, {
  spoken: new Set(), named: new Set(),

  TONGUES: {
    hi: {
      at: 0, total: 'कुल', subject: 'विषय',
      hello: 'महोदय/महोदया,', name: n => `प्रिय ${n} जी,`, parents: 'प्रिय अभिभावक,', all: 'आप सभी को नमस्कार,', officer: t => `सेवा में,<br>${t}`,
      bye: thanked => [thanked ? 'सादर,' : 'धन्यवाद सहित,'], warm: ['सादर,'], love: ['प्यार सहित,'], wishes: ['शुभकामनाओं सहित,'], firm: ['{company name} की ओर से,'], thanks: /धन्यवाद|आभार/,
      to: {
        bank: ['शाखा प्रबंधक<br>{bank name}<br>{branch address}'], head: ['प्रधानाचार्य<br>{school or college name}'], hr: ['एचआर प्रबंधक<br>{company name}'],
        office: ['प्रभारी अधिकारी<br>{office name}<br>{office address}'], care: ['ग्राहक सेवा प्रबंधक<br>{company complained about}<br>{their address}'], society: ['सचिव<br>{society name}'],
        ins: ['क्लेम प्रबंधक<br>{insurance company}<br>{their address}'], police: ['थाना प्रभारी<br>{police station}'], who: ['', 'जिस किसी से संबंधित हो,'], friend: ['', 'प्रिय {their name},']
      },
      shelves: {
        'All kinds of letters': 'हर तरह के पत्र', 'School and college': 'स्कूल और कॉलेज', 'Bank and government': 'बैंक और सरकार', 'Work': 'नौकरी', 'Home and society': 'घर और सोसाइटी', 'Business': 'व्यापार',
        'Agreements': 'समझौते', 'Family and events': 'परिवार और समारोह', 'Certificates': 'प्रमाणपत्र', 'Reports and notes': 'रिपोर्ट और नोट्स', 'Spreadsheets': 'स्प्रेडशीट'
      }
    },
    te: {
      at: 1, total: 'మొత్తం', subject: 'విషయం',
      hello: 'అయ్యా/అమ్మా,', name: n => `${n} గారికి,`, parents: 'ప్రియమైన తల్లిదండ్రులకు,', all: 'అందరికీ నమస్కారం,', officer: t => t.replace(/^[^<]+/, w => `${w} గారికి,`),
      bye: thanked => thanked ? ['ఇట్లు,'] : ['ధన్యవాదాలు.', 'ఇట్లు,'], warm: ['ఇట్లు,'], love: ['ప్రేమతో,'], wishes: ['శుభాకాంక్షలతో,'], firm: ['{company name} తరపున,'], thanks: /ధన్యవాద|కృతజ్ఞ/,
      to: {
        bank: ['బ్రాంచ్ మేనేజర్<br>{bank name}<br>{branch address}'], head: ['ప్రిన్సిపాల్<br>{school or college name}'], hr: ['హెచ్‌ఆర్ మేనేజర్<br>{company name}'],
        office: ['బాధ్యులైన అధికారి<br>{office name}<br>{office address}'], care: ['కస్టమర్ కేర్ మేనేజర్<br>{company complained about}<br>{their address}'], society: ['కార్యదర్శి<br>{society name}'],
        ins: ['క్లెయిమ్స్ మేనేజర్<br>{insurance company}<br>{their address}'], police: ['స్టేషన్ హౌస్ ఆఫీసర్<br>{police station}'], who: ['', 'సంబంధితులకు,'], friend: ['', 'ప్రియమైన {their name},']
      },
      shelves: {
        'All kinds of letters': 'అన్ని రకాల లేఖలు', 'School and college': 'పాఠశాల, కళాశాల', 'Bank and government': 'బ్యాంకు, ప్రభుత్వం', 'Work': 'ఉద్యోగం', 'Home and society': 'ఇల్లు, సొసైటీ', 'Business': 'వ్యాపారం',
        'Agreements': 'ఒప్పందాలు', 'Family and events': 'కుటుంబం, వేడుకలు', 'Certificates': 'సర్టిఫికెట్లు', 'Reports and notes': 'నివేదికలు, నోట్స్', 'Spreadsheets': 'స్ప్రెడ్‌షీట్లు'
      }
    }
  },
  /** The name of a shelf as it is shown. */
  shelfIn(lang, name) { return this.TONGUES[lang]?.shelves[name] || name; },

  /** The names of the blanks. A document made earlier needs only these. */
  async names(lang) {
    const map = await Words.load('library', lang);
    if (this.named.has(lang)) return map;
    const at = this.TONGUES[lang].at;
    for (const [k, v] of map) { if (k[0] !== '[' || k.indexOf(']') !== k.length - 1) continue; const b = DOC_BLANKS[k.slice(1, -1)] ||= ['', '']; b[at] ||= v.slice(1, -1); }
    this.named.add(lang); DocFill.EN = null;
    return map;
  },

  /** Every page of the library in a language, ready for TEMPLATE_LIBRARY. */
  async speak(lang) {
    if (this.spoken.has(lang)) return;
    const map = await this.names(lang), say = this.sayer(map, lang);
    if (this.spoken.has(lang)) return;           // asked twice at once
    this.spoken.add(lang);
    TEMPLATE_LIBRARY.push(...this.ALL.map(e => {
      // "Left" is who went away in one report and what remains in another: a line for one page comes first.
      const own = s => map.get(`${e.id}:${s}`) ?? say(s), t = {}; for (const k of Object.keys(e)) if (k !== 'content' && k !== 'text') t[k] = e[k];
      Object.assign(t, { id: `${e.id}-${lang}`, lang, say: own, label: say(e.label), detail: e.label, also: `${e.label} ${e.detail}`, shelf: say(e.shelf) });
      t.name = t.label; if (t.subject) t.subject = say(e.subject);
      // Their letters stand taller, and these two would leave one line for a second sheet.
      if (/^(t-will-notes|r-industrial-visit)$/.test(e.id)) t.page = { ...e.page, margin: 'custom', sides: { t: 1.4, r: 2, b: 1.6, l: 2 } };
      let made = null; const body = e.text;
      Object.defineProperty(t, 'content', { enumerable: true, get() { return made ??= t.of === 'letter' ? Starts.letterIn(t, body) : Starts.page(t, body); } });
      return t;
    }));
  },

  /** Widths of columns, in hundredths, with room for the longest word of each. Telugu words are long, and a broken one is hard to read. */
  roomy(w, heads, page) {
    const all = page?.orient === 'landscape' ? 700 : 451;
    // About how wide a word is in bold: a letter hung under another adds little, a vowel sign less.
    const wide = x => x.replace(/[\u094D\u0C4D][\u0900-\u0D00]/g, '~').split('').reduce((n, c) => n + (c === '~' ? 4 : /[\u0904-\u0939\u0958-\u0961]/.test(c) ? 9 : /[\u0C05-\u0C39\u0C58-\u0C61]/.test(c) ? 12.5 : /[\u0903\u093E\u0940\u094B\u094C\u0C02\u0C03]/.test(c) ? 5 : /[\u0900-\u0D00]/.test(c) ? 1 : 7), 0) + 18;
    const need = heads.map(t => Math.max(0, ...t.split(/\s+/).map(wide)) / all * 100);
    let short = 0, spare = 0; w.forEach((n, i) => { if (n < need[i]) short += need[i] - n; else spare += n - need[i]; });
    if (!short) return w;
    const k = Math.min(1, short / spare); return w.map((n, i) => +(n < need[i] ? n + (need[i] - n) * Math.min(1, spare / short) : n - (n - need[i]) * k).toFixed(1));
  },

  /** One sentence in the language. A blank by itself takes its own name. */
  sayer(map, lang) {
    const at = this.TONGUES[lang].at;
    return s => { const b = /^\[([^\]]+)\]$/.exec(s), n = b && DOC_BLANKS[b[1].toLowerCase()]?.[at]; return n ? `[${n}]` : Words.say(map, s); };
  },

  letterIn(e, body) {
    const T = this.TONGUES[e.lang], { p, list, note, legalHi, legalTe } = DOC_KIT, f = e.flags, say = t => this.esc(e.say(t.trim()));
    const fill = s => s.replace(/\{([^}]+)\}/g, (_, k) => e.say(`[${k}]`)), known = this.TO[e.to];
    let to = '', hello = T.hello, named = false;
    if (known?.[1]?.[0] === '[' && e.to !== 'friend') { named = true; to = known[0].split('<br>').map(say).join('<br>'); hello = T.name(say(known[1])); }
    else if (known) { const [a, b] = T.to[e.to]; to = a && T.officer(fill(a)); if (b) hello = fill(b); }
    else {
      const all = e.to.split(' / '), one = all[0], first = say(one); to = all.map(say).join('<br>');
      if (/^\[(Name of [^\]]*|[^\]]* name)\]$/.test(one)) { named = true; hello = T.name(first); }
      else if (/^(Dear|To) /.test(one)) { hello = `${first},`; to = ''; }
      else if (/^Parents? of /.test(one)) hello = T.parents;
      else if (/^All /.test(one)) hello = T.all;
      else if (/^The /.test(one)) to = T.officer(to);
    }
    const own = e.to === 'friend', firm = f.includes('f'), group = f.includes('g');
    const from = own ? '' : fill(firm ? '{company name}<br>{company address}' : group ? '{name of your group}<br>{group address}' : '{your name}<br>{your address}');
    const lines = body.split('\n').filter(l => l.trim()), thanked = T.thanks.test(e.say(lines.at(-1).trim()));
    const bye = own ? (f.includes('l') ? T.love : T.wishes) : firm ? T.firm.map(fill) : named || hello !== T.hello ? T.warm : T.bye(thanked);
    const sign = fill(firm || group ? '{signed by}<br>{their position}' : own ? '{your name}' : '{your name}<br>{your phone}');
    let out = (from ? p(from) : '') + p(fill('{date}')) + (to ? p(to) : '') + (e.subject ? `<p><b>${T.subject}: ${this.esc(e.subject)}</b></p>` : '') + p(hello), points = [];
    const flush = () => { if (points.length) out += list('ul', points); points = []; };
    for (const l of lines) { if (l.startsWith('- ')) points.push(say(l.slice(2))); else { flush(); out += p(say(l)); } }
    flush();
    return out + p(...bye) + '<p><br></p>' + p(sign) + (f.includes('L') ? note(e.lang === 'hi' ? legalHi : legalTe) : '');
  }
});
