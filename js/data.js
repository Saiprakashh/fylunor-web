/* Fylunor — static content: onboarding, tools, sample files, recommendations */

const ONBOARDING = [
  {
    art: 'workspace',
    title: 'Everything in {one workspace}',
    body: 'Documents, scans, PDFs and images live together. No more jumping between five apps.',
    /* On the picture: icon, words, and where, as percentages of it. */
    tags: [['i-doc', 'Documents', 'left:0;top:9%'], ['i-pdf', 'PDFs', 'right:3%;top:26%'], ['i-image', 'Images', 'left:4%;bottom:5%']],
    points: ['Create documents', 'Edit files', 'Scan papers', 'Convert formats', 'Manage PDFs', 'Work with images']
  },
  {
    art: 'scan',
    title: 'Scan and {convert}',
    body: 'Turn paper into clean, searchable files, and change formats without uploading anything.',
    tags: [['i-scan', 'Finds the edges', 'left:0;top:2%'], ['i-search', 'Searchable', 'right:2%;top:56%'], ['i-convert', 'Changes format', 'right:0;bottom:7%']],
    points: ['Edge detection', 'Perspective correction', 'OCR', 'Searchable PDFs', 'Image conversion', 'File conversion']
  },
  {
    art: 'organise',
    title: 'Organise {everything}',
    body: 'Folders, tags and one search that looks inside your documents, not just at their names.',
    tags: [['i-star', 'Favourites', 'right:0;top:8%'], ['i-tag', 'Tags', 'left:1%;top:43%'], ['i-search', 'Search inside', 'left:5%;bottom:5%']],
    points: ['Folders', 'Tags', 'Favourites', 'Recent files', 'Universal search', 'Secure storage']
  },
  {
    art: 'drive',
    title: 'Your files, {your Drive}',
    body: 'Backup goes to your own Google Drive. Your documents are never stored on a Fylunor server.',
    tags: [['i-files', 'Saved on your phone', 'left:0;bottom:5%'], ['i-cloud', 'Your own Drive', 'right:0;top:12%'], ['i-undo', 'Easy to restore', 'right:0;bottom:25%']],
    points: ['Save locally', 'Back up to your Drive', 'Restore on a new device', 'Choose synced folders']
  },
  {
    /* "Your documents are never sent to us" rather than "nothing leaves the
       device". That server now exists, so the second would already be false —
       signing in sends a token to it. The first is still exactly true, and
       onboarding is the wrong place for the detail: the full account of what
       the subscription check sends is in the privacy policy (screens.js), which
       is where someone goes when they want it. */
    art: 'privacy',
    title: 'Privacy {and control}',
    body: 'You own your files. Scanning, OCR and every tool run on your device, and your documents are never sent to us.',
    tags: [['i-files', 'Your files', 'left:0;top:7%'], ['i-fingerprint', 'Fingerprint lock', 'right:0;top:32%'], ['i-lock', 'Private folders', 'left:0;bottom:9%']],
    points: ['You own your files', 'Your documents are never sent to us', 'Exclude sensitive folders', 'Biometric protection']
  }
];

const PRIMARY_ACTIONS = [
  { id: 'create', label: 'Create', icon: 'i-doc',    variant: 'create' },
  { id: 'scan',   label: 'Scan',   icon: 'i-scan',   variant: 'scan'   },
  { id: 'import', label: 'Import', icon: 'i-import', variant: 'import' },
  { id: 'convert', label: 'Convert', icon: 'i-convert', variant: 'convert' }
];

const CREATE_OPTIONS = [
  { id: 'document',     label: 'Document',      art: 'home/create', size: 'wide', say: 'Write, design and print' },
  { id: 'spreadsheet',  label: 'Spreadsheet',   art: 'kinds/sheet' },
  { id: 'presentation', label: 'Presentation',  art: 'kinds/deck' },
  { id: 'pdf',          label: 'PDF',           art: 'kinds/pdf' },
  { id: 'scan',         label: 'Scan',          art: 'kinds/scan' },
  { id: 'image',        label: 'Image',         art: 'kinds/image' },
  { id: 'form',         label: 'Form',          art: 'kinds/form' },
  { id: 'invoice',      label: 'Invoice',       art: 'tools/invoice', size: 'half' },
  { id: 'resume',       label: 'Resume',        art: 'tools/resume', size: 'half' },
  { id: 'template',     label: 'Ready-made templates', art: 'tools/template', size: 'wide', say: 'Over 800 letters, reports, planners, cards and agreements' }
];

