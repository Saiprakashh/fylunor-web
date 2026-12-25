/* Fylunor — invoices, quotations, receipts and the papers around them, as pages.
 *
 * The sums are here too. Rates and tax are what the person types: Fylunor adds
 * them up and never says which tax is due, because it cannot know. A wrong rate
 * on a bill is the seller's to answer for, so none is filled in for them.
 */
const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SAR', 'QAR', 'KWD', 'OMR', 'BHD', 'SGD', 'MYR', 'AUD', 'CAD', 'NZD', 'JPY', 'CNY', 'LKR', 'NPR', 'BDT', 'PKR', 'ZAR', 'CHF'];

function money(amount, currency) {
  const n = Number(amount) || 0;
  try { return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(n); } catch { return `${currency} ${n.toFixed(2)}`; }
}

const Bill = {
  /* kind: [title in three languages], start of its number, name of its second date, what else is special.
     off: no prices. in: a line that says money was received. */
  KINDS: {
    invoice:  { t: ['Invoice', 'इनवॉइस', 'ఇన్వాయిస్'], no: 'INV', due: 'due' },
    tax:      { t: ['Tax Invoice', 'टैक्स इनवॉइस', 'టాక్స్ ఇన్వాయిస్'], no: 'INV', due: 'due' },
    supply:   { t: ['Bill of Supply', 'बिल ऑफ़ सप्लाई', 'బిల్ ఆఫ్ సప్లై'], no: 'BOS', due: 'due' },
    cash:     { t: ['Cash Memo', 'कैश मेमो', 'క్యాష్ మెమో'], no: 'CM', due: '' },
    proforma: { t: ['Proforma Invoice', 'प्रोफ़ॉर्मा इनवॉइस', 'ప్రొఫార్మా ఇన్వాయిస్'], no: 'PI', due: 'valid' },
    quote:    { t: ['Quotation', 'कोटेशन', 'కొటేషన్'], no: 'QT', due: 'valid' },
    estimate: { t: ['Estimate', 'अनुमानित बिल', 'అంచనా బిల్లు'], no: 'EST', due: 'valid' },
    receipt:  { t: ['Payment Receipt', 'भुगतान रसीद', 'చెల్లింపు రసీదు'], no: 'RCT', due: '', in: true },
    advance:  { t: ['Advance Receipt', 'अग्रिम रसीद', 'అడ్వాన్స్ రసీదు'], no: 'ADV', due: '', in: true },
    rent:     { t: ['Rent Receipt', 'किराया रसीद', 'అద్దె రసీదు'], no: 'RENT', due: '', in: true },
    donation: { t: ['Donation Receipt', 'दान रसीद', 'విరాళం రసీదు'], no: 'DON', due: '', in: true },
    fee:      { t: ['Fee Receipt', 'फ़ीस रसीद', 'ఫీజు రసీదు'], no: 'FEE', due: '', in: true },
    deposit:  { t: ['Deposit Receipt', 'जमा रसीद', 'డిపాజిట్ రసీదు'], no: 'DEP', due: '', in: true },
    credit:   { t: ['Credit Note', 'क्रेडिट नोट', 'క్రెడిట్ నోట్'], no: 'CN', due: '', ref: true },
    debit:    { t: ['Debit Note', 'डेबिट नोट', 'డెబిట్ నోట్'], no: 'DN', due: '', ref: true },
    order:    { t: ['Purchase Order', 'खरीद आदेश', 'కొనుగోలు ఆర్డర్'], no: 'PO', due: 'needed', to: 'supplier' },
    work:     { t: ['Work Order', 'कार्य आदेश', 'వర్క్ ఆర్డర్'], no: 'WO', due: 'needed' },
    job:      { t: ['Job Card', 'जॉब कार्ड', 'జాబ్ కార్డ్'], no: 'JOB', due: 'needed' },
    challan:  { t: ['Delivery Challan', 'डिलीवरी चालान', 'డెలివరీ చలాన్'], no: 'DC', due: '', off: true },
    packing:  { t: ['Packing List', 'पैकिंग सूची', 'ప్యాకింగ్ జాబితా'], no: 'PL', due: '', off: true },
    export:   { t: ['Export Invoice', 'निर्यात इनवॉइस', 'ఎగుమతి ఇన్వాయిస్'], no: 'EXP', due: 'due' },
    timesheet:{ t: ['Invoice for Hours', 'घंटों का इनवॉइस', 'గంటల ఇన్వాయిస్'], no: 'HRS', due: 'due' },
    statement:{ t: ['Statement of Account', 'खाता विवरण', 'ఖాతా వివరాలు'], no: 'SOA', due: 'due' },
    booking:  { t: ['Booking Confirmation', 'बुकिंग की पुष्टि', 'బుకింగ్ నిర్ధారణ'], no: 'BK', due: 'service' }
  },
  W: {
    from: ['From', 'प्रेषक', 'పంపినవారు'], to: ['Bill to', 'ग्राहक', 'కస్టమర్'], supplier: ['Supplier', 'सप्लायर', 'సరఫరాదారు'], ship: ['Deliver to', 'डिलीवरी का पता', 'డెలివరీ చిరునామా'], number: ['Number', 'नंबर', 'నంబర్'], issued: ['Date', 'दिनांक', 'తేదీ'],
    due: ['Pay by', 'भुगतान की अंतिम तिथि', 'చెల్లించాల్సిన తేదీ'], valid: ['Valid until', 'मान्य तिथि', 'చెల్లుబాటు తేదీ'], needed: ['Needed by', 'कब तक चाहिए', 'కావాల్సిన తేదీ'], service: ['Date of service', 'सेवा की तिथि', 'సేవ తేదీ'], po: ['Order number', 'ऑर्डर नंबर', 'ఆర్డర్ నంబర్'], ref: ['Against bill', 'मूल बिल', 'అసలు బిల్లు'], place: ['Place of supply', 'सप्लाई का स्थान', 'సరఫరా స్థలం'],
    item: ['Item', 'विवरण', 'వివరాలు'], hsn: ['HSN/SAC', 'HSN/SAC', 'HSN/SAC'], qty: ['Qty', 'मात्रा', 'పరిమాణం'], rate: ['Rate', 'दर', 'ధర'], disc: ['Less', 'छूट', 'తగ్గింపు'], tax: ['Tax', 'टैक्स', 'పన్ను'], amount: ['Amount', 'राशि', 'మొత్తం'],
    subtotal: ['Subtotal', 'उप-योग', 'ఉప మొత్తం'], discount: ['Discount', 'छूट', 'తగ్గింపు'], round: ['Rounded', 'पूर्णांक', 'రౌండ్ ఆఫ్'], total: ['Total', 'कुल', 'మొత్తం'], paid: ['Paid', 'भुगतान हुआ', 'చెల్లించినది'], left: ['To pay', 'बाकी राशि', 'చెల్లించాల్సినది'], incl: ['Tax inside the price', 'कीमत में शामिल टैक्स', 'ధరలో ఉన్న పన్ను'],
    words: ['In words', 'शब्दों में', 'అక్షరాలలో'], pay: ['How to pay', 'भुगतान कैसे करें', 'ఎలా చెల్లించాలి'], scan: ['Scan to pay', 'स्कैन करके भुगतान करें', 'స్కాన్ చేసి చెల్లించండి'], notes: ['Notes', 'नोट', 'గమనిక'], terms: ['Terms', 'शर्तें', 'షరతులు'], sign: ['Signature', 'हस्ताक्षर', 'సంతకం'], for: ['For', 'वास्ते', 'తరఫున'], tel: ['Phone', 'फ़ोन', 'ఫోన్'],
    got: ['Received with thanks from', 'प्राप्त हुए, धन्यवाद सहित:', 'కృతజ్ఞతలతో అందుకున్నాము:'], sum: ['the sum of', 'राशि', 'మొత్తం'], page: ['Page', 'पृष्ठ', 'పేజీ'], stamp: { paid: ['PAID', 'भुगतान हो गया', 'చెల్లించబడింది'], draft: ['DRAFT', 'ड्राफ़्ट', 'డ్రాఫ్ట్'], late: ['OVERDUE', 'भुगतान बाकी', 'బాకీ'], void: ['CANCELLED', 'रद्द', 'రద్దు'] }
  },
  /* What a bill in Hindi or Telugu prints for a unit. kg, g and km are written the same way in all three. */
  MEASURE: { pcs: ['नग', 'పీసులు'], nos: ['नग', 'నంబర్లు'], litre: ['लीटर', 'లీటర్లు'], metre: ['मीटर', 'మీటర్లు'], 'sq ft': ['वर्ग फुट', 'చ.అ.'], box: ['डिब्बे', 'పెట్టెలు'], bag: ['बोरी', 'బస్తాలు'], set: ['सेट', 'సెట్లు'], pair: ['जोड़ी', 'జతలు'], hour: ['घंटे', 'గంటలు'], day: ['दिन', 'రోజులు'], month: ['महीने', 'నెలలు'], trip: ['फेरे', 'ట్రిప్పులు'], visit: ['विज़िट', 'విజిట్లు'], plate: ['प्लेट', 'ప్లేట్లు'], person: ['व्यक्ति', 'మంది'], night: ['रात', 'రాత్రులు'], page: ['पेज', 'పేజీలు'], session: ['सेशन', 'సెషన్లు'] },
  unit(b, u) { return this.MEASURE[u]?.[{ hi: 0, te: 1 }[b.lang]] || u || ''; },
  UNITS: ['', 'pcs', 'nos', 'kg', 'g', 'litre', 'metre', 'sq ft', 'box', 'bag', 'set', 'pair', 'hour', 'day', 'month', 'trip', 'km', 'visit', 'plate', 'person', 'night', 'page', 'session'],
  MODES: { none: 'No tax', one: 'One rate for the bill', split: 'CGST and SGST, half each', igst: 'IGST', line: 'A rate on each line', lineigst: 'A rate on each line, as IGST' },

  w(b, k) { const v = this.W[k]; return v[{ en: 0, hi: 1, te: 2 }[b.lang] || 0]; },
  title(b) { return String(b.title || '').trim() || this.kind(b).t[{ en: 0, hi: 1, te: 2 }[b.lang] || 0]; },
  kind(b) { return this.KINDS[b.kind] || this.KINDS.invoice; },
  line() { return { description: '', note: '', hsn: '', qty: 1, unit: '', rate: '', disc: '', tax: '' }; },
  day(n = 0) { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; },
  empty() {
    return { v: 2, kind: 'invoice', design: 'bl-plain', look: {}, lang: 'en', paper: 'a4', title: '', copy: '', number: 'INV-001', issued: this.day(), due: this.day(30), currency: 'INR', po: '', ref: '', place: '', status: '',
      from: { name: '', email: '', phone: '', address: '', taxId: '', web: '' }, to: { name: '', email: '', phone: '', address: '', taxId: '' }, ship: '', logo: '', sign: '', signer: '', fields: [],
      items: [this.line()], taxMode: 'one', taxName: 'Tax', taxRate: 0, inclusive: false, discount: 0, percent: false, charges: [], round: false, paid: 0, words: false, upi: '', payment: '', notes: '', terms: '' };
  },
  read(raw) {
    const base = this.empty(); if (!raw) return base; let d; try { d = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return base; } if (!d || typeof d !== 'object') return base;
    const out = { ...base, ...d, from: { ...base.from, ...d.from }, to: { ...base.to, ...d.to } }, str = v => typeof v === 'string' ? v : v === null || v === undefined ? '' : String(v);
    for (const p of ['from', 'to']) for (const k in out[p]) out[p][k] = str(out[p][k]); for (const k of ['number', 'issued', 'due', 'po', 'ref', 'place', 'ship', 'notes', 'terms', 'payment', 'upi', 'title', 'copy', 'signer', 'taxName', 'status']) out[k] = str(out[k]);
    out.items = (Array.isArray(d.items) && d.items.length ? d.items : base.items).map(i => ({ ...this.line(), ...i })); out.charges = (Array.isArray(d.charges) ? d.charges : []).map(c => ({ label: str(c?.label), amount: c?.amount ?? '' })); out.fields = (Array.isArray(d.fields) ? d.fields : []).map(c => ({ label: str(c?.label), value: str(c?.value) }));
    if (d.v !== 2) { out.v = 2; out.exact = true; out.design = 'bl-plain'; out.taxMode = 'one'; if (d.brand?.colour) out.look = { own: d.brand.colour }; if (d.brand?.logo) out.logo = d.brand.logo; }
    for (const k of ['logo', 'sign']) if (!/^data:image\/(png|jpe?g|webp);/i.test(out[k])) out[k] = '';
    if (!this.KINDS[out.kind]) out.kind = 'invoice'; if (!this.MODES[out.taxMode]) out.taxMode = 'one'; if (!CURRENCIES.includes(out.currency)) out.currency = 'INR'; if (!Leaf.PAPERS[out.paper]) out.paper = 'a4'; if (!['en', 'hi', 'te'].includes(out.lang)) out.lang = 'en'; if (!out.look || typeof out.look !== 'object') out.look = {};
    return out;
  },

  /* ================= the sums ================= */
  r2: n => Math.round((n + Number.EPSILON) * 100) / 100,
  /** { subtotal, discount, taxes: [{name, rate, on, tax}], tax, charges, round, total, paid, left, lines } */
  sums(b) {
    /* A bill from before this version may already be with a customer. It was added up without rounding each
       line, so it still is: the paper and the file must go on saying the same amount. */
    if (b.exact && b.taxMode === 'one' && !b.inclusive && !b.percent && !b.items.some(i => Number(i.disc))) {
      const n = v => Number(v) || 0, lines = b.items.map(i => n(i.qty) * n(i.rate)), subtotal = lines.reduce((a, x) => a + x, 0), discount = Math.min(n(b.discount), subtotal), on = subtotal - discount, tax = on * (n(b.taxRate) / 100), charges = (b.charges || []).reduce((a, c) => a + n(c.amount), 0), exact = on + tax + charges, total = b.round ? Math.round(exact) : exact, paid = b.status === 'paid' && !n(b.paid) ? total : n(b.paid);
      return { lines, subtotal, discount, taxes: n(b.taxRate) ? [{ name: !b.taxName || b.taxName === 'Tax' ? this.w(b, 'tax') : b.taxName, rate: n(b.taxRate), on, tax }] : [], tax, charges, round: b.round ? total - exact : 0, total, paid, left: this.r2(total - paid) };
    }
    const N = v => Number(v) || 0, r2 = this.r2, inLine = /^line/.test(b.taxMode), rateOf = i => b.taxMode === 'none' ? 0 : inLine ? N(i.tax) : N(b.taxRate);
    const lines = b.items.map(i => { const full = N(i.qty) * N(i.rate); return r2(full - full * Math.min(100, Math.max(0, N(i.disc))) / 100); }), subtotal = r2(lines.reduce((a, x) => a + x, 0));
    const discount = r2(Math.min(Math.max(0, b.percent ? subtotal * N(b.discount) / 100 : N(b.discount)), Math.max(0, subtotal))), keep = subtotal ? (subtotal - discount) / subtotal : 0, by = new Map();
    b.items.forEach((i, k) => { const r = rateOf(i), v = lines[k] * keep; by.set(r, (by.get(r) || 0) + v); });
    const taxes = []; let tax = 0;
    for (const [rate, v] of [...by].sort((a, c) => a[0] - c[0])) { if (!rate) continue; const on = r2(b.inclusive ? v / (1 + rate / 100) : v), t = r2(b.inclusive ? v - on : v * rate / 100);
      if (b.taxMode === 'split' || b.taxMode === 'line') { const h = r2(t / 2); taxes.push({ name: 'CGST', rate: rate / 2, on, tax: h }, { name: 'SGST', rate: rate / 2, on, tax: h }); tax += h * 2; } else { taxes.push({ name: /igst$/.test(b.taxMode) ? 'IGST' : !b.taxName || b.taxName === 'Tax' ? this.w(b, 'tax') : b.taxName, rate, on, tax: t }); tax += t; } }
    tax = r2(tax); const charges = r2((b.charges || []).reduce((a, c) => a + N(c.amount), 0)), exact = r2(subtotal - discount + (b.inclusive ? 0 : tax) + charges), total = b.round ? Math.round(exact) : exact, paid = r2(b.status === 'paid' && !N(b.paid) ? total : N(b.paid));
    return { lines, subtotal, discount, taxes, tax, charges, round: r2(total - exact), total, paid, left: r2(total - paid) };
  },

  /* ---------- an amount in words ---------- */
  EN: ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'], TENS: ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'],
  HI: 'शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चौवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे'.split(' '),
  TE: 'సున్నా ఒక రెండు మూడు నాలుగు ఐదు ఆరు ఏడు ఎనిమిది తొమ్మిది పది పదకొండు పన్నెండు పదమూడు పద్నాలుగు పదిహేను పదహారు పదిహేడు పద్దెనిమిది పందొమ్మిది'.split(' '), TETENS: ['', '', 'ఇరవై', 'ముప్పై', 'నలభై', 'యాభై', 'అరవై', 'డెబ్బై', 'ఎనభై', 'తొంభై'],
  /** Telugu, as it is said before the name of the money: every number leans on the word after it. `on`: something came before. */
  tel(n, on = false) {
    n = Math.floor(n); if (n === 1 && on) return 'ఒక్క'; if (n < 20) return this.TE[n]; if (n < 100) return this.TETENS[Math.floor(n / 10)] + (n % 10 ? ` ${this.tel(n % 10, true)}` : '');
    if (n < 200) return n === 100 ? 'వంద' : `నూట ${this.tel(n - 100, true)}`;
    for (const [v, one, many] of [[1e7, 'ఒక కోటి', 'కోట్ల'], [1e5, 'ఒక లక్ష', 'లక్షల'], [1000, 'వెయ్యి', 'వేల'], [100, '', 'వందల']]) if (n >= v) { const k = Math.floor(n / v), rest = n % v; return `${k === 1 ? one : `${this.tel(k)} ${many}`}${rest ? ` ${this.tel(rest, true)}` : ''}`; }
    return '';
  },
  say(n, how = 'in') {
    n = Math.floor(n); if (how === 'hi') { if (n < 100) return this.HI[n]; const out = []; for (const [v, w] of [[1e7, 'करोड़'], [1e5, 'लाख'], [1000, 'हज़ार'], [100, 'सौ']]) if (n >= v) { out.push(`${this.say(n / v, 'hi')} ${w}`); n %= v; } if (n) out.push(this.HI[n]); return out.join(' '); }
    if (n < 20) return this.EN[n]; if (n < 100) return this.TENS[Math.floor(n / 10)] + (n % 10 ? `-${this.EN[n % 10]}` : '');
    if (n < 1000) return `${this.EN[Math.floor(n / 100)]} hundred${n % 100 ? ` and ${this.say(n % 100, how)}` : ''}`;
    for (const [v, w] of how === 'in' ? [[1e7, 'crore'], [1e5, 'lakh'], [1000, 'thousand']] : [[1e9, 'billion'], [1e6, 'million'], [1000, 'thousand']]) if (n >= v) { const rest = n % v; return `${this.say(n / v, how)} ${w}${rest ? `${rest < 100 ? ' and' : ''} ${this.say(rest, how)}` : ''}`; }
    return '';
  },
  UNIT: { INR: ['rupees', 'paise'], USD: ['US dollars', 'cents'], EUR: ['euros', 'cents'], GBP: ['pounds', 'pence'], AED: ['dirhams', 'fils'] },
  UNITIN: { hi: { INR: ['रुपये', 'पैसे'], USD: ['अमेरिकी डॉलर', 'सेंट'], EUR: ['यूरो', 'सेंट'], GBP: ['पाउंड', 'पेंस'], AED: ['दिरहम', 'फ़िल्स'] }, te: { INR: ['రూపాయలు', 'పైసలు'], USD: ['అమెరికన్ డాలర్లు', 'సెంట్లు'], EUR: ['యూరోలు', 'సెంట్లు'], GBP: ['పౌండ్లు', 'పెన్స్'], AED: ['దిర్హమ్‌లు', 'ఫిల్స్'] } },
  inWords(n, cur, lang) {
    const minus = n < 0; n = Math.abs(n); const whole = Math.floor(n + 1e-9), part = Math.round((n - whole) * 100);
    if (lang === 'hi' || lang === 'te') {
      const hi = lang === 'hi', [a, b] = this.UNITIN[lang][cur] || [cur, hi ? 'सौवाँ भाग' : 'వందవ వంతు'], say = v => hi ? this.say(v, 'hi') : this.tel(v), one = !hi && whole === 1 && cur === 'INR' ? 'రూపాయి' : a;
      return `${minus ? hi ? 'ऋण ' : 'మైనస్ ' : ''}${say(whole)} ${one}${part ? ` ${say(part)} ${b}` : ''} ${hi ? 'मात्र' : 'మాత్రమే'}`;
    }
    const how = ['INR', 'NPR', 'PKR', 'BDT', 'LKR'].includes(cur) ? 'in' : 'us', [a, b] = this.UNIT[cur] || [cur, ''], s = `${minus ? 'minus ' : ''}${this.say(whole, how)} ${whole === 1 && cur === 'INR' ? 'rupee' : a}${part ? ` and ${this.say(part, how)} ${b || 'hundredths'}` : ''} only`; return s[0].toUpperCase() + s.slice(1);
  },

  /** What a UPI app reads: who, how much, for which bill. */
  upiLink(b) { const s = this.sums(b), id = String(b.upi || '').trim(); if (!/^[\w.-]{2,}@[A-Za-z][\w.-]*$/.test(id) || b.currency !== 'INR' || this.kind(b).off) return ''; const e = encodeURIComponent; return `upi://pay?pa=${id}&pn=${e(b.from.name.replace(/[[\]]/g, '').slice(0, 40))}${s.left > 0 ? `&am=${s.left.toFixed(2)}` : ''}&cu=INR&tn=${e(b.number.slice(0, 30))}`; },
  date(iso, lang) { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(iso || ''); if (!m) return String(iso || ''); try { return new Date(+m[1], m[2] - 1, +m[3]).toLocaleDateString({ hi: 'hi-IN', te: 'te-IN' }[lang] || 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', numberingSystem: 'latn' }); } catch { return iso; } },

  /* ================= the design ================= */
  TOPS: { left: 'Name left, title right', title: 'Large title left', center: 'In the middle', band: 'Colour band', half: 'Half a band', tint: 'Soft band', line: 'Thick line on top', frame: 'Frame round the page', side: 'Coloured column', corner: 'Coloured corner', wave: 'Curve on top', box: 'Title in a box' },
  METAS: { row: 'In a row', list: 'As a list', boxes: 'In boxes', bar: 'On a soft strip' },
  TABLES: { head: 'Colour heading', soft: 'Soft heading', lines: 'Lines only', stripes: 'Stripes', grid: 'Full grid', open: 'Open' },
  SUMS: { fill: 'Colour bar', tint: 'Soft box', line: 'Lines', big: 'Large amount', box: 'In a frame' },
  PARTIES: { plain: 'Plain', boxes: 'In boxes', tint: 'On soft colour', rule: 'Line above' },
  DESIGNS: [],
  design(id) { return (this.byId ||= new Map(this.DESIGNS.map(d => [d.id, d]))).get(id) || this.DESIGNS[0]; },
  dress(b) {
    const d = this.design(b.design), l = b.look || {}, pick = (k, set) => l[k] in set ? l[k] : d[k], c = Leaf.COLOURS[l.col] || Leaf.COLOURS[d.col] || Leaf.COLOURS.teal, own = DocHtml.hex(l.own);
    return { ...d, top: pick('top', this.TOPS), meta: pick('meta', this.METAS), tb: pick('tb', this.TABLES), sum: pick('sum', this.SUMS), pt: pick('pt', this.PARTIES), font: DocHtml.FONTS[l.font] ? l.font : d.font, big: DocHtml.FONTS[l.big] ? l.big : d.big, ink: own || c[1], tint: own ? Cv.mix(own, .1) : c[2], z: (Cv.SIZES[l.size] || Cv.SIZES.m)[1], gap: (Cv.GAPS[l.gap] || Cv.GAPS.normal)[1] };
  },

  /** The Leaf for a bill. */
  page(b, { seen = '', one = false, zoom = 0 } = {}) {
    const d = this.dress(b), K = this.kind(b), T = s => Cv.t(s, seen), w = k => esc(this.w(b, k)), s = this.sums(b), $m = n => esc(money(n, b.currency)), small = b.paper === 'a5', side = d.top === 'side', br = x => T(x).replace(/\n/g, '<br>'), at = k => `data-part="${k}"`;
    const logo = b.logo ? `<img class="lg" src="${esc(b.logo)}" alt="" ${at('logo')}>` : '';
    const taxNo = (v, who) => v ? `<div class="sm" ${at(who)}>${/^\d{2}[A-Z]{5}\d{4}/i.test(v) ? 'GSTIN' : 'Tax no.'}: ${T(v)}</div>` : '';
    const me = `<div class="me" ${at('from')}>${b.from.name ? `<div class="co">${T(b.from.name)}</div>` : ''}${b.from.address ? `<div class="sm">${br(b.from.address)}</div>` : ''}${[b.from.phone, b.from.email, b.from.web].filter(Boolean).length ? `<div class="sm">${[b.from.phone, b.from.email, b.from.web].filter(Boolean).map(T).join('<span class="sp">·</span>')}</div>` : ''}${taxNo(b.from.taxId, 'from')}</div>`;
    const title = `<div class="ti" ${at('kind')}>${T(this.title(b))}${b.copy ? `<small>${T(b.copy)}</small>` : ''}</div>`;
    const facts = [['number', b.number, 'number'], ['issued', this.date(b.issued, b.lang), 'issued'], K.due && b.due && [K.due, this.date(b.due, b.lang), 'due'], b.ref && ['ref', b.ref, 'ref'], b.po && ['po', b.po, 'po'], b.place && ['place', b.place, 'place']].filter(Boolean).map(([k, v, p]) => `<div ${at(p)}><span>${w(k)}</span><b>${T(v)}</b></div>`).concat(b.fields.filter(x => x.label || x.value).map((x, i) => `<div data-part="fields" data-i="${i}"><span>${T(x.label)}</span><b>${T(x.value)}</b></div>`)).join('');
    const meta = facts ? `<div class="mt mt-${d.meta}">${facts}</div>` : '', who = (label, x, part) => `<div class="pt" ${at(part)}><div class="lb">${label}</div>${x}</div>`;
    const them = who(w(K.to || 'to'), `${b.to.name ? `<div class="nm">${T(b.to.name)}</div>` : ''}${b.to.address ? `<div>${br(b.to.address)}</div>` : ''}${[b.to.phone, b.to.email].filter(Boolean).length ? `<div>${[b.to.phone, b.to.email].filter(Boolean).map(T).join(', ')}</div>` : ''}${taxNo(b.to.taxId, 'to')}`, 'to'), ship = b.ship.trim() ? who(w('ship'), `<div>${br(b.ship)}</div>`, 'ship') : '';
    const listed = d.meta === 'list' && !side, people = `<div class="ps ps-${d.pt}">${them}${ship}${listed ? `<div class="pt pt-m">${meta}</div>` : ''}</div>`;
    const stamp = b.status && this.W.stamp[b.status] ? `<div class="stamp st-${b.status}" ${at('status')}>${esc(this.W.stamp[b.status][{ en: 0, hi: 1, te: 2 }[b.lang] || 0])}</div>` : '';
    const first = side ? `<div class="hd">${title}${stamp}</div>${meta}${people}` : `<div class="hd">${d.top === 'title' ? `<div>${title}</div><div class="rt">${logo}${me}</div>` : d.top === 'center' ? `${logo}${me}${title}` : `<div class="lf0">${logo}${me}</div><div class="rt">${title}</div>`}</div><div class="bd">${listed ? '' : meta}${people}${stamp}</div>`;

    /* ---------- the lines ---------- */
    const has = k => b.items.some(i => String(i[k] ?? '').trim() && (k !== 'disc' || Number(i.disc))), cols = [['n', '20u', '#']]; const inLine = /^line/.test(b.taxMode);
    cols.push(['d', 'minmax(0,1fr)', w('item')]); if (has('hsn')) cols.push(['h', '58u', w('hsn')]); cols.push(['q', b.lang === 'te' ? small ? '60u' : '62u' : small ? '46u' : '58u', w('qty')]); if (!K.off) { cols.push(['r', small ? '56u' : '70u', w('rate')]); if (has('disc')) cols.push(['x', '36u', w('disc')]); if (inLine) cols.push(['t', '34u', w('tax')]); cols.push(['a', small ? '66u' : '84u', w('amount')]); }
    const grid = `style="grid-template-columns:${cols.map(c => Leaf.css(c[1])).join(' ')}"`, head = `<div class="tr th" ${grid} data-k>${cols.map(c => `<div class="c-${c[0]}">${c[2]}</div>`).join('')}</div>`, num = v => { const n = Number(v); return v === '' || !Number.isFinite(n) ? T(v) : String(Math.round(n * 1000) / 1000); }, plain = v => { const n = Number(v) || 0; return n.toLocaleString(b.currency === 'INR' ? 'en-IN' : undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
    const used = b.items.map((i, k) => [i, k]).filter(([i]) => i.description || Number(i.rate) || i.note), rows = used.map(([i, k], n) => { const cell = { n: n + 1, d: `<div class="ds">${T(i.description)}</div>${i.note ? `<div class="sm">${br(i.note)}</div>` : ''}`, h: T(i.hsn), q: `${num(i.qty)}${i.unit ? ` ${T(this.unit(b, i.unit))}` : ''}`, r: plain(i.rate), x: Number(i.disc) ? `${num(i.disc)}%` : '', t: Number(i.tax) ? `${num(i.tax)}%` : '', a: plain(s.lines[k]) }; return `<div class="tr${n % 2 ? ' ev' : ''}${n === used.length - 1 ? ' zz' : ''}" ${grid} data-part="items" data-i="${k}"${n === used.length - 1 && !K.off ? ' data-k' : ''}>${cols.map(c => `<div class="c-${c[0]}">${cell[c[0]] ?? ''}</div>`).join('')}</div>`; });

    /* ---------- the end ---------- */
    const row = (l, v, cls = '', p = 'tax') => `<div class="${cls}" ${at(p)}><span>${l}</span><b>${v}</b></div>`, sums = K.off ? '' : `<div class="su su-${d.sum}">${s.discount || s.taxes.length || s.charges || s.round ? row(w('subtotal'), $m(s.subtotal), '', 'items') : ''}${s.discount ? row(`${w('discount')}${b.percent ? ` ${num(b.discount)}%` : ''}`, `− ${$m(s.discount)}`) : ''}${b.inclusive ? '' : s.taxes.map(t => row(`${esc(t.name)} ${num(t.rate)}%${s.taxes.length > 2 ? ` <i>(${plain(t.on)})</i>` : ''}`, $m(t.tax))).join('')}${b.charges.filter(c => Number(c.amount)).map(c => row(T(c.label || 'Extra'), $m(c.amount))).join('')}${s.round ? row(w('round'), $m(s.round)) : ''}${row(w('total'), $m(s.total), 'tt')}${b.inclusive ? s.taxes.map(t => row(`${s.taxes.length < 3 && t.name !== 'CGST' && t.name !== 'SGST' ? w('incl') : esc(t.name)} ${num(t.rate)}%`, $m(t.tax), 'in')).join('') : ''}${s.paid && !K.in ? row(w('paid'), $m(s.paid)) + row(w('left'), $m(s.left), 'lf1') : ''}</div>`;
    const words = b.words && !K.off ? `<div class="wo" ${at('tax')}><div class="lb">${w('words')}</div>${esc(this.inWords(s.total, b.currency, b.lang))}</div>` : '';
    const link = this.upiLink(b), code = link && s.left > 0 && DocQr.make(link), qr = code ? `<div class="qr" ${at('upi')}><svg viewBox="0 0 100 100"><path d="${DocQr.path(code, 100)}"/></svg><div class="sm">${w('scan')}<br>${T(b.upi)}</div></div>` : '';
    const pay = b.payment.trim() || qr ? `<div class="py" ${at('payment')}>${qr}${b.payment.trim() ? `<div><div class="lb">${w('pay')}</div>${br(b.payment)}</div>` : ''}</div>` : '', block = (k, v) => v.trim() ? [`<div class="nt" ${at(k)}${v.length < 700 ? '' : ''}><div class="lb">${w(k)}</div>${br(v)}</div>`] : [];
    const signs = b.sign || b.signer ? `<div class="sg" ${at('sign')}><div class="sr">${b.from.name ? `<div class="sm">${w('for')} ${T(b.from.name)}</div>` : ''}${b.sign ? `<img src="${esc(b.sign)}" alt="">` : '<div class="ro"></div>'}<i class="ln"></i><div class="sm">${T(b.signer) || w('sign')}</div></div></div>` : '';
    const got = K.in ? `<div class="got" ${at('to')}>${w('got')} <b>${T(b.to.name || '')}</b>, ${w('sum')} <b>${$m(s.total)}</b>${b.words ? '' : ` (${esc(this.inWords(s.total, b.currency, b.lang))})`}.</div>` : '';
    const sidePay = side && pay, end = K.off ? '' : `<div class="en"><div class="el">${words}</div>${sums}</div>`, feet = signs || pay && !sidePay ? `<div class="ft" data-low><div class="el">${sidePay ? '' : pay}</div>${signs}</div>` : '';
    const main = [got, head, ...rows, end, ...block('notes', b.notes), ...block('terms', b.terms), feet].filter(Boolean);
    const deco = { corner: '<svg class="co0" viewBox="0 0 100 100" preserveAspectRatio="none"><path class="c2" d="M0 0H78L0 100Z"/><path class="c1" d="M0 0H52L0 66Z"/></svg>', wave: '<svg class="wv" viewBox="0 0 600 40" preserveAspectRatio="none"><path class="c2" d="M0 0H600V22C480 44 380 2 220 24C120 38 50 34 0 26Z"/><path class="c1" d="M0 0H600V12C470 34 370 -6 210 15C110 28 50 24 0 16Z"/></svg>', line: '<i class="tl"></i>', frame: '<i class="fr0"></i>', side: '<i class="sb"></i>' }, low = { corner: '<svg class="co0 lo" viewBox="0 0 100 100" preserveAspectRatio="none"><path class="c2" d="M100 100H22L100 0Z"/><path class="c1" d="M100 100H48L100 34Z"/></svg>', wave: '<svg class="wv lo" viewBox="0 0 600 40" preserveAspectRatio="none"><path class="c2" d="M0 40H600V14C480 -4 380 38 220 16C120 2 50 6 0 14Z"/><path class="c1" d="M0 40H600V28C470 6 370 46 210 25C110 12 50 16 0 24Z"/></svg>', band: '<i class="bb"></i>', half: '<i class="bb h"></i>', tint: '<i class="bb s"></i>', line: '<i class="bb s"></i>' };
    const W = Leaf.PAPERS[b.paper][1], mx = small ? 26 : d.top === 'frame' ? 42 : 40;
    return {
      paper: b.paper, cls: `bl t-${d.top} tb-${d.tb}${side ? ' l-fill' : ''}${small ? ' is-a5' : ''}`, one, zoom, mb: small ? 34 : 44, mt2: 40, again: head, grow: b.look?.gap ? null : [1.2, 2], fonts: [d.font, d.big], page: d,
      vars: { '--f': DocHtml.FONTS[d.font].css.replace(/"/g, "'"), '--ft': DocHtml.FONTS[d.big].css.replace(/"/g, "'"), '--a': d.ink, '--s': d.tint, '--on': Cv.on(d.ink), '--ink': '#1b2224', '--q': '#525d60', '--rule': Cv.mix(d.ink, .32), '--z': d.z * (small ? .86 : 1), '--g': d.gap * (small ? .8 : 1), '--mx': `calc(${mx}*var(--u))`, '--sw': `calc(${Math.round(W * .29)}*var(--u))` },
      first, main, side: side ? [`<div class="st0">${logo}${me}</div>`, sidePay ? `<div class="spy">${sidePay}</div>` : ''].filter(Boolean) : null, over: p1 => (['frame', 'side', 'line'].includes(d.top) || p1 ? deco[d.top] || '' : '') + (low[d.top] || ''),
      foot: (n, of) => of > 1 ? `<span>${T(b.number)}</span><span>${w('page')} ${n} / ${of}</span>` : ''
    };
  },

  /** As a document, for Word or for writing on: plain tables, no drawing. */
  html(b) {
    const s = this.sums(b), K = this.kind(b), e = x => esc(String(x ?? '')).replace(/\n/g, '<br>'), w = k => esc(this.w(b, k)), m = n => esc(money(n, b.currency)), who = p => [p.name && `<b>${e(p.name)}</b>`, e(p.address), [p.phone, p.email].filter(Boolean).map(e).join(', '), p.taxId && `GSTIN: ${e(p.taxId)}`].filter(Boolean).join('<br>'), line = /^line/.test(b.taxMode), hsn = b.items.some(i => i.hsn), td = (x, r) => `<td${r ? ' style="text-align:right"' : ''}>${x}</td>`;
    const heads = [[w('item')], hsn && [w('hsn')], [w('qty'), 1], ...(K.off ? [] : [[w('rate'), 1], line && [w('tax'), 1], [w('amount'), 1]])].filter(Boolean), rows = b.items.filter(i => i.description || Number(i.rate)).map(i => `<tr>${td(e(i.description) + (i.note ? `<br>${e(i.note)}` : ''))}${hsn ? td(e(i.hsn)) : ''}${td(`${e(i.qty)} ${e(this.unit(b, i.unit))}`.trim(), 1)}${K.off ? '' : td(m(i.rate), 1) + (line ? td(`${e(i.tax || 0)}%`, 1) : '') + td(m(s.lines[b.items.indexOf(i)]), 1)}</tr>`).join('');
    const sum = K.off ? [] : [[w('subtotal'), m(s.subtotal)], s.discount && [w('discount'), `− ${m(s.discount)}`], ...s.taxes.map(t => [`${esc(t.name)} ${t.rate}%${b.inclusive ? ` (${w('incl')})` : ''}`, m(t.tax)]), ...b.charges.filter(c => Number(c.amount)).map(c => [e(c.label), m(c.amount)]), s.round && [w('round'), m(s.round)], [`<b>${w('total')}</b>`, `<b>${m(s.total)}</b>`], s.paid && !K.in && [w('paid'), m(s.paid)], s.paid && !K.in && [`<b>${w('left')}</b>`, `<b>${m(s.left)}</b>`]].filter(Boolean);
    const facts = [[w('number'), e(b.number)], [w('issued'), e(this.date(b.issued, b.lang))], K.due && b.due && [w(K.due), e(this.date(b.due, b.lang))], b.ref && [w('ref'), e(b.ref)], b.po && [w('po'), e(b.po)], b.place && [w('place'), e(b.place)], ...b.fields.map(f => [e(f.label), e(f.value)])].filter(Boolean), sec = (k, v) => v.trim() ? `<p><b>${w(k)}</b><br>${e(v)}</p>` : '';
    const content = `${b.logo ? `<p><img src="${esc(b.logo)}" alt="" width="120"></p>` : ''}<h1>${e(this.title(b))}</h1><p>${who(b.from)}</p><p>${facts.map(([a, v]) => `${a}: <b>${v}</b>`).join('<br>')}</p><p>${w(K.to || 'to')}:<br>${who(b.to)}</p>${b.ship.trim() ? `<p>${w('ship')}:<br>${e(b.ship)}</p>` : ''}<table><tbody><tr>${heads.map(([h, r]) => `<th${r ? ' style="text-align:right"' : ''}>${h}</th>`).join('')}</tr>${rows}${sum.map(([a, v]) => `<tr><td colspan="${heads.length - 1}" style="text-align:right">${a}</td>${td(v, 1)}</tr>`).join('')}</tbody></table>${b.words && !K.off ? `<p>${w('words')}: ${esc(this.inWords(s.total, b.currency, b.lang))}</p>` : ''}${sec('pay', [b.payment, b.upi && `UPI: ${b.upi}`].filter(Boolean).join('\n'))}${sec('notes', b.notes)}${sec('terms', b.terms)}${b.signer || b.sign ? `<p style="text-align:right">${b.sign ? `<img src="${esc(b.sign)}" alt="" width="130"><br>` : ''}${e(b.signer) || w('sign')}</p>` : ''}`;
    return { content, page: { font: this.dress(b).font, ...(b.paper === 'a4' ? {} : { size: b.paper }) } };
  },
  /** As a message. */
  text(b) {
    const s = this.sums(b), K = this.kind(b), m = n => money(n, b.currency); return [`${this.title(b)} ${b.number}`, `${this.w(b, 'issued')}: ${this.date(b.issued, b.lang)}`, K.due && b.due && `${this.w(b, K.due)}: ${this.date(b.due, b.lang)}`, '', b.from.name, b.to.name && `${this.w(b, K.to || 'to')}: ${b.to.name}`, '', ...b.items.map((i, k) => (i.description || Number(i.rate)) && `${i.description}: ${i.qty} ${this.unit(b, i.unit)}${K.off ? '' : ` × ${m(i.rate)} = ${m(s.lines[k])}`}`), '', !K.off && s.discount && `${this.w(b, 'discount')}: ${m(s.discount)}`, ...(K.off || b.inclusive ? [] : s.taxes.map(t => `${t.name} ${t.rate}%: ${m(t.tax)}`)), ...(K.off ? [] : b.charges.filter(c => Number(c.amount)).map(c => `${c.label}: ${m(c.amount)}`)), !K.off && s.round && `${this.w(b, 'round')}: ${m(s.round)}`, !K.off && `${this.w(b, 'total')}: ${m(s.total)}`, s.paid && !K.in && `${this.w(b, 'left')}: ${m(s.left)}`, b.upi && `UPI: ${b.upi}`, b.payment, b.notes].filter(x => x || x === '').join('\n').replace(/\n{3,}/g, '\n\n').trim();
  },

  /** Only the words: for search, for reading aloud, for a message. */
  plain(b) { const s = this.sums(b); return [this.title(b), b.number, b.from.name, b.to.name, b.to.address, b.to.phone, b.ship, b.po, b.ref, ...b.items.flatMap(i => [i.description, i.note, i.hsn]), ...b.fields.flatMap(f => [f.label, f.value]), b.notes, b.terms, b.payment, String(s.total)].filter(Boolean).join('\n'); }
};
const emptyInvoice = () => Bill.empty(), parseInvoice = raw => Bill.read(raw), invoiceTotals = b => Bill.sums(b.v === 2 ? b : Bill.read(b));
async function invoiceToPdf(b) { const d = Bill.read(b); return Leaf.pdf(Bill.page(d), { title: `${Bill.title(d)} ${d.number}`.trim(), author: d.from.name }); }

Leaf.add(`
.bl { font-size: calc(9.6t*var(--z)); }
.bl .hd { display: flex; justify-content: space-between; gap: 20u; padding: calc(38*var(--u)*var(--g)) var(--mx) calc(16*var(--u)*var(--g)); }
.bl .bd { padding: 0 var(--mx); position: relative; }
.bl .lf0 { display: flex; gap: 12u; align-items: flex-start; min-width: 0; flex: 1; } .bl .rt { text-align: right; min-width: 0; max-width: 55%; }
.bl .lg { flex: none; max-width: 110u; max-height: 54u; width: auto; height: auto; object-fit: contain; }
.bl .co { font-family: var(--ft); font-weight: 700; font-size: calc(15t*var(--z)); line-height: 1.2; color: var(--a); } .bl .sm { font-size: calc(8.5t*var(--z)); color: var(--q); }
.bl .ti { font-family: var(--ft); font-weight: 700; font-size: calc(21t*var(--z)); line-height: 1.15; color: var(--a); } .bl .ti small { display: block; font-family: var(--f); font-weight: 400; font-size: 8t; color: var(--q); }
.bl .sp { padding: 0 4u; }
.bl .lb { font-size: calc(8t*var(--z)); font-weight: 700; color: var(--a); margin-bottom: 2u; }

.bl .mt { display: flex; flex-wrap: wrap; gap: 7u 26u; margin-bottom: calc(14*var(--u)*var(--g)); } .bl .mt > div { min-width: 0; } .bl .mt span { display: block; font-size: calc(8t*var(--z)); color: var(--q); } .bl .mt b { font-weight: 700; overflow-wrap: anywhere; }
.bl .mt-row { border-top: .8u solid var(--rule); border-bottom: .8u solid var(--rule); padding: 7u 0; }
.bl .mt-bar { background: var(--s); padding: 8u 12u; border-radius: 4u; }
.bl .mt-boxes { gap: 6u; } .bl .mt-boxes > div { flex: 1 1 86u; border: .8u solid var(--rule); border-radius: 4u; padding: 5u 9u; }
.bl .mt-list { flex-direction: column; gap: 3u; margin: 0; } .bl .mt-list > div { display: flex; justify-content: space-between; gap: 12u; } .bl .mt-list b { text-align: right; }
.bl .ps { display: flex; gap: 18u; margin-bottom: calc(16*var(--u)*var(--g)); } .bl .pt { flex: 1 1 0; min-width: 0; } .bl .nm { font-weight: 700; font-size: calc(10.8t*var(--z)); }
.bl .ps-boxes { gap: 9u; } .bl .ps-boxes .pt { border: .8u solid var(--rule); border-radius: 5u; padding: 8u 11u; } .bl .ps-tint { gap: 9u; } .bl .ps-tint .pt { background: var(--s); border-radius: 5u; padding: 9u 11u; } .bl .ps-rule .pt { border-top: 1.4u solid var(--a); padding-top: 6u; }

.bl .lf-main { padding: 0 var(--mx); } .bl.is-next .lf-main { padding-top: 38u; }
.bl .got { font-size: calc(11t*var(--z)); line-height: 1.6; padding-bottom: calc(14*var(--u)*var(--g)); }
.bl .tr { display: grid; } .bl .tr > div { padding: calc(5.4*var(--u)*var(--g)) 5u; min-width: 0; overflow-wrap: anywhere; } .bl .tr > :is(.c-q, .c-r, .c-x, .c-t, .c-a) { text-align: right; } .bl .c-n { color: var(--q); } .bl .ds { font-weight: 600; } .bl .c-h { font-size: calc(8.4t*var(--z)); }
.bl .th { font-size: calc(8.6t*var(--z)); font-weight: 700; } .bl .th > div { padding-top: 5u; padding-bottom: 5u; }
.bl.tb-head .th { background: var(--a); color: var(--on); } .bl.tb-head .th .c-n { color: var(--on); } .bl.tb-head .tr:not(.th) { border-bottom: .7u solid var(--rule); }
.bl.tb-soft .th { background: var(--s); color: var(--a); border-radius: 4u; } .bl.tb-soft .tr:not(.th) { border-bottom: .7u solid var(--rule); }
.bl.tb-lines .th { border-top: 1.2u solid var(--a); border-bottom: 1.2u solid var(--a); color: var(--a); } .bl.tb-lines .tr:not(.th) { border-bottom: .6u solid var(--rule); } .bl.tb-lines .tr.zz { border-bottom: 1.2u solid var(--a); }
.bl.tb-stripes .th { color: var(--a); border-bottom: 1.4u solid var(--a); } .bl.tb-stripes .ev { background: var(--s); } .bl.tb-stripes .zz { border-bottom: .7u solid var(--rule); }
.bl.tb-grid .tr { border-left: .7u solid var(--a); } .bl.tb-grid .tr > div { border-right: .7u solid var(--a); border-bottom: .7u solid var(--a); } .bl.tb-grid .th > div { border-top: .7u solid var(--a); background: var(--s); }
.bl.tb-open .th { color: var(--q); border-bottom: .7u solid var(--rule); }

.bl .en { display: flex; gap: 22u; align-items: flex-start; padding-top: calc(12*var(--u)*var(--g)); } .bl .el { flex: 1; min-width: 0; } .bl .su { flex: none; width: 218u; } .bl.l-fill .su { width: 196u; } .bl.is-a5 .su { width: 168u; }
.bl .su > div { display: flex; justify-content: space-between; gap: 10u; padding: calc(2.8*var(--u)*var(--g)) 9u; } .bl .su span { color: var(--q); min-width: 0; } .bl .su i { font-style: normal; font-size: .85em; } .bl .su b { font-weight: 600; flex: none; }
.bl .su .tt { font-size: calc(12.5t*var(--z)); padding: 6u 9u; margin-top: 4u; } .bl .su .tt :is(span, b) { font-weight: 700; color: var(--a); } .bl .su .lf1 :is(span, b) { font-weight: 700; color: var(--ink); } .bl .su .in { font-size: .9em; }
.bl .su-fill .tt { background: var(--a); border-radius: 3u; } .bl .su-fill .tt :is(span, b) { color: var(--on); } .bl .su-tint .tt { background: var(--s); border-radius: 3u; } .bl .su-line .tt { border-top: 1.2u solid var(--a); border-bottom: 1.2u solid var(--a); } .bl .su-box { border: .9u solid var(--rule); border-radius: 5u; padding: 4u 0; } .bl .su-box .tt { border-top: .9u solid var(--rule); margin-top: 3u; } .bl .su-big .tt { align-items: baseline; } .bl .su-big .tt b { font-family: var(--ft); font-size: calc(18t*var(--z)); }
.bl .wo { padding-bottom: 10u; } .bl .ft { display: flex; gap: 22u; align-items: flex-end; padding-top: calc(18*var(--u)*var(--g)); } .bl .py { display: flex; gap: 12u; align-items: flex-start; } .bl .qr { flex: none; width: 76u; text-align: center; } .bl .qr svg { width: 76u; height: 76u; background: #fff; } .bl .qr path { fill: #000; } .bl .qr .sm { font-size: 7t; overflow-wrap: anywhere; }
.bl .nt { padding-top: calc(12*var(--u)*var(--g)); } .bl .sg { flex: none; } .bl.is-a5 .sr { width: 120u; } .bl .sr { width: 170u; text-align: center; } .bl .sr img { max-width: 130u; max-height: 44u; width: auto; height: auto; object-fit: contain; display: block; margin: 4u auto 0; } .bl .ro { height: 34u; } .bl .sr .ln { display: block; height: .8u; background: var(--q); margin: 3u 0; }
.bl .stamp { position: absolute; right: var(--mx); top: 44%; border: 2u solid var(--a); color: var(--a); border-radius: 5u; padding: 3u 12u; font-weight: 700; font-size: 14t; } .bl .st-paid { color: #1c7a3f; border-color: #1c7a3f; } .bl :is(.st-late, .st-void) { color: #b3261e; border-color: #b3261e; } .bl .st-draft { color: #6b7578; border-color: #6b7578; }

.bl:is(.t-band, .t-tint) .hd { padding-top: 28u; padding-bottom: 22u; margin-bottom: calc(16*var(--u)*var(--g)); } .bl.t-band .hd { background: var(--a); --q: var(--on); } .bl.t-band .hd :is(.co, .ti, .ti small, .sm) { color: var(--on); } .bl.t-tint .hd { background: var(--s); }
.bl.t-half .hd { padding-right: 0; align-items: flex-start; } .bl.t-half .rt { background: var(--a); padding: 12u var(--mx) 13u 26u; border-radius: 24u 0 0 24u; } .bl.t-half .rt :is(.ti, .ti small) { color: var(--on); }
.bl.t-center .hd { flex-direction: column; align-items: center; text-align: center; gap: 7u; } .bl.t-center .ti { border-top: .9u solid var(--rule); padding-top: 7u; width: 100%; font-size: calc(17t*var(--z)); } .bl.t-center .co { font-size: calc(19t*var(--z)); }
.bl.t-title .rt { display: flex; flex-direction: column; align-items: flex-end; gap: 6u; } .bl.t-title .ti { font-size: calc(30t*var(--z)); } .bl.t-title .co { color: var(--ink); font-size: calc(12.5t*var(--z)); }
.bl .tl { position: absolute; left: 0; right: 0; top: 0; height: 10u; background: var(--a); } .bl .fr0 { position: absolute; left: 20u; right: 20u; top: 20u; bottom: 12u; border: 1u solid var(--a); } .bl.t-frame .lf-foot { bottom: 20u; }
.bl .co0 { position: absolute; left: 0; top: 0; width: 130u; height: 96u; } .bl .wv { position: absolute; left: 0; top: 0; width: 100%; height: 38u; } .bl .co0.lo { left: auto; right: 0; top: auto; bottom: 0; width: 84u; height: 62u; } .bl .wv.lo { top: auto; bottom: 0; height: 26u; } .bl .bb { position: absolute; left: 0; right: 0; bottom: 0; height: 11u; background: var(--a); } .bl .bb.h { right: 55%; border-radius: 0 11u 0 0; } .bl .bb.s { background: var(--s); height: 16u; } .bl .c1 { fill: var(--a); } .bl .c2 { fill: var(--rule); } .bl.t-wave .hd { padding-top: 58u; } .bl.t-corner .hd { padding-top: calc(66*var(--u)*var(--g)); }
.bl.t-box .rt { max-width: none; } .bl.t-box .ti { border: 1.4u solid var(--a); padding: 6u 14u; font-size: calc(16t*var(--z)); }
.bl .sb { position: absolute; top: 0; bottom: 0; left: 0; width: var(--sw); background: var(--a); }
.bl.l-fill .lf-top { margin-left: var(--sw); padding: 0 var(--mx) 0 24u; } .bl.l-fill .hd { padding-left: 0; padding-right: 0; position: relative; } .bl.l-fill .lf-cols { position: static; } .bl.l-fill .lf-main { margin-left: var(--sw); padding-left: 24u; } .bl.l-fill .lf-side { position: absolute; left: 0; top: 0; width: var(--sw); padding: 38u 16u 0 20u; color: var(--on); --q: var(--on); } .bl.l-fill .lf-side :is(.co, .lb, .sm) { color: var(--on); } .bl.l-fill .lf-side .lg { background: #fff; padding: 6u; border-radius: 5u; margin-bottom: 10u; } .bl .spy { padding-top: 24u; } .bl .spy .py { flex-direction: column; } .bl .spy .qr svg { padding: 4u; } .bl.l-fill .lf-foot { left: calc(var(--sw) + 24*var(--u)); } .bl.l-fill .stamp { top: 40%; right: 0; }
`);
