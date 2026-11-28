# The Vault: start here

The Vault is a money app that plans every paycheck, turns each debt into a "boss" you defeat, and teaches you as you go. It never connects to a bank and cannot move money. You give it statements, CSV files, screenshots or typed numbers.

There are three ways to use it. All run the same tested code.

## Option A: open it on your phone or computer (no install)

1. Open **https://builtbydj.github.io/TheVault/** (after the one-time setup below).
2. Tap **Add person**, type your first name, and choose a password (10+ characters).
   - Your password locks your data. **It cannot be recovered**, so pick one you will remember.
3. Build your avatar, then tap **Create my Vault**.
4. Install it like an app:
   - **iPhone (Safari):** tap Share, then **Add to Home Screen**.
   - **Android (Chrome):** tap ⋮, then **Install app**.
   - After that it opens offline too.

**Where your data lives:** only in that browser on that device, encrypted with your password. Nothing is sent to any server. That also means:

- **Back it up.** Go to **Me > Privacy, backup & account > Download encrypted backup**. Do it after big changes. Clearing browser data or losing the phone erases the Vault otherwise.
- To use it on a second device, restore the backup file there.

### One-time setup for the link (repo owner only)

1. On GitHub, merge the branch `claude/hopeful-bohr-ohz0ox` into `main`.
2. Go to **Settings > Pages > Build and deployment > Source** and choose **GitHub Actions**.

A few minutes later the site is live at the address above. Each later push to `main` republishes it automatically.

## Option B: one file, no internet needed

In the app, go to **Me > Privacy, backup & account > Download the-vault.html**. Double-click that file on any computer and it opens in your browser. No install, no server, works offline. Only screenshot reading needs internet, the first time. The file contains the app only, none of your data. Each copy keeps its own encrypted data in the browser that opened it. Use the backup file to move data between copies.

## Option C: run it on your own computer (Mac or Windows)

1. Install Node.js 22.13 or newer from https://nodejs.org (the LTS download; accept the defaults).
2. Download this project (on GitHub: **Code > Download ZIP**) and unzip it.
3. Mac: double-click `start.command` (the first time, right-click it and choose **Open**). Windows: double-click `start.bat`.
4. The first time, it downloads the build tools (needs internet once) and builds the app. Then open http://127.0.0.1:8080.

This runs the same encrypted edition as Options A and B: your data stays in that browser, encrypted with your password. Use the encrypted backup button to keep a copy or move between options.

Used the older computer version (a `vault.sqlite` file)? That version kept records unencrypted, so it no longer starts by itself. To move your data out once: run `VAULT_ALLOW_PLAINTEXT_SERVER=1 npm start` in the folder (Windows: `set VAULT_ALLOW_PLAINTEXT_SERVER=1` then `npm start`), open http://127.0.0.1:3000, download the encrypted backup (Me > Privacy), stop it, then restore that file in the encrypted edition and delete `vault.sqlite`.

## Your first 15 minutes

The **Home** screen shows a "Get set up" checklist. Each step earns XP.

1. **Want to look around first?** Go to **Me > Add statements > Load sample data**. A made-up person's four months load instantly. Clear it from Home when you're done; your avatar and keys stay.
2. **Add a month:** tap **Add** on Home (or **Me > Add a month**). It works with **any bank or card**:
   - PDF statements from any bank. When the statement shows opening and closing balances, the app checks every transaction against them to the penny.
   - Your bank's CSV export ("Download / Export transactions"), the most reliable option. If the columns aren't recognized, you pick them; card exports can be flipped so purchases count as money out.
   - Screenshots, or pasted statement text.
   - Credit-card statements and paystubs show a review card with balance, APR, minimum, due date and take-home pay.

   You see every transaction before anything is saved: untick rows, fix a category (tick **always** to teach it that merchant), or tap an amount to flip money in/out. Months you already added are spotted and skipped.
3. **Set up pay:** **Payday > Pay setup** (how often, take-home amount, next payday).
4. **Add bills** with due days (rent first), then **debts** with APR, minimum and due day. These go on **Me > Plan & numbers**.
5. **Tell it about you:** **Me > Insights > About you** (what you never want to cut, how steady your income is).
6. **Enter current savings:** **Me > Plan & numbers**.

On every payday, open **Payday**, type the amount that actually arrived, and tap **Payday Mode**. It tells you exactly what to pay, move and keep. Afterwards tap **Confirm what I paid** (worth 100 XP and a key).

## The game, in one minute

