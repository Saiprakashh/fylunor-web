/* Fylunor — two hundred more reports, part one: work, money, people and safety.
 *
 * Written short, the way js/starts.js reads them:
 *   @@ id | picture | name | what it is for | flags (land: sideways, L: not law)
 *   T title      S line under it      # heading      ## headings; each left empty
 *   ~ Label = value; Label             facts, side by side
 *   % Label = value; Label             the key figures, large
 *   = Heads, by, commas | rows | w widths | sum columns
 *                 rows: how many empty ones, or the first cell of each; by ;
 *   - point   1. step   [] box to tick   !tip words   ? photo; photo
 *   _ 3 lines to write on      ^ who signs; who signs      + new page
 */
Starts.reports('Work, day by day', `
@@ weekly-work | i-clock | Weekly work report | Done, next week, and what is stuck
S [Your name] · Week ending [Week end date]
% Tasks finished; Still going on; Late
# Done this week
= Work, For whom, Hours | 4 | w 56 24 20 | sum 3
# Next week
= Work, By when | 3 | w 70 30
# What is in the way
-
!note Something I need a decision on: [Decision needed]
@@ monthly-work | i-chart | Monthly work report | A month on two pages, with numbers
S [Department] · [Month and year]
% Planned; Finished; Money spent = ₹[Spent amount]
# The month in short
[The month in three lines]
# What was done
= Goal, Result, Done? | 4 | w 36 44 20
# What did not go well / and why
-
# Next month
= Goal, Who, By when | 3 | w 50 25 25
^ Prepared by; Seen by
@@ shift-report | i-convert | Shift report | Handed to the next shift
S [Shift name] shift · [Date]
~ In charge = [Your name]; People present; People absent; Handed over to
# Work done
= Machine or job, Target, Made, Reason if less | 5 | w 28 16 16 40
# Machines
= Machine, Working?, Note | 3 | w 34 18 48
# Watch out for
-
^ Handing over; Taking over
@@ field-work | i-move | Field work report | Who you met and what came of it
S [Your name] · [Date]
~ Area = [Area visited]; Started at; Finished at; Distance travelled
# Visits
= Time, Who and where, What was said, Next step | 5 | w 12 28 34 26
# Money spent
= For what, Amount (₹) | 3 | w 70 30 | sum 2
# My view
[What you think]
@@ remote-work | i-home | Work from home report | What was done, without being asked
S [Your name] · [Date]
# Today
= Time, Work, Finished? | 5 | w 18 60 22
# Calls and meetings
-
# I am waiting for
= What, From whom, Since | 2 | w 46 30 24
@@ call-log-report | i-speaker | Call report | Calls made and what they led to
S [Your name] · [Date]
% Calls made; Answered; Interested; To call again
# Calls
= Name, Phone, What they said, Call again on | 6 | w 24 20 36 20
# What people kept asking
-
@@ trip-report | i-turnpage | Business trip report | Why, who, what, and what it cost
S [Your name] · [Place visited]
~ Dates = [Start date] to [End date]; Reason for the trip; Paid by
# In short
[What came of the trip]
# People met
= Name, Company, Talked about | 4 | w 28 30 42
# What we agreed
= What, Who, By when | 3 | w 54 23 23
# Cost
= For what, Amount (₹) | Travel; Stay; Food; Other | w 70 30 | sum 2
@@ conference-report | i-board | Conference or training report | What you learnt and will use
S [Event name] · [Event date]
~ Attended by = [Your name]; Place = [Event place]; Run by; Fee paid
# Why I went
[Why you went]
# The three best ideas
1.
1.
1.
# What we should do about it
= Idea, First step, Who | 3 | w 40 38 22
# Should we go again?
[Yes or no, and why]
@@ handover-report | i-share | Handover report | Everything the next person must know
S From [Your name] to [Taking over name] · [Date]
# What this job is
[The job in three lines]
# Work in hand
= Work, Where it stands, Next step, Due | 5 | w 28 26 28 18
# People to know
= Name, What for, Phone | 4 | w 32 40 28
# Where things are kept
-
!warn Never write passwords here. Hand them over in person, and have them changed.
^ Handed over by; Taken over by; Seen by
@@ meeting-summary | i-people | Meeting report | For those who were not there
S [Meeting name] · [Meeting date]
~ Present = [Who came]; Not there; Led by
# In one line
[What was decided, in one line]
# What was talked about
= Topic, Main points, Decision | 4 | w 24 46 30
# Who does what
= What, Who, By when | 4 | w 56 22 22
Next meeting: [Next meeting date]
@@ complaint-report | i-warn | Complaint report | From the first call to the end
S Complaint number [Complaint number]
~ Received on = [Date received]; From = [Name of who complained]; Phone; Received by
# What they told us
[The complaint in their words]
# What we found
[What you found]
# What we did
= Date, What was done, By | 3 | w 20 58 22
# So that it does not happen again
-
~ Closed on; Is the person satisfied?
^ Looked into by; Approved by
@@ decision-report | i-check | Options and decision report | Compares choices and picks one
T [What has to be decided]
# The question
[The question in two lines]
# The choices
= , Choice A, Choice B, Choice C | Cost; Time needed; Good points; Risks | w 22 26 26 26
# What we suggest
!done [Your choice and the main reason]
# If we do nothing
[What happens if nothing is done]
^ Prepared by; Decided by
`);

