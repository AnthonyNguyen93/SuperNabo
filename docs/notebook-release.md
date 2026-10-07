# Notebook and private card profiles release

Adds two device-local notebook tables, additive JSON import/export for partial card metadata, and lighter wallet typography. No finance-store schema, balance setter, transaction writer, cloud API, reminder configuration, dependency or production environment change.

Personal card fixtures and screenshots are excluded from Git and deployed static assets. Import the approved profiles through the app, not through a public URL. They remain separate from the ledger and reminders. Missing debts are unknown, not zero.

Checks: card/store regressions, reminders, push key rotation, notebook validation and card import preservation, TypeScript and both production/sandbox builds. Legacy Next lint is skipped by build and is not reported as passing.

Rollback: revert this release PR or promote the previous Ready Vercel deployment. No data migration is needed. Preserve the notebook/profile localStorage keys and export them before browser cleanup; rollback only hides their UI. Financial backups do not include these new device-local keys.
