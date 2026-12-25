/* Fylunor — two hundred more templates, part one: planners, lists, home, office
 * and business.
 *
 * Read by js/starts.js, with the marks explained at the top of js/libreports.js
 * and three more:
 *   : 24 words         centred, that many points; ":b 24" bold, ":c 24" in the colour
 *   gap 30             empty space, in points
 *   T -                no title: the page is all in the centred lines
 * Flags: land (sideways), frame (a border round the page), L (not law).
 */
Starts.papers('Planners', `
@@ week-plan | i-clock | Weekly planner | Seven days on one page | land
S Week of [Week start date]
= , Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, Sunday | Morning; Afternoon; Evening | w 16 12 12 12 12 12 12 12 | h 5
# This week I must
[]
[]
[]
@@ month-plan | i-chart | Monthly planner | Five weeks of empty boxes | land
S [Month and year]
= Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, Sunday | 5 | w 14 14 14 14 14 15 15 | h 3
~ Birthdays; Bills to pay; Do not forget
@@ year-plan | i-board | Year at a glance | Twelve months, a few lines each | land
S [Year]
= January, February, March, April | 1 | w 25 25 25 25
= May, June, July, August | 1 | w 25 25 25 25
= September, October, November, December | 1 | w 25 25 25 25
@@ hour-plan | i-clock | Hour by hour planner | From six to ten
S [Date]
= Time, Plan, Done | 6:00; 7:00; 8:00; 9:00; 10:00; 11:00; 12:00; 13:00; 14:00; 15:00; 16:00; 17:00; 18:00; 19:00; 20:00; 21:00; 22:00 | w 16 66 18
@@ habit-month | i-todo | Habit tracker | Four weeks, a box a day | land
S [Month and year]
= Habit, Week 1, Week 2, Week 3, Week 4 | 8 | w 28 18 18 18 18
Put a mark for every day you did it. Missing one day is fine. Try not to miss two.
@@ goal-plan | i-star | Goal planner | One goal, small steps
T My goal: [Goal]
~ By when = [Goal date]; Why it matters
# Steps
= Step, By when, Done | 6 | w 60 22 18
# What may stop me, and what I will do
-
# When I get there I will
_ 1
@@ study-plan | i-book | Study planner | Subjects, hours and tests
S [Your name] · Exam on [Exam date]
= Subject, Chapters left, Hours a week, Test myself on | 7 | w 34 22 22 22 | sum 2 3
# Today
[]
[]
[]
!tip Study for 45 minutes, rest for 10. Test yourself more than you read.
@@ revision-plan | i-undo | Revision planner | The same topic three times
S [Exam name] · [Exam date]
= Topic, First time, Second time, Third time, Sure? | 12 | w 36 17 17 17 13
@@ meal-plan | i-smile | Weekly meal plan | Breakfast to dinner, with a shopping list
S Week of [Week start date]
= Day, Breakfast, Lunch, Dinner | Monday; Tuesday; Wednesday; Thursday; Friday; Saturday; Sunday | w 19 27 27 27
# To buy
[]
[]
[]
[]
@@ workout-plan | i-up | Exercise planner | What, how many, how it felt
S Week of [Week start date]
= Day, Exercise, Sets and times, Minutes, How it felt | Monday; Tuesday; Wednesday; Thursday; Friday; Saturday; Sunday | w 18 30 20 14 18 | sum 4
!tip Stop if it hurts. See a doctor before you begin something hard.
@@ money-plan | i-budget | Monthly money plan | In, out and saved
S [Month and year]
= Money in, Planned (₹), Real (₹) | 3 | w 46 27 27 | sum 2 3
= Money out, Planned (₹), Real (₹) | Rent or loan; Food; School; Electricity and phone; Travel; Medicines; Clothes; Fun; Savings | w 46 27 27 | sum 2 3
~ Left at the end = ₹[Left amount]
@@ savings-plan | i-up | Savings chart | Colour a box for every step
T Saving for [What you are saving for]
~ I need = ₹[Amount needed]; By = [Goal date]; Each month = ₹[Monthly amount]
= Date, Put in (₹), Total so far (₹) | 12 | w 34 33 33 | sum 2
@@ bill-calendar | i-receipt | Bill planner | What is due, and is it paid?
S [Year]
= Bill, Due on, Amount (₹), Jan, Feb, Mar, Apr, May, Jun | 9 | w 26 14 18 7 7 7 7 7 7
@@ travel-plan | i-turnpage | Trip planner | Bookings, days and money
T Trip to [Place to visit]
S [Start date] to [End date]
= Booked, Number, Paid (₹) | Tickets; Hotel; Car; Other | w 34 38 28 | sum 3
= Day, Plan, Eat at | 6 | w 14 54 32
# Papers
[] Tickets
[] Identity cards
[] Insurance
[] Money and cards
@@ cleaning-plan | i-sparkle | Cleaning planner | Daily, weekly, monthly
= Every day, Every week, Every month | 7 | w 34 33 33
~ Who does what
@@ garden-plan | i-sparkle | Garden planner | Plant, water and pick
S [Year]
= Plant, Sown on, Water, Ready by, Note | 9 | w 24 17 17 17 25
@@ content-plan | i-share | Post planner | For a page or a channel
S [Month and year]
= Date, Topic, Kind, Words ready, Picture ready, Posted | 12 | w 14 34 14 13 13 12
@@ prayer-gratitude | i-smile | Thankful page | Three good things a day
S Week of [Week start date]
= Day, One, Two, Three | Monday; Tuesday; Wednesday; Thursday; Friday; Saturday; Sunday | w 19 27 27 27
# The best moment of the week
_ 2
`);

