/* Fylunor — the ready-made sheets, as short descriptions. js/sheetstart.js makes them.
 *
 *   >  a shelf               *  a sheet ~ words to find it by
 *   Name:kind|…              its columns: d date, x date that runs out, m money, n number, p percent,
 *                            c tick, h time, # counts by itself, w long words, l=a,b a list to choose from,
 *                            k=a,b a narrow one; a formula comes after = with {Column} for this row
 *   ^ Name=formula|…         what stands on top, with [Column] for the whole column
 *   - a|b|c                  a row to begin with; t is today, t-3 three days ago
 *   + row|value|how          one more tab: a summary with a chart
 *   ? Name:kind=value|note   a line of a calculator; a formula uses [Name]
 */
const SHEET_READY = `
>Money at home
*Expense tracker~daily spending cash upi wallet kharcha
Date:d|What|Category:l=Food,Travel,Rent,Bills,Health,Shopping,School,Fun,Other|Paid by:l=Cash,UPI,Card,Bank|Amount:m
^Spent in all=SUM([Amount])|This month=SUMIFS([Amount],[Date],">="&EOMONTH(TODAY(),-1)+1)|Today=SUMIFS([Amount],[Date],TODAY())
-t-5|Vegetables and fruit|Food|UPI|640
-t-4|Bus pass|Travel|Cash|500
-t-2|Electricity bill|Bills|UPI|1850
-t|Medicines|Health|Card|420
+Category|Amount|sum
*Monthly budget~plan household salary
Category|Planned:m|Spent:m|Left:m={Planned}-{Spent}|Used:p={Spent}/{Planned}
^Planned=SUM([Planned])|Spent=SUM([Spent])|Left=SUM([Planned])-SUM([Spent])
-Rent|15000|15000
-Food|9000|6200
-Travel|3000|1850
-Bills|4000|3900
-School|6000|6000
-Savings|8000|8000
*Yearly budget~twelve months plan
Category|Apr:m|May:m|Jun:m|Jul:m|Aug:m|Sep:m|Oct:m|Nov:m|Dec:m|Jan:m|Feb:m|Mar:m|Year:m=SUM({Apr}:{Mar})
^Year=SUM([Year])|Each month=SUM([Year])/12
-Rent|15000|15000|15000
-Food|9000|8700|9400
-Bills|3800|4100|3900
*Money in and out~cash flow income expense balance
Date:d|What|Money in:m|Money out:m|Balance:m=SUM(Money in,first)-SUM(Money out,first)
^In=SUM([Money in])|Out=SUM([Money out])|Left=SUM([Money in])-SUM([Money out])
-t-9|Salary|45000|
-t-7|Rent||15000
-t-3|Groceries||4200
*Savings goals~target fund save
Goal|Needed:m|Saved:m|By:d|Still to save:m=MAX(0,{Needed}-{Saved})|Done:p={Saved}/{Needed}|Each month:m={Still to save}/MAX(1,DATEDIF(TODAY(),{By},"M"))
^Needed=SUM([Needed])|Saved=SUM([Saved])
-Emergency fund|150000|60000|t+300
-Scooter|95000|20000|t+400
-Family trip|60000|15000|t+180
*Bills to pay~electricity water phone due dates reminder
Bill|Due:x|Amount:m|Status:l=To pay,Paid|Paid on:d
^To pay=SUMIFS([Amount],[Status],"To pay")|Paid=SUMIFS([Amount],[Status],"Paid")
-Electricity|t+6|1850|To pay
-Water|t+12|420|To pay
-Internet|t-3|799|Paid|t-4
*Subscriptions~ott apps renewals monthly
Name|Costs:m|Every:l=Month,3 months,Year|Renews on:x|In a year:m={Costs}*SWITCH({Every},"Month",12,"3 months",4,1)
^In a year=SUM([In a year])|Each month=SUM([In a year])/12
-Music|119|Month|t+5
-Films|499|Year|t+140
-Cloud space|130|Month|t+18
*Money lent and borrowed~loan friends udhaar give take
Person|Date:d|Kind:l=I gave,I took|Amount:m|Paid back:m|Left:m={Amount}-{Paid back}|Return by:x
^To get back=SUMIFS([Left],[Kind],"I gave")|To give back=SUMIFS([Left],[Kind],"I took")
-Ravi|t-40|I gave|5000|2000|t+20
-Meena|t-15|I took|3000|0|t+45
*Investments~mutual fund fd gold shares ppf
Name|Kind:l=Fixed deposit,Mutual fund,Shares,Gold,PPF,Other|Put in:m|Worth now:m|Gain:m={Worth now}-{Put in}|Gain %:p={Gain}/{Put in}
^Put in=SUM([Put in])|Worth now=SUM([Worth now])|Gain=SUM([Worth now])-SUM([Put in])
-Bank deposit|Fixed deposit|100000|107000
-Index fund|Mutual fund|60000|68400
-Gold|Gold|45000|52000
+Kind|Worth now|sum
*What we own and owe~net worth assets liabilities
What|Kind:l=We own,We owe|Amount:m
^We own=SUMIFS([Amount],[Kind],"We own")|We owe=SUMIFS([Amount],[Kind],"We owe")|Worth=SUMIFS([Amount],[Kind],"We own")-SUMIFS([Amount],[Kind],"We owe")
-Bank savings|We own|120000
-Gold|We own|250000
-Bike loan|We owe|45000
*Tax saving list~80c deduction investment proof
What|Section|Paid:m|Proof kept:c
^In all=SUM([Paid])
-Provident fund|80C|60000|TRUE
-Life insurance|80C|24000|FALSE
-Health insurance|80D|18000|TRUE
*Credit card spending~card limit
Date:d|Shop|Category:l=Food,Travel,Shopping,Bills,Fun,Other|Amount:m|Bill paid:c
^Spent=SUM([Amount])|Not paid yet=SUMIFS([Amount],[Bill paid],FALSE)
-t-8|Petrol|Travel|1200|FALSE
-t-6|Clothes|Shopping|3400|FALSE
+Category|Amount|sum
>Business
*Sales register~daily sales shop orders
Date:d|Customer|Item|Qty:n|Rate:m|Amount:m={Qty}*{Rate}|Paid by:l=Cash,UPI,Card,Credit
^Sales=SUM([Amount])|Today=SUMIFS([Amount],[Date],TODAY())|On credit=SUMIFS([Amount],[Paid by],"Credit")
-t-2|Walk in|Rice 5 kg|3|320|Cash
-t-1|Lakshmi Stores|Oil 1 L|12|165|Credit
-t|Walk in|Sugar 1 kg|4|46|UPI
+Item|Amount|sum
*Customer ledger~khata udhaar credit book hisab
Date:d|Customer|What|You gave:m|You got:m
^To collect=SUM([You gave])-SUM([You got])|Given=SUM([You gave])|Got=SUM([You got])
-t-12|Lakshmi|Groceries|1450|
-t-9|Ravi|Groceries|800|
-t-4|Lakshmi|Part payment||1000
+Customer|You gave|sum
*Invoice register~bills raised gst due
Invoice|Date:d|Customer|Amount:m|GST %:l=0,5,12,18,28|GST:m={Amount}*{GST %}/100|Total:m={Amount}+{GST}|Due:x|Status:l=Paid,Partly paid,Not paid
^Billed=SUM([Total])|GST=SUM([GST])|Not paid=SUMIFS([Total],[Status],"Not paid")
-INV-001|t-20|Asha Traders|12000|18|t-5|Paid
-INV-002|t-8|Green Mart|8500|5|t+7|Not paid
*GST purchase and sales~input output tax return cgst sgst
Date:d|Bill no.|Party|Kind:l=Sale,Purchase|Before tax:m|Rate:l=0,5,12,18,28|CGST:m={Before tax}*{Rate}/200|SGST:m={Before tax}*{Rate}/200|Total:m={Before tax}+{CGST}+{SGST}
^Tax on sales=SUMIFS([CGST],[Kind],"Sale")+SUMIFS([SGST],[Kind],"Sale")|Tax on purchases=SUMIFS([CGST],[Kind],"Purchase")+SUMIFS([SGST],[Kind],"Purchase")|To pay=MAX(0,SUMIFS([CGST],[Kind],"Sale")*2-SUMIFS([CGST],[Kind],"Purchase")*2)
-t-10|S-14|Asha Traders|Sale|20000|18
-t-6|P-88|Metro Supplies|Purchase|11000|18
*Payments to collect~receivables outstanding ageing overdue
Customer|Bill|Amount:m|Got:m|Left:m={Amount}-{Got}|Due:d|Days late:n=IF({Left}<=0,0,MAX(0,TODAY()-{Due}))
^To collect=SUM([Left])|Late=SUMIFS([Left],[Days late],">0")
-Asha Traders|INV-014|24000|10000|t-12
-Green Mart|INV-019|8600|0|t+9
*Payments to make~payables suppliers vendors
Supplier|Bill|Amount:m|Paid:m|Left:m={Amount}-{Paid}|Due:x
^To pay=SUM([Left])
-Metro Supplies|MS-204|32000|12000|t+5
-Sun Packaging|771|5400|0|t+14
*Business expenses~office cost petty voucher
Date:d|What|Head:l=Rent,Salary,Travel,Stock,Power,Phone,Repairs,Other|Bill no.|Amount:m|GST in it:m
^Spent=SUM([Amount])|GST in it=SUM([GST in it])
-t-9|Shop rent|Rent|R-12|18000|0
-t-6|Delivery auto|Travel||650|0
-t-2|Printer ink|Other|4471|1180|180
+Head|Amount|sum
*Petty cash book~cash box
Date:d|Voucher|What|In:m|Out:m|In the box:m=SUM(In,first)-SUM(Out,first)
^In the box now=SUM([In])-SUM([Out])
-t-7|1|From the bank|5000|
-t-6|2|Tea and snacks||240
-t-3|3|Courier||180
*Profit and loss~income statement month
Item|Kind:l=Income,Cost|This month:m|Last month:m|Change:m={This month}-{Last month}
^Income=SUMIFS([This month],[Kind],"Income")|Costs=SUMIFS([This month],[Kind],"Cost")|Profit=SUMIFS([This month],[Kind],"Income")-SUMIFS([This month],[Kind],"Cost")
-Sales|Income|185000|172000
-Stock bought|Cost|96000|91000
-Rent|Cost|18000|18000
-Salaries|Cost|32000|32000
*Orders~order tracker delivery status
Order|Date:d|Customer|Item|Qty:n|Amount:m|Deliver by:d|Status:l=New,Packed,Sent,Delivered,Cancelled
^Orders=COUNTA([Order])|Worth=SUM([Amount])|Not delivered=COUNTIFS([Order],"<>",[Status],"<>Delivered")
-1001|t-4|Asha|Gift box|2|1400|t+1|Packed
-1002|t-3|Kiran|Candles|6|900|t+2|New
+Status|Order|count
*Leads~enquiries follow up crm clients
Name|Phone|From:l=Shop,Phone,Website,Friend,Social media|Wants|Worth:m|Stage:l=New,Called,Meeting,Quoted,Won,Lost|Next call:x
^Open=COUNTA([Name])-COUNTIFS([Stage],"Won")-COUNTIFS([Stage],"Lost")|Won=SUMIFS([Worth],[Stage],"Won")
-Suresh|98480 00000|Website|Kitchen cabinet|45000|Quoted|t+2
-Farah|99890 00000|Friend|Wardrobe|32000|New|t+1
+Stage|Worth|sum
*Quotation comparison~quotes vendors cheapest
Item|Qty:n|Seller A:m|Seller B:m|Seller C:m|Lowest:m=MIN({Seller A}:{Seller C})|Best:t=INDEX({"A","B","C"},MATCH({Lowest},{Seller A}:{Seller C},0))|Cost:m={Qty}*{Lowest}
^Cost at the lowest=SUM([Cost])
-Chairs|20|1450|1390|1520
-Tables|5|4200|4350|4100
*Commission~salesperson target incentive
Person|Sales:m|Rate:p|Commission:m={Sales}*{Rate}|Target:m|Reached:p={Sales}/{Target}
^Sales=SUM([Sales])|Commission=SUM([Commission])
-Asha|240000|3%|200000
-Ravi|150000|3%|200000
*Cost and selling price~pricing margin profit
Item|Cost:m|Margin:p|Sell at:m={Cost}/(1-{Margin})|Profit:m={Sell at}-{Cost}|GST:p|With GST:m={Sell at}*(1+{GST})
-Cotton bag|85|30%|5%
-Steel bottle|240|25%|18%
*Rent received~tenants shops monthly
Tenant|Place|Month:d|Rent:m|Got:m|Left:m={Rent}-{Got}|Paid on:d
^Rent=SUM([Rent])|Left=SUM([Left])
-Naveen|Flat 2B|t|14000|14000|t-2
-Rao Stores|Shop 1|t|22000|10000|t-1
>Shop and stock
*Stock list~inventory reorder godown
Item|Code|In stock:n|Least to keep:n|Cost:m|Worth:m={In stock}*{Cost}|To do:t=IF({In stock}<={Least to keep},"Buy more","Enough")
^Items=COUNTA([Item])|Worth=SUM([Worth])|To buy=COUNTIFS([To do],"Buy more")
-Rice 5 kg|R05|42|15|290
-Oil 1 L|O01|9|12|148
-Sugar 1 kg|S01|60|20|42
*Stock in and out~movement register
Date:d|Item|In:n|Out:n|Who|Note
^In=SUM([In])|Out=SUM([Out])
-t-5|Rice 5 kg|50||Metro Supplies|
-t-3|Rice 5 kg||8|Counter|
-t-1|Oil 1 L||5|Counter|
*Price list~rate card mrp
Item|Unit|MRP:m|Discount:p|Price:m={MRP}*(1-{Discount})
-Notebook 200 pages|each|80|10%
-Ball pen|box of 10|100|15%
*Purchase list~buying order supplier
Item|Qty:n|Unit|Rate:m|Amount:m={Qty}*{Rate}|Supplier|Got it:c
^To spend=SUM([Amount])|Got=SUMIFS([Amount],[Got it],TRUE)
-Flour|25|kg|38|Metro Supplies|FALSE
-Butter|5|kg|520|City Dairy|TRUE
*Items running out of date~expiry medicine food batch
Item|Batch|Qty:n|Good until:x|Days left:n={Good until}-TODAY()
^Out of date=COUNTIFS([Days left],"<0",[Qty],">0")|In 30 days=COUNTIFS([Days left],">=0",[Days left],"<=30")
-Milk powder|B-201|12|t+20
-Cough syrup|C-88|6|t+190
-Biscuits|K-7|30|t-2
*Day end cash~counter closing denomination
Note:n|How many:n|Amount:m={Note}*{How many}
^Cash in hand=SUM([Amount])
-500|12
-200|8
-100|21
-50|14
-20|30
-10|25
*Assets~equipment furniture machines register
Item|Bought on:d|Cost:m|Years it lasts:n|Worth now:m=MAX(0,{Cost}*(1-YEARFRAC({Bought on},TODAY())/{Years it lasts}))|Where|With whom
^Cost=SUM([Cost])|Worth now=SUM([Worth now])
-Laptop|t-400|52000|4|Office|Asha
-Printer|t-700|14000|5|Office|
*Recipe cost~food kitchen restaurant plate
Item|Needed:n|Unit|Price of one:m|Cost:m={Needed}*{Price of one}
^Whole dish=SUM([Cost])|For one of 10=SUM([Cost])/10
-Rice|1|kg|64
-Vegetables|1.5|kg|50
-Oil|0.2|L|150
*Returns and complaints~service warranty
Date:d|Customer|Item|Problem:w|Status:l=Open,In progress,Closed|Closed on:d
^Open=COUNTIFS([Status],"Open")|Closed=COUNTIFS([Status],"Closed")
-t-6|Kiran|Mixer|Makes a noise|In progress
-t-2|Farah|Kettle|Lid is broken|Open
>People and work
*Attendance for a month~staff school present absent register
Name|1:k=P,A,H,L|2:k=P,A,H,L|3:k=P,A,H,L|4:k=P,A,H,L|5:k=P,A,H,L|6:k=P,A,H,L|7:k=P,A,H,L|8:k=P,A,H,L|9:k=P,A,H,L|10:k=P,A,H,L|11:k=P,A,H,L|12:k=P,A,H,L|13:k=P,A,H,L|14:k=P,A,H,L|15:k=P,A,H,L|16:k=P,A,H,L|17:k=P,A,H,L|18:k=P,A,H,L|19:k=P,A,H,L|20:k=P,A,H,L|21:k=P,A,H,L|22:k=P,A,H,L|23:k=P,A,H,L|24:k=P,A,H,L|25:k=P,A,H,L|26:k=P,A,H,L|27:k=P,A,H,L|28:k=P,A,H,L|29:k=P,A,H,L|30:k=P,A,H,L|31:k=P,A,H,L|Present:n=COUNTIF({1}:{31},"P")+COUNTIF({1}:{31},"H")/2|Absent:n=COUNTIF({1}:{31},"A")
-Asha|P|P|P|A|P|H
-Ravi|P|P|L|P|P|P
-Meena|P|A|P|P|P|P
*Timesheet~hours work in out overtime
Date:d|Start:h|End:h|Break:h|Hours:o=MOD({End}-{Start},1)-{Break}|Job
^Hours in all:o=SUM([Hours])|Days=COUNTA([Date])
-t-3|9:00|17:30|0:30|Site visit
-t-2|9:15|18:00|0:45|Office
-t-1|10:00|16:30|0:30|Office
*Salary register~payroll pf esi wages net pay
Name|Basic:m|Allowance:m|Days worked:n|Earned:m=({Basic}+{Allowance})*{Days worked}/30|PF:m=ROUND({Basic}*{Days worked}/30*12%,0)|Advance:m|To pay:m={Earned}-{PF}-{Advance}
^To pay=SUM([To pay])|PF=SUM([PF])
-Asha|18000|4000|30|0
-Ravi|15000|3000|28|1000
*Daily wages~labour workers site
Date:d|Worker|Work|Days:n|Rate:m|Amount:m={Days}*{Rate}|Paid:c
^Wages=SUM([Amount])|Not paid=SUMIFS([Amount],[Paid],FALSE)
-t-3|Raju|Mason|1|900|TRUE
-t-2|Salim|Helper|0.5|600|FALSE
+Worker|Amount|sum
*Leave register~staff holidays casual sick
Name|Kind:l=Casual,Sick,Earned,Without pay|From:d|To:d|Days:n=NETWORKDAYS.INTL({From},{To},11)|Status:l=Asked,Approved,Refused
^Days off=SUMIFS([Days],[Status],"Approved")
-Asha|Casual|t+4|t+5|Approved
-Ravi|Sick|t-2|t-1|Asked
+Name|Days|sum
*Staff list~employees contacts joining
Name|Role|Phone|Joined:d|Years:n=DATEDIF({Joined},TODAY(),"Y")|Salary:m|Emergency phone
^People=COUNTA([Name])|Salaries=SUM([Salary])
-Asha|Accounts|98480 00000|t-900|24000|
-Ravi|Sales|99890 00000|t-420|21000|
*Shift plan~roster duty week rota
Name|Mon:l=Morning,Evening,Night,Off|Tue:l=Morning,Evening,Night,Off|Wed:l=Morning,Evening,Night,Off|Thu:l=Morning,Evening,Night,Off|Fri:l=Morning,Evening,Night,Off|Sat:l=Morning,Evening,Night,Off|Sun:l=Morning,Evening,Night,Off|Shifts:n=COUNTA({Mon}:{Sun})-COUNTIF({Mon}:{Sun},"Off")
-Asha|Morning|Morning|Morning|Evening|Evening|Off|Off
-Ravi|Evening|Evening|Off|Off|Morning|Morning|Morning
*To do list~tasks checklist work
Done:c|Task:w|Who|How soon:l=High,Medium,Low|By:x
^Left=COUNTA([Task])-COUNTIFS([Done],TRUE)|Done=COUNTIFS([Done],TRUE)
-FALSE|Call the electrician|Asha|High|t+1
-TRUE|Pay the school fee|Ravi|High|t-1
-FALSE|Buy printer paper||Low|t+9
*Project plan~gantt schedule milestones
Task|Who|Start:d|Days:n|End:d={Start}+{Days}-1|Done:p|Status:t=IF({Done}>=1,"Done",IF({End}<TODAY(),"Late",IF({Start}<=TODAY(),"In progress","Not started")))
^Tasks=COUNTA([Task])|Late=COUNTIFS([Status],"Late")|Done:p=AVERAGE([Done])
-Measure the site|Ravi|t-8|3|100%
-Draw the plan|Asha|t-4|7|60%
-Order material|Ravi|t+4|2|0%
*Meeting notes~action points minutes
Point:w|Decided:w|Who does it|By:x|Done:c
-New shop sign|Get three quotes|Ravi|t+7|FALSE
-Festival offer|10% for a week|Asha|t+3|FALSE
*Interview marks~candidates hiring score
Name|Role|Knowledge:n|Speaking:n|Experience:n|Total:n=SUM({Knowledge}:{Experience})|Place:n=RANK({Total},[Total])
-Kiran|Sales|7|8|6
-Farah|Sales|8|7|8
-John|Sales|6|6|9
*Job applications~job search tracker
Company|Role|Sent on:d|From|Stage:l=Sent,Test,Interview,Offer,No|Next step:x|Note
^Sent=COUNTA([Company])|Interviews=COUNTIFS([Stage],"Interview")|Offers=COUNTIFS([Stage],"Offer")
-Blue Star Ltd|Accountant|t-12|Website|Interview|t+3|
-City Bank|Clerk|t-6|Newspaper|Sent|t+10|
+Stage|Company|count
*Client hours~freelance billing time
Date:d|Client|Work|Hours:n|Rate:m|Amount:m={Hours}*{Rate}|Billed:c
^Earned=SUM([Amount])|Not billed=SUMIFS([Amount],[Billed],FALSE)|Hours=SUM([Hours])
-t-6|Green Mart|Logo|4|800|TRUE
-t-2|Asha Traders|Brochure|6.5|800|FALSE
+Client|Amount|sum
*Visitors~gate register reception
Date:d|Name|Phone|To meet|In:h|Out:h
^Visitors=COUNTA([Name])|Today=COUNTIFS([Date],TODAY())
-t|Suresh|98480 00000|Asha|10:15|10:50
-t|Farah|99890 00000|Ravi|11:30|
>School and study
*Marks and grades~class result report teacher
Name|Telugu:n|Hindi:n|English:n|Maths:n|Science:n|Social:n|Total:n=SUM({Telugu}:{Social})|Per cent:p={Total}/600|Grade:t=IFS({Per cent}>=0.9,"A+",{Per cent}>=0.75,"A",{Per cent}>=0.6,"B",{Per cent}>=0.45,"C",{Per cent}>=0.35,"D",TRUE,"Needs help")|Place:n=RANK({Total},[Total])
^Best=MAX([Total])|Average=ROUND(AVERAGE([Total]),1)
-Asha|88|79|91|95|87|82
-Ravi|72|65|70|58|63|69
-Meena|94|90|88|97|92|95
*Test scores~unit tests one subject
Name|Test 1:n|Test 2:n|Test 3:n|Test 4:n|Average:n=ROUND(AVERAGE({Test 1}:{Test 4}),1)|Best:n=MAX({Test 1}:{Test 4})|Better by:n=IF(COUNT({Test 1}:{Test 4})<2,0,INDEX({Test 1}:{Test 4},COUNT({Test 1}:{Test 4}))-{Test 1})
-Asha|18|21|20|23
-Ravi|12|14|17|16
*School fees~fee register students dues
Name|Class|Fee:m|Paid:m|Left:m={Fee}-{Paid}|Due:x|Receipt
^Fees=SUM([Fee])|Got=SUM([Paid])|Left=SUM([Left])
-Asha|5 A|18000|18000|t-10|221
-Ravi|5 A|18000|9000|t+20|224
+Class|Left|sum
*Timetable~class periods week
Time|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday
-9:00 to 9:45|Maths|English|Maths|Science|Telugu|Maths
-9:45 to 10:30|Science|Maths|Hindi|English|Maths|Social
-10:45 to 11:30|English|Social|Science|Maths|Hindi|Sports
*Study plan~exam syllabus revision
Subject|Chapter|Pages:n|Read:c|Revised:c|Exam on:x
^Chapters=COUNTA([Chapter])|Read=COUNTIFS([Read],TRUE)|Revised=COUNTIFS([Revised],TRUE)
-Maths|Fractions|24|TRUE|FALSE|t+25
-Science|Light|18|FALSE|FALSE|t+27
+Subject|Pages|sum
*Homework~assignments due
Subject|Work:w|Given:d|Due:x|Done:c
^To do=COUNTA([Work])-COUNTIFS([Done],TRUE)
-English|Essay on rain|t-1|t+3|FALSE
-Maths|Exercise 4.2|t|t+1|FALSE
*Library register~books issued return
Book|Taken by|Class|Taken on:d|Return by:d|Returned:c|Days late:n=IF({Returned},0,MAX(0,TODAY()-{Return by}))
^Out now=COUNTA([Book])-COUNTIFS([Returned],TRUE)|Late=COUNTIFS([Days late],">0")
-Panchatantra|Asha|5 A|t-20|t-6|FALSE
-World Atlas|Ravi|6 B|t-5|t+9|FALSE
*Reading list~books read
Book|Writer|Pages:n|Read so far:n|Done:p={Read so far}/{Pages}|Stars:l=1,2,3,4,5
^Books=COUNTA([Book])|Pages read=SUM([Read so far])
-The Blue Umbrella|Ruskin Bond|96|96|5
-Wings of Fire|A P J Abdul Kalam|180|60|
*Student list~roll admission contacts class
Roll no.:#|Name|Class|Born on:d|Age:n=DATEDIF({Born on},TODAY(),"Y")|Parent|Phone
^Students=COUNTA([Name])
-Asha|5 A|t-3900|Lakshmi|98480 00000
-Ravi|5 A|t-3780|Suresh|99890 00000
*Science readings~lab experiment observation
Reading:#|Distance:n|Time:n|Speed:n=ROUND({Distance}/{Time},2)
^Average=ROUND(AVERAGE([Speed]),2)|Highest=MAX([Speed])|Lowest=MIN([Speed])
-10|2.1
-20|4.0
-30|6.2
*College marks~sgpa cgpa credits semester
Subject|Credits:n|Grade:l=O,A+,A,B+,B,C,F|Points:n=SWITCH({Grade},"O",10,"A+",9,"A",8,"B+",7,"B",6,"C",5,0)|Score:n={Credits}*{Points}
^SGPA=ROUND(SUM([Score])/SUM([Credits]),2)|Credits=SUM([Credits])
-Physics|4|A+
-Mathematics|4|O
-Programming|3|A
>Home
*Grocery list~kirana monthly shopping
Got:c|Item|Qty:n|Unit:l=kg,g,L,packet,piece,dozen|Price:m|Cost:m={Qty}*{Price}
^Will cost=SUM([Cost])|In the bag=SUMIFS([Cost],[Got],TRUE)
-FALSE|Rice|5|kg|62
-TRUE|Milk|2|L|66
-FALSE|Eggs|1|dozen|84
*Milk and newspaper~daily delivery month
Date:d|Milk (L):n|Rate:m|Milk cost:m={Milk (L)}*{Rate}|Paper:m|Day total:m={Milk cost}+{Paper}
^This list=SUM([Day total])|Litres=SUM([Milk (L)])
-t-3|1|66|8
-t-2|1.5|66|8
-t-1|1|66|8
*Meal plan~menu week food
Day|Breakfast|Lunch|Snack|Dinner
-Monday|Idli|Rice and dal|Fruit|Roti and curry
-Tuesday|Upma|Curd rice|Tea and murukku|Vegetable pulao
-Wednesday|Dosa|Sambar rice|Sprouts|Chapati and paneer
-Thursday|Poha|Rice and rasam|Fruit|Roti and egg curry
-Friday|Pongal|Lemon rice|Corn|Khichdi
-Saturday|Puri|Biryani|Tea and samosa|Soup and toast
-Sunday|Pancakes|Special lunch|Juice|Light dinner
*Housework~chores family
Work|Who|Mon:c|Tue:c|Wed:c|Thu:c|Fri:c|Sat:c|Sun:c|Done:n=COUNTIF({Mon}:{Sun},TRUE)
-Wash dishes|Asha|TRUE|TRUE|FALSE
-Water the plants|Ravi|TRUE|FALSE|TRUE
*Things in the house~home contents insurance
Item|Room|Bought on:d|Price:m|Warranty until:x|Bill kept:c
^Worth=SUM([Price])
-Fridge|Kitchen|t-500|28000|t+230|TRUE
-Television|Hall|t-900|34000|t-170|TRUE
+Room|Price|sum
*Important papers~passport licence insurance renewal
Paper|Whose|Number ends in|Kept in|Runs out on:x
-Passport|Asha||Blue file|t+900
-Driving licence|Ravi||Wallet|t+60
-Bike insurance|Ravi||Blue file|t+15
*Electricity readings~meter units bill
Date:d|Reading:n|Units:n=IF(ISNUMBER(OFFSET({Reading},-1,0)),{Reading}-OFFSET({Reading},-1,0),0)|Rate:m|Cost:m={Units}*{Rate}
^Units=SUM([Units])|Cost=SUM([Cost])
-t-60|4120|6.5
-t-30|4265|6.5
-t|4398|6.5
*Gas cylinder~lpg refill booking
Booked on:d|Came on:d|Price:m|Days it lasted:n=IF(ISNUMBER(OFFSET({Came on},1,0)),OFFSET({Came on},1,0)-{Came on},TODAY()-{Came on})
^Spent=SUM([Price])|Lasts about=ROUND(AVERAGE([Days it lasted]),0)
-t-98|t-95|905
-t-52|t-50|905
*House repairs~renovation work cost
Work|Who|Quoted:m|Paid:m|Left:m={Quoted}-{Paid}|Status:l=Not started,In progress,Done
^Quoted=SUM([Quoted])|Paid=SUM([Paid])|Left=SUM([Left])
-Painting the hall|Salim|22000|10000|In progress
-New tap|Raju|1800|1800|Done
*Birthdays~anniversary dates family gifts
Name|Date:d|Turns:n=YEAR(TODAY())-YEAR({Date})|Next:d=IF(DATE(YEAR(TODAY()),MONTH({Date}),DAY({Date}))<TODAY(),DATE(YEAR(TODAY())+1,MONTH({Date}),DAY({Date})),DATE(YEAR(TODAY()),MONTH({Date}),DAY({Date})))|Days to go:n={Next}-TODAY()|Gift
-Asha|t-11200|Book
-Ravi|t-9800|Watch
*Phone book~contacts address
Name|Phone|Second phone|Email|Address:w
-Asha|98480 00000|||
-Ravi|99890 00000|||
>Events and travel
*Wedding budget~marriage shaadi function
What|Planned:m|Real:m|Advance:m|Left to pay:m=IF({Planned}>0,MAX(0,IF({Real}="",{Planned},{Real})-{Advance}),0)|Pay by:x
^Planned=SUM([Planned])|Advance=SUM([Advance])|Left to pay=SUM([Left to pay])
-Hall|150000|140000|50000|t+30
-Food|220000||40000|t+45
-Clothes|90000|86000|86000|
-Photos|45000||10000|t+40
*Guest list~invitation rsvp party
Name|Side:l=Family,Friends,Work|People:n|Card sent:c|Coming:l=Yes,No,Not yet|Gift
^Invited=SUM([People])|Coming=SUMIFS([People],[Coming],"Yes")|Not yet=SUMIFS([People],[Coming],"Not yet")
-Lakshmi and family|Family|4|TRUE|Yes
-Suresh|Work|2|TRUE|Not yet
+Side|People|sum
*Gifts received~function register money
Name|Place|Gift|Money:m|Thanked:c
^Money=SUM([Money])
-Lakshmi|Guntur|Silver bowl||FALSE
-Suresh|Hyderabad||1116|TRUE
*Trip budget~travel holiday cost
What|Kind:l=Travel,Stay,Food,Tickets,Shopping,Other|Planned:m|Spent:m|Left:m={Planned}-{Spent}
^Planned=SUM([Planned])|Spent=SUM([Spent])|Left=SUM([Left])
-Train tickets|Travel|3200|3200
-Hotel, 2 nights|Stay|5600|0
-Food|Food|3000|0
+Kind|Planned|sum
*Trip plan~itinerary day by day
Day:d|Time:h|Place|What to do:w|Booked:c|Cost:m
^Cost=SUM([Cost])
-t+20|6:30|Railway station|Train to Vizag|TRUE|1600
-t+20|14:00|Hotel|Check in|TRUE|2800
-t+21|9:00|Araku|Day trip|FALSE|2200
*Packing list~luggage bag
Packed:c|Thing|How many:n|Bag:l=Big bag,Small bag,Hand bag
^Left to pack=COUNTA([Thing])-COUNTIFS([Packed],TRUE)
-FALSE|Shirts|4|Big bag
-TRUE|Tickets and identity card|1|Hand bag
-FALSE|Charger|1|Small bag
*Event plan~function programme work list
Work|Who|By:x|Cost:m|Status:l=Not started,In progress,Done
^Cost=SUM([Cost])|Done=COUNTIFS([Status],"Done")
-Book the hall|Asha|t+5|12000|Done
-Sound and lights|Ravi|t+9|6000|In progress
*Chit and collection~donation fund temple society
Name|Date:d|Amount:m|Way:l=Cash,UPI,Bank|Receipt no.
^Collected=SUM([Amount])|People=COUNTA([Name])
-Lakshmi|t-3|1116|Cash|1
-Suresh|t-2|501|UPI|2
*Tournament~points table cricket league
Team|Played:n={Won}+{Lost}+{Drawn}|Won:n|Lost:n|Drawn:n|Points:n={Won}*2+{Drawn}|Place:n=RANK({Points},[Points])
-Tigers|3|1|0
-Eagles|2|1|1
-Lions|1|3|0
>Health
*Medicines~tablets time dose stock
Medicine|For|Morning:c|Noon:c|Night:c|Left:n|Days left:n=IF(COUNTIF({Morning}:{Night},TRUE)=0,0,INT({Left}/COUNTIF({Morning}:{Night},TRUE)))
-Vitamin D|Asha|TRUE|FALSE|FALSE|20
-Calcium|Asha|TRUE|FALSE|TRUE|14
*Blood pressure and sugar~bp diabetes readings
Date:d|Time:h|Upper:n|Lower:n|Pulse:n|Sugar:n|Note
^Upper, average=ROUND(AVERAGE([Upper]),0)|Lower, average=ROUND(AVERAGE([Lower]),0)|Sugar, average=ROUND(AVERAGE([Sugar]),0)
-t-3|7:30|128|82|74|104|Before food
-t-2|7:30|124|80|72|98|Before food
-t-1|7:40|131|84|76|110|Before food
*Weight~bmi diet
Date:d|Weight (kg):n|Height (cm):n|BMI:n=ROUND({Weight (kg)}/({Height (cm)}/100)^2,1)|Note
^Lowest=MIN([Weight (kg)])|Highest=MAX([Weight (kg)])
-t-28|72.4|168
-t-14|71.6|168
-t|70.9|168
*Exercise~gym workout walk steps
Date:d|What:l=Walk,Run,Yoga,Gym,Cycle,Swim|Minutes:n|Distance (km):n|Steps:n
^Minutes=SUM([Minutes])|Distance=SUM([Distance (km)])|Days=COUNTA([Date])
-t-3|Walk|40|3.2|4300
-t-1|Yoga|30||
-t|Run|25|3.8|4900
+What|Minutes|sum
*Doctor visits~hospital appointments bills
Date:d|Who|Doctor|For|Fee:m|Medicines:m|Next visit:x
^Spent=SUM([Fee])+SUM([Medicines])
-t-20|Asha|Dr Rao|Fever|500|640|t+10
*Baby care~feeding sleep vaccine
Date:d|Time:h|What:l=Milk,Food,Sleep,Nappy,Medicine|How much|Note
-t|6:30|Milk|120 ml|
-t|9:00|Sleep|1 hour 20|
*Vaccination~child immunisation schedule
Vaccine|Age|Due:x|Given on:d|Where
-BCG|At birth|t-200|t-200|City Hospital
-Measles|9 months|t+60||
>Vehicle, land and property
*Fuel log~petrol mileage car bike
Date:d|Reading (km):n|Litres:n|Price of 1 L:m|Cost:m={Litres}*{Price of 1 L}|km for 1 L:n=IF(ISNUMBER(OFFSET({Reading (km)},-1,0)),ROUND(({Reading (km)}-OFFSET({Reading (km)},-1,0))/{Litres},1),"")
^Spent=SUM([Cost])|Litres=SUM([Litres])|km for 1 L=ROUND(AVERAGE([km for 1 L]),1)
-t-24|18240|9.5|107.4
-t-12|18655|9.1|107.4
-t-2|19070|9.3|108.1
*Vehicle service~repair maintenance
Date:d|Vehicle|Reading (km):n|Work:w|Cost:m|Next service:x
^Spent=SUM([Cost])
-t-90|Bike|15200|Oil and brake pads|1450|t+30
*Taxi and auto trips~driver earnings
Date:d|From|To|km:n|Fare:m|Fuel:m|Left:m={Fare}-{Fuel}
^Fares=SUM([Fare])|Left=SUM([Left])|km=SUM([km])
-t-1|Station|Market|8|180|40
-t|Market|Airport|32|950|210
*Farm accounts~crop agriculture field
Date:d|Field|Crop|What:l=Seed,Fertiliser,Labour,Water,Machine,Sale|Spent:m|Earned:m
^Spent=SUM([Spent])|Earned=SUM([Earned])|Left=SUM([Earned])-SUM([Spent])
-t-80|North field|Cotton|Seed|6400|
-t-60|North field|Cotton|Labour|4500|
-t-5|East field|Vegetables|Sale||12800
+What|Spent|sum
*Dairy record~cow buffalo milk yield
Date:d|Animal|Morning (L):n|Evening (L):n|Total (L):n={Morning (L)}+{Evening (L)}|Rate:m|Worth:m={Total (L)}*{Rate}
^Litres=SUM([Total (L)])|Worth=SUM([Worth])
-t-1|Gauri|6.5|5.2|48
-t|Gauri|6.8|5.0|48
+Animal|Total (L)|sum
*Apartment maintenance~society flat dues
Flat|Owner|Maintenance:m|Water:m|Old dues:m|To pay:m={Maintenance}+{Water}+{Old dues}|Paid:m|Left:m={To pay}-{Paid}
^To collect=SUM([To pay])|Collected=SUM([Paid])|Left=SUM([Left])
-101|Lakshmi|2000|350|0|2350
-102|Suresh|2000|410|2400|0
*Building material~construction house cost
Date:d|Material|Qty:n|Unit|Rate:m|Amount:m={Qty}*{Rate}|Supplier|Paid:m
^Cost=SUM([Amount])|Paid=SUM([Paid])|Left=SUM([Amount])-SUM([Paid])
-t-9|Cement|50|bag|395|City Cements|10000
-t-7|Sand|2|load|7500|Raju|15000
+Material|Amount|sum
>Calculators
*Loan instalment (EMI)~home car personal interest
?Loan:m=500000|How much you borrow
?Interest in a year:p=9%|As the bank says it
?Years:n=5
?Instalment each month:m==PMT([Interest in a year]/12,[Years]*12,-[Loan])
?You pay in all:m==[Instalment each month]*[Years]*12
?Interest in all:m==[You pay in all]-[Loan]
*Monthly saving (SIP)~mutual fund grow future value
?Saved each month:m=5000
?Growth in a year:p=11%|Nobody can promise this
?Years:n=10
?You put in:m==[Saved each month]*12*[Years]
?It may become:m==FV([Growth in a year]/12,[Years]*12,-[Saved each month],0,1)
?Growth:m==[It may become]-[You put in]
*Fixed deposit~fd interest bank maturity
?Deposit:m=100000
?Interest in a year:p=7%
?Years:n=3
?Added how many times a year:n=4
?You get:m==[Deposit]*(1+[Interest in a year]/[Added how many times a year])^([Added how many times a year]*[Years])
?Interest:m==[You get]-[Deposit]
*Add or take out GST~tax inclusive exclusive
?Price:m=1000
?GST:p=18%
?GST to add:m==[Price]*[GST]|When the price is without GST
?Price with GST:m==[Price]+[GST to add]
?GST already in it:m==[Price]-[Price]/(1+[GST])|When the price is with GST
?Price before GST:m==[Price]-[GST already in it]
*Discount~offer sale price
?Price:m=2499
?Discount:p=30%
?One more discount:p=10%
?You pay:m==[Price]*(1-[Discount])*(1-[One more discount])
?You save:m==[Price]-[You pay]
?Real discount:p==[You save]/[Price]
*Profit on a price~margin markup selling
?It costs you:m=400
?You sell it for:m=550
?Profit:m==[You sell it for]-[It costs you]
?Profit on the cost:p==[Profit]/[It costs you]
?Profit on the price:p==[Profit]/[You sell it for]
*How many must be sold~break even fixed cost
?Costs that never change:m=60000|Rent and salaries each month
?One costs you:m=120
?You sell one for:m=200
?Must sell:n==ROUNDUP([Costs that never change]/([You sell one for]-[One costs you]),0)
?Money from that:m==[Must sell]*[You sell one for]
*Age and days~birthday date difference
?From:d=t-9000
?To:d=t
?Years:n==DATEDIF([From],[To],"Y")
?Months over:n==DATEDIF([From],[To],"YM")
?Days over:n==DATEDIF([From],[To],"MD")
?Days in all:n==[To]-[From]
?Working days:n==NETWORKDAYS([From],[To])|Monday to Friday
*Salary from the yearly figure~ctc in hand take home
?Yearly pay:m=600000
?Basic part:p=50%
?PF from basic:p=12%
?Other cuts each month:m=200|Professional tax and such
?Each month:m==[Yearly pay]/12
?PF each month:m==[Each month]*[Basic part]*[PF from basic]
?In hand, before income tax:m==[Each month]-[PF each month]-[Other cuts each month]
*Gratuity~service years last pay
?Last basic pay with DA:m=30000
?Full years worked:n=8
?Gratuity:m==ROUND([Last basic pay with DA]*15/26*[Full years worked],0)|15 days of pay for each year, 26 days to a month
*Land area~acre gunta cent square yards feet
?Length in feet:n=120
?Width in feet:n=60
?Square feet:n==[Length in feet]*[Width in feet]
?Square yards:n==[Square feet]/9
?Cents:n==ROUND([Square feet]/435.6,2)
?Guntas:n==ROUND([Square feet]/1089,2)
?Acres:n==ROUND([Square feet]/43560,4)
*Paint for a room~wall area litres
?Length in feet:n=12
?Width in feet:n=10
?Height in feet:n=10
?Doors and windows, square feet:n=45
?1 litre covers, square feet:n=110|One coat; see the tin
?Coats:n=2
?Walls, square feet:n==2*([Length in feet]+[Width in feet])*[Height in feet]-[Doors and windows, square feet]
?Litres needed:n==ROUNDUP([Walls, square feet]*[Coats]/[1 litre covers, square feet],1)
*Trip cost by car~petrol mileage share
?Distance in km:n=320
?km for 1 L:n=18
?Price of 1 L:m=107.5
?Tolls and parking:m=420
?People:n=4
?Fuel:m==[Distance in km]/[km for 1 L]*[Price of 1 L]
?In all:m==[Fuel]+[Tolls and parking]
?Each pays:m==[In all]/[People]
*Prepay a loan~part payment save interest
?Loan left:m=1200000
?Interest in a year:p=8.5%
?Instalment:m=15000
?Extra you pay now:m=200000
?Months left:n==ROUNDUP(NPER([Interest in a year]/12,-[Instalment],[Loan left]),0)
?Months after paying extra:n==ROUNDUP(NPER([Interest in a year]/12,-[Instalment],[Loan left]-[Extra you pay now]),0)
?Months saved:n==[Months left]-[Months after paying extra]
?Money saved, about:m==[Months saved]*[Instalment]-[Extra you pay now]
`;