const TOOL_CATEGORIES = [
  {
    id: 'documents', label: 'Documents', icon: 'i-doc',
    short: 'Documents', say: 'Start something new, or open any file',
    tools: [
      { id: 'doc-new',   label: 'Create document', icon: 'i-doc' },
      { id: 'doc-edit',  label: 'Edit document',   icon: 'i-write' },
      { id: 'file-open', label: 'Open any file',   icon: 'i-files', find: 'word excel powerpoint epub odt import view edit whatsapp chat contacts vcf calendar ics kindle mobi xlsb photoshop psd raw subtitles srt json zip font winmail bank' },
      { id: 'deck-new',    label: 'Presentation',  icon: 'i-deck' },
      { id: 'form-new',    label: 'Form',          icon: 'i-form' },
      { id: 'invoice-new', label: 'Invoice',       icon: 'i-invoice' },
      { id: 'resume',      label: 'Resume',        icon: 'i-resume' },
      { id: 'letter',    label: 'Letter',          icon: 'i-form', find: 'application request complaint bank job leave notice resignation invitation' },
      { id: 'report',    label: 'Report',          icon: 'i-summarise', find: 'daily weekly monthly project sales incident accident lab site visit inspection' },
      { id: 'text-new',  label: 'Plain text',      icon: 'i-type', find: 'txt notepad code note' },
      { id: 'templates', label: 'Templates',       icon: 'i-template', find: 'planner checklist certificate card invitation poster notice agreement register label worksheet' },
      { id: 'doc-calendar', label: 'Calendar', icon: 'i-clock', find: 'year month planner photo wall print 2027 festivals dates hindi telugu' },
      { id: 'doc-exam',  label: 'Question paper sets', icon: 'i-todo', find: 'exam test quiz mcq shuffle set a b answer key teacher school coaching' },
      { id: 'doc-practice', label: 'Practice sheets', icon: 'i-pencil', find: 'worksheet handwriting tracing alphabet varnamala sums maths word search flash cards kids children school' }
    ]
  },
  {
    id: 'docwork', label: 'Work on documents', icon: 'i-write',
    short: 'Join and change', say: 'Put together, change and compare',
    tools: [
      { id: 'doc-join',     label: 'Join documents',   icon: 'i-merge', find: 'merge combine word pdf excel slides photos bundle one file' },
      { id: 'doc-saveas',   label: 'Change file kind', icon: 'i-convert', find: 'convert word to pdf docx xlsx excel pptx powerpoint jpg png picture odt opendocument libreoffice epub rtf html markdown txt csv json ebook save as' },
      { id: 'doc-replace',  label: 'Find and change', icon: 'i-search', find: 'replace words everywhere many batch phone numbers emails dates highlight' },
      { id: 'doc-letters',  label: 'Letters from a list', icon: 'i-people', find: 'mail merge bulk certificates one for each person rows' },
      { id: 'file-compare', label: 'Compare two files', icon: 'i-compare', find: 'difference changes diff versions redline same' },
      { id: 'file-read',    label: 'Read aloud',       icon: 'i-speaker', find: 'listen voice speak audio mp3 text to speech' },
      { id: 'file-print',   label: 'Print',            icon: 'i-print', find: 'printer paper booklet both sides pages per sheet preview' },
      { id: 'doc-split',    label: 'Split a document', icon: 'i-split', find: 'cut divide chapters headings separate files spreadsheet tabs' },
      { id: 'doc-take',     label: 'Take things out',  icon: 'i-extract', find: 'extract pictures images tables links phone numbers emails dates contacts headings' },
      { id: 'doc-tidy',     label: 'Tidy up documents', icon: 'i-brush', find: 'clean extra spaces empty lines formatting fix' },
      { id: 'doc-dress',    label: 'One look for many', icon: 'i-pagesetup', find: 'header footer font margins paper watermark letterhead page numbers batch style' },
      { id: 'doc-labels',   label: 'Labels and envelopes', icon: 'i-tag', find: 'address stickers name badges tags mailing print' },
      { id: 'doc-count',    label: 'Count words',      icon: 'i-hash', find: 'word count characters letters pages reading time limit' },
      { id: 'doc-lock',     label: 'Lock Word and Excel files', icon: 'i-lock', find: 'password protect encrypt secure docx xlsx pptx powerpoint office' },
      { id: 'doc-unlock',   label: 'Take a password off', icon: 'i-shield', find: 'remove password unlock decrypt open locked docx xlsx pptx word excel powerpoint' },
      { id: 'doc-private',  label: 'Remove hidden details', icon: 'i-redact', find: 'metadata author name comments tracked changes hidden sheet tabs clean privacy inspect document' },
      { id: 'file-rename',  label: 'Rename many files', icon: 'i-pencil', find: 'batch bulk rename names number date file title order' },
      { id: 'doc-oldhindi', label: 'Old Hindi font to normal', icon: 'i-textbox', find: 'kruti dev krutidev devlys unicode mangal converter convert hindi typing legacy' }
    ]
  },
  {
    id: 'pdf', label: 'PDF', icon: 'i-pdf',
    short: 'PDF', say: 'The everyday PDF jobs',
    tools: [
      { id: 'pdf-markup',   label: 'Write on PDF', icon: 'i-pencil', find: 'annotate highlight draw arrow line circle comment photo white out cover' },
      { id: 'pdf-edit',     label: 'Change words', icon: 'i-write', find: 'edit text correct typo replace find rewrite' },
      { id: 'pdf-fill',     label: 'Fill a form',  icon: 'i-form', find: 'answer boxes blanks application' },
      { id: 'pdf-sign',     label: 'Sign',     icon: 'i-sign', find: 'signature initials date esign' },
      { id: 'pdf-stamp',    label: 'Stamp',    icon: 'i-track', find: 'paid approved received copy rubber seal date' },
      { id: 'pdf-merge',    label: 'Merge',    icon: 'i-merge', find: 'join combine put together' },
      { id: 'pdf-split',    label: 'Split',    icon: 'i-split', find: 'cut take out extract pages separate' },
      { id: 'pdf-organise', label: 'Organise', icon: 'i-organise', find: 'reorder delete pages rotate move copy insert' },
      { id: 'pdf-compress', label: 'Compress', icon: 'i-compress', find: 'smaller reduce size kb mb' },
      { id: 'pdf-convert',  label: 'Convert',  icon: 'i-convert', find: 'to pdf from pdf word excel jpg' },
      { id: 'pdf-export',   label: 'Export',   icon: 'i-share', find: 'whatsapp email print archive upload' },
      { id: 'portal',       label: 'Portal',   icon: 'i-check', find: 'upload form limit requirements' },
      { id: 'privacy',      label: 'Privacy Share', icon: 'i-shield', find: 'redact watermark safe copy' },
      { id: 'pdf-protect',  label: 'Protect',  icon: 'i-lock', find: 'password lock encrypt secure permissions' },
      { id: 'pdf-ocr',      label: 'Make searchable', icon: 'i-ocr', find: 'scan read words text recognise ocr' },
      { id: 'pdf-clean',    label: 'Clean a scan', icon: 'i-sparkle', find: 'straighten deskew white background punch holes' },
      { id: 'pdf-find',     label: 'Find in many PDFs', icon: 'i-search', find: 'search all files words collect pages' },
      { id: 'pdf-many',     label: 'Fill for many', icon: 'i-rows', find: 'bulk form spreadsheet excel list everyone' },
      { id: 'pdf-steps',    label: 'Several jobs at once', icon: 'i-todo', find: 'batch automate action chain list many files workflow steps together bulk' },
      { id: 'pdf-form',     label: 'Make a form', icon: 'i-select', find: 'fillable fields boxes create' }
    ]
  },
  {
    id: 'pdfpages', label: 'PDF pages', icon: 'i-columns',
    short: 'PDF pages', say: 'Cut, turn and lay out the pages',
    tools: [
      { id: 'pdf-crop',      label: 'Crop pages',      icon: 'i-crop', find: 'trim margin cut edges' },
      { id: 'pdf-turn',      label: 'Turn pages',      icon: 'i-turn-r', find: 'rotate sideways upside down' },
      { id: 'pdf-cut',       label: 'Split into files', icon: 'i-split', find: 'bookmark size every ranges burst' },
      { id: 'pdf-nup',       label: 'Pages per sheet', icon: 'i-columns', find: 'n-up 2 in 1 4 in 1 handout save paper tickets cards copies notes' },
      { id: 'pdf-halve',     label: 'Split double pages', icon: 'i-book', find: 'book scan two pages spread half left right cut in two' },
      { id: 'pdf-straight',  label: 'Straighten pages', icon: 'i-align-j', find: 'crooked tilt deskew scan slant' },
      { id: 'pdf-size',      label: 'Page size',       icon: 'i-pagesetup', find: 'resize a4 letter scale' },
      { id: 'pdf-margin',    label: 'Add margins',     icon: 'i-frame', find: 'binding holes gutter notes border white space' },
      { id: 'pdf-booklet',   label: 'Booklet',         icon: 'i-book', find: 'fold print brochure imposition signature' },
      { id: 'pdf-poster',    label: 'Poster',          icon: 'i-board', find: 'large tile enlarge a0 a1 a2 plan drawing' },
      { id: 'pdf-mix',       label: 'Mix two PDFs',    icon: 'i-merge', find: 'alternate interleave fronts backs scan' },
      { id: 'pdf-long',      label: 'One long page',   icon: 'i-rows', find: 'join stitch scroll continuous single' },
      { id: 'pdf-swap',      label: 'Replace pages',   icon: 'i-convert', find: 'swap change new page corrected' },
      { id: 'pdf-order',     label: 'Change the order', icon: 'i-sort', find: 'reverse last first move duplex fronts backs copies' },
      { id: 'pdf-blank-add', label: 'Add blank pages', icon: 'i-blank', find: 'insert empty' },
      { id: 'pdf-blank-off', label: 'Remove blank pages', icon: 'i-trash', find: 'delete empty' },
      { id: 'pdf-same',      label: 'Remove repeated pages', icon: 'i-copy', find: 'duplicate double twice same' }
    ]
  },
  {
    id: 'pdfmarks', label: 'PDF marks and safety', icon: 'i-watermark',
    short: 'PDF marks', say: 'Headers, stamps, and keeping things private',
    tools: [
      { id: 'pdf-header',     label: 'Header and footer', icon: 'i-letterhead', find: 'page numbers date' },
      { id: 'pdf-water',      label: 'Watermark',      icon: 'i-watermark', find: 'draft logo stamp' },
      { id: 'pdf-strip',      label: 'Remove headers and watermarks', icon: 'i-autofix', find: 'watermark logo footer page numbers delete take off' },
      { id: 'pdf-highlight',  label: 'Highlight words', icon: 'i-marker', find: 'mark underline strike find every search' },
      { id: 'pdf-bates',      label: 'Filing numbers', icon: 'i-numbers', find: 'bates stamping court legal' },
      { id: 'pdf-letterhead', label: 'Put on letterhead', icon: 'i-letterhead', find: 'background overlay stationery' },
      { id: 'pdf-redact',     label: 'Black out words', icon: 'i-erase', find: 'redact hide censor remove private aadhaar pan phone account number' },
      { id: 'pdf-hidden',     label: 'Remove hidden things', icon: 'i-shield', find: 'sanitize clean metadata comments scripts layers private' },
      { id: 'pdf-cert',       label: 'Sign with a certificate', icon: 'i-fingerprint', find: 'digital signature dsc pfx p12 certificate class 3' },
      { id: 'pdf-measure',    label: 'Measure on a plan', icon: 'i-adjust', find: 'ruler scale area square feet house drawing map length' },
      { id: 'pdf-signed',     label: 'Check signatures', icon: 'i-check', find: 'digital signature verify dsc certificate valid changed' },
      { id: 'pdf-flat',       label: 'Flatten',        icon: 'i-bucket', find: 'forms annotations lock' },
      { id: 'pdf-colours',    label: 'Black and white', icon: 'i-sun', find: 'grayscale grey dark mode invert colour ink cream night' },
      { id: 'pdf-details',    label: 'Details',        icon: 'i-tag', find: 'metadata title author properties fonts version how it opens' },
      { id: 'pdf-bookmarks',  label: 'Bookmarks',      icon: 'i-contents', find: 'outline contents table headings automatic' },
      { id: 'pdf-labels',     label: 'Page names',     icon: 'i-hash', find: 'labels roman numerals cover appendix numbering' },
      { id: 'pdf-attach',     label: 'Files inside',   icon: 'i-files', find: 'attachments attach embed' },
      { id: 'pdf-unlock',     label: 'Remove password', icon: 'i-lock', find: 'unlock lock decrypt open' },
      { id: 'pdf-repair',     label: 'Repair',         icon: 'i-settings', find: 'fix damaged broken corrupt' }
    ]
  },
  {
    id: 'pdfout', label: 'PDF into something else', icon: 'i-convert',
    short: 'PDF to…', say: 'Word, Excel, PowerPoint, pictures or text',
    tools: [
      { id: 'pdf-to-doc',    label: 'PDF to Word',     icon: 'i-doc', find: 'docx odt rtf edit convert same look' },
      { id: 'pdf-to-sheet',  label: 'PDF to Excel',    icon: 'i-sheet', find: 'xlsx csv table convert bank statement balance' },
      { id: 'pdf-to-slides', label: 'PDF to PowerPoint', icon: 'i-deck', find: 'pptx slides convert editable' },
      { id: 'pdf-to-pics',   label: 'PDF to pictures', icon: 'i-image', find: 'jpg png webp images long convert transparent thumbnails' },
      { id: 'pdf-pictures',  label: 'Take out pictures', icon: 'i-extract', find: 'extract images photos logos' },
      { id: 'pdf-to-text',   label: 'PDF to text',     icon: 'i-type', find: 'txt markdown md extract copy words' },
      { id: 'pdf-to-web',    label: 'E-book or web page', icon: 'i-book', find: 'epub html kindle reader reflow convert' },
      { id: 'pdf-notes',     label: 'Comments to a list', icon: 'i-marker', find: 'highlights annotations notes summary export review' },
      { id: 'pdf-links',     label: 'Links to a list', icon: 'i-link', find: 'urls web addresses emails extract' },
      { id: 'pdf-archive',   label: 'For keeping (PDF/A)', icon: 'i-shield', find: 'pdfa archive court long term fonts embedded e-filing convert' }
    ]
  },
  {
    id: 'images', label: 'Images', icon: 'i-image',
    short: 'Images', say: 'Smaller, cleaner, in the right shape',
    tools: [
      { id: 'img-compress', label: 'Compress',          icon: 'i-compress', find: 'smaller kb mb size reduce shrink' },
      { id: 'img-resize',   label: 'Resize',            icon: 'i-resize', find: 'pixels dots cm inch dpi enlarge bigger dimensions' },
      { id: 'pic-crop',     label: 'Crop and straighten', icon: 'i-crop', find: 'cut trim rotate turn flip mirror tilt level perspective square circle' },
      { id: 'img-convert',  label: 'Convert',           icon: 'i-convert', find: 'jpg jpeg png webp gif bmp tiff ico heic svg format' },
      { id: 'img-bg',       label: 'Remove background', icon: 'i-erase', find: 'cut out transparent see-through white eraser' },
      { id: 'pic-light',    label: 'Light and colour',  icon: 'i-sun', find: 'brightness contrast filter enhance fix sharpen black white grey sepia sketch effects' },
      { id: 'pic-hide',     label: 'Hide a part',       icon: 'i-redact', find: 'blur black out pixelate censor face number plate aadhaar mask redact' },
      { id: 'pic-mark',     label: 'Draw and write on it', icon: 'i-marker', find: 'arrow circle text annotate markup screenshot pen numbers' },
      { id: 'pic-words',    label: 'Words on pictures', icon: 'i-type', find: 'watermark date stamp copyright logo text' },
      { id: 'pic-join',     label: 'Join pictures',     icon: 'i-merge', find: 'collage merge combine stitch long screenshot grid' },
      { id: 'img-pdf',      label: 'Image to PDF',      icon: 'i-pdf', find: 'photos jpg to pdf' },
      { id: 'img-passport', label: 'Photo and signature', icon: 'i-id', find: 'passport visa exam form' },
      { id: 'pic-id',       label: 'ID card on one page', icon: 'i-id', find: 'aadhaar pan front back photocopy' },
      { id: 'pic-print',    label: 'Print photos at real size', icon: 'i-print', find: 'passport copies sheet cm inch 4x6 wallet' },
      { id: 'pic-many',     label: 'Several jobs at once', icon: 'i-copy', find: 'change many pictures batch bulk resize convert compress steps list' },
      { id: 'pic-pad',      label: 'Fit to a shape',    icon: 'i-frame', find: 'square instagram story blur background no crop' },
      { id: 'pic-frame',    label: 'Frames and corners', icon: 'i-square', find: 'border round corners circle polaroid shadow film stamp' },
      { id: 'pic-tiles',    label: 'Cut into pieces',   icon: 'i-split', find: 'grid split tiles carousel slides long screenshot' },
      { id: 'pic-gif',      label: 'Moving picture',    icon: 'i-play', find: 'gif animation animated frames slideshow' },
      { id: 'pic-compare',  label: 'Compare two pictures', icon: 'i-compare', find: 'before after difference slider' },
      { id: 'pic-colours',  label: 'Colours of a picture', icon: 'i-brush', find: 'colour color picker palette hex code' },
      { id: 'pic-private',  label: 'Hidden details', icon: 'i-shield', find: 'remove exif location gps metadata privacy camera' },
      { id: 'pic-erase',    label: 'Rub something out', icon: 'i-erase', find: 'remove object person wire stain heal retouch clean eraser date unwanted' },
      { id: 'pic-proof',    label: 'Date and place',    icon: 'i-clock', find: 'gps camera stamp timestamp geotag site proof location map' },
      { id: 'pic-count',    label: 'Count things',      icon: 'i-hash', find: 'counter how many pieces pipes coins tablets boxes stock' },
      { id: 'pic-sheet',    label: 'Contact sheet',     icon: 'i-columns', find: 'thumbnails index album many photos page names catalogue' },
      { id: 'pic-trace',    label: 'Picture to SVG',    icon: 'i-shapes', find: 'vector trace logo signature cut plotter illustrator scale' }
    ]
  },
  {
    id: 'scanner', label: 'Scanner', icon: 'i-scan',
    short: 'Scanner', say: 'Paper into files, with your camera',
    tools: [
      { id: 'scan-doc',     label: 'Document scan', icon: 'i-scan', find: 'camera paper page letter pdf' },
      { id: 'scan-receipt', label: 'Receipt',       icon: 'i-receipt', find: 'bill camera narrow till slip' },
      { id: 'scan-id',      label: 'ID card',       icon: 'i-id', find: 'aadhaar pan licence voter both sides front back camera' },
      { id: 'scan-book',    label: 'Book',          icon: 'i-book', find: 'two pages split curved fingers camera' },
      { id: 'scan-board',   label: 'Whiteboard',    icon: 'i-board', find: 'blackboard class meeting notes camera' },
      { id: 'scan-ocr',     label: 'OCR',           icon: 'i-ocr', find: 'read words text from photo copy' },
      { id: 'scan-fix',     label: 'Clean up photos', icon: 'i-sparkle', find: 'photo of paper shadow colour coloured page white background crop edges straighten' },
      { id: 'scan-more',    label: 'Add pages to a PDF', icon: 'i-plus', find: 'scan more insert append camera' },
      { id: 'scan-flat',    label: 'Flatten curved pages', icon: 'i-align-j', find: 'book curve bent warp dewarp fold' },
      { id: 'scan-pen',     label: 'Remove pen marks', icon: 'i-erase', find: 'handwriting blue red ink pencil ruled lines erase answers' },
      { id: 'scan-long',    label: 'Long paper in parts', icon: 'i-pagesetup', find: 'long receipt bill statement stitch join panorama' },
      { id: 'scan-card',    label: 'Business card', icon: 'i-people', find: 'contact visiting card vcf phone number save' },
      { id: 'scan-bills',   label: 'Receipts to a spreadsheet', icon: 'i-budget', find: 'bills expenses total gst rows excel' },
      { id: 'scan-pass',    label: 'Passport details', icon: 'i-user', find: 'mrz visa number date of birth expiry read' },
      { id: 'scan-old',     label: 'Old photos', icon: 'i-image', find: 'album prints cut apart restore faded several' },
      { id: 'scan-table',   label: 'Photo to sheet', icon: 'i-sheet', find: 'table excel spreadsheet cells' },
      { id: 'omr-make',     label: 'Make answer sheets', icon: 'i-form', find: 'omr bubble circles test exam mcq teacher roll number' },
      { id: 'scan-omr',     label: 'Check answer sheets', icon: 'i-check', find: 'omr bubble circles marks test exam mcq teacher correct grade results' },
      { id: 'pdf-divider',  label: 'Divider sheets', icon: 'i-qr', find: 'separator split pile batch scan stack' },
      { id: 'pdf-stack',    label: 'Split a pile', icon: 'i-split', find: 'separator divider batch scan stack barcode many papers' }
    ]
  },
  {
    id: 'sheets', label: 'Spreadsheets', icon: 'i-sheet',
    short: 'Sheets', say: 'Money, lists and charts',
    tools: [
      { id: 'sheet-new',     label: 'Create sheet',   icon: 'i-sheet', find: 'ready made template 109 register calculator emi gst stock attendance timetable' },
      { id: 'sheet-csv',     label: 'Open Excel or CSV', icon: 'i-csv' },
      { id: 'sheet-expense', label: 'Expense tracker', icon: 'i-receipt' },
      { id: 'sheet-budget',  label: 'Budget',         icon: 'i-budget' },
      { id: 'sheet-charts',  label: 'Charts',         icon: 'i-chart' },
      { id: 'sheet-khata',   label: 'Customer ledger', icon: 'i-book', find: 'khata udhaar credit hisab give take' },
      { id: 'sheet-bank',    label: 'Where money went', icon: 'i-summarise', find: 'bank statement spending categories analyse' },
      { id: 'sheet-loan',    label: 'Loan plan',      icon: 'i-clock', find: 'emi instalment interest home car prepayment amortisation' },
      { id: 'sheet-bills',   label: 'Split bills',    icon: 'i-people', find: 'friends trip share expenses who owes settle' },
      { id: 'sheet-marks',   label: 'Marks and grades', icon: 'i-form', find: 'school class result report rank' },
      { id: 'sheet-attend',  label: 'Attendance',     icon: 'i-check', find: 'staff school present absent register' },
      { id: 'sheet-form',    label: 'Fill as a form', icon: 'i-write', find: 'data entry row by row' },
      { id: 'sheet-summary', label: 'Summary table',  icon: 'i-sum', find: 'pivot total group count average' },
      { id: 'sheet-tidy',    label: 'Clean up a list', icon: 'i-erase', find: 'duplicates repeats spaces empty rows dates trim' },
      { id: 'sheet-match',   label: 'Match two lists', icon: 'i-columns', find: 'vlookup compare missing common reconcile' },
      { id: 'sheet-split',   label: 'Split spreadsheet', icon: 'i-split', find: 'separate tabs files by class month' },
      { id: 'sheet-join',    label: 'Join spreadsheets', icon: 'i-merge', find: 'merge combine excel' },
      { id: 'sheet-pay',     label: 'Payslips',       icon: 'i-people', find: 'salary slip staff payroll wages pf esi employees month' },
      { id: 'sheet-gst',     label: 'GST summary',    icon: 'i-receipt', find: 'gstr-1 hsn b2b b2c igst cgst sgst sales tax return rate' },
      { id: 'sheet-columns', label: 'Split or join columns', icon: 'i-columns', find: 'text to columns first last name concatenate extract phone email pin' },
      { id: 'sheet-report',  label: 'One-page report', icon: 'i-chart', find: 'sales summary chart total average top month owner' },
      { id: 'sheet-saveas',  label: 'Change file kind', icon: 'i-convert', find: 'convert excel xlsx csv pdf html json' }
    ]
  },
  {
    id: 'files', label: 'Codes and ZIP files', icon: 'i-qr',
    short: 'Codes and ZIP', say: 'QR codes, barcodes, and files packed together',
    tools: [
      { id: 'qr-make',      label: 'QR code',       icon: 'i-qr', find: 'upi payment wifi contact link website event place logo colour svg create generate' },
      { id: 'zip-make',     label: 'Make a ZIP file', icon: 'i-compress', find: 'archive pack many password compress folder' },
      { id: 'zip-open',     label: 'Open a ZIP file', icon: 'i-extract', find: 'unzip extract archive 7z tar gz bz2 xz unpack look inside' },
      { id: 'code-scan',    label: 'Scan a code',   icon: 'i-camera', find: 'qr barcode reader camera scanner upi wifi isbn' },
      { id: 'code-read',    label: 'Read codes in a file', icon: 'i-search', find: 'qr barcode photo screenshot gallery pdf decode' },
      { id: 'bar-make',     label: 'Barcode',       icon: 'i-hash', find: 'ean 13 upc isbn code 128 39 itf codabar gs1 product carton create generate' },
      { id: 'code-list',    label: 'Codes from a list', icon: 'i-rows', find: 'bulk many qr barcode excel csv batch upi fees' },
      { id: 'code-labels',  label: 'Price labels',  icon: 'i-tag', find: 'barcode sticker mrp shop product a4 sheet 65 40 24 print' },
      { id: 'code-poster',  label: 'Code poster',   icon: 'i-board', find: 'upi standee counter table tent wifi menu review shop sign qr' },
      { id: 'code-stamp',   label: 'Code on a PDF', icon: 'i-pdf', find: 'qr barcode stamp invoice bill running number document' },
      { id: 'code-stock',   label: 'Count stock',   icon: 'i-sum', find: 'inventory barcode scan shop audit items spreadsheet' },
      { id: 'code-tickets', label: 'Tickets with codes', icon: 'i-tag', find: 'event entry pass ticket raffle coupon numbered qr stub print function' },
      { id: 'code-gate',    label: 'Check tickets', icon: 'i-check', find: 'gate door entry scan pass guest list attendance used twice event' },
      { id: 'zip-change',   label: 'Change a ZIP file', icon: 'i-write', find: 'zip add remove delete rename files edit archive' },
      { id: 'zip-lock',     label: 'Lock a ZIP file', icon: 'i-lock', find: 'password protect encrypt aes 256 zip' },
      { id: 'zip-unlock',   label: 'Unlock a ZIP file', icon: 'i-shield', find: 'zip unlock remove password decrypt' },
      { id: 'zip-split',    label: 'Split a ZIP',   icon: 'i-split', find: 'parts email 25 mb pieces 001 cut large file' },
      { id: 'zip-unsplit',  label: 'Join the pieces', icon: 'i-merge', find: '001 002 z01 parts combine split file' },
      { id: 'zip-fix',      label: 'Check and mend a ZIP', icon: 'i-autofix', find: 'repair damaged corrupt test crc broken zip' },
      { id: 'zip-merge',    label: 'Join ZIP files', icon: 'i-organise', find: 'merge combine several zip archives' },
      { id: 'zip-convert',  label: 'Change to ZIP', icon: 'i-convert', find: '7z tar gz bz2 xz convert tar.gz archive' }
    ]
  }
];

