/* Fylunor — two hundred more letters, part one: work, business and money.
 *
 * Written short, the way js/starts.js reads them:
 *   @@ id | picture | name | what it is for | who to | subject | flags
 *   a line is a paragraph, "- " a point in a list
 * "Who to" is one of Starts.TO, or the lines themselves with " / " between.
 * Flags: f from a company, g from a group, l with love, w with best wishes,
 * L says on the page that nobody has checked it as law.
 *
 * Every word was written for Fylunor. Nothing here is a doctor's, a court's or
 * an office's own paper: these are only letters a person may write themselves.
 */
Starts.letters('Jobs and career', `
@@ job-application | i-write | Job application, no opening | Asks a company you like whether it has work | hr | Looking for work as a [Kind of job]
I am a [Kind of job] with [Years of experience] of experience, and I would like to work at [Company name].
I have not seen an opening advertised. I am writing because [Why this company].
In my last job I [Main achievement]. I can start from [Date you can start].
My resume is attached. If something suitable comes up, I would be glad to talk.
@@ fresher-application | i-star | First job application | For someone just out of college | hr | Application for [Job title]
I have just finished [Highest qualification] at [College or school], and I am applying for the post of [Job title].
For my final project I [What you did in your project]. It taught me [What you learnt].
I also know [Your skills]. I learn quickly and I am ready to begin with a trial period.
My resume and marksheets are attached. I would be grateful for the chance to meet you.
@@ internship-request | i-book | Internship request | Asks to learn on the job for some weeks | hr | Request for an internship in [Department]
I am studying [Course name] at [College or school], in my [Year of study] year. I request an internship in your [Department] from [Start date] to [End date].
I would like to learn about [What you want to learn]. I already know [Your skills].
A letter from my college is attached. I can work [Hours or days a week].
@@ interview-thanks | i-smile | Thank you after an interview | Sent the same day, and short | [Interviewer name] / [Company name] | Thank you for meeting me about [Job title]
Thank you for the time you gave me on [Interview date].
I liked hearing about [What you talked about]. It made me more sure that I would like to do this work.
You asked about [A question they asked]. I would add that [Your better answer].
I look forward to hearing from you.
@@ interview-confirm | i-check | Confirming an interview | Says you will be there | hr | Interview for [Job title] on [Interview date]
Thank you for calling me for an interview for the post of [Job title].
I will be there on [Interview date] at [Interview time], at [Interview place].
I will bring my resume, my certificates and an identity proof. Please tell me if you need anything else.
@@ interview-move | i-clock | Asking for another interview date | When you cannot come that day | hr | Request to move my interview of [Interview date]
Thank you for calling me for an interview on [Interview date] for the post of [Job title].
I am sorry, but I cannot come that day because [Reason].
I am free on [Another date] and on [One more date], at any time that suits you. I am still very interested in the job.
@@ application-followup | i-search | Asking about an application | Two weeks on, and no news | hr | My application for [Job title]
I applied for the post of [Job title] on [Date you applied]. I am writing to ask how it is going.
I am still interested and can come for an interview at short notice.
If the post has been filled, please keep my resume for another time.
@@ offer-accept | i-check | Accepting a job offer | Yes, with the date and the pay | hr | Accepting the post of [Job title]
Thank you for your letter of [Offer date]. I am happy to accept the post of [Job title].
I understand that the salary is ₹[Salary amount] a [Month or year], and that I will join on [Joining date].
A signed copy of the offer is attached. Please tell me which papers to bring on the first day.
@@ offer-decline | i-close | Turning down a job offer | No, and still friends | hr | The post of [Job title]
Thank you for offering me the post of [Job title], and for the time you and your team gave me.
I have thought about it with care, and I have decided not to take it because [Reason].
I hope we may work together some other time. I wish you and the team well.
@@ salary-talk | i-budget | Asking for a better offer | Before you say yes | hr | Your offer for the post of [Job title]
Thank you for offering me the post of [Job title]. I would like to join you.
Before I accept, I would like to talk about the salary. The offer is ₹[Amount offered]. With [Years of experience] of experience and [What you bring], I had hoped for ₹[Amount you ask for].
If that is not possible, I would be glad to talk about [Something else you would take].
@@ joining-extension | i-clock | More time before joining | Asks to start a little later | hr | Request to move my joining date
I am to join as [Job title] on [Joining date]. I request you to move it to [New joining date].
The reason is [Reason].
I am sorry for the trouble. I am looking forward to starting, and I will send any papers you need before then.
@@ reference-request | i-people | Asking someone to be your reference | Before you give their name | [Their name] / [Company name] | May I give your name as a reference?
I hope you are well. I am applying for the post of [Job title] at [Company applied to], and they have asked for the names of people who know my work.
You saw my work on [What you worked on together]. May I give them your name and phone number?
If you would rather not, I will understand. My resume is attached to remind you of what I have done since.
@@ career-change | i-convert | Changing to a new field | For a job unlike your last one | hr | Application for [Job title]
I have worked in [Your present field] for [Years of experience]. I am now applying for the post of [Job title], which is a new field for me.
I am changing because [Why you want to change].
What I bring with me: [Skills that carry over]. To prepare, I have [What you did to prepare].
I would be glad to show you what I can do, with a test or a trial.
@@ return-to-work | i-undo | Coming back after a break | Says plainly what the break was | hr | Application for [Job title]
I am applying for the post of [Job title]. I worked as a [Your last job] until [Year you stopped], and then took a break for [Reason for the break].
In that time I kept up by [How you kept up].
I am now free to work full time and can join from [Date you can start]. My resume is attached.
@@ visa-invite-work | i-share | Letter for a business visit | Tells an embassy why you travel | The Visa Officer / [Embassy or consulate] | Business visit of [Employee name] to [Country] | f
[Employee name], our [Employee position], will visit [Country] from [Start date] to [End date] to [Reason for the visit].
They have worked with us since [Date they joined]. We will pay for their travel, stay and food.
They will return to their work here on [Return date]. Their passport number is [Passport number].
@@ freelancer-intro | i-user | Introducing yourself as a freelancer | Offers your work to a new client | [Client name] / [Client company] | [Kind of work] for [Client company]
I am a [Kind of job] and I work for myself. I have looked at [What of theirs you looked at], and I think I can help with [What you can help with].
For [An earlier client] I [What you did for them].
My rate is ₹[Rate amount] for [An hour, a day or a piece]. I can start from [Start date].
Samples of my work are attached. May I call you this week?
`);