Starts.reports('Projects', `
@@ project-start | i-sparkle | Project start report | What, why, who and how much
T [Project name]: start
~ Led by = [Project lead]; For = [Client name]; Starts = [Start date]; Ends = [Finish date]; Budget = ₹[Budget amount]
# Why we are doing it
[Why it is needed]
# What will be different at the end
-
# In and out
= Included, Not included | 4 | w 50 50
# Steps
= Step, Who, Start, End | 5 | w 40 24 18 18
# Risks
= What may go wrong, How likely, What we will do | 3 | w 40 18 42
^ Project lead; Client
@@ project-weekly | i-clock | Weekly project report | One page with a clear state
T [Project name]: week [Week number]
S [Project lead] · [Date]
= Part, State, Why | Time; Money; Quality; People | w 22 22 56
Write Green, Amber or Red for the state.
# Done
-
# Next
-
# Needs a decision
= What, From whom, By when | 2 | w 56 22 22
@@ project-monthly | i-chart | Monthly project report | Money, time and risks
T [Project name]
S [Month and year] · [Project lead]
% Work done = [Work done percent]%; Time used = [Time used percent]%; Money spent = ₹[Spent amount]
# In short
[The month in three lines]
# Against the plan
= Step, Planned end, Expected end, State | 5 | w 40 20 20 20
# Money
= Item, Budget (₹), Spent (₹), Left (₹) | 4 | w 34 22 22 22 | sum 2 3 4
# Risks
= Risk, How serious, What we are doing | 3 | w 38 18 44
@@ project-close | i-check | Project closing report | What was promised and what was done
T [Project name]: closing report
S [Project lead] · [Date]
# In short
[How the project went, in three lines]
# Promised and done
= , Planned, Actual | Finish date; Cost (₹); Main result | w 30 35 35
# What was handed over
= What, To whom, Date | 4 | w 50 28 22
# Still open
= What, Who will finish it, By when | 2 | w 50 28 22
# What we learnt
-
^ Project lead; Client; Finance
@@ lessons-learnt | i-book | Lessons learnt | Keep, stop and start
T [Project or event name]: what we learnt
# Keep doing
-
# Stop doing
-
# Start doing
-
# The five whys
The problem: [The problem]
1. Why?
1. Why?
1. Why?
1. Why?
1. Why?
# What we will change
= Change, Who, By when | 3 | w 56 22 22
@@ delay-report | i-clock | Delay report | Why it is late and how to catch up
T [Project name]: delay
S [Your name] · [Date]
~ Planned finish = [Planned finish date]; New finish = [New finish date]; Days late
# What is late
[What is late]
# Why
= Reason, Days lost, Could we have stopped it? | 4 | w 50 20 30 | sum 2
# How we will catch up
= Step, Who, By when | 3 | w 56 22 22
# What it costs
[What it costs, and who pays]
@@ risk-report | i-shield | Risk report | Likely, serious, and who watches it
T Risks: [Project or company name]
= Risk, Likely (1 to 5), Serious (1 to 5), What we do about it, Who | 6 | w 28 13 13 30 16
Multiply the two numbers. Start with the highest.
# New since last time
-
# Closed
-
@@ change-report | i-convert | Change request report | What changes, and its price
T Change to [Project name]
S Change number [Change number] · [Date]
~ Asked by = [Who asked for it]; Needed by = [Date needed by]
# What should change
[What should change]
# Why
[Why it is needed]
# What it does to the plan
= , Before, After | Cost (₹); Finish date; People needed | w 30 35 35
# Decision
[] Yes
[] Yes, with these changes
[] No
^ Asked by; Approved by
@@ feasibility | i-search | Feasibility report | Can it be done, and should it?
T Can we do it? [The idea]
S [Your name] · [Date]
# The idea
[The idea in a few lines]
## Is there a need?; Can we make it?; Do we have the people?; Is it allowed?
# What it costs and earns
= Item, First year (₹), Second year (₹) | Money needed; Running costs; Income expected | w 40 30 30
# What could go wrong
-
# My answer
!done [Yes, no or not yet, and why]
@@ research-findings | i-search | Findings report | Question, method, result
T [What was studied]
S [Your name] · [Date]
# The question
[The question]
# How it was done
[How it was done]
# What was found
1.
1.
1.
# What it means
[What it means]
# How sure are we?
[What might make this wrong]
# What to do
= Advice, Why, Who | 3 | w 42 38 20
@@ progress-photos | i-image | Photo progress report | Before, now and next
T [Project name]: in pictures
S [Date]
# Before and now
? Before; Now
? Before; Now
# What has changed
-
# Next
-
@@ milestone-report | i-star | Milestone report | One big step is done
T [Milestone name] is done
S [Project name] · [Date]
~ Planned = [Planned date]; Done = [Done date]; Accepted by = [Accepted by]
# What was finished
-
# How it was checked
[How it was checked]
# What comes next
= Step, Due | 3 | w 70 30
^ For the team; For the client
`);

