# Card management review build (not a production release)

## Isolation
- Vercel Preview deployments automatically use a separate browser storage key and BroadcastChannel.
- Middleware rejects all /api requests in Preview, including sync, webhook and push. No production credentials are needed for preview.
- Local preview: build and start with DATA_SANDBOX=true (use a separate port, e.g. 3012).
- Production storage key, wallet balance calculation, transactions and server merge logic are unchanged.
- Do not promote a sandbox-built artifact to Production; production must be rebuilt in its production environment.

## Scope
- Every credit wallet has the same overview, manual statement tracking, and cashback/terms panel.
- Statement remaining = statement amount minus manually recorded payments. Missing is not zero.
- Metadata edits have a dedicated store action; they do not recalculate balances or create payment transactions.
- Terms are manual text, not a cashback calculator. Record currency (cash/points/coins), category, cap, period and eligibility explicitly.
- Product quotes are in Settings and stored only on the current device, outside finance storage. Cross-device quote sync remains future work.
- Reminder planner and authenticated cron endpoint are implemented behind per-card opt-in and a server kill switch. Delivery/configuration is not yet release-verified; see card-reminders.md. Preview never sends notifications.
- New personal cards from screenshots are NOT automatically inserted and are NOT embedded in repository source.

## Verification
- node scripts/test-card-management.cjs
- npm run build (includes TypeScript validation; existing build config skips lint)
- Runtime smoke: edit statement in sandbox, confirm app balance/transaction count unchanged, reload, verify metadata persists.
- GET/POST /api/v1/sync and GET /api/v1/push must return 403 in sandbox.

## Before merge
- Review the integrated UI, import the three new card records into isolated preview, and confirm missing balances/dates/terms.
- Complete structured cashback data and reminder delivery separately before claiming those features ready.
- Validate older-device sync compatibility: legacy whole-wallet updates may replace new metadata due to existing last-write-wins merge.
- Agree on cross-device price storage.
- Back up production, run legacy transaction/transfer/edit regression tests, and get explicit merge/deploy approval.
- Rollback: revert the PR and redeploy prior production commit. Do not delete finance data or remove metadata during rollback.