Starts.letters('From staff to the office', `
@@ sick-leave | i-warn | Sick leave letter | Sent when you are ill | boss | Sick leave from [First day of leave date]
I am not well. I have [What is wrong], and I cannot come to work from [First day of leave date] to [Last day of leave date].
[Who covers for you] knows where my work stands.
I will bring a medical certificate when I return, if you need one.
@@ maternity-leave | i-smile | Maternity leave letter | Dates and who takes over | hr | Maternity leave from [First day of leave date]
My baby is expected on [Expected date]. I request maternity leave from [First day of leave date] to [Last day of leave date].
Before I go, I will hand over my work to [Who covers for you] and write down what is pending.
A letter from my doctor is attached. Please tell me which forms to fill in.
@@ paternity-leave | i-people | Paternity leave letter | A few days with a new baby | boss | Leave for the birth of my child
My wife is expecting our baby on [Expected date]. I request leave from [First day of leave date] to [Last day of leave date] to be with my family.
If the baby comes early, I will let you know the same day.
[Who covers for you] will look after my work.
@@ wedding-leave | i-star | Leave for a wedding | Yours or in the family | boss | Leave from [First day of leave date] to [Last day of leave date]
[Whose wedding it is] is on [Wedding date] at [Wedding place]. I request leave from [First day of leave date] to [Last day of leave date].
I will finish [Work you will finish] before I go, and [Who covers for you] will help with anything urgent.
The invitation is attached. I would be very happy if you could come.
@@ half-day | i-clock | Half-day or late arrival | For a few hours away | boss | Half-day leave on [Leave date]
I request half a day of leave on [Leave date], from [Start time] to [End time], because [Reason].
I will finish the day's work before I leave, and can be reached on [Your phone].
@@ leave-extension | i-plus | More days of leave | When you cannot be back in time | boss | Extending my leave to [New last day of leave date]
I am on leave until [Last day of leave date]. I request you to extend it to [New last day of leave date], because [Reason].
I am sorry for the short notice. [Who covers for you] has agreed to carry on with my work.
@@ long-leave | i-turnpage | Long leave without pay | For study, health or family | hr | Leave without pay from [First day of leave date]
I have worked here since [Date you joined]. I request leave without pay from [First day of leave date] to [Last day of leave date].
The reason is [Reason].
I want to come back to my job after that. Please tell me how it will affect my provident fund, insurance and other benefits.
@@ raise-request | i-up | Asking for a raise | With what you have done this year | boss | Request to review my salary
I have worked as [Job title] since [Date you joined]. My salary was last changed on [Date of last raise].
Since then I have:
- [First thing you did]
- [Second thing you did]
- [New work you took on]
I request you to raise my salary to ₹[Amount you ask for]. I would be glad to meet and talk about it.
@@ promotion-request | i-star | Asking for a promotion | Says why you are ready | boss | Request to be considered for [Post you want]
I would like to be considered for the post of [Post you want].
I have been a [Job title] for [How long]. In that time I have [Main achievement], and I already do some of this work: [Work of the higher post you do].
Please tell me what else you would want to see from me, and by when.
@@ transfer-request | i-move | Asking for a transfer | To another place or team | hr | Request for a transfer to [Place or department]
I work as [Job title] in [Your present place or department]. I request a transfer to [Place or department].
The reason is [Reason].
I can move from [Date you can start], and I will hand over my work before I go.
@@ shift-change | i-convert | Change of shift | Asks for other hours | boss | Request to change my shift
I work the [Present shift] shift. I request you to move me to the [Shift you want] shift from [Start date].
The reason is [Reason].
[Who will swap with you] has agreed to change with me, so nobody will be short.
@@ expense-claim | i-receipt | Money you spent for work | Bills attached, asks to be paid back | The Accounts Manager / [Company name] | Money spent on [What it was spent on]
I spent ₹[Total amount] of my own money on [What it was spent on], between [Start date] and [End date].
- Travel: ₹[Travel amount]
- Food and stay: ₹[Food and stay amount]
- Other: ₹[Other amount]
The bills are attached. [Manager name] had approved the trip. Please pay it into my salary account.
@@ salary-late | i-warn | Salary not paid | Polite, with the months and the sum | hr | Salary for [Month not paid]
My salary for [Month not paid] has not reached my account. The amount is ₹[Salary amount].
I have loan and house payments that depend on it. Please tell me when it will be paid.
If there is a mistake in my bank details, I can correct it today.
@@ payslip-error | i-search | Mistake in a salary slip | Points to the line that is wrong | hr | Mistake in my salary slip for [Month]
There is a mistake in my salary slip for [Month].
It shows [What it shows]. It should be [What it should be], because [Reason].
A copy of the slip is attached. Please correct it and pay the difference of ₹[Difference amount] with the next salary.
@@ work-problem | i-shield | Reporting a problem at work | Bullying, safety or unfair treatment | hr | A problem at work that needs your help
I am writing about something that is making it hard for me to work here.
[What happened]
It happened on [Date it happened], and [Who saw it] saw it. I have not acted on it myself.
Please look into it and keep my name private as far as you can. I can meet you on any day this week.
@@ withdraw-resignation | i-undo | Taking back a resignation | When you want to stay | boss | Withdrawing my resignation of [Date you resigned]
I gave my resignation on [Date you resigned]. I now request you to let me take it back.
I had resigned because [Reason you resigned]. That has changed: [What has changed].
I want to stay and do my work well. I am sorry for the trouble this has caused.
@@ certificate-request | i-form | Asking for a work certificate | Experience, salary or service | hr | Request for [Certificate you need]
I [Work or worked] at [Company name] as [Job title], from [Date you joined] to [Last working day or today].
Please give me [Certificate you need]. I need it for [What it is needed for] by [Date needed by].
My employee number is [Employee number].
@@ training-request | i-book | Asking to go on a course | What it costs and what it brings | boss | Request to attend [Course name]
I would like to attend [Course name], run by [Who runs it], from [Start date] to [End date]. The fee is ₹[Course fee].
It will help with my work because [How it will help].
I will share what I learn with the team when I am back. Please let me know by [Last date to join], when booking closes.
`);

