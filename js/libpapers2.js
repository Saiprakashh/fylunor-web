/* Fylunor — two hundred more templates, part two: people at work, school,
 * certificates, cards, signs, agreements, registers and labels.
 * How they are written is at the top of js/libpapers.js.
 */
Starts.papers('People at work', `
@@ job-advert | i-speaker | Job advert | To print or post
T We are looking for a [Job title]
S [Company name] · [Place of work]
# The work
-
# You
-
# We offer
-
~ Pay = ₹[Salary amount] a month; Hours; Start = [Start date]
!key Write to [Company email] or call [Company phone] before [Last date to apply].
@@ job-description | i-user | Job description, in detail | What the job is, in plain words
T [Job title]
~ Department; Works for = [Manager name]; Place = [Place of work]; Leads
# Why we have this job
[Why this job exists]
# What you will do
1.
1.
1.
1.
# What you need
-
# How we will know you do it well
-
@@ staff-record | i-id | Employee record | One page for each person
T [Employee name]
~ Employee number; Post = [Job title]; Department; Joined = [Joining date]; Date of birth = [Date of birth]; Blood group; Phone = [Employee phone]; Email
Address: [Employee address]
# In an emergency
= Name, Relation, Phone | 2 | w 40 28 32
# Papers seen
[] Identity
[] Address
[] Certificates
[] Bank details
[] Photo
!note Keep this locked. It holds private details.
@@ duty-roster | i-convert | Duty roster | Who works when | land
S [Department] · Week of [Week start date]
= Name, Mon, Tue, Wed, Thu, Fri, Sat, Sun | 10 | w 23 11 11 11 11 11 11 11
M is morning, E is evening, N is night, O is off.
@@ timesheet | i-clock | Time sheet | In, out and hours
S [Employee name] · [Month and year]
= Date, In, Out, Break, Hours, Work | 16 | w 16 13 13 13 13 32 | sum 5
^ Employee; Manager
@@ leave-card | i-turnpage | Leave record | Taken and left
T Leave of [Employee name]
S [Year]
~ Holidays allowed; Sick leave allowed; Brought from last year
= From, To, Days, Kind, Left | 12 | w 22 22 14 24 18 | sum 3
@@ interview-questions | i-comment | Interview questions | Ask everyone the same
T Interview: [Job title]
S [Candidate name] · [Interview date]
# Tell me about a day at your last job.
_ 2
# What did you do when something went wrong?
_ 2
# Which part of this job will be hard for you?
_ 2
# How do you like to be told about a mistake?
_ 2
# What do you want to ask us?
_ 2
!note Do not ask about marriage, children, religion, caste or illness.
@@ warning-notes | i-warn | Notes of a talk with an employee | Said, agreed, date to look again
~ Employee = [Employee name]; Date = [Date]; Talk led by = [Your name]
# What the talk was about
[What it was about]
# What the employee said
[What the employee said]
# What we agreed
= What, By when | 3 | w 72 28
We will talk again on [Next talk date].
^ Employee; Manager
@@ training-plan | i-book | Training plan | For one person or a team
T Training plan: [Name or team]
S [Period]
= To learn, How, With whom, By when, Done | 8 | w 28 24 20 16 12
@@ employee-month | i-star | Employee of the month poster | For the notice board | frame
gap 177
: 15 [Company name]
:c 34 Employee of the month
: 18 [Month and year]
gap 20
? Photo
gap 10
:b 32 [Employee name]
: 15 [Job title]
gap 10
: 16 [What they did that was special]
@@ holiday-list | i-star | Holiday list | A year of days off
T Holidays in [Year]
S [Company or school name]
= Date, Day, Holiday | 16 | w 24 22 54
@@ exit-form | i-share | Leaving form | Signed by each department
T Clearance of [Employee name]
S Last day: [Last working day]
= Department, To return or settle, Done, Signature | Manager; Computers; Stores; Library; Accounts; Security; Personnel | w 22 38 14 26
^ Employee; Personnel
`);

