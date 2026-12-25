/* Fylunor — more ready-made forms, and the shelves they stand on.
 *
 * Written the way FormKit.fromText reads them, with two things more:
 *   <Any pets = Yes>            at the end of a line: only asked after that answer
 *   {total: less: Rent, Paid}   worked out from other questions, named by how they begin
 * The first twenty are in js/formkit.js.
 */
Object.assign(FORM_STARTS, {
  /* ================= events and guests ================= */
  party: ['Birthday party', 'i-smile', 'Tell us who is coming so there is cake for everybody.', `
Name of the child *
Age {number}
Name of the parent *
Phone number *
Will you stay for the party? {yesno}
Any food to keep away from? {multi: Milk, Eggs, Nuts, Gluten, None}
Size for the party T-shirt {drop: 2 to 3 years, 4 to 5 years, 6 to 7 years, 8 to 9 years, 10 or more}
Who may take the child home? {short}
Pictures may be taken {yesno}`],
  wedding: ['Wedding guest', 'i-star', 'Help us get everything ready for you.', `
Name of the family *
Phone number *
Which days will you join us? * {multi: Mehendi, Sangeet, Wedding, Reception}
How many grown-ups? {number}
How many children? {number}
Do you need a room? {yesno}
From {date} <Do you need a room = Yes>
To {date} <Do you need a room = Yes>
How will you travel? {choice: Car, Train, Bus, Flight}
Train or flight number and time {short}
Should someone come to fetch you? {yesno}
Food {choice: Vegetarian, Non-vegetarian, Jain}
A few words for the couple {long}`],
  hall: ['Hall booking', 'i-board', 'The date is yours once the advance is paid.', `
# Who is booking
Name *
Phone number *
Address
# The event
Kind of event * {choice: Wedding, Birthday, Meeting, Prayer meeting, Exhibition, Other…}
Date *
From {time}
To {time}
How many guests? * {number}
What is needed? {multi: Chairs, Tables, Stage, Sound system, Lights, Kitchen, Parking, Generator}
# Payment
Rent for the hall * {money}
Cleaning and electricity {money}
Advance paid {money}
Still to pay {total: Rent for the hall + Cleaning - Advance paid}
I agree to the rules of the hall * {checkbox}
Signature * {sign}`],
  volunteer: ['Volunteer sign-up', 'i-people', 'Thank you for giving your time.', `
Full name *
Phone number *
Email address
Age {number}
When can you help? {grid: Morning, Afternoon, Evening | Weekdays, Saturday, Sunday}
What would you like to do? {multi: Welcome people, Registration, Food, Stage, First aid, Cleaning, Taking pictures, Anything}
Have you done this before? {yesno}
Tell us about it {long} <Have you done this before = Yes>
Person to call in an emergency
Their phone number {phone}
Signature {sign}`],
  stall: ['Stall booking', 'i-tag', '', `
Name of the business *
Your name *
Phone number *
What will you sell or show? * {long}
Size of the stall * {choice: Small, Medium, Large}
How many tables? {number}
Do you need electricity? {yesno}
Which machines will you use? {short} <Do you need electricity = Yes>
Will you cook at the stall? {yesno}
Price of the stall {money}
How will you pay? {choice: Cash, UPI, Bank transfer}
I will keep the place clean and leave on time * {checkbox}
Signature {sign}`],
  speaker: ['Speaker details', 'i-speaker', 'We will use this to introduce you.', `
Full name *
How should we introduce you? * {long}
Phone number *
Email address *
Name of your talk *
What will people learn from it? {long}
How long is it? {choice: 15 minutes, 30 minutes, 45 minutes, One hour}
What do you need on the stage? {multi: Projector, Microphone, Board, Internet, Sound for a video}
Your photo {photo}
May the talk be recorded? {yesno}`],
  eventfeedback: ['After the event', 'i-chart', 'Two minutes, and the next one will be better.', `
How was the event? * {stars}
How do you rate these? {grid: Place, Food, Speakers, Timing, Welcome | Poor, Fair, Good, Excellent}
What was the best part? {long}
What should be different next time? {long}
Will you come again? {choice: Yes, Perhaps, No}
What should the next one be about?`],
  catering: ['Catering order', 'i-receipt', '', `
Your name *
Phone number *
Date of the event *
Time to serve * {time}
Address of the place *
How many people? * {number}
Which meals? {multi: Breakfast, Lunch, Snacks, Dinner}
Kind of food * {choice: Vegetarian, Non-vegetarian, Both, Jain}
Dishes {table: Dish, How many plates=number, Price=money, Amount=amount}
Should we serve it too? {yesno}
How many people to serve? {number} <Should we serve it too = Yes>
Advance {money}
Still to pay {total: Dishes - Advance}
Anything to keep away from? {short}
Signature {sign}`],
  photographer: ['Photo or video booking', 'i-camera', '', `
Your name *
Phone number *
What is it for? * {choice: Wedding, Birthday, Baby, Product, Family, Other…}
Date *
Start time *
How many hours? {number}
Where? *
What would you like? {multi: Pictures, Video, Album, Drone, Same-day pictures}
Pictures you must have {long}
Budget
Pictures may be shown on our page {yesno}
Signature {sign}`],
  contest: ['Contest entry', 'i-star', 'One form for each person.', `
Name *
Age * {number}
Phone number *
School or place of work
Which contest? * {choice: Drawing, Singing, Dance, Speech, Essay, Quiz, Other…}
Age group {choice: Under 8, 8 to 12, 13 to 17, 18 or more}
Name of your piece
Photo of your work {photo: 2}
This is my own work * {checkbox}
Signature of parent, if under 18 {sign}`],

  /* ================= shop and orders ================= */
  cake: ['Cake order', 'i-smile', 'Order at least two days before.', `
Your name *
Phone number *
Needed on * {date}
At what time? * {time}
Flavour * {choice: Vanilla, Chocolate, Butterscotch, Pineapple, Red velvet, Other…}
Weight in kilos * {number}
With egg? * {choice: With egg, Without egg}
Shape {choice: Round, Square, Heart, Other…}
Words on the cake
A picture of what you want {photo: 2}
Delivery {choice: Collect it myself, Deliver to my address}
Delivery address <Delivery = Deliver to my address>
Price {money}
Advance {money}
Still to pay {total: Price - Advance}`],
  quote: ['Ask for a price', 'i-tag', 'We will get back to you with a price.', `
Your name *
Company
Phone number *
Email address
What do you need? * {long}
Things you want {table: Item, How many=number, Size or kind}
Needed by {date}
Budget
Picture or drawing {photo: 3}
How shall we send the price? {choice: WhatsApp, Email, Phone call}`],
  repair: ['Repair job card', 'i-settings', 'Keep this until you collect it.', `
Job number *
Date *
Name of the customer *
Phone number *
What is it? * {choice: Phone, Computer, TV, Fridge, Washing machine, Other…}
Make and model
Serial number
What is wrong with it? * {long}
What came with it {multi: Charger, Cover, Remote, Bag, Nothing}
Photo when it came {photo: 3}
Parts {table: Part, How many=number, Price=money, Amount=amount}
Work {money}
Advance {money}
To pay {total: Parts + Work - Advance}
Ready on {date}
Signature of the customer {sign}`],
  exchange: ['Exchange request', 'i-convert', 'Please bring the bill with you.', `
Your name *
Phone number *
Bill number *
Date on the bill {date}
What do you want to change? * {short}
Why? * {choice: Wrong size, Wrong colour, Damaged, Not working, Not what I ordered, Other…}
What would you like in its place?
Has it been used? {yesno}
Photos {photo: 3}
Signature {sign}`],
  warranty: ['Warranty record', 'i-shield', '', `
Name *
Phone number *
Address
What was bought *
Make and model *
Serial number *
Date bought *
Shop
Bill number
Warranty until {date}
Photo of the bill {photo}`],
  tailor: ['Tailor’s measurements', 'i-resize', '', `
Name *
Phone number *
What is it for? * {choice: Shirt, Trousers, Blouse, Kurta, Suit, Dress, Other…}
Measured in {choice: Inches, Centimetres}
Measurements {table: Where, Size=number, Note}
Cloth given {yesno}
How many metres? {number} <Cloth given = Yes>
Style and other wishes {long}
Picture of the style {photo: 2}
Trial on {date}
Ready on {date}
Price {money}
Advance {money}
Still to pay {total: Price - Advance}`],
  stock: ['Stock count', 'i-organise', '', `
Place *
Date *
Counted by *
What was counted {table: Item, In the book=number, Counted=number, Note}
Anything broken or out of date? {yesno}
What? {long} <Anything broken = Yes>
Photos {photo: 4} <Anything broken = Yes>
To be ordered {table: Item, How many=number}
Signature {sign}`],
  purchase: ['Purchase request', 'i-receipt', '', `
Asked for by *
Department
Date *
What is needed * {table: Item, How many=number, Price=money, Amount=amount}
Why is it needed? {long}
Needed by {date}
How soon? {choice: It can wait, This week, Today}
Where to buy it {short}
Approved {yesno}
Approved by {short} <Approved = Yes>
Signature {sign}`],
  supplier: ['Supplier details', 'i-people', '', `
Name of the company *
Person to talk to *
Phone number *
Email address
Address
GST number
What do they supply? * {long}
Prices {table: Item, Price=money, How it is sold}
Days to deliver {number}
When are they paid? {choice: At once, 7 days, 15 days, 30 days, Other…}
Bank details {long}`],
  homedelivery: ['Daily delivery sign-up', 'i-home', 'Milk, newspaper, water or tiffin at your door.', `
Name *
Phone number *
Address *
What would you like? * {multi: Milk, Newspaper, Water can, Tiffin, Curd}
How much each day? {table: Item, How many=number, Price=money}
Start from * {date}
Which days? {multi: Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, Sunday}
Best time {choice: Before 6 am, 6 to 7 am, 7 to 8 am, Evening}
Where should it be left? {short}
How will you pay? {choice: Every week, Every month}`],

  /* ================= services ================= */
  client: ['New client', 'i-user', 'A few questions before we begin.', `
# About you
Name *
Company
Phone number *
Email address *
How did you find us? {choice: A friend, Search, Social media, Signboard, Other…}
# The work
What do you need help with? * {long}
What have you tried so far? {long}
What would a good result look like? {long}
When should it be finished? {date}
Budget
# Working together
How shall we keep in touch? {choice: Phone, WhatsApp, Email, Meetings}
Anything else? {long}`],
  appointment: ['Appointment', 'i-clock', 'We will call to confirm the time.', `
Name *
Phone number *
What is it for? * {short}
Day you would like * {date}
Time you would like {choice: Morning, Afternoon, Evening}
Another day, if that one is full {date}
Have you been here before? {yesno}
Anything we should know? {long}`],
  salon: ['Salon client card', 'i-brush', 'So that we use only what suits you.', `
Name *
Phone number *
Birthday
What would you like today? {multi: Haircut, Colour, Facial, Threading, Waxing, Manicure, Pedicure, Make-up}
Your skin {choice: Normal, Dry, Oily, Sensitive}
Any allergy? * {yesno}
To what? <Any allergy = Yes>
Have you coloured your hair in the last six months? {yesno}
Colours and products used {table: Date=date, What, Note}
Pictures may be shown on our page {yesno}
Signature {sign}`],
  gym: ['Gym joining form', 'i-people', '', `
# About you
Full name *
Date of birth *
Phone number *
Person to call in an emergency *
Their phone number * {phone}
# Your health
Height in cm {number}
Weight in kg {number}
Do you have any of these? {multi: Heart trouble, High blood pressure, Diabetes, Asthma, Back or knee pain, None of these}
Has a doctor told you not to exercise? * {yesno}
What did the doctor say? {long} <Has a doctor told = Yes>
What do you want? {multi: Lose weight, Get stronger, Stay fit, Train for a sport}
# Membership
How long? * {choice: One month, Three months, Six months, One year}
Fee {money}
I will stop and tell the trainer if I feel unwell * {checkbox}
Signature * {sign}`],
  vehicleservice: ['Vehicle service', 'i-settings', '', `
Name *
Phone number *
Vehicle number *
Make and model
Kilometres run {number}
What should be done? {multi: Full service, Oil change, Brakes, Tyres, Battery, AC, Washing}
Anything it does wrong? {long}
Marks and dents seen {photo: 4}
Fuel in the tank {choice: Empty, Quarter, Half, Full}
Things left inside {short}
Parts and work {table: What, How many=number, Price=money, Amount=amount}
Ready on {date}
Signature {sign}`],
  cleaning: ['House cleaning', 'i-home', '', `
Name *
Phone number *
Address *
Kind of home {choice: One room, 1 BHK, 2 BHK, 3 BHK, House}
What should be cleaned? {multi: Rooms, Kitchen, Bathrooms, Windows, Sofa, Water tank}
How often? {choice: Once, Every week, Every month}
Date *
Time {choice: Morning, Afternoon, Evening}
Any pets at home? {yesno}
Price {money}
Anything to be careful with? {long}`],
  interior: ['Home design wishes', 'i-brush', '', `
Name *
Phone number *
Address of the home
Which rooms? * {multi: Living room, Kitchen, Bedroom, Children’s room, Bathroom, Balcony, Whole home}
Size of the rooms {table: Room, Length=number, Width=number, Note}
How many people live there? {number}
Style you like {choice: Simple, Traditional, Modern, Colourful, Not sure}
Colours you like
Colours you do not like
What must stay? {long}
Budget
Start by {date}
Photos of the rooms now {photo: 6}`],
  tattoo: ['Tattoo or piercing consent', 'i-ink', 'Please read every line before you sign.', `
Full name *
Date of birth *
Phone number *
Where on the body? *
Picture of the design {photo}
Do you have any of these? {multi: Diabetes, Bleeding trouble, Skin trouble, Epilepsy, Allergy to metal or ink, None of these}
Are you taking medicine now? {yesno}
Which? <Are you taking medicine = Yes>
Have you had alcohol in the last 24 hours? * {yesno}
I am 18 or older * {checkbox}
I know that a tattoo is permanent * {checkbox}
I have been told how to look after it * {checkbox}
Signature * {sign}
Date *`],
  pandit: ['Pooja booking', 'i-star', '', `
Name *
Phone number *
Which pooja? * {choice: Satyanarayan, Griha pravesh, Ganesh, Naming, Marriage, Other…}
Date *
Time *
Address *
Gotra and star {short}
Names to be said {table: Name, Star}
Who brings the things for the pooja? {choice: We will, Please bring them}
How many people will sit? {number}
Language {choice: Telugu, Hindi, Sanskrit only, Other…}
Dakshina {money}`],

  /* ================= work and staff ================= */
  joining: ['New employee', 'i-id', 'Welcome. Please fill in every part.', `
# About you
Full name *
Date of birth *
Phone number *
Email address *
Address now * {long}
Home address {long}
Photo {photo}
Blood group {drop: A+, A-, B+, B-, AB+, AB-, O+, O-, Not known}
# The job
Post *
Department
Joining date *
Salary agreed {money}
# Family and emergency
Person to call in an emergency *
Their phone number * {phone}
Family {table: Name, How related, Date of birth=date}
# Papers handed in
Papers {grid: ID proof, Address proof, Degree, Last salary slip, Bank details, Photos | Given, To come}
Signature * {sign}
Date *`],
  interview: ['Interview notes', 'i-write', 'For the people who interview only.', `
Name of the person *
Post *
Date *
Interviewer *
How was it? {grid: Knowledge, Experience, Speaking, Problem solving, Attitude | Weak, Fair, Good, Very good}
What stood out? {long}
What worries you? {long}
Can join by {date}
Salary asked {money}
Your view * {choice: Take, Meet again, Keep for later, No}
Signature {sign}`],
  review: ['Work review', 'i-chart', '', `
Name *
Post
Reviewed by *
For the time from {date}
To {date}
How was the work? {grid: Quality of work, On time, Team work, Learning, Attendance | Needs work, Fair, Good, Excellent}
What went well? {long}
What can be better? {long}
Goals for next time {table: Goal, By when=date}
Training that would help {long}
All in all * {stars}
Words from the employee {long}
Signature of the employee {sign}
Signature of the manager {sign}`],
  exit: ['Leaving the job', 'i-share', 'Your honest answers help the people who stay.', `
Name *
Department
Last day * {date}
Why are you leaving? * {multi: A better offer, Pay, Studies, Moving away, Health, Family, The work, The manager, Other…}
What did you like here? {long}
What should change? {long}
How was it? {grid: Pay, Manager, Team, Training, Work hours | Poor, Fair, Good, Excellent}
Would you come back? {choice: Yes, Perhaps, No}
Things handed back {multi: ID card, Laptop, Phone, Keys, Uniform, SIM card}
Signature {sign}`],
  timesheet: ['Timesheet', 'i-clock', '', `
Name *
Department
Week from * {date}
Hours * {table: Day, Work, Hours=number}
Extra hours {number}
Rate for an hour {money}
Notes
Signature {sign}
Checked by {short}`],
  overtime: ['Overtime request', 'i-clock', '', `
Name *
Department
Date *
From * {time}
To * {time}
How many hours? * {number}
What work was it? * {long}
Paid or time off? {choice: Paid, Time off}
Signature {sign}
Agreed by {short}`],
  shift: ['Shift handover', 'i-convert', '', `
Date *
Shift * {choice: Morning, Afternoon, Night}
Handed over by *
Taken over by *
What was done {long}
What is still to do {table: Work, Who, By when}
Anything broken or not working? {yesno}
What? {long} <Anything broken = Yes>
Cash in the box {money}
Keys handed over {yesno}
Signature of both {sign}`],
  incident: ['Accident report', 'i-warn', 'Write it the same day, while it is fresh.', `
Date *
Time * {time}
Where did it happen? *
Who was hurt? {table: Name, Age=number, Hurt where}
What happened? * {long}
What was done at once? {multi: First aid, Doctor called, Hospital, Work stopped, Place closed}
Who saw it? {table: Name, Phone}
Photos {photo: 6}
What will stop it from happening again? {long}
Written by *
Signature * {sign}`],
  equipment: ['Things given to staff', 'i-tag', '', `
Name *
Department
Date *
Things given * {table: Item, Serial number, Condition}
I will look after these and give them back when I leave * {checkbox}
Signature * {sign}
Given back on {date}
Condition when given back {choice: Good, Worn, Broken, Missing}`],
  training: ['Training feedback', 'i-book', '', `
Name of the training *
Date
Trainer
Before it, how much did you know? {scale: Nothing, A lot}
And now? {scale: Nothing, A lot}
How do you rate these? {grid: Trainer, Examples, Speed, Papers given | Poor, Fair, Good, Excellent}
What will you use in your work? {long}
What was missing? {long}
Which training would you like next?`],
  suggestion: ['Suggestion box', 'i-quick', 'You do not have to give your name.', `
What is your idea? * {long}
What would it make better? {multi: Safety, Time, Cost, Quality, Happier people}
What would it need? {long}
A picture or sketch {photo: 2}
Your name, if you want to give it {short}
May we ask you more about it? {yesno}`],
  meeting: ['Meeting notes', 'i-summarise', '', `
What was the meeting about? * {short}
Date *
Time {time}
Who was there? {long}
Who could not come? {short}
What was said {long}
What was decided * {long}
What to do next {table: What, Who, By when=date}
Next meeting {date}
Written by {short}`],
  advance: ['Salary advance', 'i-budget', '', `
Name *
Department
Date *
How much? * {money}
What is it for? {long}
Pay back over {choice: One month, Two months, Three months, Six months}
Any advance still open? {yesno}
How much is still open? {money} <Any advance still open = Yes>
Signature * {sign}
Agreed by {short}`],
  referral: ['Refer a friend', 'i-people', '', `
Your name *
Your phone number *
Name of your friend *
Phone number of your friend *
They know that you are giving us their number * {checkbox}
For which job or service? *
How do you know them? {choice: Worked together, Friend, Family, Studied together, Other…}
Why are they a good choice? {long}`],
  attendance: ['Attendance for a day', 'i-check', '', `
Group or class *
Date *
Taken by *
Who was there {table: Name, In, Out, Note}
How many were there? {number}
How many were away? {number}
Notes
Signature {sign}`],

  /* ================= school and classes ================= */
  trip: ['School trip permission', 'i-shield', 'Please send this back before the trip.', `
# The trip
> Write here where the class is going, when it leaves, when it is back and what to bring.
# Your child
Name of the student *
Class *
Any allergy or medicine? {long}
Can your child swim? {choice: Yes, A little, No}
# For the parent
Name of the parent *
Phone number on the day * {phone}
My child may go on this trip * {yesno}
The teachers may take my child to a doctor if it is needed * {checkbox}
Paid {money}
Signature of parent * {sign}
Date *`],
  tuition: ['Tuition joining', 'i-book', '', `
Name of the student *
Class *
School
Name of the parent *
Phone number *
Which subjects? * {multi: Maths, Science, English, Hindi, Telugu, Social studies, Computers}
Which part is hard? {long}
Marks last time {table: Subject, Marks=number}
Which time suits you? {choice: Before school, After school, Evening, Weekend}
Start from {date}
Fee for a month {money}
Signature of parent {sign}`],
  tc: ['Request for a certificate', 'i-id', 'For a transfer, study, conduct or other certificate.', `
Name of the student *
Date of birth
Class and section *
Admission number
Which certificate? * {choice: Transfer certificate, Study certificate, Conduct certificate, Marks sheet, Other…}
Why is it needed? * {long}
Last day at the school {date}
Are all fees paid? {yesno}
Books returned to the library {yesno}
Name of the parent *
Phone number *
Signature * {sign}
Date *`],
  studentleave: ['Student leave', 'i-clock', '', `
Name of the student *
Class and section *
Roll number
From * {date}
To * {date}
Why? * {choice: Not well, Family event, Travel, Other…}
More about it {long}
Name of the parent *
Phone number
Signature of parent * {sign}`],
  parentmeeting: ['Parent and teacher meeting', 'i-people', '', `
Name of the student *
Class *
Teacher *
Date *
Who came? {multi: Mother, Father, Guardian}
How is it going? {grid: Reading, Writing, Maths, Homework, Behaviour, Attendance | Needs help, Fair, Good, Very good}
What the teacher said {long}
What the parent said {long}
What we will do {table: What, Who, By when=date}
Signature of parent {sign}
Signature of teacher {sign}`],
  scholarship: ['Scholarship request', 'i-star', '', `
# The student
Full name *
Date of birth *
School or college *
Class or course *
Marks last year, in % {number}
# The family
Name of the parent *
Work of the parent
Income of the family in a year {money}
How many brothers and sisters study? {number}
# Why
Why should you get it? * {long}
Prizes and other work {table: What, Year=number}
Fees for a year {money}
Photo of the last marks sheet {photo: 2}
Everything here is true * {checkbox}
Signature * {sign}
Date`],
  library: ['Library membership', 'i-book', '', `
Name *
Phone number *
Address *
Age group {choice: Child, Student, Grown-up, Senior}
Photo {photo}
Membership {choice: One month, Six months, One year}
What do you like to read? {multi: Stories, Children’s books, Science, History, Religion, Newspapers, Exam books}
Deposit {money}
I will bring the books back on time * {checkbox}
Signature {sign}`],
  daycare: ['Day care joining', 'i-smile', '', `
# The child
Name of the child *
Name used at home
Date of birth *
Photo {photo}
# The parents
Mother’s name
Father’s name
Phone number *
Another phone number {phone}
Address *
# The day
From {time}
To {time}
Sleeps at {time}
Food {choice: Milk only, Soft food, Everything}
Food to keep away from
Any allergy or medicine? {long}
What calms the child? {long}
Who may take the child home? * {table: Name, How related, Phone}
Call a doctor if we cannot be reached * {checkbox}
Signature of parent * {sign}`],
  course: ['Course sign-up', 'i-book', '', `
Full name *
Phone number *
Email address
Which course? * {choice: Computer, Spoken English, Tailoring, Music, Dance, Drawing, Other…}
How much do you know already? {choice: Nothing, A little, Quite a lot}
Batch {choice: Morning, Afternoon, Evening, Weekend}
Why do you want to learn it? {long}
Fee {money}
Paid now {money}
Still to pay {total: Fee - Paid now}
Signature {sign}`],
  teacherfeedback: ['Tell us about the class', 'i-smile', 'No names. Be kind and be honest.', `
Class
Subject *
How is the class? {grid: I understand the lessons, I can ask questions, Homework is fair, The speed is right | No, Sometimes, Yes}
What helps you learn? {long}
What is hard? {long}
Give the class some stars {stars}`],
  bookreport: ['Book report', 'i-book', '', `
Your name *
Class
Name of the book *
Who wrote it? *
Kind of book {choice: Story, True story, Science, History, Poems, Other…}
Who is in it? {table: Name, What they are like}
What happens? * {long}
The part I liked best {long}
A new word I learnt
How many stars? {stars}
Would you tell a friend to read it? {yesno}`],
  quizscience: ['Science quiz', 'i-star', 'Ten marks. Good luck.', `
Your name *
Which gas do plants take in to make food? {choice: Oxygen, Carbon dioxide, Nitrogen, Hydrogen} ==Carbon dioxide
How many bones does a grown-up have? {choice: 106, 206, 306, 406} ==206
Sound travels faster in water than in air. {yesno} ==Yes
Which part of the eye lets light in? {choice: Pupil, Lens, Retina, Eyelid} ==Pupil
What does a thermometer measure? {choice: Weight, Temperature, Pressure, Length} ==Temperature
How many planets go round the Sun? {number} ==8
The Moon makes its own light. {yesno} ==No
Which of these conduct electricity? {multi: Copper, Wood, Iron, Plastic} ==Copper|Iron
What is the hardest natural thing? {choice: Gold, Iron, Diamond, Quartz} ==Diamond
Which blood cells fight germs? {choice: Red, White, Platelets} ==White`],
  quizindia: ['India quiz', 'i-star', 'Ten marks. Good luck.', `
Your name *
What is the capital of India? {choice: Mumbai, New Delhi, Kolkata, Chennai} ==New Delhi
In which year did India become free? {number} ==1947
Which is the national animal? {choice: Lion, Elephant, Tiger, Peacock} ==Tiger
How many colours are in the flag, with the wheel? {choice: Two, Three, Four, Five} ==Four
The Taj Mahal is in Agra. {yesno} ==Yes
Who wrote the national anthem? {choice: Rabindranath Tagore, Bankim Chandra Chatterjee, Sarojini Naidu, Muhammad Iqbal} ==Rabindranath Tagore
Which is the national flower? {choice: Rose, Lotus, Jasmine, Marigold} ==Lotus
Which of these are states? {multi: Kerala, Colombo, Punjab, Lahore} ==Kerala|Punjab
How many spokes does the wheel on the flag have? {number} ==24
Republic Day is on 15 August. {yesno} ==No`],

  /* ================= health ================= */
  clinic: ['Clinic visit', 'i-write', '', `
Name *
Age {number}
Phone number *
Date *
Seen here before? {yesno}
What is the trouble? * {long}
Since when? {choice: Today, A few days, Weeks, Months}
How bad is the pain? {scale: None, Very bad}
Blood pressure
Temperature {number}
Weight in kg {number}
What the doctor found {long}
Medicines {table: Medicine, How much, When, Days=number}
Come again on {date}
Signature of the doctor {sign}`],
  dental: ['Dentist’s first visit', 'i-smile', '', `
Name *
Date of birth
Phone number *
What brings you here? * {multi: Pain, Check-up, Cleaning, A broken tooth, Braces, Something else}
Where does it hurt? {choice: Upper left, Upper right, Lower left, Lower right, Nowhere}
When did you last see a dentist? {choice: Less than a year ago, One to three years, Longer, Never}
Do your gums bleed? {choice: Never, Sometimes, Often}
Do you have any of these? {multi: Diabetes, Heart trouble, High blood pressure, Bleeding trouble, None of these}
Medicines you take now {long}
Allergies to medicine
I agree to be examined * {checkbox}
Signature * {sign}`],
  medicalhistory: ['Health history', 'i-id', 'Take it with you to the doctor.', `
Name *
Date of birth *
Blood group {drop: A+, A-, B+, B-, AB+, AB-, O+, O-, Not known}
Illnesses {table: What, Since when, Doctor}
Operations {table: What, Year=number, Hospital}
Medicines now {table: Medicine, How much, When}
Allergies {long}
In the family {multi: Diabetes, Heart trouble, High blood pressure, Cancer, Asthma, None of these}
Do you smoke? {choice: No, Sometimes, Every day, I stopped}
Do you drink alcohol? {choice: No, Sometimes, Often}
My doctor and phone number {short}`],
  treatmentconsent: ['Consent for treatment', 'i-shield', 'Ask the doctor about anything that is not clear.', `
Name of the patient *
Age {number}
Doctor *
> Write here what will be done, why, what can go wrong and what else could be done instead.
I have been told about this in a language I understand * {checkbox}
My questions were answered * {checkbox}
I agree to the treatment * {yesno}
Allergies {long}
Signature of the patient * {sign}
Signed by someone else, because {short}
Witness {short}
Date *`],
  vaccine: ['Vaccine record', 'i-shield', '', `
Name *
Date of birth *
Name of the parent
Phone number
Vaccines {table: Vaccine, Dose=number, Date=date, Place}
Any trouble after a vaccine? {yesno}
What happened? {long} <Any trouble after = Yes>
Next one due {date}`],
  sugar: ['Sugar and pressure diary', 'i-chart', 'Show it to your doctor.', `
Name *
Month *
Readings * {table: Date=date, Before food=number, After food=number, Pressure, Note}
Medicines now {long}
Did you feel dizzy or weak? {yesno}
When? <Did you feel dizzy = Yes>
Questions for the doctor {long}`],
  blooddonor: ['Blood donor', 'i-plus', 'Thank you. The doctor will still check that it is safe.', `
Name *
Age * {number}
Phone number *
Blood group * {drop: A+, A-, B+, B-, AB+, AB-, O+, O-, Not known}
Weight in kg {number}
Last time you gave blood {date}
Are you well today? * {yesno}
Have you had any of these in the last six months? {multi: Fever, Operation, Tattoo, Malaria, Jaundice, None of these}
Medicines you take now
May we call you when someone needs blood? {yesno}
Signature * {sign}`],
  yoga: ['Yoga class', 'i-people', '', `
Name *
Phone number *
Age {number}
Have you done yoga before? {choice: Never, A little, For years}
Any pain or trouble? {multi: Back, Neck, Knees, Blood pressure, Heart, None}
Are you pregnant? {choice: Yes, No, Does not apply}
What do you want from it? {multi: Calm, Bend better, Get stronger, Sleep better, Lose weight}
Which class? {choice: Morning, Evening, Weekend, Online}
I will stop if something hurts * {checkbox}
Signature {sign}`],
  counselling: ['Before we talk', 'i-comment', 'Write only what you want to. It stays between us.', `
Name *
Phone number *
How may we reach you? {choice: Call, Message, Do not call home}
What would you like help with? * {long}
How long has it been so? {choice: Days, Weeks, Months, Years}
How have the last two weeks been? {grid: Sleep, Eating, Mood, Work or studies | Hard, So-so, Fine}
Have you talked to someone before? {yesno}
Who should we call if we are worried about you? {short}
Their phone number {phone}
> If you are in danger now, do not wait for this form. Call your local emergency number.`],
  symptom: ['Symptom diary', 'i-write', '', `
Name
From {date}
To {date}
What I felt * {table: Date=date, What, How bad 1 to 10=number, What helped}
What makes it worse? {long}
What makes it better? {long}
Questions for the doctor {long}`],

  /* ================= home, rent and society ================= */
  tenant: ['Tenant details', 'i-home', 'For the owner’s own records.', `
# The tenant
Full name *
Date of birth
Phone number *
Photo {photo}
Home address * {long}
Place of work
Phone number at work {phone}
Kind of ID shown {choice: Aadhaar, Passport, Voter ID, Driving licence, PAN}
Last four digits of the ID {short}
# Who will live there
People {table: Name, Age=number, How related}
# The home
Address of the home *
Rent for a month {money}
Deposit {money}
From {date}
To {date}
Signature of the tenant * {sign}
Signature of the owner {sign}`],
  movein: ['Moving in: what is there', 'i-check', 'Walk through the home together and fill this in.', `
Address of the home *
Date *
Tenant *
Owner
How is it? {grid: Walls and paint, Doors and locks, Windows, Lights and fans, Taps and drains, Kitchen, Bathroom | Good, Marks, Broken}
Things in the home {table: Item, How many=number, Condition}
Photos {photo: 6}
Electricity meter reading {number}
Water meter reading {number}
Keys given, how many? {number}
Signature of the tenant * {sign}
Signature of the owner * {sign}`],
  moveout: ['Moving out', 'i-share', '', `
Name *
Address of the home *
Last day * {date}
New address {long}
Is everything as it was? {yesno}
What has changed? {long} <Is everything as it was = No>
Photos {photo: 6}
Deposit paid {money}
Taken off for repairs {money}
Bills still open {money}
To give back {total: Deposit paid - Taken off - Bills still open}
Bank or UPI details {short}
Signature of the tenant {sign}
Signature of the owner {sign}`],
  homerepair: ['Something needs repair', 'i-settings', '', `
Name *
Flat or house number *
Phone number *
What is it? * {choice: Water, Electricity, Lift, Door or lock, Leak, Paint, Other…}
Tell us more * {long}
Photos {photo: 4}
How soon? * {choice: Now - it is dangerous, Today, This week, When you can}
When is someone at home? {choice: Morning, Afternoon, Evening, Any time}
May we come in if nobody is home? {yesno}`],
  society: ['Society complaint', 'i-warn', '', `
Name *
Flat number *
Phone number
What is it about? * {choice: Noise, Parking, Water, Rubbish, Security, Lift, Pets, Other…}
Where and when? *
Tell us more {long}
Photos {photo: 3}
Has it happened before? {yesno}
What would you like us to do? {long}
Signature {sign}`],
  gatepass: ['Gate pass', 'i-lock', '', `
Pass number *
Date *
Name *
Phone number
Flat or office visited *
Why? {choice: Guest, Delivery, Repair, House help, Moving things, Other…}
Vehicle number
Things carried {table: Item, How many=number}
Time in {time}
Time out {time}
Allowed by *
Signature {sign}`],
  parking: ['Parking space', 'i-square', '', `
Name *
Flat number *
Phone number *
Vehicles * {table: Vehicle number, Kind, Colour}
Owner or tenant? {choice: Owner, Tenant}
Space wanted {choice: Covered, Open, Either}
Number of the space {short}
From {date}
I will park only in my space * {checkbox}
Signature {sign}`],
  househelp: ['House help details', 'i-user', '', `
Name *
Phone number *
Address *
Photo {photo}
Work {multi: Cooking, Cleaning, Washing, Child care, Driving, Gardening}
From what time? {time}
Till what time? {time}
Which days off? {multi: Sunday, Two days a month, As agreed}
Pay for a month {money}
Starts on {date}
Someone who knows them {table: Name, Phone, How they know them}
Person to call in an emergency
Their phone number {phone}`],
  nochoice: ['No objection letter', 'i-shield', 'Filled in and signed by the one who agrees.', `
Name of the one who agrees *
Address *
Phone number
I have no objection to * {long}
Name of the person it is for *
Where it will be shown {short}
From {date}
Until {date}
Conditions {long}
Signature * {sign}
Date *`],
  propertyvisit: ['House hunting notes', 'i-home', 'One form for each home you see.', `
Address *
Date
Rent or price {money}
Deposit {money}
Size and rooms {short}
Floor {number}
How is it? {grid: Light, Air, Water, Noise, Neighbours, Shops near by, Way to work | Bad, So-so, Good}
What must be repaired? {long}
Photos {photo: 6}
Phone number of the owner or agent
All in all {stars}
What do we say? {choice: Take it, See it again, No}`],

  /* ================= checks and safety ================= */
  vehiclecheck: ['Vehicle check', 'i-check', 'Before the day’s first drive.', `
Vehicle number *
Driver *
Date *
Kilometres now {number}
Check * {grid: Tyres, Brakes, Lights, Horn, Mirrors, Oil, Water, Seat belts | Good, Needs work}
Papers in the vehicle {multi: Registration, Insurance, Pollution certificate, Permit, Driving licence}
Photos {photo: 4}
Safe to drive? * {yesno}
What must be repaired? {long} <Safe to drive = No>
Signature {sign}`],
  kitchen: ['Kitchen hygiene check', 'i-check', '', `
Kitchen *
Date *
Checked by *
Clean and safe {grid: Floors, Work tops, Cloths and sponges, Hands and nails, Hair covered, Bins closed, No insects | Yes, No}
Temperatures {table: Fridge or freezer, Degrees=number}
Food out of date {yesno}
What was thrown away? {long} <Food out of date = Yes>
Photos {photo: 4}
To do {table: What, Who, By when=date}
Signature {sign}`],
  site: ['Building site safety', 'i-warn', '', `
Site *
Date *
Checked by *
How many workers? {number}
Check * {grid: Helmets, Shoes, Safety belts, Ladders, Scaffolding, Wires covered, First-aid box, Drinking water | Good, Needs work, Missing}
Anything dangerous? * {yesno}
What? {long} <Anything dangerous = Yes>
Work was stopped {yesno} <Anything dangerous = Yes>
Photos {photo: 6}
Signature * {sign}`],
  fire: ['Fire safety check', 'i-warn', '', `
Building *
Date *
Checked by *
Extinguishers {table: Where, Number, Good until=date}
Check {grid: Exits open, Exit signs lit, Alarm works, Hoses in place, Stairs clear | Yes, No}
Last fire drill {date}
How many minutes did it take to get out? {number}
To put right {table: What, Who, By when=date}
Signature {sign}`],
  cleaninglog: ['Cleaning log', 'i-todo', '', `
Place *
Date *
What was cleaned {table: What, At what time, By whom}
Things running out {multi: Soap, Paper, Phenyl, Bags, Gloves, Nothing}
Anything broken? {yesno}
What? <Anything broken = Yes>
Checked by {short}
Signature {sign}`],
  machine: ['Machine service record', 'i-settings', '', `
Machine *
Number
Where does it stand?
Date *
Done by *
What was done * {long}
Parts changed {table: Part, How many=number, Price=money, Amount=amount}
Hours run {number}
Works well now? * {yesno}
Next service {date}
Photos {photo: 2}
Signature {sign}`],
  quality: ['Quality check', 'i-check', '', `
Product *
Batch number *
Date *
How many were checked? {number}
How many were good? {number}
How many were not good? {total: How many were checked - How many were good}
What was wrong? {multi: Size, Colour, Scratches, Broken, Label, Packing, Nothing}
Photos {photo: 4}
Send it out? * {choice: Yes, After repair, No}
Checked by *
Signature {sign}`],
  handover: ['Work handed over', 'i-check', 'When a job is finished.', `
Customer *
Address
Date finished *
What was done * {table: Work, Finished}
Are you happy with it? * {yesno}
What is still open? {long} <Are you happy with it = No>
Finished by {date} <Are you happy with it = No>
Photos {photo: 6}
Papers and keys given {multi: Bill, Warranty card, Keys, Manual}
How did we do? {stars}
Signature of the customer * {sign}`],

  /* ================= travel ================= */
  travel: ['Traveller details', 'i-move', '', `
Full name as on the ID *
Date of birth *
Phone number *
Email address
Food {choice: Vegetarian, Non-vegetarian, Jain}
Seat {choice: Window, Aisle, Either}
Room {choice: Single, Double, Shared}
Any illness or medicine? {long}
Person to call in an emergency *
Their phone number * {phone}
Signature {sign}`],
  travelrequest: ['Work travel request', 'i-move', '', `
Name *
Department
Where to? *
Why? * {long}
From * {date}
To * {date}
How? {choice: Train, Bus, Flight, Car}
What will it cost? {table: What, Amount=money}
Advance needed {money}
Agreed {yesno}
Agreed by {short} <Agreed = Yes>
Signature {sign}`],
  hotel: ['Guest registration', 'i-home', 'For hotels, hostels and home stays.', `
Full name *
Phone number *
Email address
Home address *
From which country?
Coming from
Going to
Arrival * {date}
Leaving * {date}
How many people? {number}
Kind of ID shown * {choice: Aadhaar, Passport, Voter ID, Driving licence}
Last four digits of the ID {short}
Vehicle number
Room number
Signature * {sign}`],
  taxi: ['Taxi or bus booking', 'i-move', '', `
Name *
Phone number *
From where? *
To where? *
Date *
Pick-up time * {time}
One way or both? {choice: One way, Both ways}
Date back {date} <One way or both = Both ways>
How many people? {number}
Kind of vehicle {choice: Small car, Big car, Tempo, Bus}
Stops on the way {long}
Price {money}
Advance {money}
Still to pay {total: Price - Advance}`],
  packing: ['Packing list', 'i-todo', '', `
Where are you going?
From {date}
Papers {multi: Tickets, ID, Passport, Insurance, Hotel booking, Money and cards}
Clothes {multi: Day clothes, Night clothes, Warm clothes, Rain coat, Shoes, Swimwear}
Bathroom {multi: Toothbrush, Soap, Towel, Comb, Medicines, Sun cream}
Machines {multi: Phone, Charger, Power bank, Camera, Headphones}
Before leaving {multi: Gas off, Water off, Windows shut, Plants watered, Keys with a neighbour}
Something else {long}`],
  driver: ['Driver’s trip sheet', 'i-write', '', `
Driver *
Vehicle number *
Date *
Trips * {table: From, To, Start km=number, End km=number}
Diesel or petrol {table: Litres=number, Price for a litre=money, Amount=amount}
Tolls and parking {money}
Any trouble on the way? {yesno}
What? {long} <Any trouble on the way = Yes>
Signature {sign}`],

  /* ================= money ================= */
  loan: ['Loan request', 'i-budget', 'For a group, a society or a friend.', `
Name *
Phone number *
Address
How much? * {money}
What is it for? * {long}
Pay back over {choice: Three months, Six months, One year, Two years, Other…}
How much each month? {money}
Work
Income for a month {money}
Other loans {table: From whom, Still to pay=money}
Who stands for you? {table: Name, Phone}
Signature * {sign}
Date *`],
  receiptform: ['Money received', 'i-receipt', '', `
Receipt number * {short}
Date *
Received from *
How much? * {money}
In words {short}
What for? *
How? {choice: Cash, UPI, Cheque, Bank transfer}
Cheque or transaction number {short}
Still to pay {money}
Received by *
Signature * {sign}`],
  chit: ['Savings group entry', 'i-people', '', `
Name *
Phone number *
Address
Name of the group *
How much each month? * {money}
For how many months? {number}
Money comes to {short}
Person to get it if something happens {short}
How related
I will pay on time each month * {checkbox}
Signature * {sign}`],
  pettycash: ['Petty cash', 'i-budget', '', `
From * {date}
To {date}
Kept by *
Money at the start * {money}
Money spent * {table: Date=date, What for, Amount=money}
Money left {total: Money at the start - Money spent}
Photos of bills {photo: 6}
Checked by {short}
Signature {sign}`],
  budgetask: ['Money for a project', 'i-chart', '', `
Name of the project *
Who asks? *
What is it for? * {long}
What will it cost? * {table: What, How many=number, Price=money, Amount=amount}
What do we have already? {money}
What we need {total: What will it cost - What do we have}
Start {date}
End {date}
What happens if we do not do it? {long}
Signature {sign}`],
  insurance: ['Damage claim notes', 'i-shield', 'For your own papers. The company will have its own form.', `
Name *
Policy number
Phone number of the company {phone}
What was damaged? *
Date *
Time {time}
Where?
What happened? * {long}
Photos {photo: 6}
What is it worth? {table: Item, Year bought=number, Price=money}
Told the police? {yesno}
Number of the police report {short} <Told the police = Yes>
Who saw it? {table: Name, Phone}
Signature {sign}`],

  /* ================= clubs, sport and good causes ================= */
  donation: ['Donation', 'i-star', 'Thank you. Every rupee helps.', `
Name *
Phone number *
Email address
How much? * {money}
What for? {choice: Where it is needed most, Food, School, Health, Building, Other…}
How often? {choice: Once, Every month, Every year}
How will you give it? {choice: Cash, UPI, Cheque, Bank transfer}
Address, if you want a receipt {long}
Do not show my name {checkbox}`],
  sports: ['Sports team', 'i-people', '', `
Name of the player *
Date of birth *
Photo {photo}
Phone number *
Which sport? * {choice: Cricket, Football, Kabaddi, Badminton, Volleyball, Kho-kho, Other…}
Where do you play? {short}
Size of the shirt {choice: S, M, L, XL, XXL}
Number you would like {number}
Hurt before? {long}
Name of the parent, if under 18
Person to call in an emergency *
Their phone number * {phone}
I know that sport can hurt, and I play at my own risk * {checkbox}
Signature * {sign}`],
  tournament: ['Tournament team entry', 'i-star', '', `
Name of the team *
Captain *
Phone number *
Players * {table: Name, Age=number, Shirt number=number}
Coach
Colour of the shirt
Entry fee {money}
Paid {yesno}
We will keep to the rules * {checkbox}
Signature of the captain * {sign}`],
  temple: ['Seva or annadanam', 'i-star', '', `
Name *
Phone number *
Which seva? * {choice: Archana, Abhishekam, Annadanam, Special pooja, Flowers, Other…}
Date *
In whose name? {table: Name, Gotra, Star}
For how many people? {number}
Amount {money}
How will you pay? {choice: Cash, UPI, Cheque}
Will you be there? {yesno}
Address for the prasadam {long} <Will you be there = No>`],
  petition: ['Petition', 'i-sign', 'Read what we ask for, then sign.', `
> Write here what you ask for, whom you ask, and why.
I agree with this * {checkbox}
Name *
Village or area *
Phone number
Why does it matter to you? {long}
Signature * {sign}
Date *`],
  adoptpet: ['Adopt a pet', 'i-smile', '', `
Name *
Phone number *
Address *
Which animal? * {choice: Dog, Cat, Bird, Rabbit, Other…}
Kind of home {choice: Flat, House, House with a garden}
Is it your own home? {choice: Own, Rented and pets are allowed, Rented and I must ask}
Who lives there? {table: Name, Age=number}
Any pets now? {yesno}
Which? <Any pets now = Yes>
How many hours will it be alone? {number}
Who looks after it when you travel?
Why do you want a pet? {long}
I will care for it all its life * {checkbox}
Signature * {sign}`],
  needhelp: ['Ask for help', 'i-people', 'Only the people who help will see this.', `
Name *
Phone number *
Where do you live? * {long}
How many people are at home? {number}
Children under 5 {number}
What do you need? * {multi: Food, Water, Medicine, Clothes, A place to stay, School fees, Someone to talk to}
How soon? * {choice: Today, This week, This month}
Tell us more {long}
Who else is helping? {short}
You may tell others who can help {yesno}`],
  hobbyclub: ['Join our club', 'i-smile', '', `
Name *
Phone number *
Birthday
Which club? * {choice: Reading, Music, Walking, Chess, Gardening, Photography, Cooking, Other…}
How good are you at it? {scale: New to it, Very good}
Which day suits you? {multi: Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, Sunday}
What can you teach others? {long}
You may add me to the group chat {yesno}`],

  /* ================= surveys and votes ================= */
  vote: ['Vote', 'i-check', 'One vote for each person.', `
Name or flat number *
Whom do you choose? * {choice: First person, Second person, Third person, None of them}
Do you agree with the plan? * {choice: Yes, No, I do not mind}
Anything to say? {long}
Signature {sign}`],
  poll: ['Pick a date', 'i-clock', 'Tick every day that suits you.', `
Your name *
Which days suit you? * {multi: Friday evening, Saturday morning, Saturday evening, Sunday morning, Sunday evening}
Best time {choice: Morning, Afternoon, Evening}
Where? {choice: At my place, Outside, Online, I do not mind}
How many will come with you? {number}`],
  staffsurvey: ['How is work?', 'i-chart', 'No names. We want to know how it really is.', `
How long have you been here? {choice: Less than a year, 1 to 3 years, 3 to 5 years, Longer}
How do you feel about these? {grid: My work is useful, I know what to do, My manager listens, My team helps, I am paid fairly, I can go home on time | No, Partly, Yes}
Would you tell a friend to work here? {scale: Never, Surely}
What is the best thing here? {long}
What one thing should change? {long}`],
  market: ['Would you buy this?', 'i-tag', '', `
> Say here what the product is and show a picture of it.
Your age {choice: Under 18, 18 to 24, 25 to 34, 35 to 49, 50 or more}
Would you use it? * {choice: Yes, Perhaps, No}
How often? {choice: Every day, Every week, Now and then} <Would you use it = Yes>
What is a fair price? {money}
Too much money would be {money}
What do you use now? {short}
What do you like about it? {long}
What do you not like? {long}`],
  food: ['Restaurant feedback', 'i-smile', 'Thank you for eating with us.', `
Table or bill number {short}
What did you eat?
How was it? {grid: Taste, Hot and fresh, Service, Cleanliness, Price | Poor, Fair, Good, Excellent}
All in all * {stars}
Did you wait too long? {yesno}
What should we add to the menu?
Will you come again? {choice: Yes, Perhaps, No}
Birthday, for a surprise {date}
Phone number`],
  village: ['House-to-house survey', 'i-home', '', `
House number *
Name of the head of the family *
Phone number
People in the house {table: Name, Age=number, Studies or work}
Kind of house {choice: Brick, Part brick, Mud, Rented}
What is there? {multi: Electricity, Tap water, Toilet, Gas, Internet, Road}
Where does the water come from? {choice: Tap, Well, Hand pump, Tanker, Other…}
Children not going to school {number}
What is needed most? {long}
Asked by {short}
Date`],
  website: ['Website or app feedback', 'i-chart', '', `
What did you come here to do? * {short}
Did you manage it? * {choice: Yes, Partly, No}
What got in the way? {long} <Did you manage it = No>
How easy was it? {scale: Very hard, Very easy}
What did you use? {choice: Phone, Computer, Tablet}
Picture of the problem {photo: 2}
Email address, if we may write back {email}`],

  /* ================= family and home life ================= */
  emergency: ['Emergency card', 'i-warn', 'Keep one at home and one in your bag.', `
Name *
Date of birth
Blood group {drop: A+, A-, B+, B-, AB+, AB-, O+, O-, Not known}
Address
People to call * {table: Name, How related, Phone}
Doctor and phone number {short}
Illnesses {long}
Medicines {table: Medicine, How much, When}
Allergies {long}
Hospital near by`],
  babysitter: ['Notes for the baby-sitter', 'i-smile', '', `
Names and ages of the children *
Where we are {short}
Phone number *
Another phone number {phone}
Back at {time}
What they may eat {long}
What they must not eat {long}
Bed time {time}
How they like to go to sleep {long}
Medicine {table: Medicine, How much, When}
May they watch TV? {yesno}
House rules {long}`],
  petcare: ['Notes for the pet-sitter', 'i-smile', '', `
Name of the pet *
Kind and age {short}
Phone number *
From {date}
To {date}
Food {table: What, How much, When}
Walks {short}
Medicine {long}
Likes {long}
Is afraid of
Vet and phone number {short}
If something happens, you may take it to the vet * {checkbox}
Signature {sign}`],
  family: ['Family details', 'i-people', 'All in one place, for school, office and doctor.', `
Name of the family *
Address *
People {table: Name, Date of birth=date, Blood group, Phone}
Doctor
School
Papers and where they are kept {table: What, Where}
Things to pay each month {table: What, Amount=money, Day=number}
Person to call in an emergency
Their phone number {phone}`],
  matrimony: ['Marriage details', 'i-star', '', `
Photo {photo}
Name *
Date of birth *
Time of birth {time}
Place of birth
Height {short}
Religion and community {short}
Star and rasi {short}
Studies *
Work *
Income in a year {money}
Father’s name and work
Mother’s name and work
Brothers and sisters {table: Name, Married, Work}
About me {long}
Whom we are looking for {long}
Phone number *`],
  homebudget: ['Money at home this month', 'i-budget', '', `
Month *
Money that came in * {table: From where, Amount=money}
Home {money}
Food {money}
School {money}
Travel {money}
Health {money}
Fun {money}
Other {money}
Left at the end {total: Money that came in - Home - Food - School - Travel - Health - Fun - Other}
What can we save next month? {long}`],
  will: ['Notes for a will', 'i-write', 'Only notes to take to a lawyer. This is not a will.', `
Name *
Date *
Address
Family {table: Name, How related, Age=number}
What I own {table: What, Where, About how much=money}
What I owe {table: To whom, Amount=money}
Who gets what {table: What, Who}
Who should see to it?
Who looks after the children? {short}
Questions for the lawyer {long}`]
});

