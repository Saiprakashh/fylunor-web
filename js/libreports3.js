/* Fylunor — two hundred more reports, part three: factory, customers, property,
 * and the short ones that fit on a page.
 * How they are written is at the top of js/libreports.js.
 */
Starts.reports('Factory and stores', `
@@ production-daily | i-tools | Daily production report | Target, made and stopped
S [Factory or line name] · [Date]
% Target; Made; Refused
= Hour, Target, Made, Why less | 8 | w 18 18 18 46 | sum 2 3
# Machines that stopped
= Machine, Minutes, Why | 3 | w 34 18 48 | sum 2
~ Workers; Overtime hours
^ Supervisor; Manager
@@ production-month | i-chart | Monthly production report | By product, with waste
S [Factory name] · [Month and year]
= Product, Planned, Made, Refused, Waste (kg) | 6 | w 32 17 17 17 17 | sum 2 3 4 5
# Why we made more or less
-
# Next month
= Product, Plan | 4 | w 65 35 | sum 2
@@ downtime | i-clock | Stopped machine report | Hours lost, and the reasons
S [Month and year]
= Machine, Times stopped, Hours lost, Main reason | 6 | w 30 18 18 34 | sum 2 3
# The machine that costs us most
[Which machine, and why]
# What to do
= Step, Cost (₹), By when | 3 | w 52 24 24
@@ waste-report | i-trash | Waste report | What is thrown away, and why
S [Place name] · [Period]
= What, How much, Worth (₹), Why | 6 | w 28 20 20 32 | sum 3
# Can be used or sold
-
# How to waste less
= Step, Who, By when | 3 | w 56 22 22
@@ store-issue | i-share | Stores report | In, out and what is low
S [Store name] · [Date]
= Item, At the start, Came, Given out, Left | 9 | w 36 16 16 16 16
# To order now
= Item, Left, Order | 5 | w 50 25 25
^ Storekeeper; Manager
@@ dispatch-report | i-move | Dispatch report | What left, on which vehicle
S [Date]
= Order, Customer, Boxes, Vehicle, Left at | 8 | w 18 30 14 22 16 | sum 3
# Not sent, and why
-
^ Dispatched by; Security
@@ supplier-score | i-star | Supplier report | On time, right and fair
S [Period]
= Supplier, On time, Right quantity, Good quality, Price, Total | 7 | w 30 14 14 14 14 14
Give each 1 to 5.
# Keep
-
# Talk to
-
# Stop buying from
-
@@ maintenance-month | i-tools | Maintenance report | Planned work, and surprises
S [Place name] · [Month and year]
= Machine, Work planned, Done on, Next due | 7 | w 26 36 19 19
# Repairs we did not plan
= Machine, What broke, Cost (₹) | 4 | w 28 48 24 | sum 3
~ Parts to buy
@@ tool-report | i-tools | Tools report | Given, returned and broken
S [Date]
= Tool, Given to, Out, Back, State | 9 | w 26 26 14 14 20
# To repair or buy
-
@@ packing-report | i-square | Packing report | Boxes, weight and labels
S Order [Order number] · [Date]
= Box, What is inside, Quantity, Weight (kg) | 8 | w 14 46 20 20 | sum 3 4
[] Counted twice
[] Labels right
[] Bill inside
[] Sealed
^ Packed by; Checked by
`);

Starts.reports('Customers and service', `
@@ support-week | i-smile | Customer help report | Questions, answers and waiting time
S Week ending [Week end date]
% Asked; Answered; Still open
= What about, How many, Usual answer | 6 | w 34 18 48 | sum 2
~ Longest wait; Average wait
# What would stop people having to ask
-
@@ returns-report | i-undo | Returns report | What came back, and why
S [Month and year]
= Item, How many, Why, What we did, Cost (₹) | 7 | w 26 14 24 20 16 | sum 2 5
# Same reason, again and again
-
@@ customer-account | i-user | Customer account report | One customer, one page
T [Customer name]
S [Your name] · [Date]
~ Customer since = [Customer since date]; Buys; Contact; Owes = ₹[Amount due]
= Year, Bought (₹), Orders | 3 | w 34 33 33 | sum 2 3
# What they like
-
# What worries me
-
# Plan for this year
= Step, Who, By when | 3 | w 56 22 22
@@ clinic-day | i-plus | Clinic day report | Patients, money and medicines
S [Clinic name] · [Date]
% Patients; New; Came again
= , How many | Fever; Injury; Check-up; Vaccination; Other | w 65 35 | sum 2
~ Fees = ₹[Fees amount]; Medicines sold = ₹[Medicines amount]
# To order
-
!note Numbers only. Keep patients' names out of this report.
@@ salon-report | i-sparkle | Salon or parlour report | Work by person
S [Shop name] · [Date]
= Person, Customers, Work (₹), Sold (₹) | 6 | w 34 22 22 22 | sum 2 3 4
# Things running low
-
# Bookings for tomorrow
= Time, Name, For | 6 | w 20 40 40
@@ tuition-report | i-book | Tuition report for parents | One child, one month
S [Student name] · [Month and year]
~ Subject; Days came; Teacher = [Your name]
# What we did
-
= Test, Marks, Out of | 4 | w 50 25 25 | sum 2 3
# Doing well
[What is going well]
# Needs practice
[What needs practice]
# How you can help at home
-
@@ gym-progress | i-up | Fitness progress report | Trainer to member
S [Member name] · [Date]
~ Goal; Trainer = [Your name]; Days came
= , At the start, Last month, Now | Weight (kg); Waist (cm); Chest (cm); Arm (cm); Push-ups; Minutes of running | w 34 22 22 22
# Next month
-
!tip Speak to a doctor before a hard programme, or if something hurts.
@@ property-visit | i-home | Property visit report | Shown to a buyer or tenant
S [Property address] · [Visit date]
~ Shown to = [Customer name]; Price = ₹[Asking price]; Rooms; Area
= , Good, Fair, Poor | Light and air; Water; Noise; Parking; Road; Neighbours | w 40 20 20 20
# What they said
[What the customer said]
# Next step
[Next step]
@@ rental-income | i-budget | Rental income report | For a landlord
S [Owner name] · [Year]
= Place, Tenant, Rent a month (₹), Received (₹), Due (₹) | 6 | w 26 23 17 17 17 | sum 3 4 5
# Repairs
= Place, What, Cost (₹) | 5 | w 28 48 24 | sum 3
~ Agreements ending soon
`);