Starts.reports('Sales and marketing', `
@@ daily-sales | i-receipt | Daily sales report | Sold, collected and left
S [Shop or branch name] · [Date]
% Sold = ₹[Sold amount]; Bills; Returned = ₹[Returned amount]
# Sales
= Item, Quantity, Amount (₹) | 6 | w 50 20 30 | sum 2 3
# How it was paid
= Way, Amount (₹) | Cash; UPI; Card; On credit | w 65 35 | sum 2
~ Cash in the box; Cash sent to the bank
^ Counted by; Checked by
@@ weekly-sales | i-chart | Weekly sales report | Seven days side by side
S [Shop or branch name] · Week ending [Week end date]
= Day, Sales (₹), Bills, Note | Monday; Tuesday; Wednesday; Thursday; Friday; Saturday; Sunday | w 24 24 16 36 | sum 2 3
# Best sellers
1.
1.
1.
# Slow sellers
-
# Next week
-
@@ monthly-sales | i-budget | Monthly sales report | Target, result and reasons
S [Department] · [Month and year]
% Target = ₹[Target amount]; Sold = ₹[Sold amount]; Last month = ₹[Last month amount]
# In short
[The month in three lines]
# By product
= Product, Target (₹), Sold (₹) | 5 | w 40 30 30 | sum 2 3
# By person
= Name, Target (₹), Sold (₹), New customers | 4 | w 32 24 24 20 | sum 2 3 4
# Why
[Why it was more or less than planned]
# Next month
-
@@ sales-visit | i-user | Sales visit report | One customer, one visit
S [Customer name] · [Visit date]
~ Met = [Who you met]; Their work; Phone; Visit number
# What they need
[What they need]
# What we showed
-
# What they said
[What they said]
# Chance of an order
[] High
[] Medium
[] Low
Next step: [Next step], by [Next step date]
@@ lost-sale | i-close | Lost sale report | Why they said no
S [Customer name] · [Date]
~ What we offered; Our price = ₹[Our price]; Went to = [Who won it]
# The reason they gave
[The reason they gave]
# The reason we think it was
[What you think]
# What we will do differently
-
@@ competitor | i-compare | Competitor report | Them and us, side by side
T Others in our market
S [Your name] · [Date]
= , Us, First competitor, Second competitor | Name; Price (₹); Best thing; Weak point; Where they sell; What customers say | w 22 26 26 26
# What they do better
-
# What we do better
-
# What we should do
= Step, Who, By when | 3 | w 56 22 22
@@ market-research | i-search | Market research report | Who buys, why, and how much
T [Product or market]
S [Your name] · [Date]
# What we wanted to know
[What you wanted to know]
# Who we asked
~ People asked; Where; When; How
# What they told us
= Question, Most said, Share (%) | 5 | w 40 40 20
# In their words
> “[What one person said]”
# What it means for us
-
!tip A small number of answers can mislead. Say how many people you asked.
@@ campaign-report | i-speaker | Campaign report | What it cost and what it brought
T [Campaign name]
S [Start date] to [End date]
% Spent = ₹[Spent amount]; People reached; New customers
# What we did
= Where, Spent (₹), People reached, Answers | 4 | w 34 22 22 22 | sum 2 3 4
# What worked
-
# What did not
-
~ Cost of one new customer = ₹[Cost for one customer]
# Next time
-
@@ social-media | i-share | Social media report | Posts, people and what they liked
S [Page name] · [Month and year]
% Followers; New followers; Posts
# By channel
= Channel, Posts, Seen by, Likes and comments | Instagram; Facebook; YouTube; Other | w 28 18 27 27 | sum 2 3 4
# Three best posts
= Post, Why it worked | 3 | w 45 55
# Next month
-
@@ website-report | i-link | Website report | Visitors, pages and problems
S [Website name] · [Month and year]
% Visitors; Page views; Enquiries
# Most visited pages
= Page, Visits, Compared with last month | 5 | w 46 24 30
# Where visitors came from
= From, Visitors | Search; Social media; Straight to us; Other sites | w 65 35 | sum 2
# Problems found
= Problem, How serious, Who will fix it | 3 | w 50 20 30
@@ customer-survey-report | i-smile | Customer survey report | Scores and what people wrote
T What our customers say
S [Month and year]
% People asked; Answers; Average score = [Average score] of 5
# Scores
= , Score out of 5, Last time | Quality; Price; Staff; Speed; Would tell a friend | w 46 27 27
# What people like
-
# What people want changed
-
# What we will do
= Step, Who, By when | 3 | w 56 22 22
@@ product-launch | i-star | Product launch report | The first weeks of something new
T [Product name]: the first [Number of weeks] weeks
% Sold; Income = ₹[Income amount]; Returned
# How it went
[How it went]
# What buyers say
-
# Problems
= Problem, How many, What we did | 3 | w 40 18 42
# Should we make more?
[Yes or no, and why]
@@ price-study | i-tag | Price study | What others charge
T Prices of [Product or service]
S [Your name] · [Date]
= Seller, Price (₹), What is included, Note | 6 | w 28 18 32 22
~ Our price now = ₹[Our price]; Lowest found = ₹[Lowest price]; Highest found = ₹[Highest price]
# What we suggest
[Your advice]
@@ branch-report | i-home | Branch report | One shop or office, one month
S [Branch name] · [Month and year]
% Sales = ₹[Sales amount]; Costs = ₹[Costs amount]; Customers
# Sales and costs
= , This month (₹), Last month (₹) | Sales; Rent; Salaries; Electricity; Other costs | w 40 30 30
# People
~ Staff; Days absent; New staff; Left
# Stock
-
# Needs from head office
-
^ Branch manager; Head office
`);

