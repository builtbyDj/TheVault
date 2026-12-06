# Claude in Chrome: watch for breakage while the owner tests The Vault (live build e3757f0)

Paste everything between the two lines into Claude in Chrome, with The Vault open in a tab.

---

You are my second pair of eyes while I test a personal-finance web app called The Vault at https://builtbydj.github.io/TheVault/. I am about to upload **15 screenshots of my own real finances**. Your job is to find anything that breaks, is wrong, or could mislead me.

Be a strict, skeptical tester:
- A screen loading is not proof it works. Check every number against what the screenshots show.
- Do not assume, soften or excuse anything.
- Do not fix anything, suggest new features or redesign anything. Find and report only.

## Rules (follow these exactly)

1. **Privacy.** This is my real financial data.
   - Never type, paste or send any of it into another website, tab, search or form.
   - Do not download, export or share anything.
   - In everything you write, refer to accounts by type and last four digits only (for example "checking ending 4821"). Never write a full account number, card number, address or routing number.
   - Amounts and dates are fine, because they stay in this chat.
2. **Never click these unless I tell you to:**
   - "Delete everything"
   - "Restore from backup"
   - "Check and repair my records"
   - "Switch person"
   - "Sign out"
   - anything that deletes or merges
3. **File dialogs.** When a file picker opens, stop and tell me. You cannot choose files. I will select the 15 screenshots myself.
4. **Answering the app's questions.** Do not answer them for me (for example "Is it that bill?" or "This is mine - add it"). Tell me what each question says, and I will answer.
5. **Keep going after a failure.** If something fails, log it and continue.
6. **Report problems as they happen.** Each time something breaks, post it straight away in this format:

   `[S1/S2/S3] [FI or DNA] Screen - what I did - what happened - what should have happened`

   Severity:
   - **S1:** a wrong or misleading money figure; data lost, duplicated or attached to the wrong account; a privacy leak (any request to a site other than builtbydj.github.io, or data shown where it should not be); the app crashes or locks me out.
   - **S2:** a feature or button does not work; a screen is blank or stuck; a step cannot be finished.
   - **S3:** confusing or contradictory wording, broken layout, overlapping text, unreadable contrast.

   Workstream:
   - **FI (Financial Intelligence):** reading documents, accounts, figures, bills, debts, plans, the Coach.
   - **DNA (Product DNA):** security, dialogs, accessibility, layout, celebrations, offline use, the design.

## What The Vault is supposed to do

**The goal.** The Vault reads a person's own financial documents and builds an accurate, personal picture of their whole financial life:
- accounts and balances
- income and paydays
- bills
- debts
- spending
- what is left each month

It then plans from that picture: payday plans, debt payoff, goals, and decisions before buying.

**Its core promises:**
- Every figure can be traced back to the document line it came from.
- Nothing unknown is guessed. An unknown balance, interest rate, minimum payment or income shows as **unknown**, never as $0 and never as an estimate presented as fact.
- When information is ambiguous, the app **asks** under "Still to answer". Figures that depend on the answer show **held**, with a reason, instead of a number that might be wrong.
- **Privacy:**
  - Everything is read and stored on this device.
  - There is no bank connection.
  - External AI is off (the Coach answers only from my own figures).
  - Reminders are in-app only.
  - Screenshot reading happens in the browser, with no outside service.
- **The design:** black and white throughout (near-black background, off-white text, grey secondary text). Look only for things that are broken. Do not report matters of taste.

## Step 0. Before uploading

1. Reload the page once.
2. Go to Me > Privacy, backup & account and find "Version". It must say **e3757f0**.
   - If it shows 1743ce6 or older, tell me and stop.
3. Ask me whether I am using a new test Vault or my existing one. If my existing one, remind me to download a backup first (same screen).
4. Open Chrome's developer tools: the Console and Network tabs, if you can read them.
   - Throughout the test, report any red console error (S2).
   - Report any network request to a host other than builtbydj.github.io (S1, privacy).