Starts.papers('For teachers', `
@@ lesson-page | i-write | Lesson plan, one page | Aim, steps and homework
T [Lesson name]
~ Class = [Class]; Subject; Date = [Date]; Minutes
!key By the end, children can [What children can do at the end].
# I need
-
= Minutes, Teacher, Children | Start; New idea; Practice; Check; End | w 18 41 41
# For those who find it hard
-
# For those who finish early
-
Homework: [Homework]
@@ unit-plan | i-book | Unit plan | Four weeks of lessons
T [Unit name]
S [Subject] · Class [Class]
= Week, Topic, Activities, Check | 4 | w 14 26 38 22
# Big question
[Big question]
# Books and things
-
@@ year-lessons | i-chart | Yearly teaching plan | Month by month
S [Subject] · Class [Class] · [School year]
= Month, Chapters, Lessons, Tests | April; May; June; July; August; September; October; November; December; January; February; March | w 20 44 14 22 | sum 3
@@ mark-sheet | i-hash | Mark sheet | A class and its tests
S [Subject] · Class [Class]
= No, Name, Test 1, Test 2, Test 3, Total | 20 | w 8 36 14 14 14 14
@@ question-page | i-write | Question paper, short | Marks beside each question
: 13 [School name]
T [Exam name]
~ Class = [Class]; Subject; Time; Marks
# A. Choose the right answer
1.
1.
1.
# B. Fill in the blanks
1. ____________________
1. ____________________
1. ____________________
# C. Answer in one or two lines
1.
_ 2
1.
_ 2
# D. Answer in detail
1.
_ 5
@@ match-page | i-link | Match the pairs worksheet | Two columns and a line
T Match the pairs
S Name ____________________ Class ________
= , Left, , Right | 1; 2; 3; 4; 5; 6; 7; 8 | w 8 40 12 40
Write the right letter in the empty column.
@@ spelling-test | i-type | Spelling test | Twenty words
T Spelling test
S Name ____________________ Date ____________
= No, Word, Right word | 1; 2; 3; 4; 5; 6; 7; 8; 9; 10; 11; 12; 13; 14; 15; 16; 17; 18; 19; 20 | w 10 45 45
@@ maths-page | i-equation | Maths practice page | Space to work it out
T Maths practice
S Name ____________________ Date ____________
= Question, Working, Answer | 8 | w 30 48 22
~ Right; Out of
@@ handwriting-page | i-pencil | Handwriting page | Lines to copy on
T My best writing
S Name ____________________ Date ____________
Copy this: [Sentence to copy]
_ 14
@@ reading-log | i-book | Reading log | Book, pages and a star
T What I have read
S [Student name]
= Date, Book, Pages, Did I like it? | 14 | w 16 44 14 26 | sum 3
@@ seating-chart | i-grip | Seating plan | A class or a hall | land
S Class [Class] · [Room or hall]
: 13 Front
= , , , , , | 6 | w 17 17 17 17 16 16
@@ class-list | i-people | Class list | Names and parents' phones
S Class [Class] · [School year]
= No, Name, Parent, Phone | 22 | w 8 36 30 26
!note Do not share this list outside the school.
@@ homework-diary | i-todo | Homework diary | One week
S Week of [Week start date]
= Day, Subject, Homework, Done, Signed | Monday; Tuesday; Wednesday; Thursday; Friday; Saturday | w 18 18 38 12 14
@@ behaviour-chart | i-smile | Behaviour chart | Kind words, small steps
T [Student name]: this week
= I will, Mon, Tue, Wed, Thu, Fri | 5 | w 45 11 11 11 11 11
# Teacher's kind word
_ 1
# From home
_ 1
@@ permission-slip | i-check | Permission slip | Cut, sign and return
T [Trip or event name]
S [Trip date]
Dear parents, class [Class] is going to [Place to visit]. We leave at [Leaving time] and are back at [Return time]. The cost is ₹[Cost amount].
Please return the part below by [Return by date].
hr
I allow my child ____________________ of class ________ to go.
Phone on that day: ____________________
Allergies or medicines: ____________________
^ Parent
@@ rubric | i-chart | Marking guide | What each mark means
T Marking guide: [Name of the task]
= , 4 Excellent, 3 Good, 2 Fair, 1 Needs help | Ideas; Order; Language; Neatness | w 16 21 21 21 21
~ Name; Total; Teacher
@@ class-rules | i-board | Class rules poster | Five, in kind words | frame
gap 245
:c 40 Our class
1.
1.
1.
1.
1.
gap 20
: 16 Class [Class] and [Teacher name]
@@ exam-timetable | i-clock | Exam timetable, by date | Date, subject and time
T [Exam name]: timetable
S [School name] · Class [Class]
= Date, Day, Subject, Time | 8 | w 20 18 38 24
!tip Come 20 minutes early. Bring your own pen, scale and water.
`);