/* How they stand on the shelf. Each form is on one of them. */
const FORM_GROUPS = [
  ['Most used', ['register', 'order', 'feedback', 'appointment', 'job', 'consent', 'contact', 'quiz']],
  ['Shop and orders', ['cake', 'quote', 'repair', 'exchange', 'warranty', 'tailor', 'stock', 'purchase', 'supplier', 'homedelivery', 'delivery', 'complaint']],
  ['Services', ['client', 'salon', 'gym', 'vehicleservice', 'cleaning', 'interior', 'tattoo', 'pandit', 'member']],
  ['Events and guests', ['rsvp', 'party', 'wedding', 'hall', 'catering', 'photographer', 'volunteer', 'stall', 'speaker', 'contest', 'eventfeedback', 'visitor']],
  ['Work and staff', ['leave', 'joining', 'interview', 'review', 'exit', 'timesheet', 'overtime', 'daily', 'shift', 'attendance', 'equipment', 'training', 'meeting', 'suggestion', 'referral', 'incident']],
  ['School and classes', ['admission', 'trip', 'tuition', 'course', 'tc', 'studentleave', 'parentmeeting', 'scholarship', 'library', 'daycare', 'teacherfeedback', 'bookreport', 'quizscience', 'quizindia']],
  ['Health', ['patient', 'clinic', 'dental', 'medicalhistory', 'treatmentconsent', 'vaccine', 'sugar', 'symptom', 'blooddonor', 'yoga', 'counselling']],
  ['Home, rent and society', ['rent', 'tenant', 'movein', 'moveout', 'homerepair', 'society', 'gatepass', 'parking', 'househelp', 'nochoice', 'propertyvisit']],
  ['Checks and safety', ['inspect', 'vehiclecheck', 'kitchen', 'site', 'fire', 'cleaninglog', 'machine', 'quality', 'handover']],
  ['Money', ['expense', 'advance', 'loan', 'receiptform', 'pettycash', 'budgetask', 'chit', 'insurance']],
  ['Travel', ['travel', 'travelrequest', 'hotel', 'taxi', 'driver', 'packing']],
  ['Clubs and good causes', ['donation', 'sports', 'tournament', 'temple', 'petition', 'needhelp', 'adoptpet', 'hobbyclub']],
  ['Surveys and votes', ['survey', 'vote', 'poll', 'staffsurvey', 'market', 'food', 'website', 'village']],
  ['Family', ['emergency', 'family', 'homebudget', 'babysitter', 'petcare', 'matrimony', 'will']]
];