/* =========================================================
   Template library
   Every entry opens a real editor with real starting content — there are no
   "coming soon" tiles here. `kind` decides which editor, so a spreadsheet
   template is CSV and a document template is HTML.
   ========================================================= */
const TEMPLATE_LIBRARY = [
  ...DOC_TYPES,             // js/doctypes.js
  ...Starts.ALL,            // js/starts.js: letters, reports and templates, made when looked at

  /* ---- spreadsheets ----
     Totals are real formulas, so a filled column adds up without anyone
     writing =SUM by hand. Ranges run past the seeded rows on purpose: a person
     adding rows should not have to fix the total afterwards. */
  {
    id: 'expense', kind: 'sheet', group: 'Spreadsheets', icon: 'i-receipt',
    label: 'Expense tracker', detail: 'Dated spending with a running total',
    name: 'Expense tracker',
    content: 'Date,Description,Category,Amount\r\n,,,\r\n,,,\r\n,,,\r\nTotal,,,=SUM(D2:D50)'
  },
  {
    id: 'budget', kind: 'sheet', group: 'Spreadsheets', icon: 'i-budget',
    label: 'Budget', detail: 'Planned against actual, by category',
    name: 'Budget',
    content: 'Category,Planned,Actual,Difference\r\nRent,,,=B2-C2\r\nFood,,,=B3-C3\r\nTransport,,,=B4-C4\r\nTotal,=SUM(B2:B20),=SUM(C2:C20),=B5-C5'
  },
  {
    id: 'invoice-log', kind: 'sheet', group: 'Spreadsheets', icon: 'i-invoice',
    label: 'Invoice log', detail: 'What you billed and what is unpaid',
    name: 'Invoice log',
    content: 'Invoice,Client,Issued,Due,Amount,Paid\r\n001,,,,,\r\n002,,,,,\r\nTotal,,,,=SUM(E2:E50),=SUM(F2:F50)'
  },
  {
    id: 'timesheet', kind: 'sheet', group: 'Spreadsheets', icon: 'i-clock',
    label: 'Timesheet', detail: 'Hours per day with a weekly total',
    name: 'Timesheet',
    content: 'Date,Project,Task,Hours\r\n,,,\r\n,,,\r\n,,,\r\n,,,\r\n,,,\r\nTotal,,,=SUM(D2:D50)'
  },
  {
    id: 'inventory', kind: 'sheet', group: 'Spreadsheets', icon: 'i-organise',
    label: 'Inventory', detail: 'Stock count and value per item',
    name: 'Inventory',
    content: 'Item,Location,Quantity,Unit price,Value\r\n,,,,=C2*D2\r\n,,,,=C3*D3\r\n,,,,=C4*D4\r\nTotal,,=SUM(C2:C50),,=SUM(E2:E50)'
  },
  {
    id: 'attendance', kind: 'sheet', group: 'Spreadsheets', icon: 'i-check',
    label: 'Attendance', detail: 'Who was present, day by day',
    name: 'Attendance',
    /* 1 and 0 rather than P and A: they add up, and half a day is 0.5. */
    content: 'Name,Mon,Tue,Wed,Thu,Fri,Days present\r\n,,,,,,=SUM(B2:F2)\r\n,,,,,,=SUM(B3:F3)\r\n,,,,,,=SUM(B4:F4)\r\nEnter 1 for present and 0 for absent,,,,,,'
  },
  {
    id: 'petty-cash', kind: 'sheet', group: 'Spreadsheets', icon: 'i-budget',
    label: 'Petty cash', detail: 'Small spending, with a running balance',
    name: 'Petty cash',
    content: 'Date,Details,In,Out,Balance\r\n,Opening balance,,,\r\n,,,,=E2+C3-D3\r\n,,,,=E3+C4-D4\r\n,,,,=E4+C5-D5\r\nTotals,,=SUM(C2:C50),=SUM(D2:D50),'
  },
  {
    id: 'ledger', kind: 'sheet', group: 'Spreadsheets', icon: 'i-book',
    label: 'Ledger', detail: 'Money in and out, with the balance carried',
    name: 'Ledger',
    content: 'Date,Particulars,Reference,Debit,Credit,Balance\r\n,,,,,\r\n,,,,,=F2+D3-E3\r\n,,,,,=F3+D4-E4\r\nTotals,,,=SUM(D2:D200),=SUM(E2:E200),'
  },
  {
    id: 'tax-summary', kind: 'sheet', group: 'Spreadsheets', icon: 'i-receipt',
    label: 'Tax summary', detail: 'Taxable amounts collected per invoice',
    name: 'Tax summary',
    content: 'Invoice,Date,Party,Taxable value,Rate %,Tax,Total\r\n,,,,,=D2*E2/100,=D2+F2\r\n,,,,,=D3*E3/100,=D3+F3\r\n,,,,,=D4*E4/100,=D4+F4\r\nTotals,,,=SUM(D2:D200),,=SUM(F2:F200),=SUM(G2:G200)\r\nA working summary for your own records only,,,,,,'
  },
  {
    id: 'price-list', kind: 'sheet', group: 'Spreadsheets', icon: 'i-invoice',
    label: 'Price list', detail: 'What you charge, with tax worked out',
    name: 'Price list',
    content: 'Code,Item,Unit,Price,Tax %,Price with tax\r\n,,,,,=D2*(1+E2/100)\r\n,,,,,=D3*(1+E3/100)\r\n,,,,,=D4*(1+E4/100)'
  },
  {
    id: 'order-tracker', kind: 'sheet', group: 'Spreadsheets', icon: 'i-organise',
    label: 'Order tracker', detail: 'Orders, stage and what is outstanding',
    name: 'Order tracker',
    content: 'Order,Date,Customer,Items,Amount,Paid,Outstanding,Status\r\n,,,,,,=E2-F2,\r\n,,,,,,=E3-F3,\r\n,,,,,,=E4-F4,\r\nTotals,,,,=SUM(E2:E200),=SUM(F2:F200),=SUM(G2:G200),'
  },
  {
    id: 'salary-register', kind: 'sheet', group: 'Spreadsheets', icon: 'i-user',
    label: 'Salary register', detail: 'Pay, deductions and what was paid out',
    name: 'Salary register',
    content: 'Name,Days worked,Basic,Allowances,Deductions,Net pay\r\n,,,,,=C2+D2-E2\r\n,,,,,=C3+D3-E3\r\n,,,,,=C4+D4-E4\r\nTotals,,=SUM(C2:C100),=SUM(D2:D100),=SUM(E2:E100),=SUM(F2:F100)'
  },
  {
    id: 'loan-schedule', kind: 'sheet', group: 'Spreadsheets', icon: 'i-budget',
    label: 'Loan schedule', detail: 'Instalments and the balance left',
    name: 'Loan schedule',
    content: 'No.,Due date,Instalment,Interest,Principal,Balance\r\n,,,,,\r\n,,,,,=F2-E3\r\n,,,,,=F3-E4\r\nTotals,,=SUM(C2:C200),=SUM(D2:D200),=SUM(E2:E200),'
  },
  {
    id: 'savings-tracker', kind: 'sheet', group: 'Spreadsheets', icon: 'i-star',
    label: 'Savings tracker', detail: 'A goal, and how close you are',
    name: 'Savings tracker',
    content: 'Goal,Target,Saved so far,Still needed,By when\r\n,,,=B2-C2,\r\n,,,=B3-C3,\r\n,,,=B4-C4,\r\nTotal,=SUM(B2:B50),=SUM(C2:C50),=SUM(D2:D50),'
  },
  {
    id: 'mileage', kind: 'sheet', group: 'Spreadsheets', icon: 'i-convert',
    label: 'Mileage log', detail: 'Journeys, distance and what it cost',
    name: 'Mileage log',
    content: 'Date,From,To,Purpose,Distance,Rate,Amount\r\n,,,,,,=E2*F2\r\n,,,,,,=E3*F3\r\n,,,,,,=E4*F4\r\nTotals,,,,=SUM(E2:E200),,=SUM(G2:G200)'
  },
  {
    id: 'maintenance', kind: 'sheet', group: 'Spreadsheets', icon: 'i-tools',
    label: 'Maintenance log', detail: 'Servicing done and what is next',
    name: 'Maintenance log',
    content: 'Item,Last service,Work done,Cost,Next due,Done by\r\n,,,,,\r\n,,,,,\r\n,,,,,\r\nTotal,,,=SUM(D2:D100),,'
  },
  {
    id: 'contact-list', kind: 'sheet', group: 'Spreadsheets', icon: 'i-user',
    label: 'Contact list', detail: 'People, how to reach them and why',
    name: 'Contact list',
    content: 'Name,Organisation,Role,Phone,Email,Notes\r\n,,,,,\r\n,,,,,\r\n,,,,,'
  },
  {
    id: 'task-plan', kind: 'sheet', group: 'Spreadsheets', icon: 'i-board',
    label: 'Task plan', detail: 'Tasks, owners, dates and progress',
    name: 'Task plan',
    content: 'Task,Owner,Start,Due,Status,% done\r\n,,,,,\r\n,,,,,\r\n,,,,,\r\nAverage progress,,,,,"=IFERROR(AVERAGE(F2:F100),0)"'
  },
  {
    id: 'stock-movement', kind: 'sheet', group: 'Spreadsheets', icon: 'i-import',
    label: 'Stock movement', detail: 'What came in, what went out, what is left',
    name: 'Stock movement',
    content: 'Date,Item,In,Out,Closing\r\n,,,,=C2-D2\r\n,,,,=E2+C3-D3\r\n,,,,=E3+C4-D4\r\nTotals,,=SUM(C2:C200),=SUM(D2:D200),'
  },
  {
    id: 'reading-log', kind: 'sheet', group: 'Spreadsheets', icon: 'i-book',
    label: 'Reading log', detail: 'What you read and what you thought',
    name: 'Reading log',
    /* Counts the RATING column, not the finished date: COUNT only sees numbers,
       and a date typed as text would have counted as nothing. */
    content: 'Title,Author,Started,Finished,Rating,Notes\r\n,,,,,\r\n,,,,,\r\n,,,,,\r\nBooks rated,,,,=COUNT(E2:E200),'
  }
];

