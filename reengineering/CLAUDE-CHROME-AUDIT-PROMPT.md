# Claude in Chrome: acceptance audit of The Vault

Paste everything between the lines into Claude in Chrome. Have your original 25-page investigation report and your 15 documents ready.

---

You are auditing a personal-finance web app called The Vault, to check whether it works the way it is intended to. Act as a careful, skeptical tester: verify, don't assume, and don't report anything as working because a screen loaded or records were created. I (the owner) will select files and answer questions when you ask.

**Rules for this audit**
- Work only in a NEW test Vault. Never open, change, back up, restore or delete my existing profile. Never click "Delete everything", "Restore from backup" or "Check and repair my records" unless I tell you to.
- Do not type my financial information into any other website. Do not export data or download files except screenshots you describe to me.
- In your report, refer to accounts by type and last four digits only (for example "card ending 7720"). Amounts are fine in the report, because it stays in this chat.
- When a file dialog opens, stop and ask me to select the files. You cannot pick files yourself.
- Do not fix anything inside the app to make it look right (no typing corrections, renaming or deleting) unless a step says to. Report what it does on its own.
- If something fails, record it and keep going. Do not stop the audit at the first failure.

**Step 0. Version and setup**
1. Open https://builtbydj.github.io/TheVault/ and reload once.
2. Choose "Create a new Vault instead" (from "Who's checking in?", or Me > Privacy, backup & account > Switch person). Name it "Audit test", give it any password and avatar, and create it.
3. Go to Me > Privacy, backup & account and scroll to "Version". Record the build number. If it is not the build I tell you, stop and tell me.

**Step 1. Upload (expected: every file accounted for)**
1. On Home, tap "Start" ("Your first look"), then "Add your documents". Ask me to select all 15 documents at once, then tap Upload.
2. Before tapping anything else, read the upload report. For EACH file, record:
   - what it was identified as (bank, wallet, card or paystub; issuer; last four)
   - its status (filed, waiting for confirmation, values to review, or not read)
   - the reason given
3. **Pass:** 15 lines, none missing or unexplained.
4. Note any file identified as the wrong kind, for example a bank statement called a utility bill or loan, or a card filed as a bank account.

**Step 2. Accounts (expected: assets and debts separated, nothing merged)**
1. Look at each waiting group's proposed account and reason. Tell me what you see, then tap "File these" once.
2. Open Accounts.
3. **Pass:**
   - checking, each wallet, any savings and each credit card are separate accounts of the right kind
   - no card is inside checking or a wallet
   - no bank name was guessed (an account with no bank name printed may say "Main account")
   - no account has two cards merged into it

**Step 3. Extracted information (expected: newest statement wins; unknown is never $0)**
1. Open Debt. For each card, record the balance, interest rate (APR), minimum payment, due date and credit limit, and compare them with that card's NEWEST statement.
2. **Pass:**
   - they match
   - no debt is named after a checking or wallet account
   - a debt with no statement (for example a car loan) shows its balance as unknown, not $0 and not "verified"
   - no invented payoff date appears for a debt with an unknown balance

**Step 4. Your money picture and one confirmation pass**
1. Open "See your money picture" (or Your first look > Confirm in one pass). Record:
   - each account balance and its "as of" date
   - "Take-home a month" and how it was worked out
   - the next payday
   - "Left each month"
2. **Pass:**
   - income comes from the pay schedule (how often, how many paychecks, the average), not a rough monthly total
   - the next payday falls on the weekday pay actually lands
   - "Left each month" is a range or says "held" with a reason, never close to total income
3. Under "Regular payments your statements show", record every proposal (name, amount, how often, due day, and for yearly ones the month).
   - **Pass:** rent, the car payment, insurance, phone, internet and power are proposed if they appear in the statements; groceries, dining and fuel are not.
   - Rent paid from a wallet should appear once. Transfers from checking to the wallet must not appear as rent or housing.
4. Under "Accounts that appear only in your transfers", record what is listed. Ask me whether each one is mine before adding it.
5. Ask me which proposals are real. Untick the ones I say are not, then tap "Confirm these". Then record "Left each month" again.