Starts.reports('Money and accounts', `
@@ monthly-accounts | i-budget | Monthly accounts report | In, out and what is left
S [Company name] · [Month and year]
% Money in = ₹[Money in amount]; Money out = ₹[Money out amount]; Left = ₹[Left amount]
# Money in
= From, Amount (₹) | 4 | w 68 32 | sum 2
# Money out
= For, Amount (₹) | Salaries; Rent; Stock; Electricity and phone; Other | w 68 32 | sum 2
# To be received
= From, Amount (₹), Due | 3 | w 46 28 26 | sum 2
# To be paid
= To, Amount (₹), Due | 3 | w 46 28 26 | sum 2
@@ expense-report | i-receipt | Expense report | Bills by date, with the total
S [Your name] · [Start date] to [End date]
~ Department; Reason = [Reason for the spending]; Advance taken = ₹[Advance amount]
= Date, For what, Bill number, Amount (₹) | 8 | w 18 40 20 22 | sum 4
~ To be paid back = ₹[Amount to be paid back]
!note Attach every bill. Write the reason beside any that is lost.
^ Spent by; Approved by; Paid by
@@ budget-actual | i-compare | Budget and actual report | Planned beside spent
S [Department] · [Period]
= Item, Budget (₹), Spent (₹), Difference (₹), Why | 7 | w 26 18 18 18 20 | sum 2 3 4
# The two biggest differences
1.
1.
# What we expect by the end of the year
[What you expect]
@@ cash-flow | i-move | Cash flow report | Six months ahead
S [Company name] · from [Start month]
= , Month 1, Month 2, Month 3, Month 4, Month 5, Month 6 | Money at the start; Money in; Money out; Money at the end | w 28 12 12 12 12 12 12
# Months to worry about
-
# What we will do
-
@@ audit-report | i-shield | Internal check report | What was looked at and found
T Check of [What was checked]
S [Your name] · [Date]
~ Period checked; Place = [Place checked]; Papers seen
# In short
[What you found, in three lines]
# What was found
= Finding, How serious, Advice, Answer from the department | 5 | w 30 14 28 28
# Done since the last check
-
^ Checked by; Department head
@@ stock-count | i-hash | Stock count report | Counted beside the books
S [Shop or store name] · [Count date]
= Item, In the books, Counted, Difference, Value (₹) | 8 | w 32 17 17 17 17 | sum 4 5
# Why there is a difference
-
# Damaged or out of date
= Item, Quantity, What to do | 3 | w 46 20 34
^ Counted by; Checked by
@@ dues-report | i-warn | Money owed to us | Who owes, how much, how long
S [Company name] · [Date]
= Customer, Up to 30 days (₹), 31 to 60 (₹), 61 to 90 (₹), Over 90 (₹) | 6 | w 32 17 17 17 17 | sum 2 3 4 5
# Calls and letters sent
= Customer, What they said, Pay by | 4 | w 32 44 24
# Doubtful
-
@@ fund-use | i-bucket | Use of funds report | For a grant or a loan
T How [Name of the fund] was used
S [Name of your group] · [Period]
% Received = ₹[Received amount]; Spent = ₹[Spent amount]; Left = ₹[Left amount]
= For what, Allowed (₹), Spent (₹), Bill numbers | 5 | w 34 20 20 26 | sum 2 3
# What was achieved
-
We say that the money was used only for what it was given for.
^ Prepared by; Treasurer; President
@@ petty-cash-report | i-dot | Petty cash report | Small money, all of it
S [Office name] · [Period]
~ Money at the start = ₹[Starting amount]; Added = ₹[Added amount]
= Date, For what, Paid to, Amount (₹) | 8 | w 18 38 22 22 | sum 4
~ Money left = ₹[Left amount]; Counted by
^ Kept by; Checked by
@@ investment-review | i-up | Project money review | What was put in and what came back
T [What the money was put into]
S [Your name] · [Date]
~ Put in = ₹[Amount put in]; Since = [Start date]; Came back so far = ₹[Amount received]
# Year by year
= Year, Put in (₹), Came back (₹) | 4 | w 34 33 33 | sum 2 3
# What went as planned
-
# What did not
-
# What to do now
[Your advice]
@@ cost-saving | i-down | Cost saving report | Where money can be saved
S [Department] · [Date]
= Where, Costs now (₹), Could cost (₹), Saving a year (₹), How | 6 | w 24 17 17 20 22 | sum 2 3 4
# Do these first
1.
1.
1.
# What we should not cut
-
@@ treasurer-report | i-user | Treasurer's report | For a club, society or committee
S [Name of your group] · [Period]
% At the bank = ₹[Bank amount]; In cash = ₹[Cash amount]
# Money in
= From, Amount (₹) | Members' fees; Gifts; Events; Interest | w 68 32 | sum 2
# Money out
= For, Amount (₹) | 5 | w 68 32 | sum 2
# To know
-
The books are open to any member on [Day and time].
^ Treasurer; President
`);

