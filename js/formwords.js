/* Fylunor — the small words on a form, in Hindi and Telugu.
 *
 * The questions belong to whoever made the form. These are the words the app
 * adds round them: the buttons, "Yes" and "No", what is wrong with an answer and
 * what a PDF says. `look.lang` says which language a form is in, and none means
 * English. Answers are always kept the same way ('Yes', 'No'), so a form can
 * change its language without losing what people said.
 */
const FORM_TONGUES = {
  hi: {
    'Yes': 'हाँ', 'No': 'नहीं', 'Other': 'अन्य', 'Say what': 'क्या, लिखें', 'Choose…': 'चुनें…', 'Question': 'सवाल', 'Column': 'कॉलम', 'Next part': 'अगला भाग', 'Form': 'फ़ॉर्म',
    'Add a row': 'एक पंक्ति जोड़ें', 'Take a photo': 'फ़ोटो लें', 'Choose one': 'फ़ोटो चुनें', 'Sign here': 'यहाँ हस्ताक्षर करें', 'Sign here with a finger': 'यहाँ उँगली से हस्ताक्षर करें', 'Clear': 'मिटाएँ', 'Sign again': 'फिर से हस्ताक्षर करें', 'Signature': 'हस्ताक्षर',
    'Photo {n}': 'फ़ोटो {n}', 'Take photo {n} away': 'फ़ोटो {n} हटाएँ', '{c}, row {n}': '{c}, पंक्ति {n}', 'needed': 'ज़रूरी', 'How far': 'कितना हो गया', 'Total': 'कुल',
    'Back': 'पीछे', 'Next': 'आगे', 'Finish': 'पूरा करें', 'Close': 'बंद करें', 'Thank you': 'धन्यवाद', 'Your answers are kept.': 'आपके जवाब रख लिए गए हैं।', 'Next person': 'अगला व्यक्ति', '{n} done': '{n} पूरे', 'out of {n}': '{n} में से',
    'That picture could not be read': 'वह फ़ोटो पढ़ी नहीं जा सकी',
    'This has to be ticked': 'इस पर टिक करना ज़रूरी है', 'A signature is needed': 'हस्ताक्षर ज़रूरी हैं', 'A photo is needed': 'फ़ोटो ज़रूरी है', 'This needs an answer': 'इसका जवाब ज़रूरी है', 'Every row needs an answer': 'हर पंक्ति का जवाब ज़रूरी है',
    'That does not look like an email address': 'यह ईमेल पता सही नहीं लगता', 'That does not look like a phone number': 'यह फ़ोन नंबर सही नहीं लगता', 'This has to be a number': 'यहाँ संख्या लिखें', 'No less than {n}': '{n} से कम नहीं', 'No more than {n}': '{n} से ज़्यादा नहीं',
    '{n} of {m}': '{m} में से {n}', '{n} photo': '{n} फ़ोटो', '{n} photos': '{n} फ़ोटो', 'Signed': 'हस्ताक्षर किए', 'Ticked': 'टिक किया', 'Not ticked': 'टिक नहीं किया',
    'Filled in {t}': 'भरने का समय: {t}', 'Type your answers, save the file, and send it back.': 'अपने जवाब लिखें, फ़ाइल सेव करें और वापस भेजें।', 'Not answered': 'जवाब नहीं दिया', 'Marks: {n} out of {m}': 'अंक: {m} में से {n}', 'Send the photo along with this file.': 'फ़ोटो इस फ़ाइल के साथ भेजें।', 'the question': 'सवाल',
    'when is': 'केवल तब, जब “{q}” का जवाब “{v}” हो।', 'when not': 'केवल तब, जब “{q}” का जवाब “{v}” न हो।', 'when has': 'केवल तब, जब “{q}” का जवाब दिया हो।', 'when none': 'केवल तब, जब “{q}” का जवाब न दिया हो।', 'when more': 'केवल तब, जब “{q}” का जवाब {v} से ज़्यादा हो।', 'when less': 'केवल तब, जब “{q}” का जवाब {v} से कम हो।',
    'Answer': 'जवाब', 'People': 'लोग', 'Share': 'हिस्सा', '({n} answered)': '({n} जवाब)', 'Average': 'औसत', 'Average {n} out of {m}': 'औसत: {m} में से {n}', 'Average marks: {n} out of {m}': 'औसत अंक: {m} में से {n}', 'Together': 'कुल', 'Lowest': 'सबसे कम', 'Highest': 'सबसे ज़्यादा', '1 person has answered.': '1 व्यक्ति ने जवाब दिया है।', '{n} people have answered.': '{n} लोगों ने जवाब दिए हैं।',
    'When': 'कब', 'Marks': 'अंक', 'Out of': 'कुल अंक'
  },
  te: {
    'Yes': 'అవును', 'No': 'కాదు', 'Other': 'ఇతరం', 'Say what': 'ఏమిటో రాయండి', 'Choose…': 'ఎంచుకోండి…', 'Question': 'ప్రశ్న', 'Column': 'కాలమ్', 'Next part': 'తర్వాతి భాగం', 'Form': 'ఫారం',
    'Add a row': 'వరుస చేర్చండి', 'Take a photo': 'ఫోటో తీయండి', 'Choose one': 'ఫోటో ఎంచుకోండి', 'Sign here': 'ఇక్కడ సంతకం చేయండి', 'Sign here with a finger': 'ఇక్కడ వేలితో సంతకం చేయండి', 'Clear': 'చెరిపేయండి', 'Sign again': 'మళ్లీ సంతకం చేయండి', 'Signature': 'సంతకం',
    'Photo {n}': 'ఫోటో {n}', 'Take photo {n} away': 'ఫోటో {n} తీసేయండి', '{c}, row {n}': '{c}, వరుస {n}', 'needed': 'తప్పనిసరి', 'How far': 'ఎంత పూర్తయింది', 'Total': 'మొత్తం',
    'Back': 'వెనక్కి', 'Next': 'తర్వాత', 'Finish': 'పూర్తి చేయండి', 'Close': 'మూసేయండి', 'Thank you': 'ధన్యవాదాలు', 'Your answers are kept.': 'మీ సమాధానాలు భద్రపరిచాము.', 'Next person': 'తర్వాతి వ్యక్తి', '{n} done': '{n} పూర్తి', 'out of {n}': '/ {n}',
    'That picture could not be read': 'ఆ ఫోటోను తెరవలేకపోయాము',
    'This has to be ticked': 'దీనికి టిక్ పెట్టాలి', 'A signature is needed': 'సంతకం అవసరం', 'A photo is needed': 'ఫోటో అవసరం', 'This needs an answer': 'దీనికి సమాధానం అవసరం', 'Every row needs an answer': 'ప్రతి వరుసకు సమాధానం అవసరం',
    'That does not look like an email address': 'ఇది సరైన ఈమెయిల్ చిరునామాలా లేదు', 'That does not look like a phone number': 'ఇది సరైన ఫోన్ నంబర్‌లా లేదు', 'This has to be a number': 'ఇక్కడ సంఖ్య రాయండి', 'No less than {n}': '{n} కంటే తక్కువ ఉండకూడదు', 'No more than {n}': '{n} కంటే ఎక్కువ ఉండకూడదు',
    '{n} of {m}': '{m}లో {n}', '{n} photo': '{n} ఫోటో', '{n} photos': '{n} ఫోటోలు', 'Signed': 'సంతకం చేశారు', 'Ticked': 'టిక్ పెట్టారు', 'Not ticked': 'టిక్ పెట్టలేదు',
    'Filled in {t}': 'నింపిన సమయం: {t}', 'Type your answers, save the file, and send it back.': 'మీ సమాధానాలు రాసి, ఫైల్ సేవ్ చేసి, తిరిగి పంపండి.', 'Not answered': 'సమాధానం ఇవ్వలేదు', 'Marks: {n} out of {m}': 'మార్కులు: {m}కు {n}', 'Send the photo along with this file.': 'ఫోటోను ఈ ఫైల్‌తో పాటు పంపండి.', 'the question': 'ప్రశ్న',
    'when is': '“{q}” ప్రశ్నకు సమాధానం “{v}” అయితేనే.', 'when not': '“{q}” ప్రశ్నకు సమాధానం “{v}” కాకపోతేనే.', 'when has': '“{q}” ప్రశ్నకు సమాధానం ఇస్తేనే.', 'when none': '“{q}” ప్రశ్నకు సమాధానం ఇవ్వకపోతేనే.', 'when more': '“{q}” ప్రశ్నకు సమాధానం {v} కంటే ఎక్కువైతేనే.', 'when less': '“{q}” ప్రశ్నకు సమాధానం {v} కంటే తక్కువైతేనే.',
    'Answer': 'సమాధానం', 'People': 'వ్యక్తులు', 'Share': 'వాటా', '({n} answered)': '({n} సమాధానాలు)', 'Average': 'సగటు', 'Average {n} out of {m}': 'సగటు: {m}కు {n}', 'Average marks: {n} out of {m}': 'సగటు మార్కులు: {m}కు {n}', 'Together': 'మొత్తం', 'Lowest': 'అతి తక్కువ', 'Highest': 'అతి ఎక్కువ', '1 person has answered.': '1 వ్యక్తి సమాధానం ఇచ్చారు.', '{n} people have answered.': '{n} మంది సమాధానాలు ఇచ్చారు.',
    'When': 'ఎప్పుడు', 'Marks': 'మార్కులు', 'Out of': 'మొత్తం మార్కులు'
  }
};
/* What the English says where the line above is only a name for it. */
const FORM_ENGLISH = { 'when is': 'Only if “{q}” is {v}', 'when not': 'Only if “{q}” is not {v}', 'when has': 'Only if “{q}” is answered', 'when none': 'Only if “{q}” is empty', 'when more': 'Only if “{q}” is more than {v}', 'when less': 'Only if “{q}” is less than {v}' };