Starts.letters('From the company to staff', `
@@ welcome-staff | i-smile | Welcome to a new employee | First day, who to meet, what to bring | staff | Welcome to [Company name] | f
Welcome to [Company name]. We are glad you are joining us as [Job title].
Your first day is [Joining date]. Please come to [Where to come] at [Time] and ask for [Who to ask for].
Bring your certificates, a photo, an identity proof and your bank details.
Your first week will be spent meeting the team and learning how we work. Nobody expects you to know everything.
@@ interview-call | i-people | Interview call letter | Date, place and what to bring | [Candidate name] / [Candidate address] | Interview for [Job title] | f
Thank you for applying for the post of [Job title]. We would like to meet you.
Please come on [Interview date] at [Interview time] to [Interview place]. It will take about [How long].
Bring your resume, your certificates and an identity proof. If you cannot come, please call [Contact phone].
@@ rejection | i-close | Not selected for a job | Kind and short | [Candidate name] / [Candidate address] | Your application for [Job title] | f
Thank you for applying for the post of [Job title], and for the time you gave us.
We met many good people, and we have chosen someone else this time.
This was not an easy choice. With your permission we will keep your resume, and write to you if something suitable comes up.
@@ bonus-letter | i-star | Bonus letter | How much, for what, and when | staff | Your bonus for [Year or period] | f
Thank you for your work in [Year or period]. You have been given a bonus of ₹[Bonus amount].
It is for [What it is for]. It will be paid with your salary for [Month of payment], after tax.
We are glad to have you with us.
@@ appreciation-staff | i-star | Appreciation letter | Praise that says exactly what was good | staff | Thank you for [What they did well] | f
I am writing to thank you for [What they did well].
Because of it, [What came of it]. [Someone who noticed] told us how much it helped them.
A copy of this letter will be kept in your file.
@@ leave-approved | i-check | Leave approved | Says yes and confirms the dates | staff | Your leave from [First day of leave date] to [Last day of leave date] | f
Your leave from [First day of leave date] to [Last day of leave date] is approved. You are expected back on [Return date].
Please hand over your work to [Who will cover] before you go.
After this you will have [Days left] days of leave left this year.
@@ leave-refused | i-close | Leave not approved | Says why, and offers other dates | staff | Your request for leave | f
We have read your request for leave from [First day of leave date] to [Last day of leave date]. We are sorry that we cannot approve it.
The reason is [Reason].
You may take leave from [Other dates that are possible]. Please talk to [Manager name] if this causes you difficulty.
@@ absent-notice | i-warn | Away without telling anyone | Asks the employee to report | staff | Your absence from [First day absent date] | f
You have not come to work since [First day absent date], and we have had no word from you. We have tried to call you on [Dates you called].
We hope you are well. Please come to work or write to us with the reason by [Reply by date].
If we do not hear from you by then, we will have to decide what to do next under the rules of the company.
@@ performance-plan | i-chart | Help to do better | What must change, by when, and who helps | staff | Your work, and how we can help | f
We met on [Meeting date] to talk about your work. This letter puts down what we agreed.
What needs to be better:
- [First thing to improve]
- [Second thing to improve]
We will help you by [How we will help]. [Manager name] will meet you every [How often].
We will look at it again on [Review date]. We want you to do well here.
@@ shift-notice | i-clock | Change in working hours | New times for everyone | All staff / [Department] | New working hours from [Start date] | f
From [Start date], our working hours will be [New working hours], from [Working days].
We are changing them because [Reason].
If this causes you difficulty at home, please speak to [Contact name] before [Last date].
@@ holiday-list-letter | i-tag | Holiday notice | When the office is closed | All staff | Office closed on [Holiday dates] | f
The office will be closed on [Holiday dates] for [Name of the holiday]. We will open again on [Date we open again].
Please finish or hand over anything that cannot wait. For something urgent on those days, call [Contact name] on [Contact phone].
We wish you and your family a happy holiday.
@@ salary-revision-none | i-budget | No raise this year | Honest, with what comes next | staff | Your salary for [Year] | f
Thank you for your work this year. We have looked at all salaries, and we are not able to raise yours now.
The reason is [Reason].
We will look at it again in [Month of next review]. Until then, [What we can offer instead].
@@ redundancy | i-warn | A post that is closing | Dates, pay and help | staff | Your post of [Job title] | fL
We are sorry to tell you that your post of [Job title] will close on [Last working day].
This is because [Reason]. It is not because of your work.
You will be paid ₹[Amount to be paid], which is made up of [What it is made up of].
We will give you a reference and time off for interviews. Please meet [Contact name] on [Meeting date] to talk about it.
@@ retirement-letter | i-star | Retirement letter | Thanks for years of work | staff | Your retirement on [Retirement date] | f
You will retire on [Retirement date], after [Number of years] years with us.
In that time you [What they are known for]. Many people here learnt their work from you.
Your provident fund, gratuity and other papers will be ready by [Papers ready by date]. Please come and see [Contact name] about them.
We wish you good health and a happy retirement.
@@ contract-renewal-staff | i-convert | Renewing a contract | New dates and pay | staff | Your contract from [New start date] | f
Your present contract ends on [Contract end date]. We would like you to stay.
We offer you a new contract from [New start date] to [New end date], at ₹[New salary amount] a month. Everything else stays the same.
If you agree, please sign and return a copy of this letter by [Reply by date].
@@ property-return | i-undo | Give back company things | Laptop, card and keys | staff | Company things to be returned | f
Your last working day [Is or was] [Last working day]. Our list shows that these are still with you:
- [First thing]
- [Second thing]
- [Third thing]
Please return them to [Contact name] by [Return by date]. Your final payment will be made after that.
@@ staff-meeting-call | i-board | Calling a staff meeting | When, where and what about | All staff | Staff meeting on [Meeting date] | f
There will be a staff meeting on [Meeting date] at [Meeting time], in [Meeting place].
We will talk about:
- [First topic]
- [Second topic]
- Your questions
Please come on time. If you cannot, tell [Contact name] before then.
`);