Starts.reports('People and training', `
@@ hiring-report | i-people | Hiring report | From adverts to joining
S [Department] · [Period]
% Posts open; Filled; Days to fill one
= Post, Applied, Met, Offered, Joined | 5 | w 36 16 16 16 16 | sum 2 3 4 5
# Where good people came from
-
# Hard to fill, and why
-
@@ interview-report | i-user | Interview report | One person, fair marks
S [Candidate name] · [Interview date]
~ Post = [Job title]; Met by = [Interviewer name]; Experience; Can join from
= , Marks out of 5, Why | Knows the work; Explains clearly; Works with others; Solves problems; Wants this job | w 34 20 46
# Best thing
[Best thing about them]
# Doubt
[Your doubt, if any]
[] Choose
[] Meet again
[] Do not choose
!note Judge only what the job needs. Never write about family, religion, health or plans for children.
@@ training-report | i-book | Training report | Who came and what changed
T [Course name]
S [Training date] · [Trainer name]
% Invited; Came; Average mark
# What was taught
-
# Before and after
= Name, Mark before, Mark after | 6 | w 50 25 25
# What people said
-
# Still needed
-
^ Trainer; Manager
@@ staff-review | i-star | Staff review report | A year, told fairly
S [Employee name] · [Period]
~ Post = [Job title]; Works for = [Manager name]; Joined = [Joining date]
# Goals and results
= Goal, Result, Marks out of 5 | 4 | w 38 42 20
# Strong points
-
# Could be better
-
# Help we will give
-
# In the employee's words
_ 3
^ Employee; Manager
@@ exit-report | i-share | Exit interview report | Why people leave
S [Employee name] · [Date]
~ Post = [Job title]; Worked here; Last day = [Last working day]
# Main reason for leaving
[Main reason]
# What was good
-
# What was not
-
# What would have made them stay
[What would have made them stay]
# What we should change
= Change, Who, By when | 2 | w 56 22 22
@@ attendance-report | i-todo | Attendance report | Days present and late
S [Department] · [Month and year]
= Name, Present, Absent, Leave, Late | 8 | w 40 15 15 15 15 | sum 2 3 4 5
# People to talk to
-
^ Prepared by; Checked by
@@ overtime-report | i-clock | Overtime report | Hours, rate and reason
S [Department] · [Month and year]
= Name, Hours, Rate (₹), To pay (₹), Reason | 6 | w 26 14 16 18 26 | sum 2 4
# Why it was needed
[Why it was needed]
# How to need less
-
^ Manager; Accounts
@@ staff-survey-report | i-chart | Staff survey report | How people feel at work
S [Company name] · [Month and year]
% Asked; Answered; Average score = [Average score] of 5
= , Score, Last time | I know what is expected of me; I have what I need; My manager helps me; I am paid fairly; I would tell a friend to work here | w 60 20 20
# In their words
> “[What one person said]”
# What we will do
= Step, Who, By when | 3 | w 56 22 22
!note Do not name anybody, or give a detail that shows who wrote it.
@@ probation-report | i-check | End of trial period report | Keep, wait or part
S [Employee name] · [Date]
~ Post = [Job title]; Joined = [Joining date]; Trial ends = [Trial end date]
= , Good, Fair, Weak | Quality of work; Speed; Learning; Working with others; On time | w 40 20 20 20
# In short
[What you think, in three lines]
[] Make permanent
[] Three more months
[] End
^ Manager; Employee
@@ skills-report | i-tools | Team skills report | Who can do what
S [Department] · [Date]
= Name, Skill 1, Skill 2, Skill 3, Skill 4 | 7 | w 32 17 17 17 17
Write 0 for not yet, 1 for with help, 2 for alone, 3 for can teach others.
# Only one person can do this
-
# Training to plan
= Skill, For whom, By when | 3 | w 40 36 24
@@ intern-report | i-user | Report on an intern | For the student's college
S [Student name] · [Start date] to [End date]
~ College = [College name]; Department; Guided by = [Your name]
# What the student did
-
# How it went
= , Marks out of 5 | On time; Learning; Quality of work; With other people; Own ideas | w 65 35
# To the student
[What you want to say to the student]
^ Guide; Company seal
@@ discipline-report | i-shield | Enquiry report | Facts first, both sides heard | L
S Matter of [Employee name] · [Date]
~ What is said to have happened; Date and place; Looked into by = [Your name]
# People heard
= Name, Date, What they said | 4 | w 26 20 54
# What the papers show
-
# What the employee says
[What the employee says]
# What I find to be true
1.
1.
# Advice
[Your advice]
^ Looked into by; Seen by the employee
`);