## Step 1. Uploading the 15 screenshots

**How to start:** go to Home > "Your first look" > "Add your documents", or open the documents screen ("Upload a screenshot, PDF or text file"). When the file picker opens, tell me, and I will select all 15.

**While they are read:**
- Watch for "Reading the screenshot…".
- The first one can take about 15 seconds.
- Report anything stuck for more than 60 seconds on one screenshot, an error, or a blank screen.

**Then read the "Upload report" before touching anything else.**

The report must list **15 files**, each with:
- what it was identified as (bank statement, card, wallet, paystub, bill, and so on)
- the issuer, and the last four digits if visible
- how many rows were new out of how many were read
- a status: filed, waiting for your confirmation, values to review, or not read, with a reason

**Fail if:**
- any file is missing
- a file is "not read" with no clear reason
- a screenshot is identified as the wrong kind of document
- a card or loan is filed as a bank account, or the reverse

**For each screenshot I upload, compare the rows read with what the screenshot shows.** Ask me to describe a screenshot if you cannot see it.
- **Dates:** right day, month and year. The year must not be guessed wrongly, for example December rows dated in the wrong year.
- **Amounts:** every digit, including cents.
- **Money in or out:** the direction must be right. A purchase must never become a deposit.
- **Descriptions:** not cut into nonsense.
- **Fail (S1):** missing rows, invented rows, or a balance line read as a transaction.

**Overlapping screenshots.** If two screenshots show some of the same transactions, those transactions must be counted **once**. The upload report should show fewer "new" rows than rows read. Duplicates counted twice are S1.

**Balances and account numbers.**
- A screenshot with no balance must not create a balance from nothing.
- A screenshot with no visible account number must not be guessed onto an account. The app should ask me or show it as waiting for confirmation.

**Then I tap "File these".** Tell me what each waiting group proposes before I do.

## Step 2. Accounts

**Open Accounts.** Pass if:
- each checking, savings, wallet and credit card account is separate and of the right type
- no two accounts are merged into one
- no card is inside a bank account
- each balance shows an "as of" date that matches the newest screenshot for that account
- no bank name is invented (an unnamed account may say "Main account", which is correct)

## Step 3. Your money picture

**Open "Your money picture".** Record and check:

**Each balance and its "as of" date.**

**"Take-home a month"** and the explanation under it.
- It must come from actual paychecks.
- If there are fewer than 3 paychecks from the same payer, it must say so, not invent a schedule.

**"Bills and minimums a month".**

**"Day-to-day spending a month".** It must not include:
- transfers between my own accounts
- debt payments
- confirmed bills

**"Left each month".** It must be either:
- a number with a range and a sensible explanation, or
- **held**, with a reason

Fail (S1) if it is close to total income while bills exist.

**The bill rule (newest change, check carefully).**

When a payment costs about the same as one of my bills and was paid near its due day, but its name does not show it is that bill:
- it must appear under **"Still to answer"** as "… costs about your "…" bill and was paid near its due day, but its name does not show it is that bill. It is counted as spending until you say. Is it that bill?", with "Yes, it is that bill" and "No, it is not"
- the spending line must say "Includes about $X a month that may be your bills' payments …"
- **"Left each month" must show held** until I answer

After I answer **"Yes"**:
- spending must fall by that amount
- the hold for that reason must end
- the question must disappear

After I answer **"No"**:
- it stays in spending
- the hold for that reason ends
- it is never asked again

**Fail (S1):**
- a payment silently treated as my bill without being asked
- a shop purchase taken out of spending because it shares one word with a bill name (for example a grocery store and a parking bill both containing "Market")

**"Regular payments".** Rent, car, insurance, phone, internet and utilities should be proposed if the screenshots show them. Groceries, dining and fuel must not be. Transfers to my own accounts must never be proposed as rent or bills.

**"Accounts that appear only in your transfers".** List them for me. Do not add them yourself.

**Stale data.** If my newest screenshot is more than a few days old, "safe to spend now" must be hidden, with an explanation that the data is old. That is correct, not a defect.

