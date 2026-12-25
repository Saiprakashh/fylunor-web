/* Fylunor — two hundred more reports, part two: building, computers, school,
 * college, events, good causes, home and trades.
 * How they are written is at the top of js/libreports.js.
 */
Starts.reports('Building and engineering', `
@@ site-daily | i-tools | Daily site report | Workers, work, material and weather
S [Site name] · [Date]
~ Weather; Work began; Work ended; Engineer = [Your name]
# People
= Trade, How many, Hours | Masons; Helpers; Carpenters; Bar benders; Electricians; Plumbers | w 50 25 25 | sum 2 3
# Work done
= Where, What, How much | 4 | w 28 44 28
# Material
= Item, Came, Used, Left | Cement (bags); Steel (kg); Sand; Bricks | w 34 22 22 22
# Problems and visitors
-
? Photo; Photo
^ Engineer; Contractor
@@ site-weekly | i-chart | Weekly site report | Against the plan
S [Site name] · Week ending [Week end date]
= Work, Planned (%), Done (%), Why not | 6 | w 34 16 16 34
# Material needed next week
= Item, How much, By when | 4 | w 46 27 27
# Drawings and answers we wait for
-
# Next week
-
@@ concrete-report | i-bucket | Concrete pour report | For each pour
S [Site name] · [Pour date]
~ Part of the building; Mix; Volume; Began; Ended; Supplier
= Cube number, Taken at, 7 days, 28 days | 4 | w 25 25 25 25
= Before the pour, Yes, No | Steel checked; Shuttering tight; Level checked; Pipes and boxes in place; Vibrator ready | w 60 20 20
~ Curing from; Curing until
^ Engineer; Contractor
@@ measurement | i-resize | Measurement report | Length, width, height, amount
S [Site name] · [Date]
= Work, Number, Length, Width, Height, Quantity | 8 | w 30 12 14 14 14 16 | sum 6
^ Measured by; Agreed by
@@ defect-list | i-search | Defect list | To finish before handing over
S [Building or flat name] · [Date]
= Room, What is wrong, Who repairs it, By when, Done | 9 | w 18 36 18 16 12
? Photo; Photo
^ Owner; Builder
@@ survey-report | i-crop | Land survey report | Size, borders and what is there
S [Place of the land] · [Survey date]
~ Survey number; Owner = [Owner name]; Area; Measured with
= Side, Length, Next to | North; East; South; West | w 24 26 50
# On the land
= What, How many or how big | Trees; Wells; Buildings; Wires or pipes | w 50 50
# Not clear
-
!note This shows what was measured. The records office decides who owns what.
^ Surveyor; Owner
@@ soil-visit | i-search | Ground report | Before building
S [Site name] · [Date]
~ Pits dug; Deepest pit; Water found at
= Pit, Depth, What was found | 5 | w 20 20 60
# Test results
= Test, Result | 4 | w 60 40
# Advice for the foundation
[Advice for the foundation]
^ Engineer; Laboratory
@@ estimate-report | i-budget | Cost estimate report | Material and work, item by item
T Estimate for [Work to be done]
S [Client name] · [Date]
= Item, Quantity, Rate (₹), Amount (₹) | 8 | w 42 16 20 22 | sum 4
# Not included
-
~ Good until = [Valid until date]; Time needed
!note Prices of cement and steel change. This is an estimate, not a fixed price.
^ Prepared by
@@ breakdown | i-warn | Machine breakdown report | What stopped, why, how long
S [Machine name] · [Breakdown date]
~ Stopped at; Started again at; Hours lost; Work lost = ₹[Loss amount]
# What happened
[What happened]
# The cause
[] Worn part
[] Used wrongly
[] Not serviced
[] Electricity
[] Other
# Repair
= Part or work, Cost (₹) | 4 | w 68 32 | sum 2
# To stop it happening again
-
^ Repaired by; In charge
@@ service-report | i-tools | Service visit report | Left with the customer
S [Customer name] · [Visit date]
~ Machine = [Machine name]; Number = [Machine number]; Complaint; Engineer = [Your name]
# What was found
[What was found]
# What was done
-
= Part changed, Quantity, Price (₹) | 3 | w 50 20 30 | sum 3
[] Works well now
[] Must come again on
Customer's words: [What the customer says]
^ Engineer; Customer
@@ energy-report | i-sparkle | Electricity use report | Units, cost and savings
S [Building name] · [Period]
= Month, Units, Bill (₹) | 6 | w 34 33 33 | sum 2 3
# What uses the most
= Machine, Hours a day, Units a month | 5 | w 44 28 28 | sum 3
# How to save
= Step, Cost (₹), Saves a month (₹) | 4 | w 46 27 27 | sum 2 3
@@ handover-building | i-check | Building handover report | Keys, papers and meters
S [Building or flat name] · [Handover date]
= , Given, Note | Keys; Meter readings; Drawings; Guarantee papers; Lift papers; Fire paper; Tax receipt; Phone numbers for repairs | w 40 18 42
# Still to be done by the builder
= What, By when | 4 | w 70 30
^ Builder; Owner
`);

