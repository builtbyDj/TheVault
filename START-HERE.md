# The Vault - start here (about 5 minutes)

1. Install Node.js 22.13 or newer (the "LTS" or "Current" download at https://nodejs.org). Accept all defaults.
2. Unzip this folder.
3. Start it:
   - Mac: double-click `start.command` (first time: right-click > Open).
   - Windows: double-click `start.bat`.
4. Your browser opens at http://127.0.0.1:3000. Click **Create account**, pick a password you will remember (it cannot be recovered - it encrypts your documents).
5. Go to **More > Upload documents** and drop in your Chime statements (PDF) or paste the text.
6. Follow the "Get set up" checklist on Home: pay schedule, bills with due dates, debts with APR + minimum.

Optional: a demo account with sample data: run `npm run seed`, then sign in as demo@vault.local / vault-demo-1234.
Optional: PDF reading needs `pdftotext` (Mac: `brew install poppler`). Pasting statement text always works.
Optional: set ANTHROPIC_API_KEY before starting to enable the AI coach/Council wording. Numbers always come from the built-in calculators.

Your data lives in `vault.sqlite` in this folder. It never connects to a bank and never moves money. Back it up by copying that file.
Not financial, tax, legal or investment advice - it is a calculator and planner.