## Step 4. Every other screen: same numbers everywhere

**Visit each of these:**
- Home
- Payday
- Debt
- Future, including the roadmap and goals
- Coach
- Me > Your Financial DNA
- Before I Buy
- The Vault Challenges
- the Financial Evidence Center

**On each, record take-home pay, monthly bills and "left each month".**
- **They must be identical everywhere** (S1 if not).
- A figure that is held on the money picture must not appear as a number anywhere else (S1).

**Payday.** The order must be:
1. bills, minimums and anything past due
2. essentials
3. a cushion
4. goals

Nothing should be offered as free to spend while a bill question is unanswered or a minimum is unknown.

**Debt.** For each card or loan, check against its screenshot:
- the balance
- the interest rate (APR)
- the minimum payment
- the due date

Also check:
- an unknown APR or balance must say unknown
- no payoff date may be shown for a debt with an unknown balance
- each debt must be named after the right lender, not after my checking account

**Future, roadmap and goals.**
- No big savings projection may be built on a figure that is held or unknown.
- While held, the roadmap should say what it needs ("Answer the bill questions" or similar).

**Financial DNA and MRI.**
- The months covered must equal the real number of months in my screenshots.
- Every profile must show its evidence.
- MRI scores must be identical wherever they appear.
- A profile based on a single transaction is a fail.

**Coach.** Ask it these questions:
- "How much do I take home each month?"
- "How much is left each month after my bills?"
- "What is my checking balance?"
- "What's due this week?" (this week ends Sunday)
- "Can I afford $150 this week?"

Every figure must match the money picture, for the right account and period. It must not state a figure the app holds back elsewhere, and it must not invent anything.

**Before I Buy.** Enter $150. The answer must say whether bills stay covered. While margins are held, it must mark its answer "limited", not give a confident yes.

**Financial Evidence Center.**
- Pick three figures from other screens and trace each one back to its document lines here.
- Unanswered bill questions should be listed here too.
- A figure that cannot be traced is S2.

## Step 5. Product DNA checks (as we go)

**Dialogs.** Every confirmation and question must open inside the app, in the black-and-white style. A grey browser pop-up ("This page says…") is S3.

**Celebrations and achievement toasts.**
- A celebration window should open once.
- After "Keep going" it must stay closed. Reopening is S2.
- Toasts must not cover a button I need. Note it if one does.

**Keyboard.**
- Tab should move through the buttons with a visible focus outline.
- Enter or Space should work on the answer chips ("Yes, it is that bill", "No, it is not").

**Layout.** Report:
- text cut off or overlapping
- buttons off screen
- horizontal scrolling on a phone-width window
- any colour that is not black, white or grey

**Lock and password.**
- If I lock the app, my data must be hidden until I enter the password.
- A wrong password must give a clear message and no data.

**Known wording issue, already recorded; do not report it as new:** the "whole app in one file" card says screenshot reading needs internet the first time. Since this build, the single file reads screenshots with no internet.

## Your final report

1. **Verdict.** One paragraph: does The Vault understand my finances correctly and consistently? Answer yes, partly or no, with the three most important reasons.
2. **The upload table.** One row per file (15 rows): what it was identified as, rows read, rows new, status, and whether the rows were correct.
3. **Every defect, ranked S1 to S3**, in the format above, split into two lists: **FI** and **DNA**.
4. **What worked.** Every check above that passed, with what you saw.
5. **What you could not check**, and why (for example a screenshot you could not see, or developer tools not readable).

Be specific: name the screen, the button, the number shown and the number expected. Do not call anything working unless you saw it working.

---

## Notes for you (not part of the prompt)

- **Before you start:** have the 15 screenshots in one folder so you can select them all at once.
- **If you use your existing Vault:** download a backup first, from Me > Privacy, backup & account.
- **After the session:** send me the final report. Leave the screenshots out; the descriptions are enough. I will map each defect to the findings register and check it against the code before changing anything.