Starts.papers('Study and writing', `
@@ cornell | i-write | Notes page with a side column | Questions left, notes right, summary below
T [Topic]
S [Subject] · [Date]
= Questions and words, Notes | 1 | w 30 70 | h 24
# In short
_ 3
@@ essay-plan | i-list | Essay plan | Idea, three points, end
T [Essay title]
# My one main idea
[Your main idea]
= Part, Point, Example or fact | Beginning; First point; Second point; Third point; The other side; End | w 20 40 40
# Books and pages I used
-
@@ essay-page | i-doc | Essay with parts | The usual order, ready to write in
T [Essay title]
S [Your name] · [Date]
[Start with a question, a fact or a small story]
# [First point]
[First point in detail]
# [Second point]
[Second point in detail]
# [Third point]
[Third point in detail]
# To end
[Say your main idea again, in new words]
@@ story-plan | i-book | Story plan | Who, where, trouble and end
T [Story title]
~ Main person; Lives in; Wants; Afraid of
# The beginning
[The beginning]
# The trouble
[The trouble]
# It gets worse
[It gets worse]
# The turning point
[The turning point]
# The end
[The end]
@@ character-page | i-user | Character page | Know them before you write them
T [Character name]
~ Age; Looks; Work; Lives with; Always carries; Often says
# Wants more than anything
[What they want]
# Would never
[What they would never do]
# A secret
[A secret]
# How they change
[How they change]
@@ play-script | i-speaker | Play script | Scenes, names and what they do
T [Play title]
S By [Your name]
~ People in it; Place = [Place of the scene]; Time
# Scene 1
[What we see when the curtain opens]
[First character]: [First line]
[Second character]: [Second line]
[What they do]
# Scene 2
[What we see now]
@@ blog-page | i-link | Blog article plan | Title, points and what to do next
T [Article title]
S By [Your name] · [Date]
[The reader's problem, in two lines]
# [First heading]
[First part]
# [Second heading]
[Second part]
# [Third heading]
[Third part]
!key [What the reader should do now]
@@ video-script | i-camera | Video script | What we see beside what we hear
T [Video title]
~ Length; For whom; Place
= Seconds, We see, We hear | 10 | w 14 43 43
# At the end, ask people to
[What people should do]
@@ podcast-plan | i-speaker | Podcast plan | Minutes, questions and links
T [Episode title]
S [Date] · with [Guest name]
= Minutes, What | Hello; Who is the guest; First question; Second question; Third question; Goodbye | w 30 70
# Links to tell people
-
@@ mind-map-page | i-shapes | Ideas around one word | Nine boxes
T Ideas
= , , | 1 | w 33 34 33
:c 26 [The main word]
= , , | 1 | w 33 34 33
# The three best
1.
1.
1.
@@ quote-page | i-comment | Page for one thought | To frame or to share | land, frame
gap 239
:c 34 “[The words]”
gap 16
: 16 [Who said it]
@@ dictation | i-type | New words page | Word, meaning and my sentence
T New words
S [Language or subject] · [Date]
= Word, Meaning, My sentence | 12 | w 24 30 46
`);

Starts.papers('Certificates', `
@@ cert-appreciation | i-star | Certificate of thanks | For help and good work | land, frame
gap 110
: 14 [Name of your group]
:c 42 Certificate of appreciation
: 15 With thanks to
:b 34 [Name of the person]
: 15 for [What they did]
gap 30
^ [Signed by]; [Date]
@@ cert-completion | i-check | Course certificate, wide | For a course | land, frame
gap 110
: 14 [School or company name]
:c 42 Certificate of completion
: 15 This is to say that
:b 34 [Name of the person]
: 15 has completed [Course name], [Number of hours] hours, on [Finish date].
gap 30
^ Trainer; Head
@@ cert-winner | i-star | Winner's certificate | First, second or third | land, frame
gap 64
: 14 [Event name] · [Event date]
:c 54 [First, second or third] prize
: 15 goes to
:b 34 [Name of the winner]
: 15 in [Competition name]
gap 30
^ Judge; Organiser
@@ cert-attendance | i-todo | Perfect attendance certificate | Not one day missed | land, frame
gap 125
: 14 [School name]
:c 38 Never missed a day
:b 34 [Student name]
: 15 of class [Class] came to school every day in [Term or year].
gap 30
^ Class teacher; Head
@@ cert-sports | i-star | Sports certificate | Event and result | land, frame
gap 123
: 14 [School or club name]
:c 42 Sports certificate
:b 34 [Name of the person]
: 15 won [Place won] in [Sport or event], [Result], on [Event date].
gap 30
^ Coach; Head
@@ cert-kids | i-smile | Certificate for a small child | Bright and simple | land, frame
gap 122
:c 50 Well done!
:b 38 [Child name]
: 18 can now [What the child can do now].
gap 10
: 34 ★ ★ ★ ★ ★
gap 20
: 14 [Signed by] · [Date]
@@ cert-volunteer | i-people | Volunteer certificate | Hours given | land, frame
gap 124
: 14 [Name of your group]
:c 40 Volunteer certificate
:b 34 [Name of the person]
: 15 gave [Number of hours] hours to [What they helped with], from [Start date] to [End date].
gap 30
^ Coordinator; President
@@ cert-intern | i-user | Internship certificate, designed | With dates and department | land, frame
gap 111
: 14 [Company name]
:c 40 Internship certificate
:b 34 [Name of the person]
: 15 worked with us as an intern in [Department], from [Start date] to [End date].
: 15 We were happy with the work and wish them well.
gap 30
^ Guide; Head
@@ cert-long-service | i-clock | Long service certificate | Years with a company | land, frame
gap 118
: 14 [Company name]
:c 44 [Number of years] years
:b 34 [Employee name]
: 15 Thank you for every one of them.
gap 40
^ [Signed by]; [Date]
@@ cert-guest | i-star | Certificate for a chief guest | Thanks for coming | land, frame
gap 120
: 14 [Name of your group]
:c 40 With our thanks
:b 34 [Guest name]
: 15 was our guest of honour at [Event name] on [Event date].
gap 40
^ [Signed by]; Secretary
@@ cert-speech | i-speaker | Certificate for a speaker or artist | For a school or a club | land, frame
gap 120
: 14 [Event name]
:c 40 Certificate of participation
:b 34 [Name of the person]
: 15 took part in [What they took part in] on [Event date].
gap 40
^ Teacher in charge; Head
@@ cert-reading | i-book | Reading certificate | Books read | land, frame
gap 98
:c 44 Star reader
:b 36 [Child name]
: 17 read [Number of books] books in [Period].
gap 10
: 30 ★ ★ ★
gap 30
^ Librarian; Parent
@@ cert-gift | i-tag | Certificate for a gift | A tree, a book or a donation | land, frame
gap 164
:c 40 A gift in your name
:b 32 [Name of the person]
: 16 [What was given] was given to [Who received it], from [Name of who gives it].
gap 30
: 14 [Date]
`);

