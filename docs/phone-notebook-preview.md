# Phone notebook preview

Settings → Sổ máy has two independent views: historical dealer price quotes and individual purchased/sold phones. Activation is the phone warranty activation date, not card activation. Each record is one phone. Edit a purchased record to mark it sold and enter the sale date and cash actually received.

## Accounting boundaries

- Sold profit = actual sale − purchase cost − extra costs. Unsold stock is not income/profit.
- Month purchase totals use purchase date; sale receipts and realized profit use sale date. Inventory is outstanding capital across all months. Search/status filters affect the list only.
- Purchase value includes card-funded purchases, not necessarily cash paid to the bank. The receipt-minus-purchase comparison is explicitly not profit or bank cashflow.
- Extra paid costs are assigned to the purchase date in this first version. No partial sale payments or independently dated expenses yet.
- Received cash cashback is displayed separately per sold phone. Expected cashback is a note only; Shopee coins are not cash.
- Reading wallet names is only for source annotations. No finance-store setters, ledger entries, balances, cloud sync, notification settings or API changes.

## Persistence / rollback

New local key `nabo-phone-notebook-v1` (`nabo-preview-phone-notebook-v1` in sandbox). Read-only adapter preserves old `nabo-prices-v1` quotes, never overwrites/deletes that key, and deduplicates by ID. Invalid storage locks writes; failed saves leave existing state intact. JSON export covers the notebook only, not the financial backup. This version has no cloud sync or JSON restore UI; browser data deletion loses local records unless exported. Preview demo is opt-in and isolated.

UI approved for release. Image/OCR import remains a separate phase with review before saving. The three supplied cards are separate metadata profiles, not financial wallets; current debt and missing dates need reconciliation before importing financial records.

## Verification

`node scripts/test-phone-notebook.cjs` covers strict dates, currency validation, sale constraints, independent month dates, unsold capital, losses, ranking, legacy quotes and corrupt storage. Existing card/store, reminders and push-key-rotation regressions must remain green. `npx tsc --noEmit` and `DATA_SANDBOX=true npm run build`; build skips legacy lint, so it is not a lint pass. Browser: add/edit phone, mark sold, quote add, reload persistence, responsive screenshots, localhost error logs.