/** Other words people look for a form by. */
const FORM_WORDS = {
  register: 'sign up booking ticket', order: 'buy', job: 'employment biodata career', consent: 'permission agreement', appointment: 'booking doctor salon', client: 'intake customer onboarding', exchange: 'return replace', supplier: 'vendor', purchase: 'requisition buy',
  warranty: 'guarantee', pandit: 'priest puja religious', temple: 'puja prasad mandir', joining: 'onboarding hr staff', review: 'appraisal performance', exit: 'resignation interview hr', incident: 'injury', equipment: 'asset laptop', trip: 'permission slip excursion field',
  tc: 'transfer leaving bonafide study conduct', studentleave: 'absent holiday', daycare: 'creche nursery child', tenant: 'renter police', movein: 'checklist flat', moveout: 'vacate flat', homerepair: 'maintenance plumber electrician', society: 'apartment', gatepass: 'visitor security', nochoice: 'noc certificate', househelp: 'maid cook driver servant',
  site: 'construction', receiptform: 'receipt payment', chit: 'chit fund', insurance: 'claim accident', donation: 'charity ngo', petition: 'signature', vote: 'election ballot', poll: 'schedule meeting', market: 'research product', matrimony: 'biodata wedding shaadi', will: 'property inheritance', sugar: 'diabetes blood pressure bp',
  counselling: 'therapy mental', treatmentconsent: 'surgery operation', rsvp: 'invite', visitor: 'guest log register', expense: 'reimbursement bill', leave: 'holiday absence', contact: 'address', hotel: 'check in homestay', taxi: 'cab bus', packing: 'checklist luggage', sports: 'cricket football registration', needhelp: 'relief aid'
};

/** Ties and totals written in the text. @returns [plain text, ties, totals, right answers] */
FormKit.reading = function (text) {
  const ties = [], sums = [], right = [];
  const plain = text.split('\n').map(l => {
    let m; const name = () => l.replace(/\s*\{.*$/, '').replace(/\s*\*\s*$/, '').trim();
    if ((m = /\s*==(.+)$/.exec(l))) { l = l.slice(0, m.index); right.push([name(), m[1].trim()]); }
    if ((m = /\s*<([^<>=]+)=([^<>]+)>\s*$/.exec(l))) { l = l.slice(0, m.index); ties.push([name(), m[1].trim(), m[2].trim()]); }
    if ((m = /\s*\{total:([^{}]+)\}\s*$/.exec(l))) { const [first, ...rest] = m[1].split(/\s(?=[+-]\s)/).map(s => s.trim()); l = l.slice(0, m.index); sums.push([name(), first, rest.map(r => [r[0], r.slice(1).trim()])]); l += ' {total}'; }
    return l;
  }).join('\n');
  return [plain, ties, sums, right];
};