Starts.reports('Computers and data', `
@@ it-incident | i-warn | System problem report | What broke, when, and how it was mended
T [System name] was down
S [Your name] · [Date]
~ Began = [Start time]; Ended = [End time]; People affected; How we found out
# What people saw
[What people saw]
# What happened, minute by minute
= Time, What | 6 | w 20 80
# The cause
[The cause]
# So that it does not happen again
= Step, Who, By when | 3 | w 56 22 22
@@ bug-report | i-search | Bug report | So that somebody else can see it too
T [The problem in one line]
~ Program and version; Phone or computer; Found on = [Date]; Found by = [Your name]
# To see it
1.
1.
1.
# What should happen
[What should happen]
# What happens
[What happens]
? Picture; Picture
[] Cannot work at all
[] Can work, but it is hard
[] Small
@@ test-report | i-check | Test report | What was tried and what failed
T Tests of [Program name]
S Version [Version] · [Date]
% Tried; Passed; Failed
= Test, Expected, Got, Pass? | 8 | w 30 28 28 14
# Problems left
= Problem, How serious | 4 | w 70 30
[] Ready to give to people
[] Not yet
@@ security-check | i-lock | Computer safety report | For a small office
S [Office name] · [Date]
= , Yes, No, What to do | Every person has their own password; Two-step sign in is on; Updates are installed; Virus check is on; Copies are made every day; A copy was tried and works; People who left are removed; Wi-Fi password was changed | w 44 10 10 36
# The three to do first
1.
1.
1.
!warn Do not write any password in this report.
@@ backup-report | i-cloud | Backup report | Copied, checked, and where it is
S [Office name] · [Month and year]
= Date, What was copied, Where to, Opened and checked? | 8 | w 18 34 26 22
~ Oldest copy we have; Kept outside the office?
# Problems
-
@@ data-report | i-chart | Data report | One question, answered with numbers
T [The question you want to answer]
S [Your name] · [Date]
% [First thing measured]; [Second thing measured]; [Third thing measured]
!done [The answer in one line]
# The numbers
= , This period, Last period, Change | 5 | w 34 22 22 22
Put a chart here: Insert, then Chart, reads the numbers from the table.
# What explains it
-
# Where the numbers come from
[Where the numbers come from, and what is missing]
@@ software-review | i-compare | Software comparison | Three programs, one choice
T Which program for [What it is needed for]?
S [Your name] · [Date]
= , First, Second, Third | Name; Price a year (₹); Does what we need; Easy to learn; Help when stuck; Can we take our data out? | w 28 24 24 24
# What we tried
[What you tried, and for how long]
# My advice
!done [Your advice]
@@ migration-report | i-move | Moving to a new system | What moved and what was left
T From [Old system] to [New system]
S [Your name] · [Moving date]
% Records before; Records after; Did not move
= Step, Done, Checked by | Old data copied; New system ready; Data moved; Numbers compared; People trained; Old system closed | w 50 20 30
# What went wrong
-
# If we must go back
[How to go back to the old system]
@@ access-review | i-id | Who can open what | Checked twice a year
S [System name] · [Date]
= Person, Their work, Can open, Still needed? | 9 | w 26 26 28 20
# Removed today
-
^ Checked by; Approved by
@@ usage-report | i-people | Use of a system | Who uses it, and for what
S [System name] · [Month and year]
% People who can use it; Used it this month; Never used it
= Part, People, Times used | 5 | w 46 27 27 | sum 2 3
# Why some do not use it
-
# What to teach
-
`);