Starts.reports('Health and safety', `
@@ accident-report | i-warn | Accident report | A person was hurt
~ Date and time = [Accident date], [Accident time]; Place = [Accident place]; Person hurt = [Name of the person hurt]; Work they do; Reported by = [Your name]
# What happened
[What happened]
# The injury
[The injury]
# First aid and doctor
= Time, What was done, By whom | 3 | w 18 54 28
# Who saw it
= Name, Phone | 2 | w 60 40
# Photos
? The place; What caused it
# So that it does not happen again
= Step, Who, By when | 3 | w 56 22 22
^ Reported by; Safety officer; Manager
@@ near-miss | i-warn | Near miss report | Nobody was hurt this time
S [Date it happened] · [Place it happened]
# What nearly happened
[What nearly happened]
# What could have come of it
[] A small injury
[] A serious injury
[] Damage only
# Why
-
# What must change
= Change, Who, By when | 2 | w 56 22 22
!tip Nobody is blamed for a report like this. It may save the next person.
@@ fire-drill | i-warn | Fire drill report | How long, and what went wrong
S [Building name] · [Drill date]
~ Alarm at = [Alarm time]; Everyone out at = [Everyone out time]; Minutes taken; People in the building; People counted outside
= , Yes, No, Note | Alarm heard everywhere; Exits open and clear; Lifts not used; Helped those who need help; Everyone counted; Nobody went back in | w 44 12 12 32
# What to do better
-
Next drill: [Next drill date]
^ Led by; Building manager
@@ safety-walk | i-shield | Safety walk report | Walk round, look, write
S [Place checked] · [Date]
= Look at, Good, Not good, What to do | Floors dry and clear; Wires and plugs; Exits; Fire extinguishers; Machine guards; First aid box; Helmets, gloves and shoes; Drinking water and toilets | w 36 12 14 38
# Stop at once
!stop [Anything that is dangerous right now, or none]
# To put right
= What, Who, By when | 4 | w 56 22 22
^ Walked by; Department head
@@ first-aid-report | i-plus | First aid report | Every use of the box
S [Place name] · [Month and year]
= Date, Name, What was wrong, What was given, By | 8 | w 14 22 26 24 14
~ Box last filled on; To be bought
@@ hazard-report | i-warn | Danger report | One danger, seen and told
S [Date] · [Your name]
~ Where = [Where the danger is]; First seen; Told to
# What is dangerous
[What is dangerous]
? Photo; Photo
# Until it is repaired
[What you did to keep people away]
~ Put right on; Put right by; Checked by
@@ risk-assessment | i-search | Risk assessment | Before a job begins
T Before we start: [Job to be done]
S [Place of the work] · [Date]
= What could hurt someone, Who, What we do about it, Left risk | 6 | w 30 18 38 14
Write High, Medium or Low for the risk that is left.
# Everyone on this job must wear
[] Helmet
[] Gloves
[] Safety shoes
[] Eye cover
[] Belt and rope
# If something goes wrong
Call [Emergency phone]. The nearest hospital is [Nearest hospital].
^ Prepared by; Workers told by
@@ toolbox-talk | i-speaker | Safety talk report | Ten minutes before work
S [Topic] · [Date]
~ Given by = [Your name]; Place; Minutes
# What was said
-
# What the workers asked
-
# Who was there
= Name, Signature | 8 | w 55 45
@@ health-camp | i-sparkle | Health camp report | People seen and next steps
S [Place of the camp] · [Camp date]
% People seen; Sent to a hospital; Medicines given
# Who came
= , Men, Women, Children | New; Came before | w 34 22 22 22 | sum 2 3 4
# What people came for
= Reason, How many | 6 | w 70 30 | sum 2
# To follow up
-
!note Do not write a patient's name in this report.
^ Doctor in charge; Organiser
@@ hygiene-report | i-sparkle | Cleanliness report | Kitchen, ward, school or office
S [Place checked] · [Date]
= Area, Clean, Not clean, Note | Floors; Walls and windows; Toilets; Wash basins and soap; Kitchen; Waste bins; Drains; Water tank | w 34 14 16 36
# To be cleaned again
-
? Photo; Photo
^ Checked by; In charge
@@ water-quality | i-bucket | Water check report | Where, when and the result
S [Place checked] · [Date]
~ Taken by = [Your name]; Sent to = [Laboratory name]; Taken on = [Sample date]
= Place, Colour and smell, Result from the laboratory, Safe? | 4 | w 28 26 28 18
# What must be done
-
!warn Until the result is good, boil the water or bring it from another place.
@@ safety-year | i-chart | Yearly safety report | A year in numbers
S [Company name] · [Year]
% Accidents; Days lost; Near misses told
= Month, Accidents, Near misses, Drills, People trained | 12 | w 24 19 19 19 19 | sum 2 3 4 5
# What we learnt
-
# Next year
= Goal, Who, By when | 3 | w 56 22 22
`);