Starts.papers('Cards and invitations', `
@@ card-birthday | i-star | Child’s birthday card | With date, time and place | frame
gap 245
: 16 You are invited to
:c 46 [Name of the child]’s birthday
gap 10
:b 22 [Party date], [Party time]
: 16 [Party place]
gap 30
: 16 Cake, games and lots of noise.
: 14 Please tell [Contact name] on [Contact phone] by [Reply by date].
@@ card-wedding | i-star | Wedding card, two families | Two names and two families | frame
gap 150
: 14 With the blessings of our elders
gap 20
:c 48 [First name of the couple]
: 20 and
:c 48 [Second name of the couple]
gap 20
: 15 invite you to their wedding
:b 20 [Wedding date], [Wedding time]
: 15 [Wedding place]
gap 30
: 13 Dinner follows. Your being there is the best gift.
: 13 [Names of the families]
@@ card-savedate | i-clock | Save the date | Sent before the real card | land, frame
gap 194
: 15 Please keep this day for us
:c 56 [Wedding date]
:b 26 [Names of the couple]
: 15 The card will follow.
@@ card-reception | i-smile | Reception invitation | Dinner after the wedding | frame
gap 245
: 15 [Names of the parents]
: 15 invite you to a dinner for
:c 40 [Names of the couple]
gap 16
:b 20 [Reception date], from [Reception time]
: 15 [Reception place]
@@ card-housewarming | i-home | New home invitation | New home, open door | frame
gap 245
:c 46 We have a new home
gap 10
: 16 Come and see it with us.
:b 22 [Event date], [Event time]
: 16 [Your address]
gap 20
: 14 [Your family name] · [Your phone]
@@ card-naming | i-smile | Naming ceremony invitation | For a new baby | frame
gap 245
: 16 Our little one is getting a name
:c 40 Please come and bless our baby
gap 14
:b 20 [Event date], [Event time]
: 16 [Event place]
gap 20
: 15 [Mother name] and [Father name]
@@ card-retirement | i-star | Retirement party invitation | Years of work, one evening | frame
gap 245
: 16 After [Number of years] years
:c 42 [Name of the person] is retiring
gap 14
: 16 Join us to say thank you.
:b 20 [Event date], [Event time]
: 16 [Event place]
@@ card-anniversary | i-star | Anniversary invitation | Years together | frame
gap 245
:c 60 [Number of years] years
: 18 together
:b 28 [Names of the couple]
gap 16
: 16 Celebrate with us on [Event date] at [Event time]
: 16 [Event place]
@@ card-puja | i-tag | Prayer invitation | Puja, prayer or reading | frame
gap 245
: 16 With devotion we invite you to
:c 40 [Name of the prayer]
gap 14
:b 20 [Event date], [Event time]
: 16 [Event place]
gap 16
: 15 A blessed meal follows.
: 14 [Your family name]
@@ card-school-day | i-board | School day invitation | For parents | frame
gap 245
: 15 [School name]
:c 44 Annual day
: 16 Your children have worked hard for this evening.
gap 14
:b 20 [Event date], [Event time]
: 16 [Event place]
gap 16
: 14 Chief guest: [Guest name]
: 14 Please be seated ten minutes early.
@@ card-opening | i-home | Shop opening invitation | Ribbon, tea and an offer | frame
gap 245
: 16 We are opening!
:c 46 [Company name]
gap 14
:b 20 [Event date], [Event time]
: 16 [Shop address]
gap 16
: 15 [Your opening offer]
: 14 [Company phone]
@@ card-thanks | i-smile | Thank-you card | For any kindness | land, frame
gap 200
:c 52 Thank you
gap 10
: 18 for [What you thank them for]
gap 20
: 16 [Your name]
@@ card-getwell | i-smile | Get well card | Short and warm | land, frame
gap 204
:c 46 Get well soon
gap 10
: 18 [Something kind to say]
gap 20
: 16 From all of us, [Your name]
@@ card-festival | i-star | Festival wishes card | Any festival | land, frame
gap 194
:c 50 Happy [Festival name]
gap 10
: 18 May your home be full of light, good food and people you love.
gap 20
:b 18 [Your family name]
@@ card-menu | i-smile | Menu card | For a dinner or a wedding | frame
gap 180
:c 40 Menu
: 14 [Event name]
gap 14
:b 18 To begin
: 16 [First dish]
gap 8
:b 18 Main meal
: 16 [Second dish]
: 16 [Third dish]
: 16 [Fourth dish]
gap 8
:b 18 Sweet
: 16 [Sweet dish]
gap 8
:b 18 To drink
: 16 [Drinks]
@@ card-program | i-list | Programme card | What happens and when | frame
gap 184
:c 36 [Event name]
: 15 [Event date] · [Event place]
gap 14
= Time, Programme | 9 | w 25 75
gap 10
: 14 Thank you for being with us.
`);

