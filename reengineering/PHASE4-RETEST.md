# Phase 4: real-world acceptance test

This is a product acceptance test of build **f561bf3** (Phase 3 plus the Phase 4 corrections) on your 15 original documents. It is not a demonstration. The reference is the original 25-page Claude in Chrome investigation: for every step, record what the investigation saw and what the app shows now. Nothing in this test is passed because a screen loads or records are created.

**Privacy:**
- Your documents, screenshots and figures stay on your device and in your private notes.
- Do not put them in GitHub, an issue, or a shared folder.
- When you report back, the status and the finding ID are enough. Use amounts only where you choose to.

## Before you start

| # | Step | How | Pass when |
|---|---|---|---|
| 1 | Confirm the Phase 3 build | Open https://builtbydj.github.io/TheVault/ and reload once. Go to **Me > Privacy, backup & account > Version**. | The build shows **f561bf3** or later. If it shows e7b6c8e, 65a5fa5 or 43f08d1, close the tab, reopen the link and reload. |
| 2 | Back up your existing profile | In your existing Vault, go to **Me > Privacy, backup & account > Download encrypted backup**, choose a password, and keep the file privately. | The file is saved and the message says it was downloaded. |
| 3 | Create a separate test profile | **Me > Privacy, backup & account > Switch person > Create a new Vault instead**, using a different name (for example "Vault retest"). | Your existing profile is untouched (check its name and data after the test). |

## The test

Run each step in the test Vault. For each one, record **expected** (from the investigation and the corrected experience), **actual**, **pass / partial / fail**, and the finding IDs.

| # | Step | What to do | Pass when | Findings, requirements, tests |
|---|---|---|---|---|
| 4 | Upload all 15 documents together | Tap **Start**, which opens **Your first look**. Then **Add your documents**: select all 15 at once and tap **Upload**. | All 15 are accounted for. | F-06, F-07, F-30, F-42; RE-10, RE-20; AT-01 |
| 5 | Capture the processing results | Read the upload report before tapping anything; screenshot it. | Every file has its own line: what it was identified as (bank, wallet or card; issuer; last four), and filed, waiting, "values to review" or not read, with the reason. Nothing is missing or unexplained. | F-30, F-42, F-51; RE-20 |
| 6 | Review the accounts found | Check each waiting group, then tap **File these** once. Open **Accounts**. | Checking, each wallet, any savings and each card are separate accounts of the right kind. No card is filed into checking or a wallet. No account changed type. No bank name was guessed. | F-01, F-02, F-03, F-04, F-57, F-58; RE-01..RE-04; AT-01..AT-04 |
| 7 | Review the extracted information | Open **See your money picture**. Then check each card on **Debt**. | Every statement reconciles to its own totals (the report says so). Each card shows the newest statement's balance, APR, minimum, due date and limit. The car loan's balance shows as **unknown**, not $0 and not "verified". | F-04, F-13, F-19, F-48; RE-05, RE-06; AT-02, AT-04 |
| 8 | Review recurring bills and obligations | On **Regular payments your statements show**, untick anything that is not a regular bill, correct an amount or due day if needed, then **Confirm these**. Add an account that appears only in transfers only if it is yours. | Rent, the car payment, insurance, phone, internet and power are proposed with their rows. Rent paid from a wallet is counted once, and transfers to your own wallet are not counted as rent. Groceries, dining and fuel are **not** proposed. Nothing becomes a bill before you confirm. | F-09, F-14, F-28, F-56; RE-14, RE-15; AT-05, AT-08 |
| 9 | Inspect Financial DNA and the MRI | Open **Me > Your Financial DNA**, and the MRI on the game screen. | Months covered is the real number, not 0. The two MRI views show identical scores. Every profile shows its evidence. No profile comes from a single balance movement. | F-05, F-20, F-23; RE-18; AT-11 |
| 10 | Review spending, overdraft and borrowing | In **Your first look > Patterns in your money**, check each pattern against your statements. | Overdraft days, episodes and depth match your statements. Advances and repayments are found, if you had them. Savings deposits and withdrawals are told apart from what stayed. No transfer is counted as spending. | F-08, F-24, F-47; RE-19; AT-06, AT-10 |
| 11 | Review the personalised questions | Read **What needs attention first** and **Still to answer** on the money picture. | The questions are the ones a person would actually need answered: the savings balance, the car-loan balance, recurring payments to a person, today's balances. Nothing is asked that the documents already show. | F-26, F-52; RE-20 |
| 12 | Inspect the payday plan and roadmap | Open **Payday**, then **Roadmap**. | Income is worked out from your pay schedule, and the next payday falls on the day your pay actually lands. Bills, minimums and any past-due amount are funded before anything optional. Nothing is offered as free to spend while something is unconfirmed or unknown. Goals are funded in your order. | F-11, F-12, F-15, F-45; RE-07, RE-17, RE-22; AT-07, AT-09 |
| 13 | Test the Coach with real questions | Ask the questions listed below. | Every figure is the right figure for the right account and period, or the answer says what it does not know. No surplus is stated while the margin is held. | F-16, F-21, F-46; RE-23 |
| 14 | Compare every major result with the investigation | Go through the original findings F-01 to F-59 and record each as fixed, partly fixed, still failing, or not applicable. | Every applicable finding has a status and evidence. | All |
| 15 | Second comparative audit by Claude in Chrome | Run the same audit as the first investigation on the test Vault. | The audit's findings are recorded against the same IDs. | All |

### Coach questions to ask (step 13)

Ask them in this order, and note any answer that names the wrong account, the wrong month or the wrong kind of figure.

1. "How much do I take home each month?" (should be the pay-schedule figure, and say how it was worked out)
2. "How much is left each month after my bills?" (should be a range, or held with the reason; never take-home pay presented as what is left)
3. "What is my checking balance?" and then "What was it at the end of September?" (the account and the date must be right)
4. "What do I owe on each card, and when is each payment due?"
5. "Which card should I pay first, and why?" Then: "When will that card be paid off?"
6. "Did I overdraw my account recently? How often?"
7. "How much did I put into savings, and how much came back out?"
8. "Can I afford a $200 purchase this week?"
9. "What should I do first with my next paycheck?"

## After the test

- **Report back** with the step, pass / partial / fail, and the finding IDs. I will record the results in `reengineering/PHASE4-RESULTS.md` without real amounts unless you include them.
- **Keep or remove the test Vault.** To remove it, sign in to it, then **Me > Privacy, backup & account > Delete everything**. This deletes only the Vault you are signed into, so check the name at the top first.
- **Your original profile** can be repaired later from **Accounts > Check and repair my records**: backup, preview, apply, undo. Or use **Read my statements again**. I recommend doing this only after the test Vault looks right.

## What is already known to be incomplete

The items below are already known to be incomplete. Record them if you see them, but they are not new defects. As of f561bf3 most of these are corrected (see PHASE4-BRANCH-EVIDENCE.md); what remains:

- **Coach:** each figure is checked for what kind of figure it is, but not yet for the right account and period. The label must sit within 40 characters of the figure. This rule is being tested against unfamiliar sentence structures.
- **Yearly bills** are proposed only after two payments. One documented annual bill can be entered by hand on **Plan > Add a bill** ("Once a year" with its month), but not yet confirmed straight from a single document.
- **Financial DNA** needs the same two months for every pattern. Some patterns need more history and some need less.
- **Stale balances:** when balances are out of date, "safe to spend" is held. Whether every historical insight stays available in that state is being checked.
- **Held-out documents:** the readers are tested only on developer-made replicas. Your documents are the first real-world test of the new readers.