TEMPLATE_LIBRARY.push(...sheetsInLanguages(TEMPLATE_LIBRARY));     // js/sheetlang.js

/* Flat lookup kept for the create sheet and the tool routes, which address
   templates by id and only need the seed. */
const TEMPLATES = Object.fromEntries(
  TEMPLATE_LIBRARY.map(t => [t.id, { name: t.name, get content() { return t.content; }, page: t.page }])
);

/* =========================================================
   Free / Pro
   One list, one gate. Every entry is a capability that EXISTS in Free form —
   Pro lifts a limit rather than unlocking a feature that would otherwise be a
   dead button. Anything not built yet is deliberately absent from this list.
   ========================================================= */
const FREE_LIMITS = {
  versions: 3,        // revisions kept per file
  ocrPages: 3,        // pages read per run
  batchFiles: 3,      // files a single bulk action may touch
  workflows: 1,       // saved workflows kept
  projects: 1,        // project workspaces kept
  rules: 1,           // auto-filing rules kept
  mergeRows: 3        // documents one bulk generation may produce
};

/* =========================================================
   Get started
   =========================================================
   Two halves, and they do different jobs.

   GUIDE_STEPS is a checklist, and every item reports on REAL state rather than
   on having been tapped. Someone who already made a file before opening this
   finds that step done, because it is. `done` is a function so it is answered
   when the screen renders, never cached.

   GUIDE_TOPICS is the how-to. Every path in it was walked in the app before it
   was written: the menus named here exist, the tools named here open, and the
   limits come from FREE_LIMITS rather than being typed in twice. Nothing here
   describes anything Fylunor cannot do.
   ========================================================= */