Starts.papers('Signs, posters and notices', `
@@ poster-event | i-board | Event poster | What, when, where in big words | frame
gap 229
: 18 [Name of your group] presents
:c 60 [Event name]
gap 10
:b 28 [Event date]
:b 22 [Event time]
: 20 [Event place]
gap 24
: 18 [One line that makes people come]
gap 20
: 16 [Contact name] · [Contact phone]
@@ poster-sale | i-tag | Sale poster | One big number | frame
gap 204
:b 24 [Company name]
:c 90 [Percent]% off
: 22 on [What is on sale]
gap 16
:b 22 [Start date] to [End date]
: 16 [Shop address] · [Company phone]
@@ poster-lost-pet | i-search | Lost pet poster | Photo, name and phone | frame
gap 150
:c 60 LOST
? Photo of your pet
:b 30 [Pet name]
: 18 [What the pet looks like]
: 18 Last seen on [Date last seen] at [Place last seen]
gap 10
:b 28 Call [Your phone]
: 14 Please do not run after them. Call us.
@@ poster-torent | i-home | House to rent | For a gate or a shop window | frame
gap 222
:c 60 TO RENT
:b 26 [Kind of house]
: 20 [Area or address]
gap 10
:b 34 ₹[Rent amount] a month
: 18 Free from [Free from date]
gap 20
:b 28 [Your phone]
: 14 [Conditions, if any]
@@ poster-forsale | i-tag | For sale | Car, bicycle or furniture | frame
gap 163
:c 60 FOR SALE
? Photo
:b 28 [What is for sale]
: 18 [Age and state]
:b 34 ₹[Selling price]
gap 10
:b 26 [Your phone]
@@ poster-hiring | i-people | Staff wanted | For a shop window | frame
gap 245
:c 54 Staff wanted
:b 28 [Job title]
: 20 [Working hours]
: 20 ₹[Salary amount] a month
gap 20
: 20 Ask inside, or call
:b 28 [Company phone]
@@ poster-tuition | i-book | Tuition poster | With phone strips to tear off | frame
gap 188
:c 50 Tuition
:b 26 [Subjects taught]
: 20 Class [Classes taught]
: 18 [Your experience]
: 18 [Place and time]
gap 20
:b 30 [Your phone]
gap 20
= Tuition, Tuition, Tuition, Tuition, Tuition | 1 | w 20 20 20 20 20
@@ sign-no-smoking | i-warn | No smoking sign | One line, very large | land, frame
gap 218
:c 72 No smoking
gap 10
: 24 Thank you for keeping the air clean.
@@ sign-silence | i-quiet | Silence sign | Library, exam or hospital | land, frame
gap 218
:c 72 Silence, please
gap 10
: 24 [Reason for silence]
@@ sign-wet-floor | i-warn | Wet floor sign | Take care | land, frame
gap 210
:c 72 Wet floor
gap 10
: 28 Please walk slowly
@@ sign-out-of-order | i-close | Out of order sign | Lift, tap or machine | land, frame
gap 201
:c 64 Out of order
gap 10
: 24 It should work again on [Repair date].
: 20 Please use [What to use instead].
@@ sign-parking | i-move | Parking sign | For whom, and until when | land, frame
gap 184
:c 72 P
:b 34 Only for [Who may park here]
gap 10
: 20 Other vehicles will be moved. [Contact phone]
@@ sign-private | i-lock | Private sign | Staff or family only | land, frame
gap 217
:c 72 Private
gap 10
: 26 [Who may come in] only
@@ sign-arrow | i-move | Way to go sign | Office, toilet or hall | land, frame
gap 168
:b 60 [Place to go to]
:c 110 →
@@ sign-wash | i-sparkle | Wash your hands | Five steps | frame
gap 245
:c 44 Wash your hands
gap 10
1. Wet them.
1. Take soap.
1. Rub for 20 seconds, also between the fingers.
1. Rinse well.
1. Dry with a clean towel.
gap 20
: 18 Before you eat. After the toilet. When you come home.
@@ notice-water | i-bucket | No water or power notice | Day, hours and why | frame
gap 219
:c 44 No [Water or electricity]
gap 10
:b 28 [Date of the cut]
:b 24 [Start time] to [End time]
gap 10
: 20 because of [Reason]
gap 20
: 18 Please store what you need. We are sorry for the trouble.
: 16 [Signed by]
@@ notice-found | i-search | Found notice | Something waits for its owner | frame
gap 245
:c 54 Found
: 24 [What was found]
: 20 on [Date it was found], at [Where it was found]
gap 20
: 20 Is it yours? Tell us what only you would know.
:b 26 [Contact phone]
@@ notice-obituary | i-doc | Death and prayer notice | Quiet, with photo | frame
gap 151
? Photo
gap 10
:b 34 [Name of the person who died]
: 18 [Date of birth] to [Date of death]
gap 14
: 17 With deep sorrow we tell you that [Name of the person who died] has left us.
: 17 Prayers are on [Prayer date] at [Prayer time], [Prayer place].
gap 20
: 16 [Names of the family]
`);