Starts.papers('Checklists', `
@@ packing-list | i-check | Packing list | For a trip of a few days
T Packing for [Place to visit]
# Papers and money
[] Tickets
[] Identity card
[] Cards and cash
# Clothes
[] Shirts and trousers
[] Inner wear and socks
[] Night clothes
[] Warm clothes
# To wash
[] Toothbrush and paste
[] Soap and shampoo
[] Towel
# Do not forget
[] Phone charger
[] Medicines
[] Glasses
[] House locked, gas and taps closed
@@ moving-list | i-move | Moving house checklist | Eight weeks to the first night
T Moving on [Moving date]
# A month before
[] Tell the owner or the society
[] Get prices from three movers
[] Tell the school
[] Give away what you do not need
# A week before
[] Pack and number the boxes
[] Change the address at the bank
[] Close or move gas, internet and milk
[] Take meter readings and photos
# On the day
[] Keep papers and jewellery with you
[] Count the boxes
[] Return the keys and take a receipt
# In the new home
[] Change the locks
[] Check water, lights and gas
@@ wedding-list | i-star | Wedding checklist | From six months to the day
T Wedding of [Names of the couple]
S [Wedding date]
# Six months before
[] Money plan
[] Date and hall
[] Guest list
# Three months before
[] Food
[] Clothes and jewellery
[] Photos and video
[] Cards printed
# One month before
[] Cards sent
[] Rooms and travel for guests
[] Beauty and mehendi
# The last week
[] Call everyone who is working on the day
[] Cash in envelopes
[] A bag with pins, medicines and water
@@ party-list | i-smile | Birthday party checklist | Cake to thank-you
T Party for [Name of the child]
S [Party date]
[] Guest list
[] Place
[] Cake
[] Food and drinks
[] Plates and glasses
[] Games
[] Music
[] Return gifts
[] Camera charged
[] Matches and candles
[] Someone to help
[] Thank everyone
@@ event-list | i-board | Event day checklist | For whoever is in charge
T [Event name]: the day
S [Event date]
= Time, What, Who, Done | 12 | w 16 46 24 14
# Phone numbers
= For, Name, Phone | Sound; Food; Electrician; Doctor | w 28 40 32
@@ exam-list | i-write | Exam day checklist | The night before, and the morning
# The night before
[] Hall ticket
[] Identity card
[] Two pens, pencil, eraser and scale
[] Watch
[] Way to the centre checked
[] Alarm set
[] Sleep on time
# In the morning
[] Eat something light
[] Water bottle
[] Leave 30 minutes early
[] Phone off
# In the hall
[] Read the whole paper first
[] Easy questions first
[] Roll number on every sheet
@@ baby-list | i-smile | Hospital bag for a baby | For mother, baby and father
# For the mother
[] Papers and reports
[] Two loose dresses
[] Slippers
[] Toothbrush and soap
[] Snacks and water
# For the baby
[] Four soft clothes
[] Nappies
[] Blanket and cap
[] Soft towel
# For whoever comes along
[] Phone charger
[] Cash and card
[] A change of clothes
!tip Pack it a month early, and ask your hospital for its own list.
@@ first-aid-list | i-plus | First aid box | What to keep, and the date to check
~ Kept at; Checked on = [Date]
= Item, How many, Good until | Plasters; Clean cotton; Bandages; Tape; Scissors; Thermometer; Gloves; Antiseptic; Salt and sugar packets | w 46 24 30
# Phone numbers
= Doctor, Hospital, Neighbour | 1 | w 33 33 34
@@ emergency-bag | i-warn | Emergency bag | Flood, storm or earthquake
[] Water for three days
[] Dry food
[] Torch and batteries
[] Power bank
[] Copies of papers in a plastic bag
[] Medicines
[] Cash in small notes
[] Warm clothes
[] Whistle
[] Things for a baby, if there is one
~ We will meet at; Call outside our town
!key Check it every six months. Change the water and the food.
@@ car-list | i-move | Car check before a long drive | Ten minutes that save a day
[] Tyres and the spare
[] Brakes
[] Lights and horn
[] Oil
[] Water
[] Wipers
[] Battery
[] Jack and tools
[] Papers and insurance
[] First aid box
[] Water to drink
[] Driver has slept well
@@ house-buy | i-home | Buying a home: what to look at | Visit twice, once in the rain
T Looking at [House address]
# The house
[] Walls dry, no cracks
[] Water runs well
[] Enough light and air
[] Doors and windows close
[] Plugs work
# Around it
[] Noise at night
[] Road and parking
[] School, shop and hospital
[] Water in the rains
# The papers
[] Owner's name is right
[] No loan on it
[] Plan was approved
[] Tax is paid
[] A lawyer has read them
~ Price asked = ₹[Asking price]; My price = ₹[Your offer]
@@ website-list | i-link | Website launch checklist | Before you tell the world
[] Every page read by someone else
[] Phone number and address right
[] Works on a phone
[] Forms send a message
[] Pictures load quickly
[] Privacy page
[] Titles and descriptions
[] A copy is kept safely
[] Old links lead somewhere
[] Tried in two browsers
@@ new-staff-list | i-people | First day of a new employee | Nothing forgotten
T Welcome, [Employee name]
S [Joining date]
# Before they come
[] Desk, chair and computer
[] Email and passes
[] Someone to look after them
# On the first day
[] Papers and bank details
[] Round of the office
[] Lunch with the team
[] Safety rules
# In the first month
[] What is expected, in writing
[] A talk after a week
[] A talk after a month
@@ leaving-staff-list | i-share | Last day of an employee | Things, passwords and thanks
T Goodbye, [Employee name]
S [Last working day]
[] Work handed over
[] Laptop, phone and card returned
[] Keys returned
[] Passwords changed
[] Email closed or sent on
[] Last salary worked out
[] Papers and certificate given
[] Thanked properly
@@ shop-list | i-tag | Shopping list | By shelf, so nothing is missed
S [Date]
= Vegetables and fruit, Milk and eggs, Rice and flour | 6 | w 34 33 33
= Spices and oil, Soap and cleaning, Other | 6 | w 34 33 33
~ Money for it = ₹[Money amount]
@@ photo-list | i-camera | Photo list for an event | Faces nobody should miss
T Photos at [Event name]
[] The place, empty
[] Guests arriving
[] The main people alone
[] Parents
[] Grandparents
[] Brothers and sisters
[] Friends
[] Food and decoration
[] The main moment, from two sides
[] Everyone together
[] Children playing
[] Goodbye
`);