const GUIDE_STEPS = [
  {
    id: 'first-file', art: 'home/create', icon: 'i-doc', title: 'Add your first file',
    body: 'Write something, scan a page, or bring in a file you already have.',
    cta: 'Create', act: 'primary', arg: 'create',
    done: () => State.files.length > 0
  },
  {
    id: 'organise', art: 'home/storage', icon: 'i-sheet', title: 'Give it a folder or a tag',
    body: 'Both are optional. Search reads what is inside your files either way — this is for when you want to browse rather than search.',
    cta: 'Open Files', act: 'guide-tab', arg: 'files',
    done: () => State.data.folders.length > 0 || State.files.some(f => (f.tags || []).length > 0)
  },
  {
    id: 'tool', art: 'tools/merge', icon: 'i-scan', title: 'Run one tool',
    body: 'Merge a PDF, shrink an image, read the text off a photo. Every tool runs on this device.',
    cta: 'Browse tools', act: 'guide-tab', arg: 'tools',
    done: () => (State.data.usedTools || []).length > 0
  },
  {
    id: 'backup', art: 'home/backup', icon: 'i-cloud', title: 'Decide about backup',
    body: 'Copies go to your own Google Drive. Leaving it off is a choice too — your files simply stay on this device only.',
    cta: 'Set up', act: 'bk-settings', arg: null,
    done: () => State.data.backup !== 'disabled'
  },
  {
    id: 'vault', art: 'tools/protect', icon: 'i-lock', title: 'Lock anything private',
    body: 'The Vault opens with a passphrase you choose. Nothing goes in it until you put it there.',
    cta: 'Open the Vault', act: 'vault', arg: null,
    done: () => typeof Vault !== 'undefined' && !!Vault.config
  }
];

const GUIDE_TOPICS = [
  {
    id: 'write', icon: 'i-doc', title: 'Write a document',
    lede: 'A document, a letter, an invoice or a resume — they all open the same editor.',
    steps: [
      'Home → Create → Document. Or Tools → Documents for a letter, report, form, invoice or resume.',
      'Start typing. There is no save button: the file is written as you go.',
      'To send it on, open the file menu and choose Save as Word, or export it as a PDF.'
    ],
    act: 'primary', arg: 'create', cta: 'Create a document'
  },
  {
    id: 'scan', icon: 'i-scan', title: 'Scan paper',
    lede: 'Point the camera at a page. Fylunor finds its corners, takes the picture by itself, and makes it straight and clean.',
    steps: [
      'Home → Scan, or Tools → Scanner.',
      'Lay the page on a surface that is not the same colour as the paper. That edge is what gets found.',
      'Pick what it is: Document, Receipt, ID card, Book, Whiteboard or Photo. An ID card is asked for on both sides, and a book is cut into its two pages.',
      'Hold still and the picture takes itself. Fylunor feels when the phone is calm, takes a few pictures and keeps the sharpest. Turn the page and the next one does too. Tap Auto to press the button yourself.',
      'Zoom with + and −, or with two fingers. Tap a place on the picture to make it sharp there.',
      'Words come out dark on white paper, also faint or pencilled ones. For the photo as it was, tap Pages, then Look, then As it is.',
      'Tap Pages to change corners, the look, or the order. Tidy straightens curved lines and takes off fingers and pen marks.',
      'If the page cannot be found confidently, Fylunor keeps your photo as it is rather than guessing a crop.'
    ],
    act: 'tool', arg: 'scan-doc', cta: 'Scan a document'
  },
  {
    id: 'ocr', icon: 'i-ocr', title: 'Read the text off a page',
    lede: 'OCR turns a picture of words into words you can search and copy.',
    steps: [
      'Tools → Scanner → OCR, then take a photo, or pick a scan, a photo or a PDF.',
      'The text it reads is stored with the file, so search finds it later and says it matched "scanned text".',
      `On the free plan it reads the first ${FREE_LIMITS.ocrPages} pages of a document. Pro reads every page.`,
      'Check names, numbers and dates yourself. OCR gets things wrong, and it is confident when it does.'
    ],
    act: 'tool', arg: 'scan-ocr', cta: 'Open OCR'
  },
  {
    id: 'office', icon: 'i-lock', title: 'Lock, tidy and rename your files',
    lede: 'For Word, Excel and PowerPoint files, and for many files at once.',
    steps: [
      'Tools → Work on documents.',
      'Lock Word and Excel files puts a password on them that Word, Excel and PowerPoint ask for. Nobody can get it back, so keep it safe. Take a password off needs the password.',
      'Remove hidden details shows who wrote a file, the comments and the changes kept inside, and takes out what you choose.',
      'Rename many files shows every new name before anything changes.',
      'Old Hindi font to normal changes Kruti Dev text into Hindi that works everywhere. Read it once afterwards.'
    ],
    act: 'cat-jump', arg: 'docwork', cta: 'Open document tools'
  },
  {
    id: 'exam', icon: 'i-check', title: 'Make a test and check it with the camera',
    lede: 'Question papers, answer sheets and marks, without a special machine.',
    steps: [
      'Tools → Documents → Question paper sets mixes your questions into sets A, B, C and D, with the answers to each. Practice sheets makes sums, word games and handwriting lines.',
      'Tools → Scanner → Make answer sheets. Print them on plain paper at full size.',
      'Tools → Scanner → Check answer sheets. Hold a filled sheet flat in view and it is read by itself, or choose photos or a PDF.',
      'Anything doubtful, such as two circles or a faint one, is shown for you to decide. Save the marks makes a spreadsheet.'
    ],
    act: 'tool', arg: 'omr-make', cta: 'Make answer sheets'
  },
  {
    id: 'table', icon: 'i-sheet', title: 'Turn a printed table into a spreadsheet',
    lede: 'For a statement, a price list, a bill — anything laid out in columns.',
    steps: [
      'Tools → Scanner → Photo to sheet.',
      'Tables are found by how the words line up down the page, not by guessing where lines should be.',
      'A page holding more than one table gives you more than one table — a summary block above a detail block comes through as both.',
      'It opens as a normal spreadsheet. Check the figures before you work from them.'
    ],
    act: 'tool', arg: 'scan-table', cta: 'Open Photo to sheet'
  },
  {
    id: 'pdf', icon: 'i-pdf', title: 'Work with PDFs',
    lede: 'Mark, sign, protect, turn into something else. No file is uploaded.',
    steps: [
      'Tools → PDF.',
      'Merge joins files; Split pulls pages out; Organise reorders, rotates and deletes pages.',
      'Compress makes a file smaller to send. Convert moves it to another format.',
      'Sign places your signature. Protect sets a password that is needed to open the file.',
      'Sign with a certificate uses a certificate file you already have (.pfx or .p12) and its password. Both are used on this device and not kept.',
      'Measure on a plan gives lengths and areas once you say how long one line really is. Page names shows i, ii, iii or A-1 in other PDF apps. For keeping makes a PDF/A, the kind some offices ask for.'
    ],
    act: 'cat-jump', arg: 'pdf', cta: 'Open PDF tools'
  },
  {
    id: 'images', icon: 'i-image', title: 'Fix up images',
    lede: 'Smaller, straighter, clearer or joined up. One picture or many at once.',
    steps: [
      'Tools → Images. Nearly every tool there can do many pictures at once: tap “Do many files at once” when you choose them.',
      'Compress gets a picture under the KB you need. Resize sets it in dots, per cent or centimetres. Crop and straighten also squares up a photo of paper.',
      'Remove background takes away a plain background, such as a wall. Your finger rubs away or brings back the rest.',
      'Hide a part blacks out a number, a face or a name for good. Hidden details shows what a photo says about where and when it was taken, and takes it out.',
      'Several jobs at once does a whole list, such as straighten, lighten and make smaller, to every picture you choose.',
      'Photo and signature makes both at the exact size and KB a form asks for.',
      'Rub something out fills a small thing with what is around it. It works best on walls, sky, grass and paper. Count things puts a number on each item, and you correct it with a tap.',
      'Date and place prints when and where on site photos. Contact sheet puts many small pictures on a page. Picture to SVG turns a logo into lines that stay sharp at any size.'
    ],
    act: 'cat-jump', arg: 'images', cta: 'Open image tools'
  },
  {
    id: 'sheets', icon: 'i-sheet', title: 'Keep numbers in a spreadsheet',
    lede: 'An empty sheet, or one of 109 that already know what they are for.',
    steps: [
      'Tools → Spreadsheets.',
      'Create sheet shows 109 ready-made sheets with their totals set, from expenses and stock to marks and loans, or starts empty. Open Excel or CSV brings in a file you already have, and keeps the original beside it.',
      'In a sheet, the bar at the bottom has colours, borders, lists to choose from, rules that colour cells, sorting, filters, charts and about 250 functions with an example for each.',
      'Summary table adds up a list for each name or month. Clean up a list, Match two lists and Split spreadsheet work on any Excel or CSV file.',
      'Where money went reads a bank statement, Loan plan lists every instalment, and Split bills says who pays whom.',
      'Charts draws bars, a line or a pie from a sheet you have. Save a copy gives you Excel, PDF or CSV.',
      'Payslips makes one for each row of a salary list, each with its own password if you like. GST summary adds up your sales bills by kind, rate and HSN, and lists what needs a second look. Check it before you file anything.',
      'Split or join columns takes one column apart, or puts several together. One-page report makes a PDF with the totals and a chart.'
    ],
    act: 'cat-jump', arg: 'sheets', cta: 'Open spreadsheet tools'
  },
  {
    id: 'codes', icon: 'i-qr', title: 'QR codes, barcodes and ZIP files',
    lede: 'Scan them, make them, print them. And files packed together, with or without a password.',
    steps: [
      'Tools → Codes and ZIP files.',
      'Scan a code shows what a QR code or barcode says before anything opens, with a warning when money leaves your account or an address hides where it leads. It works with no internet. Read codes in a file does the same for photos, screenshots and PDFs.',
      'QR code makes one for a UPI payment, a website, Wi-Fi, a contact, an event and more, with your colours and logo. Each code is read back before you save it. It has no end date.',
      'Codes from a list and Price labels make one for each row of a spreadsheet, on sticker sheets if you like. Code poster makes a sign for the counter. Count stock scans items one after another into a spreadsheet.',
      'Open a ZIP file looks inside first, so you take out only what you need. It opens 7z, TAR, GZ, BZ2 and XZ too. RAR files cannot be opened.',
      'Lock a ZIP file puts a strong password on it. Nobody can get that password back, so keep it safe. Split a ZIP makes parts small enough for email, and Check and mend a ZIP saves what is good in a damaged one.',
      'Tickets with codes makes tickets that are all different. At the door, Check tickets reads each one with the camera and says if it was used already. It knows only what this phone has checked, so use one phone for each door.'
    ],
    act: 'cat-jump', arg: 'files', cta: 'Open code and ZIP tools'
  },
  {
    id: 'find', icon: 'i-search', title: 'Find anything again',
    lede: 'The search box at the top of Home does not only read file names.',
    steps: [
      'It reads the name, the tags, the text inside a document, the cells of a spreadsheet, the words on a slide, and the text OCR has read off a scan.',
      'Every result says where it matched, so you know why it is in the list.',
      'Folders, tags and Favourites are for browsing; search is for when you only remember a word that was in it.'
    ],
    act: 'guide-tab', arg: 'files', cta: 'Open Files'
  },
  {
    id: 'vault', icon: 'i-lock', title: 'Keep private things private',
    lede: 'The Vault is for the documents you would not want someone holding your unlocked phone to open.',
    steps: [
      'Open any file menu and choose Move to Vault.',
      'The Vault opens with a passphrase you choose. It is never stored — only a value that can check it is.',
      'While the Vault is locked, those files are not in your workspace at all, so search cannot reach them.',
      'Vault files are left out of Drive backup and out of exported archives. That is deliberate: it also means they are the only copy, so keep that in mind.'
    ],
    act: 'vault', arg: null, cta: 'Open the Vault'
  },
  {
    id: 'backup', icon: 'i-cloud', title: 'Back up to your own Drive',
    lede: 'Your Google Drive, not a Fylunor server. Your documents are never sent to us.',
    steps: [
      'Profile → Backup → Backup settings.',
      'Choose whether it runs automatically, and on Wi-Fi only if you would rather.',
      'Restore compares both copies first and tells you what differs. Nothing is overwritten silently.',
      'Folders you exclude stay excluded, and Vault files are never included.'
    ],
    act: 'bk-settings', arg: null, cta: 'Open backup settings'
  }
];