/** One of the app's own words, in the language of this form. {n} and the like are filled in. */
FormKit.tr = function (d, s, more = null) {
  const said = FORM_TONGUES[d?.look?.lang]?.[s] ?? FORM_ENGLISH[s] ?? s;
  return more ? said.replace(/\{(\w)\}/g, (all, k) => more[k] ?? all) : said;
};

/* ================= a ready-made form in another language ================= */
/** One sentence of a ready-made form. A line that belongs to one form comes before the shared one. */
FormKit.sayIn = function (lang, id, s) { const map = Words.has('forms', lang); return !map ? s : map.get(`${id}:${s}`) ?? Words.say(map, s); };
FormKit.nameIn = function (lang, id) { return this.sayIn(lang, id, FORM_STARTS[id][0]); };
/** The form is made in English first, so its totals, ties and right answers are found by the words they were written with. */
FormKit.startIn = function (id, lang) {
  const s = this.start(id); if (lang === 'en' || !Words.has('forms', lang)) return s;
  const t = x => x ? this.sayIn(lang, id, x) : x, all = l => l?.map(t), by = new Map(s.fields.map(f => [f.id, f]));
  s.fields = s.fields.map(f => {
    const o = { ...f, label: t(f.label) }, on = f.when && by.get(f.when.id);
    for (const k of ['hint', 'low', 'high']) if (f[k]) o[k] = t(f[k]);
    if (f.options?.length) o.options = all(f.options); if (f.rows) o.rows = all(f.rows); if (f.cols) o.cols = f.cols.map(c => ({ ...c, label: t(c.label) }));
    if (f.right !== undefined && f.type !== 'yesno') o.right = Array.isArray(f.right) ? all(f.right) : t(f.right);
    if (on && this.TYPES[on.type].opts) o.when = { ...f.when, v: t(f.when.v) };
    return this.field(o);
  });
  return { name: t(s.name), look: this.look({ ...s.look, about: t(s.look.about), thanks: t(s.look.thanks), lang }), fields: s.fields };
};
