# The Vault: start here

The Vault is a money app that plans every paycheck, turns each debt into a "boss" you defeat, and teaches you as you go. It never connects to a bank and cannot move money. You give it statements, CSV files, screenshots or typed numbers.

There are two ways to use it. Both run the same tested code.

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

## Option B: run it on your own computer (Mac or Windows)

1. Install Node.js 22.13 or newer from https://nodejs.org (the LTS download; accept the defaults).
2. Download this project (on GitHub: **Code > Download ZIP**) and unzip it.
3. Mac: double-click `start.command` (the first time, right-click it and choose **Open**). Windows: double-click `start.bat`.
4. Your browser opens at http://127.0.0.1:3000.

Your data is stored in `vault.sqlite` in that folder. Back it up by copying the file, or use the encrypted backup button. The backup file works in both options, so you can move between them.

## Your first 15 minutes

The **Home** screen shows a "Get set up" checklist. Each step earns XP.

1. **Want to look around first?** Go to **Me > Add statements > Load sample data**. A made-up person's four months load instantly. Clear it from Home when you're done; your avatar and keys stay.
2. **Add your statements:** **Me > Add statements**. Any of these work:
   - Chime PDF statements (checked against the statement's own totals to the penny)
   - Any bank's CSV export ("Download transactions")
   - A credit-card statement or paystub (PDF, text, or **a screenshot**). You review every number before it's saved.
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
| **Weekly quests** | 4 to 6 small tasks picked from your real situation, such as "Find the APR for Capital One". They check themselves off. |
| **Streaks 🔥 and shields 🛡️** | Do one money thing each week. Every 4 weeks in a row earns a shield that covers a missed week automatically. Missing a week never costs you XP, keys or items. |
| **Money weather ☀️⛈️** | A daily forecast: days to payday, what's safe to spend, bills due before then, and the next 3 paychecks. Your avatar's mood follows it. |
| **Financial MRI 🩺** | Six health scores: cash flow, debt load, safety net, credit use, money know-how and data clarity. Anything it doesn't know shows "?". It never guesses. |
| **Life simulator 🧪** | "What if I have a baby, lose my job, move, buy a car, get a raise...?" Shows the cash you'd need, how long savings last, and a game plan. |
| **Notes to future you 💌** | Sealed messages that open on a date, or when you're debt-free, save $1,000, or fill a bucket. |
| **Avatar Studio 🎨** | 8 characters, colors, hats, glasses, pets, backgrounds and auras. Some items unlock only through real milestones: the Safety halo at a $1,000 starter fund, the Debt Slayer crown when you defeat a boss, the Golden vault background at 3 months of essentials. |

## Several people on one device

Each person taps **Add person** and gets their own password, avatar and fully separate data. Tap **Me > Privacy > Switch person** to change who is signed in. To keep your name off the "Who's checking in?" screen, tick **Hide me**.

## Optional: AI explanations

The coach answers common questions with your real numbers and needs no AI. To have Claude also explain in plain words, paste your own Anthropic API key in **Me > Privacy > AI key**. The numbers still always come from the built-in calculators. On a computer you can set `ANTHROPIC_API_KEY` before starting instead.

---
The Vault is a calculator and planner. It is not financial, tax, legal or investment advice.