Starts.letters('Customers and sales', `
@@ intro-business | i-share | Introducing your business | First letter to someone new | client | [Company name]: [What you do] | f
We are [Company name], and we [What you do] in [City or area]. We have done this since [Year started].
We work for [Kinds of customers]. They stay with us because [Why they stay].
A list of what we do and our prices is attached. May we call you on [Date to call] to talk about what you need?
@@ sales-letter | i-tag | Offer to a customer | One offer, one date, one way to say yes | client | [What the offer is], until [Last date of the offer] | f
Until [Last date of the offer] you can get [What the offer is] for ₹[Offer price]. The usual price is ₹[Usual price].
It is right for you if [Who it is for].
To take it, call [Company phone] or show this letter at our shop. There is nothing else to pay.
@@ quotation-cover | i-invoice | Letter with a quotation | Goes on top of the prices | client | Our quotation for [What they asked for] | f
Thank you for asking us about [What they asked for]. Our quotation number [Quotation number] is attached.
The total is ₹[Total amount], with taxes. We can finish in [How long] from your order. The prices are good until [Valid until date].
If something is not as you wanted, tell us, and we will change it.
@@ quotation-followup | i-search | Asking about a quotation | A gentle reminder | client | Our quotation of [Quotation date] | f
We sent you our quotation for [What they asked for] on [Quotation date]. We hope it reached you.
Do you have any question about it? We can explain any line, or change it to suit your budget.
The prices are good until [Valid until date].
@@ order-confirm | i-check | Confirming an order | What, how much, and when it will come | client | Your order [Order number] | f
Thank you for your order of [Order date]. We have it down as:
- [What was ordered], [Quantity]
- Price: ₹[Total amount], with taxes
- Delivery: by [Delivery date], to [Delivery address]
Please tell us within [Number of days] days if anything is wrong.
@@ delivery-delay | i-clock | Delivery will be late | Says so early, with a new date | client | Your order [Order number] will be late | f
We are sorry. Your order of [What was ordered], due on [Promised date], will not be ready on time.
The reason is [Reason].
We will deliver it by [New delivery date]. If that is too late for you, we will [What you offer instead].
@@ complaint-reply | i-smile | Answering a complaint | Sorry, what happened, what you will do | client | Your letter of [Date of their letter] | f
Thank you for writing to us. We are sorry about [What went wrong].
We looked into it. [What you found]
To put it right, we will [What you will do] by [Date it will be done].
[Contact name] is looking after this and can be reached on [Contact phone].
@@ complaint-refuse | i-shield | Saying no to a claim | Polite, with the reason | client | Your claim about [What it is about] | f
Thank you for your letter of [Date of their letter] about [What it is about].
We have looked at it with care. We are not able to agree, because [Reason].
What we can do is [What you offer instead]. Please let us know by [Reply by date] if you would like that.
@@ refund-letter | i-undo | Refund letter | How much and when it comes | client | Refund for [What was bought] | f
We have accepted the return of [What was bought], bill number [Bill number].
₹[Refund amount] will be paid back to [How it will be paid back] by [Refund date].
We are sorry it did not suit you, and we hope to see you again.
@@ second-reminder | i-warn | Second payment reminder | Firmer, and still polite | client | Second reminder: invoice [Invoice number] | f
We wrote to you on [First reminder date] about invoice [Invoice number] for ₹[Amount due]. It was due on [Due date], and we have not been paid.
Please pay by [New date to pay by]. If there is a problem with the bill or the work, tell us now, so that we can settle it.
If you have already paid, please send us the date and the payment number.
@@ final-reminder | i-warn | Final payment reminder | The last one before other steps | client | Final reminder: ₹[Amount due] on invoice [Invoice number] | fL
We have reminded you on [First reminder date] and [Second reminder date] about invoice [Invoice number], dated [Invoice date]. ₹[Amount due] is still unpaid.
Please pay the full amount by [Last date to pay].
If we do not receive it or hear from you by then, we will [What you will do next].
We would much rather settle this with you directly. Please call [Contact name] on [Contact phone].
@@ payment-thanks | i-receipt | Thank you for a payment | Says it arrived | client | Your payment of ₹[Amount paid] | f
We have received ₹[Amount paid] on [Payment date], for invoice [Invoice number]. Thank you.
[Nothing more is due, or what is left]
The receipt is attached.
@@ price-rise | i-up | Prices are going up | Early notice, with the reason | client | New prices from [Start date] | f
From [Start date] the price of [Product or service] will go from ₹[Old price] to ₹[New price].
We have kept it the same since [Date of last change]. We must raise it now because [Reason].
Orders placed before [Start date] will be at the old price. Thank you for being our customer.
@@ customer-lost | i-smile | We miss you | To someone who has stopped buying | client | It has been a while | f
You last bought from us on [Last order date]. We hope you were happy with it.
If something went wrong, we would like to know. Please tell us on [Company phone].
If you would like to come back, [What you offer them] is yours until [Last date of the offer].
@@ feedback-ask | i-star | Asking for a review | After good work | client | How did we do? | f
We finished [What you did for them] on [Finish date]. We hope you are happy with it.
Would you write a few lines about it? It takes two minutes, and it helps others to choose: [Where to write it]
If anything is not right, please tell us first, and we will put it right.
@@ shifted-shop | i-move | We have moved | New address and phone | client | [Company name] has a new address | f
From [Moving date], we are at:
[New address]
Our phone number is [Company phone]. We are open [Opening hours].
It is near [Landmark]. Please change our address in your books, and do come and see us.
@@ closing-business | i-close | Closing the business | What happens to orders and dues | client | [Company name] will close on [Closing date] | f
After [Number of years] years, [Company name] will close on [Closing date].
All orders placed before [Last order date] will be delivered. Anything you have paid for and not received will be returned.
Please send any bill or claim by [Last date for claims].
Thank you for your trust over the years.
@@ festival-greeting | i-star | Festival greetings to customers | Warm, and not selling anything | client | Greetings for [Festival name] | f
On [Festival name], all of us at [Company name] wish you and your family health and happiness.
Thank you for being with us this year.
Our shop will be closed on [Holiday dates], and will open again on [Date we open again].
@@ warranty-reply | i-shield | Answering a warranty claim | Yes or no, and what to do | client | Your warranty claim for [Product] | f
We have your letter about [Product], serial number [Serial number], bought on [Date of purchase].
[What you found when you checked]
We will [What you will do]. Please bring it, or send it, to [Service address] with the bill.
It will take about [Number of days] days.
@@ demo-invite | i-deck | Invitation to see a product | Date, place and how long | client | Come and see [Product or service] | f
We would like to show you [Product or service] on [Demonstration date] at [Time], at [Place].
It takes [How long]. You can try it yourself and ask anything you like.
Please call [Contact name] on [Contact phone] by [Reply by date], so that we can keep a seat for you.
`);