Starts.reports('Checks and inspections', `
@@ vehicle-check | i-move | Vehicle inspection report | Before a trip or a sale
S [Vehicle number] · [Date]
~ Kind of vehicle; Kilometres; Driver; Insurance until; Pollution paper until
= Part, Good, Not good, Note | Tyres and spare; Brakes; Lights and horn; Engine oil; Water; Battery; Mirrors and glass; Wipers; Seat belts; Tools and jack | w 34 12 14 40
? Front; Back
? Left side; Right side
[] Safe to drive
[] Repair first
^ Checked by; Driver
@@ machine-check | i-tools | Machine inspection report | One machine, top to bottom
S [Machine name] · [Date]
~ Number = [Machine number]; Place; Last service; Hours run
= Part, State, What to do | 7 | w 30 30 40
~ Noise; Heat; Oil leak; Guard in place
# Stop using it?
[] No
[] Yes, until it is repaired
^ Checked by; In charge
@@ quality-check | i-check | Quality inspection report | Looked at, passed, refused
S [Product name] · Batch [Batch number]
% Checked; Passed; Refused
= Test, Should be, Is, Pass? | 6 | w 32 24 24 20
# What was wrong
= Fault, How many, Why | 4 | w 40 20 40 | sum 2
# What to do with the refused ones
[] Repair
[] Sell as seconds
[] Throw away
^ Checked by; Approved by
@@ goods-in | i-import | Goods received report | What came, beside what was ordered
S [Supplier name] · [Date received]
~ Order number; Bill number; Vehicle number; Received by = [Your name]
= Item, Ordered, Came, Damaged, Taken | 6 | w 36 16 16 16 16 | sum 2 3 4 5
# Note for the supplier
[Note for the supplier]
^ Received by; Driver
@@ house-inspection | i-home | House inspection report | Room by room, with photos
S [House address] · [Date]
= Room, Walls and roof, Doors and windows, Wires and lights, Water | Hall; Kitchen; Bedroom 1; Bedroom 2; Bathroom; Outside | w 20 20 20 20 20
# Cracks, damp and leaks
? Photo; Photo
? Photo; Photo
# Repairs, most urgent first
1.
1.
1.
~ Meter readings; Keys seen
^ Looked at by; Owner
@@ kitchen-check | i-smile | Kitchen inspection report | For a hotel, hostel or canteen
S [Kitchen name] · [Date]
= Look at, Good, Not good, Note | Hands washed and hair covered; Raw and cooked food apart; Fridge cold enough; Food covered; Dates on packets; Floor and drains; No insects or rats; Waste covered; Clean water; Gas pipe | w 38 12 14 36
~ Fridge temperature; Freezer temperature
# Food thrown away
= Food, How much, Why | 2 | w 40 24 36
^ Checked by; Head cook
@@ electrical-check | i-sparkle | Electrical inspection report | Boards, wires and earth |
S [Building name] · [Date]
~ Checked by = [Electrician name]; Licence number
= Item, Good, Not good, Note | Main switch; Trip switch works; Earth; Wires and joints; Plugs; Overloaded points; Fans and lights; Generator or battery | w 34 12 14 40
!stop Turn off at once: [What to turn off, or nothing]
# To be repaired
= What, How urgent, Cost (₹) | 4 | w 50 24 26 | sum 3
@@ site-inspection | i-search | Site inspection report | Outside work, on the day
S [Site name] · [Inspection date]
~ Weather; Workers present; Met = [Who you met]; Work seen
# Seen
= Work, As planned?, Note | 5 | w 34 22 44
# Photos
? Photo; Photo
? Photo; Photo
# Orders given
1.
1.
^ Inspected by; For the contractor
@@ asset-check | i-tag | Asset check report | Is it all still here?
S [Office or school name] · [Date]
= Item, Number, Place, Found?, State | 9 | w 28 18 22 14 18
# Missing
-
# To be sold or thrown away
-
^ Checked by; Approved by
@@ school-inspection | i-book | School visit report | Rooms, lessons and safety
S [School name] · [Visit date]
~ Head = [Name of the head]; Children on the list; Children present; Teachers present
= , Good, Fair, Poor | Classrooms; Toilets; Drinking water; Library; Playground; Midday meal; Records | w 40 20 20 20
# A lesson I saw
[A lesson you saw]
# What is good here
-
# Advice
-
^ Visited by; Head of the school
@@ lift-check | i-up | Lift, pump and generator check | For a building
S [Building name] · [Month and year]
= , Working?, Last service, Next service, Note | Lift 1; Lift 2; Water pump; Generator; Fire pump; Gate motor | w 20 16 20 20 24
# Complaints this month
-
# Company called
= Date, For what, Came on, Cost (₹) | 3 | w 20 38 20 22 | sum 4
@@ audit-visit | i-write | Visit to a branch or partner | Ten things to look at
S [Place visited] · [Visit date]
= Question, Yes, No, Seen where | Papers up to date; Money counted and correct; Stock counted and correct; Staff trained; Customers treated well; Clean and tidy; Safety things in place; Complaints answered | w 44 12 12 32
# Marks
~ Total yes; Last visit
# To put right before the next visit
= What, Who, By when | 4 | w 56 22 22
`);