| Thing | How it works |
|---|---|
| **XP and levels** | Earned for real progress: setting things up, confirming paychecks, paying debt down ($100 at a time), saving ($100 at a time), reading lessons, weekly check-ins. **Never for spending or borrowing.** |
| **Vault Keys 🔑** | One per level, plus quests, milestones and defeated bosses. Spend them in **Avatar Studio**. |
| **Debt bosses ⚔️** | Each debt is a monster. Its health is your balance and its attack is the interest it charges you each month. Record payments to deal damage. A paid-off debt is defeated and unlocks the crown and cape. |
| **Weekly quests** | 4 to 6 small tasks picked from your real situation, such as "Find the APR for Capital One", "Add last month's statement" or "Review 5 recurring charges". They check themselves off. Cancelling a subscription you don't need earns XP and a key. |
| **Streaks 🔥 and shields 🛡️** | Do one money thing each week. Every 4 weeks in a row earns a shield that covers a missed week automatically. Missing a week never costs you XP, keys or items. |
| **Money weather ☀️⛈️** | A daily forecast: days to payday, what's safe to spend, bills due before then, and the next 3 paychecks. Your avatar's mood follows it. |
| **Financial MRI 🩺** | Six health scores: cash flow, debt load, safety net, credit use, money know-how and data clarity. Anything it doesn't know shows "?". It never guesses. |
| **Life simulator 🧪** | "What if I have a baby, lose my job, move, buy a car, get a raise...?" Shows the cash you'd need, how long savings last, and a game plan. |
| **Notes to future you 💌** | Sealed messages that open on a date, or when you're debt-free, save $1,000, or fill a bucket. |
| **Avatar Studio 🎨** | 8 characters, colors, hats, glasses, pets, backgrounds and auras. Some items unlock only through real milestones: the Safety halo at a $1,000 starter fund, the Debt Slayer crown when you defeat a boss, the Golden vault background at 3 months of essentials. |

## Your monthly routine (5 minutes)

1. **Add a month**: last month's statement or CSV.
2. **Subscriptions** (**Me > Subscriptions**): mark each recurring charge **Keep**, **Could cancel** or **Cancel**. You see the monthly and yearly savings. Anything marked Cancel stops counting in your plan, and the savings get their own line on every paycheck toward the target you pick (emergency fund, priority debt or a goal). You still cancel with the company yourself.
3. **Spending & budget**: tap any budget to set your own. A category turns 🟡 at 80% of a budget you set and 🔴 when over (alerts also show on Home). **Month vs month** compares the latest month with your average and explains spikes, for example "Dining jumped 62% (+$84)... Biggest: DoorDash $42 on 10/12".
4. **Categories & rules** (**Me > Categories & rules**): rename a category, or merge it into another by typing that one's name. Rules ("description contains KROGER → Groceries") apply to past and future transactions.

**Giving:** in **Payday > Pay setup**, set a percent for tithe, charity or family, and choose whether it comes first (off the top) or after bills and minimums. It becomes its own line on every paycheck plan.

## If you use more than one account

Many people pay some bills from one card and others from a second account, and move money between them. The Vault keeps each account separate.

- **Add each account's statements.** In **Add a month** you can pick several files at once, for example both accounts' statements for the same month. Each file gets its own account picker and its own "matches to the penny" check. If the app isn't sure which account a file is from (it looks for the bank and the last 4 digits in the statement header), it asks. It never guesses. Only the last 4 digits are ever kept.
- **Moving money between your accounts is not income or spending.** When the same amount leaves one account and arrives in the other within 3 days, it is linked as a transfer, but only automatically when the wording makes it clear. Anything less certain becomes a one-tap question ("Is this you moving your own money?"), and your answer is remembered. Linked transfers still show in your transaction list (marked ⇄) and in **Accounts → Moved between your accounts**. You can flip any row.
- **Paying a credit card or loan from your debit card** counts as a debt payment, not spending. The card's balance only changes when you confirm it.
- **Which account pays what:** answer the questions, or set it under **Plan → Which account pays**. The app suggests an account from your history, but nothing is set until you confirm.
- **Payday:** in **Pay setup**, choose the account your paycheck lands in (and any amount you always move after payday). Each paycheck then shows a **By account** view, for example "Move $450 from Chime checking to Credit union checking by 12/03 so Rent can clear". It never suggests a move that leaves the first account short. The Vault never moves money; you make the transfer in your banking app.
- **Questions** (on Home, and **Me → Questions**): one-tap answers to things the app would otherwise have to guess, such as a missing month for one account, a balance that doesn't line up between statements, or the same subscription charged on both accounts.

## Several people on one device

Each person taps **Add person** and gets their own password, avatar and fully separate data. Tap **Me > Privacy > Switch person** to change who is signed in. To keep your name off the "Who's checking in?" screen, tick **Hide me**.

## AI explanations: switched off

The coach answers common questions with your real numbers and needs no AI. AI explanations are switched off until their answers are checked against the app's own numbers.

---
The Vault is a calculator and planner. It is not financial, tax, legal or investment advice.
