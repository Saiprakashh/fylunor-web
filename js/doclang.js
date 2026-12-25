/* Fylunor — ready-made documents in Hindi and Telugu.
 *
 * Each is written the way that letter is written in its own language, not put
 * across word by word: a Hindi letter opens with "सेवा में", a Telugu one ends
 * with "ఇట్లు". The paper, border and group come from the English one of the
 * same id, so only the words live here.
 *
 * A blank is written {in English} below and shown by its own name. DocFill uses
 * the same list to know that [तारीख] is a date and [మీ పేరు] is your name.
 *
 * Wording rules: Hindi never makes the writer a man or a woman. Telugu is always
 * polite, and nothing is ever joined on to the end of a blank.
 */
const DOC_LANGS = { en: 'English', hi: 'हिन्दी', te: 'తెలుగు' };

const DOC_BLANKS = {
  /*  English                    Hindi                               Telugu  */
  'your name':                 ['आपका नाम',                         'మీ పేరు'],
  'your address':              ['आपका पता',                         'మీ చిరునామా'],
  'your phone':                ['आपका फ़ोन नंबर',                    'మీ ఫోన్ నంబర్'],
  'your email':                ['आपका ईमेल',                        'మీ ఈమెయిల్'],
  'date':                      ['तारीख',                            'తేదీ'],
  'name':                      ['नाम',                              'పేరు'],
  'full name':                 ['पूरा नाम',                          'పూర్తి పేరు'],
  'address':                   ['पता',                              'చిరునామా'],
  'phone':                     ['फ़ोन नंबर',                         'ఫోన్ నంబర్'],
  'amount':                    ['रकम',                              'మొత్తం'],
  'company name':              ['कंपनी का नाम',                      'కంపెనీ పేరు'],

  'first day of leave date':   ['छुट्टी शुरू होने की तारीख',            'సెలవు మొదలయ్యే తేదీ'],
  'last day of leave date':    ['छुट्टी खत्म होने की तारीख',            'సెలవు ముగిసే తేదీ'],
  'reason for leave':          ['छुट्टी का कारण',                     'సెలవుకు కారణం'],
  'who covers for you':        ['आपका काम कौन देखेगा',               'మీ పని ఎవరు చూస్తారు'],
  'school name':               ['स्कूल का नाम',                       'పాఠశాల పేరు'],
  'student name':              ['छात्र या छात्रा का नाम',               'విద్యార్థి పేరు'],
  'class and section':         ['कक्षा और सेक्शन',                    'తరగతి, సెక్షన్'],
  'roll number':               ['रोल नंबर',                          'రోల్ నంబర్'],
  'parent name':               ['माता या पिता का नाम',               'తల్లి లేదా తండ్రి పేరు'],
  'parent phone':              ['माता या पिता का फ़ोन नंबर',           'తల్లి లేదా తండ్రి ఫోన్ నంబర్'],

  'police station':            ['थाने का नाम',                       'పోలీస్ స్టేషన్ పేరు'],
  'what it is about':          ['किस बारे में',                       'దేని గురించి'],
  'date it happened':          ['घटना की तारीख',                     'సంఘటన జరిగిన తేదీ'],
  'time it happened':          ['घटना का समय',                      'సంఘటన జరిగిన సమయం'],
  'place it happened':         ['घटना की जगह',                      'సంఘటన జరిగిన స్థలం'],
  'what happened':             ['क्या हुआ',                          'ఏం జరిగింది'],
  'names if known':            ['गवाहों या संदिग्ध लोगों के नाम',        'సాక్షులు లేదా అనుమానితుల పేర్లు'],
  'what was lost':             ['खोई हुई वस्तु',                      'పోయిన వస్తువు'],
  'date lost':                 ['खोने की तारीख',                      'పోయిన తేదీ'],
  'place lost':                ['खोने की जगह',                       'పోయిన స్థలం'],
  'number on it':              ['उस पर लिखा नंबर',                   'దానిపై ఉన్న నంబర్'],

  'bank name':                 ['बैंक का नाम',                        'బ్యాంకు పేరు'],
  'branch':                    ['शाखा का नाम',                       'బ్రాంచ్ పేరు'],
  'account number':            ['खाता नंबर',                         'ఖాతా నంబర్'],
  'old address':               ['पुराना पता',                        'పాత చిరునామా'],
  'new address':               ['नया पता',                          'కొత్త చిరునామా'],
  'number of leaves':          ['चेक के पन्नों की संख्या',               'చెక్కుల సంఖ్య'],
  'account to pay into':       ['जिस खाते में रकम भेजनी है',            'డబ్బు పంపాల్సిన ఖాతా నంబర్'],
  'bank of that account':      ['उस खाते का बैंक',                    'ఆ ఖాతా ఉన్న బ్యాంకు'],
  'ifsc code':                 ['IFSC कोड',                         'IFSC కోడ్'],
  'debit or credit':           ['डेबिट या क्रेडिट',                     'డెబిట్ లేదా క్రెడిట్'],
  'last 4 digits of card':     ['कार्ड के आखिरी 4 अंक',                'కార్డు చివరి 4 అంకెలు'],
  'request number':            ['अनुरोध नंबर',                        'అభ్యర్థన నంబర్'],

  'owner name':                ['मकान मालिक का नाम',                 'ఇంటి యజమాని పేరు'],
  'owner address':             ['मकान मालिक का पता',                 'ఇంటి యజమాని చిరునామా'],
  'tenant name':               ['किरायेदार का नाम',                   'అద్దెదారు పేరు'],
  'tenant address':            ['किरायेदार का पता',                   'అద్దెదారు చిరునామా'],
  'property address':          ['किराये के मकान का पता',               'అద్దె ఇంటి చిరునామా'],
  'what is included':          ['मकान के साथ क्या मिलेगा',             'ఇంటితో పాటు ఇచ్చేవి'],
  'start date':                ['शुरू होने की तारीख',                  'మొదలయ్యే తేదీ'],
  'end date':                  ['खत्म होने की तारीख',                  'ముగిసే తేదీ'],
  'monthly rent':              ['महीने का किराया',                    'నెల అద్దె'],
  'day of the month':          ['महीने की कौन सी तारीख',              'నెలలో ఏ తేదీ'],
  'deposit':                   ['जमा राशि',                         'అడ్వాన్స్ మొత్తం'],
  'who pays the bills':        ['बिल कौन भरेगा',                     'బిల్లులు ఎవరు చెల్లిస్తారు'],
  'length of notice':          ['नोटिस की अवधि',                     'నోటీసు గడువు'],

  'date of birth':             ['जन्म तिथि',                         'పుట్టిన తేదీ'],
  'time and place of birth':   ['जन्म का समय और स्थान',               'పుట్టిన సమయం, స్థలం'],
  'height':                    ['कद',                               'ఎత్తు'],
  'religion and community':    ['धर्म और समुदाय',                     'మతం, సామాజిక వర్గం'],
  'star and rashi':            ['नक्षत्र और राशि',                     'నక్షత్రం, రాశి'],
  'education':                 ['शिक्षा',                            'చదువు'],
  'work and income':           ['काम और आय',                       'ఉద్యోగం, ఆదాయం'],
  'father name and work':      ['पिता का नाम और काम',                'తండ్రి పేరు, వృత్తి'],
  'mother name and work':      ['माता का नाम और काम',               'తల్లి పేరు, వృత్తి'],
  'brothers and sisters':      ['भाई-बहन',                          'తోబుట్టువులు'],
  'home town':                 ['मूल निवास',                         'స్వస్థలం'],
  'contact phone':             ['संपर्क के लिए फ़ोन नंबर',               'సంప్రదించాల్సిన ఫోన్ నంబర్'],
  'contact address':           ['संपर्क के लिए पता',                   'సంప్రదించాల్సిన చిరునామా'],

  'receipt number':            ['रसीद नंबर',                         'రసీదు నంబర్'],
  'month it is for':           ['किस महीने का किराया',                'ఏ నెల అద్దె'],
  'cash upi card or cheque':   ['भुगतान का तरीका',                   'చెల్లించిన విధానం'],
  'owner pan if asked for':    ['मकान मालिक का पैन (अगर माँगा जाए)',     'యజమాని పాన్ (అడిగితే)'],

  'lender name':               ['उधार देने वाले का नाम',               'అప్పు ఇచ్చేవారి పేరు'],
  'lender address':            ['उधार देने वाले का पता',               'అప్పు ఇచ్చేవారి చిరునామా'],
  'borrower name':             ['उधार लेने वाले का नाम',               'అప్పు తీసుకునేవారి పేరు'],
  'borrower address':          ['उधार लेने वाले का पता',               'అప్పు తీసుకునేవారి చిరునామా'],
  'loan amount':               ['उधार की रकम',                      'అప్పు మొత్తం'],
  'words for the sum':         ['रकम शब्दों में',                      'మొత్తం అక్షరాలలో'],
  'date the money is given':   ['रकम देने की तारीख',                  'డబ్బు ఇచ్చే తేదీ'],
  'cash upi or bank transfer': ['रकम देने का तरीका',                  'డబ్బు ఇచ్చే విధానం'],
  'interest a year or none':   ['सालाना ब्याज या बिना ब्याज',           'వార్షిక వడ్డీ లేదా వడ్డీ లేదు'],
  'how it will be paid back':  ['रकम कैसे लौटाई जाएगी',              'డబ్బు ఎలా తిరిగి చెల్లిస్తారు'],
  'final payment date':        ['पूरी रकम लौटाने की तारीख',            'పూర్తిగా చెల్లించాల్సిన తేదీ'],
  'number of days':            ['कितने दिन',                        'ఎన్ని రోజులు'],

  'seller name':               ['विक्रेता का नाम',                     'అమ్మేవారి పేరు'],
  'seller address':            ['विक्रेता का पता',                     'అమ్మేవారి చిరునామా'],
  'buyer name':                ['खरीदार का नाम',                     'కొనేవారి పేరు'],
  'buyer address':             ['खरीदार का पता',                     'కొనేవారి చిరునామా'],
  'make and model':            ['वाहन की कंपनी और मॉडल',             'వాహనం కంపెనీ, మోడల్'],
  'registration number':       ['रजिस्ट्रेशन नंबर',                     'రిజిస్ట్రేషన్ నంబర్'],
  'year it was made':          ['निर्माण का साल',                     'తయారైన సంవత్సరం'],
  'engine number':             ['इंजन नंबर',                         'ఇంజిన్ నంబర్'],
  'chassis number':            ['चेसिस नंबर',                        'ఛాసిస్ నంబర్'],
  'kilometres run':            ['कितने किलोमीटर चला है',              'ఎన్ని కిలోమీటర్లు తిరిగింది'],
  'insurance valid until date': ['बीमा खत्म होने की तारीख',             'బీమా ముగిసే తేదీ'],
  'sale price':                ['बिक्री की कीमत',                     'అమ్మకం ధర'],
  'handover date':             ['वाहन सौंपने की तारीख',                'వాహనం అప్పగించే తేదీ'],
  'handover time':             ['वाहन सौंपने का समय',                 'వాహనం అప్పగించే సమయం'],
  'loan on it or none':        ['वाहन पर लोन (या कोई नहीं)',           'వాహనంపై రుణం (లేదా ఏదీ లేదు)'],
  'known faults or none':      ['वाहन की खराबियाँ (या कोई नहीं)',       'వాహనంలో లోపాలు (లేదా ఏవీ లేవు)'],

  'father or husband name':    ['पिता या पति का नाम',                 'తండ్రి లేదా భర్త పేరు'],
  'age':                       ['उम्र',                              'వయస్సు'],
  'place':                     ['स्थान',                             'స్థలం'],
  'first statement':           ['पहला कथन',                         'మొదటి విషయం'],
  'second statement':          ['दूसरा कथन',                         'రెండవ విషయం'],
  'third statement':           ['तीसरा कथन',                         'మూడవ విషయం'],
  'what it is needed for':     ['किस काम के लिए चाहिए',               'దేని కోసం అవసరం'],
  'last exam passed':          ['पास की गई आखिरी परीक्षा',             'చివరగా పాసైన పరీక్ష'],
  'college or school':         ['कॉलेज या स्कूल का नाम',               'కళాశాల లేదా పాఠశాల పేరు'],
  'year passed':               ['पास होने का साल',                   'పాసైన సంవత్సరం'],
  'gap start date':            ['पढ़ाई रुकने की तारीख',                'చదువు ఆగిన తేదీ'],
  'gap end date':              ['अंतराल खत्म होने की तारीख',            'విరామం ముగిసిన తేదీ'],
  'reason for the gap':        ['अंतराल का कारण',                    'విరామానికి కారణం'],
  'course applying for':       ['जिस कोर्स में प्रवेश चाहिए',            'చేరాలనుకున్న కోర్సు'],
  'college applying to':       ['जिस कॉलेज में प्रवेश चाहिए',           'చేరాలనుకున్న కళాశాల'],

  'date of payment':           ['भुगतान की तारीख',                   'చెల్లింపు తేదీ'],
  'time of payment':           ['भुगतान का समय',                    'చెల్లింపు సమయం'],
  'amount sent':               ['भेजी गई रकम',                       'పంపిన మొత్తం'],
  'upi neft imps or rtgs':     ['UPI, NEFT, IMPS या RTGS',           'UPI, NEFT, IMPS లేదా RTGS'],
  'payment reference or utr number': ['UTR या रेफ़रेंस नंबर',           'UTR లేదా రిఫరెన్స్ నంబర్'],
  'what went wrong':           ['क्या गलती हुई',                      'ఏం పొరపాటు జరిగింది'],
  'account or upi id it went to': ['रकम किस खाते या UPI ID में गई',    'డబ్బు వెళ్లిన ఖాతా లేదా UPI ID'],
  'account or upi id it was meant for': ['रकम किस खाते या UPI ID में जानी थी', 'డబ్బు వెళ్లాల్సిన ఖాతా లేదా UPI ID'],
  'type of loan':              ['लोन का प्रकार',                      'రుణం రకం'],
  'loan account number':       ['लोन खाता नंबर',                     'రుణ ఖాతా నంబర్'],
  'last payment amount':       ['आखिरी भुगतान की रकम',               'చివరి చెల్లింపు మొత్తం'],
  'last payment date':         ['आखिरी भुगतान की तारीख',              'చివరి చెల్లింపు తేదీ'],
  'papers the bank holds':     ['बैंक के पास जमा कागज़ात',              'బ్యాంకు దగ్గర ఉన్న పత్రాలు'],

  'district':                  ['ज़िला',                             'జిల్లా'],
  'company complained about':  ['जिस कंपनी की शिकायत है',             'ఫిర్యాదు చేస్తున్న కంపెనీ పేరు'],
  'their address':             ['उस कंपनी का पता',                   'ఆ కంపెనీ చిరునామా'],
  'date of purchase':          ['खरीदने की तारीख',                    'కొన్న తేదీ'],
  'product or service':        ['वस्तु या सेवा',                       'వస్తువు లేదా సేవ'],
  'price paid':                ['चुकाई गई कीमत',                     'చెల్లించిన ధర'],
  'bill number':               ['बिल नंबर',                          'బిల్లు నంబర్'],
  'date you told them':        ['कंपनी को बताने की तारीख',             'కంపెనీకి తెలిపిన తేదీ'],
  'what they replied':         ['कंपनी ने क्या जवाब दिया',              'కంపెనీ ఇచ్చిన సమాధానం'],
  'what you want done':        ['क्या समाधान चाहिए',                  'ఏ పరిష్కారం కావాలి'],
  'compensation amount':       ['मुआवज़े की रकम',                     'పరిహారం మొత్తం'],
  'papers attached':           ['साथ लगे कागज़ात',                    'జతచేసిన పత్రాలు'],

  'job title':                 ['पद का नाम',                         'ఉద్యోగ హోదా'],
  'offer letter date':         ['ऑफ़र लेटर की तारीख',                 'ఆఫర్ లెటర్ తేదీ'],
  'department':                ['विभाग',                            'విభాగం'],
  'joining date':              ['काम शुरू करने की तारीख',              'ఉద్యోగంలో చేరే తేదీ'],
  'school address':            ['स्कूल का पता',                       'పాఠశాల చిరునామా'],
  'reason for the request':    ['अनुरोध का कारण',                    'అభ్యర్థనకు కారణం'],
  'yearly family income':      ['परिवार की सालाना आय',               'కుటుంబ వార్షిక ఆదాయం'],
  'concession asked for':      ['कितनी छूट चाहिए',                   'ఎంత రాయితీ కావాలి'],

  'recipient name':            ['पाने वाले का नाम',                   'అందుకునేవారి పేరు'],
  'recipient address':         ['पाने वाले का पता',                   'అందుకునేవారి చిరునామా'],
  'message':                   ['संदेश',                             'సందేశం'],
  'your city':                 ['आपका शहर',                         'మీ ఊరు'],
  'company applied to':        ['जिस कंपनी में आवेदन है',               'దరఖాస్తు చేస్తున్న కంపెనీ'],
  'years of experience':       ['कितने साल का अनुभव',                 'ఎన్ని సంవత్సరాల అనుభవం'],
  'field of work':             ['काम का क्षेत्र',                       'పని రంగం'],
  'main achievement':          ['मुख्य उपलब्धि',                       'ముఖ్యమైన విజయం'],
  'manager name':              ['प्रबंधक का नाम',                     'మేనేజర్ పేరు'],
  'last working day':          ['काम का आखिरी दिन',                  'చివరి పని దినం'],
  'office or company':         ['कार्यालय या कंपनी का नाम',            'కార్యాలయం లేదా కంపెనీ పేరు'],
  'office address':            ['कार्यालय का पता',                    'కార్యాలయం చిరునామా'],
  'person authorised':         ['जिन्हें अधिकार देना है उनका नाम',        'అధికారం పొందేవారి పేరు'],
  'their id type and number':  ['उनका पहचान पत्र और नंबर',            'వారి గుర్తింపు పత్రం, నంబర్'],
  'what they may do':          ['वे कौन सा काम कर सकते हैं',           'వారు ఏ పని చేయవచ్చు'],
  'valid until date':          ['किस तारीख तक मान्य',                'ఏ తేదీ వరకు వర్తిస్తుంది'],
  'name of who gives it':      ['पत्र देने वाले का नाम',                'లేఖ ఇచ్చేవారి పేరు'],
  'address of who gives it':   ['पत्र देने वाले का पता',                'లేఖ ఇచ్చేవారి చిరునామా'],
  'their phone':               ['पत्र देने वाले का फ़ोन नंबर',           'లేఖ ఇచ్చేవారి ఫోన్ నంబర్'],
  'person it is for':          ['जिनके लिए पत्र है उनका नाम',          'ఎవరి కోసం లేఖ'],
  'what they want to do':      ['वे क्या करना चाहते हैं',               'వారు చేయాలనుకున్న పని'],
  'person recommended':        ['जिनकी सिफ़ारिश है उनका नाम',         'సిఫార్సు పొందేవారి పేరు'],
  'how long':                  ['कितना समय',                         'ఎంత కాలం'],
  'how you know them':         ['उनसे आपका संबंध',                    'వారితో మీ పరిచయం'],
  'what you can say about their work': ['उनके काम के बारे में',         'వారి పని గురించి'],
  'company address':           ['कंपनी का पता',                      'కంపెనీ చిరునామా'],
  'customer name':             ['ग्राहक का नाम',                      'కస్టమర్ పేరు'],
  'customer address':          ['ग्राहक का पता',                      'కస్టమర్ చిరునామా'],
  'invoice number':            ['इनवॉइस नंबर',                       'ఇన్వాయిస్ నంబర్'],
  'invoice date':              ['इनवॉइस की तारीख',                   'ఇన్వాయిస్ తేదీ'],
  'amount due':                ['बकाया रकम',                        'బకాయి మొత్తం'],
  'due date':                  ['भुगतान की आखिरी तारीख',              'చెల్లింపు గడువు తేదీ'],
  'new date to pay by':        ['भुगतान की नई तारीख',                 'చెల్లింపు కొత్త తేదీ'],
  'brand or shop':             ['ब्रांड या दुकान का नाम',               'బ్రాండ్ లేదా షాపు పేరు'],
  'product':                   ['सामान का नाम',                      'వస్తువు పేరు'],
  'serial number':             ['सीरियल नंबर',                       'సీరియల్ నంబర్'],
  'what is wrong':             ['क्या खराबी है',                       'ఏ లోపం ఉంది'],
  'flat or house number':      ['फ़्लैट या मकान नंबर',                  'ఫ్లాట్ లేదా ఇంటి నంబర్'],
  'landlord or society name':  ['मकान मालिक या सोसाइटी का नाम',      'యజమాని లేదా సొసైటీ పేరు'],
  'landlord or society address': ['मकान मालिक या सोसाइटी का पता',    'యజమాని లేదా సొసైటీ చిరునామా'],
  'details':                   ['पूरा विवरण',                        'పూర్తి వివరాలు'],
  'date needed by':            ['किस तारीख तक चाहिए',                'ఏ తేదీలోపు కావాలి'],
  'what you are thanking them for': ['किस बात के लिए धन्यवाद',         'దేనికి కృతజ్ఞతలు'],
  'what it meant to you':      ['आपके लिए इसका क्या महत्व है',          'అది మీకు ఎంత ముఖ్యం'],
  'name of who passed away':   ['दिवंगत का नाम',                     'స్వర్గస్తులైనవారి పేరు'],
  'a memory or a kind word about them': ['उनकी कोई याद या उनके लिए दो शब्द', 'వారి జ్ఞాపకం లేదా వారి గురించి మంచి మాట'],

  'academic year':             ['शैक्षणिक वर्ष',                       'విద్యా సంవత్సరం'],
  'student phone':             ['छात्र या छात्रा का फ़ोन नंबर',           'విద్యార్థి ఫోన్ నంబర్'],
  'parent address':            ['माता या पिता का पता',                'తల్లి లేదా తండ్రి చిరునామా'],
  'admission number':          ['प्रवेश नंबर',                         'అడ్మిషన్ నంబర్'],
  'reason for leaving':        ['स्कूल छोड़ने का कारण',                 'పాఠశాల మారడానికి కారణం'],
  'fees paid up to date':      ['किस तारीख तक फ़ीस भरी है',            'ఏ తేదీ వరకు ఫీజు చెల్లించారు'],
  'project title':             ['प्रोजेक्ट का शीर्षक',                   'ప్రాజెక్ట్ శీర్షిక'],
  'subject':                   ['विषय का नाम',                       'సబ్జెక్టు పేరు'],
  'teacher name':              ['शिक्षक या शिक्षिका का नाम',            'ఉపాధ్యాయుల పేరు'],
  'exam name':                 ['परीक्षा का नाम',                     'పరీక్ష పేరు'],
  'class':                     ['कक्षा',                              'తరగతి'],
  'time allowed':              ['परीक्षा का समय',                     'పరీక్ష సమయం'],
  'maximum marks':             ['पूर्णांक',                            'గరిష్ఠ మార్కులు'],

  'employee name':             ['कर्मचारी का नाम',                    'ఉద్యోగి పేరు'],
  'employee address':          ['कर्मचारी का पता',                    'ఉద్యోగి చిరునామా'],
  'place of work':             ['काम की जगह',                       'పని చేసే స్థలం'],
  'reporting to':              ['किन्हें रिपोर्ट करना है',               'ఎవరికి రిపోర్ట్ చేయాలి'],
  'salary':                    ['वेतन',                              'జీతం'],
  'month or year':             ['प्रति माह या प्रति वर्ष',                'నెలకు లేదా సంవత్సరానికి'],
  'offer open until date':     ['प्रस्ताव किस तारीख तक खुला है',         'ఆఫర్ ఏ తేదీ వరకు ఉంటుంది'],
  'signed by':                 ['हस्ताक्षर करने वाले का नाम',            'సంతకం చేసేవారి పేరు'],
  'their position':            ['हस्ताक्षर करने वाले का पद',             'సంతకం చేసేవారి హోదా'],
  'length of probation':       ['परिवीक्षा की अवधि',                   'ప్రొబేషన్ కాలం'],
  'working hours':             ['काम के घंटे',                        'పని గంటలు'],
  'month and year':            ['महीना और साल',                      'నెల, సంవత్సరం'],
  'employee number':           ['कर्मचारी नंबर',                       'ఉద్యోగి నంబర్'],
  'days paid':                 ['कितने दिनों का वेतन',                 'ఎన్ని రోజుల జీతం'],
  'last 4 digits of account':  ['खाते के आखिरी 4 अंक',                'ఖాతా చివరి 4 అంకెలు'],
  'date paid':                 ['वेतन देने की तारीख',                  'జీతం ఇచ్చిన తేదీ'],
  'basic':                     ['मूल वेतन',                           'మూల వేతనం'],
  'house rent allowance':      ['मकान किराया भत्ता',                  'ఇంటి అద్దె భత్యం'],
  'other allowances':          ['दूसरे भत्ते',                          'ఇతర భత్యాలు'],
  'provident fund':            ['भविष्य निधि',                        'ప్రావిడెంట్ ఫండ్'],
  'tax deduction':             ['कर कटौती',                          'పన్ను కోత'],
  'other deductions':          ['दूसरी कटौतियाँ',                     'ఇతర కోతలు'],
  'net pay':                   ['कुल देय वेतन',                       'చేతికి వచ్చే జీతం'],
  'present position':          ['मौजूदा पद',                          'ప్రస్తుత హోదా'],
  'new position':              ['नया पद',                            'కొత్త హోదా'],
  'promotion date':            ['पदोन्नति की तारीख',                   'పదోన్నతి తేదీ'],
  'new salary':                ['नया वेतन',                          'కొత్త జీతం'],
  'what it recognises':        ['किस बात के लिए पदोन्नति',             'దేనికి గుర్తింపుగా'],
  'first second or final':     ['पहली, दूसरी या अंतिम',               'మొదటి, రెండవ లేదా చివరి'],
  'what must change':          ['क्या सुधार चाहिए',                   'ఏ మార్పు కావాలి'],
  'date to improve by':        ['सुधार की आखिरी तारीख',               'మార్పుకు గడువు తేదీ'],
  'main responsibilities':     ['मुख्य ज़िम्मेदारियाँ',                  'ముఖ్యమైన బాధ్యతలు'],
  'resignation date':          ['इस्तीफ़े की तारीख',                    'రాజీనామా తేదీ'],
  'college name':              ['कॉलेज का नाम',                      'కళాశాల పేరు'],
  'department or field':       ['विभाग या क्षेत्र',                      'విభాగం లేదా రంగం'],
  'project or work done':      ['कौन सा प्रोजेक्ट या काम किया',         'చేసిన ప్రాజెక్ట్ లేదా పని'],
  'guide name':                ['मार्गदर्शक का नाम',                   'మార్గదర్శకుల పేరు'],
  'person taking over':        ['काम सँभालने वाले का नाम',            'పని తీసుకునేవారి పేరు'],

  'name of the public office': ['सरकारी कार्यालय का नाम',             'ప్రభుత్వ కార్యాలయం పేరు'],
  'information wanted':        ['कौन सी सूचना चाहिए',                 'ఏ సమాచారం కావాలి'],
  'period it is about':        ['किस अवधि की सूचना',                  'ఏ కాలానికి సంబంధించినది'],
  'paper copies or email':     ['कागज़ पर या ईमेल से',                  'కాగితంపై లేదా ఈమెయిల్ ద్వారా'],
  'fee paid':                  ['आवेदन शुल्क',                        'దరఖాస్తు రుసుము'],
  'how the fee is paid':       ['शुल्क देने का तरीका',                  'రుసుము చెల్లించిన విధానం'],
  'new name':                  ['नया नाम',                           'కొత్త పేరు'],
  'old name':                  ['पुराना नाम',                         'పాత పేరు'],
  'reason for the change':     ['नाम बदलने का कारण',                 'పేరు మార్పుకు కారణం'],

  'company phone':             ['कंपनी का फ़ोन नंबर',                  'కంపెనీ ఫోన్ నంబర్'],
  'pay by date':               ['किस तारीख तक भुगतान करना है',         'ఏ తేదీలోపు చెల్లించాలి'],
  'item 1 name':               ['पहली वस्तु का नाम',                  'మొదటి వస్తువు పేరు'],
  'item 1 quantity':           ['पहली वस्तु की मात्रा',                 'మొదటి వస్తువు పరిమాణం'],
  'item 1 price':              ['पहली वस्तु की दर',                    'మొదటి వస్తువు ధర'],
  'item 1 amount':             ['पहली वस्तु की रकम',                  'మొదటి వస్తువు విలువ'],
  'how to pay':                ['भुगतान कहाँ और कैसे करें',             'ఎక్కడ, ఎలా చెల్లించాలి'],
  'company gstin':             ['कंपनी का GSTIN',                    'కంపెనీ GSTIN'],
  'customer gstin':            ['ग्राहक का GSTIN',                    'కస్టమర్ GSTIN'],
  'place of supply':           ['आपूर्ति का स्थान',                     'సరఫరా స్థలం'],
  'hsn or sac code':           ['HSN या SAC कोड',                    'HSN లేదా SAC కోడ్'],
  'taxable value':             ['कर योग्य रकम',                       'పన్ను వర్తించే విలువ'],
  'gst percent':               ['GST कितने प्रतिशत',                  'GST ఎంత శాతం'],
  'gst amount':                ['GST की रकम',                        'GST మొత్తం'],
  'cgst amount':               ['CGST की रकम',                       'CGST మొత్తం'],
  'sgst amount':               ['SGST की रकम',                       'SGST మొత్తం'],
  'igst amount':               ['IGST की रकम',                       'IGST మొత్తం'],
  'total to pay':              ['कुल भुगतान की रकम',                  'చెల్లించాల్సిన మొత్తం'],
  'quotation number':          ['कोटेशन नंबर',                        'కొటేషన్ నంబర్'],
  'payment terms':             ['भुगतान की शर्तें',                     'చెల్లింపు షరతులు'],
  'when it will be ready':     ['कब तक तैयार होगा',                   'ఎప్పటికి సిద్ధమవుతుంది'],
  'order number':              ['ऑर्डर नंबर',                         'ఆర్డర్ నంబర్'],
  'deliver by date':           ['डिलीवरी की आखिरी तारीख',             'డెలివరీ గడువు తేదీ'],
  'supplier name':             ['सप्लायर का नाम',                     'సరఫరాదారు పేరు'],
  'supplier address':          ['सप्लायर का पता',                     'సరఫరాదారు చిరునామా'],
  'delivery address':          ['डिलीवरी का पता',                     'డెలివరీ చిరునామా'],
  'note number':               ['चालान नंबर',                         'చలాన్ నంబర్'],
  'received from':             ['रकम देने वाले का नाम',                'డబ్బు ఇచ్చినవారి పేరు'],
  'what it was for':           ['किस चीज़ का भुगतान',                 'దేని కోసం చెల్లింపు'],
  'voucher number':            ['वाउचर नंबर',                        'వోచర్ నంబర్'],
  'paid to':                   ['किन्हें भुगतान किया गया',               'ఎవరికి చెల్లించారు'],
  'expense head':              ['खर्च का मद',                         'ఖర్చు పద్దు'],
  'credit note number':        ['क्रेडिट नोट नंबर',                     'క్రెడిట్ నోట్ నంబర్'],
  'reason for the credit':     ['क्रेडिट देने का कारण',                 'క్రెడిట్ ఇవ్వడానికి కారణం'],
  'proposal title':            ['प्रस्ताव का शीर्षक',                   'ప్రతిపాదన శీర్షిక'],
  'what the customer needs':   ['ग्राहक की ज़रूरत',                    'కస్టమర్ అవసరం'],
  'what you will do':          ['आप क्या करेंगे',                      'మీరు ఏం చేస్తారు'],
  'total price':               ['कुल कीमत',                          'మొత్తం ధర'],
  'reply by date':             ['जवाब देने की आखिरी तारीख',            'సమాధానం గడువు తేదీ'],

  'provider name':             ['सेवा देने वाले का नाम',                'సేవ అందించేవారి పేరు'],
  'provider address':          ['सेवा देने वाले का पता',                'సేవ అందించేవారి చిరునామా'],
  'client name':               ['सेवा लेने वाले का नाम',                'సేవ పొందేవారి పేరు'],
  'client address':            ['सेवा लेने वाले का पता',                'సేవ పొందేవారి చిరునామా'],
  'the work to be done':       ['कौन सा काम करना है',                 'చేయాల్సిన పని'],
  'finish date':               ['काम पूरा करने की तारीख',             'పని పూర్తి చేసే తేదీ'],
  'total fee':                 ['कुल फ़ीस',                           'మొత్తం ఫీజు'],
  'when it is paid':           ['भुगतान कब होगा',                     'ఎప్పుడు చెల్లిస్తారు'],
  'freelancer name':           ['फ़्रीलांसर का नाम',                    'ఫ్రీలాన్సర్ పేరు'],
  'number of changes':         ['कितनी बार बदलाव',                   'ఎన్నిసార్లు మార్పులు'],
  'first draft date':          ['पहला प्रारूप देने की तारीख',            'మొదటి ప్రతి ఇచ్చే తేదీ'],
  'advance amount':            ['पेशगी रकम',                         'ముందస్తు మొత్తం'],
  'first party name':          ['पहले पक्ष का नाम',                   'మొదటి పక్షం పేరు'],
  'first party address':       ['पहले पक्ष का पता',                   'మొదటి పక్షం చిరునామా'],
  'second party name':         ['दूसरे पक्ष का नाम',                   'రెండవ పక్షం పేరు'],
  'second party address':      ['दूसरे पक्ष का पता',                   'రెండవ పక్షం చిరునామా'],
  'what you will discuss':     ['किस विषय पर बातचीत होगी',           'ఏ విషయం గురించి చర్చ'],
  'first partner name':        ['पहले साझेदार का नाम',                'మొదటి భాగస్వామి పేరు'],
  'first partner address':     ['पहले साझेदार का पता',                'మొదటి భాగస్వామి చిరునామా'],
  'second partner name':       ['दूसरे साझेदार का नाम',                'రెండవ భాగస్వామి పేరు'],
  'second partner address':    ['दूसरे साझेदार का पता',                'రెండవ భాగస్వామి చిరునామా'],
  'kind of business':          ['कारोबार का प्रकार',                   'వ్యాపారం రకం'],
  'business name':             ['कारोबार का नाम',                    'వ్యాపారం పేరు'],
  'business address':          ['कारोबार का पता',                    'వ్యాపారం చిరునామా'],
  'first partner amount':      ['पहले साझेदार की लगाई रकम',           'మొదటి భాగస్వామి పెట్టుబడి'],
  'second partner amount':     ['दूसरे साझेदार की लगाई रकम',           'రెండవ భాగస్వామి పెట్టుబడి'],
  'first partner share':       ['पहले साझेदार का हिस्सा',              'మొదటి భాగస్వామి వాటా'],
  'second partner share':      ['दूसरे साझेदार का हिस्सा',              'రెండవ భాగస్వామి వాటా'],
  'who signs cheques':         ['चेक पर हस्ताक्षर कौन करेगा',          'చెక్కులపై ఎవరు సంతకం చేస్తారు'],
  'time to pay the share':     ['हिस्सा चुकाने का समय',                'వాటా చెల్లించే గడువు'],
  'who settles disagreements': ['मतभेद कौन सुलझाएगा',                'విభేదాలను ఎవరు పరిష్కరిస్తారు'],

  'event name':                ['कार्यक्रम का नाम',                    'కార్యక్రమం పేరు'],
  'event date':                ['कार्यक्रम की तारीख',                   'కార్యక్రమం తేదీ'],
  'number of guests':          ['मेहमानों की संख्या',                   'అతిథుల సంఖ్య'],
  'where you are going':       ['कहाँ जाना है',                       'ఎక్కడికి వెళ్తున్నారు'],
  'school or company name':    ['स्कूल या कंपनी का नाम',               'పాఠశాల లేదా కంపెనీ పేరు'],
  'achievement':               ['उपलब्धि',                           'సాధించిన విజయం'],
  'event or course name':      ['कार्यक्रम या कोर्स का नाम',             'కార్యక్రమం లేదా కోర్సు పేరు'],
  'first signature name':      ['पहले हस्ताक्षर का नाम',               'మొదటి సంతకం పేరు'],
  'second signature name':     ['दूसरे हस्ताक्षर का नाम',               'రెండవ సంతకం పేరు'],
  'place of the event':        ['कार्यक्रम की जगह',                    'కార్యక్రమం జరిగిన స్థలం'],

  'a few lines about you':     ['अपने बारे में कुछ पंक्तियाँ',             'మీ గురించి కొన్ని మాటలు'],
  'latest job title':          ['सबसे हाल का पद',                    'ఇటీవలి ఉద్యోగ హోదా'],
  'latest employer':           ['सबसे हाल की कंपनी',                 'ఇటీవలి కంపెనీ పేరు'],
  'years worked there':        ['वहाँ काम के साल',                    'అక్కడ పనిచేసిన సంవత్సరాలు'],
  'what you did and achieved': ['वहाँ किया काम और उपलब्धियाँ',        'అక్కడ చేసిన పని, సాధించినవి'],
  'highest qualification':     ['सबसे ऊँची डिग्री या कक्षा',            'అత్యున్నత విద్యార్హత'],
  'your skills':               ['आपके हुनर',                         'మీ నైపుణ్యాలు'],
  'languages you know':        ['आप कौन सी भाषाएँ जानते हैं',          'మీకు తెలిసిన భాషలు'],
  'report title':              ['रिपोर्ट का शीर्षक',                    'నివేదిక శీర్షిక'],
  'meeting name':              ['बैठक का नाम',                       'సమావేశం పేరు'],
  'place or link':             ['बैठक की जगह या लिंक',                'సమావేశం స్థలం లేదా లింక్'],
  'who came':                  ['कौन-कौन आए',                       'ఎవరెవరు వచ్చారు'],
  'time':                      ['समय',                              'సమయం'],
  'aim of the meeting':        ['बैठक का उद्देश्य',                     'సమావేశం ఉద్దేశం'],
  'project name':              ['प्रोजेक्ट का नाम',                     'ప్రాజెక్ట్ పేరు'],
  'project lead':              ['प्रोजेक्ट प्रमुख का नाम',               'ప్రాజెక్ట్ నాయకుల పేరు'],
  'goal':                      ['लक्ष्य',                              'లక్ష్యం'],
  'name of the procedure':     ['प्रक्रिया का नाम',                    'విధానం పేరు'],
  'version':                   ['संस्करण',                            'వెర్షన్'],
  'who keeps it up to date':   ['इसे कौन अपडेट रखता है',              'దీనిని ఎవరు అప్‌డేట్ చేస్తారు'],
  'checklist name':            ['सूची का नाम',                        'జాబితా పేరు'],
  'form name':                 ['फ़ॉर्म का नाम',                       'ఫారం పేరు'],
  'presentation title':        ['प्रस्तुति का शीर्षक',                   'ప్రజెంటేషన్ శీర్షిక'],
  'what the sheet is about':   ['जानकारी किस विषय पर है',             'సమాచారం ఏ విషయం గురించి'],

  'name of the occasion':      ['समारोह का नाम',                     'శుభకార్యం పేరు'],
  'who it is for':             ['किसका समारोह है',                    'ఎవరి శుభకార్యం'],
  'date of the occasion':      ['समारोह की तारीख',                    'శుభకార్యం తేదీ'],
  'time it starts':            ['शुरू होने का समय',                    'మొదలయ్యే సమయం'],
  'venue name':                ['समारोह स्थल का नाम',                 'వేదిక పేరు'],
  'venue address':             ['समारोह स्थल का पता',                 'వేదిక చిరునామా'],
  'hosted by':                 ['निमंत्रण देने वाले का नाम',              'ఆహ్వానించేవారి పేరు'],
  'host phone':                ['निमंत्रण देने वाले का फ़ोन नंबर',         'ఆహ్వానించేవారి ఫోన్ నంబర్']
};