Starts.papers('Home and family', `
@@ chore-chart | i-todo | Chore chart | Who does what, for a week | land
S Week of [Week start date]
= Job, Mon, Tue, Wed, Thu, Fri, Sat, Sun | 9 | w 30 10 10 10 10 10 10 10
Write a name in each box.
@@ kids-reward | i-star | Star chart for a child | Ten stars, one treat
:b 26 [Child name]’s stars
= I did it, 1, 2, 3, 4, 5, 6, 7 | Brushed my teeth; Made my bed; Ate my food; Did my homework; Put my toys away; Slept on time | w 37 9 9 9 9 9 9 9
: 14 When I have [Number of stars] stars, I get [The treat].
@@ family-tree | i-people | Family tree page | Four grandparents to you | land
= Father's father, Father's mother, Mother's father, Mother's mother | 1 | w 25 25 25 25
= Father, Mother | 1 | w 50 50
= Me, Brothers and sisters | 1 | w 40 60
# Stories to remember
_ 4
@@ phone-list | i-speaker | Family phone list | To stick on the fridge
= Who, Name, Phone | Father; Mother; Neighbour; School; Doctor; Hospital; Electrician; Plumber; Gas; Milk; Watchman | w 28 40 32
!stop In an emergency in India, call 112.
@@ babysitter | i-smile | Notes for a babysitter | Food, sleep and phone numbers
T For whoever looks after [Child name]
~ We are at; We will be back at; Phone = [Your phone]; Another phone
# Food
[Food]
# Must not eat
!warn [What the child must not eat]
# Sleep
[Sleep]
# Likes
-
# If the child is ill
[What to do]
@@ pet-notes | i-smile | Notes for a pet sitter | Food, walks and the vet
T Looking after [Pet name]
~ Kind; Age; Vet and phone; We are back on = [Return date]
= Time, Food or walk, How much | 4 | w 22 48 30
# Afraid of
-
# Medicines
[Medicines, or none]
@@ medicine-chart | i-plus | Medicine chart | Morning, noon and night
T Medicines of [Name]
S From [Start date]
= Medicine, Morning, Noon, Evening, Night, Until | 8 | w 30 14 14 14 14 14
~ Doctor; Phone; Must not take
!warn Copy it exactly from the doctor's paper. Ask before you stop or change one.
@@ growth-chart | i-up | Child growth record | Height, weight and small wonders
T [Child name]
S Born on [Date of birth]
= Date, Age, Height (cm), Weight (kg), New this time | 12 | w 18 14 16 16 36
@@ vaccine-record | i-shield | Vaccine record | Date, place and the next one
T Vaccines of [Name]
= Vaccine, Given on, Where, Next on | 12 | w 34 20 26 20
!note Your health centre has the right list and dates. This is only your own copy.
@@ house-rules | i-home | House rules | Made together, signed by all | frame
:c 30 In this house
1.
1.
1.
1.
1.
1.
gap 20
^ ; ;
@@ guest-info | i-home | Welcome page for guests | Wi-Fi, breakfast and the bathroom | frame
:c 34 Welcome!
: 14 We are so glad you are here.
~ Wi-Fi name; Wi-Fi password; Breakfast; Hot water; Towels; If you need us
# Near here
-
@@ recipe-card | i-smile | Recipe card | What you need, what you do
T [Name of the dish]
~ For = [How many people]; Time; From
= You need, How much | 8 | w 65 35
# Do this
1.
1.
1.
1.
!tip [Your secret]
@@ home-stock | i-tag | Kitchen stock list | What is there, what is low
S [Date]
= Item, Have, Need | Rice; Flour; Dal; Oil; Sugar; Salt; Tea or coffee; Spices; Milk; Gas | w 50 25 25
@@ gift-list | i-star | Gift list | For whom, what and how much
T Gifts for [Festival or event name]
= For, Idea, Up to (₹), Bought | 12 | w 28 36 20 16 | sum 3
@@ family-meeting | i-people | Family meeting page | Everyone speaks, also the small ones
S [Date]
# Good things this week
-
# What we must talk about
-
# What we decided
= What, Who | 4 | w 70 30
# Something nice to do together
_ 1
@@ will-notes | i-doc | Notes for my family | Where things are, just in case | L
T If something happens to me
S [Your name] · [Date]
= What, Where it is kept | Identity papers; House papers; Bank accounts; Insurance; Loans I must pay; Money owed to me; Keys | w 40 60
# People to call
= Name, Why, Phone | 5 | w 34 36 30
# What I would like
_ 5
!warn This is not a will. A lawyer can help you to make one. Never write a password or a PIN here.
`);