Starts.letters('Suppliers and partners', `
@@ rate-request | i-search | Asking for prices | Same list to each supplier | vendor | Please send your prices for [What you need] | f
We want to buy the following, and would like your best price:
- [First item], [First quantity]
- [Second item], [Second quantity]
- [Third item], [Third quantity]
Please show the taxes, delivery charge, delivery time and payment terms separately. Your prices should reach us by [Last date for prices].
@@ supplier-order | i-write | Order letter | Buys goods on the prices given | vendor | Order for [What you are ordering] | f
Thank you for your quotation number [Quotation number]. Please send us:
- [First item], [First quantity], at ₹[First price]
- [Second item], [Second quantity], at ₹[Second price]
Deliver to [Delivery address] by [Delivery date]. We will pay [When you will pay].
Please confirm this order in writing.
@@ order-cancel | i-close | Cancelling an order | Before it is sent | vendor | Cancelling order [Order number] | f
We placed order [Order number] on [Order date] for [What was ordered]. Please cancel it.
The reason is [Reason].
We paid ₹[Advance amount] in advance. Please return it by [Return by date], and confirm in writing that the order is closed.
@@ damaged-goods | i-warn | Goods came damaged | What was wrong and what you want | vendor | Damaged goods in order [Order number] | f
Your delivery of [Delivery date], challan number [Challan number], reached us with damage:
- [First damaged item and quantity]
- [Second damaged item and quantity]
Photos are attached. We have kept the goods apart for you to see.
Please [Replace them or reduce the bill] by [Date needed by].
@@ short-supply | i-hash | Fewer goods than billed | Counted, with the difference | vendor | Short supply against invoice [Invoice number] | f
Invoice [Invoice number] shows [Quantity billed] of [Item name]. We received [Quantity received]. The difference is [Quantity short].
[Name of who counted] counted them when they came, and your driver signed for it.
Please send the rest by [Date needed by], or give us a credit note for ₹[Credit amount].
@@ late-supplier | i-clock | Supplier is late | Asks for a firm date | vendor | Order [Order number] is late | f
Our order [Order number] was due on [Due date]. It has not come.
This is holding up [What it is holding up].
Please tell us today the date on which it will reach us. If it cannot come by [Last date you can wait], we will have to buy it elsewhere.
@@ credit-request | i-budget | Asking for time to pay | Credit terms with a supplier | vendor | Request for [Number of days] days of credit | f
We have bought from you since [Year started buying], and have always paid on delivery. Our orders are now about ₹[Monthly amount] a month.
We request [Number of days] days of credit on each bill.
You may ask [A supplier who knows you] about how we pay. Our bank details and GST number are attached.
@@ payment-delay | i-clock | We will pay late | Tells them before they ask | vendor | Payment of invoice [Invoice number] | f
Your invoice [Invoice number] for ₹[Amount due] is due on [Due date]. We are sorry that we cannot pay all of it by then, because [Reason].
We will pay ₹[First part amount] on [First payment date], and the rest by [Last payment date].
We value working with you, and thank you for your patience.
@@ vendor-end | i-close | Ending a supplier's contract | With notice, as agreed | vendor | Ending our agreement of [Agreement date] | fL
We are writing to end our agreement of [Agreement date] for [What it is for]. As it asks, we give you [Length of notice] of notice. The last day will be [Last day of the agreement date].
Please finish the work in hand, and send your last bill by [Last bill date].
Please also return [What must be returned].
@@ partnership-idea | i-people | Offering to work together | What each side would do | [Partner name] / [Partner company] | An idea for [Company name] and [Partner company] | f
We [What you do], and you [What they do]. We think we could do more together.
Our idea: [The idea in one or two lines]
We would bring [What you bring]. You would bring [What they bring]. We would share [How it is shared].
Could we meet for half an hour in the week of [Week of the meeting date]?
@@ dealer-apply | i-tag | Asking to be a dealer | Your shop, your area, your sales | [Company applied to] / [Their address] | Request for a dealership in [Your area] | f
We would like to sell your [Products] in [Your area].
We have a shop of [Size of the shop] at [Shop address], and [Number of staff] people. We have sold [What you sell now] since [Year started].
There is no dealer of yours within [Distance]. Please tell us your terms and the deposit you need.
@@ bank-change-vendor | i-shield | Our bank account has changed | With a warning to check by phone | vendor | New bank account for payments to [Company name] | f
From [Start date], please pay us into this account:
- Name: [Account name]
- Bank and branch: [Bank and branch]
- Account number: [Account number]
- IFSC: [IFSC code]
Before you change it, please call [Contact name] on a number you already have for us, and check. Please do this whenever a letter or a mail asks you to change an account.
`);