DOC_TYPES.push(...(() => {
  const { p, mid, right, list, table, facts, signs, note, drop } = DOC_KIT, out = [];
  const named = (at, html) => html.replace(/\{([^}]+)\}/g, (_, k) => { if (!DOC_BLANKS[k]) throw new Error(`No blank called ${k}`); return `[${DOC_BLANKS[k][at]}]`; });
  /** The Hindi and the Telugu one of a document: each a [label, content]. */
  const translated = (id, hi, te) => {
    const en = DOC_TYPES.find(t => t.id === id);
    return [['hi', 0, hi], ['te', 1, te]].map(([lang, at, [label, content]]) => ({ ...en, id: `${id}-${lang}`, lang, label, name: label, detail: { 'lost-card': 'Lost card letter. Call and block the card first', 'wrong-transaction': 'Wrong UPI or bank transaction. For fraud, call 1930 first' }[id] || en.label, content: named(at, content),
        ...((en.page?.sides && en.page.sides.l < 3) || /^(nda|appointment-letter|service-agreement|freelance-contract)$/.test(id) ? { page: { ...en.page, margin: 'custom', sides: { t: 1.4, r: 2, b: 1.6, l: 2 } } } : {}) }));
  };
  const add = (id, hi, te) => out.push(...translated(id, hi, te));

  const hindi = ({ from, to, subject, hello = 'महोदय/महोदया,', body, bye = 'धन्यवाद सहित,', sign = '{your name}<br>{your phone}' }) =>
    p(...[from, to && `सेवा में,<br>${to}`, '{date}', subject && `<b>विषय: ${subject}</b>`].filter(Boolean)) + p(hello, ...body, bye) + `<p><br></p><p>${sign}</p>`;
  const telugu = ({ from, to, subject, hello = 'అయ్యా/అమ్మా,', body, bye = ['ధన్యవాదాలు.', 'ఇట్లు,'], sign = '{your name}<br>{your phone}' }) =>
    p(...[from, '{date}', to, subject && `<b>విషయం: ${subject}</b>`].filter(Boolean)) + p(hello, ...body, ...bye) + `<p><br></p><p>${sign}</p>`;

  /* ---------- leave ---------- */
  add('leave-application',
    ['छुट्टी का आवेदन', hindi({
      to: 'प्रबंधक<br>{company name}', subject: '{first day of leave date} से {last day of leave date} तक छुट्टी के लिए आवेदन',
      body: ['निवेदन है कि {reason for leave} के कारण मुझे {first day of leave date} से {last day of leave date} तक छुट्टी चाहिए।', 'मेरी अनुपस्थिति में मेरे काम की ज़िम्मेदारी {who covers for you} की होगी। कोई ज़रूरी बात हो तो मुझसे {your phone} पर संपर्क किया जा सकता है।', 'कृपया मेरी छुट्टी स्वीकृत करें।'], sign: '{your name}<br>{your address}' })],
    ['సెలవు దరఖాస్తు', telugu({
      to: 'మేనేజర్ గారికి,<br>{company name}', subject: '{first day of leave date} నుండి {last day of leave date} వరకు సెలవు కోసం దరఖాస్తు',
      body: ['{reason for leave} కారణంగా నాకు {first day of leave date} నుండి {last day of leave date} వరకు సెలవు కావాలి.', 'నేను లేని సమయంలో నా పనిని {who covers for you} గారు చూసుకుంటారు. అత్యవసరమైతే నన్ను {your phone} నంబర్‌లో సంప్రదించవచ్చు.', 'దయచేసి నా సెలవును మంజూరు చేయండి.'], sign: '{your name}<br>{your address}' })]);

  add('school-leave',
    ['स्कूल से छुट्टी का आवेदन', hindi({
      to: 'कक्षा अध्यापक/अध्यापिका<br>{school name}', subject: '{student name} के लिए छुट्टी का आवेदन',
      body: ['निवेदन है कि {reason for leave} के कारण {student name} (कक्षा {class and section}, रोल नंबर {roll number}) का {first day of leave date} से {last day of leave date} तक स्कूल आना संभव नहीं होगा।', 'कृपया इन दिनों की छुट्टी स्वीकृत करें। छूटी हुई पढ़ाई हम घर पर पूरी करवा देंगे।'], sign: '{parent name}<br>{parent phone}' })],
    ['పాఠశాల సెలవు చీటీ', telugu({
      to: 'తరగతి ఉపాధ్యాయులకు,<br>{school name}', subject: '{student name} కోసం సెలవు చీటీ',
      body: ['{reason for leave} కారణంగా {student name} (తరగతి: {class and section}, రోల్ నంబర్: {roll number}) {first day of leave date} నుండి {last day of leave date} వరకు పాఠశాలకు రాలేరు.', 'దయచేసి ఈ రోజులకు సెలవు మంజూరు చేయండి. తప్పిపోయిన పాఠాలను ఇంటి దగ్గర చదివిస్తాము.'], sign: '{parent name}<br>{parent phone}' })]);

  /* ---------- police ---------- */
  add('police-complaint',
    ['पुलिस शिकायत', hindi({
      to: 'थाना प्रभारी<br>{police station}', subject: '{what it is about} के संबंध में शिकायत',
      body: ['मेरा नाम {your name} है। मेरा पता: {your address}', 'घटना की तारीख {date it happened}, समय {time it happened} और जगह {place it happened} है। घटना का विवरण यह है:', '{what happened}', 'गवाह या संदिग्ध लोग: {names if known}', 'आपसे अनुरोध है कि मेरी शिकायत दर्ज करके उचित कार्रवाई करें और मुझे इसकी एक प्रति दें।'] })],
    ['పోలీసు ఫిర్యాదు', telugu({
      to: 'స్టేషన్ హౌస్ ఆఫీసర్ గారికి,<br>{police station}', subject: '{what it is about} గురించి ఫిర్యాదు',
      body: ['నా పేరు {your name}. నా చిరునామా: {your address}', 'సంఘటన జరిగిన తేదీ {date it happened}, సమయం {time it happened}, స్థలం {place it happened}. జరిగిన విషయం ఇది:', '{what happened}', 'సాక్షులు లేదా అనుమానితులు: {names if known}', 'నా ఫిర్యాదును నమోదు చేసి, తగిన చర్య తీసుకుని, నాకు ఒక కాపీ ఇవ్వవలసిందిగా కోరుతున్నాను.'] })]);

  add('lost-report',
    ['खोई हुई वस्तु की सूचना', hindi({
      to: 'थाना प्रभारी<br>{police station}', subject: '{what was lost} खोने की सूचना',
      body: ['मेरा नाम {your name} है। मेरा पता: {your address}', '{date lost} को {place lost} के आस-पास मेरी यह वस्तु खो गई: {what was lost}। उस पर लिखा नंबर: {number on it}।', 'बहुत ढूँढ़ने पर भी वह नहीं मिली। कृपया यह सूचना दर्ज करके मुझे इसकी एक प्रति दें, ताकि उसकी जगह दूसरी बनवाई जा सके।'] })],
    ['పోయిన వస్తువు ఫిర్యాదు', telugu({
      to: 'స్టేషన్ హౌస్ ఆఫీసర్ గారికి,<br>{police station}', subject: '{what was lost} పోయినట్లు ఫిర్యాదు',
      body: ['నా పేరు {your name}. నా చిరునామా: {your address}', '{date lost} తేదీన {place lost} దగ్గర నా వస్తువు పోయింది: {what was lost}. దానిపై ఉన్న నంబర్: {number on it}.', 'ఎంత వెతికినా అది దొరకలేదు. ఈ ఫిర్యాదును నమోదు చేసి నాకు ఒక కాపీ ఇవ్వవలసిందిగా కోరుతున్నాను. కొత్తది పొందడానికి ఆ కాపీ అవసరం.'] })]);

  /* ---------- bank ---------- */
  const hb = 'शाखा प्रबंधक<br>{bank name}<br>{branch}', tb = 'బ్రాంచ్ మేనేజర్ గారికి,<br>{bank name}<br>{branch}';
  add('bank-address-change',
    ['बैंक में पता बदलने का पत्र', hindi({ to: hb, subject: 'पता बदलने के लिए आवेदन',
      body: ['आपकी शाखा में मेरा खाता है। खाता नंबर: {account number}।', 'मेरा पता बदल गया है। कृपया अपने रिकॉर्ड में नया पता दर्ज करें।', '<b>पुराना पता:</b> {old address}', '<b>नया पता:</b> {new address}', 'नए पते के प्रमाण की प्रति साथ में लगी है।'] })],
    ['బ్యాంకులో చిరునామా మార్పు లేఖ', telugu({ to: tb, subject: 'చిరునామా మార్పు కోసం దరఖాస్తు',
      body: ['మీ బ్రాంచ్‌లో నాకు ఖాతా ఉంది. ఖాతా నంబర్: {account number}.', 'నా చిరునామా మారింది. దయచేసి మీ రికార్డులలో కొత్త చిరునామాను నమోదు చేయండి.', '<b>పాత చిరునామా:</b> {old address}', '<b>కొత్త చిరునామా:</b> {new address}', 'కొత్త చిరునామా రుజువు కాపీని జతచేశాను.'] })]);
  add('cheque-book',
    ['चेक बुक के लिए आवेदन', hindi({ to: hb, subject: 'नई चेक बुक के लिए आवेदन',
      body: ['कृपया मेरे खाते के लिए {number of leaves} पन्नों की चेक बुक जारी करें। खाता नंबर: {account number}।', 'इसे मेरे दर्ज पते पर भेज दें। कोई शुल्क हो तो इसी खाते से काट लें।'] })],
    ['చెక్ బుక్ కోసం దరఖాస్తు', telugu({ to: tb, subject: 'కొత్త చెక్ బుక్ కోసం దరఖాస్తు',
      body: ['దయచేసి నా ఖాతాకు {number of leaves} చెక్కులు ఉన్న చెక్ బుక్ ఇవ్వండి. ఖాతా నంబర్: {account number}.', 'దానిని మీ దగ్గర నమోదైన నా చిరునామాకు పంపండి. ఏదైనా రుసుము ఉంటే ఇదే ఖాతా నుండి తీసుకోండి.'] })]);
  add('account-closing',
    ['खाता बंद करने का पत्र', hindi({ to: hb, subject: 'मेरा खाता बंद करने के लिए आवेदन',
      body: ['कृपया मेरा खाता बंद कर दें। खाता नंबर: {account number}।', 'बची हुई रकम इस खाते में भेज दें:<br>खाता नंबर: {account to pay into}<br>बैंक: {bank of that account}<br>IFSC: {ifsc code}', 'बचे हुए चेक और कार्ड इस पत्र के साथ लौटाए जा रहे हैं।'] })],
    ['ఖాతా మూసివేత లేఖ', telugu({ to: tb, subject: 'నా ఖాతా మూసివేత కోసం దరఖాస్తు',
      body: ['దయచేసి నా ఖాతాను మూసివేయండి. ఖాతా నంబర్: {account number}.', 'మిగిలిన మొత్తాన్ని ఈ ఖాతాకు పంపండి:<br>ఖాతా నంబర్: {account to pay into}<br>బ్యాంకు: {bank of that account}<br>IFSC: {ifsc code}', 'వాడని చెక్కులను, కార్డును ఈ లేఖతో పాటు తిరిగి ఇస్తున్నాను.'] })]);
  add('lost-card',
    ['कार्ड खोने की सूचना', hindi({ to: hb, subject: '{debit or credit} कार्ड खोने की सूचना',
      body: ['मेरा {debit or credit} कार्ड {date lost} को खो गया है। कार्ड के आखिरी 4 अंक: {last 4 digits of card}। खाता नंबर: {account number}।', 'कार्ड बंद करने का अनुरोध पहले ही किया जा चुका है। अनुरोध नंबर: {request number}।', 'कृपया मुझे नया कार्ड भेजें, और उस तारीख के बाद हुए हर भुगतान की जानकारी दें।'] })],
    ['కార్డు పోయినట్లు లేఖ', telugu({ to: tb, subject: '{debit or credit} కార్డు పోయినట్లు సమాచారం',
      body: ['నా {debit or credit} కార్డు {date lost} తేదీన పోయింది. కార్డు చివరి 4 అంకెలు: {last 4 digits of card}. ఖాతా నంబర్: {account number}.', 'కార్డును బ్లాక్ చేయమని ఇప్పటికే కోరాను. అభ్యర్థన నంబర్: {request number}.', 'దయచేసి నాకు కొత్త కార్డు పంపండి. ఆ తేదీ తర్వాత జరిగిన చెల్లింపుల వివరాలు తెలియజేయండి.'] })]);

  /* ---------- school and work ---------- */
  add('fee-concession',
    ['फ़ीस में छूट का आवेदन', hindi({
      to: 'प्रधानाचार्य<br>{school name}<br>{school address}', subject: '{student name} की फ़ीस में छूट के लिए आवेदन',
      body: ['यह आवेदन {student name} के लिए है। कक्षा {class and section}, रोल नंबर {roll number}।', 'इस साल पूरी फ़ीस देना हमारे लिए संभव नहीं है। कारण: {reason for the request}', 'हमारे परिवार की सालाना आय लगभग ₹{yearly family income} है। कृपया यह छूट दें: {concession asked for}।', 'साथ लगे कागज़ात: {papers attached}', 'आपकी मदद के लिए हम आभारी रहेंगे।'], sign: '{parent name}<br>{parent phone}' })],
    ['ఫీజు రాయితీ దరఖాస్తు', telugu({
      to: 'ప్రధానోపాధ్యాయులకు,<br>{school name}<br>{school address}', subject: '{student name} ఫీజులో రాయితీ కోసం దరఖాస్తు',
      body: ['{student name} మీ పాఠశాలలో చదువుతున్నారు. తరగతి: {class and section}, రోల్ నంబర్: {roll number}.', 'ఈ సంవత్సరం పూర్తి ఫీజు చెల్లించడం మాకు సాధ్యం కావడం లేదు. కారణం: {reason for the request}', 'మా కుటుంబ వార్షిక ఆదాయం సుమారు ₹{yearly family income}. దయచేసి ఈ రాయితీ ఇవ్వండి: {concession asked for}.', 'జతచేసిన పత్రాలు: {papers attached}', 'మీ సహాయానికి కృతజ్ఞులమై ఉంటాము.'], sign: '{parent name}<br>{parent phone}' })]);
  add('joining-letter',
    ['काम पर आने का पत्र', hindi({
      to: 'एचआर प्रबंधक<br>{company name}', subject: '{job title} के पद पर काम शुरू करने की सूचना',
      body: ['{offer letter date} के ऑफ़र लेटर के लिए धन्यवाद। मुझे यह प्रस्ताव स्वीकार है।', '{department} विभाग में {job title} के पद पर मेरा काम {joining date} से शुरू होगा।', 'साथ लगे कागज़ात: {papers attached}', 'कंपनी के नियमों का पालन और अपना काम पूरी लगन से करना मेरी ज़िम्मेदारी होगी।'], sign: '{your name}<br>{your address}<br>{your phone}' })],
    ['ఉద్యోగంలో చేరిక లేఖ', telugu({
      to: 'హెచ్‌ఆర్ మేనేజర్ గారికి,<br>{company name}', subject: '{job title} హోదాలో ఉద్యోగంలో చేరుతున్నట్లు సమాచారం',
      body: ['{offer letter date} తేదీన ఇచ్చిన ఆఫర్ లెటర్‌కు ధన్యవాదాలు. నేను దానిని అంగీకరిస్తున్నాను.', 'నేను {joining date} నుండి {department} విభాగంలో {job title} హోదాలో చేరుతున్నాను.', 'జతచేసిన పత్రాలు: {papers attached}', 'కంపెనీ నియమాలను పాటిస్తూ, నా పనిని శ్రద్ధగా చేస్తాను.'], sign: '{your name}<br>{your address}<br>{your phone}' })]);

  /* ---------- more for the bank ---------- */
  add('wrong-transaction',
    ['गलत लेन-देन की शिकायत', hindi({ to: hb, subject: '{date of payment} को ₹{amount sent} के गलत लेन-देन की शिकायत',
      body: ['यह शिकायत मेरे खाते से हुए एक भुगतान के बारे में है। खाता नंबर: {account number}।', 'तारीख और समय: {date of payment}, {time of payment}<br>रकम: ₹{amount sent}<br>किससे भेजी गई: {upi neft imps or rtgs}<br>रेफ़रेंस नंबर: {payment reference or utr number}<br>रकम यहाँ गई: {account or upi id it went to}<br>रकम यहाँ जानी थी: {account or upi id it was meant for}', 'क्या गलती हुई: {what went wrong}', 'कृपया मेरी शिकायत दर्ज करें, दूसरे बैंक से रकम रोककर लौटाने को कहें और मुझे शिकायत नंबर दें। भुगतान का प्रमाण साथ में लगा है।'] })],
    ['తప్పు లావాదేవీ ఫిర్యాదు', telugu({ to: tb, subject: '{date of payment} తేదీన ₹{amount sent} తప్పు లావాదేవీ గురించి ఫిర్యాదు',
      body: ['ఈ ఫిర్యాదు నా ఖాతా నుండి జరిగిన ఒక చెల్లింపు గురించి. ఖాతా నంబర్: {account number}.', 'తేదీ, సమయం: {date of payment}, {time of payment}<br>మొత్తం: ₹{amount sent}<br>పంపిన విధానం: {upi neft imps or rtgs}<br>రిఫరెన్స్ నంబర్: {payment reference or utr number}<br>డబ్బు ఇక్కడికి వెళ్లింది: {account or upi id it went to}<br>డబ్బు ఇక్కడికి వెళ్లాలి: {account or upi id it was meant for}', 'జరిగిన పొరపాటు: {what went wrong}', 'దయచేసి నా ఫిర్యాదును నమోదు చేయండి, డబ్బును ఆపి తిరిగి ఇవ్వమని అవతలి బ్యాంకును కోరండి, నాకు ఫిర్యాదు నంబర్ ఇవ్వండి. చెల్లింపు రుజువును జతచేశాను.'] })]);
  add('loan-closure',
    ['लोन बंद करने का पत्र', hindi({ to: hb, subject: 'लोन बंद करने और बकाया नहीं प्रमाण पत्र (NOC) के लिए आवेदन',
      body: ['मेरा लोन पूरा चुका दिया गया है।', 'लोन का प्रकार: {type of loan}<br>लोन खाता नंबर: {loan account number}<br>आखिरी भुगतान: ₹{last payment amount}, {last payment date}', 'कृपया मुझे ये दें:<br>1. बकाया नहीं प्रमाण पत्र (NOC) और लोन का अंतिम विवरण।<br>2. मेरे मूल कागज़ात: {papers the bank holds}<br>3. संपत्ति या वाहन के रिकॉर्ड से बैंक का नाम हटाने का पत्र, अगर वह दर्ज है।', 'भारतीय रिज़र्व बैंक के नियम के अनुसार पूरे भुगतान के 30 दिनों के अंदर कागज़ात लौटा दें, और क्रेडिट ब्यूरो को लोन बंद होने की सूचना दें।'] })],
    ['రుణం ముగింపు లేఖ', telugu({ to: tb, subject: 'రుణం ముగింపు, బకాయి లేదనే ధృవపత్రం (NOC) కోసం దరఖాస్తు',
      body: ['నా రుణాన్ని పూర్తిగా చెల్లించాను.', 'రుణం రకం: {type of loan}<br>రుణ ఖాతా నంబర్: {loan account number}<br>చివరి చెల్లింపు: ₹{last payment amount}, {last payment date}', 'దయచేసి నాకు ఇవి ఇవ్వండి:<br>1. బకాయి లేదనే ధృవపత్రం (NOC), రుణం తుది స్టేట్‌మెంట్.<br>2. నా అసలు పత్రాలు: {papers the bank holds}<br>3. ఆస్తి లేదా వాహనం రికార్డులలో బ్యాంకు పేరు ఉంటే, దానిని తొలగించడానికి లేఖ.', 'భారతీయ రిజర్వ్ బ్యాంకు నియమం ప్రకారం పూర్తి చెల్లింపు జరిగిన 30 రోజులలోపు పత్రాలను తిరిగి ఇవ్వండి. రుణం ముగిసినట్లు క్రెడిట్ బ్యూరోలకు తెలియజేయండి.'] })]);

  /* ---------- sworn statements and the consumer commission ---------- */
  const line = '____________________<br>';
  const oath = ({ title, open, facts: said, place, check, checked, who, legal }) => `<h1 class="title" style="text-align:center">${title}</h1>` + p(open) + list('ol', said) + p(place) + right(line + who) + `<h2>${check}</h2>` + p(checked) + right(line + who) + note(legal);
  const oathHi = (said, more = '') => oath({ title: 'शपथ पत्र', open: 'मेरा नाम {your name} है। पिता या पति का नाम {father or husband name}, उम्र {age} वर्ष, पता {your address}। मेरा शपथपूर्वक कथन है:', facts: [...said, 'यहाँ लिखी हर बात मेरी जानकारी के अनुसार सच है और कुछ भी छिपाया नहीं गया है।'],
    place: 'स्थान: {place}<br>तारीख: {date}', check: 'सत्यापन', checked: '{place} में {date} को सत्यापित किया जाता है कि इस शपथ पत्र की सभी बातें सच और सही हैं।', who: 'शपथकर्ता',
    legal: `शपथ पत्र तभी मान्य होता है जब वह आपके राज्य के अनुसार सही स्टाम्प पेपर पर हो और नोटरी या मजिस्ट्रेट के सामने उस पर हस्ताक्षर किए जाएँ। किसी वकील ने इसकी जाँच नहीं की है।${more}` });
  const oathTe = (said, more = '') => oath({ title: 'ప్రమాణ పత్రం', open: 'నా పేరు {your name}. తండ్రి లేదా భర్త పేరు {father or husband name}, వయస్సు {age} సంవత్సరాలు, చిరునామా {your address}. నేను ప్రమాణం చేసి తెలియజేసేది ఏమనగా:', facts: [...said, 'ఇక్కడ రాసినవన్నీ నాకు తెలిసినంతవరకు నిజం, ఏ విషయాన్నీ దాచలేదు.'],
    place: 'స్థలం: {place}<br>తేదీ: {date}', check: 'ధృవీకరణ', checked: 'ఈ ప్రమాణ పత్రంలోని విషయాలన్నీ నిజమని, సరైనవని {place} వద్ద {date} తేదీన ధృవీకరిస్తున్నాను.', who: 'ప్రమాణకర్త',
    legal: `మీ రాష్ట్రం కోరే స్టాంప్ పేపర్‌పై ఉండి, నోటరీ లేదా మేజిస్ట్రేట్ ఎదుట సంతకం చేసినప్పుడే ప్రమాణ పత్రం చెల్లుతుంది. ఏ న్యాయవాదీ దీనిని పరిశీలించలేదు.${more}` });
  add('affidavit',
    ['शपथ पत्र', oathHi(['{first statement}', '{second statement}', '{third statement}', 'यह शपथ पत्र इस काम के लिए है: {what it is needed for}।'])],
    ['ప్రమాణ పత్రం', oathTe(['{first statement}', '{second statement}', '{third statement}', 'ఈ ప్రమాణ పత్రం దీని కోసం ఇస్తున్నాను: {what it is needed for}.'])]);
  add('gap-affidavit',
    ['पढ़ाई में अंतराल का शपथ पत्र', oathHi(['मेरी आखिरी परीक्षा: {last exam passed}। कॉलेज या स्कूल: {college or school}। पास होने का साल: {year passed}।', '{gap start date} से {gap end date} तक किसी भी स्कूल, कॉलेज या विश्वविद्यालय में मेरी पढ़ाई नहीं हुई।', 'इस अंतराल का कारण: {reason for the gap}', 'यह शपथ पत्र {college applying to} में {course applying for} में प्रवेश के लिए है।'], ' कई कॉलेजों का अपना फ़ॉर्म होता है, इसलिए पहले पूछ लें।')],
    ['చదువులో విరామ ప్రమాణ పత్రం', oathTe(['నేను చివరగా పాసైన పరీక్ష: {last exam passed}. కళాశాల లేదా పాఠశాల: {college or school}. పాసైన సంవత్సరం: {year passed}.', '{gap start date} నుండి {gap end date} వరకు నేను ఏ పాఠశాలలో, కళాశాలలో లేదా విశ్వవిద్యాలయంలో చదవలేదు.', 'ఈ విరామానికి కారణం: {reason for the gap}', 'ఈ ప్రమాణ పత్రాన్ని ప్రవేశం కోసం ఇస్తున్నాను. కళాశాల: {college applying to}. కోర్సు: {course applying for}.'], ' చాలా కళాశాలలకు సొంత ఫారం ఉంటుంది, కాబట్టి ముందుగా అడగండి.')]);

  const consumer = ({ court, under, by, against, happened, said, ask, wants, papers, check, checked, place, legal }) => mid(`<b>${court}</b>`, 14) + mid(under) +
    facts([[by, '{your name}<br>{your address}<br>{your phone}'], [against, '{company complained about}<br>{their address}']]) + `<h2>${happened}</h2>` + list('ol', said) + `<h2>${ask}</h2>` + list('ol', wants) + p(papers) + `<h2>${check}</h2>` + p(checked, place) + right(`${line}{your name}`) + note(legal);
  add('consumer-complaint',
    ['उपभोक्ता शिकायत', consumer({ court: 'ज़िला उपभोक्ता विवाद निवारण आयोग, {district}', under: 'उपभोक्ता संरक्षण अधिनियम, 2019 की धारा 35 के तहत शिकायत', by: 'शिकायतकर्ता', against: 'जिसके विरुद्ध शिकायत है', happened: 'क्या हुआ',
      said: ['{date of purchase} को ₹{price paid} में यह खरीदा गया: {product or service}। बिल नंबर: {bill number}।', '{what happened}', '{date you told them} को कंपनी को यह बताया गया। कंपनी का जवाब: {what they replied}'],
      ask: 'मेरा अनुरोध', wants: ['{what you want done}', 'मुझे हुए नुकसान और परेशानी के लिए ₹{compensation amount} और इस शिकायत का खर्च दिलाया जाए।'], papers: 'साथ लगे कागज़ात: {papers attached}',
      check: 'सत्यापन', checked: 'मेरा नाम {your name} है। यहाँ लिखी हर बात मेरी जानकारी के अनुसार सच है।', place: 'स्थान: {place}<br>तारीख: {date}', legal: 'फ़ीस, प्रतियों और शपथ पत्र के बारे में आयोग से पूछ लें। शिकायत आम तौर पर दो साल के अंदर करनी होती है। किसी वकील ने इसकी जाँच नहीं की है।' })],
    ['వినియోగదారుల ఫిర్యాదు', consumer({ court: 'జిల్లా వినియోగదారుల వివాదాల పరిష్కార కమిషన్, {district}', under: 'వినియోగదారుల రక్షణ చట్టం, 2019 సెక్షన్ 35 కింద ఫిర్యాదు', by: 'ఫిర్యాదుదారు', against: 'ఎవరిపై ఫిర్యాదు', happened: 'జరిగిన విషయం',
      said: ['{date of purchase} తేదీన ₹{price paid} చెల్లించి నేను కొన్నది: {product or service}. బిల్లు నంబర్: {bill number}.', '{what happened}', '{date you told them} తేదీన కంపెనీకి ఈ విషయం తెలిపాను. కంపెనీ సమాధానం: {what they replied}'],
      ask: 'నేను కోరేది', wants: ['{what you want done}', 'నాకు కలిగిన నష్టానికి, ఇబ్బందికి ₹{compensation amount}, ఈ ఫిర్యాదు ఖర్చులు ఇప్పించాలి.'], papers: 'జతచేసిన పత్రాలు: {papers attached}',
      check: 'ధృవీకరణ', checked: 'నా పేరు {your name}. ఇక్కడ రాసినవన్నీ నాకు తెలిసినంతవరకు నిజం.', place: 'స్థలం: {place}<br>తేదీ: {date}', legal: 'ఫీజు, కాపీలు, ప్రమాణ పత్రం గురించి కమిషన్‌ను అడగండి. సాధారణంగా రెండు సంవత్సరాలలోపు ఫిర్యాదు చేయాలి. ఏ న్యాయవాదీ దీనిని పరిశీలించలేదు.' })]);

  /* ---------- rent ---------- */
  const legalHi = 'यह केवल एक नमूना है, इसे अपनी ज़रूरत के अनुसार बदलें। यह कानूनी सलाह नहीं है, किसी वकील ने इसकी जाँच नहीं की है, और हर राज्य के नियम अलग होते हैं।';
  const legalTe = 'ఇది ఒక నమూనా మాత్రమే. మీ అవసరానికి తగినట్లు మార్చుకోండి. ఇది న్యాయ సలహా కాదు, ఏ న్యాయవాదీ దీనిని పరిశీలించలేదు, నియమాలు రాష్ట్రాన్ని బట్టి మారుతాయి.';
  const deal = (title, open, parts, a, b, seen, who, legal) => `<h1 class="title" style="text-align:center">${title}</h1>` + p(open) + parts.map(([h, t]) => `<h2>${h}</h2>${p(t)}`).join('') + signs(a, b) + signs(`${seen} 1<br>${who}`, `${seen} 2<br>${who}`).replace(/<br><br>_/g, '<br>_') + note(legal);
  add('rent-agreement',
    ['किरायानामा', deal('किरायानामा', 'यह किरायानामा {date} को {owner name} (मकान मालिक), पता {owner address}, और {tenant name} (किरायेदार), पता {tenant address}, के बीच किया गया है।', [
      ['1. मकान', '{property address}। मकान के साथ मिलेगा: {what is included}।'],
      ['2. अवधि', '{start date} से {end date} तक।'],
      ['3. किराया और जमा राशि', 'किराया ₹{monthly rent} प्रति माह है, जो हर महीने की {day of the month} तारीख तक दिया जाएगा। जमा राशि ₹{deposit} है। किरायेदार के मकान छोड़ने पर यह लौटाई जाएगी। बकाया किराये या नुकसान की रकम इसमें से काटी जाएगी।'],
      ['4. बिल', 'बिजली, पानी और दूसरे बिल भरने की ज़िम्मेदारी {who pays the bills} की है।'],
      ['5. रख-रखाव', 'किरायेदार मकान को साफ़ रखेंगे और बिना पूछे उसमें कोई बदलाव नहीं करेंगे। बड़ी मरम्मत मकान मालिक करवाएँगे।'],
      ['6. नोटिस', 'दोनों में से कोई भी {length of notice} का लिखित नोटिस देकर यह किरायानामा खत्म कर सकता है।'],
      ['7. उपयोग', 'मकान केवल रहने के लिए है। इसे किसी और को किराये पर नहीं दिया जाएगा।']],
      '{owner name}<br>मकान मालिक', '{tenant name}<br>किरायेदार', 'गवाह', 'नाम और पता:',
      legalHi)],
    ['అద్దె ఒప్పందం', deal('అద్దె ఒప్పందం', 'ఈ ఒప్పందం {date} తేదీన {owner name} (యజమాని), చిరునామా {owner address}, మరియు {tenant name} (అద్దెదారు), చిరునామా {tenant address}, మధ్య కుదిరింది.', [
      ['1. ఇల్లు', '{property address}. ఇంటితో పాటు ఇచ్చేవి: {what is included}.'],
      ['2. కాలం', '{start date} నుండి {end date} వరకు.'],
      ['3. అద్దె, అడ్వాన్స్', 'అద్దె నెలకు ₹{monthly rent}. ప్రతి నెల {day of the month} తేదీలోపు చెల్లించాలి. అడ్వాన్స్ ₹{deposit}. అద్దెదారు ఇల్లు ఖాళీ చేసినప్పుడు దీనిని తిరిగి ఇస్తారు. బకాయి అద్దె లేదా నష్టం ఉంటే ఆ మొత్తాన్ని ఇందులో నుండి తీసివేస్తారు.'],
      ['4. బిల్లులు', 'కరెంటు, నీరు, ఇతర బిల్లులు చెల్లించేవారు: {who pays the bills}.'],
      ['5. నిర్వహణ', 'అద్దెదారు ఇంటిని శుభ్రంగా ఉంచాలి, అడగకుండా మార్పులు చేయకూడదు. పెద్ద మరమ్మతులు యజమాని చేయిస్తారు.'],
      ['6. నోటీసు', 'ఇద్దరిలో ఎవరైనా {length of notice} ముందుగా రాతపూర్వక నోటీసు ఇచ్చి ఈ ఒప్పందాన్ని ముగించవచ్చు.'],
      ['7. వాడకం', 'ఈ ఇల్లు నివాసం కోసం మాత్రమే. దీనిని ఇతరులకు అద్దెకు ఇవ్వకూడదు.']],
      '{owner name}<br>యజమాని', '{tenant name}<br>అద్దెదారు', 'సాక్షి', 'పేరు, చిరునామా:',
      legalTe)]);

  /* ---------- rent receipt, loan, vehicle ---------- */
  const centre = t => `<h1 class="title" style="text-align:center">${t}</h1>`, pair = (a, b) => table([[a, b]], { head: false, plain: true });
  const sides = (a, b) => signs(a, b).replace(/<br><br>_/g, '<br>_');
  add('rent-receipt',
    ['किराया रसीद', centre('किराया रसीद') + pair('रसीद नंबर: {receipt number}', 'तारीख: {date}') + facts([['किससे मिला', '{tenant name}'], ['किस मकान का', '{property address}'], ['किस महीने का', '{month it is for}'], ['रकम', '₹{monthly rent}<br>शब्दों में: {words for the sum}'], ['भुगतान का तरीका', '{cash upi card or cheque}'], ['मकान मालिक', '{owner name}'], ['मकान मालिक का पैन', '{owner pan if asked for}']]) +
      signs('मकान मालिक: {owner name}', 'किरायेदार: {tenant name}') + note('₹5,000 से ज़्यादा किराया नकद देने पर आम तौर पर रसीद पर रेवेन्यू स्टाम्प लगता है, जिस पर मकान मालिक हस्ताक्षर करते हैं।')],
    ['అద్దె రసీదు', centre('అద్దె రసీదు') + pair('రసీదు నంబర్: {receipt number}', 'తేదీ: {date}') + facts([['ఎవరి నుండి', '{tenant name}'], ['ఏ ఇంటికి', '{property address}'], ['ఏ నెలకు', '{month it is for}'], ['మొత్తం', '₹{monthly rent}<br>అక్షరాలలో: {words for the sum}'], ['చెల్లించిన విధానం', '{cash upi card or cheque}'], ['ఇంటి యజమాని', '{owner name}'], ['యజమాని పాన్', '{owner pan if asked for}']]) +
      signs('యజమాని: {owner name}', 'అద్దెదారు: {tenant name}') + note('₹5,000 కంటే ఎక్కువ అద్దెను నగదుగా ఇస్తే, సాధారణంగా రసీదుపై రెవెన్యూ స్టాంప్ అంటించి దానిపై యజమాని సంతకం చేయాలి.')]);
  add('loan-agreement',
    ['उधार का समझौता', deal('उधार का समझौता', 'यह समझौता {date} को {lender name} (उधार देने वाले), पता {lender address}, और {borrower name} (उधार लेने वाले), पता {borrower address}, के बीच किया गया है।', [
      ['1. उधार', 'उधार की रकम ₹{loan amount} है (शब्दों में: {words for the sum})। यह {date the money is given} को दी जाएगी। देने का तरीका: {cash upi or bank transfer}।'],
      ['2. ब्याज', '{interest a year or none}'],
      ['3. रकम लौटाना', '{how it will be paid back}<br>पूरी रकम {final payment date} तक लौटानी होगी। उधार लेने वाले बिना किसी अतिरिक्त शुल्क के पहले भी लौटा सकते हैं।'],
      ['4. रसीद', 'नकद मिले हर भुगतान के लिए उधार देने वाले हस्ताक्षर की हुई रसीद देंगे।'],
      ['5. देरी', 'भुगतान में {number of days} दिन से ज़्यादा देरी होने पर उधार देने वाले पूरी बची हुई रकम एक साथ माँग सकते हैं।'],
      ['6. बदलाव', 'इस समझौते में कोई भी बदलाव तभी माना जाएगा जब दोनों उस पर हस्ताक्षर करें।']],
      '{lender name}<br>उधार देने वाले', '{borrower name}<br>उधार लेने वाले', 'गवाह', 'नाम और पता:',
      `${legalHi} आयकर नियमों के अनुसार ₹20,000 या उससे ज़्यादा का उधार आम तौर पर नकद में न दिया जा सकता है, न लौटाया जा सकता है।`)],
    ['అప్పు ఒప్పందం', deal('అప్పు ఒప్పందం', 'ఈ ఒప్పందం {date} తేదీన {lender name} (అప్పు ఇచ్చేవారు), చిరునామా {lender address}, మరియు {borrower name} (అప్పు తీసుకునేవారు), చిరునామా {borrower address}, మధ్య కుదిరింది.', [
      ['1. అప్పు', 'అప్పు మొత్తం ₹{loan amount} (అక్షరాలలో: {words for the sum}). దీనిని {date the money is given} తేదీన ఇస్తారు. ఇచ్చే విధానం: {cash upi or bank transfer}.'],
      ['2. వడ్డీ', '{interest a year or none}'],
      ['3. తిరిగి చెల్లింపు', '{how it will be paid back}<br>పూర్తి మొత్తాన్ని {final payment date} లోపు చెల్లించాలి. అప్పు తీసుకునేవారు అదనపు ఖర్చు లేకుండా ముందుగానే చెల్లించవచ్చు.'],
      ['4. రసీదు', 'నగదుగా అందిన ప్రతి చెల్లింపుకు అప్పు ఇచ్చేవారు సంతకం చేసిన రసీదు ఇవ్వాలి.'],
      ['5. ఆలస్యం', 'చెల్లింపు {number of days} రోజుల కంటే ఎక్కువ ఆలస్యమైతే, మిగిలిన మొత్తాన్ని ఒకేసారి చెల్లించమని అప్పు ఇచ్చేవారు కోరవచ్చు.'],
      ['6. మార్పులు', 'ఇద్దరూ సంతకం చేసినప్పుడే ఈ ఒప్పందంలో మార్పు చెల్లుతుంది.']],
      '{lender name}<br>అప్పు ఇచ్చేవారు', '{borrower name}<br>అప్పు తీసుకునేవారు', 'సాక్షి', 'పేరు, చిరునామా:',
      `${legalTe} ఆదాయపు పన్ను నియమాల ప్రకారం ₹20,000 లేదా అంతకంటే ఎక్కువ అప్పును సాధారణంగా నగదుగా ఇవ్వకూడదు, తిరిగి చెల్లించకూడదు.`)]);

  const vehicle = (title, open, names, parts, a, b, seen, who, legal) => centre(title) + p(open) +
    facts(['make and model', 'registration number', 'year it was made', 'engine number', 'chassis number', 'kilometres run', 'insurance valid until date'].map((k, i) => [names[i], `{${k}}`])) +
    parts.map(([h, t]) => `<h2>${h}</h2>${p(t)}`).join('') + signs(a, b) + sides(`${seen} 1<br>${who}`, `${seen} 2<br>${who}`) + note(legal);
  add('vehicle-sale',
    ['वाहन बिक्री का समझौता', vehicle('वाहन बिक्री का समझौता', 'यह समझौता {date} को {seller name} (विक्रेता), पता {seller address}, और {buyer name} (खरीदार), पता {buyer address}, के बीच किया गया है।',
      ['कंपनी और मॉडल', 'रजिस्ट्रेशन नंबर', 'निर्माण का साल', 'इंजन नंबर', 'चेसिस नंबर', 'कितने किलोमीटर चला है', 'बीमा कब तक है'], [
      ['1. कीमत', 'कीमत ₹{sale price} है (शब्दों में: {words for the sum})। भुगतान का तरीका: {cash upi or bank transfer}।'],
      ['2. वाहन सौंपना', 'वाहन, उसकी चाबियाँ और कागज़ात {handover date} को सौंपे जाएँगे (समय: {handover time})। उससे पहले के जुर्माने, टैक्स और दुर्घटनाओं की ज़िम्मेदारी विक्रेता की है, और उसके बाद खरीदार की।'],
      ['3. लोन और हालत', 'वाहन पर लोन: {loan on it or none}<br>खराबियाँ: {known faults or none}<br>खरीदार ने वाहन को देखकर और चलाकर जाँच लिया है और इसी हालत में ले रहे हैं।'],
      ['4. नाम बदलना', 'दोनों वाहन सौंपने के दिन RTO के फ़ॉर्म 29 और 30 पर हस्ताक्षर करेंगे। खरीदार 14 दिनों के अंदर वाहन अपने नाम करवाने का आवेदन देंगे।']],
      '{seller name}<br>विक्रेता', '{buyer name}<br>खरीदार', 'गवाह', 'नाम और पता:', legalHi)],
    ['వాహనం అమ్మకం ఒప్పందం', vehicle('వాహనం అమ్మకం ఒప్పందం', 'ఈ ఒప్పందం {date} తేదీన {seller name} (అమ్మేవారు), చిరునామా {seller address}, మరియు {buyer name} (కొనేవారు), చిరునామా {buyer address}, మధ్య కుదిరింది.',
      ['కంపెనీ, మోడల్', 'రిజిస్ట్రేషన్ నంబర్', 'తయారైన సంవత్సరం', 'ఇంజిన్ నంబర్', 'ఛాసిస్ నంబర్', 'తిరిగిన కిలోమీటర్లు', 'బీమా ముగిసే తేదీ'], [
      ['1. ధర', 'ధర ₹{sale price} (అక్షరాలలో: {words for the sum}). చెల్లించే విధానం: {cash upi or bank transfer}.'],
      ['2. వాహనం అప్పగింత', 'వాహనాన్ని, తాళాలను, పత్రాలను {handover date} తేదీన అప్పగిస్తారు (సమయం: {handover time}). అంతకు ముందు జరిమానాలు, పన్నులు, ప్రమాదాల బాధ్యత అమ్మేవారిది, ఆ తర్వాత కొనేవారిది.'],
      ['3. రుణం, పరిస్థితి', 'వాహనంపై రుణం: {loan on it or none}<br>లోపాలు: {known faults or none}<br>కొనేవారు వాహనాన్ని చూసి, నడిపి పరీక్షించారు, ఉన్న స్థితిలోనే తీసుకుంటున్నారు.'],
      ['4. పేరు మార్పు', 'వాహనం అప్పగించే రోజున ఇద్దరూ RTO ఫారం 29, 30 పై సంతకం చేస్తారు. కొనేవారు 14 రోజులలోపు వాహనాన్ని తమ పేరుకు మార్చుకోవడానికి దరఖాస్తు చేయాలి.']],
      '{seller name}<br>అమ్మేవారు', '{buyer name}<br>కొనేవారు', 'సాక్షి', 'పేరు, చిరునామా:', legalTe)]);

  /* ---------- family ---------- */
  const bio = (at, title, one, two, three) => {
    const part = (h, keys) => `<h2 style="text-align:center">${h}</h2>` + facts(keys.map(k => [DOC_BLANKS[k][at].replace(/^సంప్రదించాల్సిన /, ''), `{${k}}`]));      // the heading above says it already
    return mid(`<b><span style="color:#7a1f2b">${title}</span></b>`, 26) + part(one, ['full name', 'date of birth', 'time and place of birth', 'height', 'religion and community', 'star and rashi', 'education', 'work and income']) +
      part(two, ['father name and work', 'mother name and work', 'brothers and sisters', 'home town']) + part(three, ['contact phone', 'contact address']);
  };
  add('marriage-biodata',
    ['विवाह बायोडाटा', bio(0, 'बायोडाटा', 'व्यक्तिगत जानकारी', 'परिवार की जानकारी', 'संपर्क')],
    ['పెళ్లి బయోడేటా', bio(1, 'బయోడేటా', 'వ్యక్తిగత వివరాలు', 'కుటుంబ వివరాలు', 'సంప్రదింపు వివరాలు')]);

  const red = t => `<b><span style="color:#7a1f2b">${t}</span></b>`;
  add('invitation',
    ['निमंत्रण पत्र', drop(72) + mid('<b>सादर निमंत्रण</b>', 18) + mid('<b>{who it is for}</b>', 22, ';margin-top:20pt') + mid('के', 13) + mid(red('{name of the occasion}'), 30) + mid('के शुभ अवसर पर आप सपरिवार सादर आमंत्रित हैं।', 14) +
      mid('<b>{date of the occasion}</b>', 17, ';margin-top:24pt') + mid('समय: {time it starts}', 14) + mid('{venue name}', 16, ';margin-top:20pt') + mid('{venue address}', 12) +
      mid('आपकी उपस्थिति हमारे लिए खुशी और सम्मान की बात होगी।', 13, ';margin-top:26pt') + mid('निवेदक', 12, ';margin-top:20pt') + mid('<b>{hosted by}</b>', 15) + mid('{host phone}', 11)],
    ['ఆహ్వాన పత్రిక', drop(72) + mid('<b>శుభాహ్వానం</b>', 18) + mid(red('{name of the occasion}'), 30, ';margin-top:20pt') + mid('<b>{who it is for}</b>', 22) + mid('ఈ శుభ సందర్భంగా మీరు కుటుంబ సమేతంగా విచ్చేయవలసిందిగా కోరుతున్నాము.', 14) +
      mid('<b>{date of the occasion}</b>', 17, ';margin-top:24pt') + mid('సమయం: {time it starts}', 14) + mid('{venue name}', 16, ';margin-top:20pt') + mid('{venue address}', 12) +
      mid('మీ రాక మాకు ఎంతో సంతోషాన్ని ఇస్తుంది.', 13, ';margin-top:26pt') + mid('ఆహ్వానించువారు', 12, ';margin-top:20pt') + mid('<b>{hosted by}</b>', 15) + mid('{host phone}', 11)]);

  /* ---------- letters ---------- */
  add('letter',
    ['पत्र', hindi({ from: '{your name}<br>{your address}', to: '{recipient name}<br>{recipient address}', subject: '{what it is about}', hello: 'आदरणीय {recipient name} जी,', body: ['{message}'], bye: 'सादर,', sign: '{your name}' })],
    ['లేఖ', telugu({ from: '{your name}<br>{your address}', to: '{recipient name} గారికి,<br>{recipient address}', subject: '{what it is about}', hello: 'నమస్కారం,', body: ['{message}'], sign: '{your name}' })]);
  add('cover-letter',
    ['नौकरी के लिए आवेदन पत्र', hindi({ from: '{your name}<br>{your city} · {your phone} · {your email}', to: 'नियुक्ति प्रबंधक<br>{company applied to}', subject: '{job title} के पद के लिए आवेदन',
      body: ['कृपया {job title} के पद के लिए मेरे आवेदन पर विचार करें।', 'काम का क्षेत्र: {field of work}<br>अनुभव: {years of experience}<br>पिछली नौकरी में मुख्य उपलब्धि: {main achievement}', 'मेरा रिज़्यूमे साथ में लगा है। आपसे मिलकर अपने काम के बारे में बात करने का अवसर मिले तो मुझे खुशी होगी।'], sign: '{your name}' })],
    ['ఉద్యోగ దరఖాస్తు లేఖ', telugu({ from: '{your name}<br>{your city} · {your phone} · {your email}', to: 'నియామక మేనేజర్ గారికి,<br>{company applied to}', subject: '{job title} ఉద్యోగం కోసం దరఖాస్తు',
      body: ['దయచేసి {job title} ఉద్యోగం కోసం నా దరఖాస్తును పరిశీలించండి.', 'పని రంగం: {field of work}<br>అనుభవం: {years of experience}<br>గత ఉద్యోగంలో ముఖ్యమైన విజయం: {main achievement}', 'నా రెజ్యూమేను జతచేశాను. మిమ్మల్ని కలిసి నా పని గురించి మాట్లాడే అవకాశం ఇస్తే సంతోషిస్తాను.'], sign: '{your name}' })]);
  add('resignation',
    ['इस्तीफ़ा', hindi({ from: '{your name}<br>{your address}', to: '{manager name}<br>{company name}', subject: '{job title} के पद से इस्तीफ़ा', hello: 'आदरणीय {manager name} जी,',
      body: ['कृपया {job title} के पद से मेरा इस्तीफ़ा स्वीकार करें। मेरे काम का आखिरी दिन {last working day} होगा।', 'जाने से पहले मेरा काम पूरा कर दिया जाएगा या सौंप दिया जाएगा। जो भी यह काम सँभालेंगे, उन्हें मेरी पूरी मदद मिलेगी।', 'यहाँ काम करने के अवसर और यहाँ मिली हर सीख के लिए आभार।'], bye: 'सादर,', sign: '{your name}' })],
    ['రాజీనామా లేఖ', telugu({ from: '{your name}<br>{your address}', to: '{manager name} గారికి,<br>{company name}', subject: '{job title} ఉద్యోగానికి రాజీనామా',
      body: ['దయచేసి {job title} ఉద్యోగానికి నా రాజీనామాను అంగీకరించండి. నా చివరి పని దినం: {last working day}.', 'వెళ్లే ముందు నా పనిని పూర్తి చేస్తాను లేదా అప్పగిస్తాను. ఆ పనిని తీసుకునేవారికి పూర్తిగా సహాయం చేస్తాను.', 'ఇక్కడ పనిచేసే అవకాశం ఇచ్చినందుకు, ఎన్నో విషయాలు నేర్పినందుకు కృతజ్ఞతలు.'], bye: ['ఇట్లు,'], sign: '{your name}' })]);
  add('complaint',
    ['शिकायत पत्र', hindi({ from: '{your name}<br>{your address}', to: 'ग्राहक सेवा प्रबंधक<br>{company complained about}<br>{their address}', subject: '{product or service} के बारे में शिकायत',
      body: ['{date of purchase} को मैंने यह खरीदा था: {product or service}। बिल नंबर: {bill number}।', '{what happened}', 'मेरा अनुरोध: {what you want done}', 'कृपया {number of days} दिनों के अंदर जवाब दें। बिल और दूसरे कागज़ात की प्रतियाँ साथ में लगी हैं।'], sign: '{your name}' })],
    ['ఫిర్యాదు లేఖ', telugu({ from: '{your name}<br>{your address}', to: 'కస్టమర్ కేర్ మేనేజర్ గారికి,<br>{company complained about}<br>{their address}', subject: '{product or service} గురించి ఫిర్యాదు',
      body: ['{date of purchase} తేదీన నేను కొన్నది: {product or service}. బిల్లు నంబర్: {bill number}.', '{what happened}', 'నా అభ్యర్థన: {what you want done}', 'దయచేసి {number of days} రోజులలోపు సమాధానం ఇవ్వండి. బిల్లు, ఇతర పత్రాల కాపీలను జతచేశాను.'], sign: '{your name}' })]);
  add('authorisation',
    ['अधिकार पत्र', hindi({ from: '{your name}<br>{your address}', to: '{office or company}<br>{office address}', subject: '{person authorised} को अधिकार देने के बारे में',
      body: ['मेरा नाम {your name} है। मेरी ओर से यह काम करने का अधिकार {person authorised} को दिया जाता है: {what they may do}।', 'उनका पहचान पत्र: {their id type and number}।', 'यह अधिकार {valid until date} तक के लिए है। हम दोनों के पहचान पत्रों की प्रतियाँ साथ में लगी हैं।'] }) + signs('{your name} के हस्ताक्षर', '{person authorised} के हस्ताक्षर')],
    ['అధికార పత్రం', telugu({ from: '{your name}<br>{your address}', to: '{office or company}<br>{office address}', subject: '{person authorised} గారికి అధికారం ఇవ్వడం గురించి',
      body: ['నా పేరు {your name}. నా తరపున ఈ పని చేయడానికి {person authorised} గారికి అధికారం ఇస్తున్నాను: {what they may do}.', 'వారి గుర్తింపు పత్రం: {their id type and number}.', 'ఈ అధికారం {valid until date} వరకు ఉంటుంది. మా ఇద్దరి గుర్తింపు పత్రాల కాపీలను జతచేశాను.'] }) + signs('{your name} సంతకం', '{person authorised} సంతకం')]);
  add('noc',
    ['अनापत्ति पत्र', hindi({ from: '{name of who gives it}<br>{address of who gives it}', subject: 'अनापत्ति', hello: 'जिस किसी से संबंधित हो,',
      body: ['सूचित किया जाता है कि {person it is for} के इस काम पर मुझे कोई आपत्ति नहीं है: {what they want to do}।', 'यह पत्र उनके अनुरोध पर दिया जा रहा है।'], bye: 'सादर,', sign: '{name of who gives it}<br>{their phone}' })],
    ['నిరభ్యంతర పత్రం', telugu({ from: '{name of who gives it}<br>{address of who gives it}', subject: 'అభ్యంతరం లేదు', hello: 'సంబంధితులకు,',
      body: ['{person it is for} గారు చేయాలనుకున్న ఈ పనికి నాకు ఎలాంటి అభ్యంతరం లేదు: {what they want to do}.', 'వారి అభ్యర్థన మేరకు ఈ లేఖ ఇస్తున్నాను.'], bye: ['ఇట్లు,'], sign: '{name of who gives it}<br>{their phone}' })]);
  add('reference-letter',
    ['सिफ़ारिश पत्र', hindi({ from: '{your name}<br>{your address}', subject: '{person recommended} के लिए सिफ़ारिश', hello: 'जिस किसी से संबंधित हो,',
      body: ['{person recommended} से मेरी पहचान {how long} से है। हमारा संबंध: {how you know them}।', '{what you can say about their work}', 'मेरी ओर से उनकी पूरी सिफ़ारिश है। कोई सवाल हो तो मुझसे {your phone} पर संपर्क करें।'], bye: 'सादर,', sign: '{your name}' })],
    ['సిఫార్సు లేఖ', telugu({ from: '{your name}<br>{your address}', subject: '{person recommended} గారి కోసం సిఫార్సు', hello: 'సంబంధితులకు,',
      body: ['{person recommended} గారు నాకు బాగా తెలుసు. పరిచయ కాలం: {how long}. మా పరిచయం: {how you know them}.', '{what you can say about their work}', 'వారిని పూర్తి నమ్మకంతో సిఫార్సు చేస్తున్నాను. ఏదైనా ప్రశ్న ఉంటే నన్ను {your phone} నంబర్‌లో సంప్రదించండి.'], bye: ['ఇట్లు,'], sign: '{your name}' })]);
  add('payment-reminder',
    ['भुगतान की याद दिलाने का पत्र', hindi({ from: '{company name}<br>{company address}', to: '{customer name}<br>{customer address}', subject: 'इनवॉइस नंबर {invoice number} का भुगतान', hello: 'आदरणीय {customer name} जी,',
      body: ['यह पत्र आपको इस भुगतान की याद दिलाने के लिए है:', 'इनवॉइस नंबर: {invoice number}<br>इनवॉइस की तारीख: {invoice date}<br>बकाया रकम: ₹{amount due}<br>भुगतान की आखिरी तारीख: {due date}', 'अगर भुगतान हो चुका है, तो इस पत्र पर ध्यान न दें। नहीं तो कृपया {new date to pay by} तक भुगतान कर दें।', 'इनवॉइस में कोई दिक्कत हो तो हमें ज़रूर बताएँ।'], sign: '{your name}<br>{company name}' })],
    ['చెల్లింపు గుర్తు చేసే లేఖ', telugu({ from: '{company name}<br>{company address}', to: '{customer name} గారికి,<br>{customer address}', subject: 'ఇన్వాయిస్ నంబర్ {invoice number} చెల్లింపు', hello: 'నమస్కారం,',
      body: ['ఈ చెల్లింపును మీకు గుర్తు చేయడానికి ఈ లేఖ రాస్తున్నాము:', 'ఇన్వాయిస్ నంబర్: {invoice number}<br>ఇన్వాయిస్ తేదీ: {invoice date}<br>బకాయి మొత్తం: ₹{amount due}<br>చెల్లింపు గడువు తేదీ: {due date}', 'మీరు ఇప్పటికే చెల్లించి ఉంటే ఈ లేఖను పట్టించుకోకండి. లేకపోతే దయచేసి {new date to pay by} లోపు చెల్లించండి.', 'ఇన్వాయిస్‌లో ఏదైనా ఇబ్బంది ఉంటే మాకు తప్పకుండా చెప్పండి.'], sign: '{your name}<br>{company name}' })]);
  add('warranty-claim',
    ['वारंटी के लिए आवेदन', hindi({ from: '{your name}<br>{your address}', to: 'सेवा प्रबंधक<br>{brand or shop}', subject: '{product} के लिए वारंटी का आवेदन',
      body: ['{date of purchase} को मैंने यह खरीदा था: {product}। सीरियल नंबर: {serial number}। इसकी वारंटी अभी बाकी है।', 'खराबी: {what is wrong}', 'कृपया इसे ठीक करें या बदल दें। बिल और वारंटी कार्ड की प्रतियाँ साथ में लगी हैं।'] })],
    ['వారంటీ కోసం దరఖాస్తు', telugu({ from: '{your name}<br>{your address}', to: 'సర్వీస్ మేనేజర్ గారికి,<br>{brand or shop}', subject: '{product} కోసం వారంటీ దరఖాస్తు',
      body: ['{date of purchase} తేదీన నేను కొన్నది: {product}. సీరియల్ నంబర్: {serial number}. దీనికి ఇంకా వారంటీ ఉంది.', 'లోపం: {what is wrong}', 'దయచేసి దీనిని బాగు చేయండి లేదా మార్చి ఇవ్వండి. బిల్లు, వారంటీ కార్డు కాపీలను జతచేశాను.'] })]);
  add('landlord-letter',
    ['मकान मालिक या सोसाइटी को पत्र', hindi({ from: '{your name}<br>{flat or house number}', to: '{landlord or society name}<br>{landlord or society address}', subject: '{what it is about}',
      body: ['मेरा फ़्लैट या मकान नंबर {flat or house number} है। यह पत्र इस बारे में है: {what it is about}।', '{details}', 'मेरा अनुरोध: {what you want done}', 'कृपया यह {date needed by} तक कर दें। मुझसे {your phone} पर संपर्क किया जा सकता है।'], sign: '{your name}' })],
    ['యజమానికి లేదా సొసైటీకి లేఖ', telugu({ from: '{your name}<br>{flat or house number}', to: '{landlord or society name}<br>{landlord or society address}', subject: '{what it is about}',
      body: ['నా ఫ్లాట్ లేదా ఇంటి నంబర్: {flat or house number}. ఈ లేఖ దీని గురించి: {what it is about}.', '{details}', 'నా అభ్యర్థన: {what you want done}', 'దయచేసి దీనిని {date needed by} లోపు చేయండి. నన్ను {your phone} నంబర్‌లో సంప్రదించవచ్చు.'], sign: '{your name}' })]);
  add('thank-you',
    ['धन्यवाद पत्र', hindi({ from: '{your name}', hello: 'प्रिय {recipient name} जी,', body: ['इसके लिए आपका बहुत-बहुत धन्यवाद: {what you are thanking them for}।', '{what it meant to you}'], bye: 'सादर,', sign: '{your name}' })],
    ['కృతజ్ఞతా లేఖ', telugu({ from: '{your name}', hello: 'ప్రియమైన {recipient name} గారికి,', body: ['దీనికి మీకు నా హృదయపూర్వక కృతజ్ఞతలు: {what you are thanking them for}.', '{what it meant to you}'], bye: ['ఇట్లు,'], sign: '{your name}' })]);
  add('condolence',
    ['शोक संदेश', hindi({ from: '{your name}', hello: 'आदरणीय {recipient name} जी,', body: ['{name of who passed away} के निधन का समाचार सुनकर हमें गहरा दुख हुआ।', '{a memory or a kind word about them}', 'दुख की इस घड़ी में हम आपके और आपके परिवार के साथ हैं। किसी भी मदद की ज़रूरत हो तो हमें ज़रूर बताएँ।'], bye: 'हार्दिक संवेदना सहित,', sign: '{your name}' })],
    ['సంతాప లేఖ', telugu({ from: '{your name}', hello: '{recipient name} గారికి,', body: ['{name of who passed away} గారు ఇక లేరని తెలిసి మేము ఎంతో బాధపడ్డాము.', '{a memory or a kind word about them}', 'ఈ కష్ట సమయంలో మేము మీకు, మీ కుటుంబానికి తోడుగా ఉంటాము. ఏ సహాయం కావాలన్నా మాకు తప్పకుండా చెప్పండి.'], bye: ['ప్రగాఢ సానుభూతితో,'], sign: '{your name}' })]);

  /* ---------- more for school ---------- */
  const headHi = 'प्रधानाचार्य<br>{school name}<br>{school address}', headTe = 'ప్రధానోపాధ్యాయులకు,<br>{school name}<br>{school address}';
  add('bonafide-request',
    ['बोनाफ़ाइड प्रमाण पत्र का आवेदन', hindi({ to: headHi, subject: 'बोनाफ़ाइड प्रमाण पत्र के लिए आवेदन',
      body: ['मेरा नाम {student name} है। कक्षा {class and section}, रोल नंबर {roll number}, शैक्षणिक वर्ष {academic year}।', 'मुझे इस काम के लिए बोनाफ़ाइड प्रमाण पत्र चाहिए: {what it is needed for}।', 'कृपया इसे जल्द से जल्द जारी करें।'], sign: '{student name}<br>{student phone}' })],
    ['బోనఫైడ్ సర్టిఫికెట్ దరఖాస్తు', telugu({ to: headTe, subject: 'బోనఫైడ్ సర్టిఫికెట్ కోసం దరఖాస్తు',
      body: ['నా పేరు {student name}. తరగతి: {class and section}, రోల్ నంబర్: {roll number}, విద్యా సంవత్సరం: {academic year}.', 'నాకు దీని కోసం బోనఫైడ్ సర్టిఫికెట్ కావాలి: {what it is needed for}.', 'దయచేసి వీలైనంత త్వరగా ఇవ్వండి.'], sign: '{student name}<br>{student phone}' })]);
  add('tc-request',
    ['स्थानांतरण प्रमाण पत्र का आवेदन', hindi({ to: headHi, subject: '{student name} के स्थानांतरण प्रमाण पत्र (TC) के लिए आवेदन',
      body: ['यह आवेदन {student name} के लिए है। कक्षा {class and section}, प्रवेश नंबर {admission number}।', 'स्कूल छोड़ने का कारण: {reason for leaving}', 'कृपया स्थानांतरण प्रमाण पत्र और दूसरे रिकॉर्ड जारी करें। {fees paid up to date} तक की सारी फ़ीस भर दी गई है।', 'स्कूल में मिली देखभाल और शिक्षा के लिए हम आभारी हैं।'], sign: '{parent name}<br>{parent address}<br>{parent phone}' })],
    ['బదిలీ ధృవపత్రం దరఖాస్తు', telugu({ to: headTe, subject: '{student name} బదిలీ ధృవపత్రం (TC) కోసం దరఖాస్తు',
      body: ['{student name} మీ పాఠశాలలో చదువుతున్నారు. తరగతి: {class and section}, అడ్మిషన్ నంబర్: {admission number}.', 'పాఠశాల మారడానికి కారణం: {reason for leaving}', 'దయచేసి బదిలీ ధృవపత్రాన్ని, ఇతర రికార్డులను ఇవ్వండి. {fees paid up to date} వరకు ఫీజులన్నీ చెల్లించాము.', 'పాఠశాలలో చూపిన శ్రద్ధకు, నేర్పిన చదువుకు కృతజ్ఞులమై ఉంటాము.'], sign: '{parent name}<br>{parent address}<br>{parent phone}' })]);
  const cover = ({ kind, subject, by, cls, roll, under, year }) => drop(30) + mid('{school name}', 18) + mid('{school address}') + mid('<br>') + mid(kind, 12, ';margin-top:36pt') + `<h1 class="title" style="text-align:center">{project title}</h1>` + mid(`${subject}: {subject}`, 13) + mid('<br>') +
    mid(by, 11, ';margin-top:60pt') + mid('<b>{student name}</b>', 16) + mid(`${cls}: {class and section} · ${roll}: {roll number}`) + mid(under, 11, ';margin-top:36pt') + mid('<b>{teacher name}</b>', 14) + mid(`${year}: {academic year}`, 11, ';margin-top:48pt');
  add('project-cover',
    ['प्रोजेक्ट का मुखपृष्ठ', cover({ kind: 'प्रोजेक्ट रिपोर्ट', subject: 'विषय', by: 'प्रस्तुतकर्ता', cls: 'कक्षा', roll: 'रोल नंबर', under: 'मार्गदर्शन', year: 'शैक्षणिक वर्ष' })],
    ['ప్రాజెక్ట్ ముఖచిత్రం', cover({ kind: 'ప్రాజెక్ట్ నివేదిక', subject: 'సబ్జెక్టు', by: 'సమర్పించినవారు', cls: 'తరగతి', roll: 'రోల్ నంబర్', under: 'మార్గదర్శకత్వం', year: 'విద్యా సంవత్సరం' })]);
  const paperOf = ({ cls, subject, time, marks, how, rule, q, abc, a, b, c }) => mid('<b>{school name}</b>', 16) + mid('<b>{exam name}</b>, {academic year}', 12) + table([[`${cls}: {class}`, `${subject}: {subject}`], [`${time}: {time allowed}`, `${marks}: {maximum marks}`]], { head: false, plain: true }) + '<hr>' +
    `<p><b>${how}:</b> ${rule}</p><h2>${a}</h2>` + list('ol', [1, 2].map(() => `${q} <b>(1)</b><br>${abc.map(x => `(${x}) …`).join(' &nbsp; ')}`)) + `<h2>${b}</h2><ol start="3"><li>${q} <b>(2)</b></li><li>${q} <b>(2)</b></li></ol><h2>${c}</h2><ol start="5"><li>${q} <b>(5)</b></li><li>${q} <b>(5)</b></li></ol>`;
  add('question-paper',
    ['प्रश्न पत्र', paperOf({ cls: 'कक्षा', subject: 'विषय', time: 'समय', marks: 'पूर्णांक', how: 'निर्देश', rule: 'सभी प्रश्नों के उत्तर दें। हर प्रश्न के अंक उसके सामने लिखे हैं।', q: 'प्रश्न', abc: ['क', 'ख', 'ग', 'घ'], a: 'खंड क: सही उत्तर चुनें', b: 'खंड ख: छोटे उत्तर वाले प्रश्न', c: 'खंड ग: बड़े उत्तर वाले प्रश्न' })],
    ['ప్రశ్నాపత్రం', paperOf({ cls: 'తరగతి', subject: 'సబ్జెక్టు', time: 'సమయం', marks: 'గరిష్ఠ మార్కులు', how: 'సూచనలు', rule: 'అన్ని ప్రశ్నలకు సమాధానాలు రాయండి. ప్రతి ప్రశ్నకు మార్కులు దాని పక్కనే ఉన్నాయి.', q: 'ప్రశ్న', abc: ['అ', 'ఆ', 'ఇ', 'ఈ'], a: 'విభాగం 1: సరైన సమాధానాన్ని ఎంచుకోండి', b: 'విభాగం 2: చిన్న సమాధానాలు', c: 'విభాగం 3: పెద్ద సమాధానాలు' })]);

  /* ---------- more for work ---------- */
  /** A letter from a company, on the company's own paper. */
  const firmHi = ({ to = '', subject, hello = 'प्रिय {employee name} जी,', body, more = '' }) => p('{company name}<br>{company address}', '{date}', ...(to ? [to] : [])) + `<p><b>विषय: ${subject}</b></p>` + p(hello, ...body) + more + '<p>{company name} की ओर से,</p><p><br></p><p>{signed by}<br>{their position}</p>';
  const firmTe = ({ to = '', subject, hello = '{employee name} గారికి,', body, more = '' }) => p('{company name}<br>{company address}', '{date}', ...(to ? [to] : [])) + `<p><b>విషయం: ${subject}</b></p>` + p(hello, ...body) + more + '<p>{company name} తరపున,</p><p><br></p><p>{signed by}<br>{their position}</p>';
  add('offer-letter',
    ['नौकरी का प्रस्ताव पत्र', firmHi({ to: '{employee name}<br>{employee address}', subject: '{job title} के पद के लिए नौकरी का प्रस्ताव',
      body: ['आपको {job title} के पद का प्रस्ताव देते हुए हमें खुशी है।', 'काम शुरू करने की तारीख: {start date}<br>काम की जगह: {place of work}<br>किन्हें रिपोर्ट करना है: {reporting to}<br>वेतन: ₹{salary} ({month or year})', 'यह प्रस्ताव {offer open until date} तक खुला है। इसे स्वीकार करने के लिए कृपया एक प्रति पर हस्ताक्षर करके लौटा दें।', 'हमें आपके साथ काम करने का इंतज़ार है।'] }) + signs('स्वीकार: {employee name}', 'तारीख')],
    ['ఉద్యోగ ఆఫర్ లేఖ', firmTe({ to: '{employee name}<br>{employee address}', subject: '{job title} ఉద్యోగ ఆఫర్',
      body: ['మీకు {job title} ఉద్యోగాన్ని అందించడానికి సంతోషిస్తున్నాము.', 'మొదలయ్యే తేదీ: {start date}<br>పని చేసే స్థలం: {place of work}<br>ఎవరికి రిపోర్ట్ చేయాలి: {reporting to}<br>జీతం: ₹{salary} ({month or year})', 'ఈ ఆఫర్ {offer open until date} వరకు ఉంటుంది. దీనిని అంగీకరించడానికి దయచేసి ఒక కాపీపై సంతకం చేసి తిరిగి ఇవ్వండి.', 'మీతో కలిసి పనిచేయడానికి ఎదురుచూస్తున్నాము.'] }) + signs('అంగీకరించినవారు: {employee name}', 'తేదీ')]);
  add('appointment-letter',
    ['नियुक्ति पत्र', firmHi({ to: '{employee name}<br>{employee address}', subject: '{job title} के पद पर नियुक्ति', body: ['{start date} से आपको {job title} के पद पर नियुक्त करते हुए हमें खुशी है। शर्तें ये हैं:'],
      more: list('ol', ['<b>काम की जगह:</b> {place of work}। ज़रूरत पड़ने पर आपको दूसरी जगह भी काम करने को कहा जा सकता है।', '<b>परिवीक्षा:</b> काम शुरू करने के दिन से {length of probation}।', '<b>वेतन:</b> ₹{salary} ({month or year}), कानून के अनुसार कटौतियाँ घटाकर।', '<b>काम के घंटे और छुट्टी:</b> {working hours}। छुट्टियाँ कंपनी के नियमों के अनुसार मिलेंगी।', '<b>नोटिस:</b> दोनों में से कोई भी {length of notice} का लिखित नोटिस देकर यह नौकरी खत्म कर सकता है।', '<b>गोपनीय जानकारी:</b> इसे आप न अभी किसी को बताएँगे, न नौकरी छोड़ने के बाद।']) + p('इन शर्तों को स्वीकार करने के लिए कृपया प्रति पर हस्ताक्षर करें।') }) + signs('स्वीकार: {employee name}', 'तारीख') + note(legalHi)],
    ['నియామక పత్రం', firmTe({ to: '{employee name}<br>{employee address}', subject: '{job title} హోదాలో నియామకం', body: ['{start date} నుండి మిమ్మల్ని {job title} హోదాలో నియమించడానికి సంతోషిస్తున్నాము. షరతులు ఇవి:'],
      more: list('ol', ['<b>పని చేసే స్థలం:</b> {place of work}. అవసరమైతే మరో చోట పనిచేయమని కోరవచ్చు.', '<b>ప్రొబేషన్:</b> చేరిన రోజు నుండి {length of probation}.', '<b>జీతం:</b> ₹{salary} ({month or year}), చట్ట ప్రకారం కోతలు పోను.', '<b>పని గంటలు, సెలవులు:</b> {working hours}. సెలవులు కంపెనీ నియమాల ప్రకారం ఉంటాయి.', '<b>నోటీసు:</b> ఎవరైనా {length of notice} ముందు రాతపూర్వక నోటీసు ఇచ్చి ఈ ఉద్యోగాన్ని ముగించవచ్చు.', '<b>రహస్య సమాచారం:</b> దీనిని ఇప్పుడు గానీ, ఉద్యోగం వదిలిన తర్వాత గానీ ఎవరికీ చెప్పకూడదు.']) + p('ఈ షరతులను అంగీకరిస్తే దయచేసి కాపీపై సంతకం చేయండి.') }) + signs('అంగీకరించినవారు: {employee name}', 'తేదీ') + note(legalTe)]);
  const slip = ({ title, cells, amount, earn, total, cut, cutTotal, net, words, by }) => mid('<b>{company name}</b>', 16) + mid('{company address}') + mid(`<b>${title}: {month and year}</b>`, 12) +
    table([0, 2, 4].map(i => [i, i + 1].map(k => `${cells[k]}: {${['employee name', 'employee number', 'job title', 'days paid', 'last 4 digits of account', 'date paid'][k]}}`)), { head: false }) +
    table([[earn[0], amount], [earn[1], '{basic}'], [earn[2], '{house rent allowance}'], [earn[3], '{other allowances}'], [total, '']], { w: [68, 32], num: [1], sum: [1] }) +
    table([[cut[0], amount], [cut[1], '{provident fund}'], [cut[2], '{tax deduction}'], [cut[3], '{other deductions}'], [cutTotal, '']], { w: [68, 32], num: [1], sum: [1] }) + p(`<b>${net}: ₹{net pay}</b>`, `${words}: {words for the sum}`) + signs(by, '{employee name}');
  add('salary-slip',
    ['वेतन पर्ची', slip({ title: 'वेतन पर्ची', cells: ['कर्मचारी', 'कर्मचारी नंबर', 'पद', 'वेतन के दिन', 'बैंक खाते के आखिरी 4 अंक', 'वेतन की तारीख'], amount: 'रकम (₹)', earn: ['कमाई', 'मूल वेतन', 'मकान किराया भत्ता', 'दूसरे भत्ते'], total: 'कुल कमाई', cut: ['कटौतियाँ', 'भविष्य निधि', 'कर', 'दूसरी कटौतियाँ'], cutTotal: 'कुल कटौतियाँ', net: 'कुल देय वेतन', words: 'शब्दों में', by: '{company name} की ओर से' })],
    ['జీతం స్లిప్', slip({ title: 'జీతం స్లిప్', cells: ['ఉద్యోగి', 'ఉద్యోగి నంబర్', 'హోదా', 'జీతం రోజులు', 'బ్యాంకు ఖాతా చివరి 4 అంకెలు', 'జీతం తేదీ'], amount: 'మొత్తం (₹)', earn: ['ఆదాయం', 'మూల వేతనం', 'ఇంటి అద్దె భత్యం', 'ఇతర భత్యాలు'], total: 'మొత్తం ఆదాయం', cut: ['కోతలు', 'ప్రావిడెంట్ ఫండ్', 'పన్ను', 'ఇతర కోతలు'], cutTotal: 'మొత్తం కోతలు', net: 'చేతికి వచ్చే జీతం', words: 'అక్షరాలలో', by: '{company name} తరపున' })]);
  add('promotion-letter',
    ['पदोन्नति पत्र', firmHi({ to: '{employee name}<br>{present position}', subject: '{new position} के पद पर पदोन्नति', body: ['बधाई हो! {promotion date} से आपको {new position} के पद पर पदोन्नत किया जाता है।', 'आपका नया वेतन ₹{new salary} ({month or year}) होगा। बाकी शर्तें पहले जैसी रहेंगी।', 'यह पदोन्नति इसके लिए है: {what it recognises}। नई ज़िम्मेदारी के लिए हमारी शुभकामनाएँ।'] })],
    ['పదోన్నతి లేఖ', firmTe({ to: '{employee name}<br>{present position}', subject: '{new position} హోదాకు పదోన్నతి', body: ['అభినందనలు! {promotion date} నుండి మీకు {new position} హోదాకు పదోన్నతి ఇస్తున్నాము.', 'మీ కొత్త జీతం ₹{new salary} ({month or year}). మిగతా షరతులు మునుపటిలాగే ఉంటాయి.', 'ఈ పదోన్నతి దీనికి గుర్తింపు: {what it recognises}. కొత్త బాధ్యతలో మీకు మా శుభాకాంక్షలు.'] })]);
  add('warning-letter',
    ['चेतावनी पत्र', firmHi({ to: '{employee name}<br>{job title}', subject: '{first second or final} चेतावनी', body: ['यह पत्र {date it happened} की इस घटना के बारे में है:', '{what happened}', 'यह स्वीकार्य नहीं है। {date to improve by} तक यह सुधार ज़रूरी है: {what must change}।', 'दोबारा ऐसा होने पर आगे की कार्रवाई की जा सकती है। अपनी बात रखनी हो तो कृपया {number of days} दिनों के अंदर हमें लिखें।'] }) + signs('प्राप्तकर्ता: {employee name}', 'तारीख')],
    ['హెచ్చరిక లేఖ', firmTe({ to: '{employee name}<br>{job title}', subject: '{first second or final} హెచ్చరిక', body: ['ఈ లేఖ {date it happened} తేదీన జరిగిన ఈ విషయం గురించి:', '{what happened}', 'ఇది ఆమోదయోగ్యం కాదు. {date to improve by} లోపు ఈ మార్పు రావాలి: {what must change}.', 'ఇలా మళ్లీ జరిగితే తదుపరి చర్య తీసుకోవచ్చు. మీ వివరణ ఇవ్వాలనుకుంటే దయచేసి {number of days} రోజులలోపు మాకు రాయండి.'] }) + signs('అందుకున్నవారు: {employee name}', 'తేదీ')]);
  add('experience-letter',
    ['अनुभव प्रमाण पत्र', firmHi({ subject: 'अनुभव प्रमाण पत्र', hello: 'जिस किसी से संबंधित हो,', body: ['प्रमाणित किया जाता है कि {employee name} ने {joining date} से {last working day} तक हमारी कंपनी में {job title} के पद पर काम किया।', 'उनके मुख्य काम: {main responsibilities}', 'उन्होंने पूरी ईमानदारी और मेहनत से काम किया। उनके भविष्य के लिए हमारी शुभकामनाएँ।'] })],
    ['అనుభవ ధృవపత్రం', firmTe({ subject: 'అనుభవ ధృవపత్రం', hello: 'సంబంధితులకు,', body: ['{employee name} గారు {joining date} నుండి {last working day} వరకు మా కంపెనీలో {job title} హోదాలో పనిచేశారని ధృవీకరిస్తున్నాము.', 'వారి ముఖ్యమైన పనులు: {main responsibilities}', 'వారు నిజాయితీగా, కష్టపడి పనిచేశారు. వారి భవిష్యత్తుకు మా శుభాకాంక్షలు.'] })]);
  add('relieving-letter',
    ['कार्यमुक्ति पत्र', firmHi({ subject: 'कार्यमुक्ति पत्र', body: ['{resignation date} का आपका इस्तीफ़ा स्वीकार किया जाता है। {last working day} को काम खत्म होने पर आपको {job title} के पद से मुक्त किया जाता है।', 'आपने अपना काम और कंपनी का सामान सौंप दिया है, और आप पर कुछ भी बकाया नहीं है।', 'आपकी सेवा के लिए धन्यवाद। भविष्य के लिए हमारी शुभकामनाएँ।'] })],
    ['రిలీవింగ్ లేఖ', firmTe({ subject: 'రిలీవింగ్ లేఖ', body: ['{resignation date} తేదీన మీరు ఇచ్చిన రాజీనామాను అంగీకరిస్తున్నాము. {last working day} తేదీన పని ముగిసిన తర్వాత {job title} బాధ్యతల నుండి మిమ్మల్ని విడుదల చేస్తున్నాము.', 'మీరు మీ పనిని, కంపెనీ వస్తువులను అప్పగించారు. మీ నుండి రావాల్సిన బకాయిలు ఏవీ లేవు.', 'మీ సేవలకు ధన్యవాదాలు. మీ భవిష్యత్తుకు మా శుభాకాంక్షలు.'] })]);
  const signsMid = (...who) => signs(...who).replace(/<td>/g, '<td style="text-align:center">').replace(/<br><br>_/g, '<br>_');
  const intern = (title, lines, guide) => drop(2) + mid('<b>{company name}</b>', 20) + mid(`<b><span style="color:#1f3a6e">${title}</span></b>`, 32, ';margin-top:6pt') + lines(more => mid(`<b>{student name}</b>${more}`, 28, ';margin-top:4pt')) + signsMid(`{guide name}<br>${guide}`, '{signed by}<br>{their position}');
  add('internship-certificate',
    ['इंटर्नशिप प्रमाण पत्र', intern('इंटर्नशिप प्रमाण पत्र', name => mid('प्रमाणित किया जाता है कि', 15, ';margin-top:8pt') + name('') + mid('({college name}) ने {department or field} में इंटर्नशिप पूरी की है।', 15) + mid('अवधि: {start date} से {end date} तक', 15) + mid('काम: {project or work done}', 15) + mid('सीखने की उनकी लगन सराहनीय है। उनके भविष्य के लिए हमारी शुभकामनाएँ।', 15), 'मार्गदर्शक')],
    ['ఇంటర్న్‌షిప్ ధృవపత్రం', intern('ఇంటర్న్‌షిప్ ధృవపత్రం', name => mid('ధృవీకరణ', 15, ';margin-top:8pt') + name(' గారు') + mid('({college name}) {department or field} విభాగంలో ఇంటర్న్‌షిప్ పూర్తి చేశారు.', 15) + mid('కాలం: {start date} నుండి {end date} వరకు', 15) + mid('చేసిన పని: {project or work done}', 15) + mid('నేర్చుకోవాలనే వారి ఆసక్తి అభినందనీయం. వారి భవిష్యత్తుకు మా శుభాకాంక్షలు.', 15), 'మార్గదర్శకులు')]);
  const blank = (heads, rows, o) => table([heads, ...Array.from({ length: rows }, () => heads.map(() => ''))], o), title = t => `<h1 class="title">${t}</h1>`, under = t => `<p class="subtitle">${t}</p>`, h2 = t => `<h2>${t}</h2>`, gap = '<p><br></p>';
  const handover = (t, sub, a, ah, b, bh, c, d) => title(t) + under(sub) + h2(a) + blank(ah, 2) + h2(b) + blank(bh, 2) + h2(c) + gap + h2(d) + gap;
  add('handover',
    ['काम सौंपने का नोट', handover('काम सौंपने का नोट', '{your name} से {person taking over} को, {date}', 'अभी क्या चल रहा है', ['काम', 'कहाँ तक पहुँचा', 'अगला कदम', 'कब तक'], 'किनसे बात करनी है', ['नाम', 'किस काम के लिए', 'फ़ोन या ईमेल'], 'चीज़ें कहाँ रखी हैं', 'किन बातों का ध्यान रखें')],
    ['పని అప్పగింత పత్రం', handover('పని అప్పగింత పత్రం', '{your name} నుండి {person taking over} గారికి, {date}', 'ఇప్పుడు జరుగుతున్న పనులు', ['పని', 'స్థితి', 'తర్వాతి అడుగు', 'గడువు'], 'ఎవరితో మాట్లాడాలి', ['పేరు', 'దేని కోసం', 'ఫోన్ లేదా ఈమెయిల్'], 'వస్తువులు, ఫైళ్లు ఎక్కడ ఉన్నాయి', 'జాగ్రత్తగా చూడాల్సినవి')]);

  /* ---------- public offices ---------- */
  add('rti-application',
    ['सूचना का अधिकार (RTI) आवेदन', hindi({ to: 'लोक सूचना अधिकारी<br>{name of the public office}<br>{office address}', subject: 'सूचना का अधिकार अधिनियम, 2005 की धारा 6(1) के तहत आवेदन',
      body: ['मेरी नागरिकता भारतीय है। कृपया मुझे यह सूचना दें:', '{information wanted}', 'किस अवधि की सूचना: {period it is about}', 'सूचना किस रूप में चाहिए: {paper copies or email}<br>आवेदन शुल्क: ₹{fee paid}<br>शुल्क देने का तरीका: {how the fee is paid}', 'अगर यह विषय किसी दूसरे कार्यालय का है, तो कृपया अधिनियम की धारा 6(3) के तहत यह आवेदन वहाँ भेज दें।'], sign: '{your name}<br>{your address}<br>{your phone}' }) + note('शुल्क और उसे देने का तरीका हर कार्यालय और राज्य में अलग हो सकता है। पहले कार्यालय से पूछ लें।')],
    ['సమాచార హక్కు (RTI) దరఖాస్తు', telugu({ to: 'ప్రజా సమాచార అధికారి గారికి,<br>{name of the public office}<br>{office address}', subject: 'సమాచార హక్కు చట్టం, 2005 సెక్షన్ 6(1) కింద దరఖాస్తు',
      body: ['నాది భారత పౌరసత్వం. దయచేసి నాకు ఈ సమాచారం ఇవ్వండి:', '{information wanted}', 'ఏ కాలానికి సంబంధించినది: {period it is about}', 'సమాచారం ఏ రూపంలో కావాలి: {paper copies or email}<br>దరఖాస్తు రుసుము: ₹{fee paid}<br>రుసుము చెల్లించిన విధానం: {how the fee is paid}', 'ఇది వేరే కార్యాలయానికి చెందినదైతే, దయచేసి చట్టంలోని సెక్షన్ 6(3) కింద ఈ దరఖాస్తును అక్కడికి పంపండి.'], sign: '{your name}<br>{your address}<br>{your phone}' }) + note('రుసుము, చెల్లించే విధానం కార్యాలయాన్ని, రాష్ట్రాన్ని బట్టి మారవచ్చు. ముందుగా కార్యాలయంలో అడగండి.')]);
  add('name-affidavit',
    ['नाम बदलने का शपथ पत्र', oathHi(['मेरे रिकॉर्ड में मेरा नाम {old name} है।', 'मेरा नाम बदलकर {new name} कर दिया गया है। कारण: {reason for the change}', '{old name} और {new name} एक ही व्यक्ति के नाम हैं।', 'अब से हर काम के लिए मेरा नाम {new name} होगा।']).replace('{your name}', '{new name}')],
    ['పేరు మార్పు ప్రమాణ పత్రం', oathTe(['నా రికార్డులలో నా పేరు {old name}.', 'నా పేరును {new name} అని మార్చుకున్నాను. కారణం: {reason for the change}', '{old name}, {new name} అనే పేర్లు రెండూ ఒకే వ్యక్తివి.', 'ఇప్పటి నుండి అన్ని పనులకు నా పేరు {new name}.']).replace('{your name}', '{new name}')]);

  /* ---------- business ---------- */
  /** The words a bill needs, once for each language. */
  const HI = { item: 'सामान', qty: 'मात्रा', rate: 'दर (₹)', amt: 'रकम (₹)', total: 'कुल', date: 'तारीख', cust: 'ग्राहक', by: '{company name} की ओर से', words: 'शब्दों में' };
  const TE = { item: 'వస్తువు', qty: 'పరిమాణం', rate: 'ధర (₹)', amt: 'విలువ (₹)', total: 'మొత్తం', date: 'తేదీ', cust: 'కస్టమర్', by: '{company name} తరపున', words: 'అక్షరాలలో', w: [32, 24, 19, 25] };
  const items = (W, rows, last = W.total) => table([[W.item, W.qty, W.rate, W.amt], ['{item 1 name}', '{item 1 quantity}', '{item 1 price}', '{item 1 amount}'], ...Array.from({ length: rows - 1 }, () => ['', '', '', '']), [last, '', '', '']], { w: W.w || [36, 20, 19, 25], num: [1, 2, 3], sum: [3] });
  const top = (t, right, left = '<b>{company name}</b><br>{company address}') => title(t) + pair(left, right), buyer = (W, more = '') => p(`<b>${W.cust}</b><br>{customer name}<br>{customer address}${more}`), withPhone = '<b>{company name}</b><br>{company address}<br>{company phone}', withGst = '<b>{company name}</b><br>{company address}<br>GSTIN: {company gstin}';
  const bill = (W, t, no, by, pay) => top(t, `${no}: {invoice number}<br>${W.date}: {date}<br>${by}: {pay by date}`, withPhone) + buyer(W) + items(W, 4) + p(`${pay}: {how to pay}`) + signs(W.by);
  add('invoice',
    ['इनवॉइस (बिल)', bill(HI, 'इनवॉइस', 'इनवॉइस नंबर', 'भुगतान की आखिरी तारीख', 'भुगतान कहाँ करें')],
    ['ఇన్వాయిస్ (బిల్లు)', bill(TE, 'ఇన్వాయిస్', 'ఇన్వాయిస్ నంబర్', 'చెల్లింపు గడువు తేదీ', 'ఎక్కడ చెల్లించాలి')]);
  const gst = (W, { t, no, place, heads, pay, legal }) => top(t, `${no}: {invoice number}<br>${W.date}: {date}<br>${place}: {place of supply}`, withGst) + buyer(W, '<br>GSTIN: {customer gstin}') +
    table([heads, ['{item 1 name}', '{hsn or sac code}', '{taxable value}', '{gst percent}', '{gst amount}'], ['', '', '', '', ''], ['', '', '', '', ''], [W.total, '', '', '', '']], { w: [26, 17, 21, 17, 19], num: [2, 3, 4], sum: [2, 4] }) +
    p('CGST: ₹{cgst amount} · SGST: ₹{sgst amount} · IGST: ₹{igst amount}', `<b>${pay}: ₹{total to pay}</b><br>${W.words}: {words for the sum}`) + signs(W.by) + note(legal);
  add('gst-invoice',
    ['GST इनवॉइस', gst(HI, { t: 'टैक्स इनवॉइस', no: 'इनवॉइस नंबर', place: 'आपूर्ति का स्थान', heads: ['सामान', 'HSN या SAC', 'कर योग्य रकम (₹)', 'GST दर', 'GST (₹)'], pay: 'कुल भुगतान', legal: 'अपने अकाउंटेंट से पूछ लें कि आपके कारोबार के बिल में जो कुछ होना ज़रूरी है, वह सब इसमें है या नहीं।' })],
    ['GST ఇన్వాయిస్', gst(TE, { t: 'ట్యాక్స్ ఇన్వాయిస్', no: 'ఇన్వాయిస్ నంబర్', place: 'సరఫరా స్థలం', heads: ['వస్తువు', 'HSN లేదా SAC', 'పన్ను వర్తించే విలువ (₹)', 'GST రేటు', 'GST (₹)'], pay: 'చెల్లించాల్సిన మొత్తం', legal: 'మీ వ్యాపారం బిల్లులో ఉండాల్సినవన్నీ ఇందులో ఉన్నాయో లేదో మీ అకౌంటెంట్‌ను అడగండి.' })]);
  const quote = (W, { t, no, until, terms, pay, ready, may }) => top(t, `${no}: {quotation number}<br>${W.date}: {date}<br>${until}: {valid until date}`, withPhone) + buyer(W) + items(W, 4) + h2(terms) + list('ul', [`${pay}: {payment terms}`, `${ready}: {when it will be ready}`, may]) + signs(W.by);
  add('quotation',
    ['कोटेशन', quote(HI, { t: 'कोटेशन', no: 'कोटेशन नंबर', until: 'किस तारीख तक मान्य', terms: 'शर्तें', pay: 'भुगतान', ready: 'कब तक तैयार होगा', may: 'काम बदलने पर कीमत बदल सकती है।' })],
    ['కొటేషన్', quote(TE, { t: 'కొటేషన్', no: 'కొటేషన్ నంబర్', until: 'ఏ తేదీ వరకు వర్తిస్తుంది', terms: 'షరతులు', pay: 'చెల్లింపు', ready: 'ఎప్పటికి సిద్ధమవుతుంది', may: 'పని మారితే ధర మారవచ్చు.' })]);
  const order = (W, { t, no, by, from, to, pay }) => top(t, `${no}: {order number}<br>${W.date}: {date}<br>${by}: {deliver by date}`) + p(`<b>${from}</b><br>{supplier name}<br>{supplier address}`, `<b>${to}</b><br>{delivery address}`) + items(W, 4) + p(`${pay}: {payment terms}`) + signs(W.by);
  add('purchase-order',
    ['खरीद ऑर्डर', order(HI, { t: 'खरीद ऑर्डर', no: 'ऑर्डर नंबर', by: 'डिलीवरी की आखिरी तारीख', from: 'सप्लायर', to: 'डिलीवरी का पता', pay: 'भुगतान' })],
    ['కొనుగోలు ఆర్డర్', order(TE, { t: 'కొనుగోలు ఆర్డర్', no: 'ఆర్డర్ నంబర్', by: 'డెలివరీ గడువు తేదీ', from: 'సరఫరాదారు', to: 'డెలివరీ చిరునామా', pay: 'చెల్లింపు' })]);
  const challan = (W, { t, no, ord, to, state, good, sign, when }) => top(t, `${no}: {note number}<br>${W.date}: {date}<br>${ord}: {order number}`) + p(`<b>${to}</b><br>{customer name}<br>{delivery address}`) +
    table([[W.item, W.qty, state], ['{item 1 name}', '{item 1 quantity}', ''], ['', '', ''], ['', '', '']], { w: [50, 26, 24], num: [1] }) + p(good) + signs(sign, when);
  add('delivery-note',
    ['डिलीवरी चालान', challan(HI, { t: 'डिलीवरी चालान', no: 'चालान नंबर', ord: 'ऑर्डर नंबर', to: 'किन्हें पहुँचाया गया', state: 'हालत', good: 'सामान अच्छी हालत में मिला:', sign: 'नाम और हस्ताक्षर', when: 'तारीख और समय' })],
    ['డెలివరీ చలాన్', challan(TE, { t: 'డెలివరీ చలాన్', no: 'చలాన్ నంబర్', ord: 'ఆర్డర్ నంబర్', to: 'ఎవరికి అందించారు', state: 'స్థితి', good: 'వస్తువులు మంచి స్థితిలో అందాయి:', sign: 'పేరు, సంతకం', when: 'తేదీ, సమయం' })]);
  add('payment-receipt',
    ['रसीद', top('रसीद', 'रसीद नंबर: {receipt number}<br>तारीख: {date}') + p('<b>{received from}</b> से <b>₹{amount}</b> प्राप्त हुए।', 'शब्दों में: {words for the sum}', 'किस चीज़ के लिए: {what it was for}', 'भुगतान का तरीका: {cash upi card or cheque}') + signs('प्राप्तकर्ता: {signed by}')],
    ['రసీదు', top('రసీదు', 'రసీదు నంబర్: {receipt number}<br>తేదీ: {date}') + p('<b>{received from}</b> గారి నుండి <b>₹{amount}</b> అందింది.', 'అక్షరాలలో: {words for the sum}', 'దేని కోసం: {what it was for}', 'చెల్లించిన విధానం: {cash upi card or cheque}') + signs('అందుకున్నవారు: {signed by}')]);
  const voucher = (t, no, d, rows, who) => top(t, `${no}: {voucher number}<br>${d}: {date}`, '<b>{company name}</b>') + facts(rows.map((h, i) => [h, ['{paid to}', '{what it was for}', '{expense head}', '{cash upi card or cheque}', '₹{amount}', '{words for the sum}'][i]])) + signs(...who);
  add('payment-voucher',
    ['भुगतान वाउचर', voucher('भुगतान वाउचर', 'वाउचर नंबर', 'तारीख', ['किन्हें भुगतान', 'किस चीज़ के लिए', 'खर्च का मद', 'भुगतान का तरीका', 'रकम', 'शब्दों में'], ['बनाने वाले', 'मंज़ूरी देने वाले', 'पाने वाले'])],
    ['చెల్లింపు వోచర్', voucher('చెల్లింపు వోచర్', 'వోచర్ నంబర్', 'తేదీ', ['ఎవరికి చెల్లింపు', 'దేని కోసం', 'ఖర్చు పద్దు', 'చెల్లించిన విధానం', 'మొత్తం', 'అక్షరాలలో'], ['తయారీ', 'ఆమోదం', 'స్వీకర్త'])]);
  const credit = (W, { t, no, inv, why, last }) => top(t, `${no}: {credit note number}<br>${W.date}: {date}<br>${inv}: {invoice number}, {invoice date}`, withGst) + buyer(W) + p(`${why}: {reason for the credit}`) + items(W, 3, last) + signs(W.by);
  add('credit-note',
    ['क्रेडिट नोट', credit(HI, { t: 'क्रेडिट नोट', no: 'क्रेडिट नोट नंबर', inv: 'किस इनवॉइस के लिए', why: 'कारण', last: 'कुल क्रेडिट' })],
    ['క్రెడిట్ నోట్', credit(TE, { t: 'క్రెడిట్ నోట్', no: 'క్రెడిట్ నోట్ నంబర్', inv: 'ఏ ఇన్వాయిస్ కోసం', why: 'కారణం', last: 'మొత్తం క్రెడిట్' })]);
  const offer = ({ sub, need, plan, steps, heads, price, next, go }) => title('{proposal title}') + under(sub) + h2(need) + p('{what the customer needs}') + h2(plan) + p('{what you will do}') + h2(steps) + table([heads, ['1', '', ''], ['2', '', ''], ['3', '', '']], { w: [14, 56, 30] }) + h2(price) + p('₹{total price}<br>{payment terms}') + h2(next) + p(go);
  add('proposal',
    ['काम का प्रस्ताव', offer({ sub: 'ग्राहक: {customer name} · कंपनी: {company name} · {date}', need: 'आपकी ज़रूरत', plan: 'हमारा सुझाव', steps: 'चरण और तारीखें', heads: ['चरण', 'आपको क्या मिलेगा', 'कब तक'], price: 'कीमत', next: 'अगला कदम', go: 'आगे बढ़ने के लिए कृपया {reply by date} तक {your name} को {your phone} पर जवाब दें।' })],
    ['పని ప్రతిపాదన', offer({ sub: 'కస్టమర్: {customer name} · కంపెనీ: {company name} · {date}', need: 'మీ అవసరం', plan: 'మా సూచన', steps: 'దశలు, తేదీలు', heads: ['దశ', 'మీకు ఏం అందుతుంది', 'గడువు'], price: 'ధర', next: 'తర్వాతి అడుగు', go: 'ముందుకు వెళ్లడానికి దయచేసి {reply by date} లోపు {your name} గారికి {your phone} నంబర్‌లో సమాధానం ఇవ్వండి.' })]);

  /* ---------- more agreements ---------- */
  const sealHi = ['गवाह', 'नाम और पता:', legalHi], sealTe = ['సాక్షి', 'పేరు, చిరునామా:', legalTe];
  add('service-agreement',
    ['सेवा का समझौता', deal('सेवा का समझौता', 'यह समझौता {date} को {provider name} (सेवा देने वाले), पता {provider address}, और {client name} (सेवा लेने वाले), पता {client address}, के बीच किया गया है।', [
      ['1. काम', '{the work to be done}'], ['2. तारीखें', 'काम {start date} से शुरू होगा और {finish date} तक पूरा किया जाएगा।'], ['3. भुगतान', 'सेवा लेने वाले ₹{total fee} देंगे।<br>भुगतान कब होगा: {when it is paid}'],
      ['4. बदलाव', 'काम या कीमत में बदलाव तभी माना जाएगा जब दोनों लिखकर सहमत हों।'], ['5. गोपनीय जानकारी', 'दोनों एक दूसरे के कारोबार की जानकारी किसी और को नहीं देंगे।'], ['6. समझौता खत्म करना', 'दोनों में से कोई भी {length of notice} का लिखित नोटिस देकर इसे खत्म कर सकता है। तब तक हुए काम का भुगतान किया जाएगा।']],
      '{provider name}<br>सेवा देने वाले', '{client name}<br>सेवा लेने वाले', ...sealHi)],
    ['సేవా ఒప్పందం', deal('సేవా ఒప్పందం', 'ఈ ఒప్పందం {date} తేదీన {provider name} (సేవ అందించేవారు), చిరునామా {provider address}, మరియు {client name} (సేవ పొందేవారు), చిరునామా {client address}, మధ్య కుదిరింది.', [
      ['1. పని', '{the work to be done}'], ['2. తేదీలు', 'పని {start date} తేదీన మొదలై {finish date} లోపు పూర్తవుతుంది.'], ['3. చెల్లింపు', 'సేవ పొందేవారు ₹{total fee} చెల్లిస్తారు.<br>ఎప్పుడు చెల్లిస్తారు: {when it is paid}'],
      ['4. మార్పులు', 'ఇద్దరూ రాతపూర్వకంగా అంగీకరించినప్పుడే పనిలో లేదా ధరలో మార్పు చెల్లుతుంది.'], ['5. రహస్య సమాచారం', 'ఒకరి వ్యాపారం గురించి తెలిసిన విషయాలను మరొకరు ఎవరికీ చెప్పకూడదు.'], ['6. ఒప్పందం ముగింపు', 'ఎవరైనా {length of notice} ముందు రాతపూర్వక నోటీసు ఇచ్చి దీనిని ముగించవచ్చు. అప్పటివరకు చేసిన పనికి చెల్లించాలి.']],
      '{provider name}<br>సేవ అందించేవారు', '{client name}<br>సేవ పొందేవారు', ...sealTe)]);
  add('freelance-contract',
    ['फ़्रीलांस काम का समझौता', deal('फ़्रीलांस काम का समझौता', 'यह समझौता {date} को {freelancer name} (फ़्रीलांसर) और {client name} (सेवा लेने वाले) के बीच किया गया है।', [
      ['1. काम', '{the work to be done}<br>बदलाव कितनी बार शामिल हैं: {number of changes}। इससे ज़्यादा बदलाव का शुल्क अलग होगा।'], ['2. तारीखें', 'पहला प्रारूप {first draft date} तक, और पूरा काम {finish date} तक दिया जाएगा।'], ['3. भुगतान', 'कुल फ़ीस ₹{total fee} है। इसमें से ₹{advance amount} काम शुरू होने से पहले और बाकी रकम काम मिलने पर दी जाएगी।'],
      ['4. देरी से भुगतान', 'भुगतान में {number of days} दिन से ज़्यादा देरी होने पर फ़्रीलांसर काम रोक सकते हैं।'], ['5. काम किसका होगा', 'पूरी फ़ीस मिलने पर काम सेवा लेने वाले का हो जाएगा। लिखकर मना न किया जाए तो फ़्रीलांसर इसे अपने काम के नमूने के रूप में दिखा सकते हैं।'], ['6. काम रद्द करना', 'सेवा लेने वाले रद्द करें तो अब तक हुए काम का भुगतान होगा। फ़्रीलांसर रद्द करें तो जो काम नहीं हुआ, उसकी रकम लौटाई जाएगी।']],
      '{freelancer name}<br>फ़्रीलांसर', '{client name}<br>सेवा लेने वाले', ...sealHi)],
    ['ఫ్రీలాన్స్ పని ఒప్పందం', deal('ఫ్రీలాన్స్ పని ఒప్పందం', 'ఈ ఒప్పందం {date} తేదీన {freelancer name} (ఫ్రీలాన్సర్), {client name} (సేవ పొందేవారు) మధ్య కుదిరింది.', [
      ['1. పని', '{the work to be done}<br>ఎన్నిసార్లు మార్పులు చేస్తారు: {number of changes}. అంతకంటే ఎక్కువ మార్పులకు రుసుము వేరుగా ఉంటుంది.'], ['2. తేదీలు', 'మొదటి ప్రతిని {first draft date} లోపు, పూర్తి పనిని {finish date} లోపు ఇవ్వాలి.'], ['3. చెల్లింపు', 'మొత్తం ఫీజు ₹{total fee}. ఇందులో ₹{advance amount} పని మొదలయ్యే ముందు, మిగిలినది పని అందినప్పుడు చెల్లించాలి.'],
      ['4. ఆలస్యంగా చెల్లింపు', 'చెల్లింపు {number of days} రోజుల కంటే ఎక్కువ ఆలస్యమైతే ఫ్రీలాన్సర్ పనిని ఆపవచ్చు.'], ['5. పని ఎవరిది', 'పూర్తి ఫీజు చెల్లించిన తర్వాత పని సేవ పొందేవారిది అవుతుంది. రాతపూర్వకంగా వద్దని చెప్పకపోతే ఫ్రీలాన్సర్ దీనిని తమ పనికి నమూనాగా చూపించవచ్చు.'], ['6. రద్దు', 'సేవ పొందేవారు రద్దు చేస్తే, అప్పటివరకు చేసిన పనికి చెల్లించాలి. ఫ్రీలాన్సర్ రద్దు చేస్తే, చేయని పనికి తీసుకున్న డబ్బు తిరిగి ఇవ్వాలి.']],
      '{freelancer name}<br>ఫ్రీలాన్సర్', '{client name}<br>సేవ పొందేవారు', ...sealTe)]);
  add('nda',
    ['गोपनीयता का समझौता', deal('गोपनीयता का समझौता', 'यह समझौता {date} को {first party name}, पता {first party address}, और {second party name}, पता {second party address}, के बीच किया गया है, ताकि दोनों इस विषय पर बात कर सकें: {what you will discuss}।', [
      ['1. क्या गोपनीय है', 'इस काम के लिए एक दूसरे को दी गई हर वह जानकारी, जिस पर गोपनीय लिखा हो या जिसे कोई भी गोपनीय समझे।'], ['2. दोनों का वादा', 'जानकारी का इस्तेमाल केवल इसी काम के लिए करेंगे, उसे सुरक्षित रखेंगे, और केवल उन्हीं लोगों को देंगे जिन्हें उसकी ज़रूरत है और जो उसे गोपनीय रखेंगे।'], ['3. क्या इसमें शामिल नहीं है', 'जो जानकारी पहले से सार्वजनिक है, पहले से मालूम थी, खुद पता चली, या जिसे कानून के अनुसार दिखाना ज़रूरी है।'],
      ['4. कब तक', 'यह वादा आज से {how long} तक रहेगा।'], ['5. जानकारी लौटाना', 'माँगने पर दोनों मिली हुई जानकारी लौटा देंगे या नष्ट कर देंगे।']],
      '{first party name}<br>पहला पक्ष', '{second party name}<br>दूसरा पक्ष', ...sealHi)],
    ['గోప్యతా ఒప్పందం', deal('గోప్యతా ఒప్పందం', 'ఈ ఒప్పందం {date} తేదీన {first party name}, చిరునామా {first party address}, మరియు {second party name}, చిరునామా {second party address}, మధ్య కుదిరింది. చర్చించే విషయం: {what you will discuss}.', [
      ['1. ఏది రహస్యం', 'ఈ పని కోసం ఒకరు మరొకరికి ఇచ్చిన సమాచారంలో రహస్యం అని రాసినది, లేదా రహస్యమని ఎవరికైనా అర్థమయ్యేది.'], ['2. ఇద్దరి హామీ', 'సమాచారాన్ని ఈ పనికి మాత్రమే వాడాలి, భద్రంగా ఉంచాలి, అవసరమైనవారికి, రహస్యంగా ఉంచేవారికి మాత్రమే ఇవ్వాలి.'], ['3. ఇందులోకి రానివి', 'ఇప్పటికే అందరికీ తెలిసినది, ముందే తెలిసినది, సొంతంగా తెలుసుకున్నది, లేదా చట్ట ప్రకారం చూపించాల్సినది.'],
      ['4. ఎంత కాలం', 'ఈ హామీలు ఈ రోజు నుండి ఇంత కాలం ఉంటాయి: {how long}.'], ['5. తిరిగి ఇవ్వడం', 'అడిగినప్పుడు, అందుకున్న సమాచారాన్ని ఇద్దరూ తిరిగి ఇవ్వాలి లేదా నాశనం చేయాలి.']],
      '{first party name}<br>మొదటి పక్షం', '{second party name}<br>రెండవ పక్షం', ...sealTe)]);
  add('partnership-deed',
    ['साझेदारी का समझौता', deal('साझेदारी का समझौता', 'यह समझौता {date} को {first partner name}, पता {first partner address}, और {second partner name}, पता {second partner address}, के बीच किया गया है।', [
      ['1. कारोबार', 'दोनों साझेदार {start date} से यह कारोबार चलाएँगे: {kind of business}।<br>कारोबार का नाम: {business name}<br>कारोबार का पता: {business address}'], ['2. लगाई गई रकम', '{first partner name}: ₹{first partner amount}<br>{second partner name}: ₹{second partner amount}'], ['3. लाभ और हानि', 'पहले साझेदार का हिस्सा {first partner share} और दूसरे साझेदार का हिस्सा {second partner share} होगा।'],
      ['4. काम और फ़ैसले', 'दोनों कारोबार चलाने में हिस्सा लेंगे। लोन लेने, नया साझेदार जोड़ने या कारोबार बंद करने के लिए दोनों की लिखित सहमति ज़रूरी है।'], ['5. बैंक और हिसाब', 'चेक पर हस्ताक्षर: {who signs cheques}। दोनों साझेदार कभी भी हिसाब देख सकते हैं।'], ['6. कोई साझेदार अलग हो तो', '{length of notice} का लिखित नोटिस देना होगा। उनके हिस्से का हिसाब करके {time to pay the share} के अंदर भुगतान किया जाएगा।'], ['7. मतभेद होने पर', 'पहले इनकी मदद से सुलझाने की कोशिश की जाएगी: {who settles disagreements}।']],
      '{first partner name}<br>पहले साझेदार', '{second partner name}<br>दूसरे साझेदार', ...sealHi)],
    ['భాగస్వామ్య ఒప్పందం', deal('భాగస్వామ్య ఒప్పందం', 'ఈ ఒప్పందం {date} తేదీన {first partner name}, చిరునామా {first partner address}, మరియు {second partner name}, చిరునామా {second partner address}, మధ్య కుదిరింది.', [
      ['1. వ్యాపారం', 'భాగస్వాములు ఇద్దరూ {start date} నుండి ఈ వ్యాపారం నడుపుతారు: {kind of business}.<br>వ్యాపారం పేరు, చిరునామా: {business name}, {business address}.'], ['2. పెట్టుబడి', '{first partner name}: ₹{first partner amount}, {second partner name}: ₹{second partner amount}.'], ['3. లాభం, నష్టం', 'మొదటి భాగస్వామి వాటా {first partner share}, రెండవ భాగస్వామి వాటా {second partner share}.'],
      ['4. పని, నిర్ణయాలు', 'ఇద్దరూ వ్యాపారం నడపడంలో పాల్గొంటారు. రుణం తీసుకోవడానికి, కొత్త భాగస్వామిని చేర్చుకోవడానికి, వ్యాపారాన్ని మూసివేయడానికి ఇద్దరి రాతపూర్వక అంగీకారం అవసరం.'], ['5. బ్యాంకు, లెక్కలు', 'చెక్కులపై సంతకం చేసేవారు: {who signs cheques}. భాగస్వాములు ఇద్దరూ ఎప్పుడైనా లెక్కలు చూడవచ్చు.'], ['6. ఎవరైనా వైదొలగితే', '{length of notice} ముందు రాతపూర్వక నోటీసు ఇవ్వాలి. వారి వాటాను లెక్కకట్టి ఈ గడువులోపు చెల్లించాలి: {time to pay the share}.'], ['7. విభేదాలు వస్తే', 'ముందుగా వీరి సహాయంతో పరిష్కరించుకోవడానికి ప్రయత్నిస్తారు: {who settles disagreements}.']],
      '{first partner name}<br>మొదటి భాగస్వామి', '{second partner name}<br>రెండవ భాగస్వామి', ...sealTe)]);

  /* ---------- events and certificates ---------- */
  const event = ({ guests, jobs, jobHeads, budget, budHeads, venue, food, decor, total, day, dayHeads }) => title('{event name}') + under(`{event date} · {venue name} · ${guests}: {number of guests}`) + h2(jobs) + blank(jobHeads, 3, { w: [44, 22, 20, 14] }) + h2(budget) +
    table([budHeads, [venue, '', ''], [food, '', ''], [decor, '', ''], [total, '', '']], { w: [50, 25, 25], num: [1, 2], sum: [1, 2] }) + h2(day) + blank(dayHeads, 3, { w: [24, 76] });
  add('event-plan',
    ['कार्यक्रम की योजना', event({ guests: 'मेहमान', jobs: 'काम', jobHeads: ['काम', 'कौन करेगा', 'कब तक', 'हो गया'], budget: 'बजट', budHeads: ['मद', 'अनुमान (₹)', 'खर्च (₹)'], venue: 'जगह', food: 'खाना', decor: 'सजावट', total: 'कुल', day: 'कार्यक्रम का दिन', dayHeads: ['समय', 'क्या होगा'] })],
    ['కార్యక్రమ ప్రణాళిక', event({ guests: 'అతిథులు', jobs: 'పనులు', jobHeads: ['పని', 'ఎవరు', 'గడువు', 'పూర్తి'], budget: 'బడ్జెట్', budHeads: ['అంశం', 'అంచనా (₹)', 'ఖర్చు (₹)'], venue: 'వేదిక', food: 'భోజనం', decor: 'అలంకరణ', total: 'మొత్తం', day: 'కార్యక్రమం రోజు', dayHeads: ['సమయం', 'ఏం జరుగుతుంది'] })]);
  const trip = ({ t, sub, go, stay, stayHeads, days, day, keep, calls }) => title(t) + under(sub) + blank(go, 2) + h2(stay) + blank(stayHeads, 2) + h2(days) + list('ul', [1, 2, 3].map(n => `${day} ${n}:`)) + h2(keep) + list('ul', calls);
  add('travel-itinerary',
    ['यात्रा की योजना', trip({ t: 'यात्रा: {where you are going}', sub: '{start date} से {end date} तक', go: ['तारीख', 'कहाँ से कहाँ', 'साधन', 'बुकिंग नंबर'], stay: 'ठहरने की जगह', stayHeads: ['तारीखें', 'जगह', 'फ़ोन', 'बुकिंग नंबर'], days: 'हर दिन की योजना', day: 'दिन', keep: 'ज़रूरी नंबर', calls: ['आपातकाल:', 'होटल:', 'घर पर कोई:'] })],
    ['ప్రయాణ ప్రణాళిక', trip({ t: 'ప్రయాణం: {where you are going}', sub: '{start date} నుండి {end date} వరకు', go: ['తేదీ', 'ఎక్కడి నుండి ఎక్కడికి', 'ప్రయాణ సాధనం', 'బుకింగ్ నంబర్'], stay: 'బస చేసే చోటు', stayHeads: ['తేదీలు', 'స్థలం', 'ఫోన్', 'బుకింగ్ నంబర్'], days: 'రోజువారీ ప్రణాళిక', day: 'రోజు', keep: 'ముఖ్యమైన నంబర్లు', calls: ['అత్యవసరం:', 'హోటల్:', 'ఇంట్లో ఒకరు:'] })]);
  const award = (colour, t, given, lines) => drop(8) + mid('<b>{school or company name}</b>', 20) + mid(`<b><span style="color:${colour}">${t}</span></b>`, 36, ';margin-top:16pt') + mid(given, 15, ';margin-top:18pt') + mid('<b>{full name}</b>', 34, ';margin-top:6pt') + lines.map(x => mid(x, 17)).join('') + mid('{date}', 14, ';margin-top:12pt') + signsMid('{first signature name}', '{second signature name}');
  add('certificate',
    ['उपलब्धि प्रमाण पत्र', award('#1f3a6e', 'उपलब्धि प्रमाण पत्र', 'यह प्रमाण पत्र सम्मान के साथ दिया जाता है', ['उपलब्धि: {achievement}', '{event or course name}'])],
    ['ప్రశంసా పత్రం', award('#1f3a6e', 'ప్రశంసా పత్రం', 'ఈ పత్రాన్ని గౌరవంతో అందజేస్తున్నాము', ['సాధించిన విజయం: {achievement}', '{event or course name}'])]);
  add('certificate-participation',
    ['सहभागिता प्रमाण पत्र', award('#0b6157', 'सहभागिता प्रमाण पत्र', 'यह प्रमाण पत्र सम्मान के साथ दिया जाता है', ['{event name} में भाग लेने के लिए', 'जगह: {place of the event}'])],
    ['పాల్గొన్నవారికి ధృవపత్రం', award('#0b6157', 'పాల్గొన్నందుకు ధృవపత్రం', 'ఈ పత్రాన్ని గౌరవంతో అందజేస్తున్నాము', ['{event name} కార్యక్రమంలో పాల్గొన్నందుకు', 'స్థలం: {place of the event}'])]);

  /* ---------- reports and notes ---------- */
  const parts = heads => heads.map(h => h2(h) + gap).join(''), one = list('ul', ['']);
  const cv = ([me, exp, edu, skills, langs]) => title('{your name}') + under('{your city} · {your phone} · {your email}') + h2(me) + p('{a few lines about you}') + h2(exp) + '<h3>{latest job title}, {latest employer}</h3><p class="caption">{years worked there}</p>' + list('ul', ['{what you did and achieved}', '']) + h2(edu) + p('{highest qualification}, {college or school}, {year passed}') + h2(skills) + p('{your skills}') + h2(langs) + p('{languages you know}');
  add('resume', ['रिज़्यूमे', cv(['मेरे बारे में', 'अनुभव', 'शिक्षा', 'हुनर', 'भाषाएँ'])], ['రెజ్యూమే', cv(['నా గురించి', 'అనుభవం', 'చదువు', 'నైపుణ్యాలు', 'భాషలు'])]);
  const report = heads => title('{report title}') + under('{your name} · {date}') + parts(heads);
  add('report', ['रिपोर्ट', report(['सारांश', 'पृष्ठभूमि', 'क्या पता चला', 'इसका मतलब', 'आगे क्या करना है'])], ['నివేదిక', report(['సారాంశం', 'నేపథ్యం', 'ఏం తెలిసింది', 'దీని అర్థం', 'తర్వాత ఏం చేయాలి'])]);
  const minutes = (here, said, done, who, heads) => title('{meeting name}') + under('{date} · {place or link}') + p(`<b>${here}:</b> {who came}`) + h2(said) + one + h2(done) + one + h2(who) + blank(heads, 3, { w: [56, 22, 22] });
  add('meeting-notes', ['बैठक का विवरण', minutes('उपस्थित', 'क्या चर्चा हुई', 'क्या तय हुआ', 'कौन क्या करेगा', ['काम', 'कौन', 'कब तक'])], ['సమావేశం వివరాలు', minutes('హాజరైనవారు', 'ఏం చర్చించారు', 'ఏం నిర్ణయించారు', 'ఎవరు ఏం చేస్తారు', ['పని', 'ఎవరు', 'గడువు'])]);
  const agenda = (t, aim, heads, first, last, bring) => title(`${t}: {meeting name}`) + under('{date} · {time} · {place or link}') + p(`<b>${aim}:</b> {aim of the meeting}`) + table([heads, [first, '', '5'], ['', '', ''], ['', '', ''], [last, '', '5']], { w: [50, 26, 24], num: [2] }) + h2(bring) + one;
  add('agenda', ['बैठक की कार्यसूची', agenda('कार्यसूची', 'उद्देश्य', ['विषय', 'कौन बताएगा', 'मिनट'], 'स्वागत', 'कोई और बात', 'साथ लाएँ या पहले पढ़ें')], ['సమావేశం ఎజెండా', agenda('ఎజెండా', 'ఉద్దేశం', ['అంశం', 'ఎవరు', 'నిమిషాలు'], 'స్వాగతం', 'ఇతర విషయాలు', 'తీసుకురావాల్సినవి, చదవాల్సినవి')]);
  const brief = (led, goal, yes, no, dates, heads, risks) => title('{project name}') + under(`${led}: {project lead} · {date}`) + h2(goal) + p('{goal}') + h2(yes) + one + h2(no) + one + h2(dates) + blank(heads, 2, { w: [56, 22, 22] }) + h2(risks) + one;
  add('project-brief', ['प्रोजेक्ट का सार', brief('प्रमुख', 'लक्ष्य', 'क्या शामिल है', 'क्या शामिल नहीं है', 'तारीखें', ['क्या', 'कब तक', 'कौन'], 'जोखिम')], ['ప్రాజెక్ట్ సారాంశం', brief('నాయకత్వం', 'లక్ష్యం', 'ఇందులో ఉన్నవి', 'ఇందులో లేనివి', 'తేదీలు', ['ఏమిటి', 'గడువు', 'ఎవరు'], 'ఇబ్బందులు రాగల విషయాలు')]);
  const sop = (ver, keeps, when, need, steps, wrong) => title('{name of the procedure}') + under(`${ver}: {version} · {date} · ${keeps}: {who keeps it up to date}`) + h2(when) + gap + h2(need) + one + h2(steps) + list('ol', ['', '', '']) + h2(wrong) + gap;
  add('sop', ['काम करने की प्रक्रिया', sop('संस्करण', 'ज़िम्मेदार', 'कब इस्तेमाल करें', 'क्या-क्या चाहिए', 'चरण', 'कुछ गड़बड़ हो जाए तो')], ['పని చేసే విధానం', sop('వెర్షన్', 'బాధ్యత', 'ఎప్పుడు వాడాలి', 'కావాల్సినవి', 'దశలు', 'ఏదైనా పొరపాటు జరిగితే')]);
  const todo = things => title('{checklist name}') + `<ul class="todo">${things.map(t => `<li>${t}</li>`).join('')}</ul>`;
  add('checklist', ['कामों की सूची', todo(['पहला काम', 'दूसरा काम', 'तीसरा काम'])], ['పనుల జాబితా', todo(['మొదటి పని', 'రెండవ పని', 'మూడవ పని'])]);
  const form = (how, rows, who) => title('{form name}') + p(how) + facts(rows.map(r => [r, ''])) + signs(...who);
  add('form', ['फ़ॉर्म', form('कृपया साफ़ अक्षरों में लिखें।', ['नाम', 'जन्म तिथि', 'फ़ोन', 'ईमेल', 'पता', 'कुछ और'], ['हस्ताक्षर', 'तारीख'])], ['ఫారం', form('దయచేసి స్పష్టమైన అక్షరాలతో రాయండి.', ['పేరు', 'పుట్టిన తేదీ', 'ఫోన్', 'ఈమెయిల్', 'చిరునామా', 'ఇంకేదైనా'], ['సంతకం', 'తేదీ'])]);
  const talk = (heads, say) => title('{presentation title}') + under('{your name} · {date}') + heads.map((h, i) => h2(`${i + 1}. ${h}`) + list('ul', say)).join('');
  add('presentation', ['प्रस्तुति की रूपरेखा', talk(['शुरुआत', 'मुख्य बात', 'प्रमाण', 'आगे क्या करना है'], ['क्या कहना है:', 'क्या दिखाना है:'])], ['ప్రజెంటేషన్ రూపురేఖలు', talk(['ప్రారంభం', 'ముఖ్యమైన విషయం', 'రుజువు', 'తర్వాత ఏం చేయాలి'], ['ఏం చెప్పాలి:', 'ఏం చూపించాలి:'])]);
  const sheet = (updated, heads) => title('{what the sheet is about}') + under(`${updated}: {date}`) + parts(heads);
  add('faq-sheet', ['जानकारी पत्र', sheet('अपडेट', ['यह क्या है?', 'यह किनके लिए है?', 'यह कैसे काम करता है?', 'इसका खर्च कितना है?', 'किनसे पूछें?'])], ['సమాచార పత్రం', sheet('అప్‌డేట్', ['ఇది ఏమిటి?', 'ఇది ఎవరి కోసం?', 'ఇది ఎలా పనిచేస్తుంది?', 'దీనికి ఎంత ఖర్చవుతుంది?', 'ఎవరిని అడగాలి?'])]);

  Object.assign(DOC_KIT, { hindi, telugu, firmHi, firmTe, oathHi, oathTe, legalHi, legalTe, translated });       // for js/doclangmore.js
  return out;
})());