Starts.papers('Agreements', `
@@ loan-friends | i-budget | Loan between friends | Sum, dates and both signatures | L
T Loan agreement
On [Agreement date], [Name of who lends] (“the lender”) and [Name of who borrows] (“the borrower”) agree:
1. The lender gives the borrower ₹[Loan amount] (₹[Loan amount in words]).
1. The borrower pays it back like this: [How it will be paid back].
1. The whole sum is paid by [Last payment date].
1. Interest: [Interest, or none].
1. If a payment is late, the borrower tells the lender before the day.
= Date, Paid (₹), Left (₹), Signature | 6 | w 24 24 24 28 | sum 2
^ Lender; Borrower; Witness
@@ roommate | i-home | Agreement between flatmates | Rent, food, guests and cleaning | L
T Living together
We live at [Flat or house number] from [Start date]: [Names of all flatmates].
= , Who, How much (₹), Due | Rent; Electricity; Water; Internet; Food; Cook or cleaner | w 25 30 23 22 | sum 3
# We agree
1. Guests stay for [Number of nights] nights at most.
1. It is quiet after [Quiet time].
1. Cleaning: [Who cleans what]
1. Whoever moves out says so [Number of days] days before.
^ ; ;
@@ service-agreement | i-tools | Agreement for a service | Cleaning, repairs, teaching or care | L
T Service agreement
Between [Customer name] and [Name of who does the work], from [Start date].
1. The work: [Work to be done]
1. Days and hours: [Days and hours]
1. Pay: ₹[Payment amount], on [Payment day].
1. Material is paid for by [Who pays for the material].
1. If the work is not good, it is done again at no charge within [Number of days] days.
1. Either side can end this by writing [Notice days] days before.
^ Customer; Who does the work
@@ photo-agreement | i-camera | Photographer's agreement | Hours, pictures and payment | L
T Photo agreement
Between [Customer name] and [Photographer name], for [Event name] on [Event date].
~ From; Until; Place = [Event place]; Pictures to be given; Ready by
1. The price is ₹[Total price]. ₹[Advance amount] is paid now and the rest on [Last payment date].
1. The customer may print and share the pictures.
1. The photographer [May or may not] show them in public.
1. If the event is cancelled before [Last date to cancel], the advance [Is or is not] returned.
^ Customer; Photographer
@@ venue-agreement | i-board | Hall or venue agreement | Deposit, hours and damage | L
T Hire of [Hall name]
Between [Owner name] and [Name of who hires], for [Event name] on [Event date], [Start time] to [End time].
1. The rent is ₹[Rent amount]. The deposit is ₹[Deposit amount], returned within [Number of days] days.
1. At most [Number of guests] guests.
1. Sound stops at [Time the sound stops].
1. The person who hires pays for damage and leaves the hall clean.
1. If it is cancelled before [Last date to cancel], [Part returned] is returned.
^ Owner; Who hires
@@ freelance-agreement | i-user | Freelancer's agreement | Work, changes and who owns it | L
T Agreement for [Project name]
Between [Customer name] and [Your name], [Date].
# The work
[Work to be done]
# Dates and money
= Part, Ready by, Amount (₹) | 3 | w 46 27 27 | sum 3
# Rules
1. [Number of changes] rounds of changes are included. More cost ₹[Hourly rate] an hour.
1. The work belongs to the customer once it is fully paid.
1. Both keep private what they learn about each other.
1. Either side can end this in writing. Work already done is paid.
^ Customer; [Your name]
@@ partnership-simple | i-people | Starting a business together | Shares, money and leaving | L
T Our business: [Business name]
From [Start date], between [Names of the partners].
= Partner, Puts in (₹), Share (%), Work | 3 | w 28 22 16 34 | sum 2 3
1. Money may be taken out only with [Who must sign] signing.
1. Big decisions, over ₹[Limit amount], need everyone.
1. Profit is shared each [Month or year].
1. A partner who wants to leave says so [Number of months] months before and is paid their share.
1. If we disagree, we first ask [Name of a person both trust].
!warn A partnership also needs a proper deed. Ask a lawyer or an accountant before you begin.
^ ; ;
@@ vehicle-lend | i-move | Lending a car or bike | Who pays for petrol and damage | L
T Lending [Vehicle name]
[Owner name] lends [Vehicle name], number [Vehicle number], to [Name of who borrows] from [Start date] to [Return date].
1. Only [Name of who borrows] drives it, with a valid licence.
1. Petrol, tolls and fines are paid by the borrower.
1. Damage is paid by [Who pays for damage].
~ Kilometres now; Fuel now; Scratches now; Insurance until
^ Owner; Borrower
@@ model-release | i-image | Permission to use a photo | From the person in it | L
T Permission for photos
I, [Name of the person], allow [Name of who uses the photos] to use photos of me taken on [Photo date] at [Place of the photos].
They may be used for: [What the photos will be used for]
They may not be used for: [What the photos may not be used for]
I can take this back in writing for any new use.
If the person is under 18, a parent signs.
^ Person in the photo; Parent; Photographer
@@ nda-simple | i-lock | Keeping a secret, one page | For a talk about an idea | L
T Keeping it private
[First person] and [Second person] will talk about [What the talk is about].
1. What is marked or said to be private stays private.
1. It is used only for this talk.
1. It is told only to people who must know, and who also keep it private.
1. This does not cover what everybody already knows.
1. It lasts until [End date].
^ [First person]; [Second person]
@@ tenant-rules | i-home | House rules for a tenant | Goes with the rent agreement | L
T Rules for [House address]
1. Rent is paid by [Payment day] each month to [How to pay].
1. No nails or paint without asking.
1. Small repairs up to ₹[Repair limit amount] are paid by the tenant.
1. Pets: [Pets allowed or not]
1. Quiet after [Quiet time].
1. The owner visits only after asking, [Number of days] days before.
^ Owner; Tenant
@@ settlement | i-check | Settling a disagreement | Written, signed and finished | L
T We have settled it
[First person] and [Second person] disagreed about [What the disagreement was about]. On [Agreement date] we agreed:
1. [What the first person will do]
1. [What the second person will do]
1. It is done by [Date to finish by].
1. After that neither of us asks the other for anything more about this matter.
^ [First person]; [Second person]; Witness
@@ equipment-loan | i-tools | Lending tools or equipment | What, for how long, in what state | L
T Things lent
[Name of who lends] lends to [Name of who borrows], from [Start date] to [Return date]:
= Thing, How many, State now, State when back | 6 | w 34 14 26 26
What is lost or broken is repaired or paid for by the borrower.
^ Lender; Borrower
`);

