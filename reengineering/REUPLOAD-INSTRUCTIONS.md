# Testing your documents again: back up first, then test in a separate Vault

These steps let you test the corrected import pipeline with your real documents. Your existing profile is not changed, no transaction can be counted twice, and nothing is lost.

**What this test is:** a controlled real-world test of Phases 0 to 2. It is not the finished re-engineering. Financial behaviour analysis, Financial DNA on real data and the full onboarding are Phase 3.

## 1. Make sure you are on the new version

1. Open https://builtbydj.github.io/TheVault/ and reload the page once. The app works offline, so a phone may show the previous copy until it reloads.
2. Sign in, go to **Me > Privacy, backup & account** and scroll to **Version**.
3. Check the build number. It should be **e7b6c8e** (Phase 3) or later. If it still shows 65a5fa5 or 43f08d1, close the tab, open the link again and reload.

## 2. Back up your existing profile

1. Sign in to your existing Vault.
2. Go to **Me > Privacy, backup & account > Backup & move your data**.
3. Tap **Download encrypted backup** and choose a backup password you will remember. Without it the backup cannot be opened.
4. Keep the file somewhere private, such as your own computer or a private cloud folder.
   - Don't email it, and don't put it anywhere shared or public, including GitHub.
   - It contains your financial records, even though it is encrypted.
5. Optional: tap **Lock & sign out**, sign back in, and check that your data is still there. The backup does not change anything.

If anything ever goes wrong, **Restore from backup** on the same screen puts the profile back as it was in the file.

## 3. Test in a separate Vault (recommended)

A separate Vault on the same device has its own encrypted records. Nothing you upload there touches your existing profile, so nothing can be duplicated or overwritten.

1. Tap **Me > Privacy, backup & account > Switch person**.
2. Choose **Create a new Vault instead**.
3. Give it a different name, for example "Vault retest", with its own password, and pick any avatar.
4. Go to **Add statements**, select **all 15 documents at once** and tap **Upload**.
5. **Read the upload report before tapping anything.** Each file should have its own line:
   - what it was identified as (bank, wallet or card statement; issuer; last four digits)
   - its status: filed, waiting for your confirmation, or not read, and why
6. Files that are waiting are grouped. Each group shows the account it would go to and why it was grouped (same issuer, same last four, or balances that carry over). Check that:
   - the checking account, each wallet and each card are in **separate** groups
   - no card is being filed into the checking account or a wallet
   - if a group is wrong, change its account or name before confirming
7. Tap **File these** once.
8. Tap **See your money picture and confirm what your statements show**, then check:
   - **Accounts and balances**, each with its "as of" date
   - **Take-home a month**, with how it was worked out (how often you are paid, how many paychecks, the average) and your **next payday**
   - **Regular payments your statements show**: untick anything that is not a regular bill, correct an amount or due day if needed, then tap **Confirm these**
   - **Accounts that appear only in your transfers**: add one only if it is yours
   - **Left each month**: shown as a range, or "held" with the reason
9. Then look at **Payday**, **Debt**, **Home** and **Coach**.

## 4. What not to do

- **Don't re-upload the same files into your existing profile.** The app refuses an exact copy ("This exact file was already uploaded"), so nothing would be duplicated, but nothing would be re-read with the new readers either.
- **Don't type corrections into the test Vault to make it look right.** Note what was wrong instead. The point is to see what the app gets right on its own.
- **Don't share screenshots that show full account numbers.** The app shows only the last four digits.

## 5. What to record for the comparison with the original investigation

| Stage | What to check | Note it if |
|---|---|---|
| 1. Upload | Each of the 15 files has its own status line | Any file is missing, unexplained, or "not read" |
| 2. Understand | Checking, each wallet and each card are identified separately, with the right issuer and last four | Any account is the wrong kind, merged, or named after the wrong institution |
| 3. Reconcile | Statements reconcile to their own totals; transfers between your own accounts are not spending or income | Rent is counted twice, or a top-up shows as Housing |
| 4. Review | One confirmation pass for accounts, then one for regular payments | You had to re-enter something the statements already show |
| 5. Construct | One profile: balances with dates, income, obligations, debts | A figure disagrees between screens |
| 6. Analyze | Income from the pay schedule; obligations found | Income looks too high, or a real bill is missing |
| 7. Prioritize | Real obligations only; no debt invented or named after a bank account | A debt or reminder that does not exist |
| 8. Plan | Payday funds bills and minimums first; nothing is free to spend while something is unknown | Money is offered while rent or a minimum is unpaid |

Stages 6 to 8 depend partly on Phase 3, which is not built yet. Expect gaps there, especially in behaviour analysis (overdraft use, short-term borrowing, savings withdrawals) and Financial DNA.

## 6. After the test

- **To keep testing:** keep the test Vault.
- **To remove the test Vault:** sign in to **it**, go to **Me > Privacy, backup & account** and tap **Delete everything**.
  - This deletes only the Vault you are signed into.
  - Check the name at the top of the screen first.
- **To fix your original profile later:** sign in to it, go to **Accounts > Check and repair my records** and follow the steps:
  1. backup
  2. a preview of every change
  3. apply
  4. undo if needed
- **Or use "Read my statements again" on the repair screen.** It clears only the rows that came from documents and re-reads the documents already stored with the new readers. Your typed information, goals, bills, budgets and preferences are kept.
- I recommend doing either one only after the test Vault looks right.