Starts.letters('Bank and loans', `
@@ new-passbook | i-book | New passbook | Lost, full or torn | bank | New passbook for account [Account number]
I have a [Savings or current] account in your branch, number [Account number].
My passbook is [Lost, full or torn]. Please give me a new one with all entries up to date.
A copy of my identity proof is attached.
@@ account-transfer | i-move | Move account to another branch | When you have moved house | bank | Moving account [Account number] to [New branch]
I have moved to [New address]. Please move my account, number [Account number], to your [New branch] branch.
Please move my standing instructions and linked deposits too, and tell me if the IFSC for my salary will change.
My passbook, cheque book and new address proof are attached.
@@ card-new | i-id | New ATM card | For an account without one, or a worn card | bank | ATM card for account [Account number]
Please give me an ATM card for my account, number [Account number].
[I have never had one, or what is wrong with the old one]
Please send it to the address you have for me, and tell me the charge for a year.
@@ card-dispute | i-warn | A payment I did not make | On a card or an account | bank | Payment I did not make on [Payment date]
On [Payment date], ₹[Amount taken] was taken from my [Card or account], ending in [Last four digits], for [What the statement says]. I did not make or allow this payment.
I still have the card with me, and I have not shared my PIN or OTP with anyone.
I reported it by phone on [Date you called]. The complaint number is [Complaint number].
Please block the card, look into it, and put the money back.
@@ atm-no-cash | i-minus | ATM gave no cash | Money cut, nothing came out | bank | Cash not received from an ATM on [Payment date]
On [Payment date] at [Time], I tried to take ₹[Amount not received] from the ATM at [ATM place]. The money was cut from account [Account number], but no cash came out.
The slip or message is attached. The number on it is [Transaction number].
Please check the machine and return the money to my account.
@@ charges-query | i-search | Bank charges I do not understand | Asks what they are for | bank | Charges on account [Account number]
My statement for [Month] shows these charges:
- ₹[First charge amount] on [First charge date]
- ₹[Second charge amount] on [Second charge date]
I was not told about them. Please tell me what each is for, and return any that was taken by mistake.
@@ account-reopen | i-undo | Start a sleeping account again | Not used for a long time | bank | Making account [Account number] active again
My account, number [Account number], has not been used since [Date last used] and is now marked inactive.
Please make it active. I will [Deposit or withdraw] a small amount to start it.
My identity and address proofs are attached.
@@ joint-account | i-people | Add a joint holder | Husband, wife, parent or child | bank | Adding a name to account [Account number]
Please add [New holder name], who is my [Relation], as a joint holder of my account, number [Account number].
Either of us should be able to use the account alone.
Our photos, identity proofs and signatures are attached. We can both come to the branch.
@@ fd-break | i-budget | Close a fixed deposit early | Before the date it was made for | bank | Closing fixed deposit [Deposit number]
I have a fixed deposit, number [Deposit number], of ₹[Deposit amount], due on [Due date].
I need the money now for [What it is needed for]. Please close it and put the money in my account, number [Account number].
Please tell me how much interest I will lose.
@@ fd-renew | i-convert | Renew a fixed deposit | For more months or years | bank | Renewing fixed deposit [Deposit number]
My fixed deposit, number [Deposit number], of ₹[Deposit amount], is due on [Due date].
Please renew it for [How long], [With or without the interest]. My nominee stays the same: [Nominee name].
The deposit receipt is attached.
@@ loan-reduce-emi | i-down | Make loan payments smaller | Longer time or lower interest | bank | Request to change my loan [Loan account number]
I have a [Kind of loan] loan, number [Loan account number]. I pay ₹[Present monthly amount] a month.
[What has changed]
I request you to bring it down to ₹[Monthly amount you can pay], by giving me more time or a lower rate.
I have never missed a payment and do not want to. My salary slips are attached.
@@ loan-skip | i-clock | Time for a loan payment | A hard month | bank | Request for more time on loan [Loan account number]
I cannot pay the instalment of ₹[Instalment amount] on my loan, number [Loan account number], due on [Due date].
The reason is [Reason].
I will pay it by [New date to pay by]. Please do not add a penalty if you can help it, and tell me how this will affect my credit record.
@@ loan-prepay | i-check | Pay off a loan early | Asks for the exact sum | bank | Closing loan [Loan account number] early
I want to pay off my [Kind of loan] loan, number [Loan account number], on [Date you will pay].
Please give me in writing the full amount to pay on that day, with any charge shown separately.
Please also tell me when I will get back my property papers and the letter that nothing is due.
@@ loan-papers | i-shield | Return my property papers | After the loan is paid | bank | Property papers for loan [Loan account number]
I paid off my loan, number [Loan account number], on [Date it was paid off]. You have not returned my property papers.
Please give me:
- The papers I had left with you
- The letter that nothing is due
- Proof that your charge on the property is removed
Please tell me the date on which I can collect them.
@@ guarantor-release | i-user | Stop being a guarantor | Asks to be let off someone's loan | bank | My guarantee for loan [Loan account number]
I am a guarantor for the loan of [Borrower name], number [Loan account number].
I request you to release me from it, because [Reason].
[Someone who will take your place, if there is one]
Please tell me how much of the loan is left, and what must be done.
@@ cheque-bounce | i-warn | Your cheque came back | Asks for the money again | [Name of who gave the cheque] / [Their address] | Your cheque number [Cheque number] was returned | L
You gave me a cheque, number [Cheque number], dated [Cheque date], for ₹[Cheque amount], on [Bank name]. The bank returned it on [Return date] with the reason: [Reason on the bank memo].
It was for [What it was for].
Please pay me ₹[Cheque amount] by [Date to pay by].
The bank's note is attached. The law sets time limits for a returned cheque, so I may have to see a lawyer soon.
@@ deceased-account | i-user | Account of someone who has died | For the nominee or family | bank | Account of [Name of the person who died]
My [Relation], [Name of the person who died], died on [Date of death]. They had an account in your branch, number [Account number].
I am the [Nominee or legal heir]. Please tell me what is needed to close the account and pay the money.
The death certificate and my identity proof are attached.
@@ locker-request | i-lock | Asking for a locker | Size and how you will pay | bank | Request for a safe deposit locker
I have an account in your branch, number [Account number], since [Year opened].
Please give me a [Small, medium or large] locker. If none is free, please put me on the waiting list and tell me my number on it.
Please also tell me the rent for a year and the rules.
`);