Starts.papers('Registers to print', `
@@ reg-visitor | i-people | Visitor register | For the gate or the desk | land
T Visitors
S [Place name]
= Date, Name, Phone, To see, In, Out, Signature | 14 | w 11 20 16 19 9 9 16
@@ reg-attendance | i-todo | Attendance register | Thirty-one days | land
S [Class or department] · [Month and year]
= Name, 1 to 5, 6 to 10, 11 to 15, 16 to 20, 21 to 25, 26 to 31, Total | 14 | w 24 11 11 11 11 11 11 10
@@ reg-key | i-lock | Key register | Taken and brought back
T Keys
= Date, Key, Taken by, Out, Back, Signature | 18 | w 14 18 24 12 12 20
@@ reg-stock | i-tag | Stock register | In, out and left
T Stock of [Item name]
= Date, From or to, In, Out, Left | 20 | w 18 34 16 16 16 | sum 3 4
@@ reg-post | i-share | Letters in and out | For an office
T Letters
S [Office name] · [Year]
= No, Date, From or to, About, Given to | 18 | w 8 14 26 32 20
@@ reg-cash | i-budget | Cash register page | Every rupee, by date
T Cash book
S [Month and year]
= Date, For what, In (₹), Out (₹), Left (₹) | 20 | w 16 36 16 16 16 | sum 3 4
@@ reg-vehicle | i-move | Vehicle log book | Trips and kilometres | land
T Log book of [Vehicle number]
= Date, Driver, From, To, Km at start, Km at end, Fuel (₹), Signature | 14 | w 11 15 15 15 11 11 10 12 | sum 7
@@ reg-maintenance | i-tools | Repair log | For a machine or a building
T Repairs: [Machine or building name]
= Date, What was wrong, What was done, By, Cost (₹) | 16 | w 14 26 28 16 16 | sum 5
@@ reg-temperature | i-adjust | Temperature log | Fridge, freezer or store
T Temperature of [Fridge or room name]
S [Month and year] · must be between [Lowest] and [Highest]
= Date, Morning, Evening, By, What was done | 20 | w 16 16 16 20 32
@@ reg-complaint | i-warn | Complaint register | Came, given to, closed
T Complaints
= No, Date, Name and phone, Complaint, Given to, Closed on | 14 | w 7 13 22 28 15 15
@@ reg-library | i-book | Book lending register | Out and back
T Books lent
= Book, Taken by, Out on, Back by, Came back | 18 | w 34 24 14 14 14
@@ reg-gate-material | i-share | Material in and out | For the gate
T Material at the gate
S [Place name]
= Date, In or out, What, How much, Vehicle, Signature | 18 | w 13 12 26 14 17 18
@@ reg-donation | i-star | Gift and donation register | Name, sum and receipt
T Gifts for [Name of the event or cause]
= No, Name, Phone, Amount (₹), Receipt | 20 | w 8 34 22 20 16 | sum 4
@@ reg-wedding-gifts | i-star | Wedding gift register | From whom, and thanked
T Gifts at the wedding of [Names of the couple]
= Name, Place, Gift or amount, Thanked | 22 | w 32 22 30 16
@@ reg-milk | i-bucket | Milk and paper record | Days, litres and the bill
S [Month and year]
= Date, Milk (litres), Paper, Date, Milk (litres), Paper | 1 & 17; 2 & 18; 3 & 19; 4 & 20; 5 & 21; 6 & 22; 7 & 23; 8 & 24; 9 & 25; 10 & 26; 11 & 27; 12 & 28; 13 & 29; 14 & 30; 15 & 31; 16 | w 14 20 16 14 20 16 | sum 2 5
~ Rate = ₹[Milk rate]; To pay = ₹[Amount to pay]
@@ reg-patient | i-plus | Blood pressure and sugar log | To show the doctor
T My readings
S [Your name] · from [Start date]
= Date, Time, Blood pressure, Sugar, Before or after food, Note | 18 | w 14 12 18 14 20 22
!tip Take this page to your doctor. Do not change a medicine on your own.
`);