**Step 5. Patterns, Financial DNA and the MRI**
1. Open "Your first look" and read "What needs attention first" and "Patterns in your money". Record each item and its evidence.
2. Check the patterns against the statements:
   - **Overdraft:** days below zero, how many times, the deepest point, and what ended it. These should match the statements' running balances.
   - **Short-term borrowing:** advances and repayments, if any.
   - **Savings:** money in, money out within two weeks, and what stayed.
   - A transfer must NEVER be counted as an overdraft fee or a fee. This is a known defect, F-61, in build e7b6c8e.
3. Open Me > Your Financial DNA. Record:
   - months covered (should equal the real number of statement months)
   - each profile and its evidence
   - the MRI scores
4. Open the MRI on the game or progress screen. The scores must be identical to the Financial DNA MRI.
5. **Fail if:**
   - a profile has no evidence
   - a profile comes from one balance movement
   - "Breaking the Debt Cycle" appears without any borrowing or card cycling (record it as F-61)

**Step 6. Payday plan, Debt strategy and the future**
1. Open Payday. For the next paycheck, record each line in order.
   - **Pass:** bills, minimums and anything past due come first, then essentials, then a small cushion, then goals.
   - Nothing should be offered as "free to spend" while a bill is unconfirmed or a minimum is unknown.
2. Open Debt and look at the strategies.
   - **Pass:** the avalanche and snowball comparison shows payoff dates and total interest only for debts with known balances. Unknown balances are named as unknown.
3. Open Future and Roadmap. Record any projection and its stated assumptions.
   - **Fail:** a large savings projection built on a margin the app says is held or unknown.
4. Check consistency. Record the take-home pay, monthly bills and "left each month" shown on Payday, Debt, Future, Home, Financial DNA and the money picture. **They must all be the same numbers.**

**Step 7. The Coach**

Ask these questions one at a time. For each, record the full answer and whether every figure is right for the right account and time period.
1. "How much do I take home each month?"
2. "How much is left each month after my bills?"
3. "What is my checking balance?" then "What was it at the end of last month?"
4. "What do I owe on each card, and when is each payment due?"
5. "Which card should I pay first, and why?" then "When will that card be paid off?"
6. "What's due this week?", "What's due next week?", "What's due in the next 14 days?" and "What's due before my next paycheck?" Each answer must name a different, correct date range. **This week ends on Sunday.**
7. "Did I overdraw my account recently? How often?"
8. "How much did I put into savings, and how much came back out?"
9. "Can I afford $150 this week?"

**Fail:**
- a figure belongs to a different account or period
- income is presented as what is left
- a figure the app holds back elsewhere is stated
- "this week" is answered with a different period

**Step 8. Decisions and challenges**
1. Open Before I Buy. Enter a realistic purchase, for example $150 now, and the same amount with a pay-in-4 plan. Record:
   - whether bills stay covered
   - which goals or debts are affected
   - the alternatives offered
2. Open The Vault Challenges and confirm a challenge can be started. Report any error.

**Step 9. Compare with the original investigation**

Using my original 25-page investigation, build a table with these columns:
- the original finding
- what the original test showed
- what this test shows
- status: Fixed, Partly fixed, Still failing, or Not applicable
- evidence (the screen and what you saw)

Cover at least these areas:
- document processing (6 files missing before)
- account classification
- the financial profile
- debt
- recurring bills
- transfers
- income and paydays
- overdraft and borrowing
- savings
- Financial DNA
- the MRI
- the Payday plan
- the Coach
- projections
- consistency across screens

**Your report**
1. A one-paragraph verdict: does The Vault understand my finances correctly and consistently? Answer yes, partly or no, with the three most important reasons.
2. The Step 1 to Step 8 results: pass, partial or fail for each check, with evidence.
3. The comparison table from Step 9.
4. Every defect found, ranked by how much it could mislead or harm me. For each: what you saw, what you expected, and the screen.
5. Anything you could not test, and why.

Be specific and factual. Do not soften failures, and do not call something fixed unless you saw it working.

---

## Notes for you (not part of the prompt)

- **Which build to tell it:**
  - If the live site has been updated to 787d66d, the build to check in Step 0 is **787d66d**.
  - If it is still **e7b6c8e**, tell Claude in Chrome that build instead. Expect F-61 (transfers counted as overdraft fees) and "this week" answered as 14 days. Both are fixed only in 787d66d.
- **Starting the audit:** have Claude in Chrome start in a new tab, with your 15 files in one folder you can select from.
- **After the audit:** send me the report and I will map every item to the findings register (F-01 to F-61), RE-01 to RE-29 and AT-01 to AT-13.
