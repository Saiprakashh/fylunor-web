/* Fylunor — 200 bills to start from.
 *
 * 116 are for a trade, with the lines such a business writes most; 42 are kinds
 * of paper (tax invoice, quotation, receipt, challan…), 12 are in Hindi and
 * Telugu and 30 are a look for anything. No two have the same design. Prices,
 * tax rates and HSN codes are left for the seller: a made-up one could be
 * charged by mistake.
 */
const BillLib = {
  /* Trade | item ~unit, … | note under the bill */
  TRADES: `
# Shops
Grocery shop | Rice ~kg, Wheat flour ~kg, Cooking oil ~litre, Sugar ~kg, Pulses ~kg | Goods once sold are changed within [Days] days.
Clothing shop | Shirt ~pcs, Trousers ~pcs, Saree ~pcs, Dupatta ~pcs | Exchange within [Days] days with this bill.
Shoe shop | Leather shoes ~pair, Sandals ~pair, Socks ~pair | No exchange once worn outside.
Mobile phone shop | Mobile phone ~pcs, Back cover ~pcs, Screen guard ~pcs, Charger ~pcs | IMEI: [Number]. Warranty is given by the maker.
Computer shop | Laptop ~pcs, Mouse ~pcs, Memory card ~pcs, Installing software ~visit | Serial number: [Number]
Electronics shop | Television ~pcs, Wall stand ~pcs, Fitting ~visit | Warranty card is in the box.
Furniture shop | Wooden cot ~pcs, Mattress ~pcs, Dining table ~set, Delivery ~trip | Delivery by [Date].
Hardware shop | Cement ~bag, Steel rod ~kg, Nails ~kg, Paint brush ~pcs | Please count the goods when you take them.
Electrical shop | Copper wire ~metre, Switch board ~pcs, LED bulb ~pcs, Fan ~pcs |
Book shop | Text book ~pcs, Notebook ~pcs, Pen ~box | Books are not taken back once written in.
Stationery and printing shop | Photocopy ~page, Colour print ~page, Binding ~pcs, File ~pcs |
Toy shop | Building blocks ~set, Soft toy ~pcs, Board game ~pcs, Gift wrap ~pcs |
Jewellery shop | Gold ring ~g, Making charge ~g, Silver anklet ~pair | Weight and purity as marked on the piece: [Details].
Cosmetics shop | Face cream ~pcs, Shampoo ~pcs, Lipstick ~pcs |
Medical shop | [Medicine] ~pcs, [Medicine] ~pcs, Bandage ~pcs | Doctor: [Name]. Batch and expiry: [Details].
Optical shop | Spectacle frame ~pcs, Lenses ~pair, Eye test ~visit, Case ~pcs | Power: [Right], [Left]
Watch shop | Wrist watch ~pcs, Strap ~pcs, Battery change ~pcs |
Gift shop | Photo frame ~pcs, Greeting card ~pcs, Printed mug ~pcs |
Flower shop | Rose bunch ~pcs, Garland ~pcs, Car decoration ~set |
Sports shop | Cricket bat ~pcs, Ball ~pcs, Pads ~pair |
Pet shop | Dog food ~kg, Collar ~pcs, Grooming ~visit |
Vegetable and fruit seller | Tomato ~kg, Onion ~kg, Banana ~kg, Mango ~kg |
Milk and dairy | Milk ~litre, Curd ~kg, Paneer ~kg, Ghee ~kg | For the month of [Month].
Wholesale trader | [Goods] ~box, [Goods] ~box, Loading ~trip | Payment within [Days] days.
Online seller | [Product] ~pcs, Packing ~pcs, Courier ~pcs | Tracking number: [Number]
# Food
Restaurant | Vegetable meal ~plate, Chicken biryani ~plate, Buttermilk ~pcs, Water bottle ~pcs | Table [Number]
Caterer | Lunch ~plate, Snacks and tea ~plate, Serving staff ~person, Transport ~trip | For [Event] on [Date].
Bakery and cakes | Birthday cake ~kg, Cup cakes ~pcs, Candles ~box | Words on the cake: [Words]
Sweet shop | Laddu ~kg, Kaju katli ~kg, Gift box ~box |
Café | Coffee ~pcs, Sandwich ~pcs, Cake slice ~pcs |
Tiffin service | Lunch box ~day, Dinner box ~day | From [Date] to [Date].
Home cook | Pickle ~kg, Papad ~kg, Snacks ~kg | Made fresh. Best before [Date].
Food truck | [Dish] ~plate, [Dish] ~plate, Cold drink ~pcs |
Water supplier | Water can, 20 litres ~pcs, Can deposit ~pcs | For the month of [Month].
# Building and repair
Building contractor | Digging and foundation ~sq ft, Brick work ~sq ft, Plaster ~sq ft, Labour ~day | Stage of work: [Stage]
Electrician | Wiring ~visit, Switches and sockets ~pcs, Fan fitting ~pcs, Material ~set | Work is guaranteed for [Days] days.
Plumber | Leak repair ~visit, Tap change ~pcs, Pipe ~metre, Labour ~hour |
Carpenter | Door ~pcs, Shelf ~sq ft, Polish ~sq ft, Labour ~day |
Painter | Wall painting ~sq ft, Putty ~sq ft, Paint ~litre, Labour ~day | Colours: [Names]
Tile and marble work | Floor tiles ~sq ft, Laying ~sq ft, Cement and sand ~bag |
Interior designer | Design and drawings ~sq ft, Modular kitchen ~sq ft, False ceiling ~sq ft, Site visits ~visit |
Architect | Concept design ~sq ft, Working drawings ~sq ft, Site visits ~visit | Stage: [Stage]
AC repair | General service ~pcs, Gas filling ~pcs, Part changed: [Part] ~pcs | Next service: [Date]
Home appliance repair | Visit ~visit, Repair of [Machine] ~pcs, Spare part ~pcs |
Welding and fabrication | Gate ~kg, Window grill ~kg, Fitting ~visit |
Borewell work | Drilling ~metre, Casing pipe ~metre, Pump ~pcs | Depth: [Depth]
Solar fitting | Solar panel ~pcs, Inverter ~pcs, Stand and wiring ~set, Fitting ~visit | Size: [Size] kW
Pest control | Treatment, whole house ~visit, Termite treatment ~sq ft | Next visit: [Date]
Cleaning service | Deep cleaning ~sq ft, Sofa cleaning ~pcs, Bathroom cleaning ~pcs |
Waterproofing | Terrace treatment ~sq ft, Crack filling ~metre | Guaranteed for [Years] years.
Glass and aluminium work | Sliding window ~sq ft, Glass door ~pcs, Fitting ~visit |
# Vehicles and transport
Garage | Service ~visit, Engine oil ~litre, Brake pads ~set, Labour ~hour | Vehicle: [Number]. Reading: [Kilometres] km.
Tyre shop | Tyre ~pcs, Tube ~pcs, Wheel balancing ~pcs, Alignment ~visit | Vehicle: [Number]
Car wash | Full wash ~visit, Polish ~visit, Seat cleaning ~visit | Vehicle: [Number]
Taxi and cab | Hire ~km, Driver ~day, Toll and parking ~trip | From [Place] to [Place], vehicle [Number].
Goods transport | Freight ~trip, Loading ~trip, Unloading ~trip, Waiting ~hour | Vehicle [Number], from [Place] to [Place].
Packers and movers | Packing ~box, Loading and unloading ~trip, Transport ~km | From [Address] to [Address].
Courier | Parcel ~pcs, Weight above limit ~kg | Tracking number: [Number]
Car hire | Car ~day, Extra distance ~km, Deposit ~pcs | From [Date] to [Date].
Driving school | Car lessons ~session, Licence help ~visit |
Vehicle spare parts | [Part] ~pcs, [Part] ~pcs | Vehicle model: [Model]
School bus | Bus fee ~month | Student: [Name], stop: [Place]
# Office and professional
Consultant | Advice ~hour, Report ~pcs, Meeting ~hour | Project: [Project]
Lawyer | Drafting ~pcs, Appearance in court ~visit, Consultation ~hour | Matter: [Matter]
Accountant | Book keeping ~month, Return filing ~pcs, Audit ~pcs | Period: [Period]
Software developer | Design ~hour, Development ~hour, Testing ~hour, Support ~month | Project: [Project]
Web designer | Website design ~page, Development ~page, Hosting ~month, Domain ~pcs | Site: [Address]
Graphic designer | Logo ~pcs, Brochure ~page, Social media post ~pcs | Two rounds of changes are included.
Digital marketing | Social media care ~month, Ads set-up ~pcs, Monthly report ~pcs | Month: [Month]
Content writer | Article ~pcs, Editing ~page, Website text ~page |
Translator | Translation ~page, Checking ~page | From [Language] to [Language].
Photographer | Photo shoot ~hour, Edited photos ~pcs, Album ~pcs | Event: [Event], date: [Date]
Video maker | Filming ~day, Editing ~hour, Drone ~day | Event: [Event]
Printing press | Visiting cards ~box, Pamphlets ~pcs, Banner ~sq ft, Design ~pcs |
Recruitment agency | Hiring for [Position] ~person, Advertisement ~pcs |
Security agency | Security guard ~month, Supervisor ~month | For [Month], at [Place].
Staff supply | Helper ~day, Skilled worker ~day | For [Month].
Office rent | Office space ~month, Upkeep ~month, Parking ~pcs | For [Month].
Property agent | Commission on [Property] ~pcs, Paper work ~pcs |
Insurance adviser | Service charge ~pcs | Policy number: [Number]
Cyber café and online service | Form filling ~pcs, Print ~page, Scan ~page |
Computer repair | Repair ~visit, Part: [Part] ~pcs, Data recovery ~pcs |
CCTV fitting | Camera ~pcs, Recorder ~pcs, Cable ~metre, Fitting ~visit |
# Health and care
Clinic | Consultation ~visit, Dressing ~pcs, Injection ~pcs | Patient: [Name], age [Age]
Dentist | Check-up ~visit, Filling ~pcs, Cleaning ~visit | Patient: [Name]
Physiotherapist | Session ~session, Home visit ~visit | Patient: [Name]
Laboratory | [Test] ~pcs, [Test] ~pcs, Home collection ~visit | Patient: [Name], doctor: [Name]
Hospital bill | Room ~day, Nursing ~day, Medicines ~set, Doctor's visit ~visit | Patient: [Name], from [Date] to [Date]
Home nurse | Day care ~day, Night care ~night | Patient: [Name]
Animal doctor | Check-up ~visit, Vaccine ~pcs, Medicine ~pcs | Animal: [Name]
Gym | Membership ~month, Personal training ~session | Member number: [Number]
Yoga classes | Classes ~month | Batch: [Time]
Salon | Haircut ~pcs, Facial ~pcs, Hair colour ~pcs |
Spa | Massage ~session, Steam ~session |
Bridal make-up | Bridal make-up ~pcs, Hair styling ~pcs, Family make-up ~person | Date: [Date]
Tailor | Blouse stitching ~pcs, Suit stitching ~pcs, Alteration ~pcs | Ready on [Date]
Laundry | Shirt, wash and iron ~pcs, Saree, dry clean ~pcs, Blanket ~pcs | Ready on [Date]
Day care for children | Day care ~month, Meals ~month | Child: [Name]
# Teaching and events
Private tuition | [Subject] classes ~month | Student: [Name], class [Class]
Coaching centre | Course fee ~pcs, Study material ~set, Test series ~set | Batch: [Batch]
Music or dance class | Classes ~month, Exam fee ~pcs | Student: [Name]
Training for a company | Training ~day, Material ~person, Travel ~trip | Topic: [Topic]
Event manager | Planning ~pcs, Stage and decoration ~set, Sound and light ~set, Staff ~person | Event: [Event] on [Date]
Wedding decorator | Stage ~set, Flowers ~set, Lights ~set, Entrance ~set | Date: [Date]
Tent and chairs hire | Tent ~sq ft, Chair ~pcs, Table ~pcs, Transport ~trip | From [Date] to [Date].
DJ and sound | Sound system ~day, DJ ~hour, Lights ~set |
Function hall | Hall ~day, Dining hall ~day, Cleaning ~pcs, Electricity ~hour | Date: [Date]
# Travel, farm and making
Hotel | Room ~night, Extra bed ~night, Breakfast ~person, Laundry ~pcs | From [Date] to [Date], room [Number].
Home stay | Room ~night, Meals ~person | Guest: [Name]
Travel agency | Air ticket ~person, Hotel ~night, Visa ~person, Service charge ~person | Trip: [Trip]
Tour guide | Guide ~day, Entry tickets ~person |
Farmer | Paddy ~kg, Cotton ~kg, Chilli ~kg | Weighed at [Place].
Tractor and machine hire | Ploughing ~hour, Harvesting ~hour, Driver ~day | Village: [Village]
Plant nursery | Fruit plant ~pcs, Flower plant ~pcs, Pot ~pcs, Compost ~bag |
Factory | [Product] ~pcs, [Product] ~pcs, Packing ~box | Order number: [Number]
Handicrafts | [Craft] ~pcs, [Craft] ~pcs, Packing ~pcs | Made by hand; small differences are natural.
`,

  /* name | kind | things set (k=v; …) | item ~unit, … | note */
  PAPERS: `
# Tax invoices
Tax invoice, same state | tax | taxMode=split; words=1; copy=Original for recipient; place=[State] | [Goods or service] ~pcs, [Goods or service] ~pcs |
Tax invoice, another state | tax | taxMode=igst; words=1; copy=Original for recipient; place=[State] | [Goods or service] ~pcs, [Goods or service] ~pcs |
Tax invoice, tax on each line | tax | taxMode=line; words=1; copy=Original for recipient | [Goods] ~pcs, [Goods] ~pcs, [Service] ~hour |
Tax inside the price | tax | taxMode=split; inclusive=1; round=1 | [Goods] ~pcs, [Goods] ~pcs |
Tax invoice with delivery address | tax | taxMode=split; ship=[Name]\\n[Address]; words=1 | [Goods] ~box, [Goods] ~box |
Tax invoice, small paper | tax | taxMode=split; paper=a5; round=1 | [Goods] ~pcs, [Goods] ~pcs |
Bill of supply | supply | taxMode=none; words=1 | [Goods] ~pcs, [Goods] ~pcs |
Export invoice | export | currency=USD; taxMode=none; words=1; fields=Country of origin:India|Port:[Port]|Terms:[Terms] | [Goods] ~box, Freight ~trip |
# Everyday bills
Simple invoice | invoice | taxMode=none | [What you did or sold] ~pcs |
Invoice with one tax | invoice | taxMode=one | [What you did or sold] ~pcs, [Another line] ~pcs |
Invoice for hours | timesheet | taxMode=none | [Work], week 1 ~hour, [Work], week 2 ~hour, [Work], week 3 ~hour | Project: [Project]
Invoice in US dollars | invoice | currency=USD; taxMode=none; paper=letter | [Service] ~hour |
Invoice in dirhams | invoice | currency=AED; taxMode=one; taxName=VAT | [Service] ~pcs |
Invoice in pounds, VAT | invoice | currency=GBP; taxMode=one; taxName=VAT | [Service] ~day |
Invoice with part payment | invoice | taxMode=none; words=1 | [Work] ~pcs | Advance received on [Date].
Monthly invoice | invoice | taxMode=none | [Service] for [Month] ~month | The same amount each month until told otherwise.
Final bill for a project | invoice | taxMode=none; words=1 | First stage ~pcs, Second stage ~pcs, Last stage ~pcs | This is the last bill for [Project].
Cash memo | cash | taxMode=none; paper=a5 | [Goods] ~pcs, [Goods] ~pcs | Goods once sold are not taken back.
Counter bill, small paper | cash | taxMode=split; inclusive=1; round=1; paper=a5 | [Goods] ~pcs, [Goods] ~pcs, [Goods] ~pcs |
Statement of account | statement | taxMode=none | Bill [Number] of [Date] ~pcs, Bill [Number] of [Date] ~pcs, Interest ~pcs | Please tell us if this does not match your book.
# Before the sale
Quotation | quote | taxMode=split; words=1 | [Goods or service] ~pcs, [Goods or service] ~pcs | Prices are valid until the date above.
Quotation for work | quote | taxMode=none | Material ~set, Labour ~day, Transport ~trip | Half in advance, the rest when the work is finished.
Quotation with terms | quote | taxMode=one; terms=1. [Payment terms]\\n2. [Delivery time]\\n3. [Guarantee] | [Goods] ~pcs, [Goods] ~pcs |
Estimate | estimate | taxMode=none | [Work] ~pcs, [Material] ~pcs | This is a guess at the cost. The bill may be a little more or less.
Estimate for repair | estimate | taxMode=none | Part: [Part] ~pcs, Labour ~hour | We ask you first if it will cost more.
Proforma invoice | proforma | taxMode=split; words=1 | [Goods] ~pcs, [Goods] ~pcs | This is not a demand for payment.
Purchase order | order | taxMode=split; ship=[Delivery address]; words=1 | [Goods] ~pcs, [Goods] ~pcs | Please write our order number on your bill.
Work order | work | taxMode=none; terms=1. Work begins on [Date].\\n2. Payment after each stage. | [Work] ~sq ft, [Work] ~sq ft |
Job card | job | taxMode=none; fields=Machine or vehicle:[Name]|Given by:[Name] | [What is wrong] ~pcs, [Part] ~pcs | Please bring this card when you collect it.
Booking confirmation | booking | taxMode=none | [Service] ~pcs | Please tell us two days before if the date changes.
# Receipts
Payment receipt | receipt | taxMode=none; words=1; paper=a5; fields=Paid by:[Cash, UPI or cheque] | Payment for bill [Number] ~pcs |
Advance receipt | advance | taxMode=none; words=1; fields=Paid by:[Cash, UPI or cheque] | Advance for [Order] ~pcs |
Rent receipt | rent | taxMode=none; words=1; paper=a5; fields=For the month:[Month]|Property:[Address]|Paid by:[Cash, UPI or cheque] | House rent ~month |
Rent receipt with upkeep | rent | taxMode=none; words=1; fields=For the month:[Month]|Property:[Address] | House rent ~month, Upkeep ~month, Water ~month |
Donation receipt | donation | taxMode=none; words=1; fields=Purpose:[Purpose]|Paid by:[Cash, UPI or cheque] | Donation ~pcs | Thank you for your kindness.
School fee receipt | fee | taxMode=none; words=1; fields=Class:[Class]|Roll number:[Number] | Tuition fee ~month, Bus fee ~month, Exam fee ~pcs |
Deposit receipt | deposit | taxMode=none; words=1; fields=For:[What] | Deposit, to be given back ~pcs | Given back when [Condition].
# After the sale
Credit note | credit | taxMode=split; ref=[Bill number]; words=1 | [Goods returned] ~pcs | Reason: [Reason]
Debit note | debit | taxMode=split; ref=[Bill number]; words=1 | [Difference] ~pcs | Reason: [Reason]
Delivery challan | challan | taxMode=none; fields=Vehicle:[Number]|Driver:[Name]; ship=[Delivery address] | [Goods] ~box, [Goods] ~box | Received in good order: ____________________
Packing list | packing | taxMode=none; fields=Total boxes:[Number]|Total weight:[Weight] | [Goods], box 1 ~pcs, [Goods], box 2 ~pcs |
Reminder with the bill | invoice | taxMode=none; status=late | [What was sold] ~pcs | This bill was due on the date above. Please pay it this week, or call us if something is wrong.
`,
  LOCAL: [
    ['हिंदी', 'सादा बिल', 'hi', 'invoice', 'taxMode=none; words=1', '[सामान या सेवा] ~, [सामान या सेवा] ~', 'धन्यवाद। फिर पधारें।'], ['हिंदी', 'टैक्स इनवॉइस', 'hi', 'tax', 'taxMode=split; words=1', '[सामान] ~, [सामान] ~', ''], ['हिंदी', 'कोटेशन', 'hi', 'quote', 'taxMode=none; words=1', '[काम या सामान] ~, मज़दूरी ~', 'आधी राशि अग्रिम, बाकी काम पूरा होने पर।'], ['हिंदी', 'भुगतान रसीद', 'hi', 'receipt', 'taxMode=none; words=1; paper=a5', 'बिल [नंबर] का भुगतान ~', ''], ['हिंदी', 'किराया रसीद', 'hi', 'rent', 'taxMode=none; words=1; paper=a5; fields=महीना:[महीना]|मकान:[पता]', 'मकान का किराया ~', ''], ['हिंदी', 'किराना दुकान का बिल', 'hi', 'cash', 'taxMode=none', 'चावल ~kg, आटा ~kg, तेल ~litre, चीनी ~kg', ''],
    ['తెలుగు', 'సాధారణ బిల్లు', 'te', 'invoice', 'taxMode=none', '[వస్తువు లేదా సేవ] ~, [వస్తువు లేదా సేవ] ~', 'ధన్యవాదాలు. మళ్లీ రండి.'], ['తెలుగు', 'టాక్స్ ఇన్వాయిస్', 'te', 'tax', 'taxMode=split', '[వస్తువు] ~, [వస్తువు] ~', ''], ['తెలుగు', 'కొటేషన్', 'te', 'quote', 'taxMode=none', '[పని లేదా వస్తువు] ~, కూలి ~', 'సగం అడ్వాన్స్, మిగతాది పని పూర్తయ్యాక.'], ['తెలుగు', 'చెల్లింపు రసీదు', 'te', 'receipt', 'taxMode=none; paper=a5', 'బిల్లు [నంబర్] చెల్లింపు ~', ''], ['తెలుగు', 'అద్దె రసీదు', 'te', 'rent', 'taxMode=none; paper=a5; fields=నెల:[నెల]|ఇల్లు:[చిరునామా]', 'ఇంటి అద్దె ~', ''], ['తెలుగు', 'కిరాణా షాపు బిల్లు', 'te', 'cash', 'taxMode=none', 'బియ్యం ~kg, గోధుమ పిండి ~kg, నూనె ~litre, చక్కెర ~kg', '']
  ],
  HOLE: { en: { n: '[Your business]', a: '[Address]', p: '[Phone]', c: '[Customer]', s: '[Name]', b: '[Bank name]\nAccount: [Number]\nIFSC: [Code]' }, hi: { n: '[आपकी दुकान या कंपनी]', a: '[पता]', p: '[फ़ोन]', c: '[ग्राहक का नाम]', s: '[नाम]', b: '[बैंक का नाम]\nखाता: [नंबर]\nIFSC: [कोड]' }, te: { n: '[మీ షాపు లేదా కంపెనీ]', a: '[చిరునామా]', p: '[ఫోన్]', c: '[కస్టమర్ పేరు]', s: '[పేరు]', b: '[బ్యాంక్ పేరు]\nఖాతా: [నంబర్]\nIFSC: [కోడ్]' } },
  LOOKS: { 'Any bill: quiet': 'Paper,Ledger,Slate,Linen,Quill,Cedar,Mist,Harbour,Plain ink,Stone', 'Any bill: modern': 'Metro,Signal,Column,Atlas,Studio,Relay,Pixel,Transit,Frame,Orbit', 'Any bill: bold': 'Bazaar,Ember,Marigold,Peacock,Monsoon,Sapphire,Crimson,Copper,Festival,Poster' },

  POOL: {
    calm: { top: ['left', 'title', 'line', 'center', 'frame', 'box', 'left'], meta: ['row', 'list', 'boxes', 'row'], tb: ['lines', 'grid', 'soft', 'open', 'stripes'], sum: ['line', 'box', 'tint', 'big'], pt: ['plain', 'rule', 'boxes'], col: ['navy', 'black', 'steel', 'forest', 'brown', 'teal'], font: [['calibri', 'cambria'], ['opensans', 'opensans'], ['georgia', 'georgia'], ['lato', 'baskerville'], ['roboto', 'slab'], ['calibri', 'calibri'], ['cambria', 'cambria']] },
    modern: { top: ['half', 'left', 'side', 'title', 'band', 'corner', 'tint', 'wave'], meta: ['bar', 'list', 'boxes', 'row'], tb: ['head', 'stripes', 'soft', 'lines', 'open'], sum: ['fill', 'tint', 'big', 'fill'], pt: ['plain', 'tint', 'rule', 'boxes'], col: ['teal', 'blue', 'purple', 'steel', 'forest', 'rust', 'navy'], font: [['opensans', 'montserrat'], ['lato', 'lato'], ['roboto', 'roboto'], ['poppins', 'poppins'], ['nunito', 'nunito'], ['calibri', 'raleway'], ['opensans', 'josefin'], ['montserrat', 'montserrat']] },
    bold: { top: ['band', 'side', 'wave', 'corner', 'half', 'tint', 'title'], meta: ['bar', 'boxes', 'list', 'row'], tb: ['head', 'stripes', 'head', 'soft', 'grid'], sum: ['fill', 'big', 'fill', 'box'], pt: ['tint', 'plain', 'boxes', 'rule'], col: ['rose', 'rust', 'purple', 'gold', 'red', 'teal', 'plum', 'blue'], font: [['lato', 'bebas'], ['opensans', 'playfair'], ['roboto', 'oswald'], ['nunito', 'fredoka'], ['poppins', 'poppins'], ['calibri', 'cinzel'], ['opensans', 'slab']] }
  },
  MOOD: { Shops: 'modern', Food: 'bold', 'Building and repair': 'modern', 'Vehicles and transport': 'modern', 'Office and professional': 'calm', 'Health and care': 'modern', 'Teaching and events': 'bold', 'Travel, farm and making': 'bold', 'Tax invoices': 'calm', 'Everyday bills': 'modern', 'Before the sale': 'modern', Receipts: 'calm', 'After the sale': 'calm', 'हिंदी': 'modern', 'తెలుగు': 'modern', 'Any bill: quiet': 'calm', 'Any bill: modern': 'modern', 'Any bill: bold': 'bold' },
  mint(seen, mood, n, small) {
    const M = this.POOL[mood];
    for (let j = 0; ; j++) {
      const i = n + j * 11, at = (k, s) => M[k][(i + Math.floor(i / M[k].length) * s + j) % M[k].length], d = { top: at('top', 1), meta: at('meta', 1), tb: at('tb', 2), sum: at('sum', 1), pt: at('pt', 1), col: at('col', 2) }; [d.font, d.big] = M.font[(i * 3 + Math.floor(i / 9)) % M.font.length];
      if (small && ['side', 'corner', 'half'].includes(d.top)) d.top = 'band'; if (d.top === 'side' && d.meta === 'list') d.meta = 'bar'; if (small && d.meta === 'boxes') d.meta = 'row';
      const key = [d.top, d.meta, d.tb, d.sum, d.pt].join(); if (seen.has(key) && j < 3000) continue; seen.add(key); return d;
    }
  },

  all() {
    if (this.list) return this.list;
    const out = [], seen = new Set(['left,row,head,fill,plain']), turn = {}; Bill.DESIGNS.length = 0; Bill.byId = null; Bill.DESIGNS.push({ id: 'bl-plain', name: 'Plain', top: 'left', meta: 'row', tb: 'head', sum: 'fill', pt: 'plain', col: 'teal', font: 'calibri', big: 'calibri' });
    const put = (name, shelf, d, words = '') => { const mood = this.MOOD[shelf], n = turn[mood] = (turn[mood] ?? -1) + 1, id = `bl${out.length + 1}`; Bill.DESIGNS.push({ id, name, ...this.mint(seen, mood, n, d.paper === 'a5') }); out.push({ id, name, shelf, d, lang: d.lang || 'en', words: `${shelf} ${words} ${d.kind} bill invoice` }); };
    const items = s => s.split(',').reduce((a, x) => { if (a.length && !/~/.test(a.at(-1))) a[a.length - 1] += `,${x}`; else a.push(x); return a; }, []).map(x => { const [d, u = ''] = x.split('~'); return { description: d.trim(), unit: u.trim() }; });
    const sets = s => { const o = {}; for (const x of s.split(';').map(v => v.trim()).filter(Boolean)) { const i = x.indexOf('='), k = x.slice(0, i), v = x.slice(i + 1).replace(/\\n/g, '\n'); o[k] = k === 'fields' ? v.split('|').map(f => { const j = f.indexOf(':'); return { label: f.slice(0, j), value: f.slice(j + 1) }; }) : ['words', 'inclusive', 'round'].includes(k) ? v === '1' : v; } return o; };
    let shelf = '';
    for (const l of this.TRADES.split('\n')) { const s = l.trim(); if (!s) continue; if (s[0] === '#') { shelf = s.slice(2); continue; } const [name, it, note = ''] = s.split('|').map(x => x.trim()); put(name, shelf, { kind: 'invoice', items: items(it), notes: note, taxMode: 'none' }, it); }
    for (const l of this.PAPERS.split('\n')) { const s = l.trim(); if (!s) continue; if (s[0] === '#') { shelf = s.slice(2); continue; } const p = s.replace(/\s*\|$/, '').split(' | ').map(x => x.trim()), [name, kind, st, it, note = ''] = p; put(name, shelf, { kind, ...sets(st), items: items(it), notes: note.replace(/\|$/, '').trim() }, 'gst'); }
    for (const [sh, name, lang, kind, st, it, note] of this.LOCAL) put(name, sh, { kind, lang, ...sets(st), items: items(it), notes: note }, lang === 'hi' ? 'hindi' : 'telugu');
    for (const [sh, names] of Object.entries(this.LOOKS)) for (const n of names.split(',')) put(n, sh, { kind: 'invoice', taxMode: 'one', items: [{ description: '[Goods or service]', unit: 'pcs' }, { description: '[Another line]', unit: 'pcs' }, { description: '[Another line]', unit: 'pcs' }] }, 'any simple professional');
    return this.list = out;
  },
  /** The same ones in Hindi or Telugu, once their words are here. */
  tongues: {},
  in(lang) {
    const map = lang === 'en' ? null : Words.has('bills', lang); if (!map) return this.all();
    const say = s => !s ? s : map.has(s) ? map.get(s) : s.split('\n').map(l => Words.say(map, l)).join('\n');
    return this.tongues[lang] ||= this.all().filter(t => t.lang === 'en' || t.lang === lang).map(t => {
      if (t.lang === lang) return t; const any = /^Any bill/.test(t.shelf), d = { ...t.d, lang, items: t.d.items.map(i => ({ ...i, description: say(i.description) })) };
      for (const k of ['notes', 'terms', 'place', 'ref', 'ship', 'copy']) if (d[k]) d[k] = say(d[k]); if (d.fields) d.fields = d.fields.map(f => ({ label: say(f.label), value: say(f.value) }));
      return { ...t, en: t.name, name: any ? t.name : say(t.name), base: t.shelf, shelf: say(t.shelf), lang, d, find: '', words: `${t.name} ${t.words} ${d.items.map(i => i.description).join(' ')}` };
    });
  },
  make(t) {
    const h = this.HOLE[t.lang] || this.HOLE.en, { items, ...d } = structuredClone(t.d), K = Bill.KINDS[d.kind];
    return Bill.read({ ...Bill.empty(), v: 2, ...d, design: t.id, number: `${K.no}-001`, due: K.due ? Bill.day(K.due === 'due' ? 15 : 30) : '', from: { name: h.n, address: h.a, phone: h.p }, to: { name: h.c, address: h.a }, signer: h.s, payment: K.due === 'due' && d.kind !== 'statement' ? (d.currency && d.currency !== 'INR' ? h.b.replace('IFSC', 'SWIFT') : h.b) : '', items: items.map(i => ({ ...Bill.line(), unit: i.unit, description: i.description })) });
  },
  /** For the small picture only: with prices nobody has typed yet, it would be all zeros. */
  shown(d) { if (d.items.some(i => Number(i.rate))) return d; const P = [450, 1200, 280, 750, 90]; return { ...d, items: d.items.map((i, k) => ({ ...i, qty: [2, 1, 4, 3, 1][k % 5], rate: P[k % 5], tax: 18 })), taxRate: d.taxMode === 'none' ? 0 : 18, upi: '', status: d.status }; },
  wear: (t, b) => ({ ...b, design: t.id, look: {} })
};
BillLib.all();