Starts.reports('School reports', `
@@ class-report | i-book | Class report | One class, one term
S Class [Class] · [Term]
~ Class teacher = [Your name]; Children; Average attendance
# Subjects
= Subject, Lessons planned, Lessons done, Class average | 6 | w 34 22 22 22
# Children who did very well
-
# Children who need help
= Name, With what, What we are doing | 4 | w 28 30 42
# Next term
-
!note Keep this report inside the school. It names children.
@@ student-progress | i-user | Student progress report | More than marks
S [Student name] · Class [Class]
~ Term = [Term]; Days present; Teacher = [Your name]
= Subject, Marks, Out of, Teacher's word | 7 | w 28 16 16 40 | sum 2 3
= , Always, Often, Not yet | Listens; Asks questions; Finishes work; Helps others; Keeps things tidy | w 40 20 20 20
# What [Student name] is good at
[What the student is good at]
# To work on together
[What to work on]
^ Teacher; Head; Parent
@@ exam-analysis | i-chart | Exam result report | Passed, failed, and where marks were lost
S [Exam name] · Class [Class]
% Wrote the exam; Passed; Highest mark
= Marks, How many children | 0 to 34; 35 to 49; 50 to 59; 60 to 74; 75 to 89; 90 to 100 | w 60 40 | sum 2
# Questions most got wrong
= Question, Why, What to teach again | 4 | w 20 40 40
# What we will do
-
@@ school-event | i-star | School event report | For the magazine and the file
T [Event name]
S [School name] · [Event date]
[Who came and what happened, in a few lines]
# The programme
-
# Prizes
= Prize, Name, Class | 5 | w 40 38 22
? Photo; Photo
# Thank you
[Who to thank]
^ Teacher in charge; Head
@@ science-fair | i-sparkle | Science project report | Question, test and answer
T [Project title]
S [Student name] · Class [Class]
# My question
[Your question]
# What I think will happen
[What you think will happen]
# What I used
-
# What I did
1.
1.
1.
# What I saw
= Try, What I changed, What happened | 4 | w 16 36 48
? Photo; Photo
# My answer
[Your answer]
# Next time I would
-
@@ book-report | i-book | Book report | The story and what you think of it
T [Book name]
S By [Author name] · Report by [Student name]
~ Kind of book; Pages; Started on; Finished on
# What it is about
[What it is about]
# The people in it
= Name, What they are like | 3 | w 32 68
# The part I liked best
[The part you liked best]
# What I learnt
[What you learnt]
# Stars
☆ ☆ ☆ ☆ ☆
@@ field-trip | i-move | School trip report | Where we went and what we saw
T Our trip to [Place visited]
S Class [Class] · [Trip date]
~ Children; Teachers; Went by; Cost for each = ₹[Cost for each child]
# What we saw
1.
1.
1.
? Photo; Photo
# What the children learnt
-
# To know for next time
-
^ Teacher in charge
@@ ptm-report | i-people | Parent meeting report | Who came and what was agreed
S Class [Class] · [Meeting date]
% Families; Came; To be called
= Child, Who came, What was said, Agreed | 8 | w 24 18 32 26
# What many parents asked
-
@@ library-report | i-book | Library report | Books lent, lost and loved
S [School or library name] · [Month and year]
% Books; Lent; Not returned
# Most read
1.
1.
1.
= Class, Books lent | 6 | w 60 40 | sum 2
# New books needed
= Book or subject, How many, Cost (₹) | 4 | w 52 20 28 | sum 3
@@ sports-report | i-star | Sports day report | Events, winners and records
S [School or club name] · [Event date]
= Event, First, Second, Third | 8 | w 28 24 24 24
~ Winning house; Points; Guest = [Guest name]
? Photo; Photo
# Thank you
[Who to thank]
@@ lesson-observation | i-search | Lesson observation report | Watching a colleague teach
S [Teacher name] · [Subject] · [Date]
~ Class = [Class]; Topic; Watched by = [Your name]
= , Seen, Not seen | The aim was clear; Children spoke more than the teacher; Everyone was included; Work was checked; Time was well used | w 60 20 20
# Best moment
[Best moment]
# One idea to try
[One idea to try]
^ Teacher; Observer
@@ annual-school | i-clock | Yearly school report | A year of the whole school
T [School name]: the year [School year]
S [Name of the head]
% Children; Teachers; Passed = [Passed percent]%
# A word from the head
[A word from the head]
## Studies; Sports; Arts; Help given to others
# What was built or bought
= What, Cost (₹) | 4 | w 68 32 | sum 2
# Next year
-
`);