/* Every Pro capability, in one place.
 *
 * `free` and `pro` are what each plan actually does — the comparison screen
 * reads them rather than repeating the numbers, so a limit can only be changed
 * in FREE_LIMITS. `where` is how someone finds the thing once they have it,
 * because a feature nobody can locate may as well not be built. */
/* What Pro costs, in one place (§26).
 *
 * Safe to display, for a reason specific to how these were set up: a Razorpay
 * plan's amount CANNOT be edited after the plan is created — changing a price
 * means creating a new plan and migrating. So these numbers cannot drift away
 * from what is actually charged; they can only be wrong if someone types them
 * wrongly here, which is why they live in one constant rather than in the
 * markup of a pricing card.
 *
 * If a plan is ever replaced, update these AND the plan ids on the server in
 * the same change.
 */
const PRICING = {
  monthly: { amount: 149, label: '₹149', period: 'month' },
  yearly:  { amount: 999, label: '₹999', period: 'year' }
};

/* Derived rather than written down: a hand-typed "Save 44%" becomes a lie the
   moment either price moves. */
const PRICING_SAVING = Math.round(
  (1 - PRICING.yearly.amount / (PRICING.monthly.amount * 12)) * 100
);
const PRICING_YEARLY_PER_MONTH = Math.round(PRICING.yearly.amount / 12);

/* Built from the number, not by editing the monthly label. The pricing card
   used to do `PRICING.monthly.label.replace('149', ...)`, which quietly stopped
   working the moment the monthly price was anything but 149 — and failed by
   printing the wrong price rather than by breaking. */
const rupees = n => `₹${Number(n).toLocaleString('en-IN')}`;
const PRICING_YEARLY_PER_MONTH_LABEL = rupees(PRICING_YEARLY_PER_MONTH);

/* What a launch offer would save against the standard yearly price. Derived at
   render time from the amount the server reports, so it can never disagree with
   what is actually charged. */
function promoSaving(amount) {
  return Math.round((1 - Number(amount) / PRICING.yearly.amount) * 100);
}

const PRO_FEATURES = {
  'batch': {
    label: 'Bulk actions on more than ' + FREE_LIMITS.batchFiles + ' files',
    detail: `Free handles up to ${FREE_LIMITS.batchFiles} files at a time, and deletes as many as you choose. Pro has no limit.`,
    where: 'Files → Select → Process',
    free: `${FREE_LIMITS.batchFiles} files at a time`, pro: 'No limit'
  },
  'ocr-long': {
    label: 'Reading more than ' + FREE_LIMITS.ocrPages + ' pages at once',
    detail: `Free reads the first ${FREE_LIMITS.ocrPages} pages of a document. Pro reads all of them.`,
    where: 'A scan or image → Extract',
    free: `First ${FREE_LIMITS.ocrPages} pages`, pro: 'Every page'
  },
  'templates-own': {
    label: 'Saving your own templates',
    detail: 'The built-in templates are free for everyone. Saving your own is Pro.',
    where: 'A document → Save as template',
    free: 'Built-in templates', pro: 'Save your own too'
  },
  'workflows': {
    label: 'More than ' + FREE_LIMITS.workflows + ' saved workflow',
    detail: `Free keeps ${FREE_LIMITS.workflows}. Pro saves as many as you like — running them is free either way.`,
    where: 'Settings → Workflows',
    free: `${FREE_LIMITS.workflows} saved`, pro: 'As many as you like'
  },
  'export-centre': {
    label: 'The Export Centre',
    detail: 'Presets for upload portals, print, grayscale scans and page images, plus page ranges, watermarks and metadata removal in one pass.',
    where: 'Tools → PDF → Export',
    free: 'Download and share', pro: 'Presets and full settings'
  },
  'signatures-pro': {
    label: 'Several signatures, and signing in bulk',
    detail: 'Free keeps one signature and places it by hand. Pro saves as many as you like under names, remembers where they go, and signs a whole selection at once.',
    where: 'A PDF → Sign',
    free: 'One signature, one file', pro: 'Several saved, and signing in bulk'
  },
  'ocr-review': {
    label: 'Reviewing and correcting recognised text',
    detail: 'Shows the page with the words Tesseract was unsure of marked, so they can be read against the original and fixed before the text is trusted.',
    where: 'A scan → Extract → Review',
    free: '—', pro: 'Check and correct what was read'
  },
  'cleanup': {
    label: 'Scanner cleanup',
    detail: 'Straightens a photographed page, trims the desk around it and evens out the lighting so the paper comes out white.',
    where: 'A scan or image → Clean up',
    free: '—', pro: 'Straighten, trim and even the lighting'
  },
  'redact': {
    label: 'Permanent redaction',
    detail: 'Removes words from a PDF outright rather than covering them, and checks the result before handing it back.',
    where: 'Tools → Black out words',
    free: '—', pro: 'Remove and verify'
  },
  'checklists': {
    label: 'Document checklists',
    detail: 'A list of what a submission needs, with each document either attached or still missing — and progress that counts only what is actually required.',
    where: 'Settings → Checklists',
    free: '—', pro: 'Track what a submission still needs'
  },
  'projects': {
    label: 'More than ' + FREE_LIMITS.projects + ' project workspace',
    detail: `Free keeps ${FREE_LIMITS.projects}. Pro keeps as many as you like — a project groups files, checklists, tasks and a deadline without moving or changing anything.`,
    where: 'Settings → Projects',
    free: `${FREE_LIMITS.projects} project`, pro: 'As many as you like'
  },
  'auto-filing': {
    label: 'More than ' + FREE_LIMITS.rules + ' filing rule',
    detail: `Free keeps ${FREE_LIMITS.rules}. Pro keeps as many as you like — a rule files documents as they arrive, and every change it makes is undoable from Activity.`,
    where: 'Settings → Auto filing',
    free: `${FREE_LIMITS.rules} rule`, pro: 'As many as you like'
  },
  'merge': {
    label: 'More than ' + FREE_LIMITS.mergeRows + ' documents at once',
    detail: `Turn one letter and a spreadsheet into a document per row — offer letters, certificates, invoices. Free generates ${FREE_LIMITS.mergeRows} at a time so you can see it work; Pro generates as many rows as your spreadsheet has.`,
    where: 'A document → Make one per row',
    free: `${FREE_LIMITS.mergeRows} at a time`, pro: 'As many as your spreadsheet has'
  },
  'bundle': {
    label: 'Document Bundle',
    detail: 'Combine several documents into one submission — cover page, section dividers, a contents page that says which page each document starts on, and page numbers. Or a zip of numbered files.',
    where: 'Files → Select → Bundle',
    free: '—', pro: 'Cover, sections and a contents page'
  },
  'privacy-share': {
    label: 'Privacy Share',
    detail: 'Prepare a copy that is safe to send to one person — information permanently removed, metadata stripped, watermarked for the recipient, flattened and password protected. The original is never changed.',
    where: 'A file → Privacy Share',
    free: '—', pro: 'A copy that is safe to send'
  },
  'portal': {
    label: 'Portal Submission',
    detail: 'Check a file against what an upload form requires — size, format, dimensions, pages, password — and fix what can be fixed, then check the result again.',
    where: 'A file → Portal Submission',
    free: '—', pro: 'Check against the rules, then fix'
  },
  'brand-kit': {
    label: 'The Brand Kit',
    detail: 'Your business details, payment terms, logo and colour, saved once and stamped onto invoices and resumes instead of retyped.',
    where: 'Settings → Brand Kit',
    free: 'Type them each time', pro: 'Saved and stamped on'
  },
  'print-layout': {
    label: 'Print layout options',
    detail: 'Printing a file as it stands is free, and so is seeing the sheets first. Pro adds which pages, up to 16 on a sheet, booklets, paper, edges and printing on both sides.',
    where: 'A file → Print',
    free: 'Print as it is', pro: 'Pages, booklets, paper'
  },
  'cleaner': {
    label: 'The storage deep clean',
    detail: 'A full accounting of where the space went — trash, version history and data stranded by files that no longer exist — with one-tap reclaim. Finding duplicates is free for everyone.',
    where: 'Settings → Storage → Deep clean',
    free: 'Duplicate scan', pro: 'Full survey and reclaim'
  },
  'versions': {
    label: 'Keeping more than ' + FREE_LIMITS.versions + ' versions of a file',
    detail: `Free keeps the last ${FREE_LIMITS.versions} revisions of every file. Pro keeps up to ${VERSION_CAP_PRO}, and pinned versions are kept regardless on either plan.`,
    where: 'A file → History',
    free: `${FREE_LIMITS.versions} kept`, pro: `${VERSION_CAP_PRO} kept`
  },
  'target-size': {
    label: 'Compressing to fit a size limit',
    detail: 'Free has three quality presets. Pro takes a maximum size — 1 MB, 2 MB, anything — and finds the best quality that fits under it.',
    where: 'A PDF → Compress',
    free: 'Three presets', pro: 'Name a maximum size'
  },
  'no-ads': {
    label: 'No advertisements',
    detail: 'Free shows one banner outside the editors. Pro shows none.',
    where: 'Everywhere',
    free: 'One banner', pro: 'None'
  }
};

