# Independent notes cloud sync

## Contract and trust boundary
- Protected resources: `GET/PUT /api/notebook/notebook` and `/profiles`, query `family`.
- PUT `{revision, data}`; returns `{revision, data}` only after persistent acknowledgement.
- Server validates allowlisted metadata/phone fields and size limits. No wallets, transactions, balances or statements enter this store.
- Storage keys `nabo_notes_v1:<family>:<kind>` are separate from the financial ledger. No calls to `CloudDbManager`, finance sync, or reminders.
- Atomic compare-and-set via Redis EVAL; a stale write returns 409. Identical snapshot retries are harmless. Clients merge independent records against their last acknowledged base; conflicting edits stay local until reviewed, never silently overwrite cloud.
- Persistent cloud failure is 503, not a local `/tmp` fallback disguised as success.
- `/session` POST verifies a scrypt password hash, checks same-origin requests, and creates an HttpOnly/SameSite=Strict cookie scoped to this family/API, lasting 30 days. Production cookies are Secure. GET resources require this session. Login attempts are capped at 10 per configured family/15 minutes in Redis. DELETE logs out this browser; changing server configuration invalidates all old sessions.
- `NOTEBOOK_ACCESS_CONFIG` is a server-only JSON object `{family,salt,passwordHash,secret}`. No password, session secret or private fixture is shipped in client code. Missing configuration fails closed; **existing financial synchronization is unchanged and is NOT secured by this new session**.

## Setup (owner only)
1. Run `node scripts/configure-notebook-access.cjs` in this checkout. Enter the same family code as the app and choose/confirm a password privately. The script does not print or store the original password.
2. Import `.env.notebook.local` into Vercel Production environment variables; mark `NOTEBOOK_ACCESS_CONFIG` sensitive. This generated file must remain gitignored/private. Do not send it in chat.
3. Deploy the reviewed build. On each device, open profiles/Sổ máy and enter the same password. Log out on shared devices. Sessions expire after 30 days.
4. Confirm the original desktop's three profiles report “Đã đồng bộ”; log into the iPhone under the same family code and verify all three. Local preview cannot prove production Redis/configuration/iPhone delivery.

## Migration, offline behavior and rollback
- Keep original unscoped local keys intact. First use copies them to a family-scoped cache, records their owner once, and never imports them into a subsequently selected different family.
- An authenticated cloud read comes before upload. Existing cloud items are merged; conflicting same-identity records are not replaced. No automatic zero-debt financial wallet conversion.
- Client caches include last acknowledged base plus local edits, so failed/unknown writes remain pending across reload. Poll every 15 seconds while visible; also sync on focus/reconnect. “Đã đồng bộ” is shown only after an acknowledged read/write.
- Same-origin tabs use an expected local-cache value; a stale tab cannot overwrite a newer tab's cached changes. Export the stale tab and reload to reconcile manually.
- Conflict resolution allows exporting the local JSON, then explicitly choosing cloud. A separate local backup is written before replacing the view. Original local keys and cloud data are not deleted. The current UI has no deletion/retention workflow; retain these personal finance notes until the owner requests deletion, including separately retained device exports/backups.
- Rollback: revert the UI/API change; original local keys still exist and financial storage was never altered. New synced notes remain in their separate Redis keys, usable after re-enabling this version; export recent cloud/local edits before reverting because the older app cannot read the new cache. Do not delete Redis keys to roll back.

## Preview isolation / verification
- Preview endpoints only use a separate process-memory store and the clearly labeled `preview-only` test password / `PREVIEW-NOTEBOOK` family. No Redis calls, no production sessions/data. Server restart may clear preview cloud data; local caches remain.
- Financial APIs remain blocked in preview. Production ignores the local sandbox flag as before.
- Tests: `node scripts/test-notebook-sync.cjs`, existing six regression scripts, `npx tsc --noEmit`, production and sandbox builds, browser tests across localhost and 127.0.0.1 (independent storage/cookie origins).
- Sources: [Upstash REST commands](https://upstash.com/docs/redis/features/restapi), [Redis EVAL](https://redis.io/docs/latest/commands/eval/).

