/* Fylunor — 300 resumes to start from.
 *
 * 161 are for a job (js/cvjobs.js), 59 are for a situation, 80 are a look for
 * any job. No two have the same design. Everything in [square brackets] is for
 * the person to fill in; no template carries a made-up name, company or number.
 */
const CvLib = {
  SHELVES: ['First job and studies', 'Situations', 'Kinds of resume', 'Biodata', 'हिंदी', 'తెలుగు', 'Any job: quiet', 'Any job: modern', 'Any job: bold'],

  /* name | headline | about | parts, in order | skills | look? (key=value, …) */
  CASES: `
# First job and studies
Fresher, engineering | B.Tech. graduate, [Branch] | New engineer from [College] who likes to build things and see them work. Looking for a first job in [Field]. | summary education projects skills courses certificates languages | [Programming or design tool], MS Excel, Problem solving, Team work, Quick learner
Fresher, commerce | B.Com. graduate | Commerce graduate with good Tally and Excel, careful with numbers and ready to learn. | summary education skills courses projects languages interests | Tally, MS Excel, Accounts basics, GST basics, Typing, Honesty
Fresher, science | B.Sc. graduate, [Subject] | Science graduate used to careful work, clear notes and patient testing. | summary education projects skills certificates languages | Laboratory work, Data notes, MS Office, Research, [Subject]
Fresher, arts | B.A. graduate | Arts graduate who writes well, listens well and works well with people. | summary education skills volunteering languages interests | Writing, Speaking, MS Office, Research, Team work
Fresher, ITI trade | ITI, [Trade] | Trained in [Trade] with workshop practice, safe habits and willing hands. | summary education skills courses personal declaration | [Trade] work, Hand tools, Power tools, Reading drawings, Safety
Fresher, diploma | Diploma holder, [Branch] | Diploma holder with practical training at [Place of training], ready for shift work. | summary education courses projects skills personal | AutoCAD, Workshop practice, MS Office, Measuring, Safety
First job after Class 10 | Looking for a first job | Honest, on time and quick to learn. Ready to start at once. | summary education skills languages personal declaration | Punctual, Physical work, Local language, Phone apps, Team work
First job after Class 12 | Looking for a first job | Class 12 pass with basic computer skills and a friendly manner. | summary education skills interests languages personal | MS Word, Typing, Phone calls, Customer service, Maths
Internship | [Course] student | Student in [Year of study] looking for an internship in [Field], from [Start] to [End]. | summary education projects skills awards interests | [Main skill], [Second skill], MS Excel, Presentation, Team work
Campus placement | Final year, [Course] | Final year student with [Number] projects, good marks and a clear aim. | summary education projects experience skills awards certificates | [Main skill], [Second skill], Communication, Problem solving, Leadership
Part-time student job | Student, free on [Days] | Student looking for part-time work in the evening and at weekends. | summary skills education experience languages | Customer service, Cash handling, On time, Languages, Phone apps
School student | Class [Class] student | School student with interest in [Subject] and [Activity]. | summary education awards projects interests languages | Reading, Drawing, Computers, Team work, Public speaking
Scholarship application | Applicant for [Scholarship] | Hard-working student who has done well with little, and wants to study [Course]. | summary education awards volunteering projects references | Writing, Research, Leadership, Time planning
Study abroad | Applicant, [Course] at [University] | Graduate in [Subject] who wants to study [Topic] in depth. | summary education projects publications awards skills languages references | Research, Academic writing, [Software], English ([Test score])
MBA application | [Job], applying for an MBA | [Years] years of work in [Field], leading small teams and growing fast. | summary experience education awards volunteering skills interests | Leadership, Analysis, Planning, Communication, Finance basics
Apprenticeship | Applicant, [Trade] apprentice | Ready to learn [Trade] from skilled people, on time every day. | summary education skills courses personal | Basic tools, Measuring, Safety, Listening, Physical work
Final-year project first | [Course] student who built [Project] | The best proof of what I can do is what I have already made. | projects skills education summary certificates | [Language or tool], Design, Testing, Writing, Git
# Situations
Changing careers | From [Old field] to [New field] | [Years] years in [Old field] taught me to [Strength]. I now bring that to [New field]. | summary skills projects courses experience education | [Skill that carries over], [New skill], Customer care, Planning, MS Excel
Back after a break | [Job], returning to work | Back at work after [Length of break], with fresh training in [Course] and the same care as before. | summary skills courses experience education volunteering | [Main skill], MS Office, Planning, Communication
Returning parent | [Job] | [Years] years of experience before a family break. Ready for full-time or part-time work. | summary experience skills courses volunteering education | Organising, Patience, Budgeting, MS Office, Team work
Coming home from abroad | [Job] with experience in [Country] | Worked [Years] years in [Country] to high standards. Now settled in [City]. | summary experience skills certificates languages education | [Main skill], English, Safety standards, Team work
After a company closed | [Job] | Steady worker whose last company closed in [Month and year]. Free to join at once. | summary experience skills certificates education references | [Main skill], [Second skill], Reliable, Team work
Promotion in the same company | [Present job], applying for [Next job] | [Years] years in this company, from [First job] to [Present job]. I know the work, the people and what comes next. | summary awards experience skills courses education | Leadership, Training others, Reporting, Planning
Freelancer | Freelance [Work] | Independent [Work] with [Number] clients in [Field]. | summary projects skills experience certificates references | [Main skill], Client care, Pricing, Deadlines, Invoicing
Several short jobs | [Job] | Worked in [Number] places in [Years] years and learned from each. | summary skills experience certificates education | [Main skill], Fast learner, Flexible, Team work
Many years in one company | [Job] | [Years] years with [Company], in [Number] different positions. | summary experience awards skills courses education | [Main skill], Training others, Company systems, Trust
Second career after retirement | Retired [Job], open to new work | A lifetime of work in [Field] and plenty of energy. Looking for advisory or part-time work. | summary skills experience awards volunteering references | Advice, Training, Patience, Judgement
From own business to a job | Former owner of [Business] | Ran my own business for [Years] years: sales, staff, money and customers. | summary experience skills education languages | Sales, Accounts, Hiring, Buying, Customer care
Contract and shift work | [Job], free from [Date] | Ready for contract, shift or night work. | summary skills certificates experience languages personal | [Main skill], Shift work, Safety, Own tools
Person with a disability | [Job] | Skilled [Job]. I work well with [Tool or support that helps]. | summary skills experience education certificates awards | [Main skill], Computers, Phone support, Accuracy
# Kinds of resume
One page, everything | [Your job] | [Years] years in [Field]. Best at [Strength]. | summary experience education skills certificates languages | [Skill 1], [Skill 2], [Skill 3], [Skill 4], [Skill 5] | gap=tight,size=s
Two pages, in detail | [Your job] | [Years] years in [Field], with work in [Places]. | summary skills experience projects courses certificates awards education languages references | [Skill 1], [Skill 2], [Skill 3], [Skill 4], [Skill 5], [Skill 6], [Skill 7], [Skill 8]
Newest job first | [Your job] | The most common kind: work, newest first. | summary experience education skills | [Skill 1], [Skill 2], [Skill 3], [Skill 4]
Skills first | [Your job] | For when what you can do says more than where you did it. | summary skills projects experience education | Main skill: [Detail], [Detail]\\nSecond skill: [Detail], [Detail]\\nTools: [Tool], [Tool]
Skills and jobs together | [Your job] | Both, half and half. | summary skills experience certificates education | [Group]: [Skill], [Skill], [Skill]\\n[Second group]: [Skill], [Skill]
Executive | [Position], [Industry] | [Years] years of leading [Kind of business] through growth and change. | summary awards experience volunteering education publications | Strategy, Governance, Growth, Leadership, Finance
Academic CV | [Position], Department of [Subject] | Research in [Field], teaching in [Subjects]. | summary education experience publications projects awards courses languages references | Teaching, Research methods, [Software], Academic writing
Research CV | Researcher in [Field] | I study [Question]. | summary publications projects education awards skills references | [Method], [Software], Statistics, Writing, Grants
Teaching CV | Teacher of [Subject] | [Years] years with classes [Classes]. | summary experience education certificates courses awards languages references | Lesson planning, Assessment, Smart board, Mentoring
Medical CV | [Speciality], registration [Number] | [Years] years in [Department]. | summary education experience certificates publications courses awards references | [Procedure], Emergency care, Case notes, Teaching
Detailed CV for public service | Applicant for [Post] | Full record of education and work, as the notice asks. | personal education experience certificates languages extra declaration | Record keeping, Typing, Computers
Gulf job CV | [Job], ready to travel | [Years] years of experience, [Number] of them in [Country]. Passport ready. | summary experience skills certificates education languages personal | [Main skill], Safety, English, Team work
European CV | [Your job] | Experienced [Job], ready to move to [Country]. | experience education languages skills certificates interests personal | [Skill 1], [Skill 2], [Skill 3], Driving licence [Class]
US resume, Letter paper | [Your job] | [Years] years in [Field]. No photo, no age: only the work. | summary experience skills education volunteering | [Skill 1], [Skill 2], [Skill 3], [Skill 4] | paper=letter
UK CV | [Your job] | A short profile, then work, then education. | summary experience education skills interests references | [Skill 1], [Skill 2], [Skill 3]
For online forms | [Your job] | One column, plain headings, nothing that a computer could misread. | summary experience education skills certificates | [Skill 1], [Skill 2], [Skill 3], [Skill 4], [Skill 5]
Portfolio resume | [Your job] | See the work first: [Link]. | projects summary skills experience awards education | [Tool], [Tool], [Tool], Ideas, Deadlines
Speaker or board profile | [Position] | Speaks on [Topic] and serves on [Boards]. | summary experience awards publications volunteering education | Public speaking, Governance, Advice
Volunteer resume | Volunteer, [Cause] | [Years] years of giving time to [Cause]. | summary volunteering skills experience education languages | Organising, Field work, First aid, Languages
# Biodata
Biodata for a job | [Your job] | | personal education experience skills languages declaration | [Skill 1], [Skill 2], [Skill 3]
Biodata with photo | [Your job] | [One or two lines about yourself.] | summary personal education experience skills interests declaration | [Skill 1], [Skill 2], [Skill 3]
Marriage biodata | | | personal education experience extra references | | set=wed
`,

  /** Whole pages in Hindi and Telugu. */
  LOCAL: [
    ['हिंदी', 'हिंदी में बायोडाटा', { lang: 'hi', name: '[आपका नाम]', headline: '[पद जिसके लिए आवेदन है]', phone: '[मोबाइल नंबर]', email: '[ईमेल]', location: '[शहर, राज्य]', summary: 'मेहनती और समय का पाबंद। [कितने] साल का काम का अनुभव।', experience: [{ role: '[पद]', org: '[कंपनी, शहर]', period: '[कब से कब तक]', detail: '[आपने क्या काम किया]\n[कोई उपलब्धि]\nटीम के साथ मिलकर काम किया' }], education: [{ qualification: 'कक्षा 12', org: '[स्कूल और बोर्ड]', period: '[साल]', detail: '' }, { qualification: 'कक्षा 10', org: '[स्कूल और बोर्ड]', period: '[साल]', detail: '' }], skills: 'कंप्यूटर, ग्राहक सेवा, हिसाब-किताब, टीमवर्क', languages: [{ name: 'हिंदी', level: 'बहुत अच्छी' }, { name: 'अंग्रेज़ी', level: 'काम चलाऊ' }], personal: [{ name: 'जन्म तिथि', level: '[दिन-महीना-साल]' }, { name: 'पिता का नाम', level: '[नाम]' }, { name: 'पता', level: '[पूरा पता]' }], declaration: '*', order: ['summary', 'experience', 'education', 'skills', 'languages', 'personal', 'declaration'] }],
    ['हिंदी', 'ड्राइवर का बायोडाटा', { lang: 'hi', name: '[आपका नाम]', headline: 'ड्राइवर', phone: '[मोबाइल नंबर]', email: '', location: '[शहर]', summary: '[कितने] साल से बिना किसी बड़ी दुर्घटना के गाड़ी चला रहा/रही हूँ।', experience: [{ role: 'ड्राइवर', org: '[कंपनी या परिवार]', period: '[कब से कब तक]', detail: '[गाड़ी का नाम] रोज़ [शहर] में चलाई\nतेल, टायर और ब्रेक की रोज़ जाँच\nसमय पर और सुरक्षित पहुँचाना' }], education: [{ qualification: 'कक्षा 10', org: '[स्कूल]', period: '[साल]', detail: '' }], skills: 'लाइसेंस: [प्रकार], हाईवे और शहर, रास्तों की जानकारी, छोटी मरम्मत', languages: [{ name: 'हिंदी', level: 'बहुत अच्छी' }], personal: [{ name: 'जन्म तिथि', level: '[दिन-महीना-साल]' }, { name: 'पता', level: '[पूरा पता]' }], declaration: '*', order: ['summary', 'skills', 'experience', 'education', 'languages', 'personal', 'declaration'] }],
    ['हिंदी', 'विवाह बायोडाटा', { lang: 'hi', wed: true, name: '[नाम]', headline: '', phone: '', email: '', location: '', personal: [['जन्म तिथि और समय', '[तिथि, समय]'], ['जन्म स्थान', '[शहर]'], ['कद', '[कद]'], ['धर्म और समुदाय', '[लिखना चाहें तो]'], ['शिक्षा', '[पढ़ाई]'], ['काम', '[पद, कंपनी]']], extra: 'पिता: [नाम, काम]\nमाता: [नाम, काम]\nभाई-बहन: [जानकारी]', references: [{ title: '[संपर्क के लिए नाम]', org: '[रिश्ता]', period: '', detail: '[मोबाइल नंबर]\n[पता]' }], titles: { extra: 'परिवार', references: 'संपर्क' }, order: ['personal', 'extra', 'references'] }],
    ['తెలుగు', 'తెలుగులో బయోడేటా', { lang: 'te', name: '[మీ పేరు]', headline: '[దరఖాస్తు చేసే ఉద్యోగం]', phone: '[మొబైల్ నంబర్]', email: '[ఈమెయిల్]', location: '[ఊరు, జిల్లా]', summary: 'కష్టపడి పని చేస్తాను, సమయానికి వస్తాను. [ఎన్ని] సంవత్సరాల అనుభవం ఉంది.', experience: [{ role: '[ఉద్యోగం]', org: '[కంపెనీ, ఊరు]', period: '[ఎప్పటి నుండి ఎప్పటి వరకు]', detail: '[మీరు చేసిన పని]\n[మీరు సాధించినది]\nఅందరితో కలిసి పని చేశాను' }], education: [{ qualification: 'ఇంటర్మీడియట్', org: '[కాలేజీ]', period: '[సంవత్సరం]', detail: '' }, { qualification: '10వ తరగతి', org: '[స్కూల్]', period: '[సంవత్సరం]', detail: '' }], skills: 'కంప్యూటర్, కస్టమర్ సేవ, లెక్కలు, టీమ్ వర్క్', languages: [{ name: 'తెలుగు', level: 'చాలా బాగా' }, { name: 'ఇంగ్లీష్', level: 'కొంత వరకు' }], personal: [{ name: 'పుట్టిన తేదీ', level: '[తేదీ-నెల-సంవత్సరం]' }, { name: 'తండ్రి పేరు', level: '[పేరు]' }, { name: 'చిరునామా', level: '[పూర్తి చిరునామా]' }], declaration: '*', order: ['summary', 'experience', 'education', 'skills', 'languages', 'personal', 'declaration'] }],
    ['తెలుగు', 'డ్రైవర్ బయోడేటా', { lang: 'te', name: '[మీ పేరు]', headline: 'డ్రైవర్', phone: '[మొబైల్ నంబర్]', email: '', location: '[ఊరు]', summary: '[ఎన్ని] సంవత్సరాలుగా పెద్ద ప్రమాదం లేకుండా వాహనం నడుపుతున్నాను.', experience: [{ role: 'డ్రైవర్', org: '[కంపెనీ లేదా కుటుంబం]', period: '[ఎప్పటి నుండి ఎప్పటి వరకు]', detail: 'రోజూ [ఊరు]లో [వాహనం] నడిపాను\nప్రతి ఉదయం ఆయిల్, టైర్లు, బ్రేకులు చూసుకున్నాను\nసమయానికి, సురక్షితంగా చేర్చాను' }], education: [{ qualification: '10వ తరగతి', org: '[స్కూల్]', period: '[సంవత్సరం]', detail: '' }], skills: 'లైసెన్స్: [రకం], హైవే మరియు నగరం, దారులు తెలుసు, చిన్న రిపేర్లు', languages: [{ name: 'తెలుగు', level: 'చాలా బాగా' }, { name: 'హిందీ', level: 'కొంత వరకు' }], personal: [{ name: 'పుట్టిన తేదీ', level: '[తేదీ-నెల-సంవత్సరం]' }, { name: 'చిరునామా', level: '[పూర్తి చిరునామా]' }], declaration: '*', order: ['summary', 'skills', 'experience', 'education', 'languages', 'personal', 'declaration'] }],
    ['తెలుగు', 'పెళ్లి బయోడేటా', { lang: 'te', wed: true, name: '[పేరు]', headline: '', phone: '', email: '', location: '', personal: [['పుట్టిన తేదీ, సమయం', '[తేదీ, సమయం]'], ['పుట్టిన ఊరు', '[ఊరు]'], ['ఎత్తు', '[ఎత్తు]'], ['మతం, కులం', '[రాయాలనుకుంటే]'], ['చదువు', '[చదువు]'], ['ఉద్యోగం', '[ఉద్యోగం, కంపెనీ]']], extra: 'తండ్రి: [పేరు, పని]\nతల్లి: [పేరు, పని]\nఅన్నదమ్ములు, అక్కచెల్లెళ్లు: [వివరాలు]', references: [{ title: '[సంప్రదించాల్సిన వారి పేరు]', org: '[బంధుత్వం]', period: '', detail: '[మొబైల్ నంబర్]\n[చిరునామా]' }], titles: { extra: 'కుటుంబం', references: 'సంప్రదించండి' }, order: ['personal', 'extra', 'references'] }]
  ],

  LOOKS: {
    'Any job: quiet': 'Harbour,Linen,Quarry,Orchard,Meadow,Slate,Birch,Canyon,Pebble,Reed,Willow,Chalk,Fern,Dune,Moss,Ivory,Cedar,Lagoon,Prairie,Heather,Sand,Olive grove,Mist,Paper,Quiet blue,Evening,Plain ink',
    'Any job: modern': 'Metro,Signal,Northline,Studio,Grid,Atlas,Vector,Cadence,Frame,Orbit,Column,Relay,Compass,Beacon,Circuit,Summit,Transit,Lighthouse,Runway,Index,Axis,Blueprint,Workshop,Timeline,Bridge,Skyline,Harvest',
    'Any job: bold': 'Poster,Ember,Marigold,Monsoon,Festival,Carnival,Crimson,Peacock,Sapphire,Rosewood,Copper,Indigo,Turmeric,Spice,Velvet,Headline,Spotlight,Parade,Ink block,Bazaar,Comet,Lotus,Kite,Drum,Mango,Rangoli,Monument'
  },

  /* What each kind of design may be made of. */
  MOODS: {
    calm: { lay: ['one', 'rail', 'right', 'one', 'left', 'one', 'fillr'], head: ['left', 'center', 'rules', 'split', 'line', 'frame', 'mono'], hd: ['rule', 'caps', 'mid', 'over', 'plain', 'bar', 'short'], en: ['right', 'under', 'left', 'right'], sk: ['text', 'cols', 'text', 'chips'], col: ['navy', 'black', 'steel', 'forest', 'teal', 'brown', 'plum'],
      font: [['calibri', 'cambria'], ['garamond', 'garamond'], ['calibri', 'calibri'], ['georgia', 'georgia'], ['opensans', 'merriweather'], ['cambria', 'cambria'], ['lato', 'baskerville'], ['crimson', 'cinzel'], ['opensans', 'opensans'], ['lora', 'lora'], ['roboto', 'slab']] },
    modern: { lay: ['fill', 'right', 'one', 'fillr', 'left', 'card', 'rail', 'fill'], head: ['side', 'split', 'two', 'mono', 'tint', 'band', 'line', 'left', 'wave'], hd: ['icon', 'bar', 'tint', 'short', 'plain', 'caps', 'over', 'rule'], en: ['time', 'right', 'under', 'left'], sk: ['soft', 'chips', 'cols', 'soft'], col: ['teal', 'blue', 'steel', 'navy', 'purple', 'forest', 'rust', 'olive'],
      font: [['opensans', 'montserrat'], ['lato', 'lato'], ['roboto', 'roboto'], ['nunito', 'nunito'], ['calibri', 'raleway'], ['poppins', 'poppins'], ['opensans', 'josefin'], ['quicksand', 'quicksand'], ['lato', 'poppins'], ['roboto', 'oswald'], ['montserrat', 'montserrat']] },
    bold: { lay: ['fill', 'card', 'fillr', 'one', 'right', 'left', 'fill'], head: ['band', 'side', 'corner', 'wave', 'bandc', 'two', 'tint', 'side', 'mono'], hd: ['fill', 'tint', 'icon', 'short', 'plain', 'mid', 'bar'], en: ['time', 'under', 'right', 'left'], sk: ['chips', 'soft', 'cols'], col: ['rose', 'purple', 'rust', 'teal', 'gold', 'red', 'plum', 'blue', 'forest'],
      font: [['lato', 'bebas'], ['opensans', 'playfair'], ['poppins', 'poppins'], ['nunito', 'fredoka'], ['roboto', 'oswald'], ['calibri', 'cinzel'], ['lato', 'josefin'], ['montserrat', 'montserrat'], ['opensans', 'slab'], ['raleway', 'raleway'], ['quicksand', 'lora']] }
  },
  MOOD: { 'Office and admin': 'calm', 'Sales and shops': 'modern', 'Money and accounts': 'calm', Computers: 'modern', Engineering: 'modern', Health: 'calm', Teaching: 'modern', 'Hotel, food and travel': 'bold', 'Trades and repair': 'modern', 'Driving and delivery': 'modern', 'Creative and media': 'bold', 'Law and public service': 'calm', 'Factory and stores': 'modern', 'Home, farm and other work': 'bold', Managers: 'calm', 'First job and studies': 'modern', Situations: 'calm', 'Kinds of resume': 'calm', Biodata: 'calm', 'हिंदी': 'modern', 'తెలుగు': 'modern', 'Any job: quiet': 'calm', 'Any job: modern': 'modern', 'Any job: bold': 'bold' },
  /* Designs that a certain template must have, whatever its turn brings. */
  FIXED: { 'For online forms': { lay: 'one', head: 'left', hd: 'rule', en: 'under', sk: 'text', font: 'calibri', top: 'calibri', col: 'black', photo: false }, 'US resume, Letter paper': { photo: false }, 'Marriage biodata': { lay: 'one', head: 'frame', col: 'rose', photo: true }, 'विवाह बायोडाटा': { lay: 'one', head: 'rules', col: 'red', photo: true }, 'పెళ్లి బయోడేటా': { lay: 'card', head: 'center', col: 'plum', photo: true }, 'Biodata with photo': { photo: true }, 'Skills first': { sk: 'cols' } },

  /** One of each kind in turn, never the same five choices twice. */
  mint(seen, mood, n, fixed = {}) {
    const M = this.MOODS[mood];
    for (let j = 0; ; j++) {
      const i = n + j * 7, at = (k, m, s) => M[k][(i * m + Math.floor(i / M[k].length) * s + j) % M[k].length];
      const d = { lay: at('lay', 1, 1), head: at('head', 1, 2), hd: at('hd', 1, 3), en: at('en', 1, 1), sk: at('sk', 1, 1), col: at('col', 1, 2), ...fixed }, f = M.font[(i * 3 + Math.floor(i / 11)) % M.font.length]; if (!fixed.font) [d.font, d.top] = f;
      const filled = d.lay.startsWith('fill');
      if (d.head === 'side' && !filled) d.head = fixed.lay ? 'tint' : 'band';
      if (filled && ['split', 'rules', 'frame', 'corner', 'wave', 'line'].includes(d.head)) d.head = 'side';
      if (filled && d.head === 'side' && d.hd === 'fill') d.hd = 'tint';
      if (d.lay === 'rail' && ['mid', 'fill', 'tint', 'over', 'rule'].includes(d.hd)) d.hd = ['caps', 'plain', 'short', 'icon', 'bar'][i % 5];
      if (d.lay === 'rail' && d.en === 'left') d.en = 'right';
      if (['left', 'right', 'fill', 'fillr'].includes(d.lay) && d.en === 'left') d.en = i % 2 ? 'time' : 'right';
      const key = [d.lay, d.head, d.hd, d.en, d.sk].join(); if (seen.has(key) && j < 4000) continue;
      seen.add(key); d.photo = fixed.photo ?? (mood === 'calm' ? i % 5 === 1 : i % 2 === 0); d.mono = d.head === 'side' && !d.photo; d.icons = i % 3 !== 0; d.shape = ['round', 'soft', 'round', 'square'][i % 4]; return d;
    }
  },

  /** Everything, once. */
  all() {
    if (this.list) return this.list;
    const out = [], seen = new Set(), slug = s => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    Cv.DESIGNS.length = 0; Cv.byId = null;
    Cv.DESIGNS.push({ id: 'cv-plain', name: 'Plain', lay: 'one', head: 'left', hd: 'rule', en: 'right', sk: 'text', font: 'calibri', top: 'calibri', col: 'teal', shape: 'round', icons: false }); seen.add('one,left,rule,right,text');
    const turn = {}, put = (name, shelf, make, extra = {}) => { const mood = this.MOOD[shelf] || 'modern', n = turn[mood] = (turn[mood] ?? -1) + 1, id = `cv${out.length + 1}`; Cv.DESIGNS.push({ id, name, ...this.mint(seen, mood, n, this.FIXED[name]) }); out.push({ id, name, shelf, make, words: `${name} ${shelf} ${extra.words || ''}`.toLowerCase(), lang: extra.lang || 'en' }); };
    for (const j of CvJobs.LIST) put(j.job, j.shelf, () => this.job(j), { words: `${j.skills} ${j.course}` });
    let shelf = '';
    for (const line of this.CASES.split('\n')) { const s = line.trim(); if (!s) continue; if (s[0] === '#') { shelf = s.slice(2); continue; } const p = s.split('|').map(x => x.trim()); put(p[0], shelf, () => this.case(p), { words: `${p[1]} fresher biodata cv` }); }
    for (const [sh, name, d] of this.LOCAL) put(name, sh, () => this.local(d), { lang: d.lang, words: `${d.lang === 'hi' ? 'hindi' : 'telugu'} biodata ${d.wed ? 'marriage wedding' : 'resume job'}` });
    for (const [sh, names] of Object.entries(this.LOOKS)) for (const n of names.split(',')) put(n, sh, () => this.job({ job: '[Your job]', course: '[Course]', org: '[Company]', about: '[Years] years of experience in [Field]. Known for [Strength] and for finishing what I start.', skills: '[Skill 1], [Skill 2], [Skill 3], [Skill 4], [Skill 5], [Skill 6]', points: ['[The most important thing you did]', '[Something you made better, with a number]', '[Who you worked with or led]', '[A tool or method you used]'] }), { words: 'any job professional simple' });
    return this.list = out;
  },
  /** The same ones in Hindi or Telugu, once their words are here. */
  tongues: {},
  in(lang) {
    const map = lang === 'en' ? null : Words.has('resume', lang); if (!map) return this.all();
    return this.tongues[lang] ||= this.all().filter(t => t.lang === 'en' || t.lang === lang).map(t => t.lang === lang ? t : {
      ...t, en: t.name, name: /^Any job/.test(t.shelf) ? t.name : Words.say(map, t.name), base: t.shelf, shelf: Words.say(map, t.shelf), lang, words: `${t.name} ${t.words}`, make: () => this.tongue(t.make(), lang, map)
    });
  },
  /** A resume's words in another language. What a person would write themselves is never touched: this is for templates. */
  tongue(cv, lang, map) {
    // "[Hospital], [City]": each blank by itself, named after the place when it is one.
    const blank = b => { const n = map.get(b) || (map.has(b.slice(1, -1)) ? `[${map.get(b.slice(1, -1))}]` : ''); return n || Words.say(map, b); };
    const say = s => map.has(s) ? map.get(s) : /^\[[^\]]+\](, \[[^\]]+\])*$/.test(s) ? s.split(/, (?=\[)/).map(blank).join(', ') : Words.say(map, s);
    const lines = s => !s ? s : map.has(s) ? map.get(s) : s.split('\n').map(say).join('\n');
    const tags = s => s.split('\n').map(l => { const m = /^([^,:]{2,34}):\s*(.+)$/.exec(l), list = x => x.split(',').map(y => say(y.trim())).join(', '); return m ? `${say(m[1])}: ${list(m[2])}` : list(l); }).join('\n');
    const out = { ...cv, lang };
    for (const [k, v] of Object.entries(cv)) {
      if (['v', 'design', 'look', 'lang', 'paper', 'photo', 'links', 'order', 'declaration'].includes(k)) continue;
      if (k === 'skills') out[k] = v && tags(v);
      else if (typeof v === 'string') out[k] = lines(v.replace(/\\n/g, '\n'));
      else if (Array.isArray(v)) out[k] = v.map(e => Object.fromEntries(Object.entries(e).map(([f, x]) => [f, typeof x === 'string' ? lines(x) : x])));
      else if (k === 'titles') out[k] = Object.fromEntries(Object.entries(v).map(([f, x]) => [f, lines(x)]));
    }
    if (cv.declaration) out.declaration = Cv.DECLARE[Cv.LANG[lang]];
    return out;
  },
  get(id) { return this.all().find(t => t.id === id); },
  /** Every shelf, in the order people look for them. */
  shelves() { const have = [...new Set(this.all().map(t => t.shelf))]; return have; },

  base() { return { name: '[Your name]', phone: '[Phone]', email: '[Email]', location: '[City]' }; },
  job(j) {
    const who = /^\[/.test(j.org) ? j.org : `[${j.org}]`;
    return { ...Cv.empty(), ...this.base(), headline: j.job, summary: j.about, skills: j.skills,
      experience: [{ role: j.job, org: `${who}, [City]`, period: '[Start] – Now', detail: j.points.join('\n') }, { role: '[Earlier job]', org: '[Company], [City]', period: '[Start] – [End]', detail: '[What you did there]\n[What went well]' }],
      education: [{ qualification: j.course, org: '[College or board]', period: '[Year]', detail: '' }, { qualification: /^Class|course|licence|certificate/i.test(j.course) ? 'Class 10' : 'Class 12', org: '[School and board]', period: '[Year]', detail: '' }],
      certificates: [{ title: '[Certificate or licence]', org: '[Given by]', period: '[Year]', detail: '' }], languages: [{ name: 'English', level: 'Good' }, { name: 'Hindi', level: 'Very good' }, { name: '[Language]', level: '[How well]' }],
      order: ['summary', 'experience', 'education', 'skills', 'certificates', 'languages'] };
  },
  /** An example of every part, for the pages made for a situation. */
  sample() {
    return {
      experience: [{ role: '[Job]', org: '[Company], [City]', period: '[Start] – [End]', detail: '[The most important thing you did]\n[Something you made better, with a number]\n[Who you worked with or led]' }, { role: '[Earlier job]', org: '[Company], [City]', period: '[Start] – [End]', detail: '[What you did there]' }],
      education: [{ qualification: '[Course]', org: '[College and university]', period: '[Year]', detail: '[Marks or grade]' }, { qualification: 'Class 12', org: '[School and board]', period: '[Year]', detail: '[Marks]' }, { qualification: 'Class 10', org: '[School and board]', period: '[Year]', detail: '[Marks]' }],
      projects: [{ title: '[Project]', org: '[For whom, or a link]', period: '[Year]', detail: 'Built [what it does]\nUsed [tools or methods]\nThe result: [what changed]' }, { title: '[Second project]', org: '[For whom, or a link]', period: '[Year]', detail: '[What you did, in one line]' }],
      certificates: [{ title: '[Certificate]', org: '[Given by]', period: '[Year]', detail: '' }, { title: '[Second certificate]', org: '[Given by]', period: '[Year]', detail: '' }],
      courses: [{ title: '[Training]', org: '[Given by]', period: '[Days or months]', detail: '[What it covered]' }], awards: [{ title: '[Award or prize]', org: '[Given by]', period: '[Year]', detail: '[What it was for]' }],
      volunteering: [{ title: '[What you did]', org: '[With whom]', period: '[When]', detail: '[Whom it helped]' }], publications: [{ title: '[Title of the paper or book]', org: '[Journal or publisher]', period: '[Year]', detail: '[Authors]' }],
      languages: [{ name: 'English', level: 'Good' }, { name: 'Hindi', level: 'Very good' }, { name: '[Language]', level: '[How well]' }], interests: 'Reading, Cricket, [Interest]',
      personal: [{ name: 'Date of birth', level: '[Date]' }, { name: 'Nationality', level: 'Indian' }, { name: 'Father’s name', level: '[Name]' }, { name: 'Address', level: '[Full address]' }], references: [{ title: '[Name]', org: '[Position, company]', period: '', detail: '[Phone], [email]' }], extra: '[Anything the notice asks for]', declaration: Cv.DECLARE[0]
    };
  },
  case([name, headline, about, parts, skills, look = '']) {
    const cv = { ...Cv.empty(), ...this.base(), headline, summary: about, skills: skills.replace(/\\n/g, '\n'), order: parts.split(' ') }, s = this.sample();
    for (const k of cv.order) if (s[k]) cv[k] = s[k];
    for (const [k, v] of look.split(',').map(x => x.trim().split('='))) if (k === 'paper') cv.paper = v; else if (k === 'gap' || k === 'size') cv.look[k] = v;
    if (name === 'Gulf job CV') cv.personal = [['Date of birth', '[Date]'], ['Nationality', 'Indian'], ['Passport valid until', '[Date]'], ['Visa', '[Visa status]'], ['Driving licence', '[Country and class]'], ['Can join', '[Days]']].map(([name, level]) => ({ name, level }));
    if (look === 'set=wed') { Object.assign(cv, { name: '[Name]', phone: '', email: '', location: '', skills: '' }); cv.personal = [['Date and time of birth', '[Date, time]'], ['Place of birth', '[City]'], ['Height', '[Height]'], ['Religion and community', '[If you wish to say]'], ['Education', '[Studies]'], ['Work', '[Job, company]']].map(([name, level]) => ({ name, level })); cv.education = []; cv.experience = []; cv.extra = 'Father: [Name, work]\nMother: [Name, work]\nBrothers and sisters: [Details]'; cv.references = [{ title: '[Whom to contact]', org: '[Relation]', period: '', detail: '[Phone]\n[Address]' }]; cv.titles = { extra: 'Family', references: 'Contact' }; cv.order = ['personal', 'extra', 'references']; }
    return cv;
  },
  local(d) { const { wed, ...x } = structuredClone(d), cv = { ...Cv.empty(), experience: [], education: [], ...x }; if (Array.isArray(cv.personal[0])) cv.personal = cv.personal.map(([name, level]) => ({ name, level })); if (cv.declaration === '*') cv.declaration = Cv.DECLARE[Cv.LANG[cv.lang]]; return cv; },

  /** A new resume from a template: its words, its design. */
  make(t) { return Cv.read({ ...t.make(), design: t.id, v: 2 }); },
  /** The template's design around words somebody already has. */
  wear(t, cv) { return { ...cv, design: t.id, look: {} }; }
};
CvLib.all();