Starts.reports('College and laboratory', `
@@ lab-report | i-sparkle | Lab report | Aim, method, readings, result
T [Experiment name]
S [Your name] · Roll number [Roll number] · [Date]
# Aim
[Aim]
# Things used
-
# Theory
[Theory]
# Method
1.
1.
1.
# Readings
= Number, First reading, Second reading, Result | 6 | w 16 28 28 28
# Working
[Working]
# Result
!done [Result]
# What could be wrong
-
^ Student; Teacher
@@ internship-report | i-user | Internship report | The report your college asks for
T Internship at [Company name]
S [Your name] · [Course name] · [College name]
~ From = [Start date]; To = [End date]; Guide at the company = [Company guide name]; Guide at college = [College guide name]
toc
# Summary
[Summary]
# The company
[What the company does]
# What I did
= Week, Work, What I learnt | 6 | w 14 43 43
# One piece of work in detail
[One piece of work in detail]
# What was hard
[What was hard]
# What I take with me
-
# Thanks
[Who to thank]
@@ industrial-visit | i-home | Industrial visit report | A day at a factory
T Visit to [Company name]
S [Course name] · [Visit date]
~ Place = [Place visited]; Students; Teachers = [Teachers names]; Guided by
# What they make
[What they make]
# How it is made
1.
1.
1.
1.
? Photo; Photo
# From our lessons, seen for real
= Topic, What we saw | 4 | w 40 60
# Safety rules we noticed
-
# What we learnt
-
@@ project-report-college | i-book | Final project report | All the chapters, in order
T [Project title]
S [Your name] · [Course name] · [College name]
Guided by [Guide name], [Month and year]
+
toc
+
# Summary
[Summary in one paragraph]
## 1. Introduction; 2. What others have done; 3. The problem; 4. How it was done; 5. Results; 6. What the results mean; 7. Conclusion; 8. What can be done next; Sources
@@ case-study | i-search | Case study report | One case, looked at closely
T [Name of the case]
S [Your name] · [Date]
# In short
[The case in three lines]
# The background
[The background]
# The problem
[The problem]
# What was tried
= Step, Why, What came of it | 4 | w 32 34 34
# What we can learn
-
# Questions to discuss
1.
1.
@@ literature-review | i-book | Review of what is written | Sources, compared
T What is known about [Topic]
S [Your name] · [Date]
# The question
[The question]
= Writer and year, What they studied, What they found, Weak point | 7 | w 22 26 30 22
# What they agree on
-
# Where they differ
-
# What nobody has looked at yet
[What nobody has looked at yet]
!tip Insert, then Source, adds each book properly and makes the list for you.
@@ survey-research | i-chart | Survey report | Asked, counted, explained
T [Survey topic]
S [Your name] · [College name] · [Date]
% People asked; Answered; Questions
# Why I asked
[Why you asked]
# Who answered
= Age, Men, Women, Other | Under 18; 18 to 25; 26 to 40; Over 40 | w 34 22 22 22 | sum 2 3 4
# Answers
= Question, Yes, No, Not sure | 5 | w 46 18 18 18
# What it shows
-
# What it cannot show
-
@@ seminar-report | i-deck | Seminar report | A talk, written down
T [Topic]
S [Your name] · [Seminar date]
~ Guide = [Guide name]; Department
# In short
[In short]
## Introduction; Main ideas; Where it is used; Good points and weak points; Conclusion; Sources
# Questions I was asked
1.
1.
@@ workshop-report | i-tools | Workshop report | Run by a college or a club
T [Workshop name]
S [Workshop date] · [Organised by]
~ Taught by = [Trainer name]; Place; People who came
# What was taught
= Time, Topic | 5 | w 25 75
? Photo; Photo
# What people said
= , Very good, Good, Fair | Content; Teaching; Place | w 34 22 22 22
# Next time
-
@@ thesis-progress | i-clock | Research progress report | For your guide, every month
S [Your name] · [Month and year]
~ Topic = [Research topic]; Guide = [Guide name]; Started = [Start date]
# Done
-
# Written
= Chapter, State, Words | 5 | w 46 30 24 | sum 3
# I am stuck on
-
# Next month
-
^ Student; Guide
@@ nursing-care | i-sparkle | Care plan report, for study | For nursing students
S [Student name] · [Date]
~ Age and sex; Ward; Days in hospital
!note For study only. Never write a patient's name or number here.
= What the patient needs, Goal, What was done, Did it help? | 5 | w 26 22 30 22
# What I learnt
-
^ Student; Teacher
@@ teaching-practice | i-write | Teaching practice report | For student teachers
S [Your name] · [School name]
~ Class = [Class]; Subject; Lessons taught; Guide = [Guide name]
= Lesson, What went well, What I would change | 6 | w 26 37 37
# A child I will remember
[A child you will remember, without the name]
# How I have changed
[How you have changed]
^ Student teacher; Guide
`);