/* What an expiring subscription does and does not touch (§12). Kept as data so
   the same list drives the warning shown BEFORE switching and the explanation
   offered afterwards — they cannot drift into disagreeing. */
const PRO_EXPIRY = {
  keeps: [
    'Every file, readable and exportable as always',
    'Vault files — the Vault is free and stays free',
    'Templates, brand profiles and workflows you made, still usable',
    'Pinned versions, however many there are',
    'Manual backup to your Drive'
  ],
  stops: [
    'Automatic backup runs on its own',
    'Keeping more than ' + FREE_LIMITS.versions + ' unpinned versions — older ones drop off as you save',
    'Bulk actions above ' + FREE_LIMITS.batchFiles + ' files at a time',
    'Saving more than ' + FREE_LIMITS.workflows + ' workflow',
    'Ad-free browsing'
  ]
};

/* The Vault is deliberately NOT in this list, and must not be added to it.
   Gating encryption behind payment would leave the people who do not pay with
   their most sensitive documents unprotected — not a trade worth making for a
   subscription. Settled decision, 2026-08-06; see §16 of docs/DESIGN.md. */

/* Tools surfaced on the dashboard by default — the full list lives in the Tools tab */
const POPULAR_TOOL_IDS = ['scan-doc', 'pdf-merge', 'scan-ocr', 'img-pdf', 'pdf-compress', 'pdf-sign', 'pdf-protect', 'sheet-expense'];

/* Filters describe what Fylunor can actually tell you about a file today.
   Workflow states the app does not yet track (pending signature, failed
   conversion) are deliberately absent rather than shown always-empty. */
/* `kind` filters are drawn as picture tiles, the rest as pills. `quiet` ones are
   offered only while they would show something. */
const FILE_FILTERS = [
  { id: 'all',       label: 'All files' },
  { id: 'recent',    label: 'Last 7 days' },
  { id: 'favourite', label: 'Favourites' },
  { id: 'doc',     label: 'Documents', kind: true, none: 'No documents yet.' },
  { id: 'sheet',   label: 'Sheets',    kind: true, none: 'No sheets yet.' },
  { id: 'pdf',     label: 'PDFs',      kind: true, none: 'No PDFs yet.' },
  { id: 'scan',    label: 'Scans',     kind: true, none: 'No scans yet.' },
  { id: 'image',   label: 'Images',    kind: true, none: 'No images yet.' },
  { id: 'deck',    label: 'Slides',    kind: true, none: 'No presentations yet.' },
  { id: 'text',    label: 'Text files', kind: true, none: 'No text files yet.' },
  { id: 'form',    label: 'Forms',     kind: true, none: 'No forms yet.' },
  { id: 'invoice', label: 'Invoices',  kind: true, none: 'No invoices yet.' },
  { id: 'resume',  label: 'Resumes',   kind: true, none: 'No resumes yet.' },
  { id: 'pending', label: 'Not backed up', quiet: true },
  { id: 'failed',  label: 'Backup failed', quiet: true },
  { id: 'trash',   label: 'Trash',         quiet: true }
];

/* The tools that have a picture. The first of a pair is what goes in, the second what
   comes out. `say` is for a tile that has a whole line to itself. Adding a
   picture is one line here or in ROW_ART, and one in sw.js. */
const TOOL_ART = {
  'doc-new': ['home/create'], 'doc-edit': ['kinds/doc'], 'file-open': ['home/import'], 'deck-new': ['kinds/deck'],
  'form-new': ['kinds/form'], letter: ['tools/letter'], report: ['tools/report'], templates: ['tools/template'],
  'doc-join': ['tools/join'], 'doc-saveas': ['home/convert'], 'file-read': ['tools/read'], 'file-print': ['tools/print'],
  'pdf-markup': ['kinds/pdf'], 'pdf-merge': ['tools/merge'], 'pdf-split': ['tools/split'],
  'pdf-compress': ['tools/compress'], 'pdf-export': ['tools/export'], 'pdf-protect': ['tools/protect'],
  portal: ['tools/portal'], privacy: ['tools/privacy'], 'pdf-sign': ['tools/sign'], 'pdf-organise': ['tools/organise'],
  'pdf-cut': ['tools/cut'], 'pdf-crop': ['tools/crop'], 'pdf-turn': ['tools/turn'], 'pdf-nup': ['tools/nup'],
  'pdf-header': ['tools/header'], 'pdf-water': ['tools/water'], 'pdf-bates': ['tools/bates'],
  'pdf-letterhead': ['tools/letterhead'], 'pdf-redact': ['tools/redact'], 'pdf-unlock': ['tools/unlock'],
  'pdf-to-doc': ['kinds/pdf', 'kinds/doc'], 'pdf-to-sheet': ['kinds/pdf', 'kinds/sheet'],
  'pdf-to-slides': ['kinds/pdf', 'kinds/deck'], 'pdf-to-pics': ['kinds/pdf', 'kinds/image'],
  'img-resize': ['kinds/image'], 'img-compress': ['tools/clamp'], 'img-pdf': ['kinds/image', 'kinds/pdf'],
  'img-bg': ['tools/cutout'], 'img-passport': ['tools/passport'], 'pic-join': ['tools/collage'],
  'scan-doc': ['home/scan'], 'scan-receipt': ['tools/receipt'], 'scan-id': ['tools/id'], 'scan-book': ['tools/book'], 'scan-board': ['tools/board'],
  'scan-ocr': ['tools/ocr'], 'scan-table': ['tools/table'],
  'sheet-new': ['kinds/sheet'], 'sheet-expense': ['tools/wallet'], 'sheet-budget': ['tools/piggy'], 'sheet-charts': ['tools/chart'],
  'qr-make': ['tools/qr'], 'zip-make': ['tools/pack'], 'zip-open': ['tools/unzip']
};
/* The smaller jobs stay rows, with their picture where the icon would be. One picture
   each: a pair is a muddle at this size. A tool that
   is in neither list shows its icon. */
const ROW_ART = {
  'invoice-new': 'tools/invoice', resume: 'tools/resume', 'text-new': 'tools/text',
  'doc-replace': 'tools/replace', 'doc-letters': 'tools/letters', 'file-compare': 'tools/compare',
  'doc-split': 'tools/apart', 'doc-take': 'tools/magnet', 'doc-tidy': 'tools/broom', 'doc-dress': 'tools/brush',
  'doc-labels': 'tools/labels', 'doc-count': 'tools/counter',
  'pdf-fill': 'kinds/form', 'pdf-convert': 'home/convert',
  'pdf-edit': 'tools/tweezers', 'pdf-stamp': 'tools/rubber', 'pdf-ocr': 'tools/scanbar', 'pdf-clean': 'tools/wipe',
  'pdf-find': 'tools/findmany', 'pdf-many': 'tools/fillmany', 'pdf-form': 'tools/boxes',
  'pdf-halve': 'tools/halve', 'pdf-straight': 'tools/straight', 'pdf-margin': 'tools/margins', 'pdf-long': 'tools/longpage',
  'pdf-swap': 'tools/swap', 'pdf-same': 'tools/same', 'pdf-hidden': 'tools/unhide', 'pdf-strip': 'tools/peel',
  'pdf-highlight': 'tools/highlight', 'pdf-signed': 'tools/sealed',
  'pdf-size': 'tools/size', 'pdf-booklet': 'tools/booklet', 'pdf-poster': 'tools/poster', 'pdf-mix': 'tools/mix',
  'pdf-order': 'tools/order', 'pdf-blank-add': 'tools/blank-add', 'pdf-blank-off': 'tools/blank-off',
  'pdf-attach': 'tools/attach', 'pdf-repair': 'tools/repair', 'pdf-flat': 'tools/flat', 'pdf-colours': 'tools/grey',
  'pdf-details': 'tools/details', 'pdf-bookmarks': 'tools/marks',
  'pdf-pictures': 'tools/takeout', 'pdf-to-text': 'tools/totext',
  'img-convert': 'home/convert', 'pic-many': 'tools/many', 'pic-id': 'tools/idpage', 'pic-words': 'tools/words',
  'pic-pad': 'tools/shape', 'pic-tiles': 'tools/tiles', 'pic-private': 'tools/hidden',
  'sheet-csv': 'home/import', 'sheet-join': 'tools/sheets', 'sheet-saveas': 'home/convert',
  'sheet-khata': 'tools/book', 'sheet-bank': 'tools/wallet', 'sheet-loan': 'tools/piggy', 'sheet-bills': 'tools/receipt', 'sheet-marks': 'tools/report', 'sheet-attend': 'tools/board',
  'sheet-form': 'kinds/form', 'sheet-summary': 'tools/chart', 'sheet-tidy': 'tools/broom', 'sheet-match': 'tools/compare', 'sheet-split': 'tools/apart',
  'code-scan': 'home/scan', 'code-read': 'tools/ocr', 'code-list': 'tools/many', 'code-labels': 'tools/labels', 'code-poster': 'tools/poster', 'code-stamp': 'tools/rubber', 'code-stock': 'tools/counter',
  'zip-change': 'tools/tweezers', 'zip-lock': 'tools/protect', 'zip-unlock': 'tools/unlock', 'zip-split': 'tools/split', 'zip-unsplit': 'tools/join', 'zip-fix': 'tools/repair', 'zip-merge': 'tools/merge', 'zip-convert': 'home/convert',
  'doc-calendar': 'tools/calendar', 'doc-exam': 'tools/exam', 'doc-practice': 'tools/practice', 'doc-lock': 'tools/officelock', 'doc-unlock': 'tools/officeopen',
  'doc-private': 'tools/findhidden', 'file-rename': 'tools/rename', 'doc-oldhindi': 'tools/oldhindi',
  'pdf-archive': 'tools/archive', 'pdf-cert': 'tools/certify', 'pdf-measure': 'tools/measure', 'pdf-labels': 'tools/pagenames',
  'pic-sheet': 'tools/contact', 'pic-trace': 'tools/trace', 'pic-count': 'tools/counting', 'pic-erase': 'tools/erase', 'pic-proof': 'tools/place',
  'sheet-gst': 'tools/gst', 'sheet-pay': 'tools/payslip', 'sheet-report': 'tools/onepage', 'sheet-columns': 'tools/columns',
  'code-tickets': 'tools/tickets', 'code-gate': 'tools/gate',
  'pdf-steps': 'tools/joblist', 'pdf-to-web': 'tools/ebook', 'pdf-notes': 'tools/notes', 'pdf-links': 'tools/links',
  'pic-crop': 'tools/straighten', 'pic-light': 'tools/light', 'pic-hide': 'tools/cover', 'pic-mark': 'tools/drawon', 'pic-print': 'tools/photosize', 'pic-frame': 'tools/frames', 'pic-gif': 'tools/moving', 'pic-compare': 'tools/beforeafter', 'pic-colours': 'tools/dropper',
  'scan-fix': 'tools/cleanup', 'scan-more': 'tools/addpages', 'scan-flat': 'tools/flatten', 'scan-pen': 'tools/penoff', 'scan-long': 'tools/longbill', 'scan-card': 'tools/visiting', 'scan-bills': 'tools/billrows', 'scan-pass': 'tools/booklet-id', 'scan-old': 'tools/oldphotos',
  'omr-make': 'tools/answersheet', 'scan-omr': 'tools/answercheck', 'pdf-divider': 'tools/divider', 'pdf-stack': 'tools/pile',
  'bar-make': 'tools/barcode'
};
const TOOL_SAY = {
  'pdf-crop': 'Drag the corners to what should stay', 'doc-join': 'Any files into one, in your order',
  'pdf-markup': 'Type, draw, highlight and add photos',
  'pdf-to-doc': 'Words, tables and pictures you can edit', 'pdf-to-sheet': 'Tables with real numbers and dates',
  'pdf-notes': 'Everything marked or written on it', 'pdf-steps': 'One list of jobs, done to every PDF you choose', 'scan-table': 'A photo of a table, as cells you can edit',
  'scan-more': 'New pages from the camera, put where you want them', 'scan-bills': 'Date, shop, tax and total, a row for each',
  'sheet-new': '109 ready-made sheets, or an empty one', 'sheet-khata': 'What each customer took and paid', 'sheet-bank': 'A bank statement, added up by kind',
  'sheet-loan': 'Every instalment, and what paying extra saves', 'sheet-bills': 'Who owes whom, in the fewest payments', 'sheet-marks': 'Totals, grades and places by themselves', 'sheet-attend': 'A month at a time, counted for you',
  'sheet-form': 'One row at a time, with big boxes', 'sheet-summary': 'Totals for each name, kind or month', 'sheet-tidy': 'Repeats, spaces, empty rows and dates', 'sheet-match': 'What is in both, and what is missing', 'sheet-split': 'One file or tab for each name or month',
  'code-scan': 'With the camera. Nothing opens by itself', 'code-read': 'In photos, screenshots and PDFs', 'bar-make': 'For goods, books, parcels and stock', 'code-list': 'One for each row of a spreadsheet', 'code-labels': 'Sticker sheets with name, price and barcode', 'code-poster': 'Pay, Wi-Fi, menu or review, for the counter', 'code-stamp': 'With a running number if you like', 'code-stock': 'Scan and count into a spreadsheet',
  'zip-change': 'Add, take out or rename, without unpacking', 'zip-lock': 'A strong password on a ZIP you have', 'zip-unlock': 'When you know the password', 'zip-split': 'Parts small enough to send', 'zip-unsplit': '.001, .002 or .z01 back into one', 'zip-fix': 'Tests every file, saves what is good', 'zip-merge': 'Several ZIPs as one', 'zip-convert': '7z, TAR, GZ, BZ2 or XZ as a ZIP'
};