Starts.papers('Office papers', `
@@ fax-cover | i-share | Cover note | Goes on top of papers you send
T Papers for you
~ To; From = [Your name]; Date = [Date]; Pages; About
[Message]
[] For you to read
[] Please sign
[] Please answer
[] As you asked
@@ phone-message | i-speaker | Phone message | Four to a page
= Message for, From, Phone, Time | 1 | w 25 25 25 25
_ 2
= Message for, From, Phone, Time | 1 | w 25 25 25 25
_ 2
= Message for, From, Phone, Time | 1 | w 25 25 25 25
_ 2
= Message for, From, Phone, Time | 1 | w 25 25 25 25
_ 2
@@ sign-in | i-people | Sign-in sheet | Name, time and signature
T [Meeting or event name]
S [Date] · [Place name]
= No, Name, Phone or email, In, Signature | 18 | w 8 32 26 12 22
@@ circular | i-board | Office circular | One message to everyone
: 12 [Company name]
:b 20 Circular
S Number [Circular number] · [Date]
~ To; About
[Message]
This starts on [Start date]. Questions to [Contact name], [Contact phone].
^ [Your name]
@@ request-form-doc | i-form | Purchase request | Before you buy
S [Department] · [Date]
= Item, Quantity, Price (₹), Why | 6 | w 32 16 20 32 | sum 3
~ Needed by; Buy from
^ Asked by; Approved by; Accounts
@@ travel-request-doc | i-turnpage | Travel request | Before the tickets are bought
~ Name = [Your name]; Going to = [Place to visit]; From = [Start date]; Until = [End date]; Reason
= , Cost (₹) | Tickets; Stay; Food; Local travel; Other | w 65 35 | sum 2
~ Advance needed = ₹[Advance amount]; Work covered by
^ Asked by; Approved by
@@ decision-log | i-check | Decision list | What was decided, when and by whom
T Decisions: [Project or group name]
= Date, Decision, Why, By | 12 | w 16 40 28 16
@@ action-list | i-todo | Action list | Open jobs, in one place
T Who does what: [Project or group name]
S [Date]
= What, Who, By when, State | 14 | w 46 20 18 16
@@ minutes-formal | i-write | Formal minutes | Numbered, for the file
: 12 [Company or group name]
T Minutes of the [Number of the meeting] meeting
~ Date and time = [Meeting date], [Meeting time]; Place = [Meeting place]; In the chair = [Chairperson name]; Present; Not present
# 1. Minutes of the last meeting
They were read and accepted.
# 2. Matters from last time
-
# 3. New matters
= Number, Matter, Decision, Who | 5 | w 14 34 36 16
# 4. Next meeting
[Next meeting date]
^ Secretary; Chairperson
@@ org-chart | i-people | Who is who | Teams and phone numbers | land
T [Company name]: our people
= Head, | 1 | w 30 70
= Department, Led by, People, Phone | 8 | w 22 24 34 20
@@ policy-page | i-shield | One-page policy | A rule people will read
T [Name of the policy]
S From [Start date] · Kept by [Your name]
# Why we have it
[Why you have it]
# What it says
1.
1.
1.
# Who it is for
[Who it is for]
# If it is not followed
[What happens]
# Who to ask
[Contact name], [Contact phone]
@@ how-to-page | i-numbers | How-to page | One job, step by step, with pictures
T How to [Job to be done]
~ Time; You need
1.
? Step 1; Step 2
1.
? Step 3; Step 4
1.
!warn [What to be careful about]
@@ delegation | i-user | Letting someone sign for you | For a few days
T Who may sign while I am away
~ From = [Start date]; Until = [End date]; I am = [Your name]; In my place = [Person who may sign]
# They may
-
# They may not
-
^ [Your name]; [Person who may sign]
@@ idea-form | i-sparkle | Idea page | From anyone in the team
T My idea
S [Your name] · [Date]
# The problem
[The problem]
# My idea
[Your idea]
# What it would cost and save
[What it would cost and save]
# First step
[First step]
`);