Starts.papers('Labels, covers and tags', `
@@ cover-file | i-cover | File cover | Large words for the front of a file | frame
gap 245
:c 48 [File name]
gap 14
: 20 [Department]
: 20 [Year]
gap 120
: 15 File number [File number]
: 15 If found, please return to [Your name], [Your phone].
@@ cover-school-project | i-cover | School project cover | Name, class and subject | frame
gap 204
: 20 [School name]
gap 80
: 18 A project on
:c 46 [Project title]
gap 120
~ Name = [Student name]; Class = [Class]; Roll number = [Roll number]; Subject = [Subject]; Teacher = [Teacher name]; Year = [School year]
@@ cover-notebook | i-book | Notebook labels | Eight to a sheet
= Name, Name | 1 | w 50 50 | h 2
= Class and subject, Class and subject | 1 | w 50 50 | h 2
gap 8
= Name, Name | 1 | w 50 50 | h 2
= Class and subject, Class and subject | 1 | w 50 50 | h 2
gap 8
= Name, Name | 1 | w 50 50 | h 2
= Class and subject, Class and subject | 1 | w 50 50 | h 2
gap 8
= Name, Name | 1 | w 50 50 | h 2
= Class and subject, Class and subject | 1 | w 50 50 | h 2
@@ label-box | i-square | Box label for moving | Room, what, which way up | frame
gap 175
: 20 Box number
:c 90 [Box number]
:b 34 [Room]
gap 10
: 22 [What is inside]
gap 20
[] Breaks easily
[] Open first
[] This side up
@@ label-parcel | i-share | Parcel label | From and to, large | land, frame
gap 116
: 14 From
: 16 [Your name], [Your address], [Your phone]
gap 20
: 18 To
:b 32 [Name of who receives it]
: 24 [Address of who receives it]
:b 24 PIN [PIN code]
: 20 [Phone of who receives it]
@@ label-jar | i-tag | Jar and tin labels | What it is and good until
= , , | 5 | w 34 33 33
Write what it is, when it was made, and until when it is good.
@@ tag-luggage | i-tag | Luggage tags | Four to a sheet
= Name, Phone | 1 | w 50 50 | h 2
= Address, Flight or train | 1 | w 50 50 | h 2
gap 14
= Name, Phone | 1 | w 50 50 | h 2
= Address, Flight or train | 1 | w 50 50 | h 2
gap 14
= Name, Phone | 1 | w 50 50 | h 2
= Address, Flight or train | 1 | w 50 50 | h 2
gap 14
= Name, Phone | 1 | w 50 50 | h 2
= Address, Flight or train | 1 | w 50 50 | h 2
@@ name-badge | i-id | Name badge | Large first name | land, frame
gap 172
: 22 Hello, I am
:c 80 [Your name]
gap 10
: 24 [Company or group name]
@@ table-card | i-people | Table number card | For a wedding or a dinner | land, frame
gap 80
: 22 Table
:c 130 [Table number]
: 18 [Names of the couple or event]
@@ desk-name | i-user | Desk name plate | Fold it in the middle | land, frame
gap 245
:b 60 [Your name]
:c 26 [Your position]
@@ bookmark-page | i-bookmark | Bookmarks | Five to cut out | land
= , , , , | 1 | w 20 20 20 20 20
: 13 Write a line you love in each one, then cut along the lines.
@@ memory-page | i-image | Photo memory page | Four pictures and a few words
T [Title of the memory]
S [Date] · [Place name]
? Photo; Photo
? Photo; Photo
[What you want to remember]
`);
