# Payment reminder release gate

## Behavior
- Opt-in per credit wallet, off for existing wallets. Manual statement amount minus manually recorded payment must be positive.
- Send on days 5, 3, 1 and 0 before the exact due date, using Asia/Ho_Chi_Minh calendar dates. Do not infer payable debt from total balance.
- Invalid dates, invalid amounts, archived wallets, missing statements and fully paid statements are skipped.
- Users must enter each new statement and update paid amounts. Existing payment transactions do not automatically update manual statement metadata.
- Generic notification delivered to subscribed devices in the configured family. No names, card numbers or amounts on the lock screen. Notification opens the app; never initiates a payment.
- Cron runs daily at 02:00 UTC. Vercel Hobby may run within the hour (09:00–10:00 Vietnam). Web Push acceptance is not proof the phone displayed it.

## Production configuration (server secrets, never Git)
- CRON_SECRET: random secret of at least 16 characters. Vercel attaches the Bearer header automatically.
- CARD_REMINDERS_ENABLED=true; omit or set false for the kill switch.
- CARD_REMINDER_FAMILY_CODE: explicit configured family; never chosen by an unauthenticated request.
- Existing remote Redis REST URL and token using the current cloudDb environment names.
- VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT: must be the same legitimate pair used by existing device subscriptions. Do not rotate casually: changing pairs requires resubscribing devices.
- Push routes and client no longer use committed VAPID fallback credentials. Missing configuration fails closed. Key rotation requires all receiving devices to explicitly disable/re-enable notification registration; automatic sync skips old-key subscriptions.
- Generate new credentials locally with `node scripts/prepare-push-rotation.cjs <absolute-path>.env.local`. The file contains secrets: never commit or paste it into chat. User imports it into Vercel Production. This prepares the reminder kill switch as false; enable only after backup, deployment, device re-registration and delivery verification.

## Data safety and deduplication
- Read only GET commands on family data and subscriptions; no saveFamilyData, recalc or local seeded-file fallback.
- Writes only familyfin_card_reminder_v1_<hash> receipt keys, atomically SET NX with a 90-day expiry.
- Receipts are per device + card + statement + due date + milestone. Retry successful submissions skips duplicates. Failed submissions release only their own claim token.
- A crash after claiming can miss that milestone. A network timeout after delivery acceptance can lead to a retry; stable notification tags replace duplicates where supported. Exactly-once visible delivery cannot be guaranteed.
- Expired subscriptions are not deleted by this job, avoiding concurrent edits to the subscription list.
- Preview remains sandboxed: no production database, no push and no cron activation. Never promote a sandbox build to production.

## Verification before merge
- node scripts/test-card-management.cjs
- node scripts/test-card-reminders.cjs
- node scripts/test-push-key-rotation.cjs
- npx tsc --noEmit
- DATA_SANDBOX=true npm run build
- Actual iPhone receive test from the installed app's existing Settings > test notification control.
- Configure and verify cron authentication, persistent receipts and delivery on isolated staging infrastructure before enabling for real statements.
- Back up production via the app's export. Verify finance totals and legacy payment/transfer/edit after release with non-production data.

## Current blockers (2026-10-06)
- Reminder env configuration and actual iPhone delivery are not yet verified.
- The initial runtime dependency audit findings are resolved in the dependency update candidate (Next.js 15.5.27). Production-only audit is now zero; full build-tool audit has deferred findings with a documented input-boundary assessment. See dependency-security-update.md.
- Existing build skips lint and emits webpack cache snapshot warnings; no claim that lint passed.

## Rollback
Disable CARD_REMINDERS_ENABLED or restore the previous production deployment. Revert feature commit if necessary. Preserve finance data, statement metadata and receipts; do not run a data reset.