Starts.reports('Short, on one page', `
@@ one-page | i-doc | One-page report | For someone with two minutes
T [What this is about]
S [Your name] · [Date]
!key [The one thing to know]
# Why
[Why, in two lines]
# Numbers
% [First thing measured]; [Second thing measured]; [Third thing measured]
# What I ask of you
[What you ask]
@@ three-point | i-list | Three points report | Good, bad, next
T [What this is about]
S [Your name] · [Date]
# Good
1.
1.
1.
# Not good
1.
1.
1.
# Next
1.
1.
1.
@@ status-colour | i-dot | Red, amber, green report | State at a glance
T Where things stand
S [Department] · [Date]
= What, State, Why, Who | 9 | w 32 14 34 20
!note Green: as planned. Amber: needs care. Red: needs help today.
@@ swot | i-shapes | Strong and weak points report | Four boxes and a plan
T [Company, product or idea]
S [Your name] · [Date]
= Strong points, Weak points | 4 | w 50 50
= Chances, Dangers | 4 | w 50 50
# So we will
= Step, Who, By when | 3 | w 56 22 22
@@ problem-solution | i-search | Problem and answer report | What, why, how
T [The problem]
S [Your name] · [Date]
# Who it hurts, and how
[Who it hurts, and how]
# Why it happens
-
# Three ways to solve it
= Way, Cost (₹), Time, Good and bad | 3 | w 28 18 18 36
# My choice
!done [Your choice and why]
@@ before-after | i-compare | Before and after report | For work that shows
T [What was done]
S [Place name] · [Date]
? Before; After
? Before; After
# What we did
-
~ Time taken; Cost = ₹[Total cost amount]; Done by
@@ quarterly | i-chart | Quarterly report | Three months, beside the last three
S [Company or department name] · [Quarter]
% Income = ₹[Income amount]; Costs = ₹[Costs amount]; Left = ₹[Left amount]
= , This quarter, Last quarter, Same time last year | Income (₹); Costs (₹); Customers; Staff | w 28 24 24 24
# What happened
[What happened]
# What we expect
[What you expect]
@@ yearly-company | i-board | Yearly company report | Twelve months for owners and staff
T [Company name]: the year [Year]
toc
# A word from [Name of the head]
[A word from the head]
# The year in numbers
% Income = ₹[Income amount]; Customers; People
= , This year, Last year | Income (₹); Costs (₹); Profit (₹); Tax (₹) | w 40 30 30
# What we did
-
# What we learnt
-
# Our people
[About your people]
# Next year
= Goal, Who, By when | 4 | w 56 22 22
Thank you to everyone who worked with us and bought from us.
@@ board-report | i-people | Report for the board | Before a board meeting
T Report to the board
S [Company name] · [Meeting date]
!key Decision needed: [Decision needed]
# Since the last meeting
-
# Money
= , Planned (₹), Actual (₹) | Income; Costs; Money at the bank | w 40 30 30
# People, law and risk
-
# Next three months
= What, By when | 4 | w 70 30
@@ investor-update | i-up | Update for investors | Honest, every month
T [Company name]: [Month and year]
% Income = ₹[Income amount]; Customers; Months of money left
# In one line
[The month in one line]
# Good news
-
# Bad news
-
# How you can help
-
@@ observation | i-search | Observation report | Watch, write, then think
T [What was watched]
S [Your name] · [Date] · [Place name]
= Time, What I saw or heard | 8 | w 20 80
# What I think it means
[What you think it means]
# What I still want to know
-
!tip Keep what you saw apart from what you think.
@@ witness | i-write | Statement of what I saw | In your own words
T What I saw
~ Name = [Your name]; Phone = [Your phone]; Date and time = [Date it happened], [Time it happened]; Place = [Place it happened]
# In my own words
[What you saw]
# Who else was there
-
This is true, as far as I remember.
^ Signature and date
@@ news-report | i-board | News report | For a school paper or a group
T [Headline]
S By [Your name] · [Date]
[Who, what, when and where, in two lines]
[What happened, with more detail]
> “[What one person said]”
[What happens next]
? Photo; Photo
@@ interview-writeup | i-speaker | Interview write-up | Questions and answers
T A talk with [Person interviewed]
S By [Your name] · [Date]
[Who they are, in two lines]
# [First question]
[First answer]
# [Second question]
[Second answer]
# [Third question]
[Third answer]
# In short
[What stayed with you]
@@ film-review | i-star | Film, book or place review | What it is and whether to go
T [What is reviewed]
S By [Your name] · [Date]
~ Kind; Length or price; For whom
# What it is
[What it is]
# What is good
-
# What is not
-
# Stars
☆ ☆ ☆ ☆ ☆
[Would you tell a friend?]
@@ weather-report | i-cloud | Weather record | A week or a month
S [Place name] · [Month and year]
= Date, Highest, Lowest, Rain, Sky | 15 | w 20 18 18 18 26
~ Hottest day; Coldest day; Total rain
`);
