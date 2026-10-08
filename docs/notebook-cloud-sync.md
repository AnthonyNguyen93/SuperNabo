# Card profiles and phone notebook cloud sync

## Access and persistence
- `GET/PUT /api/notebook/notebook` and `/profiles` use query `family`, with the same family-code access model as financial sync. Neither resource requires a password or session. Anyone knowing the family code can read/write these records.
- The family code must match on both devices. The API validates it; sandbox accepts only `PREVIEW-NOTEBOOK` and never contacts production Redis.
- Existing `nabo_notes_v1:<family>:<kind>` Redis keys and family-scoped browser caches are retained. No data migration, deletion, financial ledger writes, or zero-debt wallet conversion.
- Production needs the existing Redis REST URL/token (`UPSTASH_REDIS_REST_URL`/`UPSTASH_REDIS_REST_TOKEN`, or supported KV/STORAGE aliases). `NOTEBOOK_ACCESS_CONFIG` and notebook session cookies are no longer used; the old password setup script and session endpoint are removed.
- PUT `{revision, data}` acknowledges only after persistence. Redis EVAL atomically compares revisions. Stale writes return 409; identical retries are harmless. Failed persistent storage returns 503 rather than acknowledging a local fallback.
- Writes retain same-origin checks, metadata allowlists, field/size limits, and strict validation. No balances, transactions or statements enter this store.

## Automatic synchronization and recovery
- Resources load automatically when their view mounts. Saves trigger sync; polling runs every 5 seconds while visible. Focus, online, pageshow and return to visibility also trigger sync.
- iOS can suspend a closed/background app. Opening the app/view fetches the current data; continuous background delivery is not guaranteed.
- Card profiles display in the wallet grid without a login/sync panel. Sổ máy shows automatic sync status, with retry on connectivity failures. Import/export remains available for backups.
- Caches retain the acknowledged base and local edits. Different records merge; conflicting edits to the same record stay local until reviewed. Do not overwrite an open editor during polling.
- On conflict, export JSON before explicitly choosing cloud. A separate local backup is saved before replacing the working copy. Original unscoped browser keys are retained and assigned to one family; never copy them into another family.
- Same-origin tabs compare the expected stored cache before writing. A stale tab must export its copy and reload rather than overwrite another tab's changes.

## Verification and rollout
- `node scripts/test-notebook-sync.cjs`: merging, strict metadata, family validation without password config, isolated storage, atomic revision races/retries, storage failures.
- `node scripts/test-card-auto-sync.cjs`: rendered cards and notebook panel without password/session controls, with offline/conflict recovery.
- Start `DATA_SANDBOX=true NEXT_TELEMETRY_DISABLED=1 npm run dev -- --port 3015`, then `node scripts/test-notebook-api.cjs http://127.0.0.1:3015`: two clients without cookies, edits visible to the other client, CAS/retries, origin rejection, invalid fields, sandbox family isolation. Test data is restored afterward.
- Run the existing regression scripts, `npx tsc --noEmit`, and build. Stop the dev server before building because both write `.next`.
- Production must use a build without `DATA_SANDBOX=true`; Vercel production ignores local sandbox flags. Confirm Redis connectivity and existing records through read-only requests before claiming production readiness. Do not send test writes to real family data.
- After deployment, open both phones under the same family code and verify existing cards/notebook records. Real iPhone behavior is separate from local API validation.
- Rollback by restoring the previous deployment. Keep Redis keys, browser caches and exports; no data reset is needed. The old version may ask for its prior password again.

Sources: [Upstash REST commands](https://upstash.com/docs/redis/features/restapi), [Redis EVAL](https://redis.io/docs/latest/commands/eval/).
