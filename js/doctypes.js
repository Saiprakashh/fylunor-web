/* Fylunor — the ready-made documents.
 *
 * Each is a page someone would otherwise write from memory or copy off a
 * search result. What changes from person to person is a blank in square
 * brackets, which DocFill asks for by name, so the names are written to be
 * read as questions: [Your name], [Last working day].
 *
 * They are starting points, never finished claims. Anything with legal weight
 * says on the page that nobody has checked it. `page` is only given where the
 * paper itself is part of the design.
 */
const DOC_KIT = {};                              // the pieces doclang.js builds with
const DOC_TYPES = (() => {
  const out = [];
  const add = (group, icon, id, label, detail, content, page) => out.push({ id, kind: 'doc', group, icon, label, detail, name: label, content, ...(page ? { page } : {}) });

  /* ---------- pieces most of them share ---------- */
  const p = (...lines) => lines.map(t => `<p>${t}</p>`).join('');
  const mid = (t, size, more = '') => `<p style="text-align:center${more}">${size ? `<span style="font-size:${size}pt">${t}</span>` : t}</p>`;
  const right = t => `<p style="text-align:right">${t}</p>`;
  const list = (tag, items) => `<${tag}>${items.map(t => `<li>${t}</li>`).join('')}</${tag}>`;
  /** Rows of cells. `head` makes the first row a heading; `num` lists the columns of figures. */
  const table = (rows, { w = null, head = true, num = [], plain = false, sum = [] } = {}) =>
    `<table${plain ? ' class="plain"' : ''}>${w ? `<colgroup>${w.map(x => `<col style="width:${x}%">`).join('')}</colgroup>` : ''}<tbody>${rows.map((r, i) =>
      `<tr>${r.map((c, k) => { const t = head && !i ? 'th' : 'td', live = sum.includes(k) && i === rows.length - 1; return `<${t}${num.includes(k) ? ' style="text-align:right"' : ''}${live ? ' data-sum' : ''}>${c || '<br>'}</${t}>`; }).join('')}</tr>`).join('')}</tbody></table>`;
  const facts = rows => table(rows.map(([a, b]) => [`<b>${a}</b>`, b]), { head: false, w: [36, 64] });
  /** Who signs, side by side, with room above for the signature. */
  const signs = (...who) => table([who.map(t => `<br><br>${'_'.repeat(who.length > 2 ? 13 : 20)}<br>${t}`)], { head: false, plain: true });
  const signsMid = (...who) => signs(...who).replace(/<td>/g, '<td style="text-align:center">').replace(/<br><br>_/g, '<br>_');
  const drop = size => `<p style="text-align:center;margin-bottom:0pt"><span style="font-size:${size}pt">&nbsp;</span></p>`;     // room at the top of a page
  const note = t => `<p class="caption">${t}</p>`;
  const LEGAL = note('A starting point to fill in and change. It is not legal advice, no lawyer has checked it, and local rules differ.');

  /** A letter: who from, the date, who to, what about, what it says, who signs. */
  const letter = ({ from = '[Your name]<br>[Your address]', to, subject, hello = 'Dear Sir or Madam,', body, bye = 'Yours faithfully,', sign = '[Your name]' }) =>
    (from ? p(from) : '') + p('[Date]') + (to ? p(to) : '') + (subject ? `<p><b>Subject: ${subject}</b></p>` : '') + p(hello, ...body) + `<p>${bye}</p><p><br></p><p>${sign}</p>`;
  /** The same, from a company, on the company's own paper. */
  const firm = o => letter({ from: '[Company name]<br>[Company address]', hello: 'Dear [Employee name],', bye: 'For [Company name],', sign: '[Signed by]<br>[Their position]', ...o });

  /* ================= Letters ================= */
  add('Letters', 'i-form', 'letter', 'Letter', 'Formal letter with an address block', letter({
    to: '[Recipient name]<br>[Recipient address]', subject: '[What it is about]', hello: 'Dear [Recipient name],', body: ['[Message]'], bye: 'Yours sincerely,' }));
  add('Letters', 'i-write', 'cover-letter', 'Cover letter', 'To go with a job application', letter({
    from: '[Your name]<br>[Your city] · [Your phone] · [Your email]', to: 'The Hiring Manager<br>[Company applied to]', subject: 'Application for [Job title]', hello: 'Dear Hiring Manager,',
    body: ['I am writing to apply for the position of [Job title] at [Company applied to].', 'I have [Years of experience] of experience in [Field of work]. In my last role I [Main achievement].', 'My resume is attached. I would be glad to meet you and talk about how I can help your team.', 'Thank you for your time.'], bye: 'Yours sincerely,' }));
  add('Letters', 'i-clock', 'leave-application', 'Leave application', 'Dates, reason, and who covers', letter({
    to: 'The Manager<br>[Company name]', subject: 'Leave from [First day of leave date] to [Last day of leave date]',
    body: ['I request leave from [First day of leave date] to [Last day of leave date], as [Reason for leave].', '[Who covers for you] will look after my work while I am away. I can be reached on [Your phone] if something is urgent.', 'Please approve my leave.'] }));
  add('Letters', 'i-share', 'resignation', 'Resignation letter', 'Short, clear, and kind', letter({
    to: '[Manager name]<br>[Company name]', subject: 'Resignation from the position of [Job title]', hello: 'Dear [Manager name],',
    body: ['Please accept this letter as my resignation from the position of [Job title]. My last working day will be [Last working day].', 'I will finish or hand over my work before I leave, and help whoever takes it on.', 'Thank you for the chance to work here and for all I have learnt.'], bye: 'Yours sincerely,' }));
  add('Letters', 'i-warn', 'complaint', 'Complaint letter', 'What happened and what you want done', letter({
    to: 'The Customer Care Manager<br>[Company complained about]<br>[Their address]', subject: 'Complaint about [Product or service]',
    body: ['I bought [Product or service] on [Date of purchase]. The bill number is [Bill number].', '[What happened]', 'I would like you to [What you want done]. Please reply within [Number of days] days.', 'Copies of the bill and other papers are attached.'] }));
  add('Letters', 'i-shield', 'authorisation', 'Authorisation letter', 'Lets someone act for you', letter({
    to: '[Office or company]<br>[Their address]', subject: 'Authorisation for [Person authorised]',
    body: ['I, [Your name], authorise [Person authorised], holding [Their ID type and number], to [What they may do] on my behalf.', 'This is valid until [Valid until date]. Copies of both our identity papers are attached.'], sign: '[Your name]<br>[Your phone]' })
    + signs('Signature of [Your name]', 'Signature of [Person authorised]'));
  add('Letters', 'i-check', 'noc', 'No objection letter', 'Says there is no objection', letter({
    from: '[Name of who gives it]<br>[Their address]', to: '', subject: 'No objection', hello: 'To whomsoever it may concern,',
    body: ['This is to say that I have no objection to [Person it is for] [What they want to do].', 'This letter is given at their request.'], sign: '[Name of who gives it]<br>[Their phone]' }));
  add('Letters', 'i-user', 'reference-letter', 'Reference letter', 'Vouching for someone you know', letter({
    to: '', subject: 'Reference for [Person recommended]', hello: 'To whomsoever it may concern,',
    body: ['I have known [Person recommended] for [How long] as [How you know them].', '[What you can say about their work]', 'I recommend them without hesitation. You may reach me on [Your phone] with any question.'], bye: 'Yours sincerely,' }));
  add('Letters', 'i-receipt', 'payment-reminder', 'Payment reminder', 'Polite note about an unpaid bill', letter({
    from: '[Company name]<br>[Company address]', to: '[Customer name]<br>[Customer address]', subject: 'Payment due on invoice [Invoice number]', hello: 'Dear [Customer name],',
    body: ['This is a reminder that invoice [Invoice number], dated [Invoice date], for ₹[Amount due] was due on [Due date].', 'If you have already paid, please ignore this letter. If not, please pay by [New date to pay by].', 'Do tell us if there is a difficulty with the bill.'], bye: 'With thanks,', sign: '[Your name]<br>[Company name]' }));
  add('Letters', 'i-shield', 'warranty-claim', 'Warranty claim', 'Asking for a repair or replacement', letter({
    to: 'The Service Manager<br>[Brand or shop]', subject: 'Warranty claim for [Product]',
    body: ['I bought [Product], serial number [Serial number], on [Date of purchase]. It is within its warranty.', 'The fault: [What is wrong]', 'Please repair or replace it. A copy of the bill and the warranty card are attached.'], sign: '[Your name]<br>[Your phone]' }));
  add('Letters', 'i-user', 'landlord-letter', 'Letter to a landlord or society', 'Repairs, permission or notice', letter({
    from: '[Your name]<br>[Flat or house number]', to: '[Landlord or society name]<br>[Their address]', subject: '[What it is about]',
    body: ['I live at [Flat or house number]. I am writing about [What it is about].', '[Details]', 'Please [What you want done] by [Date needed by]. I can be reached on [Your phone].'] }));
  add('Letters', 'i-star', 'thank-you', 'Thank-you letter', 'For help, a gift or an interview', letter({
    from: '[Your name]', to: '', subject: '', hello: 'Dear [Recipient name],',
    body: ['Thank you for [What you are thanking them for].', '[What it meant to you]', 'With warm thanks,'], bye: '', }).replace('<p></p>', ''));
  add('Letters', 'i-write', 'condolence', 'Condolence letter', 'Kind words after a loss', letter({
    from: '[Your name]', to: '', subject: '', hello: 'Dear [Recipient name],',
    body: ['We were deeply sorry to hear that [Name of who passed away] is no more.', '[A memory or a kind word about them]', 'Please know that you and your family are in our thoughts. If there is anything we can do, we are here.'], bye: 'With heartfelt sympathy,' }));

  /* ================= School and college ================= */
  const head = 'The Principal<br>[School name]<br>[School address]', student = '[Student name]<br>Class [Class and section], Roll number [Roll number]';
  add('School and college', 'i-clock', 'school-leave', 'School leave letter', 'From a parent or a student', letter({
    from: '', to: `The Class Teacher<br>[School name]`, subject: 'Leave for [Student name], Class [Class and section]', hello: 'Respected Teacher,',
    body: ['[Student name] of Class [Class and section], roll number [Roll number], cannot come to school from [First day of leave date] to [Last day of leave date], as [Reason for leave].', 'Please grant leave for these days. We will see that the missed lessons are made up.'], sign: '[Parent name]<br>[Parent phone]' }));
  add('School and college', 'i-id', 'bonafide-request', 'Bonafide certificate request', 'Proof of study, for a pass or a bank', letter({
    from: student, to: head, subject: 'Request for a bonafide certificate', hello: 'Respected Sir or Madam,',
    body: ['I am a student of Class [Class and section] in this institution for the year [Academic year].', 'I need a bonafide certificate for [What it is needed for]. Please issue it to me at the earliest.'], sign: '[Student name]<br>[Student phone]' }));
  add('School and college', 'i-share', 'tc-request', 'Transfer certificate request', 'When changing schools', letter({
    from: '[Parent name]<br>[Parent address]', to: head, subject: 'Transfer certificate for [Student name]', hello: 'Respected Sir or Madam,',
    body: ['My child, [Student name], studies in Class [Class and section], admission number [Admission number].', 'We are leaving because [Reason for leaving]. Please issue the transfer certificate and the other records. All fees are paid up to [Fees paid up to date].', 'Thank you for all the care given to my child.'], sign: '[Parent name]<br>[Parent phone]' }));
  add('School and college', 'i-budget', 'fee-concession', 'Fee concession request', 'Asks the school to lower the fee', letter({
    from: '', to: head, subject: 'Request for a fee concession for [Student name]', hello: 'Respected Sir or Madam,',
    body: ['My child, [Student name], studies in Class [Class and section], roll number [Roll number].', 'We cannot pay the full fee this year. The reason: [Reason for the request]', 'Our family income is about ₹[Yearly family income] a year. Please allow this concession: [Concession asked for].', 'Papers attached: [Papers attached]', 'We would be grateful for your help.'], sign: '[Parent name]<br>[Parent phone]' }));
  add('School and college', 'i-book', 'project-cover', 'Project cover page', 'Title, name, class and guide',
    drop(30) + mid('[School name]', 18) + mid('[School address]') + mid('<br>') + mid('A project report on', 12, ';margin-top:36pt') +
    `<h1 class="title" style="text-align:center">[Project title]</h1>` + mid('Subject: [Subject]', 13) + mid('<br>') +
    mid('Submitted by', 11, ';margin-top:60pt') + mid('<b>[Student name]</b>', 16) + mid('Class [Class and section] · Roll number [Roll number]') +
    mid('Under the guidance of', 11, ';margin-top:36pt') + mid('<b>[Teacher name]</b>', 14) + mid('Academic year [Academic year]', 11, ';margin-top:48pt'),
    { font: 'serif', numbers: false, border: { kind: 'double', colour: '#1f3a6e' } });
  add('School and college', 'i-write', 'question-paper', 'Question paper', 'Sections, marks and time',
    mid('<b>[School name]</b>', 16) + mid('<b>[Exam name]</b>, [Academic year]', 12) +
    table([['Class: [Class]', 'Subject: [Subject]'], ['Time: [Time allowed]', 'Maximum marks: [Maximum marks]']], { head: false, plain: true }) + '<hr>' +
    '<p><b>Instructions:</b> Answer all the questions. Marks are shown beside each one.</p>' +
    '<h2>Section A: choose the right answer</h2>' + list('ol', ['Question <b>(1)</b><br>(a) … &nbsp; (b) … &nbsp; (c) … &nbsp; (d) …', 'Question <b>(1)</b><br>(a) … &nbsp; (b) … &nbsp; (c) … &nbsp; (d) …']) +
    '<h2>Section B: short answers</h2>' + '<ol start="3"><li>Question <b>(2)</b></li><li>Question <b>(2)</b></li></ol>' +
    '<h2>Section C: long answers</h2>' + '<ol start="5"><li>Question <b>(5)</b></li><li>Question <b>(5)</b></li></ol>', { font: 'serif' });

  /* ================= Work ================= */
  add('Work', 'i-check', 'offer-letter', 'Offer letter', 'Role, pay, start date', firm({
    to: '[Employee name]<br>[Employee address]', subject: 'Offer of employment as [Job title]',
    body: ['We are pleased to offer you the position of [Job title] at [Company name].', 'You will start on [Start date], work at [Place of work] and report to [Reporting to]. Your salary will be ₹[Salary] a [Month or year].', 'This offer is open until [Offer open until date]. Please sign and return a copy to accept it.', 'We look forward to working with you.'] })
    + signs('Accepted by [Employee name]', 'Date'));
  add('Work', 'i-id', 'appointment-letter', 'Appointment letter', 'The full terms, on joining', firm({
    to: '[Employee name]<br>[Employee address]', subject: 'Appointment as [Job title]',
    body: ['We are pleased to appoint you as [Job title] from [Start date], on these terms:'] }).replace('<p>For [Company name],</p>',
      list('ol', ['<b>Place of work.</b> [Place of work]. You may be asked to work elsewhere if needed.', '<b>Probation.</b> [Length of probation] from the day you join.', '<b>Pay.</b> ₹[Salary] a [Month or year], less the deductions the law requires.',
        '<b>Hours and leave.</b> [Working hours], with leave as in the company rules.', '<b>Notice.</b> Either side may end this with [Length of notice] of written notice.', '<b>Confidential information.</b> You will not share it, now or after you leave.']) +
      p('Please sign the copy to show that you accept.', 'For [Company name],')) + signs('Accepted by [Employee name]', 'Date') + LEGAL);
  add('Work', 'i-check', 'joining-letter', 'Joining letter', 'Given to the company on your first day', letter({
    from: '', to: 'The HR Manager<br>[Company name]', subject: 'Joining as [Job title]',
    body: ['Thank you for your offer letter dated [Offer letter date]. I accept it, and I am joining as [Job title] in the [Department] department on [Joining date].', 'Papers attached: [Papers attached]', 'I will follow the rules of the company and do my work with care.'], sign: '[Your name]<br>[Your address]<br>[Your phone]' }));
  add('Work', 'i-invoice', 'salary-slip', 'Salary slip', 'Earnings, deductions and net pay',
    mid('<b>[Company name]</b>', 16) + mid('[Company address]') + mid('<b>Salary slip for [Month and year]</b>', 12) +
    table([['Employee: [Employee name]', 'Employee number: [Employee number]'], ['Position: [Job title]', 'Days paid: [Days paid]'], ['Bank account: [Last 4 digits of account]', 'Date paid: [Date paid]']], { head: false }) +
    table([['Earnings', 'Amount (₹)'], ['Basic', '[Basic]'], ['House rent allowance', '[House rent allowance]'], ['Other allowances', '[Other allowances]'], ['Total earnings', '']], { w: [68, 32], num: [1], sum: [1] }) +
    table([['Deductions', 'Amount (₹)'], ['Provident fund', '[Provident fund]'], ['Tax', '[Tax deduction]'], ['Other deductions', '[Other deductions]'], ['Total deductions', '']], { w: [68, 32], num: [1], sum: [1] }) +
    p('<b>Net pay: ₹[Net pay]</b>', 'In words: Rupees [Net pay in words] only') + signs('For [Company name]', '[Employee name]'));
  add('Work', 'i-star', 'promotion-letter', 'Promotion letter', 'New role, new pay, from when', firm({
    to: '[Employee name]<br>[Present position]', subject: 'Promotion to [New position]',
    body: ['Congratulations. You are promoted to [New position] from [Promotion date].', 'Your salary will be ₹[New salary] a [Month or year]. Your other terms stay the same.', 'This is in recognition of [What it recognises]. We wish you every success in the new role.'] }));
  add('Work', 'i-warn', 'warning-letter', 'Warning letter', 'What went wrong and what must change', firm({
    to: '[Employee name]<br>[Job title]', subject: '[First, second or final] warning',
    body: ['This letter is about what happened on [Date it happened]:', '[What happened]', 'This is not acceptable. We expect you to [What must change] by [Date to improve by].', 'If it happens again, further action may follow. If you wish to explain your side, please write to us within [Number of days] days.'] }) + signs('Received by [Employee name]', 'Date'));
  add('Work', 'i-resume', 'experience-letter', 'Experience letter', 'Confirms role and dates', firm({
    to: '', subject: 'Experience certificate', hello: 'To whomsoever it may concern,',
    body: ['This is to certify that [Employee name] worked with [Company name] as [Job title] from [Joining date] to [Last working day].', 'Their work included [Main responsibilities].', 'We found them sincere and hard working, and wish them well for the future.'] }));
  add('Work', 'i-share', 'relieving-letter', 'Relieving letter', 'Says an employee has left in order', firm({
    subject: 'Relieving letter', body: ['We accept your resignation dated [Resignation date]. You are relieved from your duties as [Job title] at the close of work on [Last working day].', 'You have handed over your work and the company’s property, and nothing is due from you.', 'We thank you for your service and wish you well.'] }));
  add('Work', 'i-book', 'internship-certificate', 'Internship certificate', 'For a student who trained with you',
    drop(8) + mid('<b>[Company name]</b>', 20) + mid('<b><span style="color:#1f3a6e">Certificate of Internship</span></b>', 34, ';margin-top:16pt') + mid('This is to certify that', 15, ';margin-top:18pt') + mid('<b>[Student name]</b>', 30, ';margin-top:4pt') +
    mid('of [College name] completed an internship in [Department or field]', 15) + mid('from [Start date] to [End date], and worked on [Project or work done].', 15) + mid('We found them eager to learn and wish them success.', 15) +
    signsMid('[Guide name]<br>Guide', '[Signed by]<br>[Their position]'),
    { orient: 'landscape', font: 'serif', numbers: false, border: { kind: 'notch', colour: '#1f3a6e' } });
  add('Work', 'i-organise', 'handover', 'Handover note', 'What is running, and who to ask',
    `<h1 class="title">Handover note</h1><p class="subtitle">From [Your name] to [Person taking over], [Date]</p><h2>What is running now</h2>${table([['Work', 'Where it stands', 'Next step', 'By when'], ['', '', '', ''], ['', '', '', '']])}<h2>People to know</h2>${table([['Name', 'What for', 'Phone or email'], ['', '', ''], ['', '', '']])}<h2>Where things are kept</h2><p><br></p><h2>Watch out for</h2><p><br></p>`);

  /* ================= Bank and government ================= */
  const bank = 'The Branch Manager<br>[Bank name]<br>[Branch]', acct = 'Account number: [Account number]';
  add('Bank and government', 'i-user', 'bank-address-change', 'Bank address change', 'New address on an account', letter({
    from: '', to: bank, subject: 'Change of address', body: [`I hold an account at your branch. ${acct}.`, 'I have moved. Please change my address in your records.', '<b>Old address:</b> [Old address]', '<b>New address:</b> [New address]', 'A copy of my address proof is attached.'], sign: '[Your name]<br>[Your phone]' }));
  add('Bank and government', 'i-book', 'cheque-book', 'Cheque book request', 'A new cheque book for an account', letter({
    from: '', to: bank, subject: 'Request for a new cheque book', body: [`Please issue a cheque book of [Number of leaves] leaves for my account. ${acct}.`, 'Please send it to my registered address. You may take any charge from the same account.'], sign: '[Your name]<br>[Your phone]' }));
  add('Bank and government', 'i-lock', 'account-closing', 'Account closing letter', 'Closes an account and moves the balance', letter({
    from: '', to: bank, subject: 'Closing my account', body: [`Please close my account. ${acct}.`, 'Kindly pay the balance to account [Account to pay into] at [Bank of that account], IFSC [IFSC code].', 'The unused cheques and the card are returned with this letter.'], sign: '[Your name]<br>[Your phone]' }));
  add('Bank and government', 'i-warn', 'lost-card', 'Lost card letter', 'Call and block the card first, then send this', letter({
    from: '', to: bank, subject: 'Lost [Debit or credit] card', body: [`My [Debit or credit] card, ending in [Last 4 digits of card], was lost on [Date lost]. ${acct}.`, 'I have already asked for it to be blocked. The request number is [Request number].', 'Please send me a new card, and tell me of any payment made after that date.'], sign: '[Your name]<br>[Your phone]' }));
  add('Bank and government', 'i-undo', 'wrong-transaction', 'Wrong transaction complaint', 'UPI or bank money sent wrongly. For fraud, call 1930 first', letter({
    from: '', to: bank, subject: 'Wrong transaction of ₹[Amount sent] on [Date of payment]',
    body: [`This is about a payment from my account. ${acct}.`, 'Date and time: [Date of payment], [Time of payment]<br>Amount: ₹[Amount sent]<br>Sent by: [UPI, NEFT, IMPS or RTGS]<br>Reference number: [Payment reference or UTR number]<br>It went to: [Account or UPI ID it went to]<br>It was meant for: [Account or UPI ID it was meant for]', 'What went wrong: [What went wrong]', 'Please register my complaint, ask the other bank to hold and return the money, and give me a complaint number. Proof of the payment is attached.'], sign: '[Your name]<br>[Your phone]' }));
  add('Bank and government', 'i-check', 'loan-closure', 'Loan closure request', 'Asks for the no dues certificate and your papers', letter({
    from: '', to: bank, subject: 'Closing my loan and giving a no dues certificate (NOC)',
    body: ['I have paid my loan in full.', 'Type of loan: [Type of loan]<br>Loan account number: [Loan account number]<br>Last payment: ₹[Last payment amount] on [Last payment date]', 'Please give me:<br>1. A no dues certificate (NOC) and the final statement of the loan.<br>2. My original papers: [Papers the bank holds]<br>3. A letter to take the bank’s name off the property or vehicle records, if it is there.', 'Please return the papers within 30 days of full payment, as the Reserve Bank of India asks, and tell the credit bureaus that the loan is closed.'], sign: '[Your name]<br>[Your phone]' }));
  add('Bank and government', 'i-search', 'rti-application', 'RTI application', 'Asks a public office for information', letter({
    from: '', to: 'The Public Information Officer<br>[Name of the public office]<br>[Office address]', subject: 'Request under section 6(1) of the Right to Information Act, 2005',
    body: ['I am a citizen of India. Please give me this information:', '[Information wanted]', 'The period it is about: [Period it is about]', 'I would like it as [Paper copies or email]. The application fee of ₹[Fee paid] is paid by [How the fee is paid].', 'If this belongs to another office, please send it on under section 6(3) of the Act.'], sign: '[Your name]<br>[Your address]<br>[Your phone]' })
    + note('Fees and ways of paying differ between offices and states. Check with the office first.'));
  add('Bank and government', 'i-shield', 'police-complaint', 'Police complaint', 'Written complaint to a station', letter({
    from: '', to: 'The Station House Officer<br>[Police station]', subject: 'Complaint about [What it is about]', hello: 'Sir or Madam,',
    body: ['I, [Your name], live at [Your address].', 'On [Date it happened] at about [Time it happened], at [Place it happened], this happened:', '[What happened]', 'People who saw it or may be involved: [Names, if known]', 'Please register my complaint, take action and give me a copy.'], sign: '[Your name]<br>[Your phone]' }));
  add('Bank and government', 'i-search', 'lost-report', 'Lost item report', 'For papers or things gone missing', letter({
    from: '', to: 'The Station House Officer<br>[Police station]', subject: 'Loss of [What was lost]', hello: 'Sir or Madam,',
    body: ['I, [Your name], live at [Your address].', 'On [Date lost], at or near [Place lost], I lost my [What was lost]. Its number is [Number on it].', 'I have searched and could not find it. Please record the loss and give me a copy, which I need to apply for a replacement.'], sign: '[Your name]<br>[Your phone]' }));
  /** A sworn statement: who swears, what they say, and the lines the notary looks for. */
  const oath = facts => `<h1 class="title" style="text-align:center">Affidavit</h1>` + p('I, [Your name], son, daughter or wife of [Father or husband name], aged [Age] years, living at [Your address], do solemnly affirm and state:') +
    list('ol', [...facts, 'That what is stated here is true to the best of my knowledge, and nothing has been hidden.']) + p('Place: [Place]<br>Date: [Date]') + right('____________________<br>Deponent') +
    '<h2>Verification</h2>' + p('Verified at [Place] on [Date] that the contents of this affidavit are true and correct.') + right('____________________<br>Deponent');
  const STAMP = 'An affidavit counts only once it is on the stamp paper your state asks for and signed before a notary or magistrate. No lawyer has checked this wording.';
  const sworn = { font: 'serif', margin: 'custom', sides: { t: 2.5, r: 2.5, b: 2.5, l: 4 } };
  add('Bank and government', 'i-scan', 'consumer-complaint', 'Consumer complaint', 'To the consumer commission, if the company did not help',
    mid('<b>Before the District Consumer Disputes Redressal Commission, [District]</b>', 14) + mid('Complaint under section 35 of the Consumer Protection Act, 2019') +
    facts([['Complaint by', '[Your name]<br>[Your address]<br>[Your phone]'], ['Complaint against', '[Company complained about]<br>[Their address]']]) + '<h2>What happened</h2>' +
    list('ol', ['On [Date of purchase] I bought [Product or service] for ₹[Price paid]. The bill number is [Bill number].', '[What happened]', 'I told the company on [Date you told them]. Its answer: [What they replied]']) +
    '<h2>What I ask for</h2>' + list('ol', ['[What you want done]', '₹[Compensation amount] for the loss and trouble caused to me, and the cost of this complaint.']) + p('Papers attached: [Papers attached]') +
    '<h2>Verification</h2>' + p('I, [Your name], state that what is written here is true to the best of my knowledge.', 'Place: [Place]<br>Date: [Date]') + right('____________________<br>[Your name]') +
    note('Ask the commission about the fee, the copies and the affidavit it needs. A complaint must normally be made within two years. No lawyer has checked this wording.'),
    { margin: 'custom', sides: { t: 1.8, r: 2.2, b: 1.9, l: 2.2 } });
  add('Bank and government', 'i-sign', 'affidavit', 'General affidavit', 'A sworn statement for any purpose, to take for stamping',
    oath(['[First statement]', '[Second statement]', '[Third statement]', 'That I give this affidavit for: [What it is needed for].']) + note(STAMP), sworn);
  add('Bank and government', 'i-book', 'gap-affidavit', 'Gap certificate affidavit', 'Explains a break in studies, for admission',
    oath(['That I passed [Last exam passed] from [College or school] in the year [Year passed].', 'That from [Gap start date] to [Gap end date] I did not study in any school, college or university.', 'That the reason for the gap was: [Reason for the gap]', 'That I give this affidavit for admission to [Course applying for] at [College applying to].']) +
    note(STAMP + ' Many colleges have their own form, so ask first.'), sworn);
  add('Bank and government', 'i-sign', 'name-affidavit', 'Name change affidavit', 'The usual wording, to take for stamping',
    `<h1 class="title" style="text-align:center">Affidavit</h1>` + p('I, [New name], son, daughter or wife of [Father or husband name], aged [Age] years, living at [Your address], do solemnly affirm and state:') +
    list('ol', ['That my name in my records is [Old name].', 'That I have changed my name to [New name], because [Reason for the change].', 'That [Old name] and [New name] are one and the same person.', 'That from now on I will be known as [New name] for all purposes.', 'That what is stated here is true to the best of my knowledge, and nothing has been hidden.']) +
    p('Place: [Place]<br>Date: [Date]') + right('____________________<br>Deponent') +
    '<h2>Verification</h2>' + p('Verified at [Place] on [Date] that the contents of this affidavit are true and correct.') + right('____________________<br>Deponent') +
    note(STAMP), sworn);

  /* ================= Business ================= */
  const money = (rows, last) => table([['Item', 'Quantity', 'Rate (₹)', 'Amount (₹)'], ...Array.from({ length: rows }, (_, i) => i ? ['', '', '', ''] : ['[Item 1 name]', '[Item 1 quantity]', '[Item 1 price]', '[Item 1 amount]']), [last, '', '', '']], { w: [36, 20, 19, 25], num: [1, 2, 3], sum: [3] });
  const top = (t, a, b) => `<h1 class="title">${t}</h1>` + table([[a, b]], { head: false, plain: true });
  add('Business', 'i-invoice', 'invoice', 'Invoice', 'Who pays, what for, and the total',
    top('Invoice', '<b>[Company name]</b><br>[Company address]<br>[Company phone]', 'Invoice number: [Invoice number]<br>Date: [Date]<br>Pay by: [Pay by date]') + p('<b>Bill to</b><br>[Customer name]<br>[Customer address]') + money(4, 'Total') + p('Pay to: [How to pay]') + signs('For [Company name]'));
  add('Business', 'i-invoice', 'gst-invoice', 'GST invoice', 'With GSTIN, HSN and tax columns',
    top('Tax invoice', '<b>[Company name]</b><br>[Company address]<br>GSTIN: [Company GSTIN]', 'Invoice number: [Invoice number]<br>Date: [Date]<br>Place of supply: [Place of supply]') + p('<b>Bill to</b><br>[Customer name]<br>[Customer address]<br>GSTIN: [Customer GSTIN]') +
    table([['Item', 'HSN or SAC', 'Taxable value (₹)', 'GST rate', 'GST (₹)'], ['[Item 1 name]', '[HSN or SAC code]', '[Taxable value]', '[GST percent]', '[GST amount]'], ['', '', '', '', ''], ['', '', '', '', ''], ['Total', '', '', '', '']], { w: [26, 17, 21, 17, 19], num: [2, 3, 4], sum: [2, 4] }) +
    p('CGST: ₹[CGST amount] · SGST: ₹[SGST amount] · IGST: ₹[IGST amount]', '<b>Total to pay: ₹[Total to pay]</b><br>In words: Rupees [Total to pay in words] only') + signs('For [Company name]') + note('Check with your accountant that it has everything your kind of business must show.'));
  add('Business', 'i-receipt', 'quotation', 'Quotation', 'A price before the work starts',
    top('Quotation', '<b>[Company name]</b><br>[Company address]<br>[Company phone]', 'Quotation number: [Quotation number]<br>Date: [Date]<br>Valid until: [Valid until date]') + p('<b>For</b><br>[Customer name]<br>[Customer address]') + money(4, 'Total') + '<h2>Terms</h2>' + list('ul', ['Payment: [Payment terms]', 'Ready by: [When it will be ready]', 'The price may change if the work changes.']) + signs('For [Company name]'));
  add('Business', 'i-organise', 'purchase-order', 'Purchase order', 'What you are ordering, on what terms',
    top('Purchase order', '<b>[Company name]</b><br>[Company address]', 'Order number: [Order number]<br>Date: [Date]<br>Deliver by: [Deliver by date]') + p('<b>Supplier</b><br>[Supplier name]<br>[Supplier address]', '<b>Deliver to</b><br>[Delivery address]') + money(4, 'Total') + p('Payment: [Payment terms]') + signs('For [Company name]'));
  add('Business', 'i-check', 'delivery-note', 'Delivery note', 'What was delivered, to be signed for',
    top('Delivery note', '<b>[Company name]</b><br>[Company address]', 'Note number: [Note number]<br>Date: [Date]<br>Order number: [Order number]') + p('<b>Delivered to</b><br>[Customer name]<br>[Delivery address]') + table([['Item', 'Quantity', 'Condition'], ['[Item 1 name]', '[Item 1 quantity]', ''], ['', '', ''], ['', '', '']], { w: [56, 20, 24], num: [1] }) + p('Received in good condition:') + signs('Name and signature', 'Date and time'));
  add('Business', 'i-receipt', 'payment-receipt', 'Receipt', 'Proof that money was received',
    top('Receipt', '<b>[Company name]</b><br>[Company address]', 'Receipt number: [Receipt number]<br>Date: [Date]') + p('Received from <b>[Received from]</b> the sum of <b>₹[Amount]</b>', 'In words: Rupees [Amount in words] only', 'For: [What it was for]', 'Paid by: [Cash, UPI, card or cheque]') + signs('Received by [Signed by]'));
  add('Business', 'i-budget', 'payment-voucher', 'Payment voucher', 'A record of money paid out',
    top('Payment voucher', '<b>[Company name]</b>', 'Voucher number: [Voucher number]<br>Date: [Date]') + facts([['Paid to', '[Paid to]'], ['For', '[What it was for]'], ['Charged to', '[Expense head]'], ['Paid by', '[Cash, UPI, card or cheque]'], ['Amount', '₹[Amount]'], ['In words', 'Rupees [Amount in words] only']]) + signs('Prepared by', 'Approved by', 'Received by'));
  add('Business', 'i-undo', 'credit-note', 'Credit note', 'For returns, or a bill that was too high',
    top('Credit note', '<b>[Company name]</b><br>[Company address]<br>GSTIN: [Company GSTIN]', 'Credit note number: [Credit note number]<br>Date: [Date]<br>Against invoice: [Invoice number], [Invoice date]') + p('<b>To</b><br>[Customer name]<br>[Customer address]', 'Reason: [Reason for the credit]') + money(3, 'Total credit') + signs('For [Company name]'));
  add('Business', 'i-deck', 'proposal', 'Proposal', 'The problem, your answer, the price',
    `<h1 class="title">[Proposal title]</h1><p class="subtitle">For [Customer name] · From [Company name] · [Date]</p><h2>What you need</h2>${p('[What the customer needs]')}<h2>What we suggest</h2>${p('[What you will do]')}<h2>Steps and dates</h2>${table([['Step', 'What you get', 'By when'], ['1', '', ''], ['2', '', ''], ['3', '', '']], { w: [14, 56, 30] })}<h2>Price</h2>${p('₹[Total price]. [Payment terms]')}<h2>Next step</h2>${p('To go ahead, reply to [Your name] on [Your phone] by [Reply by date].')}`);

  /* ================= Agreements ================= */
  const deal = (title, a, b, open, parts, sides) => `<h1 class="title" style="text-align:center">${title}</h1>` + p(open) + parts.map(([h, ...t]) => `<h2>${h}</h2>${p(...t)}`).join('') + signs(a, b) + p('<b>Witnesses</b>') + signs('Name and address', 'Name and address') + LEGAL;
  const paper = { margin: 'custom', sides: { t: 1.8, r: 2.2, b: 1.9, l: 2.2 } };
  add('Agreements', 'i-sign', 'service-agreement', 'Service agreement', 'Work, payment and how it ends', deal('Service agreement', '[Provider name]', '[Client name]',
    'This agreement is made on [Date] between [Provider name] of [Provider address] (the provider) and [Client name] of [Client address] (the client).',
    [['1. The work', '[The work to be done]'], ['2. Dates', 'It starts on [Start date] and will be finished by [Finish date].'], ['3. Payment', 'The client will pay ₹[Total fee]. [When it is paid]'], ['4. Changes', 'A change to the work or the price counts only when both agree in writing.'], ['5. Confidential information', 'Neither will share what they learn about the other’s business.'], ['6. Ending it', 'Either may end this with [Length of notice] of written notice. Work done until then is paid for.']]));
  add('Agreements', 'i-write', 'freelance-contract', 'Freelance contract', 'For one project, with who owns the result', deal('Freelance contract', '[Freelancer name]', '[Client name]',
    'This contract is made on [Date] between [Freelancer name] (the freelancer) and [Client name] (the client).',
    [['1. The project', '[The work to be done]', 'It includes [Number of changes] rounds of changes. More are charged separately.'], ['2. Dates', 'First draft by [First draft date]. Final work by [Finish date].'], ['3. Payment', '₹[Total fee] in all: ₹[Advance amount] before the work starts and the rest when it is delivered.'], ['4. Late payment', 'If payment is more than [Number of days] days late, the freelancer may pause the work.'], ['5. Who owns the work', 'It belongs to the client once the full fee is paid. The freelancer may show it as a sample of their work unless the client says no in writing.'], ['6. Cancelling', 'If the client cancels, work done so far is paid for. If the freelancer cancels, money for work not done is returned.']]));
  add('Agreements', 'i-lock', 'nda', 'Non-disclosure agreement', 'Keeps shared information private', deal('Non-disclosure agreement', '[First party name]', '[Second party name]',
    'This agreement is made on [Date] between [First party name] of [First party address] and [Second party name] of [Second party address], so that they can talk about [What you will discuss].',
    [['1. What is private', 'Anything one shares with the other for this purpose that is marked private, or that anyone would know to be private.'], ['2. What each promises', 'To use it only for this purpose, to keep it safe, and to share it only with people who need it and who will also keep it private.'], ['3. What is not covered', 'What is already public, was already known, was found out independently, or must be shown by law.'], ['4. How long', 'These promises last for [How long] from today.'], ['5. Giving it back', 'When asked, each will return or destroy what they were given.']]));
  add('Agreements', 'i-people', 'partnership-deed', 'Partnership deed', 'Shares, duties and what happens if one leaves', deal('Partnership deed', '[First partner name]', '[Second partner name]',
    'This deed is made on [Date] between [First partner name] of [First partner address] and [Second partner name] of [Second partner address].',
    [['1. The business', 'The partners will run [Kind of business] under the name [Business name] at [Business address], from [Start date].'], ['2. Money put in', '[First partner name] puts in ₹[First partner amount]. [Second partner name] puts in ₹[Second partner amount].'], ['3. Profit and loss', 'Shared as [First partner share] to the first partner and [Second partner share] to the second.'], ['4. Work and decisions', 'Both take part in running the business. Loans, new partners and closing the business need both to agree in writing.'], ['5. Bank and books', 'The account is worked by [Who signs cheques]. Either partner may see the books at any time.'], ['6. If one leaves', 'With [Length of notice] of written notice. Their share is worked out and paid within [Time to pay the share].'], ['7. If they disagree', 'They will first try to settle it through [Who settles disagreements].']]), paper);
  add('Agreements', 'i-home', 'rent-agreement', 'Rent agreement', 'Rent, deposit, notice and upkeep', deal('Rent agreement', '[Owner name]<br>Owner', '[Tenant name]<br>Tenant',
    'This agreement is made on [Date] between [Owner name] of [Owner address] (the owner) and [Tenant name] of [Tenant address] (the tenant).',
    [['1. The property', '[Property address]. It comes with [What is included].'], ['2. How long', 'From [Start date] to [End date].'], ['3. Rent and deposit', 'The rent is ₹[Monthly rent] a month, paid by day [Day of the month] of each month. The deposit is ₹[Deposit], returned when the tenant leaves, less any damage or unpaid rent.'], ['4. Bills', 'Electricity, water and other bills are paid by [Who pays the bills].'], ['5. Upkeep', 'The tenant keeps the property clean and does not change it without asking. The owner does the major repairs.'], ['6. Notice', 'Either may end this with [Length of notice] of written notice.'], ['7. Use', 'The property is for living in only, and is not to be let to anyone else.']]), paper);

  add('Agreements', 'i-receipt', 'rent-receipt', 'Rent receipt', 'Proof of rent, for the tenant or a tax claim',
    '<h1 class="title" style="text-align:center">Rent receipt</h1>' + table([['Receipt number: [Receipt number]', 'Date: [Date]']], { head: false, plain: true }) +
    facts([['Received from', '[Tenant name]'], ['Rent of', '[Property address]'], ['For the month of', '[Month it is for]'], ['Amount', '₹[Monthly rent]<br>Rupees [Monthly rent in words] only'], ['Paid by', '[Cash, UPI, card or cheque]'], ['Owner', '[Owner name]'], ['Owner’s PAN', '[Owner PAN, if asked for]']]) +
    signs('Owner: [Owner name]', 'Tenant: [Tenant name]') + note('Rent above ₹5,000 paid in cash usually needs a revenue stamp, signed across by the owner.'));
  add('Agreements', 'i-people', 'loan-agreement', 'Loan agreement', 'Money lent between two people', deal('Loan agreement', '[Lender name]<br>Lender', '[Borrower name]<br>Borrower',
    'This agreement is made on [Date] between [Lender name] of [Lender address] (the lender) and [Borrower name] of [Borrower address] (the borrower).',
    [['1. The loan', 'The lender gives the borrower ₹[Loan amount] (Rupees [Loan amount in words] only) on [Date the money is given] by [Cash, UPI or bank transfer].'], ['2. Interest', '[Interest a year, or none]'], ['3. Paying it back', '[How it will be paid back]', 'All of it is to be paid back by [Final payment date]. The borrower may pay early at no extra cost.'], ['4. Receipts', 'The lender signs a receipt for every payment made in cash.'], ['5. Late payment', 'If a payment is more than [Number of days] days late, the lender may ask for all that is left at once.'], ['6. Changes', 'A change to this agreement counts only when both sign it.']])
    + note('Income tax rules do not allow most loans of ₹20,000 or more to be given or paid back in cash. Use a bank transfer.'), paper);
  add('Agreements', 'i-tag', 'vehicle-sale', 'Vehicle sale agreement', 'For a used car, bike or scooter',
    '<h1 class="title" style="text-align:center">Vehicle sale agreement</h1>' + p('This agreement is made on [Date] between [Seller name] of [Seller address] (the seller) and [Buyer name] of [Buyer address] (the buyer).') +
    facts([['Make and model', '[Make and model]'], ['Registration number', '[Registration number]'], ['Year made', '[Year it was made]'], ['Engine number', '[Engine number]'], ['Chassis number', '[Chassis number]'], ['Kilometres run', '[Kilometres run]'], ['Insurance valid until', '[Insurance valid until date]']]) +
    [['1. Price', 'The buyer pays ₹[Sale price] (Rupees [Sale price in words] only) by [Cash, UPI or bank transfer].'], ['2. Handing over', 'The vehicle, its keys and its papers are handed over on [Handover date] at [Handover time]. Fines, taxes and accidents before that are the seller’s to settle, and after it the buyer’s.'], ['3. Loan and condition', 'Loan on the vehicle: [Loan on it, or none]<br>Known faults: [Known faults, or none]<br>The buyer has seen and tried the vehicle and takes it as it is.'], ['4. Transfer', 'Both sign the RTO transfer papers (Forms 29 and 30) on the day it is handed over. The buyer applies for the transfer within 14 days.']].map(([h, t]) => `<h2>${h}</h2>${p(t)}`).join('') +
    signs('[Seller name]<br>Seller', '[Buyer name]<br>Buyer') + signs('Witness 1<br>Name and address:', 'Witness 2<br>Name and address:').replace(/<br><br>_/g, '<br>_') + LEGAL, { margin: 'custom', sides: { t: 1.4, r: 2, b: 1.6, l: 2 } });

  /* ================= Family and events ================= */
  add('Family and events', 'i-user', 'marriage-biodata', 'Marriage biodata', 'Personal, family and contact details',
    mid('<b><span style="color:#7a1f2b">Biodata</span></b>', 26) + '<h2 style="text-align:center">Personal details</h2>' +
    facts([['Name', '[Full name]'], ['Date of birth', '[Date of birth]'], ['Time and place of birth', '[Time and place of birth]'], ['Height', '[Height]'], ['Religion and community', '[Religion and community]'], ['Star and rashi', '[Star and rashi]'], ['Education', '[Education]'], ['Work and income', '[Work and income]']]) +
    '<h2 style="text-align:center">Family details</h2>' + facts([['Father', '[Father name and work]'], ['Mother', '[Mother name and work]'], ['Brothers and sisters', '[Brothers and sisters]'], ['Home town', '[Home town]']]) +
    '<h2 style="text-align:center">Contact</h2>' + facts([['Phone', '[Contact phone]'], ['Address', '[Contact address]']]),
    { font: 'serif', numbers: false, border: { kind: 'leaf', colour: '#7a1f2b' } });
  add('Family and events', 'i-star', 'invitation', 'Invitation', 'For a wedding, birthday or puja',
    drop(72) + mid('<i>With joy in our hearts, we invite you to</i>', 14) + mid('<b><span style="color:#7a1f2b">[Name of the occasion]</span></b>', 30, ';margin-top:20pt') + mid('of', 13) + mid('<b>[Who it is for]</b>', 22) +
    mid('on', 13, ';margin-top:24pt') + mid('<b>[Date of the occasion]</b>', 17) + mid('at [Time it starts]', 14) + mid('[Venue name]', 16, ';margin-top:24pt') + mid('[Venue address]', 12) +
    mid('<i>Your presence and blessings will make the day complete.</i>', 13, ';margin-top:30pt') + mid('With love,', 12, ';margin-top:20pt') + mid('<b>[Hosted by]</b>', 15) + mid('[Host phone]', 11),
    { font: 'serif', numbers: false, border: { kind: 'leaf', colour: '#9a7420' } });
  add('Family and events', 'i-clock', 'event-plan', 'Event plan', 'Venue, budget, jobs and timing',
    `<h1 class="title">[Event name]</h1><p class="subtitle">[Event date] · [Venue name] · about [Number of guests] guests</p><h2>Jobs</h2>${table([['Job', 'Who', 'By when', 'Done'], ['', '', '', ''], ['', '', '', ''], ['', '', '', '']], { w: [44, 22, 20, 14] })}<h2>Budget</h2>${table([['Item', 'Planned (₹)', 'Spent (₹)'], ['Venue', '', ''], ['Food', '', ''], ['Decoration', '', ''], ['Total', '', '']], { w: [50, 25, 25], num: [1, 2], sum: [1, 2] })}<h2>The day itself</h2>${table([['Time', 'What happens'], ['', ''], ['', ''], ['', '']], { w: [24, 76] })}`);
  add('Family and events', 'i-share', 'travel-itinerary', 'Travel itinerary', 'Days, bookings and numbers to call',
    `<h1 class="title">Trip to [Where you are going]</h1><p class="subtitle">[Start date] to [End date]</p>${table([['Date', 'From and to', 'Travel', 'Booking number'], ['', '', '', ''], ['', '', '', '']])}<h2>Where we stay</h2>${table([['Dates', 'Place', 'Phone', 'Booking number'], ['', '', '', ''], ['', '', '', '']])}<h2>Day by day</h2>${list('ul', ['Day 1:', 'Day 2:', 'Day 3:'])}<h2>Numbers to keep</h2>${list('ul', ['Emergency:', 'Hotel:', 'Someone at home:'])}`);

  /* ================= Certificates ================= */
  const award = (from, title, lines) => drop(8) + mid('<b>[School or company name]</b>', 20) + mid(`<b><span style="color:${from}">${title}</span></b>`, 38, ';margin-top:18pt') + mid('This is proudly given to', 15, ';margin-top:20pt') + mid('<b>[Full name]</b>', 36, ';margin-top:6pt') + lines.map(t => mid(t, 17)).join('') + mid('[Date]', 14, ';margin-top:12pt') + signsMid('[First signature name]', '[Second signature name]');
  add('Certificates', 'i-star', 'certificate', 'Certificate of achievement', 'For a win, a result or a course', award('#1f3a6e', 'Certificate of Achievement', ['for [Achievement]', 'in [Event or course name]']),
    { orient: 'landscape', font: 'serif', numbers: false, border: { kind: 'band', colour: '#1f3a6e' } });
  add('Certificates', 'i-check', 'certificate-participation', 'Certificate of participation', 'For everyone who took part', award('#0b6157', 'Certificate of Participation', ['for taking part in [Event name]', 'held at [Place of the event]']),
    { orient: 'landscape', font: 'serif', numbers: false, border: { kind: 'ribbon', colour: '#0b6157' } });

  /* ================= Reports and notes ================= */
  const parts = (...heads) => heads.map(h => `<h2>${h}</h2><p><br></p>`).join('');
  add('Reports and notes', 'i-resume', 'resume', 'Resume', 'Experience, education and skills',
    `<h1 class="title">[Your name]</h1><p class="subtitle">[Your city] · [Your phone] · [Your email]</p><h2>About me</h2>${p('[A few lines about you]')}<h2>Experience</h2><h3>[Latest job title], [Latest employer]</h3><p class="caption">[Years worked there]</p>${list('ul', ['[What you did and achieved]', ''])}<h2>Education</h2>${p('[Highest qualification], [College or school], [Year passed]')}<h2>Skills</h2>${p('[Your skills]')}<h2>Languages</h2>${p('[Languages you know]')}`);
  add('Reports and notes', 'i-summarise', 'report', 'Report', 'Summary, findings and advice', `<h1 class="title">[Report title]</h1><p class="subtitle">[Your name] · [Date]</p>${parts('Summary', 'Background', 'What was found', 'What it means', 'What to do next')}`);
  add('Reports and notes', 'i-board', 'meeting-notes', 'Meeting notes', 'Who came, what was decided, who does what', `<h1 class="title">[Meeting name]</h1><p class="subtitle">[Date] · [Place or link]</p>${p('<b>Present:</b> [Who came]')}<h2>What was discussed</h2>${list('ul', [''])}<h2>Decisions</h2>${list('ul', [''])}<h2>Who does what</h2>${table([['Task', 'Who', 'By when'], ['', '', ''], ['', '', ''], ['', '', '']], { w: [56, 22, 22] })}`);
  add('Reports and notes', 'i-list', 'agenda', 'Meeting agenda', 'Items and time, sent before a meeting', `<h1 class="title">Agenda: [Meeting name]</h1><p class="subtitle">[Date] · [Time] · [Place or link]</p>${p('<b>Aim:</b> [Aim of the meeting]')}${table([['Item', 'Who leads', 'Minutes'], ['Welcome', '', '5'], ['', '', ''], ['', '', ''], ['Any other matter', '', '5']], { w: [54, 24, 22], num: [2] })}<h2>Please bring or read</h2>${list('ul', [''])}`);
  add('Reports and notes', 'i-organise', 'project-brief', 'Project brief', 'Goal, limits, dates and risks', `<h1 class="title">[Project name]</h1><p class="subtitle">Led by [Project lead] · [Date]</p><h2>Goal</h2>${p('[Goal]')}<h2>Included</h2>${list('ul', [''])}<h2>Not included</h2>${list('ul', [''])}<h2>Dates</h2>${table([['What', 'By when', 'Who'], ['', '', ''], ['', '', '']], { w: [56, 22, 22] })}<h2>Risks</h2>${list('ul', [''])}`);
  add('Reports and notes', 'i-numbers', 'sop', 'Procedure', 'How a job is done, step by step', `<h1 class="title">[Name of the procedure]</h1><p class="subtitle">Version [Version] · [Date] · Kept by [Who keeps it up to date]</p><h2>When to use it</h2><p><br></p><h2>What you need</h2>${list('ul', [''])}<h2>Steps</h2>${list('ol', ['', '', ''])}<h2>If something goes wrong</h2><p><br></p>`);
  add('Reports and notes', 'i-check', 'checklist', 'Checklist', 'Boxes to tick as you go', `<h1 class="title">[Checklist name]</h1><ul class="todo"><li>First thing</li><li>Second thing</li><li>Third thing</li></ul>`);
  add('Reports and notes', 'i-form', 'form', 'Form', 'To print and fill in by hand', `<h1 class="title">[Form name]</h1>${p('Please write in capital letters.')}${facts([['Name', ''], ['Date of birth', ''], ['Phone', ''], ['Email', ''], ['Address', ''], ['Anything else', '']])}${signs('Signature', 'Date')}`);
  add('Reports and notes', 'i-deck', 'presentation', 'Presentation outline', 'What each slide will say', `<h1 class="title">[Presentation title]</h1><p class="subtitle">[Your name] · [Date]</p>${['1. Opening', '2. The main point', '3. Proof', '4. What to do next'].map(h => `<h2>${h}</h2>${list('ul', ['Say', 'Show'])}`).join('')}`);
  add('Reports and notes', 'i-book', 'faq-sheet', 'Information sheet', 'Questions people keep asking, answered', `<h1 class="title">[What the sheet is about]</h1><p class="subtitle">Updated [Date]</p>${parts('What is it?', 'Who is it for?', 'How does it work?', 'What does it cost?', 'Who can I ask?')}`);

  Object.assign(DOC_KIT, { p, mid, right, list, table, facts, signs, signsMid, note, drop, letter, firm, deal, money, top, award, parts, oath, sworn, paper, LEGAL, STAMP });
  return out;
})();