Starts.reports('Events, clubs and travel', `
@@ event-report | i-star | Event report | People, money and next time
T [Event name]
S [Event date] · [Event place]
% Came; Spent = ₹[Spent amount]; Received = ₹[Received amount]
# How it went
[How it went]
? Photo; Photo
# What went well
-
# What did not
-
# Money
= Item, In (₹), Out (₹) | 6 | w 50 25 25 | sum 2 3
# For next time
-
@@ wedding-costs | i-budget | Family event money report | Planned, paid and still to pay
T [Event name]: the money
S [Event date]
= For, Planned (₹), Paid (₹), Still to pay (₹) | Hall; Food; Clothes; Jewellery; Decoration; Photos; Travel; Gifts; Priest and prayers | w 31 23 23 23 | sum 2 3 4
# To be returned to us
-
@@ club-year | i-people | Yearly club report | For the members' meeting
T [Name of your group]: the year [Year]
S [Secretary name], secretary
% Members; New; Events
# What we did
= Month, What, People | 8 | w 22 54 24
# Money, in short
~ Received = ₹[Received amount]; Spent = ₹[Spent amount]; Left = ₹[Left amount]
# Next year
-
Thank you to [Who to thank].
^ Secretary; President
@@ match-report | i-star | Match report | Score, players and the turning point
T [First team] against [Second team]
S [Place of the match] · [Match date]
~ Result = [Result]; Won by; Best player
= Name, Score, Note | 8 | w 40 20 40
# How it was won
[How it was won]
# To practise
-
@@ tournament-report | i-star | Tournament report | All matches on one page
T [Tournament name]
S [Start date] to [End date]
= Match, Teams, Score, Winner | 8 | w 14 40 22 24
~ Winner; Second; Best player
# Money
= Item, In (₹), Out (₹) | 5 | w 50 25 25 | sum 2 3
@@ camp-report | i-home | Camp report | Scouts, students or volunteers
T [Camp name]
S [Start date] to [End date] · [Camp place]
~ People; Leaders; Tents or rooms
= Day, Morning, Afternoon, Evening | 5 | w 16 28 28 28
# What was achieved
-
# Health
-
? Photo; Photo
# Next time
-
@@ travel-journal | i-turnpage | Travel report | A holiday, day by day
T [Place visited]
S [Start date] to [End date]
= Day, Where, What we did, Spent (₹) | 6 | w 12 26 42 20 | sum 4
? Photo; Photo
? Photo; Photo
# Best and worst
~ Best food; Best view; Would not do again
# If you go
-
@@ exhibition-report | i-board | Stall or exhibition report | Visitors and orders
T Our stall at [Exhibition name]
S [Start date] to [End date]
% Visitors; Orders; Spent = ₹[Spent amount]
= Day, Visitors, Names taken, Orders (₹) | 4 | w 25 25 25 25 | sum 2 3 4
# People to call
= Name, Phone, Wants | 6 | w 32 28 40
# Was it worth it?
[Was it worth it?]
@@ guest-feedback | i-smile | Guest feedback report | For a hotel or homestay
S [Hotel or homestay name] · [Month and year]
% Guests; Wrote to us; Average = [Average score] of 5
= , Good, Fair, Poor | Room; Food; Cleanliness; Staff; Price | w 40 20 20 20 | sum 2 3 4
# Praise
-
# Complaints, and what we did
= Complaint, What we did | 4 | w 50 50
@@ performance-show | i-speaker | Show or concert report | Behind the stage
T [Show name]
S [Show date] · [Show place]
~ Seats; Sold; Began at; Ended at
= , Good, To improve | Sound; Light; Stage; Performers; Time; Audience | w 30 35 35
# Money
= Item, In (₹), Out (₹) | Tickets; Hall; Artists; Sound and light | w 50 25 25 | sum 2 3
`);