Starts.papers('Business papers', `
@@ order-form-doc | i-receipt | Order form | To print and fill in
: 12 [Company name] · [Company phone]
T Order form
~ Name; Phone; Address; Date = [Date]
= Item, Size or colour, Quantity, Price (₹), Amount (₹) | 8 | w 32 20 14 16 18 | sum 5
~ Advance = ₹; Left to pay = ₹; Ready on
^ Customer; For [Company name]
@@ price-table | i-tag | Price list | Clean, with groups
: 12 [Company name] · [Company phone]
T Prices
S From [Start date]
= Item, Size, Price (₹) | 14 | w 54 20 26
!note Prices include tax. They may change without notice.
@@ service-menu | i-sparkle | Service list | For a salon, garage or clinic
:c 30 [Company name]
: 13 [One line about you]
= Service, Time, Price (₹) | 12 | w 54 20 26
: 13 Call [Company phone] to book
@@ estimate-doc | i-invoice | Estimate | Rough cost before the work
T Estimate
S Number [Estimate number] · [Date]
~ For = [Customer name]; Work = [Work to be done]; Good until = [Valid until date]
= Work or material, Quantity, Rate (₹), Amount (₹) | 8 | w 42 16 20 22 | sum 4
!note This is an estimate. We will ask you before we go more than [Percent]% above it.
^ For [Company name]; Customer
@@ rental-receipt-doc | i-receipt | Receipt for hired things | Out, back and deposit
T Hire receipt
S Number [Receipt number] · [Date]
~ Name = [Customer name]; Phone; Identity proof; Take on = [Start date]; Return by = [Return by date]
= Item, How many, Rate a day (₹), Amount (₹) | 5 | w 40 18 20 22 | sum 4
~ Deposit = ₹[Deposit amount]
^ Customer; For [Company name]
@@ appointment-sheet | i-clock | Appointment sheet | One day, every half hour
S [Date]
= Time, Name, Phone, For | 9:00; 9:30; 10:00; 10:30; 11:00; 11:30; 12:00; 14:00; 14:30; 15:00; 15:30; 16:00; 16:30; 17:00 | w 14 32 24 30
@@ business-canvas | i-shapes | Business idea on a page | Nine boxes | land
T [Business name] on one page
= Who helps us, What we do, What makes us different, How we treat customers, Who our customers are | 3 | w 20 20 20 20 20
= What we need, Where we sell | 2 | w 50 50
= What it costs, How we earn | 2 | w 50 50
@@ customer-profile | i-user | Who is our customer? | One made-up person
T Meet [Customer name]
~ Age; Work; Lives in; Family; Earns
# A normal day
[A normal day]
# Wants
-
# Worries
-
# Where they look before they buy
-
# So we should
-
@@ marketing-plan | i-speaker | Marketing plan | Who, what, where and how much
T [Company or product name]: marketing plan
S [Period]
# Who we want to reach
[Who you want to reach]
# What we want to say
!key [The one thing to say]
= What, Where, When, Cost (₹) | 8 | w 34 24 20 22 | sum 4
# How we will know it worked
-
@@ sales-plan | i-up | Sales plan | Targets and steps
S [Name] · [Period]
= Month, Target (₹), Sold (₹) | 6 | w 34 33 33 | sum 2 3
# Ten customers to win
= Name, First step, By when | 10 | w 36 40 24
@@ launch-plan | i-star | Launch plan | Four weeks to the day
T Launch of [Product name]
S [Launch date]
= When, What, Who, Done | 4 weeks before; 3 weeks before; 2 weeks before; 1 week before; The day; The week after | w 22 46 20 12
# If something goes wrong
-
@@ supplier-list | i-people | Supplier list | Who sells what, and how good
= Supplier, Sells, Phone, Pays after, Good? | 12 | w 26 26 20 16 12
@@ thank-card-business | i-smile | Thank-you card for buyers | In the box | land, frame
gap 174
:c 40 Thank you!
: 16 Your order was packed by hand, by [Your name].
gap 10
: 14 Is something not right? Call [Company phone] before anything else.
: 14 Happy with it? Tell a friend.
gap 14
:b 18 [Company name]
@@ gift-voucher | i-tag | Gift voucher | Value, date and number | land, frame
gap 132
: 14 [Company name]
:c 44 Gift voucher
gap 6
:b 34 ₹[Voucher amount]
gap 10
: 15 For [Name of who receives it]
: 15 From [Name of who gives it]
gap 14
: 12 Number [Voucher number] · Good until [Valid until date] · Not to be changed for money
@@ shop-closed | i-close | Shop is closed | For the door | land, frame
gap 187
:c 56 We are closed
gap 14
: 24 from [Start date] to [End date]
gap 14
: 20 See you on [Date we open again]
: 16 Call [Company phone] if you need us
@@ opening-hours | i-clock | Opening hours | For the door | frame
gap 192
:b 26 [Company name]
:c 40 We are open
gap 10
= Day, From, To | Monday; Tuesday; Wednesday; Thursday; Friday; Saturday; Sunday | w 40 30 30
gap 10
: 16 [Company phone]
`);
