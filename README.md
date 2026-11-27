# The Vault
Upload-first personal finance reasoning engine. No bank login, no money movement.
Requires Node 22.5+ (built-in node:sqlite); optional `pdftotext` (poppler) for PDF statements.

    npm test        # 23 tests: engine math, statement reconciliation, auth, isolation, encryption, delete
    npm run seed    # optional: loads fixtures/ statements into demo@vault.local / vault-demo-1234
    npm start       # http://127.0.0.1:3000
    ANTHROPIC_API_KEY=... npm start   # enables the Council (LLM explains; engine computes)

Not built: hosted deployment/TLS, MFA, email reminders, AI extraction for non-Chime statement formats, SOC 2.