Starts.letters('Insurance, tax and provident fund', `
@@ policy-cancel | i-close | Cancel an insurance policy | In the first days, or later | The Branch Manager / [Insurance company] / [Their address] | Cancelling policy [Policy number]
I have a [Kind of insurance] policy with you, number [Policy number]. I received it on [Date you received it].
Please cancel it. The reason is [Reason].
Please pay back what is due into my account, number [Account number], and tell me how you worked it out.
@@ claim-rejected | i-warn | Claim was refused | Asks them to look again | The Grievance Officer / [Insurance company] / [Their address] | Please look again at claim [Claim number]
You refused my claim, number [Claim number], on policy [Policy number], in your letter of [Date of their letter]. You said: [Reason they gave]
I do not agree, because [Why you do not agree].
Please look at it again. These papers are attached: [Papers attached]
If I do not have an answer in [Number of days] days, I will take it to the ombudsman.
@@ policy-address | i-move | Change address on a policy | So that letters reach you | The Branch Manager / [Insurance company] / [Their address] | New address for policy [Policy number]
Please change my address on policy [Policy number].
Old address: [Old address]
New address: [New address]
A proof of the new address is attached. My phone number and email are the same.
@@ health-claim | i-form | Hospital bill claim | Money back after treatment | ins | Claim for treatment from [Admission date] to [Discharge date]
[Patient name], who is covered by policy [Policy number], was treated at [Hospital name] from [Admission date] to [Discharge date] for [Illness or injury].
The bill was ₹[Total bill amount]. I have paid it and request you to pay it back.
Attached:
- The claim form
- The bills and receipts
- The discharge summary and test reports
Please pay into the account on the cancelled cheque.
@@ vehicle-claim | i-warn | Vehicle accident claim | When, where and what was damaged | ins | Accident of vehicle [Vehicle number] on [Accident date]
My [Kind of vehicle], number [Vehicle number], covered by policy [Policy number], was in an accident on [Accident date] at [Time], at [Accident place].
[What happened]
[Name of the driver] was driving. The damage is: [What was damaged]
The vehicle is now at [Garage name and address]. Please send someone to look at it before it is repaired.
@@ life-claim | i-user | Claim on a life policy | For the nominee | ins | Claim on policy [Policy number] of [Name of the person who died]
[Name of the person who died], who had policy [Policy number] with you, died on [Date of death] of [Cause of death].
I am the nominee, and their [Relation]. Please pay me what is due.
The policy, the death certificate, my identity proof and a cancelled cheque are attached. Please tell me if you need anything else.
@@ pf-withdraw | i-budget | Provident fund withdrawal | Asks the employer to help it along | hr | My provident fund, UAN [UAN number]
I left [Company name] on [Last working day]. My UAN is [UAN number].
I have asked to withdraw my provident fund. It is waiting because [What is holding it up].
Please correct or approve it at your end by [Date needed by]. My last salary slip is attached.
@@ pf-transfer | i-move | Provident fund transfer | From an old job to a new one | hr | Moving my provident fund to [New company name]
I worked at [Company name] until [Last working day], and I now work at [New company name]. My UAN is [UAN number].
Please approve the transfer of my provident fund from the old account to the new one.
My date of leaving is not shown correctly. It should be [Last working day].
@@ tax-notice-reply | i-write | Answering a tax notice | Point by point, papers attached | The Assessing Officer / [Tax office] | Answer to notice [Notice number], dated [Notice date] | L
I have your notice number [Notice number], dated [Notice date], for the year [Assessment year]. My PAN is [PAN number].
You asked about [What they asked about].
My answer: [Your answer]
Copies of these papers are attached: [Papers attached]
I request a hearing if anything is still not clear.
@@ form16-request | i-receipt | Asking for Form 16 | To file your tax return | hr | Form 16 for the year [Financial year]
Please send me my Form 16 for [Financial year]. I need it to file my tax return before [Last date to file].
My PAN is [PAN number], and my employee number was [Employee number].
Please send it to [Your email].
`);