Starts.reports('Good causes and community', `
@@ ngo-monthly | i-people | Monthly field report | For a charity's office
S [Area name] · [Month and year]
~ Worker = [Your name]; Villages visited; Days in the field
= Work, Planned, Done, People helped | 6 | w 40 18 18 24 | sum 2 3 4
# One person's story
[One story, told with their permission]
# Problems
-
# Needed from the office
-
@@ impact-report | i-star | Impact report | What changed because of you
T What your help did
S [Name of your group] · [Year]
% People helped; Places; Spent = ₹[Spent amount]
# Before and after
= , Before, Now | 4 | w 40 30 30
# In their words
> “[What one person said]”
? Photo; Photo
# Where the money went
= For, Amount (₹), Share (%) | 5 | w 50 28 22 | sum 2 3
# What we could not do
[What you could not do, and why]
# Next year
-
@@ relief-report | i-warn | Relief work report | After a flood, fire or storm
S [Area name] · [Date]
% Families reached; Food packets; Still waiting
= Place, Families, Food, Water, Clothes, Medicines | 6 | w 25 15 15 15 15 15 | sum 2 3 4 5 6
# Most needed now
1.
1.
1.
# Who else is working here
-
# People missing or badly hurt
Tell the police and the hospital at once. Do not wait for this report.
@@ village-survey | i-home | Village or area report | Houses, water, school and roads
S [Village or area name] · [Date]
~ Houses; People; Children under 14; Nearest town
= , There is, How many, State | School; Health centre; Drinking water; Toilets; Electricity; Roads; Shops | w 30 18 18 34
# What people say they need most
1.
1.
1.
^ Prepared by; Village head
@@ tree-planting | i-sparkle | Tree planting report | Planted, alive and cared for
S [Place name] · [Planting date]
= Kind of tree, Planted, Alive on [Check date] | 6 | w 44 28 28 | sum 2 3
~ Watered by; How often; Fence
? On the day; Now
# To do
-
@@ clean-up | i-bucket | Clean-up drive report | Bags, people and places
S [Place name] · [Date]
% People who came; Bags filled; Hours
= Kind of rubbish, Bags | Plastic; Glass; Paper; Food; Other | w 65 35 | sum 2
? Before; After
# Why it gets dirty again
-
# Who will look after it
[Who will look after it]
@@ self-help-group | i-people | Savings group report | Saved, lent and paid back
S [Name of your group] · [Month and year]
~ Members; Came to the meeting; Money at the bank = ₹[Bank amount]
= Member, Saved (₹), Loan taken (₹), Paid back (₹), Left (₹) | 10 | w 28 18 18 18 18 | sum 2 3 4 5
^ Leader; Bookkeeper
@@ temple-report | i-tag | Festival committee report | For everyone who gave
T [Festival name] [Year]
S [Name of your group]
% Received = ₹[Received amount]; Spent = ₹[Spent amount]; Left = ₹[Left amount]
= For, Amount (₹) | Decoration; Food; Sound and light; Prayers; Prizes; Other | w 68 32 | sum 2
# Gifts in kind
= From, What | 5 | w 45 55
# Thank you
[Who to thank]
^ Treasurer; President
@@ volunteer-report | i-user | Volunteer hours report | Who gave time
S [Name of your group] · [Month and year]
= Name, What they did, Hours | 10 | w 34 44 22 | sum 3
# Stories worth telling
-
@@ awareness-report | i-speaker | Awareness programme report | Health, roads, rights or safety
S [Topic] · [Date]
~ Place = [Place of the programme]; People who came; Spoken by
# What was told
-
# What people asked
-
= Question, Knew before (%), Knew after (%) | 4 | w 50 25 25
? Photo; Photo
@@ animal-welfare | i-smile | Animal help report | Found, treated and rehomed
S [Name of your group] · [Month and year]
% Found; Treated; New homes
= Animal, Where, What was wrong, Now | 8 | w 22 24 30 24
# Costs
= For, Amount (₹) | Medicines; Doctor; Food; Travel | w 68 32 | sum 2
`);