/* Finding a tool: words that say nothing about which one, and what people call things in Hindi and Telugu. */
const TOOL_WORDS = {
  small: new Set('a an the my me to of in on for from into and or with how do i can want need make please online free app tool tools file files document'.split(' ')),
  other: Object.fromEntries('फोटो photo|तस्वीर picture|पीडीएफ pdf|पासवर्ड password|कैलेंडर calendar|पंचांग calendar|बिल bill|रसीद receipt|चालान invoice|पत्र letter|चिट्ठी letter|फॉर्म form|हिसाब khata|खाता khata|जोड़ें join|जोड़ना join|काटें cut|छोटा smaller|हस्ताक्षर sign|दस्तखत sign|स्कैन scan|प्रिंट print|अनुवाद hindi|वेतन salary|प्रश्नपत्र question|परीक्षा exam|ఫోటో photo|చిత్రం picture|పీడీఎఫ్ pdf|పాస్‌వర్డ్ password|క్యాలెండర్ calendar|బిల్లు bill|రసీదు receipt|లేఖ letter|ఫారం form|ఖాతా khata|కలపండి join|కత్తిరించండి cut|చిన్నది smaller|సంతకం sign|స్కాన్ scan|ప్రింట్ print|జీతం salary|పరీక్ష exam|photu photo|foto photo|pic picture|pics picture|xerox photocopy|zerox photocopy|hisab khata|chota smaller|chhota smaller|jodo join|kato cut|bill bill|sallary salary|exel excel|passwrd password|pasword password'.split('|').map(p => p.split(' ')))
};

/* The picture over each group of templates. The first that matches. */
const TPL_ART = [
  [/letter/i, 'tools/letter'], [/school|college|study/i, 'tools/book'], [/bank|money/i, 'tools/wallet'], [/spreadsheet/i, 'kinds/sheet'],
  [/bill|invoice|shop|sell/i, 'tools/invoice'], [/agreement|legal|rent|declar|affidavit/i, 'tools/protect'], [/invit|event|family|personal|home/i, 'kinds/image'],
  [/certificate/i, 'tools/resume'], [/form|apply|application/i, 'kinds/form'], [/work|business|office|job/i, 'tools/report']
];

/* The picture of each kind of file, and of a folder. A new one also goes in sw.js. */
const KIND_ART = {
  doc: 'kinds/doc', sheet: 'kinds/sheet', pdf: 'kinds/pdf', scan: 'kinds/scan', image: 'kinds/image', deck: 'kinds/deck', form: 'kinds/form',
  text: 'tools/text', invoice: 'tools/invoice', resume: 'tools/resume', folder: 'kinds/folder'
};

/** "Documents", "Sheets": the words the Files screen uses for a kind. */
const kindName = kind => FILE_FILTERS.find(x => x.kind && x.id === kind)?.label || KIND_LABEL[kind] || kind;

function kindArt(kind) {
  return KIND_ART[kind]
    ? `<span class="k-art"><img src="assets/${KIND_ART[kind]}.webp" alt="" width="320" height="320" draggable="false"></span>`
    : `<span class="k-art is-icon">${icon('i-doc')}</span>`;
}

/* A file's own preview when there is one, otherwise a picture of what it is. */
function fileThumb(f, extra = '') {
  return `<span class="file-thumb${f.thumb ? '' : ' is-art'}">${f.thumb
    ? `<img src="${f.thumb}" alt="" class="thumb-img">` : kindArt(f.kind)}${extra}</span>`;
}

/* Suggestions are derived from what is actually in the workspace, never from a
   promotional list — each rule names the real file that triggered it. */
const first = (s, pred) => s.files.find(pred);

const RECOMMENDATION_RULES = [
  /* The trash-sweep notice deliberately does NOT live here. Everything in this
     list is a suggestion someone may ignore; that one reports something already
     done to their files, and it must appear even when the workspace is empty —
     which is where this list is never rendered. See Dashboard.purgedNotice. */
  {
    id: 'r-resume', icon: 'i-resume', tone: '',
    title: 'Continue where you left off',
    when: s => first(s, f => f.kind === 'doc'),
    detail: s => { const f = first(s, x => x.kind === 'doc'); return `${f.name} · ${f.edited}`; }
  },
  {
    id: 'r-backup', icon: 'i-cloud', tone: 'warn',
    title: 'files are waiting for backup',
    when: s => s.pendingBackup() > 0,
    detail: () => 'Back them up to your own Google Drive'
  },
  {
    id: 'r-failed', icon: 'i-warn', tone: 'danger',
    title: 'A backup failed',
    when: s => first(s, f => f.backup === 'failed'),
    detail: s => `${first(s, f => f.backup === 'failed').name} · tap to retry`
  },
  {
    id: 'r-ocr', icon: 'i-ocr', tone: '',
    title: 'Turn a scan into editable text',
    when: s => first(s, f => f.kind === 'scan'),
    detail: s => `${first(s, f => f.kind === 'scan').name} · OCR ready`
  },
  {
    id: 'r-compress', icon: 'i-compress', tone: '',
    title: 'Compress a large PDF',
    when: s => first(s, f => f.kind === 'pdf' && f.size > 1_000_000),
    detail: s => { const f = first(s, x => x.kind === 'pdf' && x.size > 1_000_000); return `${f.name} is ${humanSize(f.size)}`; }
  },
  {
    id: 'r-expense', icon: 'i-receipt', tone: '',
    title: 'Start an expense sheet',
    when: s => first(s, f => f.kind === 'scan' || f.kind === 'image'),
    detail: () => 'Pull the numbers off your receipts'
  },
  {
    id: 'r-sign', icon: 'i-sign', tone: '',
    title: 'Open a PDF for signing',
    when: s => first(s, f => f.kind === 'pdf'),
    detail: s => first(s, f => f.kind === 'pdf').name
  }
];

const PERMISSIONS = {
  camera: {
    art: 'home/scan', icon: 'i-camera', title: 'Camera access for scanning',
    why: 'Fylunor uses the camera to scan pages, receipts and ID cards.',
    access: 'Only while the scanner is open. It looks for a page in the picture on your phone, keeps only the pages it takes, and sends nothing anywhere. The motion sensor tells it when the phone is still; that is not kept.',
    decline: 'You can still choose photos from your phone, but live scanning stays off.',
    later: 'Change this any time in Settings → Permissions, or in your system settings.'
  },
  storage: {
    art: 'home/import', icon: 'i-files', title: 'File access for importing',
    why: 'Fylunor needs to read the files you choose to import and save the ones you create.',
    access: 'Only the files and folders you pick. Fylunor does not scan your whole device.',
    decline: 'Importing and exporting are disabled; you can still create files inside Fylunor.',
    later: 'Change this any time in Settings → Permissions.'
  },
  notifications: {
    icon: 'i-bell', title: 'Notifications for reminders',
    why: 'So Fylunor can tell you when a backup finishes, a conversion completes, or a document expires.',
    access: 'Fylunor sends notifications only for actions you started or reminders you set.',
    decline: 'Everything keeps working — you just check progress inside the app instead.',
    later: 'Change this any time in Settings → Notifications.'
  },
  drive: {
    art: 'home/backup', icon: 'i-drive', title: 'Google Drive backup',
    why: 'Backup and restore write to a Fylunor folder inside your own Google Drive.',
    access: 'Only the Fylunor folder it creates. Your other Drive files stay untouched.',
    decline: 'Your files stay on this device only, and will be lost if the device is.',
    later: 'Disconnect Drive any time in Settings → Backup.'
  },
  microphone: {
    icon: 'i-mic', title: 'Microphone for voice typing',
    why: 'So you can search and write by speaking instead of typing.',
    /* The one place Fylunor's local-first promise does not hold, said plainly.
       Speech recognition in every browser that has it sends the audio away to
       be turned into text; burying that in a policy page would be a lie by
       omission on the screen where the choice is actually made. */
    access: 'Audio only while the mic is listening. What you say is sent to your browser maker to be turned into text — this is the one part of Fylunor that leaves your device. Your documents never do.',
    decline: 'Voice typing stays off; typing works exactly as before, and nothing is sent anywhere.',
    later: 'Change this any time in Settings → Permissions.'
  }
};