Starts.reports('Home, shop, farm and road', `
@@ society-yearly | i-home | Yearly society report | For the general meeting
T [Society name]: the year [Year]
S The managing committee
% Flats; Money in = ₹[Money in amount]; Money out = ₹[Money out amount]
# What was done
= Work, Cost (₹) | 6 | w 68 32 | sum 2
# Complaints
~ Received; Settled; Open
# Dues not paid
~ Flats; Amount = ₹[Dues amount]
# Planned for next year
= Work, Cost (₹), When | 4 | w 48 28 24 | sum 2
^ Secretary; Treasurer; Chairperson
@@ security-daily | i-shield | Security guard report | One shift at the gate
S [Building name] · [Date]
~ Guard = [Guard name]; Shift = [Shift name]; Began; Ended
= Time, Round of the building, All well?, Note | 6 | w 16 30 16 38
# Visitors and vehicles
= Time, Name, Going to, Vehicle | 6 | w 16 32 26 26
# Anything unusual
_ 3
^ Guard; Next guard
@@ tenant-move | i-convert | Move in or move out report | The home, on the day
S [Flat or house number] · [Date]
~ Tenant = [Tenant name]; Owner = [Landlord name]; Keys given; Electricity meter; Water meter
= Room, State, Photo number | Hall; Kitchen; Bedroom; Bathroom; Balcony | w 24 54 22
= Things in the home, How many, State | 6 | w 44 20 36
? Photo; Photo
^ Tenant; Owner
@@ restaurant-daily | i-smile | Restaurant day report | Guests, sales and what ran out
S [Restaurant name] · [Date]
% Guests; Sales = ₹[Sales amount]; Orders to take home
= Dish, Sold, Left over | 8 | w 50 25 25 | sum 2 3
# Ran out of
-
# Complaints
-
~ Cash = ₹[Cash amount]; UPI and card = ₹[Card amount]
^ Manager
@@ store-opening | i-check | Open and close report | The same steps every day
S [Shop name] · [Date]
# Opening
[] Lights and shutters
[] Cash counted
[] Floor clean
[] Shelves filled
[] Offers and prices up
# Closing
[] Cash counted and locked
[] Fridges closed
[] Rubbish out
[] Lights and gas off
[] Doors and alarm
~ Opened by; At; Closed by; At what time
@@ driver-daily | i-move | Driver's day report | Trips, fuel and kilometres
S [Driver name] · [Vehicle number] · [Date]
~ Kilometres at the start; Kilometres at the end; Fuel (litres); Fuel cost = ₹[Fuel amount]
= From, To, Left at, Reached at, Kilometres | 7 | w 26 26 16 16 16 | sum 5
# Vehicle trouble
-
^ Driver; Manager
@@ delivery-report | i-share | Delivery report | Taken, given and brought back
S [Your name] · [Date]
% Taken out; Delivered; Brought back
= Order, Customer, Time, Paid (₹), Note | 8 | w 16 28 14 18 24 | sum 4
# Why some came back
-
^ Delivered by; Checked by
@@ farm-season | i-sparkle | Farm season report | From sowing to selling
S [Crop name] · [Season and year]
~ Land; Sown on = [Sowing date]; Cut on = [Harvest date]; Yield
# Costs
= For, Amount (₹) | Seed; Manure and fertiliser; Spray; Water and electricity; Workers; Machines; Transport | w 68 32 | sum 2
# Sold
= To, How much, Rate (₹), Amount (₹) | 4 | w 32 22 22 24 | sum 4
# Rain, pests and problems
-
# Next season I will
-
@@ dairy-report | i-bucket | Milk report | Each animal, morning and evening
S [Farm name] · Week from [Week start date]
= Animal, Morning (litres), Evening (litres), Feed, Health | 8 | w 24 19 19 19 19 | sum 2 3
~ Sold; Rate = ₹[Milk rate]; Money received = ₹[Money received amount]
# Vaccines and doctor
= Date, Animal, What was given | 3 | w 24 30 46
@@ crop-visit | i-search | Crop visit report | What the plants look like today
S [Farmer name] · [Visit date]
~ Village; Crop = [Crop name]; Age of the crop; Water
= Part, What was seen | Leaves; Stem; Roots; Fruit or grain; Insects; Weeds | w 30 70
? Photo; Photo
# Advice given
1.
1.
!warn Read the packet before any spray. Keep children and animals away.
Next visit: [Next visit date]
@@ poultry-report | i-dot | Poultry report | Birds, feed and eggs
S [Farm name] · [Week start date] to [Week end date]
= Day, Birds, Died, Feed (kg), Eggs | Monday; Tuesday; Wednesday; Thursday; Friday; Saturday; Sunday | w 24 19 19 19 19 | sum 3 4 5
~ Average weight; Vaccine due on
# Notes
-
@@ home-energy | i-sparkle | Home bills report | A year of electricity, gas and water
S [Your name] · [Year]
= Month, Electricity (₹), Gas (₹), Water (₹) | January; February; March; April; May; June; July; August; September; October; November; December | w 28 24 24 24 | sum 2 3 4
# Why some months are high
-
# What we will try
-
@@ repair-history | i-tools | Repair history | For a house, car or machine
T Repairs of [What it is]
~ Bought on = [Date of purchase]; Number; Guarantee until
= Date, What was done, By whom, Cost (₹) | 10 | w 18 40 22 20 | sum 4
# Due next
= What, When | 3 | w 70 30
`);
